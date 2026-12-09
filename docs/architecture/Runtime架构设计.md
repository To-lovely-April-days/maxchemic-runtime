# MaxChemic Runtime 架构设计

> 状态：**草案，待团队评审** ｜ 版本 0.1 ｜ 2026-12-09
> 范围：把设备、流程执行、数据记录从 WPF 进程中拆出，形成独立的 C# Runtime。界面重设计（React Web）另行进行，本文只定义它要对接的接口。

---

## 1. 背景与目标

### 1.1 为什么要做

现在所有东西都跑在一个 WPF 进程里，而且**流程执行依赖界面活着**：

- 执行引擎跑的是设计器的 `FlowDesignerViewModel`，节点 `CommandNode` 持有 `UserControl`。
- 引擎找设备要通过 `RequestCanvasDevicesEvent` 向画布要；这个事件唯一的响应方是 `ProcessDesignerView.xaml.cs` 的代码隐藏。**画布视图不在，就找不到设备。**
- 固定时间等待的计时器就是 `CountdownDialog` 本身。**没有界面，等待永远不会结束。**

所以，界面一卡、一崩、一关，正在运行的流程就跟着出问题。要进生产装置，这个结构必须改。

### 1.2 目标

1. **界面和控制解耦**：界面可以随时关闭、重启或者同时开多个，Runtime 照常运行。
2. **故障可控**：所有 IO 都有超时；通讯中断能被发现并上报；驱动崩溃会被自动重启；流程出错时进入可预期的状态。
3. **可恢复**：Runtime 重启后，能看到中断前的运行状态，并且由人决定续跑还是安全停止。
4. **一套接口服务所有客户端**：现有 WPF（过渡期）、新的 Web 界面、AI 助手小桐、DOE、外部 MCP，都通过同一套 Runtime API 工作。
5. **为生产场景留好扩展点**：OPC UA / PLC 接入、报警管理、审计、权限。

### 1.3 不在本次范围

- 硬实时控制和安全联锁。这些由 PLC 或 SIS 负责，Runtime 只做监控层的“软联锁”（见 4.6）。
- 界面重设计（另一个会话在做）。
- 更换数据库。继续使用 MySQL。
- 3D 场景本身。

---

## 2. 现状分析（2026-12 代码盘点）

### 2.1 可以直接复用的

| 部分 | 现状 | 结论 |
|---|---|---|
| 设备接口 | `IDevice`、`IControllableDevice`、`IFlowLifecycleAware`、`IDeviceConnectionManager`、`IDeviceTransport` 都不引用 WPF | ✅ 直接复用 |
| 驱动 | 37 个驱动类，通过 MEF `[Export(typeof(IDevice))]` 发现，`DevicePlugins.csproj` 不依赖 WPF | ✅ 直接复用。只有 `SiliconCarbideChip_ModbusRTU.cs:9` 和 `TwoLiquidOneGasFeedSystem_ModbusRTU.cs:9` 多了一个 `using System.Windows.Input`，删掉即可 |
| 设备界面 | 17 个驱动实现了 `IDeviceScreen`，但它只有一个 `string ScreenKey`，界面映射在 Designer 的 `DeviceScreenRegistry` 里 | ✅ 驱动侧不用改，新界面按 `ScreenKey` 映射 |
| 流程存档 | `.mcp`（`ProjectDocument`，System.Text.Json）里有设备类型、参数和节点树，包含命令、绑定设备、参数覆盖、逻辑属性、子节点和分支标记 | ✅ 可以不经界面直接重建可执行流程，缺的几项见 2.3 |
| 传输层 | 串口、ZLAN 网关、远程网关（SignalR 隧道）、Modbus TCP/PLC | ✅ 复用，但连接策略要改（见 4.2） |
| BLE | `MaxChemical.Ble.Proxy` 已经是独立进程，通过 stdin/stdout 通信 | ✅ 已经是隔离的，保持 |
| 数据库 | MySQL + PetaPoco，有实验记录、节点记录、设备数据、变量等表 | ✅ 复用，改成由 Runtime 写入 |
| 日志 | Serilog | ✅ 复用 |

### 2.2 必须改的（阻塞项）

| 问题 | 位置 | 影响 |
|---|---|---|
| 设备实例属于画布 | `ProcessDesignerViewModel.CanvasDevices`（`CanvasDeviceViewModel` 包装 `IDevice`，并带着 WPF 的 `Point`） | 运行中的设备实例由界面持有 |
| 通过画布找设备 | `RequestCanvasDevicesEvent` 有 **25 个调用点**，其中执行引擎 9 处，此外还有 `AutoCollectService`、`ParameterMonitoringService`、`ManualCommandExecutor`、`Lab3DRealtimeService`、`AgentToolContext` 等 | 画布视图不在，所有功能都找不到设备 |
| 引擎的输入是 ViewModel | `IFlowExecutionEngine.ExecuteAsync(FlowDesignerViewModel, ct)` | 没法在没有界面的情况下执行 |
| 计时器就是对话框 | `FlowExecutionEngine.cs:2794`（固定等待），`:2942-3053`（稳定等待），`:3156-3232`（条件满足确认） | 没有界面，等待不会结束 |
| 状态回写依赖界面线程 | `NodeExecutionStatusService` 通过 `Dispatcher.BeginInvoke` 回写 ViewModel 节点 | 界面卡住会拖住引擎 |
| 出错直接终止 | 任何节点异常都会重新抛出，导致整个流程终止（`:1414-1440`）；没有重试、跳过、安全停止的策略 | 没有出错策略 |
| 实时曲线数据只在内存里 | `ParameterMonitoringService` 每个参数只保存 1000 个点，而且放在界面进程里 | 界面重启后数据丢失 |
| `MaxChemical.Core` 依赖 WPF | `Region.cs` 用了 `System.Windows.Point/Rect`，`LogMessageCache.cs` 用了 `Dispatcher` | Runtime 引用 Core 时会把 WPF 也带进来 |

### 2.3 存档之外，运行还需要的信息

| 信息 | 现在从哪里来 | Runtime 中改为 |
|---|---|---|
| 自定义变量 | 运行开始时从 MySQL 加载 | 不变，由 Runtime 加载 |
| 模拟模式 | 工具栏的全局状态（`GetSimulationModeRequestEvent`） | 变成**运行参数**，启动运行时指定 |
| Modbus TCP 连接配置 | **硬编码**在引擎构造函数里（192.168.1.66:502，`:220-229`），设备地址映射硬编码在 `ModbusTcpConnectionManager.LoadDeviceMappings` | 移到配置文件 |
| 网关绑定 | MySQL 的 `gateway_channel_bindings` 表 | 不变 |
| 项目名 | `ProjectNameUpdatedEvent` | 从存档读取 |

### 2.4 其他发现

- `FlowEngine.Core` 没有任何项目引用，是废弃代码。它的接口形状比较干净，可以借鉴，但缺少 If、Loop、Parallel、Wait 等功能。**删除。**
- `WaitIf` 节点类型存在于枚举里，但引擎没有处理它（会落到“未知节点”分支）。
- `FlowExecutionContext.EvaluateCondition` 是空实现，永远返回 true；实际的条件判断写在引擎里（`:4169-4330`）。
- 串口传输**每次调用都打开、关闭一次端口**（`SerialPortTransport.cs:35-58`）；Modbus TCP **每次操作都新建一个 `TcpClient`**（`ModbusTcpConnectionManager.cs:37`）。这样效率低，而且掩盖了连接状态。
- 驱动使用静态单例：`DeviceSampleHub`、`SimulationHub`、`CascadeTempHub`、`ModbusTcpConnectionManager.Instance`、`RemoteGatewayClient.Instance`。
- 数据库连接字符串取不到时，会回退到硬编码的 localhost/root（`DatabaseConfigService.cs:19-20`）。
- 小桐的 `ExecuteDeviceCommandTool` 直接调用设备命令，**绕过了执行引擎**（`DeviceTools.cs:346`）。
- 有 4 个以 ModbusTCP 命名的驱动（ProportionalReliefValve、PressureReducingValve、RoboticArmTest、ConicalFlask）里没有找到通讯调用，**待确认**它们是否只是模拟用的占位驱动。

---

## 3. 目标架构

### 3.1 总体结构

```
┌──────────────────────────── 客户端 ────────────────────────────┐
│ Web 界面（React）  现场操作站 / 远程 / 大屏 / 平板               │
│ WPF（过渡期客户端）   AI 小桐   外部 MCP   DOE                   │
└───────────────┬────────────────────────────────────────────────┘
                │ HTTP REST（命令、查询）+ SignalR（实时推送）
┌───────────────┴──── MaxChemical.Runtime（Windows 服务，无 WPF）──┐
│  API 层：REST 控制器 · SignalR Hub · 认证/权限 · 控制权 · 审计    │
│  ┌────────────┐ ┌─────────────┐ ┌──────────┐ ┌──────────────┐ │
│  │ 流程运行时   │ │ 交互请求队列  │ │ 报警管理  │ │ 数据记录/历史 │ │
│  └─────┬──────┘ └─────────────┘ └────┬─────┘ └──────┬───────┘ │
│        │        ┌──────────────────────┴──────────────┘         │
│        ▼        ▼                                               │
│  ┌────────────────────────────┐                                 │
│  │ 实时数据中心（Tag Store）    │ ← 所有数据都从这里读             │
│  └─────────────┬──────────────┘                                 │
│  ┌─────────────┴──────────────┐                                 │
│  │ 设备宿主：注册表 · 监督器     │                                 │
│  │ 通道（串口/网关/TCP/PLC）     │                                 │
│  └─────────────┬──────────────┘                                 │
└────────────────┼────────────────────────────────────────────────┘
                 │ 现有驱动（MEF 插件）· BLE 代理进程 · 以后加 OPC UA
             现场设备 / PLC
```

### 3.2 关键原则

1. **Runtime 不引用 WPF**，包括它依赖的所有程序集。
2. **设备实例只有一个所有者：设备注册表。** 画布、监控、3D、小桐都只引用设备 ID，通过注册表或 API 访问设备。
3. **流程运行的是定义，不是 ViewModel。** 设计器编辑存档，部署时编译成不可变的 `FlowDefinition` 交给 Runtime。
4. **所有“等人”的地方都变成交互请求。** Runtime 负责计时；客户端只负责显示和回复请求。
5. **所有实时数据都经过 Tag Store。** 每个值都带时间戳和质量标记；客户端订阅，不轮询。
6. **出错有明确的策略**，不允许静默吞掉错误，也不能一出错就整个流程崩溃。

---

## 4. 详细设计

### 4.1 进程与部署

| 项 | 设计 |
|---|---|
| 宿主 | .NET 8 Generic Host，用 `UseWindowsService()` 注册为 Windows 服务；开发时也能以控制台方式运行 |
| 目标框架 | `net8.0-windows`（BLE 和串口需要），但**不启用 `UseWPF`** |
| 崩溃恢复 | 配置 Windows 服务的失败恢复策略：第 1、2 次失败立即重启，第 3 次失败延迟 1 分钟再重启。重启后进入**恢复模式**（见 4.4.7） |
| 监听 | 默认只监听 `localhost`。开启远程访问时监听局域网地址，并强制使用 HTTPS |
| 前端页面 | Runtime 通过 ASP.NET Core 静态文件提供 Web 界面（`wwwroot`），不依赖外网 |
| 配置 | `appsettings.json` 加环境覆盖：数据库、监听地址、Modbus TCP 和 PLC 映射（替换掉硬编码）、模拟模式默认值、日志级别 |
| 驱动隔离 | 第一阶段：驱动在 Runtime 进程内运行，由监督器兜底（见 4.2.4）。第二阶段：容易出问题的驱动可以放进子进程（现在 BLE 就是这么做的），通过同一个 `IDeviceTransport` 抽象透明替换 |

### 4.2 设备宿主

#### 4.2.1 设备注册表 `IDeviceRegistry`

替换 `RequestCanvasDevicesEvent` 和 `CanvasDevices`，成为设备实例唯一的所有者。

```csharp
public interface IDeviceRegistry
{
    IReadOnlyList<DeviceRuntimeInfo> GetAll();
    bool TryGet(string deviceId, out IDevice device);
    Task LoadFromProjectAsync(ProjectDeployment deployment, CancellationToken ct); // 按存档创建实例
    Task UnloadAsync(CancellationToken ct);                                         // 先安全停止，再释放
    event EventHandler<DeviceRegistryChangedEventArgs> Changed;
}
```

- 实例创建逻辑沿用 `CanvasDataService.cs:32-60`：按类型名 `Activator.CreateInstance`，再把参数应用上去。
- `DeviceManager` 继续负责 MEF 插件发现，只提供**设备类型目录**。
- 画布上的 `CanvasDeviceViewModel` 只保留布局信息，加上 `DeviceId`。
- **项目运行期间不允许重新部署设备配置**，否则会出现运行中的流程引用的设备被替换的问题。

#### 4.2.2 通道（Channel）：统一管理连接

现在每次调用都开关串口、每次都新建 TCP 连接。改为**通道**模型：

| 通道类型 | 对应 | 说明 |
|---|---|---|
| `SerialChannel` | 一个 COM 口 | 常开连接；同一个 COM 口上的多个 RTU 从站共享这个通道 |
| `GatewayChannel` | ZLAN 网关的一个端口 | 常开 TCP 连接 |
| `ModbusTcpChannel` | 一个 IP:端口 | 常开 NModbus 主站 |
| `RemoteGatewayChannel` | 远程 DTU | 复用现有的 `RemoteGatewayTransport` |
| `OpcUaChannel` | 一台 PLC 或 OPC UA 服务器 | 生产场景用，P4 之后实现 |

通道的职责：
- **请求串行化**：一个物理链路同一时刻只发一个请求，取代现在分散在各处的 `SemaphoreSlim`。
- **超时和重试**：每个请求都有超时；重试次数和间隔可以按通道配置。
- **断线重连**：指数退避（1s、2s、4s……最长 30s），重连期间请求快速失败，不排队堆积。
- **健康状态**：`Connected`、`Degraded`（连续失败但还没断开）、`Disconnected`，变化时通知监督器和 Tag Store。

驱动不改代码，继续通过 `IDeviceTransport` 和 `IDeviceConnectionManager` 访问；只是这两个接口的实现换成由通道提供。

#### 4.2.3 设备轮询

- 每台设备一个独立的采集循环。采集周期按设备配置，默认 1s。
- 采集结果写入 Tag Store。现有的 `Device` 基类自动采集循环和 `DeviceSampleHub` 改为写 Tag Store。
- 有自己控制回路的驱动（比如 `MicroReactor_ModbusTCP` 的级联 PID / MPC）保持原样，只把对外发布的数据接到 Tag Store。

#### 4.2.4 监督器（Supervisor）

- 捕获每台设备循环里的所有异常，**一台设备出错不影响其他设备**。
- 连续失败 N 次（默认 5 次）→ 设备状态标为 `Faulted`，触发通讯报警，按退避间隔自动重试。
- 设备心跳超时 → 相关 Tag 的质量变为 `Stale`。

#### 4.2.5 安全态

新增一个可选接口，驱动按需实现：

```csharp
public interface ISafeStateCapable
{
    Task EnterSafeStateAsync(SafeStateReason reason, CancellationToken ct); // 例如停泵、关加热
}
```

以下情况会触发：流程被中止、急停、Runtime 正常关闭、按配置的通讯中断策略、恢复模式下由人选择安全停止。

没有实现这个接口的设备，会退回调用现有的 `StopAllActiveStatesAsync`。

> ⚠️ 安全态只是监控层的尽力而为。真正的安全保障必须靠设备自身或 PLC 的断线保护，见 1.3。

### 4.3 实时数据中心（Tag Store）

| 项 | 设计 |
|---|---|
| Tag 命名 | `{deviceId}.{参数名}`，比如 `chiller-01.SupplyTemp`；变量用 `var.{名称}`；系统状态用 `sys.*` |
| 值结构 | `TagValue { object Value; DateTime Timestamp; TagQuality Quality; }` |
| 质量 | `Good`、`Stale`（超过有效期没有更新）、`Bad`（通讯失败）、`Simulated` |
| 存储 | 内存中保存当前值，每个 Tag 再配一个环形缓冲（默认最近 2 小时），取代 `ParameterMonitoringService` 里每个参数 1000 个点的方案 |
| 推送 | 变化的值先合并，再按 **250ms 一批** 通过 SignalR 推送。客户端按设备或 Tag 订阅 |
| 快照 | 客户端连上或重连时，先拉一次全量快照，再接收增量 |
| 持久化 | 由数据记录模块按策略写入 MySQL（见 4.7） |

**规则：界面绝不能把 `Stale` 或 `Bad` 的值当成正常值显示。**

### 4.4 流程运行时

#### 4.4.1 FlowDefinition（不可变的执行模型）

在 `MaxChemical.Contracts` 中定义，和 WPF 无关：

```csharp
public sealed record FlowDefinition(
    string FlowId, string Version, string Name,
    IReadOnlyList<FlowNode> Nodes,              // 顶层节点按顺序执行
    IReadOnlyList<VariableDefinition> Variables);

public abstract record FlowNode(string NodeId, string DisplayName, ErrorPolicy OnError);

public sealed record DeviceCommandNode(..., string DeviceId, string CommandName,
    IReadOnlyDictionary<string, object?> Parameters) : FlowNode(...);
public sealed record IfNode(..., Condition Condition,
    IReadOnlyList<FlowNode> Then, IReadOnlyList<FlowNode> Else) : FlowNode(...);
public sealed record LoopNode(..., LoopMode Mode, int? Count, Condition? While,
    bool RunInBackground, IReadOnlyList<FlowNode> Body) : FlowNode(...);
public sealed record ParallelNode(..., IReadOnlyList<IReadOnlyList<FlowNode>> Branches,
    int MaxParallelism, ParallelWaitStrategy Wait, TimeSpan? Timeout) : FlowNode(...);
public sealed record WaitNode(..., WaitMode Mode, TimeSpan? Duration,
    StabilityCriteria? Stability, Condition? Until, bool RequireConfirmation) : FlowNode(...);
public sealed record SetVariableNode(..., string Variable, Expression Value) : FlowNode(...);
public sealed record EndNode(...) : FlowNode(...);
```

#### 4.4.2 编译（部署）

1. 设计器（无论 WPF 还是 Web）只编辑项目存档，也就是 `ProjectDocument`。
2. 用户点“部署”后，`FlowCompiler` 把 `FlowDesignData` 编译成 `FlowDefinition`，并完成校验：设备是否存在、命令是否存在、参数类型、变量引用、分支结构。
3. 编译结果带版本号，交给 Runtime。**运行中的流程不受后续编辑的影响。**
4. 编译器在 Runtime 和客户端共用：客户端用它做实时校验，Runtime 用它做最终校验。

需要映射的现有字段：`CommandType`、`DeviceCommandName`、`BoundDeviceId`、`ParameterOverrides`、`LogicCommandType`、`LogicCommandProperties`、`Children`、`ExecutionProperties.BranchType` / `BranchIndex`。顺序由列表顺序加 `Children` 决定，和现在的逻辑一致。

#### 4.4.3 执行器

- 每次运行对应一个 `FlowRun`：`RunId`、`FlowDefinition`、运行参数（模拟模式、DOE 参数覆盖）、变量表、状态机。
- 状态沿用现有定义：`Idle → Running ⇄ Paused → Stopping → Stopped / Completed / Error`。另外增加 `Recovering`，见 4.4.7。
- 每种节点类型有一个独立的执行器类，比如 `DeviceCommandExecutor`、`IfExecutor`，取代现在 4700 行的单个类。执行器从现有引擎中逐个移植，保持行为一致。
- **所有计时都由 Runtime 负责**，使用可注入的 `TimeProvider`，测试时可以快进时间。
- 状态通过事件发布到 SignalR：`RunStateChanged`、`NodeStatusChanged`、`ProgressChanged`。**引擎不等待任何客户端。**
- 条件和表达式求值：统一由 `ExpressionEvaluator` 处理（迁移现有 `${name}` / `$name`、常量、设备输出路径等语法），并补上 `WaitIf`。
- 同一时刻只允许一个流程在运行，这和现在一致。以后如果要支持多个流程同时运行，必须先解决设备占用冲突的问题。

#### 4.4.4 交互请求（取代对话框）

```csharp
public sealed record InteractionRequest(
    string InteractionId, string RunId, string NodeId,
    InteractionKind Kind,          // Countdown / StabilityWait / ConditionMet / DoeResponse / Confirm
    string Title, string Message,
    DateTime? Deadline,            // 倒计时类请求的结束时间由 Runtime 计算
    IReadOnlyList<InteractionOption> Options);   // 继续 / 跳过 / 停止 ...
```

- **倒计时由 Runtime 计时**。时间到了自动继续，不需要任何客户端在线。
- 客户端在线时显示倒计时，并允许“跳过”或“停止”（需要控制权）。
- 需要人确认的请求（比如条件满足后确认继续）可以设置超时策略：超时后按默认选项处理，或者一直等待。
- 小桐的 `TryAdvanceFlowInteraction` 改为调用同一个“回复交互”接口。
- 多个客户端同时在线时，以第一个有效回复为准，其他客户端收到 `InteractionResolved` 后自动关闭提示。

#### 4.4.5 出错策略

每个节点可以配置 `ErrorPolicy`，默认值保持现在的行为（中止）：

| 策略 | 行为 |
|---|---|
| `Abort`（默认） | 流程进入 `Error`，并对相关设备执行安全态 |
| `Retry(n, interval)` | 重试 n 次，仍然失败就按 `Abort` 处理 |
| `Continue` | 记录错误和报警，继续执行后续节点 |
| `PauseForOperator` | 暂停流程，发出一个交互请求，由人选择重试、跳过还是中止 |

所有错误都会写入运行记录和报警，**不允许空 catch**。

#### 4.4.6 暂停、恢复、停止

保留现在的语义：在节点之间检查暂停；暂停时调用可控设备的 Pause；停止时取消 CTS 并调用 `StopAllActiveStatesAsync`。

区别在于这些操作由 API 触发并需要控制权，不再由界面直接调用。

#### 4.4.7 检查点与恢复

- **每个节点开始和结束时**，把运行状态写到本地文件（原子写入：先写临时文件再替换）。状态包括：当前节点路径、循环计数、并行分支状态、变量、交互请求。
- Runtime 启动时如果发现有未完成的运行，就进入 `Recovering` 状态：
  - **绝不自动续跑**。设备命令不一定是幂等的，比如“加料 100mL”重复执行就是事故。
  - 先读取设备的当前状态，再发出一个交互请求，让有权限的人选择：**从中断的节点续跑 / 从下一个节点续跑 / 安全停止**。
  - 在人做出选择之前，按配置决定设备是保持当前状态，还是立即进入安全态。

### 4.5 控制权

同时只有一个客户端可以控制，其他客户端只读。

- 客户端调用 `POST /api/control/acquire` 获取控制权。控制权有租约，客户端每 10 秒续一次，超时（默认 30 秒）自动释放。
- 有更高权限的用户可以强制接管，接管操作会被审计。
- **急停不需要控制权**，任何有操作员及以上权限的已登录终端都可以触发。
- 远程终端默认不能获取控制权，需要在 Runtime 配置里显式开放。

### 4.6 报警

先做一个精简版，按 ISA-18.2 的思路：

| 项 | 设计 |
|---|---|
| 来源 | Tag 限值（HH / H / L / LL，带死区和延时），通讯故障，设备 Faulted，流程错误，Runtime 自身状态 |
| 优先级 | 紧急 / 高 / 中 / 低 |
| 状态 | 激活未确认 → 激活已确认 → 恢复未确认 → 结束 |
| 操作 | 确认（需要登录）；屏蔽（需要权限，并且必须填写原因和时长） |
| 软联锁 | 可配置的规则，比如“反应器温度 > X 时暂停流程并让加热器进入安全态”。**仅作为监控层的辅助手段，不能替代 PLC 或 SIS 的硬联锁** |
| 存储 | MySQL 新增 `alarms` 和 `alarm_events` 表 |

### 4.7 数据记录与历史

- 保留现有的表和 `ExperimentDataCollectionService`，调用方从界面改为 Runtime。
- `AutoCollectService` 迁入 Runtime，改为从 Tag Store 采样，写库频率仍然是 2–5 秒。
- **写库通过一个有界队列批量进行**。MySQL 暂时不可用时，先缓冲到本地文件，恢复后补写；**数据库故障不能影响流程运行**，只触发报警。
- 历史查询 API 同时服务趋势曲线、3D 巡检、数据分析和小桐。
- Excel 导出放在 Runtime 里，客户端只负责下载文件。

### 4.8 API 设计

#### 4.8.1 REST（命令和查询）

| 分组 | 接口 | 权限 |
|---|---|---|
| 系统 | `GET /api/system/health`、`GET /api/system/info` | 已登录 |
| 项目 | `GET /api/projects`、`GET /api/projects/{id}`、`PUT /api/projects/{id}`（保存存档）、`POST /api/projects/{id}/deploy` | 工艺员 |
| 设备 | `GET /api/devices`、`GET /api/devices/{id}`、`POST /api/devices/{id}/connect`、`POST /api/devices/{id}/disconnect`、`POST /api/devices/{id}/commands/{name}` | 操作员 + 控制权 |
| 实时数据 | `GET /api/tags/snapshot?devices=...` | 已登录 |
| 运行 | `POST /api/runs`（参数：flowId、参数覆盖、是否模拟）、`GET /api/runs/{id}`、`POST /api/runs/{id}/pause`、`/resume`、`/stop` | 操作员 + 控制权 |
| 交互 | `GET /api/interactions/pending`、`POST /api/interactions/{id}/respond` | 操作员 + 控制权 |
| 报警 | `GET /api/alarms/active`、`POST /api/alarms/{id}/ack`、`POST /api/alarms/{id}/shelve` | 操作员 |
| 历史 | `GET /api/history/tags`、`GET /api/experiments`、`GET /api/experiments/{id}/export` | 已登录 |
| DOE | `POST /api/doe/batches`、`GET /api/doe/batches/{id}`、`POST /api/runs/{id}/responses`（提交实验响应值） | 工艺员 |
| 控制权 | `POST /api/control/acquire`、`/renew`、`/release`、`/takeover` | 操作员 |
| 急停 | `POST /api/emergency-stop` | 操作员（不需要控制权） |

手动执行单个节点（现在的 `ManualCommandExecutor`）也走 `POST /api/devices/{id}/commands/{name}`。这样**所有设备操作都经过同一个入口**，统一做权限检查、审计和设备占用检查。

#### 4.8.2 SignalR Hub `/hubs/runtime`

| 服务端 → 客户端 | 内容 |
|---|---|
| `TagsUpdated` | 一批 Tag 变化，每 250ms 合并推送一次 |
| `DeviceStatusChanged` | 连接状态、Faulted |
| `RunStateChanged`、`NodeStatusChanged`、`ProgressChanged` | 流程运行状态 |
| `VariableChanged` | 变量变化 |
| `InteractionRequested`、`InteractionResolved` | 交互请求 |
| `AlarmChanged` | 报警状态变化 |
| `ControlChanged` | 控制权归属变化 |
| `RuntimeHeartbeat` | 每 5 秒一次，客户端靠它判断“Runtime 失联” |

| 客户端 → 服务端 | 说明 |
|---|---|
| `Subscribe(deviceIds / tags)`、`Unsubscribe(...)` | 按需订阅 |

命令不走 SignalR，统一走 REST，这样方便做权限检查和审计。

#### 4.8.3 契约共享

- C# 的 DTO 放在 `MaxChemical.Contracts`。
- REST 接口生成 OpenAPI 文档，前端用工具从 OpenAPI 生成 TypeScript 类型（比如 NSwag 或 openapi-typescript）。SignalR 的消息类型手工维护一份 TS 定义。
- API 带版本前缀，第一版是 `/api/v1`。表格中为了简洁省略了版本前缀。

### 4.9 客户端接入

| 客户端 | 接入方式 |
|---|---|
| **WPF（过渡期）** | 为 `IFlowExecutionService`、`IFlowParameterProvider`、`IFlowWaitNodeProvider` 等现有接口写 **远程适配器**，内部调用 Runtime API。这样 DOE 等模块的代码基本不用改 |
| **Web 界面** | 直接使用 REST 和 SignalR |
| **小桐（AI 助手）** | `FlowTools`、`DeviceTools`、`DoeTools`、`EmergencyStopService` 改为调用 Runtime API。`ExecuteDeviceCommandTool` **不再直接调用设备**，统一走设备命令接口 |
| **外部 MCP** | `McpPipeServer` 迁入 Runtime，或者改为调用 Runtime API；继续保留现在的只读白名单（`McpToolPolicy`） |
| **3D 实验室** | `Lab3DRealtimeService` 改为订阅 SignalR；`Lab3DInspectionService` 改用历史查询 API |
| **远程链路监控** | `RemoteLinkSafetyMonitor` 迁入 Runtime，链路断开时按配置暂停流程并触发报警 |

### 4.10 安全

| 项 | 设计 |
|---|---|
| 认证 | 本地账号，用 JWT，密码加盐哈希存储。以后可以对接企业 AD 或 LDAP |
| 角色 | 观察员（只读）、操作员、工艺员、管理员 |
| 远程访问 | 默认只读；必须通过 VPN 或企业内网访问，**严禁映射到公网** |
| 传输 | 启用远程访问时强制 HTTPS |
| 审计 | 每个写操作都记录：时间、用户、终端 IP、操作、参数、结果。审计记录只追加不修改，记录之间做哈希链，防止篡改（需要满足 GMP 时再补上电子签名） |
| 数据库 | 去掉硬编码的 root 回退连接，Runtime 使用最小权限的数据库账号 |

### 4.11 可观测性

- 日志：Serilog 结构化日志，每条日志带上 `RunId`、`DeviceId`、`NodeId`。
- 健康检查：`/api/system/health` 返回各通道、各设备、数据库、写库队列积压的状态。
- 指标：每台设备的轮询耗时、失败率，写库队列长度，SignalR 连接数，进程内存，可以从健康检查接口和一个状态页面查看。

---

## 5. 项目结构

```
MaxChemical.Contracts/          net8.0         DTO、FlowDefinition、Tag、事件契约（无任何依赖）
MaxChemical.Runtime.Core/       net8.0-windows  设备宿主、通道、Tag Store、流程运行时、报警、数据记录
MaxChemical.Runtime.Host/       net8.0-windows  Windows 服务宿主、REST、SignalR、认证、静态页面
MaxChemical.Runtime.Tests/      net8.0-windows  执行器单元测试、对比测试、故障注入
MaxChemical.Runtime.Client/     net8.0         C# 客户端 SDK（给 WPF 过渡期、小桐、工具使用）
```

对现有项目的调整：
- `MaxChemical.Core`：把 `Region.cs` 中的 `Point/Rect` 换成自己定义的结构体；`LogMessageCache` 中依赖 `Dispatcher` 的部分移到 Shell；然后关闭 `UseWPF`。
- `DevicePlugins` 和各驱动：删除那两处多余的 `using System.Windows.Input`。
- `MaxChemical.Data`、`MaxChemical.Logging`：被 Runtime 引用，不需要改动。
- `FlowEngine.Core`：删除。
- `MaxChemical.Modules.Designer` 中的执行相关代码：逐步迁移到 `Runtime.Core`。迁移完成后，设计器只负责编辑。

---

## 6. 迁移计划

策略：**先在进程内拆，再拆到进程外**。每一步都保证软件可用，旧引擎保留开关，直到新引擎通过对比测试。

| 阶段 | 内容 | 验收标准 | 粗估 |
|---|---|---|---|
| **P0 止血** | 用模拟设备跑 72 小时测试，记录问题基线；修复执行路径和驱动中的 `async void` 与空 catch；加全局异常处理；删除 `FlowEngine.Core`；把硬编码的连接配置移到配置文件 | 有一份崩溃和问题清单，并逐条处理完 | 1–2 周 |
| **P1 设备宿主（进程内）** | 新建 Contracts 和 Runtime.Core；`IDeviceRegistry` 替换 25 处 `RequestCanvasDevicesEvent`；实现通道模型、Tag Store、监督器；`MaxChemical.Core` 去掉 WPF 依赖 | 代码里没有 `RequestCanvasDevicesEvent` 了；**关闭工艺画布视图后，设备采集和数据记录不中断** | 3–4 周 |
| **P2 流程运行时（进程内）** | `FlowDefinition` 和编译器；逐个移植节点执行器；交互请求取代对话框；Runtime 负责计时；出错策略；新旧引擎用开关切换 | 10 个以上有代表性的流程，在模拟模式下新旧引擎的执行轨迹一致；**关掉所有对话框，流程照常运行** | 6–8 周 |
| **P3 拆到进程外** | Runtime.Host（Windows 服务、REST、SignalR、认证、控制权）；WPF 改用远程适配器；小桐、MCP、3D 改为调用 API | **流程运行到一半时结束 WPF 进程，流程继续运行；重新打开 WPF 后状态完全同步** | 3–4 周 |
| **P4 可靠性** | 检查点和恢复模式、报警、审计、安全态、写库缓冲；72 小时测试加故障注入 | 运行中杀掉 Runtime 进程，重启后进入恢复模式，可以选择续跑或安全停止；断网、断库、设备掉线都能正确报警并恢复 | 4 周 |
| **之后** | Web 界面逐步接入（和界面重设计并行）；OPC UA 通道；去掉 WPF | — | — |

粗估按 2 名熟悉代码的工程师计算，合计大约 4–5 个月。P0 完成后重新评估。

### 6.1 迁移期间的规则

1. **旧引擎冻结**：新的节点类型和功能只在新引擎中实现。
2. **新旧引擎可切换**：通过配置开关选择，直到 P2 的验收标准达成后才删除旧引擎。
3. **界面不动**：设计器画布、3D、DOE 的界面在这次重构中不改，只替换数据来源。

---

## 7. 测试策略

| 类型 | 内容 |
|---|---|
| 单元测试 | 每个节点执行器、表达式求值、编译器、通道的重连逻辑。用 `TimeProvider` 快进时间，测试几小时的等待只需要几毫秒 |
| 对比测试 | 用同一个流程和同样的模拟设备，分别在新旧引擎上运行，比较节点顺序、命令参数、变量变化，必须完全一致 |
| 集成测试 | 启动 Runtime.Host，通过 API 走完整个流程：部署 → 运行 → 交互 → 完成 → 查历史 |
| 长时间测试 | 用 `SimulatedProcessDevice` 连续运行 72 小时，监控内存、句柄数、线程数和写库队列 |
| 故障注入 | 拔网线（关闭通道）、让设备返回乱码或不响应、关闭 MySQL、杀掉 Runtime 进程、客户端断线，逐项验证报警、降级和恢复是否符合设计 |

---

## 8. 风险与待决问题

| # | 问题 | 建议 | 需要谁决定 |
|---|---|---|---|
| 1 | Runtime 和界面是否部署在同一台电脑上？ | 第一阶段放在同一台工控机上；架构本身支持分开部署 | 产品 |
| 2 | MySQL 是 Runtime 的强依赖吗？ | 不应该是。数据库故障时先缓冲到本地，不影响流程运行 | 技术 |
| 3 | 是否需要多个流程同时运行？ | 第一阶段不支持；需要时再加设备占用管理 | 产品 |
| 4 | 那 4 个没有通讯代码的驱动，是占位驱动吗？ | 先确认，再决定是否从插件目录中移除 | 驱动负责人 |
| 5 | 驱动里自带的闭环控制（PID/MPC）放在 Runtime 里是否可以接受？ | 实验室场景可以；生产场景下，闭环控制应该下放到 PLC，Runtime 只下发设定值 | 技术和产品 |
| 6 | 恢复模式下，设备默认保持当前状态还是立即进入安全态？ | 按设备类型分别配置，加热类设备默认进入安全态 | 工艺 |
| 7 | 检查点和审计记录保存在哪里？ | 检查点用本地文件，审计记录存 MySQL，并定期归档 | 技术 |

---

## 附录 A：`RequestCanvasDevicesEvent` 调用点（P1 要全部替换）

共 25 处，主要分布如下：

- `FlowExecutionEngine.cs`：338、965、993、1089、1511、2879、3595、3640、3700
- `ManualCommandExecutor.cs:301`
- `AutoCollectService`、`ParameterMonitoringService`、`DeviceNameResolverService`
- `Lab3DRealtimeService.cs:319`
- `CommadLibraryViewModel.cs:147`（Modules.Device）
- `AgentToolContext.cs:33`（小桐，通过界面线程获取设备）

实施时用 `grep -rn RequestCanvasDevicesEvent` 列出完整清单。

## 附录 B：执行引擎中依赖界面的位置（P2 要全部移除）

| 位置 | 内容 | 替换为 |
|---|---|---|
| `FlowExecutionEngine.cs:2794-2845` | 固定等待用的 `CountdownDialog`，对话框关闭事件就是计时结束 | Runtime 计时，加 `Countdown` 类型的交互请求 |
| `:2942-3053` | 稳定等待的倒计时 | Runtime 判断稳定条件，加 `StabilityWait` 类型的交互请求 |
| `:3156-3232` | 条件满足后的模态 `ConditionMetDialog` | `ConditionMet` 类型的交互请求 |
| `:1452` | `_userInteractionPauseEvent`，对话框打开时暂停前台分支 | 由交互请求的状态控制 |
| `:1600` 等 | 通过 `Dispatcher` 发布节点结果 | 发布领域事件，再通过 SignalR 推送 |
| `NodeExecutionStatusService` | 通过 `Dispatcher.BeginInvoke` 回写 ViewModel 节点 | 客户端订阅 `NodeStatusChanged` 事件 |
| `:220-229` | 硬编码的 Modbus TCP 配置 | 改为配置文件 |
| `DOEBatchExecutor.cs:821-833` | 用 WPF 对话框收集实验响应值 | `DoeResponse` 类型的交互请求，或者通过响应提交接口 |
