import { useMemo, useState, type ReactElement } from "react";
import { css } from "../../../design/css";
import { t as tt } from "../../../i18n";
import { useLive, useRuntimeLost, useTagSubscription } from "../../../api/live";
import type { CanvasDeviceDto, DeviceDto, DeviceTypeDto, TagDto } from "../../../api/types";
import { clock, tagLook } from "../../../app/format";
import { deviceIcon, deviceImage } from "../../../app/deviceImages";
import { displayOf, type Canvas, type DisplayOptions } from "../../../canvas/archive";
import { LAYOUTS, ReadingsBlock, autoLayout, isLayout, isSide, label, pickMain, shownTags, type LayoutKey, type Shown } from "../DeviceNode";
import { allTagsOf, DOT } from "./common";

/**
 * 「画布上显示」（画板 Helm-DevShow）：勾哪些读数上画布、哪个是主读数、怎么排（8 种，画板 Helm-StyleLib）。
 * 读数来自 Runtime 的 Tag（「设备ID.参数」）：Runtime 按驱动的采集清单定时读，不是按命令读，所以左边不列命令，只说读数从哪来。
 * 项目没部署时用驱动的采集清单（DeviceTypeDto.collectableParameters）列名字，没有值。
 * 「保存，回到画布」= 画布的一次改动（能撤销，跟着项目一起存）。
 */

/** 排法的小图（画板原样） */
const ICONS: Record<LayoutKey, ReactElement> = {
  grid: (
    <>
      <rect x="18" y="3" width="20" height="14" rx="3" fill="#D5D8DE" />
      <rect x="17" y="20" width="16" height="5" rx="1.5" fill="#9AA1AC" />
      <rect x="10" y="28" width="7" height="2.4" rx="1.5" fill="#C9CDD3" />
      <rect x="19" y="28" width="7" height="2.4" rx="1.5" fill="#C9CDD3" />
      <rect x="28" y="28" width="7" height="2.4" rx="1.5" fill="#C9CDD3" />
      <rect x="37" y="28" width="7" height="2.4" rx="1.5" fill="#C9CDD3" />
      <rect x="10" y="33" width="7" height="2.4" rx="1.5" fill="#C9CDD3" />
      <rect x="19" y="33" width="7" height="2.4" rx="1.5" fill="#C9CDD3" />
      <rect x="28" y="33" width="7" height="2.4" rx="1.5" fill="#C9CDD3" />
    </>
  ),
  line: (
    <>
      <rect x="18" y="3" width="20" height="14" rx="3" fill="#D5D8DE" />
      <rect x="19" y="21" width="18" height="5.5" rx="1.5" fill="#9AA1AC" />
      <rect x="9" y="31" width="38" height="2.4" rx="1.5" fill="#C9CDD3" />
    </>
  ),
  main: (
    <>
      <rect x="18" y="3" width="20" height="14" rx="3" fill="#D5D8DE" />
      <rect x="17" y="22" width="22" height="7" rx="1.5" fill="#9AA1AC" />
    </>
  ),
  row: (
    <>
      <rect x="18" y="3" width="20" height="14" rx="3" fill="#D5D8DE" />
      <rect x="8" y="22" width="11" height="4.5" rx="1.5" fill="#9AA1AC" />
      <rect x="22" y="22" width="11" height="4.5" rx="1.5" fill="#9AA1AC" />
      <rect x="36" y="22" width="11" height="4.5" rx="1.5" fill="#9AA1AC" />
      <rect x="20" y="31" width="16" height="2" rx="1.5" fill="#C9CDD3" />
    </>
  ),
  list: (
    <>
      <rect x="18" y="3" width="20" height="14" rx="3" fill="#D5D8DE" />
      <rect x="8" y="21.0" width="18" height="2.4" rx="1.5" fill="#9AA1AC" />
      <rect x="30" y="21.0" width="18" height="2.4" rx="1.5" fill="#C9CDD3" />
      <rect x="8" y="25.5" width="18" height="2.4" rx="1.5" fill="#C9CDD3" />
      <rect x="30" y="25.5" width="18" height="2.4" rx="1.5" fill="#C9CDD3" />
      <rect x="8" y="30.0" width="18" height="2.4" rx="1.5" fill="#C9CDD3" />
      <rect x="30" y="30.0" width="18" height="2.4" rx="1.5" fill="#C9CDD3" />
      <rect x="8" y="34.5" width="18" height="2.4" rx="1.5" fill="#C9CDD3" />
      <rect x="30" y="34.5" width="18" height="2.4" rx="1.5" fill="#C9CDD3" />
    </>
  ),
  "side-list": (
    <>
      <rect x="4" y="9" width="20" height="16" rx="3" fill="#D5D8DE" />
      <line x1="29" y1="6" x2="29" y2="34" stroke="#C9CDD3" strokeWidth="1" />
      {[7, 12, 17, 22, 27, 32].map((y) => (
        <g key={y}>
          <rect x="33" y={y} width="6" height="2" rx="1.5" fill="#C9CDD3" />
          <rect x="42" y={y} width="10" height="2.4" rx="1.5" fill="#9AA1AC" />
        </g>
      ))}
    </>
  ),
  "side-main": (
    <>
      <rect x="4" y="9" width="20" height="16" rx="3" fill="#D5D8DE" />
      <rect x="30" y="8" width="20" height="6" rx="1.5" fill="#9AA1AC" />
      <rect x="30" y="18" width="6" height="2.4" rx="1.5" fill="#C9CDD3" />
      <rect x="38" y="18" width="6" height="2.4" rx="1.5" fill="#C9CDD3" />
      <rect x="46" y="18" width="6" height="2.4" rx="1.5" fill="#C9CDD3" />
      <rect x="30" y="23" width="6" height="2.4" rx="1.5" fill="#C9CDD3" />
      <rect x="38" y="23" width="6" height="2.4" rx="1.5" fill="#C9CDD3" />
    </>
  ),
  "side-stack": (
    <>
      <rect x="4" y="9" width="20" height="16" rx="3" fill="#D5D8DE" />
      <rect x="30" y="7" width="14" height="4.5" rx="1.5" fill="#9AA1AC" />
      <rect x="30" y="16" width="14" height="4.5" rx="1.5" fill="#9AA1AC" />
      <rect x="30" y="25" width="14" height="4.5" rx="1.5" fill="#9AA1AC" />
    </>
  ),
};

type Row = { name: string; displayName: string; unit: string; tag: TagDto | null };

const GRID = "grid-template-columns: 16px 96px 1fr auto 24px";

export function ShowTab({ d, type, canvas, deployed, live, onClose, onSave }: {
  d: CanvasDeviceDto; type: DeviceTypeDto | undefined; canvas: Canvas; deployed: boolean; live: DeviceDto | undefined;
  onClose: () => void; onSave: (opts: DisplayOptions) => void;
}) {
  const orig = displayOf(canvas, d.id);
  useTagSubscription(live ? [d.id] : []);
  const tagMap = useLive((s) => s.tags);
  const lost = useRuntimeLost();
  const tags = useMemo(() => (live ? allTagsOf(d.id, tagMap, live) : []), [live, d.id, tagMap]);

  // 读数清单：有实时 Tag 用 Tag；项目没部署用驱动的采集清单（只有名字）
  const source: "tags" | "driver" | "none" = tags.length ? "tags" : !deployed && type?.collectableParameters.length ? "driver" : "none";
  const rows: Row[] = source === "tags"
    ? tags.map((t) => ({ name: t.name, displayName: t.displayName, unit: t.unit, tag: t }))
    : source === "driver" ? type!.collectableParameters.map((p) => ({ name: p.name, displayName: p.displayName, unit: p.unit, tag: null })) : [];
  const asTag = (r: Row): TagDto => r.tag ?? { tag: `${d.id}.${r.name}`, deviceId: d.id, name: r.name, displayName: r.displayName, unit: r.unit, value: null, timestamp: "", quality: "Good" };
  const autoSel = shownTags(rows.map(asTag), null).map((t) => t.name);

  const [sel, setSel] = useState<string[] | null>(null); // null = 还没动过
  const [main, setMain] = useState<string | null | undefined>(undefined); // undefined = 还没动过
  const [layout, setLayout] = useState<LayoutKey | null>(isLayout(orig.layout) ? orig.layout : null);

  const selected = sel ?? orig.selected ?? autoSel;
  const chosenMain = main === undefined ? orig.main : main;
  const shown: Shown[] = rows.filter((r) => selected.includes(r.name)).map((r) => ({ tag: asTag(r), ...tagLook(r.tag ?? undefined, lost && !!r.tag) }));
  const effMain = pickMain(shown, chosenMain)?.tag.name ?? null;
  const effLayout = layout ?? autoLayout(shown, chosenMain);
  const layoutName = LAYOUTS.find((l) => l.key === effLayout)?.name ?? "";
  const latest = tags.reduce<string | null>((a, t) => (t.timestamp && (!a || t.timestamp > a) ? t.timestamp : a), null);

  const toggle = (name: string) => setSel((prev) => {
    const cur = prev ?? orig.selected ?? autoSel;
    return cur.includes(name) ? cur.filter((x) => x !== name) : rows.map((r) => r.name).filter((n) => n === name || cur.includes(n));
  });
  const changed = sel !== null || main !== undefined || layout !== (isLayout(orig.layout) ? orig.layout : null);
  const isAuto = orig.selected === null && orig.main === null && orig.layout === null;

  const save = () => {
    onSave({
      selected: sel ?? orig.selected,
      main: main === undefined ? orig.main : main && selected.includes(main) ? main : null,
      layout,
    });
    onClose();
  };

  const img = deviceImage(d.typeName);
  const side = isSide(effLayout);
  const nameLine = (
    <div style={css("margin-top: 6px")}>
      <div style={css("display: flex; align-items: center; gap: 6px; font-size: 11.5px; color: #8A909B; white-space: nowrap")}>
        {live ? <span style={{ ...css("width: 6px; height: 6px; border-radius: 50%"), background: DOT[live.state] }}></span> : null}
        {d.name}
      </div>
    </div>
  );
  const picture = img
    ? <img src={img} alt="" style={css("width: 120px; height: 98px; object-fit: contain; display: block")} />
    : <span style={css("width: 120px; height: 98px; border-radius: 12px; box-shadow: inset 0 0 0 1.5px var(--edge); display: flex; align-items: center; justify-content: center")}><span className="ms line" aria-hidden="true" style={css("font-size: 40px; color: var(--faint)")}>{deviceIcon(d.category)}</span></span>;

  return (
    <>
      <div style={css("flex: 1; min-height: 0; display: flex; gap: 0")}>
        <div className="col" style={css("width: 260px; padding: 16px 14px 12px 22px; border-right: 1px solid var(--line-soft)")}>
          <div className="colh">{tt("读数从哪来")}</div>
          <div style={css("overflow: auto; min-height: 0; flex: 1")}>
            <button type="button" className={source === "none" ? "cmd" : "cmd on"}>
              {source === "driver" ? tt("驱动的采集清单") : tt("Runtime 定时采集")}
              <span className="n">{`${selected.filter((n) => rows.some((r) => r.name === n)).length} / ${rows.length}`}</span>
            </button>
          </div>
          <div style={css("font-size: 11.5px; color: var(--faint); padding: 8px 10px 0; line-height: 1.5")}>
            {source === "driver"
              ? tt("项目还没部署：先按驱动的采集清单列名字，部署以后才有数。")
              : tt("Runtime 按驱动的采集清单定时读这些数，画布上显示的就是它们，不用选命令。")}
          </div>
        </div>
        <div className="col" style={css("flex: 1; min-width: 0; padding: 16px 22px 12px")}>
          {rows.length === 0 ? (
            <div style={css("flex: 1; display: flex; flex-direction: column; align-items: center; justify-content: center; gap: 8px; color: var(--muted); font-size: 13px; text-align: center")}>
              <span className="ms line" aria-hidden="true" style={css("font-size: 28px; color: var(--faint)")}>{"sensors_off"}</span>
              {deployed && live ? (type?.collectableParameters.length
                ? tt(`这台设备有 ${type.collectableParameters.length} 个定时采集的读数，但现在一个都还没读到（真机没应答，或者网关还没报数）。读到以后这里会列出来。`)
                : tt("这台设备没有定时采集的读数，画布上不显示数。")) : tt("设备在 Runtime 里建出来以后才知道它有哪些读数")}
            </div>
          ) : (
            <>
              <div className="colh" style={css("color: var(--text); font-size: 14px; font-weight: 600")}>
                {`这台设备有 ${rows.length} 个读数`}
                <span style={css("flex: 1")}></span>
                <button type="button" className="link" onClick={() => setSel(rows.map((r) => r.name))}>{tt("全选")}</button>
                <span style={css("color: var(--line)")}>{"|"}</span>
                <button type="button" className="link" style={css("color: var(--muted)")} onClick={() => setSel([])}>{tt("清除")}</button>
              </div>
              <div style={css("display: grid; " + GRID + "; gap: 12px; padding: 0 12px 6px; font-size: 11px; color: var(--faint)")}>
                <span></span>
                <span>{tt("参数")}</span>
                <span>{tt("说明")}</span>
                <span>
                  {source === "tags" ? <>{tt("上次读到 ·")}{" "}<span className="mono">{clock(latest, true)}</span></> : tt("部署以后才有值")}
                </span>
                <span>{tt("主")}</span>
              </div>
              <div style={css("overflow: auto; min-height: 0; flex: 1")}>
                {rows.map((r) => {
                  const on = selected.includes(r.name);
                  const isMain = on && effMain === r.name;
                  const lk = tagLook(r.tag ?? undefined, lost && !!r.tag);
                  return (
                    <div className="prow" key={r.name} style={css(GRID)} role="checkbox" aria-checked={on} tabIndex={0}
                      onClick={() => toggle(r.name)} onKeyDown={(e) => { if (e.key === " " || e.key === "Enter") { e.preventDefault(); toggle(r.name); } }}>
                      <span className={on ? "cbx on" : "cbx"}>
                        {on ? <span className="ms" aria-hidden="true" style={css("font-size: 13px; color: #fff;")}>{"check"}</span> : null}
                      </span>
                      <span className="pk" style={css("overflow: hidden; text-overflow: ellipsis; white-space: nowrap")} title={r.name}>{r.name}</span>
                      <span className="pd" style={css("overflow: hidden; text-overflow: ellipsis; white-space: nowrap")}>{r.displayName === r.name ? tt("（驱动没写说明）") : r.displayName}</span>
                      <span className="pv2" style={{ color: lk.color === "var(--text)" ? undefined : lk.color }} title={lk.note ?? undefined}>
                        {r.tag ? `${lk.text}${r.unit ? " " + r.unit : ""}` : r.unit ? `— ${r.unit}` : "—"}
                      </span>
                      {on ? (
                        <button type="button" title={tt("设为主读数")} aria-label={`把「${label(asTag(r))}」设为主读数`} aria-pressed={isMain}
                          onClick={(e) => { e.stopPropagation(); setMain(r.name); }}
                          style={css(isMain
                            ? "width: 16px; height: 16px; border-radius: 50%; box-shadow: inset 0 0 0 1.5px #16181D; display: inline-flex; align-items: center; justify-content: center"
                            : "width: 16px; height: 16px; border-radius: 50%; box-shadow: inset 0 0 0 1.5px #BFC4CC; display: inline-flex; align-items: center; justify-content: center")}>
                          {isMain ? <span style={css("width: 8px; height: 8px; border-radius: 50%; background: #16181D")}></span> : null}
                        </button>
                      ) : <span></span>}
                    </div>
                  );
                })}
              </div>
            </>
          )}
        </div>
        <div className="col" style={css("width: 340px; padding: 16px 22px 12px; background: var(--well); border-left: 1px solid var(--line-soft)")}>
          <div className="colh">
            {tt("在画布上怎么排")}
            <span style={css("flex: 1")}></span>
            <button type="button" className="link" style={css(layout === null ? "color: var(--faint)" : "")} disabled={layout === null} onClick={() => setLayout(null)} title={tt("按读数的个数自动挑")}>{tt("自动")}</button>
          </div>
          <div style={css("display: grid; grid-template-columns: repeat(4, 1fr); gap: 10px 6px")}>
            {LAYOUTS.map((l) => {
              const on = layout === l.key;
              return (
                <button type="button" key={l.key} title={`${l.name} · ${l.hint}`} aria-pressed={on} onClick={() => setLayout(l.key)} style={css("display: flex; flex-direction: column; align-items: center; gap: 4px")}>
                  <span style={css(on ? "display: inline-flex; width: 56px; height: 40px; border-radius: 8px; background: #fff; box-shadow: 0 0 0 2px #16181D;" : "display: inline-flex; width: 56px; height: 40px; border-radius: 8px; background: #fff; box-shadow: inset 0 0 0 1px var(--line);")}>
                    <svg width="56" height="40" viewBox="0 0 56 40" aria-hidden="true">{ICONS[l.key]}</svg>
                  </span>
                  <span style={css(on ? "font-size: 10.5px; color: var(--text); font-weight: 600; white-space: nowrap" : "font-size: 10.5px; color: var(--muted); font-weight: 400; white-space: nowrap")}>{tt(l.name)}</span>
                </button>
              );
            })}
          </div>
          <div className="colh" style={css("padding-top: 16px")}>
            {layout ? `预览 · ${layoutName}` : `预览 · 自动（现在是「${layoutName}」）`}
            <span style={css("flex: 1")}></span>
            <span style={css("font-size: 11px; color: var(--faint); white-space: nowrap")}>{tt("按画布 100% 大小")}</span>
          </div>
          <div style={css("flex: 1; min-height: 0; background: #fff; border-radius: 14px; box-shadow: inset 0 0 0 1px #ECEEF2; display: flex; align-items: center; justify-content: center; padding: 10px; overflow: hidden")}>
            {side ? (
              <div style={css("display: inline-flex; align-items: center; gap: 16px")}>
                <div style={css("display: flex; flex-direction: column; align-items: center")}>{picture}{nameLine}</div>
                {shown.length ? <ReadingsBlock shown={shown} layout={effLayout} main={chosenMain} /> : null}
              </div>
            ) : (
              <div style={css("display: inline-flex; flex-direction: column; align-items: center")}>
                {picture}
                {nameLine}
                {shown.length ? <ReadingsBlock shown={shown} layout={effLayout} main={chosenMain} /> : <div style={css("font-size: 11px; color: #B4B9C2; margin-top: 6px")}>{tt("一个都没勾：画布上只显示名字")}</div>}
              </div>
            )}
          </div>
        </div>
      </div>
      <div style={css("display: flex; align-items: center; gap: 10px; padding: 14px 22px; border-top: 1px solid var(--line-soft)")}>
        <span style={css("font-size: 12.5px; color: var(--muted); min-width: 0; white-space: nowrap; overflow: hidden; text-overflow: ellipsis")}>
          {tt("已选")}{" "}
          <b className="mono" style={css("color: var(--text)")}>{String(shown.length)}</b>
          {" "}{`个值${effMain && shown.length ? ` · 主读数 ${label(asTag(rows.find((r) => r.name === effMain)!))}` : ""} · 排法「${layoutName}」${layout ? "" : "（自动）"}`}
          {" · "}{tt("存进画布，跟着项目一起保存")}
        </span>
        <span style={css("flex: 1")}></span>
        {!isAuto ? (
          <button type="button" className="link" style={css("color: var(--muted)")} title={tt("不再单独设置，按读数个数自动排")}
            onClick={() => { onSave({ selected: null, main: null, layout: null }); onClose(); }}>{tt("恢复自动")}</button>
        ) : null}
        <button type="button" className="btn line" onClick={onClose}>{tt("不改")}</button>
        <button type="button" className="btn primary" disabled={!changed || rows.length === 0} onClick={save}>{tt("保存，回到画布")}</button>
      </div>
    </>
  );
}
