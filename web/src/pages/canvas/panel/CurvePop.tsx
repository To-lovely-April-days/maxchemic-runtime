import { useEffect, useLayoutEffect, useMemo, useRef, useState, type ReactElement } from "react";
import { css } from "../../../design/css";
import { t as tt } from "../../../i18n";
import { api } from "../../../api/rest";
import { useLive, useRuntimeLost, useTagSubscription } from "../../../api/live";
import type { TagPointDto } from "../../../api/types";
import { clock, num, tagLook } from "../../../app/format";
import { errText } from "./common";
import { goData } from "../../../app/router";

/**
 * 点画布上的一个读数弹出的小曲线（画板 Helm-Curve）：Runtime 记的历史（/tags/history）+ 实时推过来的新值接在后面。
 * 时间范围 10 min / 30 min / 2 h / 今天。画板上的上限线、超限时长 Runtime 没有（没有报警限值），不画。
 */
const RANGES: { label: string; minutes: () => number }[] = [
  { label: "10 min", minutes: () => 10 },
  { label: "30 min", minutes: () => 30 },
  { label: "2 h", minutes: () => 120 },
  { label: "今天", minutes: () => { const d = new Date(); return Math.max(1, Math.ceil((d.getTime() - new Date(d.getFullYear(), d.getMonth(), d.getDate()).getTime()) / 60000)); } },
];

const W = 468, H = 200, X0 = 36, X1 = 454, Y0 = 12, Y1 = 174;

function niceStep(span: number): number {
  const raw = span / 3;
  const p = Math.pow(10, Math.floor(Math.log10(raw)));
  const f = raw / p;
  return (f <= 1 ? 1 : f <= 2 ? 2 : f <= 2.5 ? 2.5 : f <= 5 ? 5 : 10) * p;
}

export function CurvePop({ tag, device, at, onClose }: { tag: string; device: string; at: DOMRect; onClose: () => void }) {
  const [range, setRange] = useState(1);
  const [points, setPoints] = useState<TagPointDto[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [now, setNow] = useState(() => Date.now());
  const live = useLive((s) => s.tags[tag]);
  const run = useLive((s) => s.run);
  const lost = useRuntimeLost();
  useTagSubscription([], [tag]);
  const ref = useRef<HTMLDivElement>(null);
  const [pos, setPos] = useState<{ left: number; top: number; arrowTop: number; flip: boolean }>({ left: at.right + 18, top: at.top - 20, arrowTop: 28, flip: false });

  const minutes = RANGES[range].minutes();

  useEffect(() => {
    let off = false;
    setPoints(null);
    setError(null);
    api.tagHistory(tag, minutes, 600).then(
      (h) => { if (!off) setPoints(h.points); },
      (e) => { if (!off) setError(errText(e)); },
    );
    return () => { off = true; };
  }, [tag, minutes]);

  // 实时值接在后面（比最后一个点新才接）
  useEffect(() => {
    if (!live) return;
    const v = typeof live.value === "number" ? live.value : Number(live.value);
    setPoints((ps) => {
      if (!ps) return ps;
      const last = ps[ps.length - 1];
      if (last && new Date(last.t).getTime() >= new Date(live.timestamp).getTime()) return ps;
      return [...ps, { t: live.timestamp, v: Number.isFinite(v) ? v : null, q: live.quality }];
    });
    setNow(Date.now());
  }, [live]);

  useEffect(() => {
    const t = setInterval(() => setNow(Date.now()), 5000);
    return () => clearInterval(t);
  }, []);

  // 点别处、按 Esc 关
  useEffect(() => {
    const down = (e: PointerEvent) => { if (ref.current && !ref.current.contains(e.target as Node)) onClose(); };
    const key = (e: KeyboardEvent) => { if (e.key === "Escape") onClose(); };
    window.addEventListener("pointerdown", down, true);
    window.addEventListener("keydown", key);
    return () => {
      window.removeEventListener("pointerdown", down, true);
      window.removeEventListener("keydown", key);
    };
  }, [onClose]);

  // 放在读数右边；右边放不下放左边；上下不出窗口
  useLayoutEffect(() => {
    const el = ref.current;
    if (!el) return;
    const w = el.offsetWidth, h = el.offsetHeight;
    const flip = at.right + 18 + w > window.innerWidth - 8;
    const left = flip ? Math.max(8, at.left - 18 - w) : at.right + 18;
    const top = Math.min(Math.max(8, at.top + at.height / 2 - 35), window.innerHeight - h - 8);
    const arrowTop = Math.min(Math.max(14, at.top + at.height / 2 - top - 7), h - 28);
    setPos({ left, top, arrowTop, flip });
  }, [at, points]);

  const from = now - minutes * 60000;
  const inRange = useMemo(() => (points ?? []).filter((p) => new Date(p.t).getTime() >= from), [points, from]);
  const vals = inRange.map((p) => p.v).filter((v): v is number => v !== null && Number.isFinite(v));

  const look = tagLook(live, lost);
  const unit = live?.unit ?? "";
  const name = live?.displayName || live?.name || tag;

  let chart: ReactElement | null = null;
  if (vals.length) {
    let lo = Math.min(...vals), hi = Math.max(...vals);
    if (hi - lo < 1e-9) { lo -= 1; hi += 1; }
    const step = niceStep(hi - lo);
    const a = Math.floor(lo / step) * step, b = Math.ceil(hi / step) * step;
    const ticks: number[] = [];
    for (let v = a; v <= b + step / 2; v += step) ticks.push(v);
    const y = (v: number) => Y1 - ((v - a) / (b - a || 1)) * (Y1 - Y0);
    const x = (t: number) => X0 + ((t - from) / (now - from || 1)) * (X1 - X0);
    const segs: string[] = [];
    let cur: string[] = [];
    for (const p of inRange) {
      if (p.v === null || !Number.isFinite(p.v)) {
        if (cur.length) segs.push(cur.join(" "));
        cur = [];
        continue;
      }
      cur.push(`${x(new Date(p.t).getTime()).toFixed(1)},${y(p.v).toFixed(1)}`);
    }
    if (cur.length) segs.push(cur.join(" "));
    const lastP = [...inRange].reverse().find((p) => p.v !== null);
    const digits = step < 0.1 ? 2 : step < 1 ? 1 : 0;
    chart = (
      <svg width={W} height={H} viewBox={`0 0 ${W} ${H}`} aria-hidden="true" style={css("display: block")}>
        {ticks.map((v) => (
          <g key={v}>
            <line x1={X0} y1={y(v)} x2={X1} y2={y(v)} stroke="#EEF0F3" />
            <text x={28} y={y(v) + 3.5} textAnchor="end" fontSize="10.5" fill="#9AA1AC" fontFamily="JetBrains Mono, monospace">{v.toFixed(digits)}</text>
          </g>
        ))}
        {segs.map((pts, i) => (
          <polyline key={i} points={pts} fill="none" stroke="#16181D" strokeWidth="2" strokeLinejoin="round" />
        ))}
        {lastP && lastP.v !== null ? (
          <>
            <line x1={x(new Date(lastP.t).getTime())} y1={Y0} x2={x(new Date(lastP.t).getTime())} y2={Y1} stroke="#16181D" strokeWidth="1" />
            <circle cx={x(new Date(lastP.t).getTime())} cy={y(lastP.v)} r="4" fill="#16181D" stroke="#fff" strokeWidth="2" />
          </>
        ) : null}
        {[0, 0.25, 0.5, 0.75, 1].map((f, i) => (
          <text key={f} x={X0 + f * (X1 - X0)} y={192} textAnchor={i === 0 ? "start" : i === 4 ? "end" : "middle"} fontSize="10.5" fill="#9AA1AC" fontFamily="JetBrains Mono, monospace">
            {clock(new Date(from + f * (now - from)).toISOString())}
          </text>
        ))}
      </svg>
    );
  }

  return (
    <div ref={ref} role="dialog" aria-label={`${name} 的曲线`} onPointerDown={(e) => e.stopPropagation()}
      style={{ ...css("position: fixed; width: 500px; background: #fff; border-radius: 16px; box-shadow: 0 16px 40px -12px rgba(16,24,40,0.28), 0 0 0 1px rgba(16,24,40,0.06); padding: 14px 16px 12px; z-index: 40"), left: pos.left, top: pos.top }}>
      <span style={{ ...css("position: absolute; width: 14px; height: 14px; background: #fff; transform: rotate(45deg); box-shadow: -1px 1px 0 rgba(16,24,40,0.06)"), top: pos.arrowTop, ...(pos.flip ? { right: -7 } : { left: -7 }) }}></span>
      <div style={css("display: flex; align-items: center; gap: 8px")}>
        <div style={css("flex: 1; font-size: 12px; color: #8A909B; white-space: nowrap; overflow: hidden; text-overflow: ellipsis")}>{`${device} · 定时采集`}</div>
        <div className="seg" style={css("font-size: 11.5px")}>
          {RANGES.map((r, i) => (
            <button type="button" key={r.label} className={i === range ? "on" : ""} aria-pressed={i === range}
              style={i === range ? css("background: var(--text); color: #fff; box-shadow: none; padding: 5px 10px") : css("; padding: 5px 10px")}
              onClick={() => setRange(i)}>{tt(r.label)}</button>
          ))}
        </div>
        <button type="button" className="tbtn" title={tt("还没做")} aria-label={tt("钉住")} disabled>
          <span className="tbtn-c" style={css("width: 30px; height: 30px; opacity: .45")}>
            <span className="ms" aria-hidden="true" style={css("font-size: 18px; color: #4B5160;")}>{"push_pin"}</span>
          </span>
        </button>
        <button type="button" className="tbtn" title={tt("关闭（Esc）")} aria-label={tt("关闭")} onClick={onClose} autoFocus>
          <span className="tbtn-c" style={css("width: 30px; height: 30px")}>
            <span className="ms" aria-hidden="true" style={css("font-size: 18px; color: #4B5160;")}>{"close"}</span>
          </span>
        </button>
      </div>
      <div style={css("display: flex; align-items: baseline; gap: 10px; margin-top: 4px")}>
        <span style={css("font-size: 15px; font-weight: 600; white-space: nowrap")}>{name}</span>
        <span style={{ ...css("font-family: Poppins; font-size: 26px; font-weight: 500; letter-spacing: -0.02em; line-height: 1"), color: look.color }}>
          {look.text}
          {unit ? <span style={css("font-size: 12px")}>{` ${unit}`}</span> : null}
        </span>
        {look.note ? <span style={{ ...css("font-size: 12px; white-space: nowrap"), color: look.note === "模拟" ? "var(--muted)" : "var(--amber)" }}>{look.note}</span> : null}
      </div>
      <div style={css("margin: 10px -4px 0; height: 200px")}>
        {error ? (
          <div style={css("height: 100%; display: flex; align-items: center; justify-content: center; font-size: 12px; color: var(--red)")}>{`曲线读不出来：${error}`}</div>
        ) : points === null ? (
          <div style={css("height: 100%; display: flex; align-items: center; justify-content: center; font-size: 12px; color: var(--faint)")}>{tt("正在读…")}</div>
        ) : chart ?? (
          <div style={css("height: 100%; display: flex; align-items: center; justify-content: center; font-size: 12px; color: var(--faint)")}>{tt("这段时间里 Runtime 没记到数")}</div>
        )}
      </div>
      <div style={css("display: flex; align-items: center; gap: 14px; font-size: 12px; padding-top: 8px; border-top: 1px solid var(--line-soft)")}>
        <span style={css("white-space: nowrap")}>
          <span style={css("color: #8A909B")}>{tt("最高")}</span>{" "}
          <span className="mono" style={css("font-weight: 600; color: #16181D")}>{vals.length ? num(Math.max(...vals)) : "—"}</span>
        </span>
        <span style={css("white-space: nowrap")}>
          <span style={css("color: #8A909B")}>{tt("最低")}</span>{" "}
          <span className="mono" style={css("font-weight: 600; color: #16181D")}>{vals.length ? num(Math.min(...vals)) : "—"}</span>
        </span>
        <span style={css("white-space: nowrap")}>
          <span style={css("color: #8A909B")}>{tt("平均")}</span>{" "}
          <span className="mono" style={css("font-weight: 600; color: #16181D")}>{vals.length ? num(vals.reduce((x, y) => x + y, 0) / vals.length) : "—"}</span>
          {unit ? <>{" "}<span style={css("color: #8A909B")}>{unit}</span></> : null}
        </span>
        <span style={css("flex: 1")}></span>
        <button type="button" className="link" style={css("color: var(--faint); white-space: nowrap")} disabled title={tt("还没做")}>
          <span className="ms" aria-hidden="true" style={css("font-size: 15px;")}>{"add"}</span>
          {tt("对比")}
        </button>
        <button type="button" className="link" style={css(run ? "color: var(--text); white-space: nowrap" : "color: var(--faint); white-space: nowrap")} disabled={!run}
          title={run ? tt(`去数据页看「${run.flowName}」这次运行里记下的这一路`) : tt("还没有运行：数据页看的是流程运行期间记下的读数")}
          onClick={() => run && goData({ run: run.runId, fields: [tag] })}>
          {tt("在数据页看")}
          <span className="ms" aria-hidden="true" style={css("font-size: 15px;")}>{"arrow_forward"}</span>
        </button>
      </div>
    </div>
  );
}
