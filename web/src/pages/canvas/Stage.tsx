import { useEffect, useMemo, useRef, useState, type MutableRefObject, type ReactNode } from "react";
import { css } from "../../design/css";
import { StageView } from "./view";
import { cellAt, moveLine, readZones, setZones, zoneAt, zoneCells, zoneCols, zoneLabel, zoneNo, zoneRoot, zoneRows } from "../../canvas/zones";
import { t as tt } from "../../i18n";
import type { CanvasDeviceDto, CanvasPipeDto, DeviceDto, TagDto } from "../../api/types";
import { useLive, useRuntimeLost, useTagSubscription } from "../../api/live";
import { displayOf, moveDevice, updatePipe, type Canvas, type PipeKind } from "../../canvas/archive";
import { DeviceNode, type NodeMode } from "./DeviceNode";
import { CurvePop } from "./panel/CurvePop";
import { Pipe, geometry, pipeExtent, pipeOrigin, pipeThickness, pipeTransform } from "./Pipe";
import { LoopLines } from "./LoopLines";
import type { LoopView } from "../../canvas/loops";
import type { LoopLive } from "../../canvas/loopLive";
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

export type StageHandle = { center(): { x: number; y: number }; /** 现在这张图的范围（画布坐标）：新分工艺区时按它等分 */ area(): { x0: number; y0: number; w: number; h: number } };
export type DeviceDrop = { typeName: string; name: string; category: string };

type Drag = {
  /** zone：拖工艺区的一条虚线（id 是 x1、y2 这样：哪个方向的第几条） */
  kind: "device" | "pipe" | "length" | "zone"; id: string; startX: number; startY: number; base: Canvas;
  x0: number; y0: number; moved: boolean;
  /** 拖动中最新的鼠标位置（攒到下一帧一起画）和有没有按着 Alt */
  cx: number; cy: number; alt: boolean;
};

/**
 * 画布本体（画板里的 .board）：按面板大小把画布坐标缩放到正好放下（保持比例），设备和管道照位置画，
 * 读数字号不跟着缩放。缩放按钮在「适应窗口」的基础上放大缩小。
 * 编辑：点选、拖动设备和管道（拖的过程中画布范围不变，松手算一步撤销）、拖直管末端改长度、从设备库 / 管道卡片拖进来放下。
 * 鼠标位置换算成画布坐标：(屏幕坐标 − 画布左上角) ÷ 缩放 + 画布范围的起点。
 */
export function Stage({ canvas, fitKey, zoom, setZoom, sel, onSelect, onDrag, onDragEnd, onDropDevice, onDropPipe, onRename, onOpenPanel, liveOn, loadedLive = false, flowing, handle, overlay, readOnly, badges, minFit = MIN_FIT, onZoneMenu, zonePick, loops, loopLive }: {
  loopLive?: Record<string, LoopLive>;
  /** 画布上的控制回路（不传就不画） */
  loops?: LoopView[];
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
  /** 项目没部署时：Runtime 里已经有的那几台（在设备面板里调试时建出来的）照样显示读数 */
  loadedLive?: boolean;
  /** 这个项目的流程正在跑：管道画成在流（暂停、停了不画） */
  flowing?: boolean;
  handle: MutableRefObject<StageHandle | null>;
  /** 在画布空白处点右键（分了工艺区时）：第几格（不管合并）、鼠标在哪 */
  onZoneMenu?: (index: number, clientX: number, clientY: number) => void;
  /** 菜单开着的那一块，画一圈 */
  zonePick?: number | null;
  overlay: ReactNode;
  /** 只看（大屏）：不显示缩放按钮；外面再盖 pointer-events: none，点不了、拖不了 */
  readOnly?: boolean;
  /** 设备左上角的小标（联锁页：这台设备参与的联锁编号） */
  badges?: (deviceId: string) => ReactNode;
  /** 最小缩放（编辑时不缩得太小，宁可滚动；缩略图可以小一些） */
  minFit?: number;
}) {
  const ref = useRef<HTMLDivElement>(null);
  const scrollRef = useRef<HTMLDivElement>(null);
  const innerRef = useRef<HTMLDivElement>(null);
  const [box, setBox] = useState({ w: 0, h: 0 });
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
  const liveIds = useMemo(() => (liveOn ? devicesView.map((d) => d.id).filter((id) => devices.length === 0 || byId.has(id))
    : loadedLive ? devicesView.map((d) => d.id).filter((id) => byId.has(id)) : []), [liveOn, loadedLive, devicesView, devices.length, byId]);
  useTagSubscription(liveIds);
  const lost = useRuntimeLost();

  // 画布里实际有东西的范围（画布宽高常常比内容大很多）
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

  // 视图：整张图的范围、缩到多少。能编辑的画布只在这几种时候重新算：点「适应窗口」、窗口大小变了、画布从空的变成有东西。
  // 平时拖设备、加设备、读数挪到上面都不动它——设备放哪就在哪，整张图不会自己缩放、跳一下。
  // 只看不改的地方（大屏、联锁小画布）没有人拖，照旧每次按内容算。
  // 读数的字不跟着缩小：窗口太窄时不再往小里缩（读数会叠在一起），画布可以拖着看。
  const isEmpty = devicesView.length === 0 && pipesView.length === 0;
  // 窗口大小只有变得多（比如最大化 / 还原，差 12 % 以上）才重新算；页面上多出一条提示、少一行这种小变化不算，不然又是跳一下。
  const fitBox = useRef({ w: 0, h: 0, n: 0 });
  if (box.w > 0 && (fitBox.current.w === 0 || Math.abs(box.w - fitBox.current.w) / fitBox.current.w > 0.12 || Math.abs(box.h - fitBox.current.h) / Math.max(1, fitBox.current.h) > 0.12))
    fitBox.current = { w: box.w, h: box.h, n: fitBox.current.n + 1 };
  const viewKey = `${fitKey}|${fitBox.current.n}|${isEmpty ? 0 : 1}`;
  const viewRef = useRef<{ key: string; bounds: Bounds; fit: number; topRoom: number } | null>(null);
  if (box.w > 0 && (readOnly || !viewRef.current || viewRef.current.key !== viewKey)) {
    const fitWith = (top: number) => Math.max(minFit, Math.min((box.w - 2 * PAD - 2 * SIDE) / content.w, (box.h - 2 * PAD - READING_ROOM - top) / content.h, 1.6));
    let f = fitWith(0);
    const top = Object.values(placeWith(Math.max(0.1, f * zoom))).includes("above") ? READING_ROOM : 0;
    if (top) f = fitWith(top);
    viewRef.current = { key: viewKey, bounds: content, fit: f, topRoom: top };
  }
  const bounds = viewRef.current?.bounds ?? content;
  const fit = viewRef.current?.fit ?? 0;
  const topRoom = viewRef.current?.topRoom ?? 0;
  const s = Math.max(0.1, fit * zoom);
  const place = placeWith(s);
  const stageW = bounds.w * s + 2 * SIDE;
  const stageH = bounds.h * s + READING_ROOM + topRoom;

  // 拖空白的地方平移（滚轮也平移，Ctrl + 滚轮缩放）；重新「适应窗口」时回到中间
  const [pan, setPan] = useState({ x: 0, y: 0 });
  useEffect(() => { setPan({ x: 0, y: 0 }); }, [viewKey]);
  const panDrag = useRef<{ startX: number; startY: number; x0: number; y0: number } | null>(null);
  const [panning, setPanning] = useState(false);
  const [dragging, setDragging] = useState(false);
  const zoomRef = useRef(zoom);
  zoomRef.current = zoom;
  useEffect(() => {
    const el = scrollRef.current;
    if (!el || readOnly) return;
    const wheel = (e: WheelEvent) => {
      e.preventDefault();
      if (e.ctrlKey || e.metaKey) {
        const z = Math.min(3, Math.max(0.4, Math.round(zoomRef.current * (e.deltaY < 0 ? 1.1 : 1 / 1.1) * 100) / 100));
        if (z !== zoomRef.current) setZoom(z);
      } else setPan((p) => ({ x: p.x - (e.shiftKey ? e.deltaY : e.deltaX), y: p.y - (e.shiftKey ? 0 : e.deltaY) }));
    };
    el.addEventListener("wheel", wheel, { passive: false });
    return () => el.removeEventListener("wheel", wheel);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [readOnly]);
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

  const modeOf = (id: string): NodeMode => (!liveOn ? (loadedLive && byId.has(id) ? "live" : "plain") : devices.length === 0 || byId.has(id) ? "live" : "new");

  // ---- 坐标换算（拖动用的值放 ref：拖动中的 window 事件拿到的总是最新的） ----
  const panNow = useRef(pan);
  panNow.current = pan;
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
    area: () => ({ ...geo.current.bounds }),
  };

  // ---- 拖动 ----
  const cb = useRef({ onDrag, onDragEnd, pipesView });
  cb.current = { onDrag, onDragEnd, pipesView };
  const drag = useRef<Drag | null>(null);

  useEffect(() => {
    // 拖动跟着鼠标走（不是 10 格 10 格地跳），松手时再对齐到 10 格（按着 Alt 不对齐）。一帧只画一次。
    let raf = 0;
    const paint = (final: boolean) => {
      raf = 0;
      const d = drag.current;
      if (!d || !d.moved) return;
      const k = geo.current.s;
      const dx = (d.cx - d.startX) / k, dy = (d.cy - d.startY) / k;
      const at = (v: number) => (final ? snap(v, d.alt) : Math.round(v));
      if (d.kind === "zone") {
        const z = readZones(d.base);
        if (!z) return;
        const pt = toCanvas(d.cx, d.cy);
        const axis = d.id[0] === "y" ? "y" : "x";
        cb.current.onDrag(setZones(d.base, moveLine(z, axis, Number(d.id.slice(1)), at(axis === "x" ? pt.x : pt.y))));
        return;
      }
      if (d.kind === "device") cb.current.onDrag(moveDevice(d.base, d.id, at(d.x0 + dx), at(d.y0 + dy)));
      else if (d.kind === "pipe") cb.current.onDrag(updatePipe(d.base, d.id, { X: at(d.x0 + dx), Y: at(d.y0 + dy) }));
      else {
        // 直管末端：把鼠标位置投到管子方向上，得到新长度
        const p = d.base.pipes.find((x) => x.PipeId === d.id);
        if (!p) return;
        const o = pipeOrigin(viewPipe(p));
        const pt = toCanvas(d.cx, d.cy);
        const r = (o.deg * Math.PI) / 180;
        const along = (pt.x - o.x) * Math.cos(r) + (pt.y - o.y) * Math.sin(r);
        cb.current.onDrag(updatePipe(d.base, d.id, { PipeLength: Math.max(20, at(along)) }));
      }
    };
    const move = (e: PointerEvent) => {
      const pd = panDrag.current;
      if (pd) { setPan({ x: pd.x0 + e.clientX - pd.startX, y: pd.y0 + e.clientY - pd.startY }); return; }
      const d = drag.current;
      if (!d) return;
      if (!d.moved) {
        if (Math.hypot(e.clientX - d.startX, e.clientY - d.startY) < 3) return;
        d.moved = true;
        setDragging(true);
      }
      d.cx = e.clientX; d.cy = e.clientY; d.alt = e.altKey;
      if (!raf) raf = requestAnimationFrame(() => paint(false));
    };
    const up = () => {
      if (panDrag.current) { panDrag.current = null; setPanning(false); }
      const d = drag.current;
      if (!d) return;
      if (raf) { cancelAnimationFrame(raf); raf = 0; }
      if (d.moved) {
        paint(true);
        cb.current.onDragEnd();
        setDragging(false);
      }
      drag.current = null;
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
    drag.current = { kind, id, startX: e.clientX, startY: e.clientY, base: canvas, x0, y0, moved: false, cx: e.clientX, cy: e.clientY, alt: e.altKey };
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
    if (kind === "Straight" || kind === "Elbow" || kind === "ZShape" || kind === "Tee") onDropPipe(kind, pt.x, pt.y);
  };

  // 浮在画布上的小面板要知道视图变了（平移、缩放、大小、东西挪了）和是不是在拖
  const stageView = useMemo(() => ({ tick: `${pan.x},${pan.y},${s},${box.w},${box.h}`, dragging }), [pan.x, pan.y, s, box.w, box.h, dragging]);

  // ---- 工艺区：虚线和每一块的名字（设计稿 Helm-CanvasZones） ----
  // 能编辑的画布上虚线画得很长（一直到画布边，外面被裁掉）；只看的画布（能滚动）只画到这张图的范围，免得撑出滚动条
  const zones = useMemo(() => readZones(canvas), [canvas]);
  const zoneCounts = useMemo(() => {
    if (!zones) return [];
    const n = zones.names.map(() => 0);
    for (const d of devicesView) n[zoneAt(zones, d.x + d.width / 2, d.y + d.height / 2)]++;
    return n;
  }, [zones, devicesView]);
  const beginLine = (e: React.PointerEvent, id: string) => {
    if (e.button !== 0 || readOnly) return;
    e.stopPropagation();
    drag.current = { kind: "zone", id, startX: e.clientX, startY: e.clientY, base: canvas, x0: 0, y0: 0, moved: false, cx: e.clientX, cy: e.clientY, alt: e.altKey };
  };
  const SX = (x: number) => ox + (x - bounds.x0) * s, SY = (y: number) => oy + (y - bounds.y0) * s;
  const FAR = 6000;
  const zoneLayer = zones ? (
    <>
      {zonePick != null && zonePick >= 0 && zonePick < zones.names.length ? zoneCells(zones, zonePick).map((cell, _, all) => {
        // 菜单开着的那一块：单独一格的画一圈，合并过的几格只铺底色（一圈会把中间也框出来）
        const r = Math.floor(cell / zoneCols(zones)), c = cell % zoneCols(zones);
        const l = c === 0 ? -FAR : SX(zones.xs[c]), rr = c === zoneCols(zones) - 1 ? stageW + FAR : SX(zones.xs[c + 1]);
        const t = r === 0 ? -FAR : SY(zones.ys[r]), b = r === zoneRows(zones) - 1 ? stageH + FAR : SY(zones.ys[r + 1]);
        return <div key={"zp" + cell} style={{ ...css(`position: absolute; background: #F5F6F8; pointer-events: none; z-index: 0${all.length === 1 ? "; box-shadow: inset 0 0 0 1.5px var(--ind)" : ""}`), left: l, top: t, width: rr - l, height: b - t }}></div>;
      }) : null}
      {/* 虚线一段一段画：两边的格子合并成一块的那一段不画。拖哪一段都是拖整条线 */}
      {zones.xs.slice(1, -1).flatMap((x, i) => zones.ys.slice(0, -1).map((_, r) => {
        const cols = zoneCols(zones);
        if (zoneRoot(zones, r * cols + i) === zoneRoot(zones, r * cols + i + 1)) return null;
        const t = r === 0 ? (readOnly ? 0 : -FAR) : SY(zones.ys[r]), b = r === zoneRows(zones) - 1 ? (readOnly ? stageH : stageH + FAR) : SY(zones.ys[r + 1]);
        return (
          <div key={"zx" + i + "-" + r} onPointerDown={(e) => beginLine(e, "x" + (i + 1))} title={readOnly ? undefined : tt("拖这条线改两边的大小")}
            style={{ position: "absolute", left: SX(x) - 6, top: t, width: 12, height: b - t, cursor: readOnly ? undefined : "col-resize", zIndex: 0 }}>
            <div style={css("position: absolute; left: 5px; top: 0; bottom: 0; width: 0; border-left: 1.5px dashed #BFC4CC")}></div>
          </div>
        );
      }))}
      {zones.ys.slice(1, -1).flatMap((y, i) => zones.xs.slice(0, -1).map((_, c) => {
        const cols = zoneCols(zones);
        if (zoneRoot(zones, i * cols + c) === zoneRoot(zones, (i + 1) * cols + c)) return null;
        const l = c === 0 ? (readOnly ? 0 : -FAR) : SX(zones.xs[c]), rr = c === cols - 1 ? (readOnly ? stageW : stageW + FAR) : SX(zones.xs[c + 1]);
        return (
          <div key={"zy" + i + "-" + c} onPointerDown={(e) => beginLine(e, "y" + (i + 1))} title={readOnly ? undefined : tt("拖这条线改上下的大小")}
            style={{ position: "absolute", top: SY(y) - 6, left: l, height: 12, width: rr - l, cursor: readOnly ? undefined : "row-resize", zIndex: 0 }}>
            <div style={css("position: absolute; top: 5px; left: 0; right: 0; height: 0; border-top: 1.5px dashed #BFC4CC")}></div>
          </div>
        );
      }))}
      {zones.names.map((_, i) => {
        const r = Math.floor(i / zoneCols(zones)), c = i % zoneCols(zones);
        // 合并过的几格只在最靠前的那一格写；只有一块、又没起名字：不写
        if (zoneRoot(zones, i) !== i) return null;
        if (zones.names.length === 1 && !zones.names[0].trim()) return null;
        return (
          <div key={"zl" + i} style={{ ...css("position: absolute; display: inline-flex; align-items: baseline; gap: 8px; white-space: nowrap; pointer-events: none; z-index: 0"), left: SX(zones.xs[c]) + 14, top: SY(zones.ys[r]) + 12 }}>
            <span className="mono" style={css("font-size: 11px; color: var(--faint)")}>{String(zoneNo(zones, i)).padStart(2, "0")}</span>
            <span style={css("font-size: 13px; font-weight: 600; color: var(--text-2)")}>{zoneLabel(zones, i)}</span>
            <span style={css("font-size: 11.5px; color: var(--faint)")}>{tt(`${zoneCounts[i] ?? 0} 台`)}</span>
          </div>
        );
      })}
    </>
  ) : null;

  const selPipe = sel?.kind === "pipe" ? pipesView.find((p) => p.id === sel.id) : undefined;
  const empty = isEmpty;

  return (
    <div className="board" ref={ref} style={{ userSelect: "none", ...(dropping ? css("box-shadow: inset 0 0 0 1.5px var(--ind-line)") : {}) }}
      onDragOver={onDragOver} onDragLeave={(e) => { if (e.currentTarget === e.target) setDropping(false); }} onDrop={onDrop}>
      <div ref={scrollRef} style={{ ...css("position: absolute; inset: 0; display: flex"), overflow: readOnly ? "auto" : "hidden", cursor: readOnly ? undefined : panning ? "grabbing" : "grab" }}
        onContextMenu={(e) => {
          if (!zones || !onZoneMenu || readOnly) return;
          e.preventDefault();
          const p = toCanvas(e.clientX, e.clientY);
          onZoneMenu(cellAt(zones, p.x, p.y), e.clientX, e.clientY);
        }}
        onPointerDown={(e) => {
          if (e.button !== 0) return;
          onSelect(null);
          setRenaming(null);
          if (!readOnly) { panDrag.current = { startX: e.clientX, startY: e.clientY, x0: panNow.current.x, y0: panNow.current.y }; setPanning(true); }
        }}>
        {fit > 0 ? (
          <div style={{ position: "relative", flex: "none", margin: "auto", width: stageW, height: stageH, padding: PAD, boxSizing: "content-box", transform: readOnly ? undefined : `translate(${pan.x}px, ${pan.y}px)` }}>
            <div ref={innerRef} style={{ position: "relative", width: stageW, height: stageH }}>
              {zoneLayer}
              <svg width={bounds.w * s} height={bounds.h * s} viewBox={`${bounds.x0} ${bounds.y0} ${bounds.w} ${bounds.h}`} style={{ ...css("position: absolute; overflow: visible; pointer-events: none"), left: ox, top: oy }} aria-hidden="true">
                {pipesView.map((p) => (
                  <PipeItem key={p.id} p={p} s={s} flowing={!!flowing} selected={sel?.kind === "pipe" && sel.id === p.id} onPointerDown={(e) => begin(e, "pipe", p.id)} />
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
              {badges ? devicesView.map((d) => {
                const b = badges(d.id);
                return b ? <div key={"b" + d.id} style={{ position: "absolute", left: ox + (d.x - bounds.x0) * s - 10, top: oy + (d.y - bounds.y0) * s - 10, zIndex: 2, display: "flex", gap: 3 }}>{b}</div> : null;
              }) : null}
              {devicesView.map((d) => (
                <DeviceNode key={d.id} d={d} x={ox + (d.x - bounds.x0) * s} y={oy + (d.y - bounds.y0) * s} place={place[d.id]} room={room(d)} w={d.width * s} h={d.height * s}
                  live={byId.get(d.id)} mode={modeOf(d.id)} tagsOn={liveOn || modeOf(d.id) === "live"} lost={lost} display={displayOf(canvas, d.id)}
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
              {loops?.length ? (
                <LoopLines loops={loops} live={loopLive} place={place} width={stageW} height={stageH} selected={sel?.kind === "loop" ? sel.id : null}
                  rects={new Map(devicesView.map((d) => [d.id, { x: ox + (d.x - bounds.x0) * s, y: oy + (d.y - bounds.y0) * s, w: d.width * s, h: d.height * s }]))}
                  onSelect={readOnly ? undefined : (id) => { setRenaming(null); onSelect({ kind: "loop", id }); }} />
              ) : null}
            </div>
          </div>
        ) : null}
      </div>
      {empty ? (
        <span style={css("position: absolute; font-size: 13px; color: var(--faint); pointer-events: none")}>{tt("把左边的设备拖到这里")}</span>
      ) : null}{" "}
      <StageView.Provider value={stageView}>{overlay}</StageView.Provider>{" "}
      {curve ? <CurvePop key={curve.tag} tag={curve.tag} device={curve.device} at={curve.at} onClose={() => setCurve(null)} /> : null}
      {readOnly ? null : <div onPointerDown={(e) => e.stopPropagation()} style={css("position: absolute; right: 14px; bottom: 42px; display: flex; align-items: center; gap: 8px; padding: 4px; border-radius: 99px; background: #fff; box-shadow: 0 0 0 1px var(--line); z-index: 3")}>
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

/** 一段可以点选、拖动的管道：选中时外面一圈直角虚线；点的范围比管子本身宽一点，好点中。 */
function PipeItem({ p, s, selected, flowing, onPointerDown }: { p: CanvasPipeDto; s: number; selected: boolean; flowing: boolean; onPointerDown: (e: React.PointerEvent) => void }) {
  const { d } = geometry(p);
  const base = pipeThickness(p);
  return (
    <g data-pipe={p.id}>
      {selected ? (() => {
        // 选中：管子占的范围外面一圈直角虚线，和设备的选中一个样子（线宽、虚线不跟着画布缩放）
        const [x0, y0, x1, y1] = pipeExtent(p);
        const pad = 3 / s - base * 0.15;   // pipeExtent 四边各留了一个管径，收回来一点，框贴着接头
        return <rect x={x0 - pad} y={y0 - pad} width={x1 - x0 + pad * 2} height={y1 - y0 + pad * 2} rx={1 / s} fill="none"
          style={{ stroke: "var(--ind)", strokeWidth: 1.5 / s, strokeDasharray: `${5 / s} ${3 / s}`, pointerEvents: "none" }} />;
      })() : null}
      <Pipe pipe={p} flowing={flowing} />
      <path d={d} transform={pipeTransform(p)} fill="none" data-pipe={p.id} stroke="transparent" strokeWidth={Math.max(base, 16 / s)} style={{ pointerEvents: "stroke", cursor: "move" }} onPointerDown={onPointerDown} />
    </g>
  );
}
