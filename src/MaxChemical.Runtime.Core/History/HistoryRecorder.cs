using System.Globalization;
using System.Text.Json;
using MaxChemical.Contracts;
using MaxChemical.Runtime.Core.Alarms;
using MaxChemical.Runtime.Core.Flows;
using MaxChemical.Runtime.Core.Tags;
using Microsoft.Extensions.Hosting;
using Microsoft.Extensions.Logging;
using Microsoft.Extensions.Options;

namespace MaxChemical.Runtime.Core.History;

/// <summary>
/// 把运行时发生的事记下来（架构 4.7），交给 HistoryWriter 写库：
///   - 每一次运行：开始时一条，状态每变一次覆盖一次（谁点的开始由接口告诉这里）；
///   - 每一步：做完（成功 / 失败 / 跳过 / 重试前那次 / 被打断）写一条，循环里同一步每遍各一条；
///   - 变量每次变化；
///   - 运行期间出现的报警（确认、恢复也更新），流程出错报的那条也算这次运行的；
///   - 运行期间的设备读数（替代旧程序的 AutoCollectService）：从 Tag Store 采样，值变了超过死区至少隔 SampleMinSeconds、
///     没变也每 SampleMaxSeconds 写一笔。只记数值读数，只记好的（Good / Simulated），断了、过期的不记。
/// 最近几次运行的步骤还留在内存里，运行页刷新后直接从这里取（写库可能还在队列里）。
/// </summary>
public sealed class HistoryRecorder : BackgroundService
{
    private const int KeepInMemory = 5;

    private readonly FlowRuntime _flows;
    private readonly TagStore _tags;
    private readonly AlarmService _alarms;
    private readonly HistoryWriter _writer;
    private readonly TimeProvider _time;
    private readonly HistoryOptions _options;
    private readonly ILogger<HistoryRecorder> _logger;
    private readonly object _lock = new();
    private readonly LinkedList<RunTrack> _runs = new();   // 新的在前
    private readonly Dictionary<string, string> _alarmRuns = new(StringComparer.Ordinal);   // 报警 ID → 运行 ID
    // 每次运行：每个读数上次采的值和时间
    private readonly Dictionary<string, Dictionary<string, (double V, DateTimeOffset At)>> _lastSample = new(StringComparer.Ordinal);

    public HistoryRecorder(FlowRuntime flows, TagStore tags, AlarmService alarms, HistoryWriter writer, TimeProvider time,
        IOptions<HistoryOptions> options, ILogger<HistoryRecorder> logger)
    {
        _flows = flows;
        _tags = tags;
        _alarms = alarms;
        _writer = writer;
        _time = time;
        _options = options.Value;
        _logger = logger;
    }

    private sealed class RunTrack
    {
        public RunTrack(string runId) => RunId = runId;
        public string RunId { get; }
        public FlowRunDto? Last;
        public FlowDefinition? Flow;
        public Dictionary<string, FlowNode>? Index;
        public bool DevicesWritten;
        // 开始时的报警限值（这次用到的设备上开着的规则）
        public List<TagLimitDto>? Limits;
        public string? StartedBy;
        public string? Terminal;
        public int Seq;
        // 续跑（Runtime 重启过）：重启前的步骤从库里读回来放这里（读完前新步骤的序号从 Resumed 开始，不会和库里的撞）
        public List<NodeRecordDto> Earlier = new();
        public bool Loading;
        public bool Loaded;
        public readonly Dictionary<string, int> Open = new(StringComparer.Ordinal);       // NodeId|Path → Nodes 里的下标
        public readonly List<NodeRecordDto> Nodes = new();
        public readonly Dictionary<string, NodeStatusChangedDto> Latest = new(StringComparer.Ordinal);
    }

    public override Task StartAsync(CancellationToken cancellationToken)
    {
        Attach();
        return base.StartAsync(cancellationToken);
    }

    /// <summary>订阅运行时的事件（测试里不开采样循环、只订阅时直接调）。</summary>
    internal void Attach()
    {
        _flows.RunChanged += OnRunChanged;
        _flows.NodeStatusChanged += OnNode;
        _flows.VariableChanged += OnVariable;
        _flows.ProgressChanged += OnProgress;
        _alarms.Changed += OnAlarm;
    }

    public override async Task StopAsync(CancellationToken cancellationToken)
    {
        await base.StopAsync(cancellationToken).ConfigureAwait(false);
        _flows.RunChanged -= OnRunChanged;
        _flows.NodeStatusChanged -= OnNode;
        _flows.VariableChanged -= OnVariable;
        _flows.ProgressChanged -= OnProgress;
        _alarms.Changed -= OnAlarm;
    }

    // ================= 接口用 =================

    /// <summary>开始运行的接口告诉这里是谁、在哪点的开始。</summary>
    public void NoteStarter(string runId, string? who, string? terminal)
    {
        lock (_lock)
        {
            var t = Track(runId);
            t.StartedBy = who;
            t.Terminal = terminal;
            // 在锁里入队：和流程线程的状态变化排好先后，库里不会被旧状态盖掉
            if (t.Last != null) _writer.Enqueue(new RunItem(ToExperiment(t.Last, t)));
        }
    }

    /// <summary>这次运行的步骤：内存里有就用内存的（含正在做的），没有就从库里读。</summary>
    public async Task<IReadOnlyList<NodeRecordDto>> NodesAsync(string runId, CancellationToken ct)
    {
        lock (_lock)
            if (Find(runId) is { } t && (t.Nodes.Count > 0 || t.Earlier.Count > 0)) return t.Earlier.Concat(t.Nodes).ToList();
        return await _writer.Store.NodesAsync(runId, ct).ConfigureAwait(false);
    }

    /// <summary>运行页刷新后用：每一步最近一次的状态（和 SignalR 推的 NodeStatusChanged 一样的格式）。</summary>
    public async Task<IReadOnlyDictionary<string, NodeStatusChangedDto>> LatestAsync(string runId, CancellationToken ct)
    {
        lock (_lock)
            if (Find(runId) is { } t && t.Latest.Count > 0 && !t.Loading) return new Dictionary<string, NodeStatusChangedDto>(t.Latest);
        var nodes = await _writer.Store.NodesAsync(runId, ct).ConfigureAwait(false);
        var latest = new Dictionary<string, NodeStatusChangedDto>(StringComparer.Ordinal);
        foreach (var n in nodes.OrderBy(n => n.Seq))
            latest[n.NodeId] = new NodeStatusChangedDto(runId, n.NodeId, n.DisplayName, n.Path, n.Status, n.EndedAt ?? n.StartedAt, n.Error, n.Attempt, n.Outputs);
        return latest;
    }

    /// <summary>
    /// 库里的状态还是「在跑」，但 Runtime 现在不在跑它（Runtime 中途退出过、没来得及写结束）：显示成 Interrupted。
    /// </summary>
    public ExperimentDto Fix(ExperimentDto e)
    {
        if (e.State is nameof(FlowRunState.Completed) or nameof(FlowRunState.Stopped) or nameof(FlowRunState.Error) or "Unknown") return e;
        if (_flows.Active().Any(c => c.RunId == e.RunId)) return e;
        return e with { State = "Interrupted" };
    }

    /// <summary>这次运行内存里还有最新的（库里可能还没写到）。</summary>
    public ExperimentDto? Live(string runId)
    {
        lock (_lock)
            return Find(runId) is { Last: { } last } t ? ToExperiment(last, t) : null;
    }

    // ================= 事件 =================

    private void OnRunChanged(object? sender, FlowRunDto run)
    {
        lock (_lock)
        {
            var t = Track(run.RunId);
            t.Last = run;
            if (t.Flow == null && _flows.GetRunFlow(run.RunId) is { } flow)
            {
                t.Flow = flow;
                t.Index = Index(flow.Nodes);
            }
            if (t.Limits == null)
            {
                // 记下开始时开着的报警限值（读数是工作站上所有设备都记，限值也都记）：以后改了规则，这次的曲线上还是当时的线。
                // 重启后续跑的不重记，库里的留着
                t.Limits = run.Recovered ? new List<TagLimitDto>() : _alarms.Rules().Where(r => r.Enabled)
                    .Select(r => new TagLimitDto(r.Tag, r.Direction, r.Limit, r.Priority)).Take(200).ToList();
            }
            // 在锁里入队（入队不等写库）：同一次运行的状态按先后进队列
            _writer.Enqueue(new RunItem(ToExperiment(run, t)));
            if (!t.DevicesWritten && t.Flow is { } f)
            {
                t.DevicesWritten = true;
                _writer.Enqueue(new DevicesItem(run.RunId, f.DeviceIds
                    .Select(id => new ExperimentDeviceDto(id, f.DeviceDisplayNames.TryGetValue(id, out var n) ? n : null)).ToList()));
            }
            // Runtime 重启后等人选怎么续跑：这时候还没有步骤在做，在后台把重启前的步骤读回来（不在流程线程上读库）
            if (run.Recovered && !t.Loading && !t.Loaded && t.Nodes.Count == 0)
            {
                t.Loading = true;
                _ = Task.Run(() => LoadEarlierAsync(t));
            }
        }
    }

    private async Task LoadEarlierAsync(RunTrack t)
    {
        IReadOnlyList<NodeRecordDto> nodes;
        try
        {
            nodes = await _writer.Store.NodesAsync(t.RunId, CancellationToken.None).WaitAsync(TimeSpan.FromSeconds(30)).ConfigureAwait(false);
        }
        catch (Exception ex)
        {
            _logger.LogWarning(ex, "续跑的 {RunId}：读不到重启前的步骤记录（运行页只显示重启后的）", t.RunId);
            nodes = Array.Empty<NodeRecordDto>();
        }
        lock (_lock)
        {
            t.Earlier = nodes.ToList();
            foreach (var n in nodes)
                if (!t.Latest.ContainsKey(n.NodeId))
                    t.Latest[n.NodeId] = new NodeStatusChangedDto(t.RunId, n.NodeId, n.DisplayName, n.Path, n.Status, n.EndedAt ?? n.StartedAt, n.Error, n.Attempt, n.Outputs);
            // 还没开始编号：接着库里的往下编；已经按 Resumed 编了就不动
            if (t.Seq == 0 && nodes.Count > 0) t.Seq = nodes.Max(n => n.Seq);
            t.Loaded = true;
            t.Loading = false;
        }
    }

    /// <summary>续跑时库里的步骤还没读回来就开始做新步骤：序号从这里开始，不会和重启前的撞（排序也在它们后面）。</summary>
    private const int Resumed = 1_000_000;

    private void OnNode(object? sender, NodeStatusChangedDto e)
    {
        lock (_lock)
        {
            NodeRecordDto done;
            var t = Track(e.RunId);
            if (t.Seq == 0 && t.Nodes.Count == 0 && !t.Loaded && (t.Loading || t.Last?.Recovered == true)) t.Seq = Resumed;
            t.Latest[e.NodeId] = e;
            var key = e.NodeId + "|" + e.Path;
            if (e.Status == NodeRunStatus.Running)
            {
                // 同一步还开着（重试时先报 Retrying 再报 Running，不会走到这里；保险起见先按被打断关掉）
                if (t.Open.Remove(key, out var stale))
                    t.Nodes[stale] = t.Nodes[stale] with { Status = NodeRunStatus.Cancelled, EndedAt = e.At };
                t.Open[key] = t.Nodes.Count;
                t.Nodes.Add(NewRecord(t, e));
                return;
            }
            if (t.Open.Remove(key, out var idx))
            {
                var open = t.Nodes[idx];
                done = open with
                {
                    Status = e.Status,
                    EndedAt = e.At,
                    DurationMs = Math.Max(0, (e.At - open.StartedAt).TotalMilliseconds),
                    Error = e.Error,
                    Attempt = Math.Max(1, e.Attempt),
                    Outputs = e.Outputs is { Count: > 0 } o ? Plain(o) : null,
                    Inputs = e.Inputs ?? open.Inputs,
                };
                t.Nodes[idx] = done;
            }
            else
            {
                // 没看到开始（跳过的、Runtime 重启后才结束的）：开始 = 结束
                done = NewRecord(t, e) with { Status = e.Status, EndedAt = e.At, DurationMs = 0, Outputs = e.Outputs is { Count: > 0 } o ? Plain(o) : null };
                if (e.Inputs != null) done = done with { Inputs = e.Inputs };
                t.Nodes.Add(done);
            }
            _writer.Enqueue(new NodeItem(done));
        }
    }

    /// <summary>进度只更新内存里的（历史页看在跑的那次用）；库里的跟着下一次状态变化一起写。</summary>
    private void OnProgress(object? sender, RunProgressDto e)
    {
        lock (_lock)
            if (Find(e.RunId) is { Last: { } last } t)
                t.Last = last with { CompletedNodes = e.CompletedNodes, TotalNodes = e.TotalNodes };
    }

    private void OnVariable(object? sender, VariableChangedDto e)
    {
        var (text, type) = Describe(e.Value);
        _writer.Enqueue(new VariableItem(e.RunId, new VariableRecordDto(e.Name, text, type, e.NodeId, e.At)));
    }

    private void OnAlarm(object? sender, AlarmDto a)
    {
        string? runId;
        lock (_lock)
        {
            if (!_alarmRuns.TryGetValue(a.Id, out runId))
            {
                // 设备的报警记到占着这台设备的实验；别的（没分给谁的设备、系统报警）记到最近开始的那个
                var owner = a.DeviceId != null ? _flows.RunUsing(a.DeviceId) : null;
                var c = owner is { } o && !IsTerminal(o.State) ? o : _flows.Active().LastOrDefault();
                runId = a.Key.StartsWith("flow:", StringComparison.Ordinal) ? a.Key[5..]
                    : c != null && !IsTerminal(c.State) && a.RaisedAt >= c.StartedAt ? c.RunId
                    : null;
                if (runId == null) return;
                _alarmRuns[a.Id] = runId;
                if (_alarmRuns.Count > 2000)
                    foreach (var k in _alarmRuns.Keys.Take(500).ToList()) _alarmRuns.Remove(k);
            }
        }
        _writer.Enqueue(new AlarmItem(runId, new ExperimentAlarmDto(a.Id, a.Title, a.Priority, a.Source, a.DeviceName, a.Tag, a.Value, a.Limit, a.Unit,
            a.RaisedAt, a.ReturnedAt, a.AckedAt, a.AckedBy, a.Context)));
    }

    // ================= 设备读数采样 =================

    protected override async Task ExecuteAsync(CancellationToken stoppingToken)
    {
        while (!stoppingToken.IsCancellationRequested)
        {
            try
            {
                Sample();
            }
            catch (Exception ex)
            {
                _logger.LogError(ex, "采样设备读数出错");
            }
            try
            {
                await Task.Delay(TimeSpan.FromSeconds(1), _time, stoppingToken).ConfigureAwait(false);
            }
            catch (OperationCanceledException)
            {
                break;
            }
        }
    }

    /// <summary>采样一轮（测试里直接调）。</summary>
    internal void Sample()
    {
        var runs = _flows.Active().Where(r => !IsTerminal(r.State) && r.State != FlowRunState.Recovering).ToList();
        // 不在跑了的运行：上次采到哪儿忘掉
        foreach (var id in _lastSample.Keys.Where(id => runs.All(r => r.RunId != id)).ToList()) _lastSample.Remove(id);
        if (runs.Count == 0) return;

        var now = _time.GetLocalNow();
        var tags = _tags.Snapshot();
        foreach (var run in runs)
        {
            FlowDefinition? flow;
            lock (_lock)
            {
                // 这次运行的记录还没进队列（刚开始的那一下）：先不采，免得读数比运行记录先写（MySQL 外键会拒）
                if (Find(run.RunId) is not { Last: not null } t) continue;
                flow = t.Flow;
            }
            if (!_lastSample.TryGetValue(run.RunId, out var seen)) _lastSample[run.RunId] = seen = new Dictionary<string, (double V, DateTimeOffset At)>();
            SampleRun(run, flow, tags, seen, now);
        }
    }

    // 一次运行采哪些设备：它自己用的，加上没分给任何实验的（冷水机、环境读数……）；分给别的实验的不采
    private void SampleRun(FlowRunDto run, FlowDefinition? flow, IReadOnlyList<TagDto> tags, Dictionary<string, (double V, DateTimeOffset At)> seen, DateTimeOffset now)
    {
        var min = TimeSpan.FromSeconds(Math.Max(0.5, _options.SampleMinSeconds));
        var max = TimeSpan.FromSeconds(Math.Max(_options.SampleMinSeconds, _options.SampleMaxSeconds));
        foreach (var tag in tags)
        {
            if (tag.DeviceId == null || tag.Value is not double v || !double.IsFinite(v)) continue;
            if (tag.Quality is not (TagQuality.Good or TagQuality.Simulated)) continue;
            if (_flows.Arbiter.OwnerOf(tag.DeviceId) is { } owner && owner != run.RunId) continue;
            if (seen.TryGetValue(tag.Tag, out var last))
            {
                var since = now - last.At;
                var changed = Math.Abs(v - last.V) > _options.Deadband * Math.Max(Math.Abs(last.V), 1e-9);
                if (!(changed && since >= min) && since < max) continue;
            }
            seen[tag.Tag] = (v, now);
            var deviceName = flow != null && flow.DeviceDisplayNames.TryGetValue(tag.DeviceId, out var n) ? n : null;
            _writer.Enqueue(new SampleItem(run.RunId, tag.DeviceId, deviceName, tag.Name, tag.DisplayName, string.IsNullOrEmpty(tag.Unit) ? null : tag.Unit, v, now));
        }
    }

    // ================= 小工具 =================

    private RunTrack Track(string runId)
    {
        var t = Find(runId);
        if (t != null) return t;
        t = new RunTrack(runId);
        _runs.AddFirst(t);
        while (_runs.Count > KeepInMemory) _runs.RemoveLast();
        return t;
    }

    private RunTrack? Find(string runId)
    {
        foreach (var t in _runs)
            if (t.RunId == runId) return t;
        return null;
    }

    private static NodeRecordDto NewRecord(RunTrack t, NodeStatusChangedDto e)
    {
        FlowNode? node = null;
        t.Index?.TryGetValue(e.NodeId, out node);
        var cmd = node as DeviceCommandNode;
        return new NodeRecordDto(e.RunId, ++t.Seq, e.NodeId, e.DisplayName, e.Path, KindOf(node), cmd?.DeviceId,
            cmd == null ? null : cmd.DeviceName ?? (t.Flow!.DeviceDisplayNames.TryGetValue(cmd.DeviceId, out var dn) ? dn : null),
            cmd?.CommandName, e.Status, e.At, null, null, Math.Max(1, e.Attempt), e.Error,
            cmd is { Parameters.Count: > 0 } ? cmd.Parameters : null, null);
    }

    private static string KindOf(FlowNode? node) => node switch
    {
        DeviceCommandNode => "deviceCommand",
        IfNode => "if",
        LoopNode => "loop",
        ParallelNode => "parallel",
        WaitNode => "wait",
        SetVariableNode => "setVariable",
        EndNode => "end",
        LogNode => "log",
        NotifyNode => "notify",
        HoldNode => "hold",
        SampleNode => "sample",
        RegulateStartNode => "regulateStart",
        RegulateSetNode => "regulateSet",
        RegulateStopNode => "regulateStop",
        RegulateWaitNode => "regulateWait",
        _ => "unknown",
    };

    private static Dictionary<string, FlowNode> Index(IEnumerable<FlowNode> nodes)
    {
        var map = new Dictionary<string, FlowNode>(StringComparer.Ordinal);
        void Walk(IEnumerable<FlowNode> list)
        {
            foreach (var n in list)
            {
                map.TryAdd(n.NodeId, n);
                switch (n)
                {
                    case IfNode i: Walk(i.Then); Walk(i.Else); break;
                    case LoopNode l: Walk(l.Body); break;
                    case ParallelNode p: foreach (var b in p.Branches) Walk(b); break;
                    case HoldNode h: Walk(h.Body); break;
                }
            }
        }
        Walk(nodes);
        return map;
    }

    private ExperimentDto ToExperiment(FlowRunDto r, RunTrack t) => new(
        r.RunId, r.FlowName, t.Flow?.ProjectId, t.Flow?.ProjectName, r.FlowVersion, r.State.ToString(), r.Simulation, r.StartedAt, r.EndedAt,
        r.EndedAt is { } end ? Math.Round((end - r.StartedAt).TotalSeconds, 3) : null,
        r.TotalNodes, r.CompletedNodes, r.Message, r.Error, t.StartedBy, t.Terminal, r.ParameterOverrides, r.Recovered, Pauses: r.Pauses, Limits: t.Limits is { Count: > 0 } lim ? lim : null);

    private static bool IsTerminal(FlowRunState s) => s is FlowRunState.Completed or FlowRunState.Stopped or FlowRunState.Error;

    /// <summary>设备输出里可能有任意对象：转成能写成 JSON 的样子（数字、字符串、true/false，其余转字符串）。</summary>
    private static IReadOnlyDictionary<string, object?> Plain(IReadOnlyDictionary<string, object?> o) =>
        o.ToDictionary(p => p.Key, p => p.Value switch
        {
            null => null,
            double d => double.IsFinite(d) ? d : (object)d.ToString(CultureInfo.InvariantCulture),
            float f => double.IsFinite(f) ? (double)f : (object)f.ToString(CultureInfo.InvariantCulture),
            int or long or short or byte or decimal or bool or string => p.Value,
            JsonElement je => je,
            DateTime dt => dt.ToString("O", CultureInfo.InvariantCulture),
            DateTimeOffset dto => dto.ToString("O", CultureInfo.InvariantCulture),
            _ => Convert.ToString(p.Value, CultureInfo.InvariantCulture),
        });

    private static (string? Text, string Type) Describe(object? v) => v switch
    {
        null => (null, "Null"),
        string s => (s, "String"),
        bool b => (b ? "true" : "false", "Boolean"),
        double d => (d.ToString("R", CultureInfo.InvariantCulture), "Double"),
        float f => (f.ToString("R", CultureInfo.InvariantCulture), "Double"),
        int or long or short or byte => (Convert.ToString(v, CultureInfo.InvariantCulture), "Integer"),
        decimal m => (m.ToString(CultureInfo.InvariantCulture), "Double"),
        DateTime dt => (dt.ToString("O", CultureInfo.InvariantCulture), "DateTime"),
        DateTimeOffset dto => (dto.ToString("O", CultureInfo.InvariantCulture), "DateTime"),
        _ => (JsonSerializer.Serialize(v, HistoryStore.Json), v.GetType().Name),
    };
}
