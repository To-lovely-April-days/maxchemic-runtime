namespace MaxChemical.Contracts;

// 联锁（画板 Helm-Interlock / InterlockEdit / IlBypass / IlReset）。
// 在这台 Runtime 里执行（每 0.5 s 查一次），不是 PLC / 安全系统里的硬联锁：Runtime 停了它也就不管了。

/// <summary>
/// 原因：某个读数超上限（above）/ 低于下限（below），或者某台设备断了（disconnected）。
/// Tag 是 "{设备ID}.{参数名}"；断线时只看 DeviceId。
/// </summary>
public sealed record InterlockCauseDto(string Kind, string DeviceId, string? Tag, double? Limit);

/// <summary>
/// 一条联锁（因果表的一行）。触发时：SafeDevices 里的设备进入安全状态（驱动里定义的安全动作，没有的停掉正在做的事），
/// Alarm 报严重报警，PauseFlow 让正在跑的流程暂停。Reset：auto 条件恢复就解除；field 要人到现场复位。
/// </summary>
public sealed record InterlockRuleDto(
    int Number,
    string Name,
    InterlockCauseDto Cause,
    double DelaySeconds,
    IReadOnlyList<string> SafeDevices,
    bool Alarm,
    bool PauseFlow,
    string Reset,
    bool Enabled = true,
    string? UpdatedBy = null,
    DateTimeOffset? UpdatedAt = null);

public sealed record InterlockBypassDto(DateTimeOffset At, DateTimeOffset Until, string Reason, string By, string ApprovedBy);

/// <summary>
/// 一条联锁现在的情况：Armed 待命 / Counting 条件成立、在等持续时间 / Tripped 已触发（条件还在）/ AwaitReset 条件恢复了、等人复位 /
/// Disabled 停用。Bypass 不为空是旁路中（照样报警，但不动设备、不暂停流程）。
/// </summary>
public sealed record InterlockStateDto(
    int Number,
    string State,
    DateTimeOffset? Since,
    DateTimeOffset? TrippedAt,
    DateTimeOffset? ClearedAt,
    // 触发那一刻的读数（断线是 null）
    double? TripValue,
    // 触发时做了什么：「高温炉进入安全状态 · 报警 · 流程暂停」；哪台没做成也写上
    string? Done,
    IReadOnlyList<SafeStateResultDto> Results,
    InterlockBypassDto? Bypass,
    // 现在的读数（看不到 / 断了是 null）和一句话：「T1 82.4 ℃」「还断着 · 3 min」
    double? Value,
    string? Now,
    string? LastReset);

/// <summary>联锁表：规则、每条的情况、表的版本（每存一次 +1）。</summary>
public sealed record InterlocksDto(IReadOnlyList<InterlockRuleDto> Rules, IReadOnlyList<InterlockStateDto> States, int Version, string? UpdatedBy, DateTimeOffset? UpdatedAt,
    InterlockTestRunDto? LastTest = null);

/// <summary>
/// 全部测试的一条：Result = pass 通过 / fail 没通过 / skip 没测（停用的）。Text 写查了什么、哪里不对。
/// </summary>
public sealed record InterlockTestItemDto(int Number, string Name, string Result, string Text);

/// <summary>
/// 全部测试（画板 Helm-Interlock「上次全部测试」）：每一条都假设条件成立 / 不成立各算一遍，再查用到的设备、读数还在不在。
/// 不会真的发给设备（不让设备进安全状态、不报警、不停流程）。TableVersion 是测的时候联锁表的版本：之后表改过就算旧的。
/// </summary>
public sealed record InterlockTestRunDto(DateTimeOffset At, string By, int TableVersion, int Passed, int Failed, int Skipped, IReadOnlyList<InterlockTestItemDto> Items);

/// <summary>加一条 / 改一条（Number 为 0 是新加）。正文另带签名和原因。</summary>
/// <param name="Version">打开编辑时联锁表的版本；不一样就不让存（别人改过）。</param>
public sealed record SaveInterlockRequest(InterlockRuleDto Rule, int? Version = null);

/// <summary>旁路：原因必填，最长 4 h；第二个人（批准）用自己的工号和签名密码，不能是同一个人。正文另带申请人的签名。</summary>
public sealed record BypassInterlockRequest(string Reason, double Minutes, string ApproverEmployeeNo, string ApproverPassword);

/// <summary>现场复位：查过了哪几项、备注。正文另带签名。</summary>
public sealed record ResetInterlockRequest(IReadOnlyList<string> Checked, string? Note);

/// <summary>试一下：假设读数是 Value（断线类的看 Disconnected），这条联锁会不会触发、会做什么。不会真的发给设备。</summary>
public sealed record TestInterlockRequest(InterlockRuleDto Rule, double? Value, bool Disconnected = false);

public sealed record TestInterlockResultDto(bool WouldTrip, string Text);
