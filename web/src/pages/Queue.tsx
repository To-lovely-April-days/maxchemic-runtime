import { useCallback, useEffect, useState } from "react";
import { api } from "../api/rest";
import { useLive } from "../api/live";
import type { DoeSummaryDto, InteractionRequestDto, MaterialDto, MaterialNeedsDto, ProjectSummaryDto, QueueItemDto, RunQueueDto, ScheduleDto } from "../api/types";
import { clock, duration, num } from "../app/format";
import { Body, ErrLine, Foot, Head, Label, Modal, Note, Seg, TextBox } from "../app/dialog";
import { useControl, useNow } from "../app/control";
import { go, goDoe, goFlow } from "../app/router";
import { SignDialog } from "../app/sign";
import { css } from "../design/css";
import { t as tt } from "../i18n";
import { FlowTabs } from "./queue/FlowTabs";

/**
 * 排队（#/queue，画板 Helm-Queue）：一个做完 Runtime 自动部署、开始下一个。
 * 左边是队列（拖 ⋮⋮ 换顺序），右边是出问题时怎么办、原料、通知。
 * 时间按这个项目以前做完的几次平均算；没跑完过的不估。换下一个之前可以先跑一个冲洗流程（队列自己加一行「冲洗管路」）。
 * 原料够不够、DOE 自动填参数、通知都还没做，照实写。
 */

const OPEN = ["Waiting", "Starting", "Running"];

export function Queue() {
  const control = useControl();
  const live = useLive((s) => s.run);
  const activeRuns = useLive((s) => s.active);
  // 队列里在跑的那个的进度（几个实验同时跑时，看的不一定是它）
  const progressOf = (runId: string | null | undefined) => {
    const r = activeRuns.find((a) => a.runId === runId) ?? (live && live.runId === runId ? live : null);
    return r && r.totalNodes > 0 ? r.completedNodes / r.totalNodes : null;
  };
  const now = useNow(1000);
  const [q, setQ] = useState<RunQueueDto | null>(null);
  const [err, setErr] = useState<string | null>(null);
  const [mats, setMats] = useState<MaterialDto[]>([]);
  const [needs, setNeeds] = useState<MaterialNeedsDto | null>(null);
  const [asks, setAsks] = useState<InteractionRequestDto[]>([]);
  const [busy, setBusy] = useState(false);
  const [dlg, setDlg] = useState<null | "add" | "doe" | "stop">(null);
  const [drag, setDrag] = useState<string | null>(null);
  const [projects, setProjects] = useState<ProjectSummaryDto[]>([]);
  // 排程（OR-Tools 算的）：有了就按它显示每一个几点开始、几点做完（几个一起跑时，自己往后接着算是错的）
  const [sched, setSched] = useState<ScheduleDto | null>(null);
  useEffect(() => {
    let off = false;
    const load = () => api.schedule().then((x) => { if (!off) setSched(x); }, () => {});
    void load();
    const t = setInterval(load, 10000);
    return () => { off = true; clearInterval(t); };
  }, [q?.items.length, q?.on]);
  useEffect(() => { api.projects().then(setProjects, () => setProjects([])); }, []);

  const load = useCallback(() => {
    api.queue().then((x) => { setQ(x); setErr(null); }, (e: Error) => setErr(e.message));
    api.materials().then((x) => setMats(x.items), () => setMats([]));
    api.materialNeeds().then(setNeeds, () => setNeeds(null));
    api.pendingInteractions().then(setAsks, () => setAsks([]));
  }, []);
  useEffect(() => {
    load();
    const t = setInterval(load, 2000);
    return () => clearInterval(t);
  }, [load]);

  const why = control.why();
  const whyStop = control.why("Stop");
  const act = async (f: () => Promise<RunQueueDto>) => {
    setBusy(true);
    try {
      setQ(await f());
      setErr(null);
    } catch (e) {
      setErr((e as Error).message);
    } finally {
      setBusy(false);
    }
  };

  const items = q?.items ?? [];
  const open = items.filter((i) => OPEN.includes(i.status));
  const openRuns = open.filter((i) => i.kind !== "rinse");
  const running = items.find((i) => i.status === "Running" || i.status === "Starting") ?? null;
  const runningIdx = running ? (running.kind === "rinse" ? 0 : openRuns.indexOf(running) + 1) : 0;
  // 这一个前面会不会先冲洗（和 Runtime 一样算）：等着的第一个——队列里跑过流程还没冲洗、或者现在有一个流程在跑；后面等着的——前面那个会跑，都要冲洗
  const firstWaiting = items.findIndex((x) => x.status === "Waiting");
  const rinseBefore = (k: number) => {
    const i = items[k];
    if (!q?.rinseProjectId || i.status !== "Waiting" || i.afterPrevious === false) return false;
    return k !== firstWaiting || !!q.needsRinse || (running != null && running.kind !== "rinse");
  };

  // 估时间：在跑的按开始时间 + 平均时长，后面的接着往后排；有一个没估的，后面的都不估
  // 哪种原料排到哪一个会不够：那一行底下写一句，右边原料那块底下也写一句（画板 Helm-Queue）
  const shortAt = new Map<string, string>();
  const shortNotes: string[] = [];
  for (const o of needs?.materials ?? []) {
    if (o.enough || !o.shortAtItemId) continue;
    const name = mats.find((m) => m.id === o.materialId)?.name ?? o.materialId;
    let sum = 0;
    for (const it of needs!.items) {
      sum += it.needs.find((x) => x.materialId === o.materialId)?.amount ?? 0;
      if (it.itemId === o.shortAtItemId) break;
    }
    const line = `${name}不够：排到这里一共${o.rough ? "约" : ""}要 ${num(sum, 0)} ${o.unit}，现在只有 ${num(o.have, 0)} ${o.unit}，跑到一半会没料`;
    shortAt.set(o.shortAtItemId, shortAt.has(o.shortAtItemId) ? shortAt.get(o.shortAtItemId) + "；" + line : line);
    shortNotes.push(`${name}不够，队列里第 ${o.shortAtIndex} 个（${o.shortAtName ?? ""}）会跑到一半没料。补料，或者把它挪到后面。`);
  }
  const plan = new Map<string, { from: number; to: number } | null>();
  let cursor: number | null = now;
  for (const i of open) {
    // 前面先冲洗：冲洗的时间也算进去（冲洗没跑完过就估不了）
    if (i.status === "Waiting" && cursor != null && rinseBefore(items.indexOf(i)))
      cursor = q?.rinseEstimateSeconds != null ? cursor + q.rinseEstimateSeconds * 1000 : null;
    if (i.status === "Running" || i.status === "Starting") {
      const start = i.startedAt ? Date.parse(i.startedAt) : now;
      cursor = i.estimateSeconds != null ? Math.max(now, start + i.estimateSeconds * 1000) : null;
      plan.set(i.id, i.estimateSeconds != null ? { from: start, to: start + i.estimateSeconds * 1000 } : null);
    } else if (cursor != null && i.estimateSeconds != null) {
      plan.set(i.id, { from: cursor, to: cursor + i.estimateSeconds * 1000 });
      cursor += i.estimateSeconds * 1000;
    } else {
      plan.set(i.id, null);
      cursor = null;
    }
  }
  for (const i of open) {
    const j = sched?.jobs.find((x) => x.queueItemId === i.id || (i.runId != null && x.runId === i.runId));
    if (j) plan.set(i.id, { from: Date.parse(j.start), to: Date.parse(j.end) });
  }
  // 队列全部做完：只看队列里的（手动开的别的实验不算）
  const mineJobs = sched?.jobs.filter((j) => j.queueItemId != null || j.kind === "rinse" || (j.runId != null && open.some((i) => i.runId === j.runId))) ?? [];
  const schedEnd = mineJobs.length ? Math.max(...mineJobs.map((j) => Date.parse(j.end))) : null;
  const allDone = open.length && schedEnd != null ? schedEnd : open.length && cursor != null ? cursor : null;
  const lowMats = mats.filter((m) => m.lowAt != null && m.amount < m.lowAt);
  const ask = running?.runId ? asks.find((a) => a.runId === running.runId) : undefined;
  const needPerson = q?.held ?? (ask ? `流程在等人：${ask.title}` : null) ?? q?.waiting ?? (lowMats.length ? `补${lowMats.map((m) => m.name).join("、")}` : null);

  const dropOn = (target: string) => {
    if (!drag || drag === target) return;
    const waiting = items.filter((i) => i.status === "Waiting").map((i) => i.id);
    const from = waiting.indexOf(drag);
    const to = waiting.indexOf(target);
    if (from < 0 || to < 0) return;
    waiting.splice(to, 0, waiting.splice(from, 1)[0]);
    setDrag(null);
    void act(() => api.queueOrder(waiting));
  };

  return (
    <main className="page" style={css("flex: 1 1 auto; min-height: 0; position: relative")}>
      <section className="card" style={css("display: flex; align-items: center; gap: 16px; flex: none")}>
        <FlowTabs on="queue" />
        <span style={css("width: 1px; height: 28px; background: var(--line)")}></span>
        <div style={css("min-width: 0")}>
          <div className="muted" style={css("font-size: 11px")}>{tt("流程设计 / 排队")}</div>
          <div style={css("display: flex; align-items: baseline; gap: 10px")}>
            <span style={css("font-size: 20px; font-weight: 700")}>{tt("队列")}</span>
            {running ? <span style={css("font-size: 13px; color: #1D9E75; font-weight: 600")}>{tt(running.kind === "rinse" ? "在冲洗管路" : `在跑第 ${runningIdx} / ${openRuns.length} 个`)}</span> : null}
            <span className="muted" style={css("font-size: 12px")}>{tt(q ? (q.on ? "· 队列开着，一个做完接下一个" : open.length ? "· 队列停着" : "· 队列是空的") : "")}</span>
          </div>
        </div>
        <span style={css("flex: 1")}></span>
        <div style={css("font-size: 12px; line-height: 1.75; margin-right: 8px; max-width: 360px")}>
          <div style={css("display: flex; align-items: center; gap: 6px")}>
            <span className="ms line" aria-hidden="true" style={css("font-size: 16px; color: var(--muted);")}>{"flag"}</span>
            <span className="muted">{tt("全部做完约")}</span>
            <b className="mono">{allDone != null ? clock(new Date(allDone).toISOString()) : "—"}</b>
          </div>
          <div style={css("display: flex; align-items: center; gap: 6px; min-width: 0")}>
            <span className="ms line" aria-hidden="true" style={css("font-size: 16px; color: var(--muted);")}>{"person"}</span>
            <span className="muted" style={css("flex: none")}>{tt("要人的地方")}</span>
            {ask ? (
              <button type="button" className="link" style={css("font-weight: 600; color: #BA7517; white-space: nowrap; overflow: hidden; text-overflow: ellipsis")} title={tt("去运行页回复")} onClick={() => go("run")}>{tt(needPerson!)}</button>
            ) : (
              <b style={css("white-space: nowrap; overflow: hidden; text-overflow: ellipsis")} title={needPerson ?? undefined}>{needPerson ? tt(needPerson) : tt("没有")}</b>
            )}
          </div>
        </div>
        <span style={css("width: 1px; height: 28px; background: var(--line); margin: 0 2px")}></span>
        {q?.on ? (
          <>
            <button type="button" className="orig" disabled={busy || !!why} title={why ? tt(why) : undefined}
              onClick={() => void act(() => api.queueSettings({ pauseAfterCurrent: !q.pauseAfterCurrent }))}>
              <span className="od" style={css(q.pauseAfterCurrent ? "background: var(--text)" : "background: var(--amber)")}>
                <span className="ms" aria-hidden="true" style={css("font-size: 15px; color: #fff;")}>{q.pauseAfterCurrent ? "undo" : "pause"}</span>
              </span>
              {tt(q.pauseAfterCurrent ? "做完接着下一个" : "这个做完就暂停队列")}
            </button>
            <button type="button" className="orig" disabled={busy || !!why} title={why ? tt(why) : tt("不接下一个；正在跑的照跑")} onClick={() => void act(() => api.queueHold())}>
              <span className="od" style={css("background: var(--slate)")}>
                <span className="ms" aria-hidden="true" style={css("font-size: 15px; color: #fff;")}>{"pause_circle"}</span>
              </span>
              {tt("停下队列")}
            </button>
          </>
        ) : (
          <button type="button" className="orig" disabled={busy || !!why || !items.some((i) => i.status === "Waiting")}
            title={why ? tt(why) : !items.some((i) => i.status === "Waiting") ? tt("队列里没有等着的") : undefined} onClick={() => void act(() => api.queueStart())}>
            <span className="od" style={css("background: var(--green)")}>
              <span className="ms" aria-hidden="true" style={css("font-size: 15px; color: #fff;")}>{"play_arrow"}</span>
            </span>
            {tt("开始队列")}
          </button>
        )}
        <button type="button" className="orig" disabled={busy || !!whyStop || (!q?.on && !running)} title={whyStop ? tt(whyStop) : tt("停下队列，正在跑的流程也停止（要签名）")} onClick={() => setDlg("stop")}>
          <span className="od" style={css("background: var(--red)")}>
            <span className="ms" aria-hidden="true" style={css("font-size: 15px; color: #fff;")}>{"stop"}</span>
          </span>
          {tt("停止")}
        </button>
      </section>
      <div className="row" style={css("flex: 1 1 auto; min-height: 0; align-items: stretch")}>
        <section className="card" style={css("flex: 1; min-width: 0; display: flex; flex-direction: column; min-height: 0")}>
          <div style={css("display: flex; align-items: center; gap: 12px; margin-bottom: 8px")}>
            <h3 style={css("margin: 0")}>{tt("队列")}</h3>
            <span className="muted" style={css("font-size: 12px")}>{tt(`${openRuns.length} 个 · 一个做完自动接下一个 · 拖 ⋮⋮ 换顺序`)}</span>
            <span style={css("flex: 1")}></span>
            <button type="button" className="link" style={css("color: var(--text); font-size: 12.5px")} disabled={!!why} title={why ? tt(why) : undefined} onClick={() => setDlg("add")}>
              <span className="ms" aria-hidden="true" style={css("font-size: 15px;")}>{why ? "lock" : "add"}</span>{tt("加流程")}
            </button>
            <button type="button" className="link" style={css("color: var(--text); font-size: 12.5px; margin-left: 12px")} disabled={!!why} title={why ? tt(why) : tt("轮到时跑这个 DOE 的下一次，参数轮到时按已有的结果定")} onClick={() => setDlg("doe")}>
              <span className="ms" aria-hidden="true" style={css("font-size: 15px;")}>{why ? "lock" : "experiment"}</span>{tt("从 DOE 加几次")}
            </button>
            {items.some((i) => !OPEN.includes(i.status)) ? (
              <button type="button" className="link" style={css("color: var(--text); font-size: 12.5px; margin-left: 12px")} disabled={busy || !!why} title={why ? tt(why) : undefined}
                onClick={() => void act(() => api.queueClear())}>
                <span className="ms" aria-hidden="true" style={css("font-size: 15px;")}>{"clear_all"}</span>{tt("清掉做完的")}
              </button>
            ) : null}
          </div>
          <div style={css("flex: 1; min-height: 0; overflow: auto")}>
            {!q ? <div className="muted" style={css("padding: 20px 0")}>{err ? tt("读不到队列：") + err : tt("在读…")}</div> : null}
            {q && !items.length ? (
              <div className="muted" style={css("padding: 24px 12px; font-size: 13px")}>{tt("队列是空的。点「加流程」把要跑的项目排进来，再点「开始队列」。")}</div>
            ) : null}
            {items.map((i, k) => (
              <div key={i.id}>
                {rinseBefore(k) ? (
                  <RinseLine text={`换下一个之前：冲洗管路「${q!.rinseProjectName ?? ""}」${q!.rinseEstimateSeconds != null ? ` · 约 ${duration(q!.rinseEstimateSeconds * 1000)}` : ""} · 自动`} />
                ) : null}
                {i.kind === "rinse" ? <RinseRow i={i} now={now} canEdit={!why && !busy} onRemove={() => void act(() => api.queueRemove(i.id))} />
                  : <Row i={i} n={items.slice(0, k + 1).filter((x) => x.kind !== "rinse").length} plan={plan.get(i.id) ?? null} now={now} short={shortAt.get(i.id) ?? null}
                    progress={progressOf(i.runId)}
                    canEdit={!why && !busy} dragging={drag === i.id}
                    onDragStart={() => setDrag(i.id)} onDrop={() => dropOn(i.id)} onDragEnd={() => setDrag(null)}
                    onRemove={() => void act(() => api.queueRemove(i.id))}
                    onAfter={i.status === "Waiting" && k > 0 && i.kind !== "doe" ? (on) => void act(() => api.queueAfterPrevious(i.id, on)) : undefined} />}
              </div>
            ))}
          </div>
          <ErrLine text={err && q ? err : null} />
          <div style={css("font-size: 11.5px; color: var(--faint); padding-top: 10px; border-top: 1px solid var(--line-soft)")}>
            {tt("轮到哪个就部署它最新发布的版本（没发布过的跑草稿），开始的人记成「队列」。时间按这个项目以前做完的几次平均算，没跑完过的估不了。加流程时会先查设备有没有被占着（只提醒）；原料够不够看右边「原料」那一栏。")}
          </div>
        </section>
        <section className="card" style={css("width: 400px; flex: none; display: flex; flex-direction: column; min-height: 0; overflow: auto")}>
          <div style={css("display: flex; align-items: center; gap: 10px")}>
            <h3 style={css("margin: 0")}>{tt("没人看着的时候")}</h3>
            <span style={css("flex: 1")}></span>
            <label className="mode" style={css("font-size: 12.5px; opacity: .45")} title={tt("还没做")}>
              <span className="msw" aria-hidden="true"><span></span></span>
              {tt("无人值守")}
            </label>
          </div>
          <div style={css("font-size: 12px; color: var(--text-2); margin: 10px 0 4px")}>{tt("出问题时")}</div>
          {([
            ["pause", "停下队列，等人来看", "出错的那个停在那里，报一条警告；部署不上、流程出错都算"],
            ["skip", "跳过这一个，接着下一个", "只适合互相不影响的流程；人点了停止的照样停下队列"],
          ] as const).map(([id, title, sub]) => {
            const on = q?.onError === id;
            return (
              <button key={id} type="button" disabled={!q || busy || !!why} title={why ? tt(why) : undefined}
                onClick={() => { if (!on) void act(() => api.queueSettings({ onError: id })); }}
                style={css(`display: flex; gap: 10px; padding: 8px 10px; border-radius: 10px; text-align: left; width: 100%; ${on ? "background: #F2F3F6;" : ""}`)}>
                <span style={css(`width: 18px; height: 18px; border-radius: 50%; flex: none; margin-top: 1px; box-shadow: ${on ? "inset 0 0 0 5.5px var(--text)" : "inset 0 0 0 1.5px #BFC4CC"}`)}></span>
                <span>
                  <span style={css(`display: block; font-size: 13px; font-weight: ${on ? 600 : 500}`)}>{tt(title)}</span>
                  <span style={css("display: block; font-size: 11.5px; color: var(--muted)")}>{tt(sub)}</span>
                </span>
              </button>
            );
          })}
          <div style={css("font-size: 12px; color: var(--text-2); margin: 12px 0 4px")}>{tt("换下一个之前")}</div>
          <select value={q?.rinseProjectId ?? ""} disabled={!q || busy || !!why} title={why ? tt(why) : undefined} aria-label={tt("换下一个之前先跑哪个冲洗流程")}
            onChange={(e) => void act(() => api.queueSettings({ rinseProjectId: e.target.value }))}
            style={css("height: 36px; border-radius: 10px; border: 1px solid var(--edge); background: #fff; padding: 0 8px; font-size: 13px; width: 100%")}>
            <option value="">{tt("不冲洗，直接接下一个")}</option>
            {projects.map((p) => <option key={p.id} value={p.id}>{tt(`先跑「${p.name}」冲洗管路`)}</option>)}
            {q?.rinseProjectId && !projects.some((p) => p.id === q.rinseProjectId) ? <option value={q.rinseProjectId}>{q.rinseProjectName ?? q.rinseProjectId}</option> : null}
          </select>
          <div className="muted" style={css("font-size: 11.5px; margin-top: 4px")}>
            {tt(q?.rinseProjectId
              ? `队列里跑过一个流程以后、下一个开始之前，队列自己加一行「冲洗管路」跑它${q.rinseEstimateSeconds != null ? `，约 ${duration(q.rinseEstimateSeconds * 1000)}` : "，没跑完过，估不了多久"}；冲洗没做完，不管上面怎么设都停下队列，再开始时先重新冲洗`
              : "冲洗流程是一个普通的项目（比如「冲洗管路 5 min」），先在流程设计里做好")}
          </div>
          <div style={css("font-size: 12px; color: var(--text-2); margin: 12px 0 2px")}>{tt("除了每个流程自己的，夜里再加")}</div>
          <div className="muted" style={css("font-size: 12px; padding: 7px 0; border-bottom: 1px solid var(--line-soft)")}>{tt("冷水机断了走关机流程、原料低于多少做完就停、报警没人确认再打电话：还没做")}</div>
          <div style={css("display: flex; align-items: baseline; gap: 8px; margin: 12px 0 2px")}>
            <span style={css("font-size: 12px; color: var(--text-2)")}>{tt("原料")}</span>
            <span style={css("flex: 1")}></span>
            <button type="button" className="link" style={css("font-size: 12px; color: var(--text)")} onClick={() => go("materials")}>{tt("去原料页")}</button>
          </div>
          {!mats.length ? <div className="muted" style={css("font-size: 12px; padding: 7px 0")}>{tt("还没登记原料")}</div> : null}
          {mats.map((m) => {
            const low = m.lowAt != null && m.amount < m.lowAt;
            const pct = m.capacity ? Math.max(0, Math.min(100, (m.amount / m.capacity) * 100)) : null;
            // 按泵流量扣的：队列一共要多少、够不够（按流程里设的流量 × 时间估）
            const o = needs?.materials.find((x) => x.materialId === m.id) ?? null;
            if (o && (o.need > 0 || o.why)) {
              const bar = o.need > 0 ? Math.max(0, Math.min(100, (o.have / o.need) * 100)) : 100;
              const word = !o.enough ? "不够" : o.why ? "算不全" : "够";
              return (
                <div key={m.id} style={css("padding: 7px 0; border-bottom: 1px solid var(--line-soft); font-size: 12.5px")} title={o.why ? tt(o.why) : undefined}>
                  <div style={css("display: flex; align-items: baseline; gap: 8px")}>
                    <span style={css("min-width: 0; overflow: hidden; text-overflow: ellipsis; white-space: nowrap")}>{m.name}</span>
                    <span style={css("flex: 1")}></span>
                    <span className="mono">{tt("剩")} <b>{num(o.have, o.have < 10 ? 2 : 0)}</b>{` / ${tt(o.rough ? "约要" : "要")} ${num(o.need, o.need < 10 ? 1 : 0)} ${o.unit}`}</span>
                    <span style={{ ...css("font-weight: 600; width: 44px; text-align: right"), color: !o.enough ? "#BA7517" : o.why ? "var(--muted)" : "#1D9E75" }}>{tt(word)}</span>
                  </div>
                  <div style={css("height: 4px; border-radius: 2px; background: #EEF0F3; margin-top: 5px; position: relative")}>
                    <span style={{ ...css("position: absolute; left: 0; top: 0; bottom: 0; border-radius: 2px"), width: `${bar}%`, background: !o.enough ? "#BA7517" : "#16181D" }}></span>
                  </div>
                </div>
              );
            }
            return (
              <div key={m.id} style={css("padding: 7px 0; border-bottom: 1px solid var(--line-soft); font-size: 12.5px")}>
                <div style={css("display: flex; align-items: baseline; gap: 8px")}>
                  <span style={css("min-width: 0; overflow: hidden; text-overflow: ellipsis; white-space: nowrap")}>{m.name}</span>
                  <span style={css("flex: 1")}></span>
                  <span className="mono">{tt("剩")} <b>{num(m.amount, m.amount < 10 ? 2 : 0)}</b>{m.capacity != null ? ` / ${num(m.capacity)}` : ""} {m.unit}</span>
                  <span style={{ ...css("font-weight: 600; width: 64px; text-align: right"), color: low ? "#BA7517" : "var(--muted)" }}>{tt(low ? "快没了" : m.lowAt != null ? "没到提醒线" : "—")}</span>
                </div>
                {pct != null ? (
                  <div style={css("height: 4px; border-radius: 2px; background: #EEF0F3; margin-top: 5px; position: relative")}>
                    <span style={{ ...css("position: absolute; left: 0; top: 0; bottom: 0; border-radius: 2px"), width: `${pct}%`, background: low ? "#BA7517" : "#16181D" }}></span>
                  </div>
                ) : null}
              </div>
            );
          })}
          <div className="muted" style={css("font-size: 11.5px; margin-top: 6px")}>
            {tt("「要」是按流程里给泵设的流量 × 这个流量维持多久估的（接在泵上的原料才算），不是量出来的；等条件的步骤按 5 min 估。别的原料只按提醒线看。")}
          </div>
          {shortNotes.map((t) => (
            <div key={t} style={css("display: flex; align-items: center; gap: 8px; margin-top: 8px; font-size: 12px; color: #BA7517")}>{tt(t)}</div>
          ))}
          <div style={css("font-size: 12px; color: var(--text-2); margin: 12px 0 2px")}>{tt("通知谁")}</div>
          <div className="muted" style={css("font-size: 12px; padding: 7px 0; border-bottom: 1px solid var(--line-soft)")}>{tt("还没做：出问题时只在报警中心报一条，不会打电话、发消息")}</div>
          <span style={css("flex: 1")}></span>
          {q?.held || q?.waiting ? (
            <div style={css("display: flex; align-items: center; gap: 8px; padding-top: 10px; margin-top: 10px; border-top: 1px solid var(--line-soft); font-size: 12px; color: #BA7517")}>
              {tt(q.held ? `队列停着：${q.held}` : q.waiting!)}
            </div>
          ) : null}
        </section>
      </div>
      {dlg === "add" ? <AddDialog onClose={() => setDlg(null)} onDone={(x) => { setQ(x); setDlg(null); }} /> : null}
      {dlg === "doe" ? <AddDoeDialog onClose={() => setDlg(null)} onDone={(x) => { setQ(x); setDlg(null); }} /> : null}
      {dlg === "stop" ? (
        <SignDialog icon="stop_circle" title="停止队列" danger action="停止队列和正在跑的流程"
          sub={running ? tt(`正在跑：${running.projectName}`) : tt("队列停下，不接下一个")}
          warn={running ? tt("正在跑的流程会马上停止，设备进入停止时的状态；后面的不会再开始。") : undefined}
          reasonLabel="为什么停" reasonRequired reasonPlaceholder="比如：B 液不够了，今天先不跑了" confirm="签名并停止" cancel="不停"
          onSign={(sig, reason) => api.queueStop(reason, sig).then(setQ)} onClose={() => setDlg(null)} />
      ) : null}
    </main>
  );
}

/** 还没跑的冲洗：两个流程之间一条细线（画板 Helm-Queue） */
function RinseLine({ text }: { text: string }) {
  return (
    <div style={css("display: flex; align-items: center; gap: 10px; padding: 0 12px 0 66px; height: 26px; font-size: 11.5px; color: var(--faint)")}>
      <span style={css("width: 1px; height: 100%; background: #E2E4E9")}></span>
      {tt(text)}
    </div>
  );
}

/** 队列自己加的冲洗管路（在跑的、跑过的） */
function RinseRow({ i, now, canEdit, onRemove }: { i: QueueItemDto; now: number; canEdit: boolean; onRemove: () => void }) {
  const active = i.status === "Running" || i.status === "Starting";
  const bad = i.status === "Failed" || i.status === "Stopped";
  const time = i.startedAt ? (i.endedAt ? `${clock(i.startedAt)} – ${clock(i.endedAt)}` : `${clock(i.startedAt)} 开始 · 已经 ${duration(now - Date.parse(i.startedAt))}`) : "";
  return (
    <div style={{ ...css("display: flex; align-items: center; gap: 10px; padding: 6px 12px 6px 66px; font-size: 12px; border-radius: 10px"), background: active ? "#F2F3F6" : undefined }}>
      <span className="ms" aria-hidden="true" style={{ ...css("font-size: 16px"), color: active ? "#1D9E75" : bad ? "#C42626" : i.status === "Done" ? "#087A45" : "var(--muted)" }}>{active ? "water_drop" : bad ? "error" : "check"}</span>
      <span style={css("min-width: 0; flex: 1")}>
        <b>{tt("冲洗管路")}</b>{" "}<span className="muted">{tt(`· ${i.projectName}${active ? (i.status === "Starting" ? " · 在部署…" : " · 在冲洗") : bad ? "" : " · 冲洗完了"}`)}</span>
        {bad && i.result ? <span style={css("color: #C42626")}>{tt(` · ${i.result}`)}</span> : null}
      </span>
      <span className="mono muted">{time}</span>
      {!active ? (
        <button type="button" className="link" disabled={!canEdit} aria-label={tt("从列表里拿掉这一行")} style={css("color: var(--muted)")} onClick={onRemove}>
          <span className="ms" aria-hidden="true" style={css("font-size: 15px")}>{"close"}</span>
        </button>
      ) : null}
    </div>
  );
}

function Row({ i, n, plan, now, short, progress, canEdit, dragging, onDragStart, onDrop, onDragEnd, onRemove, onAfter }: {
  i: QueueItemDto; n: number; plan: { from: number; to: number } | null; now: number; progress: number | null;
  /** 排到这一个时哪种原料不够了（一句话）；够的是 null */
  short: string | null;
  canEdit: boolean; dragging: boolean; onDragStart: () => void; onDrop: () => void; onDragEnd: () => void; onRemove: () => void;
  /** 改「等前一个做完」（还没开始的、不是第一个） */
  onAfter?: (on: boolean) => void;
}) {
  const active = i.status === "Running" || i.status === "Starting";
  const waiting = i.status === "Waiting";
  const ended = !OPEN.includes(i.status);
  const bad = i.status === "Failed" || i.status === "Stopped";
  const at = (ms: number) => clock(new Date(ms).toISOString());
  const doe = i.kind === "doe";
  const icon = active ? "play_arrow" : i.status === "Done" ? "check" : bad ? (i.status === "Stopped" ? "stop" : "error") : doe ? "experiment" : "schema";
  const sub = doe
    ? ["DOE", waiting ? "参数轮到时按已有的结果定" : null, `${i.addedBy} 排的`, i.note].filter(Boolean).join(" · ")
    : [i.version ?? (waiting ? "轮到时部署最新发布的版本" : null), `${i.addedBy} 排的`, i.note].filter(Boolean).join(" · ");
  return (
    <div draggable={waiting && canEdit} onDragStart={onDragStart} onDragEnd={onDragEnd}
      onDragOver={(e) => { if (waiting) e.preventDefault(); }} onDrop={(e) => { e.preventDefault(); onDrop(); }}
      style={{
        ...css("display: grid; grid-template-columns: 24px 20px 36px minmax(0, 1fr) 170px 28px; gap: 12px; align-items: center; padding: 12px 12px; border-radius: 12px;"),
        background: active ? "#F2F3F6" : undefined, opacity: dragging ? 0.5 : ended ? 0.75 : 1,
      }}>
      <span className="mono" style={css("font-size: 12px; color: var(--muted)")}>{n}</span>
      <span style={{ ...css("display: inline-flex; color: #C9CDD3"), cursor: waiting && canEdit ? "grab" : undefined }}>
        {waiting ? <span className="ms" aria-hidden="true" style={css("font-size: 16px;")}>{"drag_indicator"}</span> : null}
      </span>
      <span style={css(active
        ? "width: 36px; height: 36px; border-radius: 50%; background: var(--text); box-shadow: 0 0 0 5px rgba(29,158,117,.18); display: inline-flex; align-items: center; justify-content: center; flex: none"
        : "width: 36px; height: 36px; border-radius: 50%; background: #fff; box-shadow: inset 0 0 0 1.5px #DADDE3; display: inline-flex; align-items: center; justify-content: center; flex: none")}>
        <span className="ms" aria-hidden="true" style={{ ...css("font-size: 18px;"), color: active ? "#fff" : i.status === "Done" ? "#087A45" : bad ? "#C42626" : "#16181D" }}>{icon}</span>
      </span>
      <div style={css("min-width: 0")}>
        <div style={css("font-size: 14px; font-weight: 600")}>
          <button type="button" className="link" style={css("color: var(--text); font-weight: 600")} onClick={() => (doe && i.doeId ? goDoe(i.doeId) : goFlow(i.projectId))}>{i.projectName}</button>
        </div>
        <div style={css("font-size: 12px; color: var(--muted)")}>{tt(sub)}</div>
        {onAfter ? (
          <button type="button" className="link" disabled={!canEdit} onClick={() => onAfter(i.afterPrevious === false)}
            title={tt(i.afterPrevious === false ? "前一个开始了、设备不冲突就一起跑；冲突了等着" : "等前面的都做完再开始（换下一个之前冲洗管路只在这种时候做）")}
            style={css("display: inline-flex; align-items: center; gap: 6px; margin-top: 4px; font-size: 12px; color: var(--text-2)")}>
            <span className={i.afterPrevious === false ? "chk" : "chk on"} aria-hidden="true">
              {i.afterPrevious === false ? null : <span className="ms">{"check"}</span>}
            </span>
            {tt(i.afterPrevious === false ? "不等前一个：设备不冲突就一起跑" : "等前一个做完")}
          </button>
        ) : null}
        {short && !ended ? <div style={css("font-size: 12px; color: #BA7517; margin-top: 3px")}>{tt(short)}</div> : null}
        {i.status === "Starting" ? <div style={css("font-size: 12px; color: var(--text-2); margin-top: 3px")}>{tt("在部署…")}</div> : null}
        {ended && i.result ? <div style={{ ...css("font-size: 12px; margin-top: 3px"), color: bad ? "#C42626" : "var(--text-2)" }}>{tt(i.result)}</div> : null}
        {i.status === "Running" && progress != null ? (
          <div style={css("display: flex; align-items: center; gap: 8px; margin-top: 6px")}>
            <span style={css("flex: 1; height: 4px; border-radius: 2px; background: #EEF0F3; position: relative")}>
              <span style={{ ...css("position: absolute; left: 0; top: 0; bottom: 0; background: #1D9E75; border-radius: 2px"), width: `${Math.round(progress * 100)}%` }}></span>
            </span>
            <span className="mono" style={css("font-size: 11.5px; color: #1D9E75")}>{`${Math.round(progress * 100)}%`}</span>
          </div>
        ) : null}
      </div>
      <div style={css("text-align: right; font-size: 12.5px")}>
        {ended ? (
          <>
            <b className="mono">{i.startedAt ? `${clock(i.startedAt)} – ${clock(i.endedAt)}` : clock(i.endedAt)}</b>
            {i.startedAt && i.endedAt ? <div style={css("font-size: 11px; color: var(--muted)")}>{tt(`用了 ${duration(Date.parse(i.endedAt) - Date.parse(i.startedAt))}`)}</div> : null}
          </>
        ) : active ? (
          <>
            <b className="mono">{i.startedAt ? (plan ? `${clock(i.startedAt)} – ${at(plan.to)}` : tt(`${clock(i.startedAt)} 开始`)) : "—"}</b>
            <div style={css("font-size: 11px; color: var(--muted)")}>
              {tt(plan ? (plan.to > now ? `还要约 ${duration(plan.to - now)}` : "比以前慢了") : "没跑完过，估不了")}
            </div>
          </>
        ) : plan ? (
          <>
            <b className="mono">{tt(`约 ${at(plan.from)} – ${at(plan.to)}`)}</b>
            <div style={css("font-size: 11px; color: var(--muted)")}>{tt(`按以前 ${i.estimateFrom} 次平均`)}</div>
          </>
        ) : (
          <span className="muted" style={css("font-size: 12px")}>{tt(i.estimateSeconds == null ? "没跑完过，估不了" : "前面的估不了")}</span>
        )}
      </div>
      <span>
        {!active ? (
          <button type="button" className="link" title={tt(canEdit ? "从队列里拿掉" : "现在不能改队列")} aria-label={tt("从队列里拿掉")} disabled={!canEdit} onClick={onRemove}
            style={css("color: var(--muted)")}>
            <span className="ms" aria-hidden="true" style={css("font-size: 18px;")}>{"close"}</span>
          </button>
        ) : null}
      </span>
    </div>
  );
}

function AddDialog({ onClose, onDone }: { onClose: () => void; onDone: (q: RunQueueDto) => void }) {
  const [projects, setProjects] = useState<ProjectSummaryDto[] | null>(null);
  const [pid, setPid] = useState("");
  const [count, setCount] = useState("1");
  const [note, setNote] = useState("");
  const [err, setErr] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  useEffect(() => {
    api.projects().then((p) => { setProjects(p); setPid((x) => x || p[0]?.id || ""); }, (e: Error) => setErr(e.message));
  }, []);
  // 选了哪个项目就先查一下设备冲突（只提醒，不拦）
  const [check, setCheck] = useState<{ pid: string; devices: string[]; warnings: string[] } | null>(null);
  useEffect(() => {
    if (!pid) return;
    let off = false;
    api.queueCheck(pid).then((c) => { if (!off) setCheck({ pid, ...c }); }, () => { if (!off) setCheck(null); });
    return () => { off = true; };
  }, [pid]);
  const checked = check && check.pid === pid ? check : null;
  const n = Number(count);
  const nBad = !(Number.isInteger(n) && n >= 1 && n <= 20);
  const submit = async () => {
    setBusy(true);
    setErr(null);
    try {
      onDone(await api.queueAdd(pid, note.trim() || null, n));
    } catch (e) {
      setErr((e as Error).message);
    } finally {
      setBusy(false);
    }
  };
  return (
    <Modal label="加流程" width={560} onClose={onClose}>
      <Head icon="playlist_add" title="往队列里加流程" sub={tt("排在最后；轮到时部署这个项目最新发布的版本")} onClose={onClose} />
      <Body>
        <Label text="哪个项目" first />
        <select value={pid} onChange={(e) => setPid(e.target.value)} aria-label={tt("哪个项目")}
          style={css("width: 100%; height: 38px; border-radius: 10px; border: 1px solid var(--edge); background: #fff; padding: 0 8px")}>
          {projects == null ? <option value="">{tt("在读…")}</option> : null}
          {projects?.length === 0 ? <option value="">{tt("还没有项目")}</option> : null}
          {projects?.map((p) => <option key={p.id} value={p.id}>{`${p.name}${p.flowName && p.flowName !== p.name ? ` · ${p.flowName}` : ""}`}</option>)}
        </select>
        {checked ? (
          <div style={css("margin-top: 8px; font-size: 12px; line-height: 1.6")}>
            {checked.warnings.map((w, i) => (
              <div key={i} style={css("display: flex; gap: 6px; color: var(--amber)")}>
                <span className="ms" aria-hidden="true" style={css("font-size: 15px; margin-top: 2px")}>{"info"}</span><span>{w}</span>
              </div>
            ))}
            {checked.warnings.length === 0 && checked.devices.length > 0 ? (
              <div style={css("color: var(--muted)")}>{`要用 ${checked.devices.length} 台设备（${checked.devices.slice(0, 4).join("、")}${checked.devices.length > 4 ? "…" : ""}），现在都没被别的实验占着。`}</div>
            ) : null}
          </div>
        ) : null}
        <Label text="跑几次" note="1–20，一次一个排进去" />
        <Seg value={["1", "2", "3", "5"].includes(count) ? count : ""} onPick={setCount} options={[{ id: "1", label: "1 次" }, { id: "2", label: "2 次" }, { id: "3", label: "3 次" }, { id: "5", label: "5 次" }]} />
        <div style={css("margin-top: 8px; width: 140px")}><TextBox value={count} onChange={setCount} label="跑几次" mono height={36} bad={nBad} /></div>
        <Label text="备注" note="选填，显示在队列里" />
        <TextBox value={note} onChange={setNote} label="备注" placeholder="比如：换了新的一批 B 液" />
        <ErrLine text={err} />
      </Body>
      <Note>{tt("排进来不会马上跑：队列开着、前面的都做完了才轮到它。")}</Note>
      <Foot>
        <button type="button" className="btn line" onClick={onClose}>{tt("不加了")}</button>
        <button type="button" className="btn primary" style={css("background: var(--text)")} disabled={busy || !pid || nBad} onClick={() => void submit()}>
          <span className="ms" aria-hidden="true" style={css("font-size: 18px;")}>{"add"}</span>{tt(nBad ? "加进队列" : `加 ${n} 个进队列`)}
        </button>
      </Foot>
    </Modal>
  );
}


/**
 * 从 DOE 加几次（画板 Helm-Queue「DOE 第二轮 第 5 次 · 参数等第 4 次结果出来再算」）：轮到时跑这个 DOE 的下一次——
 * 排着的那组，或者模型按那时候已有的结果给的下一组。DOE 自己要停着（草稿或暂停）；草稿的第一次轮到时先把铺点排好。
 */
function AddDoeDialog({ onClose, onDone }: { onClose: () => void; onDone: (q: RunQueueDto) => void }) {
  const [does, setDoes] = useState<DoeSummaryDto[] | null>(null);
  const [id, setId] = useState("");
  const [count, setCount] = useState("2");
  const [note, setNote] = useState("");
  const [err, setErr] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  useEffect(() => {
    api.doeList().then((l) => {
      const open = l.filter((d) => d.status === "Draft" || d.status === "Paused" || d.status === "Running");
      setDoes(open);
      setId((x) => x || open.find((d) => d.status !== "Running")?.id || "");
    }, (e: Error) => setErr(e.message));
  }, []);
  const n = Number(count);
  const nBad = !(Number.isInteger(n) && n >= 1 && n <= 20);
  const sel = does?.find((d) => d.id === id) ?? null;
  const left = sel ? Math.max(0, sel.maxTrials - sel.doneCount) : null;
  const submit = async () => {
    setBusy(true);
    setErr(null);
    try { onDone(await api.queueAddDoe(id, n, note.trim() || null)); }
    catch (e) { setErr((e as Error).message); }
    finally { setBusy(false); }
  };
  return (
    <Modal label="从 DOE 加几次" width={560} onClose={onClose}>
      <Head icon="experiment" title="从 DOE 往队列里加几次" sub={tt("排在最后；轮到时跑这个 DOE 的下一次，参数那时候按已有的结果定")} onClose={onClose} />
      <Body>
        <Label text="哪个 DOE" first note="在自己跑的要先在 DOE 页暂停" />
        <select value={id} onChange={(e) => setId(e.target.value)} aria-label={tt("哪个 DOE")}
          style={css("width: 100%; height: 38px; border-radius: 10px; border: 1px solid var(--edge); background: #fff; padding: 0 8px")}>
          {does == null ? <option value="">{tt("在读…")}</option> : null}
          {does?.length === 0 ? <option value="">{tt("没有还没结束的 DOE")}</option> : null}
          {does?.map((d) => (
            <option key={d.id} value={d.id} disabled={d.status === "Running"}>
              {tt(`${d.name} · ${d.status === "Draft" ? "草稿" : d.status === "Paused" ? "暂停着" : "在自己跑（先暂停）"} · 做了 ${d.doneCount} / ${d.maxTrials} 次`)}
            </option>
          ))}
        </select>
        {sel?.status === "Draft" ? <div className="muted" style={css("font-size: 11.5px; margin-top: 4px")}>{tt(`草稿：第一次轮到时先把铺点排好（${sel.projectName}）`)}</div> : null}
        <Label text="加几次" note="1–20，一次一个排进去" />
        <Seg value={["1", "2", "3", "5"].includes(count) ? count : ""} onPick={setCount} options={[{ id: "1", label: "1 次" }, { id: "2", label: "2 次" }, { id: "3", label: "3 次" }, { id: "5", label: "5 次" }]} />
        <div style={css("margin-top: 8px; width: 140px")}><TextBox value={count} onChange={setCount} label="加几次" mono height={36} bad={nBad} /></div>
        {left != null && !nBad && n > left ? <div style={css("font-size: 12px; color: #BA7517; margin-top: 4px")}>{tt(`这个 DOE 最多还能做 ${left} 次：做满了以后排着的就跑不了（按「出问题时」停下队列或跳过）`)}</div> : null}
        <Label text="备注" note="选填，显示在队列里" />
        <TextBox value={note} onChange={setNote} label="备注" placeholder="比如：夜里跑" />
        <ErrLine text={err} />
      </Body>
      <Note>{tt("排进来就当「接着做」：过了的停止时间清掉、「连着几次没变好」从现在重新数。DOE 自己的「该停了」（做满、到点、连着几次没变好、提高不到）照样算：到了就不跑，按「出问题时」停下队列或跳过，DOE 页写为什么。结果照样在 DOE 页填。")}</Note>
      <Foot>
        <button type="button" className="btn line" onClick={onClose}>{tt("不加了")}</button>
        <button type="button" className="btn primary" style={css("background: var(--text)")} disabled={busy || !id || nBad || sel?.status === "Running"} onClick={() => void submit()}>
          <span className="ms" aria-hidden="true" style={css("font-size: 18px;")}>{"add"}</span>{tt(nBad ? "加进队列" : `加 ${n} 次进队列`)}
        </button>
      </Foot>
    </Modal>
  );
}
