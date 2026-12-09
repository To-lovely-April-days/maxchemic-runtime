using System.Globalization;
using System.Security.Cryptography;
using System.Text;
using System.Text.Encodings.Web;
using System.Text.Json;
using System.Text.Json.Serialization;
using MaxChemical.Contracts;
using Microsoft.Extensions.Logging;
using Microsoft.Extensions.Options;

namespace MaxChemical.Runtime.Core.Audit;

/// <summary>appsettings 的 "Audit" 节。</summary>
public sealed class AuditOptions
{
    public const string Section = "Audit";

    /// <summary>审计记录放在这个文件夹，每月一个文件（YYYY-MM.jsonl），一行一条。</summary>
    public string Folder { get; set; } = "State/audit";
}

/// <summary>要记的一条（Seq、指纹由 AuditLog 补上）。</summary>
public sealed record AuditWrite(
    AuditUserDto User,
    string Terminal,
    string? Ip,
    string Action,
    string? Target = null,
    string? Reason = null,
    string? Change = null,
    AuditSignatureDto? Signature = null,
    bool Ok = true,
    string? Why = null);

/// <summary>
/// 审计记录（架构 4.10）：只追加，一行一条 JSON，每条带上一条的指纹：
/// Hash = SHA-256(PrevHash + 这条记录去掉 Hash 以后的 JSON)。中间删一条、改一个字，从那条起都对不上（GET /audit/verify）。
/// 写是排队的（一次一条）；写不下只记日志，不影响流程和别的操作。
/// </summary>
public sealed class AuditLog
{
    public const string System = "系统";
    public const string Field = "现场工作站";
    public static readonly AuditUserDto SystemUser = new(null, System);

    internal static readonly JsonSerializerOptions Json = new()
    {
        PropertyNamingPolicy = JsonNamingPolicy.CamelCase,
        Encoder = JavaScriptEncoder.UnsafeRelaxedJsonEscaping,
        Converters = { new JsonStringEnumConverter() },
        DefaultIgnoreCondition = JsonIgnoreCondition.Never,
    };

    private readonly object _lock = new();
    private readonly TimeProvider _time;
    private readonly IOptionsMonitor<AuditOptions> _options;
    private readonly ILogger<AuditLog> _logger;
    private long _seq = -1;
    private string _lastHash = "";

    public AuditLog(TimeProvider time, IOptionsMonitor<AuditOptions> options, ILogger<AuditLog> logger)
    {
        _time = time;
        _options = options;
        _logger = logger;
    }

    public event EventHandler<AuditEntryDto>? Written;

    public string Folder
    {
        get
        {
            var f = _options.CurrentValue.Folder;
            return Path.IsPathRooted(f) ? f : Path.Combine(AppContext.BaseDirectory, f);
        }
    }

    /// <summary>记一条。不会抛异常。</summary>
    public AuditEntryDto? Write(AuditWrite w)
    {
        try
        {
            AuditEntryDto entry;
            lock (_lock)
            {
                if (_seq < 0) LoadTail();
                var at = _time.GetLocalNow();
                var result = w.Ok ? "做了" : "没让做：" + (string.IsNullOrWhiteSpace(w.Why) ? "没说原因" : w.Why.Trim());
                entry = new AuditEntryDto(_seq + 1, at, w.User, w.Terminal, w.Ip, w.Action, Trim(w.Target), Trim(w.Reason), Trim(w.Change), w.Signature,
                    w.Ok, result, _lastHash, "");
                entry = entry with { Hash = HashOf(entry) };
                var path = Path.Combine(Folder, at.ToString("yyyy-MM", CultureInfo.InvariantCulture) + ".jsonl");
                Directory.CreateDirectory(Folder);
                using (var fs = new FileStream(path, FileMode.Append, FileAccess.Write, FileShare.Read))
                using (var sw = new StreamWriter(fs, new UTF8Encoding(false)))
                {
                    sw.Write(JsonSerializer.Serialize(entry, Json));
                    sw.Write('\n');
                    sw.Flush();
                    fs.Flush(true);
                }
                _seq = entry.Seq;
                _lastHash = entry.Hash;
            }
            try { Written?.Invoke(this, entry); } catch (Exception ex) { _logger.LogError(ex, "审计记录的订阅方出错"); }
            return entry;
        }
        catch (Exception ex)
        {
            _logger.LogError(ex, "审计记录写不进去：{User} {Action} {Target}", w.User.Name, w.Action, w.Target);
            return null;
        }
    }

    private static string? Trim(string? s)
    {
        if (string.IsNullOrWhiteSpace(s)) return null;
        s = s.Trim();
        return s.Length > 500 ? s[..500] + "…" : s;
    }

    /// <summary>指纹：SHA-256(PrevHash + 去掉 Hash 的这条记录的 JSON)，小写十六进制。</summary>
    public static string HashOf(AuditEntryDto e)
    {
        var canonical = JsonSerializer.Serialize(e with { Hash = "" }, Json);
        var bytes = SHA256.HashData(Encoding.UTF8.GetBytes(e.PrevHash + canonical));
        return Convert.ToHexString(bytes).ToLowerInvariant();
    }

    private IEnumerable<string> Files()
        => Directory.Exists(Folder)
            ? Directory.GetFiles(Folder, "*.jsonl").OrderBy(f => Path.GetFileName(f), StringComparer.Ordinal)
            : Enumerable.Empty<string>();

    private void LoadTail()
    {
        _seq = 0;
        _lastHash = "";
        foreach (var file in Files().Reverse())
        {
            var lines = File.ReadAllLines(file);
            for (var i = lines.Length - 1; i >= 0; i--)
            {
                if (string.IsNullOrWhiteSpace(lines[i])) continue;
                try
                {
                    var e = JsonSerializer.Deserialize<AuditEntryDto>(lines[i], Json);
                    if (e == null) continue;
                    _seq = e.Seq;
                    _lastHash = e.Hash;
                    return;
                }
                catch (JsonException)
                {
                    _logger.LogError("审计记录 {File} 第 {Line} 行读不了，接在它前面一条后面继续记", file, i + 1);
                }
            }
        }
    }

    /// <summary>全部记录，旧的在前。读不了的行跳过（校验时会报出来）。</summary>
    public IEnumerable<AuditEntryDto> ReadAll(DateTimeOffset? from = null, DateTimeOffset? to = null)
    {
        List<string> files;
        lock (_lock) files = Files().ToList();
        foreach (var file in files)
        {
            var month = Path.GetFileNameWithoutExtension(file);
            if (from is { } f && string.CompareOrdinal(month, f.ToString("yyyy-MM", CultureInfo.InvariantCulture)) < 0) continue;
            if (to is { } t && string.CompareOrdinal(month, t.ToString("yyyy-MM", CultureInfo.InvariantCulture)) > 0) continue;
            string[] lines;
            lock (_lock) lines = File.ReadAllLines(file);
            foreach (var line in lines)
            {
                if (string.IsNullOrWhiteSpace(line)) continue;
                AuditEntryDto? e;
                try { e = JsonSerializer.Deserialize<AuditEntryDto>(line, Json); }
                catch (JsonException) { continue; }
                if (e == null) continue;
                if (from is { } ff && e.At < ff) continue;
                if (to is { } tt && e.At > tt) continue;
                yield return e;
            }
        }
    }

    public sealed record Query(
        DateTimeOffset? From = null, DateTimeOffset? To = null, string? User = null, string? Action = null,
        string? Terminal = null, bool SignedOnly = false, string? Q = null);

    public IReadOnlyList<AuditEntryDto> Find(Query q)
    {
        bool Has(string? text, string? part) => text != null && text.Contains(part!, StringComparison.OrdinalIgnoreCase);
        var list = ReadAll(q.From, q.To).Where(e =>
                (string.IsNullOrWhiteSpace(q.User) || e.User.Id == q.User || Has(e.User.Name, q.User))
                && (string.IsNullOrWhiteSpace(q.Action) || Has(e.Action, q.Action))
                && (string.IsNullOrWhiteSpace(q.Terminal) || Has(e.Terminal, q.Terminal) || Has(e.Ip, q.Terminal))
                && (!q.SignedOnly || e.Signature != null)
                && (string.IsNullOrWhiteSpace(q.Q) || Has(e.User.Name, q.Q) || Has(e.Action, q.Q) || Has(e.Target, q.Q) || Has(e.Reason, q.Q) || Has(e.Change, q.Q) || Has(e.Result, q.Q)))
            .ToList();
        list.Reverse();
        return list;
    }

    public AuditPageDto Page(Query q, int offset, int limit)
    {
        var all = Find(q);
        offset = Math.Max(0, offset);
        limit = Math.Clamp(limit, 1, 1000);
        return new AuditPageDto(all.Count, offset, limit, all.Skip(offset).Take(limit).ToList());
    }

    /// <summary>从头重算一遍：每条的 Hash 对不对、PrevHash 是不是上一条的 Hash、序号有没有断。</summary>
    public AuditVerifyDto Verify()
    {
        var now = _time.GetLocalNow();
        long count = 0;
        long expectSeq = 1;
        var prev = "";
        List<string> files;
        lock (_lock) files = Files().ToList();
        foreach (var file in files)
        {
            string[] lines;
            lock (_lock) lines = File.ReadAllLines(file);
            for (var i = 0; i < lines.Length; i++)
            {
                if (string.IsNullOrWhiteSpace(lines[i])) continue;
                AuditEntryDto? e;
                try { e = JsonSerializer.Deserialize<AuditEntryDto>(lines[i], Json); }
                catch (JsonException) { e = null; }
                if (e == null)
                    return new AuditVerifyDto(false, count, now, expectSeq, $"{Path.GetFileName(file)} 第 {i + 1} 行读不了");
                if (e.Seq != expectSeq)
                    return new AuditVerifyDto(false, count, now, expectSeq, $"第 {expectSeq} 条不见了（下一条是第 {e.Seq} 条）");
                if (e.PrevHash != prev)
                    return new AuditVerifyDto(false, count, now, e.Seq, $"第 {e.Seq} 条和前一条接不上（前面有记录被删或被改过）");
                if (HashOf(e) != e.Hash)
                    return new AuditVerifyDto(false, count, now, e.Seq, $"第 {e.Seq} 条被改过");
                prev = e.Hash;
                expectSeq++;
                count++;
            }
        }
        return new AuditVerifyDto(true, count, now, null, null);
    }

    /// <summary>导出 CSV（UTF-8 带 BOM，Excel 直接打开不乱码），带指纹列，可以拿去另外核对。</summary>
    public string Csv(IEnumerable<AuditEntryDto> entries)
    {
        var sb = new StringBuilder();
        sb.Append('﻿');
        sb.AppendLine("序号,时间,谁,工号/账号,在哪,IP,做了什么,对象,原因,改了什么,签名,结果,上一条指纹,指纹");
        foreach (var e in entries)
        {
            string sign = e.Signature == null ? "" : e.Signature.Signer + " · " + MeaningText(e.Signature.Meaning);
            var cells = new[]
            {
                e.Seq.ToString(CultureInfo.InvariantCulture), e.At.ToString("yyyy-MM-dd HH:mm:ss zzz", CultureInfo.InvariantCulture),
                e.User.Name, e.User.Id ?? "", e.Terminal, e.Ip ?? "", e.Action, e.Target ?? "", e.Reason ?? "", e.Change ?? "",
                sign, e.Result, e.PrevHash, e.Hash,
            };
            sb.AppendLine(string.Join(',', cells.Select(CsvCell)));
        }
        return sb.ToString();
    }

    public static string MeaningText(SignatureMeaning m) => m switch
    {
        SignatureMeaning.Review => "我审核过",
        SignatureMeaning.Approve => "我批准",
        _ => "我执行这个操作",
    };

    private static string CsvCell(string s)
    {
        // 防止 Excel 把 = + - @ 开头的当公式
        if (s.Length > 0 && "=+-@".Contains(s[0])) s = "'" + s;
        return s.IndexOfAny(new[] { ',', '"', '\n', '\r' }) >= 0 ? "\"" + s.Replace("\"", "\"\"") + "\"" : s;
    }
}
