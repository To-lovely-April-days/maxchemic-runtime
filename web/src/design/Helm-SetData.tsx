// @ts-nocheck
// 由 tools/dc2tsx.py 从设计稿画板「Helm-SetData.dc.html」生成，之后可手改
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
              <span className="muted" style={css("font-size: 12px")}>{tt("数据和备份")}</span>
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
            <button type="button" style={css("display: flex; align-items: center; gap: 12px; width: 100%; padding: 10px 12px; border-radius: 10px; text-align: left; background: var(--text); color: #fff;")}>
              <span className="ms" aria-hidden="true" style={css("font-size: 20px; color: #fff;")}>{"database"}</span>
              <span>
                <span style={css("display: block; font-size: 13.5px; font-weight: 600")}>{tt("数据和备份")}</span>
                <span style={css("display: block; font-size: 11.5px; color: #C9CDD4")}>{tt("存多久、备份到哪")}</span>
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
              <span style={css("font-size: 14px; font-weight: 600")}>{tt("这台电脑的硬盘")}</span>
              <span className="muted" style={css("font-size: 12px")}>{"D:\\HelmData"}</span>
            </div>
            <div style={css("display: flex; align-items: baseline")}>
              <span style={css("font-size: 13px")}>{tt("已用")}</span>
              <span style={css("flex: 1")}></span>
              <span className="mono" style={css("font-size: 13px")}>{"186 / 1000 GB"}</span>
            </div>
            <div style={css("display: flex; height: 10px; border-radius: 5px; background: #EEF0F3; overflow: hidden; margin-top: 8px")}>
              <span style={css("width: 14.2%; background: #16181D")}></span>
              <span style={css("width: 3.1%; background: #6B7280")}></span>
              <span style={css("width: 0.2%; background: #9AA1AC")}></span>
              <span style={css("width: 1.1%; background: #C9CDD4")}></span>
            </div>
            <div style={css("font-size: 12px; color: var(--text-2); margin-top: 8px")}>
              <span style={css("display: inline-flex; align-items: center; gap: 6px; margin-right: 18px")}>
                <span style={css("width: 10px; height: 10px; border-radius: 3px; background: #16181D")}></span>
                {tt("实时读数")}{" "}
                <span className="mono">{"142 GB"}</span>
              </span>
              <span style={css("display: inline-flex; align-items: center; gap: 6px; margin-right: 18px")}>
                <span style={css("width: 10px; height: 10px; border-radius: 3px; background: #6B7280")}></span>
                {tt("运行记录和曲线")}{" "}
                <span className="mono">{"31 GB"}</span>
              </span>
              <span style={css("display: inline-flex; align-items: center; gap: 6px; margin-right: 18px")}>
                <span style={css("width: 10px; height: 10px; border-radius: 3px; background: #9AA1AC")}></span>
                {tt("审计")}{" "}
                <span className="mono">{"2 GB"}</span>
              </span>
              <span style={css("display: inline-flex; align-items: center; gap: 6px; margin-right: 18px")}>
                <span style={css("width: 10px; height: 10px; border-radius: 3px; background: #C9CDD4")}></span>
                {tt("备份缓存")}{" "}
                <span className="mono">{"11 GB"}</span>
              </span>
            </div>
            <div style={css("font-size: 12px; color: var(--muted); margin-top: 6px")}>{tt("按现在的速度，还够用约 2 年。")}</div>
            <div style={css("display: flex; align-items: baseline; gap: 10px; margin: 22px 0 8px")}>
              <span style={css("font-size: 14px; font-weight: 600")}>{tt("存多久")}</span>
              <span className="muted" style={css("font-size: 12px")}></span>
            </div>
            <div style={css("display: flex; align-items: baseline; gap: 10px; padding: 7px 0; border-bottom: 1px solid var(--line-soft); font-size: 12.5px")}>
              <span style={css("color: var(--muted); white-space: nowrap")}>{tt("实时读数 · 每 1 s 一个点")}</span>
              <span style={css("flex: 1")}></span>
              <span style={css("color: var(--text); font-weight: 500; text-align: right")}>
                <span style={css("font-family: inherit")}>{tt("存 90 天，之后每 1 min 留一个点，一直存")}</span>
              </span>
            </div>
            <div style={css("display: flex; align-items: baseline; gap: 10px; padding: 7px 0; border-bottom: 1px solid var(--line-soft); font-size: 12.5px")}>
              <span style={css("color: var(--muted); white-space: nowrap")}>{tt("每次运行的曲线和记录")}</span>
              <span style={css("flex: 1")}></span>
              <span style={css("color: var(--text); font-weight: 500; text-align: right")}><span style={css("font-family: inherit")}>{tt("一直存")}</span></span>
            </div>
            <div style={css("display: flex; align-items: baseline; gap: 10px; padding: 7px 0; border-bottom: 1px solid var(--line-soft); font-size: 12.5px")}>
              <span style={css("color: var(--muted); white-space: nowrap")}>{tt("报警记录")}</span>
              <span style={css("flex: 1")}></span>
              <span style={css("color: var(--text); font-weight: 500; text-align: right")}><span style={css("font-family: inherit")}>{tt("存 3 年")}</span></span>
            </div>
            <div style={css("display: flex; align-items: baseline; gap: 10px; padding: 7px 0; border-bottom: 1px solid var(--line-soft); font-size: 12.5px")}>
              <span style={css("color: var(--muted); white-space: nowrap")}>{tt("审计记录")}</span>
              <span style={css("flex: 1")}></span>
              <span style={css("color: var(--text); font-weight: 500; text-align: right")}><span style={css("font-family: inherit")}>{tt("一直存，不能删、不能改")}</span></span>
            </div>
            <div style={css("display: flex; align-items: baseline; gap: 10px; margin: 22px 0 8px")}>
              <span style={css("font-size: 14px; font-weight: 600")}>{tt("自动备份")}</span>
              <span className="muted" style={css("font-size: 12px")}></span>
            </div>
            <div style={css("display: grid; grid-template-columns: 1fr 1fr; gap: 14px")}>
              <div style={css("padding: 14px 16px; border-radius: 12px; box-shadow: inset 0 0 0 1px var(--line)")}>
                <div style={css("display: flex; align-items: center; gap: 10px")}>
                  <span style={css("font-size: 13px; font-weight: 600")}>{tt("每天 02:00 备份到 NAS")}</span>
                  <span style={css("flex: 1")}></span>
                  <span style={css("width: 30px; height: 18px; border-radius: 9px; background: var(--text); position: relative; flex: none; display: inline-block")}>
                    <span style={css("position: absolute; top: 2px; left: 14px; width: 14px; height: 14px; border-radius: 50%; background: #fff; box-shadow: 0 1px 2px rgba(0,0,0,.2)")}></span>
                  </span>
                </div>
                <div className="mono" style={css("font-size: 12px; color: var(--muted); margin-top: 4px")}>{"\\\\192.168.1.5\\backup\\helm"}</div>
                <div style={css("display: flex; align-items: center; gap: 6px; font-size: 12px; margin-top: 8px")}>
                  <span className="" style={css("width: 8px; height: 8px; border-radius: 50%; background: #1D9E75; display: inline-block; flex: none")}></span>
                  {tt("今天 02:14 备份好了 · 3.2 GB · 留最近 30 份")}
                </div>
              </div>
              <div style={css("padding: 14px 16px; border-radius: 12px; box-shadow: inset 0 0 0 1px var(--line)")}>
                <div style={css("display: flex; align-items: center; gap: 10px")}>
                  <span style={css("font-size: 13px; font-weight: 600")}>{tt("每周日再拷一份到移动硬盘")}</span>
                  <span style={css("flex: 1")}></span>
                  <span style={css("width: 30px; height: 18px; border-radius: 9px; background: var(--text); position: relative; flex: none; display: inline-block")}>
                    <span style={css("position: absolute; top: 2px; left: 14px; width: 14px; height: 14px; border-radius: 50%; background: #fff; box-shadow: 0 1px 2px rgba(0,0,0,.2)")}></span>
                  </span>
                </div>
                <div style={css("font-size: 12px; color: var(--muted); margin-top: 4px")}>{tt("插着时才拷 · 盘名 HELM-BAK")}</div>
                <div style={css("display: flex; align-items: center; gap: 6px; font-size: 12px; margin-top: 8px; color: #BA7517")}>
                  <span className="" style={css("width: 8px; height: 8px; border-radius: 50%; background: #BA7517; display: inline-block; flex: none")}></span>
                  {tt("上周日没插盘，没拷")}
                </div>
              </div>
            </div>
            <div style={css("display: flex; align-items: center; gap: 12px; margin-top: 22px; padding-top: 14px; border-top: 1px solid var(--line-soft)")}>
              <span className="muted" style={css("font-size: 12px")}>{tt("从备份恢复会覆盖现在的数据，要管理员签名，先自动再备份一次。")}</span>
              <span style={css("flex: 1")}></span>
              <button type="button" className="btn line">
                <span className="ms" aria-hidden="true" style={css("font-size: 18px;")}>{"backup"}</span>
                {tt("现在备份一次")}
              </button>
              <button type="button" className="btn line">
                <span className="ms" aria-hidden="true" style={css("font-size: 18px;")}>{"restore"}</span>
                {tt("从备份恢复…")}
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
