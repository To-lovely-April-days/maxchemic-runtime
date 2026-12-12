"""回路 MPC 小程序（docs/architecture/回路MPC设计.md）。

Runtime 把它当子进程起起来，标准输入一行一条 JSON 请求，标准输出一行一条 JSON 回答。里面用 do-mpc 解。
它只算数：不读设备、不写设备。限幅、写设备、出问题怎么办都是 Runtime 的回路那一层的事。

请求（op）：
  ping                         → {"ok": true}
  setup  id, model{gain, timeConstantSeconds, delaySeconds, baseOutput, baseMeasured},
         periodSeconds, horizonSeconds, weight(tight / normal / steady),
         outputMin, outputMax, maxStep(可以没有), measuredMin / measuredMax(可以没有)
                               → {"ok": true, "setupMs": …, "horizonSteps": …}
  reset  id, output, measured  → {"ok": true}     从现在设备上的输出接着走
  step   id, target, measured, lastOutput
                               → {"ok": true, "output": …, "solveMs": …, "solved": true/false, "disturbance": …}
  drop   id                    → {"ok": true}
出错：{"ok": false, "error": "人话"}

模型（一进一出、一阶加滞后，离散的，和驱动里原来的 StateSpaceModel 一个写法）：
  y(k+1) = a·y(k) + (1−a)·(baseMeasured + gain·(u(k−d) − baseOutput))，a = exp(−周期 / 时间常数)，d = 滞后有几个周期
状态 = y 和前面几步的输出。

模型和真设备总有出入，光靠模型算会差一截到不了目标。所以小程序自己拿实际写出去的输出把模型往前推，
看「测量 − 模型算的」差多少（慢慢平均一下，叫 disturbance），让模型去追「目标 − disturbance」。稳下来以后测量就在目标上。
"""
import json
import math
import sys
import time

# do-mpc / IPOPT 会往标准输出打字：协议只走原来的标准输出，其它的都赶到标准错误去
_out = sys.stdout
sys.stdout = sys.stderr

import numpy as np  # noqa: E402
import casadi  # noqa: E402
import do_mpc  # noqa: E402

WEIGHTS = {"tight": 0.2, "normal": 1.0, "steady": 5.0}
MAX_HORIZON = 80
DISTURBANCE_GAIN = 0.2


class Loop:
    def __init__(self, r):
        m = r["model"]
        self.gain = float(m["gain"])
        if self.gain == 0 or math.isnan(self.gain):
            raise ValueError("模型不对：增益是 0")
        self.ts = float(r.get("periodSeconds") or 1.0)
        tau = max(float(m.get("timeConstantSeconds") or 0.0), 1e-6)
        self.a = math.exp(-self.ts / tau)
        self.d = int(round(max(float(m.get("delaySeconds") or 0.0), 0.0) / self.ts))
        self.nh = max(self.d, 1)                      # 记前面几步的输出（至少 1 步：限「每次最多变多少」要用）
        self.ub = float(m.get("baseOutput") or 0.0)
        self.yb = float(m.get("baseMeasured") or 0.0)
        self.lo = float(r["outputMin"])
        self.hi = float(r["outputMax"])
        if not self.lo < self.hi:
            raise ValueError("输出范围不对")
        self.max_step = r.get("maxStep")
        self.n = int(min(MAX_HORIZON, max(5, math.ceil(float(r.get("horizonSeconds") or 3 * (tau + self.d * self.ts)) / self.ts))))
        rho = WEIGHTS.get(r.get("weight") or "normal", 1.0)

        model = do_mpc.model.Model("discrete")
        y = model.set_variable("_x", "y")
        uh = model.set_variable("_x", "uh", shape=(self.nh, 1))      # uh[0] 是上一步的输出，uh[1] 是上上步……
        u = model.set_variable("_u", "u")
        sp = model.set_variable("_tvp", "sp")
        delayed = uh[self.d - 1] if self.d >= 1 else u
        model.set_rhs("y", self.a * y + (1 - self.a) * (self.yb + self.gain * (delayed - self.ub)))
        model.set_rhs("uh", casadi.vertcat(u, uh[:-1]) if self.nh > 1 else u)
        model.setup()

        mpc = do_mpc.controller.MPC(model)
        mpc.set_param(n_horizon=self.n, t_step=self.ts, store_full_solution=False,
                      nlpsol_opts={"ipopt.print_level": 0, "print_time": 0, "ipopt.sb": "yes", "ipopt.max_iter": 100})
        cost = (y - sp) ** 2
        mpc.set_objective(mterm=cost, lterm=cost)
        mpc.set_rterm(u=rho * self.gain ** 2)                        # 罚输出的变化；乘增益的平方，换算成和测量一个量纲
        mpc.bounds["lower", "_u", "u"] = self.lo
        mpc.bounds["upper", "_u", "u"] = self.hi
        if self.max_step is not None and float(self.max_step) > 0:
            mpc.set_nl_cons("du_up", u - uh[0], ub=float(self.max_step))
            mpc.set_nl_cons("du_down", uh[0] - u, ub=float(self.max_step))
        # 测量的上下限：软约束（实在守不住时罚得很重，但不会解不出来）
        if r.get("measuredMax") is not None:
            mpc.set_nl_cons("y_max", y, ub=float(r["measuredMax"]), soft_constraint=True, penalty_term_cons=1e4)
        if r.get("measuredMin") is not None:
            mpc.set_nl_cons("y_min", -y, ub=-float(r["measuredMin"]), soft_constraint=True, penalty_term_cons=1e4)
        self._target = self.yb
        template = mpc.get_tvp_template()

        def tvp(_t):
            template["_tvp", :, "sp"] = self._target
            return template

        mpc.set_tvp_fun(tvp)
        mpc.setup()
        self.mpc = mpc
        self.y_model = self.yb
        self.hist = [self.ub] * self.nh
        self.dist = 0.0
        self.fresh = True

    def reset(self, output, measured):
        self.hist = [float(output)] * self.nh
        self.y_model = float(measured)
        self.dist = 0.0
        self.fresh = True

    def step(self, target, measured, last_output):
        if self.fresh:
            # 第一次：从现在的输出、现在的测量接着走
            if last_output is not None:
                self.hist = [float(last_output)] * self.nh
            self.y_model = float(measured)
            self.fresh = False
        else:
            # 上一个周期实际写出去的是 last_output（可能被回路限过）：拿它把模型往前推一步
            applied = float(last_output) if last_output is not None else self.hist[0]
            delayed = self.hist[self.d - 1] if self.d >= 1 else applied
            self.y_model = self.a * self.y_model + (1 - self.a) * (self.yb + self.gain * (delayed - self.ub))
            self.hist = [applied] + self.hist[:-1]
            self.dist += DISTURBANCE_GAIN * ((float(measured) - self.y_model) - self.dist)
        self._target = float(target) - self.dist
        x0 = np.array([self.y_model] + self.hist, dtype=float).reshape(-1, 1)
        if self.mpc.t0 == 0 and not getattr(self, "_guessed", False):
            self.mpc.x0 = x0
            self.mpc.set_initial_guess()
            self._guessed = True
        # do-mpc 罚的是「这一步的输出 − 上一步的输出」，上一步它默认记自己上次算的（第一次是 0）。
        # 告诉它实际写出去的是多少：不然第一步会无缘无故往 0 拉，回路限过幅以后它也不知道。
        self.mpc.u0 = np.array([[self.hist[0]]], dtype=float)
        started = time.perf_counter()
        u = float(self.mpc.make_step(x0)[0, 0])
        ms = (time.perf_counter() - started) * 1000
        solved = bool(self.mpc.data["success"][-1]) if len(self.mpc.data["success"]) else True
        return {"output": u, "solveMs": round(ms, 2), "solved": solved, "disturbance": self.dist}


loops = {}


def handle(r):
    op = r.get("op")
    if op == "ping":
        return {"doMpc": do_mpc.__version__, "casadi": casadi.__version__}
    if op == "setup":
        started = time.perf_counter()
        loop = Loop(r)
        loops[r["id"]] = loop
        return {"setupMs": round((time.perf_counter() - started) * 1000, 1), "horizonSteps": loop.n, "delaySteps": loop.d}
    if op == "drop":
        loops.pop(r.get("id"), None)
        return {}
    loop = loops.get(r.get("id"))
    if loop is None:
        raise ValueError("这个回路还没准备好（先发 setup）")
    if op == "reset":
        loop.reset(r["output"], r["measured"])
        return {}
    if op == "step":
        return loop.step(r["target"], r["measured"], r.get("lastOutput"))
    raise ValueError(f"不认识的请求 {op}")


def main():
    for line in sys.stdin:
        line = line.strip()
        if not line:
            continue
        try:
            answer = {"ok": True, **handle(json.loads(line))}
        except Exception as e:  # 一条请求出错不能把小程序带倒
            answer = {"ok": False, "error": str(e) or type(e).__name__}
        _out.write(json.dumps(answer, ensure_ascii=False) + "\n")
        _out.flush()


if __name__ == "__main__":
    main()
