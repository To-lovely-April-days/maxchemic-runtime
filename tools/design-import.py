#!/usr/bin/env python3
"""把 docs/design/canvas 里的画板转成 web/src/design/*.tsx（外观和设计稿一样），并把画板里的图片换成 web/public/design 下的文件。

用法：python3 tools/design-import.py Helm-Login Helm-Projects ...
转换用 htlab-helm 仓库的 tools/dc2tsx.py（路径用环境变量 DC2TSX 指定，默认 ~/Desktop/Project/htlab-helm/tools/dc2tsx.py）。
生成的文件就是源码：接真数据、接点击都在上面手改；重新转会覆盖，转之前先看清楚。
"""
import os, re, subprocess, sys, tempfile, shutil

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
DC2TSX = os.environ.get("DC2TSX", os.path.expanduser("~/Desktop/Project/htlab-helm/tools/dc2tsx.py"))

# 画板里的图片（设计工具里的 blob）→ web/public/design 下的文件。对应关系从 Helm-Brand 画板的设备名查出来。
BLOBS = {
    "57b2c29ad8cc0f762a5e607462f2cd20": "logo-htlab.svg",       # HTLAB 字标
    "26eec25fe9c1a89e293625d9aaf04036": "robot-arm.jpg",        # 登录页背景
    "cf756d04a4f5553cf4ebe655c8804d93": "plunger-pump.png",     # HT-CFP100 柱塞泵
    "28e497567dacff2d19161ca179efc950": "peristaltic.png",      # YT600-1J 蠕动泵
    "cfdaba3c6fb96abe62cb8427f0a6ffbd": "pump8ch.png",          # 八通道蠕动泵
    "7c87b85ac8ca0c26e14f503b3383ec10": "d-JingRuiPump.png",    # 精睿柱塞泵
    "c99fb603f2f6974543ecd1846af07480": "d-PeristalticPumpSN100CQ.png",
    "d02d2eda462424550ff8ffe7f95bb17a": "d-PeristalticPumpLC.jpg",
    "c2ceb7b6680f7f1cbf6f57a2e04fccfb": "d-SyringePumpC3000.png",
    "a8d0ec29b3ff48d35d4df8793de0f9c7": "sic-reactor.png",      # 碳化硅微反应器
    "74133e1cc795d56bd88223e7c2a73813": "dyn-tube-reactor.png", # 动态管式反应器
    "e36f716b205e5a27b42d31606be3cb5b": "highpreactor.png",     # 高压反应釜
    "884a4f95b07af21159df1635deca100d": "tube-furnace.png",     # 管式高温炉
    "7a83c97c9d3b3728031cfb7d2accc6aa": "feed-2l1g.png",        # 两液一气进料系统
    "52d204226dfbfbe5206343b78fe8b734": "stirrer.png",          # 磁力搅拌器
}

def main(names):
    out = os.path.join(ROOT, "web", "src", "design")
    tmp = tempfile.mkdtemp()
    try:
        subprocess.run([sys.executable, DC2TSX, os.path.join(ROOT, "docs", "design", "canvas"), tmp, *names], check=True)
        for f in os.listdir(tmp):
            s = open(os.path.join(tmp, f), encoding="utf-8").read()
            def blob(m):
                name = BLOBS.get(m.group(1))
                if not name:
                    print(f"  ! {f}: 不认识的图片 {m.group(1)}", file=sys.stderr)
                    return m.group(0)
                return "/design/" + name
            s = re.sub(r"/_blob/([0-9a-f]{32})", blob, s)
            dst = os.path.join(out, f)
            if f == "design.css" and os.path.exists(dst):
                # 多次转换时把类合并起来（按内容去重）
                old = open(dst, encoding="utf-8").read()
                if s.strip() in old:
                    continue
                s = old.rstrip() + "\n" + s
            open(dst, "w", encoding="utf-8").write(s)
            print("  ->", os.path.relpath(dst, ROOT))
    finally:
        shutil.rmtree(tmp)

if __name__ == "__main__":
    main(sys.argv[1:])
