namespace MaxChemical.Contracts;

// DOE（画板 Helm-DoeList / DoeNew / DoeEdit / DoeEditVar / DoeEditGoal / DoeFill）

/// <summary>
/// 一个 DOE 变量：流程某一步里的一个数（设备命令的参数、等待时长这类逻辑属性）。Key 是参数覆盖的键「{节点ID}.{参数名}」。
/// Kind：range 在 Min–Max 之间连续取；choice 只在 Choices 里挑。HardMin / HardMax 是驱动给的上下限（范围不能超过）。
/// </summary>
public sealed record DoeVariableDto(
    string Key,
    string Label,
    // 「第 4 步「升温到」」
    string? Step,
    string? Unit,
    string Kind,
    double? Min,
    double? Max,
    IReadOnlyList<double> Choices,
    // 流程里现在写的值
    double Current,
    int Decimals,
    double? HardMin = null,
    double? HardMax = null);

/// <summary>限制：IfKey 高于 Above 时，ThenKey 不超过 AtMost（画板「炉温高于 340 ℃ 时，流速不超过 2.000」）。</summary>
public sealed record DoeConstraintDto(string IfKey, double Above, string ThenKey, double AtMost);

/// <summary>
/// 目标：Direction max 越大越好 / min 越小越好。Source manual 每次跑完人工填；tag 从这次运行记下的一个读数算（Aggregate：last 最后 / max / min / avg）。
/// </summary>
public sealed record DoeObjectiveDto(string Name, string? Unit, string Direction, string Source, string? Tag = null, string? Aggregate = null);

/// <summary>另外记的数（选择性、纯度…）。AtLeast 给了就是限制：模型避开达不到的地方。</summary>
public sealed record DoeMetricDto(string Name, string? Unit, double? AtLeast = null);

/// <summary>
/// 一次。Source：init 铺点 / model 模型建议 / manual 自己加 / prior 上一轮带过来的。
/// Status：Planned 排着 / Starting 在部署 / Running 在跑 / AwaitResult 等填结果 / Done 做完 / Failed 没做成 / Skipped 跳过。
/// Counted：算不算进模型（跑得有问题的只留记录）。
/// </summary>
public sealed record DoeTrialDto(
    int No,
    string Source,
    IReadOnlyDictionary<string, double> Params,
    string Status,
    string? RunId,
    DateTimeOffset? StartedAt,
    DateTimeOffset? EndedAt,
    double? Result,
    IReadOnlyDictionary<string, double?> Metrics,
    string? Note,
    bool Counted,
    // 建议这一组时模型的预计（铺点、自己加的没有）
    double? PredMean,
    double? PredStd,
    string? FilledBy,
    string? Problem);

/// <summary>DOE 的修改记录（谁、什么时候、改了什么、为什么、从第几次起）。</summary>
public sealed record DoeChangeDto(DateTimeOffset At, string By, string What, string Why, int FromTrial);

public sealed record DoeDto(
    string Id,
    string Name,
    string ProjectId,
    string ProjectName,
    // Draft 草稿 / Running 进行中 / Paused 暂停了 / Stopped 停了 / Done 做完了
    string Status,
    string CreatedBy,
    DateTimeOffset CreatedAt,
    DateTimeOffset? StartedAt,
    DateTimeOffset? EndedAt,
    IReadOnlyList<DoeVariableDto> Variables,
    IReadOnlyList<DoeConstraintDto> Constraints,
    DoeObjectiveDto Objective,
    IReadOnlyList<DoeMetricDto> Metrics,
    // 先均匀铺几组
    int InitialCount,
    int MaxTrials,
    // 连着几次没超过最好的就停下来问人（0 = 不管）
    int StopAfterNoImprove,
    // 模型预计再做也提高不到这么多就停（null = 不管）
    double? StopBelowGain,
    DateTimeOffset? StopAt,
    IReadOnlyList<DoeTrialDto> Trials,
    IReadOnlyList<DoeChangeDto> Changes,
    bool PauseAfterCurrent,
    // 从哪个 DOE 接着做（另开一轮）
    string? ParentId,
    // 停着 / 暂停着的原因
    string? Held,
    // 开着但现在没在跑下一次的原因（有别的流程在跑…）
    string? Waiting = null,
    // 这个项目以前做完一次平均多久（分钟）；没跑完过为空
    double? MinutesPerRun = null,
    // 「连着几次没变好」从这一次以后数（停下来问人以后接着做，重新数）
    int NoImproveSince = 0);

public sealed record DoeSummaryDto(
    string Id,
    string Name,
    string ProjectId,
    string ProjectName,
    string Status,
    string? Held,
    int DoneCount,
    int AwaitCount,
    int MaxTrials,
    // 现在在跑的是第几次
    int? RunningNo,
    double? Best,
    int? BestNo,
    string ObjectiveName,
    string? ObjectiveUnit,
    string Direction,
    int VariableCount,
    string CreatedBy,
    DateTimeOffset CreatedAt,
    DateTimeOffset? StartedAt,
    DateTimeOffset? EndedAt,
    string? ParentId);

/// <summary>新建 DOE 时能挑的变量：项目（发布过的用最新发布的版本）里每一步的数。</summary>
public sealed record DoeCandidatesDto(string ProjectId, string ProjectName, string? Version, int StepCount, double? MinutesPerRun, IReadOnlyList<DoeVariableDto> Candidates);

/// <summary>下一组建议（模型给的带预计；还在铺点的没有）。</summary>
public sealed record DoeSuggestionDto(int No, string Source, IReadOnlyDictionary<string, double> Params, double? PredMean, double? PredStd, string Text);

/// <summary>模型觉得哪里好：两个变量画一张图，其他变量固定在 Fixed 的值。Mean[i][j] 对应 Ys[i]、Xs[j]。</summary>
public sealed record DoeSurfaceDto(string XKey, string YKey, IReadOnlyList<double> Xs, IReadOnlyList<double> Ys, IReadOnlyList<IReadOnlyList<double>> Mean,
    IReadOnlyDictionary<string, double> Fixed, IReadOnlyList<DoeSurfacePointDto> Points);

public sealed record DoeSurfacePointDto(int No, double X, double Y, double? Result, string Source, bool Best);

public sealed record SaveDoeRequest(DoeDto Doe);

/// <summary>填结果：Submit=false 先存着不提交（不算进模型、DOE 不往下走）。</summary>
public sealed record FillDoeTrialRequest(double? Result, Dictionary<string, double?>? Metrics, string? Note, bool Counted, bool Submit);

/// <summary>
/// 跑着的时候改（画板 Helm-DoeEdit / EditVar / EditGoal）：给了哪个改哪个。KeepOutOfRange：范围外已经做过的几次还算不算进模型。Reason 必填，记进 DOE 的修改记录。
/// </summary>
public sealed record EditDoeRequest(
    IReadOnlyList<DoeVariableDto>? Variables = null,
    IReadOnlyList<DoeConstraintDto>? Constraints = null,
    DoeObjectiveDto? Objective = null,
    IReadOnlyList<DoeMetricDto>? Metrics = null,
    int? MaxTrials = null,
    int? StopAfterNoImprove = null,
    double? StopBelowGain = null,
    bool ClearStopBelowGain = false,
    DateTimeOffset? StopAt = null,
    bool ClearStopAt = false,
    bool KeepOutOfRange = true,
    string? Reason = null);

/// <summary>改完以后下一组会是什么（不存）。</summary>
public sealed record DoePreviewDto(DoeSuggestionDto? Before, DoeSuggestionDto? After, string? Note);

public sealed record AddDoeTrialRequest(Dictionary<string, double> Params);

/// <summary>另开一轮：把设置和已经做完的结果带过去。Variables 是新一轮的变量（加的、去掉的）。</summary>
public sealed record NextRoundRequest(string? Name, IReadOnlyList<DoeVariableDto>? Variables);
