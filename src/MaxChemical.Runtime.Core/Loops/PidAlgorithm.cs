namespace MaxChemical.Runtime.Core.Loops;

/// <summary>
/// 回路的算法只做一件事：给它目标、这一次的测量、过了多久，它回这一次的输出。
/// 不读设备、不写设备、不开线程、不写文件——那些是 ControlLoopService 的事。这样算法可以脱离设备单独测，
/// 以后把驱动里调好的那几份（防超调 PID、流量 MPC、串级 PID、串级 MPC）搬过来也是实现这个接口。
/// </summary>
public interface IControlAlgorithm
{
    /// <param name="target">目标值</param>
    /// <param name="measured">这一次的测量</param>
    /// <param name="dtSeconds">离上一次算过了多久（第一次是 0）</param>
    /// <returns>想要的输出（还没有限幅，限幅由回路做）</returns>
    double Step(double target, double measured, double dtSeconds);

    /// <summary>回路把输出限了幅 / 限了每次变化以后，告诉算法实际写出去的是多少（积分不再往顶住的方向长）。</summary>
    void Applied(double output);

    /// <summary>从头来（刚开始调、暂停以后接着调）。startOutput 是现在设备上的输出，从它接着走，不跳。</summary>
    void Reset(double startOutput);
}

/// <summary>
/// 最普通的位置式 PID，带抗积分饱和：输出被限住（顶到上下限、或者被「一次最多变多少」拦住）时，
/// 这一次往被限住的那个方向新攒的积分不算数，不让它越积越大；往回走的积分照常算。
/// 第 1 批用来把回路这一层跑通；驱动里那几份调好的算法第 2、3 批再搬。
/// </summary>
public sealed class PidAlgorithm : IControlAlgorithm
{
    private readonly double _kp, _ki, _kd;
    private readonly bool _reverse;
    private double _integral;      // 已经乘过 Ki 的积分项
    private double? _lastError;
    private double _lastWanted, _lastIncrement;

    public PidAlgorithm(double kp, double ki, double kd, bool reverse)
    {
        _kp = kp; _ki = ki; _kd = kd; _reverse = reverse;
    }

    public double Step(double target, double measured, double dtSeconds)
    {
        var error = _reverse ? measured - target : target - measured;
        var d = 0.0;
        _lastIncrement = 0;
        if (dtSeconds > 0)
        {
            _lastIncrement = _ki * error * dtSeconds;
            _integral += _lastIncrement;
            if (_lastError is { } last) d = _kd * (error - last) / dtSeconds;
        }
        _lastError = error;
        return _lastWanted = _kp * error + _integral + d;
    }

    public void Applied(double output)
    {
        if ((output < _lastWanted && _lastIncrement > 0) || (output > _lastWanted && _lastIncrement < 0)) _integral -= _lastIncrement;
        _lastIncrement = 0;
    }

    public void Reset(double startOutput)
    {
        _integral = startOutput;
        _lastError = null;
        _lastWanted = _lastIncrement = 0;
    }
}
