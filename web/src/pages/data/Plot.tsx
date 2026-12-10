import { Fragment, useLayoutEffect, useRef, useState, type ReactNode } from "react";
import { css } from "../../design/css";
import { num } from "../../app/format";
import { t as tt } from "../../i18n";

/**
 * 数据页的多格曲线（画板 Helm-Data / Helm-DataCompare）：几格竖着排、共用一条时间轴；
 * 第一格上面是阶段带；鼠标移到哪，每格都画一条竖线、标出那一刻的值，旁边弹出一张小卡；
 * 右边写每条线最后的值；按住拖一段可以放大看这一段；左边的字段可以拖到某一格。
 * 横轴的数是毫秒：「一起看」是时刻（Date.getTime()），「对比」是开始后过了多久。
 */

export type Line = {
  id: string;
  label: string;
  color: string;
  /** 虚线（对比里第二次运行、设定值） */
  dash?: string;
  /** 变量这种跳变的值画成台阶 */
  step?: boolean;
  points: [number, number][];
  /** 右边写的字（不给就写最后一个值） */
  end?: string;
};

export type Cell = {
  key: string;
  title: string;
  unit: string;
  lines: Line[];
  limits: { v: number; label: string }[];
  /** 标题后面的图例（不给就按线自动列） */
  legend?: ReactNode;
};

export type Band = { a: number; b: number; label: string; on?: boolean };
export type BandRow = { label?: string; bands: Band[] };

const AXIS = 46;      // 左边写刻度的宽
const RIGHT = 74;     // 右边写最后值的宽
const BAND_H = 18;
const XAXIS_H = 22;
const HEAD_H = 30;    // 每格标题一行 + 上边距

export function Plot({ cells, x0, x1, kind, bands, now, hover, onHover, tooltip, onBrush, onDrop, empty, dropHint }: {
  cells: Cell[];
  x0: number;
  x1: number;
  kind: "clock" | "elapsed";
  bands?: BandRow[];
  /** 「现在」标在横轴上（还在跑的运行） */
  now?: number | null;
  hover: number | null;
  onHover: (x: number | null) => void;
  tooltip?: (x: number) => ReactNode;
  onBrush?: (a: number, b: number) => void;
  onDrop?: (cellKey: string, field: string) => void;
  empty?: ReactNode;
  dropHint?: string;
}) {
  const box = useRef<HTMLDivElement>(null);
  const [size, setSize] = useState({ w: 1200, h: 600 });
  useLayoutEffect(() => {
    const el = box.current;
    if (!el) return;
    const ro = new ResizeObserver(() => setSize({ w: Math.max(400, Math.floor(el.clientWidth)), h: Math.max(200, Math.floor(el.clientHeight)) }));
    ro.observe(el);
    return () => ro.disconnect();
  }, []);
  const [drag, setDrag] = useState<{ a: number; b: number } | null>(null);
  const [mouseY, setMouseY] = useState(0);
  const [dropOn, setDropOn] = useState<string | null>(null);

  const W = size.w;
  const L = AXIS, R = W - RIGHT;
  const span = Math.max(1, x1 - x0);
  const sx = (x: number) => L + ((x - x0) / span) * (R - L);
  const ix = (px: number) => x0 + ((Math.min(R, Math.max(L, px)) - L) / (R - L)) * span;

  const rows = bands?.filter((r) => r.bands.length) ?? [];
  const bandsH = rows.length ? rows.length * (BAND_H + 4) + 4 : 0;
  // 每格的高：第一格多放阶段带，其余平分剩下的
  const n = Math.max(1, cells.length);
  // 格多了每格最矮 56 px，再放不下就上下滚动
  // 每格：上边线 1 + 标题 30 + 图上边留白（第一格是阶段带，其余 8）；最下面是横轴 22 + 上边线 1
  const free = size.h - (XAXIS_H + 1) - n * (HEAD_H + 1) - bandsH - (n - 1) * 8;
  const plotH = Math.max(56, Math.floor(free / n));

  const xAt = (ev: React.MouseEvent) => {
    const r = (ev.currentTarget as SVGElement).getBoundingClientRect();
    return ev.clientX - r.left;
  };
  const move = (ev: React.MouseEvent) => {
    const px = xAt(ev);
    const top = box.current?.getBoundingClientRect().top ?? 0;
    setMouseY(ev.clientY - top + (box.current?.scrollTop ?? 0));
    if (px < L || px > R) { onHover(null); return; }
    const x = ix(px);
    onHover(x);
    if (drag) setDrag({ ...drag, b: x });
  };
  const down = (ev: React.MouseEvent) => {
    if (!onBrush || ev.button !== 0) return;
    const px = xAt(ev);
    if (px < L || px > R) return;
    const x = ix(px);
    setDrag({ a: x, b: x });
  };
  const up = () => {
    if (drag && onBrush) {
      const a = Math.min(drag.a, drag.b), b = Math.max(drag.a, drag.b);
      // 拖得太短当成点了一下
      if (sx(b) - sx(a) >= 8) onBrush(a, b);
    }
    setDrag(null);
  };

  const ticks = timeTicks(x0, x1, kind, R - L);
  const hx = hover != null && hover >= x0 && hover <= x1 ? sx(hover) : null;
  const nx = now != null && now >= x0 && now <= x1 + 1 ? sx(Math.min(now, x1)) : null;

  return (
    <div ref={box} style={css("position: relative; flex: 1; min-height: 0; display: flex; flex-direction: column; user-select: none; overflow-y: auto; overflow-x: hidden")} onMouseLeave={() => { onHover(null); setDrag(null); }}>
      {cells.length === 0 ? (
        <div style={css("flex: 1; display: flex; align-items: center; justify-content: center; color: var(--muted); font-size: 13px; border-top: 1px solid var(--line-soft)")}>{empty}</div>
      ) : null}
      {cells.map((c, i) => {
        const top = i === 0 ? bandsH : 8;
        const H = top + plotH;
        const B = H - 6;
        const T = top + 4;
        const vals: number[] = [];
        for (const l of c.lines) for (const [x, v] of l.points) if (x >= x0 && x <= x1 && Number.isFinite(v)) vals.push(v);
        const { lo, hi, steps } = yScale(vals, c.limits.map((m) => m.v), plotH);
        const sy = (v: number) => B - ((v - lo) / (hi - lo)) * (B - T);
        const ends = endLabels(c.lines, x0, x1, sx, sy, T, B);
        return (
          <div key={c.key} style={{ ...css("border-top: 1px solid var(--line-soft); padding-top: 8px; position: relative; flex: none"), ...(dropOn === c.key ? css("background: var(--ind-wash, #F3F2FB)") : {}) }}
            onDragOver={onDrop ? (ev) => { if (ev.dataTransfer.types.includes("text/x-field")) { ev.preventDefault(); setDropOn(c.key); } } : undefined}
            onDragLeave={onDrop ? () => setDropOn((k) => (k === c.key ? null : k)) : undefined}
            onDrop={onDrop ? (ev) => { const f = ev.dataTransfer.getData("text/x-field"); setDropOn(null); if (f) { ev.preventDefault(); onDrop(c.key, f); } } : undefined}>
            <div style={css("display: flex; align-items: baseline; gap: 8px; padding: 0 0 2px 46px; font-size: 12px; height: 20px; white-space: nowrap; overflow: hidden")}>
              <span style={css("font-weight: 600")}>{c.title}</span>
              {c.unit ? <span style={css("color: var(--muted)")}>{c.unit}</span> : null}
              {c.legend ?? c.lines.map((l) => (
                <span key={l.id} style={css("display: inline-flex; align-items: center; gap: 5px; color: var(--text-2); margin-left: 8px")}>
                  <span style={{ ...css("width: 14px"), borderTop: `2px ${l.dash ? "dashed" : "solid"} ${l.color}` }}></span>
                  {l.label}
                </span>
              ))}
              <span style={css("flex: 1")}></span>
              {dropHint ? <span style={css("font-size: 11px; color: var(--faint); padding-right: 8px")}>{dropHint}</span> : null}
            </div>
            <svg width={W} height={H} style={css("display: block; cursor: crosshair")} aria-hidden="true" onMouseMove={move} onMouseDown={down} onMouseUp={up}>
              {i === 0 ? rows.map((row, ri) => {
                const y = 4 + ri * (BAND_H + 4);
                return (
                  <g key={ri}>
                    {row.label ? <text x={L - 8} y={y + 13} textAnchor="end" fontSize="11" fontWeight="600" fill="#4B5160">{row.label}</text> : null}
                    {row.bands.map((b, bi) => {
                      const a = Math.max(L, sx(b.a)), e = Math.min(R, sx(b.b));
                      if (e - a < 3) return null;
                      const w = e - a - 2;
                      return (
                        <g key={bi}>
                          <rect x={a} y={y} width={w} height={BAND_H} rx={5} fill={b.on ? "#16181D" : "#E8EAEE"} />
                          {w > 30 ? <text x={a + w / 2} y={y + 13} textAnchor="middle" fontSize="11" fontWeight={b.on ? 600 : 500} fill={b.on ? "#fff" : "#4B5160"}>{fit(b.label, w)}</text> : null}
                        </g>
                      );
                    })}
                  </g>
                );
              }) : null}
              {/* 阶段分界：每格都画一条淡虚线 */}
              {(rows[0]?.bands ?? []).map((b, bi) => {
                const a = sx(b.a);
                return a > L + 1 && a < R ? <line key={bi} x1={a} y1={T} x2={a} y2={B} stroke="#E2E4E9" strokeDasharray="2 3" /> : null;
              })}
              {steps.map((v) => (
                <Fragment key={v}>
                  <line x1={L} y1={sy(v)} x2={R} y2={sy(v)} stroke="#EEF0F3" />
                  <text x={L - 8} y={sy(v) + 3.5} textAnchor="end" fontSize="10.5" fill="#9AA1AC" fontFamily="JetBrains Mono, monospace">{tickText(v, steps)}</text>
                </Fragment>
              ))}
              {c.limits.filter((m) => m.v >= lo && m.v <= hi).map((m, mi) => (
                <Fragment key={mi}>
                  <line x1={L} y1={sy(m.v)} x2={R} y2={sy(m.v)} stroke="#C42626" strokeWidth="1.2" strokeDasharray="5 4" />
                  <text x={R - 4} y={sy(m.v) - 5} textAnchor="end" fontSize="10.5" fill="#C42626">{m.label}</text>
                </Fragment>
              ))}
              <clipPath id={`clip-${i}`}><rect x={L} y={T - 2} width={R - L} height={B - T + 4} /></clipPath>
              <g clipPath={`url(#clip-${i})`}>
                {c.lines.map((l) => (
                  <path key={l.id} d={pathOf(l, x0, x1, sx, sy)} fill="none" stroke={l.color} strokeWidth="1.8" strokeDasharray={l.dash} strokeLinejoin="round" />
                ))}
              </g>
              {ends.map((e) => (
                <Fragment key={e.id}>
                  <circle cx={e.px} cy={e.py} r="3" fill={e.color} />
                  <text x={R + 8} y={e.ly + 4} fontSize="11.5" fill={e.color} fontFamily="JetBrains Mono, monospace" fontWeight="600">{e.text}</text>
                </Fragment>
              ))}
              {hx != null ? (
                <>
                  {c.lines.map((l) => {
                    const v = valueAt(l.points, hover!, l.step);
                    return v == null || v < lo || v > hi ? null : <circle key={l.id} cx={hx} cy={sy(v)} r="3.5" fill="#fff" stroke={l.color} strokeWidth="1.8" />;
                  })}
                  <line x1={hx} y1={i === 0 ? 4 : T} x2={hx} y2={B} stroke="#16181D" strokeWidth="1" />
                </>
              ) : null}
              {drag ? <rect x={sx(Math.min(drag.a, drag.b))} y={T} width={Math.abs(sx(drag.b) - sx(drag.a))} height={B - T} fill="rgba(59,51,166,0.10)" /> : null}
            </svg>
          </div>
        );
      })}
      {cells.length ? (
        <svg width={W} height={XAXIS_H} style={css("display: block; border-top: 1px solid var(--line-soft); flex: none")} aria-hidden="true">
          {ticks.map((t) => {
            const x = sx(t.x);
            if (hx != null && Math.abs(x - hx) < 44) return null;
            if (nx != null && Math.abs(x - nx) < 30) return null;
            return <text key={t.x} x={x} y="14" textAnchor="middle" fontSize="10.5" fill="#9AA1AC" fontFamily="JetBrains Mono, monospace">{t.label}</text>;
          })}
          {nx != null && (hx == null || Math.abs(nx - hx) > 40) ? (
            <text x={Math.min(nx, R)} y="14" textAnchor="middle" fontSize="10.5" fill="#1D9E75" fontFamily="JetBrains Mono, monospace" fontWeight="600">{tt("现在")}</text>
          ) : null}
          {hx != null ? (
            <>
              <rect x={hx - 34} y="1" width="68" height="18" rx="4" fill="#16181D" />
              <text x={hx} y="14" textAnchor="middle" fontSize="10.5" fill="#fff" fontFamily="JetBrains Mono, monospace">{cursorText(hover!, kind)}</text>
            </>
          ) : null}
        </svg>
      ) : null}
      {hx != null && tooltip && !drag ? (
        <div style={{
          ...css("position: absolute; width: 220px; padding: 10px 12px; background: #fff; border-radius: 12px; box-shadow: 0 12px 30px -10px rgba(16,24,40,0.25), 0 0 0 1px rgba(16,24,40,0.06); font-size: 12px; z-index: 3; pointer-events: none"),
          left: hx + 250 > W ? Math.max(0, hx - 236) : hx + 16,
          top: Math.max(box.current?.scrollTop ?? 0, Math.min(mouseY - 40, (box.current?.scrollTop ?? 0) + size.h - 260)),
        }}>
          {tooltip(hover!)}
        </div>
      ) : null}
    </div>
  );
}

/**
 * 某一刻的值，和线上画的一致：读数在两笔之间按直线取；变量（step）按上一笔。
 * 在第一笔之前、最后一笔之后没有值。
 */
export function valueAt(points: [number, number][], x: number, step = false): number | null {
  if (!points.length || x < points[0][0] || x > points[points.length - 1][0] + (step ? Infinity : 0)) return null;
  let lo = 0, hi = points.length - 1;
  while (lo < hi) {
    const mid = (lo + hi + 1) >> 1;
    if (points[mid][0] <= x) lo = mid; else hi = mid - 1;
  }
  const a = points[lo];
  if (!Number.isFinite(a[1])) return null;   // 断了的那段
  if (step || lo === points.length - 1) return a[1];
  const b = points[lo + 1];
  if (!Number.isFinite(b[1])) return null;
  return b[0] > a[0] ? a[1] + ((b[1] - a[1]) * (x - a[0])) / (b[0] - a[0]) : a[1];
}

function pathOf(l: Line, x0: number, x1: number, sx: (x: number) => number, sy: (v: number) => number): string {
  const p = l.points;
  if (!p.length) return "";
  // 只画看得见的一段（两头各多带一个点，线才接得上）
  let a = 0;
  while (a < p.length - 1 && p[a + 1][0] < x0) a++;
  let b = p.length - 1;
  while (b > 0 && p[b - 1][0] > x1) b--;
  let d = "";
  let pen = false;
  for (let i = a; i <= b; i++) {
    if (!Number.isFinite(p[i][1])) { pen = false; continue; }   // 断了：抬笔
    const X = sx(p[i][0]).toFixed(1), Y = sy(p[i][1]).toFixed(1);
    if (!pen) { d += `M${X},${Y}`; pen = true; }
    else if (l.step) d += `H${X}V${Y}`;
    else d += `L${X},${Y}`;
  }
  return d;
}

/** 右边写最后的值：挨得太近的往开推一推，别叠在一起 */
function endLabels(lines: Line[], x0: number, x1: number, sx: (x: number) => number, sy: (v: number) => number, T: number, B: number) {
  const out: { id: string; color: string; text: string; px: number; py: number; ly: number }[] = [];
  for (const l of lines) {
    let last: [number, number] | null = null;
    for (const p of l.points) if (p[0] > x1) break; else if (Number.isFinite(p[1])) last = p;
    if (!last || last[0] < x0) continue;
    const py = Math.min(B, Math.max(T, sy(last[1])));
    out.push({ id: l.id, color: l.color, text: l.end ?? num(last[1]), px: sx(last[0]), py, ly: py });
  }
  out.sort((a, b) => a.ly - b.ly);
  for (let i = 1; i < out.length; i++) if (out[i].ly - out[i - 1].ly < 13) out[i].ly = out[i - 1].ly + 13;
  return out;
}

/** 纵轴：留一点边，刻度取整（1、2、5 的倍数），大约每 40 px 一条 */
function yScale(vals: number[], limits: number[], h: number): { lo: number; hi: number; steps: number[] } {
  // 不用 Math.min(...vals)：点多了（变量每秒一变、跑了几天）会超出参数个数上限
  let lo = Infinity, hi = -Infinity;
  for (const v of vals) { if (v < lo) lo = v; if (v > hi) hi = v; }
  if (!vals.length) { lo = 0; hi = 1; }
  // 限值离数据不远就一起放进来（看得到离限值还有多远），太远就不画
  const range = Math.max(1e-9, hi - lo);
  for (const m of limits) if (m >= lo - range && m <= hi + range) { lo = Math.min(lo, m); hi = Math.max(hi, m); }
  if (hi - lo < 1e-9) { const d = Math.abs(hi) * 0.1 || 1; lo -= d; hi += d; }
  const want = Math.max(2, Math.min(6, Math.floor(h / 40)));
  const step = nice((hi - lo) / want);
  const a = Math.floor(lo / step) * step;
  const b = Math.ceil(hi / step) * step;
  const steps: number[] = [];
  for (let v = a; v <= b + step / 2; v += step) steps.push(Number(v.toPrecision(12)));
  return { lo: a, hi: b === a ? a + step : b, steps };
}

/** 刻度的字：小数位按刻度间隔定（0.005 一格就写三位，10 一格就不写小数） */
function tickText(v: number, steps: number[]): string {
  const step = steps.length > 1 ? Math.abs(steps[1] - steps[0]) : 1;
  const d = Math.max(0, Math.min(6, -Math.floor(Math.log10(step) + 1e-9)));
  return v.toFixed(d);
}

function nice(x: number): number {
  const e = Math.pow(10, Math.floor(Math.log10(x)));
  const f = x / e;
  return (f <= 1 ? 1 : f <= 2 ? 2 : f <= 5 ? 5 : 10) * e;
}

const STEPS = [5e3, 10e3, 30e3, 60e3, 120e3, 300e3, 600e3, 900e3, 1800e3, 3600e3, 7200e3, 10800e3, 21600e3, 43200e3, 86400e3];

function timeTicks(x0: number, x1: number, kind: "clock" | "elapsed", width: number): { x: number; label: string }[] {
  const want = Math.max(2, Math.floor(width / 110));
  const step = STEPS.find((s) => (x1 - x0) / s <= want) ?? STEPS[STEPS.length - 1];
  // 时刻按本地时间对齐到整分 / 整点
  const off = kind === "clock" ? new Date(x0).getTimezoneOffset() * 60000 : 0;
  const first = Math.ceil((x0 - off) / step) * step + off;
  const out: { x: number; label: string }[] = [];
  for (let x = first; x <= x1; x += step) out.push({ x, label: kind === "clock" ? hms(x, step < 60e3) : elapsedText(x) });
  return out;
}

function hms(x: number, sec: boolean): string {
  const d = new Date(x);
  const p = (n: number) => String(n).padStart(2, "0");
  return `${p(d.getHours())}:${p(d.getMinutes())}${sec ? ":" + p(d.getSeconds()) : ""}`;
}

/** 「0 min」「25 min」「1 h 30 min」 */
export function elapsedText(ms: number): string {
  const m = Math.round(ms / 60000);
  if (Math.abs(ms) < 60000 && ms !== 0) return `${Math.round(ms / 1000)} s`;
  if (m < 60) return `${m} min`;
  return m % 60 ? `${Math.floor(m / 60)} h ${m % 60} min` : `${m / 60} h`;
}

function cursorText(x: number, kind: "clock" | "elapsed"): string {
  if (kind === "clock") return hms(x, true);
  const s = Math.max(0, Math.round(x / 1000));
  return s < 3600 ? `${Math.floor(s / 60)}:${String(s % 60).padStart(2, "0")}` : `${Math.floor(s / 3600)} h ${Math.floor((s % 3600) / 60)}m`;
}

function fit(text: string, width: number): string {
  const max = Math.max(1, Math.floor(width / 11));
  return text.length <= max ? text : text.slice(0, Math.max(1, max - 1)) + "…";
}
