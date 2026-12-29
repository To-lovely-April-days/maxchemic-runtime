using MaxChemical.Contracts;
using MaxChemical.Core;
using Microsoft.Extensions.Logging;

namespace MaxChemical.Runtime.Core.Channels;

/// <summary>
/// 通道：一条物理链路（一个 COM 口、网关的一个 TCP 端口），架构 4.2.2。
///
/// - 链路常开：第一次请求时打开，之后一直开着，直到用它的设备都删了 / 卸了 / 断开了（CloseIdleAsync）；旧程序每次请求都开关一次。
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
    private readonly ChannelHealthTracker _tracker;

    private LinkSession? _link;
    private bool _disposed;

    protected DeviceChannel(string key, string kind, ChannelOptions options, ILogger logger)
    {
        Key = key;
        Kind = kind;
        _options = options;
        Logger = logger;
        _tracker = new ChannelHealthTracker(key, kind, options, logger, dto => HealthChanged?.Invoke(this, dto));
    }

    public string Key { get; }
    public string Kind { get; }
    protected ILogger Logger { get; }
    protected ChannelOptions Options => _options;

    public event EventHandler<ChannelDto>? HealthChanged;

    public ChannelDto Snapshot() => _tracker.Snapshot();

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
        _tracker.CountRequest();
        LinkSession? link = null;
        try
        {
            link = await EnsureLinkAsync(ct).ConfigureAwait(false);
            ApplyRequestSettings(config);
            var result = await op(link).ConfigureAwait(false);
            _tracker.RecordSuccess();
            return result;
        }
        catch (ChannelUnavailableException)
        {
            _tracker.CountFailure();
            throw;
        }
        catch (OperationCanceledException) when (ct.IsCancellationRequested)
        {
            // 调用方取消，不算链路的错
            throw;
        }
        catch (TimeoutException ex)
        {
            if (countTimeoutAsFailure) _tracker.RecordNoResponse(ex);
            throw;
        }
        catch (Exception ex)
        {
            // IO 错误：串口被拔、网关断网、TCP 被对端关闭……按断线处理
            _tracker.CountFailure();
            DropLink();
            _tracker.MarkDisconnected(ex);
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
        _tracker.EnsureCanConnect();

        try
        {
            using var timeout = CancellationTokenSource.CreateLinkedTokenSource(ct);
            timeout.CancelAfter(_options.ConnectTimeoutMs);
            var stream = await OpenLinkAsync(timeout.Token).ConfigureAwait(false);
            _link = new LinkSession(stream, ZeroByteReadIsTimeout);
            _tracker.LinkOpened();
            return _link;
        }
        catch (OperationCanceledException) when (ct.IsCancellationRequested)
        {
            throw;
        }
        catch (Exception ex)
        {
            CloseLink();
            _tracker.MarkDisconnected(ex);
            throw new ChannelUnavailableException(Key, $"通道 {Key} 打开失败：{ex.Message}", ex);
        }
    }

    private void DropLink()
    {
        _link = null;
        CloseLink();
    }

    /// <summary>链路现在是不是开着。</summary>
    public bool IsOpen => _link != null;

    /// <summary>
    /// 没有设备用这条链路了（用它的设备删了、卸了、断开了）：等正在进行的请求结束，关掉链路，状态回到 Idle。
    /// 串口就是把 COM 口放掉。通道本身还能用：以后有设备再来请求，照常重新打开。返回这次是不是真的关了一条开着的链路。
    /// </summary>
    public async Task<bool> CloseIdleAsync()
    {
        if (_disposed) return false;
        await _gate.WaitAsync().ConfigureAwait(false);
        try
        {
            if (_disposed) return false;
            var wasOpen = _link != null;
            DropLink();
            _tracker.Reset();
            if (wasOpen) Logger.LogInformation("通道 {Channel} 没有设备在用了，已关闭", Key);
            return wasOpen;
        }
        finally
        {
            _gate.Release();
        }
    }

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
