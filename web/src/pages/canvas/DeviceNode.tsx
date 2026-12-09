import { useRef, useState } from "react";
import { css } from "../../design/css";
import { t as tt } from "../../i18n";
import type { CanvasDeviceDto, DeviceDto, TagDto } from "../../api/types";
import { tagLook } from "../../app/format";
import { deviceIcon, deviceImage } from "../../app/deviceImages";

/**
 * 画布上的一台设备：平面设备画 + 名字和状态点 + 下面的实时读数（照 Helm-MixCanvas 画板的几种读数排法）。
 * 读数怎么排（画板里是在属性框里选的，Runtime 没存这个，这里按读数的个数自动挑）：
 *   1 个 → 只有主读数；2–3 个 → 一排关键数；4 个以上、有温度 → 主读数（第一个温度）+ 网格；4 个以上、没温度 → 两列清单。
 * 过期 / 断了的值用 tagLook 变灰，并在下面写一句为什么。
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

type Shown = { tag: TagDto; text: string; color: string; note: string | null };

/**
 * mode：live = 部署着的项目里、Runtime 有这台设备（显示状态点和读数）；
 * new = 部署着的项目里、Runtime 还没有（刚放上去、还没部署）；plain = 这个项目没部署（不显示读数，也不编）。
 */
export type NodeMode = "live" | "new" | "plain";

export function DeviceNode({ d, x, y, w, h, live, tags, lost, mode, place = "below", room = Infinity, selected = false, onPointerDown, renaming = false, onStartRename, onRename, onCancelRename }: {
  d: CanvasDeviceDto; x: number; y: number; w: number; h: number; place?: "below" | "above"; room?: number;
  live: DeviceDto | undefined; tags: TagDto[]; lost: boolean; mode: NodeMode;
  selected?: boolean; onPointerDown?: (e: React.PointerEvent) => void;
  renaming?: boolean; onStartRename?: () => void; onRename?: (name: string) => string | null; onCancelRename?: () => void;
}) {
  const img = deviceImage(d.typeName);
  const state = live?.state ?? "Disconnected";
  const isLive = mode === "live";
  const down = isLive && (!live || state === "Disconnected" || state === "Faulted");
  const shown: Shown[] = isLive ? tags.map((t) => ({ tag: t, ...tagLook(t, lost) })) : [];
  const note = shown.map((s) => s.note).find((n) => n && n !== "模拟") ?? null;
  const simulated = isLive && (live?.simulation ?? false);

  let stateLine: string | null = null;
  if (isLive && state !== "Connected") stateLine = STATE_TEXT[state] + (state === "Faulted" && live?.lastError ? ` · ${live.lastError}` : "");

  return (
    <div style={{ ...css("position: absolute; cursor: move; touch-action: none"), left: x, top: y, width: w, height: h }} onPointerDown={onPointerDown} data-device={d.id}>
      {selected ? <div aria-hidden="true" style={css("position: absolute; inset: -6px; border-radius: 12px; box-shadow: 0 0 0 1.5px var(--ind); background: rgba(164,22,38,0.04); pointer-events: none")}></div> : null}
      {img ? (
        <img src={img} alt="" draggable={false} style={{ ...css("object-fit: contain; display: block; position: relative"), width: w, height: h, ...(down ? css("opacity: .45; filter: grayscale(1);") : {}) }} />
      ) : (
        <div style={{ ...css("position: relative; display: flex; align-items: center; justify-content: center; border-radius: 12px; box-shadow: inset 0 0 0 1.5px var(--edge); background: #fff"), width: w, height: h, opacity: down ? 0.45 : 1 }} title={tt("这种设备还没有设备画")}>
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
        {isLive && !down ? <Readings shown={shown} room={room} /> : null}
        {down && live ? <LastReadings shown={shown} /> : null}
        {stateLine ? <div style={{ ...css("font-size: 10.5px; margin-top: 6px; white-space: nowrap; max-width: 260px; overflow: hidden; text-overflow: ellipsis"), color: state === "Faulted" ? "var(--red)" : "var(--amber)" }} title={stateLine}>{stateLine}</div> : null}
        {isLive && !down && note ? <div style={css("font-size: 10.5px; color: var(--amber); margin-top: 6px; white-space: nowrap")}>{note}</div> : null}
      </div>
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
        style={css("width: 150px; height: 26px; padding: 0 8px; border: 0; outline: none; border-radius: 8px; background: #fff; box-shadow: inset 0 0 0 1.5px var(--ind), 0 0 0 3px rgba(164,22,38,0.14); font: inherit; font-size: 12px; text-align: center")} />
      {why ? <div style={css("font-size: 10.5px; color: var(--red); white-space: nowrap")}>{why}</div> : null}
    </div>
  );
}

function label(t: TagDto) {
  return t.displayName || t.name;
}

/** 设备没连上时：不当正常读数显示，只灰着写一行「上次 …」（照画板通讯中断的那台）。 */
function LastReadings({ shown }: { shown: Shown[] }) {
  const first = shown.find((s) => s.tag.value !== null && s.tag.value !== undefined);
  if (!first) return null;
  return <div style={css("font-size: 10px; color: #B4B9C2; white-space: nowrap; margin-top: 4px")}>{`上次 ${label(first.tag)} ${first.text}${first.tag.unit ? " " + first.tag.unit : ""}`}</div>;
}

function Readings({ shown, room }: { shown: Shown[]; room: number }) {
  if (shown.length === 0) return <div style={css("font-size: 11px; color: #B4B9C2; margin-top: 4px")}>{tt("这台设备没有可读的数")}</div>;

  if (shown.length === 1) {
    const s = shown[0];
    return (
      <div style={css("text-align: center; margin-top: 6px")}>
        <div style={css("font-size: 10px; color: #B4B9C2; white-space: nowrap")}>{label(s.tag)}</div>
        <span style={{ ...css(NUM + "; font-size: 30px; line-height: 1"), color: s.color }}>{s.text}</span>
        {s.tag.unit ? <span style={css("font-size: 10px; color: #8A909B; margin-left: 2px")}>{s.tag.unit}</span> : null}
      </div>
    );
  }

  if (shown.length <= 3) {
    return (
      <div style={css("display: flex; gap: 20px; margin-top: 8px")}>
        {shown.map((s) => (
          <div style={css("text-align: center")} key={s.tag.tag}>
            <span style={{ ...css(NUM + "; font-size: 20px; line-height: 1"), color: s.color }}>{s.text}</span>
            {s.tag.unit ? <span style={css("font-size: 10px; color: #8A909B; margin-left: 2px")}>{s.tag.unit}</span> : null}
            <div style={css("font-size: 10px; color: #B4B9C2; white-space: nowrap")}>{label(s.tag)}</div>
          </div>
        ))}
      </div>
    );
  }

  const main = shown.find((s) => s.tag.unit === "℃");
  if (main) {
    const rest = shown.filter((s) => s !== main);
    return (
      <div style={css("margin-top: 6px")}>
        <div style={css("font-size: 10px; color: #B4B9C2; white-space: nowrap")}>{label(main.tag)}</div>
        <span style={{ ...css(NUM + "; font-size: 28px; line-height: 1"), color: main.color }}>{main.text}</span>
        <span style={css("font-size: 10px; color: #8A909B; margin-left: 2px")}>{main.tag.unit}</span>
        <div style={css("display: grid; grid-template-columns: repeat(4, auto); gap: 6px 14px; margin-top: 8px")}>
          {rest.map((s) => (
            <div style={css("display: flex; flex-direction: column")} key={s.tag.tag}>
              <span style={css("font-size: 9.5px; color: #B4B9C2; white-space: nowrap")}>{label(s.tag) + (s.tag.unit && s.tag.unit !== "℃" ? " " + s.tag.unit : "")}</span>
              <span style={{ ...css(NUM + "; font-size: 12px"), color: s.color }}>{s.text}</span>
            </div>
          ))}
        </div>
      </div>
    );
  }

  return (
    // 两列清单太宽、和旁边设备的读数会叠上时排成一列
    <div style={css(room < 380 ? "display: grid; grid-template-columns: 1fr; gap: 0 16px; margin-top: 6px" : "display: grid; grid-template-columns: 1fr 1fr; gap: 0 16px; margin-top: 6px")}>
      {shown.map((s) => (
        <div style={css("display: flex; justify-content: space-between; gap: 10px; font-size: 11.5px; line-height: 20px")} key={s.tag.tag}>
          <span style={css("color: #B4B9C2; white-space: nowrap")}>{label(s.tag) + (s.tag.unit ? " " + s.tag.unit : "")}</span>
          <span style={{ ...css(NUM), color: s.color }}>{s.text}</span>
        </div>
      ))}
    </div>
  );
}
