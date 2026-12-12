using System.Collections.ObjectModel;
using DevicePlugins.Devices;
using Xunit;

namespace MaxChemical.Runtime.Tests;

/// <summary>
/// 驱动里只差「做哪一个」的指令并成一条（Device.MergeCommands）：新指令按选的那一项去执行原来那条；
/// 原来那几条标成 Hidden，但还能执行（老流程不受影响）。
/// </summary>
public class MergedCommandTests
{
    private sealed class Pump : Device
    {
        public readonly List<string> Calls = new();
        public Pump()
        {
            Commands.Add(new DeviceCommand { Name = "读数", Action = _ => { Calls.Add("读数"); return new DeviceParameters(); } });
            Commands.Add(new DeviceCommand
            {
                Name = "启动泵",
                InputParameters = new DeviceParameters { Variables = new ObservableCollection<ParameterBase> { new NumberParameter("Speed", 0, 100, 10, "转速") } },
                AsyncAction = p => { Calls.Add("启动泵 " + p.GetValue<double>("Speed")); return Task.FromResult(new DeviceParameters()); },
            });
            Commands.Add(new DeviceCommand { Name = "停止泵", Action = _ => { Calls.Add("停止泵"); return new DeviceParameters(); } });
            MergeCommands("启停泵", "启动或者停止泵", "动作", ("启动", "启动泵"), ("停止", "停止泵"));
        }
        protected override Task<bool> OnConnectAsync() => Task.FromResult(true);
        protected override Task<bool> OnDisconnectAsync() => Task.FromResult(true);
        protected override Task<bool> OnCheckConnectionAsync() => Task.FromResult(true);
    }

    private static DeviceParameters With(params (string Name, string Value)[] values)
    {
        var p = new DeviceParameters();
        foreach (var (n, v) in values)
            p.Variables.Add(double.TryParse(v, out var d) ? new NumberParameter(n, -1e9, 1e9, d, n) : new StringParameter(n, v, n));
        return p;
    }

    [Fact]
    public async Task 新指令排在原来第一条的位置_带一个选项参数和原来的参数_原来的标成隐藏()
    {
        var pump = new Pump();
        Assert.Equal(new[] { "读数", "启停泵", "启动泵", "停止泵" }, pump.Commands.Select(c => c.Name).ToArray());
        var merged = pump.Commands[1];
        Assert.False(merged.Hidden);
        Assert.Equal(new[] { Device.MergedChoiceParameter, "Speed" }, merged.InputParameters.Variables.Select(v => v.Name).ToArray());
        Assert.Equal(new[] { "启动", "停止" }, ((StringParameter)merged.InputParameters.Variables[0]).Options.ToArray());
        Assert.All(pump.Commands.Skip(2), c => { Assert.True(c.Hidden); Assert.Equal("启停泵", c.MergedInto); });

        await merged.AsyncAction!(With((Device.MergedChoiceParameter, "启动"), ("Speed", "30")));
        await merged.AsyncAction!(With((Device.MergedChoiceParameter, "停止")));
        await merged.AsyncAction!(new DeviceParameters());                 // 没选：按第一项
        Assert.Equal(new[] { "启动泵 30", "停止泵", "启动泵 0" }, pump.Calls.ToArray());
    }

    [Fact]
    public async Task 原来的指令照样能执行_选项写错了说清楚能选什么()
    {
        var pump = new Pump();
        pump.Commands.First(c => c.Name == "停止泵").Action!(new DeviceParameters());
        Assert.Equal(new[] { "停止泵" }, pump.Calls.ToArray());

        var ex = await Assert.ThrowsAsync<ArgumentException>(() => pump.Commands[1].AsyncAction!(With((Device.MergedChoiceParameter, "暂停"))));
        Assert.Contains("启动 / 停止", ex.Message);
    }
}
