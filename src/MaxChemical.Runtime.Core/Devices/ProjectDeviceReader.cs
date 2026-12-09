using System.Text.Json;
using MaxChemical.Contracts;

namespace MaxChemical.Runtime.Core.Devices;

/// <summary>
/// 从工艺存档（.mcp，旧程序 ProjectDocument 的 System.Text.Json 序列化，属性名 PascalCase）里读出画布上的设备。
/// 只读 CanvasDesign.Devices[].{DeviceId, DeviceName, DeviceType, Parameters}，布局信息不管。
/// 流程部分由 Flows.ProjectArchive 读。
/// </summary>
public static class ProjectDeviceReader
{
    public static IReadOnlyList<DeviceInstanceConfig> Read(string path)
    {
        using var stream = File.OpenRead(path);
        using var doc = JsonDocument.Parse(stream, new JsonDocumentOptions { AllowTrailingCommas = true, CommentHandling = JsonCommentHandling.Skip });
        return Read(doc.RootElement);
    }

    public static IReadOnlyList<DeviceInstanceConfig> Read(JsonElement root)
    {
        var result = new List<DeviceInstanceConfig>();
        if (!root.TryGetProperty("CanvasDesign", out var canvas) ||
            !canvas.TryGetProperty("Devices", out var devices) ||
            devices.ValueKind != JsonValueKind.Array)
        {
            return result;
        }

        canvas.TryGetProperty("DeviceDisplayNames", out var displayNames);

        foreach (var d in devices.EnumerateArray())
        {
            var id = GetString(d, "DeviceId");
            var type = GetString(d, "DeviceType");
            if (string.IsNullOrWhiteSpace(id) || string.IsNullOrWhiteSpace(type)) continue;

            string? name = null;
            if (displayNames.ValueKind == JsonValueKind.Object && displayNames.TryGetProperty(id, out var dn) && dn.ValueKind == JsonValueKind.String)
                name = dn.GetString();
            name ??= GetString(d, "DeviceName");

            var parameters = new Dictionary<string, string?>();
            if (d.TryGetProperty("Parameters", out var ps) && ps.ValueKind == JsonValueKind.Object)
            {
                foreach (var p in ps.EnumerateObject())
                    parameters[p.Name] = DeviceInstanceFactory.ToRaw(p.Value);
            }

            result.Add(new DeviceInstanceConfig(id, type, name, Simulation: null, AutoConnect: true, parameters));
        }
        return result;
    }

    private static string? GetString(JsonElement e, string name)
        => e.TryGetProperty(name, out var v) && v.ValueKind == JsonValueKind.String ? v.GetString() : null;
}
