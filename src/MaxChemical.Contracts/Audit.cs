namespace MaxChemical.Contracts;

// 审计记录（架构 4.10）：每个写操作都记——谁、什么时候、在哪、做了什么、对什么、为什么、改了什么、签没签名、结果。
// 只追加不修改；每条带上一条的指纹（哈希链），中间删一条或改一个字，后面都会对不上。

public sealed record AuditUserDto(string? Id, string Name);

public sealed record AuditSignatureDto(SignatureMeaning Meaning, string Signer);

public sealed record AuditEntryDto(
    long Seq,
    DateTimeOffset At,
    // 谁；系统自己做的（到时间交回控制、临时角色到期……）是 { Id: null, Name: "系统" }
    AuditUserDto User,
    // 「现场工作站」或 IP
    string Terminal,
    string? Ip,
    // 做了什么：「开始流程」「停止整个流程」「确认报警」「登录失败」……
    string Action,
    // 对什么：「升温后连续反应 · RUN-…」「T1 超上限」「李娜」
    string? Target,
    string? Reason,
    // 改了什么：「85 → 80 ℃」「操作员 → 工艺员」
    string? Change,
    AuditSignatureDto? Signature,
    bool Ok,
    // 「做了」或「没让做：<为什么>」
    string Result,
    string PrevHash,
    string Hash);

public sealed record AuditPageDto(int Total, int Offset, int Limit, IReadOnlyList<AuditEntryDto> Items);

/// <summary>GET /audit/verify：从头重算一遍指纹。Ok=false 时 BrokenAtSeq 是第一条对不上的。</summary>
public sealed record AuditVerifyDto(bool Ok, long Count, DateTimeOffset CheckedAt, long? BrokenAtSeq, string? Problem);
