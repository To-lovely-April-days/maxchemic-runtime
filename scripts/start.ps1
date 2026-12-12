# 启动：Runtime 没在跑就在后台把它带起来，等它好了，用 Edge 的应用窗口打开界面（像桌面程序一样，没有地址栏）。
# 用法：powershell -ExecutionPolicy Bypass -File scripts\start.ps1
#   -Browser   用默认浏览器开普通网页
#   -Edge      用 Edge 的应用窗口开（没有自己的标题栏和图标；桌面外壳打不开时用）
#   -NoUi      只启动 Runtime，不开界面
param([switch]$Browser, [switch]$Edge, [switch]$NoUi)
$ErrorActionPreference = "Stop"
$root = Split-Path -Parent $PSScriptRoot
$bin = Join-Path $root "src\MaxChemical.Runtime\bin\Release\net8.0-windows"
$exe = Join-Path $bin "MaxChemical.Runtime.exe"
$url = "http://localhost:5080"

function Test-Up {
    try { Invoke-RestMethod "$url/api/v1/status" -TimeoutSec 2 | Out-Null; return $true } catch { return $false }
}

if (-not (Test-Up)) {
    if (-not (Test-Path $exe)) { throw "没找到 $exe ，先跑 scripts\build.ps1" }
    Write-Host "== 启动 Runtime（日志在 $bin\Logs）"
    # 工作目录放在程序文件夹：界面（wwwroot）、账号和记录（State）、项目（Projects）都在这里
    Start-Process -FilePath $exe -WorkingDirectory $bin -WindowStyle Minimized
    $deadline = (Get-Date).AddSeconds(60)
    while (-not (Test-Up)) {
        if ((Get-Date) -gt $deadline) { throw "Runtime 60 s 没起来，看 $bin\Logs 里最新的日志" }
        Start-Sleep -Milliseconds 500
    }
}
Write-Host "Runtime 在跑：$url"
if ($NoUi) { return }

# 桌面外壳（自己的标题栏和图标）：编出来了就用它。新的（shell\，Tauri）优先，没有就用旧的（WPF）
$shell = Join-Path $root "shell\target\release\MaxChemic.exe"
if (-not (Test-Path $shell)) { $shell = Join-Path $root "src\MaxChemical.Shell\bin\Release\net8.0-windows\MaxChemic.exe" }
if (-not $Browser -and -not $Edge -and (Test-Path $shell)) {
    Start-Process -FilePath $shell -ArgumentList "--runtime", "`"$bin`""
    return
}

$edge = @(
    "${env:ProgramFiles(x86)}\Microsoft\Edge\Application\msedge.exe",
    "$env:ProgramFiles\Microsoft\Edge\Application\msedge.exe"
) | Where-Object { Test-Path $_ } | Select-Object -First 1
if ($Browser -or -not $edge) {
    Start-Process $url
} else {
    # 单独的用户数据目录：和平常上网的 Edge 分开，窗口大小、登录各记各的
    $appData = Join-Path $env:LOCALAPPDATA "MaxChemic\EdgeApp"
    Start-Process -FilePath $edge -ArgumentList "--app=$url", "--user-data-dir=`"$appData`"", "--start-maximized", "--autoplay-policy=no-user-gesture-required"
}
