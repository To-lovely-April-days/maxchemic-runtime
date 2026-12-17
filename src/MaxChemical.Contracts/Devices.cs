namespace MaxChemical.Contracts;

// 设备宿主对外的数据（架构 4.2、4.8.1）。前端从 OpenAPI 生成 TypeScript 类型。

/// <summary>Runtime 眼里一台设备的状态（比驱动自己的连接状态多了监督器的判断）。</summary>
public enum DeviceRuntimeState
{
    // 没连，也不打算连（手动断开，或配置了不自动连接）。
    Disconnected,
    // 正在连接。
    Connecting,
    // 已连接，通讯正常。
    Connected,
    // 掉线了，监督器正在按退避间隔重连。
    Reconnecting,
    // 连续失败次数到了上限：已报通讯故障，仍在按退避间隔重试。
    Faulted,
}

/// <summary>通道（一条物理链路）的健康状态。</summary>
public enum ChannelHealth
{
    // 还没用过，链路没打开。
    Idle,
    Connected,
    // 链路开着，但最近连续几次请求失败（多半是设备没应答）。
    Degraded,
    // 链路断了，等退避时间到了再重连；这期间的请求直接失败。
    Disconnected,
}

/// <summary>一种已安装的驱动插件。界面上只列这些，不做「添加设备」向导。</summary>
public sealed record DeviceTypeDto(
    string TypeName,
    string Name,
    string Category,
    string Manufacturer,
    string Assembly,
    bool SupportsGateway,
    bool SupportsSafeState,
    IReadOnlyList<string> Commands,
    IReadOnlyList<CollectableParameterDto> CollectableParameters,
    // 驱动插件（程序集）的版本
    string? AssemblyVersion = null,
    // 驱动写的「这种设备一般放在哪几种工艺区」（Feed / PreHeat / Reaction / Quench / PostProcess）；没写的是空的。只用来在画布上提醒，不拦
    IReadOnlyList<string>? AllowedRegions = null);

public sealed record CollectableParameterDto(string Name, string DisplayName, string Unit);

/// <summary>一台已部署的设备。</summary>
public sealed record DeviceDto(
    string Id,
    string Name,
    string TypeName,
    string Category,
    bool Simulation,
    DeviceRuntimeState State,
    // 驱动自己报的连接状态（Disconnected / Connecting / Connected / Error / Timeout ...）。
    string DriverStatus,
    int ConsecutiveFailures,
    string? LastError,
    DateTimeOffset? LastChangeAt,
    // 这台设备的 Tag 最近一次更新的时间
    DateTimeOffset? LastSampleAt,
    // 有 Tag 过期了（该采到数据却超时没采到）：界面不能把这些读数当正常值显示
    bool Stale,
    // 这台设备在 Tag Store 里的全部 Tag（每个都带质量）
    IReadOnlyList<TagDto> Tags,
    IReadOnlyList<string> ActiveStates);


/// <summary>SignalR DeviceStatusChanged 推送的内容。</summary>
public sealed record DeviceStatusChangedDto(string DeviceId, DeviceRuntimeState State, string DriverStatus, int ConsecutiveFailures, string? LastError, DateTimeOffset At);

public sealed record ChannelDto(
    string Key,
    string Kind,
    ChannelHealth Health,
    int ConsecutiveFailures,
    string? LastError,
    DateTimeOffset? NextReconnectAt,
    long Requests,
    long Failures);

/// <summary>为什么要让设备进入安全态。</summary>
public enum SafeStateRequestReason
{
    // 有人按了急停 / 手动要求安全停止。
    Manual,
    FlowAborted,
    RuntimeShutdown,
    CommunicationLost,
    Recovery,
    // 联锁触发
    Interlock,
}

public sealed record SafeStateResultDto(string DeviceId, bool Succeeded, string Method, string? Error);

/// <summary>GET /api/v1/system/health：各设备、各通道的概况（数据库、写库队列等以后加）。</summary>
public sealed record SystemHealthDto(
    bool Healthy,
    int DeviceCount,
    IReadOnlyDictionary<DeviceRuntimeState, int> DevicesByState,
    IReadOnlyList<string> FaultedDevices,
    IReadOnlyList<ChannelDto> Channels);

/// <summary>
/// 部署一台设备需要的信息：哪种驱动、叫什么、参数是多少。
/// 来源：appsettings 的 Devices:Instances，或工艺存档（.mcp）的画布设备。
/// </summary>
public sealed record DeviceInstanceConfig(
    string Id,
    string TypeName,
    string? Name = null,
    // null 表示用 Runtime 的全局模拟开关。
    bool? Simulation = null,
    // false 表示启动时不自动连接，等人手动连。
    bool AutoConnect = true,
    IReadOnlyDictionary<string, string?>? Parameters = null);

/// <summary>命令的一个参数（流程设计器的属性面板按它画输入框）。Kind：number / boolean / enum / text。</summary>
public sealed record CommandParameterDto(
    string Name,
    // 驱动写的说明（多半就是界面上的名字，比如「目标温度」）
    string Label,
    string Kind,
    // 默认值（字符串，和存档里参数覆盖的写法一样）
    string? Default,
    double? Min,
    double? Max,
    int? Decimals,
    string Unit,
    // enum / 带可选项的 text：可选的值
    IReadOnlyList<string> Options,
    // 数或者开关其实是「几选一」时：每个值是什么意思（界面上画成按钮 / 下拉，存的、发的还是 Value）。没有就是 null
    IReadOnlyList<ParameterChoiceDto>? Choices = null);

/// <summary>参数的一个选项：Value 是存进流程、发给设备的值，Label 是界面上写的意思。</summary>
public sealed record ParameterChoiceDto(string Value, string Label);

/// <summary>Hidden：这条指令已经并进 MergedInto 那一条里了，指令库里不再列，但老流程里用着它的步骤照样能跑。</summary>
public sealed record DeviceCommandDto(string Name, string HelpText, IReadOnlyList<CommandParameterDto> Inputs, IReadOnlyList<CommandParameterDto> Outputs,
    bool Hidden = false, string? MergedInto = null);

/// <summary>POST /devices/{id}/commands/{name}：手动执行一条命令（设备面板的「调试」）。参数是字符串，和存档里的参数覆盖同样的写法，空着用默认值。</summary>
public sealed record ManualCommandRequest(Dictionary<string, string>? Parameters = null, string? Operator = null);

public sealed record ManualCommandResultDto(
    string DeviceId,
    string Command,
    IReadOnlyDictionary<string, string> Parameters,
    bool Success,
    IReadOnlyDictionary<string, object?>? Outputs,
    string? Error,
    DateTimeOffset At,
    long DurationMs,
    string? Operator);

/// <summary>这台电脑上的一个串口，和现在谁在用。</summary>
public sealed record SerialPortDto(string Name, string? UsedBy);

/// <summary>一种驱动能不能经网关走 MQTT：Ready = 这台电脑上有它的说明文件；没有的话把 File 放进 Folder 再重启 Runtime。</summary>
public sealed record MqttSupportDto(bool Ready, string File, string Folder);

/// <summary>设备面板里不部署就调试：把画布上的一台设备建出来的结果。Created = 这次新建（或按新设置重建）的；Note = 要告诉人的话。</summary>
public sealed record DeviceDebugLoadDto(DeviceDto Device, bool Created, string? Note);

/// <summary>把一台设备切到模拟（true）或真机（false）。</summary>
public sealed record SetDeviceSimulationRequest(bool Simulation);
