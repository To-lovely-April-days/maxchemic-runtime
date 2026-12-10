using System.Security.Cryptography;
using System.Text;
using System.Text.Json;
using MaxChemical.Contracts;
using MaxChemical.Runtime.Core.Flows;
using Microsoft.Extensions.Logging;

namespace MaxChemical.Runtime.Core.Projects;

/// <summary>
/// 流程审核和版本（画板 Helm-FlowSubmit / FlowPublish / FlowReturned / FlowReply / FlowDiff）。
/// 每个项目一个文件夹 Projects/.versions/{项目ID}/：发布过的版本 v{N}.mcp（发布时的存档原样）、提交审核时的存档 pending.mcp、
/// state.json（版本列表、在审核中的那次和来回）。项目文件本身是草稿；等审核时草稿锁住不能存。
/// </summary>
public sealed class FlowReviewStore
{
    private readonly ProjectStore _projects;
    private readonly TimeProvider _time;
    private readonly ILogger<FlowReviewStore> _logger;
    private readonly object _gate = new();

    public FlowReviewStore(ProjectStore projects, TimeProvider time, ILogger<FlowReviewStore> logger)
    {
        _projects = projects;
        _time = time;
        _logger = logger;
    }

    private sealed class State
    {
        public List<FlowVersionDto> Versions { get; set; } = new();
        public FlowReviewDto? Review { get; set; }
    }

    public sealed record Who(string Id, string Name, string Role);

    /// <summary>审核有了进展（提交、退回、发布）：项目 ID 和一句话。通知用；在锁里发出，接的人只能排个队，不能回头调这里。</summary>
    public event Action<string, string, IReadOnlyList<string>>? Happened;

    /// <param name="people">这件事和谁有关（账号 ID）：提交了 → 交给的审核人；退回、发布了 → 起草的人。</param>
    private void Tell(string id, string text, params string?[] people)
    {
        try { Happened?.Invoke(id, text, people.Where(p => !string.IsNullOrEmpty(p)).Select(p => p!).Distinct().ToList()); }
        catch (Exception ex) { _logger.LogWarning(ex, "审核通知没送出去"); }
    }

    // ================= 读 =================

    public IReadOnlyList<FlowVersionDto> Versions(string id)
    {
        lock (_gate) return Load(id).Versions.ToList();
    }

    public FlowReviewDto? Review(string id)
    {
        lock (_gate) return Load(id).Review;
    }

    /// <summary>草稿锁住了吗（在等审核）：返回给人看的原因，没锁返回 null。</summary>
    public string? LockedWhy(string id)
    {
        var r = Review(id);
        return r is { Status: "Pending" }
            ? $"v{r.Version} 在等{r.Reviewer ?? "人"}审核，草稿锁住了；要改先撤回"
            : null;
    }

    /// <summary>最新发布的版本：(版本号, 存档原文)；没发布过是 null。</summary>
    public (int Version, string Json)? Latest(string id)
    {
        lock (_gate)
        {
            var v = Load(id).Versions.LastOrDefault();
            if (v == null) return null;
            var path = Path.Combine(Folder(id), $"v{v.Version}.mcp");
            // 版本记录里有、存档却找不到：不能悄悄退回去用草稿
            if (!File.Exists(path)) throw new FlowRuntimeException(500, $"项目「{id}」v{v.Version} 的存档找不到了（{path}）");
            return (v.Version, File.ReadAllText(path, Encoding.UTF8));
        }
    }

    /// <summary>某个版本的存档原文；"draft" 是草稿（项目文件）。</summary>
    public string? Snapshot(string id, string which)
    {
        if (which == "draft") return _projects.Read(id);
        if (which == "pending") { var p = Path.Combine(Folder(id), "pending.mcp"); return File.Exists(p) ? File.ReadAllText(p, Encoding.UTF8) : null; }
        if (!which.StartsWith('v') || !int.TryParse(which[1..], out var n)) return null;
        var path = Path.Combine(Folder(id), $"v{n}.mcp");
        return File.Exists(path) ? File.ReadAllText(path, Encoding.UTF8) : null;
    }

    /// <summary>草稿和最新发布的版本比，改了哪几处（没发布过：一处「第一次发布」）。</summary>
    public IReadOnlyList<FlowChangeDto> DraftChanges(string id)
    {
        var draft = _projects.Read(id) ?? throw FlowRuntimeException.NotFound($"没有项目「{id}」");
        var latest = Latest(id);
        return Diff(latest?.Json, draft).Changes;
    }

    // ================= 改 =================

    /// <summary>存草稿（流程设计器、工艺画布的保存）：和提交审核用同一把锁，在等审核时不让存。</summary>
    public void SaveDraft(string id, string json)
    {
        lock (_gate)
        {
            if (Load(id).Review is { Status: "Pending" } r)
                throw FlowRuntimeException.Conflict($"v{r.Version} 在等{r.Reviewer ?? "人"}审核，草稿锁住了；要改先撤回");
            _projects.Save(id, json);
        }
    }

    /// <summary>提交审核（或者退回以后再提交）：自动比出改动、带上每处的为什么，存一份提交时的存档，草稿锁住。</summary>
    public FlowReviewDto Submit(string id, SubmitReviewRequest req, Who by, Who? reviewer, Func<string, FlowValidationDto> validate)
    {
        lock (_gate)
        {
            // 检查的、比较的、存下来等审核的是同一份
            var draft = _projects.Read(id) ?? throw FlowRuntimeException.NotFound($"没有项目「{id}」");
            if (!validate(draft).CanRun) throw FlowRuntimeException.BadRequest("草稿检查没通过，先改好再提交（流程设计器右上角能看到哪里不对）");
            var st = Load(id);
            if (st.Review is { Status: "Pending" }) throw FlowRuntimeException.Conflict($"v{st.Review.Version} 已经在等审核了");
            if (reviewer != null && reviewer.Id == by.Id) throw FlowRuntimeException.BadRequest("不能交给自己审核");
            var latest = st.Versions.LastOrDefault();
            var baseJson = latest != null ? Snapshot(id, $"v{latest.Version}") ?? throw new FlowRuntimeException(500, $"v{latest.Version} 的存档找不到了") : null;
            var changes = Diff(baseJson, draft).Changes;
            if (changes.Count == 0) throw FlowRuntimeException.BadRequest($"草稿和 v{latest!.Version} 一样，没有改动可以提交");
            var reasons = req.Reasons ?? new Dictionary<string, string>();
            // 再提交时，之前写过的为什么、审核人给的意见跟着同一处改动留着
            var before = st.Review?.Changes.ToDictionary(c => c.Id) ?? new Dictionary<string, FlowChangeDto>();
            changes = changes.Select(c =>
            {
                var reason = reasons.TryGetValue(c.Id, out var r) && !string.IsNullOrWhiteSpace(r) ? Cut(r.Trim(), 500) : before.GetValueOrDefault(c.Id)?.Reason;
                var old = before.GetValueOrDefault(c.Id);
                return c with { Reason = reason, Verdict = old?.Verdict, Comment = old?.Comment };
            }).ToList();
            var now = _time.GetLocalNow();
            var thread = (st.Review?.Thread ?? Array.Empty<ReviewMessageDto>()).ToList();
            thread.Add(new ReviewMessageDto(st.Review == null ? "submit" : "resubmit", by.Name, by.Role, now,
                st.Review == null ? $"提交 v{(latest?.Version ?? 0) + 1}，改了 {changes.Count} 处" : $"改好了，再提交（现在改了 {changes.Count} 处）", null, true));
            var review = new FlowReviewDto(id, (latest?.Version ?? 0) + 1, latest?.Version, "Pending", by.Name, by.Id, now,
                reviewer?.Name, reviewer?.Id, changes, thread, st.Review?.ReturnComment, st.Review?.ReturnedBy, st.Review?.ReturnedAt);
            Directory.CreateDirectory(Folder(id));
            WriteText(Path.Combine(Folder(id), "pending.mcp"), draft);
            st.Review = review;
            Save(id, st);
            Tell(id, $"v{review.Version} 等审核：{by.Name} 提交，改了 {changes.Count} 处" + (reviewer != null ? $"，交给{reviewer.Name}" : ""), reviewer?.Id);
            return review;
        }
    }

    /// <summary>
    /// 在最新发布的版本（没发布过就是草稿）上改一下、存成草稿、提交审核，一把锁里做完（DOE 写回用）：
    /// 在等审核、发布过而草稿里有别的没提交的改动、最新版本不是 expectedVersion（看的时候以后又发布过）都不做；
    /// 改完先检查，检查过了才存草稿，提交失败就把草稿换回去。patch 拿到底稿，返回改好的存档和每处改动的为什么。
    /// </summary>
    public FlowReviewDto PatchAndSubmit(string id, int? expectedVersion, Func<string, (string Json, string Reason)> patch, string? reviewerId, Who by, Who? reviewer,
        Func<string, FlowValidationDto> validate)
    {
        lock (_gate)
        {
            if (reviewer != null && reviewer.Id == by.Id) throw FlowRuntimeException.BadRequest("不能交给自己审核");
            var st = Load(id);
            if (st.Review is { Status: "Pending" } r) throw FlowRuntimeException.Conflict($"v{r.Version} 在等{r.Reviewer ?? "人"}审核：审核完再写回");
            var latest = Latest(id);
            if (latest?.Version != expectedVersion)
                throw FlowRuntimeException.Conflict($"流程刚发布了新版本（现在是 {(latest is { } l ? $"v{l.Version}" : "没发布过")}），重新打开看一下再写回");
            var draft = _projects.Read(id) ?? throw FlowRuntimeException.NotFound($"没有项目「{id}」");
            if (latest != null && Diff(latest.Value.Json, draft).Changes.Count > 0)
                throw FlowRuntimeException.Conflict("草稿里有别的没提交的改动：先提交或放弃，免得混在一起");
            var (json, reason) = patch(latest?.Json ?? draft);
            if (!validate(json).CanRun) throw FlowRuntimeException.BadRequest("改完以后流程检查没通过，没写回");
            var changes = Diff(latest?.Json, json).Changes;
            if (latest != null && changes.Count == 0) throw FlowRuntimeException.Conflict($"这组参数和 v{latest.Value.Version} 里的一样，不用写回");
            _projects.Save(id, json);
            try
            {
                return Submit(id, new SubmitReviewRequest(changes.ToDictionary(c => c.Id, _ => reason), reviewerId), by, reviewer, validate);
            }
            catch
            {
                _projects.Save(id, draft);   // 没提交成：草稿换回原来的
                throw;
            }
        }
    }

    /// <summary>撤回（提交的人或者管理员）：草稿解锁，这次审核作废。</summary>
    public FlowReviewDto Withdraw(string id, Who by, bool admin)
    {
        lock (_gate)
        {
            var st = Load(id);
            var r = st.Review ?? throw FlowRuntimeException.Conflict("现在没有在审核的版本");
            if (r.Status != "Pending") throw FlowRuntimeException.Conflict("已经退回了，草稿可以直接改");
            if (r.SubmittedById != by.Id && !admin) throw new FlowRuntimeException(403, $"只有提交的人（{r.SubmittedBy}）或者管理员能撤回");
            st.Review = null;
            Save(id, st);
            TryDelete(Path.Combine(Folder(id), "pending.mcp"));
            return r;
        }
    }

    /// <summary>退回：不能是提交的人；总的意见必填；一处一处给同意 / 要改。草稿解锁。</summary>
    public FlowReviewDto Return(string id, ReturnReviewRequest req, Who by)
    {
        var comment = req.Comment?.Trim() ?? "";
        if (comment.Length == 0) throw FlowRuntimeException.BadRequest("写一句为什么退回");
        lock (_gate)
        {
            var st = Load(id);
            var r = st.Review ?? throw FlowRuntimeException.Conflict("现在没有在审核的版本");
            if (r.Status != "Pending") throw FlowRuntimeException.Conflict("已经退回了");
            if (r.SubmittedById == by.Id) throw new FlowRuntimeException(403, "不能审核自己提交的版本");
            if (r.ReviewerId != null && r.ReviewerId != by.Id) throw new FlowRuntimeException(403, $"这次是交给{r.Reviewer}审核的");
            var verdicts = req.Verdicts ?? new Dictionary<string, ChangeVerdictDto>();
            foreach (var v in verdicts.Values)
                if (v.Verdict is not ("ok" or "change")) throw FlowRuntimeException.BadRequest("每处的意见只能是同意或要改");
            var changes = r.Changes.Select(c => verdicts.TryGetValue(c.Id, out var v)
                ? c with { Verdict = v.Verdict, Comment = string.IsNullOrWhiteSpace(v.Comment) ? null : Cut(v.Comment.Trim(), 500) }
                : c).ToList();
            var now = _time.GetLocalNow();
            var thread = r.Thread.ToList();
            thread.Add(new ReviewMessageDto("return", by.Name, by.Role, now, Cut(comment, 1000), null, true));
            foreach (var c in changes.Where(c => c.Verdict == "change" && c.Comment != null))
                thread.Add(new ReviewMessageDto("comment", by.Name, by.Role, now, c.Comment, c.Id, false));
            st.Review = r with { Status = "Returned", Changes = changes, Thread = thread, ReturnComment = Cut(comment, 1000), ReturnedBy = by.Name, ReturnedAt = now };
            Save(id, st);
            Tell(id, $"v{r.Version} 被{by.Name}退回：{Cut(comment, 80)}", r.SubmittedById);
            return st.Review;
        }
    }

    /// <summary>回复审核意见（不用签名）：记进这次审核的来回。</summary>
    public FlowReviewDto Reply(string id, ReviewReplyRequest req, Who by)
    {
        var text = req.Text?.Trim() ?? "";
        if (text.Length == 0) throw FlowRuntimeException.BadRequest("写点什么再发");
        if (text.Length > 2000) throw FlowRuntimeException.BadRequest("太长了（最多 2000 字）");
        lock (_gate)
        {
            var st = Load(id);
            var r = st.Review ?? throw FlowRuntimeException.Conflict("现在没有在审核的版本");
            if (req.ChangeId != null && r.Changes.All(c => c.Id != req.ChangeId)) throw FlowRuntimeException.BadRequest("没有这一处改动");
            var thread = r.Thread.ToList();
            thread.Add(new ReviewMessageDto("reply", by.Name, by.Role, _time.GetLocalNow(), text, req.ChangeId, false));
            st.Review = r with { Thread = thread };
            Save(id, st);
            return st.Review;
        }
    }

    /// <summary>批准并发布：不能是提交的人；把提交时的存档存成 v{N}；这次审核结束。</summary>
    public FlowVersionDto Publish(string id, Who by)
    {
        lock (_gate)
        {
            var st = Load(id);
            var r = st.Review ?? throw FlowRuntimeException.Conflict("现在没有在审核的版本");
            if (r.Status != "Pending") throw FlowRuntimeException.Conflict("退回了的版本不能发布，等起草的人改好再提交");
            if (r.SubmittedById == by.Id) throw new FlowRuntimeException(403, "起草的人不能自己批准：要另一个人审核");
            if (r.ReviewerId != null && r.ReviewerId != by.Id) throw new FlowRuntimeException(403, $"这次是交给{r.Reviewer}审核的");
            var pending = Path.Combine(Folder(id), "pending.mcp");
            if (!File.Exists(pending)) throw FlowRuntimeException.Conflict("找不到提交时的存档，请起草的人撤回后重新提交");
            var expected = (st.Versions.LastOrDefault()?.Version ?? 0) + 1;
            if (r.Version != expected) throw FlowRuntimeException.Conflict($"版本号对不上（要发布 v{r.Version}，最新的是 v{expected - 1}），请撤回后重新提交");
            // 版本记录还没写进去，同名文件只可能是上次发布到一半留下的：覆盖
            File.Copy(pending, Path.Combine(Folder(id), $"v{r.Version}.mcp"), overwrite: true);
            var v = new FlowVersionDto(r.Version, _time.GetLocalNow(), r.SubmittedBy, by.Name, r.Changes);
            st.Versions.Add(v);
            st.Review = null;
            Save(id, st);
            TryDelete(pending);
            Tell(id, $"v{r.Version} 发布了：{r.SubmittedBy} 起草，{by.Name} 批准", r.SubmittedById);
            _logger.LogInformation("项目 {Id} 发布 v{Version}：{Drafter} 起草，{Approver} 批准", id, r.Version, r.SubmittedBy, by.Name);
            return v;
        }
    }

    /// <summary>不要这次的改动了：草稿换回最新发布的版本；退回了的审核作废。</summary>
    public int Discard(string id, Who by, bool admin)
    {
        lock (_gate)
        {
            var st = Load(id);
            if (st.Review is { Status: "Pending" }) throw FlowRuntimeException.Conflict("在等审核，先撤回");
            if (st.Review is { } rv && rv.SubmittedById != by.Id && !admin)
                throw new FlowRuntimeException(403, $"这是{rv.SubmittedBy}提交、被退回的改动：只有他自己或者管理员能放弃");
            var latest = st.Versions.LastOrDefault() ?? throw FlowRuntimeException.Conflict("还没有发布过的版本，没有可以换回去的");
            var json = Snapshot(id, $"v{latest.Version}") ?? throw FlowRuntimeException.Conflict($"找不到 v{latest.Version} 的存档");
            _projects.Save(id, json);
            st.Review = null;
            Save(id, st);
            TryDelete(Path.Combine(Folder(id), "pending.mcp"));
            return latest.Version;
        }
    }

    // ================= 比较 =================

    private sealed record Flat(ArchiveNode Node, string? Parent, int Index, int Step, int Depth, string? Branch);

    /// <summary>两份存档一步一步比：左边旧（null = 没有），右边新。</summary>
    // 比较里显示中文原样（不转成 \uXXXX）：表、列名改了看得懂
    private static readonly JsonSerializerOptions Readable = new() { Encoder = System.Text.Encodings.Web.JavaScriptEncoder.UnsafeRelaxedJsonEscaping };

    public static (IReadOnlyList<FlowChangeDto> Changes, IReadOnlyList<DiffStepDto> Left, IReadOnlyList<DiffStepDto> Right) Diff(string? leftJson, string rightJson)
    {
        var right = ProjectArchive.Parse(rightJson);
        var rf = Flatten(right.Nodes);
        if (leftJson == null)
        {
            var first = new FlowChangeDto(Id("first", "", ""), "first", null, null, $"第一次发布：共 {rf.Count} 步", null, null, null);
            return (new[] { first }, Array.Empty<DiffStepDto>(), rf.Select(f => new DiffStepDto(f.Node.NodeId, f.Step, f.Depth, StepText(f.Node, right.DeviceDisplayNames), "added")).ToList());
        }
        var left = ProjectArchive.Parse(leftJson);
        var lf = Flatten(left.Nodes);
        // 节点 ID 重复的存档（手改过的）：按第一次出现的算，不让比较整个出错
        var lmap = lf.GroupBy(f => f.Node.NodeId).ToDictionary(g => g.Key, g => g.First());
        var rmap = rf.GroupBy(f => f.Node.NodeId).ToDictionary(g => g.Key, g => g.First());
        var changes = new List<FlowChangeDto>();
        var marks = new Dictionary<string, string>();

        var moved = Moved(lf, rf);
        foreach (var r in rf)
        {
            var n = r.Node;
            var at = $"第 {r.Step} 步「{n.DisplayName}」";
            if (!lmap.TryGetValue(n.NodeId, out var l))
            {
                var where = r.Parent != null && rmap.TryGetValue(r.Parent, out var p) ? $"在「{p.Node.DisplayName}」里" : "";
                changes.Add(new FlowChangeDto(Id("added", n.NodeId, ""), "added", n.NodeId, r.Step, $"第 {r.Step} 步 {where}加了「{n.DisplayName}」", null, null, null));
                marks[n.NodeId] = "added";
                continue;
            }
            var o = l.Node;
            var before = changes.Count;
            if (o.DisplayName != n.DisplayName)
                changes.Add(Change(n, r.Step, "name", $"第 {r.Step} 步 改名「{o.DisplayName}」→「{n.DisplayName}」"));
            var oc = Command(o);
            var nc = Command(n);
            if (oc != nc) changes.Add(Change(n, r.Step, "command", $"{at} 做的事 {oc} → {nc}"));
            foreach (var (k, a, b) in DictDiff(o.ParameterOverrides.ToDictionary(p => p.Key, p => (object?)p.Value), n.ParameterOverrides.ToDictionary(p => p.Key, p => (object?)p.Value)))
                changes.Add(Change(n, r.Step, "p:" + k, $"{at} {k} {a} → {b}"));
            foreach (var (k, a, b) in DictDiff(o.LogicProperties, n.LogicProperties))
                changes.Add(Change(n, r.Step, "l:" + k, $"{at} {k} {a} → {b}"));
            foreach (var (k, a, b) in DictDiff(Exec(o), Exec(n)))
                changes.Add(Change(n, r.Step, "e:" + k, $"{at} {k} {a} → {b}"));
            if (moved.Contains(n.NodeId))
                changes.Add(new FlowChangeDto(Id("moved", n.NodeId, ""), "moved", n.NodeId, r.Step, $"「{n.DisplayName}」挪了位置：第 {l.Step} 步 → 第 {r.Step} 步", null, null, null));
            if (changes.Count > before) marks[n.NodeId] = "changed";
        }
        foreach (var l in lf.Where(l => !rmap.ContainsKey(l.Node.NodeId)))
        {
            changes.Add(new FlowChangeDto(Id("removed", l.Node.NodeId, ""), "removed", l.Node.NodeId, l.Step, $"删了「{l.Node.DisplayName}」（原来第 {l.Step} 步）", null, null, null));
            marks[l.Node.NodeId] = "removed";
        }
        foreach (var (k, a, b) in DictDiff(left.FlowProperties, right.FlowProperties))
            changes.Add(new FlowChangeDto(Id("flow", "", k), "flow", null, null, $"流程设置 {k} {a} → {b}", null, null, null));
        var canvas = CanvasText(left.Canvas, right.Canvas);
        if (canvas != null) changes.Add(new FlowChangeDto(Id("canvas", "", ""), "canvas", null, null, canvas, null, null, null));

        var leftSteps = lf.Select(f => new DiffStepDto(f.Node.NodeId, f.Step, f.Depth, StepText(f.Node, left.DeviceDisplayNames),
            marks.TryGetValue(f.Node.NodeId, out var m) && m != "added" ? m : null)).ToList();
        var rightSteps = rf.Select(f => new DiffStepDto(f.Node.NodeId, f.Step, f.Depth, StepText(f.Node, right.DeviceDisplayNames),
            marks.TryGetValue(f.Node.NodeId, out var m) && m != "removed" ? m : null)).ToList();
        return (changes, leftSteps, rightSteps);
    }

    private static FlowChangeDto Change(ArchiveNode n, int step, string key, string text) =>
        new(Id("changed", n.NodeId, key), "changed", n.NodeId, step, text, null, null, null);

    /// <summary>每个节点是第几步（和流程设计器上一样的编号）。DOE 挑变量时用。</summary>
    public static IReadOnlyList<(ArchiveNode Node, int Step)> Steps(IReadOnlyList<ArchiveNode> nodes) => Flatten(nodes).Select(f => (f.Node, f.Step)).ToList();

    /// <summary>深度优先、和流程设计器上一样编号（第一步是第 1 步）；判断先「是」后「否」，同时做按第几路，循环按里面的顺序。</summary>
    private static List<Flat> Flatten(IReadOnlyList<ArchiveNode> nodes)
    {
        var list = new List<Flat>();
        var step = 0;
        void Walk(IReadOnlyList<ArchiveNode> seq, string? parent, int depth)
        {
            var ordered = seq.Select((n, i) => (n, i)).OrderBy(x => BranchRank(x.n)).ThenBy(x => x.i).Select(x => x.n).ToList();
            for (var i = 0; i < ordered.Count; i++)
            {
                var n = ordered[i];
                list.Add(new Flat(n, parent, i, ++step, depth, BranchOf(n)));
                Walk(n.Children, n.NodeId, depth + 1);
            }
        }
        Walk(nodes, null, 0);
        return list;
    }

    private static double BranchRank(ArchiveNode n)
    {
        var e = n.ExecutionProperties;
        if (e.TryGetValue("BranchType", out var bt)) return string.Equals(V(bt), "False", StringComparison.OrdinalIgnoreCase) ? 1 : 0;
        if (e.TryGetValue("BranchIndex", out var bi) && double.TryParse(V(bi), out var b)) return b;
        if (e.TryGetValue("LoopChildIndex", out var li) && double.TryParse(V(li), out var c)) return c / 1000.0;
        return 0;
    }

    private static string? BranchOf(ArchiveNode n)
    {
        var e = n.ExecutionProperties;
        return e.TryGetValue("BranchType", out var a) ? "t" + V(a) : e.TryGetValue("BranchIndex", out var b) ? "b" + V(b) : null;
    }

    /// <summary>挪了位置：换了上一层或分支；或者在同一层里，和两边都有的兄弟比顺序变了（最长不变的那串以外的算挪了）。</summary>
    private static HashSet<string> Moved(List<Flat> lf, List<Flat> rf)
    {
        var lmap = lf.GroupBy(f => f.Node.NodeId).ToDictionary(g => g.Key, g => g.First());
        var moved = new HashSet<string>();
        foreach (var r in rf)
            if (lmap.TryGetValue(r.Node.NodeId, out var l) && (l.Parent != r.Parent || l.Branch != r.Branch)) moved.Add(r.Node.NodeId);
        foreach (var g in rf.Where(r => lmap.ContainsKey(r.Node.NodeId) && !moved.Contains(r.Node.NodeId)).GroupBy(r => r.Parent))
        {
            var seq = g.OrderBy(r => r.Step).Select(r => (r.Node.NodeId, lmap[r.Node.NodeId].Step)).ToList();
            // 最长递增子序列以外的
            var keep = Lis(seq.Select(s => s.Step).ToList());
            for (var i = 0; i < seq.Count; i++) if (!keep.Contains(i)) moved.Add(seq[i].NodeId);
        }
        return moved;
    }

    private static HashSet<int> Lis(List<int> a)
    {
        var n = a.Count;
        var len = new int[n];
        var prev = new int[n];
        var best = -1;
        for (var i = 0; i < n; i++)
        {
            len[i] = 1;
            prev[i] = -1;
            for (var j = 0; j < i; j++)
                if (a[j] < a[i] && len[j] + 1 > len[i]) { len[i] = len[j] + 1; prev[i] = j; }
            if (best < 0 || len[i] > len[best]) best = i;
        }
        var keep = new HashSet<int>();
        for (var i = best; i >= 0; i = prev[i]) keep.Add(i);
        return keep;
    }

    private static readonly string[] Positional = { "BranchType", "BranchIndex", "LoopChildIndex" };

    private static IReadOnlyDictionary<string, object?> Exec(ArchiveNode n) =>
        n.ExecutionProperties.Where(p => !Positional.Contains(p.Key)).ToDictionary(p => p.Key, p => p.Value);

    private static IEnumerable<(string Key, string Before, string After)> DictDiff(IReadOnlyDictionary<string, object?> a, IReadOnlyDictionary<string, object?> b)
    {
        foreach (var k in a.Keys.Union(b.Keys).OrderBy(k => k, StringComparer.Ordinal))
        {
            var x = a.TryGetValue(k, out var av) ? V(av) : null;
            var y = b.TryGetValue(k, out var bv) ? V(bv) : null;
            if (x != y) yield return (k, Show(x), Show(y));
        }
    }

    private static string Show(string? v) => v == null ? "（没设）" : v.Length == 0 ? "（空）" : v.Length > 60 ? v[..60] + "…" : v;

    private static string? V(object? v) => v switch
    {
        null => null,
        JsonElement { ValueKind: JsonValueKind.String } e => e.GetString(),
        JsonElement { ValueKind: JsonValueKind.Null or JsonValueKind.Undefined } => null,
        JsonElement e => e.GetRawText(),
        string s => s,
        bool b => b ? "true" : "false",
        IFormattable f => f.ToString(null, System.Globalization.CultureInfo.InvariantCulture),
        _ => JsonSerializer.Serialize(v, Readable),
    };

    private static string Command(ArchiveNode n) =>
        n.DeviceCommandName != null ? $"{n.BoundDeviceName ?? n.BoundDeviceId} · {n.DeviceCommandName}" : n.LogicCommandName ?? n.LogicCommandType ?? "—";

    private static string StepText(ArchiveNode n, IReadOnlyDictionary<string, string> names) =>
        n.DeviceCommandName != null
            ? $"{n.DisplayName} · {(n.BoundDeviceId != null && names.TryGetValue(n.BoundDeviceId, out var dn) ? dn : n.BoundDeviceName ?? n.BoundDeviceId)}"
            : n.DisplayName;

    private static string? CanvasText(CanvasLayoutDto a, CanvasLayoutDto b)
    {
        var parts = new List<string>();
        if (a.Devices.Count != b.Devices.Count) parts.Add($"设备 {a.Devices.Count} 台 → {b.Devices.Count} 台");
        else if (!a.Devices.Select(d => d.Id).OrderBy(x => x).SequenceEqual(b.Devices.Select(d => d.Id).OrderBy(x => x))) parts.Add("换了设备");
        if (a.Pipes.Count != b.Pipes.Count) parts.Add($"管路 {a.Pipes.Count} 段 → {b.Pipes.Count} 段");
        if (parts.Count == 0)
        {
            var ja = JsonSerializer.Serialize(a, Readable);
            var jb = JsonSerializer.Serialize(b, Readable);
            if (ja != jb) parts.Add("设备或管路挪了位置、改了名字");
        }
        return parts.Count == 0 ? null : "工艺画布：" + string.Join("，", parts);
    }

    private static string Id(string kind, string node, string key) =>
        Convert.ToHexString(SHA256.HashData(Encoding.UTF8.GetBytes($"{kind}|{node}|{key}")))[..12].ToLowerInvariant();

    private static string Cut(string s, int max) => s.Length <= max ? s : s[..max];

    // ================= 文件 =================

    private string Folder(string id)
    {
        if (string.IsNullOrWhiteSpace(id) || id != Path.GetFileName(id) || id.StartsWith('.') || id.IndexOfAny(Path.GetInvalidFileNameChars()) >= 0)
            throw FlowRuntimeException.BadRequest("项目 ID 不对");
        return Path.Combine(_projects.Folder, ".versions", id);
    }

    private static readonly JsonSerializerOptions Json = new(JsonSerializerDefaults.Web) { WriteIndented = true, Encoder = System.Text.Encodings.Web.JavaScriptEncoder.UnsafeRelaxedJsonEscaping };

    private State Load(string id)
    {
        var path = Path.Combine(Folder(id), "state.json");
        if (!File.Exists(path)) return new State();
        try
        {
            return JsonSerializer.Deserialize<State>(File.ReadAllText(path, Encoding.UTF8), Json) ?? new State();
        }
        catch (JsonException ex)
        {
            // 坏了不能当成「没发布过」（那样部署会用草稿）：报错，要人看
            throw new FlowRuntimeException(500, $"项目「{id}」的版本记录读不了：{ex.Message}");
        }
    }

    private void Save(string id, State st)
    {
        Directory.CreateDirectory(Folder(id));
        WriteText(Path.Combine(Folder(id), "state.json"), JsonSerializer.Serialize(st, Json));
    }

    private static void WriteText(string path, string text)
    {
        var tmp = path + ".tmp";
        File.WriteAllText(tmp, text, Encoding.UTF8);
        File.Move(tmp, path, overwrite: true);
    }

    private static void TryDelete(string path)
    {
        try { File.Delete(path); } catch (IOException) { }
    }
}
