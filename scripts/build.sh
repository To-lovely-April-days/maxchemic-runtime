#!/bin/sh
# macOS / Linux：编译 Runtime + 全部驱动 + 界面 + 桌面外壳。Windows 上用 scripts\build.ps1。
# 用法（在仓库根目录）：sh scripts/build.sh
# 要先有：.NET 8 SDK、Node.js 20+、Rust（rustup）。程序放在 src/MaxChemical.Runtime/bin/Release/net8.0-windows
#（文件夹名字是早先留下的，不代表只能在 Windows 上跑）；里面的 State（账号、运行记录、设置）、Projects（项目）不会被删。
set -e
cd "$(dirname "$0")/.."
bin="$PWD/src/MaxChemical.Runtime/bin/Release/net8.0-windows"
# dotnet、cargo 按各自安装程序默认装的位置找一遍（不一定在 PATH 里）
PATH="$PATH:$HOME/.dotnet:$HOME/.cargo/bin:/usr/local/share/dotnet"
export PATH DOTNET_CLI_TELEMETRY_OPTOUT=1
for tool in dotnet node cargo; do
  command -v $tool >/dev/null 2>&1 || { echo "没找到 $tool。要先装：.NET 8 SDK、Node.js 20+、Rust（rustup）。"; exit 1; }
done

if pgrep -f "MaxChemical.Runtime.dll" >/dev/null 2>&1; then
  echo "Runtime 还在跑。先确认没有流程在跑，把它停掉（pkill -f MaxChemical.Runtime.dll，它收到以后会先让设备进安全状态再退出），再重新运行这个脚本。"
  exit 1
fi

echo "== 编译 Runtime（Release）"
dotnet build src/MaxChemical.Runtime/MaxChemical.Runtime.csproj -c Release

echo "== 编译驱动（编完自己拷进 Runtime 的 Plugins）"
for p in src/Devices/*/*.csproj; do
  dotnet build "$p" -c Release --nologo -v q
done

echo "== 打包界面"
(cd web && npm ci && npx tsc -b && npx vite build --outDir "$bin/wwwroot" --emptyOutDir)

echo "== 编译桌面外壳（Tauri，第一次要下载依赖，几分钟）"
cargo build --release --manifest-path shell/Cargo.toml
# macOS：再包成一个能双击的 MaxChemic.app
if [ "$(uname)" = "Darwin" ]; then sh scripts/make-app.sh; fi

if [ ! -x services/mpc/.venv/bin/python ]; then
  echo
  echo "注意：回路 MPC 用的 do-mpc 还没装，回路的算法里 MPC 选不了（PID 不受影响）。"
  echo "要装（联网，下载一百多 MB，只用做一次）：sh scripts/install-mpc.sh"
fi

echo
echo "好了。程序在：$bin"
echo "启动：sh scripts/start.sh"
