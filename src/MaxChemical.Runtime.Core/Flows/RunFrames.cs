using System.Globalization;

namespace MaxChemical.Runtime.Core.Flows;

/// <summary>
/// 运行位置（检查点里存的就是这些，架构 4.4.7）。
///
/// 路径：顶层第 i 个节点是 "i"；If 的分支是 "{节点路径}/then"、"/else"；循环第 n 次的循环体是 "/i{n}"；
/// 并行第 k 个分支是 "/b{k}"；容器里的第 j 个节点在后面接 "/j"。例如 "3/i2/1"：顶层第 4 个节点（循环）第 3 次的第 2 个节点。
///
/// 四种帧：
/// Sequence —— 一串节点正在执行，Index 是正在执行（或下一个要执行）的位置；
/// Node     —— 一个节点正在执行（等待节点还记着倒计时到点时间和阶段）；
/// Loop     —— 循环正在执行，Iteration 是第几次；
/// Parallel —— 并行节点的分支还没全做完，记着哪些分支已经完成（「不等待」的分支在后台跑完前这个帧一直在）。
/// </summary>
public enum FrameKind { Sequence, Node, Loop, Parallel }

public sealed class RunFrame
{
    public RunFrame(FrameKind kind, string path, string? nodeId, string? displayName, bool background, DateTimeOffset startedAt)
    {
        Kind = kind;
        Path = path;
        NodeId = nodeId;
        DisplayName = displayName;
        Background = background;
        StartedAt = startedAt;
    }

    public FrameKind Kind { get; }
    public string Path { get; }
    public string? NodeId { get; }
    public string? DisplayName { get; }
    public bool Background { get; }
    public DateTimeOffset StartedAt { get; }

    // 下面几个字段在 RunFrames 的锁里改
    public int Index { get; internal set; }
    public int Iteration { get; internal set; }
    public HashSet<int> CompletedBranches { get; } = new();
    public DateTimeOffset? WaitDeadline { get; internal set; }
    /// <summary>
    /// Node 帧："done" 表示节点本身已经做完（设备命令已返回 / 容器的子序列已做完），只差把位置推到下一个；
    /// 等待节点还用 "stability" / "dwell" 记阶段。Loop 帧："bodydone" 表示这一次的循环体已经做完。
    /// 续跑时 "done" 的节点不再执行（只拉起它下面的后台分支）。
    /// </summary>
    public string? Phase { get; internal set; }

    public const string Done = "done";
    public const string BodyDone = "bodydone";

    public string Key => KeyOf(Kind, Path);
    public static string KeyOf(FrameKind kind, string path) => kind + ":" + path;

    public FrameCheckpoint ToCheckpoint() => new(Kind, Path, NodeId, DisplayName, Background, StartedAt, Index, Iteration,
        CompletedBranches.Count > 0 ? CompletedBranches.OrderBy(b => b).ToList() : null, WaitDeadline, Phase);
}

/// <summary>一次运行当前所有的帧。所有修改和快照都在一把锁里，检查点看到的总是一致的状态。</summary>
public sealed class RunFrames
{
    private readonly object _lock = new();
    private readonly Dictionary<string, RunFrame> _frames = new(StringComparer.Ordinal);
    private readonly Action _changed;

    public RunFrames(Action changed) => _changed = changed;

    public RunFrame Begin(FrameKind kind, string path, string? nodeId, string? displayName, bool background, DateTimeOffset now, Action<RunFrame>? init = null)
    {
        var f = new RunFrame(kind, path, nodeId, displayName, background, now);
        lock (_lock)
        {
            init?.Invoke(f);
            _frames[f.Key] = f;
        }
        _changed();
        return f;
    }

    public void Update(RunFrame frame, Action<RunFrame> change)
    {
        lock (_lock) change(frame);
        _changed();
    }

    /// <summary>结束一个帧；同时（在同一把锁里）改另一个帧，比如节点做完时把所在序列的位置推到下一个。</summary>
    public void End(RunFrame frame, RunFrame? other = null, Action<RunFrame>? changeOther = null)
    {
        lock (_lock)
        {
            if (_frames.TryGetValue(frame.Key, out var cur) && ReferenceEquals(cur, frame)) _frames.Remove(frame.Key);
            if (other != null && changeOther != null) changeOther(other);
        }
        _changed();
    }

    public List<FrameCheckpoint> Snapshot()
    {
        lock (_lock) return _frames.Values.OrderBy(f => f.Path, StringComparer.Ordinal).ThenBy(f => f.Kind).Select(f => f.ToCheckpoint()).ToList();
    }

    /// <summary>正在执行的节点（最里层的），给界面显示「现在在做什么」。</summary>
    public List<RunFrame> ActiveNodes()
    {
        lock (_lock)
        {
            var nodes = _frames.Values.Where(f => f.Kind == FrameKind.Node).ToList();
            return nodes.Where(n => !nodes.Any(o => o.Path.StartsWith(n.Path + "/", StringComparison.Ordinal)))
                .OrderBy(n => n.Path, StringComparer.Ordinal).ToList();
        }
    }
}

public sealed record FrameCheckpoint(
    FrameKind Kind, string Path, string? NodeId, string? DisplayName, bool Background, DateTimeOffset StartedAt,
    int Index, int Iteration, List<int>? CompletedBranches, DateTimeOffset? WaitDeadline, string? Phase);

public enum ResumeMode
{
    // 从中断的节点续跑：正在执行的节点重新执行（等待节点只等剩下的时间）
    AtNode,
    // 从下一个节点续跑：正在执行的节点跳过
    NextNode,
}

/// <summary>按检查点续跑时用：执行器进入一个容器时问它「这里面上次做到哪了」。</summary>
public sealed class ResumePlan
{
    private readonly Dictionary<string, FrameCheckpoint> _frames;

    public ResumePlan(IEnumerable<FrameCheckpoint> frames, ResumeMode mode)
    {
        _frames = frames.GroupBy(f => RunFrame.KeyOf(f.Kind, f.Path)).ToDictionary(g => g.Key, g => g.First(), StringComparer.Ordinal);
        Mode = mode;
    }

    public ResumeMode Mode { get; }

    public FrameCheckpoint? Get(FrameKind kind, string path) => _frames.TryGetValue(RunFrame.KeyOf(kind, path), out var f) ? f : null;

    /// <summary>这个路径（含它自己）下面有没有上次没做完的东西。</summary>
    public bool HasAt(string path) => _frames.Values.Any(f => f.Path == path || f.Path.StartsWith(path + "/", StringComparison.Ordinal));

    /// <summary>序列 prefix 下面哪些位置上次还在执行（含后台的）。</summary>
    public SortedSet<int> ChildIndexes(string prefix)
    {
        var set = new SortedSet<int>();
        var start = prefix.Length == 0 ? "" : prefix + "/";
        foreach (var f in _frames.Values)
        {
            if (f.Path.Length <= start.Length || !f.Path.StartsWith(start, StringComparison.Ordinal)) continue;
            var rest = f.Path[start.Length..];
            var seg = rest.Split('/')[0];
            if (int.TryParse(seg, NumberStyles.None, CultureInfo.InvariantCulture, out var i)) set.Add(i);
        }
        return set;
    }

    /// <summary>循环 path 下面检查点里出现过的所有次数（路径 "/i{n}"）。旧的几次下面可能还有没跑完的后台分支。</summary>
    public SortedSet<int> IterationsUnder(string loopPath)
    {
        var start = loopPath + "/i";
        var set = new SortedSet<int>();
        foreach (var f in _frames.Values)
        {
            if (!f.Path.StartsWith(start, StringComparison.Ordinal)) continue;
            var seg = f.Path[start.Length..].Split('/')[0];
            if (int.TryParse(seg, NumberStyles.None, CultureInfo.InvariantCulture, out var n)) set.Add(n);
        }
        return set;
    }
}
