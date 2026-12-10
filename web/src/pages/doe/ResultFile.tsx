import { useEffect, useRef, useState } from "react";
import { api } from "../../api/rest";
import type { DoeDto, ResultFileDto } from "../../api/types";

export type DropTarget = { name: string; unit: string | null };
import { css } from "../../design/css";
import { t as tt } from "../../i18n";

/**
 * 填结果时把分析仪（HPLC / GC）导出的 CSV 拖进来（画板 Helm-DoeFill）：Runtime 读文件，名字对得上的数自动填上，
 * 写清楚从文件哪里来的；表里有好几个样品、认不出是哪一次时让人点；峰表列出来，点一个峰把面积 % 填进选的那一项。
 * 填上的只是输入框里的数，提交还是人点。
 */

const MAX = 2 * 1024 * 1024;

export function toBase64(buf: ArrayBuffer): string {
  const bytes = new Uint8Array(buf);
  let s = "";
  for (let i = 0; i < bytes.length; i += 0x8000) s += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
  return btoa(s);
}

/** DOE 填结果用：认 DOE 的目标和另外记的数。 */
export function ResultFileDrop({ d, no, onFill }: { d: DoeDto; no: number; onFill: (values: Record<string, number | null>, sources: Record<string, string>) => void }) {
  return (
    <FileDrop targets={[{ name: d.objective.name, unit: d.objective.unit ?? null }, ...d.metrics.map((m) => ({ name: m.name, unit: m.unit ?? null }))]}
      read={(name, b64) => api.doeReadResultFile(d.id, no, name, b64)} onFill={onFill} />
  );
}

/** 拖分析仪文件进来：targets 是要认的几项；read 把文件交给 Runtime 读。 */
export function FileDrop({ targets: items, read: readFile, onFill, disabledWhy }: {
  targets: DropTarget[];
  read: (fileName: string, base64: string) => Promise<ResultFileDto>;
  // 把某一项填成这个数；null = 清掉（上一个文件 / 样品自动填的）；sources：这个数从文件哪里来的
  onFill: (values: Record<string, number | null>, sources: Record<string, string>) => void;
  disabledWhy?: string | null;
}) {
  const [over, setOver] = useState(false);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const [read, setRead] = useState<ResultFileDto | null>(null);
  const [picked, setPicked] = useState<number | null>(null);
  const targets = items.map((t) => t.name);
  const unitOf = (t: string) => (items.find((x) => x.name === t)?.unit ?? "").trim();
  const [peakPick, setPeakTo] = useState<string | null>(null);
  // 要认的几项会变（历史实验里一边加一边拖）：选过的那项没了就回到默认（有「纯度」用纯度）
  const peakTo = peakPick && targets.includes(peakPick) ? peakPick : targets.find((t) => /纯度|purity/i.test(t)) ?? targets[0] ?? "";
  const [peakFilled, setPeakFilled] = useState<string | null>(null);
  const input = useRef<HTMLInputElement>(null);
  // 上一次自动填进去的几项：换文件、换样品时先清掉，免得两个文件的数混在一起
  const auto = useRef<Set<string>>(new Set());
  const seq = useRef(0);
  const fill = (vals: Record<string, number>, replace: boolean, from: Record<string, string> = {}) => {
    const out: Record<string, number | null> = {};
    if (replace) auto.current.forEach((k) => { if (!(k in vals)) out[k] = null; });
    Object.assign(out, vals);
    auto.current = replace ? new Set(Object.keys(vals)) : new Set([...auto.current, ...Object.keys(vals)]);
    onFill(out, from);
  };
  // 拖歪了（落在框外面）浏览器会直接打开这个文件、把软件关掉：这个框在的时候整页都不让它打开
  useEffect(() => {
    const stop = (e: DragEvent) => { if (e.dataTransfer?.types.includes("Files")) e.preventDefault(); };
    window.addEventListener("dragover", stop);
    window.addEventListener("drop", stop);
    return () => { window.removeEventListener("dragover", stop); window.removeEventListener("drop", stop); };
  }, []);

  const take = async (f: File | undefined) => {
    if (!f || busy || disabledWhy) return;
    const my = ++seq.current;
    setErr(null);
    setRead(null);
    setPicked(null);
    setPeakFilled(null);
    if (f.size > MAX) { setErr("文件太大了（最大 2 MB）：导出结果表就行"); return; }
    setBusy(true);
    try {
      const r = await readFile(f.name, toBase64(await f.arrayBuffer()));
      if (my !== seq.current) return;
      setRead(r);
      setPicked(r.matchedSample);
      fill(Object.fromEntries(r.found.map((x) => [x.target, x.value])), true, Object.fromEntries(r.found.map((x) => [x.target, `从文件 ${r.fileName} ${x.from}`])));
    } catch (e) {
      if (my === seq.current) setErr((e as Error).message);
    } finally {
      if (my === seq.current) setBusy(false);
    }
  };
  const pick = (k: number) => {
    if (!read) return;
    setPicked(k);
    fill(read.samples[k].values, true, Object.fromEntries(Object.keys(read.samples[k].values).map((t) => [t, `从文件 ${read.fileName} 样品「${read.samples[k].name}」`])));
  };

  return (
    <div>
      <div
        onDragOver={(e) => { e.preventDefault(); setOver(true); }}
        onDragLeave={() => setOver(false)}
        onDrop={(e) => { e.preventDefault(); setOver(false); void take(e.dataTransfer.files[0]); }}
        style={css(`display: flex; align-items: center; gap: 10px; padding: 12px 14px; border-radius: 12px; border: 1.5px dashed ${over ? "var(--ind)" : "var(--edge)"}; background: ${over ? "#F4F3FC" : "transparent"}; font-size: 12.5px`)}
      >
        <span className="ms line" aria-hidden="true" style={css("font-size: 20px; color: var(--muted)")}>{"upload_file"}</span>
        <span style={css("flex: 1; min-width: 0")}>
          <span style={css("display: block; color: var(--text-2)")}>{tt(busy ? "在读…" : "把 HPLC 导出的 CSV 拖到这里，能认出来的数会自动填上")}</span>
          <span className="muted" style={css("display: block; font-size: 11.5px")}>{tt("也可以直接在下面手填")}</span>
        </span>
        <button type="button" className="btn line" style={css("height: 32px")} disabled={busy || !!disabledWhy} title={disabledWhy ? tt(disabledWhy) : undefined} onClick={() => input.current?.click()}>{tt("选文件")}</button>
        <input ref={input} type="file" accept=".csv,.txt,.tsv,text/csv,text/plain" hidden onChange={(e) => { void take(e.target.files?.[0]); e.target.value = ""; }} />
      </div>
      {err ? <div role="alert" style={css("font-size: 12px; color: var(--red); margin-top: 6px")}>{tt(err)}</div> : null}
      {read ? (
        <div style={css("margin-top: 8px; font-size: 12px; line-height: 1.7")}>
          <div className="muted">
            <span className="mono">{read.fileName}</span>{read.sample ? tt(` · 样品「${read.sample}」`) : ""}{` · ${read.encoding}`}
          </div>
          {read.found.map((f) => (
            <div key={f.target} style={css("display: flex; gap: 6px; color: var(--text-2)")}>
              <span className="ms" aria-hidden="true" style={css("font-size: 15px; margin-top: 2px; color: var(--green)")}>{"check_circle"}</span>
              <span>
                {tt(`填上了「${f.target}」`)} <b className="mono">{f.value}</b>{tt(` · 来自${f.from}`)}
                {unitOf(f.target) === "%" && f.value > 0 && f.value <= 1 ? <span style={css("color: var(--amber-deep)")}>{tt(" · 看着像小数，要的是百分数？")}</span> : null}
              </span>
            </div>
          ))}
          {read.warn ? (
            <div style={css("display: flex; gap: 6px; color: var(--amber-deep)")}>
              <span className="ms" aria-hidden="true" style={css("font-size: 15px; margin-top: 2px; color: var(--amber)")}>{"warning"}</span>{tt(read.warn)}
            </div>
          ) : null}
          {read.why ? <div className="muted">{tt(read.why)}</div> : null}
          {read.samples.length > 1 ? (
            <div style={css("display: flex; flex-wrap: wrap; gap: 6px; margin-top: 6px")}>
              {read.samples.map((s, k) => (
                <button key={k} type="button" onClick={() => pick(k)} aria-pressed={picked === k}
                  style={css(`height: 28px; padding: 0 10px; border-radius: 8px; font-size: 12px; ${picked === k ? "background: var(--text); color: #fff; font-weight: 600" : "box-shadow: inset 0 0 0 1px var(--edge)"}`)}>
                  {s.name}
                </button>
              ))}
            </div>
          ) : null}
          {read.peaks.length ? (
            <div style={css("margin-top: 8px")}>
              <div style={css("display: flex; align-items: center; gap: 6px")}>
                <span>{tt("峰表：点一个峰，把它的面积 % 填进")}</span>
                <select value={peakTo} onChange={(e) => setPeakTo(e.target.value)} aria-label={tt("填进哪一项")}
                  style={css("height: 28px; border-radius: 8px; border: 1px solid var(--edge); background: #fff; padding: 0 6px; font-size: 12px")}>
                  {targets.map((t) => <option key={t} value={t}>{t}</option>)}
                </select>
              </div>
              <div style={css("max-height: 150px; overflow: auto; margin-top: 4px; border-radius: 10px; box-shadow: inset 0 0 0 1px var(--line)")}>
                {read.peaks.map((p, k) => {
                  const can = p.areaPct != null;
                  return (
                    <button key={k} type="button" disabled={!can} title={can ? undefined : tt("这个峰没有面积 %")}
                      onClick={() => { fill({ [peakTo]: p.areaPct! }, false, { [peakTo]: `从文件 ${read.fileName} 峰「${p.name}」面积 %` }); setPeakFilled(`「${p.name}」${p.areaPct} → ${peakTo}`); }}
                      style={css(`display: grid; grid-template-columns: 1fr 70px 80px; gap: 8px; width: 100%; text-align: left; padding: 5px 10px; font-size: 12px; border-bottom: 1px solid var(--line-soft); ${can ? "" : "opacity: .5"}`)}>
                      <span style={css("white-space: nowrap; overflow: hidden; text-overflow: ellipsis")}>{p.name}</span>
                      <span className="mono muted">{p.rt != null ? `${p.rt} min` : "—"}</span>
                      <span className="mono">{p.areaPct != null ? `${p.areaPct} %` : p.area != null ? `面积 ${p.area}` : "—"}</span>
                    </button>
                  );
                })}
              </div>
              {peakFilled ? <div className="muted" style={css("margin-top: 2px")}>{tt(`填上了 ${peakFilled}`)}</div> : null}
            </div>
          ) : null}
        </div>
      ) : null}
    </div>
  );
}
