using System.Collections.Concurrent;
using System.Net.Sockets;
using System.Text.Json;
using DevicePlugins.Devices;
using MaxChemical.Contracts;
using Microsoft.Extensions.Logging;
using NModbus;

namespace MaxChemical.Runtime.Core.Channels;

/// <summary>
/// Modbus TCP 通道：取代旧的 ModbusTcpConnectionManager，作为 Modbus TCP 驱动的统一连接管理器
/// （DeviceConnectionManagerFactory.SetInstance）。驱动代码不用改，照旧调 ReadAsync / WriteAsync(ComId, 命令名)。
///
/// 和旧实现的区别：
/// - 一条常开的 TCP 连接，读写串行（旧的每次读写新建连接，最多 3 个并发）；连着的设备一台都没有了（都断开 / 删了）就关掉，再有设备连时重开。
/// - 地址映射从配置文件读（旧的写死在代码里），编解码用原样搬过来的 ModbusTcpCodec，写进设备的寄存器值不变。
/// - 断线按通道统一的退避重连，健康状态出现在 /api/v1/channels。
/// - 读失败（连接断了）会重连后再读一次；设备没应答不重试（共用一条连接，重试会拖住别的设备）；
///   **写不自动重发**（旧的读写都会用新连接再做一次）。
///   为了不把写发在已经被服务器断掉的空闲连接上，空闲超过 IdleReconnectSeconds 的连接在使用前先换新的。
/// - 映射里的 SlaveId 生效（旧代码解析地址时固定用 1；现有映射全是 1，结果一样）。
/// </summary>
public sealed class ModbusTcpChannel : IDeviceConnectionManager, IAsyncDisposable
{
    private readonly ModbusTcpOptions _options;
    private readonly IReadOnlyDictionary<string, ModbusDeviceMapping> _map;
    private readonly ILogger _logger;
    private readonly ChannelHealthTracker _tracker;
    private readonly SemaphoreSlim _gate = new(1, 1);
    private readonly ConcurrentDictionary<string, bool> _deviceConnected = new(StringComparer.Ordinal);

    private TcpClient? _client;
    private IModbusMaster? _master;
    private DateTime _lastUsedUtc;
    private bool _disposed;

    public ModbusTcpChannel(ModbusTcpOptions options, IReadOnlyDictionary<string, ModbusDeviceMapping> map, ChannelOptions channelOptions, ILogger logger)
    {
        _options = options;
        _map = map;
        _logger = logger;
        Key = $"{options.IpAddress}:{options.Port}";
        _tracker = new ChannelHealthTracker(Key, "ModbusTcp", channelOptions, logger, dto => HealthChanged?.Invoke(this, dto));
    }

    public string Key { get; }

    public event EventHandler<ChannelDto>? HealthChanged;

    public ChannelDto Snapshot() => _tracker.Snapshot();

    /// <summary>读地址映射文件。格式见 config/modbus-tcp-map.json。</summary>
    public static IReadOnlyDictionary<string, ModbusDeviceMapping> LoadMap(string path)
    {
        using var stream = File.OpenRead(path);
        using var doc = JsonDocument.Parse(stream, new JsonDocumentOptions { CommentHandling = JsonCommentHandling.Skip, AllowTrailingCommas = true });
        var result = new Dictionary<string, ModbusDeviceMapping>(StringComparer.Ordinal);
        if (!doc.RootElement.TryGetProperty("Devices", out var devices) || devices.ValueKind != JsonValueKind.Object) return result;

        foreach (var d in devices.EnumerateObject())
        {
            var mapping = new ModbusDeviceMapping { ComId = d.Name, SlaveId = 1 };
            if (d.Value.TryGetProperty("SlaveId", out var slave) && slave.ValueKind == JsonValueKind.Number && slave.TryGetByte(out var id))
                mapping.SlaveId = id;
            if (d.Value.TryGetProperty("Addresses", out var addresses) && addresses.ValueKind == JsonValueKind.Object)
            {
                foreach (var a in addresses.EnumerateObject())
                {
                    if (a.Value.ValueKind == JsonValueKind.String) mapping.CommandAddresses[a.Name] = a.Value.GetString()!;
                }
            }
            result[d.Name] = mapping;
        }
        return result;
    }

    // ---- IDeviceConnectionManager ----

    public async Task<bool> ConnectAsync(string deviceId)
    {
        try
        {
            await RunAsync(deviceId, "（连接）", _ => true, idempotent: true).ConfigureAwait(false);
            _deviceConnected[deviceId] = true;
            _logger.LogInformation("设备通过 Modbus TCP 通道 {Channel} 连接成功：{DeviceId}", Key, deviceId);
            return true;
        }
        catch (Exception ex)
        {
            _logger.LogError(ex, "设备通过 Modbus TCP 通道 {Channel} 连接失败：{DeviceId}", Key, deviceId);
            return false;
        }
    }

    public async Task<bool> DisconnectAsync(string deviceId)
    {
        // 连接是多台设备共用的，一台设备断开只改它自己的状态；连着的一台都没有了，才把这条 TCP 连接关掉
        _deviceConnected[deviceId] = false;
        _logger.LogInformation("设备已断开 Modbus TCP 通道：{DeviceId}", deviceId);
        if (!AnyConnected) await CloseIfUnusedAsync().ConfigureAwait(false);
        return true;
    }

    private bool AnyConnected => _deviceConnected.Values.Any(c => c);

    /// <summary>链路现在是不是开着。</summary>
    public bool IsOpen => _master != null;

    /// <summary>没有设备连着了：等正在进行的读写结束，关掉 TCP 连接，状态回到 Idle。以后有设备再连，照常重新打开。</summary>
    private async Task CloseIfUnusedAsync()
    {
        if (_disposed) return;
        await _gate.WaitAsync().ConfigureAwait(false);
        try
        {
            // 等锁的时候可能又有设备连上了
            if (_disposed || AnyConnected) return;
            var wasOpen = _master != null;
            DropLink();
            _tracker.Reset();
            if (wasOpen) _logger.LogInformation("Modbus TCP 通道 {Channel} 没有设备连着了，已关闭", Key);
        }
        finally
        {
            _gate.Release();
        }
    }

    public Task<bool> CheckConnectionAsync(string deviceId) => Task.FromResult(IsConnected(deviceId));

    public bool IsConnected(string deviceId)
        => _deviceConnected.TryGetValue(deviceId, out var c) && c && _tracker.Health != ChannelHealth.Disconnected;

    public Task<T> ReadAsync<T>(string deviceId, string address)
    {
        var info = Resolve(deviceId, address);
        return RunAsync(deviceId, address, master => ModbusTcpCodec.Read<T>(master, info), idempotent: true);
    }

    public async Task<bool> WriteAsync<T>(string deviceId, string address, T value)
    {
        var info = Resolve(deviceId, address);
        await RunAsync(deviceId, address, master =>
        {
            ModbusTcpCodec.Write(master, info, value);
            return true;
        }, idempotent: false).ConfigureAwait(false);
        return true;
    }

    // ---- 内部 ----

    private ModbusAddressInfo Resolve(string deviceId, string address)
    {
        if (!_map.TryGetValue(deviceId, out var mapping))
            throw new InvalidOperationException($"设备 {deviceId} 没有配置Modbus地址映射");
        if (!mapping.CommandAddresses.TryGetValue(address, out var modbusAddress))
            throw new InvalidOperationException($"设备 {deviceId} 的命令 {address} 没有配置Modbus地址");

        var info = ModbusTcpCodec.ParseModbusAddress(modbusAddress);
        info.SlaveId = mapping.SlaveId;
        return info;
    }

    /// <param name="idempotent">读：连接断了（不是设备没应答）时重连再做一次；写：不重发。</param>
    private async Task<T> RunAsync<T>(string deviceId, string address, Func<IModbusMaster, T> op, bool idempotent)
    {
        ObjectDisposedException.ThrowIf(_disposed, this);
        await _gate.WaitAsync().ConfigureAwait(false);
        _tracker.CountRequest();
        try
        {
            // 排队等锁期间通道可能已经关了：不能再开新连接（会漏掉一条没人关的 TCP 连接）
            ObjectDisposedException.ThrowIf(_disposed, this);

            int attempts = idempotent ? 2 : 1;
            for (int attempt = 1; ; attempt++)
            {
                if (_master != null && (DateTime.UtcNow - _lastUsedUtc).TotalSeconds > Math.Max(1, _options.IdleReconnectSeconds))
                {
                    _logger.LogDebug("Modbus TCP 通道 {Channel} 空闲太久，换一条新连接", Key);
                    DropLink();
                }

                var master = await EnsureLinkAsync().ConfigureAwait(false);
                try
                {
                    var work = Task.Run(() => op(master));
                    var timeout = TimeSpan.FromMilliseconds(Math.Max(100, _options.OperationTimeoutMs));
                    var result = await work.WaitAsync(timeout).ConfigureAwait(false);
                    _lastUsedUtc = DateTime.UtcNow;
                    _tracker.RecordSuccess();
                    return result;
                }
                catch (SlaveException)
                {
                    // 设备回了 Modbus 异常码：链路是好的，是请求本身的问题（地址不对、值不允许……）
                    _lastUsedUtc = DateTime.UtcNow;
                    _tracker.RecordSuccess();
                    throw;
                }
                catch (Exception ex) when (ex is TimeoutException || IsSocketTimeout(ex))
                {
                    // 同步调用还卡在 socket 上：关掉连接让它结束，下次重开
                    DropLink();
                    _tracker.RecordNoResponse(ex);
                    _logger.LogWarning("Modbus TCP 读写没有应答：{DeviceId}.{Address}", deviceId, address);
                    // 设备没应答不重试：所有设备共用这一条连接，重试会让别的设备多等一个超时
                    throw;
                }
                catch (Exception ex) when (IsLinkError(ex))
                {
                    DropLink();
                    if (attempt >= attempts)
                    {
                        _tracker.CountFailure();
                        _tracker.MarkDisconnected(ex);
                        throw;
                    }
                    _logger.LogWarning("Modbus TCP 连接出错，重连后再读一次：{DeviceId}.{Address} - {Error}", deviceId, address, ex.Message);
                }
            }
        }
        finally
        {
            _gate.Release();
        }
    }

    private async Task<IModbusMaster> EnsureLinkAsync()
    {
        if (_master != null) return _master;
        _tracker.EnsureCanConnect();

        var client = new TcpClient { NoDelay = true };
        try
        {
            using var cts = new CancellationTokenSource(Math.Max(100, _options.ConnectTimeout));
            await client.ConnectAsync(_options.IpAddress, _options.Port, cts.Token).ConfigureAwait(false);
            client.Client.SetSocketOption(SocketOptionLevel.Socket, SocketOptionName.KeepAlive, true);
            client.ReceiveTimeout = _options.OperationTimeoutMs;
            client.SendTimeout = _options.OperationTimeoutMs;

            var master = new ModbusFactory().CreateMaster(client);
            ConfigureTransport(master);

            _client = client;
            _master = master;
            _lastUsedUtc = DateTime.UtcNow;
            _tracker.LinkOpened();
            return master;
        }
        catch (Exception ex)
        {
            client.Dispose();
            _tracker.CountFailure();
            _tracker.MarkDisconnected(ex);
            throw new ChannelUnavailableException(Key, $"Modbus TCP 通道 {Key} 连接失败：{ex.Message}", ex);
        }
    }

    /// <summary>和旧实现一样：读写超时 OperationTimeoutMs，NModbus 自己不重试（用反射，兼容 NModbus 不同版本的属性位置）。</summary>
    private void ConfigureTransport(IModbusMaster master)
    {
        try
        {
            var transport = master.GetType().GetProperty("Transport")?.GetValue(master);
            if (transport == null) return;
            transport.GetType().GetProperty("ReadTimeout")?.SetValue(transport, _options.OperationTimeoutMs);
            transport.GetType().GetProperty("WriteTimeout")?.SetValue(transport, _options.OperationTimeoutMs);
            transport.GetType().GetProperty("Retries")?.SetValue(transport, 0);
        }
        catch (Exception ex)
        {
            _logger.LogWarning("设置 Modbus 超时参数失败：{Error}", ex.Message);
        }
    }

    /// <summary>NModbus 读不到应答时抛的是 IOException（里面是 SocketError.TimedOut），不是 TimeoutException。设备没应答不算断线。</summary>
    private static bool IsSocketTimeout(Exception ex)
    {
        for (var e = ex; e != null; e = e.InnerException)
        {
            if (e is SocketException { SocketErrorCode: SocketError.TimedOut }) return true;
        }
        return false;
    }

    private static bool IsLinkError(Exception ex)
        => ex is IOException or SocketException or ObjectDisposedException
           || ex.InnerException is IOException or SocketException;

    private void DropLink()
    {
        var client = _client;
        var master = _master;
        _client = null;
        _master = null;
        try { master?.Dispose(); } catch { }
        try { client?.Close(); } catch { }
        try { client?.Dispose(); } catch { }
    }

    public async ValueTask DisposeAsync()
    {
        if (_disposed) return;
        _disposed = true;
        var acquired = await _gate.WaitAsync(TimeSpan.FromSeconds(5)).ConfigureAwait(false);
        try { DropLink(); }
        finally { if (acquired) _gate.Release(); }
    }
}
