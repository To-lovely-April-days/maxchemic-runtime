import { css } from "../design/css";
import { t as tt } from "../i18n";
import { useLive } from "../api/live";
import { go, type Route } from "./router";
import { countsAsUnacked } from "../pages/alarms/model";

/**
 * 每页右下角的报警铃铛（画板 Helm-Alarm 等右下角那个）：「N 条没确认」+ 圆铃铛带数字，点了去报警中心。
 * 数的是没确认、没屏蔽的。有严重的没确认时数字闪（减少动态效果时不闪）。不出声。
 */
export function AlarmBell({ route }: { route: Route }) {
  const alarms = useLive((s) => s.alarms);
  if (route === "login") return null;
  const open = alarms.filter(countsAsUnacked);
  const n = open.length;
  const critical = open.some((a) => a.priority === "Critical" && a.state === "ActiveUnacked");
  const label = n ? `${n} 条没确认` : alarms.length ? "都确认了" : "没有报警";
  return (
    <button type="button" data-bell="" title={tt("报警中心")} aria-label={tt(`报警中心，${label}`)} onClick={() => go("alarms")}
      style={css("position: fixed; right: 22px; bottom: 18px; display: flex; align-items: center; gap: 8px; z-index: 6")}>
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
