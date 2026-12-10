// @ts-nocheck
// 由 tools/dc2tsx.py 从设计稿画板「Helm-SetDrivers.dc.html」生成，之后可手改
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
              <span className="muted" style={css("font-size: 12px")}>{tt("设备驱动")}</span>
            </div>
          </div>
          <span style={css("flex: 1")}></span>
          <span style={css("font-size: 12px; color: var(--muted)")}>{tt("只有管理员能改 · 改了都记进审计")}</span>
        </section>
        <div className="row" style={css("flex: 1 1 auto; min-height: 0; align-items: stretch")}>
          <section className="card" style={css("width: 260px; flex: none; display: flex; flex-direction: column; gap: 2px; padding: 12px")}>
            <button type="button" style={css("display: flex; align-items: center; gap: 12px; width: 100%; padding: 10px 12px; border-radius: 10px; text-align: left; ")}>
              <span className="ms line" aria-hidden="true" style={css("font-size: 20px; color: var(--slate);")}>{"tune"}</span>
              <span>
                <span style={css("display: block; font-size: 13.5px; font-weight: 500")}>{tt("通用")}</span>
                <span style={css("display: block; font-size: 11.5px; color: var(--muted)")}>{tt("语言、单位、时间格式")}</span>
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
            <button type="button" style={css("display: flex; align-items: center; gap: 12px; width: 100%; padding: 10px 12px; border-radius: 10px; text-align: left; background: var(--text); color: #fff;")}>
              <span className="ms" aria-hidden="true" style={css("font-size: 20px; color: #fff;")}>{"extension"}</span>
              <span>
                <span style={css("display: block; font-size: 13.5px; font-weight: 600")}>{tt("设备驱动")}</span>
                <span style={css("display: block; font-size: 11.5px; color: #C9CDD4")}>{tt("已装的驱动插件")}</span>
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
              <span style={css("font-size: 14px; font-weight: 600")}>{tt("已装的驱动插件")}</span>
              <span className="muted" style={css("font-size: 12px")}>{tt("7 个 · 6 个在用")}</span>
            </div>
            <div style={css("display: grid; grid-template-columns: minmax(0,1.3fr) 80px minmax(0,1.3fr) 150px 160px; gap: 14px; padding-bottom: 8px; font-size: 12px; color: var(--muted); border-bottom: 1px solid var(--line)")}>
              <span>{tt("驱动")}</span>
              <span>{tt("版本")}</span>
              <span>{tt("管哪些设备")}</span>
              <span>{tt("状态")}</span>
              <span></span>
            </div>
            <div style={css("display: grid; grid-template-columns: minmax(0,1.3fr) 80px minmax(0,1.3fr) 150px 160px; gap: 14px; align-items: center; padding: 12px 0; border-bottom: 1px solid var(--line-soft); font-size: 13px")}>
              <div style={css("display: flex; align-items: center; gap: 12px; min-width: 0")}>
                <span style={css("width: 34px; height: 34px; border-radius: 10px; background: var(--track); display: inline-flex; align-items: center; justify-content: center; flex: none")}>
                  <span className="ms line" aria-hidden="true" style={css("font-size: 18px; color: #16181D;")}>{"extension"}</span>
                </span>
                <div style={css("min-width: 0")}>
                  <div style={css("font-weight: 600")}>{tt("碳化硅微反应器 HTMR06")}</div>
                  <div className="mono" style={css("font-size: 11px; color: var(--muted)")}>{"AEVUM LABYREX"}</div>
                </div>
              </div>
              <span className="mono" style={css("font-size: 12.5px")}>{"1.4.0"}</span>
              <span style={css("font-size: 12.5px; color: var(--text-2)")}>{tt("HTMR06-SiC · 6 路温度、背压阀")}</span>
              <span style={css("display: inline-flex; align-items: center; gap: 6px; font-size: 12.5px; color: var(--text); font-weight: 400")}>
                <span className="" style={css("width: 8px; height: 8px; border-radius: 50%; background: #1D9E75; display: inline-block; flex: none")}></span>
                {tt("已加载 · 1 台在线")}
              </span>
              <span style={css("font-size: 12px; text-align: right")}></span>
            </div>
            <div style={css("display: grid; grid-template-columns: minmax(0,1.3fr) 80px minmax(0,1.3fr) 150px 160px; gap: 14px; align-items: center; padding: 12px 0; border-bottom: 1px solid var(--line-soft); font-size: 13px")}>
              <div style={css("display: flex; align-items: center; gap: 12px; min-width: 0")}>
                <span style={css("width: 34px; height: 34px; border-radius: 10px; background: var(--track); display: inline-flex; align-items: center; justify-content: center; flex: none")}>
                  <span className="ms line" aria-hidden="true" style={css("font-size: 18px; color: #16181D;")}>{"extension"}</span>
                </span>
                <div style={css("min-width: 0")}>
                  <div style={css("font-weight: 600")}>{tt("柱塞泵 HT-CFP")}</div>
                  <div className="mono" style={css("font-size: 11px; color: var(--muted)")}>{"AEVUM LABYREX"}</div>
                </div>
              </div>
              <span className="mono" style={css("font-size: 12.5px")}>{"2.1.3"}</span>
              <span style={css("font-size: 12.5px; color: var(--text-2)")}>{"HT-CFP100 / 200"}</span>
              <span style={css("display: inline-flex; align-items: center; gap: 6px; font-size: 12.5px; color: #16181D; font-weight: 400")}>
                <span className="" style={css("width: 8px; height: 8px; border-radius: 50%; background: #16181D; display: inline-block; flex: none")}></span>
                {tt("已加载 · 1 台在线")}
              </span>
              <span style={css("font-size: 12px; text-align: right")}>
                <button type="button" className="link" style={css("font-size: 12px; color: var(--text)")}>{tt("有 2.2.0，更新")}</button>
              </span>
            </div>
            <div style={css("display: grid; grid-template-columns: minmax(0,1.3fr) 80px minmax(0,1.3fr) 150px 160px; gap: 14px; align-items: center; padding: 12px 0; border-bottom: 1px solid var(--line-soft); font-size: 13px")}>
              <div style={css("display: flex; align-items: center; gap: 12px; min-width: 0")}>
                <span style={css("width: 34px; height: 34px; border-radius: 10px; background: var(--track); display: inline-flex; align-items: center; justify-content: center; flex: none")}>
                  <span className="ms line" aria-hidden="true" style={css("font-size: 18px; color: #16181D;")}>{"extension"}</span>
                </span>
                <div style={css("min-width: 0")}>
                  <div style={css("font-weight: 600")}>{tt("八通道泵")}</div>
                  <div className="mono" style={css("font-size: 11px; color: var(--muted)")}>{"AEVUM LABYREX"}</div>
                </div>
              </div>
              <span className="mono" style={css("font-size: 12.5px")}>{"1.0.8"}</span>
              <span style={css("font-size: 12.5px; color: var(--text-2)")}>{tt("PR8 八通道蠕动泵")}</span>
              <span style={css("display: inline-flex; align-items: center; gap: 6px; font-size: 12.5px; color: var(--text); font-weight: 400")}>
                <span className="" style={css("width: 8px; height: 8px; border-radius: 50%; background: #1D9E75; display: inline-block; flex: none")}></span>
                {tt("已加载 · 1 台在线")}
              </span>
              <span style={css("font-size: 12px; text-align: right")}></span>
            </div>
            <div style={css("display: grid; grid-template-columns: minmax(0,1.3fr) 80px minmax(0,1.3fr) 150px 160px; gap: 14px; align-items: center; padding: 12px 0; border-bottom: 1px solid var(--line-soft); font-size: 13px")}>
              <div style={css("display: flex; align-items: center; gap: 12px; min-width: 0")}>
                <span style={css("width: 34px; height: 34px; border-radius: 10px; background: var(--track); display: inline-flex; align-items: center; justify-content: center; flex: none")}>
                  <span className="ms line" aria-hidden="true" style={css("font-size: 18px; color: #16181D;")}>{"extension"}</span>
                </span>
                <div style={css("min-width: 0")}>
                  <div style={css("font-weight: 600")}>{tt("进料瓶组")}</div>
                  <div className="mono" style={css("font-size: 11px; color: var(--muted)")}>{"AEVUM LABYREX"}</div>
                </div>
              </div>
              <span className="mono" style={css("font-size: 12.5px")}>{"1.1.0"}</span>
              <span style={css("font-size: 12.5px; color: var(--text-2)")}>{tt("2L 进料瓶组 · 称重模块")}</span>
              <span style={css("display: inline-flex; align-items: center; gap: 6px; font-size: 12.5px; color: var(--text); font-weight: 400")}>
                <span className="" style={css("width: 8px; height: 8px; border-radius: 50%; background: #1D9E75; display: inline-block; flex: none")}></span>
                {tt("已加载 · 1 台在线")}
              </span>
              <span style={css("font-size: 12px; text-align: right")}></span>
            </div>
            <div style={css("display: grid; grid-template-columns: minmax(0,1.3fr) 80px minmax(0,1.3fr) 150px 160px; gap: 14px; align-items: center; padding: 12px 0; border-bottom: 1px solid var(--line-soft); font-size: 13px")}>
              <div style={css("display: flex; align-items: center; gap: 12px; min-width: 0")}>
                <span style={css("width: 34px; height: 34px; border-radius: 10px; background: var(--track); display: inline-flex; align-items: center; justify-content: center; flex: none")}>
                  <span className="ms line" aria-hidden="true" style={css("font-size: 18px; color: #16181D;")}>{"extension"}</span>
                </span>
                <div style={css("min-width: 0")}>
                  <div style={css("font-weight: 600")}>{tt("高温炉 TF")}</div>
                  <div className="mono" style={css("font-size: 11px; color: var(--muted)")}>{"AEVUM LABYREX"}</div>
                </div>
              </div>
              <span className="mono" style={css("font-size: 12.5px")}>{"1.2.1"}</span>
              <span style={css("font-size: 12.5px; color: var(--text-2)")}>{tt("管式炉 TF-1200")}</span>
              <span style={css("display: inline-flex; align-items: center; gap: 6px; font-size: 12.5px; color: var(--text); font-weight: 400")}>
                <span className="" style={css("width: 8px; height: 8px; border-radius: 50%; background: #1D9E75; display: inline-block; flex: none")}></span>
                {tt("已加载 · 1 台在线")}
              </span>
              <span style={css("font-size: 12px; text-align: right")}></span>
            </div>
            <div style={css("display: grid; grid-template-columns: minmax(0,1.3fr) 80px minmax(0,1.3fr) 150px 160px; gap: 14px; align-items: center; padding: 12px 0; border-bottom: 1px solid var(--line-soft); font-size: 13px")}>
              <div style={css("display: flex; align-items: center; gap: 12px; min-width: 0")}>
                <span style={css("width: 34px; height: 34px; border-radius: 10px; background: var(--track); display: inline-flex; align-items: center; justify-content: center; flex: none")}>
                  <span className="ms line" aria-hidden="true" style={css("font-size: 18px; color: #16181D;")}>{"extension"}</span>
                </span>
                <div style={css("min-width: 0")}>
                  <div style={css("font-weight: 600")}>{tt("高压反应釜 HPR")}</div>
                  <div className="mono" style={css("font-size: 11px; color: var(--muted)")}>{"AEVUM LABYREX"}</div>
                </div>
              </div>
              <span className="mono" style={css("font-size: 12.5px")}>{"1.3.0"}</span>
              <span style={css("font-size: 12.5px; color: var(--text-2)")}>{"HPR-100 / 250"}</span>
              <span style={css("display: inline-flex; align-items: center; gap: 6px; font-size: 12.5px; color: var(--text); font-weight: 400")}>
                <span className="" style={css("width: 8px; height: 8px; border-radius: 50%; background: #1D9E75; display: inline-block; flex: none")}></span>
                {tt("已加载 · 离线")}
              </span>
              <span style={css("font-size: 12px; text-align: right")}><span className="muted">{tt("08:12 起没连上")}</span></span>
            </div>
            <div style={css("display: grid; grid-template-columns: minmax(0,1.3fr) 80px minmax(0,1.3fr) 150px 160px; gap: 14px; align-items: center; padding: 12px 0; border-bottom: 1px solid var(--line-soft); font-size: 13px")}>
              <div style={css("display: flex; align-items: center; gap: 12px; min-width: 0")}>
                <span style={css("width: 34px; height: 34px; border-radius: 10px; background: var(--track); display: inline-flex; align-items: center; justify-content: center; flex: none")}>
                  <span className="ms line" aria-hidden="true" style={css("font-size: 18px; color: #16181D;")}>{"extension"}</span>
                </span>
                <div style={css("min-width: 0")}>
                  <div style={css("font-weight: 600")}>{tt("冷水机")}</div>
                  <div className="mono" style={css("font-size: 11px; color: var(--muted)")}>{"AEVUM LABYREX"}</div>
                </div>
              </div>
              <span className="mono" style={css("font-size: 12.5px")}>{"0.9.2"}</span>
              <span style={css("font-size: 12.5px; color: var(--text-2)")}>{"CW-5200"}</span>
              <span style={css("display: inline-flex; align-items: center; gap: 6px; font-size: 12.5px; color: #BA7517; font-weight: 600")}>
                <span className="" style={css("width: 8px; height: 8px; border-radius: 50%; background: #BA7517; display: inline-block; flex: none")}></span>
                {tt("没加载")}
              </span>
              <span style={css("font-size: 12px; text-align: right")}><span style={css("color: #BA7517")}>{tt("要软件 3.3 以上")}</span></span>
            </div>
            <div style={css("margin-top: 18px; padding: 14px 16px; border-radius: 12px; background: #F7F8FA; font-size: 12.5px; line-height: 1.7")}>
              <div style={css("font-weight: 600")}>{tt("驱动怎么来")}</div>
              {tt("每种设备的通讯协议由我们写好，打包成一个驱动插件发给你。装上后重启软件生效，设备就会出现在工艺设计左边的设备库里。")}
              <br />
              <span style={css("color: var(--muted)")}>{tt("这里只能装、更新、停用驱动，不能改协议。少了哪种设备的驱动，联系我们。")}</span>
            </div>
            <div style={css("display: flex; align-items: center; gap: 12px; margin-top: 18px; padding-top: 14px; border-top: 1px solid var(--line-soft)")}>
              <span className="muted" style={css("font-size: 12px")}>{tt("装、更新、停用都记进审计，要管理员。")}</span>
              <span style={css("flex: 1")}></span>
              <button type="button" className="btn line">
                <span className="ms" aria-hidden="true" style={css("font-size: 18px;")}>{"sync"}</span>
                {tt("检查更新")}
              </button>
              <button type="button" className="btn primary" style={css("background: var(--text)")}>
                <span className="ms" aria-hidden="true" style={css("font-size: 18px;")}>{"upload_file"}</span>
                {tt("装驱动插件…")}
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
