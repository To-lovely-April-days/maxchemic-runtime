import type {
  CanvasLayoutDto, DeploymentDto, DeviceDto, DeviceTypeDto, FlowDefinition, FlowRunDto, InteractionRequestDto,
  AlarmDto, AlarmRuleDto, DeviceCommandDto, FlowValidationDto, ManualCommandResultDto, SerialPortDto, CommandParameterDto, ControlMeDto, ControlScope, ControlStateDto, ProjectSummaryDto, RuntimeStatus, StartRunRequest, TagDto, TagHistoryDto,
} from "./types";

/** Runtime 返回的错误：detail 是给人看的一句话（Runtime 里已经写成人话）。 */
export class ApiError extends Error {
  constructor(public status: number, message: string) {
    super(message);
  }
}

/**
 * 这个浏览器是哪个终端：第一次打开时生成，存在本地（控制权按它认人，架构 4.5）。
 * 每个请求都带上终端号和登录名；Runtime 按连接来自本机还是别处判断是现场还是远程。
 */
export function terminalId(): string {
  try {
    let id = localStorage.getItem("mc.terminal");
    if (!id) {
      id = "t-" + (crypto.randomUUID?.() ?? Math.random().toString(16).slice(2)).slice(0, 12);
      localStorage.setItem("mc.terminal", id);
    }
    return id;
  } catch {
    return "t-session";
  }
}

function userName(): string | null {
  try {
    return sessionStorage.getItem("mc.user");
  } catch {
    return null;
  }
}

async function call<T>(method: string, url: string, body?: unknown, raw = false): Promise<T> {
  let res: Response;
  const headers: Record<string, string> = { "X-Terminal-Id": terminalId() };
  const user = userName();
  if (user) headers["X-User"] = encodeURIComponent(user);
  if (body !== undefined) headers["Content-Type"] = "application/json";
  try {
    res = await fetch("/api/v1" + url, {
      method,
      headers,
      body: body === undefined ? undefined : raw ? (body as string) : JSON.stringify(body),
    });
  } catch {
    throw new ApiError(0, "连不上 Runtime");
  }
  if (!res.ok) {
    let detail = `${res.status} ${res.statusText}`;
    try {
      const p = await res.json();
      if (p?.detail) detail = p.detail;
    } catch { /* 没有正文就用状态码 */ }
    throw new ApiError(res.status, detail);
  }
  if (res.status === 204) return undefined as T;
  const text = await res.text();
  return (text ? JSON.parse(text) : undefined) as T;
}

const cache = new Map<string, Promise<unknown>>();
function cached<T>(key: string, load: () => Promise<T>): Promise<T> {
  let p = cache.get(key) as Promise<T> | undefined;
  if (!p) {
    p = load();
    cache.set(key, p);
    p.catch(() => cache.delete(key));
  }
  return p;
}

/** 404 时返回 null（「还没有」不算错）。 */
async function maybe<T>(p: Promise<T>): Promise<T | null> {
  try {
    return await p;
  } catch (e) {
    if (e instanceof ApiError && e.status === 404) return null;
    throw e;
  }
}

export const api = {
  status: () => call<RuntimeStatus>("GET", "/status"),

  devices: () => call<DeviceDto[]>("GET", "/devices"),
  deviceTypes: () => call<DeviceTypeDto[]>("GET", "/device-types"),
  /** 一种驱动的命令和参数表（属性面板用），按驱动类型名缓存 */
  commands: (typeName: string) => cached("cmd:" + typeName, () => call<DeviceCommandDto[]>("GET", `/device-types/${encodeURIComponent(typeName)}/commands`)),
  emergencyStop: () => call<unknown>("POST", "/emergency-stop"),
  connectDevice: (id: string) => call<DeviceDto>("POST", `/devices/${encodeURIComponent(id)}/connect`),
  disconnectDevice: (id: string) => call<DeviceDto>("POST", `/devices/${encodeURIComponent(id)}/disconnect`),
  /** 驱动的配置参数（连接设置）；default 是驱动的默认值 */
  typeParameters: (typeName: string) => cached("par:" + typeName, () => call<CommandParameterDto[]>("GET", `/device-types/${encodeURIComponent(typeName)}/parameters`)),
  /** 已部署设备现在实际用的配置参数（default 字段是当前值） */
  deviceParameters: (id: string) => call<CommandParameterDto[]>("GET", `/devices/${encodeURIComponent(id)}/parameters`),
  /** 手动执行一条命令（设备面板的「调试」）；流程在用这台设备、设备没连上时 409 */
  runCommand: (id: string, command: string, parameters: Record<string, string>, operator?: string) =>
    call<ManualCommandResultDto>("POST", `/devices/${encodeURIComponent(id)}/commands/${encodeURIComponent(command)}`, { parameters, operator }),
  commandHistory: (id: string) => call<{ blocked: string | null; history: ManualCommandResultDto[] }>("GET", `/devices/${encodeURIComponent(id)}/commands/history`),
  serialPorts: () => call<SerialPortDto[]>("GET", "/system/serial-ports"),

  tagSnapshot: (devices?: string[], tags?: string[]) =>
    call<TagDto[]>("GET", `/tags/snapshot?${new URLSearchParams({ ...(devices ? { devices: devices.join(",") } : {}), ...(tags ? { tags: tags.join(",") } : {}) })}`),
  tagHistory: (tag: string, minutes = 30, maxPoints = 600) =>
    call<TagHistoryDto>("GET", `/tags/history?${new URLSearchParams({ tag, minutes: String(minutes), maxPoints: String(maxPoints) })}`),

  projects: () => call<ProjectSummaryDto[]>("GET", "/projects"),
  project: (id: string) => call<string>("GET", `/projects/${encodeURIComponent(id)}`),
  saveProject: (id: string, json: string) => call<void>("PUT", `/projects/${encodeURIComponent(id)}`, json, true),
  createProject: (name: string) => call<{ id: string }>("POST", "/projects", { name }),
  deleteProject: (id: string) => call<void>("DELETE", `/projects/${encodeURIComponent(id)}`),
  deployProject: (id: string) => call<DeploymentDto>("POST", `/projects/${encodeURIComponent(id)}/deploy`),

  deployment: () => maybe(call<DeploymentDto>("GET", "/deployment")),
  deployedCanvas: () => maybe(call<CanvasLayoutDto>("GET", "/deployment/canvas")),
  flow: () => maybe(call<FlowDefinition>("GET", "/flow")),
  /** 只校验不部署：请求体是整份 .mcp 存档 */
  validateFlow: (projectJson: string) => call<FlowValidationDto>("POST", "/flows/validate", projectJson, true),

  runs: () => call<FlowRunDto[]>("GET", "/runs"),
  currentRun: () => maybe(call<FlowRunDto>("GET", "/runs/current")),
  runVariables: (runId: string) => call<Record<string, unknown>>("GET", `/runs/${encodeURIComponent(runId)}/variables`),
  startRun: (req: StartRunRequest = {}) => call<FlowRunDto>("POST", "/runs", req),
  pauseRun: (runId: string) => call<FlowRunDto>("POST", `/runs/${encodeURIComponent(runId)}/pause`),
  resumeRun: (runId: string) => call<FlowRunDto>("POST", `/runs/${encodeURIComponent(runId)}/resume`),
  stopRun: (runId: string) => call<FlowRunDto>("POST", `/runs/${encodeURIComponent(runId)}/stop`),

  activeAlarms: () => call<AlarmDto[]>("GET", "/alarms/active"),
  alarmHistory: (limit = 200) => call<AlarmDto[]>("GET", `/alarms/history?limit=${limit}`),
  ackAlarm: (id: string, operator?: string) => call<AlarmDto>("POST", `/alarms/${encodeURIComponent(id)}/ack`, { operator }),
  ackAllAlarms: (operator?: string) => call<AlarmDto[]>("POST", "/alarms/ack-all", { operator }),
  /** 屏蔽：要写原因，时长 1 分钟到 24 小时 */
  shelveAlarm: (id: string, reason: string, minutes: number, operator?: string) => call<AlarmDto>("POST", `/alarms/${encodeURIComponent(id)}/shelve`, { reason, minutes, operator }),
  unshelveAlarm: (id: string, operator?: string) => call<AlarmDto>("POST", `/alarms/${encodeURIComponent(id)}/unshelve`, { operator }),
  alarmRules: () => call<AlarmRuleDto[]>("GET", "/alarms/rules"),
  saveAlarmRules: (rules: AlarmRuleDto[]) => call<AlarmRuleDto[]>("PUT", "/alarms/rules", rules),

  control: () => call<ControlStateDto>("GET", "/control"),
  controlMe: () => call<ControlMeDto>("GET", "/control/me"),
  /** 远程申请控制：想做什么、要多久（分钟，或到流程结束）、为什么 */
  askControl: (scopes: ControlScope[], minutes: number | null, untilRunEnds: boolean, reason: string) =>
    call<unknown>("POST", "/control/ask", { scopes, minutes, untilRunEnds, reason, user: userName() }),
  cancelControlRequest: () => call<ControlStateDto>("POST", "/control/cancel"),
  grantControl: (requestId: string) => call<ControlStateDto>("POST", `/control/requests/${encodeURIComponent(requestId)}/grant`, { user: userName() }),
  denyControl: (requestId: string, reason: string) => call<ControlStateDto>("POST", `/control/requests/${encodeURIComponent(requestId)}/deny`, { user: userName(), reason }),
  releaseControl: () => call<ControlStateDto>("POST", "/control/release"),
  takeBackControl: (reason?: string) => call<ControlStateDto>("POST", "/control/take-back", { user: userName(), reason }),

  pendingInteractions: () => call<InteractionRequestDto[]>("GET", "/interactions/pending"),
  respond: (interactionId: string, optionId: string) => call<void>("POST", `/interactions/${encodeURIComponent(interactionId)}/respond`, { optionId }),
};
