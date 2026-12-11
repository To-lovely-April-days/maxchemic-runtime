import { useEffect, useRef } from "react";
import { css } from "../design/css";
import { useControl } from "./control";
import { t as tt } from "../i18n";
import { useLive } from "../api/live";
import { go, type Route } from "./router";
import { countsAsUnacked } from "../pages/alarms/model";

/**
 * 每页右下角的报警铃铛（画板 Helm-Alarm 等右下角那个）：「N 条没确认」+ 圆铃铛带数字，点了去报警中心。
 * 数的是没确认、没屏蔽的。有严重的没确认时数字闪（减少动态效果时不闪）。
 * 现场蜂鸣器：现场工作站上、有报警在响（没确认、没屏蔽、没消音，提示级的不算）时，用这台电脑的喇叭每 2 s 响一下；
 * 报警中心「全部消音」/ 详情「消音」或确认以后停。远程打开的不响。和 Runtime 断了时照旧按断之前的响（宁可多响）。
 */
export function AlarmBell({ route }: { route: Route }) {
  const alarms = useLive((s) => s.alarms);
  // 只在确定是现场工作站时响（me 还没读到、读不到都不响）
  const field = useControl().me?.isField === true;
  useHorn(route !== "login" && field && alarms.some((a) => a.sounding));
  if (route === "login") return null;
  const open = alarms.filter(countsAsUnacked);
  const n = open.length;
  const critical = open.some((a) => a.priority === "Critical" && a.state === "ActiveUnacked");
  const label = n ? `${n} 条没确认` : alarms.length ? "都确认了" : "没有报警";
  return (
    <button type="button" data-bell="" title={tt("报警中心")} aria-label={tt(`报警中心，${label}`)} onClick={() => go("alarms")}
      style={css("position: fixed; right: 14px; bottom: 10px; display: flex; align-items: center; gap: 8px; z-index: 6")}>
      <span style={css(n
        ? "height: 30px; padding: 0 12px; border-radius: 99px; background: #fff; box-shadow: 0 0 0 1px var(--line); font-size: 12px; color: #C42626; font-weight: 600; display: flex; align-items: center"
        : "height: 30px; padding: 0 12px; border-radius: 99px; background: #fff; box-shadow: 0 0 0 1px var(--line); font-size: 12px; color: var(--muted); display: flex; align-items: center")}>{tt(label)}</span>
      <span style={css(n
        ? "position: relative; width: 44px; height: 44px; border-radius: 50%; background: #fff; box-shadow: 0 0 0 2px var(--text); display: flex; align-items: center; justify-content: center"
        : "position: relative; width: 44px; height: 44px; border-radius: 50%; background: #fff; box-shadow: 0 0 0 1px var(--line); display: flex; align-items: center; justify-content: center")}>
        <span className={n ? "ms" : "ms line"} aria-hidden="true" style={css(n ? "font-size: 22px; color: #C42626" : "font-size: 22px; color: var(--slate)")}>{n ? "notifications_active" : "notifications"}</span>
        {n ? (
          <span className={critical ? "blink" : ""} style={css("position: absolute; right: -3px; top: -3px; min-width: 18px; height: 18px; padding: 0 4px; border-radius: 9px; background: #C42626; color: #fff; font-size: 11px; font-weight: 600; display: flex; align-items: center; justify-content: center; box-shadow: 0 0 0 2px #fff")}>{n > 99 ? "99+" : n}</span>
        ) : null}
      </span>
    </button>
  );
}

/** 响的时候每 2 s 两声短的「嘀嘀」（严重和警告一样）。浏览器要先有人点过页面才肯出声：第一次点的时候再接上。 */
function useHorn(on: boolean) {
  const ctx = useRef<AudioContext | null>(null);
  useEffect(() => {
    if (!on) return;
    const get = () => {
      try {
        if (!ctx.current) ctx.current = new AudioContext();
        if (ctx.current.state === "suspended") void ctx.current.resume();
        return ctx.current;
      } catch { return null; }
    };
    const beep = () => {
      const c = get();
      if (!c || c.state !== "running") return;
      [0, 0.22].forEach((t) => {
        const o = c.createOscillator();
        const g = c.createGain();
        o.type = "square";
        o.frequency.value = 2400;
        g.gain.setValueAtTime(0.0001, c.currentTime + t);
        g.gain.exponentialRampToValueAtTime(0.08, c.currentTime + t + 0.01);
        g.gain.exponentialRampToValueAtTime(0.0001, c.currentTime + t + 0.15);
        o.connect(g).connect(c.destination);
        o.start(c.currentTime + t);
        o.stop(c.currentTime + t + 0.16);
      });
    };
    const wake = () => { get(); };
    document.addEventListener("pointerdown", wake);
    beep();
    const h = setInterval(beep, 2000);
    return () => { clearInterval(h); document.removeEventListener("pointerdown", wake); };
  }, [on]);
}
