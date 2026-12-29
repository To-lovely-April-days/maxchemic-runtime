import type {
  UnitAllocationDto, ScheduleDto, DeviceUseStateDto, DeviceUsageDto, NotifyPeopleDto, NotifyPersonDto, DutyShiftDto, NotifyEscalateDto, NotifyPauseBriefDto, RunEstimateDto, RetentionPreviewDto, FlowDraftDto, ResultFileDto, DoeFileReadDto, FillManyItem, NotifyChannelBriefDto, NotifyChannelDto, NotifyQuietDto, NotifyRuleDto, NotifySettingsDto, NotifyTestResultDto, SaveNotifyChannel,
  CanvasLayoutDto, DeploymentDto, DeviceDto, DeviceTypeDto, FlowDefinition, FlowRunDto, InteractionRequestDto,
  AlarmDto, AlarmRuleDto, AuditPageDto, AuditQuery, AuditVerifyDto, AuthStatusDto, CreateUserRequest, LoginResponse, MeDto, OneTimePasswordDto,
  PermissionMatrixDto, SetupRequest, SignatureRequest, UpdateUserRequest, UserDto, UserRole, DeviceCommandDto, FlowValidationDto, ManualCommandResultDto, SerialPortDto, CommandParameterDto, ControlMeDto, ControlScope, ControlStateDto, ProjectSummaryDto, RuntimeStatus, StartRunRequest, TagDto, TagHistoryDto,
  AuditEntryDto, ExperimentResultInput, ResultNameDto, ExperimentDetailDto, ExperimentFacetsDto, ExperimentNoteDto, ExperimentPageDto, ExperimentQuery, HistoryStatusDto, NodeRecordDto, NodeStatusChangedDto, ReportDto, ReportRequest,
  DataViewDto, DataExportRequest, SystemSettingsDto, SystemSettingsRequest, StorageDto, BackupDto, DriversDto, AboutDto,
  ProjectReviewDto, FlowReviewDto, FlowVersionDto, FlowDiffDto,
  InterlocksDto, InterlockRuleDto, InterlockBypassDto,
  MaterialsDto, MaterialNeedsDto, MaterialDto, MaterialLogDto, RefillMaterialRequest, RunQueueDto,
  AssistantModelDto, AssistantSettingsDto, AssistantStatusDto, AssistantReplyDto, AssistantTestResultDto,
  DoeDto, DoeEngineStatusDto, DoeSummaryDto, DoeCandidatesDto, DoeSuggestionDto, DoeSurfaceDto, EditDoeRequest, DoePreviewDto, DoeVariableDto, DoeSummaryReportDto, WriteBackPreviewDto, SamplesDto, FillWellsRequest, SampleScanDto, SampleMoveDto, SampleDto, SampleLocationDto, RegisterSampleRequest,
  AccessDeviceDto, SaveAccessDevice, AccessTestResultDto, AccessPersonDto, AccessCardReadDto, AccessRecordDto, AccessFullSyncDto,
  KineticsDto, KinSeriesDto, KinPreviewDto, KinImportRequest, KinDatasetDto, KinFitDto, KinModel, KinSafetyInputDto, KinSafetyDto, KinReportDto, InterlockTestRunDto, DoeReportDto, RestoreStatusDto, LoopIdentifyResultDto, LoopPidDto, LoopProcessModelDto, LoopStepTestRequest, LoopStepTestStatusDto, LoopSuggestResultDto, LoopMpcStatusDto, LoopSimulationDto } from "./types";

/**
 * Runtime 返回的错误：message 是给人看的一句话（Runtime 里已经写成人话），code 给界面分辨要做什么：
 *   login-required（401，已经回到登录页）、no-permission / no-control（403）、must-change-password（403，先改密码）、
 *   reason-required（400）、sign-required（428）、sign-password-not-set（409，先让他设签名密码）、sign-wrong（403）、sign-locked（423）、
 *   login-failed / login-locked / remote-not-allowed / disabled / one-time-expired（登录时）。
 */
export class ApiError extends Error {
  constructor(public status: number, message: string, public code: string | null = null, public title: string | null = null) {
    super(message);
  }
}

/**
 * 这个浏览器是哪个终端：第一次打开时生成，存在本地（控制权按它认人，架构 4.5）。
 * 每个请求都带上终端号；Runtime 按连接来自本机还是别处判断是现场还是远程。
 */
export function terminalId(): string {
  try {
    // 大屏（#/screen）算另一个终端：它一直开着，不能让 Runtime 以为这台的操作窗口还在线（控制权交不回来）
    const key = location.hash.startsWith("#/screen") ? "mc.terminal.screen" : "mc.terminal";
    let id = localStorage.getItem(key);
    if (!id) {
      id = (key === "mc.terminal" ? "t-" : "s-") + (crypto.randomUUID?.() ?? Math.random().toString(16).slice(2)).slice(0, 12);
      localStorage.setItem(key, id);
    }
    return id;
  } catch {
    return "t-session";
  }
}

// ---- 登录（凭证只放 sessionStorage：关掉标签页就没了） ----

export type StoredSession = { token: string; expiresAt: string; me: MeDto };
const SESSION_KEY = "mc.session";

export function session(): StoredSession | null {
  try {
    const raw = sessionStorage.getItem(SESSION_KEY);
    return raw ? (JSON.parse(raw) as StoredSession) : null;
  } catch {
    return null;
  }
}

/** 登录状态变了（登录、退出、被踢出）时发 "mc-session" 事件：实时连接据此重连。 */
export function setSession(s: StoredSession | null) {
  try {
    if (s) sessionStorage.setItem(SESSION_KEY, JSON.stringify(s));
    else sessionStorage.removeItem(SESSION_KEY);
  } catch { /* 存不下就只在这一页有效 */ }
  window.dispatchEvent(new Event("mc-session"));
}

export function token(): string | null {
  return session()?.token ?? null;
}

/** 登录失效了：清掉凭证，回登录页。 */
export function sessionLost() {
  if (session()) setSession(null);
  if (!location.hash.startsWith("#/login")) location.hash = "#/login";
}

async function send(method: string, url: string, body?: unknown, raw = false): Promise<Response> {
  let res: Response;
  const headers: Record<string, string> = { "X-Terminal-Id": terminalId() };
  const t = token();
  if (t) headers["Authorization"] = "Bearer " + t;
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
    let code: string | null = null;
    let title: string | null = null;
    try {
      const p = await res.json();
      if (p?.detail) detail = p.detail;
      if (typeof p?.code === "string") code = p.code;
      if (typeof p?.title === "string") title = p.title;
    } catch { /* 没有正文就用状态码 */ }
    if (res.status === 401 && code === "login-required") sessionLost();
    throw new ApiError(res.status, detail, code, title);
  }
  return res;
}

// 正在取的数据有几个（只数「取」，不数「改」；流程检查算取）。换页面时等它们回来再把新的一页亮出来（app/router.ts），
// 不然看到的是页面先出来一个空架子，里面的东西再一块一块蹦出来。
let reading = 0;

async function call<T>(method: string, url: string, body?: unknown, raw = false): Promise<T> {
  // 流程检查虽然是 POST，其实也是「取」（把流程发过去，拿检查结果回来画在页面上）
  const counts = method === "GET" || url === "/flows/validate";
  if (counts) reading++;
  try {
    const res = await send(method, url, body, raw);
    if (res.status === 204) return undefined as T;
    const text = await res.text();
    return (text ? JSON.parse(text) : undefined) as T;
  } finally {
    if (counts) reading--;
  }
}

/**
 * 等「这一页要的数据都取回来、也画上去了」：没有正在取的、并且安静了一小会儿（一个取完接着取下一个的也等得到）。
 * 最多等 maxMs：取得慢的（长曲线、历史）不能让人点了半天没反应，到点就先亮出来，剩下的后到。
 */
export function dataQuiet(maxMs: number): Promise<void> {
  return new Promise((done) => {
    const started = Date.now();
    let quietSince: number | null = null;
    const check = () => {
      const now = Date.now();
      if (now - started >= maxMs) return done();
      if (reading > 0) quietSince = null;
      else if (quietSince == null) quietSince = now;
      else if (now - quietSince >= 45) return done();
      setTimeout(check, 15);
    };
    setTimeout(check, 0);
  });
}

/** 签名和原因（要签名的操作带上；不要的不带） */
export type Signed = { reason?: string; signature?: SignatureRequest };

function query(q: Record<string, string | number | boolean | undefined | null>): string {
  const p = new URLSearchParams();
  for (const [k, v] of Object.entries(q)) if (v !== undefined && v !== null && v !== "") p.set(k, String(v));
  const s = p.toString();
  return s ? "?" + s : "";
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

  // ---- 登录和自己的账号 ----
  authStatus: () => call<AuthStatusDto>("GET", "/auth/status"),
  /** 第一次：建第一个管理员（只能在现场工作站上，一个账号都没有时）。成功后已经登录。 */
  setup: async (req: SetupRequest) => {
    const r = await call<LoginResponse>("POST", "/auth/setup", req);
    setSession({ token: r.token, expiresAt: r.expiresAt, me: r.me });
    return r;
  },
  /** 登录成功后凭证存进 sessionStorage；mustChangePassword=true 时先调 changePassword */
  login: async (employeeNo: string, password: string) => {
    const r = await call<LoginResponse>("POST", "/auth/login", { employeeNo, password });
    setSession({ token: r.token, expiresAt: r.expiresAt, me: r.me });
    return r;
  },
  logout: async () => {
    try { await call<void>("POST", "/auth/logout"); } finally { setSession(null); }
  },
  me: async () => {
    const me = await call<MeDto>("GET", "/auth/me");
    const s = session();
    if (s) setSession({ ...s, me });
    return me;
  },
  /** 锁屏解锁：输登录密码（输错 5 次锁 5 分钟） */
  unlock: (password: string) => call<void>("POST", "/auth/unlock", { password }),
  changePassword: (oldPassword: string, newPassword: string) => call<MeDto>("POST", "/auth/password", { old: oldPassword, new: newPassword }),
  /** 设 / 改签名密码（和登录密码分开），要先输登录密码 */
  setSignPassword: (loginPassword: string, newSignPassword: string) => call<MeDto>("POST", "/auth/sign-password", { loginPassword, newSignPassword }),
  permissions: () => cached("permissions", () => call<PermissionMatrixDto>("GET", "/auth/permissions")),

  // ---- 管理账号（管理员；写操作要签名） ----
  users: () => call<UserDto[]>("GET", "/users"),
  user: (id: string) => call<UserDto>("GET", `/users/${encodeURIComponent(id)}`),
  createUser: (req: CreateUserRequest, signature: SignatureRequest) => call<OneTimePasswordDto>("POST", "/users", { ...req, signature }),
  updateUser: (id: string, req: UpdateUserRequest, signature: SignatureRequest) => call<UserDto>("PUT", `/users/${encodeURIComponent(id)}`, { ...req, signature }),
  /** until 给了就是临时的，到时间自动改回；reason 必填 */
  changeRole: (id: string, role: UserRole, until: string | null, reason: string, signature: SignatureRequest) =>
    call<UserDto>("PUT", `/users/${encodeURIComponent(id)}/role`, { role, until, reason, signature }),
  resetUser: (id: string, what: { login: boolean; sign: boolean; logoutOthers: boolean }, signature: SignatureRequest) =>
    call<OneTimePasswordDto>("POST", `/users/${encodeURIComponent(id)}/reset`, { ...what, signature }),
  /** at 不给就马上停用（她登录着的会被退出）；reason 必填 */
  disableUser: (id: string, reason: string, at: string | null, signature: SignatureRequest) =>
    call<UserDto>("POST", `/users/${encodeURIComponent(id)}/disable`, { reason, at, signature }),
  enableUser: (id: string, signature: SignatureRequest) => call<UserDto>("POST", `/users/${encodeURIComponent(id)}/enable`, { signature }),

  // ---- 审计记录（工艺员、管理员能看） ----
  audit: (q: AuditQuery = {}) => call<AuditPageDto>("GET", "/audit" + query(q)),
  auditVerify: () => call<AuditVerifyDto>("GET", "/audit/verify"),
  /** 导出 CSV（带指纹列）。要带登录凭证，所以不能直接用链接，拿到 Blob 再存 */
  auditExport: async (q: AuditQuery = {}) => (await send("GET", "/audit/export" + query({ ...q, offset: undefined, limit: undefined }))).blob(),

  // ---- 历史实验（架构 4.7） ----
  historyStatus: () => call<HistoryStatusDto>("GET", "/history/status"),
  experiments: (q: ExperimentQuery = {}) => call<ExperimentPageDto>("GET", "/experiments" + query(q)),
  experimentFacets: () => call<ExperimentFacetsDto>("GET", "/experiments/facets"),
  experiment: (runId: string) => call<ExperimentDetailDto>("GET", `/experiments/${encodeURIComponent(runId)}`),
  experimentOperations: (runId: string) => call<AuditEntryDto[]>("GET", `/experiments/${encodeURIComponent(runId)}/operations`),
  /** from / to 给了就只取这一段（数据页看最近 10 min 用） */
  experimentSeries: (runId: string, tags: string[], maxPoints = 800, from?: string | null, to?: string | null) =>
    call<TagHistoryDto[]>("GET", `/experiments/${encodeURIComponent(runId)}/series` + query({ tags: tags.join(","), maxPoints, from: from ?? undefined, to: to ?? undefined })),
  runEstimate: (runId: string) => call<RunEstimateDto>("GET", `/runs/${encodeURIComponent(runId)}/estimate`),
  signExperiment: (runId: string, signature: SignatureRequest) => call<ExperimentDetailDto>("POST", `/experiments/${encodeURIComponent(runId)}/sign`, { signature }),
  saveExperimentResults: (runId: string, results: ExperimentResultInput[]) => call<ExperimentDetailDto>("POST", `/experiments/${encodeURIComponent(runId)}/results`, { results }),
  experimentResultNames: (flow: string | null) => call<ResultNameDto[]>("GET", `/experiments/result-names${flow ? `?flow=${encodeURIComponent(flow)}` : ""}`),
  readExperimentFile: (runId: string, fileName: string, base64: string, targets: string[]) =>
    call<ResultFileDto>("POST", `/experiments/${encodeURIComponent(runId)}/read-file`, { fileName, base64, targets }),
  addExperimentNote: (runId: string, text: string) => call<ExperimentNoteDto>("POST", `/experiments/${encodeURIComponent(runId)}/notes`, { text }),
  /** PDF：拿回报告内容（界面排版后用浏览器打印） */
  reportPdf: (runId: string, req: Omit<ReportRequest, "format">) => call<ReportDto>("POST", `/experiments/${encodeURIComponent(runId)}/report`, { ...req, format: "pdf" }),
  /** 批量导出：选的几次一次一行的 Excel；校验码在响应头里 */
  batchReport: async (runIds: string[], watermark: string | null) => {
    const r = await send("POST", "/experiments/batch-report", { runIds, watermark });
    return { blob: await r.blob(), fingerprint: r.headers.get("X-Report-Fingerprint") };
  },
  /** Excel：拿回文件（要带登录凭证，所以拿 Blob 再存），校验码在响应头里 */
  reportExcel: async (runId: string, req: Omit<ReportRequest, "format">) => {
    const r = await send("POST", `/experiments/${encodeURIComponent(runId)}/report`, { ...req, format: "excel" });
    return { blob: await r.blob(), fingerprint: r.headers.get("X-Report-Fingerprint") };
  },
  /** 联锁：看、加 / 改（管理员签名 + 原因）、删、旁路（两个人签）、结束旁路、现场复位（签名）、试一下 */
  interlocks: () => call<InterlocksDto>("GET", "/interlocks"),
  saveInterlock: (rule: InterlockRuleDto, reason: string, signature: SignatureRequest, version?: number) => call<InterlockRuleDto>("POST", "/interlocks", { rule, reason, signature, version }),
  deleteInterlock: (n: number, reason: string, signature: SignatureRequest) => call<InterlockRuleDto>("DELETE", `/interlocks/${n}`, { reason, signature }),
  bypassInterlock: (n: number, body: { reason: string; minutes: number; approverEmployeeNo: string; approverPassword: string; signature: SignatureRequest }) =>
    call<InterlockBypassDto>("POST", `/interlocks/${n}/bypass`, body),
  unbypassInterlock: (n: number, reason: string, signature: SignatureRequest) => call<InterlocksDto>("POST", `/interlocks/${n}/unbypass`, { reason, signature }),
  resetInterlock: (n: number, checked: string[], note: string | null, signature: SignatureRequest) => call<InterlocksDto>("POST", `/interlocks/${n}/reset`, { checked, note, signature }),
  testAllInterlocks: () => call<InterlockTestRunDto>("POST", "/interlocks/test-all"),
  testInterlock: (rule: InterlockRuleDto, value: number | null, disconnected: boolean) => call<{ wouldTrip: boolean; text: string }>("POST", "/interlocks/test", { rule, value, disconnected }),
  // 原料
  materials: () => call<MaterialsDto>("GET", "/materials"),
  materialNeeds: () => call<MaterialNeedsDto>("GET", "/materials/needs"),
  saveMaterial: (material: MaterialDto) => call<MaterialDto>("POST", "/materials", { material }),
  deleteMaterial: (id: string) => call<MaterialDto>("DELETE", `/materials/${encodeURIComponent(id)}`),
  refillMaterial: (id: string, body: RefillMaterialRequest) => call<MaterialDto>("POST", `/materials/${encodeURIComponent(id)}/refill`, body),
  materialLog: (id: string) => call<MaterialLogDto[]>("GET", `/materials/${encodeURIComponent(id)}/log`),
  samples: () => call<SamplesDto>("GET", "/samples"),
  sampleScan: (code: string) => call<SampleScanDto>("GET", `/samples/scan?code=${encodeURIComponent(code)}`),
  sampleLog: (id: string) => call<SampleMoveDto[]>("GET", `/samples/${encodeURIComponent(id)}/log`),
  runSamples: (runId: string) => call<SampleDto[]>("GET", `/samples/run/${encodeURIComponent(runId)}`),
  saveSampleLocation: (location: SampleLocationDto) => call<SampleLocationDto>("POST", "/samples/locations", { location }),
  deleteSampleLocation: (id: string) => call<SampleLocationDto>("DELETE", `/samples/locations/${encodeURIComponent(id)}`),
  registerSample: (body: RegisterSampleRequest) => call<SampleDto>("POST", "/samples", body),
  moveSample: (id: string, locationId: string, slot: string | null, note: string | null = null) => call<SampleDto>("POST", `/samples/${encodeURIComponent(id)}/move`, { locationId, slot, note }),
  fillWells: (id: string, body: FillWellsRequest) => call<SampleDto>("POST", `/samples/${encodeURIComponent(id)}/wells`, body),
  sampleUsed: (id: string, note: string | null = null) => call<SampleDto>("POST", `/samples/${encodeURIComponent(id)}/used`, { note }),
  // 反应动力学和热安全
  kinetics: () => call<KineticsDto>("GET", "/kinetics"),
  kinSeries: (id: string) => call<KinSeriesDto>("GET", `/kinetics/datasets/${encodeURIComponent(id)}/series`),
  kinPreview: (fileName: string, contentBase64: string) => call<KinPreviewDto>("POST", "/kinetics/preview", { fileName, contentBase64 }),
  kinImport: (body: KinImportRequest) => call<KinDatasetDto>("POST", "/kinetics/datasets", body),
  kinSave: (dataset: KinDatasetDto) => call<KinDatasetDto>("POST", `/kinetics/datasets/${encodeURIComponent(dataset.id)}`, { dataset }),
  kinDelete: (id: string) => call<{ ok: boolean }>("DELETE", `/kinetics/datasets/${encodeURIComponent(id)}`),
  kinFit: (datasetIds: string[], model: KinModel) => call<KinFitDto>("POST", "/kinetics/fit", { datasetIds, model }),
  kinSafety: (input: KinSafetyInputDto) => call<KinSafetyDto>("POST", "/kinetics/safety", input),
  kinReport: (title: string | null, note: string | null) => call<KinReportDto>("POST", "/kinetics/report", { title, note }),
  // 小桐
  // 门禁
  accessDevices: () => call<AccessDeviceDto[]>("GET", "/access/devices"),
  saveAccessDevice: (d: SaveAccessDevice) => call<AccessDeviceDto>("POST", "/access/devices", d),
  deleteAccessDevice: (id: string) => call<AccessDeviceDto>("DELETE", `/access/devices/${encodeURIComponent(id)}`),
  testAccessDevice: (id: string) => call<AccessTestResultDto>("POST", `/access/devices/${encodeURIComponent(id)}/test`),
  fullSyncAccessDevice: (id: string) => call<AccessFullSyncDto>("POST", `/access/devices/${encodeURIComponent(id)}/sync`),
  readAccessCard: (id: string) => call<AccessCardReadDto>("POST", `/access/devices/${encodeURIComponent(id)}/read-card`),
  swipeAccessDevice: (id: string, cardNo: string | null, employeeNo: string | null) => call<{ ok: boolean }>("POST", `/access/devices/${encodeURIComponent(id)}/swipe`, { cardNo, employeeNo }),
  accessPeople: () => call<AccessPersonDto[]>("GET", "/access/people"),
  accessPerson: (userId: string) => call<AccessPersonDto>("GET", `/access/people/${encodeURIComponent(userId)}`),
  saveAccessPerson: (userId: string, req: { cards: string[]; validFrom: string | null; validTo: string | null; allowed: boolean }) =>
    call<AccessPersonDto>("PUT", `/access/people/${encodeURIComponent(userId)}`, req),
  saveAccessFace: (userId: string, photo: string, consent: boolean) => call<AccessPersonDto>("POST", `/access/people/${encodeURIComponent(userId)}/face`, { photo, consent }),
  /** 录过的照片（要带登录凭证，所以拿 Blob） */
  accessFace: async (userId: string) => (await send("GET", `/access/people/${encodeURIComponent(userId)}/face`)).blob(),
  deleteAccessFace: (userId: string) => call<AccessPersonDto>("DELETE", `/access/people/${encodeURIComponent(userId)}/face`),
  clearAccessPerson: (userId: string) => call<AccessPersonDto>("DELETE", `/access/people/${encodeURIComponent(userId)}`),
  resyncAccessPerson: (userId: string) => call<AccessPersonDto>("POST", `/access/people/${encodeURIComponent(userId)}/sync`),
  accessRecords: (userId: string | null, limit = 100) => call<AccessRecordDto[]>("GET", `/access/records?limit=${limit}${userId ? "&userId=" + encodeURIComponent(userId) : ""}`),
  notifyChannelsBrief: () => call<NotifyChannelBriefDto[]>("GET", "/notify/channels/brief"),
  notifySettings: () => call<NotifySettingsDto>("GET", "/notify/settings"),
  saveNotifyChannel: (c: SaveNotifyChannel) => call<NotifyChannelDto>("POST", "/notify/channels", c),
  deleteNotifyChannel: (id: string) => call<NotifyChannelDto>("DELETE", `/notify/channels/${encodeURIComponent(id)}`),
  saveNotifyRules: (rules: NotifyRuleDto[], quiet: NotifyQuietDto, people: NotifyPeopleDto, escalate?: NotifyEscalateDto, pauseMinutes?: number) => call<NotifySettingsDto>("POST", "/notify/rules", { rules, quiet, people, escalate, pauseMinutes }),
  notifyPauseBrief: () => call<NotifyPauseBriefDto>("GET", "/notify/pause-brief"),
  notifyPeople: () => call<NotifyPersonDto[]>("GET", "/notify/people"),
  saveNotifyDuty: (shifts: DutyShiftDto[]) => call<NotifySettingsDto>("POST", "/notify/duty", { shifts }),
  testNotifyChannel: (id: string) => call<NotifyTestResultDto>("POST", `/notify/channels/${encodeURIComponent(id)}/test`),
  assistantStatus: () => call<AssistantStatusDto>("GET", "/assistant/status"),
  assistantSettings: () => call<AssistantSettingsDto>("GET", "/assistant/settings"),
  saveAssistantModel: (m: { id: string | null; name: string; provider: string; baseUrl: string | null; model: string; apiKey: string | null }) => call<AssistantModelDto>("POST", "/assistant/models", m),
  deleteAssistantModel: (id: string) => call<AssistantModelDto>("DELETE", `/assistant/models/${encodeURIComponent(id)}`),
  setAssistantActive: (activeId: string | null, sendData: boolean | null) => call<AssistantSettingsDto>("POST", "/assistant/active", { activeId, sendData }),
  testAssistantModel: (id: string) => call<AssistantTestResultDto>("POST", `/assistant/models/${encodeURIComponent(id)}/test`),
  draftFlow: (projectId: string, messages: { role: "user" | "assistant"; text: string }[]) => call<FlowDraftDto>("POST", "/assistant/draft-flow", { projectId, messages }),
  assistantChat: (context: { kind: string; id: string | null }, messages: { role: "user" | "assistant"; text: string }[]) =>
    call<AssistantReplyDto>("POST", "/assistant/chat", { context, messages }),
  // DOE
  doeList: () => call<DoeSummaryDto[]>("GET", "/doe"),
  doeEngine: () => call<DoeEngineStatusDto>("GET", "/doe/engine"),
  doe: (id: string) => call<DoeDto>("GET", `/doe/${encodeURIComponent(id)}`),
  doeNext: (id: string) => call<DoeSuggestionDto | null>("GET", `/doe/${encodeURIComponent(id)}/next`),
  doeSurface: (id: string, x: string, y: string) => call<DoeSurfaceDto | null>("GET", `/doe/${encodeURIComponent(id)}/surface?x=${encodeURIComponent(x)}&y=${encodeURIComponent(y)}`),
  doeCandidates: (projectId: string) => call<DoeCandidatesDto>("GET", `/doe/candidates/${encodeURIComponent(projectId)}`),
  saveDoe: (doe: DoeDto) => call<DoeDto>("POST", "/doe", { doe }),
  deleteDoe: (id: string) => call<DoeDto>("DELETE", `/doe/${encodeURIComponent(id)}`),
  doeStart: (id: string) => call<DoeDto>("POST", `/doe/${encodeURIComponent(id)}/start`),
  doeResume: (id: string) => call<DoeDto>("POST", `/doe/${encodeURIComponent(id)}/resume`),
  doePauseAfter: (id: string, on: boolean) => call<DoeDto>("POST", `/doe/${encodeURIComponent(id)}/pause-after`, { on }),
  doeStop: (id: string, reason: string) => call<DoeDto>("POST", `/doe/${encodeURIComponent(id)}/stop`, { reason }),
  doeSkip: (id: string) => call<DoeDto>("POST", `/doe/${encodeURIComponent(id)}/skip`),
  doeAddTrial: (id: string, params: Record<string, number>) => call<DoeDto>("POST", `/doe/${encodeURIComponent(id)}/trials`, { params }),
  doeEdit: (id: string, body: EditDoeRequest) => call<DoeDto>("POST", `/doe/${encodeURIComponent(id)}/edit`, body),
  doePreview: (id: string, body: EditDoeRequest) => call<DoePreviewDto>("POST", `/doe/${encodeURIComponent(id)}/preview`, body),
  doeNextRound: (id: string, name: string | null, variables: DoeVariableDto[] | null, more: { fixed?: Record<string, number>; initialCount?: number; maxTrials?: number; narrow?: boolean } = {}) =>
    call<DoeDto>("POST", `/doe/${encodeURIComponent(id)}/next-round`, { name, variables, ...more }),
  doeSummary: (id: string) => call<DoeSummaryReportDto>("GET", `/doe/${encodeURIComponent(id)}/summary`),
  doeReport: (id: string) => call<DoeReportDto>("POST", `/doe/${encodeURIComponent(id)}/report`),
  doeConfirm: (id: string, params: Record<string, number>, count: number) => call<DoeDto>("POST", `/doe/${encodeURIComponent(id)}/confirm`, { params, count }),
  doeWriteBackPreview: (id: string, source: "trial" | "model", trial: number | null) =>
    call<WriteBackPreviewDto>("GET", `/doe/${encodeURIComponent(id)}/write-back?source=${source}${trial != null ? `&trial=${trial}` : ""}`),
  doeWriteBack: (id: string, body: { source: "trial" | "model"; trialNo: number | null; reviewerId: string | null; attachSummary: boolean; expectedVersion: number | null; params: Record<string, number> }, signature: SignatureRequest) =>
    call<FlowReviewDto>("POST", `/doe/${encodeURIComponent(id)}/write-back`, { ...body, signature }),
  doeReadFile: (id: string, fileName: string, base64: string) => call<DoeFileReadDto>("POST", `/doe/${encodeURIComponent(id)}/read-file`, { fileName, base64 }),
  doeFillMany: (id: string, items: FillManyItem[], submit: boolean) => call<DoeDto>("POST", `/doe/${encodeURIComponent(id)}/fill-many`, { items, submit }),
  doeReadResultFile: (id: string, no: number, fileName: string, base64: string) =>
    call<ResultFileDto>("POST", `/doe/${encodeURIComponent(id)}/trials/${no}/read-file`, { fileName, base64 }),
  doeFill: (id: string, no: number, body: { result: number | null; metrics: Record<string, number | null>; note: string | null; counted: boolean; submit: boolean }) =>
    call<DoeDto>("POST", `/doe/${encodeURIComponent(id)}/trials/${no}/fill`, body),
  // 排队
  queue: () => call<RunQueueDto>("GET", "/queue"),
  /** 排进来之前查设备冲突（只提醒） */
  queueCheck: (projectId: string) => call<{ devices: string[]; warnings: string[] }>("GET", `/queue/check?projectId=${encodeURIComponent(projectId)}`),
  queueAdd: (projectId: string, note: string | null, count: number) => call<RunQueueDto>("POST", "/queue/items", { projectId, note, count }),
  queueAddDoe: (doeId: string, count: number, note: string | null) => call<RunQueueDto>("POST", "/queue/doe", { doeId, count, note }),
  queueRemove: (id: string) => call<RunQueueDto>("DELETE", `/queue/items/${encodeURIComponent(id)}`),
  queueOrder: (ids: string[]) => call<RunQueueDto>("POST", "/queue/order", { ids }),
  queueAfterPrevious: (id: string, on: boolean) => call<RunQueueDto>("POST", `/queue/items/${encodeURIComponent(id)}/after-previous`, { on }),
  /** 排程：在跑的、排着的几点开始几点做完，每台设备被谁占着（OR-Tools 算的，只是预计） */
  schedule: () => call<ScheduleDto>("GET", "/schedule"),
  queueSettings: (body: { onError?: "pause" | "skip"; pauseAfterCurrent?: boolean; rinseProjectId?: string }) => call<RunQueueDto>("POST", "/queue/settings", body),
  queueClear: () => call<RunQueueDto>("POST", "/queue/clear"),
  queueStart: () => call<RunQueueDto>("POST", "/queue/start"),
  queueHold: () => call<RunQueueDto>("POST", "/queue/hold"),
  queueStop: (reason: string, signature: SignatureRequest) => call<RunQueueDto>("POST", "/queue/stop", { reason, signature }),
  /** 流程审核：版本和在审核中的那次、提交（签名）、撤回、退回（签名）、回复、批准发布（签名）、放弃草稿的改动、版本对比 */
  projectReview: (id: string) => call<ProjectReviewDto>("GET", `/projects/${encodeURIComponent(id)}/review`),
  submitReview: (id: string, body: { reasons: Record<string, string>; reviewerId: string | null; signature: SignatureRequest }) =>
    call<FlowReviewDto>("POST", `/projects/${encodeURIComponent(id)}/review/submit`, body),
  withdrawReview: (id: string) => call<FlowReviewDto>("POST", `/projects/${encodeURIComponent(id)}/review/withdraw`),
  returnReview: (id: string, body: { comment: string; verdicts: Record<string, { verdict: "ok" | "change"; comment: string | null }>; signature: SignatureRequest }) =>
    call<FlowReviewDto>("POST", `/projects/${encodeURIComponent(id)}/review/return`, body),
  replyReview: (id: string, text: string, changeId: string | null) => call<FlowReviewDto>("POST", `/projects/${encodeURIComponent(id)}/review/reply`, { text, changeId }),
  publishReview: (id: string, signature: SignatureRequest) => call<FlowVersionDto>("POST", `/projects/${encodeURIComponent(id)}/review/publish`, { signature }),
  discardDraft: (id: string) => call<{ version: number }>("POST", `/projects/${encodeURIComponent(id)}/review/discard`),
  flowDiff: (id: string, left?: string | null, right?: string | null) =>
    call<FlowDiffDto>("GET", `/projects/${encodeURIComponent(id)}/diff` + query({ left: left ?? undefined, right: right ?? undefined })),
  /** 设置页：所有终端共用的设置（改要管理员、记审计）、数据和备份、驱动、关于 */
  settings: () => call<SystemSettingsDto>("GET", "/settings"),
  saveSettings: (req: SystemSettingsRequest) => call<SystemSettingsDto>("PUT", "/settings", req),
  storage: () => call<StorageDto>("GET", "/system/storage"),
  retentionPreview: (days: number) => call<RetentionPreviewDto>("GET", `/system/retention-preview?days=${days}`),
  backupNow: () => call<BackupDto>("POST", "/system/backup"),
  /** 定下「下次启动 Runtime 时用这份备份恢复」（只是记下来）；取消 */
  restoreFrom: (file: string) => call<RestoreStatusDto>("POST", "/system/restore", { file }),
  restoreCancel: () => call<RestoreStatusDto>("DELETE", "/system/restore"),
  drivers: () => call<DriversDto>("GET", "/system/drivers"),
  about: () => call<AboutDto>("GET", "/system/about"),
  diagnostics: async () => (await send("POST", "/system/diagnostics")).blob(),
  /** 数据页：存过的字段组合（大家共用）、导出 CSV（全部的点） */
  dataViews: () => call<DataViewDto[]>("GET", "/data/views"),
  saveDataView: (name: string, fields: string[]) => call<DataViewDto>("POST", "/data/views", { name, fields }),
  deleteDataView: (id: string) => call<DataViewDto>("DELETE", `/data/views/${encodeURIComponent(id)}`),
  exportData: async (req: DataExportRequest) => (await send("POST", "/data/export", req)).blob(),
  /** 运行页刷新后：每一步的记录、每一步最近一次的状态 */
  runNodes: (runId: string) => call<NodeRecordDto[]>("GET", `/runs/${encodeURIComponent(runId)}/nodes`),
  runNodesLatest: (runId: string) => call<Record<string, NodeStatusChangedDto>>("GET", `/runs/${encodeURIComponent(runId)}/nodes/latest`),

  devices: () => call<DeviceDto[]>("GET", "/devices"),
  deviceTypes: () => call<DeviceTypeDto[]>("GET", "/device-types"),
  /** 一种驱动的命令和参数表（属性面板用），按驱动类型名缓存 */
  commands: (typeName: string) => cached("cmd:" + typeName, () => call<DeviceCommandDto[]>("GET", `/device-types/${encodeURIComponent(typeName)}/commands`)),
  emergencyStop: () => call<unknown>("POST", "/emergency-stop"),
  connectDevice: (id: string) => call<DeviceDto>("POST", `/devices/${encodeURIComponent(id)}/connect`),
  disconnectDevice: (id: string) => call<DeviceDto>("POST", `/devices/${encodeURIComponent(id)}/disconnect`),
  /** 不部署就调试：把项目画布上的这台设备按现在存着的设置在 Runtime 里建出来（已经有、设置一样就不动） */
  loadDevice: (id: string, projectId: string) => call<{ device: DeviceDto; created: boolean; note: string | null }>("POST", `/devices/${encodeURIComponent(id)}/load` + query({ project: projectId })),
  /** 画布上删掉了一台没部署、只是调试时建出来的设备：让 Runtime 把它卸掉（断开，放掉只有它在用的串口）。Runtime 里没有这台就什么都不做 */
  unloadDevice: (id: string) => call<{ removed: boolean }>("POST", `/devices/${encodeURIComponent(id)}/unload`),
  /** 单独把一台设备切到模拟或真机（以后部署、重启都按这个）；设备还没建出来时回 204 */
  setDeviceSimulation: (id: string, simulation: boolean) => call<DeviceDto | undefined>("POST", `/devices/${encodeURIComponent(id)}/simulation`, { simulation }),
  /** 驱动的配置参数（连接设置）；default 是驱动的默认值 */
  typeParameters: (typeName: string) => cached("par:" + typeName, () => call<CommandParameterDto[]>("GET", `/device-types/${encodeURIComponent(typeName)}/parameters`)),
  /** 已部署设备现在实际用的配置参数（default 字段是当前值） */
  deviceParameters: (id: string) => call<CommandParameterDto[]>("GET", `/devices/${encodeURIComponent(id)}/parameters`),
  /** 手动执行一条命令（设备面板的「调试」）；流程在用这台设备、设备没连上时 409 */
  runCommand: (id: string, command: string, parameters: Record<string, string>, operator?: string) =>
    call<ManualCommandResultDto>("POST", `/devices/${encodeURIComponent(id)}/commands/${encodeURIComponent(command)}`, { parameters, operator }),
  commandHistory: (id: string) => call<{ blocked: string | null; history: ManualCommandResultDto[] }>("GET", `/devices/${encodeURIComponent(id)}/commands/history`),
  serialPorts: () => call<SerialPortDto[]>("GET", "/system/serial-ports"),
  /** 这种驱动能不能经网关走 MQTT（这台电脑上有没有它的 MQTT 说明文件） */
  mqttSupport: (typeName: string) => call<{ ready: boolean; file: string; folder: string }>("GET", `/device-types/${encodeURIComponent(typeName)}/mqtt`),

  tagSnapshot: (devices?: string[], tags?: string[]) =>
    call<TagDto[]>("GET", `/tags/snapshot?${new URLSearchParams({ ...(devices ? { devices: devices.join(",") } : {}), ...(tags ? { tags: tags.join(",") } : {}) })}`),
  // 回路「帮我调参数」
  loopStepTest: () => call<LoopStepTestStatusDto | undefined>("GET", "/loop-tuning/step-test"),
  startLoopStepTest: (r: LoopStepTestRequest) => call<LoopStepTestStatusDto>("POST", "/loop-tuning/step-test", r),
  cancelLoopStepTest: () => call<LoopStepTestStatusDto | undefined>("POST", "/loop-tuning/step-test/cancel"),
  loopIdentifyHistory: (measureTag: string, outputTag: string, minutes: number) => call<LoopIdentifyResultDto>("POST", "/loop-tuning/identify-history", { measureTag, outputTag, minutes }),
  loopSuggest: (r: { model: LoopProcessModelDto; speed: string; current: LoopPidDto; from: number; to: number; periodSeconds: number; outputMin: number; outputMax: number; maxStep: number | null }) =>
    call<LoopSuggestResultDto>("POST", "/loop-tuning/suggest", r),
  loopMpcStatus: () => cached("loop-mpc", () => call<LoopMpcStatusDto>("GET", "/loop-tuning/mpc")),
  loopSimulateMpc: (r: { model: LoopProcessModelDto; from: number; to: number; periodSeconds: number; outputMin: number; outputMax: number; maxStep: number | null; weight: string; horizonSeconds: number | null; measuredMin: number | null; measuredMax: number | null }) =>
    call<LoopSimulationDto>("POST", "/loop-tuning/simulate-mpc", r),
  tagHistory: (tag: string, minutes = 30, maxPoints = 600) =>
    call<TagHistoryDto>("GET", `/tags/history?${new URLSearchParams({ tag, minutes: String(minutes), maxPoints: String(maxPoints) })}`),

  projects: () => call<ProjectSummaryDto[]>("GET", "/projects"),
  project: (id: string) => call<string>("GET", `/projects/${encodeURIComponent(id)}`),
  saveProject: (id: string, json: string) => call<void>("PUT", `/projects/${encodeURIComponent(id)}`, json, true),
  createProject: (name: string) => call<{ id: string }>("POST", "/projects", { name }),
  importProject: (content: string, fileName: string | null, name: string | null = null) => call<{ id: string }>("POST", "/projects/import", { content, fileName, name }),
  projectSamples: () => call<ProjectSummaryDto[]>("GET", "/project-samples"),
  copySample: (id: string) => call<{ id: string }>("POST", `/project-samples/${encodeURIComponent(id)}/copy`),
  deleteProject: (id: string) => call<void>("DELETE", `/projects/${encodeURIComponent(id)}`),
  /** 部署：发布过的项目部署最新发布的版本；draft=true 试跑草稿（只有 Runtime 在模拟模式时允许） */
  deployProject: (id: string, draft = false) => call<DeploymentDto>("POST", `/projects/${encodeURIComponent(id)}/deploy` + (draft ? "?draft=true" : "")),

  deployment: () => maybe(call<DeploymentDto>("GET", "/deployment")),
  deployedCanvas: () => maybe(call<CanvasLayoutDto>("GET", "/deployment/canvas")),
  flow: () => maybe(call<FlowDefinition>("GET", "/flow")),
  /** 只校验不部署：请求体是整份 .mcp 存档 */
  validateFlow: (projectJson: string) => call<FlowValidationDto>("POST", "/flows/validate", projectJson, true),

  runs: () => call<FlowRunDto[]>("GET", "/runs"),
  currentRun: () => maybe(call<FlowRunDto>("GET", "/runs/current")),
  /** 没结束的运行（几个实验同时跑时有几个） */
  activeRuns: () => call<FlowRunDto[]>("GET", "/runs/active"),
  run: (runId: string) => maybe(call<FlowRunDto>("GET", `/runs/${encodeURIComponent(runId)}`)),
  /** 这次运行实际用的流程（部署可能已经换成了别的项目） */
  runFlow: (runId: string) => maybe(call<FlowDefinition>("GET", `/runs/${encodeURIComponent(runId)}/flow`)),
  /** 每台分出去的设备归哪次运行 */
  allocations: () => call<UnitAllocationDto[]>("GET", "/allocations"),
  /** 设备在几个实验之间怎么用、谁占着、谁在等、要不要人看 */
  deviceUsage: (id: string) => call<DeviceUseStateDto>("GET", `/devices/${encodeURIComponent(id)}/usage`),
  setDeviceUsage: (id: string, u: Omit<DeviceUsageDto, "deviceId">) => call<DeviceUseStateDto>("POST", `/devices/${encodeURIComponent(id)}/usage`, { ...u, deviceId: id }),
  clearAttention: (id: string) => call<DeviceUseStateDto>("POST", `/devices/${encodeURIComponent(id)}/usage/clear-attention`),
  runVariables: (runId: string) => call<Record<string, unknown>>("GET", `/runs/${encodeURIComponent(runId)}/variables`),
  startRun: (req: StartRunRequest = {}) => call<FlowRunDto>("POST", "/runs", req),
  /** 暂停：keepDevices 设备保持现在的样子（否则让设备暂停正在做的）；reason 选填，记审计 */
  pauseRun: (runId: string, req: { keepDevices?: boolean; reason?: string } = {}) => call<FlowRunDto>("POST", `/runs/${encodeURIComponent(runId)}/pause`, req),
  setPauseReason: (runId: string, reason: string) => call<FlowRunDto>("POST", `/runs/${encodeURIComponent(runId)}/pause-reason`, { reason }),
  resumeRun: (runId: string) => call<FlowRunDto>("POST", `/runs/${encodeURIComponent(runId)}/resume`),
  /** 停止整个流程：要签名、写原因 */
  stopRun: (runId: string, signed: Signed = {}) => call<FlowRunDto>("POST", `/runs/${encodeURIComponent(runId)}/stop`, signed),

  activeAlarms: () => call<AlarmDto[]>("GET", "/alarms/active"),
  alarmHistory: (limit = 200) => call<AlarmDto[]>("GET", `/alarms/history?limit=${limit}`),
  // operator 不再用（署名是登录的人），留着参数只是为了不改调用的地方
  ackAlarm: (id: string, operator?: string) => call<AlarmDto>("POST", `/alarms/${encodeURIComponent(id)}/ack`, { operator }),
  ackAllAlarms: (operator?: string) => call<AlarmDto[]>("POST", "/alarms/ack-all", { operator }),
  silenceAlarm: (id: string) => call<AlarmDto>("POST", `/alarms/${encodeURIComponent(id)}/silence`),
  silenceAllAlarms: () => call<AlarmDto[]>("POST", "/alarms/silence-all"),
  /** 屏蔽：要写原因，时长 1 分钟到 24 小时 */
  shelveAlarm: (id: string, reason: string, minutes: number, operator?: string) => call<AlarmDto>("POST", `/alarms/${encodeURIComponent(id)}/shelve`, { reason, minutes, operator }),
  unshelveAlarm: (id: string, operator?: string) => call<AlarmDto>("POST", `/alarms/${encodeURIComponent(id)}/unshelve`, { operator }),
  alarmRules: () => call<AlarmRuleDto[]>("GET", "/alarms/rules"),
  /** 改报警规则：管理员 + 签名，只能在现场工作站 */
  saveAlarmRules: (rules: AlarmRuleDto[], signed: Signed = {}) => call<AlarmRuleDto[]>("PUT", "/alarms/rules", { rules, ...signed }),

  control: () => call<ControlStateDto>("GET", "/control"),
  controlMe: () => call<ControlMeDto>("GET", "/control/me"),
  /** 远程申请控制：想做什么、要多久（分钟，或到流程结束）、为什么 */
  askControl: (scopes: ControlScope[], minutes: number | null, untilRunEnds: boolean, reason: string) =>
    call<unknown>("POST", "/control/ask", { scopes, minutes, untilRunEnds, reason }),
  cancelControlRequest: () => call<ControlStateDto>("POST", "/control/cancel"),
  grantControl: (requestId: string) => call<ControlStateDto>("POST", `/control/requests/${encodeURIComponent(requestId)}/grant`, {}),
  denyControl: (requestId: string, reason: string) => call<ControlStateDto>("POST", `/control/requests/${encodeURIComponent(requestId)}/deny`, { reason }),
  releaseControl: () => call<ControlStateDto>("POST", "/control/release"),
  takeBackControl: (reason?: string) => call<ControlStateDto>("POST", "/control/take-back", { reason }),

  pendingInteractions: () => call<InteractionRequestDto[]>("GET", "/interactions/pending"),
  /** 回复等待 / 确认。选「停止」「中止」「安全停止」的算停止整个流程：要签名、写原因 */
  respond: (interactionId: string, optionId: string, signed: Signed = {}) =>
    call<void>("POST", `/interactions/${encodeURIComponent(interactionId)}/respond`, { optionId, ...signed }),
};
