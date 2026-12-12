using MaxChemical.Contracts;
using MaxChemical.Runtime.Core.Flows;
using MaxChemical.Runtime.Core.Tags;
using Microsoft.Extensions.Logging;

namespace MaxChemical.Runtime.Core.Loops;

/// <summary>
/// 控制回路（docs/architecture/控制回路设计.md，第 1 批：骨架）。和联锁并列的一层：
/// 联锁管「这个量不许过线」，回路管「把这个量稳在目标上」。
///
/// 一个回路在跑的时候，每隔一个周期：从 Tag 读测量 → 算法算一次 → 限幅 → 叫执行设备的那条指令把输出写出去 → 把目标 / 实际 / 输出写进 Tag
/// （loop.回路ID.target / measured / output / state，界面和历史记录从这里拿）。
///
/// 谁来叫它：
///   流程里的「开始调节 / 改目标 / 停止调节」三种步骤；
///   FlowRuntime 在流程暂停、恢复、停止、完成、出错时（按回路上写的 OnPause、SafeOutput 办）；
///   SafeStateService 在设备要进安全态之前（先把往这台设备写的回路停掉，不写设备，设备自己进安全态）。
///
/// 回路自己的保护：测量连着 FaultAfter 次读不到、或者输出连着 FaultAfter 次写不进去 → 写安全输出、自己停、状态 faulted、通知出去。
/// 这不是联锁：不管回路在干什么都不许过线的那些事，照旧在联锁里配。
/// </summary>
public sealed class ControlLoopService
{
    /// <summary>测量 / 输出连着几次不行就停。</summary>
    public const int FaultAfter = 3;

    /// <summary>把一个数写给设备：设备 ID、指令名、参数名、数值 → 出错的原因（成功是 null）。FlowRuntime 接上（走的是和流程步骤一样的设备通道）。</summary>
    public delegate Task<string?> OutputWriter(string deviceId, string command, string parameter, double value, CancellationToken ct);

    private readonly TagStore _tags;
    private readonly TimeProvider _time;
    private readonly ILogger<ControlLoopService> _logger;
    private readonly object _lock = new();
    private readonly Dictionary<(string Run, string Loop), Instance> _loops = new();

    public ControlLoopService(TagStore tags, ILogger<ControlLoopService> logger, TimeProvider? time = null)
    {
        _tags = tags;
        _logger = logger;
        _time = time ?? TimeProvider.System;
    }

    public OutputWriter? Writer { get; set; }

    /// <summary>测试用：不起后台定时，由测试自己一下一下地叫 TickAllAsync。</summary>
    internal bool ManualTicks { get; set; }

    /// <summary>回路的状态变了（开始、暂停、恢复、停、出问题）。</summary>
    public event Action<ControlLoopStatusDto>? Changed;

    /// <summary>回路因为自己的保护停了（测量读不到 / 输出写不进）：运行 ID、回路、原因。</summary>
    public event Action<string, ControlLoopDefinition, string>? Faulted;

    private sealed class Instance
    {
        public required string RunId;
        public required ControlLoopDefinition Def;
        public required IControlAlgorithm Algorithm;
        public double Target;
        public double? Measured;
        public double? Output;
        public string State = "running";
        public DateTimeOffset StartedAt;
        public DateTimeOffset? LastCycleAt;
        public string? Message;
        public int MissedReads, FailedWrites, FailedSolves;
        public CancellationTokenSource Cts = new();
        public readonly SemaphoreSlim Gate = new(1, 1);

        public ControlLoopStatusDto ToDto() => new(RunId, Def.Id, Def.Name, State, Target, Measured, Output, StartedAt, LastCycleAt, Message);
    }

    public IReadOnlyList<ControlLoopStatusDto> Snapshot(string? runId = null)
    {
        lock (_lock) return _loops.Values.Where(i => runId == null || i.RunId == runId).Select(i => i.ToDto()).ToList();
    }

    public bool IsRunning(string runId, string loopId)
    {
        lock (_lock) return _loops.ContainsKey((runId, loopId));
    }

    // ---- 流程步骤叫的 ----

    /// <summary>开始调节。这个回路已经在调就只换目标。</summary>
    public void Start(string runId, ControlLoopDefinition def, double target)
    {
        Instance instance;
        lock (_lock)
        {
            if (_loops.TryGetValue((runId, def.Id), out var existing))
            {
                existing.Target = target;
                _logger.LogInformation("回路「{Loop}」已经在调，目标改成 {Target}", def.Name, target);
                Publish(existing);
                return;
            }
        }
        // 算法在锁外面准备（MPC 要起小程序、把模型发过去，可能要一两秒；用不了就在这里出错，「开始调节」那一步报出来）
        var algorithm = Create(def, runId);
        lock (_lock)
        {
            if (_loops.TryGetValue((runId, def.Id), out var raced))
            {
                // 准备算法的这一会儿别处（并行的另一路）已经把它开起来了：只换目标
                (algorithm as IDisposable)?.Dispose();
                raced.Target = target;
                Publish(raced);
                return;
            }
            instance = new Instance
            {
                RunId = runId, Def = def, Target = target, StartedAt = _time.GetLocalNow(),
                Algorithm = algorithm,
            };
            instance.Algorithm.Reset(Clamp(def, def.SafeOutput));
            _loops[(runId, def.Id)] = instance;
        }
        _logger.LogInformation("回路「{Loop}」开始调节：目标 {Target}，测量 {Tag}，输出 → {Device} 的「{Command}」，每 {Period} s 一次",
            def.Name, target, def.MeasureTag, def.OutputDeviceId, def.OutputCommand, def.PeriodSeconds);
        Publish(instance);
        if (!ManualTicks) _ = RunAsync(instance);
    }

    /// <summary>改目标。回路没在调返回 false。</summary>
    public bool SetTarget(string runId, string loopId, double target)
    {
        Instance? instance;
        lock (_lock) _loops.TryGetValue((runId, loopId), out instance);
        if (instance == null) return false;
        instance.Target = target;
        _logger.LogInformation("回路「{Loop}」目标改成 {Target}", instance.Def.Name, target);
        Publish(instance);
        return true;
    }

    /// <summary>停一个回路。writeSafe：把输出写成安全输出（设备马上要自己进安全态时不写）。返回写安全输出时出的错（没出错、没写都是 null）。</summary>
    public async Task<string?> StopAsync(string runId, string loopId, string why, bool writeSafe = true)
    {
        Instance? instance;
        lock (_lock)
        {
            if (!_loops.Remove((runId, loopId), out instance)) return null;
        }
        return await StopInstanceAsync(instance, "stopped", why, writeSafe).ConfigureAwait(false);
    }

    // ---- FlowRuntime 叫的 ----

    /// <summary>流程暂停：每个回路按自己的 OnPause 办。</summary>
    public async Task PauseRunAsync(string runId)
    {
        foreach (var instance in Of(runId))
        {
            await instance.Gate.WaitAsync().ConfigureAwait(false);
            try
            {
                if (instance.State != "running") continue;
                switch (instance.Def.OnPause)
                {
                    case "continue":
                        _logger.LogInformation("流程暂停：回路「{Loop}」照常调（它的设置是暂停时继续）", instance.Def.Name);
                        continue;
                    case "safe":
                        instance.State = "holding";
                        instance.Message = "流程暂停，输出写成了安全输出";
                        var error = await WriteAsync(instance, instance.Def.SafeOutput).ConfigureAwait(false);
                        if (error == null) instance.Output = instance.Def.SafeOutput;
                        else _logger.LogError("流程暂停：回路「{Loop}」的安全输出没写进去：{Error}", instance.Def.Name, error);
                        break;
                    default:
                        instance.State = "holding";
                        instance.Message = "流程暂停，保持现在的输出";
                        break;
                }
                _logger.LogInformation("流程暂停：回路「{Loop}」{Message}", instance.Def.Name, instance.Message);
            }
            finally { instance.Gate.Release(); }
            Publish(instance);
        }
    }

    /// <summary>流程接着跑：停着的回路从现在的输出接着调（积分从头来，不跳）。</summary>
    public void ResumeRun(string runId)
    {
        foreach (var instance in Of(runId))
        {
            if (instance.State != "holding") continue;
            instance.Algorithm.Reset(instance.Output ?? Clamp(instance.Def, instance.Def.SafeOutput));
            instance.LastCycleAt = null;
            instance.MissedReads = instance.FailedWrites = 0;
            instance.Message = null;
            instance.State = "running";
            _logger.LogInformation("流程接着跑：回路「{Loop}」接着调", instance.Def.Name);
            Publish(instance);
        }
    }

    /// <summary>流程停止 / 完成 / 出错：这次运行的回路全部停掉。返回没写进去的安全输出（回路名 → 原因）。</summary>
    public async Task<IReadOnlyDictionary<string, string>> StopRunAsync(string runId, string why, bool writeSafe = true)
    {
        var failed = new Dictionary<string, string>();
        List<Instance> mine;
        lock (_lock)
        {
            mine = _loops.Values.Where(i => i.RunId == runId).ToList();
            foreach (var i in mine) _loops.Remove((i.RunId, i.Def.Id));
        }
        foreach (var instance in mine)
        {
            var error = await StopInstanceAsync(instance, "stopped", why, writeSafe).ConfigureAwait(false);
            if (error != null) failed[instance.Def.Name] = error;
        }
        return failed;
    }

    // ---- SafeStateService 叫的 ----

    /// <summary>这些设备要进安全态了：先把往它们写的回路停掉。不写设备——它马上自己进安全态，这里再写反而可能和它打架。</summary>
    public async Task StopLoopsWritingAsync(IReadOnlyCollection<string> deviceIds, string why)
    {
        List<Instance> hit;
        lock (_lock)
        {
            hit = _loops.Values.Where(i => deviceIds.Contains(i.Def.OutputDeviceId)).ToList();
            foreach (var i in hit) _loops.Remove((i.RunId, i.Def.Id));
        }
        foreach (var instance in hit)
        {
            _logger.LogWarning("设备 {Device} 要进安全态：先停掉往它写的回路「{Loop}」", instance.Def.OutputDeviceId, instance.Def.Name);
            await StopInstanceAsync(instance, "stopped", why, writeSafe: false).ConfigureAwait(false);
        }
    }

    // ---- 每个周期 ----

    private async Task RunAsync(Instance instance)
    {
        var ct = instance.Cts.Token;
        var period = TimeSpan.FromSeconds(Math.Max(0.05, instance.Def.PeriodSeconds));
        try
        {
            while (!ct.IsCancellationRequested)
            {
                await TickAsync(instance).ConfigureAwait(false);
                await Task.Delay(period, _time, ct).ConfigureAwait(false);
            }
        }
        catch (OperationCanceledException) { /* 回路被停了 */ }
        catch (Exception ex) { _logger.LogError(ex, "回路「{Loop}」的后台任务意外退出", instance.Def.Name); }
    }

    /// <summary>测试用：所有在跑的回路各算一次。</summary>
    internal async Task TickAllAsync()
    {
        List<Instance> all;
        lock (_lock) all = _loops.Values.ToList();
        foreach (var i in all) await TickAsync(i).ConfigureAwait(false);
    }

    private async Task TickAsync(Instance instance)
    {
        string? fault;
        await instance.Gate.WaitAsync().ConfigureAwait(false);
        try
        {
            fault = await CycleAsync(instance).ConfigureAwait(false);
        }
        finally
        {
            instance.Gate.Release();
        }

        if (fault == null)
        {
            Publish(instance, quiet: true);
            return;
        }
        bool mine;
        lock (_lock) mine = _loops.Remove((instance.RunId, instance.Def.Id));
        if (!mine) return;   // 别处已经把它停了
        _logger.LogError("回路「{Loop}」自己停了：{Why}", instance.Def.Name, fault);
        await StopInstanceAsync(instance, "faulted", fault, writeSafe: true).ConfigureAwait(false);
        try { Faulted?.Invoke(instance.RunId, instance.Def, fault); }
        catch (Exception ex) { _logger.LogError(ex, "回路出问题的通知处理出错"); }
    }

    /// <summary>算一个周期。返回 null 是正常（包括这一次读不到、写不进但还没到要停的次数）；返回一句话是「该停了，为什么」。</summary>
    private async Task<string?> CycleAsync(Instance instance)
    {
        {
            if (instance.State != "running") return null;
            var def = instance.Def;
            var now = _time.GetLocalNow();

            // 1. 读测量
            var tag = _tags.Get(def.MeasureTag);
            // 模拟运行时设备读数的质量是 Simulated：也是能用的数（不然模拟跑不了带回路的流程）
            if (tag == null || tag.Quality is not (TagQuality.Good or TagQuality.Simulated) || !Values.TryToDouble(tag.Value, out var measured) || double.IsNaN(measured) || double.IsInfinity(measured))
            {
                instance.MissedReads++;
                instance.Message = tag == null ? $"读不到测量 {def.MeasureTag}" : $"测量 {def.MeasureTag} 现在不能用（{tag.Quality}）";
                _logger.LogWarning("回路「{Loop}」：{Message}（连着第 {N} 次），这一次不调、输出保持", def.Name, instance.Message, instance.MissedReads);
                return instance.MissedReads >= FaultAfter ? $"测量连着 {FaultAfter} 次读不到（{def.MeasureTag}）" : null;
            }
            instance.MissedReads = 0;
            instance.Measured = measured;

            // 2. 算，限幅，限每次变化
            var dt = instance.LastCycleAt is { } last ? Math.Max(0, (now - last).TotalSeconds) : 0;
            double wanted;
            try { wanted = instance.Algorithm.Step(instance.Target, measured, dt); }
            catch (AlgorithmFailedException ex)
            {
                // 算法这一次算不出来（MPC 小程序慢了、死了、没解出来）：输出保持不动；连着几次就停
                instance.FailedSolves++;
                instance.Message = ex.Message;
                _logger.LogWarning("回路「{Loop}」：{Message}（连着第 {N} 次），这一次不调、输出保持", def.Name, ex.Message, instance.FailedSolves);
                return instance.FailedSolves >= FaultAfter ? $"算法连着 {FaultAfter} 次算不出来（{ex.Message}）" : null;
            }
            instance.FailedSolves = 0;
            var output = Clamp(def, wanted);
            var from = instance.Output ?? Clamp(def, def.SafeOutput);
            if (def.MaxStep is { } step && step > 0) output = Math.Clamp(output, from - step, from + step);
            instance.Algorithm.Applied(output);
            instance.LastCycleAt = now;

            // 3. 写输出
            var error = await WriteAsync(instance, output).ConfigureAwait(false);
            if (error != null)
            {
                instance.FailedWrites++;
                instance.Message = $"输出没写进去：{error}";
                _logger.LogWarning("回路「{Loop}」：{Message}（连着第 {N} 次）", def.Name, instance.Message, instance.FailedWrites);
                return instance.FailedWrites >= FaultAfter ? $"输出连着 {FaultAfter} 次写不进去（{error}）" : null;
            }
            instance.FailedWrites = 0;
            instance.Output = output;
            instance.Message = null;
            return null;
        }
    }

    // ---- 小东西 ----

    private async Task<string?> StopInstanceAsync(Instance instance, string state, string why, bool writeSafe)
    {
        instance.Cts.Cancel();
        string? error = null;
        await instance.Gate.WaitAsync().ConfigureAwait(false);
        try
        {
            instance.State = state;
            instance.Message = why;
            if (writeSafe)
            {
                error = await WriteAsync(instance, instance.Def.SafeOutput).ConfigureAwait(false);
                if (error == null) instance.Output = instance.Def.SafeOutput;
                else _logger.LogError("回路「{Loop}」停了，但安全输出 {Safe} 没写进 {Device}：{Error}", instance.Def.Name, instance.Def.SafeOutput, instance.Def.OutputDeviceId, error);
            }
        }
        finally { instance.Gate.Release(); }
        (instance.Algorithm as IDisposable)?.Dispose();
        _logger.LogInformation("回路「{Loop}」停了（{Why}）{Safe}", instance.Def.Name, why, writeSafe ? (error == null ? "，输出写成了安全输出" : "，安全输出没写进去") : "，没有写设备");
        Publish(instance);
        return error;
    }

    private async Task<string?> WriteAsync(Instance instance, double value)
    {
        var writer = Writer;
        if (writer == null) return "还没有接上设备";
        try
        {
            return await writer(instance.Def.OutputDeviceId, instance.Def.OutputCommand, instance.Def.OutputParameter, value, CancellationToken.None).ConfigureAwait(false);
        }
        catch (Exception ex)
        {
            return ex.Message;
        }
    }

    private List<Instance> Of(string runId)
    {
        lock (_lock) return _loops.Values.Where(i => i.RunId == runId).ToList();
    }

    private static double Clamp(ControlLoopDefinition def, double v) => Math.Clamp(v, Math.Min(def.OutputMin, def.OutputMax), Math.Max(def.OutputMin, def.OutputMax));

    /// <summary>MPC 小程序。没接上（null）时选了 MPC 的回路开不起来。</summary>
    public IMpcWorker? Mpc { get; set; }

    private IControlAlgorithm Create(ControlLoopDefinition def, string runId) => def.Algorithm.ToLowerInvariant() switch
    {
        "pid" => new PidAlgorithm(def.Kp, def.Ki, def.Kd, def.Reverse),
        "feedpid" => new FeedPidAlgorithm(def.Kp, def.Ki, def.Kd),
        "flowpid" => new FeedPidAlgorithm(def.Kp, def.Ki, def.Kd, FeedPidAlgorithm.Profile.FlowMeter),
        "cascadepid" => new CascadePidAlgorithm(def.Kp, def.Ki, def.Kd),      // 这里 Ki、Kd 是积分时间、微分时间（秒）
        "mpc" => new MpcAlgorithm(Mpc ?? throw new InvalidOperationException($"回路「{def.Name}」选了 MPC，但这个 Runtime 没有接 MPC 小程序"), def, runId + ":" + def.Id),
        _ => throw new InvalidOperationException($"回路「{def.Name}」用的算法「{def.Algorithm}」这一版还没有"),
    };

    private void Publish(Instance instance, bool quiet = false)
    {
        var now = _time.GetLocalNow();
        var id = instance.Def.Id;
        var name = instance.Def.Name;
        _tags.Write($"loop.{id}.target", instance.Target, now, TagQuality.Good, new TagMeta(DisplayName: name + " 目标"));
        if (instance.Measured is { } m) _tags.Write($"loop.{id}.measured", m, now, TagQuality.Good, new TagMeta(DisplayName: name + " 实际"));
        if (instance.Output is { } o) _tags.Write($"loop.{id}.output", o, now, TagQuality.Good, new TagMeta(DisplayName: name + " 输出"));
        _tags.Write($"loop.{id}.state", instance.State, now, TagQuality.Good, new TagMeta(DisplayName: name + " 状态"));
        if (quiet) return;
        try { Changed?.Invoke(instance.ToDto()); }
        catch (Exception ex) { _logger.LogError(ex, "回路状态变化的通知处理出错"); }
    }
}
