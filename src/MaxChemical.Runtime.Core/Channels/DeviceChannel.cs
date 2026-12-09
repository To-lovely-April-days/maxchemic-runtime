using MaxChemical.Contracts;
using MaxChemical.Core;
using Microsoft.Extensions.Logging;

namespace MaxChemical.Runtime.Core.Channels;

/// <summary>
/// 通道：一条物理链路（一个 COM 口、网关的一个 TCP 端口），架构 4.2.2。
///
/// - 链路常开：第一次请求时打开，之后一直开着；旧程序每次请求都开关一次。
/// - 请求串行：同一条链路同一时刻只发一个请求，同一个 COM 口上的多台 RTU 从站共用这把锁。
/// - 断线重连：打开失败或读写出 IO 错误，链路标为 Disconnected，按 1s、2s、4s……最长 30s 退避；
///   退避期间的请求直接失败（ChannelUnavailableException），不排队堆积。
/// - 设备没应答（超时）不算断线：计入连续失败，到 DegradedAfterFailures 次标为 Degraded；
///   因为超时后链路上还挂着没结束的读操作，会关掉链路，下次请求立刻重开（不退避）。
/// - 不自动重发请求：设备命令不一定能重复执行（「加料 100mL」重发就是事故），要不要重试由驱动 / 流程决定。
/// </summary>
public abstract class DeviceChannel : IAsyncDisposable
{
    private readonly SemaphoreSlim _gate = new(1, 1);
    private readonly ChannelOptions _options;
    private readonly object _stateLock = new();

    private LinkSession? _link;
    private ChannelHealth _health = ChannelHealth.Idle;
    private int _consecutiveFailures;
    private string? _lastError;
    private TimeSpan _backoff = TimeSpan.Zero;
    private DateTimeOffset? _nextReconnectAt;
    private long _requests;
    private long _failures;
    private bool _disposed;

    protected DeviceChannel(string key, string kind, ChannelOptions options, ILogger logger)
    {
        Key = key;
        Kind = kind;
        _options = options;
        Logger = logger;
    }

    public string Key { get; }
    public string Kind { get; }
    protected ILogger Logger { get; }
    protected ChannelOptions Options => _options;

    public event EventHandler<ChannelDto>? HealthChanged;

    public ChannelDto Snapshot()
    {
        lock (_stateLock)
        {
            return new ChannelDto(Key, Kind, _health, _consecutiveFailures, _lastError, _nextReconnectAt,
                Interlocked.Read(ref _requests), Interlocked.Read(ref _failures));
        }
    }

    /// <summary>打开链路，返回可读写的流。超时或失败直接抛异常。</summary>
    protected abstract Task<Stream> OpenLinkAsync(CancellationToken ct);

    /// <summary>关闭链路，不抛异常。</summary>
    protected abstract void CloseLink();

    /// <summary>发送前丢掉输入缓冲里的残留字节（上一次的迟到应答等）。</summary>
    protected abstract void DiscardInput(Stream stream);

    /// <summary>读到 0 字节算超时（串口）还是对端关闭（TCP）。</summary>
    protected virtual bool ZeroByteReadIsTimeout => false;

    /// <summary>每次请求前按本次请求的设备配置调整链路（例如同一 COM 口上不同波特率的设备）。默认不做。</summary>
    protected virtual void ApplyRequestSettings(SerialPortConfig? config) { }

    /// <summary>发命令并读一个完整应答帧。</summary>
    public Task<int> SendAndReceiveAsync(byte[] send, byte[] recv, int recvTimeoutMs, SerialPortConfig? config, CancellationToken ct)
        => ExecuteAsync(config, async link =>
        {
            DiscardInput(link.Stream);
            await FrameReader.WriteAsync(link, send, 0, send.Length, WriteTimeoutMs(config), ct).ConfigureAwait(false);
            return await FrameReader.ReadAsync(link, recv, Framing(config), config?.ReplyTerminator, recvTimeoutMs, ct).ConfigureAwait(false);
        }, ct);

    /// <summary>
    /// 只发不收。Modbus 写命令的回显（0x06 等 8 字节）仍要读掉，否则会污染下一次读取；
    /// 回显没来不算失败（和旧程序一致）。ASCII 行协议的写命令设备往往一个字节都不回，不等。
    /// </summary>
    public Task<bool> SendAsync(byte[] buffer, int offset, int count, SerialPortConfig? config, CancellationToken ct)
        => ExecuteAsync(config, async link =>
        {
            DiscardInput(link.Stream);
            await FrameReader.WriteAsync(link, buffer, offset, count, WriteTimeoutMs(config), ct).ConfigureAwait(false);
            if (Framing(config) != SerialFraming.AsciiLine)
            {
                try
                {
                    await FrameReader.ReadAsync(link, new byte[256], SerialFraming.ModbusRtu, null, EchoTimeoutMs(config), ct).ConfigureAwait(false);
                }
                catch (TimeoutException)
                {
                    // 回显没来：写本身已经发出去了。链路已被标记为需要重开。
                }
            }
            return true;
        }, ct, countTimeoutAsFailure: false);

    protected virtual int WriteTimeoutMs(SerialPortConfig? config) => config?.WriteTimeoutMs > 0 ? config.WriteTimeoutMs : 3000;

    protected virtual int EchoTimeoutMs(SerialPortConfig? config) => 1000;

    private static SerialFraming Framing(SerialPortConfig? config) => config?.Framing ?? SerialFraming.ModbusRtu;

    private async Task<T> ExecuteAsync<T>(SerialPortConfig? config, Func<LinkSession, Task<T>> op, CancellationToken ct, bool countTimeoutAsFailure = true)
    {
        ObjectDisposedException.ThrowIf(_disposed, this);
        await _gate.WaitAsync(ct).ConfigureAwait(false);
        Interlocked.Increment(ref _requests);
        LinkSession? link = null;
        try
        {
            link = await EnsureLinkAsync(ct).ConfigureAwait(false);
            ApplyRequestSettings(config);
            var result = await op(link).ConfigureAwait(false);
            RecordSuccess();
            return result;
        }
        catch (ChannelUnavailableException)
        {
            Interlocked.Increment(ref _failures);
            throw;
        }
        catch (OperationCanceledException) when (ct.IsCancellationRequested)
        {
            // 调用方取消，不算链路的错
            throw;
        }
        catch (TimeoutException ex)
        {
            if (countTimeoutAsFailure) RecordNoResponse(ex);
            throw;
        }
        catch (Exception ex)
        {
            // IO 错误：串口被拔、网关断网、TCP 被对端关闭……按断线处理
            Interlocked.Increment(ref _failures);
            DropLink();
            MarkDisconnected(ex);
            throw;
        }
        finally
        {
            if (link is { Dirty: true } && ReferenceEquals(link, _link))
            {
                DropLink();
            }
            _gate.Release();
        }
    }

    private async Task<LinkSession> EnsureLinkAsync(CancellationToken ct)
    {
        if (_link != null) return _link;

        DateTimeOffset? next;
        lock (_stateLock) next = _nextReconnectAt;
        if (next is { } at && at > DateTimeOffset.Now)
        {
            throw new ChannelUnavailableException(Key,
                $"通道 {Key} 已断开，{Math.Ceiling((at - DateTimeOffset.Now).TotalSeconds)} 秒后再试重连。上次错误：{_lastError}");
        }

        try
        {
            using var timeout = CancellationTokenSource.CreateLinkedTokenSource(ct);
            timeout.CancelAfter(_options.ConnectTimeoutMs);
            var stream = await OpenLinkAsync(timeout.Token).ConfigureAwait(false);
            _link = new LinkSession(stream, ZeroByteReadIsTimeout);
            Logger.LogInformation("通道 {Channel} 已打开", Key);
            lock (_stateLock) _nextReconnectAt = null;
            // 退避时间不在这里清零：链路能打开但一用就断（网关接受 TCP 后立刻复位）时要继续加长等待，
            // 等真正有一次请求成功才清零（RecordSuccess）
            return _link;
        }
        catch (OperationCanceledException) when (ct.IsCancellationRequested)
        {
            throw;
        }
        catch (Exception ex)
        {
            CloseLink();
            MarkDisconnected(ex);
            throw new ChannelUnavailableException(Key, $"通道 {Key} 打开失败：{ex.Message}", ex);
        }
    }

    private void DropLink()
    {
        _link = null;
        CloseLink();
    }

    private void RecordSuccess()
    {
        ChannelDto? changed = null;
        lock (_stateLock)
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
            Logger.LogInformation("通道 {Channel} 通讯正常", Key);
            HealthChanged?.Invoke(this, changed);
        }
    }

    private void RecordNoResponse(Exception ex)
    {
        Interlocked.Increment(ref _failures);
        ChannelDto? changed = null;
        lock (_stateLock)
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
            Logger.LogWarning("通道 {Channel} 连续 {Count} 次没有应答：{Error}", Key, changed.ConsecutiveFailures, ex.Message);
            HealthChanged?.Invoke(this, changed);
        }
    }

    private void MarkDisconnected(Exception ex)
    {
        ChannelDto changed;
        lock (_stateLock)
        {
            _consecutiveFailures++;
            _lastError = ex.Message;
            var initial = TimeSpan.FromSeconds(Math.Max(0.1, _options.InitialBackoffSeconds));
            var max = TimeSpan.FromSeconds(Math.Max(_options.InitialBackoffSeconds, _options.MaxBackoffSeconds));
            _backoff = _backoff == TimeSpan.Zero ? initial : TimeSpan.FromTicks(Math.Min(_backoff.Ticks * 2, max.Ticks));
            _nextReconnectAt = DateTimeOffset.Now + _backoff;
            _health = ChannelHealth.Disconnected;
            changed = SnapshotLocked();
        }
        Logger.LogWarning("通道 {Channel} 断开，{Seconds} 秒后再试：{Error}", Key, _backoff.TotalSeconds, ex.Message);
        HealthChanged?.Invoke(this, changed);
    }

    private ChannelDto SnapshotLocked() => new(Key, Kind, _health, _consecutiveFailures, _lastError, _nextReconnectAt,
        Interlocked.Read(ref _requests), Interlocked.Read(ref _failures));

    public async ValueTask DisposeAsync()
    {
        if (_disposed) return;
        _disposed = true;
        // 等正在进行的请求结束（最多 5 秒），再关链路
        var acquired = await _gate.WaitAsync(TimeSpan.FromSeconds(5)).ConfigureAwait(false);
        try
        {
            DropLink();
        }
        finally
        {
            if (acquired) _gate.Release();
        }
        GC.SuppressFinalize(this);
    }
}

/// <summary>通道断开、正在退避等待重连时的请求失败。是 IOException，驱动里按通讯错误处理。</summary>
public sealed class ChannelUnavailableException : IOException
{
    public ChannelUnavailableException(string channelKey, string message, Exception? inner = null) : base(message, inner)
    {
        ChannelKey = channelKey;
    }

    public string ChannelKey { get; }
}
