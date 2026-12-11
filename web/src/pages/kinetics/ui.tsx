import { useLayoutEffect, useRef, useState, type ReactNode } from "react";
import { css } from "../../design/css";
import { t as tt } from "../../i18n";

/** 动力学几页共用的零件（画板 Helm-KinData / KinFit / KinSafety）。 */

export const COLORS = ["#3B33A6", "#1AA3C8", "#E07A1F", "#C8262B", "#087A45", "#8E3BB0", "#B7791F", "#4B5160"];
export const NUM = "font-family: Poppins, 'Noto Sans SC', sans-serif; font-variant-numeric: tabular-nums; letter-spacing: -0.02em";

export function fix(v: number | null | undefined, d = 1): string {
  return v == null || !Number.isFinite(v) ? "—" : v.toFixed(d);
}

/** 1.2×10⁷ 这样写 */
export function sci(v: number | null | undefined, d = 1): string {
  if (v == null || !Number.isFinite(v) || v === 0) return v === 0 ? "0" : "—";
  const e = Math.floor(Math.log10(Math.abs(v)));
  if (e >= -2 && e <= 3) return v.toFixed(Math.max(0, d + 1 - e));
  const m = v / 10 ** e;
  const sup = String(e).replace("-", "⁻").replace(/[0-9]/g, (c) => "⁰¹²³⁴⁵⁶⁷⁸⁹"[Number(c)]);
  return `${m.toFixed(d)}×10${sup}`;
}

export function minutes(s: number): string {
  return `${(s / 60).toFixed(s < 600 ? 1 : 0)} min`;
}

/** 「名字 — 值」一行 */
export function Kv({ k, children, color, mono = true, title }: { k: string; children: ReactNode; color?: string; mono?: boolean; title?: string }) {
  return (
    <div title={title} style={css("display: flex; align-items: baseline; gap: 10px; padding: 7px 0; border-bottom: 1px solid var(--line-soft); font-size: 12.5px")}>
      <span style={css("color: var(--muted); white-space: nowrap")}>{tt(k)}</span>
      <span style={css("flex: 1")}></span>
      <span className={mono ? "mono" : undefined} style={{ ...css("font-weight: 500; text-align: right"), color: color ?? "var(--text)" }}>{children}</span>
    </div>
  );
}

export function FieldLabel({ text, hint }: { text: string; hint?: string }) {
  return (
    <div style={css("display: flex; justify-content: space-between; gap: 8px; font-size: 12px; margin: 12px 0 5px")}>
      <span style={css("color: var(--text-2); white-space: nowrap")}>{tt(text)}</span>
      {hint ? <span style={css("color: var(--faint); text-align: right; min-width: 0; overflow: hidden; text-overflow: ellipsis; white-space: nowrap")} title={tt(hint)}>{tt(hint)}</span> : null}
    </div>
  );
}

/** 填数的框：右边写单位；空着是 null */
export function NumField({ value, onChange, unit, disabled, placeholder, label }: {
  value: string; onChange: (v: string) => void; unit?: string; disabled?: boolean; placeholder?: string; label: string;
}) {
  const bad = value.trim() !== "" && !Number.isFinite(Number(value));
  return (
    <label className="pv" style={css(`height: 38px; gap: 8px; ${bad ? "box-shadow: inset 0 0 0 1.5px var(--red);" : ""} ${disabled ? "opacity: .6;" : ""}`)}>
      <input value={value} onChange={(e) => onChange(e.target.value)} disabled={disabled} placeholder={placeholder} aria-label={tt(label)} inputMode="decimal"
        className="mono" style={css("border: 0; outline: none; background: none; font: inherit; font-family: var(--mono); min-width: 0; flex: 1")} />
      {unit ? <span style={css("font-size: 12px; color: var(--muted); white-space: nowrap")}>{unit}</span> : null}
    </label>
  );
}

export const numOrNull = (s: string): number | null => (s.trim() === "" || !Number.isFinite(Number(s)) ? null : Number(s));
export const str = (v: number | null | undefined): string => (v == null ? "" : String(v));

export function Rnd({ icon, label, primary, danger, disabled, title, onClick }: { icon: string; label: string; primary?: boolean; danger?: boolean; disabled?: boolean; title?: string; onClick?: () => void }) {
  return (
    <div className={`rnd${primary ? " primary" : danger ? " danger" : ""}`} title={title} style={css(`font-size: 11.5px; ${disabled ? "opacity: .45" : ""}`)}>
      <button type="button" className={primary ? "round primary" : danger ? "round danger" : "round line"} disabled={disabled} aria-label={tt(label)} onClick={onClick}>
        <span className="ms" aria-hidden="true" style={css("font-size: 20px")}>{disabled && title ? "lock" : icon}</span>
      </button>
      <span>{tt(label)}</span>
    </div>
  );
}

export function SegPick<T extends string>({ value, options, onPick, size = 12, disabled }: { value: T; options: [T, string][]; onPick: (v: T) => void; size?: number; disabled?: boolean }) {
  return (
    <div className="seg" style={css(`font-size: ${size}px`)}>
      {options.map(([v, l]) => (
        <button key={v} type="button" disabled={disabled} className={v === value ? "on" : ""} onClick={() => onPick(v)}
          style={css(v === value ? "background: var(--text); color: #fff; box-shadow: none" : "")}>{tt(l)}</button>
      ))}
    </div>
  );
}

// ---- 曲线 ----

export type Series = { points: [number, number][]; color: string; kind?: "line" | "dots" | "dash"; width?: number };

function niceStep(range: number, count: number): number {
  const raw = range / Math.max(1, count);
  const p = Math.pow(10, Math.floor(Math.log10(raw || 1)));
  const f = raw / p;
  return (f <= 1 ? 1 : f <= 2 ? 2 : f <= 2.5 ? 2.5 : f <= 5 ? 5 : 10) * p;
}

export type Axes = { X: (x: number) => number; Y: (y: number) => number; Xi: (px: number) => number; L: number; R: number; T: number; B: number };

/**
 * 简单的折线图：量自己的宽度，按数据定范围（可以给死），网格、刻度、两个轴的名字。
 * over 在线下面画（面积、基线、阶段），top 在线上面画（标注、手柄）。
 */
export function Chart({ series, height, xLabel, yLabel, xRange, yRange, over, top, xDigits, yTicks = 5, ariaLabel, hideX }: {
  series: Series[]; height: number; xLabel: string; yLabel: string; xRange?: [number, number]; yRange?: [number, number];
  over?: (a: Axes) => ReactNode; top?: (a: Axes) => ReactNode; xDigits?: number; yTicks?: number; ariaLabel?: string; hideX?: boolean;
}) {
  const box = useRef<HTMLDivElement>(null);
  const [w, setW] = useState(600);
  useLayoutEffect(() => {
    const el = box.current;
    if (!el) return;
    const ro = new ResizeObserver(() => setW(Math.max(240, el.clientWidth)));
    ro.observe(el);
    return () => ro.disconnect();
  }, []);
  const all = series.flatMap((s) => s.points).filter(([x, y]) => Number.isFinite(x) && Number.isFinite(y));
  let [x0, x1] = xRange ?? [Math.min(...all.map((p) => p[0]), 0), Math.max(...all.map((p) => p[0]), 1)];
  if (!(x1 > x0)) x1 = x0 + 1;
  let [y0, y1] = yRange ?? [Math.min(...all.map((p) => p[1]), 0), Math.max(...all.map((p) => p[1]), 1)];
  if (!(y1 > y0)) { y0 -= 1; y1 += 1; }
  const ys = niceStep(y1 - y0, yTicks);
  if (!yRange) { y0 = Math.floor(y0 / ys) * ys; y1 = Math.ceil(y1 / ys) * ys; }
  const xs = niceStep(x1 - x0, Math.max(3, Math.floor(w / 110)));
  const L = 48, R = w - 14, T = 18, B = height - 24;
  const X = (x: number) => L + ((x - x0) / (x1 - x0)) * (R - L);
  const Y = (y: number) => B - ((y - y0) / (y1 - y0)) * (B - T);
  const yt: number[] = []; for (let v = y0; v <= y1 + ys / 2; v += ys) yt.push(v);
  const xt: number[] = []; for (let v = Math.ceil(x0 / xs) * xs; v <= x1 + xs / 1e6; v += xs) xt.push(v);
  const yd = ys >= 1 ? 0 : ys >= 0.1 ? 1 : 2;
  const xd = xDigits ?? (xs >= 1 ? 0 : xs >= 0.1 ? 1 : 2);
  const Xi = (px: number) => x0 + ((px - L) / (R - L)) * (x1 - x0);
  const a: Axes = { X, Y, Xi, L, R, T, B };
  return (
    <div ref={box} style={css("width: 100%; min-width: 0")}>
      <svg width={w} height={height} viewBox={`0 0 ${w} ${height}`} role="img" aria-label={tt(ariaLabel ?? yLabel)} style={css("display: block")}>
        {yt.map((v) => (
          <g key={"y" + v}>
            <line x1={L} x2={R} y1={Y(v)} y2={Y(v)} stroke="#EEF0F3" />
            <text x={L - 8} y={Y(v) + 3.5} textAnchor="end" fontSize="10.5" fill="#9AA1AC" fontFamily="JetBrains Mono, monospace">{v.toFixed(yd)}</text>
          </g>
        ))}
        {(hideX ? [] : xt).map((v) => <text key={"x" + v} x={X(v)} y={height - 7} textAnchor="middle" fontSize="10.5" fill="#9AA1AC" fontFamily="JetBrains Mono, monospace">{v.toFixed(xd)}</text>)}
        <text x={L} y={11} fontSize="10.5" fill="#9AA1AC">{tt(yLabel)}</text>
        <text x={R} y={B - 6} textAnchor="end" fontSize="10.5" fill="#9AA1AC">{tt(xLabel)}</text>
        {over?.(a)}
        {series.map((s, i) => {
          const pts = s.points.filter(([x, y]) => Number.isFinite(x) && Number.isFinite(y) && x >= x0 && x <= x1);
          if (s.kind === "dots") return <g key={i}>{pts.map(([x, y], j) => <circle key={j} cx={X(x)} cy={Y(Math.min(y1, Math.max(y0, y)))} r="2" fill={s.color} opacity=".5" />)}</g>;
          return <polyline key={i} points={pts.map(([x, y]) => `${X(x).toFixed(1)},${Y(Math.min(y1, Math.max(y0, y))).toFixed(1)}`).join(" ")} fill="none" stroke={s.color}
            strokeWidth={s.width ?? (s.kind === "dash" ? 1.4 : 2)} strokeDasharray={s.kind === "dash" ? "5 4" : undefined} strokeLinejoin="round" />;
        })}
        {top?.(a)}
      </svg>
    </div>
  );
}

/** 均匀抽到最多 n 个点 */
export function thin<T>(xs: T[], n: number): T[] {
  if (xs.length <= n) return xs;
  const out: T[] = [];
  for (let i = 0; i < n; i++) out.push(xs[Math.round((i * (xs.length - 1)) / (n - 1))]);
  return out;
}

export const MODEL_NAME: Record<string, string> = { zero: "零级", nth: "N 级", first: "一级" };
export const STOESSEL: Record<number, [string, string, string]> = {
  1: ["低", "#0F6B4F", "#E7F4EC"], 2: ["中低", "#0F6B4F", "#E7F4EC"], 3: ["中", "#9A6212", "#FAEEDA"], 4: ["高", "#C42626", "#FCEBEB"], 5: ["很高", "#C42626", "#FCEBEB"],
};
