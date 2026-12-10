using System.Text.Json;
using MaxChemical.Contracts;
using MaxChemical.Runtime.Core.Flows;
using Microsoft.Extensions.Logging;

namespace MaxChemical.Runtime.Core.Devices;

/// <summary>
/// 每台设备在几个实验之间怎么用（独占 / 轮流用 / 同时用，ISA-88），存在 State/device-usage.json，按设备 ID。
/// 没设过的就是独占（和以前一样）。改了以后正在跑的实验照旧（开始时按当时的用法分），下一个实验开始时按新的。
/// </summary>
public sealed class DeviceUsageStore
{
    private static readonly JsonSerializerOptions Json = new() { WriteIndented = true, PropertyNamingPolicy = JsonNamingPolicy.CamelCase };
    private readonly object _lock = new();
    private readonly string _file;
    private readonly TimeProvider _time;
    private readonly ILogger<DeviceUsageStore> _logger;
    private Dictionary<string, DeviceUsageDto>? _all;

    public DeviceUsageStore(TimeProvider time, ILogger<DeviceUsageStore> logger, string? file = null)
    {
        _time = time;
        _logger = logger;
        _file = file ?? Path.Combine(AppContext.BaseDirectory, "State", "device-usage.json");
    }

    public event EventHandler<DeviceUsageDto>? Changed;

    /// <summary>这台设备的用法（没设过是独占）。</summary>
    public DeviceUsageDto Get(string deviceId)
    {
        lock (_lock) return Load().TryGetValue(deviceId, out var u) ? u : new DeviceUsageDto(deviceId);
    }

    public IReadOnlyList<DeviceUsageDto> All()
    {
        lock (_lock) return Load().Values.OrderBy(u => u.DeviceId, StringComparer.Ordinal).ToList();
    }

    /// <summary>改用法。commands：这台设备有哪些指令（「交给下一个之前先做」要是其中一个）；null 不查。</summary>
    public DeviceUsageDto Set(DeviceUsageDto u, string? by, IReadOnlyCollection<string>? commands)
    {
        var mode = (u.Mode ?? "").Trim().ToLowerInvariant();
        if (mode is not ("exclusive" or "turns" or "shared")) throw FlowRuntimeException.BadRequest("用法只能是独占、轮流用或同时用");
        var priority = (u.Priority ?? "").Trim().ToLowerInvariant();
        if (priority is not ("fifo" or "urgent")) throw FlowRuntimeException.BadRequest("谁先给只能是先要先给或急的先给");
        if (u.Capacity is < 1 or > 20) throw FlowRuntimeException.BadRequest("同时用最多几个实验：1–20");
        if (!double.IsFinite(u.MaxHoldMinutes) || u.MaxHoldMinutes < 1 || u.MaxHoldMinutes > 240) throw FlowRuntimeException.BadRequest("一次最多占多久：1–240 min");
        var hand = string.IsNullOrWhiteSpace(u.HandOverCommand) ? null : u.HandOverCommand.Trim();
        if (hand != null && commands != null && !commands.Contains(hand)) throw FlowRuntimeException.BadRequest($"这台设备没有「{hand}」这条指令");
        var saved = u with { Mode = mode, Priority = priority, HandOverCommand = mode == "turns" ? hand : null, UpdatedBy = by, UpdatedAt = _time.GetLocalNow() };
        lock (_lock)
        {
            // 先存文件，存好了再换内存里的（存不下时两边还是一样的）
            var all = new Dictionary<string, DeviceUsageDto>(Load(), StringComparer.Ordinal);
            if (mode == "exclusive" && hand == null) all.Remove(u.DeviceId);   // 默认的不用存
            else all[u.DeviceId] = saved;
            Save(all);
            _all = all;
        }
        try { Changed?.Invoke(this, saved); }
        catch (Exception ex) { _logger.LogError(ex, "设备用法改了以后的订阅方出错"); }
        return saved;
    }

    // 在锁里调
    private Dictionary<string, DeviceUsageDto> Load()
    {
        if (_all != null) return _all;
        try
        {
            _all = File.Exists(_file)
                ? (JsonSerializer.Deserialize<List<DeviceUsageDto>>(File.ReadAllText(_file), Json) ?? new()).Where(x => !string.IsNullOrWhiteSpace(x.DeviceId))
                    .GroupBy(x => x.DeviceId).ToDictionary(g => g.Key, g => g.Last(), StringComparer.Ordinal)
                : new Dictionary<string, DeviceUsageDto>(StringComparer.Ordinal);
        }
        catch (Exception ex) when (ex is JsonException or IOException or UnauthorizedAccessException)
        {
            // 读不了：都按独占（最保守），文件留着查
            _logger.LogError(ex, "设备用法文件 {File} 读不了，全部按独占", _file);
            _all = new Dictionary<string, DeviceUsageDto>(StringComparer.Ordinal);
        }
        return _all;
    }

    private void Save(Dictionary<string, DeviceUsageDto> all)
    {
        try
        {
            Directory.CreateDirectory(Path.GetDirectoryName(_file)!);
            var tmp = _file + ".tmp";
            File.WriteAllText(tmp, JsonSerializer.Serialize(all.Values.OrderBy(x => x.DeviceId, StringComparer.Ordinal).ToList(), Json));
            File.Move(tmp, _file, overwrite: true);
        }
        catch (Exception ex) when (ex is IOException or UnauthorizedAccessException)
        {
            throw FlowRuntimeException.Conflict("设备用法存不下：" + ex.Message);
        }
    }
}
