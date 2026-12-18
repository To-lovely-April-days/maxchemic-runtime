# 编译 Runtime + 全部驱动 + 界面，放到一个能直接跑的文件夹：src\MaxChemical.Runtime\bin\Release\net8.0-windows
# 用法（在仓库根目录）：powershell -ExecutionPolicy Bypass -File scripts\build.ps1
# 拉了新代码以后再跑一次就行；那个文件夹里的 State（账号、运行记录、设置）、Projects（项目）不会被删。
$ErrorActionPreference = "Stop"
$root = Split-Path -Parent $PSScriptRoot
Set-Location $root

$bin = Join-Path $root "src\MaxChemical.Runtime\bin\Release\net8.0-windows"

# 0. 开着的程序会占着文件，编译时换不掉：
#    界面窗口（MaxChemic.exe）只是个窗口，直接关掉它，编完再开就行；
#    Runtime 可能正在跑流程，不替人关：在跑就停下来说一声。
$shellRunning = Get-Process -Name "MaxChemic" -ErrorAction SilentlyContinue
if ($shellRunning) {
    Write-Host "== 界面窗口开着，先关掉它（流程不受影响）"
    $shellRunning | Stop-Process -Force
    $shellRunning | Wait-Process -Timeout 10 -ErrorAction SilentlyContinue
}
if (Get-Process -Name "MaxChemical.Runtime" -ErrorAction SilentlyContinue) {
    throw "Runtime 还在跑（任务栏上那个黑窗口）。先确认没有流程在跑，在那个窗口按 Ctrl+C 把它停掉，再重新运行这个脚本。"
}

# 1. 解决方案（第一次没有就生成；Runtime 不引用驱动，只有编译整个解决方案才会把驱动拷进 Plugins）
if (-not (Test-Path "MaxChemic.Runtime.sln")) {
    Write-Host "== 生成解决方案"
    & (Join-Path $PSScriptRoot "make-sln.ps1")
}
# 后来新加的驱动不在已有的解决方案里，不补进去就不会被编译，设备库里也就没有它
$inSln = (dotnet sln MaxChemic.Runtime.sln list) -join "`n"
Get-ChildItem -Path src\Devices -Recurse -Filter *.csproj | Where-Object { $inSln -notmatch [regex]::Escape($_.Name) } | ForEach-Object {
    Write-Host "== 新驱动 $($_.BaseName)：加进解决方案"
    dotnet sln MaxChemic.Runtime.sln add $_.FullName --solution-folder Devices
    if ($LASTEXITCODE -ne 0) { throw "把 $($_.Name) 加进解决方案失败" }
}

# 2. Runtime 和驱动
Write-Host "== 编译 Runtime 和驱动（Release）"
dotnet build MaxChemic.Runtime.sln -c Release
if ($LASTEXITCODE -ne 0) { throw "dotnet build 失败" }

# 2b. 桌面外壳。新的在 shell\（Tauri 2，Windows / macOS / Linux 同一份），要这台电脑装了 Rust（rustup）和 VS 的 C++ 生成工具才编得出来；
#     没装、或者编不过，就编旧的那个（src\MaxChemical.Shell，WPF，只有 Windows），start.ps1 会用编出来的那一个（新的优先）。
$newShell = Join-Path $root "shell\target\release\MaxChemic.exe"
$builtNew = $false
if (Get-Command cargo -ErrorAction SilentlyContinue) {
    Write-Host "== 编译桌面外壳（Tauri，第一次要下载依赖，几分钟）"
    cargo build --release --manifest-path shell\Cargo.toml
    if ($LASTEXITCODE -eq 0) { $builtNew = $true } else { Write-Host "新外壳没编过，改用旧的。上面的报错发给开发看。" }
} else {
    Write-Host "== 这台电脑没装 Rust，新外壳（shell\）编不了，用旧的。要用新的：装 rustup（https://rustup.rs）和 Visual Studio 的 C++ 生成工具，再跑一次这个脚本"
}
if (-not $builtNew) {
    if (Test-Path $newShell) { Remove-Item $newShell -Force }   # 留着旧版本的新外壳会被 start.ps1 当成最新的
    Write-Host "== 编译桌面外壳（旧的，WPF）"
    dotnet build src\MaxChemical.Shell\MaxChemical.Shell.csproj -c Release
    if ($LASTEXITCODE -ne 0) { throw "桌面外壳编译失败" }
}

# 3. 界面：打包进程序文件夹的 wwwroot
Write-Host "== 打包界面"
Push-Location web
try {
    npm ci
    if ($LASTEXITCODE -ne 0) { throw "npm ci 失败" }
    npx tsc -b
    if ($LASTEXITCODE -ne 0) { throw "界面类型检查失败" }
    npx vite build --outDir "$bin\wwwroot" --emptyOutDir
    if ($LASTEXITCODE -ne 0) { throw "界面打包失败" }
} finally { Pop-Location }

# 4. DOE 用的 Ax（Python）：不在这里装（要下载约 1 GB），没装就说一声
if (-not (Test-Path (Join-Path $root "services\doe\.venv\Scripts\python.exe"))) {
    Write-Host ""
    Write-Host "注意：DOE 用的 Ax 还没装，DOE 出不了下一组建议，动力学拟合也用不了。"
    Write-Host "要装（联网，约 1 GB，只用做一次）：powershell -ExecutionPolicy Bypass -File scripts\install-ax.ps1"
}

# 5. 回路 MPC 用的 do-mpc（Python）：不在这里装（要下载一百多 MB），没装就说一声
if (-not (Test-Path (Join-Path $root "services\mpc\.venv\Scripts\python.exe"))) {
    Write-Host ""
    Write-Host "注意：回路 MPC 用的 do-mpc 还没装，回路的算法里 MPC 选不了（PID 不受影响）。"
    Write-Host "要装（联网，下载一百多 MB，只用做一次）：powershell -ExecutionPolicy Bypass -File scripts\install-mpc.ps1"
}

Write-Host ""
Write-Host "好了。程序在：$bin"
Write-Host "启动：powershell -ExecutionPolicy Bypass -File scripts\start.ps1"
