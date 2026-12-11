namespace MaxChemical.Contracts;

/// <summary>
/// 一种原料 / 试剂（画板 Helm-Materials / Helm-MatNew）。
/// Track：flow = 按泵的实际流量往下扣（Tag 是那台泵的流量读数，mL/min）；reading = 直接用一个读数（天平、钢瓶压力表）；manual = 补料时手填。
/// </summary>
public sealed record MaterialDto(
    // M-0001；新建时传空
    string Id,
    string Name,
    // solution 溶液 / pure 纯试剂 / gas 气体 / solid 固体或催化剂
    string Kind,
    double? Conc,
    string? ConcUnit,
    string? Solvent,
    // 装在哪台设备上（不接设备的为空，比如在试剂柜里）
    string? DeviceId,
    // 设备上哪个口 / 哪几路，或者「试剂柜」
    string? Where,
    // 容器：2 L 瓶、40 L 钢瓶
    string? Container,
    double Amount,
    double? Capacity,
    string Unit,
    double? LowAt,
    string Track,
    string? Tag,
    string? Batch,
    string? PreparedBy,
    // yyyy-MM-dd
    string? Expiry,
    IReadOnlyList<string> Hazards,
    string? UpdatedBy = null,
    DateTimeOffset? UpdatedAt = null,
    // 余量最后一次变是什么时候（流量扣的、读数的、补料的）
    DateTimeOffset? AmountAt = null,
    // 读数类：读数现在读不到时的说明
    string? TrackProblem = null);

public sealed record MaterialsDto(IReadOnlyList<MaterialDto> Items, DateTimeOffset Now);

public sealed record SaveMaterialRequest(MaterialDto Material);

/// <param name="Added">加了多少（和余量同一单位）。</param>
/// <param name="SetTo">直接改成多少（换了一整瓶 / 一个钢瓶，或者盘点）；和 Added 二选一。</param>
public sealed record RefillMaterialRequest(double? Added, double? SetTo, bool NewBatch, string? Batch, string? Expiry, string? Note);

/// <summary>排着的一个流程预计要用多少某种原料。Amount 为空 = 算不出（Why 写为什么）。Rough：里面有按 5 min、按 3 遍这样估的。</summary>
public sealed record MaterialNeedDto(string MaterialId, double? Amount, string Unit, string? Why, bool Rough);

/// <summary>队列里的一行要用哪些原料（不用的不列）。Why：整个流程算不出的原因（编译不了…）。</summary>
public sealed record QueueNeedDto(string ItemId, string ProjectId, IReadOnlyList<MaterialNeedDto> Needs, string? Why);

/// <summary>
/// 一种原料够不够跑完整个队列：现在有 Have，队列一共要 Need。不够时 ShortAtIndex 是排着的第几个会跑到一半没料（从 1 数）。
/// Why 不为空：有的流程算不出（Need 只是算得出的那些加起来，够不够不能全信）。
/// </summary>
public sealed record MaterialOutlookDto(string MaterialId, double Have, double Need, string Unit, bool Enough, string? ShortAtItemId, int? ShortAtIndex, string? ShortAtName, string? Why, bool Rough);

/// <summary>
/// 按流程里给泵设的流量 × 这个流量维持多久估的（不是量出来的）。只算「按泵流量扣」的原料；按读数的、手填的不算。
/// </summary>
public sealed record MaterialNeedsDto(IReadOnlyList<QueueNeedDto> Items, IReadOnlyList<MaterialOutlookDto> Materials, int Waiting, DateTimeOffset Now);

/// <summary>用量记录：补料、改余量、每次运行用了多少（按泵流量扣的）。</summary>
public sealed record MaterialLogDto(
    DateTimeOffset At,
    string MaterialId,
    // refill 补料 / set 改余量 / used 一次运行用了多少 / create 登记 / delete 删掉
    string Kind,
    double? Amount,
    double? Before,
    double? After,
    string? Batch,
    string? By,
    string? RunId,
    string? Note);
