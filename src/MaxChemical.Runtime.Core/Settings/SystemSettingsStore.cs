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
    /// <summary>原始读数存多久（天）：0 = 一直存。</summary>
    public static readonly int[] ReadingsChoices = { 0, 90, 180, 365, 730, 1825 };
    public static readonly int[] LogChoices = { 7, 14, 30, 90, 180, 365 };

    private readonly string _path;
    private readonly string _defaultStation;
    private readonly int _defaultBackups;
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
        _defaultBackups = Math.Clamp(options.Value.KeepBackups, 3, 1000);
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
            if (req.ReadingsKeepDays is { } rd)
            {
                if (!ReadingsChoices.Contains(rd)) throw FlowRuntimeException.BadRequest("原始读数只能选一直存，或者 90 / 180 / 365 / 730 / 1825 天");
                if (rd != cur.ReadingsKeepDays) { changes.Add($"原始读数 {DaysText(cur.ReadingsKeepDays)} → {DaysText(rd)}"); next = next with { ReadingsKeepDays = rd }; }
            }
            if (req.LogKeepDays is { } ld)
            {
                if (!LogChoices.Contains(ld)) throw FlowRuntimeException.BadRequest("日志只能留 7 / 14 / 30 / 90 / 180 / 365 天");
                if (ld != cur.LogKeepDays) { changes.Add($"日志 {cur.LogKeepDays} → {ld} 天"); next = next with { LogKeepDays = ld }; }
            }
            if (req.KeepBackups is { } kb)
            {
                if (kb is < 3 or > 1000) throw FlowRuntimeException.BadRequest("备份留 3–1000 份");
                if (kb != cur.KeepBackups) { changes.Add($"备份 {cur.KeepBackups} → {kb} 份"); next = next with { KeepBackups = kb }; }
            }
            if (req.AutoBackup != null)
            {
                if (req.AutoBackup is not ("off" or "daily" or "weekly")) throw FlowRuntimeException.BadRequest("自动备份只能选不做、每天或每周");
                if (req.AutoBackup != cur.AutoBackup) { changes.Add($"自动备份 {AutoText(cur.AutoBackup)} → {AutoText(req.AutoBackup)}"); next = next with { AutoBackup = req.AutoBackup }; }
            }
            if (req.AutoBackupHour is { } ah)
            {
                if (ah is < 0 or > 23) throw FlowRuntimeException.BadRequest("几点备份填 0–23");
                if (ah != cur.AutoBackupHour) { changes.Add($"自动备份的时间 {cur.AutoBackupHour:00}:00 → {ah:00}:00"); next = next with { AutoBackupHour = ah }; }
            }
            if (req.AutoBackupCopyTo != null)
            {
                var to = req.AutoBackupCopyTo.Trim();
                if (to.Length > 260) throw FlowRuntimeException.BadRequest("文件夹的路径太长了");
                if (to.Length > 0 && !Path.IsPathRooted(to)) throw FlowRuntimeException.BadRequest("再拷一份到哪：填完整的路径，比如 E:\\Backup 或 \\\\nas\\lab\\backup");
                var value = to.Length == 0 ? null : to;
                if (value != cur.AutoBackupCopyTo) { changes.Add($"自动备份再拷一份到 {cur.AutoBackupCopyTo ?? "（不拷）"} → {value ?? "（不拷）"}"); next = next with { AutoBackupCopyTo = value }; }
            }
            if (changes.Count == 0) return (cur, "");
            next = next with { UpdatedAt = _time.GetLocalNow(), UpdatedBy = by };
            Write(next);
            _current = next;
        }
        Changed?.Invoke(this, next);
        return (next, string.Join("；", changes));
    }

    private static string AutoText(string a) => a == "daily" ? "每天" : a == "weekly" ? "每周" : "不做";
    private static string LockText(int m) => m == 0 ? "不锁" : $"{m} min";
    private static string DaysText(int d) => d == 0 ? "一直存" : $"{d} 天";

    private SystemSettingsDto Load()
    {
        var fallback = new SystemSettingsDto(_defaultStation, 10, "24h", null, null, 0, 30, _defaultBackups);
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
                ReadingsKeepDays = ReadingsChoices.Contains(s.ReadingsKeepDays) ? s.ReadingsKeepDays : 0,
                LogKeepDays = LogChoices.Contains(s.LogKeepDays) ? s.LogKeepDays : 30,
                // 旧文件里没有这一项（0）：用 appsettings 里的
                KeepBackups = s.KeepBackups is >= 3 and <= 1000 ? s.KeepBackups : _defaultBackups,
                AutoBackup = s.AutoBackup is "daily" or "weekly" ? s.AutoBackup : "off",
                AutoBackupHour = s.AutoBackupHour is >= 0 and <= 23 ? s.AutoBackupHour : 2,
                AutoBackupCopyTo = string.IsNullOrWhiteSpace(s.AutoBackupCopyTo) ? null : s.AutoBackupCopyTo,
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
