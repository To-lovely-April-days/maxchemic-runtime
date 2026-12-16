import { HubConnection, HubConnectionBuilder, HubConnectionState, LogLevel } from "@microsoft/signalr";
import { useEffect, useSyncExternalStore } from "react";
import { api, sessionLost, terminalId, token } from "./rest";
import type {
  AlarmDto, ControlMeDto, ControlStateDto, DeviceDto, DeviceStatusChangedDto, FlowRunDto, InteractionRequestDto, InteractionResolvedDto, NodeStatusChangedDto,
  RunProgressDto, RuntimeHeartbeatDto, TagDto, VariableChangedDto,
} from "./types";

/**
 * 和 Runtime 的实时连接（SignalR /hubs/runtime，架构 4.8.2）。整个界面共用一条连接、一份状态。
 * 连上 / 重连后先用 REST 取全量（当前运行、待回复的交互、设备、订阅的 Tag 快照），再收增量。
 * 心跳超过 12 秒没收到算「和 Runtime 失联」：界面上所有读数要变灰（数据可能是旧的）。
 */
export type LiveState = {
  connection: "connecting" | "online" | "offline";
  lastHeartbeat: number | null;
  /**
   * 正在看的那次运行（运行页、总览按它显示）。几个实验同时跑时，在运行页点哪个看哪个（focusRun）；
   * 没点过的话跟着最新开始的那个走，看着的那个还在跑就不被别的实验打断。
   */
  run: FlowRunDto | null;
  /** 没结束的运行（几个实验同时跑时有几个），按开始时间排 */
  active: FlowRunDto[];
  /** 当前运行里每个节点最近一次的状态（按节点 ID） */
  nodes: Record<string, NodeStatusChangedDto>;
  variables: Record<string, unknown>;
  interactions: InteractionRequestDto[];
  devices: DeviceDto[];
  tags: Record<string, TagDto>;
  /** 没结束的报警（含屏蔽中的、恢复了没确认的） */
  alarms: AlarmDto[];
  /** 控制权在谁手里（推送 ControlChanged） */
  control: ControlStateDto | null;
  /** 这个终端：是不是现场、现在能不能操作、为什么不能（控制权变了以后重新取） */
  me: ControlMeDto | null;
};

const HEARTBEAT_LOST_MS = 12000;

let state: LiveState = {
  connection: "connecting", lastHeartbeat: null, run: null, active: [], nodes: {}, variables: {}, interactions: [], devices: [], tags: {}, alarms: [], control: null, me: null,
};
const listeners = new Set<() => void>();
// 人点过要看的那次运行（focusRun / setRun）：别的实验的变化不把它换掉
let pinned: string | null = null;
function set(patch: Partial<LiveState> | ((s: LiveState) => Partial<LiveState>)) {
  state = { ...state, ...(typeof patch === "function" ? patch(state) : patch) };
  notify();
}

// 一帧里来多少条消息（读数一批、节点状态、进度……）界面只重画一次：状态马上改，通知攒到下一帧发。
// 窗口被挡住、在后台时浏览器会把动画帧降到很慢甚至不给，所以同时放一个 100 ms 的定时器，谁先到算谁。
let notifyQueued = false;
function notify() {
  if (notifyQueued) return;
  notifyQueued = true;
  let done = false;
  const run = () => { if (done) return; done = true; notifyQueued = false; listeners.forEach((l) => l()); };
  if (typeof requestAnimationFrame === "function") requestAnimationFrame(run);
  setTimeout(run, 100);
}

// ---- Tag 订阅（引用计数：页面挂上时订阅，卸下时取消） ----
const deviceSubs = new Map<string, number>();
const tagSubs = new Map<string, number>();

let conn: HubConnection | null = null;

function connection(): HubConnection {
  if (conn) return conn;
  conn = new HubConnectionBuilder()
    // 连接要登录：凭证由 accessTokenFactory 带上（WebSocket 时放在 access_token 查询参数里）
    .withUrl("/hubs/runtime", { accessTokenFactory: () => token() ?? "" })
    .withAutomaticReconnect({ nextRetryDelayInMilliseconds: (c) => Math.min(10000, 1000 * 2 ** Math.min(c.previousRetryCount, 4)) })
    .configureLogging(LogLevel.Warning)
    .build();

  conn.on("RuntimeHeartbeat", (_: RuntimeHeartbeatDto) => set({ lastHeartbeat: Date.now() }));
  conn.on("RunStateChanged", (run: FlowRunDto) =>
    set((s) => {
      const active = upsertActive(s.active, run);
      // 人点过要看的那次结束了：不再钉着它（之后新开始的实验照常换过去看）
      if (pinned === run.runId && ended(run)) pinned = null;
      if (!s.run || s.run.runId === run.runId) return { run, active };
      // 只有新开始的实验（Starting）才把看的换过去，而且人点着在看、还没结束的那个不换；别的实验暂停、做完都不打扰
      const keep = pinned === s.run.runId && !ended(s.run);
      return run.state !== "Starting" || keep ? { active } : { run, active, nodes: {}, variables: {} };
    }));
  conn.on("ProgressChanged", (p: RunProgressDto) =>
    set((s) => ({
      active: s.active.map((r) => (r.runId === p.runId ? { ...r, completedNodes: p.completedNodes, totalNodes: p.totalNodes } : r)),
      ...(s.run && s.run.runId === p.runId ? { run: { ...s.run, completedNodes: p.completedNodes, totalNodes: p.totalNodes } } : {}),
    })));
  conn.on("NodeStatusChanged", (e: NodeStatusChangedDto) =>
    set((s) => (s.run && s.run.runId !== e.runId ? {} : { nodes: { ...s.nodes, [e.nodeId]: e } })));
  conn.on("VariableChanged", (e: VariableChangedDto) =>
    set((s) => (s.run && s.run.runId !== e.runId ? {} : { variables: { ...s.variables, [e.name]: e.value } })));
  conn.on("InteractionRequested", (r: InteractionRequestDto) =>
    set((s) => ({ interactions: [...s.interactions.filter((i) => i.interactionId !== r.interactionId), r] })));
  conn.on("InteractionResolved", (r: InteractionResolvedDto) =>
    set((s) => ({ interactions: s.interactions.filter((i) => i.interactionId !== r.interactionId) })));
  conn.on("DeviceStatusChanged", (e: DeviceStatusChangedDto) =>
    set((s) => ({ devices: s.devices.map((d) => (d.id === e.deviceId ? { ...d, state: e.state, driverStatus: e.driverStatus, lastError: e.lastError } : d)) })));
  // 设备重新部署了：旧的 Tag 已经被删（TagsRemoved），重新取设备列表，并重新订阅拿一份新的快照
  conn.on("DevicesChanged", () => void refreshDevices().then(resubscribe));
  conn.on("ControlChanged", (c: ControlStateDto) => {
    set({ control: c });
    void refreshMe();
  });
  conn.on("AlarmChanged", (a: AlarmDto) =>
    set((s) => ({ alarms: a.state === "Ended" ? s.alarms.filter((x) => x.id !== a.id) : [...s.alarms.filter((x) => x.id !== a.id), a] })));
  conn.on("TagsUpdated", (tags: TagDto[]) => mergeTags(tags));
  // 登录作废了（退出、被停用、密码被重设、到期）：回登录页
  // 门禁：连上 / 断了 / 同步情况变了、来了一条进出记录 → 发窗口事件，开着的页面自己再取
  conn.on("AccessChanged", () => { window.dispatchEvent(new Event("mc-access")); });
  conn.on("AccessRecord", (r: unknown) => { window.dispatchEvent(new CustomEvent("mc-access-record", { detail: r })); });
  conn.on("SessionEnded", (reason: string) => {
    // 登录页说一次为什么被退出（app/lock.tsx 的 endedReason）
    try { if (reason && reason !== "退出登录了") sessionStorage.setItem("mc.ended", reason); } catch { /* 无所谓 */ }
    sessionLost();
    void conn?.stop();
  });
  conn.on("TagsRemoved", (names: string[]) =>
    set((s) => {
      const t = { ...s.tags };
      names.forEach((n) => delete t[n]);
      return { tags: t };
    }));

  conn.onreconnecting(() => set({ connection: "connecting" }));
  conn.onreconnected(() => void afterConnect());
  conn.onclose(() => {
    set({ connection: "offline" });
    if (token()) setTimeout(start, 3000);
  });
  return conn;
}

/** 按时间戳合并：只用比手里新的值（订阅快照和推送可能先后颠倒）。 */
function mergeTags(tags: TagDto[]) {
  set((s) => {
    const t = { ...s.tags };
    for (const x of tags) {
      const old = t[x.tag];
      if (!old || old.timestamp <= x.timestamp) t[x.tag] = x;
    }
    return { tags: t };
  });
}

async function refreshMe() {
  try {
    set({ me: await api.controlMe() });
  } catch { /* 下次再取 */ }
}

async function refreshDevices() {
  try {
    set({ devices: await api.devices() });
  } catch { /* 下次连上再取 */ }
}

async function afterConnect() {
  set({ connection: "online", lastHeartbeat: Date.now() });
  try {
    // 报到：控制权靠它知道远程终端还在不在（是谁由登录凭证认）
    await conn?.invoke("Hello", terminalId());
    const [control, me] = await Promise.all([api.control(), api.controlMe()]);
    set({ control, me });
  } catch { /* 心跳会告诉我们连没连上 */ }
  try {
    const [latest, active, interactions, alarms] = await Promise.all([api.currentRun(), api.activeRuns().catch(() => [] as FlowRunDto[]), api.pendingInteractions(), api.activeAlarms()]);
    // 重连后接着看原来那个（人点过的、或者还在跑的）；不然看最新开始的
    const keepId = pinned ?? (state.run && active.some((a) => a.runId === state.run!.runId) ? state.run.runId : null);
    const run = keepId ? (active.find((a) => a.runId === keepId) ?? (await api.run(keepId).catch(() => null)) ?? latest) : latest;
    set((s) => ({ run, active, interactions, alarms, ...(run && s.run?.runId !== run.runId ? { nodes: {}, variables: {} } : {}) }));
    if (run) {
      // 刷新 / 重连后：每一步最近一次的状态从运行记录里取（连上以后推来的更新，以推来的为准）
      const [variables, latest] = await Promise.all([api.runVariables(run.runId), api.runNodesLatest(run.runId).catch(() => ({}))]);
      // 每一步留新的那个（断线前留下的可能比记录里的旧）
      set((s) => {
        if (s.run?.runId !== run.runId) return {};
        const nodes = { ...s.nodes };
        for (const [id, e] of Object.entries(latest)) if (!nodes[id] || nodes[id].at < e.at) nodes[id] = e;
        return { variables, nodes };
      });
    }
  } catch { /* 心跳会告诉我们连没连上 */ }
  await refreshDevices();
  await resubscribe();
}

async function resubscribe() {
  const c = conn;
  if (!c || c.state !== HubConnectionState.Connected) return;
  const devices = [...deviceSubs.keys()];
  const tags = [...tagSubs.keys()];
  if (devices.length === 0 && tags.length === 0) return;
  try {
    mergeTags(await c.invoke<TagDto[]>("Subscribe", devices, tags));
  } catch { /* 重连后会再订阅 */ }
}

function start() {
  if (!token()) return;   // 没登录不连；登录以后由 "mc-session" 事件再连
  const c = connection();
  if (c.state !== HubConnectionState.Disconnected) return;
  set({ connection: "connecting" });
  c.start().then(afterConnect, () => {
    set({ connection: "offline" });
    setTimeout(start, 3000);
  });
}

function subscribe(listener: () => void) {
  listeners.add(listener);
  start();
  return () => listeners.delete(listener);
}

// 登录、退出、换人：断开重连，让连接用新的登录
// 只有凭证真的换了才重连。"mc-session" 在「重新取一次我是谁」时也会发（点头像、窗口拿到焦点、每分钟一次），
// 原来那时也断开重连：重连的那一下「和 Runtime 失联」的横条闪出来，把整页往下顶一下又弹回去（2026-12-12 用户说点头像整页抖）。
let connectedAs: string | null = token();
window.addEventListener("mc-session", () => {
  const now = token();
  if (now === connectedAs) return;
  connectedAs = now;
  const c = conn;
  if (c && c.state !== HubConnectionState.Disconnected) void c.stop().then(() => { if (token()) start(); });
  else if (token() && listeners.size > 0) start();
});

// 开发时在控制台看实时状态：__live()
if (import.meta.env.DEV) (window as unknown as { __live: () => LiveState }).__live = () => state;

// 心跳超时：每秒检查一下，让依赖 runtimeLost 的界面刷新
setInterval(() => {
  if (state.lastHeartbeat && Date.now() - state.lastHeartbeat > HEARTBEAT_LOST_MS) listeners.forEach((l) => l());
}, 1000);

/** 整份实时状态（选一部分用 selector，避免无关的刷新）。 */
export function useLive<T>(selector: (s: LiveState) => T): T {
  return useSyncExternalStore(subscribe, () => selector(state));
}

/** 和 Runtime 失联了（连接断了，或者心跳超时）：读数都可能是旧的。 */
export function useRuntimeLost(): boolean {
  return useLive((s) => s.connection !== "online" || (s.lastHeartbeat != null && Date.now() - s.lastHeartbeat > HEARTBEAT_LOST_MS));
}

/** 页面挂上时订阅这些设备 / Tag 的实时值，卸下时取消。值从 useLive(s => s.tags) 取。 */
export function useTagSubscription(deviceIds: string[], tags: string[] = []) {
  const key = JSON.stringify([deviceIds, tags]);
  useEffect(() => {
    deviceIds.forEach((d) => deviceSubs.set(d, (deviceSubs.get(d) ?? 0) + 1));
    tags.forEach((t) => tagSubs.set(t, (tagSubs.get(t) ?? 0) + 1));
    void resubscribe();
    return () => {
      const gone: string[] = [];
      const goneTags: string[] = [];
      deviceIds.forEach((d) => {
        const n = (deviceSubs.get(d) ?? 1) - 1;
        if (n <= 0) { deviceSubs.delete(d); gone.push(d); } else deviceSubs.set(d, n);
      });
      tags.forEach((t) => {
        const n = (tagSubs.get(t) ?? 1) - 1;
        if (n <= 0) { tagSubs.delete(t); goneTags.push(t); } else tagSubs.set(t, n);
      });
      const c = conn;
      if (c?.state === HubConnectionState.Connected && (gone.length || goneTags.length)) void c.invoke("Unsubscribe", gone, goneTags).catch(() => {});
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key]);
}

/**
 * 开始运行后用接口的返回值先把新运行放进来（推送可能还没到）。
 * 同一次运行已经有了就不覆盖：推送比接口返回新（接口返回的是 Starting，推送可能已经是 Running）。
 */
export function setRun(run: FlowRunDto | null) {
  if (run) pinned = run.runId;
  set((s) => {
    if (!run) return { run: null };
    const active = ended(run) || s.active.some((a) => a.runId === run.runId) ? s.active : upsertActive(s.active, run);
    if (s.run && s.run.runId === run.runId) return { active };
    return { run, active, nodes: {}, variables: {} };
  });
}

/** 换着看另一次运行（几个实验同时跑时，运行页上点哪个看哪个）。 */
export async function focusRun(runId: string) {
  pinned = runId;
  if (state.run?.runId === runId) return;
  const run = state.active.find((a) => a.runId === runId) ?? (await api.run(runId));
  if (!run || pinned !== runId) return;   // 等的时候又点了别的
  set({ run, nodes: {}, variables: {} });
  try {
    const [variables, latest] = await Promise.all([api.runVariables(runId), api.runNodesLatest(runId).catch(() => ({}))]);
    set((s) => (s.run?.runId === runId ? { variables, nodes: { ...latest, ...s.nodes } } : {}));
  } catch { /* 推送会补上 */ }
}

/** 要给人看的那次运行：正在看的还没结束就是它，不然是在跑的里面最新开始的，都没有就是正在看的（已经结束的那次）。 */
export function useShownRun(): FlowRunDto | null {
  return useLive((s) => (s.run && !ended(s.run) ? s.run : s.active.length ? s.active[s.active.length - 1] : s.run));
}

/** 没结束的运行（几个实验同时跑时有几个）。 */
export function useActiveRuns(): FlowRunDto[] {
  return useLive((s) => s.active);
}

const ENDED = ["Completed", "Stopped", "Error"];
function ended(r: FlowRunDto) { return ENDED.includes(r.state); }
function upsertActive(list: FlowRunDto[], run: FlowRunDto): FlowRunDto[] {
  const rest = list.filter((x) => x.runId !== run.runId);
  return ended(run) ? rest : [...rest, run].sort((a, b) => a.startedAt.localeCompare(b.startedAt));
}
