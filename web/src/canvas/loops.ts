/**
 * 控制回路在界面上用的样子（存档里是 ControlLoops[] 的原样字段，见 archive.ts 和 Runtime 的 ControlLoopDefinition）。
 * 数没填的是 null：界面上空着，「还差什么」按和 Runtime 编译时一样的规则列出来（FlowCompiler.CompileLoops）。
 */
import type { Raw } from "./archive";

export type LoopView = {
  id: string; name: string; tagNo: string;
  measureDeviceId: string;
  /** 回路实际读的 Tag。测的是变化速度时是 Runtime 算出来的「原读数.rate」 */
  measureTag: string;
  /** 设备上原来的那个读数的 Tag（存档里的 MeasureTag） */
  measureSource: string;
  /** 测的是这个读数的变化速度（每分钟变多少）：看最近多少秒、减少算不算正。null = 测读数本身 */
  rate: { windowSeconds: number; invert: boolean } | null;
  outputDeviceId: string; outputCommand: string; outputParameter: string;
  algorithm: string; kp: number | null; ki: number | null; kd: number | null; reverse: boolean;
  period: number | null; outMin: number | null; outMax: number | null; maxStep: number | null;
  safe: number | null; onPause: string;
  /** 设备怎么响应（「帮我调参数」算出来、点了「用这个模型做 MPC」存下来的）。MPC 要用 */
  model: { gain: number; timeConstantSeconds: number; delaySeconds: number; fitPercent: number; baseOutput: number; baseMeasured: number } | null;
  mpcHorizon: number | null; mpcWeight: string; measuredMin: number | null; measuredMax: number | null;
};

function num(v: unknown): number | null {
  if (v === null || v === undefined || v === "") return null;
  const x = typeof v === "number" ? v : Number(v);
  return Number.isFinite(x) ? x : null;
}

function str(v: unknown): string {
  return v === null || v === undefined ? "" : String(v).trim();
}

export function viewLoop(l: Raw): LoopView {
  const measureSource = str(l.MeasureTag);
  const rateWindow = num(l.MeasureRateWindowSeconds);
  const rate = rateWindow == null ? null : { windowSeconds: rateWindow, invert: l.MeasureRateInvert === true || l.MeasureRateInvert === "true" };
  const measureTag = rate && measureSource ? measureSource + ".rate" : measureSource;
  return {
    id: str(l.Id), name: str(l.Name), tagNo: str(l.TagNo),
    // 旧的、手写进存档的回路没有 MeasureDeviceId：Tag 的名字是「设备 ID.读数名」，从这里认
    measureDeviceId: str(l.MeasureDeviceId) || (measureSource.includes(".") ? measureSource.slice(0, measureSource.indexOf(".")) : ""),
    measureTag, measureSource, rate,
    outputDeviceId: str(l.OutputDeviceId), outputCommand: str(l.OutputCommand), outputParameter: str(l.OutputParameter),
    algorithm: (str(l.Algorithm) || "pid").toLowerCase(), kp: num(l.Kp), ki: num(l.Ki), kd: num(l.Kd), reverse: l.Reverse === true || l.Reverse === "true",
    period: num(l.PeriodSeconds), outMin: num(l.OutputMin), outMax: num(l.OutputMax), maxStep: num(l.MaxStep),
    safe: num(l.SafeOutput), onPause: str(l.OnPause).toLowerCase(),
    model: num(l.ModelGain) == null ? null : {
      gain: num(l.ModelGain)!, timeConstantSeconds: num(l.ModelTimeConstantSeconds) ?? 0, delaySeconds: num(l.ModelDelaySeconds) ?? 0,
      fitPercent: num(l.ModelFitPercent) ?? 0, baseOutput: num(l.ModelBaseOutput) ?? 0, baseMeasured: num(l.ModelBaseMeasured) ?? 0,
    },
    mpcHorizon: num(l.MpcHorizonSeconds), mpcWeight: str(l.MpcWeight).toLowerCase() || "normal", measuredMin: num(l.MeasuredMin), measuredMax: num(l.MeasuredMax),
  };
}

export const PAUSE_MODES = ["hold", "safe", "continue"] as const;

/** 这个回路还差什么（空的 = 填完了）。和 Runtime 编译时查的一样，这里先告诉人，不用等部署了才知道。 */
export function loopProblems(l: LoopView, deviceIds: Set<string>): string[] {
  const out: string[] = [];
  if (!l.measureTag) out.push("没选测什么");
  else if (l.measureDeviceId && !deviceIds.has(l.measureDeviceId)) out.push("测的那台设备画布上没有了");
  if (!l.outputDeviceId || !l.outputCommand || !l.outputParameter) out.push("没选调什么");
  else if (!deviceIds.has(l.outputDeviceId)) out.push("调的那台设备画布上没有了");
  if (l.rate && !(l.rate.windowSeconds >= 3 && l.rate.windowSeconds <= 3600)) out.push("算变化速度时「平均多久」要在 3 到 3600 秒之间");
  if (l.algorithm === "mpc") {
    if (!l.model || l.model.gain === 0) out.push("选了 MPC 还没有模型（用「帮我调参数」算一个）");
    if (l.mpcHorizon != null && !(l.mpcHorizon > 0)) out.push("往前看多远要大于 0，或者空着");
    if (l.measuredMin != null && l.measuredMax != null && l.measuredMin >= l.measuredMax) out.push("测量不许超过的下限要比上限小");
  } else if (l.algorithm !== "pid" && l.algorithm !== "feedpid" && l.algorithm !== "flowpid" && l.algorithm !== "cascadepid") out.push(`算法「${l.algorithm}」现在还没有`);
  if (!(l.period != null && l.period > 0)) out.push("多久调一次要大于 0");
  if (l.outMin == null || l.outMax == null) out.push("没填输出范围");
  else if (l.outMin >= l.outMax) out.push("输出范围的下限要比上限小");
  if (l.maxStep != null && !(l.maxStep > 0)) out.push("每次最多变多少要大于 0，或者空着");
  if (l.safe == null) out.push("没填停下来时输出写成多少");
  else if (l.outMin != null && l.outMax != null && l.outMin < l.outMax && (l.safe < l.outMin || l.safe > l.outMax)) out.push("停下来时的输出不在输出范围里");
  if (!(PAUSE_MODES as readonly string[]).includes(l.onPause)) out.push("没选流程暂停时怎么办");
  return out;
}

/** 位号的第一个字母：按测的是什么量（工艺流程图的习惯：P 压力、T 温度、F 流量、W 重量、L 液位、S 转速）。认不出来用 X。 */
export function tagLetter(displayName: string, unit: string): string {
  const u = unit.trim().toLowerCase();
  if (/^(mpa|kpa|pa|bar|mbar|psi)$/.test(u)) return "P";
  if (u === "℃" || u === "°c" || u === "k" || u === "°f") return "T";
  if (/^(m?l|g|kg)\s*\/\s*(min|h|s)$/.test(u) || u === "sccm" || u === "slm") return "F";
  if (/^(mg|g|kg)$/.test(u)) return "W";
  if (u === "rpm" || u === "r/min") return "S";
  const n = displayName;
  if (/压/.test(n)) return "P";
  if (/温/.test(n)) return "T";
  if (/流量|流速/.test(n)) return "F";
  if (/重|质量/.test(n)) return "W";
  if (/液位/.test(n)) return "L";
  if (/转速/.test(n)) return "S";
  return "X";
}

/** 自动编一个位号：字母 + IC + 没用过的最小号（从 101 起），比如 PIC-101。 */
export function nextTagNo(letter: string, used: string[]): string {
  const nums = new Set(used.map((t) => Number((t.match(/(\d+)\s*$/) ?? [])[1])).filter((x) => Number.isFinite(x)));
  let n = 101;
  while (nums.has(n)) n++;
  return `${letter}IC-${n}`;
}

/** 位号拆成圆圈里的上下两行：「PIC-101」→ PIC / 101。没有数字的整个放上面一行。 */
export function splitTagNo(tagNo: string): [string, string] {
  const m = tagNo.trim().match(/^(.*?)[-\s]*(\d+)$/);
  return m ? [m[1], m[2]] : [tagNo.trim(), ""];
}
