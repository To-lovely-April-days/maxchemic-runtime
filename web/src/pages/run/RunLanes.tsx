import { useEffect, useRef } from "react";
import type { FlowDefinition, FlowNode } from "../../api/types";
import { css } from "../../design/css";
import { t as tt } from "../../i18n";
import { duration } from "../../app/format";
import { currentIter, defSub, loopTotal, nodeIcon, stepLook, type Look, type StepCtx } from "./model";
import { devCircle, devIconClass, SYM_DEV_ICON, SYM_GEN_BG, SYM_GEN_ICON } from "../designer/ui";

/**
 * 运行页的泳道视图（2026-12-12 用户定：照他给的 Lane-steps 那一页的样子做）。
 * 每台用到的设备一条泳道，最右一条「电脑 · 逻辑和通用」；一步一行，按设计的先后从上往下。
 * 做完的变淡、带一个勾；正在做的是绿圈带光晕、那一行有一条淡绿的底；还没做的是平常的样子。
 * 循环体外面一圈靛蓝虚线，右边写现在第几遍；如果的两支标「是」「否」；同时跑的几路一路一路往下排，标「第几路」。
 * 只看不改：步骤是设计时定好的。
 */

const ROW = 62;
const HEAD = 40;
const DEV_W = 236;
const PC_W = 320;
const SYM = 36;
const IND = "#1F3157";
const GRN = "#087A45";
const PC = "__pc";

type Row = { id: string; node: FlowNode | null; lane: string; row: number; tag?: string; depth: number };
type Box = { id: string; first: number; last: number; depth: number; node: FlowNode };

function laneOf(n: FlowNode): string {
  return n.kind === "deviceCommand" ? n.deviceId : PC;
}

function build(flow: FlowDefinition): { rows: Row[]; boxes: Box[]; lanes: { id: string; name: string }[] } {
  const rows: Row[] = [{ id: "__start", node: null, lane: PC, row: 0, depth: 0 }];
  const boxes: Box[] = [];
  const lanes: { id: string; name: string }[] = [];
  const seeLane = (n: FlowNode) => {
    if (n.kind === "deviceCommand" && !lanes.some((l) => l.id === n.deviceId)) lanes.push({ id: n.deviceId, name: n.deviceName ?? n.deviceId });
  };
  const walk = (seq: FlowNode[], depth: number, tag?: string) => {
    seq.forEach((n, i) => {
      seeLane(n);
      const row = rows.length;
      rows.push({ id: n.nodeId, node: n, lane: laneOf(n), row, tag: i === 0 ? tag : undefined, depth });
      if (n.kind === "loop" || n.kind === "hold") {
        walk(n.body, depth + 1);
        boxes.push({ id: n.nodeId, first: row, last: rows.length - 1, depth, node: n });
      } else if (n.kind === "if") {
        walk(n.then, depth + 1, "是");
        walk(n.else, depth + 1, "否");
      } else if (n.kind === "parallel") {
        n.branches.forEach((b, k) => walk(b, depth + 1, `第 ${k + 1} 路`));
      }
    });
  };
  walk(flow.nodes, 0);
  lanes.push({ id: PC, name: "电脑 · 逻辑和通用" });
  return { rows, boxes, lanes };
}

const QUIET: Look[] = ["done", "earlier", "skipped", "cancelled"];
const REACHED: Look[] = ["running", "paused", "done", "failed", "retrying", "cancelled", "earlier"];

function Sym({ n, look }: { n: FlowNode | null; look: Look }) {
  const live = look === "running" || look === "retrying";
  const ring = live ? `box-shadow: inset 0 0 0 2px ${GRN}, 0 0 0 4px rgba(8,122,69,0.16);`
    : look === "paused" ? "box-shadow: inset 0 0 0 2px var(--amber), 0 0 0 4px rgba(183,121,31,0.16);"
      : look === "failed" ? "box-shadow: inset 0 0 0 2px var(--red), 0 0 0 4px rgba(200,38,43,0.14);" : "";
  const box = `position: relative; width: ${SYM}px; height: ${SYM}px; flex: none; display: flex; align-items: center; justify-content: center;`;
  const s = n ? nodeIcon(n) : { icon: "play_arrow", shape: "dark" as const };
  const f = Math.round(SYM * 0.55);
  if (s.shape === "line") {
    return (
      <span className={live ? "mc-halo" : undefined} style={css(`${box} border-radius: 50%; background: #fff; ${ring ? "background: #fff; " + ring : devCircle(s.form) + ";"}`)}>
        <span className={devIconClass(s.form)} aria-hidden="true" style={css(`font-size: ${f}px; color: ${live ? GRN : SYM_DEV_ICON}`)}>{s.icon}</span>
      </span>
    );
  }
  if (s.shape === "diamond") {
    const d = Math.round(SYM * 0.78);
    return (
      <span style={css(box)}>
        <span className={live ? "mc-halo" : undefined} style={css(`position: absolute; width: ${d}px; height: ${d}px; border-radius: ${Math.round(d * 0.18)}px; background: ${IND}; transform: rotate(45deg); ${ring}`)}></span>
        <span className="ms" aria-hidden="true" style={css(`position: relative; font-size: ${Math.round(SYM * 0.48)}px; color: #fff`)}>{s.icon}</span>
      </span>
    );
  }
  const shape = s.shape === "square" ? `border-radius: ${Math.round(SYM * 0.3)}px; background: ${SYM_GEN_BG};` : `border-radius: 50%; background: ${IND};`;
  return (
    <span className={live ? "mc-halo" : undefined} style={css(`${box} ${shape} ${ring}`)}>
      {s.shape === "dark" ? <span style={css("position: absolute; inset: 3px; border-radius: 50%; box-shadow: inset 0 0 0 1.5px rgba(255,255,255,0.45)")}></span> : null}
      <span className="ms" aria-hidden="true" style={css(`font-size: ${Math.round(SYM * 0.5)}px; color: ${s.shape === "square" ? SYM_GEN_ICON : "#fff"}`)}>{s.icon}</span>
    </span>
  );
}

export function RunLanes({ flow, ctx, now, pausedAt }: { flow: FlowDefinition; ctx: StepCtx; now: number; pausedAt: number | null }) {
  const { rows, boxes, lanes } = build(flow);
  const looks: Record<string, Look> = {};
  for (const r of rows) looks[r.id] = r.node ? stepLook(r.id, ctx) : ctx.run ? "done" : "pending";

  const laneX: Record<string, number> = {};
  let W = 0;
  for (const l of lanes) { laneX[l.id] = W; W += l.id === PC ? PC_W : DEV_W; }
  const H = HEAD + rows.length * ROW + 10;
  const cx = (r: Row) => laneX[r.lane] + 16 + r.depth * (r.lane === PC ? 14 : 0) + SYM / 2;
  const cy = (r: Row) => HEAD + r.row * ROW + ROW / 2;

  // 正在做的那一行滚到看得见的地方（只在换了一步的时候滚，不跟人抢滚动条）
  const wrap = useRef<HTMLDivElement>(null);
  const activeRow = rows.find((r) => looks[r.id] === "running" || looks[r.id] === "retrying" || looks[r.id] === "paused" || looks[r.id] === "failed");
  const activeId = activeRow?.id ?? null;
  const activeY = activeRow ? cy(activeRow) : 0;
  useEffect(() => {
    const el = wrap.current;
    if (!el || !activeId) return;
    if (activeY < el.scrollTop + HEAD + ROW || activeY > el.scrollTop + el.clientHeight - ROW) el.scrollTo({ top: Math.max(0, activeY - el.clientHeight / 2), behavior: "smooth" });
  }, [activeId]); // eslint-disable-line react-hooks/exhaustive-deps

  const subOf = (r: Row, look: Look): string => {
    const n = r.node;
    if (!n) return "";
    const base = defSub(n);
    if (look === "running" || look === "retrying" || look === "paused") {
      const a = ctx.actives.find((x) => x.nodeId === n.nodeId);
      const since = a ? duration((look === "paused" && pausedAt ? pausedAt : now) - new Date(a.startedAt).getTime()) : null;
      const word = look === "paused" ? "停在这" : look === "retrying" ? "在重试" : "正在做";
      return [base, since ? `${word} ${since}` : word].filter(Boolean).join(" · ");
    }
    if (look === "failed") return [base, "出错了"].filter(Boolean).join(" · ");
    if (look === "skipped") return [base, "没走这一步"].filter(Boolean).join(" · ");
    return base;
  };

  return (
    <div ref={wrap} style={css("position: relative; max-height: min(440px, 44vh); overflow: auto; border: 1px solid var(--line); border-radius: 12px")}>
      <div style={{ position: "relative", width: W, minWidth: "100%", height: H }}>
        {/* 泳道的底和表头 */}
        {lanes.map((l, i) => (
          <div key={l.id} style={{ ...css(`position: absolute; top: 0; bottom: 0; ${i ? "border-left: 1px solid var(--line);" : ""} ${i % 2 ? "background: #FFFFFF;" : "background: #FAFBFC;"}`), left: laneX[l.id], width: l.id === PC ? `calc(100% - ${laneX[l.id]}px)` : DEV_W }}>
            <div style={css(`position: sticky; top: 0; z-index: 3; height: ${HEAD}px; display: flex; align-items: center; gap: 8px; padding: 0 14px; border-bottom: 1px solid var(--line); background: inherit; font-size: 12.5px; font-weight: 600; white-space: nowrap; overflow: hidden`)}>
              <span style={css(`width: 20px; height: 20px; border-radius: ${l.id === PC ? "6px" : "50%"}; flex: none; display: inline-flex; align-items: center; justify-content: center; ${l.id === PC ? `background: ${IND}; color: #fff;` : `background: #fff; box-shadow: inset 0 0 0 1.5px var(--ind-line); color: ${IND};`}`)}>
                <span className="ms" aria-hidden="true" style={css("font-size: 13px")}>{l.id === PC ? "account_tree" : "precision_manufacturing"}</span>
              </span>
              {l.id === PC ? tt(l.name) : l.name}
            </div>
          </div>
        ))}
        {/* 正在做的那一行：一条淡绿的底 */}
        {rows.map((r) => {
          const look = looks[r.id];
          if (look !== "running" && look !== "retrying" && look !== "paused" && look !== "failed") return null;
          const bg = look === "paused" ? "rgba(183,121,31,0.08)" : look === "failed" ? "rgba(200,38,43,0.06)" : "rgba(8,122,69,0.07)";
          return <div key={"band" + r.id} style={{ ...css("position: absolute; left: 0; right: 0; z-index: 1"), top: HEAD + r.row * ROW, height: ROW, background: bg }}></div>;
        })}
        {/* 连线和循环的虚线框 */}
        <svg width="100%" height={H} style={css("position: absolute; left: 0; top: 0; z-index: 1; pointer-events: none; overflow: visible")} aria-hidden="true">
          <defs>
            <marker id="rl-g" viewBox="0 0 8 8" refX="6.5" refY="4" markerWidth="7" markerHeight="7" orient="auto"><path d="M0 0 L8 4 L0 8 Z" fill="#B4BAC4" /></marker>
            <marker id="rl-d" viewBox="0 0 8 8" refX="6.5" refY="4" markerWidth="7" markerHeight="7" orient="auto"><path d="M0 0 L8 4 L0 8 Z" fill={GRN} /></marker>
          </defs>
          {rows.slice(1).map((r, i) => {
            const p = rows[i];
            const reached = REACHED.includes(looks[r.id]);
            const x1 = cx(p), y1 = cy(p) + SYM / 2 + 2, x2 = cx(r), y2 = cy(r) - SYM / 2 - 3;
            const mid = y1 + 7;
            const d = Math.abs(x1 - x2) < 1 ? `M${x1} ${y1} L${x2} ${y2}` : `M${x1} ${y1} L${x1} ${mid} L${x2} ${mid} L${x2} ${y2}`;
            return <path key={"e" + r.id} d={d} fill="none" stroke={reached ? GRN : "#B4BAC4"} strokeWidth={reached ? 1.6 : 1.3} strokeLinejoin="round" markerEnd={reached ? "url(#rl-d)" : "url(#rl-g)"} />;
          })}
          {boxes.map((b) => {
            const inset = 6 + b.depth * 6;
            const y = HEAD + b.first * ROW + 4, h = (b.last - b.first + 1) * ROW - 8;
            return <rect key={"b" + b.id} x={inset} y={y} width={`calc(100% - ${inset * 2}px)`} height={h} rx="12" fill="none" stroke={IND} strokeWidth="1.2" strokeDasharray="4 4" style={{ width: `calc(100% - ${inset * 2}px)` }} />;
          })}
        </svg>
        {/* 循环现在第几遍 */}
        {boxes.map((b) => {
          if (b.node.kind !== "loop") return null;
          const inf = ctx.info[b.id];
          const it = inf ? currentIter(inf.path, ctx.run, ctx.nodes) : null;
          const total = loopTotal(b.node);
          if (it == null) return null;
          return (
            <span key={"n" + b.id} className="mono" style={{ ...css(`position: absolute; right: ${10 + b.depth * 6}px; z-index: 2; height: 20px; padding: 0 8px; border-radius: 10px; background: ${IND}; color: #fff; font-size: 11px; font-weight: 600; display: inline-flex; align-items: center`), top: HEAD + ((b.first + b.last + 1) / 2) * ROW - 10 }}>
              {total ? `${it + 1}/${total}` : tt(`第 ${it + 1} 遍`)}
            </span>
          );
        })}
        {/* 每一步 */}
        {rows.map((r) => {
          const look = looks[r.id];
          const quiet = QUIET.includes(look);
          const live = look === "running" || look === "retrying";
          const n = r.node;
          const laneW = r.lane === PC ? PC_W : DEV_W;
          const left = cx(r) - SYM / 2;
          const sub = subOf(r, look);
          return (
            <div key={r.id} style={{ ...css(`position: absolute; z-index: 2; display: flex; align-items: center; gap: 10px; ${quiet ? "opacity: .5;" : ""}`), left, top: cy(r) - SYM / 2, width: laneX[r.lane] + laneW - left - 10, height: SYM }}>
              {r.tag ? <span style={css(`position: absolute; left: -2px; top: -15px; font-size: 10.5px; font-weight: 600; color: ${IND}; background: #fff; padding: 0 4px; border-radius: 4px; white-space: nowrap`)}>{tt(r.tag)}</span> : null}
              <Sym n={n} look={look} />
              <div style={css("min-width: 0; line-height: 1.3")}>
                <div style={css(`font-size: 12.5px; font-weight: 600; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; ${live ? `color: ${GRN};` : look === "paused" ? "color: var(--amber);" : look === "failed" ? "color: var(--red);" : ""}`)}>
                  {n ? n.displayName : tt("开始")}
                  {look === "done" || look === "earlier" ? <span className="ms" aria-hidden="true" style={css("font-size: 13px; margin-left: 5px; vertical-align: -2px")}>{"check"}</span> : null}
                </div>
                {sub ? <div style={css("font-size: 11.5px; color: var(--muted); white-space: nowrap; overflow: hidden; text-overflow: ellipsis")} title={sub}>{tt(sub)}</div> : null}
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}

/** 图例：做完 / 正在做 / 还没做 */
export function LaneLegend() {
  const dot = (c: string) => css(`width: 8px; height: 8px; border-radius: 50%; background: ${c}; display: inline-block; margin-right: 6px`);
  return (
    <span style={css("display: inline-flex; gap: 14px; align-items: center; font-size: 11.5px; color: var(--muted)")}>
      <span><i style={dot("#9AA1AC")}></i>{tt("做完")}</span><span><i style={dot(GRN)}></i>{tt("正在做")}</span><span><i style={dot("#16181D")}></i>{tt("还没做")}</span>
    </span>
  );
}
