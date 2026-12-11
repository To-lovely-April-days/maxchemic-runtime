"""DOE 建议服务：Ax（BoTorch / GPyTorch）出下一组实验参数。Runtime 通过 HTTP 调这里；这里不碰设备、不存东西。

每次 Runtime 把这个 DOE 的变量、限制、目标和已经有的每一次（做完的带结果，在跑 / 等结果 / 排着的当「还没结果」）整个发过来，
这里现场建一个 Ax 实验、把这些次放进去，要下一组（或几组）。不存状态：Runtime 重启、这里重启都不会对不上。

启动：uvicorn app.main:app --host 127.0.0.1 --port 5090
"""
from __future__ import annotations

import math
import warnings
from typing import Literal

from fastapi import FastAPI, HTTPException
from pydantic import BaseModel, Field

warnings.filterwarnings("ignore")

import ax  # noqa: E402
import botorch  # noqa: E402
from ax import ChoiceParameterConfig, Client, RangeParameterConfig  # noqa: E402

app = FastAPI(title="MaxChemic DOE")

ENGINE = f"Ax {ax.__version__} · BoTorch {botorch.__version__}"


class Variable(BaseModel):
    key: str
    kind: Literal["range", "choice"] = "range"
    min: float | None = None
    max: float | None = None
    choices: list[float] = Field(default_factory=list)
    decimals: int = 2
    current: float = 0.0


class Constraint(BaseModel):
    """「A 超过 above 时 B 不能超过 atMost」：不是线性的，Ax 管不了，这里挑出来以后再查。"""
    ifKey: str
    above: float
    thenKey: str
    atMost: float


class Metric(BaseModel):
    name: str
    atLeast: float | None = None


class Trial(BaseModel):
    params: dict[str, float]
    # done：有结果；pending：在跑 / 等结果 / 排着（Ax 当成还没结果，挑别的地方）；failed：没做成
    status: Literal["done", "pending", "failed"]
    result: float | None = None
    metrics: dict[str, float | None] = Field(default_factory=dict)


class SuggestRequest(BaseModel):
    variables: list[Variable]
    constraints: list[Constraint] = Field(default_factory=list)
    direction: Literal["max", "min"] = "max"
    metrics: list[Metric] = Field(default_factory=list)
    trials: list[Trial] = Field(default_factory=list)
    # 先均匀铺几组（铺够了才用模型）
    initialCount: int = 5
    count: int = Field(1, ge=1, le=8)
    seed: int = 0


class Suggestion(BaseModel):
    params: dict[str, float]
    # init：还在铺点；model：模型挑的
    source: Literal["init", "model"]
    mean: float | None = None
    std: float | None = None
    # 预计比现在最好的多多少（期望提升，原来的单位）
    gain: float | None = None


class SuggestResponse(BaseModel):
    suggestions: list[Suggestion]
    engine: str


@app.get("/health")
def health() -> dict:
    return {"ok": True, "engine": ENGINE, "kinetics": True}


# ---- 反应动力学和热安全（app/kinetics.py，只用 numpy / scipy） ----
from app import kinetics  # noqa: E402


@app.post("/kinetics/fit", response_model=kinetics.FitResponse)
def kinetics_fit(req: kinetics.FitRequest) -> kinetics.FitResponse:
    try:
        return kinetics.fit(req)
    except ValueError as e:
        raise HTTPException(status_code=422, detail=str(e)) from e


@app.post("/kinetics/safety", response_model=kinetics.SafetyResponse)
def kinetics_safety(req: kinetics.SafetyRequest) -> kinetics.SafetyResponse:
    try:
        return kinetics.safety(req)
    except ValueError as e:
        raise HTTPException(status_code=422, detail=str(e)) from e


def _name(i: int) -> str:
    return f"x{i}"


def _allowed(cs: list[Constraint], p: dict[str, float]) -> bool:
    return all(not (p.get(c.ifKey, -math.inf) > c.above and p.get(c.thenKey, -math.inf) > c.atMost) for c in cs)


def _round(v: Variable, x: float) -> float:
    if v.kind == "choice" and v.choices:
        return min(v.choices, key=lambda c: abs(c - x))
    lo = v.min if v.min is not None else v.current
    hi = v.max if v.max is not None else v.current
    r = round(x, max(0, min(6, v.decimals)))
    return min(max(r, min(lo, hi)), max(lo, hi))


def _ei(mean: float, std: float, best: float) -> float:
    """期望提升（已经换成越大越好）。"""
    if std <= 1e-12:
        return max(0.0, mean - best)
    z = (mean - best) / std
    pdf = math.exp(-0.5 * z * z) / math.sqrt(2 * math.pi)
    cdf = 0.5 * (1 + math.erf(z / math.sqrt(2)))
    return (mean - best) * cdf + std * pdf


@app.post("/suggest", response_model=SuggestResponse)
def suggest(req: SuggestRequest) -> SuggestResponse:
    try:
        return _suggest(req)
    except HTTPException:
        raise
    except Exception as ex:  # Ax 自己的错（数据不够、限制矛盾……）：告诉 Runtime 为什么，不是 500
        raise HTTPException(422, f"Ax 挑不出下一组：{type(ex).__name__}: {str(ex)[:300]}")


def _suggest(req: SuggestRequest) -> SuggestResponse:
    # 范围是一个点的、没有选项的：不交给 Ax（固定住，原样带回去）
    active: list[tuple[int, Variable]] = []
    fixed: dict[str, float] = {}
    for i, v in enumerate(req.variables):
        if v.kind == "choice":
            vals = sorted(set(v.choices))
            if len(vals) >= 2:
                active.append((i, v))
            else:
                fixed[v.key] = vals[0] if vals else v.current
        else:
            lo, hi = v.min, v.max
            if lo is not None and hi is not None and hi > lo:
                active.append((i, v))
            else:
                fixed[v.key] = lo if lo is not None else v.current
    if not active:
        raise HTTPException(400, "没有能变的变量")

    params = []
    is_int: dict[str, bool] = {}
    for i, v in active:
        is_int[_name(i)] = v.kind != "choice" and v.decimals <= 0 and float(v.min).is_integer() and float(v.max).is_integer()
    for i, v in active:
        if v.kind == "choice":
            params.append(ChoiceParameterConfig(name=_name(i), values=sorted(set(v.choices)), parameter_type="float", is_ordered=True))
        elif is_int[_name(i)]:
            params.append(RangeParameterConfig(name=_name(i), bounds=(int(v.min), int(v.max)), parameter_type="int"))
        else:
            params.append(RangeParameterConfig(name=_name(i), bounds=(float(v.min), float(v.max)), parameter_type="float"))

    sign = -1.0 if req.direction == "min" else 1.0
    metric_names = {m.name: f"m{k}" for k, m in enumerate(req.metrics)}

    def in_space(p: dict[str, float]) -> bool:
        # 范围改窄以后，以前在范围外做的几次：不放进 Ax（夹到边上会把模型带偏）
        for _, v in active:
            x = p.get(v.key, v.current)
            if v.kind == "choice":
                if not any(abs(x - c) < 1e-9 for c in v.choices):
                    return False
            elif x < v.min - 1e-9 or x > v.max + 1e-9:
                return False
        return True

    usable = [t for t in req.trials if in_space(t.params)]
    done_trials = [t for t in usable if t.status == "done" and t.result is not None and math.isfinite(t.result)]
    n_done = len(done_trials)
    # 另外记的数要有 2 次以上的值才当限制用（还没人填的不当限制，不然 Ax 拟合不了）
    limited = [m for m in req.metrics if m.atLeast is not None
               and sum(1 for t in done_trials if t.metrics.get(m.name) is not None) >= 2]
    client = Client(random_seed=req.seed)
    client.configure_experiment(parameters=params, name="doe")
    client.configure_optimization(
        objective="-objective" if req.direction == "min" else "objective",
        outcome_constraints=[f"{metric_names[m.name]} >= {m.atLeast}" for m in limited] or None,
    )
    # 有结果的到 2 次就用模型（铺点的预算算已经有的这些）；不到 2 次接着铺点
    if n_done >= 2:
        client.configure_generation_strategy(
            initialization_budget=max(1, len(usable)),
            initialization_random_seed=req.seed,
            use_existing_trials_for_initialization=True,
            initialize_with_center=False,
            min_observed_initialization_trials=2,
            allow_exceeding_initialization_budget=False,
        )
    else:
        client.configure_generation_strategy(
            initialization_budget=max(req.initialCount, len(usable) + req.count),
            initialization_random_seed=req.seed,
            use_existing_trials_for_initialization=True,
            initialize_with_center=False,
            min_observed_initialization_trials=0,
            allow_exceeding_initialization_budget=True,
        )

    def to_ax(p: dict[str, float]) -> dict[str, float | int]:
        out: dict[str, float | int] = {}
        for i, v in active:
            x = p.get(v.key, v.current)
            if v.kind == "choice":
                x = min(sorted(set(v.choices)), key=lambda c: abs(c - x))
            else:
                x = min(max(x, v.min), v.max)
            out[_name(i)] = int(round(x)) if is_int[_name(i)] else float(x)
        return out

    batch: list[dict[str, float]] = []
    best: float | None = None
    for t in usable:
        idx = client.attach_trial(parameters=to_ax(t.params))
        if t.status == "done" and t.result is not None and math.isfinite(t.result):
            data: dict[str, float] = {"objective": t.result}
            for m in limited:
                mv = t.metrics.get(m.name)
                if mv is not None and math.isfinite(mv):
                    data[metric_names[m.name]] = mv
            client.complete_trial(trial_index=idx, raw_data=data)
            ok = all(t.metrics.get(m.name) is not None and t.metrics[m.name] >= m.atLeast for m in limited)
            if ok:
                best = sign * t.result if best is None else max(best, sign * t.result)
        elif t.status == "failed":
            client.mark_trial_failed(trial_index=idx, failed_reason="没做成")
        # pending：留着不完成，Ax 当成在跑（挑下一组时避开）

    done = n_done
    out: list[Suggestion] = []
    for _ in range(4):  # 限制（A 超过多少时 B 不能超过多少）Ax 管不了：挑出来不合格的标成没做成，再挑
        need = req.count - len(out)
        if need <= 0:
            break
        got = client.get_next_trials(max_trials=need)
        cands = []
        for idx, axp in got.items():
            p = dict(fixed)
            for i, v in active:
                p[v.key] = _round(v, float(axp[_name(i)]))
            # 和以前做过的一样（取整以后）也可以：在最好的地方再做一次也是有用的；只是同一批里不重复
            dup = any(all(abs(p[k] - e.get(k, math.nan)) < 1e-9 for k in p) for e in batch)
            if not _allowed(req.constraints, p) or dup:
                client.mark_trial_failed(trial_index=idx, failed_reason="不合限制")
                continue
            batch.append(p)
            cands.append((idx, p, axp))
        preds: list[dict | None] = [None] * len(cands)
        if cands and done >= 2:
            try:
                preds = client.predict(points=[axp for _, _, axp in cands])
            except Exception:  # 模型还没拟合（还在铺点）：不给预计
                preds = [None] * len(cands)
        for (idx, p, _), pr in zip(cands, preds):
            mean = std = gain = None
            if pr and "objective" in pr:
                mean, sem = pr["objective"]
                std = float(sem) if sem is not None and math.isfinite(sem) else None
                mean = float(mean)
                if best is not None and std is not None:
                    gain = _ei(sign * mean, std, best)
            source = "init" if done < max(1, req.initialCount) and mean is None else "model"
            out.append(Suggestion(params=p, source=source, mean=mean, std=std, gain=gain))
    if not out:
        raise HTTPException(409, "挑不出新的一组：能试的组合都试过了，或者限制太紧")
    return SuggestResponse(suggestions=out, engine=ENGINE)
