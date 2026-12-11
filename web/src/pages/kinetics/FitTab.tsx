import { useState } from "react";
import { api } from "../../api/rest";
import type { KinDatasetDto, KinFitDto, KinModel, KineticsDto } from "../../api/types";
import { whenAt } from "../../app/format";
import { css } from "../../design/css";
import { t as tt } from "../../i18n";
import { ReportDialog } from "./Report";
import { Chart, COLORS, FieldLabel, fix, MODEL_NAME, Rnd, sci, SegPick, thin } from "./ui";

/** 「拟合」（画板 Helm-KinFit）：选几组等温数据和模型 → 实测（点）和拟合（线）、阿伦尼乌斯图、残差 → 参数和 95 % 置信区间、核对。 */
export function FitTab({ k, why, reload, onSafety }: { k: KineticsDto; why: string | null; reload: () => void; onSafety: () => void }) {
  const iso = k.datasets.filter((d) => d.mode === "isothermal");
  const scans = k.datasets.filter((d) => d.mode === "scanning");
  const [model, setModel] = useState<KinModel>(k.fit?.model ?? "nth");
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const [view, setView] = useState<"alpha" | "heat">("alpha");
  const picked = iso.filter((d) => d.useForFit);
  const temps = new Set(picked.map((d) => Math.round((d.temperatureC ?? 0) * 10)));
  const whyFit = why ?? (temps.size < 2 ? "至少勾 2 个不同温度的等温数据，才算得出活化能" : null);

  const toggle = async (d: KinDatasetDto) => {
    if (why) return;
    try { await api.kinSave({ ...d, useForFit: !d.useForFit }); reload(); } catch (e) { setErr((e as Error).message); }
  };
  const fit = async () => {
    setBusy(true); setErr(null);
    try { await api.kinFit(picked.map((d) => d.id), model); reload(); } catch (e) { setErr((e as Error).message); } finally { setBusy(false); }
  };

  const check = (d: KinDatasetDto, sub: string, disabled?: boolean) => (
    <button key={d.id} type="button" role="checkbox" aria-checked={d.useForFit} disabled={disabled || !!why} title={why ? tt(why) : undefined} onClick={() => void toggle(d)}
      style={css(`display: flex; gap: 10px; align-items: flex-start; padding: 7px 4px; width: 100%; text-align: left; ${disabled ? "opacity: .55" : ""}`)}>
      <span style={css(`width: 18px; height: 18px; border-radius: 5px; flex: none; display: inline-flex; align-items: center; justify-content: center; ${d.useForFit && !disabled ? "background: var(--text); color: #fff" : "box-shadow: inset 0 0 0 1.5px #BFC4CC"}`)}>
        {d.useForFit && !disabled ? <span className="ms" aria-hidden="true" style={css("font-size: 14px")}>{"check"}</span> : null}
      </span>
      <span><span style={css("display: block; font-size: 13px; font-weight: 500")}>{d.name}</span><span style={css("display: block; font-size: 11.5px; color: var(--muted)")}>{tt(sub)}</span></span>
    </button>
  );
  const radio = (v: KinModel, title: string, sub: string) => {
    const on = model === v;
    return (
      <button key={v} type="button" role="radio" aria-checked={on} onClick={() => setModel(v)}
        style={css(`display: flex; gap: 10px; padding: 9px 10px; border-radius: 10px; width: 100%; text-align: left; ${on ? "background: #F2F3F6" : ""}`)}>
        <span style={css(`width: 18px; height: 18px; border-radius: 50%; flex: none; margin-top: 1px; ${on ? "box-shadow: inset 0 0 0 5.5px var(--text)" : "box-shadow: inset 0 0 0 1.5px #BFC4CC"}`)}></span>
        <span><span style={css(`display: block; font-size: 13px; font-weight: ${on ? 600 : 500}`)}>{tt(title)}</span><span style={css("display: block; font-size: 11.5px; color: var(--muted)")}>{tt(sub)}</span></span>
      </button>
    );
  };

  const f = k.fit;
  return (
    <div className="row" style={css("flex: 1 1 auto; min-height: 0; align-items: stretch")}>
      <section className="card" style={css("width: 340px; flex: none; display: flex; flex-direction: column; min-height: 0")}>
        <h3 style={css("margin: 0")}>{tt("怎么拟合")}</h3>
        <div style={css("flex: 1; min-height: 0; overflow: auto")}>
          <FieldLabel text="用哪几组" hint="至少 2 个温度才算得出活化能" />
          {iso.length ? iso.map((d) => check(d, `${fix(d.temperatureC)} ℃ · 放热 ${fix(d.summary.qKJkg)} kJ/kg`)) : <div className="muted" style={css("font-size: 12.5px; padding: 4px")}>{tt("还没有等温的数据：先在「数据」里导入")}</div>}
          {scans.length ? check({ ...scans[0], useForFit: false }, `${scans.map((d) => d.name).join("、")} · 分解用，在「安全参数」里算 TD24`, true) : null}
          <FieldLabel text="模型" hint="dα/dt = A·e^(−Ea/RT)·(1−α)ⁿ" />
          {radio("zero", "零级", "n = 0：速率和转化率无关")}
          {radio("nth", "N 级", "n 一起拟合出来")}
          {radio("first", "一级", "n 固定为 1")}
          <FieldLabel text="转化率怎么来" />
          <div style={css("font-size: 12.5px; color: var(--text-2); line-height: 1.5")}>{tt("热流积分 ÷ 总放热；每组的总放热一起拟合（没做完的那组也算得准）")}</div>
        </div>
        {err ? <div className="perr" style={css("padding-top: 8px")}>{err}</div> : null}
        <div style={css("display: flex; align-items: center; gap: 12px; padding-top: 12px; border-top: 1px solid var(--line-soft)")}>
          <div style={css("flex: 1; font-size: 11.5px; color: var(--muted)")}>
            {f ? <>{tt(`上次拟合 ${whenAt(f.at)} · ${f.by}`)}<br />{tt(`${f.datasets.length} 组 · ${f.points.toLocaleString()} 点`)}</> : tt("还没拟合")}
          </div>
          <Rnd icon="functions" label={busy ? "正在算…" : f ? "再拟合" : "拟合"} primary disabled={!!whyFit || busy} title={whyFit ?? undefined} onClick={() => void fit()} />
        </div>
      </section>
      {f ? <Result f={f} view={view} setView={setView} onSafety={onSafety} stale={!!k.fitStale} /> : (
        <section className="card" style={css("flex: 1; display: flex; align-items: center; justify-content: center; color: var(--muted); font-size: 13px")}>
          {tt("勾好数据、选好模型，点「拟合」")}
        </section>
      )}
    </div>
  );
}

function Result({ f, view, setView, onSafety, stale }: { f: KinFitDto; view: "alpha" | "heat"; setView: (v: "alpha" | "heat") => void; onSafety: () => void; stale: boolean }) {
  const [copied, setCopied] = useState(false);
  const [report, setReport] = useState(false);
  const R = 8.314462618;
  const series = f.datasets.flatMap((d, i) => {
    const c = COLORS[i % COLORS.length];
    const pts = d.curve;
    return [
      { points: thin(pts, 60).map((p) => [p.t / 60, view === "alpha" ? p.alphaExp : p.qExp] as [number, number]), color: c, kind: "dots" as const },
      { points: pts.map((p) => [p.t / 60, view === "alpha" ? p.alphaFit : p.qFit] as [number, number]), color: c },
    ];
  });
  // 阿伦尼乌斯：每组拟合出来的 k 和直线 lnA − Ea/RT
  const arr = f.datasets.map((d) => [1000 / (d.temperatureC + 273.15), Math.log(d.k)] as [number, number]);
  const xs = arr.map((p) => p[0]);
  const xr: [number, number] = [Math.min(...xs) - 0.02, Math.max(...xs) + 0.02];
  const line = (x: number) => f.lnA.value - (f.eaKJmol.value * 1000) / R * (x / 1000);
  const resid = f.datasets.flatMap((d, i) => [{ points: thin(d.curve, 120).map((p) => [p.t / 60, p.qExp - p.qFit] as [number, number]), color: COLORS[i % COLORS.length], kind: "dots" as const }]);
  const A = Math.exp(f.lnA.value);
  const diff = f.friedmanEaKJmol != null ? Math.abs(f.friedmanEaKJmol - f.eaKJmol.value) / f.eaKJmol.value * 100 : null;
  const text = [
    `模型\t${MODEL_NAME[f.model]}`, `反应热 ΔHr\t${fix(f.dHrKJmol?.value)} kJ/mol`, `反应级数 n\t${fix(f.n.value, 2)}`, `活化能 Ea\t${fix(f.eaKJmol.value)} kJ/mol`,
    `指前因子 A\t${A.toExponential(3)} 1/s`, ...f.datasets.map((d) => `k(${d.temperatureC} ℃)\t${d.k.toExponential(3)} 1/s`), `R²\t${f.r2.toFixed(4)}`,
  ].join("\n");
  const copy = async () => { try { await navigator.clipboard.writeText(text); setCopied(true); setTimeout(() => setCopied(false), 1500); } catch { /* 剪贴板不让用 */ } };
  const exportCsv = () => {
    const rows = ["参数,值,低,高,单位",
      `n,${f.n.value},${f.n.low ?? ""},${f.n.high ?? ""},`, `Ea,${f.eaKJmol.value},${f.eaKJmol.low ?? ""},${f.eaKJmol.high ?? ""},kJ/mol`,
      `lnA,${f.lnA.value},${f.lnA.low ?? ""},${f.lnA.high ?? ""},ln(1/s)`, `dHr,${f.dHrKJmol?.value ?? ""},${f.dHrKJmol?.low ?? ""},${f.dHrKJmol?.high ?? ""},kJ/mol`, `R2,${f.r2},,,`,
      "", "组,时间 s,转化率 实测,转化率 拟合,热流 实测 W/kg,热流 拟合 W/kg",
      ...f.datasets.flatMap((d) => d.curve.map((p) => `${d.name},${p.t},${p.alphaExp},${p.alphaFit},${p.qExp},${p.qFit}`))];
    const blob = new Blob(["﻿" + rows.join("\n")], { type: "text/csv;charset=utf-8" });
    const a = document.createElement("a"); a.href = URL.createObjectURL(blob); a.download = "动力学拟合.csv"; a.click(); URL.revokeObjectURL(a.href);
  };
  const ci = (lo: number | null, hi: number | null, d = 1) => (lo == null || hi == null ? "" : `${fix(lo, d)} ~ ${fix(hi, d)}`);
  const row = (k: string, v: string, range: string, unit: string, strong = false) => (
    <div style={css("display: grid; grid-template-columns: 1.15fr 1fr 1.25fr; gap: 8px; align-items: baseline; padding: 8px 0; border-bottom: 1px solid var(--line-soft); font-size: 12.5px")}>
      <span style={css("color: var(--muted)")}>{tt(k)}</span>
      <span className="mono" style={css(`font-weight: 600; ${strong ? "font-size: 14px" : ""}`)}>{v} <span style={css("font-weight: 400; font-size: 11px; color: var(--muted)")}>{unit}</span></span>
      <span className="mono" style={css("font-size: 11.5px; color: var(--text-2); text-align: right")}>{range}</span>
    </div>
  );
  return (
    <>
      <section className="card" style={css("flex: 1; min-width: 0; display: flex; flex-direction: column; min-height: 0; overflow: auto")}>
        <div style={css("display: flex; align-items: center; gap: 12px; margin-bottom: 6px; flex-wrap: wrap")}>
          <h3 style={css("margin: 0")}>{tt("实测和拟合")}</h3>
          <span className="muted" style={css("font-size: 12px")}>{tt("点是实测，线是拟合")}</span>
          <span style={css("display: inline-flex; gap: 14px")}>
            {f.datasets.map((d, i) => (
              <span key={d.datasetId} style={css("display: inline-flex; align-items: center; gap: 6px; font-size: 12px; color: var(--text-2)")}>
                <span style={css(`width: 16px; height: 0; border-top: 2px solid ${COLORS[i % COLORS.length]}`)}></span>{`${d.temperatureC} ℃`}
              </span>
            ))}
          </span>
          <span style={css("flex: 1")}></span>
          <SegPick value={view} onPick={setView} options={[["alpha", "转化率"], ["heat", "热流"]]} />
        </div>
        <Chart height={340} series={series} xLabel="时间 min" yLabel={view === "alpha" ? "转化率 α" : "热流 W/kg"} yRange={view === "alpha" ? [0, 1] : undefined} />
        <div style={css("display: flex; gap: 20px; margin-top: 8px; padding-top: 8px; border-top: 1px solid var(--line-soft)")}>
          <div style={css("flex: 1; min-width: 0")}>
            <div style={css("font-size: 12.5px; font-weight: 600; margin-bottom: 4px")}>{tt("阿伦尼乌斯图")}</div>
            <Chart height={210} xLabel="1000/T  1/K" yLabel="ln k" xRange={xr} xDigits={2}
              series={[{ points: [[xr[0], line(xr[0])], [xr[1], line(xr[1])]], color: "#16181D", width: 1.5 }]}
              top={(a) => (
                <>
                  {arr.map(([x, y], i) => <circle key={i} cx={a.X(x)} cy={a.Y(y)} r="5" fill={COLORS[i % COLORS.length]} />)}
                  <text x={a.L + 8} y={a.B - 10} fontSize="11" fill="#3F4450">{tt(`斜率 −Ea/R → Ea = ${fix(f.eaKJmol.value)} kJ/mol`)}</text>
                </>
              )} />
          </div>
          <div style={css("flex: 1; min-width: 0")}>
            <div style={css("font-size: 12.5px; font-weight: 600; margin-bottom: 4px")}>{tt("残差（实测 − 拟合）")}</div>
            <Chart height={210} xLabel="时间 min" yLabel="W/kg" series={resid} />
          </div>
        </div>
      </section>

      <section className="card" style={css("width: 400px; flex: none; display: flex; flex-direction: column; min-height: 0")}>
        <div style={css("display: flex; align-items: center; gap: 10px; padding-bottom: 10px; border-bottom: 1px solid var(--line-soft)")}>
          <div style={css("flex: 1")}>
            <div className="muted" style={css("font-size: 11.5px")}>{tt(`${MODEL_NAME[f.model]} · ${f.datasets.length} 组一起拟合`)}</div>
            <div style={css("font-size: 17px; font-weight: 600")}>{tt("拟合结果")}</div>
          </div>
          <span title={tt("热流的 R²（几组合在一起）")} style={css(`height: 24px; padding: 0 9px; border-radius: 6px; font-size: 11px; font-weight: 700; display: inline-flex; align-items: center; ${f.r2 >= 0.98 ? "background: #E7F4EC; color: #0F6B4F" : "background: var(--amber-wash); color: var(--amber-deep)"}`)}>
            {`R² ${f.r2.toFixed(3)}`}
          </span>
        </div>
        <div style={css("flex: 1; min-height: 0; overflow: auto")}>
          <div style={css("display: grid; grid-template-columns: 1.15fr 1fr 1.25fr; gap: 8px; padding: 8px 0 4px; font-size: 11.5px; color: var(--muted); border-bottom: 1px solid var(--line)")}>
            <span>{tt("参数")}</span><span>{tt("值")}</span><span style={css("text-align: right")}>{tt("95% 置信区间")}</span>
          </div>
          {f.dHrKJmol ? row("反应热 ΔHr", fix(f.dHrKJmol.value), ci(f.dHrKJmol.low, f.dHrKJmol.high), "kJ/mol", true) : row("反应热（每千克）", fix(-f.meanQKJkg), "", "kJ/kg", true)}
          {row("反应级数 n", fix(f.n.value, 2), f.model === "nth" ? ci(f.n.low, f.n.high, 2) : tt("固定"), "", true)}
          {row("活化能 Ea", fix(f.eaKJmol.value), ci(f.eaKJmol.low, f.eaKJmol.high), "kJ/mol", true)}
          {row("指前因子 A", sci(A), f.lnA.low != null && f.lnA.high != null ? `${sci(Math.exp(f.lnA.low))} ~ ${sci(Math.exp(f.lnA.high))}` : "", "1/s", true)}
          {f.datasets.map((d) => row(`速率常数 k(${d.temperatureC} ℃)`, sci(d.k), "", "1/s"))}
          {stale ? <div className="check warn" style={css("align-items: flex-start; margin-top: 10px")}><span className="ms" aria-hidden="true">{"warning"}</span><span>{tt("拟合以后用到的数据改过或删过：这是原来的结果，点「再拟合」更新")}</span></div> : null}
          <div style={css("font-size: 12.5px; font-weight: 600; margin: 14px 0 6px")}>{tt("核对")}</div>
          {f.friedmanEaKJmol != null ? (
            <div className={`check ${diff != null && diff <= 5 ? "info" : "warn"}`} style={css("align-items: flex-start")}>
              <span className="ms" aria-hidden="true" style={css(diff != null && diff <= 5 ? "color: var(--green)" : "")}>{diff != null && diff <= 5 ? "check_circle" : "warning"}</span>
              <span>{tt(`无模型法（Friedman）单独算的 Ea：${fix(f.friedmanEaKJmol)} kJ/mol，和拟合差 ${fix(diff, 0)} %`)}</span>
            </div>
          ) : null}
          {f.others.map((o) => (
            <div key={o.model} className="check info" style={css("align-items: flex-start; margin-top: 6px")}>
              <span className="ms" aria-hidden="true">{"info"}</span>
              <span>{tt(`${MODEL_NAME[o.model]}模型：R² ${o.r2.toFixed(3)}${o.r2 < f.r2 - 0.02 ? "，明显比这个差" : o.r2 > f.r2 + 0.005 ? "，比这个好，可以换成它" : "，和这个差不多"}`)}</span>
            </div>
          ))}
          {f.notes.filter((n) => !n.startsWith("零级")).map((n, i) => (
            <div key={i} className="check warn" style={css("align-items: flex-start; margin-top: 6px")}><span className="ms" aria-hidden="true">{"warning"}</span><span>{tt(n)}</span></div>
          ))}
          <div style={css("font-size: 11.5px; color: var(--faint); margin-top: 10px; line-height: 1.5")}>
            {tt(`平均总放热 ${fix(f.meanQKJkg)} kJ/kg · A 按转化率算 · 置信区间按残差算（已按前后相关放宽）`)}
          </div>
        </div>
        <div style={css("display: flex; justify-content: space-around; padding-top: 14px; border-top: 1px solid var(--line-soft)")}>
          <Rnd icon={copied ? "check" : "content_copy"} label={copied ? "复制好了" : "复制参数"} onClick={() => void copy()} />
          <Rnd icon="download" label="导出数据" onClick={exportCsv} />
          <Rnd icon="picture_as_pdf" label="导出报告" onClick={() => setReport(true)} />
          <Rnd icon="shield" label="算安全参数" primary onClick={onSafety} />
        </div>
        {report ? <ReportDialog onClose={() => setReport(false)} /> : null}
      </section>
    </>
  );
}
