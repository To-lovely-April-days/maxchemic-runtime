import { choiceOf, meaningOf, type CommandParameterDto, type ParameterChoiceDto, type DeviceCommandDto, type FlowDiagnosticDto, type FlowValidationDto } from "../../api/types";
import { commandForm, commandIcon, type CommandForm } from "../../flow/commandIcon";
import { combineOf, moreConds, props, str, timeLimitOf, waitMode, walk, type EditNode, type Raw } from "../../flow/archive";

/**
 * 流程设计器里「怎么说一步」的小工具：图标、谁来做、参数摘要、什么时候算做完。
 * 摘要只用存档里真有的属性和驱动给的参数表，不估时长、不编数。
 */

/** 工艺画布上的一台设备（CanvasDesign.Devices + DeviceDisplayNames） */
export type CanvasDevice = { id: string; type: string; name: string; category: string | null; driverName: string | null };

/** 一种驱动的命令表：还在读 / 读到了 / 读不出来 */
export type CmdState = { list: DeviceCommandDto[] | null; error: string | null };

import type { LoopView } from "../../canvas/loops";
export type Ctx = {
  devices: CanvasDevice[];
  deviceById: Map<string, CanvasDevice>;
  cmds: Record<string, CmdState>;
  /** 按节点 ID 的检查结果 */
  diag: Map<string, FlowDiagnosticDto[]>;
  /** 节点 ID → 第几步（深度优先，从 1 开始） */
  numbers: Map<string, number>;
  nodes: EditNode[];
  validation: FlowValidationDto | null;
  /** 这个项目在工艺画布里定义的控制回路 */
  loops: LoopView[];
};

export function readCanvas(doc: Raw, categories: Record<string, { category: string; name: string }>): CanvasDevice[] {
  const canvas = (doc.CanvasDesign ?? {}) as Raw;
  const list = (Array.isArray(canvas.Devices) ? canvas.Devices : []) as Raw[];
  const names = (canvas.DeviceDisplayNames ?? {}) as Record<string, string>;
  return list.map((d) => {
    const id = str(d.DeviceId);
    const type = str(d.DeviceType);
    return {
      id, type,
      name: names[id] || str(d.DeviceName) || id,
      category: categories[type]?.category ?? null,
      driverName: categories[type]?.name ?? null,
    };
  });
}

export function nodeId(n: EditNode): string {
  return str(n.raw.NodeId);
}

export function title(n: EditNode): string {
  const d = str(n.raw.DisplayName).trim();
  if (d) return d;
  if (n.kind === "device") return str(n.raw.DeviceCommandName, "设备命令");
  return KIND_NAME[n.kind];
}

export const KIND_NAME: Record<EditNode["kind"], string> = {
  device: "设备命令", if: "如果", loop: "重复", parallel: "两路同时", wait: "等待", setVariable: "设变量", end: "结束", log: "记一笔", notify: "发通知", hold: "连着用", sample: "样品", regulate: "调节", unknown: "不认识的步骤",
};

// ---- 图标 ----

// 设备命令的图标和样子：规则在 flow/commandIcon.ts（设计器和运行页共用）
export { commandIcon, commandForm } from "../../flow/commandIcon";

/** 一步的符号：设备命令 = 白圆；逻辑 = 黑圆 / 黑菱形；通用 = 灰圆角方块（和画板一样） */
export type Sym = { shape: "dev" | "logic" | "diamond" | "general"; icon: string; form?: CommandForm };

export function symbolOf(n: EditNode): Sym {
  switch (n.kind) {
    case "device": { const name = str(n.raw.DeviceCommandName); return { shape: "dev", icon: commandIcon(name), form: commandForm(name) }; }
    case "if": return { shape: "diamond", icon: "question_mark" };
    case "loop": return { shape: "logic", icon: "repeat" };
    case "parallel": return { shape: "logic", icon: "call_split" };
    case "hold": return { shape: "logic", icon: "link" };
    case "wait": return waitMode(n) === "Condition" ? { shape: "logic", icon: "hourglass_top" } : { shape: "general", icon: "timer" };
    case "setVariable": return { shape: "general", icon: "data_object" };
    case "end": return { shape: "general", icon: "flag" };
    case "log": return { shape: "general", icon: "edit_note" };
    case "notify": return { shape: "general", icon: "notifications" };
    case "regulate": { const k = regulateKind(n); return { shape: "logic", icon: k === "start" ? "play_arrow" : k === "set" ? "adjust" : k === "wait" ? "hourglass_top" : "stop" }; }
    case "sample": return str(props(n).SampleAction) === "wait" ? { shape: "logic", icon: "hourglass_top" } : { shape: "general", icon: "science" };
    default: return { shape: "general", icon: "help" };
  }
}

/** 调节的三步里是哪一步：开始调节 / 改目标 / 停止调节 */
export function regulateKind(n: EditNode): "start" | "set" | "stop" | "wait" {
  const t = str(n.raw.LogicCommandType).toLowerCase();
  return t === "regulatestart" ? "start" : t === "regulateset" ? "set" : t === "regulatewait" ? "wait" : "stop";
}

/** 谁来做：设备命令 = 那台设备；其它 = 电脑（逻辑是「电脑判断」，通用是「电脑做」） */
export function whoDoes(n: EditNode): string {
  if (n.kind === "device") return "";
  if (n.kind === "regulate") return "调节";
  return symbolOf(n).shape === "general" ? "电脑做" : "电脑判断";
}

// ---- 数和单位 ----

const UNIT_WORD: Record<string, string> = { Milliseconds: "ms", Seconds: "s", Minutes: "min", Hours: "h" };
export const TIME_UNITS: { value: string; label: string }[] = [
  { value: "Milliseconds", label: "ms" }, { value: "Seconds", label: "s" }, { value: "Minutes", label: "min" }, { value: "Hours", label: "h" },
];

/** 「$T1」「${T1}」→「T1」；不是变量返回 null */
export function varName(s: string): string | null {
  const t = s.trim();
  const m = /^\$\{([^}]+)\}$/.exec(t) ?? /^\$([^\s{}]+)$/.exec(t);
  return m ? m[1] : null;
}

export function isExpr(v: string): boolean {
  return v.trim().startsWith("$") || v.includes("${");
}

/** 变量写成「流速」；常数原样 */
export function operand(s: string): string {
  const v = varName(s);
  return v ? `「${v}」` : s;
}

export function waitDuration(n: EditNode): string {
  const p = props(n);
  const v = str(p.WaitTime, "5");
  const unit = UNIT_WORD[str(p.TimeUnit, "Seconds")] ?? str(p.TimeUnit);
  return `${isExpr(v) ? operand(v) : v} ${unit}`;
}

/** 毫秒 → 「0 ms」「5 s」「2 min」「1.5 h」 */
export function humanMs(ms: number): string {
  if (!Number.isFinite(ms)) return "—";
  if (ms < 1000) return `${ms} ms`;
  const s = ms / 1000;
  if (s < 60) return `${trim(s)} s`;
  if (s < 3600) return `${trim(s / 60)} min`;
  return `${trim(s / 3600)} h`;
}

export function humanSeconds(sec: number): string {
  return humanMs(sec * 1000);
}

function trim(x: number): string {
  return String(Math.round(x * 100) / 100);
}

export const OPS: { value: string; label: string }[] = [
  { value: "GreaterThan", label: ">" }, { value: "GreaterThanOrEqual", label: "≥" }, { value: "LessThan", label: "<" },
  { value: "LessThanOrEqual", label: "≤" }, { value: "Equal", label: "=" }, { value: "NotEqual", label: "≠" },
];
const OP_EXTRA: Record<string, string> = {
  Equals: "=", Contains: "包含", NotContains: "不包含", StartsWith: "开头是", EndsWith: "结尾是", IsTrue: "是真", IsFalse: "是假", IsEmpty: "是空的", IsNotEmpty: "不是空的",
};
export function opLabel(op: string): string {
  return OPS.find((o) => o.value === op)?.label ?? OP_EXTRA[op] ?? op;
}

// ---- 设备命令 ----

export function deviceOf(ctx: Ctx, n: EditNode): CanvasDevice | null {
  return ctx.deviceById.get(str(n.raw.BoundDeviceId)) ?? null;
}

export function deviceName(ctx: Ctx, n: EditNode): string {
  return deviceOf(ctx, n)?.name ?? (str(n.raw.BoundDeviceName) || str(n.raw.BoundDeviceId) || "没选设备");
}

export function commandOf(ctx: Ctx, n: EditNode): DeviceCommandDto | null {
  const dev = deviceOf(ctx, n);
  if (!dev) return null;
  return ctx.cmds[dev.type]?.list?.find((c) => c.name === str(n.raw.DeviceCommandName)) ?? null;
}

export function overrides(n: EditNode): Record<string, string> {
  return (n.raw.ParameterOverrides ?? {}) as Record<string, string>;
}

/** 参数值显示：变量写成「x」，数带单位 */
export function paramText(p: CommandParameterDto, v: string): string {
  if (isExpr(v)) return `${operand(v)}${p.unit ? " " + p.unit : ""}`;
  const choice = choiceOf(p, v);
  if (choice) return choice.label;   // 几选一的参数：步骤上写意思，不写数
  if (p.kind === "boolean") return v.toLowerCase() === "true" ? "是" : "否";
  return `${v}${p.unit ? " " + p.unit : ""}`;
}

/** 参数摘要的一段：改过的值（normal）和用默认值的（muted） */
export type Part = { text: string; muted: boolean };

export function deviceParts(ctx: Ctx, n: EditNode): Part[] {
  const cmd = commandOf(ctx, n);
  const ov = overrides(n);
  if (!cmd) {
    // 参数表还没读到 / 读不出来：只说存档里写了的
    return Object.entries(ov).map(([k, v]) => ({ text: `${k} ${v}`, muted: false }));
  }
  if (cmd.inputs.length === 0) {
    const outs = cmd.outputs.filter((o) => !/^(Status|Success|Message)$/.test(o.name)).map((o) => o.label || o.name);
    return [{ text: outs.length ? `读回 ${outs.join("、")}` : "没有参数", muted: true }];
  }
  return cmd.inputs.map((p) => {
    const v = ov[p.name];
    if (v !== undefined && v !== "") return { text: `「${p.label || p.name}」 ${paramText(p, v)}`, muted: false };
    return { text: `${p.label || p.name} ${p.default != null && p.default !== "" ? paramText(p, p.default) : "—"}`, muted: true };
  });
}

// ---- 一个操作数的单位（条件右边显示用）----

/** 「设备显示名.命令.输出名」→ 那个输出（带单位、名字） */
export function outputOf(ctx: Ctx, path: string): { device: CanvasDevice; command: DeviceCommandDto; output: CommandParameterDto } | null {
  const parts = path.trim().split(".");
  if (parts.length < 3) return null;
  const outName = parts[parts.length - 1];
  const cmdName = parts[parts.length - 2];
  const devName = parts.slice(0, -2).join(".");
  const device = ctx.devices.find((d) => d.name === devName);
  if (!device) return null;
  const command = ctx.cmds[device.type]?.list?.find((c) => c.name === cmdName);
  const output = command?.outputs.find((o) => o.name === outName);
  return command && output ? { device, command, output } : null;
}

/** 操作数的单位：设备输出的单位；变量就看是哪一步从哪个设备输出设的 */
export function unitOf(ctx: Ctx, s: string): string {
  const out = outputOf(ctx, s);
  if (out) return out.output.unit;
  const v = varName(s);
  if (!v) return "";
  let unit = "";
  walk(ctx.nodes, (n) => {
    if (unit || n.kind !== "setVariable") return;
    const p = props(n);
    if (varName("$" + str(p.VariableName).replace(/^\$/, "")) === v || str(p.VariableName) === v) {
      const o = outputOf(ctx, str(p.VariableValue));
      if (o) unit = o.output.unit;
    }
  });
  return unit;
}

/** 条件左边是设备的一个状态码输出时：每个数是什么意思。只管数（开关怎么比不在这里说） */
export function meaningsOf(ctx: Ctx, left: string): ParameterChoiceDto[] | null {
  const out = outputOf(ctx, left)?.output;
  return out && out.kind === "number" && out.choices?.length ? out.choices : null;
}

export function condText(ctx: Ctx, left: string, op: string, right: string): string {
  if (!left.trim()) return "条件还没写";
  const unit = unitOf(ctx, left);
  const l = varName(left) ?? left;
  // 比的是状态码（设备.命令.输出 写了每个数的意思）：摘要里写意思，不写数
  const meaning = isExpr(right) ? undefined : meaningOf(meaningsOf(ctx, left), right.trim());
  const r = right.trim() === "" ? "—" : isExpr(right) ? operand(right) : meaning ?? right;
  return `${l} ${opLabel(op)} ${r}${unit && !isExpr(right) && meaning === undefined ? " " + unit : ""}`;
}

/** 变量名统一成不带 $ 和 {} 的样子 */
export function cleanVar(s: string): string {
  return varName(s.startsWith("$") ? s : "$" + s) ?? s;
}

// ---- 摘要 ----

export function summary(ctx: Ctx, n: EditNode): Part[] {
  const p = props(n);
  switch (n.kind) {
    case "device":
      return deviceParts(ctx, n);
    case "wait": {
      const mode = waitMode(n);
      if (mode === "Condition") return [{ text: `等 ${condAll(ctx, n, str(p.ConditionLeftVariable), str(p.ConditionOperator), str(p.ConditionRightValue))}`, muted: false }];
      if (mode === "Stability") {
        const ids = (Array.isArray(p.StabilityDeviceIds) ? p.StabilityDeviceIds : []) as string[];
        return [{ text: `等 ${ids.length} 台设备稳定后停 ${waitDuration(n)}`, muted: false }];
      }
      const desc = str(p.Description).trim();
      const extra = desc && desc !== title(n) && !/^等待(指定时间)?$/.test(desc) ? ` · ${desc}` : "";
      return [{ text: waitDuration(n) + extra, muted: false }];
    }
    case "loop":
      return [{ text: loopText(ctx, n), muted: false }];
    case "if": {
      const yes = n.slots[0]?.nodes.length ?? 0;
      const no = n.slots[1]?.nodes.length ?? 0;
      return [{ text: `${condAll(ctx, n, str(p.LeftOperand), str(p.Operator), str(p.RightOperand))} → 是 ${yes} 步 / 否 ${no ? no + " 步" : "跳过"}`, muted: false }];
    }
    case "parallel":
      return [{ text: parallelText(n), muted: false }];
    case "hold":
      return [{ text: holdText(ctx, n), muted: !n.slots[0]?.nodes.length }];
    case "setVariable": {
      const name = cleanVar(str(p.VariableName));
      return [{ text: name ? `${name} = ${str(p.VariableValue) || "—"}` : "还没写变量名", muted: false }];
    }
    case "end":
      return [{ text: "后面不再做", muted: true }];
    case "log": {
      const items = logItems(n);
      const note = str(p.Note).trim();
      if (!items.length && !note) return [{ text: "还没写记什么", muted: true }];
      return [{ text: `${items.map((x) => varName(x) ?? (x.split(".").length >= 3 ? x.split(".").slice(2).join(".") : x)).join("、")}${items.length ? " → 运行记录" : ""}${note ? (items.length ? " · " : "") + note : ""}`, muted: false }];
    }
    case "sample": {
      const a = str(p.SampleAction, "create");
      const at = str(p.LocationId) ? `${str(p.LocationName) || "选好的位置"}${str(p.Slot) ? " · " + str(p.Slot) : ""}` : "";
      const from = str(p.From) ? `第 ${ctx.numbers.get(str(p.From)) ?? "?"} 步新建的样品` : "";
      if (a === "wait") return [{ text: at ? `等样品放到 ${at}${str(p.MaxWaitMinutes) ? ` · 最多等 ${str(p.MaxWaitMinutes)} min` : ""}` : "还没选等哪个位置", muted: !at }];
      if (a === "move") return [{ text: from && at ? `${from} → ${at}` : "还没选样品或位置", muted: !(from && at) }];
      if (a === "used") return [{ text: from ? `${from}记成用完了` : "还没选是哪一步新建的样品", muted: !from }];
      return [{ text: at ? `新建「${str(p.Content) || "样品"}」放到 ${at}` : "还没选放到哪", muted: !at }];
    }
    case "regulate": {
      const loop = ctx.loops.find((l) => l.id === str(p.LoopId));
      if (!loop) return [{ text: str(p.LoopId) ? "选的回路画布里没有了" : "还没选回路", muted: true }];
      if (regulateKind(n) === "stop") return [{ text: `「${loop.name}」停下来`, muted: false }];
      if (regulateKind(n) === "wait") {
        const tol = str(p.Tolerance).trim(), hold = str(p.HoldSeconds).trim();
        return [{ text: tol && hold ? `等「${loop.name}」到目标 ± ${tol}，保持 ${hold} s` : `等「${loop.name}」稳定 · 还没填完`, muted: !(tol && hold) }];
      }
      const t = str(p.Target).trim();
      return [{ text: t ? `「${loop.name}」目标 ${isExpr(t) ? operand(t) : t}` : `「${loop.name}」还没写目标`, muted: !t }];
    }
    case "notify": {
      const t = str(p.Title).trim();
      const k = notifyChannels(n).length;
      const u = Array.isArray(p.UserIds) ? (p.UserIds as unknown[]).length : 0;
      const to = [k ? `${k} 个地方` : "", u ? `${u} 个人` : ""].filter(Boolean).join("、");
      return [{ text: t ? `「${t}」→ ${to || "还没选发到哪"}` : "还没写标题", muted: !t || !to }];
    }
    default:
      return [{ text: `存档里的类型「${str(n.raw.LogicCommandType || n.raw.CommandType)}」这里不认识`, muted: true }];
  }
}

export function loopText(ctx: Ctx, n: EditNode): string {
  const p = props(n);
  const gap = `每遍之间等 ${humanMs(Number(p.WaitTime ?? 0) || 0)}`;
  const bg = str(p.ExecutionMode) === "Asynchronous" ? " · 后台跑" : "";
  switch (str(p.LoopType, "FixedCount")) {
    case "Table": {
      const t = (p.Table ?? {}) as Raw;
      const cols = Array.isArray(t.Columns) ? (t.Columns as unknown[]).map(String) : [];
      const rows = Array.isArray(t.Rows) ? t.Rows.length : 0;
      return `按表 ${rows} 遍${cols.length ? `（${cols.join("、")}）` : ""} · ${gap}${bg}`;
    }
    case "Conditional":
      return `${p.IsDoWhile === true ? "先做一遍，" : ""}${condAll(ctx, n, str(p.LeftOperand), str(p.Operator), str(p.RightOperand))} 就再做 · ${gap}${bg}`;
    case "Infinite":
      return `一直重复 · ${gap}${bg}`;
    default: {
      const c = str(p.LoopCount, "1");
      return `${isExpr(c) ? operand(c) : c} 次 · ${gap}${bg}`;
    }
  }
}

/** 连着用：借哪几台（里面用到的设备，哪些是轮流用的按设备的用法定）、最多等多久、等不到怎么办、急不急 */
export function holdText(ctx: Ctx, n: EditNode): string {
  const ids = new Set<string>();
  const walkIn = (list: EditNode[]) => list.forEach((c) => {
    if (c.kind === "device" && str(c.raw.BoundDeviceId)) ids.add(str(c.raw.BoundDeviceId));
    c.slots.forEach((s) => walkIn(s.nodes));
  });
  walkIn(n.slots[0]?.nodes ?? []);
  if (!n.slots[0]?.nodes.length) return "里面还没有步骤";
  const p = props(n);
  const who = ids.size ? [...ids].map((id) => ctx.deviceById.get(id)?.name ?? id).join("、") + " 一起借、一起还" : "里面没用设备";
  const mw = Number(str(p.MaxWaitMinutes)) || 0;
  const to = str(p.OnTimeout, "pause");
  const wait = mw > 0 ? ` · 最多等 ${mw} min，${to === "error" ? "等不到按出错处理" : to === "alarm" ? "等不到报警接着等" : "等不到暂停这个实验"}` : " · 一直等";
  return who + wait + (p.Urgent === true ? " · 急" : "");
}

export function parallelText(n: EditNode): string {
  const w = str(props(n).WaitStrategy, "WaitAll");
  const k = n.slots.filter((s) => s.nodes.length).length;
  const who = k <= 2 ? "两路" : `${k} 路`;
  if (w === "WaitAny") return "任一路做完就往下";
  if (w === "NoWait") return "不等，后台跑";
  return `${who}都做完再往下`;
}

/** 条件连同再加的几条（且 / 或） */
export function condAll(ctx: Ctx, n: EditNode, left: string, op: string, right: string): string {
  const first = condText(ctx, left, op, right);
  const more = moreConds(n).filter((c) => c.Left.trim());
  if (!more.length) return first;
  return [first, ...more.map((c) => condText(ctx, c.Left, c.Operator, c.Right))].join(combineOf(n) === "Or" ? " 或 " : " 且 ");
}

/** 列表视图「什么时候算做完」（设了「最多做多久」的后面带上） */
export function doneWhen(ctx: Ctx, n: EditNode): string {
  const base = doneWhenBase(ctx, n);
  const limit = timeLimitOf(n);
  return limit ? `${base}${base ? " · " : ""}最多 ${humanSeconds(limit)}` : base;
}

function doneWhenBase(ctx: Ctx, n: EditNode): string {
  const p = props(n);
  switch (n.kind) {
    case "device": return "命令返回就算做完";
    case "wait": {
      const mode = waitMode(n);
      if (mode === "Condition") {
        const to = p.IsInfiniteTimeout === true ? "一直等" : `最多等 ${humanSeconds(Number(p.TimeoutSeconds ?? 30) || 0)}`;
        return `${condAll(ctx, n, str(p.ConditionLeftVariable), str(p.ConditionOperator), str(p.ConditionRightValue))} · ${to}`;
      }
      if (mode === "Stability") return `稳定后再过 ${waitDuration(n)}`;
      return `过了 ${waitDuration(n)}`;
    }
    case "loop": {
      const t = str(p.LoopType, "FixedCount");
      if (t === "FixedCount") {
        const c = str(p.LoopCount, "1");
        return `做完 ${isExpr(c) ? operand(c) : c} 遍`;
      }
      if (t === "Table") return `表里每一行做完`;
      if (t === "Infinite") return "不会自己做完";
      return "条件不成立时";
    }
    case "if": return "走的那一支做完";
    case "parallel": {
      const w = str(p.WaitStrategy, "WaitAll");
      return w === "WaitAny" ? "任一路做完" : w === "NoWait" ? "立刻（各路在后台）" : "各路都做完";
    }
    case "setVariable": return "立刻";
    case "end": return "流程到这里结束";
    case "log": return "立刻";
    case "notify": return "交出去就算（不等发完）";
    case "regulate": return regulateKind(n) === "start" ? "立刻（回路在后台接着调）" : regulateKind(n) === "set" ? "立刻" : regulateKind(n) === "wait" ? "实际值到了目标附近并保持够久" : "立刻（输出写成安全输出）";
    case "sample": return str(props(n).SampleAction) === "wait" ? "样品放到了（人扫完码）" : "立刻（只记、不搬）";
    case "hold": return "里面几步做完、借的设备还回去";
    default: return "";
  }
}

/** 节点里引用到的变量（找「这个变量用在」用） */
export function mentions(n: EditNode, name: string): boolean {
  const re = new RegExp(`\\$\\{?${name.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}\\}?(?![\\w])`);
  const vals: string[] = [];
  Object.values(overrides(n)).forEach((v) => vals.push(String(v)));
  const p = props(n);
  for (const k of ["LeftOperand", "RightOperand", "ConditionLeftVariable", "ConditionRightValue", "LoopCount", "WaitTime", "VariableValue", "Note", "Title", "Text"]) vals.push(str(p[k]));
  moreConds(n).forEach((c) => vals.push(c.Left, c.Right));
  if (n.kind === "log") logItems(n).forEach((x) => vals.push(x));
  return vals.some((v) => re.test(v));
}

/** 流程里用到的设备 ID（按画布上的顺序；画布上没有的排在后面） */
export function usedDevices(ctx: Ctx): string[] {
  const used = new Set<string>();
  walk(ctx.nodes, (n) => {
    if (n.kind === "device" && str(n.raw.BoundDeviceId)) used.add(str(n.raw.BoundDeviceId));
  });
  const ordered = ctx.devices.map((d) => d.id).filter((id) => used.has(id));
  used.forEach((id) => {
    if (!ordered.includes(id)) ordered.push(id);
  });
  return ordered;
}

/** 条件 / 变量输入框的候选：流程变量和设备命令的输出 */
export function suggestions(ctx: Ctx): { value: string; label: string }[] {
  const out: { value: string; label: string }[] = [];
  const seen = new Set<string>();
  const add = (value: string, label: string) => {
    if (seen.has(value)) return;
    seen.add(value);
    out.push({ value, label });
  };
  ctx.validation?.variables.forEach((v) => add("$" + v.name, `流程变量 · ${v.type}`));
  walk(ctx.nodes, (n) => {
    if (n.kind !== "device") return;
    const dev = deviceOf(ctx, n);
    const cmd = commandOf(ctx, n);
    if (!dev || !cmd) return;
    cmd.outputs.forEach((o) => add(`${dev.name}.${cmd.name}.${o.name}`, `${o.label || o.name}${o.unit ? " · " + o.unit : ""}`));
  });
  return out;
}

/** 「记一笔」要记的几样（设备名.命令.读回名 或 $变量） */
export function logItems(n: EditNode): string[] {
  const v = props(n).Items;
  return Array.isArray(v) ? v.map((x) => String(x)) : [];
}

/** 「发通知」发到的几个地方（设置 · 通知里的 ID） */
export function notifyChannels(n: EditNode): string[] {
  const v = props(n).ChannelIds;
  return Array.isArray(v) ? v.map((x) => String(x)) : [];
}
