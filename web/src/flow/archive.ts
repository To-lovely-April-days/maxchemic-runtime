/**
 * 流程存档（.mcp 里的 FlowDesign.CommandNodes）的编辑模型。流程设计器的所有改动都经过这里。
 *
 * 存档格式是旧程序的 FlowCommandNodeData（PascalCase）：
 * - 设备命令：CommandType "DeviceCommand"，DeviceCommandName、BoundDeviceId、ParameterOverrides（字符串）
 * - 逻辑命令：CommandType "LogicCommand"，LogicCommandType（If / Loop / Parallel / Wait / SetVariable / End），LogicCommandProperties
 * - 子节点在 Children 里，靠 ExecutionProperties 分组：If 的 BranchType（True / False），并行的 BranchIndex，循环的 LoopChildIndex
 * - 出错策略（新加的）：ExecutionProperties.ErrorPolicy
 * 读进来以后转成按「分支」分好组的树（EditNode），改完再写回去，写回时重新编号分支标记。
 * 存档里其它不认识的字段原样保留（旧程序的画布坐标等）。
 * 默认属性和旧程序的指令插件一致（WaitCommandPlugin 等），编译器（Runtime 的 FlowCompiler）按同样的名字读。
 */

export type Raw = Record<string, unknown>;

export type NodeKind = "device" | "if" | "loop" | "parallel" | "wait" | "setVariable" | "end" | "log" | "notify" | "hold" | "sample" | "regulate" | "unknown";

/** 一组子节点：If 的「是 / 否」、循环体、并行的每一路。 */
export type Slot = { key: string; label: string; nodes: EditNode[] };

export type EditNode = {
  /** 存档里除 Children 以外的全部字段（改属性就改这里） */
  raw: Raw;
  kind: NodeKind;
  slots: Slot[];
};

export type ProjectDoc = { doc: Raw; nodes: EditNode[] };

// ---- 读 ----

export function parseProject(json: string): ProjectDoc {
  const doc = JSON.parse(json) as Raw;
  const flow = (doc.FlowDesign ?? {}) as Raw;
  const list = (Array.isArray(flow.CommandNodes) ? flow.CommandNodes : []) as Raw[];
  return { doc, nodes: list.map(fromRaw) };
}

export function kindOf(raw: Raw): NodeKind {
  const ct = String(raw.CommandType ?? "");
  if (ct === "DeviceCommand" || (!ct && raw.DeviceCommandName)) return "device";
  switch (String(raw.LogicCommandType ?? "").toLowerCase()) {
    case "if": return "if";
    case "loop": return "loop";
    case "parallel": return "parallel";
    case "wait": case "waitif": return "wait";
    case "setvariable": return "setVariable";
    case "end": return "end";
    case "log": return "log";
    case "notify": return "notify";
    case "hold": return "hold";
    case "sample": return "sample";
    case "regulatestart": case "regulateset": case "regulatestop": case "regulatewait": return "regulate";
    default: return "unknown";
  }
}

function exec(raw: Raw): Raw {
  return (raw.ExecutionProperties ?? {}) as Raw;
}

function fromRaw(r: Raw): EditNode {
  const { Children, ...rest } = r;
  const children = (Array.isArray(Children) ? Children : []) as Raw[];
  const kind = kindOf(r);
  const node: EditNode = { raw: rest, kind, slots: [] };
  if (kind === "if") {
    const then = children.filter((c) => String(exec(c).BranchType ?? "True").toLowerCase() === "true");
    const els = children.filter((c) => String(exec(c).BranchType ?? "True").toLowerCase() === "false");
    node.slots = [
      { key: "then", label: "是", nodes: then.map(fromRaw) },
      { key: "else", label: "否", nodes: els.map(fromRaw) },
    ];
  } else if (kind === "loop") {
    const body = children
      .map((c, i) => ({ c, i, k: Number(exec(c).LoopChildIndex ?? 0) || 0 }))
      .sort((a, b) => a.k - b.k || a.i - b.i)
      .map((x) => x.c);
    node.slots = [{ key: "body", label: "每一遍", nodes: body.map(fromRaw) }];
  } else if (kind === "hold") {
    const body = children
      .map((c, i) => ({ c, i, k: Number(exec(c).HoldChildIndex ?? 0) || 0 }))
      .sort((a, b) => a.k - b.k || a.i - b.i)
      .map((x) => x.c);
    node.slots = [{ key: "body", label: "连着做", nodes: body.map(fromRaw) }];
  } else if (kind === "parallel") {
    const groups = new Map<number, Raw[]>();
    for (const c of children) {
      const k = Number(exec(c).BranchIndex ?? 0) || 0;
      groups.set(k, [...(groups.get(k) ?? []), c]);
    }
    const keys = [...groups.keys()].sort((a, b) => a - b);
    node.slots = keys.map((k, i) => ({ key: `b${i}`, label: `第 ${i + 1} 路`, nodes: groups.get(k)!.map(fromRaw) }));
    while (node.slots.length < 2) node.slots.push({ key: `b${node.slots.length}`, label: `第 ${node.slots.length + 1} 路`, nodes: [] });
  } else if (children.length) {
    // 不认识的容器：子节点原样留着（编译时会报不认识的节点类型）
    node.slots = [{ key: "children", label: "", nodes: children.map(fromRaw) }];
  }
  return node;
}

// ---- 写 ----

export function serializeProject(p: ProjectDoc): string {
  const flow = { ...((p.doc.FlowDesign ?? {}) as Raw) };
  flow.CommandNodes = p.nodes.map((n, i) => toRaw(n, { Order: i + 1 }));
  flow.LastModifiedTime = new Date().toISOString();
  return JSON.stringify({ ...p.doc, FlowDesign: flow, LastModifiedTime: new Date().toISOString() }, null, 2);
}

function toRaw(n: EditNode, extra: Raw = {}, branch: Raw = {}): Raw {
  const execProps = { ...exec(n.raw) };
  // 分支标记由所在的位置决定：先清掉旧的再写
  delete execProps.BranchType;
  delete execProps.BranchIndex;
  delete execProps.LoopChildIndex;
  delete execProps.HoldChildIndex;
  delete execProps.ParentIfNodeId;
  Object.assign(execProps, branch);
  const children: Raw[] = [];
  if (n.kind === "if") {
    const [then, els] = n.slots;
    then?.nodes.forEach((c) => children.push(toRaw(c, {}, { BranchType: "True", ParentIfNodeId: n.raw.NodeId })));
    els?.nodes.forEach((c) => children.push(toRaw(c, {}, { BranchType: "False", ParentIfNodeId: n.raw.NodeId })));
  } else if (n.kind === "loop") {
    n.slots[0]?.nodes.forEach((c, i) => children.push(toRaw(c, {}, { LoopChildIndex: i })));
  } else if (n.kind === "hold") {
    n.slots[0]?.nodes.forEach((c, i) => children.push(toRaw(c, {}, { HoldChildIndex: i })));
  } else if (n.kind === "parallel") {
    n.slots.forEach((s, k) => s.nodes.forEach((c) => children.push(toRaw(c, {}, { BranchIndex: k }))));
  } else {
    n.slots.forEach((s) => s.nodes.forEach((c) => children.push(toRaw(c))));
  }
  return { ...n.raw, ...extra, ExecutionProperties: execProps, Children: children };
}

// ---- 新建节点（默认值和旧程序的指令插件一致） ----

export function newId(): string {
  return typeof crypto !== "undefined" && "randomUUID" in crypto ? crypto.randomUUID() : `n-${Date.now()}-${Math.random().toString(16).slice(2)}`;
}

function base(displayName: string, extra: Raw): Raw {
  return { NodeId: newId(), DisplayName: displayName, IsVisible: true, ExecutionProperties: {}, NodeControlProperties: {}, ExecutionStatus: "Idle", ...extra };
}

export function newDeviceCommand(deviceId: string, deviceName: string, commandName: string): EditNode {
  return {
    kind: "device", slots: [],
    raw: base(commandName, {
      CommandType: "DeviceCommand", DeviceCommandName: commandName, BoundDeviceId: deviceId, BoundDeviceName: deviceName,
      ParameterOverrides: {}, DeviceCommandProperties: {},
    }),
  };
}

const WAIT_DEFAULTS: Raw = {
  WaitTime: 5.0, TimeUnit: "Seconds", ConditionLeftVariable: "", ConditionOperator: "Equals", ConditionRightValue: "",
  TimeoutSeconds: 30.0, CheckIntervalSeconds: 1.0, IsInfiniteTimeout: false, ExecutionMode: "Synchronous", IsWarning: false,
  Description: "等待指定时间", WaitForStability: false, StabilityDeviceIds: [], StabilityTimeoutSeconds: 600.0, IsResidenceTimeWait: false,
};

export type LogicTemplate = "wait" | "waitUntil" | "if" | "loop" | "parallel" | "setVariable" | "end" | "log" | "notify" | "hold" | "sample" | "regulateStart" | "regulateSet" | "regulateStop" | "regulateWait";

export function newLogic(t: LogicTemplate): EditNode {
  const logic = (type: string, name: string, props: Raw, kind: NodeKind, slots: Slot[] = []): EditNode => ({
    kind, slots,
    raw: base(name, { CommandType: "LogicCommand", LogicCommandType: type, LogicCommandName: name, LogicCommandProperties: props }),
  });
  switch (t) {
    case "wait":
      return logic("Wait", "等待", { ...WAIT_DEFAULTS, WaitMode: "Fixed" }, "wait");
    case "waitUntil":
      return logic("Wait", "等到条件成立", { ...WAIT_DEFAULTS, WaitMode: "Condition", Description: "等到条件成立", ConditionOperator: "GreaterThanOrEqual", IsInfiniteTimeout: true }, "wait");
    case "if":
      return logic("If", "如果", { LeftOperand: "", Operator: "GreaterThan", RightOperand: "", Description: "条件判断" }, "if", [
        { key: "then", label: "是", nodes: [] },
        { key: "else", label: "否", nodes: [] },
      ]);
    case "loop":
      return logic("Loop", "重复", {
        LoopType: "FixedCount", LoopCount: "3", WaitTime: 0, LoopVariable: "i", ExecutionMode: "Synchronous",
        LeftOperand: "", Operator: "Equal", RightOperand: "", IsDoWhile: false, ToleranceMode: "None", ToleranceValue: 0.0, Description: "循环执行",
      }, "loop", [{ key: "body", label: "每一遍", nodes: [] }]);
    case "parallel":
      return logic("Parallel", "两路同时", { MaxParallelCount: 4, WaitStrategy: "WaitAll", TimeoutSeconds: 0, Description: "并行执行" }, "parallel", [
        { key: "b0", label: "第 1 路", nodes: [] },
        { key: "b1", label: "第 2 路", nodes: [] },
      ]);
    case "setVariable":
      return logic("SetVariable", "设变量", { VariableName: "", VariableValue: "", VariableType: "Number", Description: "设置变量" }, "setVariable");
    case "end":
      return logic("End", "结束", {}, "end");
    // 新设计器加的两种（旧程序打不开）
    case "log":
      return logic("Log", "记一笔", { Items: [], Note: "", Description: "把读数记进运行记录" }, "log");
    case "sample":
      return logic("Sample", "样品", { SampleAction: "create", LocationId: "", Slot: "", Container: "2 mL 样品瓶", Content: "", Description: "样品：新建 / 等到位 / 移到 / 用完" }, "sample");
    case "notify":
      return logic("Notify", "发通知", { Title: "", Text: "", Level: "info", ChannelIds: [], Description: "按设置 · 通知发一条" }, "notify");
    // 控制回路的三步（回路在工艺画布里定义，存档最外层的 ControlLoops；旧程序打不开）
    case "regulateStart":
      return logic("RegulateStart", "开始调节", { LoopId: "", Target: "", Description: "回路开始调，这一步做完马上往下走" }, "regulate");
    case "regulateSet":
      return logic("RegulateSet", "改目标", { LoopId: "", Target: "", Description: "给正在调的回路换一个目标" }, "regulate");
    case "regulateWait":
      return logic("RegulateWait", "等到稳定", { LoopId: "", Tolerance: "", HoldSeconds: "", TimeoutSeconds: "", Description: "等回路的实际值到了目标附近并保持住，再往下走" }, "regulate");
    case "regulateStop":
      return logic("RegulateStop", "停止调节", { LoopId: "", Description: "回路停下来，输出写成安全输出" }, "regulate");
    // 连着用：里面用到的轮流用设备开始前一起借、做完一起还（旧程序打不开）
    case "hold":
      return logic("Hold", "连着用", { MaxWaitMinutes: "5", OnTimeout: "pause", Urgent: false, Description: "这几步连着做，借的设备中间不让给别的实验" }, "hold", [
        { key: "body", label: "连着做", nodes: [] },
      ]);
  }
}

/** 复制一份：节点 ID 全部换新（参数覆盖按节点 ID，不能重复）。 */
export function cloneNode(n: EditNode): EditNode {
  return {
    kind: n.kind,
    raw: { ...structuredClone(n.raw), NodeId: newId() },
    slots: n.slots.map((s) => ({ ...s, nodes: s.nodes.map(cloneNode) })),
  };
}

// ---- 在树里找位置、改树（都返回新树，旧树不动：撤销 / 重做直接存旧树） ----

/** 节点位置：一串 [第几个, 进哪个分支] …，最后一个是在所在列表里的下标。 */
export type Loc = { parentId: string | null; slot: string | null; index: number };

export function walk(nodes: EditNode[], visit: (n: EditNode, loc: Loc, depth: number) => void, parent: EditNode | null = null, slot: string | null = null, depth = 0) {
  nodes.forEach((n, index) => {
    visit(n, { parentId: parent ? String(parent.raw.NodeId) : null, slot, index }, depth);
    n.slots.forEach((s) => walk(s.nodes, visit, n, s.key, depth + 1));
  });
}

export function find(nodes: EditNode[], id: string): { node: EditNode; loc: Loc } | null {
  let hit: { node: EditNode; loc: Loc } | null = null;
  walk(nodes, (n, loc) => {
    if (!hit && n.raw.NodeId === id) hit = { node: n, loc };
  });
  return hit;
}

/** 按 parentId / slot 找到那一串节点，用 change 换掉它。 */
function mapList(nodes: EditNode[], parentId: string | null, slot: string | null, change: (list: EditNode[]) => EditNode[]): EditNode[] {
  if (parentId === null) return change(nodes);
  return nodes.map((n) => {
    if (n.raw.NodeId === parentId) return { ...n, slots: n.slots.map((s) => (s.key === slot ? { ...s, nodes: change(s.nodes) } : s)) };
    if (!n.slots.length) return n;
    return { ...n, slots: n.slots.map((s) => ({ ...s, nodes: mapList(s.nodes, parentId, slot, change) })) };
  });
}

export function insertAt(nodes: EditNode[], loc: Loc, node: EditNode): EditNode[] {
  return mapList(nodes, loc.parentId, loc.slot, (list) => [...list.slice(0, loc.index), node, ...list.slice(loc.index)]);
}

/** 加在选中节点后面（没选中加在最后）。 */
export function insertAfter(nodes: EditNode[], selectedId: string | null, node: EditNode): EditNode[] {
  const hit = selectedId ? find(nodes, selectedId) : null;
  if (!hit) return [...nodes, node];
  return insertAt(nodes, { ...hit.loc, index: hit.loc.index + 1 }, node);
}

export function remove(nodes: EditNode[], id: string): EditNode[] {
  const hit = find(nodes, id);
  if (!hit) return nodes;
  return mapList(nodes, hit.loc.parentId, hit.loc.slot, (list) => list.filter((n) => n.raw.NodeId !== id));
}

/** 在同一串里上移 / 下移一位。 */
export function move(nodes: EditNode[], id: string, delta: -1 | 1): EditNode[] {
  const hit = find(nodes, id);
  if (!hit) return nodes;
  const to = hit.loc.index + delta;
  return mapList(nodes, hit.loc.parentId, hit.loc.slot, (list) => {
    if (to < 0 || to >= list.length) return list;
    const copy = [...list];
    [copy[hit.loc.index], copy[to]] = [copy[to], copy[hit.loc.index]];
    return copy;
  });
}

/** 改一个节点（raw 合并，比如改名、改属性）。 */
export function update(nodes: EditNode[], id: string, change: (n: EditNode) => EditNode): EditNode[] {
  return nodes.map((n) => {
    if (n.raw.NodeId === id) return change(n);
    if (!n.slots.length) return n;
    return { ...n, slots: n.slots.map((s) => ({ ...s, nodes: update(s.nodes, id, change) })) };
  });
}

/** 改逻辑属性：update(nodes, id, n => setProps(n, { WaitTime: 10 })) */
export function setProps(n: EditNode, props: Raw): EditNode {
  return { ...n, raw: { ...n.raw, LogicCommandProperties: { ...((n.raw.LogicCommandProperties ?? {}) as Raw), ...props } } };
}

/** 改设备命令的参数覆盖（值为 null / "" 表示用命令的默认值）。 */
export function setParam(n: EditNode, name: string, value: string | null): EditNode {
  const p = { ...((n.raw.ParameterOverrides ?? {}) as Record<string, string>) };
  if (value === null || value === "") delete p[name];
  else p[name] = value;
  return { ...n, raw: { ...n.raw, ParameterOverrides: p } };
}

// ---- 出错策略 ----

export type Policy = { kind: "Abort" | "Retry" | "Continue" | "PauseForOperator"; retryCount: number; retryIntervalSeconds: number };

export function policyOf(n: EditNode): Policy {
  const p = exec(n.raw).ErrorPolicy;
  if (typeof p === "string") return { kind: p as Policy["kind"], retryCount: 0, retryIntervalSeconds: 0 };
  if (p && typeof p === "object") {
    const o = p as Raw;
    return { kind: (o.Kind as Policy["kind"]) ?? "Abort", retryCount: Number(o.RetryCount ?? 3), retryIntervalSeconds: Number(o.RetryIntervalSeconds ?? 0) };
  }
  return { kind: "Abort", retryCount: 0, retryIntervalSeconds: 0 };
}

/** 中止是默认：不写，旧程序打开也不受影响。 */
export function setPolicy(n: EditNode, p: Policy): EditNode {
  const e = { ...exec(n.raw) };
  if (p.kind === "Abort") delete e.ErrorPolicy;
  else if (p.kind === "Retry") e.ErrorPolicy = { Kind: "Retry", RetryCount: p.retryCount, RetryIntervalSeconds: p.retryIntervalSeconds };
  else e.ErrorPolicy = p.kind;
  return { ...n, raw: { ...n.raw, ExecutionProperties: e } };
}

// ---- 读属性的小工具 ----

export function props(n: EditNode): Raw {
  return (n.raw.LogicCommandProperties ?? {}) as Raw;
}

export function str(v: unknown, fallback = ""): string {
  return v === null || v === undefined ? fallback : String(v);
}

/** 等待节点的类型：新设计器写了 WaitMode 就按它，否则按旧规则（有条件变量 = 条件等待，勾了等稳定 = 等稳定）。 */
export function waitMode(n: EditNode): "Fixed" | "Stability" | "Condition" {
  const p = props(n);
  const declared = str(p.WaitMode);
  if (declared === "Condition" || declared === "Stability" || declared === "Fixed") {
    if (declared === "Fixed" && p.WaitForStability === true) return "Stability";
    return declared;
  }
  if (str(p.ConditionLeftVariable).trim()) return "Condition";
  if (p.WaitForStability === true || p.WaitForStability === "true") return "Stability";
  return "Fixed";
}

/** 整个流程里的节点数（含嵌套）。 */
export function countNodes(nodes: EditNode[]): number {
  let n = 0;
  walk(nodes, () => n++);
  return n;
}

// ---- 最多做多久（新设计器加的，存在 ExecutionProperties.TimeLimitSeconds；空 = 不限） ----

export function timeLimitOf(n: EditNode): number | null {
  const v = Number(exec(n.raw).TimeLimitSeconds);
  return Number.isFinite(v) && v > 0 ? v : null;
}

/** 改执行属性（null / 空的删掉）：时间窗 WindowAfter / WindowMinMinutes / WindowMaxMinutes / WindowOnMiss 存在这里 */
export function setExec(n: EditNode, patch: Raw): EditNode {
  const e = { ...exec(n.raw) };
  for (const [k, v] of Object.entries(patch)) {
    if (v == null || v === "") delete e[k];
    else e[k] = v;
  }
  return { ...n, raw: { ...n.raw, ExecutionProperties: e } };
}

export function execOf(n: EditNode): Raw {
  return exec(n.raw);
}

export function setTimeLimit(n: EditNode, seconds: number | null): EditNode {
  const e = { ...exec(n.raw) };
  if (seconds == null || !(seconds > 0)) delete e.TimeLimitSeconds;
  else e.TimeLimitSeconds = seconds;
  return { ...n, raw: { ...n.raw, ExecutionProperties: e } };
}

// ---- 再加的条件（且 / 或），存在逻辑属性 MoreConditions / Combine ----

export type MoreCond = { Left: string; Operator: string; Right: string };

export function moreConds(n: EditNode): MoreCond[] {
  const v = props(n).MoreConditions;
  return Array.isArray(v) ? v.map((x) => { const o = (x ?? {}) as Raw; return { Left: str(o.Left), Operator: str(o.Operator, "Equal"), Right: str(o.Right) }; }) : [];
}

export function combineOf(n: EditNode): "And" | "Or" {
  return str(props(n).Combine).toLowerCase() === "or" ? "Or" : "And";
}
