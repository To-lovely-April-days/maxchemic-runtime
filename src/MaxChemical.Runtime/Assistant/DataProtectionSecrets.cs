using MaxChemical.Runtime.Core.Assistant;
using Microsoft.AspNetCore.DataProtection;

namespace MaxChemical.Runtime.Assistant;

/// <summary>
/// 小桐的模型密钥加密存盘：ASP.NET Core Data Protection，加密用的密钥放在 Runtime 的 State/keys（Windows 上再用 DPAPI 保护那份密钥）。
/// 拷走 State/assistant.json 没有 State/keys 解不开；换电脑要重新填密钥。
/// </summary>
public sealed class DataProtectionSecrets : ISecretProtector
{
    private readonly IDataProtector _p;

    public DataProtectionSecrets(IDataProtectionProvider provider) => _p = provider.CreateProtector("MaxChemical.Assistant.ApiKeys.v1");

    public string Protect(string plain) => _p.Protect(plain);

    public string Unprotect(string protectedText) => _p.Unprotect(protectedText);
}
