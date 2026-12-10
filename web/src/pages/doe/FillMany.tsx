import { useEffect, useRef, useState } from "react";
import { api } from "../../api/rest";
import type { DoeDto, DoeFileReadDto } from "../../api/types";
import { ErrLine, Foot, Head, Modal, Note } from "../../app/dialog";
import { css } from "../../design/css";
import { t as tt } from "../../i18n";
import { toBase64 } from "./ResultFile";
import { fmt } from "./ui";

/**
 * 一个文件填好几次（DOE 详情页「拖结果文件」）：HPLC 导出的表里有好几个样品时，Runtime 按样品名对上第几次，
 * 这里列出对应关系，人看一遍、改一下（选第几次、改数），再一起填上。有一次不对就一次都不改（Runtime 一把锁里做）。
 */

type Row = { sample: string; no: number | null; note: string | null; values: Record<string, string>; on: boolean };
type Seen = { status: string; result: number | null };

const num = (s: string) => {
  const t = s.trim().replace(/^([-+]?\d+),(\d+)$/, "$1.$2");
  return /^[-+]?(\d+\.?\d*|\.\d+)(e[-+]?\d+)?$/i.test(t) ? Number(t) : NaN;
};

export function FillManyDialog({ d, onClose, onDone }: { d: DoeDto; onClose: () => void; onDone: (d: DoeDto) => void }) {
  const [read, setRead] = useState<DoeFileReadDto | null>(null);
  const [rows, setRows] = useState<Row[]>([]);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const [over, setOver] = useState(false);
  const input = useRef<HTMLInputElement>(null);
  // 和目标同名的另外记的数只算一列
  const metrics = d.metrics.filter((m, i, all) => m.name !== d.objective.name && all.findIndex((x) => x.name === m.name) === i);
  const names = [d.objective.name, ...metrics.map((m) => m.name)];
  const units = [d.objective.unit ?? "", ...metrics.map((m) => m.unit ?? "")];
  // 读文件那时每一次的样子：提交时带上，被别人改过的不填
  const [seen, setSeen] = useState<Record<number, Seen>>({});
  const fillable = d.trials.filter((t) => t.status === "AwaitResult" || t.status === "Done");

  // 拖歪了浏览器会直接打开文件：这个框开着的时候整页都不让它打开
  useEffect(() => {
    const stop = (e: DragEvent) => { if (e.dataTransfer?.types.includes("Files")) e.preventDefault(); };
    window.addEventListener("dragover", stop);
    window.addEventListener("drop", stop);
    return () => { window.removeEventListener("dragover", stop); window.removeEventListener("drop", stop); };
  }, []);

  const take = async (f: File | undefined) => {
    if (!f || busy) return;
    if (f.size > 2 * 1024 * 1024) { setErr("文件太大了（最大 2 MB）：导出结果表就行"); return; }
    setBusy(true);
    setErr(null);
    try {
      const r = await api.doeReadFile(d.id, f.name, toBase64(await f.arrayBuffer()));
      setRead(r);
      setSeen(Object.fromEntries(fillable.map((t) => [t.no, { status: t.status, result: t.result }])));
      setRows(r.samples.map((s) => ({
        sample: s.sample, no: s.no, note: s.note, on: s.no != null,
        values: Object.fromEntries(names.map((n) => [n, s.values[n] != null ? String(s.values[n]) : ""])),
      })));
    } catch (e) {
      setErr((e as Error).message);
    } finally {
      setBusy(false);
    }
  };

  const set = (i: number, q: Partial<Row>) => setRows((rs) => rs.map((r, k) => (k === i ? { ...r, ...q } : r)));
  const picked = rows.filter((r) => r.on);
  const dupNo = (no: number | null) => no != null && picked.filter((r) => r.no === no).length > 1;
  const problems = picked.flatMap((r) => [
    r.no == null ? `「${r.sample}」还没选是第几次` : null,
    dupNo(r.no) ? `第 ${r.no} 次选了两个样品` : null,
    ...names.map((n) => (r.values[n].trim() !== "" && !Number.isFinite(num(r.values[n])) ? `「${r.sample}」的${n}不是数` : null)),
  ].filter((x): x is string => !!x));
  const noResult = picked.filter((r) => !Number.isFinite(num(r.values[names[0]])) && d.trials.find((t) => t.no === r.no)?.result == null);

  const save = async (submit: boolean) => {
    setBusy(true);
    setErr(null);
    try {
      onDone(await api.doeFillMany(d.id, picked.map((r) => {
        const t = d.trials.find((x) => x.no === r.no)!;
        const from = `从文件 ${read?.fileName ?? ""} 样品「${r.sample}」`;
        // 文件里没有的项：留着这一次原来填的（不清掉）
        const val = (n: string, old: number | null | undefined) => (Number.isFinite(num(r.values[n])) ? num(r.values[n]) : old ?? null);
        return {
          no: r.no!,
          result: val(names[0], t.result),
          metrics: Object.fromEntries(d.metrics.map((m) => [m.name, val(m.name, t.metrics[m.name])])),
          note: t.note && !t.note.includes(from) ? `${t.note} · ${from}`.slice(0, 500) : from,
          counted: t.counted,
          wasStatus: seen[r.no!]?.status ?? null,
          wasResult: seen[r.no!]?.result ?? null,
        };
      }), submit));
    } catch (e) {
      setErr((e as Error).message);
      setBusy(false);
    }
  };

  const cols = `24px minmax(0, 1.2fr) 120px ${names.map(() => "86px").join(" ")}`;
  return (
    <Modal label="拖结果文件" width={760} onClose={onClose}>
      <Head icon="upload_file" title="一个文件填好几次" sub={tt("HPLC 导出的表里有好几个样品：按样品名对上第几次，看一遍再一起填")} onClose={onClose} />
      <div style={css("padding: 14px 24px 0")}>
        <div
          onDragOver={(e) => { e.preventDefault(); setOver(true); }}
          onDragLeave={() => setOver(false)}
          onDrop={(e) => { e.preventDefault(); setOver(false); void take(e.dataTransfer.files[0]); }}
          style={css(`display: flex; align-items: center; gap: 10px; padding: 12px 14px; border-radius: 12px; border: 1.5px dashed ${over ? "var(--ind)" : "var(--edge)"}; background: ${over ? "#F4F3FC" : "transparent"}; font-size: 12.5px`)}
        >
          <span className="ms line" aria-hidden="true" style={css("font-size: 20px; color: var(--muted)")}>{"upload_file"}</span>
          <span style={css("flex: 1; min-width: 0; color: var(--text-2)")}>
            {tt(busy && !read ? "在读…" : read ? `${read.fileName} · ${read.encoding} · ${read.samples.length} 个样品（再拖一个换掉）` : "把 HPLC 导出的 CSV 拖到这里（表里要有样品名那一列，和「收率」这类列）")}
          </span>
          <button type="button" className="btn line" style={css("height: 32px")} disabled={busy} onClick={() => input.current?.click()}>{tt("选文件")}</button>
          <input ref={input} type="file" accept=".csv,.txt,.tsv,text/csv,text/plain" hidden onChange={(e) => { void take(e.target.files?.[0]); e.target.value = ""; }} />
        </div>
        {read?.why ? <div className="muted" style={css("font-size: 12.5px; margin-top: 8px")}>{tt(read.why)}</div> : null}
        {rows.length ? (
          <div style={css("margin-top: 10px; max-height: 360px; overflow: auto; border-radius: 10px; box-shadow: inset 0 0 0 1px var(--line)")}>
            <div style={{ ...css("display: grid; gap: 8px; padding: 8px 10px; font-size: 11.5px; color: var(--muted); border-bottom: 1px solid var(--line); position: sticky; top: 0; background: #fff"), gridTemplateColumns: cols }}>
              <span></span><span>{tt("样品")}</span><span>{tt("填到")}</span>
              {names.map((n, k) => <span key={n}>{`${n}${units[k] ? ` (${units[k]})` : ""}`}</span>)}
            </div>
            {rows.map((r, i) => (
              <div key={i} style={css(`padding: 6px 10px; border-bottom: 1px solid var(--line-soft); ${r.on ? "" : "opacity: .55"}`)}>
                <div style={{ ...css("display: grid; gap: 8px; align-items: center; font-size: 12.5px"), gridTemplateColumns: cols }}>
                  <input type="checkbox" checked={r.on} aria-label={tt(`填「${r.sample}」`)} onChange={(e) => set(i, { on: e.target.checked })} style={css("accent-color: var(--text)")} />
                  <span className="mono" style={css("white-space: nowrap; overflow: hidden; text-overflow: ellipsis")} title={r.sample}>{r.sample}</span>
                  <select value={r.no ?? ""} aria-label={tt(`「${r.sample}」填到第几次`)} onChange={(e) => set(i, { no: e.target.value ? Number(e.target.value) : null, on: r.on || (r.no == null && !!e.target.value) })}
                    style={{ ...css("height: 30px; border-radius: 8px; background: #fff; padding: 0 6px; font-size: 12px"), border: `1px solid ${r.on && (r.no == null || dupNo(r.no)) ? "var(--red)" : "var(--edge)"}` }}>
                    <option value="">{tt("选第几次")}</option>
                    {fillable.map((t) => <option key={t.no} value={t.no}>{tt(`第 ${t.no} 次${t.status === "Done" ? `（已填 ${fmt(t.result, 1)}）` : ""}`)}</option>)}
                  </select>
                  {names.map((n) => (
                    <input key={n} value={r.values[n]} aria-label={tt(`「${r.sample}」的${n}`)} className="mono" inputMode="decimal"
                      onChange={(e) => set(i, { values: { ...r.values, [n]: e.target.value } })}
                      style={{ ...css("height: 30px; border-radius: 8px; background: #fff; padding: 0 6px; font-size: 12px; width: 100%"), border: `1px solid ${r.values[n].trim() !== "" && !Number.isFinite(num(r.values[n])) ? "var(--red)" : "var(--edge)"}` }} />
                  ))}
                </div>
                {r.note ? <div style={css("font-size: 11.5px; color: var(--amber-deep); margin: 2px 0 0 32px")}>{tt(r.note)}</div> : null}
              </div>
            ))}
          </div>
        ) : null}
        {problems.length ? <div role="alert" style={css("font-size: 12px; color: var(--red); margin-top: 8px")}>{tt(problems.slice(0, 3).join("；"))}</div> : null}
        <ErrLine text={err} />
      </div>
      <Note>{tt("勾上的几次一起填：有一次不对就一次都不改。提交后模型按新结果重算，结果也记到各自那一次运行上（历史实验里看得到）。备注里记下是从哪个文件、哪个样品来的。")}</Note>
      <Foot>
        <button type="button" className="btn line" onClick={onClose}>{tt("不填了")}</button>
        <button type="button" className="btn line" disabled={busy || !picked.length || problems.length > 0} onClick={() => void save(false)}>{tt("先存着，不提交")}</button>
        <button type="button" className="btn primary" style={css("background: var(--text)")} disabled={busy || !picked.length || problems.length > 0 || noResult.length > 0}
          title={noResult.length ? tt(`「${noResult[0].sample}」没有${names[0]}，提交不了（可以先存着）`) : undefined} onClick={() => void save(true)}>
          <span className="ms" aria-hidden="true" style={css("font-size: 18px;")}>{"check"}</span>{tt(`填上 ${picked.length} 次并提交`)}
        </button>
      </Foot>
    </Modal>
  );
}
