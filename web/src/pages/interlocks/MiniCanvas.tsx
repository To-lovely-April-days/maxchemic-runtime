import { useMemo, type ReactNode } from "react";
import { css } from "../../design/css";
import type { Canvas } from "../../canvas/archive";
import { deviceIcon, deviceImage } from "../../app/deviceImages";
import { Pipe, pipeExtent } from "../canvas/Pipe";
import { viewDevice, viewPipe } from "../canvas/model";

/**
 * 联锁页左上的小画布（画板 Helm-Interlock「画布只标编号」）：整张工艺画布按框的大小缩进来，设备和管道淡一些，
 * 每台设备左上角是它参与的联锁编号小牌（不淡）。不画读数（字不跟着缩，挤在一起反而看不清）；
 * 名字放得下才写，放不下的鼠标移上去看。
 */
const PAD = 22;
const NAME_H = 16;

export function MiniCanvas({ canvas, width, height, badges }: { canvas: Canvas; width: number; height: number; badges: (deviceId: string) => ReactNode }) {
  const devices = useMemo(() => canvas.devices.map((d) => viewDevice(canvas, d)), [canvas]);
  const pipes = useMemo(() => canvas.pipes.map(viewPipe), [canvas]);
  const boxes = [...devices.map((d) => [d.x, d.y, d.x + d.width, d.y + d.height] as const), ...pipes.map((p) => pipeExtent(p))];
  if (!boxes.length) return null;
  const x0 = Math.min(...boxes.map((b) => b[0])), y0 = Math.min(...boxes.map((b) => b[1]));
  const x1 = Math.max(...boxes.map((b) => b[2])), y1 = Math.max(...boxes.map((b) => b[3]));
  const bw = Math.max(1, x1 - x0), bh = Math.max(1, y1 - y0);
  const s = Math.min((width - 2 * PAD) / bw, (height - 2 * PAD - NAME_H) / bh, 1);
  const ox = (width - bw * s) / 2, oy = (height - NAME_H - bh * s) / 2;
  const X = (x: number) => ox + (x - x0) * s;
  const Y = (y: number) => oy + (y - y0) * s;

  // 名字：从上往下、从左往右排，和已经写了的叠上就不写
  const placed: [number, number, number, number][] = [];
  const nameOf = new Map<string, boolean>();
  [...devices].sort((a, b) => a.y - b.y || a.x - b.x).forEach((d) => {
    const w = Math.min(160, d.name.length * 11 + 4);
    const cx = X(d.x + d.width / 2), top = Y(d.y + d.height) + 3;
    const r: [number, number, number, number] = [cx - w / 2, top, cx + w / 2, top + NAME_H - 2];
    const hits = placed.some((p) => r[0] < p[2] && r[2] > p[0] && r[1] < p[3] && r[3] > p[1])
      || devices.some((o) => o !== d && r[0] < X(o.x + o.width) && r[2] > X(o.x) && r[1] < Y(o.y + o.height) && r[3] > Y(o.y));
    nameOf.set(d.id, !hits && r[0] >= 0 && r[2] <= width && r[3] <= height);
    if (!hits) placed.push(r);
  });

  return (
    <div style={css(`position: relative; width: ${width}px; height: ${height}px`)}>
      <div style={css("position: absolute; inset: 0; opacity: .55")}>
        <svg width={width} height={height} viewBox={`${x0 - ox / s} ${y0 - oy / s} ${width / s} ${height / s}`} style={css("position: absolute; left: 0; top: 0")} aria-hidden="true">
          {pipes.map((p) => <Pipe key={p.id} pipe={p} />)}
        </svg>
        {devices.map((d) => {
          const img = deviceImage(d.typeName);
          return (
            <div key={d.id} title={d.name} style={css(`position: absolute; left: ${X(d.x)}px; top: ${Y(d.y)}px; width: ${d.width * s}px; height: ${d.height * s}px; display: flex; align-items: center; justify-content: center`)}>
              {img ? <img src={img} alt="" style={css("width: 100%; height: 100%; object-fit: contain; display: block")} />
                : <span className="ms line" aria-hidden="true" style={css(`font-size: ${Math.max(14, Math.min(d.width, d.height) * s * 0.6)}px; color: var(--slate)`)}>{deviceIcon(d.category)}</span>}
            </div>
          );
        })}
        {devices.map((d) => nameOf.get(d.id) ? (
          <div key={"n" + d.id} style={css(`position: absolute; left: ${X(d.x + d.width / 2)}px; top: ${Y(d.y + d.height) + 3}px; transform: translateX(-50%); font-size: 11px; color: #8A909B; white-space: nowrap; max-width: 160px; overflow: hidden; text-overflow: ellipsis`)}>{d.name}</div>
        ) : null)}
      </div>
      {devices.map((d) => {
        const b = badges(d.id);
        return b ? <div key={"b" + d.id} style={css(`position: absolute; left: ${X(d.x) - 8}px; top: ${Y(d.y) - 8}px; display: flex; gap: 3px; z-index: 3`)}>{b}</div> : null;
      })}
    </div>
  );
}
