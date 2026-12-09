using System.Diagnostics;
using System.Text;
using MaxChemical.Core;

namespace MaxChemical.Runtime.Core.Channels;

/// <summary>
/// 从字节流里读一个完整应答帧。从旧程序的 SerialPortTransport / TcpClientTransport 移过来，
/// 串口和网关共用（旧程序网关那条路只支持 Modbus 分帧，这里两种都支持）。
///
/// 超时用 Task.WhenAny 而不是取消令牌：SerialPort 的 BaseStream 不理会取消令牌。
/// 超时后会留下一个还没结束的读操作，会偷走下一次请求的字节，所以这时把 <see cref="LinkSession.Dirty"/>
/// 置上，通道在请求结束后关掉链路，下次请求重新打开。
/// </summary>
internal static class FrameReader
{
    public static Task<int> ReadAsync(LinkSession link, byte[] buffer, SerialFraming framing, string? terminator, int timeoutMs, CancellationToken ct)
        => framing == SerialFraming.AsciiLine
            ? ReadUntilTerminatorAsync(link, buffer, terminator, timeoutMs, ct)
            : ReadModbusFrameAsync(link, buffer, timeoutMs, ct);

    /// <summary>带超时写。超时抛 TimeoutException 并标记链路需要重开。</summary>
    public static async Task WriteAsync(LinkSession link, byte[] buffer, int offset, int count, int timeoutMs, CancellationToken ct)
    {
        var write = link.Stream.WriteAsync(buffer, offset, count, ct);
        if (!await CompletesWithinAsync(write, timeoutMs, ct).ConfigureAwait(false))
        {
            link.Dirty = true;
            ct.ThrowIfCancellationRequested();
            throw new TimeoutException($"写入超时（{timeoutMs}ms）");
        }
        await write.ConfigureAwait(false);
        await link.Stream.FlushAsync(ct).ConfigureAwait(false);
    }

    /// <summary>task 在 timeoutMs 内结束返回 true。计时器在 task 结束后立即取消，不留到超时。</summary>
    private static async Task<bool> CompletesWithinAsync(Task task, int timeoutMs, CancellationToken ct)
    {
        using var delayCts = CancellationTokenSource.CreateLinkedTokenSource(ct);
        var delay = Task.Delay(timeoutMs, delayCts.Token);
        var first = await Task.WhenAny(task, delay).ConfigureAwait(false);
        delayCts.Cancel();
        return first == task;
    }

    /// <summary>读一次；超时返回 -1 并标记链路需要重开。</summary>
    private static async Task<int> ReadOnceAsync(LinkSession link, byte[] buffer, int offset, int count, int remainingMs, CancellationToken ct)
    {
        var read = link.Stream.ReadAsync(buffer, offset, count, ct);
        if (!await CompletesWithinAsync(read, remainingMs, ct).ConfigureAwait(false))
        {
            link.Dirty = true;
            ct.ThrowIfCancellationRequested();
            return -1;
        }
        return await read.ConfigureAwait(false);
    }

    /// <summary>
    /// Modbus RTU：先攒 3 字节，按功能码推算整帧长度，再读够。
    /// 超时时一个字节都没收到就抛 TimeoutException；收到了一部分就按短帧返回，交给驱动做长度 / CRC 校验（和旧程序一致）。
    /// </summary>
    private static async Task<int> ReadModbusFrameAsync(LinkSession link, byte[] buffer, int timeoutMs, CancellationToken ct)
    {
        int offset = 0;
        int targetLen = -1;
        var sw = Stopwatch.StartNew();

        while (true)
        {
            int remaining = timeoutMs - (int)sw.ElapsedMilliseconds;
            if (remaining <= 0) return TimedOut(link, offset, timeoutMs);

            int wantTotal = targetLen > 0 ? targetLen : Math.Min(3, buffer.Length);
            int toRead = wantTotal - offset;
            if (toRead <= 0) return offset;

            int n = await ReadOnceAsync(link, buffer, offset, toRead, remaining, ct).ConfigureAwait(false);
            if (n < 0) return TimedOut(link, offset, timeoutMs);
            if (n == 0)
            {
                if (link.ZeroByteReadIsTimeout) return TimedOut(link, offset, timeoutMs);
                link.Dirty = true;
                if (offset == 0) throw new IOException("对端关闭了连接");
                return offset;
            }

            offset += n;

            if (targetLen < 0 && offset >= 3)
            {
                targetLen = InferModbusFrameLength(buffer, offset);
                if (targetLen <= 0 || targetLen > buffer.Length) return offset;
            }

            if (targetLen > 0 && offset >= targetLen) return offset;
        }
    }

    /// <summary>ASCII 行协议：读到结束符为止（结束符可能是多字节，按字节序列比）。</summary>
    private static async Task<int> ReadUntilTerminatorAsync(LinkSession link, byte[] buffer, string? terminator, int timeoutMs, CancellationToken ct)
    {
        byte[] term = Encoding.ASCII.GetBytes(string.IsNullOrEmpty(terminator) ? "\r\n" : terminator);
        int offset = 0;
        var sw = Stopwatch.StartNew();

        while (true)
        {
            int remaining = timeoutMs - (int)sw.ElapsedMilliseconds;
            if (remaining <= 0) return TimedOut(link, offset, timeoutMs);
            if (offset >= buffer.Length) return offset;

            int n = await ReadOnceAsync(link, buffer, offset, buffer.Length - offset, remaining, ct).ConfigureAwait(false);
            if (n < 0) return TimedOut(link, offset, timeoutMs);
            if (n == 0)
            {
                if (link.ZeroByteReadIsTimeout) return TimedOut(link, offset, timeoutMs);
                link.Dirty = true;
                if (offset == 0) throw new IOException("对端关闭了连接");
                return offset;
            }

            offset += n;
            if (EndsWith(buffer, offset, term)) return offset;
        }
    }

    private static int TimedOut(LinkSession link, int received, int timeoutMs)
    {
        link.Dirty = true;
        if (received == 0) throw new TimeoutException($"读取超时（{timeoutMs}ms），设备没有应答");
        return received;
    }

    private static bool EndsWith(byte[] buffer, int count, byte[] suffix)
    {
        if (count < suffix.Length) return false;
        int start = count - suffix.Length;
        for (int i = 0; i < suffix.Length; i++)
            if (buffer[start + i] != suffix[i]) return false;
        return true;
    }

    /// <summary>按已收到的字节推算 Modbus RTU 应答整帧长度；&lt;= 0 表示推算不了。</summary>
    internal static int InferModbusFrameLength(byte[] buffer, int received)
    {
        if (received < 2) return -1;
        byte func = buffer[1];
        if ((func & 0x80) != 0) return 5;               // 异常应答：站号 + 功能码|0x80 + 异常码 + CRC
        return func switch
        {
            0x01 or 0x02 or 0x03 or 0x04 => received < 3 ? -1 : 3 + buffer[2] + 2,
            0x05 or 0x06 or 0x0F or 0x10 => 8,
            _ => -1,
        };
    }
}

/// <summary>一次请求期间对链路的使用。Dirty = 链路上可能还挂着没结束的读写，请求结束后要关掉重开。</summary>
internal sealed class LinkSession
{
    public LinkSession(Stream stream, bool zeroByteReadIsTimeout)
    {
        Stream = stream;
        ZeroByteReadIsTimeout = zeroByteReadIsTimeout;
    }

    public Stream Stream { get; }

    /// <summary>串口：读到 0 字节表示这次没等到数据（旧程序也这样处理），不是对端关闭。TCP：0 字节就是对端关了。</summary>
    public bool ZeroByteReadIsTimeout { get; }
    public bool Dirty { get; set; }
}
