namespace MaxChemical.Contracts;

// 通知（画板 Helm-SetNotify：设置 · 通知）

/// <summary>
/// 一个发通知的地方。Kind：wecom 企业微信群机器人 / dingtalk 钉钉群机器人 / feishu 飞书群机器人 / webhook 通用 JSON / email 邮件（SMTP）。
/// 机器人的地址里带着密钥、SMTP 密码：都只进不出（HasSecret + Hint 给界面看）。
/// </summary>
public sealed record NotifyChannelDto(
    string Id,
    string Kind,
    string Name,
    bool Enabled,
    bool HasSecret,
    // 「qyapi.weixin.qq.com …a1b2」这样，给人认是哪一个
    string? Hint,
    // 群里 @ 谁（企业微信、钉钉填手机号，逗号隔开；all = 所有人）
    string? Mention,
    // 钉钉 / 飞书填了加签密钥
    bool HasSign,
    // 邮件
    string? SmtpHost,
    int? SmtpPort,
    bool SmtpStartTls,
    string? SmtpUser,
    string? From,
    IReadOnlyList<string> To,
    string? UpdatedBy,
    DateTimeOffset? UpdatedAt,
    // 邮件：465 那种一连上就加密（SSL）；和 STARTTLS 二选一
    bool SmtpSsl = false);

/// <summary>
/// 加 / 改一个。Url：机器人或 webhook 的地址（含密钥）；SignSecret：钉钉 / 飞书「加签」的密钥；Password：SMTP 密码。
/// 这三个 null 不改原来的，"" 清掉。
/// </summary>
public sealed record SaveNotifyChannelRequest(
    string? Id,
    string Kind,
    string Name,
    bool Enabled,
    string? Url,
    string? SignSecret,
    string? Mention,
    string? SmtpHost,
    int? SmtpPort,
    bool SmtpStartTls,
    string? SmtpUser,
    string? Password,
    string? From,
    IReadOnlyList<string>? To,
    // 邮件：一连上就加密（SSL，一般是 465 端口）；和 SmtpStartTls 二选一
    bool SmtpSsl = false);

/// <summary>
/// 一种事发到哪几个地方。Event：alarm.critical 严重报警（含联锁触发）/ alarm.warning 警告 / interaction 等人确认 /
/// run.ended 流程做完或出错停了 / doe.await DOE 等填结果 / review 流程审核（提交、退回、发布）。
/// </summary>
/// <param name="ToPeople">也发给和这件事有关的人（现在只有流程审核：提交了 → 交给的审核人；退回、发布了 → 起草的人）。</param>
/// <param name="ToDuty">也发给现在当班的人（值班表）：严重报警、警告、等人确认、做完了可以勾。</param>
public sealed record NotifyRuleDto(string Event, IReadOnlyList<string> ChannelIds, bool ToPeople = false, bool ToDuty = false);

/// <summary>
/// 值班表的一班：哪几天（0 = 周日 … 6 = 周六）、几点到几点（Start 比 End 晚就是跨半夜：从那天 Start 到第二天 End；一样就是全天）、谁。
/// </summary>
public sealed record DutyShiftDto(string Id, string Name, IReadOnlyList<int> Days, string Start, string End, IReadOnlyList<string> UserIds);

public sealed record SaveDutyRequest(IReadOnlyList<DutyShiftDto> Shifts);

/// <summary>
/// 严重报警没人确认：报出来 Minutes 分钟还没人在报警中心确认，就再提醒一次（发到「严重报警」勾的地方、当班的人），
/// 每隔 Minutes 分钟一次，最多 Times 次；每一次再多找 UserIds 里的下一个人（第 1 次找第 1 个，人不够就一直找最后一个）。
/// </summary>
public sealed record NotifyEscalateDto(bool Enabled, int Minutes, int Times, IReadOnlyList<string> UserIds);

/// <summary>
/// 发给人怎么发：Robot 是哪个企业微信 / 钉钉群机器人（在群里 @ 这个人的手机号），Email 是哪个邮件地方（用它的服务器发到这个人的邮箱）。
/// 都空着就发不了给人。账号里填了手机号 / 邮箱的人才收得到。
/// </summary>
public sealed record NotifyPeopleDto(string? RobotId, string? EmailId);

/// <summary>流程里「发通知」选人用：名字、有没有手机号 / 邮箱（不给号码本身）。</summary>
public sealed record NotifyPersonDto(string Id, string Name, bool HasPhone, bool HasEmail);

/// <summary>夜里：Start–End 之间只发严重报警，别的攒到 End 一起发一条；Weekend=true 周末全天按夜里算。</summary>
public sealed record NotifyQuietDto(bool Enabled, string Start, string End, bool Weekend);

public sealed record NotifySettingsDto(
    IReadOnlyList<NotifyChannelDto> Channels,
    IReadOnlyList<NotifyRuleDto> Rules,
    NotifyQuietDto Quiet,
    NotifyPeopleDto People,
    IReadOnlyList<DutyShiftDto> Duty,
    // 现在当班的人（名字）
    IReadOnlyList<string> OnDutyNow,
    NotifyEscalateDto Escalate,
    // 暂停超过几分钟算「停太久了」
    int PauseMinutes,
    // 攒着等早上发的有几条
    int Held,
    IReadOnlyList<NotifyLogDto> Recent,
    string? UpdatedBy,
    DateTimeOffset? UpdatedAt);

public sealed record SaveNotifyRulesRequest(IReadOnlyList<NotifyRuleDto> Rules, NotifyQuietDto Quiet, NotifyPeopleDto? People = null, NotifyEscalateDto? Escalate = null, int? PauseMinutes = null);

/// <summary>运行页「暂停中」用：停超过几分钟提醒、发到哪（地方的名字，勾了当班的人就加一个「当班的人」）。To 空着就是不提醒。</summary>
public sealed record NotifyPauseBriefDto(int Minutes, IReadOnlyList<string> To);

/// <summary>发过的一条（最近 100 条）：Ok=false 时 Error 写为什么。</summary>
public sealed record NotifyLogDto(DateTimeOffset At, string Event, string ChannelId, string ChannelName, string Title, bool Ok, string? Error, int Tries);

public sealed record NotifyTestResultDto(bool Ok, string Text);

/// <summary>流程里「发通知」选地方用：只有名字和发法，不带地址（登录了就能看）。</summary>
public sealed record NotifyChannelBriefDto(string Id, string Kind, string Name, bool Enabled);
