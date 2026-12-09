using MaxChemical.Contracts;
using MaxChemical.Runtime.Core.Flows;
using MaxChemical.Runtime.Tests.Support;
using static MaxChemical.Runtime.Tests.Support.Mcp;

namespace MaxChemical.Runtime.Tests;

public class CompilerTests
{
    private static (FlowCompileResult Result, FakeFlowDevices Devices) Compile(string json, IReadOnlyDictionary<string, string>? overrides = null)
    {
        var devices = new FakeFlowDevices();
        devices.Add("pump1").Command("Start", null, "speed", "volume").Command("Stop");
        devices.Add("pump2").Command("Start", null, "speed");
        return (new FlowCompiler().Compile(ProjectArchive.Parse(json), devices, "1-test", overrides), devices);
    }

    [Fact]
    public void Maps_branches_order_and_legacy_property_formats()
    {
        var json = Project(new[] { "pump1", "pump2" },
            Logic("if1", "If", new() { ["LeftOperand"] = "$x", ["Operator"] = ">=", ["RightOperand"] = "3" },
                Dev("t1", "pump1", "Start").Exec("BranchType", "True"),
                Dev("f1", "pump1", "Stop").Exec("BranchType", "False"),
                Dev("t2", "pump2", "Start")),                                   // 没写 BranchType：算 True
            Logic("loop1", "Loop", new() { ["LoopType"] = 0, ["LoopCount"] = "2", ["WaitTime"] = 5 },
                Dev("l2", "pump1", "Stop").Exec("LoopChildIndex", 1),
                Dev("l1", "pump1", "Start").Exec("LoopChildIndex", 0)),
            Logic("par1", "Parallel", new() { ["WaitStrategy"] = "WaitAll", ["MaxParallelCount"] = "2" },
                Dev("b1a", "pump1", "Start").Exec("BranchIndex", 1),
                Dev("b0", "pump2", "Start").Exec("BranchIndex", 0),
                Dev("b1b", "pump1", "Stop").Exec("BranchIndex", 1)),
            Wait("w1", 2).Tap(w => ((Dictionary<string, object?>)w["LogicCommandProperties"]!)["TimeUnit"] = 2),   // 枚举存成数字：2 = Minutes
            Logic("w2", "WaitIf", new() { ["ConditionLeftVariable"] = "$x", ["ConditionOperator"] = 1, ["ConditionRightValue"] = "5", ["IsInfiniteTimeout"] = true }));

        var (r, _) = Compile(json);
        Assert.False(r.HasErrors, string.Join("\n", r.Diagnostics.Select(d => d.Message)));
        var flow = r.Flow!;

        var iff = Assert.IsType<IfNode>(flow.Nodes[0]);
        Assert.Equal(ConditionOperator.GreaterThanOrEqual, iff.Condition.Operator);
        Assert.Equal(new[] { "t1", "t2" }, iff.Then.Select(n => n.NodeId));
        Assert.Equal(new[] { "f1" }, iff.Else.Select(n => n.NodeId));

        var loop = Assert.IsType<LoopNode>(flow.Nodes[1]);
        Assert.Equal(new[] { "l1", "l2" }, loop.Body.Select(n => n.NodeId));
        Assert.Equal(5, loop.IntervalMs);

        var par = Assert.IsType<ParallelNode>(flow.Nodes[2]);
        Assert.Equal(ParallelWaitStrategy.WaitAll, par.Wait);
        Assert.Equal(new[] { "b0" }, par.Branches[0].Select(n => n.NodeId));
        Assert.Equal(new[] { "b1a", "b1b" }, par.Branches[1].Select(n => n.NodeId));

        var w1 = Assert.IsType<WaitNode>(flow.Nodes[3]);
        Assert.Equal(WaitTimeUnit.Minutes, w1.Unit);
        Assert.Equal(WaitMode.Fixed, w1.Mode);

        var w2 = Assert.IsType<WaitNode>(flow.Nodes[4]);
        Assert.Equal(WaitMode.Condition, w2.Mode);
        Assert.Equal(ConditionOperator.NotEqual, w2.Until!.Operator);
        Assert.Null(w2.ConditionTimeoutSeconds);

        Assert.Equal(new[] { "pump1", "pump2" }, flow.DeviceIds);
        Assert.Equal(13, flow.NodeCount);
    }

    [Fact]
    public void Reports_errors_instead_of_silently_skipping()
    {
        var json = Project(new[] { "pump1" },
            Dev("a", "ghost", "Start"),
            Dev("b", "pump1", "Fly"),
            Logic("c", "Teleport"),
            Logic("d", "If", new() { ["LeftOperand"] = "1", ["Operator"] = "≈", ["RightOperand"] = "1" }),
            Logic("e", "Loop", new() { ["LoopType"] = "FixedCount", ["LoopCount"] = "0" }));

        var (r, _) = Compile(json);
        Assert.True(r.HasErrors);
        Assert.Null(r.Flow);
        var errors = r.Diagnostics.Where(d => d.Severity == FlowDiagnosticSeverity.Error).Select(d => d.NodeId).ToList();
        Assert.Equal(new[] { "a", "b", "c", "d", "e" }, errors);
    }

    [Fact]
    public void Applies_parameter_overrides_to_device_and_logic_nodes()
    {
        var json = Project(new[] { "pump1" }, Dev("a", "pump1", "Start", new() { ["speed"] = "10" }), Wait("w", 30));
        var (r, _) = Compile(json, new Dictionary<string, string> { ["a.speed"] = "42", ["w.WaitTime"] = "7" });
        Assert.False(r.HasErrors);
        Assert.Equal("42", ((DeviceCommandNode)r.Flow!.Nodes[0]).Parameters["speed"]);
        Assert.Equal("7", ((WaitNode)r.Flow.Nodes[1]).Duration);

        var (bad, _) = Compile(json, new Dictionary<string, string> { ["nobody.speed"] = "1" });
        Assert.True(bad.HasErrors);
    }

    [Fact]
    public void Unknown_command_parameter_is_a_warning()
    {
        var json = Project(new[] { "pump1" }, Dev("a", "pump1", "Start", new() { ["sped"] = "10", ["speed"] = "abc" }));
        var (r, _) = Compile(json);
        Assert.False(r.HasErrors);
        Assert.Equal(2, r.Diagnostics.Count(d => d.Severity == FlowDiagnosticSeverity.Warning && d.NodeId == "a"));
    }

    [Fact]
    public void Condition_wait_from_the_new_designer_without_a_condition_is_an_error()
    {
        var json = Project(new[] { "pump1" },
            Logic("w", "Wait", new() { ["WaitMode"] = "Condition", ["ConditionLeftVariable"] = "", ["WaitTime"] = 5 }),
            Logic("i", "If", new() { ["LeftOperand"] = "", ["Operator"] = "Equal", ["RightOperand"] = "1" }));
        var (r, _) = Compile(json);
        Assert.Contains(r.Diagnostics, d => d.NodeId == "w" && d.Severity == FlowDiagnosticSeverity.Error);
        Assert.Contains(r.Diagnostics, d => d.NodeId == "i" && d.Severity == FlowDiagnosticSeverity.Warning);
    }

    [Fact]
    public void Definition_round_trips_through_checkpoint_json()
    {
        var json = Project(new[] { "pump1" },
            Logic("if1", "If", new() { ["LeftOperand"] = "1", ["Operator"] = "Equal", ["RightOperand"] = "1" }, Dev("t", "pump1", "Start")),
            Wait("w", 1));
        var flow = Compile(json).Result.Flow!;
        var text = System.Text.Json.JsonSerializer.Serialize(flow, CheckpointStore.Json);
        var back = System.Text.Json.JsonSerializer.Deserialize<FlowDefinition>(text, CheckpointStore.Json)!;
        Assert.IsType<IfNode>(back.Nodes[0]);
        Assert.Equal("t", ((IfNode)back.Nodes[0]).Then[0].NodeId);
        Assert.IsType<WaitNode>(back.Nodes[1]);
    }
}

internal static class TapExtensions
{
    public static T Tap<T>(this T value, Action<T> change)
    {
        change(value);
        return value;
    }
}
