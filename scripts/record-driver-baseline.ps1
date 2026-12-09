# 用「重构前」的驱动代码录行为基线，写进当前工作区的 tests/MaxChemical.Devices.Tests/Golden。
# 用法：pwsh scripts/record-driver-baseline.ps1 [-Ref driver-baseline]
#
# 做法：把指定版本检出到一个临时 worktree，在那里用 UPDATE_GOLDEN=1 跑驱动测试，再把录好的基线拷回来。
# 当前工作区的代码不受影响。拷回来以后在当前代码上跑 dotnet test 就是比对。
param(
    [string]$Ref = "driver-baseline"
)
$ErrorActionPreference = "Stop"
$root = Split-Path -Parent $PSScriptRoot
$tmp = Join-Path ([System.IO.Path]::GetTempPath()) ("mc-baseline-" + [guid]::NewGuid().ToString("N").Substring(0, 8))

git -C $root worktree add --detach $tmp $Ref
if ($LASTEXITCODE -ne 0) { throw "检出 $Ref 失败" }
try {
    $env:UPDATE_GOLDEN = "1"
    $env:DRIVER_BENCH_CAP_MS = "5000"   # 录和比对必须用同一个等待上限（DriverRunner 的默认值）
    dotnet test (Join-Path $tmp "tests/MaxChemical.Devices.Tests")
    if ($LASTEXITCODE -ne 0) { throw "在 $Ref 上录基线时测试失败（exit $LASTEXITCODE）" }

    $src = Join-Path $tmp "tests/MaxChemical.Devices.Tests/Golden"
    $dst = Join-Path $root "tests/MaxChemical.Devices.Tests/Golden"
    Get-ChildItem $src -Filter *.txt | Where-Object { $_.Name -notlike "*.actual.txt" } | Copy-Item -Destination $dst -Force
    Write-Host "已从 $Ref 录好基线，拷到 $dst。检查后提交。"
}
finally {
    Remove-Item Env:UPDATE_GOLDEN -ErrorAction SilentlyContinue
    Remove-Item Env:DRIVER_BENCH_CAP_MS -ErrorAction SilentlyContinue
    git -C $root worktree remove --force $tmp
}
