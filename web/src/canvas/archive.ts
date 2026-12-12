/**
 * 工艺画布（.mcp 里的 CanvasDesign）的编辑模型。画布编辑的所有改动都经过这里，写回去的格式和旧程序一样：
 * - 设备 CanvasDesign.Devices[]：DeviceId（GUID）、DeviceName（驱动名）、DeviceType（驱动类型名）、Category、
 *   X / Y / Width / Height（画布坐标）、ScaleX / ScaleY / RotationAngle、Parameters（连接参数等，原样保留）
 * - 显示名 CanvasDesign.DeviceDisplayNames[DeviceId] = 「驱动名#序号」，序号存在 DeviceNameCounters[驱动名]，只增不减
 *   （旧程序 GetDisplayNameForNewDevice 的规则；流程里「设备名.命令.输出」靠这个名字找设备）
 * - 管道 CanvasDesign.Pipes[]：PipeId、PipeType（Straight / Elbow / ZShape / Tee 三通）、X / Y（左上角）、PipeWidth、RotationAngle、
 *   PipeLength（直管）、HorizontalLength / VerticalLength（弯管）、TopHorizontalLength / BottomHorizontalLength / VerticalLength（Z 形）、ZIndex
 * - 控制回路：存档最外层的 ControlLoops[]（不在 CanvasDesign 里；字段见 Runtime 的 ControlLoopDefinition）。回路画在画布上、
 *   和画布一起撤销 / 保存，所以也放在这个模型里。MeasureDeviceId（测的是哪台设备）、TagNo（位号）只给界面用，Runtime 不看。
 * 其它字段（缩放、滚动位置、监控卡片……）原样保留。所有函数都返回新对象，旧的不动：撤销 / 重做直接存旧的 Canvas。
 */
import { newId } from "../flow/archive";

export type Raw = Record<string, unknown>;

export type Canvas = {
  /** CanvasDesign 里除了下面三样以外的全部字段 */
  rest: Raw;
  devices: Raw[];
  pipes: Raw[];
  displayNames: Record<string, string>;
  counters: Record<string, number>;
  /** 存档最外层的 ControlLoops */
  loops: Raw[];
};

export function readCanvas(doc: Raw): Canvas {
  const c = { ...((doc.CanvasDesign ?? {}) as Raw) };
  const devices = (Array.isArray(c.Devices) ? c.Devices : []) as Raw[];
  const pipes = (Array.isArray(c.Pipes) ? c.Pipes : []) as Raw[];
  const displayNames = { ...((c.DeviceDisplayNames ?? {}) as Record<string, string>) };
  const counters = { ...((c.DeviceNameCounters ?? {}) as Record<string, number>) };
  delete c.Devices;
  delete c.Pipes;
  delete c.DeviceDisplayNames;
  delete c.DeviceNameCounters;
  // 旧存档里没有显示名的设备：按旧程序的规则补一个（不改已有的）
  const loops = (Array.isArray(doc.ControlLoops) ? doc.ControlLoops : []) as Raw[];
  let canvas: Canvas = { rest: c, devices, pipes, displayNames, counters, loops };
  for (const d of devices) {
    const id = String(d.DeviceId ?? "");
    if (id && !canvas.displayNames[id]) canvas = nameDevice(canvas, id, String(d.DeviceName ?? "设备"));
  }
  return canvas;
}

/** 写回整份存档（流程部分不动）。 */
export function writeCanvas(doc: Raw, c: Canvas): Raw {
  return {
    ...doc,
    CanvasDesign: {
      ...c.rest,
      Devices: c.devices,
      Pipes: c.pipes,
      DeviceDisplayNames: c.displayNames,
      DeviceNameCounters: c.counters,
      LastModifiedTime: new Date().toISOString(),
    },
    LastModifiedTime: new Date().toISOString(),
    // 没有回路、存档里原来也没有这一项：不写（旧存档不平白多一个字段）
    ...(c.loops.length || "ControlLoops" in doc ? { ControlLoops: c.loops } : {}),
  };
}

function nameDevice(c: Canvas, id: string, baseName: string): Canvas {
  const base = baseName.trim() || "设备";
  const n = (c.counters[base] ?? 0) + 1;
  return { ...c, counters: { ...c.counters, [base]: n }, displayNames: { ...c.displayNames, [id]: `${base}#${n}` } };
}

// ---- 设备 ----

/** 新放一台设备（旧程序默认 80 × 60；设备图按 Width / Height 画）。返回新画布和新设备的 ID。 */
export function addDevice(c: Canvas, type: { typeName: string; name: string; category: string }, x: number, y: number, width = 140, height = 110): { canvas: Canvas; id: string } {
  const id = newId();
  const device: Raw = {
    DeviceId: id, DeviceName: type.name, DeviceType: type.typeName, Category: type.category,
    X: Math.round(x), Y: Math.round(y), Width: width, Height: height, ScaleX: 1.0, ScaleY: 1.0, RotationAngle: 0.0, Parameters: {},
  };
  return { canvas: nameDevice({ ...c, devices: [...c.devices, device] }, id, type.name), id };
}

export function moveDevice(c: Canvas, id: string, x: number, y: number): Canvas {
  return { ...c, devices: c.devices.map((d) => (d.DeviceId === id ? { ...d, X: Math.round(x), Y: Math.round(y) } : d)) };
}

export function resizeDevice(c: Canvas, id: string, width: number, height: number): Canvas {
  return { ...c, devices: c.devices.map((d) => (d.DeviceId === id ? { ...d, Width: Math.max(40, Math.round(width)), Height: Math.max(30, Math.round(height)) } : d)) };
}

/** 删掉设备。显示名的序号不回收（和旧程序一样，免得「泵#2」换成另一台）。测它或者调它的回路一起删（调用方先问过）。 */
export function removeDevice(c: Canvas, id: string): Canvas {
  const displayNames = { ...c.displayNames };
  delete displayNames[id];
  return { ...c, devices: c.devices.filter((d) => d.DeviceId !== id), displayNames, loops: c.loops.filter((l) => l.MeasureDeviceId !== id && l.OutputDeviceId !== id) };
}

/** 改显示名（流程里按显示名引用设备输出的地方要跟着改，调用方提醒用户）。重名时返回 null。 */
export function renameDevice(c: Canvas, id: string, name: string): Canvas | null {
  const n = name.trim();
  if (!n) return null;
  if (Object.entries(c.displayNames).some(([k, v]) => k !== id && v === n)) return null;
  return { ...c, displayNames: { ...c.displayNames, [id]: n } };
}

export function deviceName(c: Canvas, id: string): string {
  return c.displayNames[id] ?? String(c.devices.find((d) => d.DeviceId === id)?.DeviceName ?? id);
}

// ---- 管道 ----

/** Tee 三通：一根主管（PipeLength）中间接一根垂直的支管（VerticalLength）。旧的 MaxChemic 程序不认这种管道（2026-12-11 用户定：能接受）。 */
export type PipeKind = "Straight" | "Elbow" | "ZShape" | "Tee";

export function addPipe(c: Canvas, kind: PipeKind, x: number, y: number): { canvas: Canvas; id: string } {
  const id = newId();
  const pipe: Raw = {
    PipeId: id, PipeType: kind, X: Math.round(x), Y: Math.round(y), PipeWidth: 10, RotationAngle: 0, ZIndex: 0,
    ...(kind === "Straight" ? { PipeLength: 120 } : kind === "Elbow" ? { HorizontalLength: 80, VerticalLength: 80 } : kind === "Tee" ? { PipeLength: 120, VerticalLength: 60 } : { TopHorizontalLength: 60, VerticalLength: 60, BottomHorizontalLength: 60 }),
  };
  return { canvas: { ...c, pipes: [...c.pipes, pipe] }, id };
}

export function updatePipe(c: Canvas, id: string, patch: Raw): Canvas {
  return { ...c, pipes: c.pipes.map((p) => (p.PipeId === id ? { ...p, ...roundAll(patch) } : p)) };
}

/** 转 90°（0 → 90 → 180 → 270）。 */
export function rotatePipe(c: Canvas, id: string): Canvas {
  return { ...c, pipes: c.pipes.map((p) => (p.PipeId === id ? { ...p, RotationAngle: (((Number(p.RotationAngle) || 0) + 90) % 360 + 360) % 360 } : p)) };
}

export function removePipe(c: Canvas, id: string): Canvas {
  return { ...c, pipes: c.pipes.filter((p) => p.PipeId !== id) };
}

function roundAll(patch: Raw): Raw {
  const o: Raw = {};
  for (const [k, v] of Object.entries(patch)) o[k] = typeof v === "number" ? Math.round(v) : v;
  return o;
}

// ---- 控制回路 ----

/** 新加一个回路。测什么、调什么、安全输出、暂停时怎么办都空着等人填（Runtime 编译时没填的会报出来）。 */
export function addLoop(c: Canvas): { canvas: Canvas; id: string } {
  const id = newId();
  let n = c.loops.length + 1;
  while (c.loops.some((l) => l.Name === `回路 ${n}`)) n++;
  const loop: Raw = { Id: id, Name: `回路 ${n}`, Algorithm: "pid", Kp: 1, Ki: 0, Kd: 0, Reverse: false, PeriodSeconds: 1 };
  return { canvas: { ...c, loops: [...c.loops, loop] }, id };
}

/** 改回路的几项。值是 null / undefined 的表示清空（从存档里去掉这一项）。 */
export function updateLoop(c: Canvas, id: string, patch: Raw): Canvas {
  return {
    ...c,
    loops: c.loops.map((l) => {
      if (l.Id !== id) return l;
      const next = { ...l };
      for (const [k, v] of Object.entries(patch)) {
        if (v === null || v === undefined) delete next[k];
        else next[k] = v;
      }
      return next;
    }),
  };
}

export function removeLoop(c: Canvas, id: string): Canvas {
  return { ...c, loops: c.loops.filter((l) => l.Id !== id) };
}

/** 测这台设备或者调这台设备的回路的名字（删设备前提醒）。 */
export function loopsUsingDevice(c: Canvas, deviceId: string): string[] {
  return c.loops.filter((l) => l.MeasureDeviceId === deviceId || l.OutputDeviceId === deviceId).map((l) => String(l.Name ?? l.Id ?? ""));
}

/** 流程里有哪些步骤（开始调节 / 改目标 / 停止调节）用到这个回路。 */
export function stepsUsingLoop(doc: Raw, loopId: string): string[] {
  const out: string[] = [];
  const visit = (nodes: unknown) => {
    for (const n of (Array.isArray(nodes) ? nodes : []) as Raw[]) {
      const props = (n.LogicCommandProperties ?? {}) as Raw;
      if (props.LoopId === loopId) out.push(String(n.DisplayName ?? "调节"));
      visit(n.Children);
    }
  };
  visit(((doc.FlowDesign ?? {}) as Raw).CommandNodes);
  return out;
}

// ---- 和流程的关系 ----

/** 流程里有哪些步骤用到这台设备（删设备前提醒：删了以后这些步骤编译会报错）。 */
export function stepsUsingDevice(doc: Raw, deviceId: string): string[] {
  const out: string[] = [];
  const visit = (nodes: unknown) => {
    for (const n of (Array.isArray(nodes) ? nodes : []) as Raw[]) {
      if (n.BoundDeviceId === deviceId) out.push(String(n.DisplayName ?? n.DeviceCommandName ?? ""));
      const props = (n.LogicCommandProperties ?? {}) as Raw;
      if (Array.isArray(props.StabilityDeviceIds) && props.StabilityDeviceIds.includes(deviceId)) out.push(String(n.DisplayName ?? "等待"));
      visit(n.Children);
    }
  };
  visit(((doc.FlowDesign ?? {}) as Raw).CommandNodes);
  return out;
}

/** 另存为：存档里的项目 Id、流程 Id 换新（项目按存档里的 Id 认「已部署」，副本不能和原来的一样）。 */
export function asNewProject(doc: Raw, name: string): Raw {
  const flow = { ...((doc.FlowDesign ?? {}) as Raw), Id: newId() };
  return { ...doc, Id: newId(), Name: name, FlowDesign: flow, CreatedTime: new Date().toISOString(), LastModifiedTime: new Date().toISOString() };
}

// ---- 画布上显示什么（设备面板「画布上显示」） ----
// 选了哪些读数：旧存档就有的 DeviceMonitoringSelections[DeviceId] = 参数名列表（旧程序是 HashSet，存成数组）。
// 主读数和排法是新加的：DeviceDisplayOptions[DeviceId] = { Main, Layout }，旧程序读档时会忽略。
// 都没设过的设备：画布按读数个数自动排（工艺画布页的规则）。

export type DisplayOptions = { selected: string[] | null; main: string | null; layout: string | null };

export function displayOf(c: Canvas, id: string): DisplayOptions {
  const sel = ((c.rest.DeviceMonitoringSelections ?? {}) as Record<string, unknown>)[id];
  const opt = ((c.rest.DeviceDisplayOptions ?? {}) as Record<string, Raw>)[id] ?? {};
  return {
    selected: Array.isArray(sel) ? sel.map(String) : null,
    main: typeof opt.Main === "string" ? opt.Main : null,
    layout: typeof opt.Layout === "string" ? opt.Layout : null,
  };
}

export function setDisplay(c: Canvas, id: string, d: DisplayOptions): Canvas {
  const sel = { ...((c.rest.DeviceMonitoringSelections ?? {}) as Record<string, unknown>) };
  if (d.selected) sel[id] = d.selected;
  else delete sel[id];
  const opts = { ...((c.rest.DeviceDisplayOptions ?? {}) as Record<string, Raw>) };
  if (d.main || d.layout) opts[id] = { ...(d.main ? { Main: d.main } : {}), ...(d.layout ? { Layout: d.layout } : {}) };
  else delete opts[id];
  return { ...c, rest: { ...c.rest, DeviceMonitoringSelections: sel, DeviceDisplayOptions: opts } };
}

// ---- 连接设置（设备面板「连接设置」） ----
// 存在设备的 Parameters 里（名字是驱动的配置参数名，比如「串口号」「Modbus站号」），部署时套到驱动上。值统一存字符串。

export function deviceParams(c: Canvas, id: string): Record<string, string> {
  const d = c.devices.find((x) => x.DeviceId === id);
  const p = (d?.Parameters ?? {}) as Record<string, unknown>;
  const out: Record<string, string> = {};
  for (const [k, v] of Object.entries(p)) if (v !== null && v !== undefined) out[k] = String(v);
  return out;
}

/** 改连接参数。值为空表示用驱动的默认值（从存档里去掉）。 */
export function setDeviceParams(c: Canvas, id: string, values: Record<string, string | null>): Canvas {
  return {
    ...c,
    devices: c.devices.map((d) => {
      if (d.DeviceId !== id) return d;
      const p = { ...((d.Parameters ?? {}) as Raw) };
      for (const [k, v] of Object.entries(values)) {
        if (v === null || v === "") delete p[k];
        else p[k] = v;
      }
      return { ...d, Parameters: p };
    }),
  };
}
