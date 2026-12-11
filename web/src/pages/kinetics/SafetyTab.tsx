import { useState } from "react";
import { api } from "../../api/rest";
import type { KinSafetyDto, KineticsDto } from "../../api/types";
import { whenAt } from "../../app/format";
import { css } from "../../design/css";
import { t as tt } from "../../i18n";
import { ReportDialog } from "./Report";
import { Chart, FieldLabel, fix, MODEL_NAME, NUM, NumField, numOrNull, Rnd, SegPick, STOESSEL, str } from "./ui";

/**
 * 「安全参数」（画板 Helm-KinSafety）：工艺温度、加料方式、比热、沸点 → 绝热温升、积累度和 MTSR、TD24、TMRad、Stoessel 危险度分级。
 * 公式：ΔTad = Q / cp；MTSR = Tp + 最大积累度 × ΔTad；TMRad = cp·R·T² / (q·Ea)（零级近似）；TD24 是 TMRad = 24 h 的温度。
 */
export function SafetyTab({ k, why, reload }: { k: KineticsDto; why: string | null; reload: () => void }) {
  const last = k.safetyInput;
  const scans = k.datasets.filter((d) => d.mode === "scanning");
  const firstCp = k.datasets.find((d) => d.cpKJkgK != null)?.cpKJkgK ?? null;
  const [tp, setTp] = useState(str(last?.tpC ?? null));
  const [cp, setCp] = useState(str(last?.cpKJkgK ?? firstCp));
  const [mode, setMode] = useState<"batch" | "semibatch">(last?.mode ?? "semibatch");
  const [dose, setDose] = useState(str(last?.doseMin ?? null));
  const [mtt, setMtt] = useState(str(last?.mttC ?? null));
  const [useFit, setUseFit] = useState(last?.useFit ?? !!k.fit);
  const [q, setQ] = useState(str(last?.qKJkg ?? null));
  const [dec, setDec] = useState<string[]>((last?.decompositionIds ?? scans.map((d) => d.id)).filter((id) => scans.some((d) => d.id === id)));
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);

  const need = numOrNull(tp) == null ? "填工艺温度" : numOrNull(cp) == null ? "填比热 cp" : mode === "semibatch" && numOrNull(dose) == null ? "填滴加时间"
    : !useFit && numOrNull(q) == null ? "填反应放热（或者用拟合的）" : useFit && !k.fit ? "还没拟合：先去「拟合」，或者不用拟合的动力学" : null;
  const whyRun = why ?? need;

  const run = async () => {
    setBusy(true); setErr(null);
    try {
      await api.kinSafety({ tpC: numOrNull(tp)!, cpKJkgK: numOrNull(cp)!, mode, doseMin: numOrNull(dose) ?? 0, mttC: numOrNull(mtt), useFit, decompositionIds: dec, qKJkg: numOrNull(q) });
      reload();
    } catch (e) { setErr((e as Error).message); } finally { setBusy(false); }
  };

  const s = k.safety;
  return (
    <div className="row" style={css("flex: 1 1 auto; min-height: 0; align-items: stretch")}>
      <section className="card" style={css("width: 360px; flex: none; display: flex; flex-direction: column; min-height: 0")}>
        <h3 style={css("margin: 0")}>{tt("工艺条件")}</h3>
        <div style={css("flex: 1; min-height: 0; overflow: auto")}>
          <FieldLabel text="工艺温度 Tp" />
          <NumField label="工艺温度" value={tp} onChange={setTp} unit="℃" />
          <FieldLabel text="加料方式" />
          <SegPick value={mode} onPick={setMode} options={[["batch", "一次加完（间歇）"], ["semibatch", "滴加（半间歇）"]]} />
          <div style={css("display: grid; grid-template-columns: 1fr 1fr; gap: 0 10px")}>
            <div><FieldLabel text="滴加时间" /><NumField label="滴加时间" value={dose} onChange={setDose} unit="min" disabled={mode === "batch"} /></div>
            <div><FieldLabel text="比热 cp" /><NumField label="比热" value={cp} onChange={setCp} unit="kJ/(kg·K)" /></div>
          </div>
          <FieldLabel text="最高技术温度 MTT" hint="一般是溶剂沸点" />
          <NumField label="最高技术温度" value={mtt} onChange={setMtt} unit="℃" placeholder={tt("不填就分不了级")} />
          <FieldLabel text="反应动力学" hint={useFit && k.fit ? `来自「拟合」${whenAt(k.fit.at)}` : undefined} />
          <SegPick value={useFit ? "fit" : "none"} onPick={(v) => setUseFit(v === "fit")} options={[["fit", k.fit ? `${MODEL_NAME[k.fit.model]} · Ea ${fix(k.fit.eaKJmol.value)}` : "用拟合的"], ["none", "不用（全部积累）"]]} />
          <FieldLabel text="反应放热" hint={useFit && k.fit ? `不填用拟合的 ${fix(k.fit.meanQKJkg)} kJ/kg` : undefined} />
          <NumField label="反应放热" value={q} onChange={setQ} unit="kJ/kg" placeholder={useFit && k.fit ? fix(k.fit.meanQKJkg) : ""} />
          <FieldLabel text="分解数据" hint="算 TD24、TMRad · 要 2 个以上升温速率" />
          {scans.length ? scans.map((d) => {
            const on = dec.includes(d.id);
            return (
              <button key={d.id} type="button" role="checkbox" aria-checked={on} onClick={() => setDec((x) => (on ? x.filter((i) => i !== d.id) : [...x, d.id]))}
                style={css("display: flex; gap: 10px; align-items: center; padding: 6px 4px; width: 100%; text-align: left")}>
                <span style={css(`width: 18px; height: 18px; border-radius: 5px; flex: none; display: inline-flex; align-items: center; justify-content: center; ${on ? "background: var(--text); color: #fff" : "box-shadow: inset 0 0 0 1.5px #BFC4CC"}`)}>
                  {on ? <span className="ms" aria-hidden="true" style={css("font-size: 14px")}>{"check"}</span> : null}
                </span>
                <span style={css("font-size: 13px")}>{d.name}</span>
                <span className="mono" style={css("font-size: 11.5px; color: var(--muted); margin-left: auto")}>{`${fix(d.heatingRateKMin)} K/min`}</span>
              </button>
            );
          }) : <div className="muted" style={css("font-size: 12.5px; padding: 4px")}>{tt("没有升温的（DSC）数据：算不出 TD24，也就分不了级")}</div>}
        </div>
        {err ? <div className="perr" style={css("padding-top: 8px")}>{err}</div> : null}
        <div style={css("display: flex; align-items: center; gap: 12px; padding-top: 12px; border-top: 1px solid var(--line-soft)")}>
          <div style={css("flex: 1; font-size: 11px; color: var(--faint); line-height: 1.6")}>
            {tt("ΔTad = 放热 ÷ cp")}<br />{tt("MTSR = Tp + 最大积累度 × ΔTad")}<br />{tt("TMRad = cp·R·T² ÷ (q·Ea)")}<br />{tt("危险度分级照 Stoessel（1–5 级）")}
          </div>
          <Rnd icon="calculate" label={busy ? "正在算…" : s ? "再算" : "算"} primary disabled={!!whyRun || busy} title={whyRun ?? undefined} onClick={() => void run()} />
        </div>
      </section>
      {s ? <Result s={s} stale={!!k.fitStale && s.input.useFit} /> : (
        <section className="card" style={css("flex: 1; display: flex; align-items: center; justify-content: center; color: var(--muted); font-size: 13px")}>
          {tt("填好工艺条件，点「算」")}
        </section>
      )}
    </div>
  );
}

function Result({ s, stale }: { s: KinSafetyDto; stale: boolean }) {
  const [copied, setCopied] = useState(false);
  const [report, setReport] = useState(false);
  const i = s.input;
  const cls = s.stoessel;
  const tpAd = i.tpC + s.dTadK;
  const marks: [number | null, string, string][] = [
    [i.tpC, "Tp 工艺温度", "#16181D"], [s.mtsrC, "MTSR 冷却失效后最高", "#3B33A6"], [i.mttC, "MTT 最高技术温度", "#1AA3C8"],
    [s.td24C, "TD24 24 h 到最大分解速率", "#C42626"], [tpAd, "全部积累时（Tp + ΔTad）", "#9AA1AC"],
  ];
  const known = marks.filter((m): m is [number, string, string] => m[0] != null);
  const lo = Math.floor((Math.min(...known.map((m) => m[0])) - 10) / 20) * 20;
  const hi = Math.ceil((Math.max(...known.map((m) => m[0])) + 10) / 20) * 20;
  const acc = s.accumulation.map((p) => [p.x, p.y * 100] as [number, number]);
  const say = cls == null ? null
    : cls <= 2 ? `冷却失效时最高到 ${fix(s.mtsrC, 0)} ℃，低于${cls === 1 ? `沸点 ${fix(i.mttC, 0)} ℃，也低于` : ""} TD24 ${fix(s.td24C, 0)} ℃：${cls === 1 ? "不会冲料，也不会引发分解" : "不会引发分解；超过沸点前蒸发冷却能挡一下"}。`
      : cls === 3 ? `冷却失效时最高到 ${fix(s.mtsrC, 0)} ℃，超过沸点 ${fix(i.mttC, 0)} ℃，会沸腾冲料；还低于 TD24 ${fix(s.td24C, 0)} ℃。要靠回流冷凝和泄压保住。`
        : `冷却失效时最高到 ${fix(s.mtsrC, 0)} ℃，到了 TD24 ${fix(s.td24C, 0)} ℃ 以上，可能引发分解。要改工艺（滴加慢一点、温度低一点）或者加专门的保护。`;
  const lines = [
    `工艺温度 Tp\t${fix(i.tpC)} ℃`, `加料\t${i.mode === "batch" ? "一次加完" : `滴加 ${fix(i.doseMin, 0)} min`}`, `比热 cp\t${fix(i.cpKJkgK, 2)} kJ/(kg·K)`, `反应放热\t${fix(s.qKJkg)} kJ/kg`,
    `绝热温升 ΔTad\t${fix(s.dTadK)} K`, `最大积累度\t${fix(s.xMax * 100, 0)} %`, `MTSR\t${fix(s.mtsrC)} ℃`, `MTT\t${fix(i.mttC)} ℃`, `TD24\t${fix(s.td24C)} ℃`,
    `TMRad（从 MTSR 起）\t${fix(s.tmrAtMtsrH)} h`, `危险度（Stoessel）\t${cls ?? "—"} 级`,
  ];
  const copy = async () => { try { await navigator.clipboard.writeText(lines.join("\n")); setCopied(true); setTimeout(() => setCopied(false), 1500); } catch { /* 剪贴板不让用 */ } };
  const exportCsv = () => {
    const rows = ["项目,值", ...lines.map((l) => l.replace("\t", ",")), "", "时间 min,积累度 %", ...acc.map(([x, y]) => `${x},${y}`)];
    const blob = new Blob(["﻿" + rows.join("\n")], { type: "text/csv;charset=utf-8" });
    const a = document.createElement("a"); a.href = URL.createObjectURL(blob); a.download = "热安全参数.csv"; a.click(); URL.revokeObjectURL(a.href);
  };
  const big = (k: string, v: string, unit: string, sub?: string) => (
    <>
      <div style={css("display: flex; align-items: baseline; gap: 10px; padding: 9px 0 2px; border-bottom: 1px solid var(--line-soft)")}>
        <span style={css("font-size: 12.5px; color: var(--muted); white-space: nowrap")}>{tt(k)}</span>
        <span style={css("flex: 1")}></span>
        <span style={css(`${NUM}; font-size: 20px; font-weight: 500`)}>{v}</span>
        <span style={css("font-size: 12px; color: var(--muted)")}>{unit}</span>
      </div>
      {sub ? <div style={css("font-size: 11.5px; color: var(--faint); margin: 2px 0 4px; text-align: right")}>{tt(sub)}</div> : null}
    </>
  );
  return (
    <>
      <section className="card" style={css("flex: 1; min-width: 0; display: flex; flex-direction: column; min-height: 0; overflow: auto")}>
        <div style={css("display: flex; align-items: center; gap: 12px; margin-bottom: 4px")}>
          <h3 style={css("margin: 0")}>{tt(i.mode === "batch" ? "一次加完：全部积累" : "滴加时的积累")}</h3>
          <span className="muted" style={css("font-size: 12px")}>{tt("冷却在这时候失效，积累的这些全放出来，温度最高到 MTSR")}</span>
        </div>
        {acc.length ? (
          <Chart height={250} xLabel="时间 min" yLabel="积累度 %（加进去还没反应的）" yRange={[0, Math.max(10, Math.ceil(Math.max(...acc.map((p) => p[1])) / 10) * 10)]} series={[{ points: acc, color: "#3B33A6" }]}
            over={(a) => (i.mode === "semibatch" ? (
              <>
                <rect x={a.X(0)} y={a.T} width={Math.max(0, a.X(i.doseMin) - a.X(0))} height={a.B - a.T} fill="#F2F3F6" />
                <text x={(a.X(0) + a.X(i.doseMin)) / 2} y={a.T + 14} textAnchor="middle" fontSize="11" fill="#6B7280">{tt("滴加中")}</text>
              </>
            ) : null)}
            top={(a) => (
              <>
                <circle cx={a.X(s.tAtMaxMin)} cy={a.Y(s.xMax * 100)} r="4.5" fill="#fff" stroke="#C42626" strokeWidth="1.6" />
                <text x={a.X(s.tAtMaxMin) + 8} y={a.Y(s.xMax * 100) - 6} fontSize="11.5" fill="#C42626" fontWeight="600">{tt(`最大 ${fix(s.xMax * 100, 0)} % · ${fix(s.tAtMaxMin, 0)} min`)}</text>
              </>
            )} />
        ) : <div className="muted" style={css("height: 120px; display: flex; align-items: center; justify-content: center; font-size: 12.5px")}>{tt("没用动力学：按全部积累算（最保守）")}</div>}
        <div style={css("display: flex; align-items: center; gap: 12px; margin: 10px 0 2px; padding-top: 10px; border-top: 1px solid var(--line-soft)")}>
          <h3 style={css("margin: 0")}>{tt("几个温度的先后")}</h3>
          <span className="muted" style={css("font-size: 12px")}>{tt("Tp → MTSR → MTT → TD24 从低到高就安全")}</span>
        </div>
        <Chart height={300} xLabel="" yLabel="℃" xRange={[0, 1]} hideX yRange={[lo, hi]} yTicks={Math.min(8, (hi - lo) / 20)} series={[]}
          top={(a) => (
            <>
              {known.map(([v, label, c]) => (
                <g key={label}>
                  <line x1={a.X(0.08)} x2={a.X(0.55)} y1={a.Y(v)} y2={a.Y(v)} stroke={c} strokeWidth="2" strokeDasharray={c === "#9AA1AC" ? "5 4" : undefined} />
                  <text x={a.X(0.57)} y={a.Y(v) + 4} fontSize="12" fill={c} fontWeight="600">{tt(label)}</text>
                  <text x={a.R - 2} y={a.Y(v) + 4} textAnchor="end" fontSize="12.5" fill={c} fontWeight="600" fontFamily="JetBrains Mono, monospace">{`${fix(v, 0)} ℃`}</text>
                </g>
              ))}
              {s.xMax < 1 ? (
                <>
                  <line x1={a.X(0.16)} x2={a.X(0.16)} y1={a.Y(i.tpC) - 3} y2={a.Y(s.mtsrC) + 6} stroke="#3B33A6" strokeWidth="1.5" />
                  <text x={a.X(0.18)} y={(a.Y(i.tpC) + a.Y(s.mtsrC)) / 2 + 4} fontSize="11.5" fill="#3B33A6">{`+ ${fix(s.xMax * 100, 0)} % × ΔTad ${fix(s.dTadK, 0)} K`}</text>
                </>
              ) : null}
            </>
          )} />
      </section>

      <section className="card" style={css("width: 380px; flex: none; display: flex; flex-direction: column; min-height: 0")}>
        <div style={css("display: flex; align-items: center; gap: 10px; padding-bottom: 12px; border-bottom: 1px solid var(--line-soft)")}>
          <span style={css(`width: 44px; height: 44px; border-radius: 50%; background: ${cls ? STOESSEL[cls][2] : "var(--track)"}; display: flex; align-items: center; justify-content: center; flex: none`)}>
            <span className="ms" aria-hidden="true" style={css(`font-size: 22px; color: ${cls ? STOESSEL[cls][1] : "var(--muted)"}`)}>{"shield"}</span>
          </span>
          <div style={css("flex: 1")}>
            <div className="muted" style={css("font-size: 11.5px")}>{tt("危险度分级（Stoessel）")}</div>
            <div style={css("font-size: 18px; font-weight: 600")}>{cls ? tt(`${cls} 级 · ${STOESSEL[cls][0]}`) : tt("分不了级")}</div>
          </div>
        </div>
        <div style={css("flex: 1; min-height: 0; overflow: auto")}>
          {say ? <div style={css("font-size: 12.5px; color: var(--text-2); line-height: 1.6; padding: 10px 0")}>{tt(say)}</div> : null}
          {big("绝热温升 ΔTad", fix(s.dTadK, 0), "K", `放热 ${fix(s.qKJkg)} kJ/kg ÷ cp ${fix(i.cpKJkgK, 2)}`)}
          {big("MTSR", fix(s.mtsrC, 0), "℃", `${fix(i.tpC, 0)} + ${fix(s.xMax * 100, 0)} % × ${fix(s.dTadK, 0)}`)}
          {big("最大积累度", fix(s.xMax * 100, 0), "%", i.mode === "semibatch" ? `滴加 ${fix(s.tAtMaxMin, 0)} min 时` : "一次加完")}
          {big("TD24", fix(s.td24C, 0), "℃", s.decomposition ? `分解 Ea ${fix(s.decomposition.eaKJmol)} kJ/mol · Kissinger` : "")}
          {big("TMRad（从 MTSR 起）", s.tmrAtMtsrH == null ? "—" : s.tmrAtMtsrH > 1000 ? "> 1000" : fix(s.tmrAtMtsrH, 0), "h", s.tmrAtMtsrH == null ? "" : s.tmrAtMtsrH >= 24 ? "> 24 h" : "< 24 h：时间不够处置")}
          {s.why.map((w, j) => (
            <div key={j} className="check info" style={css("align-items: flex-start; margin-top: 8px")}><span className="ms" aria-hidden="true">{"info"}</span><span>{tt(w)}</span></div>
          ))}
          {s.alternative ? (
            <div className="check warn" style={css("align-items: flex-start; margin-top: 8px")}>
              <span className="ms" aria-hidden="true">{"warning"}</span>
              <span>{tt(`滴加改成 ${fix(s.alternative.doseMin, 0)} min：积累度 ${fix(s.alternative.xMax * 100, 0)} %，MTSR ${fix(s.alternative.mtsrC, 0)} ℃` + (s.alternative.stoessel ? ` → ${s.alternative.stoessel} 级（${STOESSEL[s.alternative.stoessel][0]}）` : ""))}</span>
            </div>
          ) : null}
          {stale ? <div className="check warn" style={css("align-items: flex-start; margin-top: 8px")}><span className="ms" aria-hidden="true">{"warning"}</span><span>{tt("拟合以后数据改过：先重新拟合，再算一次")}</span></div> : null}
          <div style={css("font-size: 11.5px; color: var(--faint); margin-top: 10px")}>{tt(`${s.by} ${whenAt(s.at)} 算的`) + (s.fitAt ? tt(` · 动力学用 ${whenAt(s.fitAt)} 的拟合`) : tt(" · 没用拟合的动力学"))}</div>
        </div>
        <div style={css("display: flex; justify-content: space-around; padding-top: 14px; border-top: 1px solid var(--line-soft)")}>
          <Rnd icon={copied ? "check" : "content_copy"} label={copied ? "复制好了" : "复制结果"} onClick={() => void copy()} />
          <Rnd icon="download" label="导出数据" onClick={exportCsv} />
          <Rnd icon="picture_as_pdf" label="导出报告" primary onClick={() => setReport(true)} />
        </div>
        {report ? <ReportDialog onClose={() => setReport(false)} /> : null}
      </section>
    </>
  );
}
