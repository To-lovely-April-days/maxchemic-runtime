using MaxChemical.Contracts;
using MaxChemical.Runtime.Core.Flows;
using MaxChemical.Runtime.Core.Schedule;
using MaxChemical.Runtime.Tests.Support;
using static MaxChemical.Runtime.Tests.Support.Mcp;
using Job = MaxChemical.Runtime.Core.Schedule.SchedulePlanner.Job;

namespace MaxChemical.Runtime.Tests;

/// <summary>资源调度第 3 批：OR-Tools 排程（和退回的简单规则）、时间窗。</summary>
public class ScheduleTests
{
    private static Job Q(string key, int index, long seconds, bool after = false, string[]? excl = null, (string, long, long)[]? turns = null) => new()
    {
        Key = key, Kind = "queue", Name = key, State = "planned", QueueIndex = index, Duration = seconds, AfterPrevious = after,
        Exclusive = (excl ?? Array.Empty<string>()).ToList(),
        Turns = (turns ?? Array.Empty<(string, long, long)>()).Select(t => (t.Item1, t.Item2, t.Item3, "借")).ToList(),
    };

    private static Job Running(string key, long left, string[]? excl = null) => new()
    {
        Key = key, Kind = "run", Name = key, State = "running", Fixed = true, Duration = left, Exclusive = (excl ?? Array.Empty<string>()).ToList(),
    };

    public static IEnumerable<object[]> Ways() => new[] { new object[] { true }, new object[] { false } };

    private static string Plan(List<Job> jobs, int max, bool solver)
    {
        if (solver) return SchedulePlanner.Solve(jobs, max, TimeSpan.FromSeconds(2));
        SchedulePlanner.Greedy(jobs, max);
        return "简单规则";
    }

    [Theory]
    [MemberData(nameof(Ways))]
    public void Devices_that_clash_go_one_after_another_and_free_ones_run_together(bool solver)
    {
        var run = Running("r", 600, new[] { "reactor1" });
        var a = Q("a", 0, 1200, excl: new[] { "reactor1" });     // 要等 r 做完
        var b = Q("b", 1, 900, excl: new[] { "reactor2" });      // 设备空着：不用等 a 做完（照顺序开始，但能一起跑）
        var c = Q("c", 2, 300, after: true, excl: new[] { "reactor2" });
        var how = Plan(new List<Job> { run, a, b, c }, 4, solver);
        if (solver) Assert.StartsWith("OR-Tools CP-SAT", how);
        Assert.True(a.Start >= 600);
        Assert.True(b.Start >= a.Start);                         // 照队列顺序开始
        Assert.True(b.Start < a.Start + a.Duration);             // 和 a 一起跑
        Assert.True(c.Start >= a.Start + a.Duration && c.Start >= b.Start + b.Duration);   // 等前一个做完
    }

    [Theory]
    [MemberData(nameof(Ways))]
    public void Turns_are_staggered_and_the_run_limit_holds(bool solver)
    {
        // 两个都在开始后 60 s 借机械手 120 s：不能撞
        var a = Q("a", 0, 600, excl: new[] { "r1" }, turns: new[] { ("arm", 60L, 120L) });
        var b = Q("b", 1, 600, excl: new[] { "r2" }, turns: new[] { ("arm", 60L, 120L) });
        Plan(new List<Job> { a, b }, 4, solver);
        var (a1, a2) = (a.Start + 60, a.Start + 180);
        var (b1, b2) = (b.Start + 60, b.Start + 180);
        Assert.True(a2 <= b1 || b2 <= a1, $"机械手撞了：{a1}-{a2} / {b1}-{b2}");

        // 同时最多 1 个：一个一个来
        var x = Q("x", 0, 300, excl: new[] { "r1" });
        var y = Q("y", 1, 300, excl: new[] { "r2" });
        Plan(new List<Job> { x, y }, 1, solver);
        Assert.True(y.Start >= x.Start + x.Duration);
    }

    [Fact]
    public void Running_ones_that_would_borrow_at_the_same_time_are_untangled()
    {
        var a = Running("a", 600, new[] { "r1" });
        a.Turns.Add(("arm", 100, 60, "取样"));
        var b = Running("b", 600, new[] { "r2" });
        b.Turns.Add(("arm", 120, 60, "取样"));
        var c = Q("c", 0, 300, excl: new[] { "r3" }, turns: new[] { ("arm", 10L, 30L) });
        var how = SchedulePlanner.Solve(new List<Job> { a, b, c }, 4, TimeSpan.FromSeconds(2));
        Assert.StartsWith("OR-Tools CP-SAT", how);
        Assert.Equal(160, b.Turns[0].Offset);   // b 等 a 借完
        Assert.Equal(640, b.Duration);
    }

    // ---- 时间窗 ----

    private static Harness New()
    {
        var h = new Harness();
        h.Devices.Add("pump1").Command("Sample").Command("Inject");
        return h;
    }

    private static Dictionary<string, object?> Windowed(Dictionary<string, object?> node, string after, double? min, double? max, string onMiss)
    {
        node.Exec("WindowAfter", after);
        if (min != null) node.Exec("WindowMinMinutes", min.Value.ToString(System.Globalization.CultureInfo.InvariantCulture));
        if (max != null) node.Exec("WindowMaxMinutes", max.Value.ToString(System.Globalization.CultureInfo.InvariantCulture));
        return node.Exec("WindowOnMiss", onMiss);
    }

    [Fact]
    public async Task At_least_waits_and_at_most_follows_the_setting()
    {
        await using var h = New();
        // 取样后至少隔 1 min 才进样
        await h.DeployAsync(Project(new[] { "pump1" }, Dev("s", "pump1", "Sample"), Windowed(Dev("i", "pump1", "Inject"), "s", 1, null, "alarm")));
        await h.StartAsync();
        await Harness.Until(() => h.Devices.Devices["pump1"].Calls.Contains("Sample()"), "取样");
        await Task.Delay(100);
        Assert.DoesNotContain("Inject()", h.Devices.Devices["pump1"].Calls);
        h.Time.Advance(TimeSpan.FromMinutes(1.05));
        var run = await h.WaitEndAsync();
        Assert.Equal(FlowRunState.Completed, run.State);
        Assert.Contains("Inject()", h.Devices.Devices["pump1"].Calls);

        // 最多隔 1 min，中间等了 2 min：按出错处理
        await h.DeployAsync(Project(new[] { "pump1" }, Dev("s", "pump1", "Sample"), Wait("w", 2, "Minutes"),
            Windowed(Dev("i", "pump1", "Inject"), "s", null, 1, "error")));
        var r2 = await h.StartAsync();
        await h.WaitInteractionAsync(InteractionKind.Countdown);
        h.Time.Advance(TimeSpan.FromMinutes(2.1));
        await Harness.Until(() => h.Runtime.GetRun(r2.RunId)!.State == FlowRunState.Error, "超了时间窗出错");
        Assert.Contains("时间窗超了", h.Runtime.GetRun(r2.RunId)!.Error);
    }

    [Fact]
    public async Task Windows_must_start_from_an_earlier_step()
    {
        await using var h = New();
        var d = await h.DeployAsync(Project(new[] { "pump1" }, Windowed(Dev("i", "pump1", "Inject"), "s", null, 1, "alarm"), Dev("s", "pump1", "Sample")));
        Assert.Contains(d.Diagnostics, x => x.NodeId == "i" && x.Message.Contains("前面的步骤"));

        d = await h.DeployAsync(Project(new[] { "pump1" }, Logic("loop", "Loop", new() { ["LoopType"] = "FixedCount", ["LoopCount"] = "2" },
            Windowed(Dev("i", "pump1", "Inject"), "loop", null, 1, "alarm"))));
        Assert.Contains(d.Diagnostics, x => x.NodeId == "i" && x.Message.Contains("套着这一步"));

        // 别的分支里的那一步不一定做
        d = await h.DeployAsync(Project(new[] { "pump1" }, Logic("if", "If", new() { ["LeftOperand"] = "1", ["Operator"] = "Equal", ["RightOperand"] = "1" },
            Dev("s", "pump1", "Sample").Exec("BranchType", "True"), Windowed(Dev("i", "pump1", "Inject"), "s", null, 1, "alarm").Exec("BranchType", "False"))));
        Assert.Contains(d.Diagnostics, x => x.NodeId == "i" && x.Message.Contains("同一层或外面一层"));

        d = await h.DeployAsync(Project(new[] { "pump1" }, Dev("s", "pump1", "Sample"), Windowed(Dev("i", "pump1", "Inject"), "s", 5, 1, "alarm")));
        Assert.Contains(d.Diagnostics, x => x.Message.Contains("永远做不到"));
    }
}
