using System.Text.Json;
using MaxChemical.Contracts;
using MaxChemical.Runtime.Core.Alarms;
using MaxChemical.Runtime.Core.Audit;
using MaxChemical.Runtime.Core.Flows;
using MaxChemical.Runtime.Core.History;
using MaxChemical.Runtime.Core.Projects;
using Microsoft.Extensions.Hosting;
using Microsoft.Extensions.Logging;
using Microsoft.Extensions.Options;

namespace MaxChemical.Runtime.Core.Queue;

public sealed class RunQueueOptions
{
    public const string Section = "Queue";
    public string File { get; set; } = "State/queue.json";
    public int CheckIntervalMs { get; set; } = 1000;
    /// <summary>队列最多放几个。</summary>
    public int MaxItems { get; set; } = 50;
}

/// <summary>
/// 排队（画板 Helm-Queue）：一个做完自动部署、开始下一个。
/// 部署的是项目最新发布的版本（没发布过的部署草稿），和手动部署一样；开始的人记成「队列」。
/// 出问题（部署失败、流程出错）时按设置：停下队列等人来看，或跳过这一个接着下一个；人点了停止的一律停下队列。
/// 有流程在跑、暂停着、等续跑时不接下一个（手动开始的流程也一样）。
/// </summary>
public sealed class RunQueueService : BackgroundService
{
    private readonly FlowRuntime _flows;
    private readonly ProjectDeployer _deployer;
    private readonly ProjectStore _projects;
    private readonly HistoryWriter _history;
    private readonly HistoryRecorder _recorder;
    private readonly AlarmService _alarms;
    private readonly AuditLog _audit;
    private readonly TimeProvider _time;
    private readonly IOptionsMonitor<RunQueueOptions> _options;
    private readonly ILogger<RunQueueService> _logger;
    private readonly object _gate = new();
    private readonly SemaphoreSlim _tick = new(1, 1);
    private Data _data = new();
    private bool _loaded;
    private string? _waiting;
    // 上次要开始时设备被别的实验占着：等着（不算没做成），下次再试
    private string? _busy;
    // 上次「等设备」时设备分配是第几版：没变就不再试（不用每秒部署、改状态、写文件）
    private int _busyVersion = -1;
    // 停止队列时有一个正在部署 / 开始：它开始前不开始，已经开始了就马上停
    private string? _abortStart;
    private Dictionary<string, (double Avg, int N)> _estimates = new();
    private DateTimeOffset _estimatesAt = DateTimeOffset.MinValue;

    public RunQueueService(FlowRuntime flows, ProjectDeployer deployer, ProjectStore projects, HistoryWriter history, HistoryRecorder recorder,
        AlarmService alarms, AuditLog audit, TimeProvider time, IOptionsMonitor<RunQueueOptions> options, ILogger<RunQueueService> logger)
    {
        _flows = flows;
        _deployer = deployer;
        _projects = projects;
        _history = history;
        _recorder = recorder;
        _alarms = alarms;
        _audit = audit;
        _time = time;
        _options = options;
        _logger = logger;
    }

    public event EventHandler? Changed;

    /// <summary>别的东西（DOE）在用设备：返回原因，队列不接下一个、不让开始。</summary>
    public Func<string?>? BusyElsewhere { get; set; }

    /// <summary>DOE 的名字和用的项目（「从 DOE 加几次」用；DoeService 设）。没有这个 DOE 返回 null。</summary>
    public Func<string, (string Name, string ProjectId)?>? DoeLookup { get; set; }

    /// <summary>轮到时跑这个 DOE 的下一次：返回运行编号和第几次（DoeService 设）；开始不了抛出 FlowRuntimeException。</summary>
    public Func<string, string, CancellationToken, Task<(string RunId, int No)>>? RunDoeTrial { get; set; }

    /// <summary>有人把这个 DOE 排进了队列（DoeService 设：当成「接着做」，清掉过了的停止时间等）。</summary>
    public Action<string, string>? DoeQueued { get; set; }

    private sealed class Item
    {
        public string Id { get; set; } = "";
        public string ProjectId { get; set; } = "";
        public string ProjectName { get; set; } = "";
        // 存档里的项目 Id（运行记录按它记，估时间用）
        public string? ArchiveId { get; set; }
        public string? Note { get; set; }
        public string AddedBy { get; set; } = "";
        public DateTimeOffset AddedAt { get; set; }
        public string Status { get; set; } = "Waiting";
        public string? RunId { get; set; }
        public DateTimeOffset? StartedAt { get; set; }
        public DateTimeOffset? EndedAt { get; set; }
        public string? Result { get; set; }
        public string? Version { get; set; }
        // run：排进来的；rinse：队列自己加的冲洗管路；doe：轮到时跑这个 DOE 的下一次
        public string Kind { get; set; } = "run";
        public string? DoeId { get; set; }
        // 等前一个做完再开始（旧文件没有这个字段 = true，和以前一样一个接一个）
        public bool AfterPrevious { get; set; } = true;
    }

    private sealed class Data
    {
        public List<Item> Items { get; set; } = new();
        public bool On { get; set; }
        public bool PauseAfterCurrent { get; set; }
        public string OnError { get; set; } = "pause";
        public string? Held { get; set; }
        public DateTimeOffset? HeldAt { get; set; }
        public int Seq { get; set; }
        // 换下一个之前先跑的冲洗流程（项目）
        public string? RinseProjectId { get; set; }
        public string? RinseProjectName { get; set; }
        public string? RinseArchiveId { get; set; }
        // 队列里跑过一个流程、还没冲洗：下一个开始之前要先冲洗（不看列表里挨着的是什么，清掉做完的也不丢）
        public bool NeedsRinse { get; set; }
    }

    private const string AlarmKey = "queue:held";
    private static bool Ended(FlowRunState s) => s is FlowRunState.Completed or FlowRunState.Stopped or FlowRunState.Error;
    private static bool Open(string status) => status is "Waiting" or "Starting" or "Running";

    // ================= 读 =================

    public RunQueueDto Get()
    {
        Dictionary<string, (double Avg, int N)> est;
        lock (_gate) est = _estimates;
        lock (_gate)
        {
            EnsureLoaded();
            var rinseEst = _data.RinseProjectId != null && est.TryGetValue(_data.RinseArchiveId ?? _data.RinseProjectId, out var re) ? re.Avg : (double?)null;
            return new RunQueueDto(_data.Items.Select(i => ToDto(i, est)).ToList(), _data.On, _data.PauseAfterCurrent, _data.OnError, _data.Held, _data.HeldAt,
                _data.On ? _waiting : null, _time.GetLocalNow(), _data.RinseProjectId, _data.RinseProjectName, rinseEst, _data.NeedsRinse);
        }
    }

    private static QueueItemDto ToDto(Item i, Dictionary<string, (double Avg, int N)> est)
    {
        var e = est.TryGetValue(i.ArchiveId ?? i.ProjectId, out var x) ? x : ((double Avg, int N)?)null;
        return new QueueItemDto(i.Id, i.ProjectId, i.ProjectName, i.Note, i.AddedBy, i.AddedAt, i.Status, i.RunId, i.StartedAt, i.EndedAt, i.Result,
            e?.Avg, e?.N ?? 0, i.Version, i.Kind, i.DoeId, i.AfterPrevious);
    }

    // ================= 人做的（接口记审计） =================

    /// <summary>
    /// 排进来之前查设备冲突（只提醒，不拦，也不改任何东西）：
    /// ① 要用的设备现在被正在跑的实验占着——轮到时会等；
    /// ② 排着的里面有去掉了「等前一个做完」的（能和别的同时跑），又和它要用同一台不能一起用的设备——不会同时跑。
    /// 要用哪些设备：按现在部署的设备编译得出来的用流程里真用到的；编译不出来（设备还没部署）的按画布上的全部设备算。
    /// </summary>
    public QueueCheckDto Check(string projectId)
    {
        var p = _projects.List(null).FirstOrDefault(x => x.Id == projectId) ?? throw FlowRuntimeException.NotFound($"没有项目「{projectId}」");
        ProjectArchive archive;
        try { archive = _deployer.ArchiveOf(p.Id); }
        catch (Exception ex) when (ex is FlowRuntimeException or JsonException or FormatException)
        {
            return new QueueCheckDto(Array.Empty<string>(), new[] { $"这个项目读不了：{ex.Message}" });
        }
        var (ids, names) = DevicesOfArchive(archive);
        var warnings = new List<string>();
        foreach (var id in ids)
        {
            if (_flows.RunUsing(id) is not { } run) continue;
            warnings.Add($"「{names[id]}」现在被正在跑的「{run.FlowName}」占着：轮到这一个时要等它用完");
        }
        List<Item> parallel;
        lock (_gate)
        {
            EnsureLoaded();
            parallel = _data.Items.Where(i => i.Status == "Waiting" && !i.AfterPrevious && i.Kind != "doe").ToList();
        }
        foreach (var g in parallel.GroupBy(i => i.ProjectId).Take(20))
        {
            try
            {
                var (other, _) = DevicesOfArchive(_deployer.ArchiveOf(g.Key));
                var shared = ids.Where(id => other.Contains(id) && _flows.UsageOf(id).Mode != "shared").Select(id => names[id]).ToList();
                if (shared.Count > 0)
                    warnings.Add($"和排着的「{g.First().ProjectName}」都要用「{string.Join("」「", shared)}」：不会同时跑，一个做完另一个才开始");
            }
            catch (Exception ex) when (ex is FlowRuntimeException or JsonException or FormatException) { }
        }
        return new QueueCheckDto(ids.Select(id => names[id]).ToList(), warnings);
    }

    private (List<string> Ids, Dictionary<string, string> Names) DevicesOfArchive(ProjectArchive archive)
    {
        var names = archive.Devices.GroupBy(d => d.Id).ToDictionary(g => g.Key, g => g.First().Name ?? g.Key, StringComparer.Ordinal);
        FlowDefinition? flow = null;
        try { flow = _flows.Probe(archive); }
        catch (FlowRuntimeException) { }
        var ids = (flow?.DeviceIds ?? archive.Devices.Select(d => d.Id)).Distinct(StringComparer.Ordinal).ToList();
        foreach (var id in ids) names.TryAdd(id, id);
        return (ids, names);
    }

    public IReadOnlyList<QueueItemDto> Add(string projectId, string? note, int count, string by)
    {
        if (count is < 1 or > 20) throw FlowRuntimeException.BadRequest("一次加 1–20 个");
        var p = _projects.List(null).FirstOrDefault(x => x.Id == projectId) ?? throw FlowRuntimeException.NotFound($"没有项目「{projectId}」");
        note = string.IsNullOrWhiteSpace(note) ? null : note.Trim();
        string? archiveId = null;
        try
        {
            if (_projects.Read(p.Id) is { } json) archiveId = ProjectArchive.Parse(json).ProjectId;
        }
        catch (Exception ex) when (ex is JsonException or FormatException) { }
        if (note?.Length > 200) throw FlowRuntimeException.BadRequest("备注太长了（最多 200 字）");
        var added = new List<Item>();
        lock (_gate)
        {
            EnsureLoaded();
            if (_data.Items.Count(i => Open(i.Status)) + count > _options.CurrentValue.MaxItems)
                throw FlowRuntimeException.Conflict($"队列最多 {_options.CurrentValue.MaxItems} 个");
            var now = _time.GetLocalNow();
            for (var k = 0; k < count; k++)
            {
                var i = new Item { Id = $"q{++_data.Seq}", ProjectId = p.Id, ProjectName = p.Name, ArchiveId = archiveId, Note = note, AddedBy = by, AddedAt = now };
                _data.Items.Add(i);
                added.Add(i);
            }
            Save();
        }
        Changed?.Invoke(this, EventArgs.Empty);
        return added.Select(i => ToDto(i, _estimates)).ToList();
    }

    /// <summary>从 DOE 加几次：轮到时跑它的下一次（参数轮到时才定，按那时候已有的结果）。</summary>
    public IReadOnlyList<QueueItemDto> AddDoe(string doeId, string? note, int count, string by)
    {
        if (count is < 1 or > 20) throw FlowRuntimeException.BadRequest("一次加 1–20 次");
        var doe = DoeLookup?.Invoke(doeId) ?? throw FlowRuntimeException.NotFound("没有这个 DOE");
        note = string.IsNullOrWhiteSpace(note) ? null : note.Trim();
        if (note?.Length > 200) throw FlowRuntimeException.BadRequest("备注太长了（最多 200 字）");
        string? archiveId = null;
        try
        {
            if (_projects.Read(doe.ProjectId) is { } json) archiveId = ProjectArchive.Parse(json).ProjectId;
        }
        catch (Exception ex) when (ex is JsonException or FormatException) { }
        var added = new List<Item>();
        lock (_gate)
        {
            EnsureLoaded();
            if (_data.Items.Count(i => Open(i.Status)) + count > _options.CurrentValue.MaxItems)
                throw FlowRuntimeException.Conflict($"队列最多 {_options.CurrentValue.MaxItems} 个");
            var now = _time.GetLocalNow();
            for (var k = 0; k < count; k++)
            {
                var i = new Item { Id = $"q{++_data.Seq}", Kind = "doe", DoeId = doeId, ProjectId = doe.ProjectId, ProjectName = doe.Name, ArchiveId = archiveId, Note = note, AddedBy = by, AddedAt = now };
                _data.Items.Add(i);
                added.Add(i);
            }
            Save();
        }
        DoeQueued?.Invoke(doeId, by);
        Changed?.Invoke(this, EventArgs.Empty);
        return added.Select(i => ToDto(i, _estimates)).ToList();
    }

    /// <summary>这一个等不等前一个做完（不等的：前一个开始了、设备不冲突就一起跑）。只能改还没开始的。</summary>
    public QueueItemDto SetAfterPrevious(string id, bool on)
    {
        Item i;
        lock (_gate)
        {
            EnsureLoaded();
            i = _data.Items.FirstOrDefault(x => x.Id == id) ?? throw FlowRuntimeException.NotFound("队列里没有这一个");
            if (i.Status != "Waiting") throw FlowRuntimeException.Conflict("这一个已经开始了");
            if (i.Kind == "rinse") throw FlowRuntimeException.Conflict("冲洗管路一定等前一个做完");
            if (i.Kind == "doe") throw FlowRuntimeException.Conflict("DOE 的下一次要等前一次做完（参数按前面的结果定）");
            i.AfterPrevious = on;
            Save();
        }
        Changed?.Invoke(this, EventArgs.Empty);
        _ = Task.Run(() => TickAsync(CancellationToken.None));
        return ToDto(i, _estimates);
    }

    public QueueItemDto Remove(string id)
    {
        Item i;
        lock (_gate)
        {
            EnsureLoaded();
            i = _data.Items.FirstOrDefault(x => x.Id == id) ?? throw FlowRuntimeException.NotFound("队列里没有这一个");
            if (i.Status is "Starting" or "Running") throw FlowRuntimeException.Conflict("这一个正在跑，先停止它");
            _data.Items.Remove(i);
            Save();
        }
        Changed?.Invoke(this, EventArgs.Empty);
        return ToDto(i, _estimates);
    }

    /// <summary>换顺序：Ids 是等着的那些的新顺序（做完的、在跑的位置不动）。</summary>
    public void Reorder(IReadOnlyList<string> ids)
    {
        lock (_gate)
        {
            EnsureLoaded();
            var waiting = _data.Items.Where(i => i.Status == "Waiting").ToList();
            if (ids.Count != waiting.Count || ids.Distinct().Count() != ids.Count || waiting.Any(w => !ids.Contains(w.Id)))
                throw FlowRuntimeException.Conflict("队列刚变过，刷新后再排");
            var rest = _data.Items.Where(i => i.Status != "Waiting").ToList();
            _data.Items = rest.Concat(ids.Select(id => waiting.First(w => w.Id == id))).ToList();
            Save();
        }
        Changed?.Invoke(this, EventArgs.Empty);
    }

    /// <summary>清掉做完的（做完、出错、被停、跳过）。</summary>
    public int ClearFinished()
    {
        int n;
        lock (_gate)
        {
            EnsureLoaded();
            n = _data.Items.RemoveAll(i => !Open(i.Status));
            if (n > 0) Save();
        }
        if (n > 0) Changed?.Invoke(this, EventArgs.Empty);
        return n;
    }

    public void Settings(string? onError, bool? pauseAfterCurrent, string? rinseProjectId = null)
    {
        // 冲洗流程：项目要在（存档里的 Id 估时间用）
        ProjectSummaryDto? rinse = null;
        string? rinseArchive = null;
        if (!string.IsNullOrEmpty(rinseProjectId))
        {
            rinse = _projects.List(null).FirstOrDefault(x => x.Id == rinseProjectId) ?? throw FlowRuntimeException.NotFound($"没有项目「{rinseProjectId}」");
            try { if (_projects.Read(rinse.Id) is { } json) rinseArchive = ProjectArchive.Parse(json).ProjectId; }
            catch (Exception ex) when (ex is JsonException or FormatException) { }
        }
        lock (_gate)
        {
            EnsureLoaded();
            if (onError != null)
            {
                if (onError is not ("pause" or "skip")) throw FlowRuntimeException.BadRequest("出问题时只能是「停下队列」或「跳过这一个」");
                _data.OnError = onError;
            }
            if (pauseAfterCurrent != null) _data.PauseAfterCurrent = pauseAfterCurrent.Value;
            if (rinseProjectId != null)
            {
                _data.RinseProjectId = rinse?.Id;
                _data.RinseProjectName = rinse?.Name;
                _data.RinseArchiveId = rinse == null ? null : rinseArchive;
            }
            Save();
        }
        Changed?.Invoke(this, EventArgs.Empty);
    }

    public void Start(string by)
    {
        lock (_gate)
        {
            EnsureLoaded();
            if (_data.Items.All(i => i.Status != "Waiting") && _data.Items.All(i => i.Status is not ("Starting" or "Running")))
                throw FlowRuntimeException.Conflict("队列里没有等着的");
            if (BusyElsewhere?.Invoke() is { } busy) throw FlowRuntimeException.Conflict(busy);
            if (_data.RinseProjectId is { } rp && _projects.List(null).All(p => p.Id != rp))
                throw FlowRuntimeException.Conflict($"冲洗流程「{_data.RinseProjectName ?? rp}」没有了：在右边换一个，或者选不冲洗");
            _data.On = true;
            _data.Held = null;
            _data.HeldAt = null;
            Save();
        }
        _alarms.ReturnSystem(AlarmKey);
        Changed?.Invoke(this, EventArgs.Empty);
        _ = Task.Run(() => TickAsync(CancellationToken.None));
    }

    /// <summary>停下队列（正在跑的照跑，只是不接下一个）。</summary>
    public void Hold(string why)
    {
        lock (_gate)
        {
            EnsureLoaded();
            if (!_data.On) return;
            HoldLocked(why);
            Save();
        }
        Changed?.Invoke(this, EventArgs.Empty);
    }

    /// <summary>停止队列：停下，正在部署 / 开始的那个也不让开始（已经开始的马上停）。</summary>
    public void Stop(string why)
    {
        lock (_gate)
        {
            EnsureLoaded();
            if (_data.Items.Any(i => i.Status == "Starting")) _abortStart = why;
            HoldLocked(why);
            Save();
        }
        Changed?.Invoke(this, EventArgs.Empty);
    }

    /// <summary>正在跑的那一个的运行编号（停止整个队列时用）。</summary>
    public string? CurrentRunId()
    {
        lock (_gate)
        {
            EnsureLoaded();
            return _data.Items.FirstOrDefault(i => i.Status == "Running")?.RunId;
        }
    }

    private void HoldLocked(string why)
    {
        _data.On = false;
        _data.PauseAfterCurrent = false;
        _data.Held = why;
        _data.HeldAt = _time.GetLocalNow();
    }

    // ================= 每秒 =================

    protected override async Task ExecuteAsync(CancellationToken stoppingToken)
    {
        _flows.RunChanged += OnRunChanged;
        try
        {
            while (!stoppingToken.IsCancellationRequested)
            {
                try
                {
                    await RefreshEstimatesAsync(stoppingToken).ConfigureAwait(false);
                    await TickAsync(stoppingToken).ConfigureAwait(false);
                }
                catch (OperationCanceledException) when (stoppingToken.IsCancellationRequested)
                {
                    break;
                }
                catch (Exception ex)
                {
                    _logger.LogError(ex, "排队出错");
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

    /// <summary>查一遍：在跑的那个结束了没有；队列开着、没有流程在跑，就接下一个。测试里直接调。</summary>
    internal async Task TickAsync(CancellationToken ct)
    {
        if (!await _tick.WaitAsync(0, ct).ConfigureAwait(false)) return;
        try
        {
            // Runtime 重启过、找不到的运行：去运行记录里查它最后怎么样了
            List<string> missing;
            lock (_gate)
            {
                EnsureLoaded();
                missing = _data.Items.Where(x => x.Status == "Running" && x.RunId != null && _flows.GetRun(x.RunId) == null).Select(x => x.RunId!).ToList();
            }
            var recorded = new Dictionary<string, ExperimentDto?>();
            foreach (var id in missing)
            {
                try { recorded[id] = await _history.Store.GetAsync(id, ct).ConfigureAwait(false); }
                catch (Exception ex) when (ex is not OperationCanceledException) { recorded[id] = null; }
            }
            Item? next = null;
            var changed = false;
            string? alarm = null;
            lock (_gate)
            {
                EnsureLoaded();
                var now = _time.GetLocalNow();
                // 1. 在跑的那个结束了吗
                foreach (var i in _data.Items.Where(x => x.Status == "Running" && x.RunId != null).ToList())
                {
                    var run = _flows.GetRun(i.RunId!);
                    if (run == null)
                    {
                        var e = recorded.GetValueOrDefault(i.RunId!);
                        if (e?.State == "Completed") Finish(i, "Done", "做完了", now, ref alarm);
                        else if (e?.State == "Stopped") Finish(i, "Stopped", e.Message ?? "被人停止", now, ref alarm);
                        else Finish(i, "Failed", e?.State == "Error" ? e.Error ?? "出错停下" : "Runtime 重启过，找不到这次运行的结果", now, ref alarm);
                        changed = true;
                    }
                    else if (Ended(run.State))
                    {
                        var (status, text) = run.State switch
                        {
                            FlowRunState.Completed => ("Done", "做完了"),
                            FlowRunState.Stopped => ("Stopped", run.Message ?? "被人停止"),
                            _ => ("Failed", run.Error ?? run.Message ?? "出错停下"),
                        };
                        Finish(i, status, text, now, ref alarm);
                        changed = true;
                    }
                }
                // 2. 接下一个
                string? waiting = null;
                if (_data.On)
                {
                    // 别的实验（不是队列开始的）在跑不用等：设备不冲突就一起跑，冲突了开始时会等着。
                    // 队列自己的：下一个勾了「等前一个做完」就等；没勾的前一个开始了就能一起跑（一次只开始一个）
                    var nextWaiting = _data.Items.FirstOrDefault(i => i.Status == "Waiting");
                    if (_data.Items.Any(i => i.Status == "Starting")) waiting = null;
                    else if (_data.Items.Any(i => i.Status == "Running") && (nextWaiting == null || nextWaiting.AfterPrevious || _data.PauseAfterCurrent)) waiting = null;
                    else if (BusyElsewhere?.Invoke() is { } busy) waiting = busy;
                    else if (_busy != null && _busyVersion == _flows.Arbiter.Version) waiting = _busy;
                    else if (_data.Items.FirstOrDefault(i => i.Status == "Waiting") is { } n)
                    {
                        waiting = _busy;
                        // 换下一个之前冲洗管路：队列里跑过流程、还没冲洗（冲洗没做完的也算）就先冲洗
                        var idx = _data.Items.IndexOf(n);
                        if (_data.RinseProjectId != null && _data.NeedsRinse && n.Kind != "rinse" && n.AfterPrevious)
                        {
                            var r = new Item
                            {
                                Id = $"q{++_data.Seq}", Kind = "rinse", ProjectId = _data.RinseProjectId, ProjectName = _data.RinseProjectName ?? _data.RinseProjectId,
                                ArchiveId = _data.RinseArchiveId, Note = "换下一个之前冲洗管路", AddedBy = "队列", AddedAt = now,
                            };
                            _data.Items.Insert(idx, r);
                            n = r;
                        }
                        n.Status = "Starting";
                        n.StartedAt = now;
                        next = n;
                        changed = true;
                    }
                    else
                    {
                        // 都做完了：队列关上
                        _data.On = false;
                        _data.PauseAfterCurrent = false;
                        changed = true;
                        AuditSys("队列都做完了", null);
                    }
                }
                _waiting = waiting;
                if (changed) Save();
            }
            if (alarm != null) _alarms.RaiseSystem(AlarmKey, AlarmPriority.Warning, "队列停下了", alarm, "看「排队」页，处理完再开始队列");
            if (changed) Changed?.Invoke(this, EventArgs.Empty);
            if (next != null) await StartItemAsync(next, ct).ConfigureAwait(false);
        }
        finally
        {
            _tick.Release();
        }
    }

    // 在锁里调
    private void Finish(Item i, string status, string text, DateTimeOffset now, ref string? alarm)
    {
        i.Status = status;
        i.Result = text;
        i.EndedAt = now;
        if (i.Kind == "rinse")
        {
            // 冲洗没做完：不管「出问题时」怎么设，都停下队列（管路没冲干净不能接着跑）；人点了停止的只停下，不报警
            AuditSys(status == "Done" ? "冲洗管路做完了" : "冲洗管路没做完", $"{i.ProjectName} · {text}");
            if (status == "Done") _data.NeedsRinse = false;
            else if (_data.On)
            {
                HoldLocked($"冲洗管路（{i.ProjectName}）没做完：{text}。先看管路，处理完再开始队列");
                if (status != "Stopped") alarm = _data.Held;
                return;
            }
        }
        else
        {
            AuditSys(status == "Done" ? "队列里的一个做完了" : "队列里的一个没做完", $"{i.ProjectName} · {text}");
            // 真的开始跑过（有运行编号）：管路用过了，下一个之前要冲洗
            if (i.RunId != null) _data.NeedsRinse = true;
        }
        if (!_data.On) return;
        if (i.Kind == "rinse")
        {
            if (_data.PauseAfterCurrent) HoldLocked("冲洗管路做完了，按「这个做完就暂停队列」停下");
            return;
        }
        if (status == "Stopped")
        {
            HoldLocked($"「{i.ProjectName}」被停止了，队列跟着停下");
        }
        else if (status == "Failed" && _data.OnError == "pause")
        {
            HoldLocked($"「{i.ProjectName}」没做完：{text}");
            alarm = _data.Held;
        }
        else if (_data.PauseAfterCurrent)
        {
            HoldLocked(status == "Done" ? $"「{i.ProjectName}」做完了，按「这个做完就暂停队列」停下" : $"「{i.ProjectName}」没做完（{text}），按「这个做完就暂停队列」停下");
        }
    }

    private async Task StartItemAsync(Item i, CancellationToken ct)
    {
        string? error = null;
        string? runId = null;
        string? aborted = null;
        try
        {
            var version = _deployer.VersionOf(i.ProjectId) ?? "草稿";
            lock (_gate) i.Version = version;
            if (i.Kind == "doe")
            {
                // DOE 的下一次：DoeService 自己挑参数、部署、开始（DOE 记着是第几次）
                if (RunDoeTrial == null || i.DoeId == null) throw FlowRuntimeException.Conflict("DOE 现在不能从队列跑");
                lock (_gate) aborted = _abortStart;
                if (aborted == null)
                {
                    var (rid, no) = await RunDoeTrial(i.DoeId, i.AddedBy, ct).ConfigureAwait(false);
                    runId = rid;
                    lock (_gate) i.Note = $"第 {no} 次" + (string.IsNullOrEmpty(i.Note) ? "" : $" · {i.Note}");
                    lock (_gate) aborted = _abortStart;
                    if (aborted != null)
                        await _flows.StopAsync(rid, "队列刚开始它就被停止了：" + aborted).ConfigureAwait(false);
                }
            }
            else
            {
            lock (_gate) aborted = _abortStart;
            if (aborted == null)
            {
                // 部署和开始一起做：中间不会被别人换成别的项目
                var (_, run) = await _deployer.DeployAndStartAsync(i.ProjectId, new StartRunRequest(), ct).ConfigureAwait(false);
                runId = run.RunId;
                _recorder.NoteStarter(run.RunId, i.Kind == "rinse" ? "队列（换下一个之前冲洗管路）" : $"队列（{i.AddedBy} 排的）", "Runtime");
                lock (_gate) aborted = _abortStart;
                if (aborted != null)
                    await _flows.StopAsync(run.RunId, "队列刚开始它就被停止了：" + aborted).ConfigureAwait(false);
            }
            }
        }
        catch (OperationCanceledException) when (ct.IsCancellationRequested)
        {
            throw;
        }
        catch (UnitBusyException ex) when (aborted == null)
        {
            // 要用的设备被别的实验占着：放回去等着，不算没做成
            lock (_gate)
            {
                _abortStart = null;
                i.Status = "Waiting";
                i.StartedAt = null;
                _busy = _waiting = "等设备：" + ex.Message;
                _busyVersion = _flows.Arbiter.Version;
                Save();
            }
            Changed?.Invoke(this, EventArgs.Empty);
            return;
        }
        catch (FlowRuntimeException ex)
        {
            error = ex.Message;
        }
        catch (Exception ex)
        {
            _logger.LogError(ex, "队列开始「{Project}」出错", i.ProjectName);
            error = ex.Message;
        }
        string? alarm = null;
        lock (_gate)
        {
            _abortStart = null;
            _busy = null;
            if (error == null && aborted == null)
            {
                i.Status = "Running";
                i.RunId = runId;
                AuditSys(i.Kind == "rinse" ? "队列开始冲洗管路" : "队列开始下一个", $"{i.ProjectName} · {i.Version} · {runId}");
            }
            else if (aborted != null)
            {
                i.Status = "Stopped";
                i.RunId = runId;
                i.Result = runId == null ? "部署完还没开始就停止了队列，没开始" : "刚开始就停止了队列，马上停了";
                i.EndedAt = _time.GetLocalNow();
                AuditSys("队列里的一个没做", $"{i.ProjectName} · {i.Result}");
            }
            else
            {
                Finish(i, "Failed", "没开始：" + error, _time.GetLocalNow(), ref alarm);
            }
            Save();
        }
        if (alarm != null) _alarms.RaiseSystem(AlarmKey, AlarmPriority.Warning, "队列停下了", alarm, "看「排队」页，处理完再开始队列");
        Changed?.Invoke(this, EventArgs.Empty);
    }

    private async Task RefreshEstimatesAsync(CancellationToken ct)
    {
        var now = _time.GetLocalNow();
        if (now - _estimatesAt < TimeSpan.FromMinutes(1)) return;
        _estimatesAt = now;
        try
        {
            var page = await _history.Store.ListAsync(new HistoryStore.Query(From: now.AddDays(-180), State: "Completed"), 0, 500, ct).ConfigureAwait(false);
            var est = page.Items.Where(e => e.ProjectId != null && e.DurationSeconds is > 0 && !e.Simulation)
                .GroupBy(e => e.ProjectId!)
                .ToDictionary(g => g.Key, g =>
                {
                    var last = g.OrderByDescending(e => e.StartedAt).Take(5).Select(e => e.DurationSeconds!.Value).ToList();
                    return (last.Average(), last.Count);
                });
            // 只有模拟跑过的项目：用模拟的（界面上写着按几次算的）
            foreach (var g in page.Items.Where(e => e.ProjectId != null && e.DurationSeconds is > 0 && e.Simulation).GroupBy(e => e.ProjectId!))
                if (!est.ContainsKey(g.Key))
                {
                    var last = g.OrderByDescending(e => e.StartedAt).Take(5).Select(e => e.DurationSeconds!.Value).ToList();
                    est[g.Key] = (last.Average(), last.Count);
                }
            lock (_gate) _estimates = est;
        }
        catch (Exception ex) when (ex is not OperationCanceledException)
        {
            _logger.LogDebug(ex, "读不到运行记录，队列先不估时间");
        }
    }

    private void AuditSys(string action, string? change) =>
        _audit.Write(new AuditWrite(AuditLog.SystemUser, AuditLog.System, null, action, "队列", null, change));

    // ================= 文件 =================

    private static readonly JsonSerializerOptions Json = new(JsonSerializerDefaults.Web) { WriteIndented = true, Encoder = System.Text.Encodings.Web.JavaScriptEncoder.UnsafeRelaxedJsonEscaping };

    private string PathOf() => Path.IsPathRooted(_options.CurrentValue.File) ? _options.CurrentValue.File : Path.Combine(AppContext.BaseDirectory, _options.CurrentValue.File);

    private void EnsureLoaded()
    {
        if (_loaded) return;
        _loaded = true;
        var path = PathOf();
        if (!File.Exists(path)) return;
        try
        {
            _data = JsonSerializer.Deserialize<Data>(File.ReadAllText(path), Json) ?? new Data();
        }
        catch (JsonException ex)
        {
            _logger.LogError(ex, "队列文件读不了，从空的开始");
            _data = new Data();
            return;
        }
        // 重启前在部署 / 开始的：不知道开始了没有（可能在等续跑），不放回去重跑，交给人看；队列先停下
        foreach (var i in _data.Items.Where(i => i.Status == "Starting"))
        {
            i.Status = "Failed";
            i.Result = "Runtime 重启时它正在部署或开始，不知道开始了没有：看运行页和历史实验";
            i.EndedAt = _time.GetLocalNow();
        }
        if (_data.On)
        {
            HoldLocked("Runtime 重启过，队列先停下：看过再开始");
        }
    }

    private void Save()
    {
        var path = PathOf();
        try
        {
            Directory.CreateDirectory(Path.GetDirectoryName(path)!);
            var tmp = path + ".tmp";
            File.WriteAllText(tmp, JsonSerializer.Serialize(_data, Json));
            File.Move(tmp, path, overwrite: true);
        }
        catch (Exception ex) when (ex is IOException or UnauthorizedAccessException)
        {
            _logger.LogError(ex, "写队列文件失败");
        }
    }
}
