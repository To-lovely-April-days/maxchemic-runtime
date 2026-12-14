import { settingsNow } from "./settings";
import { meaningOf, type TagDto } from "../api/types";

/** 没有值写「—」。 */
export const NONE = "—";

/** 数字：按位数保留小数（和设计稿一样：大数少位、小数多位）。 */
export function num(v: unknown, digits?: number): string {
  if (v === null || v === undefined || v === "") return NONE;
  const n = typeof v === "number" ? v : Number(v);
  if (!Number.isFinite(n)) return typeof v === "string" ? v : NONE;
  if (digits !== undefined) return n.toFixed(digits);
  const a = Math.abs(n);
  return n.toFixed(a >= 1000 ? 0 : a >= 100 ? 1 : a >= 1 ? (Number.isInteger(n) ? 0 : 2) : 3);
}

/** 时长：「9 h 14 min」「42 min」「18 s」。 */
export function duration(ms: number): string {
  if (!Number.isFinite(ms) || ms < 0) return NONE;
  const s = Math.floor(ms / 1000);
  if (s < 60) return `${s} s`;
  const m = Math.floor(s / 60);
  if (m < 60) return `${m} min`;
  const h = Math.floor(m / 60);
  return m % 60 ? `${h} h ${m % 60} min` : `${h} h`;
}

/** 「14:02」；设置里选了 12 小时就是「2:02 PM」 */
export function clock(iso: string | null | undefined, seconds = false): string {
  if (!iso) return NONE;
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return NONE;
  const p = (x: number) => String(x).padStart(2, "0");
  if (settingsNow().timeFormat === "12h") {
    const h = d.getHours() % 12 || 12;
    return `${h}:${p(d.getMinutes())}${seconds ? ":" + p(d.getSeconds()) : ""} ${d.getHours() < 12 ? "AM" : "PM"}`;
  }
  return `${p(d.getHours())}:${p(d.getMinutes())}${seconds ? ":" + p(d.getSeconds()) : ""}`;
}

/** 「今天 14:50」「昨天 16:20」「12月8日 09:12」：哪天加几点 */
export function whenAt(iso: string | null | undefined): string {
  if (!iso) return NONE;
  const w = when(iso);
  return /^(今天|昨天)/.test(w) ? w : `${w} ${clock(iso)}`;
}

/** 「今天 14:50」「昨天 16:20」「12月8日」 */
export function when(iso: string | null | undefined): string {
  if (!iso) return NONE;
  const d = new Date(iso);
  const today = new Date();
  const day = (x: Date) => new Date(x.getFullYear(), x.getMonth(), x.getDate()).getTime();
  const diff = Math.round((day(today) - day(d)) / 86400000);
  if (diff === 0) return `今天 ${clock(iso)}`;
  if (diff === 1) return `昨天 ${clock(iso)}`;
  return `${d.getMonth() + 1}月${d.getDate()}日`;
}

/** Tag 的读数怎么显示：过期 / 断了的值变灰，不当正常值显示（架构 4.3）。 */
export function tagLook(t: TagDto | undefined, lost: boolean): { text: string; color: string; note: string | null } {
  if (!t) return { text: NONE, color: "var(--faint)", note: null };
  // 状态码写成字（驱动说了 2 是「正常运行」）；开关没说就是「是 / 否」
  const text = meaningOf(t.choices, t.value)
    ?? (typeof t.value === "number" ? num(t.value) : typeof t.value === "boolean" ? (t.value ? "是" : "否") : t.value === null || t.value === undefined ? NONE : String(t.value));
  if (lost) return { text, color: "var(--faint)", note: "和 Runtime 失联" };
  if (t.quality === "Bad") return { text, color: "var(--faint)", note: "通讯中断" };
  if (t.quality === "Stale") {
    const age = Math.round((Date.now() - new Date(t.timestamp).getTime()) / 1000);
    return { text, color: "var(--faint)", note: `${age} 秒没更新` };
  }
  return { text, color: "var(--text)", note: t.quality === "Simulated" ? "模拟" : null };
}
