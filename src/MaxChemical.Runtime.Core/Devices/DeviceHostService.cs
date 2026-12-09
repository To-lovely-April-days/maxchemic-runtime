using MaxChemical.Contracts;
using MaxChemical.Core;
using MaxChemical.Runtime.Core.Channels;
using Microsoft.Extensions.Hosting;
using Microsoft.Extensions.Logging;
using Microsoft.Extensions.Options;

namespace MaxChemical.Runtime.Core.Devices;

/// <summary>
/// 设备宿主（架构 4.2）的启动和关闭顺序。
///
/// 启动：连接配置写进驱动用的全局配置 → 通道接管驱动的字节通道 → 扫驱动插件 → 按配置 / 存档部署设备 → 启动监督器（由它去连接设备）。
/// 关闭：停监督器 → （按配置）所有设备进入安全态 → 断开并释放设备 → 关通道。
/// </summary>
public sealed class DeviceHostService : BackgroundService
{
    private readonly DevicePluginCatalog _catalog;
    private readonly DeviceRegistry _registry;
    private readonly DeviceSupervisor _supervisor;
    private readonly SafeStateService _safeState;
    private readonly ChannelManager _channels;
    private readonly IOptionsMonitor<DeviceHostOptions> _options;
    private readonly IOptions<ChannelOptions> _channelOptions;
    private readonly ILogger<DeviceHostService> _logger;

    public DeviceHostService(
        DevicePluginCatalog catalog,
        DeviceRegistry registry,
        DeviceSupervisor supervisor,
        SafeStateService safeState,
        ChannelManager channels,
        IOptionsMonitor<DeviceHostOptions> options,
        IOptions<ChannelOptions> channelOptions,
        ILogger<DeviceHostService> logger)
    {
        _catalog = catalog;
        _registry = registry;
        _supervisor = supervisor;
        _safeState = safeState;
        _channels = channels;
        _options = options;
        _channelOptions = channelOptions;
        _logger = logger;
    }

    public override async Task StartAsync(CancellationToken cancellationToken)
    {
        ApplyConnectionConfig(_channelOptions.Value);
        DeviceServices.TransportFactory = _channels;

        _catalog.Load();

        var configs = CollectDeployment();
        var errors = await _registry.LoadAsync(configs, cancellationToken).ConfigureAwait(false);
        foreach (var e in errors) _logger.LogError("部署设备：{Error}", e);
        _logger.LogInformation("设备宿主已启动：{Ok}/{Total} 台设备部署成功", configs.Count - errors.Count, configs.Count);

        await base.StartAsync(cancellationToken).ConfigureAwait(false);
    }

    protected override Task ExecuteAsync(CancellationToken stoppingToken) => _supervisor.RunAsync(stoppingToken);

    public override async Task StopAsync(CancellationToken cancellationToken)
    {
        // 先停监督器，免得关闭过程中它又去重连
        await base.StopAsync(cancellationToken).ConfigureAwait(false);

        if (_options.CurrentValue.SafeStateOnShutdown)
        {
            try
            {
                await _safeState.EnterSafeStateAsync(SafeStateRequestReason.RuntimeShutdown, null, cancellationToken).ConfigureAwait(false);
            }
            catch (Exception ex)
            {
                _logger.LogError(ex, "关闭时进入安全态出错");
            }
        }

        try
        {
            await _registry.ShutdownAsync(cancellationToken).ConfigureAwait(false);
        }
        catch (Exception ex)
        {
            _logger.LogError(ex, "关闭时卸载设备出错");
        }

        await _channels.DisposeAsync().ConfigureAwait(false);
        if (ReferenceEquals(DeviceServices.TransportFactory, _channels)) DeviceServices.TransportFactory = null!;
        _logger.LogInformation("设备宿主已关闭");
    }

    /// <summary>存档里的设备 + 配置里的设备（ID 相同时配置优先）。</summary>
    private List<DeviceInstanceConfig> CollectDeployment()
    {
        var options = _options.CurrentValue;
        var byId = new Dictionary<string, DeviceInstanceConfig>(StringComparer.Ordinal);
        var order = new List<string>();

        if (!string.IsNullOrWhiteSpace(options.ProjectFile))
        {
            var path = Path.IsPathRooted(options.ProjectFile) ? options.ProjectFile : Path.Combine(AppContext.BaseDirectory, options.ProjectFile);
            try
            {
                foreach (var c in ProjectDeviceReader.Read(path))
                {
                    if (byId.TryAdd(c.Id, c)) order.Add(c.Id);
                }
                _logger.LogInformation("从工艺存档 {Path} 读到 {Count} 台设备", path, order.Count);
            }
            catch (Exception ex)
            {
                _logger.LogError(ex, "读工艺存档 {Path} 失败，只部署配置里的设备", path);
            }
        }

        foreach (var instance in options.Instances)
        {
            var c = instance.ToConfig();
            if (string.IsNullOrWhiteSpace(c.Id)) continue;
            if (!byId.ContainsKey(c.Id)) order.Add(c.Id);
            byId[c.Id] = c;
        }

        return order.Select(id => byId[id]).ToList();
    }

    /// <summary>把配置写进驱动读取的全局 DeviceConnectionConfig，替换旧程序里的硬编码默认值（架构 2.3）。</summary>
    private void ApplyConnectionConfig(ChannelOptions o)
    {
        if (!string.IsNullOrWhiteSpace(o.DefaultCommunicationMode))
        {
            if (Enum.TryParse<CommunicationMode>(o.DefaultCommunicationMode, ignoreCase: true, out var mode))
                DeviceConnectionConfig.CommunicationMode = mode;
            else
                _logger.LogWarning("Channels:DefaultCommunicationMode 的值「{Mode}」不认识，保持 {Current}", o.DefaultCommunicationMode, DeviceConnectionConfig.CommunicationMode);
        }

        if (o.ModbusTcp is { } m && !string.IsNullOrWhiteSpace(m.IpAddress))
        {
            var s = DeviceConnectionConfig.ModbusTcpSettings;
            s.IpAddress = m.IpAddress;
            s.Port = m.Port;
            s.ConnectTimeout = m.ConnectTimeout;
            s.ReadWriteTimeout = m.ReadWriteTimeout;
        }

        if (o.Plc is { } p && !string.IsNullOrWhiteSpace(p.IpAddress))
        {
            var s = DeviceConnectionConfig.PLCSettings;
            s.IpAddress = p.IpAddress;
            s.Rack = p.Rack;
            s.Slot = p.Slot;
            s.ConnectionType = p.ConnectionType;
        }

        if (o.RemoteServer is { } r && !string.IsNullOrWhiteSpace(r.ServerUrl))
        {
            var s = DeviceConnectionConfig.RemoteServerSettings;
            s.ServerUrl = r.ServerUrl;
            s.AccessToken = r.AccessToken;
            s.RequestTimeoutMs = r.RequestTimeoutMs;
        }
    }
}
