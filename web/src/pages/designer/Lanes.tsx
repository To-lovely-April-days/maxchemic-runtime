import { Fragment, type ReactNode } from "react";
import { css } from "../../design/css";
import { t as tt } from "../../i18n";
import { deviceIcon, deviceImage } from "../../app/deviceImages";
import { props, str, type EditNode } from "../../flow/archive";
import { nodeId, summary, symbolOf, title, usedDevices, type Ctx } from "./model";
import { DeviceDot, StepSym } from "./ui";

/**
 * 泳道视图（画板 Helm-Flow 中栏）：每台用到的设备一列，最右「电脑 · 逻辑和通用」一列；
 * 每一步一行，按执行顺序（深度优先）往下排。并行的各路排在同一段行里（灰底），
 * 同一台设备在两路里都用到时，这台设备的列分成两小列，两路还是并排。循环体外面画虚线框，如果的两支标「是」「否」。
 */

const ROW = 70;
const Y0 = 62;
const DEV_W = 196;
const PC_W = 324;
const DEV_CARD = 162;
const PC_CARD = 290;
const PC = "pc";
/** 左边写步号的那一列 */
const GUT = 52;

export type SlotTarget = { parentId: string; slot: string } | null;

type Ref = { x: number; row: number };
type Card = { kind: "start"; row: number; lane: string; sub: number } | { kind: "node"; node: EditNode; row: number; lane: string; sub: number } | { kind: "slot"; parent: EditNode; slot: string; label: string; row: number; lane: string; sub: number };
type Edge = { from: { lane: string; sub: number; row: number }; to: { lane: string; sub: number; row: number }; label?: string };
type LoopBox = { node: EditNode; loopRow: number; first: number; last: number; cells: { lane: string; sub: number }[]; depth: number };
type Band = { first: number; last: number; cells: { lane: string; sub: number }[] };

function laneOf(n: EditNode): string {
  return n.kind === "device" ? str(n.raw.BoundDeviceId) || PC : PC;
}

function lanesIn(nodes: EditNode[], out = new Set<string>()): Set<string> {
  nodes.forEach((n) => {
    out.add(laneOf(n));
    n.slots.forEach((s) => lanesIn(s.nodes, out));
  });
  return out;
}

type Layout = { cards: Card[]; edges: Edge[]; loops: LoopBox[]; bands: Band[]; rows: number; subs: Map<string, number> };

function layout(nodes: EditNode[], openSlots: Set<string>): Layout {
  const cards: Card[] = [];
  const edges: Edge[] = [];
  const loops: LoopBox[] = [];
  const bands: Band[] = [];
  const subs = new Map<string, number>();
  type At = { lane: string; sub: number; row: number };
  const place = (c: Card): At => {
    cards.push(c);
    subs.set(c.lane, Math.max(subs.get(c.lane) ?? 1, c.sub + 1));
    return { lane: c.lane, sub: c.sub, row: c.row };
  };
  const cellsBetween = (a: number, b: number) => {
    const seen = new Map<string, { lane: string; sub: number }>();
    cards.forEach((c) => {
      if (c.row >= a && c.row <= b) seen.set(`${c.lane}/${c.sub}`, { lane: c.lane, sub: c.sub });
    });
    return [...seen.values()];
  };

  const lay = (list: EditNode[], row: number, sub: Record<string, number>, exits: At[], firstLabel: string | undefined, loopDepth: number): { row: number; exits: At[] } => {
    let label = firstLabel;
    list.forEach((n) => {
      const lane = laneOf(n);
      const at = place({ kind: "node", node: n, row, lane, sub: sub[lane] ?? 0 });
      exits.forEach((e) => edges.push({ from: e, to: at, label }));
      label = undefined;
      row++;
      const id = nodeId(n);
      const open = openSlots.has(id);
      const slotList = (s: EditNode["slots"][number], r: number, subMap: Record<string, number>, lbl?: string): { row: number; exits: At[] } => {
        if (s.nodes.length) return lay(s.nodes, r, subMap, [at], lbl, loopDepth + (n.kind === "loop" || n.kind === "hold" ? 1 : 0));
        if (!open) return { row: r, exits: [] };
        const ph = place({ kind: "slot", parent: n, slot: s.key, label: s.label, row: r, lane: PC, sub: subMap[PC] ?? 0 });
        edges.push({ from: at, to: ph, label: lbl });
        return { row: r + 1, exits: [] };
      };
      if (n.kind === "if") {
        const [yes, no] = n.slots;
        const a = yes ? slotList(yes, row, sub, "是") : { row, exits: [] };
        const b = no ? slotList(no, a.row, sub, "否") : { row: a.row, exits: [] };
        const out: At[] = [];
        out.push(...(yes?.nodes.length ? a.exits : [at]));
        out.push(...(no?.nodes.length ? b.exits : [at]));
        exits = out.filter((x, i) => out.findIndex((y) => y.lane === x.lane && y.sub === x.sub && y.row === x.row) === i);
        row = b.row;
      } else if (n.kind === "hold") {
        // 连着用：里面几步框起来（没有回去的箭头）
        const body = n.slots[0];
        const r = body ? slotList(body, row, sub) : { row, exits: [] };
        if (r.row > row) loops.push({ node: n, loopRow: at.row, first: row, last: r.row - 1, cells: cellsBetween(row, r.row - 1), depth: loopDepth });
        exits = body?.nodes.length ? r.exits : [at];
        row = r.row;
      } else if (n.kind === "loop") {
        const body = n.slots[0];
        const r = body ? slotList(body, row, sub) : { row, exits: [] };
        if (r.row > row) loops.push({ node: n, loopRow: at.row, first: row, last: r.row - 1, cells: cellsBetween(row, r.row - 1), depth: loopDepth });
        exits = body?.nodes.length ? r.exits : [at];
        row = r.row;
      } else if (n.kind === "parallel") {
        let end = row;
        const out: At[] = [];
        const before: Set<string>[] = [];
        n.slots.forEach((s, k) => {
          const mine = lanesIn(s.nodes);
          if (!s.nodes.length && open) mine.add(PC);
          const bsub: Record<string, number> = { ...sub };
          mine.forEach((l) => {
            bsub[l] = (sub[l] ?? 0) + before.filter((b) => b.has(l)).length;
          });
          before.push(mine);
          const r = slotList(s, row, bsub, n.slots.length > 2 || s.nodes.length === 0 ? s.label : undefined);
          end = Math.max(end, r.row);
          out.push(...r.exits);
          void k;
        });
        if (end > row) bands.push({ first: row, last: end - 1, cells: cellsBetween(row, end - 1) });
        exits = out.length ? out : [at];
        row = end;
      } else if (n.kind === "end") {
        exits = [];
      } else {
        exits = [at];
      }
    });
    return { row, exits };
  };

  const start = place({ kind: "start", row: 0, lane: PC, sub: 0 });
  const r = lay(nodes, 1, {}, [start], undefined, 0);
  return { cards, edges, loops, bands, rows: r.row, subs };
}

export function Lanes({
  ctx, selected, onSelect, openSlots, onSlot, slotTarget, onAddHere, addHereOn,
}: {
  ctx: Ctx; selected: string | null; onSelect: (id: string) => void; openSlots: Set<string>;
  onSlot: (t: SlotTarget) => void; slotTarget: SlotTarget; onAddHere: () => void; addHereOn: boolean;
}) {
  const L = layout(ctx.nodes, openSlots);
  const devLanes = usedDevices(ctx);
  const lanes = [...devLanes, PC];
  const laneW = (l: string) => (l === PC ? PC_W : DEV_W);
  const laneX = new Map<string, number>();
  let W = 0;
  lanes.forEach((l) => {
    laneX.set(l, W);
    W += laneW(l) * (L.subs.get(l) ?? 1);
  });
  const cellX = (lane: string, sub: number) => (laneX.get(lane) ?? 0) + sub * laneW(lane) + 10;
  const cardW = (lane: string) => (lane === PC ? PC_CARD : DEV_CARD);
  const Y = (row: number) => Y0 + row * ROW;
  const H = Y(L.rows) + 20;

  // 占着的格子（连线绕开用）
  const occupied = new Set(L.cards.map((c) => `${c.lane}/${c.sub}/${c.row}`));
  const colFree = (lane: string, sub: number, a: number, b: number) => {
    for (let r = a + 1; r < b; r++) if (occupied.has(`${lane}/${sub}/${r}`)) return false;
    return true;
  };

  const paths: ReactNode[] = [];
  const labels: ReactNode[] = [];
  const seen = new Set<string>();
  L.edges.forEach((e, i) => {
    const key = `${e.from.lane}/${e.from.sub}/${e.from.row}>${e.to.lane}/${e.to.sub}/${e.to.row}`;
    if (seen.has(key)) return;
    seen.add(key);
    const sx = cellX(e.from.lane, e.from.sub) + 20;
    const sy = Y(e.from.row) + 42;
    const tx = cellX(e.to.lane, e.to.sub) + 20;
    const ty = Y(e.to.row) - 4;
    let d: string;
    if (sx === tx && colFree(e.to.lane, e.to.sub, e.from.row, e.to.row)) d = `M${sx} ${sy} L${tx} ${ty}`;
    else if (e.to.row - e.from.row <= 1 || colFree(e.to.lane, e.to.sub, e.from.row, e.to.row) || !colFree(e.from.lane, e.from.sub, e.from.row, e.to.row)) d = `M${sx} ${sy} L${sx} ${sy + 14} L${tx} ${sy + 14} L${tx} ${ty}`;
    else d = `M${sx} ${sy} L${sx} ${ty - 10} L${tx} ${ty - 10} L${tx} ${ty}`;
    paths.push(<path key={"e" + i} d={d} fill="none" stroke="#B9C0CA" strokeWidth="1.5" markerEnd="url(#fd-ah)" />);
    if (e.label) labels.push(<text key={"t" + i} x={tx + 8} y={ty - 16} fontSize="11" fill="#6B7280">{tt(e.label)}</text>);
  });

  const extent = (cells: { lane: string; sub: number }[]) => {
    const xs = cells.map((c) => cellX(c.lane, c.sub));
    return { left: Math.min(...xs), right: Math.max(...cells.map((c) => cellX(c.lane, c.sub) + cardW(c.lane))) };
  };

  // 左边一列：每一行是第几步（并排的几步写在一起），行和行之间一条细线
  const rowNos = new Map<number, number[]>();
  L.cards.forEach((c) => {
    if (c.kind !== "node") return;
    const k = ctx.numbers.get(nodeId(c.node));
    if (k != null) rowNos.set(c.row, [...(rowNos.get(c.row) ?? []), k]);
  });
  const selRow = selected ? L.cards.find((c) => c.kind === "node" && nodeId(c.node) === selected)?.row ?? null : null;
  const pad = (k: number) => String(k).padStart(2, "0");

  return (
    <div style={css(`position: relative; width: ${W + GUT}px; height: ${H}px; margin: 0 auto`)}>
      <div style={css(`position: absolute; left: 0; top: 0; width: ${GUT}px; height: 46px; display: flex; align-items: center; padding-left: 10px; font-size: 11px; color: var(--faint)`)}>#</div>
      <div style={css(`position: absolute; left: 0; right: 0; top: 46px; height: 1px; background: #E2E4E9`)}></div>
      {Array.from({ length: L.rows }, (_, r) => (
        <Fragment key={"r" + r}>
          {r ? <div style={css(`position: absolute; left: 0; right: 0; top: ${Y(r) - 15}px; height: 1px; background: #F0F1F4`)}></div> : null}
          {selRow === r ? <div style={css(`position: absolute; left: 0; right: 0; top: ${Y(r) - 14}px; height: ${ROW - 1}px; background: var(--ind-wash); opacity: .55`)}></div> : null}
          <div className="mono" style={css(`position: absolute; left: 10px; top: ${Y(r) + 12}px; font-size: 11px; color: ${selRow === r ? "var(--ind)" : "var(--muted)"}; ${selRow === r ? "font-weight: 700;" : ""} white-space: nowrap`)}>
            {r === 0 ? "" : (rowNos.get(r) ?? []).sort((x, y) => x - y).map(pad).join("·")}
          </div>
        </Fragment>
      ))}
      <div style={css(`position: absolute; left: ${GUT}px; top: 0; width: ${W}px; height: ${H}px; border-left: 1px solid #E2E4E9`)}>
      {lanes.map((l, i) => (
        <div key={l} style={css(`position: absolute; left: ${laneX.get(l)}px; top: 0; width: ${laneW(l) * (L.subs.get(l) ?? 1)}px; height: ${H}px; ${i ? "border-left: 1px dashed #E2E4E9;" : ""}`)}></div>
      ))}
      {L.bands.map((b, i) => {
        const { left, right } = extent(b.cells);
        return <div key={"b" + i} style={css(`position: absolute; left: ${left - 10}px; top: ${Y(b.first) - 10}px; width: ${right - left + 20}px; height: ${(b.last - b.first) * ROW + 64}px; background: #F2F3F6; border-radius: 10px`)}></div>;
      })}
      <svg width={W} height={H} style={css("position: absolute; left: 0; top: 0")} aria-hidden="true">
        <defs>
          <marker id="fd-ah" viewBox="0 0 8 8" refX="7" refY="4" markerWidth="6" markerHeight="6" orient="auto"><path d="M0 0 L8 4 L0 8 Z" fill="#B9C0CA" /></marker>
          <marker id="fd-ahk" viewBox="0 0 8 8" refX="7" refY="4" markerWidth="6" markerHeight="6" orient="auto"><path d="M0 0 L8 4 L0 8 Z" fill="#16181D" /></marker>
        </defs>
        {paths}
        {labels}
        {L.loops.map((b, i) => {
          const { left, right } = extent(b.cells);
          const inset = b.depth * 6;
          const x = left - 4 + inset;
          const r = Math.max(right + 18 - inset, x + 60);
          const y = Y(b.first) - 14;
          const h = (b.last - b.first) * ROW + 64;
          const loopRight = cellX(PC, 0) + PC_CARD;
          const back = `M${r - 28} ${Y(b.last) + 20} L${r - 14} ${Y(b.last) + 20} L${r - 14} ${Y(b.loopRow) + 20} L${Math.min(loopRight + 4, r - 20)} ${Y(b.loopRow) + 20}`;
          return (
            <Fragment key={"l" + i}>
              <rect x={x} y={y} width={r - x} height={h} rx="14" fill={b.node.kind === "hold" ? "rgba(22,24,29,.025)" : "none"} stroke="#16181D" strokeWidth="1.2" strokeDasharray="5 4" />
              {b.node.kind === "hold" ? null : <path d={back} fill="none" stroke="#16181D" strokeWidth="1.2" strokeDasharray="4 4" markerEnd="url(#fd-ahk)" />}
            </Fragment>
          );
        })}
      </svg>
      {L.loops.map((b, i) => {
        const { right } = extent(b.cells);
        const inset = b.depth * 6;
        const text = loopLabel(b.node);
        return (
          <div key={"ll" + i} style={css(`position: absolute; right: ${W - (right + 18 - inset) + 12}px; top: ${Y(b.first) - 24}px; background: #fff; padding: 0 6px; font-size: 11px; color: #16181D; font-weight: 600; white-space: nowrap`)}>{text}</div>
        );
      })}
      {lanes.map((l) => {
        const left = (laneX.get(l) ?? 0) + 12;
        if (l === PC) {
          return (
            <div key={"h" + l} style={css(`position: absolute; left: ${left}px; top: 10px; display: flex; align-items: center; gap: 8px; font-size: 12.5px; font-weight: 600`)}>
              <span style={css("width: 26px; height: 26px; border-radius: 50%; background: #16181D; display: inline-flex; align-items: center; justify-content: center; flex: none")}>
                <span className="ms" aria-hidden="true" style={css("font-size: 13.0px; color: #fff;")}>{"memory"}</span>
              </span>
              {tt("电脑 · 逻辑和通用")}
            </div>
          );
        }
        const dev = ctx.deviceById.get(l);
        return (
          <div key={"h" + l} title={dev ? undefined : tt("这台设备不在工艺画布上")} style={css(`position: absolute; left: ${left}px; top: 10px; display: flex; align-items: center; gap: 8px; font-size: 12.5px; font-weight: 600; max-width: ${DEV_W - 20}px`)}>
            <DeviceDot image={dev ? deviceImage(dev.type) : null} icon={deviceIcon(dev?.category)} size={26} />
            <span style={{ ...css("white-space: nowrap; overflow: hidden; text-overflow: ellipsis"), color: dev ? undefined : "var(--red)" }}>{dev?.name ?? l}</span>
            {dev ? <span className="mono" style={css("font-size: 11px; font-weight: 400; color: var(--muted); white-space: nowrap")}>{l}</span> : null}
          </div>
        );
      })}
      {L.cards.map((c) => {
        const x = cellX(c.lane, c.sub);
        const w = c.lane === PC ? PC_CARD : DEV_CARD;
        if (c.kind === "start") {
          const vars = ctx.validation?.variables ?? [];
          return (
            <div key="start" style={css(`position: absolute; left: ${x}px; top: ${Y(0)}px; display: flex; align-items: center; gap: 10px; width: ${w}px`)}>
              <span style={css("width: 40px; height: 40px; border-radius: 50%; background: #16181D; display: inline-flex; align-items: center; justify-content: center; flex: none")}>
                <span className="ms" aria-hidden="true" style={css("font-size: 20.0px; color: #fff;")}>{"play_arrow"}</span>
              </span>
              <div style={css("min-width: 0")}>
                <div style={css("font-size: 13px; font-weight: 600; white-space: nowrap")}>{tt("开始")}</div>
                <div style={css("font-size: 11.5px; color: var(--muted); white-space: nowrap; overflow: hidden; text-overflow: ellipsis")}>
                  {vars.length ? `${vars.length} 个变量 · ${vars.map((v) => v.name).join("、")}` : tt("没有流程变量")}
                </div>
              </div>
            </div>
          );
        }
        if (c.kind === "slot") {
          const on = slotTarget?.parentId === nodeId(c.parent) && slotTarget.slot === c.slot;
          return (
            <button
              key={`slot-${nodeId(c.parent)}-${c.slot}`}
              type="button"
              onClick={() => onSlot(on ? null : { parentId: nodeId(c.parent), slot: c.slot })}
              title={tt("点这里，再点左边的指令，就加进这里")}
              style={{
                ...css(`position: absolute; left: ${x - 4}px; top: ${Y(c.row) + 5}px; width: ${w - 6}px; height: 30px; border-radius: 10px; border: 1px dashed #C9CDD3; display: flex; align-items: center; justify-content: center; gap: 4px; font-size: 11.5px; color: var(--muted)`),
                ...(on ? { borderColor: "var(--ind)", color: "var(--ind)", background: "var(--ind-wash)" } : {}),
              }}
            >
              <span className="ms" aria-hidden="true" style={css("font-size: 15px;")}>{"add"}</span>
              {`加到「${c.label}」里`}
            </button>
          );
        }
        const n = c.node;
        const id = nodeId(n);
        const parts = summary(ctx, n);
        const shown = parts.filter((p) => !p.muted);
        const sub = (shown.length ? shown : parts).map((p) => p.text).join(" · ");
        const diags = ctx.diag.get(id) ?? [];
        const mark = diags.some((d) => d.severity === "Error") ? "Error" : diags.length ? "Warning" : null;
        const sel = selected === id;
        return (
          <button
            key={id}
            type="button"
            data-fd-node={id}
            className="fd-card"
            onClick={() => onSelect(id)}
            title={diags.map((d) => d.message).join("\n") || undefined}
            style={css(`position: absolute; left: ${x}px; top: ${Y(c.row)}px; display: flex; align-items: center; gap: 10px; width: ${w}px; text-align: left`)}
          >
            <StepSym sym={symbolOf(n)} size={40} selected={sel} mark={mark} />
            <div style={css("min-width: 0")}>
              <div className="fd-t" style={css("font-size: 13px; font-weight: 600; white-space: nowrap; overflow: hidden; text-overflow: ellipsis")}>{title(n)}</div>
              <div style={css("font-size: 11.5px; color: var(--muted); white-space: nowrap; overflow: hidden; text-overflow: ellipsis")}>{sub}</div>
            </div>
          </button>
        );
      })}
      <button
        type="button"
        onClick={onAddHere}
        title={tt("点这里，再点左边的指令，就加在最后")}
        style={{
          ...css(`position: absolute; left: ${cellX(PC, 0) - 4}px; top: ${Y(L.rows) - 20}px; width: 284px; height: 30px; border-radius: 10px; border: 1px dashed #C9CDD3; display: flex; align-items: center; justify-content: center; gap: 4px; font-size: 11.5px; color: var(--muted)`),
          ...(addHereOn ? { borderColor: "var(--ind)", color: "var(--ind)", background: "var(--ind-wash)" } : {}),
        }}
      >
        <span className="ms" aria-hidden="true" style={css("font-size: 15px;")}>{"add"}</span>
        {tt("加到这里")}
      </button>
      </div>
    </div>
  );
}

function loopLabel(n: EditNode): string {
  const p = props(n);
  if (n.kind === "hold") return p.Urgent === true ? "连着用 · 急" : "连着用";
  const t = str(p.LoopType, "FixedCount");
  if (t === "Infinite") return "一直重复";
  if (t === "Conditional") return "按条件重复";
  if (t === "Table") {
    const rows = (p.Table as { Rows?: unknown[] } | undefined)?.Rows;
    return `按表重复 ×${Array.isArray(rows) ? rows.length : 0}`;
  }
  const c = str(p.LoopCount, "1");
  const v = /^\$\{?([^}]+)\}?$/.exec(c.trim());
  return `重复 ×${v ? `「${v[1]}」` : c}`;
}

