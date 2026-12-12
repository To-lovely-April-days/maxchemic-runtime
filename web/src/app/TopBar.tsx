import { css } from "../design/css";
import { t as tt } from "../i18n";
import { useLive, useRuntimeLost } from "../api/live";
import { go, type Route } from "./router";
import { UserMenuButton } from "./UserMenu";
import { TERMINAL } from "../api/types";
import { dragHandlers, WindowControls } from "./shell";

/** 顶栏（从设计稿画板的 header 原样拿来）。还没做的页面按钮是灰的，点不了。 */
type Item = { label: string; icon: string; route?: Route; match?: Route[] };
const ITEMS: Item[] = [
  { label: "工艺设计", icon: "account_tree", route: "projects", match: ["projects", "canvas", "interlocks"] },
  { label: "流程设计", icon: "schema", route: "flow", match: ["flow", "run", "flowdiff", "queue", "materials", "sched", "samples"] },
  { label: "DOE", icon: "experiment", route: "doe", match: ["doe"] },
  { label: "3D 实验室", icon: "view_in_ar" },
  { label: "历史实验", icon: "history", route: "history", match: ["history"] },
  { label: "数据", icon: "monitoring", route: "data", match: ["data"] },
  { label: "动力学", icon: "local_fire_department", route: "kinetics", match: ["kinetics"] },
  { label: "工具", icon: "settings" },
];

export function TopBar({ route }: { route: Route }) {
  const devices = useLive((s) => s.devices);
  const lost = useRuntimeLost();
  const online = devices.filter((d) => d.state === "Connected").length;
  const run = useLive((s) => s.run);
  const active = useLive((s) => s.active.length);
  const running = active > 0 || (!!run && !TERMINAL.includes(run.state));

  return (
    <header className="top mc-drag" {...dragHandlers()} style={css("flex: none")}>
      <div className="brand">
        <img src="/design/logo-htlab.svg" alt="HTLAB" />
        <b>{tt("智能流程控制系统")}</b>
      </div>{" "}
      <nav className="nav" aria-label={tt("页面")}>
        {ITEMS.map((it) => {
          const on = it.match?.includes(route) ?? false;
          return (
            <button
              key={it.label}
              type="button"
              className={on ? "on" : undefined}
              disabled={!it.route}
              title={it.route ? undefined : tt("这一页还没做")}
              style={it.route ? undefined : css("opacity: .45; cursor: default")}
              onClick={() => it.route && go(it.route)}
            >
              <span className="ic">
                <span className={on ? "ms " : "ms line"} aria-hidden="true" style={css(on ? "font-size: 18px;" : "font-size: 20px;")}>{it.icon}</span>
              </span>
              {tt(it.label)}
            </button>
          );
        })}
      </nav>{" "}
      <span style={css("flex: 1")}></span>{" "}
      <span role={lost ? "alert" : undefined} style={css(lost ? "display: flex; align-items: center; gap: 6px; font-size: 12px; color: var(--red); font-weight: 600" : "display: flex; align-items: center; gap: 6px; font-size: 12px; color: var(--text-2)")} title={lost ? tt("和 Runtime 失联了：页面上的读数和状态可能是旧的，正在重新连接") : undefined}>
        <span
          className="dot"
          style={css(lost ? "width: 7px; height: 7px; background: var(--red); box-shadow: 0 0 0 3px rgba(196,38,38,0.14)" : "width: 7px; height: 7px; background: var(--green); box-shadow: 0 0 0 3px rgba(8,122,69,0.14)")}
        ></span>
        {lost ? tt("失联 · 正在重连") : `${online}/${devices.length} ${tt("在线")}`}
      </span>{" "}
      <button type="button" title={tt("投放到大屏：在新窗口打开只看的大屏画面（要另外登录，建议用观察员账号），拖到大屏上按 F11 全屏")} aria-label={tt("投放到大屏")} style={css("color: var(--slate)")}
        onClick={() => window.open(location.pathname + "#/screen", "mc-screen", "noopener")}>
        <span className="ms line" aria-hidden="true" style={css("font-size: 22px;")}>{"cast"}</span>
      </button>{" "}
      <button type="button" title={tt("语言（还没做）")} aria-label={tt("语言")} disabled style={css("color: var(--slate); opacity: .45")}>
        <span className="ms line" aria-hidden="true" style={css("font-size: 22px;")}>{"translate"}</span>
      </button>{" "}
      <button type="button" title={tt("帮助（还没做）")} aria-label={tt("帮助")} disabled style={css("color: var(--slate); opacity: .45")}>
        <span className="ms line" aria-hidden="true" style={css("font-size: 22px;")}>{"help"}</span>
      </button>{" "}
      <UserMenuButton running={running} />
      <WindowControls />
    </header>
  );
}
