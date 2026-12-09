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
/// </summary>
public sealed class ChannelManager : IDeviceTransportFactory, IAsyncDisposable
{
    private readonly ConcurrentDictionary<string, DeviceChannel> _channels = new(StringComparer.OrdinalIgnoreCase);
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
        var list = _channels.Values.Select(c => c.Snapshot()).ToList();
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
    {
        IDeviceTransport transport = mode switch
        {
            CommunicationMode.Direct => ForSerial(deviceTypeName, deviceInstanceId, serialConfig),
            CommunicationMode.ZLanGateway => ForGateway(deviceTypeName, deviceInstanceId, serialConfig),
            CommunicationMode.PLC or CommunicationMode.ModbusTcp => throw new InvalidOperationException(
                $"通信方式 {mode} 不走字节通道，请通过 ConnectionManager 收发。设备：{deviceTypeName}/{deviceInstanceId}"),
            _ => throw new InvalidOperationException($"通信方式 {mode} 不由通道管理。设备：{deviceTypeName}/{deviceInstanceId}"),
        };
        return Task.FromResult(transport);
    }

    /// <summary>网关绑定改了以后调用。绑定每次都从配置现读，这里不用做什么。</summary>
    public void InvalidateCache() { }

    private IDeviceTransport ForSerial(string type, string id, SerialPortConfig config)
    {
        if (config == null || string.IsNullOrWhiteSpace(config.PortName))
            throw new InvalidOperationException($"设备 {type}/{id} 的通信方式是 Direct（串口），但没有配置串口名。");

        var portName = config.PortName.Trim();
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

    private IDeviceTransport ForGateway(string type, string id, SerialPortConfig? config)
    {
        var binding = _options.CurrentValue.GatewayBindings.FirstOrDefault(b =>
            string.Equals(b.DeviceType, type, StringComparison.OrdinalIgnoreCase) &&
            string.Equals(b.DeviceInstanceId, id, StringComparison.OrdinalIgnoreCase));
        if (binding == null || string.IsNullOrWhiteSpace(binding.Ip) || binding.Port <= 0)
            throw new InvalidOperationException(
                $"设备 {type}/{id} 的通信方式是 ZLanGateway，但没有绑定到网关通道。请在 Runtime 配置的 Channels:GatewayBindings 里加上它。");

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
