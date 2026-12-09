# 在 Windows 上第一次拉下来后运行：生成 MaxChemic.Runtime.sln，把 src 下所有项目加进去。
# 用法：pwsh scripts/make-sln.ps1
$root = Split-Path -Parent $PSScriptRoot
Set-Location $root
if (-not (Test-Path "MaxChemic.Runtime.sln")) { dotnet new sln -n MaxChemic.Runtime }
Get-ChildItem -Path src -Recurse -Filter *.csproj | ForEach-Object {
    $folder = if ($_.FullName -like "*\src\Devices\*") { "Devices" } else { "" }
    if ($folder) { dotnet sln add $_.FullName --solution-folder $folder } else { dotnet sln add $_.FullName }
}
