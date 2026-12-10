import type { ReactNode } from "react";
import type { FlowDefinition, FlowNode, IfNode } from "../../api/types";
import { css } from "../../design/css";
import { t as tt } from "../../i18n";
import { clock, duration } from "../../app/format";
import {
  C, condText, currentIter, defSub, iterIn, loopTotal, nodeIcon, stepLook, textWidth, type Look, type Shape, type StepCtx,
} from "./model";

/** 步骤条（画板 Helm-FlowRun 的「步骤」面板）：一行一步，并行分成上下两排，循环体外面一圈虚线框。 */

const P = 94; // 两步之间的距离（画板）
const FIRST = 47; // 第一步的圆心
const DONE_LINE = { stroke: "#16181D" };
const TODO_LINE = { stroke: "#D5D9DF", dash: "4 4" };

type Main = { kind: "main"; id: string; cx: number };
type Branch = { kind: "branch"; id: string; x: number; top: number };
type Seg = { d: string; reached: boolean };
type Box = { x: number; w: number; loopId: string; loopCx: number; retX: number };

type Layout = { items: (Main | Branch)[]; segs: Seg[]; boxes: Box[]; width: number };

const REACHED: Look[] = ["running", "paused", "done", "failed", "retrying", "cancelled"];

function layout(flow: FlowDefinition, reached: (id: string) => boolean): Layout {
  const items: (Main | Branch)[] = [];
  const segs: Seg[] = [];
  const boxes: Box[] = [];
  let cursor = FIRST;
  let prevRight = FIRST + 22;
  items.push({ kind: "main", id: "__start", cx: FIRST });
  cursor += P;

  const branchW = (n: FlowNode) => 36 + 8 + Math.max(textWidth(n.displayName, 12.5), textWidth(defSub(n), 11) * 0.95);

  /** 分叉：fork 节点画在主线上，几路叠起来往右排，最后汇到一条竖线上 */
  const fork = (forkId: string, rows: FlowNode[][]) => {
    const cx = cursor;
    main(forkId);
    const bx = cx + 63;
    const n = rows.length;
    const span = n <= 1 ? 0 : Math.max(84, (n - 1) * 46);
    const tops = rows.map((_, k) => (n <= 1 ? 24 : (k * span) / (n - 1)));
    let maxEnd = bx;
    const ends: number[] = [];
    rows.forEach((row, k) => {
      const y = tops[k] + 18;
      let x = bx;
      const first = row[0];
      segs.push({ d: `M${cx + 57} 42 L${cx + 57} ${y} L${bx - 2} ${y}`, reached: first ? reached(first.nodeId) : false });
      if (row.length === 0) segs.push({ d: `M${cx + 57} ${y} L${bx + 40} ${y}`, reached: reached(forkId) });
      row.forEach((node, j) => {
        if (j > 0) {
          segs.push({ d: `M${x - 14} ${y} L${x - 2} ${y}`, reached: reached(node.nodeId) });
        }
        items.push({ kind: "branch", id: node.nodeId, x, top: tops[k] });
        x += branchW(node) + 20;
      });
      const end = row.length ? x - 20 + 4 : bx + 40;
      ends.push(end);
      maxEnd = Math.max(maxEnd, end);
    });
    segs.push({ d: `M${cx + 22} 42 L${cx + 57} 42`, reached: reached(forkId) });
    const joinX = Math.max(cx + 234, maxEnd + 24);
    const lastTop = tops[tops.length - 1] + 18;
    const firstTop = tops[0] + 18;
    rows.forEach((row, k) => {
      const y = tops[k] + 18;
      const last = row[row.length - 1];
      segs.push({ d: `M${ends[k]} ${y} L${joinX} ${y}`, reached: last ? reached(last.nodeId) : reached(forkId) });
    });
    segs.push({ d: `M${joinX} ${Math.min(firstTop, 42)} L${joinX} ${Math.max(lastTop, 42)}`, reached: rows.every((r) => !r.length || reached(r[r.length - 1].nodeId)) });
    prevRight = joinX;
    cursor = joinX + 30;
  };

  const main = (id: string) => {
    const cx = cursor;
    segs.push({ d: `M${prevRight} 42 L${cx - 22} 42`, reached: reached(id) });
    items.push({ kind: "main", id, cx });
    prevRight = cx + 22;
    cursor += P;
  };

  const seq = (nodes: FlowNode[], boxed: boolean) => {
    for (const n of nodes) {
      if (n.kind === "parallel") fork(n.nodeId, n.branches);
      else if (n.kind === "hold") {
        // 连着用：它自己一个圈，后面接着里面的几步
        main(n.nodeId);
        seq(n.body, boxed);
      }
      else if (n.kind === "if") {
        if (n.then.length && n.else.length) fork(n.nodeId, [n.then, n.else]);
        else {
          main(n.nodeId);
          seq(n.then.length ? n.then : n.else, false);
        }
      } else if (n.kind === "loop") {
        const loopCx = cursor;
        main(n.nodeId);
        if (!boxed && n.body.length) {
          const x = cursor - 45;
          seq(n.body, true);
          const right = prevRight + 23;
          boxes.push({ x, w: right - x, loopId: n.nodeId, loopCx, retX: right - 14 });
        } else seq(n.body, boxed);
      } else main(n.nodeId);
    }
  };
  seq(flow.nodes, false);
  const width = Math.max(cursor - P + 60, ...items.map((i) => (i.kind === "branch" ? i.x + 160 : 0)));
  return { items, segs, boxes, width };
}

// ---- 一步的图标（画板原样的几种画法） ----

export function StepIcon({ shape, icon, look, size, container }: { shape: Shape; icon: string; look: Look; size: number; container: boolean }) {
  const quiet = look === "pending" || look === "earlier" || look === "skipped" || look === "cancelled";
  const f = size === 40 ? "20.0" : "18.0";
  const ring = !container && (look === "running" || look === "paused" || look === "failed" || look === "retrying");
  const radius = shape === "square" ? "10px" : "50%";
  let body: ReactNode;
  if (ring) {
    const sh = look === "running"
      ? "inset 0 0 0 2px #1D9E75, 0 0 0 5px rgba(29,158,117,.18)"
      : look === "failed" ? "inset 0 0 0 2px #C42626, 0 0 0 5px rgba(196,38,38,.14)" : "inset 0 0 0 2px #BA7517, 0 0 0 5px rgba(186,117,23,.16)";
    body = (
      <span className={look === "running" ? "runhalo" : undefined} style={css(`width: ${size}px; height: ${size}px; border-radius: ${radius}; background: #fff; box-shadow: ${sh}; display: inline-flex; align-items: center; justify-content: center`)}>
        <span className="ms" aria-hidden="true" style={css(`font-size: ${f}px; color: #16181D;`)}>{icon}</span>
      </span>
    );
  } else if (shape === "diamond") {
    body = (
      <span style={css(`width: ${size}px; height: ${size}px; display: inline-flex; align-items: center; justify-content: center`)}>
        <span style={css(`width: 29px; height: 29px; background: ${quiet ? "#C9CDD3" : "#16181D"}; border-radius: 6px; transform: rotate(45deg); display: inline-flex; align-items: center; justify-content: center`)}>
          <span style={css("transform: rotate(-45deg); display: inline-flex")}>
            <span className="ms" aria-hidden="true" style={css("font-size: 16.8px; color: #fff;")}>{icon}</span>
          </span>
        </span>
      </span>
    );
  } else if (shape === "line") {
    body = (
      <span style={css(`width: ${size}px; height: ${size}px; border-radius: 50%; background: #fff; box-shadow: inset 0 0 0 1.5px ${quiet ? "#E2E4E9" : "#DADDE3"}; display: inline-flex; align-items: center; justify-content: center`)}>
        <span className="ms" aria-hidden="true" style={css(`font-size: ${f}px; color: ${quiet ? "#C9CDD3" : "#16181D"};`)}>{icon}</span>
      </span>
    );
  } else {
    const bg = quiet ? "#C9CDD3" : shape === "square" ? "#4B5160" : "#16181D";
    body = (
      <span style={css(`width: ${size}px; height: ${size}px; border-radius: ${radius}; background: ${bg}; box-shadow: none; display: inline-flex; align-items: center; justify-content: center`)}>
        <span className="ms" aria-hidden="true" style={css(`font-size: ${f}px; color: #fff;`)}>{icon}</span>
      </span>
    );
  }
  const badge = look === "done" ? ["#1D9E75", "check"] : look === "failed" ? ["#C42626", "priority_high"]
    : look === "paused" && !container ? ["#BA7517", "pause"] : look === "retrying" ? ["#BA7517", "refresh"] : null;
  return (
    <span style={css("position: relative; display: inline-flex; flex: none")}>
      {body}
      {badge ? (
        <span style={css(`position: absolute; right: -3px; bottom: -3px; width: 16px; height: 16px; border-radius: 50%; background: ${badge[0]}; box-shadow: 0 0 0 2px #fff; display: inline-flex; align-items: center; justify-content: center`)}>
          <span className="ms" aria-hidden="true" style={css("font-size: 12px; color: #fff;")}>{badge[1]}</span>
        </span>
      ) : null}
    </span>
  );
}

export type StripProps = { flow: FlowDefinition; ctx: StepCtx; now: number; pausedAt: number | null };

/** 一步下面那行小字和颜色 */
function subOf(n: FlowNode, look: Look, p: StripProps): { text: string; color: string } {
  const { ctx, now } = p;
  if (n.kind === "loop") {
    const total = loopTotal(n);
    const it = currentIter(ctx.info[n.nodeId].path, ctx.run, ctx.nodes);
    if (look === "running" || look === "paused" || look === "retrying" || look === "failed")
      return { text: it != null ? (total ? `第 ${it + 1} / ${total} 遍` : `第 ${it + 1} 遍`) : defSub(n), color: look === "failed" ? C.red : C.muted };
    if (look === "done") return { text: it != null ? `做了 ${it + 1} 遍` : defSub(n), color: C.muted };
  }
  if (n.kind === "if" && (look === "done" || look === "earlier")) {
    const branch = ifBranch(n, p);
    const pre = look === "earlier" ? "上一遍" : "";
    if (branch) return { text: `${pre}走了「${branch}」`, color: look === "earlier" ? C.faint : C.muted };
  }
  switch (look) {
    case "running": {
      const a = ctx.actives.find((x) => x.nodeId === n.nodeId);
      return { text: a ? `已 ${duration(now - new Date(a.startedAt).getTime())}` : "正在做", color: C.green };
    }
    case "paused": return { text: p.pausedAt ? `停在这 · ${clock(new Date(p.pausedAt).toISOString())}` : "停在这", color: C.amber };
    case "retrying": return { text: `第 ${ctx.nodes[n.nodeId]?.attempt ?? ""} 次重试`, color: C.amber };
    case "failed": return { text: "没做成", color: C.red };
    case "skipped": return { text: "跳过了", color: C.faint };
    case "cancelled": return { text: "没做完就停了", color: C.faint };
    case "earlier": return { text: "上一遍做完了", color: C.faint };
    case "done": return { text: defSub(n), color: C.muted };
    default: return { text: defSub(n), color: C.faint };
  }
}

/** 条件这一遍走了哪一支：那一支里有节点在同一遍报过状态才算 */
function ifBranch(n: IfNode, p: StripProps): string | null {
  const { ctx } = p;
  const me = ctx.nodes[n.nodeId];
  if (!me) return null;
  const inf = ctx.info[n.nodeId];
  const sameIter = (path: string) => !inf.loop || iterIn(path, inf.loop.path) === iterIn(me.path, inf.loop.path);
  const hit = (seq: FlowNode[]) => seq.some((c) => { const e = ctx.nodes[c.nodeId]; return e && e.status !== "Skipped" && sameIter(e.path); });
  if (hit(n.then)) return "是";
  if (hit(n.else)) return "否则";
  if (me.status === "Succeeded") return n.then.length ? "否" : null;
  return null;
}

export function StepStrip(p: StripProps) {
  const { flow, ctx } = p;
  const looks: Record<string, Look> = {};
  for (const id of Object.keys(ctx.info)) looks[id] = stepLook(id, ctx);
  const reached = (id: string) => REACHED.includes(looks[id]);
  const L = layout(flow, reached);
  const height = 150;

  const label = (n: FlowNode | null, look: Look, center: boolean) => {
    const quiet = look === "pending" || look === "earlier" || look === "skipped" || look === "cancelled";
    const name = n ? n.displayName : tt("开始");
    const sub = n ? subOf(n, look, p) : { text: ctx.run ? clock(ctx.run.startedAt) : "", color: C.muted };
    return (
      <>
        <div title={name} style={css(`font-size: 12.5px; font-weight: 600; color: ${quiet ? "var(--muted)" : "var(--text)"}; ${center ? "margin-top: 8px; " : ""}white-space: nowrap; max-width: ${center ? 116 : 220}px; overflow: hidden; text-overflow: ellipsis`)}>{name}</div>
        <div className="mono" title={sub.text} style={css(`font-size: 11px; color: ${sub.color}; white-space: nowrap; ${center ? "margin-top: 1px; " : ""}max-width: ${center ? 116 : 220}px; overflow: hidden; text-overflow: ellipsis`)}>{sub.text}</div>
      </>
    );
  };

  return (
    <div style={css("overflow-x: auto; overflow-y: hidden")}>
      <div style={css(`position: relative; width: ${Math.ceil(L.width)}px; height: ${height}px; margin: 0 auto`)}>
        <svg width={Math.ceil(L.width)} height={height} style={css("position: absolute; left: 0; top: 0")} aria-hidden="true">
          <defs>
            <marker id="ahk" viewBox="0 0 8 8" refX="7" refY="4" markerWidth="6" markerHeight="6" orient="auto"><path d="M0 0 L8 4 L0 8 Z" fill="#16181D" /></marker>
          </defs>
          {L.boxes.map((b) => (
            <g key={b.loopId}>
              <rect x={b.x} y="4" width={b.w} height="112" rx="14" fill="none" stroke="#16181D" strokeWidth="1.2" strokeDasharray="5 4" />
              <path d={`M${b.retX} 116 L${b.retX} 130 L${b.loopCx} 130 L${b.loopCx} 84`} fill="none" stroke="#16181D" strokeWidth="1.2" strokeDasharray="4 4" markerEnd="url(#ahk)" />
            </g>
          ))}
          {L.segs.map((s, i) => (
            <path key={i} d={s.d} fill="none" stroke={s.reached ? DONE_LINE.stroke : TODO_LINE.stroke} strokeWidth="1.6" strokeDasharray={s.reached ? undefined : TODO_LINE.dash} />
          ))}
        </svg>
        {L.items.map((it) => {
          if (it.kind === "main" && it.id === "__start") {
            const look: Look = ctx.run ? "done" : "pending";
            return (
              <div key={it.id} style={css(`position: absolute; left: ${it.cx - 60}px; top: 22px; width: 120px; display: flex; flex-direction: column; align-items: center; text-align: center`)}>
                <StepIcon shape="dark" icon="play_arrow" look={ctx.run ? "done" : "running"} size={40} container />
                {label(null, look, true)}
              </div>
            );
          }
          const n = ctx.info[it.id].node;
          const look = looks[it.id];
          const { icon, shape } = nodeIcon(n);
          const container = n.kind === "loop" || n.kind === "parallel" || n.kind === "if" || n.kind === "hold";
          if (it.kind === "main")
            return (
              <div key={it.id} style={css(`position: absolute; left: ${it.cx - 60}px; top: 22px; width: 120px; display: flex; flex-direction: column; align-items: center; text-align: center`)}>
                <StepIcon shape={shape} icon={icon} look={look} size={40} container={container} />
                {label(n, look, true)}
              </div>
            );
          return (
            <div key={it.id} style={css(`position: absolute; left: ${it.x}px; top: ${it.top}px; display: flex; align-items: center; gap: 8px`)}>
              <StepIcon shape={shape} icon={icon} look={look} size={36} container={container} />
              <div>{label(n, look, false)}</div>
            </div>
          );
        })}
        {L.boxes.map((b) => <LoopTag key={b.loopId} box={b} p={p} look={looks[b.loopId]} />)}
      </div>
    </div>
  );
}

function LoopTag({ box, p, look }: { box: Box; p: StripProps; look: Look }) {
  const n = p.ctx.info[box.loopId].node;
  if (n.kind !== "loop") return null;
  const total = loopTotal(n);
  const it = p.ctx.run ? currentIter(p.ctx.info[box.loopId].path, p.ctx.run, p.ctx.nodes) : null;
  const text = look === "done" ? (it != null ? `重复 · 做了 ${it + 1} 遍` : "重复 · 做完了")
    : it != null && look !== "pending" ? (total ? `重复 · 第 ${it + 1} / ${total} 遍` : `重复 · 第 ${it + 1} 遍`)
      : total ? `重复 · 共 ${total} 遍` : n.mode === "Conditional" && n.condition ? `重复 · ${n.doWhile ? "先做一遍，" : ""}${condText(n.condition)} 时` : "重复";
  const curColor = look === "paused" ? C.amber : look === "failed" ? C.red : C.green;
  const dots = total && total <= 12 ? Array.from({ length: total }, (_, i) => {
    if (look === "done") return C.ink;
    if (it == null || look === "pending") return C.grey;
    return i < it ? C.ink : i === it ? curColor : C.grey;
  }) : [];
  return (
    <div style={css(`position: absolute; left: ${box.x + box.w / 2}px; top: 123px; transform: translateX(-50%); background: #fff; padding: 0 6px; display: flex; align-items: center; gap: 6px; font-size: 11px; font-weight: 600; white-space: nowrap`)}>
      {tt(text)}
      {dots.map((c, i) => <span key={i} style={css(`width: 7px; height: 7px; border-radius: 50%; background: ${c}`)}></span>)}
    </div>
  );
}
