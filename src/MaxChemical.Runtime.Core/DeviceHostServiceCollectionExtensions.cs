using MaxChemical.Runtime.Core.Channels;
using MaxChemical.Runtime.Core.Devices;
using Microsoft.Extensions.Configuration;
using Microsoft.Extensions.DependencyInjection;

namespace MaxChemical.Runtime.Core;

public static class DeviceHostServiceCollectionExtensions
{
    /// <summary>注册设备宿主：驱动插件目录、设备注册表、通道、监督器、安全态。</summary>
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
        return services;
    }
}
