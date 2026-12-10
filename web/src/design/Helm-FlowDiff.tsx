// @ts-nocheck
// 由 tools/dc2tsx.py 从设计稿画板「Helm-FlowDiff.dc.html」生成，之后可手改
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
      <main className="page" style={css("flex: 1 1 auto; min-height: 0; position: relative")}>
        <section className="card" style={css("display: flex; align-items: center; gap: 16px; flex: none")}>
          <button type="button" aria-label={tt("返回")} style={css("width: 36px; height: 36px; display: inline-flex; align-items: center; justify-content: center")}>
            <span className="ms" aria-hidden="true" style={css("font-size: 22px;")}>{"arrow_back"}</span>
          </button>
          <div>
            <div className="muted" style={css("font-size: 11px")}>{tt("流程设计 / 升温后连续反应 / 版本")}</div>
            <div style={css("display: flex; align-items: baseline; gap: 10px")}>
              <span style={css("font-size: 20px; font-weight: 600")}>{tt("v7 和 v8 对比")}</span>
              <span className="muted" style={css("font-size: 12px")}>{tt("左边是现在在用的，右边是要发布的")}</span>
            </div>
          </div>
          <span style={css("flex: 1")}></span>
          <div className="seg" style={css("font-size: 12px")}>
            <button type="button" className="" style={css("")}>{tt("只看改了的")}</button>
            <button type="button" className="on" style={css("background: var(--text); color: #fff; box-shadow: none")}>{tt("全部步骤")}</button>
          </div>
          <span style={css("font-size: 12px; color: var(--muted); margin-left: 8px")}>{tt("和")}</span>
          <button type="button" className="orig" style={css("padding-left: 12px")}>
            {tt("v7 · 现在在用")}{" "}
            <span className="ms" aria-hidden="true" style={css("font-size: 16px;")}>{"expand_more"}</span>
          </button>
        </section>
        <div className="row" style={css("flex: 1 1 auto; min-height: 0; align-items: stretch")}>
          <section className="card" style={css("flex: 1; min-width: 0; display: flex; flex-direction: column; min-height: 0")}>
            <div style={css("display: grid; grid-template-columns: 1fr 24px 1fr; gap: 8px; padding-bottom: 10px; border-bottom: 1px solid var(--line); margin-bottom: 6px")}>
              <div>
                <span style={css("font-size: 15px; font-weight: 600")}>{"v7"}</span>
                <span className="muted" style={css("font-size: 12px")}>{" "}{tt("· 现在在用 · 12月5日 发布 · 张伟")}</span>
              </div>
              <span></span>
              <div>
                <span style={css("font-size: 15px; font-weight: 600")}>{"v8"}</span>
                <span className="muted" style={css("font-size: 12px")}>{" "}{tt("· 草稿 · 李娜 · 等张伟审核")}</span>
              </div>
            </div>
            <div style={css("display: grid; grid-template-columns: 1fr 24px 1fr; gap: 8px; align-items: center; padding: 2px 0")}>
              <div style={css("display: flex; align-items: center; gap: 10px; height: 46px; padding: 0 12px 0 12px; border-radius: 10px;  font-size: 13px")}>
                <span className="mono" style={css("width: 26px; font-size: 11.5px; color: var(--muted)")}>{"1"}</span>
                <span style={css("width: 26px; height: 26px; border-radius: 50%; background: #fff; box-shadow: inset 0 0 0 1px var(--line); display: inline-flex; align-items: center; justify-content: center")}>
                  <span className="ms" aria-hidden="true" style={css("font-size: 15px; color: #16181D;")}>{"play_arrow"}</span>
                </span>
                <span style={css("flex: 1; min-width: 0")}>{tt("开始")}</span>
              </div>
              <span className="mono" style={css("text-align: center")}></span>
              <div style={css("display: flex; align-items: center; gap: 10px; height: 46px; padding: 0 12px 0 12px; border-radius: 10px;  font-size: 13px")}>
                <span className="mono" style={css("width: 26px; font-size: 11.5px; color: var(--muted)")}>{"1"}</span>
                <span style={css("width: 26px; height: 26px; border-radius: 50%; background: #fff; box-shadow: inset 0 0 0 1px var(--line); display: inline-flex; align-items: center; justify-content: center")}>
                  <span className="ms" aria-hidden="true" style={css("font-size: 15px; color: #16181D;")}>{"play_arrow"}</span>
                </span>
                <span style={css("flex: 1; min-width: 0")}>{tt("开始")}</span>
              </div>
            </div>
            <div style={css("display: grid; grid-template-columns: 1fr 24px 1fr; gap: 8px; align-items: center; padding: 2px 0")}>
              <div style={css("display: flex; align-items: center; gap: 10px; height: 46px; padding: 0 12px 0 12px; border-radius: 10px;  font-size: 13px")}>
                <span className="mono" style={css("width: 26px; font-size: 11.5px; color: var(--muted)")}>{"2"}</span>
                <span style={css("width: 26px; height: 26px; border-radius: 50%; background: #fff; box-shadow: inset 0 0 0 1px var(--line); display: inline-flex; align-items: center; justify-content: center")}>
                  <span className="ms" aria-hidden="true" style={css("font-size: 15px; color: #16181D;")}>{"speed"}</span>
                </span>
                <span style={css("flex: 1; min-width: 0")}>{tt("柱塞泵 设流速")}</span>
                <span className="mono" style={css("font-size: 12.5px; color: var(--text-2); font-weight: 400")}>{"2.000 mL/min"}</span>
              </div>
              <span className="mono" style={css("text-align: center")}></span>
              <div style={css("display: flex; align-items: center; gap: 10px; height: 46px; padding: 0 12px 0 12px; border-radius: 10px;  font-size: 13px")}>
                <span className="mono" style={css("width: 26px; font-size: 11.5px; color: var(--muted)")}>{"2"}</span>
                <span style={css("width: 26px; height: 26px; border-radius: 50%; background: #fff; box-shadow: inset 0 0 0 1px var(--line); display: inline-flex; align-items: center; justify-content: center")}>
                  <span className="ms" aria-hidden="true" style={css("font-size: 15px; color: #16181D;")}>{"speed"}</span>
                </span>
                <span style={css("flex: 1; min-width: 0")}>{tt("柱塞泵 设流速")}</span>
                <span className="mono" style={css("font-size: 12.5px; color: var(--text-2); font-weight: 400")}>{"2.000 mL/min"}</span>
              </div>
            </div>
            <div style={css("display: grid; grid-template-columns: 1fr 24px 1fr; gap: 8px; align-items: center; padding: 2px 0")}>
              <div style={css("display: flex; align-items: center; gap: 10px; height: 46px; padding: 0 12px 0 12px; border-radius: 10px;  font-size: 13px")}>
                <span className="mono" style={css("width: 26px; font-size: 11.5px; color: var(--muted)")}>{"3"}</span>
                <span style={css("width: 26px; height: 26px; border-radius: 50%; background: #fff; box-shadow: inset 0 0 0 1px var(--line); display: inline-flex; align-items: center; justify-content: center")}>
                  <span className="ms" aria-hidden="true" style={css("font-size: 15px; color: #16181D;")}>{"device_thermostat"}</span>
                </span>
                <span style={css("flex: 1; min-width: 0")}>{tt("高温炉 升到 320 ℃")}</span>
              </div>
              <span className="mono" style={css("text-align: center")}></span>
              <div style={css("display: flex; align-items: center; gap: 10px; height: 46px; padding: 0 12px 0 12px; border-radius: 10px;  font-size: 13px")}>
                <span className="mono" style={css("width: 26px; font-size: 11.5px; color: var(--muted)")}>{"3"}</span>
                <span style={css("width: 26px; height: 26px; border-radius: 50%; background: #fff; box-shadow: inset 0 0 0 1px var(--line); display: inline-flex; align-items: center; justify-content: center")}>
                  <span className="ms" aria-hidden="true" style={css("font-size: 15px; color: #16181D;")}>{"device_thermostat"}</span>
                </span>
                <span style={css("flex: 1; min-width: 0")}>{tt("高温炉 升到 320 ℃")}</span>
              </div>
            </div>
            <div style={css("display: grid; grid-template-columns: 1fr 24px 1fr; gap: 8px; align-items: center; padding: 2px 0")}>
              <div style={css("display: flex; align-items: center; gap: 10px; height: 46px; padding: 0 12px 0 12px; border-radius: 10px; background: #F7F8FA; font-size: 13px")}>
                <span className="mono" style={css("width: 26px; font-size: 11.5px; color: var(--muted)")}>{"4"}</span>
                <span style={css("width: 26px; height: 26px; border-radius: 50%; background: #fff; box-shadow: inset 0 0 0 1px var(--line); display: inline-flex; align-items: center; justify-content: center")}>
                  <span className="ms" aria-hidden="true" style={css("font-size: 15px; color: #16181D;")}>{"trending_up"}</span>
                </span>
                <span style={css("flex: 1; min-width: 0")}>{tt("升温速度")}</span>
                <span className="mono" style={css("font-size: 12.5px; color: var(--text-2); font-weight: 400")}>{"5 ℃/min"}</span>
              </div>
              <span className="mono" style={css("text-align: center")}><span style={css("color: #BA7517; font-weight: 700")}>{"~"}</span></span>
              <div style={css("display: flex; align-items: center; gap: 10px; height: 46px; padding: 0 12px 0 12px; border-radius: 10px; background: #FFF6E5; font-size: 13px")}>
                <span className="mono" style={css("width: 26px; font-size: 11.5px; color: var(--muted)")}>{"4"}</span>
                <span style={css("width: 26px; height: 26px; border-radius: 50%; background: #fff; box-shadow: inset 0 0 0 1px var(--line); display: inline-flex; align-items: center; justify-content: center")}>
                  <span className="ms" aria-hidden="true" style={css("font-size: 15px; color: #16181D;")}>{"trending_up"}</span>
                </span>
                <span style={css("flex: 1; min-width: 0")}>{tt("升温速度")}</span>
                <span className="mono" style={css("font-size: 12.5px; color: #BA7517; font-weight: 600")}>{"4 ℃/min"}</span>
              </div>
            </div>
            <div style={css("display: grid; grid-template-columns: 1fr 24px 1fr; gap: 8px; align-items: center; padding: 2px 0")}>
              <div style={css("display: flex; align-items: center; gap: 10px; height: 46px; padding: 0 12px 0 12px; border-radius: 10px;  font-size: 13px")}>
                <span className="mono" style={css("width: 26px; font-size: 11.5px; color: var(--muted)")}>{"5"}</span>
                <span style={css("width: 26px; height: 26px; border-radius: 50%; background: #fff; box-shadow: inset 0 0 0 1px var(--line); display: inline-flex; align-items: center; justify-content: center")}>
                  <span className="ms" aria-hidden="true" style={css("font-size: 15px; color: #16181D;")}>{"compress"}</span>
                </span>
                <span style={css("flex: 1; min-width: 0")}>{tt("背压 设定")}</span>
                <span className="mono" style={css("font-size: 12.5px; color: var(--text-2); font-weight: 400")}>{"3.00 Bar"}</span>
              </div>
              <span className="mono" style={css("text-align: center")}></span>
              <div style={css("display: flex; align-items: center; gap: 10px; height: 46px; padding: 0 12px 0 12px; border-radius: 10px;  font-size: 13px")}>
                <span className="mono" style={css("width: 26px; font-size: 11.5px; color: var(--muted)")}>{"5"}</span>
                <span style={css("width: 26px; height: 26px; border-radius: 50%; background: #fff; box-shadow: inset 0 0 0 1px var(--line); display: inline-flex; align-items: center; justify-content: center")}>
                  <span className="ms" aria-hidden="true" style={css("font-size: 15px; color: #16181D;")}>{"compress"}</span>
                </span>
                <span style={css("flex: 1; min-width: 0")}>{tt("背压 设定")}</span>
                <span className="mono" style={css("font-size: 12.5px; color: var(--text-2); font-weight: 400")}>{"3.00 Bar"}</span>
              </div>
            </div>
            <div style={css("display: grid; grid-template-columns: 1fr 24px 1fr; gap: 8px; align-items: center; padding: 2px 0")}>
              <div style={css("display: flex; align-items: center; gap: 10px; height: 46px; padding: 0 12px 0 12px; border-radius: 10px;  font-size: 13px")}>
                <span className="mono" style={css("width: 26px; font-size: 11.5px; color: var(--muted)")}>{"6"}</span>
                <span style={css("width: 26px; height: 26px; border-radius: 50%; background: #fff; box-shadow: inset 0 0 0 1px var(--line); display: inline-flex; align-items: center; justify-content: center")}>
                  <span className="ms" aria-hidden="true" style={css("font-size: 15px; color: #16181D;")}>{"timer"}</span>
                </span>
                <span style={css("flex: 1; min-width: 0")}>{tt("等待 稳定")}</span>
                <span className="mono" style={css("font-size: 12.5px; color: var(--text-2); font-weight: 400")}>{"10 min"}</span>
              </div>
              <span className="mono" style={css("text-align: center")}></span>
              <div style={css("display: flex; align-items: center; gap: 10px; height: 46px; padding: 0 12px 0 12px; border-radius: 10px;  font-size: 13px")}>
                <span className="mono" style={css("width: 26px; font-size: 11.5px; color: var(--muted)")}>{"6"}</span>
                <span style={css("width: 26px; height: 26px; border-radius: 50%; background: #fff; box-shadow: inset 0 0 0 1px var(--line); display: inline-flex; align-items: center; justify-content: center")}>
                  <span className="ms" aria-hidden="true" style={css("font-size: 15px; color: #16181D;")}>{"timer"}</span>
                </span>
                <span style={css("flex: 1; min-width: 0")}>{tt("等待 稳定")}</span>
                <span className="mono" style={css("font-size: 12.5px; color: var(--text-2); font-weight: 400")}>{"10 min"}</span>
              </div>
            </div>
            <div style={css("display: grid; grid-template-columns: 1fr 24px 1fr; gap: 8px; align-items: center; padding: 2px 0")}>
              <div style={css("display: flex; align-items: center; gap: 10px; height: 46px; padding: 0 12px 0 12px; border-radius: 10px;  font-size: 13px")}>
                <span className="mono" style={css("width: 26px; font-size: 11.5px; color: var(--muted)")}>{"7"}</span>
                <span style={css("width: 26px; height: 26px; border-radius: 50%; background: #fff; box-shadow: inset 0 0 0 1px var(--line); display: inline-flex; align-items: center; justify-content: center")}>
                  <span className="ms" aria-hidden="true" style={css("font-size: 15px; color: #16181D;")}>{"repeat"}</span>
                </span>
                <span style={css("flex: 1; min-width: 0")}>{tt("重复 3 次")}</span>
              </div>
              <span className="mono" style={css("text-align: center")}></span>
              <div style={css("display: flex; align-items: center; gap: 10px; height: 46px; padding: 0 12px 0 12px; border-radius: 10px;  font-size: 13px")}>
                <span className="mono" style={css("width: 26px; font-size: 11.5px; color: var(--muted)")}>{"7"}</span>
                <span style={css("width: 26px; height: 26px; border-radius: 50%; background: #fff; box-shadow: inset 0 0 0 1px var(--line); display: inline-flex; align-items: center; justify-content: center")}>
                  <span className="ms" aria-hidden="true" style={css("font-size: 15px; color: #16181D;")}>{"repeat"}</span>
                </span>
                <span style={css("flex: 1; min-width: 0")}>{tt("重复 3 次")}</span>
              </div>
            </div>
            <div style={css("display: grid; grid-template-columns: 1fr 24px 1fr; gap: 8px; align-items: center; padding: 2px 0")}>
              <div style={css("display: flex; align-items: center; gap: 10px; height: 46px; padding: 0 12px 0 34px; border-radius: 10px;  font-size: 13px")}>
                <span className="mono" style={css("width: 26px; font-size: 11.5px; color: var(--muted)")}>{"7.1"}</span>
                <span style={css("width: 26px; height: 26px; border-radius: 50%; background: #fff; box-shadow: inset 0 0 0 1px var(--line); display: inline-flex; align-items: center; justify-content: center")}>
                  <span className="ms" aria-hidden="true" style={css("font-size: 15px; color: #16181D;")}>{"thermostat"}</span>
                </span>
                <span style={css("flex: 1; min-width: 0")}>{tt("读温度")}</span>
              </div>
              <span className="mono" style={css("text-align: center")}></span>
              <div style={css("display: flex; align-items: center; gap: 10px; height: 46px; padding: 0 12px 0 34px; border-radius: 10px;  font-size: 13px")}>
                <span className="mono" style={css("width: 26px; font-size: 11.5px; color: var(--muted)")}>{"7.1"}</span>
                <span style={css("width: 26px; height: 26px; border-radius: 50%; background: #fff; box-shadow: inset 0 0 0 1px var(--line); display: inline-flex; align-items: center; justify-content: center")}>
                  <span className="ms" aria-hidden="true" style={css("font-size: 15px; color: #16181D;")}>{"thermostat"}</span>
                </span>
                <span style={css("flex: 1; min-width: 0")}>{tt("读温度")}</span>
              </div>
            </div>
            <div style={css("display: grid; grid-template-columns: 1fr 24px 1fr; gap: 8px; align-items: center; padding: 2px 0")}>
              <div style={css("height: 46px; border-radius: 10px; background: repeating-linear-gradient(-45deg, #F7F8FA 0 6px, #fff 6px 12px); box-shadow: inset 0 0 0 1px var(--line-soft)")}></div>
              <span className="mono" style={css("text-align: center")}><span style={css("color: #1D9E75; font-weight: 700")}>{"+"}</span></span>
              <div style={css("display: flex; align-items: center; gap: 10px; height: 46px; padding: 0 12px 0 34px; border-radius: 10px; background: #E8F5EF; font-size: 13px")}>
                <span className="mono" style={css("width: 26px; font-size: 11.5px; color: var(--muted)")}>{"7.2"}</span>
                <span style={css("width: 26px; height: 26px; border-radius: 50%; background: #fff; box-shadow: inset 0 0 0 1px var(--line); display: inline-flex; align-items: center; justify-content: center")}>
                  <span className="ms" aria-hidden="true" style={css("font-size: 15px; color: #16181D;")}>{"timer"}</span>
                </span>
                <span style={css("flex: 1; min-width: 0")}>{tt("每遍之间等 5 min")}</span>
                <span className="mono" style={css("font-size: 12.5px; color: #1D9E75; font-weight: 600")}>{"5 min"}</span>
              </div>
            </div>
            <div style={css("display: grid; grid-template-columns: 1fr 24px 1fr; gap: 8px; align-items: center; padding: 2px 0")}>
              <div style={css("display: flex; align-items: center; gap: 10px; height: 46px; padding: 0 12px 0 12px; border-radius: 10px;  font-size: 13px")}>
                <span className="mono" style={css("width: 26px; font-size: 11.5px; color: var(--muted)")}>{"8"}</span>
                <span style={css("width: 26px; height: 26px; border-radius: 50%; background: #fff; box-shadow: inset 0 0 0 1px var(--line); display: inline-flex; align-items: center; justify-content: center")}>
                  <span className="ms" aria-hidden="true" style={css("font-size: 15px; color: #16181D;")}>{"edit_note"}</span>
                </span>
                <span style={css("flex: 1; min-width: 0")}>{tt("记一笔")}</span>
              </div>
              <span className="mono" style={css("text-align: center")}></span>
              <div style={css("display: flex; align-items: center; gap: 10px; height: 46px; padding: 0 12px 0 12px; border-radius: 10px;  font-size: 13px")}>
                <span className="mono" style={css("width: 26px; font-size: 11.5px; color: var(--muted)")}>{"8"}</span>
                <span style={css("width: 26px; height: 26px; border-radius: 50%; background: #fff; box-shadow: inset 0 0 0 1px var(--line); display: inline-flex; align-items: center; justify-content: center")}>
                  <span className="ms" aria-hidden="true" style={css("font-size: 15px; color: #16181D;")}>{"edit_note"}</span>
                </span>
                <span style={css("flex: 1; min-width: 0")}>{tt("记一笔")}</span>
              </div>
            </div>
            <div style={css("display: grid; grid-template-columns: 1fr 24px 1fr; gap: 8px; align-items: center; padding: 2px 0")}>
              <div style={css("display: flex; align-items: center; gap: 10px; height: 46px; padding: 0 12px 0 12px; border-radius: 10px; background: #F7F8FA; font-size: 13px")}>
                <span className="mono" style={css("width: 26px; font-size: 11.5px; color: var(--muted)")}>{"9"}</span>
                <span style={css("width: 26px; height: 26px; border-radius: 50%; background: #fff; box-shadow: inset 0 0 0 1px var(--line); display: inline-flex; align-items: center; justify-content: center")}>
                  <span className="ms" aria-hidden="true" style={css("font-size: 15px; color: #16181D;")}>{"question_mark"}</span>
                </span>
                <span style={css("flex: 1; min-width: 0")}>{tt("如果 T1 > … ℃ → 降流速")}</span>
                <span className="mono" style={css("font-size: 12.5px; color: var(--text-2); font-weight: 400")}>{"80 ℃"}</span>
              </div>
              <span className="mono" style={css("text-align: center")}><span style={css("color: #BA7517; font-weight: 700")}>{"~"}</span></span>
              <div style={css("display: flex; align-items: center; gap: 10px; height: 46px; padding: 0 12px 0 12px; border-radius: 10px; background: #FFF6E5; font-size: 13px")}>
                <span className="mono" style={css("width: 26px; font-size: 11.5px; color: var(--muted)")}>{"9"}</span>
                <span style={css("width: 26px; height: 26px; border-radius: 50%; background: #fff; box-shadow: inset 0 0 0 1px var(--line); display: inline-flex; align-items: center; justify-content: center")}>
                  <span className="ms" aria-hidden="true" style={css("font-size: 15px; color: #16181D;")}>{"question_mark"}</span>
                </span>
                <span style={css("flex: 1; min-width: 0")}>{tt("如果 T1 > … ℃ → 降流速")}</span>
                <span className="mono" style={css("font-size: 12.5px; color: #BA7517; font-weight: 600")}>{"78 ℃"}</span>
              </div>
            </div>
            <div style={css("display: grid; grid-template-columns: 1fr 24px 1fr; gap: 8px; align-items: center; padding: 2px 0")}>
              <div style={css("display: flex; align-items: center; gap: 10px; height: 46px; padding: 0 12px 0 12px; border-radius: 10px;  font-size: 13px")}>
                <span className="mono" style={css("width: 26px; font-size: 11.5px; color: var(--muted)")}>{"10"}</span>
                <span style={css("width: 26px; height: 26px; border-radius: 50%; background: #fff; box-shadow: inset 0 0 0 1px var(--line); display: inline-flex; align-items: center; justify-content: center")}>
                  <span className="ms" aria-hidden="true" style={css("font-size: 15px; color: #16181D;")}>{"notifications"}</span>
                </span>
                <span style={css("flex: 1; min-width: 0")}>{tt("发通知")}</span>
              </div>
              <span className="mono" style={css("text-align: center")}></span>
              <div style={css("display: flex; align-items: center; gap: 10px; height: 46px; padding: 0 12px 0 12px; border-radius: 10px;  font-size: 13px")}>
                <span className="mono" style={css("width: 26px; font-size: 11.5px; color: var(--muted)")}>{"10"}</span>
                <span style={css("width: 26px; height: 26px; border-radius: 50%; background: #fff; box-shadow: inset 0 0 0 1px var(--line); display: inline-flex; align-items: center; justify-content: center")}>
                  <span className="ms" aria-hidden="true" style={css("font-size: 15px; color: #16181D;")}>{"notifications"}</span>
                </span>
                <span style={css("flex: 1; min-width: 0")}>{tt("发通知")}</span>
              </div>
            </div>
            <div style={css("display: grid; grid-template-columns: 1fr 24px 1fr; gap: 8px; align-items: center; padding: 2px 0")}>
              <div style={css("display: flex; align-items: center; gap: 10px; height: 46px; padding: 0 12px 0 12px; border-radius: 10px;  font-size: 13px")}>
                <span className="mono" style={css("width: 26px; font-size: 11.5px; color: var(--muted)")}>{"11"}</span>
                <span style={css("width: 26px; height: 26px; border-radius: 50%; background: #fff; box-shadow: inset 0 0 0 1px var(--line); display: inline-flex; align-items: center; justify-content: center")}>
                  <span className="ms" aria-hidden="true" style={css("font-size: 15px; color: #16181D;")}>{"flag"}</span>
                </span>
                <span style={css("flex: 1; min-width: 0")}>{tt("结束")}</span>
              </div>
              <span className="mono" style={css("text-align: center")}></span>
              <div style={css("display: flex; align-items: center; gap: 10px; height: 46px; padding: 0 12px 0 12px; border-radius: 10px;  font-size: 13px")}>
                <span className="mono" style={css("width: 26px; font-size: 11.5px; color: var(--muted)")}>{"11"}</span>
                <span style={css("width: 26px; height: 26px; border-radius: 50%; background: #fff; box-shadow: inset 0 0 0 1px var(--line); display: inline-flex; align-items: center; justify-content: center")}>
                  <span className="ms" aria-hidden="true" style={css("font-size: 15px; color: #16181D;")}>{"flag"}</span>
                </span>
                <span style={css("flex: 1; min-width: 0")}>{tt("结束")}</span>
              </div>
            </div>
          </section>
          <section className="card" style={css("width: 380px; flex: none; display: flex; flex-direction: column")}>
            <h3 style={css("margin: 0")}>{tt("改了 3 处")}</h3>
            <div className="muted" style={css("font-size: 12px; margin-top: 2px")}>{tt("自动比出来的 · 点一处跳到那一步")}</div>
            <div style={css("display: flex; gap: 10px; padding: 10px 0; border-bottom: 1px solid var(--line-soft); font-size: 12.5px")}>
              <span className="mono" style={css("color: #1D9E75; font-weight: 700; width: 12px")}>{"+"}</span>
              <div>
                <div>{tt("第 7 步「重复」里加「每遍之间等 5 min」")}</div>
                <div style={css("font-size: 11.5px; color: var(--muted); margin-top: 2px")}>{tt("李娜：让温度稳一下再读")}</div>
              </div>
            </div>
            <div style={css("display: flex; gap: 10px; padding: 10px 0; border-bottom: 1px solid var(--line-soft); font-size: 12.5px")}>
              <span className="mono" style={css("color: #BA7517; font-weight: 700; width: 12px")}>{"~"}</span>
              <div>
                <div>{tt("第 4 步 升温速度 5 → 4 ℃/min")}</div>
                <div style={css("font-size: 11.5px; color: var(--muted); margin-top: 2px")}>{tt("李娜：升温慢一点，减少过冲")}</div>
              </div>
            </div>
            <div style={css("display: flex; gap: 10px; padding: 10px 0; border-bottom: 1px solid var(--line-soft); font-size: 12.5px")}>
              <span className="mono" style={css("color: #BA7517; font-weight: 700; width: 12px")}>{"~"}</span>
              <div>
                <div>{tt("第 9 步 条件 80 → 78 ℃")}</div>
                <div style={css("font-size: 11.5px; color: var(--muted); margin-top: 2px")}>{tt("李娜：上一轮有两次冲过 82")}</div>
              </div>
            </div>
            <div style={css("font-size: 12px; color: var(--text-2); margin-top: 16px")}>{tt("没变的")}</div>
            <div style={css("font-size: 12.5px; line-height: 1.7; margin-top: 4px")}>{tt("设备、管路、联锁都没动 · 10 步一样")}</div>
            <div style={css("font-size: 12px; color: var(--text-2); margin-top: 16px")}>{tt("预计时长")}</div>
            <div style={css("font-size: 12.5px; margin-top: 4px")}>
              <span className="mono">{"1 h 12 min → 1 h 31 min"}</span>
              <span className="muted">{" "}{tt("· 多了 3 次等待")}</span>
            </div>
            <span style={css("flex: 1")}></span>
            <div style={css("display: flex; gap: 10px; padding-top: 12px; border-top: 1px solid var(--line-soft)")}>
              <button type="button" className="btn line">
                <span className="ms" aria-hidden="true" style={css("font-size: 18px;")}>{"download"}</span>
                {tt("导出对比")}
              </button>
              <span style={css("flex: 1")}></span>
              <button type="button" className="btn primary" style={css("background: var(--text)")}>{tt("回到审核")}</button>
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
