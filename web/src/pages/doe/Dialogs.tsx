import { useEffect, useMemo, useState } from "react";
import { api } from "../../api/rest";
import type { DoeCandidatesDto, DoeDto, DoeMetricDto, DoePreviewDto, DoeTrialDto, DoeVariableDto, EditDoeRequest } from "../../api/types";
import { clock, duration } from "../../app/format";
import { Body, ErrLine, Foot, Head, Label, Modal, Note, Seg, TextArea, TextBox } from "../../app/dialog";
import { useMe } from "../../app/permissions";
import { SignRow, useSign } from "../../app/sign";
import { css } from "../../design/css";
import { t as tt } from "../../i18n";
import { ResultFileDrop } from "./ResultFile";
import { fmt, localInput, rangeText, StopAtPick, stopAtIso } from "./ui";

/** DOE 的弹出框：改这个 DOE（改范围 / 加或去掉变量 / 改次数和目标 / 停掉，画板 Helm-DoeEdit / EditVar / EditGoal）、填结果（Helm-DoeFill）、自己加一组、停止。 */

const num = (s: string) => (s.trim() === "" ? NaN : Number(s));
const ok = (s: string) => Number.isFinite(num(s));

function NumBox({ value, onChange, label, width = 100, bad, unit }: { value: string; onChange: (v: string) => void; label: string; width?: number; bad?: boolean; unit?: string | null }) {
  return (
    <div className="pv" style={{ ...css("height: 36px"), width, boxShadow: bad ? "inset 0 0 0 1.5px #C42626" : undefined }}>
      <input className="mono" value={value} onChange={(e) => onChange(e.target.value)} aria-label={tt(label)} inputMode="decimal" />
      {unit ? <span className="unit">{unit}</span> : null}
    </div>
  );
}

function sugText(d: DoeDto, s: { params: Record<string, number>; predMean: number | null } | null | undefined) {
  if (!s) return "—";
  return d.variables.map((v) => fmt(s.params[v.key], v.decimals)).join(" · ") + (s.predMean != null ? `，预计${d.objective.name} ${fmt(s.predMean, 1)}${d.objective.unit ? " " + d.objective.unit : ""}` : "");
}

// ================= 改这个 DOE =================

type Tab = "range" | "vars" | "goal" | "stop";

export function EditDialog({ d, onClose, onDone }: { d: DoeDto; onClose: () => void; onDone: (d: DoeDto) => void }) {
  const [tab, setTab] = useState<Tab>("range");
  const made = d.trials.filter((t) => t.status !== "Planned" && t.status !== "Skipped").length;
  return (
    <Modal label="改这个 DOE" width={720} onClose={onClose}>
      <Head icon="tune" title="改这个 DOE" sub={tt(`${d.name} · 做到第 ${made} / ${d.maxTrials} 次`)} onClose={onClose} />
      <div style={css("display: flex; gap: 18px; padding: 0 24px; border-bottom: 1px solid var(--line-soft)")}>
        {([["range", "改范围"], ["vars", "加或去掉变量"], ["goal", "改次数和目标"], ["stop", "停掉"]] as const).map(([id, label]) => (
          <button key={id} type="button" onClick={() => setTab(id)}
            style={css(`padding: 10px 0; font-size: 13px; ${tab === id ? "font-weight: 600; box-shadow: inset 0 -2px 0 var(--text)" : "color: var(--muted)"}`)}>{tt(label)}</button>
        ))}
      </div>
      {tab === "range" ? <RangeTab d={d} onClose={onClose} onDone={onDone} /> : tab === "vars" ? <VarsTab d={d} onClose={onClose} onDone={onDone} />
        : tab === "goal" ? <GoalTab d={d} onClose={onClose} onDone={onDone} /> : <StopBody d={d} onClose={onClose} onDone={onDone} />}
    </Modal>
  );
}

/** 改完以后下一组会变成什么：输入停下来 0.6 s 后问一次 Runtime。 */
function usePreview(id: string, body: EditDoeRequest | null) {
  const [p, setP] = useState<DoePreviewDto | null>(null);
  const [err, setErr] = useState<string | null>(null);
  const key = JSON.stringify(body);
  useEffect(() => {
    if (!body) { setP(null); return; }
    const t = setTimeout(() => { api.doePreview(id, body).then((x) => { setP(x); setErr(null); }, (e: Error) => { setP(null); setErr(e.message); }); }, 600);
    return () => clearTimeout(t);
  }, [id, key]); // eslint-disable-line react-hooks/exhaustive-deps
  return { p, err };
}

function Submit({ d, body, onClose, onDone, label = "按新设置接着做", icon = "check", extra }: {
  d: DoeDto; body: EditDoeRequest | null; onClose: () => void; onDone: (d: DoeDto) => void; label?: string; icon?: string; extra?: React.ReactNode;
}) {
  const [reason, setReason] = useState("");
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const { p, err: perr } = usePreview(d.id, body);
  const go = async () => {
    if (!body) return;
    setBusy(true);
    setErr(null);
    try { onDone(await api.doeEdit(d.id, { ...body, reason: reason.trim() })); } catch (e) { setErr((e as Error).message); setBusy(false); }
  };
  return (
    <>
      <Body>
        {extra}
        {body ? (
          <div style={css("margin-top: 14px; padding: 12px 14px; border-radius: 12px; box-shadow: inset 0 0 0 1px var(--line); font-size: 12.5px; line-height: 1.7")}>
            <b>{tt("改了以后")}</b>
            <div>{p ? tt(`下一组建议从 ${sugText(d, p.before)} 变成 ${sugText(d, p.after)}。`) : perr ? <span style={css("color: #C42626")}>{tt(perr)}</span> : tt("在算…")}</div>
            {p?.note ? <div className="muted">{tt(p.note)}</div> : null}
            <div className="muted">{tt("正在跑的那次不受影响；排着的模型建议按新设置重算。")}</div>
          </div>
        ) : null}
        <Label text="为什么改" note="必填" />
        <TextArea value={reason} onChange={setReason} label="为什么改" placeholder="比如：280–300 ℃ 两次收率都不到 50 %，没必要再试低温那段" minHeight={48} />
        <ErrLine text={err} />
      </Body>
      <Note>{tt("这次修改记进 DOE 的记录：谁、什么时候、改了什么、为什么。以后看总结时会标出从第几次起设置变了。")}</Note>
      <Foot>
        <button type="button" className="btn line" onClick={onClose}>{tt("不改了")}</button>
        <button type="button" className="btn primary" style={css("background: var(--text)")} disabled={busy || !body || !reason.trim() || !!perr} onClick={() => void go()}>
          <span className="ms" aria-hidden="true" style={css("font-size: 18px;")}>{icon}</span>{tt(label)}
        </button>
      </Foot>
    </>
  );
}

function RangeTab({ d, onClose, onDone }: { d: DoeDto; onClose: () => void; onDone: (d: DoeDto) => void }) {
  const [f, setF] = useState(() => d.variables.map((v) => ({ min: v.min != null ? String(v.min) : "", max: v.max != null ? String(v.max) : "", choices: v.choices.join(", ") })));
  const [keep, setKeep] = useState(true);
  const vars: DoeVariableDto[] = d.variables.map((v, i) => v.kind === "range"
    ? { ...v, min: num(f[i].min), max: num(f[i].max) }
    : { ...v, choices: f[i].choices.split(/[,，\s]+/).filter((x) => x !== "").map(Number) });
  const bad = (i: number) => {
    const v = vars[i];
    return v.kind === "range" ? !(Number.isFinite(v.min!) && Number.isFinite(v.max!) && v.max! > v.min! && (v.hardMin == null || v.min! >= v.hardMin) && (v.hardMax == null || v.max! <= v.hardMax))
      : v.choices.length < 2 || v.choices.some((c) => !Number.isFinite(c) || (v.hardMin != null && c < v.hardMin) || (v.hardMax != null && c > v.hardMax));
  };
  const changed = vars.some((v, i) => v.min !== d.variables[i].min || v.max !== d.variables[i].max || v.choices.join() !== d.variables[i].choices.join());
  const anyBad = d.variables.some((_, i) => bad(i));
  const outside = d.trials.filter((t) => t.status === "Done" && vars.some((v) => {
    const x = t.params[v.key];
    return x != null && (v.kind === "range" ? x < v.min! - 1e-9 || x > v.max! + 1e-9 : !v.choices.some((c) => Math.abs(c - x) < 1e-9));
  }));
  const body = changed && !anyBad ? { variables: vars, keepOutOfRange: keep } : null;
  return (
    <Submit d={d} body={body} onClose={onClose} onDone={onDone} extra={
      <>
        <Label text="变量的范围" first />
        {d.variables.map((v, i) => (
          <div key={v.key} style={css("display: grid; grid-template-columns: 120px 140px 1fr; gap: 10px; align-items: center; padding: 6px 0; font-size: 12.5px")}>
            <b>{v.label}</b>
            <span className="muted">{tt(`原来 ${rangeText(d.variables[i])}`)}</span>
            {v.kind === "range" ? (
              <div style={css("display: flex; align-items: center; gap: 8px")}>
                <NumBox value={f[i].min} onChange={(x) => setF(f.map((y, j) => (j === i ? { ...y, min: x } : y)))} label={`${v.label} 最小`} bad={bad(i)} />
                <span className="muted">{"–"}</span>
                <NumBox value={f[i].max} onChange={(x) => setF(f.map((y, j) => (j === i ? { ...y, max: x } : y)))} label={`${v.label} 最大`} bad={bad(i)} />
                <span className="muted">{v.unit ?? ""}</span>
              </div>
            ) : (
              <div style={css("display: flex; align-items: center; gap: 8px")}>
                <div className="pv" style={css("height: 36px; width: 220px")}><input className="mono" value={f[i].choices} onChange={(e) => setF(f.map((y, j) => (j === i ? { ...y, choices: e.target.value } : y)))} aria-label={tt(`${v.label} 可选的值`)} /></div>
                <span className="muted">{tt("用逗号隔开")} {v.unit ?? ""}</span>
              </div>
            )}
          </div>
        ))}
        <Label text={`范围外已经做过 ${outside.length} 次${outside.length ? "：" + outside.map((t) => `第 ${t.no} 次`).join("、") : ""}`} />
        <Seg value={keep ? "keep" : "drop"} onPick={(x) => setKeep(x === "keep")} options={[{ id: "keep", label: "还留在模型里" }, { id: "drop", label: "不算进模型" }]} />
        <div className="muted" style={css("font-size: 11.5px; margin-top: 4px")}>{tt("留着能让模型知道那边不好，建议会避开；它们不会再被选来跑。")}</div>
      </>
    } />
  );
}

function VarsTab({ d, onClose, onDone }: { d: DoeDto; onClose: () => void; onDone: (d: DoeDto) => void }) {
  const [cand, setCand] = useState<DoeCandidatesDto | null>(null);
  const [keep, setKeep] = useState(() => new Set(d.variables.map((v) => v.key)));
  const [add, setAdd] = useState<DoeVariableDto[]>([]);
  const [name, setName] = useState(d.name.replace(/ · 下一轮$/, "") + " · 下一轮");
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  useEffect(() => { api.doeCandidates(d.projectId).then(setCand, (e: Error) => setErr(e.message)); }, [d.projectId]);
  const others = (cand?.candidates ?? []).filter((c) => !d.variables.some((v) => v.key === c.key));
  const next = [...d.variables.filter((v) => keep.has(v.key)), ...add];
  const changed = next.length !== d.variables.length || add.length > 0;
  const done = d.trials.filter((t) => t.status === "Done" && t.counted).length;
  const go = async () => {
    setBusy(true);
    setErr(null);
    try { onDone(await api.doeNextRound(d.id, name.trim() || null, next)); } catch (e) { setErr((e as Error).message); setBusy(false); }
  };
  return (
    <>
      <Body>
        <Label text="这一轮的变量" first />
        {d.variables.map((v) => {
          const on = keep.has(v.key);
          return (
            <button key={v.key} type="button" onClick={() => { const s = new Set(keep); if (on) s.delete(v.key); else s.add(v.key); setKeep(s); }}
              style={css(`display: flex; align-items: center; gap: 10px; width: 100%; text-align: left; padding: 8px 10px; border-radius: 10px; ${on ? "background: #F2F3F6" : ""}`)}>
              <span style={css(`width: 18px; height: 18px; border-radius: 5px; flex: none; display: inline-flex; align-items: center; justify-content: center; ${on ? "background: var(--text)" : "box-shadow: inset 0 0 0 1.5px #BFC4CC"}`)}>
                {on ? <span className="ms" aria-hidden="true" style={css("font-size: 14px; color: #fff")}>{"check"}</span> : null}
              </span>
              <span style={css("flex: 1; font-size: 13px; font-weight: 600")}>{v.label}</span>
              <span className="mono muted" style={css("font-size: 12px")}>{`${rangeText(v)} ${v.unit ?? ""}`}</span>
              {!on ? <span className="muted" style={css("font-size: 11.5px")}>{tt(`去掉后固定在流程里的 ${fmt(v.current, v.decimals)}`)}</span> : null}
            </button>
          );
        })}
        {add.map((v) => (
          <div key={v.key} style={css("display: flex; align-items: center; gap: 10px; padding: 8px 10px; border-radius: 10px; background: #F4F3FB; font-size: 13px")}>
            <span className="ms" aria-hidden="true" style={css("font-size: 18px; color: #3B33A6")}>{"add_circle"}</span>
            <b style={css("flex: 1")}>{v.label}</b>
            <span className="mono muted" style={css("font-size: 12px")}>{`${rangeText(v)} ${v.unit ?? ""}`}</span>
            <span className="muted" style={css("font-size: 11.5px")}>{tt(`前 ${done} 次都是 ${fmt(v.current, v.decimals)}`)}</span>
            <button type="button" className="link" style={css("color: var(--muted)")} aria-label={tt("不加了")} onClick={() => setAdd(add.filter((x) => x.key !== v.key))}><span className="ms" aria-hidden="true" style={css("font-size: 16px;")}>{"close"}</span></button>
          </div>
        ))}
        {others.length ? (
          <select value="" onChange={(e) => { const c = others.find((x) => x.key === e.target.value); if (c && !add.some((x) => x.key === c.key)) setAdd([...add, c]); }} aria-label={tt("从流程里再挑一个变量")}
            style={css("margin-top: 8px; height: 36px; border-radius: 10px; border: 1px solid var(--edge); background: #fff; padding: 0 8px; width: 100%")}>
            <option value="">{tt("＋ 从流程里再挑一个变量")}</option>
            {others.filter((c) => !add.some((x) => x.key === c.key)).map((c) => <option key={c.key} value={c.key}>{`${c.label} · ${c.step ?? ""} · 现在 ${fmt(c.current, c.decimals)}${c.unit ? " " + c.unit : ""}`}</option>)}
          </select>
        ) : null}
        {changed ? (
          <div style={css("margin-top: 14px; padding: 12px 14px; border-radius: 12px; background: #FFF6E5; font-size: 12.5px; line-height: 1.7")}>
            <b>{tt("加变量、去变量都会让前后几次不好比")}</b>
            <div>{tt(`前 ${done} 次${add.length ? `的${add.map((v) => v.label).join("、")}都是流程里的值，模型只能当它是定值` : "里去掉的变量会固定下来"}。另开一轮：把这一轮的设置和 ${done} 次结果都带过去，接着做。`)}</div>
          </div>
        ) : null}
        <Label text="怎么做" />
        <Seg value="new" onPick={() => {}} options={[{ id: "new", label: "另开一轮（建议）" }, { id: "here", label: "就在这一轮里改 · 不支持" }]} />
        <div className="muted" style={css("font-size: 11.5px; margin-top: 4px")}>{tt("在同一轮里加减变量，模型前后对不上，Runtime 不让这么改。")}</div>
        <Label text="新一轮叫什么" />
        <TextBox value={name} onChange={setName} label="新一轮叫什么" />
        <div className="muted" style={css("font-size: 11.5px; margin-top: 4px")}>{tt(`这一轮停在第 ${d.trials.filter((t) => t.status !== "Planned" && t.status !== "Skipped").length} 次；新一轮是草稿，看过再开始。两轮在 DOE 里连在一起。`)}</div>
        <ErrLine text={err} />
      </Body>
      <Foot>
        <button type="button" className="btn line" onClick={onClose}>{tt("不改了")}</button>
        <button type="button" className="btn primary" style={css("background: var(--text)")} disabled={busy || !changed || next.length === 0 || !name.trim()} onClick={() => void go()}>
          <span className="ms" aria-hidden="true" style={css("font-size: 18px;")}>{"call_split"}</span>{tt("另开一轮")}
        </button>
      </Foot>
    </>
  );
}

function GoalTab({ d, onClose, onDone }: { d: DoeDto; onClose: () => void; onDone: (d: DoeDto) => void }) {
  const [max, setMax] = useState(String(d.maxTrials));
  const [par, setPar] = useState(String(d.parallel ?? 1));
  const [noImp, setNoImp] = useState(String(d.stopAfterNoImprove));
  const [gainOn, setGainOn] = useState(d.stopBelowGain != null);
  const [gain, setGain] = useState(d.stopBelowGain != null ? String(d.stopBelowGain) : "0.5");
  const [dir, setDir] = useState(d.objective.direction);
  // 已经过了的时间（到点停下了、或者正在做最后一次）：当没设，接着做时 Runtime 会清掉
  const [atPast] = useState(d.stopAt != null && new Date(d.stopAt).getTime() <= Date.now());
  const [atOn, setAtOn] = useState(d.stopAt != null && !atPast);
  const [at, setAt] = useState(localInput(atPast ? null : d.stopAt));
  const atIso = atOn ? stopAtIso(at) : null;
  const [metrics, setMetrics] = useState<DoeMetricDto[]>(d.metrics);
  const made = d.trials.filter((t) => t.source !== "prior" && (t.status === "Done" || t.status === "AwaitResult" || t.status === "Running" || t.status === "Starting" || (t.status === "Failed" && t.runId != null))).length;
  const nMax = num(max), nNo = num(noImp), nGain = num(gain), nPar = num(par);
  const lanesN = 1 + (d.lanes?.length ?? 0);
  const parBad = !(Number.isInteger(nPar) && nPar >= 1 && nPar <= Math.min(8, lanesN));
  const bad = parBad || !(Number.isInteger(nMax) && nMax >= made && nMax <= 200) || !(Number.isInteger(nNo) && nNo >= 0) || (gainOn && !(nGain > 0))
    || metrics.some((m) => m.atLeast != null && !Number.isFinite(m.atLeast)) || (atOn && atIso == null);
  const body: EditDoeRequest = {};
  if (nMax !== d.maxTrials) body.maxTrials = nMax;
  if (nPar !== (d.parallel ?? 1)) body.parallel = nPar;
  if (nNo !== d.stopAfterNoImprove) body.stopAfterNoImprove = nNo;
  if (gainOn && nGain !== d.stopBelowGain) body.stopBelowGain = nGain;
  if (!gainOn && d.stopBelowGain != null) body.clearStopBelowGain = true;
  // 框里的（精确到分）和原来的一样就不算改
  if (atOn && atIso && (d.stopAt == null || atPast || at !== localInput(d.stopAt))) body.stopAt = atIso;
  if (!atOn && d.stopAt != null && !atPast) body.clearStopAt = true;
  if (dir !== d.objective.direction) body.objective = { ...d.objective, direction: dir };
  if (JSON.stringify(metrics) !== JSON.stringify(d.metrics)) body.metrics = metrics;
  const changed = Object.keys(body).length > 0;
  const more = Number.isFinite(nMax) ? nMax - d.maxTrials : 0;
  const lacking = (m: DoeMetricDto) => m.atLeast == null ? 0 : d.trials.filter((t) => t.status === "Done" && !((t.metrics[m.name] ?? null) != null && t.metrics[m.name]! >= m.atLeast!)).length;
  return (
    <Submit d={d} body={changed && !bad ? body : null} onClose={onClose} onDone={onDone} extra={
      <>
        <Label text="最多做几次" first />
        <div style={css("display: flex; align-items: center; gap: 10px; font-size: 12.5px")}>
          <button type="button" className="round line" style={css("width: 32px; height: 32px")} aria-label={tt("少一次")} onClick={() => setMax(String(Math.max(made, (Number.isFinite(nMax) ? nMax : d.maxTrials) - 1)))}><span className="ms" aria-hidden="true" style={css("font-size: 16px;")}>{"remove"}</span></button>
          <NumBox value={max} onChange={setMax} label="最多做几次" width={70} bad={!(Number.isInteger(nMax) && nMax >= made && nMax <= 200)} />
          <button type="button" className="round line" style={css("width: 32px; height: 32px")} aria-label={tt("多一次")} onClick={() => setMax(String((Number.isFinite(nMax) ? nMax : d.maxTrials) + 1))}><span className="ms" aria-hidden="true" style={css("font-size: 16px;")}>{"add"}</span></button>
          <span className="muted">{tt(`原来 ${d.maxTrials}${more ? ` · ${more > 0 ? "多" : "少"} ${Math.abs(more)} 次${d.minutesPerRun != null ? `约${more > 0 ? "多" : "少"} ${duration(Math.abs(more) * d.minutesPerRun * 60000)}` : ""}` : ""} · 不能少于已经做了的 ${made} 次`)}</span>
        </div>
        <Label text="同时跑几组" />
        <div style={css("display: flex; align-items: center; gap: 10px; font-size: 12.5px")}>
          <NumBox value={par} onChange={setPar} label="同时跑几组" width={70} bad={parBad} />
          <span className="muted">{tt(lanesN > 1 ? `最多 ${Math.min(8, lanesN)} 组（能跑的项目有 ${lanesN} 个）；改少了，在跑的跑完就不再补` : "只有 DOE 自己的项目，一次一组；要几组一起跑，新建 DOE 时选上别的设备上的那几个项目")}</span>
        </div>
        <Label text="什么时候提前停" />
        <div style={css("display: flex; align-items: center; gap: 8px; font-size: 12.5px")}>
          <span>{tt("连续")}</span><NumBox value={noImp} onChange={setNoImp} label="连续几次" width={60} bad={!(Number.isInteger(nNo) && nNo >= 0)} /><span>{tt("次都没超过最好的那次（0 是不管）")}</span>
        </div>
        <div style={css("display: flex; align-items: center; gap: 8px; font-size: 12.5px; margin-top: 8px")}>
          <input type="checkbox" checked={gainOn} onChange={(e) => setGainOn(e.target.checked)} aria-label={tt("模型预计提高不到就停")} />
          <span>{tt("模型预计再做也提高不到")}</span><NumBox value={gain} onChange={setGain} label="提高不到多少" width={70} bad={gainOn && !(nGain > 0)} /><span>{tt(`${d.objective.unit ?? ""}`)}</span>
        </div>
        <div style={css("margin-top: 8px")}><StopAtPick on={atOn} onOn={setAtOn} value={at} onValue={setAt} /></div>
        <div className="muted" style={css("font-size: 11.5px; margin-top: 4px")}>{tt("到点以后做完正在跑的这一次再停；接着做时过了的时间清掉。提前停都是停下来问人，不是直接结束。")}</div>
        <Label text="目标" />
        <div style={css("display: flex; align-items: center; gap: 10px")}>
          <b style={css("font-size: 13px")}>{d.objective.name}</b>
          <Seg value={dir} onPick={setDir} options={[{ id: "max", label: "越高越好" }, { id: "min", label: "越低越好" }]} />
        </div>
        <Label text="再加一个限制" note="选填" />
        {metrics.map((m, i) => (
          <div key={i} style={css("display: flex; align-items: center; gap: 8px; font-size: 12.5px; margin-top: 4px")}>
            <b>{m.name}</b><span>{"≥"}</span>
            <NumBox value={m.atLeast != null ? String(m.atLeast) : ""} width={80} label={`${m.name} 至少`} unit={m.unit}
              onChange={(v) => setMetrics(metrics.map((x, j) => (j === i ? { ...x, atLeast: v.trim() === "" ? null : Number(v) } : x)))} bad={m.atLeast != null && !Number.isFinite(m.atLeast)} />
            {m.atLeast != null && Number.isFinite(m.atLeast) ? <span className="muted">{tt(`前面做完的里有 ${lacking(m)} 次没达到（或者没填），加上以后模型会避开那一片`)}</span> : <span className="muted">{tt("空着是只记录、不当限制")}</span>}
          </div>
        ))}
        {!metrics.length ? <div className="muted" style={css("font-size: 12px")}>{tt("这个 DOE 没有另外记的数；要加限制，新建时加「另外记一个数」。")}</div> : null}
      </>
    } />
  );
}

function StopBody({ d, onClose, onDone }: { d: DoeDto; onClose: () => void; onDone: (d: DoeDto) => void }) {
  const me = useMe();
  const sign = useSign("Execute");
  const [reason, setReason] = useState("");
  const [now, setNow] = useState(false);
  const [stopped, setStopped] = useState<DoeDto | null>(null);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const running = d.trials.find((t) => t.status === "Running" || t.status === "Starting");
  const planned = d.trials.filter((t) => t.status === "Planned");
  const made = d.trials.filter((t) => t.status === "Done" || t.status === "AwaitResult").length;
  const awaiting = d.trials.filter((t) => t.status === "AwaitResult");
  const go = async () => {
    if (now && running?.runId) {
      // 马上停：先停 DOE（不再跑下一次），再按运行页的停止停掉正在跑的流程（要签名）
      // 签名输错重试时 DOE 已经停了，不再停一次
      await sign.submit(async (sig) => {
        const x = stopped ?? await api.doeStop(d.id, reason.trim());
        setStopped(x);
        await api.stopRun(running.runId!, { reason: `停 DOE「${d.name}」：${reason.trim()}`, signature: sig });
        onDone(x);
      }, () => {});
      return;
    }
    if (stopped) { onDone(stopped); return; }   // 「马上停」时 DOE 已经停了（流程没停成）：不再停一次
    setBusy(true);
    setErr(null);
    try { onDone(await api.doeStop(d.id, reason.trim())); } catch (e) { setErr((e as Error).message); setBusy(false); }
  };
  return (
    <>
      <Body>
        {stopped ? <div style={css("font-size: 12.5px; color: #BA7517; margin-bottom: 8px")}>{tt("DOE 已经停了，但正在跑的流程没停成：重签一次，或者到运行页去停。")}</div> : null}
        {running ? (
          <>
            <Label text={`正在跑的第 ${running.no} 次`} first />
            <div style={css("display: grid; grid-template-columns: 1fr 1fr; gap: 10px")}>
              {([[false, "跑完再停", `第 ${running.no} 次照常做完、记结果`], [true, "马上停", `正在跑的流程马上停止 · 第 ${running.no} 次不算`]] as const).map(([v, t, sub]) => (
                <button key={String(v)} type="button" onClick={() => setNow(v)}
                  style={css(`display: flex; gap: 10px; padding: 10px 12px; border-radius: 10px; text-align: left; ${now === v ? "background: #F2F3F6" : "box-shadow: inset 0 0 0 1px var(--line)"}`)}>
                  <span style={css(`width: 18px; height: 18px; border-radius: 50%; flex: none; margin-top: 1px; box-shadow: ${now === v ? "inset 0 0 0 5.5px var(--text)" : "inset 0 0 0 1.5px #BFC4CC"}`)}></span>
                  <span><b style={css("display: block; font-size: 13px")}>{tt(t)}</b><span className="muted" style={css("font-size: 11.5px")}>{tt(sub)}</span></span>
                </button>
              ))}
            </div>
          </>
        ) : null}
        {planned.length ? (
          <>
            <Label text="排着的" first={!running} />
            <div style={css("display: flex; align-items: baseline; gap: 10px; font-size: 12.5px")}>
              <span>{tt(planned.map((t) => `第 ${t.no} 次（${d.variables.map((v) => fmt(t.params[v.key], v.decimals)).join(" · ")}）`).join("、"))}</span>
              <span style={css("flex: 1")}></span><span className="muted">{tt("不跑了")}</span>
            </div>
          </>
        ) : null}
        <Label text="停了以后" first={!running && !planned.length} />
        <div style={css("font-size: 12.5px; line-height: 1.9")}>
          <div><span className="ms" aria-hidden="true" style={css("font-size: 15px; vertical-align: -3px; color: #087A45")}>{"check"}</span> {tt(`做完的 ${made} 次${running && !now ? `和跑完的第 ${running.no} 次` : ""}都留着，算进总结`)}</div>
          {awaiting.length ? <div><span className="ms" aria-hidden="true" style={css("font-size: 15px; vertical-align: -3px; color: #087A45")}>{"check"}</span> {tt(`第 ${awaiting.map((t) => t.no).join("、")} 次的${d.objective.name}还没填，停了以后照样能填`)}</div> : null}
          <div><span className="ms" aria-hidden="true" style={css("font-size: 15px; vertical-align: -3px; color: #087A45")}>{"check"}</span> {tt("生成总结：最好的一次、变量影响、模型靠不靠谱")}</div>
          <div className="muted"><span className="ms" aria-hidden="true" style={css("font-size: 15px; vertical-align: -3px")}>{"info"}</span> {tt("停了不再建议新的一组；想继续就「缩小范围再做一轮」，结果都能带过去")}</div>
        </div>
        <Label text="为什么停" note="必填" />
        <TextArea value={reason} onChange={setReason} label="为什么停" placeholder="比如：最近 3 次都在 78 % 上下，够用了；设备下周要做别的" minHeight={48} />
        {now && running && me ? <SignRow s={sign} me={me} note="马上停流程要签名（和运行页的停止一样）" onEnter={() => void go()} /> : null}
        <ErrLine text={err ?? (now ? sign.error : null)} />
      </Body>
      <Note>{tt("停 DOE 记进 DOE 的记录和审计。")}</Note>
      <Foot>
        <button type="button" className="btn line" onClick={onClose}>{tt("不改了")}</button>
        <button type="button" className="btn primary" style={css("background: #C42626")} disabled={busy || sign.busy || !reason.trim() || (now && !!running && !sign.password)} onClick={() => void go()}>
          <span className="ms" aria-hidden="true" style={css("font-size: 18px;")}>{"stop_circle"}</span>{tt("停掉 DOE")}
        </button>
      </Foot>
    </>
  );
}

export function StopDialog({ d, onClose, onDone }: { d: DoeDto; onClose: () => void; onDone: (d: DoeDto) => void }) {
  return (
    <Modal label="停止 DOE" width={560} onClose={onClose}>
      <Head icon="stop_circle" title={`停止「${d.name}」`} sub={tt(`做到第 ${d.trials.filter((t) => t.status !== "Planned" && t.status !== "Skipped").length} / ${d.maxTrials} 次`)} onClose={onClose} />
      <StopBody d={d} onClose={onClose} onDone={onDone} />
    </Modal>
  );
}

// ================= 自己加一组 =================

export function AddTrialDialog({ d, start, onClose, onDone }: { d: DoeDto; start: Record<string, number> | null; onClose: () => void; onDone: (d: DoeDto) => void }) {
  const [f, setF] = useState<Record<string, string>>(() => Object.fromEntries(d.variables.map((v) => [v.key, start?.[v.key] != null ? fmt(start[v.key], v.decimals) : fmt(v.current, v.decimals)])));
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const vals = Object.fromEntries(d.variables.map((v) => [v.key, num(f[v.key] ?? "")]));
  const badOf = (v: DoeVariableDto) => { const x = vals[v.key]; return !Number.isFinite(x) || (v.kind === "range" ? x < v.min! - 1e-9 || x > v.max! + 1e-9 : !v.choices.some((c) => Math.abs(c - x) < 1e-9)); };
  const anyBad = d.variables.some(badOf);
  const go = async () => {
    setBusy(true);
    setErr(null);
    try { onDone(await api.doeAddTrial(d.id, vals)); } catch (e) { setErr((e as Error).message); setBusy(false); }
  };
  return (
    <Modal label="自己加一组" width={520} onClose={onClose}>
      <Head icon="add_circle" title="自己加一组" sub={tt("排在排着的最前面，下一次就跑它")} onClose={onClose} />
      <Body>
        {d.variables.map((v, i) => (
          <div key={v.key} style={css(`display: grid; grid-template-columns: 1fr 140px 120px; gap: 10px; align-items: center; padding: 6px 0; font-size: 12.5px; ${i ? "" : "margin-top: 4px"}`)}>
            <b>{v.label}</b>
            <NumBox value={f[v.key]} onChange={(x) => setF({ ...f, [v.key]: x })} label={v.label} width={140} bad={badOf(v)} unit={v.unit} />
            <span className="muted mono" style={css("font-size: 11.5px")}>{rangeText(v)}</span>
          </div>
        ))}
        <ErrLine text={err ?? (anyBad ? "有的值不在范围里" : null)} />
      </Body>
      <Foot>
        <button type="button" className="btn line" onClick={onClose}>{tt("不加了")}</button>
        <button type="button" className="btn primary" style={css("background: var(--text)")} disabled={busy || anyBad} onClick={() => void go()}>
          <span className="ms" aria-hidden="true" style={css("font-size: 18px;")}>{"add"}</span>{tt("加这一组")}
        </button>
      </Foot>
    </Modal>
  );
}

// ================= 填结果 =================

export function FillDialog({ d, t, best, onClose, onDone, onCurve }: {
  d: DoeDto; t: DoeTrialDto; best: DoeTrialDto | null; onClose: () => void; onDone: (d: DoeDto) => void; onCurve: (runId: string) => void;
}) {
  const [result, setResult] = useState(t.result != null ? String(t.result) : "");
  const [metrics, setMetrics] = useState<Record<string, string>>(() => Object.fromEntries(d.metrics.map((m) => [m.name, t.metrics[m.name] != null ? String(t.metrics[m.name]) : ""])));
  const [note, setNote] = useState(t.note ?? "");
  const [counted, setCounted] = useState(t.counted);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const r = num(result);
  const unit = d.objective.unit ?? "";
  const pct = (u: string | null | undefined) => (u ?? "").trim() === "%";
  const warnOf = (v: number, u: string | null | undefined) => (pct(u) && (v > 100 || v < 0) ? `${v > 100 ? "不能超过 100" : "不能小于 0"}，是不是多打了一位？` : null);
  const cmp = useMemo(() => {
    if (!Number.isFinite(r) || !best || best.no === t.no) return null;
    const diff = r - best.result!;
    const better = d.objective.direction === "min" ? diff < 0 : diff > 0;
    return `这一次比现在最好的 ${fmt(best.result, 1)} ${better ? "好" : "差"} ${fmt(Math.abs(diff), 1)}${unit ? " " + unit : ""}`;
  }, [r, best, t.no, d.objective.direction, unit]);
  const save = async (submit: boolean) => {
    setBusy(true);
    setErr(null);
    try {
      onDone(await api.doeFill(d.id, t.no, { result: Number.isFinite(r) ? r : null,
        metrics: Object.fromEntries(d.metrics.map((m) => [m.name, ok(metrics[m.name] ?? "") ? num(metrics[m.name]) : null])), note: note.trim() || null, counted, submit }));
    } catch (e) { setErr((e as Error).message); setBusy(false); }
  };
  const metricBad = d.metrics.some((m) => (metrics[m.name] ?? "").trim() !== "" && !ok(metrics[m.name]));
  const when = t.startedAt ? `${clock(t.startedAt)}–${clock(t.endedAt)}` : "";
  return (
    <Modal label={`填第 ${t.no} 次的结果`} width={600} onClose={onClose}>
      <Head icon="edit_note" title={`填第 ${t.no} 次的结果`} sub={tt(`${when}${when ? " · " : ""}${d.variables.map((v) => `${v.label} ${fmt(t.params[v.key], v.decimals)}${v.unit ? " " + v.unit : ""}`).join(" · ")}`)} onClose={onClose} />
      <Body>
        <ResultFileDrop d={d} no={t.no} onFill={(vals) => {
          for (const [k, v] of Object.entries(vals)) {
            const text = v == null ? "" : String(v);
            if (k === d.objective.name) setResult(text);
            else if (d.metrics.some((m) => m.name === k)) setMetrics((x) => ({ ...x, [k]: text }));
          }
        }} />
        <Label text={d.objective.name} note={`目标 · ${d.objective.direction === "min" ? "越小越好" : "越大越好"}`} />
        <div style={css("display: flex; align-items: center; gap: 10px")}>
          <NumBox value={result} onChange={setResult} label={d.objective.name} width={130} unit={unit} bad={result.trim() !== "" && !Number.isFinite(r)} />
          {Number.isFinite(r) && warnOf(r, unit) ? <span style={css("font-size: 12px; color: #C42626")}>{tt(warnOf(r, unit)!)}</span> : cmp ? <span className="muted" style={css("font-size: 12px")}>{tt(cmp)}</span> : null}
        </div>
        {d.metrics.map((m) => {
          const v = num(metrics[m.name] ?? "");
          return (
            <div key={m.name}>
              <Label text={m.name} note={m.atLeast != null ? `限制 · 至少 ${m.atLeast}` : "只记录，不参与优化"} />
              <div style={css("display: flex; align-items: center; gap: 10px")}>
                <NumBox value={metrics[m.name] ?? ""} onChange={(x) => setMetrics({ ...metrics, [m.name]: x })} label={m.name} width={130} unit={m.unit} bad={(metrics[m.name] ?? "").trim() !== "" && !Number.isFinite(v)} />
                {Number.isFinite(v) && warnOf(v, m.unit) ? <span style={css("font-size: 12px; color: #C42626")}>{tt(warnOf(v, m.unit)!)}</span> : null}
              </div>
            </div>
          );
        })}
        <Label text="备注" note="可以不写" />
        <TextBox value={note} onChange={setNote} label="备注" placeholder="比如：出口颜色比上次深一点" />
        <Label text="这次跑得正常吗？" />
        <Seg value={counted ? "ok" : "bad"} onPick={(x) => setCounted(x === "ok")} options={[{ id: "ok", label: "正常 · 算进模型" }, { id: "bad", label: "有问题 · 只留记录，不算进模型" }]} />
        <ErrLine text={err} />
      </Body>
      <Note>{tt("提交后模型会重新算，下一组建议可能会变。")}</Note>
      <Foot left={t.runId ? (
        <button type="button" className="btn line" onClick={() => onCurve(t.runId!)}>
          <span className="ms" aria-hidden="true" style={css("font-size: 18px;")}>{"monitoring"}</span>{tt("先看这一次的曲线")}
        </button>
      ) : undefined}>
        <button type="button" className="btn line" disabled={busy || metricBad || (result.trim() !== "" && !Number.isFinite(r)) || t.status === "Done"} title={t.status === "Done" ? tt("已经提交了") : undefined} onClick={() => void save(false)}>{tt("先存着，不提交")}</button>
        <button type="button" className="btn primary" style={css("background: var(--text)")} disabled={busy || metricBad || !Number.isFinite(r)} onClick={() => void save(true)}>
          <span className="ms" aria-hidden="true" style={css("font-size: 18px;")}>{"check"}</span>{tt("提交结果")}
        </button>
      </Foot>
    </Modal>
  );
}
