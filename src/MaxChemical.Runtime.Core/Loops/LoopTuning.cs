using MaxChemical.Contracts;
using TimeSeriesAnalysis.Dynamic;

namespace MaxChemical.Runtime.Core.Loops;

/// <summary>
/// 回路「帮我调参数」的计算（都是纯计算，不碰设备）：
/// 1. Identify：从一段「输出、测量」数据辨识出设备怎么响应（增益、时间常数、滞后）。用的是 Equinor 的 TimeSeriesAnalysis
///    （Apache-2.0；它依赖 Accord.NET，LGPL）。只有这一个函数碰这个库：回路每个周期的计算不经过它，以后要换掉只改这里。
/// 2. Suggest：按模型算一组 PID（SIMC 整定规则，Skogestad 2003）。我们的 PID 是 Kp·e + Ki·∫e + Kd·de/dt，所以 Ki = Kp / 积分时间。
/// 3. Simulate：拿真的 PidAlgorithm 和回路上一样的限幅，对着模型跑一遍「目标从 A 改到 B」，给人看会是什么曲线。
/// 这些都是按模型算的，真设备上会有出入：只给建议，填不填由人定。
/// </summary>
public static class LoopTuning
{
    /// <summary>模型和实际对得上不到这么多就不给建议（先定 70 %，是估计，没有依据，拿真数据再校）。</summary>
    public const double MinFitPercent = 70;

    public static LoopIdentifyResultDto Identify(double stepSeconds, IReadOnlyList<double> output, IReadOnlyList<double> measured)
    {
        LoopIdentifyResultDto No(string why) => new(stepSeconds, output, measured, null, null, why);
        var n = Math.Min(output.Count, measured.Count);
        if (n < 20) return No("数据太少（不到 20 个点），看不出规律。试久一点。");
        if (!(stepSeconds > 0)) return No("数据的时间间隔不对。");
        var uSpan = output.Max() - output.Min();
        if (!(uSpan > 0)) return No("这段时间输出没有变过，看不出设备怎么响应。");
        if (!(measured.Max() - measured.Min() > 0)) return No("这段时间测量一点没变，看不出设备怎么响应。把改动加大一点，或者试久一点。");

        UnitModel model;
        var data = new UnitDataSet();
        try
        {
            var u = new double[n, 1];
            for (var i = 0; i < n; i++) u[i, 0] = output[i];
            data.U = u;
            data.Y_meas = measured.Take(n).ToArray();
            data.CreateTimeStamps(stepSeconds);
            model = UnitIdentifier.Identify(ref data);
        }
        catch (Exception ex)
        {
            return No($"没算出来：{ex.Message}");
        }

        var p = model.modelParameters;
        if (p?.Fitting == null || !p.Fitting.WasAbleToIdentify || p.LinearGains == null || p.LinearGains.Length == 0)
            return No("这段数据看不出规律。换一段，或者把改动加大一点。");
        var gain = p.LinearGains[0];
        var fit = p.Fitting.FitScorePrc;
        var sim = data.Y_sim?.ToArray();
        if (double.IsNaN(gain) || double.IsInfinity(gain) || gain == 0 || double.IsNaN(fit))
            return No("这段数据看不出规律。换一段，或者把改动加大一点。");

        var result = new LoopProcessModelDto(gain, Math.Max(0, p.TimeConstant_s), Math.Max(0, p.TimeDelay_s), Math.Round(fit, 1), output[0], measured[0]);
        if (fit < MinFitPercent)
            return new(stepSeconds, output, measured, sim, result,
                $"模型和实际只对得上 {fit:0} %（不到 {MinFitPercent:0} %），不给建议。换一段数据，或者把改动加大一点、试久一点。");
        return new(stepSeconds, output, measured, sim, result, null);
    }

    /// <summary>
    /// SIMC：Kc = T /（|K|·(τc + θ)），积分时间 Ti = min(T, 4(τc + θ))。θ 里算上半个回路周期（采样带来的滞后）。
    /// τc（想要多快）：快 = max(θ, T/8)，适中 = max(2θ, T/3)，稳 = max(4θ, T)。微分不用（一阶加滞后的模型 SIMC 不建议加）。
    /// 增益是负的（输出加大、测量反而降）就把方向反过来。
    /// </summary>
    public static LoopPidDto Suggest(LoopProcessModelDto m, string speed, double periodSeconds)
    {
        var k = Math.Abs(m.Gain);
        var theta = Math.Max(0, m.DelaySeconds) + Math.Max(0, periodSeconds) / 2;
        // 时间常数比采样还短：当成「几乎立刻响应」，用一个采样周期当时间常数，免得算出特别猛的参数
        var t = Math.Max(m.TimeConstantSeconds, Math.Max(periodSeconds, 1e-3));
        var tc = speed switch
        {
            "fast" => Math.Max(theta, t / 8),
            "steady" => Math.Max(4 * theta, t),
            _ => Math.Max(2 * theta, t / 3),
        };
        var kc = t / (k * (tc + theta));
        var ti = Math.Min(t, 4 * (tc + theta));
        return new LoopPidDto(Round3(kc), Round3(kc / ti), 0, m.Gain < 0);
    }

    public static LoopSimulationDto Simulate(LoopProcessModelDto m, LoopPidDto pid, double from, double to, double periodSeconds, double outMin, double outMax, double? maxStep)
        => Simulate(m, new PidAlgorithm(pid.Kp, pid.Ki, pid.Kd, pid.Reverse), from, to, periodSeconds, outMin, outMax, maxStep, 1500);

    /// <summary>
    /// 拿 MPC 仿真：真的去问 MPC 小程序（和回路上用的是同一个算法），所以点数少一些（最多 400 个点，一个点 5–10 毫秒）。
    /// 小程序用不了、中途算不出来会抛 AlgorithmFailedException / InvalidOperationException，调用的人说给用户。
    /// </summary>
    public static LoopSimulationDto SimulateMpc(IMpcWorker worker, LoopMpcSimRequest r)
    {
        var def = new ControlLoopDefinition("sim", "仿真", "", "", "", "", "mpc", 0, 0, 0, false, r.PeriodSeconds > 0 ? r.PeriodSeconds : 1,
            r.OutputMin, r.OutputMax, r.MaxStep, 0, "hold")
        {
            Model = r.Model, MpcWeight = r.Weight is "tight" or "steady" ? r.Weight : "normal", MpcHorizonSeconds = r.HorizonSeconds,
            MeasuredMin = r.MeasuredMin, MeasuredMax = r.MeasuredMax,
        };
        using var algorithm = new MpcAlgorithm(worker, def, "sim:" + Guid.NewGuid().ToString("N"));
        return Simulate(r.Model, algorithm, r.From, r.To, def.PeriodSeconds, r.OutputMin, r.OutputMax, r.MaxStep, 400);
    }

    public static LoopSimulationDto Simulate(LoopProcessModelDto m, IControlAlgorithm algorithm, double from, double to, double periodSeconds, double outMin, double outMax, double? maxStep, int maxPoints)
    {
        var dt = periodSeconds > 0 ? periodSeconds : 1;
        var lo = Math.Min(outMin, outMax); var hi = Math.Max(outMin, outMax);
        var t = Math.Max(m.TimeConstantSeconds, 1e-6);
        // 画多久：够看出稳没稳住（时间常数加滞后的 10 倍，至少 60 个点，最多 1500 个点）
        var steps = (int)Math.Clamp(Math.Ceiling(10 * (m.TimeConstantSeconds + m.DelaySeconds) / dt), 60, Math.Max(60, maxPoints));
        var lead = Math.Max(1, steps / 15);                                   // 开头留一小段目标还没改的
        var delaySteps = (int)Math.Round(Math.Max(0, m.DelaySeconds) / dt);

        // 工作点：目标是 from 时稳住的输出
        var u = Math.Clamp(m.BaseOutput + (from - m.BaseMeasured) / m.Gain, lo, hi);
        var y = m.BaseMeasured + m.Gain * (u - m.BaseOutput);
        algorithm.Reset(u);
        var pipe = new Queue<double>(Enumerable.Repeat(u, delaySteps));
        var ys = new double[steps];
        var a = Math.Exp(-dt / t);
        for (var i = 0; i < steps; i++)
        {
            var target = i < lead ? from : to;
            var wanted = algorithm.Step(target, y, i == 0 ? 0 : dt);
            var next = Math.Clamp(wanted, lo, hi);
            if (maxStep is { } step && step > 0) next = Math.Clamp(next, u - step, u + step);
            algorithm.Applied(next);
            u = next;
            pipe.Enqueue(u);
            var delayed = pipe.Dequeue();
            var steady = m.BaseMeasured + m.Gain * (delayed - m.BaseOutput);
            y = steady + (y - steady) * a;
            ys[i] = y;
        }

        var change = to - from;
        double? settle = null;
        var overshoot = 0.0;
        if (change != 0)
        {
            var band = Math.Abs(change) * 0.05;
            var lastOut = -1;
            for (var i = lead; i < steps; i++)
            {
                if (Math.Abs(ys[i] - to) > band) lastOut = i;
                overshoot = Math.Max(overshoot, (ys[i] - to) * Math.Sign(change));
            }
            // 最后一成的时间都待在目标附近才算稳住了（一直来回摆的不算）
            if (lastOut < steps - Math.Max(3, steps / 10)) settle = Math.Max(0, (lastOut + 1 - lead) * dt);
        }
        return new LoopSimulationDto(dt, ys, settle, Round3(overshoot));
    }

    public static LoopSuggestResultDto SuggestAndSimulate(LoopSuggestRequest r)
    {
        var suggested = Suggest(r.Model, r.Speed, r.PeriodSeconds);
        return new LoopSuggestResultDto(suggested,
            Simulate(r.Model, r.Current, r.From, r.To, r.PeriodSeconds, r.OutputMin, r.OutputMax, r.MaxStep),
            Simulate(r.Model, suggested, r.From, r.To, r.PeriodSeconds, r.OutputMin, r.OutputMax, r.MaxStep));
    }

    /// <summary>三位有效数字（参数给人看、给人填，不用十几位小数）。</summary>
    private static double Round3(double v)
    {
        if (v == 0 || double.IsNaN(v) || double.IsInfinity(v)) return v;
        var digits = 2 - (int)Math.Floor(Math.Log10(Math.Abs(v)));
        return Math.Round(v, Math.Clamp(digits, 0, 12));
    }
}
