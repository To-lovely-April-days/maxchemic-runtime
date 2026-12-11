import { css } from "../../design/css";
import { t as tt } from "../../i18n";
import type { CanvasLayoutDto, CanvasPipeDto } from "../../api/types";
import { deviceIcon, deviceImage } from "../../app/deviceImages";

/**
 * 项目卡片上的缩略图：把项目画布上的设备和管道按原位置缩进 184 高的框里（设计稿 Helm-Projects 的缩略图）。
 * 设备用设备图；没有图的类型画一个带图标的圆角框。管道照设计稿画成一层层的浅蓝管子 + 两头的接头。
 */

// 设计稿缩略图里管子的一层层颜色（外深内浅），宽度按管径的比例
const LAYERS: [string, number][] = [
  ["#6D7679", 1.2], ["#62808A", 1.08], ["#588A9A", 0.96], ["#4D94AA", 0.84], ["#439EBB", 0.72],
  ["#38A8CB", 0.576], ["#30B0D8", 0.432], ["#28B7E4", 0.288], ["#22BEEE", 0.144],
];

type Box = { x0: number; y0: number; x1: number; y1: number };

/** 管道 → 折线的点（未旋转）和旋转中心。 */
function pipeGeometry(p: CanvasPipeDto) {
  const w = p.width > 0 ? p.width : 10;
  const cy = p.y + w / 2;
  let pts: [number, number][];
  if (p.type === "Elbow") {
    const h = p.horizontalLength ?? p.length ?? 60;
    const v = p.verticalLength ?? 60;
    pts = [[p.x, cy], [p.x + h, cy], [p.x + h, cy + v]];
  } else if (p.type === "Tee") {
    // 三通：主管走到中间，下去画支管再回来，接着把主管画完（一条折线画出来）
    const l = p.length ?? 120;
    const v = p.verticalLength ?? 60;
    pts = [[p.x, cy], [p.x + l / 2, cy], [p.x + l / 2, cy + v], [p.x + l / 2, cy], [p.x + l, cy]];
  } else if (p.type === "ZShape") {
    const a = p.topHorizontalLength ?? 40;
    const v = p.verticalLength ?? 40;
    const b = p.bottomHorizontalLength ?? 40;
    pts = [[p.x, cy], [p.x + a, cy], [p.x + a, cy + v], [p.x + a + b, cy + v]];
  } else {
    const l = p.length ?? 60;
    pts = [[p.x, cy], [p.x + l, cy]];
  }
  const xs = pts.map((q) => q[0]);
  const ys = pts.map((q) => q[1]);
  const cx = (Math.min(...xs) + Math.max(...xs)) / 2;
  const cyy = (Math.min(...ys) + Math.max(...ys)) / 2;
  const rad = ((p.rotation || 0) * Math.PI) / 180;
  const rot = (q: [number, number]): [number, number] =>
    rad ? [cx + (q[0] - cx) * Math.cos(rad) - (q[1] - cyy) * Math.sin(rad), cyy + (q[0] - cx) * Math.sin(rad) + (q[1] - cyy) * Math.cos(rad)] : q;
  return { w, pts: pts.map(rot) };
}

function bounds(c: CanvasLayoutDto): Box | null {
  let b: Box | null = null;
  const add = (x0: number, y0: number, x1: number, y1: number) => {
    b = b ? { x0: Math.min(b.x0, x0), y0: Math.min(b.y0, y0), x1: Math.max(b.x1, x1), y1: Math.max(b.y1, y1) } : { x0, y0, x1, y1 };
  };
  for (const d of c.devices) add(d.x, d.y, d.x + d.width, d.y + d.height);
  for (const p of c.pipes) {
    const { w, pts } = pipeGeometry(p);
    for (const [x, y] of pts) add(x - w, y - w, x + w, y + w);
  }
  return b;
}

export function Thumb({ canvas }: { canvas: CanvasLayoutDto }) {
  const b = bounds(canvas);
  if (!b) {
    return (
      <div style={css("width: 100%; height: 184px; background: #fff; display: flex; align-items: center; justify-content: center; background-image: linear-gradient(#F0F1F4 1px, transparent 1px), linear-gradient(90deg, #F0F1F4 1px, transparent 1px); background-size: 24px 24px")}>
        <span style={css("font-size: 12px; color: var(--faint)")}>{tt("还没放设备")}</span>
      </div>
    );
  }
  // 四周留一点白，和设计稿的缩略图差不多
  const bw = b.x1 - b.x0, bh = b.y1 - b.y0;
  const pad = Math.max(bw, bh * 1.8) * 0.08 + 10;
  const vb = `${b.x0 - pad} ${b.y0 - pad} ${bw + pad * 2} ${bh + pad * 2}`;

  return (
    <div style={css("position: relative; width: 100%; height: 184px; overflow: hidden; background: #fff")}>
      <svg width="100%" height="100%" viewBox={vb} preserveAspectRatio="xMidYMid meet" aria-hidden="true" style={css("display: block")}>
        {canvas.pipes.map((p) => {
          const { w, pts } = pipeGeometry(p);
          const d = "M" + pts.map((q) => `${q[0].toFixed(1)} ${q[1].toFixed(1)}`).join(" L");
          const s = w / 10; // 设计稿接头按 10 粗的管子画
          const end = (q: [number, number], prev: [number, number]) => {
            const horiz = Math.abs(q[1] - prev[1]) < Math.abs(q[0] - prev[0]);
            return horiz
              ? <rect x={q[0] - 2.5 * s} y={q[1] - 9.5 * s} width={5 * s} height={19 * s} rx={2.5 * s} fill="#D9D9D9" stroke="#727171" strokeWidth={0.8 * s} />
              : <rect x={q[0] - 9.5 * s} y={q[1] - 2.5 * s} width={19 * s} height={5 * s} rx={2.5 * s} fill="#D9D9D9" stroke="#727171" strokeWidth={0.8 * s} />;
          };
          return (
            <g key={p.id}>
              {LAYERS.map(([c, k]) => (
                <path key={c} d={d} fill="none" stroke={c} strokeWidth={(w * k).toFixed(2)} strokeLinejoin="round" />
              ))}
              {end(pts[0], pts[1])}
              {end(pts[pts.length - 1], pts[pts.length - 2])}
            </g>
          );
        })}
        {canvas.devices.map((d) => {
          const img = deviceImage(d.typeName);
          if (img) return <image key={d.id} href={img} x={d.x} y={d.y} width={d.width} height={d.height} preserveAspectRatio="xMidYMid meet" />;
          const m = Math.min(d.width, d.height);
          return (
            <g key={d.id}>
              <rect x={d.x} y={d.y} width={d.width} height={d.height} rx={Math.min(16, m * 0.14)} fill="#F7F8FA" stroke="#DADDE3" strokeWidth={Math.max(1, m * 0.012)} />
              <foreignObject x={d.x} y={d.y} width={d.width} height={d.height}>
                <div style={{ width: "100%", height: "100%", display: "flex", alignItems: "center", justifyContent: "center" }}>
                  <span className="ms line" aria-hidden="true" style={{ fontSize: Math.round(m * 0.4) + "px", color: "#9AA1AC" }}>{deviceIcon(d.category)}</span>
                </div>
              </foreignObject>
            </g>
          );
        })}
      </svg>
    </div>
  );
}
