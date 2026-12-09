using System.Globalization;
using System.Security.Cryptography;
using System.Text;
using System.Text.Json;

namespace MaxChemical.Runtime.Core.Accounts;

/// <summary>
/// 密码哈希：PBKDF2-SHA256，每个密码一个随机盐，默认 120000 次迭代。
/// 存成 "pbkdf2-sha256$迭代次数$盐(base64)$哈希(base64)"，次数存在里面，以后调高不影响旧密码。比较用定长时间比较。
/// </summary>
public static class PasswordHasher
{
    public const int DefaultIterations = 120_000;
    private const int SaltBytes = 16;
    private const int HashBytes = 32;

    public static string Hash(string password, int iterations = DefaultIterations)
    {
        var salt = RandomNumberGenerator.GetBytes(SaltBytes);
        var hash = Rfc2898DeriveBytes.Pbkdf2(Encoding.UTF8.GetBytes(password), salt, iterations, HashAlgorithmName.SHA256, HashBytes);
        return $"pbkdf2-sha256${iterations.ToString(CultureInfo.InvariantCulture)}${Convert.ToBase64String(salt)}${Convert.ToBase64String(hash)}";
    }

    public static bool Verify(string password, string? stored)
    {
        if (string.IsNullOrEmpty(stored) || password == null) return false;
        var parts = stored.Split('$');
        if (parts.Length != 4 || parts[0] != "pbkdf2-sha256" || !int.TryParse(parts[1], NumberStyles.None, CultureInfo.InvariantCulture, out var iterations) || iterations < 1)
            return false;
        byte[] salt, expected;
        try
        {
            salt = Convert.FromBase64String(parts[2]);
            expected = Convert.FromBase64String(parts[3]);
        }
        catch (FormatException)
        {
            return false;
        }
        var actual = Rfc2898DeriveBytes.Pbkdf2(Encoding.UTF8.GetBytes(password), salt, iterations, HashAlgorithmName.SHA256, expected.Length);
        return CryptographicOperations.FixedTimeEquals(actual, expected);
    }

    // 一次性密码：像 K7-pq29-xa，去掉了容易看错的 0 O 1 l I
    private const string Upper = "ABCDEFGHJKLMNPQRSTUVWXYZ";
    private const string Digits = "23456789";
    private const string Lower = "abcdefghijkmnpqrstuvwxyz";

    public static string OneTimePassword()
    {
        char Pick(string set) => set[RandomNumberGenerator.GetInt32(set.Length)];
        string Mixed(int n) => new(Enumerable.Range(0, n).Select(_ => Pick(Lower + Digits)).ToArray());
        return $"{Pick(Upper)}{Pick(Digits)}-{Mixed(4)}-{Mixed(2)}";
    }
}

/// <summary>
/// 登录凭证：标准 JWT（HS256），里面带会话号 sid、用户 sub、到期时间 exp。
/// 密钥第一次启动时随机生成，存在 State/ 下（不放 appsettings）。服务端还记着会话，退出 / 停用 / 重设时马上作废。
/// </summary>
public sealed class TokenSigner
{
    private readonly byte[] _key;

    public TokenSigner(byte[] key) => _key = key;

    public sealed record Claims(string Sid, string Sub, long Exp);

    public string Issue(Claims c)
    {
        var header = B64(Encoding.UTF8.GetBytes("{\"alg\":\"HS256\",\"typ\":\"JWT\"}"));
        var payload = B64(JsonSerializer.SerializeToUtf8Bytes(new Dictionary<string, object> { ["sid"] = c.Sid, ["sub"] = c.Sub, ["exp"] = c.Exp }));
        var sig = B64(HMACSHA256.HashData(_key, Encoding.ASCII.GetBytes(header + "." + payload)));
        return header + "." + payload + "." + sig;
    }

    /// <summary>签名对、格式对就返回内容（到没到期由调用方判断）；否则 null。</summary>
    public Claims? Read(string? token)
    {
        if (string.IsNullOrEmpty(token) || token.Length > 4096) return null;
        var parts = token.Split('.');
        if (parts.Length != 3) return null;
        try
        {
            var expected = HMACSHA256.HashData(_key, Encoding.ASCII.GetBytes(parts[0] + "." + parts[1]));
            if (!CryptographicOperations.FixedTimeEquals(expected, UnB64(parts[2]))) return null;
            using var header = JsonDocument.Parse(UnB64(parts[0]));
            if (!header.RootElement.TryGetProperty("alg", out var alg) || alg.GetString() != "HS256") return null;
            using var doc = JsonDocument.Parse(UnB64(parts[1]));
            var root = doc.RootElement;
            return new Claims(root.GetProperty("sid").GetString() ?? "", root.GetProperty("sub").GetString() ?? "", root.GetProperty("exp").GetInt64());
        }
        catch (Exception ex) when (ex is FormatException or JsonException or KeyNotFoundException or InvalidOperationException)
        {
            return null;
        }
    }

    private static string B64(byte[] b) => Convert.ToBase64String(b).TrimEnd('=').Replace('+', '-').Replace('/', '_');

    private static byte[] UnB64(string s)
    {
        s = s.Replace('-', '+').Replace('_', '/');
        return Convert.FromBase64String(s.PadRight(s.Length + (4 - s.Length % 4) % 4, '='));
    }
}
