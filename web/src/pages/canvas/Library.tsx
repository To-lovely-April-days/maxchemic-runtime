import { useMemo, useState } from "react";
import { css } from "../../design/css";
import { t as tt } from "../../i18n";
import type { DeviceTypeDto } from "../../api/types";
import { CATEGORY_NAMES, categoryIcon, deviceIcon, deviceImage } from "../../app/deviceImages";
import { DND_DEVICE } from "./model";

/** 左边的「设备库」：Runtime 装了的驱动类型，按类别分组（从 Helm-MixCanvas 画板拿来）。拖到画布上放一台，点一下放在画布中间。 */
export function Library({ types, error, onCollapse, onAdd }: { types: DeviceTypeDto[] | null; error: string | null; onCollapse: () => void; onAdd: (t: DeviceTypeDto) => void }) {
  const [q, setQ] = useState("");
  // 默认展开前两组（和画板一样，前几组打开、后面收着）；用户点过的按用户的来
  const [open, setOpen] = useState<Record<string, boolean>>({});

  const groups = useMemo(() => {
    const key = q.trim().toLowerCase();
    const list = (types ?? []).filter((t) => !key || t.name.toLowerCase().includes(key) || t.typeName.toLowerCase().includes(key) || t.manufacturer.toLowerCase().includes(key));
    const order = Object.keys(CATEGORY_NAMES);
    const by = new Map<string, DeviceTypeDto[]>();
    for (const t of list) {
      const c = t.category || "Other";
      if (!by.has(c)) by.set(c, []);
      by.get(c)!.push(t);
    }
    const rank = (c: string) => (order.includes(c) ? order.indexOf(c) : order.length);
    return [...by.entries()].sort((a, b) => rank(a[0]) - rank(b[0]) || a[0].localeCompare(b[0]));
  }, [types, q]);

  const searching = q.trim() !== "";

  return (
    <section className="card mc-lib" aria-labelledby="h-lib" style={css("width: 356px; flex: none; display: flex; flex-direction: column; min-height: 0; padding-bottom: 0")}>
      <div style={css("display: flex; align-items: center; gap: 8px; margin-bottom: 10px")}>
        <h3 id="h-lib" style={css("margin: 0; flex: 1")}>{tt("设备库")}</h3>{" "}
        <span className="muted" style={css("font-size: 12px")}>{types ? `${types.length} 种` : ""}</span>{" "}
        <button type="button" className="round line" style={css("width: 32px; height: 32px")} title={tt("收起设备库")} aria-label={tt("收起设备库")} onClick={onCollapse}>
          <span className="ms line" aria-hidden="true" style={css("font-size: 18px;")}>{"left_panel_close"}</span>
        </button>
      </div>{" "}
      <div className="pv" style={css("margin-bottom: 8px; height: 42px; flex: none")}>
        <span className="ms line" aria-hidden="true" style={css("font-size: 18px; color: var(--muted)")}>{"search"}</span>
        <input placeholder={tt("搜设备")} aria-label={tt("搜设备")} style={css("font-family: inherit; font-weight: 400")} value={q} onChange={(e) => setQ(e.target.value)} />
      </div>{" "}
      <div style={css("flex: 1 1 auto; min-height: 0; overflow: auto")}>
        {error ? <div className="muted" style={css("font-size: 12px; padding: 10px 4px")}>{`设备库读不出来：${error}`}</div> : null}
        {!error && !types ? <div className="muted" style={css("font-size: 12px; padding: 10px 4px")}>{tt("正在读设备库…")}</div> : null}
        {types && groups.length === 0 ? <div className="muted" style={css("font-size: 12px; padding: 10px 4px")}>{searching ? tt("没有找到这样的设备") : tt("Runtime 里还没有装驱动")}</div> : null}
        {groups.map(([cat, list], i) => {
          const expanded = searching || (open[cat] ?? i < 2);
          return (
            <div className="grp" key={cat}>
              <div className="ghead" role="button" tabIndex={0} aria-expanded={expanded} style={css("cursor: pointer")}
                onClick={() => setOpen((o) => ({ ...o, [cat]: !expanded }))}
                onKeyDown={(e) => { if (e.key === "Enter" || e.key === " ") { e.preventDefault(); setOpen((o) => ({ ...o, [cat]: !expanded })); } }}>
                <span style={css("flex: 1; min-width: 0; display: flex; align-items: center")}>
                  {categoryIcon(cat) ? <img src={categoryIcon(cat)!} alt="" draggable={false} style={css("width: 20px; height: 20px; object-fit: contain; margin-right: 10px; flex: none")} /> : null}
                  <b>{CATEGORY_NAMES[cat] ?? tt("其他")}</b>
                  <span className="gsub">{String(list.length)}</span>
                </span>
                <span className="ms line" aria-hidden="true" style={css("font-size: 20px; color: var(--muted)")}>{expanded ? "expand_more" : "chevron_right"}</span>
              </div>
              {expanded ? (
                <div className="dgrid">
                  {list.map((t) => {
                    const img = deviceImage(t.typeName);
                    return (
                      <div role="button" tabIndex={0} className="dsym" key={t.typeName} title={`拖到画布：${t.name} · ${t.manufacturer}（点一下放在画布中间）`} draggable
                        onDragStart={(e) => {
                          e.dataTransfer.setData(DND_DEVICE, JSON.stringify({ typeName: t.typeName, name: t.name, category: t.category }));
                          e.dataTransfer.effectAllowed = "copy";
                        }}
                        onClick={() => onAdd(t)}
                        onKeyDown={(e) => { if (e.key === "Enter" || e.key === " ") { e.preventDefault(); onAdd(t); } }}>
                        <span className="dc">
                          {img ? <img src={img} alt="" draggable={false} /> : <span className="ms line" aria-hidden="true" style={css("font-size: 26px; color: var(--faint)")}>{deviceIcon(t.category)}</span>}
                        </span>
                        <span className="dn">{t.name}</span>
                      </div>
                    );
                  })}
                </div>
              ) : null}
            </div>
          );
        })}
      </div>
    </section>
  );
}
