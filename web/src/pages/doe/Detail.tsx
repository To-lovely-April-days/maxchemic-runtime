import { useCallback, useEffect, useState, useRef } from "react";
import { api } from "../../api/rest";
import { useLive } from "../../api/live";
import type { DoeDto, DoeReportDto, DoeSuggestionDto, DoeSummaryReportDto, DoeSurfaceDto, DoeTrialDto } from "../../api/types";
import { duration, whenAt } from "../../app/format";
import { useControl } from "../../app/control";
import { PrintPortal } from "../../app/print";
import { P } from "../../app/permissions";
import { goData, goDoe, goFlow } from "../../app/router";
import { saveBlob } from "../history/model";
import { css } from "../../design/css";
import { t as tt } from "../../i18n";
import { AddTrialDialog, EditDialog, FillDialog, StopDialog } from "./Dialogs";
import { NarrowDialog, WriteBackDialog } from "./Finish";
import { DoePrintReport } from "./Report";
import { FillManyDialog } from "./FillMany";
import { DoeSummaryView, usedTime } from "./Summary";
import { bestOf, fmt, madeOf, ResultChart, SOURCE_NAMES, statusLook, SurfaceMap, TRIAL_LOOK, stopAtText, EngineLine } from "./ui";

/** DOE 详情（#/doe/<ID>，画板 Helm-DoeEdit 的底页）：每一次、下一组建议、结果曲线、模型觉得哪里好。 */
export function DoeDetail({ id }: { id: string }) {
  const control = useControl();
  const run = useLive((s) => s.run);
  const [d, setD] = useState<DoeDto | null>(null);
  const [err, setErr] = useState<string | null>(null);
  const [next, setNext] = useState<DoeSuggestionDto | null>(null);
  // 几组同时跑：每一组在哪个项目上（项目名）
  const [projectNames, setProjectNames] = useState<Record<string, string>>({});
  // 每一次的样品码（流程「样品」步骤新建的，按运行对上）
  const [codes, setCodes] = useState<Record<string, string[]>>({});
  const codesRef = useRef(codes);
  codesRef.current = codes;
  const runKey = (d?.trials ?? []).map((t) => `${t.runId ?? ""}:${t.status}`).join(",");
  useEffect(() => {
    // 每一次按它的运行要（在跑的过一会儿再要一次，跑完的要过就不再要）
    const read = () => {
      for (const t of d?.trials ?? []) {
        if (!t.runId) continue;
        const live = t.status === "Running" || t.status === "Starting";
        if (!live && codesRef.current[t.runId]) continue;
        const id = t.runId;
        api.runSamples(id).then((x) => setCodes((m) => ({ ...m, [id]: x.map((y) => y.id) })), () => {});
      }
    };
    read();
    const timer = setInterval(read, 5000);
    return () => clearInterval(timer);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [runKey]);
  useEffect(() => { api.projects().then((ps) => setProjectNames(Object.fromEntries(ps.map((p) => [p.id, p.name]))), () => {}); }, []);
  const [pair, setPair] = useState(0);
  const [surface, setSurface] = useState<DoeSurfaceDto | null>(null);
  const [dlg, setDlg] = useState<null | "edit" | "stop" | "add" | "narrow" | "writeback" | "fillMany" | { fill: number }>(null);
  const [showAll, setShowAll] = useState(false);
  const [summary, setSummary] = useState<DoeSummaryReportDto | null>(null);
  const [quick, setQuick] = useState<Record<number, string>>({});
  const [notice, setNotice] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [actErr, setActErr] = useState<string | null>(null);
  const [printing, setPrinting] = useState<DoeReportDto | null>(null);

  const load = useCallback(() => {
    api.doe(id).then((x) => { setD(x); setErr(null); }, (e: Error) => setErr(e.message));
    api.doeNext(id).then(setNext, () => setNext(null));
  }, [id]);
  useEffect(() => { load(); const t = setInterval(load, 2500); return () => clearInterval(t); }, [load]);

  const pairs = d ? d.variables.flatMap((a, i) => d.variables.slice(i + 1).map((b) => [a, b] as const)) : [];
  const pk = pairs[pair] ? `${pairs[pair][0].key}|${pairs[pair][1].key}` : "";
  const doneCount = d?.trials.filter((t) => t.status === "Done").length ?? 0;
  useEffect(() => {
    if (!d || !pairs[pair]) { setSurface(null); return; }
    api.doeSurface(id, pairs[pair][0].key, pairs[pair][1].key).then(setSurface, () => setSurface(null));
  }, [id, pk, doneCount]); // eslint-disable-line react-hooks/exhaustive-deps

  if (!d) return <main className="page"><div className="muted" style={css("padding: 20px")}>{err ? tt("读不到这个 DOE：") + err : tt("在读…")}</div></main>;

  const whyEdit = control.whyFor(P.DoeEdit);
  const whyOp = control.why();
  const whyFill = control.whyFor(P.DoeFill);
  const act = async (f: () => Promise<DoeDto>) => {
    setBusy(true);
    setActErr(null);
    try { setD(await f()); api.doeNext(id).then(setNext, () => setNext(null)); return true; } catch (e) { setActErr((e as Error).message); return false; } finally { setBusy(false); }
  };

  const best = bestOf(d);
  const made = madeOf(d);
  const awaiting = d.trials.filter((t) => t.status === "AwaitResult");
  const running = d.trials.find((t) => t.status === "Running" || t.status === "Starting") ?? null;
  const runningN = d.trials.filter((t) => t.status === "Running" || t.status === "Starting").length;
  const multi = (d.parallel ?? 1) > 1 || d.trials.some((t) => t.lane);
  const left = Math.max(0, d.maxTrials - made - runningN);
  const look = statusLook({ status: d.status, held: d.held, runningNo: running?.no ?? null, awaitCount: awaiting.length });
  const unit = d.objective.unit ? " " + d.objective.unit : "";
  const live = running?.runId && run?.runId === running.runId ? run : null;
  const open = d.status === "Running" || d.status === "Paused";
  const full = made + d.trials.filter((t) => t.status === "Running" || t.status === "Starting").length >= d.maxTrials;
  const rows: (DoeTrialDto | { no: number; empty: true })[] = [...d.trials];
  const shownNext = next && !d.trials.some((t) => t.no === next.no && t.status === "Planned") && open && !full ? next : null;
  const maxNo = Math.max(d.maxTrials, ...d.trials.map((t) => t.no));
  for (let no = (d.trials.length ? Math.max(...d.trials.map((t) => t.no)) : 0) + (shownNext ? 2 : 1); no <= Math.min(maxNo, (d.trials.length ? Math.max(...d.trials.map((t) => t.no)) : 0) + 3); no++) rows.push({ no, empty: true });

  const ended = d.status === "Done" || d.status === "Stopped";
  const openWith = (which: "narrow" | "writeback") => {
    setActErr(null);
    api.doeSummary(id).then((x) => { setSummary(x); setDlg(which); }, (e: Error) => setActErr(e.message));
  };
  const quickFill = (t: DoeTrialDto) => {
    // 框里显示的是先存着的结果：没动过就提交它；「不算进模型」照之前选的
    const raw = (quick[t.no] ?? (t.result != null ? String(t.result) : "")).trim();
    const v = Number(raw);
    if (raw === "" || !Number.isFinite(v)) { setDlg({ fill: t.no }); return; }
    void act(() => api.doeFill(id, t.no, { result: v, metrics: Object.fromEntries(d.metrics.map((m) => [m.name, t.metrics[m.name] ?? null])), note: t.note, counted: t.counted, submit: true }))
      .then((ok) => { if (ok) setQuick((q) => { const n = { ...q }; delete n[t.no]; return n; }); });
  };
  const results = d.trials.filter((t) => t.result != null).map((t) => t.result!);
  const rLo = results.length ? Math.min(...results) : 0, rHi = results.length ? Math.max(...results) : 1;
  const exportCsv = () => {
    const head = ["次", "怎么来", "状态", ...d.variables.map((v) => `${v.label}${v.unit ? `(${v.unit})` : ""}`), `${d.objective.name}${d.objective.unit ? `(${d.objective.unit})` : ""}`, ...d.metrics.map((m) => `${m.name}${m.unit ? `(${m.unit})` : ""}`), "算进模型", "运行编号", "备注"];
    const q = (s: string) => (/[",\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s);
    const lines = d.trials.map((t) => [String(t.no), SOURCE_NAMES[t.source] ?? t.source, TRIAL_LOOK[t.status]?.text || "做完", ...d.variables.map((v) => fmt(t.params[v.key], v.decimals)),
      t.result != null ? String(t.result) : "", ...d.metrics.map((m) => (t.metrics[m.name] != null ? String(t.metrics[m.name]) : "")), t.counted ? "是" : "否", t.runId ?? "", t.note ?? t.problem ?? ""].map(q).join(","));
    saveBlob(new Blob(["﻿" + [head.map(q).join(","), ...lines].join("\n")], { type: "text/csv;charset=utf-8" }), `${d.name}.csv`);
  };

  const exporting = useRef(false);   // 连点两下只导一次（每导一次记一条审计）
  const exportPdf = () => {
    if (exporting.current || printing) return;
    exporting.current = true;
    setActErr(null);
    api.doeReport(id).then(setPrinting, (e: Error) => setActErr(e.message)).finally(() => { exporting.current = false; });
  };

  const cols = `40px 60px repeat(${d.variables.length}, minmax(64px, 1fr)) 120px minmax(150px, 1.4fr)`;

  return (
    <main className="page" style={css("flex: 1 1 auto; min-height: 0; position: relative")}>
      <section className="card" style={css("display: flex; align-items: center; gap: 16px; flex: none")}>
        <button type="button" className="round line" title={tt("回到 DOE 列表")} aria-label={tt("返回")} onClick={() => goDoe()}>
          <span className="ms" aria-hidden="true" style={css("font-size: 20px;")}>{"arrow_back"}</span>
        </button>
        <div style={css("min-width: 0")}>
          <div className="muted" style={css("font-size: 11px")}>
            {"DOE / "}<button type="button" className="link" style={css("color: var(--muted); font-size: 11px")} onClick={() => goFlow(d.projectId)}>{d.projectName}</button>
            {d.parentId ? <> · <button type="button" className="link" style={css("color: var(--muted); font-size: 11px")} onClick={() => goDoe(d.parentId)}>{tt("上一轮")}</button></> : null}
          </div>
          <div style={css("display: flex; align-items: baseline; gap: 10px")}>
            <span style={css("font-size: 20px; font-weight: 600; white-space: nowrap; overflow: hidden; text-overflow: ellipsis")}>{d.name}</span>
            <span style={{ ...css("font-size: 13px; font-weight: 600; white-space: nowrap"), color: look.color }}>{tt(look.text.split(" · ")[0])}</span>
            <span className="muted" style={css("font-size: 12px; white-space: nowrap; overflow: hidden; text-overflow: ellipsis")}>
              {tt(ended ? `${made} / ${d.maxTrials} 次${d.held ? ` · ${d.held}` : ""} · 用了 ${usedTime(d)}${d.writtenBack ? ` · 写回：${d.writtenBack}` : ""}` : `第 ${runningN > 1 ? `${made + 1}–${Math.min(made + runningN, d.maxTrials)}` : Math.min(made + runningN, d.maxTrials)} / ${d.maxTrials} 次${d.startedAt ? ` · ${whenAt(d.startedAt)} 开始` : ""}`)}
            </span>
          </div>
        </div>
        <span style={css("flex: 1")}></span>
        {!ended ? <div style={css("font-size: 12px; line-height: 1.75")}>
          <div style={css("display: flex; align-items: center; gap: 6px")}>
            <span className="ms line" aria-hidden="true" style={css("font-size: 16px; color: var(--muted)")}>{"star"}</span>
            <span className="muted">{tt("最好")}</span>
            <b className="mono">{best ? `${fmt(best.result, 1)}${unit}` : "—"}</b>
            {best ? <span className="muted">{tt(`· 第 ${best.no} 次`)}</span> : null}
          </div>
          <div style={css("display: flex; align-items: center; gap: 6px")}>
            <span className="ms line" aria-hidden="true" style={css("font-size: 16px; color: var(--muted)")}>{"timer"}</span>
            <span className="muted">{tt("还剩最多")}</span>
            <b className="mono">{tt(`${left} 次${d.minutesPerRun != null ? ` · 约 ${duration(left * d.minutesPerRun * 60000)}` : ""}`)}</b>
          </div>
        </div> : null}
        <span style={css("width: 1px; height: 28px; background: var(--line)")}></span>
        {ended ? (
          <>
            <button type="button" className="btn line" disabled={!!printing} title={tt("排成 A4，交给浏览器打印成 PDF")} onClick={exportPdf}><span className="ms" aria-hidden="true" style={css("font-size: 17px;")}>{"description"}</span>{tt("导出报告")}</button>
            {showAll ? <button type="button" className="btn line" onClick={() => setShowAll(false)}><span className="ms" aria-hidden="true" style={css("font-size: 17px;")}>{"insights"}</span>{tt("看总结")}</button> : null}
            <button type="button" className="btn line" disabled={busy || !!whyEdit} title={whyEdit ? tt(whyEdit) : undefined} onClick={() => openWith("narrow")}>
              <span className="ms" aria-hidden="true" style={css("font-size: 17px;")}>{"zoom_in"}</span>{tt("缩小范围再做一轮")}
            </button>
            <button type="button" className="btn primary" style={css("background: var(--text)")} disabled={busy || !!control.whyFor(P.FlowSubmit)} title={control.whyFor(P.FlowSubmit) ? tt(control.whyFor(P.FlowSubmit)!) : undefined} onClick={() => openWith("writeback")}>
              <span className="ms" aria-hidden="true" style={css("font-size: 17px;")}>{"edit_note"}</span>{tt("把最好的参数写回流程")}
            </button>
          </>
        ) : null}
        {!ended ? <button type="button" className="orig" disabled={busy || !!whyEdit} title={whyEdit ? tt(whyEdit) : undefined} onClick={() => setDlg("edit")}>
          <span className="od" style={css("background: var(--slate)")}><span className="ms" aria-hidden="true" style={css("font-size: 15px; color: #fff;")}>{"tune"}</span></span>{tt("改这个 DOE")}
        </button> : null}
        {d.status === "Running" ? (
          <button type="button" className="orig" disabled={busy || !!whyOp} title={whyOp ? tt(whyOp) : undefined} onClick={() => void act(() => api.doePauseAfter(id, !d.pauseAfterCurrent))}>
            <span className="od" style={css(d.pauseAfterCurrent ? "background: var(--text)" : "background: var(--amber)")}><span className="ms" aria-hidden="true" style={css("font-size: 15px; color: #fff;")}>{d.pauseAfterCurrent ? "undo" : "pause"}</span></span>
            {tt(d.pauseAfterCurrent ? "做完接着下一次" : "这次做完就暂停")}
          </button>
        ) : d.status === "Paused" ? (
          <button type="button" className="orig" disabled={busy || !!whyOp} title={whyOp ? tt(whyOp) : undefined} onClick={() => void act(() => api.doeResume(id))}>
            <span className="od" style={css("background: var(--green)")}><span className="ms" aria-hidden="true" style={css("font-size: 15px; color: #fff;")}>{"play_arrow"}</span></span>{tt("接着做")}
          </button>
        ) : null}
        {open ? (
          <button type="button" className="orig" disabled={busy || !!whyEdit} title={whyEdit ? tt(whyEdit) : undefined} onClick={() => setDlg("stop")}>
            <span className="od" style={css("background: var(--red)")}><span className="ms" aria-hidden="true" style={css("font-size: 15px; color: #fff;")}>{"stop"}</span></span>{tt("停止 DOE")}
          </button>
        ) : null}
      </section>
      {notice ? (
        <div className="check info" style={css("flex: none; align-items: center")}>
          <span className="ms" aria-hidden="true">{"check_circle"}</span><span style={css("flex: 1")}>{tt(notice)}</span>
          <button type="button" className="link" style={css("color: var(--text)")} onClick={() => setNotice(null)}>{tt("知道了")}</button>
        </div>
      ) : null}
      {(d.held && !ended) || d.waiting || actErr ? (
        <div className={actErr ? "check err" : "check warn"} style={css("flex: none; align-items: center")}>
          <span className="ms" aria-hidden="true">{actErr ? "error" : "info"}</span>
          <span style={css("flex: 1")}>{actErr ?? (d.held ? tt((d.status === "Done" ? "做完了：" : d.status === "Stopped" ? "停了：" : "暂停了：") + d.held) : tt(d.waiting!))}</span>
          {actErr ? <button type="button" className="link" style={css("color: var(--text)")} onClick={() => setActErr(null)}>{tt("知道了")}</button> : null}
        </div>
      ) : null}
      {ended && !showAll ? (
        <DoeSummaryView d={d} busy={busy} whyOp={whyOp} onShowAll={() => setShowAll(true)}
          onConfirm={(params) => void act(() => api.doeConfirm(id, params, 2)).then((ok) => { if (ok) setNotice("排好了：在最好的那组再跑 2 次，跑完填结果"); })} />
      ) : (
      <div className="row" style={css("flex: 1 1 auto; min-height: 0; align-items: stretch")}>
        <section className="card" style={css("flex: 1; min-width: 0; display: flex; flex-direction: column; min-height: 0")}>
          <div style={css("display: flex; align-items: baseline; gap: 10px; margin-bottom: 8px")}>
            <h3 style={css("margin: 0")}>{tt("每一次")}</h3>
            <span className="muted" style={css("font-size: 12px")}>
              {tt(`做完 ${d.trials.filter((t) => t.status === "Done").length} 次 · ${awaiting.length} 次等填${d.objective.name} · ${runningN ? `${runningN} 次在跑${(d.parallel ?? 1) > 1 ? `（同时最多 ${d.parallel} 组）` : ""}` : "没在跑"} · 最多 ${d.maxTrials} 次${(open || d.status === "Draft") && d.stopAt && new Date(d.stopAt).getTime() > Date.now() ? ` · ${stopAtText(d.stopAt)}` : ""}`)}
            </span>
            <span style={css("flex: 1")}></span>
            <button type="button" className="link" style={css("color: var(--text); font-size: 12.5px")} disabled={!open || !!whyOp} title={whyOp ? tt(whyOp) : undefined} onClick={() => setDlg("add")}>
              <span className="ms" aria-hidden="true" style={css("font-size: 15px;")}>{"add"}</span>{tt("自己加一组")}
            </button>
            <button type="button" className="link" style={css("color: var(--text); font-size: 12.5px; margin-left: 12px")}
              disabled={!!whyFill || !d.trials.some((t) => t.status === "AwaitResult" || t.status === "Done")}
              title={whyFill ? tt(whyFill) : tt("HPLC 导出的表里有好几个样品：一次填好几次")} onClick={() => setDlg("fillMany")}>
              <span className="ms" aria-hidden="true" style={css("font-size: 15px;")}>{"upload_file"}</span>{tt("拖结果文件")}
            </button>
            <button type="button" className="link" style={css("color: var(--text); font-size: 12.5px; margin-left: 12px")} onClick={exportCsv} title={tt("每一次一行的表格（CSV）")}>
              <span className="ms" aria-hidden="true" style={css("font-size: 15px;")}>{"download"}</span>{tt("导出表格")}
            </button>
            <button type="button" className="link" style={css("color: var(--text); font-size: 12.5px; margin-left: 12px")} disabled={!!printing} onClick={exportPdf} title={tt("排成 A4，交给浏览器打印成 PDF")}>
              <span className="ms" aria-hidden="true" style={css("font-size: 15px;")}>{"description"}</span>{tt("导出报告")}
            </button>
          </div>
          <div style={{ ...css("display: grid; gap: 10px; padding: 0 10px 8px; font-size: 12px; color: var(--muted); border-bottom: 1px solid var(--line)"), gridTemplateColumns: cols }}>
            <span>{tt("次")}</span><span>{tt("怎么来")}</span>
            {d.variables.map((v) => <span key={v.key} style={css("white-space: nowrap; overflow: hidden; text-overflow: ellipsis")} title={v.step ?? undefined}>{`${v.label}${v.unit ? " " + v.unit : ""}`}</span>)}
            <span>{`${d.objective.name}${unit}`}</span><span></span>
          </div>
          <div style={css("flex: 1; min-height: 0; overflow: auto")}>
            {rows.map((r) => {
              if ("empty" in r) return (
                <div key={"e" + r.no} style={{ ...css("display: grid; gap: 10px; padding: 9px 10px; font-size: 12.5px; color: var(--faint)"), gridTemplateColumns: cols }}>
                  <span className="mono">{r.no}</span><span>{"—"}</span>
                </div>
              );
              const t = r;
              const isBest = best?.no === t.no;
              const where = multi ? ` · ${projectNames[t.lane ?? d.projectId] ?? t.lane ?? d.projectName}` : "";
              const runTxt = t.status === "Running" && live ? `在跑 · 第 ${live.completedNodes + 1} 步${d.minutesPerRun != null && t.startedAt ? ` · 还要约 ${duration(Math.max(0, d.minutesPerRun * 60000 - (Date.now() - Date.parse(t.startedAt))))}` : ""}${where}`
                : t.status === "Running" || t.status === "Starting" ? `${TRIAL_LOOK[t.status].text}${where}` : null;
              return (
                <div key={t.no} onClick={() => { if (t.runId) location.hash = "#/history/" + encodeURIComponent(t.runId); }} title={t.runId ? tt("看这一次的运行记录") : undefined}
                  style={{ ...css("display: grid; gap: 10px; align-items: center; padding: 9px 10px; border-radius: 10px; font-size: 12.5px; border-bottom: 1px solid var(--line-soft)"), gridTemplateColumns: cols,
                    background: t.status === "Running" || t.status === "Starting" ? "#F2F3F6" : isBest ? "#F4F3FB" : undefined, cursor: t.runId ? "pointer" : undefined, opacity: t.status === "Skipped" ? 0.5 : 1 }}>
                  <span className="mono">{t.no}</span>
                  <span style={css("color: var(--muted)")}>{tt(SOURCE_NAMES[t.source] ?? t.source)}{t.runId && where && t.status !== "Running" && t.status !== "Starting" ? <span style={css("display: block; font-size: 11px; white-space: nowrap")}>{where.slice(3)}</span> : null}
                    {t.runId && codes[t.runId]?.length ? <span className="mono" title={tt("这一次的样品码：读结果文件时按码对上")} style={css("display: block; font-size: 11px; white-space: nowrap; color: var(--text-2)")}>{codes[t.runId].join(" ")}</span> : null}</span>
                  {d.variables.map((v) => <span key={v.key} className="mono">{fmt(t.params[v.key], v.decimals)}</span>)}
                  <span className="mono" style={{ fontWeight: isBest ? 700 : 500, color: !t.counted ? "var(--faint)" : undefined, textDecoration: !t.counted && t.result != null ? "line-through" : undefined }}>
                    {t.result != null ? fmt(t.result, 1) : ""}
                    {isBest ? <span style={css("font-size: 11px; color: #3B33A6; margin-left: 6px; font-family: inherit")}>{tt("最好")}</span> : null}
                  </span>
                  <span style={{ ...css("font-size: 12px; display: flex; align-items: center; gap: 8px; min-width: 0"), color: TRIAL_LOOK[t.status]?.color }} onClick={(e) => e.stopPropagation()}>
                    {t.status === "AwaitResult" ? (
                      <>
                        <span>{tt(t.result != null ? "先存着" : "等填")}</span>
                        <div className="pv" style={css("height: 26px; width: 64px")}>
                          <input className="mono" value={quick[t.no] ?? (t.result != null ? String(t.result) : "")} onChange={(e) => setQuick({ ...quick, [t.no]: e.target.value })}
                            onKeyDown={(e) => { if (e.key === "Enter") quickFill(t); }} aria-label={tt(`第 ${t.no} 次的${d.objective.name}`)} disabled={!!whyFill} />
                        </div>
                        <button type="button" className="link" style={css("font-size: 12px; color: var(--text)")} disabled={!!whyFill || busy} title={whyFill ? tt(whyFill) : tt("空着就打开详细的填结果")} onClick={() => quickFill(t)}>{tt("填好")}</button>
                      </>
                    ) : t.status === "Running" || t.status === "Starting" ? (
                      <span style={css("display: flex; align-items: center; gap: 6px; white-space: nowrap; overflow: hidden; text-overflow: ellipsis")}>
                        <span className="dot pulse" style={css("width: 7px; height: 7px; border-radius: 50%; background: #1D9E75; flex: none")}></span>{tt(runTxt ?? TRIAL_LOOK[t.status].text)}
                      </span>
                    ) : t.status === "Planned" ? (
                      <span style={css("white-space: nowrap; overflow: hidden; text-overflow: ellipsis")}>{tt(t.predMean != null ? `预计 ${fmt(t.predMean, 1)} ± ${fmt(t.predStd, 1)} · 排着` : "排着")}</span>
                    ) : t.status === "Done" ? (
                      <span style={css("color: var(--muted); white-space: nowrap; overflow: hidden; text-overflow: ellipsis; display: flex; align-items: center; gap: 8px; min-width: 0")}>
                        {t.result != null ? (
                          <span style={css("width: 56px; height: 4px; border-radius: 2px; background: #EEF0F3; position: relative; flex: none")}>
                            <span style={{ ...css("position: absolute; left: 0; top: 0; bottom: 0; border-radius: 2px"), width: `${rHi > rLo ? Math.round(((d.objective.direction === "min" ? rHi - t.result : t.result - rLo) / (rHi - rLo)) * 100) : 100}%`, background: isBest ? "#16181D" : t.counted ? "#C9CDD3" : "#EEF0F3" }}></span>
                          </span>
                        ) : null}
                        {tt(t.counted ? (t.note ?? (t.filledBy ? `${t.filledBy}填的` : "")) : "不算进模型")}
                        <button type="button" className="link" style={css("color: var(--muted); margin-left: 6px; font-size: 11.5px")} disabled={!!whyFill} onClick={() => setDlg({ fill: t.no })}>{tt("改")}</button>
                      </span>
                    ) : (
                      <span style={css("white-space: nowrap; overflow: hidden; text-overflow: ellipsis")} title={t.problem ?? undefined}>{tt(`${TRIAL_LOOK[t.status]?.text ?? t.status}${t.problem ? " · " + t.problem : ""}`)}</span>
                    )}
                  </span>
                </div>
              );
            })}
            {shownNext ? (
              <div style={{ ...css("display: grid; gap: 10px; align-items: center; padding: 9px 10px; font-size: 12.5px; border-radius: 10px; box-shadow: inset 0 0 0 1px dashed #BA7517"), gridTemplateColumns: cols }}>
                <span className="mono">{shownNext.no}</span>
                <span style={css("color: #BA7517")}>{tt("建议")}</span>
                {d.variables.map((v) => <span key={v.key} className="mono">{fmt(shownNext.params[v.key], v.decimals)}</span>)}
                <span></span>
                <span style={css("font-size: 12px; color: #BA7517")}>{tt(shownNext.predMean != null ? `预计 ${fmt(shownNext.predMean, 1)} ± ${fmt(shownNext.predStd, 1)}` : shownNext.text)}</span>
              </div>
            ) : null}
          </div>
          <div className="muted" style={css("font-size: 11.5px; padding-top: 8px; border-top: 1px solid var(--line-soft)")}>{tt("点一行看那一次的运行记录（曲线在运行记录里）。划掉的结果不算进模型。")}</div>
        </section>
        <section className="card" style={css("width: 420px; flex: none; overflow: auto")}>
          <div style={css("display: flex; align-items: baseline; gap: 8px")}>
            <h3 style={css("margin: 0")}>{tt("下一组建议")}</h3>
            <span className="muted" style={css("font-size: 12px")}>{next ? tt(`第 ${next.no} 次 · ${next.source === "model" ? "模型给的" : next.source === "init" ? "铺点" : next.source === "manual" ? "自己加的" : next.text}`) : ""}</span>
          </div>
          {next && open && !full ? (
            <>
              {next.predMean != null ? <div style={css("font-size: 13px; margin-top: 4px")}>{tt(`预计${d.objective.name}`)} <b className="mono">{`${fmt(next.predMean, 1)} ± ${fmt(next.predStd, 1)}${unit}`}</b></div> : null}
              {d.variables.map((v) => (
                <div key={v.key} style={css("display: flex; align-items: baseline; gap: 10px; padding: 6px 0; border-bottom: 1px solid var(--line-soft); font-size: 12.5px")}>
                  <span className="muted">{v.label}</span><span style={css("flex: 1")}></span>
                  <b className="mono">{`${fmt(next.params[v.key], v.decimals)}${v.unit ? " " + v.unit : ""}`}</b>
                </div>
              ))}
              {awaiting.length ? <div style={css("font-size: 12px; color: #BA7517; margin-top: 6px")}>{tt(`第 ${awaiting.map((t) => t.no).join("、")} 次还没填${d.objective.name}，填了以后这组建议会重新算`)}</div> : null}
              <div style={css("display: flex; gap: 10px; margin-top: 10px")}>
                <button type="button" className="btn line" disabled={busy || !!whyOp} title={whyOp ? tt(whyOp) : tt("照这组改几个数，自己加一组")} onClick={() => setDlg("add")}>{tt("改一下")}</button>
                <button type="button" className="btn line" disabled={busy || !!whyOp} title={whyOp ? tt(whyOp) : undefined} onClick={() => void act(() => api.doeSkip(id))}>{tt("跳过这组")}</button>
              </div>
            </>
          ) : <div className="muted" style={css("font-size: 12.5px; padding: 8px 0")}>{tt(d.status === "Draft" ? "还没开始" : open && full ? `次数做满了（${d.maxTrials} 次），不再建议` : open ? "现在没有建议" : "DOE 停了，不再建议")}</div>}
          <EngineLine style="margin-top: 6px" />

          <div style={css("display: flex; align-items: baseline; gap: 8px; margin-top: 18px")}>
            <h3 style={css("margin: 0")}>{tt(`${d.objective.name} · 每一次`)}</h3>
            <span className="muted" style={css("font-size: 12px")}>{tt("黑线是到这一次为止最好的")}</span>
          </div>
          <div style={css("margin-top: 6px")}><ResultChart d={d} /></div>

          {pairs.length ? (
            <>
              <div style={css("display: flex; align-items: baseline; gap: 8px; margin-top: 18px")}>
                <h3 style={css("margin: 0")}>{tt("模型觉得哪里好")}</h3>
                <span className="muted" style={css("font-size: 12px")}>{tt(d.objective.direction === "min" ? "越深越好（越小）" : "越深越好")}</span>
                <span className="muted" style={css("font-size: 11px")} title={tt("这张图是 Runtime 自己的高斯过程画的，和 Ax 挑下一组用的模型不是同一个，大致一样")}>{tt("· Runtime 画的")}</span>
              </div>
              <div className="seg" style={css("font-size: 11.5px; margin: 8px 0; flex-wrap: wrap")}>
                {pairs.slice(0, 6).map(([a, b], i) => (
                  <button key={a.key + b.key} type="button" className={pair === i ? "on" : ""} style={css(pair === i ? "background: var(--text); color: #fff; box-shadow: none" : "")} onClick={() => setPair(i)}>{`${a.label}×${b.label}`}</button>
                ))}
              </div>
              {surface && pairs[pair] ? (
                <>
                  <SurfaceMap s={surface} d={d} xv={pairs[pair][0]} yv={pairs[pair][1]} next={open ? next?.params : null} />
                  <div className="muted" style={css("font-size: 11px; margin-top: 4px")}>
                    {tt(`${Object.entries(surface.fixed).map(([k, v]) => { const vv = d.variables.find((x) => x.key === k); return vv ? `${vv.label}固定 ${fmt(v, vv.decimals)}${vv.unit ? " " + vv.unit : ""}` : ""; }).filter(Boolean).join("、")}${Object.keys(surface.fixed).length ? " 时 · " : ""}空心是铺开的点，实心是模型建议的点，大圈是最好的，虚线圈是下一组`)}
                  </div>
                </>
              ) : <div className="muted" style={css("font-size: 12.5px; padding: 8px 0")}>{tt(`至少 2 次有${d.objective.name}以后才画得出来`)}</div>}
            </>
          ) : null}

          {d.changes.length ? (
            <>
              <h3 style={css("margin: 18px 0 4px")}>{tt("改过什么")}</h3>
              {d.changes.slice().reverse().map((c, i) => (
                <div key={i} style={css("padding: 6px 0; border-bottom: 1px solid var(--line-soft); font-size: 12px")}>
                  <div><b>{c.what}</b></div>
                  <div className="muted">{tt(`${c.by} · ${whenAt(c.at)} · 从第 ${c.fromTrial} 次起 · ${c.why}`)}</div>
                </div>
              ))}
            </>
          ) : null}
        </section>
      </div>
      )}
      {dlg === "narrow" && summary ? <NarrowDialog d={d} s={summary} onClose={() => setDlg(null)} onDone={(round, start) => {
        setDlg(null);
        if (start) api.doeStart(round.id).then(() => goDoe(round.id), (e: Error) => { setActErr("新一轮建好了，但没开始：" + e.message); goDoe(round.id); });
        else goDoe(round.id);
      }} /> : null}
      {dlg === "writeback" && summary ? <WriteBackDialog d={d} s={summary} onClose={() => setDlg(null)} onDone={(text) => { setDlg(null); setNotice(text); load(); }} /> : null}
      {dlg === "edit" ? <EditDialog d={d} onClose={() => setDlg(null)} onDone={(x) => { setDlg(null); if (x.id !== d.id) goDoe(x.id); else { setD(x); load(); } }} /> : null}
      {dlg === "stop" ? <StopDialog d={d} onClose={() => setDlg(null)} onDone={(x) => { setDlg(null); setD(x); }} /> : null}
      {dlg === "fillMany" ? <FillManyDialog d={d} onClose={() => setDlg(null)} onDone={(x) => { setDlg(null); setD(x); load(); }} /> : null}
      {dlg === "add" ? <AddTrialDialog d={d} start={next?.params ?? null} onClose={() => setDlg(null)} onDone={(x) => { setDlg(null); setD(x); load(); }} /> : null}
      {printing ? <PrintPortal onDone={() => { setNotice(tt(`报告已经交给打印 · 校验码 ${printing.fingerprint}`)); setPrinting(null); }}><DoePrintReport r={printing} /></PrintPortal> : null}
      {dlg && typeof dlg === "object" ? (
        <FillDialog d={d} t={d.trials.find((t) => t.no === dlg.fill)!} best={best} onClose={() => setDlg(null)} onDone={(x) => { setDlg(null); setD(x); load(); }}
          onCurve={(runId) => goData({ run: runId })} />
      ) : null}
    </main>
  );
}
