using DevicePlugins.Devices;
using MaxChemical.Runtime.Core.Devices;
using MaxChemical.Runtime.Tests.Support;
using Xunit;

namespace MaxChemical.Runtime.Tests;

/// <summary>
/// 设备进安全态之前，先停掉「别的设备的驱动里正在控制它的回路」（天平调泵、微反应器调循环器）。
/// 这里只测「该停哪些」这一步的判断；真的去停是驱动里的事，在驱动的基线里看。
/// </summary>
public class SafeStateLoopTests
{
    private sealed class FakeLoopOwner : IDrivesOtherDevices
    {
        public List<string> Driving = new();
        public bool Throws;
        public List<string> Stopped = new();
        public IReadOnlyCollection<string> DrivenPlcIds => Throws ? throw new InvalidOperationException("坏了") : Driving;
        public Task StopDrivingAsync(string plcId, string why) { Stopped.Add(plcId); return Task.CompletedTask; }
    }

    [Fact]
    public void 只挑出正在控制这台设备的回路()
    {
        var scale = new FakeLoopOwner { Driving = { "P0101" } };
        var reactor = new FakeLoopOwner { Driving = { "TC0101" } };
        var idle = new FakeLoopOwner();

        var loops = SafeStateService.LoopsToStop(new[] { ("天平", (IDrivesOtherDevices)scale), ("微反应器", reactor), ("闲着的", idle) }, new[] { "P0101" });

        var one = Assert.Single(loops);
        Assert.Equal("天平", one.DriverId);
        Assert.Equal("P0101", one.PlcId);
    }

    [Fact]
    public void 编号不分大小写_前后的空格不算()
    {
        var scale = new FakeLoopOwner { Driving = { " p0101 " } };
        var loops = SafeStateService.LoopsToStop(new[] { ("天平", (IDrivesOtherDevices)scale) }, new[] { "P0101" });
        Assert.Single(loops);
    }

    [Fact]
    public void 没有回路在控制时什么都不挑()
    {
        var reactor = new FakeLoopOwner { Driving = { "TC0101" } };
        Assert.Empty(SafeStateService.LoopsToStop(new[] { ("微反应器", (IDrivesOtherDevices)reactor) }, new[] { "P0101" }));
        Assert.Empty(SafeStateService.LoopsToStop(new[] { ("微反应器", (IDrivesOtherDevices)reactor) }, Array.Empty<string>()));
    }

    [Fact]
    public void 一个驱动问不出来不影响别的()
    {
        var broken = new FakeLoopOwner { Throws = true };
        var scale = new FakeLoopOwner { Driving = { "P0101" } };
        var loops = SafeStateService.LoopsToStop(new[] { ("坏的", (IDrivesOtherDevices)broken), ("天平", scale) }, new[] { "P0101" });
        Assert.Equal("天平", Assert.Single(loops).DriverId);
    }

    [Fact]
    public void 设备在PLC上的编号取自参数DeviceId()
    {
        var pump = new FakeDevice("pump-1");
        Assert.Null(SafeStateService.PlcIdOf(pump));
        pump.Parameters.Variables.Add(new StringParameter("DeviceId", "P0101"));
        Assert.Equal("P0101", SafeStateService.PlcIdOf(pump));
    }
}
