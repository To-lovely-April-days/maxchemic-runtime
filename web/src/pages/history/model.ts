import type { ExperimentDetailDto, ExperimentDto, ExperimentState, NodeRecordDto, NodeRunStatus } from "../../api/types";
import { duration, NONE } from "../../app/format";

/** 历史实验共用的小工具：状态怎么显示、时长、日期分组。颜色照画板 Helm-History。 */

export type StateLook = { text: string; color: string; icon: string | null; dot: string; blink?: boolean };

export function stateLook(s: ExperimentState): StateLook {
  switch (s) {
    case "Completed": return { text: "做完了", color: "var(--text-2)", icon: "check", dot: "#16181D" };
    case "Error": return { text: "出错停了", color: "#C42626", icon: "priority_high", dot: "#C42626" };
    case "Stopped": return { text: "手动停了", color: "#BA7517", icon: "pause", dot: "#BA7517" };
    case "Interrupted": return { text: "中途断了", color: "#BA7517", icon: "power_off", dot: "#BA7517" };
    case "Unknown": return { text: "没有结束记录", color: "var(--muted)", icon: "help", dot: "#9AA1AC" };
    case "Recovering": return { text: "等人决定怎么续跑", color: "#BA7517", icon: "pause", dot: "#BA7517" };
    case "Paused": case "Pausing": return { text: "暂停中", color: "#BA7517", icon: "pause", dot: "#BA7517" };
    default: return { text: "在跑", color: "#1D9E75", icon: null, dot: "#1D9E75", blink: true };
  }
}

/** 结束了（能导出报告、能照参数再跑） */
export const ENDED: ExperimentState[] = ["Completed", "Stopped", "Error", "Interrupted", "Unknown"];

/**
 * 曲线的时间范围：开始到结束；还在跑的到现在；中途断了、没有结束时间的，到最后一笔读数或最后一步结束（不拿「现在」，免得曲线挤在左边）。
 */
export function spanOf(d: ExperimentDetailDto, now = Date.now()): [number, number] {
  const e = d.experiment;
  const from = new Date(e.startedAt).getTime();
  let to: number;
  if (e.endedAt) to = new Date(e.endedAt).getTime();
  else if (!ENDED.includes(e.state)) to = now;
  else {
    const times = [...d.series.map((s) => s.last), ...d.nodes.map((n) => n.endedAt ?? n.startedAt)].filter((x): x is string => !!x).map((x) => new Date(x).getTime());
    to = times.length ? Math.max(...times) : from;
  }
  return [from, Math.max(from + 1000, to)];
}

export function runDuration(e: ExperimentDto, now = Date.now()): string {
  if (e.durationSeconds != null) return duration(e.durationSeconds * 1000);
  if (ENDED.includes(e.state)) return NONE;
  return duration(now - new Date(e.startedAt).getTime());
}

export function dayKey(iso: string): string {
  const d = new Date(iso);
  return `${d.getFullYear()}-${d.getMonth() + 1}-${d.getDate()}`;
}

/** 「今天 · 12月10日」「昨天 · 12月9日」「12月8日」「2025年3月4日」 */
export function dayLabel(iso: string): string {
  const d = new Date(iso);
  const now = new Date();
  const day = (x: Date) => new Date(x.getFullYear(), x.getMonth(), x.getDate()).getTime();
  const diff = Math.round((day(now) - day(d)) / 86400000);
  const md = `${d.getMonth() + 1}月${d.getDate()}日`;
  const full = d.getFullYear() === now.getFullYear() ? md : `${d.getFullYear()}年${md}`;
  return diff === 0 ? `今天 · ${md}` : diff === 1 ? `昨天 · ${md}` : full;
}

/** 「12月6日 10:12 – 11:04」（跨天时结束也带日期） */
export function spanText(e: ExperimentDto): string {
  const s = new Date(e.startedAt);
  const p = (n: number) => String(n).padStart(2, "0");
  const md = (d: Date) => `${d.getMonth() + 1}月${d.getDate()}日`;
  const hm = (d: Date) => `${p(d.getHours())}:${p(d.getMinutes())}`;
  if (!e.endedAt) return `${md(s)} ${hm(s)} 开始`;
  const t = new Date(e.endedAt);
  return `${md(s)} ${hm(s)} – ${dayKey(e.startedAt) === dayKey(e.endedAt) ? "" : md(t) + " "}${hm(t)}`;
}

export function nodeLook(s: NodeRunStatus): { text: string; color: string } {
  switch (s) {
    case "Succeeded": return { text: "做完了", color: "var(--text-2)" };
    case "Failed": return { text: "出错", color: "#C42626" };
    case "Skipped": return { text: "跳过了", color: "var(--muted)" };
    case "Retrying": return { text: "出错，重试", color: "#BA7517" };
    case "Cancelled": return { text: "被打断", color: "#BA7517" };
    default: return { text: "在做", color: "#1D9E75" };
  }
}

/** 循环里第几遍（从 1 数）：路径 "2/i2/0" → 3（最里面那层；路径里是从 0 数的） */
export function iterationOf(path: string): number | null {
  const m = [...path.matchAll(/\/i(\d+)/g)];
  return m.length ? Number(m[m.length - 1][1]) + 1 : null;
}

/** 顶层的步骤（路径里没有 "/"），画曲线上面那条阶段带用 */
export function topLevel(nodes: NodeRecordDto[]): NodeRecordDto[] {
  return nodes.filter((n) => !n.path.includes("/") && n.endedAt);
}

/** 设备命令「泵#1 · Start」，其他步骤按类型说 */
export function whatText(n: NodeRecordDto, en = false): string {
  if (n.nodeType === "deviceCommand") return [n.deviceName ?? n.deviceId, n.commandName].filter(Boolean).join(" · ");
  return (en
    ? { if: "Condition", loop: "Loop", parallel: "Parallel", wait: "Wait", setVariable: "Set variable", end: "End", log: "Log", notify: "Notify" }
    : { if: "判断", loop: "循环", parallel: "同时做", wait: "等待", setVariable: "设变量", end: "结束", log: "记一笔", notify: "发通知" } as Record<string, string>)[n.nodeType] ?? "";
}

/** 参数覆盖的键 "节点ID.参数名" → 「参数名」（节点 ID 是 GUID，不给人看） */
export function paramName(key: string): string {
  const i = key.lastIndexOf(".");
  return i > 0 ? key.slice(i + 1) : key;
}

/** 本地下载一个 Blob */
export function saveBlob(blob: Blob, name: string) {
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = name;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 10000);
}
