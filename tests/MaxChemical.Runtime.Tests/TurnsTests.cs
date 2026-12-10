using MaxChemical.Contracts;
using MaxChemical.Runtime.Core.Flows;
using MaxChemical.Runtime.Tests.Support;
using static MaxChemical.Runtime.Tests.Support.Mcp;

namespace MaxChemical.Runtime.Tests;

/// <summary>资源调度第 2 批：轮流用的设备按步骤借还（ISA-88 申请 / 释放）、「连着用」、谁先给、交出去之前、要人看、同时用的名额。</summary>
public class TurnsTests
{
    // arm 是轮流用的机械手：Move 指令要等 gate 放行才做完；Home 是交出去之前做的；scale 是天平
    private sealed class Rig
    {
        public required Harness H;
        public TaskCompletionSource Gate = new(TaskCreationOptions.RunContinuationsAsynchronously);
        public int Homes;
        public bool HomeFails;
    }

    private static Rig New(FlowOptions? options = null, string? dir = null, FakeFlowDevices? devices = null, Microsoft.Extensions.Time.Testing.FakeTimeProvider? time = null)
    {
        var h = new Harness(options, dir, devices, time);
        var rig = new Rig { H = h };
        if (devices == null)
        {
            h.Devices.Add("pump1").Command("Start").Command("Stop");
            h.Devices.Add("pump2").Command("Start").Command("Stop");
            h.Devices.Add("arm")
                .Command("Move", async _ => { await rig.Gate.Task; return FakeDevice.Output(("ok", true)); })
                .Command("Wave")
                .Command("Home", _ =>
                {
                    Interlocked.Increment(ref rig.Homes);
                    return rig.HomeFails ? throw new InvalidOperationException("卡住了") : Task.FromResult(FakeDevice.Output(("ok", true)));
                });
            h.Devices.Add("scale").Command("Weigh");
        }
        return rig;
    }

    private static void Turns(Harness h, string id, string? handOver = null, string priority = "urgent")
        => h.Usage.Set(new DeviceUsageDto(id, "turns", Priority: priority, HandOverCommand: handOver), "测试", null);

    private static Task WaitState(Harness h, string runId, params FlowRunState[] states)
        => Harness.Until(() => h.Runtime.GetRun(runId) is { } r && states.Contains(r.State), $"{runId} 到 {string.Join("/", states)}");

    private static Task Waiting(Harness h, string runId)
        => Harness.Until(() => h.Runtime.GetRun(runId)?.Waiting != null, $"{runId} 在等");

    private static async Task<FlowRunDto> Start(Harness h, string project)
    {
        await h.DeployAsync(project);
        return await h.StartAsync();
    }

    [Fact]
    public async Task A_turns_device_is_borrowed_for_one_step_and_given_back()
    {
        var rig = New();
        await using var h = rig.H;
        Turns(h, "arm", handOver: "Home");
        var a = await Start(h, Project(new[] { "pump1", "arm" }, Dev("a1", "pump1", "Start"), Dev("a2", "arm", "Move"), Dev("a3", "pump1", "Stop")));
        await Harness.Until(() => h.Runtime.Arbiter.OwnerOf("arm") == a.RunId, "A 借到机械手");
        Assert.Equal(new[] { "arm", "pump1" }, h.Runtime.GetRun(a.RunId)!.DeviceIds);
        Assert.Equal(new[] { "arm" }, h.Runtime.GetRun(a.RunId)!.TurnDeviceIds);

        // B 用别的泵，也要机械手：开始得了，到那一步排队
        var b = await Start(h, Project(new[] { "pump2", "arm" }, Dev("b1", "pump2", "Start"), Dev("b2", "arm", "Move"), Dev("b3", "pump2", "Stop")));
        await Waiting(h, b.RunId);
        var w = h.Runtime.GetRun(b.RunId)!.Waiting!;
        Assert.Equal(new[] { "arm" }, w.DeviceIds);
        Assert.Equal(new[] { "测试流程" }, w.HeldBy);
        Assert.Equal(0, w.Ahead);
        Assert.Contains(h.Runtime.UseStateOf("arm").Waiting, x => x.RunId == b.RunId);

        rig.Gate.SetResult();   // A 的这一步做完：先回原点再还，B 接着借
        await WaitState(h, a.RunId, FlowRunState.Completed);
        await WaitState(h, b.RunId, FlowRunState.Completed);
        Assert.Equal(2, rig.Homes);
        Assert.Null(h.Runtime.Arbiter.OwnerOf("arm"));
        Assert.Empty(h.Runtime.Allocations());
    }

    [Fact]
    public async Task Hold_keeps_several_devices_for_the_whole_block()
    {
        var rig = New();
        await using var h = rig.H;
        Turns(h, "arm");
        Turns(h, "scale");
        var a = await Start(h, Project(new[] { "pump1", "arm", "scale" },
            Logic("hold", "Hold", new() { ["Urgent"] = false }, Dev("h1", "arm", "Move"), Dev("h2", "scale", "Weigh"))));
        await Harness.Until(() => h.Runtime.Arbiter.OwnerOf("scale") == a.RunId, "A 一起借到机械手和天平");
        Assert.Equal(a.RunId, h.Runtime.Arbiter.OwnerOf("arm"));

        // B 只要天平：A 的「连着用」还没做完，天平不给（中间不让）
        var b = await Start(h, Project(new[] { "pump2", "scale" }, Dev("b1", "scale", "Weigh")));
        await Waiting(h, b.RunId);
        Assert.Equal(FlowRunState.Running, h.Runtime.GetRun(b.RunId)!.State);

        rig.Gate.SetResult();
        await WaitState(h, a.RunId, FlowRunState.Completed);
        await WaitState(h, b.RunId, FlowRunState.Completed);
        Assert.Contains("Weigh()", h.Devices.Devices["scale"].Calls);
    }

    [Fact]
    public async Task Urgent_goes_first_unless_the_device_is_first_come_first_served()
    {
        foreach (var priority in new[] { "urgent", "fifo" })
        {
            var rig = New();
            await using var h = rig.H;
            Turns(h, "arm", priority: priority);
            h.Devices.Add("pump3").Command("Start");
            h.Devices.Devices["scale"].Commands.Clear();
            var a = await Start(h, Project(new[] { "pump1", "arm" }, Dev("a", "arm", "Move")));
            await Harness.Until(() => h.Runtime.Arbiter.OwnerOf("arm") == a.RunId, "A 借着");
            var b = await Start(h, Project(new[] { "pump2", "arm" }, Logic("hb", "Hold", null, Dev("b", "arm", "Home"))));
            await Waiting(h, b.RunId);
            h.Time.Advance(TimeSpan.FromSeconds(1));
            var c = await Start(h, Project(new[] { "pump3", "arm" }, Logic("hc", "Hold", new() { ["Urgent"] = true }, Dev("c", "arm", "Wave"))));
            await Waiting(h, c.RunId);
            Assert.Equal(priority == "urgent" ? 0 : 1, h.Runtime.GetRun(c.RunId)!.Waiting!.Ahead);

            rig.Gate.SetResult();
            await WaitState(h, b.RunId, FlowRunState.Completed);
            await WaitState(h, c.RunId, FlowRunState.Completed);
            // 机械手先做的是谁的：B 做 Home、C 做 Wave
            var did = h.Devices.Devices["arm"].Calls.Where(x => x is "Home()" or "Wave()").ToArray();
            Assert.Equal(priority == "urgent" ? new[] { "Wave()", "Home()" } : new[] { "Home()", "Wave()" }, did);
        }
    }

    [Fact]
    public async Task A_failed_hand_over_needs_a_person_before_the_device_is_lent_again()
    {
        var rig = New();
        await using var h = rig.H;
        Turns(h, "arm", handOver: "Home");
        rig.HomeFails = true;
        rig.Gate.SetResult();
        var a = await Start(h, Project(new[] { "pump1", "arm" }, Dev("a", "arm", "Move")));
        await WaitState(h, a.RunId, FlowRunState.Completed);
        Assert.Contains("卡住了", h.Runtime.Arbiter.AttentionOf("arm"));

        var b = await Start(h, Project(new[] { "pump2", "arm" }, Dev("b", "arm", "Move")));
        await Waiting(h, b.RunId);
        Assert.Equal(new[] { "要人看" }, h.Runtime.GetRun(b.RunId)!.Waiting!.HeldBy);

        rig.HomeFails = false;
        Assert.True(h.Runtime.Arbiter.ClearAttention("arm"));
        await WaitState(h, b.RunId, FlowRunState.Completed);
    }

    [Fact]
    public async Task Waiting_too_long_follows_the_hold_setting()
    {
        var rig = New();
        await using var h = rig.H;
        Turns(h, "arm");
        var a = await Start(h, Project(new[] { "pump1", "arm" }, Dev("a", "arm", "Move")));
        await Harness.Until(() => h.Runtime.Arbiter.OwnerOf("arm") == a.RunId, "A 借着");

        // 等 1 min 等不到就按出错处理（默认的出错策略：中止）
        var b = await Start(h, Project(new[] { "pump2", "arm" }, Logic("hb", "Hold", new() { ["MaxWaitMinutes"] = "1", ["OnTimeout"] = "error" }, Dev("b", "arm", "Move"))));
        await Waiting(h, b.RunId);
        Assert.Equal(60, h.Runtime.GetRun(b.RunId)!.Waiting!.MaxWaitSeconds);
        h.Time.Advance(TimeSpan.FromMinutes(1.1));
        await WaitState(h, b.RunId, FlowRunState.Error);
        Assert.Contains("还没轮到", h.Runtime.GetRun(b.RunId)!.Error);
        Assert.Empty(h.Runtime.UseStateOf("arm").Waiting);

        // 设了暂停：暂停这个实验，接着等；轮到以后要人点接着跑
        var c = await Start(h, Project(new[] { "pump2", "arm" }, Logic("hc", "Hold", new() { ["MaxWaitMinutes"] = "1", ["OnTimeout"] = "pause" }, Dev("c", "arm", "Home"))));
        await Waiting(h, c.RunId);
        h.Time.Advance(TimeSpan.FromMinutes(1.1));
        await WaitState(h, c.RunId, FlowRunState.Paused);
        Assert.Contains("超过 1 min", h.Runtime.GetRun(c.RunId)!.Pause!.Reason);
        rig.Gate.SetResult();
        await WaitState(h, a.RunId, FlowRunState.Completed);
        await Task.Delay(100);
        Assert.Null(h.Runtime.Arbiter.OwnerOf("arm"));   // 暂停着：轮到了也先还回去，不占着干等人
        Assert.DoesNotContain("Home()", h.Devices.Devices["arm"].Calls);
        await h.Runtime.ResumeAsync(c.RunId);
        await WaitState(h, c.RunId, FlowRunState.Completed);
    }

    [Fact]
    public async Task Stopping_a_run_while_it_waits_or_holds_gives_everything_back()
    {
        var rig = New();
        await using var h = rig.H;
        Turns(h, "arm");
        var a = await Start(h, Project(new[] { "pump1", "arm" }, Dev("a", "arm", "Move")));
        await Harness.Until(() => h.Runtime.Arbiter.OwnerOf("arm") == a.RunId, "A 借着");
        var b = await Start(h, Project(new[] { "pump2", "arm" }, Dev("b", "arm", "Move")));
        await Waiting(h, b.RunId);

        await h.Runtime.StopAsync(b.RunId, "测试");   // 在等的被停止：不排了
        Assert.Empty(h.Runtime.UseStateOf("arm").Waiting);
        var stop = h.Runtime.StopAsync(a.RunId, "测试");   // 借着的被停止：命令放弃以后还回来
        rig.Gate.SetResult();
        await stop;
        await WaitState(h, a.RunId, FlowRunState.Stopped);
        Assert.Null(h.Runtime.Arbiter.OwnerOf("arm"));
        Assert.Empty(h.Runtime.Allocations());
    }

    [Fact]
    public async Task Emergency_stop_while_borrowed_skips_the_hand_over_and_needs_a_person()
    {
        var rig = New();
        await using var h = rig.H;
        Turns(h, "arm", handOver: "Home");
        var a = await Start(h, Project(new[] { "pump1", "arm" }, Dev("a", "arm", "Move")));
        await Harness.Until(() => h.Runtime.Arbiter.OwnerOf("arm") == a.RunId, "A 借着");
        h.Runtime.CancelForEmergency();
        rig.Gate.SetResult();
        await WaitState(h, a.RunId, FlowRunState.Stopped);
        Assert.Equal(0, rig.Homes);
        Assert.Contains("急停", h.Runtime.Arbiter.AttentionOf("arm"));

        // 没设交出去之前指令的也一样要人看
        h.Runtime.Arbiter.ClearAttention("arm");
        h.Usage.Set(new DeviceUsageDto("arm", "turns"), "测试", null);
        rig.Gate = new TaskCompletionSource(TaskCreationOptions.RunContinuationsAsynchronously);
        var b = await Start(h, Project(new[] { "pump2", "arm" }, Dev("b", "arm", "Move")));
        await Harness.Until(() => h.Runtime.Arbiter.OwnerOf("arm") == b.RunId, "B 借着");
        h.Runtime.CancelForEmergency();
        rig.Gate.SetResult();
        await WaitState(h, b.RunId, FlowRunState.Stopped);
        Assert.Contains("急停", h.Runtime.Arbiter.AttentionOf("arm"));
    }

    [Fact]
    public async Task Shared_devices_have_a_number_of_places()
    {
        var rig = New();
        await using var h = rig.H;
        h.Devices.Add("chiller").Command("Cool");
        h.Usage.Set(new DeviceUsageDto("chiller", "shared", Capacity: 1), "测试", null);
        await Start(h, Project(new[] { "pump1", "chiller" }, Dev("a", "chiller", "Cool"), Wait("w", 1, "Hours")));
        await h.DeployAsync(Project(new[] { "pump2", "chiller" }, Dev("b", "chiller", "Cool"), Wait("w", 1, "Hours")));
        var ex = await Assert.ThrowsAsync<UnitBusyException>(() => h.StartAsync());
        Assert.Contains("最多 1 个实验同时用", ex.Message);

        h.Usage.Set(new DeviceUsageDto("chiller", "shared", Capacity: 2), "测试", null);
        var b = await h.StartAsync();
        Assert.Equal(2, h.Runtime.UseStateOf("chiller").Holders.Count);
        Assert.Null(h.Runtime.Arbiter.OwnerOf("chiller"));
        Assert.Contains("chiller", h.Runtime.GetRun(b.RunId)!.DeviceIds!);
    }

    [Fact]
    public async Task Two_branches_of_the_same_run_take_turns_too()
    {
        var rig = New();
        await using var h = rig.H;
        Turns(h, "arm");
        // 一路在「连着用」里借着机械手，另一路也要用：得等
        var a = await Start(h, Project(new[] { "pump1", "arm" },
            Logic("par", "Parallel", new() { ["WaitStrategy"] = "WaitAll" },
                Logic("hold", "Hold", null, Dev("m", "arm", "Move")).Exec("BranchIndex", 0),
                Dev("other", "arm", "Home").Exec("BranchIndex", 1))));
        await Harness.Until(() => h.Runtime.Arbiter.OwnerOf("arm") == a.RunId, "借着");
        // 两路谁先借到都行，另一路一定在等（不会两路同时动机械手）
        await Harness.Until(() => rig.Homes == 1 || h.Runtime.GetRun(a.RunId)?.Waiting != null, "一路借着、一路在等");
        if (rig.Homes == 0) Assert.Single(h.Runtime.Arbiter.TurnsHeldBy(a.RunId));
        rig.Gate.SetResult();
        await WaitState(h, a.RunId, FlowRunState.Completed);
        Assert.Equal(1, rig.Homes);
    }

    [Fact]
    public async Task A_paused_run_does_not_keep_a_device_it_was_waiting_for()
    {
        var rig = New();
        await using var h = rig.H;
        Turns(h, "arm");
        var a = await Start(h, Project(new[] { "pump1", "arm" }, Dev("a", "arm", "Move")));
        await Harness.Until(() => h.Runtime.Arbiter.OwnerOf("arm") == a.RunId, "A 借着");
        var b = await Start(h, Project(new[] { "pump2", "arm" }, Dev("b", "arm", "Home")));
        await Waiting(h, b.RunId);
        await h.Runtime.PauseAsync(b.RunId, new PauseRequest(KeepDevices: true));
        rig.Gate.SetResult();
        await WaitState(h, a.RunId, FlowRunState.Completed);
        await Task.Delay(100);
        Assert.Null(h.Runtime.Arbiter.OwnerOf("arm"));   // 轮到了也不占着干等人
        Assert.Equal(0, rig.Homes);
        await h.Runtime.ResumeAsync(b.RunId);
        await WaitState(h, b.RunId, FlowRunState.Completed);
        Assert.Equal(1, rig.Homes);
    }

    [Fact]
    public async Task Background_work_inside_a_hold_is_not_allowed()
    {
        var rig = New();
        await using var h = rig.H;
        var d = await h.DeployAsync(Project(new[] { "arm" }, Logic("o", "Hold", null,
            Logic("p", "Parallel", new() { ["WaitStrategy"] = "NoWait" }, Dev("x", "arm", "Home").Exec("BranchIndex", 0)))));
        Assert.False(d.CanRun);
        Assert.Contains(d.Diagnostics, x => x.NodeId == "o" && x.Message.Contains("不等各路都做完"));
    }

    [Fact]
    public async Task Hold_inside_hold_is_not_allowed()
    {
        var rig = New();
        await using var h = rig.H;
        var d = await h.DeployAsync(Project(new[] { "arm" }, Logic("o", "Hold", null, Logic("i", "Hold", null, Dev("x", "arm", "Home")))));
        Assert.False(d.CanRun);
        Assert.Contains(d.Diagnostics, x => x.NodeId == "i" && x.Message.Contains("不能再套"));
    }

    [Fact]
    public async Task Devices_borrowed_before_a_restart_need_a_person_first()
    {
        string dir;
        FakeFlowDevices devices;
        Microsoft.Extensions.Time.Testing.FakeTimeProvider time;
        {
            var rig = New();
            var h = rig.H;
            Turns(h, "arm");
            var a = await Start(h, Project(new[] { "pump1", "arm" }, Logic("hold", "Hold", null, Dev("a", "arm", "Move"))));
            await Harness.Until(() => h.Runtime.Arbiter.OwnerOf("arm") == a.RunId, "借着");
            await Harness.Until(() => h.Store.Files().Count == 1, "检查点");
            await Task.Delay(100);
            var shutdown = h.Runtime.ShutdownAsync();   // 检查点先冻结（记着正借着机械手），再让命令回来
            rig.Gate.SetResult();
            await shutdown;
            await h.DisposeAsync();
            (dir, devices, time) = (h.Dir, h.Devices, h.Time);
        }

        var rig2 = New(dir: dir, devices: devices, time: time);
        await using var h2 = rig2.H;
        await h2.Runtime.RecoverAsync(CancellationToken.None);
        Assert.Contains("重启前", h2.Runtime.Arbiter.AttentionOf("arm"));
    }
}
