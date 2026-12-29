using MaxChemical.Contracts;
using Microsoft.Extensions.Logging;

namespace MaxChemical.Runtime.Core.Channels;

/// <summary>
/// 一条链路的健康状态、连续失败次数和断线退避。字节通道（DeviceChannel）和 Modbus TCP 通道共用。
/// - 请求成功：Connected，失败计数和退避清零；
/// - 设备没应答：计入连续失败，到 DegradedAfterFailures 次标为 Degraded（链路本身不算断）；
/// - 链路断了：Disconnected，按 1s、2s、4s……最长 MaxBackoffSeconds 退避，退避期间 EnsureCanConnect 直接抛 ChannelUnavailableException。
///   退避时间只在请求成功时清零：链路能打开但一用就断时，等待会继续加长。
/// </summary>
internal sealed class ChannelHealthTracker
{
    private readonly object _lock = new();
    private readonly string _key;
    private readonly string _kind;
    private readonly ChannelOptions _options;
    private readonly ILogger _logger;
    private readonly Action<ChannelDto> _onChanged;

    private ChannelHealth _health = ChannelHealth.Idle;
    private int _consecutiveFailures;
    private string? _lastError;
    private TimeSpan _backoff = TimeSpan.Zero;
    private DateTimeOffset? _nextReconnectAt;
    private long _requests;
    private long _failures;

    public ChannelHealthTracker(string key, string kind, ChannelOptions options, ILogger logger, Action<ChannelDto> onChanged)
    {
        _key = key;
        _kind = kind;
        _options = options;
        _logger = logger;
        _onChanged = onChanged;
    }

    public ChannelHealth Health
    {
        get { lock (_lock) return _health; }
    }

    public ChannelDto Snapshot()
    {
        lock (_lock) return SnapshotLocked();
    }

    public void CountRequest() => Interlocked.Increment(ref _requests);

    public void CountFailure() => Interlocked.Increment(ref _failures);

    /// <summary>退避期间抛 ChannelUnavailableException（快速失败，不排队）。</summary>
    public void EnsureCanConnect()
    {
        DateTimeOffset? next;
        string? lastError;
        lock (_lock)
        {
            next = _nextReconnectAt;
            lastError = _lastError;
        }
        if (next is { } at && at > DateTimeOffset.Now)
        {
            throw new ChannelUnavailableException(_key,
                $"通道 {_key} 已断开，{Math.Ceiling((at - DateTimeOffset.Now).TotalSeconds)} 秒后再试重连。上次错误：{lastError}");
        }
    }

    /// <summary>链路刚打开：允许立即使用（退避时间不清零，见类说明）。</summary>
    public void LinkOpened()
    {
        lock (_lock) _nextReconnectAt = null;
        _logger.LogInformation("通道 {Channel} 已打开", _key);
    }

    public void RecordSuccess()
    {
        ChannelDto? changed = null;
        lock (_lock)
        {
            _consecutiveFailures = 0;
            _backoff = TimeSpan.Zero;
            if (_health != ChannelHealth.Connected)
            {
                _health = ChannelHealth.Connected;
                _lastError = null;
                changed = SnapshotLocked();
            }
        }
        if (changed != null)
        {
            _logger.LogInformation("通道 {Channel} 通讯正常", _key);
            _onChanged(changed);
        }
    }

    public void RecordNoResponse(Exception ex)
    {
        Interlocked.Increment(ref _failures);
        ChannelDto? changed = null;
        lock (_lock)
        {
            _consecutiveFailures++;
            _lastError = ex.Message;
            if (_health != ChannelHealth.Degraded && _consecutiveFailures >= Math.Max(1, _options.DegradedAfterFailures))
            {
                _health = ChannelHealth.Degraded;
                changed = SnapshotLocked();
            }
        }
        if (changed != null)
        {
            _logger.LogWarning("通道 {Channel} 连续 {Count} 次没有应答：{Error}", _key, changed.ConsecutiveFailures, ex.Message);
            _onChanged(changed);
        }
    }

    public void MarkDisconnected(Exception ex)
    {
        ChannelDto changed;
        TimeSpan backoff;
        lock (_lock)
        {
            _consecutiveFailures++;
            _lastError = ex.Message;
            var initial = TimeSpan.FromSeconds(Math.Max(0.1, _options.InitialBackoffSeconds));
            var max = TimeSpan.FromSeconds(Math.Max(_options.InitialBackoffSeconds, _options.MaxBackoffSeconds));
            _backoff = _backoff == TimeSpan.Zero ? initial : TimeSpan.FromTicks(Math.Min(_backoff.Ticks * 2, max.Ticks));
            backoff = _backoff;
            _nextReconnectAt = DateTimeOffset.Now + _backoff;
            _health = ChannelHealth.Disconnected;
            changed = SnapshotLocked();
        }
        _logger.LogWarning("通道 {Channel} 断开，{Seconds} 秒后再试：{Error}", _key, backoff.TotalSeconds, ex.Message);
        _onChanged(changed);
    }

    /// <summary>没有设备用这条链路了、链路已经关掉：回到 Idle，失败计数和退避清零（下次有设备来用时不用等退避）。</summary>
    public void Reset()
    {
        ChannelDto? changed = null;
        lock (_lock)
        {
            _consecutiveFailures = 0;
            _backoff = TimeSpan.Zero;
            _nextReconnectAt = null;
            _lastError = null;
            if (_health != ChannelHealth.Idle)
            {
                _health = ChannelHealth.Idle;
                changed = SnapshotLocked();
            }
        }
        if (changed != null) _onChanged(changed);
    }

    private ChannelDto SnapshotLocked() => new(_key, _kind, _health, _consecutiveFailures, _lastError, _nextReconnectAt,
        Interlocked.Read(ref _requests), Interlocked.Read(ref _failures));
}
