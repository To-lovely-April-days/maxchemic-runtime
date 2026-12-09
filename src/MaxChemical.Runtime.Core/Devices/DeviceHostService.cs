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
    private readonly ILoggerFactory _loggerFactory;

    public DeviceHostService(
        DevicePluginCatalog catalog,
        DeviceRegistry registry,
        DeviceSupervisor supervisor,
        SafeStateService safeState,
        ChannelManager channels,
        IOptionsMonitor<DeviceHostOptions> options,
        IOptions<ChannelOptions> channelOptions,
        ILoggerFactory loggerFactory,
        ILogger<DeviceHostService> logger)
    {
        _loggerFactory = loggerFactory;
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
        // 统一连接管理器要在创建任何驱动实例之前装好：驱动在构造函数里取一次就存下来了
        InstallConnectionManager(_channelOptions.Value);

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
        if (_plc != null)
        {
            try { _plc.Dispose(); } catch (Exception ex) { _logger.LogWarning(ex, "关闭 PLC 连接出错"); }
            _plc = null;
        }
        DevicePlugins.Devices.DeviceConnectionManagerFactory.SetInstance(null);
        _logger.LogInformation("设备宿主已关闭");
    }

    private DevicePlugins.Devices.PLCConnectionManager? _plc;

    /// <summary>
    /// Modbus TCP / PLC 统一连接模式的管理器。配了 Channels:ModbusTcp:IpAddress 用 Runtime 的 ModbusTcpChannel
    /// （地址映射读 MapFile）；否则配了 Channels:Plc:IpAddress 用 PLCConnectionManager（映射读 Channels:Plc:Mappings）。
    /// 两个都没配：没有统一连接管理器，走 Modbus TCP / PLC 的驱动读写会失败并报错。
    /// </summary>
    private void InstallConnectionManager(ChannelOptions o)
    {
        if (o.ModbusTcp is { } m && !string.IsNullOrWhiteSpace(m.IpAddress))
        {
            if (o.Plc is { } p0 && !string.IsNullOrWhiteSpace(p0.IpAddress))
                _logger.LogWarning("Channels 里同时配了 ModbusTcp 和 Plc，只用 ModbusTcp（统一连接管理器只能有一个）");

            var path = Path.IsPathRooted(m.MapFile) ? m.MapFile : Path.Combine(AppContext.BaseDirectory, m.MapFile);
            IReadOnlyDictionary<string, DevicePlugins.Devices.ModbusDeviceMapping> map;
            try
            {
                map = ModbusTcpChannel.LoadMap(path);
                _logger.LogInformation("Modbus TCP 地址映射：{Count} 台设备，来自 {Path}", map.Count, path);
            }
            catch (Exception ex)
            {
                _logger.LogError(ex, "读 Modbus TCP 地址映射 {Path} 失败，Modbus TCP 驱动的读写都会报「没有配置Modbus地址映射」", path);
                map = new Dictionary<string, DevicePlugins.Devices.ModbusDeviceMapping>();
            }

            if (DeviceConnectionConfig.CommunicationMode != CommunicationMode.ModbusTcp)
                _logger.LogWarning("配了 Channels:ModbusTcp，但 DefaultCommunicationMode 不是 ModbusTcp：" +
                                   "只有设备参数「通信方式」设成 ModbusTcp 的设备会用它，其余 Modbus TCP 驱动按全局设置走，不会经过这个通道");

            var channel = new ModbusTcpChannel(m, map, o, _loggerFactory.CreateLogger<ModbusTcpChannel>());
            _channels.Register(channel);
            DevicePlugins.Devices.DeviceConnectionManagerFactory.SetInstance(channel);
            return;
        }

        if (o.Plc is { } p && !string.IsNullOrWhiteSpace(p.IpAddress))
        {
            _plc = new DevicePlugins.Devices.PLCConnectionManager(p.Mappings);
            DevicePlugins.Devices.DeviceConnectionManagerFactory.SetInstance(_plc);
            return;
        }

        DevicePlugins.Devices.DeviceConnectionManagerFactory.SetInstance(null);
    }

    /// <summary>存档里的设备 + 配置里的设备（ID 相同时配置优先）。</summary>
    private List<DeviceInstanceConfig> CollectDeployment()
    {
        var options = _options.CurrentValue;
        IReadOnlyList<DeviceInstanceConfig> fromProject = Array.Empty<DeviceInstanceConfig>();

        if (options.StartupProjectPath() is { } path)
        {
            try
            {
                fromProject = ProjectDeviceReader.Read(path);
                _logger.LogInformation("从工艺存档 {Path} 读到 {Count} 台设备", path, fromProject.Count);
            }
            catch (Exception ex)
            {
                _logger.LogError(ex, "读工艺存档 {Path} 失败，只部署配置里的设备", path);
            }
        }

        return MergeWithConfigured(fromProject, options);
    }

    public static string ResolveProjectFile(string file)
        => Path.IsPathRooted(file) ? file : Path.Combine(AppContext.BaseDirectory, file);

    /// <summary>存档里的设备 + 配置 Devices:Instances 里的设备（ID 相同时配置优先，存档里的顺序在前）。部署接口也用这个。</summary>
    public static List<DeviceInstanceConfig> MergeWithConfigured(IEnumerable<DeviceInstanceConfig> fromProject, DeviceHostOptions options)
    {
        var byId = new Dictionary<string, DeviceInstanceConfig>(StringComparer.Ordinal);
        var order = new List<string>();
        foreach (var c in fromProject)
        {
            if (byId.TryAdd(c.Id, c)) order.Add(c.Id);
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
