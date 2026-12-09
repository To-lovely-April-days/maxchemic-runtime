using MaxChemical.Contracts;

namespace MaxChemical.Runtime.Core.Devices;

/// <summary>appsettings 的 "Devices" 节。</summary>
public sealed class DeviceHostOptions
{
    public const string Section = "Devices";

    /// <summary>驱动插件目录，相对路径相对于 Runtime 程序目录。</summary>
    public string PluginPath { get; set; } = "Plugins";

    /// <summary>全局模拟开关的默认值（设备自己的 Simulation 优先）。Runtime:Simulation 也会读这里。</summary>
    public bool Simulation { get; set; } = true;

    /// <summary>
    /// 启动时从这个工艺存档（.mcp）读画布上的设备来部署。为空时只用 Instances。
    /// 流程运行时（下一步）做好后，改由「部署」接口传入。
    /// </summary>
    public string? ProjectFile { get; set; }

    /// <summary>直接写在配置里的设备（和 ProjectFile 里的设备合并，ID 相同时这里的优先）。</summary>
    public List<DeviceInstanceOptions> Instances { get; set; } = new();

    /// <summary>Runtime 正常关闭时，先让所有设备进入安全态再断开。</summary>
    public bool SafeStateOnShutdown { get; set; } = true;

    /// <summary>每台设备进入安全态的时间上限。</summary>
    public double SafeStateTimeoutSeconds { get; set; } = 10;

    public SupervisorOptions Supervisor { get; set; } = new();
}

public sealed class DeviceInstanceOptions
{
    public string Id { get; set; } = "";
    public string Type { get; set; } = "";
    public string? Name { get; set; }
    public bool? Simulation { get; set; }
    public bool AutoConnect { get; set; } = true;
    public Dictionary<string, string?> Parameters { get; set; } = new();

    public DeviceInstanceConfig ToConfig() => new(Id, Type, Name, Simulation, AutoConnect, Parameters);
}

/// <summary>监督器（架构 4.2.4）。</summary>
public sealed class SupervisorOptions
{
    /// <summary>每台设备多久看一次：要不要重连、连接还在不在、数据是不是过期了。</summary>
    public double CheckIntervalSeconds { get; set; } = 2;

    /// <summary>已连接的真实设备多久做一次连接检查（驱动的 CheckConnectionAsync）。模拟设备不做。</summary>
    public double HealthCheckIntervalSeconds { get; set; } = 10;

    /// <summary>连续失败这么多次，设备标为 Faulted 并报通讯故障。</summary>
    public int FaultAfterFailures { get; set; } = 5;

    public double InitialBackoffSeconds { get; set; } = 1;
    public double MaxBackoffSeconds { get; set; } = 30;

    /// <summary>
    /// 自动采集的 Tag 超过多久没更新算过期（Tag 质量变成 Stale）。
    /// 0 表示按设备采集周期的 3 倍、至少 5 秒自动算。
    /// </summary>
    public double StaleAfterSeconds { get; set; } = 0;

    /// <summary>单次连接 / 断开 / 检查的超时。</summary>
    public double OperationTimeoutSeconds { get; set; } = 15;
}
