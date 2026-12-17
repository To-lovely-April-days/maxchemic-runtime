using System.Text;
using System.Text.Json;
using Microsoft.Extensions.Logging;
using Microsoft.Extensions.Options;

namespace MaxChemical.Runtime.Core.Devices;

/// <summary>
/// 每台设备单独选的「模拟 / 真机」（设备面板里的开关）。按设备 ID 记，部署、重启以后还在。
/// 没选过的设备不在这里：跟设备设置里的 Simulation，再没有就跟 Devices:Simulation。
/// </summary>
public sealed class DeviceModeStore
{
    private readonly string? _path;
    private readonly ILogger? _logger;
    private readonly object _gate = new();
    private Dictionary<string, bool>? _modes;

    /// <summary>只记在内存里（测试用）。</summary>
    public DeviceModeStore() { }

    public DeviceModeStore(IOptionsMonitor<DeviceHostOptions> options, ILogger<DeviceModeStore> logger)
    {
        var file = options.CurrentValue.ModesFile;
        _path = string.IsNullOrWhiteSpace(file) ? null : DeviceHostService.ResolveProjectFile(file);
        _logger = logger;
    }

    private Dictionary<string, bool> Load()
    {
        if (_modes != null) return _modes;
        _modes = new Dictionary<string, bool>(StringComparer.Ordinal);
        if (_path == null || !File.Exists(_path)) return _modes;
        try
        {
            _modes = JsonSerializer.Deserialize<Dictionary<string, bool>>(File.ReadAllText(_path, Encoding.UTF8)) ?? _modes;
        }
        catch (Exception ex) when (ex is IOException or UnauthorizedAccessException or JsonException)
        {
            _logger?.LogError(ex, "每台设备的模拟 / 真机选择读不了（{Path}），都按默认的来", _path);
        }
        return _modes;
    }

    /// <summary>这台设备选过的模式；没选过是 null。</summary>
    public bool? Get(string deviceId)
    {
        lock (_gate) return Load().TryGetValue(deviceId, out var v) ? v : null;
    }

    public void Set(string deviceId, bool simulation)
    {
        lock (_gate)
        {
            var m = Load();
            if (m.TryGetValue(deviceId, out var old) && old == simulation) return;
            m[deviceId] = simulation;
            if (_path == null) return;
            try
            {
                Directory.CreateDirectory(Path.GetDirectoryName(_path)!);
                var tmp = _path + ".tmp";
                File.WriteAllText(tmp, JsonSerializer.Serialize(m, new JsonSerializerOptions { WriteIndented = true }), new UTF8Encoding(false));
                File.Move(tmp, _path, overwrite: true);
            }
            catch (Exception ex) when (ex is IOException or UnauthorizedAccessException)
            {
                _logger?.LogError(ex, "每台设备的模拟 / 真机选择存不进去（{Path}）：这次生效，Runtime 重启以后会回到默认", _path);
            }
        }
    }
}
