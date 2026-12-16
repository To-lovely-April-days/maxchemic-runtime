import { useEffect, useSyncExternalStore } from "react";
import { api, ApiError, session } from "../api/rest";
import type { MeDto, PermissionMatrixDto, UserRole } from "../api/types";

/**
 * 角色权限（架构 4.10）：登录的人能做什么，按 GET /auth/me 的 can（权限 Key → yes / field / sign）。
 * 和控制权（app/control.ts）一起决定按钮能不能点；这里只管「角色够不够」。真正拦的是 Runtime（403 + 人话原因）。
 *
 * 权限 Key 和 Runtime 的 Permissions.cs 一样。
 */
export const P = {
  RunOperate: "run.operate",
  RunStop: "run.stop",
  Respond: "run.respond",
  Deploy: "run.deploy",
  ControlAsk: "control.ask",
  ControlAnswer: "control.answer",
  ProjectEdit: "design.edit",
  DeviceOperate: "device.operate",
  DeviceUsage: "device.usage",
  AlarmAck: "alarm.ack",
  AlarmShelve: "alarm.shelve",
  AlarmRules: "alarm.rules",
  HistoryNote: "history.note",
  HistorySign: "history.sign",
  AuditRead: "system.audit",
  UserManage: "system.users",
  SystemSettings: "system.settings",
  AccessManage: "system.access",
  FlowSubmit: "design.submit",
  FlowPublish: "design.publish",
  InterlockEdit: "safety.interlock.edit",
  InterlockBypass: "safety.interlock.bypass",
  InterlockReset: "safety.interlock.reset",
  MaterialEdit: "material.edit",
  MaterialRefill: "material.refill",
  SampleLocationEdit: "sample.location",
  SampleMove: "sample.move",
  KineticsEdit: "kinetics.edit",
  InterlockTest: "interlock.test",
  DoeEdit: "doe.edit",
  DoeFill: "doe.fill",
} as const;

export const ROLES: UserRole[] = ["Viewer", "Operator", "Engineer", "Admin"];
export const ROLE_NAMES: Record<UserRole, string> = { Viewer: "只能看", Operator: "操作员", Engineer: "工艺员", Admin: "管理员" };

// ---- 我是谁（跟着 sessionStorage 里的登录走，按原文缓存，免得每次都是新对象） ----

let raw: string | null = null;
let me: MeDto | null = null;
function readMe(): MeDto | null {
  let r: string | null = null;
  try { r = sessionStorage.getItem("mc.session"); } catch { r = null; }
  if (r !== raw) {
    raw = r;
    me = session()?.me ?? null;
  }
  return me;
}

let matrix: PermissionMatrixDto | null = null;
const listeners = new Set<() => void>();
const notify = () => listeners.forEach((l) => l());
function subscribe(l: () => void) {
  listeners.add(l);
  window.addEventListener("mc-session", l);
  return () => {
    listeners.delete(l);
    window.removeEventListener("mc-session", l);
  };
}

function loadMatrix() {
  if (matrix || !session()) return;
  api.permissions().then((m) => { matrix = m; notify(); }, () => {});
}

/** 登录的人（没登录是 null）。角色被管理员改了以后，下一次刷新（1 min、切回这个窗口、被拒 403）就跟上。 */
export function useMe(): MeDto | null {
  const m = useSyncExternalStore(subscribe, readMe);
  useSyncExternalStore(subscribe, () => matrix);
  useEffect(loadMatrix, [m]);
  return m;
}

export function currentMe(): MeDto | null {
  return readMe();
}

export function usePermissionMatrix(): PermissionMatrixDto | null {
  const m = useSyncExternalStore(subscribe, () => matrix);
  useEffect(loadMatrix, []);
  return m;
}

/** 重新取一次自己的信息（角色可能被改了）；登录失效时 rest.ts 已经回登录页 */
export async function refreshMe() {
  if (!session()) return;
  try { await api.me(); } catch { /* 下次再取 */ }
}

/** 被 Runtime 拒绝说没有权限时：自己的角色可能刚被改过，重新取一次 */
export function onRefused(e: unknown) {
  if (e instanceof ApiError && e.code === "no-permission") void refreshMe();
}

const cut = (s: string) => s.replace(/（[^）]*）$/, "");

/** 角色够不够做这件事：够就 null，不够就是给人看的原因 */
export function roleWhy(key: string, m: MeDto | null = readMe()): string | null {
  if (!m) return null;
  if (m.can[key]) return null;
  const row = matrix?.rows.find((r) => r.key === key);
  const mine = ROLE_NAMES[m.user.role] ?? m.user.role;
  const min = row ? ROLES.find((r) => row.cells[r] !== "no") : undefined;
  if (row && min) return `「${cut(row.action)}」要${ROLE_NAMES[min]}${min === "Admin" ? "" : "或以上"}才能做，你的账号是「${mine}」`;
  return `你的账号是「${mine}」，不能做这件事`;
}

/** 能不能做（只看角色） */
export function can(key: string, m: MeDto | null = readMe()): boolean {
  return roleWhy(key, m) == null;
}
