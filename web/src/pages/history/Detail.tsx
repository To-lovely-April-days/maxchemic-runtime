import { useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import type { AuditEntryDto, ExperimentDetailDto, TagHistoryDto } from "../../api/types";
import { api } from "../../api/rest";
import { clock, NONE, num } from "../../app/format";
import { stamp } from "../../app/dialog";
import { css } from "../../design/css";
import { t as tt } from "../../i18n";
import { Chart, COLORS } from "./Chart";
import { goData } from "../../app/router";
import { useMeanings } from "../../app/meanings";
import { ENDED, iterationOf, nodeLook, paramName, runDuration, spanOf, spanText, stateLook, whatText } from "./model";

/** 在跑的那次：详情每次刷新（读数笔数变了）就重新取曲线；结束了的不变 */
function liveVersion(d: ExperimentDetailDto): string | number {
  return ENDED.includes(d.experiment.state) ? 0 : d.series.reduce((n, s) => n + s.points, 0);
}

/** 右边：一次运行的概要、步骤、曲线、变量、操作记录、报警（画板 Helm-History）。 */

export type Tab = "summary" | "steps" | "curves" | "vars" | "ops" | "alarms";

export function Row({ k, children, mono }: { k: ReactNode; children: ReactNode; mono?: boolean }) {
  return (
    <div style={css("display: flex; align-items: baseline; gap: 10px; padding: 7px 0; border-bottom: 1px solid var(--line-soft); font-size: 12.5px")}>
      <span style={css("color: var(--muted); white-space: nowrap; overflow: hidden; text-overflow: ellipsis; min-width: 0")}>{k}</span>
      <span style={css("flex: 1")}></span>
      <span className={mono ? "mono" : undefined} style={css("color: var(--text); font-weight: 500; text-align: right; min-width: 0; overflow-wrap: anywhere")}>{children}</span>
    </div>
  );
}

const H3 = ({ children, note }: { children: ReactNode; note?: ReactNode }) => (
  <div style={css("font-size: 13px; font-weight: 600; margin-bottom: 2px")}>
    {children}
    {note ? <span style={css("font-size: 11.5px; color: var(--muted); font-weight: 400")}>{" "}{note}</span> : null}
  </div>
);

const Faint = ({ children }: { children: ReactNode }) => <div style={css("font-size: 11.5px; color: var(--faint); padding-top: 6px")}>{children}</div>;

const Empty = ({ children }: { children: ReactNode }) => <div style={css("padding: 28px 0; text-align: center; font-size: 12.5px; color: var(--muted)")}>{children}</div>;

export function Header({ d, actions }: { d: ExperimentDetailDto; actions: ReactNode }) {
  const e = d.experiment;
  const look = stateLook(e.state);
  const top = [e.runId, e.projectName && e.projectName !== e.flowName ? `项目「${e.projectName}」` : null, e.simulation ? "模拟设备" : "真实设备", e.recovered ? "Runtime 重启后续跑过" : null]
    .filter(Boolean).join(" · ");
  const line = [spanText(e), runDuration(e), e.startedBy, e.terminal].filter(Boolean).join(" · ");
  return (
    <div style={css("display: flex; align-items: flex-start; gap: 12px; flex-wrap: wrap")}>
      <div style={css("flex: 1; min-width: 260px")}>
        <div className="muted" style={css("font-size: 11px")}>{tt(top)}</div>
        <div style={css("display: flex; align-items: baseline; gap: 10px; flex-wrap: wrap")}>
          <span style={css("font-size: 19px; font-weight: 600")}>{e.flowName}</span>
          <span style={css(`display: inline-flex; align-items: center; gap: 4px; font-size: 13px; font-weight: 600; color: ${look.color === "var(--text-2)" ? "var(--text)" : look.color}`)}>
            <span className={look.blink ? "ms blink" : "ms"} aria-hidden="true" style={css(`font-size: 16px; color: ${look.dot};`)}>
              {e.state === "Completed" ? "check_circle" : e.state === "Error" ? "error" : look.blink ? "radio_button_checked" : "pause_circle"}
            </span>
            {tt(look.text)}
          </span>
          <span className="mono muted" style={css("font-size: 12px")}>{tt(line)}</span>
        </div>
      </div>
      {actions}
    </div>
  );
}

export function Tabs({ tab, onTab, d, ops }: { tab: Tab; onTab: (t: Tab) => void; d: ExperimentDetailDto; ops: AuditEntryDto[] | null }) {
  const items: { id: Tab; label: string }[] = [
    { id: "summary", label: "概要" },
    { id: "steps", label: `步骤 ${d.nodes.length}` },
    { id: "curves", label: d.series.length ? `曲线 ${d.series.length}` : "曲线" },
    { id: "vars", label: `变量 ${d.variables.length}` },
    { id: "ops", label: ops ? `操作记录 ${ops.length}` : "操作记录" },
    { id: "alarms", label: `报警 ${d.alarms.length}` },
  ];
  return (
    <div style={css("margin-top: 12px")}>
      <div className="seg" style={css("font-size: 12px")} role="tablist">
        {items.map((it) => (
          <button key={it.id} type="button" role="tab" aria-selected={tab === it.id} className={tab === it.id ? "on" : ""} onClick={() => onTab(it.id)}
            style={css(tab === it.id ? "background: var(--text); color: #fff; box-shadow: none" : "")}>{tt(it.label)}</button>
        ))}
      </div>
    </div>
  );
}

/** 读数：按需取，同一次运行里缓存；version 变了（在跑的那次又有新读数）就重新取，取回来之前先显示旧的 */
export function useSeries(runId: string, tags: string[], version: string | number = 0): { data: Record<string, TagHistoryDto>; err: string | null } {
  const [data, setData] = useState<Record<string, TagHistoryDto>>({});
  const [err, setErr] = useState<string | null>(null);
  const [forRun, setForRun] = useState(runId);
  const fetched = useRef<Record<string, string>>({});   // tag → 取的时候的 version
  if (forRun !== runId) {
    // 换了一次运行：在渲染时就清掉，免得先画出上一次的曲线
    setForRun(runId);
    setData({});
    setErr(null);
    fetched.current = {};
  }
  const key = tags.join(",");
  const ver = String(version);
  useEffect(() => {
    const need = tags.filter((t) => fetched.current[t] !== ver);
    if (!need.length) return;
    need.forEach((t) => { fetched.current[t] = ver; });
    let off = false;
    api.experimentSeries(runId, need).then(
      (list) => { if (!off) setData((d) => ({ ...d, ...Object.fromEntries(list.map((h) => [h.tag, h])) })); },
      (e) => {
        need.forEach((t) => { delete fetched.current[t]; });
        if (!off) setErr(e instanceof Error ? e.message : String(e));
      },
    );
    return () => { off = true; need.forEach((t) => { if (fetched.current[t] === ver) delete fetched.current[t]; }); };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [runId, key, ver]);
  return { data: forRun === runId ? data : {}, err };
}

// ================= 概要 =================

export function Summary({ d, ops, now, onTab, noteButton, resultsButton, signBox, store }: {
  d: ExperimentDetailDto; ops: AuditEntryDto[] | null; now: number; onTab: (t: Tab) => void; noteButton: ReactNode; resultsButton?: ReactNode; signBox?: ReactNode; store: string | null;
}) {
  const e = d.experiment;
  // 概要里画一路：记的笔数最多的那路（读数有变化才会多记，最能看出过程）
  const first = d.series.reduce<typeof d.series[number] | null>((a, s) => (!a || s.points > a.points ? s : a), null);
  const { data, err } = useSeries(e.runId, first ? [first.tag] : [], liveVersion(d));
  const [from, to] = spanOf(d, now);
  const params = Object.entries(e.parameterOverrides);
  const points = d.series.reduce((n, s) => n + s.points, 0);

  return (
    <>
      <div style={css("margin-top: 10px; padding: 10px 0; border-top: 1px solid var(--line-soft); border-bottom: 1px solid var(--line-soft)")}>
        {first ? (
          <>
            <div style={css("display: flex; align-items: baseline; gap: 8px; font-size: 12px; margin-bottom: 4px")}>
              <b>{`${first.deviceName ?? first.deviceId} ${first.name}`}</b>
              <span className="muted">{tt([first.unit, "全程", d.series.length > 1 ? `还有 ${d.series.length - 1} 路在「曲线」里` : null].filter(Boolean).join(" · "))}</span>
              <span style={css("flex: 1")}></span>
              <button type="button" className="link" style={css("color: var(--text); font-size: 12px")} onClick={() => onTab("curves")}>
                {tt("看全部曲线")}
              </button>
              <button type="button" className="link" style={css("color: var(--text); font-size: 12px")} onClick={() => goData({ run: e.runId, fields: [first.tag] })}>
                {tt("在数据页打开")}
                <span className="ms" aria-hidden="true" style={css("font-size: 14px;")}>{"arrow_forward"}</span>
              </button>
            </div>
            {err ? <Empty>{tt("读数取不到：") + err}</Empty> : <Chart series={data[first.tag] ? [data[first.tag]] : []} nodes={d.nodes} from={from} to={to} mono pauses={e.pauses} limits={e.limits} />}
          </>
        ) : (
          <Empty>{tt(e.readingsClearedAt
            ? `原始读数按「存多久」的设置在 ${stamp(e.readingsClearedAt).slice(0, 10)} 删了（步骤、结果、报警、签名都还在）`
            : "这次运行没有记下设备读数（运行期间每 2–5 s 记一笔数值读数；模拟反应器这类没有数值读数的设备没有曲线）")}</Empty>
        )}
      </div>
      <div style={css("display: grid; grid-template-columns: repeat(auto-fit, minmax(220px, 1fr)); gap: 28px; margin-top: 14px")}>
        <div style={css("min-width: 0")}>
          <H3>{tt("参数")}</H3>
          {params.length ? params.slice(0, 6).map(([k, v]) => <Row key={k} k={<span title={k}>{paramName(k)}</span>}>{v}</Row>)
            : <Row k={tt("这次没有改参数")}>{tt("按流程里写的")}</Row>}
          {params.length > 6 ? <Faint>{tt(`还有 ${params.length - 6} 个，导出报告里有全部`)}</Faint> : null}
          <Faint>{tt(`流程版本 ${e.flowVersion ?? NONE}`)}</Faint>
        </div>
        <div style={css("min-width: 0")}>
          <H3>{tt("结果")}</H3>
          {(e.results ?? []).map((r) => (
            <Row key={r.name} k={<span title={tt(`${r.source ?? "手填"} · ${r.filledBy}`)}>{r.name}</span>} mono>{`${num(r.value)}${r.unit ? " " + r.unit : ""}`}</Row>
          ))}
          <Row k={tt("做了几步")}>{`${e.completedNodes} / ${e.totalNodes}`}</Row>
          <Row k={tt("说明")}>{e.message ?? NONE}</Row>
          {e.error ? <Row k={tt("出错")}><span style={css("color: #C42626")}>{e.error}</span></Row> : null}
          <div style={css("margin-top: 4px")}>{resultsButton}</div>
        </div>
        <div style={css("min-width: 0")}>
          <H3>{tt("用到的设备")}</H3>
          {d.devices.length ? d.devices.map((x) => <Row key={x.deviceId} k={x.deviceName ?? x.deviceId}><span className="mono" style={css("font-size: 11.5px")}>{x.deviceId}</span></Row>)
            : <Row k={tt("没有记下")}>{NONE}</Row>}
          <Faint>{tt(d.alarms.length ? `这次有 ${d.alarms.length} 条报警` : "这次没有报警")}</Faint>
        </div>
      </div>
      {signBox}
      <div style={css("font-size: 13px; font-weight: 600; margin: 16px 0 2px")}>
        {tt("操作记录")}{" "}
        <span style={css("font-size: 11.5px; color: var(--muted); font-weight: 400")}>{tt(ops ? (ops.length > 5 ? "· 前 5 条" : "") : "· 在取")}</span>
      </div>
      {ops && ops.length === 0 ? <div style={css("padding: 7px 0; font-size: 12.5px; color: var(--muted)")}>{tt("没有记下操作（Runtime 自己续跑的、这一版之前跑的没有）")}</div> : null}
      {(ops ?? []).slice(0, 5).map((a) => <OpRow key={a.seq} a={a} />)}
      {d.notes.length ? (
        <>
          <div style={css("font-size: 13px; font-weight: 600; margin: 16px 0 2px")}>{tt("备注")}</div>
          {d.notes.map((n) => (
            <div key={n.id} style={css("display: grid; grid-template-columns: 110px 76px 1fr; gap: 10px; padding: 7px 0; border-bottom: 1px solid var(--line-soft); font-size: 12.5px")}>
              <span className="mono" style={css("color: var(--muted)")}>{stamp(n.at).slice(5, 16)}</span>
              <span>{n.author}</span>
              <span style={css("white-space: pre-wrap; overflow-wrap: anywhere")}>{n.text}</span>
            </div>
          ))}
        </>
      ) : null}
      <span style={css("flex: 1; min-height: 12px")}></span>
      <div style={css("display: flex; align-items: center; gap: 12px; padding-top: 10px; border-top: 1px solid var(--line-soft); font-size: 11.5px; color: var(--faint); flex-wrap: wrap")}>
        <span>{tt([`设备读数 ${d.series.length} 路 · ${points} 笔`, store, d.pending ? "有记录还没写进库，稍后刷新" : null].filter(Boolean).join(" · "))}</span>
        <span style={css("flex: 1")}></span>
        {noteButton}
      </div>
    </>
  );
}

export function OpRow({ a }: { a: AuditEntryDto }) {
  const sys = a.user.id == null;
  const text = [a.action, a.change, a.reason ? `原因：${a.reason}` : null, a.terminal !== "现场工作站" && !sys ? a.terminal : null].filter(Boolean).join(" · ");
  return (
    <div style={css("display: grid; grid-template-columns: 70px 76px 1fr; gap: 10px; padding: 7px 0; border-bottom: 1px solid var(--line-soft); font-size: 12.5px")}>
      <span className="mono" style={css("color: var(--muted)")}>{clock(a.at, true)}</span>
      <span style={css(sys ? "color: var(--muted); overflow: hidden; text-overflow: ellipsis; white-space: nowrap" : "color: var(--text); overflow: hidden; text-overflow: ellipsis; white-space: nowrap")}>{a.user.name}</span>
      <span style={css("min-width: 0; overflow-wrap: anywhere")}>
        {text}
        {a.signature ? <span className="muted">{" · " + tt("签了名")}</span> : null}
        {!a.ok ? <span style={css("color: #C42626")}>{" · " + a.result}</span> : null}
      </span>
    </div>
  );
}

// ================= 步骤 =================

export function Steps({ d }: { d: ExperimentDetailDto }) {
  // 读回来的状态码写成字（设备还在、驱动写了意思的才有）
  const meaning = useMeanings(d.devices.map((x) => x.deviceId));
  if (!d.nodes.length) return <Empty>{tt("这次运行没有步骤记录")}</Empty>;
  const cols = "display: grid; grid-template-columns: 70px minmax(0, 1.2fr) minmax(0, 1fr) 70px 78px; gap: 10px; align-items: baseline";
  return (
    <div style={css("margin-top: 10px; flex: 1; min-height: 0; overflow: auto")}>
      <div style={css(cols + "; padding: 6px 0; font-size: 11.5px; color: var(--muted); border-bottom: 1px solid var(--line-soft); position: sticky; top: 0; background: #fff")}>
        <span>{tt("开始")}</span><span>{tt("这一步")}</span><span>{tt("做了什么")}</span><span style={css("text-align: right")}>{tt("用时")}</span><span>{tt("结果")}</span>
      </div>
      {d.nodes.map((n) => {
        const look = nodeLook(n.status);
        const it = iterationOf(n.path);
        const depth = n.path.split("/").filter((x) => !x.startsWith("i")).length - 1;
        const what = whatText(n);
        const params = n.inputs ? Object.entries(n.inputs).map(([k, v]) => `${k}=${v}`).join(" · ") : "";
        const outs = n.outputs ? Object.entries(n.outputs).map(([k, v]) => `${k}=${meaning(n.deviceId, n.commandName, k, v) ?? (typeof v === "number" ? num(v) : v == null ? "—（没读到）" : String(v))}`).join(" · ") : "";
        return (
          <div key={n.seq} style={css(cols + "; padding: 7px 0; border-bottom: 1px solid var(--line-soft); font-size: 12.5px")}>
            <span className="mono" style={css("color: var(--muted)")}>{clock(n.startedAt, true)}</span>
            <span style={{ ...css("min-width: 0"), paddingLeft: Math.min(depth, 4) * 12 }}>
              <span style={css("font-weight: 500")}>{n.displayName}</span>
              {it != null ? <span className="muted">{" · " + tt(`第 ${it} 遍`)}</span> : null}
              {n.attempt > 1 ? <span className="muted">{" · " + tt(`第 ${n.attempt} 次`)}</span> : null}
              {n.error ? <div style={css("font-size: 11.5px; color: #C42626; overflow-wrap: anywhere")}>{n.error}</div> : null}
            </span>
            <span style={css("min-width: 0; color: var(--text-2); overflow-wrap: anywhere")}>
              {what || NONE}
              {params ? <div className="mono" style={css("font-size: 11px; color: var(--muted)")}>{params}</div> : null}
              {outs ? <div className="mono" style={css("font-size: 11px; color: var(--muted)")}>{"→ " + outs}</div> : null}
            </span>
            <span className="mono" style={css("text-align: right; color: var(--text-2)")}>{n.durationMs == null ? NONE : n.durationMs < 1000 ? `${Math.round(n.durationMs)} ms` : n.durationMs < 60000 ? `${(n.durationMs / 1000).toFixed(1)} s` : `${Math.round(n.durationMs / 60000)} min`}</span>
            <span style={css(`color: ${look.color}`)}>{tt(look.text)}</span>
          </div>
        );
      })}
    </div>
  );
}

// ================= 曲线 =================

export function Curves({ d, now }: { d: ExperimentDetailDto; now: number }) {
  // 先勾记的笔数最多的 3 路（读数有变化才会多记）
  const busiest = () => [...d.series].sort((a, b) => b.points - a.points).slice(0, 3).map((s) => s.tag);
  const [picked, setPicked] = useState<string[]>(busiest);
  useEffect(() => setPicked(busiest()), [d.experiment.runId]); // eslint-disable-line react-hooks/exhaustive-deps
  const { data, err } = useSeries(d.experiment.runId, picked, liveVersion(d));
  const [from, to] = spanOf(d, now);
  // 同一个单位画在一张图里
  const groups = useMemo(() => {
    const m = new Map<string, string[]>();
    for (const t of picked) {
      const u = d.series.find((s) => s.tag === t)?.unit ?? "";
      m.set(u, [...(m.get(u) ?? []), t]);
    }
    return [...m.entries()];
  }, [picked, d.series]);
  if (!d.series.length) return <Empty>{tt(d.experiment.readingsClearedAt ? `原始读数按「存多久」的设置在 ${stamp(d.experiment.readingsClearedAt).slice(0, 10)} 删了` : "这次运行没有记下设备读数")}</Empty>;
  const color = (tag: string) => COLORS[d.series.findIndex((s) => s.tag === tag) % COLORS.length];

  return (
    <div style={css("margin-top: 10px; flex: 1; min-height: 0; overflow: auto")}>
      <div style={css("display: flex; flex-wrap: wrap; gap: 6px 14px; padding-bottom: 10px; border-bottom: 1px solid var(--line-soft)")}>
        {d.series.map((s) => {
          const on = picked.includes(s.tag);
          return (
            <label key={s.tag} title={tt(`${s.points} 笔 · ${clock(s.first)}–${clock(s.last)}`)}
              style={css(on ? "display: inline-flex; align-items: center; gap: 6px; font-size: 12px; cursor: pointer; font-weight: 600" : "display: inline-flex; align-items: center; gap: 6px; font-size: 12px; cursor: pointer; color: var(--muted)")}>
              <input type="checkbox" checked={on} onChange={(ev) => setPicked((p) => ev.target.checked ? [...p, s.tag].slice(-8) : p.filter((x) => x !== s.tag))}
                style={css("position: absolute; opacity: 0; width: 0; height: 0")} />
              <span style={{ ...css("width: 14px; height: 3px; border-radius: 2px"), background: on ? color(s.tag) : "#C9CDD3" }}></span>
              {`${s.deviceName ?? s.deviceId} ${s.name}`}
              {s.unit ? <span className="muted" style={css("font-weight: 400")}>{s.unit}</span> : null}
            </label>
          );
        })}
        <span style={css("flex: 1")}></span>
        <button type="button" className="link" style={css("color: var(--text); font-size: 12px")} disabled={!picked.length}
          title={picked.length ? tt("把勾的这几路带到数据页：同一台设备同一单位放一格，能放大、能和别的运行对比") : tt("先勾一路读数")}
          onClick={() => goData({ run: d.experiment.runId, fields: picked })}>
          {tt("在数据页打开")}
          <span className="ms" aria-hidden="true" style={css("font-size: 14px;")}>{"arrow_forward"}</span>
        </button>
      </div>
      {err ? <Empty>{tt("读数取不到：") + err}</Empty> : null}
      {groups.map(([unit, tags], i) => (
        <div key={unit} style={css("padding: 10px 0; border-bottom: 1px solid var(--line-soft)")}>
          <div style={css("display: flex; gap: 14px; flex-wrap: wrap; font-size: 12px; margin-bottom: 4px")}>
            <b>{unit || tt("没有单位")}</b>
            {tags.map((t) => {
              const s = d.series.find((x) => x.tag === t)!;
              return <span key={t} style={css("display: inline-flex; align-items: center; gap: 5px; color: var(--text-2)")}><span style={{ ...css("width: 12px; height: 2px"), background: color(t) }}></span>{`${s.deviceName ?? s.deviceId} ${s.name}`}</span>;
            })}
          </div>
          <Chart series={tags.map((t) => data[t]).filter((x): x is TagHistoryDto => !!x)} nodes={d.nodes} from={from} to={to} height={i === 0 ? 220 : 180} bands={i === 0} pauses={d.experiment.pauses} limits={d.experiment.limits}
            colors={tags.map(color)} />
        </div>
      ))}
      {!picked.length ? <Empty>{tt("上面勾一路读数")}</Empty> : null}
    </div>
  );
}

// ================= 变量 =================

export function Vars({ d }: { d: ExperimentDetailDto }) {
  if (!d.variables.length) return <Empty>{tt("这次运行没有变量变化")}</Empty>;
  const step = (id: string | null) => (id ? d.nodes.find((n) => n.nodeId === id)?.displayName ?? id : NONE);
  const last = new Map<string, string | null>();
  d.variables.forEach((v) => last.set(v.name, v.value));
  return (
    <div style={css("margin-top: 10px; flex: 1; min-height: 0; overflow: auto")}>
      <div style={css("display: grid; grid-template-columns: repeat(auto-fill, minmax(200px, 1fr)); gap: 0 28px; margin-bottom: 14px")}>
        {[...last.entries()].map(([k, v]) => <Row key={k} k={k} mono>{v ?? NONE}</Row>)}
      </div>
      <H3 note={tt(`· 每次变化 ${d.variables.length} 条`)}>{tt("怎么变的")}</H3>
      {d.variables.map((v, i) => (
        <div key={i} style={css("display: grid; grid-template-columns: 70px minmax(0, 1fr) minmax(0, 1fr) minmax(0, 1fr); gap: 10px; padding: 7px 0; border-bottom: 1px solid var(--line-soft); font-size: 12.5px")}>
          <span className="mono" style={css("color: var(--muted)")}>{clock(v.at, true)}</span>
          <span>{v.name}</span>
          <span className="mono" style={css("overflow-wrap: anywhere")}>{v.value ?? NONE}</span>
          <span className="muted" style={css("overflow: hidden; text-overflow: ellipsis; white-space: nowrap")}>{step(v.nodeId)}</span>
        </div>
      ))}
    </div>
  );
}

// ================= 操作记录 / 报警 =================

export function Ops({ ops }: { ops: AuditEntryDto[] | null }) {
  if (!ops) return <Empty>{tt("在取")}</Empty>;
  if (!ops.length) return <Empty>{tt("没有记下操作（Runtime 自己续跑的、这一版之前跑的没有）")}</Empty>;
  return <div style={css("margin-top: 10px; flex: 1; min-height: 0; overflow: auto")}>{ops.map((a) => <OpRow key={a.seq} a={a} />)}</div>;
}

const PRI: Record<string, { text: string; color: string }> = {
  Critical: { text: "严重", color: "#C42626" }, Warning: { text: "警告", color: "#BA7517" }, Info: { text: "提示", color: "var(--muted)" },
};

export function Alarms({ d }: { d: ExperimentDetailDto }) {
  if (!d.alarms.length) return <Empty>{tt("这次运行没有报警")}</Empty>;
  return (
    <div style={css("margin-top: 10px; flex: 1; min-height: 0; overflow: auto")}>
      {d.alarms.map((a) => {
        const p = PRI[a.priority] ?? PRI.Info;
        const val = a.value != null ? `${num(a.value)}${a.unit ? " " + a.unit : ""}` + (a.limit != null ? ` · 限值 ${num(a.limit)}` : "") : null;
        const tail = [a.returnedAt ? `${clock(a.returnedAt, true)} 恢复` : "没恢复", a.ackedAt ? `${a.ackedBy ?? ""} ${clock(a.ackedAt, true)} 确认` : "没确认"].join(" · ");
        return (
          <div key={a.alarmId} style={css("display: grid; grid-template-columns: 70px 14px minmax(0, 1fr); gap: 10px; padding: 8px 0; border-bottom: 1px solid var(--line-soft); font-size: 12.5px")}>
            <span className="mono" style={css("color: var(--muted)")}>{clock(a.raisedAt, true)}</span>
            <span style={css("padding-top: 5px")}><span className="dot" style={{ ...css("display: block; width: 8px; height: 8px; border-radius: 50%"), background: p.color }}></span></span>
            <span style={css("min-width: 0")}>
              <b>{a.title}</b>
              <span className="muted">{" · " + [tt(p.text), a.deviceName, val].filter(Boolean).join(" · ")}</span>
              <div style={css("font-size: 11.5px; color: var(--muted)")}>{tt(tail)}{a.context ? " · " + a.context : ""}</div>
            </span>
          </div>
        );
      })}
    </div>
  );
}
