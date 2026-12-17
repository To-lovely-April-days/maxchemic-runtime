// 通信方式 = MQTT：真的微型反应釜驱动，底下换成 MQTT（内存里的 MQTT + 假网关）。
// 驱动一行没为 MQTT 改：它照旧读写寄存器，通信层照说明文件换成 MQTT 上的读数和指令。
using System.Text.Json;
using DevicePlugins.Devices;
using MaxChemical.Core;
using MaxChemical.Runtime.Core.Mqtt;
using MaxChemical.Runtime.Tests.Mqtt;
using Xunit;

namespace MaxChemical.Devices.Tests;

[Collection("mqtt-gateway")]   // DeviceServices.MqttGateway 是全局的，这几条不同时跑
public class MqttModeTests
{
    private static MqttProductModel Sample() => MqttProductModel.Parse(File.ReadAllText(Path.Combine(AppContext.BaseDirectory, "Mqtt", "HP1000.sample.json")));

    private sealed record Rig(HighPreactor_ModbusRTU.HighPreactor_ModbusRTU Device, InMemoryMqttLink Link, MqttFakeGateway Fake, MqttGateway Gateway);

    private static async Task<Rig> Connected(bool report = true)
    {
        var model = Sample();
        var link = new InMemoryMqttLink();
        await link.ConnectAsync(default);
        var fake = new MqttFakeGateway(link, model, "GW001");
        var gateway = new MqttGateway { LinkFor = _ => link };
        gateway.Register("HighPreactor_ModbusRTU", model);
        DeviceServices.MqttGateway = gateway;

        var d = new HighPreactor_ModbusRTU.HighPreactor_ModbusRTU { DeviceId = "r1" };
        d.Parameters.Variables.First(v => v.Name == "通信方式").Value = "Mqtt";
        d.Parameters.Variables.First(v => v.Name == Device.MqttDeviceNoParameter).Value = "GW001";
        Assert.True(await d.ConnectAsync());
        if (report) await fake.StartAsync(0);
        return new Rig(d, link, fake, gateway);
    }

    private static async Task<DeviceCommandResult> Run(IDevice d, string command, params (string Name, double Value)[] inputs)
    {
        var c = d.Commands.First(x => x.Name == command);
        var p = new DeviceParameters();
        foreach (var v in c.InputParameters?.Variables ?? new()) p.Variables.Add((ParameterBase)v.Clone());
        foreach (var (name, value) in inputs) p.Variables.First(v => v.Name == name).Value = value;
        return await c.ExecuteAsync(p);
    }

    private static JsonElement LastCommand(InMemoryMqttLink link)
        => JsonDocument.Parse(link.Sent.Last(m => m.Topic == "device/GW001/command").Payload).RootElement;

    [Fact]
    public void 通信方式里多了Mqtt_要填的是MQTT设备编号()
    {
        var d = new HighPreactor_ModbusRTU.HighPreactor_ModbusRTU();
        var mode = (StringParameter)d.Parameters.Variables.First(v => v.Name == "通信方式");
        Assert.Contains("Mqtt", mode.Options);
        Assert.Equal("Direct", mode.Value);   // 默认还是串口直连
        Assert.Contains(d.Parameters.Variables, v => v.Name == Device.MqttDeviceNoParameter);
        // 没带 MQTT 说明文件的驱动，通用的那份选项里没有 Mqtt
        Assert.DoesNotContain("Mqtt", DeviceParameterOptions.CommunicationModes());
    }

    [Fact]
    public async Task 读的是网关报上来的数_别人改了这里跟着变()
    {
        var r = await Connected();
        r.Fake.Set("bathTempPv", 78.53);
        r.Fake.Set("pressure", 1.25);
        r.Fake.Set("stirSpeedPv", 300);
        r.Fake.Set("ctrlMode", 3);
        await r.Fake.ReportAsync();

        Assert.Equal(78.53, (await Run(r.Device, "获取釜温")).OutputParameters.GetValue<double>("BathTemperature"), 2);
        Assert.Equal(1.25, (await Run(r.Device, "获取压力")).OutputParameters.GetValue<double>("Pressure"), 2);
        Assert.Equal(300, (await Run(r.Device, "获取搅拌速度")).OutputParameters.GetValue<double>("Speed PV"), 0);
        Assert.Equal(3, (await Run(r.Device, "获取当前控制模式")).OutputParameters.GetValue<double>("CtrlMode"), 0);

        // 手机 APP 把设定温度改成 92：网关报上来，这里读到的就是 92
        r.Fake.Set("bathTempSv", 92);
        await r.Fake.ReportAsync();
        Assert.Equal(92, (await Run(r.Device, "获取设定温度")).OutputParameters.GetValue<double>("SettingTemperature"), 2);

        // 负的温度也对（32 位有符号）
        r.Fake.Set("bathTempPv", -12.5);
        await r.Fake.ReportAsync();
        Assert.Equal(-12.5, (await Run(r.Device, "获取釜温")).OutputParameters.GetValue<double>("BathTemperature"), 2);
    }

    // 实机上：说明文件的寄存器地址和驱动的不是一套，网关也不报转换拟合阈值
    [Fact]
    public async Task 说明文件换了寄存器_网关少报一个值_总览照出_只空那一个()
    {
        var model = MqttProductModel.Parse(File.ReadAllText(Path.Combine(AppContext.BaseDirectory, "Mqtt", "HP1000.float-layout.sample.json")));
        var link = new InMemoryMqttLink();
        await link.ConnectAsync(default);
        var gateway = new MqttGateway { LinkFor = _ => link };
        gateway.Register("HighPreactor_ModbusRTU", model);
        DeviceServices.MqttGateway = gateway;
        var d = new HighPreactor_ModbusRTU.HighPreactor_ModbusRTU { DeviceId = "r1" };
        d.Parameters.Variables.First(v => v.Name == "通信方式").Value = "Mqtt";
        d.Parameters.Variables.First(v => v.Name == Device.MqttDeviceNoParameter).Value = "GW001";
        Assert.True(await d.ConnectAsync());

        // 网关把值放在 params 里，名字照新文件；fitThreshold 新文件的寄存器表里没有，网关不报
        var values = new Dictionary<string, double>
        {
            ["bathTempPv"] = 78.53, ["bathTempSv"] = 80, ["furnaceTempPv"] = 83.2, ["pressure"] = 1.85, ["stirSpeedPv"] = 498, ["stirSpeedSv"] = 500,
            ["stirRunning"] = 1, ["heaterOn"] = 1, ["ctrlMode"] = 1, ["motorStatus"] = 0, ["tempSlope"] = 1.5, ["runTime"] = 35,
            ["runningSection"] = 2, ["sectionRunTime"] = 12.5, ["sectionRunTotal"] = 30, ["motoralarm"] = 0,
        };
        var body = string.Join(",", values.Select(v => $"\"{v.Key}\":{{\"value\":{v.Value.ToString(System.Globalization.CultureInfo.InvariantCulture)},\"time\":1797484163000}}"));
        await link.PublishAsync("device/GW001/data", "{\"id\":\"48376\",\"params\":{" + body + "}}", default);

        var r = await Run(d, "获取可视化界面参数");
        Assert.True(r.Success, r.ErrorMessage);
        var o = r.OutputParameters;
        Assert.Equal(78.53, o.GetValue<double>("BathTemperaturePv"), 2);
        Assert.Equal(80, o.GetValue<double>("BathTemperatureSv"), 2);
        Assert.Equal(1.85, o.GetValue<double>("Pressure"), 2);
        Assert.Equal(498, o.GetValue<double>("SpeedPv"), 0);
        Assert.Equal(1.5, o.GetValue<double>("Slope"), 2);
        Assert.Equal(12.5, o.GetValue<double>("SectionRunTime"), 1);
        Assert.True(o.GetValue<bool>("Start/Stop"));
        Assert.DoesNotContain(o.Variables, v => v.Name == "Threshold");   // 没报的不给数，也不给 0
    }

    [Fact]
    public async Task 写寄存器变成MQTT指令_参数名和数照说明文件()
    {
        var r = await Connected();

        var set = await Run(r.Device, "设置设定温度", ("TargetTemperature", 80.5));
        Assert.True(set.Success, set.ErrorMessage);
        var cmd = LastCommand(r.Link);
        Assert.Equal("setTargetTemp", cmd.GetProperty("command").GetString());
        Assert.Equal("GW001", cmd.GetProperty("deviceId").GetString());
        Assert.Equal(80.5, cmd.GetProperty("params").GetProperty("bathTempSv").GetDouble(), 3);
        Assert.Equal(80.5, r.Fake.Get("bathTempSv"), 3);

        Assert.True((await Run(r.Device, "设置搅拌速度 SV", ("TargetSpeed", 500))).Success);
        cmd = LastCommand(r.Link);
        Assert.Equal("setStirSpeed", cmd.GetProperty("command").GetString());
        Assert.Equal("500", cmd.GetProperty("params").GetProperty("stirSpeedSv").GetRawText());   // 整数类型发整数

        Assert.True((await Run(r.Device, "加热开/关", ("Heat", 1))).Success);
        Assert.Equal("setHeater", LastCommand(r.Link).GetProperty("command").GetString());
        Assert.Equal(1, r.Fake.Get("heaterOn"));

        Assert.True((await Run(r.Device, "设置ST3", ("TargetValue", 12.5))).Success);
        Assert.Equal(12.5, r.Fake.Get("st3"), 3);
    }

    [Fact]
    public async Task 一条指令带八个值的_没改的那几个用网关最近报的()
    {
        var r = await Connected();
        for (var i = 1; i <= 8; i++) r.Fake.Set($"sp{i}", 10 * i);
        await r.Fake.ReportAsync();

        var set = await Run(r.Device, "设置SP3", ("TargetValue", 155));
        Assert.True(set.Success, set.ErrorMessage);
        var p = LastCommand(r.Link).GetProperty("params");
        Assert.Equal(155, p.GetProperty("sp3").GetDouble());
        Assert.Equal(new[] { 10d, 20, 40, 50, 60, 70, 80 }, new[] { 1, 2, 4, 5, 6, 7, 8 }.Select(i => p.GetProperty($"sp{i}").GetDouble()));
    }

    [Fact]
    public async Task 说明文件里没有的寄存器_说清楚是哪个_不拿零充数()
    {
        var r = await Connected();

        var read = await Run(r.Device, "获取实时设定值");
        Assert.False(read.Success);
        Assert.Contains("0x01F9", read.ErrorMessage);
        Assert.Contains("读不到", read.ErrorMessage);

        var before = r.Link.Sent.Count(m => m.Topic == "device/GW001/command");
        var write = await Run(r.Device, "设定运行时间", ("TargetTime", 30));
        Assert.False(write.Success);
        Assert.Contains("已运行时间", write.ErrorMessage);   // 驱动写的 0x0104 是「已运行时间」，说明文件里没有改它的指令
        Assert.Contains("发不了", write.ErrorMessage);
        Assert.Equal(before, r.Link.Sent.Count(m => m.Topic == "device/GW001/command"));
    }

    [Fact]
    public async Task 网关回失败或者不回_这一步算没做成()
    {
        var r = await Connected();
        r.Fake.Dispose();   // 没有网关接指令了
        r.Gateway.Session("r1")!.ReplyTimeout = TimeSpan.FromMilliseconds(300);
        var silent = await Run(r.Device, "加热开/关", ("Heat", 1));
        Assert.False(silent.Success);
        Assert.Contains("没等到网关的回执", silent.ErrorMessage);

        // 换一个只会说「失败」的网关；别的订阅方的回执（commandId 不是我们的）不认
        await r.Link.SubscribeAsync("device/GW001/command", payload =>
        {
            using var doc = JsonDocument.Parse(payload);
            var id = doc.RootElement.GetProperty("commandId").GetString();
            r.Link.PublishAsync("device/GW001/command/reply", "{\"params\":{\"commandId\":\"app-1\",\"result\":{\"response\":\"0\"}}}", default);
            r.Link.PublishAsync("device/GW001/command/reply", $"{{\"params\":{{\"commandId\":\"{id}\",\"result\":{{\"response\":\"1\",\"desc\":\"Modbus从站无响应\"}}}}}}", default);
        }, default);
        var refused = await Run(r.Device, "加热开/关", ("Heat", 1));
        Assert.False(refused.Success);
        Assert.Contains("Modbus从站无响应", refused.ErrorMessage);
    }

    [Fact]
    public async Task 还没收到读数_网关说离线_都读不出来()
    {
        var r = await Connected(report: false);
        var early = await Run(r.Device, "获取釜温");
        Assert.False(early.Success);
        Assert.Contains("还没收到", early.ErrorMessage);

        await r.Fake.StartAsync(0);
        Assert.True((await Run(r.Device, "获取釜温")).Success);
        Assert.True(await r.Device.CheckConnectionAsync());

        await r.Link.PublishAsync("device/GW001/online", "{\"deviceId\":\"GW001\",\"status\":\"offline\"}", default);
        Assert.False(await r.Device.CheckConnectionAsync());
        Assert.False(r.Device.IsConnected);
    }

    [Fact]
    public async Task 连不上的原因带得出来()
    {
        var gateway = new MqttGateway { LinkFor = _ => new InMemoryMqttLink() };
        DeviceServices.MqttGateway = gateway;
        var d = new HighPreactor_ModbusRTU.HighPreactor_ModbusRTU { DeviceId = "r2" };
        d.Parameters.Variables.First(v => v.Name == "通信方式").Value = "Mqtt";

        var noNumber = await Assert.ThrowsAsync<InvalidOperationException>(() => d.ConnectAsync());
        Assert.Contains("MQTT设备编号", noNumber.Message);

        d.Parameters.Variables.First(v => v.Name == Device.MqttDeviceNoParameter).Value = "GW001";
        var noFile = await Assert.ThrowsAsync<InvalidOperationException>(() => d.ConnectAsync());
        Assert.Contains("HighPreactor_ModbusRTU.json", noFile.Message);
        Assert.False(d.IsConnected);
    }

    [Fact]
    public async Task 模拟模式不碰MQTT()
    {
        DeviceServices.MqttGateway = null!;
        var d = new HighPreactor_ModbusRTU.HighPreactor_ModbusRTU { DeviceId = "r3", IsSimulationMode = true };
        d.Parameters.Variables.First(v => v.Name == "通信方式").Value = "Mqtt";
        Assert.True(await d.ConnectAsync());
        Assert.True((await Run(d, "获取釜温")).Success);
    }
}
