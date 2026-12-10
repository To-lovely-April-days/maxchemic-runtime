using MaxChemical.Contracts;
using MaxChemical.Runtime.Core.Flows;
using MaxChemical.Runtime.Tests.Support;
using static MaxChemical.Runtime.Tests.Support.Mcp;

namespace MaxChemical.Runtime.Tests;

public class ExecutionTests
{
    private static async Task<Harness> WithPumps(Action<FakeFlowDevices>? setup = null, FlowOptions? options = null)
    {
        var h = new Harness(options);
        h.Devices.Add("pump1").Command("Start", null, "speed").Command("Stop")
            .Command("Read", _ => Task.FromResult(FakeDevice.Output(("flow", 2.5))));
        h.Devices.Add("pump2").Command("Start", null, "speed").Command("Stop");
        setup?.Invoke(h.Devices);
        await Task.CompletedTask;
        return h;
    }

    private static string[] Calls(Harness h, string id) => h.Devices.Devices[id].Calls.ToArray();

    [Fact]
    public async Task Runs_commands_in_order_with_template_defaults_and_overrides()
    {
        await using var h = await WithPumps();
        await h.DeployAsync(Project(new[] { "pump1", "pump2" },
            Dev("a", "pump1", "Start", new() { ["speed"] = "30" }),
            Dev("b", "pump2", "Start"),
            Dev("c", "pump1", "Stop")));
        await h.StartAsync();
        var run = await h.WaitEndAsync();

        Assert.Equal(FlowRunState.Completed, run.State);
        Assert.Equal(new[] { "Start(speed=30)", "Stop()" }, Calls(h, "pump1"));
        Assert.Equal(new[] { "Start(speed=1)" }, Calls(h, "pump2"));
        Assert.Equal(3, run.CompletedNodes);
        Assert.Equal(0, h.Devices.Leases);
        Assert.False(h.HasCheckpoint);
    }

    [Fact]
    public async Task If_loop_and_variables()
    {
        await using var h = await WithPumps();
        await h.DeployAsync(Project(new[] { "pump1", "pump2" },
            Dev("read", "pump1", "Read"),
            Logic("set", "SetVariable", new() { ["VariableName"] = "${flow}", ["VariableValue"] = "泵#1.Read.flow", ["VariableType"] = "Number" }),
            Logic("if", "If", new() { ["LeftOperand"] = "$flow", ["Operator"] = "GreaterThan", ["RightOperand"] = "2" },
                Dev("yes", "pump2", "Start").Exec("BranchType", "True"),
                Dev("no", "pump2", "Stop").Exec("BranchType", "False")),
            Logic("loop", "Loop", new() { ["LoopType"] = "FixedCount", ["LoopCount"] = "3", ["WaitTime"] = 0 },
                Dev("tick", "pump1", "Stop"))));
        await h.StartAsync();
        var run = await h.WaitEndAsync();

        Assert.Equal(FlowRunState.Completed, run.State);
        Assert.Equal(new[] { "Start(speed=1)" }, Calls(h, "pump2"));
        Assert.Equal(3, Calls(h, "pump1").Count(c => c == "Stop()"));
        var vars = h.Runtime.GetVariables(run.RunId)!;
        Assert.Equal(2.5, vars["flow"]);
        Assert.Equal(2, vars["i"]);
        Assert.Equal(2.5, h.Tags.Get("var.flow")!.Value);
        Assert.Equal(run.TotalNodes, run.CompletedNodes);
    }

    [Fact]
    public async Task Fixed_wait_is_timed_by_the_runtime_and_can_be_skipped()
    {
        await using var h = await WithPumps();
        await h.DeployAsync(Project(new[] { "pump1" }, Wait("w1", 2, "Hours"), Dev("a", "pump1", "Start"), Wait("w2", 10), Dev("b", "pump1", "Stop")));
        await h.StartAsync();

        var first = await h.WaitInteractionAsync(InteractionKind.Countdown);
        Assert.Equal(h.Time.GetLocalNow() + TimeSpan.FromHours(2), first.Deadline);
        Assert.Empty(Calls(h, "pump1"));
        h.Time.Advance(TimeSpan.FromHours(2));      // 没有任何客户端回复，到点自动继续

        var second = await h.WaitInteractionAsync(InteractionKind.Countdown);
        Assert.NotEqual(first.InteractionId, second.InteractionId);
        Assert.Equal(RespondOutcome.Accepted, h.Interactions.Respond(second.InteractionId, "skip"));
        Assert.Equal(RespondOutcome.NotFound, h.Interactions.Respond(second.InteractionId, "skip"));

        var run = await h.WaitEndAsync();
        Assert.Equal(FlowRunState.Completed, run.State);
        Assert.Equal(new[] { "Start(speed=1)", "Stop()" }, Calls(h, "pump1"));
    }

    [Fact]
    public async Task Condition_wait_asks_for_confirmation_when_met()
    {
        await using var h = await WithPumps();
        await h.DeployAsync(Project(new[] { "pump1" },
            Logic("w", "Wait", new() { ["ConditionLeftVariable"] = "$level", ["ConditionOperator"] = "GreaterThanOrEqual", ["ConditionRightValue"] = "5", ["IsInfiniteTimeout"] = true, ["CheckIntervalSeconds"] = 1 }),
            Dev("a", "pump1", "Stop")));
        await h.StartAsync(new StartRunRequest(Variables: new() { ["level"] = 7 }));

        var ask = await h.WaitInteractionAsync(InteractionKind.ConditionMet);
        Assert.Null(ask.Deadline);
        Assert.Equal("continue", ask.DefaultOptionId);
        h.Interactions.Respond(ask.InteractionId, "continue");

        var run = await h.WaitEndAsync();
        Assert.Equal(FlowRunState.Completed, run.State);
        Assert.Single(Calls(h, "pump1"));
    }

    [Fact]
    public async Task Condition_wait_timeout_ends_the_node_without_failing()
    {
        await using var h = await WithPumps();
        await h.DeployAsync(Project(new[] { "pump1" },
            Logic("w", "Wait", new() { ["ConditionLeftVariable"] = "$level", ["ConditionOperator"] = "Equals", ["ConditionRightValue"] = "5", ["TimeoutSeconds"] = 3, ["CheckIntervalSeconds"] = 1 }),
            Dev("a", "pump1", "Stop")));
        await h.StartAsync();
        for (var i = 0; i < 5 && h.Runtime.Current?.State != FlowRunState.Completed; i++)
        {
            await Task.Delay(20);
            h.Time.Advance(TimeSpan.FromSeconds(1));
        }
        var run = await h.WaitEndAsync();
        Assert.Equal(FlowRunState.Completed, run.State);
        Assert.Single(Calls(h, "pump1"));
    }

    [Fact]
    public async Task Retry_then_continue_then_abort_policies()
    {
        var failures = 0;
        await using var h = await WithPumps(d => d.Add("flaky")
            .Command("Once", _ => Interlocked.Increment(ref failures) == 1 ? throw new IOException("没应答") : Task.FromResult(FakeDevice.Output()))
            .Command("Always", _ => throw new IOException("坏了")));

        await h.DeployAsync(Project(new[] { "flaky", "pump1" },
            Dev("r", "flaky", "Once").Exec("ErrorPolicy", new Dictionary<string, object?> { ["Kind"] = "Retry", ["RetryCount"] = 2 }),
            Dev("c", "flaky", "Always").Exec("ErrorPolicy", "Continue"),
            Dev("ok", "pump1", "Start"),
            Dev("x", "flaky", "Always"),
            Dev("never", "pump1", "Stop")));
        await h.StartAsync();
        var run = await h.WaitEndAsync();

        Assert.Equal(FlowRunState.Error, run.State);
        Assert.Contains("「x」", run.Message);
        Assert.Equal(new[] { "Start(speed=1)" }, Calls(h, "pump1"));
        Assert.Equal(2, Calls(h, "flaky").Count(c => c == "Once()"));
        Assert.Contains(h.NodeEvents, e => e.NodeId == "r" && e.Status == NodeRunStatus.Retrying);
        Assert.Contains(h.NodeEvents, e => e.NodeId == "c" && e.Status == NodeRunStatus.Skipped);
        Assert.Contains("FlowAborted:flaky,pump1", h.Devices.SafeStateCalls);   // 出错中止：流程用到的设备进入安全态
        Assert.Equal(0, h.Devices.Leases);
    }

    [Fact]
    public async Task Pause_for_operator_lets_a_person_skip_the_failed_node()
    {
        await using var h = await WithPumps(d => d.Add("flaky").Command("Always", _ => throw new IOException("坏了")));
        await h.DeployAsync(Project(new[] { "flaky", "pump1" },
            Dev("x", "flaky", "Always").Exec("ErrorPolicy", "PauseForOperator"),
            Dev("after", "pump1", "Stop")));
        await h.StartAsync();

        var ask = await h.WaitInteractionAsync(InteractionKind.ErrorDecision);
        await Harness.Until(() => h.Runtime.Current!.State == FlowRunState.Paused, "暂停");
        Assert.True(h.Devices.Devices["pump1"].PauseCalls > 0);
        h.Interactions.Respond(ask.InteractionId, "skip");

        var run = await h.WaitEndAsync();
        Assert.Equal(FlowRunState.Completed, run.State);
        Assert.Equal(new[] { "Stop()" }, Calls(h, "pump1"));
        Assert.True(h.Devices.Devices["pump1"].ResumeCalls > 0);
    }

    [Fact]
    public async Task End_node_finishes_the_flow_as_completed_and_interrupts_waits()
    {
        // 关掉「等待时其它分支停住」，否则后台分支的倒计时会让主流程停在节点之间（见下一个测试）
        await using var h = await WithPumps(options: new FlowOptions { PauseOtherBranchesDuringWaits = false });
        await h.DeployAsync(Project(new[] { "pump1" },
            Logic("par", "Parallel", new() { ["WaitStrategy"] = "NoWait" },
                Wait("bgwait", 5, "Hours").Exec("BranchIndex", 0)),
            Dev("a", "pump1", "Start"),
            Logic("end", "End"),
            Dev("never", "pump1", "Stop")));
        await h.StartAsync();
        var run = await h.WaitEndAsync();

        Assert.Equal(FlowRunState.Completed, run.State);
        Assert.Equal("流程按结束节点正常结束", run.Message);
        Assert.Equal(new[] { "Start(speed=1)" }, Calls(h, "pump1"));
    }

    [Fact]
    public async Task A_wait_in_one_branch_holds_other_branches_between_nodes_like_the_old_engine()
    {
        var release = new TaskCompletionSource();
        await using var h = await WithPumps(d => d.Add("gate").Command("Hold", async _ => { await release.Task; return FakeDevice.Output(); }));
        await h.DeployAsync(Project(new[] { "pump1", "gate" },
            Logic("bg", "Parallel", new() { ["WaitStrategy"] = "NoWait" }, Wait("bgwait", 10).Exec("BranchIndex", 0)),
            Dev("hold", "gate", "Hold"),
            Dev("a", "pump1", "Start")));
        await h.StartAsync();

        await h.WaitInteractionAsync(InteractionKind.Countdown);   // 后台分支开始倒计时（主流程卡在 hold 里，不影响它）
        release.SetResult();                                       // 放行 hold：主流程到下一个节点前要等后台的倒计时
        await Task.Delay(100);
        Assert.Empty(Calls(h, "pump1"));

        h.Time.Advance(TimeSpan.FromSeconds(10));
        var run = await h.WaitEndAsync();
        Assert.Equal(FlowRunState.Completed, run.State);
        Assert.Single(Calls(h, "pump1"));
    }

    [Fact]
    public async Task Stop_during_a_wait_stops_devices_and_releases_the_lease()
    {
        await using var h = await WithPumps();
        await h.DeployAsync(Project(new[] { "pump1" }, Dev("a", "pump1", "Start"), Wait("w", 1, "Hours"), Dev("never", "pump1", "Stop")));
        var started = await h.StartAsync();
        await h.WaitInteractionAsync(InteractionKind.Countdown);

        var stopped = await h.Runtime.StopAsync(started.RunId);
        Assert.Equal(FlowRunState.Stopped, stopped.State);
        Assert.True(h.Devices.Devices["pump1"].StopCalls > 0);
        Assert.Equal(new[] { "Start(speed=1)" }, Calls(h, "pump1"));
        Assert.Empty(h.Interactions.GetPending());
        Assert.Equal(0, h.Devices.Leases);
    }

    [Fact]
    public async Task Pause_and_resume_hold_the_flow_between_nodes()
    {
        await using var h = await WithPumps();
        await h.DeployAsync(Project(new[] { "pump1" }, Wait("w", 10), Dev("a", "pump1", "Start")));
        var started = await h.StartAsync();
        await h.WaitInteractionAsync(InteractionKind.Countdown);

        await h.Runtime.PauseAsync(started.RunId);
        h.Time.Advance(TimeSpan.FromSeconds(10));     // 倒计时照走（和旧程序一样），但暂停中不调度下一个节点
        await Task.Delay(100);
        Assert.Empty(Calls(h, "pump1"));
        Assert.Equal(FlowRunState.Paused, h.Runtime.Current!.State);

        await h.Runtime.ResumeAsync(started.RunId);
        var run = await h.WaitEndAsync();
        Assert.Equal(FlowRunState.Completed, run.State);
        Assert.Single(Calls(h, "pump1"));
    }

    [Fact]
    public async Task Pause_can_keep_devices_as_they_are_and_records_who_and_why()
    {
        await using var h = await WithPumps();
        h.Devices.Devices["pump1"].HasActiveState = true;
        await h.DeployAsync(Project(new[] { "pump1" }, Wait("w", 10), Dev("a", "pump1", "Start")));
        var started = await h.StartAsync();
        await h.WaitInteractionAsync(InteractionKind.Countdown);

        // 设备保持现在的样子：不暂停设备，接着跑也不用恢复
        var paused = await h.Runtime.PauseAsync(started.RunId, new PauseRequest(KeepDevices: true, Reason: " 取样看一下颜色 "), "张工", "现场工作站");
        Assert.Equal(FlowRunState.Paused, paused.State);
        Assert.NotNull(paused.Pause);
        Assert.True(paused.Pause!.KeepDevices);
        Assert.True(paused.Pause.Manual);
        Assert.Equal("张工", paused.Pause.By);
        Assert.Equal("取样看一下颜色", paused.Pause.Reason);
        Assert.Equal(0, h.Devices.Devices["pump1"].PauseCalls);

        // 停着的时候补一句为什么；不在暂停时补不了
        Assert.Equal("颜色偏黄，等组长看", (await h.Runtime.SetPauseReasonAsync(started.RunId, "颜色偏黄，等组长看")).Pause!.Reason);

        Assert.Null(Assert.Single(h.Runtime.Current!.Pauses!).To);                           // 正在停的那段还没结束
        var resumed = await h.Runtime.ResumeAsync(started.RunId);
        Assert.Null(resumed.Pause);
        var span = Assert.Single(resumed.Pauses!);                                               // 停过的一段：谁、为什么、到几点
        Assert.Equal("张工", span.By);
        Assert.Equal("颜色偏黄，等组长看", span.Reason);
        Assert.NotNull(span.To);
        Assert.Equal(0, h.Devices.Devices["pump1"].ResumeCalls);
        await Assert.ThrowsAsync<FlowRuntimeException>(() => h.Runtime.SetPauseReasonAsync(started.RunId, "x"));

        // 默认：让设备暂停正在做的，接着跑时恢复
        var again = await h.Runtime.PauseAsync(started.RunId);
        Assert.False(again.Pause!.KeepDevices);
        Assert.Null(again.Pause.Reason);
        Assert.Equal(1, h.Devices.Devices["pump1"].PauseCalls);
        await h.Runtime.ResumeAsync(started.RunId);
        Assert.Equal(1, h.Devices.Devices["pump1"].ResumeCalls);

        h.Time.Advance(TimeSpan.FromSeconds(10));
        var end = await h.WaitEndAsync();
        Assert.Equal(FlowRunState.Completed, end.State);
        Assert.Equal(2, end.Pauses!.Count);
    }

    [Fact]
    public async Task Stopping_a_paused_run_keeps_the_pause_on_record()
    {
        await using var h = await WithPumps();
        await h.DeployAsync(Project(new[] { "pump1" }, Wait("w", 10), Dev("a", "pump1", "Start")));
        var started = await h.StartAsync();
        await h.WaitInteractionAsync(InteractionKind.Countdown);
        await h.Runtime.PauseAsync(started.RunId, new PauseRequest(Reason: "取样"), "张工", "现场工作站");
        Assert.Contains(h.Runtime.Current!.Pauses!, p => p.To == null);
        await h.Runtime.StopAsync(started.RunId);
        var end = await h.WaitEndAsync();
        var span = Assert.Single(end.Pauses!);
        Assert.NotNull(span.To);
        Assert.Equal("取样", span.Reason);
    }

    [Fact]
    public async Task Parallel_wait_all_and_background_branches()
    {
        await using var h = await WithPumps();
        await h.DeployAsync(Project(new[] { "pump1", "pump2" },
            Logic("all", "Parallel", new() { ["WaitStrategy"] = "WaitAll" },
                Dev("p1", "pump1", "Start").Exec("BranchIndex", 0),
                Dev("p2", "pump2", "Start").Exec("BranchIndex", 1)),
            Logic("bg", "Parallel", new() { ["WaitStrategy"] = "NoWait" },
                Dev("bg1", "pump2", "Stop").Exec("BranchIndex", 0)),
            Dev("last", "pump1", "Stop")));
        await h.StartAsync();
        var run = await h.WaitEndAsync();

        Assert.Equal(FlowRunState.Completed, run.State);
        Assert.Equal(new[] { "Start(speed=1)", "Stop()" }, Calls(h, "pump1"));
        Assert.Equal(new[] { "Start(speed=1)", "Stop()" }, Calls(h, "pump2"));
    }

    [Fact]
    public async Task Failure_in_a_background_branch_aborts_the_run()
    {
        // 关掉「等待时其它分支停住」：否则主流程的倒计时可能先开始，把后台分支停在节点之间
        await using var h = await WithPumps(d => d.Add("flaky").Command("Always", _ => throw new IOException("坏了")),
            new FlowOptions { PauseOtherBranchesDuringWaits = false });
        await h.DeployAsync(Project(new[] { "flaky", "pump1" },
            Logic("bg", "Parallel", new() { ["WaitStrategy"] = "NoWait" }, Dev("x", "flaky", "Always").Exec("BranchIndex", 0)),
            Wait("w", 1, "Hours"),
            Dev("never", "pump1", "Stop")));
        await h.StartAsync();
        var run = await h.WaitEndAsync();

        Assert.Equal(FlowRunState.Error, run.State);
        Assert.Empty(Calls(h, "pump1"));
    }

    [Fact]
    public async Task Refuses_to_start_when_a_device_is_not_connected()
    {
        await using var h = await WithPumps(options: new FlowOptions { ConnectTimeoutSeconds = 0 });
        h.Devices.States["pump1"] = DeviceRuntimeState.Reconnecting;
        await h.DeployAsync(Project(new[] { "pump1" }, Dev("a", "pump1", "Start")));
        var ex = await Assert.ThrowsAsync<FlowRuntimeException>(() => h.StartAsync());
        Assert.Equal(400, ex.Status);
        Assert.Contains("没连上", ex.Message);
        Assert.Equal(0, h.Devices.Leases);
    }

    [Fact]
    public async Task Same_device_is_not_given_to_two_runs()
    {
        await using var h = await WithPumps();
        await h.DeployAsync(Project(new[] { "pump1" }, Dev("s", "pump1", "Stop"), Wait("w", 1, "Hours")));
        await h.StartAsync();
        var ex = await Assert.ThrowsAsync<UnitBusyException>(() => h.StartAsync());
        Assert.Equal(409, ex.Status);
        Assert.Contains("测试流程", ex.Message);
    }
}
