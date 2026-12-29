using System.Collections.Concurrent;
using MaxChemical.Contracts;
using MaxChemical.Core;
using Microsoft.Extensions.Logging;
using Microsoft.Extensions.Options;

namespace MaxChemical.Runtime.Core.Channels;

/// <summary>
/// 驱动拿字节通道的入口（实现 MaxChemical.Core 的 IDeviceTransportFactory，启动时赋给 DeviceServices.TransportFactory）。
/// 路由规则和旧程序的 DeviceTransportFactory 一样：
///   - Direct：按串口名找 SerialChannel
///   - ZLanGateway：按网关绑定找 GatewayChannel，没绑定就报错
///   - PLC / ModbusTcp：不走字节通道，走 ConnectionManager，报错
///   - RemoteServer：Device 基类自己创建 RemoteGatewayTransport，不经过这里
/// 不同的是：返回的 transport 只是通道的一个「借用」，驱动 Dispose 它不会关掉通道。
///
/// 通道什么时候关：每条通道记着哪几台设备借过它（_users，记的是设备对象本身——驱动报上来的设备实例 ID
/// 是设备参数「DeviceId」，同型号的几台默认值一样，认不准）。设备卸掉时登记表叫 Forget 把它划掉，
/// 再叫 CloseUnusedAsync：借过这条通道的设备里一台还要连着的都没有了，就把链路关掉（串口放掉）；
/// 同一个串口 / 网关口上还有别的设备要连着的，不关。
/// </summary>
public sealed class ChannelManager : IDeviceLinkFactory, IAsyncDisposable
{
    private readonly ConcurrentDictionary<string, DeviceChannel> _channels = new(StringComparer.OrdinalIgnoreCase);
    // 通道（_channels 的键）→ 借过它的设备（设备对象，按引用认）。受 _usersLock 保护。
    private readonly Dictionary<string, HashSet<object>> _users = new(StringComparer.OrdinalIgnoreCase);
    // 没说是谁来借的通道（不是经设备基类来的）：不知道还有没有人用，不自动关（和原来一样常开）
    private readonly HashSet<string> _pinned = new(StringComparer.OrdinalIgnoreCase);
    private readonly object _usersLock = new();
    private readonly IOptionsMonitor<ChannelOptions> _options;
    private readonly ILoggerFactory _loggerFactory;
    private readonly ILogger _logger;

    public ChannelManager(IOptionsMonitor<ChannelOptions> options, ILoggerFactory loggerFactory)
    {
        _options = options;
        _loggerFactory = loggerFactory;
        _logger = loggerFactory.CreateLogger<ChannelManager>();
    }

    /// <summary>任意通道健康状态变化。</summary>
    public event EventHandler<ChannelDto>? ChannelHealthChanged;

    private ModbusTcpChannel? _modbusTcp;

    public IReadOnlyList<ChannelDto> GetAll()
    {
        // 没有设备在用、已经关掉的通道不列出来（用它的设备删了以后，列表里不该还挂着它）
        var list = _channels.Where(c => c.Value.IsOpen || HasUsers(c.Key)).Select(c => c.Value.Snapshot()).ToList();
        if (_modbusTcp != null) list.Add(_modbusTcp.Snapshot());
        return list.OrderBy(c => c.Kind).ThenBy(c => c.Key).ToList();
    }

    /// <summary>登记 Modbus TCP 通道：出现在通道列表里，健康变化一起推送，关闭时一起释放。</summary>
    public void Register(ModbusTcpChannel channel)
    {
        _modbusTcp = channel;
        channel.HealthChanged += (_, dto) =>
        {
            try { ChannelHealthChanged?.Invoke(this, dto); }
            catch (Exception ex) { _logger.LogError(ex, "通道状态变化的订阅方出错"); }
        };
    }

    public Task<IDeviceTransport> CreateTransportAsync(string deviceTypeName, string deviceInstanceId, SerialPortConfig serialConfig, CommunicationMode mode)
        => Borrow(null, deviceTypeName, deviceInstanceId, serialConfig, mode);

    /// <summary>owner：来借通道的那台设备（设备基类把自己带上）。</summary>
    public Task<IDeviceTransport> CreateTransportAsync(object owner, string deviceTypeName, string deviceInstanceId, SerialPortConfig serialConfig, CommunicationMode mode)
        => Borrow(owner, deviceTypeName, deviceInstanceId, serialConfig, mode);

    private Task<IDeviceTransport> Borrow(object? owner, string deviceTypeName, string deviceInstanceId, SerialPortConfig serialConfig, CommunicationMode mode)
    {
        IDeviceTransport transport = mode switch
        {
            CommunicationMode.Direct => ForSerial(owner, deviceTypeName, deviceInstanceId, serialConfig),
            CommunicationMode.ZLanGateway => ForGateway(owner, deviceTypeName, deviceInstanceId, serialConfig),
            CommunicationMode.PLC or CommunicationMode.ModbusTcp => throw new InvalidOperationException(
                $"通信方式 {mode} 不走字节通道，请通过 ConnectionManager 收发。设备：{deviceTypeName}/{deviceInstanceId}"),
            _ => throw new InvalidOperationException($"通信方式 {mode} 不由通道管理。设备：{deviceTypeName}/{deviceInstanceId}"),
        };
        return Task.FromResult(transport);
    }

    /// <summary>网关绑定改了以后调用。绑定每次都从配置现读，这里不用做什么。</summary>
    public void InvalidateCache() { }

    /// <summary>这台设备卸掉了（删了、重新部署换掉了）：从各条通道的「谁借过」里划掉。链路关不关由 CloseUnusedAsync 定。</summary>
    public void Forget(object device)
    {
        lock (_usersLock)
        {
            foreach (var users in _users.Values) users.Remove(device);
        }
    }

    /// <summary>
    /// 重新部署时同一台设备原样重建了一遍（设置没变）：旧的那个借过的通道记到新的名下，
    /// 这样它的串口不会因为「旧的卸掉了」白关一次再开。
    /// </summary>
    public void HandOver(object from, object to)
    {
        lock (_usersLock)
        {
            foreach (var users in _users.Values)
            {
                if (users.Remove(from)) users.Add(to);
            }
        }
    }

    /// <summary>
    /// 把没人用的通道关掉：借过它的设备里，没有一台在 stillNeeded（登记表里还要连着、或者还连着的设备）里。
    /// 还有别的设备要用的通道不动。通道留在表里，以后有设备再来借，照常重新打开。返回这次关掉的通道。
    /// </summary>
    /// <param name="known">登记表里现在所有的设备：给了的话，不在里面的借用记录顺手划掉（卸掉的设备临走前又来借过一次）。</param>
    public async Task<IReadOnlyList<string>> CloseUnusedAsync(IReadOnlySet<object> stillNeeded, IReadOnlySet<object>? known = null)
    {
        List<DeviceChannel>? unused = null;
        lock (_usersLock)
        {
            if (known != null)
            {
                foreach (var users in _users.Values) users.RemoveWhere(u => !known.Contains(u));
            }
            foreach (var (key, channel) in _channels)
            {
                if (_pinned.Contains(key)) continue;
                // 已经关着、状态也清了的不用再看（每隔几秒会来扫一遍，绝大多数时候什么都不用做）
                if (!channel.IsOpen && channel.Snapshot().Health == ChannelHealth.Idle) continue;
                if (_users.TryGetValue(key, out var users) && users.Any(stillNeeded.Contains)) continue;
                (unused ??= new List<DeviceChannel>()).Add(channel);
            }
        }
        if (unused == null) return Array.Empty<string>();

        var closed = new List<string>();
        foreach (var channel in unused)
        {
            try
            {
                await channel.CloseIdleAsync().ConfigureAwait(false);
                closed.Add(channel.Key);
            }
            catch (Exception ex)
            {
                _logger.LogWarning(ex, "关闭没人用的通道 {Channel} 出错", channel.Key);
            }
        }
        return closed;
    }

    private bool HasUsers(string key)
    {
        lock (_usersLock) return _pinned.Contains(key) || (_users.TryGetValue(key, out var users) && users.Count > 0);
    }

    private void NoteUser(string key, object? owner)
    {
        lock (_usersLock)
        {
            if (owner == null)
            {
                _pinned.Add(key);
                return;
            }
            if (!_users.TryGetValue(key, out var users)) _users[key] = users = new HashSet<object>(ReferenceEqualityComparer.Instance);
            users.Add(owner);
        }
    }

    private IDeviceTransport ForSerial(object? owner, string type, string id, SerialPortConfig config)
    {
        if (config == null || string.IsNullOrWhiteSpace(config.PortName))
            throw new InvalidOperationException($"设备 {type}/{id} 的通信方式是 Direct（串口），但没有配置串口名。");

        var portName = config.PortName.Trim();
        NoteUser("serial:" + portName, owner);
        var channel = _channels.GetOrAdd("serial:" + portName, _ =>
        {
            var initial = new SerialPortConfig
            {
                PortName = portName,
                BaudRate = config.BaudRate,
                Parity = config.Parity,
                DataBits = config.DataBits,
                StopBits = config.StopBits,
                ReadTimeoutMs = config.ReadTimeoutMs,
                WriteTimeoutMs = config.WriteTimeoutMs,
                Framing = config.Framing,
                ReplyTerminator = config.ReplyTerminator,
            };
            return Track(new SerialChannel(initial, _options.CurrentValue, _loggerFactory.CreateLogger<SerialChannel>()));
        });
        return new ChannelTransport(channel, config);
    }

    private IDeviceTransport ForGateway(object? owner, string type, string id, SerialPortConfig? config)
    {
        var binding = _options.CurrentValue.GatewayBindings.FirstOrDefault(b =>
            string.Equals(b.DeviceType, type, StringComparison.OrdinalIgnoreCase) &&
            string.Equals(b.DeviceInstanceId, id, StringComparison.OrdinalIgnoreCase));
        if (binding == null || string.IsNullOrWhiteSpace(binding.Ip) || binding.Port <= 0)
            throw new InvalidOperationException(
                $"设备 {type}/{id} 的通信方式是 ZLanGateway，但没有绑定到网关通道。请在 Runtime 配置的 Channels:GatewayBindings 里加上它。");

        NoteUser($"gateway:{binding.Ip}:{binding.Port}", owner);
        var channel = _channels.GetOrAdd($"gateway:{binding.Ip}:{binding.Port}", _ =>
            Track(new GatewayChannel(binding.Ip, binding.Port, _options.CurrentValue, _loggerFactory.CreateLogger<GatewayChannel>())));
        return new ChannelTransport(channel, config);
    }

    private DeviceChannel Track(DeviceChannel channel)
    {
        channel.HealthChanged += (_, dto) =>
        {
            try { ChannelHealthChanged?.Invoke(this, dto); }
            catch (Exception ex) { _logger.LogError(ex, "通道状态变化的订阅方出错"); }
        };
        return channel;
    }

    public async ValueTask DisposeAsync()
    {
        foreach (var channel in _channels.Values)
        {
            try { await channel.DisposeAsync().ConfigureAwait(false); }
            catch (Exception ex) { _logger.LogWarning(ex, "关闭通道 {Channel} 出错", channel.Key); }
        }
        _channels.Clear();
        lock (_usersLock)
        {
            _users.Clear();
            _pinned.Clear();
        }
        if (_modbusTcp != null)
        {
            try { await _modbusTcp.DisposeAsync().ConfigureAwait(false); }
            catch (Exception ex) { _logger.LogWarning(ex, "关闭 Modbus TCP 通道出错"); }
            _modbusTcp = null;
        }
    }
}

/// <summary>驱动拿到的 transport：借用通道，带着这台设备自己的串口 / 分帧配置。Dispose 不关通道。</summary>
internal sealed class ChannelTransport : IDeviceTransport
{
    private readonly DeviceChannel _channel;
    private readonly SerialPortConfig? _config;

    public ChannelTransport(DeviceChannel channel, SerialPortConfig? config)
    {
        _channel = channel;
        _config = config;
    }

    public Task<int> SendAndReceiveAsync(byte[] sendBuffer, byte[] recvBuffer, int recvTimeoutMs, CancellationToken ct)
        => _channel.SendAndReceiveAsync(sendBuffer, recvBuffer, recvTimeoutMs, _config, ct);

    public Task<bool> SendAsync(byte[] buffer, int offset, int count, CancellationToken ct)
        => _channel.SendAsync(buffer, offset, count, _config, ct);

    public void Dispose() { }
}
