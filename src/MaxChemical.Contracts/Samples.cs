namespace MaxChemical.Contracts;

/// <summary>
/// 放样品的地方（资源调度第 5 批，画板 Helm-Samples）。
/// Kind：rack = 架子（Rows × Cols 格，格子叫 A1…，一格放一个）；spot = 单个位置（天平盘、取样口、冰箱一层、送检），Capacity 为空不限个数。
/// Code：贴在架子上的码（扫得到）；格子的码是「架子码-格子」，比如 L-A-B3。
/// DeviceId：挂在哪台设备上（取样口挂在反应釜上）。Out：送出去的（送检），放在这里的样品算「送检了」。
/// </summary>
public sealed record SampleLocationDto(
    // L-0001；新建时传空
    string Id,
    string Code,
    string Name,
    string Kind,
    int Rows = 0,
    int Cols = 0,
    int? Capacity = null,
    string? DeviceId = null,
    bool Out = false,
    string? Note = null,
    string? UpdatedBy = null,
    DateTimeOffset? UpdatedAt = null);

/// <summary>孔板的一个孔里是什么。FromSampleId：从哪个样品分进来的（没有就是直接加的）。</summary>
public sealed record SampleWellDto(string Content, string? FromSampleId = null, string? Note = null, string? By = null, DateTimeOffset? At = null);

/// <summary>
/// 一个样品：一个瓶、一根管、一块板。Id 就是码。
/// 孔板：PlateRows × PlateCols 个孔（孔叫 A1…，和架子的格子一样），Wells 记着有东西的孔；板自己还是一个样品（整块移、整块用完）。
/// State：here 放着 / used 用完了；放在 Out 的位置上界面写「送检了」。
/// 从哪来：流程「样品」步骤新建的记着运行、步骤；人登记的这几个为空。
/// </summary>
public sealed record SampleDto(
    string Id,
    string Container,
    string Content,
    string? LocationId,
    string? Slot,
    string State,
    string CreatedBy,
    DateTimeOffset CreatedAt,
    DateTimeOffset MovedAt,
    string? RunId = null,
    string? FlowName = null,
    string? NodeId = null,
    string? StepName = null,
    bool Simulation = false,
    string? Note = null,
    // 流程新建的：这次运行里哪一步的哪一遍（断电续跑时同一遍不会再新建一个）
    string? StepKey = null,
    int PlateRows = 0,
    int PlateCols = 0,
    IReadOnlyDictionary<string, SampleWellDto>? Wells = null);

/// <summary>样品动了一次（只加不改，存在 State/sample-log.jsonl）。What：create / move / used / edit / well（孔板的孔记了、清了；哪几个孔和内容写在 Note）。</summary>
public sealed record SampleMoveDto(
    DateTimeOffset At,
    string SampleId,
    string What,
    string? FromLocationId,
    string? FromSlot,
    string? ToLocationId,
    string? ToSlot,
    string By,
    string? RunId = null,
    string? Note = null);

public sealed record SamplesDto(IReadOnlyList<SampleLocationDto> Locations, IReadOnlyList<SampleDto> Samples, DateTimeOffset Now);

/// <summary>扫到一个码：Kind = sample / location / slot / unknown。</summary>
public sealed record SampleScanDto(string Code, string Kind, SampleDto? Sample = null, SampleLocationDto? Location = null, string? Slot = null);

public sealed record SaveSampleLocationRequest(SampleLocationDto Location);

/// <summary>登记一个样品。Code 为空由 Runtime 给一个 S-月日-序号。</summary>
public sealed record RegisterSampleRequest(string? Code, string Container, string Content, string? LocationId, string? Slot, string? Note, int PlateRows = 0, int PlateCols = 0);

/// <summary>
/// 记孔板的几个孔：Wells 是孔名（A1、B12）；Content 里面是什么；FromSampleId 从哪个样品分进来的（给了它、Content 空着就用那个样品的内容）。
/// Content 和 FromSampleId 都空着 = 把这几个孔清掉。
/// </summary>
public sealed record FillWellsRequest(IReadOnlyList<string> Wells, string? Content, string? FromSampleId, string? Note);

public sealed record MoveSampleRequest(string LocationId, string? Slot, string? Note);

public sealed record SampleUsedRequest(string? Note);
