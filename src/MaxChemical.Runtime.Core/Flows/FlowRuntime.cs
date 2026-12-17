using System.Security.Cryptography;
using System.Text;
using System.Text.Json;
using DevicePlugins.Devices;
using MaxChemical.Contracts;
using MaxChemical.Core;
using MaxChemical.Runtime.Core.Devices;
using MaxChemical.Runtime.Core.Flows.Execution;
using MaxChemical.Runtime.Core.Tags;
using Microsoft.Extensions.Logging;
using Microsoft.Extensions.Options;

namespace MaxChemical.Runtime.Core.Flows;

/// <summary>API 要按 HTTP 状态码返回的错误（400 请求不对 / 404 没有 / 409 现在不能做）。Message 直接给人看。</summary>
public class FlowRuntimeException : Exception
{
    public FlowRuntimeException(int status, string message) : base(message) => Status = status;
    public int Status { get; }

    public static FlowRuntimeException BadRequest(string m) => new(400, m);
    public static FlowRuntimeException NotFound(string m) => new(404, m);
    public static FlowRuntimeException Conflict(string m) => new(409, m);
}

/// <summary>
/// 流程运行时（架构 4.4）：持有当前部署（存档 + 编译好的流程），管理运行，
/// 处理暂停 / 继续 / 停止，出错收尾，写检查点，Runtime 重启后的恢复。
/// 几个实验可以同时跑（最多 Flows:MaxConcurrentRuns 个）：开始时把流程用到的设备整个分给它（ResourceArbiter，ISA-88 的单元分配），
/// 别的运行占着的设备不能用；暂停 / 停止只动这次运行自己的设备（和没分给任何运行的），急停停全部。
/// 运行状态通过事件发出去（RunChanged、NodeStatusChanged、ProgressChanged、VariableChanged），由 Runtime 推给 SignalR；
/// 引擎不等任何客户端。变量写到 Tag「var.变量名」，运行状态写到「sys.run.*」。
/// </summary>
public sealed class FlowRuntime : IRunObserver, IFlowRunControl
{
    private readonly IFlowDevices _devices;
    private readonly InteractionManager _interactions;
    private readonly CheckpointStore _checkpoints;
    private readonly TagStore _tags;
    private readonly TimeProvider _time;
    private readonly IOptionsMonitor<FlowOptions> _options;
    private readonly IOptionsMonitor<DeviceHostOptions> _deviceOptions;
    private readonly ILogger<FlowRuntime> _logger;
    private readonly FlowExecutor _executor;
    private readonly FlowCompiler _compiler = new();
    private readonly SemaphoreSlim _gate = new(1, 1);
    private readonly SemaphoreSlim _checkpointSignal = new(0, 1);
    private readonly object _historyLock = new();
    private readonly List<FlowRun> _history = new();
    private readonly IDeviceRegistry _registry;
    private readonly ResourceArbiter _arbiter;
    private readonly DeviceUsageStore? _usage;
    private Deployment? _deployment;
    // 没结束的运行（含等人决定续跑的）；_latest 是最近开始的那个（/runs/current、旧的界面看它）
    private readonly object _runsLock = new();
    private readonly List<FlowRun> _active = new();
    private volatile FlowRun? _latest;
    // 要写检查点的运行
    private readonly HashSet<string> _dirty = new(StringComparer.Ordinal);
    private int _deployCounter;
    private volatile bool _checkpointFrozen;

    public FlowRuntime(
        IFlowDevices devices,
        IDeviceRegistry registry,
        InteractionManager interactions,
        CheckpointStore checkpoints,
        TagStore tags,
        TimeProvider time,
        IOptionsMonitor<FlowOptions> options,
        IOptionsMonitor<DeviceHostOptions> deviceOptions,
        ILoggerFactory loggerFactory,
        ResourceArbiter? arbiter = null,
        DeviceUsageStore? usage = null,
        Loops.ControlLoopService? loops = null)
    {
        _devices = devices;
        _interactions = interactions;
        _checkpoints = checkpoints;
        _tags = tags;
        _time = time;
        _options = options;
        _deviceOptions = deviceOptions;
        _logger = loggerFactory.CreateLogger<FlowRuntime>();
        _registry = registry;
        _arbiter = arbiter ?? new ResourceArbiter(time);
        _usage = usage;
        if (usage != null) _arbiter.Usage = usage.Get;
        _arbiter.Changed += (_, _) => OnUnitsChanged();
        _executor = new FlowExecutor(devices, interactions, this, time, options, loggerFactory.CreateLogger("MaxChemical.Runtime.Core.Flows.FlowExecutor"));

        // 控制回路：流程里的「开始调节」这些步骤叫它；它往设备写输出走这里（和流程步骤一样的设备通道）
        Loops = loops ?? new Loops.ControlLoopService(tags, loggerFactory.CreateLogger<Loops.ControlLoopService>(), time);
        Loops.Writer = WriteLoopOutputAsync;
        Loops.Faulted += OnLoopFaulted;
        _executor.Loops = Loops;
    }

    /// <summary>控制回路（docs/architecture/控制回路设计.md）。</summary>
    public Loops.ControlLoopService Loops { get; }

    private async Task<string?> WriteLoopOutputAsync(string deviceId, string command, string parameter, double value, CancellationToken ct)
    {
        if (!_devices.TryGetDevice(deviceId, out var device)) return $"没有设备 {deviceId}";
        var cmd = device.Commands.FirstOrDefault(c => c.Name == command);
        if (cmd == null) return $"设备 {deviceId} 没有「{command}」这条指令";
        var parameters = CommandParameters.Build(cmd, new Dictionary<string, string>
        {
            [parameter] = value.ToString("R", System.Globalization.CultureInfo.InvariantCulture),
        });
        var result = await cmd.ExecuteAsync(parameters).ConfigureAwait(false);
        return result.Success ? null : result.ErrorMessage ?? "指令执行失败";
    }

    /// <summary>
    /// 回路自己出问题停了（测量读不到 / 输出写不进；它已经试过把输出写成安全输出）：报警，并把这个实验暂停下来等人看
    /// （设备保持现在的样子）。不让流程接着往下走：配方后面的步骤多半是以「这个量稳在目标上」为前提的。
    /// </summary>
    private void OnLoopFaulted(string runId, ControlLoopDefinition loop, string why)
    {
        var run = Find(runId);
        var flowName = run?.Flow.Name ?? runId;
        Alert?.Invoke($"loop:fault:{loop.Id}", $"回路「{loop.Name}」自己停了", $"「{flowName}」：{why}。实验已暂停，确认现场以后再接着跑。");
        if (run != null) _ = PauseForWaitAsync(run, $"回路「{loop.Name}」自己停了：{why}");
    }

    public event EventHandler<FlowRunDto>? RunChanged;
    public event EventHandler<NodeStatusChangedDto>? NodeStatusChanged;
    public event EventHandler<RunProgressDto>? ProgressChanged;
    public event EventHandler<VariableChangedDto>? VariableChanged;

    private sealed record Deployment(ProjectArchive Archive, FlowCompileResult Compile, string Version, DateTimeOffset At, IReadOnlyList<string> DeviceErrors, bool TrialOnly = false)
    {
        public DeploymentDto ToDto() => new(Archive.ProjectId, Archive.ProjectName, Compile.Flow?.Version, At,
            Compile.Flow?.NodeCount ?? 0, Compile.Flow?.DeviceIds ?? Array.Empty<string>(), !Compile.HasErrors, Compile.Diagnostics, DeviceErrors);
    }

    // ================= 部署 =================

    public DeploymentDto? GetDeployment() => _deployment?.ToDto();

    public FlowDefinition? GetFlow() => _deployment?.Compile.Flow;

    /// <summary>当前部署的存档（画布布局等，界面用）。</summary>
    public ProjectArchive? GetDeployedArchive() => _deployment?.Archive;

    /// <summary>
    /// 部署一份存档：（可选）按存档重新部署设备，再把流程编译成 FlowDefinition。
    /// 有运行没结束时不允许（设备注册表也会拒绝）。编译有错误时照样保存部署结果（界面要显示错误），但不能运行。
    /// </summary>
    /// <param name="rawJson">存档原文：给了就存到 Devices:SavedDeploymentFile，Runtime 重启后按它恢复设备和流程。</param>
    /// <param name="versionLabel">发布过的版本（"v7"）：流程版本写成 "v7+部署次数"，同一个发布版本部署几次都认得出是同一版。不给就是草稿。</param>
    /// <param name="trialOnly">发布过的项目的草稿：只能在模拟的设备上试跑，用到的设备里有一台是真机就不让开始。</param>
    public async Task<DeploymentDto> DeployAsync(ProjectArchive archive, bool loadDevices, CancellationToken ct, string? rawJson = null, string? versionLabel = null, bool trialOnly = false)
    {
        await _gate.WaitAsync(ct).ConfigureAwait(false);
        try
        {
            return await DeployCoreAsync(archive, loadDevices, ct, rawJson, versionLabel, trialOnly).ConfigureAwait(false);
        }
        finally
        {
            _gate.Release();
        }
    }

    /// <summary>
    /// 部署一个项目马上开始（队列、DOE 用）：两步之间不让别人换部署。
    /// reuse：现在部署的就是这个项目的这一版（发布的版本、编译没错）就不重新部署（不重连设备）。
    /// </summary>
    public async Task<(DeploymentDto Deployment, FlowRunDto Run)> DeployAndStartAsync(ProjectArchive archive, bool loadDevices, StartRunRequest request, CancellationToken ct,
        string? rawJson = null, string? versionLabel = null, bool reuse = false)
    {
        await _gate.WaitAsync(ct).ConfigureAwait(false);
        try
        {
            var same = reuse && versionLabel != null && _deployment is { } d && d.Archive.ProjectId == archive.ProjectId
                       && d.Version.StartsWith(versionLabel + "+", StringComparison.Ordinal) && !d.Compile.HasErrors;
            // 先看要用的设备是不是被别的实验占着：占着就不部署（不然排队一直重试，每次都把空着的设备重连一遍）
            ThrowIfFull();
            if (!same)
            {
                var probe = _compiler.Compile(archive, _devices, "probe").Flow;
                _arbiter.ThrowIfBusy(null, probe?.DeviceIds ?? archive.Devices.Select(x => x.Id).ToList(),
                    probe?.DeviceDisplayNames ?? archive.DeviceDisplayNames);
            }
            var dep = same ? _deployment!.ToDto() : await DeployCoreAsync(archive, loadDevices, ct, rawJson, versionLabel).ConfigureAwait(false);
            var run = await StartCoreAsync(request with { DeploymentVersion = null }, ct).ConfigureAwait(false);
            return (dep, run);
        }
        finally
        {
            _gate.Release();
        }
    }

    // 在 _gate 里调
    private async Task<DeploymentDto> DeployCoreAsync(ProjectArchive archive, bool loadDevices, CancellationToken ct, string? rawJson, string? versionLabel, bool trialOnly = false)
    {
            IReadOnlyList<string> deviceErrors = Array.Empty<string>();
            if (loadDevices)
            {
                try
                {
                    // 有实验在跑：已有的设备都不动（占着的、没变的、这次没提到的），只换设置变了又没被占着的、加新的
                    var configs = DeviceHostService.MergeWithConfigured(archive.Devices, _deviceOptions.CurrentValue);
                    deviceErrors = ActiveRuns().Count == 0
                        ? await _registry.LoadAsync(configs, ct).ConfigureAwait(false)
                        : await _registry.LoadKeepingAsync(configs, _arbiter.Allocated(), ct).ConfigureAwait(false);
                }
                catch (InvalidOperationException ex)
                {
                    throw FlowRuntimeException.Conflict(ex.Message);
                }
            }

            if (rawJson != null) SaveDeployment(rawJson, versionLabel, trialOnly);

            var count = Interlocked.Increment(ref _deployCounter);
            var version = versionLabel != null ? $"{versionLabel}+{count}" : $"{count}-{Guid.NewGuid().ToString("N")[..8]}";
            var result = _compiler.Compile(archive, _devices, version);
            _deployment = new Deployment(archive, result, version, _time.GetLocalNow(), deviceErrors, trialOnly);

            foreach (var d in result.Diagnostics)
            {
                if (d.Severity == FlowDiagnosticSeverity.Error) _logger.LogError("编译流程：{Node} {Message}", d.NodeName, d.Message);
                else _logger.LogWarning("编译流程：{Node} {Message}", d.NodeName, d.Message);
            }
            _logger.LogInformation("已部署流程「{Name}」版本 {Version}：{Nodes} 个节点，{Errors} 个错误，{Warnings} 个警告",
                result.Flow?.Name ?? archive.FlowName, version, result.Flow?.NodeCount ?? 0,
                result.Diagnostics.Count(d => d.Severity == FlowDiagnosticSeverity.Error),
                result.Diagnostics.Count(d => d.Severity == FlowDiagnosticSeverity.Warning));
            return _deployment.ToDto();
    }

    private void SaveDeployment(string rawJson, string? versionLabel, bool trialOnly)
    {
        var file = _deviceOptions.CurrentValue.SavedDeploymentFile;
        if (string.IsNullOrWhiteSpace(file)) return;
        var path = DeviceHostService.ResolveProjectFile(file);
        try
        {
            Directory.CreateDirectory(Path.GetDirectoryName(path)!);
            var tmp = path + ".tmp";
            File.WriteAllText(tmp, rawJson, Encoding.UTF8);
            File.Move(tmp, path, overwrite: true);
            // 部署的是发布的哪一版（「v7」），重启后接着这么叫；草稿没有
            if (versionLabel != null) File.WriteAllText(path + ".label", versionLabel, Encoding.UTF8);
            else if (File.Exists(path + ".label")) File.Delete(path + ".label");
            // 发布过的项目的草稿（只能模拟试跑），重启后还得记着
            if (trialOnly) File.WriteAllText(path + ".trial", "1", Encoding.UTF8);
            else if (File.Exists(path + ".trial")) File.Delete(path + ".trial");
        }
        catch (Exception ex) when (ex is IOException or UnauthorizedAccessException)
        {
            // 存不下不影响这次部署，只是重启后要靠配置的 ProjectFile
            _logger.LogError(ex, "保存部署的存档到 {Path} 失败", path);
        }
    }

    // ================= 运行 =================

    /// <summary>最近开始的那次运行（可能已经结束）。</summary>
    public FlowRunDto? Current => _latest?.ToDto();

    /// <summary>没结束的运行（在跑、暂停着、等人决定续跑的），按开始时间排。</summary>
    public IReadOnlyList<FlowRunDto> Active() => ActiveRuns().Select(r => r.ToDto()).ToList();

    private List<FlowRun> ActiveRuns()
    {
        lock (_runsLock) return _active.Where(r => !r.IsTerminal).OrderBy(r => r.StartedAt).ToList();
    }

    private bool IsActive(FlowRun run)
    {
        lock (_runsLock) return _active.Contains(run);
    }

    /// <summary>设备分给了谁（ISA-88 单元分配）。</summary>
    public ResourceArbiter Arbiter => _arbiter;

    /// <summary>现在每台分出去的设备归哪次运行。</summary>
    public IReadOnlyList<UnitAllocationDto> Allocations()
    {
        var runs = ActiveRuns().ToDictionary(r => r.RunId);
        return _arbiter.Snapshot().Select(a =>
        {
            runs.TryGetValue(a.RunId, out var run);
            var name = run != null && run.Flow.DeviceDisplayNames.TryGetValue(a.DeviceId, out var n) ? n : null;
            return new UnitAllocationDto(a.DeviceId, name, a.RunId, a.FlowName, run?.State ?? FlowRunState.Running, a.Since, a.Kind, a.Step);
        }).ToList();
    }

    /// <summary>一台设备现在的样子：用法、谁占着、谁在等、要不要人看（设备属性「几个实验怎么用」）。</summary>
    public DeviceUseStateDto UseStateOf(string deviceId)
        => new(deviceId, _usage?.Get(deviceId) ?? new DeviceUsageDto(deviceId), Allocations().Where(a => a.DeviceId == deviceId).ToList(),
            _arbiter.WaitersFor(deviceId), _arbiter.AttentionOf(deviceId));

    /// <summary>正占着这台设备的运行（没有就是 null）。</summary>
    public FlowRunDto? RunUsing(string deviceId) => _arbiter.OwnerOf(deviceId) is { } id ? Find(id)?.ToDto() : null;

    /// <summary>按现在的设备编译一份存档看看（排程用：会用哪些设备）；有错的是 null。</summary>
    public FlowDefinition? Probe(ProjectArchive archive) => _compiler.Compile(archive, _devices, "probe").Flow;

    /// <summary>设备的用法（排程用）。</summary>
    public DeviceUsageDto UsageOf(string deviceId) => _usage?.Get(deviceId) ?? new DeviceUsageDto(deviceId);

    /// <summary>这次运行开始时用的工艺存档（画布）。</summary>
    public ProjectArchive? GetRunArchive(string runId) => Find(runId)?.Archive;

    public IReadOnlyList<FlowRunDto> Runs()
    {
        lock (_historyLock) return _history.Select(r => r.ToDto()).Reverse().ToList();
    }

    public FlowRunDto? GetRun(string runId) => Find(runId)?.ToDto();

    public IReadOnlyDictionary<string, object?>? GetVariables(string runId) => Find(runId)?.Variables;

    /// <summary>这次运行实际用的流程定义（带参数覆盖的是覆盖后重新编译的那份）。</summary>
    public FlowDefinition? GetRunFlow(string runId) => Find(runId)?.Flow;

    /// <summary>这次运行用到的设备（手动调试时判断「流程在不在用这台设备」）。</summary>
    public IReadOnlyList<string> GetRunDeviceIds(string runId) => Find(runId)?.Flow.DeviceIds ?? Array.Empty<string>();

    private FlowRun? Find(string runId)
    {
        if (runId == "current") return _latest;
        lock (_runsLock)
            if (_active.FirstOrDefault(r => r.RunId == runId) is { } a) return a;
        lock (_historyLock) return _history.FirstOrDefault(r => r.RunId == runId);
    }

    private FlowRun Get(string runId) => Find(runId) ?? throw FlowRuntimeException.NotFound($"没有运行 {runId}");

    public async Task<FlowRunDto> StartAsync(StartRunRequest request, CancellationToken ct)
    {
        await _gate.WaitAsync(ct).ConfigureAwait(false);
        try
        {
            return await StartCoreAsync(request, ct).ConfigureAwait(false);
        }
        finally
        {
            _gate.Release();
        }
    }

    // 在 _gate 里调
    private async Task<FlowRunDto> StartCoreAsync(StartRunRequest request, CancellationToken ct)
    {
            var deployment = _deployment ?? throw FlowRuntimeException.Conflict("还没有部署流程");
            if (request.DeploymentVersion is { Length: > 0 } wanted && wanted != deployment.Version)
                throw FlowRuntimeException.Conflict($"部署刚被换成了「{deployment.Archive.ProjectName}」，没开始；回到流程页看一眼再开始");
            if (deployment.Compile.Flow is not { } flow)
                throw FlowRuntimeException.BadRequest("流程有错误，不能运行：" + Summarize(deployment.Compile.Diagnostics));

            if (request.ParameterOverrides is { Count: > 0 } overrides)
            {
                var version = deployment.Version + "+" + Hash(overrides);
                var result = _compiler.Compile(deployment.Archive, _devices, version, overrides);
                flow = result.Flow ?? throw FlowRuntimeException.BadRequest("参数覆盖后流程有错误：" + Summarize(result.Diagnostics));
            }

            ThrowIfFull();

            // 用到的设备一次全部分给这次运行（ISA-88 单元分配）：有一台被别的运行占着就不开始
            var runId = NewRunId();
            var turns = _arbiter.Allocate(runId, flow.Name, flow.DeviceIds, flow.DeviceDisplayNames, _time.GetLocalNow());
            IDisposable? lease = null;
            bool simulation;
            try
            {
                lease = _devices.AcquireRunLease($"流程「{flow.Name}」");
                if (deployment.TrialOnly && flow.DeviceIds.Where(id => _devices.GetStatus(id) is { Exists: true, Simulation: false }).ToList() is { Count: > 0 } real)
                    throw FlowRuntimeException.Conflict("现在部署的是发布过的项目的草稿，只能在模拟的设备上试跑。这几台是真机："
                        + string.Join("、", real.Select(id => flow.DeviceDisplayNames.TryGetValue(id, out var n) ? n : id))
                        + "。要么在设备面板里把它们切到模拟，要么把草稿发布以后再跑");
                simulation = await PrepareDevicesAsync(flow, request.Simulation, ct).ConfigureAwait(false);
            }
            catch
            {
                lease?.Dispose();
                _arbiter.Release(runId);
                throw;
            }

            var run = new FlowRun(runId, flow, simulation, _time.GetLocalNow(), recovered: false, this)
            {
                Lease = lease,
                DeviceConfigs = flow.DeviceIds.Select(id => _devices.ConfigOf(id)).OfType<DeviceInstanceConfig>().ToList(),
                Archive = deployment.Archive,
                TurnDevices = turns,
            };
            foreach (var (name, raw) in _options.CurrentValue.Variables)
                run.RestoreVariable(name, raw == null ? null : ExpressionEvaluator.ParseConstant(raw));
            if (request.Variables != null)
                foreach (var (name, value) in request.Variables)
                    run.RestoreVariable(name, CheckpointStore.Plain(value));

            Track(run);
            _logger.LogInformation("开始运行 {RunId}：流程「{Flow}」版本 {Version}，{Mode}，{Nodes} 个节点",
                run.RunId, flow.Name, flow.Version, simulation ? "模拟" : "真实设备", flow.NodeCount);
            run.Completion = Task.Run(() => ExecuteRunAsync(run, null));
            return run.ToDto();
    }

    /// <summary>同时跑的已经满了：抛 UnitBusyException（排队、DOE 等着，不算没做成）。</summary>
    private void ThrowIfFull()
    {
        var active = ActiveRuns();
        var max = Math.Max(1, _options.CurrentValue.MaxConcurrentRuns);
        if (active.Count < max) return;
        throw new UnitBusyException(max == 1
            ? $"流程「{active[0].Flow.Name}」正在运行（{active[0].State}），同一时间只能运行一个流程"
            : $"已经有 {active.Count} 个实验在跑（同时最多 {max} 个）：{string.Join("、", active.Select(r => $"「{r.Flow.Name}」"))}，等一个做完再开始",
            active.Select(r => r.RunId).ToList());
    }

    private void Track(FlowRun run)
    {
        run.HeldNow = () => _arbiter.HeldBy(run.RunId);
        run.TurnsNow = () => _arbiter.TurnsHeldBy(run.RunId);
        run.WaitingNow = () => _arbiter.WaitOf(run.RunId, run.WaitMaxSeconds);
        lock (_runsLock) _active.Add(run);
        _latest = run;
        lock (_historyLock)
        {
            _history.Add(run);
            var keep = Math.Max(1, _options.CurrentValue.KeepRuns);
            while (_history.Count > keep) _history.RemoveAt(0);
        }
        StateChanged(run);
    }

    /// <summary>
    /// 运行前检查流程用到的设备：都在、都连上了（没连上的要求监督器去连，最多等 ConnectTimeoutSeconds）。
    /// 模拟和真机可以混着跑（每台设备在设备面板里单独选）；只有明说要「模拟跑」而里面有真机时不让开始，免得真设备动起来。
    /// 返回这次运行算不算模拟（用到的设备全是模拟的才算，混着的算真机运行）。
    /// </summary>
    private async Task<bool> PrepareDevicesAsync(FlowDefinition flow, bool? requestedSimulation, CancellationToken ct)
    {
        string Label(string id) => flow.DeviceDisplayNames.TryGetValue(id, out var n) ? $"{n}({id})" : id;

        var missing = flow.DeviceIds.Where(id => !_devices.GetStatus(id).Exists).ToList();
        if (missing.Count > 0)
            throw FlowRuntimeException.BadRequest("流程用到的设备 Runtime 里还没有（部署一次，或者在设备面板里打开它）：" + string.Join("、", missing.Select(Label)));

        if (requestedSimulation == true)
        {
            var real = flow.DeviceIds.Where(id => !_devices.GetStatus(id).Simulation).ToList();
            if (real.Count > 0)
                throw FlowRuntimeException.BadRequest(
                    $"要的是模拟跑，但这些设备现在是真机：{string.Join("、", real.Select(Label))}。先在设备面板里把它们切到模拟。");
        }

        var notConnected = flow.DeviceIds.Where(id => _devices.GetStatus(id).State != DeviceRuntimeState.Connected).ToList();
        if (notConnected.Count > 0)
        {
            foreach (var id in notConnected) _devices.RequestConnect(id);
            var deadline = _time.GetUtcNow() + TimeSpan.FromSeconds(Math.Max(0, _options.CurrentValue.ConnectTimeoutSeconds));
            while (true)
            {
                notConnected = notConnected.Where(id => _devices.GetStatus(id).State != DeviceRuntimeState.Connected).ToList();
                if (notConnected.Count == 0 || _time.GetUtcNow() >= deadline) break;
                await Task.Delay(TimeSpan.FromMilliseconds(250), _time, ct).ConfigureAwait(false);
            }
            if (notConnected.Count > 0)
                throw FlowRuntimeException.BadRequest("这些设备没连上，不能开始：" + string.Join("、", notConnected.Select(id =>
                {
                    var s = _devices.GetStatus(id);
                    return $"{Label(id)}（{s.State}{(string.IsNullOrEmpty(s.LastError) ? "" : "：" + s.LastError)}）";
                })));
        }

        if (flow.DeviceIds.Count == 0) return requestedSimulation ?? _deviceOptions.CurrentValue.Simulation;
        return flow.DeviceIds.All(id => _devices.GetStatus(id).Simulation);
    }

    /// <summary>
    /// 运行的主体：执行 → 等后台分支 → 按结果收尾（完成 / 停止 / 出错）。
    /// 收尾时先释放运行租约、作废交互请求、删检查点，最后才发出终态：客户端看到「已完成」时马上就能重新部署 / 开始。
    /// </summary>
    private async Task ExecuteRunAsync(FlowRun run, ResumePlan? plan)
    {
        using var scope = _logger.BeginScope(new Dictionary<string, object?> { ["RunId"] = run.RunId });
        (FlowRunState State, string Message, string? Error) outcome;
        try
        {
            if (plan == null) await NotifyLifecycleAsync(run, d => d.OnFlowStartedAsync(new FlowStartContext
            {
                FlowName = run.Flow.Name,
                StartTime = run.StartedAt.LocalDateTime,
                ExpectedNodeCount = run.Flow.NodeCount,
            }), "开始").ConfigureAwait(false);

            run.TrySetState(FlowRunState.Running, FlowRunState.Starting, FlowRunState.Recovering);
            await _executor.RunAsync(run, plan).ConfigureAwait(false);
            await run.WaitBackgroundAsync(null, Grace()).ConfigureAwait(false);

            if (run.Fatal is { } fatal) throw fatal;
            if (run.StopRequested) throw new OperationCanceledException();
            BeginFinishing(run);
            outcome = await CompleteAsync(run).ConfigureAwait(false);
        }
        catch (Exception ex)
        {
            if (_checkpointFrozen && run.StopRequested)
            {
                // Runtime 正在关闭：不算结束，检查点留着，下次启动时恢复
                _logger.LogWarning("Runtime 关闭，运行 {RunId} 中断，下次启动时可以恢复", run.RunId);
                await run.WaitBackgroundAsync(Grace()).ConfigureAwait(false);
                return;
            }

            var fatal = run.Fatal ?? (ex is OperationCanceledException && (run.StopRequested || run.EndRequested) ? null : ex);
            if (fatal != null || run.StopRequested) BeginFinishing(run);
            if (fatal == null && run.StopRequested)
            {
                await run.WaitBackgroundAsync(Grace()).ConfigureAwait(false);
                outcome = (FlowRunState.Stopped, run.StopReason ?? "流程被停止", null);
                _logger.LogInformation("运行 {RunId} 已停止：{Reason}，完成 {Done}/{Total} 个节点", run.RunId, run.StopReason, run.CompletedNodes, run.TotalNodes);
            }
            else if (fatal == null)
            {
                await run.WaitBackgroundAsync(null, Grace()).ConfigureAwait(false);
                BeginFinishing(run);
                outcome = await CompleteAsync(run).ConfigureAwait(false);
            }
            else
            {
                outcome = await FailAsync(run, fatal).ConfigureAwait(false);
            }
        }

        Release(run);
        run.Finish(outcome.State, outcome.Message, outcome.Error, _time.GetLocalNow());
    }

    /// <summary>运行结束前的清理：作废交互请求、释放运行租约、删检查点（之后不再写）。</summary>
    private void Release(FlowRun run)
    {
        run.Finalizing = true;
        _interactions.CancelRun(run.RunId);
        run.Lease?.Dispose();
        run.Lease = null;
        DeleteCheckpoint(run);
        // 设备放回来，别的实验可以用了
        lock (_runsLock) _active.Remove(run);
        lock (_dirty) _dirty.Remove(run.RunId);
        // 还借着轮流用的设备（没按正常路子还回来）：不知道它停在哪，先「要人看」（在放出去之前标上）
        foreach (var id in _arbiter.Release(run.RunId, _ => $"「{run.Flow.Name}」结束时还借着它，没做交出去之前的指令；确认现场以后再借出去"))
            Alert?.Invoke($"turn:attention:{id}", $"{DeviceLabel(run.Flow, id)}要人看", $"「{run.Flow.Name}」结束时还借着它");
    }

    /// <summary>运行要结束了：删检查点（之后不再写）。删不掉（文件被占用）只记日志，不能让运行卡在非终态。</summary>
    private void DeleteCheckpoint(FlowRun run)
    {
        try
        {
            _checkpoints.Save(run.RunId, () => null);
        }
        catch (Exception ex) when (ex is IOException or UnauthorizedAccessException)
        {
            _logger.LogError(ex, "删除检查点文件失败：下次启动时会提示恢复这个已经结束的运行，请选安全停止");
        }
    }

    /// <summary>开始收尾：从这时起不再写检查点，并删掉它（收尾期间断电，不再提示续跑一个已经结束的流程）。</summary>
    private void BeginFinishing(FlowRun run)
    {
        run.Finalizing = true;
        DeleteCheckpoint(run);
    }

    private TimeSpan Grace() => TimeSpan.FromSeconds(Math.Max(5, _options.CurrentValue.CommandGraceSeconds + 5));

    private async Task<(FlowRunState, string, string?)> CompleteAsync(FlowRun run)
    {
        var message = run.EndRequested ? "流程按结束节点正常结束" : "流程执行完成";
        _logger.LogInformation("运行 {RunId} 完成：{Message}，{Done}/{Total} 个节点", run.RunId, message, run.CompletedNodes, run.TotalNodes);
        await StopLoopsAsync(run, "流程完成").ConfigureAwait(false);
        await NotifyLifecycleAsync(run, d => d.OnFlowCompletedAsync(new FlowCompletionContext
        {
            IsSuccessful = true,
            FlowName = run.Flow.Name,
            CompletionTime = DateTime.Now,
            Duration = _time.GetLocalNow() - run.StartedAt,
        }), "完成").ConfigureAwait(false);
        return (FlowRunState.Completed, message, null);
    }

    /// <summary>出错中止：停下所有分支 → （配置开着时）流程用到的设备进入安全态 → 通知设备。</summary>
    private async Task<(FlowRunState, string, string?)> FailAsync(FlowRun run, Exception error)
    {
        run.Fail(error);
        run.PauseGate.Open();
        run.WaitBlocks.ReleaseAll();
        _logger.LogError(error, "运行 {RunId} 出错中止，完成 {Done}/{Total} 个节点", run.RunId, run.CompletedNodes, run.TotalNodes);
        await run.WaitBackgroundAsync(Grace()).ConfigureAwait(false);

        // 先停回路（写安全输出），再让设备进安全态 / 通知设备
        await StopLoopsAsync(run, "流程出错").ConfigureAwait(false);

        var failed = error as FlowNodeFailedException;
        if (_options.CurrentValue.SafeStateOnError && run.Flow.DeviceIds.Count > 0)
        {
            try
            {
                await _devices.EnterSafeStateAsync(SafeStateRequestReason.FlowAborted, run.Flow.DeviceIds, CancellationToken.None).ConfigureAwait(false);
            }
            catch (Exception ex)
            {
                _logger.LogError(ex, "流程出错后让设备进入安全态出错");
            }
        }

        await NotifyLifecycleAsync(run, d => d.OnFlowFailedAsync(new FlowFailureContext
        {
            IsSuccessful = false,
            FlowName = run.Flow.Name,
            CompletionTime = DateTime.Now,
            Duration = _time.GetLocalNow() - run.StartedAt,
            ErrorMessage = error.Message,
            Exception = error,
            FailedNodeId = failed?.NodeId ?? "",
            FailedNodeName = failed?.DisplayName ?? "",
        }), "失败").ConfigureAwait(false);
        return (FlowRunState.Error, error.Message, error.GetBaseException().Message);
    }

    /// <summary>通知流程用到的、实现了 IFlowLifecycleAware 的设备（旧引擎 NotifyFlowStarted / Completed / Failed）。一台出错不影响别的。</summary>
    private async Task NotifyLifecycleAsync(FlowRun run, Func<IFlowLifecycleAware, Task<bool>> call, string what)
    {
        var targets = run.Flow.DeviceIds
            .Select(id => _devices.TryGetDevice(id, out var d) ? (id, d as IFlowLifecycleAware) : (id, null))
            .Where(t => t.Item2 != null)
            .ToList();
        if (targets.Count == 0) return;

        await Task.WhenAll(targets.Select(async t =>
        {
            try
            {
                var ok = await call(t.Item2!).WaitAsync(TimeSpan.FromSeconds(30)).ConfigureAwait(false);
                if (!ok) _logger.LogWarning("设备 {Id} 处理流程{What}通知返回失败", t.id, what);
            }
            catch (Exception ex)
            {
                _logger.LogError(ex, "通知设备 {Id} 流程{What}出错", t.id, what);
            }
        })).ConfigureAwait(false);
    }

    // ================= 暂停 / 继续 / 停止 =================

    /// <summary>暂停：在两步之间停（正在做的这一步做完）。req.KeepDevices 时设备保持现在的样子，否则让设备暂停正在做的。</summary>
    public async Task<FlowRunDto> PauseAsync(string runId, PauseRequest? req = null, string? by = null, string? where = null)
    {
        var run = Get(runId);
        await run.ControlLock.WaitAsync().ConfigureAwait(false);
        try
        {
            if (run.State != FlowRunState.Running)
                throw FlowRuntimeException.Conflict($"流程现在是 {run.State}，不能暂停");
            var reason = req?.Reason?.Trim();
            if (reason?.Length > 500) throw FlowRuntimeException.BadRequest("原因太长了（最多 500 字）");
            run.PauseInfo = new PauseInfoDto(_time.GetLocalNow(), by, where, string.IsNullOrEmpty(reason) ? null : reason, req?.KeepDevices == true, Manual: true);
            if (!run.TrySetState(FlowRunState.Pausing, FlowRunState.Running))
            {
                run.PauseInfo = null;
                throw FlowRuntimeException.Conflict($"流程现在是 {run.State}，不能暂停");
            }
            await PauseCoreAsync(run, req?.KeepDevices == true).ConfigureAwait(false);
            return run.ToDto();
        }
        finally
        {
            run.ControlLock.Release();
        }
    }

    public async Task<FlowRunDto> ResumeAsync(string runId)
    {
        var run = Get(runId);
        await run.ControlLock.WaitAsync().ConfigureAwait(false);
        try
        {
            if (!run.TrySetState(FlowRunState.Resuming, FlowRunState.Paused))
                throw FlowRuntimeException.Conflict($"流程现在是 {run.State}，不能继续");
            await ResumeCoreAsync(run).ConfigureAwait(false);
            return run.ToDto();
        }
        finally
        {
            run.ControlLock.Release();
        }
    }

    /// <summary>
    /// 旧引擎 PauseAsync：节点之间停住，同时暂停有活跃状态的设备（泵、加热……）。
    /// keepDevices：设备保持现在的样子（不动设备，只是流程不往下走）。
    /// </summary>
    private async Task PauseCoreAsync(FlowRun run, bool keepDevices = false)
    {
        run.PauseGate.Close();
        if (keepDevices)
        {
            _logger.LogInformation("暂停运行 {RunId}，设备保持现在的样子", run.RunId);
        }
        else
        {
            _logger.LogInformation("暂停运行 {RunId}，同时暂停设备的活跃状态", run.RunId);
            // 先管回路（按每个回路写的：保持输出 / 写安全输出 / 照常调），再暂停设备
            await Loops.PauseRunAsync(run.RunId).ConfigureAwait(false);
            var targets = DevicesOf(run).Where(d => SafeHasActiveStates(d.Device)).ToList();
            await ForEachDeviceAsync(targets, d => d.PauseAllActiveStatesAsync(), "暂停", TimeSpan.FromSeconds(_options.CurrentValue.StopDevicesTimeoutSeconds)).ConfigureAwait(false);
        }
        run.TrySetState(FlowRunState.Paused, FlowRunState.Pausing);
    }

    private async Task ResumeCoreAsync(FlowRun run)
    {
        // 暂停时没动设备的，接着跑也不用恢复设备
        if (run.PauseInfo?.KeepDevices == true)
        {
            _logger.LogInformation("继续运行 {RunId}（暂停时设备保持原样，不用恢复）", run.RunId);
        }
        else
        {
            _logger.LogInformation("继续运行 {RunId}，同时恢复设备的暂停状态", run.RunId);
            await ForEachDeviceAsync(DevicesOf(run), d => d.ResumeAllPausedStatesAsync(), "恢复", TimeSpan.FromSeconds(_options.CurrentValue.StopDevicesTimeoutSeconds)).ConfigureAwait(false);
            Loops.ResumeRun(run.RunId);
        }
        // 先把这一段收进记录，再改状态（状态一变就通知出去，通知里要带着这一段）
        if (run.State == FlowRunState.Resuming) run.ClosePause(_time.GetLocalNow());
        if (run.TrySetState(FlowRunState.Running, FlowRunState.Resuming))
            run.PauseGate.Open();
    }

    /// <summary>暂停着的时候补一句为什么（画板 Helm-PauseManual「补一句为什么」）。只对人点的暂停。</summary>
    public async Task<FlowRunDto> SetPauseReasonAsync(string runId, string reason)
    {
        var run = Get(runId);
        var text = reason?.Trim() ?? "";
        if (text.Length == 0) throw FlowRuntimeException.BadRequest("写一句为什么");
        if (text.Length > 500) throw FlowRuntimeException.BadRequest("原因太长了（最多 500 字）");
        // 和暂停 / 接着跑用同一把锁：不会在刚接着跑的时候把旧的暂停写回去
        await run.ControlLock.WaitAsync().ConfigureAwait(false);
        try
        {
            var info = run.PauseInfo;
            if (run.State is not (FlowRunState.Paused or FlowRunState.Pausing) || info == null)
                throw FlowRuntimeException.Conflict("流程现在没有暂停");
            if (!info.Manual) throw FlowRuntimeException.Conflict("这次是出错后自动停下的，原因在出错信息里");
            run.PauseInfo = info with { Reason = text };
        }
        finally
        {
            run.ControlLock.Release();
        }
        StateChanged(run);
        return run.ToDto();
    }

    /// <summary>暂停 / 接着跑 / 停止时动哪些设备：除了分给别的运行的，都算（和以前只有一个运行时一样，没分给任何运行的也算）。</summary>
    private IReadOnlyList<(string Id, IDevice Device)> DevicesOf(FlowRun run)
    {
        var others = _arbiter.AllocatedToOthers(run.RunId);
        return _devices.All().Where(d => !others.Contains(d.Id)).ToList();
    }

    private static bool SafeHasActiveStates(IDevice d)
    {
        try { return d.ActiveStates?.Any() == true; }
        catch (Exception) { return true; }   // 读不出来就当有，暂停一下没坏处
    }

    /// <summary>停止：所有分支停下，设备停下（StopAllActiveStates），等运行收尾。</summary>
    public async Task<FlowRunDto> StopAsync(string runId, string? reason = null)
    {
        var run = Get(runId);
        if (BeginStop(run, reason ?? "流程被人停止"))
            await StopDevicesAsync(run).ConfigureAwait(false);
        await WaitFinishedAsync(run).ConfigureAwait(false);
        return run.ToDto();
    }

    /// <summary>急停：所有没结束的运行都停下（不调度新命令），设备的安全态由调用方（SafeStateService）做。</summary>
    public IReadOnlyList<FlowRun> CancelForEmergency()
    {
        var runs = ActiveRuns();
        foreach (var run in runs)
        {
            run.EmergencyStopped = true;   // 已经在停的也算（借着的设备不做交出去之前的指令）
            BeginStop(run, "急停");
        }
        return runs;
    }

    public async Task WaitFinishedAsync(FlowRun run)
    {
        if (run.Completion is not { } done) return;
        try
        {
            await done.WaitAsync(Grace() + TimeSpan.FromSeconds(15)).ConfigureAwait(false);
        }
        catch (TimeoutException)
        {
            _logger.LogWarning("运行 {RunId} 停止后迟迟没有收尾（还有设备命令没返回？）", run.RunId);
        }
    }

    private bool BeginStop(FlowRun run, string reason)
    {
        if (!run.TrySetState(FlowRunState.Stopping, FlowRunState.Starting, FlowRunState.Running, FlowRunState.Pausing,
                FlowRunState.Paused, FlowRunState.Resuming, FlowRunState.Recovering))
            return false;
        run.StopReason = reason;
        _logger.LogInformation("停止运行 {RunId}：{Reason}", run.RunId, reason);
        run.WaitBlocks.ReleaseAll();
        run.PauseGate.Open();
        run.StopCts.Cancel();
        return true;
    }

    /// <summary>旧引擎 StopAsync：设备 StopAllActiveStates（分给别的运行的不动），并行做，限时。</summary>
    private async Task StopDevicesAsync(FlowRun run)
    {
        // 先停回路（输出写成安全输出），再停设备：不然设备刚停下，回路下一个周期又把它调起来
        await StopLoopsAsync(run, "流程停止").ConfigureAwait(false);
        await ForEachDeviceAsync(DevicesOf(run), d => d.StopAllActiveStatesAsync(), "停止", TimeSpan.FromSeconds(_options.CurrentValue.StopDevicesTimeoutSeconds)).ConfigureAwait(false);
    }

    /// <summary>这次运行还在调的回路全部停掉、写安全输出；哪个没写进去就报警。不依赖流程里有没有「停止调节」这一步。</summary>
    private async Task StopLoopsAsync(FlowRun run, string why)
    {
        try
        {
            var failed = await Loops.StopRunAsync(run.RunId, why).ConfigureAwait(false);
            foreach (var (loop, error) in failed)
                Alert?.Invoke($"loop:safe:{run.RunId}:{loop}", $"回路「{loop}」的安全输出没写进去", $"「{run.Flow.Name}」{why}：{error}。设备可能还停在最后一次的输出上，去现场确认。");
        }
        catch (Exception ex)
        {
            _logger.LogError(ex, "运行 {RunId} {Why}时停回路出错", run.RunId, why);
        }
    }

    private async Task ForEachDeviceAsync(IReadOnlyList<(string Id, IDevice Device)> devices, Func<IDevice, Task<bool>> call, string what, TimeSpan timeout)
    {
        if (devices.Count == 0) return;
        var results = await Task.WhenAll(devices.Select(async d =>
        {
            try
            {
                var ok = await call(d.Device).WaitAsync(timeout).ConfigureAwait(false);
                if (!ok) _logger.LogWarning("设备 {Id} {What}活跃状态返回失败", d.Id, what);
                return ok;
            }
            catch (Exception ex)
            {
                _logger.LogError(ex, "设备 {Id} {What}活跃状态出错", d.Id, what);
                return false;
            }
        })).ConfigureAwait(false);
        _logger.LogInformation("设备{What}完成：{Ok}/{Total}", what, results.Count(r => r), results.Length);
    }

    // ---- 执行器用的运行控制 ----

    Task IFlowRunControl.RequestStopAsync(FlowRun run, string reason)
    {
        if (BeginStop(run, reason))
            _ = StopDevicesAsync(run);   // 不在这里等：调用方就在运行里面，等运行收尾会卡死自己
        return Task.CompletedTask;
    }

    async Task<bool> IFlowRunControl.PauseForOperatorAsync(FlowRun run)
    {
        await run.ControlLock.WaitAsync().ConfigureAwait(false);
        try
        {
            if (run.State != FlowRunState.Running) return false;
            run.PauseInfo = new PauseInfoDto(_time.GetLocalNow(), null, null, null, KeepDevices: false, Manual: false);
            if (!run.TrySetState(FlowRunState.Pausing, FlowRunState.Running)) { run.PauseInfo = null; return false; }
            await PauseCoreAsync(run).ConfigureAwait(false);
            return true;
        }
        finally
        {
            run.ControlLock.Release();
        }
    }

    async Task IFlowRunControl.ResumeAfterOperatorAsync(FlowRun run)
    {
        await run.ControlLock.WaitAsync().ConfigureAwait(false);
        try
        {
            if (run.TrySetState(FlowRunState.Resuming, FlowRunState.Paused)) await ResumeCoreAsync(run).ConfigureAwait(false);
        }
        finally
        {
            run.ControlLock.Release();
        }
    }

    // ================= 启动 / 恢复 / 关闭 =================

    /// <summary>Runtime 启动时：编译上次部署的存档（没有就用配置的 ProjectFile；设备已由设备宿主按同一份存档部署好）。</summary>
    public async Task DeployStartupProjectAsync(CancellationToken ct)
    {
        if (_deviceOptions.CurrentValue.StartupProjectPath() is not { } path) return;
        try
        {
            var label = File.Exists(path + ".label") ? File.ReadAllText(path + ".label", Encoding.UTF8).Trim() : null;
            await DeployAsync(ProjectArchive.Load(path), loadDevices: false, ct, versionLabel: string.IsNullOrEmpty(label) ? null : label,
                trialOnly: string.IsNullOrEmpty(label) && File.Exists(path + ".trial")).ConfigureAwait(false);
        }
        catch (Exception ex) when (ex is IOException or JsonException or FormatException or UnauthorizedAccessException)
        {
            _logger.LogError(ex, "启动时读工艺存档 {Path} 失败，没有部署流程", path);
        }
    }

    /// <summary>
    /// Runtime 启动时：发现上次没做完的运行，进入 Recovering（架构 4.4.7）。绝不自动续跑：
    /// 先按配置处理设备（默认进入安全态），再发一个交互请求，等人选「从中断的节点续跑 / 从下一个节点续跑 / 安全停止」。
    /// </summary>
    public async Task RecoverAsync(CancellationToken ct)
    {
        foreach (var cp in _checkpoints.LoadAll())
        {
            try
            {
                await RecoverOneAsync(cp, ct).ConfigureAwait(false);
            }
            catch (Exception ex) when (ex is not OperationCanceledException)
            {
                // 一个恢复不了不影响别的；检查点文件还在，日志里能看到
                _logger.LogError(ex, "恢复运行 {RunId} 出错", cp.RunId);
            }
        }
    }

    private async Task RecoverOneAsync(RunCheckpoint cp, CancellationToken ct)
    {
        if (cp.State is FlowRunState.Completed or FlowRunState.Stopped or FlowRunState.Error)
        {
            _checkpoints.Delete(cp.RunId);
            return;
        }

        // 几个实验同时跑时，最后部署的项目里不一定有这次运行的设备：按检查点里存的设置补回来
        if (cp.Devices is { Count: > 0 } configs)
        {
            try
            {
                foreach (var e in await _registry.AddMissingAsync(configs, ct).ConfigureAwait(false))
                    _logger.LogWarning("恢复运行 {RunId} 时补设备：{Error}", cp.RunId, e);
            }
            catch (Exception ex) when (ex is not OperationCanceledException)
            {
                _logger.LogError(ex, "恢复运行 {RunId} 时补设备出错", cp.RunId);
            }
        }

        var run = new FlowRun(cp.RunId, cp.Flow, cp.Simulation, cp.StartedAt, recovered: true, this) { DeviceConfigs = cp.Devices };
        foreach (var (name, value) in cp.Variables) run.RestoreVariable(name, value);
        run.RestoreOutputs(cp.Outputs);
        run.RestoreProgress(cp.CompletedNodes, cp.TotalNodes);
        run.RestorePauses(cp.Pauses);
        foreach (var (id, at) in cp.NodeEnds ?? new Dictionary<string, DateTimeOffset>()) run.NodeEnds[id] = at;
        string? allocError = null;
        try
        {
            run.TurnDevices = _arbiter.Allocate(cp.RunId, cp.Flow.Name, cp.Flow.DeviceIds, cp.Flow.DeviceDisplayNames, _time.GetLocalNow());
        }
        catch (UnitBusyException ex)
        {
            // 两份检查点用了同一台设备（不该有）：这一份只能安全停止，而且不动别人的设备
            allocError = ex.Message;
            _logger.LogError("恢复运行 {RunId}：{Error}", cp.RunId, ex.Message);
        }
        // 重启前正借着的轮流用设备：不知道它停在哪（机械手可能举着样品），先「要人看」，确认过才借出去
        foreach (var id in cp.HeldTurns ?? new List<string>())
        {
            _arbiter.MarkAttention(id, $"Runtime 重启前「{cp.Flow.Name}」正借着它；确认现场以后再借出去");
            Alert?.Invoke($"turn:attention:{id}", $"{DeviceLabel(cp.Flow, id)}要人看", $"Runtime 重启前「{cp.Flow.Name}」正借着它");
        }
        run.Lease = _devices.AcquireRunLease($"流程「{cp.Flow.Name}」（等待恢复）");
        Track(run);

        var interrupted = cp.Frames.Where(f => f.Kind == FrameKind.Node)
            .Where(n => !cp.Frames.Any(o => o.Kind == FrameKind.Node && o.Path.StartsWith(n.Path + "/", StringComparison.Ordinal)))
            .Select(f => f.DisplayName ?? f.NodeId ?? f.Path).ToList();
        _logger.LogWarning("发现上次没做完的运行 {RunId}（流程「{Flow}」，{Saved} 保存）：正在执行 {Nodes}。等人选择续跑还是安全停止。",
            cp.RunId, cp.Flow.Name, cp.SavedAt, string.Join("、", interrupted));

        // 设备这时多半还在连接（监督器刚启动）：在后台先等它们连上再进安全态，不卡 Runtime 启动
        run.Completion = Task.Run(async () =>
        {
            var holdErrors = await HoldDevicesForRecoveryAsync(run, cp.Flow, run.StopCts.Token).ConfigureAwait(false);
            await RecoveryLoopAsync(run, cp, interrupted, holdErrors, allocError).ConfigureAwait(false);
        });
    }

    /// <summary>这次运行能动的设备：它用到的、没分给别的运行的。</summary>
    private List<string> OwnDevices(FlowRun run, IEnumerable<string> ids)
        => ids.Where(id => _arbiter.OwnerOf(id) is null || _arbiter.OwnerOf(id) == run.RunId).ToList();

    /// <returns>没能进入安全态的设备（写进恢复请求的提示里）。</returns>
    private async Task<IReadOnlyList<string>> HoldDevicesForRecoveryAsync(FlowRun run, FlowDefinition flow, CancellationToken ct)
    {
        var o = _options.CurrentValue.Recovery;
        List<string> targets;
        if (string.Equals(o.HoldMode, "Hold", StringComparison.OrdinalIgnoreCase)) return Array.Empty<string>();
        if (string.Equals(o.HoldMode, "Listed", StringComparison.OrdinalIgnoreCase))
        {
            var listed = o.SafeStateDevices.ToHashSet(StringComparer.OrdinalIgnoreCase);
            targets = flow.DeviceIds.Where(id => listed.Contains(id) || listed.Contains(_devices.GetStatus(id).TypeName)).ToList();
        }
        else
        {
            targets = flow.DeviceIds.ToList();
        }
        targets = OwnDevices(run, targets.Where(id => _devices.GetStatus(id).Exists));
        if (targets.Count == 0) return Array.Empty<string>();

        try
        {
            // 先等设备连上（最多 ConnectTimeoutSeconds），没连上的命令发不出去
            foreach (var id in targets.Where(id => _devices.GetStatus(id).State != DeviceRuntimeState.Connected)) _devices.RequestConnect(id);
            var deadline = _time.GetUtcNow() + TimeSpan.FromSeconds(Math.Max(0, _options.CurrentValue.ConnectTimeoutSeconds));
            while (targets.Any(id => _devices.GetStatus(id).State != DeviceRuntimeState.Connected) && _time.GetUtcNow() < deadline)
                await Task.Delay(TimeSpan.FromMilliseconds(250), _time, ct).ConfigureAwait(false);

            var results = await _devices.EnterSafeStateAsync(SafeStateRequestReason.Recovery, targets, ct).ConfigureAwait(false);
            return results.Where(r => !r.Succeeded).Select(r => $"{r.DeviceId}（{r.Error}）").ToList();
        }
        catch (OperationCanceledException) when (ct.IsCancellationRequested)
        {
            return Array.Empty<string>();
        }
        catch (Exception ex)
        {
            _logger.LogError(ex, "恢复前让设备进入安全态出错");
            return new[] { "安全态处理出错：" + ex.Message };
        }
    }

    private async Task RecoveryLoopAsync(FlowRun run, RunCheckpoint cp, IReadOnlyList<string> interrupted, IReadOnlyList<string> holdErrors, string? allocError)
    {
        string? lastError = null;
        try
        {
            while (true)
            {
                var missing = cp.Flow.DeviceIds.Where(id => !_devices.GetStatus(id).Exists).ToList();
                var options = new List<InteractionOptionDto>();
                // 上次正在停止的运行只能安全停止
                if (missing.Count == 0 && cp.State != FlowRunState.Stopping && allocError == null)
                {
                    options.Add(new InteractionOptionDto("resume-here", "从中断的节点续跑（这个节点重新执行）", false));
                    options.Add(new InteractionOptionDto("resume-next", "从下一个节点续跑（跳过中断的节点）", false));
                }
                options.Add(new InteractionOptionDto("safe-stop", "安全停止（设备进入安全态，不再继续）", false));

                var message = $"Runtime 上次在 {cp.SavedAt:yyyy-MM-dd HH:mm:ss} 中断，流程「{cp.Flow.Name}」当时正在执行：" +
                              (interrupted.Count > 0 ? string.Join("、", interrupted) : "（节点之间）") +
                              "。设备命令不一定能重复执行（比如加料），请确认现场状态后再选。";
                if (cp.State == FlowRunState.Stopping) message += "\n上次中断时流程正在停止，只能安全停止。";
                if (missing.Count > 0) message += $"\n这些设备现在没有部署，只能安全停止：{string.Join("、", missing)}。";
                if (holdErrors.Count > 0) message += $"\n这些设备没能进入安全态，请到现场确认：{string.Join("、", holdErrors)}。";
                if (allocError != null) message += $"\n{allocError.Replace("，它做完以后才能开始", "")}，这次只能安全停止（不动那台设备）。";
                if (lastError != null) message += $"\n上次续跑没能开始：{lastError}";

                string? choice;
                using (var handle = _interactions.Open(run.RunId, null, InteractionKind.Recovery, "上次的流程没有做完", message, null, options,
                           new Dictionary<string, object?>
                           {
                               ["savedAt"] = cp.SavedAt,
                               ["interruptedNodes"] = interrupted,
                               ["completedNodes"] = cp.CompletedNodes,
                               ["totalNodes"] = cp.TotalNodes,
                           }))
                {
                    choice = await handle.Response.WaitAsync(run.StopCts.Token).ConfigureAwait(false);
                }

                if (choice is "resume-here" or "resume-next")
                {
                    try
                    {
                        await PrepareDevicesAsync(run.Flow, run.Simulation, run.StopCts.Token).ConfigureAwait(false);
                    }
                    catch (FlowRuntimeException ex)
                    {
                        lastError = ex.Message;
                        _logger.LogWarning("续跑没能开始：{Error}", ex.Message);
                        continue;
                    }

                    var plan = new ResumePlan(cp.Frames, choice == "resume-next" ? ResumeMode.NextNode : ResumeMode.AtNode);
                    if (cp.EndRequested) run.RequestEnd();
                    _logger.LogInformation("运行 {RunId} 续跑（{Mode}）", run.RunId, plan.Mode);
                    await ExecuteRunAsync(run, plan).ConfigureAwait(false);
                    return;
                }

                await SafeStopRecoveredAsync(run, "恢复时选择了安全停止").ConfigureAwait(false);
                return;
            }
        }
        catch (OperationCanceledException) when (run.StopRequested)
        {
            if (_checkpointFrozen) return;   // Runtime 又关了：检查点留着
            await SafeStopRecoveredAsync(run, run.StopReason ?? "流程被停止").ConfigureAwait(false);
        }
        catch (Exception ex) when (!_checkpointFrozen)
        {
            // 没想到的错：不能让这次运行一直占着设备和名额
            _logger.LogError(ex, "运行 {RunId} 恢复时出错", run.RunId);
            if (!run.IsTerminal)
            {
                Release(run);
                run.Finish(FlowRunState.Error, "恢复时出错：" + ex.Message, ex.GetBaseException().Message, _time.GetLocalNow());
            }
        }
    }

    private async Task SafeStopRecoveredAsync(FlowRun run, string reason)
    {
        try
        {
            var own = OwnDevices(run, run.Flow.DeviceIds);
            if (own.Count > 0)
                await _devices.EnterSafeStateAsync(SafeStateRequestReason.Recovery, own, CancellationToken.None).ConfigureAwait(false);
        }
        catch (Exception ex)
        {
            _logger.LogError(ex, "安全停止时让设备进入安全态出错");
        }
        Release(run);
        run.Finish(FlowRunState.Stopped, reason, null, _time.GetLocalNow());
        _logger.LogInformation("运行 {RunId} 已安全停止：{Reason}", run.RunId, reason);
    }

    /// <summary>
    /// Runtime 关闭：最后写一次检查点，然后冻结检查点（之后各分支退出时不再改写它）、停下运行。
    /// 不算结束：下次启动时恢复。设备的安全态由设备宿主在关闭时做。
    /// </summary>
    public async Task ShutdownAsync()
    {
        var runs = ActiveRuns();
        if (runs.Count == 0) return;
        _checkpointFrozen = true;
        _checkpoints.Freeze(runs.Where(r => r.State != FlowRunState.Recovering && !r.Finalizing)
            .Select(r => (Func<RunCheckpoint?>)(() => r.ToCheckpoint(_time.GetLocalNow()))).ToList());
        foreach (var run in runs)
        {
            _logger.LogWarning("Runtime 关闭：运行 {RunId} 中断（检查点已保存）", run.RunId);
            run.StopReason = "Runtime 关闭";
            run.WaitBlocks.ReleaseAll();
            run.PauseGate.Open();
            run.StopCts.Cancel();
        }
        await Task.WhenAll(runs.Select(async run =>
        {
            if (run.Completion is { } done)
            {
                try { await done.WaitAsync(Grace()).ConfigureAwait(false); }
                catch (TimeoutException) { _logger.LogWarning("关闭时运行 {RunId} 没能及时停下", run.RunId); }
            }
            run.Lease?.Dispose();
        })).ConfigureAwait(false);
    }

    // ================= 检查点 =================

    /// <summary>后台循环：运行有变化时写检查点（合并太快的变化）。由 FlowRuntimeHost 调用。</summary>
    public async Task RunCheckpointWriterAsync(CancellationToken ct)
    {
        while (!ct.IsCancellationRequested)
        {
            try
            {
                await _checkpointSignal.WaitAsync(ct).ConfigureAwait(false);
                await Task.Delay(Math.Max(0, _options.CurrentValue.CheckpointMinIntervalMs), ct).ConfigureAwait(false);
                SaveCheckpoint();
            }
            catch (OperationCanceledException) when (ct.IsCancellationRequested)
            {
                break;
            }
            catch (Exception ex)
            {
                _logger.LogError(ex, "写检查点出错");
            }
        }
    }

    /// <summary>流程里「发通知」交给谁发（通知服务启动时接上）；返回一句话：发到了哪、为什么没发。</summary>
    public Func<FlowNotice, string>? Notifier { get; set; }

    /// <summary>样品记录（SampleService 建起来时挂上）：流程里「样品」这一步用。</summary>
    public ISampleBook? Samples { get; set; }

    string IFlowRunControl.Notify(FlowNotice notice) => Notifier?.Invoke(notice) ?? "没发：通知没开";

    // ================= 轮流用的设备（ISA-88 申请 / 释放） =================

    /// <summary>报一条警告（等太久、占太久、要人看）：报警服务接上。key 一样的只报一次。</summary>
    public Action<string, string, string>? Alert { get; set; }

    /// <summary>那条警告的事过去了。</summary>
    public Action<string>? ClearAlert { get; set; }

    private static string DeviceLabel(FlowDefinition flow, string id) => flow.DeviceDisplayNames.TryGetValue(id, out var n) ? $"「{n}」" : $"「{id}」";

    private int _unitsVersion = -1;

    // 分配变了：在跑的几个都推一次（占着哪几台、在等的前面还有几个）
    private void OnUnitsChanged()
    {
        var v = _arbiter.Version;
        if (Interlocked.Exchange(ref _unitsVersion, v) == v) return;
        foreach (var run in ActiveRuns()) Raise(RunChanged, run.ToDto());
    }

    async Task IFlowRunControl.WindowMissedAsync(FlowRun run, string text, bool pause)
    {
        Alert?.Invoke($"window:{run.RunId}:{text}", $"「{run.Flow.Name}」时间窗超了", text + (pause ? "，按设置暂停这个实验" : ""));
        if (pause) await PauseForWaitAsync(run, "时间窗超了：" + text).ConfigureAwait(false);
    }

    async Task<IAsyncDisposable?> IFlowRunControl.AcquireTurnsAsync(FlowRun run, IReadOnlyCollection<string> deviceIds, HoldNode? hold, string step, NodeContext ctx, DateTimeOffset? deadline)
    {
        // 外面的「连着用」已经替这一段借着的不用再借；别的（包括同一个实验另一路借着的）都要排队
        var need = deviceIds.Where(id => run.TurnDevices.Contains(id) && ctx.HeldTurns?.Contains(id) != true).Distinct(StringComparer.Ordinal).ToList();
        if (need.Count == 0) return null;
        var names = need.Select(id => DeviceLabel(run.Flow, id)).ToList();
        var maxWait = hold?.MaxWaitSeconds;
        // 设备设的是「先要先给」的，标了急也不插队
        var urgent = hold?.Urgent == true && need.All(id => (_usage?.Get(id).Priority ?? "urgent") == "urgent");
        // 等太久往前提一位：设了最多等多久的，等到一半；没设的 10 min
        var boost = TimeSpan.FromSeconds(maxWait is { } mw ? Math.Max(1, mw / 2) : 600);
        var alertKey = $"turn:wait:{run.RunId}:{step}";
        var waited = false;
        var timedOut = false;
        try
        {
            while (true)
            {
                using var cancel = CancellationTokenSource.CreateLinkedTokenSource(ctx.Soft);
                var got = _arbiter.AcquireTurnsAsync(run.RunId, run.Flow.Name, need, urgent, boost, step, cancel.Token,
                    need.All(id => (_usage?.Get(id).Priority ?? "urgent") == "urgent") ? deadline : null);   // 先要先给的设备：时间窗也不插队
                if (!got.IsCompleted)
                {
                    if (!waited)
                    {
                        waited = true;
                        run.WaitMaxSeconds = maxWait;
                        _logger.LogInformation("运行 {RunId}「{Step}」在等{Devices}", run.RunId, step, string.Join("、", names));
                    }
                    StateChanged(run);
                    if (maxWait is { } seconds && !timedOut)
                    {
                        using var delayCts = CancellationTokenSource.CreateLinkedTokenSource(ctx.Soft);
                        var delay = Task.Delay(TimeSpan.FromSeconds(seconds), _time, delayCts.Token);
                        var first = await Task.WhenAny(got, delay).ConfigureAwait(false);
                        delayCts.Cancel();
                        ctx.Soft.ThrowIfCancellationRequested();   // 被停止了：不算等太久
                        if (first != got && !got.IsCompleted)
                        {
                            timedOut = true;
                            var text = $"「{run.Flow.Name}」的「{step}」等{string.Join("、", names)}超过 {Values.Format(seconds / 60)} min";
                            switch (hold!.OnTimeout)
                            {
                                case "error":
                                    cancel.Cancel();
                                    try
                                    {
                                        await got.ConfigureAwait(false);
                                        _arbiter.ReleaseTurns(run.RunId, need);   // 正好在这时候给了：还回去（还没用过，不用做交出去之前的指令）
                                    }
                                    catch (OperationCanceledException) { }
                                    throw new TimeoutException($"等{string.Join("、", names)}超过 {Values.Format(seconds / 60)} min 还没轮到（「连着用」设了等不到就按出错处理）");
                                case "pause":
                                    Alert?.Invoke(alertKey, $"「{run.Flow.Name}」等设备等太久，暂停了", text + "，按设置暂停这个实验；轮到以后要人点接着跑");
                                    await PauseForWaitAsync(run, text).ConfigureAwait(false);
                                    break;
                                default:
                                    Alert?.Invoke(alertKey, $"「{run.Flow.Name}」等设备等太久", text + "，接着等");
                                    break;
                            }
                        }
                    }
                }
                await got.ConfigureAwait(false);
                // 借到的时候实验暂停着：先还回去（还没用过，不用做交出去之前的指令），等接着跑了再排——不占着设备干等人
                if (!run.PauseGate.IsOpen)
                {
                    _arbiter.ReleaseTurns(run.RunId, need);
                    if (!waited) { waited = true; run.WaitMaxSeconds = maxWait; }
                    StateChanged(run);
                    await run.PauseGate.WaitAsync(ctx.Soft).ConfigureAwait(false);
                    continue;
                }
                break;
            }
        }
        finally
        {
            if (waited)
            {
                run.WaitMaxSeconds = null;
                ClearAlert?.Invoke(alertKey);
                StateChanged(run);
            }
        }
        _logger.LogInformation("运行 {RunId}「{Step}」借到了{Devices}", run.RunId, step, string.Join("、", names));
        return new TurnLease(this, run, need, step);
    }

    // 等设备等太久、设了暂停：暂停这个实验（设备保持现在的样子），接着等；轮到以后要人点接着跑
    private async Task PauseForWaitAsync(FlowRun run, string reason)
    {
        await run.ControlLock.WaitAsync().ConfigureAwait(false);
        try
        {
            if (run.State != FlowRunState.Running) return;
            run.PauseInfo = new PauseInfoDto(_time.GetLocalNow(), null, null, reason, KeepDevices: true, Manual: false);
            if (!run.TrySetState(FlowRunState.Pausing, FlowRunState.Running)) { run.PauseInfo = null; return; }
            await PauseCoreAsync(run, keepDevices: true).ConfigureAwait(false);
        }
        finally
        {
            run.ControlLock.Release();
        }
    }

    /// <summary>还回去：先做每台设备「交出去之前」的指令（急停时不做，标成「要人看」），做不成也标「要人看」，再还。</summary>
    private async Task GiveBackAsync(FlowRun run, IReadOnlyList<string> ids, string step, string? abandoned = null)
    {
        // 急停、命令没等它做完：不做交出去之前的指令（设备可能还在动），还的时候一起标「要人看」
        var stopWhy = run.EmergencyStopped ? $"急停时「{run.Flow.Name}」正借着它" : abandoned != null ? $"「{run.Flow.Name}」的「{step}」{abandoned}" : null;
        if (stopWhy != null)
        {
            _arbiter.ReleaseTurns(run.RunId, ids, _ => stopWhy + "；确认现场以后再借出去");
            foreach (var id in ids) Alert?.Invoke($"turn:attention:{id}", $"{DeviceLabel(run.Flow, id)}要人看", stopWhy);
            _logger.LogWarning("运行 {RunId}「{Step}」还了{Devices}，标成要人看：{Why}", run.RunId, step, string.Join("、", ids), stopWhy);
            return;
        }
        foreach (var id in ids)
        {
            var cmd = _usage?.Get(id).HandOverCommand;
            if (cmd == null) continue;
            var label = DeviceLabel(run.Flow, id);
            try
            {
                await RunDeviceCommandAsync(id, cmd, TimeSpan.FromSeconds(Math.Max(30, _options.CurrentValue.StopDevicesTimeoutSeconds * 6))).ConfigureAwait(false);
                _logger.LogInformation("运行 {RunId} 还{Device}之前做了「{Command}」", run.RunId, label, cmd);
            }
            catch (Exception ex)
            {
                _logger.LogError(ex, "运行 {RunId} 还{Device}之前的「{Command}」没做成", run.RunId, label, cmd);
                _arbiter.MarkAttention(id, $"「{run.Flow.Name}」还它之前「{cmd}」没做成（{ex.GetBaseException().Message}）；确认现场以后再借出去");
                Alert?.Invoke($"turn:attention:{id}", $"{label}要人看", $"「{run.Flow.Name}」还它之前「{cmd}」没做成：{ex.GetBaseException().Message}");
            }
        }
        _logger.LogInformation("运行 {RunId}「{Step}」还了{Devices}", run.RunId, step, string.Join("、", ids.Select(id => DeviceLabel(run.Flow, id))));
        _arbiter.ReleaseTurns(run.RunId, ids);
    }

    // 发一条设备指令（用参数的默认值），限时
    private async Task RunDeviceCommandAsync(string deviceId, string commandName, TimeSpan timeout)
    {
        if (!_devices.TryGetDevice(deviceId, out var device)) throw new InvalidOperationException("设备不在设备注册表里");
        var command = device.Commands?.FirstOrDefault(c => c.Name == commandName) ?? throw new InvalidOperationException($"设备没有「{commandName}」这条指令");
        var input = CommandParameters.Build(command, new Dictionary<string, string>());
        var work = command.AsyncAction != null ? Task.Run(() => command.AsyncAction(input)) : Task.Run(() => command.Action!(input));
        await work.WaitAsync(timeout).ConfigureAwait(false);
    }

    private sealed class TurnLease : ITurnLease
    {
        private string? _abandoned;

        /// <summary>命令没等它做完就不等了（还在驱动里跑）：不做交出去之前的指令，还的时候标成「要人看」。</summary>
        public void Abandon(string why) => _abandoned = why;

        public ValueTask ReleaseUnusedAsync()
        {
            if (Interlocked.Exchange(ref _done, 1) == 0) _owner._arbiter.ReleaseTurns(_run.RunId, _ids);
            return ValueTask.CompletedTask;
        }

        private readonly FlowRuntime _owner;
        private readonly FlowRun _run;
        private readonly IReadOnlyList<string> _ids;
        private readonly string _step;
        private int _done;

        public TurnLease(FlowRuntime owner, FlowRun run, IReadOnlyList<string> ids, string step)
        {
            _owner = owner;
            _run = run;
            _ids = ids;
            _step = step;
        }

        public async ValueTask DisposeAsync()
        {
            if (Interlocked.Exchange(ref _done, 1) == 1) return;
            await _owner.GiveBackAsync(_run, _ids, _step, _abandoned).ConfigureAwait(false);
        }
    }

    /// <summary>后台：轮流用的设备一次借太久了报警（不抢回来）；等太久的往前提（要靠时间推着走）。由 FlowRuntimeHost 调用。</summary>
    public async Task RunTurnWatchAsync(CancellationToken ct)
    {
        var alerted = new HashSet<string>(StringComparer.Ordinal);
        while (!ct.IsCancellationRequested)
        {
            try
            {
                await Task.Delay(TimeSpan.FromSeconds(15), _time, ct).ConfigureAwait(false);
                _arbiter.Reconsider();
                var now = _time.GetLocalNow();
                var holding = new HashSet<string>(StringComparer.Ordinal);
                foreach (var h in _arbiter.TurnHolds())
                {
                    var key = $"turn:hold:{h.DeviceId}:{h.RunId}:{h.Since.UtcTicks}";
                    holding.Add(key);
                    var max = _usage?.Get(h.DeviceId).MaxHoldMinutes ?? 10;
                    if (now - h.Since < TimeSpan.FromMinutes(max) || !alerted.Add(key)) continue;
                    var flow = Find(h.RunId)?.Flow;
                    var label = flow != null ? DeviceLabel(flow, h.DeviceId) : $"「{h.DeviceId}」";
                    Alert?.Invoke(key, $"{label}被借太久了", $"「{h.FlowName}」的「{h.Step}」借了超过 {Values.Format(max)} min 还没还（不抢回来，看看现场）");
                }
                foreach (var key in alerted.Where(k => !holding.Contains(k)).ToList())
                {
                    alerted.Remove(key);
                    ClearAlert?.Invoke(key);
                }
            }
            catch (OperationCanceledException) when (ct.IsCancellationRequested)
            {
                break;
            }
            catch (Exception ex)
            {
                _logger.LogError(ex, "看轮流用的设备出错");
            }
        }
    }

    void IFlowRunControl.SaveCheckpointNow(FlowRun run)
    {
        if (!IsActive(run)) return;
        try
        {
            if (_checkpointFrozen)
                _checkpoints.MarkDoneWhileFrozen(run.RunId, run.Frames.Snapshot().Where(f => f.Kind == FrameKind.Node && f.Phase == RunFrame.Done).Select(f => f.Path).ToList());
            else
                SaveCheckpoint(run);
        }
        catch (Exception ex) when (ex is IOException or UnauthorizedAccessException or NotSupportedException)
        {
            _logger.LogError(ex, "写检查点出错（流程照常执行，但这时断电可能无法正确恢复）");
        }
    }

    /// <summary>有变化的运行写检查点。</summary>
    private void SaveCheckpoint()
    {
        if (_checkpointFrozen) return;
        List<string> ids;
        lock (_dirty)
        {
            ids = _dirty.ToList();
            _dirty.Clear();
        }
        foreach (var id in ids)
        {
            FlowRun? run;
            lock (_runsLock) run = _active.FirstOrDefault(r => r.RunId == id);
            if (run != null) SaveCheckpoint(run);
        }
    }

    private void SaveCheckpoint(FlowRun run)
    {
        if (_checkpointFrozen || run.State == FlowRunState.Recovering) return;   // 等待恢复时保留原来的检查点
        _checkpoints.Save(run.RunId, () => run.IsTerminal || run.Finalizing ? null : run.ToCheckpoint(_time.GetLocalNow()));
    }

    // ================= IRunObserver =================

    public void StateChanged(FlowRun run)
    {
        var changed = run.ToDto();
        Raise(RunChanged, changed);
        // sys.run.* 写还在跑的里面最近开始的那个（几个实验同时跑时，一个做完不会让它们看起来都做完了）；都没在跑了就是这次
        var dto = ActiveRuns().LastOrDefault()?.ToDto() ?? changed;
        var now = _time.GetLocalNow();
        _tags.Write("sys.run.state", dto.State.ToString(), now, TagQuality.Good, new TagMeta(DisplayName: "流程状态"));
        _tags.Write("sys.run.id", dto.RunId, now, TagQuality.Good, new TagMeta(DisplayName: "运行 ID"));
        _tags.Write("sys.run.flow", dto.FlowName, now, TagQuality.Good, new TagMeta(DisplayName: "流程"));
        _tags.Write("sys.run.count", ActiveRuns().Count, now, TagQuality.Good, new TagMeta(DisplayName: "在跑的实验"));
        ((IRunObserver)this).CheckpointNeeded(run);
    }

    void IRunObserver.NodeStatus(FlowRun run, NodeStatusChangedDto e) => Raise(NodeStatusChanged, e);

    void IRunObserver.Progress(FlowRun run)
    {
        var total = run.TotalNodes;
        var pct = total == 0 ? 0 : Math.Min(100, 100.0 * run.CompletedNodes / total);
        Raise(ProgressChanged, new RunProgressDto(run.RunId, run.CompletedNodes, total, Math.Round(pct, 1)));
        _tags.Write("sys.run.progress", Math.Round(pct, 1), _time.GetLocalNow(), TagQuality.Good, new TagMeta(DisplayName: "流程进度", Unit: "%"));
    }

    void IRunObserver.Variable(FlowRun run, string name, object? value, string? nodeId)
    {
        var now = _time.GetLocalNow();
        Raise(VariableChanged, new VariableChangedDto(run.RunId, name, value, now, nodeId));
        _tags.Write("var." + name, value is DateTime dt ? dt.ToString("O") : value, now, TagQuality.Good, new TagMeta(DisplayName: name));
    }

    void IRunObserver.CheckpointNeeded(FlowRun run)
    {
        if (_checkpointFrozen || !IsActive(run)) return;
        lock (_dirty) _dirty.Add(run.RunId);
        try { _checkpointSignal.Release(); }
        catch (SemaphoreFullException) { /* 已经有一次写入在排队，会把这次的变化一起写进去 */ }
    }

    private void Raise<T>(EventHandler<T>? handler, T args)
    {
        try { handler?.Invoke(this, args); }
        catch (Exception ex) { _logger.LogError(ex, "流程事件的订阅方出错"); }
    }

    // ================= 小工具 =================

    private string NewRunId() => $"run-{_time.GetLocalNow():yyyyMMdd-HHmmss}-{Guid.NewGuid().ToString("N")[..6]}";

    private static string Hash(IReadOnlyDictionary<string, string> overrides)
    {
        var text = string.Join("\n", overrides.OrderBy(p => p.Key, StringComparer.Ordinal).Select(p => p.Key + "=" + p.Value));
        return Convert.ToHexString(SHA256.HashData(Encoding.UTF8.GetBytes(text)))[..8].ToLowerInvariant();
    }

    private static string Summarize(IReadOnlyList<FlowDiagnosticDto> diagnostics)
    {
        var errors = diagnostics.Where(d => d.Severity == FlowDiagnosticSeverity.Error).ToList();
        var shown = errors.Take(5).Select(d => d.NodeName != null ? $"「{d.NodeName}」{d.Message}" : d.Message);
        return string.Join("；", shown) + (errors.Count > 5 ? $"……共 {errors.Count} 个错误" : "");
    }
}

/// <summary>流程里的一条通知：哪次运行、哪一步、标题和几行字、级别、发到哪几个地方。</summary>
public sealed record FlowNotice(string RunId, string FlowName, string NodeId, string Title, IReadOnlyList<string> Lines, string Level, IReadOnlyList<string> ChannelIds, bool Simulation = false, IReadOnlyList<string>? UserIds = null);
