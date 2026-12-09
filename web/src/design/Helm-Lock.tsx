// @ts-nocheck
// 由 tools/dc2tsx.py 从设计稿画板「Helm-Lock.dc.html」生成，之后可手改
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
        <button type="button" title={tt("李娜 · 工艺员")} aria-label={tt("李娜，打开账号菜单")} style={css("width: 36px; height: 36px; border-radius: 50%; background: var(--text); color: #fff; display: flex; align-items: center; justify-content: center; font-weight: 600; font-size: 14px")}>{tt("李")}</button>
      </header>
      {" "}
      <main className="page" style={css("flex: 1 1 auto; min-height: 0")}>
        <section className="card" style={css("display: flex; align-items: center; gap: 16px; flex: none")}>
          <button type="button" className="round line" title={tt("返回")} aria-label={tt("返回")}>
            <span className="ms" aria-hidden="true" style={css("font-size: 20px;")}>{"arrow_back"}</span>
          </button>
          <div style={css("min-width: 0")}>
            <div className="muted" style={css("font-size: 11px")}>{tt("流程 / 新建项目_20261209")}</div>
            <div style={css("display: flex; align-items: baseline; gap: 10px")}>
              <span style={css("font-size: 20px; font-weight: 600")}>{tt("升温后连续反应")}</span>
              <span style={css("font-size: 13px; color: #1D9E75; font-weight: 600")}>{tt("运行中")}</span>
              <span className="muted mono" style={css("font-size: 12px")}>{tt("14:02 开始")}</span>
            </div>
          </div>
          <span style={css("flex: 1")}></span>
          <div style={css("font-size: 12px; line-height: 1.75")}>
            <div style={css("display: flex; align-items: center; gap: 6px")}>
              <span className="ms line" aria-hidden="true" style={css("font-size: 16px; color: var(--muted);")}>{"donut_large"}</span>
              <span className="muted">{tt("进度")}</span>
              <b className="mono" style={css("color: var(--text)")}>{"51%"}</b>
            </div>
            <div style={css("display: flex; align-items: center; gap: 6px")}>
              <span className="ms line" aria-hidden="true" style={css("font-size: 16px; color: var(--muted);")}>{"timer"}</span>
              <span className="muted">{tt("已运行")}</span>
              <b className="mono" style={css("color: var(--text)")}>{"41 min"}</b>
            </div>
          </div>
          <div style={css("font-size: 12px; line-height: 1.75; margin-right: 8px")}>
            <div style={css("display: flex; align-items: center; gap: 6px")}>
              <span className="ms line" aria-hidden="true" style={css("font-size: 16px; color: var(--muted);")}>{"flag"}</span>
              <span className="muted">{tt("预计做完")}</span>
              <b className="mono" style={css("color: var(--text)")}>{"15:22"}</b>
            </div>
            <div style={css("display: flex; align-items: center; gap: 6px")}>
              <span className="ms line" aria-hidden="true" style={css("font-size: 16px; color: var(--muted);")}>{"rule"}</span>
              <span className="muted">{tt("要人确认")}</span>
              <b className="mono" style={css("color: var(--text)")}>{tt("不用")}</b>
            </div>
          </div>
          <span style={css("width: 1px; height: 28px; background: var(--line); margin: 0 2px")}></span>
          <button type="button" className="orig" disabled>
            <span className="od" style={css("background: var(--green)")}>
              <span className="ms" aria-hidden="true" style={css("font-size: 15px; color: #fff;")}>{"play_arrow"}</span>
            </span>
            {tt("开启")}
          </button>
          <button type="button" className="orig">
            <span className="od" style={css("background: var(--amber)")}>
              <span className="ms" aria-hidden="true" style={css("font-size: 15px; color: #fff;")}>{"pause"}</span>
            </span>
            {tt("暂停")}
          </button>
          <button type="button" className="orig">
            <span className="od" style={css("background: var(--red)")}>
              <span className="ms" aria-hidden="true" style={css("font-size: 15px; color: #fff;")}>{"stop"}</span>
            </span>
            {tt("停止")}
          </button>
          <label className="mode" title={tt("跑起来以后不能切换")} style={css("margin-left: 6px; opacity: .6")}>
            <span className="msw on" aria-hidden="true"><span></span></span>
            {tt("实际运行")}
          </label>
        </section>
        <div className="row" style={css("flex: 1 1 auto; min-height: 0; align-items: stretch")}>
          <div style={css("flex: 1; min-width: 0; display: flex; flex-direction: column; gap: 16px; min-height: 0")}>
            <section className="card" style={css("flex: none; padding-bottom: 14px")}>
              <div style={css("display: flex; align-items: center; gap: 12px; margin-bottom: 8px")}>
                <h3 style={css("margin: 0")}>{tt("步骤")}</h3>
                <span className="muted" style={css("font-size: 12px")}>{tt("做完 6 步 · 正在第 8 步 · 还剩 5 步")}</span>
                <span style={css("flex: 1")}></span>
                <span className="muted" style={css("font-size: 11.5px; margin-right: 6px")}>{tt("设计时定好的，跑起来不能改")}</span>
                <div className="seg" style={css("font-size: 12px")}>
                  <button type="button" className="on" style={css("background: var(--text); color: #fff; box-shadow: none")}>{tt("步骤条")}</button>
                  <button type="button">{tt("泳道")}</button>
                </div>
              </div>
              <div style={css("position: relative; width: 1204px; height: 150px; margin: 0 auto")}>
                <svg width="1204" height="150" style={css("position: absolute; left: 0; top: 0")} aria-hidden="true">
                  <defs>
                    <marker id="ahk" viewBox="0 0 8 8" refx="7" refy="4" markerwidth="6" markerheight="6" orient="auto"><path d="M0 0 L8 4 L0 8 Z" fill="#16181D" /></marker>
                  </defs>
                  <rect x="642.0" y="4" width="372.0" height="112" rx="14" fill="none" stroke="#16181D" strokeWidth="1.2" strokeDasharray="5 4" />
                  <path d="M1000.0 116 L1000.0 130 L593.0 130 L593.0 84" fill="none" stroke="#16181D" strokeWidth="1.2" strokeDasharray="4 4" markerEnd="url(#ahk)" />
                  <line x1="69.0" y1="42" x2="119.0" y2="42" stroke="#16181D" strokeWidth="1.6" />
                  <line x1="163.0" y1="42" x2="213.0" y2="42" stroke="#16181D" strokeWidth="1.6" />
                  <line x1="257.0" y1="42" x2="292" y2="42" stroke="#16181D" strokeWidth="1.6" />
                  <path d="M292 42 L292 18 L296 18" fill="none" stroke="#16181D" strokeWidth="1.6" />
                  <path d="M292 42 L292 102 L296 102" fill="none" stroke="#16181D" strokeWidth="1.6" />
                  <path d="M432 18 L469.0 18 L469.0 102 L412 102" fill="none" stroke="#16181D" strokeWidth="1.6" />
                  <line x1="469.0" y1="42" x2="477.0" y2="42" stroke="#16181D" strokeWidth="1.6" />
                  <line x1="521.0" y1="42" x2="571.0" y2="42" stroke="#16181D" strokeWidth="1.6" />
                  <line x1="615.0" y1="42" x2="665.0" y2="42" stroke="#D5D9DF" strokeWidth="1.6" strokeDasharray="4 4" />
                  <line x1="709.0" y1="42" x2="759.0" y2="42" stroke="#D5D9DF" strokeWidth="1.6" strokeDasharray="4 4" />
                  <line x1="803.0" y1="42" x2="853.0" y2="42" stroke="#D5D9DF" strokeWidth="1.6" strokeDasharray="4 4" />
                  <line x1="897.0" y1="42" x2="947.0" y2="42" stroke="#D5D9DF" strokeWidth="1.6" strokeDasharray="4 4" />
                  <line x1="991.0" y1="42" x2="1041.0" y2="42" stroke="#D5D9DF" strokeWidth="1.6" strokeDasharray="4 4" />
                  <line x1="1085.0" y1="42" x2="1135.0" y2="42" stroke="#D5D9DF" strokeWidth="1.6" strokeDasharray="4 4" />
                </svg>
                <div style={css("position: absolute; left: -13.0px; top: 22px; width: 120px; display: flex; flex-direction: column; align-items: center; text-align: center")}>
                  <span style={css("position: relative; display: inline-flex; flex: none")}>
                    <span style={css("width: 40px; height: 40px; border-radius: 50%; background: #16181D; box-shadow: none; display: inline-flex; align-items: center; justify-content: center")}>
                      <span className="ms" aria-hidden="true" style={css("font-size: 20.0px; color: #fff;")}>{"play_arrow"}</span>
                    </span>
                    <span style={css("position: absolute; right: -3px; bottom: -3px; width: 16px; height: 16px; border-radius: 50%; background: #1D9E75; box-shadow: 0 0 0 2px #fff; display: inline-flex; align-items: center; justify-content: center")}>
                      <span className="ms" aria-hidden="true" style={css("font-size: 12px; color: #fff;")}>{"check"}</span>
                    </span>
                  </span>
                  <div style={css("font-size: 12.5px; font-weight: 600; color: var(--text); margin-top: 8px; white-space: nowrap")}>{tt("开始")}</div>
                  <div className="mono" style={css("font-size: 11px; color: #6B7280; white-space: nowrap; margin-top: 1px")}>{"14:02"}</div>
                </div>
                <div style={css("position: absolute; left: 81.0px; top: 22px; width: 120px; display: flex; flex-direction: column; align-items: center; text-align: center")}>
                  <span style={css("position: relative; display: inline-flex; flex: none")}>
                    <span style={css("width: 40px; height: 40px; border-radius: 50%; background: #fff; box-shadow: inset 0 0 0 1.5px #DADDE3; display: inline-flex; align-items: center; justify-content: center")}>
                      <span className="ms" aria-hidden="true" style={css("font-size: 20.0px; color: #16181D;")}>{"speed"}</span>
                    </span>
                    <span style={css("position: absolute; right: -3px; bottom: -3px; width: 16px; height: 16px; border-radius: 50%; background: #1D9E75; box-shadow: 0 0 0 2px #fff; display: inline-flex; align-items: center; justify-content: center")}>
                      <span className="ms" aria-hidden="true" style={css("font-size: 12px; color: #fff;")}>{"check"}</span>
                    </span>
                  </span>
                  <div style={css("font-size: 12.5px; font-weight: 600; color: var(--text); margin-top: 8px; white-space: nowrap")}>{tt("设流速")}</div>
                  <div className="mono" style={css("font-size: 11px; color: #6B7280; white-space: nowrap; margin-top: 1px")}>{"2.000 mL/min"}</div>
                </div>
                <div style={css("position: absolute; left: 175.0px; top: 22px; width: 120px; display: flex; flex-direction: column; align-items: center; text-align: center")}>
                  <span style={css("position: relative; display: inline-flex; flex: none")}>
                    <span style={css("width: 40px; height: 40px; border-radius: 50%; background: #16181D; box-shadow: none; display: inline-flex; align-items: center; justify-content: center")}>
                      <span className="ms" aria-hidden="true" style={css("font-size: 20.0px; color: #fff;")}>{"call_split"}</span>
                    </span>
                    <span style={css("position: absolute; right: -3px; bottom: -3px; width: 16px; height: 16px; border-radius: 50%; background: #1D9E75; box-shadow: 0 0 0 2px #fff; display: inline-flex; align-items: center; justify-content: center")}>
                      <span className="ms" aria-hidden="true" style={css("font-size: 12px; color: #fff;")}>{"check"}</span>
                    </span>
                  </span>
                  <div style={css("font-size: 12.5px; font-weight: 600; color: var(--text); margin-top: 8px; white-space: nowrap")}>{tt("两路同时")}</div>
                  <div className="mono" style={css("font-size: 11px; color: #6B7280; white-space: nowrap; margin-top: 1px")}>{"14:02"}</div>
                </div>
                <div style={css("position: absolute; left: 298px; top: 0px; display: flex; align-items: center; gap: 8px")}>
                  <span style={css("position: relative; display: inline-flex; flex: none")}>
                    <span style={css("width: 36px; height: 36px; border-radius: 50%; background: #fff; box-shadow: inset 0 0 0 1.5px #DADDE3; display: inline-flex; align-items: center; justify-content: center")}>
                      <span className="ms" aria-hidden="true" style={css("font-size: 18.0px; color: #16181D;")}>{"device_thermostat"}</span>
                    </span>
                    <span style={css("position: absolute; right: -3px; bottom: -3px; width: 16px; height: 16px; border-radius: 50%; background: #1D9E75; box-shadow: 0 0 0 2px #fff; display: inline-flex; align-items: center; justify-content: center")}>
                      <span className="ms" aria-hidden="true" style={css("font-size: 12px; color: #fff;")}>{"check"}</span>
                    </span>
                  </span>
                  <div>
                    <div style={css("font-size: 12.5px; font-weight: 600; color: var(--text); white-space: nowrap")}>{tt("升温到 320 ℃")}</div>
                    <div className="mono" style={css("font-size: 11px; color: #6B7280; white-space: nowrap")}>{tt("用了 22 min")}</div>
                  </div>
                </div>
                <div style={css("position: absolute; left: 298px; top: 84px; display: flex; align-items: center; gap: 8px")}>
                  <span style={css("position: relative; display: inline-flex; flex: none")}>
                    <span style={css("width: 36px; height: 36px; border-radius: 50%; background: #fff; box-shadow: inset 0 0 0 1.5px #DADDE3; display: inline-flex; align-items: center; justify-content: center")}>
                      <span className="ms" aria-hidden="true" style={css("font-size: 18.0px; color: #16181D;")}>{"tune"}</span>
                    </span>
                    <span style={css("position: absolute; right: -3px; bottom: -3px; width: 16px; height: 16px; border-radius: 50%; background: #1D9E75; box-shadow: 0 0 0 2px #fff; display: inline-flex; align-items: center; justify-content: center")}>
                      <span className="ms" aria-hidden="true" style={css("font-size: 12px; color: #fff;")}>{"check"}</span>
                    </span>
                  </span>
                  <div>
                    <div style={css("font-size: 12.5px; font-weight: 600; color: var(--text); white-space: nowrap")}>{tt("设背压")}</div>
                    <div className="mono" style={css("font-size: 11px; color: #6B7280; white-space: nowrap")}>{"3.00 Bar"}</div>
                  </div>
                </div>
                <div style={css("position: absolute; left: 439.0px; top: 22px; width: 120px; display: flex; flex-direction: column; align-items: center; text-align: center")}>
                  <span style={css("position: relative; display: inline-flex; flex: none")}>
                    <span style={css("width: 40px; height: 40px; border-radius: 10px; background: #4B5160; box-shadow: none; display: inline-flex; align-items: center; justify-content: center")}>
                      <span className="ms" aria-hidden="true" style={css("font-size: 20.0px; color: #fff;")}>{"timer"}</span>
                    </span>
                    <span style={css("position: absolute; right: -3px; bottom: -3px; width: 16px; height: 16px; border-radius: 50%; background: #1D9E75; box-shadow: 0 0 0 2px #fff; display: inline-flex; align-items: center; justify-content: center")}>
                      <span className="ms" aria-hidden="true" style={css("font-size: 12px; color: #fff;")}>{"check"}</span>
                    </span>
                  </span>
                  <div style={css("font-size: 12.5px; font-weight: 600; color: var(--text); margin-top: 8px; white-space: nowrap")}>{tt("等待")}</div>
                  <div className="mono" style={css("font-size: 11px; color: #6B7280; white-space: nowrap; margin-top: 1px")}>{"10 min"}</div>
                </div>
                <div style={css("position: absolute; left: 533.0px; top: 22px; width: 120px; display: flex; flex-direction: column; align-items: center; text-align: center")}>
                  <span style={css("position: relative; display: inline-flex; flex: none")}>
                    <span style={css("width: 40px; height: 40px; border-radius: 50%; background: #16181D; box-shadow: none; display: inline-flex; align-items: center; justify-content: center")}>
                      <span className="ms" aria-hidden="true" style={css("font-size: 20.0px; color: #fff;")}>{"repeat"}</span>
                    </span>
                  </span>
                  <div style={css("font-size: 12.5px; font-weight: 600; color: var(--text); margin-top: 8px; white-space: nowrap")}>{tt("重复 3 次")}</div>
                  <div className="mono" style={css("font-size: 11px; color: #6B7280; white-space: nowrap; margin-top: 1px")}>{tt("第 2 遍")}</div>
                </div>
                <div style={css("position: absolute; left: 627.0px; top: 22px; width: 120px; display: flex; flex-direction: column; align-items: center; text-align: center")}>
                  <span style={css("position: relative; display: inline-flex; flex: none")}>
                    <span className="runhalo" style={css("width: 40px; height: 40px; border-radius: 50%; background: #fff; box-shadow: inset 0 0 0 2px #1D9E75, 0 0 0 5px rgba(29,158,117,.18); display: inline-flex; align-items: center; justify-content: center")}>
                      <span className="ms" aria-hidden="true" style={css("font-size: 20.0px; color: #16181D;")}>{"thermostat"}</span>
                    </span>
                  </span>
                  <div style={css("font-size: 12.5px; font-weight: 600; color: var(--text); margin-top: 8px; white-space: nowrap")}>{tt("读温度")}</div>
                  <div className="mono" style={css("font-size: 11px; color: #1D9E75; white-space: nowrap; margin-top: 1px")}>{tt("已 18 s")}</div>
                </div>
                <div style={css("position: absolute; left: 721.0px; top: 22px; width: 120px; display: flex; flex-direction: column; align-items: center; text-align: center")}>
                  <span style={css("position: relative; display: inline-flex; flex: none")}>
                    <span style={css("width: 40px; height: 40px; display: inline-flex; align-items: center; justify-content: center")}>
                      <span style={css("width: 29px; height: 29px; background: #C9CDD3; border-radius: 6px; transform: rotate(45deg); display: inline-flex; align-items: center; justify-content: center")}>
                        <span style={css("transform: rotate(-45deg); display: inline-flex")}>
                          <span className="ms" aria-hidden="true" style={css("font-size: 16.8px; color: #fff;")}>{"question_mark"}</span>
                        </span>
                      </span>
                    </span>
                  </span>
                  <div style={css("font-size: 12.5px; font-weight: 600; color: var(--muted); margin-top: 8px; white-space: nowrap")}>{tt("如果 T1 > 80 ℃")}</div>
                  <div className="mono" style={css("font-size: 11px; color: #9AA1AC; white-space: nowrap; margin-top: 1px")}>{tt("上一遍走了「是」")}</div>
                </div>
                <div style={css("position: absolute; left: 815.0px; top: 22px; width: 120px; display: flex; flex-direction: column; align-items: center; text-align: center")}>
                  <span style={css("position: relative; display: inline-flex; flex: none")}>
                    <span style={css("width: 40px; height: 40px; border-radius: 50%; background: #fff; box-shadow: inset 0 0 0 1.5px #E2E4E9; display: inline-flex; align-items: center; justify-content: center")}>
                      <span className="ms" aria-hidden="true" style={css("font-size: 20.0px; color: #C9CDD3;")}>{"speed"}</span>
                    </span>
                  </span>
                  <div style={css("font-size: 12.5px; font-weight: 600; color: var(--muted); margin-top: 8px; white-space: nowrap")}>{tt("流速减 0.2")}</div>
                  <div className="mono" style={css("font-size: 11px; color: #9AA1AC; white-space: nowrap; margin-top: 1px")}>{tt("现在 1.800")}</div>
                </div>
                <div style={css("position: absolute; left: 909.0px; top: 22px; width: 120px; display: flex; flex-direction: column; align-items: center; text-align: center")}>
                  <span style={css("position: relative; display: inline-flex; flex: none")}>
                    <span style={css("width: 40px; height: 40px; border-radius: 10px; background: #C9CDD3; box-shadow: none; display: inline-flex; align-items: center; justify-content: center")}>
                      <span className="ms" aria-hidden="true" style={css("font-size: 20.0px; color: #fff;")}>{"edit_note"}</span>
                    </span>
                  </span>
                  <div style={css("font-size: 12.5px; font-weight: 600; color: var(--muted); margin-top: 8px; white-space: nowrap")}>{tt("记一笔")}</div>
                  <div className="mono" style={css("font-size: 11px; color: #9AA1AC; white-space: nowrap; margin-top: 1px")}>{tt("已记 1 条")}</div>
                </div>
                <div style={css("position: absolute; left: 1003.0px; top: 22px; width: 120px; display: flex; flex-direction: column; align-items: center; text-align: center")}>
                  <span style={css("position: relative; display: inline-flex; flex: none")}>
                    <span style={css("width: 40px; height: 40px; border-radius: 10px; background: #C9CDD3; box-shadow: none; display: inline-flex; align-items: center; justify-content: center")}>
                      <span className="ms" aria-hidden="true" style={css("font-size: 20.0px; color: #fff;")}>{"notifications"}</span>
                    </span>
                  </span>
                  <div style={css("font-size: 12.5px; font-weight: 600; color: var(--muted); margin-top: 8px; white-space: nowrap")}>{tt("发通知")}</div>
                  <div className="mono" style={css("font-size: 11px; color: #9AA1AC; white-space: nowrap; margin-top: 1px")}>{tt("约 15:22")}</div>
                </div>
                <div style={css("position: absolute; left: 1097.0px; top: 22px; width: 120px; display: flex; flex-direction: column; align-items: center; text-align: center")}>
                  <span style={css("position: relative; display: inline-flex; flex: none")}>
                    <span style={css("width: 40px; height: 40px; border-radius: 50%; background: #C9CDD3; box-shadow: none; display: inline-flex; align-items: center; justify-content: center")}>
                      <span className="ms" aria-hidden="true" style={css("font-size: 20.0px; color: #fff;")}>{"flag"}</span>
                    </span>
                  </span>
                  <div style={css("font-size: 12.5px; font-weight: 600; color: var(--muted); margin-top: 8px; white-space: nowrap")}>{tt("结束")}</div>
                  <div className="mono" style={css("font-size: 11px; color: #9AA1AC; white-space: nowrap; margin-top: 1px")}></div>
                </div>
                <div style={css("position: absolute; left: 864.0px; top: 123px; background: #fff; padding: 0 6px; display: flex; align-items: center; gap: 6px; font-size: 11px; font-weight: 600")}>
                  {tt("重复 · 第 2 / 3 遍")}
                  <span style={css("width: 7px; height: 7px; border-radius: 50%; background: #16181D")}></span>
                  <span style={css("width: 7px; height: 7px; border-radius: 50%; background: #1D9E75")}></span>
                  <span style={css("width: 7px; height: 7px; border-radius: 50%; background: #C9CDD3")}></span>
                </div>
              </div>
            </section>
            <section className="card" style={css("flex: 1; min-height: 0; display: flex; flex-direction: column")}>
              <div style={css("display: flex; align-items: center; gap: 12px")}>
                <h3 style={css("margin: 0")}>{tt("曲线")}</h3>
                <div style={css("display: flex; align-items: center; gap: 16px; font-size: 12px; color: var(--text-2); margin-left: 8px")}>
                  <span style={css("display: inline-flex; align-items: center; gap: 6px; white-space: nowrap")}>
                    <span style={css("width: 16px; height: 0; border-top: 2px solid #16181D")}></span>
                    {tt("碳化硅 T1")}{" "}
                    <b className="mono">{"78.6"}</b>
                    {" ℃"}
                  </span>
                  <span style={css("display: inline-flex; align-items: center; gap: 6px; white-space: nowrap")}>
                    <span style={css("width: 16px; height: 0; border-top: 2px solid #1AA3C8")}></span>
                    {"T2 "}
                    <b className="mono">{"71.6"}</b>
                    {" ℃"}
                  </span>
                  <span style={css("display: inline-flex; align-items: center; gap: 6px; white-space: nowrap")}>
                    <span style={css("width: 16px; height: 0; border-top: 2px dashed #9AA1AC")}></span>
                    {tt("照设计接下来")}
                  </span>
                  <span style={css("display: inline-flex; align-items: center; gap: 6px; white-space: nowrap")}>
                    <span style={css("width: 16px; height: 0; border-top: 2px dashed #C42626")}></span>
                    {tt("上限 80")}
                  </span>
                </div>
                <span style={css("flex: 1")}></span>
                <div className="seg" style={css("font-size: 12px")}>
                  <button type="button" className="on" style={css("background: var(--text); color: #fff; box-shadow: none")}>{tt("碳化硅 T1 / T2")}</button>
                  <button type="button">{tt("管式高温炉 炉温")}</button>
                  <button type="button">{tt("柱塞泵 流速 / 压力")}</button>
                </div>
              </div>
              <div style={css("flex: 1; min-height: 0; margin-top: 6px")}>
                <svg width="1180" height="330" viewBox="0 0 1180 330" aria-hidden="true" style={css("display: block; width: 100%; height: auto")}>
                  <defs>
                    <clippath id="b80"><rect x="0" y="108.5" width="1180" height="330" /></clippath>
                    <clippath id="a80"><rect x="0" y="0" width="1180" height="108.5" /></clippath>
                  </defs>
                  <line x1="40" y1="302.0" x2="1164" y2="302.0" stroke="#EEF0F3" />
                  <text x="32" y="305.5" textAnchor="end" fontSize="10.5" fill="#9AA1AC" fontFamily="JetBrains Mono, monospace">{"20"}</text>
                  <line x1="40" y1="237.5" x2="1164" y2="237.5" stroke="#EEF0F3" />
                  <text x="32" y="241.0" textAnchor="end" fontSize="10.5" fill="#9AA1AC" fontFamily="JetBrains Mono, monospace">{"40"}</text>
                  <line x1="40" y1="173.0" x2="1164" y2="173.0" stroke="#EEF0F3" />
                  <text x="32" y="176.5" textAnchor="end" fontSize="10.5" fill="#9AA1AC" fontFamily="JetBrains Mono, monospace">{"60"}</text>
                  <line x1="40" y1="108.5" x2="1164" y2="108.5" stroke="#EEF0F3" />
                  <text x="32" y="112.0" textAnchor="end" fontSize="10.5" fill="#9AA1AC" fontFamily="JetBrains Mono, monospace">{"80"}</text>
                  <line x1="40" y1="44.0" x2="1164" y2="44.0" stroke="#EEF0F3" />
                  <text x="32" y="47.5" textAnchor="end" fontSize="10.5" fill="#9AA1AC" fontFamily="JetBrains Mono, monospace">{"100"}</text>
                  <rect x="54.0" y="10" width="264.9" height="20" rx="5" fill="#E8EAEE" />
                  <text x="186.5" y="24" textAnchor="middle" fontSize="11" fill="#4B5160" fontWeight="500">{tt("升温到 320 ℃ · 设背压")}</text>
                  <line x1="320.0" y1="44" x2="320.0" y2="302" stroke="#E2E4E9" strokeDasharray="2 3" />
                  <rect x="321.0" y="10" width="138.5" height="20" rx="5" fill="#E8EAEE" />
                  <text x="390.2" y="24" textAnchor="middle" fontSize="11" fill="#4B5160" fontWeight="500">{tt("等待 10 min")}</text>
                  <line x1="460.5" y1="44" x2="460.5" y2="302" stroke="#E2E4E9" strokeDasharray="2 3" />
                  <rect x="461.5" y="10" width="82.3" height="20" rx="5" fill="#E8EAEE" />
                  <text x="502.6" y="24" textAnchor="middle" fontSize="11" fill="#4B5160" fontWeight="500">{tt("第 1 遍")}</text>
                  <line x1="544.8" y1="44" x2="544.8" y2="302" stroke="#E2E4E9" strokeDasharray="2 3" />
                  <rect x="545.8" y="10" width="68.2" height="20" rx="5" fill="#16181D" />
                  <text x="579.9" y="24" textAnchor="middle" fontSize="11" fill="#fff" fontWeight="600">{tt("第 2 遍")}</text>
                  <line x1="615.0" y1="44" x2="615.0" y2="302" stroke="#E2E4E9" strokeDasharray="2 3" />
                  <rect x="630.1" y="10" width="82.3" height="20" rx="5" fill="#F4F5F7" />
                  <text x="671.2" y="24" textAnchor="middle" fontSize="11" fill="#9AA1AC" fontWeight="500">{tt("第 3 遍")}</text>
                  <rect x="714.4" y="10" width="40.1" height="20" rx="5" fill="#F4F5F7" />
                  <text x="734.5" y="24" textAnchor="middle" fontSize="11" fill="#9AA1AC" fontWeight="500">{tt("通知")}</text>
                  <rect x="616.0" y="44" width="548.0" height="258" fill="#F7F8FA" />
                  <line x1="40" y1="108.5" x2="1164" y2="108.5" stroke="#C42626" strokeWidth="1.2" strokeDasharray="5 4" />
                  <text x="1164" y="103.5" textAnchor="end" fontSize="10.5" fill="#C42626">{tt("T1 上限 80")}</text>
                  <polyline points="40.0,296.4 43.5,296.4 47.0,296.4 50.5,296.4 54.0,296.4 57.6,290.3 61.1,284.4 64.6,278.7 68.1,273.3 71.6,268.1 75.1,263.0 78.6,258.2 82.2,253.5 85.7,249.1 89.2,244.7 92.7,240.6 96.2,236.6 99.7,232.8 103.2,229.1 106.7,225.5 110.2,222.1 113.8,218.8 117.3,215.6 120.8,212.5 124.3,209.6 127.8,206.8 131.3,204.1 134.8,201.4 138.3,198.9 141.9,196.5 145.4,194.2 148.9,191.9 152.4,189.8 155.9,187.7 159.4,185.7 162.9,183.8 166.4,181.9 170.0,180.1 173.5,178.4 177.0,176.8 180.5,175.2 184.0,173.7 187.5,172.2 191.0,170.8 194.6,169.4 198.1,168.1 201.6,166.8 205.1,165.6 208.6,164.5 212.1,163.3 215.6,162.3 219.1,161.2 222.7,160.2 226.2,159.3 229.7,158.3 233.2,157.4 236.7,156.6 240.2,155.8 243.7,155.0 247.2,154.2 250.8,153.5 254.3,152.8 257.8,152.1 261.3,151.4 264.8,150.8 268.3,150.2 271.8,149.6 275.3,149.0 278.9,148.5 282.4,148.0 285.9,147.5 289.4,147.0 292.9,146.5 296.4,146.1 299.9,145.7 303.4,145.2 306.9,144.8 310.5,144.5 314.0,144.1 317.5,143.7 321.0,143.5 324.5,143.4 328.0,143.0 331.5,142.4 335.1,141.8 338.6,141.2 342.1,140.9 345.6,140.9 349.1,141.0 352.6,141.3 356.1,141.3 359.6,141.2 363.1,141.0 366.7,140.7 370.2,140.7 373.7,140.9 377.2,141.3 380.7,141.8 384.2,142.2 387.7,142.4 391.2,142.4 394.8,142.3 398.3,142.3 401.8,142.5 405.3,142.9 408.8,143.5 412.3,143.9 415.8,144.2 419.4,144.2 422.9,144.0 426.4,143.9 429.9,143.9 433.4,144.1 436.9,144.4 440.4,144.8 443.9,145.0 447.4,144.9 451.0,144.6 454.5,144.3 458.0,144.0 461.5,144.0 465.0,144.2 468.5,144.4 472.0,144.5 475.6,143.4 479.1,142.9 482.6,142.1 486.1,141.2 489.6,140.1 493.1,138.9 496.6,137.5 500.1,136.1 503.6,134.6 507.2,133.1 510.7,131.4 514.2,129.7 517.7,127.9 521.2,126.1 524.7,124.3 528.2,125.6 531.8,127.0 535.3,128.4 538.8,129.7 542.3,130.7 545.8,131.3 549.3,131.6 552.8,132.0 556.3,132.6 559.9,133.3 563.4,133.8 566.9,134.1 570.4,134.0 573.9,134.0 577.4,134.3 580.9,134.7 584.4,135.1 588.0,135.2 591.5,135.0 595.0,134.9 598.5,134.9 602.0,135.2 605.5,135.5 609.0,135.6 612.5,135.5 616.0,135.2" fill="none" stroke="#1AA3C8" strokeWidth="1.6" strokeLinejoin="round" />
                  <polyline points="40.0,285.9 43.5,285.9 47.0,285.9 50.5,285.9 54.0,285.9 57.6,279.3 61.1,273.0 64.6,266.9 68.1,261.1 71.6,255.5 75.1,250.1 78.6,244.8 82.2,239.8 85.7,235.0 89.2,230.4 92.7,225.9 96.2,221.6 99.7,217.5 103.2,213.5 106.7,209.7 110.2,206.0 113.8,202.4 117.3,199.0 120.8,195.8 124.3,192.6 127.8,189.6 131.3,186.6 134.8,183.8 138.3,181.1 141.9,178.5 145.4,176.0 148.9,173.6 152.4,171.3 155.9,169.0 159.4,166.9 162.9,164.8 166.4,162.8 170.0,160.9 173.5,159.1 177.0,157.3 180.5,155.6 184.0,153.9 187.5,152.4 191.0,150.8 194.6,149.4 198.1,148.0 201.6,146.6 205.1,145.3 208.6,144.1 212.1,142.8 215.6,141.7 219.1,140.6 222.7,139.5 226.2,138.5 229.7,137.5 233.2,136.5 236.7,135.6 240.2,134.7 243.7,133.8 247.2,133.0 250.8,132.2 254.3,131.5 257.8,130.7 261.3,130.0 264.8,129.3 268.3,128.7 271.8,128.1 275.3,127.5 278.9,126.9 282.4,126.3 285.9,125.8 289.4,125.3 292.9,124.8 296.4,124.3 299.9,123.8 303.4,123.4 306.9,123.0 310.5,122.5 314.0,122.1 317.5,121.8 321.0,121.5 324.5,121.4 328.0,121.0 331.5,120.4 335.1,119.7 338.6,119.1 342.1,118.7 345.6,118.7 349.1,118.9 352.6,119.1 356.1,119.2 359.6,119.1 363.1,118.8 366.7,118.5 370.2,118.5 373.7,118.7 377.2,119.1 380.7,119.7 384.2,120.1 387.7,120.4 391.2,120.3 394.8,120.2 398.3,120.2 401.8,120.4 405.3,120.9 408.8,121.5 412.3,122.0 415.8,122.3 419.4,122.3 422.9,122.1 426.4,121.9 429.9,121.9 433.4,122.1 436.9,122.5 440.4,122.9 443.9,123.1 447.4,123.0 451.0,122.7 454.5,122.3 458.0,122.1 461.5,122.0 465.0,122.2 468.5,122.5 472.0,122.6 475.6,121.4 479.1,120.9 482.6,120.0 486.1,119.0 489.6,117.8 493.1,116.5 496.6,115.1 500.1,113.6 503.6,112.0 507.2,110.3 510.7,108.5 514.2,106.7 517.7,104.8 521.2,102.8 524.7,100.8 528.2,102.3 531.8,103.7 535.3,105.2 538.8,106.6 542.3,107.7 545.8,108.4 549.3,108.8 552.8,109.2 556.3,109.8 559.9,110.6 563.4,111.1 566.9,111.4 570.4,111.3 573.9,111.3 577.4,111.6 580.9,112.0 584.4,112.4 588.0,112.6 591.5,112.4 595.0,112.2 598.5,112.3 602.0,112.6 605.5,112.9 609.0,113.0 612.5,112.9 616.0,112.6" fill="none" stroke="#16181D" strokeWidth="2" strokeLinejoin="round" clipPath="url(#b80)" />
                  <polyline points="40.0,285.9 43.5,285.9 47.0,285.9 50.5,285.9 54.0,285.9 57.6,279.3 61.1,273.0 64.6,266.9 68.1,261.1 71.6,255.5 75.1,250.1 78.6,244.8 82.2,239.8 85.7,235.0 89.2,230.4 92.7,225.9 96.2,221.6 99.7,217.5 103.2,213.5 106.7,209.7 110.2,206.0 113.8,202.4 117.3,199.0 120.8,195.8 124.3,192.6 127.8,189.6 131.3,186.6 134.8,183.8 138.3,181.1 141.9,178.5 145.4,176.0 148.9,173.6 152.4,171.3 155.9,169.0 159.4,166.9 162.9,164.8 166.4,162.8 170.0,160.9 173.5,159.1 177.0,157.3 180.5,155.6 184.0,153.9 187.5,152.4 191.0,150.8 194.6,149.4 198.1,148.0 201.6,146.6 205.1,145.3 208.6,144.1 212.1,142.8 215.6,141.7 219.1,140.6 222.7,139.5 226.2,138.5 229.7,137.5 233.2,136.5 236.7,135.6 240.2,134.7 243.7,133.8 247.2,133.0 250.8,132.2 254.3,131.5 257.8,130.7 261.3,130.0 264.8,129.3 268.3,128.7 271.8,128.1 275.3,127.5 278.9,126.9 282.4,126.3 285.9,125.8 289.4,125.3 292.9,124.8 296.4,124.3 299.9,123.8 303.4,123.4 306.9,123.0 310.5,122.5 314.0,122.1 317.5,121.8 321.0,121.5 324.5,121.4 328.0,121.0 331.5,120.4 335.1,119.7 338.6,119.1 342.1,118.7 345.6,118.7 349.1,118.9 352.6,119.1 356.1,119.2 359.6,119.1 363.1,118.8 366.7,118.5 370.2,118.5 373.7,118.7 377.2,119.1 380.7,119.7 384.2,120.1 387.7,120.4 391.2,120.3 394.8,120.2 398.3,120.2 401.8,120.4 405.3,120.9 408.8,121.5 412.3,122.0 415.8,122.3 419.4,122.3 422.9,122.1 426.4,121.9 429.9,121.9 433.4,122.1 436.9,122.5 440.4,122.9 443.9,123.1 447.4,123.0 451.0,122.7 454.5,122.3 458.0,122.1 461.5,122.0 465.0,122.2 468.5,122.5 472.0,122.6 475.6,121.4 479.1,120.9 482.6,120.0 486.1,119.0 489.6,117.8 493.1,116.5 496.6,115.1 500.1,113.6 503.6,112.0 507.2,110.3 510.7,108.5 514.2,106.7 517.7,104.8 521.2,102.8 524.7,100.8 528.2,102.3 531.8,103.7 535.3,105.2 538.8,106.6 542.3,107.7 545.8,108.4 549.3,108.8 552.8,109.2 556.3,109.8 559.9,110.6 563.4,111.1 566.9,111.4 570.4,111.3 573.9,111.3 577.4,111.6 580.9,112.0 584.4,112.4 588.0,112.6 591.5,112.4 595.0,112.2 598.5,112.3 602.0,112.6 605.5,112.9 609.0,113.0 612.5,112.9 616.0,112.6" fill="none" stroke="#C42626" strokeWidth="2" strokeLinejoin="round" clipPath="url(#a80)" />
                  <polyline points="616.0,116.6 1164.0,116.6" fill="none" stroke="#9AA1AC" strokeWidth="1.4" strokeDasharray="5 4" />
                  <circle cx="526.1" cy="101.4" r="4.5" fill="#fff" stroke="#16181D" strokeWidth="1.6" />
                  <path d="M526.1 95.4 L526.1 71.4" stroke="#16181D" strokeWidth="1" />
                  <text x="532.1" y="77.4" fontSize="11" fill="#16181D">{tt("T1 过了 80 → 流速 2.000 → 1.800")}</text>
                  <line x1="616.0" y1="44" x2="616.0" y2="302" stroke="#16181D" strokeWidth="1.5" />
                  <circle cx="616.0" cy="112.6" r="4.5" fill="#16181D" stroke="#fff" strokeWidth="2" />
                  <rect x="594.0" y="308" width="44" height="17" rx="4" fill="#16181D" />
                  <text x="616.0" y="320" textAnchor="middle" fontSize="10.5" fill="#fff" fontFamily="JetBrains Mono, monospace">{"14:43"}</text>
                  <text x="40.0" y="322" textAnchor="middle" fontSize="10.5" fill="#9AA1AC" fontFamily="JetBrains Mono, monospace">{"14:02"}</text>
                  <text x="292.9" y="322" textAnchor="middle" fontSize="10.5" fill="#9AA1AC" fontFamily="JetBrains Mono, monospace">{"14:20"}</text>
                  <text x="854.9" y="322" textAnchor="middle" fontSize="10.5" fill="#9AA1AC" fontFamily="JetBrains Mono, monospace">{"15:00"}</text>
                  <text x="1135.9" y="322" textAnchor="middle" fontSize="10.5" fill="#9AA1AC" fontFamily="JetBrains Mono, monospace">{"15:20"}</text>
                </svg>
              </div>
              <div style={css("display: flex; align-items: center; gap: 18px; font-size: 12px; color: var(--text-2); padding-top: 6px")}>
                <span style={css("flex: 1")}></span>
                <button type="button" className="link" style={css("color: var(--text)")}>
                  <span className="ms" aria-hidden="true" style={css("font-size: 15px;")}>{"description"}</span>
                  {tt("这次运行的记录")}
                </button>
              </div>
            </section>
          </div>
          <section className="card" style={css("width: 360px; flex: none; display: flex; flex-direction: column; min-height: 0")}>
            <div style={css("display: flex; align-items: center; gap: 12px; padding-bottom: 12px; border-bottom: 1px solid var(--line-soft)")}>
              <span style={css("position: relative; display: inline-flex; flex: none")}>
                <span className="runhalo" style={css("width: 40px; height: 40px; border-radius: 50%; background: #fff; box-shadow: inset 0 0 0 2px #1D9E75, 0 0 0 5px rgba(29,158,117,.18); display: inline-flex; align-items: center; justify-content: center")}>
                  <span className="ms" aria-hidden="true" style={css("font-size: 20.0px; color: #16181D;")}>{"thermostat"}</span>
                </span>
              </span>
              <div style={css("flex: 1")}>
                <div style={css("font-size: 11px; color: var(--muted)")}>{tt("第 8 步 · 碳化硅微反应器 · 第 2 / 3 遍")}</div>
                <div style={css("font-size: 16px; font-weight: 600")}>{tt("读温度")}</div>
              </div>
              <span style={css("font-size: 12px; color: #1D9E75; white-space: nowrap")}>{tt("正在做")}</span>
            </div>
            <div style={css("display: flex; align-items: baseline; gap: 10px; padding: 7px 0; border-bottom: 1px solid var(--line-soft); font-size: 12.5px")}>
              <span style={css("color: var(--muted); white-space: nowrap")}>{tt("开始")}</span>
              <span style={css("flex: 1")}></span>
              <span className="mono" style={css("color: var(--text); font-weight: 600; text-align: right")}>{"14:42:44"}</span>
            </div>
            <div style={css("display: flex; align-items: baseline; gap: 10px; padding: 7px 0; border-bottom: 1px solid var(--line-soft); font-size: 12.5px")}>
              <span style={css("color: var(--muted); white-space: nowrap")}>{tt("已经")}</span>
              <span style={css("flex: 1")}></span>
              <span className="mono" style={css("color: var(--text); font-weight: 600; text-align: right")}>{"18 s"}</span>
            </div>
            <div style={css("display: flex; align-items: baseline; gap: 10px; padding: 7px 0; border-bottom: 1px solid var(--line-soft); font-size: 12.5px")}>
              <span style={css("color: var(--muted); white-space: nowrap")}>{tt("读到 T1")}</span>
              <span style={css("flex: 1")}></span>
              <span className="mono" style={css("color: #BA7517; font-weight: 600; text-align: right")}>{"78.6 ℃"}</span>
            </div>
            <div style={css("display: flex; align-items: baseline; gap: 10px; padding: 7px 0; border-bottom: 1px solid var(--line-soft); font-size: 12.5px")}>
              <span style={css("color: var(--muted); white-space: nowrap")}>{tt("读到 T2")}</span>
              <span style={css("flex: 1")}></span>
              <span className="mono" style={css("color: var(--text); font-weight: 600; text-align: right")}>{"71.6 ℃"}</span>
            </div>
            <div style={css("display: flex; align-items: baseline; gap: 10px; padding: 7px 0; border-bottom: 1px solid var(--line-soft); font-size: 12.5px")}>
              <span style={css("color: var(--muted); white-space: nowrap")}>{tt("下一步")}</span>
              <span style={css("flex: 1")}></span>
              <span style={css("color: var(--text); font-weight: 500; text-align: right")}>{tt("如果 T1 > 80 ℃ — 照现在会走「否则」")}</span>
            </div>
            <div style={css("display: flex; align-items: baseline; gap: 8px; margin-top: 16px; padding-bottom: 2px")}>
              <span style={css("font-size: 13px; font-weight: 600")}>{tt("这些情况会自己停下")}</span>
              <span style={css("font-size: 11px; color: var(--muted)")}>{tt("都还没碰到")}</span>
            </div>
            <div style={css("display: flex; gap: 10px; padding: 8px 0; border-bottom: 1px solid var(--line-soft); font-size: 12.5px")}>
              <span style={css("width: 7px; height: 7px; border-radius: 50%; background: #C9CDD3; margin-top: 6px; flex: none")}></span>
              <div style={css("flex: 1; min-width: 0")}>
                <div>{tt("任何一台设备断了 10 s 以上")}</div>
                <div style={css("font-size: 11.5px; color: var(--muted)")}>{tt("暂停，连上后从这一步接着跑")}</div>
              </div>
              <span style={css("font-size: 11px; color: var(--faint); white-space: nowrap")}></span>
            </div>
            <div style={css("display: flex; gap: 10px; padding: 8px 0; border-bottom: 1px solid var(--line-soft); font-size: 12.5px")}>
              <span style={css("width: 7px; height: 7px; border-radius: 50%; background: #C9CDD3; margin-top: 6px; flex: none")}></span>
              <div style={css("flex: 1; min-width: 0")}>
                <div>{tt("碳化硅 T1 超过 90 ℃")}</div>
                <div style={css("font-size: 11.5px; color: var(--muted)")}>{tt("暂停，同时让高温炉停止加热")}</div>
              </div>
              <span style={css("font-size: 11px; color: var(--faint); white-space: nowrap")}></span>
            </div>
            <div style={css("display: flex; gap: 10px; padding: 8px 0; border-bottom: 1px solid var(--line-soft); font-size: 12.5px")}>
              <span style={css("width: 7px; height: 7px; border-radius: 50%; background: #C9CDD3; margin-top: 6px; flex: none")}></span>
              <div style={css("flex: 1; min-width: 0")}>
                <div>{tt("有人按了急停")}</div>
                <div style={css("font-size: 11.5px; color: var(--muted)")}>{tt("马上停，不再接着跑")}</div>
              </div>
              <span style={css("font-size: 11px; color: var(--faint); white-space: nowrap")}></span>
            </div>
            <div style={css("display: flex; align-items: baseline; gap: 10px; padding: 7px 0; border-bottom: 1px solid var(--line-soft); font-size: 12.5px")}>
              <span style={css("color: var(--muted); white-space: nowrap")}>{tt("要接着跑从哪开始")}</span>
              <span style={css("flex: 1")}></span>
              <span style={css("color: var(--text); font-weight: 500; text-align: right")}>{tt("第 2 遍开头 · 14:38")}</span>
            </div>
            <span style={css("flex: 1")}></span>
            <div style={css("display: flex; align-items: baseline; gap: 10px; padding: 7px 0; border-bottom: 1px solid var(--line-soft); font-size: 12.5px")}>
              <span style={css("color: var(--muted); white-space: nowrap")}>{tt("谁在控制")}</span>
              <span style={css("flex: 1")}></span>
              <span style={css("color: var(--text); font-weight: 500; text-align: right")}>{tt("这台工作站 · 张工")}</span>
            </div>
            <div style={css("display: flex; align-items: center; gap: 14px; padding-top: 12px; font-size: 12.5px")}>
              <button type="button" className="link" style={css("color: var(--text)")}>
                <span className="ms" aria-hidden="true" style={css("font-size: 15px;")}>{"skip_next"}</span>
                {tt("跳过这一步")}
              </button>
              <button type="button" className="link" style={css("color: var(--text)")}>
                <span className="ms" aria-hidden="true" style={css("font-size: 15px;")}>{"pause_circle"}</span>
                {tt("做完这一步就暂停")}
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
      <div style={css("position: absolute; inset: 0; background: rgba(236,237,241,.86); z-index: 40")}></div>
      <div style={css("position: absolute; inset: 0; z-index: 41; display: flex; align-items: center; justify-content: center; gap: 28px")}>
        <section style={css("width: 560px; background: #fff; border-radius: 20px; box-shadow: 0 0 0 1px var(--line); padding: 24px 28px 22px")}>
          <div style={css("display: flex; align-items: center; gap: 8px; font-size: 12.5px; color: var(--muted)")}>
            <span className="" style={css("width: 8px; height: 8px; border-radius: 50%; background: #1D9E75; display: inline-block; flex: none")}></span>
            {tt("流程在跑 · 每 1 s 刷新")}
            <span style={css("flex: 1")}></span>
            <span className="mono">{"14:43:20"}</span>
          </div>
          <div style={css("font-size: 22px; font-weight: 600; margin-top: 8px")}>{tt("升温后连续反应")}</div>
          <div style={css("font-size: 13px; color: var(--text-2); margin-top: 2px")}>
            {tt("第 8 步「读温度」 · 第 2 / 3 遍 · 还要约")}{" "}
            <b>{"1 h 12 min"}</b>
          </div>
          <div style={css("height: 6px; border-radius: 3px; background: var(--track); margin-top: 12px; position: relative")}>
            <span style={css("position: absolute; left: 0; top: 0; bottom: 0; width: 64%; border-radius: 3px; background: var(--text)")}></span>
          </div>
          <div style={css("display: flex; gap: 16px; border-bottom: 1px solid var(--line-soft); padding-bottom: 14px")}>
            <div style={css("flex: 1; padding: 12px 0 0")}>
              <div style={css("font-size: 12px; color: #C42626; font-weight: 600")}>{tt("T1 出口")}</div>
              <div style={css("display: flex; align-items: baseline; gap: 4px")}>
                <span style={css("font-family: Poppins, 'Noto Sans SC', sans-serif; font-variant-numeric: tabular-nums; letter-spacing: -0.02em; font-size: 30px; font-weight: 500; color: #C42626")}>{"82.4"}</span>
                <span style={css("font-size: 12px; color: var(--muted)")}>{"℃"}</span>
              </div>
              <div style={css("font-size: 11.5px; color: #C42626")}>{tt("超过上限 80")}</div>
            </div>
            <div style={css("flex: 1; padding: 12px 0 0")}>
              <div style={css("font-size: 12px; color: var(--muted); font-weight: 400")}>{tt("背压 P")}</div>
              <div style={css("display: flex; align-items: baseline; gap: 4px")}>
                <span style={css("font-family: Poppins, 'Noto Sans SC', sans-serif; font-variant-numeric: tabular-nums; letter-spacing: -0.02em; font-size: 30px; font-weight: 500; color: #16181D")}>{"3.12"}</span>
                <span style={css("font-size: 12px; color: var(--muted)")}>{"Bar"}</span>
              </div>
            </div>
            <div style={css("flex: 1; padding: 12px 0 0")}>
              <div style={css("font-size: 12px; color: var(--muted); font-weight: 400")}>{tt("柱塞泵")}</div>
              <div style={css("display: flex; align-items: baseline; gap: 4px")}>
                <span style={css("font-family: Poppins, 'Noto Sans SC', sans-serif; font-variant-numeric: tabular-nums; letter-spacing: -0.02em; font-size: 30px; font-weight: 500; color: #16181D")}>{"4.00"}</span>
                <span style={css("font-size: 12px; color: var(--muted)")}>{"mL/min"}</span>
              </div>
            </div>
          </div>
          <div style={css("display: flex; align-items: flex-start; gap: 12px; margin-top: 14px; padding: 12px 14px; border-radius: 12px; box-shadow: inset 0 0 0 1.5px #C42626")}>
            <span className="blink" style={css("margin-top: 2px")}>
              <span className="ms" aria-hidden="true" style={css("font-size: 22px; color: #C42626;")}>{"notifications_active"}</span>
            </span>
            <div style={css("flex: 1")}>
              <div style={css("font-size: 13.5px; font-weight: 600; color: #C42626")}>{tt("1 条报警没确认 · T1 出口温度高")}</div>
              <div style={css("font-size: 12px; color: var(--text-2); margin-top: 2px")}>{tt("14:41 起 · 锁屏不挡报警，声音照常响 · 确认要先解锁")}</div>
            </div>
          </div>
          <div style={css("font-size: 11.5px; color: var(--faint); margin-top: 14px; line-height: 1.6")}>{tt("锁屏时只能看，不能点。急停不用解锁，直接按机器上的红按钮。")}</div>
        </section>
        <section style={css("width: 400px; background: #fff; border-radius: 20px; box-shadow: 0 0 0 1px var(--line); padding: 28px 28px 22px")}>
          <div style={css("display: flex; align-items: center; gap: 10px; font-size: 13px; color: var(--muted)")}>
            <span className="ms" aria-hidden="true" style={css("font-size: 20px; color: var(--slate);")}>{"lock"}</span>
            {tt("已锁屏")}
          </div>
          <div style={css("display: flex; align-items: center; gap: 14px; margin-top: 18px")}>
            <span style={css("width: 60px; height: 60px; border-radius: 50%; background: var(--text); color: #fff; display: inline-flex; align-items: center; justify-content: center; font-weight: 600; font-size: 23px; flex: none")}>{tt("李")}</span>
            <div>
              <div style={css("font-size: 20px; font-weight: 600")}>{tt("李娜")}</div>
              <div style={css("font-size: 12.5px; color: var(--muted)")}>
                {tt("工艺员 ·")}{" "}
                <span className="mono">{"14:30"}</span>
                {" "}{tt("没人动，自动锁的")}
              </div>
            </div>
          </div>
          <div style={css("font-size: 12.5px; color: var(--text-2); margin: 22px 0 6px")}>{tt("输密码解锁")}</div>
          <div style={css("display: flex; align-items: center; height: 48px; padding: 0 14px; border-radius: 12px; box-shadow: inset 0 0 0 1.5px var(--text); font-size: 18px; letter-spacing: 3px; background: #fff")}>
            {"●●●●●"}
            <span style={css("width: 1px; height: 20px; background: var(--text); margin-left: 2px")}></span>
            <span style={css("margin-left: auto; color: var(--slate); letter-spacing: 0")} title={tt("显示密码")}>
              <span className="ms line" aria-hidden="true" style={css("font-size: 20px;")}>{"visibility"}</span>
            </span>
          </div>
          <div style={css("margin-top: 14px")}>
            <button type="button" className="btn primary" style={css("height: 48px; width: 100%; justify-content: center; border-radius: 12px; background: var(--text); font-size: 14px; gap: 8px")}>
              {tt("解锁")}
              <span className="ms" aria-hidden="true" style={css("font-size: 20px;")}>{"lock_open"}</span>
            </button>
          </div>
          <div style={css("display: flex; align-items: center; gap: 8px; margin-top: 14px; font-size: 12.5px; color: var(--text-2)")}>
            <span className="ms line" aria-hidden="true" style={css("font-size: 18px; color: var(--slate);")}>{"badge"}</span>
            {tt("或者刷李娜的工牌")}
          </div>
          <div style={css("height: 1px; background: var(--line-soft); margin: 18px 0 12px")}></div>
          <button type="button" style={css("display: flex; align-items: center; gap: 10px; width: 100%; text-align: left; font-size: 13px")}>
            <span className="ms line" aria-hidden="true" style={css("font-size: 20px; color: var(--slate);")}>{"switch_account"}</span>
            <span style={css("flex: 1")}>
              <span style={css("display: block; font-weight: 500")}>{tt("换一个人登录")}</span>
              <span style={css("display: block; font-size: 11.5px; color: var(--muted)")}>{tt("交班用 · 流程不停，李娜会被退出")}</span>
            </span>
            <span className="ms" aria-hidden="true" style={css("font-size: 20px; color: var(--faint);")}>{"chevron_right"}</span>
          </button>
          <div style={css("font-size: 11.5px; color: var(--faint); margin-top: 14px")}>{tt("输错 5 次锁 5 min · 解锁和换人都记进审计")}</div>
        </section>
      </div>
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
