import { useEffect, useRef, useState, useSyncExternalStore, type ReactNode } from "react";
import type { ControlChangeDto, ControlRequestDto, ControlScope, RemoteControlDto } from "../api/types";
import { api, terminalId } from "../api/rest";
import { useLive, useShownRun } from "../api/live";
import { clock, duration } from "./format";
import type { Route } from "./router";
import { P } from "./permissions";
import { ALL_SCOPES, SCOPE_NAMES, minutesText, remoteName, scopesText, useControl, useNow } from "./control";
import { css } from "../design/css";
import { t as tt } from "../i18n";

/**
 * 控制权的卡片，任何页面都会出现（App 里挨着报警铃铛）。
 * 现场：远程发来的申请（画板 Helm-CtrlGrant / Helm-CtrlDeny），远程交回或断线时一句安静的提示。
 * 远程：申请控制的弹出框（Helm-CtrlAsk，由「申请控制」按钮打开）、等现场回应（Helm-CtrlWait）、
 * 现场没同意 / 没回应 / 收回了 / 断线交回（Helm-CtrlDenied / CtrlTimeout / CtrlTaken / CtrlLost），每次变化只弹一次，点掉就不再出现。
 */

// ---- 申请框开着没有（流程运行页的「申请控制」按钮打开，别的提示里的「再申请」也打开它） ----
let askOpen = false;
const askListeners = new Set<() => void>();
function setAsk(v: boolean) {
  askOpen = v;
  askListeners.forEach((l) => l());
}
export function openAskControl() { setAsk(true); }
export function closeAskControl() { setAsk(false); }
export function useAskOpen(): boolean {
  return useSyncExternalStore((l) => { askListeners.add(l); return () => askListeners.delete(l); }, () => askOpen);
}

// ---- 哪些变化已经看过了（按发生时间认，刷新页面也不再弹） ----
const SEEN_KEY = "mc.ctrl.seen";
function seenAt(): string | null {
  try { return sessionStorage.getItem(SEEN_KEY); } catch { return null; }
}
function markSeen(at: string) {
  try { sessionStorage.setItem(SEEN_KEY, at); } catch { /* 存不下就只在这一页有效 */ }
}
/** 太久以前的变化不再弹（比如昨天的「没同意」） */
const FRESH_MS = 30 * 60 * 1000;

const CARD = "position: fixed; right: 24px; width: 400px; padding: 16px 18px 14px; background: #fff; border-radius: 16px; box-shadow: 0 16px 40px -12px rgba(16,24,40,0.28), 0 0 0 1px rgba(16,24,40,0.06); z-index: 20";
const TOP = "top: 168px";
const BOTTOM = "bottom: 84px";
const ROW = "display: flex; align-items: baseline; gap: 10px; padding: 7px 0; border-bottom: 1px solid var(--line-soft); font-size: 12.5px";
const NOTE = "font-size: 11.5px; color: var(--faint); margin-top: 10px; line-height: 1.5";
const QUOTE = "margin-top: 10px; padding: 10px 12px; border-radius: 10px; background: #F7F8FA; font-size: 12.5px; line-height: 1.5; color: var(--text-2); overflow-wrap: anywhere";

function Row({ name, children }: { name: string; children: ReactNode }) {
  return (
    <div style={css(ROW)}>
      <span style={css("color: var(--muted); white-space: nowrap")}>{tt(name)}</span>
      <span style={css("flex: 1")}></span>
      <span style={css("color: var(--text); font-weight: 500; text-align: right")}>{children}</span>
    </div>
  );
}

function Head({ icon, bg, title, sub, right }: { icon: ReactNode; bg: string; title: string; sub: string; right?: ReactNode }) {
  return (
    <div style={css("display: flex; align-items: center; gap: 12px")}>
      <span style={css(`width: 38px; height: 38px; border-radius: 50%; background: ${bg}; display: inline-flex; align-items: center; justify-content: center; flex: none; font-size: 15px; font-weight: 600`)}>{icon}</span>
      <div style={css("flex: 1; min-width: 0")}>
        <div style={css("font-size: 15px; font-weight: 600")}>{title}</div>
        <div style={css("font-size: 12px; color: var(--muted)")}>{sub}</div>
      </div>
      {right}
    </div>
  );
}

function Icon({ name }: { name: string }) {
  return <span className="ms" aria-hidden="true" style={css("font-size: 20px; color: #fff;")}>{name}</span>;
}

function Err({ text }: { text: string | null }) {
  return text ? <div role="alert" style={css("font-size: 12px; color: var(--red); margin-top: 8px")}>{text}</div> : null;
}

/** 还剩几秒：不超过申请时给的总时长（浏览器和 Runtime 的钟可能差几秒） */
export function secsLeft(iso: string, now: number, fromIso?: string): number {
  const left = Math.max(0, Math.ceil((new Date(iso).getTime() - now) / 1000));
  if (!fromIso) return left;
  return Math.min(left, Math.round((new Date(iso).getTime() - new Date(fromIso).getTime()) / 1000));
}

function reqLine(r: { scopes: ControlScope[]; minutes: number | null; untilRunEnds: boolean }): string {
  return `${scopesText(r.scopes)} · ${minutesText(r.minutes, r.untilRunEnds)}`;
}

export function ControlCard({ route }: { route: Route }) {
  const { state, me, isField } = useControl();
  const connection = useLive((s) => s.connection);
  const run = useShownRun();
  const open = useAskOpen();
  const now = useNow(1000);
  const mine = me?.terminalId ?? terminalId();

  // 自己拿着控制时记下来（被收回 / 断线后提示里要用开始的时间）
  const held = useRef<RemoteControlDto | null>(null);
  if (state?.remote && state.remote.terminalId === mine) held.current = state.remote;

  const [seen, setSeen] = useState<string | null>(seenAt);
  const dismiss = (at: string) => { markSeen(at); setSeen(at); };

  // 拿到控制、或者现场那边已经不在等了：申请框收起来
  const holding = !!state?.remote && state.remote.terminalId === mine;
  const pendingMine = state?.request?.status === "Pending" && state.request.terminalId === mine ? state.request : null;
  useEffect(() => { if (holding || pendingMine || isField) closeAskControl(); }, [holding, pendingMine, isField]);

  if (route === "login" || !state || !me) return null;

  // ================= 现场 =================
  if (isField) {
    const req = state.request?.status === "Pending" ? state.request : null;
    if (req) return <GrantCard key={req.id} req={req} now={now} />;
    const c = state.lastChange;
    if (c && (c.kind === "Released" || c.kind === "Lost" || c.kind === "Expired") && c.at !== seen && Date.now() - new Date(c.at).getTime() < FRESH_MS)
      return <FieldNote change={c} onClose={() => dismiss(c.at)} />;
    return null;
  }

  // ================= 远程 =================
  if (open && !holding && !pendingMine)
    return <AskCard fieldUser={state.fieldUser} runActive={!!run && !["Completed", "Stopped", "Error"].includes(run.state)} remoteAllowed={state.remoteAllowed} />;
  if (pendingMine) return <WaitCard req={pendingMine} fieldUser={state.fieldUser} now={now} />;
  if (connection !== "online" && held.current && holding) return <LostNow since={now} />;

  const c = state.lastChange;
  if (!holding && c && c.terminalId === mine && c.at !== seen && Date.now() - new Date(c.at).getTime() < FRESH_MS
    && (c.kind === "Denied" || c.kind === "TimedOut" || c.kind === "TakenBack" || c.kind === "Lost" || c.kind === "Expired")) {
    const close = () => dismiss(c.at);
    const again = () => { close(); openAskControl(); };
    const req = state.request && state.request.terminalId === mine ? state.request : null;
    return <RemoteNotice change={c} req={req} held={held.current} fieldUser={state.fieldUser} onClose={close} onAgain={state.remoteAllowed ? again : null} />;
  }
  return null;
}

// ---------------- 现场：有人申请控制 ----------------

const DENY_PICKS = ["我在现场看着", "现在不方便", "快做完了，等一下", "先打电话给我"];

function GrantCard({ req, now }: { req: ControlRequestDto; now: number }) {
  const whyAnswer = useControl().whyFor(P.ControlAnswer); // 只能看的账号不能同意 / 不同意
  const [stage, setStage] = useState<"ask" | "deny" | "stop">("ask");
  const [reason, setReason] = useState("");
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const left = secsLeft(req.deadline, now, req.requestedAt);
  const who = remoteName(req);
  const avatar = (req.user || "远").slice(0, 1);
  const until = req.untilRunEnds || req.minutes == null ? null : clock(new Date(now + req.minutes * 60000).toISOString());

  const go = async (f: () => Promise<unknown>) => {
    setBusy(true);
    setErr(null);
    try { await f(); } catch (e) { setErr((e as Error).message); setBusy(false); }
  };
  const grant = () => void go(() => api.grantControl(req.id));
  const deny = (r: string) => void go(() => api.denyControl(req.id, r));
  const count = <span className="mono" style={css("font-size: 12px; color: var(--muted)")}>{`${left} s`}</span>;

  if (stage === "deny") {
    return (
      <div role="dialog" aria-label={tt("不同意控制申请")} style={css(`${CARD}; ${BOTTOM}; width: 420px`)}>
        <Head icon={avatar} bg="var(--track)" title={`不同意 ${who} 的申请`} sub={reqLine(req)} right={count} />
        <div style={css("font-size: 12px; color: var(--text-2); margin: 14px 0 8px")}>
          {tt("为什么？")}
          <span style={css("color: var(--faint)")}>{tt(`· 会发给${who}，可以不写`)}</span>
        </div>
        <div style={css("display: flex; flex-wrap: wrap; gap: 4px 18px")}>
          {DENY_PICKS.map((p) => (
            <button key={p} type="button" onClick={() => setReason(p)}
              style={css(reason === p ? "display: inline-flex; align-items: center; gap: 3px; font-size: 12.5px; padding: 2px 0; color: var(--text); font-weight: 600;" : "display: inline-flex; align-items: center; gap: 3px; font-size: 12.5px; padding: 2px 0; color: var(--muted);")}>
              {reason === p ? <span className="ms" aria-hidden="true" style={css("font-size: 15px; color: var(--text);")}>{"check"}</span> : null}
              {tt(p)}
            </button>
          ))}
        </div>
        <textarea value={reason} onChange={(e) => setReason(e.target.value)} rows={2} autoFocus maxLength={200} aria-label={tt("不同意的原因")}
          style={css("display: block; width: 100%; box-sizing: border-box; margin-top: 10px; min-height: 58px; padding: 9px 12px; border: none; outline: none; resize: none; border-radius: 10px; box-shadow: inset 0 0 0 1.5px var(--text); font: inherit; font-size: 12.5px; line-height: 1.5")} />
        <div style={css("font-size: 11.5px; color: var(--faint); margin-top: 8px; line-height: 1.5")}>{tt("点一个常用理由会填进框里，可以接着改。")}</div>
        <Err text={err} />
        <div style={css("display: flex; align-items: center; gap: 10px; margin-top: 14px; padding-top: 12px; border-top: 1px solid var(--line-soft)")}>
          <button type="button" className="link" style={css("color: var(--text)")} onClick={() => setStage("ask")} disabled={busy}>
            <span className="ms" aria-hidden="true" style={css("font-size: 15px;")}>{"arrow_back"}</span>
            {tt("返回")}
          </button>
          <span style={css("flex: 1")}></span>
          <button type="button" className="link" style={css("color: var(--muted)")} disabled={busy} onClick={() => deny("")}>{tt("不写理由")}</button>
          <button type="button" className="btn primary" style={css("background: var(--text)")} disabled={busy} onClick={() => deny(reason.trim())}>
            <span className="ms" aria-hidden="true" style={css("font-size: 17px;")}>{"send"}</span>
            {tt("发出「不同意」")}
          </button>
        </div>
      </div>
    );
  }

  return (
    <div role="dialog" aria-label={tt("控制申请")} style={css(`${CARD}; ${BOTTOM}`)}>
      <Head icon={avatar} bg="var(--track)" title={`${who} 想控制这个流程`} sub={`从 ${req.ip} · ${clock(req.requestedAt, true)} 发来`} right={count} />
      <div style={css("margin-top: 10px")}>
        <Row name="想做什么">{tt(scopesText(req.scopes))}</Row>
        <Row name="要多久">
          <span className="mono">{tt(minutesText(req.minutes, req.untilRunEnds))}</span>
          {until ? <>{" "}{tt(`· 到 ${until}`)}</> : null}
        </Row>
      </div>
      <div style={css(QUOTE)}>{`「${req.reason}」`}</div>
      {stage === "stop" ? (
        <div style={css("margin-top: 10px; padding: 10px 12px; border-radius: 10px; background: var(--red-wash); color: var(--red); font-size: 12.5px; line-height: 1.5")}>
          {tt(`他还申请了「停止整个流程」：同意后 ${who} 能把这次运行整个停掉，停了不能接着跑。再确认一次？`)}
        </div>
      ) : (
        <div style={css(NOTE)}>{whyAnswer ? tt(`${whyAnswer}；要操作员以上的人登录这台来处理。${left} s 内不处理就当不同意。`) : tt(`同意后这台只能看，但随时能点「收回控制」；急停一直在这台。${left} s 内不处理就当不同意。`)}</div>
      )}
      <Err text={err} />
      <div style={css("display: flex; align-items: center; gap: 10px; margin-top: 14px")}>
        <span style={css("flex: 1")}></span>
        {stage === "stop" ? (
          <>
            <button type="button" className="btn line" disabled={busy} onClick={() => setStage("ask")}>{tt("返回")}</button>
            <button type="button" className="btn primary" style={css("background: var(--red)")} disabled={busy || left === 0} onClick={grant}>
              <span className="ms" aria-hidden="true" style={css("font-size: 17px;")}>{"check"}</span>
              {tt("连停止也给他")}
            </button>
          </>
        ) : (
          <>
            <button type="button" className="btn line" disabled={busy || left === 0 || !!whyAnswer} title={whyAnswer ? tt(whyAnswer) : undefined} onClick={() => setStage("deny")}>{tt("不同意")}</button>
            <button type="button" className="btn primary" style={css(whyAnswer ? "background: var(--text); opacity: .45; cursor: default" : "background: var(--text)")} disabled={busy || left === 0 || !!whyAnswer}
              title={whyAnswer ? tt(whyAnswer) : undefined}
              onClick={() => (req.scopes.includes("Stop") ? setStage("stop") : grant())}>
              <span className="ms" aria-hidden="true" style={css("font-size: 17px;")}>{whyAnswer ? "lock" : "check"}</span>
              {tt("同意")}
            </button>
          </>
        )}
      </div>
    </div>
  );
}

/** 现场：远程交回 / 断线 / 到时间，控制回到这台了（一句安静的提示） */
function FieldNote({ change, onClose }: { change: ControlChangeDto; onClose: () => void }) {
  const text = change.kind === "Released" ? `${change.by ?? "远程"} 交回了控制` : change.kind === "Lost" ? "远程断线了，控制交回这台" : "远程的控制到时间了，交回这台";
  return (
    <div role="status" style={css(`${CARD}; ${BOTTOM}; width: auto; max-width: 400px; padding: 10px 14px; display: flex; align-items: center; gap: 10px; font-size: 12.5px`)}>
      <span className="ms" aria-hidden="true" style={css("font-size: 18px; color: var(--text)")}>{"keyboard_return"}</span>
      <span>{tt(text)}</span>
      <span className="muted mono" style={css("font-size: 11.5px")}>{clock(change.at)}</span>
      <span style={css("flex: 1")}></span>
      <button type="button" className="link" style={css("color: var(--text)")} onClick={onClose}>{tt("知道了")}</button>
    </div>
  );
}

// ---------------- 远程：申请控制 ----------------

const DURATIONS: { label: string; minutes: number | null }[] = [
  { label: "15 min", minutes: 15 }, { label: "30 min", minutes: 30 }, { label: "1 h", minutes: 60 }, { label: "到流程结束", minutes: null },
];

function Check({ on }: { on: boolean }) {
  return on ? (
    <span style={css("width: 16px; height: 16px; border-radius: 4px; background: var(--text); display: inline-flex; align-items: center; justify-content: center; flex: none")}>
      <span className="ms" aria-hidden="true" style={css("font-size: 13px; color: #fff;")}>{"check"}</span>
    </span>
  ) : (
    <span style={css("width: 16px; height: 16px; border-radius: 4px; box-shadow: inset 0 0 0 1.5px #BFC4CC; display: inline-block; flex: none")}></span>
  );
}

function AskCard({ fieldUser, runActive, remoteAllowed }: { fieldUser: string | null; runActive: boolean; remoteAllowed: boolean }) {
  const [scopes, setScopes] = useState<ControlScope[]>(["PauseResume", "Respond"]);
  const [dur, setDur] = useState<number>(0);
  const [reason, setReason] = useState("");
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const d = DURATIONS[dur];
  const durOk = d.minutes != null || runActive;
  const toggle = (s: ControlScope) => setScopes((x) => (x.includes(s) ? x.filter((y) => y !== s) : [...x, s]));
  const send = async () => {
    setBusy(true);
    setErr(null);
    try { await api.askControl(scopes, d.minutes, d.minutes == null, reason.trim()); } catch (e) { setErr((e as Error).message); } finally { setBusy(false); }
  };
  const missing = !remoteAllowed ? "这台 Runtime 没有开放远程控制" : !scopes.length ? "选一下想做什么" : !durOk ? "现在没有流程在跑，选一个时长" : !reason.trim() ? "写一下为什么，现场要看" : null;

  return (
    <div role="dialog" aria-label={tt("向现场申请控制")} style={css(`${CARD}; ${TOP}`)}>
      <span style={css("position: absolute; right: 52px; top: -7px; width: 14px; height: 14px; background: #fff; transform: rotate(45deg); box-shadow: -1px -1px 0 rgba(16,24,40,0.06)")}></span>
      <div style={css("font-size: 15px; font-weight: 600")}>{tt("向现场申请控制")}</div>
      <div style={css("font-size: 12px; color: var(--muted); margin-top: 2px")}>{tt(`会弹给现场工作站${fieldUser ? `的 ${fieldUser} ` : ""}看，同意了你才能操作`)}</div>
      <div style={css("font-size: 12px; color: var(--text-2); margin: 14px 0 6px")}>{tt("想做什么")}</div>
      {ALL_SCOPES.map((s) => (
        <label key={s} style={css("display: flex; align-items: center; gap: 8px; font-size: 12.5px; padding: 4px 0; cursor: pointer")}>
          <input type="checkbox" checked={scopes.includes(s)} onChange={() => toggle(s)} style={css("position: absolute; opacity: 0; width: 1px; height: 1px")} />
          <Check on={scopes.includes(s)} />
          <span>{tt(SCOPE_NAMES[s])}</span>
          <span style={css("font-size: 11px; color: var(--faint); margin-left: auto")}>{s === "Stop" ? tt("要现场同意两次") : ""}</span>
        </label>
      ))}
      <div style={css("font-size: 12px; color: var(--text-2); margin: 12px 0 6px")}>{tt("要多久")}</div>
      <div className="seg" style={css("display: flex; font-size: 12px")}>
        {DURATIONS.map((x, i) => (
          <button key={x.label} type="button" className={i === dur ? "on" : ""} onClick={() => setDur(i)}
            disabled={x.minutes == null && !runActive} title={x.minutes == null && !runActive ? tt("现在没有流程在跑") : undefined}
            style={css(i === dur ? "flex: 1; background: var(--text); color: #fff; box-shadow: none" : x.minutes == null && !runActive ? "flex: 1; opacity: .45; cursor: default" : "flex: 1; ")}>{tt(x.label)}</button>
        ))}
      </div>
      <div style={css("font-size: 12px; color: var(--text-2); margin: 12px 0 6px")}>
        {tt("为什么")}{" "}
        <span style={css("color: var(--faint)")}>{tt("· 会给现场看")}</span>
      </div>
      <textarea value={reason} onChange={(e) => setReason(e.target.value)} rows={2} maxLength={200} autoFocus aria-label={tt("为什么要控制")}
        placeholder={tt("比如：想看完第 2 遍再决定要不要停")}
        style={css("display: block; width: 100%; box-sizing: border-box; min-height: 58px; padding: 9px 12px; border: none; outline: none; resize: none; border-radius: 10px; box-shadow: inset 0 0 0 1px var(--edge); font: inherit; font-size: 12.5px; line-height: 1.5")} />
      <div style={css("font-size: 11.5px; color: var(--faint); margin-top: 10px")}>{tt("急停和设备调试一直只在现场，申请了也不会给。")}</div>
      <Err text={err} />
      <div style={css("display: flex; align-items: center; gap: 12px; margin-top: 14px; padding-top: 12px; border-top: 1px solid var(--line-soft)")}>
        <span style={css("flex: 1")}></span>
        <button type="button" className="link" style={css("color: var(--text)")} onClick={closeAskControl}>{tt("不申请了")}</button>
        <button type="button" className="btn primary" style={css(missing ? "background: var(--text); opacity: .45; cursor: default" : "background: var(--text)")}
          disabled={busy || !!missing} title={missing ? tt(missing) : undefined} onClick={() => void send()}>
          <span className="ms" aria-hidden="true" style={css("font-size: 17px;")}>{"send"}</span>
          {busy ? tt("正在发…") : tt("发给现场")}
        </button>
      </div>
    </div>
  );
}

function WaitCard({ req, fieldUser, now }: { req: ControlRequestDto; fieldUser: string | null; now: number }) {
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const total = Math.round((new Date(req.deadline).getTime() - new Date(req.requestedAt).getTime()) / 1000);
  const cancel = async () => {
    setBusy(true);
    try { await api.cancelControlRequest(); } catch (e) { setErr((e as Error).message); setBusy(false); }
  };
  return (
    <div role="status" style={css(`${CARD}; ${TOP}`)}>
      <Head icon={<Icon name="hourglass_top" />} bg="var(--slate)" title={tt("等现场回应")} sub={`${clock(req.requestedAt, true)} 发出${fieldUser ? ` · ${fieldUser} 在现场工作站` : ""}`} />
      <div style={css("margin-top: 10px")}>
        <Row name="申请的">{tt(reqLine(req))}</Row>
        <Row name="还要等">
          <span className="mono">{`${secsLeft(req.deadline, now, req.requestedAt)} s`}</span>
          {" "}{tt(`· ${total} s 内没回应就算没同意`)}
        </Row>
        <div style={css(NOTE)}>{tt("等的时候照样能看，什么都不会变。")}</div>
      </div>
      <Err text={err} />
      <div style={css("display: flex; align-items: center; gap: 10px; margin-top: 14px")}>
        <span style={css("flex: 1")}></span>
        <button type="button" className="link" style={css("color: var(--text)")} disabled={busy} onClick={() => void cancel()}>{tt("撤回申请")}</button>
      </div>
    </div>
  );
}

/** 远程拿着控制时和 Runtime 断了（画板 Helm-CtrlLost 上半段）：断开超过 20 s 控制会自己交回现场 */
function LostNow({ since }: { since: number }) {
  const [from] = useState(since);
  return (
    <div role="alert" style={css(`${CARD}; ${TOP}`)}>
      <Head icon={<Icon name="wifi_off" />} bg="var(--amber)" title={`和 Runtime 断了 · ${duration(Math.max(0, since - from))}`} sub={tt("下面的数都是断开前的")} />
      <div style={css("margin-top: 10px")}>
        <Row name="控制">{tt("断开超过 20 s 会自动交回现场")}</Row>
        <Row name="流程">{tt("在现场照常跑，不受你这边影响")}</Row>
        <Row name="重连">{tt("正在自动重连")}</Row>
        <div style={css(NOTE)}>{tt("连上以后如果控制已经交回，你就只能看了，要操作得重新申请。")}</div>
      </div>
    </div>
  );
}

function RemoteNotice({ change, req, held, fieldUser, onClose, onAgain }: {
  change: ControlChangeDto; req: ControlRequestDto | null; held: RemoteControlDto | null; fieldUser: string | null;
  onClose: () => void; onAgain: (() => void) | null;
}) {
  const by = change.by || fieldUser || "现场";
  const t = clock(change.at, true);
  const heldRow = held ? (
    <Row name="你在控制">
      <span className="mono">{`${clock(held.since)} – ${clock(change.at)}`}</span>
      {` · ${duration(new Date(change.at).getTime() - new Date(held.since).getTime())}`}
    </Row>
  ) : null;
  const known = req && (change.kind === "Denied" || change.kind === "TimedOut") ? <Row name="申请的">{tt(reqLine(req))}</Row> : null;
  const ok = <button type="button" className="btn primary" style={css("background: var(--text)")} onClick={onClose}>{tt("知道了")}</button>;

  let head: ReactNode, body: ReactNode, foot: ReactNode;
  if (change.kind === "Denied") {
    head = <Head icon={<Icon name="do_not_touch" />} bg="var(--text)" title={`${by} 没同意`} sub={`${t} · 在现场工作站点了「不同意」`} />;
    body = <>{known}{change.reason ? <div style={css(QUOTE)}>{`${by}说：「${change.reason}」`}</div> : null}<div style={css(NOTE)}>{tt("你还是只能看。")}</div></>;
    foot = <>{onAgain ? <button type="button" className="link" style={css("color: var(--text)")} onClick={onAgain}>{tt("再申请")}</button> : null}{ok}</>;
  } else if (change.kind === "TimedOut") {
    head = <Head icon={<Icon name="timer_off" />} bg="var(--slate)" title={tt("现场 60 s 没回应")} sub={`${t} · 申请已自动撤回`} />;
    body = <>{known}<Row name="可能是">{tt("现场没人看屏幕，或者在忙")}</Row><div style={css(NOTE)}>{tt("你还是只能看。急事可以直接打电话给现场，或者过一会儿再申请。")}</div></>;
    foot = <><button type="button" className="btn line" onClick={onClose}>{tt("关掉")}</button>{onAgain ? (
      <button type="button" className="btn primary" style={css("background: var(--text)")} onClick={onAgain}>
        <span className="ms" aria-hidden="true" style={css("font-size: 17px;")}>{"refresh"}</span>
        {tt("再申请一次")}
      </button>) : null}</>;
  } else if (change.kind === "TakenBack") {
    head = <Head icon={<Icon name="back_hand" />} bg="var(--text)" title={`${by} 收回了控制`} sub={`${t} · 现场点了「收回控制」`} />;
    body = <>{heldRow}{change.reason ? <div style={css(QUOTE)}>{`${by}说：「${change.reason}」`}</div> : null}<div style={css(NOTE)}>{tt("现在你又只能看了。还要操作就再申请一次。")}</div></>;
    foot = <>{onAgain ? <button type="button" className="link" style={css("color: var(--text)")} onClick={onAgain}>{tt("再申请")}</button> : null}{ok}</>;
  } else if (change.kind === "Lost") {
    head = <Head icon={<Icon name="wifi_off" />} bg="var(--amber)" title={tt("断线了 · 控制已交回现场")} sub={`${t} · 和 Runtime 断开太久，自动交回`} />;
    body = <>{heldRow}<Row name="流程">{tt("在现场照常跑，不受你这边影响")}</Row><div style={css(NOTE)}>{tt("现在连上了，但你只能看，要操作得重新申请。")}</div></>;
    foot = <>{onAgain ? <button type="button" className="link" style={css("color: var(--text)")} onClick={onAgain}>{tt("再申请")}</button> : null}{ok}</>;
  } else {
    head = <Head icon={<Icon name="timer" />} bg="var(--slate)" title={tt("控制到时间了，已交回现场")} sub={held?.untilRunEnds ? `${t} · 流程结束了` : `${t} · 申请的时间用完了`} />;
    body = <>{heldRow}<div style={css(NOTE)}>{tt("现在你又只能看了。还要操作就再申请一次。")}</div></>;
    foot = <>{onAgain ? <button type="button" className="link" style={css("color: var(--text)")} onClick={onAgain}>{tt("再申请")}</button> : null}{ok}</>;
  }
  return (
    <div role="alert" style={css(`${CARD}; ${TOP}`)}>
      {head}
      <div style={css("margin-top: 10px")}>{body}</div>
      <div style={css("display: flex; align-items: center; gap: 10px; margin-top: 14px")}>
        <span style={css("flex: 1")}></span>
        {foot}
      </div>
    </div>
  );
}
