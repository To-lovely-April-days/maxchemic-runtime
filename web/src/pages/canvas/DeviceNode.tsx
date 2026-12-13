import { useRef, useState } from "react";
import { useLive } from "../../api/live";
import { allTagsOf } from "./panel/common";
import { css } from "../../design/css";
import { t as tt } from "../../i18n";
import type { CanvasDeviceDto, DeviceDto, TagDto } from "../../api/types";
import { tagLook } from "../../app/format";
import { deviceIcon, deviceImage } from "../../app/deviceImages";
import type { DisplayOptions } from "../../canvas/archive";

/**
 * 画布上的一台设备：平面设备画 + 名字和状态点 + 实时读数（照 Helm-MixCanvas / Helm-StyleLib 画板的 8 种读数排法）。
 * 显示哪些读数、哪个是主读数、怎么排，在设备面板「画布上显示」里选，存在画布存档里（archive.displayOf）；
 * 没选过的设备按读数的个数自动挑（autoLayout）。
 * 过期 / 断了的值用 tagLook 变灰，并在下面写一句为什么。部署着的项目里点一个读数弹出它的曲线（onPick）。
 */
const NUM = "font-family: Poppins, 'Noto Sans SC', sans-serif; font-variant-numeric: tabular-nums; letter-spacing: -0.02em; font-weight: 500";

const DOT: Record<string, string> = {
  Connected: "var(--green)", Connecting: "var(--amber)", Reconnecting: "var(--amber)", Faulted: "var(--red)", Disconnected: "var(--faint)",
};
const STATE_TEXT: Record<string, string> = {
  Connecting: "正在连接", Reconnecting: "连不上，正在重连", Faulted: "出故障了", Disconnected: "没连上",
};

/** 驱动里没起中文名、也没单位的内部量（FaultCode、IsRunning 之类）不上画布。 */
export function visibleTags(tags: TagDto[]): TagDto[] {
  return tags.filter((t) => !(t.displayName === t.name && !t.unit));
}

export type Shown = { tag: TagDto; text: string; color: string; note: string | null };

/**
 * mode：live = 部署着的项目里、Runtime 有这台设备（显示状态点和读数）；
 * new = 部署着的项目里、Runtime 还没有（刚放上去、还没部署）；plain = 这个项目没部署（不显示读数，也不编）。
 */
export type NodeMode = "live" | "new" | "plain";

const NO_TAGS: TagDto[] = [];

/**
 * 这一台设备现在的读数。每台设备自己订阅：读数一变只重画这一台，不是整张画布
 * （原来是画布订阅全部读数，每来一批读数，所有设备、所有管道都跟着重画一遍，设备多了会卡）。
 * 这台设备的读数没变就还回原来那个数组，不触发重画。
 */
function useDeviceTags(id: string, dev: DeviceDto | undefined, on: boolean): TagDto[] {
  const cache = useRef<{ tags: unknown; dev: DeviceDto | undefined; out: TagDto[] }>({ tags: null, dev: undefined, out: NO_TAGS });
  return useLive((s) => {
    if (!on) return NO_TAGS;
    const c = cache.current;
    if (c.tags === s.tags && c.dev === dev) return c.out;
    const next = allTagsOf(id, s.tags, dev);
    const same = next.length === c.out.length && next.every((t, i) => t === c.out[i]);
    cache.current = { tags: s.tags, dev, out: same ? c.out : next };
    return cache.current.out;
  });
}

export function DeviceNode({ d, x, y, w, h, live, tagsOn, lost, mode, display, place = "below", room = Infinity, selected = false, onPointerDown, renaming = false, onStartRename, onRename, onCancelRename, onOpenPanel, onPick }: {
  d: CanvasDeviceDto; x: number; y: number; w: number; h: number; place?: "below" | "above"; room?: number;
  /** 这台设备的全部读数（还没按「画布上显示」筛） */
  live: DeviceDto | undefined;
  /** 要不要显示实时读数（部署着才显示） */
  tagsOn: boolean; lost: boolean; mode: NodeMode; display: DisplayOptions;
  onOpenPanel?: () => void; onPick?: Pick;
  selected?: boolean; onPointerDown?: (e: React.PointerEvent) => void;
  renaming?: boolean; onStartRename?: () => void; onRename?: (name: string) => string | null; onCancelRename?: () => void;
}) {
  const tags = useDeviceTags(d.id, live, tagsOn);
  const img = deviceImage(d.typeName);
  const state = live?.state ?? "Disconnected";
  const isLive = mode === "live";
  const down = isLive && (!live || state === "Disconnected" || state === "Faulted");
  const shown: Shown[] = isLive ? shownTags(tags, display.selected).map((t) => ({ tag: t, ...tagLook(t, lost) })) : [];
  const layout = isLayout(display.layout) ? display.layout : null;
  const side = isSide(layout);
  const note = shown.map((s) => s.note).find((n) => n && n !== "模拟") ?? null;
  const simulated = isLive && (live?.simulation ?? false);

  let stateLine: string | null = null;
  if (isLive && state !== "Connected") stateLine = STATE_TEXT[state] + (state === "Faulted" && live?.lastError ? ` · ${live.lastError}` : "");

  return (
    <div style={{ ...css("position: absolute; cursor: move; touch-action: none"), left: x, top: y, width: w, height: h }} onPointerDown={onPointerDown} data-device={d.id}>
      {selected ? (
        // 选中：直角虚线框 + 四角小手柄 + 上面一个写着大小的小标签（2026-12-13 用户定：选中要用虚线）。手柄只是标记，不能拖。
        <div aria-hidden="true" style={css("position: absolute; inset: -6px; border: 1.5px dashed var(--ind); border-radius: 1px; pointer-events: none; z-index: 1")}>
          {(["left: -5px; top: -5px", "right: -5px; top: -5px", "left: -5px; bottom: -5px", "right: -5px; bottom: -5px"] as const).map((at) => (
            <span key={at} style={css("position: absolute; width: 8px; height: 8px; background: #fff; border: 1.5px solid var(--ind); border-radius: 2px; " + at)}></span>
          ))}
          {/* 名字和读数摆在设备上面时，标签放到下面，不压住名字 */}
          <span className="mono" style={{ ...css("position: absolute; left: 50%; transform: translateX(-50%); background: var(--ind); color: #fff; font-size: 10.5px; font-weight: 600; line-height: 1.5; padding: 1px 6px; border-radius: 4px; white-space: nowrap"), ...(place === "above" ? { bottom: -25 } : { top: -25 }) }}>
            {Math.round(d.width)} × {Math.round(d.height)}
          </span>
        </div>
      ) : null}
      {img ? (
        <img src={img} alt="" draggable={false} title={tt("双击打开设备面板")} onDoubleClick={(e) => { e.stopPropagation(); onOpenPanel?.(); }} style={{ ...css("object-fit: contain; display: block; position: relative"), width: w, height: h, ...(down ? css("opacity: .45; filter: grayscale(1);") : {}) }} />
      ) : (
        <div style={{ ...css("position: relative; display: flex; align-items: center; justify-content: center; border-radius: 12px; box-shadow: inset 0 0 0 1.5px var(--edge); background: #fff"), width: w, height: h, opacity: down ? 0.45 : 1 }} title={tt("这种设备还没有设备画 · 双击打开设备面板")}
          onDoubleClick={(e) => { e.stopPropagation(); onOpenPanel?.(); }}>
          <span className="ms line" aria-hidden="true" style={{ fontSize: Math.max(20, Math.min(w, h) * 0.4), color: "var(--faint)" }}>{deviceIcon(live?.category ?? d.category)}</span>
        </div>
      )}
      {/* 挂在上面时整列倒过来排：名字贴着设备，读数在名字上面 */}
      <div style={css(place === "above"
        ? "position: absolute; left: 50%; bottom: calc(100% + 8px); transform: translateX(-50%); width: max-content; display: flex; flex-direction: column-reverse; align-items: center; gap: 4px"
        : "position: absolute; left: 50%; top: calc(100% + 8px); transform: translateX(-50%); width: max-content; display: flex; flex-direction: column; align-items: center")}>
        {renaming && onRename ? (
          <RenameBox name={d.name} onRename={onRename} onCancel={() => onCancelRename?.()} />
        ) : (
          <div style={css("display: flex; align-items: center; gap: 6px; font-size: 11.5px; color: #8A909B; white-space: nowrap")}
            title={(live ? `${d.typeName} · ${state}` : d.typeName) + tt(" · 双击名字改名")}
            onDoubleClick={(e) => { e.stopPropagation(); onStartRename?.(); }}>
            {isLive ? <span style={{ ...css("width: 6px; height: 6px; border-radius: 50%"), background: lost ? "var(--faint)" : DOT[state] ?? "var(--faint)" }}></span> : null}
            <span style={selected ? css("color: var(--ind-deep); font-weight: 600") : undefined}>{d.name}</span>
            {simulated ? <span style={css("color: #B4B9C2")}>{tt("· 模拟")}</span> : null}
          </div>
        )}
        {mode === "new" ? <div style={css("font-size: 10.5px; color: #B4B9C2; margin-top: 4px; white-space: nowrap")}>{tt("还没部署")}</div> : null}
        {isLive && !down && !side ? <ReadingsBlock shown={shown} layout={layout} main={display.main} room={room} onPick={onPick} /> : null}
        {down && live ? <LastReadings shown={shown} /> : null}
        {stateLine ? <div style={{ ...css("font-size: 10.5px; margin-top: 6px; white-space: nowrap; max-width: 260px; overflow: hidden; text-overflow: ellipsis"), color: state === "Faulted" ? "var(--red)" : "var(--amber)" }} title={stateLine}>{stateLine}</div> : null}
        {isLive && !down && note ? <div style={css("font-size: 10.5px; color: var(--amber); margin-top: 6px; white-space: nowrap")}>{note}</div> : null}
      </div>
      {isLive && !down && side ? (
        <div style={css("position: absolute; left: calc(100% + 16px); top: 50%; transform: translateY(-50%); width: max-content")} onPointerDown={(e) => e.stopPropagation()}>
          <ReadingsBlock shown={shown} layout={layout} main={display.main} onPick={onPick} />
        </div>
      ) : null}
    </div>
  );
}

/** 就地改名：回车改，Esc 不改，点别处也算改。名字不能用时说为什么，不关。 */
function RenameBox({ name, onRename, onCancel }: { name: string; onRename: (name: string) => string | null; onCancel: () => void }) {
  const [v, setV] = useState(name);
  const [why, setWhy] = useState<string | null>(null);
  const done = useRef(false);
  const commit = () => {
    if (done.current) return;
    if (v.trim() === name) { done.current = true; onCancel(); return; }
    const err = onRename(v);
    if (err) setWhy(err);
    else done.current = true;
  };
  return (
    <div style={css("display: flex; flex-direction: column; align-items: center; gap: 3px")} onPointerDown={(e) => e.stopPropagation()}>
      <input autoFocus value={v} aria-label={tt("设备名字")} onFocus={(e) => e.currentTarget.select()}
        onChange={(e) => { setV(e.target.value); setWhy(null); }}
        onKeyDown={(e) => {
          e.stopPropagation();
          if (e.key === "Enter") commit();
          else if (e.key === "Escape") { done.current = true; onCancel(); }
        }}
        onBlur={commit}
        style={css("width: 150px; height: 26px; padding: 0 8px; border: 0; outline: none; border-radius: 8px; background: #fff; box-shadow: inset 0 0 0 1.5px var(--ind), 0 0 0 3px rgba(31,49,87,0.14); font: inherit; font-size: 12px; text-align: center")} />
      {why ? <div style={css("font-size: 10.5px; color: var(--red); white-space: nowrap")}>{why}</div> : null}
    </div>
  );
}

export function label(t: TagDto) {
  return t.displayName || t.name;
}

/** 设备没连上时：不当正常读数显示，只灰着写一行「上次 …」（照画板通讯中断的那台）。 */
function LastReadings({ shown }: { shown: Shown[] }) {
  const first = shown.find((s) => s.tag.value !== null && s.tag.value !== undefined);
  if (!first) return null;
  return <div style={css("font-size: 10px; color: #B4B9C2; white-space: nowrap; margin-top: 4px")}>{`上次 ${label(first.tag)} ${first.text}${first.tag.unit ? " " + first.tag.unit : ""}`}</div>;
}

// ---- 读数排法（画板 Helm-StyleLib 的 8 种；存档里 DeviceDisplayOptions[设备].Layout 存 key） ----

export type LayoutKey = "grid" | "line" | "main" | "row" | "list" | "side-list" | "side-main" | "side-stack";
export const LAYOUTS: { key: LayoutKey; name: string; hint: string }[] = [
  { key: "grid", name: "主读数 + 网格", hint: "一个放大，其余小字成网格" },
  { key: "line", name: "主读数 + 一行", hint: "一个放大，其余挤成一行" },
  { key: "main", name: "只有主读数", hint: "最干净，其余点开再看" },
  { key: "row", name: "一排关键数", hint: "三个中号数横排" },
  { key: "list", name: "两列清单", hint: "名字和数字左右对齐" },
  { key: "side-list", name: "侧边数列", hint: "细线靠着设备，数字右对齐" },
  { key: "side-main", name: "侧边主读数", hint: "数字放设备右边" },
  { key: "side-stack", name: "侧边堆叠", hint: "三个中号数竖着叠" },
];
export function isLayout(k: string | null | undefined): k is LayoutKey {
  return !!k && LAYOUTS.some((l) => l.key === k);
}
export function isSide(k: LayoutKey | null): boolean {
  return k === "side-list" || k === "side-main" || k === "side-stack";
}

/** 没设过排法时按读数个数自动挑（原来画布的规则）：1 个只有主读数；2–3 个一排；4 个以上有温度（或选了主读数）主读数 + 网格；否则两列清单。 */
export function autoLayout(shown: Shown[], main: string | null): LayoutKey {
  if (shown.length <= 1) return "main";
  if (shown.length <= 3) return "row";
  if ((main && shown.some((s) => s.tag.name === main)) || shown.some((s) => s.tag.unit === "℃")) return "grid";
  return "list";
}

/** 主读数：选过的那个；没选过就是第一个温度，没有温度就是第一个。 */
export function pickMain(shown: Shown[], main: string | null): Shown | undefined {
  return shown.find((s) => s.tag.name === main) ?? shown.find((s) => s.tag.unit === "℃") ?? shown[0];
}

/** 画布上这台设备显示哪些读数：选过的按选的（包括驱动里没中文名的量）；没选过就按自动规则（visibleTags）。 */
export function shownTags(tags: TagDto[], selected: string[] | null): TagDto[] {
  return selected ? tags.filter((t) => selected.includes(t.name)) : visibleTags(tags);
}

export type Pick = (tag: TagDto, at: DOMRect) => void;

function pickable(s: Shown, onPick: Pick | undefined) {
  if (!onPick) return {};
  return {
    onClick: (e: React.MouseEvent<HTMLElement>) => {
      e.stopPropagation();
      const r = e.currentTarget.getBoundingClientRect();
      onPick(s.tag, r.width ? r : (e.target as HTMLElement).getBoundingClientRect());
    },
    title: `${label(s.tag)} · 点开看曲线`,
    style: { cursor: "pointer" } as React.CSSProperties,
  };
}

function Unit({ s, main = false }: { s: Shown; main?: boolean }) {
  return s.tag.unit ? <span style={{ ...css("font-size: 10px; margin-left: 2px"), color: main && s.color !== "var(--text)" ? s.color : "#8A909B" }}>{s.tag.unit}</span> : null;
}

/** 读数那一块（画布上的设备和「画布上显示」的预览共用）。 */
export function ReadingsBlock({ shown, layout, main, room = Infinity, onPick }: {
  shown: Shown[]; layout: LayoutKey | null; main: string | null; room?: number; onPick?: Pick;
}) {
  if (shown.length === 0) return <div style={css("font-size: 11px; color: #B4B9C2; margin-top: 4px")}>{tt("这台设备没有可读的数")}</div>;
  const kind = layout ?? autoLayout(shown, main);
  const m = pickMain(shown, main)!;
  const rest = shown.filter((s) => s !== m);
  const ordered = [m, ...rest];
  const p = (s: Shown) => pickable(s, onPick);

  if (kind === "main") {
    return (
      <div style={css("text-align: center; margin-top: 6px")}>
        <div {...p(m)}>
          <div style={css("font-size: 10px; color: #B4B9C2; white-space: nowrap")}>{label(m.tag)}</div>
          <span style={{ ...css(NUM + "; font-size: 30px; line-height: 1"), color: m.color }}>{m.text}</span>
          <Unit s={m} main />
        </div>
      </div>
    );
  }

  if (kind === "grid" || kind === "line") {
    return (
      <div style={css("margin-top: 6px")}>
        <div {...p(m)}>
          <div style={css("font-size: 10px; color: #B4B9C2; white-space: nowrap")}>{label(m.tag)}</div>
          <span style={{ ...css(NUM + "; font-size: 28px; line-height: 1"), color: m.color }}>{m.text}</span>
          <Unit s={m} main />
        </div>
        {kind === "grid" ? (
          rest.length ? (
            <div style={css("display: grid; grid-template-columns: repeat(4, auto); gap: 6px 14px; margin-top: 8px")}>
              {rest.map((s) => (
                <div {...p(s)} key={s.tag.tag}>
                  <div style={css("display: flex; flex-direction: column")}>
                    <span style={css("font-size: 9.5px; color: #B4B9C2; white-space: nowrap")}>{label(s.tag) + (s.tag.unit && s.tag.unit !== m.tag.unit ? " " + s.tag.unit : "")}</span>
                    <span style={{ ...css(NUM + "; font-size: 12px"), color: s.color }}>{s.text}</span>
                  </div>
                </div>
              ))}
            </div>
          ) : null
        ) : rest.length ? (
          <div style={css("font-size: 11.5px; margin-top: 6px; white-space: nowrap")}>
            {rest.slice(0, 4).map((s, i) => (
              <span key={s.tag.tag}>
                {i > 0 ? " · " : ""}
                <span {...p(s)}>
                  <span style={css("color: #B4B9C2")}>{label(s.tag)}</span>{" "}
                  <span style={{ ...css(NUM), color: s.color }}>{s.text}</span>
                </span>
              </span>
            ))}
            {rest.length > 4 ? <span style={css("color: #B4B9C2")}>{` +${rest.length - 4}`}</span> : null}
          </div>
        ) : null}
      </div>
    );
  }

  if (kind === "row" || kind === "side-stack") {
    const top = ordered.slice(0, 3);
    const more = ordered.length - top.length;
    const side = kind === "side-stack";
    return (
      <div style={css(side ? "" : "margin-top: 8px")}>
        <div style={css(side ? "display: flex; flex-direction: column; gap: 8px" : "display: flex; gap: 20px")}>
          {top.map((s) => (
            <div {...p(s)} key={s.tag.tag}>
              {side ? <div style={css("font-size: 10px; color: #B4B9C2; white-space: nowrap")}>{label(s.tag)}</div> : null}
              <div style={css(side ? "" : "text-align: center")}>
                <span style={{ ...css(NUM + "; font-size: 20px; line-height: 1"), color: s.color }}>{s.text}</span>
                <Unit s={s} />
                {side ? null : <div style={css("font-size: 10px; color: #B4B9C2; white-space: nowrap")}>{label(s.tag)}</div>}
              </div>
            </div>
          ))}
        </div>
        {more > 0 ? <div style={css(side ? "font-size: 10.5px; color: #B4B9C2; margin-top: 8px" : "font-size: 10.5px; color: #B4B9C2; text-align: center; margin-top: 6px")}>{`还有 ${more} 个`}</div> : null}
      </div>
    );
  }

  if (kind === "side-main") {
    return (
      <div>
        <div {...p(m)}>
          <div style={css("font-size: 10px; color: #B4B9C2; white-space: nowrap")}>{label(m.tag)}</div>
          <span style={{ ...css(NUM + "; font-size: 32px; line-height: 1"), color: m.color }}>{m.text}</span>
          <Unit s={m} main />
        </div>
        {rest.length ? (
          <div style={css("display: grid; grid-template-columns: repeat(3, auto); gap: 6px 14px; margin-top: 10px")}>
            {rest.map((s) => (
              <div {...p(s)} key={s.tag.tag}>
                <div style={css("display: flex; flex-direction: column")}>
                  <span style={css("font-size: 9.5px; color: #B4B9C2; white-space: nowrap")}>{label(s.tag) + (s.tag.unit && s.tag.unit !== m.tag.unit ? " " + s.tag.unit : "")}</span>
                  <span style={{ ...css(NUM + "; font-size: 12px"), color: s.color }}>{s.text}</span>
                </div>
              </div>
            ))}
          </div>
        ) : null}
      </div>
    );
  }

  if (kind === "side-list") {
    return (
      <div style={css("border-left: 1px solid #E2E4E9; padding-left: 12px; display: grid; grid-template-columns: auto auto auto; column-gap: 8px; align-items: baseline")}>
        {ordered.map((s) => (
          <div {...p(s)} key={s.tag.tag} style={{ display: "contents", cursor: onPick ? "pointer" : undefined }}>
            <span style={css("font-size: 10.5px; color: #B4B9C2; white-space: nowrap; line-height: 19px")}>{label(s.tag)}</span>
            <span style={{ ...css(NUM + "; font-size: 13px; text-align: right; line-height: 19px"), color: s.color }}>{s.text}</span>
            <span style={css("font-size: 9.5px; color: #B4B9C2; line-height: 19px")}>{s.tag.unit}</span>
          </div>
        ))}
      </div>
    );
  }

  return (
    // 两列清单太宽、和旁边设备的读数会叠上时排成一列
    <div style={css(room < 380 ? "display: grid; grid-template-columns: 1fr; gap: 0 16px; margin-top: 6px" : "display: grid; grid-template-columns: 1fr 1fr; gap: 0 16px; margin-top: 6px")}>
      {ordered.map((s) => (
        <div {...p(s)} key={s.tag.tag}>
          <div style={css("display: flex; justify-content: space-between; gap: 10px; font-size: 11.5px; line-height: 20px")}>
            <span style={css("color: #B4B9C2; white-space: nowrap")}>{label(s.tag) + (s.tag.unit ? " " + s.tag.unit : "")}</span>
            <span style={{ ...css(NUM), color: s.color }}>{s.text}</span>
          </div>
        </div>
      ))}
    </div>
  );
}
