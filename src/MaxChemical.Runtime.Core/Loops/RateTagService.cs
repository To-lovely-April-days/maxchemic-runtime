using MaxChemical.Contracts;
using MaxChemical.Runtime.Core.Flows;
using MaxChemical.Runtime.Core.Tags;
using Microsoft.Extensions.Hosting;
using Microsoft.Extensions.Logging;

namespace MaxChemical.Runtime.Core.Loops;

/// <summary>
/// 一个读数的变化速度（每分钟变多少）：记最近一段时间的（时间，值），用最小二乘拟一条直线，斜率就是速度。
/// 比「这一次减上一次」稳：电子秤的重量一格一格跳，两点相减全是噪声。
/// 数据不够（不到 3 个点，或者跨的时间不到窗口的一半）时说不出速度，返回 null。
/// </summary>
public sealed class RateEstimator
{
    private readonly double _windowSeconds;
    private readonly Queue<(DateTimeOffset T, double V)> _points = new();

    public RateEstimator(double windowSeconds) => _windowSeconds = Math.Max(1, windowSeconds);

    public void Add(DateTimeOffset at, double value)
    {
        if (_points.Count > 0 && at <= _points.Last().T) return;      // 时间没往前走：不要
        _points.Enqueue((at, value));
        while (_points.Count > 0 && (at - _points.Peek().T).TotalSeconds > _windowSeconds) _points.Dequeue();
    }

    public void Clear() => _points.Clear();

    /// <summary>每分钟变多少（增加为正）。</summary>
    public double? PerMinute()
    {
        if (_points.Count < 3) return null;
        var t0 = _points.Peek().T;
        var span = (_points.Last().T - t0).TotalSeconds;
        if (span < _windowSeconds / 2) return null;
        double n = _points.Count, sx = 0, sy = 0, sxx = 0, sxy = 0;
        foreach (var (t, v) in _points)
        {
            var x = (t - t0).TotalSeconds;
            sx += x; sy += v; sxx += x * x; sxy += x * v;
        }
        var denominator = n * sxx - sx * sx;
        if (denominator <= 0) return null;
        return (n * sxy - sx * sy) / denominator * 60;
    }
}

/// <summary>
/// 回路要测「一个读数的变化速度」时（比如电子秤只有重量，要的是每分钟少多少克 = 进料流速），这里把它算出来、
/// 当成一个新的读数发出去：Tag 的名字是「原来的 Tag.rate」，单位是「原单位/min」。回路、「帮我调参数」、曲线都把它当普通读数用。
/// 算哪些：现在部署着的项目里，回路上写了 RateWindowSeconds 的那些。项目部署着就一直算（不用等回路开始调：
/// 画布上要显示、「帮我调参数」要用）。每秒看一次原来的读数；原来的读数不能用（设备掉线）时清空重来，这个读数也标成不能用。
/// </summary>
public sealed class RateTagService : BackgroundService
{
    private readonly TagStore _tags;
    private readonly Func<IEnumerable<ControlLoopDefinition>> _loops;
    private readonly ILogger<RateTagService> _logger;
    private readonly TimeProvider _time;
    private readonly Dictionary<string, (RateEstimator Estimator, double Window, DateTimeOffset LastSample)> _state = new(StringComparer.Ordinal);

    public RateTagService(TagStore tags, Func<IEnumerable<ControlLoopDefinition>> loops, ILogger<RateTagService> logger, TimeProvider? time = null)
    {
        _tags = tags; _loops = loops; _logger = logger; _time = time ?? TimeProvider.System;
    }

    public static string RateTagOf(string sourceTag) => sourceTag + ".rate";

    protected override async Task ExecuteAsync(CancellationToken stoppingToken)
    {
        while (!stoppingToken.IsCancellationRequested)
        {
            try { Tick(); }
            catch (Exception ex) { _logger.LogError(ex, "算读数变化速度出错"); }
            try { await Task.Delay(TimeSpan.FromSeconds(1), _time, stoppingToken).ConfigureAwait(false); }
            catch (OperationCanceledException) { break; }
        }
    }

    /// <summary>看一次（后台每秒叫一次；测试自己叫）。</summary>
    public void Tick()
    {
        var wanted = new Dictionary<string, (double Window, bool Invert)>(StringComparer.Ordinal);
        foreach (var l in _loops())
            if (l.RateWindowSeconds is { } w && w > 0 && !string.IsNullOrWhiteSpace(l.MeasureSourceTag))
                wanted[l.MeasureSourceTag!] = (w, l.RateInvert);

        foreach (var gone in _state.Keys.Where(k => !wanted.ContainsKey(k)).ToList()) _state.Remove(gone);

        var now = _time.GetLocalNow();
        foreach (var (source, (window, invert)) in wanted)
        {
            if (!_state.TryGetValue(source, out var s) || s.Window != window)
                s = (new RateEstimator(window), window, DateTimeOffset.MinValue);

            var tag = _tags.Get(source);
            var usable = tag != null && tag.Quality is TagQuality.Good or TagQuality.Simulated && Values.TryToDouble(tag.Value, out _);
            var meta = new TagMeta(DisplayName: (tag?.DisplayName is { Length: > 0 } d ? d : source) + " 变化速度", Unit: (tag?.Unit ?? "") + "/min");
            if (!usable)
            {
                s.Estimator.Clear();
                _state[source] = s;
                _tags.Write(RateTagOf(source), 0.0, now, TagQuality.Bad, meta);
                continue;
            }
            Values.TryToDouble(tag!.Value, out var value);
            // 用读数自己的时间：它没更新过（时间没变）就不重复记
            if (tag.Timestamp > s.LastSample)
            {
                s.Estimator.Add(tag.Timestamp, value);
                s.LastSample = tag.Timestamp;
            }
            _state[source] = s;
            var rate = s.Estimator.PerMinute();
            if (rate is { } r) _tags.Write(RateTagOf(source), Math.Round(invert ? -r : r, 4), now, tag.Quality, meta);
            else _tags.Write(RateTagOf(source), 0.0, now, TagQuality.Bad, meta);     // 数据还不够：先标成不能用，回路不会拿 0 去调
        }
    }
}
