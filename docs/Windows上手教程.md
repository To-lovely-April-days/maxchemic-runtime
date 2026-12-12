# 在 Windows 上从拉代码到打开软件

照着一步一步做，第一次大概 20–30 分钟（主要是下载）。下面的命令都在 **PowerShell** 里输（开始菜单搜「PowerShell」）。

整个软件是两部分：

- **Runtime**：后台程序，管设备、跑流程、存记录。它开着，流程才在跑；关掉界面不影响它。
- **界面**：在 Edge 的一个独立窗口里打开（没有地址栏，像桌面程序），地址是 `http://localhost:5080`。

---

## 1. 装要用的软件（每台电脑只装一次）

要 Windows 10 / 11（64 位）。用自带的 `winget` 装最省事，一行一个：

```powershell
winget install --id Git.Git -e
```

```powershell
winget install --id Microsoft.DotNet.SDK.8 -e
```

```powershell
winget install --id OpenJS.NodeJS.LTS -e
```

**新的界面窗口（可以先不装）。** 界面窗口换了一个新的（Windows、Mac、Linux 用同一份，在 `shell` 文件夹），编它要多装两样，加起来要下载几个 GB、编第一次要十来分钟。不装也能用：`build.ps1` 发现没装就接着用旧的那个窗口。新的窗口**还没在 Windows 上试过**，装了以后有哪里不对请截图。

```powershell
winget install --id Rustlang.Rustup -e
```

```powershell
winget install --id Microsoft.VisualStudio.2022.BuildTools -e --override "--passive --wait --add Microsoft.VisualStudio.Workload.VCTools --includeRecommended"
```

装完**关掉 PowerShell 再开一个**（不然找不到刚装的命令），检查一下，三行都能打出版本号就行：

```powershell
git --version
```

```powershell
dotnet --version
```

```powershell
node --version
```

`dotnet` 要 8.x，`node` 要 20 或更新。Edge 是 Windows 自带的，不用装。

> 没有 winget（老的 Windows 10）：到官网下载安装包装也一样——git-scm.com、dotnet.microsoft.com（选 .NET 8 SDK x64）、nodejs.org（选 LTS）。

---

## 2. 拉代码

找一个放代码的地方，比如 `D:\MaxChemic`：

```powershell
cd D:\
```

```powershell
git clone https://github.com/To-lovely-April-days/maxchemic-runtime.git MaxChemic
```

```powershell
cd D:\MaxChemic
```

仓库是私有的话，第一次会弹出 GitHub 登录，用有权限的账号登录。

---

## 3. 编译

在仓库目录（`D:\MaxChemic`）里：

```powershell
powershell -ExecutionPolicy Bypass -File scripts\build.ps1
```

它会：生成解决方案 → 编译 Runtime 和全部设备驱动 → 下载界面用的包、打包界面。第一次要联网下载，几分钟；最后看到「好了。程序在：…\bin\Release\net8.0-windows」就成了。

程序和它的数据都在 `src\MaxChemical.Runtime\bin\Release\net8.0-windows` 这个文件夹里（下面简称**程序文件夹**）。

---

## 4. 启动

```powershell
powershell -ExecutionPolicy Bypass -File scripts\start.ps1
```

- Runtime 没在跑就把它带起来（任务栏上多一个最小化的黑窗口，那就是 Runtime，**别关它**），等它好了，自动打开界面窗口（桌面外壳 `MaxChemic.exe`：自己的标题栏和图标）。
- Runtime 已经在跑，就只开界面窗口。
- 想用平常的浏览器开：后面加 `-Browser`；桌面外壳打不开时用 Edge 的应用窗口：加 `-Edge`；只启动 Runtime 不开界面：加 `-NoUi`。
- 界面窗口里右上角第一个按钮是「重新加载界面」。窗口提示没装 WebView2 时：Windows 11 自带；老一点的 Windows 10 到微软官网搜「WebView2 Runtime」装常青版，或者先用 `-Edge` / `-Browser`。

### 第一次打开

一个账号都没有时，登录页会让你**建第一个管理员**（姓名、工号、密码两遍）。这一步只能在 Runtime 这台电脑上做，建好直接登录。别的人的账号由管理员在右上角头像 →「用户和权限」里加。

第一次进来「我的项目」是空的，可以用页面上的「也可以从示例开始」，用两个示例项目（全是模拟设备，能直接跑）先看看。

---

## 5. 桌面快捷方式（像桌面程序一样双击打开）

```powershell
powershell -ExecutionPolicy Bypass -File scripts\make-shortcut.ps1
```

桌面上会多一个「智能流程控制系统」，双击 = 第 4 步的 `start.ps1`。

---

## 6. 关掉

- 关界面窗口：只是不看了，**流程照常跑**。
- 关 Runtime：在任务栏找到那个黑窗口，按 `Ctrl + C`（或者直接关掉）。有流程在跑时它会先让设备进安全状态再退出；下次启动会问从哪接着跑。

---

## 7. 接真的设备

默认是**模拟模式**（不连真设备，所有设备都是假的数）。接真设备时，在**程序文件夹**里新建一个文件 `appsettings.Production.json`，写：

```json
{
  "Devices": { "Simulation": false }
}
```

存好，关掉 Runtime 再启动。以后重新编译不会覆盖这个文件。

- 串口设备：先在 Windows「设备管理器」里看好 COM 口号，再在工艺画布里点设备 → 连接设置里选。
- 网口（Modbus TCP）设备：电脑和设备要在同一个网段，能 `ping` 通。
- 想让别的电脑远程看：在同一个文件里加 `"Control": { "AllowRemote": true }`，并且 Windows 防火墙放行 5080 端口；远程只能看和做申请过的事，第一个管理员、联锁、急停复位这些只能在这台电脑上做。

---

## 8. 拉了新代码以后

先关掉 Runtime（第 6 步），然后：

```powershell
cd D:\MaxChemic
```

```powershell
git pull
```

```powershell
powershell -ExecutionPolicy Bypass -File scripts\build.ps1
```

再启动。账号、项目、运行记录、设置都在程序文件夹的 `State`、`Projects` 里，重新编译不会动它们。

---

## 9. 可选：DOE 的建议服务（Ax）

不用 DOE 可以跳过。要用的话装 Python 3.11 和 uv，再装 Ax（大约 1 GB）：

```powershell
winget install --id Python.Python.3.11 -e
```

```powershell
winget install --id astral-sh.uv -e
```

关掉 PowerShell 再开一个，然后：

```powershell
cd D:\MaxChemic\services\doe
```

```powershell
uv venv --python 3.11 .venv
```

```powershell
uv pip install --python .venv\Scripts\python.exe -r requirements.lock
```

Runtime 启动时会自己找到 `services\doe\.venv` 并把它带起来。

---

## 10. 数据在哪、怎么备份

都在**程序文件夹**里：

| 文件夹 | 里面是 |
|---|---|
| `State` | 账号、报警、联锁、队列、样品、设置、运行记录库（`history.db`）、审计 |
| `Projects` | 项目（工艺画布和流程，`.mcp`） |
| `Logs` | Runtime 的日志（出问题先看这里最新的一个） |
| `Backups` | 右上角头像 →「设置」→「数据和备份」里做的备份 |

换电脑时把 `State` 和 `Projects` 两个文件夹整个拷过去就行（先关 Runtime）。

---

## 11. 出问题时

| 看到什么 | 怎么办 |
|---|---|
| 「无法加载文件 …ps1，因为在此系统上禁止运行脚本」 | 命令里要带 `-ExecutionPolicy Bypass`，照上面原样复制 |
| `dotnet`、`npm` 找不到 | 装完软件没重开 PowerShell；关掉再开一个 |
| `start.ps1` 说「Runtime 60 s 没起来」 | 看程序文件夹 `Logs` 里最新的日志；常见是 5080 端口被别的程序占了（`netstat -ano \| findstr 5080` 看是谁） |
| 打开是一行字「界面还没打包进来」 | `build.ps1` 的打包界面那步没成功，重新跑一遍看报什么错 |
| 「工艺设计」里左边没有设备可拖 | 驱动没编译进来：要跑 `build.ps1`（编译整个解决方案），只编译 Runtime 不会带驱动 |
| 报警了但电脑没响 | 只有这台电脑（现场工作站）上开着界面时才响；用平常的浏览器开的，要先在页面上点一下才允许出声 |
| 设备一直连不上 | 确认第 7 步关了模拟模式；串口号、IP 对不对；设备属性 · 连接设置里看报的错 |
