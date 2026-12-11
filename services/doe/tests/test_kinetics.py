"""反应动力学和热安全的算例：拿已知参数造数据（加 1 % 噪声），看能不能反推回来。

这几个算例也是给用户看的「软件算得对不对」的依据（docs/architecture/动力学和热安全.md）：
- 酯化（一级）：A = 1.2×10⁷ 1/s、Ea = 68.4 kJ/mol、放热 201.6 kJ/kg、浓度 1.80 mol/kg → ΔHr = −112 kJ/mol；60 / 70 / 80 ℃ 三组等温。
- N 级：n = 1.5，同样三组温度。
- 零级：n = 0。
- 分解：Ea = 120 kJ/mol、lnA = 20、分解热 820 kJ/kg，2 / 5 / 10 K/min 三组 DSC，Kissinger 反推。
"""
import math

import numpy as np
import pytest
from fastapi.testclient import TestClient

from app import kinetics as K

R = K.R


def iso(T_C, A, ea, n, Q=201.6e3, c=1.8, minutes=240, noise=0.01, seed=0):
    rng = np.random.default_rng(seed)
    t = np.arange(0, minutes * 60 + 1, 5.0)
    k = A * math.exp(-ea / (R * (T_C + 273.15)))
    a = K._alpha(k, n, t)
    q = Q * K._rate(k, n, a)
    q = q + rng.normal(0, noise * q.max(), q.size)
    return K.IsoData(name=f"{T_C} ℃", temperatureC=T_C, timeS=t.tolist(), heatFlowWkg=q.tolist(), concentrationMolKg=c)


def test_first_order_example_recovers_parameters():
    A, ea = 1.2e7, 68.4e3
    sets = [iso(T, A, ea, 1.0, seed=i) for i, T in enumerate([60, 70, 80])]
    r = K.fit(K.FitRequest(datasets=sets, model="nth"))
    assert abs(r.n.value - 1.0) < 0.06
    assert abs(r.eaKJmol.value - 68.4) < 1.5
    assert r.eaKJmol.low < 68.4 < r.eaKJmol.high
    assert abs(r.lnA.value - math.log(A)) < 0.6
    assert r.dHrKJmol is not None and abs(r.dHrKJmol.value + 112.0) < 2.5
    assert r.r2 > 0.98
    # 无模型法单独算的 Ea 和拟合的差不多
    assert r.friedmanEaKJmol is not None and abs(r.friedmanEaKJmol - 68.4) < 4
    # 零级比 N 级差很多
    zero = next(o for o in r.others if o.model == "zero")
    assert zero.r2 < r.r2 - 0.02


def test_nth_and_zero_order():
    sets = [iso(T, 5.0e6, 60e3, 1.5, seed=10 + i) for i, T in enumerate([50, 65, 80])]
    r = K.fit(K.FitRequest(datasets=sets, model="nth"))
    assert abs(r.n.value - 1.5) < 0.1 and abs(r.eaKJmol.value - 60) < 2

    sets = [iso(T, 2.0e5, 55e3, 0.0, minutes=300, seed=20 + i) for i, T in enumerate([40, 50, 60])]
    r = K.fit(K.FitRequest(datasets=sets, model="zero"))
    assert r.n.value == 0 and abs(r.eaKJmol.value - 55) < 2.5


def test_needs_two_temperatures_and_positive_heat():
    with pytest.raises(ValueError, match="至少要 2 个"):
        K.fit(K.FitRequest(datasets=[iso(70, 1.2e7, 68.4e3, 1.0)]))
    bad = iso(70, 1.2e7, 68.4e3, 1.0)
    bad.heatFlowWkg = [-v for v in bad.heatFlowWkg]
    with pytest.raises(ValueError, match="不是正的"):
        K.fit(K.FitRequest(datasets=[bad, iso(80, 1.2e7, 68.4e3, 1.0)]))


def dsc(beta, ea=120e3, lnA=20.0, Qd=820e3, T0=30.0, T1=350.0):
    dt = 1.0
    T, a, ts, Ts, qs = T0, 0.0, [], [], []
    t = 0.0
    while T < T1:
        k = math.exp(lnA - ea / (R * (T + 273.15)))
        r = k * (1 - a)
        ts.append(t); Ts.append(T); qs.append(Qd * r)
        a = min(1.0, a + r * dt)
        t += dt
        T = T0 + beta / 60 * t
    return K.ScanData(name=f"{beta} K/min", heatingRateKMin=beta, temperatureC=Ts, heatFlowWkg=qs, timeS=ts)


def test_decomposition_kissinger_and_td24():
    d = K.decomposition([dsc(2), dsc(5), dsc(10)])
    assert abs(d.eaKJmol - 120) < 4
    assert abs(d.qdKJkg - 820) < 15
    td = K.td24(1.9, d)
    assert td is not None
    assert abs(K.tmr_h(td, 1.9, d) - 24) < 0.01


def test_safety_batch_semibatch_and_class():
    kin = K.Kinetics(n=1.0, eaKJmol=68.4, lnA=math.log(1.2e7))
    # 间歇：全部积累
    s = K.safety(K.SafetyRequest(tpC=70, cpKJkgK=1.9, qKJkg=201.6, mode="batch", kinetics=kin, mttC=118))
    assert abs(s.dTadK - 106.1) < 0.1 and abs(s.mtsrC - (70 + 106.1)) < 0.2 and s.xMax == 1.0
    # 半间歇 120 min：积累度约 29 %（和稳态估算 加料速度 / k 差不多），MTSR 约 101 ℃
    dec = [dsc(2), dsc(5), dsc(10)]
    s = K.safety(K.SafetyRequest(tpC=70, cpKJkgK=1.9, qKJkg=201.6, mode="semibatch", doseMin=120, kinetics=kin, mttC=118, decomposition=dec))
    k = 1.2e7 * math.exp(-68.4e3 / (R * 343.15)) * 60
    assert abs(s.xMax - (1 / 120) / k * (1 - math.exp(-k * 120))) < 0.01
    assert 95 < s.mtsrC < 105
    assert s.td24C is not None and s.tmrAtMtsrH is not None and s.tmrAtMtsrH > 24
    assert s.stoessel == (1 if s.td24C > 118 else 2)
    # 没给 MTT、没给分解：分不了级，并且说为什么
    s = K.safety(K.SafetyRequest(tpC=70, cpKJkgK=1.9, qKJkg=201.6, mode="semibatch", doseMin=120, kinetics=kin))
    assert s.stoessel is None and any("MTT" in w for w in s.why) and any("分解" in w for w in s.why)


def test_accumulation_stays_within_100_percent():
    # 很慢的反应：滴加的全积累，最多 100 %
    kin = K.Kinetics(n=1.0, eaKJmol=80, lnA=5.0)
    s = K.safety(K.SafetyRequest(tpC=60, cpKJkgK=1.9, qKJkg=200, mode="semibatch", doseMin=60, kinetics=kin))
    assert 0.99 <= s.xMax <= 1.0 and abs(s.mtsrC - (60 + 200 / 1.9)) < 1.5
    # 很快的反应：基本不积累
    kin = K.Kinetics(n=1.0, eaKJmol=40, lnA=15.0)
    s = K.safety(K.SafetyRequest(tpC=60, cpKJkgK=1.9, qKJkg=200, mode="semibatch", doseMin=60, kinetics=kin))
    assert s.xMax < 0.05


def test_stoessel_classes():
    assert K.stoessel(100, 118, 142) == 1
    assert K.stoessel(100, 150, 120) == 2
    assert K.stoessel(130, 118, 142) == 3
    assert K.stoessel(150, 118, 142) == 4
    assert K.stoessel(130, 150, 120) == 5


def test_endpoints():
    from app.main import app
    c = TestClient(app)
    sets = [iso(T, 1.2e7, 68.4e3, 1.0, seed=i).model_dump() for i, T in enumerate([60, 70, 80])]
    r = c.post("/kinetics/fit", json={"datasets": sets, "model": "first"})
    assert r.status_code == 200, r.text
    assert r.json()["n"]["value"] == 1.0
    r = c.post("/kinetics/fit", json={"datasets": sets[:1]})
    assert r.status_code == 422 and "至少要 2 个" in r.json()["detail"]
    r = c.post("/kinetics/safety", json={"tpC": 70, "cpKJkgK": 1.9, "qKJkg": 201.6, "mode": "batch"})
    assert r.status_code == 200 and abs(r.json()["mtsrC"] - 176.1) < 0.2
