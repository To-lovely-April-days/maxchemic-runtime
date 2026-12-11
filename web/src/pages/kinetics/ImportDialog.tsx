import { useRef, useState } from "react";
import { api } from "../../api/rest";
import type { KinColumnDto, KinMode, KinPreviewDto } from "../../api/types";
import { Body, ErrLine, Foot, Head, Modal } from "../../app/dialog";
import { css } from "../../design/css";
import { t as tt } from "../../i18n";
import { toBase64 } from "../doe/ResultFile";
import { FieldLabel, NumField, numOrNull, SegPick, str } from "./ui";

/** 导入表格（画板 Helm-KinImport）：选文件 → 每一列是什么、单位（按表头猜好，可以改）→ 等温还是升温、温度、名字 → 导入。 */
type What = KinColumnDto["guess"];
const WHAT: [What, string][] = [["time", "时间"], ["temp", "温度"], ["heat", "热流"], ["none", "不用"]];
const UNITS: Record<What, string[]> = { time: ["s", "min", "h"], temp: ["℃", "K"], heat: ["W/kg", "W/g", "mW/g", "mW/mg", "mW", "W"], none: [] };

export function ImportDialog({ onClose, onDone }: { onClose: () => void; onDone: (id: string) => void }) {
  const fileRef = useRef<HTMLInputElement>(null);
  const [file, setFile] = useState<{ name: string; size: number; b64: string } | null>(null);
  const [p, setP] = useState<KinPreviewDto | null>(null);
  const [cols, setCols] = useState<{ what: What; unit: string }[]>([]);
  const [mode, setMode] = useState<KinMode>("isothermal");
  const [temp, setTemp] = useState("");
  const [rate, setRate] = useState("");
  const [name, setName] = useState("");
  const [mass, setMass] = useState("");   // mg
  const [exoDown, setExoDown] = useState(false);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);

  const pick = async (f: File) => {
    setErr(null); setP(null);
    try {
      const b64 = toBase64(await f.arrayBuffer());
      setFile({ name: f.name, size: f.size, b64 });
      setBusy(true);
      const r = await api.kinPreview(f.name, b64);
      setP(r);
      setCols(r.columns.map((c) => ({ what: c.guess, unit: c.unit || UNITS[c.guess][0] || "" })));
      setMode(r.modeGuess ?? "isothermal");
      setTemp(str(r.tempMeanC != null ? Math.round(r.tempMeanC * 10) / 10 : null));
      setRate(str(r.heatingRateKMin));
      setName(r.modeGuess === "scanning" && r.heatingRateKMin ? `${r.heatingRateKMin} K/min` : r.tempMeanC != null ? `${Math.round(r.tempMeanC)} ℃ 恒温` : f.name.replace(/\.[^.]+$/, ""));
    } catch (e) { setErr((e as Error).message); } finally { setBusy(false); }
  };

  const setCol = (i: number, what: What) => setCols((cs) => cs.map((c, j) => {
    if (j === i) return { what, unit: UNITS[what].includes(c.unit) ? c.unit : UNITS[what][0] ?? "" };
    // 一种只能选一列：别的列原来是这个的改成「不用」
    return what !== "none" && c.what === what ? { what: "none", unit: "" } : c;
  }));
  const idx = (w: What) => cols.findIndex((c) => c.what === w);
  const ready = p && idx("time") >= 0 && idx("temp") >= 0 && idx("heat") >= 0 && name.trim() !== "";
  const heatUnit = idx("heat") >= 0 ? cols[idx("heat")].unit : "";
  const needMass = heatUnit === "mW" || heatUnit === "W";

  const go = async () => {
    if (!p || !file) return;
    setBusy(true); setErr(null);
    try {
      const pickOf = (w: What) => ({ column: p.columns[idx(w)].index, unit: cols[idx(w)].unit });
      const d = await api.kinImport({
        fileName: file.name, contentBase64: file.b64, time: pickOf("time"), temp: pickOf("temp"), heat: pickOf("heat"), mode,
        temperatureC: mode === "isothermal" ? numOrNull(temp) : null, heatingRateKMin: mode === "scanning" ? numOrNull(rate) : null,
        name: name.trim(), massKg: numOrNull(mass) != null ? numOrNull(mass)! / 1e6 : null, exoDown,
      });
      onDone(d.id);
    } catch (e) { setErr((e as Error).message); setBusy(false); }
  };

  const sel = "border: 0; outline: none; background: none; font: inherit; color: inherit; width: 100%; cursor: pointer";
  return (
    <Modal label="导入表格" width={860} onClose={onClose}>
      <Head icon="upload_file" title="导入表格" onClose={onClose}
        sub={tt("通用格式：一行一个时间点，第一行是表头；至少要 时间、温度、热流 三列。csv、xlsx 都行，别的列可以有，不用就选「不用」。")} />
      <Body>
        <input ref={fileRef} type="file" accept=".csv,.txt,.tsv,.xlsx" style={css("display: none")} onChange={(e) => { const f = e.target.files?.[0]; if (f) void pick(f); e.target.value = ""; }} />
        <div style={css("display: flex; align-items: center; gap: 12px; padding: 12px 14px; border-radius: 12px; background: var(--well)")}>
          <span className="ms line" aria-hidden="true" style={css("font-size: 22px; color: var(--slate)")}>{"description"}</span>
          {file ? (
            <div style={css("flex: 1; min-width: 0")}>
              <div style={css("font-size: 13px; font-weight: 600")}>{file.name}</div>
              <div className="mono" style={css("font-size: 11.5px; color: var(--muted)")}>
                {`${Math.max(1, Math.round(file.size / 1024))} KB${p ? ` · ${p.rowCount.toLocaleString()} ${tt("行数据")} · ${p.encoding}` : ""}`}
              </div>
            </div>
          ) : <div style={css("flex: 1; font-size: 13px; color: var(--muted)")}>{tt("还没选文件")}</div>}
          <button type="button" className={file ? "link" : "btn primary"} style={css(file ? "color: var(--text); font-size: 12.5px" : "background: var(--text)")} disabled={busy} onClick={() => fileRef.current?.click()}>
            {file ? tt("换一个文件") : tt("选文件")}
          </button>
        </div>

        {p ? (
          <>
            <div style={css("display: flex; justify-content: space-between; align-items: baseline; margin: 18px 0 8px")}>
              <span style={css("font-size: 13px; font-weight: 600")}>{tt("每一列是什么")}</span>
              <span style={css("font-size: 11.5px; color: var(--faint)")}>{tt("按表头猜的，不对就改")}</span>
            </div>
            <div style={css(`display: grid; grid-template-columns: repeat(${Math.min(6, p.columns.length)}, minmax(0, 1fr)); gap: 10px; overflow-x: auto`)}>
              {p.columns.map((c, i) => {
                const on = cols[i]?.what !== "none";
                return (
                  <div key={c.index} style={css(`display: flex; flex-direction: column; gap: 4px; padding: 8px; border-radius: 10px; box-shadow: inset 0 0 0 1px var(--line); ${on ? "background: #F2F3F6" : ""}`)}>
                    <span className="mono" style={css("font-size: 11px; color: var(--muted); white-space: nowrap; overflow: hidden; text-overflow: ellipsis")} title={c.header}>
                      {`${String.fromCharCode(65 + (c.index % 26))} ${tt("列")} · ${c.header}`}
                    </span>
                    <label className="pv" style={css("height: 30px; padding: 0 8px; background: #fff; box-shadow: inset 0 0 0 1px var(--edge)")}>
                      <select aria-label={tt(`${c.header} 是什么`)} value={cols[i]?.what ?? "none"} onChange={(e) => setCol(i, e.target.value as What)} style={css(sel + "; font-weight: 600")}>
                        {WHAT.map(([v, l]) => <option key={v} value={v}>{tt(l)}</option>)}
                      </select>
                    </label>
                    <label className="pv" style={css(`height: 26px; padding: 0 8px; background: #fff; box-shadow: inset 0 0 0 1px var(--edge); ${on ? "" : "opacity: .45"}`)}>
                      <select aria-label={tt(`${c.header} 的单位`)} disabled={!on} value={cols[i]?.unit ?? ""} onChange={(e) => setCols((cs) => cs.map((x, j) => (j === i ? { ...x, unit: e.target.value } : x)))} style={css(sel + "; font-size: 12px")}>
                        {on ? UNITS[cols[i].what].map((u) => <option key={u} value={u}>{u}</option>) : <option value="">—</option>}
                      </select>
                    </label>
                  </div>
                );
              })}
            </div>
            <div style={css("margin-top: 10px; overflow-x: auto")}>
              {p.rows.map((r, i) => (
                <div key={i} className="mono" style={css(`display: grid; grid-template-columns: repeat(${Math.min(6, p.columns.length)}, minmax(0, 1fr)); gap: 10px; padding: 5px 8px; font-size: 12px; ${i === 0 ? "color: var(--muted); border-bottom: 1px solid var(--line)" : "border-bottom: 1px solid var(--line-soft)"}`)}>
                  {p.columns.map((c, j) => <span key={j} style={css(`white-space: nowrap; overflow: hidden; text-overflow: ellipsis; ${cols[j]?.what === "none" && i ? "color: var(--faint)" : ""}`)}>{r[c.index] ?? ""}</span>)}
                </div>
              ))}
            </div>
            <div style={css(`display: grid; grid-template-columns: ${needMass ? "1fr 1fr 1fr 1fr" : "1fr 1fr 1fr"}; gap: 0 14px`)}>
              <div><FieldLabel text="这组是" /><SegPick value={mode} onPick={setMode} options={[["isothermal", "等温"], ["scanning", "升温"]]} /></div>
              {mode === "isothermal" ? (
                <div><FieldLabel text="温度" hint={p.tempMeanC != null ? `数据里平均 ${p.tempMeanC} ℃` : undefined} /><NumField label="温度" value={temp} onChange={setTemp} unit="℃" /></div>
              ) : (
                <div><FieldLabel text="升温速率" hint={p.heatingRateKMin != null ? `数据里约 ${p.heatingRateKMin}` : undefined} /><NumField label="升温速率" value={rate} onChange={setRate} unit="K/min" /></div>
              )}
              <div>
                <FieldLabel text="名字" />
                <label className="pv" style={css("height: 38px")}>
                  <input aria-label={tt("名字")} value={name} onChange={(e) => setName(e.target.value)} style={css("border: 0; outline: none; background: none; font: inherit; min-width: 0; flex: 1")} />
                </label>
              </div>
              {needMass ? <div><FieldLabel text="样品质量" hint="热流是整个样品的" /><NumField label="样品质量" value={mass} onChange={setMass} unit="mg" /></div> : null}
            </div>
            <button type="button" role="checkbox" aria-checked={exoDown} onClick={() => setExoDown(!exoDown)}
              style={css("display: flex; align-items: center; gap: 10px; margin-top: 12px; font-size: 12.5px; text-align: left")}>
              <span style={css(`width: 18px; height: 18px; border-radius: 5px; flex: none; display: inline-flex; align-items: center; justify-content: center; ${exoDown ? "background: var(--text); color: #fff" : "box-shadow: inset 0 0 0 1.5px #BFC4CC"}`)}>
                {exoDown ? <span className="ms" aria-hidden="true" style={css("font-size: 14px")}>{"check"}</span> : null}
              </span>
              {tt("这台仪器放热是负的（放热峰朝下）：导入时整列取反")}
            </button>
            <div style={css("display: flex; flex-direction: column; gap: 6px; margin-top: 14px")}>
              {p.issues.length === 0 ? (
                <div className="check info" style={css("align-items: center")}>
                  <span className="ms" aria-hidden="true" style={css("color: var(--green)")}>{"check_circle"}</span>
                  <span>{tt(`${p.rowCount.toLocaleString()} 行都能读`)}</span>
                </div>
              ) : p.issues.map((x, i) => (
                <div key={i} className="check warn" style={css("align-items: center")}><span className="ms" aria-hidden="true">{"warning"}</span><span>{tt(x)}</span></div>
              ))}
            </div>
          </>
        ) : null}
        <ErrLine text={err} />
      </Body>
      <Foot>
        <button type="button" className="btn line" onClick={onClose}>{tt("不导入")}</button>
        <button type="button" className="btn primary" style={css(`background: var(--text); ${ready ? "" : "opacity: .5"}`)} disabled={!ready || busy || (needMass && numOrNull(mass) == null)} onClick={() => void go()}>
          <span className="ms" aria-hidden="true" style={css("font-size: 18px;")}>{"upload_file"}</span>
          {busy && p ? tt("正在导入…") : tt("导入")}
        </button>
      </Foot>
    </Modal>
  );
}
