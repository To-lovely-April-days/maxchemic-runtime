#!/bin/sh
# 装回路 MPC 用的 do-mpc（Python）：在 services/mpc 里建一个 Python 环境、装上锁定的版本。macOS / Linux 用；Windows 用 install-mpc.ps1。
# 用法（在仓库根目录）：sh scripts/install-mpc.sh
# 要联网，要下载一百多 MB（装好以后约 400 MB），几分钟。只用做一次；services/mpc/requirements.txt 变了再跑一次。
# 装好以后重新启动 Runtime，回路的算法里 MPC 就能选了。没装也不影响别的：回路照样能用 PID。
set -e
root="$(cd "$(dirname "$0")/.." && pwd)"
mpc="$root/services/mpc"
venv="$mpc/.venv"
py="$venv/bin/python"

if [ ! -x "$py" ]; then
  base=""
  for c in python3.12 python3.11 python3.13 python3.10 python3.9 python3; do
    if command -v "$c" >/dev/null 2>&1 && "$c" -c 'import sys; sys.exit(0 if sys.version_info[:2] >= (3, 9) else 1)' 2>/dev/null; then base="$c"; break; fi
  done
  if [ -z "$base" ]; then echo "没找到 Python 3.9 或更新的版本，先装一个。" >&2; exit 1; fi
  echo "== 建 Python 环境：$venv（用 $base）"
  "$base" -m venv "$venv"
fi

echo "== 装 do-mpc 和它要的包（下载一百多 MB，要几分钟）"
"$py" -m pip install --upgrade pip -q
"$py" -m pip install -r "$mpc/requirements.txt"

echo "== 检查：起 MPC 小程序跑一遍"
"$py" "$mpc/bench.py" --quick

echo
echo "好了。重新启动 Runtime，回路的「算法」里 MPC 就能选了。"
