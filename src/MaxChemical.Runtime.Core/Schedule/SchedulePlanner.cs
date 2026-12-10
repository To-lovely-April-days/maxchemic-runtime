using System.Diagnostics;
using Google.OrTools.Sat;
using MaxChemical.Contracts;
using MaxChemical.Runtime.Core.Flows;
using MaxChemical.Runtime.Core.History;
using MaxChemical.Runtime.Core.Projects;
using MaxChemical.Runtime.Core.Queue;
using Microsoft.Extensions.Hosting;
using Microsoft.Extensions.Logging;
using Microsoft.Extensions.Options;

namespace MaxChemical.Runtime.Core.Schedule;

/// <summary>
/// 排程（资源调度第 3 批）：在跑的实验、队列里排着的（连同换下一个之前的冲洗）几点开始、几点做完，每台设备什么时候被谁占着。
/// 用 Google OR-Tools 的 CP-SAT 求解器：独占设备整段不重叠、同时用的设备不超过名额、轮流用的设备按上次跑的时间点借的几段不重叠、
/// 同时最多跑几个、队列照顺序开始、勾了「等前一个做完」的等前一个结束；目标是都尽早做完。每次最多算几秒，算不出来退回简单规则。
/// 只是预计（显示、提醒用）：真正分设备的还是 ResourceArbiter，排程算错了也不会让两个实验拿到同一台设备。
/// 实验开始 / 结束 / 出错 / 暂停、设备分配变了、队列改了都重算；没事也每 30 s 算一次（实际跑得比预计慢的会往后推）。
/// </summary>
public sealed class SchedulePlanner : BackgroundService
{
    private readonly FlowRuntime _flows;
    private readonly RunQueueService _queue;
    private readonly ProjectDeployer _deployer;
    private readonly HistoryWriter _history;
    private readonly TimeProvider _time;
    private readonly IOptionsMonitor<FlowOptions> _options;
    private readonly ILogger<SchedulePlanner> _logger;
    private readonly SemaphoreSlim _signal = new(0, 1);
    private readonly SemaphoreSlim _one = new(1, 1);
    private readonly Dictionary<string, (DateTimeOffset At, Profile Profile)> _profiles = new(StringComparer.Ordinal);
    private volatile ScheduleDto? _current;
    private string _why = "开始算";

    public SchedulePlanner(FlowRuntime flows, RunQueueService queue, ProjectDeployer deployer, HistoryWriter history, TimeProvider time,
        IOptionsMonitor<FlowOptions> options, ILogger<SchedulePlanner> logger)
    {
        _flows = flows;
        _queue = queue;
        _deployer = deployer;
        _history = history;
        _time = time;
        _options = options;
        _logger = logger;
    }

    /// <summary>算好了的（算好了就推出去）。</summary>
    public event EventHandler<ScheduleDto>? Changed;

    public ScheduleDto? Current => _current;

    /// <summary>上次算的太旧了（超过 30 s）就现在算一次。</summary>
    public async Task<ScheduleDto> GetAsync(CancellationToken ct)
    {
        var c = _current;
        if (c != null && _time.GetLocalNow() - c.PlannedAt < TimeSpan.FromSeconds(30)) return c;
        return await PlanAsync(ct).ConfigureAwait(false);
    }

    // ================= 什么时候重算 =================

    public override Task StartAsync(CancellationToken cancellationToken)
    {
        _flows.RunChanged += OnRunChanged;
        _flows.Arbiter.Changed += OnUnits;
        _queue.Changed += OnQueue;
        return base.StartAsync(cancellationToken);
    }

    public override Task StopAsync(CancellationToken cancellationToken)
    {
        _flows.RunChanged -= OnRunChanged;
        _flows.Arbiter.Changed -= OnUnits;
        _queue.Changed -= OnQueue;
        return base.StopAsync(cancellationToken);
    }

    private void OnRunChanged(object? sender, FlowRunDto r)
    {
        var what = r.State switch
        {
            FlowRunState.Starting => "开始了",
            FlowRunState.Completed => "做完了",
            FlowRunState.Error => "出错停了",
            FlowRunState.Stopped => "被停止了",
            FlowRunState.Paused => "暂停了",
            FlowRunState.Running when r.Waiting != null => "在等设备",
            _ => null,
        };
        if (what != null) Kick($"「{r.FlowName}」{what}");
    }

    private void OnUnits(object? sender, EventArgs e) => Kick(null);

    private void OnQueue(object? sender, EventArgs e) => Kick("队列改了");

    /// <summary>要重算（why：为什么，写进推迟 / 提前的说明；null 不改上一个原因）。</summary>
    public void Kick(string? why)
    {
        if (why != null) _why = why;
        try { _signal.Release(); }
        catch (SemaphoreFullException) { }
    }

    protected override async Task ExecuteAsync(CancellationToken stoppingToken)
    {
        while (!stoppingToken.IsCancellationRequested)
        {
            try
            {
                if (!await _signal.WaitAsync(TimeSpan.FromSeconds(30), stoppingToken).ConfigureAwait(false)) _why = "按时间重算（实际和预计对不上的往后推）";
                await Task.Delay(TimeSpan.FromSeconds(1), _time, stoppingToken).ConfigureAwait(false);   // 一下子来好几件事：合成一次
                await PlanAsync(stoppingToken).ConfigureAwait(false);
            }
            catch (OperationCanceledException) when (stoppingToken.IsCancellationRequested)
            {
                break;
            }
            catch (Exception ex)
            {
                _logger.LogError(ex, "排程出错");
            }
        }
    }

    // ================= 算 =================

    /// <summary>一个要排的：在跑的、队列里的、冲洗。时间都是从现在起的秒数。</summary>
    internal sealed class Job
    {
        public required string Key;
        public required string Kind;
        public required string Name;
        public string? RunId;
        public string? QueueItemId;
        public required string State;
        public bool Fixed;                 // 在跑的：现在就在跑（开始 = 0）
        public long Duration;              // 还要多久
        public bool Rough;
        public List<string> Exclusive = new();
        public List<string> Shared = new();
        public List<(string Device, long Offset, long Length, string Step)> Turns = new();
        public List<string> TurnDevices = new();   // 按步骤借的设备（没跑完过、不知道哪一段借的也列出来）
        public bool AfterPrevious;         // 等前一个做完
        public int QueueIndex = -1;        // 队列里第几个（照顺序开始）
        public string? Waiting;
        public DateTimeOffset? StartedAt;  // 在跑的：几点开始的（画过去的那段）
        public long Start;                 // 算出来的
        public bool FromQueue;             // 在跑的、是队列开始的（等前一个做完的要等它）
        public Dictionary<string, int> Capacity = new(StringComparer.Ordinal);   // 同时用的设备最多几个
        public int SharedCapacity(string d) => Capacity.TryGetValue(d, out var c) ? Math.Max(1, c) : 1;
    }

    /// <summary>一个项目大概怎么跑：要多久、轮流用的设备在第几秒借多久（按上次做完的那次）。</summary>
    internal sealed record Profile(double? Seconds, List<(string Device, double Offset, double Length, string Step)> Turns, bool FromHistory);

    public async Task<ScheduleDto> PlanAsync(CancellationToken ct)
    {
        await _one.WaitAsync(ct).ConfigureAwait(false);
        try
        {
            var now = _time.GetLocalNow();
            var notes = new List<string>();
            var jobs = await BuildJobsAsync(now, notes, ct).ConfigureAwait(false);
            var max = Math.Max(1, _options.CurrentValue.MaxConcurrentRuns);
            var solver = Solve(jobs, max, TimeSpan.FromSeconds(Math.Clamp(_options.CurrentValue.PlannerSeconds, 0.2, 30)));
            var dto = ToDto(jobs, now, solver, notes);
            _current = dto;
            try { Changed?.Invoke(this, dto); }
            catch (Exception ex) { _logger.LogError(ex, "排程的订阅方出错"); }
            return dto;
        }
        finally
        {
            _one.Release();
        }
    }

    private async Task<List<Job>> BuildJobsAsync(DateTimeOffset now, List<string> notes, CancellationToken ct)
    {
        var jobs = new List<Job>();
        var units = _flows.Allocations();
        var queue = _queue.Get();

        // 在跑的
        foreach (var r in _flows.Active())
        {
            var flow = _flows.GetRunFlow(r.RunId);
            var p = flow?.ProjectId is { } pid ? await ProfileAsync(pid, flow, r.Simulation, ct).ConfigureAwait(false) : null;
            var elapsed = (now - r.StartedAt).TotalSeconds;
            var total = p?.Seconds ?? RoughSeconds(flow);
            var job = new Job
            {
                Key = "run:" + r.RunId, Kind = "run", Name = r.FlowName, RunId = r.RunId, Fixed = true, StartedAt = r.StartedAt,
                State = r.State is FlowRunState.Paused or FlowRunState.Pausing ? "paused" : r.Waiting != null ? "waiting" : r.State == FlowRunState.Recovering ? "recovering" : "running",
                Duration = (long)Math.Max(60, total - elapsed), Rough = p?.Seconds == null,
                Waiting = r.Waiting is { } w ? $"在等{string.Join("、", w.DeviceIds.Select(id => Name(flow, id)))}" : null,
            };
            job.Exclusive.AddRange(units.Where(u => u.RunId == r.RunId && u.Kind == "exclusive").Select(u => u.DeviceId));
            job.Shared.AddRange(units.Where(u => u.RunId == r.RunId && u.Kind == "shared").Select(u => u.DeviceId));
            foreach (var d in job.Shared) job.Capacity[d] = _flows.UsageOf(d).Capacity;
            job.FromQueue = queue.Items.Any(i => i.RunId == r.RunId && i.Status is "Starting" or "Running");
            job.TurnDevices.AddRange(r.TurnDeviceIds ?? Array.Empty<string>());
            // 正借着的：借到这一段（按上次）结束，不知道就 1 min
            foreach (var u in units.Where(u => u.RunId == r.RunId && u.Kind == "turns"))
            {
                var seg = p?.Turns.FirstOrDefault(t => t.Device == u.DeviceId && t.Offset <= elapsed && t.Offset + t.Length >= elapsed);
                var left = seg is { } s && s.Device != null ? s.Offset + s.Length - elapsed : 60;
                job.Turns.Add((u.DeviceId, 0, (long)Math.Max(10, left), u.Step ?? "借着"));
            }
            if (p != null)
                foreach (var t in p.Turns.Where(t => t.Offset > elapsed && r.TurnDeviceIds?.Contains(t.Device) == true))
                    job.Turns.Add((t.Device, (long)(t.Offset - elapsed), (long)Math.Max(1, t.Length), t.Step));
            if (r.State is FlowRunState.Paused or FlowRunState.Pausing) notes.Add($"「{r.FlowName}」暂停着：按现在接着跑算，晚接着跑一分钟后面就晚一分钟");
            if (job.Rough) notes.Add($"「{r.FlowName}」没跑完过：时长是按步骤粗估的");
            if (p == null && job.TurnDevices.Count > 0) notes.Add($"「{r.FlowName}」没跑完过：不知道哪一段借{string.Join("、", job.TurnDevices.Select(d => Name(flow, d)))}，排程上没画");
            jobs.Add(job);
        }

        // 队列里排着的（连同换下一个之前的冲洗）
        var waiting = queue.Items.Where(i => i.Status == "Waiting").ToList();
        // 在冲洗：冲完了 NeedsRinse 才变回 false，下一个前面不用再冲
        var rinsing = queue.Items.Any(i => i.Status is "Starting" or "Running" && i.Kind == "rinse");
        var needsRinse = !rinsing && (queue.NeedsRinse || queue.Items.Any(i => i.Status is "Starting" or "Running" && i.Kind != "rinse"));
        var index = 0;
        foreach (var i in waiting)
        {
            if (i.AfterPrevious && i.Kind != "rinse" && queue.RinseProjectId != null && needsRinse && index >= 0)
            {
                var rinse = await QueueJobAsync($"rinse:{i.Id}", "rinse", queue.RinseProjectName ?? "冲洗管路", queue.RinseProjectId, null, queue.RinseEstimateSeconds, notes, ct).ConfigureAwait(false);
                if (rinse != null)
                {
                    rinse.AfterPrevious = true;
                    rinse.QueueIndex = index++;
                    jobs.Add(rinse);
                }
            }
            var job = await QueueJobAsync("queue:" + i.Id, "queue", i.Kind == "doe" ? $"{i.ProjectName}（DOE 下一次）" : i.ProjectName, i.ProjectId, i.Id, i.EstimateSeconds, notes, ct).ConfigureAwait(false);
            if (job == null) continue;
            job.AfterPrevious = i.AfterPrevious || i.Kind == "rinse";
            job.QueueIndex = index++;
            if (!queue.On) job.Waiting = "队列没开";
            else if (queue.Waiting != null && index == 1) job.Waiting = queue.Waiting;
            jobs.Add(job);
            needsRinse = i.Kind != "rinse";
        }
        if (waiting.Count > 0 && !queue.On) notes.Add("队列没开：排着的按「现在开始队列」算");
        return jobs;
    }

    private async Task<Job?> QueueJobAsync(string key, string kind, string name, string projectId, string? itemId, double? estimate, List<string> notes, CancellationToken ct)
    {
        FlowDefinition? flow;
        try { flow = _flows.Probe(_deployer.ArchiveOf(projectId)); }
        catch (FlowRuntimeException ex)
        {
            notes.Add($"「{name}」读不了：{ex.Message}，没排进去");
            return null;
        }
        if (flow == null)
        {
            notes.Add($"「{name}」检查没通过（设备没部署或者流程有错），没排进去");
            return null;
        }
        var p = flow.ProjectId is { } pid ? await ProfileAsync(pid, flow, null, ct).ConfigureAwait(false) : null;
        var job = new Job { Key = key, Kind = kind, Name = name, QueueItemId = itemId, State = "planned" };
        var seconds = estimate ?? p?.Seconds;
        job.Duration = (long)Math.Max(60, seconds ?? RoughSeconds(flow));
        job.Rough = seconds == null;
        if (job.Rough) notes.Add($"「{name}」没跑完过：时长是按步骤粗估的");
        foreach (var id in flow.DeviceIds)
        {
            switch (_flows.UsageOf(id).Mode)
            {
                case "turns":
                    job.TurnDevices.Add(id);
                    if (p != null)
                        foreach (var t in p.Turns.Where(t => t.Device == id))
                            job.Turns.Add((id, (long)t.Offset, (long)Math.Max(1, t.Length), t.Step));
                    break;
                case "shared": job.Shared.Add(id); job.Capacity[id] = _flows.UsageOf(id).Capacity; break;
                default: job.Exclusive.Add(id); break;
            }
        }
        return job;
    }

    // 没跑完过：固定的等待加起来，每条设备命令算 30 s，至少 5 min
    private static double RoughSeconds(FlowDefinition? flow)
    {
        if (flow == null) return 1800;
        double sum = 0;
        void Walk(IEnumerable<FlowNode> nodes, double times)
        {
            foreach (var n in nodes)
            {
                switch (n)
                {
                    case DeviceCommandNode: sum += 30 * times; break;
                    case WaitNode { Mode: WaitMode.Fixed } w when double.TryParse(w.Duration, System.Globalization.NumberStyles.Float, System.Globalization.CultureInfo.InvariantCulture, out var d):
                        sum += times * w.Unit switch { WaitTimeUnit.Milliseconds => d / 1000, WaitTimeUnit.Minutes => d * 60, WaitTimeUnit.Hours => d * 3600, _ => d };
                        break;
                    case WaitNode: sum += 300 * times; break;
                    case IfNode i: Walk(i.Then, times); Walk(i.Else, times); break;
                    case LoopNode l: Walk(l.Body, times * (int.TryParse(l.Count, out var c) ? Math.Max(1, c) : 3)); break;
                    case ParallelNode p: foreach (var b in p.Branches) Walk(b, times); break;
                    case HoldNode h: Walk(h.Body, times); break;
                    // 等样品到位：等人放，粗估 5 min
                    case SampleNode { Action: "wait" }: sum += 300 * times; break;
                }
            }
        }
        Walk(flow.Nodes, 1);
        return Math.Max(300, sum);
    }

    /// <summary>这个项目上次做完的那次：要多久、轮流用的设备在第几秒借了多久（「连着用」那一段算一整段）。缓存 5 min。</summary>
    private async Task<Profile?> ProfileAsync(string projectId, FlowDefinition flow, bool? simulation, CancellationToken ct)
    {
        var now = _time.GetLocalNow();
        var key = $"{projectId}|{simulation}";
        lock (_profiles)
            if (_profiles.TryGetValue(key, out var c) && now - c.At < TimeSpan.FromMinutes(5)) return c.Profile.FromHistory ? c.Profile : null;
        Profile? p = null;
        try
        {
            var page = await _history.Store.ListAsync(new HistoryStore.Query(ProjectId: projectId, State: "Completed"), 0, 20, ct).ConfigureAwait(false);
            var done = page.Items.Where(e => e.DurationSeconds is > 0 && (simulation == null || e.Simulation == simulation)).OrderByDescending(e => e.StartedAt).ToList();
            if (done.Count == 0) done = page.Items.Where(e => e.DurationSeconds is > 0).OrderByDescending(e => e.StartedAt).ToList();
            if (done.Count > 0)
            {
                var last = done[0];
                var mids = done.Take(5).Select(e => e.DurationSeconds!.Value).OrderBy(x => x).ToList();
                var seconds = mids[mids.Count / 2];
                var nodes = await _history.Store.NodesAsync(last.RunId, ct).ConfigureAwait(false);
                var holds = new Dictionary<string, HoldNode>(StringComparer.Ordinal);
                var inHold = new HashSet<string>(StringComparer.Ordinal);
                void Walk(IEnumerable<FlowNode> list, bool under)
                {
                    foreach (var n in list)
                    {
                        if (under) inHold.Add(n.NodeId);
                        switch (n)
                        {
                            case HoldNode h: holds[h.NodeId] = h; Walk(h.Body, true); break;
                            case IfNode i: Walk(i.Then, under); Walk(i.Else, under); break;
                            case LoopNode l: Walk(l.Body, under); break;
                            case ParallelNode par: foreach (var b in par.Branches) Walk(b, under); break;
                        }
                    }
                }
                Walk(flow.Nodes, false);
                var turns = new List<(string, double, double, string)>();
                foreach (var n in nodes.Where(n => n.EndedAt != null))
                {
                    var off = (n.StartedAt - last.StartedAt).TotalSeconds;
                    var len = (n.EndedAt!.Value - n.StartedAt).TotalSeconds;
                    if (holds.TryGetValue(n.NodeId, out var h))
                        foreach (var d in h.DeviceIds) turns.Add((d, off, len, n.DisplayName));
                    else if (n.DeviceId != null && !inHold.Contains(n.NodeId))
                        turns.Add((n.DeviceId, off, len, n.DisplayName));
                }
                p = new Profile(seconds, turns, true);
            }
        }
        catch (Exception ex) when (ex is not OperationCanceledException)
        {
            _logger.LogDebug(ex, "读不到运行记录，排程先按粗估");
        }
        lock (_profiles) _profiles[key] = (now, p ?? new Profile(null, new(), false));
        return p;
    }

    // ================= 求解 =================

    /// <summary>排：先 CP-SAT，算不出来退回简单规则（照队列顺序，找最早不冲突的时间）。返回用的什么算的。</summary>
    internal static string Solve(List<Job> jobs, int maxRuns, TimeSpan limit)
    {
        Untangle(jobs);
        if (jobs.All(j => j.Fixed)) return "没有排着的";
        try
        {
            var sw = Stopwatch.StartNew();
            var horizon = jobs.Sum(j => j.Duration + j.Turns.Select(t => t.Offset + t.Length).DefaultIfEmpty(0).Max()) + 3600;
            var m = new CpModel();
            var starts = new Dictionary<Job, IntVar>();
            var intervals = new Dictionary<Job, IntervalVar>();
            foreach (var j in jobs)
            {
                var s = j.Fixed ? m.NewConstant(0) : m.NewIntVar(0, horizon, "s_" + j.Key);
                starts[j] = s;
                intervals[j] = m.NewFixedSizeIntervalVar(s, j.Duration, "i_" + j.Key);
            }
            // 同时最多跑几个
            // 已经在跑的比上限多（上限调小了、重启恢复）：上限按现在的算，不然无解
            var cap = m.AddCumulative(Math.Max(maxRuns, jobs.Count(j => j.Fixed)));
            foreach (var j in jobs) cap.AddDemand(intervals[j], 1);
            // 独占：整段不重叠；同时用：不超过名额；轮流用：借的那几段不重叠
            foreach (var g in jobs.SelectMany(j => j.Exclusive.Select(d => (d, j))).GroupBy(x => x.d))
                if (g.Count() > 1) m.AddNoOverlap(g.Select(x => intervals[x.j]));
            foreach (var g in jobs.SelectMany(j => j.Turns.Select(t => (t, j))).GroupBy(x => x.t.Device))
            {
                var list = g.Select(x => m.NewFixedSizeIntervalVar(starts[x.j] + x.t.Offset, Math.Max(1, x.t.Length), $"t_{x.j.Key}_{g.Key}")).ToList();
                if (list.Count > 1) m.AddNoOverlap(list);
            }
            foreach (var g in jobs.SelectMany(j => j.Shared.Select(d => (d, j))).GroupBy(x => x.d))
            {
                var c = m.AddCumulative(Math.Max(g.First().j.SharedCapacity(g.Key), g.Count(x => x.j.Fixed)));
                foreach (var x in g) c.AddDemand(intervals[x.j], 1);
            }
            // 队列：照顺序开始；等前一个做完的，等前面的（包括队列开始的、还在跑的）都结束
            var ordered = jobs.Where(j => j.QueueIndex >= 0).OrderBy(j => j.QueueIndex).ToList();
            for (var k = 1; k < ordered.Count; k++) m.Add(starts[ordered[k]] >= starts[ordered[k - 1]]);
            var queueRuns = jobs.Where(j => j.Fixed && j.FromQueue).ToList();
            for (var k = 0; k < ordered.Count; k++)
            {
                if (!ordered[k].AfterPrevious) continue;
                foreach (var before in ordered.Take(k).Concat(queueRuns))
                    m.Add(starts[ordered[k]] >= starts[before] + before.Duration);
            }
            // 目标：排着的都尽早做完（排在前面的权重大一点），整体也尽早
            var makespan = m.NewIntVar(0, horizon * 2, "makespan");
            foreach (var j in jobs) m.Add(makespan >= starts[j] + j.Duration);
            var terms = ordered.Select((j, k) => (LinearExpr)((starts[j] + j.Duration) * (ordered.Count - k + 1))).ToList();
            m.Minimize(LinearExpr.Sum(terms) + makespan * 2);

            var solver = new CpSolver { StringParameters = $"max_time_in_seconds:{limit.TotalSeconds.ToString(System.Globalization.CultureInfo.InvariantCulture)} num_workers:4" };
            var status = solver.Solve(m);
            if (status is CpSolverStatus.Optimal or CpSolverStatus.Feasible)
            {
                foreach (var j in jobs) j.Start = solver.Value(starts[j]);
                return $"OR-Tools CP-SAT · {(status == CpSolverStatus.Optimal ? "最优" : "可行（时间到了，用找到的最好的）")} · {sw.Elapsed.TotalSeconds:0.0} s";
            }
            Greedy(jobs, maxRuns);
            return $"简单规则（CP-SAT 没找到排法：{status}）";
        }
        catch (Exception ex) when (ex is DllNotFoundException or TypeInitializationException or BadImageFormatException or InvalidOperationException or EntryPointNotFoundException)
        {
            Greedy(jobs, maxRuns);
            return $"简单规则（OR-Tools 用不了：{ex.GetBaseException().Message}）";
        }
    }

    /// <summary>
    /// 在跑的几个按上次的时间点借同一台轮流用设备撞了（定死了挪不动，求解器会说无解）：实际上后借的会等，
    /// 所以把后面那段往后推到前面那段借完，这个实验预计做完也跟着往后推。
    /// </summary>
    internal static void Untangle(List<Job> jobs)
    {
        foreach (var g in jobs.Where(j => j.Fixed).SelectMany(j => j.Turns.Select((t, k) => (j, k))).GroupBy(x => x.j.Turns[x.k].Device))
        {
            long cursor = long.MinValue;
            foreach (var (j, k) in g.OrderBy(x => x.j.Turns[x.k].Offset).ThenBy(x => x.j.Turns[x.k].Length).ToList())
            {
                var t = j.Turns[k];
                if (t.Offset < cursor)
                {
                    var shift = cursor - t.Offset;
                    j.Turns[k] = (t.Device, cursor, t.Length, t.Step);
                    j.Duration += shift;
                    t = j.Turns[k];
                }
                cursor = Math.Max(cursor, t.Offset + t.Length);
            }
        }
    }

    /// <summary>简单规则：在跑的不动；排着的照队列顺序，一个一个找最早不冲突的时间（30 s 一格）。</summary>
    internal static void Greedy(List<Job> jobs, int maxRuns)
    {
        var placed = jobs.Where(j => j.Fixed).ToList();
        foreach (var j in placed) j.Start = 0;
        long prevStart = 0;
        var queueRuns = jobs.Where(j => j.Fixed && j.FromQueue).ToList();
        foreach (var j in jobs.Where(j => !j.Fixed).OrderBy(j => j.QueueIndex))
        {
            var t = prevStart;
            if (j.AfterPrevious)
                foreach (var b in placed.Where(p => p.QueueIndex >= 0).Concat(queueRuns)) t = Math.Max(t, b.Start + b.Duration);
            for (var guard = 0; guard < 100000 && !Fits(j, t, placed, maxRuns); guard++) t += 30;
            j.Start = t;
            prevStart = t;
            placed.Add(j);
        }
    }

    private static bool Fits(Job j, long t, List<Job> placed, int maxRuns)
    {
        bool Over(long a1, long a2, long b1, long b2) => a1 < b2 && b1 < a2;
        var overlapping = placed.Where(p => Over(t, t + j.Duration, p.Start, p.Start + p.Duration)).ToList();
        if (overlapping.Count >= maxRuns) return false;
        if (overlapping.Any(p => p.Exclusive.Intersect(j.Exclusive).Any())) return false;
        foreach (var d in j.Shared)
            if (overlapping.Count(p => p.Shared.Contains(d)) >= j.SharedCapacity(d)) return false;
        foreach (var mine in j.Turns)
            foreach (var p in placed)
                foreach (var other in p.Turns.Where(o => o.Device == mine.Device))
                    if (Over(t + mine.Offset, t + mine.Offset + mine.Length, p.Start + other.Offset, p.Start + other.Offset + other.Length)) return false;
        return true;
    }

    // ================= 给界面 =================

    private ScheduleDto ToDto(List<Job> jobs, DateTimeOffset now, string solver, List<string> notes)
    {
        DateTimeOffset At(long s) => now + TimeSpan.FromSeconds(s);
        var flows = jobs.Where(j => j.RunId != null).ToDictionary(j => j.Key, j => _flows.GetRunFlow(j.RunId!));
        var devices = jobs.SelectMany(j => j.Exclusive.Concat(j.Shared).Concat(j.Turns.Select(t => t.Device)).Concat(j.TurnDevices)).Distinct(StringComparer.Ordinal).ToList();
        string DevName(string id)
        {
            foreach (var f in flows.Values)
                if (f?.DeviceDisplayNames.TryGetValue(id, out var n) == true) return n;
            return id;
        }
        var rows = devices.Select(id => { var u = _flows.UsageOf(id); return new ScheduleDeviceDto(id, DevName(id), u.Mode, u.Capacity); })
            .OrderBy(d => d.Mode == "exclusive" ? 0 : d.Mode == "turns" ? 1 : 2).ThenBy(d => d.Name, StringComparer.Ordinal).ToList();

        var bars = new List<ScheduleBarDto>();
        foreach (var j in jobs)
        {
            var end = At(j.Start + j.Duration);
            foreach (var d in j.Exclusive.Concat(j.Shared))
            {
                var kind = j.Shared.Contains(d) ? "shared" : "exclusive";
                if (j.Fixed && j.StartedAt is { } from) bars.Add(new ScheduleBarDto(d, j.Key, kind, from, now, true, null));
                bars.Add(new ScheduleBarDto(d, j.Key, kind, At(j.Start), end, false, null));
            }
            foreach (var t in j.Turns) bars.Add(new ScheduleBarDto(t.Device, j.Key, "turns", At(j.Start + t.Offset), At(j.Start + t.Offset + t.Length), false, t.Step));
        }
        foreach (var u in _flows.Allocations().Where(u => u.Kind == "turns" && devices.Contains(u.DeviceId) && jobs.Any(j => j.RunId == u.RunId)))
            bars.Add(new ScheduleBarDto(u.DeviceId, "run:" + u.RunId, "turns", u.Since, now, true, u.Step));

        var dtoJobs = jobs.Select(j => new ScheduleJobDto(j.Key, j.Kind, j.Name, j.RunId, j.QueueItemId, j.State,
            j.Fixed && j.StartedAt is { } s ? s : At(j.Start), At(j.Start + j.Duration), j.Rough,
            j.Exclusive.Concat(j.Shared).Concat(j.Turns.Select(t => t.Device)).Concat(j.TurnDevices).Distinct(StringComparer.Ordinal).ToList(), j.Waiting)).ToList();

        // 和上一次比：推迟或提前 5 min 以上的
        var changes = new List<ScheduleChangeDto>();
        if (_current is { } prev)
            foreach (var j in dtoJobs.Where(j => j.State == "planned"))
                if (prev.Jobs.FirstOrDefault(p => p.Key == j.Key) is { } old && Math.Abs((j.Start - old.Start).TotalMinutes) >= 5)
                    changes.Add(new ScheduleChangeDto(j.Name, old.Start, j.Start, _why));
        if (changes.Count == 0 && _current is { } keep && now - keep.PlannedAt < TimeSpan.FromMinutes(10)) changes.AddRange(keep.Changes);   // 留一会儿给人看

        return new ScheduleDto(now, now, solver, dtoJobs, rows, bars, changes, notes.Distinct().ToList());
    }

    private static string Name(FlowDefinition? flow, string id) => flow?.DeviceDisplayNames.TryGetValue(id, out var n) == true ? n : id;
}
