import { useCallback, useEffect, useMemo, useState } from "react";
import { api } from "../../api/rest";
import { css } from "../../design/css";
import { t as tt } from "../../i18n";
import { deviceIcon, deviceImage } from "../../app/deviceImages";
import { whenAt } from "../../app/format";
import { props, str, timeLimitOf, waitMode, type EditNode } from "../../flow/archive";
import { condAll, holdText, humanSeconds, loopText, nodeId, parallelText, summary, symbolOf, title, usedDevices, type Ctx, type Sym } from "./model";
import { DeviceDot, StepSym } from "./ui";

/**
 * 时间线视图（画板 Helm-FlowTime）：每台用到的设备一行，最下面「电脑 · 逻辑和通用」一行，横轴是时间。
 * 要一段时间的步骤画成一条（长度按估计的时长），立刻做完的画成一个圆；有条件才做的用虚线；等条件的后面拖一条虚线到「最多会等到」。
 * 时长怎么估：这个项目上次做完的那次运行里每一步实际用了多久；没跑过的，固定等待按写的，设备命令算 30 s，等条件、等样品到位算 5 min（和排程页粗估的办法一样）。
 * 这个视图只看、只选（点一步右边照常改）；加步骤、放进某一支里回到泳道 / 列表做。
 */

const COMPUTER = "__computer";
const LABEL_W = 170;      // 左边设备名那一列
const RIGHT = 44;
const LEVEL_H = 62;       // 一层步骤的高
const BRACKET_H = 26;     // 一层括号的高
const BOX_MIN = 64;       // 画成一条至少这么宽，不够就画成圆
const MAX_PASSES = 6;     // 重复最多展开几遍，再多的并成一条

type Hist = { runId: string; at: string; simulation: boolean; sec: Map<string, number> };
type Est = { sec: number; max: number | null; from: "history" | "flow" | "rough" };
type Item = { key: string; id: string; row: string; t0: number; t1: number; max: number | null; title: string; sub: string; cond: boolean; sym: Sym | null; from: Est["from"] };
type Bracket = { key: string; id: string; t0: number; t1: number; label: string; cond: boolean; light: boolean };

const UNIT_SEC: Record<string, number> = { Milliseconds: 0.001, Seconds: 1, Minutes: 60, Hours: 3600 };

function estimate(n: EditNode, hist: Hist | null): Est {
  const limit = timeLimitOf(n);
  // 「最多做多久」、等条件的「最多等」比估的还短：估的不能比它长
  const cap = (e: Est): Est => {
    const max = limit != null ? (e.max != null ? Math.min(e.max, limit) : limit) : e.max;
    return max != null && e.sec > max ? { ...e, sec: max, max } : { ...e, max };
  };
  const p = props(n);
  const h = hist?.sec.get(nodeId(n));
  if (n.kind === "wait") {
    const mode = waitMode(n);
    if (mode === "Condition") {
      const max = p.IsInfiniteTimeout === true ? null : Number(p.TimeoutSeconds ?? 30) || 0;
      return cap({ sec: h ?? 300, max, from: h != null ? "history" : "rough" });
    }
    const v = Number(str(p.WaitTime, "5"));
    const written = Number.isFinite(v) ? v * (UNIT_SEC[str(p.TimeUnit, "Seconds")] ?? 1) : null;
    if (mode === "Fixed" && written != null) return cap({ sec: written, max: null, from: "flow" });
    return cap({ sec: h ?? written ?? 300, max: null, from: h != null ? "history" : written != null ? "flow" : "rough" });
  }
  if (h != null) return cap({ sec: h, max: null, from: "history" });
  if (n.kind === "device") return cap({ sec: 30, max: null, from: "rough" });
  if (n.kind === "sample" && str(p.SampleAction) === "wait") {
    const mw = Number(str(p.MaxWaitMinutes)) || 0;
    return cap({ sec: 300, max: mw > 0 ? mw * 60 : null, from: "rough" });
  }
  return { sec: 0, max: null, from: "flow" };
}

function passesOf(n: EditNode): { count: number; guessed: boolean } {
  const p = props(n);
  const type = str(p.LoopType, "FixedCount");
  if (type === "Table") {
    const t = (p.Table ?? {}) as Record<string, unknown>;
    return { count: Math.max(1, Array.isArray(t.Rows) ? t.Rows.length : 1), guessed: false };
  }
  const c = Number(str(p.LoopCount, "1"));
  if (type === "FixedCount" && Number.isInteger(c) && c > 0) return { count: c, guessed: false };
  return { count: 3, guessed: true };
}

/** 排一遍：返回每一步什么时候开始、多长，括号（重复、几路同时、条件、连着用），和结束的时间。useMax：等条件的按「最多会等到」算（算最长要多久）。 */
function schedule(nodes: EditNode[], ctx: Ctx, hist: Hist | null, useMax: boolean) {
  const items: Item[] = [];
  const brackets: Bracket[] = [];
  let froms = { history: 0, flow: 0, rough: 0 };
  const text = (n: EditNode) => summary(ctx, n).map((x) => x.text).join(" ");
  const run = (list: EditNode[], t: number, cond: boolean, tag: string): number => {
    for (const n of list) {
      const id = nodeId(n);
      const key = `${id}${tag}`;
      const p = props(n);
      switch (n.kind) {
        case "if": {
          const t0 = t;
          let end = t;
          n.slots.forEach((s) => { end = Math.max(end, run(s.nodes, t0, true, tag)); });
          const c = condAll(ctx, n, str(p.LeftOperand), str(p.Operator), str(p.RightOperand));
          brackets.push({ key, id, t0, t1: end, label: n.slots[1]?.nodes.length ? `${c}：是、否各走一支` : `${c} 才做`, cond, light: false });
          t = end;
          break;
        }
        case "parallel": {
          const t0 = t;
          const ends = n.slots.filter((s) => s.nodes.length).map((s) => run(s.nodes, t0, cond, tag));
          const w = str(p.WaitStrategy, "WaitAll");
          const end = !ends.length || w === "NoWait" ? t0 : w === "WaitAny" ? Math.min(...ends) : Math.max(...ends);
          brackets.push({ key, id, t0, t1: Math.max(t0, ...ends), label: `${title(n)} · ${parallelText(n)}`, cond, light: false });
          t = end;
          break;
        }
        case "hold": {
          const t0 = t;
          t = run(n.slots[0]?.nodes ?? [], t, cond, tag);
          brackets.push({ key, id, t0, t1: t, label: `连着用 · ${holdText(ctx, n)}`, cond, light: false });
          break;
        }
        case "loop": {
          const t0 = t;
          const { count, guessed } = passesOf(n);
          const gap = (Number(p.WaitTime ?? 0) || 0) / 1000;
          const body = n.slots[0]?.nodes ?? [];
          const shown = count > MAX_PASSES ? 3 : count;
          let one = 0;
          for (let k = 1; k <= shown; k++) {
            const s = t;
            t = run(body, t, cond, `${tag}#${k}`);
            one = t - s;
            if (count > 1) brackets.push({ key: `${key}#${k}`, id, t0: s, t1: t, label: `第 ${k} 遍`, cond, light: true });
            if (k < count) t += gap;
          }
          if (count > shown) {
            const rest = count - shown;
            const len = rest * one + (rest - 1) * gap;
            items.push({ key: `${key}#rest`, id, row: COMPUTER, t0: t, t1: t + len, max: null, title: `还有 ${rest} 遍`, sub: `每遍约 ${humanSeconds(Math.round(one))}`, cond, sym: null, from: "flow" });
            t += len;
          }
          brackets.push({ key, id, t0, t1: t, label: `重复 ${loopText(ctx, n)}${guessed ? " · 按 3 遍估" : ""}`, cond, light: false });
          break;
        }
        default: {
          const e = estimate(n, hist);
          froms = { ...froms, [e.from]: froms[e.from] + 1 };
          const len = useMax && e.max != null ? Math.max(e.sec, e.max) : e.sec;
          const row = n.kind === "device" && str(n.raw.BoundDeviceId) ? str(n.raw.BoundDeviceId) : COMPUTER;
          const dur = len > 0 ? `约 ${humanSeconds(Math.round(len))}${e.max != null && e.max > e.sec ? ` · 最多 ${humanSeconds(e.max)}` : ""}` : "";
          items.push({ key, id, row, t0: t, t1: t + len, max: e.max != null && e.max > e.sec ? t + e.max : null, title: title(n), sub: dur || text(n), cond, sym: symbolOf(n), from: e.from });
          t += len;
        }
      }
    }
    return t;
  };
  const end = run(nodes, 0, false, "");
  return { items, brackets, end, froms };
}

/** 圆底下第二行最多写这么长 */
function short(s: string): string {
  return s.length > 22 ? s.slice(0, 21) + "…" : s;
}

function textWidth(s: string, px: number): number {
  let w = 0;
  for (const ch of s) w += ch.charCodeAt(0) > 255 ? px : px * 0.58;
  return w;
}

/** 一行里不重叠地排：返回每个放在第几层、一共几层。 */
function pack<T>(list: T[], extent: (x: T) => [number, number]): { level: Map<T, number>; levels: number } {
  const ends: number[] = [];
  const level = new Map<T, number>();
  [...list].sort((a, b) => extent(a)[0] - extent(b)[0] || extent(b)[1] - extent(a)[1]).forEach((x) => {
    const [x0, x1] = extent(x);
    let k = ends.findIndex((e) => e + 6 <= x0);
    if (k < 0) { k = ends.length; ends.push(x1); } else ends[k] = x1;
    level.set(x, k);
  });
  return { level, levels: ends.length };
}

function ticksFor(totalSec: number): { step: number; unit: "s" | "min" | "h" } {
  const steps = [10, 30, 60, 120, 300, 600, 900, 1800, 3600, 7200, 14400, 28800, 86400];
  // 再长（十天以上）按整天放大，刻度不超过十来个
  const step = steps.find((s) => totalSec / s <= 9) ?? Math.ceil(totalSec / 9 / 86400) * 86400;
  return { step, unit: step < 60 ? "s" : totalSec > 5 * 3600 ? "h" : "min" };
}

export function TimeView({ ctx, projectId, selected, onSelect, onTotal }: {
  ctx: Ctx; projectId: string; selected: string | null; onSelect: (id: string) => void; onTotal?: (text: string) => void;
}) {
  const [w, setW] = useState(980);
  const ref = useCallback((el: HTMLDivElement | null) => {
    if (!el) return;
    const ro = new ResizeObserver(() => setW(Math.max(760, el.clientWidth - 8)));
    ro.observe(el);
    setW(Math.max(760, el.clientWidth - 8));
  }, []);

  // 这个项目上次做完的那次：每一步实际用了多久（一步做了好几遍的取平均）
  const [hist, setHist] = useState<Hist | null>(null);
  const [histWhy, setHistWhy] = useState<string | null>(null);
  useEffect(() => {
    let live = true;
    (async () => {
      try {
        const page = await api.experiments({ state: "Completed", projectId, limit: 20 });
        const mine = page.items.filter((e) => e.projectId === projectId).sort((a, b) => Date.parse(b.startedAt) - Date.parse(a.startedAt));
        const last = mine.find((e) => !e.simulation) ?? mine[0];
        if (!last) { if (live) { setHist(null); setHistWhy("这个项目还没有做完的运行"); } return; }
        const nodes = await api.runNodes(last.runId);
        const sum = new Map<string, { ms: number; n: number }>();
        for (const r of nodes) {
          if (r.status !== "Succeeded" || r.durationMs == null) continue;
          const s = sum.get(r.nodeId) ?? { ms: 0, n: 0 };
          sum.set(r.nodeId, { ms: s.ms + r.durationMs, n: s.n + 1 });
        }
        if (live) { setHist({ runId: last.runId, at: last.startedAt, simulation: last.simulation, sec: new Map([...sum].map(([k, v]) => [k, v.ms / v.n / 1000])) }); setHistWhy(null); }
      } catch (e) {
        if (live) { setHist(null); setHistWhy(`读不到运行记录（${(e as Error).message}）`); }
      }
    })();
    return () => { live = false; };
  }, [projectId]);

  const plan = useMemo(() => schedule(ctx.nodes, ctx, hist, false), [ctx, hist]);
  const longest = useMemo(() => schedule(ctx.nodes, ctx, hist, true).end, [ctx, hist]);
  const span = Math.min(Math.max(plan.end, ...plan.items.map((i) => i.max ?? i.t1), ...plan.brackets.map((b) => b.t1), 60), 3650 * 86400);
  const pps = (w - LABEL_W - RIGHT) / span;
  const X = (t: number) => LABEL_W + t * pps;

  const total = `按每一步估计的时长排 · 约 ${humanSeconds(Math.round(plan.end))}${longest > plan.end + 1 ? `，最长约 ${humanSeconds(Math.round(longest))}` : ""}`;
  useEffect(() => { onTotal?.(total); }, [total, onTotal]);

  const rows = [...usedDevices(ctx), COMPUTER];
  const isBox = (i: Item) => (i.t1 - i.t0) * pps >= BOX_MIN;
  const extent = (i: Item): [number, number] => {
    const x = X(i.t0);
    if (isBox(i)) return [x, Math.max(X(i.t1), i.max != null ? X(i.max) : 0)];
    const lw = Math.max(26, textWidth(i.title, 11), textWidth(short(i.sub), 10.5)) + 6;
    return [x + 13 - lw / 2, x + 13 + lw / 2];
  };
  const bExtent = (b: Bracket): [number, number] => [X(b.t0), Math.max(X(b.t1), X(b.t0) + textWidth(b.label, 11) + 10)];
  const bPack = pack(plan.brackets, bExtent);
  let y = 30;
  const layout = rows.map((row) => {
    const list = plan.items.filter((i) => i.row === row);
    const p = pack(list, extent);
    const band = row === COMPUTER ? bPack.levels * BRACKET_H : 0;
    const top = y;
    const height = 18 + band + Math.max(1, p.levels) * LEVEL_H;
    y += height;
    return { row, list, level: p.level, top, band, height };
  });
  const H = y + 6;
  const { step, unit } = ticksFor(span);
  const tickLabel = (s: number) => (unit === "s" ? String(s) : unit === "min" ? String(Math.round((s / 60) * 10) / 10) : String(Math.round((s / 3600) * 10) / 10));

  return (
    <div ref={ref} style={css("flex: 1; min-height: 0; overflow: auto; display: flex; flex-direction: column")}>
      <div style={{ ...css("position: relative; margin-top: 4px; flex: none"), width: w, height: H }}>
        {/* 时间刻度 */}
        {Array.from({ length: Math.floor(span / step) + 1 }, (_, k) => k * step).map((s) => (
          <div key={s}>
            <div className="mono" style={css(`position: absolute; left: ${X(s) - 20}px; top: 8px; width: 40px; text-align: center; font-size: 10.5px; color: var(--faint)`)}>{tickLabel(s)}</div>
            <div style={css(`position: absolute; left: ${X(s)}px; top: 28px; width: 0; height: ${H - 34}px; border-left: 1px dashed ${s === 0 ? "#C9CDD3" : "#E2E4E9"}`)}></div>
          </div>
        ))}
        <div style={css(`position: absolute; left: ${w - RIGHT + 10}px; top: 8px; font-size: 10.5px; color: var(--faint)`)}>{unit}</div>
        {/* 结束 */}
        <div style={css(`position: absolute; left: ${X(plan.end)}px; top: 28px; width: 0; height: ${H - 34}px; border-left: 1.5px solid #16181D`)}></div>

        {layout.map(({ row, list, level, top, band, height }) => {
          const dev = row === COMPUTER ? null : ctx.deviceById.get(row) ?? null;
          return (
            <div key={row}>
              <div style={css(`position: absolute; left: 0; top: ${top}px; width: ${w - RIGHT + 14}px; height: ${height}px; border-top: 1px solid var(--line-soft)`)}></div>
              <div style={css(`position: absolute; left: 4px; top: ${top + height / 2 - 14}px; display: flex; align-items: center; gap: 8px; font-size: 12.5px; font-weight: 600; width: ${LABEL_W - 16}px`)}>
                {row === COMPUTER ? (
                  <span style={css("width: 28px; height: 28px; border-radius: 50%; background: var(--ind); display: inline-flex; align-items: center; justify-content: center; flex: none")}>
                    <span className="ms" aria-hidden="true" style={css("font-size: 14.0px; color: #fff;")}>{"memory"}</span>
                  </span>
                ) : <DeviceDot image={dev ? deviceImage(dev.type) : null} icon={deviceIcon(dev?.category)} size={28} />}
                <span style={css("min-width: 0; overflow: hidden; text-overflow: ellipsis; white-space: nowrap")}>{row === COMPUTER ? tt("电脑 · 逻辑和通用") : dev?.name ?? row}</span>
              </div>
              {row === COMPUTER ? plan.brackets.map((b) => {
                const k = bPack.level.get(b) ?? 0;
                const by = top + 8 + k * BRACKET_H;
                const on = selected === b.id && !b.light;
                const line = b.cond ? "dashed" : "solid";
                const color = b.light ? "#9AA1AC" : "#16181D";
                return (
                  <button key={b.key} type="button" onClick={() => onSelect(b.id)} title={tt(`${ctx.numbers.get(b.id) ? `第 ${ctx.numbers.get(b.id)} 步 · ` : ""}${b.label}`)}
                    style={css(`position: absolute; left: ${X(b.t0)}px; top: ${by}px; width: ${Math.max(10, bExtent(b)[1] - X(b.t0))}px; height: ${BRACKET_H - 2}px; text-align: left; padding: 0`)}>
                    <span style={css(`display: block; font-size: 11px; font-weight: ${b.light ? 500 : 600}; white-space: nowrap; color: ${b.light ? "var(--muted)" : "var(--text)"}; line-height: 14px; ${on ? "text-decoration: underline" : ""}`)}>{tt(b.label)}</span>
                    <span style={css(`display: block; width: ${Math.max(8, X(b.t1) - X(b.t0))}px; height: 8px; border: 1.5px ${line} ${color}; border-bottom: 0; border-radius: 4px 4px 0 0; box-sizing: border-box`)}></span>
                  </button>
                );
              }) : null}
              {list.map((i) => {
                const x = X(i.t0);
                const iy = top + 14 + band + (level.get(i) ?? 0) * LEVEL_H;
                const on = selected === i.id;
                const tip = `${ctx.numbers.get(i.id) ? `第 ${ctx.numbers.get(i.id)} 步 · ` : ""}${i.title}${i.sub ? ` · ${i.sub}` : ""}${i.from === "history" ? " · 按上次运行" : i.from === "rough" ? " · 粗估" : ""}${i.cond ? " · 有条件，不一定做" : ""}`;
                if (isBox(i)) {
                  const bw = X(i.t1) - x;
                  const ring = on ? "inset 0 0 0 2px #3B33A6, 0 0 0 4px rgba(59,51,166,.14)" : i.cond ? "none" : "inset 0 0 0 1px #C9CDD3";
                  return (
                    <div key={i.key}>
                      <button type="button" onClick={() => onSelect(i.id)} title={tt(tip)}
                        style={css(`position: absolute; left: ${x}px; top: ${iy}px; width: ${bw}px; height: 44px; border-radius: 10px; background: #fff; box-shadow: ${ring}; ${i.cond && !on ? "border: 1px dashed #9AA1AC;" : ""} padding: 5px 10px; overflow: hidden; box-sizing: border-box; text-align: left`)}>
                        <div style={css("font-size: 12px; font-weight: 600; color: var(--text); white-space: nowrap")}>{i.title}</div>
                        <div className="mono" style={css("font-size: 10.5px; color: var(--muted); white-space: nowrap")}>{tt(i.sub)}</div>
                      </button>
                      {i.max != null ? (
                        <>
                          <div style={css(`position: absolute; left: ${x + bw + 3}px; top: ${iy + 22}px; width: ${Math.max(0, X(i.max) - x - bw - 3)}px; border-top: 1px dashed #B9C0CA`)}></div>
                          <div style={css(`position: absolute; left: ${X(i.max)}px; top: ${iy + 16}px; height: 12px; border-left: 1.5px solid #B9C0CA`)}></div>
                        </>
                      ) : null}
                    </div>
                  );
                }
                return (
                  <button key={i.key} type="button" onClick={() => onSelect(i.id)} title={tt(tip)} style={css(`position: absolute; left: ${x}px; top: ${iy}px; width: 26px; height: 26px; padding: 0; overflow: visible`)}>
                    {i.sym ? (
                      <span style={css(`width: 26px; height: 26px; border-radius: 50%; background: #fff; ${i.cond && !on ? "border: 1.5px dashed #9AA1AC; box-sizing: border-box;" : `box-shadow: inset 0 0 0 ${on ? "2px #16181D, 0 0 0 4px rgba(22,24,29,.08)" : "1.5px #DADDE3"};`} display: inline-flex; align-items: center; justify-content: center; flex: none`)}>
                        <span className="ms" aria-hidden="true" style={css("font-size: 13.0px; color: var(--ind);")}>{i.sym.icon}</span>
                      </span>
                    ) : <StepSym sym={{ shape: "logic", icon: "repeat" }} size={26} selected={on} />}
                    <div style={css(`position: absolute; left: 50%; top: 30px; transform: translateX(-50%); font-size: 11px; color: var(--text-2); white-space: nowrap; text-align: center; line-height: 1.3; ${on ? "font-weight: 600; color: var(--text);" : ""}`)}>
                      {i.title}
                      {i.sub ? <><br /><span className="mono" style={css("color: var(--muted); font-size: 10.5px")}>{tt(short(i.sub))}</span></> : null}
                    </div>
                    {i.max != null ? <div style={css(`position: absolute; left: 28px; top: 13px; width: ${Math.max(0, X(i.max) - x - 28)}px; border-top: 1px dashed #B9C0CA`)}></div> : null}
                  </button>
                );
              })}
            </div>
          );
        })}
        <div style={css(`position: absolute; left: ${Math.min(X(plan.end) + 6, w - 150)}px; top: ${H - 22}px; font-size: 11px; font-weight: 600; white-space: nowrap; background: #fff; padding: 0 4px`)}>{tt(`结束 · 约 ${humanSeconds(Math.round(plan.end))}`)}</div>
      </div>
      <span style={css("flex: 1")}></span>
      {/* 图例和时长怎么来的 */}
      <div style={css("display: flex; flex-wrap: wrap; align-items: center; gap: 6px 18px; font-size: 11.5px; color: var(--muted); padding: 10px 4px 12px; border-top: 1px solid var(--line-soft); flex: none")}>
        <span style={css("display: inline-flex; align-items: center; gap: 6px")}><span style={css("width: 26px; height: 12px; border-radius: 4px; box-shadow: inset 0 0 0 1px #C9CDD3; background: #fff")}></span>{tt("要一段时间的步骤，长度按估计的时长")}</span>
        <span style={css("display: inline-flex; align-items: center; gap: 6px")}>
          <span style={css("width: 16px; height: 16px; border-radius: 50%; box-shadow: inset 0 0 0 1.5px #DADDE3; display: inline-flex; align-items: center; justify-content: center")}><span className="ms" aria-hidden="true" style={css("font-size: 10px; color: #16181D")}>{"bolt"}</span></span>
          {tt("立刻做完、或者很短的步骤")}
        </span>
        <span style={css("display: inline-flex; align-items: center; gap: 6px")}><span style={css("width: 26px; height: 12px; border-radius: 4px; border: 1px dashed #9AA1AC; box-sizing: border-box")}></span>{tt("有条件，不一定做")}</span>
        <span style={css("display: inline-flex; align-items: center; gap: 6px")}><span style={css("width: 26px; border-top: 1px dashed #B9C0CA")}></span>{tt("最多会等到")}</span>
        <span style={css("flex: 1")}></span>
        <span title={tt("没跑过的步骤：固定的等待按写的，设备命令算 30 s，等条件、等样品到位算 5 min（和排程页粗估的办法一样）")}>
          {tt(hist
            ? `时长：${plan.froms.history} 步按上次做完的运行（${whenAt(hist.at)}${hist.simulation ? "，模拟" : ""}）实际用的${plan.froms.rough ? `，${plan.froms.rough} 步没跑过是粗估` : ""}`
            : `时长：${histWhy ?? "在读运行记录…"}；等待按写的，设备命令算 30 s，等条件的算 5 min（粗估）`)}
        </span>
      </div>
    </div>
  );
}
