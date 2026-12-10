import { settingsNow } from "./settings";
import { useEffect, useRef, useState, useSyncExternalStore } from "react";
import { api, session } from "../api/rest";
import { useLive, useRuntimeLost, useShownRun } from "../api/live";
import { TERMINAL } from "../api/types";
import { css } from "../design/css";
import { t as tt } from "../i18n";
import { countsAsUnacked } from "../pages/alarms/model";
import { clock } from "./format";
import { ROLE_NAMES, useMe } from "./permissions";
import { go, signOut } from "./router";

/**
 * 锁屏（画板 Helm-Lock）：手动锁（账号菜单），或者 10 min 没人动自动锁。只在这个浏览器里锁（Runtime 不管），
 * 状态存在 sessionStorage，刷新页面还是锁着的。锁着时下面的页面照常刷新、看得见，但点不了、键盘也不进去。
 * 解锁要输登录密码（Runtime 核对，输错多次会锁一会儿）；也可以换一个人登录（退出这个人，流程照常跑）。
 */

/** 没人动多久自动锁屏（设置页「通用」里改，0 = 不锁） */
export function autoLockMin(): number {
  return settingsNow().autoLockMinutes;
}
const KEY = "mc.lock";
type LockInfo = { at: string; auto: boolean; user: string };

let raw: string | null = null;
let info: LockInfo | null = null;
function read(): LockInfo | null {
  let r: string | null = null;
  try { r = sessionStorage.getItem(KEY); } catch { r = null; }
  if (r !== raw) {
    raw = r;
    try { info = r ? (JSON.parse(r) as LockInfo) : null; } catch { info = null; }
  }
  // 锁的时候是别人登录着（换过人了）就不算数
  const me = session()?.me;
  if (info && me && info.user !== me.user.id) return null;
  return info;
}
const listeners = new Set<() => void>();
function write(v: LockInfo | null) {
  try {
    if (v) sessionStorage.setItem(KEY, JSON.stringify(v));
    else sessionStorage.removeItem(KEY);
  } catch { /* 存不下就只在这一页有效 */ }
  listeners.forEach((l) => l());
}

export function lockScreen(auto = false) {
  const me = session()?.me;
  if (!me) return;
  write({ at: new Date().toISOString(), auto, user: me.user.id });
}

export function useLocked(): LockInfo | null {
  return useSyncExternalStore((l) => {
    listeners.add(l);
    window.addEventListener("mc-session", l);
    return () => { listeners.delete(l); window.removeEventListener("mc-session", l); };
  }, read);
}

/** 为什么被退出（实时连接推来的 SessionEnded），登录页说一次 */
const ENDED = "mc.ended";
export function noteEnded(reason: string) {
  try { sessionStorage.setItem(ENDED, reason); } catch { /* 无所谓 */ }
}
export function endedReason(clear: boolean): string | null {
  try {
    const r = sessionStorage.getItem(ENDED);
    if (clear) sessionStorage.removeItem(ENDED);
    return r;
  } catch {
    return null;
  }
}

/** 没人动 10 min 自动锁屏（鼠标、键盘、滚轮、触摸都算动） */
export function useIdleLock(active: boolean) {
  const last = useRef(Date.now());
  useEffect(() => {
    if (!active) return;
    last.current = Date.now();
    const touch = () => { last.current = Date.now(); };
    const evs = ["pointerdown", "pointermove", "keydown", "wheel", "touchstart"];
    evs.forEach((e) => window.addEventListener(e, touch, { passive: true, capture: true }));
    const h = setInterval(() => {
      const min = autoLockMin();
      if (min > 0 && !read() && session() && Date.now() - last.current > min * 60000) lockScreen(true);
    }, 10000);
    return () => {
      evs.forEach((e) => window.removeEventListener(e, touch, { capture: true }));
      clearInterval(h);
    };
  }, [active]);
}

function useClock(): Date {
  const [now, setNow] = useState(() => new Date());
  useEffect(() => {
    const h = setInterval(() => setNow(new Date()), 1000);
    return () => clearInterval(h);
  }, []);
  return now;
}

/** 锁屏那层：盖在页面上面（下面照常刷新），左边是现在的运行和报警，右边解锁 */
export function LockScreen({ lock }: { lock: LockInfo }) {
  const me = useMe();
  const run = useShownRun();
  const alarms = useLive((s) => s.alarms);
  const lost = useRuntimeLost();
  const now = useClock();
  const [pw, setPw] = useState("");
  const [show, setShow] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const box = useRef<HTMLDivElement>(null);

  // 键盘只给锁屏这层：页面上的快捷键（Ctrl+S 之类）收不到
  useEffect(() => {
    const stop = (e: KeyboardEvent) => {
      if (box.current && e.target instanceof Node && box.current.contains(e.target)) return;
      e.stopPropagation();
      if (e.key !== "Tab") e.preventDefault();
    };
    window.addEventListener("keydown", stop, true);
    return () => window.removeEventListener("keydown", stop, true);
  }, []);

  if (!me) return null;
  const active = !!run && !TERMINAL.includes(run.state);
  const open = alarms.filter(countsAsUnacked);
  const step = run?.activeNodes.filter((n) => !n.background).map((n) => `「${n.displayName}」`).join("、");
  const pct = run && run.totalNodes > 0 ? Math.min(100, Math.round((run.completedNodes / run.totalNodes) * 100)) : 0;
  const runWord: Record<string, string> = { Running: "流程在跑", Paused: "流程暂停着", Pausing: "正在暂停", Resuming: "正在接着跑", Stopping: "正在停", Starting: "正在开始", Recovering: "正在恢复" };

  const unlock = async () => {
    if (!pw || busy) return;
    setBusy(true);
    setErr(null);
    try {
      await api.unlock(pw);
      write(null);
    } catch (e) {
      setErr((e as Error).message);
      setPw("");
    } finally {
      setBusy(false);
    }
  };

  return (
    <div ref={box} role="dialog" aria-modal="true" aria-label={tt("已锁屏")}
      style={css("position: fixed; inset: 0; z-index: 60; display: flex; align-items: center; justify-content: center; gap: 28px; padding: 24px; background: rgba(236,237,241,.86); flex-wrap: wrap; overflow: auto")}>
      <section style={css("width: 560px; max-width: 100%; background: #fff; border-radius: 20px; box-shadow: 0 0 0 1px var(--line); padding: 24px 28px 22px")}>
        <div style={css("display: flex; align-items: center; gap: 8px; font-size: 12.5px; color: var(--muted)")}>
          <span style={{ ...css("width: 8px; height: 8px; border-radius: 50%; display: inline-block; flex: none"), background: lost ? "var(--faint)" : active ? "#1D9E75" : "#C9CDD3" }}></span>
          {lost ? tt("和 Runtime 失联，下面可能是旧的") : active ? tt(`${runWord[run!.state] ?? "流程在跑"} · 实时刷新`) : tt("现在没有流程在跑")}
          <span style={css("flex: 1")}></span>
          <span className="mono">{clock(now.toISOString(), true)}</span>
        </div>
        {run ? (
          <>
            <div style={css("font-size: 22px; font-weight: 600; margin-top: 8px")}>{run.flowName}</div>
            <div style={css("font-size: 13px; color: var(--text-2); margin-top: 2px")}>
              {active ? (step ? tt(`正在${step}`) : tt("正在做")) : tt(`上一次 ${clock(run.startedAt)} 开始 · ${run.state === "Completed" ? "做完了" : run.state === "Stopped" ? "停了" : "出错停了"}`)}
              {" · "}
              <b className="mono">{`${run.completedNodes} / ${run.totalNodes}`}</b>
              {" "}{tt("步")}
            </div>
            <div style={css("height: 6px; border-radius: 3px; background: var(--track); margin-top: 12px; position: relative")}>
              <span style={{ ...css("position: absolute; left: 0; top: 0; bottom: 0; border-radius: 3px; background: var(--text)"), width: `${pct}%` }}></span>
            </div>
          </>
        ) : (
          <div style={css("font-size: 15px; color: var(--muted); margin-top: 8px")}>{tt("还没有运行过")}</div>
        )}
        {open.length ? (
          <div style={css("display: flex; align-items: flex-start; gap: 12px; margin-top: 14px; padding: 12px 14px; border-radius: 12px; box-shadow: inset 0 0 0 1.5px #C42626")}>
            <span className="blink" style={css("margin-top: 2px")}>
              <span className="ms" aria-hidden="true" style={css("font-size: 22px; color: #C42626;")}>{"notifications_active"}</span>
            </span>
            <div style={css("flex: 1; min-width: 0")}>
              <div style={css("font-size: 13.5px; font-weight: 600; color: #C42626")}>{tt(`${open.length} 条报警没确认 · ${open[0].title}`)}</div>
              <div style={css("font-size: 12px; color: var(--text-2); margin-top: 2px")}>{tt(`${clock(open[0].raisedAt)} 起 · 锁屏不挡报警 · 确认要先解锁`)}</div>
            </div>
          </div>
        ) : (
          <div style={css("display: flex; align-items: center; gap: 8px; margin-top: 14px; font-size: 12.5px; color: var(--muted)")}>
            <span className="ms line" aria-hidden="true" style={css("font-size: 18px")}>{"notifications"}</span>
            {alarms.length ? tt("报警都确认了") : tt("没有报警")}
          </div>
        )}
        <div style={css("font-size: 11.5px; color: var(--faint); margin-top: 14px; line-height: 1.6")}>{tt("锁屏时只能看，不能点。急停不用解锁，直接按机器上的红按钮。")}</div>
      </section>
      <section style={css("width: 400px; max-width: 100%; background: #fff; border-radius: 20px; box-shadow: 0 0 0 1px var(--line); padding: 28px 28px 22px")}>
        <div style={css("display: flex; align-items: center; gap: 10px; font-size: 13px; color: var(--muted)")}>
          <span className="ms" aria-hidden="true" style={css("font-size: 20px; color: var(--slate);")}>{"lock"}</span>
          {tt("已锁屏")}
        </div>
        <div style={css("display: flex; align-items: center; gap: 14px; margin-top: 18px")}>
          <span style={css("width: 60px; height: 60px; border-radius: 50%; background: var(--text); color: #fff; display: inline-flex; align-items: center; justify-content: center; font-weight: 600; font-size: 23px; flex: none")}>{me.displayName.slice(0, 1)}</span>
          <div>
            <div style={css("font-size: 20px; font-weight: 600")}>{me.user.name}</div>
            <div style={css("font-size: 12.5px; color: var(--muted)")}>
              {tt(`${ROLE_NAMES[me.user.role]} ·`)}{" "}
              <span className="mono">{clock(lock.at)}</span>
              {" "}{lock.auto ? tt("没人动，自动锁的") : tt("锁的")}
            </div>
          </div>
        </div>
        <form onSubmit={(e) => { e.preventDefault(); void unlock(); }}>
          <div style={css("font-size: 12.5px; color: var(--text-2); margin: 22px 0 6px")}>{tt("输登录密码解锁")}</div>
          <div style={css("display: flex; align-items: center; height: 48px; padding: 0 14px; border-radius: 12px; box-shadow: inset 0 0 0 1.5px var(--text); background: #fff")}>
            <input autoFocus type={show ? "text" : "password"} value={pw} onChange={(e) => setPw(e.target.value)} aria-label={tt("登录密码")} autoComplete="current-password"
              style={css(show || !pw ? "flex: 1; min-width: 0; height: 100%; border: 0; outline: 0; background: transparent; font: inherit; font-size: 15px" : "flex: 1; min-width: 0; height: 100%; border: 0; outline: 0; background: transparent; font: inherit; font-size: 18px; letter-spacing: 3px")} />
            <button type="button" style={css("margin-left: auto; color: var(--slate)")} title={show ? tt("藏起密码") : tt("显示密码")} aria-label={show ? tt("藏起密码") : tt("显示密码")} onClick={() => setShow(!show)}>
              <span className="ms line" aria-hidden="true" style={css("font-size: 20px;")}>{show ? "visibility_off" : "visibility"}</span>
            </button>
          </div>
          {err ? <div role="alert" style={css("font-size: 12px; color: var(--red); margin-top: 8px")}>{err}</div> : null}
          <div style={css("margin-top: 14px")}>
            <button type="submit" className="btn primary" disabled={!pw || busy}
              style={css(pw && !busy ? "height: 48px; width: 100%; justify-content: center; border-radius: 12px; background: var(--text); font-size: 14px; gap: 8px" : "height: 48px; width: 100%; justify-content: center; border-radius: 12px; background: var(--text); font-size: 14px; gap: 8px; opacity: .45")}>
              {busy ? tt("正在核对…") : tt("解锁")}
              <span className="ms" aria-hidden="true" style={css("font-size: 20px;")}>{"lock_open"}</span>
            </button>
          </div>
        </form>
        <div style={css("height: 1px; background: var(--line-soft); margin: 18px 0 12px")}></div>
        <button type="button" style={css("display: flex; align-items: center; gap: 10px; width: 100%; text-align: left; font-size: 13px")}
          onClick={() => { write(null); signOut(); go("login"); }}>
          <span className="ms line" aria-hidden="true" style={css("font-size: 20px; color: var(--slate);")}>{"switch_account"}</span>
          <span style={css("flex: 1")}>
            <span style={css("display: block; font-weight: 500")}>{tt("换一个人登录")}</span>
            <span style={css("display: block; font-size: 11.5px; color: var(--muted)")}>{tt(`交班用 · 流程不停，${me.user.name}会被退出`)}</span>
          </span>
          <span className="ms" aria-hidden="true" style={css("font-size: 20px; color: var(--faint);")}>{"chevron_right"}</span>
        </button>
        <div style={css("font-size: 11.5px; color: var(--faint); margin-top: 14px")}>{tt("密码输错几次会锁住一会儿 · 解锁和换人都记进审计")}</div>
      </section>
    </div>
  );
}
