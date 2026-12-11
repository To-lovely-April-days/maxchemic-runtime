namespace MaxChemical.Contracts;

// 报警（架构 4.6，精简版）。级别按设计稿分三级（严重 / 警告 / 提示）；架构文档写的是四级，
// 需要第四级时在后面加，不改已有的值。

public enum AlarmPriority { Critical, Warning, Info }

/// <summary>ISA-18.2：没确认 → 已确认 →（条件消失）结束；条件先消失、还没人确认的是「恢复了没确认」，确认以后结束。</summary>
public enum AlarmState { ActiveUnacked, ActiveAcked, ReturnedUnacked, Ended }

public enum AlarmSource
{
    // 读数超过 / 低于报警规则的限值
    TagLimit,
    // 设备连不上（监督器把它标成 Faulted）
    Communication,
    // 流程出错停下了
    Flow,
    // Runtime 自己的事：数据记录写不进数据库……
    System,
}

public sealed record AlarmDto(
    string Id,
    // 同一个来源的报警用同一个 Key（比如 "tag:sic1.T1:High"），结束以后再来是新的一条
    string Key,
    AlarmSource Source,
    AlarmPriority Priority,
    // 给人看的一句话：「T1 超上限」「通讯中断」「流程出错停下了」
    string Title,
    string? DeviceId,
    string? DeviceName,
    string? Tag,
    string? Unit,
    // 报出来那一刻的值（现在的值看 Tag）
    double? Value,
    double? Limit,
    // 规则写成人话：「T1 超过 80 ℃ 持续 5 s 就报，回到 78 ℃ 以下才解除」
    string Rule,
    AlarmState State,
    bool Shelved,
    DateTimeOffset RaisedAt,
    DateTimeOffset? ReturnedAt,
    DateTimeOffset? AckedAt,
    string? AckedBy,
    DateTimeOffset? ShelvedUntil,
    string? ShelvedBy,
    string? ShelveReason,
    DateTimeOffset? EndedAt,
    // 报出来时流程在做什么（「升温后连续反应 · 第 3 遍 · 读温度」）、出错原因等
    string? Context,
    // 同一个 Key 今天第几次
    int TimesToday,
    // 消音了（现场蜂鸣器不再为这条响；确认是另一回事）。同一条又报出来会再响
    DateTimeOffset? SilencedAt = null,
    string? SilencedBy = null)
{
    /// <summary>现场蜂鸣器要不要为这条响：没确认（在报着的、恢复了还没人确认的都算，比如「流程出错停下了」）、没屏蔽、没消音，提示级的不响。</summary>
    public bool Sounding => State is AlarmState.ActiveUnacked or AlarmState.ReturnedUnacked && !Shelved && SilencedAt == null && Priority != AlarmPriority.Info;
}

/// <summary>读数报警规则：Direction High = 超过上限报，Low = 低于下限报。HH / H / L / LL 就是同一个 Tag 上的几条规则。</summary>
public sealed record AlarmRuleDto(
    string Id,
    string Tag,
    string Direction,
    double Limit,
    // 回到限值以内多少才解除（防止在限值附近来回报）
    double Deadband,
    // 超限持续多少秒才报（防止一下子的跳动）
    double DelaySeconds,
    AlarmPriority Priority,
    // 不填就按「T1 超上限」这样生成
    string? Title,
    bool Enabled);

public sealed record AlarmAckRequest(string? Operator = null);

public sealed record AlarmShelveRequest(string Reason, double Minutes, string? Operator = null);
