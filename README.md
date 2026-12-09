# maxchemic-runtime

新一代 MaxChemic：流程控制和设备管理放进一个独立运行的 Runtime（Windows 服务），界面改成 Web，DOE 和调度交给 Python 服务。旧的 WPF 程序留在 [MaxChemic](https://github.com/To-lovely-April-days/MaxChemic) 仓库里过渡。

## 目录

| 目录 | 是什么 |
|---|---|
| `src/MaxChemical.Runtime` | Runtime 本体：.NET 8 Generic Host，Windows 服务，REST + SignalR，不引用 WPF |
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
dotnet run --project src/MaxChemical.Runtime   # http://localhost:5080/api/v1/status
```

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
3. 设备宿主：设备注册表、通道、监督器、安全态（架构 4.2）。
4. 实时数据中心 Tag Store + SignalR 推送（4.3、4.8.2）。
5. 流程运行时：`.mcp` 存档编译成 `FlowDefinition`，执行器、交互请求、出错策略、检查点（4.4）。
6. 界面按 `docs/design` 的画板一页页做：先登录、我的项目、工艺画布、流程运行。

## 约定

- 界面上的字给做实验的人看：说人话，说会发生什么。颜色、按钮、图标的规矩看设计稿。
- 设备驱动是我们自己写协议、按插件接入的，界面上不做「添加设备」向导，只列已装的驱动插件。
- 联锁在 Runtime 设备层 / PLC 执行，不放在 Bluesky 里。
