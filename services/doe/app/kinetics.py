"""反应动力学和热安全：从实测热流反推动力学参数，再算绝热温升、MTSR、TD24、TMRad、危险度分级。

只用 numpy / scipy（和 Ax 一起已经装好），方法都是教科书上的：
- 等温热流（反应量热）：转化率 α(t) = 放热积分 / 总放热；模型 dα/dt = A·exp(−Ea/RT)·(1−α)ⁿ（零级 n = 0、一级 n = 1、N 级 n 拟合），
  几组温度一起用最小二乘拟合 α(t)，置信区间按残差和雅可比矩阵算（95 %，t 分布）。
- 核对：Friedman 等转化率法（无模型）单独算一遍 Ea(α)。
- 分解（DSC，两个以上升温速率）：Kissinger 法（ln(β/Tp²) 对 1/Tp）求 Ea、A；
  TMRad(T) = cp·R·T² / (q(T)·Ea)（零级近似，q(T) = Qd·A·exp(−Ea/RT)），TD24 是 TMRad = 24 h 的温度。
- 安全：ΔTad = Q / cp；MTSR = Tp + 最大积累度 × ΔTad（滴加时按拟合出的动力学算积累度）；危险度照 Stoessel 1–5 级。

Runtime 已经扣好基线、截好段，这里只收「时间、热流（W/kg）、温度」这些数。不存东西。
"""
from __future__ import annotations

import math
from typing import Literal

import numpy as np
from pydantic import BaseModel, Field
from scipy import optimize, stats

R = 8.314462618  # J/(mol·K)


# ---------------- 请求和回答 ----------------

class IsoData(BaseModel):
    name: str
    temperatureC: float
    timeS: list[float]
    heatFlowWkg: list[float]          # 扣过基线的
    concentrationMolKg: float | None = None


class FitRequest(BaseModel):
    datasets: list[IsoData]
    model: Literal["zero", "nth", "first"] = "nth"


class Ci(BaseModel):
    value: float
    low: float | None = None
    high: float | None = None


class CurvePoint(BaseModel):
    t: float
    alphaExp: float
    alphaFit: float
    qExp: float
    qFit: float


class DatasetFit(BaseModel):
    name: str
    temperatureC: float
    qKJkg: float                       # 拟合出来的总放热（做完会放多少）
    qMeasKJkg: float                   # 这段量到的放热
    dHrKJmol: float | None
    k: float                           # 1/s（按转化率算）
    r2: float
    curve: list[CurvePoint]


class FriedmanPoint(BaseModel):
    alpha: float
    eaKJmol: float


class ModelCheck(BaseModel):
    model: str
    r2: float


class FitResponse(BaseModel):
    model: str
    n: Ci
    eaKJmol: Ci
    lnA: Ci
    dHrKJmol: Ci | None
    r2: float                          # 热流的 R²（几组合在一起）
    r2Alpha: float
    rmsWkg: float
    points: int
    datasets: list[DatasetFit]
    friedman: list[FriedmanPoint]
    friedmanEaKJmol: float | None
    others: list[ModelCheck]           # 别的模型拟合得怎么样（比较用）
    notes: list[str]


class ScanData(BaseModel):
    name: str
    heatingRateKMin: float
    temperatureC: list[float]
    heatFlowWkg: list[float]           # 扣过基线的
    timeS: list[float]


class Kinetics(BaseModel):
    n: float
    eaKJmol: float
    lnA: float


class SafetyRequest(BaseModel):
    tpC: float
    cpKJkgK: float = Field(gt=0)
    qKJkg: float = Field(gt=0)         # 反应总放热
    mode: Literal["batch", "semibatch"] = "semibatch"
    doseMin: float = 60
    mttC: float | None = None
    kinetics: Kinetics | None = None
    decomposition: list[ScanData] = Field(default_factory=list)


class Point2(BaseModel):
    x: float
    y: float


class Decomposition(BaseModel):
    eaKJmol: float
    lnA: float
    qdKJkg: float
    peaks: list[Point2]                # x 升温速率 K/min，y 峰温 ℃
    r2: float | None


class Scenario(BaseModel):
    doseMin: float
    xMax: float
    mtsrC: float
    stoessel: int | None


class SafetyResponse(BaseModel):
    dTadK: float
    xMax: float
    tAtMaxMin: float
    mtsrC: float
    accumulation: list[Point2]         # x 分钟，y 积累度（0–1）
    decomposition: Decomposition | None
    td24C: float | None
    tmrAtMtsrH: float | None
    stoessel: int | None
    why: list[str]                     # 算不出某一项时为什么
    alternative: Scenario | None


# ---------------- 动力学 ----------------

def _alpha(k: float, n: float, t: np.ndarray) -> np.ndarray:
    """等温下 dα/dt = k·(1−α)ⁿ、α(0) = 0 的解。"""
    kt = k * t
    if abs(n) < 1e-9:
        return np.clip(kt, 0, 1)
    if abs(n - 1) < 1e-9:
        return 1 - np.exp(-kt)
    if n < 1:
        base = np.clip(1 - (1 - n) * kt, 0, None)
        return 1 - base ** (1 / (1 - n))
    return 1 - (1 + (n - 1) * kt) ** (1 / (1 - n))


def _rate(k: float, n: float, a: np.ndarray) -> np.ndarray:
    one = np.clip(1 - a, 0, 1)
    return k * (one ** n if n > 1e-9 else np.where(one > 0, 1.0, 0.0))


def _cumtrapz(y: np.ndarray, x: np.ndarray) -> np.ndarray:
    out = np.zeros_like(y)
    out[1:] = np.cumsum((y[1:] + y[:-1]) / 2 * np.diff(x))
    return out


class _Set:
    def __init__(self, d: IsoData):
        t = np.asarray(d.timeS, float)
        q = np.asarray(d.heatFlowWkg, float)
        ok = np.isfinite(t) & np.isfinite(q)
        t, q = t[ok], q[ok]
        order = np.argsort(t)
        t, q = t[order], q[order]
        if len(t) < 10:
            raise ValueError(f"「{d.name}」点太少（{len(t)} 个）")
        t = t - t[0]
        cum = _cumtrapz(q, t)
        Q = float(cum[-1])
        if Q <= 0:
            raise ValueError(f"「{d.name}」积分放热不是正的（{Q / 1000:.1f} kJ/kg），看看热流的正负号和基线")
        # Qmeas：量到的放热（没做完的那组偏小）；Q：拟合出来的总放热（做完会放多少），拟合以后改
        self.d, self.t, self.q, self.cum, self.Qmeas, self.Q = d, t, q, cum, Q, Q
        # 拟合出来的基线偏差（W/kg）：基线扣得不准（比如没做完的那组用末段当基线）时，剩下的一点常数热流
        self.b = 0.0
        self.qscale = max(float(np.abs(q).max()), 1e-9)
        self.alpha = np.clip(cum / Q, 0, 1)
        self.T = d.temperatureC + 273.15
        # 拟合用的点：最多 400 个，均匀取
        idx = np.unique(np.linspace(0, len(t) - 1, min(400, len(t))).astype(int))
        self.fit_idx = idx


def _k(lnA: float, ea: float, T: float) -> float:
    return math.exp(lnA - ea / (R * T))


def _guess(sets: list[_Set]) -> tuple[float, float]:
    """每组按一级估 k，再拿阿伦尼乌斯直线估 lnA、Ea。"""
    xs, ys = [], []
    for s in sets:
        m = (s.alpha > 0.1) & (s.alpha < 0.8)
        if m.sum() < 3:
            m = (s.alpha > 0.02) & (s.alpha < 0.95)
        slope = np.polyfit(s.t[m], -np.log(1 - s.alpha[m]), 1)[0] if m.sum() >= 3 else 1e-4
        xs.append(1 / s.T)
        ys.append(math.log(max(slope, 1e-12)))
    if len(xs) >= 2 and np.ptp(xs) > 0:
        b, a = np.polyfit(xs, ys, 1)
        ea = float(np.clip(-b * R, 5e3, 4e5))
        return float(a), ea
    # 只有一个温度（调用方已经拦了）：Ea 先当 60 kJ/mol
    return ys[0] + 60e3 * xs[0] / R, 60e3


def _fit(sets: list[_Set], model: str):
    """拟合 lnA、Ea、n，外加每组的总放热 Q（没做完的组，量到的放热比总放热小）和一个常数基线偏差 b（基线扣得不准时剩下的热流）。
    残差用累计放热 Q·α(t) + b·t − ∫q dt，按每组量到的放热归一。"""
    lnA0, ea0 = _guess(sets)
    fixed_n = {"zero": 0.0, "first": 1.0}.get(model)
    m = len(sets)
    base = 0 if fixed_n is not None else 1

    def unpack(p):
        lnA, ea = p[0], p[1] * 1e4
        n = fixed_n if fixed_n is not None else p[2]
        Qs = [p[2 + base + i] * s.Qmeas for i, s in enumerate(sets)]
        bs = [p[2 + base + m + i] * s.qscale * 0.05 for i, s in enumerate(sets)]
        return lnA, ea, n, Qs, bs

    def resid(p):
        lnA, ea, n, Qs, bs = unpack(p)
        out = []
        for s, Q, b in zip(sets, Qs, bs):
            ii = s.fit_idx
            a = _alpha(_k(lnA, ea, s.T), n, s.t[ii])
            out.append((Q * a + b * s.t[ii] - s.cum[ii]) / s.Qmeas)
        return np.concatenate(out)

    # b 的单位是最大热流的 5 %，最多 ±1（也就是最大热流的 ±5 %）
    x0 = [lnA0, ea0 / 1e4] + ([] if fixed_n is not None else [1.0]) + [1.0] * m + [0.0] * m
    lo = [-50, 0.5] + ([] if fixed_n is not None else [0.0]) + [0.5] * m + [-1.0] * m
    hi = [80, 40] + ([] if fixed_n is not None else [4.0]) + [5.0] * m + [1.0] * m
    x0 = [min(max(v, l + 1e-6), h - 1e-6) for v, l, h in zip(x0, lo, hi)]
    res = optimize.least_squares(resid, x0, bounds=(lo, hi), x_scale="jac", max_nfev=6000)
    lnA, ea, n, Qs, bs = unpack(res.x)
    return res, (lnA, ea, n, Qs, bs), fixed_n


def _ci(res, idx: int, scale: float = 1.0) -> tuple[float, float]:
    """95 % 置信区间。累计放热的残差前后相关（一个点偏了，后面的跟着偏），不能当成互相独立的点：
    按残差的一阶自相关 ρ 把方差放大 (1 + ρ) / (1 − ρ) 倍，自由度也按有效点数算。"""
    r = res.fun
    m, p = r.size, res.x.size
    rho = float(np.corrcoef(r[:-1], r[1:])[0, 1]) if m > 3 and np.std(r) > 0 else 0.0
    rho = min(max(rho, 0.0), 0.995)
    inflate = (1 + rho) / (1 - rho)
    dof = max(1, int(m / inflate) - p)
    s2 = float(r @ r) / max(1, m - p)
    cov = np.linalg.pinv(res.jac.T @ res.jac) * s2 * inflate
    half = stats.t.ppf(0.975, dof) * math.sqrt(max(cov[idx, idx], 0)) * scale
    v = res.x[idx] * scale
    return v - half, v + half


def _quality(sets: list[_Set], lnA: float, ea: float, n: float, Qs: list[float], bs: list[float]) -> tuple[float, float, float, list[float]]:
    qe, qf, ae, af, per = [], [], [], [], []
    for s, Q, b in zip(sets, Qs, bs):
        k = _k(lnA, ea, s.T)
        a = _alpha(k, n, s.t)
        q = Q * _rate(k, n, a) + b
        qe.append(s.q); qf.append(q); ae.append(np.clip((s.cum - b * s.t) / Q, 0, 1)); af.append(a)
        ss = float(((s.q - q) ** 2).sum()); st = float(((s.q - s.q.mean()) ** 2).sum())
        per.append(1 - ss / st if st > 0 else 0.0)
    qe, qf, ae, af = map(np.concatenate, (qe, qf, ae, af))
    r2 = 1 - float(((qe - qf) ** 2).sum()) / float(((qe - qe.mean()) ** 2).sum())
    r2a = 1 - float(((ae - af) ** 2).sum()) / float(((ae - ae.mean()) ** 2).sum())
    rms = math.sqrt(float(((qe - qf) ** 2).mean()))
    return r2, r2a, rms, per


def _friedman(sets: list[_Set]) -> list[FriedmanPoint]:
    out = []
    if len(sets) < 2:
        return out
    for lv in np.arange(0.1, 0.91, 0.1):
        xs, ys = [], []
        for s in sets:
            if s.alpha[-1] < lv:
                continue
            i = int(np.searchsorted(s.alpha, lv))
            j0, j1 = max(0, i - 5), min(len(s.q), i + 6)
            r = (float(s.q[j0:j1].mean()) - s.b) / s.Q
            if r > 0:
                xs.append(1 / s.T); ys.append(math.log(r))
        if len(xs) >= 2 and np.ptp(xs) > 0:
            slope = np.polyfit(xs, ys, 1)[0]
            out.append(FriedmanPoint(alpha=round(float(lv), 2), eaKJmol=float(-slope * R / 1000)))
    return out


def _down(n: int, most: int = 300) -> np.ndarray:
    return np.unique(np.linspace(0, n - 1, min(most, n)).astype(int))


def fit(req: FitRequest) -> FitResponse:
    if not req.datasets:
        raise ValueError("没有选数据")
    sets = [_Set(d) for d in req.datasets]
    temps = {round(s.T, 1) for s in sets}
    if len(temps) < 2:
        raise ValueError("至少要 2 个不同温度的等温数据，才算得出活化能")
    res, (lnA, ea, n, Qs, bs), fixed_n = _fit(sets, req.model)
    for s, Q, b in zip(sets, Qs, bs):
        s.Q, s.b = Q, b
        s.alpha = np.clip((s.cum - b * s.t) / Q, 0, 1)
    r2, r2a, rms, per = _quality(sets, lnA, ea, n, Qs, bs)

    lnA_ci = _ci(res, 0)
    ea_ci = _ci(res, 1, 1e4)
    n_ci = _ci(res, 2) if fixed_n is None else (n, n)

    dh, notes = [], []
    for s in sets:
        if abs(s.b) > 0.01 * s.qscale:
            notes.append(f"「{s.d.name}」基线差了 {s.b:+.2f} W/kg（已经在拟合里扣掉）：看看这组的基线取得对不对")
        if s.Q > s.Qmeas * 1.03:
            notes.append(f"「{s.d.name}」没做完：这段量到 {s.Qmeas / 1000:.1f} kJ/kg，按拟合做完是 {s.Q / 1000:.1f} kJ/kg（反应热用后者）")
    for s in sets:
        c = s.d.concentrationMolKg
        dh.append(s.Q / 1000 / c if c and c > 0 else None)
    dhr = None
    vals = [v for v in dh if v is not None]
    if len(vals) == len(sets):
        m = float(np.mean(vals))
        if len(vals) >= 2:
            half = stats.t.ppf(0.975, len(vals) - 1) * float(np.std(vals, ddof=1)) / math.sqrt(len(vals))
            dhr = Ci(value=-m, low=-m - half, high=-m + half)
        else:
            dhr = Ci(value=-m)
    else:
        notes.append("有几组没填反应物浓度，算不出每摩尔的反应热（只给每千克的放热）")

    dsets = []
    for s, p, h in zip(sets, per, dh):
        k = _k(lnA, ea, s.T)
        idx = _down(len(s.t))
        a = _alpha(k, n, s.t[idx])
        qf = s.Q * _rate(k, n, a) + s.b
        dsets.append(DatasetFit(name=s.d.name, temperatureC=s.d.temperatureC, qKJkg=s.Q / 1000, qMeasKJkg=s.Qmeas / 1000, dHrKJmol=None if h is None else -h, k=k, r2=p,
                                curve=[CurvePoint(t=float(s.t[i]), alphaExp=float(s.alpha[i]), alphaFit=float(af), qExp=float(s.q[i]), qFit=float(qq))
                                       for i, af, qq in zip(idx, a, qf)]))

    fr = _friedman(sets)
    fr_ea = float(np.mean([p.eaKJmol for p in fr])) if fr else None
    others = []
    for m in ["zero", "first", "nth"]:
        if m == req.model:
            continue
        try:
            _, (la, e, nn, qq, bb), _ = _fit(sets, m)
            others.append(ModelCheck(model=m, r2=_quality(sets, la, e, nn, qq, bb)[0]))
        except Exception:  # noqa: BLE001  比较用的，算不出就不比
            pass
    if req.model != "zero" and any(o.model == "zero" and o.r2 < r2 - 0.02 for o in others):
        notes.append("零级明显比这个模型差")
    if fixed_n is None and (n_ci[1] - n_ci[0]) > 1:
        notes.append("反应级数的置信区间很宽：数据里转化率后段太少，或者温度挨得太近")

    return FitResponse(
        model=req.model,
        n=Ci(value=n, low=n_ci[0], high=n_ci[1]),
        eaKJmol=Ci(value=ea / 1000, low=ea_ci[0] / 1000, high=ea_ci[1] / 1000),
        lnA=Ci(value=lnA, low=lnA_ci[0], high=lnA_ci[1]),
        dHrKJmol=dhr, r2=r2, r2Alpha=r2a, rmsWkg=rms,
        points=int(sum(len(s.t) for s in sets)), datasets=dsets,
        friedman=fr, friedmanEaKJmol=fr_ea, others=others, notes=notes)


# ---------------- 分解（DSC）和安全参数 ----------------

def decomposition(scans: list[ScanData]) -> Decomposition:
    if len(scans) < 2:
        raise ValueError("算分解动力学要 2 个以上升温速率的 DSC")
    xs, ys, peaks, qds = [], [], [], []
    for s in scans:
        T = np.asarray(s.temperatureC, float)
        q = np.asarray(s.heatFlowWkg, float)
        t = np.asarray(s.timeS, float)
        if len(T) < 10:
            raise ValueError(f"「{s.name}」点太少")
        i = int(np.argmax(q))
        tp = float(T[i]) + 273.15
        beta = s.heatingRateKMin / 60
        if beta <= 0:
            raise ValueError(f"「{s.name}」升温速率不是正的")
        xs.append(1 / tp); ys.append(math.log(beta / tp ** 2))
        peaks.append(Point2(x=s.heatingRateKMin, y=float(T[i])))
        pos = np.clip(q, 0, None)                        # 只积放热的部分（吸热峰，比如熔化，不算进分解热）
        qds.append(float(np.trapezoid(pos, t)) if hasattr(np, "trapezoid") else float(np.trapz(pos, t)))
    if np.ptp(xs) <= 0:
        raise ValueError("几个升温速率的峰温一样，算不出活化能")
    slope, icpt = np.polyfit(xs, ys, 1)
    ea = -slope * R
    if ea <= 0:
        raise ValueError("升温越快峰温应该越高；这几组反过来了，看看升温速率填对没有")
    lnA = icpt + math.log(ea / R)
    r2 = None
    if len(xs) >= 3:
        r2 = float(np.corrcoef(xs, ys)[0, 1] ** 2)
    return Decomposition(eaKJmol=ea / 1000, lnA=lnA, qdKJkg=float(np.mean(qds)) / 1000, peaks=peaks, r2=r2)


def tmr_h(T_C: float, cp: float, d: Decomposition) -> float:
    """绝热条件下到最大反应速率的时间（h）：cp·R·T² / (q·Ea)，零级近似。cp 用 kJ/(kg·K)。"""
    T = T_C + 273.15
    ea = d.eaKJmol * 1000
    q = d.qdKJkg * 1000 * math.exp(d.lnA - ea / (R * T))  # W/kg
    return cp * 1000 * R * T * T / (q * ea) / 3600


def td24(cp: float, d: Decomposition) -> float | None:
    f = lambda T: math.log(tmr_h(T, cp, d)) - math.log(24)
    try:
        return float(optimize.brentq(f, -50, 600))
    except ValueError:
        return None


def stoessel(mtsr: float, mtt: float | None, td: float | None) -> int | None:
    if mtt is None or td is None:
        return None
    if mtsr < mtt and mtsr < td:
        return 1 if mtt < td else 2
    if mtt <= mtsr < td:
        return 3
    if mtt < td <= mtsr:
        return 4
    return 5


def _accumulation(req: SafetyRequest, dose_min: float) -> tuple[float, float, list[Point2]]:
    if req.mode == "batch" or req.kinetics is None:
        if req.mode == "batch" and req.kinetics is not None:
            k = _k(req.kinetics.lnA, req.kinetics.eaKJmol * 1000, req.tpC + 273.15)
            t = np.linspace(0, max(60.0, 5 / k / 60), 200)
            a = _alpha(k, req.kinetics.n, t * 60)
            return 1.0, 0.0, [Point2(x=float(x), y=float(1 - y)) for x, y in zip(t, a)]
        return 1.0, 0.0, []
    k = _k(req.kinetics.lnA, req.kinetics.eaKJmol * 1000, req.tpC + 273.15) * 60  # 1/min
    n = req.kinetics.n
    dose = max(dose_min, 1e-3)
    # 积累度只在滴加时涨，最大值在滴加结束以前；后面再画一段（3 倍滴加时间）看它怎么降
    end = 3 * dose
    steps = 6000
    dt = end / steps
    nr, best, tb, curve = 0.0, 0.0, 0.0, []
    every = max(1, steps // 300)
    for i in range(steps + 1):
        t = i * dt
        if i % every == 0:
            curve.append(Point2(x=t, y=nr))
        if nr > best:
            best, tb = nr, t
        fed = max(0.0, min(dt, dose - t)) / dose        # 这一步加进去的（加料总量正好是 1）
        if n <= 1e-9:                                   # 零级：有就按 k 消耗
            nr = max(0.0, nr + fed - k * dt * (1.0 if nr > 0 else 0.0))
        else:                                           # 半隐式：r = k·nr^(n−1)·nr_new，步长大也稳
            nr = (nr + fed) / (1 + k * dt * (max(nr, 1e-12) ** (n - 1)))
    best = min(best, 1.0)
    return best, tb, curve


def safety(req: SafetyRequest) -> SafetyResponse:
    why: list[str] = []
    dtad = req.qKJkg / req.cpKJkgK
    if req.mode == "semibatch" and req.kinetics is None:
        why.append("没给反应动力学：按全部积累算（MTSR = Tp + ΔTad，最保守）")
    xmax, tmax, curve = _accumulation(req, req.doseMin)
    mtsr = req.tpC + xmax * dtad

    dec, td, tmr = None, None, None
    if req.decomposition:
        try:
            dec = decomposition(req.decomposition)
            if not 10 <= dec.qdKJkg <= 20000:
                why.append(f"分解热 {dec.qdKJkg:.3g} kJ/kg 不太像：看看导入时热流的单位、样品质量、放热的正负号")
            td = td24(req.cpKJkgK, dec)
            tmr = tmr_h(mtsr, req.cpKJkgK, dec)
            if td is None:
                why.append("TD24 不在 −50–600 ℃ 之间，算不出")
        except ValueError as e:
            why.append(str(e))
    else:
        why.append("没选分解数据（DSC）：算不出 TD24、TMRad，也就分不了级")
    if req.mttC is None:
        why.append("没填最高技术温度 MTT（沸点）：分不了级")
    cls = stoessel(mtsr, req.mttC, td)

    alt = None
    if req.mode == "semibatch" and req.kinetics is not None and req.doseMin > 2:
        d2 = req.doseMin / 2
        x2, _, _ = _accumulation(req, d2)
        m2 = req.tpC + x2 * dtad
        c2 = stoessel(m2, req.mttC, td)
        if c2 != cls or m2 - mtsr > 5:
            alt = Scenario(doseMin=d2, xMax=x2, mtsrC=m2, stoessel=c2)

    return SafetyResponse(dTadK=dtad, xMax=xmax, tAtMaxMin=tmax, mtsrC=mtsr, accumulation=curve, decomposition=dec,
                          td24C=td, tmrAtMtsrH=tmr, stoessel=cls, why=why, alternative=alt)
