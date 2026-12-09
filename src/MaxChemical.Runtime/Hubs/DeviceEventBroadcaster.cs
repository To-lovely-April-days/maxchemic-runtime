using MaxChemical.Contracts;
using MaxChemical.Runtime.Core.Channels;
using MaxChemical.Runtime.Core.Devices;
using Microsoft.AspNetCore.SignalR;

namespace MaxChemical.Runtime.Hubs;

/// <summary>
/// 把设备宿主的事件推给 SignalR 客户端（架构 4.8.2）：
///   DeviceStatusChanged —— 一台设备的运行状态变了（连接、掉线、Faulted）
///   DevicesChanged      —— 设备集合变了（重新部署），客户端重新拉 GET /api/v1/devices
///   ChannelHealthChanged —— 通道健康状态变了
/// 现在推给所有连接；按设备订阅等 Tag Store（下一步）一起做。
/// </summary>
public sealed class DeviceEventBroadcaster : IHostedService
{
    private readonly IDeviceRegistry _registry;
    private readonly ChannelManager _channels;
    private readonly IHubContext<RuntimeHub> _hub;
    private readonly ILogger<DeviceEventBroadcaster> _logger;

    public DeviceEventBroadcaster(IDeviceRegistry registry, ChannelManager channels, IHubContext<RuntimeHub> hub, ILogger<DeviceEventBroadcaster> logger)
    {
        _registry = registry;
        _channels = channels;
        _hub = hub;
        _logger = logger;
    }

    public Task StartAsync(CancellationToken cancellationToken)
    {
        _registry.StatusChanged += OnStatusChanged;
        _registry.Changed += OnDevicesChanged;
        _channels.ChannelHealthChanged += OnChannelHealthChanged;
        return Task.CompletedTask;
    }

    public Task StopAsync(CancellationToken cancellationToken)
    {
        _registry.StatusChanged -= OnStatusChanged;
        _registry.Changed -= OnDevicesChanged;
        _channels.ChannelHealthChanged -= OnChannelHealthChanged;
        return Task.CompletedTask;
    }

    private void OnStatusChanged(object? sender, DeviceStatusChangedDto e) => Send("DeviceStatusChanged", e);

    private void OnDevicesChanged(object? sender, EventArgs e) => Send("DevicesChanged", null);

    private void OnChannelHealthChanged(object? sender, ChannelDto e) => Send("ChannelHealthChanged", e);

    private void Send(string method, object? payload)
    {
        // 事件在设备 / 监督器线程上触发：不能在这里等网络
        _ = Task.Run(async () =>
        {
            try
            {
                if (payload == null) await _hub.Clients.All.SendAsync(method);
                else await _hub.Clients.All.SendAsync(method, payload);
            }
            catch (Exception ex)
            {
                _logger.LogWarning(ex, "推送 {Method} 失败", method);
            }
        });
    }
}
