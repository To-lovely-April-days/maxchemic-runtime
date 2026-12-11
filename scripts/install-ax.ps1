# 装 DOE 用的 Ax（Meta 的 ax-platform，底下是 BoTorch / PyTorch）：在 services\doe 里建一个 Python 环境、装上锁定的版本。
# 用法（在仓库根目录）：powershell -ExecutionPolicy Bypass -File scripts\install-ax.ps1
# 要联网，要下载约 1 GB，第一次十几分钟到半小时（看网速）。只用做一次；以后更新代码不用重装，除非 requirements.lock 变了再跑一次。
# 装好以后重新启动 Runtime：它在自己上面几层找到 services\doe\.venv 就自己把 Ax 服务带起来，不用改配置。
# 动力学拟合用的也是这个服务。
$ErrorActionPreference = "Stop"
$root = Split-Path -Parent $PSScriptRoot
$doe = Join-Path $root "services\doe"
$venv = Join-Path $doe ".venv"
$py = Join-Path $venv "Scripts\python.exe"

# 1. 找一个 3.11 或更新的 Python
function Find-Python {
    $tries = @(@("py", "-3.11"), @("py", "-3.12"), @("py", "-3.13"), @("python"))
    foreach ($t in $tries) {
        $exe = $t[0]
        $rest = @()
        if ($t.Length -gt 1) { $rest = $t[1..($t.Length - 1)] }
        if (-not (Get-Command $exe -ErrorAction SilentlyContinue)) { continue }
        try {
            $v = & $exe @rest -c "import sys; print('%d.%d' % sys.version_info[:2])" 2>$null
            if ($LASTEXITCODE -eq 0 -and $v -match '^3\.(\d+)$' -and [int]$Matches[1] -ge 11) { return ,@($exe) + $rest }
        } catch { }
    }
    return $null
}

if (-not (Test-Path $py)) {
    $base = Find-Python
    if (-not $base) {
        throw "没找到 Python 3.11 或更新的版本。先装一个：https://www.python.org/downloads/windows/ （装的时候勾上 Add python.exe to PATH），装完重新开一个 PowerShell 再运行这个脚本。"
    }
    Write-Host "== 建 Python 环境：$venv"
    $exe = $base[0]
    $rest = @()
    if ($base.Length -gt 1) { $rest = $base[1..($base.Length - 1)] }
    & $exe @rest -m venv $venv
    if ($LASTEXITCODE -ne 0 -or -not (Test-Path $py)) { throw "建 Python 环境失败" }
}

# 2. 装锁定的版本（Ax 1.3.1、BoTorch 0.18.1、PyTorch 2.15，约 1 GB）
Write-Host "== 装 Ax 和它要的包（约 1 GB，要一会儿）"
& $py -m pip install --upgrade pip
& $py -m pip install -r (Join-Path $doe "requirements.lock")
if ($LASTEXITCODE -ne 0) { throw "装包失败（看上面的报错；多半是网络，重新运行这个脚本会接着装）" }

# 3. 真的导入一次，确认装上了
Write-Host "== 检查"
& $py -c "import warnings; warnings.filterwarnings('ignore'); import ax, botorch, torch; print('Ax', ax.__version__, '/ BoTorch', botorch.__version__, '/ PyTorch', torch.__version__)"
if ($LASTEXITCODE -ne 0) { throw "包装上了但导入不了 Ax（看上面的报错）" }

Write-Host ""
Write-Host "好了。重新启动 Runtime，DOE 的「怎么选下一组」那里会写 Ax 的版本。"
