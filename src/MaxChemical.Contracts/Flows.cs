using System.Text.Json.Serialization;

namespace MaxChemical.Contracts;

// 流程运行时对外的数据（架构 4.4、4.8）。
// FlowDefinition 是部署时由 .mcp 存档编译出来的不可变执行模型：运行中的流程不受之后编辑的影响。
// 它也会原样写进检查点文件，Runtime 重启后按它恢复，所以全部节点都能 JSON 序列化（"kind" 区分节点类型）。

public sealed record FlowDefinition(
    string FlowId,
    // 每次部署 / 每组参数覆盖都不同，例如 "3-1a2b3c4d"
    string Version,
    string Name,
    string? ProjectId,
    string? ProjectName,
    DateTimeOffset CompiledAt,
    // 顶层节点按顺序执行
    IReadOnlyList<FlowNode> Nodes,
    // 流程用到的设备（设备命令节点绑定的 + 稳定等待选的）
    IReadOnlyList<string> DeviceIds,
    // 画布上全部设备的显示名（设备 ID → 「泵#1」这类名字），表达式里「设备名.命令.输出」要用
    IReadOnlyDictionary<string, string> DeviceDisplayNames,
    // 流程里会写的变量（设置变量节点、循环变量），给界面列变量用
    IReadOnlyList<VariableDefinition> Variables,
    // 节点没单独配出错策略时用这个
    ErrorPolicy DefaultErrorPolicy,
    // 节点总数（含嵌套），算进度用
    int NodeCount,
    // 运行这个定义时用的参数覆盖（DOE 注入），没有就是空
    IReadOnlyDictionary<string, string> ParameterOverrides)
{
    /// <summary>这个项目里定义的控制回路（「测一个量、调另一台设备」）。没有就是空。见 docs/architecture/控制回路设计.md。</summary>
    public IReadOnlyList<ControlLoopDefinition> ControlLoops { get; init; } = Array.Empty<ControlLoopDefinition>();
}

/// <summary>
/// 一个控制回路（ISA-88 的控制模块）：每隔 PeriodSeconds 读一次测量、算一次、把结果写给执行的设备。定义在项目里，不在驱动里。
/// 测量：MeasureTag 是一个 Tag 的名字（设备读数都在 Tag 里）。
/// 输出：叫 OutputDeviceId 这台设备的 OutputCommand 这条指令，把算出来的数填进 OutputParameter 这个参数。
/// 算法：现在只有 "pid"（Kp / Ki / Kd；Reverse = 测量比目标高时要加大输出，比如制冷）。
/// 输出范围 OutputMin..OutputMax，MaxStep 是一次最多变多少（null 不限）。
/// SafeOutput：回路停下来时把输出写成这个数。OnPause：流程暂停时 "hold" 保持现在的输出不再调 / "safe" 写成安全输出 / "continue" 照常调。
/// 这两项没有默认值，定义回路时必须写。
/// </summary>
public sealed record ControlLoopDefinition(
    string Id, string Name,
    string MeasureTag,
    string OutputDeviceId, string OutputCommand, string OutputParameter,
    string Algorithm, double Kp, double Ki, double Kd, bool Reverse,
    double PeriodSeconds, double OutputMin, double OutputMax, double? MaxStep,
    double SafeOutput, string OnPause)
{
    // ---- 测的是「一个读数的变化速度」时（比如电子秤只有重量，要的是每分钟少多少克）----
    /// <summary>
    /// 原来的那个读数的 Tag。写了 RateWindowSeconds 时，MeasureTag 是 Runtime 算出来的那个「变化速度」读数（MeasureSourceTag + ".rate"），
    /// 这里记着它是从哪个读数算的。没写 RateWindowSeconds 时是 null。
    /// </summary>
    public string? MeasureSourceTag { get; init; }
    /// <summary>算变化速度时看最近多少秒。null = 测的就是读数本身。</summary>
    public double? RateWindowSeconds { get; init; }
    /// <summary>true：读数减少算正（重量少得越快，流速越大）。</summary>
    public bool RateInvert { get; init; }

    // ---- Algorithm = "mpc" 时用的（docs/architecture/回路MPC设计.md）----
    /// <summary>设备怎么响应（「帮我调参数」辨识出来的）。MPC 必须有；PID 用不着。</summary>
    public LoopProcessModelDto? Model { get; init; }
    /// <summary>往前看多远（秒）。null = 按模型定（时间常数加滞后的 3 倍）。</summary>
    public double? MpcHorizonSeconds { get; init; }
    /// <summary>tight 跟得紧 / normal 适中 / steady 动得稳。</summary>
    public string MpcWeight { get; init; } = "normal";
    /// <summary>测量不许超过的上下限（按模型提前收，不是保证；真要保证得靠联锁）。null = 不管。</summary>
    public double? MeasuredMin { get; init; }
    public double? MeasuredMax { get; init; }
}

/// <summary>回路现在的样子（界面、接口用）。State：running / holding（暂停着、保持输出）/ stopped / faulted（自己出问题停了）。</summary>
public sealed record ControlLoopStatusDto(
    string RunId, string LoopId, string Name, string State, double Target, double? Measured, double? Output,
    DateTimeOffset StartedAt, DateTimeOffset? LastCycleAt, string? Message);

public sealed record VariableDefinition(string Name, string Type, string DefinedByNodeId);

[JsonPolymorphic(TypeDiscriminatorPropertyName = "kind")]
[JsonDerivedType(typeof(DeviceCommandNode), "deviceCommand")]
[JsonDerivedType(typeof(IfNode), "if")]
[JsonDerivedType(typeof(LoopNode), "loop")]
[JsonDerivedType(typeof(ParallelNode), "parallel")]
[JsonDerivedType(typeof(WaitNode), "wait")]
[JsonDerivedType(typeof(SetVariableNode), "setVariable")]
[JsonDerivedType(typeof(EndNode), "end")]
[JsonDerivedType(typeof(LogNode), "log")]
[JsonDerivedType(typeof(NotifyNode), "notify")]
[JsonDerivedType(typeof(HoldNode), "hold")]
[JsonDerivedType(typeof(SampleNode), "sample")]
[JsonDerivedType(typeof(RegulateStartNode), "regulateStart")]
[JsonDerivedType(typeof(RegulateSetNode), "regulateSet")]
[JsonDerivedType(typeof(RegulateStopNode), "regulateStop")]
[JsonDerivedType(typeof(RegulateWaitNode), "regulateWait")]
public abstract record FlowNode(string NodeId, string DisplayName, ErrorPolicy? OnError)
{
    /// <summary>这一步最多做多久（秒，暂停的时间也算）；到了还没做完就当这一步出错，按出错策略处理。null = 不限。新设计器加的。</summary>
    public double? TimeLimitSeconds { get; init; }

    /// <summary>时间窗：从前面哪一步做完算，这一步至少隔多久、最多隔多久开始（取样后 10 min 内必须进样）。null = 没有。</summary>
    public TimeWindow? Window { get; init; }
}

/// <summary>
/// 时间窗：AfterNodeId 那一步做完到这一步开始，至少隔 MinSeconds（没到就等）、最多隔 MaxSeconds（快到了借设备排最前面；
/// 超了按 OnMiss："alarm" 报警接着做 / "pause" 暂停这个实验 / "error" 按出错处理）。排程把它当硬条件来排。
/// </summary>
public sealed record TimeWindow(string AfterNodeId, double? MinSeconds, double? MaxSeconds, string OnMiss);

/// <summary>
/// 执行一条设备命令。Parameters 是存档里的参数覆盖（字符串原样保留），执行时和驱动命令的参数模板合并，
/// 没覆盖的参数用模板默认值（和旧引擎 BuildEffectiveParametersForNode 一样）。
/// </summary>
public sealed record DeviceCommandNode(
    string NodeId, string DisplayName, ErrorPolicy? OnError,
    string DeviceId,
    string? DeviceName,
    string CommandName,
    IReadOnlyDictionary<string, string> Parameters) : FlowNode(NodeId, DisplayName, OnError);

public sealed record IfNode(
    string NodeId, string DisplayName, ErrorPolicy? OnError,
    FlowCondition Condition,
    IReadOnlyList<FlowNode> Then,
    IReadOnlyList<FlowNode> Else) : FlowNode(NodeId, DisplayName, OnError);

public enum LoopMode
{
    FixedCount,
    // 条件循环（DoWhile 决定先执行还是先判断）。最多 100000 次。
    Conditional,
    // 一直循环到流程停止或遇到结束节点。最多 1000000 次。
    Infinite,
}

public sealed record LoopNode(
    string NodeId, string DisplayName, ErrorPolicy? OnError,
    LoopMode Mode,
    // 固定次数：数字或变量（$n / ${n}），执行时求值
    string? Count,
    FlowCondition? Condition,
    bool DoWhile,
    // 两次循环之间等多久（毫秒）
    int IntervalMs,
    string LoopVariable,
    // 后台执行：主流程不等它，流程结束前统一等它做完。无限循环不允许后台（编译时改成前台并给警告）
    bool RunInBackground,
    IReadOnlyList<FlowNode> Body,
    // 按一张表重复（新设计器加的）：一行一遍，每一遍开始时把这一行的值设成以列名为名的变量
    LoopTable? Table = null) : FlowNode(NodeId, DisplayName, OnError);

/// <summary>按一张表重复：列名就是变量名（「目标温度」「流速」），一行一遍；值是数就按数设，不是就按文字。</summary>
public sealed record LoopTable(IReadOnlyList<string> Columns, IReadOnlyList<IReadOnlyList<string>> Rows);

public enum ParallelWaitStrategy
{
    WaitAll,
    // 任一分支完成就继续，其余分支转到后台
    WaitAny,
    // 不等：全部分支在后台执行，主流程立即继续
    NoWait,
}

public sealed record ParallelNode(
    string NodeId, string DisplayName, ErrorPolicy? OnError,
    IReadOnlyList<IReadOnlyList<FlowNode>> Branches,
    int MaxParallelism,
    ParallelWaitStrategy Wait,
    // WaitAll / WaitAny 的超时；null 表示不限
    double? TimeoutSeconds) : FlowNode(NodeId, DisplayName, OnError);

public enum WaitMode
{
    // 固定时长（Runtime 计时，到点自动继续）
    Fixed,
    // 先等所选设备都稳定（驱动状态里的 IsStable），再停留固定时长
    Stability,
    // 条件等待：条件满足后请人确认继续
    Condition,
}

public enum WaitTimeUnit { Milliseconds, Seconds, Minutes, Hours }

public sealed record WaitNode(
    string NodeId, string DisplayName, ErrorPolicy? OnError,
    WaitMode Mode,
    // 时长：数字或变量，执行时求值；求不出数字按 5 处理（和旧引擎一样）
    string Duration,
    WaitTimeUnit Unit,
    IReadOnlyList<string> StabilityDeviceIds,
    double StabilityTimeoutSeconds,
    FlowCondition? Until,
    // 条件等待的超时；null 表示一直等。超时不算失败，节点直接结束（和旧引擎一样）
    double? ConditionTimeoutSeconds,
    double CheckIntervalSeconds,
    // 条件满足时按警告样式提示
    bool IsWarning,
    // 旧界面上的「异步执行模式」，只影响提示文字
    bool RunAsync,
    string? Description,
    // DOE 稳态保温节点（按停留时间动态改时长的那个）
    bool IsResidenceTimeWait) : FlowNode(NodeId, DisplayName, OnError);

public sealed record SetVariableNode(
    string NodeId, string DisplayName, ErrorPolicy? OnError,
    string Variable,
    // 值：常量、变量引用或设备输出路径，执行时求值后按 VariableType 转换
    string Value,
    string VariableType) : FlowNode(NodeId, DisplayName, OnError);

/// <summary>结束整个流程（算正常完成）。其它分支里正在等待的节点会被打断，正在执行的设备命令会做完。</summary>
public sealed record EndNode(string NodeId, string DisplayName, ErrorPolicy? OnError) : FlowNode(NodeId, DisplayName, OnError);

/// <summary>
/// 记一笔（新设计器加的，旧程序打不开）：把几个读数 / 变量当时的值记进这一步的输出（运行记录里看得到），可以再写一句备注。
/// Items 的写法和条件一样：「设备名.命令.读回名」或「$变量」；Note 里 ${变量} 换成当时的值。
/// </summary>
public sealed record LogNode(string NodeId, string DisplayName, ErrorPolicy? OnError, IReadOnlyList<string> Items, string? Note)
    : FlowNode(NodeId, DisplayName, OnError);

/// <summary>
/// 发通知（新设计器加的，旧程序打不开）：按设置 · 通知里的地方发一条。Title / Text 里 ${变量} 换成当时的值。
/// Level：info / warning / critical（critical 夜里也发）。发不出去不让流程停下：结果写进这一步的输出。
/// </summary>
public sealed record NotifyNode(string NodeId, string DisplayName, ErrorPolicy? OnError, string Title, string? Text, string Level, IReadOnlyList<string> ChannelIds,
    // 也发给这几个人（账号 ID）：设置 · 通知里选好的群机器人 @ 他的手机号、邮箱发给他
    IReadOnlyList<string>? UserIds = null)
    : FlowNode(NodeId, DisplayName, OnError);

/// <summary>
/// 「连着用」：里面这几步用到的轮流用设备（机械手、天平……）开始前一起借、做完一起还，中间不让给别的实验（ISA-88 的资源申请 / 释放）。
/// DeviceIds：里面用到的全部设备（编译时算好；哪些是轮流用的跑的时候按设备的用法定）。
/// MaxWaitSeconds：最多等多久（null 一直等）；到了按 OnTimeout："alarm" 报警接着等 / "pause" 暂停这个实验、报警，接着等 / "error" 按出错处理。
/// Urgent：急的排到前面。
/// </summary>
public sealed record HoldNode(string NodeId, string DisplayName, ErrorPolicy? OnError, IReadOnlyList<FlowNode> Body, IReadOnlyList<string> DeviceIds,
    double? MaxWaitSeconds, string OnTimeout, bool Urgent)
    : FlowNode(NodeId, DisplayName, OnError);

/// <summary>
/// 「样品」（资源调度第 5 批）：Action =
/// create 新建一个样品放到 LocationId（架子不写格子放第一个空格）；
/// wait 等 LocationId（Slot）上有样品（人放好、扫完码）再往下走，MaxWaitMinutes 为空一直等，到了按 OnTimeout（error 按出错处理 / continue 接着做）；
/// move 把 From 那一步这次运行最近新建的样品移到 LocationId（Slot）；used 把它记成用完了。
/// 现在只记、不搬（没有机械手）。
/// </summary>
public sealed record SampleNode(string NodeId, string DisplayName, ErrorPolicy? OnError, string Action, string? LocationId, string? Slot,
    string? Container, string? Content, string? From, double? MaxWaitMinutes, string OnTimeout)
    : FlowNode(NodeId, DisplayName, OnError);

public enum ConditionOperator
{
    Equal, NotEqual,
    GreaterThan, GreaterThanOrEqual, LessThan, LessThanOrEqual,
    Contains, NotContains, StartsWith, EndsWith,
    // 只看左边
    IsTrue, IsFalse, IsEmpty, IsNotEmpty,
}

public enum ToleranceMode { None, Absolute, Relative }

/// <summary>
/// 左右两边沿用旧存档的写法：常量（数字、true/false、'字符串'）、变量（$x、${x}、custom.x）、
/// 设备输出（设备名.命令.输出名 / 命令.输出名）。执行时求值。
/// 容差只对 == / != 且两边都是数字时生效（条件循环用）。
/// </summary>
public sealed record FlowCondition(
    string Left,
    ConditionOperator Operator,
    string Right,
    ToleranceMode Tolerance = ToleranceMode.None,
    double ToleranceValue = 0,
    // 再加的几条（新设计器加的，旧程序打不开）：AnyOf=false 全都成立才算（且），true 有一条成立就算（或）
    IReadOnlyList<FlowCondition>? More = null,
    bool AnyOf = false,
    // 读数旧了怎么办（新设计器加的）：条件里用到的设备读数超过 Seconds 秒没更新（或者从没读过）就算旧了
    StaleRule? Stale = null);

/// <summary>False：当成不成立；Error：当成这一步出错（按出错策略）；Wait：等它更新（别的分支在读的时候用）。</summary>
public enum StaleAction { False, Error, Wait }

public sealed record StaleRule(double Seconds, StaleAction Action);

public enum ErrorPolicyKind
{
    // 流程进入 Error，流程用到的设备进入安全态（默认，和旧程序一样中止）
    Abort,
    // 重试 RetryCount 次，每次间隔 RetryIntervalSeconds；还失败按 Abort
    Retry,
    // 记录错误，跳过这个节点继续
    Continue,
    // 暂停流程，请人选：重试 / 跳过 / 中止
    PauseForOperator,
}

public sealed record ErrorPolicy(ErrorPolicyKind Kind, int RetryCount = 0, double RetryIntervalSeconds = 0)
{
    public static ErrorPolicy Abort { get; } = new(ErrorPolicyKind.Abort);
}

public enum FlowDiagnosticSeverity { Warning, Error }

public sealed record FlowDiagnosticDto(FlowDiagnosticSeverity Severity, string? NodeId, string? NodeName, string Message);

/// <summary>当前部署：设备 + 编译好的流程。</summary>
public sealed record DeploymentDto(
    string? ProjectId,
    string? ProjectName,
    string? FlowVersion,
    DateTimeOffset DeployedAt,
    int NodeCount,
    IReadOnlyList<string> FlowDeviceIds,
    // 有 Error 级别的诊断时不能运行
    bool CanRun,
    IReadOnlyList<FlowDiagnosticDto> Diagnostics,
    // 部署设备时出的错（某台设备创建失败等）
    IReadOnlyList<string> DeviceErrors);

// ---- 运行 ----

public enum FlowRunState
{
    Starting,
    Running,
    Pausing,
    Paused,
    Resuming,
    Stopping,
    // 正常做完（含遇到结束节点）
    Completed,
    // 被人停止
    Stopped,
    // 出错中止
    Error,
    // Runtime 重启后发现上次没跑完：等人选续跑还是安全停止
    Recovering,
}

public sealed record ActiveNodeDto(string NodeId, string DisplayName, string Path, DateTimeOffset StartedAt, bool Background);

public sealed record FlowRunDto(
    string RunId,
    string FlowId,
    string FlowVersion,
    string FlowName,
    FlowRunState State,
    bool Simulation,
    DateTimeOffset StartedAt,
    DateTimeOffset? EndedAt,
    int CompletedNodes,
    int TotalNodes,
    IReadOnlyList<ActiveNodeDto> ActiveNodes,
    // 给人看的一句话：「流程按结束节点正常结束」「被人停止」「节点 xx 出错：…」
    string? Message,
    string? Error,
    // 这次运行是从检查点恢复的
    bool Recovered,
    IReadOnlyDictionary<string, string> ParameterOverrides,
    // 暂停着（Pausing / Paused / Resuming）的时候：谁、什么时候、为什么停的，设备怎么样了
    PauseInfoDto? Pause = null,
    // 这次运行停过的几段（曲线上画出来）；正在停的那段 To 是空的
    IReadOnlyList<PauseSpanDto>? Pauses = null,
    // 这次运行用到的设备（开始时整个分给它，做完才放：ISA-88 的单元分配）
    IReadOnlyList<string>? DeviceIds = null,
    // 哪个项目（存档里的项目 Id，和 ProjectSummaryDto.ArchiveId 对得上）
    string? ProjectId = null,
    // 在等轮流用的设备（机械手……）：等哪几台、从什么时候、前面还有几个、现在谁在用
    UnitWaitDto? Waiting = null,
    // 流程里按步骤借的设备（轮流用）
    IReadOnlyList<string>? TurnDeviceIds = null);

/// <summary>在等轮流用的设备。HeldBy：现在正占着这些设备的实验（名字）；Ahead：排在前面还有几个。</summary>
public sealed record UnitWaitDto(IReadOnlyList<string> DeviceIds, DateTimeOffset Since, int Ahead, IReadOnlyList<string> HeldBy, bool Urgent, string? Step, double? MaxWaitSeconds);

/// <summary>一台设备分给了哪次运行（ISA-88 的单元分配，unit allocation）。Since：从什么时候开始占着。</summary>
public sealed record UnitAllocationDto(string DeviceId, string? DeviceName, string RunId, string FlowName, FlowRunState State, DateTimeOffset Since,
    // exclusive 整个实验占着 / turns 按步骤借着 / shared 和别的实验一起用
    string Kind = "exclusive", string? Step = null);

/// <summary>
/// 一台设备在几个实验之间怎么用（ISA-88）：exclusive 独占（单元分配）/ turns 轮流用（按步骤申请、释放）/ shared 同时用（有名额）。
/// Priority：几个实验同时要时 fifo 先要先给 / urgent 急的先给。MaxHoldMinutes：轮流用一次最多占多久（超过报警，不抢回来）。
/// HandOverCommand：轮流用的交给下一个之前先做的这台设备的指令（比如机械手「回原点」）。
/// </summary>
public sealed record DeviceUsageDto(string DeviceId, string Mode = "exclusive", int Capacity = 2, string Priority = "urgent", double MaxHoldMinutes = 10,
    string? HandOverCommand = null, string? UpdatedBy = null, DateTimeOffset? UpdatedAt = null);

/// <summary>
/// 排程（OR-Tools CP-SAT 算的）：在跑的和排着的实验几点开始、几点做完，每台设备什么时候被谁占着。
/// Solver：用的什么算的（「OR-Tools CP-SAT · 最优 · 0.3 s」或者退回的简单规则和为什么）。Changes：和上一次比推迟 / 提前了的。
/// </summary>
public sealed record ScheduleDto(DateTimeOffset Now, DateTimeOffset PlannedAt, string Solver, IReadOnlyList<ScheduleJobDto> Jobs, IReadOnlyList<ScheduleDeviceDto> Devices,
    IReadOnlyList<ScheduleBarDto> Bars, IReadOnlyList<ScheduleChangeDto> Changes, IReadOnlyList<string> Notes);

/// <summary>Kind：run 在跑的 / queue 队列里排着的 / rinse 冲洗管路。Rough：没跑完过、时长是粗估的。</summary>
public sealed record ScheduleJobDto(string Key, string Kind, string Name, string? RunId, string? QueueItemId, string State, DateTimeOffset Start, DateTimeOffset End,
    bool Rough, IReadOnlyList<string> DeviceIds, string? Waiting);

public sealed record ScheduleDeviceDto(string DeviceId, string Name, string Mode, int Capacity);

/// <summary>一台设备上的一段：Kind exclusive 整段占着 / turns 借着 / shared 一起用；Past：已经过去的。</summary>
public sealed record ScheduleBarDto(string DeviceId, string JobKey, string Kind, DateTimeOffset Start, DateTimeOffset End, bool Past, string? Step);

public sealed record ScheduleChangeDto(string Name, DateTimeOffset? From, DateTimeOffset To, string Why);

/// <summary>一台设备现在的样子：用法、谁占着、谁在等、要不要人看。</summary>
public sealed record DeviceUseStateDto(string DeviceId, DeviceUsageDto Usage, IReadOnlyList<UnitAllocationDto> Holders, IReadOnlyList<DeviceWaiterDto> Waiting, string? Attention);

public sealed record DeviceWaiterDto(string RunId, string FlowName, DateTimeOffset Since, bool Urgent, string? Step);

/// <summary>停过的一段：从几点到几点、谁停的、为什么；Manual=false 是出错以后自动停下等人处理的。To 空着是还在停。</summary>
public sealed record PauseSpanDto(DateTimeOffset From, DateTimeOffset? To, string? By, string? Reason, bool Manual);

/// <summary>
/// 暂停（画板 Helm-PauseAsk）。KeepDevices：停着的时候设备保持现在的样子（泵照常打、炉子照常保温）；
/// 否则让设备暂停正在做的（泵停、停止加热……，接着跑时恢复）。Reason 选填，记进审计和运行记录。
/// 流程总是在两步之间停：正在做的这一步会做完。
/// </summary>
public sealed record PauseRequest(bool KeepDevices = false, string? Reason = null);

/// <summary>暂停的情况。Manual=false 是出错后自动停下等人处理的。</summary>
public sealed record PauseInfoDto(DateTimeOffset At, string? By, string? Where, string? Reason, bool KeepDevices, bool Manual);

public sealed record PauseReasonRequest(string Reason);

public enum NodeRunStatus
{
    Running,
    Succeeded,
    Failed,
    // 出错后按策略跳过（Continue / 人选了跳过），或恢复时选了从下一个节点续跑
    Skipped,
    // 出错了，正在按策略重试
    Retrying,
    // 被停止 / 结束节点打断
    Cancelled,
}

public sealed record NodeStatusChangedDto(
    string RunId,
    string NodeId,
    string DisplayName,
    string Path,
    NodeRunStatus Status,
    DateTimeOffset At,
    string? Error,
    int Attempt,
    // 设备命令的输出（Succeeded 时）
    IReadOnlyDictionary<string, object?>? Outputs,
    // 参数里写了 $变量 时，实际发给设备的值（做完 / 出错时带上）
    IReadOnlyDictionary<string, string>? Inputs = null);

public sealed record RunProgressDto(string RunId, int CompletedNodes, int TotalNodes, double Percentage);

public sealed record VariableChangedDto(string RunId, string Name, object? Value, DateTimeOffset At, string? NodeId);

/// <summary>POST /runs 的内容。</summary>
public sealed record StartRunRequest(
    // 不填就用设备部署时的模式；填了但和设备部署的模式不一致会被拒绝（要换模式请重新部署）
    bool? Simulation = null,
    // DOE 等的参数覆盖：键是 "{节点ID}.{参数名}"，设备命令节点覆盖命令参数，逻辑节点覆盖属性（如等待时长 WaitTime）
    Dictionary<string, string>? ParameterOverrides = null,
    // 初始变量（旧程序从 MySQL 读的自定义变量；Runtime 还没接数据库，先由调用方或配置 Flows:Variables 给）
    Dictionary<string, object?>? Variables = null,
    // 界面上看到的部署版本：开始前被别人换了部署就不开始（几个人同时在部署、开始时不会跑错项目）
    string? DeploymentVersion = null);

// ---- 交互请求（取代对话框，架构 4.4.4） ----

public enum InteractionKind
{
    // 固定时长等待：Runtime 计时，到点自动继续；可以跳过或停止
    Countdown,
    // 等设备稳定
    StabilityWait,
    // 条件满足，请人确认继续
    ConditionMet,
    // 节点出错（出错策略 PauseForOperator）：重试 / 跳过 / 中止
    ErrorDecision,
    // Runtime 重启后发现上次没跑完：续跑 / 安全停止
    Recovery,
    // 流程「样品 · 等到位」：等人把样品放到某个位置、扫完码
    SampleWait,
}

public sealed record InteractionOptionDto(string Id, string Label, bool IsDefault);

/// <summary>
/// 同一个 InteractionId 可能推送多次（比如等稳定时的进度更新），客户端按 InteractionId 覆盖。
/// 多个客户端同时在线时第一个有效回复生效，其余的收到 InteractionResolved 后关掉提示。
/// </summary>
public sealed record InteractionRequestDto(
    string InteractionId,
    string RunId,
    string? NodeId,
    InteractionKind Kind,
    string Title,
    string Message,
    DateTimeOffset CreatedAt,
    // 倒计时类请求到点的时间（Runtime 计时，到点自动按默认选项处理）；null 表示一直等
    DateTimeOffset? Deadline,
    IReadOnlyList<InteractionOptionDto> Options,
    string? DefaultOptionId,
    IReadOnlyDictionary<string, object?> Details);

public enum InteractionResolution
{
    // 有人回复了
    Responded,
    // 倒计时到点
    DeadlineReached,
    // 等的条件自己满足了（比如设备都稳定了）
    Satisfied,
    // 流程停止 / 结束，请求作废
    Cancelled,
}

public sealed record InteractionResolvedDto(string InteractionId, string RunId, string? OptionId, InteractionResolution Resolution, DateTimeOffset At);

public sealed record InteractionResponseRequest(string OptionId);

/// <summary>只校验不部署（流程设计器编辑时用）：和部署时同一个编译器、同一套规则。</summary>
public sealed record FlowValidationDto(bool CanRun, int NodeCount, IReadOnlyList<VariableDefinition> Variables, IReadOnlyList<FlowDiagnosticDto> Diagnostics);

/// <summary>
/// 开始调节：让一个控制回路开始工作，目标值是 Target（可以写数、${变量}）。这一步做完就往下走，回路在后台一直调，
/// 直到「停止调节」、或者流程结束 / 停止 / 出错（那时由 Runtime 停掉、写安全输出）。
/// </summary>
public sealed record RegulateStartNode(string NodeId, string DisplayName, ErrorPolicy? OnError, string LoopId, string Target)
    : FlowNode(NodeId, DisplayName, OnError);

/// <summary>改目标：给正在调的回路换一个目标值。回路没在调算出错。</summary>
public sealed record RegulateSetNode(string NodeId, string DisplayName, ErrorPolicy? OnError, string LoopId, string Target)
    : FlowNode(NodeId, DisplayName, OnError);

/// <summary>停止调节：停掉一个回路，把输出写成它的安全输出。回路没在调不算错。</summary>
public sealed record RegulateStopNode(string NodeId, string DisplayName, ErrorPolicy? OnError, string LoopId)
    : FlowNode(NodeId, DisplayName, OnError);

/// <summary>
/// 等到稳定：等这个回路的实际值进到「目标 ± Tolerance」里，并且连着 HoldSeconds 秒没出去，才往下走。
/// TimeoutSeconds：最多等多久，到了还没稳算这一步出错（按这一步的出错策略办）；null = 一直等。
/// 回路没在调（没开始、停了、自己出问题停了）时这一步直接出错，不会一直等下去。
/// </summary>
public sealed record RegulateWaitNode(string NodeId, string DisplayName, ErrorPolicy? OnError, string LoopId, double Tolerance, double HoldSeconds, double? TimeoutSeconds)
    : FlowNode(NodeId, DisplayName, OnError);

// ---- 回路「帮我调参数」（docs/design/loop/帮我调参数.html）----

/// <summary>
/// 设备是怎么响应的（一阶加滞后）：输出每变 1，测量最后变 Gain；变到位大概要 TimeConstantSeconds；改了以后过 DelaySeconds 才开始动。
/// BaseOutput / BaseMeasured 是辨识用的那段数据开头的输出和测量（仿真从这个工作点算起）。FitPercent：模型和实际对得上多少。
/// </summary>
public sealed record LoopProcessModelDto(double Gain, double TimeConstantSeconds, double DelaySeconds, double FitPercent, double BaseOutput, double BaseMeasured);

/// <summary>一段「输出、测量」数据和按模型算出来的测量（画图用）。Model 是 null 表示没辨识出来，Why 说为什么。</summary>
public sealed record LoopIdentifyResultDto(double StepSeconds, IReadOnlyList<double> Output, IReadOnlyList<double> Measured, IReadOnlyList<double>? Modelled, LoopProcessModelDto? Model, string? Why);

/// <summary>阶跃测试：把输出先写成 From 等一会儿，再写成 To，记下测量怎么变，最后写回 From。Seconds 是一共试多久。</summary>
public sealed record LoopStepTestRequest(string MeasureTag, string OutputDeviceId, string OutputCommand, string OutputParameter, double From, double To, double Seconds, double PeriodSeconds);

/// <summary>State：running / done / failed / cancelled。Restored：输出有没有写回 From（没写回要人去看）。</summary>
public sealed record LoopStepTestStatusDto(string State, double ElapsedSeconds, double TotalSeconds, string? Message, bool Restored, LoopStepTestRequest Request, LoopIdentifyResultDto? Result, string? Operator);

public sealed record LoopHistoryIdentifyRequest(string MeasureTag, string OutputTag, double Minutes);

public sealed record LoopPidDto(double Kp, double Ki, double Kd, bool Reverse);

/// <summary>Speed：steady 稳一点 / normal 适中 / fast 快一点。From → To 是仿真里目标怎么改。输出范围、每次最多变多少和回路上的一样。</summary>
public sealed record LoopSuggestRequest(LoopProcessModelDto Model, string Speed, LoopPidDto Current, double From, double To, double PeriodSeconds, double OutputMin, double OutputMax, double? MaxStep);

/// <summary>仿真出来的一条曲线。SettleSeconds：进到目标附近（改动量的 5 % 以内）以后不再出去要多久，null = 这段时间里没稳住。Overshoot：最多冲过头多少。</summary>
public sealed record LoopSimulationDto(double StepSeconds, IReadOnlyList<double> Measured, double? SettleSeconds, double Overshoot);

/// <summary>MPC 现在能不能用（这台机器有没有装 MPC 要的 Python 环境）。Why 是不能用的原因。</summary>
public sealed record LoopMpcStatusDto(bool Available, string? Why);

/// <summary>拿 MPC 对着模型仿真「目标从 From 改到 To」。Weight / HorizonSeconds / MeasuredMin / MeasuredMax 和回路上的设置一样。</summary>
public sealed record LoopMpcSimRequest(LoopProcessModelDto Model, double From, double To, double PeriodSeconds, double OutputMin, double OutputMax, double? MaxStep,
    string Weight, double? HorizonSeconds, double? MeasuredMin, double? MeasuredMax);

public sealed record LoopSuggestResultDto(LoopPidDto Suggested, LoopSimulationDto WithCurrent, LoopSimulationDto WithSuggested);
