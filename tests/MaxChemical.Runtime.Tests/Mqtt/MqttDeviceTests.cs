// 经网关上云的设备（MQTT）：照说明文件生成设备，Runtime 当订阅方。
// 说明文件是微型反应釜那一份（服务器地址和密钥换成了假的）。
using System.Net;
using System.Net.Sockets;
using System.Text.Json;
using DevicePlugins.Devices;
using MaxChemical.Runtime.Core.Devices;
using MaxChemical.Runtime.Core.Mqtt;
using Microsoft.Extensions.Logging.Abstractions;
using MQTTnet;
using MQTTnet.Server;
using Xunit;

namespace MaxChemical.Runtime.Tests.Mqtt;

public class MqttDeviceTests
{
    private static string SampleJson => File.ReadAllText(Path.Combine(AppContext.BaseDirectory, "Mqtt", "HP1000.sample.json"));
    private static MqttProductModel Sample() => MqttProductModel.Parse(SampleJson);

    private static DeviceParameters With(params (string Name, double Value)[] values)
    {
        var p = new DeviceParameters();
        foreach (var (n, v) in values) p.Variables.Add(new NumberParameter(n, -1e12, 1e12, v, n));
        return p;
    }

    /// <summary>一台接在内存 MQTT 上的设备，对面是假网关（不自己定时报，测试里要报就手动报）。</summary>
    private static async Task<(MqttModelDevice Device, InMemoryMqttLink Link, MqttFakeGateway Gateway)> Connected(string timeoutSeconds = "2")
    {
        var model = Sample();
        var link = new InMemoryMqttLink();
        var device = new MqttModelDevice(model) { DeviceId = "reactor-1", LinkOverride = link };
        device.Parameters.Variables.First(v => v.Name == MqttModelDevice.DeviceNoParam).Value = "GW001";
        device.Parameters.Variables.First(v => v.Name == MqttModelDevice.TimeoutParam).Value = double.Parse(timeoutSeconds);
        await link.ConnectAsync(default);
        var gateway = new MqttFakeGateway(link, model, "GW001");
        Assert.True(await device.ConnectAsync());
        await gateway.StartAsync(0);
        return (device, link, gateway);
    }

    private static DeviceCommand Cmd(IDevice d, string name) => d.Commands.First(c => c.Name == name);

    // ---- 说明文件 ----

    [Fact]
    public void 说明文件读出型号_读数_指令_报警()
    {
        var m = Sample();
        Assert.Equal("HP1000", m.ProductKey);
        Assert.Equal("Mqtt_HP1000", m.TypeName);
        Assert.Equal("微型反应釜 (Modbus RTU)", m.ModelName);
        Assert.Equal(41, m.Fields.Count);
        Assert.Equal(15, m.Services.Count);
        Assert.Equal(4, m.Alarms.Count);
        Assert.Equal("device/{deviceId}/data", m.Topics.Data);
        Assert.Equal(5000, m.ReportIntervalMs);
        Assert.Equal(90000, m.OfflineTimeoutMs);
        Assert.Equal(new[] { "bathTempPv", "furnaceTempPv" }, m.KeyFields.OrderBy(x => x));

        var mode = m.Fields.First(f => f.Identifier == "ctrlMode");
        Assert.Equal(8, mode.Options.Count);
        Assert.Equal("斜率控制", mode.Options["1"]);
        Assert.Equal(2, m.Fields.First(f => f.Identifier == "bathTempPv").Decimals);   // step 0.01
        Assert.Equal(1, m.Fields.First(f => f.Identifier == "sectionRunTime").Decimals);
        Assert.Equal(0, m.Fields.First(f => f.Identifier == "stirSpeedPv").Decimals);
        Assert.Equal(8, m.Services.First(s => s.Identifier == "setProgramTemps").Inputs.Count);
        Assert.Equal("电机堵转", m.Alarms.First(a => a.Identifier == "motorAlarm").Types["1"]);
    }

    [Theory]
    [InlineData("[]", "{ }")]
    [InlineData("{\"meta\":{}}", "productKey")]
    [InlineData("{\"meta\":{\"productKey\":\"X\"},\"mqtt\":{}}", "mqtt.broker")]
    [InlineData("{\"meta\":{\"productKey\":\"X\"},\"mqtt\":{\"broker\":\"h\"},\"mqttTopics\":{}}", "deviceData")]
    public void 说明文件缺了要紧的东西_说清楚缺什么(string json, string says)
    {
        var ex = Assert.Throws<FormatException>(() => MqttProductModel.Parse(json));
        Assert.Contains(says, ex.Message);
    }

    // ---- 设备长什么样 ----

    [Fact]
    public void 一份说明文件生成一种设备_指令带选项_读数带意思()
    {
        var d = new MqttModelDevice(Sample());
        Assert.Equal("Mqtt_HP1000", DeviceTypeNames.Of(d));
        Assert.Equal(16, d.Commands.Count);   // 15 条指令 + 获取所有数据
        Assert.Equal(d.Commands.Count, d.Commands.Select(c => c.Name).Distinct().Count());
        Assert.Equal(41, d.CollectableParameters.Count);
        Assert.Equal(new[] { "bathTempPv", "furnaceTempPv" }, d.CollectableParameters.Where(c => c.IsKey).Select(c => c.Name));

        // 加热控制：0 关闭 / 1 开启，画成选项
        var heater = (NumberParameter)Cmd(d, "加热控制").InputParameters.Variables.Single();
        Assert.Equal("0:关闭|1:开启", string.Join("|", heater.Choices.Select(c => $"{c.Value}:{c.Label}")));
        // 设置控制模式：指令的参数自己没写选项，用同名读数的那一套
        var ctrl = (NumberParameter)Cmd(d, "设置控制模式").InputParameters.Variables.Single();
        Assert.Equal(8, ctrl.Choices.Count);
        Assert.Contains(ctrl.Choices, c => $"{c.Value}" == "3" && c.Label == "程序控制");
        // 设定目标温度：照文件的范围和单位
        var temp = (NumberParameter)Cmd(d, "设定目标温度").InputParameters.Variables.Single();
        Assert.Equal((0d, 350d, "℃"), (temp.MinValue, temp.MaxValue, temp.Unit));
        // 读回来的控制模式带意思，采集成读数时也带得上
        var mode = d.CollectableParameters.First(c => c.Name == "ctrlMode");
        Assert.Contains("3:程序控制", DeviceTagBridgeMeaning(d, mode));
    }

    private static string DeviceTagBridgeMeaning(IDevice d, CollectableParameter cp)
        => string.Join("|", MaxChemical.Runtime.Core.Tags.DeviceTagBridge.SampleMeaning(d, cp).Select(c => $"{c.Value}:{c.Label}"));

    // ---- 读数 ----

    [Fact]
    public async Task 网关报的数就是读数_别人改了设定值这里跟着变()
    {
        var (device, _, gateway) = await Connected();
        var read = Cmd(device, MqttModelDevice.ReadAll);

        var first = await read.ExecuteAsync(new DeviceParameters());
        Assert.True(first.Success);
        Assert.Equal(25d, first.OutputParameters.GetValue<double>("bathTempPv"));
        Assert.Equal(25d, first.OutputParameters.GetValue<double>("bathTempSv"));

        // 手机 APP 改了设定温度：网关把新值报上来，我们什么都不用做
        gateway.Set("bathTempSv", 92);
        await gateway.ReportAsync();
        var second = await read.ExecuteAsync(new DeviceParameters());
        Assert.Equal(92d, second.OutputParameters.GetValue<double>("bathTempSv"));
    }

    [Fact]
    public async Task 还没收到读数时_读命令说清楚_不拿零充数()
    {
        var model = Sample();
        var link = new InMemoryMqttLink();
        var device = new MqttModelDevice(model) { LinkOverride = link };
        device.Parameters.Variables.First(v => v.Name == MqttModelDevice.DeviceNoParam).Value = "GW001";
        await device.ConnectAsync();

        var r = await Cmd(device, MqttModelDevice.ReadAll).ExecuteAsync(new DeviceParameters());
        Assert.False(r.Success);
        Assert.Contains("还没收到", r.ErrorMessage);
    }

    // ---- 指令 ----

    [Fact]
    public async Task 发指令_按文件里的参数名发_等到回执才算做成()
    {
        var (device, link, gateway) = await Connected();

        var r = await Cmd(device, "设定目标温度").ExecuteAsync(With(("bathTempSv", 80.5)));
        Assert.True(r.Success, r.ErrorMessage);
        Assert.Equal(80.5, gateway.Get("bathTempSv"));

        var sent = link.Sent.Last(m => m.Topic == "device/GW001/command");
        using var doc = JsonDocument.Parse(sent.Payload);
        Assert.Equal("setTargetTemp", doc.RootElement.GetProperty("command").GetString());
        Assert.Equal("GW001", doc.RootElement.GetProperty("deviceId").GetString());
        Assert.Equal(80.5, doc.RootElement.GetProperty("params").GetProperty("bathTempSv").GetDouble());
        Assert.StartsWith(MqttLinks.ClientName + "-", doc.RootElement.GetProperty("commandId").GetString());

        // 整数类型的参数发整数（搅拌转速 uint16）
        await Cmd(device, "设置搅拌转速").ExecuteAsync(With(("stirSpeedSv", 500)));
        using var speed = JsonDocument.Parse(link.Sent.Last(m => m.Topic == "device/GW001/command").Payload);
        Assert.Equal("500", speed.RootElement.GetProperty("params").GetProperty("stirSpeedSv").GetRawText());

        // 发完马上读得到新值（假网关回执后会再报一遍）
        var read = await Cmd(device, MqttModelDevice.ReadAll).ExecuteAsync(new DeviceParameters());
        Assert.Equal(500d, read.OutputParameters.GetValue<double>("stirSpeedSv"));
    }

    [Fact]
    public async Task 超出文件里写的范围_不发出去()
    {
        var (device, link, gateway) = await Connected();
        var before = link.Sent.Count(m => m.Topic == "device/GW001/command");

        var r = await Cmd(device, "设定目标温度").ExecuteAsync(With(("bathTempSv", 999)));
        Assert.False(r.Success);
        Assert.Equal(before, link.Sent.Count(m => m.Topic == "device/GW001/command"));
        Assert.Equal(25d, gateway.Get("bathTempSv"));
    }

    [Fact]
    public async Task 网关回失败_这一步算没做成_带上网关说的原因()
    {
        var (device, link, gateway) = await Connected();
        gateway.Dispose();   // 换一个只会说「失败」的网关
        await link.SubscribeAsync("device/GW001/command", payload =>
        {
            using var doc = JsonDocument.Parse(payload);
            var id = doc.RootElement.GetProperty("commandId").GetString();
            _ = link.PublishAsync("device/GW001/command/reply",
                $"{{\"params\":{{\"commandId\":\"{id}\",\"result\":{{\"response\":\"1\",\"desc\":\"Modbus从站无响应\"}}}}}}", default);
        }, default);

        var r = await Cmd(device, "加热控制").ExecuteAsync(With(("heaterOn", 1)));
        Assert.False(r.Success);
        Assert.Contains("Modbus从站无响应", r.ErrorMessage);
    }

    [Fact]
    public async Task 别人的回执不认_自己的没等到算超时()
    {
        var (device, link, gateway) = await Connected(timeoutSeconds: "2");
        gateway.Dispose();   // 没有网关接指令了
        // 别的订阅方的指令的回执也会到我们这里
        await link.SubscribeAsync("device/GW001/command", payload =>
        {
            link.PublishAsync("device/GW001/command/reply", "{\"params\":{\"commandId\":\"app-123\",\"result\":{\"response\":\"0\",\"desc\":\"success\"}}}", default);
        }, default);

        var r = await Cmd(device, "紧急停机").ExecuteAsync(new DeviceParameters());
        Assert.False(r.Success);
        Assert.Contains("没等到网关的回执", r.ErrorMessage);
    }

    // ---- 在不在线 ----

    [Fact]
    public async Task 网关说离线了就算掉线_连接断了也算()
    {
        var (device, link, _) = await Connected();
        Assert.True(await device.CheckConnectionAsync());

        await link.PublishAsync("device/GW001/online", "{\"deviceId\":\"GW001\",\"status\":\"offline\"}", default);
        Assert.Equal("网关说这台设备离线了", device.Health().Why);
        Assert.False(await device.CheckConnectionAsync());
        Assert.False(device.IsConnected);

        var (device2, link2, _) = await Connected();
        link2.Drop();
        Assert.Equal("和 MQTT 服务的连接断了", device2.Health().Why);
    }

    [Fact]
    public async Task 没填设备编号_连接时直接说()
    {
        var device = new MqttModelDevice(Sample()) { LinkOverride = new InMemoryMqttLink() };
        var ex = await Assert.ThrowsAsync<InvalidOperationException>(() => device.ConnectAsync());
        Assert.Contains("设备编号", ex.Message);
    }

    [Fact]
    public async Task 模拟模式_不连外网_自己起一个假网关()
    {
        var device = new MqttModelDevice(Sample()) { DeviceId = "sim-1", IsSimulationMode = true };
        Assert.True(await device.ConnectAsync());
        Assert.NotNull(device.Fake);

        var r = await Cmd(device, "设定目标温度").ExecuteAsync(With(("bathTempSv", 60)));
        Assert.True(r.Success, r.ErrorMessage);
        var read = await Cmd(device, MqttModelDevice.ReadAll).ExecuteAsync(new DeviceParameters());
        Assert.Equal(60d, read.OutputParameters.GetValue<double>("bathTempSv"));
        await device.DisconnectAsync();
    }

    // ---- 报警 ----

    [Fact]
    public async Task 网关报的报警交出去_恢复正常也交出去()
    {
        var (device, _, gateway) = await Connected();
        var got = new List<MqttAlarmMessage>();
        void On(MqttAlarmMessage m) { if (m.DeviceId == device.DeviceId) lock (got) got.Add(m); }
        MqttAlarmHub.Received += On;
        try
        {
            await gateway.AlarmAsync("motorAlarm", 1);
            await gateway.AlarmAsync("bathTempAlarm", 1);
            await gateway.AlarmAsync("bathTempAlarm", 0);
        }
        finally { MqttAlarmHub.Received -= On; }

        Assert.Equal(3, got.Count);
        Assert.Equal(("设备故障", "error", true, "电机堵转"), (got[0].Name, got[0].Level, got[0].Active, got[0].TypeLabel));
        Assert.Equal(("釜温异常报警", true, "温度过高"), (got[1].Name, got[1].Active, got[1].TypeLabel));
        Assert.False(got[2].Active);
    }

    // ---- 真的 MQTT 连接 ----

    [Fact]
    public void 阿里云的登录签名和客户端编号()
    {
        // 用 Python 的 hmac / hashlib 另算的同一组：HMAC-SHA1("GID_DEVICE@@@abc", "TESTSECRET") 的 Base64
        Assert.Equal("Tuuf8PYoJ4frTyOGI/r0jCjPszU=", MqttNetLink.Sign("GID_DEVICE@@@abc", "TESTSECRET"));

        var broker = Sample().Broker;
        var own = MqttLinks.OwnId(broker);
        Assert.StartsWith("00-00-00-00-00-01-", own);
        Assert.EndsWith(MqttLinks.ClientName, own);
        var clientId = MqttNetLink.ClientIdFor(broker, own);
        Assert.StartsWith("GID_DEVICE@@@", clientId);
        Assert.True(clientId.Length <= 64);
    }

    [Fact]
    public async Task 真连一个本机的MQTT服务_带签名登录_订阅和发布都通()
    {
        var listener = new TcpListener(IPAddress.Loopback, 0);
        listener.Start();
        var port = ((IPEndPoint)listener.LocalEndpoint).Port;
        listener.Stop();

        var broker = new MqttBroker { Host = "127.0.0.1", Port = port, GroupId = "GID_DEVICE", InstanceId = "post-test", AccessKey = "TESTKEY", SecretKey = "TESTSECRET" };
        var factory = new MqttFactory();
        using var server = factory.CreateMqttServer(new MqttServerOptionsBuilder().WithDefaultEndpoint().WithDefaultEndpointBoundIPAddress(IPAddress.Loopback).WithDefaultEndpointPort(port).Build());
        string? user = null, password = null, seenClient = null;
        server.ValidatingConnectionAsync += e =>
        {
            (user, password, seenClient) = (e.UserName, e.Password, e.ClientId);
            return Task.CompletedTask;
        };
        await server.StartAsync();
        try
        {
            var clientId = MqttNetLink.ClientIdFor(broker, "unit-test");
            using var link = new MqttNetLink(broker, clientId);
            await link.ConnectAsync(default);
            Assert.True(link.IsConnected);
            Assert.Equal("Signature|TESTKEY|post-test", user);
            Assert.Equal(MqttNetLink.Sign(clientId, "TESTSECRET"), password);
            Assert.Equal("GID_DEVICE@@@unit-test", seenClient);

            var got = new TaskCompletionSource<string>(TaskCreationOptions.RunContinuationsAsynchronously);
            using var sub = await link.SubscribeAsync("device/GW9/data", p => got.TrySetResult(p), default);
            await link.PublishAsync("device/GW9/data", "{\"data\":{}}", default);
            var done = await Task.WhenAny(got.Task, Task.Delay(5000));
            Assert.Same(got.Task, done);
            Assert.Equal("{\"data\":{}}", await got.Task);
        }
        finally
        {
            await server.StopAsync();
        }
    }

    // ---- 设备库 ----

    [Fact]
    public void 说明文件夹里的文件变成设备库里的设备类型_坏文件只丢它自己()
    {
        var dir = Path.Combine(Path.GetTempPath(), "mc-mqtt-" + Guid.NewGuid().ToString("N"));
        Directory.CreateDirectory(dir);
        try
        {
            File.WriteAllText(Path.Combine(dir, "a-reactor.json"), SampleJson);
            File.WriteAllText(Path.Combine(dir, "b-broken.json"), "{ \"meta\": {} }");
            var options = Microsoft.Extensions.Options.Options.Create(new DeviceHostOptions { PluginPath = Path.Combine(dir, "no-plugins"), MqttModelPath = dir });
            using var catalog = new DevicePluginCatalog(options, NullLogger<DevicePluginCatalog>.Instance);
            catalog.Load();

            Assert.True(catalog.TryGetType("Mqtt_HP1000", out var entry));
            var dto = entry!.ToDto();
            Assert.Equal(("Mqtt_HP1000", "微型反应釜 (Modbus RTU)（MQTT）", "霍桐工厂"), (dto.TypeName, dto.Name, dto.Manufacturer));
            Assert.Contains("设定目标温度", dto.Commands);
            Assert.NotSame(entry.CreateInstance(), entry.CreateInstance());
            Assert.Contains(entry.Commands().First(c => c.Name == "加热控制").Inputs.Single().Choices!, c => c.Label == "开启");

            var bad = Assert.Single(catalog.LoadErrors);
            Assert.Equal("b-broken.json", bad.File);
            Assert.Contains("productKey", bad.Error);
        }
        finally
        {
            Directory.Delete(dir, true);
        }
    }
}
