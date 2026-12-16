using System.Security.Cryptography;
using System.Text;
using System.Text.Json;
using System.Text.RegularExpressions;
using MaxChemical.Contracts;
using MaxChemical.Runtime.Core.Assistant;
using MaxChemical.Runtime.Core.Flows;
using Microsoft.Extensions.Hosting;
using Microsoft.Extensions.Logging;
using Microsoft.Extensions.Options;

namespace MaxChemical.Runtime.Core.Access;

public sealed class AccessOptions
{
    public const string Section = "Access";
    public string File { get; set; } = "State/access.json";
    public string RecordsFile { get; set; } = "State/access-records.jsonl";
    public string FacesFolder { get; set; } = "State/access-faces";
    /// <summary>没同步上的隔多久再试（秒）。</summary>
    public int RetrySeconds { get; set; } = 60;
    /// <summary>第一次连上一台门禁时往回补几天的记录。</summary>
    public int BackfillDays { get; set; } = 7;
    public int MaxCards { get; set; } = 5;
    /// <summary>人脸照片最大多少字节（界面先压到 100 KB 以内）。</summary>
    public int MaxFaceBytes { get; set; } = 200 * 1024;
    /// <summary>读卡等多久（秒）。</summary>
    public int ReadCardSeconds { get; set; } = 30;
    /// <summary>连着的时候每隔几秒再去门禁上查一遍新记录：长连接漏报、或者这台门禁不往长连接里报时，记录也不会等到重连才来。0 = 不查。</summary>
    public int PollSeconds { get; set; } = 10;
}

/// <summary>
/// 门禁接入：把人、卡、人脸下发到人脸门禁一体机，收进出记录。设备通信都在 IAccessDeviceClient 后面（大华 CGI / 模拟门禁）。
///
/// 人以平台账号为准：门禁上的人员编号 = 工号，名字取账号的名字；这里只多存卡号、人脸、有效期、让不让开门（State/access.json）。
/// 门禁上该不该有一个人 = 允许开门 + 账号没停用 + 有卡或人脸；不该有的从门禁上把卡、人脸、人都删掉（账号停用时自动删）。
/// 每个人在每台门禁上记着「上次下发成的是什么」，和现在该有的不一样就是待同步；后台隔一会儿重试，门禁没连上的先等着。
/// 进出记录：一直连着门禁收实时记录，启动和断线重连后按时间段补拉，按（门禁、时间、卡、人、方式、结果）去重，
/// 追加写进 State/access-records.jsonl。
/// 接口密码、人脸照片加密存（ISecretProtector），不写日志，接口不往外给。
/// </summary>
public sealed class AccessService : BackgroundService
{
    private readonly IAccessClientFactory _factory;
    private readonly FakeAccessDevices _fakes;
    private readonly ISecretProtector _secrets;
    private readonly TimeProvider _time;
    private readonly IOptionsMonitor<AccessOptions> _options;
    private readonly ILogger<AccessService> _logger;

    private readonly object _gate = new();
    private Data? _data;
    private readonly Dictionary<string, Rt> _rt = new(StringComparer.Ordinal);
    private List<AccessRecordDto>? _records;
    private readonly HashSet<string> _recordIds = new(StringComparer.Ordinal);
    private readonly SemaphoreSlim _kick = new(0, int.MaxValue);
    private CancellationToken _stopping;
    private bool _running;

    public AccessService(IAccessClientFactory factory, FakeAccessDevices fakes, ISecretProtector secrets, TimeProvider time, IOptionsMonitor<AccessOptions> options, ILogger<AccessService> logger)
    {
        _factory = factory;
        _fakes = fakes;
        _secrets = secrets;
        _time = time;
        _options = options;
        _logger = logger;
    }

    /// <summary>平台的账号（Runtime 启动时接上账号服务）。</summary>
    public Func<IReadOnlyList<UserDto>> Accounts { get; set; } = () => Array.Empty<UserDto>();

    /// <summary>收到一条新的进出记录（最近 5 分钟里的才发，补拉回来的旧记录不发）。</summary>
    public event Action<AccessRecordDto>? RecordAdded;
    /// <summary>门禁连上 / 断了、同步情况变了。</summary>
    public event Action? Changed;

    private AccessOptions O => _options.CurrentValue;

    // ───────────── 存的东西 ─────────────

    private sealed class Data
    {
        public List<Dev> Devices { get; set; } = new();
        public List<Man> People { get; set; } = new();
    }

    private sealed class Dev
    {
        public string Id { get; set; } = "";
        public string Name { get; set; } = "";
        public string Host { get; set; } = "";
        public int Port { get; set; } = 80;
        public string UserName { get; set; } = "admin";
        public string? Password { get; set; }   // 加密
        public bool Simulated { get; set; }
        public bool Enabled { get; set; } = true;
        public DateTimeOffset? LastRecordAt { get; set; }
        public string? Model { get; set; }
        public string? Serial { get; set; }
        public string? UpdatedBy { get; set; }
        public DateTimeOffset? UpdatedAt { get; set; }
    }

    private sealed class Man
    {
        public string UserId { get; set; } = "";
        public List<string> Cards { get; set; } = new();
        public string? FaceHash { get; set; }
        public DateTimeOffset? FaceAt { get; set; }
        public string? FaceBy { get; set; }
        /// <summary>谁在什么时候勾的「本人已经书面同意录入人脸」。</summary>
        public string? ConsentBy { get; set; }
        public DateTimeOffset? ConsentAt { get; set; }
        public DateTimeOffset? ValidFrom { get; set; }
        public DateTimeOffset? ValidTo { get; set; }
        public bool Allowed { get; set; } = true;
        public Dictionary<string, Pushed> Devices { get; set; } = new();
    }

    /// <summary>上次在一台门禁上下发成的样子。</summary>
    private sealed class Pushed
    {
        public string? Id { get; set; }
        public List<string> Cards { get; set; } = new();
        public string? FaceHash { get; set; }
        public string Sig { get; set; } = None;
        public string? Error { get; set; }
        public DateTimeOffset? At { get; set; }
    }

    /// <summary>一台门禁现在的情况（不存盘）。</summary>
    private sealed class Rt
    {
        public string State = "Offline";
        public string? Text = "还没连";
        public CancellationTokenSource? Cts;
        public readonly SemaphoreSlim Lane = new(1, 1);
        public readonly List<TaskCompletionSource<AccessEvent>> CardWaiters = new();
    }

    private sealed record Desired(string Id, string Name, DateTimeOffset? From, DateTimeOffset? To, IReadOnlyList<string> Cards, string? FaceHash)
    {
        public string Sig => $"{Id}|{Name}|{From?.ToUnixTimeSeconds()}|{To?.ToUnixTimeSeconds()}|{string.Join(",", Cards.OrderBy(c => c, StringComparer.Ordinal))}|{FaceHash}";
    }

    private const string None = "-";
    private static readonly JsonSerializerOptions Json = new(JsonSerializerDefaults.Web) { WriteIndented = true };
    private static readonly JsonSerializerOptions Line = new(JsonSerializerDefaults.Web);
    private static readonly Regex CardPattern = new("^[0-9A-Z]{4,32}$", RegexOptions.Compiled);

    private static string Full(string path) => Path.IsPathRooted(path) ? path : Path.Combine(AppContext.BaseDirectory, path);

    private Data Load()
    {
        if (_data != null) return _data;
        var path = Full(O.File);
        if (!File.Exists(path)) return _data = new Data();
        try
        {
            return _data = JsonSerializer.Deserialize<Data>(File.ReadAllText(path), Json) ?? new Data();
        }
        catch (Exception ex) when (ex is JsonException or IOException or UnauthorizedAccessException)
        {
            _logger.LogError(ex, "门禁设置读不了");
            throw FlowRuntimeException.Conflict("门禁设置文件读不了：" + ex.Message);
        }
    }

    private void Save()
    {
        var path = Full(O.File);
        try
        {
            Directory.CreateDirectory(Path.GetDirectoryName(path)!);
            var tmp = path + ".tmp";
            File.WriteAllText(tmp, JsonSerializer.Serialize(_data, Json));
            File.Move(tmp, path, overwrite: true);
        }
        catch (Exception ex) when (ex is IOException or UnauthorizedAccessException)
        {
            _data = null;
            throw FlowRuntimeException.Conflict("门禁设置存不进去：" + ex.Message);
        }
    }

    private Rt RtOf(string deviceId)
    {
        if (!_rt.TryGetValue(deviceId, out var r)) _rt[deviceId] = r = new Rt();
        return r;
    }

    private void RaiseChanged()
    {
        try { Changed?.Invoke(); }
        catch (Exception ex) { _logger.LogWarning(ex, "推门禁变化出错"); }
    }

    // ───────────── 账号 ─────────────

    private UserDto Account(string userId)
        => Accounts().FirstOrDefault(u => u.Id == userId) ?? throw FlowRuntimeException.NotFound("没有这个人");

    private static bool HasData(Man p) => p.Cards.Count > 0 || p.FaceHash != null;

    private static Desired? DesiredOf(Man p, UserDto? account)
        => account == null || account.Disabled || !p.Allowed || !HasData(p) ? null
            : new Desired(account.EmployeeNo, account.Name, p.ValidFrom, p.ValidTo, p.Cards.ToList(), p.FaceHash);

    private static string? WhyNot(Man? p, UserDto account)
        => account.Disabled ? "账号停用了" : p == null || !HasData(p) ? "还没有卡和人脸" : !p.Allowed ? "没让开门" : null;

    private AccessPersonDto ToDto(Man? p, UserDto account, Data d)
    {
        var desired = p == null ? null : DesiredOf(p, account);
        var sig = desired?.Sig ?? None;
        var sync = new List<AccessSyncDto>();
        foreach (var dev in d.Devices.Where(x => x.Enabled))
        {
            var pushed = p?.Devices.GetValueOrDefault(dev.Id);
            if (desired == null && pushed?.Id == null) continue;   // 门禁上没有、也不该有
            var state = (pushed?.Sig ?? None) == sig ? "Synced" : pushed?.Error != null ? "Failed" : "Pending";
            sync.Add(new AccessSyncDto(dev.Id, dev.Name, state, state == "Failed" ? pushed!.Error : state == "Pending" && RtOf(dev.Id).State != "Online" ? "门禁没连上，连上以后自动下发" : null, pushed?.At));
        }
        return new AccessPersonDto(account.Id, account.EmployeeNo, account.Name, p?.Cards.ToList() ?? new List<string>(), p?.FaceHash != null, p?.FaceAt, p?.FaceBy,
            p?.ValidFrom, p?.ValidTo, p?.Allowed ?? true, desired != null, WhyNot(p, account), sync);
    }

    // ───────────── 门禁设备 ─────────────

    private AccessDeviceDto ToDto(Dev d)
    {
        var r = RtOf(d.Id);
        return new AccessDeviceDto(d.Id, d.Name, d.Host, d.Port, d.UserName, d.Password != null, d.Simulated, d.Enabled,
            d.Enabled ? r.State : "Off", d.Enabled ? r.Text : "关着", d.LastRecordAt, d.Model, d.Serial, d.UpdatedBy, d.UpdatedAt);
    }

    public IReadOnlyList<AccessDeviceDto> Devices()
    {
        lock (_gate) return Load().Devices.Select(ToDto).ToList();
    }

    public AccessDeviceDto SaveDevice(SaveAccessDeviceRequest r, string by)
    {
        var name = (r.Name ?? "").Trim();
        if (name.Length == 0 || name.Length > 40) throw FlowRuntimeException.BadRequest("名字要填（最多 40 字）");
        var host = (r.Host ?? "").Trim();
        if (!r.Simulated && (host.Length == 0 || host.Length > 200 || host.Contains('/') || host.Contains(' ') || host.Contains(':')))
            throw FlowRuntimeException.BadRequest("填门禁的 IP 地址（比如 192.168.1.100，不带 http://）");
        var port = r.Port ?? 80;
        if (port is < 1 or > 65535) throw FlowRuntimeException.BadRequest("端口是 1–65535");
        var user = string.IsNullOrWhiteSpace(r.UserName) ? "admin" : r.UserName.Trim();
        if (user.Length > 60) throw FlowRuntimeException.BadRequest("接口账号太长了");
        if (r.Password is { Length: > 200 }) throw FlowRuntimeException.BadRequest("密码太长了");
        Dev dev;
        lock (_gate)
        {
            var d = Load();
            var old = r.Id == null ? null : d.Devices.FirstOrDefault(x => x.Id == r.Id) ?? throw FlowRuntimeException.NotFound("没有这台门禁（可能被别人删了）");
            if (old == null && d.Devices.Count >= 16) throw FlowRuntimeException.BadRequest("最多 16 台门禁");
            if (d.Devices.Any(x => x.Id != r.Id && string.Equals(x.Name, name, StringComparison.OrdinalIgnoreCase))) throw FlowRuntimeException.Conflict($"已经有叫「{name}」的门禁了");
            var password = string.IsNullOrEmpty(r.Password) ? old?.Password : _secrets.Protect(r.Password);
            if (!r.Simulated && password == null) throw FlowRuntimeException.BadRequest("要填接口账号的密码");
            dev = old ?? new Dev { Id = Guid.NewGuid().ToString("N")[..10] };
            // 换了地址 / 换成模拟的：是另一台设备，上面有什么不知道，全部重新下发
            var another = old != null && (old.Simulated != r.Simulated || !string.Equals(old.Host, host, StringComparison.OrdinalIgnoreCase) || old.Port != port);
            dev.Name = name;
            dev.Host = host;
            dev.Port = port;
            dev.UserName = user;
            dev.Password = password;
            dev.Simulated = r.Simulated;
            dev.Enabled = r.Enabled;
            dev.UpdatedBy = by;
            dev.UpdatedAt = _time.GetLocalNow();
            if (another)
            {
                dev.LastRecordAt = null;
                dev.Model = dev.Serial = null;
                foreach (var p in d.People) p.Devices.Remove(dev.Id);
            }
            if (old == null) d.Devices.Add(dev);
            Save();
        }
        Restart(dev.Id);
        RaiseChanged();
        lock (_gate) return ToDto(dev);
    }

    /// <summary>删掉一台门禁（平台不再管它；门禁里已经有的人、卡、人脸不动）。</summary>
    public AccessDeviceDto DeleteDevice(string id)
    {
        AccessDeviceDto dto;
        lock (_gate)
        {
            var d = Load();
            var dev = d.Devices.FirstOrDefault(x => x.Id == id) ?? throw FlowRuntimeException.NotFound("没有这台门禁");
            dto = ToDto(dev);
            d.Devices.Remove(dev);
            foreach (var p in d.People) p.Devices.Remove(id);
            Save();
            if (_rt.Remove(id, out var r)) r.Cts?.Cancel();
        }
        _fakes.Forget(id);
        RaiseChanged();
        return dto;
    }

    private AccessEndpoint EndpointOf(Dev d)
    {
        string password;
        try { password = d.Password == null ? "" : _secrets.Unprotect(d.Password); }
        catch (Exception ex) when (ex is CryptographicException or FormatException) { throw new AccessDeviceException("存着的接口密码解不开了（换过电脑或者恢复过备份）：到设置里重新填一次"); }
        return new AccessEndpoint(d.Id, d.Host, d.Port, d.UserName, password, d.Simulated);
    }

    private (Dev Dev, AccessEndpoint Endpoint, Rt Rt) Find(string deviceId)
    {
        lock (_gate)
        {
            var dev = Load().Devices.FirstOrDefault(x => x.Id == deviceId) ?? throw FlowRuntimeException.NotFound("没有这台门禁");
            return (dev, EndpointOf(dev), RtOf(deviceId));
        }
    }

    public async Task<AccessTestResultDto> TestAsync(string deviceId, CancellationToken ct)
    {
        Dev dev;
        AccessEndpoint ep;
        try { (dev, ep, _) = Find(deviceId); }
        catch (AccessDeviceException ex) { return new AccessTestResultDto(false, ex.Message, null, null, null); }
        try
        {
            var info = await _factory.Create(ep).GetInfoAsync(ct);
            lock (_gate)
            {
                dev.Model = info.Model;
                dev.Serial = info.Serial;
                Save();
            }
            return new AccessTestResultDto(true, "连上了", info.Model, info.Serial, info.Version);
        }
        catch (Exception ex) when (ex is not OperationCanceledException || !ct.IsCancellationRequested)
        {
            return new AccessTestResultDto(false, Explain(ex), null, null, null);
        }
    }

    private static string Explain(Exception ex) => ex switch
    {
        AccessDeviceException => ex.Message,
        FlowRuntimeException => ex.Message,
        HttpRequestException h => "连不上门禁：" + (h.InnerException?.Message ?? h.Message),
        OperationCanceledException => "门禁没回应（超时）",
        _ => "出错了：" + ex.Message,
    };

    // ───────────── 人 ─────────────

    public AccessPersonDto Person(string userId)
    {
        var account = Account(userId);
        lock (_gate)
        {
            var d = Load();
            return ToDto(d.People.FirstOrDefault(p => p.UserId == userId), account, d);
        }
    }

    /// <summary>每个人的门禁情况（用户管理的列表上标一下谁有卡、谁没同步上）。</summary>
    public IReadOnlyList<AccessPersonDto> People()
    {
        var accounts = Accounts();
        lock (_gate)
        {
            var d = Load();
            return accounts.Select(a => ToDto(d.People.FirstOrDefault(p => p.UserId == a.Id), a, d)).ToList();
        }
    }

    public static string NormalizeCard(string raw)
    {
        var c = new string((raw ?? "").Where(ch => !char.IsWhiteSpace(ch) && ch != '-' && ch != ':').ToArray()).ToUpperInvariant();
        if (!CardPattern.IsMatch(c)) throw FlowRuntimeException.BadRequest($"卡号「{(raw ?? "").Trim()}」不对：只能是 4–32 位的数字和字母");
        return c;
    }

    /// <summary>改一个人的卡、有效期、让不让开门，然后马上下发一次。</summary>
    public async Task<AccessPersonDto> SavePersonAsync(string userId, SaveAccessPersonRequest r, CancellationToken ct)
    {
        var account = Account(userId);
        var cards = (r.Cards ?? Array.Empty<string>()).Select(NormalizeCard).Distinct(StringComparer.Ordinal).ToList();
        if (cards.Count > O.MaxCards) throw FlowRuntimeException.BadRequest($"每个人最多 {O.MaxCards} 张卡");
        if (r.ValidFrom is { } f && r.ValidTo is { } t && f >= t) throw FlowRuntimeException.BadRequest("有效期的结束要晚于开始");
        var accounts = Accounts();
        lock (_gate)
        {
            var d = Load();
            foreach (var other in d.People.Where(p => p.UserId != userId))
                if (other.Cards.FirstOrDefault(cards.Contains) is { } taken)
                    throw FlowRuntimeException.Conflict($"卡 {taken} 已经是{accounts.FirstOrDefault(a => a.Id == other.UserId)?.Name ?? "别人"}的了，先从 TA 那里拿掉");
            var p = Own(d, userId);
            p.Cards = cards;
            p.ValidFrom = r.ValidFrom;
            p.ValidTo = r.ValidTo;
            p.Allowed = r.Allowed;
            Save();
        }
        await SyncPersonAsync(userId, false, ct);
        return Person(account.Id);
    }

    private static Man Own(Data d, string userId)
    {
        var p = d.People.FirstOrDefault(x => x.UserId == userId);
        if (p == null) d.People.Add(p = new Man { UserId = userId });
        return p;
    }

    private string FacePath(string userId) => Path.Combine(Full(O.FacesFolder), userId + ".face");

    /// <summary>录入人脸：要勾「本人已经书面同意」。照片加密存着（重新同步、加新门禁时要用），然后下发。</summary>
    public async Task<AccessPersonDto> SaveFaceAsync(string userId, SaveAccessFaceRequest r, string by, CancellationToken ct)
    {
        Account(userId);
        if (!r.Consent) throw FlowRuntimeException.BadRequest("人脸是个人敏感信息：本人书面同意了才能录，先勾上「已获书面同意」");
        var text = r.Photo ?? "";
        var comma = text.StartsWith("data:", StringComparison.OrdinalIgnoreCase) ? text.IndexOf(',') : -1;
        if (comma >= 0) text = text[(comma + 1)..];
        byte[] jpeg;
        try { jpeg = Convert.FromBase64String(text); }
        catch (FormatException) { throw FlowRuntimeException.BadRequest("照片读不出来"); }
        if (jpeg.Length < 4 || jpeg[0] != 0xFF || jpeg[1] != 0xD8 || jpeg[2] != 0xFF) throw FlowRuntimeException.BadRequest("照片要是 JPG 的");
        if (jpeg.Length > O.MaxFaceBytes) throw FlowRuntimeException.BadRequest($"照片太大了（{jpeg.Length / 1024} KB）：门禁一般只收 100 KB 以内的");
        var now = _time.GetLocalNow();
        lock (_gate)
        {
            var d = Load();
            var p = Own(d, userId);
            try
            {
                Directory.CreateDirectory(Full(O.FacesFolder));
                File.WriteAllText(FacePath(userId), _secrets.Protect(Convert.ToBase64String(jpeg)));
            }
            catch (Exception ex) when (ex is IOException or UnauthorizedAccessException) { throw FlowRuntimeException.Conflict("照片存不进去：" + ex.Message); }
            p.FaceHash = Convert.ToHexString(SHA256.HashData(jpeg))[..16];
            p.FaceAt = now;
            p.FaceBy = by;
            p.ConsentAt = now;
            p.ConsentBy = by;
            Save();
        }
        await SyncPersonAsync(userId, false, ct);
        return Person(userId);
    }

    public async Task<AccessPersonDto> DeleteFaceAsync(string userId, CancellationToken ct)
    {
        Account(userId);
        lock (_gate)
        {
            var d = Load();
            if (d.People.FirstOrDefault(x => x.UserId == userId) is { } p)
            {
                DeleteFaceFile(userId);
                p.FaceHash = null;
                p.FaceAt = null;
                p.FaceBy = null;
                p.ConsentAt = null;
                p.ConsentBy = null;
                Save();
            }
        }
        await SyncPersonAsync(userId, false, ct);
        return Person(userId);
    }

    private void DeleteFaceFile(string userId)
    {
        try { File.Delete(FacePath(userId)); }
        catch (Exception ex) when (ex is IOException or UnauthorizedAccessException) { throw FlowRuntimeException.Conflict("照片删不掉：" + ex.Message); }
    }

    /// <summary>把一个人的门禁信息全清掉：平台上的卡、人脸照片删掉，门禁上的人、卡、人脸也删掉。</summary>
    public async Task<AccessPersonDto> ClearPersonAsync(string userId, CancellationToken ct)
    {
        Account(userId);
        lock (_gate)
        {
            var d = Load();
            if (d.People.FirstOrDefault(x => x.UserId == userId) is { } p)
            {
                DeleteFaceFile(userId);
                p.Cards = new List<string>();
                p.FaceHash = null;
                p.FaceAt = null;
                p.FaceBy = null;
                p.ConsentAt = null;
                p.ConsentBy = null;
                Save();
            }
        }
        await SyncPersonAsync(userId, false, ct);
        return Person(userId);
    }

    /// <summary>录过的人脸照片（JPG），给管理员在门禁框里看；没录过是 null。</summary>
    public byte[]? Face(string userId)
    {
        Account(userId);
        lock (_gate)
        {
            if (Load().People.FirstOrDefault(x => x.UserId == userId)?.FaceHash == null) return null;
        }
        try { return ReadFace(userId); }
        catch (AccessDeviceException ex) { throw FlowRuntimeException.Conflict(ex.Message); }
    }

    private byte[]? ReadFace(string userId)
    {
        var path = FacePath(userId);
        if (!File.Exists(path)) return null;
        try { return Convert.FromBase64String(_secrets.Unprotect(File.ReadAllText(path))); }
        catch (Exception ex) when (ex is CryptographicException or FormatException or IOException) { throw new AccessDeviceException("存着的人脸照片读不出来了（换过电脑或者恢复过备份）：重新录一次"); }
    }

    // ───────────── 下发 ─────────────

    /// <summary>把一个人下发到每台开着的门禁。force：不管上次下发成什么样，卡和人脸都重新下发一遍。</summary>
    public async Task SyncPersonAsync(string userId, bool force, CancellationToken ct)
    {
        List<string> devices;
        lock (_gate) devices = Load().Devices.Where(d => d.Enabled).Select(d => d.Id).ToList();
        await Task.WhenAll(devices.Select(id => SyncOneAsync(userId, id, force, ct)));
        RaiseChanged();
    }

    /// <summary>返回 true 下发成了（或者本来就一样）。</summary>
    private async Task<bool> SyncOneAsync(string userId, string deviceId, bool force, CancellationToken ct)
    {
        Rt rt;
        lock (_gate) rt = RtOf(deviceId);
        await rt.Lane.WaitAsync(ct);
        try
        {
            Desired? desired;
            Pushed pushed;
            AccessEndpoint ep;
            var account = Accounts().FirstOrDefault(u => u.Id == userId);
            lock (_gate)
            {
                var d = Load();
                var dev = d.Devices.FirstOrDefault(x => x.Id == deviceId && x.Enabled);
                var p = d.People.FirstOrDefault(x => x.UserId == userId);
                if (dev == null || p == null) return true;
                desired = DesiredOf(p, account);
                if (!p.Devices.TryGetValue(deviceId, out pushed!))
                {
                    if (desired == null) return true;
                    p.Devices[deviceId] = pushed = new Pushed();
                }
                if (!force && pushed.Sig == (desired?.Sig ?? None)) return true;
                try { ep = EndpointOf(dev); }
                catch (AccessDeviceException ex)
                {
                    pushed.Error = ex.Message;
                    pushed.At = _time.GetLocalNow();
                    Save();
                    return false;
                }
            }
            var client = _factory.Create(ep);
            string? error = null;
            // 在一份拷贝上记做到哪了（做一半失败的也记下来），做完再在锁里写回去
            var work = new Pushed { Id = pushed.Id, Cards = pushed.Cards.ToList(), FaceHash = pushed.FaceHash };
            try
            {
                if (desired == null) await RemoveAsync(client, work, ct);
                else await PushAsync(client, userId, desired, work, force, ct);
            }
            catch (OperationCanceledException) when (ct.IsCancellationRequested) { throw; }
            catch (Exception ex)
            {
                error = Explain(ex);
                _logger.LogWarning("门禁 {Device} 下发 {User} 没成：{Error}", ep.Host.Length > 0 ? ep.Host : deviceId, desired?.Id ?? pushed.Id, error);
            }
            lock (_gate)
            {
                pushed.Id = work.Id;
                pushed.Cards = work.Cards;
                pushed.FaceHash = work.FaceHash;
                if (error == null) pushed.Sig = desired?.Sig ?? None;
                pushed.Error = error;
                pushed.At = _time.GetLocalNow();
                Save();
            }
            return error == null;
        }
        finally
        {
            rt.Lane.Release();
        }
    }

    private static async Task RemoveAsync(IAccessDeviceClient client, Pushed pushed, CancellationToken ct)
    {
        if (pushed.Id == null) return;
        if (pushed.Cards.Count > 0)
        {
            await client.RemoveCardsAsync(pushed.Cards.ToList(), ct);
            pushed.Cards.Clear();
        }
        if (pushed.FaceHash != null)
        {
            await client.RemoveFaceAsync(pushed.Id, ct);
            pushed.FaceHash = null;
        }
        await client.RemoveUserAsync(pushed.Id, ct);
        pushed.Id = null;
    }

    private async Task PushAsync(IAccessDeviceClient client, string userId, Desired want, Pushed pushed, bool force, CancellationToken ct)
    {
        await client.UpsertUserAsync(new AccessUserSpec(want.Id, want.Name, want.From, want.To), ct);
        pushed.Id = want.Id;

        if (force)
        {
            // 重新下发：先把这些卡从门禁上拿掉（门禁上没有的会报错，不管），再全部加一遍
            var all = pushed.Cards.Union(want.Cards, StringComparer.Ordinal).ToList();
            if (all.Count > 0)
            {
                try { await client.RemoveCardsAsync(all, ct); }
                catch (AccessDeviceException) { }
            }
            pushed.Cards.Clear();
        }
        else if (pushed.Cards.Except(want.Cards, StringComparer.Ordinal).ToList() is { Count: > 0 } gone)
        {
            await client.RemoveCardsAsync(gone, ct);
            pushed.Cards.RemoveAll(gone.Contains);
        }
        if (want.Cards.Except(pushed.Cards, StringComparer.Ordinal).ToList() is { Count: > 0 } added)
        {
            await client.InsertCardsAsync(want.Id, added, ct);
            pushed.Cards.AddRange(added);
        }

        if (force || pushed.FaceHash != want.FaceHash)
        {
            if (want.FaceHash != null)
            {
                var jpeg = ReadFace(userId) ?? throw new AccessDeviceException("人脸照片不见了：重新录一次");
                await client.SetFaceAsync(want.Id, jpeg, ct);
            }
            else if (pushed.FaceHash != null) await client.RemoveFaceAsync(want.Id, ct);
            pushed.FaceHash = want.FaceHash;
        }
    }

    /// <summary>
    /// 全量同步一台门禁：以平台为准。门禁上有、平台上不该有的人从门禁上删掉；平台上该有的全部重新下发一遍。
    /// 门禁查不了上面有哪些人的，只下发、不删多出来的（Note 里写明）。
    /// </summary>
    public async Task<AccessFullSyncDto> FullSyncAsync(string deviceId, CancellationToken ct)
    {
        var (dev, ep, _) = Find(deviceId);
        if (!dev.Enabled) throw FlowRuntimeException.Conflict("这台门禁关着");
        var client = _factory.Create(ep);
        var accounts = Accounts();
        HashSet<string> keep;
        List<string> people;
        lock (_gate)
        {
            var d = Load();
            keep = d.People.Select(p => DesiredOf(p, accounts.FirstOrDefault(a => a.Id == p.UserId))?.Id).Where(x => x != null).Select(x => x!).ToHashSet(StringComparer.OrdinalIgnoreCase);
            people = d.People.Select(p => p.UserId).ToList();
        }
        IReadOnlyList<string>? onDevice;
        try { onDevice = await client.ListUserIdsAsync(ct); }
        catch (Exception ex) when (ex is not OperationCanceledException || !ct.IsCancellationRequested) { throw FlowRuntimeException.Conflict(Explain(ex)); }
        int removed = 0, failed = 0, pushed = 0;
        foreach (var id in onDevice?.Where(x => !keep.Contains(x)) ?? Array.Empty<string>())
        {
            try
            {
                await client.RemoveUserAsync(id, ct);
                removed++;
            }
            catch (Exception ex) when (ex is AccessDeviceException or HttpRequestException)
            {
                failed++;
                _logger.LogWarning("门禁 {Device} 删 {User} 没成：{Error}", dev.Name, id, Explain(ex));
            }
        }
        foreach (var userId in people)
        {
            bool had;
            lock (_gate)
            {
                var p = Load().People.FirstOrDefault(x => x.UserId == userId);
                had = p != null && (DesiredOf(p, accounts.FirstOrDefault(a => a.Id == userId)) != null || p.Devices.GetValueOrDefault(deviceId)?.Id != null);
            }
            if (!had) continue;
            if (await SyncOneAsync(userId, deviceId, true, ct)) pushed++;
            else failed++;
        }
        RaiseChanged();
        return new AccessFullSyncDto(pushed, removed, failed, onDevice == null ? "这台门禁查不了上面有哪些人：只重新下发了平台上的，门禁上多出来的人没有删" : null);
    }

    // ───────────── 读卡 ─────────────

    /// <summary>等有人在这台门禁上刷一张卡，返回卡号（给还没绑的白卡用）。等不到抛 408。</summary>
    public async Task<AccessCardReadDto> ReadCardAsync(string deviceId, CancellationToken ct)
    {
        var tcs = new TaskCompletionSource<AccessEvent>(TaskCreationOptions.RunContinuationsAsynchronously);
        Rt rt;
        lock (_gate)
        {
            var dev = Load().Devices.FirstOrDefault(x => x.Id == deviceId) ?? throw FlowRuntimeException.NotFound("没有这台门禁");
            rt = RtOf(deviceId);
            if (!dev.Enabled || rt.State != "Online") throw FlowRuntimeException.Conflict($"门禁「{dev.Name}」没连上，读不了卡（可以手动输卡号）");
            rt.CardWaiters.Add(tcs);
        }
        try
        {
            using var timeout = CancellationTokenSource.CreateLinkedTokenSource(ct);
            timeout.CancelAfter(TimeSpan.FromSeconds(O.ReadCardSeconds));
            AccessEvent e;
            try { e = await tcs.Task.WaitAsync(timeout.Token); }
            catch (OperationCanceledException) when (!ct.IsCancellationRequested) { throw new FlowRuntimeException(408, $"{O.ReadCardSeconds} 秒里没有人刷卡"); }
            var card = NormalizeCard(e.CardNo!);
            var accounts = Accounts();
            lock (_gate)
            {
                var owner = Load().People.FirstOrDefault(p => p.Cards.Contains(card));
                return new AccessCardReadDto(card, owner == null ? null : accounts.FirstOrDefault(a => a.Id == owner.UserId)?.Name ?? "别人");
            }
        }
        finally
        {
            lock (_gate) rt.CardWaiters.Remove(tcs);
        }
    }

    /// <summary>模拟门禁上刷一下（没有硬件时演示用）：给卡号是刷卡，给工号是刷脸。</summary>
    public void SimulateSwipe(string deviceId, AccessSwipeRequest r)
    {
        lock (_gate)
        {
            var dev = Load().Devices.FirstOrDefault(x => x.Id == deviceId) ?? throw FlowRuntimeException.NotFound("没有这台门禁");
            if (!dev.Simulated) throw FlowRuntimeException.BadRequest("只有模拟门禁能这样刷；真门禁要到门口去刷");
            if (!dev.Enabled || RtOf(deviceId).State != "Online") throw FlowRuntimeException.Conflict("这台模拟门禁没开着");
        }
        var card = string.IsNullOrWhiteSpace(r.CardNo) ? null : NormalizeCard(r.CardNo);
        if (card == null && string.IsNullOrWhiteSpace(r.EmployeeNo)) throw FlowRuntimeException.BadRequest("给一个卡号（刷卡）或者工号（刷脸）");
        _fakes.Get(deviceId).Swipe(card, card == null ? r.EmployeeNo!.Trim() : null, _time.GetLocalNow());
    }

    // ───────────── 进出记录 ─────────────

    private List<AccessRecordDto> LoadRecords()
    {
        if (_records != null) return _records;
        var list = new List<AccessRecordDto>();
        var path = Full(O.RecordsFile);
        if (File.Exists(path))
        {
            try
            {
                foreach (var line in File.ReadLines(path))
                {
                    if (line.Length == 0) continue;
                    try
                    {
                        if (JsonSerializer.Deserialize<AccessRecordDto>(line, Line) is { } r && _recordIds.Add(r.Id)) list.Add(r);
                    }
                    catch (JsonException) { /* 写了一半的一行：跳过 */ }
                }
            }
            catch (Exception ex) when (ex is IOException or UnauthorizedAccessException) { _logger.LogError(ex, "进出记录读不了"); }
        }
        return _records = list;
    }

    private void OnEvent(string deviceId, AccessEvent e)
    {
        AccessRecordDto? added = null;
        var accounts = Accounts();
        lock (_gate)
        {
            var dev = Load().Devices.FirstOrDefault(x => x.Id == deviceId);
            if (dev == null) return;
            var key = $"{deviceId}|{e.At.ToUnixTimeSeconds()}|{e.CardNo}|{e.UserId}|{e.Method}|{e.Granted}";
            var id = Convert.ToHexString(SHA256.HashData(Encoding.UTF8.GetBytes(key)))[..20];
            var records = LoadRecords();
            if (!_recordIds.Add(id)) return;
            // 读卡只认新来的记录（定时查会把刚才的记录再带回来一遍，那些不算）
            if (e.CardNo != null)
            {
                foreach (var w in RtOf(deviceId).CardWaiters.ToList()) w.TrySetResult(e);
            }
            // 门禁没带人员编号、但卡是平台上绑着的：按卡找人
            var owner = e.UserId == null && e.CardNo != null ? Load().People.FirstOrDefault(p => p.Cards.Contains(e.CardNo))?.UserId : null;
            var account = e.UserId != null ? accounts.FirstOrDefault(a => string.Equals(a.EmployeeNo, e.UserId, StringComparison.OrdinalIgnoreCase)) : accounts.FirstOrDefault(a => a.Id == owner);
            var now = _time.GetLocalNow();
            added = new AccessRecordDto(id, deviceId, dev.Name, account?.EmployeeNo ?? e.UserId, account?.Name, e.CardNo, e.Method, e.Granted, e.Error, e.Door, e.At, now);
            records.Add(added);
            try
            {
                var path = Full(O.RecordsFile);
                Directory.CreateDirectory(Path.GetDirectoryName(path)!);
                File.AppendAllText(path, JsonSerializer.Serialize(added, Line) + "\n");
            }
            catch (Exception ex) when (ex is IOException or UnauthorizedAccessException) { _logger.LogError(ex, "进出记录写不进去"); }
            if (dev.LastRecordAt == null || e.At > dev.LastRecordAt)
            {
                dev.LastRecordAt = e.At;
                try { Save(); }
                catch (FlowRuntimeException ex) { _logger.LogError("门禁设置存不进去：{Error}", ex.Message); }
            }
            if (now - e.At > TimeSpan.FromMinutes(5)) added = added with { Id = "" };   // 补拉回来的旧记录：不往外推
        }
        if (added is { Id.Length: > 0 })
        {
            try { RecordAdded?.Invoke(added); }
            catch (Exception ex) { _logger.LogWarning(ex, "推进出记录出错"); }
        }
    }

    /// <summary>进出记录，新的在前。userId 给了只看这个人的（按工号对）。</summary>
    public IReadOnlyList<AccessRecordDto> Records(string? userId, string? deviceId, int limit)
    {
        var no = userId == null ? null : Account(userId).EmployeeNo;
        lock (_gate)
        {
            return LoadRecords().Where(r => (no == null || string.Equals(r.EmployeeNo, no, StringComparison.OrdinalIgnoreCase)) && (deviceId == null || r.DeviceId == deviceId))
                .OrderByDescending(r => r.At).Take(Math.Clamp(limit, 1, 1000)).ToList();
        }
    }

    // ───────────── 后台：连门禁、收记录、重试下发 ─────────────

    /// <summary>账号变了（改名、停用、再启用）：该下发的重新算。</summary>
    public void AccountsChanged() => Kick();

    private void Kick()
    {
        try { _kick.Release(); }
        catch (SemaphoreFullException) { }
    }

    private void Restart(string deviceId)
    {
        lock (_gate)
        {
            if (!_running) return;
            var dev = Load().Devices.FirstOrDefault(x => x.Id == deviceId);
            var rt = RtOf(deviceId);
            rt.Cts?.Cancel();
            rt.Cts = null;
            rt.State = "Offline";
            rt.Text = "还没连";
            if (dev is not { Enabled: true }) return;
            var cts = CancellationTokenSource.CreateLinkedTokenSource(_stopping);
            rt.Cts = cts;
            _ = Task.Run(() => RunDeviceAsync(deviceId, rt, cts.Token));
        }
    }

    private void SetState(Rt rt, string state, string? text)
    {
        lock (_gate)
        {
            if (rt.State == state && rt.Text == text) return;
            rt.State = state;
            rt.Text = text;
        }
        RaiseChanged();
    }

    private async Task RunDeviceAsync(string deviceId, Rt rt, CancellationToken ct)
    {
        var delay = TimeSpan.FromSeconds(5);
        while (!ct.IsCancellationRequested)
        {
            try
            {
                Dev dev;
                AccessEndpoint ep;
                (dev, ep, _) = Find(deviceId);
                var client = _factory.Create(ep);
                var info = await client.GetInfoAsync(ct);
                DateTimeOffset from;
                var now = _time.GetLocalNow();
                lock (_gate)
                {
                    dev.Model = info.Model;
                    dev.Serial = info.Serial;
                    from = dev.LastRecordAt?.AddMinutes(-2) ?? now.AddDays(-Math.Max(0, O.BackfillDays));
                    // 模拟门禁只在内存里：Runtime 重启以后它是空的，全部重新下发
                    if (dev.Simulated && _fakes.Get(deviceId).With(f => f.Users.Count == 0))
                        foreach (var p in Load().People) p.Devices.Remove(deviceId);
                }
                try
                {
                    // 结束时间放宽一天：门禁的钟快了、或者报的是当地时间时，新记录也查得到
                    foreach (var e in (await client.FindRecordsAsync(from, now.AddDays(1), ct)).OrderBy(e => e.At)) OnEvent(deviceId, e);
                }
                catch (Exception ex) when (ex is AccessDeviceException or HttpRequestException)
                {
                    _logger.LogWarning("门禁 {Device} 补拉记录没成：{Error}", dev.Name, Explain(ex));
                }
                using var both = CancellationTokenSource.CreateLinkedTokenSource(ct);
                var poll = PollRecordsAsync(client, deviceId, both.Token);
                try
                {
                    await client.ListenAsync(() =>
                    {
                        delay = TimeSpan.FromSeconds(5);
                        SetState(rt, "Online", "连着，在收记录");
                        Kick();
                    }, e => OnEvent(deviceId, e), ct);
                }
                finally
                {
                    both.Cancel();
                    await poll;
                }
                SetState(rt, "Offline", "门禁把连接关了，正在重连");
            }
            catch (OperationCanceledException) when (ct.IsCancellationRequested) { break; }
            catch (Exception ex)
            {
                SetState(rt, "Offline", Explain(ex));
            }
            try { await Task.Delay(delay, ct); }
            catch (OperationCanceledException) { break; }
            delay = TimeSpan.FromSeconds(Math.Min(60, delay.TotalSeconds * 2));
        }
    }

    /// <summary>连着的时候隔几秒查一遍新记录（和长连接收到的按同一个办法去重）。查不成不算断线，下次再查。</summary>
    private async Task PollRecordsAsync(IAccessDeviceClient client, string deviceId, CancellationToken ct)
    {
        if (O.PollSeconds <= 0) return;
        var warned = false;
        while (!ct.IsCancellationRequested)
        {
            try
            {
                await Task.Delay(TimeSpan.FromSeconds(O.PollSeconds), ct);
                var now = _time.GetLocalNow();
                DateTimeOffset from;
                lock (_gate)
                {
                    var dev = Load().Devices.FirstOrDefault(x => x.Id == deviceId);
                    if (dev == null) return;
                    from = dev.LastRecordAt?.AddMinutes(-2) ?? now.AddMinutes(-10);
                }
                foreach (var e in (await client.FindRecordsAsync(from, now.AddDays(1), ct)).OrderBy(e => e.At)) OnEvent(deviceId, e);
                warned = false;
            }
            catch (OperationCanceledException) { return; }
            catch (Exception ex)
            {
                if (!warned) _logger.LogWarning("门禁 {Device} 定时查记录没成：{Error}", deviceId, Explain(ex));
                warned = true;
            }
        }
    }

    /// <summary>把每台连着的门禁上没同步的人下发一遍。</summary>
    public async Task SyncPendingAsync(CancellationToken ct)
    {
        var accounts = Accounts();
        List<(string User, string Device)> todo = new();
        lock (_gate)
        {
            var d = Load();
            foreach (var dev in d.Devices.Where(x => x.Enabled && RtOf(x.Id).State == "Online"))
                foreach (var p in d.People)
                {
                    var sig = DesiredOf(p, accounts.FirstOrDefault(a => a.Id == p.UserId))?.Sig ?? None;
                    if ((p.Devices.GetValueOrDefault(dev.Id)?.Sig ?? None) != sig) todo.Add((p.UserId, dev.Id));
                }
        }
        if (todo.Count == 0) return;
        foreach (var (user, device) in todo) await SyncOneAsync(user, device, false, ct);
        RaiseChanged();
    }

    protected override async Task ExecuteAsync(CancellationToken stoppingToken)
    {
        _stopping = stoppingToken;
        List<string> ids;
        try
        {
            lock (_gate)
            {
                _running = true;
                ids = Load().Devices.Select(d => d.Id).ToList();
            }
        }
        catch (FlowRuntimeException ex)
        {
            _logger.LogError("门禁没启动：{Error}", ex.Message);
            return;
        }
        foreach (var id in ids) Restart(id);
        while (!stoppingToken.IsCancellationRequested)
        {
            try
            {
                await _kick.WaitAsync(TimeSpan.FromSeconds(Math.Max(5, O.RetrySeconds)), stoppingToken);
                while (_kick.CurrentCount > 0) await _kick.WaitAsync(stoppingToken);
                await SyncPendingAsync(stoppingToken);
            }
            catch (OperationCanceledException) when (stoppingToken.IsCancellationRequested) { break; }
            catch (Exception ex)
            {
                _logger.LogError(ex, "门禁同步出错");
            }
        }
    }
}
