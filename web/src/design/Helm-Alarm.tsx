// @ts-nocheck
// 由 tools/dc2tsx.py 从设计稿画板「Helm-Alarm.dc.html」生成，之后可手改
import { Fragment } from "react";
import { css } from "./css";
import { t as tt } from "../i18n";

export const defaults: any = {};

/** 画板自带的演示数据（原 renderVals） */
export function demo(props: any = {}): any {
  props = { ...defaults, ...props };
 return {}; 
}

export function View(v: any) {
  return (
    <div style={css("position: relative; width: 1704px; height: 1015px; overflow: hidden; background: var(--bg); color: var(--text); font-family: Poppins, 'Noto Sans SC', system-ui, sans-serif; font-size: 13px; line-height: 1.45; font-variant-numeric: tabular-nums; display: flex; flex-direction: column")}>
      <header className="top" style={css("flex: none")}>
        <div className="brand">
          <img src="/design/logo-htlab.svg" alt="HTLAB" />
          <b>{tt("智能流程控制系统")}</b>
        </div>
        {" "}
        <nav className="nav" aria-label={tt("页面")}>
          <button type="button">
            <span className="ic">
              <span className="ms line" aria-hidden="true" style={css("font-size: 20px;")}>{"account_tree"}</span>
            </span>
            {tt("工艺设计")}
          </button>
          <button type="button">
            <span className="ic">
              <span className="ms line" aria-hidden="true" style={css("font-size: 20px;")}>{"schema"}</span>
            </span>
            {tt("流程设计")}
          </button>
          <button type="button">
            <span className="ic">
              <span className="ms line" aria-hidden="true" style={css("font-size: 20px;")}>{"experiment"}</span>
            </span>
            {"DOE"}
          </button>
          <button type="button">
            <span className="ic">
              <span className="ms line" aria-hidden="true" style={css("font-size: 20px;")}>{"view_in_ar"}</span>
            </span>
            {tt("3D 实验室")}
          </button>
          <button type="button">
            <span className="ic">
              <span className="ms line" aria-hidden="true" style={css("font-size: 20px;")}>{"history"}</span>
            </span>
            {tt("历史实验")}
          </button>
          <button type="button">
            <span className="ic">
              <span className="ms line" aria-hidden="true" style={css("font-size: 20px;")}>{"monitoring"}</span>
            </span>
            {tt("数据")}
          </button>
          <button type="button">
            <span className="ic">
              <span className="ms line" aria-hidden="true" style={css("font-size: 20px;")}>{"settings"}</span>
            </span>
            {tt("工具")}
          </button>
        </nav>
        {" "}
        <span style={css("flex: 1")}></span>
        {" "}
        <span style={css("display: flex; align-items: center; gap: 6px; font-size: 12px; color: var(--text-2)")}>
          <span className="dot" style={css("width: 7px; height: 7px; background: var(--green); box-shadow: 0 0 0 3px rgba(8,122,69,0.14)")}></span>
          {tt("10/12 在线")}
        </span>
        {" "}
        <button type="button" title={tt("投放到大屏")} aria-label={tt("投放到大屏")} style={css("color: var(--slate)")}>
          <span className="ms line" aria-hidden="true" style={css("font-size: 22px;")}>{"cast"}</span>
        </button>
        {" "}
        <button type="button" title={tt("语言")} aria-label={tt("语言")} style={css("color: var(--slate)")}>
          <span className="ms line" aria-hidden="true" style={css("font-size: 22px;")}>{"translate"}</span>
        </button>
        {" "}
        <button type="button" title={tt("帮助")} aria-label={tt("帮助")} style={css("color: var(--slate)")}>
          <span className="ms line" aria-hidden="true" style={css("font-size: 22px;")}>{"help"}</span>
        </button>
        {" "}
        <span style={css("width: 36px; height: 36px; border-radius: 50%; background: var(--ind-soft); color: var(--ind-deep); display: flex; align-items: center; justify-content: center; font-weight: 600")} title={tt("未登录")}>
          <span className="ms " aria-hidden="true" style={css("font-size: 20px;")}>{"person"}</span>
        </span>
      </header>
      {" "}
      <main className="page" style={css("flex: 1 1 auto; min-height: 0; position: relative")}>
        <section className="card" style={css("display: flex; align-items: center; gap: 16px; flex: none")}>
          <div style={css("min-width: 0")}>
            <div className="muted" style={css("font-size: 11px")}>{tt("报警")}</div>
            <div style={css("display: flex; align-items: baseline; gap: 10px")}>
              <span style={css("font-size: 20px; font-weight: 600")}>{tt("报警中心")}</span>
              <span style={css("font-size: 13px; color: #C42626; font-weight: 600")}>{tt("3 条没确认")}</span>
              <span className="muted" style={css("font-size: 12px")}>{tt("· 1 条已确认还在 · 1 条屏蔽中")}</span>
            </div>
          </div>
          <span style={css("flex: 1")}></span>
          <span style={css("display: inline-flex; align-items: center; gap: 6px; font-size: 12.5px; color: #C42626")}>
            <span className="ms" aria-hidden="true" style={css("font-size: 18px; color: #C42626;")}>{"volume_up"}</span>
            {tt("现场蜂鸣器响着")}
          </span>
          <button type="button" className="btn line">
            <span className="ms" aria-hidden="true" style={css("font-size: 18px;")}>{"volume_off"}</span>
            {tt("全部消音")}
          </button>
          <button type="button" className="btn line">
            <span className="ms" aria-hidden="true" style={css("font-size: 18px;")}>{"tune"}</span>
            {tt("报警规则")}
          </button>
        </section>
        <div className="row" style={css("flex: 1 1 auto; min-height: 0; align-items: stretch")}>
          <section className="card" style={css("flex: 1; min-width: 0; display: flex; flex-direction: column; min-height: 0")}>
            <div style={css("display: flex; align-items: center; gap: 12px; margin-bottom: 10px")}>
              <div className="seg" style={css("font-size: 12px")}>
                <button type="button" className="on" style={css("background: var(--text); color: #fff; box-shadow: none")}>{tt("现在的 4")}</button>
                <button type="button" className="" style={css("")}>{tt("历史")}</button>
              </div>
              <div className="seg" style={css("font-size: 12px")}>
                <button type="button" className="on" style={css("background: var(--text); color: #fff; box-shadow: none")}>{tt("全部级别")}</button>
                <button type="button" className="" style={css("")}>{tt("严重 1")}</button>
                <button type="button" className="" style={css("")}>{tt("警告 2")}</button>
                <button type="button" className="" style={css("")}>{tt("提示 1")}</button>
              </div>
              <span style={css("flex: 1")}></span>
              <button type="button" className="link" style={css("color: var(--text); font-size: 12.5px")}>
                <span className="ms" aria-hidden="true" style={css("font-size: 15px;")}>{"done_all"}</span>
                {tt("把看过的都确认")}
              </button>
            </div>
            <div style={css("display: grid; grid-template-columns: 64px minmax(0, 1fr) 150px 150px 150px 170px; gap: 14px; align-items: center; height: 34px; padding: 0 14px; font-size: 11.5px; color: var(--muted); border-bottom: 1px solid var(--line)")}>
              <span>{tt("级别")}</span>
              <span>{tt("什么报警")}</span>
              <span>{tt("现在 / 限值")}</span>
              <span>{tt("从几点 · 多久")}</span>
              <span>{tt("状态")}</span>
              <span></span>
            </div>
            <div style={css("display: grid; grid-template-columns: 64px minmax(0, 1fr) 150px 150px 150px 170px; gap: 14px; align-items: center; min-height: 62px; padding: 0 14px; border-bottom: 1px solid var(--line-soft); background: #F2F3F6; border-radius: 12px; border-bottom-color: transparent;")}>
              <span style={css("display: flex; align-items: center; gap: 8px; font-size: 12.5px; font-weight: 600; color: #C42626")}>
                <span className="blink" style={css("width: 8px; height: 8px; border-radius: 50%; background: #C42626; display: inline-block; flex: none")}></span>
                {tt("严重")}
              </span>
              <div style={css("min-width: 0")}>
                <div style={css("font-size: 14px; font-weight: 700")}>{tt("T1 超上限")}</div>
                <div style={css("font-size: 12px; color: var(--muted)")}>{tt("碳化硅微反应器")}</div>
              </div>
              <span style={css("font-size: 12.5px")}>
                <b className="mono" style={css("color: #C42626")}>{"82.4"}</b>
                {" / 80 ℃"}
              </span>
              <div style={css("font-size: 12.5px")}>
                <div className="mono">{"14:41:48"}</div>
                <div style={css("font-size: 11px; color: var(--muted)")}>{tt("已 1 min 12 s")}</div>
              </div>
              <div style={css("font-size: 12.5px; color: #C42626; font-weight: 600")}>{tt("没确认")}</div>
              <div style={css("display: flex; align-items: center; gap: 6px; justify-content: flex-end")}>
                <button type="button" className="btn line" style={css("height: 32px; padding: 0 12px; font-size: 12.5px")}>
                  <span className="ms" aria-hidden="true" style={css("font-size: 16px;")}>{"done"}</span>
                  {tt("确认")}
                </button>
                <button type="button" title={tt("屏蔽")} aria-label={tt("屏蔽")} style={css("width: 32px; height: 32px; display: inline-flex; align-items: center; justify-content: center; color: var(--slate)")}>
                  <span className="ms line" aria-hidden="true" style={css("font-size: 18px;")}>{"notifications_paused"}</span>
                </button>
              </div>
            </div>
            <div style={css("display: grid; grid-template-columns: 64px minmax(0, 1fr) 150px 150px 150px 170px; gap: 14px; align-items: center; min-height: 62px; padding: 0 14px; border-bottom: 1px solid var(--line-soft); ")}>
              <span style={css("display: flex; align-items: center; gap: 8px; font-size: 12.5px; font-weight: 600; color: #BA7517")}>
                <span className="blink" style={css("width: 8px; height: 8px; border-radius: 50%; background: #BA7517; display: inline-block; flex: none")}></span>
                {tt("警告")}
              </span>
              <div style={css("min-width: 0")}>
                <div style={css("font-size: 14px; font-weight: 700")}>{tt("通讯中断")}</div>
                <div style={css("font-size: 12px; color: var(--muted)")}>{tt("高压反应釜")}</div>
              </div>
              <span style={css("font-size: 12.5px")}><span style={css("color: var(--faint)")}>{"—"}</span></span>
              <div style={css("font-size: 12.5px")}>
                <div className="mono">{"14:43:08"}</div>
                <div style={css("font-size: 11px; color: var(--muted)")}>{tt("已 12 s")}</div>
              </div>
              <div style={css("font-size: 12.5px; color: #BA7517; font-weight: 600")}>{tt("没确认")}</div>
              <div style={css("display: flex; align-items: center; gap: 6px; justify-content: flex-end")}>
                <button type="button" className="btn line" style={css("height: 32px; padding: 0 12px; font-size: 12.5px")}>
                  <span className="ms" aria-hidden="true" style={css("font-size: 16px;")}>{"done"}</span>
                  {tt("确认")}
                </button>
                <button type="button" title={tt("屏蔽")} aria-label={tt("屏蔽")} style={css("width: 32px; height: 32px; display: inline-flex; align-items: center; justify-content: center; color: var(--slate)")}>
                  <span className="ms line" aria-hidden="true" style={css("font-size: 18px;")}>{"notifications_paused"}</span>
                </button>
              </div>
            </div>
            <div style={css("display: grid; grid-template-columns: 64px minmax(0, 1fr) 150px 150px 150px 170px; gap: 14px; align-items: center; min-height: 62px; padding: 0 14px; border-bottom: 1px solid var(--line-soft); ")}>
              <span style={css("display: flex; align-items: center; gap: 8px; font-size: 12.5px; font-weight: 600; color: #BA7517")}>
                <span className="" style={css("width: 8px; height: 8px; border-radius: 50%; background: #BA7517; display: inline-block; flex: none")}></span>
                {tt("警告")}
              </span>
              <div style={css("min-width: 0")}>
                <div style={css("font-size: 14px; font-weight: 600")}>{tt("出口压力偏高")}</div>
                <div style={css("font-size: 12px; color: var(--muted)")}>{tt("HT-CFP100 柱塞泵")}</div>
              </div>
              <span style={css("font-size: 12.5px")}>
                <b className="mono" style={css("color: #BA7517")}>{"9.4"}</b>
                {" / 9.0 MPa"}
              </span>
              <div style={css("font-size: 12.5px")}>
                <div className="mono">{"14:38:20"}</div>
                <div style={css("font-size: 11px; color: var(--muted)")}>{tt("已 4 min 40 s")}</div>
              </div>
              <div style={css("font-size: 12.5px; color: var(--text-2); font-weight: 400")}>
                {tt("已确认")}
                <div style={css("font-size: 11px; color: var(--muted)")}>{tt("张工 14:39")}</div>
              </div>
              <div style={css("display: flex; align-items: center; gap: 6px; justify-content: flex-end")}>
                <button type="button" title={tt("屏蔽")} aria-label={tt("屏蔽")} style={css("width: 32px; height: 32px; display: inline-flex; align-items: center; justify-content: center; color: var(--slate); margin-left: auto")}>
                  <span className="ms line" aria-hidden="true" style={css("font-size: 18px;")}>{"notifications_paused"}</span>
                </button>
              </div>
            </div>
            <div style={css("display: grid; grid-template-columns: 64px minmax(0, 1fr) 150px 150px 150px 170px; gap: 14px; align-items: center; min-height: 62px; padding: 0 14px; border-bottom: 1px solid var(--line-soft); ")}>
              <span style={css("display: flex; align-items: center; gap: 8px; font-size: 12.5px; font-weight: 600; color: #4B5160")}>
                <span className="" style={css("width: 8px; height: 8px; border-radius: 50%; background: #4B5160; display: inline-block; flex: none")}></span>
                {tt("提示")}
              </span>
              <div style={css("min-width: 0")}>
                <div style={css("font-size: 14px; font-weight: 700")}>{tt("水温高于设定")}</div>
                <div style={css("font-size: 12px; color: var(--muted)")}>{tt("冷水机")}</div>
              </div>
              <span style={css("font-size: 12.5px")}>
                <b className="mono">{"18.6"}</b>
                {" / 18.0 ℃"}
              </span>
              <div style={css("font-size: 12.5px")}>
                <div className="mono">{"14:12:05"}</div>
                <div style={css("font-size: 11px; color: var(--muted)")}>{tt("已恢复")}</div>
              </div>
              <div style={css("font-size: 12.5px; color: var(--text-2); font-weight: 600")}>
                {tt("已恢复，没确认")}
                <div style={css("font-size: 11px; color: var(--muted)")}>{tt("14:30 恢复")}</div>
              </div>
              <div style={css("display: flex; align-items: center; gap: 6px; justify-content: flex-end")}>
                <button type="button" className="btn line" style={css("height: 32px; padding: 0 12px; font-size: 12.5px")}>
                  <span className="ms" aria-hidden="true" style={css("font-size: 16px;")}>{"done"}</span>
                  {tt("确认")}
                </button>
                <button type="button" title={tt("屏蔽")} aria-label={tt("屏蔽")} style={css("width: 32px; height: 32px; display: inline-flex; align-items: center; justify-content: center; color: var(--slate)")}>
                  <span className="ms line" aria-hidden="true" style={css("font-size: 18px;")}>{"notifications_paused"}</span>
                </button>
              </div>
            </div>
            <div style={css("display: flex; align-items: baseline; gap: 8px; margin-top: 18px; padding: 0 14px 6px")}>
              <span style={css("font-size: 13px; font-weight: 600")}>{tt("屏蔽中")}</span>
              <span className="muted" style={css("font-size: 12px")}>{tt("1 条 · 到时间会自动恢复")}</span>
            </div>
            <div style={css("display: grid; grid-template-columns: 64px minmax(0, 1fr) 150px 150px 150px 170px; gap: 14px; align-items: center; min-height: 54px; padding: 0 14px; border-top: 1px solid var(--line-soft); color: var(--text-2)")}>
              <span style={css("display: flex; align-items: center; gap: 8px; font-size: 12.5px")}>
                <span className="ms line" aria-hidden="true" style={css("font-size: 16px; color: var(--muted);")}>{"notifications_paused"}</span>
                {tt("警告")}
              </span>
              <div>
                <div style={css("font-size: 13.5px; font-weight: 600")}>{tt("3 号通道堵转")}</div>
                <div style={css("font-size: 12px; color: var(--muted)")}>{tt("八通道蠕动泵")}</div>
              </div>
              <span style={css("font-size: 12.5px; color: var(--faint)")}>{"—"}</span>
              <div style={css("font-size: 12.5px")}>
                <div className="mono">{tt("屏蔽到 16:00")}</div>
                <div style={css("font-size: 11px; color: var(--muted)")}>{tt("还有 1 h 17 min")}</div>
              </div>
              <div style={css("font-size: 12px")}>
                <div>{tt("李工 13:40")}</div>
                <div style={css("color: var(--muted)")}>{tt("「这路今天不用」")}</div>
              </div>
              <div style={css("display: flex; justify-content: flex-end")}>
                <button type="button" className="link" style={css("color: var(--text); font-size: 12.5px")}>{tt("提前恢复")}</button>
              </div>
            </div>
            <span style={css("flex: 1")}></span>
            <div style={css("font-size: 11.5px; color: var(--faint); padding-top: 10px; border-top: 1px solid var(--line-soft)")}>{tt("按级别排，同级别新的在上。报警恢复了也要有人确认才会从这里拿走，免得没人看到就过去了。")}</div>
          </section>
          <section className="card" style={css("width: 420px; flex: none; display: flex; flex-direction: column; min-height: 0")}>
            <div style={css("display: flex; align-items: center; gap: 8px; font-size: 12.5px; font-weight: 600; color: #C42626")}>
              <span className="blink" style={css("width: 8px; height: 8px; border-radius: 50%; background: #C42626; display: inline-block; flex: none")}></span>
              {tt("严重 · 没确认")}
            </div>
            <div style={css("font-size: 18px; font-weight: 600; margin-top: 4px")}>{tt("碳化硅 T1 超上限")}</div>
            <div style={css("display: flex; align-items: baseline; gap: 8px; margin: 6px 0 2px")}>
              <span style={css("font-family: Poppins, 'Noto Sans SC', sans-serif; font-variant-numeric: tabular-nums; letter-spacing: -0.02em; font-size: 34px; font-weight: 500; color: #C42626")}>{"82.4"}</span>
              <span style={css("color: #C42626")}>{"℃"}</span>
              <span className="muted" style={css("font-size: 12.5px")}>{tt("上限 80 · 已 1 min 12 s")}</span>
            </div>
            <svg width="380" height="150" aria-hidden="true" style={css("display: block")}>
              <line x1="30" y1="130" x2="372" y2="130" stroke="#EEF0F3" />
              <text x="24" y="134" textAnchor="end" fontSize="10" fill="#9AA1AC" fontFamily="JetBrains Mono, monospace">{"70"}</text>
              <line x1="30" y1="68" x2="372" y2="68" stroke="#EEF0F3" />
              <text x="24" y="72" textAnchor="end" fontSize="10" fill="#9AA1AC" fontFamily="JetBrains Mono, monospace">{"78"}</text>
              <line x1="30" y1="6" x2="372" y2="6" stroke="#EEF0F3" />
              <text x="24" y="10" textAnchor="end" fontSize="10" fill="#9AA1AC" fontFamily="JetBrains Mono, monospace">{"86"}</text>
              <rect x="271.7" y="6" width="100.3" height="124" fill="#FCEBEB" opacity=".6" />
              <line x1="30" y1="52.5" x2="372" y2="52.5" stroke="#C42626" strokeDasharray="5 4" />
              <text x="34" y="48.5" fontSize="10" fill="#C42626">{tt("报警 80")}</text>
              <line x1="30" y1="68.0" x2="372" y2="68.0" stroke="#9AA1AC" strokeDasharray="2 3" />
              <text x="34" y="80.0" fontSize="10" fill="#6B7280">{tt("回到 78 以下才解除")}</text>
              <polyline points="30.0,83.5 35.7,82.6 41.4,81.9 47.1,81.6 52.8,81.7 58.5,82.3 64.2,83.2 69.9,84.2 75.6,85.0 81.3,85.4 87.0,85.4 92.7,84.9 98.4,84.0 104.1,83.1 109.8,82.2 115.5,81.7 121.2,81.6 126.9,82.0 132.6,82.7 138.3,83.6 144.0,84.6 149.7,85.2 155.4,85.4 161.1,85.2 166.8,84.5 172.5,83.6 178.2,82.7 183.9,81.9 189.6,81.6 195.3,81.7 201.0,82.2 206.7,83.1 212.4,83.5 218.1,82.2 223.8,80.1 229.5,77.6 235.2,74.6 240.9,71.4 246.6,67.9 252.3,64.1 258.0,60.1 263.7,55.9 269.4,51.6 275.1,47.0 280.8,42.3 286.5,37.4 292.2,33.8 297.9,34.9 303.6,35.4 309.3,35.2 315.0,34.2 320.7,33.1 326.4,32.4 332.1,32.5 337.8,33.4 343.5,34.5 349.2,35.3 354.9,35.4 360.6,34.6 366.3,33.5 372.0,32.6" fill="none" stroke="#16181D" strokeWidth="2" />
              <line x1="271.7" y1="6" x2="271.7" y2="130" stroke="#C42626" />
              <text x="30" y="146" textAnchor="middle" fontSize="10" fill="#9AA1AC" fontFamily="JetBrains Mono, monospace">{"14:28"}</text>
              <text x="201" y="146" textAnchor="middle" fontSize="10" fill="#9AA1AC" fontFamily="JetBrains Mono, monospace">{"14:35"}</text>
              <text x="372" y="146" textAnchor="middle" fontSize="10" fill="#9AA1AC" fontFamily="JetBrains Mono, monospace">{"14:43"}</text>
            </svg>
            <div style={css("display: flex; align-items: baseline; gap: 10px; padding: 7px 0; border-bottom: 1px solid var(--line-soft); font-size: 12.5px")}>
              <span style={css("color: var(--muted); white-space: nowrap")}>{tt("规则")}</span>
              <span style={css("flex: 1")}></span>
              <span style={css("color: var(--text); font-weight: 500; text-align: right")}>{tt("T1 超过 80 ℃ 持续 5 s 就报，回到 78 以下才解除")}</span>
            </div>
            <div style={css("display: flex; align-items: baseline; gap: 10px; padding: 7px 0; border-bottom: 1px solid var(--line-soft); font-size: 12.5px")}>
              <span style={css("color: var(--muted); white-space: nowrap")}>{tt("当时在跑")}</span>
              <span style={css("flex: 1")}></span>
              <span style={css("color: var(--text); font-weight: 500; text-align: right")}>{tt("升温后连续反应 · 第 2 遍 · 读温度")}</span>
            </div>
            <div style={css("display: flex; align-items: baseline; gap: 10px; padding: 7px 0; border-bottom: 1px solid var(--line-soft); font-size: 12.5px")}>
              <span style={css("color: var(--muted); white-space: nowrap")}>{tt("自动做了什么")}</span>
              <span style={css("flex: 1")}></span>
              <span style={css("color: var(--text); font-weight: 500; text-align: right")}>{tt("没停流程（自动停下设的是 90 ℃）")}</span>
            </div>
            <div style={css("display: flex; align-items: baseline; gap: 10px; padding: 7px 0; border-bottom: 1px solid var(--line-soft); font-size: 12.5px")}>
              <span style={css("color: var(--muted); white-space: nowrap")}>{tt("今天第几次")}</span>
              <span style={css("flex: 1")}></span>
              <span style={css("color: var(--text); font-weight: 500; text-align: right")}>{tt("第 2 次 · 上次 14:36，持续 2 min")}</span>
            </div>
            <div style={css("display: flex; align-items: baseline; gap: 10px; padding: 7px 0; border-bottom: 1px solid var(--line-soft); font-size: 12.5px")}>
              <span style={css("color: var(--muted); white-space: nowrap")}>{tt("现场蜂鸣器")}</span>
              <span style={css("flex: 1")}></span>
              <span style={css("color: var(--text); font-weight: 500; text-align: right")}><span style={css("color: #C42626")}>{tt("响着")}</span></span>
            </div>
            <span style={css("flex: 1")}></span>
            <div style={css("font-size: 11.5px; color: var(--faint); padding: 10px 0")}>{tt("确认 = 我看到了，不会让报警消失；T1 降回 78 以下才算恢复。")}</div>
            <div style={css("display: flex; align-items: center; gap: 10px")}>
              <button type="button" className="btn line">
                <span className="ms" aria-hidden="true" style={css("font-size: 18px;")}>{"volume_off"}</span>
                {tt("消音")}
              </button>
              <button type="button" className="btn line">
                <span className="ms" aria-hidden="true" style={css("font-size: 18px;")}>{"notifications_paused"}</span>
                {tt("屏蔽…")}
              </button>
              <span style={css("flex: 1")}></span>
              <button type="button" className="btn primary" style={css("background: var(--text)")}>
                <span className="ms" aria-hidden="true" style={css("font-size: 18px;")}>{"done"}</span>
                {tt("确认")}
              </button>
            </div>
          </section>
        </div>
      </main>
      {" "}
      <button type="button" style={css("position: absolute; left: 22px; bottom: 18px; display: flex; align-items: center; gap: 8px")} title={tt("小桐助手")}>
        <svg data-xt="" width="40" height="56" viewBox="0 0 40 56" shapeRendering="crispEdges" role="img" aria-label={tt("小桐")} style={css("display: block")}>
          <rect x="12" y="0" width="16" height="2" fill="#16181D" />
          <rect x="8" y="2" width="4" height="2" fill="#16181D" />
          <rect x="12" y="2" width="2" height="2" fill="#3A3D44" />
          <rect x="14" y="2" width="12" height="2" fill="#16181D" />
          <rect x="26" y="2" width="2" height="2" fill="#3A3D44" />
          <rect x="28" y="2" width="4" height="2" fill="#16181D" />
          <rect x="6" y="4" width="4" height="2" fill="#16181D" />
          <rect x="10" y="4" width="20" height="2" fill="#C8262B" />
          <rect x="30" y="4" width="4" height="2" fill="#16181D" />
          <rect x="4" y="6" width="4" height="2" fill="#16181D" />
          <rect x="8" y="6" width="2" height="2" fill="#C8262B" />
          <rect x="10" y="6" width="20" height="2" fill="#16181D" />
          <rect x="30" y="6" width="2" height="2" fill="#C8262B" />
          <rect x="32" y="6" width="4" height="2" fill="#16181D" />
          <rect x="0" y="8" width="2" height="2" fill="#16181D" />
          <rect x="4" y="8" width="4" height="2" fill="#16181D" />
          <rect x="8" y="8" width="2" height="2" fill="#C8262B" />
          <rect x="10" y="8" width="2" height="2" fill="#16181D" />
          <rect x="12" y="8" width="2" height="2" fill="#FFFFFF" />
          <rect x="14" y="8" width="2" height="2" fill="#16181D" />
          <rect x="16" y="8" width="2" height="2" fill="#FFFFFF" />
          <rect x="18" y="8" width="2" height="2" fill="#16181D" />
          <rect x="20" y="8" width="2" height="2" fill="#FFFFFF" />
          <rect x="22" y="8" width="2" height="2" fill="#16181D" />
          <rect x="24" y="8" width="4" height="2" fill="#FFFFFF" />
          <rect x="28" y="8" width="2" height="2" fill="#16181D" />
          <rect x="30" y="8" width="2" height="2" fill="#C8262B" />
          <rect x="32" y="8" width="4" height="2" fill="#16181D" />
          <rect x="38" y="8" width="2" height="2" fill="#16181D" />
          <rect x="0" y="10" width="2" height="2" fill="#16181D" />
          <rect x="4" y="10" width="4" height="2" fill="#16181D" />
          <rect x="8" y="10" width="2" height="2" fill="#C8262B" />
          <rect x="10" y="10" width="20" height="2" fill="#16181D" />
          <rect x="30" y="10" width="2" height="2" fill="#C8262B" />
          <rect x="32" y="10" width="4" height="2" fill="#16181D" />
          <rect x="38" y="10" width="2" height="2" fill="#16181D" />
          <rect x="2" y="12" width="6" height="2" fill="#16181D" />
          <rect x="8" y="12" width="24" height="2" fill="#C8262B" />
          <rect x="32" y="12" width="6" height="2" fill="#16181D" />
          <rect x="0" y="14" width="2" height="2" fill="#C8262B" />
          <rect x="2" y="14" width="6" height="2" fill="#16181D" />
          <rect x="8" y="14" width="26" height="2" fill="#F4CDAE" />
          <rect x="34" y="14" width="4" height="2" fill="#16181D" />
          <rect x="38" y="14" width="2" height="2" fill="#C8262B" />
          <rect x="0" y="16" width="2" height="2" fill="#C8262B" />
          <rect x="2" y="16" width="4" height="2" fill="#16181D" />
          <rect x="6" y="16" width="2" height="2" fill="#F4CDAE" />
          <rect x="8" y="16" width="6" height="2" fill="#16181D" />
          <rect x="14" y="16" width="12" height="2" fill="#F4CDAE" />
          <rect x="26" y="16" width="6" height="2" fill="#16181D" />
          <rect x="32" y="16" width="2" height="2" fill="#F4CDAE" />
          <rect x="34" y="16" width="4" height="2" fill="#16181D" />
          <rect x="38" y="16" width="2" height="2" fill="#C8262B" />
          <rect x="0" y="18" width="2" height="2" fill="#C8262B" />
          <rect x="2" y="18" width="4" height="2" fill="#16181D" />
          <rect x="6" y="18" width="4" height="2" fill="#F4CDAE" />
          <rect x="10" y="18" width="2" height="2" fill="#1E1A1A" />
          <rect x="12" y="18" width="2" height="2" fill="#FFFFFF" />
          <rect x="14" y="18" width="12" height="2" fill="#F4CDAE" />
          <rect x="26" y="18" width="2" height="2" fill="#1E1A1A" />
          <rect x="28" y="18" width="2" height="2" fill="#FFFFFF" />
          <rect x="30" y="18" width="4" height="2" fill="#F4CDAE" />
          <rect x="34" y="18" width="4" height="2" fill="#16181D" />
          <rect x="38" y="18" width="2" height="2" fill="#C8262B" />
          <rect x="0" y="20" width="2" height="2" fill="#C8262B" />
          <rect x="2" y="20" width="4" height="2" fill="#16181D" />
          <rect x="6" y="20" width="4" height="2" fill="#F4CDAE" />
          <rect x="10" y="20" width="4" height="2" fill="#1E1A1A" />
          <rect x="14" y="20" width="12" height="2" fill="#F4CDAE" />
          <rect x="26" y="20" width="4" height="2" fill="#1E1A1A" />
          <rect x="30" y="20" width="4" height="2" fill="#F4CDAE" />
          <rect x="34" y="20" width="4" height="2" fill="#16181D" />
          <rect x="38" y="20" width="2" height="2" fill="#C8262B" />
          <rect x="0" y="22" width="2" height="2" fill="#C8262B" />
          <rect x="2" y="22" width="4" height="2" fill="#16181D" />
          <rect x="6" y="22" width="2" height="2" fill="#E2A98A" />
          <rect x="8" y="22" width="12" height="2" fill="#F4CDAE" />
          <rect x="20" y="22" width="2" height="2" fill="#E2A98A" />
          <rect x="22" y="22" width="10" height="2" fill="#F4CDAE" />
          <rect x="32" y="22" width="2" height="2" fill="#E2A98A" />
          <rect x="34" y="22" width="4" height="2" fill="#16181D" />
          <rect x="38" y="22" width="2" height="2" fill="#C8262B" />
          <rect x="2" y="24" width="6" height="2" fill="#16181D" />
          <rect x="8" y="24" width="10" height="2" fill="#F4CDAE" />
          <rect x="18" y="24" width="4" height="2" fill="#E2A98A" />
          <rect x="22" y="24" width="10" height="2" fill="#F4CDAE" />
          <rect x="32" y="24" width="6" height="2" fill="#16181D" />
          <rect x="4" y="26" width="8" height="2" fill="#16181D" />
          <rect x="12" y="26" width="18" height="2" fill="#F4CDAE" />
          <rect x="30" y="26" width="6" height="2" fill="#16181D" />
          <rect x="8" y="28" width="24" height="2" fill="#16181D" />
          <rect x="14" y="30" width="2" height="2" fill="#16181D" />
          <rect x="16" y="30" width="8" height="2" fill="#C8262B" />
          <rect x="24" y="30" width="2" height="2" fill="#16181D" />
          <rect x="10" y="32" width="8" height="2" fill="#16181D" />
          <rect x="18" y="32" width="4" height="2" fill="#C8262B" />
          <rect x="22" y="32" width="10" height="2" fill="#16181D" />
          <rect x="6" y="34" width="12" height="2" fill="#16181D" />
          <rect x="18" y="34" width="4" height="2" fill="#C8262B" />
          <rect x="22" y="34" width="2" height="2" fill="#16181D" />
          <rect x="24" y="34" width="2" height="2" fill="#FFFFFF" />
          <rect x="26" y="34" width="2" height="2" fill="#C8262B" />
          <rect x="28" y="34" width="2" height="2" fill="#FFFFFF" />
          <rect x="30" y="34" width="6" height="2" fill="#16181D" />
          <rect x="4" y="36" width="14" height="2" fill="#16181D" />
          <rect x="18" y="36" width="4" height="2" fill="#C8262B" />
          <rect x="22" y="36" width="16" height="2" fill="#16181D" />
          <rect x="4" y="38" width="6" height="2" fill="#16181D" />
          <rect x="12" y="38" width="6" height="2" fill="#16181D" />
          <rect x="18" y="38" width="4" height="2" fill="#C8262B" />
          <rect x="22" y="38" width="8" height="2" fill="#16181D" />
          <rect x="32" y="38" width="6" height="2" fill="#16181D" />
          <rect x="4" y="40" width="6" height="2" fill="#C8262B" />
          <rect x="12" y="40" width="18" height="2" fill="#C8262B" />
          <rect x="32" y="40" width="6" height="2" fill="#C8262B" />
          <rect x="4" y="42" width="6" height="2" fill="#7A7F88" />
          <rect x="12" y="42" width="18" height="2" fill="#16181D" />
          <rect x="32" y="42" width="6" height="2" fill="#7A7F88" />
          <rect x="4" y="44" width="2" height="2" fill="#7A7F88" />
          <rect x="6" y="44" width="2" height="2" fill="#3A3D44" />
          <rect x="8" y="44" width="2" height="2" fill="#7A7F88" />
          <rect x="12" y="44" width="18" height="2" fill="#16181D" />
          <rect x="32" y="44" width="2" height="2" fill="#7A7F88" />
          <rect x="34" y="44" width="2" height="2" fill="#3A3D44" />
          <rect x="36" y="44" width="2" height="2" fill="#7A7F88" />
          <rect x="12" y="46" width="8" height="2" fill="#16181D" />
          <rect x="22" y="46" width="8" height="2" fill="#16181D" />
          <rect x="12" y="48" width="4" height="2" fill="#C8262B" />
          <rect x="16" y="48" width="4" height="2" fill="#16181D" />
          <rect x="22" y="48" width="4" height="2" fill="#16181D" />
          <rect x="26" y="48" width="4" height="2" fill="#C8262B" />
          <rect x="10" y="50" width="10" height="2" fill="#C8262B" />
          <rect x="22" y="50" width="10" height="2" fill="#C8262B" />
          <rect x="10" y="52" width="8" height="2" fill="#C8262B" />
          <rect x="18" y="52" width="2" height="2" fill="#16181D" />
          <rect x="22" y="52" width="2" height="2" fill="#16181D" />
          <rect x="24" y="52" width="8" height="2" fill="#C8262B" />
          <rect x="10" y="54" width="10" height="2" fill="#16181D" />
          <rect x="22" y="54" width="10" height="2" fill="#16181D" />
        </svg>
        {" "}
        <span style={css("height: 30px; padding: 0 12px; border-radius: 99px; background: #fff; box-shadow: 0 0 0 1px var(--line); font-size: 12px; color: var(--text-2); display: flex; align-items: center")}>{tt("问点什么")}</span>
      </button>
      {" "}
      <button type="button" data-bell="" title={tt("报警中心")} aria-label={tt("报警中心，3 条没确认")} style={css("position: absolute; right: 22px; bottom: 18px; display: flex; align-items: center; gap: 8px; z-index: 6")}>
        <span style={css("height: 30px; padding: 0 12px; border-radius: 99px; background: #fff; box-shadow: 0 0 0 1px var(--line); font-size: 12px; color: #C42626; font-weight: 600; display: flex; align-items: center")}>{tt("3 条没确认")}</span>
        <span style={css("position: relative; width: 44px; height: 44px; border-radius: 50%; background: #fff; box-shadow: 0 0 0 2px var(--text); display: flex; align-items: center; justify-content: center")}>
          <span className="ms" aria-hidden="true" style={css("font-size: 22px; color: #C42626")}>{"notifications_active"}</span>
          <span style={css("position: absolute; right: -3px; top: -3px; min-width: 18px; height: 18px; border-radius: 9px; background: #C42626; color: #fff; font-size: 11px; font-weight: 600; display: flex; align-items: center; justify-content: center; box-shadow: 0 0 0 2px #fff")}>{"3"}</span>
        </span>
      </button>
    </div>
  );
}

export default function Board(props: any) {
  return <View {...demo(props)} />;
}
