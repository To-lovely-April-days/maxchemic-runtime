using System.Net;
using System.Net.Sockets;
using DevicePlugins.Devices;
using MaxChemical.Contracts;
using MaxChemical.Core;
using MaxChemical.Devices.Tests.Bench;
using MaxChemical.Runtime.Core.Channels;
using MaxChemical.Runtime.Core.Devices;
using Microsoft.Extensions.Logging.Abstractions;
using Microsoft.Extensions.Options;
using Xunit;

namespace MaxChemical.Devices.Tests;

/// <summary>
/// 设备删了 / 断开了以后，它占着的连接要放掉；同一个口上还有别的设备在用的不能关。
///
/// 拿真的驱动（博讯摇床，Modbus RTU）、真的设备登记表、监督器和通道管理器跑，设备那头是本机的假网关（TCP）：
/// 网关那头看得见连接是开着还是被关了。串口和网关口走的是同一套「谁在用、没人用就关」的逻辑，
/// 差别只在最后一步是关 TCP 还是关 COM 口（这台电脑上没有真串口，COM 口那一步这里测不到）。
/// </summary>
public class LinkReleaseTests
{
    private const string Shaker = "BoxunShaker_ModbusRTU";

    /// <summary>假网关的一个口：后面挂着会回话的 Modbus RTU 从站（读回 0，写原样回）。记着现在开着几条连接、一共来过几条。</summary>
    private sealed class FakeGatewayPort : IDisposable
    {
        private readonly TcpListener _listener = new(IPAddress.Loopback, 0);
        private readonly CancellationTokenSource _stop = new();
        private int _open, _accepted;

        public FakeGatewayPort()
        {
            _listener.Start();
            _ = AcceptAsync();
        }

        public int Port => ((IPEndPoint)_listener.LocalEndpoint).Port;
        public int Open => Volatile.Read(ref _open);
        public int Accepted => Volatile.Read(ref _accepted);

        private async Task AcceptAsync()
        {
            try
            {
                while (!_stop.IsCancellationRequested)
                {
                    var client = await _listener.AcceptTcpClientAsync(_stop.Token);
                    Interlocked.Increment(ref _accepted);
                    Interlocked.Increment(ref _open);
                    _ = ServeAsync(client);
                }
            }
            catch (Exception e) when (e is OperationCanceledException or ObjectDisposedException or SocketException) { }
        }

        private async Task ServeAsync(TcpClient client)
        {
            try
            {
                using (client)
                {
                    var stream = client.GetStream();
                    var frame = new byte[8];   // 03 / 04 / 06 的请求都是 8 个字节
                    while (true)
                    {
                        int got = 0;
                        while (got < frame.Length)
                        {
                            int n = await stream.ReadAsync(frame.AsMemory(got), _stop.Token);
                            if (n == 0) return;   // 对面把连接关了
                            got += n;
                        }
                        byte[] body;
                        if (frame[1] is 0x03 or 0x04)
                        {
                            int count = frame[4] << 8 | frame[5];
                            body = new byte[3 + count * 2];
                            body[0] = frame[0];
                            body[1] = frame[1];
                            body[2] = (byte)(count * 2);
                        }
                        else body = frame.Take(6).ToArray();
                        var reply = Crc16Modbus.AppendCrc(body, 0, body.Length);
                        await stream.WriteAsync(reply, _stop.Token);
                    }
                }
            }
            catch (Exception e) when (e is OperationCanceledException or IOException or ObjectDisposedException or SocketException) { }
            finally
            {
                Interlocked.Decrement(ref _open);
            }
        }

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

    /// <summary>一套真的设备宿主：登记表 + 监督器 + 通道管理器。两个假网关口：P（BXS0001 走）、Q（BXS0002 走）。</summary>
    private sealed class Rig : IAsyncDisposable
    {
        public readonly FakeGatewayPort P = new(), Q = new();
        public readonly ChannelManager Channels;
        public readonly DeviceRegistry Registry;
        public readonly DeviceSupervisor Supervisor;
        private readonly CancellationTokenSource _stop = new();
        private readonly Task _supervising;
        private readonly IDeviceTransportFactory _factoryBefore;

        public Rig()
        {
            DriverRunner.EnsureInitialized();
            var channelOptions = new ChannelOptions
            {
                GatewayBindings =
                {
                    new GatewayBindingOptions { DeviceType = Shaker, DeviceInstanceId = "BXS0001", Ip = "127.0.0.1", Port = P.Port },
                    new GatewayBindingOptions { DeviceType = Shaker, DeviceInstanceId = "BXS0002", Ip = "127.0.0.1", Port = Q.Port },
                },
            };
            var hostOptions = new DeviceHostOptions
            {
                PluginPath = AppContext.BaseDirectory,   // 驱动都是这个测试项目引用的，就在输出目录里
                Simulation = false,
                Supervisor = { CheckIntervalSeconds = 0.2, OperationTimeoutSeconds = 5 },
            };
            var host = new Fixed<DeviceHostOptions>(hostOptions);
            Channels = new ChannelManager(new Fixed<ChannelOptions>(channelOptions), NullLoggerFactory.Instance);
            var catalog = new DevicePluginCatalog(Options.Create(hostOptions), NullLogger<DevicePluginCatalog>.Instance);
            catalog.Load();
            Registry = new DeviceRegistry(new DeviceInstanceFactory(catalog, NullLogger<DeviceInstanceFactory>.Instance), host,
                NullLogger<DeviceRegistry>.Instance, new DeviceModeStore(), Channels);
            Supervisor = new DeviceSupervisor(Registry, host, NullLogger<DeviceSupervisor>.Instance);

            _factoryBefore = DeviceServices.TransportFactory;
            DeviceServices.TransportFactory = Channels;
            _supervising = Task.Run(() => Supervisor.RunAsync(_stop.Token));
        }

        /// <summary>一台摇床：走网关，设备参数「DeviceId」定它走哪个口（A、B 都用默认的 BXS0001 → 共用 P 口）。</summary>
        public static DeviceInstanceConfig Device(string id, string instance = "BXS0001", bool? simulation = null)
            => new(id, Shaker, id, simulation, true, new Dictionary<string, string?> { ["通信方式"] = "ZLanGateway", ["DeviceId"] = instance });

        public async Task Connected(params string[] ids)
        {
            foreach (var id in ids)
                await Until(() => Registry.Get(id)?.State == DeviceRuntimeState.Connected, $"设备 {id} 没连上：{Registry.Get(id)?.LastError}");
        }

        public async ValueTask DisposeAsync()
        {
            _stop.Cancel();
            try { await _supervising; } catch (OperationCanceledException) { }
            try { await Registry.UnloadAsync(default); } catch (InvalidOperationException) { }
            await Channels.DisposeAsync();
            DeviceServices.TransportFactory = _factoryBefore;
            P.Dispose();
            Q.Dispose();
        }
    }

    private static async Task Until(Func<bool> ok, string why, int timeoutMs = 8000)
    {
        var deadline = DateTime.UtcNow.AddMilliseconds(timeoutMs);
        while (!ok())
        {
            if (DateTime.UtcNow > deadline) Assert.Fail(why);
            await Task.Delay(20);
        }
    }

    /// <summary>过几轮监督器（每轮 0.2 秒），看状态稳不稳。</summary>
    private static Task AFewRounds() => Task.Delay(1500);

    [Fact]
    public async Task 删掉一台_只有它在用的口关掉_别的口和共用的口不动()
    {
        await using var rig = new Rig();
        // A、B 两台的「DeviceId」参数都是默认的 BXS0001（同型号的设备默认值一样）：共用 P 口。C 走 Q 口
        Assert.Empty(await rig.Registry.LoadAsync(new[] { Rig.Device("A"), Rig.Device("B"), Rig.Device("C", "BXS0002") }, default));
        await rig.Connected("A", "B", "C");
        Assert.Equal(1, rig.P.Open);
        Assert.Equal(1, rig.Q.Open);

        // 删 C：Q 口放掉；P 口上的 A、B 不受影响
        Assert.True(await rig.Registry.RemoveAsync("C", default));
        await Until(() => rig.Q.Open == 0, "C 删了，它独占的 Q 口还开着");
        Assert.Null(rig.Registry.Get("C"));
        Assert.DoesNotContain(rig.Channels.GetAll(), c => c.Key.EndsWith(":" + rig.Q.Port));

        // 删 A：P 口上还有 B 在用，不能关，也不能关了再开
        Assert.True(await rig.Registry.RemoveAsync("A", default));
        await AFewRounds();
        Assert.Equal(1, rig.P.Open);
        Assert.Equal(1, rig.P.Accepted);
        Assert.Equal(DeviceRuntimeState.Connected, rig.Registry.Get("B")!.State);

        // 删 B：P 口上没有设备了，放掉
        Assert.True(await rig.Registry.RemoveAsync("B", default));
        await Until(() => rig.P.Open == 0, "P 口上的设备都删了，口还开着");
        await AFewRounds();
        Assert.Equal(0, rig.P.Open);
        Assert.Equal(0, rig.Q.Open);
        Assert.Equal(1, rig.P.Accepted);   // 没有谁又把口打开
        Assert.Equal(1, rig.Q.Accepted);
    }

    [Fact]
    public async Task 手动断开一台_它独占的口放掉_再点连接重新打开()
    {
        await using var rig = new Rig();
        await rig.Registry.LoadAsync(new[] { Rig.Device("A"), Rig.Device("B"), Rig.Device("C", "BXS0002") }, default);
        await rig.Connected("A", "B", "C");

        await rig.Supervisor.DisconnectAsync("C", default);
        await Until(() => rig.Q.Open == 0, "C 断开了，它独占的 Q 口还开着");
        // 共用 P 口的两台断开一台：口留着
        await rig.Supervisor.DisconnectAsync("A", default);
        await AFewRounds();
        Assert.Equal(0, rig.Q.Open);
        Assert.Equal(1, rig.P.Open);
        Assert.Equal(1, rig.P.Accepted);
        Assert.Equal(DeviceRuntimeState.Connected, rig.Registry.Get("B")!.State);

        Assert.NotNull(rig.Supervisor.RequestConnect("C"));
        await rig.Connected("C");
        Assert.Equal(1, rig.Q.Open);
        Assert.Equal(2, rig.Q.Accepted);
    }

    [Fact]
    public async Task 重新部署_删掉的那台的口关掉_没变的设备的口不用关了再开()
    {
        await using var rig = new Rig();
        await rig.Registry.LoadAsync(new[] { Rig.Device("A"), Rig.Device("C", "BXS0002") }, default);
        await rig.Connected("A", "C");

        // 画布上删了 C，重新部署：只剩 A（设置没变）
        Assert.Empty(await rig.Registry.LoadAsync(new[] { Rig.Device("A") }, default));
        await Until(() => rig.Q.Open == 0, "重新部署以后 C 没了，它独占的 Q 口还开着");
        await rig.Connected("A");
        await AFewRounds();
        Assert.Equal(1, rig.P.Open);
        Assert.Equal(1, rig.P.Accepted);   // A 的口一直是原来那条连接
        Assert.Equal(0, rig.Q.Open);
    }

    [Fact]
    public async Task 设备换了口_原来的口放掉()
    {
        await using var rig = new Rig();
        await rig.Registry.LoadAsync(new[] { Rig.Device("A"), Rig.Device("C", "BXS0002") }, default);
        await rig.Connected("A", "C");

        // C 的连接设置改了：从 Q 口换到 P 口（设备面板里不部署就调试、改连接设置走的是这条）
        await rig.Registry.PutAsync(Rig.Device("C", "BXS0001"), default);
        await Until(() => rig.Q.Open == 0, "C 换到别的口了，原来的 Q 口还开着");
        await rig.Connected("A", "C");
        await AFewRounds();
        Assert.Equal(1, rig.P.Open);
        Assert.Equal(1, rig.P.Accepted);   // A 一直在用的 P 口没有被关过
        Assert.Equal(0, rig.Q.Open);
    }
}
