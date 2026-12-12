"""回路 MPC 小程序的原型验证（设计文档 M0）：把小程序当子进程起起来，对着一个造的「真设备」跑，量每一步解多久。

真设备 = 一阶加滞后，故意和给 MPC 的模型不一样（增益、时间常数各差两成），再加一点噪声——看模型不准时还到不到得了目标。
用法：python bench.py（全部场景）或 python bench.py --quick（安装脚本用的检查）
"""
import json
import math
import os
import random
import statistics
import subprocess
import sys
import time


class Worker:
    def __init__(self):
        started = time.perf_counter()
        self.p = subprocess.Popen([sys.executable, os.path.join(os.path.dirname(__file__), "mpc_worker.py")],
                                  stdin=subprocess.PIPE, stdout=subprocess.PIPE, stderr=subprocess.DEVNULL, text=True)
        self.version = self.ask(op="ping")
        self.start_ms = (time.perf_counter() - started) * 1000

    def ask(self, **r):
        self.p.stdin.write(json.dumps(r) + "\n")
        self.p.stdin.flush()
        a = json.loads(self.p.stdout.readline())
        if not a.get("ok"):
            raise RuntimeError(a.get("error"))
        return a

    def close(self):
        self.p.stdin.close()
        self.p.wait(timeout=5)


def run(w, name, model, plant, period, target_from, target_to, seconds, out_min, out_max, max_step=None, y_max=None, weight="normal", noise=0.0):
    setup = w.ask(op="setup", id=name, model=model, periodSeconds=period, weight=weight, outputMin=out_min, outputMax=out_max,
                  maxStep=max_step, measuredMax=y_max)
    k, tau, delay = plant
    a = math.exp(-period / tau)
    d = int(round(delay / period))
    u = min(max(model["baseOutput"] + (target_from - model["baseMeasured"]) / model["gain"], out_min), out_max)
    y = model["baseMeasured"] + k * (u - model["baseOutput"])
    pipe = [u] * d
    random.seed(1)
    steps = int(seconds / period)
    lead = max(1, steps // 15)
    ys, us, ms, unsolved = [], [], [], 0
    last = u
    for i in range(steps):
        target = target_from if i < lead else target_to
        r = w.ask(op="step", id=name, target=target, measured=y + random.uniform(-noise, noise), lastOutput=last)
        ms.append(r["solveMs"])
        unsolved += 0 if r["solved"] else 1
        want = r["output"]
        # 回路那一层照样限一遍
        nxt = min(max(want, out_min), out_max)
        if max_step:
            nxt = min(max(nxt, last - max_step), last + max_step)
        last = nxt
        pipe.append(nxt)
        delayed = pipe.pop(0)
        steady = model["baseMeasured"] + k * (delayed - model["baseOutput"])
        y = steady + (y - steady) * a
        ys.append(y)
        us.append(nxt)
    change = target_to - target_from
    band = abs(change) * 0.05
    last_out = max([i for i in range(lead, steps) if abs(ys[i] - target_to) > band], default=lead - 1)
    settle = None if last_out >= steps - max(3, steps // 10) else (last_out + 1 - lead) * period
    over = max(0.0, max((ys[i] - target_to) * (1 if change > 0 else -1) for i in range(lead, steps)))
    jumps = max(abs(us[i] - us[i - 1]) for i in range(1, steps))
    ms_sorted = sorted(ms[1:])
    print(f"{name}")
    print(f"  准备 {setup['setupMs']:.0f} ms，往前看 {setup['horizonSteps']} 步，滞后 {setup['delaySteps']} 步")
    print(f"  到目标附近 {'没稳住' if settle is None else f'{settle:.0f} s'}，最后 {ys[-1]:.3f}（目标 {target_to}），冲过头 {over:.3f}"
          f"{'' if y_max is None else f'，测量最高 {max(ys):.3f}（上限 {y_max}）'}")
    print(f"  输出 {min(us):.2f}–{max(us):.2f}（范围 {out_min}–{out_max}），一步最多变 {jumps:.2f}{'' if not max_step else f'（上限 {max_step}）'}")
    print(f"  每一步解：第一步 {ms[0]:.0f} ms，之后平均 {statistics.mean(ms_sorted):.1f} ms，95 % 在 {ms_sorted[int(len(ms_sorted) * 0.95)]:.1f} ms 以内，最慢 {ms_sorted[-1]:.1f} ms，没解出来 {unsolved} 次")
    w.ask(op="drop", id=name)
    return ys[-1]


if __name__ == "__main__":
    w = Worker()
    print(f"小程序起来用了 {w.start_ms:.0f} ms，do-mpc {w.version['doMpc']}，casadi {w.version['casadi']}\n")
    pressure = {"gain": 0.21, "timeConstantSeconds": 42, "delaySeconds": 6, "baseOutput": 10, "baseMeasured": 2.9}
    if "--quick" in sys.argv:
        # 安装脚本拿这个当检查：跑一个短的，最后到不了目标就算没装好
        last = run(w, "检查：压力 3.0 → 3.6", pressure, (0.21, 42, 6), 1, 3.0, 3.6, 150, 0, 50, max_step=2)
        w.close()
        if abs(last - 3.6) > 0.05:
            print(f"不对：最后停在 {last:.3f}，目标是 3.6")
            sys.exit(1)
        print("MPC 小程序能用。")
        sys.exit(0)
    run(w, "压力：模型是准的", pressure, (0.21, 42, 6), 1, 3.0, 3.6, 400, 0, 50, max_step=2)
    run(w, "压力：真设备增益大两成、慢两成，带噪声", pressure, (0.25, 50, 6), 1, 3.0, 3.6, 400, 0, 50, max_step=2, noise=0.01)
    run(w, "压力：测量不许超过 3.62", pressure, (0.25, 50, 6), 1, 3.0, 3.6, 400, 0, 50, max_step=2, y_max=3.62)
    run(w, "压力：目标够不着（输出上限 12）", pressure, (0.21, 42, 6), 1, 3.0, 5.0, 400, 0, 12)
    temperature = {"gain": 0.9, "timeConstantSeconds": 600, "delaySeconds": 40, "baseOutput": 25, "baseMeasured": 25}
    run(w, "温度：很慢的过程，10 秒调一次，滞后 40 秒", temperature, (0.8, 700, 50), 10, 25, 80, 6000, 5, 120, max_step=5)
    w.close()
