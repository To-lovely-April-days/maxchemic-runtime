import type { CommandParameterDto, DeviceDto, DeviceRuntimeState, DeviceTypeDto, TagDto } from "../../../api/types";
import { duration } from "../../../app/format";

/**
 * 设备面板几页共用的小东西：一台设备的读数、状态的说法、连接参数的摘要。
 */

/**
 * 一台设备现在的全部读数（Tag 名「设备ID.参数」）：以实时推过来的为准，设备列表里带的只用来补
 * （和画布原来的规则一样：设备列表里的 Tag 是取列表那一刻的）。
 */
export function allTagsOf(id: string, tags: Record<string, TagDto>, dev: DeviceDto | undefined): TagDto[] {
  const live = Object.keys(tags).filter((k) => k.startsWith(id + "."));
  const fromList = dev ? dev.tags.map((t) => t.tag) : [];
  const names = [...fromList.filter((n) => live.includes(n) || !tags[n]), ...live.filter((n) => !fromList.includes(n)).sort()];
  return names.map((n) => tags[n] ?? dev?.tags.find((t) => t.tag === n)).filter((t): t is TagDto => !!t);
}

export const DOT: Record<DeviceRuntimeState, string> = {
  Connected: "var(--green)", Connecting: "var(--amber)", Reconnecting: "var(--amber)", Faulted: "var(--red)", Disconnected: "var(--faint)",
};
export const STATE_WORD: Record<DeviceRuntimeState, string> = {
  Connected: "已连接", Connecting: "正在连接", Reconnecting: "连不上，正在重连", Faulted: "出故障了", Disconnected: "没连上",
};

/** 「已连接 · 11 min」：连着的时候加上连了多久（从 Runtime 记的状态变化时间算）。 */
export function stateText(dev: DeviceDto | undefined, now: number): string {
  if (!dev) return "Runtime 里没有这台设备";
  const w = STATE_WORD[dev.state] ?? dev.state;
  if (dev.state === "Connected" && dev.lastChangeAt) {
    const ms = now - new Date(dev.lastChangeAt).getTime();
    if (Number.isFinite(ms) && ms >= 0) return `${w} · ${duration(ms)}`;
  }
  return w;
}

/** 驱动类型名后面的协议（「SiliconCarbideChip_ModbusRTU」→「ModbusRTU」）；没有下划线就整个类型名。 */
export function protocolOf(typeName: string): string {
  const i = typeName.lastIndexOf("_");
  return i > 0 ? typeName.slice(i + 1) : typeName;
}

/** 连接参数的值：存档里填了用存档的，没填用驱动默认值。 */
export function paramValue(p: CommandParameterDto, saved: Record<string, string>): string {
  const v = saved[p.name];
  return v !== undefined && v !== "" ? v : p.default ?? "";
}

/**
 * 副标题里的关键连接参数：「COM1 · 9600 · 站号 1」，只列这种驱动有的。
 * 走 MQTT 时串口那几项用不上，写成「MQTT（经网关）· 设备编号 · 站号 1」；别的不是直连的方式前面写上是哪种。
 */
export function connSummary(values: Record<string, string>): string {
  const out: string[] = [];
  const via = values["通信方式"];
  if (via === "Mqtt") {
    out.push(VIA.Mqtt);
    out.push(values["MQTT设备编号"] || "还没填设备编号");
    if (values["Modbus站号"]) out.push(`站号 ${values["Modbus站号"]}`);
    return out.join(" · ");
  }
  if (via && via !== "Direct" && VIA[via]) out.push(VIA[via]);
  if (values["串口号"]) out.push(values["串口号"]);
  if (values["波特率"]) out.push(values["波特率"]);
  if (values["Modbus站号"]) out.push(`站号 ${values["Modbus站号"]}`);
  return out.join(" · ");
}

/** 「通信方式」的选项 → 人话（画板「怎么连」那一排）。 */
export const VIA: Record<string, string> = {
  Direct: "直连串口", PLC: "经 PLC", ModbusTcp: "Modbus TCP", ZLanGateway: "ZLAN 网关", RemoteServer: "远程服务器", Mqtt: "MQTT（经网关）",
};

export function typeOf(types: DeviceTypeDto[] | null, typeName: string): DeviceTypeDto | undefined {
  return types?.find((t) => t.typeName === typeName);
}

/** 命令的值：数字按 num 的规则，布尔写是 / 否。 */
export function show(v: unknown): string {
  if (v === null || v === undefined || v === "") return "—";
  if (typeof v === "boolean") return v ? "是" : "否";
  if (typeof v === "number") return Number.isInteger(v) ? String(v) : String(Math.round(v * 1000) / 1000);
  if (typeof v === "object") return JSON.stringify(v);
  return String(v);
}

export function errText(e: unknown): string {
  return e instanceof Error ? e.message : String(e);
}
