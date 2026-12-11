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
    string? Problem,
    // 在哪个项目上跑的（几组同时跑时分到几台一样的设备上：同一个流程在不同设备上的几个项目）；null = DOE 自己的项目
    string? Lane = null);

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
    int NoImproveSince = 0,
    // 不再试、固定下来的变量（缩小范围时去掉的）：键 → 值，每次跑都带进去
    IReadOnlyDictionary<string, double>? Fixed = null,
    // 写回流程以后：「v9 · 李娜 12-10 17:20 提交审核」
    string? WrittenBack = null,
    // 同时跑几组（1 = 一次一组，和以前一样）
    int Parallel = 1,
    // 除了 ProjectId，还能在这几个项目上跑（同一个流程在别的设备上，比如 2 号釜那一份；变量的步骤要一样）
    IReadOnlyList<string>? Lanes = null);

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
/// <summary>出建议的东西：Kind ax / builtin；Ok 现在能不能用；Error 不能用时为什么。</summary>
public sealed record DoeEngineStatusDto(string Kind, string Name, string? Url, bool Ok, string? Error);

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
    string? Reason = null,
    int? Parallel = null,
    IReadOnlyList<string>? Lanes = null);

/// <summary>改完以后下一组会是什么（不存）。</summary>
public sealed record DoePreviewDto(DoeSuggestionDto? Before, DoeSuggestionDto? After, string? Note);

public sealed record AddDoeTrialRequest(Dictionary<string, double> Params);

/// <summary>
/// 另开一轮：把设置和已经做完的结果带过去。Variables 是新一轮的变量（加的、去掉的、范围改了的）；Fixed 是不再试、固定在某个值的变量。
/// 缩小范围时只带落在新范围里的几次（固定的变量也要对得上）。建好是草稿，开始另外调 start（要控制权）。
/// </summary>
public sealed record NextRoundRequest(string? Name, IReadOnlyList<DoeVariableDto>? Variables, IReadOnlyDictionary<string, double>? Fixed = null,
    int? InitialCount = null, int? MaxTrials = null, bool Narrow = false);

/// <summary>在某一组参数再跑几次，确认能复现（总结页「在最好点再跑 2 次」）。</summary>
public sealed record ConfirmDoeRequest(Dictionary<string, double> Params, int Count);

/// <summary>停止：Now=true 时正在跑的那次也马上停（运行页的停止，要签名，界面另外调）。</summary>
public sealed record StopDoeRequest(string? Reason);

/// <summary>总结（画板 Helm-DoeDone），都是 Runtime 按做完的几次和模型算的。</summary>
public sealed record DoeSummaryReportDto(
    DoeTrialDto? Best,
    // 流程里原来的值（每个变量现在写的）
    IReadOnlyDictionary<string, double> Original,
    // 原来的值真跑过的那次（没跑过为空）
    DoeTrialDto? OriginalTrial,
    // 模型预计原来的值的结果（没有模型为空）
    double? OriginalPred,
    // 模型算的最好点
    IReadOnlyDictionary<string, double>? ModelBest,
    double? ModelBestMean,
    double? ModelBestStd,
    IReadOnlyList<DoeInfluenceDto> Influence,
    IReadOnlyList<DoeCurveDto> Curves,
    IReadOnlyList<DoeLooPointDto> Loo,
    double? LooMeanAbs,
    DoeLooPointDto? LooWorst,
    // 最后连着几次没超过之前最好的
    int NotImprovedLast,
    // 在最好的那组（或模型最好点）又跑过的几次：确认能不能复现
    IReadOnlyList<DoeTrialDto> Repeats);

/// <summary>每个变量影响多大：只动它、其他放在最好点时，预计结果变化的幅度占几成。</summary>
public sealed record DoeInfluenceDto(string Key, double Share, double Span);

/// <summary>只动一个变量时预计结果怎么变：Mean ± 1.96·Std。</summary>
public sealed record DoeCurveDto(string Key, IReadOnlyList<double> Xs, IReadOnlyList<double> Mean, IReadOnlyList<double> Std);

/// <summary>模型靠不靠谱：每次拿掉一个点、用别的点拟合，猜它的结果。</summary>
public sealed record DoeLooPointDto(int No, double Actual, double Predicted);

/// <summary>写回流程：Source trial 用实测的那次（TrialNo），model 用模型最好点。附总结会在改动说明里写上 DOE 的名字和地址。正文另带签名。</summary>
/// <param name="ExpectedVersion">看的时候最新发布的是第几版（没发布过为空）：之后又发布过就不写。</param>
/// <param name="Params">看的时候要写的值：和 Runtime 现在算的不一样（模型又变了）就不写。</param>
public sealed record WriteBackRequest(string Source, int? TrialNo, string? ReviewerId, bool AttachSummary, int? ExpectedVersion = null, Dictionary<string, double>? Params = null);

/// <summary>写回会动的几个数（Now 和 New 一样的是「不变」，写回时不改）。Note：要提醒的（没发布过的流程，草稿里现在的内容会一起提交）。</summary>
public sealed record WriteBackPreviewDto(string? BaseVersion, int NextVersion, IReadOnlyList<WriteBackChangeDto> Changes, string? Blocked, int? BaseVersionNo = null, string? Note = null);

public sealed record WriteBackChangeDto(string Key, string Label, string? Step, string? Unit, double? Now, double New, int Decimals);

// ---- 把分析仪导出的 CSV 拖进来（画板 DoeFill）----

/// <summary>填结果时拖进来的文件：文件名和内容（base64，最大 2 MB）。</summary>
/// <param name="Targets">历史实验里填结果时：要认哪几项（DOE 里用 DOE 自己的目标和另外记的数，不用传）。</param>
public sealed record ReadResultFileRequest(string FileName, string Base64, IReadOnlyList<string>? Targets = null);

/// <summary>认出来的一个数：填到哪一项（目标或另外记的数的名字）、多少、从文件哪里来的（「第 12 行「Yield」」）。</summary>
public sealed record ResultFoundDto(string Target, double Value, string From);

/// <summary>表里一个样品（一行）认出来的数。</summary>
public sealed record ResultSampleDto(string Name, IReadOnlyDictionary<string, double> Values);

/// <summary>峰表里的一个峰：名字、保留时间、面积 %、面积（文件里有什么给什么，不另外算）。</summary>
public sealed record ResultPeakDto(string Name, double? Rt, double? AreaPct, double? Area);

/// <param name="Found">能直接填的（只认一个样品时才有）。</param>
/// <param name="Samples">表里有好几个样品时每个样品的数；MatchedSample 是按样品名认出来的那一个（认不出是 null）。</param>
/// <param name="Peaks">峰表：人点一下填进某一项（Runtime 不猜哪个峰是产物）。</param>
/// <param name="Warn">要人看一眼的（样品名看着不像这一次……）。</param>
/// <param name="Why">一个数也没认出来时说为什么。</param>
public sealed record ResultFileDto(
    string FileName,
    string Encoding,
    string? Sample,
    IReadOnlyList<ResultFoundDto> Found,
    IReadOnlyList<ResultSampleDto> Samples,
    int? MatchedSample,
    IReadOnlyList<ResultPeakDto> Peaks,
    string? Warn,
    string? Why);

// ---- 一个文件填好几次（DOE 详情页「拖结果文件」）----

/// <summary>文件里的一个样品：认出来的数、对上的第几次（按样品名；对不上是 null）、对不上 / 要注意的原因。</summary>
public sealed record DoeFileSampleDto(string Sample, IReadOnlyDictionary<string, double> Values, int? No, string? Note);

/// <param name="Samples">文件里认出数的每个样品（一个样品的文件也是一个）。</param>
public sealed record DoeFileReadDto(string FileName, string Encoding, IReadOnlyList<DoeFileSampleDto> Samples, string? Why);

/// <param name="WasStatus">读文件那时这一次的状态（AwaitResult / Done）；和现在不一样就是被别人改过了，不填。</param>
/// <param name="WasResult">读文件那时这一次的结果。</param>
public sealed record FillManyItem(int No, double? Result, Dictionary<string, double?>? Metrics, string? Note, bool Counted, string? WasStatus = null, double? WasResult = null);

/// <summary>一次填好几次：Submit=true 都提交（模型重算），false 先存着。</summary>
public sealed record FillManyRequest(IReadOnlyList<FillManyItem> Items, bool Submit);

/// <summary>
/// DOE 报告（界面排版、浏览器打印成 PDF，和实验报告一样）：这个 DOE 的设置、每一次、总结（还没有能算总结的数据时 Summary 为空）。
/// Fingerprint 是内容的校验码，导出这件事连同校验码记在审计里。
/// </summary>
public sealed record DoeReportDto(DoeDto Doe, DoeSummaryReportDto? Summary, string? SummaryWhy, string GeneratedBy, DateTimeOffset GeneratedAt, string Station, string Fingerprint);
