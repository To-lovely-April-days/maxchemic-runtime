# 装回路 MPC 用的 do-mpc（Python）：在 services\mpc 里建一个 Python 环境、装上锁定的版本。
# 用法（在仓库根目录）：powershell -ExecutionPolicy Bypass -File scripts\install-mpc.ps1
# 要联网，要下载一百多 MB（装好以后约 400 MB），几分钟。只用做一次；以后更新代码不用重装，除非 services\mpc\requirements.txt 变了再跑一次。
# 装好以后重新启动 Runtime：它在自己上面几层找到 services\mpc\.venv，回路的算法里 MPC 就能选了，不用改配置。
# 没装也不影响别的：回路照样能用 PID，只是 MPC 是灰的。
$ErrorActionPreference = "Stop"
$root = Split-Path -Parent $PSScriptRoot
$mpc = Join-Path $root "services\mpc"
$venv = Join-Path $mpc ".venv"
$py = Join-Path $venv "Scripts\python.exe"

# 1. 找一个 3.9 或更新的 Python（装过 DOE 的 Ax 的机器上已经有 3.11 以上的了）
function Find-Python {
    $tries = @(@("py", "-3.12"), @("py", "-3.11"), @("py", "-3.13"), @("py", "-3.10"), @("py", "-3.9"), @("python"))
    foreach ($t in $tries) {
        $exe = $t[0]
        $rest = @()
        if ($t.Length -gt 1) { $rest = $t[1..($t.Length - 1)] }
        if (-not (Get-Command $exe -ErrorAction SilentlyContinue)) { continue }
        try {
            $v = & $exe @rest -c "import sys; print('%d.%d' % sys.version_info[:2])" 2>$null
            if ($LASTEXITCODE -eq 0 -and $v -match '^3\.(\d+)$' -and [int]$Matches[1] -ge 9) { return ,@($exe) + $rest }
        } catch { }
    }
    return $null
}

if (-not (Test-Path $py)) {
    $base = Find-Python
    if (-not $base) {
        throw "没找到 Python 3.9 或更新的版本。先装一个：https://www.python.org/downloads/windows/ （装的时候勾上 Add python.exe to PATH），装完重新开一个 PowerShell 窗口再运行这个脚本。"
    }
    Write-Host "== 建 Python 环境：$venv"
    $exe = $base[0]
    $rest = @()
    if ($base.Length -gt 1) { $rest = $base[1..($base.Length - 1)] }
    & $exe @rest -m venv $venv
    if ($LASTEXITCODE -ne 0 -or -not (Test-Path $py)) { throw "建 Python 环境失败" }
}

# 2. 装锁定的版本（do-mpc 5.1.2，带进来 CasADi、scipy、numpy、matplotlib、pandas，下载一百多 MB）
Write-Host "== 装 do-mpc 和它要的包（下载一百多 MB，要几分钟）"
& $py -m pip install --upgrade pip
& $py -m pip install -r (Join-Path $mpc "requirements.txt")
if ($LASTEXITCODE -ne 0) { throw "装包失败（看上面的报错；多半是网络，重新运行这个脚本会接着装）" }

# 3. 真的起一次小程序、解几步，确认能用（不只是导入得了）
Write-Host "== 检查：起 MPC 小程序跑一遍"
& $py (Join-Path $mpc "bench.py") --quick
if ($LASTEXITCODE -ne 0) { throw "包装上了，但 MPC 小程序跑不起来（看上面的报错）" }

Write-Host ""
Write-Host "好了。重新启动 Runtime，回路的「算法」里 MPC 就能选了。"
