import { inShell, nativeControls } from "../app/shell";
import { useEffect, useState, type ReactNode } from "react";
import { css } from "../design/css";
import { t as tt } from "../i18n";
import { api, ApiError } from "../api/rest";
import type { AuthStatusDto } from "../api/types";
import { go } from "../app/router";
import { endedReason } from "../app/lock";

/**
 * 登录（设计稿 Helm-Login）：工号 + 密码，Runtime 核对（架构 4.10）。
 * - 用一次性密码登录的：先设一个自己的新密码（两遍），才进得去。
 * - 第一次用（一个账号都没有）：只能在现场工作站上建第一个管理员（姓名、称呼、工号、部门、密码两遍），建好直接登录。
 *   远程打开时只说「先在现场工作站建第一个管理员」。这一步没有画板，照登录卡片的样子摆。
 * 设计稿上还没做的：记住我、刷工牌、切换语言、使用说明、联系管理员（灰的，鼠标放上去写「还没做」）；
 * 忘了密码只能找管理员重设；窗口的最小化 / 关闭在网页里没有，去掉了。
 */

type Mode = "login" | "change" | "setup";

const INPUT = "flex: 1; min-width: 0; height: 100%; border: 0; outline: 0; background: transparent; font: inherit; font-size: 14.5px; color: #16181D";

/** 画板上的输入行：小标题 + 图标 + 一条下划线（正在输的那行线变黑变粗） */
function LineField({ label, icon, value, onChange, type = "text", autoFocus, autoComplete, eye, top = 18 }: {
  label: string; icon: string; value: string; onChange: (v: string) => void; type?: string; autoFocus?: boolean; autoComplete?: string; eye?: boolean; top?: number;
}) {
  const [focus, setFocus] = useState(false);
  const [show, setShow] = useState(false);
  const pw = type === "password";
  return (
    <label style={{ ...css("display: block"), marginTop: top }}>
      <div style={css("font-size: 11.5px; color: #6B7280; padding-left: 32px")}>{tt(label)}</div>
      <div style={css(focus ? "display: flex; align-items: center; gap: 12px; height: 36px; border-bottom: 1.5px solid #16181D" : "display: flex; align-items: center; gap: 12px; height: 36px; border-bottom: 1px solid #DADDE3")}>
        <span className="ms" aria-hidden="true" style={css(focus ? "font-size: 20px; color: #16181D;" : "font-size: 20px; color: #6B7280;")}>{icon}</span>
        <input autoFocus={autoFocus} type={pw && !show ? "password" : "text"} value={value} autoComplete={autoComplete}
          onChange={(e) => onChange(e.target.value)} onFocus={() => setFocus(true)} onBlur={() => setFocus(false)}
          style={css(pw && !show && value ? INPUT + "; letter-spacing: 3px" : INPUT)} />
        {pw && eye ? (
          <button type="button" onClick={() => setShow(!show)} title={show ? tt("藏起密码") : tt("显示密码")} aria-label={show ? tt("藏起密码") : tt("显示密码")}>
            <span className="ms" aria-hidden="true" style={css("font-size: 20px; color: #6B7280;")}>{show ? "visibility_off" : "visibility"}</span>
          </button>
        ) : null}
      </div>
    </label>
  );
}

function Submit({ ok, busy, children }: { ok: boolean; busy: boolean; children: ReactNode }) {
  return (
    <button type="submit" disabled={!ok || busy}
      style={css(ok && !busy
        ? "width: 100%; height: 44px; margin-top: 24px; border-radius: 99px; background: #16181D; color: #fff; font-size: 14.5px; font-weight: 600; display: flex; align-items: center; justify-content: center; gap: 8px"
        : "width: 100%; height: 44px; margin-top: 24px; border-radius: 99px; background: #16181D; color: #fff; font-size: 14.5px; font-weight: 600; display: flex; align-items: center; justify-content: center; gap: 8px; opacity: .4")}>
      {children}
      <span className="ms" aria-hidden="true" style={css("font-size: 18px; color: #fff;")}>{"arrow_forward"}</span>
    </button>
  );
}

/** 按钮下面那一行：平时是说明，出错时是红字 */
function Hint({ error, icon, children }: { error?: string | null; icon: string; children: ReactNode }) {
  return (
    <div role={error ? "alert" : undefined} style={css(error
      ? "display: flex; align-items: flex-start; justify-content: center; gap: 6px; margin-top: 14px; font-size: 12px; color: #C42626; line-height: 1.5; text-align: center"
      : "display: flex; align-items: flex-start; justify-content: center; gap: 6px; margin-top: 14px; font-size: 12px; color: #6B7280; line-height: 1.5; text-align: center")}>
      <span className={error ? "ms" : "ms line"} aria-hidden="true" style={css("font-size: 17px; flex: none")}>{error ? "error" : icon}</span>
      <span>{error ?? children}</span>
    </div>
  );
}

export function Login() {
  const [status, setStatus] = useState<AuthStatusDto | null>(null);
  const [version, setVersion] = useState<string | null>(null);
  const [offline, setOffline] = useState(false);
  const [mode, setMode] = useState<Mode>("login");
  const [no, setNo] = useState("");
  const [password, setPassword] = useState("");
  const [p1, setP1] = useState("");
  const [p2, setP2] = useState("");
  const [oneTime, setOneTime] = useState("");
  const [name, setName] = useState("");
  const [short, setShort] = useState("");
  const [dept, setDept] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  // 上次为什么被退出（停用、密码被重设、登录过期……），只说一次
  const [ended] = useState(() => endedReason(true));

  useEffect(() => {
    api.status().then((s) => setVersion(s.version), () => setOffline(true));
    api.authStatus().then((s) => {
      setStatus(s);
      if (s.needsSetup) setMode("setup");
    }, () => setOffline(true));
  }, []);

  const min = status?.minPasswordLength ?? 0;
  const short2 = (p: string) => (min && p.length < min ? `密码至少 ${min} 位` : null);
  const mismatch = p1 && p2 && p1 !== p2 ? "两次输的不一样" : null;
  const newPwProblem = mismatch ?? (p1 ? short2(p1) : null);

  const run = async (f: () => Promise<void>) => {
    setBusy(true);
    setError(null);
    try {
      await f();
    } catch (e) {
      setError(e instanceof ApiError && e.status === 0 ? "连不上 Runtime" : (e as Error).message);
    } finally {
      setBusy(false);
    }
  };

  // 大屏窗口登录以后留在大屏上
  const done = () => { if (!location.hash.startsWith("#/screen")) go("projects"); };

  const submitLogin = () => run(async () => {
    const r = await api.login(no.trim(), password);
    if (r.mustChangePassword) {
      setOneTime(password);
      setPassword("");
      setP1("");
      setP2("");
      setMode("change");
      return;
    }
    done();
  });

  const submitChange = () => run(async () => {
    await api.changePassword(oneTime, p1);
    await api.me();
    done();
  });

  const submitSetup = () => run(async () => {
    await api.setup({ name: name.trim(), shortName: short.trim() || null, employeeNo: no.trim(), department: dept.trim() || null, password: p1 });
    done();
  });

  const remoteSetup = status?.needsSetup && !status.isField;
  const wide = mode === "setup" && !remoteSetup;

  let body: ReactNode;
  if (mode === "setup" && remoteSetup) {
    body = (
      <>
        <div style={css("text-align: center; font-size: 15px; font-weight: 600; margin-top: 28px")}>{tt("还没有账号")}</div>
        <Hint icon="info">{tt("先在现场工作站（Runtime 这台电脑）上建第一个管理员，然后才能在这里登录。")}</Hint>
      </>
    );
  } else if (mode === "setup") {
    const ok = !!name.trim() && !!no.trim() && !!p1 && !newPwProblem && p1 === p2;
    body = (
      <form onSubmit={(e) => { e.preventDefault(); if (ok) void submitSetup(); }}>
        <div style={css("text-align: center; font-size: 13px; color: #6B7280; margin-top: 6px")}>{tt("第一次用：先建一个管理员（以后用它加别的人）")}</div>
        <div style={css("display: grid; grid-template-columns: 1fr 1fr; column-gap: 28px")}>
          <LineField label="姓名" icon="person" value={name} onChange={setName} autoFocus autoComplete="name" />
          <LineField label="称呼（可不填，比如 张工）" icon="badge" value={short} onChange={setShort} />
          <LineField label="工号（登录用）" icon="tag" value={no} onChange={setNo} autoComplete="username" />
          <LineField label="部门（可不填）" icon="apartment" value={dept} onChange={setDept} />
          <LineField label={min ? `密码（至少 ${min} 位）` : "密码"} icon="lock" type="password" value={p1} onChange={setP1} autoComplete="new-password" eye />
          <LineField label="再输一遍" icon="lock" type="password" value={p2} onChange={setP2} autoComplete="new-password" />
        </div>
        <div style={css("width: 340px; margin: 0 auto")}>
          <Submit ok={ok} busy={busy}>{busy ? tt("正在建…") : tt("建好并登录")}</Submit>
          <Hint icon="info" error={error ?? (p2 ? newPwProblem : null)}>{tt("建好后这个账号是管理员，只能在现场工作站登录；要在办公室电脑上用，进去后在「用户和权限」里开通。")}</Hint>
        </div>
      </form>
    );
  } else if (mode === "change") {
    const ok = !!p1 && !newPwProblem && p1 === p2;
    body = (
      <form onSubmit={(e) => { e.preventDefault(); if (ok) void submitChange(); }}>
        <div style={css("text-align: center; font-size: 13px; color: #6B7280; margin-top: 6px")}>{tt(`工号 ${no.trim()} · 刚才用的是一次性密码，先设一个自己的`)}</div>
        <LineField label={min ? `新密码（至少 ${min} 位）` : "新密码"} icon="lock" type="password" value={p1} onChange={setP1} autoFocus autoComplete="new-password" eye />
        <LineField label="再输一遍" icon="lock" type="password" value={p2} onChange={setP2} autoComplete="new-password" />
        <Submit ok={ok} busy={busy}>{busy ? tt("正在改…") : tt("改密码并登录")}</Submit>
        <Hint icon="info" error={error ?? (p2 ? newPwProblem : null)}>{tt("一次性密码只能用这一次，改好以后用新密码登录")}</Hint>
      </form>
    );
  } else {
    const ok = !!no.trim() && !!password;
    body = (
      <form onSubmit={(e) => { e.preventDefault(); if (ok) void submitLogin(); }}>
        <LineField label="工号" icon="person" value={no} onChange={setNo} autoFocus autoComplete="username" />
        <LineField label="密码" icon="lock" type="password" value={password} onChange={setPassword} autoComplete="current-password" eye />
        <div style={css("display: flex; align-items: center; margin-top: 16px; font-size: 12.5px; color: #6B7280")}>
          <span title={tt("还没做")} style={css("display: inline-flex; align-items: center; opacity: .45; cursor: default")}>
            <span style={css("width: 16px; height: 16px; border-radius: 4px; box-shadow: inset 0 0 0 1.5px #DADDE3; margin-right: 8px")}></span>
            {tt("记住我")}
          </span>
          <span style={css("flex: 1")}></span>
          <span style={css("font-size: 12.5px; color: #6B7280")}>{tt("忘了密码：找管理员重设")}</span>
        </div>
        <Submit ok={ok} busy={busy}>{busy ? tt("正在登录…") : tt("登录")}</Submit>
        <Hint icon="info" error={error ?? (offline ? "连不上 Runtime" : null)}>
          {ended ? tt(`你被退出了：${ended}`) : tt("用工号和密码登录 · 刷工牌登录还没做")}
        </Hint>
      </form>
    );
  }

  return (
    <div style={css(inShell ? "min-height: 100vh; display: flex; background: #FFFFFF" : "min-height: 100vh; display: flex; align-items: center; justify-content: center; background: var(--bg); padding: 24px")}>
      <div style={{ ...css("position: relative; width: 960px; max-width: 100%; overflow: hidden; background: #FFFFFF; color: #16181D; border-radius: 14px; box-shadow: 0 0 0 1px #E2E4E9; font-family: Poppins, 'Noto Sans SC', system-ui, sans-serif; font-size: 13px; line-height: 1.45; font-variant-numeric: tabular-nums; display: flex; flex-direction: column"), minHeight: 600, ...(inShell ? { width: "100%", minHeight: "100vh", borderRadius: 0, boxShadow: "none" } : {}) }}>
        <img src="/design/robot-arm.jpg" alt="" aria-hidden="true" style={css("position: absolute; right: -40px; top: -10px; height: 640px; filter: grayscale(1); mix-blend-mode: multiply; opacity: .09; pointer-events: none")} />
        <div style={css("position: relative; flex: 1; display: flex; flex-direction: column; align-items: center; justify-content: center; padding: 40px 0")}>
          <div style={{ width: wide ? 560 : 340 }}>
            <div style={css("display: flex; align-items: center; justify-content: center; gap: 14px")}>
              <img src="/design/logo-htlab.svg" alt="HTLAB" style={css("height: 34px")} />
              <span style={css("width: 1px; height: 22px; background: #DADDE3")}></span>
              <span style={css("font-family: Poppins, sans-serif; font-size: 15px; font-weight: 600; letter-spacing: .2em; color: #16181D")}>{"AEVUM LABYREX"}</span>
            </div>
            <div style={css("text-align: center; font-size: 19px; font-weight: 600; color: #16181D; margin-top: 22px")}>
              {mode === "change" ? tt("先设一个自己的密码") : mode === "setup" ? tt("建第一个管理员") : tt("智能流程控制系统")}
            </div>
            {body}
          </div>
        </div>
        <div style={css("position: relative; flex: none; height: 52px; background: #F7F8FA; border-top: 1px solid #E2E4E9; display: flex; align-items: center; padding: 0 24px; font-size: 12px; color: #6B7280")}>
          {`© 2026 AEVUM LABYREX ${tt("版本")} ${version ?? "—"}`}
          {status ? <span style={css("margin-left: 14px")}>{status.isField ? status.station : tt(`${status.station} · 你在远程`)}</span> : null}
          <span style={css("flex: 1")}></span>
          {mode === "change" ? (
            <button type="button" style={css("font-size: 12px; color: #6B7280; text-decoration: underline; text-underline-offset: 3px")}
              onClick={() => { void api.logout().catch(() => {}); setMode("login"); setError(null); setPassword(""); }}>{tt("换一个人登录")}</button>
          ) : (
            <>
              <button type="button" disabled title={tt("还没做")} style={css("font-size: 12px; color: #6B7280; text-decoration: underline; text-underline-offset: 3px; opacity: .45; cursor: default")}>{tt("使用说明")}</button>
              <button type="button" disabled title={tt("还没做")} style={css("font-size: 12px; color: #6B7280; text-decoration: underline; text-underline-offset: 3px; margin-left: 22px; opacity: .45; cursor: default")}>{tt("联系管理员")}</button>
            </>
          )}
        </div>
        <div style={{ ...css("position: absolute; right: 10px; top: 10px; display: flex; gap: 2px; align-items: center; z-index: 2"), ...(inShell ? { right: nativeControls ? 16 : 104, top: 8, zIndex: 91 } : {}) }}>
          <button type="button" disabled title={tt("切换语言（还没做）")} aria-label={tt("切换语言，现在是中文")} style={css("height: 28px; padding: 0 8px 0 10px; border-radius: 8px; display: inline-flex; align-items: center; gap: 5px; color: #6B7280; font-size: 12.5px; box-shadow: inset 0 0 0 1px #DADDE3; opacity: .45; cursor: default")}>
            <span className="ms line" aria-hidden="true" style={css("font-size: 16px;")}>{"translate"}</span>
            {tt("中文")}
            <span className="ms" aria-hidden="true" style={css("font-size: 16px;")}>{"expand_more"}</span>
          </button>
        </div>
      </div>
    </div>
  );
}
