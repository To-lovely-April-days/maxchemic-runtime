using System.Text.Json;
using MaxChemical.Contracts;
using MaxChemical.Runtime.Core.Flows;
using Microsoft.Extensions.Configuration;
using Microsoft.Extensions.Options;

namespace MaxChemical.Runtime.Core.Settings;

/// <summary>设置页的配置，appsettings.json 的 "Settings" 段。</summary>
public sealed class SettingsOptions
{
    public const string Section = "Settings";

    /// <summary>在设置页里改的设置存在这里（所有终端共用）。</summary>
    public string File { get; set; } = "State/settings.json";

    /// <summary>「现在备份一次」放到哪。</summary>
    public string BackupFolder { get; set; } = "Backups";

    /// <summary>备份最多留几份（多了删最早的）。</summary>
    public int KeepBackups { get; set; } = 30;

    /// <summary>Runtime 的数据目录（State、Logs 在它下面）。不填就是 Runtime 所在的目录。</summary>
    public string? DataFolder { get; set; }
}

/// <summary>
/// 设置页里能改的几项（画板 Helm-SetGeneral）：工作站的名字、没人动多久自动锁屏、时间按 24 / 12 小时显示。
/// 一个 JSON 文件；没改过的用 appsettings 里的（工作站名字是 Runtime:Station）。
/// </summary>
public sealed class SystemSettingsStore
{
    public static readonly int[] LockChoices = { 0, 5, 10, 30 };

    private readonly string _path;
    private readonly string _defaultStation;
    private readonly TimeProvider _time;
    private readonly object _gate = new();
    private SystemSettingsDto? _current;

    public SystemSettingsStore(IOptions<SettingsOptions> options, IConfiguration cfg, TimeProvider time)
        : this(options, cfg["Runtime:Station"] is { Length: > 0 } s ? s : "未命名工作站", time)
    {
    }

    public SystemSettingsStore(IOptions<SettingsOptions> options, string defaultStation, TimeProvider time)
    {
        var file = options.Value.File;
        _path = Path.IsPathRooted(file) ? file : Path.Combine(AppContext.BaseDirectory, file);
        _defaultStation = defaultStation;
        _time = time;
    }

    public event EventHandler<SystemSettingsDto>? Changed;

    public SystemSettingsDto Current
    {
        get { lock (_gate) return _current ??= Load(); }
    }

    public string StationName => Current.StationName;

    /// <summary>改设置；返回改了什么（给审计看），没改返回空串。</summary>
    public (SystemSettingsDto Settings, string Change) Update(SystemSettingsRequest req, string by)
    {
        SystemSettingsDto next;
        var changes = new List<string>();
        lock (_gate)
        {
            var cur = _current ??= Load();
            next = cur;
            if (req.StationName != null)
            {
                var name = req.StationName.Trim();
                if (name.Length == 0) throw FlowRuntimeException.BadRequest("给这台工作站起个名字");
                if (name.Length > 40) throw FlowRuntimeException.BadRequest("名字太长了（最多 40 字）");
                if (name != cur.StationName) { changes.Add($"名字 {cur.StationName} → {name}"); next = next with { StationName = name }; }
            }
            if (req.AutoLockMinutes is { } m)
            {
                if (!LockChoices.Contains(m)) throw FlowRuntimeException.BadRequest("自动锁屏只能选 5 / 10 / 30 min 或不锁");
                if (m != cur.AutoLockMinutes) { changes.Add($"自动锁屏 {LockText(cur.AutoLockMinutes)} → {LockText(m)}"); next = next with { AutoLockMinutes = m }; }
            }
            if (req.TimeFormat != null)
            {
                if (req.TimeFormat is not ("24h" or "12h")) throw FlowRuntimeException.BadRequest("时间只能是 24 小时或 12 小时");
                if (req.TimeFormat != cur.TimeFormat) { changes.Add($"时间 {cur.TimeFormat} → {req.TimeFormat}"); next = next with { TimeFormat = req.TimeFormat }; }
            }
            if (changes.Count == 0) return (cur, "");
            next = next with { UpdatedAt = _time.GetLocalNow(), UpdatedBy = by };
            Write(next);
            _current = next;
        }
        Changed?.Invoke(this, next);
        return (next, string.Join("；", changes));
    }

    private static string LockText(int m) => m == 0 ? "不锁" : $"{m} min";

    private SystemSettingsDto Load()
    {
        var fallback = new SystemSettingsDto(_defaultStation, 10, "24h", null, null);
        try
        {
            if (!System.IO.File.Exists(_path)) return fallback;
            var s = JsonSerializer.Deserialize<SystemSettingsDto>(System.IO.File.ReadAllText(_path), Json);
            if (s == null) return fallback;
            return s with
            {
                StationName = string.IsNullOrWhiteSpace(s.StationName) ? _defaultStation : s.StationName,
                AutoLockMinutes = LockChoices.Contains(s.AutoLockMinutes) ? s.AutoLockMinutes : 10,
                TimeFormat = s.TimeFormat is "12h" ? "12h" : "24h",
            };
        }
        catch (Exception ex) when (ex is JsonException or IOException or UnauthorizedAccessException)
        {
            // 文件坏了 / 读不了：先用默认的，不挡 Runtime 启动；下次保存时重写
            return fallback;
        }
    }

    private void Write(SystemSettingsDto s)
    {
        Directory.CreateDirectory(Path.GetDirectoryName(_path)!);
        var tmp = _path + ".tmp";
        System.IO.File.WriteAllText(tmp, JsonSerializer.Serialize(s, Json));
        System.IO.File.Move(tmp, _path, overwrite: true);
    }

    private static readonly JsonSerializerOptions Json = new(JsonSerializerDefaults.Web) { WriteIndented = true };
}
