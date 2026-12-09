import { useEffect, useMemo, useRef, useState } from "react";
import { css } from "../../design/css";
import { t as tt } from "../../i18n";
import type { CanvasLayoutDto, DeviceDto, TagDto } from "../../api/types";
import { useLive, useRuntimeLost, useTagSubscription } from "../../api/live";
import { DeviceNode, visibleTags } from "./DeviceNode";
import { Pipe } from "./Pipe";

/** 读数挂在设备下面，缩放时给它们留的高度（像素，不跟着缩放）。 */
const READING_ROOM = 130;
const PAD = 24;
/** 读数比设备宽，左右各留一点（像素）。 */
const SIDE = 80;
const MIN_FIT = 0.95;

/**
 * 画布本体（画板里的 .board）：按面板大小把画布坐标缩放到正好放下（保持比例），设备和管道照位置画，
 * 读数字号不跟着缩放。缩放按钮在「适应窗口」的基础上放大缩小。
 */
export function Stage({ layout, zoom, setZoom }: { layout: CanvasLayoutDto; zoom: number; setZoom: (z: number) => void }) {
  const ref = useRef<HTMLDivElement>(null);
  const [box, setBox] = useState({ w: 0, h: 0 });
  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    const ro = new ResizeObserver(() => setBox({ w: el.clientWidth, h: el.clientHeight }));
    ro.observe(el);
    setBox({ w: el.clientWidth, h: el.clientHeight });
    return () => ro.disconnect();
  }, []);

  const deviceIds = useMemo(() => layout.devices.map((d) => d.id), [layout]);
  useTagSubscription(deviceIds);
  const devices = useLive((s) => s.devices);
  const tags = useLive((s) => s.tags);
  const lost = useRuntimeLost();

  // 画布里实际有东西的范围（画布宽高常常比内容大很多）
  const bounds = useMemo(() => {
    // 以设备为主；没有设备时用管道起点 ± 长度
    const boxes = layout.devices.length
      ? layout.devices.map((d) => [d.x, d.y, d.x + d.width, d.y + d.height])
      : layout.pipes.map((p) => {
          const len = p.length ?? (p.horizontalLength ?? 0) + (p.verticalLength ?? 0) + (p.topHorizontalLength ?? 0) + (p.bottomHorizontalLength ?? 0);
          return [p.x - len, p.y - len, p.x + len, p.y + len];
        });
    if (boxes.length === 0) return { x0: 0, y0: 0, w: layout.width || 1, h: layout.height || 1 };
    const x0 = Math.min(...boxes.map((b) => b[0])), y0 = Math.min(...boxes.map((b) => b[1]));
    const x1 = Math.max(...boxes.map((b) => b[2])), y1 = Math.max(...boxes.map((b) => b[3]));
    return { x0: x0 - 30, y0: y0 - 30, w: x1 - x0 + 60, h: y1 - y0 + 30 };
  }, [layout]);

  // 读数默认挂在设备下面；下面紧挨着另一台设备（放不下读数）时挂到设备上面，免得压在别的设备上
  const placeWith = (scale: number) => {
    const out: Record<string, "below" | "above"> = {};
    for (const d of layout.devices) {
      const bottom = (d.y + d.height) * scale;
      const blocked = (fromY: number, toY: number) => layout.devices.some((o) => o !== d
        && o.x * scale < (d.x + d.width) * scale + 40 && (o.x + o.width) * scale > d.x * scale - 40
        && o.y * scale + o.height * scale > fromY && o.y * scale < toY);
      out[d.id] = blocked(bottom + 1, bottom + READING_ROOM) && !blocked(d.y * scale - READING_ROOM, d.y * scale - 1) ? "above" : "below";
    }
    return out;
  };
  // 读数的字不跟着缩小：窗口太窄时不再往小里缩（读数会叠在一起），画布改成可以滚动
  const fitWith = (top: number) => (box.w > 0 ? Math.max(MIN_FIT, Math.min((box.w - 2 * PAD - 2 * SIDE) / bounds.w, (box.h - 2 * PAD - READING_ROOM - top) / bounds.h, 1.6)) : 0);
  let fit = fitWith(0);
  let place = placeWith(Math.max(0.1, fit * zoom));
  const topRoom = Object.values(place).includes("above") ? READING_ROOM : 0;
  if (topRoom) {
    fit = fitWith(topRoom);
    place = placeWith(Math.max(0.1, fit * zoom));
  }
  const s = Math.max(0.1, fit * zoom);
  const stageW = bounds.w * s + 2 * SIDE;
  const stageH = bounds.h * s + READING_ROOM + topRoom;
  const ox = SIDE, oy = topRoom;
  // 左右离最近的设备有多远（像素，按中心算），读数排得太宽会和旁边的读数叠在一起
  const room = (id: string) => {
    const d = layout.devices.find((x) => x.id === id)!;
    const cx = d.x + d.width / 2;
    let best = Infinity;
    for (const o of layout.devices) {
      if (o === d || place[o.id] !== place[d.id]) continue;
      const sameBand = o.y < d.y + d.height && o.y + o.height > d.y;
      if (sameBand) best = Math.min(best, Math.abs(o.x + o.width / 2 - cx) * s);
    }
    return best;
  };

  const byId = useMemo(() => new Map<string, DeviceDto>(devices.map((d) => [d.id, d])), [devices]);
  const tagsOf = (id: string): TagDto[] => {
    const dev = byId.get(id);
    const names = dev ? dev.tags.map((t) => t.tag) : Object.keys(tags).filter((k) => k.startsWith(id + ".")).sort();
    return visibleTags(names.map((n) => tags[n] ?? dev?.tags.find((t) => t.tag === n)).filter((t): t is TagDto => !!t));
  };

  return (
    <div className="board" ref={ref}>
      <div style={css("position: absolute; inset: 0; overflow: auto; display: flex")}>
        {fit > 0 ? (
          <div style={{ position: "relative", flex: "none", margin: "auto", width: stageW, height: stageH, padding: PAD, boxSizing: "content-box" }}>
            <div style={{ position: "relative", width: stageW, height: stageH }}>
              <svg width={bounds.w * s} height={bounds.h * s} viewBox={`${bounds.x0} ${bounds.y0} ${bounds.w} ${bounds.h}`} style={{ ...css("position: absolute; overflow: visible"), left: ox, top: oy }} aria-hidden="true">
                {layout.pipes.map((p) => <Pipe key={p.id} pipe={p} />)}
              </svg>
              {layout.devices.map((d) => (
                <DeviceNode key={d.id} d={d} x={ox + (d.x - bounds.x0) * s} y={oy + (d.y - bounds.y0) * s} place={place[d.id]} room={room(d.id)} w={d.width * s} h={d.height * s}
                  live={byId.get(d.id)} known={devices.length === 0 || byId.has(d.id)} tags={tagsOf(d.id)} lost={lost} />
              ))}
            </div>
          </div>
        ) : null}
      </div>
      {layout.devices.length === 0 && layout.pipes.length === 0 ? (
        <div className="muted" style={css("position: absolute; font-size: 13px")}>{tt("这个项目的画布上还没有设备")}</div>
      ) : null}{" "}
      <button type="button" disabled title={tt("还没做")} style={css("position: absolute; right: 14px; top: 14px; height: 32px; padding: 0 12px 0 8px; display: flex; align-items: center; gap: 6px; border-radius: 99px; background: #fff; font-size: 12.5px; color: var(--text-2); box-shadow: 0 0 0 1px var(--line)")}>
        <span className="ms line" aria-hidden="true" style={css("font-size: 18px")}>{"open_in_full"}</span>
        {tt("管道")}
      </button>{" "}
      <div style={css("position: absolute; right: 14px; bottom: 14px; display: flex; align-items: center; gap: 8px; padding: 4px; border-radius: 99px; background: #fff; box-shadow: 0 0 0 1px var(--line)")}>
        <button type="button" className="round line" style={css("width: 32px; height: 32px")} title={tt("缩小")} aria-label={tt("缩小")} disabled={zoom <= 0.4} onClick={() => setZoom(Math.max(0.4, Math.round((zoom - 0.1) * 10) / 10))}>
          <span className="ms " aria-hidden="true" style={css("font-size: 18px;")}>{"remove"}</span>
        </button>{" "}
        <span className="mono" style={css("font-size: 12px; font-weight: 600; width: 42px; text-align: center")} title={tt("相对「适应窗口」的大小")}>{`${Math.round(zoom * 100)}%`}</span>{" "}
        <button type="button" className="round line" style={css("width: 32px; height: 32px")} title={tt("放大")} aria-label={tt("放大")} disabled={zoom >= 3} onClick={() => setZoom(Math.min(3, Math.round((zoom + 0.1) * 10) / 10))}>
          <span className="ms " aria-hidden="true" style={css("font-size: 18px;")}>{"add"}</span>
        </button>
      </div>
    </div>
  );
}
