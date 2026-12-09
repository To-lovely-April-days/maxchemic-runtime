using System.IO.Ports;
using System.Net.Sockets;
using MaxChemical.Core;
using Microsoft.Extensions.Logging;

namespace MaxChemical.Runtime.Core.Channels;

/// <summary>一个 COM 口。同一个口上的多台 RTU 从站共用这条通道（共用一把锁）。</summary>
public sealed class SerialChannel : DeviceChannel
{
    private readonly SerialPortConfig _initial;
    private SerialPort? _port;

    public SerialChannel(SerialPortConfig config, ChannelOptions options, ILogger logger)
        : base(config.PortName, "Serial", options, logger)
    {
        _initial = config;
    }

    protected override bool ZeroByteReadIsTimeout => true;

    private string Owner => "Runtime 串口通道 " + _initial.PortName;

    protected override Task<Stream> OpenLinkAsync(CancellationToken ct)
    {
        if (!SerialPortOwnership.TryAcquire(_initial.PortName, Owner, out var other))
            throw new InvalidOperationException($"{_initial.PortName} 已被 {other} 占用。检查是不是两台设备配了同一个串口号。");

        var port = new SerialPort(_initial.PortName);
        try
        {
            Apply(port, _initial);
            port.Open();
        }
        catch
        {
            port.Dispose();
            SerialPortOwnership.Release(_initial.PortName, Owner);
            throw;
        }
        _port = port;
        return Task.FromResult(port.BaseStream);
    }

    protected override void CloseLink()
    {
        var port = _port;
        _port = null;
        if (port == null) return;
        try { port.Close(); } catch { }
        try { port.Dispose(); } catch { }
        SerialPortOwnership.Release(_initial.PortName, Owner);
    }

    protected override void DiscardInput(Stream stream)
    {
        try { _port?.DiscardInBuffer(); } catch { }
    }

    /// <summary>同一个 COM 口上的设备串口参数可能不同，每次请求前按这台设备的配置调整（端口开着也能改）。</summary>
    protected override void ApplyRequestSettings(SerialPortConfig? config)
    {
        if (config != null && _port != null) Apply(_port, config);
    }

    /// <summary>旧程序 SendAsync 等回显用的是 ReadTimeoutMs。</summary>
    protected override int EchoTimeoutMs(SerialPortConfig? config) => config?.ReadTimeoutMs > 0 ? config.ReadTimeoutMs : 3000;

    private static void Apply(SerialPort port, SerialPortConfig c)
    {
        var parity = Enum.Parse<Parity>(c.Parity, ignoreCase: true);
        var stopBits = Enum.Parse<StopBits>(c.StopBits, ignoreCase: true);
        if (port.BaudRate != c.BaudRate) port.BaudRate = c.BaudRate;
        if (port.Parity != parity) port.Parity = parity;
        if (port.DataBits != c.DataBits) port.DataBits = c.DataBits;
        if (port.StopBits != stopBits) port.StopBits = stopBits;
        // 读超时由 FrameReader 控制。端口自己的 ReadTimeout 也会作用到 BaseStream 的异步读上，
        // 和 FrameReader 的计时打架（等回显时尤其明显），所以设成无限。
        port.ReadTimeout = SerialPort.InfiniteTimeout;
        port.WriteTimeout = c.WriteTimeoutMs;
    }
}

/// <summary>ZLAN 网关的一个 TCP 端口（透传串口字节）。</summary>
public sealed class GatewayChannel : DeviceChannel
{
    private readonly string _ip;
    private readonly int _port;
    private TcpClient? _client;

    public GatewayChannel(string ip, int port, ChannelOptions options, ILogger logger)
        : base($"{ip}:{port}", "Gateway", options, logger)
    {
        _ip = ip;
        _port = port;
    }

    protected override async Task<Stream> OpenLinkAsync(CancellationToken ct)
    {
        var client = new TcpClient { NoDelay = true };
        try
        {
            await client.ConnectAsync(_ip, _port, ct).ConfigureAwait(false);
            client.Client.SetSocketOption(SocketOptionLevel.Socket, SocketOptionName.KeepAlive, true);
        }
        catch
        {
            client.Dispose();
            throw;
        }
        _client = client;
        return client.GetStream();
    }

    protected override void CloseLink()
    {
        var client = _client;
        _client = null;
        if (client == null) return;
        try { client.Close(); } catch { }
        try { client.Dispose(); } catch { }
    }

    /// <summary>网关可能缓存着上一帧的迟到数据，发送前读空。</summary>
    protected override void DiscardInput(Stream stream)
    {
        try
        {
            if (stream is not NetworkStream ns) return;
            var scratch = new byte[256];
            while (ns.DataAvailable)
            {
                if (ns.Read(scratch, 0, scratch.Length) <= 0) break;
            }
        }
        catch { }
    }
}
