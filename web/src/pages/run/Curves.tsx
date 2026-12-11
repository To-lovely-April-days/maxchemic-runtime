import { useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import type { DeviceDto, FlowDefinition, TagDto } from "../../api/types";
import { api } from "../../api/rest";
import { useLive, useRuntimeLost, useTagSubscription } from "../../api/live";
import { clock, num, tagLook } from "../../app/format";
import { css } from "../../design/css";
import { t as tt } from "../../i18n";
import { stepLook, textWidth, type StepCtx } from "./model";
import { goHistory } from "../../app/router";

/** 曲线面板：按设备分组画这次运行期间的读数（历史 + 实时追加），上面一条是顶层每一步的时间段。 */

/** 曲线 8 色（按这台设备里读数的顺序固定，tokens.md） */
const COLORS = ["#3B33A6", "#1AA3C8", "#E07A1F", "#C8262B", "#087A45", "#8E3BB0", "#B7791F", "#4B5160"];

type Pt = { t: number; v: number | null };
type Group = { device: DeviceDto; inFlow: boolean; units: string[] };

const isNum = (t: TagDto) => typeof t.value === "number" && t.unit.trim() !== "";

function groupsOf(devices: DeviceDto[], flow: FlowDefinition): { groups: Group[]; fallback: boolean } {
  const mk = (d: DeviceDto, inFlow: boolean): Group | null => {
    const units = [...new Set(d.tags.filter(isNum).map((t) => t.unit))];
    return units.length ? { device: d, inFlow, units } : null;
  };
  const inFlow = flow.deviceIds.map((id) => devices.find((d) => d.id === id)).filter((d): d is DeviceDto => !!d).map((d) => mk(d, true)).filter((g): g is Group => !!g);
  if (inFlow.length) return { groups: inFlow, fallback: false };
  const others = devices.filter((d) => !flow.deviceIds.includes(d.id)).map((d) => mk(d, false)).filter((g): g is Group => !!g);
  return { groups: others, fallback: true };
}

function niceStep(range: number, count: number): number {
  const raw = range / Math.max(1, count);
  const p = Math.pow(10, Math.floor(Math.log10(raw)));
  const f = raw / p;
  return (f <= 1 ? 1 : f <= 2 ? 2 : f <= 2.5 ? 2.5 : f <= 5 ? 5 : 10) * p;
}

const X_STEPS = [5, 10, 15, 30, 60, 120, 300, 600, 900, 1800, 3600, 7200].map((s) => s * 1000);

export function Curves({ flow, ctx, now }: { flow: FlowDefinition; ctx: StepCtx; now: number }) {
  const devices = useLive((s) => s.devices);
  const tags = useLive((s) => s.tags);
  const lost = useRuntimeLost();
  const { groups, fallback } = useMemo(() => groupsOf(devices, flow), [devices, flow]);
  useTagSubscription(groups.map((g) => g.device.id));

  const [sel, setSel] = useState<string | null>(null);
  const [unitSel, setUnitSel] = useState<string | null>(null);
  const group = groups.find((g) => g.device.id === sel) ?? groups[0] ?? null;
  const unit = group ? (group.units.includes(unitSel ?? "") ? unitSel! : group.units[0]) : null;
  const deviceTags = group ? group.device.tags.filter(isNum) : [];
  const shown = deviceTags.filter((t) => t.unit === unit);
  const shownKey = shown.map((t) => t.tag).join(",");

  // 时间范围：这次运行开始到现在（没在跑就看最近 30 分钟）
  const run = ctx.run;
  const t0 = run ? Math.max(new Date(run.startedAt).getTime(), now - 240 * 60000) : now - 30 * 60000;
  const tEnd = run?.endedAt ? new Date(run.endedAt).getTime() : now;
  const live = !run?.endedAt;
  const runKey = run?.runId ?? "";

  const [hist, setHist] = useState<Record<string, Pt[]>>({});
  const [loadErr, setLoadErr] = useState<string | null>(null);
  useEffect(() => {
    if (!shownKey) return;
    let off = false;
    const minutes = Math.min(240, Math.max(1, Math.ceil((Date.now() - t0) / 60000) + 1));
    setLoadErr(null);
    Promise.all(shownKey.split(",").map((tag) => api.tagHistory(tag, minutes, 600)))
      .then((rs) => {
        if (off) return;
        const h: Record<string, Pt[]> = {};
        rs.forEach((r) => { h[r.tag] = r.points.map((p) => ({ t: new Date(p.t).getTime(), v: p.q === "Bad" ? null : p.v })); });
        setHist(h);
      })
      .catch((e: Error) => { if (!off) setLoadErr(e.message); });
    return () => { off = true; };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [shownKey, runKey]);

  // 实时值接在历史后面
  useEffect(() => {
    if (!shownKey) return;
    setHist((h) => {
      let changed = false;
      const n = { ...h };
      for (const tag of shownKey.split(",")) {
        const x = tags[tag];
        if (!x || typeof x.value !== "number") continue;
        const t = new Date(x.timestamp).getTime();
        const arr = n[tag] ?? [];
        if (arr.length && arr[arr.length - 1].t >= t) continue;
        n[tag] = [...arr, { t, v: x.quality === "Bad" ? null : x.value }].slice(-3000);
        changed = true;
      }
      return changed ? n : h;
    });
  }, [tags, shownKey]);

  // 量一下画布有多大
  const box = useRef<HTMLDivElement>(null);
  const [size, setSize] = useState({ w: 1180, h: 330 });
  useLayoutEffect(() => {
    const el = box.current;
    if (!el) return;
    const ro = new ResizeObserver(() => setSize({ w: Math.max(400, el.clientWidth), h: Math.max(200, el.clientHeight) }));
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  const W = size.w, H = size.h;
  const L = 40, R = W - 16, T = 44, B = H - 28;
  const xEndData = tEnd + 1000;
  const span = Math.max(30000, tEnd - t0);
  const xMax = live ? tEnd + Math.max(30000, span * 0.08) : tEnd;
  const X = (t: number) => L + ((t - t0) / (xMax - t0)) * (R - L);

  // Runtime 只在读数变了的时候才推给界面（没变就不推）。刚开始运行时，开始之后可能一个新点都没有，只有一个点也画不成线——
  // 原来这时候是空的，过一会儿读数变了才冒出曲线。现在：开始前最后一个读数接到开始那一刻（开始以后一直没变过、
  // 历史里也没取到更早的点时，就是现在这个值）；最后一个读数接到现在。设备在线、读数是好的才接；断了就停在最后一个点，不往后画。
  const series = shown.map((tg) => {
    const all = hist[tg.tag] ?? [];
    const inside = all.filter((p) => p.t >= t0 && p.t <= xEndData);
    const before = [...all].reverse().find((p) => p.t < t0);
    const cur = tags[tg.tag];
    const curOk = !!cur && (cur.quality === "Good" || cur.quality === "Simulated") && typeof cur.value === "number";
    const pts: Pt[] = before && (!inside.length || inside[0].t > t0) ? [{ t: t0, v: before.v }, ...inside]
      : !inside.length && curOk && new Date(cur!.timestamp).getTime() <= tEnd ? [{ t: t0, v: cur!.value as number }] : inside;
    const last = pts[pts.length - 1];
    if (live && !lost && last && last.v != null && curOk && tEnd > last.t) pts.push({ t: tEnd, v: cur!.value as number });
    return { tag: tg, color: COLORS[deviceTags.indexOf(tg) % COLORS.length], pts };
  });
  const vals = series.flatMap((s) => s.pts.map((p) => p.v)).filter((v): v is number => v != null);
  let lo = vals.length ? Math.min(...vals) : 0, hi = vals.length ? Math.max(...vals) : 1;
  if (hi - lo < 1e-9) { lo -= 1; hi += 1; }
  const step = niceStep(hi - lo, 4);
  lo = Math.floor(lo / step) * step;
  hi = Math.ceil(hi / step) * step;
  const Y = (v: number) => B - ((v - lo) / (hi - lo)) * (B - T);
  const yTicks: number[] = [];
  for (let v = lo; v <= hi + step / 2; v += step) yTicks.push(v);
  const yDigits = step >= 1 ? 0 : step >= 0.1 ? 1 : 2;

  const xStep = X_STEPS.find((s) => (xMax - t0) / s <= 6) ?? 14400000;
  const xTicks: number[] = [];
  for (let t = Math.ceil(t0 / xStep) * xStep; t <= xMax; t += xStep) xTicks.push(t);

  // 顶层每一步的时间段：上一步结束 = 下一步开始（顶层是一步一步往下走的）
  const bands: { x0: number; x1: number; label: string; tone: "done" | "now" | "paused" | "failed" }[] = [];
  if (run) {
    let start = new Date(run.startedAt).getTime();
    for (const n of flow.nodes) {
      const look = stepLook(n.nodeId, ctx);
      const ev = ctx.nodes[n.nodeId];
      if (look === "pending" || look === "skipped") continue;
      const active = look === "running" || look === "paused" || look === "retrying";
      const end = active ? (run.endedAt ? tEnd : now) : ev && ev.status !== "Running" ? new Date(ev.at).getTime() : null;
      if (end == null) break;
      bands.push({ x0: X(start), x1: X(end), label: n.displayName, tone: look === "failed" ? "failed" : look === "paused" ? "paused" : active ? "now" : "done" });
      start = end;
    }
  }
  // 停过的几段（正在停的画到现在）：曲线底下一块淡琥珀色
  const stops = (run?.pauses ?? []).map((p) => {
    const a = Math.max(L, X(Math.max(t0, new Date(p.from).getTime())));
    const b = Math.min(R, X(p.to ? new Date(p.to).getTime() : tEnd));
    return { p, a, b };
  }).filter((s) => s.b - s.a >= 1);
  const BAND = {
    done: ["#E8EAEE", "#4B5160", "500"], now: ["#16181D", "#fff", "600"], paused: ["#FAEEDA", "#BA7517", "600"], failed: ["#FCEBEB", "#C42626", "600"],
  } as const;

  const nowX = X(tEnd);

  return (
    <section className="card" style={css("flex: 1; min-height: 0; display: flex; flex-direction: column")}>
      <div style={css("display: flex; align-items: center; gap: 12px")}>
        <h3 style={css("margin: 0")}>{tt("曲线")}</h3>
        <div style={css("display: flex; align-items: center; gap: 16px; font-size: 12px; color: var(--text-2); margin-left: 8px; flex-wrap: wrap; min-width: 0")}>
          {series.map((s) => {
            const look = tagLook(tags[s.tag.tag] ?? s.tag, lost);
            return (
              <span key={s.tag.tag} style={css("display: inline-flex; align-items: center; gap: 6px; white-space: nowrap")}>
                <span style={css(`width: 16px; height: 0; border-top: 2px solid ${s.color}`)}></span>
                {s.tag.displayName}{" "}
                <b className="mono" style={{ color: look.color }}>{look.text}</b>
                {" " + s.tag.unit}
                {look.note && look.note !== "模拟" ? <span style={css("color: var(--amber)")}>{look.note}</span> : null}
              </span>
            );
          })}
        </div>
        <span style={css("flex: 1")}></span>
        {group && group.units.length > 1 ? (
          <div className="seg" style={css("font-size: 12px")}>
            {group.units.map((u) => (
              <button key={u} type="button" className={u === unit ? "on" : undefined} onClick={() => setUnitSel(u)}>{u}</button>
            ))}
          </div>
        ) : null}
        {groups.length > 1 ? (
          <div className="seg" style={css("font-size: 12px")}>
            {groups.map((g) => (
              <button key={g.device.id} type="button" className={g === group ? "on" : undefined}
                style={g === group ? css("background: var(--text); color: #fff; box-shadow: none") : undefined}
                onClick={() => { setSel(g.device.id); setUnitSel(null); }}>{g.device.name}</button>
            ))}
          </div>
        ) : null}
      </div>
      {fallback && groups.length ? (
        <div className="muted" style={css("font-size: 11.5px; margin-top: 4px")}>{tt("这个流程用到的设备没有能画曲线的读数，下面是工作站上其他设备的")}</div>
      ) : null}
      <div ref={box} style={css("flex: 1; min-height: 0; margin-top: 6px; position: relative")}>
        {!group ? (
          <div className="muted" style={css("position: absolute; inset: 0; display: flex; align-items: center; justify-content: center; font-size: 12.5px")}>{tt("没有能画曲线的读数")}</div>
        ) : (
          <svg width={W} height={H} viewBox={`0 0 ${W} ${H}`} aria-hidden="true" style={css("display: block; position: absolute; left: 0; top: 0")}>
            {yTicks.map((v) => (
              <g key={v}>
                <line x1={L} y1={Y(v)} x2={R} y2={Y(v)} stroke="#EEF0F3" />
                <text x={L - 8} y={Y(v) + 3.5} textAnchor="end" fontSize="10.5" fill="#9AA1AC" fontFamily="JetBrains Mono, monospace">{num(v, yDigits)}</text>
              </g>
            ))}
            {bands.map((b, i) => {
              const w = Math.max(2, b.x1 - b.x0 - 2);
              const [fill, color, weight] = BAND[b.tone];
              const fits = textWidth(b.label, 11) + 10 <= w;
              return (
                <g key={i}>
                  <rect x={b.x0 + 1} y="10" width={w} height="20" rx="5" fill={fill}><title>{b.label}</title></rect>
                  {fits ? <text x={b.x0 + 1 + w / 2} y="24" textAnchor="middle" fontSize="11" fill={color} fontWeight={weight}>{b.label}</text> : null}
                  {b.tone !== "now" && b.tone !== "paused" ? <line x1={b.x1} y1={T} x2={b.x1} y2={B} stroke="#E2E4E9" strokeDasharray="2 3" /> : null}
                </g>
              );
            })}
            {stops.map(({ p, a, b }, i) => (
              <g key={"p" + i}>
                <rect x={a} y={T} width={Math.max(1.5, b - a)} height={B - T} fill="#FAEEDA" opacity={0.75}>
                  <title>{tt(`暂停 ${clock(p.from, true)} – ${p.to ? clock(p.to, true) : "现在"}${p.manual ? ` · ${p.by ?? ""}` : " · 出错自动停下"}${p.reason ? ` · ${p.reason}` : ""}`)}</title>
                </rect>
                {b - a > 28 ? <text x={(a + b) / 2} y={T + 12} textAnchor="middle" fontSize="10.5" fill="#BA7517" fontWeight="600">{tt("暂停")}</text> : null}
              </g>
            ))}
            {live ? <rect x={nowX} y={T} width={Math.max(0, R - nowX)} height={B - T} fill="#F7F8FA" /> : null}
            {series.map((s) => {
              const parts: string[][] = [[]];
              for (const p of s.pts) {
                if (p.v == null) { if (parts[parts.length - 1].length) parts.push([]); continue; }
                parts[parts.length - 1].push(`${X(p.t).toFixed(1)},${Y(p.v).toFixed(1)}`);
              }
              return parts.filter((p) => p.length).map((p, i) => (
                <polyline key={s.tag.tag + i} points={p.join(" ")} fill="none" stroke={s.color} strokeWidth={s === series[0] ? 2 : 1.6} strokeLinejoin="round" />
              ));
            })}
            {live && run ? (
              <>
                <line x1={nowX} y1={T} x2={nowX} y2={B} stroke="#16181D" strokeWidth="1.5" />
                <rect x={nowX - 30} y={B + 6} width="60" height="17" rx="4" fill="#16181D" />
                <text x={nowX} y={B + 18} textAnchor="middle" fontSize="10.5" fill="#fff" fontFamily="JetBrains Mono, monospace">{clock(new Date(tEnd).toISOString(), true)}</text>
              </>
            ) : null}
            {xTicks.filter((t) => !(live && run && Math.abs(X(t) - nowX) < 50)).map((t) => (
              <text key={t} x={X(t)} y={B + 20} textAnchor="middle" fontSize="10.5" fill="#9AA1AC" fontFamily="JetBrains Mono, monospace">{clock(new Date(t).toISOString(), xStep < 60000)}</text>
            ))}
            {vals.length === 0 ? (
              <text x={(L + R) / 2} y={(T + B) / 2} textAnchor="middle" fontSize="12" fill="#9AA1AC">{loadErr ? tt("读不到历史：") + loadErr : tt("这段时间还没有数据")}</text>
            ) : null}
          </svg>
        )}
      </div>
      <div style={css("display: flex; align-items: center; gap: 18px; font-size: 12px; color: var(--text-2); padding-top: 6px")}>
        <span className="muted" style={css("font-size: 11.5px")}>{run ? tt("从这次运行开始到现在") : tt("最近 30 分钟")}</span>
        <span style={css("flex: 1")}></span>
        <button type="button" className="link" style={css(run ? "color: var(--text)" : "color: var(--text); opacity: .45; cursor: default")} disabled={!run}
          title={run ? tt("去历史实验看这次运行") : tt("还没有运行")} onClick={() => run && goHistory(run.runId)}>
          <span className="ms" aria-hidden="true" style={css("font-size: 15px;")}>{"description"}</span>
          {tt("这次运行的记录")}
        </button>
      </div>
    </section>
  );
}
