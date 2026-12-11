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

# 2. Runtime 和驱动
Write-Host "== 编译 Runtime 和驱动（Release）"
dotnet build MaxChemic.Runtime.sln -c Release
if ($LASTEXITCODE -ne 0) { throw "dotnet build 失败" }

# 2b. 桌面外壳（自己的标题栏和图标；解决方案是早先生成的话里面没有它，所以单独编一次）
Write-Host "== 编译桌面外壳"
dotnet build src\MaxChemical.Shell\MaxChemical.Shell.csproj -c Release
if ($LASTEXITCODE -ne 0) { throw "桌面外壳编译失败" }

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

Write-Host ""
Write-Host "好了。程序在：$bin"
Write-Host "启动：powershell -ExecutionPolicy Bypass -File scripts\start.ps1"
