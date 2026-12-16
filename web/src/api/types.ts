// Runtime 接口的数据（和 src/MaxChemical.Contracts 对应，手工维护；以后从 OpenAPI 生成）。
// JSON 是 camelCase，枚举是字符串。

export type TagQuality = "Good" | "Stale" | "Bad" | "Simulated";
export type TagDto = {
  tag: string; deviceId: string | null; name: string; displayName: string; unit: string; value: unknown; timestamp: string; quality: TagQuality;
  /** 值是状态码时每个数的意思（「2 = 正常运行」）；不是状态就没有 */
  choices?: ParameterChoiceDto[] | null;
};
export type TagPointDto = { t: string; v: number | null; q: TagQuality };
export type TagHistoryDto = { tag: string; unit: string; points: TagPointDto[] };

export type DeviceRuntimeState = "Disconnected" | "Connecting" | "Connected" | "Reconnecting" | "Faulted";
export type DeviceDto = {
  id: string; name: string; typeName: string; category: string; simulation: boolean; state: DeviceRuntimeState;
  driverStatus: string; consecutiveFailures: number; lastError: string | null; lastChangeAt: string | null;
  lastSampleAt: string | null; stale: boolean; tags: TagDto[]; activeStates: string[];
};
export type DeviceTypeDto = {
  typeName: string; name: string; category: string; manufacturer: string; assembly: string;
  supportsGateway: boolean; supportsSafeState: boolean; commands: string[];
  collectableParameters: { name: string; displayName: string; unit: string }[];
  /** 驱动插件（程序集）的版本 */
  assemblyVersion?: string | null;
  /** 驱动写的「一般放在哪几种工艺区」：Feed / PreHeat / Reaction / Quench / PostProcess；没写的是空的 */
  allowedRegions?: string[] | null;
};
export type CommandParameterDto = {
  name: string; label: string; kind: "number" | "boolean" | "enum" | "text"; default: string | null;
  min: number | null; max: number | null; decimals: number | null; unit: string; options: string[];
  /** 数或者开关其实是「几选一」时：每个值是什么意思。界面画成按钮 / 下拉，存的、发的还是 value。没有就是 null */
  choices?: ParameterChoiceDto[] | null;
};
export type ParameterChoiceDto = { value: string; label: string };
/** 一个值对应哪个选项：数按大小比（"1" 和 "1.0" 是同一个），开关不分大小写。没有对应的返回 undefined */
export function choiceOf(p: CommandParameterDto, value: string | null | undefined): ParameterChoiceDto | undefined {
  const v = (value ?? "").trim();
  if (v === "" || !p.choices?.length) return undefined;
  if (p.kind === "number") {
    const n = Number(v);
    return Number.isFinite(n) ? p.choices.find((c) => Number(c.value) === n) : undefined;
  }
  return p.choices.find((c) => c.value.toLowerCase() === v.toLowerCase());
}
/**
 * 读回来的值是什么意思（设备回 2 → 「正常运行」）：驱动写了才有，没写的返回 undefined，照旧显示数。
 * 数按大小比；开关（true / false）和采集成 1 / 0 的开关算同一个。
 */
export function meaningOf(choices: ParameterChoiceDto[] | null | undefined, value: unknown): string | undefined {
  if (!choices?.length || value === null || value === undefined || value === "") return undefined;
  const key = (x: unknown): string => {
    if (typeof x === "boolean") return x ? "1" : "0";
    const s = String(x).trim().toLowerCase();
    if (s === "true") return "1";
    if (s === "false") return "0";
    const n = Number(s);
    return Number.isFinite(n) ? String(n) : s;
  };
  const k = key(value);
  return choices.find((c) => key(c.value) === k)?.label;
}
/** hidden：这条指令已经并进 mergedInto 那一条了，指令库里不再列；老流程里用着它的步骤照样能跑 */
export type DeviceCommandDto = { name: string; helpText: string; inputs: CommandParameterDto[]; outputs: CommandParameterDto[]; hidden?: boolean; mergedInto?: string | null };
export type ManualCommandResultDto = {
  deviceId: string; command: string; parameters: Record<string, string>; success: boolean;
  outputs: Record<string, unknown> | null; error: string | null; at: string; durationMs: number; operator: string | null;
};
export type SerialPortDto = { name: string; usedBy: string | null };
export type DeviceStatusChangedDto = { deviceId: string; state: DeviceRuntimeState; driverStatus: string; consecutiveFailures: number; lastError: string | null; at: string };
export type RuntimeStatus = { version: string; station: string; simulation: boolean; startedAt: string };
export type RuntimeHeartbeatDto = { at: string; startedAt: string };

// ---- 项目和画布 ----
export type CanvasDeviceDto = { id: string; name: string; typeName: string; category: string | null; x: number; y: number; width: number; height: number };
export type CanvasPipeDto = {
  id: string; type: "Straight" | "Elbow" | "ZShape" | "Tee" | string; x: number; y: number; width: number; rotation: number;
  length: number | null; horizontalLength: number | null; verticalLength: number | null; topHorizontalLength: number | null; bottomHorizontalLength: number | null;
};
export type CanvasLayoutDto = { width: number; height: number; devices: CanvasDeviceDto[]; pipes: CanvasPipeDto[] };
export type ProjectSummaryDto = {
  id: string; name: string; description: string | null; modifiedAt: string; flowName: string; nodeCount: number;
  canvas: CanvasLayoutDto; deployed: boolean; error: string | null;
  /** 最新发布的版本；没发布过是 null */
  publishedVersion?: number | null;
  /** 在审核中的那次：「v8 等张伟审核」「v8 被退回」 */
  reviewText?: string | null;
  /** 存档里的项目 Id（运行记着的是它：FlowRunDto.projectId） */
  archiveId?: string | null;
};

// ---- 流程 ----
export type ErrorPolicy = { kind: "Abort" | "Retry" | "Continue" | "PauseForOperator"; retryCount: number; retryIntervalSeconds: number };
export type ConditionOperator =
  | "Equal" | "NotEqual" | "GreaterThan" | "GreaterThanOrEqual" | "LessThan" | "LessThanOrEqual"
  | "Contains" | "NotContains" | "StartsWith" | "EndsWith" | "IsTrue" | "IsFalse" | "IsEmpty" | "IsNotEmpty";
export type FlowCondition = { left: string; operator: ConditionOperator; right: string; tolerance: "None" | "Absolute" | "Relative"; toleranceValue: number; more?: FlowCondition[] | null; anyOf?: boolean };
/** 时间窗：afterNodeId 那一步做完到这一步开始，至少隔 / 最多隔多少秒；超了 onMiss：alarm / pause / error */
export type TimeWindow = { afterNodeId: string; minSeconds: number | null; maxSeconds: number | null; onMiss: "alarm" | "pause" | "error" };
type NodeBase = { nodeId: string; displayName: string; onError: ErrorPolicy | null; timeLimitSeconds?: number | null; window?: TimeWindow | null };
export type DeviceCommandNode = NodeBase & { kind: "deviceCommand"; deviceId: string; deviceName: string | null; commandName: string; parameters: Record<string, string> };
export type IfNode = NodeBase & { kind: "if"; condition: FlowCondition; then: FlowNode[]; else: FlowNode[] };
export type LoopNode = NodeBase & {
  kind: "loop"; mode: "FixedCount" | "Conditional" | "Infinite"; count: string | null; condition: FlowCondition | null;
  doWhile: boolean; intervalMs: number; loopVariable: string; runInBackground: boolean; body: FlowNode[];
};
export type ParallelNode = NodeBase & { kind: "parallel"; branches: FlowNode[][]; maxParallelism: number; wait: "WaitAll" | "WaitAny" | "NoWait"; timeoutSeconds: number | null };
export type WaitNode = NodeBase & {
  kind: "wait"; mode: "Fixed" | "Stability" | "Condition"; duration: string; unit: "Milliseconds" | "Seconds" | "Minutes" | "Hours";
  stabilityDeviceIds: string[]; stabilityTimeoutSeconds: number; until: FlowCondition | null; conditionTimeoutSeconds: number | null;
  checkIntervalSeconds: number; isWarning: boolean; runAsync: boolean; description: string | null; isResidenceTimeWait: boolean;
};
export type SetVariableNode = NodeBase & { kind: "setVariable"; variable: string; value: string; variableType: string };
export type EndNode = NodeBase & { kind: "end" };
export type LogNode = NodeBase & { kind: "log"; items: string[]; note: string | null };
export type NotifyNode = NodeBase & { kind: "notify"; title: string; text: string | null; level: string; channelIds: string[] };
/** 连着用：里面用到的轮流用设备开始前一起借、做完一起还（onTimeout：alarm 报警接着等 / pause 暂停这个实验 / error 按出错处理） */
export type HoldNode = NodeBase & { kind: "hold"; body: FlowNode[]; deviceIds: string[]; maxWaitSeconds: number | null; onTimeout: "alarm" | "pause" | "error"; urgent: boolean };
/** 样品（资源调度第 5 批）：create 新建 / wait 等样品到位 / move 移到 / used 用完（只记、不搬） */
export type SampleNode = NodeBase & {
  kind: "sample"; action: "create" | "wait" | "move" | "used"; locationId: string | null; slot: string | null; container: string | null; content: string | null;
  from: string | null; maxWaitMinutes: number | null; onTimeout: "error" | "continue";
};
// ---- 回路「帮我调参数」----
/** 设备怎么响应：输出每变 1 测量最后变 gain；变到位大概 timeConstantSeconds；改了以后过 delaySeconds 才开始动 */
export type LoopProcessModelDto = { gain: number; timeConstantSeconds: number; delaySeconds: number; fitPercent: number; baseOutput: number; baseMeasured: number };
export type LoopIdentifyResultDto = { stepSeconds: number; output: number[]; measured: number[]; modelled: number[] | null; model: LoopProcessModelDto | null; why: string | null };
export type LoopStepTestRequest = { measureTag: string; outputDeviceId: string; outputCommand: string; outputParameter: string; from: number; to: number; seconds: number; periodSeconds: number };
export type LoopStepTestStatusDto = { state: "running" | "done" | "failed" | "cancelled"; elapsedSeconds: number; totalSeconds: number; message: string | null; restored: boolean; request: LoopStepTestRequest; result: LoopIdentifyResultDto | null; operator: string | null };
export type LoopPidDto = { kp: number; ki: number; kd: number; reverse: boolean };
export type LoopSimulationDto = { stepSeconds: number; measured: number[]; settleSeconds: number | null; overshoot: number };
export type LoopMpcStatusDto = { available: boolean; why: string | null };
export type LoopSuggestResultDto = { suggested: LoopPidDto; withCurrent: LoopSimulationDto; withSuggested: LoopSimulationDto };

/** 控制回路的三步：开始调节 / 改目标 / 停止调节（回路在项目里定义） */
export type RegulateNode = NodeBase & ({ kind: "regulateStart" | "regulateSet"; loopId: string; target: string } | { kind: "regulateStop"; loopId: string }
  | { kind: "regulateWait"; loopId: string; tolerance: number; holdSeconds: number; timeoutSeconds: number | null });
export type FlowNode = DeviceCommandNode | IfNode | LoopNode | ParallelNode | WaitNode | SetVariableNode | EndNode | LogNode | NotifyNode | HoldNode | SampleNode | RegulateNode;

export type FlowDefinition = {
  flowId: string; version: string; name: string; projectId: string | null; projectName: string | null; compiledAt: string;
  nodes: FlowNode[]; deviceIds: string[]; deviceDisplayNames: Record<string, string>;
  variables: { name: string; type: string; definedByNodeId: string }[]; defaultErrorPolicy: ErrorPolicy; nodeCount: number;
  parameterOverrides: Record<string, string>;
  /** 这个流程能用的控制回路（项目里定义的） */
  controlLoops?: { id: string; name: string; measureTag: string }[];
};
export type FlowDiagnosticDto = { severity: "Warning" | "Error"; nodeId: string | null; nodeName: string | null; message: string };
export type FlowValidationDto = { canRun: boolean; nodeCount: number; variables: { name: string; type: string; definedByNodeId: string }[]; diagnostics: FlowDiagnosticDto[] };
export type DeploymentDto = {
  projectId: string | null; projectName: string | null; flowVersion: string | null; deployedAt: string; nodeCount: number;
  flowDeviceIds: string[]; canRun: boolean; diagnostics: FlowDiagnosticDto[]; deviceErrors: string[];
};

export type FlowRunState = "Starting" | "Running" | "Pausing" | "Paused" | "Resuming" | "Stopping" | "Completed" | "Stopped" | "Error" | "Recovering";
export const TERMINAL: FlowRunState[] = ["Completed", "Stopped", "Error"];
export type ActiveNodeDto = { nodeId: string; displayName: string; path: string; startedAt: string; background: boolean };
export type FlowRunDto = {
  runId: string; flowId: string; flowVersion: string; flowName: string; state: FlowRunState; simulation: boolean;
  startedAt: string; endedAt: string | null; completedNodes: number; totalNodes: number; activeNodes: ActiveNodeDto[];
  message: string | null; error: string | null; recovered: boolean; parameterOverrides: Record<string, string>;
  /** 暂停着的时候才有：谁、什么时候、为什么停的，设备保持原样还是暂停了 */
  pause?: PauseInfoDto | null;
  /** 这次运行停过的几段（正在停的那段 to 是空的） */
  pauses?: PauseSpanDto[] | null;
  /** 这次运行用到的设备（开始时整个分给它，做完才放） */
  deviceIds?: string[] | null;
  /** 哪个项目（存档里的项目 Id，对 ProjectSummaryDto.archiveId） */
  projectId?: string | null;
  /** 在等轮流用的设备（机械手……） */
  waiting?: UnitWaitDto | null;
  /** 流程里按步骤借的设备（轮流用） */
  turnDeviceIds?: string[] | null;
};
/** 在等轮流用的设备：heldBy 现在谁占着（「要人看」是设备等人确认），ahead 前面还有几个 */
export type UnitWaitDto = { deviceIds: string[]; since: string; ahead: number; heldBy: string[]; urgent: boolean; step: string | null; maxWaitSeconds: number | null };
/** 设备在几个实验之间怎么用：exclusive 独占 / turns 轮流用 / shared 同时用 */
export type DeviceUsageDto = {
  deviceId: string; mode: "exclusive" | "turns" | "shared"; capacity: number; priority: "fifo" | "urgent"; maxHoldMinutes: number;
  handOverCommand: string | null; updatedBy?: string | null; updatedAt?: string | null;
};
/** 排程（OR-Tools CP-SAT 算的，只是预计） */
export type ScheduleDto = {
  now: string; plannedAt: string; solver: string; jobs: ScheduleJobDto[]; devices: ScheduleDeviceDto[]; bars: ScheduleBarDto[];
  changes: ScheduleChangeDto[]; notes: string[];
};
/** kind：run 在跑 / queue 排着 / rinse 冲洗；state：running / paused / waiting / recovering / planned；rough：没跑完过，时长粗估 */
export type ScheduleJobDto = {
  key: string; kind: "run" | "queue" | "rinse"; name: string; runId: string | null; queueItemId: string | null; state: string;
  start: string; end: string; rough: boolean; deviceIds: string[]; waiting: string | null;
};
export type ScheduleDeviceDto = { deviceId: string; name: string; mode: "exclusive" | "turns" | "shared"; capacity: number };
export type ScheduleBarDto = { deviceId: string; jobKey: string; kind: "exclusive" | "turns" | "shared"; start: string; end: string; past: boolean; step: string | null };
export type ScheduleChangeDto = { name: string; from: string | null; to: string; why: string };
export type DeviceWaiterDto = { runId: string; flowName: string; since: string; urgent: boolean; step: string | null };
export type DeviceUseStateDto = { deviceId: string; usage: DeviceUsageDto; holders: UnitAllocationDto[]; waiting: DeviceWaiterDto[]; attention: string | null };
/** 一台设备分给了哪次运行（ISA-88 单元分配） */
export type UnitAllocationDto = { deviceId: string; deviceName: string | null; runId: string; flowName: string; state: FlowRunState; since: string; kind?: "exclusive" | "turns" | "shared"; step?: string | null };
/** 停过的一段：manual=false 是出错以后自动停下等人处理的 */
export type PauseSpanDto = { from: string; to: string | null; by: string | null; reason: string | null; manual: boolean };
/** manual=false 是出错后自动停下等人处理的 */
export type PauseInfoDto = { at: string; by: string | null; where: string | null; reason: string | null; keepDevices: boolean; manual: boolean };
export type NodeRunStatus = "Running" | "Succeeded" | "Failed" | "Skipped" | "Retrying" | "Cancelled";
export type NodeStatusChangedDto = {
  runId: string; nodeId: string; displayName: string; path: string; status: NodeRunStatus; at: string;
  error: string | null; attempt: number; outputs: Record<string, unknown> | null;
};
export type RunProgressDto = { runId: string; completedNodes: number; totalNodes: number; percentage: number };
export type VariableChangedDto = { runId: string; name: string; value: unknown; at: string; nodeId: string | null };
export type StartRunRequest = {
  simulation?: boolean; parameterOverrides?: Record<string, string>; variables?: Record<string, unknown>;
  /** 界面上看到的部署版本：开始前被别人换了部署就不开始 */
  deploymentVersion?: string;
};

export type InteractionKind = "Countdown" | "StabilityWait" | "ConditionMet" | "ErrorDecision" | "Recovery" | "SampleWait";
export type InteractionOptionDto = { id: string; label: string; isDefault: boolean };
export type InteractionRequestDto = {
  interactionId: string; runId: string; nodeId: string | null; kind: InteractionKind; title: string; message: string;
  createdAt: string; deadline: string | null; options: InteractionOptionDto[]; defaultOptionId: string | null; details: Record<string, unknown>;
};
export type InteractionResolvedDto = { interactionId: string; runId: string; optionId: string | null; resolution: "Responded" | "DeadlineReached" | "Satisfied" | "Cancelled"; at: string };

// ---- 报警 ----
export type AlarmPriority = "Critical" | "Warning" | "Info";
/** System：Runtime 自己报的（数据记录写不进数据库……） */
export type AlarmSource = "TagLimit" | "Communication" | "Flow" | "System";
export type AlarmState = "ActiveUnacked" | "ActiveAcked" | "ReturnedUnacked" | "Ended";
export type AlarmDto = {
  id: string; key: string; source: AlarmSource; priority: AlarmPriority; title: string;
  deviceId: string | null; deviceName: string | null; tag: string | null; unit: string | null; value: number | null; limit: number | null;
  rule: string; state: AlarmState; shelved: boolean; raisedAt: string; returnedAt: string | null; ackedAt: string | null; ackedBy: string | null;
  shelvedUntil: string | null; shelvedBy: string | null; shelveReason: string | null; endedAt: string | null; context: string | null; timesToday: number;
  /** 消音了：现场蜂鸣器不再为这条响（旧的 Runtime 没有这两个） */
  silencedAt?: string | null; silencedBy?: string | null;
  /** 现场蜂鸣器要不要为这条响：没确认、在报着、没屏蔽、没消音，提示级的不响 */
  sounding?: boolean;
};
export type AlarmRuleDto = {
  id: string; tag: string; direction: "High" | "Low"; limit: number; deadband: number; delaySeconds: number;
  priority: AlarmPriority; title: string | null; enabled: boolean;
};

// ---- 控制权 ----
export type ControlScope = "PauseResume" | "Respond" | "Stop";
export type ControlRequestStatus = "Pending" | "Granted" | "Denied" | "TimedOut" | "Cancelled";
export type ControlChangeKind = "Granted" | "Denied" | "TimedOut" | "Cancelled" | "Released" | "TakenBack" | "Lost" | "Expired";
export type RemoteControlDto = { terminalId: string; user: string | null; ip: string; scopes: ControlScope[]; since: string; until: string | null; untilRunEnds: boolean; connected: boolean };
export type ControlRequestDto = {
  id: string; terminalId: string; user: string | null; ip: string; scopes: ControlScope[]; minutes: number | null; untilRunEnds: boolean;
  reason: string; requestedAt: string; deadline: string; status: ControlRequestStatus; denyReason: string | null;
};
export type ControlChangeDto = { kind: ControlChangeKind; at: string; by: string | null; reason: string | null; terminalId: string | null };
export type ControlStateDto = {
  holder: "Field" | "Remote"; remote: RemoteControlDto | null; request: ControlRequestDto | null; lastChange: ControlChangeDto | null;
  remoteAllowed: boolean; fieldUser: string | null;
};
export type ControlMeDto = { terminalId: string; isField: boolean; canOperate: boolean; scopes: ControlScope[]; why: string | null };

// ---- 账号、权限、签名、审计（架构 4.10；和 Contracts/Accounts.cs、Audit.cs 对应） ----
export type UserRole = "Viewer" | "Operator" | "Engineer" | "Admin";
export type SignatureMeaning = "Execute" | "Review" | "Approve";
/** 要签名的请求在正文里带上：{ ..., signature: { password, meaning }, reason } */
export type SignatureRequest = { password: string; meaning?: SignatureMeaning };
export type UserDto = {
  id: string; name: string; shortName: string | null; employeeNo: string; department: string | null; phone: string | null;
  role: UserRole; roleUntil: string | null; revertTo: UserRole | null; allowRemote: boolean; signPasswordSet: boolean;
  mustChangePassword: boolean; disabled: boolean; disabledAt: string | null; disabledBy: string | null; disableReason: string | null;
  disableAt: string | null; lastLoginAt: string | null; lastLoginWhere: string | null; online: boolean; onlineWhere: string[]; createdAt: string;
  email?: string | null;
};
export type AuthStatusDto = { needsSetup: boolean; isField: boolean; minPasswordLength: number; station: string };
export type SetupRequest = { name: string; shortName?: string | null; employeeNo: string; department?: string | null; password: string; allowRemote?: boolean };
/** 我能做的事：权限 Key → "yes" | "field"（要控制权 / 只能在现场）| "sign"（要签名） */
export type PermissionCell = "no" | "yes" | "field" | "sign";
export type MeDto = {
  user: UserDto; displayName: string; isField: boolean; where: string; loginAt: string; expiresAt: string;
  can: Record<string, Exclude<PermissionCell, "no">>;
};
export type LoginResponse = { token: string; expiresAt: string; me: MeDto; mustChangePassword: boolean };
export type PermissionRowDto = {
  key: string; group: string; action: string; cells: Record<UserRole, PermissionCell>;
  /** any：在哪都行；control：要有控制权；field：只能在现场工作站 */
  where: "any" | "control" | "field"; sign: boolean; reason: boolean;
};
export type PermissionMatrixDto = { rows: PermissionRowDto[]; roleNames: Record<UserRole, string> };
export type CreateUserRequest = { name: string; shortName?: string | null; employeeNo: string; department?: string | null; phone?: string | null; role: UserRole; allowRemote: boolean; email?: string | null };
export type UpdateUserRequest = { name: string; shortName?: string | null; department?: string | null; phone?: string | null; allowRemote: boolean; email?: string | null };
/** 一次性密码只在这里出现一次 */
export type OneTimePasswordDto = { user: UserDto; oneTimePassword: string | null; expiresAt: string | null };

export type AuditUserDto = { id: string | null; name: string };
export type AuditEntryDto = {
  seq: number; at: string; user: AuditUserDto; terminal: string; ip: string | null; action: string; target: string | null;
  reason: string | null; change: string | null; signature: { meaning: SignatureMeaning; signer: string } | null;
  ok: boolean; result: string; prevHash: string; hash: string;
};
export type AuditPageDto = { total: number; offset: number; limit: number; items: AuditEntryDto[] };
export type AuditVerifyDto = { ok: boolean; count: number; checkedAt: string; brokenAtSeq: number | null; problem: string | null };
export type AuditQuery = {
  from?: string; to?: string; user?: string; action?: string; terminal?: string; signedOnly?: boolean; q?: string; offset?: number; limit?: number;
};

// ---- 历史实验（架构 4.7） ----

/** 运行中的状态；结束了是 Completed / Stopped / Error；Interrupted = Runtime 中途退出、没写结束；Unknown = 旧程序写的没有结束记录 */
export type ExperimentState = FlowRunState | "Interrupted" | "Unknown";
export type ExperimentDto = {
  runId: string; flowName: string; projectId: string | null; projectName: string | null; flowVersion: string | null; state: ExperimentState;
  simulation: boolean; startedAt: string; endedAt: string | null; durationSeconds: number | null; totalNodes: number; completedNodes: number;
  message: string | null; error: string | null; startedBy: string | null; terminal: string | null; parameterOverrides: Record<string, string>; recovered: boolean;
  results?: ExperimentResultDto[] | null;
  /** 停过的几段（只在一次运行的详情里有） */
  pauses?: PauseSpanDto[] | null;
  /** 开始时的报警限值（只在详情里有；这一版之前跑的没有） */
  limits?: TagLimitDto[] | null;
  /** 原始读数按保留设置删掉的时间（只在详情里有） */
  readingsClearedAt?: string | null;
};
/** 预计要多久：以前做完的几次用时的中位数（含停的时间）；seconds 空着是没有可参考的 */
export type RunEstimateDto = { seconds: number | null; runs: number; sameVersion: boolean };
export type TagLimitDto = { tag: string; direction: "High" | "Low"; limit: number; priority: AlarmPriority };
export type ExperimentResultDto = { name: string; value: number; unit: string | null; source: string | null; filledBy: string; filledAt: string };
export type ExperimentResultInput = { name: string; value: number | null; unit: string | null; source: string | null };
export type ResultNameDto = { name: string; unit: string | null; times: number };
export type ExperimentPageDto = { total: number; offset: number; limit: number; items: ExperimentDto[] };
export type ExperimentFacetsDto = { flows: string[]; people: string[]; first: string | null; total: number };
export type NodeRecordDto = {
  runId: string; seq: number; nodeId: string; displayName: string; path: string; nodeType: string; deviceId: string | null; deviceName: string | null;
  commandName: string | null; status: NodeRunStatus; startedAt: string; endedAt: string | null; durationMs: number | null; attempt: number; error: string | null;
  inputs: Record<string, string> | null; outputs: Record<string, unknown> | null;
};
export type VariableRecordDto = { name: string; value: string | null; type: string; nodeId: string | null; at: string };
export type SeriesInfoDto = { tag: string; deviceId: string; deviceName: string | null; name: string; unit: string | null; points: number; first: string | null; last: string | null };
export type ExperimentAlarmDto = {
  alarmId: string; title: string; priority: AlarmPriority; source: AlarmSource; deviceName: string | null; tag: string | null; value: number | null; limit: number | null;
  unit: string | null; raisedAt: string; returnedAt: string | null; ackedAt: string | null; ackedBy: string | null; context: string | null;
};
export type ExperimentNoteDto = { id: number; runId: string; text: string; author: string; at: string };
export type ExperimentDetailDto = {
  experiment: ExperimentDto; devices: { deviceId: string; deviceName: string | null }[]; nodes: NodeRecordDto[]; variables: VariableRecordDto[];
  alarms: ExperimentAlarmDto[]; notes: ExperimentNoteDto[]; series: SeriesInfoDto[]; pending: boolean;
  /** 报告签名：执行、审核各一个 */
  signatures?: ExperimentSignatureDto[] | null;
};
export type ExperimentSignatureDto = { meaning: SignatureMeaning; userId: string; name: string; at: string };
export type HistoryStatusDto = {
  store: "MySql" | "Local"; where: string; healthy: boolean; queued: number; spooled: number; dropped: number;
  lastError: string | null; lastErrorAt: string | null; lastWriteAt: string | null;
};
export type ExperimentQuery = { from?: string; to?: string; flow?: string; state?: string; who?: string; q?: string; projectId?: string; offset?: number; limit?: number };
export type ReportRequest = {
  format: "excel" | "pdf"; summary?: boolean; parameters?: boolean; curves?: boolean; steps?: boolean; operations?: boolean; alarms?: boolean;
  audit?: boolean; rawData?: boolean; watermark?: string | null; tags?: string[] | null; signatures?: boolean;
  /** "zh"（默认）或 "en"：英文版只换报告自己的字，人写的照原样 */
  language?: "zh" | "en";
};
export type ReportDto = {
  reportId: string; generatedAt: string; generatedBy: string; fingerprint: string; options: ReportRequest; detail: ExperimentDetailDto;
  curves: TagHistoryDto[]; operations: AuditEntryDto[];
};

// ---- 数据页（画板 Helm-Data / Helm-DataCompare）----
/** 字段：设备读数 "{设备ID}.{参数名}"，流程变量 "var:{变量名}" */
export type DataViewDto = { id: string; name: string; fields: string[]; by: string; at: string };
export type DataExportRequest = { runs: string[]; fields: string[]; from?: string | null; to?: string | null };

// ---- 设置页（画板 Helm-SetGeneral / SetNotify / SetData / SetDrivers / SetAbout）----
export type SystemSettingsDto = {
  stationName: string; autoLockMinutes: number; timeFormat: "24h" | "12h"; updatedAt: string | null; updatedBy: string | null;
  /** 运行结束多少天以后删原始读数（0 = 一直存）、日志留几天、备份留几份 */
  readingsKeepDays: number; logKeepDays: number; keepBackups: number;
  /** 自动备份：不做 / 每天 / 每 7 天；到几点以后做（0–23）；每次再拷一份到哪个文件夹（null = 不拷） */
  autoBackup: "off" | "daily" | "weekly"; autoBackupHour: number; autoBackupCopyTo: string | null;
};
export type SystemSettingsRequest = { stationName?: string; autoLockMinutes?: number; timeFormat?: "24h" | "12h"; readingsKeepDays?: number; logKeepDays?: number; keepBackups?: number;
  autoBackup?: "off" | "daily" | "weekly"; autoBackupHour?: number; autoBackupCopyTo?: string };
export type AutoBackupStatusDto = { lastAt: string | null; lastFile: string | null; lastError: string | null; copyNote: string | null; nextAt: string | null };
/** pending*：记着「下次启动 Runtime 时换上这一份」；last*：上一次恢复的结果 */
export type RestoreStatusDto = { pendingFile: string | null; pendingBy: string | null; pendingAt: string | null; lastFile: string | null; lastAt: string | null; lastOk: boolean | null; lastNote: string | null };
/** 按这个天数现在会删几次运行、多少笔读数（签了名的不算） */
export type RetentionPreviewDto = { days: number; runs: number; points: number };
export type StoragePartDto = { name: string; where: string; bytes: number | null; note: string | null };
export type RetentionDto = { name: string; rule: string };
export type BackupDto = { file: string; bytes: number; at: string; contents: string[]; note: string | null };
export type StorageDto = {
  dataFolder: string; drive: string | null; driveTotalBytes: number | null; driveFreeBytes: number | null;
  parts: StoragePartDto[]; retention: RetentionDto[]; history: HistoryStatusDto; backups: BackupDto[]; backupFolder: string;
  auto?: AutoBackupStatusDto | null; restore?: RestoreStatusDto | null;
};
export type PluginLoadErrorDto = { file: string; error: string };
export type DriversDto = { pluginPath: string; types: DeviceTypeDto[]; errors: PluginLoadErrorDto[] };
export type ComponentDto = { name: string; version: string; license: string; where: string };
export type AboutDto = { product: string; version: string; builtAt: string | null; runtime: string; os: string; station: string; startedAt: string; components: ComponentDto[] };

// ---- 流程审核（画板 Helm-FlowSubmit / FlowPublish / FlowReturned / FlowReply / FlowDiff）----
export type FlowChangeDto = {
  id: string; kind: "added" | "removed" | "changed" | "moved" | "flow" | "canvas" | "first"; nodeId: string | null; step: number | null;
  text: string; reason: string | null; verdict: "ok" | "change" | null; comment: string | null;
};
export type ReviewMessageDto = { kind: "submit" | "resubmit" | "return" | "comment" | "reply"; by: string; role: string | null; at: string; text: string | null; changeId: string | null; signed: boolean };
export type FlowReviewDto = {
  projectId: string; version: number; baseVersion: number | null; status: "Pending" | "Returned";
  submittedBy: string; submittedById: string; submittedAt: string; reviewer: string | null; reviewerId: string | null;
  changes: FlowChangeDto[]; thread: ReviewMessageDto[]; returnComment: string | null; returnedBy: string | null; returnedAt: string | null;
};
export type FlowVersionDto = { version: number; publishedAt: string; draftedBy: string; approvedBy: string; changes: FlowChangeDto[] };
export type ReviewerDto = { id: string; name: string; role: string };
export type ProjectReviewDto = {
  projectId: string; versions: FlowVersionDto[]; review: FlowReviewDto | null; draftChanges: FlowChangeDto[];
  check: FlowValidationDto | null; checkError: string | null; reviewers: ReviewerDto[]; deploysVersion: number | null;
};
export type DiffStepDto = { nodeId: string; step: number; depth: number; text: string; mark: "added" | "removed" | "changed" | null };
export type FlowDiffDto = { projectId: string; left: string; right: string; leftSteps: DiffStepDto[]; rightSteps: DiffStepDto[]; changes: FlowChangeDto[] };

// ---- 联锁（画板 Helm-Interlock / InterlockEdit / IlBypass / IlReset）----
export type SafeStateResultDto = { deviceId: string; succeeded: boolean; method: string; error: string | null };
export type InterlockCauseDto = { kind: "above" | "below" | "disconnected"; deviceId: string; tag: string | null; limit: number | null };
export type InterlockRuleDto = {
  number: number; name: string; cause: InterlockCauseDto; delaySeconds: number; safeDevices: string[]; alarm: boolean; pauseFlow: boolean;
  reset: "auto" | "field"; enabled: boolean; updatedBy?: string | null; updatedAt?: string | null;
};
export type InterlockBypassDto = { at: string; until: string; reason: string; by: string; approvedBy: string };
export type InterlockStateDto = {
  number: number; state: "Armed" | "Counting" | "Tripped" | "AwaitReset" | "Disabled"; since: string | null; trippedAt: string | null; clearedAt: string | null;
  tripValue: number | null; done: string | null; results: SafeStateResultDto[]; bypass: InterlockBypassDto | null; value: number | null; now: string | null; lastReset: string | null;
};
export type InterlockTestItemDto = { number: number; name: string; result: "pass" | "fail" | "skip"; text: string };
/** 全部测试：每条算一遍、查设备和读数还在不在（不动设备）。tableVersion 是测的时候联锁表的版本 */
export type InterlockTestRunDto = { at: string; by: string; tableVersion: number; passed: number; failed: number; skipped: number; items: InterlockTestItemDto[] };
export type InterlocksDto = { rules: InterlockRuleDto[]; states: InterlockStateDto[]; version: number; updatedBy: string | null; updatedAt: string | null; lastTest?: InterlockTestRunDto | null };

// ---- 原料和试剂（画板 Helm-Materials / Helm-MatNew） ----

export type MaterialKind = "solution" | "pure" | "gas" | "solid";
/** flow 按泵流量扣 · reading 直接用读数（天平、压力表）· manual 补料时手填 */
export type MaterialTrack = "flow" | "reading" | "manual";

export type MaterialDto = {
  id: string; name: string; kind: MaterialKind; conc: number | null; concUnit: string | null; solvent: string | null;
  deviceId: string | null; where: string | null; container: string | null;
  amount: number; capacity: number | null; unit: string; lowAt: number | null;
  track: MaterialTrack; tag: string | null; batch: string | null; preparedBy: string | null; expiry: string | null; hazards: string[];
  updatedBy?: string | null; updatedAt?: string | null; amountAt?: string | null; trackProblem?: string | null;
};
export type MaterialsDto = { items: MaterialDto[]; now: string };
// 排着的流程要用多少原料（按流程里给泵设的流量 × 时间估的，不是量出来的）。amount 为空 = 算不出，why 写为什么；rough = 里面有按 5 min、按 3 遍估的
export type MaterialNeedDto = { materialId: string; amount: number | null; unit: string; why: string | null; rough: boolean };
export type QueueNeedDto = { itemId: string; projectId: string; needs: MaterialNeedDto[]; why: string | null };
export type MaterialOutlookDto = {
  materialId: string; have: number; need: number; unit: string; enough: boolean;
  shortAtItemId: string | null; shortAtIndex: number | null; shortAtName: string | null; why: string | null; rough: boolean;
};
export type MaterialNeedsDto = { items: QueueNeedDto[]; materials: MaterialOutlookDto[]; waiting: number; now: string };

// ---- 样品和位置（资源调度第 5 批，画板 Helm-Samples） ----
export type SampleLocationDto = {
  id: string; code: string; name: string; kind: "rack" | "spot"; rows: number; cols: number; capacity: number | null;
  deviceId: string | null; out: boolean; note: string | null; updatedBy?: string | null; updatedAt?: string | null;
};
export type SampleDto = {
  id: string; container: string; content: string; locationId: string | null; slot: string | null; state: "here" | "used";
  createdBy: string; createdAt: string; movedAt: string; runId: string | null; flowName: string | null; nodeId: string | null;
  stepName: string | null; simulation: boolean; note: string | null; stepKey?: string | null;
  // 孔板：几行几列的孔，有东西的孔记在 wells（孔名 A1…）
  plateRows: number; plateCols: number; wells: Record<string, SampleWellDto> | null;
};
export type SampleWellDto = { content: string; fromSampleId: string | null; note: string | null; by: string | null; at: string | null };
export type FillWellsRequest = { wells: string[]; content: string | null; fromSampleId: string | null; note: string | null };
export type SampleMoveDto = {
  at: string; sampleId: string; what: "create" | "move" | "used" | "edit" | "well"; fromLocationId: string | null; fromSlot: string | null;
  toLocationId: string | null; toSlot: string | null; by: string; runId: string | null; note: string | null;
};
export type SamplesDto = { locations: SampleLocationDto[]; samples: SampleDto[]; now: string };
export type SampleScanDto = { code: string; kind: "sample" | "location" | "slot" | "unknown"; sample: SampleDto | null; location: SampleLocationDto | null; slot: string | null };
export type RegisterSampleRequest = { code: string | null; container: string; content: string; locationId: string | null; slot: string | null; note: string | null; plateRows?: number; plateCols?: number };
export type MaterialLogDto = {
  at: string; materialId: string; kind: "refill" | "set" | "used" | "create" | "delete"; amount: number | null; before: number | null; after: number | null;
  batch: string | null; by: string | null; runId: string | null; note: string | null;
};
export type RefillMaterialRequest = { added: number | null; setTo: number | null; newBatch: boolean; batch: string | null; expiry: string | null; note: string | null };

// ---- 排队（画板 Helm-Queue） ----

export type QueueItemStatus = "Waiting" | "Starting" | "Running" | "Done" | "Failed" | "Stopped";
export type QueueItemDto = {
  id: string; projectId: string; projectName: string; note: string | null; addedBy: string; addedAt: string; status: QueueItemStatus;
  runId: string | null; startedAt: string | null; endedAt: string | null; result: string | null;
  estimateSeconds: number | null; estimateFrom: number; version: string | null;
  /** run：排进来的；rinse：换下一个之前队列自己加的冲洗管路 */
  kind?: "run" | "rinse" | "doe";
  /** kind = doe：轮到时跑这个 DOE 的下一次 */
  doeId?: string | null;
  /** 等前一个做完再开始（默认）；false：前一个开始了、设备不冲突就一起跑 */
  afterPrevious?: boolean;
};
export type RunQueueDto = {
  items: QueueItemDto[]; on: boolean; pauseAfterCurrent: boolean; onError: "pause" | "skip";
  held: string | null; heldAt: string | null; waiting: string | null; now: string;
  /** 换下一个之前先跑的冲洗流程；没设就不冲洗 */
  rinseProjectId?: string | null; rinseProjectName?: string | null; rinseEstimateSeconds?: number | null;
  /** 队列里跑过流程、还没冲洗：下一个开始之前会先冲洗 */
  needsRinse?: boolean;
};

// ---- DOE（画板 Helm-DoeList / DoeNew / DoeEdit / DoeFill） ----

export type DoeVariableDto = {
  key: string; label: string; step: string | null; unit: string | null; kind: "range" | "choice";
  min: number | null; max: number | null; choices: number[]; current: number; decimals: number; hardMin?: number | null; hardMax?: number | null;
};
export type DoeConstraintDto = { ifKey: string; above: number; thenKey: string; atMost: number };
export type DoeObjectiveDto = { name: string; unit: string | null; direction: "max" | "min"; source: "manual" | "tag"; tag?: string | null; aggregate?: "last" | "max" | "min" | "avg" | null };
export type DoeMetricDto = { name: string; unit: string | null; atLeast?: number | null };
export type DoeTrialStatus = "Planned" | "Starting" | "Running" | "AwaitResult" | "Done" | "Failed" | "Skipped";
export type DoeTrialDto = {
  no: number; source: "init" | "model" | "manual" | "prior" | "confirm"; params: Record<string, number>; status: DoeTrialStatus; runId: string | null;
  startedAt: string | null; endedAt: string | null; result: number | null; metrics: Record<string, number | null>; note: string | null; counted: boolean;
  predMean: number | null; predStd: number | null; filledBy: string | null; problem: string | null;
  /** 在哪个项目上跑的（几组同时跑时）；没有 = DOE 自己的项目 */
  lane?: string | null;
};
export type DoeChangeDto = { at: string; by: string; what: string; why: string; fromTrial: number };
export type DoeStatus = "Draft" | "Running" | "Paused" | "Stopped" | "Done";
export type DoeDto = {
  id: string; name: string; projectId: string; projectName: string; status: DoeStatus; createdBy: string; createdAt: string;
  startedAt: string | null; endedAt: string | null; variables: DoeVariableDto[]; constraints: DoeConstraintDto[]; objective: DoeObjectiveDto; metrics: DoeMetricDto[];
  initialCount: number; maxTrials: number; stopAfterNoImprove: number; stopBelowGain: number | null; stopAt: string | null;
  trials: DoeTrialDto[]; changes: DoeChangeDto[]; pauseAfterCurrent: boolean; parentId: string | null; held: string | null;
  waiting?: string | null; minutesPerRun?: number | null; noImproveSince?: number;
  fixed?: Record<string, number> | null; writtenBack?: string | null;
  /** 同时跑几组；lanes：除了 projectId 还能在这几个项目上跑（同一个流程在别的设备上） */
  parallel?: number; lanes?: string[] | null;
};
export type DoeCurveDto = { key: string; xs: number[]; mean: number[]; std: number[] };
export type DoeLooPointDto = { no: number; actual: number; predicted: number };
export type DoeSummaryReportDto = {
  best: DoeTrialDto | null; original: Record<string, number>; originalTrial: DoeTrialDto | null; originalPred: number | null;
  modelBest: Record<string, number> | null; modelBestMean: number | null; modelBestStd: number | null;
  influence: { key: string; share: number; span: number }[]; curves: DoeCurveDto[]; loo: DoeLooPointDto[]; looMeanAbs: number | null; looWorst: DoeLooPointDto | null;
  notImprovedLast: number; repeats: DoeTrialDto[];
};
export type WriteBackChangeDto = { key: string; label: string; step: string | null; unit: string | null; now: number | null; new: number; decimals: number };
export type WriteBackPreviewDto = { baseVersion: string | null; nextVersion: number; changes: WriteBackChangeDto[]; blocked: string | null; baseVersionNo: number | null; note: string | null };
/** 出建议的：ax（services/doe，Ax / BoTorch）或 builtin（Runtime 自己的高斯过程） */
export type DoeEngineStatusDto = { kind: "ax" | "builtin"; name: string; url: string | null; ok: boolean; error: string | null };
export type DoeSummaryDto = {
  id: string; name: string; projectId: string; projectName: string; status: DoeStatus; held: string | null; doneCount: number; awaitCount: number; maxTrials: number;
  runningNo: number | null; best: number | null; bestNo: number | null; objectiveName: string; objectiveUnit: string | null; direction: "max" | "min";
  variableCount: number; createdBy: string; createdAt: string; startedAt: string | null; endedAt: string | null; parentId: string | null;
};
export type DoeCandidatesDto = { projectId: string; projectName: string; version: string | null; stepCount: number; minutesPerRun: number | null; candidates: DoeVariableDto[] };
export type DoeSuggestionDto = { no: number; source: string; params: Record<string, number>; predMean: number | null; predStd: number | null; text: string };
export type DoeSurfaceDto = {
  xKey: string; yKey: string; xs: number[]; ys: number[]; mean: number[][]; fixed: Record<string, number>;
  points: { no: number; x: number; y: number; result: number | null; source: string; best: boolean }[];
};
export type EditDoeRequest = {
  variables?: DoeVariableDto[]; constraints?: DoeConstraintDto[]; objective?: DoeObjectiveDto; metrics?: DoeMetricDto[]; maxTrials?: number; stopAfterNoImprove?: number;
  stopBelowGain?: number; clearStopBelowGain?: boolean; stopAt?: string; clearStopAt?: boolean; keepOutOfRange?: boolean; reason?: string;
  parallel?: number; lanes?: string[];
};
export type DoePreviewDto = { before: DoeSuggestionDto | null; after: DoeSuggestionDto | null; note: string | null };

// ---- 小桐（画板 Helm-Xiaotong / XtDoe；设置 · 小桐） ----

export type AssistantProvider = "anthropic" | "openai";
export type AssistantModelDto = { id: string; name: string; provider: AssistantProvider; baseUrl: string | null; model: string; hasKey: boolean; keyHint: string | null; updatedBy: string | null; updatedAt: string | null };
export type AssistantSettingsDto = { models: AssistantModelDto[]; activeId: string | null; sendData: boolean; updatedBy: string | null; updatedAt: string | null };
export type AssistantStatusDto = { ready: boolean; modelName: string | null; provider: AssistantProvider | null; sendData: boolean; why: string | null };
export type AssistantReplyDto = { text: string; modelName: string; sees: string; sources: string[]; seconds: number; stop: string | null };
export type AssistantTestResultDto = { ok: boolean; text: string; seconds: number };

// 通知（画板 Helm-SetNotify）
export type NotifyKind = "wecom" | "dingtalk" | "feishu" | "webhook" | "email";
export type NotifyChannelDto = {
  id: string; kind: NotifyKind; name: string; enabled: boolean; hasSecret: boolean; hint: string | null; mention: string | null; hasSign: boolean;
  smtpHost: string | null; smtpPort: number | null; smtpStartTls: boolean; smtpUser: string | null; from: string | null; to: string[];
  /** 邮件：465 那种一连上就加密 */
  smtpSsl?: boolean;
  updatedBy: string | null; updatedAt: string | null;
};
export type SaveNotifyChannel = {
  id: string | null; kind: NotifyKind; name: string; enabled: boolean; url: string | null; signSecret: string | null; mention: string | null;
  smtpHost: string | null; smtpPort: number | null; smtpStartTls: boolean; smtpUser: string | null; password: string | null; from: string | null; to: string[] | null;
  smtpSsl?: boolean;
};
export type NotifyRuleDto = { event: string; channelIds: string[]; toPeople?: boolean; toDuty?: boolean };
/** 值班表的一班：days 0 = 周日 … 6 = 周六；start 比 end 晚就是跨半夜；一样是全天。 */
/** 严重报警 minutes 分钟没人确认就再提醒，最多 times 次；第 k 次多找 userIds 里第 k 个人（不够就最后一个）。 */
/** 运行页「暂停中」：停超过 minutes 分钟提醒，发到 to（地方的名字、「当班的人」）；to 空着就是不提醒。 */
export type NotifyPauseBriefDto = { minutes: number; to: string[] };
export type NotifyEscalateDto = { enabled: boolean; minutes: number; times: number; userIds: string[] };
export type DutyShiftDto = { id: string; name: string; days: number[]; start: string; end: string; userIds: string[] };
export type NotifyQuietDto = { enabled: boolean; start: string; end: string; weekend: boolean };
export type NotifyLogDto = { at: string; event: string; channelId: string; channelName: string; title: string; ok: boolean; error: string | null; tries: number };
export type NotifyPeopleDto = { robotId: string | null; emailId: string | null };
export type NotifyPersonDto = { id: string; name: string; hasPhone: boolean; hasEmail: boolean };
export type NotifySettingsDto = { channels: NotifyChannelDto[]; rules: NotifyRuleDto[]; quiet: NotifyQuietDto; people: NotifyPeopleDto; duty: DutyShiftDto[]; onDutyNow: string[]; escalate: NotifyEscalateDto; pauseMinutes: number; held: number; recent: NotifyLogDto[]; updatedBy: string | null; updatedAt: string | null };
export type NotifyTestResultDto = { ok: boolean; text: string };

// 小桐 · 帮你写流程（画板 XtFlow）
export type DraftStepDto = {
  do: "device" | "wait" | "waitStable" | "waitUntil" | "if" | "loop" | "parallel" | "set" | "end" | string;
  deviceId: string | null; deviceName: string | null; command: string | null; params: Record<string, string>;
  waitValue: number | null; waitUnit: string | null; stableDeviceIds: string[];
  left: string | null; op: string | null; right: string | null; timeoutSeconds: number | null;
  count: string | null; gapMs: number | null; varName: string | null; varValue: string | null; varType: string | null;
  branches: DraftStepDto[][]; items: string[]; note: string | null; title: string | null; body: string | null; level: string | null; channelIds: string[];
  more: { left: string; op: string; right: string }[]; anyOf: boolean; timeLimitSeconds: number | null; onError: string | null; retries: number | null;
  text: string; problem: string | null;
};
export type FlowDraftDto = {
  title: string; say: string; steps: DraftStepDto[]; stepCount: number; assumptions: string[]; checks: string[]; warnings: string[];
  problems: number; raw: string; modelName: string; sees: string; seconds: number;
};

// 填 DOE 结果时拖进来的分析仪文件（画板 DoeFill）
export type ResultFileDto = {
  fileName: string; encoding: string; sample: string | null;
  found: { target: string; value: number; from: string }[];
  samples: { name: string; values: Record<string, number> }[]; matchedSample: number | null;
  peaks: { name: string; rt: number | null; areaPct: number | null; area: number | null }[];
  warn: string | null; why: string | null;
};

export type NotifyChannelBriefDto = { id: string; kind: string; name: string; enabled: boolean };

// 一个文件填好几次 DOE
export type DoeFileReadDto = { fileName: string; encoding: string; samples: { sample: string; values: Record<string, number>; no: number | null; note: string | null }[]; why: string | null };
export type FillManyItem = { no: number; result: number | null; metrics: Record<string, number | null>; note: string | null; counted: boolean; wasStatus?: string | null; wasResult?: number | null };

// ---- 反应动力学和热安全（docs/architecture/动力学和热安全.md，画板 Helm-KinData / KinImport / KinFit / KinSafety） ----
export type KinMode = "isothermal" | "scanning";
export type KinBaseline = "end" | "linear" | "none";
export type KinSummaryDto = { qKJkg: number; qMaxWkg: number; qMaxAtS: number; peakTempC: number | null; endHeatFlowWkg: number; startS: number; endS: number };
export type KinDatasetDto = {
  id: string; name: string; mode: KinMode; temperatureC: number | null; heatingRateKMin: number | null; massKg: number | null;
  concentrationMolKg: number | null; cpKJkgK: number | null; baseline: KinBaseline; startS: number | null; endS: number | null; useForFit: boolean;
  fileName: string; columns: string; points: number; durationS: number; tempMeanC: number; tempSpreadC: number; importedBy: string; importedAt: string;
  summary: KinSummaryDto;
};
export type KinSeriesDto = { id: string; timeS: number[]; tempC: number[]; heatFlowWkg: number[]; baselineStartWkg: number; baselineEndWkg: number; startS: number; endS: number };
export type KinColumnDto = { index: number; header: string; guess: "time" | "temp" | "heat" | "none"; unit: string };
export type KinPreviewDto = {
  fileName: string; encoding: string; columns: KinColumnDto[]; rows: string[][]; rowCount: number; modeGuess: KinMode | null;
  tempMeanC: number | null; heatingRateKMin: number | null; issues: string[];
};
export type KinColumnPick = { column: number; unit: string };
export type KinImportRequest = {
  fileName: string; contentBase64: string; time: KinColumnPick; temp: KinColumnPick; heat: KinColumnPick; mode: KinMode;
  temperatureC: number | null; heatingRateKMin: number | null; name: string; massKg: number | null; exoDown?: boolean;
};
export type KinModel = "zero" | "nth" | "first";
export type KinCiDto = { value: number; low: number | null; high: number | null };
export type KinCurvePointDto = { t: number; alphaExp: number; alphaFit: number; qExp: number; qFit: number };
export type KinDatasetFitDto = { datasetId: string; name: string; temperatureC: number; qKJkg: number; qMeasKJkg: number; dHrKJmol: number | null; k: number; r2: number; curve: KinCurvePointDto[] };
export type KinFitDto = {
  model: KinModel; n: KinCiDto; eaKJmol: KinCiDto; lnA: KinCiDto; dHrKJmol: KinCiDto | null; r2: number; r2Alpha: number; rmsWkg: number; points: number;
  datasets: KinDatasetFitDto[]; friedman: { alpha: number; eaKJmol: number }[]; friedmanEaKJmol: number | null; others: { model: KinModel; r2: number }[];
  notes: string[]; at: string; by: string; meanQKJkg: number;
};
export type KinSafetyInputDto = { tpC: number; cpKJkgK: number; mode: "batch" | "semibatch"; doseMin: number; mttC: number | null; useFit: boolean; decompositionIds: string[]; qKJkg: number | null };
export type KinPointDto = { x: number; y: number };
export type KinSafetyDto = {
  input: KinSafetyInputDto; qKJkg: number; dTadK: number; xMax: number; tAtMaxMin: number; mtsrC: number; accumulation: KinPointDto[];
  decomposition: { eaKJmol: number; lnA: number; qdKJkg: number; peaks: KinPointDto[]; r2: number | null } | null;
  td24C: number | null; tmrAtMtsrH: number | null; stoessel: number | null; why: string[];
  alternative: { doseMin: number; xMax: number; mtsrC: number; stoessel: number | null } | null; at: string; by: string; fitAt: string | null;
};
export type KineticsDto = { datasets: KinDatasetDto[]; fit: KinFitDto | null; safety: KinSafetyDto | null; safetyInput: KinSafetyInputDto | null; fitStale?: boolean };
export type KinReportDto = {
  title: string; note: string | null; datasets: KinDatasetDto[]; fit: KinFitDto | null; safety: KinSafetyDto | null; fitStale: boolean;
  generatedBy: string; generatedAt: string; station: string; fingerprint: string;
};
export type DoeReportDto = { doe: DoeDto; summary: DoeSummaryReportDto | null; summaryWhy: string | null; generatedBy: string; generatedAt: string; station: string; fingerprint: string };

// ---- 门禁（/access） ----

export type AccessDeviceDto = {
  id: string; name: string; host: string; port: number; userName: string; passwordSet: boolean; simulated: boolean; enabled: boolean;
  /** Online 连着 / Offline 没连上 / Off 关着 */
  state: "Online" | "Offline" | "Off"; stateText: string | null; lastRecordAt: string | null; model: string | null; serial: string | null;
  updatedBy: string | null; updatedAt: string | null;
};
export type SaveAccessDevice = { id: string | null; name: string; host: string | null; port: number | null; userName: string | null; password: string | null; simulated: boolean; enabled: boolean };
export type AccessTestResultDto = { ok: boolean; text: string; model: string | null; serial: string | null; version: string | null };
export type AccessSyncDto = { deviceId: string; deviceName: string; state: "Synced" | "Pending" | "Failed"; error: string | null; at: string | null };
export type AccessPersonDto = {
  userId: string; employeeNo: string; name: string; cards: string[]; hasFace: boolean; faceAt: string | null; faceBy: string | null;
  validFrom: string | null; validTo: string | null; allowed: boolean; onDevice: boolean; whyNot: string | null; sync: AccessSyncDto[];
};
export type AccessCardReadDto = { cardNo: string; usedBy: string | null };
export type AccessRecordDto = {
  id: string; deviceId: string; deviceName: string; employeeNo: string | null; name: string | null; cardNo: string | null;
  method: string; granted: boolean; error: string | null; door: number; at: string; receivedAt: string;
};
export type AccessFullSyncDto = { pushed: number; removed: number; failed: number; note: string | null };
