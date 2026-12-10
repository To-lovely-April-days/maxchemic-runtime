"""建议服务的测试：真的跑 Ax（慢一点，几秒到几十秒）。"""
from fastapi.testclient import TestClient

from app.main import app

c = TestClient(app)

VARS = [
    {"key": "a.temp", "kind": "range", "min": 250, "max": 350, "decimals": 0, "current": 300},
    {"key": "b.flow", "kind": "range", "min": 0.5, "max": 2.5, "decimals": 2, "current": 1.0},
]


def f(p):  # 假的收率：300 ℃、1.6 附近最好
    return 90 - ((p["a.temp"] - 300) / 20) ** 2 - ((p["b.flow"] - 1.6) / 0.4) ** 2


def test_health():
    r = c.get("/health")
    assert r.status_code == 200 and "Ax" in r.json()["engine"]


def test_init_then_model_and_batch():
    # 还没结果：铺点（不给预计）
    r = c.post("/suggest", json={"variables": VARS, "initialCount": 4, "count": 2, "seed": 1})
    assert r.status_code == 200, r.text
    s = r.json()["suggestions"]
    assert len(s) == 2 and all(x["source"] == "init" and x["mean"] is None for x in s)
    for x in s:
        assert 250 <= x["params"]["a.temp"] <= 350 and float(x["params"]["a.temp"]).is_integer()
        assert 0.5 <= x["params"]["b.flow"] <= 2.5

    # 有 6 次结果：模型挑，带预计和期望提升；一次两组，不和已有的重复
    pts = [{"a.temp": t, "b.flow": fl} for t, fl in [(250, 0.5), (350, 2.5), (280, 1.2), (320, 2.0), (300, 0.8), (260, 2.2)]]
    trials = [{"params": p, "status": "done", "result": f(p)} for p in pts]
    trials.append({"params": {"a.temp": 310, "b.flow": 1.5}, "status": "pending"})
    r = c.post("/suggest", json={"variables": VARS, "initialCount": 4, "count": 2, "seed": 2, "trials": trials})
    assert r.status_code == 200, r.text
    s = r.json()["suggestions"]
    assert len(s) == 2
    for x in s:
        assert x["source"] == "model" and x["mean"] is not None and x["std"] is not None and x["gain"] is not None
        assert x["params"] not in pts
    assert s[0]["params"] != s[1]["params"]


def test_min_direction_choices_and_constraint():
    vars_ = [
        {"key": "a.temp", "kind": "choice", "choices": [250, 300, 350], "decimals": 0, "current": 300},
        {"key": "b.flow", "kind": "range", "min": 0.5, "max": 2.5, "decimals": 1, "current": 1.0},
    ]
    cons = [{"ifKey": "a.temp", "above": 320, "thenKey": "b.flow", "atMost": 1.0}]
    trials = [{"params": {"a.temp": t, "b.flow": fl}, "status": "done", "result": abs(t - 300) + fl}
              for t, fl in [(250, 0.5), (300, 2.0), (350, 1.0), (300, 1.0), (250, 2.5)]]
    r = c.post("/suggest", json={"variables": vars_, "constraints": cons, "direction": "min", "initialCount": 3, "count": 3, "seed": 3, "trials": trials})
    assert r.status_code == 200, r.text
    for x in r.json()["suggestions"]:
        assert x["params"]["a.temp"] in (250, 300, 350)
        assert not (x["params"]["a.temp"] > 320 and x["params"]["b.flow"] > 1.0)


def test_no_variables():
    r = c.post("/suggest", json={"variables": [{"key": "a", "kind": "range", "min": 1, "max": 1, "current": 1}]})
    assert r.status_code == 400


def test_no_results_yet_keeps_spreading():
    # 铺的点都还在跑、等结果：没法拟合，接着铺（不报错）
    trials = [{"params": {"a.temp": 260, "b.flow": 1.0}, "status": "pending"}, {"params": {"a.temp": 330, "b.flow": 2.0}, "status": "pending"}]
    r = c.post("/suggest", json={"variables": VARS, "initialCount": 2, "count": 1, "seed": 4, "trials": trials})
    assert r.status_code == 200, r.text
    x = r.json()["suggestions"][0]
    assert x["source"] == "init" and x["mean"] is None


def test_partial_results_metric_without_values_and_out_of_range():
    # 铺 8 组：2 组有结果、6 组还在等；另外记的数有下限但还没人填；以前在范围外做过一次
    vars_ = VARS + []
    pts = [{"a.temp": 250 + 12 * k, "b.flow": 0.5 + 0.25 * k} for k in range(8)]
    trials = [{"params": p, "status": "done" if k < 2 else "pending", "result": f(p) if k < 2 else None, "metrics": {}} for k, p in enumerate(pts)]
    trials.append({"params": {"a.temp": 400, "b.flow": 1.0}, "status": "done", "result": 99.0})   # 范围外（以前的范围）
    r = c.post("/suggest", json={"variables": vars_, "metrics": [{"name": "选择性 %", "atLeast": 90}], "initialCount": 8, "count": 1, "seed": 5, "trials": trials})
    assert r.status_code == 200, r.text
    x = r.json()["suggestions"][0]
    assert x["source"] == "model" and 250 <= x["params"]["a.temp"] <= 350

