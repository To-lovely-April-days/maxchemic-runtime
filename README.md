# maxchemic-runtime

新一代 MaxChemic：流程控制和设备管理放进一个独立运行的 Runtime（Windows 服务），界面改成 Web，DOE 和调度交给 Python 服务。旧的 WPF 程序留在 [MaxChemic](https://github.com/To-lovely-April-days/MaxChemic) 仓库里过渡。

## 目录

| 目录 | 是什么 |
|---|---|
| `src/MaxChemical.Runtime` | Runtime 本体：.NET 8 Generic Host，Windows 服务，REST + SignalR，不引用 WPF |
| `src/MaxChemical.Runtime.Core` | Runtime 的核心逻辑（不依赖 ASP.NET Core）：设备宿主（驱动插件目录、设备注册表、通道、监督器、安全态）、实时数据中心（Tag Store）、流程运行时（`Flows/`：存档编译、执行器、交互请求、检查点和恢复） |
| `tests/MaxChemical.Devices.Tests` | 驱动测试台：不接硬件，用假通道录每个驱动发出的每一帧，和基线比对，证明重构没改坏协议（见 `Golden/README.md`） |
| `tests/MaxChemical.Runtime.Tests` | 流程运行时的单元测试：假设备 + 可快进的时钟，覆盖编译、表达式、各种节点、出错策略、暂停 / 停止、检查点和重启恢复 |
| `src/MaxChemical.Contracts` | 前后端共用的接口数据（DTO），前端从 OpenAPI 生成 TypeScript 类型 |
| `src/Devices` | 从旧仓库拷过来的设备驱动：`DevicePlugins`（接口和公共代码）+ 37 个驱动项目 + 它们依赖的 `MaxChemical.Core`、`MaxChemical.Logging` |
| `web` | 新界面：React + Vite + TypeScript，打包后放进 Runtime 的 `wwwroot`（不进仓库）。`src/design` 是从画板转出来的组件，`src/pages` 是接了真数据的页面，`src/api` 是接口和实时连接 |
| `samples/projects` | 示例项目（`.mcp`，全用模拟模式能跑的驱动）：拷到 Runtime 的 `Projects` 文件夹里就能在「我的项目」里看到。`samples/make-samples.py` 重新生成 |
| `tools/design-import.py` | 把 `docs/design/canvas` 的画板转成 `web/src/design/*.tsx`（用 htlab-helm 仓库的 `tools/dc2tsx.py`），并把画板里的图片换成 `web/public/design` 下的文件 |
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

Mac / Linux 上也能编译、跑测试（Runtime 也能跑起来，只是串口、BLE 这些要在 Windows 上试）：所有 `dotnet` 命令加 `-p:EnableWindowsTargeting=true`，例如 `dotnet test tests/MaxChemical.Runtime.Tests -p:EnableWindowsTargeting=true`。

设备和流程从哪来：通过部署接口（见下）部署的存档会存到 `State/deployment.mcp`，Runtime 启动时优先用它；没有的话用 `Devices:ProjectFile` 指向的 `.mcp`；再加上 `Devices:Instances` 里写的设备（默认放了一台模拟反应器）。串口、网关绑定、Modbus TCP / PLC / 云服务器的连接参数在 `Channels` 节，流程运行时的设置在 `Flows` 节。

设备相关接口（都在 `/api/v1` 下）：`GET device-types`（已装的驱动插件）、`GET devices`、`GET devices/{id}`（带这台设备的全部 Tag）、`POST devices/{id}/connect`、`POST devices/{id}/disconnect`、`POST devices/{id}/safe-state`、`POST emergency-stop`、`GET channels`、`GET system/health`。

实时数据（Tag Store）：`GET tags/snapshot?devices=a,b&tags=x`、`GET tags/history?tag=a.Temp&minutes=30&maxPoints=600`。Tag 名是 `{设备ID}.{参数名}`，每个值带时间戳和质量（`Good` / `Stale` / `Bad` / `Simulated`），**界面不能把 `Stale`、`Bad` 当正常值显示**。

流程（架构 4.4）：
- 部署：`POST deployment`，请求体就是 `.mcp` 文件内容（`?devices=false` 只编译流程、不重新部署设备）；返回能不能运行和编译诊断（错误 / 警告，带节点）。`GET deployment`、`GET flow`（编译出来的节点树）。
- 运行：`POST runs`（可选 `{ "simulation", "parameterOverrides": { "节点ID.参数名": "值" }, "variables" }`），`GET runs`、`GET runs/current`、`GET runs/{id}`、`GET runs/{id}/variables`，`POST runs/{id}/pause | resume | stop`。同一时间只能运行一个流程；运行期间不能重新部署。
- 交互请求（取代旧程序的对话框）：`GET interactions/pending`、`POST interactions/{id}/respond { "optionId": "..." }`。倒计时由 Runtime 计时，没有客户端在线也会到点继续；多个客户端时第一个回复生效。
- 变量在 Tag `var.{变量名}`，运行状态在 `sys.run.state`、`sys.run.progress`、`sys.run.id`、`sys.run.flow`。
- 急停 `POST emergency-stop` 会先让正在运行的流程停下，再让所有设备进入安全态。

SignalR `/hubs/runtime`：客户端调 `Subscribe(deviceIds, tags)`（`"*"` 表示全部，返回当前快照），之后收 `TagsUpdated`（每 250ms 一批）；另外推 `DeviceStatusChanged`、`DevicesChanged`、`ChannelHealthChanged`、`RuntimeHeartbeat`（每 5 秒），流程的 `RunStateChanged`、`NodeStatusChanged`、`ProgressChanged`（最多每 250ms 一次）、`VariableChanged`、`InteractionRequested`、`InteractionResolved`。重连后要重新订阅，并重新取 `runs/current` 和 `interactions/pending`。

项目（工艺存档）放在 Runtime 程序目录下的 `Projects` 文件夹（`Projects:Folder`）：`GET projects`、`GET projects/{id}`（存档原文）、`PUT projects/{id}`、`POST projects`、`DELETE projects/{id}`（移到 `.trash`，不真删）、`POST projects/{id}/deploy`、`GET deployment/canvas`（当前部署的画布布局）。

```powershell
cd web; npm install; npm run dev     # http://localhost:5173，/api 和 /hubs 转给 Runtime
npm run build                         # 打包进 Runtime 的 wwwroot，之后直接开 http://localhost:5080
```

开发时 `http://localhost:5173/#board=Helm-FlowRun` 这样的地址会原样显示设计稿画板，方便和做好的页面对照。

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
   - 2026-12-09 在 Mac 上跑过一次比对：49/50 个驱动和重构前逐字节一致；唯一不一致的是 `ShakingIncubator_ModbusRTU` 的「同步时钟」命令，帧里写的是当前时间，录基线和比对时时间不同。基线文件没有提交：要先在测试台里把这条带时间的命令屏蔽掉，否则永远比不过。
4. ~~实时数据中心 Tag Store + SignalR 推送~~（已写完，**还没在 Windows 上编译和跑过**）：当前值 + 质量、每个数值 Tag 一个环形缓冲（默认 7200 点）、过期检测、按设备 / Tag 订阅、250ms 合并推送、心跳。数据来自驱动的自动采集和状态变化事件。变量（`var.*`）和运行状态（`sys.run.*`）Tag 随流程运行时一起做了。运行期间的读数写库见第 6 步「数据记录和历史实验」。
5. ~~流程运行时~~（已写完；**在 Mac 上编译通过、48 个单元测试通过、把 Runtime 跑起来做过端到端冒烟**——部署 → 运行 → 杀进程 → 重启恢复 → 续跑；还没在 Windows 上、没接真实设备跑过）：`.mcp` 存档编译成不可变的 `FlowDefinition`（带校验），每种节点一个执行器（从旧引擎逐个移植），倒计时 / 等稳定 / 条件确认改成 Runtime 计时的交互请求，出错策略（中止 / 重试 / 跳过继续 / 请人决定），暂停 / 继续 / 停止，检查点和重启恢复（不自动续跑，等人选；等待节点续跑时只等剩下的时间），部署的存档重启后自动恢复。
   - 和旧引擎有意不同的地方（都写在代码注释里）：编译时就报错的情况（不认识的节点类型、比较符、设备 / 命令不存在）旧引擎会跳过或当成条件不成立；枚举属性存成数字的按枚举顺序认（旧引擎会把等待单位的数字当成秒）；If 也认 `==`、`>` 这类符号；`WaitIf` 按等待节点执行；WaitAny 先结束的分支出错时按出错处理（旧引擎丢掉了）；后台分支（不等待的并行、后台循环）里没被出错策略接住的错立即中止整个流程（旧引擎要么等主流程结束才报，要么只记日志）；结束节点会打断其它分支里的等待；交互里点「停止」和接口停止一样会让设备停下；出错中止时流程用到的设备进入安全态。
   - 检查点：节点开始 / 结束时写（合并太快的变化）；设备命令发出前和做完后**同步落盘**，做完的命令记成「已做完」，续跑时无论选哪种都不会重发（加料不会加两次）。还在执行时断电的命令，「从中断的节点续跑」会重发、「从下一个节点续跑」会跳过——由人看现场决定。
   - 保留的旧行为：一个分支在等待（倒计时、等稳定、条件确认）时，其它前台分支在节点之间停住（`Flows:PauseOtherBranchesDuringWaits`，默认开）；暂停时倒计时照走，只是不调度下一个节点。
   - 还没做的：自定义变量从 MySQL 读（先用 `Flows:Variables` 或启动参数）、控制权和权限（4.5、4.10）、报警（4.6，现在出错只进日志和运行状态）、和旧引擎的对比测试、DOE 的停留时间动态等待（参数覆盖已支持 `节点ID.WaitTime`）。
6. 界面（第一批）：登录、我的项目、工艺画布、流程运行四页，从画板 `Helm-Login`、`Helm-Projects`、`Helm-MixCanvas`、`Helm-FlowRun`（暂停 / 出错按 `Helm-FlowPause`、`Helm-FlowError`）转出来再接真数据；共用顶栏、和 Runtime 失联时的横幅、SignalR 实时连接（运行状态、节点状态、变量、交互请求、设备状态、Tag 实时值）。**在 Mac 上连着模拟设备的 Runtime 实际点过**：登录 → 我的项目 → 打开 → 工艺画布（实时读数）→ 开始 → 流程运行（倒计时卡片、循环第几遍、变量）→ 做完。
   - Runtime 补了项目存储（上面的 projects 接口）。
   - 做不到的地方都写明了，没有编数字：还没有账号系统（登录不校验密码，页面上写着）；收藏 / 共享 / 模板 / 回收站、画布编辑（拖设备、画管道、撤销）、泳道视图、跳过这一步、运行记录、报警上下限都还没做（按钮灰着，提示「还没做」）（运行记录、运行页刷新后看之前的步骤后来做了，见下面「数据记录和历史实验」）；示例流程用的模拟反应器没有能画曲线的读数。
   - HTLAB 字标是临时拼的（设计稿里的原图不在仓库里），拿到原图替换 `web/public/design/logo-htlab.svg`。
   - 流程设计器（`#/flow/<项目>`，画板 `Helm-Flow`、`Helm-FlowList` 和各节点的属性面板 `Helm-Gn*` / `Helm-Lg*` / `Helm-DvFlow`）：左边指令库（画布上每台设备的命令 + 逻辑 + 通用），中间泳道 / 列表两种看法，右边这一步的属性（设备命令按驱动的参数表画，带范围和单位；出错策略）；撤销 / 重做、改完马上检查（和部署同一个编译器）、保存、「模拟跑一遍」（保存 → 部署 → 开始 → 去运行页）。存档的读写都经过 `web/src/flow/archive.ts`，写回去的格式和旧程序一样（读进来再写回去编译结果不变，验证过）。
     - Runtime 加了 `GET device-types/{类型}/commands`（命令和参数表）、`POST flows/validate`（只校验不部署）。新设计器写的「等到条件成立」带 `WaitMode`，没填条件时编译报错（旧存档不受影响）。
     - 没做的：时间线视图、拖放（用「选一步 → 往这里加」代替）、记一笔 / 发通知（Runtime 没有这两种步骤）、条件的「且 / 或」、超时后走别的路、读数旧了怎么办、每步最多做多久——Runtime 不支持的属性都灰着写「还没做」，没有假装能用。
   - 画布编辑（`#/canvas/<项目>`，画板 `Helm-Brand` + `Helm-MixCanvas`）：从设备库拖设备进来、拖动（对齐 10 格）、方向键微调、直管 / 弯管 / Z 形管道（拖进来、转 90°、拖末端改长度）、选中删除（流程里用到的设备删之前会问）、改显示名、撤销 / 重做、保存、新建、另存为（副本换新的项目 Id）；「开启」会先保存、按需要部署再开始。存档的读写经过 `web/src/canvas/archive.ts`，设备 ID（GUID）和显示名「驱动名#序号」的规则和旧程序一样。没部署的项目不显示读数；部署着的项目里刚加、还没部署的设备写「还没部署」。
     - 没做的：三通（存档格式里没有）、工艺区、管道里有没有在流（Runtime 不知道，管道只画位置）。
     - 顺手修了：重新部署后画布读数要刷新页面才出来（画布页的 Tag 名单取自设备列表的旧快照，现在以实时推送为准；实时连接在设备重新部署后也会重新订阅）。
   - 设备面板（工艺画布上双击设备画，或选中后点「打开设备面板」；画板 `Helm-DevShow` / `DevDebug` / `DevConn` / `DevScreen` / `StyleLib` / `Curve`）：
     - 画布上显示：选哪些读数上画布、主读数、8 种排法，带实时预览；存进项目（旧存档的 `DeviceMonitoringSelections` + 新加的 `DeviceDisplayOptions`），画布按它显示。
     - 调试：手动发一条命令，看返回；最近发过的命令（Runtime 每台设备记 30 条，日志里记谁发的）；连接 / 断开。**流程在用这台设备时不让发**（控制权还没做，这是最低限度的保护）。
     - 连接设置：按驱动的配置参数表画（串口号、波特率、站号、通信方式……），存进项目里这台设备的 `Parameters`；部署着且没在跑时可以「保存并重新部署」，否则下次部署时生效；列出这台电脑上的串口和谁在用。
     - 设备屏幕：通用版，列全部实时读数、活跃状态、上次出错；按驱动做的专用屏幕还没做。
     - 点画布上的读数弹出这一路的曲线（10 min / 30 min / 2 h / 今天）。
     - Runtime 加了 `POST devices/{id}/commands/{name}`、`GET devices/{id}/commands/history`、`GET device-types/{类型}/parameters`、`GET devices/{id}/parameters`、`GET system/serial-ports`。
     - 没做的：报警上下限和超限（Runtime 还没有报警）、「试一下能不能连上」、曲线的钉住 / 对比、专用设备屏幕。
   - 报警（`#/alarms`，画板 `Helm-Alarm`；每页右下角的铃铛「N 条没确认」）：现在的 / 历史、按级别筛、确认 / 全部确认、屏蔽（必须写原因和时长，到时间自动恢复）/ 提前恢复、详情（实时值、带限值线的曲线、规则、当时在做、今天第几次）、报警规则编辑。
     - Runtime 加了报警管理（`MaxChemical.Runtime.Core/Alarms`，架构 4.6 精简版）：来源是读数超限（规则带死区和延时，读数过期 / 断了时不报也不解除）、设备通讯中断（Faulted）、流程出错；状态按 ISA-18.2；存在 `State/alarms.json`、规则在 `State/alarm-rules.json`（MySQL 接上以后改存表）；接口 `GET alarms/active | history`、`POST alarms/{id}/ack | shelve | unshelve`、`POST alarms/ack-all`、`GET | PUT alarms/rules`，SignalR 推 `AlarmChanged`。
     - 和架构文档不一样：级别按设计稿分三级（严重 / 警告 / 提示），架构写的是四级。
     - 没做的：现场蜂鸣器 / 消音（没有这个硬件接口）、软联锁和「自动做了什么」、屏蔽要权限（还没有权限）。报警只是监控层的提醒，不能代替 PLC / SIS 的硬联锁。
   - 控制权（架构 4.5；画板 `Helm-FlowRemote` / `CtrlAsk` / `CtrlWait` / `CtrlGrant` / `CtrlDeny` / `CtrlDenied` / `CtrlTimeout` / `CtrlOn` / `CtrlField` / `CtrlTaken` / `CtrlLost`）：同一时间只有一处能操作。本机（现场工作站）默认能操作；从别的电脑打开是「远程 · 只能看」，要操作先「申请控制」（想做什么：暂停 · 接着跑 / 回复等待和确认 / 停止整个流程；要多久：15 min / 30 min / 1 h / 到流程结束；为什么），现场 60 s 内同意或不同意（写理由），包含「停止整个流程」要同意两次。远程拿着控制时只能做申请过的事，现场按钮都锁着但随时能「收回控制」；远程可以「交回控制」；到时间、流程结束（选了「到流程结束」）、远程断线超过 20 s 都自动交回现场。急停不需要控制权。
     - Runtime 加了 `MaxChemical.Runtime.Core/Control`：接口 `GET control | control/me`、`POST control/ask | cancel | requests/{id}/grant | requests/{id}/deny | release | take-back`，SignalR 推 `ControlChanged`；所有写接口过一道检查，没有控制权回 403 和一句人话。远程控制默认关着（`appsettings.json` 的 `Control:AllowRemote`）。
     - 界面上所有写操作按控制权灰掉并加锁，鼠标移上去写原因（开始 / 暂停 / 停止、回复等待、设备调试和连接、确认 / 屏蔽报警要有控制权；保存项目、连接设置、报警规则只有现场能做）。
     - 和设计稿不一样 / 没做的：画板上的「跳过步骤」换成了「回复等待和确认」（Runtime 只有这三种）；同意时不能改时长；没有「多久后才能再申请」；分机号、电脑名、延迟、这段时间做了什么都没有数据，没画；远程只显示 IP。还没有登录和权限，用户名是登录页填的名字，不是真的身份验证。
   - 账号、权限和审计（架构 4.10；画板 `Helm-Login` / `Users` / `UserAdd` / `UserRole` / `UserReset` / `UserOff` / `UserMenu` / `Lock` / `SignStop` / `Audit`）：
     - 登录：工号 + 密码（PBKDF2-SHA256 加盐；JWT 凭证，Runtime 记着每次登录，退出、停用、重设密码时马上作废）。还没有账号时，只能在现场工作站建第一个管理员；不预置任何账号。一次性密码登录后必须先改密码。输错 5 次锁 5 分钟。远程登录要账号开了「办公室电脑能用」。
     - 四种角色：只能看、操作员、工艺员、管理员；能做什么由 Runtime 的权限表决定（`GET auth/permissions`，「用户和权限」页照它画），和控制权一起检查，界面上不能做的按钮锁着、写原因。
     - 签名：签名密码和登录密码分开，第一次签名时自己设；输错 3 次锁 5 分钟。要签名的：停止整个流程（含等待里选停止）、改报警规则、所有账号管理。签名人、意思（执行 / 审核 / 批准）、原因都记进审计。急停不用登录、不用签名（远程要登录）。
     - 账号菜单：锁屏（10 min 没人动自动锁，流程照跑，锁着只能看）、换一个人、改登录密码、改签名密码、退出登录。
     - 用户和权限（管理员）：加人（一次性密码只显示一次）、改资料、改角色（可以临时，到时间自动改回）、重设密码、停用（马上或到某天）/ 再启用；不能停用自己，不能停用或降级最后一个管理员。
     - 审计记录（工艺员、管理员能看）：每个写操作都记（被拒绝的也记），系统自己做的事（控制权自动交回、流程出错停下、临时角色到期……）记成「系统」；按月存 `State/audit/*.jsonl`，记录之间做哈希链，页面上能校验整条链、导出带指纹的 CSV。
     - 和设计稿不一样 / 没做的：刷工牌、企业微信提醒、停用时交接他手上的事、改权限表、登录和密码规则设置、「记住我」都没做；「发布新版本流程」「跳过一步」「DOE」「校准」这些 Runtime 还没有的功能不在权限表里；部署归操作员（设计稿的「发布要签名」等流程版本做了再说）；停止时「走关机流程 / 保持现在的样子」没有（Runtime 的停止没有这个选项）；账号存在 `State/users.json`，MySQL 接上以后改存表。
   - 数据记录和历史实验（架构 4.7；画板 `Helm-History` / `Helm-ReportExport`）：
     - Runtime 加了 `MaxChemical.Runtime.Core/History`：每一次运行（开始时一条、状态每变一次覆盖）、每一步（做完写一条，循环里每遍、每次重试各一条，带设置的参数和设备输出）、变量每次变化、运行期间的报警、运行期间的设备数值读数（从 Tag Store 采样，替代旧程序的 `AutoCollectService`：变化超过 1 % 至少隔 2 s、不变也每 5 s 记一笔，只记 Good / 模拟的值）。
     - 写库：`appsettings.json` 的 `History:MySql` 填连接串就写 MySQL，用旧程序的四张表（`experiment_records` / `experiment_node_records` / `experiment_device_data` / `experiment_variables`），缺的列自动补上（只加不改，旧程序照常读），另加 `experiment_alarms`、`experiment_notes`；不填就写本机 SQLite（`State/history.db`），表一样。
     - 写库走有界队列、按批写，流程从不等写库。数据库连不上时先记在本机（`State/history-spool`），报一条「数据记录写不进数据库」的警告，每 30 s 试一次，连上后按顺序补写，警告自动恢复。队列满了只丢读数（记个数），运行 / 步骤记录直接记本机。数据库能连上、但某条记录本身写不进去（太长、对不上）的，挪到 `State/history-spool/bad` 并报警，要人看一下。关闭 Runtime 时正在写的那批会写完或记到本机。Runtime 重启后续跑的，重启前的步骤在后台读回来，不在流程线程上读库。实测：把 MySQL 指向连不上的地址，流程照常跑完，记录记在本机；换回能写的库后补写进去了。
     - 接口：`GET experiments`（按时间、流程、结果、谁开始的、搜索）、`experiments/facets`、`experiments/{id}`、`experiments/{id}/operations`（审计里这次运行的操作）、`experiments/{id}/series`、`runs/{id}/nodes`、`runs/{id}/nodes/latest`、`history/status`；`POST experiments/{id}/notes`（补备注，操作员以上）、`experiments/{id}/report`（导出报告，记审计，带校验码）。
     - 运行页刷新 / 重连后，之前做过的步骤从记录里读回来；曲线面板的「这次运行的记录」、我的项目菜单里的「看运行记录」都能点了。
     - 历史实验页（`#/history`）：按天列出每一次运行（今天 / 最近 7 天 / 30 天 / 这个月 / 上个月 / 全部 / 日历选一段，按流程、结果、人筛，搜索），右边看一次的概要（带阶段的曲线、参数、结果、用到的设备、操作记录、备注）、步骤、曲线（按单位分图）、变量、操作记录、报警；补备注；照这次的参数再跑（现在部署的是同一个项目时能点；这次之后重新部署过会提醒，参数对不上的 Runtime 会拒绝开始）。
     - 导出报告：Excel 由 Runtime 生成（概要、参数、步骤、变量、曲线、报警、操作和审计、原始数据）；PDF 由界面排成 A4、用浏览器打印存成 PDF。两种都带校验码（报告内容算 SHA-256，Excel 的原始数据页不算在内），导出连同校验码记进审计：拿到一份报告可以到审计里查这个校验码是不是导出过的。报告本身不另存。
     - 报警和账号这次没有迁到 MySQL：账号要在数据库断了的时候也能登录、急停、停止，不能依赖数据库；报警管理也要在数据库断了时照常报（「数据库断了」本身就是一条报警）。报警中心的历史有上限（500 条），所以运行期间的报警跟着运行记录另存一份进 `experiment_alarms`，不会丢。
     - 和设计稿不一样 / 没做的：收率、选择性、纯度这类结果没有地方填（DOE 还没做），列表右边显示的是做了几步；「DOE 第几轮第几次」「手动 / 队列」没有数据，不显示；批量导出、报告签名（执行和审核）、英文报告、给客户的模板、数据保留到哪年都没做（灰着）；原始数据是运行期间每 2–5 s 一笔，不是设计稿写的每 1 s；概要里的曲线是记的笔数最多的那一路，没有限值红线。**MySQL 这条路还没连真的 MySQL 跑过**（这台 Mac 上没有 MySQL），只用 SQLite 测过同一套 SQL，第一次接 MySQL 时要看一下 Runtime 日志。数据库账号要有建表和 `ALTER TABLE` 的权限（第一次会给旧表补列）；旧程序建的表时间列不带毫秒，MySQL 会四舍五入到秒。（「和另一次对比」「在数据页打开」后来随数据页做了。）
   - 数据页（画板 `Helm-Data` / `Helm-DataCompare`）：
     - 看的是运行期间记下的读数和变量（就是历史实验那一套记录），不是设备现在的读数。`#/data?run=<运行编号>&f=<字段,…>` 一次运行，`#/data?compare=<编号,编号>` 几次对比（最多 4 次）；什么都不带就看在跑的那次，没有在跑的看最近一次。勾的字段写在地址里，刷新、发给别人都还在。
     - 一起看：左边按设备列这次记下的字段（运行用到、但没记下读数的设备灰着；在跑时设备断了写「通讯中断」）和能当数画的流程变量（数字、真假），可以搜；右边同一台设备、同一单位放一格，时间轴对齐，第一格上面是阶段带（循环按第几遍切开），鼠标移到哪每格都标出那一刻的值（读数按线上的直线取，变量按上一笔）、旁边小卡带那几秒里变量的变化；报警规则里的上下限画成红虚线。10 min / 30 min / 2 h / 全程，按住拖一段放大；把左边的字段拖到另一格可以并格（单位一样才行，不一样会说为什么）。在跑的那次可以「实时」跟着走（每 2 s 从库里取新记的），暂停或「回看」就停在那一刻。
     - 存过的组合：一组字段存在 Runtime 的 `State/data-views.json`，大家共用、换电脑也有（同名再存就是改这一组，最多 50 组、每组 32 个字段）；存、删都记审计。别人存的组合只有工艺员、管理员能改、能删（同名的操作员存不上，会说是谁存的）。
     - 对比：最多 4 次叠在一起（A 实线、B 虚线、C 点线、D 点划线），横轴是开始后过了多久；「按阶段对齐」时按顺序配对同一步（同一节点、同一遍），每一步按 A 的时长伸缩，配不上的（不同流程）只能从开始算。鼠标处显示每次的值、两次时还有 A − B，和每次那一刻在哪一步。左边列出运行时覆盖的参数哪里不一样，再说一句是不是同一版流程。
     - 导出 CSV：Runtime 导出勾的字段全部记下的点（不抽稀），UTF-8 带 BOM，Excel 直接打开；一次运行每行一个时刻、每个字段一列，几次对比每行一个点带「开始后多少秒」；记审计。读数按单精度写（设备给的是单精度数）。一次最多 50 万个点，再多会让人少选几个字段或少比几次。
     - 不编数：读数两笔之间隔了 15 s 以上（运行期间每路最多 5 s 记一笔，断了、过期的不记）就当作那段没有数，线断开、鼠标处不给值。报警上下限只有现在的一份规则：看已经结束的运行时写成「现在的上限」，也不按它把值标红。
     - 历史实验页的「和另一次对比」「在数据页打开」、工艺画布读数曲线里的「在数据页看」都能点了。
     - 接口：`GET experiments/{id}/series` 加了 `from` / `to`（只取一段，两头各多带一笔好把线画到边上）；`GET/POST data/views`、`DELETE data/views/{id}`、`POST data/export`（登录了就能用，观察员也能导出）。
     - 和设计稿不一样 / 没做的：设计稿写「每 1 s 更新」，这里是每 2 s 从库里取（库里每路 2–5 s 才记一笔）；默认是同一台设备同一单位一格（设计稿说「同一单位放一格」，但画的也是按设备分的），拖过去才并格；并格不记在地址里，刷新后回到默认分格；设计稿上的「设定」虚线（炉温设定值）只有设备把设定值当读数报上来时才有，不单独画；没有运行的时候数据页没有东西可看（只看运行期间记下的）。
   - 手动暂停和投放到大屏（画板 `Helm-PauseAsk` / `Helm-PauseManual` / `Helm-BigScreen`）：
     - 点「暂停」弹出小卡：什么时候停、停着的时候设备怎么样、为什么停（选填，记审计，也在这次运行的操作记录里）。设备可以「保持现在的样子」（泵照常打、炉子照常保温，流程只是不往下走）或者「都停下来」（有活跃状态的设备暂停正在做的，接着跑时恢复，和以前的暂停一样）。右边一栏底下的「做完这一步就暂停」也打开这张卡。
     - Runtime：`POST runs/{id}/pause` 正文选填 `{ keepDevices, reason }`（不带正文和以前一样）；运行状态里多了 `pause`（谁、什么时候、在哪、为什么、设备怎么样、是不是人点的），刷新页面也看得到停了多久；暂停着的时候 `POST runs/{id}/pause-reason` 补一句为什么（和暂停同样的权限和控制权，记审计）。出错后自动停下等人处理的也记 `pause`（不是人点的）。
     - 暂停中右边一栏（画板 Helm-PauseManual）：谁停的、停下的时间、停了多久、为什么（可以补、可以改）、现在各台设备在做什么（选了保持还是暂停）、接着跑从哪开始、「不会自己接着跑」，底下「停掉整个流程」。
     - 投放到大屏：顶栏的投屏按钮在新窗口打开 `#/screen`（拖到大屏上按 F11 全屏），只显示不能操作：上面是流程、状态、现在第几步、第几遍、进度、用了多久、时钟和在线台数；中间是部署着的项目的工艺画布（实时读数，点不了）；右边「需要注意」列没结束、没屏蔽的报警和断了的设备，第一条有读数的报警画最近 30 min 曲线（超限的那段是红的）；下面是步骤条（放大到铺满）。大屏窗口要另外登录（不沿用这台的登录，建议用「观察员」账号），用的是另一个终端号（大屏一直开着，也不会让 Runtime 以为这台的操作窗口还在、交不回控制）；观察员登录的大屏不自动锁屏，别的账号照常锁。大数字是现在的读数（读不到时写「报警时的值」），超上限 / 低于下限按报警规则的方向说。
     - 和设计稿不一样 / 没做的：「现在就停」（这一步做到一半中断、接着跑时从头再做）灰着——Runtime 只能在两步之间停，正在做的这一步会做完（等待的倒计时也照走，和旧程序一样）；「都停下来」不会说「接着跑前要重新升温约 20 min」这种话（不知道）；「停超过 30 min 提醒某人」没做（没有通知），只写不会自己接着跑；「预计做完」没有（Runtime 不估算剩下的时间），大屏和运行页都不显示；暂停不在曲线上画一段「暂停」；暂停卡默认选「保持现在的样子」（照设计稿），以前的暂停是让设备暂停正在做的；工艺画布页上的暂停按钮还是直接暂停（设备暂停正在做的），没有弹这张卡。
   - 设置（画板 `Helm-SetGeneral` / `SetNotify` / `SetData` / `SetDrivers` / `SetAbout`）：从头像菜单的「设置」进（`#/settings/<分页>`）。通用、通知登录了就能看；数据和备份、设备驱动、关于里有数据目录、插件目录、系统版本，只有管理员能看。改设置要管理员、而且只能在现场工作站改（比如把自动锁屏改成不锁，不能远程改）；备份、导出诊断信息要管理员。权限表里新加「设置」一行。都记审计。
     - 通用：能改的存在 Runtime 的 `State/settings.json`，所有终端都跟着变——时间 24 / 12 小时（用 `clock()` 显示的时间都跟着变，别的终端最多 1 min 后跟上；曲线横轴、大屏时钟、历史页的日期时间还是 24 小时）、这台工作站的名字（登录页、关于里显示）、没人动自动锁屏（5 / 10 / 30 min / 不锁，原来固定 10 min；头像菜单里那行「改」也通到这里）。界面语言只有中文、日期写法固定、单位换算和小数位没做（灰着写还没做）；时区跟着电脑；现场 / 远程按连接自动判断，只显示。
     - 通知：Runtime 还没有发通知的功能，整页照画板摆出来、全部灰着，不填假的人名和「连着」。
     - 数据和备份：数据目录所在的硬盘多大、剩多少，运行记录库、审计、项目、没写进库的记录、账号报警设置等、日志、备份各占多少（存 MySQL 时写「不占这台电脑的硬盘」）；各种数据实际存多久（照代码里的规则写，改保留多久没做）。「现在备份一次」把 State（不含会话、签凭证的钥匙——按配的路径认——和开发机测试账号；账号文件里有密码的哈希，备份文件要放在别人拿不到的地方；配在 State 外面的账号文件、审计文件夹也带上）、项目、本机运行记录库（用 SQLite 在线备份，写库照常）打成 `Backups/helm-backup-时间.zip`，留最近 30 份；运行记录存 MySQL 时不备份它、写明用数据库自己的备份。自动备份、从备份恢复没做（灰着）。
     - 设备驱动：插件目录里加载上的驱动（一个插件一行：版本、厂家、管哪些设备、配了几台几台连着），没加载上的插件和原因。装 / 更新 / 停用驱动没做（现在是放文件进插件目录再重启 Runtime）。
     - 关于：版本、构建日期、.NET 和系统、这次启动的时间、用到的开源组件（照项目文件里引用的版本）；「导出诊断信息」打包最近 7 天的 Runtime 日志（最多 100 MB）和版本、驱动、设置（不含运行记录库、账号和审计文件；日志里会有步骤名和出错信息），记审计。许可、检查更新没做（这一版不检查许可）。
     - 和设计稿不一样：设计稿的「实时读数存 90 天」「备份到 NAS」「还够用约 2 年」「许可到期」「驱动有新版本」这些 Runtime 没有的，不显示或灰着；设计稿把设置放在头像菜单里，顶栏的「工具」还是灰着。
   - 流程审核和版本（画板 `Helm-FlowSubmit` / `FlowPublish` / `FlowReturned` / `FlowReply` / `FlowDiff`）：
     - 项目文件是草稿。流程设计器头下面多了一条「版本」条：还没发布过 / vN 已发布 / 草稿改了几处 / 在等谁审核 / 被退回，和能做的事（提交审核、去审核、撤回、看意见、版本对比）。
     - 提交审核（工艺员以上，只能在现场，要签名「我执行」）：和上一个发布的版本自动比出改了哪几处（加了、删了、挪了、参数改了、流程设置、工艺画布），每处写一句为什么，选交给谁（只列能批准发布的人）或谁有空谁审；草稿检查没过不能提交。提交以后存一份提交时的存档，草稿锁住（保存、删项目都会被拒，说明为什么），直到审完或撤回。
     - 审核（新权限「审核发布」，管理员，要签名，不能审核自己提交的；指定了人就只能那个人审）：批准就把提交时的那份存成 vN（`Projects/.versions/<项目>/vN.mcp`），改动清单和两人的签名写进审计；退回要写为什么、一处一处给同意 / 要改和意见，也签名，草稿解锁。
     - 被退回：一处一处看意见，「定位到第 N 步」跳到那一步；回复（不用签名，记进这次审核的来回）；改好了再提交（之前写的为什么、审核人的意见跟着同一处改动）；「不要 vN 了」把草稿换回最新发布的版本。
     - 版本对比（`#/flowdiff/<项目>`）：左边旧、右边新，一步一步对，改了的标颜色，右边是改动和为什么，点一处跳过去；两边可以选任意发布过的版本、提交的那份、草稿。
     - 部署：发布过的项目部署最新发布的版本（流程版本写成 `vN+部署次数`，重启后也这么叫），草稿里的改动发布以后才会跑；没发布过的项目照旧部署草稿。流程设计器里的「跑一遍」跑的是正在改的草稿（试跑），只有 Runtime 在模拟模式时允许，连实际设备时只跑发布过的版本。版本记录里有、存档却丢了的，部署直接报错，不会悄悄退回去用草稿。我的项目卡片上写着发布到第几版、在等谁审核 / 被谁退回。
     - 删项目时版本记录跟着进回收站；新建同名项目不会接上旧项目的版本。放弃被退回的改动只有提交的人或管理员能做。
     - 权限判断不分大小写（以前 `/Audit` 这样换个大小写就能绕过权限，现在一律按小写判断），审核的几个接口自己也再查一遍权限。
     - 没管住的地方：`POST /deployment`（直接传存档部署，给开发和旧接口用）和没发布过的项目不经过审核。
     - 和设计稿不一样 / 没做的：通知没做（交给的人要打开这个项目、或在我的项目卡片上看到）；「模拟跑了一遍」的记录没做（只显示草稿检查结果）；「用到这一版的 DOE」没有（DOE 还没做）；导出对比、预计时长变化没做。
   - 联锁（画板 `Helm-Interlock` / `InterlockEdit` / `IlBypass` / `IlReset`；工艺画布工具条的「联锁」，`#/interlocks`）：
     - **这是 Runtime 里的软联锁，不是 PLC / SIS 的硬联锁**：Runtime 每 0.5 s 查一遍，Runtime 停了它也就不管了；页面头上写着。真正要命的保护还得靠硬件。
     - 一条联锁 = 一个原因（某台设备某个读数高于 / 低于限值，或这台设备通讯中断）+ 持续多久 + 做什么（哪几台设备进入安全状态、报严重报警、暂停正在跑的流程）+ 怎么复位（条件恢复后自己回到待命，或要人到现场复位）。读数读不到（过期、质量坏、不是数）时既不触发、也不算恢复：触发着的还是触发着，也不让复位——所以读数没了时要靠另一条「通讯中断」联锁。「通讯中断」只认掉线（重连中 / 通讯故障），开机时的正在连接、人手动断开不算。
     - 状态：待命 → 计时 → 已触发 → 恢复了等复位 → 待命；停用的不查。设备进入安全状态走设备宿主的安全态（驱动没有专门安全动作的，停掉它现在开着的状态）；先暂停流程（免得流程马上又把设备打开）、再让设备进安全状态；暂停和手动暂停一样，记成「联锁」暂停，不会自己接着跑；要暂停流程的联锁还触发着时，「接着跑」不让点。动作做到一半出错的（驱动抛错、写盘失败、Runtime 重启），报一条严重报警，10 s 后再做，直到做完。
     - 联锁表存 `State/interlocks.json`（带版本号、谁改的），各条的状态存 `State/interlock-state.json`，Runtime 重启后已触发的还是已触发。改、加、删要管理员、在现场、签名、写原因；已触发的不能删（停用会把触发状态一起解除，停用后就能删）；打开编辑以后别人改过联锁表就不让存；删掉的号不再给新的一条用。
     - 旁路：工艺员以上申请，要第二个人（操作员以上、不是自己、没停用）当场输工号和签名密码批准，写原因，最多 240 min，到时间自动恢复；结束旁路时条件还成立，马上补做动作。
     - 现场复位：操作员以上、只能在现场、签名，三项检查都要勾；条件还没恢复时不让复位。复位不会把设备打开、不会让流程接着跑，这些要人手动做。
     - 试一下：填一个假读数（或假装断了），只算会不会触发，不动设备、不记审计。导出联锁表为 CSV。
     - 接口：`GET/POST interlocks`、`DELETE interlocks/{n}`、`POST interlocks/{n}/bypass | unbypass | reset`、`POST interlocks/test`；触发、恢复、旁路到期、补做动作记成「系统」写进审计。
     - 和设计稿不一样 / 没做的：触发时发通知、刷工牌复位没做；「上次全部测试」没有记录（全部测试没做）；「现在就停」那种中断正在做的一步做不到——暂停只在两步之间生效；因果表只有 Runtime 支持的这几种原因和动作；第二个人的签名密码输错也算在他的输错次数里（和他自己签名一样会锁），这次不改。
   - 下一批：待定。

## 约定

- 界面上的字给做实验的人看：说人话，说会发生什么。颜色、按钮、图标的规矩看设计稿。
- 设备驱动是我们自己写协议、按插件接入的，界面上不做「添加设备」向导，只列已装的驱动插件。
- 联锁在 Runtime 设备层 / PLC 执行，不放在 Bluesky 里。
