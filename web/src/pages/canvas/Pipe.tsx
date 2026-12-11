import type { CanvasPipeDto } from "../../api/types";

/**
 * 一段管道（只画，不管选中和拖动），画法照 Helm-MixCanvas 画板的管子（一层层叠的浅蓝管 + 两头的灰接头）。
 * 坐标用画布坐标（外面的 svg 用 viewBox 缩放）。
 * Straight：从 (x, y) 起、长 length 的横管，绕起点转 rotation 度；
 * Elbow / ZShape：按给的横竖长度近似画成一个弯 / 两个弯。
 * Tee 三通：一根横的主管，中间往下接一根支管。
 * flowing：画板上的「在流动」小白点。Runtime 量不到每根管子里有没有东西在流，这里的意思只是「这个项目的流程正在跑」
 * （2026-12-11 用户定：点了开始就算在流；暂停、停了、没在跑就不动）。
 */
const BLUE = ["#6D7679", "#62808A", "#588A9A", "#4D94AA", "#439EBB", "#38A8CB", "#30B0D8", "#28B7E4", "#22BEEE"];
const WIDTHS = [1, 0.9, 0.8, 0.7, 0.6, 0.48, 0.36, 0.24, 0.12];

type End = { x: number; y: number; vertical: boolean };

export function geometry(p: CanvasPipeDto): { d: string; ends: End[] } {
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
  if (p.type === "Tee") {
    const len = n(p.length, 120);
    const v = n(p.verticalLength, 60);
    return {
      d: `M0 0 L${len} 0 M${len / 2} 0 L${len / 2} ${v}`,
      ends: [{ x: 0, y: 0, vertical: false }, { x: len, y: 0, vertical: false }, { x: len / 2, y: v, vertical: true }],
    };
  }
  const len = n(p.length, 60);
  return { d: `M0 0 L${len} 0`, ends: [{ x: 0, y: 0, vertical: false }, { x: len, y: 0, vertical: false }] };
}

/** 管子画出来的粗细（画布坐标）。 */
export function pipeThickness(p: CanvasPipeDto): number {
  return (p.width > 0 ? p.width : 10) * 1.2;
}

/** 管子的局部坐标 → 画布坐标：起点在 (X, Y + 管宽 / 2)，绕起点转 RotationAngle 度。 */
export function pipeOrigin(p: CanvasPipeDto): { x: number; y: number; deg: number } {
  return { x: p.x, y: p.y + (p.width > 0 ? p.width : 10) / 2, deg: p.rotation || 0 };
}

export function pipeTransform(p: CanvasPipeDto): string {
  const o = pipeOrigin(p);
  return `translate(${o.x} ${o.y}) rotate(${o.deg})`;
}

/** 管子占的范围（画布坐标，含接头），算画布范围用。 */
export function pipeExtent(p: CanvasPipeDto): [number, number, number, number] {
  const { d } = geometry(p);
  // 路径里的点：M / L 后面两个数，A 后面 7 个数的最后两个（端点和拐角）
  const pts: [number, number][] = [[0, 0]];
  const seg = d.split(/(?=[MLA])/);
  for (const sg of seg) {
    const n = (sg.match(/-?\d+(\.\d+)?/g) ?? []).map(Number);
    if (sg[0] === "A") pts.push([n[5], n[6]]);
    else if (n.length >= 2) pts.push([n[0], n[1]]);
  }
  const o = pipeOrigin(p);
  const r = (o.deg * Math.PI) / 180;
  const cos = Math.cos(r), sin = Math.sin(r);
  const xs = pts.map(([x, y]) => o.x + x * cos - y * sin);
  const ys = pts.map(([x, y]) => o.y + x * sin + y * cos);
  const pad = pipeThickness(p);
  return [Math.min(...xs) - pad, Math.min(...ys) - pad, Math.max(...xs) + pad, Math.max(...ys) + pad];
}

export function Pipe({ pipe, flowing }: { pipe: CanvasPipeDto; flowing?: boolean }) {
  const base = pipeThickness(pipe);
  const k = base / 12; // 画板上管子外径 12，接头 5 × 19
  const { d, ends } = geometry(pipe);
  return (
    <g transform={pipeTransform(pipe)}>
      {BLUE.map((c, i) => (
        <path key={i} d={d} fill="none" stroke={c} strokeWidth={(base * WIDTHS[i]).toFixed(2)} />
      ))}
      {flowing ? (
        <>
          <path className="bub a" d={d} fill="none" stroke="#fff" strokeOpacity=".7" strokeWidth={(2.6 * k).toFixed(2)} strokeLinecap="round" strokeDasharray="0 16" />
          <path className="bub b" d={d} fill="none" stroke="#fff" strokeOpacity=".55" strokeWidth={(1.6 * k).toFixed(2)} strokeLinecap="round" strokeDasharray="0 12" strokeDashoffset="5" />
        </>
      ) : null}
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
