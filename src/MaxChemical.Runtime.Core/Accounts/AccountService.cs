using System.Text.Json;
using System.Text.Json.Serialization;
using System.Security.Cryptography;
using MaxChemical.Contracts;
using MaxChemical.Runtime.Core.Audit;
using Microsoft.Extensions.Hosting;
using Microsoft.Extensions.Logging;
using Microsoft.Extensions.Options;

namespace MaxChemical.Runtime.Core.Accounts;

/// <summary>appsettings 的 "Auth" 节。</summary>
public sealed class AuthOptions
{
    public const string Section = "Auth";

    /// <summary>登录一次管多久（小时）。到时间要重新登录。</summary>
    public double TokenHours { get; set; } = 12;
    /// <summary>登录 / 解锁密码连续输错几次就锁住。</summary>
    public int MaxLoginFailures { get; set; } = 5;
    public double LoginLockMinutes { get; set; } = 5;
    /// <summary>签名密码连续输错几次就锁住签名。</summary>
    public int MaxSignFailures { get; set; } = 3;
    public double SignLockMinutes { get; set; } = 5;
    /// <summary>管理员给的一次性密码多久不用就失效（小时）。</summary>
    public double OneTimePasswordHours { get; set; } = 24;
    public int MinPasswordLength { get; set; } = 6;

    public string UsersFile { get; set; } = "State/users.json";
    public string SessionsFile { get; set; } = "State/sessions.json";
    /// <summary>登录凭证的签名密钥，第一次启动时随机生成。</summary>
    public string KeyFile { get; set; } = "State/auth-key.bin";
    /// <summary>密码哈希的迭代次数（PBKDF2-SHA256）。</summary>
    public int PasswordIterations { get; set; } = PasswordHasher.DefaultIterations;
}

/// <summary>请求从哪来：现场工作站（Runtime 本机）还是远程（IP）。</summary>
public sealed record Origin(bool IsField, string Ip, string? TerminalId = null)
{
    public string Where => IsField ? AuditLog.Field : Ip;
}

/// <summary>一个有效的登录。</summary>
public sealed record SessionInfo(
    string Sid, string UserId, string Name, string DisplayName, string EmployeeNo, UserRole Role,
    bool IsField, string Ip, DateTimeOffset CreatedAt, DateTimeOffset ExpiresAt, bool MustChangePassword)
{
    public string Where => IsField ? AuditLog.Field : Ip;
    public AuditUserDto AuditUser => new(UserId, Name);
}

/// <summary>账号相关的拒绝：Status 是 HTTP 状态码，Code 给界面分辨（"sign-password-not-set" 等），Message 是给人看的话。</summary>
public sealed class AuthException : Exception
{
    public AuthException(int status, string code, string title, string message, string? auditUser = null) : base(message)
    {
        Status = status;
        Code = code;
        Title = title;
        AuditUser = auditUser;
    }

    public int Status { get; }
    public string Code { get; }
    public string Title { get; }
    /// <summary>登录失败时是谁（记审计用）。</summary>
    public string? AuditUser { get; }
}

/// <summary>
/// 账号（架构 4.10）：本地账号存在 State/users.json；登录会话服务端记着（State/sessions.json），退出、停用、重设时马上作废。
/// 登录密码和签名密码分开存哈希；连续输错锁一会儿。临时角色、定好日子的停用由定时检查处理，并记审计（「系统」）。
/// 第一次启动没有账号：只能在现场工作站上建第一个管理员，不预置任何账号。
/// </summary>
public sealed class AccountService : BackgroundService
{
    private static readonly JsonSerializerOptions Json = new()
    {
        WriteIndented = true,
        Encoder = System.Text.Encodings.Web.JavaScriptEncoder.UnsafeRelaxedJsonEscaping,
        Converters = { new JsonStringEnumConverter() },
    };

    private static readonly TimeSpan OnlineWindow = TimeSpan.FromMinutes(2);

    private readonly object _lock = new();
    private readonly TimeProvider _time;
    private readonly IOptionsMonitor<AuthOptions> _options;
    private readonly AuditLog _audit;
    private readonly ILogger<AccountService> _logger;
    private readonly TokenSigner _signer;
    private List<UserRecord> _users = new();
    private readonly Dictionary<string, SessionRecord> _sessions = new(StringComparer.Ordinal);
    private readonly Dictionary<string, string> _connections = new(StringComparer.Ordinal);   // SignalR 连接 → 会话
    private string? _dummyHash;

    public AccountService(TimeProvider time, IOptionsMonitor<AuthOptions> options, AuditLog audit, ILogger<AccountService> logger)
    {
        _time = time;
        _options = options;
        _audit = audit;
        _logger = logger;
        _signer = new TokenSigner(LoadKey());
        Load();
    }

    /// <summary>这些登录作废了（退出、停用、重设、到期）。推给对应的实时连接，界面回到登录页。</summary>
    public event EventHandler<SessionsEndedEventArgs>? SessionsEnded;

    /// <summary>账号有变化（加人、改角色、停用、上线下线……）。</summary>
    public event EventHandler? UsersChanged;

    private AuthOptions O => _options.CurrentValue;
    private DateTimeOffset Now => _time.GetLocalNow();

    // ================= 状态 =================

    public bool NeedsSetup
    {
        get { lock (_lock) return _users.Count == 0; }
    }

    public int MinPasswordLength => Math.Max(1, O.MinPasswordLength);

    public IReadOnlyList<UserDto> Users()
    {
        lock (_lock) return _users.OrderBy(u => u.Disabled).ThenByDescending(u => u.Role).ThenBy(u => u.EmployeeNo, StringComparer.OrdinalIgnoreCase).Select(ToDto).ToList();
    }

    /// <summary>按工号找人（工号不分大小写）。</summary>
    public UserDto? FindByEmployeeNo(string employeeNo)
    {
        var no = employeeNo?.Trim() ?? "";
        lock (_lock) return _users.FirstOrDefault(u => string.Equals(u.EmployeeNo, no, StringComparison.OrdinalIgnoreCase)) is { } u ? ToDto(u) : null;
    }

    public UserDto? GetUser(string id)
    {
        lock (_lock) return _users.FirstOrDefault(u => u.Id == id) is { } u ? ToDto(u) : null;
    }

    public static string DisplayName(UserDto u) => string.IsNullOrWhiteSpace(u.ShortName) ? u.Name : u.ShortName!;

    // ================= 第一次：建管理员 =================

    public LoginResponse Setup(SetupRequest r, Origin from)
    {
        if (!from.IsField) throw new AuthException(403, "field-only", "要在现场工作站上做", "第一个管理员只能在现场工作站（Runtime 这台电脑）上建");
        CheckPassword(r.Password, "密码");
        lock (_lock)
        {
            if (_users.Count > 0) throw new AuthException(409, "already-set-up", "已经有账号了", "已经有账号了，用工号和密码登录");
            var u = NewUser(r.Name, r.ShortName, r.EmployeeNo, r.Department, null, UserRole.Admin, r.AllowRemote);
            u.PasswordHash = PasswordHasher.Hash(r.Password, O.PasswordIterations);
            u.LastLoginAt = Now;
            u.LastLoginWhere = from.Where;
            _users.Add(u);
            SaveUsers();
            _logger.LogWarning("建了第一个管理员：{Name}（{No}）", u.Name, u.EmployeeNo);
            return StartSession(u, from);
        }
    }

    // ================= 登录 =================

    public LoginResponse Login(LoginRequest r, Origin from)
    {
        var no = (r.EmployeeNo ?? "").Trim();
        lock (_lock)
        {
            var u = _users.FirstOrDefault(x => string.Equals(x.EmployeeNo, no, StringComparison.OrdinalIgnoreCase));
            if (u == null)
            {
                // 没这个工号也算一次哈希，回应时间和有这个工号时差不多
                PasswordHasher.Verify(r.Password ?? "", _dummyHash ??= PasswordHasher.Hash("not-a-password", O.PasswordIterations));
                throw new AuthException(401, "login-failed", "登录不了", "工号或密码不对", no.Length == 0 ? null : "工号 " + no);
            }
            CheckLoginPassword(u, r.Password, unknownStyle: true);
            if (u.Disabled) throw new AuthException(403, "disabled", "账号已停用", "这个账号已经停用了，要用找管理员", u.Name);
            if (!from.IsField && !u.AllowRemote)
                throw new AuthException(403, "remote-not-allowed", "这里登录不了", "这个账号只能在现场工作站登录，办公室电脑没开通；要开通找管理员", u.Name);
            if (u.MustChangePassword && u.OneTimeExpiresAt is { } exp && Now >= exp)
                throw new AuthException(403, "one-time-expired", "一次性密码过期了", $"一次性密码 {O.OneTimePasswordHours:0} 小时内没用，已经失效了，找管理员重设", u.Name);
            u.LastLoginAt = Now;
            u.LastLoginWhere = from.Where;
            SaveUsers();
            return StartSession(u, from);
        }
    }

    private LoginResponse StartSession(UserRecord u, Origin from)
    {
        var now = Now;
        var s = new SessionRecord
        {
            Id = Convert.ToHexString(RandomNumberGenerator.GetBytes(12)).ToLowerInvariant(),
            UserId = u.Id,
            CreatedAt = now,
            ExpiresAt = now.AddHours(Math.Max(0.1, O.TokenHours)),
            IsField = from.IsField,
            Ip = from.Ip,
            TerminalId = from.TerminalId,
            LastSeen = now,
        };
        _sessions[s.Id] = s;
        u.LastLoginAt ??= now;
        u.LastLoginWhere ??= from.Where;
        SaveSessions();
        var token = _signer.Issue(new TokenSigner.Claims(s.Id, u.Id, s.ExpiresAt.ToUnixTimeSeconds()));
        RaiseUsersChanged();
        return new LoginResponse(token, s.ExpiresAt, MeOf(u, s), u.MustChangePassword);
    }

    /// <summary>凭证有效就返回登录信息；无效（签名不对、到期、退出过、账号停用、远程没开通）返回 null。</summary>
    public SessionInfo? Authenticate(string? token, Origin from)
    {
        var claims = _signer.Read(token);
        if (claims == null) return null;
        lock (_lock)
        {
            if (!_sessions.TryGetValue(claims.Sid, out var s) || s.UserId != claims.Sub) return null;
            var now = Now;
            if (now >= s.ExpiresAt) return null;
            var u = _users.FirstOrDefault(x => x.Id == s.UserId);
            if (u == null || u.Disabled) return null;
            if (!from.IsField && !u.AllowRemote) return null;
            s.LastSeen = now;
            return InfoOf(u, s, from);
        }
    }

    private static SessionInfo InfoOf(UserRecord u, SessionRecord s, Origin from)
        => new(s.Id, u.Id, u.Name, string.IsNullOrWhiteSpace(u.ShortName) ? u.Name : u.ShortName!, u.EmployeeNo, u.Role,
            from.IsField, from.Ip, s.CreatedAt, s.ExpiresAt, u.MustChangePassword);

    public MeDto? Me(string sid)
    {
        lock (_lock)
        {
            if (!_sessions.TryGetValue(sid, out var s)) return null;
            var u = _users.FirstOrDefault(x => x.Id == s.UserId);
            return u == null ? null : MeOf(u, s);
        }
    }

    private MeDto MeOf(UserRecord u, SessionRecord s)
        => new(ToDto(u), string.IsNullOrWhiteSpace(u.ShortName) ? u.Name : u.ShortName!, s.IsField, s.IsField ? AuditLog.Field : s.Ip,
            s.CreatedAt, s.ExpiresAt, Permissions.For(u.Role));

    public void Logout(string sid) => EndSessions(new[] { sid }, "退出登录了");

    // ================= 锁屏解锁、改密码、签名密码 =================

    /// <summary>锁屏后解锁：核对登录密码（输错照样计数、锁住）。</summary>
    public void Unlock(string sid, string password)
    {
        lock (_lock)
        {
            var u = UserOfSession(sid);
            CheckLoginPassword(u, password, unknownStyle: false);
            SaveUsers();
        }
    }

    public void ChangePassword(string sid, string old, string @new)
    {
        CheckPassword(@new, "新密码");
        lock (_lock)
        {
            var u = UserOfSession(sid);
            CheckLoginPassword(u, old, unknownStyle: false, what: "原来的密码");
            if (old == @new) throw Bad("password-same", "新密码要和原来的不一样");
            if (PasswordHasher.Verify(@new, u.SignHash)) throw Bad("password-same-as-sign", "登录密码不能和签名密码一样");
            u.PasswordHash = PasswordHasher.Hash(@new, O.PasswordIterations);
            u.MustChangePassword = false;
            u.OneTimeExpiresAt = null;
            SaveUsers();
        }
        RaiseUsersChanged();
    }

    public void SetSignPassword(string sid, string loginPassword, string newSign)
    {
        CheckPassword(newSign, "签名密码");
        lock (_lock)
        {
            var u = UserOfSession(sid);
            CheckLoginPassword(u, loginPassword, unknownStyle: false, what: "登录密码");
            if (loginPassword == newSign) throw Bad("sign-same-as-login", "签名密码不能和登录密码一样");
            u.SignHash = PasswordHasher.Hash(newSign, O.PasswordIterations);
            u.SignFailures = 0;
            u.SignLockedUntil = null;
            SaveUsers();
        }
        RaiseUsersChanged();
    }

    /// <summary>核对签名密码。不对就抛 AuthException：没设 409 sign-password-not-set，不对 403 sign-wrong，锁住 423 sign-locked，没给 428 sign-required。</summary>
    public void VerifySignature(string userId, string? password)
    {
        lock (_lock)
        {
            var u = _users.FirstOrDefault(x => x.Id == userId) ?? throw new AuthException(401, "login-required", "先登录", "先登录");
            if (u.SignHash == null)
                throw new AuthException(409, "sign-password-not-set", "还没设签名密码", "你还没设签名密码：先设一个（和登录密码分开），再签名");
            var now = Now;
            if (u.SignLockedUntil is { } until && now < until)
                throw new AuthException(423, "sign-locked", "签名锁住了", $"签名密码输错 {O.MaxSignFailures} 次，{until:HH:mm} 以后再试");
            if (string.IsNullOrEmpty(password))
                throw new AuthException(428, "sign-required", "要签名", "这件事要签名：输一次签名密码");
            if (PasswordHasher.Verify(password, u.SignHash))
            {
                if (u.SignFailures != 0) { u.SignFailures = 0; SaveUsers(); }
                return;
            }
            u.SignFailures++;
            if (u.SignFailures >= Math.Max(1, O.MaxSignFailures))
            {
                u.SignFailures = 0;
                u.SignLockedUntil = now.AddMinutes(O.SignLockMinutes);
                SaveUsers();
                throw new AuthException(423, "sign-locked", "签名锁住了", $"签名密码输错 {O.MaxSignFailures} 次，锁 {O.SignLockMinutes:0} 分钟，{u.SignLockedUntil:HH:mm} 以后再试");
            }
            SaveUsers();
            throw new AuthException(403, "sign-wrong", "签名密码不对", $"签名密码不对，还能试 {O.MaxSignFailures - u.SignFailures} 次");
        }
    }

    private void CheckLoginPassword(UserRecord u, string? password, bool unknownStyle, string what = "密码")
    {
        var now = Now;
        if (u.LockedUntil is { } until && now < until)
            throw new AuthException(423, "login-locked", "锁住了", $"密码输错 {O.MaxLoginFailures} 次，锁住了，{until:HH:mm} 以后再试", u.Name);
        if (PasswordHasher.Verify(password ?? "", u.PasswordHash))
        {
            u.FailedLogins = 0;
            u.LockedUntil = null;
            return;
        }
        u.FailedLogins++;
        if (u.FailedLogins >= Math.Max(1, O.MaxLoginFailures))
        {
            u.FailedLogins = 0;
            u.LockedUntil = now.AddMinutes(O.LoginLockMinutes);
            SaveUsers();
            throw new AuthException(423, "login-locked", "锁住了", $"密码输错 {O.MaxLoginFailures} 次，锁 {O.LoginLockMinutes:0} 分钟，{u.LockedUntil:HH:mm} 以后再试", u.Name);
        }
        SaveUsers();
        var left = O.MaxLoginFailures - u.FailedLogins;
        throw new AuthException(401, unknownStyle ? "login-failed" : "password-wrong", unknownStyle ? "登录不了" : "密码不对",
            unknownStyle ? "工号或密码不对" : $"{what}不对，还能试 {left} 次", u.Name);
    }

    private void CheckPassword(string? p, string what)
    {
        if (string.IsNullOrEmpty(p) || p.Length < MinPasswordLength)
            throw Bad("password-too-short", $"{what}至少要 {MinPasswordLength} 个字符");
        if (p.Length > 128) throw Bad("password-too-long", $"{what}太长了（最多 128 个字符）");
    }

    private UserRecord UserOfSession(string sid)
    {
        if (_sessions.TryGetValue(sid, out var s) && _users.FirstOrDefault(x => x.Id == s.UserId) is { } u) return u;
        throw new AuthException(401, "login-required", "先登录", "登录已经失效了，重新登录");
    }

    // ================= 管理账号 =================

    public OneTimePasswordDto Create(string actorId, CreateUserRequest r)
    {
        lock (_lock)
        {
            var u = NewUser(r.Name, r.ShortName, r.EmployeeNo, r.Department, r.Phone, r.Role, r.AllowRemote);
            u.Email = CheckEmail(r.Email);
            var otp = PasswordHasher.OneTimePassword();
            u.PasswordHash = PasswordHasher.Hash(otp, O.PasswordIterations);
            u.MustChangePassword = true;
            u.OneTimeExpiresAt = Now.AddHours(O.OneTimePasswordHours);
            u.CreatedBy = actorId;
            _users.Add(u);
            SaveUsers();
            _logger.LogInformation("加了账号 {Name}（{No}，{Role}）", u.Name, u.EmployeeNo, u.Role);
            RaiseUsersChanged();
            return new OneTimePasswordDto(ToDto(u), otp, u.OneTimeExpiresAt);
        }
    }

    public (UserDto Before, UserDto After) Update(string actorId, string id, UpdateUserRequest r)
    {
        List<string> ended;
        UserDto before, after;
        lock (_lock)
        {
            var u = Find(id);
            before = ToDto(u);
            var name = (r.Name ?? "").Trim();
            if (name.Length == 0) throw Bad("name-required", "名字要填");
            u.Name = name;
            u.ShortName = Clean(r.ShortName);
            u.Department = Clean(r.Department);
            u.Phone = Clean(r.Phone);
            if (r.Email != null) u.Email = CheckEmail(r.Email);   // null：不改（旧的界面不带这一项）；""：清掉
            u.AllowRemote = r.AllowRemote;
            ended = r.AllowRemote ? new() : _sessions.Values.Where(s => s.UserId == u.Id && !s.IsField).Select(s => s.Id).ToList();
            SaveUsers();
            after = ToDto(u);
        }
        EndSessions(ended, "办公室电脑不能再用这个账号了");
        RaiseUsersChanged();
        return (before, after);
    }

    public (UserDto Before, UserDto After) ChangeRole(string actorId, string id, ChangeRoleRequest r)
    {
        if (string.IsNullOrWhiteSpace(r.Reason)) throw Bad("reason-required", "写一下为什么改");
        if (!Enum.IsDefined(r.Role)) throw Bad("role-unknown", "没有这个角色");
        lock (_lock)
        {
            var u = Find(id);
            if (u.Id == actorId) throw Bad("self", "不能改自己的角色，请另一位管理员来改", 409);
            var now = Now;
            if (r.Until is { } until && until <= now) throw Bad("until-past", "到期时间要在以后");
            var before = ToDto(u);
            var willBePermanentAdmin = r.Role == UserRole.Admin && r.Until == null;
            if (IsPermanentAdmin(u) && !willBePermanentAdmin && !OtherPermanentAdmin(u))
                throw Bad("last-admin", "这是最后一个管理员，不能把他改成别的角色（先让另一个人当管理员）", 409);
            if (r.Until is { } t)
            {
                // 已经是临时的，再改还是改回最开始的角色
                u.RevertTo = u.RoleUntil != null ? u.RevertTo : u.Role;
                u.RoleUntil = t;
            }
            else
            {
                u.RoleUntil = null;
                u.RevertTo = null;
            }
            u.Role = r.Role;
            if (u.RoleUntil != null && u.RevertTo == u.Role) { u.RoleUntil = null; u.RevertTo = null; }
            SaveUsers();
            var after = ToDto(u);
            RaiseUsersChanged();
            return (before, after);
        }
    }

    public OneTimePasswordDto Reset(string actorId, string actorSid, string id, ResetUserRequest r)
    {
        if (!r.Login && !r.Sign && !r.LogoutOthers) throw Bad("nothing", "选一下要重设什么");
        string? otp = null;
        DateTimeOffset? exp = null;
        List<string> ended = new();
        UserDto dto;
        lock (_lock)
        {
            var u = Find(id);
            if (r.Login)
            {
                otp = PasswordHasher.OneTimePassword();
                u.PasswordHash = PasswordHasher.Hash(otp, O.PasswordIterations);
                u.MustChangePassword = true;
                u.OneTimeExpiresAt = exp = Now.AddHours(O.OneTimePasswordHours);
                u.FailedLogins = 0;
                u.LockedUntil = null;
            }
            if (r.Sign)
            {
                u.SignHash = null;
                u.SignFailures = 0;
                u.SignLockedUntil = null;
            }
            if (r.LogoutOthers)
                ended = _sessions.Values.Where(s => s.UserId == u.Id && s.Id != actorSid).Select(s => s.Id).ToList();
            SaveUsers();
            dto = ToDto(u);
        }
        EndSessions(ended, "管理员重设了你的密码，请重新登录");
        RaiseUsersChanged();
        return new OneTimePasswordDto(dto, otp, exp);
    }

    public (UserDto Before, UserDto After) Disable(string actorId, string id, DisableUserRequest r)
    {
        if (string.IsNullOrWhiteSpace(r.Reason)) throw Bad("reason-required", "写一下为什么停用");
        List<string> ended = new();
        UserDto before, after;
        lock (_lock)
        {
            var u = Find(id);
            if (u.Id == actorId) throw Bad("self", "不能停用自己", 409);
            if (u.Disabled) throw Bad("already", "这个账号已经停用了", 409);
            if (IsPermanentAdmin(u) && !OtherPermanentAdmin(u))
                throw Bad("last-admin", "这是最后一个管理员，不能停用（先让另一个人当管理员）", 409);
            before = ToDto(u);
            var now = Now;
            var actor = _users.FirstOrDefault(x => x.Id == actorId)?.Name ?? actorId;
            u.DisableReason = r.Reason!.Trim();
            u.DisabledBy = actor;
            if (r.At is { } at && at > now)
            {
                u.DisableAt = at;
            }
            else
            {
                u.Disabled = true;
                u.DisabledAt = now;
                u.DisableAt = null;
                ended = _sessions.Values.Where(s => s.UserId == u.Id).Select(s => s.Id).ToList();
            }
            SaveUsers();
            after = ToDto(u);
        }
        EndSessions(ended, "你的账号被停用了");
        RaiseUsersChanged();
        return (before, after);
    }

    public UserDto Enable(string actorId, string id)
    {
        lock (_lock)
        {
            var u = Find(id);
            if (!u.Disabled && u.DisableAt == null) throw Bad("not-disabled", "这个账号没停用", 409);
            u.Disabled = false;
            u.DisabledAt = null;
            u.DisableAt = null;
            u.DisabledBy = null;
            u.DisableReason = null;
            SaveUsers();
            RaiseUsersChanged();
            return ToDto(u);
        }
    }

    private static bool IsPermanentAdmin(UserRecord u) => u.Role == UserRole.Admin && u.RoleUntil == null && !u.Disabled && u.DisableAt == null;

    private bool OtherPermanentAdmin(UserRecord u) => _users.Any(x => x.Id != u.Id && IsPermanentAdmin(x));

    private UserRecord Find(string id)
        => _users.FirstOrDefault(u => u.Id == id) ?? throw new AuthException(404, "user-not-found", "没有这个人", "没有这个账号");

    private UserRecord NewUser(string? name, string? shortName, string? employeeNo, string? department, string? phone, UserRole role, bool allowRemote)
    {
        name = (name ?? "").Trim();
        var no = (employeeNo ?? "").Trim();
        if (name.Length == 0) throw Bad("name-required", "名字要填");
        if (no.Length == 0) throw Bad("employee-no-required", "工号要填（登录用）");
        if (no.Length > 32 || no.Any(char.IsWhiteSpace)) throw Bad("employee-no-bad", "工号不能有空格，最多 32 个字符");
        if (!Enum.IsDefined(role)) throw Bad("role-unknown", "没有这个角色");
        if (_users.Any(u => string.Equals(u.EmployeeNo, no, StringComparison.OrdinalIgnoreCase)))
            throw Bad("employee-no-taken", $"工号 {no} 已经有人用了", 409);
        return new UserRecord
        {
            Id = "u-" + Convert.ToHexString(RandomNumberGenerator.GetBytes(5)).ToLowerInvariant(),
            Name = name,
            ShortName = Clean(shortName),
            EmployeeNo = no,
            Department = Clean(department),
            Phone = Clean(phone),
            Role = role,
            AllowRemote = allowRemote,
            CreatedAt = Now,
        };
    }

    private static string? Clean(string? s) => string.IsNullOrWhiteSpace(s) ? null : s.Trim();

    private static string? CheckEmail(string? s)
    {
        var e = Clean(s);
        if (e == null) return null;
        if (e.Length > 200 || e.Contains(' ') || !System.Net.Mail.MailAddress.TryCreate(e, out var a) || a.Address != e) throw Bad("email-bad", $"「{(e.Length > 40 ? e[..40] + "…" : e)}」不像邮箱地址");
        return e;
    }

    private static AuthException Bad(string code, string message, int status = 400) => new(status, code, "做不了", message);

    // ================= 实时连接（算「在线」，作废时通知） =================

    public void Attach(string connectionId, string sid)
    {
        lock (_lock) _connections[connectionId] = sid;
        RaiseUsersChanged();
    }

    public void Detach(string connectionId)
    {
        bool removed;
        lock (_lock) removed = _connections.Remove(connectionId);
        if (removed) RaiseUsersChanged();
    }

    public IReadOnlyList<string> ConnectionsOf(IEnumerable<string> sids)
    {
        var set = sids.ToHashSet(StringComparer.Ordinal);
        lock (_lock) return _connections.Where(kv => set.Contains(kv.Value)).Select(kv => kv.Key).ToList();
    }

    private void EndSessions(IReadOnlyCollection<string> sids, string reason)
    {
        if (sids.Count == 0) return;
        lock (_lock)
        {
            foreach (var s in sids) _sessions.Remove(s);
            SaveSessions();
        }
        try { SessionsEnded?.Invoke(this, new SessionsEndedEventArgs(sids.ToList(), reason)); }
        catch (Exception ex) { _logger.LogError(ex, "通知登录作废时出错"); }
        RaiseUsersChanged();
    }

    private void RaiseUsersChanged()
    {
        try { UsersChanged?.Invoke(this, EventArgs.Empty); }
        catch (Exception ex) { _logger.LogError(ex, "账号变化的订阅方出错"); }
    }

    // ================= 定时：临时角色到期、定好日子的停用、登录到期 =================

    internal void Tick()
    {
        var now = Now;
        var writes = new List<AuditWrite>();
        var ended = new List<string>();
        lock (_lock)
        {
            var dirty = false;
            foreach (var u in _users)
            {
                if (u.RoleUntil is { } until && now >= until && u.RevertTo is { } back)
                {
                    var from = u.Role;
                    u.Role = back;
                    u.RoleUntil = null;
                    u.RevertTo = null;
                    dirty = true;
                    writes.Add(new AuditWrite(AuditLog.SystemUser, AuditLog.System, null, "临时角色到期改回", u.Name,
                        null, $"{Permissions.RoleName(from)} → {Permissions.RoleName(back)}"));
                }
                if (!u.Disabled && u.DisableAt is { } at && now >= at)
                {
                    u.Disabled = true;
                    u.DisabledAt = at;
                    u.DisableAt = null;
                    dirty = true;
                    ended.AddRange(_sessions.Values.Where(s => s.UserId == u.Id).Select(s => s.Id));
                    writes.Add(new AuditWrite(AuditLog.SystemUser, AuditLog.System, null, "停用账号", u.Name,
                        $"到了定好的日子（{u.DisabledBy} 定的）：{u.DisableReason}"));
                }
            }
            if (dirty) SaveUsers();
            var expired = _sessions.Values.Where(s => now >= s.ExpiresAt).Select(s => s.Id).ToList();
            ended.AddRange(expired);
        }
        foreach (var w in writes)
        {
            _logger.LogInformation("{Action}：{Target} {Change}", w.Action, w.Target, w.Change);
            _audit.Write(w);
        }
        EndSessions(ended.Distinct().ToList(), "登录到期或者账号被停用了");
        if (writes.Count > 0) RaiseUsersChanged();
    }

    protected override async Task ExecuteAsync(CancellationToken stoppingToken)
    {
        while (!stoppingToken.IsCancellationRequested)
        {
            try { Tick(); }
            catch (Exception ex) { _logger.LogError(ex, "检查账号到期出错"); }
            try { await Task.Delay(TimeSpan.FromSeconds(15), _time, stoppingToken).ConfigureAwait(false); }
            catch (OperationCanceledException) { break; }
        }
    }

    // ================= 转换、存盘 =================

    private UserDto ToDto(UserRecord u)
    {
        var now = Now;
        var connected = _connections.Values.ToHashSet(StringComparer.Ordinal);
        var live = _sessions.Values.Where(s => s.UserId == u.Id && now < s.ExpiresAt && (connected.Contains(s.Id) || now - s.LastSeen < OnlineWindow)).ToList();
        return new UserDto(u.Id, u.Name, u.ShortName, u.EmployeeNo, u.Department, u.Phone, u.Role, u.RoleUntil, u.RevertTo, u.AllowRemote,
            u.SignHash != null, u.MustChangePassword, u.Disabled, u.DisabledAt, u.DisabledBy, u.DisableReason, u.DisableAt,
            u.LastLoginAt, u.LastLoginWhere, live.Count > 0, live.Select(s => s.IsField ? AuditLog.Field : s.Ip).Distinct().ToList(), u.CreatedAt, u.Email);
    }

    private static string PathOf(string file) => Path.IsPathRooted(file) ? file : Path.Combine(AppContext.BaseDirectory, file);

    private byte[] LoadKey()
    {
        var path = PathOf(O.KeyFile);
        try
        {
            if (File.Exists(path))
            {
                var key = File.ReadAllBytes(path);
                if (key.Length >= 32) return key;
            }
            var fresh = RandomNumberGenerator.GetBytes(32);
            Directory.CreateDirectory(Path.GetDirectoryName(path)!);
            File.WriteAllBytes(path, fresh);
            _logger.LogInformation("生成了登录凭证的密钥：{Path}", path);
            return fresh;
        }
        catch (Exception ex) when (ex is IOException or UnauthorizedAccessException)
        {
            // 存不下：这次启动用临时密钥，重启后所有人要重新登录
            _logger.LogError(ex, "登录凭证的密钥存不下（{Path}），这次先用临时的，重启后要重新登录", path);
            return RandomNumberGenerator.GetBytes(32);
        }
    }

    private void Load()
    {
        try
        {
            var path = PathOf(O.UsersFile);
            if (File.Exists(path)) _users = JsonSerializer.Deserialize<List<UserRecord>>(File.ReadAllText(path), Json) ?? new();
        }
        catch (Exception ex) when (ex is IOException or JsonException)
        {
            // 账号文件坏了不能当成「没有账号」（那样谁都能在现场建管理员），所以停下
            _logger.LogCritical(ex, "账号文件读不了");
            throw new InvalidOperationException("账号文件 " + O.UsersFile + " 读不了，先修好或者从备份恢复再启动", ex);
        }
        try
        {
            var path = PathOf(O.SessionsFile);
            if (File.Exists(path))
            {
                var now = Now;
                foreach (var s in JsonSerializer.Deserialize<List<SessionRecord>>(File.ReadAllText(path), Json) ?? new())
                    if (now < s.ExpiresAt && _users.Any(u => u.Id == s.UserId && !u.Disabled))
                    {
                        s.LastSeen = DateTimeOffset.MinValue;
                        _sessions[s.Id] = s;
                    }
            }
        }
        catch (Exception ex) when (ex is IOException or JsonException)
        {
            _logger.LogError(ex, "登录记录读不了，大家重新登录一次");
        }
        _logger.LogInformation("账号：{Users} 个，登录着的 {Sessions} 个", _users.Count, _sessions.Count);
    }

    private void SaveUsers() => Write(PathOf(O.UsersFile), JsonSerializer.Serialize(_users, Json));

    private void SaveSessions() => Write(PathOf(O.SessionsFile), JsonSerializer.Serialize(_sessions.Values.ToList(), Json));

    private void Write(string path, string text)
    {
        try
        {
            Directory.CreateDirectory(Path.GetDirectoryName(path)!);
            var tmp = path + ".tmp";
            File.WriteAllText(tmp, text);
            File.Move(tmp, path, overwrite: true);
        }
        catch (Exception ex) when (ex is IOException or UnauthorizedAccessException)
        {
            _logger.LogError(ex, "保存 {Path} 失败", path);
        }
    }

    internal sealed class UserRecord
    {
        public string Id { get; set; } = "";
        public string Name { get; set; } = "";
        public string? ShortName { get; set; }
        public string EmployeeNo { get; set; } = "";
        public string? Department { get; set; }
        public string? Phone { get; set; }
        public string? Email { get; set; }
        public UserRole Role { get; set; }
        public DateTimeOffset? RoleUntil { get; set; }
        public UserRole? RevertTo { get; set; }
        public bool AllowRemote { get; set; }
        public string? PasswordHash { get; set; }
        public string? SignHash { get; set; }
        public bool MustChangePassword { get; set; }
        public DateTimeOffset? OneTimeExpiresAt { get; set; }
        public bool Disabled { get; set; }
        public DateTimeOffset? DisabledAt { get; set; }
        public string? DisabledBy { get; set; }
        public string? DisableReason { get; set; }
        public DateTimeOffset? DisableAt { get; set; }
        public DateTimeOffset? LastLoginAt { get; set; }
        public string? LastLoginWhere { get; set; }
        public int FailedLogins { get; set; }
        public DateTimeOffset? LockedUntil { get; set; }
        public int SignFailures { get; set; }
        public DateTimeOffset? SignLockedUntil { get; set; }
        public DateTimeOffset CreatedAt { get; set; }
        public string? CreatedBy { get; set; }
    }

    internal sealed class SessionRecord
    {
        public string Id { get; set; } = "";
        public string UserId { get; set; } = "";
        public DateTimeOffset CreatedAt { get; set; }
        public DateTimeOffset ExpiresAt { get; set; }
        public bool IsField { get; set; }
        public string Ip { get; set; } = "";
        public string? TerminalId { get; set; }
        [JsonIgnore] public DateTimeOffset LastSeen { get; set; }
    }
}

public sealed class SessionsEndedEventArgs : EventArgs
{
    public SessionsEndedEventArgs(IReadOnlyList<string> sessionIds, string reason)
    {
        SessionIds = sessionIds;
        Reason = reason;
    }

    public IReadOnlyList<string> SessionIds { get; }
    public string Reason { get; }
}
