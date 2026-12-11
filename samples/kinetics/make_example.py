"""动力学和热安全的算例数据：用已知参数造出来，导进软件看能不能反推回来（docs/architecture/动力学和热安全.md）。

    python samples/kinetics/make_example.py

等温（反应量热，一级反应）：A = 1.2×10⁷ 1/s、Ea = 68.4 kJ/mol、总放热 201.6 kJ/kg（浓度 1.80 mol/kg → ΔHr = −112 kJ/mol），
60 / 70 / 80 ℃ 各 4 h、每 10 s 一个点，热流加了 1.5 W/kg 的基线和 1 % 的噪声；多一列夹套温度 Tj（导入时选「不用」）。
分解（DSC）：Ea = 120 kJ/mol、lnA = 20、分解热 820 J/g，2 / 5 / 10 K/min 从 30 ℃ 升到 450 ℃，热流单位 W/g。
"""
import math
import random
from pathlib import Path

R = 8.314462618
HERE = Path(__file__).parent
random.seed(1)

def iso(T, A=1.2e7, ea=68.4e3, Q=201.6e3, minutes=240, step=10):
    k = A * math.exp(-ea / (R * (T + 273.15)))
    qmax = Q * k
    rows = ["time_s,Tr_C,Tj_C,q_Wkg"]
    t = 0.0
    while t <= minutes * 60:
        q = Q * k * math.exp(-k * t) + 1.5 + random.gauss(0, 0.01 * qmax)
        rows.append(f"{t:.0f},{T + random.gauss(0, 0.05):.2f},{T - q / 40:.2f},{q:.3f}")
        t += step
    (HERE / f"RC_{T}C.csv").write_text("\n".join(rows) + "\n", encoding="utf-8")

def dsc(beta, ea=120e3, lnA=20.0, Qd=820.0, T0=30.0, T1=450.0, step=2.0):
    rows = ["Time (min),Temperature (°C),Heat flow (W/g)"]
    a, t, T = 0.0, 0.0, T0
    while T <= T1:
        r = math.exp(lnA - ea / (R * (T + 273.15))) * (1 - a)
        q = Qd * r + random.gauss(0, 0.002)
        rows.append(f"{t / 60:.4f},{T:.3f},{q:.5f}")
        a = min(1.0, a + r * step)
        t += step
        T = T0 + beta / 60 * t
    (HERE / f"DSC_{beta}Kmin.csv").write_text("\n".join(rows) + "\n", encoding="utf-8")

for T in (60, 70, 80):
    iso(T)
for b in (2, 5, 10):
    dsc(b)
print("写好了：", ", ".join(sorted(p.name for p in HERE.glob("*.csv"))))
