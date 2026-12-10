using MaxChemical.Contracts;
using MaxChemical.Runtime.Core.Flows;
using MaxChemical.Runtime.Core.Interlocks;
using MaxChemical.Runtime.Tests.Support;
using static MaxChemical.Runtime.Tests.Support.Mcp;

namespace MaxChemical.Runtime.Tests;

/// <summary>几个实验同时跑：设备整个分给一次运行（ISA-88 单元分配），暂停 / 停止只动自己的设备，急停停全部，每次运行一份检查点。</summary>
public class ConcurrencyTests
{
    private static Harness New(FlowOptions? options = null, string? dir = null, FakeFlowDevices? devices = null, Microsoft.Extensions.Time.Testing.FakeTimeProvider? time = null)
    {
        var h = new Harness(options, dir, devices, time);
        if (devices == null)
        {
            h.Devices.Add("pump1").Command("Start").Command("Stop");
            h.Devices.Add("pump2").Command("Start").Command("Stop");
        }
        return h;
    }

    // 开泵 → 等 1 小时 → 停泵
    private static string Long(string pump) => Project(new[] { pump }, Dev("s-" + pump, pump, "Start"), Wait("w-" + pump, 1, "Hours"), Dev("e-" + pump, pump, "Stop"));

    private static async Task<(FlowRunDto A, FlowRunDto B)> StartTwo(Harness h)
    {
        await h.DeployAsync(Long("pump1"));
        var a = await h.StartAsync();
        await h.DeployAsync(Long("pump2"));   // A 在跑也能部署别的项目
        var b = await h.StartAsync();
        await Harness.Until(() => h.Interactions.GetPending().Count(i => i.Kind == InteractionKind.Countdown) == 2, "两个都在等");
        return (a, b);
    }

    private static Task WaitState(Harness h, string runId, params FlowRunState[] states)
        => Harness.Until(() => h.Runtime.GetRun(runId) is { } r && states.Contains(r.State), $"{runId} 到 {string.Join("/", states)}");

    [Fact]
    public async Task Two_runs_on_different_devices_run_side_by_side()
    {
        await using var h = New();
        var (a, b) = await StartTwo(h);

        Assert.Equal(2, h.Runtime.Active().Count);
        var units = h.Runtime.Allocations().ToDictionary(x => x.DeviceId, x => x.RunId);
        Assert.Equal(a.RunId, units["pump1"]);
        Assert.Equal(b.RunId, units["pump2"]);
        Assert.Equal(new[] { "pump1" }, h.Runtime.GetRun(a.RunId)!.DeviceIds);

        h.Time.Advance(TimeSpan.FromHours(1));
        await WaitState(h, a.RunId, FlowRunState.Completed);
        await WaitState(h, b.RunId, FlowRunState.Completed);
        Assert.Empty(h.Runtime.Active());
        Assert.Empty(h.Runtime.Allocations());
        Assert.Contains("Stop()", h.Devices.Devices["pump1"].Calls);
        Assert.Contains("Stop()", h.Devices.Devices["pump2"].Calls);
        Assert.False(h.HasCheckpoint);
    }

    [Fact]
    public async Task A_device_in_use_waits_until_the_run_ends()
    {
        await using var h = New();
        await h.DeployAsync(Long("pump1"));
        var a = await h.StartAsync();

        var ex = await Assert.ThrowsAsync<UnitBusyException>(() => h.StartAsync());
        Assert.Contains("正被「测试流程」用着", ex.Message);
        Assert.Equal(new[] { a.RunId }, ex.Owners);
        Assert.Single(h.Runtime.Active());   // 没开始的那次没有留下任何东西

        await h.Runtime.StopAsync(a.RunId, "测试");
        var b = await h.StartAsync();         // 放回来以后就能用
        Assert.Equal(b.RunId, h.Runtime.Arbiter.OwnerOf("pump1"));
    }

    [Fact]
    public async Task Stop_and_pause_only_touch_the_runs_own_devices()
    {
        await using var h = New();
        var (a, b) = await StartTwo(h);
        var p1 = h.Devices.Devices["pump1"];
        var p2 = h.Devices.Devices["pump2"];

        await h.Runtime.PauseAsync(a.RunId);
        Assert.True(p1.PauseCalls > 0);
        Assert.Equal(0, p2.PauseCalls);
        await h.Runtime.ResumeAsync(a.RunId);
        Assert.Equal(0, p2.ResumeCalls);

        await h.Runtime.StopAsync(a.RunId, "测试");
        Assert.Equal(FlowRunState.Stopped, h.Runtime.GetRun(a.RunId)!.State);
        Assert.True(p1.StopCalls > 0);
        Assert.Equal(0, p2.StopCalls);
        Assert.Equal(FlowRunState.Running, h.Runtime.GetRun(b.RunId)!.State);
        Assert.Null(h.Runtime.Arbiter.OwnerOf("pump1"));
        Assert.Equal(b.RunId, h.Runtime.Arbiter.OwnerOf("pump2"));
    }

    [Fact]
    public async Task Emergency_stop_stops_every_run()
    {
        await using var h = New();
        var (a, b) = await StartTwo(h);

        var runs = h.Runtime.CancelForEmergency();
        Assert.Equal(2, runs.Count);
        await WaitState(h, a.RunId, FlowRunState.Stopped);
        await WaitState(h, b.RunId, FlowRunState.Stopped);
        Assert.Empty(h.Runtime.Allocations());
    }

    [Fact]
    public async Task At_most_the_configured_number_of_runs()
    {
        await using var h = New(new FlowOptions { MaxConcurrentRuns = 1 });
        await h.DeployAsync(Long("pump1"));
        await h.StartAsync();
        await h.DeployAsync(Long("pump2"));
        // 满了算「等着」（排队、DOE 不当成没做成）
        var ex = await Assert.ThrowsAsync<UnitBusyException>(() => h.StartAsync());
        Assert.Equal(409, ex.Status);
        Assert.Contains("同一时间只能运行一个流程", ex.Message);

        // 部署再开始：满了就不部署
        var before = h.Runtime.GetDeployment()!.FlowVersion;
        await Assert.ThrowsAsync<UnitBusyException>(() => h.Runtime.DeployAndStartAsync(ProjectArchive.Parse(Long("pump2")), false, new StartRunRequest(), CancellationToken.None, versionLabel: "v9"));
        Assert.Equal(before, h.Runtime.GetDeployment()!.FlowVersion);
    }

    [Fact]
    public async Task Start_refuses_when_the_deployment_changed_underneath()
    {
        await using var h = New();
        var first = await h.DeployAsync(Long("pump1"));
        await h.DeployAsync(Long("pump2"));
        var ex = await Assert.ThrowsAsync<FlowRuntimeException>(() => h.StartAsync(new StartRunRequest(DeploymentVersion: first.FlowVersion)));
        Assert.Equal(409, ex.Status);
        Assert.Empty(h.Runtime.Active());
    }

    [Fact]
    public async Task Deploy_and_start_does_not_deploy_when_the_devices_are_busy()
    {
        await using var h = New();
        await h.DeployAsync(Long("pump1"));
        var a = await h.StartAsync();
        var before = h.Runtime.GetDeployment()!.FlowVersion;

        var archive = ProjectArchive.Parse(Long("pump1"));
        await Assert.ThrowsAsync<UnitBusyException>(() => h.Runtime.DeployAndStartAsync(archive, false, new StartRunRequest(), CancellationToken.None, versionLabel: "v2"));
        Assert.Equal(before, h.Runtime.GetDeployment()!.FlowVersion);   // 没部署

        var (_, b) = await h.Runtime.DeployAndStartAsync(ProjectArchive.Parse(Long("pump2")), false, new StartRunRequest(), CancellationToken.None, versionLabel: "v1");
        Assert.Equal(2, h.Runtime.Active().Count);
        Assert.Equal(b.RunId, h.Runtime.Arbiter.OwnerOf("pump2"));
        Assert.Equal(a.RunId, h.Runtime.Arbiter.OwnerOf("pump1"));
    }

    [Fact]
    public async Task Every_run_keeps_its_own_checkpoint_and_comes_back_after_a_restart()
    {
        string dir;
        FakeFlowDevices devices;
        Microsoft.Extensions.Time.Testing.FakeTimeProvider time;
        string idA, idB;
        {
            var h = New();
            var (a, b) = await StartTwo(h);
            (idA, idB) = (a.RunId, b.RunId);
            await Harness.Until(() => h.Store.Files().Count == 2, "两份检查点");
            await h.Runtime.ShutdownAsync();
            await h.DisposeAsync();
            Assert.Equal(2, h.Store.Files().Count);
            (dir, devices, time) = (h.Dir, h.Devices, h.Time);
        }

        await using var h2 = New(dir: dir, devices: devices, time: time);
        await h2.Runtime.RecoverAsync(CancellationToken.None);
        var active = h2.Runtime.Active();
        Assert.Equal(new[] { idA, idB }.OrderBy(x => x), active.Select(r => r.RunId).OrderBy(x => x));
        Assert.All(active, r => Assert.Equal(FlowRunState.Recovering, r.State));
        Assert.Equal(idA, h2.Runtime.Arbiter.OwnerOf("pump1"));
        Assert.Equal(idB, h2.Runtime.Arbiter.OwnerOf("pump2"));

        await Harness.Until(() => h2.Interactions.GetPending().Count(i => i.Kind == InteractionKind.Recovery) == 2, "两个都问怎么续跑");
        foreach (var ask in h2.Interactions.GetPending().Where(i => i.Kind == InteractionKind.Recovery).ToList())
            h2.Interactions.Respond(ask.InteractionId, "safe-stop");
        await WaitState(h2, idA, FlowRunState.Stopped);
        await WaitState(h2, idB, FlowRunState.Stopped);
        Assert.False(h2.HasCheckpoint);
        // 安全停止各自只让自己的设备进安全态
        Assert.Contains(devices.SafeStateCalls, c => c == "Recovery:pump1");
        Assert.Contains(devices.SafeStateCalls, c => c == "Recovery:pump2");
    }

    [Fact]
    public async Task Old_single_checkpoint_file_is_still_recovered()
    {
        string dir;
        FakeFlowDevices devices;
        Microsoft.Extensions.Time.Testing.FakeTimeProvider time;
        {
            var h = New();
            await h.DeployAsync(Long("pump1"));
            await h.StartAsync();
            await Harness.Until(() => h.Store.Files().Count == 1, "检查点");
            await h.Runtime.ShutdownAsync();
            await h.DisposeAsync();
            // 当成旧版本留下的：挪到以前那个文件
            File.Move(h.Store.Files()[0], h.Options.CheckpointFile);
            (dir, devices, time) = (h.Dir, h.Devices, h.Time);
        }

        await using var h2 = New(dir: dir, devices: devices, time: time);
        await h2.Runtime.RecoverAsync(CancellationToken.None);
        var run = Assert.Single(h2.Runtime.Active());
        Assert.Equal(FlowRunState.Recovering, run.State);
        var ask = await h2.WaitInteractionAsync(InteractionKind.Recovery);
        h2.Interactions.Respond(ask.InteractionId, "safe-stop");
        await WaitState(h2, run.RunId, FlowRunState.Stopped);
        Assert.False(File.Exists(h2.Options.CheckpointFile));
        Assert.False(h2.HasCheckpoint);
    }

    [Fact]
    public void Device_settings_are_compared_by_content()
    {
        DeviceInstanceConfig C(string port) => new("r1", "Reactor", "反应釜 #1", true, true, new Dictionary<string, string?> { ["Port"] = port, ["Baud"] = "9600" });
        Assert.True(MaxChemical.Runtime.Core.Devices.DeviceRegistry.SameConfig(C("COM3"), C("COM3")));
        Assert.False(MaxChemical.Runtime.Core.Devices.DeviceRegistry.SameConfig(C("COM3"), C("COM4")));
        var reordered = new DeviceInstanceConfig("r1", "Reactor", "反应釜 #1", true, true, new Dictionary<string, string?> { ["Baud"] = "9600", ["Port"] = "COM3" });
        Assert.True(MaxChemical.Runtime.Core.Devices.DeviceRegistry.SameConfig(C("COM3"), reordered));
        // 显示名不一样不算换了设备
        Assert.True(MaxChemical.Runtime.Core.Devices.DeviceRegistry.SameConfig(C("COM3"), C("COM3") with { Name = "1 号釜" }));
    }

    [Fact]
    public void Interlock_pauses_the_runs_that_use_its_devices_or_everyone()
    {
        FlowRunDto Run(string id, params string[] devices) => new(id, "f", "v", id, FlowRunState.Running, true, DateTimeOffset.Now, null, 0, 1,
            Array.Empty<ActiveNodeDto>(), null, null, false, new Dictionary<string, string>(), DeviceIds: devices);
        var a = Run("A", "pump1");
        var b = Run("B", "pump2");
        var active = new[] { a, b };

        var onPump1 = new InterlockRuleDto(1, "超温", new InterlockCauseDto("above", "pump1", "t", 80), 0, Array.Empty<string>(), true, true, "auto");
        Assert.Equal(new[] { "A" }, InterlockService.AffectedRuns(onPump1, active).Select(r => r.RunId));

        var safeOnPump2 = onPump1 with { Cause = new InterlockCauseDto("above", "sensor", "t", 80), SafeDevices = new[] { "pump2" } };
        Assert.Equal(new[] { "B" }, InterlockService.AffectedRuns(safeOnPump2, active).Select(r => r.RunId));

        // 整间实验室的气体报警：哪个实验都没用这台，全部暂停
        var room = onPump1 with { Cause = new InterlockCauseDto("above", "gas", "ppm", 10) };
        Assert.Equal(new[] { "A", "B" }, InterlockService.AffectedRuns(room, active).Select(r => r.RunId));
    }
}
