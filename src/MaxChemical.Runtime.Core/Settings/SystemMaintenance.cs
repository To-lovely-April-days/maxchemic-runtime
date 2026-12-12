using System.IO.Compression;
using System.Reflection;
using System.Runtime.InteropServices;
using System.Text.Json;
using MaxChemical.Contracts;
using MaxChemical.Runtime.Core.Accounts;
using MaxChemical.Runtime.Core.Alarms;
using MaxChemical.Runtime.Core.Audit;
using MaxChemical.Runtime.Core.Devices;
using MaxChemical.Runtime.Core.History;
using MaxChemical.Runtime.Core.Projects;
using MaxChemical.Runtime.Core.Tags;
using Microsoft.Extensions.Logging;
using Microsoft.Extensions.Options;

namespace MaxChemical.Runtime.Core.Settings;

/// <summary>
/// 设置页「数据和备份」「关于」（画板 Helm-SetData / Helm-SetAbout）：
/// 数据放在哪、各占多少、各种数据存多久（照实际规则写）、现在备份一次、导出诊断信息。
/// </summary>
public sealed class SystemMaintenance
{
    private readonly HistoryWriter _history;
    private readonly ProjectStore _projects;
    private readonly IOptionsMonitor<SettingsOptions> _options;
    private readonly IOptionsMonitor<TagOptions> _tags;
    private readonly IOptionsMonitor<AlarmOptions> _alarms;
    private readonly IOptionsMonitor<AuthOptions> _auth;
    private readonly IOptionsMonitor<AuditOptions> _audit;
    private readonly TimeProvider _time;
    private readonly ILogger<SystemMaintenance> _logger;
    private readonly SemaphoreSlim _backupGate = new(1, 1);

    public SystemMaintenance(HistoryWriter history, ProjectStore projects, IOptionsMonitor<SettingsOptions> options, IOptionsMonitor<TagOptions> tags,
        IOptionsMonitor<AlarmOptions> alarms, IOptionsMonitor<AuthOptions> auth, IOptionsMonitor<AuditOptions> audit, TimeProvider time, ILogger<SystemMaintenance> logger,
        SystemSettingsStore? settings = null)
    {
        _settings = settings;
        _auth = auth;
        _audit = audit;
        _history = history;
        _projects = projects;
        _options = options;
        _tags = tags;
        _alarms = alarms;
        _time = time;
        _logger = logger;
    }

    /// <summary>Runtime 自己的文件都在这个目录下（State、Logs、Projects、Backups）。</summary>
    public string DataFolder => string.IsNullOrWhiteSpace(_options.CurrentValue.DataFolder) ? AppContext.BaseDirectory : _options.CurrentValue.DataFolder!;
    private string StateFolder => Path.Combine(DataFolder, "State");
    public string LogFolder => Path.Combine(DataFolder, "Logs");
    private readonly SystemSettingsStore? _settings;
    /// <summary>备份留几份：设置里改过的，没有就是 appsettings 的。</summary>
    private int KeepBackups => _settings?.Current.KeepBackups ?? Math.Max(1, _options.CurrentValue.KeepBackups);
    public string BackupFolder => Resolve(_options.CurrentValue.BackupFolder);

    private string Resolve(string p) => Path.IsPathRooted(p) ? p : Path.Combine(DataFolder, p);
    /// <summary>各个存储自己配的路径（和它们一样按 Runtime 所在目录算）。</summary>
    private string Store(string p) => Path.GetFullPath(Path.IsPathRooted(p) ? p : Path.Combine(DataFolder, p));
    private string AuditFolder => Store(_audit.CurrentValue.Folder);

    /// <summary>不进备份的：会话、签凭证的钥匙（按配的路径认，改了名字也认得）、开发机上的测试账号。</summary>
    private bool Secret(string file)
    {
        var full = Path.GetFullPath(file);
        return string.Equals(full, Store(_auth.CurrentValue.SessionsFile), StringComparison.OrdinalIgnoreCase)
            || string.Equals(full, Store(_auth.CurrentValue.KeyFile), StringComparison.OrdinalIgnoreCase)
            || NotBackedUp.Contains(Path.GetFileName(file), StringComparer.OrdinalIgnoreCase);
    }

    /// <summary>配在 State 外面的账号文件、审计文件夹也要备份进来。</summary>
    private IEnumerable<string> OutsideState()
    {
        var state = Path.GetFullPath(StateFolder) + Path.DirectorySeparatorChar;
        var users = Store(_auth.CurrentValue.UsersFile);
        if (!users.StartsWith(state, StringComparison.OrdinalIgnoreCase) && File.Exists(users)) yield return users;
        if (!AuditFolder.StartsWith(state, StringComparison.OrdinalIgnoreCase) && Directory.Exists(AuditFolder))
            foreach (var f in Directory.EnumerateFiles(AuditFolder, "*", SearchOption.AllDirectories)) yield return f;
    }

    // 备份里不放的：登录凭证（会话、签凭证的钥匙）、开发机上的测试账号
    private static readonly string[] NotBackedUp = { "sessions.json", "auth-key.bin", "dev-accounts.txt" };

    public StorageDto Storage()
    {
        var history = _history.Store;
        var parts = new List<StoragePartDto>();
        var historyFiles = history.LocalPath is { } db ? new[] { db, db + "-wal", db + "-shm" } : Array.Empty<string>();
        parts.Add(history.LocalPath != null
            ? new StoragePartDto("运行记录和曲线", history.Where, historyFiles.Sum(FileSize), "每次运行的步骤、读数、变量、报警、备注")
            : new StoragePartDto("运行记录和曲线", history.Where, null, "存在数据库服务器上，不占这台电脑的硬盘"));
        parts.Add(new StoragePartDto("审计记录", Rel(AuditFolder), FolderSize(AuditFolder), null));
        parts.Add(new StoragePartDto("项目（工艺画布和流程）", Rel(_projects.Folder), FolderSize(_projects.Folder), null));
        parts.Add(new StoragePartDto("没写进数据库的记录", "State/history-spool", FolderSize(Path.Combine(StateFolder, "history-spool")), "数据库连不上时先记在这里，连上以后补写"));
        var known = new HashSet<string>(StringComparer.OrdinalIgnoreCase) { AuditFolder, Path.GetFullPath(Path.Combine(StateFolder, "history-spool")) };
        long other = 0;
        if (Directory.Exists(StateFolder))
        {
            foreach (var f in Directory.EnumerateFiles(StateFolder)) if (!historyFiles.Contains(f, StringComparer.OrdinalIgnoreCase)) other += FileSize(f);
            foreach (var d in Directory.EnumerateDirectories(StateFolder)) if (!known.Contains(Path.GetFullPath(d))) other += FolderSize(d);
        }
        parts.Add(new StoragePartDto("账号、报警、设置等", "State", other, null));
        parts.Add(new StoragePartDto("Runtime 日志", "Logs", FolderSize(LogFolder), null));
        parts.Add(new StoragePartDto("备份", Rel(BackupFolder), FolderSize(BackupFolder), null));

        string? drive = null;
        long? total = null, free = null;
        try
        {
            var root = Path.GetPathRoot(DataFolder);
            if (!string.IsNullOrEmpty(root))
            {
                var info = new DriveInfo(root);
                drive = info.Name;
                total = info.TotalSize;
                free = info.AvailableFreeSpace;
            }
        }
        catch (Exception ex) when (ex is IOException or UnauthorizedAccessException or ArgumentException)
        {
            _logger.LogWarning("读不到硬盘空间：{Error}", ex.Message);
        }

        var retention = new List<RetentionDto>
        {
            new("设备实时读数", $"只在内存里，每路留最近 {_tags.CurrentValue.HistoryCapacity} 个点，Runtime 重启就清掉；流程运行期间的读数另外记进运行记录"),
            new("每次运行的步骤、结果和记录", "一直存，不会自动删" + (history.LocalPath == null ? "（存在 MySQL 里，按数据库的规则）" : "")),
            new("每次运行的原始读数", _settings?.Current.ReadingsKeepDays is > 0 and var rd
                ? $"运行结束 {rd} 天以后删掉（步骤、结果、报警、签名留着；签了名的不删）" + (history.LocalPath != null ? "；本机库文件不会马上变小，空出来的地方给以后的读数用" : "")
                : "一直存（可以改）"),
            new("报警", $"报警中心留最近 {Math.Max(10, _alarms.CurrentValue.KeepHistory)} 条；运行期间的报警跟着运行记录一直存"),
            new("审计记录", "一直存，界面上不能删、不能改；每条带上一条的指纹，中间被改过能查出来（最后几条被整个删掉查不出来）"),
            new("Runtime 日志", $"留最近 {_settings?.Current.LogKeepDays ?? 30} 天"),
            new("备份", $"留最近 {KeepBackups} 份"),
        };

        return new StorageDto(DataFolder, drive, total, free, parts, retention, _history.Status(), Backups(), Rel(BackupFolder), AutoStatus(), RestoreStatus());
    }

    public IReadOnlyList<BackupDto> Backups()
    {
        if (!Directory.Exists(BackupFolder)) return Array.Empty<BackupDto>();
        return new DirectoryInfo(BackupFolder).EnumerateFiles("helm-backup-*.zip")
            .OrderByDescending(f => f.LastWriteTimeUtc)
            .Take(20)
            .Select(f => new BackupDto(f.Name, f.Length, new DateTimeOffset(f.LastWriteTime), Array.Empty<string>(), null))
            .ToList();
    }

    /// <summary>
    /// 现在备份一次：State（账号、报警、设置、审计、部署……，不含登录凭证）、项目、本机运行记录库，打成一个 zip 放进备份目录。
    /// 运行记录存在 MySQL 里时不备份它（说明里写清楚）。同一时间只做一份。
    /// </summary>
    public async Task<BackupDto> BackupAsync(CancellationToken ct)
    {
        if (!await _backupGate.WaitAsync(0, ct).ConfigureAwait(false))
            throw new Flows.FlowRuntimeException(409, "正在备份，等这一份做完");
        try
        {
            Directory.CreateDirectory(BackupFolder);
            var now = _time.GetLocalNow();
            var name = $"helm-backup-{now:yyyyMMdd-HHmmss}.zip";
            for (var n = 2; File.Exists(Path.Combine(BackupFolder, name)); n++) name = $"helm-backup-{now:yyyyMMdd-HHmmss}-{n}.zip";
            var target = Path.Combine(BackupFolder, name);
            var tmp = target + ".tmp";
            var contents = new List<string>();
            string? note = null;
            var historyFiles = _history.Store.LocalPath is { } db ? new[] { db, db + "-wal", db + "-shm" } : Array.Empty<string>();
            try
            {

            await using (var fs = new FileStream(tmp, FileMode.Create, FileAccess.Write))
            using (var zip = new ZipArchive(fs, ZipArchiveMode.Create))
            {
                if (Directory.Exists(StateFolder))
                {
                    foreach (var f in Directory.EnumerateFiles(StateFolder, "*", SearchOption.AllDirectories))
                    {
                        var file = Path.GetFileName(f);
                        if (Secret(f) || file.EndsWith(".tmp", StringComparison.OrdinalIgnoreCase)) continue;
                        if (historyFiles.Contains(f, StringComparer.OrdinalIgnoreCase)) continue;
                        await AddFileAsync(zip, f, "State/" + Path.GetRelativePath(StateFolder, f).Replace('\\', '/'), ct).ConfigureAwait(false);
                    }
                    contents.Add("账号（含密码的哈希）、报警、设置、审计、部署（State，不含会话和签凭证的钥匙）");
                }
                foreach (var f in OutsideState().Where(f => !Secret(f)))
                    await AddFileAsync(zip, f, "Outside/" + Path.GetRelativePath(DataFolder, f).Replace('\\', '/').Replace("../", ""), ct).ConfigureAwait(false);
                if (Directory.Exists(_projects.Folder))
                {
                    foreach (var f in Directory.EnumerateFiles(_projects.Folder, "*", SearchOption.AllDirectories))
                        await AddFileAsync(zip, f, "Projects/" + Path.GetRelativePath(_projects.Folder, f).Replace('\\', '/'), ct).ConfigureAwait(false);
                    contents.Add("项目（工艺画布和流程）");
                }
                if (_history.Store.LocalPath != null)
                {
                    var copy = Path.Combine(Path.GetTempPath(), $"helm-history-{Guid.NewGuid():N}.db");
                    try
                    {
                        await _history.Store.BackupLocalToAsync(copy, ct).ConfigureAwait(false);
                        await AddFileAsync(zip, copy, "State/" + Path.GetFileName(_history.Store.LocalPath), ct).ConfigureAwait(false);
                        contents.Add("运行记录（本机库）");
                    }
                    finally
                    {
                        Microsoft.Data.Sqlite.SqliteConnection.ClearAllPools();
                        try { File.Delete(copy); } catch (IOException) { }
                    }
                }
                else
                {
                    note = "运行记录存在 MySQL 里，没有备份进来：用数据库自己的备份";
                }
            }
            File.Move(tmp, target);
            }
            catch
            {
                try { File.Delete(tmp); } catch (IOException) { }
                throw;
            }
            Prune();
            var size = new FileInfo(target).Length;
            _logger.LogInformation("备份好了：{File}（{Size} 字节）", target, size);
            return new BackupDto(name, size, now, contents, note);
        }
        finally
        {
            _backupGate.Release();
        }
    }

    // ================= 自动备份 =================

    private sealed class AutoState
    {
        public DateTimeOffset? LastAt { get; set; }
        public string? LastFile { get; set; }
        public string? LastError { get; set; }
        public string? CopyNote { get; set; }
        /// <summary>上次试的时间（出错了隔 1 小时再试，不是每几分钟试一次）</summary>
        public DateTimeOffset? TriedAt { get; set; }
    }

    private string AutoStateFile => Path.Combine(StateFolder, "auto-backup.json");
    private readonly object _autoGate = new();

    private AutoState ReadAuto()
    {
        lock (_autoGate)
        {
            try { return File.Exists(AutoStateFile) ? JsonSerializer.Deserialize<AutoState>(File.ReadAllText(AutoStateFile)) ?? new AutoState() : new AutoState(); }
            catch (Exception ex) when (ex is JsonException or IOException or UnauthorizedAccessException) { return new AutoState(); }
        }
    }

    private void WriteAuto(AutoState s)
    {
        lock (_autoGate)
        {
            try { Directory.CreateDirectory(StateFolder); File.WriteAllText(AutoStateFile, JsonSerializer.Serialize(s)); }
            catch (Exception ex) when (ex is IOException or UnauthorizedAccessException) { _logger.LogWarning("自动备份的记录写不进去：{Error}", ex.Message); }
        }
    }

    /// <summary>
    /// 下一次自动备份什么时候做（不做是 null）：每天的是上次那天的后一天、每周的是 7 天后，到设置的几点；
    /// 从来没做过的是今天那个点（已经过了就马上）。
    /// </summary>
    public DateTimeOffset? AutoBackupDueAt()
    {
        var s = _settings?.Current;
        if (s == null || s.AutoBackup == "off") return null;
        var last = ReadAuto().LastAt;
        var now = _time.GetLocalNow();
        var day = last is { } l ? l.ToOffset(now.Offset).Date.AddDays(s.AutoBackup == "weekly" ? 7 : 1) : now.Date;
        return new DateTimeOffset(day.AddHours(s.AutoBackupHour), now.Offset);
    }

    public AutoBackupStatusDto? AutoStatus()
    {
        if (_settings == null) return null;
        var a = ReadAuto();
        return new AutoBackupStatusDto(a.LastAt, a.LastFile, a.LastError, a.CopyNote, AutoBackupDueAt());
    }

    /// <summary>到点了就备份一次（AutoBackupService 每几分钟来问一次）。做了返回备份；没到点、刚试过出错的返回 null。</summary>
    public async Task<BackupDto?> AutoBackupIfDueAsync(CancellationToken ct)
    {
        var due = AutoBackupDueAt();
        var now = _time.GetLocalNow();
        if (due == null || now < due) return null;
        var state = ReadAuto();
        if (state.LastError != null && state.TriedAt is { } tried && now - tried < TimeSpan.FromHours(1)) return null;
        try
        {
            var b = await BackupAsync(ct).ConfigureAwait(false);
            string? copyNote = null;
            if (_settings?.Current.AutoBackupCopyTo is { Length: > 0 } to)
            {
                try
                {
                    Directory.CreateDirectory(to);
                    File.Copy(Path.Combine(BackupFolder, b.File), Path.Combine(to, b.File), true);
                    // 那边也只留设置的份数
                    foreach (var old in new DirectoryInfo(to).EnumerateFiles("helm-backup-*.zip").OrderByDescending(f => f.LastWriteTimeUtc).Skip(Math.Max(1, KeepBackups)))
                        try { old.Delete(); } catch (IOException) { }
                    copyNote = $"也拷到了 {to}";
                }
                catch (Exception ex) when (ex is IOException or UnauthorizedAccessException or NotSupportedException or ArgumentException)
                {
                    copyNote = $"没拷到 {to}：{ex.Message}（盘没插、网络存储连不上？本机这一份是好的）";
                    _logger.LogWarning("自动备份没拷到 {To}：{Error}", to, ex.Message);
                }
            }
            WriteAuto(new AutoState { LastAt = now, LastFile = b.File, CopyNote = copyNote, TriedAt = now });
            return b with { Note = string.Join("；", new[] { b.Note, copyNote }.Where(x => !string.IsNullOrEmpty(x))) is { Length: > 0 } n ? n : null };
        }
        catch (Exception ex) when (ex is IOException or UnauthorizedAccessException or InvalidOperationException or System.Data.Common.DbException or Flows.FlowRuntimeException)
        {
            state.LastError = ex.Message;
            state.TriedAt = now;
            WriteAuto(state);
            _logger.LogWarning("自动备份没做成（1 小时后再试）：{Error}", ex.Message);
            throw;
        }
    }

    // ================= 从备份恢复（下次启动时换上，见 PendingRestore） =================

    public RestoreStatusDto RestoreStatus()
    {
        var p = PendingRestore.ReadPending(DataFolder);
        var r = PendingRestore.ReadResult(DataFolder);
        return new RestoreStatusDto(p?.File, p?.By, p?.At, r?.File, r?.At, r?.Ok, r?.Note);
    }

    /// <summary>记下来：下次启动 Runtime 时用这份备份恢复。只认备份文件夹里的文件名（不收路径）。</summary>
    public RestoreStatusDto ScheduleRestore(string file, string by)
    {
        file = (file ?? "").Trim();
        if (file.Length == 0 || file != Path.GetFileName(file) || !file.StartsWith("helm-backup-", StringComparison.OrdinalIgnoreCase) || !file.EndsWith(".zip", StringComparison.OrdinalIgnoreCase))
            throw Flows.FlowRuntimeException.BadRequest("选备份文件夹里的一份备份");
        var zip = Path.Combine(BackupFolder, file);
        if (!File.Exists(zip)) throw Flows.FlowRuntimeException.NotFound($"没有备份「{file}」");
        if (PendingRestore.Validate(zip) is { } why) throw Flows.FlowRuntimeException.Conflict(why);
        var state = Path.GetFullPath(StateFolder);
        var keep = new List<string> { Store(_auth.CurrentValue.SessionsFile), Store(_auth.CurrentValue.KeyFile) };
        keep.AddRange(NotBackedUp.Select(n => Path.Combine(state, n)));
        PendingRestore.WritePending(DataFolder, new PendingRestore.Pending
        {
            Zip = Path.GetFullPath(zip), File = file, StateFolder = state, ProjectsFolder = Path.GetFullPath(_projects.Folder),
            HistoryPath = _history.Store.LocalPath is { } db ? Path.GetFullPath(db) : null,
            Keep = keep.Distinct(StringComparer.OrdinalIgnoreCase).ToList(), By = by, At = _time.GetLocalNow(),
        });
        _logger.LogWarning("{By} 定了下次启动时从备份 {File} 恢复", by, file);
        return RestoreStatus();
    }

    public RestoreStatusDto CancelRestore()
    {
        if (!PendingRestore.Cancel(DataFolder)) throw Flows.FlowRuntimeException.Conflict("现在没有定着要恢复的备份");
        return RestoreStatus();
    }

    /// <summary>多出来的旧备份删掉（备份时、改了留几份时）。</summary>
    public void Prune()
    {
        if (!Directory.Exists(BackupFolder)) return;
        var keep = Math.Max(1, KeepBackups);
        foreach (var old in new DirectoryInfo(BackupFolder).EnumerateFiles("helm-backup-*.zip").OrderByDescending(f => f.LastWriteTimeUtc).Skip(keep))
        {
            try { old.Delete(); }
            catch (IOException ex) { _logger.LogWarning("删旧备份 {File} 失败：{Error}", old.Name, ex.Message); }
        }
    }

    /// <summary>诊断信息里日志最多放多少（太大就只放最新的几天）。</summary>
    public const long DiagnosticsLogCap = 100L * 1024 * 1024;

    /// <summary>
    /// 导出诊断信息：最近 7 天的 Runtime 日志（最多 100 MB，从新的往旧的放）+ 版本、驱动、设置（不含运行记录库、账号、审计文件）。
    /// 写到临时文件，返回的流关掉时删掉。
    /// </summary>
    public async Task<Stream> DiagnosticsAsync(AboutDto about, DriversDto drivers, SystemSettingsDto settings, CancellationToken ct)
    {
        var path = Path.Combine(Path.GetTempPath(), $"helm-diag-{Guid.NewGuid():N}.zip");
        try
        {
            await using (var fs = new FileStream(path, FileMode.CreateNew, FileAccess.Write))
            using (var zip = new ZipArchive(fs, ZipArchiveMode.Create))
            {
                var json = new JsonSerializerOptions(JsonSerializerDefaults.Web) { WriteIndented = true };
                await WriteTextAsync(zip, "about.json", JsonSerializer.Serialize(about, json)).ConfigureAwait(false);
                await WriteTextAsync(zip, "drivers.json", JsonSerializer.Serialize(drivers, json)).ConfigureAwait(false);
                await WriteTextAsync(zip, "settings.json", JsonSerializer.Serialize(settings, json)).ConfigureAwait(false);
                if (Directory.Exists(LogFolder))
                {
                    var since = DateTime.Now.AddDays(-7);
                    long total = 0;
                    foreach (var f in new DirectoryInfo(LogFolder).EnumerateFiles("*.log").Where(f => f.LastWriteTime >= since).OrderByDescending(f => f.LastWriteTime))
                    {
                        if (total + f.Length > DiagnosticsLogCap) break;
                        total += f.Length;
                        await AddFileAsync(zip, f.FullName, "Logs/" + f.Name, ct).ConfigureAwait(false);
                    }
                }
            }
            return new FileStream(path, FileMode.Open, FileAccess.Read, FileShare.Read, 81920, FileOptions.DeleteOnClose | FileOptions.Asynchronous);
        }
        catch
        {
            try { File.Delete(path); } catch (IOException) { }
            throw;
        }
    }

    public static AboutDto About(string station, DateTimeOffset startedAt)
    {
        var asm = Assembly.GetEntryAssembly() ?? typeof(SystemMaintenance).Assembly;
        var version = asm.GetCustomAttribute<AssemblyInformationalVersionAttribute>()?.InformationalVersion?.Split('+')[0]
                      ?? asm.GetName().Version?.ToString() ?? "0.0.0";
        DateTimeOffset? built = null;
        try { if (!string.IsNullOrEmpty(asm.Location)) built = new DateTimeOffset(File.GetLastWriteTime(asm.Location)); }
        catch (IOException) { }
        return new AboutDto("智能流程控制系统", version, built, RuntimeInformation.FrameworkDescription, RuntimeInformation.OSDescription, station, startedAt, Components);
    }

    /// <summary>用到的开源组件（版本照项目文件里引用的；界面的在 web/package.json）。</summary>
    public static readonly IReadOnlyList<ComponentDto> Components = new ComponentDto[]
    {
        new(".NET / ASP.NET Core", "8.0", "MIT", "Runtime"),
        new("SignalR", "8.0", "MIT", "Runtime 和界面"),
        new("Serilog.AspNetCore", "8.0.3", "Apache-2.0", "Runtime 日志"),
        new("Microsoft.Data.Sqlite", "8.0.11", "MIT", "本机运行记录"),
        new("MySqlConnector", "2.3.7", "MIT", "MySQL 运行记录"),
        new("ClosedXML", "0.104.2", "MIT", "Excel 报告"),
        new("TimeSeriesAnalysis", "1.4.38", "Apache-2.0", "回路「帮我调参数」：从数据算设备怎么响应"),
        new("Accord.NET", "3.8.0", "LGPL-2.1", "TimeSeriesAnalysis 用到的数学库"),
        new("NModbus", "3.0.83", "MIT", "设备通讯"),
        new("S7netplus", "0.20.0", "MIT", "设备通讯"),
        new("System.IO.Ports", "8.0.0", "MIT", "串口"),
        new("MathNet.Numerics", "5.0.0", "MIT", "设备驱动"),
        new("React", "18.3.1", "MIT", "界面"),
        new("@microsoft/signalr", "8.0.7", "MIT", "界面"),
        new("Vite", "5.4.11", "MIT", "界面打包"),
        new("Material Symbols", "—", "Apache-2.0", "界面图标"),
    };

    private static async Task AddFileAsync(ZipArchive zip, string path, string entry, CancellationToken ct)
    {
        try
        {
            await using var src = new FileStream(path, FileMode.Open, FileAccess.Read, FileShare.ReadWrite | FileShare.Delete);
            var e = zip.CreateEntry(entry, CompressionLevel.Optimal);
            e.LastWriteTime = File.GetLastWriteTime(path);
            await using var dst = e.Open();
            await src.CopyToAsync(dst, ct).ConfigureAwait(false);
        }
        catch (FileNotFoundException)
        {
            // 刚好被删了（比如补写完的本机记录）：跳过
        }
    }

    private static async Task WriteTextAsync(ZipArchive zip, string entry, string text)
    {
        var e = zip.CreateEntry(entry);
        await using var w = new StreamWriter(e.Open());
        await w.WriteAsync(text).ConfigureAwait(false);
    }

    private static long FileSize(string f)
    {
        try { return File.Exists(f) ? new FileInfo(f).Length : 0; }
        catch (IOException) { return 0; }
    }

    private static long FolderSize(string d)
    {
        try { return Directory.Exists(d) ? new DirectoryInfo(d).EnumerateFiles("*", SearchOption.AllDirectories).Sum(f => f.Length) : 0; }
        catch (Exception ex) when (ex is IOException or UnauthorizedAccessException) { return 0; }
    }

    private string Rel(string p)
    {
        var r = Path.GetRelativePath(DataFolder, p);
        return r.StartsWith("..", StringComparison.Ordinal) ? p : r.Replace('\\', '/');
    }
}
