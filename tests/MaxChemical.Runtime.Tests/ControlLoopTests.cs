using System.Text.Json;
using System.Text.Json.Nodes;
using MaxChemical.Contracts;
using MaxChemical.Runtime.Core.Loops;
using MaxChemical.Runtime.Tests.Support;
using static MaxChemical.Runtime.Tests.Support.Mcp;

namespace MaxChemical.Runtime.Tests;

/// <summary>
/// 控制回路第 1 批（docs/architecture/控制回路设计.md）：用假设备把「开始调节 / 改目标 / 停止调节」和流程暂停、恢复、停止、完成、
/// 设备进安全态、回路自己出问题这几条路跑通。回路不起后台定时（ManualTicks），测试自己一下一下地叫。
/// </summary>
public class ControlLoopTests
{
    private const string Tag = "scale1.flow";

    private static Dictionary<string, object?> Loop(string onPause = "hold", double safe = 0, object? maxStep = null) => new()
    {
        ["Id"] = "feed", ["Name"] = "A 路进料流量", ["MeasureTag"] = Tag,
        ["OutputDeviceId"] = "pump1", ["OutputCommand"] = "SetSpeed", ["OutputParameter"] = "speed",
        ["Algorithm"] = "pid", ["Kp"] = 10.0, ["Ki"] = 0.0, ["Kd"] = 0.0,
        ["PeriodSeconds"] = 1.0, ["OutputMin"] = 0.0, ["OutputMax"] = 100.0, ["MaxStep"] = maxStep,
        ["SafeOutput"] = safe, ["OnPause"] = onPause,
    };

    private static string WithLoops(string project, params Dictionary<string, object?>[] loops)
    {
        var node = JsonNode.Parse(project)!;
        node["ControlLoops"] = JsonSerializer.SerializeToNode(loops);
        return node.ToJsonString();
    }

    private static Dictionary<string, object?> Start(string id, string target, string loop = "feed") => Logic(id, "RegulateStart", new() { ["LoopId"] = loop, ["Target"] = target });
    private static Dictionary<string, object?> Set(string id, string target) => Logic(id, "RegulateSet", new() { ["LoopId"] = "feed", ["Target"] = target });
    private static Dictionary<string, object?> Stop(string id) => Logic(id, "RegulateStop", new() { ["LoopId"] = "feed" });

    private static Harness NewHarness()
    {
        var h = new Harness();
        h.Devices.Add("pump1").Command("SetSpeed", null, "speed");
        h.Runtime.Loops.ManualTicks = true;
        return h;
    }

    private static string[] Calls(Harness h) => h.Devices.Devices["pump1"].Calls.ToArray();
    private static void Measure(Harness h, double value, TagQuality quality = TagQuality.Good) => h.Tags.Write(Tag, value, h.Time.GetLocalNow(), quality);

    [Fact]
    public void PID_输出顶住的时候积分不再往上长()
    {
        var pid = new PidAlgorithm(kp: 1, ki: 1, kd: 0, reverse: false);
        pid.Reset(0);
        Assert.Equal(10, pid.Step(10, 0, 0));           // 第一次只有比例
        pid.Applied(10);
        Assert.Equal(20, pid.Step(10, 0, 1));           // 过了 1 s：积分 10
        pid.Applied(5);                                  // 被限成 5：这 1 s 攒的不算
        Assert.Equal(20, pid.Step(10, 0, 1));           // 再过 1 s 还是 20，不是 30
        pid.Applied(5);
        Assert.Equal(20, pid.Step(10, 0, 1));           // 一直顶着也不会越积越大
        pid.Applied(20);                                 // 这次没被限：攒的算数
        Assert.Equal(30, pid.Step(10, 0, 1));
    }

    [Fact]
    public void PID_反作用_测量比目标高要加大输出()
    {
        var pid = new PidAlgorithm(kp: 2, ki: 0, kd: 0, reverse: true);
        pid.Reset(0);
        Assert.Equal(6, pid.Step(target: 20, measured: 23, dtSeconds: 0));
    }

    [Fact]
    public async Task 开始调节以后每个周期读测量_算_写设备_并把目标实际输出写进Tag()
    {
        await using var h = NewHarness();
        var deployed = await h.DeployAsync(WithLoops(Project(new[] { "pump1" }, Start("s", "5"), Wait("w", 1, "Hours")), Loop()));
        Assert.Contains("pump1", deployed.FlowDeviceIds);                  // 回路要调的设备算这个流程用到的
        var run = await h.StartAsync();
        await h.WaitInteractionAsync(InteractionKind.Countdown);

        Measure(h, 2);
        await h.Runtime.Loops.TickAllAsync();

        Assert.Equal(new[] { "SetSpeed(speed=30)" }, Calls(h));           // Kp 10 ×（5 − 2）
        Assert.Equal(5.0, h.Tags.Get("loop.feed.target")!.Value);
        Assert.Equal(2.0, h.Tags.Get("loop.feed.measured")!.Value);
        Assert.Equal(30.0, h.Tags.Get("loop.feed.output")!.Value);
        Assert.Equal("running", h.Tags.Get("loop.feed.state")!.Value);
        var status = Assert.Single(h.Runtime.Loops.Snapshot(run.RunId));
        Assert.Equal("A 路进料流量", status.Name);

        await h.Runtime.StopAsync(run.RunId);
    }

    [Fact]
    public async Task 模拟运行的读数也能用来调()
    {
        // 模拟运行时设备读数的质量是 Simulated，不是 Good。原来只认 Good：模拟跑带回路的流程，回路三个周期就自己停了。
        await using var h = NewHarness();
        await h.DeployAsync(WithLoops(Project(new[] { "pump1" }, Start("s", "5"), Wait("w", 1, "Hours")), Loop()));
        var run = await h.StartAsync();
        await h.WaitInteractionAsync(InteractionKind.Countdown);

        for (var i = 0; i < 4; i++)
        {
            Measure(h, 2, TagQuality.Simulated);
            await h.Runtime.Loops.TickAllAsync();
        }

        Assert.Equal("running", h.Tags.Get("loop.feed.state")!.Value);
        Assert.Equal(2.0, h.Tags.Get("loop.feed.measured")!.Value);
        Assert.NotEmpty(Calls(h));

        await h.Runtime.StopAsync(run.RunId);
    }

    [Fact]
    public async Task 输出不出范围_一次最多变这么多()
    {
        await using var h = NewHarness();
        await h.DeployAsync(WithLoops(Project(new[] { "pump1" }, Start("s", "50"), Wait("w", 1, "Hours")), Loop(maxStep: 20.0)));
        var run = await h.StartAsync();
        await h.WaitInteractionAsync(InteractionKind.Countdown);

        Measure(h, 0);                                  // 想要 500，上限 100，一次最多 +20
        await h.Runtime.Loops.TickAllAsync();
        await h.Runtime.Loops.TickAllAsync();
        Assert.Equal(new[] { "SetSpeed(speed=20)", "SetSpeed(speed=40)" }, Calls(h));

        await h.Runtime.StopAsync(run.RunId);
    }

    [Fact]
    public async Task 改目标和停止调节()
    {
        await using var h = NewHarness();
        await h.DeployAsync(WithLoops(Project(new[] { "pump1" },
            Start("s", "5"), Wait("w1", 1, "Hours"),
            Logic("v", "SetVariable", new() { ["VariableName"] = "${t}", ["VariableValue"] = "8", ["VariableType"] = "Number" }),
            Set("c", "${t}"), Wait("w2", 1, "Hours"),
            Stop("x"), Wait("w3", 1, "Hours")), Loop(safe: 0)));
        var run = await h.StartAsync();
        var w1 = await h.WaitInteractionAsync(InteractionKind.Countdown);
        Measure(h, 2);
        await h.Runtime.Loops.TickAllAsync();

        h.Interactions.Respond(w1.InteractionId, "skip");
        await Harness.Until(() => h.Interactions.GetPending().Any(i => i.Kind == InteractionKind.Countdown && i.InteractionId != w1.InteractionId), "第二个等待");
        await h.Runtime.Loops.TickAllAsync();
        Assert.Equal("SetSpeed(speed=60)", Calls(h)[^1]);                  // 目标 8：10 ×（8 − 2）

        var w2 = h.Interactions.GetPending().First(i => i.Kind == InteractionKind.Countdown);
        h.Interactions.Respond(w2.InteractionId, "skip");
        await Harness.Until(() => h.Runtime.Loops.Snapshot(run.RunId).Count == 0, "回路停了");
        Assert.Equal("SetSpeed(speed=0)", Calls(h)[^1]);                   // 停止调节：写安全输出
        var before = Calls(h).Length;
        await h.Runtime.Loops.TickAllAsync();
        Assert.Equal(before, Calls(h).Length);                             // 停了就不再写

        await h.Runtime.StopAsync(run.RunId);
    }

    [Theory]
    [InlineData("hold", false, false)]
    [InlineData("safe", true, false)]
    [InlineData("continue", false, true)]
    public async Task 流程暂停时按回路上写的办(string onPause, bool writesSafe, bool keepsRegulating)
    {
        await using var h = NewHarness();
        await h.DeployAsync(WithLoops(Project(new[] { "pump1" }, Start("s", "5"), Wait("w", 1, "Hours")), Loop(onPause, safe: 0)));
        var run = await h.StartAsync();
        await h.WaitInteractionAsync(InteractionKind.Countdown);
        Measure(h, 2);
        await h.Runtime.Loops.TickAllAsync();
        Assert.Equal(new[] { "SetSpeed(speed=30)" }, Calls(h));

        await h.Runtime.PauseAsync(run.RunId);
        Assert.Equal(writesSafe ? "SetSpeed(speed=0)" : "SetSpeed(speed=30)", Calls(h)[^1]);
        var paused = Calls(h).Length;
        Measure(h, 3);
        await h.Runtime.Loops.TickAllAsync();
        Assert.Equal(keepsRegulating ? paused + 1 : paused, Calls(h).Length);
        Assert.Equal(keepsRegulating ? "running" : "holding", h.Runtime.Loops.Snapshot(run.RunId).Single().State);

        await h.Runtime.ResumeAsync(run.RunId);
        Assert.Equal("running", h.Runtime.Loops.Snapshot(run.RunId).Single().State);
        await h.Runtime.Loops.TickAllAsync();
        Assert.StartsWith("SetSpeed(", Calls(h)[^1]);
        Assert.True(Calls(h).Length > paused);

        await h.Runtime.StopAsync(run.RunId);
    }

    [Fact]
    public async Task 流程被停止_回路停掉并写安全输出()
    {
        await using var h = NewHarness();
        await h.DeployAsync(WithLoops(Project(new[] { "pump1" }, Start("s", "5"), Wait("w", 1, "Hours")), Loop(safe: 0)));
        var run = await h.StartAsync();
        await h.WaitInteractionAsync(InteractionKind.Countdown);
        Measure(h, 2);
        await h.Runtime.Loops.TickAllAsync();

        await h.Runtime.StopAsync(run.RunId);

        Assert.Equal("SetSpeed(speed=0)", Calls(h)[^1]);
        Assert.Empty(h.Runtime.Loops.Snapshot());
        Assert.Equal("stopped", h.Tags.Get("loop.feed.state")!.Value);
    }

    [Fact]
    public async Task 流程走到头_没有写停止调节_回路也会被停掉并写安全输出()
    {
        await using var h = NewHarness();
        await h.DeployAsync(WithLoops(Project(new[] { "pump1" }, Start("s", "5")), Loop(safe: 0)));
        await h.StartAsync();
        var run = await h.WaitEndAsync();

        Assert.Equal(FlowRunState.Completed, run.State);
        Assert.Equal(new[] { "SetSpeed(speed=0)" }, Calls(h));
        Assert.Empty(h.Runtime.Loops.Snapshot());
    }

    [Fact]
    public async Task 测量连着读不到_回路自己停_写安全输出_报警_实验暂停()
    {
        await using var h = NewHarness();
        var alerts = new List<string>();
        h.Runtime.Alert = (key, title, text) => alerts.Add(title);
        await h.DeployAsync(WithLoops(Project(new[] { "pump1" }, Start("s", "5"), Wait("w", 1, "Hours")), Loop(safe: 0)));
        var run = await h.StartAsync();
        await h.WaitInteractionAsync(InteractionKind.Countdown);
        Measure(h, 2);
        await h.Runtime.Loops.TickAllAsync();

        Measure(h, 2, TagQuality.Bad);                  // 设备掉线：读数不能用
        await h.Runtime.Loops.TickAllAsync();
        await h.Runtime.Loops.TickAllAsync();
        Assert.Single(h.Runtime.Loops.Snapshot());      // 两次还撑着，输出保持
        Assert.Equal("SetSpeed(speed=30)", Calls(h)[^1]);
        await h.Runtime.Loops.TickAllAsync();           // 第三次：停

        Assert.Empty(h.Runtime.Loops.Snapshot());
        Assert.Equal("SetSpeed(speed=0)", Calls(h)[^1]);
        Assert.Equal("faulted", h.Tags.Get("loop.feed.state")!.Value);
        Assert.Contains(alerts, a => a.Contains("A 路进料流量"));
        await Harness.Until(() => h.Runtime.Current!.State == FlowRunState.Paused, "实验暂停");

        await h.Runtime.StopAsync(run.RunId);
    }

    [Fact]
    public async Task 设备要进安全态_先停往它写的回路_不写设备()
    {
        await using var h = NewHarness();
        await h.DeployAsync(WithLoops(Project(new[] { "pump1" }, Start("s", "5"), Wait("w", 1, "Hours")), Loop(safe: 0)));
        var run = await h.StartAsync();
        await h.WaitInteractionAsync(InteractionKind.Countdown);
        Measure(h, 2);
        await h.Runtime.Loops.TickAllAsync();
        var before = Calls(h).Length;

        await h.Runtime.Loops.StopLoopsWritingAsync(new[] { "别的设备" }, "测试");
        Assert.Single(h.Runtime.Loops.Snapshot());      // 不相干的设备：回路照常

        await h.Runtime.Loops.StopLoopsWritingAsync(new[] { "pump1" }, "测试");
        Assert.Empty(h.Runtime.Loops.Snapshot());
        Assert.Equal(before, Calls(h).Length);          // 没有往泵写任何东西：它自己进安全态
        await h.Runtime.Loops.TickAllAsync();
        Assert.Equal(before, Calls(h).Length);

        await h.Runtime.StopAsync(run.RunId);
    }

    private static Dictionary<string, object?> UntilStable(string id, object? tolerance, object? hold, string? timeout = null)
    {
        var props = new Dictionary<string, object?> { ["LoopId"] = "feed" };
        if (tolerance != null) props["Tolerance"] = tolerance;
        if (hold != null) props["HoldSeconds"] = hold;
        if (timeout != null) props["TimeoutSeconds"] = timeout;
        return Logic(id, "RegulateWait", props);
    }

    [Fact]
    public async Task 等到稳定_进到范围里保持够久才往下走_中间出去过重新数()
    {
        await using var h = NewHarness();
        await h.DeployAsync(WithLoops(Project(new[] { "pump1" }, Start("s", "5"), UntilStable("u", 0.5, 3), Wait("w", 1, "Hours")), Loop()));
        var run = await h.StartAsync();
        await h.WaitInteractionAsync(InteractionKind.StabilityWait);
        bool Passed() => h.Interactions.GetPending().Any(i => i.Kind == InteractionKind.Countdown);
        async Task Seconds(int n, double measured)
        {
            for (var i = 0; i < n; i++)
            {
                Measure(h, measured);
                await h.Runtime.Loops.TickAllAsync();
                h.Time.Advance(TimeSpan.FromSeconds(1));
                await Task.Delay(30);
            }
        }

        await Seconds(5, 2);                            // 离目标 3：等多久都不算
        Assert.False(Passed());
        await Seconds(2, 4.8);                          // 进来了，才 2 秒
        Assert.False(Passed());
        await Seconds(1, 3);                            // 又出去了：前面的不算
        await Seconds(2, 5.2);
        Assert.False(Passed());
        await Seconds(4, 5.2);                          // 这回连着够 3 秒了
        await Harness.Until(Passed, "等到稳定做完，走到后面的等待");

        await h.Runtime.StopAsync(run.RunId);
    }

    [Fact]
    public async Task 等到稳定_没写多近算到了_没写保持多久_不让部署()
    {
        await using var h = NewHarness();
        var d = await h.DeployAsync(WithLoops(Project(new[] { "pump1" }, Start("s", "5"), UntilStable("u", null, null, "很久")), Loop()));

        Assert.False(d.CanRun);
        var text = string.Join("\n", d.Diagnostics.Select(x => x.Message));
        Assert.Contains("多近算到了", text);
        Assert.Contains("保持多久", text);
        Assert.Contains("最多等多久", text);
    }

    [Fact]
    public async Task 回路定义不全_部署时就说清楚缺什么()
    {
        await using var h = NewHarness();
        var bad = Loop();
        bad.Remove("SafeOutput");
        bad.Remove("OnPause");
        bad["OutputCommand"] = "没有这条";
        var d = await h.DeployAsync(WithLoops(Project(new[] { "pump1" }, Start("s", "5")), bad));

        Assert.False(d.CanRun);
        var text = string.Join("\n", d.Diagnostics.Select(x => x.Message));
        Assert.Contains("安全输出", text);
        Assert.Contains("暂停时怎么办", text);
        Assert.Contains("没有这条", text);
        Assert.Contains("自己有错", text);              // 用到它的那一步也报
    }

    [Fact]
    public async Task 用了项目里没有的回路_目标不是数_都不让部署()
    {
        await using var h = NewHarness();
        var d = await h.DeployAsync(WithLoops(Project(new[] { "pump1" }, Start("a", "5", loop: "nope"), Start("b", "很多")), Loop()));

        Assert.False(d.CanRun);
        var text = string.Join("\n", d.Diagnostics.Select(x => x.Message));
        Assert.Contains("项目里没有", text);
        Assert.Contains("不是数", text);
    }
}
