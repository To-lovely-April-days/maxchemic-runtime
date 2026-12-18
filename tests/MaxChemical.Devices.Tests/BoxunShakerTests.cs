using DevicePlugins.Devices;
using MaxChemical.Core;
using MaxChemical.Devices.Tests.Bench;
using Xunit;

namespace MaxChemical.Devices.Tests;

/// <summary>
/// 博讯 7 寸屏恒温摇床（BoxunShaker_ModbusRTU）。假从站照厂家文档做：只认 03 / 06，没有的地址回异常 02。
/// 厂家文档没写清楚的三件事（只读区功能码、设定值地址的进制、温度换算）是设备参数，这里把每种选法发出去的帧看住。
/// </summary>
public class BoxunShakerTests
{
    /// <summary>假摇床：寄存器在一张表里，表里没有的地址回异常 02。</summary>
    private sealed class Slave : IDeviceTransportFactory
    {
        public readonly Dictionary<int, ushort> Holding = new();
        public readonly List<string> Frames = new();
        public bool AcceptInput04;            // 认不认功能码 04
        public bool License = true;           // 没许可：启停的写照收，但状态不变
        public SerialPortConfig? Config;

        public Task<IDeviceTransport> CreateTransportAsync(string deviceTypeName, string deviceInstanceId, SerialPortConfig serialConfig, CommunicationMode mode)
        {
            Config = serialConfig;
            return Task.FromResult<IDeviceTransport>(new Link(this));
        }
        public void InvalidateCache() { }

        private sealed class Link : IDeviceTransport
        {
            private readonly Slave _s;
            public Link(Slave s) => _s = s;
            public void Dispose() { }
            public Task<bool> SendAsync(byte[] buffer, int offset, int count, CancellationToken ct) => throw new InvalidOperationException("这个驱动的写都要等回话");

            public Task<int> SendAndReceiveAsync(byte[] f, byte[] recv, int recvTimeoutMs, CancellationToken ct)
            {
                _s.Frames.Add(Convert.ToHexString(f));
                int reg = f[2] << 8 | f[3], arg = f[4] << 8 | f[5];
                byte[] body;
                if (f[1] == 0x04 && !_s.AcceptInput04) body = new byte[] { f[0], 0x84, 0x01 };
                else if (f[1] is 0x03 or 0x04)
                {
                    if (Enumerable.Range(reg, arg).Any(r => !_s.Holding.ContainsKey(r))) body = new byte[] { f[0], (byte)(f[1] | 0x80), 0x02 };
                    else body = new byte[] { f[0], f[1], (byte)(arg * 2) }.Concat(Enumerable.Range(reg, arg).SelectMany(r => new[] { (byte)(_s.Holding[r] >> 8), (byte)_s.Holding[r] })).ToArray();
                }
                else if (f[1] == 0x06)
                {
                    if (!_s.Holding.ContainsKey(reg)) body = new byte[] { f[0], 0x86, 0x02 };
                    else
                    {
                        if (_s.License || reg is not (0x1000 or 0x1002)) _s.Holding[reg] = (ushort)arg;
                        body = f.Take(6).ToArray();
                    }
                }
                else body = new byte[] { f[0], (byte)(f[1] | 0x80), 0x01 };
                var reply = Crc16Modbus.AppendCrc(body, 0, body.Length);
                Array.Copy(reply, recv, reply.Length);
                return Task.FromResult(reply.Length);
            }
        }
    }

    private static async Task<T> With<T>(Slave slave, Func<BoxunShaker_ModbusRTU.BoxunShaker_ModbusRTU, Task<T>> run)
    {
        DriverRunner.EnsureInitialized();
        var before = DeviceServices.TransportFactory;
        var modeBefore = DeviceConnectionConfig.CommunicationMode;
        DeviceServices.TransportFactory = slave;
        DeviceConnectionConfig.CommunicationMode = CommunicationMode.Direct;
        try
        {
            var d = new BoxunShaker_ModbusRTU.BoxunShaker_ModbusRTU { DeviceId = "shaker-" + Guid.NewGuid().ToString("N") };
            d.Parameters.Variables.First(v => v.Name == "DeviceId").Value = d.DeviceId;
            return await run(d);
        }
        finally
        {
            DeviceServices.TransportFactory = before;
            DeviceConnectionConfig.CommunicationMode = modeBefore;
        }
    }

    private static Slave Device() => new()
    {
        Holding =
        {
            [0x10] = 375, [0x11] = 370, [0x16] = 148, [0x17] = 150,
            [0x1000] = 0, [0x1002] = 0, [0x1005] = 0,
            // 设定值地址是十进制的（现场试过）：定值 2000 / 2009 / 2010，程序段 1 是 2020 / 2029 / 2030
            [2000] = 370, [2009] = 120, [2010] = 150,
            [2020] = 300, [2029] = 30, [2030] = 100,
        },
    };

    private static async Task<DeviceCommandResult> Run(IDevice d, string command, params (string Name, object Value)[] inputs)
    {
        var c = d.Commands.First(x => x.Name == command);
        var p = new DeviceParameters();
        foreach (var v in c.InputParameters?.Variables ?? new()) p.Variables.Add((ParameterBase)v.Clone());
        foreach (var (name, value) in inputs) p.Variables.First(v => v.Name == name).Value = value;
        return await c.ExecuteAsync(p);
    }

    private static double Num(DeviceCommandResult r, string name) => Convert.ToDouble(r.OutputParameters.Variables.First(v => v.Name == name).Value);
    private static bool Flag(DeviceCommandResult r, string name) => Convert.ToBoolean(r.OutputParameters.Variables.First(v => v.Name == name).Value);

    [Fact]
    public void 默认的连接设置照厂家文档_采集的读数都有出处()
    {
        var d = new BoxunShaker_ModbusRTU.BoxunShaker_ModbusRTU();
        Assert.Equal("9600", d.Parameters.GetValue<string>("波特率"));
        Assert.Equal("Even", d.Parameters.GetValue<string>("校验位"));
        Assert.Equal("8", d.Parameters.GetValue<string>("数据位"));
        Assert.Equal("One", d.Parameters.GetValue<string>("停止位"));
        Assert.Equal(3, d.Parameters.GetValue<double>("Modbus站号"));
        foreach (var p in d.CollectableParameters)
        {
            var cmd = d.Commands.FirstOrDefault(c => c.Name == p.SourceCommand);
            Assert.NotNull(cmd);
            Assert.Contains(cmd!.OutputParameters.Variables, v => v.Name == p.SourceParam);
        }
    }

    [Fact]
    public async Task 读数_只读区先用04_设备不认就换03_以后一直用03()
    {
        var slave = Device();
        await With(slave, async d =>
        {
            var r = await Run(d, "获取所有数据");
            Assert.True(r.Success, r.ErrorMessage);
            Assert.Equal(37.5, Num(r, "Temperature"), 3);
            Assert.Equal(37.0, Num(r, "TemperatureSV"), 3);
            Assert.Equal(148, Num(r, "Speed"));
            Assert.Equal(150, Num(r, "SpeedSV"));
            Assert.False(Flag(r, "Running"));
            Assert.Equal("Even", slave.Config!.Parity);
            // 03 04 00 10 00 02（先试 04）→ 被拒 → 03 03 00 10 00 02
            Assert.StartsWith("030400100002", slave.Frames[0]);
            Assert.StartsWith("030300100002", slave.Frames[1]);
            Assert.StartsWith("030300160002", slave.Frames[2]);

            slave.Frames.Clear();
            await Run(d, "获取所有数据");
            Assert.DoesNotContain(slave.Frames, f => f.StartsWith("0304"));
            return 0;
        });

        // 设备认 04 的话就一直用 04
        var other = Device();
        other.AcceptInput04 = true;
        await With(other, async d =>
        {
            Assert.True((await Run(d, "获取所有数据")).Success);
            Assert.StartsWith("030400100002", other.Frames[0]);
            Assert.StartsWith("030400160002", other.Frames[1]);
            return 0;
        });
    }

    [Fact]
    public async Task 开照明发的帧和现场实测的那一帧一样_启停没许可时说没做成()
    {
        var slave = Device();
        await With(slave, async d =>
        {
            var r = await Run(d, "照明开关", ("Light", true));
            Assert.True(r.Success, r.ErrorMessage);
            Assert.Contains("03061005000 15D29".Replace(" ", ""), slave.Frames);   // 03 06 10 05 00 01 5D 29
            Assert.True(Flag(r, "Light"));

            r = await Run(d, "设备启停", ("Run", true));
            Assert.True(r.Success, r.ErrorMessage);
            Assert.Equal(1, slave.Holding[0x1000]);

            slave.License = false;
            r = await Run(d, "电机启停", ("Motor", true));
            Assert.False(r.Success);
            Assert.Contains("读回来还是「停止」", r.ErrorMessage);
            Assert.Contains("许可", r.ErrorMessage);
            return 0;
        });
    }

    [Fact]
    public async Task 改设定值_先读再写再读回来对_地址按参数选的进制()
    {
        var slave = Device();
        await With(slave, async d =>
        {
            var r = await Run(d, "设置定值温度", ("TargetTemperature", 37.5));
            Assert.True(r.Success, r.ErrorMessage);
            Assert.Contains("030607D00177C913", slave.Frames);   // 现场试通的那一帧：03 06 07 D0 01 77 C9 13
            r = await Run(d, "设置定值温度", ("TargetTemperature", 42.5));
            Assert.True(r.Success, r.ErrorMessage);
            Assert.Equal(425, slave.Holding[2000]);
            Assert.Equal(42.5, Num(r, "SetValue"), 3);
            Assert.True((await Run(d, "设置定值转速", ("TargetSpeed", 180d))).Success);
            Assert.Equal(180, slave.Holding[2010]);
            Assert.True((await Run(d, "设置定值时间", ("TargetTime", 90d))).Success);
            Assert.Equal(90, slave.Holding[2009]);

            r = await Run(d, "读取程序段", ("Segment", 1d));
            Assert.Equal(30.0, Num(r, "TemperatureSV"), 3);
            Assert.Equal(30, Num(r, "TimeSV"));
            Assert.Equal(100, Num(r, "SpeedSV"));
            r = await Run(d, "设置程序段", ("Segment", 1d), ("TargetTemperature", 28d), ("TargetTime", 45d), ("TargetSpeed", 120d));
            Assert.True(r.Success, r.ErrorMessage);
            Assert.Equal((280, 45, 120), (slave.Holding[2020], slave.Holding[2029], slave.Holding[2030]));

            // 这一段设备上没有（地址读不通）：一个都不写
            var writes = slave.Frames.Count(f => f.StartsWith("0306"));
            r = await Run(d, "设置程序段", ("Segment", 2d), ("TargetTemperature", 28d), ("TargetTime", 45d), ("TargetSpeed", 120d));
            Assert.False(r.Success);
            Assert.Contains("没有这个地址", r.ErrorMessage);
            Assert.Equal(writes, slave.Frames.Count(f => f.StartsWith("0306")));

            // 参数改成十六进制：地址是 0x2000，这台假设备上没有 → 不写
            d.Parameters.Variables.First(v => v.Name == BoxunShaker_ModbusRTU.BoxunShaker_ModbusRTU.SetpointBaseParameter).Value = BoxunShaker_ModbusRTU.BoxunShaker_ModbusRTU.SetpointHex;
            r = await Run(d, "设置定值温度", ("TargetTemperature", 50d));
            Assert.False(r.Success);
            Assert.StartsWith("030320000001", slave.Frames[^1]);
            Assert.Equal(425, slave.Holding[2000]);
            return 0;
        });
    }

    [Fact]
    public async Task 模拟_开了才升温_转速跟着电机()
    {
        var d = new BoxunShaker_ModbusRTU.BoxunShaker_ModbusRTU { IsSimulationMode = true };
        Assert.True((await Run(d, "设置定值温度", ("TargetTemperature", 45d))).Success);
        Assert.True((await Run(d, "设置定值转速", ("TargetSpeed", 200d))).Success);
        var r = await Run(d, "获取所有数据");
        Assert.InRange(Num(r, "Temperature"), 24, 26);
        Assert.Equal(0, Num(r, "Speed"));
        Assert.True((await Run(d, "设备启停", ("Run", true))).Success);
        Assert.True((await Run(d, "电机启停", ("Motor", true))).Success);
        for (var i = 0; i < 12; i++) r = await Run(d, "获取所有数据");
        Assert.InRange(Num(r, "Temperature"), 30, 45.5);
        Assert.InRange(Num(r, "Speed"), 190, 200);
        Assert.Equal(45, Num(r, "TemperatureSV"));
    }
}
