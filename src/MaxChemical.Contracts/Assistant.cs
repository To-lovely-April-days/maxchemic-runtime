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
