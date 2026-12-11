using System.Globalization;
using System.Text.RegularExpressions;
using MaxChemical.Contracts;
using MaxChemical.Runtime.Core.Devices;
using MaxChemical.Runtime.Core.Flows;
using MaxChemical.Runtime.Core.Projects;
using MaxChemical.Runtime.Core.Queue;
using Microsoft.Extensions.Logging;

namespace MaxChemical.Runtime.Core.Materials;

/// <summary>
/// 一个流程预计要用多少原料：按流程里给泵设的流量 × 这个流量维持了多久算（2026-12-11 用户定的办法）。
///
/// 怎么算：顺着流程走一遍，记下每台设备每一路的流量什么时候设成了多少——
/// 设备命令里单位是流量（mL/min、L/h…）的参数就是「设流量」；名字里有「停」/ Stop 的命令把这台设备的流量都归零；流程走完也归零。
/// 时间：固定的等待按写的；设备命令当成立刻做完；等条件、等稳定、等样品到位不知道多久，按 5 min（和排程粗估一样）；
/// 重复按写的次数（次数是变量、按条件重复的按 3 遍）；「如果」两支取用得多的那一支；几路同时各走各的、时间取最长的一路。
/// 凡是用了「按 5 min」「按 3 遍」「取多的一支」的，结果标成粗估。流量写成变量、算式的算不出，说为什么。
///
/// 这是按流程写的数估的，不是量出来的：真跑起来泵的实际流量不一定等于设的。
/// </summary>
public static partial class FlowVolumes
{
    /// <summary>一台设备的一路（Channel：名字里的数字，「泵1流量」是 1；只有一路的设备是 null）。</summary>
    public readonly record struct Key(string DeviceId, int? Channel);

    public sealed record Volume(double Ml, bool Rough, string? Why);

    private const double UnknownWaitSeconds = 300;
    private const int UnknownLoops = 3;

    public static IReadOnlyDictionary<Key, Volume> Estimate(FlowDefinition flow, Func<string, string, DeviceCommandDto?> commandOf)
    {
        // Seq：流程里先后的顺序。同一时刻的「停」和「再设流量」（设备命令不算时间）要按写的先后来，不能只按时间排
        var events = new List<(double T, int Seq, Key Key, double? MlPerSec, string? Why)>();
        var stops = new List<(double T, int Seq, string DeviceId)>();
        var rough = false;
        var seq = 0;
        // 后台跑的（不等的几路、任一路做完就往下时没做完的那路、后台重复）主流程不等它，但它照样在用料：结束时间取所有这些里最晚的
        var lastEnd = 0.0;
        // 重复套重复、遍数很大的流程：走的步数有个上限，超过就说算不过来（不然要算很久、占很多内存）
        var budget = 300_000;

        double Walk(IReadOnlyList<FlowNode> nodes, double t)
        {
            foreach (var n in nodes)
            {
                if (--budget < 0) throw FlowRuntimeException.BadRequest("流程重复的遍数太多，算不过来");
                switch (n)
                {
                    case DeviceCommandNode d:
                    {
                        var cmd = commandOf(d.DeviceId, d.CommandName);
                        var sets = cmd?.Inputs.Any(p => MaterialService.FlowToMlPerSecond(1, p.Unit) != null) ?? false;
                        // 「停止」这类命令（自己不带流量参数的）：这台设备的流量归零。「设置停留时间」这种带「停」字但其实在设东西的不算
                        if (!sets && IsStop(d.CommandName)) { stops.Add((t, seq++, d.DeviceId)); break; }
                        if (cmd == null)
                        {
                            // 不知道这条命令有哪些参数（驱动没装、命令改名了）：这台设备的用量算不出，不能当成「不用」
                            events.Add((t, seq++, new Key(d.DeviceId, null), null, $"读不到「{d.DisplayName}」这条命令的说明（驱动没装？），算不出"));
                            break;
                        }
                        foreach (var p in cmd.Inputs)
                        {
                            if (MaterialService.FlowToMlPerSecond(1, p.Unit) is not { } perUnit) continue;   // 不是流量
                            var key = new Key(d.DeviceId, ChannelOf(d.CommandName + " " + p.Label + " " + p.Name));
                            var raw = d.Parameters.TryGetValue(p.Name, out var v) && !string.IsNullOrWhiteSpace(v) ? v : p.Default;
                            if (double.TryParse(raw, NumberStyles.Float, CultureInfo.InvariantCulture, out var x) && double.IsFinite(x))
                                events.Add((t, seq++, key, Math.Max(0, x) * perUnit, null));
                            else
                                events.Add((t, seq++, key, null, $"「{d.DisplayName}」的{(p.Label is { Length: > 0 } l ? l : p.Name)}写的不是一个数（{raw}），算不出"));
                        }
                        break;
                    }
                    case WaitNode { Mode: WaitMode.Fixed } w when double.TryParse(w.Duration, NumberStyles.Float, CultureInfo.InvariantCulture, out var dur) && double.IsFinite(dur) && dur >= 0 && dur < 1e9:
                        t += dur * w.Unit switch { WaitTimeUnit.Milliseconds => 0.001, WaitTimeUnit.Minutes => 60, WaitTimeUnit.Hours => 3600, _ => 1 };
                        break;
                    case WaitNode:
                        rough = true;
                        t += UnknownWaitSeconds;
                        break;
                    case SampleNode { Action: "wait" }:
                        rough = true;
                        t += UnknownWaitSeconds;
                        break;
                    case LoopNode l:
                    {
                        int count;
                        if (l.Table is { } table) count = Math.Max(1, table.Rows.Count);
                        else if (l.Mode == LoopMode.FixedCount && int.TryParse(l.Count, NumberStyles.Integer, CultureInfo.InvariantCulture, out var c) && c > 0) count = c;
                        else { count = UnknownLoops; rough = true; }
                        count = Math.Min(count, 10_000);
                        var lt = t;
                        for (var i = 0; i < count; i++)
                        {
                            lt = Walk(l.Body, lt);
                            if (i < count - 1) lt += l.IntervalMs / 1000.0;
                        }
                        lastEnd = Math.Max(lastEnd, lt);
                        if (!l.RunInBackground) t = lt;   // 后台重复：主流程不等它，接着往下走
                        break;
                    }
                    case IfNode f:
                    {
                        // 两支不知道走哪支：各算一遍，留下用得多的那一支（按这一支里设的流量 × 到这一支结束的时间粗比；一样多留时间长的）
                        rough = true;
                        var mark = (events.Count, stops.Count);
                        var a = Walk(f.Then, t);
                        var thenEvents = events.Skip(mark.Item1).ToList();
                        var thenStops = stops.Skip(mark.Item2).ToList();
                        double Score(IEnumerable<(double T, int Seq, Key Key, double? MlPerSec, string? Why)> es, double end) =>
                            es.Sum(e => e.MlPerSec is { } r ? r * Math.Max(1, end - e.T) : 1e-9);   // 算不出的也算「用了」，别被没设流量的那支盖掉
                        var scoreA = Score(thenEvents, a);
                        events.RemoveRange(mark.Item1, events.Count - mark.Item1);
                        stops.RemoveRange(mark.Item2, stops.Count - mark.Item2);
                        var b = Walk(f.Else, t);
                        var scoreB = Score(events.Skip(mark.Item1), b);
                        if (scoreA > scoreB || (scoreA == scoreB && a >= b))
                        {
                            events.RemoveRange(mark.Item1, events.Count - mark.Item1);
                            stops.RemoveRange(mark.Item2, stops.Count - mark.Item2);
                            events.AddRange(thenEvents);
                            stops.AddRange(thenStops);
                        }
                        t = Math.Max(a, b);
                        break;
                    }
                    case ParallelNode p:
                    {
                        var ends = p.Branches.Select(b => Walk(b, t)).ToList();
                        if (ends.Count > 0)
                        {
                            lastEnd = Math.Max(lastEnd, ends.Max());
                            if (p.Wait != ParallelWaitStrategy.NoWait) t = p.Wait == ParallelWaitStrategy.WaitAny ? ends.Min() : ends.Max();
                        }
                        break;
                    }
                    case HoldNode h:
                        t = Walk(h.Body, t);
                        break;
                }
            }
            return t;
        }

        var end = Math.Max(Walk(flow.Nodes, 0), lastEnd);
        // 几路同时里的事件时间不是按先后加进来的：排一下再积分
        var result = new Dictionary<Key, Volume>();
        foreach (var group in events.GroupBy(e => e.Key))
        {
            var timeline = group.Select(e => (e.T, e.Seq, Rate: e.MlPerSec, e.Why))
                .Concat(stops.Where(s => s.DeviceId == group.Key.DeviceId).Select(s => (s.T, s.Seq, Rate: (double?)0, Why: (string?)null)))
                .OrderBy(e => e.T).ThenBy(e => e.Seq).ToList();
            double ml = 0, rate = 0;
            var at = 0.0;
            string? why = null;
            foreach (var e in timeline)
            {
                ml += rate * Math.Max(0, e.T - at);
                at = e.T;
                if (e.Rate is { } r) rate = r;
                else { why ??= e.Why; rate = 0; }
            }
            ml += rate * Math.Max(0, end - at);
            if (!double.IsFinite(ml)) { ml = 0; why ??= "流程里的时间或流量大得不像话，算不出"; }
            result[group.Key] = new Volume(ml, rough, why);
        }
        return result;
    }

    /// <summary>名字里有「停」/ Stop：把这台设备的流量当成归零。「暂停」也算。</summary>
    public static bool IsStop(string commandName) =>
        commandName.Contains('停') || commandName.Contains("stop", StringComparison.OrdinalIgnoreCase);

    /// <summary>名字里的第一个数字当成第几路（「设置泵2流量」→ 2）；没有数字是 null。</summary>
    public static int? ChannelOf(string text) =>
        Digits().Match(text) is { Success: true } m && int.TryParse(m.Value, NumberStyles.None, CultureInfo.InvariantCulture, out var n) ? n : null;

    [GeneratedRegex(@"\d+")]
    private static partial Regex Digits();

    /// <summary>
    /// 一种按泵流量扣的原料在这个流程里要用多少。tagLabel：它的流量读数叫什么（用来认是第几路）。
    /// 这台设备在流程里没设过流量：0（不用它）。有几路、对不上是哪一路：算不出，说为什么。
    /// </summary>
    public static Volume For(MaterialDto m, string? tagLabel, IReadOnlyDictionary<Key, Volume> volumes)
    {
        var mine = volumes.Where(v => v.Key.DeviceId == m.DeviceId).ToList();
        if (mine.Count == 0) return new Volume(0, false, null);
        var tagName = m.Tag != null && m.DeviceId != null && m.Tag.StartsWith(m.DeviceId + ".", StringComparison.Ordinal) ? m.Tag[(m.DeviceId.Length + 1)..] : m.Tag ?? "";
        var channel = ChannelOf(tagName) ?? ChannelOf(tagLabel ?? "");
        var hit = mine.Where(v => v.Key.Channel == channel).Select(v => (Volume?)v.Value).FirstOrDefault();
        if (hit != null) return hit;
        // 两边有一边没写第几路（读数叫「流量」、命令叫「设置泵1流量」，或者反过来），而且流程里只设过一路：就是它
        if (mine.Count == 1 && (channel == null || mine[0].Key.Channel == null)) return mine[0].Value;
        // 原料是第 2 路的，流程只设了第 1 路：这个流程不用它
        if (channel != null && mine.All(v => v.Key.Channel != null)) return new Volume(0, false, null);
        return new Volume(0, true, "这台设备在流程里设了几路流量，对不上这个原料是哪一路（读数的名字里没有第几路）");
    }
}

/// <summary>排着的每个流程要用多少原料、够不够跑完整个队列（画板 Helm-Queue「原料够不够跑完整个队列」、Helm-Materials「队列要 / 够吗」）。</summary>
public sealed class MaterialNeedService
{
    private readonly MaterialService _materials;
    private readonly RunQueueService _queue;
    private readonly ProjectDeployer _deployer;
    private readonly FlowRuntime _flows;
    private readonly DevicePluginCatalog? _catalog;
    private readonly Tags.TagStore _tags;
    private readonly TimeProvider _time;
    private readonly ILogger<MaterialNeedService> _logger;
    private readonly object _gate = new();
    private readonly Dictionary<string, (DateTimeOffset At, IReadOnlyDictionary<FlowVolumes.Key, FlowVolumes.Volume>? Volumes, string? Why)> _cache = new();

    public MaterialNeedService(MaterialService materials, RunQueueService queue, ProjectDeployer deployer, FlowRuntime flows, DevicePluginCatalog? catalog,
        Tags.TagStore tags, TimeProvider time, ILogger<MaterialNeedService> logger)
    {
        _materials = materials;
        _queue = queue;
        _deployer = deployer;
        _flows = flows;
        _catalog = catalog;
        _tags = tags;
        _time = time;
        _logger = logger;
    }

    /// <summary>测试里换掉「这条命令有哪些参数」的来源（不用真的装驱动）。</summary>
    public Func<string, string, DeviceCommandDto?>? CommandLookup { get; set; }

    public MaterialNeedsDto Get()
    {
        var now = _time.GetLocalNow();
        var queue = _queue.Get();
        var materials = _materials.Get().Items;
        // 还没跑的：排着的；在跑的那个按整个流程算（跑了一部分，剩下要的只会更少——偏保守）
        var waiting = queue.Items.Where(i => i.Status is "Waiting" or "Starting" or "Running" && i.Kind != "rinse").ToList();
        var items = new List<QueueNeedDto>();
        var left = materials.Where(m => m.Track == "flow").ToDictionary(m => m.Id, m => m.Amount);
        var outlook = materials.Where(m => m.Track == "flow").ToDictionary(m => m.Id, m => new Acc());
        // 第几个：和排队页每一行前面的编号一样数（做完的、出错的也占一个号，冲洗不算）
        var rowOf = queue.Items.Where(i => i.Kind != "rinse").Select((i, k) => (i.Id, N: k + 1)).ToDictionary(x => x.Id, x => x.N);
        var first = true;
        foreach (var item in waiting)
        {
            var index = rowOf.GetValueOrDefault(item.Id);
            // 换下一个之前要冲洗管路的：除了第一个，每个前面先算一次冲洗用的
            if (!first && !string.IsNullOrEmpty(queue.RinseProjectId))
            {
                var (rinse, rinseWhy) = VolumesOf(queue.RinseProjectId!, now);
                foreach (var m in materials.Where(m => m.Track == "flow"))
                {
                    var acc = outlook[m.Id];
                    if (rinse == null) { acc.Why ??= $"冲洗流程：{rinseWhy}"; acc.Unknown = true; continue; }
                    var v = FlowVolumes.For(m, m.Tag == null ? null : _tags.Get(m.Tag)?.DisplayName, rinse);
                    if (v.Why != null) { acc.Why ??= $"冲洗流程：{v.Why}"; acc.Unknown = true; continue; }
                    if (v.Ml <= 0) continue;
                    acc.Need += v.Ml;
                    acc.Rough |= v.Rough;
                    left[m.Id] -= v.Ml;
                    if (left[m.Id] < -0.05 && acc.ShortAtItemId == null) { acc.ShortAtItemId = item.Id; acc.ShortAtIndex = index; acc.ShortAtName = item.ProjectName; }
                }
            }
            first = false;
            var (volumes, why) = VolumesOf(item.ProjectId, now);
            // DOE 的下一次：参数轮到时才定，流量要是变量之一，这里按流程里写的数算的就不准——标成粗估
            var doe = item.Kind == "doe";
            var needs = new List<MaterialNeedDto>();
            foreach (var m in materials.Where(m => m.Track == "flow"))
            {
                var acc = outlook[m.Id];
                if (volumes == null) { acc.Why ??= why; acc.Unknown = true; continue; }
                var v = FlowVolumes.For(m, m.Tag == null ? null : _tags.Get(m.Tag)?.DisplayName, volumes);
                if (v.Why != null) { acc.Why ??= $"「{item.ProjectName}」：{v.Why}"; acc.Unknown = true; needs.Add(new MaterialNeedDto(m.Id, null, m.Unit, v.Why, true)); continue; }
                if (v.Ml <= 0) continue;
                needs.Add(new MaterialNeedDto(m.Id, Math.Round(v.Ml, 1), m.Unit, null, v.Rough || doe));
                acc.Need += v.Ml;
                acc.Rough |= v.Rough || doe;
                left[m.Id] -= v.Ml;
                if (left[m.Id] < -0.05 && acc.ShortAtItemId == null) { acc.ShortAtItemId = item.Id; acc.ShortAtIndex = index; acc.ShortAtName = item.ProjectName; }
            }
            items.Add(new QueueNeedDto(item.Id, item.ProjectId, needs, volumes == null ? why : null));
        }
        var list = materials.Where(m => m.Track == "flow").Select(m =>
        {
            var a = outlook[m.Id];
            return new MaterialOutlookDto(m.Id, m.Amount, Math.Round(a.Need, 1), m.Unit, a.ShortAtItemId == null, a.ShortAtItemId, a.ShortAtIndex, a.ShortAtName, a.Unknown ? a.Why : null, a.Rough);
        }).ToList();
        return new MaterialNeedsDto(items, list, waiting.Count, now);
    }

    private sealed class Acc
    {
        public double Need;
        public bool Rough, Unknown;
        public string? Why, ShortAtItemId, ShortAtName;
        public int? ShortAtIndex;
    }

    /// <summary>一个项目的流程要走多少液（缓存 30 s：流程改了、发布了新版，半分钟内跟上）。编译不了的返回原因。</summary>
    private (IReadOnlyDictionary<FlowVolumes.Key, FlowVolumes.Volume>? Volumes, string? Why) VolumesOf(string projectId, DateTimeOffset now)
    {
        lock (_gate)
            if (_cache.TryGetValue(projectId, out var c) && now - c.At < TimeSpan.FromSeconds(30)) return (c.Volumes, c.Why);
        IReadOnlyDictionary<FlowVolumes.Key, FlowVolumes.Volume>? volumes = null;
        string? why = null;
        try
        {
            var archive = _deployer.ArchiveOf(projectId);
            var flow = _flows.Probe(archive);
            if (flow == null) why = "流程编译不了（流程有错，或者用到的设备现在没部署），算不出";
            else
            {
                var types = new Dictionary<string, string?>(StringComparer.Ordinal);
                foreach (var d in archive.Devices) types[d.Id] = d.TypeName;
                DeviceCommandDto? CommandOf(string deviceId, string command)
                {
                    if (CommandLookup != null) return CommandLookup(deviceId, command);
                    if (_catalog == null || !types.TryGetValue(deviceId, out var type) || type == null) return null;
                    return _catalog.TryGetType(type, out var entry) ? entry.Commands().FirstOrDefault(c => c.Name == command) : null;
                }
                volumes = FlowVolumes.Estimate(flow, CommandOf);
            }
        }
        catch (FlowRuntimeException ex) { why = ex.Message; }
        catch (Exception ex) when (ex is not OutOfMemoryException)
        {
            // 一个项目读不了、算不了，别让整页的「够不够」都出不来
            _logger.LogWarning(ex, "算项目 {Project} 要用多少原料出错", projectId);
            why = "项目读不了，算不出";
        }
        lock (_gate) _cache[projectId] = (now, volumes, why);
        return (volumes, why);
    }
}
