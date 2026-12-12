import { useEffect, useRef, useState, type ReactNode } from "react";
import { api } from "../api/rest";
import { css } from "../design/css";
import { t as tt } from "../i18n";
import { Body, ErrLine, Foot, Head, Label, Modal, TextBox } from "./dialog";
import { clock, when } from "./format";
import { lockScreen } from "./lock";
import { useSettings } from "./settings";
import { P, ROLE_NAMES, can, refreshMe, useMe } from "./permissions";
import { goSettings, go, signOut } from "./router";

/**
 * 顶栏右上角的头像和账号菜单（画板 Helm-UserMenu）：是谁、什么角色、在哪登录的、几点登录的；
 * 锁屏、换一个人（退出这个人回登录页，流程照常跑）、改登录密码、改签名密码、退出登录。
 * 管理员多一个「用户和权限」，工艺员和管理员多一个「审计记录」。
 * 自动锁屏的时间（10 min）现在不能改；画板上的 Win L 快捷键、刷工牌没做。
 */

function Item({ icon, title, sub, onClick, right }: { icon: string; title: string; sub?: string; onClick: () => void; right?: ReactNode }) {
  return (
    <button type="button" role="menuitem" onClick={onClick}
      style={css("display: flex; align-items: center; gap: 12px; width: 100%; padding: 9px 16px; text-align: left; font-size: 13px; color: var(--text)")}>
      <span className="ms line" aria-hidden="true" style={css("font-size: 20px; color: var(--slate);")}>{icon}</span>
      <span style={css("flex: 1")}>
        <span style={css("display: block")}>{tt(title)}</span>
        {sub ? <span style={css("display: block; font-size: 11.5px; color: var(--muted)")}>{tt(sub)}</span> : null}
      </span>
      {right}
    </button>
  );
}

const SEP = <div style={css("height: 1px; background: var(--line-soft); margin: 6px 0")}></div>;

export function UserMenuButton({ running }: { running: boolean }) {
  const me = useMe();
  const [open, setOpen] = useState(false);
  const [dlg, setDlg] = useState<"login" | "sign" | null>(null);
  const ref = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!open) return;
    void refreshMe();
    const down = (e: MouseEvent) => { if (ref.current && !ref.current.contains(e.target as Node)) setOpen(false); };
    const key = (e: KeyboardEvent) => { if (e.key === "Escape") setOpen(false); };
    window.addEventListener("mousedown", down);
    window.addEventListener("keydown", key);
    return () => { window.removeEventListener("mousedown", down); window.removeEventListener("keydown", key); };
  }, [open]);

  const settings = useSettings();
  if (!me) {
    return (
      <span style={css("width: 36px; height: 36px; border-radius: 50%; background: var(--ind-soft); color: var(--ind-deep); display: flex; align-items: center; justify-content: center; font-weight: 600")} title={tt("未登录")}>
        <span className="ms " aria-hidden="true" style={css("font-size: 20px;")}>{"person"}</span>
      </span>
    );
  }
  const u = me.user;
  const role = ROLE_NAMES[u.role];
  const pick = (f: () => void) => () => { setOpen(false); f(); };
  const leave = () => { signOut(); go("login"); };

  return (
    <div ref={ref} style={css("position: relative")}>
      <button type="button" className="mc-avatar" title={`${me.displayName} · ${role}`} aria-label={tt(`${me.displayName}，打开账号菜单`)} aria-haspopup="menu" aria-expanded={open}
        onClick={() => setOpen(!open)}
        style={css(open
          ? "width: 36px; height: 36px; border-radius: 50%; background: var(--text); color: #fff; display: flex; align-items: center; justify-content: center; font-weight: 600; font-size: 14px; box-shadow: 0 0 0 3px #fff, 0 0 0 4.5px var(--text)"
          : "width: 36px; height: 36px; border-radius: 50%; background: var(--text); color: #fff; display: flex; align-items: center; justify-content: center; font-weight: 600; font-size: 14px")}>
        {me.displayName.slice(0, 1)}
      </button>
      {open ? (
        <div role="menu" aria-label={tt("账号")} style={css("position: absolute; right: -6px; top: 46px; width: 340px; background: #fff; border-radius: 16px; box-shadow: 0 0 0 1px var(--line), 0 18px 40px -14px rgba(16,24,40,.28); z-index: 30; padding-bottom: 8px")}>
          <div style={css("display: flex; align-items: center; gap: 12px; padding: 16px 16px 14px; border-bottom: 1px solid var(--line-soft)")}>
            <span style={css("width: 44px; height: 44px; border-radius: 50%; background: var(--text); color: #fff; display: inline-flex; align-items: center; justify-content: center; font-weight: 600; font-size: 17px; flex: none")}>{me.displayName.slice(0, 1)}</span>
            <div style={css("flex: 1; min-width: 0")}>
              <div style={css("font-size: 15px; font-weight: 600")}>{u.shortName && u.shortName !== u.name ? `${u.shortName} · ${u.name}` : u.name}</div>
              <div style={css("font-size: 12px; color: var(--muted)")}>{tt(`${role} · ${me.where} · 工号 ${u.employeeNo}`)}</div>
            </div>
          </div>
          <div style={css("padding: 8px 16px 6px")}>
            <div style={css("display: flex; font-size: 12px; padding: 3px 0")}>
              <span style={css("color: var(--muted)")}>{tt("登录")}</span>
              <span style={css("flex: 1")}></span>
              <span className="mono">{/^(今天|昨天)/.test(when(me.loginAt)) ? when(me.loginAt) : `${when(me.loginAt)} ${clock(me.loginAt)}`}</span>
            </div>
            <div style={css("display: flex; font-size: 12px; padding: 3px 0")}>
              <span style={css("color: var(--muted)")}>{tt("没人动自动锁屏")}</span>
              <span style={css("flex: 1")}></span>
              <span>
                {settings.autoLockMinutes > 0 ? `${settings.autoLockMinutes} min ` : tt("不锁 ")}
                <button type="button" className="link" title={tt("在设置页「通用」里改（管理员）")} style={css("font-size: 12px; color: var(--muted); margin-left: 4px")}
                  onClick={pick(() => goSettings("general"))}>{tt("改")}</button>
              </span>
            </div>
            {!u.signPasswordSet ? (
              <div style={css("display: flex; font-size: 12px; padding: 3px 0")}>
                <span style={css("color: var(--muted)")}>{tt("签名密码")}</span>
                <span style={css("flex: 1")}></span>
                <span style={css("color: #BA7517")}>{tt("还没设")}</span>
              </div>
            ) : null}
          </div>
          {SEP}
          <Item icon="lock" title="锁屏" sub={running ? "流程照常跑，回来输密码解锁" : "回来输密码解锁"} onClick={pick(() => lockScreen(false))} />
          <Item icon="switch_account" title="换一个人" sub="交班用 · 流程不停，之后的操作记在新的人名下" onClick={pick(leave)} />
          {SEP}
          <Item icon="key" title="改登录密码" onClick={pick(() => setDlg("login"))} />
          <Item icon="draw" title={u.signPasswordSet ? "改签名密码" : "设签名密码"} sub="签名时用，和登录密码分开" onClick={pick(() => setDlg("sign"))} />
          {can(P.UserManage, me) || can(P.AuditRead, me) ? (
            <>
              {SEP}
              {can(P.UserManage, me) ? <Item icon="group" title="用户和权限" sub="加人、改角色、重设密码、停用" onClick={pick(() => go("users"))} /> : null}
              {can(P.AuditRead, me) ? <Item icon="fact_check" title="审计记录" sub="谁、什么时候、在哪、做了什么" onClick={pick(() => go("audit"))} /> : null}
            </>
          ) : null}
          {SEP}
          <Item icon="settings" title="设置" sub="语言和时间、数据和备份、设备驱动、关于" onClick={pick(() => goSettings())} />
          {SEP}
          <Item icon="logout" title="退出登录" sub={running ? "流程在跑，退出后照常跑，回到登录页" : "回到登录页"} onClick={pick(leave)} />
        </div>
      ) : null}
      {dlg === "login" ? <ChangeLoginPassword onClose={() => setDlg(null)} /> : null}
      {dlg === "sign" ? <ChangeSignPassword onClose={() => setDlg(null)} set={u.signPasswordSet} /> : null}
    </div>
  );
}

/** 两遍新密码 */
function NewTwice({ a, setA, b, setB, label }: { a: string; setA: (v: string) => void; b: string; setB: (v: string) => void; label: string }) {
  return (
    <div style={css("display: grid; grid-template-columns: 1fr 1fr; gap: 14px")}>
      <div>
        <Label text={label} />
        <TextBox type="password" value={a} onChange={setA} label={label} autoComplete="new-password" height={40} />
      </div>
      <div>
        <Label text="再输一遍" />
        <TextBox type="password" value={b} onChange={setB} label={`再输一遍${label}`} autoComplete="new-password" height={40} bad={!!a && !!b && a !== b} />
      </div>
    </div>
  );
}

function PasswordDialog({ icon, title, sub, oldLabel, newLabel, confirm, onSave, onClose }: {
  icon: string; title: string; sub: string; oldLabel: string; newLabel: string; confirm: string;
  onSave: (old: string, next: string) => Promise<unknown>; onClose: () => void;
}) {
  const [old, setOld] = useState("");
  const [a, setA] = useState("");
  const [b, setB] = useState("");
  const [err, setErr] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [done, setDone] = useState(false);
  const mismatch = !!a && !!b && a !== b;
  const ok = !!old && !!a && a === b && !busy;
  const save = async () => {
    if (!ok) return;
    setBusy(true);
    setErr(null);
    try {
      await onSave(old, a);
      await refreshMe();
      setDone(true);
    } catch (e) {
      setErr((e as Error).message);
    } finally {
      setBusy(false);
    }
  };
  return (
    <Modal label={title} width={560} onClose={onClose}>
      <Head icon={icon} title={title} sub={tt(sub)} onClose={onClose} />
      {done ? (
        <>
          <Body>
            <div style={css("display: flex; align-items: center; gap: 10px; margin-top: 16px; padding: 12px 14px; border-radius: 12px; background: #F7F8FA; font-size: 13px")}>
              <span className="ms" aria-hidden="true" style={css("font-size: 20px; color: #1D9E75")}>{"check_circle"}</span>
              {tt("改好了，下次就用新的。")}
            </div>
          </Body>
          <Foot>
            <button type="button" className="btn primary" style={css("background: var(--text)")} onClick={onClose}>{tt("好")}</button>
          </Foot>
        </>
      ) : (
        <form onSubmit={(e) => { e.preventDefault(); void save(); }}>
          <Body>
            <Label text={oldLabel} first />
            <TextBox type="password" value={old} onChange={setOld} label={oldLabel} autoFocus autoComplete="current-password" height={40} />
            <NewTwice a={a} setA={setA} b={b} setB={setB} label={newLabel} />
            <ErrLine text={mismatch ? "两次输的不一样" : err} />
          </Body>
          <Foot left={tt("会记进审计（不记密码本身）")}>
            <button type="button" className="btn line" onClick={onClose}>{tt("不改了")}</button>
            <button type="submit" className="btn primary" disabled={!ok} style={css(ok ? "background: var(--text)" : "background: var(--text); opacity: .45")}>
              {busy ? tt("正在改…") : tt(confirm)}
            </button>
          </Foot>
        </form>
      )}
    </Modal>
  );
}

function ChangeLoginPassword({ onClose }: { onClose: () => void }) {
  return (
    <PasswordDialog icon="key" title="改登录密码" sub="登录和解锁屏幕用的密码" oldLabel="现在的登录密码" newLabel="新的登录密码" confirm="改密码"
      onSave={(o, n) => api.changePassword(o, n)} onClose={onClose} />
  );
}

function ChangeSignPassword({ onClose, set }: { onClose: () => void; set: boolean }) {
  return (
    <PasswordDialog icon="draw" title={set ? "改签名密码" : "设签名密码"} sub="签名时用（停止流程、改规则、管理账号……），和登录密码分开" oldLabel="登录密码" newLabel="新的签名密码"
      confirm={set ? "改签名密码" : "设签名密码"} onSave={(o, n) => api.setSignPassword(o, n)} onClose={onClose} />
  );
}
