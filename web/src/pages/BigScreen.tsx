import { useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import { api } from "../api/rest";
import { focusRun, useActiveRuns, useLive, useRuntimeLost, useTagSubscription } from "../api/live";
import type { AlarmDto, AlarmRuleDto, DeploymentDto, DoeDto, DoeSurfaceDto, FlowDefinition, InterlocksDto, MaterialDto, MaterialOutlookDto } from "../api/types";
import { TERMINAL } from "../api/types";
import { displayOf, readCanvas, type Canvas, type Raw } from "../canvas/archive";
import { duration, num } from "../app/format";
import { t as tt } from "../i18n";
import { activeOf, C, currentIter, indexFlow, isActive, loopTotal, runLook, stepLook, type StepCtx } from "./run/model";
import { numberSteps } from "./FlowRun";
import { useFinishEstimate } from "../app/estimate";
import { label, pickMain, shownTags } from "./canvas/DeviceNode";
import { STATE_WORD } from "./canvas/panel/common";
import { vfmt } from "./doe/ui";
import { CSS } from "./screen/style";
import { activeAlarm, Scene, sceneDevices, TPLS, type Tpl } from "./screen/scene";
import { DoePanel, mainSteps, MaterialsBlock, Sh, SiteBlock, StepLine, TodoBlock, TrendPanel, type Curve, type Pair, type Todo } from "./screen/panels";

/**
 * 投放到大屏（#/screen）：驾驶舱。深色，整页就是大屏，只显示，不能操作。
 * 设计稿：docs/design/cockpit/驾驶舱-H.html（2026-12-28 用户定的：3D 现场铺满，两侧浮面板；做进来替换原来「画布 + 需要注意」的那一版）。
 * 中间是按工艺画布上的设备自动搭出来的 3D 现场（读数是每台设备「画布上显示」里勾的那些；场景有四套，左上角的按钮换）；
 * 左面板：这次运行是某个 DOE 里的一组时讲优化（做到第几组、结果走势、响应面），不是时画几路主读数最近 30 分钟的曲线；
 * 右面板：待处理（等人的交互、没结束的报警、断了的设备）、物料余量、现场状态；中间下面：流程走到哪一步。
 * 设计稿里有、现在没有数据的没画（用户选的「先不显示」）：小桐的判断和值守时间轴、无人值守多久、物料几点用完、可燃气体、通风风速、门禁、收率目标。
 * 顶栏「投放到大屏」在新窗口打开这一页，拖到大屏上按 F11 全屏。
 */

const WEEK = ["周日", "周一", "周二", "周三", "周四", "周五", "周六"];
const p2 = (n: number) => String(n).padStart(2, "0");
/** 运行状态的颜色：run/model 里是浅色页面用的色值，这里换成深色底上的那一套 */
const ON_DARK: Record<string, string> = { [C.green]: "var(--green)", [C.amber]: "var(--amber)", [C.red]: "var(--red)", [C.ink]: "var(--text)", [C.muted]: "var(--muted)" };
/** 要人来处理的交互（倒计时、等稳定、等条件这几种是流程自己在等，不算） */
const HUMAN = ["ErrorDecision", "Recovery", "SampleWait"];

function useNow(ms: number): number {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    const h = setInterval(() => setNow(Date.now()), ms);
    return () => clearInterval(h);
  }, [ms]);
  return now;
}

/** 隔一会儿取一次；取不到就留着上次的，5 秒后再试（不等到下一轮：报警限值一分钟才取一次，头一次没取到会空一分钟） */
function usePoll<T>(get: () => Promise<T>, everyMs: number): T | null {
  const [v, setV] = useState<T | null>(null);
  useEffect(() => {
    let off = false, t = 0;
    const load = () => get().then(
      (x) => { if (!off) { setV(x); t = window.setTimeout(load, everyMs); } },
      () => { if (!off) t = window.setTimeout(load, Math.min(5000, everyMs)); });
    void load();
    return () => { off = true; window.clearTimeout(t); };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [everyMs]);
  return v;
}

/**
 * 这次运行是哪个 DOE 里的一组：运行本身不记 DOE，所以到进行中 / 暂停着的 DOE 里找哪一组的运行编号是它。
 * 两组之间（上一组做完、下一组还没开始）留着上一次找到的那个 DOE，不然左面板会来回换。
 */
function useRunDoe(runId: string | null, between: boolean): { doe: DoeDto | null; surface: DoeSurfaceDto | null } {
  const [doe, setDoe] = useState<DoeDto | null>(null);
  const [surface, setSurface] = useState<DoeSurfaceDto | null>(null);
  const stick = useRef<string | null>(null);
  useEffect(() => {
    let off = false;
    const load = async () => {
      try {
        const list = await api.doeList();
        // 进行中 / 暂停着的都看；刚做完、停了的也看最近 3 个（最后一组做完以后大屏上还是它的结果，不是一做完就换成读数曲线）
        const live = list.filter((x) => x.status === "Running" || x.status === "Paused" || x.id === stick.current);
        const recent = list.filter((x) => (x.status === "Done" || x.status === "Stopped") && !live.includes(x))
          .sort((a, b) => (b.endedAt ?? b.startedAt ?? "").localeCompare(a.endedAt ?? a.startedAt ?? "")).slice(0, 3);
        const ids = [...live, ...recent].slice(0, 8).map((x) => x.id);
        const all = (await Promise.all(ids.map((id) => api.doe(id).catch(() => null)))).filter((x): x is DoeDto => !!x);
        if (off) return;
        const hit = (runId ? all.find((x) => x.trials.some((t) => t.runId === runId)) : undefined) ?? (between ? all.find((x) => x.id === stick.current) : undefined) ?? null;
        stick.current = hit?.id ?? null;
        setDoe(hit);
      } catch { /* 取不到：留着上次的 */ }
    };
    void load();
    const t = setInterval(load, 5000);
    return () => { off = true; clearInterval(t); };
  }, [runId, between]);
  const id = doe?.id ?? null, xk = doe?.variables[0]?.key ?? null, yk = doe?.variables[1]?.key ?? null;
  const doneCount = doe?.trials.filter((t) => t.status === "Done").length ?? 0;
  useEffect(() => {
    if (!id || !xk || !yk) { setSurface(null); return; }
    let off = false;
    api.doeSurface(id, xk, yk).then((s) => { if (!off) setSurface(s); }, () => { if (!off) setSurface(null); });
    return () => { off = true; };
  }, [id, xk, yk, doneCount]);
  return { doe, surface };
}

/** 读数报警的方向：报警的 key 是 "tag:{Tag}:{High|Low}:{规则ID}" */
export function directionOf(a: AlarmDto): "High" | "Low" | null {
  const m = a.key.match(/:(High|Low):[^:]*$/);
  return m ? (m[1] as "High" | "Low") : null;
}

const sceneKey = (project: string | null) => "mc.screen.scene." + (project ?? "");
function savedTpl(project: string | null): Tpl {
  try {
    const v = localStorage.getItem(sceneKey(project));
    return TPLS.some((x) => x.key === v) ? (v as Tpl) : "line";
  } catch { return "line"; }
}

export function BigScreen() {
  const [flow, setFlow] = useState<FlowDefinition | null>(null);
  const [dep, setDep] = useState<DeploymentDto | null>(null);
  const [canvas, setCanvas] = useState<Canvas | null>(null);
  const [project, setProject] = useState<string | null>(null);
  const [err, setErr] = useState<string | null>(null);
  const [loaded, setLoaded] = useState(false);
  const run = useLive((s) => s.run);
  const nodes = useLive((s) => s.nodes);
  const interactions = useLive((s) => s.interactions);
  const devices = useLive((s) => s.devices);
  const alarms = useLive((s) => s.alarms);
  const beat = useLive((s) => s.lastHeartbeat);
  const lost = useRuntimeLost();
  const now = useNow(1000);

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
          if (!off) {
            setCanvas(readCanvas((typeof raw === "string" ? JSON.parse(raw) : raw) as Raw));
            setProject(id);
          }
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

  const info = useMemo(() => (flow ? indexFlow(flow) : {}), [flow]);
  const stepNo = useMemo(() => (flow ? numberSteps(flow.nodes) : {}), [flow]);
  const steps = useMemo(() => (flow ? mainSteps(flow) : []), [flow]);
  const sameFlow = !!run && !!flow && run.flowId === flow.flowId;
  const ctx: StepCtx = useMemo(() => {
    const r = sameFlow ? run : null;
    const ns = r ? nodes : {};
    const actives = activeOf(r, ns);
    const tops = actives.map((a) => info[a.nodeId]?.top).filter((x): x is number => x != null);
    return { run: r, nodes: ns, info, active: new Set(actives.map((a) => a.nodeId)), actives, activeTop: tops.length ? Math.min(...tops) : -1, live: true };
  }, [run, nodes, info, sameFlow]);

  // ---- 场景：画布上的设备、现在这一步用到的设备 ----
  const devs = useMemo(() => (canvas ? sceneDevices(canvas) : []), [canvas]);
  const subIds = useMemo(() => [...new Set([...(flow?.deviceIds ?? []), ...devs.map((d) => d.id)])].sort(), [flow, devs]);
  useTagSubscription(subIds);
  const lookKey = ctx.actives.flatMap((a) => {
    const n = info[a.nodeId]?.node;
    return n?.kind === "deviceCommand" ? [n.deviceId] : n?.kind === "hold" ? n.deviceIds : [];
  }).sort().join(",");
  const look = useMemo(() => new Set(lookKey ? lookKey.split(",") : []), [lookKey]);
  const [tpl, setTpl] = useState<Tpl>("line");
  const [picking, setPicking] = useState(false);
  useEffect(() => { setTpl(savedTpl(project)); }, [project]);
  const choose = (k: Tpl) => {
    setTpl(k);
    setPicking(false);
    try { localStorage.setItem(sceneKey(project), k); } catch { /* 存不了就只管这一次 */ }
  };

  // ---- 别处取来的：DOE、物料、联锁、报警限值 ----
  const { doe, surface } = useRunDoe(sameFlow ? shownId : null, !run || TERMINAL.includes(run.state));
  const mats = usePoll(() => Promise.all([api.materials(), api.materialNeeds()]), 15000) as [{ items: MaterialDto[] }, { materials: MaterialOutlookDto[] }] | null;
  const locks = usePoll<InterlocksDto>(() => api.interlocks(), 5000);
  const rules = usePoll<AlarmRuleDto[]>(() => api.alarmRules(), 60000);

  // ---- 曲线：设了报警限值的读数（右面板「现场状态」，最多 3 路）；每台设备的主读数（左面板，最多 4 路，不和右面板重复） ----
  const act = useMemo(() => alarms.filter(activeAlarm).sort((a, b) => rank(a) - rank(b) || b.raisedAt.localeCompare(a.raisedAt)), [alarms]);
  const curves = useMemo(() => {
    const cls = (tag: string): Curve["cls"] => {
      const a = act.find((x) => x.tag === tag);
      return a ? (a.priority === "Critical" ? "r" : a.priority === "Warning" ? "w" : "") : "";
    };
    const limitOf = (tag: string) => {
      const r = (rules ?? []).filter((x) => x.enabled && x.tag === tag).sort((a, b) => (a.direction === "High" ? 0 : 1) - (b.direction === "High" ? 0 : 1))[0];
      return r ? { direction: r.direction, limit: r.limit } : null;
    };
    const tagOf = (tag: string) => devices.flatMap((d) => d.tags).find((t) => t.tag === tag);
    const mine = new Set(devs.map((d) => d.id));
    const site: Curve[] = [];
    for (const r of rules ?? []) {
      if (!r.enabled || site.length >= 3 || site.some((c) => c.tag === r.tag)) continue;
      const t = tagOf(r.tag);
      if (!t || !t.deviceId || !mine.has(t.deviceId)) continue;
      site.push({ tag: r.tag, name: label(t), unit: t.unit ?? "", limit: limitOf(r.tag), cls: cls(r.tag) });
    }
    const main: Curve[] = [];
    if (canvas) for (const d of devs) {
      if (main.length >= 4) break;
      const live = devices.find((x) => x.id === d.id);
      if (!live) continue;
      const disp = displayOf(canvas, d.id);
      const shown = shownTags(live.tags, disp.selected).filter((t) => typeof t.value === "number").map((t) => ({ tag: t, text: "", color: "", note: null }));
      const m = pickMain(shown, disp.main);
      if (!m || site.some((c) => c.tag === m.tag.tag)) continue;
      main.push({ tag: m.tag.tag, name: `${d.name} · ${label(m.tag)}`, unit: m.tag.unit ?? "", limit: limitOf(m.tag.tag), cls: cls(m.tag.tag) });
    }
    return { site, main };
  }, [rules, devices, devs, canvas, act]);
  // 画曲线的读数、在报警的读数也订阅上（设备可能不在这个流程里）
  const extraTags = useMemo(() => [...new Set([...curves.site.map((c) => c.tag), ...curves.main.map((c) => c.tag), ...act.map((a) => a.tag).filter((t): t is string => !!t)])].sort(), [curves, act]);
  useTagSubscription([], extraTags);

  // ---- 面板盖住场景多宽：告诉场景只往中间剩下的那块里排 ----
  const root = useRef<HTMLDivElement>(null);
  const [pad, setPad] = useState("0,0,0,0");
  const hasFlow = !!flow;
  useLayoutEffect(() => {
    const el = root.current, wm = el?.querySelector(".wm");
    if (!el || !wm) return;
    const measure = () => {
      const a = el.getBoundingClientRect(), h = el.querySelector(".wh")?.getBoundingClientRect();
      const side = el.querySelectorAll(".wm > .wp"), bottom = el.querySelector(".wz > .wp")?.getBoundingClientRect();
      if (!h || side.length < 2 || !bottom) return;
      const L = side[0].getBoundingClientRect(), R = side[side.length - 1].getBoundingClientRect();
      setPad([L.right - a.left + 4, a.right - R.left + 4, h.bottom - a.top - 6, a.bottom - bottom.top + 6].map(Math.round).join(","));
    };
    measure();
    const ro = new ResizeObserver(measure);
    ro.observe(wm);
    const bottomPanel = el.querySelector(".wz > .wp");
    if (bottomPanel) ro.observe(bottomPanel);
    window.addEventListener("resize", measure);
    return () => { ro.disconnect(); window.removeEventListener("resize", measure); };
  }, [hasFlow, loaded]);

  // 「预计做完」（hook 放在提前 return 前面）
  const finish = useFinishEstimate(ctx.run, now);
  if (!loaded) return <Frame><div className="wbg"><div className="none">{tt("正在读取…")}</div></div></Frame>;
  if (!flow) {
    return (
      <Frame>
        <div className="wbg">
          <div className="none">
            <span className="ms line" aria-hidden="true">{"cast"}</span>
            <div style={{ fontSize: 22, fontWeight: 600, color: "var(--text)" }}>{err ? tt("读不到部署的流程") : tt("这台 Runtime 还没有部署流程")}</div>
            <div style={{ marginTop: 6 }}>{err ?? tt("在现场工作站部署一个项目以后，这里会显示它的运行情况")}</div>
          </div>
        </div>
      </Frame>
    );
  }

  const r = ctx.run;
  const look0 = runLook(r, interactions);
  // 现在这一步：最里面那层、真正在做的（循环这些「框」不算）
  const isBox = (id: string) => ["loop", "if", "parallel", "hold"].includes(info[id]?.node.kind ?? "");
  const actives = [...ctx.actives].sort((a, b) => b.path.split("/").length - a.path.split("/").length);
  const leaf = actives.find((a) => !isBox(a.nodeId) && !actives.some((o) => o !== a && o.path.startsWith(a.path + "/"))) ?? null;
  const loop = leaf ? info[leaf.nodeId]?.loop ?? null : null;
  const iter = loop ? currentIter(loop.path, r, ctx.nodes) : null;
  const total = loop ? loopTotal(loop.node) : null;
  const start = r ? new Date(r.startedAt).getTime() : 0;
  const end = r?.endedAt ? new Date(r.endedAt).getTime() : now;
  // 做完几步和「第几步」用同一套编号（和运行页一样：开始算第 1 步，并行、判断里面的也各算一步）；下面那条只画主线上的步骤，点数会比它少
  const ids = Object.keys(info);
  const doneSteps = ids.filter((id) => stepLook(id, ctx) === "done").length + (r ? 1 : 0);
  const allSteps = ids.length + 1;
  const d = new Date(now);
  // 在线台数只数这个项目用到的设备（Runtime 里可能还挂着别的）
  const mineDevices = subIds.length ? devices.filter((x) => subIds.includes(x.id)) : devices;
  const online = mineDevices.filter((x) => x.state === "Connected").length;
  const fresh = beat ? Math.max(0, Math.round((now - beat) / 1000)) : null;
  const pausedAt = r?.pause?.at ? new Date(r.pause.at).getTime() : null;
  const stepText = leaf ? (stepNo[leaf.nodeId] ? `第 ${stepNo[leaf.nodeId]} 步 · ${leaf.displayName}` : leaf.displayName)
    : r?.state === "Paused" ? "停在两步之间" : r && isActive(r) ? "两步之间" : r ? "这次运行已经结束" : "还没开始";
  const trial = doe && r ? doe.trials.find((t) => t.runId === r.runId) ?? null : null;

  // ---- 待处理 ----
  const since = (iso: string | null | undefined) => (iso ? duration(now - new Date(iso).getTime()) : undefined);
  const todos: Todo[] = [];
  const asking = interactions.filter((i) => (!r || i.runId === r.runId) && HUMAN.includes(i.kind));
  for (const i of asking) {
    const left = i.deadline ? new Date(i.deadline).getTime() - now : null;
    todos.push({ key: i.interactionId, sev: i.kind === "ErrorDecision" ? "r" : "w", title: i.title, sub: i.message, big: left != null && left > 0 ? duration(left) : undefined, bigNote: left != null && left > 0 ? "还剩" : undefined, when: since(i.createdAt) });
  }
  for (const a of act) {
    const dir = directionOf(a);
    const title = [a.deviceName, a.tag ? a.tag.split(".").pop() : null].filter(Boolean).join(" · ") || a.title;
    todos.push({
      key: a.id, sev: a.priority === "Critical" ? "r" : a.priority === "Warning" ? "w" : "i", title,
      // 读数报警说超了哪条线；别的报警（物料快用完、DOE 停了……）标题就是报警的那句话，下面写它的细节
      sub: dir && a.limit != null ? `${dir === "High" ? "超上限" : "低于下限"} ${num(a.limit)}${a.unit ? " " + a.unit : ""}` : title === a.title ? a.rule || a.context || "" : a.title,
      big: a.value != null ? `${num(a.value)}${a.unit ? " " + a.unit : ""}` : undefined, bigNote: a.value != null ? "报警时" : undefined, when: since(a.raisedAt),
    });
  }
  // 已经恢复、还没人确认的报警也算一项（「现场状态」里的「未确认报警」数的也有它们）
  for (const a of alarms.filter((x) => x.state === "ReturnedUnacked" && !x.shelved)) {
    todos.push({ key: a.id, sev: "i", title: [a.deviceName, a.tag ? a.tag.split(".").pop() : null].filter(Boolean).join(" · ") || a.title, sub: "已经恢复，还没确认", when: since(a.raisedAt) });
  }
  const withAlarm = new Set(act.map((a) => a.deviceId).filter(Boolean));
  for (const id of subIds) {
    const x = devices.find((v) => v.id === id);
    if (x && x.state !== "Connected" && !withAlarm.has(x.id)) todos.push({ key: "dev-" + x.id, sev: x.state === "Faulted" ? "r" : "w", title: x.name, sub: STATE_WORD[x.state] ?? x.state, when: since(x.lastChangeAt) });
  }
  if (r?.state === "Paused" && r.pause && !asking.length) todos.push({ key: "pause", sev: "w", title: "流程已暂停", sub: r.pause.reason || (r.pause.manual ? `${r.pause.by ?? "有人"}停的，没写为什么` : "出错后自动停下的"), when: since(r.pause.at) });
  if (r?.waiting) todos.push({ key: "wait", sev: "w", title: "在等设备", sub: r.waiting.heldBy.length ? `${r.waiting.heldBy.join("、")} 占着` : "前面还有别的实验在用", when: since(r.waiting.since) });
  if (doe) {
    const wait = doe.trials.filter((t) => t.status === "AwaitResult").map((t) => t.no);
    if (wait.length) todos.push({ key: "doe-fill", sev: "w", title: `第 ${wait.join("、")} 组等填结果`, sub: doe.name });
    if (doe.held) todos.push({ key: "doe-held", sev: "w", title: "DOE 停着", sub: doe.held });
  }
  const order = { r: 0, w: 1, i: 2 };
  todos.sort((a, b) => order[a.sev] - order[b.sev]);

  // ---- 现场状态的几项 ----
  const enabled = (locks?.rules ?? []).filter((x) => x.enabled).map((x) => x.number);
  const lockStates = (locks?.states ?? []).filter((s) => enabled.includes(s.number));
  const tripped = lockStates.filter((s) => s.state === "Tripped" || s.state === "AwaitReset").length;
  const bypassed = lockStates.filter((s) => s.bypass).length;
  const armed = lockStates.filter((s) => (s.state === "Armed" || s.state === "Counting") && !s.bypass).length;
  const unacked = alarms.filter((a) => (a.state === "ActiveUnacked" || a.state === "ReturnedUnacked") && !a.shelved).length;
  const pairs: Pair[] = [
    { name: "安全联锁", value: !locks ? "—" : !enabled.length ? "没设" : tripped ? `${tripped} 条动作了` : bypassed ? `${bypassed} 条旁路着` : `${armed} / ${enabled.length}`, cls: tripped ? "r" : bypassed ? "w" : "" },
    { name: "未确认报警", value: String(unacked), cls: unacked ? "w" : "" },
    { name: "设备在线", value: `${online} / ${mineDevices.length}`, cls: online < mineDevices.length ? "w" : "" },
    { name: "读数更新", value: fresh == null ? "—" : `${fresh} s 前`, cls: lost ? "w" : "" },
  ];
  const bad = pairs.filter((p) => p.cls === "w" || p.cls === "r").length + curves.site.filter((c) => c.cls).length;

  return (
    <Frame innerRef={root}>
      <Scene canvas={canvas} tpl={tpl} lost={lost} look={look} pad={pad} />
      <div className="wh">
        <div className="wl">
          <button type="button" className="wb" title={tt("换一套场景")} aria-label={tt("换一套场景")} onClick={() => setPicking((v) => !v)}><span className="ms line" aria-hidden="true">{"view_in_ar"}</span></button>
          <img src="/design/logo-htlab.svg" alt="HTLAB" />
          <span className="md" style={{ color: ON_DARK[look0.color] ?? look0.color }}><i></i>{tt(look0.text)}</span>
          {r ? <span>{tt(r.endedAt ? "用了" : "已运行")} <b>{duration(end - start)}</b></span> : null}
          {finish ? <span title={tt(finish.title)} style={finish.late ? { color: "var(--amber)" } : undefined}>{tt("预计做完")} <b style={finish.late ? { color: "var(--amber)" } : undefined}>{tt(finish.text)}</b></span> : null}
          {pausedAt && r?.state === "Paused" ? <span style={{ color: "var(--amber)" }}>{tt("已停")} <b style={{ color: "var(--amber)" }}>{duration(now - pausedAt)}</b></span> : null}
        </div>
        <div className="wc" title={tt(`工艺 · ${flow.projectName ?? dep?.projectName ?? "—"}`)}>
          <h1>{doe ? `${flow.name} · ${doe.name}` : flow.name}</h1>
          <p>
            {trial && doe ? <>{tt("第")} <b className="m">{`${trial.no} / ${doe.maxTrials}`}</b> {tt("组")}{doe.variables.slice(0, 3).map((v) => (trial.params[v.key] != null ? <span key={v.key}>{" · "}<b className="m">{`${vfmt(v, trial.params[v.key])}${v.unit ? " " + v.unit : ""}`}</b></span> : null))}{" · "}</> : null}
            <b>{tt(stepText)}</b>
            {iter != null ? <>{" · "}{tt(total ? `重复第 ${iter + 1} / ${total} 遍` : `重复第 ${iter + 1} 遍`)}</> : null}
          </p>
        </div>
        <div className="wr">
          <span className={"ol" + (online < mineDevices.length ? " w" : "")}><i></i>{tt(`${online} / ${mineDevices.length} 在线`)}</span>
          <span className="clk"><b>{`${p2(d.getHours())}:${p2(d.getMinutes())}`}</b><small>{tt(`${d.getMonth() + 1} 月 ${d.getDate()} 日 ${WEEK[d.getDay()]}`)}</small></span>
        </div>
      </div>
      {picking ? (
        <div className="pick" role="menu">
          {TPLS.map((x) => (
            <button type="button" key={x.key} role="menuitemradio" aria-checked={x.key === tpl} onClick={() => choose(x.key)}>
              <b>{tt(x.name)}</b>{x.key === tpl ? <span className="ms" aria-hidden="true">{"check"}</span> : null}<small>{tt(x.hint)}</small>
            </button>
          ))}
          <p>{tt("设备怎么摆是按工艺画布上的设备和工艺区自动排的；选的哪一套只记在这台电脑上")}</p>
        </div>
      ) : null}
      {lost ? <div className="lost" role="alert">{tt("和 Runtime 失联了：读数和状态可能是旧的，正在重新连接")}</div> : null}
      <div className="wm">
        {doe ? <DoePanel d={doe} surface={surface} /> : <TrendPanel curves={curves.main} lost={lost} />}
        <div className="wz">
          <section className="wp">
            <Sh title="流程" sub={tt(!r ? `共 ${allSteps} 步` : r.state === "Completed" ? `都做完了 · 共 ${allSteps} 步` : isActive(r) ? `做完 ${doneSteps} 步 · 还剩 ${Math.max(0, allSteps - doneSteps)} 步` : `做了 ${doneSteps} 步 · 没做完`)}
              right={r && isActive(r) ? <span className="now"><i style={{ background: ON_DARK[look0.color] ?? look0.color }}></i>{tt(stepText)}</span> : null} />
            <StepLine steps={steps} ctx={ctx} />
          </section>
        </div>
        <aside className="wp fitc">
          <TodoBlock items={todos} />
          <MaterialsBlock items={mats ? mats[0].items : null} outlook={mats ? mats[1].materials : []} />
          <SiteBlock curves={curves.site} pairs={pairs} bad={bad} lost={lost} />
        </aside>
      </div>
    </Frame>
  );
}

function rank(a: AlarmDto): number {
  return a.priority === "Critical" ? 0 : a.priority === "Warning" ? 1 : 2;
}

/** 整页：铺满窗口，最小 1280 宽（设计稿按 1920×1080 画的）。深色的那一套颜色只在这一块里 */
function Frame({ children, innerRef }: { children: React.ReactNode; innerRef?: React.Ref<HTMLDivElement> }) {
  return (
    <div className="ck" ref={innerRef}>
      <style>{CSS}</style>
      {children}
    </div>
  );
}
