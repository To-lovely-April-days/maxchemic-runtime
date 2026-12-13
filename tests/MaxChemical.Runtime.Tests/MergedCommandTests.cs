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

/// <summary>
/// 只有单读的驱动拼一条全读（Device.AddReadAll）：按先后执行那几条单读、把读回来的合在一起；单读收起来但还能执行。
/// </summary>
public class ReadAllCommandTests
{
    private sealed class Reactor : Device
    {
        public readonly List<string> Calls = new();
        public bool TemperatureOk = true;
        private static DeviceParameters Out(params ParameterBase[] v) => new() { Variables = new ObservableCollection<ParameterBase>(v) };
        public Reactor(bool withInput = false)
        {
            Commands.Add(new DeviceCommand
            {
                Name = "读压力",
                OutputParameters = Out(new StringParameter("DeviceId", "", "设备ID"), new NumberParameter("P", 0, 100, 0, "压力"), new BooleanParameter("Success", false, "读取成功")),
                AsyncAction = _ => { Calls.Add("读压力"); return Task.FromResult(Out(new StringParameter("DeviceId", "R1", "设备ID"), new NumberParameter("P", 0, 100, 1.5, "压力"), new BooleanParameter("Success", true, "读取成功"))); },
            });
            Commands.Add(new DeviceCommand
            {
                Name = "读温度",
                InputParameters = withInput ? Out(new NumberParameter("Offset", 0, 10, 0, "偏移")) : new DeviceParameters(),
                OutputParameters = Out(new StringParameter("DeviceId", "", "设备ID"), new NumberParameter("T", 0, 500, 0, "温度"), new BooleanParameter("Success", false, "读取成功")),
                Action = _ => { Calls.Add("读温度"); return Out(new StringParameter("DeviceId", "R1", "设备ID"), new NumberParameter("T", 0, 500, 80, "温度"), new BooleanParameter("Success", TemperatureOk, "读取成功")); },
            });
            Commands.Add(new DeviceCommand { Name = "设温度", Action = _ => new DeviceParameters() });
            AddReadAll("获取所有数据", "一次读回压力和温度", "读压力", "读温度");
        }
        protected override Task<bool> OnConnectAsync() => Task.FromResult(true);
        protected override Task<bool> OnDisconnectAsync() => Task.FromResult(true);
        protected override Task<bool> OnCheckConnectionAsync() => Task.FromResult(true);
    }

    [Fact]
    public async Task 全读按先后执行单读并把结果合在一起()
    {
        var d = new Reactor();
        Assert.Equal(new[] { "读压力", "读温度", "获取所有数据", "设温度" }, d.Commands.Select(c => c.Name).ToArray());
        var all = d.Commands.First(c => c.Name == "获取所有数据");
        Assert.Equal(new[] { "DeviceId", "P", "Success", "T" }, all.OutputParameters.Variables.Select(v => v.Name).ToArray());

        var r = await all.ExecuteAsync(new DeviceParameters());
        Assert.True(r.Success);
        Assert.Equal(new[] { "读压力", "读温度" }, d.Calls.ToArray());
        Assert.Equal(new[] { "DeviceId", "P", "T", "Success" }, r.OutputParameters.Variables.Select(v => v.Name).ToArray());
        Assert.Equal(1.5, r.OutputParameters.GetValue<double>("P"));
        Assert.Equal(80, r.OutputParameters.GetValue<double>("T"));
        Assert.True(r.OutputParameters.GetValue<bool>("Success"));
    }

    [Fact]
    public async Task 单读收起来了但还能执行()
    {
        var d = new Reactor();
        var one = d.Commands.First(c => c.Name == "读压力");
        Assert.True(one.Hidden);
        Assert.Equal("获取所有数据", one.MergedInto);
        Assert.False(d.Commands.First(c => c.Name == "设温度").Hidden);
        var r = await one.ExecuteAsync(new DeviceParameters());
        Assert.True(r.Success);
        Assert.Equal(1.5, r.OutputParameters.GetValue<double>("P"));
    }

    [Fact]
    public async Task 有一条没读成全读就不算成功()
    {
        var d = new Reactor { TemperatureOk = false };
        var all = d.Commands.First(c => c.Name == "获取所有数据");
        var p = await all.AsyncAction!(new DeviceParameters());
        Assert.False(p.GetValue<bool>("Success"));
    }

    [Fact]
    public void 带输入参数的单读不让拼()
    {
        var ex = Assert.Throws<InvalidOperationException>(() => new Reactor(withInput: true));
        Assert.Contains("带输入参数", ex.Message);
    }
}
