using System;
using System.Collections.Generic;
using System.Linq;
using System.Threading.Tasks;
using DevicePlugins.Devices;
using Xunit;

namespace MaxChemical.Devices.Tests;

/// <summary>
/// 天平（Scales_ModbusTCP）往外发读数：称重值、累计值。
/// 以前不发，是因为模拟读值每读一次就往上加一截，定时采集会让它越涨越快；这里把这两件事都看住。
/// </summary>
public class ScalesReadingsTests
{
    private static Scales_ModbusTCP.Scales_ModbusTCP Simulated() => new() { IsSimulationMode = true };

    [Fact]
    public void 声明的读数都能从一条真有的指令里取到()
    {
        var d = Simulated();
        Assert.Equal(new[] { "Weight", "CumulativeWeight" }, d.CollectableParameters.Select(p => p.Name).ToArray());
        foreach (var p in d.CollectableParameters)
        {
            var cmd = d.Commands.FirstOrDefault(c => c.Name == p.SourceCommand);
            Assert.NotNull(cmd);
            Assert.Contains(cmd!.OutputParameters.Variables, v => v.Name == p.SourceParam);
        }
    }

    [Fact]
    public async Task 模拟读值不随读的次数变()
    {
        var d = Simulated();
        var cmd = d.Commands.First(c => c.Name == "天平全部数据");
        var weights = new List<double>();
        var totals = new List<double>();
        for (var i = 0; i < 200; i++)
        {
            var r = await cmd.ExecuteAsync(new DeviceParameters());
            Assert.True(r.Success);
            weights.Add(Convert.ToDouble(r.OutputParameters.Variables.First(v => v.Name == "Weight").Value));
            totals.Add(Convert.ToDouble(r.OutputParameters.Variables.First(v => v.Name == "CumulativeWeight").Value));
        }
        // 累计值：读 200 次还是同一个数
        Assert.Single(totals.Distinct());
        // 称重值：在 5000 g 上下 0.2 g 以内抖，不漂走
        Assert.All(weights, w => Assert.InRange(w, 4999.7, 5000.3));
        // 单读累计和全读给的是同一个数
        var one = await d.Commands.First(c => c.Name == "获取天平累计").ExecuteAsync(new DeviceParameters());
        Assert.Equal(totals[0], Convert.ToDouble(one.OutputParameters.Variables.First(v => v.Name == "CumulativeWeight").Value));
    }

    [Fact]
    public async Task 定时采集把称重值和累计值发出来()
    {
        var d = Simulated();
        d.DeviceId = "scales-test-" + Guid.NewGuid().ToString("N");
        var got = new TaskCompletionSource<DeviceSampleEventArgs>(TaskCreationOptions.RunContinuationsAsynchronously);
        void On(object? _, DeviceSampleEventArgs e) { if (e.DeviceId == d.DeviceId) got.TrySetResult(e); }
        DeviceSampleHub.SampleCollected += On;
        try
        {
            d.AutoCollectAllowed = true;
            d.NotifyFlowCollectStart();
            var done = await Task.WhenAny(got.Task, Task.Delay(5000));
            Assert.Same(got.Task, done);
            var names = got.Task.Result.Output.Variables.Select(v => v.Name).ToArray();
            Assert.Equal(new[] { "Weight", "CumulativeWeight" }, names);
            Assert.Equal(Device.AutoCollectCommandKey, got.Task.Result.CommandName);
        }
        finally
        {
            DeviceSampleHub.SampleCollected -= On;
            d.NotifyFlowCollectStop();
            d.Dispose();
        }
    }
}
