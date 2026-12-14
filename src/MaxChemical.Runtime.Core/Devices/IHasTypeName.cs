using DevicePlugins.Devices;

namespace MaxChemical.Runtime.Core.Devices;

/// <summary>
/// 类型名不是类名的设备（一个类按说明文件生成好几种设备，比如 MQTT 设备）。
/// 存档、接口里的「类型名」都用 DeviceTypeNames.Of 取，不要直接 GetType().Name。
/// </summary>
public interface IHasTypeName
{
    string TypeName { get; }
}

public static class DeviceTypeNames
{
    public static string Of(IDevice device) => device is IHasTypeName named ? named.TypeName : device.GetType().Name;
}
