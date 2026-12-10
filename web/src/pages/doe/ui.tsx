import { useEffect, useState } from "react";
import { api } from "../../api/rest";
import type { DoeEngineStatusDto } from "../../api/types";
import type { DoeDto, DoeStatus, DoeSummaryDto, DoeSurfaceDto, DoeTrialDto, DoeVariableDto } from "../../api/types";
import { css } from "../../design/css";
import { t as tt } from "../../i18n";

/** DOE 页共用的小东西：数字格式、状态的字和颜色、结果曲线、模型热图、铺点预览。 */

export function fmt(v: number | null | undefined, decimals = 2): string {
  return v == null || !Number.isFinite(v) ? "—" : v.toFixed(Math.max(0, Math.min(6, decimals)));
}

export function vfmt(v: DoeVariableDto, x: number | null | undefined): string {
  return fmt(x, v.decimals);
}

export function rangeText(v: DoeVariableDto): string {
  return v.kind === "choice" ? v.choices.map((c) => fmt(c, v.decimals)).join(" / ") : `${fmt(v.min, v.decimals)}–${fmt(v.max, v.decimals)}`;
}

export const SOURCE_NAMES: Record<string, string> = { init: "铺点", model: "模型", manual: "自己加", prior: "上一轮", confirm: "复现" };

export function statusLook(d: Pick<DoeSummaryDto, "status" | "held" | "runningNo" | "awaitCount">): { text: string; color: string; dot: string } {
  switch (d.status as DoeStatus) {
    case "Running":
      return d.runningNo != null ? { text: `进行中 · 第 ${d.runningNo} 次在跑`, color: "#087A45", dot: "#1D9E75" }
        : d.awaitCount ? { text: `进行中 · ${d.awaitCount} 次等填结果`, color: "#BA7517", dot: "#BA7517" } : { text: "进行中", color: "#087A45", dot: "#1D9E75" };
    case "Paused": return { text: `暂停了${d.held ? " · " + d.held : ""}`, color: "#BA7517", dot: "#BA7517" };
    case "Stopped": return { text: `停了${d.held ? " · " + d.held : ""}`, color: "#C42626", dot: "#C42626" };
    case "Done": return { text: d.awaitCount ? `做完了 · ${d.awaitCount} 次等填结果` : "做完了", color: "var(--text)", dot: "var(--text)" };
    default: return { text: "草稿 · 还没开始", color: "var(--muted)", dot: "#9AA1AC" };
  }
}

export const TRIAL_LOOK: Record<string, { text: string; color: string }> = {
  Planned: { text: "排着", color: "var(--muted)" },
  Starting: { text: "在部署", color: "#087A45" },
  Running: { text: "在跑", color: "#087A45" },
  AwaitResult: { text: "等填", color: "#BA7517" },
  Done: { text: "", color: "var(--text)" },
  Failed: { text: "没做成", color: "#C42626" },
  Skipped: { text: "跳过了", color: "var(--faint)" },
};

/** 结果 · 每一次：点是每一次的结果，黑线是到这一次为止最好的。 */
export function ResultChart({ d, height = 180 }: { d: DoeDto; height?: number }) {
  const W = 360, H = height, L = 34, R = 10, T = 10, B = 22;
  const done = d.trials.filter((t) => t.result != null && t.status !== "Skipped");
  const maxNo = Math.max(d.maxTrials, ...d.trials.map((t) => t.no), 1);
  if (!done.length) return <div className="muted" style={{ ...css("display: flex; align-items: center; justify-content: center; font-size: 12px; border-radius: 12px; background: #F7F8FA"), height }}>{tt("还没有结果")}</div>;
  const vals = done.map((t) => t.result!);
  let lo = Math.min(...vals), hi = Math.max(...vals);
  if (hi - lo < 1e-9) { lo -= 1; hi += 1; }
  const pad = (hi - lo) * 0.1;
  lo -= pad; hi += pad;
  const x = (no: number) => L + ((no - 1) / Math.max(1, maxNo - 1)) * (W - L - R);
  const y = (v: number) => T + (1 - (v - lo) / (hi - lo)) * (H - T - B);
  const sign = d.objective.direction === "min" ? -1 : 1;
  const counted = done.filter((t) => t.counted && t.status === "Done").sort((a, b) => a.no - b.no);
  let best = -Infinity;
  const steps: string[] = [];
  for (const t of counted) {
    if (sign * t.result! > best) best = sign * t.result!;
    steps.push(`${steps.length ? "L" : "M"}${x(t.no).toFixed(1)},${y(sign * best).toFixed(1)}`);
  }
  const ticks = [lo + pad, (lo + hi) / 2, hi - pad];
  const initEnd = d.trials.filter((t) => t.source === "init").reduce((m, t) => Math.max(m, t.no), 0);
  return (
    <svg width="100%" viewBox={`0 0 ${W} ${H}`} role="img" aria-label={tt(`${d.objective.name} · 每一次`)} style={css("display: block")}>
      {initEnd > 1 ? <rect x={x(0.5 + 0.5)} y={T} width={x(initEnd + 0.5) - x(1)} height={H - T - B} fill="#F7F8FA" /> : null}
      {ticks.map((v, i) => (
        <g key={i}>
          <line x1={L} x2={W - R} y1={y(v)} y2={y(v)} stroke="#EEF0F3" />
          <text x={L - 6} y={y(v) + 3} fontSize="9" textAnchor="end" fill="#8A909A">{fmt(v, Math.abs(hi - lo) < 10 ? 1 : 0)}</text>
        </g>
      ))}
      {[1, Math.ceil(maxNo / 3), Math.ceil((2 * maxNo) / 3), maxNo].filter((v, i, a) => a.indexOf(v) === i).map((n) => (
        <text key={n} x={x(n)} y={H - 6} fontSize="9" textAnchor="middle" fill="#8A909A">{n}</text>
      ))}
      {steps.length ? <path d={steps.join(" ") + ` L${x(maxNo).toFixed(1)},${y(sign * best).toFixed(1)}`} fill="none" stroke="#16181D" strokeWidth="1.5" /> : null}
      {done.map((t) => (
        <circle key={t.no} cx={x(t.no)} cy={y(t.result!)} r={3.2}
          fill={!t.counted || t.status !== "Done" ? "#fff" : t.source === "init" || t.source === "prior" ? "#fff" : "#3B33A6"}
          stroke={!t.counted || t.status !== "Done" ? "#C9CDD3" : t.source === "init" || t.source === "prior" ? "#16181D" : "#3B33A6"} strokeWidth="1.3">
          <title>{`第 ${t.no} 次 · ${fmt(t.result, 2)}${!t.counted ? "（不算进模型）" : t.status !== "Done" ? "（先存着，还没提交）" : ""}`}</title>
        </circle>
      ))}
    </svg>
  );
}

/** 模型觉得哪里好：越深越好（越小越好的目标反过来）。 */
export function SurfaceMap({ s, d, xv, yv, next }: { s: DoeSurfaceDto; d: DoeDto; xv: DoeVariableDto; yv: DoeVariableDto; next?: Record<string, number> | null }) {
  const W = 360, H = 240, L = 40, R = 8, T = 8, B = 26;
  const all = s.mean.flat();
  const lo = Math.min(...all), hi = Math.max(...all);
  const good = (v: number) => (hi - lo < 1e-9 ? 0.5 : d.objective.direction === "min" ? (hi - v) / (hi - lo) : (v - lo) / (hi - lo));
  const x0 = s.xs[0], x1 = s.xs[s.xs.length - 1], y0 = s.ys[0], y1 = s.ys[s.ys.length - 1];
  const px = (v: number) => L + ((v - x0) / (x1 - x0 || 1)) * (W - L - R);
  const py = (v: number) => T + (1 - (v - y0) / (y1 - y0 || 1)) * (H - T - B);
  const cw = (W - L - R) / s.xs.length, ch = (H - T - B) / s.ys.length;
  return (
    <svg width="100%" viewBox={`0 0 ${W} ${H}`} role="img" aria-label={tt(`${xv.label}×${yv.label}`)} style={css("display: block")}>
      {s.mean.map((row, i) => row.map((v, j) => (
        <rect key={`${i}-${j}`} x={L + j * cw} y={T + (s.ys.length - 1 - i) * ch} width={cw + 0.5} height={ch + 0.5} fill="#3B33A6" fillOpacity={0.06 + 0.7 * good(v)} />
      )))}
      {[x0, (x0 + x1) / 2, x1].map((v, i) => <text key={i} x={px(v)} y={H - 8} fontSize="9" textAnchor="middle" fill="#8A909A">{vfmt(xv, v)}</text>)}
      {[y0, (y0 + y1) / 2, y1].map((v, i) => <text key={i} x={L - 5} y={py(v) + 3} fontSize="9" textAnchor="end" fill="#8A909A">{vfmt(yv, v)}</text>)}
      {s.points.map((p) => (
        <circle key={p.no} cx={px(p.x)} cy={py(p.y)} r={p.best ? 6 : 3.2} fill={p.source === "model" || p.source === "manual" ? "#16181D" : "#fff"} stroke="#16181D" strokeWidth={p.best ? 2 : 1.2}>
          <title>{`第 ${p.no} 次 · ${fmt(p.result, 2)}`}</title>
        </circle>
      ))}
      {next && next[xv.key] != null && next[yv.key] != null ? (
        <g>
          <circle cx={px(next[xv.key])} cy={py(next[yv.key])} r={7} fill="none" stroke="#BA7517" strokeWidth="2" strokeDasharray="3 2" />
          <title>{tt("下一组建议")}</title>
        </g>
      ) : null}
    </svg>
  );
}

/** 新建时：前几组会怎么铺开（前两个变量；拉丁超立方的样子，真的点开始时由 Runtime 定）。 */
export function SpreadPreview({ vars, n }: { vars: DoeVariableDto[]; n: number }) {
  const W = 340, H = 180, L = 34, R = 8, T = 8, B = 24;
  if (vars.length < 1) return null;
  const xv = vars[0], yv = vars[1] ?? null;
  // 示意：每个变量切成 n 段，每段一个点（按固定的顺序错开）
  const pts = Array.from({ length: n }, (_, i) => ({ u: (i + 0.5) / n, v: (((i * 7) % n) + 0.5) / n }));
  const lab = (v: DoeVariableDto, u: number) => v.kind === "choice" ? fmt(v.choices[Math.round(u * (v.choices.length - 1))], v.decimals) : vfmt(v, (v.min ?? 0) + u * ((v.max ?? 0) - (v.min ?? 0)));
  return (
    <svg width="100%" viewBox={`0 0 ${W} ${H}`} aria-hidden="true" style={css("display: block; border-radius: 12px; background: #F7F8FA")}>
      <rect x={L} y={T} width={W - L - R} height={H - T - B} fill="#fff" stroke="#E2E4E9" />
      {[0, 0.5, 1].map((u) => <text key={"x" + u} x={L + u * (W - L - R)} y={H - 8} fontSize="9" textAnchor="middle" fill="#8A909A">{lab(xv, u)}</text>)}
      {yv ? [0, 0.5, 1].map((u) => <text key={"y" + u} x={L - 5} y={T + (1 - u) * (H - T - B) + 3} fontSize="9" textAnchor="end" fill="#8A909A">{lab(yv, u)}</text>) : null}
      {pts.map((p, i) => (
        <g key={i}>
          <circle cx={L + p.u * (W - L - R)} cy={yv ? T + (1 - p.v) * (H - T - B) : (H - B + T) / 2} r={9} fill="#fff" stroke="#16181D" />
          <text x={L + p.u * (W - L - R)} y={(yv ? T + (1 - p.v) * (H - T - B) : (H - B + T) / 2) + 3} fontSize="9" textAnchor="middle" fill="#16181D">{i + 1}</text>
        </g>
      ))}
    </svg>
  );
}

/** 做了几次：这一轮跑过的（上一轮带过来的、没开始成的不算），和 Runtime 的一样。 */
export function madeOf(d: DoeDto): number {
  return d.trials.filter((t) => t.source !== "prior" && (t.status === "Done" || t.status === "AwaitResult" || (t.status === "Failed" && t.runId != null))).length;
}

export function bestOf(d: DoeDto): DoeTrialDto | null {
  const c = d.trials.filter((t) => t.status === "Done" && t.counted && t.result != null
    && d.metrics.every((m) => m.atLeast == null || ((t.metrics[m.name] ?? null) != null && t.metrics[m.name]! >= m.atLeast)));
  if (!c.length) return null;
  return c.reduce((a, b) => (d.objective.direction === "min" ? (b.result! < a.result! ? b : a) : (b.result! > a.result! ? b : a)));
}

/** 「到某个时间就停」的时间：datetime-local 用的本地时间写法（2026-12-11T08:00） */
export function localInput(iso: string | null | undefined): string {
  const d = iso ? new Date(iso) : new Date(Date.now() + 8 * 3600_000);
  if (!iso) d.setMinutes(0, 0, 0);
  const p = (n: number) => String(n).padStart(2, "0");
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}T${p(d.getHours())}:${p(d.getMinutes())}`;
}

/** 输入框里的本地时间 → ISO；写错了或者不是以后的时间返回 null */
export function stopAtIso(v: string): string | null {
  const t = new Date(v).getTime();
  return Number.isFinite(t) && t > Date.now() ? new Date(t).toISOString() : null;
}

/** 「到某个时间就停」：勾上、选时间。到点以后做完正在跑的这一次，停下来问人（不是直接结束）。 */
export function StopAtPick({ on, onOn, value, onValue }: { on: boolean; onOn: (v: boolean) => void; value: string; onValue: (v: string) => void }) {
  const bad = on && stopAtIso(value) == null;
  return (
    <div style={css("display: flex; align-items: center; gap: 8px; font-size: 12.5px; flex-wrap: wrap")}>
      <label style={css("display: inline-flex; align-items: center; gap: 6px")}>
        <input type="checkbox" checked={on} onChange={(e) => onOn(e.target.checked)} />
        {tt("到某个时间就停")}
      </label>
      <input type="datetime-local" value={value} disabled={!on} onChange={(e) => onValue(e.target.value)} aria-label={tt("到几点停")} className="mono"
        style={{ ...css("height: 34px; border-radius: 8px; border: 1px solid var(--edge); background: #fff; padding: 0 8px; font-size: 12.5px"), borderColor: bad ? "#C42626" : undefined, opacity: on ? 1 : 0.5 }} />
      {bad ? <span style={css("color: #C42626; font-size: 11.5px")}>{tt("要选以后的时间")}</span> : null}
    </div>
  );
}

/** 「到 12-11 08:00 就停」 */
export function stopAtText(iso: string | null | undefined): string | null {
  if (!iso) return null;
  const d = new Date(iso);
  const p = (n: number) => String(n).padStart(2, "0");
  return `到 ${p(d.getMonth() + 1)}-${p(d.getDate())} ${p(d.getHours())}:${p(d.getMinutes())} 就停`;
}

/** 「建议：Ax 1.3.1 · BoTorch 0.18.1」；连不上的时候说铺点照跑、要问模型时会停下来。 */
export function EngineLine({ style }: { style?: string }) {
  const [e, setE] = useState<DoeEngineStatusDto | null>(null);
  useEffect(() => {
    let alive = true;
    const get = () => api.doeEngine().then((x) => { if (alive) setE(x); }, () => {});
    void get();
    const h = window.setInterval(get, 30000);
    return () => { alive = false; window.clearInterval(h); };
  }, []);
  if (!e) return null;
  return (
    <div style={{ ...css("font-size: 11.5px; line-height: 1.6"), ...(style ? css(style) : {}), color: e.ok ? "var(--muted)" : "#BA7517" }}>
      {e.ok
        ? tt(`建议：${e.name}${e.kind === "ax" ? "（services/doe）" : ""}`)
        : tt(`建议服务（${e.name}）连不上${e.error ? `：${e.error}` : ""}。铺点照跑，要问模型的时候 DOE 会停下来等人`)}
    </div>
  );
}
