using MaxChemical.Contracts;
using MaxChemical.Runtime.Core.Flows;
using MaxChemical.Runtime.Tests.Support;
using static MaxChemical.Runtime.Tests.Support.Mcp;

namespace MaxChemical.Runtime.Tests;

/// <summary>Runtime 中途关闭（或被杀）后重启：进入 Recovering，等人选，绝不自动续跑（架构 4.4.7）。</summary>
public class RecoveryTests
{
    private static Harness New(string? dir = null, FakeFlowDevices? devices = null, Microsoft.Extensions.Time.Testing.FakeTimeProvider? time = null)
    {
        var h = new Harness(dir: dir, devices: devices, time: time);
        if (devices == null)
        {
            h.Devices.Add("pump1").Command("Start", null, "speed").Command("Stop").Command("Feed");
        }
        return h;
    }

    private static string[] Calls(Harness h) => h.Devices.Devices["pump1"].Calls.ToArray();

    /// <summary>跑到 waitFor 出现，然后模拟 Runtime 关闭；返回检查点所在目录和共用的设备、时钟。</summary>
    private static async Task<(string Dir, FakeFlowDevices Devices, Microsoft.Extensions.Time.Testing.FakeTimeProvider Time)> RunUntilShutdown(string project, Func<Harness, Task> waitFor)
    {
        var h = New();
        await h.DeployAsync(project);
        await h.StartAsync();
        await waitFor(h);
        await h.Runtime.ShutdownAsync();
        await h.DisposeAsync();
        Assert.True(File.Exists(h.Options.CheckpointFile), "关闭时检查点要留着");
        return (h.Dir, h.Devices, h.Time);
    }

    [Fact]
    public async Task Resume_next_skips_the_interrupted_wait_and_does_not_repeat_finished_commands()
    {
        var project = Project(new[] { "pump1" }, Dev("feed", "pump1", "Feed"), Wait("w", 2, "Hours"), Dev("stop", "pump1", "Stop"));
        var (dir, devices, time) = await RunUntilShutdown(project, h => h.WaitInteractionAsync(InteractionKind.Countdown));
        while (devices.Devices["pump1"].Calls.TryDequeue(out _)) { }

        await using var h = New(dir, devices, time);
        await h.Runtime.RecoverAsync(CancellationToken.None);
        Assert.Equal(FlowRunState.Recovering, h.Runtime.Current!.State);
        await Harness.Until(() => devices.SafeStateCalls.Any(c => c.StartsWith("Recovery:", StringComparison.Ordinal)), "恢复前进入安全态");   // 默认：等人选之前设备进入安全态
        Assert.Equal(1, devices.Leases);

        var ask = await h.WaitInteractionAsync(InteractionKind.Recovery);
        Assert.Contains(ask.Options, o => o.Id == "resume-next");
        Assert.Contains("w", ask.Message);
        await Task.Delay(50);
        Assert.Empty(Calls(h));   // 没人选之前什么都不做

        h.Interactions.Respond(ask.InteractionId, "resume-next");
        var run = await h.WaitEndAsync();
        Assert.Equal(FlowRunState.Completed, run.State);
        Assert.True(run.Recovered);
        Assert.Equal(new[] { "Stop()" }, Calls(h));   // Feed 不重复，等待跳过
        Assert.Equal(0, devices.Leases);
        Assert.False(File.Exists(h.Options.CheckpointFile));
    }

    [Fact]
    public async Task Resume_here_waits_only_the_remaining_time()
    {
        var project = Project(new[] { "pump1" }, Wait("w", 2, "Hours"), Dev("stop", "pump1", "Stop"));
        var (dir, devices, time) = await RunUntilShutdown(project, async h =>
        {
            await h.WaitInteractionAsync(InteractionKind.Countdown);
            h.Time.Advance(TimeSpan.FromMinutes(90));
            await Task.Delay(20);
        });

        await using var h = New(dir, devices, time);
        await h.Runtime.RecoverAsync(CancellationToken.None);
        var ask = await h.WaitInteractionAsync(InteractionKind.Recovery);
        h.Interactions.Respond(ask.InteractionId, "resume-here");

        var countdown = await h.WaitInteractionAsync(InteractionKind.Countdown);
        Assert.Equal(TimeSpan.FromMinutes(30), countdown.Deadline - time.GetLocalNow());
        time.Advance(TimeSpan.FromMinutes(30));
        var run = await h.WaitEndAsync();
        Assert.Equal(FlowRunState.Completed, run.State);
        Assert.Equal(new[] { "Stop()" }, Calls(h));
    }

    [Fact]
    public async Task Resume_inside_a_loop_continues_the_same_iteration()
    {
        var project = Project(new[] { "pump1" },
            Logic("loop", "Loop", new() { ["LoopType"] = "FixedCount", ["LoopCount"] = "3", ["WaitTime"] = 0 },
                Dev("feed", "pump1", "Feed"),
                Wait("w", 10).Exec("LoopChildIndex", 1)),
            Dev("stop", "pump1", "Stop"));

        // 跑到第 2 次（i=1）的等待时关闭
        var (dir, devices, time) = await RunUntilShutdown(project, async h =>
        {
            await h.WaitInteractionAsync(InteractionKind.Countdown);
            h.Time.Advance(TimeSpan.FromSeconds(10));
            await Harness.Until(() => h.Devices.Devices["pump1"].Calls.Count == 2, "第二次加料");
            await h.WaitInteractionAsync(InteractionKind.Countdown);
        });
        while (devices.Devices["pump1"].Calls.TryDequeue(out _)) { }

        await using var h = New(dir, devices, time);
        await h.Runtime.RecoverAsync(CancellationToken.None);
        Assert.Equal(1, h.Runtime.GetVariables("current")!["i"]);
        var ask = await h.WaitInteractionAsync(InteractionKind.Recovery);
        h.Interactions.Respond(ask.InteractionId, "resume-next");

        // 跳过第 2 次的等待，接着做第 3 次（加料 + 等待），然后 Stop
        await h.WaitInteractionAsync(InteractionKind.Countdown);
        time.Advance(TimeSpan.FromSeconds(10));
        var run = await h.WaitEndAsync();
        Assert.Equal(FlowRunState.Completed, run.State);
        Assert.Equal(new[] { "Feed()", "Stop()" }, Calls(h));
        Assert.Equal(2, h.Runtime.GetVariables(run.RunId)!["i"]);
    }

    [Fact]
    public async Task Safe_stop_ends_the_recovered_run()
    {
        var project = Project(new[] { "pump1" }, Wait("w", 2, "Hours"), Dev("stop", "pump1", "Stop"));
        var (dir, devices, time) = await RunUntilShutdown(project, h => h.WaitInteractionAsync(InteractionKind.Countdown));

        await using var h = New(dir, devices, time);
        await h.Runtime.RecoverAsync(CancellationToken.None);
        var ask = await h.WaitInteractionAsync(InteractionKind.Recovery);
        h.Interactions.Respond(ask.InteractionId, "safe-stop");

        var run = await h.WaitEndAsync();
        Assert.Equal(FlowRunState.Stopped, run.State);
        Assert.Empty(Calls(h));
        Assert.Equal(0, devices.Leases);
        Assert.False(File.Exists(h.Options.CheckpointFile));
    }

    [Fact]
    public async Task Finished_main_flow_is_not_repeated_while_a_background_loop_resumes()
    {
        // 主流程已经做完、只剩后台循环在等的时候关闭：续跑只拉起后台循环，Feed / Stop 不再执行
        var project = Project(new[] { "pump1" },
            Dev("feed", "pump1", "Feed"),
            Logic("bg", "Loop", new() { ["LoopType"] = "FixedCount", ["LoopCount"] = "1", ["ExecutionMode"] = "Asynchronous" }, Wait("w", 2, "Hours")),
            Dev("stop", "pump1", "Stop"));
        var (dir, devices, time) = await RunUntilShutdown(project, async h =>
        {
            await h.WaitInteractionAsync(InteractionKind.Countdown);
            await Harness.Until(() => h.Devices.Devices["pump1"].Calls.Count == 2, "主流程做完");
        });
        while (devices.Devices["pump1"].Calls.TryDequeue(out _)) { }

        await using var h = New(dir, devices, time);
        await h.Runtime.RecoverAsync(CancellationToken.None);
        var ask = await h.WaitInteractionAsync(InteractionKind.Recovery);
        h.Interactions.Respond(ask.InteractionId, "resume-here");
        var countdown = await h.WaitInteractionAsync(InteractionKind.Countdown);
        time.Advance(TimeSpan.FromHours(2));
        var run = await h.WaitEndAsync();
        Assert.Equal(FlowRunState.Completed, run.State);
        Assert.Empty(Calls(h));
    }

    [Fact]
    public async Task Completed_command_is_not_resent_even_if_resuming_at_the_node()
    {
        // 设备命令做完后、节点结束前关闭：检查点里它已标记做完，「从中断的节点续跑」也不再发
        var release = new TaskCompletionSource();
        var devices = new FakeFlowDevices();
        devices.Add("pump1").Command("Feed").Command("Stop");
        var project = Project(new[] { "pump1" }, Dev("feed", "pump1", "Feed"), Dev("stop", "pump1", "Stop"));

        var h1 = New(devices: devices);
        await h1.DeployAsync(project);
        // 让 Stop 卡住：在 Stop 发出前关闭，Feed 一定已做完
        devices.Devices["pump1"].Commands.RemoveAll(c => c.Name == "Stop");
        devices.Devices["pump1"].Command("Stop", async _ => { await release.Task; return FakeDevice.Output(); });
        await h1.StartAsync();
        await Harness.Until(() => devices.Devices["pump1"].Calls.Count == 2, "Stop 已发出");
        var shutdown = h1.Runtime.ShutdownAsync();
        release.SetResult();
        await shutdown;
        await h1.DisposeAsync();
        while (devices.Devices["pump1"].Calls.TryDequeue(out _)) { }

        await using var h = New(h1.Dir, devices, h1.Time);
        await h.Runtime.RecoverAsync(CancellationToken.None);
        var ask = await h.WaitInteractionAsync(InteractionKind.Recovery);
        h.Interactions.Respond(ask.InteractionId, "resume-here");
        var run = await h.WaitEndAsync();
        Assert.Equal(FlowRunState.Completed, run.State);
        Assert.Empty(Calls(h));   // Feed 早就做完，Stop 在关闭前也返回了：都不重发
    }

    [Fact]
    public async Task Checkpoint_survives_nan_outputs()
    {
        var devices = new FakeFlowDevices();
        devices.Add("pump1").Command("Read", _ => Task.FromResult(FakeDevice.Output(("v", double.NaN)))).Command("Stop");
        var (dir, _, time) = await RunUntilShutdownWith(devices, Project(new[] { "pump1" }, Dev("r", "pump1", "Read"), Wait("w", 1, "Hours"), Dev("s", "pump1", "Stop")));
        await using var h = New(dir, devices, time);
        await h.Runtime.RecoverAsync(CancellationToken.None);
        Assert.Equal(FlowRunState.Recovering, h.Runtime.Current!.State);
    }

    private static async Task<(string Dir, FakeFlowDevices Devices, Microsoft.Extensions.Time.Testing.FakeTimeProvider Time)> RunUntilShutdownWith(FakeFlowDevices devices, string project)
    {
        var h = New(devices: devices);
        await h.DeployAsync(project);
        await h.StartAsync();
        await h.WaitInteractionAsync(InteractionKind.Countdown);
        await h.Runtime.ShutdownAsync();
        await h.DisposeAsync();
        return (h.Dir, h.Devices, h.Time);
    }

    [Fact]
    public async Task Corrupt_checkpoint_is_set_aside()
    {
        await using var h = New();
        await File.WriteAllTextAsync(h.Options.CheckpointFile, "{ not json");
        await h.Runtime.RecoverAsync(CancellationToken.None);
        Assert.Null(h.Runtime.Current);
        Assert.Single(Directory.GetFiles(h.Dir, "*.bad"));
    }
}
