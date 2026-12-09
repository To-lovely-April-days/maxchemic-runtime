using System.Text;
using MaxChemical.Core;

namespace MaxChemical.Devices.Tests.Bench;

/// <summary>
/// 假的字节通道工厂：驱动通过 Device.CreateTransportAsync 拿到的就是它造的 FakeTransport。
/// 不碰任何真实串口或网络。
/// </summary>
public sealed class FakeTransportFactory : IDeviceTransportFactory
{
    public Task<IDeviceTransport> CreateTransportAsync(string deviceTypeName, string deviceInstanceId, SerialPortConfig serialConfig, CommunicationMode mode)
    {
        TraceRecorder.Current?.Event($"[开通道] 方式={mode} 串口={serialConfig?.PortName} 波特率={serialConfig?.BaudRate} 校验={serialConfig?.Parity} 数据位={serialConfig?.DataBits} 停止位={serialConfig?.StopBits} 分帧={serialConfig?.Framing}");
        return Task.FromResult<IDeviceTransport>(new FakeTransport(serialConfig));
    }

    public void InvalidateCache() { }
}

/// <summary>
/// 假的字节通道：
/// - Modbus RTU 分帧：交给 ModbusRtuSlave 按请求生成一个合法应答（寄存器全 0，写命令回显）；不认识的请求不应答。
/// - ASCII 行协议：一律回 "0" + 结束符。
/// 不应答时立即抛 TimeoutException（和真通道超时时一样的异常类型，但不真的等）。
/// </summary>
public sealed class FakeTransport : IDeviceTransport
{
    private readonly SerialPortConfig? _config;

    public FakeTransport(SerialPortConfig? config) => _config = config;

    private bool Ascii => _config?.Framing == SerialFraming.AsciiLine;

    public Task<int> SendAndReceiveAsync(byte[] sendBuffer, byte[] recvBuffer, int recvTimeoutMs, CancellationToken ct)
    {
        var rec = TraceRecorder.Current;
        var reply = Respond(sendBuffer, 0, sendBuffer.Length);
        if (reply == null)
        {
            rec?.Event($"→ {Show(sendBuffer, 0, sendBuffer.Length)}  ← （无应答）");
            throw new TimeoutException($"读取超时（{recvTimeoutMs}ms），设备没有应答");
        }

        int n = Math.Min(reply.Length, recvBuffer.Length);
        Array.Copy(reply, recvBuffer, n);
        rec?.Event($"→ {Show(sendBuffer, 0, sendBuffer.Length)}  ← {Show(reply, 0, n)}");
        return Task.FromResult(n);
    }

    public Task<bool> SendAsync(byte[] buffer, int offset, int count, CancellationToken ct)
    {
        TraceRecorder.Current?.Event($"→ {Show(buffer, offset, count)}  （只发）");
        return Task.FromResult(true);
    }

    public void Dispose() { }

    private byte[]? Respond(byte[] buffer, int offset, int count)
    {
        if (Ascii)
        {
            var term = string.IsNullOrEmpty(_config?.ReplyTerminator) ? "\r\n" : _config!.ReplyTerminator;
            return Encoding.ASCII.GetBytes("0" + term);
        }
        return ModbusRtuSlave.Respond(buffer, offset, count);
    }

    private string Show(byte[] b, int offset, int count) => Ascii ? TraceRecorder.Ascii(b, offset, count) : TraceRecorder.Hex(b, offset, count);
}

/// <summary>最简单的 Modbus RTU 从站：寄存器、线圈全是 0。</summary>
public static class ModbusRtuSlave
{
    public static byte[]? Respond(byte[] buffer, int offset, int count)
    {
        if (count < 4) return null;
        var frame = new byte[count];
        Array.Copy(buffer, offset, frame, 0, count);
        if (Crc(frame, count - 2) != (ushort)(frame[count - 2] | frame[count - 1] << 8)) return null;

        byte slave = frame[0];
        byte func = frame[1];
        switch (func)
        {
            case 0x01:
            case 0x02:
            {
                if (count < 8) return null;
                int qty = frame[4] << 8 | frame[5];
                int bytes = (qty + 7) / 8;
                return WithCrc(new byte[] { slave, func, (byte)bytes }.Concat(new byte[bytes]).ToArray());
            }
            case 0x03:
            case 0x04:
            {
                if (count < 8) return null;
                int qty = frame[4] << 8 | frame[5];
                if (qty is < 1 or > 125) return WithCrc(new byte[] { slave, (byte)(func | 0x80), 0x03 });
                return WithCrc(new byte[] { slave, func, (byte)(qty * 2) }.Concat(new byte[qty * 2]).ToArray());
            }
            case 0x05:
            case 0x06:
                return count == 8 ? frame : null;
            case 0x0F:
            case 0x10:
                return count >= 9 ? WithCrc(frame.Take(6).ToArray()) : null;
            default:
                return WithCrc(new byte[] { slave, (byte)(func | 0x80), 0x01 });
        }
    }

    private static byte[] WithCrc(byte[] body)
    {
        var crc = Crc(body, body.Length);
        return body.Concat(new[] { (byte)(crc & 0xFF), (byte)(crc >> 8) }).ToArray();
    }

    public static ushort Crc(byte[] data, int length)
    {
        ushort crc = 0xFFFF;
        for (int i = 0; i < length; i++)
        {
            crc ^= data[i];
            for (int b = 0; b < 8; b++)
                crc = (crc & 1) != 0 ? (ushort)(crc >> 1 ^ 0xA001) : (ushort)(crc >> 1);
        }
        return crc;
    }
}
