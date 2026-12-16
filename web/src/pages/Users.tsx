import { useCallback, useEffect, useMemo, useState, type ReactNode } from "react";
import { api } from "../api/rest";
import type { AccessPersonDto, PermissionCell, UserDto, UserRole } from "../api/types";
import { css } from "../design/css";
import { t as tt } from "../i18n";
import { when } from "../app/format";
import { stamp } from "../app/dialog";
import { P, ROLES, ROLE_NAMES, can, useMe, usePermissionMatrix } from "../app/permissions";
import { go } from "../app/router";
import { AccessDialog, accessBrief, accessState } from "./users/access";
import { AddUserDialog, DisableDialog, EditUserDialog, EnableDialog, ResetDialog, RoleDialog, fullName } from "./users/dialogs";

/**
 * 用户和权限（画板 Helm-Users）：左边人的列表（搜、按角色、在用的 / 停用的），中间选中的人，右边每种角色能做什么（GET /auth/permissions）。
 * 只有管理员能打开；加人、改角色、重设密码、停用、再启用、改资料都要管理员签名（弹出框底下签）。
 * 画板上没做的：登录和密码规则、改权限表（灰的，「还没做」）、平板 / 手机、刷工牌、签名密码多久换一次（没有这些数据）。
 */

type Status = "active" | "disabled" | "all";

function ago(iso: string | null): string {
  if (!iso) return "还没登录过";
  const ms = Date.now() - new Date(iso).getTime();
  if (ms < 60000) return "刚才";
  if (ms < 3600000) return `${Math.floor(ms / 60000)} min 前`;
  if (ms < 86400000) return `${Math.floor(ms / 3600000)} h 前`;
  if (ms < 2 * 86400000) return "昨天";
  return `${Math.floor(ms / 86400000)} 天前`;
}

function Row({ k, children }: { k: string; children: ReactNode }) {
  return (
    <div style={css("display: flex; align-items: baseline; gap: 10px; padding: 7px 0; border-bottom: 1px solid var(--line-soft); font-size: 12.5px")}>
      <span style={css("color: var(--muted); white-space: nowrap")}>{tt(k)}</span>
      <span style={css("flex: 1")}></span>
      <span style={css("color: var(--text); font-weight: 500; text-align: right")}>{children}</span>
    </div>
  );
}

/** 画板上那种「所有角色 ▾」：字 + 小箭头，下面盖一个看不见的下拉框 */
function Drop<T extends string>({ value, options, onPick, label, strong }: { value: T; options: { id: T; label: string }[]; onPick: (v: T) => void; label: string; strong?: boolean }) {
  const cur = options.find((o) => o.id === value);
  return (
    <label style={css(strong ? "position: relative; display: inline-flex; align-items: center; gap: 2px; color: var(--text); font-weight: 600; cursor: pointer" : "position: relative; display: inline-flex; align-items: center; gap: 2px; color: var(--muted); font-weight: 400; cursor: pointer")}>
      {tt(cur?.label ?? "")}
      <span className="ms" aria-hidden="true" style={css("font-size: 18px; color: var(--muted);")}>{"arrow_drop_down"}</span>
      <select value={value} aria-label={tt(label)} onChange={(e) => onPick(e.target.value as T)}
        style={css("position: absolute; inset: 0; opacity: 0; cursor: pointer; font: inherit")}>
        {options.map((o) => <option key={o.id} value={o.id}>{tt(o.label)}</option>)}
      </select>
    </label>
  );
}

function Cell({ c, on }: { c: PermissionCell; on: boolean }) {
  const color = on ? "#16181D" : "#4B5160";
  if (c === "no") return <span style={css("color: #C9CDD3")}>{"—"}</span>;
  if (c === "yes") return <span className="ms" aria-label={tt("能做")} style={{ ...css("font-size: 18px;"), color }}>{"check"}</span>;
  return (
    <span style={{ ...css("display: inline-flex; align-items: center; gap: 3px; font-size: 11.5px"), color }}>
      <span className="ms" aria-hidden="true" style={css("font-size: 15px;")}>{c === "sign" ? "draw" : "location_on"}</span>
      {tt(c === "sign" ? "签名" : "现场")}
    </span>
  );
}

type Dlg = { kind: "add" } | { kind: "edit" | "reset" | "disable" | "enable" | "access"; user: UserDto } | { kind: "role"; user: UserDto; preset?: UserRole };

export function Users() {
  const me = useMe();
  const matrix = usePermissionMatrix();
  const allowed = me ? can(P.UserManage, me) : false;
  const [users, setUsers] = useState<UserDto[] | null>(null);
  const [err, setErr] = useState<string | null>(null);
  const [q, setQ] = useState("");
  const [role, setRole] = useState<UserRole | "all">("all");
  const [status, setStatus] = useState<Status>("active");
  const [selId, setSelId] = useState<string | null>(null);
  const [dlg, setDlg] = useState<Dlg | null>(null);

  const load = useCallback(() => {
    api.users().then((u) => { setUsers(u); setErr(null); }, (e) => setErr((e as Error).message));
  }, []);
  // 门禁：每个人有几张卡、有没有人脸、同步得怎么样（管理员才取）
  const canAccess = me ? can(P.AccessManage, me) : false;
  const [door, setDoor] = useState<Record<string, AccessPersonDto>>({});
  const loadDoor = useCallback(() => {
    api.accessPeople().then((l) => setDoor(Object.fromEntries(l.map((x) => [x.userId, x]))), () => {});
  }, []);
  useEffect(() => {
    if (!canAccess) return;
    loadDoor();
    window.addEventListener("mc-access", loadDoor);
    return () => window.removeEventListener("mc-access", loadDoor);
  }, [canAccess, loadDoor]);
  useEffect(() => {
    if (!allowed) return;
    load();
    const h = setInterval(load, 15000); // 谁在线会变
    return () => clearInterval(h);
  }, [allowed, load]);

  const shown = useMemo(() => {
    const k = q.trim().toLowerCase();
    return (users ?? [])
      .filter((u) => (status === "all" ? true : status === "active" ? !u.disabled : u.disabled))
      .filter((u) => role === "all" || u.role === role)
      .filter((u) => !k || [u.name, u.shortName ?? "", u.employeeNo, u.department ?? ""].some((x) => x.toLowerCase().includes(k)))
      .sort((a, b) => Number(a.disabled) - Number(b.disabled) || Number(b.online) - Number(a.online) || ROLES.indexOf(b.role) - ROLES.indexOf(a.role) || a.name.localeCompare(b.name, "zh"));
  }, [users, q, role, status]);

  if (!allowed) {
    return (
      <main className="page" style={css("flex: 1 1 auto; min-height: 0")}>
        <section className="card" style={css("flex: 1; display: flex; flex-direction: column; align-items: center; justify-content: center; gap: 12px; text-align: center")}>
          <span className="ms line" aria-hidden="true" style={css("font-size: 40px; color: var(--faint)")}>{"lock"}</span>
          <div style={css("font-size: 16px; font-weight: 600")}>{tt("用户和权限只有管理员能打开")}</div>
          <button type="button" className="btn line" onClick={() => go("projects")}>{tt("回我的项目")}</button>
        </section>
      </main>
    );
  }

  const sel = users?.find((u) => u.id === selId) ?? shown[0] ?? null;
  const online = users?.filter((u) => u.online).length ?? 0;
  const changed = (u: UserDto) => {
    setUsers((us) => (us ? (us.some((x) => x.id === u.id) ? us.map((x) => (x.id === u.id ? u : x)) : [...us, u]) : us));
    setSelId(u.id);
    load();
  };
  const groups: string[] = [];
  for (const r of matrix?.rows ?? []) if (!groups.includes(r.group)) groups.push(r.group);
  const COLS = "display: grid; grid-template-columns: minmax(0, 1fr) repeat(4, 96px)";
  const pron = sel ? sel.shortName || sel.name : "";

  return (
    <main className="page" style={css("flex: 1 1 auto; min-height: 0; position: relative")}>
      <section className="card" style={css("display: flex; align-items: center; gap: 16px; flex: none")}>
        <div style={css("min-width: 0")}>
          <div className="muted" style={css("font-size: 11px")}>{tt("系统")}</div>
          <div style={css("font-size: 20px; font-weight: 700")}>{tt("用户和权限")}</div>
        </div>
        <span className="muted" style={css("font-size: 12px; margin-left: 8px")}>
          {users ? tt(`${users.filter((u) => !u.disabled).length} 人在用 · ${online} 人在线 · 4 种角色`) : tt("正在取…")}
        </span>
        <span style={css("flex: 1")}></span>
        {can(P.AuditRead, me) ? (
          <button type="button" className="link" style={css("color: var(--text); font-size: 12.5px")} onClick={() => go("audit")}>
            <span className="ms" aria-hidden="true" style={css("font-size: 15px;")}>{"fact_check"}</span>
            {tt("审计记录")}
          </button>
        ) : null}
        <button type="button" className="btn line" disabled title={tt("还没做")} style={css("opacity: .45; cursor: default")}>
          <span className="ms" aria-hidden="true" style={css("font-size: 18px;")}>{"policy"}</span>
          {tt("登录和密码规则")}
        </button>
      </section>
      <div className="row" style={css("flex: 1 1 auto; min-height: 0; align-items: stretch")}>
        <section className="card" style={css("width: 380px; flex: none; display: flex; flex-direction: column; min-height: 0")}>
          <div className="pv" style={css("margin-bottom: 6px")}>
            <span className="ms line" aria-hidden="true" style={css("font-size: 18px; color: var(--muted);")}>{"search"}</span>
            <input value={q} onChange={(e) => setQ(e.target.value)} placeholder={tt("搜名字或工号")} aria-label={tt("搜人")} style={css("font-family: inherit; font-weight: 400")} />
          </div>
          <div style={css("display: flex; align-items: center; gap: 18px; padding: 2px 4px 6px; font-size: 12.5px; border-bottom: 1px solid var(--line-soft)")}>
            <Drop label="按角色" value={role} onPick={setRole} strong={role !== "all"}
              options={[{ id: "all" as const, label: "所有角色" }, ...ROLES.map((r) => ({ id: r, label: ROLE_NAMES[r] }))]} />
            <Drop label="在用的还是停用的" value={status} onPick={setStatus} strong
              options={[{ id: "active", label: "在用的" }, { id: "disabled", label: "停用的" }, { id: "all", label: "全部" }]} />
            <span style={css("flex: 1")}></span>
            <span style={css("font-size: 11.5px; color: var(--faint)")}>{tt(`${shown.length} 人`)}</span>
          </div>
          <div style={css("flex: 1 1 auto; min-height: 0; overflow: auto")}>
            {err ? <div className="perr" role="alert" style={css("padding: 10px 4px")}>{err}</div> : null}
            {users && !shown.length ? <div className="muted" style={css("padding: 14px 4px; font-size: 12.5px")}>{tt("没有对得上的人")}</div> : null}
            {shown.map((u) => {
              const on = sel?.id === u.id;
              const sub = u.disabled
                ? `已停用${u.disableReason ? ` · ${u.disableReason}` : ""}`
                : u.online ? `${u.onlineWhere.join("、")} · 在线`
                : u.lastLoginAt ? `${u.lastLoginWhere ?? ""} · ${ago(u.lastLoginAt)}` : "还没登录过";
              return (
                <button type="button" key={u.id} onClick={() => setSelId(u.id)} aria-pressed={on}
                  style={{ ...css(on ? "display: flex; align-items: center; gap: 12px; padding: 10px; border-radius: 12px; background: #F2F3F6; width: 100%; text-align: left" : "display: flex; align-items: center; gap: 12px; padding: 10px; border-radius: 12px; border-bottom: 1px solid var(--line-soft); width: 100%; text-align: left"), opacity: u.disabled ? 0.55 : 1 }}>
                  <span style={css(on ? "position: relative; width: 36px; height: 36px; border-radius: 50%; background: #fff; display: inline-flex; align-items: center; justify-content: center; font-weight: 600; flex: none" : "position: relative; width: 36px; height: 36px; border-radius: 50%; background: var(--track); display: inline-flex; align-items: center; justify-content: center; font-weight: 600; flex: none")}>
                    {(u.shortName || u.name).slice(0, 1)}
                    <span style={{ ...css("position: absolute; right: -1px; bottom: -1px; width: 10px; height: 10px; border-radius: 50%; box-shadow: 0 0 0 2px #fff"), background: u.online ? "#1D9E75" : "#C9CDD3" }}></span>
                  </span>
                  <div style={css("flex: 1; min-width: 0")}>
                    <div style={css("font-size: 13.5px; font-weight: 600; white-space: nowrap; overflow: hidden; text-overflow: ellipsis")}>
                      {fullName(u)}
                      {u.id === me!.user.id ? <span style={css("font-size: 11.5px; color: var(--muted); font-weight: 400")}>{tt(" · 你")}</span> : null}
                    </div>
                    <div style={css("font-size: 11.5px; color: var(--muted); white-space: nowrap; overflow: hidden; text-overflow: ellipsis")}>{tt(sub)}</div>
                  </div>
                  <span style={css(u.disabled ? "font-size: 12.5px; color: var(--muted)" : "font-size: 12.5px; color: var(--text)")}>
                    {tt(ROLE_NAMES[u.role])}
                    {u.roleUntil ? <span className="ms" aria-label={tt("临时的")} title={tt(`临时的，到 ${stamp(u.roleUntil).slice(0, 16)} 改回${ROLE_NAMES[u.revertTo ?? u.role]}`)} style={css("font-size: 14px; color: var(--muted); margin-left: 3px; vertical-align: -2px")}>{"schedule"}</span> : null}
                  </span>
                </button>
              );
            })}
          </div>
          <button type="button" className="btn line" style={css("justify-content: center; margin-top: 10px")} onClick={() => setDlg({ kind: "add" })}>
            <span className="ms" aria-hidden="true" style={css("font-size: 18px;")}>{"person_add"}</span>
            {tt("加一个人")}
          </button>
        </section>

        <section className="card" style={css("width: 330px; flex: none; display: flex; flex-direction: column; min-height: 0; overflow: auto")}>
          {sel ? (
            <>
              <div style={css("display: flex; align-items: center; gap: 12px")}>
                <span style={css("width: 48px; height: 48px; border-radius: 50%; background: var(--track); display: inline-flex; align-items: center; justify-content: center; font-size: 18px; font-weight: 600; flex: none")}>{(sel.shortName || sel.name).slice(0, 1)}</span>
                <div style={css("min-width: 0; flex: 1")}>
                  <div style={css("font-size: 17px; font-weight: 600")}>{fullName(sel)}</div>
                  <div style={css("font-size: 12px; color: var(--muted)")}>{tt([`工号 ${sel.employeeNo}`, sel.department].filter(Boolean).join(" · "))}</div>
                </div>
                <button type="button" title={tt("改资料（名字、部门、在哪能用）")} aria-label={tt("改资料")} onClick={() => setDlg({ kind: "edit", user: sel })}
                  style={css("width: 32px; height: 32px; display: inline-flex; align-items: center; justify-content: center; color: var(--slate)")}>
                  <span className="ms line" aria-hidden="true" style={css("font-size: 20px")}>{"edit"}</span>
                </button>
              </div>
              <div style={css("font-size: 12px; color: var(--text-2); margin: 16px 0 6px")}>{tt("角色")}</div>
              <div className="seg" style={css("font-size: 12px")}>
                {ROLES.map((r) => (
                  <button type="button" key={r} className={sel.role === r ? "on" : ""} disabled={sel.disabled}
                    title={sel.role === r ? undefined : tt(`改成${ROLE_NAMES[r]}（要签名）`)}
                    style={css(sel.role === r ? "background: var(--text); color: #fff; box-shadow: none" : "")}
                    onClick={() => setDlg({ kind: "role", user: sel, preset: r })}>{tt(ROLE_NAMES[r])}</button>
                ))}
              </div>
              <div style={css("font-size: 11.5px; color: var(--faint); margin-top: 6px")}>
                {sel.roleUntil
                  ? tt(`临时的：到 ${stamp(sel.roleUntil).slice(0, 16)} 自动改回${ROLE_NAMES[sel.revertTo ?? sel.role]}。`)
                  : tt(`右边表里黑色那一列就是${ROLE_NAMES[sel.role]}能做的。`)}
              </div>
              <div style={css("font-size: 12px; color: var(--text-2); margin: 16px 0 2px")}>{tt("在哪能用")}</div>
              <Row k="现场工作站">{tt("能用")}</Row>
              <Row k="办公室电脑">{sel.allowRemote ? tt("能用 · 要控制得申请") : <span style={css("color: var(--muted)")}>{tt("不能用")}</span>}</Row>
              <div style={css("font-size: 12px; color: var(--text-2); margin: 16px 0 2px")}>{tt("登录")}</div>
              <Row k="方式">{tt("工号 + 密码")}</Row>
              <Row k="签名密码">{sel.signPasswordSet ? tt("已设") : <span style={css("color: #BA7517")}>{tt("还没设 · 第一次签名时自己设")}</span>}</Row>
              {sel.mustChangePassword ? <Row k="登录密码">{tt("一次性的，登录后要改")}</Row> : null}
              <Row k="上次登录">
                {sel.lastLoginAt ? (
                  <>
                    <span className="mono">{when(sel.lastLoginAt)}</span>
                    {sel.lastLoginWhere ? ` · ${sel.lastLoginWhere}` : ""}
                  </>
                ) : tt("还没登录过")}
              </Row>
              <Row k="现在">{sel.online ? tt(`在线 · ${sel.onlineWhere.join("、")}`) : tt("没登录")}</Row>
              {sel.disabled ? (
                <Row k="停用">{tt(`${sel.disabledAt ? when(sel.disabledAt) : ""}${sel.disabledBy ? ` · ${sel.disabledBy}` : ""}${sel.disableReason ? ` · ${sel.disableReason}` : ""}`)}</Row>
              ) : sel.disableAt ? (
                <Row k="要停用">{tt(`${stamp(sel.disableAt).slice(0, 16)}${sel.disableReason ? ` · ${sel.disableReason}` : ""}`)}</Row>
              ) : null}
              {canAccess ? (
                <>
                  <div style={css("display: flex; align-items: baseline; margin: 16px 0 2px")}>
                    <span style={css("font-size: 12px; color: var(--text-2)")}>{tt("门禁")}</span>
                    <span style={css("flex: 1")}></span>
                    <button type="button" className="link" style={css("color: var(--text); font-size: 12.5px")} onClick={() => setDlg({ kind: "access", user: sel })}>
                      <img src={`${import.meta.env.BASE_URL}access-device.svg`} alt="" aria-hidden="true" style={css("width: 16px; height: 16px; flex: none")} />
                      {tt("卡、人脸、记录…")}
                    </button>
                  </div>
                  <Row k="卡和人脸">{tt(accessBrief(door[sel.id]))}</Row>
                  <Row k="门禁上"><span style={{ color: accessState(door[sel.id]).color }}>{tt(accessState(door[sel.id]).text)}</span></Row>
                </>
              ) : null}
              <span style={css("flex: 1; min-height: 12px")}></span>
              <div style={css("display: flex; align-items: center; gap: 12px; padding-top: 10px; border-top: 1px solid var(--line-soft); font-size: 12.5px")}>
                {can(P.AuditRead, me) ? (
                  <button type="button" className="link" style={css("color: var(--text)")} onClick={() => { location.hash = "#/audit?user=" + encodeURIComponent(sel.id); }}>
                    <span className="ms" aria-hidden="true" style={css("font-size: 15px;")}>{"history"}</span>
                    {tt(`${pron}做过什么`)}
                  </button>
                ) : null}
                <button type="button" className="link" style={css("color: var(--text)")} onClick={() => setDlg({ kind: "reset", user: sel })}>
                  <span className="ms" aria-hidden="true" style={css("font-size: 15px;")}>{"lock_reset"}</span>
                  {tt("重设密码")}
                </button>
                <span style={css("flex: 1")}></span>
                {sel.disabled || sel.disableAt ? (
                  <button type="button" className="link" style={css("color: var(--text)")} onClick={() => setDlg({ kind: "enable", user: sel })}>
                    <span className="ms" aria-hidden="true" style={css("font-size: 15px;")}>{"person_check"}</span>
                    {tt(sel.disabled ? "再启用" : "不停用了")}
                  </button>
                ) : (
                  <button type="button" className="link" style={css(sel.id === me!.user.id ? "color: var(--faint); cursor: default" : "color: var(--red)")} disabled={sel.id === me!.user.id}
                    title={sel.id === me!.user.id ? tt("不能停用自己") : undefined} onClick={() => setDlg({ kind: "disable", user: sel })}>
                    <span className="ms" aria-hidden="true" style={css("font-size: 15px;")}>{"person_off"}</span>
                    {tt("停用")}
                  </button>
                )}
              </div>
            </>
          ) : (
            <div className="muted" style={css("font-size: 12.5px")}>{users ? tt("左边选一个人") : tt("正在取…")}</div>
          )}
        </section>

        <section className="card" style={css("flex: 1; min-width: 0; display: flex; flex-direction: column; min-height: 0")}>
          <div style={css("display: flex; align-items: baseline; gap: 10px; margin-bottom: 6px")}>
            <h3 style={css("margin: 0")}>{tt("每种角色能做什么")}</h3>
            <span className="muted" style={css("font-size: 12px")}>{tt("Runtime 按这张表拦")}</span>
            <span style={css("flex: 1")}></span>
            <button type="button" className="link" disabled title={tt("还没做")} style={css("color: var(--text); font-size: 12.5px; opacity: .45; cursor: default")}>
              <span className="ms" aria-hidden="true" style={css("font-size: 15px;")}>{"edit"}</span>
              {tt("改")}
            </button>
          </div>
          <div style={css(COLS + "; align-items: stretch; height: 40px; border-bottom: 1px solid var(--line)")}>
            <span></span>
            {ROLES.map((r) => (
              <span key={r} style={css(sel?.role === r
                ? "display: flex; align-items: center; justify-content: center; font-size: 12.5px; font-weight: 700; background: #F2F3F6; border-radius: 10px 10px 0 0; color: var(--text);"
                : "display: flex; align-items: center; justify-content: center; font-size: 12.5px; font-weight: 500; color: var(--muted);")}>{tt(matrix?.roleNames[r] ?? ROLE_NAMES[r])}</span>
            ))}
          </div>
          <div style={css("flex: 1 1 auto; min-height: 0; overflow: auto")}>
            {!matrix ? <div className="muted" style={css("padding: 12px 0; font-size: 12.5px")}>{tt("正在取权限表…")}</div> : null}
            {groups.map((g) => (
              <div key={g}>
                <div style={css(COLS + "; height: 24px; align-items: end")}>
                  <span style={css("font-size: 11.5px; color: var(--muted); padding-bottom: 4px")}>{tt(g)}</span>
                  {ROLES.map((r) => <span key={r} style={css(sel?.role === r ? "background: #F2F3F6; height: 100%;" : "")}></span>)}
                </div>
                {matrix!.rows.filter((x) => x.group === g).map((x) => (
                  <div key={x.key} style={css(COLS + "; min-height: 28px; border-bottom: 1px solid var(--line-soft); font-size: 12.5px")}>
                    <span style={css("display: flex; align-items: center; padding: 4px 8px 4px 0")}>{tt(x.action)}</span>
                    {ROLES.map((r) => (
                      <span key={r} style={css(sel?.role === r ? "display: flex; justify-content: center; align-items: center; height: 100%; background: #F2F3F6;" : "display: flex; justify-content: center; align-items: center; height: 100%; ")}>
                        <Cell c={x.cells[r]} on={sel?.role === r} />
                      </span>
                    ))}
                  </div>
                ))}
              </div>
            ))}
          </div>
          <div style={css("display: flex; align-items: center; gap: 18px; padding-top: 10px; border-top: 1px solid var(--line-soft); font-size: 11.5px; color: var(--muted); flex-wrap: wrap")}>
            <span style={css("display: inline-flex; align-items: center; gap: 4px")}>
              <span className="ms" aria-hidden="true" style={css("font-size: 15px; color: #16181D;")}>{"check"}</span>
              {tt("能做")}
            </span>
            <span style={css("display: inline-flex; align-items: center; gap: 4px")}>
              <span className="ms" aria-hidden="true" style={css("font-size: 15px; color: #16181D;")}>{"draw"}</span>
              {tt("签名：做之前再输一次签名密码，记进审计")}
            </span>
            <span style={css("display: inline-flex; align-items: center; gap: 4px")}>
              <span className="ms" aria-hidden="true" style={css("font-size: 15px; color: #16181D;")}>{"location_on"}</span>
              {tt("现场：在现场工作站做，远程要先申请控制")}
            </span>
          </div>
        </section>
      </div>

      {dlg?.kind === "add" ? <AddUserDialog onClose={() => setDlg(null)} onChanged={changed} /> : null}
      {dlg?.kind === "edit" ? <EditUserDialog user={dlg.user} onClose={() => setDlg(null)} onChanged={changed} /> : null}
      {dlg?.kind === "role" ? <RoleDialog user={dlg.user} matrix={matrix} preset={dlg.preset} onClose={() => setDlg(null)} onChanged={changed} /> : null}
      {dlg?.kind === "reset" ? <ResetDialog user={dlg.user} onClose={() => setDlg(null)} onChanged={changed} /> : null}
      {dlg?.kind === "disable" ? <DisableDialog user={dlg.user} onClose={() => setDlg(null)} onChanged={changed} /> : null}
      {dlg?.kind === "access" ? <AccessDialog user={dlg.user} onClose={() => { setDlg(null); loadDoor(); }} onChanged={(x) => setDoor((d) => ({ ...d, [x.userId]: x }))} /> : null}
      {dlg?.kind === "enable" ? <EnableDialog user={dlg.user} onClose={() => setDlg(null)} onChanged={changed} /> : null}
    </main>
  );
}
