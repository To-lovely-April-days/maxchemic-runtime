using System.IO.Compression;
using System.Text.Json;

namespace MaxChemical.Runtime.Core.Settings;

/// <summary>
/// 从备份恢复。Runtime 跑着的时候 State、项目、运行记录库都开着，换不了，所以分两步：
/// ① 管理员在设置里选一份备份 → 只记下来（程序文件夹里的 restore-pending.json）；
/// ② 下次启动 Runtime、还没读任何数据之前（Program.cs 最前面）把备份换上去。
/// 换之前现有的 State、项目整个改名留着（State.before-restore-时间 / Projects.before-restore-时间），不删；
/// 登录的会话、签凭证的钥匙、开发机的测试账号不在备份里，从原来的拷回来。出了错改回原样。
/// 结果记在 restore-result.json，设置页上看得到。
/// 备份里 Outside/ 下面的（配在 State 外面的账号文件、审计文件夹）不自动放回去——路径是当时那台电脑的，结果里写明。
/// </summary>
public static class PendingRestore
{
    public sealed class Pending
    {
        public string Zip { get; set; } = "";
        public string File { get; set; } = "";
        public string StateFolder { get; set; } = "";
        public string ProjectsFolder { get; set; } = "";
        /// <summary>本机运行记录库的完整路径（存在 MySQL 里的是 null）</summary>
        public string? HistoryPath { get; set; }
        /// <summary>不在备份里、要从原来的 State 拷回来的文件（完整路径）</summary>
        public List<string> Keep { get; set; } = new();
        public string By { get; set; } = "";
        public DateTimeOffset At { get; set; }
    }

    public sealed class Result
    {
        public string File { get; set; } = "";
        public DateTimeOffset At { get; set; }
        public bool Ok { get; set; }
        public string Note { get; set; } = "";
        public string By { get; set; } = "";
    }

    private static readonly JsonSerializerOptions Json = new() { WriteIndented = true };

    public static string PendingPath(string baseFolder) => Path.Combine(baseFolder, "restore-pending.json");
    public static string ResultPath(string baseFolder) => Path.Combine(baseFolder, "restore-result.json");

    public static Pending? ReadPending(string baseFolder) => Read<Pending>(PendingPath(baseFolder));
    public static Result? ReadResult(string baseFolder) => Read<Result>(ResultPath(baseFolder));

    private static T? Read<T>(string path) where T : class
    {
        try { return File.Exists(path) ? JsonSerializer.Deserialize<T>(File.ReadAllText(path)) : null; }
        catch (Exception ex) when (ex is JsonException or IOException or UnauthorizedAccessException) { return null; }
    }

    public static void WritePending(string baseFolder, Pending p) => File.WriteAllText(PendingPath(baseFolder), JsonSerializer.Serialize(p, Json));

    public static bool Cancel(string baseFolder)
    {
        var path = PendingPath(baseFolder);
        if (!File.Exists(path)) return false;
        File.Delete(path);
        return true;
    }

    /// <summary>备份文件能不能用来恢复：打得开、里面有 State/ 或 Projects/。返回 null 就是能用，不然是为什么不能。</summary>
    public static string? Validate(string zipPath)
    {
        try
        {
            using var zip = ZipFile.OpenRead(zipPath);
            if (!zip.Entries.Any(e => e.FullName.StartsWith("State/", StringComparison.Ordinal) || e.FullName.StartsWith("Projects/", StringComparison.Ordinal)))
                return "这个文件里没有 State 和项目，不是这个软件的备份";
            return null;
        }
        catch (Exception ex) when (ex is InvalidDataException or IOException or UnauthorizedAccessException)
        {
            return $"这个备份打不开：{ex.Message}";
        }
    }

    /// <summary>启动时调：有记着要恢复的就换上去。返回做了什么（没有要恢复的是 null）。log 只是往启动日志里写一句。</summary>
    public static Result? ApplyIfAny(string baseFolder, DateTimeOffset now, Action<string>? log = null)
    {
        var p = ReadPending(baseFolder);
        if (p == null)
        {
            // 文件在但读不出来：删掉，免得每次启动都卡在这
            if (File.Exists(PendingPath(baseFolder))) { try { File.Delete(PendingPath(baseFolder)); } catch (IOException) { } }
            return null;
        }
        var result = new Result { File = p.File, At = now, By = p.By };
        var stamp = now.ToString("yyyyMMdd-HHmmss");
        var moved = new List<(string From, string To)>();
        try
        {
            if (!File.Exists(p.Zip)) throw new IOException("备份文件不在了");
            if (Validate(p.Zip) is { } why) throw new InvalidDataException(why);
            using var zip = ZipFile.OpenRead(p.Zip);
            var notes = new List<string>();

            var oldState = MoveAside(p.StateFolder, stamp, moved);
            Extract(zip, "State/", p.StateFolder);
            // 不在备份里的（会话、钥匙、测试账号）：从原来的拷回来
            if (oldState != null)
                foreach (var keep in p.Keep)
                {
                    var rel = Path.GetRelativePath(p.StateFolder, keep);
                    if (rel.StartsWith("..", StringComparison.Ordinal) || Path.IsPathRooted(rel)) continue;   // 本来就不在 State 里：没动过
                    var src = Path.Combine(oldState, rel);
                    if (!File.Exists(src)) continue;
                    var dst = Path.Combine(p.StateFolder, rel);
                    Directory.CreateDirectory(Path.GetDirectoryName(dst)!);
                    File.Copy(src, dst, true);
                }
            notes.Add(oldState != null ? $"原来的 State 留在 {Path.GetFileName(oldState)}" : "原来没有 State");

            if (zip.Entries.Any(e => e.FullName.StartsWith("Projects/", StringComparison.Ordinal)))
            {
                var oldProjects = MoveAside(p.ProjectsFolder, stamp, moved);
                Extract(zip, "Projects/", p.ProjectsFolder);
                notes.Add(oldProjects != null ? $"原来的项目留在 {Path.GetFileName(oldProjects)}" : "原来没有项目");
            }
            else notes.Add("备份里没有项目，项目没动");

            // 运行记录库：备份里按文件名放在 State/ 下；库实际配在别处的挪过去（原来的改名留着）
            if (p.HistoryPath != null)
            {
                var name = Path.GetFileName(p.HistoryPath);
                var inState = Path.Combine(p.StateFolder, name);
                var hasDb = zip.GetEntry("State/" + name) != null;
                if (!hasDb) notes.Add("备份里没有运行记录库（当时存在 MySQL 里），运行记录没动");
                else if (!string.Equals(Path.GetFullPath(inState), Path.GetFullPath(p.HistoryPath), StringComparison.OrdinalIgnoreCase))
                {
                    foreach (var ext in new[] { "", "-wal", "-shm" })
                        if (File.Exists(p.HistoryPath + ext))
                        {
                            var aside = p.HistoryPath + ext + ".before-restore-" + stamp;
                            File.Move(p.HistoryPath + ext, aside);
                            moved.Add((p.HistoryPath + ext, aside));
                        }
                    Directory.CreateDirectory(Path.GetDirectoryName(Path.GetFullPath(p.HistoryPath))!);
                    File.Move(inState, p.HistoryPath);
                }
            }
            if (zip.Entries.Any(e => e.FullName.StartsWith("Outside/", StringComparison.Ordinal)))
                notes.Add("备份里还有配在 State 外面的文件（Outside/），没有自动放回去，要的话从 zip 里手动拷");

            result.Ok = true;
            result.Note = string.Join("；", notes);
        }
        catch (Exception ex) when (ex is IOException or UnauthorizedAccessException or InvalidDataException or NotSupportedException)
        {
            // 改回原样：先把换上去一半的删掉，再把挪走的挪回来
            var back = true;
            foreach (var (from, to) in Enumerable.Reverse(moved))
            {
                try
                {
                    if (Directory.Exists(from)) Directory.Delete(from, true);
                    else if (File.Exists(from)) File.Delete(from);
                    if (Directory.Exists(to)) Directory.Move(to, from);
                    else if (File.Exists(to)) File.Move(to, from);
                }
                catch (Exception e2) when (e2 is IOException or UnauthorizedAccessException) { back = false; }
            }
            result.Ok = false;
            result.Note = $"没恢复成：{ex.Message}。" + (back ? "数据还是原来的。" : $"改回原样时也出了错：原来的数据在带 .before-restore-{stamp} 的文件夹里，要手动改回名字。");
        }
        try { File.Delete(PendingPath(baseFolder)); } catch (IOException) { }
        try { File.WriteAllText(ResultPath(baseFolder), JsonSerializer.Serialize(result, Json)); } catch (IOException) { }
        log?.Invoke(result.Ok ? $"从备份 {p.File} 恢复好了：{result.Note}" : $"从备份 {p.File} 恢复：{result.Note}");
        return result;
    }

    private static string? MoveAside(string folder, string stamp, List<(string From, string To)> moved)
    {
        if (!Directory.Exists(folder)) return null;
        var full = Path.GetFullPath(folder).TrimEnd(Path.DirectorySeparatorChar, Path.AltDirectorySeparatorChar);
        var aside = full + ".before-restore-" + stamp;
        Directory.Move(full, aside);
        moved.Add((full, aside));
        return aside;
    }

    private static void Extract(ZipArchive zip, string prefix, string target)
    {
        var root = Path.GetFullPath(target).TrimEnd(Path.DirectorySeparatorChar, Path.AltDirectorySeparatorChar) + Path.DirectorySeparatorChar;
        Directory.CreateDirectory(root);
        foreach (var e in zip.Entries)
        {
            if (!e.FullName.StartsWith(prefix, StringComparison.Ordinal) || e.FullName.EndsWith('/')) continue;
            var dst = Path.GetFullPath(Path.Combine(root, e.FullName[prefix.Length..]));
            // 备份文件可能被人动过：不让它写到目标文件夹外面去
            if (!dst.StartsWith(root, StringComparison.OrdinalIgnoreCase)) throw new InvalidDataException($"备份里有不该有的路径：{e.FullName}");
            Directory.CreateDirectory(Path.GetDirectoryName(dst)!);
            e.ExtractToFile(dst, true);
        }
    }
}
