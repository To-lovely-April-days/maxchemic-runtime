import { createElement, useEffect, useState, type CSSProperties } from "react";
import type { ControlMeDto, ControlScope, ControlStateDto } from "../api/types";
import { useLive } from "../api/live";
import { css } from "../design/css";
import { t as tt } from "../i18n";
import { P, roleWhy, useMe } from "./permissions";

/**
 * 控制权（架构 4.5）：同一时间只有一处能操作。规则和 Runtime 的 ControlService.Check 一样，
 * 这里只是为了让按钮先灰掉、鼠标放上去看得到原因；真正拦的是 Runtime（403 + 人话原因）。
 *
 * - 控制在现场：现场工作站什么都能做，远程只能看。
 * - 控制在远程：只有那一台远程能做申请过的事（暂停 / 接着跑、回复等待、停止）；别人（包括现场）只能看，现场随时能收回。
 * - 改项目、改规则（编辑）：只有现场能做，和控制在谁手里无关。
 * - 急停：谁都能按，不用控制权。
 *
 * 角色（app/permissions.ts）也在这里一起查：why / whyEdit / whyFor 先看角色够不够，再看控制权。
 * 只能看的账号所有写按钮都是灰的、带锁，鼠标放上去看原因。
 */

export type Scope = ControlScope;

export const SCOPE_NAMES: Record<ControlScope, string> = {
  PauseResume: "暂停、接着跑",
  Respond: "回复等待和确认",
  Stop: "停止整个流程",
};

export const ALL_SCOPES: ControlScope[] = ["PauseResume", "Respond", "Stop"];

/** 「暂停、接着跑 · 回复等待和确认」 */
export function scopesText(scopes: ControlScope[]): string {
  return ALL_SCOPES.filter((s) => scopes.includes(s)).map((s) => SCOPE_NAMES[s]).join(" · ");
}

/** 申请 / 给出去的时长：「30 min」「1 h」「到流程结束」 */
export function minutesText(minutes: number | null, untilRunEnds: boolean): string {
  if (untilRunEnds || minutes == null) return "到流程结束";
  return minutes >= 60 && minutes % 60 === 0 ? `${minutes / 60} h` : `${minutes} min`;
}

/** 还剩多久：「28 min」「45 s」 */
export function leftText(untilIso: string | null, now: number): string {
  if (!untilIso) return "—";
  const ms = Math.max(0, new Date(untilIso).getTime() - now);
  const s = Math.ceil(ms / 1000);
  if (s < 60) return `${s} s`;
  const m = Math.round(s / 60); // 和 Runtime 的钟差几秒时不会多显示一分钟
  return m >= 120 ? `${Math.floor(m / 60)} h ${m % 60} min` : `${m} min`;
}

/** 远程那个人怎么称呼：登录名，没有就用 IP */
export function remoteName(x: { user: string | null; ip: string } | null | undefined): string {
  return x ? x.user || x.ip : "远程";
}

export type Control = {
  state: ControlStateDto | null;
  me: ControlMeDto | null;
  /** 这台是现场工作站（还不知道时按现场算，不先锁按钮，Runtime 会拦） */
  isField: boolean;
  /** 控制在这台远程手里 */
  holding: boolean;
  /** 这台现在能不能操作（任意一件事） */
  canOperate: boolean;
  /** 能不能做这件事：给 scope 是暂停 / 回复 / 停止，不给是别的操作（开始、调试、确认报警…） */
  can: (scope?: ControlScope) => boolean;
  /** 不能做时的原因（人话），能做时 null。key 是权限（不给就按 scope 推：暂停 / 接着跑、回复、停止，不给 scope 是「操作」） */
  why: (scope?: ControlScope, key?: string) => string | null;
  /** 改项目：要工艺员以上，只有现场能做 */
  canEdit: boolean;
  whyEdit: string | null;
  /** 按权限 Key 查（角色 + 这件事要的控制权 / 现场）：比如屏蔽报警、改报警规则、同意远程控制 */
  whyFor: (key: string) => string | null;
};

/** 每个 scope 默认对应的权限 */
function keyOf(scope?: ControlScope): string {
  return scope === "Stop" ? P.RunStop : scope === "Respond" ? P.Respond : P.RunOperate;
}

/** 权限 Key 要的是什么样的控制权（和 Runtime 的 ApiGate.Classify 对应） */
const EDIT_KEYS: string[] = [P.ProjectEdit, P.AlarmRules];
const ANY_KEYS: string[] = [P.ControlAsk, P.ControlAnswer, P.AuditRead, P.UserManage, P.MaterialEdit, P.MaterialRefill, P.DoeEdit, P.DoeFill];

export function useControl(): Control {
  const who = useMe();
  const state = useLive((s) => s.control);
  const me = useLive((s) => s.me);
  const known = !!state && !!me;
  const isField = me ? me.isField : true;
  const remote = state?.remote ?? null;
  const holding = !!remote && !!me && remote.terminalId === me.terminalId;

  const controlWhy = (scope?: ControlScope): string | null => {
    if (!known) return null;
    if (!remote) {
      if (isField) return null;
      return state!.remoteAllowed ? "远程只能看；要操作先申请控制，等现场同意" : "远程只能看（这台 Runtime 没有开放远程控制）";
    }
    if (!holding) return isField ? `控制在 ${remoteName(remote)}（远程）：要操作先收回控制` : `控制在 ${remoteName(remote)}（远程）`;
    if (scope) return remote.scopes.includes(scope) ? null : `申请控制时没有选「${SCOPE_NAMES[scope]}」，这件事要现场来做`;
    return isField ? null : "远程只能做申请过的事（暂停 / 接着跑、回复等待、停止），这件事要现场来做";
  };
  const controlWhyEdit = !known || isField ? null : "远程不能改项目和规则，只能看";
  const why = (scope?: ControlScope, key?: string) => roleWhy(key ?? keyOf(scope), who) ?? controlWhy(scope);
  const whyEdit = roleWhy(P.ProjectEdit, who) ?? controlWhyEdit;
  const whyFor = (key: string) =>
    roleWhy(key, who) ?? (EDIT_KEYS.includes(key) ? controlWhyEdit : ANY_KEYS.includes(key) ? null : controlWhy());

  return {
    state, me, isField, holding,
    canOperate: roleWhy(P.RunOperate, who) == null && (!known || (remote ? holding : isField)),
    can: (scope) => why(scope) == null,
    why,
    canEdit: whyEdit == null,
    whyEdit,
    whyFor,
  };
}

/** 每 ms 毫秒刷新一次的「现在」（倒计时用） */
export function useNow(ms = 1000): number {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    const h = setInterval(() => setNow(Date.now()), ms);
    return () => clearInterval(h);
  }, [ms]);
  return now;
}

/** 按钮上那个小锁（画板 Helm-FlowRemote）：没控制权时跟在按钮名字后面 */
export function Lock({ on, size = 14 }: { on: boolean; size?: number }) {
  if (!on) return null;
  return createElement("span", { className: "ms", "aria-hidden": "true", style: css(`font-size: ${size}px; color: var(--muted); margin-left: 2px`) }, "lock");
}

/** 锁住的按钮加的属性：灰掉 + 鼠标放上去看原因 */
export function locked(why: string | null | undefined): { title?: string; style?: CSSProperties } {
  return why ? { title: tt(why), style: css("opacity: .6") } : {};
}
