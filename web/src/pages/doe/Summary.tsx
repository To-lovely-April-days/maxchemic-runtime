import { useEffect, useState } from "react";
import { api } from "../../api/rest";
import type { DoeCurveDto, DoeDto, DoeSummaryReportDto, DoeVariableDto } from "../../api/types";
import { duration } from "../../app/format";
import { css } from "../../design/css";
import { t as tt } from "../../i18n";
import { fmt, madeOf, ResultChart, vfmt } from "./ui";

/**
 * 做完 / 停了以后的总结（画板 Helm-DoeDone）：最好的一次、模型算的最好点、每个变量影响多大、只动一个变量时怎么变、模型靠不靠谱。
 * 这几张图是 Runtime 自己的高斯过程按做完的几次画的（和 Ax 挑下一组用的模型不是同一个，大致一样）；
 * 「原来」是流程里现在写的值，真跑过就用实测的，没跑过只给模型预计（写明）。
 */
export function DoeSummaryView({ d, busy, whyOp, onShowAll, onConfirm }: {
  d: DoeDto; busy: boolean; whyOp: string | null; onShowAll: () => void; onConfirm: (params: Record<string, number>) => void;
}) {
  const [s, setS] = useState<DoeSummaryReportDto | null>(null);
  const [err, setErr] = useState<string | null>(null);
  const [labels, setLabels] = useState<Record<string, { label: string; decimals: number }>>({});
  useEffect(() => {
    if (!d.fixed || !Object.keys(d.fixed).length) return;
    api.doeCandidates(d.projectId).then((c) => setLabels(Object.fromEntries(c.candidates.map((x) => [x.key, { label: `${x.label}${x.unit ? ` (${x.unit})` : ""}`, decimals: x.decimals }]))), () => {});
  }, [d.projectId, d.fixed]);
  const doneCount = d.trials.filter((t) => t.status === "Done").length;
  useEffect(() => { api.doeSummary(d.id).then(setS, (e: Error) => setErr(e.message)); }, [d.id, doneCount]);
  const unit = d.objective.unit ? " " + d.objective.unit : "";
  const vby = (k: string) => d.variables.find((v) => v.key === k);
  if (!s) return <div className="muted" style={css("padding: 20px")}>{err ? tt("算不出总结：") + err : tt("在算总结…")}</div>;

  const b = s.best;
  const orig = s.originalTrial?.result ?? null;
  const base = orig ?? s.originalPred;
  const diff = b?.result != null && base != null ? b.result - base : null;
  const better = diff != null && (d.objective.direction === "min" ? diff < 0 : diff > 0);
  const near = b && s.modelBest ? d.variables.every((v) => {
    const span = v.kind === "range" ? (v.max ?? 0) - (v.min ?? 0) : Math.max(...v.choices) - Math.min(...v.choices);
    return Math.abs((s.modelBest![v.key] ?? 0) - (b.params[v.key] ?? 0)) <= Math.max(span * 0.08, 1e-9);
  }) : false;
  const top = s.influence[0];
  const low = s.influence.filter((x) => x.share < 0.1);
  const sentence = top && d.variables.length > 1
    ? `按模型算，${vby(top.key)?.label ?? top.key}影响最大（${Math.round(top.share * 100)}%）${low.length ? `；${low.map((x) => vby(x.key)?.label ?? x.key).join("、")}影响小（不到 10%），下一轮可以固定下来` : ""}。`
    : null;

  return (
    <div className="row" style={css("flex: 1 1 auto; min-height: 0; align-items: stretch")}>
      <section className="card" style={css("width: 360px; flex: none; overflow: auto")}>
        <div style={css("display: flex; align-items: baseline; gap: 8px")}>
          <h3 style={css("margin: 0")}>{tt("最好的一次")}</h3>
          {b ? <span className="muted" style={css("font-size: 12px")}>{tt(`第 ${b.no} 次`)}</span> : null}
        </div>
        {b ? (
          <>
            <div style={css("display: flex; align-items: baseline; gap: 6px; margin-top: 6px")}>
              <span style={css("font-size: 44px; font-weight: 600; letter-spacing: -0.02em; font-variant-numeric: tabular-nums")}>{fmt(b.result, 1)}</span>
              <span className="muted" style={css("font-size: 13px")}>{`${d.objective.unit ?? ""} ${d.objective.name}`}</span>
            </div>
            <div style={css("font-size: 12px; color: var(--text-2)")}>
              {diff != null ? tt(`比原来的流程${better ? "好" : "差"} ${fmt(Math.abs(diff), 1)}${d.objective.unit === "%" ? " 个点" : unit} · 原来 ${fmt(base, 1)}${unit}${orig == null ? "（模型预计，原来的值没真跑过）" : `（第 ${s.originalTrial!.no} 次实测）`}`)
                : tt("原来的值没跑过，模型也算不出，比不了")}
            </div>
            <div style={css("display: grid; grid-template-columns: 1fr auto 60px; gap: 4px 10px; margin-top: 14px; font-size: 12.5px; align-items: baseline")}>
              <span></span><span></span><span className="muted" style={css("font-size: 11px; text-align: right")}>{tt("原来")}</span>
              {d.variables.map((v) => (
                <Row3 key={v.key} label={v.label} value={vfmt(v, b.params[v.key])} unit={v.unit} orig={vfmt(v, s.original[v.key])} />
              ))}
              {Object.entries(d.fixed ?? {}).map(([k, x]) => (
                <Row3 key={k} label={labels[k]?.label ?? k} value={fmt(x, labels[k]?.decimals ?? 2)} unit={tt("固定")} orig="" />
              ))}
            </div>
          </>
        ) : <div className="muted" style={css("font-size: 12.5px; padding: 10px 0")}>{tt("还没有算进模型的结果")}</div>}
        <div style={css("font-size: 12.5px; font-weight: 600; margin: 18px 0 4px")}>{tt("模型算的最好点")}</div>
        {s.modelBest ? (
          <>
            <div style={css("display: flex; align-items: baseline; gap: 10px; padding: 6px 0; border-bottom: 1px solid var(--line-soft); font-size: 12.5px")}>
              <span className="muted">{tt("在")}</span><span style={css("flex: 1")}></span>
              <b className="mono">{d.variables.map((v) => vfmt(v, s.modelBest![v.key])).join(" · ")}</b>
            </div>
            <div style={css("display: flex; align-items: baseline; gap: 10px; padding: 6px 0; border-bottom: 1px solid var(--line-soft); font-size: 12.5px")}>
              <span className="muted">{tt(`预计${d.objective.name}`)}</span><span style={css("flex: 1")}></span>
              <b className="mono">{`${fmt(s.modelBestMean, 1)} ± ${fmt((s.modelBestStd ?? 0) * 1.96, 1)}${unit}`}</b>
            </div>
            <div className="muted" style={css("font-size: 11.5px; margin-top: 6px; line-height: 1.6")}>
              {tt(b ? `${near ? `和第 ${b.no} 次很近。` : `离第 ${b.no} 次有点远，模型最好点还没真跑过。`}写回流程之前，建议在第 ${b.no} 次那组再跑 2 次确认能复现。` : "还没有实测的最好的一次。")}
            </div>
          </>
        ) : <div className="muted" style={css("font-size: 12.5px")}>{tt("结果还不够，模型算不出")}</div>}
        {s.repeats.length ? (
          <div style={css("font-size: 12px; margin-top: 8px; color: #087A45")}>
            {tt(`在第 ${b!.no} 次那组又跑了 ${s.repeats.length} 次：${s.repeats.map((t) => fmt(t.result, 1)).join("、")}${unit}`)}
          </div>
        ) : null}
        {b ? (
          <button type="button" className="btn line" style={css("margin-top: 10px")} disabled={busy || !!whyOp} title={whyOp ? tt(whyOp) : tt(`在第 ${b.no} 次的参数上再跑 2 次`)} onClick={() => onConfirm(b.params)}>
            <span className="ms" aria-hidden="true" style={css("font-size: 17px;")}>{"replay"}</span>{tt(`在最好的那组再跑 2 次`)}
          </button>
        ) : null}
      </section>

      <section className="card" style={css("flex: 1; min-width: 0; overflow: auto")}>
        <div style={css("display: flex; align-items: baseline; gap: 8px")}>
          <h3 style={css("margin: 0")}>{tt("每个变量影响多大")}</h3>
          <span className="muted" style={css("font-size: 12px")}>{tt(`只动它、其他放在最好点时，预计${d.objective.name}起伏多大（按模型算）`)}</span>
        </div>
        {s.influence.length ? s.influence.map((x) => (
          <div key={x.key} style={css("display: grid; grid-template-columns: 120px 1fr 48px; gap: 10px; align-items: center; padding: 7px 0; font-size: 12.5px")}>
            <span>{vby(x.key)?.label ?? x.key}</span>
            <span style={css("height: 8px; border-radius: 4px; background: #EEF0F3; position: relative")}>
              <span style={{ ...css("position: absolute; left: 0; top: 0; bottom: 0; border-radius: 4px"), width: `${Math.round(x.share * 100)}%`, background: x.share >= 0.25 ? "#16181D" : "#9AA1AC" }}></span>
            </span>
            <span className="mono" style={css("text-align: right")}>{`${Math.round(x.share * 100)}%`}</span>
          </div>
        )) : <div className="muted" style={css("font-size: 12.5px; padding: 8px 0")}>{tt("结果还不够，算不出")}</div>}

        <div style={css("display: flex; align-items: baseline; gap: 8px; margin-top: 18px")}>
          <h3 style={css("margin: 0")}>{tt(`只动一个变量时，${d.objective.name}怎么变`)}</h3>
          <span className="muted" style={css("font-size: 12px")}>{tt("其他变量放在最好点 · 灰带是模型拿不准的范围 · 琥珀短线是原来的值")}</span>
        </div>
        <div style={css("display: grid; grid-template-columns: repeat(auto-fill, minmax(260px, 1fr)); gap: 14px; margin-top: 10px")}>
          {s.curves.map((c) => { const v = vby(c.key); return v ? <Curve key={c.key} c={c} v={v} best={b?.params[c.key] ?? null} orig={s.original[c.key]} /> : null; })}
        </div>
        {sentence ? <div style={css("font-size: 12.5px; margin-top: 14px; padding-top: 10px; border-top: 1px solid var(--line-soft)")}>{tt(sentence)}</div> : null}
      </section>

      <section className="card" style={css("width: 360px; flex: none; overflow: auto; display: flex; flex-direction: column")}>
        <div style={css("display: flex; align-items: baseline; gap: 8px")}>
          <h3 style={css("margin: 0")}>{tt(`${d.objective.name} · 每一次`)}</h3>
          <span className="muted" style={css("font-size: 12px")}>{tt(`做了 ${madeOf(d)} 次${b ? `，第 ${b.no} 次最好` : ""}${s.notImprovedLast > 1 ? ` · 最后 ${s.notImprovedLast} 次没再变好` : ""}`)}</span>
        </div>
        <div style={css("margin-top: 6px")}><ResultChart d={d} height={170} /></div>
        <div style={css("display: flex; align-items: baseline; gap: 8px; margin-top: 18px")}>
          <h3 style={css("margin: 0")}>{tt("模型靠不靠谱")}</h3>
          <span className="muted" style={css("font-size: 12px")}>{tt("每次拿掉一个点让模型猜，越贴着虚线越准")}</span>
        </div>
        {s.loo.length ? (
          <>
            <Loo s={s} />
            <div style={css("display: flex; align-items: baseline; gap: 10px; padding: 6px 0; border-bottom: 1px solid var(--line-soft); font-size: 12.5px")}>
              <span className="muted">{tt("平均差")}</span><span style={css("flex: 1")}></span><b className="mono">{`${fmt(s.looMeanAbs, 1)}${d.objective.unit === "%" ? " 个点" : unit}`}</b>
            </div>
            {s.looWorst ? (
              <div style={css("display: flex; align-items: baseline; gap: 10px; padding: 6px 0; border-bottom: 1px solid var(--line-soft); font-size: 12.5px")}>
                <span className="muted">{tt("最差那次")}</span><span style={css("flex: 1")}></span>
                <b>{tt(`第 ${s.looWorst.no} 次 · 差 ${fmt(Math.abs(s.looWorst.actual - s.looWorst.predicted), 1)}`)}</b>
              </div>
            ) : null}
          </>
        ) : <div className="muted" style={css("font-size: 12.5px; padding: 8px 0")}>{tt("至少 4 次有结果才看得出来")}</div>}
        <span style={css("flex: 1")}></span>
        <button type="button" className="btn line" style={css("margin-top: 14px; align-self: flex-start")} onClick={onShowAll}>
          {tt(`看全部 ${d.trials.length} 次`)}<span className="ms" aria-hidden="true" style={css("font-size: 17px;")}>{"arrow_forward"}</span>
        </button>
      </section>
    </div>
  );
}

function Row3({ label, value, unit, orig }: { label: string; value: string; unit: string | null; orig: string }) {
  return (
    <>
      <span className="muted">{label}</span>
      <span><b className="mono" style={css("font-size: 18px")}>{value}</b> <span className="muted" style={css("font-size: 11px")}>{unit ?? ""}</span></span>
      <span className="mono muted" style={css("text-align: right")}>{orig}</span>
    </>
  );
}

export function Curve({ c, v, best, orig }: { c: DoeCurveDto; v: DoeVariableDto; best: number | null; orig: number | null }) {
  const W = 260, H = 130, L = 30, R = 6, T = 18, B = 20;
  const lo = Math.min(...c.mean.map((m, i) => m - 1.96 * c.std[i])), hi = Math.max(...c.mean.map((m, i) => m + 1.96 * c.std[i]));
  const x0 = c.xs[0], x1 = c.xs[c.xs.length - 1];
  const px = (x: number) => L + ((x - x0) / (x1 - x0 || 1)) * (W - L - R);
  const py = (y: number) => T + (1 - (y - lo) / (hi - lo || 1)) * (H - T - B);
  const band = c.xs.map((x, i) => `${px(x)},${py(c.mean[i] + 1.96 * c.std[i])}`).join(" ") + " " + c.xs.slice().reverse().map((x, j) => { const i = c.xs.length - 1 - j; return `${px(x)},${py(c.mean[i] - 1.96 * c.std[i])}`; }).join(" ");
  const line = c.xs.map((x, i) => `${i ? "L" : "M"}${px(x).toFixed(1)},${py(c.mean[i]).toFixed(1)}`).join(" ");
  return (
    <div>
      <div style={css("display: flex; align-items: baseline; font-size: 12px")}>
        <b>{v.label}</b><span className="muted" style={css("margin-left: 4px")}>{v.unit ?? ""}</span>
        <span style={css("flex: 1")}></span>
        {best != null ? <span className="muted">{tt(`最好 ${vfmt(v, best)}`)}</span> : null}
      </div>
      <svg width="100%" viewBox={`0 0 ${W} ${H}`} role="img" aria-label={tt(`只动${v.label}`)} style={css("display: block; overflow: visible")}>
        <polygon points={band} fill="#EEF0F3" />
        <path d={line} fill="none" stroke="#16181D" strokeWidth="1.5" />
        {[lo, (lo + hi) / 2, hi].map((y, i) => <text key={i} x={L - 4} y={py(y) + 3} fontSize="9" textAnchor="end" fill="#8A909A">{fmt(y, 0)}</text>)}
        {[x0, (x0 + x1) / 2, x1].map((x, i) => <text key={i} x={px(x)} y={H - 6} fontSize="9" textAnchor="middle" fill="#8A909A">{vfmt(v, x)}</text>)}
        {best != null ? <line x1={px(best)} x2={px(best)} y1={T} y2={H - B} stroke="#16181D" strokeDasharray="3 3" /> : null}
        {orig != null && orig >= Math.min(x0, x1) && orig <= Math.max(x0, x1) ? <line x1={px(orig)} x2={px(orig)} y1={H - B - 6} y2={H - B} stroke="#BA7517" strokeWidth="2" /> : null}
      </svg>
    </div>
  );
}

export function Loo({ s }: { s: DoeSummaryReportDto }) {
  const W = 320, H = 200, L = 34, R = 8, T = 8, B = 24;
  const all = s.loo.flatMap((p) => [p.actual, p.predicted]);
  let lo = Math.min(...all), hi = Math.max(...all);
  const pad = (hi - lo) * 0.08 || 1;
  lo -= pad; hi += pad;
  const px = (x: number) => L + ((x - lo) / (hi - lo)) * (W - L - R);
  const py = (y: number) => T + (1 - (y - lo) / (hi - lo)) * (H - T - B);
  return (
    <svg width="100%" viewBox={`0 0 ${W} ${H}`} role="img" aria-label="模型预计和实际" style={css("display: block; margin-top: 6px")}>
      <line x1={px(lo)} y1={py(lo)} x2={px(hi)} y2={py(hi)} stroke="#9AA1AC" strokeDasharray="4 3" />
      {s.loo.map((p) => <circle key={p.no} cx={px(p.predicted)} cy={py(p.actual)} r={3.4} fill="#fff" stroke="#16181D" strokeWidth="1.2"><title>{`第 ${p.no} 次 · 预计 ${fmt(p.predicted, 1)} · 实际 ${fmt(p.actual, 1)}`}</title></circle>)}
      <text x={W - R} y={H - 6} fontSize="9" textAnchor="end" fill="#8A909A">{"模型预计"}</text>
      <text x={L + 2} y={T + 10} fontSize="9" fill="#8A909A">{"实际"}</text>
    </svg>
  );
}

export function usedTime(d: DoeDto): string {
  const ts = d.trials.filter((t) => t.startedAt).map((t) => Date.parse(t.startedAt!));
  const te = d.trials.filter((t) => t.endedAt).map((t) => Date.parse(t.endedAt!));
  return ts.length && te.length ? duration(Math.max(...te) - Math.min(...ts)) : "—";
}
