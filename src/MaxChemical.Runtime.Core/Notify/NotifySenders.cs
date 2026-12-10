using System.Globalization;
using System.Net.Mail;
using System.Security.Cryptography;
using System.Text;
using System.Text.Json;
using System.Text.Json.Nodes;

namespace MaxChemical.Runtime.Core.Notify;

/// <summary>要发的一条：Level critical / warning / info。</summary>
public sealed record NotifyMessage(string Event, string Title, IReadOnlyList<string> Lines, string Level, DateTimeOffset At, string Station);

/// <summary>发的时候用的设置（密钥已经解开）。</summary>
public sealed record ChannelSend(string Kind, string Name, string? Url, string? SignSecret, string? Mention,
    string? SmtpHost, int? SmtpPort, bool SmtpStartTls, string? SmtpUser, string? Password, string? From, IReadOnlyList<string> To, bool SmtpSsl = false);

public sealed class NotifySendException : Exception
{
    public NotifySendException(string message, bool retry = true, Exception? inner = null) : base(message, inner) => Retry = retry;
    /// <summary>值不值得再试（地址 / 密钥不对的不再试）。</summary>
    public bool Retry { get; }
}

public interface INotifySender
{
    Task SendAsync(ChannelSend ch, NotifyMessage msg, CancellationToken ct);
}

/// <summary>
/// 几种发法：企业微信 / 钉钉 / 飞书群机器人（各家的 JSON 不一样，钉钉、飞书可以「加签」）、通用 webhook（JSON）、邮件（SMTP，STARTTLS 或 465 的 SSL）。
/// 机器人回 200 但 errcode / code 不是 0 也算没发出去（比如关键词不对、加签不对）。
/// </summary>
public sealed class NotifySender : INotifySender
{
    private readonly HttpClient _http;
    private readonly TimeProvider _time;

    public NotifySender(HttpClient http, TimeProvider time)
    {
        _http = http;
        _time = time;
    }

    public static string Text(NotifyMessage m) =>
        $"【{m.Station}】{m.Title}\n" + string.Join("\n", m.Lines) + $"\n{m.At:MM-dd HH:mm:ss}";

    private static string Markdown(NotifyMessage m) =>
        $"### {(m.Level == "critical" ? "【严重】" : m.Level == "warning" ? "【警告】" : "")}{m.Title}\n" + string.Join("\n", m.Lines.Select(l => "> " + l)) + $"\n\n{m.Station} · {m.At:MM-dd HH:mm:ss}";

    private static IEnumerable<string> Mentions(string? mention) =>
        (mention ?? "").Split(new[] { ',', '，', ' ', ';' }, StringSplitOptions.RemoveEmptyEntries | StringSplitOptions.TrimEntries);

    public async Task SendAsync(ChannelSend ch, NotifyMessage msg, CancellationToken ct)
    {
        switch (ch.Kind)
        {
            case "wecom":
            {
                // 企业微信群机器人：markdown 里 @ 不了人，要 @ 的另发一条 text
                await PostRobotAsync(ch.Url!, new JsonObject { ["msgtype"] = "markdown", ["markdown"] = new JsonObject { ["content"] = Markdown(msg) } }, "errcode", ct).ConfigureAwait(false);
                var at = Mentions(ch.Mention).ToList();
                if (at.Count > 0)
                    try
                    {
                        await PostRobotAsync(ch.Url!, new JsonObject
                    {
                        ["msgtype"] = "text",
                        ["text"] = new JsonObject { ["content"] = msg.Title, ["mentioned_mobile_list"] = new JsonArray(at.Select(a => (JsonNode)JsonValue.Create(a == "all" ? "@all" : a)!).ToArray()) },
                    }, "errcode", ct).ConfigureAwait(false);
                    }
                    catch (NotifySendException ex)
                    {
                        // 消息本身已经发出去了：不再试（再试会把消息重发一遍）
                        throw new NotifySendException("消息发了，@ 人那条没发出去：" + ex.Message, retry: false, ex);
                    }
                break;
            }
            case "dingtalk":
            {
                var url = ch.Url!;
                if (!string.IsNullOrEmpty(ch.SignSecret))
                {
                    // 钉钉加签：timestamp（毫秒）+ "\n" + secret，HmacSHA256，Base64 再 URL 编码
                    var ts = _time.GetUtcNow().ToUnixTimeMilliseconds().ToString(CultureInfo.InvariantCulture);
                    using var h = new HMACSHA256(Encoding.UTF8.GetBytes(ch.SignSecret));
                    var sign = Uri.EscapeDataString(Convert.ToBase64String(h.ComputeHash(Encoding.UTF8.GetBytes(ts + "\n" + ch.SignSecret))));
                    url += (url.Contains('?') ? "&" : "?") + $"timestamp={ts}&sign={sign}";
                }
                var at = Mentions(ch.Mention).ToList();
                var text = Markdown(msg) + (at.Count > 0 ? "\n\n" + string.Join(" ", at.Where(a => a != "all").Select(a => "@" + a)) : "");
                await PostRobotAsync(url, new JsonObject
                {
                    ["msgtype"] = "markdown",
                    ["markdown"] = new JsonObject { ["title"] = msg.Title, ["text"] = text },
                    ["at"] = new JsonObject { ["atMobiles"] = new JsonArray(at.Where(a => a != "all").Select(a => (JsonNode)JsonValue.Create(a)!).ToArray()), ["isAtAll"] = at.Contains("all") },
                }, "errcode", ct).ConfigureAwait(false);
                break;
            }
            case "feishu":
            {
                var body = new JsonObject { ["msg_type"] = "text", ["content"] = new JsonObject { ["text"] = Text(msg) + (Mentions(ch.Mention).Contains("all") ? "\n<at user_id=\"all\">所有人</at>" : "") } };
                if (!string.IsNullOrEmpty(ch.SignSecret))
                {
                    // 飞书加签：key = timestamp（秒）+ "\n" + secret，对空内容做 HmacSHA256，Base64
                    var ts = _time.GetUtcNow().ToUnixTimeSeconds().ToString(CultureInfo.InvariantCulture);
                    using var h = new HMACSHA256(Encoding.UTF8.GetBytes(ts + "\n" + ch.SignSecret));
                    body["timestamp"] = ts;
                    body["sign"] = Convert.ToBase64String(h.ComputeHash(Array.Empty<byte>()));
                }
                await PostRobotAsync(ch.Url!, body, "code", ct).ConfigureAwait(false);
                break;
            }
            case "webhook":
                await PostRobotAsync(ch.Url!, new JsonObject
                {
                    ["event"] = msg.Event, ["level"] = msg.Level, ["title"] = msg.Title, ["text"] = string.Join("\n", msg.Lines),
                    ["station"] = msg.Station, ["at"] = msg.At.ToString("o", CultureInfo.InvariantCulture),
                }, null, ct).ConfigureAwait(false);
                break;
            case "email":
                await SendMailAsync(ch, msg, ct).ConfigureAwait(false);
                break;
            default:
                throw new NotifySendException($"不认识的发法「{ch.Kind}」", retry: false);
        }
    }

    private async Task PostRobotAsync(string url, JsonObject body, string? codeField, CancellationToken ct)
    {
        using var req = new HttpRequestMessage(HttpMethod.Post, url) { Content = new StringContent(body.ToJsonString(), Encoding.UTF8, "application/json") };
        HttpResponseMessage resp;
        try
        {
            resp = await _http.SendAsync(req, ct).ConfigureAwait(false);
        }
        catch (HttpRequestException ex)
        {
            throw new NotifySendException("连不上：" + (ex.InnerException?.Message ?? ex.Message), retry: true, ex);
        }
        using (resp)
        {
            var raw = await resp.Content.ReadAsStringAsync(ct).ConfigureAwait(false);
            if (!resp.IsSuccessStatusCode)
                throw new NotifySendException($"{(int)resp.StatusCode} {Cut(raw, 120)}", retry: (int)resp.StatusCode >= 500 || (int)resp.StatusCode == 429);
            if (codeField == null) return;
            JsonNode? doc = null;
            try { doc = JsonNode.Parse(raw); } catch (Exception ex) when (ex is JsonException or InvalidOperationException) { }
            // 飞书新版回 code，旧版回 StatusCode；企业微信、钉钉回 errcode
            var code = (doc as JsonObject)?[codeField] ?? (doc as JsonObject)?["errcode"] ?? (doc as JsonObject)?["code"] ?? (doc as JsonObject)?["StatusCode"];
            if (code is JsonValue v && v.TryGetValue<int>(out var c) && c != 0)
                // 机器人限流（企业微信 45009、钉钉 130101、飞书 11232）过一会儿再试；别的（关键词、加签、地址不对）再试也没用
                throw new NotifySendException($"机器人没收（{c}）：{Cut(doc?["errmsg"]?.ToString() ?? doc?["msg"]?.ToString() ?? doc?["StatusMessage"]?.ToString() ?? raw, 120)}", retry: c is 45009 or 130101 or 11232);
        }
    }

    private static async Task SendMailAsync(ChannelSend ch, NotifyMessage msg, CancellationToken ct)
    {
        if (string.IsNullOrWhiteSpace(ch.SmtpHost) || ch.To.Count == 0 || string.IsNullOrWhiteSpace(ch.From))
            throw new NotifySendException("邮件设置不全（服务器、发件人、收件人）", retry: false);
        if (ch.SmtpSsl)
        {
            // 465：一连上就加密（自带的 SmtpClient 不会）
            await SslSmtp.SendAsync(ch.SmtpHost, ch.SmtpPort ?? 465, ch.SmtpUser, ch.Password, ch.From, ch.To, $"【{msg.Station}】{msg.Title}", Text(msg), msg.At, ct).ConfigureAwait(false);
            return;
        }
        using var client = new SmtpClient(ch.SmtpHost, ch.SmtpPort ?? 587) { EnableSsl = ch.SmtpStartTls, DeliveryMethod = SmtpDeliveryMethod.Network, Timeout = 30000 };
        if (!string.IsNullOrEmpty(ch.SmtpUser)) client.Credentials = new System.Net.NetworkCredential(ch.SmtpUser, ch.Password ?? "");
        using var mail = new MailMessage { From = new MailAddress(ch.From), Subject = $"【{msg.Station}】{msg.Title}", Body = Text(msg), BodyEncoding = Encoding.UTF8, SubjectEncoding = Encoding.UTF8 };
        foreach (var to in ch.To) mail.To.Add(to);
        try
        {
            await client.SendMailAsync(mail, ct).ConfigureAwait(false);
        }
        catch (SmtpException ex)
        {
            var retry = ex.StatusCode is SmtpStatusCode.ServiceNotAvailable or SmtpStatusCode.MailboxBusy or SmtpStatusCode.LocalErrorInProcessing or SmtpStatusCode.GeneralFailure;
            throw new NotifySendException($"邮件没发出去：{Cut(ex.Message, 120)}", retry, ex);
        }
    }

    private static string Cut(string s, int n) => s.Length <= n ? s : s[..n] + "…";
}
