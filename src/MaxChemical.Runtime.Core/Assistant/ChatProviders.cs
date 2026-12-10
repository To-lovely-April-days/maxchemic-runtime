using System.Collections.Concurrent;
using System.Text.Json;
using System.Text.Json.Nodes;
using Anthropic;
using Anthropic.Models.Beta.Messages;

namespace MaxChemical.Runtime.Core.Assistant;

/// <summary>一轮对话：系统提示 + 前面几轮 + 这次的问题。</summary>
public sealed record ChatTurn(string Role, string Text);

/// <summary>Stop：refusal 被拒答 / max_tokens 截断 / filtered 被服务商的内容过滤拦下 / null 正常。</summary>
public sealed record ChatResult(string Text, string? Stop);

/// <summary>服务商回了错误（带 HTTP 状态）：给界面说人话用。</summary>
public sealed class ChatProviderException : Exception
{
    public ChatProviderException(int status, string message, Exception? inner = null) : base(message, inner) => Status = status;
    public int Status { get; }
}

/// <summary>发给模型、拿回一段话。不同的服务商一个实现。</summary>
public interface IChatProvider
{
    Task<ChatResult> CompleteAsync(ChatModelConfig model, string apiKey, string system, IReadOnlyList<ChatTurn> turns, CancellationToken ct);
}

/// <summary>调用时用的模型设置（密钥另外给，不放这里）。</summary>
public sealed record ChatModelConfig(string Provider, string? BaseUrl, string Model, int MaxTokens);

/// <summary>按 Provider 选实现。测试里可以换成假的。</summary>
public sealed class ChatProviders
{
    private readonly Dictionary<string, IChatProvider> _byName;

    public ChatProviders(IEnumerable<(string Name, IChatProvider Provider)> providers) =>
        _byName = providers.ToDictionary(p => p.Name, p => p.Provider, StringComparer.Ordinal);

    public static ChatProviders Default(HttpClient http) => new(new (string, IChatProvider)[] { ("anthropic", new AnthropicChatProvider()), ("openai", new OpenAiCompatibleChatProvider(http)) });

    public IChatProvider Get(string name) => _byName.TryGetValue(name, out var p) ? p : throw new InvalidOperationException($"不认识的服务商「{name}」");
}

/// <summary>
/// Claude：Anthropic 官方 C# SDK。思考用默认（新模型是自适应），不另外设。
/// 新的几个模型（Opus 5.5、Sonnet 5.5、Fable、Opus 5）打开服务端的拒答回退（fallbacks: default）：安全分类拦下时由别的模型接着回答。
/// BaseUrl 留空走官方地址；填了就是代理 / 网关。客户端按「密钥 + 地址」留着重用（不每次新建连接）。
/// </summary>
public sealed class AnthropicChatProvider : IChatProvider
{
    private static readonly HashSet<string> FallbackModels = new(StringComparer.Ordinal) { "claude-opus-5-5", "claude-sonnet-5-5", "claude-fable-5-2", "claude-fable-5-1", "claude-opus-5" };
    private readonly ConcurrentDictionary<(string Key, string? Url), AnthropicClient> _clients = new();

    public async Task<ChatResult> CompleteAsync(ChatModelConfig model, string apiKey, string system, IReadOnlyList<ChatTurn> turns, CancellationToken ct)
    {
        // 没有密钥不调（SDK 会去找这台电脑上的环境变量 / 登录配置，不能让它用别的账号）
        if (string.IsNullOrEmpty(apiKey)) throw new ChatProviderException(401, "没填密钥");
        var url = string.IsNullOrWhiteSpace(model.BaseUrl) ? null : model.BaseUrl.TrimEnd('/');
        if (_clients.Count > 20) _clients.Clear();
        var client = _clients.GetOrAdd((apiKey, url), k => k.Url == null ? new AnthropicClient { ApiKey = k.Key } : new AnthropicClient { ApiKey = k.Key, BaseUrl = k.Url });
        var messages = new List<BetaMessageParam>();
        foreach (var t in turns)
            messages.Add(t.Role == "assistant" ? new BetaAssistantMessageParam { Content = t.Text } : new BetaUserMessageParam { Content = t.Text });
        var p = new MessageCreateParams
        {
            Model = model.Model,
            MaxTokens = model.MaxTokens,
            System = system,
            Messages = messages,
        };
        if (FallbackModels.Contains(model.Model))
            p = p with { Betas = ["server-side-fallback-2026-07-01"], Fallbacks = new Default() };
        BetaMessage resp;
        try
        {
            resp = await client.Beta.Messages.Create(p, ct).ConfigureAwait(false);
        }
        catch (Anthropic.Exceptions.AnthropicUnauthorizedException ex)
        {
            throw new ChatProviderException(401, "密钥不对", ex);
        }
        catch (Anthropic.Exceptions.AnthropicApiException ex)
        {
            throw new ChatProviderException(502, Short(ex.Message), ex);
        }
        var text = string.Join("\n", resp.Content.Select(b => b.Value).OfType<BetaTextBlock>().Select(b => b.Text));
        var stop = resp.StopReason == null ? null : resp.StopReason == "refusal" ? "refusal" : resp.StopReason == "max_tokens" ? "max_tokens" : null;
        return new ChatResult(text, stop);
    }

    private static string Short(string s) => s.Length <= 160 ? s : s[..160] + "…";
}

/// <summary>
/// OpenAI 兼容接口（POST {BaseUrl}/chat/completions）：DeepSeek、通义千问（兼容模式）、Kimi、OpenAI、本机 Ollama 都是这种。
/// 本机 Ollama 不要密钥，密钥空着就不带 Authorization。OpenAI 自己的新模型要 max_completion_tokens，别家还是 max_tokens。
/// 回答的格式各家略有不同（content 是字符串或一串片段、错误是对象或字符串），都按宽松的读。
/// </summary>
public sealed class OpenAiCompatibleChatProvider : IChatProvider
{
    private readonly HttpClient _http;

    public OpenAiCompatibleChatProvider(HttpClient http) => _http = http;

    public async Task<ChatResult> CompleteAsync(ChatModelConfig model, string apiKey, string system, IReadOnlyList<ChatTurn> turns, CancellationToken ct)
    {
        if (string.IsNullOrWhiteSpace(model.BaseUrl)) throw new ChatProviderException(400, "OpenAI 兼容接口要填地址");
        var baseUrl = model.BaseUrl.TrimEnd('/');
        var msgs = new JsonArray { new JsonObject { ["role"] = "system", ["content"] = system } };
        foreach (var t in turns) msgs.Add(new JsonObject { ["role"] = t.Role == "assistant" ? "assistant" : "user", ["content"] = t.Text });
        var isOpenAi = Uri.TryCreate(baseUrl, UriKind.Absolute, out var u) && u.Host.EndsWith("openai.com", StringComparison.OrdinalIgnoreCase);
        var body = new JsonObject { ["model"] = model.Model, ["messages"] = msgs, ["stream"] = false };
        body[isOpenAi ? "max_completion_tokens" : "max_tokens"] = model.MaxTokens;
        // 带 Content-Length 发（不用分块）：有的本机小服务不认分块的请求
        using var req = new HttpRequestMessage(HttpMethod.Post, baseUrl + "/chat/completions") { Content = new StringContent(body.ToJsonString(), System.Text.Encoding.UTF8, "application/json") };
        if (!string.IsNullOrEmpty(apiKey)) req.Headers.Authorization = new System.Net.Http.Headers.AuthenticationHeaderValue("Bearer", apiKey);
        using var resp = await _http.SendAsync(req, ct).ConfigureAwait(false);
        var raw = await resp.Content.ReadAsStringAsync(ct).ConfigureAwait(false);
        JsonNode? doc = null;
        try { doc = JsonNode.Parse(raw); } catch (JsonException) { }
        if (!resp.IsSuccessStatusCode)
        {
            var err = doc is JsonObject o && o["error"] is { } e ? (e is JsonObject eo ? Str(eo["message"]) : Str(e)) : null;
            throw new ChatProviderException((int)resp.StatusCode, $"{(int)resp.StatusCode} {Short(err ?? (doc == null ? "（回的不是 JSON）" : ""))}".Trim());
        }
        if (doc is not JsonObject root || root["choices"] is not JsonArray choices || choices.Count == 0 || choices[0] is not JsonObject choice)
            throw new ChatProviderException(502, doc == null ? "回的不是 JSON（地址是不是填错了？）" : "回的格式不认识（没有 choices）");
        var content = choice["message"] is JsonObject msg ? msg["content"] : null;
        var text = content switch
        {
            JsonValue v => Str(v) ?? "",
            // 有的网关把 content 拆成一串片段：[{type:"text", text:"…"}]
            JsonArray parts => string.Join("", parts.OfType<JsonObject>().Select(x => Str(x["text"]) ?? "")),
            _ => "",
        };
        var finish = Str(choice["finish_reason"]);
        return new ChatResult(text, finish switch { "length" => "max_tokens", "content_filter" => "filtered", _ => null });
    }

    private static string? Str(JsonNode? n) => n is JsonValue v && v.TryGetValue<string>(out var s) ? s : null;

    private static string Short(string s) => s.Length <= 160 ? s : s[..160] + "…";
}
