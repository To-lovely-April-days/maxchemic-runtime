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

/** 读数表的列：线 · 读数 · 现在 · 单位 · 每分钟 · 眼睛 */
const RCOLS = "grid-template-columns: 14px minmax(0,1fr) 80px minmax(64px,auto) 70px 24px";

const X_STEPS = [5, 10, 15, 30, 60, 120, 300, 600, 900, 1800, 3600, 7200].map((s) => s * 1000);

export function Curves({ flow, ctx, now }: { flow: FlowDefinition; ctx: StepCtx; now: number }) {
  const devices = useLive((s) => s.devices);
  const tags = useLive((s) => s.tags);
  const lost = useRuntimeLost();
  const { groups, fallback } = useMemo(() => groupsOf(devices, flow), [devices, flow]);
  useTagSubscription(groups.map((g) => g.device.id));

  const [sel, setSel] = useState<string | null>(null);
  const [unitSel, setUnitSel] = useState<string | null>(null);
  // 读数表里点眼睛关掉的线（按 tag）
  const [hidden, setHidden] = useState<Set<string>>(() => new Set());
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
  const span = Math.max(30000, tEnd - t0);
  const xMax = live ? tEnd + Math.max(30000, span * 0.08) : tEnd;
  const X = (t: number) => L + ((t - t0) / (xMax - t0)) * (R - L);

  const shownSeries = shown.map((tg) => ({ tag: tg, color: COLORS[deviceTags.indexOf(tg) % COLORS.length], pts: (hist[tg.tag] ?? []).filter((p) => p.t >= t0) }));
  const series = shownSeries.filter((x) => !hidden.has(x.tag.tag));
  // 每分钟变多少：最近 60 s 里第一个点和最后一个点
  const perMin = (tag: string): number | null => {
    const pts = (hist[tag] ?? []).filter((p) => p.v != null && p.t >= tEnd - 60000);
    if (pts.length < 2) return null;
    const a = pts[0], b = pts[pts.length - 1];
    const dt = (b.t - a.t) / 60000;
    return dt > 0.1 ? (b.v! - a.v!) / dt : null;
  };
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
      <div style={css("display: flex; align-items: center; gap: 8px 12px; flex-wrap: wrap")}>
        <h3 style={css("margin: 0; white-space: nowrap")}>{tt("曲线")}</h3>
        <span className="muted mono" style={css("font-size: 12px; white-space: nowrap")}>{`${clock(new Date(t0).toISOString())} – ${run?.endedAt ? clock(run.endedAt) : tt("现在")}`}</span>
        <span style={css("flex: 1")}></span>
        {group && group.units.length > 1 ? (
          <div className="seg" style={css("font-size: 12px")}>
            {group.units.map((u) => (
              <button key={u} type="button" className={u === unit ? "on" : undefined} onClick={() => setUnitSel(u)}>{u}</button>
            ))}
          </div>
        ) : null}
        {groups.length > 2 ? (
          <label className="pv" style={css("height: 30px; font-size: 12.5px; gap: 6px; padding: 0 10px; max-width: 220px")}>
            <span className="ms line" aria-hidden="true" style={css("font-size: 16px; color: var(--muted)")}>{"precision_manufacturing"}</span>
            <select aria-label={tt("看哪台设备")} value={group?.device.id ?? ""} onChange={(e) => { setSel(e.target.value); setUnitSel(null); }}
              style={css("border: 0; outline: none; background: none; font: inherit; color: inherit; min-width: 0; cursor: pointer")}>
              {groups.map((g) => <option key={g.device.id} value={g.device.id}>{g.device.name}</option>)}
            </select>
          </label>
        ) : groups.length > 1 ? (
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
      <div ref={box} style={css("flex: 1; min-height: 150px; margin-top: 6px; position: relative")}>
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
            <line x1={L} y1={T} x2={L} y2={B} stroke="#9AA1AC" />
            <line x1={L} y1={B} x2={R} y2={B} stroke="#9AA1AC" />
            {unit ? <text x={L - 8} y={T - 4} textAnchor="end" fontSize="10" fill="#9AA1AC" fontFamily="JetBrains Mono, monospace">{unit}</text> : null}
            {xTicks.map((t) => <line key={"k" + t} x1={X(t)} y1={B} x2={X(t)} y2={B + 4} stroke="#9AA1AC" />)}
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
      {group ? (
        <div style={css("flex: 0 1 auto; max-height: 30%; min-height: 64px; overflow: auto; margin-top: 8px")}>
          <div style={css(`display: grid; ${RCOLS}; gap: 10px; padding: 0 8px 5px; font-size: 11.5px; color: var(--muted); border-bottom: 1px solid var(--line); white-space: nowrap`)}>
            <span></span><span>{tt("读数")}</span><span style={css("text-align: right")}>{tt("现在")}</span><span>{tt("单位")}</span><span style={css("text-align: right")}>{tt("每分钟")}</span><span></span>
          </div>
          {deviceTags.map((tg, k) => {
            const color = COLORS[k % COLORS.length];
            const here = tg.unit === unit;
            const off = !here || hidden.has(tg.tag);
            const look = tagLook(tags[tg.tag] ?? tg, lost);
            const pm = here ? perMin(tg.tag) : null;
            return (
              <div key={tg.tag} style={css(`display: grid; ${RCOLS}; gap: 10px; align-items: center; padding: 5px 8px; border-bottom: 1px solid var(--line-soft); font-size: 12.5px; ${off ? "color: var(--faint);" : ""}`)}>
                <span style={css(`width: 14px; height: 0; border-top: 2px solid ${color}; opacity: ${off ? 0.3 : 1}`)}></span>
                <span style={css("white-space: nowrap; overflow: hidden; text-overflow: ellipsis; font-weight: 600")} title={tg.tag}>{tg.displayName}</span>
                <b className="mono" style={{ ...css("text-align: right; font-weight: 700"), color: off ? undefined : look.color }}>{look.text}</b>
                <span style={css("font-size: 11.5px; color: var(--muted); white-space: nowrap; overflow: hidden; text-overflow: ellipsis")} title={look.note ?? undefined}>
                  {tg.unit}
                  {look.note && look.note !== "模拟" ? <span style={css("color: var(--amber); margin-left: 6px")}>{tt(look.note)}</span> : null}
                </span>
                <span className="mono" style={css("text-align: right; font-size: 12px; color: var(--text-2)")}>{pm == null ? "—" : `${pm >= 0 ? "+" : "−"}${num(Math.abs(pm), Math.abs(pm) >= 10 ? 1 : 2)}`}</span>
                {here ? (
                  <button type="button" title={hidden.has(tg.tag) ? tt("在曲线上显示") : tt("曲线上不显示")} aria-label={hidden.has(tg.tag) ? tt("在曲线上显示") : tt("曲线上不显示")}
                    onClick={() => setHidden((h) => { const n = new Set(h); if (n.has(tg.tag)) n.delete(tg.tag); else n.add(tg.tag); return n; })}
                    style={css("display: inline-flex; justify-content: flex-end; color: var(--muted)")}>
                    <span className="ms line" aria-hidden="true" style={css("font-size: 17px")}>{hidden.has(tg.tag) ? "visibility_off" : "visibility"}</span>
                  </button>
                ) : (
                  <button type="button" title={tt(`单位是 ${tg.unit}：点一下换到这个单位看`)} onClick={() => setUnitSel(tg.unit)}
                    style={css("display: inline-flex; justify-content: flex-end; color: var(--faint)")}>
                    <span className="ms line" aria-hidden="true" style={css("font-size: 17px")}>{"swap_horiz"}</span>
                  </button>
                )}
              </div>
            );
          })}
        </div>
      ) : null}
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
