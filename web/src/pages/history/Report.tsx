import { useEffect, useState, type ReactNode } from "react";
import { createPortal } from "react-dom";
import type { AuditEntryDto, ExperimentDetailDto, ReportDto, ReportRequest } from "../../api/types";
import { api } from "../../api/rest";
import { clock, NONE, num } from "../../app/format";
import { Check, ErrLine, Foot, Head, Label, Modal, Note, Seg, TextBox, stamp } from "../../app/dialog";
import { css } from "../../design/css";
import { t as tt } from "../../i18n";
import { Chart } from "./Chart";
import { useSeries } from "./Detail";
import { ENDED, nodeLook, paramName, runDuration, saveBlob, spanOf, spanText, stateLook, whatText } from "./model";

/**
 * 导出实验报告（画板 Helm-ReportExport）。
 * Excel：Runtime 生成 .xlsx（概要、参数、步骤、变量、曲线、报警、操作、原始数据各一页），这里只负责存下来。
 * PDF：Runtime 给报告内容和校验码，这里排成 A4 的样子，用浏览器的打印存成 PDF（打印框里选「存储为 PDF」）。
 * 两种都带校验码、都记进审计。签了名的带执行、审核签名。可以选英文版（报告自己的字换成英文，人写的照原样）。没做的（给客户的模板）灰着；导出多次在列表上勾选后「批量导出」。
 */

type Opts = { parameters: boolean; curves: boolean; steps: boolean; operations: boolean; alarms: boolean; audit: boolean; rawData: boolean; signatures: boolean };

export function ReportDialog({ d, ops, onClose }: { d: ExperimentDetailDto; ops: AuditEntryDto[] | null; onClose: () => void }) {
  const e = d.experiment;
  const [format, setFormat] = useState<"pdf" | "excel">("pdf");
  const [o, setO] = useState<Opts>({ parameters: true, curves: d.series.length > 0, steps: true, operations: true, alarms: true, audit: false, rawData: false, signatures: (d.signatures?.length ?? 0) > 0 });
  const [watermark, setWatermark] = useState("");
  const [lang, setLang] = useState<"zh" | "en">("zh");
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const [printing, setPrinting] = useState<ReportDto | null>(null);
  const [done, setDone] = useState<string | null>(null);
  const set = (k: keyof Opts) => (v: boolean) => setO((x) => ({ ...x, [k]: v }));
  // 放进报告的曲线：记的笔数最多的 3 路（和「曲线」页先勾的一样）
  const curveSeries = [...d.series].sort((a, b) => b.points - a.points).slice(0, 3);
  const curveNames = curveSeries.map((s) => `${s.deviceName ?? s.deviceId} ${s.name}`);
  const ended = ENDED.includes(e.state);

  const go = async () => {
    setBusy(true);
    setErr(null);
    const req: Omit<ReportRequest, "format"> = {
      ...o, rawData: format === "excel" && o.rawData, summary: true, watermark: watermark.trim() || null, tags: curveSeries.map((s) => s.tag), language: lang,
    };
    try {
      if (format === "excel") {
        const { blob, fingerprint } = await api.reportExcel(e.runId, req);
        const day = new Date(e.startedAt);
        const p = (n: number) => String(n).padStart(2, "0");
        saveBlob(blob, `${lang === "en" ? "Experiment-report" : "实验报告"}-${e.flowName}-${day.getFullYear()}${p(day.getMonth() + 1)}${p(day.getDate())}-${p(day.getHours())}${p(day.getMinutes())}.xlsx`);
        setDone(`已经导出 Excel · 校验码 ${fingerprint ?? NONE}`);
      } else {
        setPrinting(await api.reportPdf(e.runId, req));
      }
    } catch (x) {
      setErr(x instanceof Error ? x.message : String(x));
    } finally {
      setBusy(false);
    }
  };

  return (
    <Modal label="导出实验报告" width={900} onClose={onClose}>
      <Head icon={format === "pdf" ? "picture_as_pdf" : "table_view"} title="导出实验报告" onClose={onClose}
        sub={tt([e.runId, e.flowName, spanText(e)].join(" · "))} warn={ended ? null : tt("这次运行还没结束，结束以后才能导出")} />
      <div style={css("padding: 0 24px")}>
        <div style={css("display: flex; gap: 24px; padding-top: 8px; flex-wrap: wrap")}>
          <div style={css("flex: 1; min-width: 300px")}>
            <Label text="格式" />
            <Seg value={format} onPick={setFormat} options={[{ id: "pdf", label: "PDF · 给人看" }, { id: "excel", label: "Excel · 拿去算" }]} />
            <Label text="放进报告的" />
            <div style={css("display: grid; grid-template-columns: 1fr 1fr; gap: 0 18px")}>
              <Check small on disabled title="概要总是有">{tt("概要和结果")}</Check>
              <Check small on={o.parameters} onChange={set("parameters")}>{tt("参数和流程版本")}</Check>
              <Check small on={o.curves} onChange={set("curves")} disabled={!d.series.length} title={d.series.length ? undefined : "这次运行没有记下读数"}>
                <span>{tt("曲线")}<Sub>{d.series.length ? tt(`${curveNames.join("、")} · ${Math.min(3, d.series.length)} 条`) : tt("这次没有记下读数")}</Sub></span>
              </Check>
              <Check small on={o.steps} onChange={set("steps")}>
                <span>{tt("步骤和变量")}<Sub>{tt(`${d.nodes.length} 步 · ${d.variables.length} 次变量变化`)}</Sub></span>
              </Check>
              <Check small on={o.operations} onChange={set("operations")}>
                <span>{tt("操作记录")}<Sub>{ops ? tt(`${ops.length} 条`) : tt("在取")}</Sub></span>
              </Check>
              <Check small on={o.alarms} onChange={set("alarms")}>
                <span>{tt("报警")}<Sub>{tt(`这次 ${d.alarms.length} 条`)}</Sub></span>
              </Check>
              <Check small on={o.signatures} onChange={set("signatures")} disabled={!d.signatures?.length} title={d.signatures?.length ? undefined : "还没人签：在概要底下「报告签名」里签"}>
                <span>{tt("签名")}<Sub>{tt(d.signatures?.length ? d.signatures.map((x) => `${x.name} · ${x.meaning === "Review" ? "审核" : "执行"}`).join("，") : "执行和审核 · 还没人签")}</Sub></span>
              </Check>
              <Check small on={o.audit} onChange={set("audit")}>
                <span>{tt("审计摘要")}<Sub>{tt(`这次运行相关的 ${ops?.length ?? 0} 条 · 带指纹`)}</Sub></span>
              </Check>
              <Check small on={format === "excel" && o.rawData} onChange={set("rawData")} disabled={format !== "excel" || !d.series.length}
                title={format !== "excel" ? "原始数据只有 Excel 有" : undefined}>
                <span>{tt("原始数据表")}<Sub>{tt("运行期间每 2–5 s 一笔 · 只有 Excel 有")}</Sub></span>
              </Check>
            </div>
            <div style={css("display: grid; grid-template-columns: 1fr 1fr; gap: 14px")}>
              <div>
                <Label text="语言" />
                <Seg value={lang} onPick={setLang} options={[{ id: "zh", label: "中文" }, { id: "en", label: "English" }]} />
                {lang === "en" ? <div style={css("font-size: 11px; color: var(--muted); margin-top: 4px")}>{tt("报告自己的字换成英文；流程名、步骤名、备注、审计里做了什么照原样。右边的预览还是中文；批量导出只有中文")}</div> : null}
              </div>
              <div>
                <Label text="模板" />
                <Seg value="lab" onPick={() => {}} options={[{ id: "lab", label: "实验室标准" }, { id: "client", label: "给客户", disabled: true, title: "还没做" }]} />
              </div>
            </div>
            <Label text="水印" note="选填" />
            <TextBox value={watermark} onChange={setWatermark} placeholder="比如：仅供内部使用" label="水印" />
            <Label text="一次导出几次" />
            <div style={css("font-size: 12.5px; color: var(--text-2)")}>{tt("只有这一次 · 要导出多次在列表上勾选后点「批量导出」")}</div>
          </div>
          <div>
            <Label text="预览" />
            <Preview d={d} ops={ops} o={o} watermark={watermark} tag={curveSeries[0]?.tag} />
          </div>
        </div>
        <ErrLine text={err} />
        {done ? <div style={css("font-size: 12px; color: var(--green); margin-top: 8px")}>{tt(done)}</div> : null}
      </div>
      <Note>{tt(format === "pdf"
        ? "报告里的数字直接取自运行记录，不能手改。每份报告带校验码，导出这件事连同校验码记进审计，拿到报告可以到审计里核对。PDF 用浏览器打印：在打印框里选「存储为 PDF」。"
        : "报告里的数字直接取自运行记录，不能手改。每份报告带校验码，导出这件事连同校验码记进审计，拿到报告可以到审计里核对。")}</Note>
      <Foot>
        <button type="button" className="btn line" onClick={onClose}>{tt(done ? "关掉" : "取消")}</button>
        <button type="button" className="btn primary" style={css("background: var(--text)")} disabled={busy || !ended} onClick={() => void go()}>
          <span className="ms" aria-hidden="true" style={css("font-size: 18px;")}>{"download"}</span>
          {tt(busy ? "在准备" : format === "pdf" ? "导出 PDF" : "导出 Excel")}
        </button>
      </Foot>
      {printing ? <PrintPortal report={printing} onDone={(fp) => { setPrinting(null); setDone(`已经交给打印 · 校验码 ${fp}`); }} /> : null}
    </Modal>
  );
}

const Sub = ({ children }: { children: ReactNode }) => <span style={css("display: block; font-size: 11px; color: var(--muted)")}>{children}</span>;

/** 右边的小预览（画板上那张 A4 小图），用真的运行记录；校验码导出时才算 */
function Preview({ d, ops, o, watermark, tag }: { d: ExperimentDetailDto; ops: AuditEntryDto[] | null; o: Opts; watermark: string; tag?: string }) {
  const e = d.experiment;
  const params = Object.entries(e.parameterOverrides).slice(0, 4);
  const { data } = useSeries(e.runId, o.curves && tag ? [tag] : []);
  const first = tag ? data[tag] : undefined;
  const cs = d.series.find((x) => x.tag === tag);
  const [from, to] = spanOf(d);
  const line = (k: ReactNode, v: ReactNode, key?: string) => (
    <div key={key} style={css("display: flex; font-size: 7.5px; padding: 2px 0; border-bottom: .5px solid #EEF0F3")}>
      <span style={css("color: #6B7280")}>{k}</span><span style={css("flex: 1")}></span><span>{v}</span>
    </div>
  );
  return (
    <div style={css("position: relative; overflow: hidden; width: 300px; height: 424px; background: #fff; box-shadow: 0 0 0 1px var(--line), 0 8px 20px -10px rgba(16,24,40,.25); padding: 18px 20px; font-size: 8px; line-height: 1.5; flex: none")}>
      {watermark.trim() ? <Watermark text={watermark.trim()} size={20} /> : null}
      <div style={css("display: flex; align-items: center; gap: 6px")}>
        <img src="/design/logo-htlab.svg" alt="" style={css("height: 12px")} />
        <span style={css("font-size: 6.5px; letter-spacing: .15em; font-weight: 600")}>{"AEVUM LABYREX"}</span>
        <span style={css("flex: 1")}></span>
        <span style={css("font-size: 6.5px; color: #9AA1AC")}>{tt("实验报告")}</span>
      </div>
      <div style={css("font-size: 12px; font-weight: 600; margin-top: 10px")}>{`${e.flowName} · ${e.runId}`}</div>
      <div style={css("font-size: 7.5px; color: #6B7280")}>{tt([spanText(e), runDuration(e), e.startedBy].filter(Boolean).join(" · "))}</div>
      <div style={css("display: flex; gap: 12px; margin-top: 10px")}>
        <div style={css("flex: 1")}>
          <div style={css("font-size: 8px; font-weight: 600; margin-bottom: 2px")}>{tt("结果")}</div>
          <div style={css("font-size: 14px; font-weight: 600; letter-spacing: -.02em")}>{tt(stateLook(e.state).text)}</div>
          <div style={css("font-size: 7.5px; color: #6B7280")}>{tt(`做了 ${e.completedNodes} / ${e.totalNodes} 步`)}</div>
        </div>
        {o.parameters ? (
          <div style={css("flex: 1.3")}>
            <div style={css("font-size: 8px; font-weight: 600; margin-bottom: 2px")}>{tt("参数")}</div>
            {params.length ? params.map(([k, v]) => line(paramName(k), v, k)) : line(tt("没有改参数"), NONE)}
            {line(tt("流程版本"), e.flowVersion ?? NONE)}
          </div>
        ) : null}
      </div>
      {o.curves && cs ? (
        <>
          <div style={css("font-size: 8px; font-weight: 600; margin-top: 10px")}>{`${cs.deviceName ?? cs.deviceId} ${cs.name} · ${tt("全程")}`}</div>
          <div style={css("transform: scale(.5); transform-origin: 0 0; height: 45px")}>
            <Chart series={first ? [first] : []} nodes={[]} from={from} to={to} height={90} width={520} bands={false} mono pauses={e.pauses} limits={e.limits} />
          </div>
        </>
      ) : null}
      {o.operations || o.alarms ? <div style={css("font-size: 8px; font-weight: 600; margin-top: 6px")}>{tt("操作和报警")}</div> : null}
      {o.operations ? (ops ?? []).slice(0, 3).map((a) => line(clock(a.at), `${a.user.name} ${a.action}`, String(a.seq))) : null}
      {o.alarms ? line(e.endedAt ? clock(e.endedAt) : NONE, tt(`${stateLook(e.state).text} · ${d.alarms.length} 条报警`)) : null}
      {o.signatures && d.signatures?.length ? <SignLines signs={d.signatures} size={7} /> : null}
      <div style={css("font-size: 6.5px; color: #9AA1AC; margin-top: 10px")}>{tt("校验码导出时生成 · 记在审计里，可以核对")}</div>
    </div>
  );
}

/** 报告底下的签名：一个人一格，上面一条线（执行在前） */
const STATE_EN: Record<string, string> = {
  Completed: "Completed", Error: "Stopped on error", Stopped: "Stopped", Interrupted: "Interrupted", Unknown: "No end record",
  Recovering: "Waiting for recovery decision", Paused: "Paused", Pausing: "Paused", Running: "Running", Starting: "Running",
};
const NODE_EN: Record<string, string> = { Succeeded: "Done", Failed: "Failed", Skipped: "Skipped", Retrying: "Failed, retrying", Cancelled: "Interrupted", Running: "Running" };

function SignLines({ signs, size, en }: { signs: NonNullable<ExperimentDetailDto["signatures"]>; size: number; en?: boolean }) {
  const list = [...signs].sort((a, b) => (a.meaning === "Execute" ? 0 : 1) - (b.meaning === "Execute" ? 0 : 1));
  return (
    <div style={{ ...css("display: flex; gap: 10px; margin-top: 12px; break-inside: avoid"), fontSize: size }}>
      {list.map((s) => (
        <div key={s.meaning} style={css("flex: 1; padding-top: 4px; border-top: .5px solid #16181D")}>
          <b>{s.name}</b>{" "}{en ? (s.meaning === "Review" ? "· Reviewed" : "· Executed") : tt(s.meaning === "Review" ? "· 审核" : "· 执行")}
          <div style={css("color: #9AA1AC")}>{stamp(s.at).slice(5, 16)}</div>
        </div>
      ))}
    </div>
  );
}

function Watermark({ text, size }: { text: string; size: number }) {
  return (
    <div aria-hidden="true" style={css("position: absolute; inset: 0; display: flex; align-items: center; justify-content: center; pointer-events: none; z-index: 1")}>
      <span style={{ ...css("transform: rotate(-30deg); color: rgba(22,24,29,.07); font-weight: 700; white-space: nowrap"), fontSize: size }}>{text}</span>
    </div>
  );
}

// ================= 打印成 PDF =================

const PRINT_CSS = `
#mc-print { display: none; }
@media print {
  body.mc-printing > *:not(#mc-print) { display: none !important; }
  body.mc-printing #mc-print { display: block; }
  @page { size: A4; margin: 14mm 14mm 16mm; }
}
`;

/** 把报告放到页面最外层，打印完（或取消）拿掉 */
function PrintPortal({ report, onDone }: { report: ReportDto; onDone: (fingerprint: string) => void }) {
  const [host] = useState(() => {
    const el = document.createElement("div");
    el.id = "mc-print";
    return el;
  });
  useEffect(() => {
    const style = document.createElement("style");
    style.textContent = PRINT_CSS;
    document.head.appendChild(style);
    document.body.appendChild(host);
    document.body.classList.add("mc-printing");
    const after = () => {
      document.body.classList.remove("mc-printing");
      onDone(report.fingerprint);
    };
    window.addEventListener("afterprint", after, { once: true });
    const t = setTimeout(() => window.print(), 300);   // 等报告画好
    return () => {
      clearTimeout(t);
      window.removeEventListener("afterprint", after);
      document.body.classList.remove("mc-printing");
      host.remove();
      style.remove();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  return createPortal(<PrintReport r={report} />, host);
}

/** A4 报告的内容（打印用，宽 182 mm ≈ 690 px） */
export function PrintReport({ r }: { r: ReportDto }) {
  const d = r.detail;
  const e = d.experiment;
  const o = r.options;
  const [from, to] = spanOf(d);
  // 英文版：报告自己的字换成英文；人写的（流程名、步骤名、备注、审计里做了什么）照原样
  const en = o.language === "en";
  const L = (zh: string, english: string) => (en ? english : tt(zh));
  const S = (t: string) => <div style={css("font-size: 13px; font-weight: 600; margin: 16px 0 4px; break-after: avoid")}>{t}</div>;
  const enSpan = () => {
    const f = (iso: string) => { const x = new Date(iso); const p = (n: number) => String(n).padStart(2, "0"); return `${x.getFullYear()}-${p(x.getMonth() + 1)}-${p(x.getDate())} ${p(x.getHours())}:${p(x.getMinutes())}`; };
    return e.endedAt ? `${f(e.startedAt)} – ${f(e.endedAt).slice(11)}` : `started ${f(e.startedAt)}`;
  };
  const kv = (k: ReactNode, v: ReactNode, key?: string) => (
    <div key={key} style={css("display: flex; gap: 10px; font-size: 11px; padding: 3px 0; border-bottom: .5px solid #E2E4E9")}>
      <span style={css("color: #6B7280; white-space: nowrap")}>{k}</span><span style={css("flex: 1")}></span><span style={css("text-align: right; overflow-wrap: anywhere")}>{v}</span>
    </div>
  );
  const th = "text-align: left; font-weight: 600; color: #6B7280; padding: 3px 6px 3px 0; border-bottom: .5px solid #9AA1AC";
  const td = "padding: 3px 6px 3px 0; border-bottom: .5px solid #E2E4E9; vertical-align: top";
  return (
    <div style={css("position: relative; width: 690px; color: #16181D; font-family: Poppins, 'Noto Sans SC', system-ui, sans-serif; font-size: 11px; line-height: 1.5; font-variant-numeric: tabular-nums")}>
      {o.watermark ? <div style={css("position: fixed; inset: 0; display: flex; align-items: center; justify-content: center; pointer-events: none")}><span style={css("transform: rotate(-30deg); color: rgba(22,24,29,.07); font-size: 72px; font-weight: 700; white-space: nowrap")}>{o.watermark}</span></div> : null}
      <div style={css("display: flex; align-items: center; gap: 8px; padding-bottom: 8px; border-bottom: 1px solid #16181D")}>
        <img src="/design/logo-htlab.svg" alt="" style={css("height: 18px")} />
        <span style={css("font-size: 9px; letter-spacing: .15em; font-weight: 600")}>{"AEVUM LABYREX"}</span>
        <span style={css("flex: 1")}></span>
        <span style={css("font-size: 9px; color: #6B7280")}>{L("实验报告", "Experiment report")}{" · "}<span className="mono">{r.fingerprint}</span></span>
      </div>
      <div style={css("font-size: 18px; font-weight: 600; margin-top: 12px")}>{`${e.flowName} · ${e.runId}`}</div>
      <div style={css("font-size: 11px; color: #6B7280")}>{[en ? enSpan() : spanText(e), runDuration(e), e.startedBy, e.terminal, e.simulation ? L("模拟设备", "Simulated devices") : L("真实设备", "Real devices")].filter(Boolean).join(" · ")}</div>

      <div style={css("display: flex; gap: 24px; margin-top: 12px")}>
        <div style={css("flex: 1")}>
          {S(L("结果", "Outcome"))}
          {kv(L("结果", "Outcome"), en ? STATE_EN[e.state] ?? e.state : tt(stateLook(e.state).text))}
          {(e.results ?? []).map((x) => kv(x.name, `${Math.round(x.value * 1000) / 1000}${x.unit ? " " + x.unit : ""}${en ? ` (${x.source ?? "entered by hand"} · ${x.filledBy})` : `（${x.source ?? "手填"} · ${x.filledBy}）`}`, "r:" + x.name))}
          {kv(L("做了几步", "Steps done"), `${e.completedNodes} / ${e.totalNodes}`)}
          {kv(L("说明", "Message"), e.message ?? NONE)}
          {e.error ? kv(L("出错", "Error"), e.error) : null}
          {kv(L("项目", "Project"), e.projectName ?? NONE)}
          {kv(L("用到的设备", "Devices"), d.devices.map((x) => x.deviceName ?? x.deviceId).join(en ? ", " : "、") || NONE)}
        </div>
        {o.parameters ? (
          <div style={css("flex: 1")}>
            {S(L("参数", "Parameters"))}
            {Object.entries(e.parameterOverrides).length ? Object.entries(e.parameterOverrides).map(([k, v]) => kv(paramName(k), v, k)) : kv(L("这次没有改参数", "No parameter overrides"), L("按流程里写的", "As written in the flow"))}
            {kv(L("流程版本", "Flow version"), e.flowVersion ?? NONE)}
          </div>
        ) : null}
      </div>

      {o.curves && r.curves.length ? (
        <>
          {S(L("曲线 · 全程", "Curves · whole run"))}
          {r.curves.map((c) => {
            const s = d.series.find((x) => x.tag === c.tag);
            return (
              <div key={c.tag} style={css("break-inside: avoid; margin-bottom: 6px")}>
                <div style={css("font-size: 11px")}><b>{s ? `${s.deviceName ?? s.deviceId} ${s.name}` : c.tag}</b> <span style={css("color: #6B7280")}>{c.unit}</span></div>
                <Chart series={[c]} nodes={d.nodes} from={from} to={to} height={120} width={690} mono pauses={e.pauses} limits={e.limits} en={en} />
              </div>
            );
          })}
        </>
      ) : null}

      {o.steps && d.nodes.length ? (
        <>
          {S(en ? `Steps · ${d.nodes.length}` : tt(`步骤 · ${d.nodes.length} 条`))}
          <table style={css("width: 100%; border-collapse: collapse; font-size: 10px")}>
            <thead><tr><th style={css(th)}>{L("开始", "Started")}</th><th style={css(th)}>{L("这一步", "Step")}</th><th style={css(th)}>{L("做了什么", "What")}</th><th style={css(th)}>{L("用时", "Duration")}</th><th style={css(th)}>{L("结果", "Outcome")}</th></tr></thead>
            <tbody>
              {d.nodes.map((n) => (
                <tr key={n.seq} style={css("break-inside: avoid")}>
                  <td style={css(td)} className="mono">{clock(n.startedAt, true)}</td>
                  <td style={css(td)}>{n.displayName}{n.error ? <div style={css("color: #C42626")}>{n.error}</div> : null}</td>
                  <td style={css(td)}>{whatText(n, en) || NONE}</td>
                  <td style={css(td)} className="mono">{n.durationMs == null ? NONE : `${(n.durationMs / 1000).toFixed(1)} s`}</td>
                  <td style={css(td)}>{en ? NODE_EN[n.status] ?? n.status : tt(nodeLook(n.status).text)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </>
      ) : null}

      {o.steps && d.variables.length ? (
        <>
          {S(L("变量", "Variables"))}
          {d.variables.map((v, i) => kv(`${clock(v.at, true)} ${v.name}`, v.value ?? NONE, String(i)))}
        </>
      ) : null}

      {o.alarms ? (
        <>
          {S(en ? `Alarms · ${d.alarms.length}` : tt(`报警 · ${d.alarms.length} 条`))}
          {d.alarms.length ? d.alarms.map((a) => kv(`${clock(a.raisedAt, true)} ${a.title}`, [a.deviceName, a.value != null ? `${num(a.value)} ${a.unit ?? ""}` : null, a.ackedBy ? (en ? `acknowledged by ${a.ackedBy}` : `${a.ackedBy} 确认`) : L("没确认", "not acknowledged")].filter(Boolean).join(" · "), a.alarmId))
            : <div style={css("font-size: 11px; color: #6B7280")}>{L("这次运行没有报警", "No alarms in this run")}</div>}
        </>
      ) : null}

      {(o.operations || o.audit) ? (
        <>
          {S(en ? `${o.audit ? "Operations and audit" : "Operations"} · ${r.operations.length}` : tt(o.audit ? `操作和审计 · ${r.operations.length} 条` : `操作记录 · ${r.operations.length} 条`))}
          <table style={css("width: 100%; border-collapse: collapse; font-size: 10px")}>
            <tbody>
              {r.operations.map((a) => (
                <tr key={a.seq} style={css("break-inside: avoid")}>
                  <td style={css(td)} className="mono">{stamp(a.at).slice(5)}</td>
                  <td style={css(td)}>{a.user.name}</td>
                  <td style={css(td)}>{[a.action, a.change, a.reason ? (en ? `reason: ${a.reason}` : `原因：${a.reason}`) : null, a.signature ? L("签了名", "signed") : null, a.ok ? null : a.result].filter(Boolean).join(" · ")}</td>
                  {o.audit ? <td style={css(td)} className="mono">{a.hash.slice(0, 12)}</td> : null}
                </tr>
              ))}
            </tbody>
          </table>
        </>
      ) : null}

      {d.notes.length ? (
        <>
          {S(L("备注", "Notes"))}
          {d.notes.map((n) => kv(`${stamp(n.at).slice(5, 16)} ${n.author}`, n.text, String(n.id)))}
        </>
      ) : null}

      {d.signatures?.length ? <SignLines signs={d.signatures} size={10} en={en} /> : null}
      <div style={css("margin-top: 18px; padding-top: 8px; border-top: .5px solid #9AA1AC; font-size: 9px; color: #6B7280; break-inside: avoid")}>
        {en
          ? `Fingerprint ${r.fingerprint} · exported by ${r.generatedBy} at ${stamp(r.generatedAt)} · All numbers come straight from the run record; the export and its fingerprint are recorded in the audit trail. Names and notes written by people are kept as written.`
          : tt(`校验码 ${r.fingerprint} · ${r.generatedBy} ${stamp(r.generatedAt)} 导出 · 报告里的数字直接取自运行记录；导出这件事连同校验码记在审计里，可以核对。`)}
      </div>
    </div>
  );
}
