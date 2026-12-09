import type { AlarmDto, AlarmPriority, TagDto } from "../../api/types";
import { clock, NONE } from "../../app/format";

/** 级别的颜色和字（画板 Helm-Alarm：严重红、警告琥珀、提示灰；只给点和字上色，不涂整行）。 */
export const PRIO: Record<AlarmPriority, { text: string; color: string; rank: number }> = {
  Critical: { text: "严重", color: "#C42626", rank: 0 },
  Warning: { text: "警告", color: "#BA7517", rank: 1 },
  Info: { text: "提示", color: "#4B5160", rank: 2 },
};
export const PRIORITIES: AlarmPriority[] = ["Critical", "Warning", "Info"];

export const isUnacked = (a: AlarmDto) => a.state === "ActiveUnacked" || a.state === "ReturnedUnacked";

/** 右下角铃铛和页头的「没确认」：没确认、没屏蔽的。 */
export const countsAsUnacked = (a: AlarmDto) => !a.shelved && isUnacked(a);

/** 没确认的在上，再按级别，同级别新的在上。 */
export function sortAlarms(list: AlarmDto[]): AlarmDto[] {
  return [...list].sort((a, b) =>
    Number(isUnacked(b)) - Number(isUnacked(a))
    || PRIO[a.priority].rank - PRIO[b.priority].rank
    || new Date(b.raisedAt).getTime() - new Date(a.raisedAt).getTime());
}

/** 读数报警的方向：key 是「tag:<tag>:High|Low:<规则>」。 */
export function direction(a: AlarmDto): "High" | "Low" | null {
  if (a.source !== "TagLimit") return null;
  const m = /:(High|Low):[^:]*$/.exec(a.key);
  return m ? (m[1] as "High" | "Low") : null;
}

/** 读数现在还超着限吗（拿实时值比；方向不明就不判断）。 */
export function beyond(a: AlarmDto, v: number | null): boolean {
  const d = direction(a);
  if (v === null || a.limit === null || !d) return false;
  return d === "High" ? v > a.limit : v < a.limit;
}

export function numVal(t: TagDto | undefined): number | null {
  if (!t) return null;
  const v = typeof t.value === "number" ? t.value : Number(t.value);
  return Number.isFinite(v) ? v : null;
}

/** 「1 min 12 s」「12 s」「1 h 4 min」 */
export function dur(ms: number): string {
  if (!Number.isFinite(ms) || ms < 0) return NONE;
  const s = Math.floor(ms / 1000);
  if (s < 60) return `${s} s`;
  const m = Math.floor(s / 60);
  if (m < 60) return s % 60 ? `${m} min ${s % 60} s` : `${m} min`;
  const h = Math.floor(m / 60);
  return m % 60 ? `${h} h ${m % 60} min` : `${h} h`;
}

const ms = (iso: string | null) => (iso ? new Date(iso).getTime() : NaN);

/** 「从几点 · 多久」下面那一行。 */
export function howLong(a: AlarmDto, now: number): string {
  if (a.state === "Ended") return `持续 ${dur((ms(a.returnedAt) || ms(a.endedAt)) - ms(a.raisedAt))}`;
  if (a.state === "ReturnedUnacked") return `持续 ${dur(ms(a.returnedAt) - ms(a.raisedAt))} · 已恢复`;
  return `已 ${dur(now - ms(a.raisedAt))}`;
}

/** 状态列：主字、颜色、下面的小字。 */
export function stateLook(a: AlarmDto): { text: string; color: string; weight: number; sub: string | null } {
  const acked = a.ackedBy || a.ackedAt ? `${a.ackedBy ?? "没署名"} ${clock(a.ackedAt)}` : null;
  switch (a.state) {
    case "ActiveUnacked":
      return { text: "没确认", color: a.priority === "Info" ? "var(--text)" : PRIO[a.priority].color, weight: 600, sub: null };
    case "ActiveAcked":
      return { text: "已确认", color: "var(--text-2)", weight: 400, sub: acked };
    case "ReturnedUnacked":
      return { text: "已恢复，没确认", color: "var(--text-2)", weight: 600, sub: `${clock(a.returnedAt)} 恢复` };
    default:
      return { text: "结束", color: "var(--text-2)", weight: 400, sub: acked ?? (a.endedAt ? `${clock(a.endedAt)} 结束` : null) };
  }
}

export function stateText(a: AlarmDto): string {
  if (a.shelved) return "屏蔽中";
  return stateLook(a).text;
}
