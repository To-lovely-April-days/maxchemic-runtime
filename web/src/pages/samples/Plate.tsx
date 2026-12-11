import { useMemo, useState } from "react";
import { api } from "../../api/rest";
import type { SampleDto } from "../../api/types";
import { Body, ErrLine, Foot, Head, Label, Modal, TextBox } from "../../app/dialog";
import { clock } from "../../app/format";
import { saveBlob } from "../history/model";
import { css } from "../../design/css";
import { t as tt } from "../../i18n";

/**
 * 孔板分孔：板还是一个样品（整块移、整块用完），孔里是什么一个一个记。
 * 画法和架子俯视一样（平面线稿、一孔一个圆、A1 在左上角）；有东西的孔淡紫，选中的用主色圈出来。
 */
const MONO = "JetBrains Mono, monospace";

export const PLATE_SIZES: { id: string; label: string; rows: number; cols: number }[] = [
  { id: "24", label: "24 孔", rows: 4, cols: 6 },
  { id: "48", label: "48 孔", rows: 6, cols: 8 },
  { id: "96", label: "96 孔", rows: 8, cols: 12 },
  { id: "384", label: "384 孔", rows: 16, cols: 24 },
];

export function isPlate(s: SampleDto): boolean {
  return (s.plateRows ?? 0) > 0 && (s.plateCols ?? 0) > 0;
}

function wellsOf(s: SampleDto): string[] {
  const out: string[] = [];
  for (let r = 0; r < s.plateRows; r++) for (let c = 1; c <= s.plateCols; c++) out.push(`${String.fromCharCode(65 + r)}${c}`);
  return out;
}

/** 板的俯视。picked 给了就能点（点孔、点行号、点列号）。 */
export function PlateView({ s, width, picked, onToggle }: { s: SampleDto; width: number; picked?: Set<string>; onToggle?: (wells: string[]) => void }) {
  const rows = s.plateRows, cols = s.plateCols;
  const pad = width >= 500 ? 34 : 26;
  const cell = Math.max(8, Math.min(46, (width - pad - 14) / cols));
  const R = cell * 0.38;
  const W = cell * cols + pad + 14, H = cell * rows + pad + 12;
  const wells = s.wells ?? {};
  const label = cell >= 16;
  const can = !!onToggle;
  return (
    <svg width={W} height={H} viewBox={`0 0 ${W} ${H}`} role="img" aria-label={tt(`${s.id} 的孔`)} style={css("display: block; margin: 0 auto; user-select: none")}>
      <rect x={pad - 8} y={pad - 8} width={W - pad + 2} height={H - pad + 2} rx={Math.min(14, cell * 0.6)} fill="#F7F8FA" stroke="#9AA1AC" strokeWidth="1.5" />
      <circle cx={pad - 2} cy={pad - 2} r="2.4" fill="#9AA1AC" />
      {label ? Array.from({ length: cols }, (_, c) => (
        <text key={c} x={pad + cell * (c + 0.5)} y={pad - 13} textAnchor="middle" fontFamily={MONO} fontSize="10.5" fill="#6B7280" style={{ cursor: can ? "pointer" : "default" }}
          onClick={() => onToggle?.(Array.from({ length: rows }, (_, r) => `${String.fromCharCode(65 + r)}${c + 1}`))}>{c + 1}</text>
      )) : null}
      {Array.from({ length: rows }, (_, r) => {
        const L = String.fromCharCode(65 + r);
        const cy = pad + cell * (r + 0.5);
        return (
          <g key={r}>
            {label ? <text x={pad - 18} y={cy + 4} textAnchor="middle" fontFamily={MONO} fontSize="10.5" fontWeight="600" fill="#6B7280" style={{ cursor: can ? "pointer" : "default" }}
              onClick={() => onToggle?.(Array.from({ length: cols }, (_, c) => `${L}${c + 1}`))}>{L}</text> : null}
            {Array.from({ length: cols }, (_, c) => {
              const k = `${L}${c + 1}`;
              const w = wells[k];
              const on = picked?.has(k) ?? false;
              return (
                <circle key={k} cx={pad + cell * (c + 0.5)} cy={cy} r={R} fill={w ? "var(--ind-soft)" : "#fff"} stroke={on || w ? "var(--ind)" : "#C9CDD5"} strokeOpacity={!on && w ? 0.45 : 1} strokeWidth={on ? 2.4 : 1.1}
                  style={{ cursor: can ? "pointer" : "default" }} onClick={() => onToggle?.([k])}>
                  <title>{w ? `${k} · ${w.content}${w.fromSampleId ? ` · 从 ${w.fromSampleId}` : ""}` : `${k} · 空`}</title>
                </circle>
              );
            })}
          </g>
        );
      })}
    </svg>
  );
}

/** 看 / 记孔：点孔（点行号、列号选一整行、一整列），写里面是什么、从哪个样品分进来的，记上；或者清掉。 */
export function PlateDialog({ s, samples, why, onClose, onSaved }: { s: SampleDto; samples: SampleDto[]; why: string | null; onClose: () => void; onSaved: (x: SampleDto) => void }) {
  const [picked, setPicked] = useState<Set<string>>(new Set());
  const [content, setContent] = useState("");
  const [from, setFrom] = useState("");
  const [note, setNote] = useState("");
  const [err, setErr] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const all = useMemo(() => wellsOf(s), [s]);
  const wells = s.wells ?? {};
  const filled = all.filter((k) => wells[k]);
  const used = s.state === "used";
  const sources = samples.filter((x) => x.id !== s.id && x.state !== "used");
  const toggle = (ks: string[]) => setPicked((old) => {
    const n = new Set(old);
    const allOn = ks.every((k) => n.has(k));
    for (const k of ks) { if (allOn) n.delete(k); else n.add(k); }
    return n;
  });
  const order = (ks: Iterable<string>) => { const set = new Set(ks); return all.filter((k) => set.has(k)); };
  const send = async (clear: boolean) => {
    setBusy(true);
    setErr(null);
    try {
      const x = await api.fillWells(s.id, { wells: order(picked), content: clear ? null : content.trim() || null, fromSampleId: clear ? null : from || null, note: clear ? null : note.trim() || null });
      setPicked(new Set());
      onSaved(x);
    } catch (e) { setErr((e as Error).message); } finally { setBusy(false); }
  };
  const exportCsv = () => {
    const q = (v: string) => (/[",\n]/.test(v) ? `"${v.replace(/"/g, '""')}"` : v);
    const lines = filled.map((k) => [k, wells[k].content, wells[k].fromSampleId ?? "", wells[k].note ?? "", wells[k].by ?? "", wells[k].at ?? ""].map(q).join(","));
    saveBlob(new Blob(["﻿" + ["孔,里面是,从哪个样品,备注,谁记的,几时", ...lines].join("\n")], { type: "text/csv;charset=utf-8" }), `${s.id}-孔.csv`);
  };
  const pickedFilled = [...picked].some((k) => wells[k]);
  const cols = "44px minmax(0,1.3fr) minmax(0,1fr) minmax(0,1fr) 110px";
  return (
    <Modal label={tt("孔板的孔")} onClose={onClose} width={860}>
      <Head icon="grid_on" title={tt(`${s.id} 的孔`)} sub={tt(`${s.container} · ${s.plateRows} × ${s.plateCols} · ${filled.length} / ${all.length} 个孔有东西 · 俯视，A1 在左上角（圆点）`)} onClose={onClose} />
      <Body>
        <PlateView s={s} width={800} picked={picked} onToggle={used || why ? undefined : toggle} />
        {used ? <div className="muted" style={css("font-size: 12px; margin-top: 8px")}>{tt("这块板用完了，只能看")}</div> : why ? <div className="muted" style={css("font-size: 12px; margin-top: 8px")}>{tt(why)}</div> : (
          <>
            <div style={css("display: flex; align-items: baseline; gap: 10px; margin-top: 10px; font-size: 12px")}>
              <span style={css("font-weight: 600")}>{tt(picked.size ? `选了 ${picked.size} 个孔` : "点孔选中；点行号、列号选一整行、一整列")}</span>
              {picked.size ? <span className="mono muted" style={css("white-space: nowrap; overflow: hidden; text-overflow: ellipsis; min-width: 0; flex: 1")}>{order(picked).join(" ")}</span> : <span style={css("flex: 1")}></span>}
              {picked.size ? <button type="button" className="link" style={css("color: var(--text)")} onClick={() => setPicked(new Set())}>{tt("不选了")}</button> : null}
            </div>
            <div style={css("display: grid; grid-template-columns: 1.3fr 1fr 1fr; gap: 10px")}>
              <div><Label text="里面是什么" note={from ? "空着用那个样品的" : undefined} /><TextBox value={content} onChange={setContent} placeholder={tt("空白、标准品 0.5 M、第 3 次 · 稀释 10 倍")} label={tt("里面是什么")} /></div>
              <div>
                <Label text="从哪个样品分进来" />
                <select value={from} onChange={(e) => setFrom(e.target.value)} aria-label={tt("从哪个样品分进来")}
                  style={css("width: 100%; height: 38px; border-radius: 10px; border: 0; box-shadow: inset 0 0 0 1px var(--edge); padding: 0 10px; background: #fff")}>
                  <option value="">{tt("不是从样品来的")}</option>
                  {sources.map((x) => <option key={x.id} value={x.id}>{`${x.id} · ${x.content}`}</option>)}
                </select>
              </div>
              <div><Label text="备注" /><TextBox value={note} onChange={setNote} placeholder={tt("各 20 µL")} label={tt("备注")} /></div>
            </div>
          </>
        )}
        <ErrLine text={err} />
        <div style={css("display: flex; justify-content: space-between; align-items: baseline; margin: 14px 0 6px")}>
          <span style={css("font-size: 12.5px; font-weight: 600")}>{tt("有东西的孔")}</span>
          <button type="button" className="link" style={css("color: var(--text); font-size: 12px")} disabled={!filled.length} onClick={exportCsv}>
            <span className="ms" aria-hidden="true" style={css("font-size: 15px;")}>{"download"}</span>{tt("导出表格")}
          </button>
        </div>
        <div style={{ ...css("display: grid; gap: 10px; padding: 0 8px 5px; font-size: 11.5px; color: var(--muted); border-bottom: 1px solid var(--line)"), gridTemplateColumns: cols }}>
          <span>{tt("孔")}</span><span>{tt("里面是")}</span><span>{tt("从哪个样品")}</span><span>{tt("备注")}</span><span>{tt("谁记的")}</span>
        </div>
        <div style={css("max-height: 170px; overflow: auto")}>
          {!filled.length ? <div className="muted" style={css("padding: 10px 8px; font-size: 12.5px")}>{tt("还没有记")}</div> : null}
          {filled.map((k) => {
            const w = wells[k];
            const on = picked.has(k);
            return (
              <div key={k} style={{ ...css("display: grid; gap: 10px; align-items: center; padding: 5px 8px; font-size: 12.5px; border-bottom: 1px solid var(--line-soft)"), gridTemplateColumns: cols, ...(on ? css("background: var(--ind-wash)") : {}) }}>
                <span className="mono" style={css("font-weight: 600")}>{k}</span>
                <span style={css("white-space: nowrap; overflow: hidden; text-overflow: ellipsis")} title={w.content}>{w.content}</span>
                <span className="mono" style={css("white-space: nowrap; overflow: hidden; text-overflow: ellipsis; color: var(--text-2)")}>{w.fromSampleId ?? "—"}</span>
                <span style={css("white-space: nowrap; overflow: hidden; text-overflow: ellipsis; color: var(--muted)")} title={w.note ?? undefined}>{w.note ?? "—"}</span>
                <span className="muted" style={css("font-size: 11.5px; white-space: nowrap; overflow: hidden; text-overflow: ellipsis")}>{[w.by, w.at ? clock(w.at) : null].filter(Boolean).join(" · ")}</span>
              </div>
            );
          })}
        </div>
      </Body>
      <Foot left={!used && !why ? (
        <button type="button" className="btn line" disabled={busy || !pickedFilled} title={!pickedFilled ? tt("先选有东西的孔") : undefined} onClick={() => void send(true)}>{tt("清掉选中的孔")}</button>
      ) : undefined}>
        <button type="button" className="btn line" onClick={onClose}>{tt("关掉")}</button>
        {!used && !why ? <button type="button" className="btn primary" disabled={busy || !picked.size || (!content.trim() && !from)} onClick={() => void send(false)}>{tt(picked.size ? `记上这 ${picked.size} 个孔` : "记上")}</button> : null}
      </Foot>
    </Modal>
  );
}
