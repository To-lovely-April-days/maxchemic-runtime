# 在桌面放一个「智能流程控制系统」快捷方式：双击 = scripts\start.ps1（Runtime 没跑就带起来，再开界面窗口）。
# 用法：powershell -ExecutionPolicy Bypass -File scripts\make-shortcut.ps1
$ErrorActionPreference = "Stop"
$root = Split-Path -Parent $PSScriptRoot
$start = Join-Path $PSScriptRoot "start.ps1"
$desktop = [Environment]::GetFolderPath("Desktop")
$lnk = Join-Path $desktop "智能流程控制系统.lnk"

$shell = New-Object -ComObject WScript.Shell
$s = $shell.CreateShortcut($lnk)
$s.TargetPath = "$env:SystemRoot\System32\WindowsPowerShell\v1.0\powershell.exe"
$s.Arguments = "-NoProfile -ExecutionPolicy Bypass -WindowStyle Hidden -File `"$start`""
$s.WorkingDirectory = $root
# 图标：桌面外壳编出来了用它的（软件自己的标志），没有就借 Edge 的
$shellExe = Join-Path $root "shell\target\release\MaxChemic.exe"
if (-not (Test-Path $shellExe)) { $shellExe = Join-Path $root "src\MaxChemical.Shell\bin\Release\net8.0-windows\MaxChemic.exe" }
$edge = @("${env:ProgramFiles(x86)}\Microsoft\Edge\Application\msedge.exe", "$env:ProgramFiles\Microsoft\Edge\Application\msedge.exe") | Where-Object { Test-Path $_ } | Select-Object -First 1
if (Test-Path $shellExe) { $s.IconLocation = "$shellExe,0" } elseif ($edge) { $s.IconLocation = "$edge,0" }
$s.Description = "启动 MaxChemic Runtime 并打开界面"
$s.Save()
Write-Host "桌面上放好了：$lnk"
