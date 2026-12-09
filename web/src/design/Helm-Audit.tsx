// @ts-nocheck
// 由 tools/dc2tsx.py 从设计稿画板「Helm-Audit.dc.html」生成，之后可手改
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
            <div style={css("font-size: 20px; font-weight: 600")}>{tt("审计记录")}</div>
          </div>
          <span className="muted" style={css("font-size: 12px; margin-left: 8px")}>{tt("谁、什么时候、在哪、做了什么、为什么 · 只能看")}</span>
          <span style={css("flex: 1")}></span>
          <span style={css("display: inline-flex; align-items: center; gap: 6px; font-size: 12.5px; color: var(--text-2)")}>
            <span className="ms" aria-hidden="true" style={css("font-size: 16px; color: #1D9E75;")}>{"verified"}</span>
            {tt("全部记录校验通过 · 今天 06:00 查过")}
          </span>
          <button type="button" className="btn line">
            <span className="ms" aria-hidden="true" style={css("font-size: 18px;")}>{"download"}</span>
            {tt("导出（带校验）")}
          </button>
        </section>
        <div className="row" style={css("flex: 1 1 auto; min-height: 0; align-items: stretch")}>
          <section className="card" style={css("flex: 1; min-width: 0; display: flex; flex-direction: column; min-height: 0")}>
            <div style={css("display: flex; align-items: center; gap: 18px; padding: 2px 4px 8px; font-size: 12.5px")}>
              <button type="button" style={css("display: inline-flex; align-items: center; gap: 2px; color: var(--text); font-weight: 600")}>
                {tt("今天")}
                <span className="ms" aria-hidden="true" style={css("font-size: 18px; color: var(--muted);")}>{"arrow_drop_down"}</span>
              </button>
              <button type="button" style={css("display: inline-flex; align-items: center; gap: 2px; color: var(--muted); font-weight: 400")}>
                {tt("所有人")}
                <span className="ms" aria-hidden="true" style={css("font-size: 18px; color: var(--muted);")}>{"arrow_drop_down"}</span>
              </button>
              <button type="button" style={css("display: inline-flex; align-items: center; gap: 2px; color: var(--muted); font-weight: 400")}>
                {tt("所有操作")}
                <span className="ms" aria-hidden="true" style={css("font-size: 18px; color: var(--muted);")}>{"arrow_drop_down"}</span>
              </button>
              <button type="button" style={css("display: inline-flex; align-items: center; gap: 2px; color: var(--muted); font-weight: 400")}>
                {tt("所有工作站")}
                <span className="ms" aria-hidden="true" style={css("font-size: 18px; color: var(--muted);")}>{"arrow_drop_down"}</span>
              </button>
              <label style={css("display: inline-flex; align-items: center; gap: 6px; color: var(--muted)")}>
                <span style={css("width: 16px; height: 16px; border-radius: 4px; box-shadow: inset 0 0 0 1.5px #BFC4CC")}></span>
                {tt("只看要签名的")}
              </label>
              <span style={css("flex: 1")}></span>
              <div className="pv" style={css("width: 240px")}>
                <span className="ms line" aria-hidden="true" style={css("font-size: 18px; color: var(--muted);")}>{"search"}</span>
                <input placeholder={tt("搜人、操作、对象")} aria-label={tt("搜审计记录")} style={css("font-family: inherit; font-weight: 400")} />
              </div>
            </div>
            <div style={css("display: grid; grid-template-columns: 78px 64px 96px 120px minmax(0, 1fr) 96px 64px; gap: 12px; align-items: center; height: 34px; padding: 0 12px; font-size: 11.5px; color: var(--muted); border-bottom: 1px solid var(--line)")}>
              <span>{tt("时间")}</span>
              <span>{tt("谁")}</span>
              <span>{tt("在哪")}</span>
              <span>{tt("做了什么")}</span>
              <span>{tt("对象 · 原因")}</span>
              <span>{tt("改了什么")}</span>
              <span>{tt("签名")}</span>
            </div>
            <div style={css("display: grid; grid-template-columns: 78px 64px 96px 120px minmax(0, 1fr) 96px 64px; gap: 12px; align-items: center; min-height: 48px; padding: 4px 12px; font-size: 12.5px; background: #F2F3F6; border-radius: 10px;")}>
              <span className="mono" style={css("color: var(--muted); font-size: 12px")}>{"14:43:31"}</span>
              <span style={css("color: var(--text)")}>{tt("张伟")}</span>
              <span style={css("color: var(--muted); font-size: 12px")}>{tt("现场工作站")}</span>
              <span style={css("font-weight: 600; color: var(--text)")}>{tt("停止整个流程")}</span>
              <div style={css("min-width: 0")}>
                <div style={css("white-space: nowrap; overflow: hidden; text-overflow: ellipsis")}>{tt("升温后连续反应 · RUN-0004")}</div>
                <div style={css("font-size: 11.5px; color: var(--muted); white-space: nowrap; overflow: hidden; text-overflow: ellipsis")}>{tt("T1 第二次超过 80 ℃，先停下查背压阀")}</div>
              </div>
              <span className="mono" style={css("font-size: 12px")}></span>
              <span style={css("display: inline-flex; align-items: center; gap: 3px; font-size: 12px")}>
                <span className="ms" aria-hidden="true" style={css("font-size: 14px; color: #16181D;")}>{"draw"}</span>
                {tt("执行")}
              </span>
            </div>
            <div style={css("display: grid; grid-template-columns: 78px 64px 96px 120px minmax(0, 1fr) 96px 64px; gap: 12px; align-items: center; min-height: 48px; padding: 4px 12px; font-size: 12.5px; border-bottom: 1px solid var(--line-soft);")}>
              <span className="mono" style={css("color: var(--muted); font-size: 12px")}>{"14:41:55"}</span>
              <span style={css("color: var(--text)")}>{tt("赵敏")}</span>
              <span style={css("color: var(--muted); font-size: 12px")}>{tt("现场工作站")}</span>
              <span style={css("font-weight: 600; color: var(--text)")}>{tt("确认报警")}</span>
              <div style={css("min-width: 0")}>
                <div style={css("white-space: nowrap; overflow: hidden; text-overflow: ellipsis")}>{tt("碳化硅 T1 超上限")}</div>
              </div>
              <span className="mono" style={css("font-size: 12px")}></span>
              <span style={css("color: #C9CDD3")}>{"—"}</span>
            </div>
            <div style={css("display: grid; grid-template-columns: 78px 64px 96px 120px minmax(0, 1fr) 96px 64px; gap: 12px; align-items: center; min-height: 48px; padding: 4px 12px; font-size: 12.5px; border-bottom: 1px solid var(--line-soft);")}>
              <span className="mono" style={css("color: var(--muted); font-size: 12px")}>{"14:22:10"}</span>
              <span style={css("color: var(--text)")}>{tt("李娜")}</span>
              <span style={css("color: var(--muted); font-size: 12px")}>{tt("办公室电脑")}</span>
              <span style={css("font-weight: 600; color: var(--text)")}>{tt("申请控制")}</span>
              <div style={css("min-width: 0")}>
                <div style={css("white-space: nowrap; overflow: hidden; text-overflow: ellipsis")}>{tt("升温后连续反应")}</div>
                <div style={css("font-size: 11.5px; color: #C42626; white-space: nowrap; overflow: hidden; text-overflow: ellipsis")}>{tt("张伟没同意：第 3 遍我在现场看着")}</div>
              </div>
              <span className="mono" style={css("font-size: 12px")}>{"30 min"}</span>
              <span style={css("color: #C9CDD3")}>{"—"}</span>
            </div>
            <div style={css("display: grid; grid-template-columns: 78px 64px 96px 120px minmax(0, 1fr) 96px 64px; gap: 12px; align-items: center; min-height: 48px; padding: 4px 12px; font-size: 12.5px; border-bottom: 1px solid var(--line-soft);")}>
              <span className="mono" style={css("color: var(--muted); font-size: 12px")}>{"13:40:12"}</span>
              <span style={css("color: var(--text)")}>{tt("李娜")}</span>
              <span style={css("color: var(--muted); font-size: 12px")}>{tt("现场工作站")}</span>
              <span style={css("font-weight: 600; color: var(--text)")}>{tt("屏蔽报警")}</span>
              <div style={css("min-width: 0")}>
                <div style={css("white-space: nowrap; overflow: hidden; text-overflow: ellipsis")}>{tt("八通道蠕动泵 3 号通道堵转")}</div>
                <div style={css("font-size: 11.5px; color: var(--muted); white-space: nowrap; overflow: hidden; text-overflow: ellipsis")}>{tt("这路今天不用")}</div>
              </div>
              <span className="mono" style={css("font-size: 12px")}>{tt("到 16:00")}</span>
              <span style={css("color: #C9CDD3")}>{"—"}</span>
            </div>
            <div style={css("display: grid; grid-template-columns: 78px 64px 96px 120px minmax(0, 1fr) 96px 64px; gap: 12px; align-items: center; min-height: 48px; padding: 4px 12px; font-size: 12.5px; border-bottom: 1px solid var(--line-soft);")}>
              <span className="mono" style={css("color: var(--muted); font-size: 12px")}>{"11:21:30"}</span>
              <span style={css("color: var(--text)")}>{tt("王磊")}</span>
              <span style={css("color: var(--muted); font-size: 12px")}>{tt("现场工作站")}</span>
              <span style={css("font-weight: 600; color: var(--text)")}>{tt("审核报警规则")}</span>
              <div style={css("min-width: 0")}>
                <div style={css("white-space: nowrap; overflow: hidden; text-overflow: ellipsis")}>{tt("碳化硅 T1 上限")}</div>
              </div>
              <span className="mono" style={css("font-size: 12px")}></span>
              <span style={css("display: inline-flex; align-items: center; gap: 3px; font-size: 12px")}>
                <span className="ms" aria-hidden="true" style={css("font-size: 14px; color: #16181D;")}>{"draw"}</span>
                {tt("审核")}
              </span>
            </div>
            <div style={css("display: grid; grid-template-columns: 78px 64px 96px 120px minmax(0, 1fr) 96px 64px; gap: 12px; align-items: center; min-height: 48px; padding: 4px 12px; font-size: 12.5px; border-bottom: 1px solid var(--line-soft);")}>
              <span className="mono" style={css("color: var(--muted); font-size: 12px")}>{"11:20:44"}</span>
              <span style={css("color: var(--text)")}>{tt("张伟")}</span>
              <span style={css("color: var(--muted); font-size: 12px")}>{tt("现场工作站")}</span>
              <span style={css("font-weight: 600; color: var(--text)")}>{tt("改报警规则")}</span>
              <div style={css("min-width: 0")}>
                <div style={css("white-space: nowrap; overflow: hidden; text-overflow: ellipsis")}>{tt("碳化硅 T1 上限")}</div>
                <div style={css("font-size: 11.5px; color: var(--muted); white-space: nowrap; overflow: hidden; text-overflow: ellipsis")}>{tt("这批原料对温度更敏感")}</div>
              </div>
              <span className="mono" style={css("font-size: 12px")}>{"85 → 80 ℃"}</span>
              <span style={css("display: inline-flex; align-items: center; gap: 3px; font-size: 12px")}>
                <span className="ms" aria-hidden="true" style={css("font-size: 14px; color: #16181D;")}>{"draw"}</span>
                {tt("执行")}
              </span>
            </div>
            <div style={css("display: grid; grid-template-columns: 78px 64px 96px 120px minmax(0, 1fr) 96px 64px; gap: 12px; align-items: center; min-height: 48px; padding: 4px 12px; font-size: 12.5px; border-bottom: 1px solid var(--line-soft);")}>
              <span className="mono" style={css("color: var(--muted); font-size: 12px")}>{"10:06:02"}</span>
              <span style={css("color: var(--text)")}>{tt("张伟")}</span>
              <span style={css("color: var(--muted); font-size: 12px")}>{tt("现场工作站")}</span>
              <span style={css("font-weight: 600; color: var(--text)")}>{tt("批准发布流程")}</span>
              <div style={css("min-width: 0")}>
                <div style={css("white-space: nowrap; overflow: hidden; text-overflow: ellipsis")}>{tt("升温后连续反应")}</div>
              </div>
              <span className="mono" style={css("font-size: 12px")}></span>
              <span style={css("display: inline-flex; align-items: center; gap: 3px; font-size: 12px")}>
                <span className="ms" aria-hidden="true" style={css("font-size: 14px; color: #16181D;")}>{"draw"}</span>
                {tt("批准")}
              </span>
            </div>
            <div style={css("display: grid; grid-template-columns: 78px 64px 96px 120px minmax(0, 1fr) 96px 64px; gap: 12px; align-items: center; min-height: 48px; padding: 4px 12px; font-size: 12.5px; border-bottom: 1px solid var(--line-soft);")}>
              <span className="mono" style={css("color: var(--muted); font-size: 12px")}>{"10:05:18"}</span>
              <span style={css("color: var(--text)")}>{tt("李娜")}</span>
              <span style={css("color: var(--muted); font-size: 12px")}>{tt("办公室电脑")}</span>
              <span style={css("font-weight: 600; color: var(--text)")}>{tt("发布新版本流程")}</span>
              <div style={css("min-width: 0")}>
                <div style={css("white-space: nowrap; overflow: hidden; text-overflow: ellipsis")}>{tt("升温后连续反应")}</div>
                <div style={css("font-size: 11.5px; color: var(--muted); white-space: nowrap; overflow: hidden; text-overflow: ellipsis")}>{tt("加了「每遍之间等 5 min」")}</div>
              </div>
              <span className="mono" style={css("font-size: 12px")}>{"v7 → v8"}</span>
              <span style={css("display: inline-flex; align-items: center; gap: 3px; font-size: 12px")}>
                <span className="ms" aria-hidden="true" style={css("font-size: 14px; color: #16181D;")}>{"draw"}</span>
                {tt("执行")}
              </span>
            </div>
            <div style={css("display: grid; grid-template-columns: 78px 64px 96px 120px minmax(0, 1fr) 96px 64px; gap: 12px; align-items: center; min-height: 48px; padding: 4px 12px; font-size: 12.5px; border-bottom: 1px solid var(--line-soft);")}>
              <span className="mono" style={css("color: var(--muted); font-size: 12px")}>{"09:12:40"}</span>
              <span style={css("color: var(--muted)")}>{tt("系统")}</span>
              <span style={css("color: var(--muted); font-size: 12px")}>{"—"}</span>
              <span style={css("font-weight: 600; color: var(--text)")}>{tt("自动暂停")}</span>
              <div style={css("min-width: 0")}>
                <div style={css("white-space: nowrap; overflow: hidden; text-overflow: ellipsis")}>{tt("升温后连续反应")}</div>
                <div style={css("font-size: 11.5px; color: var(--muted); white-space: nowrap; overflow: hidden; text-overflow: ellipsis")}>{tt("碳化硅断了 10 s 以上")}</div>
              </div>
              <span className="mono" style={css("font-size: 12px")}></span>
              <span style={css("color: #C9CDD3")}>{"—"}</span>
            </div>
            <div style={css("display: grid; grid-template-columns: 78px 64px 96px 120px minmax(0, 1fr) 96px 64px; gap: 12px; align-items: center; min-height: 48px; padding: 4px 12px; font-size: 12.5px; border-bottom: 1px solid var(--line-soft);")}>
              <span className="mono" style={css("color: var(--muted); font-size: 12px")}>{"08:30:02"}</span>
              <span style={css("color: var(--text)")}>{tt("张伟")}</span>
              <span style={css("color: var(--muted); font-size: 12px")}>{tt("现场工作站")}</span>
              <span style={css("font-weight: 600; color: var(--text)")}>{tt("开始流程")}</span>
              <div style={css("min-width: 0")}>
                <div style={css("white-space: nowrap; overflow: hidden; text-overflow: ellipsis")}>{tt("升温后连续反应 · DOE 第二轮 第 1 次")}</div>
              </div>
              <span className="mono" style={css("font-size: 12px")}></span>
              <span style={css("color: #C9CDD3")}>{"—"}</span>
            </div>
            <div style={css("display: grid; grid-template-columns: 78px 64px 96px 120px minmax(0, 1fr) 96px 64px; gap: 12px; align-items: center; min-height: 48px; padding: 4px 12px; font-size: 12.5px; border-bottom: 1px solid var(--line-soft);")}>
              <span className="mono" style={css("color: var(--muted); font-size: 12px")}>{"08:02:15"}</span>
              <span style={css("color: var(--text)")}>{tt("刘洋")}</span>
              <span style={css("color: var(--muted); font-size: 12px")}>{tt("现场工作站")}</span>
              <span style={css("font-weight: 600; color: #C42626")}>{tt("登录失败 × 3")}</span>
              <div style={css("min-width: 0")}>
                <div style={css("white-space: nowrap; overflow: hidden; text-overflow: ellipsis")}>{tt("账号已停用")}</div>
                <div style={css("font-size: 11.5px; color: var(--muted); white-space: nowrap; overflow: hidden; text-overflow: ellipsis")}>{tt("已锁 5 min")}</div>
              </div>
              <span className="mono" style={css("font-size: 12px")}></span>
              <span style={css("color: #C9CDD3")}>{"—"}</span>
            </div>
            <span style={css("flex: 1")}></span>
            <div style={css("font-size: 11.5px; color: var(--faint); padding-top: 10px; border-top: 1px solid var(--line-soft)")}>{tt("今天 46 条 · 只显示前 11 条 · 记录只能看、不能改、不能删，连管理员也一样。")}</div>
          </section>
          <section className="card" style={css("width: 400px; flex: none; display: flex; flex-direction: column; min-height: 0")}>
            <div className="muted mono" style={css("font-size: 11px")}>{"AUD-20261209-000046"}</div>
            <div style={css("font-size: 17px; font-weight: 600; margin-top: 2px")}>{tt("张伟 停止整个流程")}</div>
            <div style={css("display: inline-flex; align-items: center; gap: 4px; font-size: 12.5px; margin-top: 4px")}>
              <span className="ms" aria-hidden="true" style={css("font-size: 15px; color: #16181D;")}>{"draw"}</span>
              {tt("签了名 · 意思是「我执行这个操作」")}
            </div>
            <div style={css("margin-top: 12px")}>
              <div style={css("display: flex; align-items: baseline; gap: 10px; padding: 7px 0; border-bottom: 1px solid var(--line-soft); font-size: 12.5px")}>
                <span style={css("color: var(--muted); white-space: nowrap")}>{tt("时间")}</span>
                <span style={css("flex: 1")}></span>
                <span className="mono" style={css("color: var(--text); font-weight: 600; text-align: right")}>{"2026-12-09 14:43:31"}</span>
              </div>
              <div style={css("display: flex; align-items: baseline; gap: 10px; padding: 7px 0; border-bottom: 1px solid var(--line-soft); font-size: 12.5px")}>
                <span style={css("color: var(--muted); white-space: nowrap")}>{tt("谁")}</span>
                <span style={css("flex: 1")}></span>
                <span style={css("color: var(--text); font-weight: 500; text-align: right")}>{tt("张伟 · 管理员 · HT-0108")}</span>
              </div>
              <div style={css("display: flex; align-items: baseline; gap: 10px; padding: 7px 0; border-bottom: 1px solid var(--line-soft); font-size: 12.5px")}>
                <span style={css("color: var(--muted); white-space: nowrap")}>{tt("在哪")}</span>
                <span style={css("flex: 1")}></span>
                <span style={css("color: var(--text); font-weight: 500; text-align: right")}>{tt("现场工作站 · 192.168.1.20")}</span>
              </div>
              <div style={css("display: flex; align-items: baseline; gap: 10px; padding: 7px 0; border-bottom: 1px solid var(--line-soft); font-size: 12.5px")}>
                <span style={css("color: var(--muted); white-space: nowrap")}>{tt("对象")}</span>
                <span style={css("flex: 1")}></span>
                <span style={css("color: var(--text); font-weight: 500; text-align: right")}>{tt("升温后连续反应 · RUN-20261209-0004")}</span>
              </div>
              <div style={css("display: flex; align-items: baseline; gap: 10px; padding: 7px 0; border-bottom: 1px solid var(--line-soft); font-size: 12.5px")}>
                <span style={css("color: var(--muted); white-space: nowrap")}>{tt("当时在")}</span>
                <span style={css("flex: 1")}></span>
                <span style={css("color: var(--text); font-weight: 500; text-align: right")}>{tt("第 8 步 读温度 · 第 2 / 3 遍")}</span>
              </div>
              <div style={css("display: flex; align-items: baseline; gap: 10px; padding: 7px 0; border-bottom: 1px solid var(--line-soft); font-size: 12.5px")}>
                <span style={css("color: var(--muted); white-space: nowrap")}>{tt("设备怎么办")}</span>
                <span style={css("flex: 1")}></span>
                <span style={css("color: var(--text); font-weight: 500; text-align: right")}>{tt("走关机流程")}</span>
              </div>
              <div style={css("display: flex; align-items: baseline; gap: 10px; padding: 7px 0; border-bottom: 1px solid var(--line-soft); font-size: 12.5px")}>
                <span style={css("color: var(--muted); white-space: nowrap")}>{tt("原因")}</span>
                <span style={css("flex: 1")}></span>
                <span style={css("color: var(--text); font-weight: 500; text-align: right")}>{tt("T1 第二次超过 80 ℃，先停下查背压阀")}</span>
              </div>
            </div>
            <div style={css("font-size: 12.5px; font-weight: 600; margin-top: 16px")}>{tt("这条记录没被动过")}</div>
            <div style={css("display: flex; align-items: baseline; gap: 10px; padding: 7px 0; border-bottom: 1px solid var(--line-soft); font-size: 12.5px")}>
              <span style={css("color: var(--muted); white-space: nowrap")}>{tt("校验")}</span>
              <span style={css("flex: 1")}></span>
              <span style={css("color: var(--text); font-weight: 500; text-align: right")}>
                <span style={css("display: inline-flex; align-items: center; gap: 4px")}>
                  <span className="ms" aria-hidden="true" style={css("font-size: 15px; color: #1D9E75;")}>{"verified"}</span>
                  {tt("对得上")}
                </span>
              </span>
            </div>
            <div style={css("display: flex; align-items: baseline; gap: 10px; padding: 7px 0; border-bottom: 1px solid var(--line-soft); font-size: 12.5px")}>
              <span style={css("color: var(--muted); white-space: nowrap")}>{tt("指纹")}</span>
              <span style={css("flex: 1")}></span>
              <span style={css("color: var(--text); font-weight: 500; text-align: right")}>
                <span className="mono" style={css("font-size: 11.5px")}>{"3f9a…c21e"}</span>
              </span>
            </div>
            <div style={css("display: flex; align-items: baseline; gap: 10px; padding: 7px 0; border-bottom: 1px solid var(--line-soft); font-size: 12.5px")}>
              <span style={css("color: var(--muted); white-space: nowrap")}>{tt("接在")}</span>
              <span style={css("flex: 1")}></span>
              <span style={css("color: var(--text); font-weight: 500; text-align: right")}>
                <span className="mono" style={css("font-size: 11.5px")}>{tt("AUD-…000045 后面")}</span>
              </span>
            </div>
            <div style={css("font-size: 11.5px; color: var(--faint); margin-top: 6px; line-height: 1.5")}>{tt("每条记录都带上一条的指纹，中间删一条或改一个字，后面都会对不上。")}</div>
            <span style={css("flex: 1")}></span>
            <div style={css("display: flex; align-items: center; gap: 14px; padding-top: 10px; border-top: 1px solid var(--line-soft); font-size: 12.5px")}>
              <button type="button" className="link" style={css("color: var(--text)")}>
                <span className="ms" aria-hidden="true" style={css("font-size: 15px;")}>{"description"}</span>
                {tt("看这次运行")}
              </button>
              <button type="button" className="link" style={css("color: var(--text)")}>
                <span className="ms" aria-hidden="true" style={css("font-size: 15px;")}>{"person"}</span>
                {tt("张伟今天做的")}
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
