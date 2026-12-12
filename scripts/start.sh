#!/bin/sh
# macOS / Linux：打开桌面外壳。本机的 Runtime 没在跑时外壳会把它带起来；关掉外壳不会停 Runtime。
# 用法：sh scripts/start.sh            看别的电脑上的 Runtime：sh scripts/start.sh --url http://主机:5080
cd "$(dirname "$0")/.."
shell="$PWD/shell/target/release/MaxChemic"
if [ ! -x "$shell" ]; then echo "外壳还没编译：先跑 sh scripts/build.sh"; exit 1; fi
nohup "$shell" --runtime "$PWD/src/MaxChemical.Runtime/bin/Release/net8.0-windows" "$@" >/dev/null 2>&1 &
