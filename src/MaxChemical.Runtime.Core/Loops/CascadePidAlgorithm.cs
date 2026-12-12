namespace MaxChemical.Runtime.Core.Loops;

/// <summary>
/// 控温 PID（微反应器用的串级外环）：从微反应器驱动目录里的 CascadePidController.cs 原样搬过来的，2026-12-12。
/// 测的是物料温度，输出是给高低温循环器的设定温度；循环器自己的 PID 是内环，这里不管。
/// 那边在真设备上一版一版调出来的规则（注释里的 v3 / v4 / v5 / v5.3）一条没改，只是把「读温度、写循环器、定时、日志」拿掉了——那些现在是回路这一层的事。
///
/// 规则：
/// - 输出 = 虚拟目标 + 前馈 + P + I + D，再夹在「目标 ± MaxBias」里。
/// - 虚拟目标（Setpoint Ramp）：离目标远（远段）直接瞄准目标；中段、近段只比现在的物料温度高一点点（一点一点往上带，防冲过头）；
///   进到容差里（稳态）瞄准「目标 + 允许过冲的一半」；物料已经超过目标时永远瞄准目标本身。进过一次稳态以后就一直瞄准目标（粘性）。
/// - 这些分段的宽度、领先量按「目标 − 起始温度」自动缩放（升得越多，压得越早、越狠）。
/// - 前馈：升温时多给 FeedforwardBias，降温时少给；方向在开始时锁定，离目标 5 ℃ 以内按比例减小，物料跑到另一边就撤掉。
/// - 积分：按虚拟目标的偏差积；输出被夹住时不积；接近目标又升得快时主动卸掉一部分（预反积分）；物料过头时主动往回拉；
///   但都不卸到「目标 − 起始温度」的 4 % 以下（稳态要靠它补散热）；进过稳态后偏差在死区里就冻结。
/// - 微分：看物料温度的变化速度（不是偏差的），离目标 3 ℃ 以内逐步放大。
/// - 物料温度先做 3 个点的滑动平均。
/// - 换目标 = 新任务：积分、前馈方向、稳态标记都清掉，按现在的温度重新算那些自动缩放的参数。
///
/// 回路上的三个数在这个算法里的意思（和原来指令的参数一样）：Kp = 比例增益，Ki = 积分时间（秒），Kd = 微分时间（秒）。
/// 原来指令的默认值是 0.5 / 300 / 30，5 秒调一次。其它参数用的是 CascadePidConfig 里的默认值（见下面的常量）。
///
/// 没搬过来的（不是算法）：三路温度选主控和主控故障切换、监测路偏差报警、分级安全报警（SafetyMonitor）、启停循环器、控制日志。
/// </summary>
public sealed class CascadePidAlgorithm : IControlAlgorithm
{
    // CascadePidConfig 的默认值
    private const double Tolerance = 0.2;
    private const double FeedforwardBias = 5.0;
    private const double MaxBias = 30.0;
    private const double AcceptableOvershoot = 0.2;
    private const double RampFarBand = 6.0, RampNearBand = 2.5, RampMidLead = 0.8, RampNearLead = 0.2;
    private const double PreBleedThreshold = 3.0, PreBleedApproachRate = 0.05, PreBleedMaxRate = 0.03;
    private const double DerivativeBoostThreshold = 3.0, DerivativeBoostFactor = 2.5;
    private const double DeadBand = 0.1;
    private const double StableConfirmSeconds = 30;
    private const int SmoothingWindow = 3;

    private readonly double _kp, _kiSeconds, _kdSeconds;

    private double _target = double.NaN;
    private double _integralAccum;
    private double _previousMasterTemp = double.NaN;
    private bool _wasOutputClamped;
    private int _feedforwardSign;
    private readonly Queue<double> _history = new();
    private double _stableSeconds = -1;       // < 0：现在不在容差里
    private bool _hasEnteredStable, _hasEverStable;
    private double _lastReturned = double.NaN;

    // 按「目标 − 起始温度」自动缩放出来的参数
    private double _rampFarBand, _rampNearBand, _rampMidLead, _rampNearLead, _preBleedMaxRate, _derivativeBoostFactor, _integralFloor;

    public CascadePidAlgorithm(double kp, double kiSeconds, double kdSeconds)
    {
        _kp = kp; _kiSeconds = kiSeconds; _kdSeconds = kdSeconds;
    }

    /// <summary>进过稳态没有（测试、排查用）。</summary>
    public bool EverStable => _hasEverStable;

    public void Reset(double startOutput)
    {
        _target = double.NaN;             // 下一次 Step 当成新任务
        _history.Clear();
        _lastReturned = double.NaN;
    }

    public void Applied(double output)
    {
        // 回路又把输出限了一道（输出范围、每次最多变多少）：和被夹住一样，下一次不积分
        if (!double.IsNaN(_lastReturned) && Math.Abs(output - _lastReturned) > 0.001) _wasOutputClamped = true;
    }

    private void StartTask(double target, double currentTemp)
    {
        _target = target;
        _integralAccum = 0;
        _previousMasterTemp = double.NaN;
        _feedforwardSign = 0;
        _hasEnteredStable = false;
        _hasEverStable = false;
        _stableSeconds = -1;
        _wasOutputClamped = false;

        double targetDelta = Math.Abs(target - currentTemp);
        double k = Math.Clamp(targetDelta / 50.0, 0.3, 1.5);
        _rampFarBand = RampFarBand * (0.5 + 0.8 * k);
        _rampNearBand = RampNearBand * (0.6 + 0.7 * k);
        if (_rampNearBand >= _rampFarBand) _rampNearBand = _rampFarBand * 0.4;
        _rampMidLead = Math.Max(RampMidLead / Math.Max(k, 0.5), 0.3);
        _rampNearLead = Math.Max(RampNearLead / Math.Max(k, 0.5), 0.15);
        _preBleedMaxRate = PreBleedMaxRate * (0.5 + 0.7 * k);
        _derivativeBoostFactor = 1.0 + (DerivativeBoostFactor - 1.0) * (0.6 + 0.5 * k);
        _integralFloor = targetDelta * 0.04;
    }

    public double Step(double target, double measured, double dtSeconds)
    {
        _history.Enqueue(measured);
        while (_history.Count > SmoothingWindow) _history.Dequeue();
        double temp = _history.Average();

        if (double.IsNaN(_target) || Math.Abs(target - _target) > 1e-9) StartTask(target, temp);
        double dt = dtSeconds > 0 && dtSeconds <= 60 ? dtSeconds : 5;

        double errorToFinal = target - temp;
        if (_feedforwardSign == 0) _feedforwardSign = errorToFinal > 0.5 ? +1 : errorToFinal < -0.5 ? -1 : 0;

        double workingTarget = ComputeWorkingTarget(temp, errorToFinal);
        double output = ComputePidOutput(workingTarget - temp, errorToFinal, temp, workingTarget, dt);
        UpdateStabilityState(Math.Abs(errorToFinal), dt);
        return _lastReturned = output;
    }

    private double ComputeWorkingTarget(double currentTemp, double errorToFinal)
    {
        double finalTarget = _target;
        double absErr = Math.Abs(errorToFinal);
        double workingTarget;
        if (absErr <= Tolerance)
            workingTarget = currentTemp <= finalTarget ? finalTarget + AcceptableOvershoot / 2.0 : finalTarget;
        else if (absErr > _rampFarBand)
            workingTarget = finalTarget;
        else if (absErr > _rampNearBand)
            workingTarget = _hasEverStable ? finalTarget : errorToFinal > 0 ? currentTemp + _rampMidLead : finalTarget;
        else
            workingTarget = _hasEverStable ? finalTarget : errorToFinal > 0 ? currentTemp + _rampNearLead : finalTarget;

        if (errorToFinal > 0) workingTarget = Math.Min(workingTarget, finalTarget + AcceptableOvershoot);
        else if (currentTemp > finalTarget) workingTarget = Math.Min(workingTarget, finalTarget);
        return workingTarget;
    }

    private double GetEffectiveFeedforward(double errorToFinal)
    {
        if (_feedforwardSign == 0) return 0;
        double scale = Math.Min(1.0, Math.Abs(errorToFinal) / 5.0);
        int actualSign = errorToFinal > 0 ? +1 : errorToFinal < 0 ? -1 : 0;
        if (actualSign != _feedforwardSign && actualSign != 0) return 0;
        return _feedforwardSign * FeedforwardBias * scale;
    }

    private double ComputePidOutput(double workingError, double errorToFinal, double currentMasterTemp, double workingTarget, double dt)
    {
        double kp = _kp;
        double ki = _kiSeconds > 0 ? kp / _kiSeconds : 0;
        double kd = _kdSeconds > 0 ? kp * _kdSeconds : 0;
        double absErrFinal = Math.Abs(errorToFinal);

        double pTerm = kp * workingError;

        double dTerm = 0, tempChangePerSec = 0;
        if (kd > 0 && !double.IsNaN(_previousMasterTemp))
        {
            tempChangePerSec = (currentMasterTemp - _previousMasterTemp) / dt;
            double baseDTerm = -kd * tempChangePerSec;
            if (absErrFinal < DerivativeBoostThreshold)
            {
                double t = 1.0 - absErrFinal / DerivativeBoostThreshold;
                dTerm = baseDTerm * (1.0 + (_derivativeBoostFactor - 1.0) * t);
            }
            else dTerm = baseDTerm;
        }

        if (ki > 0)
        {
            bool inDeadBand = _hasEverStable && absErrFinal < DeadBand;
            if (!inDeadBand)
            {
                if (errorToFinal < 0 && _integralAccum > _integralFloor)
                {
                    double forceDecayPerSec = Math.Min(0.05, -errorToFinal * 0.05);
                    _integralAccum = Math.Max(_integralAccum * (1.0 - forceDecayPerSec * dt), _integralFloor);
                }
                else if (errorToFinal > 0 && _integralAccum < -_integralFloor)
                {
                    double forceDecayPerSec = Math.Min(0.05, errorToFinal * 0.05);
                    _integralAccum = Math.Min(_integralAccum * (1.0 - forceDecayPerSec * dt), -_integralFloor);
                }

                if (!_hasEverStable && absErrFinal < PreBleedThreshold && kd > 0 && !double.IsNaN(_previousMasterTemp))
                {
                    bool approachingFast = (errorToFinal > 0 && tempChangePerSec > PreBleedApproachRate)
                                           || (errorToFinal < 0 && tempChangePerSec < -PreBleedApproachRate);
                    if (approachingFast && Math.Abs(_integralAccum) > 0.1)
                    {
                        double proximityFactor = (PreBleedThreshold - absErrFinal) / PreBleedThreshold;
                        double bleedThisStep = Math.Min(_preBleedMaxRate * proximityFactor * dt, 0.5);
                        double old = _integralAccum;
                        double afterBleed = _integralAccum * (1.0 - bleedThisStep);
                        _integralAccum = old > 0 ? Math.Max(afterBleed, _integralFloor) : Math.Min(afterBleed, -_integralFloor);
                    }
                }

                if (!_wasOutputClamped)
                {
                    double integralScale = Math.Min(1.0, Math.Abs(workingError) / 1.0);
                    _integralAccum += ki * workingError * dt * integralScale;
                }
            }
        }

        double totalCommand = workingTarget + GetEffectiveFeedforward(errorToFinal) + pTerm + _integralAccum + dTerm;
        double clamped = Math.Clamp(totalCommand, _target - MaxBias, _target + MaxBias);
        bool wasClampedNow = Math.Abs(clamped - totalCommand) > 0.001;
        if (wasClampedNow && ki > 0) _integralAccum -= totalCommand - clamped;
        _wasOutputClamped = wasClampedNow;
        _previousMasterTemp = currentMasterTemp;
        return clamped;
    }

    private void UpdateStabilityState(double absError, double dt)
    {
        if (absError <= Tolerance)
        {
            _stableSeconds = _stableSeconds < 0 ? 0 : _stableSeconds + dt;
            if (_stableSeconds >= StableConfirmSeconds && !_hasEnteredStable)
            {
                _hasEnteredStable = true;
                _hasEverStable = true;
            }
        }
        else
        {
            if (_hasEnteredStable && absError > Tolerance * 3) _hasEnteredStable = false;
            _stableSeconds = -1;
        }
    }
}
