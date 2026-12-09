import type {
  CanvasLayoutDto, DeploymentDto, DeviceDto, DeviceTypeDto, FlowDefinition, FlowRunDto, InteractionRequestDto,
  ProjectSummaryDto, RuntimeStatus, StartRunRequest, TagDto, TagHistoryDto,
} from "./types";

/** Runtime 返回的错误：detail 是给人看的一句话（Runtime 里已经写成人话）。 */
export class ApiError extends Error {
  constructor(public status: number, message: string) {
    super(message);
  }
}

async function call<T>(method: string, url: string, body?: unknown, raw = false): Promise<T> {
  let res: Response;
  try {
    res = await fetch("/api/v1" + url, {
      method,
      headers: body === undefined ? undefined : { "Content-Type": "application/json" },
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
  emergencyStop: () => call<unknown>("POST", "/emergency-stop"),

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

  runs: () => call<FlowRunDto[]>("GET", "/runs"),
  currentRun: () => maybe(call<FlowRunDto>("GET", "/runs/current")),
  runVariables: (runId: string) => call<Record<string, unknown>>("GET", `/runs/${encodeURIComponent(runId)}/variables`),
  startRun: (req: StartRunRequest = {}) => call<FlowRunDto>("POST", "/runs", req),
  pauseRun: (runId: string) => call<FlowRunDto>("POST", `/runs/${encodeURIComponent(runId)}/pause`),
  resumeRun: (runId: string) => call<FlowRunDto>("POST", `/runs/${encodeURIComponent(runId)}/resume`),
  stopRun: (runId: string) => call<FlowRunDto>("POST", `/runs/${encodeURIComponent(runId)}/stop`),

  pendingInteractions: () => call<InteractionRequestDto[]>("GET", "/interactions/pending"),
  respond: (interactionId: string, optionId: string) => call<void>("POST", `/interactions/${encodeURIComponent(interactionId)}/respond`, { optionId }),
};
