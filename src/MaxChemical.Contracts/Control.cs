namespace MaxChemical.Contracts;

// 控制权（架构 4.5）。同一时间只有一处能操作：默认是现场工作站（Runtime 本机上的界面）；
// 远程终端只能看，要操作得先申请、现场同意，现场随时能收回；远程断线、到时间，控制自动交回现场。急停不需要控制权。

/// <summary>远程能申请做的事。</summary>
public enum ControlScope
{
    // 暂停、接着跑
    PauseResume,
    // 回复等待 / 确认这类请求（跳过等待、确认继续……）
    Respond,
    // 停止整个流程（现场同意时要再确认一次）
    Stop,
}

public enum ControlRequestStatus { Pending, Granted, Denied, TimedOut, Cancelled }

/// <summary>控制权最近一次易手：远程那边据此显示「被收回了」「断线，交回现场了」「现场没同意」等。</summary>
public enum ControlChangeKind { Granted, Denied, TimedOut, Cancelled, Released, TakenBack, Lost, Expired }

public sealed record RemoteControlDto(
    string TerminalId,
    string? User,
    string Ip,
    IReadOnlyList<ControlScope> Scopes,
    DateTimeOffset Since,
    // 到这个时间自动交回；「到流程结束」时为 null
    DateTimeOffset? Until,
    bool UntilRunEnds,
    // 这台远程终端现在连着没有（断了一会儿会自动交回现场）
    bool Connected);

public sealed record ControlRequestDto(
    string Id,
    string TerminalId,
    string? User,
    string Ip,
    IReadOnlyList<ControlScope> Scopes,
    // 要多久（分钟）；「到流程结束」时为 null
    double? Minutes,
    bool UntilRunEnds,
    string Reason,
    DateTimeOffset RequestedAt,
    // 现场多久没回应就算没同意
    DateTimeOffset Deadline,
    ControlRequestStatus Status,
    string? DenyReason);

public sealed record ControlChangeDto(ControlChangeKind Kind, DateTimeOffset At, string? By, string? Reason, string? TerminalId);

public sealed record ControlStateDto(
    // "Field"：现场工作站在控制；"Remote"：远程终端在控制（见 Remote）
    string Holder,
    RemoteControlDto? Remote,
    // 正在等现场回应的申请（同一时间只有一个），或者刚结束的那个（看 Status）
    ControlRequestDto? Request,
    ControlChangeDto? LastChange,
    // Runtime 配置里开放了远程控制没有（默认没开放：远程只能看）
    bool RemoteAllowed,
    // 现场工作站上登录的人（界面显示「现场工作站 · 张工」）
    string? FieldUser);

/// <summary>GET /control/me：这个终端是谁、现在能不能操作。</summary>
public sealed record ControlMeDto(string TerminalId, bool IsField, bool CanOperate, IReadOnlyList<ControlScope> Scopes, string? Why);

public sealed record ControlAskRequest(IReadOnlyList<ControlScope> Scopes, double? Minutes, bool UntilRunEnds, string Reason, string? User);
public sealed record ControlAnswerRequest(string? User, string? Reason);
