import type { ReactNode } from "react";
import type { DoeReportDto } from "../../api/types";
import { stamp } from "../../app/dialog";
import { css } from "../../design/css";
import { t as tt } from "../../i18n";
import { Curve, Loo, usedTime } from "./Summary";
import { fmt, rangeText, ResultChart, SOURCE_NAMES, statusLook, TRIAL_LOOK, vfmt } from "./ui";

/**
 * DOE 报告（交给浏览器打印成 PDF，A4）：设置（变量和范围、目标、怎么停）、最好的一次和原来的比、模型觉得最好的、
 * 变量影响、只动一个变量的曲线、模型准不准、每一次的表、改过什么。内容和校验码由 Runtime 给，导出记审计。
 */
export function DoePrintReport({ r }: { r: DoeReportDto }) {
  const d = r.doe;
  const s = r.summary;
  const unit = d.objective.unit ? ` ${d.objective.unit}` : "";
  const S = (t: string) => <div style={css("font-size: 13px; font-weight: 600; margin: 18px 0 6px; break-after: avoid")}>{tt(t)}</div>;
  const kv = (k: string, v: ReactNode) => (
    <div style={css("display: flex; gap: 10px; font-size: 11px; padding: 3px 0; border-bottom: .5px solid #E2E4E9")}>
      <span style={css("color: #6B7280; white-space: nowrap")}>{tt(k)}</span><span style={css("flex: 1")}></span><span style={css("text-align: right; overflow-wrap: anywhere")}>{v}</span>
    </div>
  );
  const th = "text-align: left; font-weight: 600; color: #6B7280; padding: 3px 6px 3px 0; border-bottom: .5px solid #9AA1AC; white-space: nowrap";
  const td = "padding: 3px 6px 3px 0; border-bottom: .5px solid #E2E4E9; vertical-align: top";
  const vby = (k: string) => d.variables.find((v) => v.key === k);
  const done = d.trials.filter((t) => t.status === "Done").length;
  const b = s?.best ?? null;
  const base = s ? s.originalTrial?.result ?? s.originalPred : null;
  const diff = b?.result != null && base != null ? b.result - base : null;
  const better = diff != null && (d.objective.direction === "min" ? diff < 0 : diff > 0);
  const look = statusLook({ status: d.status, held: d.held, runningNo: null, awaitCount: d.trials.filter((t) => t.status === "AwaitResult").length });
  return (
    <div style={css("position: relative; width: 690px; color: #16181D; font-family: Poppins, 'Noto Sans SC', system-ui, sans-serif; font-size: 11px; line-height: 1.5; font-variant-numeric: tabular-nums")}>
      <div style={css("display: flex; align-items: center; gap: 8px; padding-bottom: 8px; border-bottom: 1px solid #16181D")}>
        <img src="/design/logo-htlab.svg" alt="" style={css("height: 18px")} />
        <span style={css("flex: 1")}></span>
        <span style={css("font-size: 9px; color: #6B7280")}>{tt("DOE 报告")}{" · "}<span className="mono">{r.fingerprint}</span></span>
      </div>
      <div style={css("font-size: 18px; font-weight: 600; margin-top: 12px")}>{d.name}</div>
      <div style={css("font-size: 11px; color: #6B7280")}>{`${d.projectName} · ${tt(look.text)} · ${tt(`做完 ${done} 次 / 最多 ${d.maxTrials} 次`)} · ${tt("用了")} ${usedTime(d)} · ${d.createdBy}`}</div>

      {S("1. 怎么试的")}
      <table style={css("width: 100%; border-collapse: collapse")}>
        <thead><tr>{["变量", "哪一步", "范围", "原来的值"].map((h) => <th key={h} style={css(th)}>{tt(h)}</th>)}</tr></thead>
        <tbody>
          {d.variables.map((v) => (
            <tr key={v.key}>
              <td style={css(td)}>{`${v.label}${v.unit ? ` (${v.unit})` : ""}`}</td>
              <td style={css(td)}>{v.step ?? "—"}</td>
              <td style={css(td)} className="mono">{rangeText(v)}</td>
              <td style={css(td)} className="mono">{vfmt(v, v.current)}</td>
            </tr>
          ))}
        </tbody>
      </table>
      <div style={css("display: flex; gap: 24px; margin-top: 6px")}>
        <div style={css("flex: 1")}>
          {kv("目标", `${d.objective.name}${unit} · ${tt(d.objective.direction === "min" ? "越小越好" : "越大越好")}`)}
          {kv("结果怎么来", tt(d.objective.source === "tag" ? `从读数算（${d.objective.tag ?? ""}）` : "人填 / 读结果文件"))}
          {d.metrics.length ? kv("还记着", d.metrics.map((m) => `${m.name}${m.unit ? ` (${m.unit})` : ""}${m.atLeast != null ? ` ≥ ${m.atLeast}` : ""}`).join("、")) : null}
        </div>
        <div style={css("flex: 1")}>
          {kv("先铺几组", `${d.initialCount}`)}
          {kv("怎么停", tt(`最多 ${d.maxTrials} 次${d.stopAfterNoImprove ? ` · 连着 ${d.stopAfterNoImprove} 次没变好就停` : ""}`))}
          {kv("开始 – 结束", `${d.startedAt ? stamp(d.startedAt) : "—"} – ${d.endedAt ? stamp(d.endedAt) : "—"}`)}
        </div>
      </div>
      {d.constraints.length ? <div style={css("color: #3F4450; margin-top: 4px")}>
        {tt("限制：") + d.constraints.map((c) => `${vby(c.ifKey)?.label ?? c.ifKey} > ${c.above} ${tt("时")} ${vby(c.thenKey)?.label ?? c.thenKey} ≤ ${c.atMost}`).join("；")}
      </div> : null}

      {S("2. 结果")}
      {s && b ? (
        <>
          <div style={css("display: flex; gap: 24px")}>
            <div style={css("flex: 1")}>
              {kv(`最好的一次（第 ${b.no} 次）`, <b>{`${fmt(b.result, 2)}${unit}`}</b>)}
              {d.variables.map((v) => <div key={v.key}>{kv(`　${v.label}`, `${vfmt(v, b.params[v.key])}${v.unit ? ` ${v.unit}` : ""}`)}</div>)}
              {kv("和原来的流程比", diff != null ? tt(`${better ? "好" : "差"} ${fmt(Math.abs(diff), 2)}${unit}（原来 ${fmt(base, 2)}${unit}${s.originalTrial ? `，第 ${s.originalTrial.no} 次实测` : "，模型预计"}）`) : tt("原来的值没跑过，比不了"))}
            </div>
            <div style={css("flex: 1")}>
              {s.modelBest ? (
                <>
                  {kv("模型觉得最好的", s.modelBestMean != null ? `${fmt(s.modelBestMean, 2)} ± ${fmt(s.modelBestStd, 2)}${unit}` : "—")}
                  {d.variables.map((v) => <div key={v.key}>{kv(`　${v.label}`, `${vfmt(v, s.modelBest![v.key])}${v.unit ? ` ${v.unit}` : ""}`)}</div>)}
                </>
              ) : kv("模型觉得最好的", "—")}
              {kv("模型准不准（留一个出来验）", s.looMeanAbs != null ? tt(`平均差 ${fmt(s.looMeanAbs, 2)}${unit}`) : "—")}
            </div>
          </div>
          {s.influence.length ? (
            <div style={css("margin-top: 8px; break-inside: avoid")}>
              <div style={css("font-size: 10px; color: #3F4450; margin-bottom: 2px")}>{tt("哪个变量影响大（按模型算）")}</div>
              {s.influence.map((x) => (
                <div key={x.key} style={css("display: grid; grid-template-columns: 180px 1fr 46px; gap: 8px; align-items: center; padding: 2px 0")}>
                  <span>{vby(x.key)?.label ?? x.key}</span>
                  <span style={css("height: 6px; background: #EEF0F3; border-radius: 3px; position: relative")}><span style={css(`position: absolute; left: 0; top: 0; bottom: 0; width: ${Math.round(x.share * 100)}%; background: #16181D; border-radius: 3px`)}></span></span>
                  <span className="mono" style={css("text-align: right")}>{`${Math.round(x.share * 100)}%`}</span>
                </div>
              ))}
            </div>
          ) : null}
          <div style={css("display: flex; gap: 30px; margin-top: 10px; break-inside: avoid")}>
            <div style={css("flex: 1; min-width: 0")}>
              <div style={css("font-size: 10px; color: #3F4450")}>{tt("每一次的结果（空心是先铺的，实心是后来的，灰圈不算进模型；线是到这一次为止最好的）")}</div>
              <ResultChart d={d} height={190} />
            </div>
            {s.loo.length >= 3 ? (
              <div style={css("flex: 1; min-width: 0")}>
                <div style={css("font-size: 10px; color: #3F4450")}>{tt("模型预计和实际（越靠近斜线越准）")}</div>
                <Loo s={s} />
              </div>
            ) : <div style={css("flex: 1")}></div>}
          </div>
          {s.curves.length ? (
            <div style={css("margin-top: 10px; break-inside: avoid")}>
              <div style={css("font-size: 10px; color: #3F4450; margin-bottom: 4px")}>{tt("只动一个变量、别的不动时，模型预计的结果（灰带是 95 % 范围，虚线是最好的那一次）")}</div>
              <div style={css("display: grid; grid-template-columns: repeat(3, 1fr); gap: 10px 16px")}>
                {s.curves.map((c) => { const v = vby(c.key); return v ? <Curve key={c.key} c={c} v={v} best={b.params[c.key] ?? null} orig={s.original[c.key] ?? null} /> : null; })}
              </div>
            </div>
          ) : null}
        </>
      ) : <div style={css("color: #3F4450")}>{tt(r.summaryWhy ? `还算不出总结：${r.summaryWhy}` : "还没有做完的、算进模型的结果，算不出总结。")}</div>}

      {S("3. 每一次")}
      <table style={css("width: 100%; border-collapse: collapse; font-size: 10px")}>
        <thead>
          <tr>
            {["次", "怎么来", ...d.variables.map((v) => v.label), d.objective.name, ...d.metrics.map((m) => m.name), "状态", "备注"].map((h, i) => <th key={i} style={css(th)}>{i < 2 || i >= 2 + d.variables.length + 1 + d.metrics.length ? tt(h) : h}</th>)}
          </tr>
        </thead>
        <tbody>
          {d.trials.map((t) => (
            <tr key={t.no} style={css(b && t.no === b.no ? "font-weight: 600" : "")}>
              <td style={css(td)} className="mono">{t.no}</td>
              <td style={css(td)}>{tt(SOURCE_NAMES[t.source] ?? t.source)}</td>
              {d.variables.map((v) => <td key={v.key} style={css(td)} className="mono">{vfmt(v, t.params[v.key])}</td>)}
              <td style={css(td)} className="mono">{t.result != null ? fmt(t.result, 2) : "—"}</td>
              {d.metrics.map((m) => <td key={m.name} style={css(td)} className="mono">{t.metrics[m.name] != null ? fmt(t.metrics[m.name], 2) : "—"}</td>)}
              <td style={css(td)}>{tt(TRIAL_LOOK[t.status]?.text || "做完") + (t.status === "Done" && !t.counted ? tt(" · 不算进模型") : "")}</td>
              <td style={css(td + "; overflow-wrap: anywhere")}>{t.note ?? t.problem ?? ""}</td>
            </tr>
          ))}
        </tbody>
      </table>

      {d.changes.length ? (
        <>
          {S("4. 中途改过什么")}
          {d.changes.map((c, i) => (
            <div key={i} style={css("padding: 3px 0; border-bottom: .5px solid #E2E4E9")}>
              <span className="mono" style={css("color: #6B7280")}>{stamp(c.at)}</span>{` · ${c.by} · ${tt(`从第 ${c.fromTrial} 次起`)} · ${c.what}`}{c.why ? <span style={css("color: #3F4450")}>{`（${c.why}）`}</span> : null}
            </div>
          ))}
        </>
      ) : null}

      <div style={css("margin-top: 16px; padding-top: 6px; border-top: .5px solid #9AA1AC; font-size: 9.5px; color: #6B7280")}>
        {tt(`校验码 ${r.fingerprint} · ${r.generatedBy} ${stamp(r.generatedAt)} 导出 · ${r.station} · 报告里的数字直接取自 DOE 的记录；模型的预计只是预计，要以实测为准。导出这件事连同校验码记在审计里，可以核对。`)}
      </div>
    </div>
  );
}
