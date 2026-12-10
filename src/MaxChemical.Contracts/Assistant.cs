namespace MaxChemical.Contracts;

// 小桐助手（画板 Helm-Xiaotong / XtDoe / XtFlow；设置 · 模型）

/// <summary>
/// 一个能用的模型。Provider：anthropic（Claude，走 Anthropic 官方 SDK）/ openai（OpenAI 兼容接口：DeepSeek、通义千问、Kimi、OpenAI、本机 Ollama……）。
/// 密钥只进不出：HasKey / KeyHint（后四位）给界面看，原文不回传。
/// </summary>
public sealed record AssistantModelDto(
    string Id,
    string Name,
    string Provider,
    string? BaseUrl,
    string Model,
    bool HasKey,
    string? KeyHint,
    string? UpdatedBy,
    DateTimeOffset? UpdatedAt);

/// <param name="ActiveId">现在用哪个；空 = 小桐关着。</param>
/// <param name="SendData">允许把运行记录、报警、读数、DOE 这些发给模型服务商（关了就只发问题本身）。</param>
public sealed record AssistantSettingsDto(IReadOnlyList<AssistantModelDto> Models, string? ActiveId, bool SendData, string? UpdatedBy, DateTimeOffset? UpdatedAt);

/// <summary>普通账号看到的：小桐开没开、用的哪个模型（不给地址和密钥）。</summary>
public sealed record AssistantStatusDto(bool Ready, string? ModelName, string? Provider, bool SendData, string? Why);

/// <summary>加 / 改一个模型。ApiKey：null 不改原来的，"" 清掉，其他是新的密钥。</summary>
public sealed record SaveAssistantModelRequest(string? Id, string Name, string Provider, string? BaseUrl, string Model, string? ApiKey);

public sealed record SetActiveAssistantRequest(string? ActiveId, bool? SendData);

public sealed record AssistantTestResultDto(bool Ok, string Text, double Seconds);

/// <summary>
/// 问小桐。Context：在哪儿问的——run（运行，Id 是运行编号，空 = 现在这次）/ doe（Id 是 DOE）/ flow（Id 是项目）/ page（别的页，只有问题）。
/// Messages：这次对话前面的几轮（role user / assistant），最后一条是这次的问题。
/// </summary>
public sealed record AssistantChatRequest(AssistantContextRequest Context, IReadOnlyList<AssistantMessageDto> Messages);

public sealed record AssistantContextRequest(string Kind, string? Id);

public sealed record AssistantMessageDto(string Role, string Text);

/// <param name="Sees">「看得到：这个流程、最近 1 h 的数据、报警」</param>
/// <param name="Sources">这次发给模型的东西（依据）。</param>
public sealed record AssistantReplyDto(string Text, string ModelName, string Sees, IReadOnlyList<string> Sources, double Seconds, string? Stop);

// ---- 帮你写流程（画板 XtFlow）----

/// <summary>
/// 让小桐按一句话写流程草稿。Messages 和问小桐一样：前面几轮（assistant 那几轮是上次的草稿 JSON，原样带回来）+ 这次的话。
/// </summary>
public sealed record FlowDraftRequest(string ProjectId, IReadOnlyList<AssistantMessageDto> Messages);

/// <summary>
/// 一步草稿。Do：device 设备命令 / wait 等一段时间 / waitStable 等设备稳住 / waitUntil 等到条件成立 / if 如果 / loop 重复 / parallel 几路同时 / set 设变量 / log 记一笔 / notify 发通知 / end 结束。
/// Branches：if 是 [是, 否]，loop 是 [每一遍]，parallel 是每一路。Problem 不是空的：这一步 Runtime 认不了（设备、命令、参数不对，或者超出范围），放不进流程。
/// </summary>
public sealed record DraftStepDto(
    string Do,
    string? DeviceId,
    string? DeviceName,
    string? Command,
    IReadOnlyDictionary<string, string> Params,
    // wait：多久；waitStable：稳住以后再停多久
    double? WaitValue,
    // Seconds / Minutes / Hours
    string? WaitUnit,
    // waitStable：等哪几台（设备 ID）
    IReadOnlyList<string> StableDeviceIds,
    // if / waitUntil 的条件：左边、比较（GreaterThan…）、右边
    string? Left,
    string? Op,
    string? Right,
    // waitUntil / waitStable 最多等多久（秒）；null = 一直等
    double? TimeoutSeconds,
    // loop：几次（数或 $变量）、每遍之间等多久（毫秒）
    string? Count,
    double? GapMs,
    // set：变量名、值、类型（Number / Boolean / String，按值推出来）
    string? VarName,
    string? VarValue,
    string? VarType,
    IReadOnlyList<IReadOnlyList<DraftStepDto>> Branches,
    // log：记哪几样、备注；notify：标题、几句话、级别、发到哪（设置 · 通知里的 ID）
    IReadOnlyList<string> Items,
    string? Note,
    string? Title,
    string? Body,
    string? Level,
    IReadOnlyList<string> ChannelIds,
    // if / waitUntil 再加的几条条件；AnyOf = 或（false = 且）
    IReadOnlyList<DraftCondDto> More,
    bool AnyOf,
    // 这一步最多做多久（秒）、出错了怎么办（pause 停下等人 / retry 重试 Retries 次 / skip 跳过 / stop 中止；null = 默认中止）
    double? TimeLimitSeconds,
    string? OnError,
    int? Retries,
    // 给人看的一句话（「升温到 330 ℃」）
    string Text,
    string? Problem);

public sealed record DraftCondDto(string Left, string Op, string Right);

/// <param name="Say">模型说的一句话。</param>
/// <param name="Assumptions">「我替你定了这几样」：话里没说、模型自己定的。</param>
/// <param name="Checks">Runtime 检查过的（设备都在画布上、数都在范围里……）。</param>
/// <param name="Warnings">要人看一眼的（Runtime 做不到的、条件引用的读数前面没读……）。</param>
/// <param name="Raw">模型回的草稿（JSON），下一轮原样带回来。</param>
public sealed record FlowDraftDto(
    string Title,
    string Say,
    IReadOnlyList<DraftStepDto> Steps,
    int StepCount,
    IReadOnlyList<string> Assumptions,
    IReadOnlyList<string> Checks,
    IReadOnlyList<string> Warnings,
    int Problems,
    string Raw,
    string ModelName,
    string Sees,
    double Seconds);
