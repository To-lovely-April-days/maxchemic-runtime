# maxchemic-runtime

新一代 MaxChemic：流程控制和设备管理放进一个独立运行的 Runtime（Windows 服务），界面改成 Web，DOE 和调度交给 Python 服务。旧的 WPF 程序留在 [MaxChemic](https://github.com/To-lovely-April-days/MaxChemic) 仓库里过渡。

## 目录

| 目录 | 是什么 |
|---|---|
| `src/MaxChemical.Runtime` | Runtime 本体：.NET 8 Generic Host，Windows 服务，REST + SignalR，不引用 WPF |
| `tests/MaxChemical.Devices.Tests` | 驱动测试台：不接硬件，用假通道录每个驱动发出的每一帧，和基线比对，证明重构没改坏协议（见 `Golden/README.md`） |
| `src/MaxChemical.Runtime.Core` | Runtime 的核心逻辑（不依赖 ASP.NET Core）：现在有设备宿主——驱动插件目录、设备注册表、通道、监督器、安全态 |
| `src/MaxChemical.Contracts` | 前后端共用的接口数据（DTO），前端从 OpenAPI 生成 TypeScript 类型 |
| `src/Devices` | 从旧仓库拷过来的设备驱动：`DevicePlugins`（接口和公共代码）+ 37 个驱动项目 + 它们依赖的 `MaxChemical.Core`、`MaxChemical.Logging` |
| `web` | 新界面：React + Vite + TypeScript，打包后放进 Runtime 的 `wwwroot` |
| `services/doe` | Python 服务：Ax（BoTorch / GPyTorch）出实验建议，Bluesky 排队执行 |
| `docs/architecture` | Runtime 架构设计（从旧仓库拷来的定稿） |
| `docs/design` | 界面设计稿：88 张画板（`docs/design/canvas/*.dc.html`）和页面清单 |

## 在 Windows 上跑起来

需要：.NET 8 SDK、Node.js 20+、Python 3.11+。

```powershell
pwsh scripts/make-sln.ps1            # 第一次：生成 MaxChemic.Runtime.sln
dotnet build MaxChemic.Runtime.sln   # 编译全部，驱动 dll 会拷到 Runtime 输出目录的 Plugins 下
dotnet run --project src/MaxChemical.Runtime --no-build   # http://localhost:5080/api/v1/status
```

只编译 Runtime 不会更新 `Plugins`（Runtime 不引用驱动项目），改了驱动要编译整个解决方案。

设备从哪来：`appsettings.json` 的 `Devices:Instances`（默认放了一台模拟反应器），或者 `Devices:ProjectFile` 指向一个旧程序存的 `.mcp`，读画布上的设备。串口、网关绑定、Modbus TCP / PLC / 云服务器的连接参数在 `Channels` 节。

设备相关接口（都在 `/api/v1` 下）：`GET device-types`（已装的驱动插件）、`GET devices`、`GET devices/{id}`（带这台设备的全部 Tag）、`POST devices/{id}/connect`、`POST devices/{id}/disconnect`、`POST devices/{id}/safe-state`、`POST emergency-stop`、`GET channels`、`GET system/health`。

实时数据（Tag Store）：`GET tags/snapshot?devices=a,b&tags=x`、`GET tags/history?tag=a.Temp&minutes=30&maxPoints=600`。Tag 名是 `{设备ID}.{参数名}`，每个值带时间戳和质量（`Good` / `Stale` / `Bad` / `Simulated`），**界面不能把 `Stale`、`Bad` 当正常值显示**。

SignalR `/hubs/runtime`：客户端调 `Subscribe(deviceIds, tags)`（`"*"` 表示全部，返回当前快照），之后收 `TagsUpdated`（每 250ms 一批）；另外推 `DeviceStatusChanged`、`DevicesChanged`、`ChannelHealthChanged`、`RuntimeHeartbeat`（每 5 秒）。重连后要重新订阅。

```powershell
cd web; npm install; npm run dev     # http://localhost:5173，/api 和 /hubs 转给 Runtime
```

```powershell
cd services/doe; python -m venv .venv; .venv\Scripts\activate; pip install -e .
uvicorn app.main:app --port 5090
```

## 下一步（按架构文档的顺序）

1. ~~**`MaxChemical.Core` 去掉 WPF 依赖**~~（已完成）：`Region.cs` 改用 Core 自带的 `LayoutPoint/LayoutSize/LayoutRect`（JSON 形状和原来一样，旧 `.mcp` 照常读），`LogMessageCache` 改成不依赖界面的线程安全实现，Core / Logging 改为 `net8.0`，Runtime 已引用 `DevicePlugins`。**还没在 Windows 上 `dotnet build` 验证。**
2. ~~两个驱动多余的 `using System.Windows.Input`~~（已删）：`SiliconCarbideChip_ModbusRTU`、`TwoLiquidOneGasFeedSystem_ModbusRTU`。
3. ~~设备宿主~~（已写完，**还没在 Windows 上编译和跑过**）：设备注册表、通道（串口常开、ZLAN 网关常开 TCP、Modbus TCP 常开连接）、监督器（退避重连、Faulted、连接检查）、安全态（`ISafeStateCapable`，没实现的退回 `StopAllActiveStatesAsync`）。还没做的：网关绑定从 MySQL 读、手动执行设备命令的接口（等控制权）、通讯中断时自动进安全态的策略。
   - 驱动整理（第一批）：Modbus TCP 地址映射搬到 `src/MaxChemical.Runtime/config/modbus-tcp-map.json`，由 Runtime 的 `ModbusTcpChannel` 接管（旧的 `ModbusTcpConnectionManager` 已删）；PLC 映射可在配置里给；两个控制回路的 `async void` 改成不重入；`Shutdown`/`Dispose` 里的同步等待加了上限；串口占用登记（`SerialPortOwnership`）。两个占位驱动 `PeristalticPumps_CY`（协议没实现）、`SampleReactorDevice`（读数是随机数）不再导出为插件，代码暂留。
   - 驱动测试台先在 `driver-baseline` 标签（重构前）上录基线：`pwsh scripts/record-driver-baseline.ps1`，再 `dotnet test tests/MaxChemical.Devices.Tests` 比对。
4. ~~实时数据中心 Tag Store + SignalR 推送~~（已写完，**还没在 Windows 上编译和跑过**）：当前值 + 质量、每个数值 Tag 一个环形缓冲（默认 7200 点）、过期检测、按设备 / Tag 订阅、250ms 合并推送、心跳。数据来自驱动的自动采集和状态变化事件。还没做的：变量（`var.*`）和系统状态（`sys.*`）Tag（随流程运行时一起做）、写 MySQL（4.7 数据记录）。
5. 流程运行时：`.mcp` 存档编译成 `FlowDefinition`，执行器、交互请求、出错策略、检查点（4.4）。
6. 界面按 `docs/design` 的画板一页页做：先登录、我的项目、工艺画布、流程运行。

## 约定

- 界面上的字给做实验的人看：说人话，说会发生什么。颜色、按钮、图标的规矩看设计稿。
- 设备驱动是我们自己写协议、按插件接入的，界面上不做「添加设备」向导，只列已装的驱动插件。
- 联锁在 Runtime 设备层 / PLC 执行，不放在 Bluesky 里。
