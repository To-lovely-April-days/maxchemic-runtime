import { useContext, useEffect, useLayoutEffect, useRef, useState, type ReactNode } from "react";
import { css } from "../../design/css";
import { t as tt } from "../../i18n";
import type { CanvasDeviceDto, CanvasPipeDto } from "../../api/types";
import { PIPE_NAMES, pipeKind } from "./model";
import { StageView } from "./view";

/**
 * 选中一台设备 / 一段管道时，画布左下角的小卡片：改名字、位置、大小 / 长度，转 90°，删掉；设备的卡片上能打开设备面板。
 * 数字都是画布上的长度（不是真实尺寸）。输入框回车或点开以后才改（一次改动算一步撤销）。
 */
const CARD = "position: absolute; left: 14px; bottom: 14px; width: 272px; padding: 12px 14px; background: #fff; border-radius: 16px; box-shadow: 0 16px 40px -12px rgba(16,24,40,0.28), 0 0 0 1px rgba(16,24,40,0.06); display: flex; flex-direction: column; gap: 10px; z-index: 3";
/**
 * 选中设备 / 管道的小面板：摆在选中的那个旁边（右边放得下放右边，不然放左边；上下不出画布），
 * 画布平移、缩放时跟着走，拖东西的时候先藏起来。原来固定在画布左下角，离选中的东西很远。
 */
function Anchored({ selector, children }: { selector: string; children: ReactNode }) {
  const view = useContext(StageView);
  const ref = useRef<HTMLDivElement>(null);
  const [pos, setPos] = useState<{ left: number; top: number } | null>(null);
  useLayoutEffect(() => {
    const el = ref.current;
    const board = el?.closest(".board");
    const target = board?.querySelector(selector);
    if (!el || !board || !target) { setPos(null); return; }
    const B = board.getBoundingClientRect(), T = target.getBoundingClientRect();
    const W = el.offsetWidth, H = el.offsetHeight, gap = 16, edge = 14;
    let left = T.right - B.left + gap;
    if (left + W > B.width - edge) left = T.left - B.left - W - gap;
    left = Math.round(Math.min(Math.max(edge, left), Math.max(edge, B.width - W - edge)));
    const top = Math.round(Math.min(Math.max(edge, T.top - B.top), Math.max(edge, B.height - H - edge)));
    setPos((p) => (p && p.left === left && p.top === top ? p : { left, top }));
  });
  return (
    <div ref={ref} onPointerDown={(e) => e.stopPropagation()}
      style={{ ...css(CARD), ...(pos ? { left: pos.left, top: pos.top, bottom: "auto" } : {}), visibility: view.dragging || !pos ? "hidden" : undefined }}>
      {children}
    </div>
  );
}

const LABEL = "font-size: 11px; color: var(--muted)";

function NumField({ label, value, min, onApply }: { label: string; value: number; min?: number; onApply: (v: number) => void }) {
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
    <label style={css("display: flex; flex-direction: column; gap: 3px; min-width: 0")}>
      <span style={css(LABEL)}>{label}</span>
      <span className="pv" style={css("height: 30px; padding: 0 8px; border-radius: 8px")}>
        <input inputMode="numeric" value={text} aria-label={label} onBlur={apply}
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
          }}
          style={css("font-size: 12px; width: 100%")} />
      </span>
    </label>
  );
}

function Head({ icon, title, sub, children }: { icon: string; title: string; sub: string; children: ReactNode }) {
  return (
    <div style={css("display: flex; align-items: center; gap: 8px")}>
      <span className="ms line" aria-hidden="true" style={css("font-size: 18px; color: var(--ind)")}>{icon}</span>
      <div style={css("flex: 1; min-width: 0")}>
        <div style={css("font-size: 12.5px; font-weight: 600; white-space: nowrap; overflow: hidden; text-overflow: ellipsis")}>{title}</div>
        <div style={css("font-size: 11px; color: var(--faint); white-space: nowrap; overflow: hidden; text-overflow: ellipsis")} title={sub}>{sub}</div>
      </div>
      {children}
    </div>
  );
}

function DeleteButton({ onClick }: { onClick: () => void }) {
  return (
    <button type="button" className="tbtn danger" title={tt("删掉（Delete）")} aria-label={tt("删掉")} onClick={onClick}>
      <span className="tbtn-c" style={css("width: 28px; height: 28px")}>
        <span className="ms" aria-hidden="true" style={css("font-size: 16px;")}>{"delete"}</span>
      </span>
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
    <Anchored selector={`[data-device="${CSS.escape(d.id)}"]`}>
      <Head icon="precision_manufacturing" title={d.name} sub={d.typeName}>
        <DeleteButton onClick={onDelete} />
      </Head>
      <label style={css("display: flex; flex-direction: column; gap: 3px")}>
        <span style={css(LABEL)}>{tt("名字")}</span>
        <span className="pv" style={css("height: 32px; padding: 0 10px; border-radius: 8px")}>
          <input value={name} aria-label={tt("设备名字")} onChange={(e) => { setName(e.target.value); setWhy(null); }} onBlur={apply}
            onKeyDown={(e) => {
              e.stopPropagation();
              if (e.key === "Enter") apply();
              if (e.key === "Escape") { setName(d.name); setWhy(null); }
            }}
            style={css("font-family: inherit; font-weight: 500; font-size: 12.5px")} />
        </span>
        {why ? <span style={css("font-size: 11px; color: var(--red)")}>{why}</span> : null}
        <span style={css("font-size: 11px; color: var(--muted); line-height: 1.5")}>{tt("流程里的表达式按这个名字找设备，比如「泵#1.读温度.T1」。改了名字，写着旧名字的表达式要跟着改。")}</span>
      </label>
      <div style={css("display: grid; grid-template-columns: repeat(4, minmax(0, 1fr)); gap: 6px")}>
        <NumField label={tt("横向位置")} value={d.x} onApply={(x) => onMove(x, d.y)} />
        <NumField label={tt("纵向位置")} value={d.y} onApply={(y) => onMove(d.x, y)} />
        <NumField label={tt("宽")} value={d.width} min={40} onApply={(w) => onResize(w, d.height)} />
        <NumField label={tt("高")} value={d.height} min={30} onApply={(h) => onResize(d.width, h)} />
      </div>
      {zone ? <div style={css("font-size: 11.5px; color: var(--muted)")}>{tt("工艺区：")}<b style={css("color: var(--text); font-weight: 600")}>{zone}</b></div> : null}
      {zone && zoneWarn ? (
        <div style={css("display: flex; gap: 6px; font-size: 11.5px; color: var(--amber); line-height: 1.5")}>
          <span className="ms" aria-hidden="true" style={css("font-size: 14px; margin-top: 2px")}>{"info"}</span><span>{tt(zoneWarn)}</span>
        </div>
      ) : null}
      <button type="button" className="btn line" style={css("height: 32px; justify-content: center")} onClick={onOpenPanel}
        title={tt("画布上显示哪些读数、调试、连接设置、设备屏幕（也可以双击设备画）")}>
        <span className="ms" aria-hidden="true" style={css("font-size: 16px;")}>{"tune"}</span>
        {tt("打开设备面板")}
      </button>
    </Anchored>
  );
}

export function PipeInspector({ p, onPatch, onRotate, onDelete }: {
  p: CanvasPipeDto; onPatch: (patch: Record<string, number>) => void; onRotate: () => void; onDelete: () => void;
}) {
  const kind = pipeKind(p);
  return (
    <Anchored selector={`[data-pipe="${CSS.escape(p.id)}"]`}>
      <Head icon="open_in_full" title={tt(PIPE_NAMES[kind])} sub={`朝向 ${Math.round(p.rotation)}° · 画布上的长度`}>
        <button type="button" className="tbtn" title={tt("转 90°（R）")} aria-label={tt("转 90°")} onClick={onRotate}>
          <span className="tbtn-c" style={css("width: 28px; height: 28px")}>
            <span className="ms" aria-hidden="true" style={css("font-size: 16px;")}>{"rotate_right"}</span>
          </span>
        </button>
        <DeleteButton onClick={onDelete} />
      </Head>
      <div style={css("display: grid; grid-template-columns: repeat(3, minmax(0, 1fr)); gap: 6px")}>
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
      <div style={css("display: grid; grid-template-columns: repeat(3, minmax(0, 1fr)); gap: 6px")}>
        <NumField label={tt("横向位置")} value={p.x} onApply={(x) => onPatch({ X: x })} />
        <NumField label={tt("纵向位置")} value={p.y} onApply={(y) => onPatch({ Y: y })} />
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
