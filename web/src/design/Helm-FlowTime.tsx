// @ts-nocheck
// 由 tools/dc2tsx.py 从设计稿画板「Helm-FlowTime.dc.html」生成，之后可手改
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
          <button type="button" className="on">
            <span className="ic">
              <span className="ms " aria-hidden="true" style={css("font-size: 18px;")}>{"schema"}</span>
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
      <main className="page" style={css("flex: 1 1 auto; min-height: 0")}>
        <section className="card" style={css("display: flex; align-items: center; gap: 16px; flex: none")}>
          <button type="button" className="round line" title={tt("返回")} aria-label={tt("返回")}>
            <span className="ms" aria-hidden="true" style={css("font-size: 20px;")}>{"arrow_back"}</span>
          </button>
          <div style={css("min-width: 0")}>
            <div className="muted" style={css("font-size: 11px")}>{tt("流程设计 / 新建项目_20261209")}</div>
            <div style={css("font-size: 20px; font-weight: 600")}>{tt("升温后连续反应")}</div>
          </div>
          <span style={css("display: inline-flex; align-items: center; gap: 8px; height: 32px; padding: 0 12px 0 6px; border-radius: 99px; background: var(--track); font-size: 12px; color: var(--text-2); margin-left: 8px")}>
            <span style={css("width: 22px; height: 22px; border-radius: 50%; background: #fff; display: inline-flex; align-items: center; justify-content: center")}>
              <span className="ms" aria-hidden="true" style={css("font-size: 14px; color: #16181D;")}>{"account_tree"}</span>
            </span>
            {tt("用的设备来自工艺画布 · 6 台")}
          </span>
          <span style={css("flex: 1")}></span>
          <div style={css("font-size: 12px; line-height: 1.7")}>
            <div style={css("display: flex; align-items: center; gap: 6px")}>
              <span className="ms line" aria-hidden="true" style={css("font-size: 16px; color: var(--muted);")}>{"format_list_numbered"}</span>
              <b className="mono">{tt("12 步")}</b>
              <span className="muted">{tt("· 3 个变量")}</span>
            </div>
            <div style={css("display: flex; align-items: center; gap: 6px; color: var(--text-2)")}>
              <span className="ms" aria-hidden="true" style={css("font-size: 16px; color: var(--green);")}>{"check_circle"}</span>
              {tt("检查通过")}
            </div>
          </div>
          <button type="button" className="round line" title={tt("撤销")} aria-label={tt("撤销")}>
            <span className="ms" aria-hidden="true" style={css("font-size: 20px;")}>{"undo"}</span>
          </button>
          <button type="button" className="round line" title={tt("重做")} aria-label={tt("重做")} disabled style={css("opacity: .45")}>
            <span className="ms" aria-hidden="true" style={css("font-size: 20px;")}>{"redo"}</span>
          </button>
          <button type="button" className="btn line">
            <span className="ms" aria-hidden="true" style={css("font-size: 18px;")}>{"science"}</span>
            {tt("模拟跑一遍")}
          </button>
          <button type="button" className="btn primary" style={css("background: var(--text)")}>
            <span className="ms" aria-hidden="true" style={css("font-size: 18px;")}>{"check"}</span>
            {tt("保存，回到工艺")}
          </button>
        </section>
        <div className="row" style={css("flex: 1 1 auto; min-height: 0; align-items: stretch")}>
          <section className="card" style={css("width: 330px; flex: none; display: flex; flex-direction: column; min-height: 0; padding-bottom: 0")}>
            <div style={css("display: flex; align-items: center; margin-bottom: 10px")}>
              <h3 style={css("margin: 0; flex: 1")}>{tt("指令")}</h3>
              <span className="muted" style={css("font-size: 12px")}>{tt("只列画布上有的设备")}</span>
            </div>
            <div className="pv" style={css("margin-bottom: 2px")}>
              <span className="ms line" aria-hidden="true" style={css("font-size: 18px; color: var(--muted);")}>{"search"}</span>
              <input placeholder={tt("搜指令")} aria-label={tt("搜指令")} style={css("font-family: inherit; font-weight: 400")} />
            </div>
            <div style={css("flex: 1; min-height: 0; overflow: hidden")}>
              <div style={css("display: flex; align-items: center; gap: 10px; padding: 12px 4px 8px")}>
                <span style={css("width: 34px; height: 34px; border-radius: 50%; box-shadow: inset 0 0 0 1.5px var(--edge); display: flex; align-items: center; justify-content: center; background: #fff; flex: none")}>
                  <img src="/design/plunger-pump.png" alt="" style={css("max-width: 26px; max-height: 24px; object-fit: contain")} />
                </span>
                <div>
                  <div style={css("font-size: 13px; font-weight: 600")}>{tt("HT-CFP100 柱塞泵")}</div>
                  <div style={css("font-size: 11px; color: var(--muted)")}>{tt("设备自己做")}</div>
                </div>
              </div>
              <div style={css("display: grid; grid-template-columns: repeat(4, 1fr); gap: 8px 2px")}>
                <button type="button" style={css("display: flex; flex-direction: column; align-items: center; gap: 5px; padding: 4px 0; border-radius: 10px")}>
                  <span style={css("width: 42px; height: 42px; border-radius: 50%; background: #fff; box-shadow: inset 0 0 0 1.5px #DADDE3; display: inline-flex; align-items: center; justify-content: center; flex: none")}>
                    <span className="ms" aria-hidden="true" style={css("font-size: 21.0px; color: #16181D;")}>{"speed"}</span>
                  </span>
                  <span style={css("font-size: 11.5px; color: var(--text-2); text-align: center; line-height: 1.25")}>{tt("设流速")}</span>
                </button>
                <button type="button" style={css("display: flex; flex-direction: column; align-items: center; gap: 5px; padding: 4px 0; border-radius: 10px")}>
                  <span style={css("width: 42px; height: 42px; border-radius: 50%; background: #fff; box-shadow: inset 0 0 0 1.5px #DADDE3; display: inline-flex; align-items: center; justify-content: center; flex: none")}>
                    <span className="ms" aria-hidden="true" style={css("font-size: 21.0px; color: #16181D;")}>{"play_arrow"}</span>
                  </span>
                  <span style={css("font-size: 11.5px; color: var(--text-2); text-align: center; line-height: 1.25")}>{tt("启动")}</span>
                </button>
                <button type="button" style={css("display: flex; flex-direction: column; align-items: center; gap: 5px; padding: 4px 0; border-radius: 10px")}>
                  <span style={css("width: 42px; height: 42px; border-radius: 50%; background: #fff; box-shadow: inset 0 0 0 1.5px #DADDE3; display: inline-flex; align-items: center; justify-content: center; flex: none")}>
                    <span className="ms" aria-hidden="true" style={css("font-size: 21.0px; color: #16181D;")}>{"stop"}</span>
                  </span>
                  <span style={css("font-size: 11.5px; color: var(--text-2); text-align: center; line-height: 1.25")}>{tt("停止")}</span>
                </button>
                <button type="button" style={css("display: flex; flex-direction: column; align-items: center; gap: 5px; padding: 4px 0; border-radius: 10px")}>
                  <span style={css("width: 42px; height: 42px; border-radius: 50%; background: #fff; box-shadow: inset 0 0 0 1.5px #DADDE3; display: inline-flex; align-items: center; justify-content: center; flex: none")}>
                    <span className="ms" aria-hidden="true" style={css("font-size: 21.0px; color: #16181D;")}>{"compress"}</span>
                  </span>
                  <span style={css("font-size: 11.5px; color: var(--text-2); text-align: center; line-height: 1.25")}>{tt("读压力")}</span>
                </button>
              </div>
              <div style={css("display: flex; align-items: center; gap: 10px; padding: 12px 4px 8px")}>
                <span style={css("width: 34px; height: 34px; border-radius: 50%; box-shadow: inset 0 0 0 1.5px var(--edge); display: flex; align-items: center; justify-content: center; background: #fff; flex: none")}>
                  <img src="/design/tube-furnace.png" alt="" style={css("max-width: 26px; max-height: 24px; object-fit: contain")} />
                </span>
                <div>
                  <div style={css("font-size: 13px; font-weight: 600")}>{tt("管式高温炉")}</div>
                  <div style={css("font-size: 11px; color: var(--muted)")}>{tt("设备自己做")}</div>
                </div>
              </div>
              <div style={css("display: grid; grid-template-columns: repeat(4, 1fr); gap: 8px 2px")}>
                <button type="button" style={css("display: flex; flex-direction: column; align-items: center; gap: 5px; padding: 4px 0; border-radius: 10px")}>
                  <span style={css("width: 42px; height: 42px; border-radius: 50%; background: #fff; box-shadow: inset 0 0 0 1.5px #DADDE3; display: inline-flex; align-items: center; justify-content: center; flex: none")}>
                    <span className="ms" aria-hidden="true" style={css("font-size: 21.0px; color: #16181D;")}>{"device_thermostat"}</span>
                  </span>
                  <span style={css("font-size: 11.5px; color: var(--text-2); text-align: center; line-height: 1.25")}>{tt("升温到")}</span>
                </button>
                <button type="button" style={css("display: flex; flex-direction: column; align-items: center; gap: 5px; padding: 4px 0; border-radius: 10px")}>
                  <span style={css("width: 42px; height: 42px; border-radius: 50%; background: #fff; box-shadow: inset 0 0 0 1.5px #DADDE3; display: inline-flex; align-items: center; justify-content: center; flex: none")}>
                    <span className="ms" aria-hidden="true" style={css("font-size: 21.0px; color: #16181D;")}>{"thermometer"}</span>
                  </span>
                  <span style={css("font-size: 11.5px; color: var(--text-2); text-align: center; line-height: 1.25")}>{tt("等到温度")}</span>
                </button>
                <button type="button" style={css("display: flex; flex-direction: column; align-items: center; gap: 5px; padding: 4px 0; border-radius: 10px")}>
                  <span style={css("width: 42px; height: 42px; border-radius: 50%; background: #fff; box-shadow: inset 0 0 0 1.5px #DADDE3; display: inline-flex; align-items: center; justify-content: center; flex: none")}>
                    <span className="ms" aria-hidden="true" style={css("font-size: 21.0px; color: #16181D;")}>{"local_fire_department"}</span>
                  </span>
                  <span style={css("font-size: 11.5px; color: var(--text-2); text-align: center; line-height: 1.25")}>{tt("保温")}</span>
                </button>
                <button type="button" style={css("display: flex; flex-direction: column; align-items: center; gap: 5px; padding: 4px 0; border-radius: 10px")}>
                  <span style={css("width: 42px; height: 42px; border-radius: 50%; background: #fff; box-shadow: inset 0 0 0 1.5px #DADDE3; display: inline-flex; align-items: center; justify-content: center; flex: none")}>
                    <span className="ms" aria-hidden="true" style={css("font-size: 21.0px; color: #16181D;")}>{"mode_cool"}</span>
                  </span>
                  <span style={css("font-size: 11.5px; color: var(--text-2); text-align: center; line-height: 1.25")}>{tt("停止加热")}</span>
                </button>
              </div>
              <div style={css("display: flex; align-items: center; gap: 10px; padding: 12px 4px 8px")}>
                <span style={css("width: 34px; height: 34px; border-radius: 50%; box-shadow: inset 0 0 0 1.5px var(--edge); display: flex; align-items: center; justify-content: center; background: #fff; flex: none")}>
                  <img src="/design/sic-reactor.png" alt="" style={css("max-width: 26px; max-height: 24px; object-fit: contain")} />
                </span>
                <div>
                  <div style={css("font-size: 13px; font-weight: 600")}>{tt("碳化硅微反应器")}</div>
                  <div style={css("font-size: 11px; color: var(--muted)")}>{tt("设备自己做")}</div>
                </div>
              </div>
              <div style={css("display: grid; grid-template-columns: repeat(4, 1fr); gap: 8px 2px")}>
                <button type="button" style={css("display: flex; flex-direction: column; align-items: center; gap: 5px; padding: 4px 0; border-radius: 10px")}>
                  <span style={css("width: 42px; height: 42px; border-radius: 50%; background: #fff; box-shadow: inset 0 0 0 1.5px #DADDE3; display: inline-flex; align-items: center; justify-content: center; flex: none")}>
                    <span className="ms" aria-hidden="true" style={css("font-size: 21.0px; color: #16181D;")}>{"thermostat"}</span>
                  </span>
                  <span style={css("font-size: 11.5px; color: var(--text-2); text-align: center; line-height: 1.25")}>{tt("读温度")}</span>
                </button>
                <button type="button" style={css("display: flex; flex-direction: column; align-items: center; gap: 5px; padding: 4px 0; border-radius: 10px")}>
                  <span style={css("width: 42px; height: 42px; border-radius: 50%; background: #fff; box-shadow: inset 0 0 0 1.5px #DADDE3; display: inline-flex; align-items: center; justify-content: center; flex: none")}>
                    <span className="ms" aria-hidden="true" style={css("font-size: 21.0px; color: #16181D;")}>{"tune"}</span>
                  </span>
                  <span style={css("font-size: 11.5px; color: var(--text-2); text-align: center; line-height: 1.25")}>{tt("设背压")}</span>
                </button>
                <button type="button" style={css("display: flex; flex-direction: column; align-items: center; gap: 5px; padding: 4px 0; border-radius: 10px")}>
                  <span style={css("width: 42px; height: 42px; border-radius: 50%; background: #fff; box-shadow: inset 0 0 0 1.5px #DADDE3; display: inline-flex; align-items: center; justify-content: center; flex: none")}>
                    <span className="ms" aria-hidden="true" style={css("font-size: 21.0px; color: #16181D;")}>{"restart_alt"}</span>
                  </span>
                  <span style={css("font-size: 11.5px; color: var(--text-2); text-align: center; line-height: 1.25")}>{tt("报警复位")}</span>
                </button>
                <button type="button" style={css("display: flex; flex-direction: column; align-items: center; gap: 5px; padding: 4px 0; border-radius: 10px")}>
                  <span style={css("width: 42px; height: 42px; border-radius: 50%; background: #fff; box-shadow: inset 0 0 0 1.5px #DADDE3; display: inline-flex; align-items: center; justify-content: center; flex: none")}>
                    <span className="ms" aria-hidden="true" style={css("font-size: 21.0px; color: #16181D;")}>{"volume_off"}</span>
                  </span>
                  <span style={css("font-size: 11.5px; color: var(--text-2); text-align: center; line-height: 1.25")}>{tt("消音")}</span>
                </button>
              </div>
              <div style={css("display: flex; align-items: center; gap: 10px; padding: 12px 4px 8px")}>
                <span style={css("width: 34px; height: 34px; border-radius: 50%; background: #16181D; display: inline-flex; align-items: center; justify-content: center; flex: none")}>
                  <span className="ms" aria-hidden="true" style={css("font-size: 17.0px; color: #fff;")}>{"call_split"}</span>
                </span>
                <div>
                  <div style={css("font-size: 13px; font-weight: 600")}>{tt("逻辑")}</div>
                  <div style={css("font-size: 11px; color: var(--muted)")}>{tt("电脑判断")}</div>
                </div>
              </div>
              <div style={css("display: grid; grid-template-columns: repeat(4, 1fr); gap: 8px 2px")}>
                <button type="button" style={css("display: flex; flex-direction: column; align-items: center; gap: 5px; padding: 4px 0; border-radius: 10px")}>
                  <span style={css("width: 42px; height: 42px; display: inline-flex; align-items: center; justify-content: center; flex: none")}>
                    <span style={css("width: 30px; height: 30px; background: #16181D; border-radius: 6px; transform: rotate(45deg); display: inline-flex; align-items: center; justify-content: center")}>
                      <span style={css("transform: rotate(-45deg); display: inline-flex")}>
                        <span className="ms" aria-hidden="true" style={css("font-size: 17.64px; color: #fff;")}>{"question_mark"}</span>
                      </span>
                    </span>
                  </span>
                  <span style={css("font-size: 11.5px; color: var(--text-2); text-align: center; line-height: 1.25")}>{tt("如果…否则")}</span>
                </button>
                <button type="button" style={css("display: flex; flex-direction: column; align-items: center; gap: 5px; padding: 4px 0; border-radius: 10px")}>
                  <span style={css("width: 42px; height: 42px; border-radius: 50%; background: #16181D; display: inline-flex; align-items: center; justify-content: center; flex: none")}>
                    <span className="ms" aria-hidden="true" style={css("font-size: 21.0px; color: #fff;")}>{"repeat"}</span>
                  </span>
                  <span style={css("font-size: 11.5px; color: var(--text-2); text-align: center; line-height: 1.25")}>{tt("重复 N 次")}</span>
                </button>
                <button type="button" style={css("display: flex; flex-direction: column; align-items: center; gap: 5px; padding: 4px 0; border-radius: 10px")}>
                  <span style={css("width: 42px; height: 42px; border-radius: 50%; background: #16181D; display: inline-flex; align-items: center; justify-content: center; flex: none")}>
                    <span className="ms" aria-hidden="true" style={css("font-size: 21.0px; color: #fff;")}>{"call_split"}</span>
                  </span>
                  <span style={css("font-size: 11.5px; color: var(--text-2); text-align: center; line-height: 1.25")}>{tt("两路同时")}</span>
                </button>
                <button type="button" style={css("display: flex; flex-direction: column; align-items: center; gap: 5px; padding: 4px 0; border-radius: 10px")}>
                  <span style={css("width: 42px; height: 42px; border-radius: 50%; background: #16181D; display: inline-flex; align-items: center; justify-content: center; flex: none")}>
                    <span className="ms" aria-hidden="true" style={css("font-size: 21.0px; color: #fff;")}>{"hourglass_top"}</span>
                  </span>
                  <span style={css("font-size: 11.5px; color: var(--text-2); text-align: center; line-height: 1.25")}>{tt("等到条件成立")}</span>
                </button>
              </div>
              <div style={css("display: flex; align-items: center; gap: 10px; padding: 12px 4px 8px")}>
                <span style={css("width: 34px; height: 34px; border-radius: 10px; background: #4B5160; display: inline-flex; align-items: center; justify-content: center; flex: none")}>
                  <span className="ms" aria-hidden="true" style={css("font-size: 17.0px; color: #fff;")}>{"edit_note"}</span>
                </span>
                <div>
                  <div style={css("font-size: 13px; font-weight: 600")}>{tt("通用")}</div>
                  <div style={css("font-size: 11px; color: var(--muted)")}>{tt("电脑做")}</div>
                </div>
              </div>
              <div style={css("display: grid; grid-template-columns: repeat(4, 1fr); gap: 8px 2px")}>
                <button type="button" style={css("display: flex; flex-direction: column; align-items: center; gap: 5px; padding: 4px 0; border-radius: 10px")}>
                  <span style={css("width: 42px; height: 42px; border-radius: 10px; background: #4B5160; display: inline-flex; align-items: center; justify-content: center; flex: none")}>
                    <span className="ms" aria-hidden="true" style={css("font-size: 21.0px; color: #fff;")}>{"timer"}</span>
                  </span>
                  <span style={css("font-size: 11.5px; color: var(--text-2); text-align: center; line-height: 1.25")}>{tt("等待")}</span>
                </button>
                <button type="button" style={css("display: flex; flex-direction: column; align-items: center; gap: 5px; padding: 4px 0; border-radius: 10px")}>
                  <span style={css("width: 42px; height: 42px; border-radius: 10px; background: #4B5160; display: inline-flex; align-items: center; justify-content: center; flex: none")}>
                    <span className="ms" aria-hidden="true" style={css("font-size: 21.0px; color: #fff;")}>{"data_object"}</span>
                  </span>
                  <span style={css("font-size: 11.5px; color: var(--text-2); text-align: center; line-height: 1.25")}>{tt("设变量")}</span>
                </button>
                <button type="button" style={css("display: flex; flex-direction: column; align-items: center; gap: 5px; padding: 4px 0; border-radius: 10px")}>
                  <span style={css("width: 42px; height: 42px; border-radius: 10px; background: #4B5160; display: inline-flex; align-items: center; justify-content: center; flex: none")}>
                    <span className="ms" aria-hidden="true" style={css("font-size: 21.0px; color: #fff;")}>{"edit_note"}</span>
                  </span>
                  <span style={css("font-size: 11.5px; color: var(--text-2); text-align: center; line-height: 1.25")}>{tt("记一笔")}</span>
                </button>
                <button type="button" style={css("display: flex; flex-direction: column; align-items: center; gap: 5px; padding: 4px 0; border-radius: 10px")}>
                  <span style={css("width: 42px; height: 42px; border-radius: 10px; background: #4B5160; display: inline-flex; align-items: center; justify-content: center; flex: none")}>
                    <span className="ms" aria-hidden="true" style={css("font-size: 21.0px; color: #fff;")}>{"notifications"}</span>
                  </span>
                  <span style={css("font-size: 11.5px; color: var(--text-2); text-align: center; line-height: 1.25")}>{tt("发通知")}</span>
                </button>
              </div>
            </div>
          </section>
          <section className="card" style={css("flex: 1; min-width: 0; display: flex; flex-direction: column; min-height: 0; padding-bottom: 0")}>
            <div style={css("display: flex; align-items: center; gap: 12px; margin-bottom: 10px")}>
              <h3 style={css("margin: 0")}>{tt("步骤")}</h3>
              <span className="muted" style={css("font-size: 12px")}>{tt("按每一步估计的时长排 · 约 52 min，最长约 70 min")}</span>
              <span style={css("flex: 1")}></span>
              <div className="seg" style={css("font-size: 12px")}>
                <button type="button" className="" style={css("")}>{tt("泳道")}</button>
                <button type="button" className="" style={css("")}>{tt("列表")}</button>
                <button type="button" className="on" style={css("background: var(--text); color: #fff; box-shadow: none")}>{tt("时间线")}</button>
              </div>
            </div>
            <div style={css("flex: 1; min-height: 0; display: flex; flex-direction: column")}>
              <div style={css("position: relative; width: 970px; height: 604px; margin-top: 4px")}>
                <div style={css("position: absolute; left: 0; top: 34px; width: 944px; height: 140px; border-top: 1px solid var(--line-soft)")}></div>
                <div style={css("position: absolute; left: 4px; top: 90.0px; display: flex; align-items: center; gap: 8px; font-size: 12.5px; font-weight: 600; width: 160px")}>
                  <span style={css("width: 28px; height: 28px; border-radius: 50%; box-shadow: inset 0 0 0 1.5px var(--edge); display: inline-flex; align-items: center; justify-content: center; background: #fff; flex: none")}>
                    <img src="/design/plunger-pump.png" alt="" style={css("max-width: 21px; max-height: 19px; object-fit: contain")} />
                  </span>
                  {tt("柱塞泵")}
                </div>
                <div style={css("position: absolute; left: 0; top: 174px; width: 944px; height: 140px; border-top: 1px solid var(--line-soft)")}></div>
                <div style={css("position: absolute; left: 4px; top: 230.0px; display: flex; align-items: center; gap: 8px; font-size: 12.5px; font-weight: 600; width: 160px")}>
                  <span style={css("width: 28px; height: 28px; border-radius: 50%; box-shadow: inset 0 0 0 1.5px var(--edge); display: inline-flex; align-items: center; justify-content: center; background: #fff; flex: none")}>
                    <img src="/design/tube-furnace.png" alt="" style={css("max-width: 21px; max-height: 19px; object-fit: contain")} />
                  </span>
                  {tt("管式高温炉")}
                </div>
                <div style={css("position: absolute; left: 0; top: 314px; width: 944px; height: 140px; border-top: 1px solid var(--line-soft)")}></div>
                <div style={css("position: absolute; left: 4px; top: 370.0px; display: flex; align-items: center; gap: 8px; font-size: 12.5px; font-weight: 600; width: 160px")}>
                  <span style={css("width: 28px; height: 28px; border-radius: 50%; box-shadow: inset 0 0 0 1.5px var(--edge); display: inline-flex; align-items: center; justify-content: center; background: #fff; flex: none")}>
                    <img src="/design/sic-reactor.png" alt="" style={css("max-width: 21px; max-height: 19px; object-fit: contain")} />
                  </span>
                  {tt("碳化硅微反应器")}
                </div>
                <div style={css("position: absolute; left: 0; top: 454px; width: 944px; height: 140px; border-top: 1px solid var(--line-soft)")}></div>
                <div style={css("position: absolute; left: 4px; top: 510.0px; display: flex; align-items: center; gap: 8px; font-size: 12.5px; font-weight: 600; width: 160px")}>
                  <span style={css("width: 28px; height: 28px; border-radius: 50%; background: #16181D; display: inline-flex; align-items: center; justify-content: center; flex: none")}>
                    <span className="ms" aria-hidden="true" style={css("font-size: 14.0px; color: #fff;")}>{"memory"}</span>
                  </span>
                  {tt("电脑 · 逻辑和通用")}
                </div>
                <div className="mono" style={css("position: absolute; left: 150.0px; top: 8px; width: 40px; text-align: center; font-size: 10.5px; color: var(--faint)")}>{"0"}</div>
                <div style={css("position: absolute; left: 170.0px; top: 28px; width: 0; height: 566px; border-left: 1px dashed #C9CDD3")}></div>
                <div className="mono" style={css("position: absolute; left: 276.6666666666667px; top: 8px; width: 40px; text-align: center; font-size: 10.5px; color: var(--faint)")}>{"10"}</div>
                <div style={css("position: absolute; left: 296.6666666666667px; top: 28px; width: 0; height: 566px; border-left: 1px dashed #E2E4E9")}></div>
                <div className="mono" style={css("position: absolute; left: 403.33333333333337px; top: 8px; width: 40px; text-align: center; font-size: 10.5px; color: var(--faint)")}>{"20"}</div>
                <div style={css("position: absolute; left: 423.33333333333337px; top: 28px; width: 0; height: 566px; border-left: 1px dashed #E2E4E9")}></div>
                <div className="mono" style={css("position: absolute; left: 530.0px; top: 8px; width: 40px; text-align: center; font-size: 10.5px; color: var(--faint)")}>{"30"}</div>
                <div style={css("position: absolute; left: 550.0px; top: 28px; width: 0; height: 566px; border-left: 1px dashed #E2E4E9")}></div>
                <div className="mono" style={css("position: absolute; left: 656.6666666666667px; top: 8px; width: 40px; text-align: center; font-size: 10.5px; color: var(--faint)")}>{"40"}</div>
                <div style={css("position: absolute; left: 676.6666666666667px; top: 28px; width: 0; height: 566px; border-left: 1px dashed #E2E4E9")}></div>
                <div className="mono" style={css("position: absolute; left: 783.3333333333334px; top: 8px; width: 40px; text-align: center; font-size: 10.5px; color: var(--faint)")}>{"50"}</div>
                <div style={css("position: absolute; left: 803.3333333333334px; top: 28px; width: 0; height: 566px; border-left: 1px dashed #E2E4E9")}></div>
                <div className="mono" style={css("position: absolute; left: 910.0px; top: 8px; width: 40px; text-align: center; font-size: 10.5px; color: var(--faint)")}>{"60"}</div>
                <div style={css("position: absolute; left: 930.0px; top: 28px; width: 0; height: 566px; border-left: 1px dashed #E2E4E9")}></div>
                <div style={css("position: absolute; left: 936.0px; top: 8px; font-size: 10.5px; color: var(--faint)")}>{"min"}</div>
                <div style={css("position: absolute; left: 168.4px; top: 77.0px; width: 26px; height: 26px")}>
                  <span style={css("width: 26px; height: 26px; border-radius: 50%; background: #fff; box-shadow: inset 0 0 0 1.5px #DADDE3; display: inline-flex; align-items: center; justify-content: center; flex: none")}>
                    <span className="ms" aria-hidden="true" style={css("font-size: 13.0px; color: #16181D;")}>{"speed"}</span>
                  </span>
                  <div style={css("position: absolute; left: 50%; top: 30px; transform: translateX(-50%); font-size: 11px; color: var(--text-2); white-space: nowrap; text-align: center; line-height: 1.3")}>{tt("设流速")}</div>
                </div>
                <div style={css("position: absolute; left: 168.4px; top: 357.0px; width: 26px; height: 26px")}>
                  <span style={css("width: 26px; height: 26px; border-radius: 50%; background: #fff; box-shadow: inset 0 0 0 1.5px #DADDE3; display: inline-flex; align-items: center; justify-content: center; flex: none")}>
                    <span className="ms" aria-hidden="true" style={css("font-size: 13.0px; color: #16181D;")}>{"tune"}</span>
                  </span>
                  <div style={css("position: absolute; left: 50%; top: 30px; transform: translateX(-50%); font-size: 11px; color: var(--text-2); white-space: nowrap; text-align: center; line-height: 1.3")}>
                    {tt("设背压")}
                    <br />
                    <span className="mono" style={css("color: var(--muted)")}>{"3.00 Bar"}</span>
                  </div>
                </div>
                <div style={css("position: absolute; left: 189.0px; top: 222.0px; width: 256.6666666666667px; height: 44px; border-radius: 10px; background: #fff; box-shadow: inset 0 0 0 2px #16181D, 0 0 0 4px rgba(22,24,29,.08); padding: 5px 10px; overflow: hidden; box-sizing: border-box")}>
                  <div style={css("font-size: 12px; font-weight: 600; color: var(--text); white-space: nowrap")}>{tt("升温到「目标炉温」")}</div>
                  <div className="mono" style={css("font-size: 10.5px; color: var(--muted); white-space: nowrap")}>{tt("5 ℃/min · 约 22 min · 最多 40")}</div>
                </div>
                <div style={css("position: absolute; left: 448.6666666666667px; top: 244.0px; width: 246.99999999999994px; border-top: 1px dashed #B9C0CA")}></div>
                <div style={css("position: absolute; left: 695.6666666666666px; top: 238.0px; height: 12px; border-left: 1.5px solid #B9C0CA")}></div>
                <div style={css("position: absolute; left: 456.6666666666667px; top: 250.0px; font-size: 10.5px; color: var(--faint); white-space: nowrap")}>{tt("超过 40 min 还没到 → 停下来等人看")}</div>
                <div style={css("position: absolute; left: 176.33333333333334px; top: 488.0px; width: 272.33333333333337px; height: 8px; border: 1.5px solid #16181D; border-bottom: 0; border-radius: 4px 4px 0 0; box-sizing: border-box")}></div>
                <div style={css("position: absolute; left: 176.33333333333334px; top: 470.0px; font-size: 11px; font-weight: 600; white-space: nowrap")}>{tt("两路同时 · 两路都做完再往下")}</div>
                <div style={css("position: absolute; left: 448.6666666666667px; top: 502.0px; width: 123.66666666666657px; height: 44px; border-radius: 10px; background: #fff; box-shadow: inset 0 0 0 1px #C9CDD3; padding: 5px 10px; overflow: hidden; box-sizing: border-box")}>
                  <div style={css("font-size: 12px; font-weight: 600; color: var(--text); white-space: nowrap")}>{tt("等待")}</div>
                  <div className="mono" style={css("font-size: 10.5px; color: var(--muted); white-space: nowrap")}>{"10 min"}</div>
                </div>
                <div style={css("position: absolute; left: 575.3333333333333px; top: 502.0px; width: 73.0px; height: 44px; border-radius: 10px; background: #fff; box-shadow: inset 0 0 0 1px #C9CDD3; padding: 5px 10px; overflow: hidden; box-sizing: border-box")}>
                  <div style={css("font-size: 12px; font-weight: 600; color: var(--text); white-space: nowrap")}>{tt("第 1 遍")}</div>
                  <div className="mono" style={css("font-size: 10.5px; color: var(--muted); white-space: nowrap")}>{tt("读 → 判断 → 记")}</div>
                </div>
                <div style={css("position: absolute; left: 572.4666666666666px; top: 357.0px; width: 26px; height: 26px")}>
                  <span style={css("width: 26px; height: 26px; border-radius: 50%; background: #fff; box-shadow: inset 0 0 0 1.5px #DADDE3; display: inline-flex; align-items: center; justify-content: center; flex: none")}>
                    <span className="ms" aria-hidden="true" style={css("font-size: 13.0px; color: #16181D;")}>{"thermostat"}</span>
                  </span>
                  <div style={css("position: absolute; left: 50%; top: 30px; transform: translateX(-50%); font-size: 11px; color: var(--text-2); white-space: nowrap; text-align: center; line-height: 1.3")}>{tt("读温度")}</div>
                </div>
                <div style={css("position: absolute; left: 590.2px; top: 77.0px; width: 26px; height: 26px")}>
                  <span style={css("width: 26px; height: 26px; border-radius: 50%; background: #fff; border: 1.5px dashed #9AA1AC; box-sizing: border-box; display: inline-flex; align-items: center; justify-content: center")}>
                    <span className="ms" aria-hidden="true" style={css("font-size: 13px; color: #6B7280;")}>{"speed"}</span>
                  </span>
                  <div style={css("position: absolute; left: 50%; top: 30px; transform: translateX(-50%); font-size: 11px; color: var(--text-2); white-space: nowrap; text-align: center; line-height: 1.3")}>
                    {tt("流速减 0.2")}
                    <br />
                    <span style={css("color: var(--muted)")}>{tt("T1 > 80 ℃ 才做")}</span>
                  </div>
                </div>
                <div style={css("position: absolute; left: 651.3333333333333px; top: 502.0px; width: 73.00000000000011px; height: 44px; border-radius: 10px; background: #fff; box-shadow: inset 0 0 0 1px #C9CDD3; padding: 5px 10px; overflow: hidden; box-sizing: border-box")}>
                  <div style={css("font-size: 12px; font-weight: 600; color: var(--text); white-space: nowrap")}>{tt("第 2 遍")}</div>
                  <div className="mono" style={css("font-size: 10.5px; color: var(--muted); white-space: nowrap")}>{tt("读 → 判断 → 记")}</div>
                </div>
                <div style={css("position: absolute; left: 648.4666666666666px; top: 357.0px; width: 26px; height: 26px")}>
                  <span style={css("width: 26px; height: 26px; border-radius: 50%; background: #fff; box-shadow: inset 0 0 0 1.5px #DADDE3; display: inline-flex; align-items: center; justify-content: center; flex: none")}>
                    <span className="ms" aria-hidden="true" style={css("font-size: 13.0px; color: #16181D;")}>{"thermostat"}</span>
                  </span>
                  <div style={css("position: absolute; left: 50%; top: 30px; transform: translateX(-50%); font-size: 11px; color: var(--text-2); white-space: nowrap; text-align: center; line-height: 1.3")}></div>
                </div>
                <div style={css("position: absolute; left: 666.2px; top: 77.0px; width: 26px; height: 26px")}>
                  <span style={css("width: 26px; height: 26px; border-radius: 50%; background: #fff; border: 1.5px dashed #9AA1AC; box-sizing: border-box; display: inline-flex; align-items: center; justify-content: center")}>
                    <span className="ms" aria-hidden="true" style={css("font-size: 13px; color: #6B7280;")}>{"speed"}</span>
                  </span>
                  <div style={css("position: absolute; left: 50%; top: 30px; transform: translateX(-50%); font-size: 11px; color: var(--text-2); white-space: nowrap; text-align: center; line-height: 1.3")}></div>
                </div>
                <div style={css("position: absolute; left: 727.3333333333334px; top: 502.0px; width: 73.0px; height: 44px; border-radius: 10px; background: #fff; box-shadow: inset 0 0 0 1px #C9CDD3; padding: 5px 10px; overflow: hidden; box-sizing: border-box")}>
                  <div style={css("font-size: 12px; font-weight: 600; color: var(--text); white-space: nowrap")}>{tt("第 3 遍")}</div>
                  <div className="mono" style={css("font-size: 10.5px; color: var(--muted); white-space: nowrap")}>{tt("读 → 判断 → 记")}</div>
                </div>
                <div style={css("position: absolute; left: 724.4666666666667px; top: 357.0px; width: 26px; height: 26px")}>
                  <span style={css("width: 26px; height: 26px; border-radius: 50%; background: #fff; box-shadow: inset 0 0 0 1.5px #DADDE3; display: inline-flex; align-items: center; justify-content: center; flex: none")}>
                    <span className="ms" aria-hidden="true" style={css("font-size: 13.0px; color: #16181D;")}>{"thermostat"}</span>
                  </span>
                  <div style={css("position: absolute; left: 50%; top: 30px; transform: translateX(-50%); font-size: 11px; color: var(--text-2); white-space: nowrap; text-align: center; line-height: 1.3")}></div>
                </div>
                <div style={css("position: absolute; left: 742.2px; top: 77.0px; width: 26px; height: 26px")}>
                  <span style={css("width: 26px; height: 26px; border-radius: 50%; background: #fff; border: 1.5px dashed #9AA1AC; box-sizing: border-box; display: inline-flex; align-items: center; justify-content: center")}>
                    <span className="ms" aria-hidden="true" style={css("font-size: 13px; color: #6B7280;")}>{"speed"}</span>
                  </span>
                  <div style={css("position: absolute; left: 50%; top: 30px; transform: translateX(-50%); font-size: 11px; color: var(--text-2); white-space: nowrap; text-align: center; line-height: 1.3")}></div>
                </div>
                <div style={css("position: absolute; left: 575.3333333333333px; top: 488.0px; width: 228.0000000000001px; height: 8px; border: 1.5px solid #16181D; border-bottom: 0; border-radius: 4px 4px 0 0; box-sizing: border-box")}></div>
                <div style={css("position: absolute; left: 575.3333333333333px; top: 470.0px; font-size: 11px; font-weight: 600; white-space: nowrap")}>{tt("重复「重复次数」次 · 按 3 次估")}</div>
                <div style={css("position: absolute; left: 813.1333333333333px; top: 501.0px; width: 26px; height: 26px")}>
                  <span style={css("width: 26px; height: 26px; border-radius: 10px; background: #4B5160; display: inline-flex; align-items: center; justify-content: center; flex: none")}>
                    <span className="ms" aria-hidden="true" style={css("font-size: 13.0px; color: #fff;")}>{"notifications"}</span>
                  </span>
                  <div style={css("position: absolute; left: 50%; top: 30px; transform: translateX(-50%); font-size: 11px; color: var(--text-2); white-space: nowrap; text-align: center; line-height: 1.3")}>{tt("发通知")}</div>
                </div>
                <div style={css("position: absolute; left: 854.0px; top: 28px; height: 566px; border-left: 1.5px solid #16181D")}></div>
                <div style={css("position: absolute; left: 860.0px; top: 572px; font-size: 11px; font-weight: 600; white-space: nowrap")}>{tt("结束 · 约 52 min")}</div>
              </div>
              <div style={css("display: flex; align-items: center; gap: 18px; padding: 10px 4px 14px; font-size: 11.5px; color: var(--text-2); border-top: 1px solid var(--line-soft); margin-top: auto")}>
                <span style={css("display: inline-flex; align-items: center; gap: 6px")}>
                  <span style={css("width: 22px; height: 12px; border-radius: 4px; box-shadow: inset 0 0 0 1px #C9CDD3")}></span>
                  {tt("要一段时间的步骤，长度按估计的时长")}
                </span>
                <span style={css("display: inline-flex; align-items: center; gap: 6px")}>
                  <span style={css("width: 16px; height: 16px; border-radius: 50%; background: #fff; box-shadow: inset 0 0 0 1.5px #DADDE3; display: inline-flex; align-items: center; justify-content: center; flex: none")}>
                    <span className="ms" aria-hidden="true" style={css("font-size: 8.0px; color: #16181D;")}>{"bolt"}</span>
                  </span>
                  {tt("立刻做完的步骤")}
                </span>
                <span style={css("display: inline-flex; align-items: center; gap: 6px")}>
                  <span style={css("width: 14px; height: 14px; border-radius: 50%; border: 1.5px dashed #9AA1AC; box-sizing: border-box")}></span>
                  {tt("有条件，不一定做")}
                </span>
                <span style={css("display: inline-flex; align-items: center; gap: 6px")}>
                  <span style={css("width: 18px; border-top: 1px dashed #B9C0CA")}></span>
                  {tt("最多会等到")}
                </span>
              </div>
            </div>
          </section>
          <section className="card" style={css("width: 340px; flex: none; display: flex; flex-direction: column; min-height: 0")}>
            <div style={css("display: flex; align-items: center; gap: 12px; padding-bottom: 12px; border-bottom: 1px solid var(--line-soft); margin-bottom: 14px")}>
              <span style={css("width: 40px; height: 40px; border-radius: 50%; background: #fff; box-shadow: inset 0 0 0 2px #16181D, 0 0 0 4px rgba(22,24,29,.08); display: inline-flex; align-items: center; justify-content: center; flex: none")}>
                <span className="ms" aria-hidden="true" style={css("font-size: 20.0px; color: #16181D;")}>{"device_thermostat"}</span>
              </span>
              <div style={css("flex: 1")}>
                <div style={css("font-size: 11px; color: var(--muted)")}>{tt("第 4 步 · 管式高温炉")}</div>
                <div style={css("font-size: 16px; font-weight: 600")}>{tt("升温到「目标炉温」")}</div>
              </div>
            </div>
            <div style={css("margin-bottom: 14px")}>
              <div style={css("display: flex; justify-content: space-between; font-size: 12px; color: var(--text-2); padding-bottom: 6px")}>
                <span>{tt("目标温度")}</span>
                <span className="mono" style={css("font-size: 11px; color: var(--faint)")}>{"0–1200"}</span>
              </div>
              <div style={css("display: flex; align-items: center; height: 38px; padding: 0 12px; border-radius: 10px; box-shadow: inset 0 0 0 1px var(--edge); background: #F2F3F6; font-family: var(--mono); font-weight: 600; font-size: 13px")}>
                <span style={css("color: var(--text-2); font-style: italic; font-weight: 600; margin-right: 6px")}>{"fx"}</span>
                {tt("=目标炉温")}
                <span style={css("margin-left: auto; font-family: inherit; font-weight: 400; font-size: 12px; color: var(--muted)")}>{"℃"}</span>
              </div>
            </div>
            <div style={css("font-size: 11.5px; color: var(--faint); margin: -8px 0 14px")}>{tt("数可以写成算式：先打 =，比如 =目标炉温 + 5")}</div>
            <div style={css("margin-bottom: 14px")}>
              <div style={css("font-size: 12px; color: var(--text-2); padding-bottom: 6px")}>{tt("怎么升上去")}</div>
              <div className="seg" style={css("display: flex; font-size: 12px")}>
                <button type="button" className="" style={css("")}>{tt("尽快")}</button>
                <button type="button" className="on" style={css("background: var(--text); color: #fff; box-shadow: none")}>{tt("按速率")}</button>
                <button type="button" className="" style={css("")}>{tt("按曲线")}</button>
              </div>
            </div>
            <div style={css("margin-bottom: 14px")}>
              <div style={css("display: flex; justify-content: space-between; font-size: 12px; color: var(--text-2); padding-bottom: 6px")}>
                <span>{tt("升温速度")}</span>
                <span className="mono" style={css("font-size: 11px; color: var(--faint)")}>{"0.1–20"}</span>
              </div>
              <div style={css("display: flex; align-items: center; height: 38px; padding: 0 12px; border-radius: 10px; box-shadow: inset 0 0 0 1px var(--edge);  font-family: var(--mono); font-weight: 600; font-size: 13px")}>
                {"5"}
                <span style={css("margin-left: auto; font-family: inherit; font-weight: 400; font-size: 12px; color: var(--muted)")}>{"℃/min"}</span>
              </div>
            </div>
            <div style={css("display: flex; align-items: baseline; gap: 8px; padding: 6px 0 8px; border-top: 1px solid var(--line-soft); margin-top: 4px")}>
              <span style={css("font-size: 13px; font-weight: 600")}>{tt("什么时候算做完")}</span>
              <span style={css("font-size: 11px; color: var(--muted)")}>{tt("电脑判断")}</span>
            </div>
            <label style={css("display: flex; align-items: center; gap: 8px; font-size: 12.5px; padding: 4px 0")}>
              <span className="cbx on" style={css("width: 16px; height: 16px; border-radius: 4px; background: var(--text); display: inline-flex; align-items: center; justify-content: center")}>
                <span className="ms" aria-hidden="true" style={css("font-size: 13px; color: #fff;")}>{"check"}</span>
              </span>
              {tt("炉温到了 ±2 ℃ 以内，并且稳住 1 min")}
            </label>
            <label style={css("display: flex; align-items: center; gap: 8px; font-size: 12.5px; padding: 4px 0; color: var(--text-2)")}>
              <span style={css("width: 16px; height: 16px; border-radius: 4px; box-shadow: inset 0 0 0 1.5px #BFC4CC; display: inline-block")}></span>
              {tt("超过 40 min 还没到，就停下来等人看")}
            </label>
            <span style={css("flex: 1")}></span>
            <div style={css("display: flex; align-items: center; gap: 14px; padding-top: 12px; border-top: 1px solid var(--line-soft); font-size: 12.5px")}>
              <button type="button" className="link" style={css("color: var(--text)")}>
                <span className="ms" aria-hidden="true" style={css("font-size: 15px;")}>{"arrow_upward"}</span>
                {tt("上移")}
              </button>
              <button type="button" className="link" style={css("color: var(--text)")}>
                <span className="ms" aria-hidden="true" style={css("font-size: 15px;")}>{"arrow_downward"}</span>
                {tt("下移")}
              </button>
              <button type="button" className="link" style={css("color: var(--text)")}>
                <span className="ms" aria-hidden="true" style={css("font-size: 15px;")}>{"content_copy"}</span>
                {tt("复制一份")}
              </button>
              <span style={css("flex: 1")}></span>
              <button type="button" className="link" style={css("color: var(--red)")}>
                <span className="ms" aria-hidden="true" style={css("font-size: 15px;")}>{"delete"}</span>
                {tt("删掉")}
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
        <span style={css("position: relative; width: 44px; height: 44px; border-radius: 50%; background: #fff; box-shadow: 0 0 0 1px var(--line); display: flex; align-items: center; justify-content: center")}>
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
