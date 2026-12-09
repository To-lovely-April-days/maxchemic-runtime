using MaxChemical.Runtime.Core.Channels;
using MaxChemical.Runtime.Core.Devices;
using MaxChemical.Runtime.Core.Tags;
using Microsoft.Extensions.Configuration;
using Microsoft.Extensions.DependencyInjection;

namespace MaxChemical.Runtime.Core;

public static class DeviceHostServiceCollectionExtensions
{
    /// <summary>注册设备宿主（驱动插件目录、设备注册表、通道、监督器、安全态）和实时数据中心（Tag Store）。</summary>
    public static IServiceCollection AddDeviceHost(this IServiceCollection services, IConfiguration configuration)
    {
        services.Configure<DeviceHostOptions>(configuration.GetSection(DeviceHostOptions.Section));
        services.Configure<ChannelOptions>(configuration.GetSection(ChannelOptions.Section));

        services.AddSingleton<ChannelManager>();
        services.AddSingleton<DevicePluginCatalog>();
        services.AddSingleton<DeviceInstanceFactory>();
        services.AddSingleton<DeviceRegistry>();
        services.AddSingleton<IDeviceRegistry>(sp => sp.GetRequiredService<DeviceRegistry>());
        services.AddSingleton<DeviceSupervisor>();
        services.AddSingleton<SafeStateService>();
        services.AddHostedService<DeviceHostService>();

        // 实时数据中心。桥接服务要排在 DeviceHostService 后面：它启动时设备已经部署好了
        services.Configure<TagOptions>(configuration.GetSection(TagOptions.Section));
        services.AddSingleton<TagStore>();
        services.AddHostedService<DeviceTagBridge>();
        return services;
    }
}
