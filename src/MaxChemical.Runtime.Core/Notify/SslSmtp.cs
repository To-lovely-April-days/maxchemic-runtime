using System.Globalization;
using System.Net.Security;
using System.Net.Sockets;
using System.Security.Cryptography.X509Certificates;
using System.Text;

namespace MaxChemical.Runtime.Core.Notify;

/// <summary>
/// 465 端口那种「一连上就加密」的 SMTP（.NET 自带的 SmtpClient 只会 STARTTLS）：连上先 TLS，再 EHLO、登录（PLAIN 或 LOGIN）、
/// MAIL FROM / RCPT TO / DATA。正文 UTF-8、base64。服务器回 4xx 算临时的（过一会儿再试），5xx 不再试。
/// </summary>
public static class SslSmtp
{
    /// <summary>测试用：自己签的证书。正式用 null（系统的校验）。</summary>
    internal static RemoteCertificateValidationCallback? Validate;

    public static async Task SendAsync(string host, int port, string? user, string? password, string from, IReadOnlyList<string> to,
        string subject, string body, DateTimeOffset at, CancellationToken ct)
    {
        try { await SendCoreAsync(host, port, user, password, from, to, subject, body, at, ct).ConfigureAwait(false); }
        // 连接被断开（比如这个端口其实不是 SSL）、30 s 没回：过一会儿再试
        catch (IOException ex) { throw new NotifySendException($"和 {host}:{port} 的连接断了（这个端口是不是 SSL？）：{Cut(ex.Message, 80)}", retry: true, ex); }
        catch (OperationCanceledException ex) when (!ct.IsCancellationRequested) { throw new NotifySendException($"{host}:{port} 30 s 没回", retry: true, ex); }
    }

    private static async Task SendCoreAsync(string host, int port, string? user, string? password, string from, IReadOnlyList<string> to,
        string subject, string body, DateTimeOffset at, CancellationToken ct)
    {
        using var cts = CancellationTokenSource.CreateLinkedTokenSource(ct);
        cts.CancelAfter(TimeSpan.FromSeconds(30));
        var token = cts.Token;
        using var tcp = new TcpClient();
        try { await tcp.ConnectAsync(host, port, token).ConfigureAwait(false); }
        catch (SocketException ex) { throw new NotifySendException($"连不上 {host}:{port}（{ex.SocketErrorCode}）", retry: true, ex); }
        await using var ssl = new SslStream(tcp.GetStream(), false, Validate);
        try { await ssl.AuthenticateAsClientAsync(new SslClientAuthenticationOptions { TargetHost = host }, token).ConfigureAwait(false); }
        catch (System.Security.Authentication.AuthenticationException ex)
        {
            throw new NotifySendException($"和 {host}:{port} 建不起加密连接（证书不对，或者这个端口不是 SSL）：{Cut(ex.Message, 80)}", retry: false, ex);
        }
        var reader = new StreamReader(ssl, new UTF8Encoding(false), false, 1024, leaveOpen: true);
        var writer = new StreamWriter(ssl, new UTF8Encoding(false), 1024, leaveOpen: true) { NewLine = "\r\n", AutoFlush = true };

        async Task<(int Code, List<string> Lines)> Reply()
        {
            var lines = new List<string>();
            while (true)
            {
                var line = await reader.ReadLineAsync(token).ConfigureAwait(false) ?? throw new NotifySendException("邮件服务器断开了", retry: true);
                lines.Add(line.Length > 4 ? line[4..] : "");
                if (line.Length < 3 || !int.TryParse(line[..3], NumberStyles.None, CultureInfo.InvariantCulture, out var code))
                    throw new NotifySendException($"邮件服务器回的看不懂：{Cut(line, 60)}", retry: false);
                if (line.Length == 3 || line[3] != '-') return (code, lines);
            }
        }
        // label：出错时说是哪一步（登录那几步不把命令本身写出来，里面有密码）
        async Task<List<string>> Expect(string? cmd, string? label, params int[] ok)
        {
            if (cmd != null) await writer.WriteLineAsync(cmd.AsMemory(), token).ConfigureAwait(false);
            var (code, lines) = await Reply().ConfigureAwait(false);
            if (ok.Contains(code)) return lines;
            var what = label ?? (cmd == null ? "连上" : cmd.Split(' ')[0]);
            if (code == 535) throw new NotifySendException("邮箱登录不上：用户名或密码不对（有的邮箱要用「授权码」，不是登录密码）", retry: false);
            throw new NotifySendException($"邮件服务器拒绝了（{what}，{code}）：{Cut(string.Join(" ", lines), 100)}", retry: code is >= 400 and < 500);
        }

        await Expect(null, null, 220).ConfigureAwait(false);
        var ehlo = await Expect("EHLO maxchemical", null, 250).ConfigureAwait(false);
        if (!string.IsNullOrEmpty(user))
        {
            var auth = ehlo.FirstOrDefault(l => l.StartsWith("AUTH", StringComparison.OrdinalIgnoreCase))?.ToUpperInvariant() ?? "";
            if (auth.Length == 0) throw new NotifySendException("这个邮件服务器不让登录：不用登录就把登录名空着，要登录就换它给的端口和加密方式", retry: false);
            if (auth.Contains("PLAIN"))
                await Expect("AUTH PLAIN " + B64($"\0{user}\0{password}"), "登录", 235).ConfigureAwait(false);
            else
            {
                await Expect("AUTH LOGIN", "登录", 334).ConfigureAwait(false);
                await Expect(B64(user), "登录", 334).ConfigureAwait(false);
                await Expect(B64(password ?? ""), "登录", 235).ConfigureAwait(false);
            }
        }
        await Expect($"MAIL FROM:<{from}>", "发件人", 250).ConfigureAwait(false);
        // 有收件人被拒（地址不对）：别的照发，发完说是哪几个没收
        var refused = new List<string>();
        foreach (var t in to)
        {
            await writer.WriteLineAsync($"RCPT TO:<{t}>".AsMemory(), token).ConfigureAwait(false);
            var (code, lines) = await Reply().ConfigureAwait(false);
            if (code is 250 or 251) continue;
            if (code is >= 400 and < 500) throw new NotifySendException($"邮件服务器暂时不收（收件人 {t}，{code}）：{Cut(string.Join(" ", lines), 100)}", retry: true);
            refused.Add(t);
        }
        if (refused.Count == to.Count) throw new NotifySendException($"收件人都被拒了：{string.Join("、", refused)}", retry: false);
        await Expect("DATA", null, 354).ConfigureAwait(false);
        await writer.WriteAsync(Message(from, to, subject, body, at).AsMemory(), token).ConfigureAwait(false);
        await Expect(".", "发正文", 250).ConfigureAwait(false);
        try { await writer.WriteLineAsync("QUIT".AsMemory(), token).ConfigureAwait(false); } catch (IOException) { }
        if (refused.Count > 0) throw new NotifySendException($"发给别人了，但这几个收件人被拒：{string.Join("、", refused)}（地址对不对？）", retry: false);
    }

    /// <summary>邮件本身：标题按 RFC 2047 编码，正文 base64（每行 76 个字）。行首的「.」不用管：base64 里没有点。</summary>
    internal static string Message(string from, IReadOnlyList<string> to, string subject, string body, DateTimeOffset at)
    {
        var sb = new StringBuilder();
        sb.Append("From: ").Append(from).Append("\r\n");
        sb.Append("To: ").Append(string.Join(", ", to)).Append("\r\n");
        // 标题分成几段编码（每段不超过 45 字节的原文，一行一段），长标题也不超过一行的长度限制
        sb.Append("Subject:");
        foreach (var part in Chunks(subject, 45)) sb.Append(" =?UTF-8?B?").Append(B64(part)).Append("?=\r\n");
        sb.Append("Date: ").Append(at.ToString("ddd, dd MMM yyyy HH:mm:ss ", CultureInfo.InvariantCulture)).Append(at.ToString("zzz", CultureInfo.InvariantCulture).Replace(":", "")).Append("\r\n");
        sb.Append("Message-ID: <").Append(Guid.NewGuid().ToString("N")).Append('@').Append(from.Contains('@') ? from[(from.IndexOf('@') + 1)..] : "maxchemical").Append(">\r\n");
        sb.Append("MIME-Version: 1.0\r\nContent-Type: text/plain; charset=utf-8\r\nContent-Transfer-Encoding: base64\r\n\r\n");
        var b = B64(body.Replace("\r\n", "\n").Replace("\n", "\r\n"));
        for (var i = 0; i < b.Length; i += 76) sb.Append(b, i, Math.Min(76, b.Length - i)).Append("\r\n");
        return sb.ToString();
    }

    private static IEnumerable<string> Chunks(string s, int maxBytes)
    {
        var cur = new StringBuilder();
        var bytes = 0;
        var e = System.Globalization.StringInfo.GetTextElementEnumerator(s);
        while (e.MoveNext())
        {
            var el = (string)e.Current;
            var n = Encoding.UTF8.GetByteCount(el);
            if (bytes + n > maxBytes && cur.Length > 0) { yield return cur.ToString(); cur.Clear(); bytes = 0; }
            cur.Append(el);
            bytes += n;
        }
        if (cur.Length > 0 || s.Length == 0) yield return cur.ToString();
    }

    private static string B64(string s) => Convert.ToBase64String(Encoding.UTF8.GetBytes(s));
    private static string Cut(string s, int n) => s.Length <= n ? s : s[..n] + "…";
}
