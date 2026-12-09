// Runtime 接口的数据（和 src/MaxChemical.Contracts 对应，手工维护；以后从 OpenAPI 生成）。
// JSON 是 camelCase，枚举是字符串。

export type TagQuality = "Good" | "Stale" | "Bad" | "Simulated";
export type TagDto = { tag: string; deviceId: string | null; name: string; displayName: string; unit: string; value: unknown; timestamp: string; quality: TagQuality };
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
};
export type CommandParameterDto = {
  name: string; label: string; kind: "number" | "boolean" | "enum" | "text"; default: string | null;
  min: number | null; max: number | null; decimals: number | null; unit: string; options: string[];
};
export type DeviceCommandDto = { name: string; helpText: string; inputs: CommandParameterDto[]; outputs: CommandParameterDto[] };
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
  id: string; type: "Straight" | "Elbow" | "ZShape" | string; x: number; y: number; width: number; rotation: number;
  length: number | null; horizontalLength: number | null; verticalLength: number | null; topHorizontalLength: number | null; bottomHorizontalLength: number | null;
};
export type CanvasLayoutDto = { width: number; height: number; devices: CanvasDeviceDto[]; pipes: CanvasPipeDto[] };
export type ProjectSummaryDto = {
  id: string; name: string; description: string | null; modifiedAt: string; flowName: string; nodeCount: number;
  canvas: CanvasLayoutDto; deployed: boolean; error: string | null;
};

// ---- 流程 ----
export type ErrorPolicy = { kind: "Abort" | "Retry" | "Continue" | "PauseForOperator"; retryCount: number; retryIntervalSeconds: number };
export type ConditionOperator =
  | "Equal" | "NotEqual" | "GreaterThan" | "GreaterThanOrEqual" | "LessThan" | "LessThanOrEqual"
  | "Contains" | "NotContains" | "StartsWith" | "EndsWith" | "IsTrue" | "IsFalse" | "IsEmpty" | "IsNotEmpty";
export type FlowCondition = { left: string; operator: ConditionOperator; right: string; tolerance: "None" | "Absolute" | "Relative"; toleranceValue: number };
type NodeBase = { nodeId: string; displayName: string; onError: ErrorPolicy | null };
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
export type FlowNode = DeviceCommandNode | IfNode | LoopNode | ParallelNode | WaitNode | SetVariableNode | EndNode;

export type FlowDefinition = {
  flowId: string; version: string; name: string; projectId: string | null; projectName: string | null; compiledAt: string;
  nodes: FlowNode[]; deviceIds: string[]; deviceDisplayNames: Record<string, string>;
  variables: { name: string; type: string; definedByNodeId: string }[]; defaultErrorPolicy: ErrorPolicy; nodeCount: number;
  parameterOverrides: Record<string, string>;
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
};
export type NodeRunStatus = "Running" | "Succeeded" | "Failed" | "Skipped" | "Retrying" | "Cancelled";
export type NodeStatusChangedDto = {
  runId: string; nodeId: string; displayName: string; path: string; status: NodeRunStatus; at: string;
  error: string | null; attempt: number; outputs: Record<string, unknown> | null;
};
export type RunProgressDto = { runId: string; completedNodes: number; totalNodes: number; percentage: number };
export type VariableChangedDto = { runId: string; name: string; value: unknown; at: string; nodeId: string | null };
export type StartRunRequest = { simulation?: boolean; parameterOverrides?: Record<string, string>; variables?: Record<string, unknown> };

export type InteractionKind = "Countdown" | "StabilityWait" | "ConditionMet" | "ErrorDecision" | "Recovery";
export type InteractionOptionDto = { id: string; label: string; isDefault: boolean };
export type InteractionRequestDto = {
  interactionId: string; runId: string; nodeId: string | null; kind: InteractionKind; title: string; message: string;
  createdAt: string; deadline: string | null; options: InteractionOptionDto[]; defaultOptionId: string | null; details: Record<string, unknown>;
};
export type InteractionResolvedDto = { interactionId: string; runId: string; optionId: string | null; resolution: "Responded" | "DeadlineReached" | "Satisfied" | "Cancelled"; at: string };

// ---- 报警 ----
export type AlarmPriority = "Critical" | "Warning" | "Info";
export type AlarmState = "ActiveUnacked" | "ActiveAcked" | "ReturnedUnacked" | "Ended";
export type AlarmDto = {
  id: string; key: string; source: "TagLimit" | "Communication" | "Flow"; priority: AlarmPriority; title: string;
  deviceId: string | null; deviceName: string | null; tag: string | null; unit: string | null; value: number | null; limit: number | null;
  rule: string; state: AlarmState; shelved: boolean; raisedAt: string; returnedAt: string | null; ackedAt: string | null; ackedBy: string | null;
  shelvedUntil: string | null; shelvedBy: string | null; shelveReason: string | null; endedAt: string | null; context: string | null; timesToday: number;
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
