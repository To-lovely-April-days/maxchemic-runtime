import { useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import type { FlowRunDto, ScheduleBarDto, ScheduleDto, ScheduleJobDto } from "../api/types";
import { TERMINAL } from "../api/types";
import { Lock, useControl } from "../app/control";
import { StopRunDialog } from "./run/StopDialog";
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
  // 在跑的做到第几步（进度条用）；全部暂停、停止…（画板 Helm-Sched 页头）
  const active = useActiveRuns();
  const control = useControl();
  const whyPause = control.why("PauseResume");
  const whyStop = control.why("Stop");
  const running = active.filter((r) => r.state === "Running");
  const stoppable = active.filter((r) => !TERMINAL.includes(r.state) && r.state !== "Stopping");
  const [askAll, setAskAll] = useState(false);
  const [pickStop, setPickStop] = useState(false);
  const [stopping, setStopping] = useState<FlowRunDto | null>(null);
  // 没有在跑的了（都停下了）：「全部暂停」那张卡收起来
  useEffect(() => { if (!running.length) setAskAll(false); }, [running.length]);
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
        <span style={css("position: relative; display: inline-flex")} onMouseDown={(e) => e.stopPropagation()}>
          <button type="button" className="orig" disabled={!running.length || !!whyPause} title={whyPause ? tt(whyPause) : !running.length ? tt("现在没有在跑的") : undefined}
            style={css(whyPause || !running.length ? "opacity: .6" : askAll ? "box-shadow: inset 0 0 0 1.5px var(--text)" : undefined)} aria-expanded={askAll}
            onClick={() => { setAskAll((v) => !v); setPickStop(false); }}>
            <span className="od" style={css("background: var(--amber)")}><span className="ms" aria-hidden="true" style={css("font-size: 15px; color: #fff;")}>{"pause"}</span></span>
            {tt("全部暂停")}
            <Lock on={!!whyPause} />
          </button>
          {askAll ? <PauseAllCard runs={running} onClose={() => setAskAll(false)} /> : null}
        </span>
        <span style={css("position: relative; display: inline-flex")} onMouseDown={(e) => e.stopPropagation()}>
          <button type="button" className="orig" disabled={!stoppable.length || !!whyStop} title={whyStop ? tt(whyStop) : !stoppable.length ? tt("现在没有在跑的") : undefined}
            style={css(whyStop || !stoppable.length ? "opacity: .6" : pickStop ? "box-shadow: inset 0 0 0 1.5px var(--text)" : undefined)} aria-expanded={pickStop}
            onClick={() => { setPickStop((v) => !v); setAskAll(false); }}>
            <span className="od" style={css("background: var(--red)")}><span className="ms" aria-hidden="true" style={css("font-size: 15px; color: #fff;")}>{"stop"}</span></span>
            {tt("停止…")}
            <Lock on={!!whyStop} />
          </button>
          {pickStop ? (
            <Popover onClose={() => setPickStop(false)}>
              <div style={css("font-size: 12px; color: var(--muted); padding: 4px 10px 6px")}>{tt("停哪一个？停止要签名，停了不能接着跑")}</div>
              {stoppable.map((r) => (
                <button key={r.runId} type="button" onClick={() => { setPickStop(false); setStopping(r); }}>
                  <span className="ms" aria-hidden="true" style={css("font-size: 18px; color: var(--red)")}>{"stop_circle"}</span>
                  <span style={css("min-width: 0; flex: 1")}>
                    <span style={css("display: block; font-size: 13px; font-weight: 600")}>{r.flowName}</span>
                    <span style={css("display: block; font-size: 11.5px; color: var(--muted)")}>{tt(`${clock(r.startedAt)} 开始 · 做完 ${r.completedNodes} / ${r.totalNodes} 步`)}</span>
                  </span>
                </button>
              ))}
            </Popover>
          ) : null}
        </span>
      </section>
      {stopping ? <StopRunDialog run={stopping} onClose={() => setStopping(null)} onDone={() => setStopping(null)} /> : null}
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

/** 按钮下面弹出来的小卡：点外面、按 Esc 关掉 */
function Popover({ children, onClose, width = 340 }: { children: ReactNode; onClose: () => void; width?: number }) {
  const box = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const click = (e: MouseEvent) => { if (box.current && !box.current.contains(e.target as Node)) onClose(); };
    const key = (e: KeyboardEvent) => { if (e.key === "Escape") onClose(); };
    document.addEventListener("mousedown", click);
    document.addEventListener("keydown", key);
    return () => { document.removeEventListener("mousedown", click); document.removeEventListener("keydown", key); };
  }, [onClose]);
  return (
    <div ref={box} className="menu" style={css(`position: absolute; right: 0; top: calc(100% + 8px); width: ${width}px; z-index: 30`)}>
      {children}
    </div>
  );
}

/**
 * 「全部暂停」：在跑的每一个都在做完正在做的这一步后停下（和运行页的暂停一样）。
 * 设备保持现在的样子还是也暂停，一起选；写了原因就记进每一次运行。
 */
function PauseAllCard({ runs, onClose }: { runs: FlowRunDto[]; onClose: () => void }) {
  const [keep, setKeep] = useState(true);
  const [reason, setReason] = useState("");
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const go = async () => {
    setBusy(true);
    setErr(null);
    const bad: string[] = [];
    for (const r of runs) {
      try { await api.pauseRun(r.runId, { keepDevices: keep, reason: reason.trim() || undefined }); }
      catch (e) { bad.push(`「${r.flowName}」${(e as Error).message}`); }
    }
    setBusy(false);
    if (bad.length) setErr(bad.join("\n"));
    else onClose();
  };
  const opt = (on: boolean, title: string, sub: string, pick: () => void) => (
    <label style={css(`display: flex; gap: 10px; padding: 8px 10px; border-radius: 10px; cursor: pointer; ${on ? "background: #F2F3F6" : ""}`)}>
      <input type="radio" checked={on} onChange={pick} aria-label={tt(title)} style={css("position: absolute; opacity: 0; width: 0; height: 0")} />
      <span style={css(on ? "width: 18px; height: 18px; border-radius: 50%; box-shadow: inset 0 0 0 5.5px var(--text); flex: none; margin-top: 1px" : "width: 18px; height: 18px; border-radius: 50%; box-shadow: inset 0 0 0 1.5px #BFC4CC; flex: none; margin-top: 1px")}></span>
      <span>
        <span style={css(`display: block; font-size: 13px; font-weight: ${on ? 600 : 500}`)}>{tt(title)}</span>
        <span style={css("display: block; font-size: 11.5px; color: var(--muted)")}>{tt(sub)}</span>
      </span>
    </label>
  );
  return (
    <Popover onClose={onClose} width={360}>
      <div style={css("padding: 4px 10px 2px; font-size: 14px; font-weight: 600")}>{tt(`暂停在跑的 ${runs.length} 个`)}</div>
      <div style={css("padding: 0 10px 6px; font-size: 11.5px; color: var(--muted)")}>{runs.map((r) => r.flowName).join("、")} · {tt("各自做完正在做的这一步再停")}</div>
      <div style={css("font-size: 12px; color: var(--text-2); padding: 6px 10px 2px")}>{tt("停着的时候，设备")}</div>
      {opt(keep, "保持现在的样子", "设备照常，只是流程不往下走", () => setKeep(true))}
      {opt(!keep, "都停下来", "暂停正在做的（泵停、停止加热……）· 接着跑时恢复", () => setKeep(false))}
      <div style={css("padding: 8px 10px 0")}>
        <div className="pv" style={css("height: 34px")}>
          <input value={reason} onChange={(e) => setReason(e.target.value)} placeholder={tt("为什么停（可以不写）")} aria-label={tt("为什么停")} style={css("font-family: inherit; font-weight: 400")} />
        </div>
      </div>
      {err ? <div className="perr" style={css("padding: 6px 10px 0; white-space: pre-line")}>{err}</div> : null}
      <div style={css("display: flex; justify-content: flex-end; gap: 8px; padding: 10px")}>
        <button type="button" className="btn line" onClick={onClose}>{tt("不停了")}</button>
        <button type="button" className="btn primary" style={css("background: var(--amber)")} disabled={busy} onClick={() => void go()}>
          <span className="ms" aria-hidden="true" style={css("font-size: 18px")}>{"pause"}</span>{busy ? tt("正在停…") : tt("全部暂停")}
        </button>
      </div>
    </Popover>
  );
}
