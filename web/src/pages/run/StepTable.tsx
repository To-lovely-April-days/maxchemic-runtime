import { Fragment, useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import type { FlowDefinition, FlowNode, NodeRecordDto } from "../../api/types";
import { TERMINAL } from "../../api/types";
import { api } from "../../api/rest";
import { clock, duration, NONE } from "../../app/format";
import { css } from "../../design/css";
import { t as tt } from "../../i18n";
import { C, currentIter, defSub, loopTotal, nodeIcon, stepLook, type Look, type Shape, type StepCtx } from "./model";

/**
 * 运行页左边的「步骤」表（画板 Helm-RunEng）：一步一行，# · 符号 · 步骤 · 设备 · 设定 · 用时 · 状态。
 * 循环、两路同时、如果里面的几步往里缩；循环上面一行写「第 2 / 3 遍」。
 * 下面「刚发生的」：这次运行最近几条步骤记录（开始 / 做完 / 没做成），带时间。
 * 用时和刚发生的都来自 Runtime 的运行记录（GET /runs/{id}/nodes），在跑的时候每 3 s 读一次。
 */

type Row = { node: FlowNode; depth: number; label?: string };

function rowsOf(nodes: FlowNode[], depth = 0, out: Row[] = []): Row[] {
  nodes.forEach((n) => {
    out.push({ node: n, depth });
    if (n.kind === "loop" || n.kind === "hold") rowsOf(n.body, depth + 1, out);
    else if (n.kind === "parallel") n.branches.forEach((b) => rowsOf(b, depth + 1, out));
    else if (n.kind === "if") {
      if (n.then.length) { out.push({ node: n, depth: depth + 1, label: "是" }); rowsOf(n.then, depth + 1, out); }
      if (n.else.length) { out.push({ node: n, depth: depth + 1, label: "否" }); rowsOf(n.else, depth + 1, out); }
    }
  });
  return out;
}

const LOOK_TEXT: Record<Look, [string, string]> = {
  pending: ["没到", C.faint], running: ["在做", C.green], paused: ["停着", C.amber], done: ["做完", C.green], failed: ["没做成", C.red],
  skipped: ["没走", C.faint], retrying: ["重试", C.amber], cancelled: ["停了", C.faint], earlier: ["上一遍", C.muted],
};

function Sym({ shape, icon, look }: { shape: Shape; icon: string; look: Look }) {
  const quiet = look === "pending" || look === "skipped" || look === "cancelled" || look === "earlier";
  const ring = look === "running" ? "box-shadow: inset 0 0 0 1.5px #1D9E75, 0 0 0 3px rgba(29,158,117,.16);"
    : look === "failed" ? "box-shadow: inset 0 0 0 1.5px #C42626;" : look === "paused" || look === "retrying" ? "box-shadow: inset 0 0 0 1.5px #BA7517;" : "";
  if (ring) {
    return (
      <span className={look === "running" ? "runhalo" : undefined} style={css(`width: 22px; height: 22px; border-radius: ${shape === "square" ? "6px" : "50%"}; background: #fff; ${ring} display: inline-flex; align-items: center; justify-content: center; flex: none`)}>
        <span className="ms" aria-hidden="true" style={css("font-size: 13px; color: #16181D")}>{icon}</span>
      </span>
    );
  }
  if (shape === "diamond") {
    return (
      <span style={css("width: 22px; height: 22px; display: inline-flex; align-items: center; justify-content: center; flex: none")}>
        <span style={css(`width: 16px; height: 16px; border-radius: 4px; background: ${quiet ? "#C9CDD3" : "#16181D"}; transform: rotate(45deg); display: inline-flex; align-items: center; justify-content: center`)}>
          <span className="ms" aria-hidden="true" style={css("font-size: 11px; color: #fff; transform: rotate(-45deg)")}>{icon}</span>
        </span>
      </span>
    );
  }
  if (shape === "line") {
    return (
      <span style={css(`width: 22px; height: 22px; border-radius: 50%; background: #fff; box-shadow: inset 0 0 0 1.5px ${quiet ? "#E2E4E9" : "#DADDE3"}; display: inline-flex; align-items: center; justify-content: center; flex: none`)}>
        <span className="ms" aria-hidden="true" style={css(`font-size: 13px; color: ${quiet ? "#C9CDD3" : "#16181D"}`)}>{icon}</span>
      </span>
    );
  }
  const bg = quiet ? "#C9CDD3" : shape === "square" ? "#4B5160" : "#16181D";
  return (
    <span style={css(`width: 22px; height: 22px; border-radius: ${shape === "square" ? "6px" : "50%"}; background: ${bg}; display: inline-flex; align-items: center; justify-content: center; flex: none`)}>
      <span className="ms" aria-hidden="true" style={css("font-size: 13px; color: #fff")}>{icon}</span>
    </span>
  );
}

const COLS = "grid-template-columns: 24px 24px minmax(0,1fr) minmax(0,92px) minmax(0,112px) 56px 54px";

/** 运行记录：每一步最新的一条 + 按时间倒着排的全部（刚发生的用） */
function useRecords(runId: string | null, live: boolean): { last: Map<string, NodeRecordDto>; recent: NodeRecordDto[]; err: string | null } {
  const [recs, setRecs] = useState<NodeRecordDto[]>([]);
  const [err, setErr] = useState<string | null>(null);
  // 换了一次运行才清空（运行结束 live 变了不清，免得「刚发生的」闪一下空）
  useEffect(() => { setRecs([]); setErr(null); }, [runId]);
  useEffect(() => {
    if (!runId) return;
    let off = false;
    let inFlight = false;
    const load = () => {
      if (inFlight) return;
      inFlight = true;
      api.runNodes(runId).then((r) => { if (!off) { setRecs(r); setErr(null); } }, (e: Error) => { if (!off) setErr(e.message); }).finally(() => { inFlight = false; });
    };
    void load();
    const h = live ? setInterval(load, 3000) : null;
    return () => { off = true; if (h) clearInterval(h); };
  }, [runId, live]);
  return useMemo(() => {
    const last = new Map<string, NodeRecordDto>();
    recs.forEach((r) => { const o = last.get(r.nodeId); if (!o || r.seq > o.seq) last.set(r.nodeId, r); });
    return { last, recent: [...recs].sort((a, b) => b.seq - a.seq), err };
  }, [recs, err]);
}

export function StepTable({ flow, ctx, now, stepNo, head }: { flow: FlowDefinition; ctx: StepCtx; now: number; stepNo: Record<string, number>; head: ReactNode }) {
  const run = ctx.run;
  const live = !!run && !TERMINAL.includes(run.state);
  const { last, recent, err } = useRecords(run?.runId ?? null, live);
  const rows = useMemo(() => rowsOf(flow.nodes), [flow]);
  // 在做的那一步换了：滚到看得见
  const list = useRef<HTMLDivElement>(null);
  const activeKey = ctx.actives.map((a) => a.nodeId).join(",");
  useEffect(() => {
    list.current?.querySelector('[data-run-on="1"]')?.scrollIntoView({ block: "nearest" });
  }, [activeKey]);
  const pad = (k: number | undefined) => (k == null ? "" : String(k).padStart(2, "0"));

  const devOf = (n: FlowNode) => (n.kind === "deviceCommand" ? flow.deviceDisplayNames[n.deviceId] ?? n.deviceName ?? n.deviceId : tt("电脑"));
  const tookOf = (n: FlowNode, look: Look): string => {
    const rec = last.get(n.nodeId);
    if (look === "running" || look === "paused" || look === "retrying") {
      const since = rec && !rec.endedAt ? rec.startedAt : ctx.nodes[n.nodeId]?.at ?? ctx.actives.find((a) => a.nodeId === n.nodeId)?.startedAt;
      return since ? duration(now - new Date(since).getTime()) : NONE;
    }
    if (rec?.durationMs != null) return duration(rec.durationMs);
    return NONE;
  };
  const setOf = (n: FlowNode, look: Look): string => {
    if (n.kind === "loop" && run) {
      const inf = ctx.info[n.nodeId];
      const it = inf ? currentIter(inf.path, run, ctx.nodes) : null;
      const total = loopTotal(n);
      if (it != null && look !== "pending") return total ? `第 ${it + 1} / ${total} 遍` : `第 ${it + 1} 遍`;
    }
    return defSub(n);
  };

  const startLook: Look = run ? "done" : "pending";
  const body: ReactNode[] = [
    <div key="start" style={css(`display: grid; ${COLS}; gap: 8px; align-items: center; padding: 6px 10px; border-bottom: 1px solid var(--line-soft); font-size: 12.5px`)}>
      <span className="mono" style={css("font-size: 11.5px; color: var(--muted)")}>01</span>
      <Sym shape="dark" icon="play_arrow" look={startLook} />
      <span style={css("font-weight: 500")}>{tt("开始")}</span>
      <span style={css("font-size: 12px; color: var(--text-2)")}>—</span>
      <span className="mono" style={css("font-size: 12px; white-space: nowrap; overflow: hidden; text-overflow: ellipsis")}>{run ? clock(run.startedAt, true) : NONE}</span>
      <span className="mono" style={css("font-size: 12px; color: var(--text-2)")}>—</span>
      <span style={css("display: flex; align-items: center; gap: 5px")}>
        <span className="dot" style={css(`width: 7px; height: 7px; background: ${LOOK_TEXT[startLook][1]}; flex: none`)}></span>{tt(LOOK_TEXT[startLook][0])}
      </span>
    </div>,
  ];
  rows.forEach((r, i) => {
    const n = r.node;
    if (r.label) {
      body.push(
        <div key={`l${i}`} style={css(`display: flex; align-items: center; gap: 8px; padding: 6px 10px 2px ${58 + (r.depth - 1) * 16}px; font-size: 11.5px; color: var(--text-2)`)}>
          <span className="ms" aria-hidden="true" style={css("font-size: 14px; color: var(--muted)")}>{"subdirectory_arrow_right"}</span>
          <b style={css("font-weight: 600")}>{tt(r.label)}</b>
          <span style={css("flex: 1; height: 1px; border-top: 1px dashed var(--edge)")}></span>
        </div>,
      );
      return;
    }
    const look = stepLook(n.nodeId, ctx);
    const { icon, shape } = nodeIcon(n);
    const busy = look === "running" || look === "paused" || look === "retrying";
    // 外面那层（循环、两路同时、如果、连着用）不框：框的是真正在做的那一步
    const on = busy && !(n.kind === "loop" || n.kind === "parallel" || n.kind === "if" || n.kind === "hold");
    const quiet = look === "pending" || look === "skipped" || look === "cancelled";
    const [stText, stColor] = LOOK_TEXT[look];
    const rec = last.get(n.nodeId);
    body.push(
      <div key={n.nodeId} title={rec?.error ?? undefined} data-run-on={on ? "1" : undefined}
        style={css(`display: grid; ${COLS}; gap: 8px; align-items: center; padding: 6px 10px; border-radius: ${on ? 8 : 0}px; font-size: 12.5px; ${on ? "background: var(--ind-wash); box-shadow: inset 0 0 0 1.5px var(--ind);" : "border-bottom: 1px solid var(--line-soft);"} ${quiet ? "color: var(--faint);" : ""}`)}>
        <span className="mono" style={css("font-size: 11.5px; color: var(--muted)")}>{pad(stepNo[n.nodeId])}</span>
        <Sym shape={shape} icon={icon} look={look} />
        <span style={css(`display: flex; align-items: center; min-width: 0; padding-left: ${r.depth * 16}px`)}>
          {r.depth ? <span style={css("width: 10px; height: 1px; background: var(--edge); margin-right: 6px; flex: none")}></span> : null}
          <span style={css(`white-space: nowrap; overflow: hidden; text-overflow: ellipsis; font-weight: ${on ? 600 : 500}`)}>{n.displayName}</span>
        </span>
        <span style={css("font-size: 12px; color: var(--text-2); white-space: nowrap; overflow: hidden; text-overflow: ellipsis")}>{devOf(n)}</span>
        <span className="mono" title={setOf(n, look)} style={css("font-size: 12px; white-space: nowrap; overflow: hidden; text-overflow: ellipsis")}>{setOf(n, look)}</span>
        <span className="mono" style={css("font-size: 12px; color: var(--text-2); white-space: nowrap")}>{tookOf(n, look)}</span>
        <span style={css(`display: flex; align-items: center; gap: 5px; white-space: nowrap; ${busy || look === "failed" ? `color: ${stColor}; font-weight: 600;` : ""}`)}>
          <span className="dot" style={css(`width: 7px; height: 7px; background: ${stColor}; flex: none`)}></span>{tt(stText)}
        </span>
      </div>,
    );
  });

  const evText = (r: NodeRecordDto): [string, string, string] => {
    const who = `第 ${stepNo[r.nodeId] ?? "?"} 步「${r.displayName}」`;
    switch (r.status) {
      case "Running": return ["play_circle", C.green, `${who}开始`];
      case "Succeeded": return ["check_circle", C.muted, `${who}做完${r.durationMs != null ? `（用了 ${duration(r.durationMs)}）` : ""}`];
      case "Failed": return ["error", C.red, `${who}没做成${r.error ? `：${r.error}` : ""}`];
      case "Retrying": return ["refresh", C.amber, `${who}重试第 ${r.attempt} 次`];
      case "Skipped": return ["redo", C.faint, `${who}没走`];
      default: return ["stop_circle", C.faint, `${who}停了`];
    }
  };

  return (
    <section className="card" style={css("width: 560px; flex: none; display: flex; flex-direction: column; min-height: 0")}>
      {head}
      <div style={css(`display: grid; ${COLS}; gap: 8px; padding: 0 10px 6px; font-size: 11.5px; color: var(--muted); border-bottom: 1px solid var(--line); white-space: nowrap`)}>
        <span>#</span><span></span><span>{tt("步骤")}</span><span>{tt("设备")}</span><span>{tt("设定")}</span><span>{tt("用时")}</span><span>{tt("状态")}</span>
      </div>
      <div ref={list} style={css("flex: 1 1 auto; min-height: 0; overflow: auto")}>{body}</div>
      <div style={css("flex: none; max-height: 34%; display: flex; flex-direction: column; min-height: 0")}>
        <div style={css("display: flex; justify-content: space-between; align-items: baseline; margin: 12px 0 4px")}>
          <span style={css("font-size: 12.5px; font-weight: 600")}>{tt("刚发生的")}</span>
          <span style={css("font-size: 11.5px; color: var(--faint)")}>{tt("最新的在上 · 全部在运行记录里")}</span>
        </div>
        <div style={css("overflow: auto; min-height: 0")}>
          {!run ? <div style={css("font-size: 12px; color: var(--muted); padding: 6px 10px")}>{tt("还没开始")}</div>
            : err ? <div style={css("font-size: 12px; color: var(--muted); padding: 6px 10px")}>{tt("运行记录读不到：") + err}</div>
              : recent.length === 0 ? <div style={css("font-size: 12px; color: var(--muted); padding: 6px 10px")}>{tt("还没有记录")}</div>
                : recent.slice(0, 12).map((r) => {
                  const [icon, color, text] = evText(r);
                  return (
                    <Fragment key={r.seq}>
                      <div style={css("display: grid; grid-template-columns: 64px 18px minmax(0,1fr); gap: 8px; align-items: center; padding: 5px 10px; border-bottom: 1px solid var(--line-soft); font-size: 12px")}>
                        <span className="mono" style={css("color: var(--text-2)")}>{clock(r.endedAt ?? r.startedAt, true)}</span>
                        <span className="ms" aria-hidden="true" style={css(`font-size: 14px; color: ${color}`)}>{icon}</span>
                        <span style={css("white-space: nowrap; overflow: hidden; text-overflow: ellipsis")} title={text}>{tt(text)}</span>
                      </div>
                    </Fragment>
                  );
                })}
        </div>
      </div>
    </section>
  );
}
