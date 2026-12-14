namespace MaxChemical.Contracts;

// 实时数据中心（Tag Store，架构 4.3）对外的数据。
// Tag 命名：{设备ID}.{参数名}，例如 chiller-01.SupplyTemp；以后变量用 var.{名称}，系统状态用 sys.*。

/// <summary>
/// 一个值可不可信。规则：界面绝不能把 Stale 或 Bad 的值当成正常值显示。
/// </summary>
public enum TagQuality
{
    // 设备在线、按时更新
    Good,
    // 超过有效期没有更新（采集停了、设备卡住）
    Stale,
    // 通讯失败：设备掉线、重连中或通讯故障
    Bad,
    // 来自模拟模式的设备，不是真实读数
    Simulated,
}

/// <summary>一个 Tag 的当前值。Value 是数字、true/false 或字符串。Choices：这个值其实是状态码时，每个数是什么意思（界面上显示成字）；不是就是 null。</summary>
public sealed record TagDto(
    string Tag,
    string? DeviceId,
    string Name,
    string DisplayName,
    string Unit,
    object? Value,
    DateTimeOffset Timestamp,
    TagQuality Quality,
    IReadOnlyList<ParameterChoiceDto>? Choices = null);

/// <summary>一个 Tag 最近一段时间的数值（只有数值型 Tag 有历史）。点太多时按时间分段、每段保留最小和最大值。</summary>
public sealed record TagHistoryDto(string Tag, string Unit, IReadOnlyList<TagPointDto> Points);

public sealed record TagPointDto(DateTimeOffset T, double V, TagQuality Q);

/// <summary>SignalR RuntimeHeartbeat：每隔几秒一次，客户端靠它判断「Runtime 失联」。</summary>
public sealed record RuntimeHeartbeatDto(DateTimeOffset At, DateTimeOffset StartedAt);
