using MaxChemical.Runtime.Core.Loops;
using Xunit;

namespace MaxChemical.Runtime.Tests;

/// <summary>
/// 防超调 PID（从天平驱动原样搬过来的）。这里查的是它那几条规则还在：启动先给估的输出、越接近越保守、
/// 超过目标不许再加速、死区里不动。再对着一个造的泵（流量跟着转速走、慢半拍）跑一遍，看能到目标、基本不冲过头。
/// </summary>
public class FeedPidTests
{
    private static FeedPidAlgorithm New() { var a = new FeedPidAlgorithm(1.5, 0.10, 0.08); a.Reset(0); return a; }

    [Fact]
    public void 第一次先给一个估的输出_目标乘0点98()
    {
        var a = New();
        Assert.Equal(19.6, a.Step(20, 0, 0), 6);
    }

    [Fact]
    public void 离目标远时一次最多变1点8_接近了收紧()
    {
        var a = New();
        a.Applied(a.Step(20, 0, 0));
        var far = a.Step(20, 5, 20);                     // 偏差 75 %：最多 +1.5 × 1.2，再过 0.8 的滤波
        Assert.InRange(far - 19.6, 1.0, 1.8);

        var b = New();
        b.Applied(b.Step(20, 0, 0));
        var near = b.Step(20, 19.3, 20);                 // 到了 96.5 %：一次最多 +0.8
        Assert.InRange(near - 19.6, 0, 0.8);
        Assert.True(near - 19.6 < far - 19.6);
    }

    [Fact]
    public void 超过目标就进超调保护_只许往下调_回到目标以下才退出()
    {
        var a = New();
        a.Applied(a.Step(20, 0, 0));
        var u = a.Step(20, 20.5, 20);                    // 超了 2.5 %
        Assert.True(a.InOvershootProtection);
        Assert.True(u < 19.6);
        a.Applied(u);
        Assert.True(a.Step(20, 20.4, 20) <= u);          // 还超着：不会往上
        a.Step(20, 19.9, 20);                            // 回到目标以下
        Assert.False(a.InOvershootProtection);
    }

    [Fact]
    public void 流量计那一组门槛更紧_同样的偏差天平不动流量计要调()
    {
        var weight = New();
        weight.Applied(weight.Step(20, 0, 0));
        var flow = new FeedPidAlgorithm(1.8, 0.15, 0.12, FeedPidAlgorithm.Profile.FlowMeter);
        flow.Reset(0);
        flow.Applied(flow.Step(20, 0, 0));
        // 偏差 0.4 %：天平的死区是 ±0.5 %（不动），流量计的死区是 ±0.3 %（要调）
        Assert.Equal(19.6, weight.Step(20, 19.92, 20), 6);
        Assert.NotEqual(19.6, flow.Step(20, 19.92, 20), 6);
        // 超过目标 0.6 %：流量计进超调保护（门槛 0.5 %），天平还没有（门槛 0.8 %）
        weight.Step(20, 20.12, 20); flow.Step(20, 20.12, 20);
        Assert.False(weight.InOvershootProtection);
        Assert.True(flow.InOvershootProtection);
    }

    [Fact]
    public void 偏差在半个百分点以内_不动()
    {
        var a = New();
        a.Applied(a.Step(20, 0, 0));
        Assert.Equal(19.6, a.Step(20, 19.95, 20), 6);
    }

    [Fact]
    public void 对着一个慢半拍的泵跑_能到目标_冲过头不到百分之二()
    {
        var a = New();
        double flow = 0, u = 0, peak = 0;
        for (var i = 0; i < 60; i++)
        {
            u = Math.Clamp(a.Step(20, flow, 20), 0, 100);
            a.Applied(u);
            flow += (0.9 * u - flow) * 0.7;              // 这台泵每转出 0.9 g/min（比估的 1 少一成），一个周期追上七成
            peak = Math.Max(peak, flow);
        }
        Assert.InRange(flow, 19.7, 20.3);
        Assert.True(peak < 20.4, $"最高到过 {peak:0.00}");
    }
}
