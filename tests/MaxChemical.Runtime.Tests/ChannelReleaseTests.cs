using System.Net;
using System.Net.Sockets;
using DevicePlugins.Devices;
using MaxChemical.Contracts;
using MaxChemical.Core;
using MaxChemical.Runtime.Core.Channels;
using Microsoft.Extensions.Logging.Abstractions;
using Microsoft.Extensions.Options;

namespace MaxChemical.Runtime.Tests;

/// <summary>
/// 通道（串口、网关口、Modbus TCP）没有设备用了就关掉，还有设备用的不关。
/// 设备那头是本机的 TCP 监听：看得见连接是开着还是被关了。整条链（真的驱动 + 登记表 + 监督器）在驱动测试台的 LinkReleaseTests 里。
/// </summary>
public class ChannelReleaseTests
{
    /// <summary>本机的一个口：只接连接、不回话，数着现在开着几条、一共来过几条。</summary>
    private sealed class Listener : IDisposable
    {
        private readonly TcpListener _listener = new(IPAddress.Loopback, 0);
        private readonly CancellationTokenSource _stop = new();
        private int _open, _accepted;

        public Listener()
        {
            _listener.Start();
            _ = Task.Run(async () =>
            {
                try
                {
                    while (true)
                    {
                        var client = await _listener.AcceptTcpClientAsync(_stop.Token);
                        Interlocked.Increment(ref _accepted);
                        Interlocked.Increment(ref _open);
                        _ = Task.Run(async () =>
                        {
                            try
                            {
                                using (client)
                                {
                                    var buffer = new byte[64];
                                    while (await client.GetStream().ReadAsync(buffer, _stop.Token) > 0) { }
                                }
                            }
                            catch (Exception e) when (e is OperationCanceledException or IOException or SocketException or ObjectDisposedException) { }
                            finally { Interlocked.Decrement(ref _open); }
                        });
                    }
                }
                catch (Exception e) when (e is OperationCanceledException or ObjectDisposedException or SocketException) { }
            });
        }

        public int Port => ((IPEndPoint)_listener.LocalEndpoint).Port;
        public int Open => Volatile.Read(ref _open);
        public int Accepted => Volatile.Read(ref _accepted);

        public void Dispose()
        {
            _stop.Cancel();
            _listener.Stop();
        }
    }

    private sealed class Fixed<T> : IOptionsMonitor<T>
    {
        public Fixed(T value) => CurrentValue = value;
        public T CurrentValue { get; }
        public T Get(string? name) => CurrentValue;
        public IDisposable? OnChange(Action<T, string?> listener) => null;
    }

    private static async Task Until(Func<bool> ok, string why)
    {
        var deadline = DateTime.UtcNow.AddSeconds(5);
        while (!ok())
        {
            if (DateTime.UtcNow > deadline) Assert.Fail(why);
            await Task.Delay(10);
        }
    }

    private static HashSet<object> Set(params object[] devices) => new(devices, ReferenceEqualityComparer.Instance);

    /// <summary>往通道上发一帧（不等回话），链路就打开了。</summary>
    private static async Task Touch(ChannelManager channels, object device, string instance)
    {
        using var t = await channels.CreateTransportAsync(device, "Pump", instance,
            new SerialPortConfig { Framing = SerialFraming.AsciiLine, WriteTimeoutMs = 1000 }, CommunicationMode.ZLanGateway);
        Assert.True(await t.SendAsync(new byte[] { 1, 2, 3 }, 0, 3, default));
    }

    [Fact]
    public async Task 网关口_借过它的设备都不用了才关_同名的两台设备不会认混()
    {
        using var p = new Listener();
        using var q = new Listener();
        // 同型号的两台设备，设备参数「DeviceId」都是默认值 P0101（走 P 口）；第三台 P0102 走 Q 口
        await using var channels = new ChannelManager(new Fixed<ChannelOptions>(new ChannelOptions
        {
            GatewayBindings =
            {
                new GatewayBindingOptions { DeviceType = "Pump", DeviceInstanceId = "P0101", Ip = "127.0.0.1", Port = p.Port },
                new GatewayBindingOptions { DeviceType = "Pump", DeviceInstanceId = "P0102", Ip = "127.0.0.1", Port = q.Port },
            },
        }), NullLoggerFactory.Instance);
        object a = new(), b = new(), c = new();
        await Touch(channels, a, "P0101");
        await Touch(channels, b, "P0101");
        await Touch(channels, c, "P0102");
        await Until(() => p.Open == 1 && q.Open == 1, "两个口都该开着");
        Assert.Equal(2, channels.GetAll().Count);

        // 都还要用：什么都不关
        Assert.Empty(await channels.CloseUnusedAsync(Set(a, b, c)));

        // a 不用了：P 口上还有 b，不关
        Assert.Empty(await channels.CloseUnusedAsync(Set(b, c)));
        Assert.Equal(1, p.Open);

        // c 不用了（断开了，设备还在）：Q 口关掉，P 口不动。通道列表里 Q 还在，是空闲的
        var closed = await channels.CloseUnusedAsync(Set(b));
        Assert.Equal(new[] { $"127.0.0.1:{q.Port}" }, closed);
        await Until(() => q.Open == 0, "Q 口没人用了，连接还开着");
        Assert.Equal(1, p.Open);
        Assert.Equal(ChannelHealth.Idle, channels.GetAll().Single(x => x.Key == $"127.0.0.1:{q.Port}").Health);
        Assert.Empty(await channels.CloseUnusedAsync(Set(b)));   // 已经关了的不再关一遍

        // c 卸掉了（删了）：通道列表里不再有 Q
        channels.Forget(c);
        Assert.Equal(new[] { $"127.0.0.1:{p.Port}" }, channels.GetAll().Select(x => x.Key));

        // b 也卸掉了：P 口关掉
        channels.Forget(b);
        Assert.Single(await channels.CloseUnusedAsync(Set(), Set()));
        await Until(() => p.Open == 0, "P 口没人用了，连接还开着");

        // 关过的通道还能用：c 再来借，重新打开
        await Touch(channels, c, "P0102");
        await Until(() => q.Open == 1, "再来借的时候该重新打开");
        Assert.Equal(2, q.Accepted);
        Assert.Equal(ChannelHealth.Connected, channels.GetAll().Single().Health);
    }

    [Fact]
    public async Task 重新部署时原样重建的设备_借用记到新的名下_口不关()
    {
        using var p = new Listener();
        await using var channels = new ChannelManager(new Fixed<ChannelOptions>(new ChannelOptions
        {
            GatewayBindings = { new GatewayBindingOptions { DeviceType = "Pump", DeviceInstanceId = "P0101", Ip = "127.0.0.1", Port = p.Port } },
        }), NullLoggerFactory.Instance);
        object old = new(), rebuilt = new();
        await Touch(channels, old, "P0101");
        await Until(() => p.Open == 1, "口该开着");

        channels.HandOver(old, rebuilt);
        Assert.Empty(await channels.CloseUnusedAsync(Set(rebuilt), Set(rebuilt)));
        Assert.Equal(1, p.Open);
        Assert.Equal(1, p.Accepted);
    }

    [Fact]
    public async Task 卸掉的设备临走前又借了一次_下一轮照样关掉()
    {
        using var p = new Listener();
        await using var channels = new ChannelManager(new Fixed<ChannelOptions>(new ChannelOptions
        {
            GatewayBindings = { new GatewayBindingOptions { DeviceType = "Pump", DeviceInstanceId = "P0101", Ip = "127.0.0.1", Port = p.Port } },
        }), NullLoggerFactory.Instance);
        object gone = new();
        await Touch(channels, gone, "P0101");
        channels.Forget(gone);
        Assert.Single(await channels.CloseUnusedAsync(Set(), Set()));
        await Until(() => p.Open == 0, "口该关了");

        // 驱动里有一条读数命令正好没做完：又来借、又把口打开了
        await Touch(channels, gone, "P0101");
        await Until(() => p.Open == 1, "口又被打开了");
        Assert.Single(await channels.CloseUnusedAsync(Set(), Set()));
        await Until(() => p.Open == 0, "下一轮该把它关掉");
    }

    [Fact]
    public async Task 没说是谁来借的通道_不自动关()
    {
        using var p = new Listener();
        await using var channels = new ChannelManager(new Fixed<ChannelOptions>(new ChannelOptions
        {
            GatewayBindings = { new GatewayBindingOptions { DeviceType = "Pump", DeviceInstanceId = "P0101", Ip = "127.0.0.1", Port = p.Port } },
        }), NullLoggerFactory.Instance);
        using (var t = await channels.CreateTransportAsync("Pump", "P0101", new SerialPortConfig { Framing = SerialFraming.AsciiLine, WriteTimeoutMs = 1000 }, CommunicationMode.ZLanGateway))
            await t.SendAsync(new byte[] { 1 }, 0, 1, default);
        await Until(() => p.Open == 1, "口该开着");
        Assert.Empty(await channels.CloseUnusedAsync(Set(), Set()));
        Assert.Equal(1, p.Open);
    }

    [Fact]
    public async Task ModbusTcp_连着的设备一台都没有了才关连接_再连重新打开()
    {
        using var server = new Listener();
        await using var channel = new ModbusTcpChannel(new ModbusTcpOptions { IpAddress = "127.0.0.1", Port = server.Port },
            new Dictionary<string, ModbusDeviceMapping>(), new ChannelOptions(), NullLogger.Instance);

        Assert.True(await channel.ConnectAsync("P0101"));
        Assert.True(await channel.ConnectAsync("P0102"));
        await Until(() => server.Open == 1, "两台设备共用一条连接");

        Assert.True(await channel.DisconnectAsync("P0101"));
        await Task.Delay(200);
        Assert.Equal(1, server.Open);   // 还有一台连着
        Assert.True(channel.IsConnected("P0102"));

        Assert.True(await channel.DisconnectAsync("P0102"));
        await Until(() => server.Open == 0, "连着的设备都没有了，TCP 连接还开着");
        Assert.Equal(ChannelHealth.Idle, channel.Snapshot().Health);

        Assert.True(await channel.ConnectAsync("P0101"));
        await Until(() => server.Open == 1, "再连的时候该重新打开");
        Assert.Equal(2, server.Accepted);
    }
}
