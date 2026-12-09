import type { CanvasPipeDto } from "../../api/types";

/**
 * 一段管道，画法照 Helm-MixCanvas 画板的管子（一层层叠的浅蓝管 + 两头的灰接头）。
 * 坐标用画布坐标（外面的 svg 用 viewBox 缩放）。
 * Straight：从 (x, y) 起、长 length 的横管，绕起点转 rotation 度；
 * Elbow / ZShape：按给的横竖长度近似画成一个弯 / 两个弯。
 * Runtime 不知道管子里有没有在流，所以不画画板上的「在流动」气泡。
 */
const BLUE = ["#6D7679", "#62808A", "#588A9A", "#4D94AA", "#439EBB", "#38A8CB", "#30B0D8", "#28B7E4", "#22BEEE"];
const WIDTHS = [1, 0.9, 0.8, 0.7, 0.6, 0.48, 0.36, 0.24, 0.12];

type End = { x: number; y: number; vertical: boolean };

function geometry(p: CanvasPipeDto): { d: string; ends: End[] } {
  const n = (v: number | null | undefined, dflt: number) => (v != null && Number.isFinite(v) && v > 0 ? v : dflt);
  if (p.type === "Elbow") {
    const h = n(p.horizontalLength ?? p.length, 60);
    const v = n(p.verticalLength, 60);
    const r = Math.min(22, h / 2, v / 2);
    return {
      d: `M0 0 L${h - r} 0 A${r} ${r} 0 0 1 ${h} ${r} L${h} ${v}`,
      ends: [{ x: 0, y: 0, vertical: false }, { x: h, y: v, vertical: true }],
    };
  }
  if (p.type === "ZShape") {
    const top = n(p.topHorizontalLength ?? p.horizontalLength, 40);
    const v = n(p.verticalLength, 60);
    const bottom = n(p.bottomHorizontalLength ?? p.horizontalLength, 40);
    const r = Math.min(22, top / 2, bottom / 2, v / 2);
    return {
      d: `M0 0 L${top - r} 0 A${r} ${r} 0 0 1 ${top} ${r} L${top} ${v - r} A${r} ${r} 0 0 0 ${top + r} ${v} L${top + bottom} ${v}`,
      ends: [{ x: 0, y: 0, vertical: false }, { x: top + bottom, y: v, vertical: false }],
    };
  }
  const len = n(p.length, 60);
  return { d: `M0 0 L${len} 0`, ends: [{ x: 0, y: 0, vertical: false }, { x: len, y: 0, vertical: false }] };
}

export function Pipe({ pipe }: { pipe: CanvasPipeDto }) {
  const base = (pipe.width > 0 ? pipe.width : 10) * 1.2;
  const k = base / 12; // 画板上管子外径 12，接头 5 × 19
  const { d, ends } = geometry(pipe);
  return (
    <g transform={`translate(${pipe.x} ${pipe.y + (pipe.width > 0 ? pipe.width : 10) / 2}) rotate(${pipe.rotation || 0})`}>
      {BLUE.map((c, i) => (
        <path key={i} d={d} fill="none" stroke={c} strokeWidth={(base * WIDTHS[i]).toFixed(2)} />
      ))}
      {ends.map((e, i) =>
        e.vertical ? (
          <rect key={"e" + i} x={e.x - 9.5 * k} y={e.y - 2.5 * k} width={19 * k} height={5 * k} rx={2.5 * k} fill="#D9D9D9" stroke="#727171" strokeWidth={0.8 * k} />
        ) : (
          <rect key={"e" + i} x={e.x - 2.5 * k} y={e.y - 9.5 * k} width={5 * k} height={19 * k} rx={2.5 * k} fill="#D9D9D9" stroke="#727171" strokeWidth={0.8 * k} />
        ),
      )}
    </g>
  );
}
