namespace MaxChemical.Contracts;

// 账号、登录、权限、电子签名（架构 4.10）。
// 本地账号：工号 + 密码登录，密码加盐哈希存；签名密码和登录密码分开，第一次签名时自己设。
// 角色四种：只能看 / 操作员 / 工艺员 / 管理员。每种角色能做什么见 GET /auth/permissions。

public enum UserRole
{
    // 只能看
    Viewer,
    // 操作员：开始 / 暂停流程、回复等待、确认报警、调试设备
    Operator,
    // 工艺员：另外还能改项目（画布、流程）、屏蔽报警
    Engineer,
    // 管理员：另外还能改报警规则、管理账号（都要签名）
    Admin,
}

/// <summary>签名的意思：我执行这个操作 / 我审核过 / 我批准。</summary>
public enum SignatureMeaning { Execute, Review, Approve }

/// <summary>要签名的请求在 JSON 正文里带上：{ "signature": { "password": "…", "meaning": "Execute" }, "reason": "…" }。</summary>
public sealed record SignatureRequest(string? Password, SignatureMeaning? Meaning);

public sealed record UserDto(
    string Id,
    // 真名「李娜」
    string Name,
    // 称呼「李工」，可以不填
    string? ShortName,
    // 工号，登录用，不能重复
    string EmployeeNo,
    string? Department,
    string? Phone,
    // 现在的角色（临时改的也算）
    UserRole Role,
    // 临时角色到这个时间自动改回 RevertTo；一直有效时为 null
    DateTimeOffset? RoleUntil,
    UserRole? RevertTo,
    // 办公室电脑（远程）能不能登录；现场工作站总是能用
    bool AllowRemote,
    // 签名密码设了没有（没设的第一次签名时自己设）
    bool SignPasswordSet,
    // 下次登录必须先改密码（管理员给了一次性密码）
    bool MustChangePassword,
    bool Disabled,
    DateTimeOffset? DisabledAt,
    string? DisabledBy,
    string? DisableReason,
    // 定好了哪天停用（还没到）
    DateTimeOffset? DisableAt,
    DateTimeOffset? LastLoginAt,
    // 上次在哪登录：「现场工作站」或 IP
    string? LastLoginWhere,
    // 现在有没有登录着（有没过期的登录，最近 2 分钟有动静或者实时连接连着）
    bool Online,
    // 在线的话在哪：「现场工作站」「192.168.1.20」，可能不止一处
    IReadOnlyList<string> OnlineWhere,
    DateTimeOffset CreatedAt,
    // 邮箱（通知发给这个人时用），可以不填
    string? Email = null);

/// <summary>GET /auth/status：登录页先问这个。没有任何账号时 NeedsSetup=true，要在现场工作站上建第一个管理员。</summary>
public sealed record AuthStatusDto(bool NeedsSetup, bool IsField, int MinPasswordLength, string Station);

/// <summary>POST /auth/setup：建第一个管理员（只在一个账号都没有时、只能在现场工作站上做）。</summary>
public sealed record SetupRequest(string Name, string? ShortName, string EmployeeNo, string? Department, string Password, bool AllowRemote = true);

public sealed record LoginRequest(string EmployeeNo, string Password);

/// <summary>登录成功：Token 放在 Authorization: Bearer 里；MustChangePassword=true 时先改密码才能做别的。</summary>
public sealed record LoginResponse(string Token, DateTimeOffset ExpiresAt, MeDto Me, bool MustChangePassword);

/// <summary>GET /auth/me：我是谁、在哪、能做什么。</summary>
public sealed record MeDto(
    UserDto User,
    // 界面上显示的名字（称呼，没有就是真名）
    string DisplayName,
    bool IsField,
    // 「现场工作站」或 IP
    string Where,
    DateTimeOffset LoginAt,
    DateTimeOffset ExpiresAt,
    // 我能做的事（PermissionRowDto.Key），值是 "yes" / "field" / "sign"
    IReadOnlyDictionary<string, string> Can);

public sealed record UnlockRequest(string Password);
public sealed record ChangePasswordRequest(string Old, string New);
public sealed record SetSignPasswordRequest(string LoginPassword, string NewSignPassword);

/// <summary>
/// 权限表的一行。Cells 按角色给 "no"（不能做）/ "yes"（能做）/ "field"（能做，但要有控制权：现场工作站，或者远程申请到了控制）/ "sign"（能做，要签名）。
/// Where："any" 在哪都行；"control" 要有控制权；"field" 只能在现场工作站做。Sign：要签名；Reason：要写原因。
/// </summary>
public sealed record PermissionRowDto(
    string Key,
    string Group,
    string Action,
    IReadOnlyDictionary<UserRole, string> Cells,
    string Where,
    bool Sign,
    bool Reason);

public sealed record PermissionMatrixDto(IReadOnlyList<PermissionRowDto> Rows, IReadOnlyDictionary<UserRole, string> RoleNames);

// ---- 管理账号（管理员 + 签名） ----

public sealed record CreateUserRequest(string Name, string? ShortName, string EmployeeNo, string? Department, string? Phone, UserRole Role, bool AllowRemote, string? Email = null);

/// <summary>加人 / 重设登录密码的结果：一次性密码只在这里出现一次，不存明文、不记审计。</summary>
public sealed record OneTimePasswordDto(UserDto User, string? OneTimePassword, DateTimeOffset? ExpiresAt);

/// <param name="Email">null 不改，"" 清掉。</param>
public sealed record UpdateUserRequest(string Name, string? ShortName, string? Department, string? Phone, bool AllowRemote, string? Email = null);

/// <summary>改角色。Until 给了就是临时的，到时间自动改回原来的角色。Reason 必填。</summary>
public sealed record ChangeRoleRequest(UserRole Role, DateTimeOffset? Until, string? Reason);

/// <summary>重设：Login 登录密码（给一次性密码），Sign 签名密码（清掉，她下次签名时自己设），LogoutOthers 把她在别的电脑上的登录都退出。</summary>
public sealed record ResetUserRequest(bool Login, bool Sign, bool LogoutOthers);

/// <summary>停用：At 不给或已经过了就马上停用（她登录着的会被退出）；给了将来的时间就到那天停用。Reason 必填。</summary>
public sealed record DisableUserRequest(string? Reason, DateTimeOffset? At);
