using System.Globalization;
using System.Text.Json;
using DevicePlugins.Devices;
using MaxChemical.Contracts;
using Microsoft.Extensions.Logging;

namespace MaxChemical.Runtime.Core.Devices;

/// <summary>
/// 按部署配置创建设备实例。逻辑沿用旧程序 CanvasDataService.RestoreDeviceFromData：
/// 按类型名 Activator.CreateInstance，再把存档里的参数套上去。
/// 和旧程序不同：找不到类型就报错，不再退回共用插件的模板实例（那样多台设备会共享一个实例）。
/// </summary>
public sealed class DeviceInstanceFactory
{
    private readonly DevicePluginCatalog _catalog;
    private readonly ILogger<DeviceInstanceFactory> _logger;

    public DeviceInstanceFactory(DevicePluginCatalog catalog, ILogger<DeviceInstanceFactory> logger)
    {
        _catalog = catalog;
        _logger = logger;
    }

    public IDevice Create(DeviceInstanceConfig config, bool simulation)
    {
        if (!_catalog.TryGetType(config.TypeName, out var entry))
        {
            // 存档里有时存的是驱动的显示名而不是类型名（旧程序两样都认）
            entry = _catalog.Types.FirstOrDefault(t => t.Template.Name == config.TypeName)
                ?? throw new InvalidOperationException($"没有安装驱动「{config.TypeName}」（设备 {config.Id}）。请确认插件目录 {_catalog.PluginPath} 里有它。");
        }

        var device = entry.CreateInstance();
        device.DeviceId = config.Id;

        if (config.Parameters != null)
        {
            foreach (var (name, value) in config.Parameters)
            {
                if (!TryApply(device, name, value))
                {
                    _logger.LogWarning("设备 {Device}：参数「{Param}」的值「{Value}」没有用上（驱动没有这个参数或类型不对）", config.Id, name, value);
                }
            }
        }

        device.IsSimulationMode = simulation;
        if (device is Device baseDevice)
        {
            // 由 Runtime 部署的设备才允许自动采集（插件模板实例不采）
            baseDevice.AutoCollectAllowed = true;
        }
        // 不调用 device.Initialize()：旧程序从来没调用过（DeviceManager 里是注释掉的），
        // 有两个驱动的 OnInitialize 里的代码实际上没跑过，先保持一致。
        return device;
    }

    private static bool TryApply(IDevice device, string name, string? raw)
    {
        var parameter = device.Parameters?.Variables?.FirstOrDefault(v => v.Name == name);
        if (parameter == null || raw == null) return false;

        switch (parameter)
        {
            case StringParameter p:
                p.Value = raw;
                return true;
            case NumberParameter p when double.TryParse(raw, NumberStyles.Float, CultureInfo.InvariantCulture, out var d)
                                     || double.TryParse(raw, NumberStyles.Float, CultureInfo.CurrentCulture, out d):
                p.Value = d;
                return true;
            case BooleanParameter p when bool.TryParse(raw, out var b):
                p.Value = b;
                return true;
            case EnumParameter p when p.EnumType != null && Enum.TryParse(p.EnumType, raw, ignoreCase: true, out var e):
                p.Value = e;
                return true;
            case NumberParameter or BooleanParameter or EnumParameter:
                return false;
            default:
                parameter.Value = raw;
                return true;
        }
    }

    /// <summary>把 .mcp 里 Dictionary&lt;string, object&gt; 反序列化出来的 JsonElement 转成字符串。</summary>
    internal static string? ToRaw(JsonElement value) => value.ValueKind switch
    {
        JsonValueKind.String => value.GetString(),
        JsonValueKind.Number => value.GetRawText(),
        JsonValueKind.True => "true",
        JsonValueKind.False => "false",
        JsonValueKind.Null or JsonValueKind.Undefined => null,
        _ => value.GetRawText(),
    };
}
