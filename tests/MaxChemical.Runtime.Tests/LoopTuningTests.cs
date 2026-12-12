using MaxChemical.Contracts;
using MaxChemical.Runtime.Core.Loops;
using Xunit;

namespace MaxChemical.Runtime.Tests;

/// <summary>回路「帮我调参数」的计算：辨识、建议参数、仿真。数据是按一阶加滞后的公式造的（知道正确答案）。</summary>
public class LoopTuningTests
{
    /// <summary>一阶加滞后的阶跃响应：前 lead 个点输出是 u0，之后是 u1。</summary>
    private static (double[] U, double[] Y) StepData(double gain, double timeConstant, double delay, double dt, int n, int lead, double u0, double u1, double y0, double noise = 0)
    {
        var u = new double[n]; var y = new double[n];
        var random = new Random(7);
        for (var i = 0; i < n; i++)
        {
            u[i] = i < lead ? u0 : u1;
            var t = (i - lead) * dt - delay;
            y[i] = y0 + (t > 0 ? gain * (u1 - u0) * (1 - Math.Exp(-t / timeConstant)) : 0) + (noise > 0 ? (random.NextDouble() - 0.5) * 2 * noise : 0);
        }
        return (u, y);
    }

    [Fact]
    public void 阶跃数据能辨识出增益_时间常数_滞后()
    {
        var (u, y) = StepData(gain: 0.21, timeConstant: 42, delay: 6, dt: 1, n: 300, lead: 30, u0: 10, u1: 14, y0: 2.9, noise: 0.01);
        var r = LoopTuning.Identify(1, u, y);

        Assert.Null(r.Why);
        Assert.NotNull(r.Model);
        Assert.InRange(r.Model!.Gain, 0.19, 0.23);
        Assert.InRange(r.Model.TimeConstantSeconds, 34, 50);
        Assert.InRange(r.Model.DelaySeconds, 3, 9);
        Assert.True(r.Model.FitPercent > 90, $"拟合度 {r.Model.FitPercent}");
        Assert.Equal(u.Length, r.Modelled!.Count);
    }

    [Fact]
    public void 输出没变过_测量没变过_说清楚为什么辨识不了()
    {
        var flat = Enumerable.Repeat(10.0, 100).ToArray();
        var (u, y) = StepData(0.2, 30, 0, 1, 100, 20, 10, 14, 3);
        Assert.Contains("输出没有变过", LoopTuning.Identify(1, flat, y).Why);
        Assert.Contains("测量一点没变", LoopTuning.Identify(1, u, flat).Why);
        Assert.Contains("数据太少", LoopTuning.Identify(1, u.Take(10).ToArray(), y.Take(10).ToArray()).Why);
    }

    [Fact]
    public void 全是噪声的数据不给建议()
    {
        var random = new Random(3);
        var u = Enumerable.Range(0, 200).Select(i => i < 40 ? 10.0 : 14.0).ToArray();
        var y = u.Select(_ => 3 + random.NextDouble()).ToArray();
        var r = LoopTuning.Identify(1, u, y);
        Assert.NotNull(r.Why);
    }

    private static readonly LoopProcessModelDto Model = new(0.21, 42, 6, 95, 10, 2.9);

    [Fact]
    public void 建议的参数_越稳比例越小_负增益要反方向()
    {
        var fast = LoopTuning.Suggest(Model, "fast", 1);
        var normal = LoopTuning.Suggest(Model, "normal", 1);
        var steady = LoopTuning.Suggest(Model, "steady", 1);
        Assert.True(fast.Kp > normal.Kp && normal.Kp > steady.Kp, $"{fast.Kp} {normal.Kp} {steady.Kp}");
        Assert.All(new[] { fast, normal, steady }, p => { Assert.True(p.Kp > 0 && p.Ki > 0); Assert.Equal(0, p.Kd); Assert.False(p.Reverse); });
        Assert.True(LoopTuning.Suggest(Model with { Gain = -0.21 }, "normal", 1).Reverse);
    }

    [Fact]
    public void 用建议的参数仿真_能到目标_基本不冲过头_输出不出范围()
    {
        var pid = LoopTuning.Suggest(Model, "normal", 1);
        var sim = LoopTuning.Simulate(Model, pid, from: 3, to: 3.6, periodSeconds: 1, outMin: 0, outMax: 50, maxStep: null);

        Assert.NotNull(sim.SettleSeconds);
        Assert.InRange(sim.Measured[^1], 3.57, 3.63);
        Assert.True(sim.Overshoot < 0.1, $"冲过头 {sim.Overshoot}");
    }

    [Fact]
    public void 目标够不着的时候_仿真老实说没稳住()
    {
        // 输出上限 12：最多把测量顶到 2.9 + 0.21 ×（12 − 10）= 3.32，够不着 5
        var sim = LoopTuning.Simulate(Model, new LoopPidDto(3, 0.1, 0, false), from: 3, to: 5, periodSeconds: 1, outMin: 0, outMax: 12, maxStep: null);
        Assert.Null(sim.SettleSeconds);
        Assert.True(sim.Measured.Max() < 3.4);
    }

    [Fact]
    public void 一直来回摆的_不算稳住了()
    {
        // 设备几乎立刻响应、比例又大、一次最多变 2：输出来回打，测量在目标两边摆个不停
        var instant = new LoopProcessModelDto(1, 0, 0, 100, 10, 10);
        var sim = LoopTuning.Simulate(instant, new LoopPidDto(2, 0.5, 0, false), from: 10, to: 14, periodSeconds: 1, outMin: 0, outMax: 50, maxStep: 2);
        Assert.Null(sim.SettleSeconds);
    }

    [Fact]
    public void 一起算_现在的参数和建议的参数各一条曲线()
    {
        var r = LoopTuning.SuggestAndSimulate(new LoopSuggestRequest(Model, "normal", new LoopPidDto(2, 0.5, 0, false), 3, 3.6, 1, 0, 50, 2));
        Assert.Equal(r.WithCurrent.Measured.Count, r.WithSuggested.Measured.Count);
        Assert.True(r.WithSuggested.Overshoot <= r.WithCurrent.Overshoot);
    }
}
