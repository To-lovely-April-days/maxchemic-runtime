// @ts-nocheck
// 由 tools/dc2tsx.py 从设计稿画板「Helm-SetGeneral.dc.html」生成，之后可手改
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
          <div>
            <div className="muted" style={css("font-size: 11px")}>{tt("头像菜单 / 设置")}</div>
            <div style={css("display: flex; align-items: baseline; gap: 10px")}>
              <span style={css("font-size: 20px; font-weight: 600")}>{tt("设置")}</span>
              <span className="muted" style={css("font-size: 12px")}>{tt("通用")}</span>
            </div>
          </div>
          <span style={css("flex: 1")}></span>
          <span style={css("font-size: 12px; color: var(--muted)")}>{tt("只有管理员能改 · 改了都记进审计")}</span>
        </section>
        <div className="row" style={css("flex: 1 1 auto; min-height: 0; align-items: stretch")}>
          <section className="card" style={css("width: 260px; flex: none; display: flex; flex-direction: column; gap: 2px; padding: 12px")}>
            <button type="button" style={css("display: flex; align-items: center; gap: 12px; width: 100%; padding: 10px 12px; border-radius: 10px; text-align: left; background: var(--text); color: #fff;")}>
              <span className="ms" aria-hidden="true" style={css("font-size: 20px; color: #fff;")}>{"tune"}</span>
              <span>
                <span style={css("display: block; font-size: 13.5px; font-weight: 600")}>{tt("通用")}</span>
                <span style={css("display: block; font-size: 11.5px; color: #C9CDD4")}>{tt("语言、单位、时间格式")}</span>
              </span>
            </button>
            <button type="button" style={css("display: flex; align-items: center; gap: 12px; width: 100%; padding: 10px 12px; border-radius: 10px; text-align: left; ")}>
              <span className="ms line" aria-hidden="true" style={css("font-size: 20px; color: var(--slate);")}>{"notifications"}</span>
              <span>
                <span style={css("display: block; font-size: 13.5px; font-weight: 500")}>{tt("通知")}</span>
                <span style={css("display: block; font-size: 11.5px; color: var(--muted)")}>{tt("发给谁、夜里怎么发")}</span>
              </span>
            </button>
            <button type="button" style={css("display: flex; align-items: center; gap: 12px; width: 100%; padding: 10px 12px; border-radius: 10px; text-align: left; ")}>
              <span className="ms line" aria-hidden="true" style={css("font-size: 20px; color: var(--slate);")}>{"database"}</span>
              <span>
                <span style={css("display: block; font-size: 13.5px; font-weight: 500")}>{tt("数据和备份")}</span>
                <span style={css("display: block; font-size: 11.5px; color: var(--muted)")}>{tt("存多久、备份到哪")}</span>
              </span>
            </button>
            <button type="button" style={css("display: flex; align-items: center; gap: 12px; width: 100%; padding: 10px 12px; border-radius: 10px; text-align: left; ")}>
              <span className="ms line" aria-hidden="true" style={css("font-size: 20px; color: var(--slate);")}>{"extension"}</span>
              <span>
                <span style={css("display: block; font-size: 13.5px; font-weight: 500")}>{tt("设备驱动")}</span>
                <span style={css("display: block; font-size: 11.5px; color: var(--muted)")}>{tt("已装的驱动插件")}</span>
              </span>
            </button>
            <button type="button" style={css("display: flex; align-items: center; gap: 12px; width: 100%; padding: 10px 12px; border-radius: 10px; text-align: left; ")}>
              <span className="ms line" aria-hidden="true" style={css("font-size: 20px; color: var(--slate);")}>{"info"}</span>
              <span>
                <span style={css("display: block; font-size: 13.5px; font-weight: 500")}>{tt("关于")}</span>
                <span style={css("display: block; font-size: 11.5px; color: var(--muted)")}>{tt("版本、许可")}</span>
              </span>
            </button>
          </section>
          <section className="card" style={css("flex: 1; min-width: 0; overflow: hidden; padding-top: 4px")}>
            <div style={css("display: flex; align-items: baseline; gap: 10px; margin: 22px 0 8px")}>
              <span style={css("font-size: 14px; font-weight: 600")}>{tt("语言和地区")}</span>
              <span className="muted" style={css("font-size: 12px")}></span>
            </div>
            <div style={css("display: grid; grid-template-columns: 260px 1fr; gap: 20px; align-items: center; padding: 7px 0; border-bottom: 1px solid var(--line-soft)")}>
              <div>
                <div style={css("font-size: 13px")}>{tt("界面语言")}</div>
                <div style={css("font-size: 11.5px; color: var(--muted)")}>{tt("换了马上生效，不用重启")}</div>
              </div>
              <div>
                <div style={css("max-width: 240px")}>
                  <div className="seg" style={css("display: flex; font-size: 12px")}>
                    <button type="button" className="on" style={css("flex: 1; background: var(--text); color: #fff; box-shadow: none")}>{tt("中文")}</button>
                    <button type="button" className="" style={css("flex: 1; ")}>{"English"}</button>
                  </div>
                </div>
              </div>
            </div>
            <div style={css("display: grid; grid-template-columns: 260px 1fr; gap: 20px; align-items: center; padding: 7px 0; border-bottom: 1px solid var(--line-soft)")}>
              <div>
                <div style={css("font-size: 13px")}>{tt("时间")}</div>
                <div style={css("font-size: 11.5px; color: var(--muted)")}></div>
              </div>
              <div>
                <div style={css("max-width: 360px")}>
                  <div className="seg" style={css("display: flex; font-size: 12px")}>
                    <button type="button" className="on" style={css("flex: 1; background: var(--text); color: #fff; box-shadow: none")}>{tt("24 小时 · 14:43")}</button>
                    <button type="button" className="" style={css("flex: 1; ")}>{tt("12 小时 · 2:43 PM")}</button>
                  </div>
                </div>
              </div>
            </div>
            <div style={css("display: grid; grid-template-columns: 260px 1fr; gap: 20px; align-items: center; padding: 7px 0; border-bottom: 1px solid var(--line-soft)")}>
              <div>
                <div style={css("font-size: 13px")}>{tt("日期")}</div>
                <div style={css("font-size: 11.5px; color: var(--muted)")}></div>
              </div>
              <div>
                <div style={css("max-width: 420px")}>
                  <div className="seg" style={css("display: flex; font-size: 12px")}>
                    <button type="button" className="on" style={css("flex: 1; background: var(--text); color: #fff; box-shadow: none")}>{"2026-12-09"}</button>
                    <button type="button" className="" style={css("flex: 1; ")}>{tt("12月9日")}</button>
                    <button type="button" className="" style={css("flex: 1; ")}>{"09/12/2026"}</button>
                  </div>
                </div>
              </div>
            </div>
            <div style={css("display: grid; grid-template-columns: 260px 1fr; gap: 20px; align-items: center; padding: 7px 0; border-bottom: 1px solid var(--line-soft)")}>
              <div>
                <div style={css("font-size: 13px")}>{tt("时区")}</div>
                <div style={css("font-size: 11.5px; color: var(--muted)")}>{tt("数据按 UTC 存，显示时换算")}</div>
              </div>
              <div>
                <span className="" style={css("display: flex; align-items: center; height: 38px; padding: 0 12px; border-radius: 10px; width: 300px; box-shadow: inset 0 0 0 1px var(--edge); font-size: 13px; color: var(--text)")}>{tt("(UTC+08:00) 北京")}</span>
              </div>
            </div>
            <div style={css("display: flex; align-items: baseline; gap: 10px; margin: 22px 0 8px")}>
              <span style={css("font-size: 14px; font-weight: 600")}>{tt("单位")}</span>
              <span className="muted" style={css("font-size: 12px")}>{tt("只改显示；存的数和流程里写的数不变")}</span>
            </div>
            <div style={css("display: grid; grid-template-columns: 260px 1fr; gap: 20px; align-items: center; padding: 7px 0; border-bottom: 1px solid var(--line-soft)")}>
              <div>
                <div style={css("font-size: 13px")}>{tt("温度")}</div>
                <div style={css("font-size: 11.5px; color: var(--muted)")}></div>
              </div>
              <div>
                <div style={css("max-width: 260px")}>
                  <div className="seg" style={css("display: flex; font-size: 12px")}>
                    <button type="button" className="on" style={css("flex: 1; background: var(--text); color: #fff; box-shadow: none")}>{"℃"}</button>
                    <button type="button" className="" style={css("flex: 1; ")}>{"K"}</button>
                    <button type="button" className="" style={css("flex: 1; ")}>{"℉"}</button>
                  </div>
                </div>
              </div>
            </div>
            <div style={css("display: grid; grid-template-columns: 260px 1fr; gap: 20px; align-items: center; padding: 7px 0; border-bottom: 1px solid var(--line-soft)")}>
              <div>
                <div style={css("font-size: 13px")}>{tt("压力")}</div>
                <div style={css("font-size: 11.5px; color: var(--muted)")}></div>
              </div>
              <div>
                <div style={css("max-width: 340px")}>
                  <div className="seg" style={css("display: flex; font-size: 12px")}>
                    <button type="button" className="on" style={css("flex: 1; background: var(--text); color: #fff; box-shadow: none")}>{"Bar"}</button>
                    <button type="button" className="" style={css("flex: 1; ")}>{"MPa"}</button>
                    <button type="button" className="" style={css("flex: 1; ")}>{"kPa"}</button>
                    <button type="button" className="" style={css("flex: 1; ")}>{"psi"}</button>
                  </div>
                </div>
              </div>
            </div>
            <div style={css("display: grid; grid-template-columns: 260px 1fr; gap: 20px; align-items: center; padding: 7px 0; border-bottom: 1px solid var(--line-soft)")}>
              <div>
                <div style={css("font-size: 13px")}>{tt("流速")}</div>
                <div style={css("font-size: 11.5px; color: var(--muted)")}></div>
              </div>
              <div>
                <div style={css("max-width: 300px")}>
                  <div className="seg" style={css("display: flex; font-size: 12px")}>
                    <button type="button" className="on" style={css("flex: 1; background: var(--text); color: #fff; box-shadow: none")}>{"mL/min"}</button>
                    <button type="button" className="" style={css("flex: 1; ")}>{"μL/min"}</button>
                    <button type="button" className="" style={css("flex: 1; ")}>{"L/h"}</button>
                  </div>
                </div>
              </div>
            </div>
            <div style={css("display: grid; grid-template-columns: 260px 1fr; gap: 20px; align-items: center; padding: 7px 0; border-bottom: 1px solid var(--line-soft)")}>
              <div>
                <div style={css("font-size: 13px")}>{tt("小数位")}</div>
                <div style={css("font-size: 11.5px; color: var(--muted)")}>{tt("读数默认显示几位，设备属性里还能单独改")}</div>
              </div>
              <div>
                <div style={css("display: flex; align-items: center; gap: 10px")}>
                  <span className="" style={css("display: flex; align-items: center; height: 38px; padding: 0 12px; border-radius: 10px; width: 200px; box-shadow: inset 0 0 0 1px var(--edge); font-size: 13px; color: var(--text)")}>{tt("跟着设备精度")}</span>
                </div>
              </div>
            </div>
            <div style={css("display: flex; align-items: baseline; gap: 10px; margin: 22px 0 8px")}>
              <span style={css("font-size: 14px; font-weight: 600")}>{tt("这台电脑")}</span>
              <span className="muted" style={css("font-size: 12px")}></span>
            </div>
            <div style={css("display: grid; grid-template-columns: 260px 1fr; gap: 20px; align-items: center; padding: 7px 0; border-bottom: 1px solid var(--line-soft)")}>
              <div>
                <div style={css("font-size: 13px")}>{tt("名字")}</div>
                <div style={css("font-size: 11.5px; color: var(--muted)")}>{tt("出现在审计记录和远程打开时")}</div>
              </div>
              <div>
                <span className="" style={css("display: flex; align-items: center; height: 38px; padding: 0 12px; border-radius: 10px; width: 300px; box-shadow: inset 0 0 0 1px var(--edge); font-size: 13px; color: var(--text)")}>{tt("1 号实验室 · 现场工作站")}</span>
              </div>
            </div>
            <div style={css("display: grid; grid-template-columns: 260px 1fr; gap: 20px; align-items: center; padding: 7px 0; border-bottom: 1px solid var(--line-soft)")}>
              <div>
                <div style={css("font-size: 13px")}>{tt("是现场还是远程")}</div>
                <div style={css("font-size: 11.5px; color: var(--muted)")}>{tt("只有现场能控制设备 · 改这个要管理员签名")}</div>
              </div>
              <div>
                <div style={css("max-width: 300px")}>
                  <div className="seg" style={css("display: flex; font-size: 12px")}>
                    <button type="button" className="on" style={css("flex: 1; background: var(--text); color: #fff; box-shadow: none")}>{tt("现场工作站")}</button>
                    <button type="button" className="" style={css("flex: 1; ")}>{tt("远程")}</button>
                  </div>
                </div>
              </div>
            </div>
            <div style={css("display: grid; grid-template-columns: 260px 1fr; gap: 20px; align-items: center; padding: 7px 0; border-bottom: 1px solid var(--line-soft)")}>
              <div>
                <div style={css("font-size: 13px")}>{tt("没人动自动锁屏")}</div>
                <div style={css("font-size: 11.5px; color: var(--muted)")}>{tt("流程照常跑")}</div>
              </div>
              <div>
                <div style={css("max-width: 360px")}>
                  <div className="seg" style={css("display: flex; font-size: 12px")}>
                    <button type="button" className="" style={css("flex: 1; ")}>{"5 min"}</button>
                    <button type="button" className="on" style={css("flex: 1; background: var(--text); color: #fff; box-shadow: none")}>{"10 min"}</button>
                    <button type="button" className="" style={css("flex: 1; ")}>{"30 min"}</button>
                    <button type="button" className="" style={css("flex: 1; ")}>{tt("不锁")}</button>
                  </div>
                </div>
              </div>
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
