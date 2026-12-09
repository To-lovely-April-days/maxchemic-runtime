namespace MaxChemical.Runtime.Core.Channels;

/// <summary>appsettings 的 "Channels" 节。</summary>
public sealed class ChannelOptions
{
    public const string Section = "Channels";

    /// <summary>打开链路（串口 / TCP）的超时。</summary>
    public int ConnectTimeoutMs { get; set; } = 3000;

    /// <summary>断线重连的第一次等待；之后每次翻倍，最长 MaxBackoffSeconds。</summary>
    public double InitialBackoffSeconds { get; set; } = 1;

    public double MaxBackoffSeconds { get; set; } = 30;

    /// <summary>连续这么多次请求没应答，通道标为 Degraded。</summary>
    public int DegradedAfterFailures { get; set; } = 3;

    /// <summary>
    /// ZLAN 网关绑定：哪台设备走哪个网关的哪个通道。
    /// 旧程序放在 MySQL 的 gateway_channel_bindings 表里；数据库接进来之前先写在配置里。
    /// </summary>
    public List<GatewayBindingOptions> GatewayBindings { get; set; } = new();

    /// <summary>ModbusTcp 统一连接模式的连接参数（替换 DeviceConnectionConfig 里的硬编码默认值）。</summary>
    public ModbusTcpOptions? ModbusTcp { get; set; }

    /// <summary>PLC 统一连接模式的连接参数。</summary>
    public PlcOptions? Plc { get; set; }

    /// <summary>自建云服务器（DTU）模式的连接参数。</summary>
    public RemoteServerOptions? RemoteServer { get; set; }

    /// <summary>没有在设备参数里指定「通信方式」时用的全局默认值：Direct / PLC / ModbusTcp / ZLanGateway / RemoteServer。</summary>
    public string? DefaultCommunicationMode { get; set; }
}

public sealed class GatewayBindingOptions
{
    /// <summary>驱动类型名，例如 MagneticStirrer_ModbusRTU。</summary>
    public string DeviceType { get; set; } = "";

    /// <summary>设备实例 ID：设备参数「DeviceId」，没有就是 Runtime 里的设备 ID。</summary>
    public string DeviceInstanceId { get; set; } = "";

    public string Ip { get; set; } = "";
    public int Port { get; set; }
}

/// <summary>
/// Modbus TCP 统一连接模式（一台 Modbus TCP 服务器 / PLC 网关，多台设备按 ComId 映射到它的寄存器）。
/// 配了 IpAddress 就由 Runtime 的 ModbusTcpChannel 接管所有 Modbus TCP 驱动的读写。
/// </summary>
public sealed class ModbusTcpOptions
{
    public string IpAddress { get; set; } = "";
    public int Port { get; set; } = 502;
    public int ConnectTimeout { get; set; } = 3000;
    public int ReadWriteTimeout { get; set; } = 1000;

    /// <summary>单次读写的超时（旧程序固定 2000ms）。</summary>
    public int OperationTimeoutMs { get; set; } = 2000;

    /// <summary>
    /// 连接空闲超过这么久，下次读写前先重连。Modbus TCP 服务器常会把空闲连接悄悄断掉，
    /// 写命令不自动重发，所以在写之前主动换一条新连接，避免写在一条已经死掉的连接上。
    /// </summary>
    public double IdleReconnectSeconds { get; set; } = 10;

    /// <summary>地址映射文件（设备 ComId → 命令名 → Modbus 地址），相对路径相对于 Runtime 程序目录。</summary>
    public string MapFile { get; set; } = "config/modbus-tcp-map.json";
}

public sealed class PlcOptions
{
    public string IpAddress { get; set; } = "";
    public int Rack { get; set; }
    public int Slot { get; set; } = 1;
    public string ConnectionType { get; set; } = "S7-1500";

    /// <summary>PLC 地址映射（ComId → 命令名 → DB 地址，如 DB1.DBD10）。不配就用驱动库里内置的两条（COM2、COM4）。</summary>
    public List<DevicePlugins.Devices.PLCDeviceMapping>? Mappings { get; set; }
}

public sealed class RemoteServerOptions
{
    public string ServerUrl { get; set; } = "";
    public string AccessToken { get; set; } = "";
    public int RequestTimeoutMs { get; set; } = 8000;
}
