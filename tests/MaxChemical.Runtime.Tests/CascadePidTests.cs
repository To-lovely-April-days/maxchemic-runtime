using MaxChemical.Runtime.Core.Loops;
using Xunit;

namespace MaxChemical.Runtime.Tests;

/// <summary>
/// 控温 PID（从微反应器驱动目录的 CascadePidController 原样搬过来的）。查几条规则还在，再对着一个造的
/// 「循环器 → 夹套 → 物料」跑一遍升温，看能到目标、冲过头不多。
/// </summary>
public class CascadePidTests
{
    private static CascadePidAlgorithm New() { var a = new CascadePidAlgorithm(0.5, 300, 30); a.Reset(25); return a; }

    [Fact]
    public void 离目标远_直接瞄准目标_加前馈_输出不超过目标加30()
    {
        var a = New();
        var u = a.Step(80, 25, 0);
        // 虚拟目标 80 + 前馈 5 + P 0.5 × 55 = 112.5 → 夹到 80 + 30
        Assert.Equal(110, u, 6);
    }

    [Fact]
    public void 快到目标时不再全力加热()
    {
        var a = New();
        Assert.Equal(110, a.Step(80, 25, 0), 6);         // 开始：温差 55，全力
        double u = 0;
        foreach (var t in new[] { 76.0, 76.2, 76.4 }) u = a.Step(80, t, 5);   // 离目标不到 4 ℃：只比物料高一点点地带，再加上升得快时的微分刹车
        Assert.True(u < 100, $"输出 {u:0.00}");
    }

    [Fact]
    public void 物料超过目标_输出降到目标以下方向()
    {
        var a = New();
        a.Step(80, 25, 0);
        double u = 0;
        foreach (var t in new[] { 81.0, 81.2, 81.3 }) u = a.Step(80, t, 5);
        Assert.True(u < 80.5, $"输出 {u:0.00}");         // 虚拟目标 = 目标，没有前馈，P、D 都往下拉
    }

    [Fact]
    public void 换目标是新任务_稳态标记清掉()
    {
        var a = New();
        for (var i = 0; i < 12; i++) a.Step(80, 80.05, 5);      // 在容差里待满 30 秒
        Assert.True(a.EverStable);
        a.Step(60, 80.05, 5);
        Assert.False(a.EverStable);
    }

    [Fact]
    public void 对着一个造的反应器升温_能到目标_冲过头不到两度()
    {
        var a = New();
        double jacket = 25, material = 25, peak = 25, u = 25;
        for (var i = 0; i < 1200; i++)                   // 5 秒一次，100 分钟
        {
            u = Math.Clamp(a.Step(60, material, i == 0 ? 0 : 5), 5, 90);
            a.Applied(u);
            jacket += (u - jacket) * (5.0 / 60);         // 循环器把夹套带到设定：时间常数 1 分钟
            material += (jacket - 1.5 - material) * (5.0 / 240);   // 夹套带物料：时间常数 4 分钟，散热让物料比夹套低 1.5 ℃
            peak = Math.Max(peak, material);
        }
        Assert.InRange(material, 59.6, 60.4);
        // 这个反应器是随手造的（夹套 1 分钟、物料 4 分钟），在它上面实际冲到 61.4 ℃ 左右；参数是给真设备调的，不为它重调
        Assert.True(peak < 62, $"最高到过 {peak:0.00}");
    }
}
