import { useEffect, useMemo, useRef, useState, type MutableRefObject, type ReactNode } from "react";
import { css } from "../../design/css";
import { t as tt } from "../../i18n";
import type { CanvasDeviceDto, CanvasPipeDto, DeviceDto, TagDto } from "../../api/types";
import { useLive, useRuntimeLost, useTagSubscription } from "../../api/live";
import { displayOf, moveDevice, updatePipe, type Canvas, type PipeKind } from "../../canvas/archive";
import { DeviceNode, type NodeMode } from "./DeviceNode";
import { allTagsOf } from "./panel/common";
import { CurvePop } from "./panel/CurvePop";
import { Pipe, geometry, pipeExtent, pipeOrigin, pipeThickness, pipeTransform } from "./Pipe";
import { DND_DEVICE, DND_PIPE, pipeKind, snap, viewDevice, viewPipe, type Sel } from "./model";

/** 读数挂在设备下面，缩放时给它们留的高度（像素，不跟着缩放）。 */
const READING_ROOM = 130;
const PAD = 24;
/** 读数比设备宽，左右各留一点（像素）。 */
const SIDE = 80;
const MIN_FIT = 0.95;
/** 内容四周多留的画布空间（画布坐标），往边上拖放时有地方放 */
const MARGIN = 40;
/** 空画布按这么大来摆 */
const EMPTY = { x0: 0, y0: 0, w: 1000, h: 560 };

type Bounds = { x0: number; y0: number; w: number; h: number };

export type StageHandle = { center(): { x: number; y: number } };
export type DeviceDrop = { typeName: string; name: string; category: string };

type Drag = {
  kind: "device" | "pipe" | "length"; id: string; startX: number; startY: number; base: Canvas;
  x0: number; y0: number; moved: boolean;
};

/**
 * 画布本体（画板里的 .board）：按面板大小把画布坐标缩放到正好放下（保持比例），设备和管道照位置画，
 * 读数字号不跟着缩放。缩放按钮在「适应窗口」的基础上放大缩小。
 * 编辑：点选、拖动设备和管道（拖的过程中画布范围不变，松手算一步撤销）、拖直管末端改长度、从设备库 / 管道卡片拖进来放下。
 * 鼠标位置换算成画布坐标：(屏幕坐标 − 画布左上角) ÷ 缩放 + 画布范围的起点。
 */
export function Stage({ canvas, fitKey, zoom, setZoom, sel, onSelect, onDrag, onDragEnd, onDropDevice, onDropPipe, onRename, onOpenPanel, liveOn, handle, overlay, readOnly, badges, minFit = MIN_FIT, dim, background }: {
  canvas: Canvas; zoom: number; setZoom: (z: number) => void;
  /** 变了就按内容重新算画布范围（「适应窗口」） */
  fitKey: number;
  sel: Sel; onSelect: (s: Sel) => void;
  /** 拖动中的画布（不进撤销）；松手时 onDragEnd 再记一步 */
  onDrag: (next: Canvas) => void; onDragEnd: () => void;
  onDropDevice: (t: DeviceDrop, x: number, y: number) => void; onDropPipe: (kind: PipeKind, x: number, y: number) => void;
  onRename: (id: string, name: string) => string | null;
  /** 双击设备画：打开设备面板 */
  onOpenPanel: (id: string) => void;
  /** 这个项目正部署着：Runtime 里有的设备显示读数 */
  liveOn: boolean;
  handle: MutableRefObject<StageHandle | null>;
  overlay: ReactNode;
  /** 只看（大屏）：不显示缩放按钮；外面再盖 pointer-events: none，点不了、拖不了 */
  readOnly?: boolean;
  /** 设备左上角的小标（联锁页：这台设备参与的联锁编号） */
  badges?: (deviceId: string) => ReactNode;
  /** 最小缩放（编辑时不缩得太小，宁可滚动；缩略图可以小一些） */
  minFit?: number;
  /** 设备和管道淡一些（联锁页：画布只当底图，上面的编号小牌不淡） */
  dim?: number;
  /** 底色（联锁页是白的） */
  background?: string;
}) {
  const ref = useRef<HTMLDivElement>(null);
  const scrollRef = useRef<HTMLDivElement>(null);
  const innerRef = useRef<HTMLDivElement>(null);
  const [box, setBox] = useState({ w: 0, h: 0 });
  const [frozen, setFrozen] = useState<Bounds | null>(null);
  const [renaming, setRenaming] = useState<string | null>(null);
  const [dropping, setDropping] = useState(false);
  /** 点了哪个读数：弹它的曲线 */
  const [curve, setCurve] = useState<{ tag: string; device: string; at: DOMRect } | null>(null);
  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    const ro = new ResizeObserver(() => setBox({ w: el.clientWidth, h: el.clientHeight }));
    ro.observe(el);
    setBox({ w: el.clientWidth, h: el.clientHeight });
    return () => ro.disconnect();
  }, []);
  useEffect(() => {
    const off = () => setDropping(false);
    window.addEventListener("dragend", off);
    window.addEventListener("drop", off);
    return () => {
      window.removeEventListener("dragend", off);
      window.removeEventListener("drop", off);
    };
  }, []);

  const devicesView = useMemo(() => canvas.devices.map((d) => viewDevice(canvas, d)), [canvas]);
  const pipesView = useMemo(() => canvas.pipes.map(viewPipe), [canvas]);

  const devices = useLive((s) => s.devices);
  const byId = useMemo(() => new Map<string, DeviceDto>(devices.map((d) => [d.id, d])), [devices]);
  // 只订阅部署着、Runtime 里也有的设备
  const liveIds = useMemo(() => (liveOn ? devicesView.map((d) => d.id).filter((id) => devices.length === 0 || byId.has(id)) : []), [liveOn, devicesView, devices.length, byId]);
  useTagSubscription(liveIds);
  const tags = useLive((s) => s.tags);
  const lost = useRuntimeLost();

  // 画布里实际有东西的范围（画布宽高常常比内容大很多）；拖动时冻住，免得边拖边缩放
  const content = useMemo<Bounds>(() => {
    const boxes: number[][] = [
      ...devicesView.map((d) => [d.x, d.y, d.x + d.width, d.y + d.height]),
      ...pipesView.map((p) => pipeExtent(p)),
    ];
    if (boxes.length === 0) return EMPTY;
    const x0 = Math.min(...boxes.map((b) => b[0])), y0 = Math.min(...boxes.map((b) => b[1]));
    const x1 = Math.max(...boxes.map((b) => b[2])), y1 = Math.max(...boxes.map((b) => b[3]));
    return { x0: x0 - MARGIN, y0: y0 - MARGIN, w: x1 - x0 + 2 * MARGIN, h: y1 - y0 + 2 * MARGIN };
  }, [devicesView, pipesView]);
  // 编辑时画布范围只往大里变（往里挪东西不会让整张图跳一下）；点「适应窗口」时重新按内容算
  const sticky = useRef<{ key: number; b: Bounds | null }>({ key: fitKey, b: null });
  if (sticky.current.key !== fitKey) sticky.current = { key: fitKey, b: null };
  const prev = sticky.current.b;
  const grown: Bounds = !prev ? content : (() => {
    const x0 = Math.min(prev.x0, content.x0), y0 = Math.min(prev.y0, content.y0);
    const x1 = Math.max(prev.x0 + prev.w, content.x0 + content.w), y1 = Math.max(prev.y0 + prev.h, content.y0 + content.h);
    return { x0, y0, w: x1 - x0, h: y1 - y0 };
  })();
  if (!frozen) sticky.current.b = grown;
  const bounds = frozen ?? grown;

  // 读数默认挂在设备下面；下面紧挨着另一台设备（放不下读数）时挂到设备上面，免得压在别的设备上
  const placeWith = (scale: number) => {
    const out: Record<string, "below" | "above"> = {};
    for (const d of devicesView) {
      const bottom = (d.y + d.height) * scale;
      const blocked = (fromY: number, toY: number) => devicesView.some((o) => o !== d
        && o.x * scale < (d.x + d.width) * scale + 40 && (o.x + o.width) * scale > d.x * scale - 40
        && o.y * scale + o.height * scale > fromY && o.y * scale < toY);
      out[d.id] = blocked(bottom + 1, bottom + READING_ROOM) && !blocked(d.y * scale - READING_ROOM, d.y * scale - 1) ? "above" : "below";
    }
    return out;
  };
  // 读数的字不跟着缩小：窗口太窄时不再往小里缩（读数会叠在一起），画布改成可以滚动
  const fitWith = (top: number) => (box.w > 0 ? Math.max(minFit, Math.min((box.w - 2 * PAD - 2 * SIDE) / bounds.w, (box.h - 2 * PAD - READING_ROOM - top) / bounds.h, 1.6)) : 0);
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
  const room = (d: CanvasDeviceDto) => {
    const cx = d.x + d.width / 2;
    let best = Infinity;
    for (const o of devicesView) {
      if (o === d || place[o.id] !== place[d.id]) continue;
      const sameBand = o.y < d.y + d.height && o.y + o.height > d.y;
      if (sameBand) best = Math.min(best, Math.abs(o.x + o.width / 2 - cx) * s);
    }
    return best;
  };

  const tagsOf = (id: string): TagDto[] => allTagsOf(id, tags, byId.get(id));
  const modeOf = (id: string): NodeMode => (!liveOn ? "plain" : devices.length === 0 || byId.has(id) ? "live" : "new");

  // ---- 坐标换算（拖动用的值放 ref：拖动中的 window 事件拿到的总是最新的） ----
  const geo = useRef({ s, ox, oy, bounds });
  geo.current = { s, ox, oy, bounds };
  const toCanvas = (clientX: number, clientY: number) => {
    const el = innerRef.current;
    const g = geo.current;
    if (!el) return { x: 0, y: 0 };
    const r = el.getBoundingClientRect();
    return { x: (clientX - r.left - g.ox) / g.s + g.bounds.x0, y: (clientY - r.top - g.oy) / g.s + g.bounds.y0 };
  };
  handle.current = {
    center: () => {
      const el = scrollRef.current;
      if (!el) return { x: 0, y: 0 };
      const r = el.getBoundingClientRect();
      return toCanvas(r.left + r.width / 2, r.top + r.height / 2);
    },
  };

  // ---- 拖动 ----
  const cb = useRef({ onDrag, onDragEnd, pipesView });
  cb.current = { onDrag, onDragEnd, pipesView };
  const drag = useRef<Drag | null>(null);

  useEffect(() => {
    const move = (e: PointerEvent) => {
      const d = drag.current;
      if (!d) return;
      if (!d.moved) {
        if (Math.hypot(e.clientX - d.startX, e.clientY - d.startY) < 3) return;
        d.moved = true;
        setFrozen(geo.current.bounds);
      }
      const k = geo.current.s;
      const dx = (e.clientX - d.startX) / k, dy = (e.clientY - d.startY) / k;
      if (d.kind === "device") cb.current.onDrag(moveDevice(d.base, d.id, snap(d.x0 + dx, e.altKey), snap(d.y0 + dy, e.altKey)));
      else if (d.kind === "pipe") cb.current.onDrag(updatePipe(d.base, d.id, { X: snap(d.x0 + dx, e.altKey), Y: snap(d.y0 + dy, e.altKey) }));
      else {
        // 直管末端：把鼠标位置投到管子方向上，得到新长度
        const p = d.base.pipes.find((x) => x.PipeId === d.id);
        if (!p) return;
        const o = pipeOrigin(viewPipe(p));
        const pt = toCanvas(e.clientX, e.clientY);
        const r = (o.deg * Math.PI) / 180;
        const along = (pt.x - o.x) * Math.cos(r) + (pt.y - o.y) * Math.sin(r);
        cb.current.onDrag(updatePipe(d.base, d.id, { PipeLength: Math.max(20, snap(along, e.altKey)) }));
      }
    };
    const up = () => {
      const d = drag.current;
      if (!d) return;
      drag.current = null;
      if (d.moved) {
        cb.current.onDragEnd();
        setFrozen(null);
      }
    };
    window.addEventListener("pointermove", move);
    window.addEventListener("pointerup", up);
    window.addEventListener("pointercancel", up);
    return () => {
      window.removeEventListener("pointermove", move);
      window.removeEventListener("pointerup", up);
      window.removeEventListener("pointercancel", up);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const begin = (e: React.PointerEvent, kind: Drag["kind"], id: string) => {
    if (e.button !== 0) return;
    e.stopPropagation();
    onSelect({ kind: kind === "device" ? "device" : "pipe", id });
    if (renaming && renaming !== id) setRenaming(null);
    let x0 = 0, y0 = 0;
    if (kind === "device") {
      const d = devicesView.find((x) => x.id === id);
      x0 = d?.x ?? 0;
      y0 = d?.y ?? 0;
    } else {
      const p = pipesView.find((x) => x.id === id);
      x0 = p?.x ?? 0;
      y0 = p?.y ?? 0;
    }
    drag.current = { kind, id, startX: e.clientX, startY: e.clientY, base: canvas, x0, y0, moved: false };
  };

  // ---- 从设备库 / 管道卡片拖进来 ----
  const accepts = (e: React.DragEvent) => e.dataTransfer.types.includes(DND_DEVICE) || e.dataTransfer.types.includes(DND_PIPE);
  const onDragOver = (e: React.DragEvent) => {
    if (!accepts(e)) return;
    e.preventDefault();
    e.dataTransfer.dropEffect = "copy";
    if (!dropping) setDropping(true);
  };
  const onDrop = (e: React.DragEvent) => {
    setDropping(false);
    if (!accepts(e)) return;
    e.preventDefault();
    const pt = toCanvas(e.clientX, e.clientY);
    const dev = e.dataTransfer.getData(DND_DEVICE);
    if (dev) {
      try {
        onDropDevice(JSON.parse(dev) as DeviceDrop, pt.x, pt.y);
      } catch { /* 不是从设备库拖来的 */ }
      return;
    }
    const kind = e.dataTransfer.getData(DND_PIPE);
    if (kind === "Straight" || kind === "Elbow" || kind === "ZShape") onDropPipe(kind, pt.x, pt.y);
  };

  const selPipe = sel?.kind === "pipe" ? pipesView.find((p) => p.id === sel.id) : undefined;
  const empty = devicesView.length === 0 && pipesView.length === 0;

  return (
    <div className="board" ref={ref} style={{ userSelect: "none", ...(background ? { background, boxShadow: "none" } : {}), ...(dropping ? css("box-shadow: inset 0 0 0 1.5px var(--ind-line)") : {}) }}
      onDragOver={onDragOver} onDragLeave={(e) => { if (e.currentTarget === e.target) setDropping(false); }} onDrop={onDrop}>
      <div ref={scrollRef} style={css("position: absolute; inset: 0; overflow: auto; display: flex")}
        onPointerDown={(e) => { if (e.button === 0) { onSelect(null); setRenaming(null); } }}>
        {fit > 0 ? (
          <div style={{ position: "relative", flex: "none", margin: "auto", width: stageW, height: stageH, padding: PAD, boxSizing: "content-box" }}>
            <div ref={innerRef} style={{ position: "relative", width: stageW, height: stageH }}>
              <svg width={bounds.w * s} height={bounds.h * s} viewBox={`${bounds.x0} ${bounds.y0} ${bounds.w} ${bounds.h}`} style={{ ...css("position: absolute; overflow: visible; pointer-events: none"), left: ox, top: oy, opacity: dim }} aria-hidden="true">
                {pipesView.map((p) => (
                  <PipeItem key={p.id} p={p} s={s} selected={sel?.kind === "pipe" && sel.id === p.id} onPointerDown={(e) => begin(e, "pipe", p.id)} />
                ))}
                {selPipe && pipeKind(selPipe) === "Straight" ? (
                  <g transform={pipeTransform(selPipe)}>
                    <circle cx={selPipe.length ?? 60} cy={0} r={6 / s} fill="#fff" style={{ stroke: "var(--ind)", strokeWidth: 1.5 / s, cursor: "ew-resize", pointerEvents: "all" }}
                      onPointerDown={(e) => begin(e, "length", selPipe.id)}>
                      <title>{tt("拖这里改长度")}</title>
                    </circle>
                  </g>
                ) : null}
              </svg>

              <div style={{ position: "absolute", inset: 0, opacity: dim }}>
              {devicesView.map((d) => (
                <DeviceNode key={d.id} d={d} x={ox + (d.x - bounds.x0) * s} y={oy + (d.y - bounds.y0) * s} place={place[d.id]} room={room(d)} w={d.width * s} h={d.height * s}
                  live={byId.get(d.id)} mode={modeOf(d.id)} tags={liveOn ? tagsOf(d.id) : []} lost={lost} display={displayOf(canvas, d.id)}
                  onOpenPanel={() => { setRenaming(null); onOpenPanel(d.id); }}
                  onPick={modeOf(d.id) === "live" ? (tag, at) => setCurve({ tag: tag.tag, device: d.name, at }) : undefined}
                  selected={sel?.kind === "device" && sel.id === d.id}
                  onPointerDown={(e) => begin(e, "device", d.id)}
                  renaming={renaming === d.id}
                  onStartRename={() => { onSelect({ kind: "device", id: d.id }); setRenaming(d.id); }}
                  onCancelRename={() => setRenaming(null)}
                  onRename={(name) => {
                    const err = onRename(d.id, name);
                    if (!err) setRenaming(null);
                    return err;
                  }} />
              ))}
              </div>
              {/* 编号小牌放在最上面，不跟着设备淡 */}
              {badges ? devicesView.map((d) => {
                const b = badges(d.id);
                return b ? <div key={"b" + d.id} style={{ position: "absolute", left: ox + (d.x - bounds.x0) * s - 10, top: oy + (d.y - bounds.y0) * s - 10, zIndex: 3, display: "flex", gap: 3 }}>{b}</div> : null;
              }) : null}
            </div>
          </div>
        ) : null}
      </div>
      {empty ? (
        <span style={css("position: absolute; font-size: 13px; color: var(--faint); pointer-events: none")}>{tt("把左边的设备拖到这里")}</span>
      ) : null}{" "}
      {overlay}{" "}
      {curve ? <CurvePop key={curve.tag} tag={curve.tag} device={curve.device} at={curve.at} onClose={() => setCurve(null)} /> : null}
      {readOnly ? null : <div onPointerDown={(e) => e.stopPropagation()} style={css("position: absolute; right: 14px; bottom: 14px; display: flex; align-items: center; gap: 8px; padding: 4px; border-radius: 99px; background: #fff; box-shadow: 0 0 0 1px var(--line); z-index: 3")}>
        <button type="button" className="round line" style={css("width: 32px; height: 32px")} title={tt("缩小")} aria-label={tt("缩小")} disabled={zoom <= 0.4} onClick={() => setZoom(Math.max(0.4, Math.round((zoom - 0.1) * 10) / 10))}>
          <span className="ms " aria-hidden="true" style={css("font-size: 18px;")}>{"remove"}</span>
        </button>{" "}
        <span className="mono" style={css("font-size: 12px; font-weight: 600; width: 42px; text-align: center")} title={tt("相对「适应窗口」的大小")}>{`${Math.round(zoom * 100)}%`}</span>{" "}
        <button type="button" className="round line" style={css("width: 32px; height: 32px")} title={tt("放大")} aria-label={tt("放大")} disabled={zoom >= 3} onClick={() => setZoom(Math.min(3, Math.round((zoom + 0.1) * 10) / 10))}>
          <span className="ms " aria-hidden="true" style={css("font-size: 18px;")}>{"add"}</span>
        </button>
      </div>}
    </div>
  );
}

/** 一段可以点选、拖动的管道：选中时外面一圈 1.5px 靛蓝；点的范围比管子本身宽一点，好点中。 */
function PipeItem({ p, s, selected, onPointerDown }: { p: CanvasPipeDto; s: number; selected: boolean; onPointerDown: (e: React.PointerEvent) => void }) {
  const { d } = geometry(p);
  const base = pipeThickness(p);
  return (
    <g data-pipe={p.id}>
      {selected ? <path d={d} transform={pipeTransform(p)} fill="none" style={{ stroke: "var(--ind)", strokeWidth: base + 3 / s }} /> : null}
      <Pipe pipe={p} />
      <path d={d} transform={pipeTransform(p)} fill="none" stroke="transparent" strokeWidth={Math.max(base, 16 / s)} style={{ pointerEvents: "stroke", cursor: "move" }} onPointerDown={onPointerDown} />
    </g>
  );
}
