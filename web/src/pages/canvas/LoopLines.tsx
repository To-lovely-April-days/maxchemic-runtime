import { splitTagNo, type LoopView } from "../../canvas/loops";
import { LOOP_STATE, loopNum, loopShown, type LoopLive } from "../../canvas/loopLive";

/**
 * 画布上的控制回路（设计稿 docs/design/loop，用户定的 A 画法：工艺流程图的画法）：
 * 直角虚线是信号线，从测的那台设备（实心小点）走到调的那台设备（实心箭头），中间一个仪表圆圈写位号，圆圈上面写回路的名字。
 * 线自己找路：从设备顶上出来，往上走到两台设备上面，横过去，再下来。设备的读数挂在上面时改从侧面出来，不压着读数。
 * 都按屏幕像素画（线的粗细、圆圈大小不跟着画布缩放）。测和调还没选全的回路不画，在「回路」面板里能看到。
 */
type Rect = { x: number; y: number; w: number; h: number };
type Pt = [number, number];

const STUB = 26;
const RISE = 46;
const R = 17;
const INK = "var(--ind)";

function end(r: Rect, other: Rect, above: boolean, at = 0.5): { p: Pt; riser: number; side: boolean } {
  if (!above) return { p: [r.x + r.w * at, r.y], riser: r.x + r.w * at, side: false };
  const left = other.x + other.w / 2 < r.x + r.w / 2;
  const px = left ? r.x : r.x + r.w;
  return { p: [px, r.y + r.h * 0.3], riser: px + (left ? -STUB : STUB), side: true };
}

/** 一条回路的线怎么走：拐点、圆圈放哪。 */
export function route(a: Rect, b: Rect, aAbove: boolean, bAbove: boolean, same: boolean): { pts: Pt[]; bubble: Pt } {
  if (same) {
    // 测和调是同一台设备：顶上左边出、右边回
    const y = a.y - RISE, x1 = a.x + a.w * 0.3, x2 = a.x + a.w * 0.7;
    return { pts: [[x1, a.y], [x1, y], [x2, y], [x2, a.y]], bubble: [(x1 + x2) / 2, y] };
  }
  const A = end(a, b, aAbove), B = end(b, a, bAbove);
  if (Math.abs(A.riser - B.riser) < 30) {
    // 两台设备上下叠着：从左边绕
    const x = Math.min(a.x, b.x) - 34, ya = a.y + a.h / 2, yb = b.y + b.h / 2;
    return { pts: [[a.x, ya], [x, ya], [x, yb], [b.x, yb]], bubble: [x, (ya + yb) / 2] };
  }
  const y = Math.min(a.y, b.y) - RISE;
  const pts: Pt[] = [A.p];
  if (A.side) pts.push([A.riser, A.p[1]]);
  pts.push([A.riser, y], [B.riser, y]);
  if (B.side) pts.push([B.riser, B.p[1]]);
  pts.push(B.p);
  return { pts, bubble: [(A.riser + B.riser) / 2, y] };
}

export function LoopLines({ loops, rects, place, width, height, selected, onSelect, live }: {
  /** 回路现在的样子（部署着的时候）：在调的圆圈上面多一个状态点和一行「实际 / 目标」 */
  live?: Record<string, LoopLive>;
  loops: LoopView[]; rects: Map<string, Rect>; place: Record<string, "below" | "above">;
  width: number; height: number; selected: string | null; onSelect?: (id: string) => void;
}) {
  const drawn = loops.map((l) => {
    const a = rects.get(l.measureDeviceId), b = rects.get(l.outputDeviceId);
    if (!a || !b) return null;
    return { l, ...route(a, b, place[l.measureDeviceId] === "above", place[l.outputDeviceId] === "above", l.measureDeviceId === l.outputDeviceId) };
  }).filter((x): x is NonNullable<typeof x> => !!x);
  if (!drawn.length) return null;
  return (
    <svg width={width} height={height} style={{ position: "absolute", left: 0, top: 0, overflow: "visible", pointerEvents: "none", zIndex: 2 }}>
      {drawn.map(({ l, pts, bubble }) => {
        const on = selected === l.id;
        const d = pts.map((p, i) => `${i ? "L" : "M"}${p[0]} ${p[1]}`).join(" ");
        const [tx, ty] = pts[pts.length - 1], [px, py] = pts[pts.length - 2];
        const len = Math.hypot(tx - px, ty - py) || 1, ux = (tx - px) / len, uy = (ty - py) / len;
        // 箭头：尖在设备边上，往回 11 像素、左右各 4.5
        const bx = tx - ux * 11, by = ty - uy * 11;
        const arrow = `M${tx} ${ty} L${bx - uy * 4.5} ${by + ux * 4.5} L${bx + uy * 4.5} ${by - ux * 4.5} Z`;
        const [top, bottom] = splitTagNo(l.tagNo);
        const pick = onSelect ? (e: React.PointerEvent) => { if (e.button !== 0) return; e.stopPropagation(); onSelect(l.id); } : undefined;
        return (
          <g key={l.id} data-loop={l.id}>
            <path d={d} fill="none" style={{ stroke: INK, strokeWidth: on ? 2 : 1.3, strokeDasharray: "7 4" }} />
            <path d={arrow} style={{ fill: INK }} />
            <circle cx={pts[0][0]} cy={pts[0][1]} r={3.2} style={{ fill: INK }} />
            {pick ? <path d={d} fill="none" stroke="transparent" strokeWidth={12} style={{ pointerEvents: "stroke", cursor: "pointer" }} onPointerDown={pick}><title>{l.name}</title></path> : null}
            <circle cx={bubble[0]} cy={bubble[1]} r={R} fill="#fff" style={{ stroke: INK, strokeWidth: on ? 2.2 : 1.5, pointerEvents: pick ? "all" : "none", cursor: pick ? "pointer" : undefined }} onPointerDown={pick} />
            {on ? <circle cx={bubble[0]} cy={bubble[1]} r={R + 4} fill="none" style={{ stroke: INK, strokeOpacity: 0.18, strokeWidth: 3 }} /> : null}
            {bottom ? <line x1={bubble[0] - R} y1={bubble[1]} x2={bubble[0] + R} y2={bubble[1]} style={{ stroke: INK, strokeWidth: 1.2 }} /> : null}
            <text x={bubble[0]} y={bubble[1] + (bottom ? -4.5 : 3.5)} textAnchor="middle" style={{ fontFamily: "var(--mono)", fontSize: 9.5, fontWeight: 600, fill: INK }}>{top}</text>
            {bottom ? <text x={bubble[0]} y={bubble[1] + 10.5} textAnchor="middle" style={{ fontFamily: "var(--mono)", fontSize: 9.5, fill: INK }}>{bottom}</text> : null}
            {(() => {
              const v = live?.[l.id];
              const halo = { stroke: "#fff", strokeWidth: 3, paintOrder: "stroke" } as const;
              if (!loopShown(v)) return <text x={bubble[0]} y={bubble[1] - R - 8} textAnchor="middle" style={{ fontSize: 11.5, fontWeight: 600, fill: "var(--ind-deep)", ...halo }}>{l.name}</text>;
              const st = LOOP_STATE[v.state] ?? LOOP_STATE.stopped;
              return (
                <>
                  <text x={bubble[0]} y={bubble[1] - R - 23} textAnchor="middle" style={{ fontSize: 11.5, fontWeight: 600, fill: "var(--ind-deep)", ...halo }}>
                    <tspan style={{ fill: st.color }}>{"● "}</tspan>{l.name}
                  </text>
                  <text x={bubble[0]} y={bubble[1] - R - 8} textAnchor="middle" style={{ fontFamily: "var(--mono)", fontSize: 11, fill: "var(--muted)", ...halo }}>
                    <tspan style={{ fontWeight: 600, fill: "var(--text)" }}>{loopNum(v.measured)}</tspan>{` / ${loopNum(v.target)}${v.unit ? " " + v.unit : ""}`}
                  </text>
                </>
              );
            })()}
          </g>
        );
      })}
    </svg>
  );
}
