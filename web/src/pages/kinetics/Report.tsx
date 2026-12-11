import { useEffect, useState, type ReactNode } from "react";
import { createPortal } from "react-dom";
import { api } from "../../api/rest";
import type { KinReportDto } from "../../api/types";
import { Body, ErrLine, Foot, Head, Label, Modal, stamp, TextArea, TextBox } from "../../app/dialog";
import { css } from "../../design/css";
import { t as tt } from "../../i18n";
import { Chart, COLORS, fix, MODEL_NAME, sci, STOESSEL, thin } from "./ui";

/**
 * 导出报告（和实验报告一样：界面排版，交给浏览器打印，「另存为 PDF」）。
 * 内容由 Runtime 给（这次拟合用到的数据、拟合结果、安全参数），带校验码；导出这件事连同校验码记在审计里。
 */
export function ReportDialog({ onClose }: { onClose: () => void }) {
  const [title, setTitle] = useState("");
  const [note, setNote] = useState("");
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const [printing, setPrinting] = useState<KinReportDto | null>(null);
  const [done, setDone] = useState<string | null>(null);
  const go = async () => {
    setBusy(true); setErr(null); setDone(null);
    try { setPrinting(await api.kinReport(title.trim() || null, note.trim() || null)); }
    catch (e) { setErr((e as Error).message); } finally { setBusy(false); }
  };
  return (
    <Modal label="导出报告" width={560} onClose={onClose}>
      <Head icon="picture_as_pdf" title="导出报告" onClose={onClose}
        sub={tt("内容：用到的数据、拟合结果和核对、安全参数和分级。点「导出」后在打印窗口里选「另存为 PDF」。")} />
      <Body>
        <Label text="标题" note="不填就叫「反应动力学和热安全报告」" first />
        <TextBox value={title} onChange={setTitle} placeholder={tt("比如：酯化反应 · 热安全评估")} label="标题" />
        <Label text="备注" note="可以不写 · 印在报告开头" />
        <TextArea value={note} onChange={setNote} placeholder={tt("比如：样品批号、谁做的量热")} label="备注" />
        {done ? <div className="check info" style={css("align-items: center; margin-top: 12px")}><span className="ms" aria-hidden="true" style={css("color: var(--green)")}>{"check_circle"}</span><span>{done}</span></div> : null}
        <ErrLine text={err} />
      </Body>
      <Foot>
        <button type="button" className="btn line" onClick={onClose}>{tt(done ? "关掉" : "不导了")}</button>
        <button type="button" className="btn primary" style={css("background: var(--text)")} disabled={busy || !!printing} onClick={() => void go()}>
          <span className="ms" aria-hidden="true" style={css("font-size: 18px;")}>{"picture_as_pdf"}</span>{tt(busy ? "正在准备…" : "导出")}
        </button>
      </Foot>
      {printing ? <PrintPortal r={printing} onDone={() => { setDone(tt(`已经交给打印 · 校验码 ${printing.fingerprint}`)); setPrinting(null); }} /> : null}
    </Modal>
  );
}

const PRINT_CSS = `
#mc-print { display: none; }
@media print {
  body.mc-printing > *:not(#mc-print) { display: none !important; }
  body.mc-printing #mc-print { display: block; }
  @page { size: A4; margin: 14mm 14mm 16mm; }
}
`;

function PrintPortal({ r, onDone }: { r: KinReportDto; onDone: () => void }) {
  const [host] = useState(() => { const el = document.createElement("div"); el.id = "mc-print"; return el; });
  useEffect(() => {
    const style = document.createElement("style");
    style.textContent = PRINT_CSS;
    document.head.appendChild(style);
    document.body.appendChild(host);
    document.body.classList.add("mc-printing");
    const after = () => { document.body.classList.remove("mc-printing"); onDone(); };
    window.addEventListener("afterprint", after, { once: true });
    const t = setTimeout(() => window.print(), 600);   // 等曲线量好宽度、画好
    return () => {
      clearTimeout(t);
      window.removeEventListener("afterprint", after);
      document.body.classList.remove("mc-printing");
      host.remove();
      style.remove();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  return createPortal(<PrintReport r={r} />, host);
}

const BASELINE: Record<string, string> = { end: "末段水平线", linear: "两端连直线", none: "不扣" };

export function PrintReport({ r }: { r: KinReportDto }) {
  const f = r.fit;
  const s = r.safety;
  const S = (t: string) => <div style={css("font-size: 13px; font-weight: 600; margin: 18px 0 6px; break-after: avoid")}>{tt(t)}</div>;
  const kv = (k: string, v: ReactNode) => (
    <div style={css("display: flex; gap: 10px; font-size: 11px; padding: 3px 0; border-bottom: .5px solid #E2E4E9")}>
      <span style={css("color: #6B7280; white-space: nowrap")}>{tt(k)}</span><span style={css("flex: 1")}></span><span style={css("text-align: right; overflow-wrap: anywhere")}>{v}</span>
    </div>
  );
  const th = "text-align: left; font-weight: 600; color: #6B7280; padding: 3px 6px 3px 0; border-bottom: .5px solid #9AA1AC; white-space: nowrap";
  const td = "padding: 3px 6px 3px 0; border-bottom: .5px solid #E2E4E9; vertical-align: top";
  const ci = (lo: number | null, hi: number | null, d = 1) => (lo == null || hi == null ? "—" : `${fix(lo, d)} ~ ${fix(hi, d)}`);
  const A = f ? Math.exp(f.lnA.value) : null;
  const cls = s?.stoessel ?? null;
  return (
    <div style={css("position: relative; width: 690px; color: #16181D; font-family: Poppins, 'Noto Sans SC', system-ui, sans-serif; font-size: 11px; line-height: 1.5; font-variant-numeric: tabular-nums")}>
      <div style={css("display: flex; align-items: center; gap: 8px; padding-bottom: 8px; border-bottom: 1px solid #16181D")}>
        <img src="/design/logo-htlab.svg" alt="" style={css("height: 18px")} />
        <span style={css("flex: 1")}></span>
        <span style={css("font-size: 9px; color: #6B7280")}>{tt("动力学和热安全报告")}{" · "}<span className="mono">{r.fingerprint}</span></span>
      </div>
      <div style={css("font-size: 18px; font-weight: 600; margin-top: 12px")}>{r.title}</div>
      <div style={css("font-size: 11px; color: #6B7280")}>{`${r.generatedBy} · ${stamp(r.generatedAt)} · ${r.station}`}</div>
      {r.note ? <div style={css("margin-top: 6px; white-space: pre-wrap")}>{r.note}</div> : null}

      {S("1. 数据")}
      <table style={css("width: 100%; border-collapse: collapse; font-size: 10.5px")}>
        <thead><tr>{["名字", "方式", "温度 / 升温速率", "时长", "点数", "积分放热", "基线", "文件"].map((h) => <th key={h} style={css(th)}>{tt(h)}</th>)}</tr></thead>
        <tbody>
          {r.datasets.map((d) => (
            <tr key={d.id}>
              <td style={css(td)}>{d.name}</td>
              <td style={css(td)}>{tt(d.mode === "isothermal" ? "等温" : "升温")}</td>
              <td style={css(td)} className="mono">{d.mode === "isothermal" ? `${fix(d.temperatureC)} ℃` : `${fix(d.heatingRateKMin)} K/min`}</td>
              <td style={css(td)} className="mono">{`${(d.durationS / 60).toFixed(0)} min`}</td>
              <td style={css(td)} className="mono">{d.points.toLocaleString()}</td>
              <td style={css(td)} className="mono">{`${fix(d.summary.qKJkg)} kJ/kg`}</td>
              <td style={css(td)}>{tt(BASELINE[d.baseline] ?? d.baseline)}</td>
              <td style={css(td + "; overflow-wrap: anywhere")}>{d.fileName}</td>
            </tr>
          ))}
        </tbody>
      </table>

      {f && A != null ? (
        <>
          {S("2. 动力学拟合")}
          {r.fitStale ? <div style={css("color: #BA7517; margin-bottom: 4px")}>{tt("注意：拟合以后用到的数据改过或删过，下面是改之前的拟合结果。")}</div> : null}
          <div style={css("color: #3F4450; margin-bottom: 6px")}>
            {tt(`模型：${MODEL_NAME[f.model]}，dα/dt = A·exp(−Ea/RT)·(1−α)ⁿ；${f.datasets.length} 组等温数据一起做最小二乘拟合（累计放热），每组的总放热和基线偏差一起拟合。${f.by} ${stamp(f.at)} 拟合。`)}
          </div>
          <table style={css("width: 100%; border-collapse: collapse")}>
            <thead><tr>{["参数", "值", "95% 置信区间", "单位"].map((h) => <th key={h} style={css(th)}>{tt(h)}</th>)}</tr></thead>
            <tbody>
              {f.dHrKJmol ? <tr><td style={css(td)}>{tt("反应热 ΔHr")}</td><td style={css(td)} className="mono"><b>{fix(f.dHrKJmol.value)}</b></td><td style={css(td)} className="mono">{ci(f.dHrKJmol.low, f.dHrKJmol.high)}</td><td style={css(td)}>kJ/mol</td></tr>
                : <tr><td style={css(td)}>{tt("反应放热（每千克，没填浓度）")}</td><td style={css(td)} className="mono"><b>{fix(f.meanQKJkg)}</b></td><td style={css(td)}>—</td><td style={css(td)}>kJ/kg</td></tr>}
              <tr><td style={css(td)}>{tt("反应级数 n")}</td><td style={css(td)} className="mono"><b>{fix(f.n.value, 2)}</b></td><td style={css(td)} className="mono">{f.model === "nth" ? ci(f.n.low, f.n.high, 2) : tt("固定")}</td><td style={css(td)}></td></tr>
              <tr><td style={css(td)}>{tt("活化能 Ea")}</td><td style={css(td)} className="mono"><b>{fix(f.eaKJmol.value)}</b></td><td style={css(td)} className="mono">{ci(f.eaKJmol.low, f.eaKJmol.high)}</td><td style={css(td)}>kJ/mol</td></tr>
              <tr><td style={css(td)}>{tt("指前因子 A")}</td><td style={css(td)} className="mono"><b>{sci(A, 2)}</b></td><td style={css(td)} className="mono">{f.lnA.low != null && f.lnA.high != null ? `${sci(Math.exp(f.lnA.low))} ~ ${sci(Math.exp(f.lnA.high))}` : "—"}</td><td style={css(td)}>1/s</td></tr>
              {f.datasets.map((d) => (
                <tr key={d.datasetId}><td style={css(td)}>{tt(`速率常数 k（${d.temperatureC} ℃）`)}</td><td style={css(td)} className="mono">{sci(d.k, 2)}</td><td style={css(td)} className="mono">{`R² ${d.r2.toFixed(3)} · ${tt("总放热")} ${fix(d.qKJkg)} kJ/kg`}</td><td style={css(td)}>1/s</td></tr>
              ))}
            </tbody>
          </table>
          <div style={css("display: flex; gap: 24px; margin-top: 6px")}>
            <div style={css("flex: 1")}>
              {kv("拟合好坏 R²（热流）", f.r2.toFixed(4))}
              {kv("R²（转化率）", f.r2Alpha.toFixed(4))}
              {kv("热流残差（均方根）", `${fix(f.rmsWkg, 2)} W/kg`)}
            </div>
            <div style={css("flex: 1")}>
              {kv("无模型法（Friedman）Ea", f.friedmanEaKJmol != null ? `${fix(f.friedmanEaKJmol)} kJ/mol` : "—")}
              {f.others.map((o) => <div key={o.model}>{kv(`${MODEL_NAME[o.model]}模型 R²`, o.r2.toFixed(4))}</div>)}
              {kv("点数", f.points.toLocaleString())}
            </div>
          </div>
          {f.notes.map((n, i) => <div key={i} style={css("color: #3F4450; margin-top: 3px")}>{"· " + tt(n)}</div>)}
          <div style={css("margin-top: 8px; break-inside: avoid")}>
            <div style={css("display: flex; gap: 14px; font-size: 10px; color: #3F4450")}>
              <span>{tt("转化率：点是实测，线是拟合")}</span>
              {f.datasets.map((d, i) => <span key={d.datasetId} style={css("display: inline-flex; align-items: center; gap: 5px")}><span style={css(`width: 14px; height: 0; border-top: 2px solid ${COLORS[i % COLORS.length]}`)}></span>{`${d.temperatureC} ℃`}</span>)}
            </div>
            <Chart height={230} xLabel="时间 min" yLabel="转化率 α" yRange={[0, 1]} series={f.datasets.flatMap((d, i) => [
              { points: thin(d.curve, 50).map((p) => [p.t / 60, p.alphaExp] as [number, number]), color: COLORS[i % COLORS.length], kind: "dots" as const },
              { points: d.curve.map((p) => [p.t / 60, p.alphaFit] as [number, number]), color: COLORS[i % COLORS.length] },
            ])} />
          </div>
        </>
      ) : null}

      {s ? (
        <>
          {S(f ? "3. 安全参数" : "2. 安全参数")}
          <div style={css("display: flex; gap: 24px")}>
            <div style={css("flex: 1")}>
              {kv("工艺温度 Tp", `${fix(s.input.tpC)} ℃`)}
              {kv("加料方式", tt(s.input.mode === "batch" ? "一次加完（间歇）" : `滴加 ${fix(s.input.doseMin, 0)} min（半间歇）`))}
              {kv("比热 cp", `${fix(s.input.cpKJkgK, 2)} kJ/(kg·K)`)}
              {kv("反应放热", `${fix(s.qKJkg)} kJ/kg`)}
              {kv("最高技术温度 MTT", s.input.mttC != null ? `${fix(s.input.mttC)} ℃` : "—")}
              {kv("反应动力学", s.fitAt ? tt(`${stamp(s.fitAt)} 的拟合`) : tt("没用（按全部积累）"))}
            </div>
            <div style={css("flex: 1")}>
              {kv("绝热温升 ΔTad", <b>{`${fix(s.dTadK)} K`}</b>)}
              {kv("最大积累度", `${fix(s.xMax * 100, 0)} %${s.input.mode === "semibatch" ? tt(`（滴加 ${fix(s.tAtMaxMin, 0)} min 时）`) : ""}`)}
              {kv("MTSR", <b>{`${fix(s.mtsrC)} ℃`}</b>)}
              {kv("TD24", s.td24C != null ? `${fix(s.td24C)} ℃` : "—")}
              {kv("TMRad（从 MTSR 起）", s.tmrAtMtsrH != null ? `${s.tmrAtMtsrH > 1000 ? "> 1000" : fix(s.tmrAtMtsrH, 0)} h` : "—")}
              {kv("危险度分级（Stoessel）", <b>{cls ? tt(`${cls} 级 · ${STOESSEL[cls][0]}`) : tt("分不了级")}</b>)}
            </div>
          </div>
          {s.decomposition ? <div style={css("color: #3F4450; margin-top: 4px")}>
            {tt(`分解动力学（Kissinger，${s.decomposition.peaks.length} 个升温速率）：Ea ${fix(s.decomposition.eaKJmol)} kJ/mol，分解热 ${fix(s.decomposition.qdKJkg)} kJ/kg；峰温 ` + s.decomposition.peaks.map((p) => `${fix(p.x)} K/min → ${fix(p.y)} ℃`).join("，") + "。")}
          </div> : null}
          {s.why.map((w, i) => <div key={i} style={css("color: #3F4450; margin-top: 3px")}>{"· " + tt(w)}</div>)}
          {s.alternative ? <div style={css("color: #3F4450; margin-top: 3px")}>
            {"· " + tt(`滴加改成 ${fix(s.alternative.doseMin, 0)} min：积累度 ${fix(s.alternative.xMax * 100, 0)} %，MTSR ${fix(s.alternative.mtsrC, 0)} ℃` + (s.alternative.stoessel ? `，${s.alternative.stoessel} 级` : ""))}
          </div> : null}
          {s.accumulation.length ? (
            <div style={css("margin-top: 8px; break-inside: avoid")}>
              <div style={css("font-size: 10px; color: #3F4450")}>{tt("积累度（加进去还没反应的）")}</div>
              <Chart height={190} xLabel="时间 min" yLabel="%" series={[{ points: s.accumulation.map((p) => [p.x, p.y * 100] as [number, number]), color: "#3B33A6" }]} />
            </div>
          ) : null}
          <div style={css("color: #6B7280; margin-top: 6px; font-size: 10px")}>
            {tt("公式：ΔTad = 放热 ÷ cp；MTSR = Tp + 最大积累度 × ΔTad；TMRad = cp·R·T² ÷ (q·Ea)（零级近似）；TD24 是 TMRad = 24 h 的温度；分级照 Stoessel（Tp、MTSR、MTT、TD24 的先后）。")}
          </div>
        </>
      ) : null}

      <div style={css("margin-top: 16px; padding-top: 6px; border-top: .5px solid #9AA1AC; font-size: 9.5px; color: #6B7280")}>
        {tt(`校验码 ${r.fingerprint} · ${r.generatedBy} ${stamp(r.generatedAt)} 导出 · 报告里的数字直接取自软件里存的拟合和计算结果；导出这件事连同校验码记在审计里，可以核对。结果的准不准取决于量热数据本身（温度、基线、做了几个温度）。`)}
      </div>
    </div>
  );
}
