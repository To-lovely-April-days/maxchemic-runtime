using DevicePlugins.Devices;
using MaxChemical.Contracts;
using MaxChemical.Runtime.Tests.Support;
using static MaxChemical.Runtime.Tests.Support.Mcp;

namespace MaxChemical.Runtime.Tests;

/// <summary>条件「且 / 或」、每一步「最多做多久」（到点当出错，按出错策略走）。</summary>
public class ConditionLimitTests
{
    private static Dictionary<string, object?> Cond(string left, string op, string right) => new() { ["Left"] = left, ["Operator"] = op, ["Right"] = right };

    private static Dictionary<string, object?> SetVar(string id, string name, string value) =>
        Logic(id, "SetVariable", new() { ["VariableName"] = name, ["VariableValue"] = value, ["VariableType"] = "String" });

    [Theory]
    [InlineData("And", "否")]
    [InlineData("Or", "是")]
    public async Task And_or_conditions(string combine, string expected)
    {
        await using var h = new Harness();
        h.Devices.Add("pump1").Command("Start");
        await h.DeployAsync(Project(new[] { "pump1" },
            Logic("x", "SetVariable", new() { ["VariableName"] = "x", ["VariableValue"] = "5", ["VariableType"] = "Number" }),
            Logic("y", "SetVariable", new() { ["VariableName"] = "y", ["VariableValue"] = "1", ["VariableType"] = "Number" }),
            Logic("if", "If", new()
            {
                ["LeftOperand"] = "$x", ["Operator"] = "GreaterThan", ["RightOperand"] = "3",
                ["MoreConditions"] = new[] { Cond("$y", "GreaterThan", "3") }, ["Combine"] = combine,
            },
                SetVar("yes", "r", "是").Exec("BranchType", "True"),
                SetVar("no", "r", "否").Exec("BranchType", "False"))));
        string? r = null;
        h.Runtime.VariableChanged += (_, e) => { if (e.Name == "r") r = e.Value?.ToString(); };
        await h.StartAsync();
        Assert.Equal(FlowRunState.Completed, (await h.WaitEndAsync()).State);
        Assert.Equal(expected, r);
    }

    [Fact]
    public async Task Step_time_limit_follows_error_policy()
    {
        await using var h = new Harness();
        var hang = new TaskCompletionSource<DeviceParameters>();
        h.Devices.Add("pump1").Command("Start").Command("Hang", _ => hang.Task);
        var status = new List<NodeStatusChangedDto>();
        h.Runtime.NodeStatusChanged += (_, e) => { lock (status) status.Add(e); };
        await h.DeployAsync(Project(new[] { "pump1" },
            Wait("w", 60).Exec("TimeLimitSeconds", 5).Exec("ErrorPolicy", "Continue"),
            Dev("d", "pump1", "Hang").Exec("TimeLimitSeconds", 10).Exec("ErrorPolicy", "Continue"),
            Dev("after", "pump1", "Start")));
        await h.StartAsync();
        await Harness.Until(() => { lock (status) return status.Any(s => s.NodeId == "w" && s.Status == NodeRunStatus.Running); }, "等待开始");
        await Task.Delay(50);
        h.Time.Advance(TimeSpan.FromSeconds(6));
        await Harness.Until(() => { lock (status) return status.Any(s => s.NodeId == "d" && s.Status == NodeRunStatus.Running); }, "命令开始");
        await Task.Delay(50);
        h.Time.Advance(TimeSpan.FromSeconds(11));
        // 同一台泵：上一条超时的命令没回之前，下一条先等着（不叠在一起）
        await Harness.Until(() => { lock (status) return status.Any(s => s.NodeId == "after" && s.Status == NodeRunStatus.Running); }, "下一条开始");
        await Task.Delay(100);
        lock (status) Assert.DoesNotContain(status, s => s.NodeId == "after" && s.Status == NodeRunStatus.Succeeded);
        hang.SetResult(new DeviceParameters());
        FlowRunDto end;
        try { end = await h.WaitEndAsync(); }
        catch (TimeoutException) { lock (status) throw new Exception(string.Join(" | ", status.Select(x => $"{x.NodeId}:{x.Status}:{x.Error}")) + " run=" + h.Runtime.Current?.State); }
        Assert.Equal(FlowRunState.Completed, end.State);
        lock (status)
        {
            Assert.Contains(status, s => s.NodeId == "w" && s.Status == NodeRunStatus.Skipped && s.Error!.Contains("超过 5 s"));
            Assert.Contains(status, s => s.NodeId == "d" && s.Status == NodeRunStatus.Skipped && s.Error!.Contains("超过 10 s"));
            Assert.Contains(status, s => s.NodeId == "after" && s.Status == NodeRunStatus.Succeeded);
        }

        // 立刻做完的步骤设了也提醒；不是数的提醒
        var dep = await h.DeployAsync(Project(new[] { "pump1" }, SetVar("s", "a", "1").Exec("TimeLimitSeconds", 5), Dev("x", "pump1", "Start").Exec("TimeLimitSeconds", "abc")));
        Assert.Contains(dep.Diagnostics, d => d.Message.Contains("不起作用"));
        Assert.Contains(dep.Diagnostics, d => d.Message.Contains("不限时"));
    }

    // 读数旧了怎么办：「泵#1.Read.flow」读了以后等 60 s 再判断；超过 30 s 算旧
    [Theory]
    [InlineData("False", true, "否")]      // 当成不成立
    [InlineData("Error", true, null)]      // 当成出错（出错了：跳过）
    [InlineData("False", false, "是")]     // 不设：照常判断
    public async Task Stale_readings(string onStale, bool withRule, string? expected)
    {
        await using var h = new Harness();
        h.Devices.Add("pump1").Command("Start").Command("Read", _ => Task.FromResult(FakeDevice.Output(("flow", 2.5))));
        var props = new Dictionary<string, object?> { ["LeftOperand"] = "泵#1.Read.flow", ["Operator"] = "GreaterThan", ["RightOperand"] = "1" };
        if (withRule) { props["StaleSeconds"] = 30; props["OnStale"] = onStale; }
        await h.DeployAsync(Project(new[] { "pump1" },
            Dev("read", "pump1", "Read"),
            Wait("w", 60),
            Logic("if", "If", props, SetVar("yes", "r", "是").Exec("BranchType", "True"), SetVar("no", "r", "否").Exec("BranchType", "False")).Exec("ErrorPolicy", "Continue")));
        string? r = null;
        var status = new List<NodeStatusChangedDto>();
        h.Runtime.VariableChanged += (_, e) => { if (e.Name == "r") r = e.Value?.ToString(); };
        h.Runtime.NodeStatusChanged += (_, e) => { lock (status) status.Add(e); };
        await h.StartAsync();
        await Harness.Until(() => { lock (status) return status.Any(x => x.NodeId == "w" && x.Status == NodeRunStatus.Running); }, "等待开始");
        await Task.Delay(50);
        h.Time.Advance(TimeSpan.FromSeconds(61));
        Assert.Equal(FlowRunState.Completed, (await h.WaitEndAsync()).State);
        Assert.Equal(expected, r);
        if (onStale == "Error" && withRule) lock (status) Assert.Contains(status, x => x.NodeId == "if" && x.Status == NodeRunStatus.Skipped && x.Error!.Contains("读数旧了"));
    }

    [Fact]
    public async Task Stale_wait_for_update()
    {
        await using var h = new Harness();
        h.Devices.Add("pump1").Command("Start").Command("Read", _ => Task.FromResult(FakeDevice.Output(("flow", 2.5))));
        // 一路一直没读过：等它更新；另一路过一会儿读一次
        await h.DeployAsync(Project(new[] { "pump1" },
            Logic("p", "Parallel", new() { ["WaitStrategy"] = "WaitAll" },
                Logic("if", "If", new() { ["LeftOperand"] = "泵#1.Read.flow", ["Operator"] = "GreaterThan", ["RightOperand"] = "1", ["StaleSeconds"] = 30, ["OnStale"] = "Wait" },
                    SetVar("yes", "r", "是").Exec("BranchType", "True")).Exec("BranchIndex", 0),
                Wait("w", 5).Exec("BranchIndex", 1),
                Dev("read", "pump1", "Read").Exec("BranchIndex", 1))));
        string? r = null;
        h.Runtime.VariableChanged += (_, e) => { if (e.Name == "r") r = e.Value?.ToString(); };
        await h.StartAsync();
        for (var i = 0; i < 20 && h.Runtime.Current?.State is not (FlowRunState.Completed or FlowRunState.Error); i++) { await Task.Delay(30); h.Time.Advance(TimeSpan.FromSeconds(1)); }
        Assert.Equal(FlowRunState.Completed, (await h.WaitEndAsync()).State);
        Assert.Equal("是", r);
    }

    // 基础名「泵」也认（和求值一样找「泵#1」）；「或」里另一条是新的、成立，照样走「是」
    [Theory]
    [InlineData("泵.Read.flow", false, "否")]
    [InlineData("泵#1.Read.flow", true, "是")]
    public async Task Stale_base_name_and_or(string left, bool withFreshOr, string expected)
    {
        await using var h = new Harness();
        h.Devices.Add("pump1").Command("Start").Command("Read", _ => Task.FromResult(FakeDevice.Output(("flow", 2.5))));
        var props = new Dictionary<string, object?> { ["LeftOperand"] = left, ["Operator"] = "GreaterThan", ["RightOperand"] = "1", ["StaleSeconds"] = 30, ["OnStale"] = "False" };
        if (withFreshOr) { props["MoreConditions"] = new[] { Cond("$x", "Equal", "1") }; props["Combine"] = "Or"; }
        await h.DeployAsync(Project(new[] { "pump1" },
            Logic("x", "SetVariable", new() { ["VariableName"] = "x", ["VariableValue"] = "1", ["VariableType"] = "Number" }),
            Dev("read", "pump1", "Read"),
            Wait("w", 60),
            Logic("if", "If", props, SetVar("yes", "r", "是").Exec("BranchType", "True"), SetVar("no", "r", "否").Exec("BranchType", "False"))));
        string? r = null;
        var status = new List<NodeStatusChangedDto>();
        h.Runtime.VariableChanged += (_, e) => { if (e.Name == "r") r = e.Value?.ToString(); };
        h.Runtime.NodeStatusChanged += (_, e) => { lock (status) status.Add(e); };
        await h.StartAsync();
        await Harness.Until(() => { lock (status) return status.Any(x => x.NodeId == "w" && x.Status == NodeRunStatus.Running); }, "等待开始");
        await Task.Delay(50);
        h.Time.Advance(TimeSpan.FromSeconds(61));
        Assert.Equal(FlowRunState.Completed, (await h.WaitEndAsync()).State);
        Assert.Equal(expected, r);
    }
}
