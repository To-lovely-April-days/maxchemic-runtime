import { useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import { api } from "../api/rest";
import { focusRun, useActiveRuns, useLive, useRuntimeLost, useTagSubscription } from "../api/live";
import type { AlarmDto, DeploymentDto, FlowDefinition, TagHistoryDto } from "../api/types";
import { TERMINAL } from "../api/types";
import { readCanvas, type Canvas, type Raw } from "../canvas/archive";
import { duration, num } from "../app/format";
import { remoteName } from "../app/control";
import { css } from "../design/css";
import { t as tt } from "../i18n";
import { Stage, type StageHandle } from "./canvas/Stage";
import { activeOf, currentIter, indexFlow, isActive, loopTotal, runLook, stepLook, type StepCtx } from "./run/model";
import { StepStrip } from "./run/StepStrip";
import { numberSteps } from "./FlowRun";
import { useFinishEstimate } from "../app/estimate";

/**
 * 投放到大屏（#/screen，画板 Helm-BigScreen）：1920×1080，只显示，不能操作。
 * 上面是现在跑的流程和进度，中间是工艺画布（实时读数），右边是要注意的（没结束的报警、断了的设备）和那一路最近 30 min 的曲线，下面是步骤条。
 * 顶栏「投放到大屏」在新窗口打开这一页，拖到大屏上按 F11 全屏。
 */

const BIG = "font-family: Poppins, 'Noto Sans SC', sans-serif; font-variant-numeric: tabular-nums; letter-spacing: -0.02em; font-weight: 500";
const WEEK = ["周日", "周一", "周二", "周三", "周四", "周五", "周六"];

function useNow(ms: number): number {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    const h = setInterval(() => setNow(Date.now()), ms);
    return () => clearInterval(h);
  }, [ms]);
  return now;
}

export function BigScreen() {
  const [flow, setFlow] = useState<FlowDefinition | null>(null);
  const [dep, setDep] = useState<DeploymentDto | null>(null);
  const [canvas, setCanvas] = useState<Canvas | null>(null);
  const [err, setErr] = useState<string | null>(null);
  const [loaded, setLoaded] = useState(false);
  const run = useLive((s) => s.run);
  const nodes = useLive((s) => s.nodes);
  const interactions = useLive((s) => s.interactions);
  const devices = useLive((s) => s.devices);
  const alarms = useLive((s) => s.alarms);
  const control = useLive((s) => s.control);
  const beat = useLive((s) => s.lastHeartbeat);
  const lost = useRuntimeLost();
  const now = useNow(1000);
  const stage = useRef<StageHandle | null>(null);

  // 正在看的那次已经结束、别的实验还在跑：换过去看它
  const activeRuns = useActiveRuns();
  useEffect(() => {
    if (activeRuns.length && (!run || TERMINAL.includes(run.state))) void focusRun(activeRuns[activeRuns.length - 1].runId);
  }, [activeRuns, run]);

  // 看的那次运行的流程和它的工艺画布（几个实验同时跑时不一定是部署着的那个；换了再读）
  const version = run?.flowVersion ?? null;
  const shownId = run?.runId ?? null;
  const shownProject = run?.projectId ?? null;
  useEffect(() => {
    let off = false;
    (async () => {
      try {
        const [f, d, list] = await Promise.all([shownId ? api.runFlow(shownId).then((x) => x ?? api.flow()) : api.flow(), api.deployment(), api.projects()]);
        if (off) return;
        setFlow(f);
        setDep(d);
        // 这次运行的项目；没有就是部署着的（和工艺画布页一样按项目列表里的「已部署」找）
        const id = (shownProject ? list.find((p) => p.archiveId === shownProject)?.id : undefined) ?? list.find((p) => p.deployed)?.id;
        if (id) {
          const raw = await api.project(id);
          if (!off) setCanvas(readCanvas((typeof raw === "string" ? JSON.parse(raw) : raw) as Raw));
        }
        if (!off) setErr(null);
      } catch (e) {
        if (!off) setErr((e as Error).message);
      } finally {
        if (!off) setLoaded(true);
      }
    })();
    return () => { off = true; };
  }, [version, shownId, shownProject]);
  useTagSubscription(flow?.deviceIds ?? []);

  const info = useMemo(() => (flow ? indexFlow(flow) : {}), [flow]);
  const stepNo = useMemo(() => (flow ? numberSteps(flow.nodes) : {}), [flow]);
  const sameFlow = !!run && !!flow && run.flowId === flow.flowId;
  const ctx: StepCtx = useMemo(() => {
    const r = sameFlow ? run : null;
    const ns = r ? nodes : {};
    const actives = activeOf(r, ns);
    const tops = actives.map((a) => info[a.nodeId]?.top).filter((x): x is number => x != null);
    return { run: r, nodes: ns, info, active: new Set(actives.map((a) => a.nodeId)), actives, activeTop: tops.length ? Math.min(...tops) : -1, live: true };
  }, [run, nodes, info, sameFlow]);

  // ---- 要注意的：没结束、没屏蔽的报警；流程用到的设备断了的（已经有通讯报警的不重复） ----
  const attention = useMemo(() => {
    const act = alarms.filter((a) => (a.state === "ActiveUnacked" || a.state === "ActiveAcked") && !a.shelved)
      .sort((a, b) => rank(a) - rank(b) || b.raisedAt.localeCompare(a.raisedAt));
    const withAlarm = new Set(act.map((a) => a.deviceId).filter(Boolean));
    const down = (flow?.deviceIds ?? [])
      .map((id) => devices.find((d) => d.id === id))
      .filter((d): d is NonNullable<typeof d> => !!d && d.state !== "Connected" && !withAlarm.has(d.id));
    return { act, down };
  }, [alarms, devices, flow]);
  // 报警的读数也订阅上（报警的设备可能不在这个流程里），大数字用现在的值
  useTagSubscription([], [...new Set(attention.act.map((a) => a.tag).filter((t): t is string => !!t))].sort());
  // 曲线：第一条读数报警（有方向和限值的）
  const trendTag = attention.act.find((a) => a.tag && a.limit != null && directionOf(a))?.tag ?? null;

  // 「预计做完」（hook 放在提前 return 前面）
  const finish = useFinishEstimate(ctx.run, now);
  if (!loaded) return <Frame><div style={css("margin: auto; font-size: 20px; color: var(--muted)")}>{tt("正在读取…")}</div></Frame>;
  if (!flow) {
    return (
      <Frame>
        <div style={css("margin: auto; text-align: center")}>
          <span className="ms line" aria-hidden="true" style={css("font-size: 56px; color: var(--faint)")}>{"cast"}</span>
          <div style={css("font-size: 26px; font-weight: 600; margin-top: 8px")}>{err ? tt("读不到部署的流程") : tt("这台 Runtime 还没有部署流程")}</div>
          <div style={css("font-size: 16px; color: var(--muted); margin-top: 6px")}>{err ?? tt("在现场工作站部署一个项目以后，这里会显示它的运行情况")}</div>
        </div>
      </Frame>
    );
  }

  const r = ctx.run;
  const look = runLook(r, interactions);
  // 现在这一步：最里面那层、真正在做的（循环这些「框」不算）
  const isBox = (id: string) => ["loop", "if", "parallel", "hold"].includes(info[id]?.node.kind ?? "");
  const actives = [...ctx.actives].sort((a, b) => b.path.split("/").length - a.path.split("/").length);
  const leaf = actives.find((a) => !isBox(a.nodeId) && !actives.some((o) => o !== a && o.path.startsWith(a.path + "/"))) ?? null;
  const loop = leaf ? info[leaf.nodeId]?.loop ?? null : null;
  const iter = loop ? currentIter(loop.path, r, ctx.nodes) : null;
  const total = loop ? loopTotal(loop.node) : null;
  const pct = r && r.totalNodes > 0 ? Math.min(100, Math.round((r.completedNodes / r.totalNodes) * 100)) : 0;
  const start = r ? new Date(r.startedAt).getTime() : 0;
  const end = r?.endedAt ? new Date(r.endedAt).getTime() : now;
  const ids = Object.keys(info);
  const done = ids.filter((id) => stepLook(id, ctx) === "done").length + (r ? 1 : 0);
  const steps = ids.length + 1;
  const d = new Date(now);
  const p2 = (n: number) => String(n).padStart(2, "0");
  const online = devices.filter((x) => x.state === "Connected").length;
  const who = control?.remote ? `控制在 ${remoteName(control.remote)}（远程）` : `控制在现场工作站${control?.fieldUser ? " · " + control.fieldUser : ""}`;
  const fresh = beat ? Math.max(0, Math.round((now - beat) / 1000)) : null;
  const pausedAt = r?.pause?.at ? new Date(r.pause.at).getTime() : null;

  return (
    <Frame>
      <header style={css("flex: none; display: flex; align-items: center; gap: 28px; height: 96px; padding: 0 36px; background: #fff; border-bottom: 1px solid var(--line)")}>
        <img src="/design/logo-htlab.svg" alt="HTLAB" style={css("height: 30px")} />
        <div style={css("min-width: 0")}>
          <div style={css("font-size: 14px; color: var(--muted)")}>{tt(`工艺 · ${flow.projectName ?? dep?.projectName ?? "—"}`)}</div>
          <div style={css("display: flex; align-items: baseline; gap: 14px")}>
            <span style={css("font-size: 30px; font-weight: 600; white-space: nowrap")}>{flow.name}</span>
            <span style={{ ...css("font-size: 20px; font-weight: 600; white-space: nowrap"), color: look.color }}>{tt(look.text)}</span>
          </div>
        </div>
        <span style={css("flex: 1")}></span>
        <div style={css("width: 520px")}>
          <div style={css("display: flex; align-items: baseline; gap: 12px; font-size: 16px")}>
            <span style={css("font-weight: 600; white-space: nowrap; overflow: hidden; text-overflow: ellipsis")}>
              {leaf ? (stepNo[leaf.nodeId] ? `第 ${stepNo[leaf.nodeId]} 步 · ${leaf.displayName}` : leaf.displayName) : r?.state === "Paused" ? tt("停在两步之间") : r && isActive(r) ? tt("两步之间") : tt(r ? "这次运行已经结束" : "还没开始")}
            </span>
            {iter != null ? <span style={css("color: var(--muted); white-space: nowrap")}>{tt(total ? `重复第 ${iter + 1} / ${total} 遍` : `重复第 ${iter + 1} 遍`)}</span> : null}
            <span style={css("flex: 1")}></span>
            <span style={css(`${BIG}; font-size: 22px`)}>{r ? `${pct}%` : "—"}</span>
          </div>
          <div style={css("height: 8px; border-radius: 4px; background: var(--track); margin-top: 8px; overflow: hidden")}>
            <div style={{ ...css("height: 100%; background: var(--text); border-radius: 4px"), width: `${pct}%` }}></div>
          </div>
          <div style={css("display: flex; gap: 18px; font-size: 14px; color: var(--muted); margin-top: 6px; white-space: nowrap")}>
            <span>{tt(r?.endedAt ? "用了" : "已运行")}{" "}<b className="mono" style={css("color: var(--text)")}>{r ? duration(end - start) : "—"}</b></span>
            {finish ? <span title={tt(finish.title)} style={finish.late ? css("color: #BA7517") : undefined}>{tt("预计做完")}{" "}<b className="mono" style={css(finish.late ? "" : "color: var(--text)")}>{tt(finish.text)}</b></span> : null}
            {pausedAt && r?.state === "Paused" ? <span style={css("color: #BA7517")}>{tt("已停")}{" "}<b className="mono">{duration(now - pausedAt)}</b></span> : null}
            {r ? <span>{tt(`${p2(new Date(start).getHours())}:${p2(new Date(start).getMinutes())} 开始`)}</span> : null}
          </div>
        </div>
        <span style={css("width: 1px; height: 52px; background: var(--line)")}></span>
        <div style={css("text-align: right")}>
          <div style={css(`${BIG}; font-size: 40px; line-height: 1`)}>
            {`${p2(d.getHours())}:${p2(d.getMinutes())}`}
            <span style={css("font-size: 24px; color: var(--muted)")}>{`:${p2(d.getSeconds())}`}</span>
          </div>
          <div style={css("font-size: 14px; color: var(--muted); margin-top: 4px; white-space: nowrap")}>{tt(`${d.getMonth() + 1}月${d.getDate()}日 ${WEEK[d.getDay()]} · ${online}/${devices.length} 台在线`)}</div>
        </div>
      </header>
      {lost ? (
        <div role="alert" style={css("flex: none; padding: 10px 36px; background: var(--amber-wash); color: var(--amber-deep); font-size: 18px; font-weight: 600")}>
          {tt("和 Runtime 失联了：下面的读数和状态可能是旧的，正在重新连接")}
        </div>
      ) : null}
      <main style={css("flex: 1 1 auto; min-height: 0; display: flex; flex-direction: column; gap: 16px; padding: 16px")}>
        <div style={css("flex: 1 1 auto; display: flex; gap: 16px; min-height: 0")}>
          <section style={css("flex: 1; min-width: 0; position: relative; overflow: hidden; background: #fff; border-radius: 22px; display: flex; flex-direction: column")}>
            <div style={css("flex: none; display: flex; align-items: baseline; gap: 12px; padding: 18px 24px 0")}>
              <span style={css("font-size: 20px; font-weight: 600")}>{tt("工艺画布")}</span>
              <span style={css("flex: 1")}></span>
              <span style={css("font-size: 14px; color: var(--muted)")}>{tt(`画面更新 ${fresh == null ? "—" : fresh + " s 前"} · ${who}`)}</span>
            </div>
            <div style={css("flex: 1; min-height: 0; display: flex; pointer-events: none")}>
              {canvas ? (
                <Stage canvas={canvas} fitKey={0} zoom={1} setZoom={() => {}} sel={null} onSelect={() => {}} onDrag={() => {}} onDragEnd={() => {}}
                  onDropDevice={() => {}} onDropPipe={() => {}} onRename={() => null} onOpenPanel={() => {}} liveOn={sameFlow || !r} flowing={sameFlow && run?.state === "Running"} handle={stage} overlay={null} readOnly />
              ) : (
                <div style={css("margin: auto; font-size: 16px; color: var(--faint)")}>{tt(err ? "读不到工艺画布：" + err : "找不到部署着的项目的工艺画布")}</div>
              )}
            </div>
          </section>
          <section className="card" style={css("width: 440px; flex: none; display: flex; flex-direction: column; padding: 22px 26px; min-height: 0; overflow: hidden")}>
            <div style={css("display: flex; align-items: baseline; gap: 10px")}>
              <span style={css("font-size: 20px; font-weight: 600")}>{tt("需要注意")}</span>
              <span style={css("font-size: 15px; color: var(--muted)")}>{tt(`${attention.act.length + attention.down.length} 条`)}</span>
            </div>
            {attention.act.slice(0, 4).map((a) => <AlarmRow key={a.id} a={a} now={now} />)}
            {attention.down.slice(0, Math.max(0, 4 - attention.act.length)).map((x) => (
              <Item key={x.id} color="#BA7517" title={x.name} big={<span style={css("color: var(--faint)")}>{"—"}</span>}
                sub={tt(`${x.state === "Faulted" ? "出故障了" : x.state === "Disconnected" ? "通讯中断" : "正在重连"}${x.lastChangeAt ? " · " + duration(now - new Date(x.lastChangeAt).getTime()) : ""}`)} />
            ))}
            {attention.act.length + attention.down.length > 4 ? <div style={css("font-size: 14px; color: var(--muted); padding-top: 10px")}>{tt(`还有 ${attention.act.length + attention.down.length - 4} 条，去现场工作站的报警中心看`)}</div> : null}
            {!attention.act.length && !attention.down.length ? <div style={css("font-size: 16px; color: var(--muted); padding: 18px 0")}>{tt("没有要注意的：没有报警，设备都连着")}</div> : null}
            {trendTag ? <Trend tag={trendTag} alarm={attention.act.find((a) => a.tag === trendTag)!} /> : null}
            <span style={css("flex: 1")}></span>
            <div style={css("font-size: 14px; color: var(--faint)")}>{tt("大屏只显示，不能操作 · 去现场工作站处理")}</div>
          </section>
        </div>
        <section className="card" style={css("flex: none; display: flex; align-items: center; gap: 24px; padding: 14px 26px")}>
          <div style={css("flex: none; width: 150px")}>
            <div style={css("font-size: 20px; font-weight: 600")}>{tt("流程")}</div>
            <div style={css("font-size: 14px; color: var(--muted); margin-top: 2px")}>{tt(!r ? `共 ${steps} 步` : r.state === "Completed" ? `都做完了 · 共 ${steps} 步` : isActive(r) ? `做完 ${done} 步 · 还剩 ${Math.max(0, steps - done)} 步` : `做了 ${done} 步 · 没做完`)}</div>
          </div>
          <Fit>
            <StepStrip flow={flow} ctx={ctx} now={now} pausedAt={pausedAt} />
          </Fit>
        </section>
      </main>
    </Frame>
  );
}

function rank(a: AlarmDto): number {
  return a.priority === "Critical" ? 0 : a.priority === "Warning" ? 1 : 2;
}

/** 整页：铺满窗口，最小 1280 宽（设计稿按 1920×1080 画的） */
function Frame({ children }: { children: React.ReactNode }) {
  return (
    <div style={css("height: 100vh; min-width: 1280px; overflow: hidden; background: var(--bg); color: var(--text); font-family: Poppins, 'Noto Sans SC', system-ui, sans-serif; font-size: 13px; line-height: 1.45; font-variant-numeric: tabular-nums; display: flex; flex-direction: column; user-select: none")}>
      {children}
    </div>
  );
}

function Item({ color, title, big, sub, blink }: { color: string; title: string; big: React.ReactNode; sub: string; blink?: boolean }) {
  return (
    <div style={css("display: flex; gap: 14px; padding: 16px 0; border-bottom: 1px solid var(--line-soft)")}>
      <span className={blink ? "blink" : ""} style={{ ...css("width: 12px; height: 12px; border-radius: 50%; margin-top: 9px; flex: none"), background: color }}></span>
      <div style={css("flex: 1; min-width: 0")}>
        <div style={css("font-size: 17px; font-weight: 600; white-space: nowrap; overflow: hidden; text-overflow: ellipsis")}>{title}</div>
        <div style={css("display: flex; align-items: baseline; gap: 10px; margin-top: 2px; min-width: 0")}>
          <span style={{ ...css(`${BIG}; font-size: 34px; line-height: 1.1; white-space: nowrap`), color }}>{big}</span>
          <span style={{ ...css("font-size: 15px; min-width: 0; overflow: hidden; text-overflow: ellipsis; white-space: nowrap"), color }}>{sub}</span>
        </div>
      </div>
    </div>
  );
}

/** 读数报警的方向：报警的 key 是 "tag:{Tag}:{High|Low}:{规则ID}" */
export function directionOf(a: AlarmDto): "High" | "Low" | null {
  const m = a.key.match(/:(High|Low):[^:]*$/);
  return m ? (m[1] as "High" | "Low") : null;
}

function AlarmRow({ a, now }: { a: AlarmDto; now: number }) {
  const color = a.priority === "Critical" ? "#C42626" : a.priority === "Warning" ? "#BA7517" : "#4B5160";
  const since = duration(now - new Date(a.raisedAt).getTime());
  // 大数字是现在的读数（读不到 / 过期就写报警时的值，并且说明）
  const tag = useLive((s) => (a.tag ? s.tags[a.tag] : undefined));
  const fresh = tag && typeof tag.value === "number" && (tag.quality === "Good" || tag.quality === "Simulated") ? tag.value : null;
  const shown = fresh ?? a.value;
  const dir = directionOf(a);
  const title = [a.deviceName, a.tag ? tag?.displayName || a.tag.split(".").pop() : null].filter(Boolean).join(" · ") || a.title;
  const sub = [
    dir && a.limit != null ? `${dir === "High" ? "超上限" : "低于下限"} ${num(a.limit)}` : a.title,
    fresh == null && a.value != null ? "报警时的值" : null,
    since,
  ].filter(Boolean).join(" · ");
  return (
    <Item color={color} blink={a.state === "ActiveUnacked"} title={title} sub={tt(sub)}
      big={shown != null ? <>{num(shown)}{a.unit ? <span style={css("font-size: 18px")}>{" " + a.unit}</span> : null}</> : <span style={css("color: var(--faint)")}>{"—"}</span>} />
  );
}

/** 要注意的那一路最近 30 min（每 10 s 取一次），有限值画红虚线，超出的那段画红 */
function Trend({ tag, alarm }: { tag: string; alarm: AlarmDto }) {
  const [h, setH] = useState<TagHistoryDto | null>(null);
  useEffect(() => {
    let off = false;
    const load = () => api.tagHistory(tag, 30, 300).then((x) => { if (!off) setH(x); }, () => {});
    void load();
    const t = setInterval(load, 10000);
    return () => { off = true; clearInterval(t); };
  }, [tag]);
  const W = 388, H = 260, L = 56, B = H - 22, T = 8;
  const pts = (h?.points ?? []).filter((p) => p.v != null && (p.q === "Good" || p.q === "Simulated")) as { t: string; v: number }[];
  if (pts.length < 2) return null;
  const t0 = Date.now() - 30 * 60000, t1 = Date.now();
  const vals = pts.map((p) => p.v).concat(alarm.limit != null ? [alarm.limit] : []);
  let lo = Math.min(...vals), hi = Math.max(...vals);
  if (hi - lo < 1e-9) { lo -= 1; hi += 1; }
  const pad = (hi - lo) * 0.1;
  lo -= pad; hi += pad;
  const x = (t: number) => L + ((t - t0) / (t1 - t0)) * (W - L - 8);
  const y = (v: number) => B - ((v - lo) / (hi - lo)) * (B - T);
  const d = pts.map((p, i) => `${i ? "L" : "M"}${x(new Date(p.t).getTime()).toFixed(1)},${y(p.v).toFixed(1)}`).join("");
  const limY = alarm.limit != null ? y(alarm.limit) : null;
  const last = pts[pts.length - 1];
  const p2 = (n: number) => String(n).padStart(2, "0");
  const hm = (t: number) => `${p2(new Date(t).getHours())}:${p2(new Date(t).getMinutes())}`;
  const name = tag.split(".").pop();
  return (
    <>
      <div style={css("font-size: 18px; font-weight: 600; margin-top: 22px")}>{tt(`${name} · 最近 30 min`)}</div>
      <svg width={W} height={H} style={css("display: block; margin-top: 10px")} aria-hidden="true">
        <defs>
          {limY != null ? <clipPath id="trend-over"><rect x="0" y="0" width={W} height={limY} /></clipPath> : null}
          {limY != null ? <clipPath id="trend-under"><rect x="0" y={limY} width={W} height={H} /></clipPath> : null}
        </defs>
        {[lo + pad, (lo + hi) / 2, hi - pad].map((v) => (
          <g key={v}>
            <line x1={L} x2={W} y1={y(v)} y2={y(v)} stroke="#EEF0F3" />
            <text x={L - 6} y={y(v) + 4} textAnchor="end" fontSize="12" fill="#9AA1AC" fontFamily="JetBrains Mono, monospace">{num(v)}</text>
          </g>
        ))}
        {limY != null ? (
          <>
            <line x1={L} x2={W} y1={limY} y2={limY} stroke="#C42626" strokeWidth="1.4" strokeDasharray="6 5" />
            <text x={L + 4} y={limY - 6} fontSize="13" fill="#C42626">{tt(`限值 ${num(alarm.limit)}`)}</text>
            {/* 越限的那一边画红：上限是线上面，下限是线下面 */}
            <path d={d} fill="none" stroke={directionOf(alarm) === "Low" ? "#16181D" : "#C42626"} strokeWidth="2.6" clipPath="url(#trend-over)" />
            <path d={d} fill="none" stroke={directionOf(alarm) === "Low" ? "#C42626" : "#16181D"} strokeWidth="2.6" clipPath="url(#trend-under)" />
          </>
        ) : <path d={d} fill="none" stroke="#16181D" strokeWidth="2.6" />}
        <circle cx={x(new Date(last.t).getTime())} cy={y(last.v)} r="6" fill={alarm.priority === "Critical" ? "#C42626" : "#16181D"} stroke="#fff" strokeWidth="2.5" />
        <text x={L} y={H - 4} fontSize="12" fill="#9AA1AC" fontFamily="JetBrains Mono, monospace">{hm(t0)}</text>
        <text x={(L + W) / 2} y={H - 4} textAnchor="middle" fontSize="12" fill="#9AA1AC" fontFamily="JetBrains Mono, monospace">{hm((t0 + t1) / 2)}</text>
        <text x={W - 4} y={H - 4} textAnchor="end" fontSize="12" fill="#9AA1AC" fontFamily="JetBrains Mono, monospace">{hm(t1)}</text>
      </svg>
    </>
  );
}

/** 步骤条按可用的宽放大（最多 1.5 倍），大屏远处也看得清 */
function Fit({ children }: { children: React.ReactNode }) {
  const outer = useRef<HTMLDivElement>(null);
  const inner = useRef<HTMLDivElement>(null);
  const [s, setS] = useState(1);
  const [h, setHgt] = useState(150);
  useLayoutEffect(() => {
    const o = outer.current, i = inner.current;
    if (!o || !i) return;
    const measure = () => {
      const natural = i.scrollWidth || 1;
      const k = Math.max(0.5, Math.min(1.5, o.clientWidth / natural));
      setS(k);
      setHgt(i.scrollHeight * k);
    };
    const ro = new ResizeObserver(measure);
    ro.observe(o);
    ro.observe(i);
    measure();
    return () => ro.disconnect();
  }, []);
  return (
    <div ref={outer} style={{ ...css("flex: 1; min-width: 0; position: relative; overflow: hidden"), height: h }}>
      <div ref={inner} style={{ ...css("position: absolute; left: 0; top: 0; transform-origin: 0 0; width: max-content"), transform: `scale(${s})` }}>{children}</div>
    </div>
  );
}

