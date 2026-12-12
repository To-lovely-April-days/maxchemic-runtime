namespace MaxChemical.Runtime.Core.Loops;

/// <summary>
/// 防超调 PID（反馈加料用）：从天平驱动（Scales_ModbusTCP 的「设置目标流量」）和流量计驱动（FlowMeter_ModbusTCP 的「设置基准流量」）里原样搬过来的，2026-12-12。
/// 两边是同一套规则，只有四个门槛数不一样，见 Profile。
/// 那边在真设备上调出来的规则一条没改，只是换了个地方：读重量、算流量、写泵、定时现在是回路这一层的事。
///
/// 和普通 PID 不一样的地方：
/// - 增量式：这一次的输出 = 上一次实际写出去的输出 + PID 算出来的变化量（不是直接算输出）。
/// - 越接近目标越保守：比例、积分按「实际 / 目标」打折（到 85 %、95 %、超过目标各一档），每次最多变多少也跟着收紧。
/// - 超过目标 0.8 % 进「超调保护」：比例再打四折、负向积分清掉、不许再加速，要等回到目标以下才退出。
/// - 偏差在 ±0.5 % 以内不动；在 ±1.5 % 以内连着 3 次也不动（算稳了）。
/// - 最后再和上一次的输出做一次加权平均（越接近目标越偏向新值）。
/// - 第一次：直接给一个估的输出（目标 × 0.98，按「1 转 ≈ 1 mL/min」估的，是那台蠕动泵的经验数）。
/// 增益是「每个周期」的，不随周期长短换算：原来固定 20 秒调一次，回路的周期也建议填 20 秒。
/// 原来的默认增益：比例 1.5、积分 0.10、微分 0.08（回路上填的 Kp / Ki / Kd 就是这三个）。
///
/// 没搬过来的（都是和设备打交道的部分，不是算法）：按泵速分三档的等待时间、等读数稳了再算、密度换算
/// （原来把质量流量除以密度再算；密度是 1 时没区别，不是 1 时相当于三个增益一起除以密度）。
/// </summary>
public sealed class FeedPidAlgorithm : IControlAlgorithm
{
    private const int StableCyclesRequired = 3;
    private const double SpeedFilterFactor = 0.85;

    /// <summary>
    /// 两个驱动里的规则一模一样，只有四个门槛数不一样（逐个函数比过）：
    /// 天平（称重，流量是从重量算出来的，噪声大，门槛宽一些）和流量计（直接读流量，门槛紧一些）。
    /// </summary>
    public sealed record Profile(double DeadZonePercent, double TolerancePercent, double UpperProtectionPercent, double MaxSpeedChangePerCycle)
    {
        /// <summary>天平驱动原来的：死区 ±0.5 %、容差 ±1.5 %、超过目标 0.8 % 进超调保护、每次最多变 1.5。原来的增益 1.5 / 0.10 / 0.08。</summary>
        public static readonly Profile Weight = new(0.5, 1.5, 0.8, 1.5);
        /// <summary>流量计驱动原来的：死区 ±0.3 %、容差 ±0.8 %、超过目标 0.5 % 进超调保护、每次最多变 1.8。原来的增益 1.8 / 0.15 / 0.12。</summary>
        public static readonly Profile FlowMeter = new(0.3, 0.8, 0.5, 1.8);
    }

    private readonly double DeadZonePercent, TolerancePercent, UpperProtectionPercent, MaxSpeedChangePerCycle;

    private readonly double _kp, _ki, _kd;
    private double _integralError, _previousError;
    private bool _isOvershootMode;
    private int _stableCount;
    private double _current;          // 上一次实际写出去的输出
    private bool _first = true;

    public FeedPidAlgorithm(double kp, double ki, double kd, Profile? profile = null)
    {
        _kp = kp; _ki = ki; _kd = kd;
        var p = profile ?? Profile.Weight;
        DeadZonePercent = p.DeadZonePercent; TolerancePercent = p.TolerancePercent;
        UpperProtectionPercent = p.UpperProtectionPercent; MaxSpeedChangePerCycle = p.MaxSpeedChangePerCycle;
    }

    /// <summary>现在是不是在超调保护里（测试、排查用）。</summary>
    public bool InOvershootProtection => _isOvershootMode;

    public void Reset(double startOutput)
    {
        _current = startOutput;
        _integralError = 0;
        _previousError = 0;
        _isOvershootMode = false;
        _stableCount = 0;
        _first = true;
    }

    public void Applied(double output) => _current = output;

    public double Step(double target, double measured, double dtSeconds)
    {
        if (_first)
        {
            _first = false;
            // 启动：先给一个估的输出，下个周期开始才按偏差调（原来的 CalculateRequiredPumpSpeed）
            return Math.Max(0, target * 0.98);
        }

        double error = target - measured;
        double errorPercent = target > 0 ? Math.Abs(error / target) * 100.0 : 0;

        // 死区：偏差在 ±0.5 % 以内不动，积分慢慢放掉
        if (errorPercent <= DeadZonePercent)
        {
            _stableCount++;
            _integralError *= 0.92;
            return _current;
        }
        // 容差：偏差在 ±1.5 % 以内连着 3 次，算稳了，不动，积分清掉
        if (errorPercent <= TolerancePercent)
        {
            _stableCount++;
            if (_stableCount >= StableCyclesRequired)
            {
                _integralError = 0;
                return _current;
            }
        }
        else _stableCount = 0;

        HandleOvershootDetection(measured, target);

        double approachFactor = CalculateApproachFactor(measured, target);
        double kp = GetConservativeKp(errorPercent, measured, target) * approachFactor;
        double ki = GetConservativeKi(measured, target) * approachFactor;
        double kd = GetConservativeKd(measured, target);

        double proportional = kp * error;
        _integralError += error;
        ProcessIntegralWithOvershootProtection(measured, target, error);
        double integral = ki * _integralError;
        double derivative = kd * (error - _previousError);
        _previousError = error;

        double rawNew = _current + proportional + integral + derivative;

        double maxChange = GetConservativeMaxChange(errorPercent, measured, target);
        double change = rawNew - _current;
        if (Math.Abs(change) > maxChange) rawNew = _current + Math.Sign(change) * maxChange;

        rawNew = ApplyMultiLayerOvershootProtection(rawNew, _current, measured, target);

        double filter = GetAdaptiveFilterFactor(errorPercent, measured, target);
        double filtered = _current * (1 - filter) + rawNew * filter;
        return Math.Max(0, filtered);
    }

    private static double CalculateApproachFactor(double actual, double target)
    {
        if (actual <= 0 || target <= 0) return 1.0;
        double ratio = actual / target;
        if (ratio >= 1.0) return 0.3;
        if (ratio >= 0.95) return 0.3 + (1.0 - (ratio - 0.95) / 0.05) * 0.4;
        if (ratio >= 0.85) return 0.7 + (1.0 - (ratio - 0.85) / 0.1) * 0.2;
        if (ratio >= 0.70) return 0.9;
        return 1.0;
    }

    private double GetConservativeKp(double errorPercent, double actual, double target)
    {
        double kp = _kp;
        if (_isOvershootMode) return kp * 0.4;
        if (actual > target) kp *= 0.5;
        else if (actual > target * 0.95) kp *= 0.7;
        else if (actual > target * 0.85) kp *= 0.85;
        if (errorPercent > 20) return kp * 1.1;
        if (errorPercent > 10) return kp;
        if (errorPercent > 5) return kp * 0.8;
        return kp * 0.6;
    }

    private double GetConservativeKi(double actual, double target)
    {
        if (_isOvershootMode || actual > target) return _ki * 0.3;
        if (actual > target * 0.9) return _ki * 0.6;
        return _ki;
    }

    private double GetConservativeKd(double actual, double target) => actual > target * 0.85 ? _kd * 1.5 : _kd;

    private void ProcessIntegralWithOvershootProtection(double actual, double target, double error)
    {
        if (actual > target && error < 0) _integralError = Math.Max(_integralError, 0);
        double maxIntegral = _isOvershootMode ? 2.0 : actual > target * 0.95 ? 3.0 : 5.0;
        _integralError = Math.Clamp(_integralError, -maxIntegral, maxIntegral);
    }

    private void HandleOvershootDetection(double actual, double target)
    {
        if (target <= 0) return;
        double overshootPct = (actual - target) / target * 100;
        if (overshootPct > UpperProtectionPercent)
        {
            _isOvershootMode = true;
            if (_integralError < 0) _integralError = 0;
        }
        else if (_isOvershootMode && overshootPct < -0.1)
        {
            _isOvershootMode = false;
        }
    }

    private double GetConservativeMaxChange(double errorPercent, double actual, double target)
    {
        if (_isOvershootMode) return 0.3;
        if (actual >= target) return 0.5;
        if (actual > target * 0.98) return 0.8;
        if (actual > target * 0.95) return 1.0;
        if (actual > target * 0.85) return 1.2;
        if (errorPercent > 30) return MaxSpeedChangePerCycle * 1.2;
        if (errorPercent > 15) return MaxSpeedChangePerCycle;
        return MaxSpeedChangePerCycle * 0.8;
    }

    private static double ApplyMultiLayerOvershootProtection(double proposed, double current, double actual, double target)
    {
        if (actual > target)
        {
            if (proposed > current)
            {
                double reduction = Math.Max(0.2, (actual - target) / target * 2.0);
                return Math.Max(0, current - reduction);
            }
        }
        else if (actual > target * 0.95)
        {
            if (proposed - current > 0.8) return current + 0.8;
        }
        else if (actual > target * 0.85)
        {
            double maxIncrease = 1.2 * (target - actual) / (target * 0.15);
            if (proposed - current > maxIncrease) return current + maxIncrease;
        }
        return proposed;
    }

    private double GetAdaptiveFilterFactor(double errorPercent, double actual, double target)
    {
        if (_isOvershootMode || actual > target) return 0.98;
        if (actual > target * 0.95) return 0.95;
        if (errorPercent > 20) return 0.8;
        if (errorPercent > 10) return 0.9;
        return SpeedFilterFactor;
    }
}
