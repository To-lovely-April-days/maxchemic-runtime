import { useEffect, useRef, useState, type ReactNode } from "react";
import { api, ApiError } from "../api/rest";
import type { MeDto, SignatureMeaning, SignatureRequest } from "../api/types";
import { css } from "../design/css";
import { t as tt } from "../i18n";
import { Body, ErrLine, Foot, Head, Label, Modal, Note, Radio, TextArea, TextBox, stamp } from "./dialog";
import { ROLE_NAMES, onRefused, refreshMe, useMe } from "./permissions";

/**
 * 签名（画板 Helm-SignStop；加人、改角色、重设、停用的弹出框底下那块也是它）：
 * 签名的人就是登录的人，输签名密码（不是登录密码），选这次签名的意思。
 * 还没设签名密码（409 sign-password-not-set）时，原地换成「先设签名密码」：输登录密码 + 新签名密码两遍，设好马上接着签。
 * 其他错误（签名密码不对、锁住了、没写原因、没权限、没控制权）照 Runtime 给的话显示。
 */

export const MEANINGS: { id: SignatureMeaning; label: string }[] = [
  { id: "Execute", label: "我执行这个操作" },
  { id: "Review", label: "我审核过" },
  { id: "Approve", label: "我批准" },
];
export const MEANING_SHORT: Record<SignatureMeaning, string> = { Execute: "执行", Review: "审核", Approve: "批准" };

/** 签名的人那块：「张工 · 张伟   管理员」 */
export function Signer({ me, short }: { me: MeDto; short?: boolean }) {
  const u = me.user;
  return (
    <div style={css("display: flex; align-items: center; gap: 10px; height: 40px; padding: 0 12px; border-radius: 10px; background: #F7F8FA; font-size: 13px; min-width: 0")}>
      <span style={css("width: 26px; height: 26px; border-radius: 50%; background: #fff; display: inline-flex; align-items: center; justify-content: center; font-weight: 600; font-size: 12px; flex: none")}>{me.displayName.slice(0, 1)}</span>
      <span style={css("white-space: nowrap; overflow: hidden; text-overflow: ellipsis")}>{!short && u.shortName && u.shortName !== u.name ? `${u.shortName} · ${u.name}` : u.name}</span>
      <span style={css("margin-left: auto; font-size: 11.5px; color: var(--muted); white-space: nowrap")}>{tt(ROLE_NAMES[u.role])}</span>
    </div>
  );
}

/** 签名密码框 */
export function SignBox({ value, onChange, autoFocus, onEnter }: { value: string; onChange: (v: string) => void; autoFocus?: boolean; onEnter?: () => void }) {
  return (
    <span onKeyDown={(e) => { if (e.key === "Enter" && onEnter) { e.preventDefault(); onEnter(); } }} style={css("display: block")}>
      <TextBox type="password" value={value} onChange={onChange} label="签名密码" placeholder="签名密码" autoFocus={autoFocus} height={40} autoComplete="off" />
    </span>
  );
}

export function MeaningPick({ value, onChange }: { value: SignatureMeaning; onChange: (m: SignatureMeaning) => void }) {
  return (
    <div role="radiogroup" aria-label={tt("这次签名的意思")} style={css("display: flex; gap: 22px; font-size: 12.5px")}>
      {MEANINGS.map((m) => (
        <Radio key={m.id} on={value === m.id} onPick={() => onChange(m.id)}>{tt(m.label)}</Radio>
      ))}
    </div>
  );
}

/** 「先设签名密码」那一步：登录密码 + 新签名密码两遍 */
function SetupStep({ onDone, onCancel }: { onDone: (sign: string) => void; onCancel: () => void }) {
  const [login, setLogin] = useState("");
  const [a, setA] = useState("");
  const [b, setB] = useState("");
  const [err, setErr] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const mismatch = !!a && !!b && a !== b;
  const ok = !!login && !!a && a === b && !busy;
  const go = async () => {
    if (!ok) return;
    setBusy(true);
    setErr(null);
    try {
      await api.setSignPassword(login, a);
      await refreshMe();
      onDone(a);
    } catch (e) {
      setErr((e as Error).message);
    } finally {
      setBusy(false);
    }
  };
  return (
    <div style={css("margin-top: 14px; padding: 12px 14px 14px; border-radius: 12px; box-shadow: inset 0 0 0 1.5px var(--text)")}
      onKeyDown={(e) => { if (e.key === "Enter") { e.preventDefault(); void go(); } }}>
      <div style={css("display: flex; align-items: center; gap: 8px; font-size: 13.5px; font-weight: 600")}>
        <span className="ms" aria-hidden="true" style={css("font-size: 18px")}>{"key"}</span>
        {tt("先设签名密码")}
      </div>
      <div style={css("font-size: 12px; color: var(--text-2); margin-top: 2px")}>{tt("你还没设签名密码。设一个和登录密码不一样的，以后签名都用它；设好马上接着签。")}</div>
      <Label text="登录密码" note="证明是你本人" />
      <TextBox type="password" value={login} onChange={setLogin} label="登录密码" autoFocus height={40} autoComplete="current-password" />
      <div style={css("display: grid; grid-template-columns: 1fr 1fr; gap: 14px")}>
        <div>
          <Label text="新的签名密码" />
          <TextBox type="password" value={a} onChange={setA} label="新的签名密码" height={40} autoComplete="new-password" />
        </div>
        <div>
          <Label text="再输一遍" />
          <TextBox type="password" value={b} onChange={setB} label="再输一遍新的签名密码" height={40} autoComplete="new-password" bad={mismatch} />
        </div>
      </div>
      <ErrLine text={mismatch ? "两次输的不一样" : err} />
      <div style={css("display: flex; justify-content: flex-end; gap: 10px; margin-top: 12px")}>
        <button type="button" className="btn line" onClick={onCancel}>{tt("先不签了")}</button>
        <button type="button" className="btn primary" style={css(ok ? "background: var(--text)" : "background: var(--text); opacity: .45")} disabled={!ok} onClick={() => void go()}>
          {busy ? tt("正在设…") : tt("设好，接着签")}
        </button>
      </div>
    </div>
  );
}

export type SignState = {
  password: string;
  setPassword: (v: string) => void;
  meaning: SignatureMeaning;
  setMeaning: (m: SignatureMeaning) => void;
  error: string | null;
  setError: (v: string | null) => void;
  busy: boolean;
  /** 正在「先设签名密码」 */
  setup: boolean;
  /**
   * 带上签名做这件事。做成了调 onOk（先设签名密码再接着签成功时也调）；没做成时错误显示在 error 里。
   */
  submit: (fn: (sig: SignatureRequest) => Promise<unknown>, onOk: () => void) => Promise<void>;
  /** 「先设签名密码」那块（setup 时放在签名的位置上） */
  setupView: ReactNode;
};

/** 签名的状态和错误处理（各个弹出框共用） */
export function useSign(defaultMeaning: SignatureMeaning = "Execute"): SignState {
  const [password, setPassword] = useState("");
  const [meaning, setMeaning] = useState<SignatureMeaning>(defaultMeaning);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [setup, setSetup] = useState(false);
  // 设好签名密码以后要接着做的那件事
  const pending = useRef<{ fn: (sig: SignatureRequest) => Promise<unknown>; onOk: () => void } | null>(null);
  const alive = useRef(true);
  useEffect(() => {
    alive.current = true;
    return () => { alive.current = false; };
  }, []);

  const attempt = async (fn: (sig: SignatureRequest) => Promise<unknown>, onOk: () => void, pw: string) => {
    pending.current = { fn, onOk };
    setBusy(true);
    setError(null);
    let ok = false;
    try {
      await fn({ password: pw, meaning });
      ok = true;
    } catch (e) {
      if (alive.current) {
        if (e instanceof ApiError && e.code === "sign-password-not-set") {
          setSetup(true);
        } else {
          setError((e as Error).message || "没做成");
          if (e instanceof ApiError && e.code === "sign-wrong") setPassword("");
          onRefused(e);
        }
      }
    } finally {
      if (alive.current) setBusy(false);
    }
    if (ok) {
      pending.current = null;
      onOk();
    }
  };

  const setupView = setup ? (
    <SetupStep
      onCancel={() => setSetup(false)}
      onDone={(pw) => {
        setSetup(false);
        setPassword(pw);
        const p = pending.current;
        if (p) void attempt(p.fn, p.onOk, pw);
      }} />
  ) : null;

  return {
    password, setPassword, meaning, setMeaning, error, setError, busy, setup, setupView,
    submit: (fn, onOk) => attempt(fn, onOk, password),
  };
}

/** 「签了以后会记下：张伟 · 2026-12-09 14:43:31 · 现场工作站 · 停止整个流程 · 上面写的原因。」时间每秒走 */
export function WillRecord({ me, action, withReason, extra }: { me: MeDto; action: string; withReason?: boolean; extra?: string }) {
  const [now, setNow] = useState(() => new Date());
  useEffect(() => {
    const h = setInterval(() => setNow(new Date()), 1000);
    return () => clearInterval(h);
  }, []);
  return (
    <Note first>
      {tt("签了以后会记下：")}
      <b>{me.user.name}</b>
      {" · "}
      <span className="mono">{stamp(now)}</span>
      {" "}{tt(`· ${me.where} · ${action}${extra ? ` · ${extra}` : ""}${withReason ? " · 上面写的原因" : ""}。`)}
      <br />
      <span style={css("color: var(--muted)")}>{tt("这条记录之后不能改，也不能删。")}</span>
    </Note>
  );
}

/** 签名那块（签名的人 + 签名密码 + 这次签名的意思），setup 时换成「先设签名密码」 */
export function SignFields({ s, me, label = "签名的人", note, onEnter, withMeaning = true, autoFocus }: {
  s: SignState; me: MeDto; label?: string; note?: string; onEnter?: () => void; withMeaning?: boolean; autoFocus?: boolean;
}) {
  if (s.setup) return <>{s.setupView}</>;
  return (
    <>
      <div style={css("display: grid; grid-template-columns: 1fr 1fr; gap: 16px; margin-top: 4px")}>
        <div style={css("min-width: 0")}>
          <Label text={label} note={note} first />
          <Signer me={me} />
        </div>
        <div>
          <Label text="签名密码" note="不是登录密码" first />
          <SignBox value={s.password} onChange={s.setPassword} onEnter={onEnter} autoFocus={autoFocus} />
        </div>
      </div>
      {withMeaning ? (
        <>
          <Label text="这次签名的意思" first />
          <MeaningPick value={s.meaning} onChange={s.setMeaning} />
        </>
      ) : null}
    </>
  );
}

/** 管理账号那几个弹出框底下的「你的签名」：一行，左边是你、右边输签名密码（画板 Helm-UserAdd 等） */
export function SignRow({ s, me, note, onEnter }: { s: SignState; me: MeDto; note?: string; onEnter?: () => void }) {
  if (s.setup) return <>{s.setupView}</>;
  return (
    <>
      <Label text="你的签名" note={note} />
      <div style={css("display: grid; grid-template-columns: 1fr 1fr; gap: 10px; align-items: center; margin-top: 6px")}>
        <Signer me={me} short />
        <SignBox value={s.password} onChange={s.setPassword} onEnter={onEnter} />
      </div>
    </>
  );
}

/**
 * 通用的签名弹出框（停止整个流程、存报警规则……）。
 * reason：要不要写原因（required 时没写不能签）。onSign 里调接口，成功后弹出框自己关。
 */
export function SignDialog({ icon = "draw", title, sub, warn, action, reasonLabel = "为什么", reasonRequired, reasonPlaceholder, confirm, cancel = "取消", danger, footNote, extra, withMeaning = true, meaning = "Execute", onSign, onClose, onDone }: {
  icon?: string; title: string; sub?: ReactNode; warn?: ReactNode; action: string;
  /** 不给就不显示原因框 */
  reasonLabel?: string | null; reasonRequired?: boolean; reasonPlaceholder?: string;
  confirm: string; cancel?: string; danger?: boolean; footNote?: string; extra?: ReactNode; withMeaning?: boolean;
  /** 签名的意思（不让选时用这个） */
  meaning?: SignatureMeaning;
  onSign: (sig: SignatureRequest, reason: string) => Promise<unknown>; onClose: () => void; onDone?: () => void;
}) {
  const me = useMe();
  const s = useSign(meaning);
  const [reason, setReason] = useState("");
  const [tried, setTried] = useState(false);
  const needReason = reasonLabel != null && reasonRequired && !reason.trim();
  const ok = !!s.password && !needReason && !s.busy;
  const go = async () => {
    setTried(true);
    if (!ok) return;
    await s.submit((sig) => onSign(sig, reason.trim()), () => {
      onDone?.();
      onClose();
    });
  };
  if (!me) return null;
  return (
    <Modal label={title} onClose={onClose}>
      <Head icon={icon} title={title} sub={sub} warn={warn} onClose={onClose} />
      <Body>
        {extra}
        {reasonLabel != null ? (
          <>
            <Label text={reasonLabel} note={reasonRequired ? "必填，会写进审计记录" : "会写进审计记录"} first />
            <TextArea value={reason} onChange={setReason} label={reasonLabel} placeholder={reasonPlaceholder} autoFocus />
            {tried && needReason ? <ErrLine text="要写原因" /> : null}
          </>
        ) : null}
        <SignFields s={s} me={me} onEnter={() => void go()} autoFocus={reasonLabel == null} withMeaning={withMeaning} />
        <ErrLine text={s.error} />
      </Body>
      <WillRecord me={me} action={action} withReason={reasonLabel != null} />
      <Foot left={footNote ? tt(footNote) : undefined}>
        <button type="button" className="btn line" onClick={onClose}>{tt(cancel)}</button>
        <button type="button" className="btn primary" disabled={s.busy || s.setup}
          style={css(ok && !s.setup ? (danger ? "background: var(--text)" : "background: var(--text)") : "background: var(--text); opacity: .45")}
          onClick={() => void go()}>
          <span className="ms" aria-hidden="true" style={css("font-size: 18px;")}>{"draw"}</span>
          {s.busy ? tt("正在签…") : tt(confirm)}
        </button>
      </Foot>
    </Modal>
  );
}
