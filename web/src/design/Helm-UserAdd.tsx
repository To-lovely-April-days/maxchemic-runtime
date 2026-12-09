// @ts-nocheck
// 由 tools/dc2tsx.py 从设计稿画板「Helm-UserAdd.dc.html」生成，之后可手改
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
            <div className="muted" style={css("font-size: 11px")}>{tt("系统")}</div>
            <div style={css("font-size: 20px; font-weight: 600")}>{tt("用户和权限")}</div>
          </div>
          <span className="muted" style={css("font-size: 12px; margin-left: 8px")}>{tt("12 人 · 2 人在线 · 4 种角色")}</span>
          <span style={css("flex: 1")}></span>
          <button type="button" className="link" style={css("color: var(--text); font-size: 12.5px")}>
            <span className="ms" aria-hidden="true" style={css("font-size: 15px;")}>{"fact_check"}</span>
            {tt("审计记录")}
          </button>
          <button type="button" className="btn line">
            <span className="ms" aria-hidden="true" style={css("font-size: 18px;")}>{"policy"}</span>
            {tt("登录和密码规则")}
          </button>
        </section>
        <div className="row" style={css("flex: 1 1 auto; min-height: 0; align-items: stretch")}>
          <section className="card" style={css("width: 380px; flex: none; display: flex; flex-direction: column; min-height: 0")}>
            <div className="pv" style={css("margin-bottom: 6px")}>
              <span className="ms line" aria-hidden="true" style={css("font-size: 18px; color: var(--muted);")}>{"search"}</span>
              <input placeholder={tt("搜名字或工号")} aria-label={tt("搜人")} style={css("font-family: inherit; font-weight: 400")} />
            </div>
            <div style={css("display: flex; align-items: center; gap: 18px; padding: 2px 4px 6px; font-size: 12.5px; border-bottom: 1px solid var(--line-soft)")}>
              <button type="button" style={css("display: inline-flex; align-items: center; gap: 2px; color: var(--muted); font-weight: 400")}>
                {tt("所有角色")}
                <span className="ms" aria-hidden="true" style={css("font-size: 18px; color: var(--muted);")}>{"arrow_drop_down"}</span>
              </button>
              <button type="button" style={css("display: inline-flex; align-items: center; gap: 2px; color: var(--text); font-weight: 600")}>
                {tt("在用的")}
                <span className="ms" aria-hidden="true" style={css("font-size: 18px; color: var(--muted);")}>{"arrow_drop_down"}</span>
              </button>
              <span style={css("flex: 1")}></span>
              <span style={css("font-size: 11.5px; color: var(--faint)")}>{tt("12 人")}</span>
            </div>
            <div style={css("display: flex; align-items: center; gap: 12px; padding: 10px; border-radius: 12px; border-bottom: 1px solid var(--line-soft);")}>
              <span style={css("position: relative; width: 36px; height: 36px; border-radius: 50%; background: var(--track); display: inline-flex; align-items: center; justify-content: center; font-weight: 600; flex: none")}>
                {tt("张")}
                <span style={css("position: absolute; right: -1px; bottom: -1px; width: 10px; height: 10px; border-radius: 50%; background: #1D9E75; box-shadow: 0 0 0 2px #fff")}></span>
              </span>
              <div style={css("flex: 1; min-width: 0")}>
                <div style={css("font-size: 13.5px; font-weight: 600")}>{tt("张工 · 张伟")}</div>
                <div style={css("font-size: 11.5px; color: var(--muted)")}>{tt("现场工作站 · 在线")}</div>
              </div>
              <span style={css("font-size: 12.5px; color: var(--text)")}>{tt("管理员")}</span>
            </div>
            <div style={css("display: flex; align-items: center; gap: 12px; padding: 10px; border-radius: 12px; background: #F2F3F6;")}>
              <span style={css("position: relative; width: 36px; height: 36px; border-radius: 50%; background: #fff; display: inline-flex; align-items: center; justify-content: center; font-weight: 600; flex: none")}>
                {tt("李")}
                <span style={css("position: absolute; right: -1px; bottom: -1px; width: 10px; height: 10px; border-radius: 50%; background: #C9CDD3; box-shadow: 0 0 0 2px #fff")}></span>
              </span>
              <div style={css("flex: 1; min-width: 0")}>
                <div style={css("font-size: 13.5px; font-weight: 600")}>{tt("李工 · 李娜")}</div>
                <div style={css("font-size: 11.5px; color: var(--muted)")}>{tt("办公室电脑 · 2 h 前")}</div>
              </div>
              <span style={css("font-size: 12.5px; color: var(--text)")}>{tt("工艺员")}</span>
            </div>
            <div style={css("display: flex; align-items: center; gap: 12px; padding: 10px; border-radius: 12px; border-bottom: 1px solid var(--line-soft);")}>
              <span style={css("position: relative; width: 36px; height: 36px; border-radius: 50%; background: var(--track); display: inline-flex; align-items: center; justify-content: center; font-weight: 600; flex: none")}>
                {tt("王")}
                <span style={css("position: absolute; right: -1px; bottom: -1px; width: 10px; height: 10px; border-radius: 50%; background: #C9CDD3; box-shadow: 0 0 0 2px #fff")}></span>
              </span>
              <div style={css("flex: 1; min-width: 0")}>
                <div style={css("font-size: 13.5px; font-weight: 600")}>{tt("王工 · 王磊")}</div>
                <div style={css("font-size: 11.5px; color: var(--muted)")}>{tt("现场工作站 · 昨天")}</div>
              </div>
              <span style={css("font-size: 12.5px; color: var(--text)")}>{tt("操作员")}</span>
            </div>
            <div style={css("display: flex; align-items: center; gap: 12px; padding: 10px; border-radius: 12px; border-bottom: 1px solid var(--line-soft);")}>
              <span style={css("position: relative; width: 36px; height: 36px; border-radius: 50%; background: var(--track); display: inline-flex; align-items: center; justify-content: center; font-weight: 600; flex: none")}>
                {tt("赵")}
                <span style={css("position: absolute; right: -1px; bottom: -1px; width: 10px; height: 10px; border-radius: 50%; background: #1D9E75; box-shadow: 0 0 0 2px #fff")}></span>
              </span>
              <div style={css("flex: 1; min-width: 0")}>
                <div style={css("font-size: 13.5px; font-weight: 600")}>{tt("赵敏")}</div>
                <div style={css("font-size: 11.5px; color: var(--muted)")}>{tt("现场工作站 · 在线")}</div>
              </div>
              <span style={css("font-size: 12.5px; color: var(--text)")}>{tt("操作员")}</span>
            </div>
            <div style={css("display: flex; align-items: center; gap: 12px; padding: 10px; border-radius: 12px; border-bottom: 1px solid var(--line-soft);")}>
              <span style={css("position: relative; width: 36px; height: 36px; border-radius: 50%; background: var(--track); display: inline-flex; align-items: center; justify-content: center; font-weight: 600; flex: none")}>
                {tt("陈")}
                <span style={css("position: absolute; right: -1px; bottom: -1px; width: 10px; height: 10px; border-radius: 50%; background: #C9CDD3; box-shadow: 0 0 0 2px #fff")}></span>
              </span>
              <div style={css("flex: 1; min-width: 0")}>
                <div style={css("font-size: 13.5px; font-weight: 600")}>{tt("陈老师")}</div>
                <div style={css("font-size: 11.5px; color: var(--muted)")}>{tt("平板 · 3 天前")}</div>
              </div>
              <span style={css("font-size: 12.5px; color: var(--text)")}>{tt("只能看")}</span>
            </div>
            <div style={css("display: flex; align-items: center; gap: 12px; padding: 10px; border-radius: 12px; border-bottom: 1px solid var(--line-soft); opacity: .55;")}>
              <span style={css("position: relative; width: 36px; height: 36px; border-radius: 50%; background: var(--track); display: inline-flex; align-items: center; justify-content: center; font-weight: 600; flex: none")}>
                {tt("刘")}
                <span style={css("position: absolute; right: -1px; bottom: -1px; width: 10px; height: 10px; border-radius: 50%; background: #C9CDD3; box-shadow: 0 0 0 2px #fff")}></span>
              </span>
              <div style={css("flex: 1; min-width: 0")}>
                <div style={css("font-size: 13.5px; font-weight: 600")}>{tt("刘洋")}</div>
                <div style={css("font-size: 11.5px; color: var(--muted)")}>{tt("已停用 · 12月1日离职")}</div>
              </div>
              <span style={css("font-size: 12.5px; color: var(--muted)")}>{tt("操作员")}</span>
            </div>
            <span style={css("flex: 1")}></span>
            <button type="button" className="btn line" style={css("justify-content: center")}>
              <span className="ms" aria-hidden="true" style={css("font-size: 18px;")}>{"person_add"}</span>
              {tt("加一个人")}
            </button>
          </section>
          <section className="card" style={css("width: 330px; flex: none; display: flex; flex-direction: column; min-height: 0")}>
            <div style={css("display: flex; align-items: center; gap: 12px")}>
              <span style={css("width: 48px; height: 48px; border-radius: 50%; background: var(--track); display: inline-flex; align-items: center; justify-content: center; font-size: 18px; font-weight: 600")}>{tt("李")}</span>
              <div>
                <div style={css("font-size: 17px; font-weight: 600")}>{tt("李工 · 李娜")}</div>
                <div style={css("font-size: 12px; color: var(--muted)")}>{tt("工号 HT-0217 · 工艺部")}</div>
              </div>
            </div>
            <div style={css("font-size: 12px; color: var(--text-2); margin: 16px 0 6px")}>{tt("角色")}</div>
            <div className="seg" style={css("font-size: 12px")}>
              <button type="button" className="" style={css("")}>{tt("只能看")}</button>
              <button type="button" className="" style={css("")}>{tt("操作员")}</button>
              <button type="button" className="on" style={css("background: var(--text); color: #fff; box-shadow: none")}>{tt("工艺员")}</button>
              <button type="button" className="" style={css("")}>{tt("管理员")}</button>
            </div>
            <div style={css("font-size: 11.5px; color: var(--faint); margin-top: 6px")}>{tt("右边表里黑色那一列就是工艺员能做的。")}</div>
            <div style={css("font-size: 12px; color: var(--text-2); margin: 16px 0 2px")}>{tt("在哪能用")}</div>
            <div style={css("display: flex; align-items: baseline; gap: 10px; padding: 7px 0; border-bottom: 1px solid var(--line-soft); font-size: 12.5px")}>
              <span style={css("color: var(--muted); white-space: nowrap")}>{tt("现场工作站")}</span>
              <span style={css("flex: 1")}></span>
              <span style={css("color: var(--text); font-weight: 500; text-align: right")}>{tt("能用")}</span>
            </div>
            <div style={css("display: flex; align-items: baseline; gap: 10px; padding: 7px 0; border-bottom: 1px solid var(--line-soft); font-size: 12.5px")}>
              <span style={css("color: var(--muted); white-space: nowrap")}>{tt("办公室电脑")}</span>
              <span style={css("flex: 1")}></span>
              <span style={css("color: var(--text); font-weight: 500; text-align: right")}>{tt("能用 · 要控制得申请")}</span>
            </div>
            <div style={css("display: flex; align-items: baseline; gap: 10px; padding: 7px 0; border-bottom: 1px solid var(--line-soft); font-size: 12.5px")}>
              <span style={css("color: var(--muted); white-space: nowrap")}>{tt("平板 / 手机")}</span>
              <span style={css("flex: 1")}></span>
              <span style={css("color: var(--text); font-weight: 500; text-align: right")}>{tt("只能看")}</span>
            </div>
            <div style={css("font-size: 12px; color: var(--text-2); margin: 16px 0 2px")}>{tt("登录")}</div>
            <div style={css("display: flex; align-items: baseline; gap: 10px; padding: 7px 0; border-bottom: 1px solid var(--line-soft); font-size: 12.5px")}>
              <span style={css("color: var(--muted); white-space: nowrap")}>{tt("方式")}</span>
              <span style={css("flex: 1")}></span>
              <span style={css("color: var(--text); font-weight: 500; text-align: right")}>{tt("工号 + 密码 · 现场可刷工牌")}</span>
            </div>
            <div style={css("display: flex; align-items: baseline; gap: 10px; padding: 7px 0; border-bottom: 1px solid var(--line-soft); font-size: 12.5px")}>
              <span style={css("color: var(--muted); white-space: nowrap")}>{tt("签名密码")}</span>
              <span style={css("flex: 1")}></span>
              <span style={css("color: var(--text); font-weight: 500; text-align: right")}>{tt("已设 · 90 天换一次")}</span>
            </div>
            <div style={css("display: flex; align-items: baseline; gap: 10px; padding: 7px 0; border-bottom: 1px solid var(--line-soft); font-size: 12.5px")}>
              <span style={css("color: var(--muted); white-space: nowrap")}>{tt("上次登录")}</span>
              <span style={css("flex: 1")}></span>
              <span style={css("color: var(--text); font-weight: 500; text-align: right")}>
                <span className="mono">{tt("今天 12:41")}</span>
                {" "}{tt("· 办公室电脑")}
              </span>
            </div>
            <span style={css("flex: 1")}></span>
            <div style={css("display: flex; align-items: center; gap: 12px; padding-top: 10px; border-top: 1px solid var(--line-soft); font-size: 12.5px")}>
              <button type="button" className="link" style={css("color: var(--text)")}>
                <span className="ms" aria-hidden="true" style={css("font-size: 15px;")}>{"history"}</span>
                {tt("她做过什么")}
              </button>
              <button type="button" className="link" style={css("color: var(--text)")}>
                <span className="ms" aria-hidden="true" style={css("font-size: 15px;")}>{"lock_reset"}</span>
                {tt("重设密码")}
              </button>
              <span style={css("flex: 1")}></span>
              <button type="button" className="link" style={css("color: var(--red)")}>
                <span className="ms" aria-hidden="true" style={css("font-size: 15px;")}>{"person_off"}</span>
                {tt("停用")}
              </button>
            </div>
          </section>
          <section className="card" style={css("flex: 1; min-width: 0; display: flex; flex-direction: column; min-height: 0")}>
            <div style={css("display: flex; align-items: baseline; gap: 10px; margin-bottom: 6px")}>
              <h3 style={css("margin: 0")}>{tt("每种角色能做什么")}</h3>
              <span className="muted" style={css("font-size: 12px")}>{tt("改这张表要管理员签名")}</span>
              <span style={css("flex: 1")}></span>
              <button type="button" className="link" style={css("color: var(--text); font-size: 12.5px")}>
                <span className="ms" aria-hidden="true" style={css("font-size: 15px;")}>{"edit"}</span>
                {tt("改")}
              </button>
            </div>
            <div style={css("display: grid; grid-template-columns: minmax(0, 1fr) repeat(4, 96px); align-items: stretch; height: 40px; border-bottom: 1px solid var(--line)")}>
              <span></span>
              <span style={css("display: flex; align-items: center; justify-content: center; font-size: 12.5px; font-weight: 500; color: var(--muted);")}>{tt("只能看")}</span>
              <span style={css("display: flex; align-items: center; justify-content: center; font-size: 12.5px; font-weight: 500; color: var(--muted);")}>{tt("操作员")}</span>
              <span style={css("display: flex; align-items: center; justify-content: center; font-size: 12.5px; font-weight: 700; background: #F2F3F6; border-radius: 10px 10px 0 0; color: var(--text);")}>{tt("工艺员")}</span>
              <span style={css("display: flex; align-items: center; justify-content: center; font-size: 12.5px; font-weight: 500; color: var(--muted);")}>{tt("管理员")}</span>
            </div>
            <div style={css("display: grid; grid-template-columns: minmax(0, 1fr) repeat(4, 96px); height: 24px; align-items: end")}>
              <span style={css("font-size: 11.5px; color: var(--muted); padding-bottom: 4px")}>{tt("运行")}</span>
              <span style={css("")}></span>
              <span style={css("")}></span>
              <span style={css("background: #F2F3F6; height: 100%;")}></span>
              <span style={css("")}></span>
            </div>
            <div style={css("display: grid; grid-template-columns: minmax(0, 1fr) repeat(4, 96px); height: 28px; border-bottom: 1px solid var(--line-soft); font-size: 12.5px")}>
              <span style={css("display: flex; align-items: center")}>{tt("开启、暂停、接着跑")}</span>
              <span style={css("display: flex; justify-content: center; align-items: center; height: 100%; ")}><span style={css("color: #C9CDD3")}>{"—"}</span></span>
              <span style={css("display: flex; justify-content: center; align-items: center; height: 100%; ")}>
                <span style={css("display: inline-flex; align-items: center; gap: 3px; font-size: 11.5px; color: #4B5160")}>
                  <span className="ms" aria-hidden="true" style={css("font-size: 15px;")}>{"location_on"}</span>
                  {tt("现场")}
                </span>
              </span>
              <span style={css("display: flex; justify-content: center; align-items: center; height: 100%; background: #F2F3F6;")}>
                <span style={css("display: inline-flex; align-items: center; gap: 3px; font-size: 11.5px; color: #16181D")}>
                  <span className="ms" aria-hidden="true" style={css("font-size: 15px;")}>{"location_on"}</span>
                  {tt("现场")}
                </span>
              </span>
              <span style={css("display: flex; justify-content: center; align-items: center; height: 100%; ")}>
                <span style={css("display: inline-flex; align-items: center; gap: 3px; font-size: 11.5px; color: #4B5160")}>
                  <span className="ms" aria-hidden="true" style={css("font-size: 15px;")}>{"location_on"}</span>
                  {tt("现场")}
                </span>
              </span>
            </div>
            <div style={css("display: grid; grid-template-columns: minmax(0, 1fr) repeat(4, 96px); height: 28px; border-bottom: 1px solid var(--line-soft); font-size: 12.5px")}>
              <span style={css("display: flex; align-items: center")}>{tt("停止整个流程")}</span>
              <span style={css("display: flex; justify-content: center; align-items: center; height: 100%; ")}><span style={css("color: #C9CDD3")}>{"—"}</span></span>
              <span style={css("display: flex; justify-content: center; align-items: center; height: 100%; ")}>
                <span style={css("display: inline-flex; align-items: center; gap: 3px; font-size: 11.5px; color: #4B5160")}>
                  <span className="ms" aria-hidden="true" style={css("font-size: 15px;")}>{"draw"}</span>
                  {tt("签名")}
                </span>
              </span>
              <span style={css("display: flex; justify-content: center; align-items: center; height: 100%; background: #F2F3F6;")}>
                <span style={css("display: inline-flex; align-items: center; gap: 3px; font-size: 11.5px; color: #16181D")}>
                  <span className="ms" aria-hidden="true" style={css("font-size: 15px;")}>{"draw"}</span>
                  {tt("签名")}
                </span>
              </span>
              <span style={css("display: flex; justify-content: center; align-items: center; height: 100%; ")}>
                <span style={css("display: inline-flex; align-items: center; gap: 3px; font-size: 11.5px; color: #4B5160")}>
                  <span className="ms" aria-hidden="true" style={css("font-size: 15px;")}>{"draw"}</span>
                  {tt("签名")}
                </span>
              </span>
            </div>
            <div style={css("display: grid; grid-template-columns: minmax(0, 1fr) repeat(4, 96px); height: 28px; border-bottom: 1px solid var(--line-soft); font-size: 12.5px")}>
              <span style={css("display: flex; align-items: center")}>{tt("跳过一步")}</span>
              <span style={css("display: flex; justify-content: center; align-items: center; height: 100%; ")}><span style={css("color: #C9CDD3")}>{"—"}</span></span>
              <span style={css("display: flex; justify-content: center; align-items: center; height: 100%; ")}><span style={css("color: #C9CDD3")}>{"—"}</span></span>
              <span style={css("display: flex; justify-content: center; align-items: center; height: 100%; background: #F2F3F6;")}>
                <span style={css("display: inline-flex; align-items: center; gap: 3px; font-size: 11.5px; color: #16181D")}>
                  <span className="ms" aria-hidden="true" style={css("font-size: 15px;")}>{"draw"}</span>
                  {tt("签名")}
                </span>
              </span>
              <span style={css("display: flex; justify-content: center; align-items: center; height: 100%; ")}>
                <span style={css("display: inline-flex; align-items: center; gap: 3px; font-size: 11.5px; color: #4B5160")}>
                  <span className="ms" aria-hidden="true" style={css("font-size: 15px;")}>{"draw"}</span>
                  {tt("签名")}
                </span>
              </span>
            </div>
            <div style={css("display: grid; grid-template-columns: minmax(0, 1fr) repeat(4, 96px); height: 28px; border-bottom: 1px solid var(--line-soft); font-size: 12.5px")}>
              <span style={css("display: flex; align-items: center")}>{tt("同意别人远程控制")}</span>
              <span style={css("display: flex; justify-content: center; align-items: center; height: 100%; ")}><span style={css("color: #C9CDD3")}>{"—"}</span></span>
              <span style={css("display: flex; justify-content: center; align-items: center; height: 100%; ")}>
                <span className="ms" aria-hidden="true" style={css("font-size: 18px; color: #4B5160;")}>{"check"}</span>
              </span>
              <span style={css("display: flex; justify-content: center; align-items: center; height: 100%; background: #F2F3F6;")}>
                <span className="ms" aria-hidden="true" style={css("font-size: 18px; color: #16181D;")}>{"check"}</span>
              </span>
              <span style={css("display: flex; justify-content: center; align-items: center; height: 100%; ")}>
                <span className="ms" aria-hidden="true" style={css("font-size: 18px; color: #4B5160;")}>{"check"}</span>
              </span>
            </div>
            <div style={css("display: grid; grid-template-columns: minmax(0, 1fr) repeat(4, 96px); height: 24px; align-items: end")}>
              <span style={css("font-size: 11.5px; color: var(--muted); padding-bottom: 4px")}>{tt("设计")}</span>
              <span style={css("")}></span>
              <span style={css("")}></span>
              <span style={css("background: #F2F3F6; height: 100%;")}></span>
              <span style={css("")}></span>
            </div>
            <div style={css("display: grid; grid-template-columns: minmax(0, 1fr) repeat(4, 96px); height: 28px; border-bottom: 1px solid var(--line-soft); font-size: 12.5px")}>
              <span style={css("display: flex; align-items: center")}>{tt("改工艺画布、改流程")}</span>
              <span style={css("display: flex; justify-content: center; align-items: center; height: 100%; ")}><span style={css("color: #C9CDD3")}>{"—"}</span></span>
              <span style={css("display: flex; justify-content: center; align-items: center; height: 100%; ")}><span style={css("color: #C9CDD3")}>{"—"}</span></span>
              <span style={css("display: flex; justify-content: center; align-items: center; height: 100%; background: #F2F3F6;")}>
                <span className="ms" aria-hidden="true" style={css("font-size: 18px; color: #16181D;")}>{"check"}</span>
              </span>
              <span style={css("display: flex; justify-content: center; align-items: center; height: 100%; ")}>
                <span className="ms" aria-hidden="true" style={css("font-size: 18px; color: #4B5160;")}>{"check"}</span>
              </span>
            </div>
            <div style={css("display: grid; grid-template-columns: minmax(0, 1fr) repeat(4, 96px); height: 28px; border-bottom: 1px solid var(--line-soft); font-size: 12.5px")}>
              <span style={css("display: flex; align-items: center")}>{tt("发布新版本流程")}</span>
              <span style={css("display: flex; justify-content: center; align-items: center; height: 100%; ")}><span style={css("color: #C9CDD3")}>{"—"}</span></span>
              <span style={css("display: flex; justify-content: center; align-items: center; height: 100%; ")}><span style={css("color: #C9CDD3")}>{"—"}</span></span>
              <span style={css("display: flex; justify-content: center; align-items: center; height: 100%; background: #F2F3F6;")}>
                <span style={css("display: inline-flex; align-items: center; gap: 3px; font-size: 11.5px; color: #16181D")}>
                  <span className="ms" aria-hidden="true" style={css("font-size: 15px;")}>{"draw"}</span>
                  {tt("签名")}
                </span>
              </span>
              <span style={css("display: flex; justify-content: center; align-items: center; height: 100%; ")}>
                <span style={css("display: inline-flex; align-items: center; gap: 3px; font-size: 11.5px; color: #4B5160")}>
                  <span className="ms" aria-hidden="true" style={css("font-size: 15px;")}>{"draw"}</span>
                  {tt("签名")}
                </span>
              </span>
            </div>
            <div style={css("display: grid; grid-template-columns: minmax(0, 1fr) repeat(4, 96px); height: 24px; align-items: end")}>
              <span style={css("font-size: 11.5px; color: var(--muted); padding-bottom: 4px")}>{tt("设备")}</span>
              <span style={css("")}></span>
              <span style={css("")}></span>
              <span style={css("background: #F2F3F6; height: 100%;")}></span>
              <span style={css("")}></span>
            </div>
            <div style={css("display: grid; grid-template-columns: minmax(0, 1fr) repeat(4, 96px); height: 28px; border-bottom: 1px solid var(--line-soft); font-size: 12.5px")}>
              <span style={css("display: flex; align-items: center")}>{tt("调试、手动发命令")}</span>
              <span style={css("display: flex; justify-content: center; align-items: center; height: 100%; ")}><span style={css("color: #C9CDD3")}>{"—"}</span></span>
              <span style={css("display: flex; justify-content: center; align-items: center; height: 100%; ")}>
                <span style={css("display: inline-flex; align-items: center; gap: 3px; font-size: 11.5px; color: #4B5160")}>
                  <span className="ms" aria-hidden="true" style={css("font-size: 15px;")}>{"location_on"}</span>
                  {tt("现场")}
                </span>
              </span>
              <span style={css("display: flex; justify-content: center; align-items: center; height: 100%; background: #F2F3F6;")}>
                <span style={css("display: inline-flex; align-items: center; gap: 3px; font-size: 11.5px; color: #16181D")}>
                  <span className="ms" aria-hidden="true" style={css("font-size: 15px;")}>{"location_on"}</span>
                  {tt("现场")}
                </span>
              </span>
              <span style={css("display: flex; justify-content: center; align-items: center; height: 100%; ")}>
                <span style={css("display: inline-flex; align-items: center; gap: 3px; font-size: 11.5px; color: #4B5160")}>
                  <span className="ms" aria-hidden="true" style={css("font-size: 15px;")}>{"location_on"}</span>
                  {tt("现场")}
                </span>
              </span>
            </div>
            <div style={css("display: grid; grid-template-columns: minmax(0, 1fr) repeat(4, 96px); height: 28px; border-bottom: 1px solid var(--line-soft); font-size: 12.5px")}>
              <span style={css("display: flex; align-items: center")}>{tt("改连接设置、校准")}</span>
              <span style={css("display: flex; justify-content: center; align-items: center; height: 100%; ")}><span style={css("color: #C9CDD3")}>{"—"}</span></span>
              <span style={css("display: flex; justify-content: center; align-items: center; height: 100%; ")}><span style={css("color: #C9CDD3")}>{"—"}</span></span>
              <span style={css("display: flex; justify-content: center; align-items: center; height: 100%; background: #F2F3F6;")}><span style={css("color: #C9CDD3")}>{"—"}</span></span>
              <span style={css("display: flex; justify-content: center; align-items: center; height: 100%; ")}>
                <span style={css("display: inline-flex; align-items: center; gap: 3px; font-size: 11.5px; color: #4B5160")}>
                  <span className="ms" aria-hidden="true" style={css("font-size: 15px;")}>{"location_on"}</span>
                  {tt("现场")}
                </span>
              </span>
            </div>
            <div style={css("display: grid; grid-template-columns: minmax(0, 1fr) repeat(4, 96px); height: 24px; align-items: end")}>
              <span style={css("font-size: 11.5px; color: var(--muted); padding-bottom: 4px")}>{"DOE"}</span>
              <span style={css("")}></span>
              <span style={css("")}></span>
              <span style={css("background: #F2F3F6; height: 100%;")}></span>
              <span style={css("")}></span>
            </div>
            <div style={css("display: grid; grid-template-columns: minmax(0, 1fr) repeat(4, 96px); height: 28px; border-bottom: 1px solid var(--line-soft); font-size: 12.5px")}>
              <span style={css("display: flex; align-items: center")}>{tt("新建、开始 DOE")}</span>
              <span style={css("display: flex; justify-content: center; align-items: center; height: 100%; ")}><span style={css("color: #C9CDD3")}>{"—"}</span></span>
              <span style={css("display: flex; justify-content: center; align-items: center; height: 100%; ")}><span style={css("color: #C9CDD3")}>{"—"}</span></span>
              <span style={css("display: flex; justify-content: center; align-items: center; height: 100%; background: #F2F3F6;")}>
                <span className="ms" aria-hidden="true" style={css("font-size: 18px; color: #16181D;")}>{"check"}</span>
              </span>
              <span style={css("display: flex; justify-content: center; align-items: center; height: 100%; ")}>
                <span className="ms" aria-hidden="true" style={css("font-size: 18px; color: #4B5160;")}>{"check"}</span>
              </span>
            </div>
            <div style={css("display: grid; grid-template-columns: minmax(0, 1fr) repeat(4, 96px); height: 28px; border-bottom: 1px solid var(--line-soft); font-size: 12.5px")}>
              <span style={css("display: flex; align-items: center")}>{tt("填结果")}</span>
              <span style={css("display: flex; justify-content: center; align-items: center; height: 100%; ")}><span style={css("color: #C9CDD3")}>{"—"}</span></span>
              <span style={css("display: flex; justify-content: center; align-items: center; height: 100%; ")}>
                <span className="ms" aria-hidden="true" style={css("font-size: 18px; color: #4B5160;")}>{"check"}</span>
              </span>
              <span style={css("display: flex; justify-content: center; align-items: center; height: 100%; background: #F2F3F6;")}>
                <span className="ms" aria-hidden="true" style={css("font-size: 18px; color: #16181D;")}>{"check"}</span>
              </span>
              <span style={css("display: flex; justify-content: center; align-items: center; height: 100%; ")}>
                <span className="ms" aria-hidden="true" style={css("font-size: 18px; color: #4B5160;")}>{"check"}</span>
              </span>
            </div>
            <div style={css("display: grid; grid-template-columns: minmax(0, 1fr) repeat(4, 96px); height: 28px; border-bottom: 1px solid var(--line-soft); font-size: 12.5px")}>
              <span style={css("display: flex; align-items: center")}>{tt("把参数写回流程")}</span>
              <span style={css("display: flex; justify-content: center; align-items: center; height: 100%; ")}><span style={css("color: #C9CDD3")}>{"—"}</span></span>
              <span style={css("display: flex; justify-content: center; align-items: center; height: 100%; ")}><span style={css("color: #C9CDD3")}>{"—"}</span></span>
              <span style={css("display: flex; justify-content: center; align-items: center; height: 100%; background: #F2F3F6;")}>
                <span style={css("display: inline-flex; align-items: center; gap: 3px; font-size: 11.5px; color: #16181D")}>
                  <span className="ms" aria-hidden="true" style={css("font-size: 15px;")}>{"draw"}</span>
                  {tt("签名")}
                </span>
              </span>
              <span style={css("display: flex; justify-content: center; align-items: center; height: 100%; ")}>
                <span style={css("display: inline-flex; align-items: center; gap: 3px; font-size: 11.5px; color: #4B5160")}>
                  <span className="ms" aria-hidden="true" style={css("font-size: 15px;")}>{"draw"}</span>
                  {tt("签名")}
                </span>
              </span>
            </div>
            <div style={css("display: grid; grid-template-columns: minmax(0, 1fr) repeat(4, 96px); height: 24px; align-items: end")}>
              <span style={css("font-size: 11.5px; color: var(--muted); padding-bottom: 4px")}>{tt("报警")}</span>
              <span style={css("")}></span>
              <span style={css("")}></span>
              <span style={css("background: #F2F3F6; height: 100%;")}></span>
              <span style={css("")}></span>
            </div>
            <div style={css("display: grid; grid-template-columns: minmax(0, 1fr) repeat(4, 96px); height: 28px; border-bottom: 1px solid var(--line-soft); font-size: 12.5px")}>
              <span style={css("display: flex; align-items: center")}>{tt("确认、消音")}</span>
              <span style={css("display: flex; justify-content: center; align-items: center; height: 100%; ")}><span style={css("color: #C9CDD3")}>{"—"}</span></span>
              <span style={css("display: flex; justify-content: center; align-items: center; height: 100%; ")}>
                <span className="ms" aria-hidden="true" style={css("font-size: 18px; color: #4B5160;")}>{"check"}</span>
              </span>
              <span style={css("display: flex; justify-content: center; align-items: center; height: 100%; background: #F2F3F6;")}>
                <span className="ms" aria-hidden="true" style={css("font-size: 18px; color: #16181D;")}>{"check"}</span>
              </span>
              <span style={css("display: flex; justify-content: center; align-items: center; height: 100%; ")}>
                <span className="ms" aria-hidden="true" style={css("font-size: 18px; color: #4B5160;")}>{"check"}</span>
              </span>
            </div>
            <div style={css("display: grid; grid-template-columns: minmax(0, 1fr) repeat(4, 96px); height: 28px; border-bottom: 1px solid var(--line-soft); font-size: 12.5px")}>
              <span style={css("display: flex; align-items: center")}>{tt("屏蔽")}</span>
              <span style={css("display: flex; justify-content: center; align-items: center; height: 100%; ")}><span style={css("color: #C9CDD3")}>{"—"}</span></span>
              <span style={css("display: flex; justify-content: center; align-items: center; height: 100%; ")}><span style={css("color: #C9CDD3")}>{"—"}</span></span>
              <span style={css("display: flex; justify-content: center; align-items: center; height: 100%; background: #F2F3F6;")}>
                <span className="ms" aria-hidden="true" style={css("font-size: 18px; color: #16181D;")}>{"check"}</span>
              </span>
              <span style={css("display: flex; justify-content: center; align-items: center; height: 100%; ")}>
                <span className="ms" aria-hidden="true" style={css("font-size: 18px; color: #4B5160;")}>{"check"}</span>
              </span>
            </div>
            <div style={css("display: grid; grid-template-columns: minmax(0, 1fr) repeat(4, 96px); height: 28px; border-bottom: 1px solid var(--line-soft); font-size: 12.5px")}>
              <span style={css("display: flex; align-items: center")}>{tt("改报警规则、自动停下的条件")}</span>
              <span style={css("display: flex; justify-content: center; align-items: center; height: 100%; ")}><span style={css("color: #C9CDD3")}>{"—"}</span></span>
              <span style={css("display: flex; justify-content: center; align-items: center; height: 100%; ")}><span style={css("color: #C9CDD3")}>{"—"}</span></span>
              <span style={css("display: flex; justify-content: center; align-items: center; height: 100%; background: #F2F3F6;")}><span style={css("color: #C9CDD3")}>{"—"}</span></span>
              <span style={css("display: flex; justify-content: center; align-items: center; height: 100%; ")}>
                <span style={css("display: inline-flex; align-items: center; gap: 3px; font-size: 11.5px; color: #4B5160")}>
                  <span className="ms" aria-hidden="true" style={css("font-size: 15px;")}>{"draw"}</span>
                  {tt("签名")}
                </span>
              </span>
            </div>
            <div style={css("display: grid; grid-template-columns: minmax(0, 1fr) repeat(4, 96px); height: 24px; align-items: end")}>
              <span style={css("font-size: 11.5px; color: var(--muted); padding-bottom: 4px")}>{tt("系统")}</span>
              <span style={css("")}></span>
              <span style={css("")}></span>
              <span style={css("background: #F2F3F6; height: 100%;")}></span>
              <span style={css("")}></span>
            </div>
            <div style={css("display: grid; grid-template-columns: minmax(0, 1fr) repeat(4, 96px); height: 28px; border-bottom: 1px solid var(--line-soft); font-size: 12.5px")}>
              <span style={css("display: flex; align-items: center")}>{tt("管理用户和角色")}</span>
              <span style={css("display: flex; justify-content: center; align-items: center; height: 100%; ")}><span style={css("color: #C9CDD3")}>{"—"}</span></span>
              <span style={css("display: flex; justify-content: center; align-items: center; height: 100%; ")}><span style={css("color: #C9CDD3")}>{"—"}</span></span>
              <span style={css("display: flex; justify-content: center; align-items: center; height: 100%; background: #F2F3F6;")}><span style={css("color: #C9CDD3")}>{"—"}</span></span>
              <span style={css("display: flex; justify-content: center; align-items: center; height: 100%; ")}>
                <span style={css("display: inline-flex; align-items: center; gap: 3px; font-size: 11.5px; color: #4B5160")}>
                  <span className="ms" aria-hidden="true" style={css("font-size: 15px;")}>{"draw"}</span>
                  {tt("签名")}
                </span>
              </span>
            </div>
            <span style={css("flex: 1")}></span>
            <div style={css("display: flex; align-items: center; gap: 18px; padding-top: 10px; border-top: 1px solid var(--line-soft); font-size: 11.5px; color: var(--muted)")}>
              <span style={css("display: inline-flex; align-items: center; gap: 4px")}>
                <span className="ms" aria-hidden="true" style={css("font-size: 15px; color: #16181D;")}>{"check"}</span>
                {tt("能做")}
              </span>
              <span style={css("display: inline-flex; align-items: center; gap: 4px")}>
                <span className="ms" aria-hidden="true" style={css("font-size: 15px; color: #16181D;")}>{"draw"}</span>
                {tt("签名：做之前再输一次签名密码，记进审计")}
              </span>
              <span style={css("display: inline-flex; align-items: center; gap: 4px")}>
                <span className="ms" aria-hidden="true" style={css("font-size: 15px; color: #16181D;")}>{"location_on"}</span>
                {tt("现场：只能在现场工作站做，远程要先申请控制")}
              </span>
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
      <div style={css("position: absolute; inset: 0; background: rgba(22,24,29,.32); z-index: 20")}></div>
      <div role="dialog" aria-label={tt("加一个人")} style={css("position: absolute; left: 522px; top: 34px; width: 660px; background: #fff; border-radius: 20px; box-shadow: 0 24px 60px -16px rgba(16,24,40,.35); z-index: 21")}>
        <div style={css("display: flex; align-items: flex-start; gap: 14px; padding: 20px 24px 14px; border-bottom: 1px solid var(--line-soft)")}>
          <span style={css("width: 40px; height: 40px; border-radius: 50%; background: var(--track); display: inline-flex; align-items: center; justify-content: center; flex: none")}>
            <span className="ms" aria-hidden="true" style={css("font-size: 22px; color: #16181D;")}>{"person_add"}</span>
          </span>
          <div style={css("flex: 1")}>
            <div style={css("font-size: 18px; font-weight: 600")}>{tt("加一个人")}</div>
            <div style={css("font-size: 12.5px; color: var(--text-2); margin-top: 3px")}>{tt("加完她会出现在列表里，签名密码第一次签名时自己设")}</div>
          </div>
          <button type="button" aria-label={tt("关闭")} style={css("width: 36px; height: 36px; display: inline-flex; align-items: center; justify-content: center; color: var(--slate)")}>
            <span className="ms" aria-hidden="true" style={css("font-size: 22px;")}>{"close"}</span>
          </button>
        </div>
        <div style={css("padding: 0 24px")}>
          <div style={css("display: grid; grid-template-columns: 1fr 1fr; gap: 14px")}>
            <div>
              <div style={css("font-size: 12px; color: var(--text-2); margin: 12px 0 6px")}>
                {tt("姓名")}
                <span style={css("color: var(--faint)")}></span>
              </div>
              <span className="" style={css("display: flex; align-items: center; height: 38px; padding: 0 12px; border-radius: 10px;  box-shadow: inset 0 0 0 1.5px var(--text); font-size: 13px; color: var(--text)")}>{tt("周婷")}</span>
            </div>
            <div>
              <div style={css("font-size: 12px; color: var(--text-2); margin: 12px 0 6px")}>
                {tt("工号")}
                <span style={css("color: var(--faint)")}></span>
              </div>
              <span className="mono" style={css("display: flex; align-items: center; height: 38px; padding: 0 12px; border-radius: 10px;  box-shadow: inset 0 0 0 1px var(--edge); font-size: 13px; color: var(--text)")}>{"HT-0231"}</span>
            </div>
          </div>
          <div style={css("display: grid; grid-template-columns: 1fr 1fr; gap: 14px")}>
            <div>
              <div style={css("font-size: 12px; color: var(--text-2); margin: 12px 0 6px")}>
                {tt("部门")}
                <span style={css("color: var(--faint)")}></span>
              </div>
              <span className="" style={css("display: flex; align-items: center; height: 38px; padding: 0 12px; border-radius: 10px;  box-shadow: inset 0 0 0 1px var(--edge); font-size: 13px; color: var(--text)")}>{tt("工艺部")}</span>
            </div>
            <div>
              <div style={css("font-size: 12px; color: var(--text-2); margin: 12px 0 6px")}>
                {tt("手机")}
                <span style={css("color: var(--faint)")}></span>
              </div>
              <span className="" style={css("display: flex; align-items: center; height: 38px; padding: 0 12px; border-radius: 10px;  box-shadow: inset 0 0 0 1px var(--edge); font-size: 13px; color: var(--faint)")}>{tt("用来收报警电话，选填")}</span>
            </div>
          </div>
          <div style={css("font-size: 12px; color: var(--text-2); margin: 12px 0 6px")}>
            {tt("角色")}
            <span style={css("color: var(--faint)")}></span>
          </div>
          <div className="seg" style={css("display: flex; font-size: 12px")}>
            <button type="button" className="" style={css("flex: 1; ")}>{tt("只能看")}</button>
            <button type="button" className="on" style={css("flex: 1; background: var(--text); color: #fff; box-shadow: none")}>{tt("操作员")}</button>
            <button type="button" className="" style={css("flex: 1; ")}>{tt("工艺员")}</button>
            <button type="button" className="" style={css("flex: 1; ")}>{tt("管理员")}</button>
          </div>
          <div style={css("font-size: 11.5px; color: var(--muted); margin-top: 4px")}>{tt("操作员：能开启、暂停流程，在现场调试设备；不能改流程。")}</div>
          <div style={css("font-size: 12px; color: var(--text-2); margin: 12px 0 6px")}>
            {tt("在哪能用")}
            <span style={css("color: var(--faint)")}></span>
          </div>
          <div>
            <label style={css("display: inline-flex; align-items: center; gap: 8px; margin-right: 22px; font-size: 13px")}>
              <span style={css("width: 18px; height: 18px; border-radius: 5px; background: var(--text); display: inline-flex; align-items: center; justify-content: center")}>
                <span className="ms" aria-hidden="true" style={css("font-size: 14px; color: #fff;")}>{"check"}</span>
              </span>
              {tt("现场工作站")}
            </label>
            <label style={css("display: inline-flex; align-items: center; gap: 8px; margin-right: 22px; font-size: 13px")}>
              <span style={css("width: 18px; height: 18px; border-radius: 5px; background: var(--text); display: inline-flex; align-items: center; justify-content: center")}>
                <span className="ms" aria-hidden="true" style={css("font-size: 14px; color: #fff;")}>{"check"}</span>
              </span>
              {tt("办公室电脑")}
            </label>
            <label style={css("display: inline-flex; align-items: center; gap: 8px; margin-right: 22px; font-size: 13px")}>
              <span style={css("width: 18px; height: 18px; border-radius: 5px; box-shadow: inset 0 0 0 1.5px #BFC4CC")}></span>
              {tt("平板 / 手机（只能看）")}
            </label>
          </div>
          <div style={css("font-size: 12px; color: var(--text-2); margin: 12px 0 6px")}>
            {tt("第一次登录")}
            <span style={css("color: var(--faint)")}></span>
          </div>
          <div style={css("display: flex; align-items: center; gap: 12px; padding: 12px 14px; border-radius: 12px; box-shadow: inset 0 0 0 1px var(--line)")}>
            <span className="ms line" aria-hidden="true" style={css("font-size: 20px; color: var(--slate);")}>{"key"}</span>
            <div style={css("flex: 1; font-size: 12.5px")}>
              <div>
                {tt("生成一次性密码")}{" "}
                <span className="mono" style={css("font-weight: 600")}>{"K7-pq29-xa"}</span>
              </div>
              <div style={css("font-size: 11.5px; color: var(--muted)")}>{tt("只显示这一次 · 第一次登录必须改 · 24 h 内不用就失效")}</div>
            </div>
            <button type="button" className="link" style={css("font-size: 12px; color: var(--text)")}>
              <span className="ms" aria-hidden="true" style={css("font-size: 15px;")}>{"content_copy"}</span>
              {tt("复制")}
            </button>
          </div>
          <div style={css("display: flex; align-items: center; gap: 12px; margin-top: 8px; padding: 12px 14px; border-radius: 12px; box-shadow: inset 0 0 0 1px var(--line)")}>
            <span className="ms line" aria-hidden="true" style={css("font-size: 20px; color: var(--slate);")}>{"badge"}</span>
            <div style={css("flex: 1; font-size: 12.5px")}>
              <div>{tt("绑定工牌")}</div>
              <div style={css("font-size: 11.5px; color: var(--muted)")}>{tt("现在在读卡器上刷一下她的工牌，或者以后再绑")}</div>
            </div>
            <span style={css("display: inline-flex; align-items: center; gap: 6px; font-size: 12px; color: var(--muted)")}>
              <span className="blink" style={css("width: 8px; height: 8px; border-radius: 50%; background: #1D9E75; display: inline-block; flex: none")}></span>
              {tt("等刷卡…")}
            </span>
          </div>
          <div style={css("font-size: 12px; color: var(--text-2); margin: 12px 0 6px")}>
            {tt("你的签名")}
            <span style={css("color: var(--faint)")}>{" "}{tt("· 加人要管理员签名")}</span>
          </div>
          <div style={css("display: grid; grid-template-columns: 1fr 1fr; gap: 10px; align-items: center; margin-top: 6px")}>
            <div style={css("display: flex; align-items: center; gap: 10px; height: 40px; padding: 0 12px; border-radius: 10px; background: #F7F8FA; font-size: 13px")}>
              <span style={css("width: 26px; height: 26px; border-radius: 50%; background: #fff; display: inline-flex; align-items: center; justify-content: center; font-weight: 600; font-size: 12px")}>{tt("张")}</span>
              {tt("张伟")}
              <span style={css("margin-left: auto; font-size: 11.5px; color: var(--muted)")}>{tt("管理员")}</span>
            </div>
            <div style={css("display: flex; align-items: center; height: 40px; padding: 0 12px; border-radius: 10px; box-shadow: inset 0 0 0 1px var(--edge); font-size: 12.5px; letter-spacing: 0px; color: var(--faint)")}>
              {tt("签名密码或刷工牌")}
              <span style={css("margin-left: auto; letter-spacing: 0; color: var(--slate)")}>
                <span className="ms line" aria-hidden="true" style={css("font-size: 20px;")}>{"badge"}</span>
              </span>
            </div>
          </div>
        </div>
        <div style={css("margin: 16px 24px 0; padding: 10px 14px; border-radius: 12px; background: #F7F8FA; font-size: 12px; color: var(--text-2); line-height: 1.6")}>{tt("会记进审计：张伟 · 加了 周婷（操作员）· 现场工作站和办公室电脑能用。")}</div>
        <div style={css("display: flex; align-items: center; gap: 12px; padding: 16px 24px 20px")}>
          <span style={css("flex: 1")}></span>
          <button type="button" className="btn line">{tt("取消")}</button>
          <button type="button" className="btn primary" style={css("background: var(--text)")}>
            <span className="ms" aria-hidden="true" style={css("font-size: 18px;")}>{"draw"}</span>
            {tt("签名并加上")}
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
