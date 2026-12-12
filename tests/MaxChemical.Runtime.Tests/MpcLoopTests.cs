using System.Text.Json;
using System.Text.Json.Nodes;
using MaxChemical.Contracts;
using MaxChemical.Runtime.Core.Loops;
using MaxChemical.Runtime.Tests.Support;
using Microsoft.Extensions.Logging.Abstractions;
using Xunit;

namespace MaxChemical.Runtime.Tests;

/// <summary>
/// 回路的 MPC 算法（docs/architecture/回路MPC设计.md 第 3 节）：和 MPC 小程序怎么说话、小程序慢了 / 死了 / 没解出来回路怎么办。
/// 大部分用一个假的小程序（照剧本回答）；最后两条起真的 Python 小程序，这台机器没装 MPC 环境时不跑。
/// </summary>
public class MpcLoopTests
{
    /// <summary>假的 MPC 小程序：记下收到的请求，照 Answer 回。</summary>
    private sealed class FakeWorker : IMpcWorker
    {
        public int Generation { get; set; } = 1;
        public List<JsonObject> Asked { get; } = new();
        public Func<JsonObject, JsonObject> Answer { get; set; } = r => new JsonObject { ["ok"] = true, ["output"] = 12.5, ["solved"] = true };
        public JsonObject Ask(JsonObject request, TimeSpan timeout)
        {
            Asked.Add((JsonObject)request.DeepClone());
            return Answer(request);
        }
        public string[] Ops => Asked.Select(a => a["op"]!.GetValue<string>()).ToArray();
    }

    private static ControlLoopDefinition Def(LoopProcessModelDto? model = null, double? maxStep = 2) =>
        new("p", "背压压力", "sic1.Pressure", "pump1", "SetSpeed", "speed", "mpc", 0, 0, 0, false, 1, 0, 50, maxStep, 0, "hold")
        {
            Model = model ?? new LoopProcessModelDto(0.21, 42, 6, 95, 10, 2.9), MpcWeight = "normal", MeasuredMax = 4,
        };

    [Fact]
    public void 先把模型和约束发过去_每个周期发目标_测量_上一次实际写出去的输出()
    {
        var w = new FakeWorker();
        var a = new MpcAlgorithm(w, Def(), "run1:p");
        a.Reset(10);
        Assert.Equal(12.5, a.Step(3.6, 3.0, 0));
        a.Applied(12);                                   // 回路限过幅：实际写出去的是 12
        a.Step(3.6, 3.05, 1);

        Assert.Equal(new[] { "setup", "reset", "step", "step" }, w.Ops);
        var setup = w.Asked[0];
        Assert.Equal(0.21, setup["model"]!["gain"]!.GetValue<double>());
        Assert.Equal(50, setup["outputMax"]!.GetValue<double>());
        Assert.Equal(2, setup["maxStep"]!.GetValue<double>());
        Assert.Equal(4, setup["measuredMax"]!.GetValue<double>());
        Assert.Equal(10, w.Asked[1]["output"]!.GetValue<double>());             // 从现在的输出接着走
        Assert.Equal(12, w.Asked[3]["lastOutput"]!.GetValue<double>());         // 告诉它实际写出去的
        Assert.Equal(3.05, w.Asked[3]["measured"]!.GetValue<double>());
    }

    [Fact]
    public void 没有模型_小程序用不了_开始的时候就说清楚()
    {
        var noModel = Def() with { Model = null };
        Assert.Contains("没有模型", Assert.Throws<InvalidOperationException>(() => new MpcAlgorithm(new FakeWorker(), noModel, "x")).Message);

        var dead = new FakeWorker { Answer = _ => throw new AlgorithmFailedException("这台机器没装 MPC 要的 Python 环境") };
        Assert.Contains("没装", Assert.Throws<InvalidOperationException>(() => new MpcAlgorithm(dead, Def(), "x")).Message);
    }

    [Fact]
    public void 没解出来_回的不是数_都算这一次算不出来()
    {
        var w = new FakeWorker();
        var a = new MpcAlgorithm(w, Def(), "x");
        w.Answer = r => new JsonObject { ["ok"] = true, ["output"] = 9.0, ["solved"] = r["op"]!.GetValue<string>() != "step" };
        Assert.Contains("没解出来", Assert.Throws<AlgorithmFailedException>(() => a.Step(3.6, 3, 0)).Message);
        w.Answer = _ => new JsonObject { ["ok"] = true, ["solved"] = true };
        Assert.Throws<AlgorithmFailedException>(() => a.Step(3.6, 3, 1));
    }

    [Fact]
    public void 小程序重起过_重新把模型发过去_从现在的输出接着走()
    {
        var w = new FakeWorker();
        var a = new MpcAlgorithm(w, Def(), "x");
        a.Reset(10);
        a.Step(3.6, 3, 0);
        a.Applied(11);
        w.Generation = 2;                                // 小程序死过一次又起来了
        a.Step(3.6, 3.1, 1);

        Assert.Equal(new[] { "setup", "reset", "step", "setup", "reset", "step" }, w.Ops);
        Assert.Equal(11, w.Asked[4]["output"]!.GetValue<double>());
    }

    // ---- 回路这一层：算法连着算不出来怎么办 ----

    private static Harness NewHarness(FakeWorker w)
    {
        var h = new Harness();
        h.Devices.Add("pump1").Command("SetSpeed", null, "speed");
        h.Runtime.Loops.ManualTicks = true;
        h.Runtime.Loops.Mpc = w;
        return h;
    }

    private static string Project(params Dictionary<string, object?>[] nodes)
    {
        var loop = new Dictionary<string, object?>
        {
            ["Id"] = "p", ["Name"] = "背压压力", ["MeasureTag"] = "sic1.Pressure",
            ["OutputDeviceId"] = "pump1", ["OutputCommand"] = "SetSpeed", ["OutputParameter"] = "speed",
            ["Algorithm"] = "mpc", ["PeriodSeconds"] = 1.0, ["OutputMin"] = 0.0, ["OutputMax"] = 50.0, ["MaxStep"] = 2.0,
            ["SafeOutput"] = 0.0, ["OnPause"] = "hold",
            ["ModelGain"] = 0.21, ["ModelTimeConstantSeconds"] = 42.0, ["ModelDelaySeconds"] = 6.0, ["ModelBaseOutput"] = 10.0, ["ModelBaseMeasured"] = 2.9,
            ["MpcWeight"] = "normal",
        };
        var node = JsonNode.Parse(Mcp.Project(new[] { "pump1" }, nodes))!;
        node["ControlLoops"] = JsonSerializer.SerializeToNode(new[] { loop });
        return node.ToJsonString();
    }

    private static Dictionary<string, object?> Start() => Mcp.Logic("s", "RegulateStart", new() { ["LoopId"] = "p", ["Target"] = "3.6" });
    private static void Measure(Harness h, double v) => h.Tags.Write("sic1.Pressure", v, h.Time.GetLocalNow(), TagQuality.Good);

    [Fact]
    public async Task 回路用MPC调_输出照样限每次最多变多少()
    {
        var w = new FakeWorker { Answer = _ => new JsonObject { ["ok"] = true, ["output"] = 30.0, ["solved"] = true } };
        await using var h = NewHarness(w);
        var d = await h.DeployAsync(Project(Start(), Mcp.Wait("w", 1, "Hours")));
        Assert.True(d.CanRun, string.Join("；", d.Diagnostics.Select(x => x.Message)));
        var run = await h.StartAsync();
        await h.WaitInteractionAsync(InteractionKind.Countdown);

        Measure(h, 3.0);
        await h.Runtime.Loops.TickAllAsync();
        await h.Runtime.Loops.TickAllAsync();

        // MPC 说要 30；回路从安全输出 0 起，一次最多变 2
        Assert.Equal(new[] { "SetSpeed(speed=2)", "SetSpeed(speed=4)" }, h.Devices.Devices["pump1"].Calls.ToArray());
        Assert.Equal(2.0, w.Asked.Last(a => a["op"]!.GetValue<string>() == "step")["lastOutput"]!.GetValue<double>());
        await h.Runtime.StopAsync(run.RunId);
        Assert.Contains("drop", w.Ops);                  // 回路停了：小程序里的也收掉
    }

    [Fact]
    public async Task MPC连着三次算不出来_输出先保持_然后回路自己停_写安全输出_实验暂停()
    {
        var fail = false;
        var w = new FakeWorker();
        w.Answer = r => fail && r["op"]!.GetValue<string>() == "step"
            ? throw new AlgorithmFailedException("MPC 小程序 0.5 秒没回来")
            : new JsonObject { ["ok"] = true, ["output"] = 1.5, ["solved"] = true };
        await using var h = NewHarness(w);
        await h.DeployAsync(Project(Start(), Mcp.Wait("w", 1, "Hours")));
        var run = await h.StartAsync();
        await h.WaitInteractionAsync(InteractionKind.Countdown);
        Measure(h, 3.0);
        await h.Runtime.Loops.TickAllAsync();
        string[] Calls() => h.Devices.Devices["pump1"].Calls.ToArray();
        Assert.Equal(new[] { "SetSpeed(speed=1.5)" }, Calls());

        fail = true;
        await h.Runtime.Loops.TickAllAsync();
        await h.Runtime.Loops.TickAllAsync();
        Assert.Single(Calls());                            // 前两次：不调，输出保持，不写设备
        Assert.Equal("running", h.Tags.Get("loop.p.state")!.Value);

        await h.Runtime.Loops.TickAllAsync();            // 第三次：自己停
        await Harness.Until(() => h.Runtime.Loops.Snapshot(run.RunId).Count == 0, "回路停了");
        Assert.Equal("SetSpeed(speed=0)", Calls()[^1]);    // 写安全输出
        await Harness.Until(() => h.Runtime.Current!.State == FlowRunState.Paused, "实验暂停");
        await h.Runtime.StopAsync(run.RunId);
    }

    [Fact]
    public async Task 选了MPC没有模型_不让部署()
    {
        await using var h = NewHarness(new FakeWorker());
        var node = JsonNode.Parse(Project(Start()))!;
        ((JsonObject)node["ControlLoops"]![0]!).Remove("ModelGain");
        var d = await h.DeployAsync(node.ToJsonString());
        Assert.False(d.CanRun);
        Assert.Contains(d.Diagnostics, x => x.Message.Contains("没有模型"));
    }

    // ---- 真的小程序（这台机器装了 MPC 环境才跑） ----

    [Fact]
    public void 真的小程序_能起来_能解_输出在范围里()
    {
        if (MpcWorkerHost.WhyUnavailable() != null) return;        // 没装 Python 环境：不跑
        using var host = new MpcWorkerHost(NullLogger<MpcWorkerHost>.Instance);
        var a = new MpcAlgorithm(host, Def(), "real:p");
        a.Reset(10.48);
        var u = a.Step(3.6, 3.0, 0);
        Assert.InRange(u, 10.48, 50);                    // 要升压：输出往上走
        a.Applied(Math.Min(u, 12.48));
        Assert.InRange(a.Step(3.6, 3.01, 1), 0, 50);
        a.Dispose();
    }

    [Fact]
    public void 真的小程序_被杀掉以后_下一次算不出来_再下一次自己重起接着算()
    {
        if (MpcWorkerHost.WhyUnavailable() != null) return;
        using var host = new MpcWorkerHost(NullLogger<MpcWorkerHost>.Instance);
        var a = new MpcAlgorithm(host, Def(), "real:kill");
        a.Reset(10.48);
        a.Step(3.6, 3.0, 0);
        var before = host.Generation;
        System.Diagnostics.Process.GetProcessById(host.ProcessId!.Value).Kill();
        Thread.Sleep(300);
        double? next = null;
        for (var i = 0; i < 3 && next == null; i++)
        {
            try { next = a.Step(3.6, 3.0, 1); } catch (AlgorithmFailedException) { /* 死的那一下算不出来：正常 */ }
        }
        Assert.NotNull(next);
        Assert.True(host.Generation > before, "小程序应该重起过");
        Assert.InRange(next!.Value, 0, 50);
    }

    [Fact]
    public void 真的小程序_没按时回来_杀掉重起_下一条照常回()
    {
        if (MpcWorkerHost.WhyUnavailable() != null) return;
        using var host = new MpcWorkerHost(NullLogger<MpcWorkerHost>.Instance);
        host.Ask(new JsonObject { ["op"] = "ping" }, TimeSpan.FromSeconds(30));
        var before = host.Generation;
        // 准备一个回路要一百多毫秒：只给它 1 毫秒
        var slow = new JsonObject
        {
            ["op"] = "setup", ["id"] = "slow", ["periodSeconds"] = 1, ["outputMin"] = 0, ["outputMax"] = 50,
            ["model"] = new JsonObject { ["gain"] = 0.21, ["timeConstantSeconds"] = 42, ["delaySeconds"] = 6, ["baseOutput"] = 10, ["baseMeasured"] = 2.9 },
        };
        Assert.Contains("没回来", Assert.Throws<AlgorithmFailedException>(() => host.Ask(slow, TimeSpan.FromMilliseconds(1))).Message);
        Assert.Null(host.ProcessId);                     // 回答对不上号了：直接杀掉
        Assert.True(host.Ask(new JsonObject { ["op"] = "ping" }, TimeSpan.FromSeconds(30))["ok"]!.GetValue<bool>());
        Assert.Equal(before + 1, host.Generation);
    }

    [Fact]
    public void 真的小程序_拿MPC仿真_能到目标_输出每步不超过上限()
    {
        if (MpcWorkerHost.WhyUnavailable() != null) return;
        using var host = new MpcWorkerHost(NullLogger<MpcWorkerHost>.Instance);
        var sim = LoopTuning.SimulateMpc(host, new LoopMpcSimRequest(new LoopProcessModelDto(0.21, 42, 6, 95, 10, 2.9), 3, 3.6, 1, 0, 50, 2, "normal", null, null, null));
        Assert.NotNull(sim.SettleSeconds);
        Assert.InRange(sim.Measured[^1], 3.57, 3.63);
        Assert.True(sim.Overshoot < 0.1, $"冲过头 {sim.Overshoot}");
    }
}
