using MaxChemical.Contracts;
using MaxChemical.Runtime.Core.Devices;
using MaxChemical.Runtime.Core.Flows;
using MaxChemical.Runtime.Tests.Support;
using Microsoft.Extensions.Logging.Abstractions;
using static MaxChemical.Runtime.Tests.Support.Mcp;

namespace MaxChemical.Runtime.Tests;

/// <summary>每台设备单独选模拟 / 真机：混着跑、明说要模拟时不让真机动、发布过的项目的草稿只能在模拟设备上试跑。</summary>
public class DeviceModeTests
{
    private static Harness TwoPumps()
    {
        var h = new Harness();
        h.Devices.Add("pump1").Command("Start");
        h.Devices.Add("pump2").Command("Start");
        return h;
    }

    private static string Flow() => Project(new[] { "pump1", "pump2" }, Dev("a", "pump1", "Start"), Dev("b", "pump2", "Start"));

    [Fact]
    public async Task 模拟和真机混着能跑_算真机运行_全是模拟才算模拟()
    {
        await using var h = TwoPumps();
        await h.DeployAsync(Flow());
        await h.StartAsync();
        Assert.True((await h.WaitEndAsync()).Simulation);

        h.Devices.Real.Add("pump2");
        await h.StartAsync();
        var run = await h.WaitEndAsync();
        Assert.Equal(FlowRunState.Completed, run.State);
        Assert.False(run.Simulation);

        // 不说要哪种、说要真机：都照跑（里面有模拟的也行）
        await h.StartAsync(new StartRunRequest(Simulation: false));
        Assert.Equal(FlowRunState.Completed, (await h.WaitEndAsync()).State);
    }

    [Fact]
    public async Task 明说要模拟跑_里面有真机_不开始_说是哪台()
    {
        await using var h = TwoPumps();
        h.Devices.Real.Add("pump2");
        await h.DeployAsync(Flow());
        var ex = await Assert.ThrowsAsync<FlowRuntimeException>(() => h.StartAsync(new StartRunRequest(Simulation: true)));
        Assert.Contains("pump2", ex.Message);
        Assert.DoesNotContain("pump1", ex.Message);
        Assert.Empty(h.Devices.Devices["pump1"].Calls);

        h.Devices.Real.Clear();
        await h.StartAsync(new StartRunRequest(Simulation: true));
        Assert.True((await h.WaitEndAsync()).Simulation);
    }

    [Fact]
    public async Task 发布过的项目的草稿_只能在模拟设备上试跑()
    {
        await using var h = TwoPumps();
        await h.Runtime.DeployAsync(ProjectArchive.Parse(Flow()), loadDevices: false, CancellationToken.None, trialOnly: true);
        await h.StartAsync();
        Assert.Equal(FlowRunState.Completed, (await h.WaitEndAsync()).State);

        h.Devices.Real.Add("pump1");
        var ex = await Assert.ThrowsAsync<FlowRuntimeException>(() => h.StartAsync());
        Assert.Equal(409, ex.Status);
        Assert.Contains("这几台是真机", ex.Message);

        // 同一份存档按发布的版本部署：真机照跑
        await h.Runtime.DeployAsync(ProjectArchive.Parse(Flow()), loadDevices: false, CancellationToken.None, versionLabel: "v1");
        await h.StartAsync();
        Assert.Equal(FlowRunState.Completed, (await h.WaitEndAsync()).State);
    }

    [Fact]
    public void 每台设备选的模式_存下来_重启后还在()
    {
        var dir = Path.Combine(Path.GetTempPath(), "mc-modes-" + Guid.NewGuid().ToString("N"));
        try
        {
            var options = new TestOptions<DeviceHostOptions>(new DeviceHostOptions { ModesFile = Path.Combine(dir, "modes.json") });
            var a = new DeviceModeStore(options, NullLogger<DeviceModeStore>.Instance);
            Assert.Null(a.Get("pump1"));
            a.Set("pump1", false);
            a.Set("pump2", true);
            a.Set("pump1", true);
            a.Set("pump1", false);

            var b = new DeviceModeStore(options, NullLogger<DeviceModeStore>.Instance);
            Assert.False(b.Get("pump1"));
            Assert.True(b.Get("pump2"));
            Assert.Null(b.Get("pump3"));
        }
        finally
        {
            if (Directory.Exists(dir)) Directory.Delete(dir, true);
        }
    }
}
