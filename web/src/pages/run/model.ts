import type {
  ActiveNodeDto, ErrorPolicy, FlowDefinition, FlowNode, FlowRunDto, InteractionRequestDto, LoopNode, NodeStatusChangedDto, WaitNode,
} from "../../api/types";
import { TERMINAL } from "../../api/types";
import { commandForm, commandIcon, type CommandForm } from "../../flow/commandIcon";
import { num } from "../../app/format";

/** 设计稿里用到的状态色（画板 :root 里的值） */
export const C = {
  ink: "#16181D", green: "#1D9E75", amber: "#BA7517", red: "#C42626", grey: "#C9CDD3", faint: "#9AA1AC", muted: "#6B7280",
};

// ---- 节点树 ----

export type NodeInfo = {
  node: FlowNode;
  /** 和 Runtime 的节点路径同样的写法，循环那一段写成 i*：「3/i*\/1」 */
  path: string;
  /** 外面最近的一层循环（没有就是 null） */
  loop: { node: LoopNode; path: string } | null;
  /** 最外层那个节点在顶层的序号 */
  top: number;
  /** 所在的那一串节点和自己在里面的位置（找「下一步」用） */
  seq: FlowNode[];
  index: number;
  parent: string | null;
};

export function indexFlow(flow: FlowDefinition): Record<string, NodeInfo> {
  const out: Record<string, NodeInfo> = {};
  const walk = (seq: FlowNode[], prefix: string, loop: NodeInfo["loop"], top: number | null, parent: string | null) => {
    seq.forEach((n, i) => {
      const path = prefix ? `${prefix}/${i}` : String(i);
      const t = top ?? i;
      out[n.nodeId] = { node: n, path, loop, top: t, seq, index: i, parent };
      if (n.kind === "loop") walk(n.body, `${path}/i*`, { node: n, path }, t, n.nodeId);
      else if (n.kind === "parallel") n.branches.forEach((b, k) => walk(b, `${path}/b${k}`, loop, t, n.nodeId));
      else if (n.kind === "hold") walk(n.body, `${path}/h`, loop, t, n.nodeId);
      else if (n.kind === "if") {
        walk(n.then, `${path}/then`, loop, t, n.nodeId);
        walk(n.else, `${path}/else`, loop, t, n.nodeId);
      }
    });
  };
  walk(flow.nodes, "", null, null, null);
  return out;
}

/** 路径里某一层循环的第几遍（0 起）：loopPath「3」、path「3/i2/1」→ 2 */
export function iterIn(path: string | undefined, loopPath: string): number | null {
  if (!path || !path.startsWith(loopPath + "/i")) return null;
  const m = /^i(\d+)/.exec(path.slice(loopPath.length + 1));
  return m ? Number(m[1]) : null;
}

/** 循环一共几遍（定次数且是数字才知道） */
export function loopTotal(n: LoopNode): number | null {
  if (n.mode !== "FixedCount" || n.count == null) return null;
  const v = Number(n.count);
  return Number.isFinite(v) && v > 0 ? Math.round(v) : null;
}

/** 循环现在在第几遍（0 起）：从正在做的节点和收到的节点状态里找最大的 i */
export function currentIter(loopPath: string, run: FlowRunDto | null, nodes: Record<string, NodeStatusChangedDto>): number | null {
  let best: number | null = null;
  const see = (p: string | undefined) => {
    const i = iterIn(p, loopPath);
    if (i != null && (best == null || i > best)) best = i;
  };
  run?.activeNodes.forEach((a) => see(a.path));
  Object.values(nodes).forEach((e) => see(e.path));
  return best;
}

/**
 * 正在做的节点。运行状态的推送不一定每次带上 activeNodes，所以再用节点状态推送补：
 * 报了 Running / Retrying 还没报结束的就是在做；运行状态里有、但之后已经报了结束的去掉。
 */
export function activeOf(run: FlowRunDto | null, nodes: Record<string, NodeStatusChangedDto>): ActiveNodeDto[] {
  if (!run || TERMINAL.includes(run.state)) return [];
  const out: ActiveNodeDto[] = [];
  for (const a of run.activeNodes) {
    const ev = nodes[a.nodeId];
    if (ev && ev.status !== "Running" && ev.status !== "Retrying" && ev.at >= a.startedAt) continue;
    out.push(a);
  }
  for (const ev of Object.values(nodes)) {
    if ((ev.status === "Running" || ev.status === "Retrying") && !out.some((a) => a.nodeId === ev.nodeId))
      out.push({ nodeId: ev.nodeId, displayName: ev.displayName, path: ev.path, startedAt: ev.at, background: false });
  }
  return out;
}

// ---- 每一步现在的样子 ----

export type Look = "pending" | "running" | "paused" | "done" | "failed" | "skipped" | "retrying" | "cancelled" | "earlier";

export type StepCtx = {
  run: FlowRunDto | null;
  nodes: Record<string, NodeStatusChangedDto>;
  info: Record<string, NodeInfo>;
  /** 正在做的节点（按 ID） */
  active: Set<string>;
  /** 正在做的节点（运行状态里的 + 节点状态推送里还在做的） */
  actives: ActiveNodeDto[];
  /** 正在做的最外层节点序号（没有就是 -1） */
  activeTop: number;
  live: boolean;
};

export function stepLook(id: string, ctx: StepCtx): Look {
  const { run, nodes, info, active } = ctx;
  if (!run) return "pending";
  const inf = info[id];
  const ev = nodes[id];
  const paused = run.state === "Paused" || run.state === "Pausing";
  if (active.has(id) && (!ev || ev.status === "Running" || ev.status === "Retrying")) {
    if (ev?.status === "Retrying") return "retrying";
    return paused ? "paused" : "running";
  }
  if (inf?.loop && ev) {
    // 循环里的节点每一遍都会报：比现在这一遍早的，算「上一遍的」
    const now = currentIter(inf.loop.path, run, nodes);
    const mine = iterIn(ev.path, inf.loop.path);
    if (now != null && mine != null && mine < now && !TERMINAL.includes(run.state)) return "earlier";
  }
  if (ev) {
    switch (ev.status) {
      case "Running": return active.size === 0 && TERMINAL.includes(run.state) ? "cancelled" : paused ? "paused" : "running";
      case "Retrying": return "retrying";
      case "Succeeded": return "done";
      case "Failed": return "failed";
      case "Skipped": return "skipped";
      case "Cancelled": return "cancelled";
    }
  }
  // 页面是运行到一半才打开的：顶层是一步一步往下走的，排在正在做的那步前面的一定做过了
  if (inf && !inf.loop && inf.parent === null && ctx.activeTop >= 0 && inf.top < ctx.activeTop) return "done";
  return "pending";
}

// ---- 图标、说明 ----

export type Shape = "dark" | "line" | "square" | "diamond";

export function nodeIcon(n: FlowNode): { icon: string; shape: Shape; form?: CommandForm } {
  switch (n.kind) {
    case "parallel": return { icon: "call_split", shape: "dark" };
    case "hold": return { icon: "link", shape: "dark" };
    case "loop": return { icon: "repeat", shape: "dark" };
    case "if": return { icon: "question_mark", shape: "diamond" };
    case "wait": return { icon: n.mode === "Stability" ? "balance" : n.mode === "Condition" ? "hourglass_top" : "timer", shape: "square" };
    case "setVariable": return { icon: "edit_note", shape: "square" };
    case "log": return { icon: "edit_note", shape: "square" };
    case "notify": return { icon: "notifications", shape: "square" };
    case "regulateStart": return { icon: "play_arrow", shape: "dark" };
    case "regulateSet": return { icon: "adjust", shape: "dark" };
    case "regulateStop": return { icon: "stop", shape: "dark" };
    case "regulateWait": return { icon: "hourglass_top", shape: "dark" };
    case "sample": return n.action === "wait" ? { icon: "hourglass_top", shape: "dark" } : { icon: "science", shape: "square" };
    case "end": return { icon: "flag", shape: "dark" };
    case "deviceCommand": return { icon: commandIcon(n.commandName), shape: "line", form: commandForm(n.commandName) };
    // Runtime 比界面新、多了这里不认识的步骤：别让整页空白
    default: return { icon: "help", shape: "square" };
  }
}

const UNIT: Record<WaitNode["unit"], string> = { Milliseconds: "ms", Seconds: "s", Minutes: "min", Hours: "h" };

export function waitText(n: WaitNode): string {
  if (n.mode === "Stability") return "等设备稳定";
  if (n.mode === "Condition") return n.until ? `等到 ${condText(n.until)}` : "等条件";
  return `${n.duration} ${UNIT[n.unit]}`;
}

const OP: Record<string, string> = {
  Equal: "=", NotEqual: "≠", GreaterThan: ">", GreaterThanOrEqual: "≥", LessThan: "<", LessThanOrEqual: "≤",
  Contains: "包含", NotContains: "不包含", StartsWith: "开头是", EndsWith: "结尾是", IsTrue: "是真", IsFalse: "是假", IsEmpty: "是空的", IsNotEmpty: "不是空的",
};
function oneCond(c: { left: string; operator: string; right: string }): string {
  const l = c.left.replace(/^\$/, "");
  return ["IsTrue", "IsFalse", "IsEmpty", "IsNotEmpty"].includes(c.operator) ? `${l} ${OP[c.operator]}` : `${l} ${OP[c.operator] ?? c.operator} ${c.right}`;
}

/** 条件写成一句话；再加的几条用「且 / 或」接上 */
export function condText(c: { left: string; operator: string; right: string; more?: { left: string; operator: string; right: string }[] | null; anyOf?: boolean }): string {
  const first = oneCond(c);
  return c.more?.length ? [first, ...c.more.map(oneCond)].join(c.anyOf ? " 或 " : " 且 ") : first;
}

/** 设备命令要做的事：「设置流量 2」 */
export function commandText(n: FlowNode): string {
  if (n.kind !== "deviceCommand") return "";
  const vals = Object.values(n.parameters);
  return vals.length === 1 ? `${n.commandName} ${vals[0]}` : n.commandName;
}

/** 照设计（没跑时）每一步下面那行小字 */
export function defSub(n: FlowNode): string {
  switch (n.kind) {
    case "deviceCommand": return commandText(n);
    case "wait": return waitText(n);
    case "loop": { const t = loopTotal(n); return t ? `共 ${t} 遍` : n.mode === "Infinite" ? "一直重复" : "按条件重复"; }
    case "parallel": return `${n.branches.length} 路同时`;
    case "hold": return n.urgent ? "连着用 · 急" : "连着用";
    case "setVariable": return `记到 ${n.variable}`;
    case "log": return n.items.length ? `记 ${n.items.length} 样 → 运行记录` : "记备注";
    case "notify": return `发通知「${n.title}」`;
    case "regulateStart": return `开始调节 · 目标 ${n.target}`;
    case "regulateSet": return `目标改成 ${n.target}`;
    case "regulateStop": return "停止调节";
    case "regulateWait": return `等到目标 ± ${n.tolerance}，保持 ${n.holdSeconds} s`;
    case "sample": return n.action === "wait" ? "等样品到位" : n.action === "move" ? "样品移到…（只记）" : n.action === "used" ? "样品用完了" : `新建样品「${n.content ?? n.displayName}」`;
    case "if": return condText(n.condition);
    case "end": return "";
  }
}

/** 出错了怎么办，说人话 */
export function policyText(p: ErrorPolicy): string {
  switch (p.kind) {
    case "Abort": return "停下整个流程，设备进安全态";
    case "Retry": return `隔 ${num(p.retryIntervalSeconds)} s 再试，最多 ${p.retryCount} 次，还不行就停下`;
    case "Continue": return "跳过这一步，接着往下";
    case "PauseForOperator": return "停下来等人决定：再试、跳过还是停止";
  }
}

// ---- 运行状态的字和颜色 ----

export function runLook(run: FlowRunDto | null, interactions: InteractionRequestDto[]): { text: string; color: string } {
  if (!run) return { text: "还没开始", color: C.muted };
  const mine = interactions.filter((i) => i.runId === run.runId);
  if (mine.some((i) => i.kind === "ErrorDecision")) return { text: "出错了 · 等人处理", color: C.red };
  // 在等轮流用的设备（机械手……）
  if (run.waiting && run.state === "Running") return { text: run.waiting.heldBy.includes("要人看") ? "在等设备 · 设备要人看" : "在等设备", color: C.amber };
  if (run.waiting && run.state === "Paused") return { text: "已暂停 · 还在等设备", color: C.amber };
  switch (run.state) {
    case "Starting": return { text: "正在开始", color: C.green };
    case "Running": return { text: "运行中", color: C.green };
    case "Pausing": return { text: "正在暂停", color: C.amber };
    case "Paused": return { text: "已暂停", color: C.amber };
    case "Resuming": return { text: "正在接着跑", color: C.green };
    case "Stopping": return { text: "正在停止", color: C.red };
    case "Completed": return { text: "做完了", color: C.ink };
    case "Stopped": return { text: "已停止", color: C.muted };
    case "Error": return { text: "出错了", color: C.red };
    case "Recovering": return { text: "等待恢复", color: C.amber };
  }
}

export const isActive = (run: FlowRunDto | null) => !!run && !TERMINAL.includes(run.state);

/** 找「下一步」：同一串里的下一个；串完了回到外面一层。循环最后一个节点之后是「回到第一步」。 */
export function nextOf(id: string, info: Record<string, NodeInfo>, iter: number | null): string | null {
  const inf = info[id];
  if (!inf) return null;
  if (inf.index + 1 < inf.seq.length) return inf.seq[inf.index + 1].displayName;
  if (!inf.parent) return null;
  const p = info[inf.parent];
  if (p.node.kind === "loop") {
    const total = loopTotal(p.node);
    if (p.node.body.length && (total == null || (iter != null && iter + 1 < total)))
      return `回到「${p.node.body[0].displayName}」（第 ${iter != null ? iter + 2 : "下"} 遍）`;
  }
  return nextOf(inf.parent, info, null);
}

/** 估算一段字画出来多宽（中文一个字一个字号宽，其余大约 0.58 个） */
export function textWidth(s: string, size: number): number {
  let w = 0;
  for (const ch of s) w += /[⺀-￿]/.test(ch) ? size : size * 0.6;
  return w;
}
