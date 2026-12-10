import { useMemo, useState } from "react";
import type { DataViewDto, DeviceDto, ExperimentDetailDto } from "../../api/types";
import { deviceIcon, deviceImage } from "../../app/deviceImages";
import { css } from "../../design/css";
import { t as tt } from "../../i18n";
import { longName, type Field } from "./model";

/** 勾选框（画板 Helm-Data：勾上是黑底白勾，没勾是灰框） */
export function Check({ on }: { on: boolean }) {
  return on ? (
    <span style={css("width: 16px; height: 16px; border-radius: 4px; background: var(--text); display: inline-flex; align-items: center; justify-content: center; flex: none")}>
      <span className="ms" aria-hidden="true" style={css("font-size: 13px; color: #fff;")}>{"check"}</span>
    </span>
  ) : <span style={css("width: 16px; height: 16px; border-radius: 4px; box-shadow: inset 0 0 0 1.5px #BFC4CC; display: inline-block; flex: none")}></span>;
}

/** 一行字段：勾选框、名字、右边是这条线的颜色。可以拖到右边某一格。 */
export function FieldRow({ f, on, color, dash, onToggle, label, draggable = true }: {
  f: Field; on: boolean; color?: string; dash?: boolean; onToggle: () => void; label?: string; draggable?: boolean;
}) {
  return (
    <label draggable={draggable} onDragStart={draggable ? (ev) => { ev.dataTransfer.setData("text/x-field", f.key); ev.dataTransfer.effectAllowed = "move"; } : undefined}
      title={tt(`${longName(f)}${f.unit ? " · " + f.unit : ""} · 记了 ${f.points} 笔`)}
      style={{ ...css("display: flex; align-items: center; gap: 8px; height: 28px; padding: 0 6px; border-radius: 8px; font-size: 12.5px; cursor: pointer"), ...(on ? css("background: #F7F8FA") : {}) }}>
      <input type="checkbox" checked={on} onChange={onToggle} aria-label={label ?? longName(f)} style={css("position: absolute; opacity: 0; width: 0; height: 0")} />
      <Check on={on} />
      <span style={css(on ? "color: var(--text); white-space: nowrap; overflow: hidden; text-overflow: ellipsis; min-width: 0" : "color: var(--text-2); white-space: nowrap; overflow: hidden; text-overflow: ellipsis; min-width: 0")}>{label ?? f.name}</span>
      <span style={css("flex: 1")}></span>
      <span style={{ ...css("width: 14px; flex: none"), ...(on && color ? { borderTop: `2px ${dash ? "dashed" : "solid"} ${color}` } : {}) }}></span>
    </label>
  );
}

/** 设备那一行前面的小圆：设备图（没图用图标），流程变量是黑底图标 */
export function DeviceDot({ typeName, category, lost, vars }: { typeName?: string; category?: string | null; lost?: boolean; vars?: boolean }) {
  if (vars) {
    return (
      <span style={css("width: 26px; height: 26px; border-radius: 50%; background: var(--text); display: inline-flex; align-items: center; justify-content: center; flex: none")}>
        <span className="ms" aria-hidden="true" style={css("font-size: 15px; color: #fff;")}>{"data_object"}</span>
      </span>
    );
  }
  const img = typeName ? deviceImage(typeName) : null;
  return (
    <span style={css("width: 26px; height: 26px; border-radius: 50%; box-shadow: inset 0 0 0 1.5px var(--edge); display: inline-flex; align-items: center; justify-content: center; background: #fff; flex: none")}>
      {img
        ? <img src={img} alt="" style={{ ...css("max-width: 20px; max-height: 18px; object-fit: contain;"), ...(lost ? css("filter: grayscale(1); opacity: .5") : {}) }} />
        : <span className="ms line" aria-hidden="true" style={css("font-size: 15px; color: var(--slate);")}>{deviceIcon(category)}</span>}
    </span>
  );
}

const LOST: DeviceDto["state"][] = ["Disconnected", "Faulted", "Reconnecting"];

/**
 * 左边「字段」：存过的组合、搜索、按设备分组的字段、流程变量。
 * 运行里用到、但这次没记下读数的设备也列出来（灰着）；还在跑的，设备断了写「通讯中断」。
 */
export function Fields({ fields, picked, colorOf, onToggle, onPick, runDevices, liveDevices, live, views, viewsErr, onSaveView, onDeleteView }: {
  fields: Field[];
  picked: string[];
  colorOf: (key: string) => string | undefined;
  onToggle: (key: string) => void;
  onPick: (keys: string[]) => void;
  runDevices: ExperimentDetailDto["devices"];
  liveDevices: DeviceDto[];
  live: boolean;
  views: DataViewDto[] | null;
  viewsErr: string | null;
  onSaveView: (name: string) => Promise<string | null>;
  onDeleteView: (v: DataViewDto) => void;
}) {
  const [q, setQ] = useState("");
  const [closed, setClosed] = useState<Record<string, boolean>>({});
  const [naming, setNaming] = useState<string | null>(null);
  const [saveErr, setSaveErr] = useState<string | null>(null);
  const [note, setNote] = useState<string | null>(null);
  const [hot, setHot] = useState<string | null>(null);

  const groups = useMemo(() => {
    const m = new Map<string, { id: string; name: string; fields: Field[]; vars: boolean }>();
    for (const d of runDevices) m.set(d.deviceId, { id: d.deviceId, name: d.deviceName ?? d.deviceId, fields: [], vars: false });
    for (const f of fields) {
      const id = f.deviceId ?? "\u0000vars";
      if (!m.has(id)) m.set(id, { id, name: f.deviceId ? f.deviceName : "流程变量", fields: [], vars: !f.deviceId });
      m.get(id)!.fields.push(f);
    }
    // 有读数的在前，流程变量放最后
    return [...m.values()].sort((a, b) => Number(a.vars) - Number(b.vars) || Number(!a.fields.length) - Number(!b.fields.length));
  }, [fields, runDevices]);

  const needle = q.trim().toLowerCase();
  const match = (f: Field) => !needle || f.name.toLowerCase().includes(needle) || f.deviceName.toLowerCase().includes(needle) || f.key.toLowerCase().includes(needle);

  const apply = (v: DataViewDto) => {
    const have = new Set(fields.map((f) => f.key));
    const keys = v.fields.filter((k) => have.has(k));
    onPick(keys);
    const miss = v.fields.length - keys.length;
    setNote(miss ? `「${v.name}」里有 ${miss} 个字段这次运行没记，没勾上` : null);
  };

  const save = async () => {
    const name = (naming ?? "").trim();
    if (!name) return;
    const err = await onSaveView(name);
    if (err) setSaveErr(err);
    else { setNaming(null); setSaveErr(null); }
  };

  return (
    <section className="card" style={css("width: 248px; flex: none; display: flex; flex-direction: column; min-height: 0; padding-bottom: 12px")}>
      <div style={css("display: flex; align-items: center; margin-bottom: 8px")}>
        <h3 style={css("margin: 0; flex: 1")}>{tt("字段")}</h3>
        <span className="muted" style={css("font-size: 12px")}>{tt(`选了 ${picked.length} 个`)}</span>
      </div>
      <div className="pv" style={css("margin-bottom: 2px")}>
        <span className="ms line" aria-hidden="true" style={css("font-size: 18px; color: var(--muted);")}>{"search"}</span>
        <input placeholder={tt("搜字段")} aria-label={tt("搜字段")} value={q} onChange={(e) => setQ(e.target.value)} style={css("font-family: inherit; font-weight: 400")} />
      </div>
      <div style={css("padding: 10px 0 4px; border-bottom: 1px solid var(--line-soft)")}>
        <div style={css("display: flex; align-items: center; font-size: 12px; margin-bottom: 8px")}>
          <span style={css("font-weight: 600")}>{tt("存过的组合")}</span>
          <span style={css("flex: 1")}></span>
          <button type="button" className="link" style={css(picked.length ? "color: var(--text)" : "color: var(--text); opacity: .45")} disabled={!picked.length}
            title={picked.length ? tt("把现在勾的字段存成一组，大家都能用") : tt("先勾几个字段")} onClick={() => { setNaming(""); setSaveErr(null); }}>
            <span className="ms" aria-hidden="true" style={css("font-size: 15px;")}>{"bookmark_add"}</span>
            {tt("存成一组")}
          </button>
        </div>
        {naming != null ? (
          <div style={css("display: flex; gap: 6px; margin-bottom: 8px")}>
            <div className="pv" style={css("height: 32px; flex: 1; min-width: 0")}>
              <input autoFocus value={naming} maxLength={40} placeholder={tt("起个名字，比如「反应段温度」")} aria-label={tt("组合的名字")} onChange={(e) => setNaming(e.target.value)}
                onKeyDown={(e) => { if (e.key === "Enter") void save(); if (e.key === "Escape") setNaming(null); }} style={css("font-family: inherit; font-weight: 400; font-size: 12px")} />
            </div>
            <button type="button" className="btn line" style={css("height: 32px; padding: 0 10px; font-size: 12px")} disabled={!naming.trim()} onClick={() => void save()}>{tt("存")}</button>
            <button type="button" className="link" style={css("color: var(--muted); font-size: 12px")} onClick={() => setNaming(null)}>{tt("不存了")}</button>
          </div>
        ) : null}
        {saveErr ? <div style={css("font-size: 11.5px; color: #C42626; margin-bottom: 6px")}>{saveErr}</div> : null}
        <div style={css("display: flex; flex-wrap: wrap; gap: 4px 16px")}>
          {views == null && !viewsErr ? <span className="muted" style={css("font-size: 12px")}>{tt("在取…")}</span> : null}
          {viewsErr ? <span style={css("font-size: 11.5px; color: #C42626")}>{tt("取不到：") + viewsErr}</span> : null}
          {views && !views.length ? <span style={css("font-size: 12px; color: var(--faint)")}>{tt("还没有。勾好字段以后点「存成一组」")}</span> : null}
          {views?.map((v) => (
            <span key={v.id} style={css("display: inline-flex; align-items: center; gap: 2px")} onMouseEnter={() => setHot(v.id)} onMouseLeave={() => setHot(null)}>
              <button type="button" style={css("font-size: 12.5px; color: var(--text-2); padding: 2px 0")} onClick={() => apply(v)}
                title={tt(`${v.fields.length} 个字段 · ${v.by} 存的`)}>{v.name}</button>
              <button type="button" aria-label={tt(`删掉「${v.name}」`)} title={tt("删掉这一组")} onClick={() => onDeleteView(v)}
                style={css(hot === v.id ? "display: inline-flex; color: var(--muted)" : "display: inline-flex; color: var(--muted); opacity: 0")}>
                <span className="ms" aria-hidden="true" style={css("font-size: 14px;")}>{"close"}</span>
              </button>
            </span>
          ))}
        </div>
        {note ? <div style={css("font-size: 11.5px; color: var(--amber-deep, #8A5A0B); margin-top: 6px")}>{note}</div> : null}
      </div>
      <div style={css("flex: 1; min-height: 0; overflow: auto")}>
        {groups.map((g) => {
          const dev = liveDevices.find((d) => d.id === g.id);
          const lost = live && !!dev && LOST.includes(dev.state);
          const shown = g.fields.filter(match);
          if (needle && !shown.length) return null;
          const isClosed = closed[g.id] ?? (!g.fields.length || (groups.length > 4 && !g.fields.some((f) => picked.includes(f.key))));
          const open = !!needle || !isClosed;
          return (
            <div key={g.id}>
              <button type="button" onClick={() => setClosed((c) => ({ ...c, [g.id]: open }))} aria-expanded={open} disabled={!g.fields.length}
                style={css("display: flex; align-items: center; gap: 8px; padding: 10px 2px 4px; width: 100%; text-align: left")}>
                <DeviceDot typeName={dev?.typeName} category={dev?.category} lost={lost || !g.fields.length} vars={g.vars} />
                <span style={css("font-size: 12.5px; font-weight: 600; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; min-width: 0")}>{g.name}</span>
                {lost
                  ? <span style={css("font-size: 11px; color: var(--amber); white-space: nowrap")}>{tt("通讯中断")}</span>
                  : <span style={css("font-size: 11px; color: var(--muted); white-space: nowrap")}>{g.fields.length ? tt(`${g.fields.length} 个`) : tt("没记下读数")}</span>}
                <span style={css("flex: 1")}></span>
                {g.fields.length ? <span className="ms" aria-hidden="true" style={css("font-size: 18px; color: var(--muted);")}>{open ? "expand_more" : "chevron_right"}</span> : null}
              </button>
              {open ? shown.map((f) => (
                <FieldRow key={f.key} f={f} on={picked.includes(f.key)} color={colorOf(f.key)} onToggle={() => onToggle(f.key)} />
              )) : null}
            </div>
          );
        })}
        {!groups.length ? <div className="muted" style={css("font-size: 12px; padding: 12px 2px")}>{tt("这次运行没有记下读数，也没有能画的变量")}</div> : null}
      </div>
    </section>
  );
}
