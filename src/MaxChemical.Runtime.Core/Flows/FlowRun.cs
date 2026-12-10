using System.Collections.Concurrent;
using MaxChemical.Contracts;

namespace MaxChemical.Runtime.Core.Flows;

/// <summary>运行中发生的事，FlowRuntime 收到后推给客户端、写 Tag、触发检查点。</summary>
internal interface IRunObserver
{
    void StateChanged(FlowRun run);
    void NodeStatus(FlowRun run, NodeStatusChangedDto e);
    void Progress(FlowRun run);
    void Variable(FlowRun run, string name, object? value, string? nodeId);
    void CheckpointNeeded(FlowRun run);
}

/// <summary>
/// 一次运行（架构 4.4.3）：定义、运行参数、变量表、命令输出、状态机、当前位置。
/// 状态：Starting → Running ⇄（Pausing → Paused → Resuming）→ Stopping → Stopped / Completed / Error；
/// Runtime 重启后从检查点恢复的运行先是 Recovering。
/// </summary>
public sealed class FlowRun : IExpressionScope
{
    private readonly object _stateLock = new();

    /// <summary>超时放弃、还在驱动里做的命令（设备 ID → 那条命令）：这台设备的下一条命令先等它。</summary>
    internal ConcurrentDictionary<string, Task> BusyDevices { get; } = new(StringComparer.Ordinal);
    private readonly ConcurrentDictionary<string, object?> _variables = new(StringComparer.Ordinal);
    private readonly object _outputLock = new();
    private readonly Dictionary<(string Device, string Command), OutputCheckpoint> _outputs = new();
    private readonly object _bgLock = new();
    private readonly List<Task> _background = new();
    private readonly Dictionary<string, string> _displayToId;
    private readonly IRunObserver _observer;
    private long _outputSeq;
    private int _completed;
    private int _total;
    private FlowRunState _state;
    private Exception? _fatal;

    internal FlowRun(string runId, FlowDefinition flow, bool simulation, DateTimeOffset startedAt, bool recovered, IRunObserver observer)
    {
        RunId = runId;
        Flow = flow;
        Simulation = simulation;
        StartedAt = startedAt;
        Recovered = recovered;
        _observer = observer;
        _state = recovered ? FlowRunState.Recovering : FlowRunState.Starting;
        _total = flow.NodeCount;
        Frames = new RunFrames(() => _observer.CheckpointNeeded(this));
        EndCts = CancellationTokenSource.CreateLinkedTokenSource(StopCts.Token);
        _displayToId = new Dictionary<string, string>(StringComparer.Ordinal);
        foreach (var (id, name) in flow.DeviceDisplayNames)
            if (!string.IsNullOrEmpty(name)) _displayToId.TryAdd(name, id);
    }

    public string RunId { get; }
    public FlowDefinition Flow { get; }
    public bool Simulation { get; }
    public DateTimeOffset StartedAt { get; }
    public bool Recovered { get; }
    public DateTimeOffset? EndedAt { get; private set; }
    public string? Message { get; private set; }
    public string? Error { get; private set; }
    /// <summary>停止的原因（谁 / 为什么停的），停止后写进 Message。</summary>
    public string? StopReason { get; internal set; }
    public RunFrames Frames { get; }

    /// <summary>停止 / 出错中止：所有等待和后台分支都停下，正在执行的设备命令最多再等 CommandGraceSeconds。</summary>
    internal CancellationTokenSource StopCts { get; } = new();
    /// <summary>结束节点：打断所有等待（含 StopCts），但不打断设备命令。</summary>
    internal CancellationTokenSource EndCts { get; }

    internal AsyncGate PauseGate { get; } = new(open: true);
    /// <summary>暂停的情况（暂停时写，接着跑以后清掉）。</summary>
    internal volatile PauseInfoDto? PauseInfo;
    // 停过的几段（接着跑、停止时把正在停的那段收进来）；最多留 200 段
    private readonly List<PauseSpanDto> _pauses = new();

    /// <summary>Runtime 重启后续跑：把重启前停过的几段接回来（重启时还在停的那段停到存检查点的时候）。</summary>
    internal void RestorePauses(IEnumerable<PauseSpanDto>? spans)
    {
        if (spans == null) return;
        lock (_stateLock) _pauses.AddRange(spans.Take(200 - _pauses.Count));
    }

    /// <summary>这一段停完了（接着跑了、或者停着的时候被停止）：记下来，清掉 PauseInfo。</summary>
    internal void ClosePause(DateTimeOffset at)
    {
        lock (_stateLock)
        {
            if (PauseInfo is { } p)
            {
                if (_pauses.Count < 200) _pauses.Add(new PauseSpanDto(p.At, at, p.By, p.Reason, p.Manual));
                PauseInfo = null;
            }
        }
    }
    internal WaitBlockCounter WaitBlocks { get; } = new();
    internal SemaphoreSlim ControlLock { get; } = new(1, 1);
    internal Task? Completion { get; set; }
    internal IDisposable? Lease { get; set; }

    /// <summary>用到的设备的部署设置（写进检查点）。</summary>
    internal IReadOnlyList<DeviceInstanceConfig>? DeviceConfigs { get; set; }

    /// <summary>开始时用的工艺存档（画布、设备名；几个实验同时跑时，部署可能已经换成了别的项目）。</summary>
    internal ProjectArchive? Archive { get; set; }

    /// <summary>流程里按步骤借的设备（开始时按设备的用法定：轮流用的）。</summary>
    internal IReadOnlySet<string> TurnDevices { get; set; } = new HashSet<string>();

    /// <summary>现在占着的设备、在等什么、借着哪几台轮流用的（FlowRuntime 接上，问仲裁器）。</summary>
    internal Func<IReadOnlyList<string>>? HeldNow { get; set; }
    internal Func<UnitWaitDto?>? WaitingNow { get; set; }
    internal Func<IReadOnlyList<string>>? TurnsNow { get; set; }

    /// <summary>每一步最近一次做完的时间（时间窗从这里算；存进检查点）。</summary>
    internal ConcurrentDictionary<string, DateTimeOffset> NodeEnds { get; } = new(StringComparer.Ordinal);

    /// <summary>超了时间窗的（运行记录、排程上标出来）：哪一步、超了多久。</summary>
    internal ConcurrentQueue<string> WindowMisses { get; } = new();

    /// <summary>已经按超了处理过的（这一步@前面那步做完的时间）：借到设备以后再看时不重复处理。</summary>
    internal ConcurrentDictionary<string, byte> WindowHandled { get; } = new(StringComparer.Ordinal);

    /// <summary>每一步开始了几次（循环里每一遍算一次）。</summary>
    internal ConcurrentDictionary<string, int> NodeStarts { get; } = new(StringComparer.Ordinal);

    /// <summary>急停停下的（已经在停的时候按急停也算）：借着的设备不做交出去之前的指令，标「要人看」。</summary>
    internal bool EmergencyStopped { get; set; }

    /// <summary>在等轮流用的设备时，「连着用」设的最多等多久（秒）。</summary>
    internal double? WaitMaxSeconds { get; set; }

    public bool StopRequested => StopCts.IsCancellationRequested;
    /// <summary>正在收尾（租约已释放、检查点已删）：不再写检查点。</summary>
    internal volatile bool Finalizing;
    public bool EndRequested { get; private set; }
    public Exception? Fatal => Volatile.Read(ref _fatal);

    public FlowRunState State
    {
        get { lock (_stateLock) return _state; }
    }

    public bool IsTerminal => State is FlowRunState.Completed or FlowRunState.Stopped or FlowRunState.Error;

    internal bool TrySetState(FlowRunState to, params FlowRunState[] from)
    {
        lock (_stateLock)
        {
            if (_state is FlowRunState.Completed or FlowRunState.Stopped or FlowRunState.Error) return false;
            if (from.Length > 0 && !from.Contains(_state)) return false;
            if (_state == to) return true;
            _state = to;
        }
        _observer.StateChanged(this);
        return true;
    }

    internal void Finish(FlowRunState final, string? message, string? error, DateTimeOffset at)
    {
        lock (_stateLock)
        {
            if (_state is FlowRunState.Completed or FlowRunState.Stopped or FlowRunState.Error) return;
            // 停着的时候结束（被停止、急停：这时已经是 Stopping）：那一段停到结束为止
            if (PauseInfo is { } p)
            {
                if (_pauses.Count < 200) _pauses.Add(new PauseSpanDto(p.At, at, p.By, p.Reason, p.Manual));
                PauseInfo = null;
            }
            _state = final;
            Message = message;
            Error = error;
            EndedAt = at;
        }
        _observer.StateChanged(this);
    }

    internal void SetMessage(string? message)
    {
        Message = message;
        _observer.StateChanged(this);
    }

    /// <summary>结束节点：不再调度新节点，打断等待。</summary>
    internal void RequestEnd()
    {
        EndRequested = true;
        EndCts.Cancel();
    }

    /// <summary>后台分支里出了没被出错策略接住的错：整个运行中止（不等到主流程结束）。</summary>
    internal void Fail(Exception ex)
    {
        if (Interlocked.CompareExchange(ref _fatal, ex, null) == null) StopCts.Cancel();
    }

    // ---- 进度 ----

    public int CompletedNodes => Volatile.Read(ref _completed);
    public int TotalNodes => Math.Max(Volatile.Read(ref _total), CompletedNodes);

    internal void NodeCompleted()
    {
        Interlocked.Increment(ref _completed);
        _observer.Progress(this);
    }

    /// <summary>调整总节点数：固定次数循环预先加上多出来的次数，条件循环每多一次加一遍，条件判断减掉没走的分支。</summary>
    internal void AddTotal(int count)
    {
        if (count == 0) return;
        Interlocked.Add(ref _total, count);
        _observer.Progress(this);
    }

    internal void RestoreProgress(int completed, int total)
    {
        _completed = completed;
        _total = total;
    }

    // ---- 节点状态 ----

    internal void ReportNode(NodeStatusChangedDto e) => _observer.NodeStatus(this, e);

    // ---- 变量 ----

    public IReadOnlyDictionary<string, object?> Variables => new Dictionary<string, object?>(_variables, StringComparer.Ordinal);

    internal void SetVariable(string name, object? value, string? nodeId)
    {
        _variables[name] = value;
        _observer.Variable(this, name, value, nodeId);
        _observer.CheckpointNeeded(this);
    }

    internal void RestoreVariable(string name, object? value) => _variables[name] = value;

    public bool TryGetVariable(string name, out object? value) => _variables.TryGetValue(name, out value);

    // ---- 设备命令输出（「设备名.命令.输出」要用） ----

    internal void RecordOutput(string deviceId, string command, Dictionary<string, object?> values, DateTimeOffset at)
    {
        lock (_outputLock)
            _outputs[(deviceId, command)] = new OutputCheckpoint(deviceId, command, ++_outputSeq, at, values);
    }

    internal List<OutputCheckpoint> SnapshotOutputs()
    {
        lock (_outputLock) return _outputs.Values.OrderBy(o => o.Seq).ToList();
    }

    internal void RestoreOutputs(IEnumerable<OutputCheckpoint> outputs)
    {
        lock (_outputLock)
        {
            foreach (var o in outputs)
            {
                _outputs[(o.DeviceId, o.Command)] = o;
                _outputSeq = Math.Max(_outputSeq, o.Seq);
            }
        }
    }

    public bool TryGetCommandOutput(IReadOnlyCollection<string>? deviceIds, string command, string variable, out object? value)
    {
        lock (_outputLock)
        {
            foreach (var o in _outputs.Values.Where(o => o.Command == command).OrderByDescending(o => o.Seq))
            {
                if (deviceIds != null && !deviceIds.Contains(o.DeviceId, StringComparer.OrdinalIgnoreCase)) continue;
                if (o.Values.TryGetValue(variable, out value)) return true;
            }
        }
        value = null;
        return false;
    }

    private readonly System.Collections.Concurrent.ConcurrentDictionary<string, IReadOnlyDictionary<string, string>> _resolvedInputs = new(StringComparer.Ordinal);

    /// <summary>设备命令参数里的 $变量 换成了什么（按步骤路径）：这一步做完时带进运行记录。</summary>
    internal void NoteResolvedInputs(string path, IReadOnlyDictionary<string, string> inputs) => _resolvedInputs[path] = inputs;

    internal IReadOnlyDictionary<string, string>? TakeResolvedInputs(string path) => _resolvedInputs.TryRemove(path, out var v) ? v : null;

    public bool TryGetCommandOutputTime(IReadOnlyCollection<string>? deviceIds, string command, string variable, out DateTimeOffset at)
    {
        lock (_outputLock)
        {
            foreach (var o in _outputs.Values.Where(o => o.Command == command).OrderByDescending(o => o.Seq))
            {
                if (deviceIds != null && !deviceIds.Contains(o.DeviceId, StringComparer.OrdinalIgnoreCase)) continue;
                if (o.Values.ContainsKey(variable)) { at = o.At; return true; }
            }
        }
        at = default;
        return false;
    }

    public string? DeviceIdByDisplayName(string displayName)
    {
        if (_displayToId.TryGetValue(displayName, out var id)) return id;
        foreach (var (name, devId) in _displayToId)
            if (string.Equals(name, displayName, StringComparison.OrdinalIgnoreCase)) return devId;
        // 存档里没有显示名的设备，允许直接写设备 ID
        return Flow.DeviceIds.Contains(displayName, StringComparer.Ordinal) ? displayName : null;
    }

    public IReadOnlyCollection<string> DeviceIdsByBaseName(string baseName)
        => _displayToId.Where(p => p.Key.StartsWith(baseName + "#", StringComparison.OrdinalIgnoreCase)).Select(p => p.Value).ToList();

    // ---- 后台分支（后台循环、「不等待」的并行分支、WaitAny 剩下的分支） ----

    internal void TrackBackground(Task task)
    {
        lock (_bgLock) _background.Add(task);
        _ = task.ContinueWith(t =>
        {
            lock (_bgLock) _background.Remove(t);
        }, TaskContinuationOptions.ExecuteSynchronously);
    }

    /// <summary>
    /// 等所有后台分支做完（做完时又起了新的后台分支也会等）。limit 为 null 时不限时，
    /// 但运行被停止 / 中止以后最多再等 graceAfterStop（停下时放弃的设备命令不能让运行永远收不了尾）。
    /// </summary>
    internal async Task WaitBackgroundAsync(TimeSpan? limit, TimeSpan? graceAfterStop = null)
    {
        DateTime? deadline = limit is { } l ? DateTime.UtcNow + l : null;
        var stopped = Task.Delay(Timeout.Infinite, StopCts.Token).ContinueWith(_ => { }, TaskScheduler.Default);
        while (true)
        {
            Task[] tasks;
            lock (_bgLock) tasks = _background.ToArray();
            if (tasks.Length == 0) return;
            if (deadline == null && StopRequested && graceAfterStop is { } g) deadline = DateTime.UtcNow + g;

            var all = Task.WhenAll(tasks);
            var waits = new List<Task> { all };
            if (deadline is { } d)
            {
                var left = d - DateTime.UtcNow;
                if (left <= TimeSpan.Zero) return;
                waits.Add(Task.Delay(left));
            }
            else if (graceAfterStop != null)
            {
                waits.Add(stopped);   // 停止时醒来，换成限时等
            }

            var first = await Task.WhenAny(waits).ConfigureAwait(false);
            if (first != all)
            {
                if (deadline is { } d2 && DateTime.UtcNow >= d2) return;
                continue;
            }
            try { await all.ConfigureAwait(false); }
            catch (Exception) { /* 后台分支自己的错已经经 Fail 记下，这里只等它们结束 */ }
        }
    }

    internal int BackgroundCount
    {
        get { lock (_bgLock) return _background.Count; }
    }

    // ---- 对外 ----

    public FlowRunDto ToDto()
    {
        var active = Frames.ActiveNodes()
            .Select(f => new ActiveNodeDto(f.NodeId ?? "", f.DisplayName ?? "", f.Path, f.StartedAt, f.Background))
            .ToList();
        FlowRunState state;
        string? message, error;
        DateTimeOffset? ended;
        List<PauseSpanDto> pauses;
        PauseInfoDto? info;
        lock (_stateLock)
        {
            state = _state;
            message = Message;
            error = Error;
            ended = EndedAt;
            pauses = _pauses.ToList();
            info = PauseInfo;
        }
        var pause = state is FlowRunState.Pausing or FlowRunState.Paused or FlowRunState.Resuming ? info : null;
        if (pause != null) pauses.Add(new PauseSpanDto(pause.At, null, pause.By, pause.Reason, pause.Manual));
        return new FlowRunDto(RunId, Flow.FlowId, Flow.Version, Flow.Name, state, Simulation, StartedAt, ended,
            CompletedNodes, TotalNodes, active, message, error, Recovered, Flow.ParameterOverrides, pause, pauses.Count > 0 ? pauses : null,
            IsTerminal || HeldNow == null ? Flow.DeviceIds : HeldNow(), Flow.ProjectId,
            IsTerminal ? null : WaitingNow?.Invoke(), TurnDevices.Count > 0 ? TurnDevices.OrderBy(x => x, StringComparer.Ordinal).ToList() : null);
    }

    internal RunCheckpoint ToCheckpoint(DateTimeOffset now) => new(
        Format: RunCheckpoint.CurrentFormat,
        RunId: RunId,
        Flow: Flow,
        State: State,
        Simulation: Simulation,
        StartedAt: StartedAt,
        SavedAt: now,
        CompletedNodes: CompletedNodes,
        TotalNodes: TotalNodes,
        EndRequested: EndRequested,
        Variables: new Dictionary<string, object?>(_variables, StringComparer.Ordinal),
        Outputs: SnapshotOutputs(),
        Frames: Frames.Snapshot(),
        Pauses: PausesForCheckpoint(now),
        Devices: DeviceConfigs?.ToList(),
        HeldTurns: TurnsNow?.Invoke() is { Count: > 0 } t ? t.ToList() : null,
        NodeEnds: NodeEnds.IsEmpty ? null : new Dictionary<string, DateTimeOffset>(NodeEnds, StringComparer.Ordinal));

    // 存检查点时：停过的几段 + 正在停的那段（先当它停到现在）
    private List<PauseSpanDto> PausesForCheckpoint(DateTimeOffset now)
    {
        lock (_stateLock)
        {
            var list = _pauses.ToList();
            if (PauseInfo is { } p && list.Count < 200) list.Add(new PauseSpanDto(p.At, now, p.By, p.Reason, p.Manual));
            return list;
        }
    }
}

public sealed record OutputCheckpoint(string DeviceId, string Command, long Seq, DateTimeOffset At, Dictionary<string, object?> Values);

/// <summary>检查点文件的内容。定义整份存进去：恢复时不依赖之后的部署。</summary>
public sealed record RunCheckpoint(
    int Format,
    string RunId,
    FlowDefinition Flow,
    FlowRunState State,
    bool Simulation,
    DateTimeOffset StartedAt,
    DateTimeOffset SavedAt,
    int CompletedNodes,
    int TotalNodes,
    bool EndRequested,
    Dictionary<string, object?> Variables,
    List<OutputCheckpoint> Outputs,
    List<FrameCheckpoint> Frames,
    // 停过的几段（续跑时接回来，曲线上画）；旧的检查点没有
    List<PauseSpanDto>? Pauses = null,
    // 这次运行用到的设备的部署设置：重启后最后部署的不一定是这个项目，按它把设备补回来；旧的检查点没有
    List<DeviceInstanceConfig>? Devices = null,
    // 存的时候正借着的轮流用设备：重启后它们先「要人看」，确认过才借出去
    List<string>? HeldTurns = null,
    // 每一步做完的时间（续跑时时间窗接着算）
    Dictionary<string, DateTimeOffset>? NodeEnds = null)
{
    public const int CurrentFormat = 1;
}
