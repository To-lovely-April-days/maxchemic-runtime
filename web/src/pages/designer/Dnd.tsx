import { useRef, useState, type DragEvent, type ReactNode } from "react";
import { css } from "../../design/css";
import { t as tt } from "../../i18n";
import type { AddWhat } from "./Library";

/**
 * 拖放：左边的指令拖进泳道 / 列表（放在哪一步前面、后面，或者放进「如果」「重复」「两路同时」的某一支里），步骤拖着换位置。
 * 用浏览器自带的拖放（鼠标）；触摸屏拖不了，照旧用「选一步 → 点指令」。
 * 泳道、列表里的步骤带 data-fd-node，空着的一支带 data-fd-slot-parent / data-fd-slot，「加在最后」带 data-fd-end。
 */
export type DragWhat = { add: AddWhat } | { node: string };
export type DropDest = { before: string } | { after: string } | { parentId: string; slot: string } | "end";

let current: DragWhat | null = null;

/** 拖起来：放在能拖的东西上（draggable + {...dragSource(…)}）。 */
export function dragSource(what: () => DragWhat | null) {
  return {
    onDragStart: (e: DragEvent) => {
      const w = what();
      if (!w) { e.preventDefault(); return; }
      current = w;
      e.dataTransfer.effectAllowed = "copyMove";
      e.dataTransfer.setData("text/plain", "add" in w ? "指令" : w.node);
    },
    onDragEnd: () => { current = null; },
  };
}

type Mark = { left: number; top: number; width: number; height: number; line: boolean; text: string; dest: DropDest };

/** 包在泳道 / 列表外面：拖到哪显示一条线（或者框）和一句话，放下时告诉外面放在哪。 */
export function DropArea({ children, nameOf, firstSlot, canDrop, onDrop }: {
  children: ReactNode;
  nameOf: (id: string) => string;
  /** 这一步里面能放步骤的第一支（「如果」的「是」、重复的里面）；不能放的返回 null */
  firstSlot: (id: string) => { key: string; label: string } | null;
  /** 不能放的返回为什么（比如放进自己里面） */
  canDrop: (what: DragWhat, dest: DropDest) => string | null;
  onDrop: (what: DragWhat, dest: DropDest) => void;
}) {
  const [mark, setMark] = useState<Mark | null>(null);
  const [no, setNo] = useState<{ x: number; y: number; text: string } | null>(null);
  const box = useRef<HTMLDivElement | null>(null);

  const locate = (e: DragEvent): Mark | null => {
    const t = e.target as HTMLElement;
    const slot = t.closest<HTMLElement>("[data-fd-slot-parent]");
    if (slot) {
      const r = slot.getBoundingClientRect();
      const parentId = slot.dataset.fdSlotParent!, key = slot.dataset.fdSlot!;
      return { left: r.left, top: r.top, width: r.width, height: r.height, line: false, text: `放进「${nameOf(parentId)}」的「${slot.dataset.fdSlotLabel ?? key}」里`, dest: { parentId, slot: key } };
    }
    const end = t.closest<HTMLElement>("[data-fd-end]");
    if (end) {
      const r = end.getBoundingClientRect();
      return { left: r.left, top: r.top, width: r.width, height: r.height, line: false, text: "放在最后", dest: "end" };
    }
    const el = t.closest<HTMLElement>("[data-fd-node]");
    if (!el) return null;
    const id = el.dataset.fdNode!;
    const r = el.getBoundingClientRect();
    const f = (e.clientY - r.top) / Math.max(1, r.height);
    const into = firstSlot(id);
    if (into && f > 0.3 && f < 0.7) return { left: r.left, top: r.top, width: r.width, height: r.height, line: false, text: `放进「${nameOf(id)}」的「${into.label}」里`, dest: { parentId: id, slot: into.key } };
    const before = f < 0.5;
    return { left: r.left, top: before ? r.top - 3 : r.bottom + 1, width: r.width, height: 2, line: true, text: `放在「${nameOf(id)}」${before ? "前面" : "后面"}`, dest: before ? { before: id } : { after: id } };
  };

  const over = (e: DragEvent) => {
    if (!current) return;
    const m = locate(e);
    const why = m ? canDrop(current, m.dest) : null;
    if (!m || why) {
      setMark(null);
      setNo(m && why ? { x: e.clientX, y: e.clientY, text: why } : null);
      return;
    }
    e.preventDefault();
    e.dataTransfer.dropEffect = "add" in current ? "copy" : "move";
    setNo(null);
    setMark((old) => (old && old.text === m.text && old.top === m.top && old.left === m.left ? old : m));
  };
  const clear = () => { setMark(null); setNo(null); };

  return (
    <div ref={box} style={css("display: contents")} onDragOver={over} onDragLeave={(e) => { if (!box.current || !(e.relatedTarget instanceof Node) || !e.currentTarget.contains(e.relatedTarget)) clear(); }}
      onDrop={(e) => {
        const m = current ? locate(e) : null;
        const what = current;
        clear();
        current = null;
        if (!m || !what || canDrop(what, m.dest)) return;
        e.preventDefault();
        onDrop(what, m.dest);
      }}>
      {children}
      {mark ? (
        <>
          <div style={{ ...css(`position: fixed; z-index: 60; pointer-events: none; ${mark.line ? "background: var(--ind); border-radius: 1px" : "border-radius: 10px; box-shadow: inset 0 0 0 1.5px var(--ind); background: var(--ind-wash); opacity: .55"}`), left: mark.left, top: mark.top, width: mark.width, height: mark.height }}></div>
          <div style={{ ...css("position: fixed; z-index: 61; pointer-events: none; height: 22px; padding: 0 8px; border-radius: 6px; background: var(--ind); color: #fff; font-size: 11.5px; font-weight: 600; display: inline-flex; align-items: center; white-space: nowrap"), left: mark.left, top: mark.line ? ("before" in (mark.dest as object) ? mark.top - 26 : mark.top + 6) : mark.top + mark.height + 4 }}>{tt(mark.text)}</div>
        </>
      ) : null}
      {no ? <div style={{ ...css("position: fixed; z-index: 61; pointer-events: none; height: 22px; padding: 0 8px; border-radius: 6px; background: #16181D; color: #fff; font-size: 11.5px; display: inline-flex; align-items: center; white-space: nowrap"), left: no.x + 14, top: no.y + 14 }}>{tt(no.text)}</div> : null}
    </div>
  );
}
