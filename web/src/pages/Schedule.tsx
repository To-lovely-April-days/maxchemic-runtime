import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import type { FlowRunDto, ScheduleBarDto, ScheduleDto, ScheduleJobDto } from "../api/types";
import { api } from "../api/rest";
import { focusRun, useActiveRuns } from "../api/live";
import { clock, duration } from "../app/format";
import { go } from "../app/router";
import { css } from "../design/css";
import { t as tt } from "../i18n";
import { FlowTabs } from "./queue/FlowTabs";
import { COLORS } from "./history/Chart";

/**
 * 排程（#/sched，画板 Helm-Sched）：每台设备一行，在跑的和队列里排着的几点开始、几点做完、什么时候占着哪台设备。
 * Runtime 用 OR-Tools CP-SAT 算（独占不重叠、同时用不超名额、轮流用的按上次跑的时间点错开、同时最多几个、队列照顺序、等前一个做完）；
 * 只是预计：真正分设备的是 Runtime 的仲裁。过去的一段是实的，还没到的是估的（斜线）。10 s 取一次。
 */
const LW = 160;
const ROW = 50;
const MODE: Record<string, string> = { exclusive: "独占", turns: "轮流用", shared: "同时用" };
const STATE: Record<string, { text: string; color: string }> = {
  running: { text: "在跑", color: "#1D9E75" }, paused: { text: "暂停着", color: "#BA7517" }, waiting: { text: "在等设备", color: "#BA7517" },
  recovering: { text: "等人决定怎么续跑", color: "#BA7517" }, planned: { text: "排着", color: "var(--muted)" },
};

export function Schedule() {
  const [s, setS] = useState<ScheduleDto | null>(null);
  const [err, setErr] = useState<string | null>(null);
  const [span, setSpan] = useState<"6h" | "today" | "all">("all");
  // 在跑的做到第几步（进度条用）
  const active = useActiveRuns();
  useEffect(() => {
    let off = false;
    const load = () => api.schedule().then((x) => { if (!off) { setS(x); setErr(null); } }, (e: Error) => { if (!off) setErr(e.message); });
    void load();
    const t = setInterval(load, 10000);
    return () => { off = true; clearInterval(t); };
  }, []);

  // 图跟着卡片宽：图是取到数据以后才画出来的，用回调 ref 接上
  const [width, setWidth] = useState(900);
  const ro = useRef<ResizeObserver | null>(null);
  const wrap = useCallback((el: HTMLDivElement | null) => {
    ro.current?.disconnect();
    ro.current = null;
    if (!el) return;
    setWidth(Math.max(400, el.clientWidth - LW));
    ro.current = new ResizeObserver(() => setWidth(Math.max(400, el.clientWidth - LW)));
    ro.current.observe(el);
  }, []);

  const color = useMemo(() => {
    const m = new Map<string, string>();
    (s?.jobs ?? []).forEach((j, i) => m.set(j.key, j.kind === "rinse" ? "#9AA1AC" : COLORS[i % COLORS.length]));
    return m;
  }, [s]);

  const now = s ? new Date(s.now).getTime() : Date.now();
  const lastEnd = s?.jobs.length ? Math.max(...s.jobs.map((j) => new Date(j.end).getTime())) : now + 3600e3;
  // 到全部做完：从最早开始的那个（最多往前 1 h、至少往前 5 min）画到全部做完，后面留一成
  const firstStart = s?.jobs.length ? Math.min(...s.jobs.map((j) => new Date(j.start).getTime())) : now;
  // 今天：从今天 0 点到明天 0 点
  const dayStart = new Date(now); dayStart.setHours(0, 0, 0, 0);
  const t0 = span === "6h" ? now - 60 * 60e3 : span === "today" ? dayStart.getTime() : Math.max(now - 60 * 60e3, Math.min(firstStart, now - 5 * 60e3));
  const t1 = span === "6h" ? now + 5 * 3600e3 : span === "today" ? dayStart.getTime() + 24 * 3600e3 : Math.min(now + 48 * 3600e3, Math.max(now + 10 * 60e3, lastEnd + (lastEnd - t0) * 0.1));
  const x = (t: number) => ((Math.min(Math.max(t, t0), t1) - t0) / (t1 - t0)) * width;
  const ticks = useMemo(() => {
    const out: number[] = [];
    // 刻度：按跨多长选 5 min / 15 min / 1 h / 2 h / 4 h 一格
    const spanMin = (t1 - t0) / 60e3;
    const step = (spanMin > 720 ? 240 : spanMin > 360 ? 120 : spanMin > 120 ? 60 : spanMin > 40 ? 15 : 5) * 60e3;
    for (let t = Math.ceil(t0 / step) * step; t < t1; t += step) out.push(t);
    return out;
  }, [t0, t1]);

  const runs = s?.jobs.filter((j) => j.kind === "run") ?? [];
  const planned = s?.jobs.filter((j) => j.kind !== "run") ?? [];
  const waitingN = runs.filter((j) => j.state === "waiting").length;
  const upcoming = (s?.bars ?? []).filter((b) => b.kind === "turns" && !b.past && new Date(b.start).getTime() >= now - 60e3)
    .sort((a, b) => a.start.localeCompare(b.start)).slice(0, 6);
  const jobOf = (k: string) => s?.jobs.find((j) => j.key === k);
  const devName = (id: string) => s?.devices.find((d) => d.deviceId === id)?.name ?? id;

  const bar = (b: ScheduleBarDto, i: number, row: number) => {
    if (row < 0) return null;
    const c = color.get(b.jobKey) ?? "#4B5160";
    const a = new Date(b.start).getTime();
    const e = new Date(b.end).getTime();
    if (e < t0 || a > t1) return null;
    const left = x(a);
    const w = Math.max(3, x(e) - left);
    const thin = b.kind === "turns";
    const top = row * ROW + (thin ? 15 : 11);
    const h = thin ? ROW - 30 : ROW - 22;
    const j = jobOf(b.jobKey);
    const label = !thin && w > 90 ? j?.name ?? "" : "";
    const title = `${j?.name ?? ""}${b.step ? ` · ${b.step}` : ""} · ${clock(b.start)}–${clock(b.end)}${b.past ? "" : tt(" · 估的")}`;
    return (
      <div key={`${b.jobKey}-${b.deviceId}-${i}`} title={title}
        style={css(`position: absolute; left: ${left}px; top: ${top}px; width: ${w}px; height: ${h}px; border-radius: 6px; overflow: hidden; display: flex; align-items: center; padding-left: 8px; font-size: 11.5px; font-weight: 600; white-space: nowrap; ${b.past
          ? `background: ${c}; color: #fff; opacity: ${j?.kind === "rinse" ? 0.6 : 1}`
          : `background: #fff; color: ${c}; box-shadow: inset 0 0 0 1.5px ${c}; background-image: repeating-linear-gradient(135deg, transparent 0 6px, ${c}22 6px 9px)`}`)}>
        {label}
      </div>
    );
  };

  return (
    <main className="page" style={css("flex: 1 1 auto; min-height: 0; position: relative")}>
      <section className="card" style={css("display: flex; align-items: center; gap: 16px; flex: none")}>
        <FlowTabs on="sched" />
        <span style={css("width: 1px; height: 28px; background: var(--line)")}></span>
        <div style={css("min-width: 0")}>
          <div className="muted" style={css("font-size: 11px")}>{tt("流程设计 / 排程")}</div>
          <div style={css("display: flex; align-items: baseline; gap: 10px; flex-wrap: wrap")}>
            <span style={css("font-size: 20px; font-weight: 600")}>{tt("现在")}</span>
            <span style={css("font-size: 13px; color: #1D9E75; font-weight: 600")}>{tt(`${runs.length} 个在跑`)}</span>
            {waitingN ? <span style={css("font-size: 13px; color: #BA7517; font-weight: 600")}>{tt(`· ${waitingN} 个在等设备`)}</span> : null}
            <span className="muted" style={css("font-size: 12px")}>{tt(`· ${planned.length} 个排着`)}</span>
          </div>
        </div>
        <span style={css("flex: 1")}></span>
        <div style={css("font-size: 12px; line-height: 1.75; margin-right: 8px")}>
          <div style={css("display: flex; align-items: center; gap: 6px")}>
            <span className="ms line" aria-hidden="true" style={css("font-size: 16px; color: var(--muted);")}>{"flag"}</span>
            <span className="muted">{tt("全部做完约")}</span>
            <b className="mono">{s?.jobs.length ? clock(new Date(lastEnd).toISOString()) : "—"}</b>
          </div>
          <div style={css("display: flex; align-items: center; gap: 6px")} title={tt("谁算的：OR-Tools CP-SAT 求解器；算不出来退回简单规则")}>
            <span className="ms line" aria-hidden="true" style={css("font-size: 16px; color: var(--muted);")}>{"calculate"}</span>
            <span className="muted">{tt("怎么排的")}</span>
            <b style={css("font-weight: 500")}>{s ? tt(s.solver) : "—"}</b>
          </div>
        </div>
        <span style={css("width: 1px; height: 28px; background: var(--line); margin: 0 2px")}></span>
        <button type="button" className="link" style={css("color: var(--text); font-size: 12.5px")} onClick={() => go("queue")}>
          <span className="ms" aria-hidden="true" style={css("font-size: 15px;")}>{"add"}</span>
          {tt("排一个实验")}
        </button>
      </section>
      {err ? <div className="check err" style={css("flex: none")}><span className="ms" aria-hidden="true">{"error"}</span><span>{`排程取不到：${err}`}</span></div> : null}
      {s?.changes.length ? (
        <div className="check warn" style={css("flex: none")}>
          <span className="ms" aria-hidden="true">{"schedule"}</span>
          <span>{s.changes.map((c) => tt(`「${c.name}」${c.from && c.to < c.from ? "提前" : "推迟"}到约 ${clock(c.to)} 开始（原来约 ${c.from ? clock(c.from) : "—"}），因为${c.why}`)).join("；")}</span>
        </div>
      ) : null}
      <div className="row" style={css("flex: 1 1 auto; min-height: 0; align-items: stretch")}>
        <section className="card" style={css("flex: 1; min-width: 0; display: flex; flex-direction: column; min-height: 0; overflow: auto")}>
          <div style={css("display: flex; align-items: center; gap: 12px; margin-bottom: 12px")}>
            <h3 style={css("margin: 0")}>{tt("每台设备被谁占着")}</h3>
            <span className="muted" style={css("font-size: 12px")}>{tt(`${clock(new Date(t0).toISOString())} – ${clock(new Date(t1).toISOString())} · 竖线是现在 · 斜线的是估的`)}</span>
            <span style={css("flex: 1")}></span>
            <div className="seg" style={css("font-size: 12px")}>
              {([["6h", "6 小时"], ["today", "今天"], ["all", "到全部做完"]] as const).map(([v, l]) => (
                <button key={v} type="button" className={span === v ? "on" : ""} style={css(span === v ? "background: var(--text); color: #fff; box-shadow: none" : "")} onClick={() => setSpan(v)}>{tt(l)}</button>
              ))}
            </div>
          </div>
          {!s ? <div className="muted">{tt("正在算…")}</div> : !s.devices.length ? (
            <div className="muted" style={css("padding: 24px 0; text-align: center")}>{tt("现在没有在跑的，也没有排着的。在排队页排几个实验，这里就画出来。")}</div>
          ) : (
            <div ref={wrap} style={css("flex: none")}>
              <div style={css(`position: relative; margin-left: ${LW}px; height: 22px`)}>
                {ticks.map((t) => (
                  <span key={t} className="mono" style={css(`position: absolute; left: ${x(t) - 16}px; font-size: 11px; color: var(--muted)`)}>{clock(new Date(t).toISOString())}</span>
                ))}
              </div>
              <div style={css(`position: relative; height: ${s.devices.length * ROW}px`)}>
                {s.devices.map((d, i) => (
                  <div key={d.deviceId} style={css(`position: absolute; left: 0; top: ${i * ROW}px; width: ${LW + width}px; height: ${ROW}px; border-top: 1px solid var(--line-soft); display: flex; align-items: center`)}>
                    <span style={css(`width: ${LW - 12}px; font-size: 13px; font-weight: 500; white-space: nowrap; overflow: hidden; text-overflow: ellipsis`)}>
                      {d.name}
                      <span style={css(`font-size: 11px; margin-left: 6px; font-weight: 400; color: ${d.mode === "exclusive" ? "var(--muted)" : "var(--teal)"}`)}>{tt(MODE[d.mode] + (d.mode === "shared" ? ` ${d.capacity}` : ""))}</span>
                    </span>
                  </div>
                ))}
                <div style={css(`position: absolute; left: ${LW}px; top: 0; width: ${width}px; height: 100%`)}>
                  <span style={css(`position: absolute; left: ${x(now)}px; top: 0; right: 0; bottom: 0; background: #F7F8FA`)}></span>
                  {ticks.map((t) => <span key={t} style={css(`position: absolute; left: ${x(t)}px; top: 0; bottom: 0; width: 1px; background: var(--line-soft)`)}></span>)}
                  {s.bars.map((b, i) => bar(b, i, s.devices.findIndex((d) => d.deviceId === b.deviceId)))}
                  <span style={css(`position: absolute; left: ${x(now)}px; top: -6px; bottom: 0; width: 1.5px; background: var(--text); z-index: 3`)}></span>
                </div>
              </div>
              <div style={css("display: flex; align-items: center; gap: 16px; flex-wrap: wrap; margin-top: 14px; font-size: 12px; color: var(--text-2)")}>
                {s.jobs.map((j) => (
                  <span key={j.key} style={css("display: inline-flex; align-items: center; gap: 6px")}>
                    <span style={css(`width: 14px; height: 8px; border-radius: 2px; background: ${color.get(j.key)}`)}></span>
                    {j.name}
                  </span>
                ))}
              </div>
              {upcoming.length ? (
                <>
                  <div style={css("display: flex; align-items: center; gap: 10px; margin: 18px 0 2px")}>
                    <h3 style={css("margin: 0; font-size: 14px")}>{tt("接下来要借轮流用设备的")}</h3>
                    <span className="muted" style={css("font-size: 12px")}>{tt("按上次跑的时间估")}</span>
                  </div>
                  {upcoming.map((b, i) => (
                    <div key={i} style={css("display: grid; grid-template-columns: 56px 110px 14px minmax(0, 1fr); gap: 10px; align-items: center; padding: 7px 0; border-bottom: 1px solid var(--line-soft); font-size: 12.5px")}>
                      <span className="mono" style={css("font-weight: 600")}>{clock(b.start)}</span>
                      <span>{devName(b.deviceId)}</span>
                      <span style={css(`width: 8px; height: 8px; border-radius: 50%; background: ${color.get(b.jobKey)}`)}></span>
                      <span style={css("color: var(--text-2)")}>{`${jobOf(b.jobKey)?.name ?? ""}${b.step ? ` · ${b.step}` : ""}`}</span>
                    </div>
                  ))}
                </>
              ) : null}
            </div>
          )}
          <span style={css("flex: 1")}></span>
          <div style={css("font-size: 11.5px; color: var(--faint); padding-top: 10px; margin-top: 12px; border-top: 1px solid var(--line-soft)")}>
            {tt("先后和时间由 OR-Tools 排（独占不重叠、同时用不超名额、轮流用的错开、同时最多几个、队列照顺序、等前一个做完）；实验开始、做完、出错、暂停、设备分配变了都重算。只是预计：真正分设备的是 Runtime 的仲裁，排错了也不会两个实验拿到同一台。")}
            {s?.notes.length ? <div style={css("margin-top: 4px")}>{s.notes.map((n) => tt(n)).join("；")}</div> : null}
          </div>
        </section>
        <section className="card" style={css("width: 380px; flex: none; display: flex; flex-direction: column; min-height: 0; overflow: auto")}>
          <div style={css("display: flex; align-items: center; gap: 10px; margin-bottom: 4px")}>
            <h3 style={css("margin: 0")}>{tt("在跑的")}</h3>
            <span className="muted" style={css("font-size: 12px")}>{tt(`${runs.length} 个`)}</span>
          </div>
          {runs.length ? runs.map((j) => <JobRow key={j.key} j={j} color={color.get(j.key)!} now={now} run={active.find((r) => r.runId === j.runId) ?? null} />) : <div className="muted" style={css("font-size: 12.5px; padding: 8px 0")}>{tt("没有")}</div>}
          <div style={css("display: flex; align-items: center; gap: 10px; margin: 14px 0 4px")}>
            <h3 style={css("margin: 0")}>{tt("排着的")}</h3>
            <span className="muted" style={css("font-size: 12px")}>{tt(`${planned.length} 个 · 队列里的`)}</span>
          </div>
          {planned.length ? planned.map((j) => <JobRow key={j.key} j={j} color={color.get(j.key)!} now={now} />) : <div className="muted" style={css("font-size: 12.5px; padding: 8px 0")}>{tt("没有")}</div>}
        </section>
      </div>
    </main>
  );
}

function JobRow({ j, color, now, run }: { j: ScheduleJobDto; color: string; now: number; run?: FlowRunDto | null }) {
  const st = STATE[j.state] ?? STATE.planned;
  const open = j.runId ? () => { void focusRun(j.runId!); go("run"); } : undefined;
  const running = j.state !== "planned";
  const pct = run && run.totalNodes > 0 ? Math.min(100, Math.round((run.completedNodes / run.totalNodes) * 100)) : null;
  return (
    <button type="button" onClick={open} disabled={!open}
      style={css("display: grid; grid-template-columns: 36px minmax(0, 1fr) auto; gap: 12px; align-items: center; width: 100%; padding: 11px 10px; border-radius: 12px; text-align: left; cursor: " + (open ? "pointer" : "default"))}>
      <span style={css(running
        ? `width: 36px; height: 36px; border-radius: 50%; background: ${color}; box-shadow: 0 0 0 5px ${color}2E; display: inline-flex; align-items: center; justify-content: center; flex: none`
        : `width: 36px; height: 36px; border-radius: 50%; background: #fff; box-shadow: inset 0 0 0 1.5px ${color}; display: inline-flex; align-items: center; justify-content: center; flex: none`)}>
        <span className="ms" aria-hidden="true" style={css(`font-size: 18px; color: ${running ? "#fff" : color};`)}>{j.kind === "rinse" ? "water_drop" : "experiment"}</span>
      </span>
      <span style={css("min-width: 0")}>
        <span style={css("display: block; font-size: 14px; font-weight: 600; white-space: nowrap; overflow: hidden; text-overflow: ellipsis")}>{j.name}</span>
        <span style={css(`display: block; font-size: 12px; color: ${st.color}`)}>
          {run && run.totalNodes > 0 ? tt(`第 ${run.completedNodes} / ${run.totalNodes} 步 · `) : ""}{tt(j.waiting ?? st.text)}{j.kind === "rinse" ? tt(" · 换下一个之前冲洗管路") : ""}
        </span>
        {pct != null ? (
          <span style={css("display: flex; align-items: center; gap: 8px; margin-top: 6px")}>
            <span style={css("flex: 1; height: 4px; border-radius: 2px; background: #EEF0F3; position: relative")}>
              <span style={css(`position: absolute; left: 0; top: 0; bottom: 0; width: ${pct}%; background: #1D9E75; border-radius: 2px`)}></span>
            </span>
            <span className="mono" style={css("font-size: 11.5px; color: #1D9E75")}>{`${pct}%`}</span>
          </span>
        ) : null}
      </span>
      <span style={css("text-align: right; font-size: 12.5px")}>
        <b className="mono">{`${j.state === "planned" ? "约 " : ""}${clock(j.start)} – ${clock(j.end)}`}</b>
        <span style={css("display: block; font-size: 11px; color: var(--muted)")}>
          {j.state === "planned" ? tt(`约 ${duration(new Date(j.end).getTime() - new Date(j.start).getTime())}`) : tt(`还要约 ${duration(Math.max(0, new Date(j.end).getTime() - now))}`)}
          {j.rough ? tt(" · 粗估") : ""}
        </span>
      </span>
    </button>
  );
}
