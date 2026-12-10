namespace MaxChemical.Contracts;

// 数据记录和历史实验（架构 4.7）：每一次运行（实验记录）、每一步（节点记录）、运行期间的设备读数和变量都写进库，
// 运行结束以后也能查。写库走后台队列，数据库出问题不挡流程运行。

/// <summary>历史实验列表里的一次运行。</summary>
public sealed record ExperimentDto(
    string RunId,
    string FlowName,
    string? ProjectId,
    string? ProjectName,
    string? FlowVersion,
    // 运行中是 Running / Paused…；结束了是 Completed / Stopped / Error；Runtime 中途退出、没有结束记录的是 Unknown（见 Ended）
    string State,
    bool Simulation,
    DateTimeOffset StartedAt,
    DateTimeOffset? EndedAt,
    double? DurationSeconds,
    int TotalNodes,
    int CompletedNodes,
    // 「流程按结束节点正常结束」「被人停止」「节点 xx 出错：…」
    string? Message,
    string? Error,
    // 谁点的开始（登录名）；Runtime 自己续跑的、旧程序写的可能没有
    string? StartedBy,
    // 「现场工作站」或 IP
    string? Terminal,
    // 运行时用的参数覆盖（DOE 注入的）
    IReadOnlyDictionary<string, string> ParameterOverrides,
    // 是从检查点恢复的
    bool Recovered,
    // 收率、纯度这类结果（人填的，或 DOE 填结果时带过来的）；没有就是空的
    IReadOnlyList<ExperimentResultDto>? Results = null,
    // 停过的几段（只在一次运行的详情里有，列表里不带）
    IReadOnlyList<PauseSpanDto>? Pauses = null,
    // 开始时这次用到的设备上开着的报警限值（曲线上画红线；只在详情里有，这一版之前跑的没有）
    IReadOnlyList<TagLimitDto>? Limits = null,
    // 原始读数按保留设置删掉的时间（步骤、结果、报警还在；只在详情里有）
    DateTimeOffset? ReadingsClearedAt = null);

/// <summary>
/// 一次运行大概要多久（运行页、大屏的「预计做完」）：Seconds 是以前做完的几次用时的中位数（含停的时间），Runs 是按几次算的，
/// SameVersion 是不是只看了同一版流程。Seconds 空着是没有可参考的（不显示）。
/// </summary>
public sealed record RunEstimateDto(double? Seconds, int Runs, bool SameVersion);

/// <summary>一条报警限值：哪个读数、上限（High）还是下限（Low）、多少、严重还是警告。</summary>
public sealed record TagLimitDto(string Tag, string Direction, double Limit, AlarmPriority Priority);

/// <summary>一项结果：名字（收率）、数、单位、从哪来的（「手填」「从文件 a.csv 第 8 行」「DOE「x」第 3 次」）、谁什么时候填的。</summary>
public sealed record ExperimentResultDto(string Name, double Value, string? Unit, string? Source, string FilledBy, DateTimeOffset FilledAt);

public sealed record ExperimentResultInput(string Name, double? Value, string? Unit, string? Source);

/// <summary>填这一次的结果：整组换掉（没写的项去掉）。</summary>
public sealed record SaveExperimentResultsRequest(IReadOnlyList<ExperimentResultInput> Results);

/// <summary>这个流程以前填过的结果名（填的时候点一下就加上）。</summary>
public sealed record ResultNameDto(string Name, string? Unit, int Times);

public sealed record ExperimentPageDto(int Total, int Offset, int Limit, IReadOnlyList<ExperimentDto> Items);

/// <summary>筛选用：库里出现过的流程名和开始的人。</summary>
public sealed record ExperimentFacetsDto(IReadOnlyList<string> Flows, IReadOnlyList<string> People, DateTimeOffset? First, int Total);

/// <summary>一次运行里的一步（每做一次一条：循环里的同一步、重试都各算一次）。</summary>
public sealed record NodeRecordDto(
    string RunId,
    // 第几条（按开始的先后）
    int Seq,
    string NodeId,
    string DisplayName,
    // 节点在流程里的位置，比如 "2/i3/0"（第 3 个节点里循环第 3 遍的第 1 个子节点）
    string Path,
    // deviceCommand / if / loop / parallel / wait / setVariable / end
    string NodeType,
    string? DeviceId,
    string? DeviceName,
    string? CommandName,
    // Running / Succeeded / Failed / Skipped / Retrying / Cancelled
    NodeRunStatus Status,
    DateTimeOffset StartedAt,
    DateTimeOffset? EndedAt,
    double? DurationMs,
    int Attempt,
    string? Error,
    // 设备命令设置的参数（存档里写的，表达式原样）
    IReadOnlyDictionary<string, string>? Inputs,
    // 设备命令的输出
    IReadOnlyDictionary<string, object?>? Outputs);

/// <summary>运行期间一个变量的一次变化。</summary>
public sealed record VariableRecordDto(string Name, string? Value, string Type, string? NodeId, DateTimeOffset At);

/// <summary>运行期间记下的一路设备读数。</summary>
public sealed record SeriesInfoDto(
    // {设备ID}.{参数名}
    string Tag,
    string DeviceId,
    string? DeviceName,
    string Name,
    string? Unit,
    int Points,
    DateTimeOffset? First,
    DateTimeOffset? Last);

/// <summary>运行期间出现的报警（报警中心的历史有上限，这里跟着运行记录一起留着）。</summary>
public sealed record ExperimentAlarmDto(
    string AlarmId,
    string Title,
    AlarmPriority Priority,
    AlarmSource Source,
    string? DeviceName,
    string? Tag,
    double? Value,
    double? Limit,
    string? Unit,
    DateTimeOffset RaisedAt,
    DateTimeOffset? ReturnedAt,
    DateTimeOffset? AckedAt,
    string? AckedBy,
    string? Context);

/// <summary>运行结束以后补的备注（运行记录本身不能改，只能补）。</summary>
public sealed record ExperimentNoteDto(long Id, string RunId, string Text, string Author, DateTimeOffset At);

public sealed record ExperimentNoteRequest(string Text);

/// <summary>一次运行的全部：概要、参数、用到的设备、步骤、变量、报警、备注、记了哪些读数。</summary>
public sealed record ExperimentDetailDto(
    ExperimentDto Experiment,
    IReadOnlyList<ExperimentDeviceDto> Devices,
    IReadOnlyList<NodeRecordDto> Nodes,
    IReadOnlyList<VariableRecordDto> Variables,
    IReadOnlyList<ExperimentAlarmDto> Alarms,
    IReadOnlyList<ExperimentNoteDto> Notes,
    IReadOnlyList<SeriesInfoDto> Series,
    // 这次运行的记录是不是还有没写进库的（在队列里、或者数据库连不上先记在本机）
    bool Pending,
    // 报告签名：执行、审核各一个
    IReadOnlyList<ExperimentSignatureDto>? Signatures = null);

/// <summary>报告签名：Meaning 是 Execute（执行）或 Review（审核）；签名密码签的，记审计。签了执行以后结果不能再改。</summary>
public sealed record ExperimentSignatureDto(SignatureMeaning Meaning, string UserId, string Name, DateTimeOffset At);

/// <summary>在报告上签名：正文 { "signature": { "password": "…", "meaning": "Execute" | "Review" } }。</summary>
public sealed record SignExperimentRequest(SignatureRequest? Signature);

public sealed record ExperimentDeviceDto(string DeviceId, string? DeviceName);

/// <summary>数据记录现在的情况（界面上「数据记录」那一行、设置页用）。</summary>
public sealed record HistoryStatusDto(
    // "MySql" 或 "Local"（没配 MySQL，存在本机 SQLite 文件里）
    string Store,
    // 给人看的：「MySQL · 192.168.1.10/maxchemical」「本机文件 · State/history.db」
    string Where,
    bool Healthy,
    // 还在队列里等着写的条数
    int Queued,
    // 数据库连不上时先记在本机、等恢复后补写的条数
    long Spooled,
    // 队列满了丢掉的读数条数（只丢读数，不丢运行 / 步骤记录）
    long Dropped,
    // 数据库能连上、但记录本身写不进去，挪到本机 history-spool/bad 等人看的条数（这次启动以来）
    long Bad,
    string? LastError,
    DateTimeOffset? LastErrorAt,
    DateTimeOffset? LastWriteAt);

/// <summary>批量导出（画板 Helm-ReportExport「一次导出几次」）：选的几次运行，一次一行；最多 200 次。</summary>
public sealed record BatchReportRequest(IReadOnlyList<string> RunIds, string? Watermark = null);

/// <summary>导出报告：选哪些内容放进去。</summary>
public sealed record ReportRequest(
    // "excel" 或 "pdf"（pdf 由界面按这里返回的内容排版、用浏览器打印）
    string Format,
    bool Summary = true,
    bool Parameters = true,
    bool Curves = true,
    bool Steps = true,
    bool Operations = true,
    bool Alarms = true,
    bool Audit = false,
    bool RawData = false,
    // 选填，比如「仅供内部使用」（Watermark 前面）
    string? Watermark = null,
    // 放进报告的曲线（不给就按记下的读数前 3 路）
    IReadOnlyList<string>? Tags = null,
    // 报告上带不带签名（执行、审核）
    bool Signatures = true,
    // "zh"（默认）或 "en"：英文版把报告自己的字换成英文；人写的（流程名、步骤名、备注、审计里做了什么）照原样
    string Language = "zh");

/// <summary>
/// 报告的内容（PDF 用）：数字都取自运行记录。Fingerprint 是对内容算的 SHA-256 前 12 位，
/// 导出这件事记进审计（带这个校验码），拿到报告可以到审计里核对是不是 Runtime 导出过的。
/// </summary>
public sealed record ReportDto(
    string ReportId,
    DateTimeOffset GeneratedAt,
    string GeneratedBy,
    string Fingerprint,
    ReportRequest Options,
    ExperimentDetailDto Detail,
    IReadOnlyList<TagHistoryDto> Curves,
    IReadOnlyList<AuditEntryDto> Operations);

// ---- 数据页（画板 Helm-Data / Helm-DataCompare）----

/// <summary>
/// 数据页「存过的组合」：一组字段，大家共用（存在 Runtime 上，换一台电脑也有）。
/// 字段写法：设备读数是 "{设备ID}.{参数名}"，流程变量是 "var:{变量名}"。
/// </summary>
public sealed record DataViewDto(string Id, string Name, IReadOnlyList<string> Fields, string By, DateTimeOffset At, string? ById = null);

public sealed record DataViewRequest(string Name, IReadOnlyList<string> Fields);

/// <summary>
/// 导出 CSV：一次或几次运行里选的字段，全部的点（不抽稀）。
/// 一次运行：每行一个时刻，每个字段一列；几次运行（对比）：每行一个点，带「开始后多少秒」，方便对齐。
/// </summary>
public sealed record DataExportRequest(IReadOnlyList<string> Runs, IReadOnlyList<string> Fields, DateTimeOffset? From = null, DateTimeOffset? To = null);
