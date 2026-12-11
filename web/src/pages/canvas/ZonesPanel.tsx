import { useState } from "react";
import { css } from "../../design/css";
import { t as tt } from "../../i18n";
import { makeZones, MAX_COLS, MAX_ROWS, resizeZones, ZONE_PRESETS, zoneCols, zoneRows, type Zones } from "../../canvas/zones";

/**
 * 「工艺区」小面板（设计稿 docs/design/canvas/Helm-CanvasZones.html）：定几行几列，给每一块起名字。
 * 画布上用虚线分开，名字写在每一块左上角；虚线可以拖。只是画出来给人看的，不影响设备和流程。
 */
type Area = { x0: number; y0: number; w: number; h: number };

function Stepper({ label, value, min, max, onChange }: { label: string; value: number; min: number; max: number; onChange: (v: number) => void }) {
  const btn = "width: 28px; height: 28px; border-radius: 50%; background: var(--track); display: inline-flex; align-items: center; justify-content: center; color: var(--text)";
  return (
    <div style={css("display: flex; align-items: center; height: 36px; border-radius: 10px; box-shadow: inset 0 0 0 1px var(--edge); padding: 0 4px")}>
      <span style={css("font-size: 11.5px; color: var(--muted); padding-left: 8px")}>{tt(label)}</span>
      <span style={css("flex: 1")}></span>
      <button type="button" aria-label={tt(`${label}少一个`)} disabled={value <= min} onClick={() => onChange(value - 1)} style={css(btn)}><span className="ms" aria-hidden="true" style={css("font-size: 16px")}>{"remove"}</span></button>
      <b className="mono" style={css("width: 34px; text-align: center; font-size: 14px")}>{value}</b>
      <button type="button" aria-label={tt(`${label}多一个`)} disabled={value >= max} onClick={() => onChange(value + 1)} style={css(btn)}><span className="ms" aria-hidden="true" style={css("font-size: 16px")}>{"add"}</span></button>
    </div>
  );
}

export function ZonesPanel({ zones, counts, area, onChange, onClose }: {
  zones: Zones | null; counts: number[]; area: () => Area;
  /** 改了（null = 不分区了）；key 一样的连着改算一次撤销 */
  onChange: (z: Zones | null, key: string) => void; onClose: () => void;
}) {
  const [focus, setFocus] = useState<number | null>(null);
  const rows = zones ? zoneRows(zones) : 1, cols = zones ? zoneCols(zones) : 1;
  const resize = (r: number, c: number) => onChange(zones ? resizeZones(zones, r, c) : makeZones(area(), r, c), "zones-size");
  const preset = (r: number, c: number, names: string[]) => {
    const a = zones ? { x0: zones.xs[0], y0: zones.ys[0], w: zones.xs[zones.xs.length - 1] - zones.xs[0], h: zones.ys[zones.ys.length - 1] - zones.ys[0] } : area();
    onChange(makeZones(a, r, c, null, names), "zones-preset");
  };
  const three = !!zones && rows === 1 && cols === 3 && zones.names.join("|") === "进料|反应|后处理";
  const four = !!zones && rows === 2 && cols === 2;
  const seg = (on: boolean) => css(`flex: 1; text-align: center; padding: 5px 0; border-radius: 8px; white-space: nowrap; ${on ? "background: var(--text); color: #fff; font-weight: 600" : "color: var(--text-2)"}`);
  const label = "font-size: 11.5px; color: var(--muted); margin: 12px 0 5px";
  return (
    <div onPointerDown={(e) => e.stopPropagation()} style={css("position: absolute; right: 14px; top: 14px; width: 312px; max-height: calc(100% - 28px); overflow: auto; background: #fff; border-radius: 16px; padding: 14px 16px 12px; box-shadow: 0 16px 40px -12px rgba(16,24,40,0.28), 0 0 0 1px rgba(16,24,40,0.06); z-index: 4; cursor: default")}>
      <div style={css("display: flex; align-items: center; gap: 8px")}>
        <span className="ms" aria-hidden="true" style={css("font-size: 18px")}>{"grid_view"}</span>
        <b style={css("font-size: 14px; font-weight: 600; flex: 1")}>{tt("工艺区")}</b>
        <button type="button" title={tt("收起")} aria-label={tt("收起工艺区")} style={css("color: var(--muted); display: inline-flex")} onClick={onClose}>
          <span className="ms line" aria-hidden="true" style={css("font-size: 16px")}>{"close_fullscreen"}</span>
        </button>
      </div>
      <div style={css("font-size: 11.5px; color: var(--muted); margin-top: 2px")}>{tt("把画布分成几块，每一块起个名字。只是画出来给人看的，不影响设备和流程。")}</div>
      <div style={css(label)}>{tt("分成几块")}</div>
      <div style={css("display: grid; grid-template-columns: 1fr 1fr; gap: 10px")}>
        <Stepper label="行" value={rows} min={1} max={MAX_ROWS} onChange={(v) => resize(v, cols)} />
        <Stepper label="列" value={cols} min={1} max={MAX_COLS} onChange={(v) => resize(rows, v)} />
      </div>
      <div style={css(label)}>{tt("常用的")}</div>
      <div style={css("display: flex; padding: 3px; border-radius: 10px; background: var(--track); font-size: 12px")}>
        <button type="button" style={seg(three)} onClick={() => preset(1, 3, ["进料", "反应", "后处理"])}>{tt("进料 · 反应 · 后处理")}</button>
        <button type="button" style={seg(four && !three)} onClick={() => resize(2, 2)}>{"2 × 2"}</button>
        <button type="button" style={seg(!zones)} onClick={() => onChange(null, "zones-off")}>{tt("不分")}</button>
      </div>
      {zones ? (
        <>
          <div style={css(label)}>{tt("每一块叫什么")}</div>
          <datalist id="mc-zone-names">{ZONE_PRESETS.map((n) => <option key={n} value={n} />)}</datalist>
          {zones.names.map((name, i) => (
            <div key={i} style={css("display: grid; grid-template-columns: 26px 1fr auto; align-items: center; gap: 8px; padding: 5px 0; border-bottom: 1px solid var(--line-soft)")}>
              <span className="mono" style={css("font-size: 11px; color: var(--faint)")}>{String(i + 1).padStart(2, "0")}</span>
              <input value={name} list="mc-zone-names" maxLength={20} placeholder={tt("起个名字，比如 进料")} aria-label={tt(`第 ${i + 1} 块叫什么`)}
                onFocus={() => setFocus(i)} onBlur={() => setFocus(null)} onKeyDown={(e) => e.stopPropagation()}
                onChange={(e) => onChange({ ...zones, names: zones.names.map((n, k) => (k === i ? e.target.value : n)) }, "zones-name-" + i)}
                style={css(`height: 30px; border-radius: 8px; border: 0; outline: none; padding: 0 10px; font-size: 12.5px; font-weight: 500; min-width: 0; width: 100%; box-shadow: inset 0 0 0 ${focus === i ? "1.5px var(--text)" : "1px var(--edge)"}`)} />
              <span style={css("font-size: 11.5px; color: var(--muted); white-space: nowrap")}>{tt(`${counts[i] ?? 0} 台设备`)}</span>
            </div>
          ))}
          <div style={css("font-size: 11.5px; color: var(--faint); margin-top: 8px")}>{tt("画布上的虚线可以拖，每一块大小可以不一样。设备拖到哪一块就算哪一块的。")}</div>
        </>
      ) : <div style={css("font-size: 11.5px; color: var(--faint); margin-top: 10px")}>{tt("现在没分区。把行或列加到 2，或者点一个常用的。")}</div>}
      <div style={css("display: flex; align-items: center; gap: 8px; margin-top: 12px; padding-top: 10px; border-top: 1px solid var(--line-soft)")}>
        {zones ? <button type="button" className="link" style={css("font-size: 12.5px; color: var(--muted)")} onClick={() => onChange(null, "zones-off")}>{tt("不分区了")}</button> : null}
        <span style={css("flex: 1")}></span>
        <button type="button" className="btn primary" style={css("height: 32px; background: var(--text)")} onClick={onClose}>{tt("好了")}</button>
      </div>
    </div>
  );
}
