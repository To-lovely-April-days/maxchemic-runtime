import { useEffect, useLayoutEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { css } from "../../design/css";
import { t as tt } from "../../i18n";
import { makeZones, MAX_COLS, MAX_ROWS, moveLine, resizeZones, ZONE_PRESETS, zoneCells, zoneCols, zoneNo, zoneRoot, zoneRows, type Zones } from "../../canvas/zones";

/**
 * 「工艺区」卡片（设计稿 docs/design/canvas/Helm-CanvasZones2.html，2026-12-11 用户看过定的）：
 * 里面是一张小一号的画布，改行列、拖虚线时和大画布一起变；在某一块上点一下或点右键，出菜单选这一块是什么区。
 * 只是画出来给人看的，不影响设备和流程。
 */
type Area = { x0: number; y0: number; w: number; h: number };
/** index：点的是第几格（不管合并） */
export type ZoneMenuAt = { index: number; x: number; y: number };

const two = (n: number) => String(n).padStart(2, "0");

/** 右键菜单：这一块是什么区（旧程序的五种 + 自己起名 + 不起名），和旁边的合并、拆开。小画布和大画布用的是同一个。 */
export function ZoneMenu({ at, zones, onPick, onJoin, onSplit, onClose }: {
  at: ZoneMenuAt; zones: Zones; onPick: (name: string) => void;
  /** 和另一格所在的块合并 */
  onJoin: (other: number) => void; onSplit: () => void; onClose: () => void;
}) {
  const root = zoneRoot(zones, at.index);
  const names = zones.names;
  const cols = zoneCols(zones), rows = zoneRows(zones);
  const r0 = Math.floor(at.index / cols), c0 = at.index % cols;
  // 点的那一格的上下左右：不是同一块的才能合并
  const near = ([["左边", r0, c0 - 1, "west"], ["右边", r0, c0 + 1, "east"], ["上面", r0 - 1, c0, "north"], ["下面", r0 + 1, c0, "south"]] as const)
    .filter(([, r, c]) => r >= 0 && r < rows && c >= 0 && c < cols && zoneRoot(zones, r * cols + c) !== root)
    .map(([label, r, c, icon]) => ({ label, cell: r * cols + c, icon }));
  const merged = zoneCells(zones, at.index).length > 1;
  const ref = useRef<HTMLDivElement>(null);
  const current = names[root]?.trim() ?? "";
  const custom = !!current && !ZONE_PRESETS.includes(current);
  const [typing, setTyping] = useState<string | null>(null);
  const [pos, setPos] = useState({ left: at.x + 2, top: at.y + 2 });
  useLayoutEffect(() => {
    const h = ref.current?.offsetHeight ?? 260;
    setPos({ left: Math.max(8, Math.min(at.x + 2, window.innerWidth - 206)), top: Math.max(8, Math.min(at.y + 2, window.innerHeight - h - 8)) });
  }, [at.x, at.y, typing === null]);
  useEffect(() => {
    const down = (e: PointerEvent) => { if (!ref.current?.contains(e.target as Node)) onClose(); };
    const key = (e: KeyboardEvent) => { if (e.key === "Escape") onClose(); };
    // 用捕获：画布自己会拦住指针事件
    window.addEventListener("pointerdown", down, true);
    window.addEventListener("keydown", key);
    window.addEventListener("wheel", onClose, { passive: true });
    window.addEventListener("resize", onClose);
    return () => { window.removeEventListener("pointerdown", down, true); window.removeEventListener("keydown", key); window.removeEventListener("wheel", onClose); window.removeEventListener("resize", onClose); };
  }, [onClose]);
  const item = "display: flex; align-items: center; gap: 8px; width: 100%; height: 32px; padding: 0 10px; border-radius: 8px; font-size: 13px; text-align: left";
  const head = (text: string) => (
    <div style={css("padding: 6px 10px; font-size: 11.5px; color: var(--muted); display: flex; gap: 6px; align-items: baseline")}>
      <span className="mono" style={css("font-size: 10.5px; color: var(--faint)")}>{two(zoneNo(zones, at.index))}</span>{tt(text)}
    </div>
  );
  const row = (name: string) => {
    const on = current === name;
    const used = names.findIndex((n, j) => n.trim() === name && j !== root && zoneRoot(zones, j) === j);
    return (
      <button key={name} type="button" role="menuitemradio" aria-checked={on} className="mc-mi" style={css(item + (on ? "; font-weight: 600" : ""))} onClick={() => onPick(name)}>
        <span className="ms" aria-hidden="true" style={css(`width: 16px; font-size: 16px; color: var(--ind); visibility: ${on ? "visible" : "hidden"}`)}>{"check"}</span>
        {tt(name)}
        {used >= 0 ? <span style={css("margin-left: auto; font-size: 11px; color: var(--faint); font-weight: 400")}>{tt(`${two(zoneNo(zones, used))} 在用`)}</span> : null}
      </button>
    );
  };
  const sub = (icon: string, text: string, click: () => void) => (
    <button type="button" role="menuitem" className="mc-mi" style={css(item + "; color: var(--text-2)")} onClick={click}>
      <span className="ms line" aria-hidden="true" style={css("width: 16px; font-size: 16px; color: var(--muted)")}>{icon}</span>{tt(text)}
    </button>
  );
  return createPortal(
    <div ref={ref} role="menu" onContextMenu={(e) => e.preventDefault()} onKeyDown={(e) => e.stopPropagation()}
      style={{ ...css("position: fixed; z-index: 200; width: 196px; background: #fff; border-radius: 12px; padding: 6px; box-shadow: 0 0 0 1px var(--line), 0 14px 36px rgba(22,24,29,.16)"), ...pos }}>
      {typing === null ? (
        <>
          {head("这一块是")}
          {ZONE_PRESETS.map(row)}
          {custom ? row(current) : null}
          <div style={css("border-top: 1px solid var(--line-soft); margin: 5px 4px")}></div>
          {sub("edit", "自己起名…", () => setTyping(custom ? current : ""))}
          {current ? sub("backspace", "不起名", () => onPick("")) : null}
          {near.length || merged ? <div style={css("border-top: 1px solid var(--line-soft); margin: 5px 4px")}></div> : null}
          {near.map((n) => <span key={n.cell}>{sub(n.icon, `和${n.label}的合并`, () => onJoin(n.cell))}</span>)}
          {merged ? sub("call_split", "拆开", onSplit) : null}
        </>
      ) : (
        <>
          {head("这一块叫什么")}
          <input autoFocus value={typing} maxLength={20} placeholder={tt("写好按回车")} aria-label={tt(`第 ${zoneNo(zones, at.index)} 块叫什么`)}
            onChange={(e) => setTyping(e.target.value)}
            onKeyDown={(e) => { e.stopPropagation(); if (e.key === "Enter") onPick(typing.trim()); else if (e.key === "Escape") onClose(); }}
            style={css("width: calc(100% - 12px); margin: 2px 6px 6px; height: 32px; border-radius: 8px; border: 0; outline: none; box-shadow: inset 0 0 0 1.5px var(--ind); padding: 0 10px; font-size: 13px")} />
        </>
      )}
    </div>,
    document.body,
  );
}

function Round({ icon, label, disabled, onClick }: { icon: string; label: string; disabled: boolean; onClick: () => void }) {
  return (
    <button type="button" aria-label={tt(label)} title={tt(label)} disabled={disabled} onClick={onClick}
      style={css(`width: 24px; height: 24px; border-radius: 50%; background: var(--track); display: inline-flex; align-items: center; justify-content: center; color: var(--text-2); flex: none${disabled ? "; opacity: .35; cursor: default" : ""}`)}>
      <span className="ms" aria-hidden="true" style={css("font-size: 16px")}>{icon}</span>
    </button>
  );
}

export function ZonesPanel({ zones, devices, picked, area, onChange, onMenu, onClose }: {
  zones: Zones | null;
  /** 设备的中心（画布坐标），小画布上画成小方块 */
  devices: { x: number; y: number }[];
  /** 菜单开着的那一块 */
  picked: number | null;
  area: () => Area;
  /** 改了（null = 不分区了）；key 一样的连着改算一次撤销 */
  onChange: (z: Zones | null, key: string) => void;
  onMenu: (at: ZoneMenuAt) => void; onClose: () => void;
}) {
  const [hot, setHot] = useState<number | null>(null);
  const mini = useRef<HTMLDivElement>(null);
  const rows = zones ? zoneRows(zones) : 1, cols = zones ? zoneCols(zones) : 1;
  const resize = (r: number, c: number) => onChange(zones ? resizeZones(zones, r, c) : makeZones(area(), r, c), "zones-size");

  // 小画布画多大一块：工艺区那一圈和所有设备都要在里面，四边再留一点
  const a = zones ? { x0: zones.xs[0], y0: zones.ys[0], w: zones.xs[cols] - zones.xs[0], h: zones.ys[rows] - zones.ys[0] } : area();
  let x0 = a.x0, y0 = a.y0, x1 = a.x0 + a.w, y1 = a.y0 + a.h;
  for (const d of devices) { x0 = Math.min(x0, d.x - 40); x1 = Math.max(x1, d.x + 40); y0 = Math.min(y0, d.y - 40); y1 = Math.max(y1, d.y + 40); }
  const w = Math.max(1, x1 - x0), h = Math.max(1, y1 - y0);
  const px = (x: number) => ((x - x0) / w) * 100, py = (y: number) => ((y - y0) / h) * 100;
  const xs = zones ? zones.xs : [x0, x1], ys = zones ? zones.ys : [y0, y1];
  const names = zones ? zones.names : [""];
  // 边上的块一直画到小画布的边
  const left = (c: number) => (c === 0 ? 0 : px(xs[c])), right = (c: number) => (c === cols - 1 ? 100 : px(xs[c + 1]));
  const top = (r: number) => (r === 0 ? 0 : py(ys[r])), bottom = (r: number) => (r === rows - 1 ? 100 : py(ys[r + 1]));

  const dragLine = (e: React.PointerEvent, axis: "x" | "y", k: number) => {
    const box = mini.current?.getBoundingClientRect();
    if (!zones || !box || e.button !== 0) return;
    e.preventDefault();
    const move = (ev: PointerEvent) => {
      const v = axis === "x" ? x0 + ((ev.clientX - box.left) / box.width) * w : y0 + ((ev.clientY - box.top) / box.height) * h;
      onChange(moveLine(zones, axis, k, v), "zones-line-" + axis + k);
    };
    const up = () => { window.removeEventListener("pointermove", move); window.removeEventListener("pointerup", up); };
    window.addEventListener("pointermove", move);
    window.addEventListener("pointerup", up);
  };
  const dash = "1.2px dashed #BFC4CC";

  return (
    <div onPointerDown={(e) => e.stopPropagation()} style={css("position: absolute; right: 14px; top: 14px; width: 316px; max-height: calc(100% - 28px); overflow: auto; background: #fff; border-radius: 16px; padding: 14px 16px 12px; box-shadow: 0 12px 32px rgba(22,24,29,.10), 0 0 0 1px var(--line); z-index: 4; cursor: default")}>
      <div style={css("display: flex; align-items: center; gap: 8px")}>
        <span className="ms" aria-hidden="true" style={css("font-size: 18px")}>{"grid_view"}</span>
        <b style={css("font-size: 14px; font-weight: 600; flex: 1")}>{tt("工艺区")}</b>
        <button type="button" title={tt("收起")} aria-label={tt("收起工艺区")} style={css("color: var(--muted); display: inline-flex")} onClick={onClose}>
          <span className="ms line" aria-hidden="true" style={css("font-size: 16px")}>{"close_fullscreen"}</span>
        </button>
      </div>
      <div style={css("font-size: 12px; color: var(--muted); margin: 4px 0 12px")}>{tt("分成几块，右键某一块选它是什么区。")}</div>

      <div style={css("display: grid; grid-template-columns: 1fr 30px; grid-template-rows: 30px 1fr; gap: 6px")}>
        <div style={css("display: flex; align-items: center; justify-content: center; gap: 6px; font-size: 12px; color: var(--muted)")}>
          {tt("列")}
          <Round icon="remove" label="列少一个" disabled={cols <= 1} onClick={() => resize(rows, cols - 1)} />
          <b className="mono" style={css("font-size: 13px; color: var(--text); min-width: 12px; text-align: center")}>{cols}</b>
          <Round icon="add" label="列多一个" disabled={cols >= MAX_COLS} onClick={() => resize(rows, cols + 1)} />
        </div>
        <div ref={mini} onMouseLeave={() => setHot(null)} style={css("position: relative; grid-column: 1; grid-row: 2; height: 168px; border-radius: 10px; background: var(--well); box-shadow: inset 0 0 0 1px var(--line); overflow: hidden; user-select: none")}>
          {names.map((_, i) => {
            const r = Math.floor(i / cols), c = i % cols;
            const root = zones ? zoneRoot(zones, i) : i;
            const name = names[root];
            const on = picked != null && !!zones && zoneRoot(zones, picked) === root || (!zones && picked === i);
            const alone = !zones || zoneCells(zones, i).length === 1;
            const open = (e: React.MouseEvent) => { e.preventDefault(); onMenu({ index: i, x: e.clientX, y: e.clientY }); };
            return (
              <div key={"z" + i} role="button" aria-label={tt(`第 ${zones ? zoneNo(zones, i) : 1} 块：${name.trim() || "没起名"}，点一下选它是什么区`)} onClick={open} onContextMenu={open} onMouseEnter={() => setHot(i)}
                style={{ ...css(`position: absolute; cursor: context-menu; ${on ? "background: var(--ind-wash)" + (alone ? "; box-shadow: inset 0 0 0 1.5px var(--ind); border-radius: 4px" : "") : hot != null && (zones ? zoneRoot(zones, hot) : hot) === root ? "background: #EFF1F5" : ""}`), left: left(c) + "%", top: top(r) + "%", width: right(c) - left(c) + "%", height: bottom(r) - top(r) + "%" }}>
                {root !== i ? null : <div style={css("position: absolute; left: 7px; top: 5px; right: 4px; display: flex; align-items: baseline; gap: 5px; white-space: nowrap; overflow: hidden; pointer-events: none")}>
                  <span className="mono" style={css("font-size: 9.5px; color: var(--faint)")}>{two(zones ? zoneNo(zones, i) : 1)}</span>
                  <span style={css(name.trim() ? "font-size: 11.5px; font-weight: 600; color: var(--text-2)" : "font-size: 11.5px; color: var(--faint)")}>{name.trim() ? tt(name.trim()) : tt("右键选")}</span>
                </div>}
              </div>
            );
          })}
          {/* 虚线一段一段画：两边合并成一块的那一段不画 */}
          {xs.slice(1, -1).flatMap((x, k) => Array.from({ length: rows }, (_, r) => (zones && zoneRoot(zones, r * cols + k) === zoneRoot(zones, r * cols + k + 1) ? null : (
            <div key={"x" + k + "-" + r} onPointerDown={(e) => dragLine(e, "x", k + 1)} title={tt("拖这条线改两边的大小")} style={{ ...css("position: absolute; width: 10px; margin-left: -5px; cursor: col-resize; z-index: 2"), left: px(x) + "%", top: top(r) + "%", height: bottom(r) - top(r) + "%" }}>
              <div style={{ ...css("position: absolute; left: 4px; top: 0; bottom: 0"), borderLeft: dash }}></div>
            </div>
          ))))}
          {ys.slice(1, -1).flatMap((y, k) => Array.from({ length: cols }, (_, c) => (zones && zoneRoot(zones, k * cols + c) === zoneRoot(zones, (k + 1) * cols + c) ? null : (
            <div key={"y" + k + "-" + c} onPointerDown={(e) => dragLine(e, "y", k + 1)} title={tt("拖这条线改上下的大小")} style={{ ...css("position: absolute; height: 10px; margin-top: -5px; cursor: row-resize; z-index: 2"), top: py(y) + "%", left: left(c) + "%", width: right(c) - left(c) + "%" }}>
              <div style={{ ...css("position: absolute; top: 4px; left: 0; right: 0"), borderTop: dash }}></div>
            </div>
          ))))}
          {devices.map((d, k) => (
            <div key={"d" + k} aria-hidden="true" style={{ ...css("position: absolute; width: 12px; height: 12px; margin: -6px 0 0 -6px; border-radius: 3.5px; background: #fff; box-shadow: inset 0 0 0 1.2px #AEB4BE; pointer-events: none; z-index: 3"), left: px(d.x) + "%", top: py(d.y) + "%" }}></div>
          ))}
        </div>
        <div style={css("grid-column: 2; grid-row: 2; display: flex; flex-direction: column; align-items: center; justify-content: center; gap: 6px; font-size: 12px; color: var(--muted)")}>
          <Round icon="remove" label="行少一个" disabled={rows <= 1} onClick={() => resize(rows - 1, cols)} />
          <b className="mono" style={css("font-size: 13px; color: var(--text)")}>{rows}</b>
          <Round icon="add" label="行多一个" disabled={rows >= MAX_ROWS} onClick={() => resize(rows + 1, cols)} />
          {tt("行")}
        </div>
      </div>

      <div style={css("display: flex; gap: 6px; margin-top: 10px; font-size: 11.5px; color: var(--muted)")}>
        <span className="ms line" aria-hidden="true" style={css("font-size: 14px; color: var(--faint); margin-top: 1px")}>{"mouse"}</span>
        <span>{tt("右键一块选名字、和旁边的合并 · 拖虚线改大小 · 大画布上也一样")}</span>
      </div>
      <div style={css("display: flex; align-items: center; gap: 8px; margin-top: 12px; padding-top: 10px; border-top: 1px solid var(--line-soft)")}>
        {zones ? <button type="button" className="link" style={css("font-size: 12px; color: var(--muted)")} onClick={() => onChange(null, "zones-off")}>{tt("不分区了")}</button> : null}
        <span style={css("flex: 1")}></span>
        <button type="button" className="btn primary" style={css("height: 32px; background: var(--text)")} onClick={onClose}>{tt("好了")}</button>
      </div>
    </div>
  );
}
