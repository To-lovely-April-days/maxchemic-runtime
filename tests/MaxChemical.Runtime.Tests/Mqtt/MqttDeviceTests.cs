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

    // ---- 说明文件 ----

    [Fact]
    public void 说明文件读出型号_读数_指令_报警()
    {
        var m = Sample();
        Assert.Equal("HP1000", m.ProductKey);
        // 网关那头的寄存器表、写入表（地址换成从 0 数）
        Assert.Equal(41, m.Registers.Count);
        var pv = m.Registers.First(r => r.Identifier == "bathTempPv");
        Assert.Equal((0, 2, true, 0.01), (pv.Address, pv.Count, pv.Is32, pv.Scale));
        var sv = m.Writes.First(w => w.Service == "setTargetTemp");
        Assert.Equal(("bathTempSv", 0x32, 2, 100d), (sv.Input, sv.Address, sv.Count, sv.Scale));
        Assert.Equal(2, m.Writes.Count(w => w.Service == "emergencyStop" && w.Input == ""));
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

    // ---- Modbus 帧 ↔ MQTT ----

    private static async Task<(MqttModbusTransport T, MqttDeviceSession S, InMemoryMqttLink Link, MqttFakeGateway Fake)> Transport()
    {
        var model = Sample();
        var link = new InMemoryMqttLink();
        await link.ConnectAsync(default);
        var fake = new MqttFakeGateway(link, model, "GW001");
        var session = new MqttDeviceSession(model, link, "reactor1", "GW001");
        await session.StartAsync();
        await fake.StartAsync(0);
        return (new MqttModbusTransport(session), session, link, fake);
    }

    private static byte[] Frame(params byte[] body) => Crc16Modbus.AppendCrc(body, 0, body.Length);

    [Fact]
    public async Task 读寄存器的帧_拿网关报的数拼成Modbus应答()
    {
        var (t, _, _, fake) = await Transport();
        fake.Set("bathTempPv", 78.53);    // 0x0000 起两个寄存器，int32，×0.01
        fake.Set("stirSpeedPv", 300);     // 0x00FB，uint16
        fake.Set("stirSpeedSv", 500);     // 0x00FC
        await fake.ReportAsync();

        var recv = new byte[64];
        var n = await t.SendAndReceiveAsync(Frame(1, 0x03, 0x00, 0x00, 0x00, 0x02), recv, 3000, default);
        Assert.Equal(9, n);
        Assert.True(Crc16Modbus.Verify(recv[..n]));
        Assert.Equal(new byte[] { 1, 0x03, 4, 0x00, 0x00, 0x1E, 0xAD }, recv[..7]);   // 7853 = 0x00001EAD

        // 连着读两个不同读数的寄存器
        n = await t.SendAndReceiveAsync(Frame(1, 0x03, 0x00, 0xFB, 0x00, 0x02), recv, 3000, default);
        Assert.Equal(new byte[] { 1, 0x03, 4, 0x01, 0x2C, 0x01, 0xF4 }, recv[..7]);

        // 表里没有的寄存器：不回 0，直接说
        var ex = await Assert.ThrowsAsync<InvalidOperationException>(() => t.SendAndReceiveAsync(Frame(1, 0x03, 0x30, 0x00, 0x00, 0x01), recv, 3000, default));
        Assert.Contains("0x3000", ex.Message);
    }

    [Fact]
    public async Task 订阅成了但没有读数_说清楚是没来消息还是格式对不上()
    {
        var model = Sample();
        var link = new InMemoryMqttLink();
        await link.ConnectAsync(default);
        var session = new MqttDeviceSession(model, link, "reactor1", "GW001");
        await session.StartAsync();
        var t = new MqttModbusTransport(session);
        var recv = new byte[64];
        var topic = MqttTopics.For(model.Topics.Data, "GW001");

        // 一条消息都没来：说订了哪个主题、现在填的编号是什么
        Assert.False(session.HasData);
        var ex = await Assert.ThrowsAsync<InvalidOperationException>(() => t.SendAndReceiveAsync(Frame(1, 0x03, 0x00, 0x00, 0x00, 0x02), recv, 3000, default));
        Assert.Contains("还没收到这台设备的读数", ex.Message);
        Assert.Contains(topic, ex.Message);
        Assert.Contains("GW001", ex.Message);
        Assert.Contains("一条读数都没来", ex.Message);

        // 来了消息但读不出数：说格式对不上，带上消息的开头
        await link.PublishAsync(topic, "{\"payload\":{\"bathTempPv\":78.5}}", default);
        ex = await Assert.ThrowsAsync<InvalidOperationException>(() => t.SendAndReceiveAsync(Frame(1, 0x03, 0x00, 0x00, 0x00, 0x02), recv, 3000, default));
        Assert.Contains("来了 1 条消息", ex.Message);
        Assert.Contains("\"payload\"", ex.Message);
        Assert.False(session.HasData);

        // 读得出数了就正常。实机上网关把值放在 params 里、名字大小写也可能不一样：都认
        await link.PublishAsync(topic, "{\"id\":\"48376\",\"params\":{\"BATHTEMPPV\":{\"value\":78.53,\"time\":1797484163000}}}", default);
        Assert.True(session.HasData);
        Assert.Equal(9, await t.SendAndReceiveAsync(Frame(1, 0x03, 0x00, 0x00, 0x00, 0x02), recv, 3000, default));
        Assert.Equal(new byte[] { 1, 0x03, 4, 0x00, 0x00, 0x1E, 0xAD }, recv[..7]);
    }

    // 实机上网关换过控制器：说明文件的寄存器地址全换了（浮点），驱动发的还是它自己那套地址
    [Fact]
    public async Task 说明文件的寄存器换了_驱动的寄存器照驱动自己的表对到读数和指令()
    {
        var model = MqttProductModel.Parse(File.ReadAllText(Path.Combine(AppContext.BaseDirectory, "Mqtt", "HP1000.float-layout.sample.json")));
        model.DriverRegisters = MqttDriverMaps.For("HighPreactor_ModbusRTU");
        Assert.NotNull(model.DriverRegisters);
        var link = new InMemoryMqttLink();
        await link.ConnectAsync(default);
        var fake = new MqttFakeGateway(link, model, "GW001");
        var session = new MqttDeviceSession(model, link, "reactor1", "GW001");
        await session.StartAsync();
        await fake.StartAsync(0);
        var t = new MqttModbusTransport(session);
        var recv = new byte[64];

        // 读：驱动的 0x0000 两个寄存器是釜温 ×100，0x0106 是压力 ×100，0x01F5 起三个是当前段 / 段内时间 ×10 / 段总时间 ×10
        fake.Set("bathTempPv", 78.53); fake.Set("pressure", 1.25);
        fake.Set("runningSection", 2); fake.Set("sectionRunTime", 12.5); fake.Set("sectionRunTotal", 30);
        await fake.ReportAsync();
        await t.SendAndReceiveAsync(Frame(1, 0x03, 0x00, 0x00, 0x00, 0x02), recv, 3000, default);
        Assert.Equal(new byte[] { 1, 0x03, 4, 0x00, 0x00, 0x1E, 0xAD }, recv[..7]);
        await t.SendAndReceiveAsync(Frame(1, 0x03, 0x01, 0x06, 0x00, 0x01), recv, 3000, default);
        Assert.Equal(new byte[] { 1, 0x03, 2, 0x00, 0x7D }, recv[..5]);
        await t.SendAndReceiveAsync(Frame(1, 0x03, 0x01, 0xF5, 0x00, 0x03), recv, 3000, default);
        Assert.Equal(new byte[] { 1, 0x03, 6, 0x00, 0x02, 0x00, 0x7D, 0x01, 0x2C }, recv[..9]);

        // 写：0x0032 两个寄存器 8050 → setTargetTemp 80.5；0x00FC 500 → setStirSpeed；0x01F5 3 → setRunningSection
        await t.SendAndReceiveAsync(Frame(1, 0x10, 0x00, 0x32, 0x00, 0x02, 0x04, 0x00, 0x00, 0x1F, 0x72), recv, 3000, default);
        Assert.Equal(80.5, fake.Get("bathTempSv"), 3);
        using (var doc = JsonDocument.Parse(link.Sent.Last(m => m.Topic == "device/GW001/command").Payload))
        {
            Assert.Equal("setTargetTemp", doc.RootElement.GetProperty("command").GetString());
            Assert.Equal(80.5, doc.RootElement.GetProperty("params").GetProperty("bathTempSv").GetDouble(), 3);
        }
        await t.SendAndReceiveAsync(Frame(1, 0x06, 0x00, 0xFC, 0x01, 0xF4), recv, 3000, default);
        Assert.Equal(500, fake.Get("stirSpeedSv"));
        await t.SendAndReceiveAsync(Frame(1, 0x06, 0x01, 0xF5, 0x00, 0x03), recv, 3000, default);
        Assert.Equal(3, fake.Get("runningSection"));
        // 一段程序温度：新文件里十段温度和时间是一条指令，没改的用网关最近报的
        fake.Set("sp2", 80); fake.Set("st4", 30);
        await fake.ReportAsync();
        await t.SendAndReceiveAsync(Frame(1, 0x10, 0x01, 0xFA, 0x00, 0x02, 0x04, 0x00, 0x00, 0x17, 0x70), recv, 3000, default);
        using (var doc = JsonDocument.Parse(link.Sent.Last(m => m.Topic == "device/GW001/command").Payload))
        {
            Assert.Equal("setProgram", doc.RootElement.GetProperty("command").GetString());
            Assert.Equal(60, doc.RootElement.GetProperty("params").GetProperty("sp1").GetDouble(), 3);
            Assert.Equal(80, doc.RootElement.GetProperty("params").GetProperty("sp2").GetDouble(), 3);
            Assert.Equal(30, doc.RootElement.GetProperty("params").GetProperty("st4").GetDouble(), 3);
        }

        // 驱动表里没有的寄存器：说不知道，不拿说明文件里碰巧同地址的那个顶（那是另一个量）
        var ex = await Assert.ThrowsAsync<InvalidOperationException>(() => t.SendAndReceiveAsync(Frame(1, 0x03, 0x00, 0x0C, 0x00, 0x01), recv, 3000, default));
        Assert.Contains("驱动的寄存器表里没有它", ex.Message);
        await Assert.ThrowsAsync<InvalidOperationException>(() => t.SendAsync(Frame(1, 0x06, 0x00, 0x0C, 0x00, 0x01), 0, 8, default));
    }

    [Fact]
    public async Task 等回执_写法不一样的也认_认不出的说清楚收到了什么()
    {
        var model = Sample();
        var link = new InMemoryMqttLink();
        await link.ConnectAsync(default);
        var session = new MqttDeviceSession(model, link, "reactor1", "GW001") { ReplyTimeout = TimeSpan.FromMilliseconds(400) };
        await session.StartAsync();
        var service = model.Services.First(s => s.Identifier == "setStirSpeed");
        var values = new Dictionary<string, double> { ["stirSpeedSv"] = 500 };
        string LastId() { using var d = JsonDocument.Parse(link.Sent.Last(m => m.Topic == "device/GW001/command").Payload); return d.RootElement.GetProperty("commandId").GetString()!; }

        // 一条都没回
        var ex = await Assert.ThrowsAsync<InvalidOperationException>(() => session.SendAsync(service, values, default));
        Assert.Contains("一条消息都没来", ex.Message);

        // 回了，但编号不是这条的
        var sending = session.SendAsync(service, values, default);
        await link.PublishAsync("device/GW001/command/reply", "{\"id\":\"9\",\"params\":{\"commandId\":\"cmd_other\",\"result\":{\"response\":\"0\"}}}", default);
        ex = await Assert.ThrowsAsync<InvalidOperationException>(() => sending);
        Assert.Contains("认不出是这条指令的回执", ex.Message);
        Assert.Contains("cmd_other", ex.Message);

        // 编号和结果写在最外面的也认
        sending = session.SendAsync(service, values, default);
        await link.PublishAsync("device/GW001/command/reply", "{\"msgId\":\"" + LastId() + "\",\"result\":{\"response\":\"0\",\"desc\":\"success\"}}", default);
        await sending;

        // 认出来了但没写成没成：不当成功
        sending = session.SendAsync(service, values, default);
        await link.PublishAsync("device/GW001/command/reply", "{\"params\":{\"commandId\":\"" + LastId() + "\"}}", default);
        ex = await Assert.ThrowsAsync<InvalidOperationException>(() => sending);
        Assert.Contains("没有写成没成", ex.Message);
    }

    [Fact]
    public async Task 网关没报的那个值_单独说出来_别的照常读()
    {
        var model = MqttProductModel.Parse(File.ReadAllText(Path.Combine(AppContext.BaseDirectory, "Mqtt", "HP1000.float-layout.sample.json")));
        model.DriverRegisters = MqttDriverMaps.For("HighPreactor_ModbusRTU");
        var link = new InMemoryMqttLink();
        await link.ConnectAsync(default);
        var session = new MqttDeviceSession(model, link, "reactor1", "GW001");
        await session.StartAsync();
        var t = new MqttModbusTransport(session);
        var recv = new byte[64];
        await link.PublishAsync("device/GW001/data", "{\"id\":\"1\",\"params\":{\"bathTempPv\":{\"value\":78.53},\"motoralarm\":{\"value\":0}}}", default);

        await t.SendAndReceiveAsync(Frame(1, 0x03, 0x00, 0x00, 0x00, 0x02), recv, 3000, default);
        Assert.Equal(new byte[] { 1, 0x03, 4, 0x00, 0x00, 0x1E, 0xAD }, recv[..7]);
        var ex = await Assert.ThrowsAsync<MaxChemical.Core.MqttValueMissingException>(() => t.SendAndReceiveAsync(Frame(1, 0x03, 0x00, 0x7F, 0x00, 0x01), recv, 3000, default));
        Assert.Equal("fitThreshold", ex.Identifier);
        Assert.Contains("转换拟合阈值", ex.Message);
    }

    [Fact]
    public async Task 写寄存器的帧_变成指令_超范围的不发()
    {
        var (t, _, link, fake) = await Transport();

        // 0x0032 写两个寄存器 = 8050 → setTargetTemp bathTempSv 80.5
        var recv = new byte[64];
        var n = await t.SendAndReceiveAsync(Frame(1, 0x10, 0x00, 0x32, 0x00, 0x02, 0x04, 0x00, 0x00, 0x1F, 0x72), recv, 3000, default);
        Assert.Equal(8, n);
        Assert.Equal(new byte[] { 1, 0x10, 0x00, 0x32, 0x00, 0x02 }, recv[..6]);
        Assert.Equal(80.5, fake.Get("bathTempSv"), 3);
        using (var doc = JsonDocument.Parse(link.Sent.Last(m => m.Topic == "device/GW001/command").Payload))
        {
            Assert.Equal("setTargetTemp", doc.RootElement.GetProperty("command").GetString());
            Assert.StartsWith(MqttLinks.ClientName + "-", doc.RootElement.GetProperty("commandId").GetString());
        }

        // 只发不等应答的那种写法也一样
        Assert.True(await t.SendAsync(Frame(1, 0x10, 0x00, 0xFC, 0x00, 0x01, 0x02, 0x01, 0xF4), 0, 11, default));
        Assert.Equal(500, fake.Get("stirSpeedSv"));

        // 999 ℃ 超出文件里写的 0 ～ 350：不发
        var before = link.Sent.Count(m => m.Topic == "device/GW001/command");
        var ex = await Assert.ThrowsAsync<InvalidOperationException>(() => t.SendAsync(Frame(1, 0x10, 0x00, 0x32, 0x00, 0x02, 0x04, 0x00, 0x01, 0x86, 0x3C), 0, 13, default));
        Assert.Contains("不在范围里", ex.Message);
        Assert.Equal(before, link.Sent.Count(m => m.Topic == "device/GW001/command"));
    }

    [Fact]
    public async Task 网关报的报警交出去_恢复正常也交出去()
    {
        var (_, _, _, fake) = await Transport();
        var got = new List<MqttAlarmMessage>();
        void On(MqttAlarmMessage m) { if (m.DeviceId == "reactor1") lock (got) got.Add(m); }
        MqttAlarmHub.Received += On;
        try
        {
            await fake.AlarmAsync("motorAlarm", 1);
            await fake.AlarmAsync("bathTempAlarm", 1);
            await fake.AlarmAsync("bathTempAlarm", 0);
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

    // ---- 手动联调用：本机起一个 MQTT 服务 + 假网关 ----

    /// <summary>
    /// 没有真设备时在本机把整条路走一遍。平时这条什么都不做；设了环境变量才跑：
    ///   MC_FAKE_GATEWAY_PORT=18830 MC_FAKE_GATEWAY_DEVICE=GW001 MC_FAKE_GATEWAY_SECONDS=600 dotnet test --filter 本机假网关
    /// 然后把说明文件里的 mqtt.broker 改成 127.0.0.1、port 改成 18830，设备的通信方式选 MQTT、MQTT设备编号填 GW001。
    /// </summary>
    [Fact]
    public async Task 本机假网关_手动联调用()
    {
        if (!int.TryParse(Environment.GetEnvironmentVariable("MC_FAKE_GATEWAY_PORT"), out var port)) return;
        var deviceNo = Environment.GetEnvironmentVariable("MC_FAKE_GATEWAY_DEVICE") is { Length: > 0 } n ? n : "GW001";
        var seconds = int.TryParse(Environment.GetEnvironmentVariable("MC_FAKE_GATEWAY_SECONDS"), out var s) ? s : 600;

        using var server = new MqttFactory().CreateMqttServer(new MqttServerOptionsBuilder().WithDefaultEndpoint().WithDefaultEndpointBoundIPAddress(IPAddress.Loopback).WithDefaultEndpointPort(port).Build());
        await server.StartAsync();
        try
        {
            using var link = new MqttNetLink(new MqttBroker { Host = "127.0.0.1", Port = port }, "fake-gateway-" + deviceNo);
            await link.ConnectAsync(default);
            using var fake = new MqttFakeGateway(link, Sample(), deviceNo);
            await fake.StartAsync(2000);
            await Task.Delay(TimeSpan.FromSeconds(seconds));
        }
        finally
        {
            await server.StopAsync();
        }
    }

    // ---- 说明文件夹 ----

    [Fact]
    public void 说明文件对不上驱动_读不了_都列出来()
    {
        var dir = Path.Combine(Path.GetTempPath(), "mc-mqtt-" + Guid.NewGuid().ToString("N"));
        Directory.CreateDirectory(Path.Combine(dir, "plugins"));
        try
        {
            File.WriteAllText(Path.Combine(dir, "NoSuchDriver.json"), SampleJson);
            File.WriteAllText(Path.Combine(dir, "broken.json"), "{ \"meta\": {} }");
            var options = Microsoft.Extensions.Options.Options.Create(new DeviceHostOptions { PluginPath = Path.Combine(dir, "plugins"), MqttModelPath = dir });
            using var catalog = new DevicePluginCatalog(options, NullLogger<DevicePluginCatalog>.Instance);
            catalog.Load();

            Assert.Contains(catalog.LoadErrors, e => e.File == "NoSuchDriver.json" && e.Error.Contains("没有叫 NoSuchDriver 的驱动"));
            Assert.Contains(catalog.LoadErrors, e => e.File == "broken.json" && e.Error.Contains("productKey"));
            Assert.False(MqttGateway.Instance.Supports("NoSuchDriver"));
        }
        finally
        {
            Directory.Delete(dir, true);
        }
    }
}
