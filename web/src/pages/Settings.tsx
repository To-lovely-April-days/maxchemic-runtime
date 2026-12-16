import { css } from "../design/css";
import { t as tt } from "../i18n";
import { goSettings, useRouteParam, type SettingsTab } from "../app/router";
import { General } from "./settings/General";
import { Notify } from "./settings/Notify";
import { DataBackup } from "./settings/DataBackup";
import { Drivers } from "./settings/Drivers";
import { About } from "./settings/About";
import { AccessDevices } from "./settings/Access";
import { AssistantSettings } from "./settings/Assistant";

/**
 * 设置（#/settings/<分页>，画板 Helm-SetGeneral / SetNotify / SetData / SetDrivers / SetAbout）。
 * 从头像菜单进来。登录了就能看，改要管理员，改了都记审计。Runtime 还没有的功能灰着写为什么。
 */
const TABS: { id: SettingsTab; icon: string; title: string; sub: string }[] = [
  { id: "general", icon: "tune", title: "通用", sub: "语言、单位、时间格式" },
  { id: "notify", icon: "notifications", title: "通知", sub: "发给谁、夜里怎么发" },
  { id: "data", icon: "database", title: "数据和备份", sub: "存多久、备份到哪" },
  { id: "drivers", icon: "extension", title: "设备驱动", sub: "已装的驱动插件" },
  { id: "access", icon: "door_front", title: "门禁", sub: "人脸门禁一体机" },
  { id: "assistant", icon: "smart_toy", title: "小桐", sub: "用哪个模型、密钥" },
  { id: "about", icon: "info", title: "关于", sub: "版本、许可" },
];

export function Settings() {
  const param = useRouteParam();
  const tab = TABS.find((t) => t.id === param)?.id ?? "general";
  const cur = TABS.find((t) => t.id === tab)!;
  return (
    <main className="page" style={css("flex: 1 1 auto; min-height: 0; position: relative")}>
      <section className="card" style={css("display: flex; align-items: center; gap: 16px; flex: none")}>
        <div>
          <div className="muted" style={css("font-size: 11px")}>{tt("头像菜单 / 设置")}</div>
          <div style={css("display: flex; align-items: baseline; gap: 10px")}>
            <span style={css("font-size: 20px; font-weight: 700")}>{tt("设置")}</span>
            <span className="muted" style={css("font-size: 12px")}>{tt(cur.title)}</span>
          </div>
        </div>
        <span style={css("flex: 1")}></span>
        <span style={css("font-size: 12px; color: var(--muted)")}>{tt("只有管理员能改 · 改了都记进审计")}</span>
      </section>
      <div className="row" style={css("flex: 1 1 auto; min-height: 0; align-items: stretch")}>
        <nav className="card" aria-label={tt("设置分页")} style={css("width: 260px; flex: none; display: flex; flex-direction: column; gap: 2px; padding: 12px")}>
          {TABS.map((t) => {
            const on = t.id === tab;
            return (
              <button key={t.id} type="button" aria-current={on ? "page" : undefined} onClick={() => goSettings(t.id)}
                style={css(on ? "display: flex; align-items: center; gap: 12px; width: 100%; padding: 10px 12px; border-radius: 10px; text-align: left; background: var(--text); color: #fff" : "display: flex; align-items: center; gap: 12px; width: 100%; padding: 10px 12px; border-radius: 10px; text-align: left")}>
                {t.id === "access"
                  ? <img src={`${import.meta.env.BASE_URL}access-device.svg`} alt="" aria-hidden="true" style={css("width: 20px; height: 20px; flex: none")} />
                  : <span className={on ? "ms" : "ms line"} aria-hidden="true" style={css(on ? "font-size: 20px; color: #fff" : "font-size: 20px; color: var(--slate)")}>{t.icon}</span>}
                <span>
                  <span style={css(on ? "display: block; font-size: 13.5px; font-weight: 600" : "display: block; font-size: 13.5px; font-weight: 500")}>{tt(t.title)}</span>
                  <span style={css(on ? "display: block; font-size: 11.5px; color: #C9CDD4" : "display: block; font-size: 11.5px; color: var(--muted)")}>{tt(t.sub)}</span>
                </span>
              </button>
            );
          })}
        </nav>
        <section className="card" style={css("flex: 1; min-width: 0; overflow: auto; padding-top: 4px")}>
          {tab === "general" ? <General /> : tab === "notify" ? <Notify /> : tab === "data" ? <DataBackup /> : tab === "drivers" ? <Drivers /> : tab === "access" ? <AccessDevices /> : tab === "assistant" ? <AssistantSettings /> : <About />}
        </section>
      </div>
    </main>
  );
}
