import { useEffect, useMemo, useState } from "react";
import { api } from "../../api/rest";
import { useLive, useTagSubscription } from "../../api/live";
import type { DoeCandidatesDto, DoeConstraintDto, DoeDto, DoeMetricDto, DoeObjectiveDto, DoeVariableDto, ProjectSummaryDto } from "../../api/types";
import { duration } from "../../app/format";
import { ErrLine, Seg } from "../../app/dialog";
import { useControl } from "../../app/control";
import { P } from "../../app/permissions";
import { goDoe } from "../../app/router";
import { css } from "../../design/css";
import { t as tt } from "../../i18n";
import { EngineLine, fmt, localInput, SpreadPreview, StopAtPick, stopAtIso } from "./ui";

/**
 * 新建 DOE / 改草稿（#/doe/new、#/doe/<草稿 ID>，画板 Helm-DoeNew）：左边从流程里挑变量，中间定范围、限制、目标，右边定怎么试。
 * 变量只能是流程某一步里的数（设备命令的参数、等待时长、重复次数、「设变量」设成的固定数）；运行中算出来的流程变量不能当 DOE 变量。
 */

type VarForm = { v: DoeVariableDto; kind: "range" | "choice"; min: string; max: string; choices: string[] };
type ConsForm = { ifKey: string; above: string; thenKey: string; atMost: string };

const n = (s: string) => (s.trim() === "" ? NaN : Number(s));
const ok = (s: string) => Number.isFinite(n(s));

function Input({ value, onChange, label, width = 90, bad, unit }: { value: string; onChange: (v: string) => void; label: string; width?: number; bad?: boolean; unit?: string | null }) {
  return (
    <div className="pv" style={{ ...css("height: 34px"), width, boxShadow: bad ? "inset 0 0 0 1.5px #C42626" : undefined }}>
      <input className="mono" value={value} onChange={(e) => onChange(e.target.value)} aria-label={tt(label)} inputMode="decimal" />
      {unit ? <span className="unit">{unit}</span> : null}
    </div>
  );
}

export function DoeNew({ id }: { id: string }) {
  const control = useControl();
  const whyEdit = control.whyFor(P.DoeEdit);
  const whyStart = control.why();
  const q = new URLSearchParams(location.hash.split("?")[1] ?? "");
  const [projects, setProjects] = useState<ProjectSummaryDto[]>([]);
  const [projectId, setProjectId] = useState(q.get("project") ?? "");
  const [cand, setCand] = useState<DoeCandidatesDto | null>(null);
  const [draft, setDraft] = useState<DoeDto | null>(null);
  const [name, setName] = useState("");
  const [vars, setVars] = useState<VarForm[]>([]);
  const [cons, setCons] = useState<ConsForm[]>([]);
  const [obj, setObj] = useState<DoeObjectiveDto>({ name: "收率", unit: "%", direction: "max", source: "manual", tag: null, aggregate: "last" });
  const [metrics, setMetrics] = useState<DoeMetricDto[]>([]);
  const [initial, setInitial] = useState("6");
  const [maxTrials, setMaxTrials] = useState("20");
  const [noImprove, setNoImprove] = useState("5");
  // 几组同时跑：同一个流程在别的设备上的几个项目（步骤一样，比如复制一份换成 2 号釜）
  const [parallel, setParallel] = useState("1");
  const [lanes, setLanes] = useState<string[]>([]);
  const [atOn, setAtOn] = useState(false);
  const [at, setAt] = useState(localInput(null));
  const [err, setErr] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [loaded, setLoaded] = useState(false);
  const devices = useLive((s) => s.devices);
  const tags = useLive((s) => s.tags);
  useTagSubscription(devices.map((d) => d.id));

  const fill = (d: DoeDto, copy: boolean) => {
    setProjectId(d.projectId);
    setName(copy ? d.name + " · 再来一次" : d.name);
    setVars(d.variables.map((v) => ({ v, kind: v.kind, min: v.min != null ? String(v.min) : "", max: v.max != null ? String(v.max) : "", choices: v.choices.map(String) })));
    setCons(d.constraints.map((c) => ({ ifKey: c.ifKey, above: String(c.above), thenKey: c.thenKey, atMost: String(c.atMost) })));
    setObj(d.objective);
    setMetrics(d.metrics);
    setInitial(String(d.initialCount));
    setMaxTrials(String(d.maxTrials));
    setNoImprove(String(d.stopAfterNoImprove));
    setParallel(String(d.parallel ?? 1));
    setLanes(d.lanes ?? []);
    setAtOn(d.stopAt != null);
    setAt(localInput(d.stopAt));
  };

  useEffect(() => {
    api.projects().then((ps) => { setProjects(ps); setProjectId((x) => x || ps.find((p) => p.nodeCount > 0)?.id || ""); }, (e: Error) => setErr(e.message));
    if (id !== "new") api.doe(id).then((d) => { setDraft(d); fill(d, false); setLoaded(true); }, (e: Error) => setErr(e.message));
    else if (q.get("from")) api.doe(q.get("from")!).then((d) => { fill(d, true); setLoaded(true); }, (e: Error) => setErr(e.message));
    else setLoaded(true);
  }, [id]); // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => {
    if (!projectId) { setCand(null); return; }
    setCand(null);
    api.doeCandidates(projectId).then((c) => {
      setCand(c);
      setName((x) => x || `找${c.projectName}的最高收率`);
    }, (e: Error) => setErr(e.message));
  }, [projectId]);

  const picked = (key: string) => vars.find((x) => x.v.key === key);
  const toggle = (v: DoeVariableDto) => setVars((xs) => (xs.some((x) => x.v.key === v.key) ? xs.filter((x) => x.v.key !== v.key)
    : [...xs, { v, kind: "range", min: v.min != null ? String(v.min) : "", max: v.max != null ? String(v.max) : "", choices: [String(v.current)] }]));
  const setVar = (key: string, p: Partial<VarForm>) => setVars((xs) => xs.map((x) => (x.v.key === key ? { ...x, ...p } : x)));

  const varBad = (f: VarForm) => f.kind === "range"
    ? !ok(f.min) || !ok(f.max) || n(f.max) <= n(f.min) || (f.v.hardMin != null && n(f.min) < f.v.hardMin) || (f.v.hardMax != null && n(f.max) > f.v.hardMax)
    : f.choices.filter((c) => ok(c)).length < 2 || f.choices.some((c) => c.trim() !== "" && !ok(c));
  const consBad = (c: ConsForm) => !c.ifKey || !c.thenKey || c.ifKey === c.thenKey || !ok(c.above) || !ok(c.atMost);
  const nInit = n(initial), nMax = n(maxTrials), nNo = n(noImprove), nPar = n(parallel);
  const useLanes = lanes.filter((l) => l !== projectId);
  const parBad = !(Number.isInteger(nPar) && nPar >= 1 && nPar <= 8 && nPar <= 1 + useLanes.length);
  const countsBad = !(Number.isInteger(nMax) && nMax >= 1 && nMax <= 200) || !(Number.isInteger(nInit) && nInit >= 1 && nInit <= nMax) || !(Number.isInteger(nNo) && nNo >= 0) || parBad;
  const tagLanes = obj.source === "tag" && useLanes.length > 0;   // 从数据里算的是一台设备的数：不能分到别的设备上
  const objBad = !obj.name.trim() || (obj.source === "tag" && !obj.tag) || tagLanes;
  const atIso = atOn ? stopAtIso(at) : null;
  const anyBad = !name.trim() || !projectId || !vars.length || vars.some(varBad) || cons.some(consBad) || countsBad || objBad || (atOn && atIso == null);

  const build = (): DoeDto => ({
    ...(draft ?? { status: "Draft", createdBy: "", createdAt: new Date().toISOString(), startedAt: null, endedAt: null, trials: [], changes: [], pauseAfterCurrent: false, parentId: null, held: null }),
    id: draft?.id ?? "", name: name.trim(), projectId, projectName: cand?.projectName ?? "",
    variables: vars.map((f) => ({ ...f.v, kind: f.kind, min: f.kind === "range" ? n(f.min) : null, max: f.kind === "range" ? n(f.max) : null,
      choices: f.kind === "choice" ? f.choices.filter(ok).map(Number) : [] })),
    constraints: cons.map((c) => ({ ifKey: c.ifKey, above: n(c.above), thenKey: c.thenKey, atMost: n(c.atMost) } as DoeConstraintDto)),
    objective: { ...obj, name: obj.name.trim() }, metrics: metrics.filter((m) => m.name.trim()),
    initialCount: nInit, maxTrials: nMax, stopAfterNoImprove: nNo, stopBelowGain: draft?.stopBelowGain ?? null, stopAt: atIso,
    parallel: nPar, lanes: useLanes.length ? useLanes : null,
  });

  const save = async (start: boolean) => {
    setBusy(true);
    setErr(null);
    try {
      let d = await api.saveDoe(build());
      // 存上了：之后再点就是改这份草稿（开始失败时也不会再建一份）
      setDraft(d);
      if (start) {
        d = await api.doeStart(d.id);
        location.hash = `#/doe/${encodeURIComponent(d.id)}?started=${Date.now()}`;
      } else goDoe(d.id);
    } catch (e) {
      setErr((e as Error).message);
    } finally {
      setBusy(false);
    }
  };

  const minutes = cand?.minutesPerRun ?? null;
  const groups = useMemo(() => cand?.candidates ?? [], [cand]);
  const flowTags = Object.values(tags).filter((t) => typeof t.value === "number");
  const varLabel = (key: string) => vars.find((x) => x.v.key === key)?.v.label ?? key;

  if (!loaded) return <main className="page"><div className="muted" style={css("padding: 20px")}>{err ? tt("读不到：") + err : tt("在读…")}</div></main>;

  return (
    <main className="page" style={css("flex: 1 1 auto; min-height: 0; position: relative")}>
      <section className="card" style={css("display: flex; align-items: center; gap: 16px; flex: none")}>
        <button type="button" className="round line" title={tt("回到 DOE 列表")} aria-label={tt("返回")} onClick={() => goDoe()}>
          <span className="ms" aria-hidden="true" style={css("font-size: 20px;")}>{"arrow_back"}</span>
        </button>
        <div style={css("min-width: 0; flex: 1")}>
          <div className="muted" style={css("font-size: 11px")}>{tt(draft ? "DOE / 草稿" : "DOE / 新建")}</div>
          <div style={css("display: flex; align-items: center; gap: 6px")}>
            <input value={name} onChange={(e) => setName(e.target.value)} aria-label={tt("名字")} placeholder={tt("给这个 DOE 起个名字")}
              style={css("font-size: 20px; font-weight: 700; border: none; background: transparent; outline: none; min-width: 0; flex: 1; font-family: inherit; color: var(--text)")} />
            <span className="ms line" aria-hidden="true" style={css("font-size: 18px; color: var(--muted)")}>{"edit"}</span>
          </div>
        </div>
        <span className="muted" style={css("font-size: 12px")}>{tt(`${vars.length} 个变量 · 1 个目标 · 最多 ${ok(maxTrials) ? maxTrials : "—"} 次`)}</span>
        {draft ? (
          <button type="button" className="btn line" style={css("color: #C42626")} disabled={busy || !!whyEdit} title={whyEdit ? tt(whyEdit) : tt("草稿移到 DOE 文件夹里的回收站")}
            onClick={() => { if (confirm(tt(`删掉草稿「${draft.name}」？`))) { setBusy(true); api.deleteDoe(draft.id).then(() => goDoe(), (e: Error) => { setErr(e.message); setBusy(false); }); } }}>
            <span className="ms" aria-hidden="true" style={css("font-size: 18px;")}>{"delete"}</span>{tt("删掉草稿")}
          </button>
        ) : null}
        <button type="button" className="btn line" disabled={busy || anyBad || !!whyEdit} title={whyEdit ? tt(whyEdit) : undefined} onClick={() => void save(false)}>
          <span className="ms" aria-hidden="true" style={css("font-size: 18px;")}>{"save"}</span>{tt("存草稿")}
        </button>
        <button type="button" className="btn primary" style={css("background: var(--text)")} disabled={busy || anyBad || !!whyEdit || !!whyStart}
          title={whyEdit ? tt(whyEdit) : whyStart ? tt(whyStart) : undefined} onClick={() => void save(true)}>
          <span className="ms" aria-hidden="true" style={css("font-size: 18px;")}>{"play_arrow"}</span>{nPar > 1 && !parBad ? tt(`开始，先一起跑 ${nPar} 组`) : tt("开始，先跑第 1 组")}
        </button>
      </section>
      {err ? <div className="check err" style={css("flex: none")}><span className="ms" aria-hidden="true">{"error"}</span><span style={css("flex: 1")}>{err}</span></div> : null}
      <div className="row" style={css("flex: 1 1 auto; min-height: 0; align-items: stretch")}>
        {/* 改哪些 */}
        <section className="card" style={css("width: 330px; flex: none; display: flex; flex-direction: column; min-height: 0")}>
          <div style={css("display: flex; align-items: baseline; gap: 8px")}>
            <h3 style={css("margin: 0")}>{tt("改哪些")}</h3>
            <span className="muted" style={css("font-size: 12px")}>{tt(`从流程里挑 · 选了 ${vars.length} 个`)}</span>
          </div>
          <select value={projectId} onChange={(e) => { setProjectId(e.target.value); setVars([]); setCons([]); }} aria-label={tt("用哪个流程")} disabled={!!draft}
            style={css("margin-top: 10px; height: 44px; border-radius: 12px; border: 1px solid var(--edge); background: #fff; padding: 0 10px; font-weight: 600")}>
            {!projects.length ? <option value="">{tt("还没有项目")}</option> : null}
            {projects.map((p) => <option key={p.id} value={p.id}>{`${p.flowName || p.name} · ${p.name}`}</option>)}
          </select>
          <div className="muted" style={css("font-size: 11.5px; margin-top: 4px")}>
            {cand ? tt(`${cand.version ? `跑发布的 ${cand.version}` : "没发布过，跑草稿"} · ${cand.stepCount} 步${minutes != null ? ` · 约 ${Math.round(minutes)} min` : ""}`) : tt("在读这个流程…")}
          </div>
          <div style={css("flex: 1; min-height: 0; overflow: auto; margin-top: 10px")}>
            <div style={css("font-size: 12px; color: var(--text-2); margin: 4px 0")}>{tt("步骤里写的数")}</div>
            {cand && !groups.length ? <div className="muted" style={css("font-size: 12px")}>{tt("这个流程里没有能改的数（设备命令的数字参数、等待时长、重复次数、「设变量」设成的固定数）")}</div> : null}
            {groups.map((v) => {
              const on = !!picked(v.key);
              return (
                <button key={v.key} type="button" onClick={() => toggle(v)}
                  style={css(`display: flex; align-items: center; gap: 10px; width: 100%; text-align: left; padding: 8px 10px; border-radius: 10px; ${on ? "background: #F2F3F6" : ""}`)}>
                  <span style={css(`width: 18px; height: 18px; border-radius: 5px; flex: none; display: inline-flex; align-items: center; justify-content: center; ${on ? "background: var(--text)" : "box-shadow: inset 0 0 0 1.5px #BFC4CC"}`)}>
                    {on ? <span className="ms" aria-hidden="true" style={css("font-size: 14px; color: #fff")}>{"check"}</span> : null}
                  </span>
                  <span style={css("flex: 1; min-width: 0")}>
                    <span style={css(`display: block; font-size: 13px; font-weight: ${on ? 600 : 500}`)}>{v.label}</span>
                    <span style={css("display: block; font-size: 11.5px; color: var(--muted); white-space: nowrap; overflow: hidden; text-overflow: ellipsis")}>{v.step}</span>
                  </span>
                  <span className="mono" style={css("font-size: 12px; color: var(--text-2); flex: none")}>{`${fmt(v.current, v.decimals)}${v.unit ? " " + v.unit : ""}`}</span>
                </button>
              );
            })}
          </div>
          <div className="muted" style={css("font-size: 11.5px; padding-top: 8px; border-top: 1px solid var(--line-soft)")}>
            {tt("没勾的照流程里写的跑。变量越多要做的次数越多，一般 2–6 个比较合适。流程变量要是「设变量」设成固定数的才能当变量，运行中算出来的不行。")}
          </div>
        </section>
        {/* 范围、限制、目标 */}
        <section className="card" style={css("flex: 1; min-width: 0; overflow: auto")}>
          <div style={css("display: flex; align-items: baseline; gap: 8px")}>
            <h3 style={css("margin: 0")}>{tt("每个变量的范围")}</h3>
            <span className="muted" style={css("font-size: 12px")}>{tt("只会在这个范围里试")}</span>
          </div>
          {!vars.length ? <div className="muted" style={css("font-size: 12.5px; padding: 14px 0")}>{tt("先在左边勾几个变量")}</div> : null}
          {vars.map((f) => {
            const bad = varBad(f);
            return (
              <div key={f.v.key} style={css("display: grid; grid-template-columns: 170px 150px 1fr 70px; gap: 12px; align-items: center; padding: 10px 0; border-bottom: 1px solid var(--line-soft)")}>
                <div style={css("min-width: 0")}>
                  <div style={css("font-size: 13px; font-weight: 600")}>{f.v.label}</div>
                  <div className="muted" style={css("font-size: 11px")}>
                    {tt(`现在 ${fmt(f.v.current, f.v.decimals)}${f.v.hardMin != null || f.v.hardMax != null ? ` · 设备 ${f.v.hardMin ?? "—"}–${f.v.hardMax ?? "—"}` : ""}`)}
                  </div>
                </div>
                <Seg value={f.kind} onPick={(k) => setVar(f.v.key, { kind: k })} options={[{ id: "range", label: "连续" }, { id: "choice", label: "选几个" }]} />
                {f.kind === "range" ? (
                  <div style={css("display: flex; align-items: center; gap: 8px")}>
                    <Input value={f.min} onChange={(v) => setVar(f.v.key, { min: v })} label={`${f.v.label} 最小`} bad={bad} />
                    <span className="muted">{tt("到")}</span>
                    <Input value={f.max} onChange={(v) => setVar(f.v.key, { max: v })} label={`${f.v.label} 最大`} bad={bad} />
                  </div>
                ) : (
                  <div style={css("display: flex; align-items: center; gap: 6px; flex-wrap: wrap")}>
                    {f.choices.map((c, i) => (
                      <Input key={i} value={c} width={64} onChange={(v) => setVar(f.v.key, { choices: f.choices.map((x, j) => (j === i ? v : x)) })} label={`${f.v.label} 第 ${i + 1} 个值`} bad={c.trim() !== "" && !ok(c)} />
                    ))}
                    <button type="button" className="round line" style={css("width: 30px; height: 30px")} title={tt("加一个值")} aria-label={tt("加一个值")} onClick={() => setVar(f.v.key, { choices: [...f.choices, ""] })}>
                      <span className="ms" aria-hidden="true" style={css("font-size: 16px;")}>{"add"}</span>
                    </button>
                  </div>
                )}
                <span className="muted" style={css("font-size: 12px")}>{f.v.unit ?? ""}</span>
              </div>
            );
          })}
          {vars.length >= 2 ? (
            <div style={css("margin-top: 10px")}>
              {cons.map((c, i) => (
                <div key={i} style={css("display: flex; align-items: center; gap: 8px; font-size: 12.5px; margin-top: 6px; flex-wrap: wrap")}>
                  <select value={c.ifKey} onChange={(e) => setCons(cons.map((x, j) => (j === i ? { ...x, ifKey: e.target.value } : x)))} aria-label={tt("哪个变量")} style={css("height: 32px; border-radius: 8px; border: 1px solid var(--edge); background: #fff")}>
                    {vars.map((v) => <option key={v.v.key} value={v.v.key}>{v.v.label}</option>)}
                  </select>
                  <span>{tt("高于")}</span>
                  <Input value={c.above} onChange={(v) => setCons(cons.map((x, j) => (j === i ? { ...x, above: v } : x)))} label="高于多少" width={80} bad={!ok(c.above)} />
                  <span>{tt("时，")}</span>
                  <select value={c.thenKey} onChange={(e) => setCons(cons.map((x, j) => (j === i ? { ...x, thenKey: e.target.value } : x)))} aria-label={tt("另一个变量")} style={css("height: 32px; border-radius: 8px; border: 1px solid var(--edge); background: #fff")}>
                    {vars.map((v) => <option key={v.v.key} value={v.v.key}>{v.v.label}</option>)}
                  </select>
                  <span>{tt("不超过")}</span>
                  <Input value={c.atMost} onChange={(v) => setCons(cons.map((x, j) => (j === i ? { ...x, atMost: v } : x)))} label="不超过多少" width={80} bad={!ok(c.atMost)} />
                  {c.ifKey === c.thenKey ? <span style={css("color: #C42626; font-size: 12px")}>{tt("要两个不同的变量")}</span> : null}
                  <button type="button" className="link" style={css("color: var(--muted)")} aria-label={tt("删掉这条限制")} onClick={() => setCons(cons.filter((_, j) => j !== i))}>
                    <span className="ms" aria-hidden="true" style={css("font-size: 16px;")}>{"close"}</span>
                  </button>
                </div>
              ))}
              <button type="button" className="link" style={css("font-size: 12.5px; color: var(--text); margin-top: 8px")}
                onClick={() => setCons([...cons, { ifKey: vars[0].v.key, above: vars[0].max, thenKey: vars[1].v.key, atMost: vars[1].max }])}>
                <span className="ms" aria-hidden="true" style={css("font-size: 15px;")}>{"add"}</span>{tt("加一条限制（比如炉温高的时候流速别太快）")}
              </button>
            </div>
          ) : null}

          <div style={css("display: flex; align-items: baseline; gap: 8px; margin-top: 22px")}>
            <h3 style={css("margin: 0")}>{tt("要它变好的是什么")}</h3>
            <span className="muted" style={css("font-size: 12px")}>{tt("目标")}</span>
          </div>
          <div style={css("display: grid; grid-template-columns: 170px 1fr; gap: 12px; align-items: center; padding: 10px 0")}>
            <div style={css("display: flex; gap: 6px")}>
              <div className="pv" style={css("height: 34px; flex: 1")}><input value={obj.name} onChange={(e) => setObj({ ...obj, name: e.target.value })} aria-label={tt("目标的名字")} /></div>
              <div className="pv" style={css("height: 34px; width: 54px")}><input value={obj.unit ?? ""} onChange={(e) => setObj({ ...obj, unit: e.target.value || null })} aria-label={tt("目标的单位")} /></div>
            </div>
            <div style={css("display: flex; gap: 10px; align-items: center; flex-wrap: wrap")}>
              <Seg value={obj.direction} onPick={(d) => setObj({ ...obj, direction: d })} options={[{ id: "max", label: "越大越好" }, { id: "min", label: "越小越好" }]} />
              <span className="muted" style={css("font-size: 12px")}>{tt("从哪来")}</span>
              <Seg value={obj.source} onPick={(s) => setObj({ ...obj, source: s })} options={[{ id: "manual", label: "每次跑完人工填" }, { id: "tag", label: "从数据里算" }]} />
            </div>
          </div>
          {obj.source === "tag" ? (
            <div style={css("display: flex; gap: 8px; align-items: center; font-size: 12.5px")}>
              <select value={obj.tag ?? ""} onChange={(e) => setObj({ ...obj, tag: e.target.value || null })} aria-label={tt("用哪个读数")} style={css("height: 34px; border-radius: 8px; border: 1px solid var(--edge); background: #fff; min-width: 240px")}>
                <option value="">{tt(flowTags.length ? "选一个读数" : "没有读数（先部署项目）")}</option>
                {flowTags.map((t) => <option key={t.tag} value={t.tag}>{`${devices.find((d) => d.id === t.deviceId)?.name ?? t.deviceId} ${t.displayName || t.name}${t.unit ? ` (${t.unit})` : ""}`}</option>)}
                {obj.tag && !flowTags.some((t) => t.tag === obj.tag) ? <option value={obj.tag}>{obj.tag}</option> : null}
              </select>
              <span>{tt("这次运行记下的")}</span>
              <Seg value={obj.aggregate ?? "last"} onPick={(a) => setObj({ ...obj, aggregate: a })} options={[{ id: "last", label: "最后的值" }, { id: "max", label: "最大" }, { id: "min", label: "最小" }, { id: "avg", label: "平均" }]} />
            </div>
          ) : (
            <div className="muted" style={css("font-size: 12px")}>{tt("比如做完送 HPLC，结果出来再填。没填之前，下一组建议先按已有的结果给，填了以后重新算。")}</div>
          )}
          {metrics.map((m, i) => (
            <div key={i} style={css("display: flex; gap: 8px; align-items: center; margin-top: 8px; font-size: 12.5px")}>
              <span className="muted">{tt("另外记")}</span>
              <div className="pv" style={css("height: 32px; width: 120px")}><input value={m.name} onChange={(e) => setMetrics(metrics.map((x, j) => (j === i ? { ...x, name: e.target.value } : x)))} aria-label={tt("另外记的数的名字")} placeholder={tt("选择性")} /></div>
              <div className="pv" style={css("height: 32px; width: 54px")}><input value={m.unit ?? ""} onChange={(e) => setMetrics(metrics.map((x, j) => (j === i ? { ...x, unit: e.target.value || null } : x)))} aria-label={tt("单位")} placeholder="%" /></div>
              <span className="muted">{tt("至少（选填，填了就是限制）")}</span>
              <Input value={m.atLeast != null ? String(m.atLeast) : ""} width={70} label="至少多少"
                onChange={(v) => setMetrics(metrics.map((x, j) => (j === i ? { ...x, atLeast: v.trim() === "" ? null : Number(v) } : x)))} bad={m.atLeast != null && !Number.isFinite(m.atLeast)} />
              <button type="button" className="link" style={css("color: var(--muted)")} aria-label={tt("删掉")} onClick={() => setMetrics(metrics.filter((_, j) => j !== i))}>
                <span className="ms" aria-hidden="true" style={css("font-size: 16px;")}>{"close"}</span>
              </button>
            </div>
          ))}
          <button type="button" className="link" style={css("font-size: 12.5px; color: var(--text); margin-top: 8px")} onClick={() => setMetrics([...metrics, { name: "", unit: "%", atLeast: null }])}>
            <span className="ms" aria-hidden="true" style={css("font-size: 15px;")}>{"add"}</span>{tt("另外记一个数（比如选择性、纯度）")}
          </button>

          <h3 style={css("margin: 22px 0 6px")}>{tt("跑的时候照样管着")}</h3>
          <div style={css("display: flex; align-items: baseline; gap: 10px; padding: 7px 0; border-bottom: 1px solid var(--line-soft); font-size: 12.5px")}>
            <span className="muted">{tt("自动停下的条件")}</span><span style={css("flex: 1")}></span>
            <span style={css("font-weight: 500; text-align: right")}>{tt("跟平常跑流程一样：联锁、报警、急停照常管")}</span>
          </div>
          <div style={css("display: flex; align-items: baseline; gap: 10px; padding: 7px 0; border-bottom: 1px solid var(--line-soft); font-size: 12.5px")}>
            <span className="muted">{tt("某一次出错了")}</span><span style={css("flex: 1")}></span>
            <span style={css("font-weight: 500; text-align: right")}>{tt("这一次记成「没做成」，不算进模型，接着下一次")}</span>
          </div>
          <div style={css("display: flex; align-items: baseline; gap: 10px; padding: 7px 0; border-bottom: 1px solid var(--line-soft); font-size: 12.5px")}>
            <span className="muted">{tt("开始不了（部署不上）")}</span><span style={css("flex: 1")}></span>
            <span style={css("font-weight: 500; text-align: right")}>{tt("DOE 暂停，报一条警告，等人来看")}</span>
          </div>
        </section>
        {/* 怎么试 */}
        <section className="card" style={css("width: 380px; flex: none; overflow: auto")}>
          <h3 style={css("margin: 0 0 8px")}>{tt("怎么试")}</h3>
          {([
            ["先均匀铺几组", initial, setInitial, "组", Number.isInteger(nInit) && nInit >= 1 && nInit <= (Number.isFinite(nMax) ? nMax : 200)],
            ["最多做几次", maxTrials, setMaxTrials, "次", Number.isInteger(nMax) && nMax >= 1 && nMax <= 200],
            ["连着几次没变好就停下来问人", noImprove, setNoImprove, "次", Number.isInteger(nNo) && nNo >= 0],
          ] as const).map(([label, value, set, unit, good]) => (
            <div key={label} style={css("display: flex; align-items: center; gap: 10px; padding: 6px 0; border-bottom: 1px solid var(--line-soft); font-size: 12.5px")}>
              <span className="muted" style={css("flex: 1")}>{tt(label)}</span>
              <Input value={value} onChange={set} label={label} width={70} bad={!good} />
              <span className="muted" style={css("width: 20px")}>{tt(unit)}</span>
            </div>
          ))}
          <div style={css("padding: 6px 0; border-bottom: 1px solid var(--line-soft)")}>
            <StopAtPick on={atOn} onOn={setAtOn} value={at} onValue={setAt} />
            <div className="muted" style={css("font-size: 11.5px; margin-top: 2px")}>{tt("到点做完正在跑的这一次就停下来问人，不是直接结束")}</div>
          </div>
          <div style={css("display: flex; align-items: center; gap: 10px; padding: 6px 0; border-bottom: 1px solid var(--line-soft); font-size: 12.5px")}>
            <span className="muted" style={css("flex: 1")}>{tt("同时跑几组")}</span>
            <Input value={parallel} onChange={setParallel} label="同时跑几组" width={70} bad={parBad} />
            <span className="muted" style={css("width: 20px")}>{tt("组")}</span>
          </div>
          <div style={css("padding: 7px 0; border-bottom: 1px solid var(--line-soft); font-size: 12.5px")}>
            <div className="muted">{tt("还能在这些项目上跑（同一个流程在别的设备上）")}</div>
            <div style={css("display: flex; flex-wrap: wrap; gap: 6px; margin-top: 6px")}>
              {projects.filter((p) => p.id !== projectId && p.nodeCount > 0).map((p) => {
                const on = lanes.includes(p.id);
                return (
                  <button key={p.id} type="button" onClick={() => setLanes((l) => (on ? l.filter((x) => x !== p.id) : [...l, p.id]))} aria-pressed={on}
                    style={css(`display: inline-flex; align-items: center; gap: 6px; height: 28px; padding: 0 10px 0 6px; border-radius: 99px; font-size: 12px; ${on ? "background: #F2F3F6; box-shadow: inset 0 0 0 1.5px var(--text); font-weight: 600" : "box-shadow: inset 0 0 0 1px var(--edge)"}`)}>
                    <span className={on ? "chk on" : "chk"} aria-hidden="true">{on ? <span className="ms">{"check"}</span> : null}</span>
                    {p.name}
                  </button>
                );
              })}
            </div>
            <div className="muted" style={css("font-size: 11.5px; margin-top: 6px")}>
              {tt(tagLanes ? "目标从数据里算时只能在一个项目上跑（算的是那一台设备的数）：要几组一起跑，目标改成人工填"
                : parBad && Number.isInteger(nPar) && nPar > 1 + useLanes.length
                ? `同时跑 ${nPar} 组要再选 ${nPar - 1 - useLanes.length} 个项目`
                : nPar > 1 ? `每次凑够 ${nPar} 组一起跑：下一组的建议把在跑的当成还没结果，不会挑一样的；每组挑一个设备空着的项目，被占着就换一个`
                  : "一次一组：做完一组再算下一组。要几台一样的设备一起跑，先把流程复制一份换成另一台设备，再在这里选上")}
            </div>
          </div>
          <div style={css("display: flex; align-items: baseline; gap: 10px; padding: 7px 0; border-bottom: 1px solid var(--line-soft); font-size: 12.5px")}>
            <span className="muted">{tt("一次约")}</span><span style={css("flex: 1")}></span>
            <span className="mono">{minutes != null ? `${Math.round(minutes)} min` : tt("这个流程还没跑完过，估不了")}</span>
          </div>
          {minutes != null && Number.isFinite(nMax) ? (
            <div style={css("display: flex; align-items: baseline; gap: 10px; padding: 7px 0; border-bottom: 1px solid var(--line-soft); font-size: 12.5px")}>
              <span className="muted">{tt(`${nMax} 次全做完约`)}</span><span style={css("flex: 1")}></span>
              <span className="mono">{duration((minutes * nMax * 60000) / (Number.isInteger(nPar) && nPar > 1 ? nPar : 1))}</span>
            </div>
          ) : null}
          {vars.length ? (
            <>
              <div style={css("font-size: 12.5px; font-weight: 600; margin: 16px 0 4px")}>{tt(`前 ${Number.isFinite(nInit) ? nInit : "—"} 组会这样铺开`)}</div>
              <div className="muted" style={css("font-size: 11.5px; margin-bottom: 6px")}>
                {tt(`${vars[0].v.label}${vars[1] ? " × " + vars[1].v.label : ""}${vars.length > 2 ? " · 另外几个也一样铺开" : ""} · 示意，真的点开始时定`)}
              </div>
              {Number.isInteger(nInit) && nInit >= 1 && nInit <= 40 && !vars.some(varBad) ? (
                <SpreadPreview n={nInit} vars={vars.map((f) => ({ ...f.v, kind: f.kind, min: n(f.min), max: n(f.max), choices: f.choices.filter(ok).map(Number) }))} />
              ) : null}
            </>
          ) : null}
          <div className="muted" style={css("font-size: 11.5px; margin-top: 10px; line-height: 1.6")}>
            {tt("先用拉丁超立方把范围均匀铺开；有结果以后交给 Ax（BoTorch 的高斯过程 + 贝叶斯优化）拟合，一次建议一组最可能更好的参数。")}
          </div>
          <EngineLine style="margin-top: 4px" />
          <ErrLine text={anyBad && vars.length ? (vars.some(varBad) ? "有的范围不对：要从小到大、不超过设备的上下限（选几个要至少两个值）" : cons.some(consBad) ? "限制要两个不同的变量、填数字" : objBad ? (tagLanes ? "目标从数据里算时只能在一个项目上跑：去掉别的项目，或者目标改成人工填" : "目标要有名字；从数据里算要选读数") : countsBad ? "次数不对：先铺的不能多于最多做几次" : null) : null} />
        </section>
      </div>
    </main>
  );
}
