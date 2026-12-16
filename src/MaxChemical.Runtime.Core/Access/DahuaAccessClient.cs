using System.Globalization;
using System.Net;
using System.Text;
using System.Text.Json;

namespace MaxChemical.Runtime.Core.Access;

/// <summary>
/// 大华人脸门禁一体机（DH-ASI31A 这类）的 HTTP CGI：Digest 认证，人 / 卡 / 人脸用 JSON 下发，实时记录是一条不断开的长连接。
///
/// ⚠ 大华门禁的接口文档不公开。这里的接口名、字段名、方式和错误的编码是大华门禁 CGI 常见的写法，
/// 还没在实机上验证过；和这台机器对不上时只改这个文件（docs/architecture/门禁.md 里列了要用实机核对的每一项）。
/// 只走 HTTP（局域网里），没有做 HTTPS；密码不写日志。
/// </summary>
public sealed class DahuaAccessClient : IAccessDeviceClient
{
    private readonly AccessEndpoint _e;
    private readonly TimeProvider _time;
    private readonly HttpClient _http;
    private readonly HttpClient _stream;

    public DahuaAccessClient(AccessEndpoint endpoint, TimeProvider time)
    {
        _e = endpoint;
        _time = time;
        _http = New(TimeSpan.FromSeconds(15));
        _stream = New(Timeout.InfiniteTimeSpan);
    }

    private HttpClient New(TimeSpan timeout)
    {
        var root = new Uri($"http://{_e.Host}:{_e.Port}/");
        var cache = new CredentialCache { { root, "Digest", new NetworkCredential(_e.UserName, _e.Password) } };
        var handler = new SocketsHttpHandler { Credentials = cache, PreAuthenticate = true, UseProxy = false, ConnectTimeout = TimeSpan.FromSeconds(8), PooledConnectionLifetime = TimeSpan.FromMinutes(5) };
        return new HttpClient(handler) { BaseAddress = root, Timeout = timeout };
    }

    // ───────────── 请求 ─────────────

    private async Task<string> GetAsync(string path, CancellationToken ct)
    {
        using var res = await _http.GetAsync(path, ct);
        return await ReadAsync(res, ct);
    }

    private async Task<string> PostAsync(string path, object body, CancellationToken ct)
    {
        using var content = new StringContent(JsonSerializer.Serialize(body), Encoding.UTF8, "application/json");
        using var res = await _http.PostAsync(path, content, ct);
        return await ReadAsync(res, ct);
    }

    private static async Task<string> ReadAsync(HttpResponseMessage res, CancellationToken ct)
    {
        var text = await res.Content.ReadAsStringAsync(ct);
        if (res.StatusCode == HttpStatusCode.Unauthorized) throw new AccessDeviceException("门禁不认这个接口账号或密码");
        if (!res.IsSuccessStatusCode || text.TrimStart().StartsWith("Error", StringComparison.OrdinalIgnoreCase))
            throw new AccessDeviceException($"门禁说不行（HTTP {(int)res.StatusCode}）：{Cut(text)}");
        return text;
    }

    private static string Cut(string s)
    {
        s = s.Replace('\r', ' ').Replace('\n', ' ').Trim();
        return s.Length == 0 ? "没有说原因" : s.Length > 200 ? s[..200] + "…" : s;
    }

    internal static Dictionary<string, string> KeyValues(string text)
    {
        var d = new Dictionary<string, string>(StringComparer.OrdinalIgnoreCase);
        foreach (var line in text.Split('\n'))
        {
            var i = line.IndexOf('=');
            if (i > 0) d[line[..i].Trim()] = line[(i + 1)..].Trim();
        }
        return d;
    }

    // ───────────── 设备信息 ─────────────

    public async Task<AccessDeviceInfo> GetInfoAsync(CancellationToken ct)
    {
        var info = KeyValues(await GetAsync("cgi-bin/magicBox.cgi?action=getSystemInfo", ct));
        string? version = null;
        try { version = KeyValues(await GetAsync("cgi-bin/magicBox.cgi?action=getSoftwareVersion", ct)).GetValueOrDefault("version"); }
        catch (Exception ex) when (ex is AccessDeviceException or HttpRequestException) { /* 版本读不到不算连不上 */ }
        return new AccessDeviceInfo(info.GetValueOrDefault("deviceType") ?? info.GetValueOrDefault("updateSerial"), info.GetValueOrDefault("serialNumber"), version);
    }

    // ───────────── 人、卡、人脸 ─────────────

    private static string Stamp(DateTimeOffset t) => t.ToLocalTime().ToString("yyyy-MM-dd HH:mm:ss", CultureInfo.InvariantCulture);

    public async Task UpsertUserAsync(AccessUserSpec u, CancellationToken ct)
    {
        var body = new
        {
            UserList = new[]
            {
                new
                {
                    UserID = u.UserId, UserName = u.Name, UserType = 0, Authority = 2, Doors = new[] { 0 }, TimeSections = new[] { 255 },
                    ValidFrom = Stamp(u.ValidFrom ?? new DateTimeOffset(2000, 1, 1, 0, 0, 0, TimeSpan.Zero).ToLocalTime()),
                    ValidTo = Stamp(u.ValidTo ?? new DateTimeOffset(2037, 12, 31, 23, 59, 59, _time.LocalTimeZone.BaseUtcOffset)),
                },
            },
        };
        try { await PostAsync("cgi-bin/AccessUser.cgi?action=insertMulti", body, ct); }
        catch (AccessDeviceException first)
        {
            // 已经有这个人：改
            try { await PostAsync("cgi-bin/AccessUser.cgi?action=updateMulti", body, ct); }
            catch (AccessDeviceException) { throw first; }
        }
    }

    public async Task RemoveUserAsync(string userId, CancellationToken ct)
        => await GetAsync("cgi-bin/AccessUser.cgi?action=removeMulti&UserIDList[0]=" + Uri.EscapeDataString(userId), ct);

    public async Task InsertCardsAsync(string userId, IReadOnlyList<string> cards, CancellationToken ct)
    {
        if (cards.Count == 0) return;
        await PostAsync("cgi-bin/AccessCard.cgi?action=insertMulti",
            new { CardList = cards.Select(c => new { UserID = userId, CardNo = c, CardType = 0, CardStatus = 0 }).ToArray() }, ct);
    }

    public async Task RemoveCardsAsync(IReadOnlyList<string> cards, CancellationToken ct)
    {
        if (cards.Count == 0) return;
        var q = string.Join("&", cards.Select((c, i) => $"CardNoList[{i}]={Uri.EscapeDataString(c)}"));
        await GetAsync("cgi-bin/AccessCard.cgi?action=removeMulti&" + q, ct);
    }

    public async Task SetFaceAsync(string userId, byte[] jpeg, CancellationToken ct)
    {
        var body = new { FaceList = new[] { new { UserID = userId, PhotoData = new[] { Convert.ToBase64String(jpeg) } } } };
        try { await PostAsync("cgi-bin/AccessFace.cgi?action=insertMulti", body, ct); }
        catch (AccessDeviceException first)
        {
            try { await PostAsync("cgi-bin/AccessFace.cgi?action=updateMulti", body, ct); }
            catch (AccessDeviceException) { throw new AccessDeviceException("门禁没收这张照片（可能是脸不清楚、太大或者不是正脸）。" + first.Message); }
        }
    }

    public async Task RemoveFaceAsync(string userId, CancellationToken ct)
        => await GetAsync("cgi-bin/AccessFace.cgi?action=removeMulti&UserIDList[0]=" + Uri.EscapeDataString(userId), ct);

    public async Task<IReadOnlyList<string>?> ListUserIdsAsync(CancellationToken ct)
    {
        try
        {
            using var start = JsonDocument.Parse(await GetAsync("cgi-bin/AccessUser.cgi?action=startFind", ct));
            var token = start.RootElement.GetProperty("Token").GetRawText().Trim('"');
            var total = start.RootElement.TryGetProperty("Total", out var t) && t.TryGetInt32(out var n) ? n : 0;
            var ids = new List<string>();
            try
            {
                for (var offset = 0; offset < total; offset += 50)
                {
                    using var page = JsonDocument.Parse(await GetAsync($"cgi-bin/AccessUser.cgi?action=doFind&Token={token}&Offset={offset}&Count=50", ct));
                    if (!page.RootElement.TryGetProperty("Info", out var info) || info.ValueKind != JsonValueKind.Array || info.GetArrayLength() == 0) break;
                    foreach (var u in info.EnumerateArray())
                        if (u.TryGetProperty("UserID", out var id) && id.GetString() is { Length: > 0 } s) ids.Add(s);
                }
            }
            finally
            {
                try { await GetAsync($"cgi-bin/AccessUser.cgi?action=stopFind&Token={token}", ct); }
                catch (Exception ex) when (ex is AccessDeviceException or HttpRequestException) { }
            }
            return ids;
        }
        catch (Exception ex) when (ex is AccessDeviceException or JsonException or KeyNotFoundException or InvalidOperationException)
        {
            return null;   // 这台门禁不支持这样查：全量同步时只下发、不删门禁上多出来的人
        }
    }

    // ───────────── 记录 ─────────────

    public async Task ListenAsync(Action connected, Action<AccessEvent> onEvent, CancellationToken ct)
    {
        using var req = new HttpRequestMessage(HttpMethod.Get, "cgi-bin/eventManager.cgi?action=attach&codes=[AccessControl]&heartbeat=5");
        using var res = await _stream.SendAsync(req, HttpCompletionOption.ResponseHeadersRead, ct);
        if (res.StatusCode == HttpStatusCode.Unauthorized) throw new AccessDeviceException("门禁不认这个接口账号或密码");
        if (!res.IsSuccessStatusCode) throw new AccessDeviceException($"门禁不给订阅记录（HTTP {(int)res.StatusCode}）");
        connected();
        await using var body = await res.Content.ReadAsStreamAsync(ct);
        var scanner = new EventScanner();
        var buf = new byte[8192];
        var decoder = Encoding.UTF8.GetDecoder();
        var chars = new char[8192];
        while (true)
        {
            // 门禁每 5 秒发一次心跳；40 秒什么都没收到就当断了
            using var idle = CancellationTokenSource.CreateLinkedTokenSource(ct);
            idle.CancelAfter(TimeSpan.FromSeconds(40));
            int n;
            try { n = await body.ReadAsync(buf, idle.Token); }
            catch (OperationCanceledException) when (!ct.IsCancellationRequested) { throw new AccessDeviceException("40 秒没收到门禁的心跳，连接断了"); }
            if (n == 0) throw new AccessDeviceException("门禁把连接关了");
            var c = decoder.GetChars(buf, 0, n, chars, 0);
            foreach (var json in scanner.Feed(new string(chars, 0, c)))
                if (ToEvent(json, _time) is { } e) onEvent(e);
        }
    }

    /// <summary>从长连接的字里把一条条 AccessControl 记录的 JSON 挑出来（一条记录可能分几次到）。</summary>
    internal sealed class EventScanner
    {
        private const string Mark = "Code=AccessControl";
        private readonly StringBuilder _buf = new();

        public IEnumerable<JsonElement> Feed(string text)
        {
            _buf.Append(text);
            while (true)
            {
                var s = _buf.ToString();
                var i = s.IndexOf(Mark, StringComparison.Ordinal);
                if (i < 0)
                {
                    if (s.Length > Mark.Length) _buf.Remove(0, s.Length - Mark.Length);   // 心跳、分隔行：丢掉，留一点尾巴防止标记被切开
                    yield break;
                }
                var j = s.IndexOf("data=", i, StringComparison.Ordinal);
                var open = j < 0 ? -1 : s.IndexOf('{', j);
                if (open < 0)
                {
                    if (s.Length - i > 400) { _buf.Remove(0, i + Mark.Length); continue; }   // 这条没有带数据
                    yield break;
                }
                var close = Match(s, open);
                if (close < 0)
                {
                    if (s.Length - i > 1_000_000) { _buf.Remove(0, i + Mark.Length); continue; }
                    yield break;
                }
                _buf.Remove(0, close + 1);
                JsonElement? el = null;
                try
                {
                    using var doc = JsonDocument.Parse(s.Substring(open, close - open + 1));
                    el = doc.RootElement.Clone();
                }
                catch (JsonException) { /* 不是 JSON：跳过这条 */ }
                if (el is { } e) yield return e;
            }
        }

        private static int Match(string s, int open)
        {
            var depth = 0;
            var inString = false;
            for (var k = open; k < s.Length; k++)
            {
                var ch = s[k];
                if (inString)
                {
                    if (ch == '\\') k++;
                    else if (ch == '"') inString = false;
                    continue;
                }
                if (ch == '"') inString = true;
                else if (ch == '{') depth++;
                else if (ch == '}' && --depth == 0) return k;
            }
            return -1;
        }
    }

    private static string? Str(JsonElement e, string name)
        => e.TryGetProperty(name, out var v) ? v.ValueKind == JsonValueKind.String ? v.GetString() : v.ValueKind == JsonValueKind.Number ? v.GetRawText() : null : null;

    private static long? Num(JsonElement e, string name)
        => e.TryGetProperty(name, out var v) ? v.ValueKind == JsonValueKind.Number && v.TryGetInt64(out var n) ? n : long.TryParse(v.ValueKind == JsonValueKind.String ? v.GetString() : null, out var m) ? m : null : null;

    internal static AccessEvent? ToEvent(JsonElement e, TimeProvider time)
    {
        var card = Str(e, "CardNo");
        var user = Str(e, "UserID");
        var at = (Num(e, "UTC") ?? Num(e, "CreateTime")) is { } sec and > 0 ? DateTimeOffset.FromUnixTimeSeconds(sec).ToOffset(time.LocalTimeZone.GetUtcOffset(DateTimeOffset.FromUnixTimeSeconds(sec))) : time.GetLocalNow();
        return Build(user, card, Num(e, "Method"), Num(e, "Status"), Num(e, "ErrorCode"), Num(e, "Door"), at);
    }

    private static AccessEvent Build(string? user, string? card, long? method, long? status, long? error, long? door, DateTimeOffset at)
    {
        var ok = status == 1;
        return new AccessEvent(string.IsNullOrWhiteSpace(user) ? null : user!.Trim(), string.IsNullOrWhiteSpace(card) ? null : card!.Trim(),
            MethodName(method), ok, ok ? null : error is { } c and not 0 ? $"门禁没开门（错误码 0x{c:X2}）" : "门禁没开门", (int)(door ?? 0), at);
    }

    /// <summary>开门方式的编码（大华门禁记录里常见的；没在这台机器上核对过，不认识的原样写编号）。</summary>
    internal static string MethodName(long? m) => m switch
    {
        0 => "密码",
        1 => "卡",
        2 => "卡 + 密码",
        3 => "密码 + 卡",
        4 => "远程",
        5 => "出门按钮",
        6 => "指纹",
        15 => "人脸",
        null => "不知道",
        _ => $"方式 {m}",
    };

    public async Task<IReadOnlyList<AccessEvent>> FindRecordsAsync(DateTimeOffset from, DateTimeOffset to, CancellationToken ct)
    {
        var text = await GetAsync($"cgi-bin/recordFinder.cgi?action=find&name=AccessControlCardRec&StartTime={from.ToUnixTimeSeconds()}&EndTime={to.ToUnixTimeSeconds()}&count=1000", ct);
        return ParseRecords(text, _time);
    }

    /// <summary>recordFinder 的回答：一行一个「records[0].CardNo=…」。</summary>
    internal static IReadOnlyList<AccessEvent> ParseRecords(string text, TimeProvider time)
    {
        var rows = new SortedDictionary<int, Dictionary<string, string>>();
        foreach (var (k, v) in KeyValues(text))
        {
            if (!k.StartsWith("records[", StringComparison.OrdinalIgnoreCase)) continue;
            var close = k.IndexOf(']');
            if (close < 0 || !int.TryParse(k.AsSpan(8, close - 8), out var idx) || close + 2 > k.Length) continue;
            if (!rows.TryGetValue(idx, out var row)) rows[idx] = row = new Dictionary<string, string>(StringComparer.OrdinalIgnoreCase);
            row[k[(close + 2)..]] = v;
        }
        var list = new List<AccessEvent>();
        foreach (var r in rows.Values)
        {
            long? N(string name) => r.TryGetValue(name, out var s) && long.TryParse(s, out var n) ? n : null;
            if (N("CreateTime") is not { } sec || sec <= 0) continue;
            var utc = DateTimeOffset.FromUnixTimeSeconds(sec);
            list.Add(Build(r.GetValueOrDefault("UserID"), r.GetValueOrDefault("CardNo"), N("Method"), N("Status"), N("ErrorCode"), N("Door"), utc.ToOffset(time.LocalTimeZone.GetUtcOffset(utc))));
        }
        return list;
    }
}
