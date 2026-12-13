import { useContext, useEffect, useLayoutEffect, useRef, useState, type ReactNode } from "react";
import { css } from "../../design/css";
import { t as tt } from "../../i18n";
import type { CanvasDeviceDto, CanvasPipeDto } from "../../api/types";
import { PIPE_NAMES, pipeKind } from "./model";
import { deviceIcon, deviceImage } from "../../app/deviceImages";
import { StageView } from "./view";

/**
 * 选中一台设备 / 一段管道时，贴在它旁边的小面板：改名字、位置、大小 / 长度，转 90°，删掉；设备的面板上能打开设备面板。
 * 数字都是画布上的长度（不是真实尺寸）。输入框边输边改（一次改动算一步撤销）。
 * 样子（2026-12-13 用户挑的「E · 带指向的卡」）：头部一条淡色底、有个小尖角指着选中的东西；中间是灰底的紧凑输入框；
 * 底部一个实心的主按钮，删除是图标。圆角 10、一条细边加短阴影——原来圆角 16、一大片虚影，用户觉得「软软的，没有桌面的感觉」。
 */
const CARD = "position: absolute; left: 14px; bottom: 14px; width: 272px; background: #fff; border-radius: 10px; box-shadow: 0 0 0 1px rgba(16,24,40,0.09), 0 2px 4px rgba(16,24,40,0.06), 0 10px 24px -8px rgba(16,24,40,0.2); display: flex; flex-direction: column; z-index: 3";
/** 头部那一条有多高：小尖角落在这以内用头部的淡色，落在下面用白色 */
const HEAD_H = 52;

/**
 * 小面板摆在选中的那个旁边（右边放得下放右边，不然放左边；上下不出画布），画布平移、缩放时跟着走，拖东西的时候先藏起来。
 * 小尖角指着选中的东西：面板在右边尖角就在左边，反过来也一样。
 */
function Anchored({ selector, head, foot, children }: { selector: string; head: ReactNode; foot?: ReactNode; children: ReactNode }) {
  const view = useContext(StageView);
  const ref = useRef<HTMLDivElement>(null);
  const [pos, setPos] = useState<{ left: number; top: number; onLeft: boolean; tip: number } | null>(null);
  useLayoutEffect(() => {
    const el = ref.current;
    const board = el?.closest(".board");
    const target = board?.querySelector(selector);
    if (!el || !board || !target) { setPos(null); return; }
    const B = board.getBoundingClientRect(), T = target.getBoundingClientRect();
    const W = el.offsetWidth, H = el.offsetHeight, gap = 18, edge = 14;
    let left = T.right - B.left + gap;
    let onLeft = false;
    if (left + W > B.width - edge) { left = T.left - B.left - W - gap; onLeft = true; }
    left = Math.round(Math.min(Math.max(edge, left), Math.max(edge, B.width - W - edge)));
    const top = Math.round(Math.min(Math.max(edge, T.top - B.top), Math.max(edge, B.height - H - edge)));
    // 尖角对着选中的东西靠上的地方；东西很矮（一段横管）就对着它的中间
    const aim = T.top - B.top + Math.min(T.height / 2, 26);
    const tip = Math.round(Math.min(Math.max(16, aim - top), H - 16));
    setPos((p) => (p && p.left === left && p.top === top && p.onLeft === onLeft && p.tip === tip ? p : { left, top, onLeft, tip }));
  });
  return (
    <div ref={ref} onPointerDown={(e) => e.stopPropagation()}
      style={{ ...css(CARD), ...(pos ? { left: pos.left, top: pos.top, bottom: "auto" } : {}), visibility: view.dragging || !pos ? "hidden" : undefined }}>
      {pos ? (
        <span aria-hidden="true" style={{
          ...css("position: absolute; width: 12px; height: 12px; transform: rotate(45deg); border-radius: 2px"),
          top: pos.tip - 6, background: pos.tip < HEAD_H ? "var(--ind-wash)" : "#fff",
          ...(pos.onLeft ? { right: -6, boxShadow: "1px -1px 0 rgba(16,24,40,0.09)" } : { left: -6, boxShadow: "-1px 1px 0 rgba(16,24,40,0.09)" }),
        }}></span>
      ) : null}
      <div style={css("position: relative; display: flex; align-items: center; gap: 9px; padding: 10px 12px; background: var(--ind-wash); border-radius: 10px 10px 0 0")}>{head}</div>
      <div style={css("position: relative; display: flex; flex-direction: column; gap: 6px; padding: 10px 12px; background: #fff")}>{children}</div>
      {foot ? <div style={css("position: relative; display: flex; gap: 6px; padding: 10px 12px; border-top: 1px solid var(--line); background: #fff; border-radius: 0 0 10px 10px")}>{foot}</div> : null}
    </div>
  );
}

/** 灰底、没有边的紧凑输入框，名称写在框里面（样式在 tokens.css 的 .insf） */
function NumField({ label, full, value, min, onApply }: { label: string; full?: string; value: number; min?: number; onApply: (v: number) => void }) {
  const [text, setText] = useState(String(Math.round(value)));
  useEffect(() => setText(String(Math.round(value))), [value]);
  const apply = () => {
    const v = Number(text);
    if (text.trim() === "" || !Number.isFinite(v) || (min != null && v < min)) {
      setText(String(Math.round(value)));
      return;
    }
    if (Math.round(v) !== Math.round(value)) onApply(v);
  };
  return (
    <label className="insf" title={full ?? label}>
      <i>{label}</i>
      <input inputMode="numeric" value={text} aria-label={full ?? label} onBlur={apply}
        onChange={(e) => {
          // 边输边生效（不用按回车）：输到一半、还不是个能用的数（空的、比最小值小）时先不动，等输完
          const t = e.target.value;
          setText(t);
          const v = Number(t);
          if (t.trim() !== "" && Number.isFinite(v) && (min == null || v >= min) && Math.round(v) !== Math.round(value)) onApply(v);
        }}
        onKeyDown={(e) => {
          e.stopPropagation();
          if (e.key === "Enter") apply();
          if (e.key === "Escape") setText(String(Math.round(value)));
        }} />
    </label>
  );
}

/** 头部：左边一个小方块（设备放它自己的图，没有图或者是管道就放图标），右边名字和类型 */
function Head({ img, icon, title, sub }: { img?: string | null; icon: string; title: string; sub: string }) {
  return (
    <>
      <span style={css("width: 34px; height: 34px; border-radius: 7px; background: #fff; display: flex; align-items: center; justify-content: center; flex: none; overflow: hidden")}>
        {img ? <img src={img} alt="" draggable={false} style={css("max-width: 30px; max-height: 30px; object-fit: contain")} />
          : <span className="ms line" aria-hidden="true" style={css("font-size: 18px; color: var(--ind)")}>{icon}</span>}
      </span>
      <div style={css("flex: 1; min-width: 0; line-height: 1.3")}>
        <div style={css("font-size: 13px; font-weight: 600; white-space: nowrap; overflow: hidden; text-overflow: ellipsis")}>{title}</div>
        <div className="mono" style={css("font-size: 11px; color: var(--faint); white-space: nowrap; overflow: hidden; text-overflow: ellipsis")} title={sub}>{sub}</div>
      </div>
    </>
  );
}

const FOOT_BTN = "height: 30px; border-radius: 7px; display: inline-flex; align-items: center; justify-content: center; gap: 6px; font-size: 12.5px; font-weight: 500";

function DeleteButton({ onClick }: { onClick: () => void }) {
  return (
    <button type="button" title={tt("删掉（Delete）")} aria-label={tt("删掉")} onClick={onClick}
      style={css(FOOT_BTN + "; width: 30px; flex: none; color: var(--red); box-shadow: inset 0 0 0 1px var(--line)")}>
      <span className="ms line" aria-hidden="true" style={css("font-size: 16px;")}>{"delete"}</span>
    </button>
  );
}

export function DeviceInspector({ d, zone, zoneWarn, onRename, onMove, onResize, onDelete, onOpenPanel }: {
  /** 分了工艺区时：这台设备在哪一块（设备的中心落在哪块算哪块） */
  zone?: string | null;
  /** 这种设备一般不放在这个区：提醒一句（不拦） */
  zoneWarn?: string | null;
  d: CanvasDeviceDto; onRename: (name: string) => string | null; onMove: (x: number, y: number) => void;
  onResize: (w: number, h: number) => void; onDelete: () => void; onOpenPanel: () => void;
}) {
  const [name, setName] = useState(d.name);
  const [why, setWhy] = useState<string | null>(null);
  useEffect(() => {
    setName(d.name);
    setWhy(null);
  }, [d.name, d.id]);
  const apply = () => {
    if (name.trim() === d.name) {
      setName(d.name);
      setWhy(null);
      return;
    }
    setWhy(onRename(name));
  };
  return (
    <Anchored selector={`[data-device="${CSS.escape(d.id)}"]`}
      head={<Head img={deviceImage(d.typeName)} icon={deviceIcon(d.category)} title={d.name} sub={d.typeName} />}
      foot={(
        <>
          <button type="button" onClick={onOpenPanel} title={tt("画布上显示哪些读数、调试、连接设置、设备屏幕（也可以双击设备画）")}
            style={css(FOOT_BTN + "; flex: 1; background: var(--ind); color: #fff")}>
            <span className="ms line" aria-hidden="true" style={css("font-size: 16px;")}>{"tune"}</span>
            {tt("设备面板")}
          </button>
          <DeleteButton onClick={onDelete} />
        </>
      )}>
      <label className="insf text">
        <i>{tt("名字")}</i>
        <input value={name} aria-label={tt("设备名字")} onChange={(e) => { setName(e.target.value); setWhy(null); }} onBlur={apply}
          onKeyDown={(e) => {
            e.stopPropagation();
            if (e.key === "Enter") apply();
            if (e.key === "Escape") { setName(d.name); setWhy(null); }
          }} />
      </label>
      {why ? <span style={css("font-size: 11px; color: var(--red)")}>{why}</span> : null}
      <div style={css("display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 6px")}>
        <NumField label="X" full={tt("横向位置")} value={d.x} onApply={(x) => onMove(x, d.y)} />
        <NumField label="Y" full={tt("纵向位置")} value={d.y} onApply={(y) => onMove(d.x, y)} />
        <NumField label={tt("宽")} value={d.width} min={40} onApply={(w) => onResize(w, d.height)} />
        <NumField label={tt("高")} value={d.height} min={30} onApply={(h) => onResize(d.width, h)} />
      </div>
      <div style={css("display: flex; gap: 6px; font-size: 11px; color: var(--muted); line-height: 1.45; margin-top: 2px")}>
        <span className="ms line" aria-hidden="true" style={css("font-size: 14px; margin-top: 1px")}>{"info"}</span>
        <span>{tt("流程里的表达式按这个名字找设备，比如「泵#1.读温度.T1」。改了名字，写着旧名字的表达式要跟着改。")}</span>
      </div>
      {zone ? <div style={css("font-size: 11.5px; color: var(--muted)")}>{tt("工艺区：")}<b style={css("color: var(--text); font-weight: 600")}>{zone}</b></div> : null}
      {zone && zoneWarn ? (
        <div style={css("display: flex; gap: 6px; font-size: 11.5px; color: var(--amber); line-height: 1.5")}>
          <span className="ms" aria-hidden="true" style={css("font-size: 14px; margin-top: 2px")}>{"info"}</span><span>{tt(zoneWarn)}</span>
        </div>
      ) : null}
    </Anchored>
  );
}

export function PipeInspector({ p, onPatch, onRotate, onDelete }: {
  p: CanvasPipeDto; onPatch: (patch: Record<string, number>) => void; onRotate: () => void; onDelete: () => void;
}) {
  const kind = pipeKind(p);
  const GRID = "display: grid; grid-template-columns: repeat(3, minmax(0, 1fr)); gap: 6px";
  return (
    <Anchored selector={`[data-pipe="${CSS.escape(p.id)}"]`}
      head={<Head icon="open_in_full" title={tt(PIPE_NAMES[kind])} sub={`朝向 ${Math.round(p.rotation)}° · 画布上的长度`} />}
      foot={(
        <>
          <button type="button" onClick={onRotate} title={tt("转 90°（R）")}
            style={css(FOOT_BTN + "; flex: 1; box-shadow: inset 0 0 0 1px var(--line); color: var(--text)")}>
            <span className="ms line" aria-hidden="true" style={css("font-size: 16px;")}>{"rotate_right"}</span>
            {tt("转 90°")}
          </button>
          <DeleteButton onClick={onDelete} />
        </>
      )}>
      <div style={css(GRID)}>
        {kind === "Straight" ? <NumField label={tt("长度")} value={p.length ?? 60} min={10} onApply={(v) => onPatch({ PipeLength: v })} /> : null}
        {kind === "Elbow" ? (
          <>
            <NumField label={tt("横")} value={p.horizontalLength ?? p.length ?? 60} min={10} onApply={(v) => onPatch({ HorizontalLength: v })} />
            <NumField label={tt("竖")} value={p.verticalLength ?? 60} min={10} onApply={(v) => onPatch({ VerticalLength: v })} />
          </>
        ) : null}
        {kind === "Tee" ? (
          <>
            <NumField label={tt("主管")} value={p.length ?? 120} min={20} onApply={(v) => onPatch({ PipeLength: v })} />
            <NumField label={tt("支管")} value={p.verticalLength ?? 60} min={10} onApply={(v) => onPatch({ VerticalLength: v })} />
          </>
        ) : null}
        {kind === "ZShape" ? (
          <>
            <NumField label={tt("上横")} value={p.topHorizontalLength ?? p.horizontalLength ?? 40} min={10} onApply={(v) => onPatch({ TopHorizontalLength: v })} />
            <NumField label={tt("竖")} value={p.verticalLength ?? 60} min={10} onApply={(v) => onPatch({ VerticalLength: v })} />
            <NumField label={tt("下横")} value={p.bottomHorizontalLength ?? p.horizontalLength ?? 40} min={10} onApply={(v) => onPatch({ BottomHorizontalLength: v })} />
          </>
        ) : null}
      </div>
      <div style={css(GRID)}>
        <NumField label="X" full={tt("横向位置")} value={p.x} onApply={(x) => onPatch({ X: x })} />
        <NumField label="Y" full={tt("纵向位置")} value={p.y} onApply={(y) => onPatch({ Y: y })} />
        <NumField label={tt("粗细")} value={p.width > 0 ? p.width : 10} min={4} onApply={(v) => onPatch({ PipeWidth: Math.min(40, v) })} />
      </div>
      {kind === "Straight" ? <div style={css("font-size: 11px; color: var(--muted)")}>{tt("也可以拖管子末端的小圆点改长度。")}</div> : null}
    </Anchored>
  );
}

/** 没选东西时左下角的一行操作提示 */
export function Hints() {
  return (
    <div style={css("position: absolute; left: 14px; bottom: 18px; font-size: 11px; color: var(--faint); pointer-events: none; z-index: 1")}>
      {tt("拖动时对齐 10 格，按住 Alt 不对齐 · 方向键微调（Shift 10 格）· R 转管道 · Delete 删掉")}
    </div>
  );
}
