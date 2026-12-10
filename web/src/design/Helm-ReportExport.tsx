// @ts-nocheck
// 由 tools/dc2tsx.py 从设计稿画板「Helm-ReportExport.dc.html」生成，之后可手改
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
          <button type="button" className="on">
            <span className="ic">
              <span className="ms " aria-hidden="true" style={css("font-size: 18px;")}>{"history"}</span>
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
            <div className="muted" style={css("font-size: 11px")}>{tt("历史实验")}</div>
            <div style={css("font-size: 20px; font-weight: 600")}>{tt("每一次运行")}</div>
          </div>
          <span className="muted" style={css("font-size: 12px; margin-left: 8px")}>{tt("一共 1 286 次 · 从 2025 年 3 月开始")}</span>
          <span style={css("flex: 1")}></span>
          <button type="button" className="btn line">
            <span className="ms" aria-hidden="true" style={css("font-size: 18px;")}>{"download"}</span>
            {tt("批量导出")}
          </button>
        </section>
        <div className="row" style={css("flex: 1 1 auto; min-height: 0; align-items: stretch")}>
          <section className="card" style={css("width: 520px; flex: none; display: flex; flex-direction: column; min-height: 0")}>
            <div className="pv" style={css("margin-bottom: 8px")}>
              <span className="ms line" aria-hidden="true" style={css("font-size: 18px; color: var(--muted);")}>{"search"}</span>
              <input placeholder={tt("搜流程名、编号、备注")} aria-label={tt("搜运行记录")} style={css("font-family: inherit; font-weight: 400")} />
            </div>
            <div style={css("display: flex; align-items: center; gap: 18px; padding: 2px 4px 6px; font-size: 12.5px; border-bottom: 1px solid var(--line-soft)")}>
              <button type="button" style={css("display: inline-flex; align-items: center; gap: 2px; color: var(--text); font-weight: 600")}>
                {tt("最近 7 天")}
                <span className="ms" aria-hidden="true" style={css("font-size: 18px; color: var(--muted);")}>{"arrow_drop_down"}</span>
              </button>
              <button type="button" style={css("display: inline-flex; align-items: center; gap: 2px; color: var(--muted); font-weight: 400")}>
                {tt("所有流程")}
                <span className="ms" aria-hidden="true" style={css("font-size: 18px; color: var(--muted);")}>{"arrow_drop_down"}</span>
              </button>
              <button type="button" style={css("display: inline-flex; align-items: center; gap: 2px; color: var(--muted); font-weight: 400")}>
                {tt("所有状态")}
                <span className="ms" aria-hidden="true" style={css("font-size: 18px; color: var(--muted);")}>{"arrow_drop_down"}</span>
              </button>
              <button type="button" style={css("display: inline-flex; align-items: center; gap: 2px; color: var(--muted); font-weight: 400")}>
                {tt("所有人")}
                <span className="ms" aria-hidden="true" style={css("font-size: 18px; color: var(--muted);")}>{"arrow_drop_down"}</span>
              </button>
              <span style={css("flex: 1")}></span>
              <span style={css("font-size: 11.5px; color: var(--faint)")}>{tt("23 次")}</span>
            </div>
            <div style={css("flex: 1; min-height: 0; overflow: hidden")}>
              <div style={css("display: grid; grid-template-columns: 50px 22px minmax(0, 1fr); align-items: center; height: 34px; padding: 0 10px")}>
                <span></span>
                <span style={css("position: relative; height: 100%; display: flex; justify-content: center")}>
                  <span style={css("position: absolute; top: 0; bottom: 0; width: 2px; background: #E2E4E9")}></span>
                  <span style={css("position: relative; align-self: center; width: 8px; height: 8px; border-radius: 50%; background: #fff; box-shadow: inset 0 0 0 2px #C9CDD3")}></span>
                </span>
                <span style={css("font-size: 12px; font-weight: 600; color: var(--text-2); padding-left: 8px")}>{tt("今天 · 12月9日")}</span>
              </div>
              <div style={css("display: grid; grid-template-columns: 50px 22px minmax(0, 1fr) 64px; align-items: stretch; padding: 0 10px; border-radius: 12px; ")}>
                <span className="mono" style={css("font-size: 12px; color: var(--muted); padding-top: 14px")}>{"14:02"}</span>
                <span style={css("position: relative; display: flex; justify-content: center")}>
                  <span style={css("position: absolute; top: 0; bottom: 0; width: 2px; background: #E2E4E9")}></span>
                  <span style={css("position: relative; margin-top: 12px")}>
                    <span className="blink" style={css("width: 18px; height: 18px; border-radius: 50%; background: #fff; box-shadow: inset 0 0 0 5px #1D9E75, 0 0 0 4px rgba(29,158,117,.18)")}></span>
                  </span>
                </span>
                <div style={css("min-width: 0; padding: 10px 0 12px 8px")}>
                  <div style={css("font-size: 13.5px; font-weight: 600; white-space: nowrap; overflow: hidden; text-overflow: ellipsis")}>{tt("升温后连续反应")}</div>
                  <div style={css("font-size: 11.5px; color: var(--muted); white-space: nowrap")}>
                    <span style={css("color: #1D9E75")}>{tt("在跑")}</span>
                    {" "}{tt("· DOE 第二轮 第 4 次 · 在跑 · 张工")}
                  </div>
                </div>
                <div style={css("text-align: right; padding-top: 10px")}>
                  <div className="mono" style={css("font-size: 13px; font-weight: 600")}></div>
                  <div style={css("font-size: 10.5px; color: var(--faint)")}></div>
                </div>
              </div>
              <div style={css("display: grid; grid-template-columns: 50px 22px minmax(0, 1fr) 64px; align-items: stretch; padding: 0 10px; border-radius: 12px; ")}>
                <span className="mono" style={css("font-size: 12px; color: var(--muted); padding-top: 14px")}>{"08:30"}</span>
                <span style={css("position: relative; display: flex; justify-content: center")}>
                  <span style={css("position: absolute; top: 0; bottom: 0; width: 2px; background: #E2E4E9")}></span>
                  <span style={css("position: relative; margin-top: 12px")}>
                    <span style={css("width: 18px; height: 18px; border-radius: 50%; background: #16181D; display: inline-flex; align-items: center; justify-content: center; box-shadow: 0 0 0 3px #fff")}>
                      <span className="ms" aria-hidden="true" style={css("font-size: 12px; color: #fff;")}>{"check"}</span>
                    </span>
                  </span>
                </span>
                <div style={css("min-width: 0; padding: 10px 0 12px 8px")}>
                  <div style={css("font-size: 13.5px; font-weight: 600; white-space: nowrap; overflow: hidden; text-overflow: ellipsis")}>{tt("升温后连续反应")}</div>
                  <div style={css("font-size: 11.5px; color: var(--muted); white-space: nowrap")}>
                    <span style={css("color: var(--text-2)")}>{tt("做完了")}</span>
                    {" "}{tt("· DOE 第二轮 第 1 次 · 1 h 18 min · 张工")}
                  </div>
                </div>
                <div style={css("text-align: right; padding-top: 10px")}>
                  <div className="mono" style={css("font-size: 13px; font-weight: 600")}>{"79.8 %"}</div>
                  <div style={css("font-size: 10.5px; color: var(--faint)")}>{tt("收率")}</div>
                </div>
              </div>
              <div style={css("display: grid; grid-template-columns: 50px 22px minmax(0, 1fr); align-items: center; height: 34px; padding: 0 10px")}>
                <span></span>
                <span style={css("position: relative; height: 100%; display: flex; justify-content: center")}>
                  <span style={css("position: absolute; top: 0; bottom: 0; width: 2px; background: #E2E4E9")}></span>
                  <span style={css("position: relative; align-self: center; width: 8px; height: 8px; border-radius: 50%; background: #fff; box-shadow: inset 0 0 0 2px #C9CDD3")}></span>
                </span>
                <span style={css("font-size: 12px; font-weight: 600; color: var(--text-2); padding-left: 8px")}>{tt("12月8日")}</span>
              </div>
              <div style={css("display: grid; grid-template-columns: 50px 22px minmax(0, 1fr) 64px; align-items: stretch; padding: 0 10px; border-radius: 12px; ")}>
                <span className="mono" style={css("font-size: 12px; color: var(--muted); padding-top: 14px")}>{"16:40"}</span>
                <span style={css("position: relative; display: flex; justify-content: center")}>
                  <span style={css("position: absolute; top: 0; bottom: 0; width: 2px; background: #E2E4E9")}></span>
                  <span style={css("position: relative; margin-top: 12px")}>
                    <span style={css("width: 18px; height: 18px; border-radius: 50%; background: #C42626; display: inline-flex; align-items: center; justify-content: center; box-shadow: 0 0 0 3px #fff")}>
                      <span className="ms" aria-hidden="true" style={css("font-size: 12px; color: #fff;")}>{"priority_high"}</span>
                    </span>
                  </span>
                </span>
                <div style={css("min-width: 0; padding: 10px 0 12px 8px")}>
                  <div style={css("font-size: 13.5px; font-weight: 600; white-space: nowrap; overflow: hidden; text-overflow: ellipsis")}>{tt("单段微反应")}</div>
                  <div style={css("font-size: 11.5px; color: var(--muted); white-space: nowrap")}>
                    <span style={css("color: #C42626")}>{tt("出错停了")}</span>
                    {" "}{tt("· 手动 · 22 min · 王工")}
                  </div>
                </div>
                <div style={css("text-align: right; padding-top: 10px")}>
                  <div className="mono" style={css("font-size: 13px; font-weight: 600")}></div>
                  <div style={css("font-size: 10.5px; color: var(--faint)")}></div>
                </div>
              </div>
              <div style={css("display: grid; grid-template-columns: 50px 22px minmax(0, 1fr) 64px; align-items: stretch; padding: 0 10px; border-radius: 12px; ")}>
                <span className="mono" style={css("font-size: 12px; color: var(--muted); padding-top: 14px")}>{"15:02"}</span>
                <span style={css("position: relative; display: flex; justify-content: center")}>
                  <span style={css("position: absolute; top: 0; bottom: 0; width: 2px; background: #E2E4E9")}></span>
                  <span style={css("position: relative; margin-top: 12px")}>
                    <span style={css("width: 18px; height: 18px; border-radius: 50%; background: #16181D; display: inline-flex; align-items: center; justify-content: center; box-shadow: 0 0 0 3px #fff")}>
                      <span className="ms" aria-hidden="true" style={css("font-size: 12px; color: #fff;")}>{"check"}</span>
                    </span>
                  </span>
                </span>
                <div style={css("min-width: 0; padding: 10px 0 12px 8px")}>
                  <div style={css("font-size: 13.5px; font-weight: 600; white-space: nowrap; overflow: hidden; text-overflow: ellipsis")}>{tt("升温后连续反应")}</div>
                  <div style={css("font-size: 11.5px; color: var(--muted); white-space: nowrap")}>
                    <span style={css("color: var(--text-2)")}>{tt("做完了")}</span>
                    {" "}{tt("· DOE 第一轮 第 16 次 · 52 min · 队列")}
                  </div>
                </div>
                <div style={css("text-align: right; padding-top: 10px")}>
                  <div className="mono" style={css("font-size: 13px; font-weight: 600")}>{"82.1 %"}</div>
                  <div style={css("font-size: 10.5px; color: var(--faint)")}>{tt("收率")}</div>
                </div>
              </div>
              <div style={css("display: grid; grid-template-columns: 50px 22px minmax(0, 1fr); align-items: center; height: 34px; padding: 0 10px")}>
                <span></span>
                <span style={css("position: relative; height: 100%; display: flex; justify-content: center")}>
                  <span style={css("position: absolute; top: 0; bottom: 0; width: 2px; background: #E2E4E9")}></span>
                  <span style={css("position: relative; align-self: center; width: 8px; height: 8px; border-radius: 50%; background: #fff; box-shadow: inset 0 0 0 2px #C9CDD3")}></span>
                </span>
                <span style={css("font-size: 12px; font-weight: 600; color: var(--text-2); padding-left: 8px")}>{tt("12月6日")}</span>
              </div>
              <div style={css("display: grid; grid-template-columns: 50px 22px minmax(0, 1fr) 64px; align-items: stretch; padding: 0 10px; border-radius: 12px; background: #F2F3F6;")}>
                <span className="mono" style={css("font-size: 12px; color: var(--muted); padding-top: 14px")}>{"10:12"}</span>
                <span style={css("position: relative; display: flex; justify-content: center")}>
                  <span style={css("position: absolute; top: 0; bottom: 0; width: 2px; background: #E2E4E9")}></span>
                  <span style={css("position: relative; margin-top: 12px")}>
                    <span style={css("width: 18px; height: 18px; border-radius: 50%; background: #16181D; display: inline-flex; align-items: center; justify-content: center; box-shadow: 0 0 0 3px #fff")}>
                      <span className="ms" aria-hidden="true" style={css("font-size: 12px; color: #fff;")}>{"check"}</span>
                    </span>
                  </span>
                </span>
                <div style={css("min-width: 0; padding: 10px 0 12px 8px")}>
                  <div style={css("font-size: 13.5px; font-weight: 600; white-space: nowrap; overflow: hidden; text-overflow: ellipsis")}>{tt("升温后连续反应")}</div>
                  <div style={css("font-size: 11.5px; color: var(--muted); white-space: nowrap")}>
                    <span style={css("color: var(--text-2)")}>{tt("做完了")}</span>
                    {" "}{tt("· DOE 第一轮 第 13 次 · 52 min · 张工")}
                  </div>
                </div>
                <div style={css("text-align: right; padding-top: 10px")}>
                  <div className="mono" style={css("font-size: 13px; font-weight: 600")}>{"82.6 %"}</div>
                  <div style={css("font-size: 10.5px; color: var(--faint)")}>{tt("收率")}</div>
                </div>
              </div>
              <div style={css("display: grid; grid-template-columns: 50px 22px minmax(0, 1fr) 64px; align-items: stretch; padding: 0 10px; border-radius: 12px; ")}>
                <span className="mono" style={css("font-size: 12px; color: var(--muted); padding-top: 14px")}>{"09:05"}</span>
                <span style={css("position: relative; display: flex; justify-content: center")}>
                  <span style={css("position: absolute; top: 0; bottom: 0; width: 2px; background: #E2E4E9")}></span>
                  <span style={css("position: relative; margin-top: 12px")}>
                    <span style={css("width: 18px; height: 18px; border-radius: 50%; background: #BA7517; display: inline-flex; align-items: center; justify-content: center; box-shadow: 0 0 0 3px #fff")}>
                      <span className="ms" aria-hidden="true" style={css("font-size: 12px; color: #fff;")}>{"pause"}</span>
                    </span>
                  </span>
                </span>
                <div style={css("min-width: 0; padding: 10px 0 12px 8px")}>
                  <div style={css("font-size: 13.5px; font-weight: 600; white-space: nowrap; overflow: hidden; text-overflow: ellipsis")}>{tt("两段加氢")}</div>
                  <div style={css("font-size: 11.5px; color: var(--muted); white-space: nowrap")}>
                    <span style={css("color: #BA7517")}>{tt("手动停了")}</span>
                    {" "}{tt("· 手动 · 38 min · 李工")}
                  </div>
                </div>
                <div style={css("text-align: right; padding-top: 10px")}>
                  <div className="mono" style={css("font-size: 13px; font-weight: 600")}></div>
                  <div style={css("font-size: 10.5px; color: var(--faint)")}></div>
                </div>
              </div>
              <div style={css("display: grid; grid-template-columns: 50px 22px minmax(0, 1fr); align-items: center; height: 34px; padding: 0 10px")}>
                <span></span>
                <span style={css("position: relative; height: 100%; display: flex; justify-content: center")}>
                  <span style={css("position: absolute; top: 0; bottom: 0; width: 2px; background: #E2E4E9")}></span>
                  <span style={css("position: relative; align-self: center; width: 8px; height: 8px; border-radius: 50%; background: #fff; box-shadow: inset 0 0 0 2px #C9CDD3")}></span>
                </span>
                <span style={css("font-size: 12px; font-weight: 600; color: var(--text-2); padding-left: 8px")}>{tt("12月5日")}</span>
              </div>
              <div style={css("display: grid; grid-template-columns: 50px 22px minmax(0, 1fr) 64px; align-items: stretch; padding: 0 10px; border-radius: 12px; ")}>
                <span className="mono" style={css("font-size: 12px; color: var(--muted); padding-top: 14px")}>{"21:40"}</span>
                <span style={css("position: relative; display: flex; justify-content: center")}>
                  <span style={css("position: absolute; top: 0; bottom: 0; width: 2px; background: #E2E4E9")}></span>
                  <span style={css("position: relative; margin-top: 12px")}>
                    <span style={css("width: 18px; height: 18px; border-radius: 50%; background: #16181D; display: inline-flex; align-items: center; justify-content: center; box-shadow: 0 0 0 3px #fff")}>
                      <span className="ms" aria-hidden="true" style={css("font-size: 12px; color: #fff;")}>{"check"}</span>
                    </span>
                  </span>
                </span>
                <div style={css("min-width: 0; padding: 10px 0 12px 8px")}>
                  <div style={css("font-size: 13.5px; font-weight: 600; white-space: nowrap; overflow: hidden; text-overflow: ellipsis")}>{tt("清洗管路")}</div>
                  <div style={css("font-size: 11.5px; color: var(--muted); white-space: nowrap")}>
                    <span style={css("color: var(--text-2)")}>{tt("做完了")}</span>
                    {" "}{tt("· 队列 · 20 min · 队列")}
                  </div>
                </div>
                <div style={css("text-align: right; padding-top: 10px")}>
                  <div className="mono" style={css("font-size: 13px; font-weight: 600")}></div>
                  <div style={css("font-size: 10.5px; color: var(--faint)")}></div>
                </div>
              </div>
            </div>
            <div style={css("font-size: 11.5px; color: var(--faint); padding-top: 10px; border-top: 1px solid var(--line-soft)")}>{tt("最近 7 天 23 次 · 每一次的曲线、参数、报警和操作都留着，不能改，只能补备注。")}</div>
          </section>
          <section className="card" style={css("flex: 1; min-width: 0; display: flex; flex-direction: column; min-height: 0")}>
            <div style={css("display: flex; align-items: flex-start; gap: 12px")}>
              <div style={css("flex: 1; min-width: 0")}>
                <div className="muted" style={css("font-size: 11px")}>{tt("RUN-20261206-0013 · DOE「最高收率 · 第一轮」第 13 次")}</div>
                <div style={css("display: flex; align-items: baseline; gap: 10px")}>
                  <span style={css("font-size: 19px; font-weight: 600")}>{tt("升温后连续反应")}</span>
                  <span style={css("display: inline-flex; align-items: center; gap: 4px; font-size: 13px; font-weight: 600")}>
                    <span className="ms" aria-hidden="true" style={css("font-size: 16px; color: #16181D;")}>{"check_circle"}</span>
                    {tt("做完了")}
                  </span>
                  <span className="mono muted" style={css("font-size: 12px")}>{tt("12月6日 10:12 – 11:04 · 52 min · 张工 · 现场工作站")}</span>
                </div>
              </div>
              <button type="button" className="link" style={css("color: var(--text); font-size: 12.5px")}>
                <span className="ms" aria-hidden="true" style={css("font-size: 15px;")}>{"compare_arrows"}</span>
                {tt("和另一次对比")}
              </button>
              <button type="button" className="btn line">
                <span className="ms" aria-hidden="true" style={css("font-size: 18px;")}>{"replay"}</span>
                {tt("照这次的参数再跑")}
              </button>
              <button type="button" className="btn primary" style={css("background: var(--text)")}>
                <span className="ms" aria-hidden="true" style={css("font-size: 18px;")}>{"picture_as_pdf"}</span>
                {tt("导出报告")}
              </button>
            </div>
            <div style={css("margin-top: 12px")}>
              <div className="seg" style={css("font-size: 12px")}>
                <button type="button" className="on" style={css("background: var(--text); color: #fff; box-shadow: none")}>{tt("概要")}</button>
                <button type="button" className="" style={css("")}>{tt("曲线")}</button>
                <button type="button" className="" style={css("")}>{tt("操作记录 9")}</button>
                <button type="button" className="" style={css("")}>{tt("报警 0")}</button>
              </div>
            </div>
            <div style={css("margin-top: 10px; padding: 10px 0; border-top: 1px solid var(--line-soft); border-bottom: 1px solid var(--line-soft)")}>
              <div style={css("display: flex; align-items: baseline; gap: 8px; font-size: 12px; margin-bottom: 4px")}>
                <b>{tt("碳化硅 T1")}</b>
                <span className="muted">{tt("℃ · 全程 · 红虚线是上限 80")}</span>
                <span style={css("flex: 1")}></span>
                <button type="button" className="link" style={css("color: var(--text); font-size: 12px")}>
                  {tt("在数据页打开")}
                  <span className="ms" aria-hidden="true" style={css("font-size: 14px;")}>{"arrow_forward"}</span>
                </button>
              </div>
              <svg width="1040" height="110" aria-hidden="true" style={css("display: block")}>
                <rect x="27.7" y="2" width="431.2" height="18" rx="5" fill="#E8EAEE" />
                <text x="244.3" y="15" textAnchor="middle" fontSize="10.5" fill="#4B5160">{tt("升温到 336")}</text>
                <rect x="460.9" y="2" width="194.9" height="18" rx="5" fill="#E8EAEE" />
                <text x="559.4" y="15" textAnchor="middle" fontSize="10.5" fill="#4B5160">{tt("等待")}</text>
                <rect x="657.8" y="2" width="116.2" height="18" rx="5" fill="#E8EAEE" />
                <text x="716.9" y="15" textAnchor="middle" fontSize="10.5" fill="#4B5160">{tt("第 1 遍")}</text>
                <rect x="776.0" y="2" width="116.2" height="18" rx="5" fill="#E8EAEE" />
                <text x="835.1" y="15" textAnchor="middle" fontSize="10.5" fill="#4B5160">{tt("第 2 遍")}</text>
                <rect x="894.2" y="2" width="116.2" height="18" rx="5" fill="#E8EAEE" />
                <text x="953.2" y="15" textAnchor="middle" fontSize="10.5" fill="#4B5160">{tt("第 3 遍")}</text>
                <line x1="8" y1="40.0" x2="1032" y2="40.0" stroke="#C42626" strokeDasharray="4 4" opacity=".7" />
                <polyline points="8.0,95.0 12.9,95.0 17.8,95.0 22.8,95.0 27.7,95.0 32.6,93.1 37.5,91.2 42.5,89.4 47.4,87.7 52.3,86.0 57.2,84.4 62.2,82.8 67.1,81.3 72.0,79.8 76.9,78.4 81.8,77.1 86.8,75.8 91.7,74.5 96.6,73.3 101.5,72.1 106.5,71.0 111.4,69.9 116.3,68.8 121.2,67.8 126.2,66.8 131.1,65.9 136.0,65.0 140.9,64.1 145.8,63.2 150.8,62.4 155.7,61.6 160.6,60.9 165.5,60.1 170.5,59.4 175.4,58.7 180.3,58.1 185.2,57.4 190.2,56.8 195.1,56.2 200.0,55.6 204.9,55.1 209.8,54.5 214.8,54.0 219.7,53.5 224.6,53.1 229.5,52.6 234.5,52.1 239.4,51.7 244.3,51.3 249.2,50.9 254.2,50.5 259.1,50.1 264.0,49.8 268.9,49.4 273.8,49.1 278.8,48.8 283.7,48.4 288.6,48.1 293.5,47.9 298.5,47.6 303.4,47.3 308.3,47.0 313.2,46.8 318.2,46.5 323.1,46.3 328.0,46.1 332.9,45.9 337.8,45.6 342.8,45.4 347.7,45.2 352.6,45.1 357.5,44.9 362.5,44.7 367.4,44.5 372.3,44.4 377.2,44.2 382.2,44.0 387.1,43.9 392.0,43.8 396.9,43.6 401.8,43.5 406.8,43.4 411.7,43.2 416.6,43.1 421.5,43.0 426.5,42.9 431.4,42.8 436.3,42.8 441.2,42.7 446.2,42.6 451.1,42.6 456.0,42.5 460.9,42.5 465.8,42.5 470.8,42.4 475.7,42.4 480.6,42.4 485.5,42.4 490.5,42.4 495.4,42.5 500.3,42.5 505.2,42.5 510.2,42.5 515.1,42.6 520.0,42.6 524.9,42.7 529.8,42.7 534.8,42.8 539.7,42.8 544.6,42.9 549.5,42.9 554.5,43.0 559.4,43.0 564.3,43.1 569.2,43.1 574.2,43.1 579.1,43.2 584.0,43.2 588.9,43.2 593.8,43.2 598.8,43.3 603.7,43.3 608.6,43.3 613.5,43.3 618.5,43.3 623.4,43.3 628.3,43.3 633.2,43.3 638.2,43.3 643.1,43.2 648.0,43.2 652.9,43.2 657.8,43.2 662.8,43.2 667.7,43.1 672.6,43.1 677.5,43.1 682.5,43.1 687.4,43.0 692.3,43.0 697.2,43.0 702.2,43.0 707.1,42.9 712.0,42.9 716.9,42.9 721.8,42.9 726.8,42.9 731.7,42.9 736.6,42.9 741.5,42.9 746.5,42.9 751.4,42.9 756.3,42.9 761.2,42.9 766.2,42.9 771.1,42.9 776.0,42.9 780.9,42.9 785.8,42.9 790.8,42.9 795.7,42.9 800.6,42.9 805.5,42.9 810.5,43.0 815.4,43.0 820.3,43.0 825.2,43.0 830.2,43.0 835.1,43.0 840.0,43.0 844.9,43.0 849.8,43.0 854.8,43.0 859.7,43.1 864.6,43.1 869.5,43.1 874.5,43.1 879.4,43.1 884.3,43.1 889.2,43.1 894.2,43.1 899.1,43.1 904.0,43.1 908.9,43.1 913.8,43.1 918.8,43.1 923.7,43.1 928.6,43.0 933.5,43.0 938.5,43.0 943.4,43.0 948.3,43.0 953.2,43.0 958.2,43.0 963.1,43.0 968.0,43.0 972.9,43.0 977.8,43.0 982.8,43.0 987.7,43.0 992.6,43.0 997.5,43.0 1002.5,43.0 1007.4,43.0 1012.3,43.0 1017.2,43.0 1022.2,43.0 1027.1,43.0 1032.0,43.0" fill="none" stroke="#16181D" strokeWidth="1.8" />
                <text x="8" y="108" textAnchor="middle" fontSize="10" fill="#9AA1AC" fontFamily="JetBrains Mono, monospace">{"10:12"}</text>
                <text x="520" y="108" textAnchor="middle" fontSize="10" fill="#9AA1AC" fontFamily="JetBrains Mono, monospace">{"10:38"}</text>
                <text x="1032" y="108" textAnchor="middle" fontSize="10" fill="#9AA1AC" fontFamily="JetBrains Mono, monospace">{"11:04"}</text>
              </svg>
            </div>
            <div style={css("display: grid; grid-template-columns: 1fr 1fr 1fr; gap: 28px; margin-top: 14px")}>
              <div style={css("min-width: 0")}>
                <div style={css("font-size: 13px; font-weight: 600; margin-bottom: 2px")}>{tt("参数")}</div>
                <div style={css("display: flex; align-items: baseline; gap: 10px; padding: 7px 0; border-bottom: 1px solid var(--line-soft); font-size: 12.5px")}>
                  <span style={css("color: var(--muted); white-space: nowrap")}>{tt("目标炉温")}</span>
                  <span style={css("flex: 1")}></span>
                  <span style={css("color: var(--text); font-weight: 500; text-align: right")}>{"336 ℃"}</span>
                </div>
                <div style={css("display: flex; align-items: baseline; gap: 10px; padding: 7px 0; border-bottom: 1px solid var(--line-soft); font-size: 12.5px")}>
                  <span style={css("color: var(--muted); white-space: nowrap")}>{tt("流速")}</span>
                  <span style={css("flex: 1")}></span>
                  <span style={css("color: var(--text); font-weight: 500; text-align: right")}>{"1.620 mL/min"}</span>
                </div>
                <div style={css("display: flex; align-items: baseline; gap: 10px; padding: 7px 0; border-bottom: 1px solid var(--line-soft); font-size: 12.5px")}>
                  <span style={css("color: var(--muted); white-space: nowrap")}>{tt("背压")}</span>
                  <span style={css("flex: 1")}></span>
                  <span style={css("color: var(--text); font-weight: 500; text-align: right")}>{"3.70 Bar"}</span>
                </div>
                <div style={css("display: flex; align-items: baseline; gap: 10px; padding: 7px 0; border-bottom: 1px solid var(--line-soft); font-size: 12.5px")}>
                  <span style={css("color: var(--muted); white-space: nowrap")}>{tt("等待时长")}</span>
                  <span style={css("flex: 1")}></span>
                  <span style={css("color: var(--text); font-weight: 500; text-align: right")}>{"10 min"}</span>
                </div>
                <div style={css("display: flex; align-items: baseline; gap: 10px; padding: 7px 0; border-bottom: 1px solid var(--line-soft); font-size: 12.5px")}>
                  <span style={css("color: var(--muted); white-space: nowrap")}>{tt("重复次数")}</span>
                  <span style={css("flex: 1")}></span>
                  <span style={css("color: var(--text); font-weight: 500; text-align: right")}>{tt("3 次")}</span>
                </div>
                <div style={css("font-size: 11.5px; color: var(--faint); padding-top: 6px")}>{tt("流程版本 v7 · 12月5日 改过")}</div>
              </div>
              <div style={css("min-width: 0")}>
                <div style={css("font-size: 13px; font-weight: 600; margin-bottom: 2px")}>{tt("结果")}</div>
                <div style={css("display: flex; align-items: baseline; gap: 6px; padding: 4px 0 6px")}>
                  <span style={css("font-family: Poppins, 'Noto Sans SC', sans-serif; font-variant-numeric: tabular-nums; letter-spacing: -0.02em; font-size: 30px; font-weight: 500")}>{"82.6"}</span>
                  <span className="muted">{tt("% 收率")}</span>
                </div>
                <div style={css("display: flex; align-items: baseline; gap: 10px; padding: 7px 0; border-bottom: 1px solid var(--line-soft); font-size: 12.5px")}>
                  <span style={css("color: var(--muted); white-space: nowrap")}>{tt("选择性")}</span>
                  <span style={css("flex: 1")}></span>
                  <span style={css("color: var(--text); font-weight: 500; text-align: right")}>{"90.1 %"}</span>
                </div>
                <div style={css("display: flex; align-items: baseline; gap: 10px; padding: 7px 0; border-bottom: 1px solid var(--line-soft); font-size: 12.5px")}>
                  <span style={css("color: var(--muted); white-space: nowrap")}>{tt("纯度")}</span>
                  <span style={css("flex: 1")}></span>
                  <span style={css("color: var(--text); font-weight: 500; text-align: right")}>{"98.2 %"}</span>
                </div>
                <div style={css("display: flex; align-items: baseline; gap: 10px; padding: 7px 0; border-bottom: 1px solid var(--line-soft); font-size: 12.5px")}>
                  <span style={css("color: var(--muted); white-space: nowrap")}>{tt("谁填的")}</span>
                  <span style={css("flex: 1")}></span>
                  <span style={css("color: var(--text); font-weight: 500; text-align: right")}>{tt("李工 · 12月6日 16:20")}</span>
                </div>
                <div style={css("display: flex; align-items: baseline; gap: 10px; padding: 7px 0; border-bottom: 1px solid var(--line-soft); font-size: 12.5px")}>
                  <span style={css("color: var(--muted); white-space: nowrap")}>{tt("来自")}</span>
                  <span style={css("flex: 1")}></span>
                  <span style={css("color: var(--text); font-weight: 500; text-align: right")}>{tt("HPLC 文件 · 0613.csv")}</span>
                </div>
              </div>
              <div style={css("min-width: 0")}>
                <div style={css("font-size: 13px; font-weight: 600; margin-bottom: 2px")}>{tt("用到的设备")}</div>
                <div style={css("display: flex; align-items: baseline; gap: 10px; padding: 7px 0; border-bottom: 1px solid var(--line-soft); font-size: 12.5px")}>
                  <span style={css("color: var(--muted); white-space: nowrap")}>{tt("碳化硅微反应器")}</span>
                  <span style={css("flex: 1")}></span>
                  <span style={css("color: var(--text); font-weight: 500; text-align: right")}>{"SCC0001"}</span>
                </div>
                <div style={css("display: flex; align-items: baseline; gap: 10px; padding: 7px 0; border-bottom: 1px solid var(--line-soft); font-size: 12.5px")}>
                  <span style={css("color: var(--muted); white-space: nowrap")}>{tt("管式高温炉")}</span>
                  <span style={css("flex: 1")}></span>
                  <span style={css("color: var(--text); font-weight: 500; text-align: right")}>{"TF-02"}</span>
                </div>
                <div style={css("display: flex; align-items: baseline; gap: 10px; padding: 7px 0; border-bottom: 1px solid var(--line-soft); font-size: 12.5px")}>
                  <span style={css("color: var(--muted); white-space: nowrap")}>{tt("HT-CFP100 柱塞泵")}</span>
                  <span style={css("flex: 1")}></span>
                  <span style={css("color: var(--text); font-weight: 500; text-align: right")}>{"P-01"}</span>
                </div>
                <div style={css("display: flex; align-items: baseline; gap: 10px; padding: 7px 0; border-bottom: 1px solid var(--line-soft); font-size: 12.5px")}>
                  <span style={css("color: var(--muted); white-space: nowrap")}>{tt("两液一气进料")}</span>
                  <span style={css("flex: 1")}></span>
                  <span style={css("color: var(--text); font-weight: 500; text-align: right")}>{"F-01"}</span>
                </div>
                <div style={css("font-size: 11.5px; color: var(--faint); padding-top: 6px")}>{tt("这次没有报警 · 设备都在校准期内")}</div>
              </div>
            </div>
            <div style={css("font-size: 13px; font-weight: 600; margin: 16px 0 2px")}>
              {tt("操作记录")}{" "}
              <span style={css("font-size: 11.5px; color: var(--muted); font-weight: 400")}>{tt("· 前 5 条")}</span>
            </div>
            <div style={css("display: grid; grid-template-columns: 70px 76px 1fr; gap: 10px; padding: 7px 0; border-bottom: 1px solid var(--line-soft); font-size: 12.5px")}>
              <span className="mono" style={css("color: var(--muted)")}>{"10:12:04"}</span>
              <span style={css("color: var(--text)")}>{tt("张工")}</span>
              <span>{tt("开始 · 现场工作站 · 实际运行")}</span>
            </div>
            <div style={css("display: grid; grid-template-columns: 70px 76px 1fr; gap: 10px; padding: 7px 0; border-bottom: 1px solid var(--line-soft); font-size: 12.5px")}>
              <span className="mono" style={css("color: var(--muted)")}>{"10:12:05"}</span>
              <span style={css("color: var(--muted)")}>{tt("系统")}</span>
              <span>{tt("按 DOE 建议填入参数：336 ℃ · 1.620 · 3.70 · 10 min")}</span>
            </div>
            <div style={css("display: grid; grid-template-columns: 70px 76px 1fr; gap: 10px; padding: 7px 0; border-bottom: 1px solid var(--line-soft); font-size: 12.5px")}>
              <span className="mono" style={css("color: var(--muted)")}>{"10:35:40"}</span>
              <span style={css("color: var(--muted)")}>{tt("系统")}</span>
              <span>{tt("升温到 336 ℃ 做完（用了 23 min）")}</span>
            </div>
            <div style={css("display: grid; grid-template-columns: 70px 76px 1fr; gap: 10px; padding: 7px 0; border-bottom: 1px solid var(--line-soft); font-size: 12.5px")}>
              <span className="mono" style={css("color: var(--muted)")}>{"11:04:12"}</span>
              <span style={css("color: var(--muted)")}>{tt("系统")}</span>
              <span>{tt("做完了 · 运行记录已封存")}</span>
            </div>
            <div style={css("display: grid; grid-template-columns: 70px 76px 1fr; gap: 10px; padding: 7px 0; border-bottom: 1px solid var(--line-soft); font-size: 12.5px")}>
              <span className="mono" style={css("color: var(--muted)")}>{"16:20:31"}</span>
              <span style={css("color: var(--text)")}>{tt("李工")}</span>
              <span>{tt("填结果：收率 82.6 %、选择性 90.1 %、纯度 98.2 %")}</span>
            </div>
            <span style={css("flex: 1")}></span>
            <div style={css("display: flex; align-items: center; gap: 12px; padding-top: 10px; border-top: 1px solid var(--line-soft); font-size: 11.5px; color: var(--faint)")}>
              <span>{tt("数据 12.4 MB · 保留到 2031 年 12 月")}</span>
              <span style={css("flex: 1")}></span>
              <button type="button" className="link" style={css("color: var(--text); font-size: 12.5px")}>
                <span className="ms" aria-hidden="true" style={css("font-size: 15px;")}>{"edit_note"}</span>
                {tt("补一条备注")}
              </button>
            </div>
          </section>
        </div>
        <div style={css("position: absolute; left: 44px; top: 196px; width: 470px; padding: 14px; background: #fff; border-radius: 16px; box-shadow: 0 16px 40px -12px rgba(16,24,40,0.28), 0 0 0 1px rgba(16,24,40,0.06); z-index: 8; display: flex; gap: 14px")}>
          <div style={css("width: 120px; flex: none; display: flex; flex-direction: column; gap: 2px; padding-right: 12px; border-right: 1px solid var(--line-soft)")}>
            <button type="button" style={css("text-align: left; height: 32px; padding: 0 10px; border-radius: 8px; font-size: 12.5px; color: var(--text-2);")}>{tt("今天")}</button>
            <button type="button" style={css("text-align: left; height: 32px; padding: 0 10px; border-radius: 8px; font-size: 12.5px; background: #F2F3F6; font-weight: 600; color: var(--text);")}>{tt("最近 7 天")}</button>
            <button type="button" style={css("text-align: left; height: 32px; padding: 0 10px; border-radius: 8px; font-size: 12.5px; color: var(--text-2);")}>{tt("最近 30 天")}</button>
            <button type="button" style={css("text-align: left; height: 32px; padding: 0 10px; border-radius: 8px; font-size: 12.5px; color: var(--text-2);")}>{tt("这个月")}</button>
            <button type="button" style={css("text-align: left; height: 32px; padding: 0 10px; border-radius: 8px; font-size: 12.5px; color: var(--text-2);")}>{tt("上个月")}</button>
            <button type="button" style={css("text-align: left; height: 32px; padding: 0 10px; border-radius: 8px; font-size: 12.5px; color: var(--text-2);")}>{tt("全部")}</button>
          </div>
          <div style={css("flex: 1")}>
            <div style={css("display: flex; align-items: center; margin-bottom: 6px")}>
              <button type="button" aria-label={tt("上个月")} style={css("width: 28px; height: 28px; display: inline-flex; align-items: center; justify-content: center; color: var(--slate)")}>
                <span className="ms" aria-hidden="true" style={css("font-size: 20px;")}>{"chevron_left"}</span>
              </button>
              <span style={css("flex: 1; text-align: center; font-size: 13px; font-weight: 600")}>{tt("2026 年 12 月")}</span>
              <button type="button" aria-label={tt("下个月")} style={css("width: 28px; height: 28px; display: inline-flex; align-items: center; justify-content: center; color: #C9CDD3")}>
                <span className="ms" aria-hidden="true" style={css("font-size: 20px;")}>{"chevron_right"}</span>
              </button>
            </div>
            <div style={css("display: grid; grid-template-columns: repeat(7, 34px); row-gap: 2px")}>
              <span style={css("text-align: center; font-size: 11px; color: var(--faint)")}>{tt("一")}</span>
              <span style={css("text-align: center; font-size: 11px; color: var(--faint)")}>{tt("二")}</span>
              <span style={css("text-align: center; font-size: 11px; color: var(--faint)")}>{tt("三")}</span>
              <span style={css("text-align: center; font-size: 11px; color: var(--faint)")}>{tt("四")}</span>
              <span style={css("text-align: center; font-size: 11px; color: var(--faint)")}>{tt("五")}</span>
              <span style={css("text-align: center; font-size: 11px; color: var(--faint)")}>{tt("六")}</span>
              <span style={css("text-align: center; font-size: 11px; color: var(--faint)")}>{tt("日")}</span>
              <span></span>
              <span style={css("height: 32px; display: flex; align-items: center; justify-content: center; font-size: 12.5px; font-family: var(--mono); ")}>{"1"}</span>
              <span style={css("height: 32px; display: flex; align-items: center; justify-content: center; font-size: 12.5px; font-family: var(--mono); ")}>{"2"}</span>
              <span style={css("height: 32px; display: flex; align-items: center; justify-content: center; font-size: 12.5px; font-family: var(--mono); background: var(--text); color: #fff; font-weight: 600; border-radius: 50%;")}>{"3"}</span>
              <span style={css("height: 32px; display: flex; align-items: center; justify-content: center; font-size: 12.5px; font-family: var(--mono); background: #F2F3F6;border-radius: 0;")}>{"4"}</span>
              <span style={css("height: 32px; display: flex; align-items: center; justify-content: center; font-size: 12.5px; font-family: var(--mono); background: #F2F3F6;border-radius: 0;")}>{"5"}</span>
              <span style={css("height: 32px; display: flex; align-items: center; justify-content: center; font-size: 12.5px; font-family: var(--mono); background: #F2F3F6;border-radius: 0;")}>{"6"}</span>
              <span style={css("height: 32px; display: flex; align-items: center; justify-content: center; font-size: 12.5px; font-family: var(--mono); background: #F2F3F6;border-radius: 0;")}>{"7"}</span>
              <span style={css("height: 32px; display: flex; align-items: center; justify-content: center; font-size: 12.5px; font-family: var(--mono); background: #F2F3F6;border-radius: 0;")}>{"8"}</span>
              <span style={css("height: 32px; display: flex; align-items: center; justify-content: center; font-size: 12.5px; font-family: var(--mono); background: var(--text); color: #fff; font-weight: 600; border-radius: 50%;")}>{"9"}</span>
              <span style={css("height: 32px; display: flex; align-items: center; justify-content: center; font-size: 12.5px; font-family: var(--mono); color: #C9CDD3;")}>{"10"}</span>
              <span style={css("height: 32px; display: flex; align-items: center; justify-content: center; font-size: 12.5px; font-family: var(--mono); color: #C9CDD3;")}>{"11"}</span>
              <span style={css("height: 32px; display: flex; align-items: center; justify-content: center; font-size: 12.5px; font-family: var(--mono); color: #C9CDD3;")}>{"12"}</span>
              <span style={css("height: 32px; display: flex; align-items: center; justify-content: center; font-size: 12.5px; font-family: var(--mono); color: #C9CDD3;")}>{"13"}</span>
              <span style={css("height: 32px; display: flex; align-items: center; justify-content: center; font-size: 12.5px; font-family: var(--mono); color: #C9CDD3;")}>{"14"}</span>
              <span style={css("height: 32px; display: flex; align-items: center; justify-content: center; font-size: 12.5px; font-family: var(--mono); color: #C9CDD3;")}>{"15"}</span>
              <span style={css("height: 32px; display: flex; align-items: center; justify-content: center; font-size: 12.5px; font-family: var(--mono); color: #C9CDD3;")}>{"16"}</span>
              <span style={css("height: 32px; display: flex; align-items: center; justify-content: center; font-size: 12.5px; font-family: var(--mono); color: #C9CDD3;")}>{"17"}</span>
              <span style={css("height: 32px; display: flex; align-items: center; justify-content: center; font-size: 12.5px; font-family: var(--mono); color: #C9CDD3;")}>{"18"}</span>
              <span style={css("height: 32px; display: flex; align-items: center; justify-content: center; font-size: 12.5px; font-family: var(--mono); color: #C9CDD3;")}>{"19"}</span>
              <span style={css("height: 32px; display: flex; align-items: center; justify-content: center; font-size: 12.5px; font-family: var(--mono); color: #C9CDD3;")}>{"20"}</span>
              <span style={css("height: 32px; display: flex; align-items: center; justify-content: center; font-size: 12.5px; font-family: var(--mono); color: #C9CDD3;")}>{"21"}</span>
              <span style={css("height: 32px; display: flex; align-items: center; justify-content: center; font-size: 12.5px; font-family: var(--mono); color: #C9CDD3;")}>{"22"}</span>
              <span style={css("height: 32px; display: flex; align-items: center; justify-content: center; font-size: 12.5px; font-family: var(--mono); color: #C9CDD3;")}>{"23"}</span>
              <span style={css("height: 32px; display: flex; align-items: center; justify-content: center; font-size: 12.5px; font-family: var(--mono); color: #C9CDD3;")}>{"24"}</span>
              <span style={css("height: 32px; display: flex; align-items: center; justify-content: center; font-size: 12.5px; font-family: var(--mono); color: #C9CDD3;")}>{"25"}</span>
              <span style={css("height: 32px; display: flex; align-items: center; justify-content: center; font-size: 12.5px; font-family: var(--mono); color: #C9CDD3;")}>{"26"}</span>
              <span style={css("height: 32px; display: flex; align-items: center; justify-content: center; font-size: 12.5px; font-family: var(--mono); color: #C9CDD3;")}>{"27"}</span>
              <span style={css("height: 32px; display: flex; align-items: center; justify-content: center; font-size: 12.5px; font-family: var(--mono); color: #C9CDD3;")}>{"28"}</span>
              <span style={css("height: 32px; display: flex; align-items: center; justify-content: center; font-size: 12.5px; font-family: var(--mono); color: #C9CDD3;")}>{"29"}</span>
              <span style={css("height: 32px; display: flex; align-items: center; justify-content: center; font-size: 12.5px; font-family: var(--mono); color: #C9CDD3;")}>{"30"}</span>
              <span style={css("height: 32px; display: flex; align-items: center; justify-content: center; font-size: 12.5px; font-family: var(--mono); color: #C9CDD3;")}>{"31"}</span>
            </div>
            <div style={css("display: flex; align-items: center; gap: 8px; margin-top: 10px; font-size: 12px")}>
              <span className="muted">{tt("从")}</span>
              <span style={css("display: inline-flex; align-items: center; height: 30px; padding: 0 10px; border-radius: 8px; box-shadow: inset 0 0 0 1px var(--edge); font-family: var(--mono); font-weight: 600")}>{"12-03 00:00"}</span>
              <span className="muted">{tt("到")}</span>
              <span style={css("display: inline-flex; align-items: center; height: 30px; padding: 0 10px; border-radius: 8px; box-shadow: inset 0 0 0 1px var(--edge); font-family: var(--mono); font-weight: 600")}>{tt("12-09 现在")}</span>
            </div>
            <div style={css("display: flex; align-items: center; gap: 10px; margin-top: 12px")}>
              <span style={css("font-size: 11.5px; color: var(--faint)")}>{tt("点两天选一段")}</span>
              <span style={css("flex: 1")}></span>
              <button type="button" className="link" style={css("color: var(--text); font-size: 12.5px")}>{tt("清除")}</button>
              <button type="button" className="btn primary" style={css("background: var(--text); height: 32px; padding: 0 14px")}>{tt("好")}</button>
            </div>
          </div>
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
      <div style={css("position: absolute; inset: 0; background: rgba(22,24,29,.32); z-index: 20")}></div>
      <div role="dialog" aria-label={tt("导出实验报告")} style={css("position: absolute; left: 402px; top: 40px; width: 900px; background: #fff; border-radius: 20px; box-shadow: 0 24px 60px -16px rgba(16,24,40,.35); z-index: 21")}>
        <div style={css("display: flex; align-items: flex-start; gap: 14px; padding: 20px 24px 14px; border-bottom: 1px solid var(--line-soft)")}>
          <span style={css("width: 40px; height: 40px; border-radius: 50%; background: var(--track); display: inline-flex; align-items: center; justify-content: center; flex: none")}>
            <span className="ms" aria-hidden="true" style={css("font-size: 22px; color: #16181D;")}>{"picture_as_pdf"}</span>
          </span>
          <div style={css("flex: 1")}>
            <div style={css("font-size: 18px; font-weight: 600")}>{tt("导出实验报告")}</div>
            <div style={css("font-size: 12.5px; color: var(--text-2); margin-top: 3px")}>{tt("RUN-20261206-0013 · 升温后连续反应 · DOE 第一轮第 13 次")}</div>
          </div>
          <button type="button" aria-label={tt("关闭")} style={css("width: 36px; height: 36px; display: inline-flex; align-items: center; justify-content: center; color: var(--slate)")}>
            <span className="ms" aria-hidden="true" style={css("font-size: 22px;")}>{"close"}</span>
          </button>
        </div>
        <div style={css("padding: 0 24px")}>
          <div style={css("display: flex; gap: 24px; padding-top: 8px")}>
            <div style={css("flex: 1; min-width: 0")}>
              <div style={css("font-size: 12px; color: var(--text-2); margin: 12px 0 6px")}>
                {tt("格式")}
                <span style={css("color: var(--faint)")}></span>
              </div>
              <div className="seg" style={css("display: flex; font-size: 12px")}>
                <button type="button" className="on" style={css("flex: 1; background: var(--text); color: #fff; box-shadow: none")}>{tt("PDF · 给人看")}</button>
                <button type="button" className="" style={css("flex: 1; ")}>{tt("Excel · 拿去算")}</button>
              </div>
              <div style={css("font-size: 12px; color: var(--text-2); margin: 12px 0 6px")}>
                {tt("放进报告的")}
                <span style={css("color: var(--faint)")}></span>
              </div>
              <div style={css("display: grid; grid-template-columns: 1fr 1fr; gap: 0 18px")}>
                <label style={css("display: flex; gap: 8px; font-size: 12.5px; padding: 3px 0")}>
                  <span style={css("width: 16px; height: 16px; border-radius: 4px; background: var(--text); display: inline-flex; align-items: center; justify-content: center; flex: none; margin-top: 2px")}>
                    <span className="ms" aria-hidden="true" style={css("font-size: 13px; color: #fff;")}>{"check"}</span>
                  </span>
                  <span>{tt("概要和结果")}</span>
                </label>
                <label style={css("display: flex; gap: 8px; font-size: 12.5px; padding: 3px 0")}>
                  <span style={css("width: 16px; height: 16px; border-radius: 4px; background: var(--text); display: inline-flex; align-items: center; justify-content: center; flex: none; margin-top: 2px")}>
                    <span className="ms" aria-hidden="true" style={css("font-size: 13px; color: #fff;")}>{"check"}</span>
                  </span>
                  <span>{tt("参数和流程版本")}</span>
                </label>
                <label style={css("display: flex; gap: 8px; font-size: 12.5px; padding: 3px 0")}>
                  <span style={css("width: 16px; height: 16px; border-radius: 4px; background: var(--text); display: inline-flex; align-items: center; justify-content: center; flex: none; margin-top: 2px")}>
                    <span className="ms" aria-hidden="true" style={css("font-size: 13px; color: #fff;")}>{"check"}</span>
                  </span>
                  <span>
                    {tt("曲线")}
                    <span style={css("display: block; font-size: 11px; color: var(--muted)")}>{tt("碳化硅 T1、T2、背压 · 3 条")}</span>
                  </span>
                </label>
                <label style={css("display: flex; gap: 8px; font-size: 12.5px; padding: 3px 0")}>
                  <span style={css("width: 16px; height: 16px; border-radius: 4px; background: var(--text); display: inline-flex; align-items: center; justify-content: center; flex: none; margin-top: 2px")}>
                    <span className="ms" aria-hidden="true" style={css("font-size: 13px; color: #fff;")}>{"check"}</span>
                  </span>
                  <span>
                    {tt("操作记录")}
                    <span style={css("display: block; font-size: 11px; color: var(--muted)")}>{tt("9 条")}</span>
                  </span>
                </label>
                <label style={css("display: flex; gap: 8px; font-size: 12.5px; padding: 3px 0")}>
                  <span style={css("width: 16px; height: 16px; border-radius: 4px; background: var(--text); display: inline-flex; align-items: center; justify-content: center; flex: none; margin-top: 2px")}>
                    <span className="ms" aria-hidden="true" style={css("font-size: 13px; color: #fff;")}>{"check"}</span>
                  </span>
                  <span>
                    {tt("报警")}
                    <span style={css("display: block; font-size: 11px; color: var(--muted)")}>{tt("这次 0 条")}</span>
                  </span>
                </label>
                <label style={css("display: flex; gap: 8px; font-size: 12.5px; padding: 3px 0")}>
                  <span style={css("width: 16px; height: 16px; border-radius: 4px; background: var(--text); display: inline-flex; align-items: center; justify-content: center; flex: none; margin-top: 2px")}>
                    <span className="ms" aria-hidden="true" style={css("font-size: 13px; color: #fff;")}>{"check"}</span>
                  </span>
                  <span>
                    {tt("签名")}
                    <span style={css("display: block; font-size: 11px; color: var(--muted)")}>{tt("执行和审核")}</span>
                  </span>
                </label>
                <label style={css("display: flex; gap: 8px; font-size: 12.5px; padding: 3px 0")}>
                  <span style={css("width: 16px; height: 16px; border-radius: 4px; box-shadow: inset 0 0 0 1.5px #BFC4CC; flex: none; margin-top: 2px")}></span>
                  <span>
                    {tt("审计摘要")}
                    <span style={css("display: block; font-size: 11px; color: var(--muted)")}>{tt("这次运行相关的 14 条")}</span>
                  </span>
                </label>
                <label style={css("display: flex; gap: 8px; font-size: 12.5px; padding: 3px 0")}>
                  <span style={css("width: 16px; height: 16px; border-radius: 4px; box-shadow: inset 0 0 0 1.5px #BFC4CC; flex: none; margin-top: 2px")}></span>
                  <span>
                    {tt("原始数据表")}
                    <span style={css("display: block; font-size: 11px; color: var(--muted)")}>{tt("每 1 s 一行 · 只有 Excel 有")}</span>
                  </span>
                </label>
              </div>
              <div style={css("display: grid; grid-template-columns: 1fr 1fr; gap: 14px")}>
                <div>
                  <div style={css("font-size: 12px; color: var(--text-2); margin: 12px 0 6px")}>
                    {tt("语言")}
                    <span style={css("color: var(--faint)")}></span>
                  </div>
                  <div className="seg" style={css("display: flex; font-size: 12px")}>
                    <button type="button" className="on" style={css("flex: 1; background: var(--text); color: #fff; box-shadow: none")}>{tt("中文")}</button>
                    <button type="button" className="" style={css("flex: 1; ")}>{"English"}</button>
                  </div>
                </div>
                <div>
                  <div style={css("font-size: 12px; color: var(--text-2); margin: 12px 0 6px")}>
                    {tt("模板")}
                    <span style={css("color: var(--faint)")}></span>
                  </div>
                  <div className="seg" style={css("display: flex; font-size: 12px")}>
                    <button type="button" className="on" style={css("flex: 1; background: var(--text); color: #fff; box-shadow: none")}>{tt("实验室标准")}</button>
                    <button type="button" className="" style={css("flex: 1; ")}>{tt("给客户")}</button>
                  </div>
                </div>
              </div>
              <div style={css("font-size: 12px; color: var(--text-2); margin: 12px 0 6px")}>
                {tt("水印")}
                <span style={css("color: var(--faint)")}>{" "}{tt("· 选填")}</span>
              </div>
              <span className="" style={css("display: flex; align-items: center; height: 38px; padding: 0 12px; border-radius: 10px;  box-shadow: inset 0 0 0 1px var(--edge); font-size: 13px; color: var(--text)")}>{tt("仅供内部使用")}</span>
              <div style={css("font-size: 12px; color: var(--text-2); margin: 12px 0 6px")}>
                {tt("一次导出几次")}
                <span style={css("color: var(--faint)")}></span>
              </div>
              <div style={css("font-size: 12.5px; color: var(--text-2)")}>{tt("只有这一次 · 要导出多次在列表上勾选后点「批量导出」")}</div>
            </div>
            <div>
              <div style={css("font-size: 12px; color: var(--text-2); margin: 12px 0 6px")}>{tt("预览")}</div>
              <div style={css("width: 300px; height: 424px; background: #fff; box-shadow: 0 0 0 1px var(--line), 0 8px 20px -10px rgba(16,24,40,.25); padding: 18px 20px; font-size: 8px; line-height: 1.5; flex: none")}>
                <div style={css("display: flex; align-items: center; gap: 6px")}>
                  <img src="/design/logo-htlab.svg" alt="" style={css("height: 12px")} />
                  <span style={css("font-size: 6.5px; letter-spacing: .15em; font-weight: 600")}>{"AEVUM LABYREX"}</span>
                  <span style={css("flex: 1")}></span>
                  <span style={css("font-size: 6.5px; color: #9AA1AC")}>{tt("实验报告 · 第 1 / 4 页")}</span>
                </div>
                <div style={css("font-size: 12px; font-weight: 600; margin-top: 10px")}>{tt("升温后连续反应 · RUN-20261206-0013")}</div>
                <div style={css("font-size: 7.5px; color: #6B7280")}>{tt("DOE「最高收率 · 第一轮」第 13 次 · 12月6日 10:12 – 11:04 · 张伟")}</div>
                <div style={css("display: flex; gap: 12px; margin-top: 10px")}>
                  <div style={css("flex: 1")}>
                    <div style={css("font-size: 8px; font-weight: 600; margin-bottom: 2px")}>{tt("结果")}</div>
                    <div style={css("font-size: 18px; font-weight: 600; letter-spacing: -.02em")}>
                      {"82.6 %"}
                      <span style={css("font-size: 7.5px; color: #6B7280; font-weight: 400")}>{" "}{tt("收率")}</span>
                    </div>
                  </div>
                  <div style={css("flex: 1.3")}>
                    <div style={css("font-size: 8px; font-weight: 600; margin-bottom: 2px")}>{tt("参数")}</div>
                    <div style={css("display: flex; font-size: 7.5px; padding: 2px 0; border-bottom: .5px solid #EEF0F3")}>
                      <span style={css("color: #6B7280")}>{tt("目标炉温")}</span>
                      <span style={css("flex: 1")}></span>
                      <span>{"336 ℃"}</span>
                    </div>
                    <div style={css("display: flex; font-size: 7.5px; padding: 2px 0; border-bottom: .5px solid #EEF0F3")}>
                      <span style={css("color: #6B7280")}>{tt("流速")}</span>
                      <span style={css("flex: 1")}></span>
                      <span>{"1.620 mL/min"}</span>
                    </div>
                    <div style={css("display: flex; font-size: 7.5px; padding: 2px 0; border-bottom: .5px solid #EEF0F3")}>
                      <span style={css("color: #6B7280")}>{tt("背压")}</span>
                      <span style={css("flex: 1")}></span>
                      <span>{"3.70 Bar"}</span>
                    </div>
                    <div style={css("display: flex; font-size: 7.5px; padding: 2px 0; border-bottom: .5px solid #EEF0F3")}>
                      <span style={css("color: #6B7280")}>{tt("流程版本")}</span>
                      <span style={css("flex: 1")}></span>
                      <span>{"v7"}</span>
                    </div>
                  </div>
                </div>
                <div style={css("font-size: 8px; font-weight: 600; margin-top: 10px")}>{tt("碳化硅 T1 · 全程")}</div>
                <svg width="100%" height="104" viewBox="0 0 240 104" aria-hidden="true" style={css("display: block")}>
                  <line x1="10" y1="20" x2="232" y2="20" stroke="#C42626" strokeDasharray="3 3" strokeWidth=".8" />
                  <line x1="10" y1="98" x2="232" y2="98" stroke="#E2E4E9" />
                  <path d="M10,92 L30,80 L50,52 L70,34 L90,28 L110,26 L130,30 L150,27 L170,26 L190,26 L210,25 L230,26" fill="none" stroke="#16181D" strokeWidth="1.4" />
                </svg>
                <div style={css("font-size: 8px; font-weight: 600; margin-top: 6px")}>{tt("操作和报警")}</div>
                <div style={css("display: flex; font-size: 7.5px; padding: 2px 0; border-bottom: .5px solid #EEF0F3")}>
                  <span style={css("color: #6B7280")}>{"10:12"}</span>
                  <span style={css("flex: 1")}></span>
                  <span>{tt("张伟 开始")}</span>
                </div>
                <div style={css("display: flex; font-size: 7.5px; padding: 2px 0; border-bottom: .5px solid #EEF0F3")}>
                  <span style={css("color: #6B7280")}>{"10:31"}</span>
                  <span style={css("flex: 1")}></span>
                  <span>{tt("第 4 步 升温到 336 ℃ 稳定")}</span>
                </div>
                <div style={css("display: flex; font-size: 7.5px; padding: 2px 0; border-bottom: .5px solid #EEF0F3")}>
                  <span style={css("color: #6B7280")}>{"11:04"}</span>
                  <span style={css("flex: 1")}></span>
                  <span>{tt("做完 · 0 条报警")}</span>
                </div>
                <div style={css("display: flex; gap: 10px; margin-top: 12px")}>
                  <div style={css("flex: 1; padding-top: 4px; border-top: .5px solid #16181D; font-size: 7px")}>
                    <b>{tt("张伟")}</b>
                    {" "}{tt("· 执行")}
                    <div style={css("color: #9AA1AC")}>{"12-06 11:05"}</div>
                  </div>
                  <div style={css("flex: 1; padding-top: 4px; border-top: .5px solid #16181D; font-size: 7px")}>
                    <b>{tt("李娜")}</b>
                    {" "}{tt("· 审核")}
                    <div style={css("color: #9AA1AC")}>{"12-07 09:20"}</div>
                  </div>
                </div>
                <div style={css("font-size: 6.5px; color: #9AA1AC; margin-top: 10px")}>{tt("校验码 7F3A-91C2-E04B · 报告内容改过任何一处都能查出来")}</div>
              </div>
            </div>
          </div>
        </div>
        <div style={css("margin: 16px 24px 0; padding: 10px 14px; border-radius: 12px; background: #F7F8FA; font-size: 12px; color: var(--text-2); line-height: 1.6")}>{tt("报告里的数字直接取自运行记录，不能手改。每份报告带校验码，导出这件事也记进审计。")}</div>
        <div style={css("display: flex; align-items: center; gap: 12px; padding: 16px 24px 20px")}>
          <span style={css("flex: 1")}></span>
          <button type="button" className="btn line">{tt("取消")}</button>
          <button type="button" className="btn primary" style={css("background: var(--text)")}>
            <span className="ms" aria-hidden="true" style={css("font-size: 18px;")}>{"download"}</span>
            {tt("导出 PDF")}
          </button>
        </div>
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
