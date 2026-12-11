using System.Globalization;
using System.Text.Json;
using MaxChemical.Contracts;
using MaxChemical.Runtime.Core.Alarms;
using MaxChemical.Runtime.Core.Audit;
using MaxChemical.Runtime.Core.Devices;
using MaxChemical.Runtime.Core.Flows;
using MaxChemical.Runtime.Core.History;
using MaxChemical.Runtime.Core.Projects;
using MaxChemical.Runtime.Core.Queue;
using Microsoft.Extensions.Hosting;
using Microsoft.Extensions.Logging;
using Microsoft.Extensions.Options;

namespace MaxChemical.Runtime.Core.Doe;

public sealed class DoeOptions
{
    public const string Section = "Doe";
    public string Folder { get; set; } = "State/doe";
    public int CheckIntervalMs { get; set; } = 1000;
    public int MaxTrials { get; set; } = 200;
    /// <summary>出建议的：ax（services/doe 的 Python 服务，Ax / BoTorch）或 builtin（Runtime 自己的高斯过程）。</summary>
    public string Engine { get; set; } = "ax";
    public string AxUrl { get; set; } = "http://127.0.0.1:5090";
    /// <summary>配了就由 Runtime 带起 Ax 服务：Python 的路径（services/doe/.venv 里的）和 services/doe 目录。</summary>
    public string? AxPython { get; set; }
    public string? AxDir { get; set; }
}

/// <summary>
/// DOE（画板 Helm-DoeList / DoeNew / DoeEdit / DoeFill）：挑流程里几步的数当变量，一次一次地跑（部署项目最新发布的版本，
/// 开始时用参数覆盖「{节点}.{参数}」把这一次的值带进去），跑完填结果（或从这次运行记下的读数算），按 <see cref="DoeModel"/> 建议下一组。
/// 同一时间只跑一个 DOE；有别的流程在跑、队列开着时等着。出错的那一次记成「没做成」，不算进模型，接着下一次。
/// 跑着的时候改范围、目标、次数都记进这个 DOE 的修改记录（谁、什么时候、改了什么、为什么、从第几次起）。
/// 每个 DOE 存一个文件 State/doe/&lt;Id&gt;.json。
/// </summary>
public sealed class DoeService : BackgroundService
{
    private readonly FlowRuntime _flows;
    private readonly ProjectDeployer _deployer;
    private readonly ProjectStore _projects;
    private readonly FlowReviewStore _reviews;
    private readonly DevicePluginCatalog? _catalog;
    private readonly HistoryWriter _history;
    private readonly SemaphoreSlim _historyGate = new(1, 1);
    private readonly HistoryRecorder _recorder;
    private readonly RunQueueService _queue;
    private readonly AlarmService _alarms;
    private readonly AuditLog _audit;
    private readonly TimeProvider _time;
    private readonly IOptionsMonitor<DoeOptions> _options;
    private readonly ILogger<DoeService> _logger;
    private readonly object _gate = new();
    private readonly SemaphoreSlim _tick = new(1, 1);
    private Dictionary<string, DoeDto> _all = new();
    private bool _loaded;
    private string? _waiting;
    // 上次要开始时设备被别的实验占着：等着，下次再试
    private string? _busy;
    // 上次「等设备」时设备分配是第几版：没变就不再试
    private int _busyVersion = -1;
    // 在跑的 DOE 的名字：不加锁就能读（队列在它自己的锁里问，免得两把锁交叉）
    private volatile string? _runningName;
    private Dictionary<string, double> _minutes = new();
    private DateTimeOffset _minutesAt = DateTimeOffset.MinValue;

    public DoeService(FlowRuntime flows, ProjectDeployer deployer, ProjectStore projects, FlowReviewStore reviews, DevicePluginCatalog? catalog,
        HistoryWriter history, HistoryRecorder recorder, RunQueueService queue, AlarmService alarms, AuditLog audit, TimeProvider time,
        IOptionsMonitor<DoeOptions> options, ILogger<DoeService> logger, IDoeEngine? engine = null)
    {
        Engine = engine ?? new BuiltinDoeEngine();
        _flows = flows;
        _deployer = deployer;
        _projects = projects;
        _reviews = reviews;
        _catalog = catalog;
        _history = history;
        _recorder = recorder;
        _queue = queue;
        _alarms = alarms;
        _audit = audit;
        _time = time;
        _options = options;
        _logger = logger;
        // 有 DOE 在跑时队列不接下一个（两个都去部署会打架）
        _queue.BusyElsewhere = () => RunningName() is { } n ? $"DOE「{n}」在跑，它停下以后才接下一个" : null;
        // 队列里「从 DOE 加几次」：轮到时由队列来跑这个 DOE 的下一次
        _queue.DoeLookup = id => { lock (_gate) { EnsureLoaded(); return _all.TryGetValue(id, out var d) ? (d.Name, d.ProjectId) : null; } };
        _queue.DoeQueued = QueuedBy;
        _queue.RunDoeTrial = RunNextForQueueAsync;
    }

    public event EventHandler? Changed;

    /// <summary>出下一组建议的（Ax 或 Runtime 自己的）。</summary>
    public IDoeEngine Engine { get; }

    public Task<DoeEngineStatusDto> EngineStatusAsync(CancellationToken ct) => Engine.StatusAsync(ct);

    // ================= 建议（在锁外面问，问完回到锁里按「DOE 没变过」来用） =================

    private readonly Dictionary<string, (string Key, (DoeSuggestionDto Suggestion, double? Gain)? Sug, string? Error)> _sugCache = new();

    // DOE 变了（多了一次、结果、算不算、改了设置）建议就要重算
    private static string SugKey(DoeDto d) =>
        $"{d.Trials.Count}|{d.Changes.Count}|{d.Status}|{string.Join(",", d.Trials.Select(t => $"{t.No}{t.Status}{t.Result}{t.Counted}"))}";

    /// <summary>按这个 DOE 现在的样子问一次建议（问过的、DOE 没变过的不重问；上次出错的重问）。在锁外面调。</summary>
    private readonly Dictionary<string, (string Key, Task Task)> _asking = new();

    private Task PrefetchAsync(DoeDto d, CancellationToken ct)
    {
        var key = SugKey(d);
        lock (_sugCache)
        {
            if (_sugCache.TryGetValue(d.Id, out var c) && c.Key == key && c.Error == null) return Task.CompletedTask;
            // 同一个样子已经在问了（定时检查、几个页面一起要）：等那一个，不重复问
            if (_asking.TryGetValue(d.Id, out var a) && a.Key == key && !a.Task.IsCompleted) return a.Task;
            var t = AskAsync(d, key, ct);
            _asking[d.Id] = (key, t);
            return t;
        }
    }

    private async Task AskAsync(DoeDto d, string key, CancellationToken ct)
    {
        await Task.Yield();
        try
        {
            var s = await Engine.SuggestAsync(d, Seed(d), ct).ConfigureAwait(false);
            lock (_sugCache) _sugCache[d.Id] = (key, s, null);
        }
        catch (DoeEngineException ex)
        {
            _logger.LogWarning("DOE「{Name}」要建议没要到：{Error}", d.Name, ex.Message);
            lock (_sugCache) _sugCache[d.Id] = (key, null, ex.Message);
        }
    }

    /// <summary>锁里用：这个样子的 DOE 问过建议了吗（没问过 / DOE 变过了返回 false）。</summary>
    private bool TryPrefetched(DoeDto d, out (DoeSuggestionDto Suggestion, double? Gain)? sug, out string? error)
    {
        lock (_sugCache)
        {
            if (_sugCache.TryGetValue(d.Id, out var c) && c.Key == SugKey(d)) { sug = c.Sug; error = c.Error; return true; }
        }
        sug = null;
        error = null;
        return false;
    }

    /// <summary>驱动类型 + 命令名 → 命令的参数表（测试里不装驱动插件时用）。</summary>
    internal Func<string, string, DeviceCommandDto?>? CommandLookup { get; set; }

    private static readonly string[] Open = { "Planned", "Starting", "Running" };
    private static bool Ended(FlowRunState s) => s is FlowRunState.Completed or FlowRunState.Stopped or FlowRunState.Error;
    private const string AlarmKey = "doe:held";

    // ================= 读 =================

    public IReadOnlyList<DoeSummaryDto> List()
    {
        lock (_gate)
        {
            EnsureLoaded();
            return _all.Values.Select(Summary).ToList();
        }
    }

    private static DoeSummaryDto Summary(DoeDto d)
    {
        var best = DoeModel.Best(d);
        return new DoeSummaryDto(d.Id, d.Name, d.ProjectId, d.ProjectName, d.Status, d.Held,
            Made(d), d.Trials.Count(t => t.Status == "AwaitResult"), d.MaxTrials,
            d.Trials.FirstOrDefault(t => t.Status is "Running" or "Starting")?.No, best?.Result, best?.No,
            d.Objective.Name, d.Objective.Unit, d.Objective.Direction, d.Variables.Count, d.CreatedBy, d.CreatedAt, d.StartedAt, d.EndedAt, d.ParentId);
    }

    public DoeDto Get(string id)
    {
        lock (_gate)
        {
            EnsureLoaded();
            var d = Find(id);
            var mins = _minutes.TryGetValue(ArchiveIdOf(d.ProjectId) ?? "", out var m) ? m : (double?)null;
            return d with { Waiting = d.Status == "Running" ? _waiting : null, MinutesPerRun = mins };
        }
    }

    private DoeDto Find(string id) => _all.TryGetValue(id, out var d) ? d : throw FlowRuntimeException.NotFound("没有这个 DOE");

    /// <summary>下一组会是什么（不存）。</summary>
    /// <summary>下一组（只看排着的和问过的建议，不去问；小桐用）。</summary>
    public DoeSuggestionDto? PeekNext(string id)
    {
        DoeDto d;
        lock (_gate) { EnsureLoaded(); if (!_all.TryGetValue(id, out var found)) return null; d = found; }
        if (d.Trials.FirstOrDefault(t => t.Status == "Planned") is { } planned)
            return new DoeSuggestionDto(planned.No, planned.Source, planned.Params, planned.PredMean, planned.PredStd, "排好的");
        return TryPrefetched(d, out var s, out _) ? s?.Suggestion : null;
    }

    public async Task<DoeSuggestionDto?> NextAsync(string id, CancellationToken ct)
    {
        DoeDto d;
        lock (_gate) { EnsureLoaded(); d = Find(id); }
        if (d.Trials.FirstOrDefault(t => t.Status == "Planned") is { } planned)
            return new DoeSuggestionDto(planned.No, planned.Source, planned.Params, planned.PredMean, planned.PredStd, planned.Source == "init" ? "排好的铺点" : planned.Source == "manual" ? "自己加的" : "模型给的");
        // DOE 问的时候刚好变了：按新的样子再问一次
        for (var k = 0; k < 2; k++)
        {
            await PrefetchAsync(d, ct).ConfigureAwait(false);
            if (TryPrefetched(d, out var s, out var error))
            {
                if (error != null) throw new FlowRuntimeException(503, $"下一组建议没要到：{error}");
                return s?.Suggestion;
            }
            lock (_gate) d = Find(id);
        }
        return null;
    }

    public DoeSurfaceDto? Surface(string id, string x, string y)
    {
        DoeDto d;
        lock (_gate) { EnsureLoaded(); d = Find(id); }
        return DoeModel.Surface(d, x, y);
    }

    private static int Seed(DoeDto d) => StringComparer.Ordinal.GetHashCode(d.Id) ^ (d.Trials.Count * 7919);

    // ================= 新建时挑变量 =================

    public DoeCandidatesDto Candidates(string projectId, string? archiveJson = null)
    {
        var json = archiveJson ?? _reviews.Latest(projectId)?.Json ?? _projects.Read(projectId) ?? throw FlowRuntimeException.NotFound($"没有项目「{projectId}」");
        ProjectArchive a;
        try { a = ProjectArchive.Parse(json); }
        catch (Exception ex) when (ex is JsonException or FormatException) { throw FlowRuntimeException.BadRequest("项目存档读不了：" + ex.Message); }
        var steps = FlowReviewStore.Steps(a.Nodes);
        var list = new List<DoeVariableDto>();
        foreach (var (n, step) in steps)
        {
            var where = $"第 {step} 步「{n.DisplayName}」";
            if (!string.IsNullOrEmpty(n.DeviceCommandName) && n.BoundDeviceId is { } dev)
            {
                var type = a.Devices.FirstOrDefault(x => x.Id == dev)?.TypeName;
                DeviceCommandDto? cmd = null;
                if (type != null && CommandLookup != null) cmd = CommandLookup(type, n.DeviceCommandName);
                else if (type != null && _catalog != null && _catalog.TryGetType(type, out var e)) cmd = e.Commands().FirstOrDefault(c => c.Name == n.DeviceCommandName);
                if (cmd == null) continue;
                foreach (var p in cmd.Inputs.Where(p => p.Kind == "number"))
                {
                    var raw = n.ParameterOverrides.TryGetValue(p.Name, out var o) && !string.IsNullOrWhiteSpace(o) ? o : p.Default;
                    if (!TryNum(raw, out var cur)) continue;
                    var dec = p.Decimals ?? Decimals(raw!);
                    list.Add(new DoeVariableDto($"{n.NodeId}.{p.Name}", p.Label is { Length: > 0 } l ? l : p.Name, where, p.Unit, "range",
                        Around(cur, p.Min, p.Max, -1, dec), Around(cur, p.Min, p.Max, 1, dec), Array.Empty<double>(), cur, dec, p.Min, p.Max));
                }
            }
            else if (n.LogicCommandType is { } lt)
            {
                // 「设变量」设成一个固定的数：这个变量可以当 DOE 变量（每一次换一个数，后面用到它的步骤跟着变）。
                // 设成别的变量、算式、设备读数的是运行中算出来的，不行；文字、是 / 否的也不行。
                if (lt.Equals("SetVariable", StringComparison.OrdinalIgnoreCase))
                {
                    var vn = ExpressionEvaluator.ExtractActualVariableName(n.LogicProperties.GetValueOrDefault("VariableName")?.ToString() ?? "");
                    var vt = n.LogicProperties.GetValueOrDefault("VariableType")?.ToString() ?? "String";
                    var raw = n.LogicProperties.GetValueOrDefault("VariableValue")?.ToString()?.Trim();
                    if (vn.Length == 0 || vt is not ("Number" or "Integer" or "Double") || !TryNum(raw, out var cur)) continue;
                    var dec = vt == "Integer" ? 0 : Decimals(raw!);
                    list.Add(new DoeVariableDto($"{n.NodeId}.VariableValue", $"变量 {vn}", where, null, "range", Around(cur, null, null, -1, dec), Around(cur, null, null, 1, dec),
                        Array.Empty<double>(), cur, dec, null, null));
                    continue;
                }
                foreach (var (key, label) in LogicNumbers(lt))
                {
                    // 按一张表的重复：次数是表的行数，LoopCount 不起作用，不拿来当 DOE 变量
                    if (key == "LoopCount" && string.Equals(n.LogicProperties.GetValueOrDefault("LoopType")?.ToString(), "Table", StringComparison.OrdinalIgnoreCase)) continue;
                    if (!n.LogicProperties.TryGetValue(key, out var v) || !TryNum(v?.ToString(), out var cur)) continue;
                    var unit = key == "WaitTime" && lt.Equals("Wait", StringComparison.OrdinalIgnoreCase) ? UnitOf(n.LogicProperties.GetValueOrDefault("TimeUnit")?.ToString())
                        : key == "WaitTime" ? "s" : key == "LoopCount" ? "次" : null;
                    var dec = key == "LoopCount" ? 0 : Decimals(v!.ToString()!);
                    list.Add(new DoeVariableDto($"{n.NodeId}.{key}", label, where, unit, "range", Around(cur, key == "LoopCount" ? 1 : 0, null, -1, dec), Around(cur, 0, null, 1, dec),
                        Array.Empty<double>(), cur, dec, key == "LoopCount" ? 1 : 0, null));
                }
            }
        }
        var mins = _minutes.TryGetValue(a.ProjectId ?? "", out var m) ? m : (double?)null;
        return new DoeCandidatesDto(projectId, a.ProjectName ?? projectId, _deployer.VersionOf(projectId), steps.Count, mins, list);
    }

    private static IEnumerable<(string Key, string Label)> LogicNumbers(string type) => type.ToLowerInvariant() switch
    {
        "wait" => new[] { ("WaitTime", "等待时长") },
        "loop" => new[] { ("LoopCount", "重复次数"), ("WaitTime", "每遍之间等") },
        _ => Array.Empty<(string, string)>(),
    };

    private static string UnitOf(string? u) => (u ?? "").ToLowerInvariant() switch { "minutes" => "min", "hours" => "h", _ => "s" };

    // 默认范围：现在的值上下各 30 %（按小数位取整，不超过驱动的上下限；取整后挤到一起的再拉开一格）
    private static double? Around(double cur, double? lo, double? hi, int side, int decimals)
    {
        var span = Math.Abs(cur) > 1e-9 ? Math.Abs(cur) * 0.3 : 1;
        var step = Math.Pow(10, -Math.Clamp(decimals, 0, 6));
        var v = Math.Round(cur + side * span, Math.Clamp(decimals, 0, 6), MidpointRounding.AwayFromZero);
        if (Math.Abs(v - cur) < step / 2) v = cur + side * step;
        if (lo is { } a) v = Math.Max(a, v);
        if (hi is { } b) v = Math.Min(b, v);
        return v;
    }

    private static bool TryNum(string? s, out double v) => double.TryParse(s, NumberStyles.Float, CultureInfo.InvariantCulture, out v) && double.IsFinite(v);

    private static int Decimals(string s)
    {
        var i = s.IndexOf('.');
        return i < 0 ? 0 : Math.Min(4, s.Length - i - 1);
    }

    // ================= 存草稿 / 删 =================

    public DoeDto SaveDraft(DoeDto input, string by)
    {
        var clean = Validate(Authoritative(input));
        if (clean.StopAt is { } sat && sat <= _time.GetLocalNow()) throw FlowRuntimeException.BadRequest("「到某个时间就停」要选以后的时间");
        DoeDto saved;
        lock (_gate)
        {
            EnsureLoaded();
            var now = _time.GetLocalNow();
            if (string.IsNullOrEmpty(clean.Id))
            {
                var p = _projects.List(null).FirstOrDefault(x => x.Id == clean.ProjectId) ?? throw FlowRuntimeException.NotFound($"没有项目「{clean.ProjectId}」");
                // 新建的不收界面送来的「每一次」：上一轮带过来的只能由「另开一轮」在 Runtime 里生成
                saved = clean with { Id = NewId(), ProjectName = p.Name, Status = "Draft", CreatedBy = by, CreatedAt = now, StartedAt = null, EndedAt = null,
                    Trials = Array.Empty<DoeTrialDto>(), Changes = Array.Empty<DoeChangeDto>(), Held = null, PauseAfterCurrent = false, ParentId = null, NoImproveSince = 0 };
            }
            else
            {
                var old = Find(clean.Id);
                if (old.Status != "Draft") throw FlowRuntimeException.Conflict("已经开始了：要改用「改这个 DOE」，写明为什么改");
                saved = old with
                {
                    Name = clean.Name, Variables = clean.Variables, Constraints = clean.Constraints, Objective = clean.Objective, Metrics = clean.Metrics,
                    InitialCount = clean.InitialCount, MaxTrials = clean.MaxTrials, StopAfterNoImprove = clean.StopAfterNoImprove, StopBelowGain = clean.StopBelowGain, StopAt = clean.StopAt,
                    Parallel = clean.Parallel, Lanes = clean.Lanes,
                };
            }
            Commit(saved);
        }
        Changed?.Invoke(this, EventArgs.Empty);
        return saved;
    }

    /// <summary>
    /// 变量以 Runtime 从项目里读出来的为准：键要是这个项目里真有的数；设备上下限、现在的值、第几步、小数位都用 Runtime 的（界面送来的上下限不算）。
    /// </summary>
    private DoeDto Authoritative(DoeDto d)
    {
        if (string.IsNullOrWhiteSpace(d.ProjectId)) throw FlowRuntimeException.BadRequest("选用哪个流程");
        var cands = Candidates(d.ProjectId).Candidates.ToDictionary(c => c.Key);
        var vars = (d.Variables ?? Array.Empty<DoeVariableDto>()).Select(v =>
            cands.TryGetValue(v.Key ?? "", out var c)
                ? v with { Label = c.Label, Step = c.Step, Unit = c.Unit, Current = c.Current, Decimals = c.Decimals, HardMin = c.HardMin, HardMax = c.HardMax, Choices = v.Choices ?? Array.Empty<double>() }
                : throw FlowRuntimeException.BadRequest($"「{v.Label}」不是这个流程里能改的数（流程改过了？重新挑一下）")).ToList();
        var (parallel, lanes) = CheckLanes(d with { Variables = vars }, d.Parallel, d.Lanes);
        return d with { Variables = vars, Trials = d.Trials ?? Array.Empty<DoeTrialDto>(), Changes = d.Changes ?? Array.Empty<DoeChangeDto>(), Parallel = parallel, Lanes = lanes };
    }

    /// <summary>
    /// 几组同时跑：另外几个项目要是同一个流程在别的设备上（DOE 改的那几个数，每个项目里都要有同一步、同一个参数），
    /// 同时跑几组不能比项目多（1–8）。
    /// </summary>
    private (int Parallel, IReadOnlyList<string>? Lanes) CheckLanes(DoeDto d, int parallel, IReadOnlyList<string>? lanes)
    {
        var list = (lanes ?? Array.Empty<string>()).Select(x => x?.Trim() ?? "").Where(x => x.Length > 0 && x != d.ProjectId).Distinct(StringComparer.Ordinal).ToList();
        if (parallel < 1 || parallel > 8) throw FlowRuntimeException.BadRequest("同时跑几组：1–8");
        if (parallel > 1 + list.Count) throw FlowRuntimeException.BadRequest($"同时跑 {parallel} 组要有 {parallel} 个项目（同一个流程在不同设备上），现在只有 {1 + list.Count} 个");
        // 目标从数据里算的是某一台设备的数（「设备.参数」）：换到别的设备上跑，算的就不是这一组的了
        if (list.Count > 0 && d.Objective.Source == "tag")
            throw FlowRuntimeException.BadRequest("目标从数据里算时只能在一个项目上跑（算的是那一台设备的数）：几组同时跑要改成人工填，或者不选别的项目");
        var keys = d.Variables.Select(v => (v.Key, v.Label)).Concat((d.Fixed ?? new Dictionary<string, double>()).Keys.Select(k => (k, k))).ToList();
        foreach (var lane in list)
        {
            var name = _projects.List(null).FirstOrDefault(x => x.Id == lane)?.Name ?? throw FlowRuntimeException.NotFound($"没有项目「{lane}」");
            var there = Candidates(lane).Candidates.Select(c => c.Key).ToHashSet(StringComparer.Ordinal);
            var missing = keys.Where(k => !there.Contains(k.Item1)).Select(k => k.Item2).ToList();
            if (missing.Count > 0)
                throw FlowRuntimeException.BadRequest($"项目「{name}」里没有{string.Join("、", missing.Select(m => $"「{m}」"))}这一步的数：几个项目要是同一个流程（复制一份，换成另一台设备）");
        }
        return (parallel, list.Count > 0 ? list : null);
    }

    private string NewId()
    {
        var stamp = _time.GetLocalNow().ToString("yyyyMMdd-HHmmss", CultureInfo.InvariantCulture);
        var id = "doe-" + stamp;
        for (var i = 2; _all.ContainsKey(id); i++) id = $"doe-{stamp}-{i}";
        return id;
    }

    private DoeDto Validate(DoeDto d)
    {
        var name = d.Name?.Trim() ?? "";
        if (name.Length == 0) throw FlowRuntimeException.BadRequest("给这个 DOE 起个名字");
        if (name.Length > 60) throw FlowRuntimeException.BadRequest("名字太长了（最多 60 字）");
        if (string.IsNullOrWhiteSpace(d.ProjectId)) throw FlowRuntimeException.BadRequest("选用哪个流程");
        var vars = (d.Variables ?? Array.Empty<DoeVariableDto>()).ToList();
        if (vars.Count == 0) throw FlowRuntimeException.BadRequest("至少挑一个变量");
        if (vars.Count > 12) throw FlowRuntimeException.BadRequest("变量最多 12 个（变量越多要做的次数越多）");
        if (vars.Select(v => v.Key).Distinct().Count() != vars.Count) throw FlowRuntimeException.BadRequest("同一个变量挑了两次");
        foreach (var v in vars)
        {
            if (string.IsNullOrWhiteSpace(v.Key) || v.Key.IndexOf('.') <= 0) throw FlowRuntimeException.BadRequest($"变量「{v.Label}」不对");
            if (v.Kind == "choice")
            {
                if (v.Choices is not { Count: >= 2 } || v.Choices.Any(c => !double.IsFinite(c))) throw FlowRuntimeException.BadRequest($"「{v.Label}」选几个的话至少给两个值");
                if (v.Choices.Any(c => (v.HardMin is { } lo && c < lo) || (v.HardMax is { } hi && c > hi))) throw FlowRuntimeException.BadRequest($"「{v.Label}」有的值超过了设备的范围");
            }
            else if (v.Kind == "range")
            {
                if (v.Min is not { } lo || v.Max is not { } hi || !double.IsFinite(lo) || !double.IsFinite(hi) || hi <= lo)
                    throw FlowRuntimeException.BadRequest($"「{v.Label}」的范围不对：要从小到大");
                if ((v.HardMin is { } a && lo < a - 1e-9) || (v.HardMax is { } b && hi > b + 1e-9))
                    throw FlowRuntimeException.BadRequest($"「{v.Label}」的范围超过了设备的 {v.HardMin}–{v.HardMax}");
            }
            else throw FlowRuntimeException.BadRequest($"「{v.Label}」要么连续、要么选几个");
        }
        var keys = vars.Select(v => v.Key).ToHashSet();
        var cs = (d.Constraints ?? Array.Empty<DoeConstraintDto>()).ToList();
        if (cs.Any(c => !keys.Contains(c.IfKey) || !keys.Contains(c.ThenKey) || c.IfKey == c.ThenKey || !double.IsFinite(c.Above) || !double.IsFinite(c.AtMost)))
            throw FlowRuntimeException.BadRequest("限制里的变量要是挑了的两个不同的变量");
        var o = d.Objective ?? throw FlowRuntimeException.BadRequest("写一下要它变好的是什么");
        if (string.IsNullOrWhiteSpace(o.Name)) throw FlowRuntimeException.BadRequest("目标要有名字（比如收率）");
        if (o.Direction is not ("max" or "min")) throw FlowRuntimeException.BadRequest("目标是越大越好还是越小越好");
        if (o.Source is not ("manual" or "tag")) throw FlowRuntimeException.BadRequest("目标从哪来：人工填，或者从数据里算");
        if (o.Source == "tag" && (string.IsNullOrWhiteSpace(o.Tag) || o.Aggregate is not ("last" or "max" or "min" or "avg")))
            throw FlowRuntimeException.BadRequest("从数据里算要选一个读数和怎么算（最后的值、最大、最小、平均）");
        var metrics = (d.Metrics ?? Array.Empty<DoeMetricDto>()).Where(m => !string.IsNullOrWhiteSpace(m.Name)).Select(m => m with { Name = m.Name.Trim() }).ToList();
        if (metrics.Select(m => m.Name).Distinct().Count() != metrics.Count || metrics.Any(m => m.Name == o.Name.Trim()))
            throw FlowRuntimeException.BadRequest("另外记的数名字不能重复，也不能和目标同名");
        var max = _options.CurrentValue.MaxTrials;
        if (d.MaxTrials < 1 || d.MaxTrials > max) throw FlowRuntimeException.BadRequest($"最多做几次：1–{max}");
        if (d.InitialCount < 1 || d.InitialCount > d.MaxTrials) throw FlowRuntimeException.BadRequest("先铺几组：1 到最多做几次之间");
        if (d.StopAfterNoImprove < 0 || d.StopAfterNoImprove > max) throw FlowRuntimeException.BadRequest("连着几次没变好：0 是不管");
        if (d.StopBelowGain is { } g && !(double.IsFinite(g) && g > 0)) throw FlowRuntimeException.BadRequest("提高不到多少就停：要大于 0");
        return d with
        {
            Name = name, Variables = vars, Constraints = cs, Metrics = metrics,
            Objective = o with { Name = o.Name.Trim(), Tag = o.Source == "tag" ? o.Tag : null, Aggregate = o.Source == "tag" ? o.Aggregate : null },
        };
    }

    public DoeDto Delete(string id)
    {
        DoeDto d;
        lock (_gate)
        {
            EnsureLoaded();
            d = Find(id);
            if (d.Status is "Running") throw FlowRuntimeException.Conflict("在跑的 DOE 先停下再删");
            if (d.Trials.Any(t => t.Status is "Starting" or "Running")) throw FlowRuntimeException.Conflict("有一次还在跑（队列在跑它）：等它跑完再删");
            var path = PathOf(id);
            try
            {
                if (File.Exists(path))
                {
                    var trash = Path.Combine(Folder(), ".trash");
                    Directory.CreateDirectory(trash);
                    File.Move(path, Path.Combine(trash, $"{id}.{_time.GetLocalNow():yyyyMMdd-HHmmss}.json"), overwrite: true);
                }
            }
            catch (Exception ex) when (ex is IOException or UnauthorizedAccessException)
            {
                throw FlowRuntimeException.Conflict("删不掉：" + ex.Message);
            }
            _all.Remove(id);
            _runningName = _all.Values.FirstOrDefault(x => x.Status == "Running")?.Name;
        }
        Changed?.Invoke(this, EventArgs.Empty);
        return d;
    }

    // ================= 开始 / 暂停 / 停 =================

    public DoeDto Start(string id, string by)
    {
        DoeDto d;
        lock (_gate)
        {
            EnsureLoaded();
            d = Find(id);
            if (d.Status is "Running") throw FlowRuntimeException.Conflict("已经在跑了");
            if (d.Status is "Done" or "Stopped") throw FlowRuntimeException.Conflict("这个 DOE 停了：要接着做就另开一轮");
            if (d.Status is "Paused") throw FlowRuntimeException.Conflict("暂停着：点「接着做」");
            if (RunningName() is { } other) throw FlowRuntimeException.Conflict($"DOE「{other}」在跑，同一时间只能跑一个 DOE");
            if (_queue.Get().On) throw FlowRuntimeException.Conflict("队列开着：先停下队列再开始 DOE");
            var now = _time.GetLocalNow();
            if (d.StopAt is { } sat && sat <= now) throw FlowRuntimeException.Conflict($"「到某个时间就停」的 {sat.ToLocalTime():MM-dd HH:mm} 已经过了：改一下或者去掉再开始");
            var trials = d.Trials.ToList();
            if (d.Status == "Draft")
            {
                // 先把铺点排好（表里能看到前几组）
                var no = trials.Count == 0 ? 0 : trials.Max(t => t.No);
                var prior = trials.Count(t => t.Source == "prior");
                foreach (var p in DoeModel.LatinHypercube(d.Variables, d.Constraints, Math.Max(0, d.InitialCount - prior), Seed(d)))
                    trials.Add(NewTrial(++no, "init", p, null, null));
            }
            d = d with { Status = "Running", StartedAt = d.StartedAt ?? now, Held = null, Trials = trials, PauseAfterCurrent = false };
            AuditSys(d, "DOE 开始", by);
            Commit(d);
        }
        _alarms.ReturnSystem(AlarmKey);
        Changed?.Invoke(this, EventArgs.Empty);
        _ = Task.Run(() => TickAsync(CancellationToken.None));
        return d;
    }

    /// <summary>
    /// 队列轮到「从 DOE 加的一次」：跑这个 DOE 的下一次（排着的那组，没有就按现在已有的结果让模型给一组）。
    /// DOE 自己不跑（要在草稿或暂停着；草稿的先把铺点排好），跑的这段时间 DOE 写「交给队列」。
    /// 做满了、到点了、连着几次没变好这些「该停了」照样算：不跑，告诉队列为什么。
    /// </summary>
    /// <summary>
    /// 有人把这个 DOE 排进了队列：当成「接着做」——过了的「到某个时间就停」清掉、「连着几次没变好」从现在重新数、「这次做完就暂停」去掉，
    /// 写明交给队列。在自己跑的、已经结束的不动（轮到时队列会说为什么）。
    /// </summary>
    private void QueuedBy(string id, string by)
    {
        lock (_gate)
        {
            EnsureLoaded();
            if (!_all.TryGetValue(id, out var d) || d.Status is not ("Draft" or "Paused")) return;
            var now = _time.GetLocalNow();
            d = d with
            {
                StopAt = d.StopAt is { } at && now >= at ? null : d.StopAt,
                NoImproveSince = d.Trials.Select(t => t.No).DefaultIfEmpty(0).Max(),
                PauseAfterCurrent = false,
                Held = d.Status == "Paused" ? $"交给队列跑（{by} 排的）；要自己接着做点「接着做」" : d.Held,
                Changes = d.Status == "Paused" ? d.Changes.Append(new DoeChangeDto(now, by, "交给队列跑", "排进了队列", NextNo(d))).ToList() : d.Changes,
            };
            Commit(d);
        }
        _alarms.ReturnSystem(AlarmKey);
        Changed?.Invoke(this, EventArgs.Empty);
    }

    public async Task<(string RunId, int No)> RunNextForQueueAsync(string id, string by, CancellationToken ct)
    {
        // 上一次刚跑完、DOE 还没记下来（运行结束的通知和队列几乎同时到）：先记下来，最多等 5 s
        for (var k = 0; k < 50; k++)
        {
            bool pending;
            lock (_gate)
            {
                EnsureLoaded();
                pending = _all.TryGetValue(id, out var cur) && cur.Trials.Any(t => t.Status == "Running" && t.RunId != null && (_flows.GetRun(t.RunId) is not { } r || Ended(r.State)));
            }
            if (!pending) break;
            await TickAsync(ct).ConfigureAwait(false);
            await Task.Delay(100, ct).ConfigureAwait(false);
        }
        DoeDto d;
        DoeTrialDto next;
        var askRound = 0;
    again:
        DoeDto? needAsk = null;
        lock (_gate)
        {
            EnsureLoaded();
            d = _all.TryGetValue(id, out var found) ? found : throw FlowRuntimeException.Conflict("这个 DOE 被删了");
            if (d.Status is "Running") throw FlowRuntimeException.Conflict($"DOE「{d.Name}」在自己跑：要交给队列就先在 DOE 页暂停它");
            if (d.Status is "Done" or "Stopped") throw FlowRuntimeException.Conflict($"DOE「{d.Name}」已经结束了");
            if (d.Trials.Any(t => t.Status is "Starting" or "Running")) throw FlowRuntimeException.Conflict($"DOE「{d.Name}」有一次还在跑");
            var now = _time.GetLocalNow();
            if (d.Status == "Draft")
            {
                var trials = d.Trials.ToList();
                var no = trials.Count == 0 ? 0 : trials.Max(t => t.No);
                var prior = trials.Count(t => t.Source == "prior");
                foreach (var p in DoeModel.LatinHypercube(d.Variables, d.Constraints, Math.Max(0, d.InitialCount - prior), Seed(d)))
                    trials.Add(NewTrial(++no, "init", p, null, null));
                d = d with { Status = "Paused", StartedAt = d.StartedAt ?? now, Trials = trials, Held = "交给队列跑" };
                AuditSys(d, "DOE 开始（交给队列）", by);
                Commit(d);
            }
            if (StopReason(d) is { } h)
            {
                if (h.Done)
                {
                    d = d with { Status = "Done", Held = h.Text, EndedAt = now, Trials = d.Trials.Select(t => t.Status == "Planned" ? t with { Status = "Skipped", Problem = h.Text } : t).ToList() };
                    Commit(d);
                    AuditSys(d, "DOE 做完了", h.Text);
                }
                else Commit(d with { Held = h.Text });
                throw FlowRuntimeException.Conflict($"DOE「{d.Name}」{h.Text}");
            }
            var planned = d.Trials.FirstOrDefault(t => t.Status == "Planned");
            if (planned == null && !TryPrefetched(d, out _, out _)) needAsk = d;
            else if (planned == null)
            {
                TryPrefetched(d, out var got, out var engineError);
                if (engineError != null)
                {
                    Commit(d with { Held = $"下一组建议没要到：{engineError}" });
                    throw FlowRuntimeException.Conflict($"DOE「{d.Name}」下一组建议没要到：{engineError}");
                }
                var sug = got ?? throw FlowRuntimeException.Conflict($"DOE「{d.Name}」挑不出新的一组了：能试的组合都试过了，或者限制太紧");
                // 「提高不到」和 DOE 自己跑时一样算（排进队列以后至少再跑完一次才看）
                var sinceQueued = d.NoImproveSince == 0 || d.Trials.Any(t => t.No > d.NoImproveSince && t.Status is "Done" or "AwaitResult" or "Failed");
                if (d.StopBelowGain is { } g && sug.Gain is { } gain && gain < g && sinceQueued)
                {
                    var text = $"模型预计再做也提高不到 {DoeModel.Fmt(g, 2)}（下一组预计多 {DoeModel.Fmt(gain, 2)}），停下来问人";
                    Commit(d with { Held = text });
                    throw FlowRuntimeException.Conflict($"DOE「{d.Name}」{text}");
                }
                planned = NewTrial(sug.Suggestion.No, sug.Suggestion.Source, sug.Suggestion.Params, sug.Suggestion.PredMean, sug.Suggestion.PredStd);
                d = d with { Trials = d.Trials.Append(planned).ToList() };
            }
            if (needAsk == null)
            {
                next = planned! with { Status = "Starting", StartedAt = now };
                d = Replace(d with { Held = $"交给队列跑（{by} 排的）" }, next);
                Commit(d);
            }
            else next = null!;
        }
        if (needAsk != null)
        {
            // 要问模型：在锁外面问好再回来（最多三回，DOE 一直在变就算了）
            if (askRound >= 2) throw FlowRuntimeException.Conflict($"DOE「{d.Name}」一直在变，这一次先不跑");
            await PrefetchAsync(needAsk, ct).ConfigureAwait(false);
            askRound++;
            goto again;
        }
        Changed?.Invoke(this, EventArgs.Empty);
        // 开始了就用开始时拿到的运行编号（跑得很快的，回来时可能已经跑完、记成等结果了）
        var (runId, error) = await StartTrialAsync(d, next, ct, byQueue: true).ConfigureAwait(false);
        if (runId != null) return (runId, next.No);
        throw FlowRuntimeException.Conflict($"DOE「{d.Name}」第 {next.No} 次没开始：{(error == "stopped" ? "DOE 停了" : error)}");
    }

    private static DoeTrialDto NewTrial(int no, string source, IReadOnlyDictionary<string, double> p, double? mean, double? std) =>
        new(no, source, new Dictionary<string, double>(p), "Planned", null, null, null, null, new Dictionary<string, double?>(), null, true, mean, std, null, null);

    public DoeDto PauseAfterCurrent(string id, bool on)
    {
        DoeDto d;
        lock (_gate)
        {
            EnsureLoaded();
            d = Find(id);
            if (d.Status != "Running") throw FlowRuntimeException.Conflict("没在跑");
            d = d with { PauseAfterCurrent = on };
            if (on && d.Trials.All(t => t.Status is not ("Starting" or "Running")))
                d = d with { Status = "Paused", PauseAfterCurrent = false, Held = "按「这次做完就暂停」停下" };
            Commit(d);
        }
        Changed?.Invoke(this, EventArgs.Empty);
        return d;
    }

    /// <summary>停止 DOE：不再跑下一次（正在跑的那次照跑，跑完照样能填结果）。</summary>
    public DoeDto Stop(string id, string by, string reason)
    {
        DoeDto d;
        lock (_gate)
        {
            EnsureLoaded();
            d = Find(id);
            if (d.Status is "Draft" or "Done" or "Stopped") throw FlowRuntimeException.Conflict("没在跑");
            var trials = d.Trials.Select(t => t.Status == "Planned" ? t with { Status = "Skipped", Problem = "DOE 停了" } : t).ToList();
            d = d with { Status = "Stopped", EndedAt = _time.GetLocalNow(), Held = $"{by}停止了：{reason}", Trials = trials, PauseAfterCurrent = false,
                Changes = d.Changes.Append(new DoeChangeDto(_time.GetLocalNow(), by, "停止 DOE", reason, NextNo(d))).ToList() };
            Commit(d);
        }
        Changed?.Invoke(this, EventArgs.Empty);
        return d;
    }

    private static int NextNo(DoeDto d) => d.Trials.Count == 0 ? 1 : d.Trials.Where(t => t.Status is not ("Planned" or "Skipped")).Select(t => t.No).DefaultIfEmpty(0).Max() + 1;

    // ================= 填结果 / 加一组 / 跳过 =================

    public DoeDto Fill(string id, int no, FillDoeTrialRequest r, string by) => FillMany(id, new[] { (no, r) }, by);

    /// <summary>一次填好几次，带上读文件那时每一次的样子（被别人改过的不填）。</summary>
    public DoeDto FillMany(string id, IReadOnlyList<(int No, FillDoeTrialRequest R, string? WasStatus, double? WasResult)> items, string by)
    {
        lock (_gate)
        {
            EnsureLoaded();
            var d = Find(id);
            foreach (var (no, _, was, wasResult) in items)
            {
                if (was == null) continue;
                var t = d.Trials.FirstOrDefault(x => x.No == no);
                if (t != null && (t.Status != was || !Nullable.Equals(t.Result, wasResult)))
                    throw FlowRuntimeException.Conflict($"第 {no} 次刚被改过（现在是 {(t.Status == "Done" ? $"已填 {t.Result?.ToString("0.###", CultureInfo.InvariantCulture) ?? "—"}" : "等填")}）：重新拖一次文件看看");
            }
            return FillMany(id, items.Select(i => (i.No, i.R)).ToList(), by);
        }
    }

    /// <summary>
    /// 一次填好几次（一个文件里好几个样品）：一把锁里全查一遍、全改完再存；有一次不对就一次都不改。
    /// 提交的那几次，结果也记到各自那一次运行的记录上。
    /// </summary>
    public DoeDto FillMany(string id, IReadOnlyList<(int No, FillDoeTrialRequest R)> items, string by)
    {
        if (items.Count == 0) throw FlowRuntimeException.BadRequest("没有要填的");
        if (items.Select(i => i.No).Distinct().Count() != items.Count) throw FlowRuntimeException.BadRequest("同一次填了两遍");
        DoeDto d;
        var toHistory = new List<(string RunId, List<ExperimentResultInput> Rows)>();
        lock (_gate)
        {
            EnsureLoaded();
            d = Find(id);
            var anySubmit = false;
            foreach (var (no, r) in items)
            {
                var t = d.Trials.FirstOrDefault(x => x.No == no) ?? throw FlowRuntimeException.NotFound($"没有第 {no} 次");
                if (t.Status is not ("AwaitResult" or "Done")) throw FlowRuntimeException.Conflict($"第 {no} 次还没跑完，不能填");
                if (r.Result is { } v && !double.IsFinite(v)) throw FlowRuntimeException.BadRequest($"第 {no} 次的结果要是数字");
                if (r.Submit && r.Result == null) throw FlowRuntimeException.BadRequest($"第 {no} 次：填一下{d.Objective.Name}");
                if (t.Status == "Done" && r.Result == null) throw FlowRuntimeException.BadRequest($"第 {no} 次已经提交过，{d.Objective.Name}不能空着");
                var metrics = new Dictionary<string, double?>();
                foreach (var m in d.Metrics)
                {
                    var x = r.Metrics?.GetValueOrDefault(m.Name);
                    if (x is { } y && !double.IsFinite(y)) throw FlowRuntimeException.BadRequest($"第 {no} 次的「{m.Name}」要是数字");
                    metrics[m.Name] = x;
                }
                var note = string.IsNullOrWhiteSpace(r.Note) ? null : r.Note.Trim();
                if (note?.Length > 500) throw FlowRuntimeException.BadRequest("备注太长了（最多 500 字）");
                var nt = t with
                {
                    Result = r.Result, Metrics = metrics, Note = note, Counted = r.Counted, FilledBy = by,
                    Status = r.Submit ? "Done" : t.Status == "Done" ? "Done" : "AwaitResult",
                };
                d = Replace(d, nt);
                anySubmit |= r.Submit;
                // 提交了：结果也记到这一次运行的记录上（历史实验里看得到）；只换 DOE 这几项，人在历史实验里另外填的留着
                if (r.Submit && nt.RunId is { } runId)
                {
                    var src = $"DOE「{d.Name}」第 {no} 次";
                    // 只带有数的（空着的不能把人在历史实验里填的删掉）；名字太长的历史实验里放不下，不带
                    var rows = new List<ExperimentResultInput> { new(d.Objective.Name, nt.Result, d.Objective.Unit, src) };
                    rows.AddRange(d.Metrics.Where(m => metrics.GetValueOrDefault(m.Name) != null).Select(m => new ExperimentResultInput(m.Name, metrics[m.Name], m.Unit, src)));
                    rows = rows.Where(x => x.Value != null && x.Name.Trim().Length is > 0 and <= 40).GroupBy(x => x.Name.Trim(), StringComparer.OrdinalIgnoreCase).Select(g => g.First()).ToList();
                    if (rows.Count > 0) toHistory.Add((runId, rows));
                }
            }
            // 填完了：之前排着的模型建议按新结果重算
            if (anySubmit) d = d with { Trials = d.Trials.Where(x => !(x.Status == "Planned" && x.Source == "model")).ToList() };
            Commit(d);
        }
        if (toHistory.Count > 0)
        {
            var at = _time.GetLocalNow();
            _ = Task.Run(async () =>
            {
                // 一个一个写（两次很快的提交按先后落库）；库连不上、碰上锁再试两次
                await _historyGate.WaitAsync().ConfigureAwait(false);
                try
                {
                    foreach (var th in toHistory)
                        for (var i = 0; ; i++)
                            try
                            {
                                // 报告已经签了名：结果不再改（DOE 里照样记着）
                                if ((await _history.Store.SignaturesOfAsync(th.RunId, CancellationToken.None).ConfigureAwait(false)).Count > 0)
                                {
                                    _logger.LogWarning("运行记录 {RunId} 的报告已经签了名，DOE 的结果没记到上面（DOE 里记着）", th.RunId);
                                    break;
                                }
                                await _history.Store.SetResultsAsync(th.RunId, th.Rows, by, at, replaceAll: false, CancellationToken.None).ConfigureAwait(false);
                                break;
                            }
                            catch (HistoryStore.SignedException)
                            {
                                _logger.LogWarning("运行记录 {RunId} 的报告已经签了名，DOE 的结果没记到上面（DOE 里记着）", th.RunId);
                                break;
                            }
                            catch (Exception ex) when (i < 2) { _logger.LogInformation(ex, "DOE 的结果记到运行记录 {RunId} 上没成，等一会儿再试", th.RunId); await Task.Delay(TimeSpan.FromSeconds(i == 0 ? 3 : 20)).ConfigureAwait(false); }
                            catch (Exception ex) { _logger.LogWarning(ex, "DOE 的结果没记到运行记录 {RunId} 上（DOE 里已经存了，可以在历史实验里手填）", th.RunId); break; }
                }
                finally { _historyGate.Release(); }
            });
        }
        Changed?.Invoke(this, EventArgs.Empty);
        _ = Task.Run(() => TickAsync(CancellationToken.None));
        return d;
    }

    private static DoeDto Replace(DoeDto d, DoeTrialDto t) => d with { Trials = d.Trials.Select(x => x.No == t.No ? t : x).ToList() };

    /// <summary>自己加一组：排在排着的最前面。</summary>
    public DoeDto AddTrial(string id, IReadOnlyDictionary<string, double> p, string by)
    {
        DoeDto d;
        lock (_gate)
        {
            EnsureLoaded();
            d = Find(id);
            if (d.Status is "Done" or "Stopped") throw FlowRuntimeException.Conflict("这个 DOE 停了");
            var vals = new Dictionary<string, double>();
            foreach (var v in d.Variables)
            {
                if (!p.TryGetValue(v.Key, out var x) || !double.IsFinite(x)) throw FlowRuntimeException.BadRequest($"填一下「{v.Label}」");
                if (!DoeModel.InRange(v, x)) throw FlowRuntimeException.BadRequest($"「{v.Label}」不在范围里");
                vals[v.Key] = x;
            }
            if (!DoeModel.Allowed(d.Constraints, vals)) throw FlowRuntimeException.BadRequest("这一组违反了限制");
            var no = d.Trials.Count == 0 ? 1 : d.Trials.Max(t => t.No) + 1;
            var pred = DoeModel.Predict(d, vals);
            var trials = d.Trials.ToList();
            var at = trials.FindIndex(t => t.Status == "Planned");
            var nt = NewTrial(no, "manual", vals, pred?.Mean, pred?.Std);
            if (at < 0) trials.Add(nt); else trials.Insert(at, nt);
            d = Renumber(d with { Trials = trials });
            var addedNo = d.Trials[at < 0 ? d.Trials.Count - 1 : at].No;
            d = d with { Changes = d.Changes.Append(new DoeChangeDto(_time.GetLocalNow(), by, "自己加了一组", string.Join(" · ", d.Variables.Select(v => DoeModel.Fmt(vals[v.Key], v.Decimals))), addedNo)).ToList() };
            Commit(d);
        }
        Changed?.Invoke(this, EventArgs.Empty);
        return d;
    }

    // 排着的按位置重新编号（插进去的那组排在前面）
    private static DoeDto Renumber(DoeDto d)
    {
        var fixedNos = d.Trials.Where(t => t.Status != "Planned").Select(t => t.No).DefaultIfEmpty(0).Max();
        var n = fixedNos;
        return d with { Trials = d.Trials.Select(t => t.Status == "Planned" ? t with { No = ++n } : t).OrderBy(t => t.No).ToList() };
    }

    /// <summary>跳过下一组（排着的第一组；没有排着的就跳过模型现在的建议，换一组）。</summary>
    public async Task<DoeDto> SkipNextAsync(string id, string by, CancellationToken ct)
    {
        DoeDto d;
        for (var attempt = 0; ; attempt++)
        {
            DoeDto? ask = null;
            lock (_gate)
            {
                EnsureLoaded();
                d = Find(id);
                if (d.Status is "Done" or "Stopped") throw FlowRuntimeException.Conflict("这个 DOE 停了");
                var planned = d.Trials.FirstOrDefault(t => t.Status == "Planned");
                if (planned == null)
                {
                    if (!TryPrefetched(d, out var s, out var error)) ask = d;
                    else
                    {
                        if (error != null) throw new FlowRuntimeException(503, $"下一组建议没要到：{error}");
                        if (s is not { } got) throw FlowRuntimeException.Conflict("现在没有建议");
                        planned = NewTrial(got.Suggestion.No, got.Suggestion.Source, got.Suggestion.Params, got.Suggestion.PredMean, got.Suggestion.PredStd);
                        d = d with { Trials = d.Trials.Append(planned).ToList() };
                    }
                }
                if (ask == null)
                {
                    d = Replace(d, planned! with { Status = "Skipped", Problem = $"{by}跳过了" });
                    Commit(d);
                    break;
                }
            }
            if (attempt >= 2) throw FlowRuntimeException.Conflict("DOE 一直在变，等一下再跳过");
            await PrefetchAsync(ask, ct).ConfigureAwait(false);
        }
        Changed?.Invoke(this, EventArgs.Empty);
        return d;
    }

    // ================= 跑着的时候改 =================

    /// <summary>改完以后下一组会变成什么（不存）。</summary>
    public async Task<DoePreviewDto> PreviewAsync(string id, EditDoeRequest r, CancellationToken ct)
    {
        DoeDto d;
        lock (_gate) { EnsureLoaded(); d = Find(id); }
        DoeSuggestionDto? before;
        try { before = await NextAsync(id, ct).ConfigureAwait(false); }
        catch (FlowRuntimeException) { before = null; }
        var after = Apply(d, r, "预览", out var note);
        var planned = after.Trials.FirstOrDefault(t => t.Status == "Planned");
        DoeSuggestionDto? s = null;
        if (planned != null) s = new DoeSuggestionDto(planned.No, planned.Source, planned.Params, planned.PredMean, planned.PredStd, "排好的");
        else
        {
            try { s = (await Engine.SuggestAsync(after, Seed(after), ct).ConfigureAwait(false))?.Suggestion; }
            catch (DoeEngineException ex) { note = (note == null ? "" : note + "；") + $"算不出改了以后的下一组：{ex.Message}"; }
        }
        return new DoePreviewDto(before, s, note);
    }

    public DoeDto Edit(string id, EditDoeRequest r, string by)
    {
        var reason = r.Reason?.Trim() ?? "";
        if (reason.Length == 0) throw FlowRuntimeException.BadRequest("写一下为什么改");
        if (reason.Length > 500) throw FlowRuntimeException.BadRequest("原因太长了（最多 500 字）");
        DoeDto d;
        lock (_gate)
        {
            EnsureLoaded();
            d = Find(id);
            if (d.Status is "Draft") throw FlowRuntimeException.Conflict("草稿直接改、存草稿就行");
            if (d.Status is "Done" or "Stopped") throw FlowRuntimeException.Conflict("这个 DOE 停了：要接着做就另开一轮");
            d = Apply(d, r, reason, out _, by);
            Commit(d);
        }
        Changed?.Invoke(this, EventArgs.Empty);
        return d;
    }

    private DoeDto Apply(DoeDto d, EditDoeRequest r, string reason, out string? note, string by = "")
    {
        note = null;
        var what = new List<string>();
        var next = d;
        if (r.Variables != null)
        {
            if (r.Variables.Select(v => v.Key).ToHashSet().SetEquals(d.Variables.Select(v => v.Key)) == false)
                throw FlowRuntimeException.Conflict("加、去掉变量会让前后几次不好比：另开一轮（把设置和结果带过去）");
            foreach (var v in r.Variables)
            {
                var old = d.Variables.First(x => x.Key == v.Key);
                if (old.Min != v.Min || old.Max != v.Max || !old.Choices.SequenceEqual(v.Choices) || old.Kind != v.Kind)
                    what.Add($"{v.Label} {Range(old)} → {Range(v)}");
            }
            next = next with { Variables = d.Variables.Select(o => r.Variables.First(v => v.Key == o.Key) with { Current = o.Current, Step = o.Step, HardMin = o.HardMin, HardMax = o.HardMax }).ToList() };
        }
        if (r.Constraints != null) { next = next with { Constraints = r.Constraints }; what.Add("限制"); }
        if (r.Objective != null)
        {
            if (r.Objective.Direction != d.Objective.Direction) what.Add(r.Objective.Direction == "max" ? "目标改成越大越好" : "目标改成越小越好");
            if (r.Objective.Name != d.Objective.Name || r.Objective.Unit != d.Objective.Unit) what.Add($"目标改成「{r.Objective.Name}」");
            if (r.Objective.Source != d.Objective.Source || r.Objective.Tag != d.Objective.Tag || r.Objective.Aggregate != d.Objective.Aggregate)
                what.Add(r.Objective.Source == "tag" ? $"目标改成从「{r.Objective.Tag}」算" : "目标改成人工填");
            next = next with { Objective = r.Objective };
        }
        if (r.Metrics != null)
        {
            next = next with { Metrics = r.Metrics };
            what.Add("另外记的数和限制：" + (r.Metrics.Count == 0 ? "没有" : string.Join("、", r.Metrics.Select(m => m.AtLeast is { } a ? $"{m.Name} ≥ {a}" : m.Name))));
            var bad = d.Trials.Count(t => t.Status == "Done" && !DoeModel.Feasible(next, t));
            if (bad > 0) note = $"已经做完的里有 {bad} 次达不到新的限制，模型会避开那一片";
        }
        if (r.MaxTrials is { } mt) { next = next with { MaxTrials = mt }; what.Add($"最多做 {d.MaxTrials} → {mt} 次"); }
        if (r.Parallel != null || r.Lanes != null || r.Objective != null)
        {
            var (par, lanes) = CheckLanes(next, r.Parallel ?? d.Parallel, r.Lanes ?? d.Lanes);
            next = next with { Parallel = par, Lanes = lanes };
            if (par != d.Parallel) what.Add($"同时跑 {d.Parallel} → {par} 组");
            if (!(lanes ?? Array.Empty<string>()).SequenceEqual(d.Lanes ?? Array.Empty<string>())) what.Add($"能跑的项目改成 {1 + (lanes?.Count ?? 0)} 个");
        }
        if (r.StopAfterNoImprove is { } sn) { next = next with { StopAfterNoImprove = sn }; what.Add(sn == 0 ? "不管连着几次没变好" : $"连着 {sn} 次没变好就停下来问人"); }
        if (r.StopBelowGain is { } sg) { next = next with { StopBelowGain = sg }; what.Add($"预计提高不到 {sg} 就停"); }
        if (r.ClearStopBelowGain) next = next with { StopBelowGain = null };
        if (r.StopAt is { } sa)
        {
            if (sa <= _time.GetLocalNow()) throw FlowRuntimeException.BadRequest("「到某个时间就停」要选以后的时间");
            next = next with { StopAt = sa };
            what.Add($"到 {sa.ToLocalTime():MM-dd HH:mm} 就停");
        }
        else if (r.ClearStopAt && d.StopAt != null) { next = next with { StopAt = null }; what.Add("不按时间停了"); }
        next = Validate(next) with { Id = d.Id, Status = d.Status };
        if (next.MaxTrials < Made(d) + d.Trials.Count(t => t.Status is "Running" or "Starting"))
            throw FlowRuntimeException.BadRequest("最多做几次不能少于已经做了的");
        // 范围外已经做过的：要不要还算进模型
        var trials = next.Trials.Select(t =>
        {
            var outside = next.Variables.Any(v => t.Params.TryGetValue(v.Key, out var x) && !DoeModel.InRange(v, x));
            if (t.Status == "Planned") return outside || !DoeModel.Allowed(next.Constraints, t.Params) ? null : t;   // 排着的、不在新范围里的不跑了
            if (outside && !r.KeepOutOfRange && t.Counted) return t with { Counted = false, Problem = "改范围时不算进模型了" };
            return t;
        }).Where(t => t != null).Select(t => t!).ToList();
        // 排着的模型建议按新设置重算
        trials = trials.Where(t => !(t.Status == "Planned" && t.Source == "model")).ToList();
        next = Renumber(next with { Trials = trials });
        var outCount = d.Trials.Count(t => t.Status is "Done" && next.Variables.Any(v => t.Params.TryGetValue(v.Key, out var x) && !DoeModel.InRange(v, x)));
        if (outCount > 0 && r.Variables != null) note = (note == null ? "" : note + "；") + $"范围外已经做过 {outCount} 次，" + (r.KeepOutOfRange ? "还留在模型里" : "不算进模型");
        if (what.Count == 0) what.Add("没改什么");
        return next with { Changes = next.Changes.Append(new DoeChangeDto(_time.GetLocalNow(), by, string.Join("；", what), reason, NextNo(next))).ToList() };
    }

    private static string Range(DoeVariableDto v) => v.Kind == "choice" ? string.Join(" / ", v.Choices.Select(c => DoeModel.Fmt(c, v.Decimals))) : $"{DoeModel.Fmt(v.Min ?? 0, v.Decimals)}–{DoeModel.Fmt(v.Max ?? 0, v.Decimals)}";

    /// <summary>另开一轮：新的草稿，带上这一轮的设置；已经做完的几次带过去（新加的变量按流程里的值算，去掉的变量固定在这次的值）。这一轮停下。</summary>
    public DoeDto NextRound(string id, NextRoundRequest r, string by)
    {
        DoeDto d;
        DoeDto round;
        lock (_gate)
        {
            EnsureLoaded();
            d = Find(id);
            if (d.Trials.Any(t => t.Status is "Starting" or "Running")) throw FlowRuntimeException.Conflict("这一次还在跑：等它跑完（或者先停止 DOE）");
            var vars = Authoritative(d with { Variables = r.Variables ?? d.Variables }).Variables.ToList();
            // 固定的变量：要是这个项目里真有的数、在设备上下限里
            var fixedIn = r.Fixed ?? d.Fixed ?? new Dictionary<string, double>();
            var all = Candidates(d.ProjectId).Candidates.ToDictionary(c => c.Key);
            var fixedVals = new Dictionary<string, double>();
            foreach (var (k, x) in fixedIn)
            {
                if (vars.Any(v => v.Key == k)) continue;
                if (!all.TryGetValue(k, out var c)) throw FlowRuntimeException.BadRequest($"「{k}」不是这个流程里能改的数");
                if (!double.IsFinite(x) || (c.HardMin is { } lo && x < lo) || (c.HardMax is { } hi && x > hi)) throw FlowRuntimeException.BadRequest($"「{c.Label}」固定的值超过了设备的范围");
                fixedVals[k] = x;
            }
            var prior = 0;
            var trials = new List<DoeTrialDto>();
            foreach (var t in DoeModel.Counted(d))
            {
                var p = new Dictionary<string, double>();
                foreach (var v in vars) p[v.Key] = t.Params.TryGetValue(v.Key, out var x) ? x : d.Fixed?.GetValueOrDefault(v.Key, v.Current) ?? v.Current;
                // 缩小范围：只带落在新范围里、固定的变量也对得上的几次
                if (r.Narrow && !vars.All(v => DoeModel.InRange(v, p[v.Key]))) continue;
                // 固定的变量：这一次当时用的值（参数里的，或者上一轮固定的）要和新固定的值对得上（按小数位）；对不上的不带（不然前后几次不好比）
                if (fixedVals.Any(f =>
                {
                    var used = t.Params.TryGetValue(f.Key, out var x) ? x : d.Fixed != null && d.Fixed.TryGetValue(f.Key, out var y) ? y : all.GetValueOrDefault(f.Key)?.Current ?? f.Value;
                    return Math.Abs(used - f.Value) > Math.Pow(10, -Math.Clamp(all.GetValueOrDefault(f.Key)?.Decimals ?? 4, 0, 6)) / 2 + 1e-12;
                })) continue;
                trials.Add(t with { No = ++prior, Source = "prior", Params = p, RunId = t.RunId, Problem = $"上一轮第 {t.No} 次" });
            }
            var name = string.IsNullOrWhiteSpace(r.Name) ? d.Name + " · 下一轮" : r.Name.Trim();
            round = Validate(d with
            {
                Name = name, Variables = vars, Constraints = d.Constraints.Where(c => vars.Any(v => v.Key == c.IfKey) && vars.Any(v => v.Key == c.ThenKey)).ToList(),
                MaxTrials = r.MaxTrials ?? d.MaxTrials, InitialCount = Math.Max(1, Math.Min(r.InitialCount ?? d.InitialCount, r.MaxTrials ?? d.MaxTrials)),
            });
            var (rPar, rLanes) = CheckLanes(round, round.Parallel, round.Lanes);
            round = round with
            {
                Parallel = rPar, Lanes = rLanes,
                Id = NewId(), Status = "Draft", CreatedBy = by, CreatedAt = _time.GetLocalNow(), StartedAt = null, EndedAt = null, Trials = trials,
                Changes = Array.Empty<DoeChangeDto>(), PauseAfterCurrent = false, ParentId = d.Id, Held = null, WrittenBack = null,
                // 「到某个时间就停」：还没到的照上一轮，过了的不带
                StopAt = d.StopAt is { } sat && sat > _time.GetLocalNow() ? sat : null,
                // 最多做几次只数这一轮新做的；「连着几次没变好」从这一轮开始数
                NoImproveSince = prior, Fixed = fixedVals.Count > 0 ? fixedVals : null,
            };
            Commit(round);
            if (d.Status is "Running" or "Paused")
            {
                var planned = d.Trials.Select(t => t.Status == "Planned" ? t with { Status = "Skipped", Problem = "另开了一轮" } : t).ToList();
                d = d with { Status = "Stopped", EndedAt = _time.GetLocalNow(), Held = $"另开了一轮「{round.Name}」", Trials = planned,
                    Changes = d.Changes.Append(new DoeChangeDto(_time.GetLocalNow(), by, $"另开一轮「{round.Name}」", r.Narrow ? "缩小范围" : "加或去掉变量", NextNo(d))).ToList() };
                Commit(d);
            }
        }
        Changed?.Invoke(this, EventArgs.Empty);
        return round;
    }

    // ================= 总结、再跑几次确认、写回流程 =================

    public DoeSummaryReportDto Summary(string id)
    {
        DoeDto d;
        lock (_gate) { EnsureLoaded(); d = Find(id); }
        var best = DoeModel.Best(d);
        var original = d.Variables.ToDictionary(v => v.Key, v => v.Current);
        var origTrial = d.Trials.Where(t => t.Status == "Done" && t.Counted && t.Result != null && DoeModel.Same(d.Variables, t.Params, original)).OrderBy(t => t.No).FirstOrDefault();
        var mb = DoeModel.ModelBest(d, Seed(d));
        var at = best?.Params ?? (IReadOnlyDictionary<string, double>?)mb?.Params ?? original;
        var curves = DoeModel.Curves(d, at);
        var loo = DoeModel.LeaveOneOut(d);
        var sign = d.Objective.Direction == "min" ? -1 : 1;
        var counted = DoeModel.Counted(d).Where(t => DoeModel.Feasible(d, t)).OrderBy(t => t.No).ToList();
        var notImproved = 0;
        if (counted.Count > 0)
        {
            var bestSoFar = double.NegativeInfinity;
            var since = 0;
            foreach (var t in counted)
            {
                if (sign * t.Result!.Value > bestSoFar) { bestSoFar = sign * t.Result.Value; since = 0; }
                else since++;
            }
            notImproved = since;
        }
        var repeats = best == null ? new List<DoeTrialDto>() : Repeats(d, best);
        return new DoeSummaryReportDto(best, original, origTrial, DoeModel.Predict(d, original, pending: false)?.Mean, mb?.Params, mb?.Mean, mb?.Std,
            DoeModel.Influence(curves), curves, loo, loo.Count > 0 ? loo.Average(p => Math.Abs(p.Actual - p.Predicted)) : null,
            loo.Count > 0 ? loo.MaxBy(p => Math.Abs(p.Actual - p.Predicted)) : null, notImproved, repeats);
    }

    /// <summary>在某一组参数再跑几次确认能复现：排在最前面，次数不够就加；做完了 / 停了的接着跑这几次（记进修改记录）。</summary>
    public DoeDto Confirm(string id, IReadOnlyDictionary<string, double> p, int count, string by)
    {
        if (count is < 1 or > 5) throw FlowRuntimeException.BadRequest("再跑 1–5 次");
        DoeDto d;
        lock (_gate)
        {
            EnsureLoaded();
            d = Find(id);
            if (d.Status == "Draft") throw FlowRuntimeException.Conflict("还没开始");
            var vals = new Dictionary<string, double>();
            foreach (var v in d.Variables)
            {
                if (!p.TryGetValue(v.Key, out var x) || !double.IsFinite(x) || !DoeModel.InRange(v, x)) throw FlowRuntimeException.BadRequest($"「{v.Label}」不在范围里");
                vals[v.Key] = x;
            }
            if (!DoeModel.Allowed(d.Constraints, vals)) throw FlowRuntimeException.BadRequest("这一组违反了限制");
            if (d.Status != "Running")
            {
                if (RunningName() is { } other) throw FlowRuntimeException.Conflict($"DOE「{other}」在跑，同一时间只能跑一个 DOE");
                if (_queue.Get().On) throw FlowRuntimeException.Conflict("队列开着：先停下队列");
            }
            var pred = DoeModel.Predict(d, vals);
            var trials = d.Trials.ToList();
            var at = trials.FindIndex(t => t.Status == "Planned");
            var add = Enumerable.Range(0, count).Select(_ => NewTrial(0, "confirm", vals, pred?.Mean, pred?.Std)).ToList();
            var insertAt = at < 0 ? trials.Count : at;
            trials.InsertRange(insertAt, add);
            var wasEnded = d.Status is "Done" or "Stopped";
            d = Renumber(d with { Trials = trials });
            var firstNo = d.Trials[insertAt].No;
            var planned = d.Trials.Count(t => t.Status is "Planned" or "Starting" or "Running");
            d = d with
            {
                // 做完 / 停了的：只跑这几次就结束（排着的模型建议不跑、做满就停），不会接着往下优化
                MaxTrials = wasEnded ? Made(d) + count : Math.Max(d.MaxTrials, Made(d) + planned),
                Trials = wasEnded ? d.Trials.Select(t => t.Status == "Planned" && t.Source != "confirm" ? t with { Status = "Skipped", Problem = "只跑确认的几次" } : t).ToList() : d.Trials,
                Status = d.Status == "Paused" ? "Paused" : "Running", Held = d.Status == "Paused" ? d.Held : null, EndedAt = wasEnded ? null : d.EndedAt,
                NoImproveSince = d.Trials.Where(t => t.Status != "Planned").Select(t => t.No).DefaultIfEmpty(0).Max(),
                // 「到某个时间就停」的时间已经过了：确认的这几次照跑（不然一开始就停下来）
                StopAt = d.StopAt is { } sat && _time.GetLocalNow() >= sat ? null : d.StopAt,
                Changes = d.Changes.Append(new DoeChangeDto(_time.GetLocalNow(), by, $"在 {string.Join(" · ", d.Variables.Select(v => DoeModel.Fmt(vals[v.Key], v.Decimals)))} 再跑 {count} 次确认能复现",
                    "写回流程之前确认", firstNo)).ToList(),
            };
            Commit(d);
        }
        _alarms.ReturnSystem(AlarmKey);
        Changed?.Invoke(this, EventArgs.Empty);
        _ = Task.Run(() => TickAsync(CancellationToken.None));
        return d;
    }

    /// <summary>写回会改哪几个数；Blocked 是现在写不了的原因（在等审核、草稿里有别的改动……）。</summary>
    public WriteBackPreviewDto WriteBackPreview(string id, string source, int? trialNo)
    {
        DoeDto d;
        lock (_gate) { EnsureLoaded(); d = Find(id); }
        var p = PickParams(d, source, trialNo);
        var latest = _reviews.Latest(d.ProjectId);
        var json = latest?.Json ?? _projects.Read(d.ProjectId) ?? throw FlowRuntimeException.NotFound($"没有项目「{d.ProjectId}」");
        var cur = Candidates(d.ProjectId, json).Candidates.ToDictionary(c => c.Key);
        var changes = new List<WriteBackChangeDto>();
        foreach (var (k, x) in p)
        {
            var c = cur.GetValueOrDefault(k);
            var v = d.Variables.FirstOrDefault(v => v.Key == k);
            changes.Add(new WriteBackChangeDto(k, c?.Label ?? v?.Label ?? k, c?.Step ?? v?.Step, c?.Unit ?? v?.Unit, c?.Current, x, v?.Decimals ?? c?.Decimals ?? 2));
        }
        string? blocked = null;
        if (_reviews.Review(d.ProjectId) is { Status: "Pending" } rv) blocked = $"v{rv.Version} 在等{rv.Reviewer ?? "人"}审核：审核完再写回";
        else if (latest != null)
        {
            // 发布过的：草稿里有别的没提交的改动就不写（没发布过的，草稿本身就是底稿）
            var pending = _reviews.DraftChanges(d.ProjectId);
            if (pending.Count > 0) blocked = $"草稿里还有 {pending.Count} 处没提交的改动：先提交或放弃，免得混在一起";
        }
        var note = latest == null ? "这个流程还没发布过：草稿里现在的内容（包括别人没提交的改动）会和这几个数一起提交" : null;
        return new WriteBackPreviewDto(latest is { } l ? $"v{l.Version}" : null, (latest?.Version ?? 0) + 1, changes, blocked, latest?.Version, note);
    }

    private static IReadOnlyDictionary<string, double> PickParams(DoeDto d, string source, int? trialNo)
    {
        IReadOnlyDictionary<string, double> p;
        if (source == "trial")
        {
            var t = d.Trials.FirstOrDefault(t => t.No == trialNo) ?? throw FlowRuntimeException.NotFound($"没有第 {trialNo} 次");
            if (t.Status != "Done" || t.Result == null) throw FlowRuntimeException.Conflict($"第 {t.No} 次还没有结果");
            p = t.Params;
        }
        else if (source == "model") p = DoeModel.ModelBest(d, Seed(d))?.Params ?? throw FlowRuntimeException.Conflict("结果还不够，模型算不出最好点");
        else throw FlowRuntimeException.BadRequest("用哪一组：实测的一次或模型最好点");
        var all = new Dictionary<string, double>(d.Fixed ?? new Dictionary<string, double>());
        foreach (var v in d.Variables) all[v.Key] = p.TryGetValue(v.Key, out var x) ? x : v.Current;
        return all;
    }

    /// <summary>
    /// 写回流程：在最新发布的版本（没发布过就是草稿）上改这几个数，存成草稿，按「我执行」提交审核（签名由接口核对）。
    /// 每处改动的为什么自动写好（来自哪个 DOE 第几次、复现了几次）。草稿里有别的没提交的改动、在等审核时不写。
    /// </summary>
    public FlowReviewDto WriteBack(string id, WriteBackRequest r, FlowReviewStore.Who by, FlowReviewStore.Who? reviewer, Func<string, FlowValidationDto> validate)
    {
        DoeDto d;
        lock (_gate) { EnsureLoaded(); d = Find(id); }
        var p = PickParams(d, r.Source, r.TrialNo);
        // 看的时候的值和现在算的要一样（模型最好点会随结果变）
        if (r.Params != null && (r.Params.Count != p.Count || p.Any(kv => !r.Params.TryGetValue(kv.Key, out var x) || Math.Abs(x - kv.Value) > 1e-9 * Math.Max(1, Math.Abs(x)))))
            throw FlowRuntimeException.Conflict("要写的值变了（又有新的结果），重新打开看一下再写回");
        var unit = d.Objective.Unit ?? "";
        string origin;
        if (r.Source == "trial")
        {
            var t = d.Trials.First(t => t.No == r.TrialNo);
            var reps = Repeats(d, t);
            origin = $"来自 DOE「{d.Name}」第 {t.No} 次（实测 {Num(t.Result!.Value)}{unit}），复现 {reps.Count} 次" + (reps.Count > 0 ? $"（{string.Join("、", reps.Select(x => Num(x.Result!.Value)))}{unit}）" : "");
        }
        else origin = $"来自 DOE「{d.Name}」的模型最好点（预计 {Num(DoeModel.ModelBest(d, Seed(d))?.Mean ?? 0)}{unit}，没真跑过）";
        if (r.AttachSummary) origin += $" · 总结：#/doe/{d.Id}";
        var cands = Candidates(d.ProjectId);
        var review = _reviews.PatchAndSubmit(d.ProjectId, r.ExpectedVersion,
            baseJson => (Apply(baseJson, p, d, Candidates(d.ProjectId, baseJson).Candidates.ToDictionary(c => c.Key)), origin),
            reviewer?.Id, by, reviewer, validate);
        lock (_gate)
        {
            if (_all.TryGetValue(id, out var cur))
                CommitOrKeep(cur with
                {
                    WrittenBack = $"v{review.Version} · {by.Name} {_time.GetLocalNow():MM-dd HH:mm} 提交审核",
                    Changes = cur.Changes.Append(new DoeChangeDto(_time.GetLocalNow(), by.Name, $"把最好的参数写回流程，提交 v{review.Version} 审核", origin, NextNo(cur))).ToList(),
                });
        }
        Changed?.Invoke(this, EventArgs.Empty);
        return review;
    }

    private static string Num(double v) => v.ToString("0.##", CultureInfo.InvariantCulture);

    /// <summary>某一次又跑过的几次：参数一样、做完了、算进模型的。</summary>
    public static List<DoeTrialDto> Repeats(DoeDto d, DoeTrialDto t) =>
        d.Trials.Where(x => x.No != t.No && x.Status == "Done" && x.Counted && x.Result != null && DoeModel.Same(d.Variables, x.Params, t.Params)).ToList();

    private static System.Text.Json.Nodes.JsonNode? Prop(System.Text.Json.Nodes.JsonObject? o, string name) =>
        o == null ? null : o.TryGetPropertyValue(name, out var v) ? v : o.FirstOrDefault(kv => string.Equals(kv.Key, name, StringComparison.OrdinalIgnoreCase)).Value;

    /// <summary>
    /// 把参数改进存档：只改和现在不一样的（按这个数的小数位比）；设备命令写进 ParameterOverrides（字符串），逻辑属性写进 LogicCommandProperties（原来是字符串的还写字符串）。
    /// 属性名大小写不敏感（旧存档有小写的）。
    /// </summary>
    private static string Apply(string json, IReadOnlyDictionary<string, double> p, DoeDto d, IReadOnlyDictionary<string, DoeVariableDto> cands)
    {
        var doc = System.Text.Json.Nodes.JsonNode.Parse(json) as System.Text.Json.Nodes.JsonObject ?? throw FlowRuntimeException.BadRequest("存档读不了");
        var nodes = new Dictionary<string, System.Text.Json.Nodes.JsonObject>();
        void Walk(System.Text.Json.Nodes.JsonNode? arr)
        {
            if (arr is not System.Text.Json.Nodes.JsonArray a) return;
            foreach (var n in a.OfType<System.Text.Json.Nodes.JsonObject>())
            {
                if (Prop(n, "NodeId") is System.Text.Json.Nodes.JsonValue idv) nodes[idv.ToString()] = n;
                Walk(Prop(n, "Children"));
            }
        }
        Walk(Prop(Prop(doc, "FlowDesign") as System.Text.Json.Nodes.JsonObject, "CommandNodes"));
        foreach (var (key, x) in p)
        {
            var c = cands.GetValueOrDefault(key);
            var dec = d.Variables.FirstOrDefault(v => v.Key == key)?.Decimals ?? c?.Decimals ?? 4;
            if (c != null && Math.Abs(c.Current - x) <= Math.Pow(10, -Math.Clamp(dec, 0, 6)) / 2 + 1e-12) continue;   // 没变：不动
            var dot = key.IndexOf('.');
            var nid = key[..dot];
            var param = key[(dot + 1)..];
            if (!nodes.TryGetValue(nid, out var node)) throw FlowRuntimeException.Conflict($"流程里没有这一步了（{nid}）：流程改过，写不回去");
            var text = DoeModel.Fmt(x, dec);
            if (Prop(node, "LogicCommandProperties") is System.Text.Json.Nodes.JsonObject lp && lp.FirstOrDefault(kv => string.Equals(kv.Key, param, StringComparison.OrdinalIgnoreCase)).Key is { } lk)
                lp[lk] = lp[lk] is System.Text.Json.Nodes.JsonValue jv && jv.TryGetValue<string>(out _) ? text : System.Text.Json.Nodes.JsonValue.Create(Math.Round(x, Math.Clamp(dec, 0, 6)));
            else
            {
                var po = Prop(node, "ParameterOverrides") as System.Text.Json.Nodes.JsonObject;
                if (po == null) node["ParameterOverrides"] = po = new System.Text.Json.Nodes.JsonObject();
                var pk = po.FirstOrDefault(kv => string.Equals(kv.Key, param, StringComparison.OrdinalIgnoreCase)).Key ?? param;
                po[pk] = text;
            }
        }
        return doc.ToJsonString(new JsonSerializerOptions { WriteIndented = true, Encoder = System.Text.Encodings.Web.JavaScriptEncoder.UnsafeRelaxedJsonEscaping });
    }

    // ================= 每秒 =================

    private string? RunningName() => _runningName;

    protected override async Task ExecuteAsync(CancellationToken stoppingToken)
    {
        _flows.RunChanged += OnRunChanged;
        try
        {
            while (!stoppingToken.IsCancellationRequested)
            {
                try
                {
                    await RefreshMinutesAsync(stoppingToken).ConfigureAwait(false);
                    await TickAsync(stoppingToken).ConfigureAwait(false);
                }
                catch (OperationCanceledException) when (stoppingToken.IsCancellationRequested)
                {
                    break;
                }
                catch (Exception ex)
                {
                    _logger.LogError(ex, "DOE 出错");
                }
                try
                {
                    await Task.Delay(TimeSpan.FromMilliseconds(Math.Max(200, _options.CurrentValue.CheckIntervalMs)), _time, stoppingToken).ConfigureAwait(false);
                }
                catch (OperationCanceledException)
                {
                    break;
                }
            }
        }
        finally
        {
            _flows.RunChanged -= OnRunChanged;
        }
    }

    private void OnRunChanged(object? sender, FlowRunDto run)
    {
        if (Ended(run.State)) _ = Task.Run(() => TickAsync(CancellationToken.None));
    }

    /// <summary>查一遍（测试里直接调）。</summary>
    internal async Task TickAsync(CancellationToken ct)
    {
        if (!await _tick.WaitAsync(0, ct).ConfigureAwait(false)) return;
        try
        {
            // 1. 在跑的那次结束了吗；从数据里算的结果在锁外读
            List<(string DoeId, DoeTrialDto Trial, FlowRunDto? Run)> ended = new();
            lock (_gate)
            {
                EnsureLoaded();
                foreach (var d in _all.Values)
                    foreach (var t in d.Trials.Where(t => t.Status == "Running" && t.RunId != null))
                    {
                        var run = _flows.GetRun(t.RunId!);
                        if (run == null || Ended(run.State)) ended.Add((d.Id, t, run));
                    }
            }
            foreach (var (doeId, t, run) in ended)
            {
                double? value = null;
                string? problem = null;
                DoeDto d;
                lock (_gate) d = _all[doeId];
                if (run?.State == FlowRunState.Completed && d.Objective.Source == "tag")
                    (value, problem) = await FromDataAsync(d.Objective, run, ct).ConfigureAwait(false);
                FinishTrial(doeId, t.No, run, value, problem);
            }

            // 2. 在跑的 DOE：接下一次（要问模型的先在锁外面问好）
            DoeDto? ask = null;
            lock (_gate)
            {
                var r = _all.Values.FirstOrDefault(x => x.Status == "Running");
                // 几组同时跑：在跑的不够几组、没有排着的，就先问好下一组（在跑的 Ax 当成还没结果，不会挑一样的）
                if (r != null && r.Trials.All(t => t.Status is not ("Starting" or "Planned"))
                    && r.Trials.Count(t => t.Status == "Running") < Slots(r) && StopReason(r) == null) ask = r;
            }
            if (ask != null) await PrefetchAsync(ask, ct).ConfigureAwait(false);
            DoeDto? doe = null;
            DoeTrialDto? next = null;
            string? alarm = null;
            lock (_gate)
            {
                doe = _all.Values.FirstOrDefault(x => x.Status == "Running");
                if (!_all.Values.Any(x => x.Status == "Running")) _busy = null;   // DOE 不跑了：不再说等设备
                _waiting = _busy;
                var runningN = doe?.Trials.Count(t => t.Status == "Running") ?? 0;
                string? lane = null;
                if (doe != null && doe.Trials.Any(t => t.Status == "Starting")) doe = null;   // 一次开始一组
                else if (doe != null && runningN > 0 && (StopReason(doe) != null || runningN >= Slots(doe)
                         || Made(doe) + runningN >= doe.MaxTrials || (lane = FreeLane(doe)) == null))
                {
                    // 还有在跑的：该停的等它们做完再停；几组都在跑 / 次数够了 / 项目都占着：等
                    _waiting ??= runningN >= Slots(doe) ? null : StopReason(doe) != null ? "在跑的几组做完再停" : Made(doe) + runningN >= doe.MaxTrials ? null : "另外几个项目的设备被占着";
                    doe = null;
                }
                else if (doe != null && runningN == 0 && StopReason(doe) == null && (lane = FreeLane(doe)) == null)
                {
                    _waiting ??= "几个项目的设备都被占着";
                    doe = null;
                }
                if (doe != null)
                {
                    var held = runningN == 0 ? StopReason(doe) : null;
                    if (held is { } h)
                    {
                        // 做完了：排着的不跑了；只是停下来问人：排着的留着，接着做以后照跑
                        doe = doe with { Status = h.Done ? "Done" : "Paused", Held = h.Text, EndedAt = h.Done ? _time.GetLocalNow() : doe.EndedAt, PauseAfterCurrent = false,
                            Trials = h.Done ? doe.Trials.Select(t => t.Status == "Planned" ? t with { Status = "Skipped", Problem = h.Text } : t).ToList() : doe.Trials };
                        if (!h.Done) alarm = h.Text;
                        Commit(doe);
                        AuditSys(doe, h.Done ? "DOE 做完了" : "DOE 停下来等人", h.Text);
                        doe = null;
                    }
                    else
                    {
                        // 别的实验在跑不用等：设备不冲突就一起跑，冲突了开始时会等着（换一个项目试；都占着等分配变了再试）
                        if (_queue.Get().On) _waiting = "队列开着：停下队列以后才跑下一次";
                        else
                        {
                            next = doe.Trials.FirstOrDefault(t => t.Status == "Planned");
                            (DoeSuggestionDto Suggestion, double? Gain)? sug = null;
                            string? engineError = null;
                            if (next == null && !TryPrefetched(doe, out sug, out engineError))
                                doe = null;   // 建议还没问到（DOE 刚变过），下一轮再看
                            else if (engineError != null)
                            {
                                // 要不到建议（服务连不上、出错）：停下来问人（不偷偷换成别的算法）
                                var text = $"下一组建议没要到：{engineError}";
                                doe = doe with { Status = "Paused", Held = text };
                                Commit(doe);
                                AuditSys(doe, "DOE 停下来等人", text);
                                alarm = text;
                                doe = null;
                            }
                            else if (next == null && sug == null && runningN > 0)
                            {
                                // 在跑的几组 Ax 当成还没结果，所以挑不出新的：等它们做完再看（做完了可能又有能试的，没做成的那一组也要重试）
                                _waiting ??= "在跑的几组做完再看下一组";
                                doe = null;
                            }
                            else if (next == null && sug == null)
                            {
                                // 都试过了（只在几个值里挑的组合用完了）或者限制太紧，挑不出新的一组
                                doe = doe with { Status = "Done", EndedAt = _time.GetLocalNow(), Held = "挑不出新的一组了：能试的组合都试过了，或者限制太紧" };
                                Commit(doe);
                                AuditSys(doe, "DOE 做完了", doe.Held);
                                doe = null;
                            }
                            else if (next == null && sug is { } s)
                            {
                                // 「提高不到」：接着做以后至少再跑完一次才再看
                                var sinceResume = doe.NoImproveSince == 0 || doe.Trials.Any(t => t.No > doe.NoImproveSince && t.Status is "Done" or "AwaitResult" or "Failed");
                                if (doe.StopBelowGain is { } g && s.Gain is { } gain && gain < g && sinceResume && runningN > 0)
                                {
                                    _waiting ??= "在跑的几组做完再看要不要停";
                                    doe = null;
                                }
                                else if (doe.StopBelowGain is { } g2 && s.Gain is { } gain2 && gain2 < g2 && sinceResume)
                                {
                                    var text = $"模型预计再做也提高不到 {DoeModel.Fmt(g2, 2)}（下一组预计多 {DoeModel.Fmt(gain2, 2)}），停下来问人";
                                    doe = doe with { Status = "Paused", Held = text };
                                    Commit(doe);
                                    alarm = text;
                                    doe = null;
                                }
                                else
                                {
                                    next = NewTrial(s.Suggestion.No, s.Suggestion.Source, s.Suggestion.Params, s.Suggestion.PredMean, s.Suggestion.PredStd);
                                    doe = doe with { Trials = doe.Trials.Append(next).ToList() };
                                }
                            }
                            if (doe != null && next != null)
                            {
                                next = next with { Status = "Starting", StartedAt = _time.GetLocalNow(), Lane = lane == doe.ProjectId ? null : lane };
                                doe = Replace(doe, next);
                                Commit(doe);
                            }
                        }
                    }
                }
            }
            if (alarm != null) _alarms.RaiseSystem(AlarmKey, AlarmPriority.Warning, "DOE 停下来了", alarm, "看 DOE 页");
            Changed?.Invoke(this, EventArgs.Empty);
            if (doe != null && next != null) await StartTrialAsync(doe, next, ct).ConfigureAwait(false);
        }
        finally
        {
            _tick.Release();
        }
    }

    /// <summary>同时最多跑几组：设的组数和能跑的项目数里小的那个。</summary>
    public static int Slots(DoeDto d) => Math.Max(1, Math.Min(d.Parallel, 1 + (d.Lanes?.Count ?? 0)));

    // 几组同时跑时，各项目的设备上次被占着是在设备分配第几版（没变就不再试这个项目）
    private readonly Dictionary<string, int> _laneBusy = new(StringComparer.Ordinal);

    /// <summary>在锁里调：下一组用哪个项目跑（DOE 自己的在前；这个 DOE 正用着的、设备刚被占着没变过的跳过）。没有空着的是 null。</summary>
    private string? FreeLane(DoeDto d)
    {
        var used = d.Trials.Where(t => t.Status is "Starting" or "Running").Select(t => t.Lane ?? d.ProjectId).ToHashSet(StringComparer.Ordinal);
        var v = _flows.Arbiter.Version;
        foreach (var lane in new[] { d.ProjectId }.Concat(d.Lanes ?? Array.Empty<string>()))
        {
            if (used.Contains(lane)) continue;
            if (_laneBusy.TryGetValue($"{d.Id}|{lane}", out var at) && at == v) continue;
            return lane;
        }
        return null;
    }

    /// <summary>做了几次：这一轮跑过的（上一轮带过来的不算，没开始成的不算）。</summary>
    public static int Made(DoeDto d) => d.Trials.Count(t => t.Source != "prior" && (t.Status is "Done" or "AwaitResult" || (t.Status == "Failed" && t.RunId != null)));

    /// <summary>该停了吗：Done=true 做完了，false 停下来问人。</summary>
    private (bool Done, string Text)? StopReason(DoeDto d)
    {
        if (Made(d) >= d.MaxTrials) return (true, $"做满 {d.MaxTrials} 次了");
        if (d.PauseAfterCurrent) return (false, "按「这次做完就暂停」停下");
        if (d.StopAt is { } at && _time.GetLocalNow() >= at) return (false, $"到 {at.ToLocalTime():MM-dd HH:mm} 了，按设置停下");
        if (d.StopAfterNoImprove > 0)
        {
            var done = DoeModel.Counted(d).OrderBy(t => t.No).ToList();
            var sign = d.Objective.Direction == "min" ? -1 : 1;
            var recent = done.TakeLast(d.StopAfterNoImprove).ToList();
            // 铺点不算：要铺完以后、并且是「接着做」以后的才数
            if (done.Count > d.StopAfterNoImprove && recent.Count == d.StopAfterNoImprove && recent.All(t => t.No > d.NoImproveSince && t.Source != "init"))
            {
                var before = done.Take(done.Count - d.StopAfterNoImprove).Max(t => sign * t.Result!.Value);
                var last = recent.Max(t => sign * t.Result!.Value);
                if (last <= before) return (false, $"连着 {d.StopAfterNoImprove} 次没超过最好的那次，停下来问人");
            }
        }
        return null;
    }

    /// <summary>暂停了的接着做（「连着几次没变好」停下的，接着做以后重新数）。</summary>
    public DoeDto Resume(string id, string by)
    {
        DoeDto d;
        lock (_gate)
        {
            EnsureLoaded();
            d = Find(id);
            if (d.Status != "Paused") throw FlowRuntimeException.Conflict("没在暂停");
            if (RunningName() is { } other) throw FlowRuntimeException.Conflict($"DOE「{other}」在跑，同一时间只能跑一个 DOE");
            if (_queue.Get().On) throw FlowRuntimeException.Conflict("队列开着：先停下队列再接着做");
            // 「提高不到」「到时间」停下的：接着做以后至少再跑一次才再看；过了的时间清掉
            d = d with { Status = "Running", Held = null, NoImproveSince = d.Trials.Select(t => t.No).DefaultIfEmpty(0).Max(),
                StopAt = d.StopAt is { } at && _time.GetLocalNow() >= at ? null : d.StopAt,
                Changes = d.Changes.Append(new DoeChangeDto(_time.GetLocalNow(), by, "接着做", d.Held ?? "", NextNo(d))).ToList() };
            Commit(d);
        }
        _alarms.ReturnSystem(AlarmKey);
        Changed?.Invoke(this, EventArgs.Empty);
        _ = Task.Run(() => TickAsync(CancellationToken.None));
        return d;
    }

    private void FinishTrial(string doeId, int no, FlowRunDto? run, double? value, string? problem)
    {
        lock (_gate)
        {
            if (!_all.TryGetValue(doeId, out var d) || d.Trials.FirstOrDefault(t => t.No == no) is not { Status: "Running" } t) return;
            var now = _time.GetLocalNow();
            DoeTrialDto nt = run?.State switch
            {
                FlowRunState.Completed when d.Objective.Source == "tag" && value != null => t with { Status = "Done", Result = value, EndedAt = now, FilledBy = "从数据里算" },
                FlowRunState.Completed when d.Objective.Source == "tag" => t with { Status = "AwaitResult", EndedAt = now, Problem = problem ?? "从数据里算不出来，要人填" },
                FlowRunState.Completed => t with { Status = "AwaitResult", EndedAt = now },
                FlowRunState.Stopped => t with { Status = "Failed", EndedAt = now, Counted = false, Problem = run.Message ?? "被人停止" },
                FlowRunState.Error => t with { Status = "Failed", EndedAt = now, Counted = false, Problem = run.Error ?? run.Message ?? "流程出错" },
                _ => t with { Status = "Failed", EndedAt = now, Counted = false, Problem = "Runtime 里找不到这次运行（可能重启过）" },
            };
            d = Replace(d, nt);
            CommitOrKeep(d);
            AuditSys(d, nt.Status == "Failed" ? $"DOE 第 {no} 次没做成" : $"DOE 第 {no} 次跑完", nt.Problem ?? (nt.Result is { } r ? $"{d.Objective.Name} {DoeModel.Fmt(r, 2)}" : "等填结果"));
        }
        Changed?.Invoke(this, EventArgs.Empty);
    }

    private async Task<(double?, string?)> FromDataAsync(DoeObjectiveDto o, FlowRunDto run, CancellationToken ct)
    {
        try
        {
            var series = await _history.Store.SeriesAsync(run.RunId, o.Tag!, 5000, run.Simulation, ct).ConfigureAwait(false);
            var pts = series?.Points.Where(p => p.Q is TagQuality.Good or TagQuality.Simulated && double.IsFinite(p.V)).Select(p => p.V).ToList();
            if (pts is not { Count: > 0 }) return (null, $"这次运行没有记下「{o.Tag}」的读数");
            return (o.Aggregate switch { "max" => pts.Max(), "min" => pts.Min(), "avg" => pts.Average(), _ => pts[^1] }, null);
        }
        catch (Exception ex) when (ex is not OperationCanceledException)
        {
            _logger.LogWarning(ex, "DOE 从运行记录算结果出错");
            return (null, "读不到这次运行的记录：" + ex.Message);
        }
    }

    private async Task<(string? RunId, string? Error)> StartTrialAsync(DoeDto d, DoeTrialDto t, CancellationToken ct, bool byQueue = false)
    {
        string? error = null;
        string? runId = null;
        try
        {
            // DOE 被停了：不开始
            lock (_gate)
                if (!_all.TryGetValue(d.Id, out var now) || (byQueue ? now.Status is "Done" or "Stopped" : now.Status != "Running")) throw new OperationCanceledException("DOE 停了");
            var overrides = d.Variables.ToDictionary(v => v.Key, v => DoeModel.Fmt(t.Params.TryGetValue(v.Key, out var x) ? x : v.Current, v.Decimals));
            foreach (var (k, x) in d.Fixed ?? new Dictionary<string, double>()) overrides.TryAdd(k, DoeModel.Fmt(x, 4).TrimEnd('0').TrimEnd('.'));
            // 别的项目上跑：那个项目的流程可能改过了，再看一次 DOE 改的数它都有
            if (t.Lane is { } laneId)
            {
                var there = Candidates(laneId).Candidates.Select(c => c.Key).ToHashSet(StringComparer.Ordinal);
                var missing = overrides.Keys.Where(k => !there.Contains(k)).ToList();
                if (missing.Count > 0) throw FlowRuntimeException.BadRequest($"项目「{laneId}」里没有 {string.Join("、", missing)}（流程改过了？）：这一组没跑，DOE 停下来");
            }
            // 部署（已经是这一版就不重新部署）和开始一起做：中间不会被别人换成别的项目
            var (_, run) = await _deployer.DeployAndStartAsync(t.Lane ?? d.ProjectId, new StartRunRequest(ParameterOverrides: overrides), ct).ConfigureAwait(false);
            runId = run.RunId;
            try { _recorder.NoteStarter(run.RunId, $"DOE「{d.Name}」第 {t.No} 次", "Runtime"); }
            catch (Exception ex) { _logger.LogWarning(ex, "记不下 DOE 这次是谁开始的"); }
        }
        catch (OperationCanceledException) when (ct.IsCancellationRequested)
        {
            throw;
        }
        catch (OperationCanceledException) when (runId == null)
        {
            error = "stopped";
        }
        catch (UnitBusyException ex)
        {
            // 要用的设备被别的实验占着：这一次放回去等着（不算没做成、不停下 DOE），下次再试；队列开始的交给队列等
            lock (_gate)
            {
                if (!byQueue)
                {
                    _busy = _waiting = "等设备：" + ex.Message;
                    _busyVersion = _flows.Arbiter.Version;
                    _laneBusy[$"{d.Id}|{t.Lane ?? d.ProjectId}"] = _flows.Arbiter.Version;
                }
                if (_all.TryGetValue(d.Id, out var cur0) && cur0.Trials.FirstOrDefault(x => x.No == t.No) is { Status: "Starting" } st0)
                    CommitOrKeep(Replace(cur0, st0 with { Status = "Planned", StartedAt = null, Lane = null }));
            }
            Changed?.Invoke(this, EventArgs.Empty);
            if (byQueue) throw;
            return (null, null);
        }
        catch (FlowRuntimeException ex)
        {
            error = ex.Message;
        }
        catch (Exception ex)
        {
            _logger.LogError(ex, "DOE 第 {No} 次开始不了", t.No);
            error = ex.Message;
        }
        lock (_gate)
        {
            if (!byQueue) _busy = null;
            if (!_all.TryGetValue(d.Id, out var cur) || cur.Trials.FirstOrDefault(x => x.No == t.No) is not { Status: "Starting" } st) return (runId, error);
            if (error == "stopped")
            {
                CommitOrKeep(Replace(cur, st with { Status = "Skipped", Problem = "部署时 DOE 停了，没开始" }));
                return (null, error);
            }
            var nt = error == null ? st with { Status = "Running", RunId = runId } : st with { Status = "Failed", Counted = false, EndedAt = _time.GetLocalNow(), Problem = "没开始：" + error };
            cur = Replace(cur, nt);
            // 部署 / 开始不了：停下来问人，不一直试（DOE 这期间被停了的不改状态）
            if (error != null && (cur.Status == "Running" || byQueue)) cur = cur with { Status = cur.Status == "Running" ? "Paused" : cur.Status, Held = $"第 {t.No} 次没开始：{error}" };
            CommitOrKeep(cur);
            AuditSys(cur, error == null ? $"DOE 第 {t.No} 次开始" : $"DOE 第 {t.No} 次没开始", error ?? string.Join(" · ", cur.Variables.Select(v => $"{v.Label} {DoeModel.Fmt(t.Params.GetValueOrDefault(v.Key, v.Current), v.Decimals)}")));
        }
        // 队列开始的：队列自己会报（不另报 DOE 的）
        if (error != null && !byQueue) _alarms.RaiseSystem(AlarmKey, AlarmPriority.Warning, "DOE 停下来了", $"第 {t.No} 次没开始：{error}", "看 DOE 页");
        Changed?.Invoke(this, EventArgs.Empty);
        return (runId, error);
    }

    private string? ArchiveIdOf(string projectId)
    {
        try
        {
            var json = _reviews.Latest(projectId)?.Json ?? _projects.Read(projectId);
            return json == null ? null : ProjectArchive.Parse(json).ProjectId;
        }
        catch (Exception ex) when (ex is JsonException or FormatException or FlowRuntimeException) { return null; }
    }

    private async Task RefreshMinutesAsync(CancellationToken ct)
    {
        var now = _time.GetLocalNow();
        if (now - _minutesAt < TimeSpan.FromMinutes(1)) return;
        _minutesAt = now;
        try
        {
            var page = await _history.Store.ListAsync(new HistoryStore.Query(From: now.AddDays(-180), State: "Completed"), 0, 500, ct).ConfigureAwait(false);
            var m = page.Items.Where(e => e.ProjectId != null && e.DurationSeconds is > 0).GroupBy(e => e.ProjectId!)
                .ToDictionary(g => g.Key, g => g.OrderByDescending(e => e.StartedAt).Take(5).Average(e => e.DurationSeconds!.Value) / 60);
            lock (_gate) _minutes = m;
        }
        catch (Exception ex) when (ex is not OperationCanceledException)
        {
            _logger.LogDebug(ex, "读不到运行记录，DOE 先不估时间");
        }
    }

    private void AuditSys(DoeDto d, string action, string? change) =>
        _audit.Write(new AuditWrite(AuditLog.SystemUser, AuditLog.System, null, action, $"DOE「{d.Name}」", null, change));

    // ================= 文件 =================

    private static readonly JsonSerializerOptions Json = new(JsonSerializerDefaults.Web) { WriteIndented = true, Encoder = System.Text.Encodings.Web.JavaScriptEncoder.UnsafeRelaxedJsonEscaping };

    private string Folder() => Path.IsPathRooted(_options.CurrentValue.Folder) ? _options.CurrentValue.Folder : Path.Combine(AppContext.BaseDirectory, _options.CurrentValue.Folder);

    private string PathOf(string id) => Path.Combine(Folder(), id + ".json");

    private void EnsureLoaded()
    {
        if (_loaded) return;
        _loaded = true;
        var folder = Folder();
        if (!Directory.Exists(folder)) return;
        foreach (var f in Directory.EnumerateFiles(folder, "*.json"))
        {
            try
            {
                if (JsonSerializer.Deserialize<DoeDto>(File.ReadAllText(f), Json) is not { } d || d.Trials == null || d.Variables == null || d.Objective == null) continue;
                d = d with { Changes = d.Changes ?? Array.Empty<DoeChangeDto>(), Constraints = d.Constraints ?? Array.Empty<DoeConstraintDto>(), Metrics = d.Metrics ?? Array.Empty<DoeMetricDto>() };
                // 重启前在部署 / 在跑的那次：不知道结果，记成没做成；在跑的 DOE 先暂停，等人看过再接着做
                d = d with
                {
                    Trials = d.Trials.Select(t => t.Status is "Starting" ? t with { Status = "Failed", Counted = false, Problem = "Runtime 重启时它正在开始，不知道开始了没有" } : t).ToList(),
                    Waiting = null, MinutesPerRun = null,
                };
                if (d.Status == "Running") d = d with { Status = "Paused", Held = "Runtime 重启过，DOE 先暂停：看过再接着做" };
                _all[d.Id] = d;
            }
            catch (Exception ex)
            {
                _logger.LogError(ex, "DOE 文件 {File} 读不了，跳过", f);
            }
        }
    }

    /// <summary>先写盘，写成了再换内存里的（写不进去时内存和盘上一样，接口报错、什么都没变）。</summary>
    private void Commit(DoeDto d)
    {
        Save(d);
        _all[d.Id] = d;
        _runningName = _all.Values.FirstOrDefault(x => x.Status == "Running")?.Name;
    }

    /// <summary>Runtime 自己做的状态变化（开始了、跑完了）：已经发生了，写盘失败也要记在内存里（不然会卡住），只记日志。</summary>
    private void CommitOrKeep(DoeDto d)
    {
        try { Commit(d); }
        catch (FlowRuntimeException)
        {
            _all[d.Id] = d;
            _runningName = _all.Values.FirstOrDefault(x => x.Status == "Running")?.Name;
        }
    }

    private void Save(DoeDto d)
    {
        var path = PathOf(d.Id);
        try
        {
            Directory.CreateDirectory(Folder());
            var tmp = path + ".tmp";
            File.WriteAllText(tmp, JsonSerializer.Serialize(d with { Waiting = null, MinutesPerRun = null }, Json));
            File.Move(tmp, path, overwrite: true);
        }
        catch (Exception ex) when (ex is IOException or UnauthorizedAccessException)
        {
            _logger.LogError(ex, "写 DOE 文件失败");
            throw FlowRuntimeException.Conflict("DOE 存不进去：" + ex.Message);
        }
    }
}
