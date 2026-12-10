// @ts-nocheck
// 由 tools/dc2tsx.py 从设计稿画板「Helm-Queue.dc.html」生成，之后可手改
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
          <div className="seg" style={css("font-size: 13px")}>
            <button type="button" className="" style={css("")}>{tt("流程")}</button>
            <button type="button" className="on" style={css("background: var(--text); color: #fff; box-shadow: none")}>{tt("排队")}</button>
          </div>
          <span style={css("width: 1px; height: 28px; background: var(--line)")}></span>
          <div style={css("min-width: 0")}>
            <div className="muted" style={css("font-size: 11px")}>{tt("流程设计 / 排队")}</div>
            <div style={css("display: flex; align-items: baseline; gap: 10px")}>
              <span style={css("font-size: 20px; font-weight: 600")}>{tt("今天的队列")}</span>
              <span style={css("font-size: 13px; color: #1D9E75; font-weight: 600")}>{tt("在跑第 1 / 5 个")}</span>
              <span className="muted" style={css("font-size: 12px")}>{tt("· 无人值守开着")}</span>
            </div>
          </div>
          <span style={css("flex: 1")}></span>
          <div style={css("font-size: 12px; line-height: 1.75; margin-right: 8px")}>
            <div style={css("display: flex; align-items: center; gap: 6px")}>
              <span className="ms line" aria-hidden="true" style={css("font-size: 16px; color: var(--muted);")}>{"flag"}</span>
              <span className="muted">{tt("全部做完约")}</span>
              <b className="mono">{"20:30"}</b>
            </div>
            <div style={css("display: flex; align-items: center; gap: 6px")}>
              <span className="ms line" aria-hidden="true" style={css("font-size: 16px; color: var(--muted);")}>{"person"}</span>
              <span className="muted">{tt("要人的地方")}</span>
              <b>{tt("补 B 液")}</b>
            </div>
          </div>
          <span style={css("width: 1px; height: 28px; background: var(--line); margin: 0 2px")}></span>
          <button type="button" className="orig">
            <span className="od" style={css("background: var(--amber)")}>
              <span className="ms" aria-hidden="true" style={css("font-size: 15px; color: #fff;")}>{"pause"}</span>
            </span>
            {tt("这个做完就暂停队列")}
          </button>
          <button type="button" className="orig">
            <span className="od" style={css("background: var(--red)")}>
              <span className="ms" aria-hidden="true" style={css("font-size: 15px; color: #fff;")}>{"stop"}</span>
            </span>
            {tt("停止")}
          </button>
        </section>
        <div className="row" style={css("flex: 1 1 auto; min-height: 0; align-items: stretch")}>
          <section className="card" style={css("flex: 1; min-width: 0; display: flex; flex-direction: column; min-height: 0")}>
            <div style={css("display: flex; align-items: center; gap: 12px; margin-bottom: 8px")}>
              <h3 style={css("margin: 0")}>{tt("今天的队列")}</h3>
              <span className="muted" style={css("font-size: 12px")}>{tt("5 个 · 一个做完自动接下一个 · 拖 ⋮⋮ 换顺序")}</span>
              <span style={css("flex: 1")}></span>
              <button type="button" className="link" style={css("color: var(--text); font-size: 12.5px")}>
                <span className="ms" aria-hidden="true" style={css("font-size: 15px;")}>{"add"}</span>
                {tt("加流程")}
              </button>
              <button type="button" className="link" style={css("color: var(--text); font-size: 12.5px; margin-left: 12px")}>
                <span className="ms" aria-hidden="true" style={css("font-size: 15px;")}>{"experiment"}</span>
                {tt("从 DOE 加几次")}
              </button>
            </div>
            <div style={css("display: grid; grid-template-columns: 24px 20px 36px minmax(0, 1fr) 150px; gap: 12px; align-items: center; padding: 12px 12px; border-radius: 12px; background: #F2F3F6;")}>
              <span className="mono" style={css("font-size: 12px; color: var(--muted)")}>{"1"}</span>
              <span style={css("display: inline-flex; color: #C9CDD3")}></span>
              <span style={css("width: 36px; height: 36px; border-radius: 50%; background: var(--text); box-shadow: inset 0 0 0 0, 0 0 0 5px rgba(29,158,117,.18); display: inline-flex; align-items: center; justify-content: center; flex: none")}>
                <span className="ms" aria-hidden="true" style={css("font-size: 18px; color: #fff;")}>{"experiment"}</span>
              </span>
              <div style={css("min-width: 0")}>
                <div style={css("font-size: 14px; font-weight: 600")}>{tt("升温后连续反应")}</div>
                <div style={css("font-size: 12px; color: var(--muted)")}>{tt("DOE「最高收率 · 第二轮」第 4 次 · 339 ℃ · 1.540 · 3.85")}</div>
                <div style={css("display: flex; align-items: center; gap: 8px; margin-top: 6px")}>
                  <span style={css("flex: 1; height: 4px; border-radius: 2px; background: #EEF0F3; position: relative")}>
                    <span style={css("position: absolute; left: 0; top: 0; bottom: 0; width: 51%; background: #1D9E75; border-radius: 2px")}></span>
                  </span>
                  <span className="mono" style={css("font-size: 11.5px; color: #1D9E75")}>{"51%"}</span>
                </div>
              </div>
              <div style={css("text-align: right; font-size: 12.5px")}>
                <b className="mono">{"14:02 – 15:22"}</b>
                <div style={css("font-size: 11px; color: var(--muted)")}>{tt("还要约 39 min")}</div>
              </div>
            </div>
            <div style={css("display: flex; align-items: center; gap: 10px; padding: 0 12px 0 66px; height: 26px; font-size: 11.5px; color: var(--faint)")}>
              <span style={css("width: 1px; height: 100%; background: #E2E4E9")}></span>
              {tt("换下一个之前：冲洗管路 5 min · 自动")}
            </div>
            <div style={css("display: grid; grid-template-columns: 24px 20px 36px minmax(0, 1fr) 150px; gap: 12px; align-items: center; padding: 12px 12px; border-radius: 12px; ")}>
              <span className="mono" style={css("font-size: 12px; color: var(--muted)")}>{"2"}</span>
              <span style={css("display: inline-flex; color: #C9CDD3")}>
                <span className="ms" aria-hidden="true" style={css("font-size: 16px;")}>{"drag_indicator"}</span>
              </span>
              <span style={css("width: 36px; height: 36px; border-radius: 50%; background: #fff; box-shadow: inset 0 0 0 1.5px #DADDE3; display: inline-flex; align-items: center; justify-content: center; flex: none")}>
                <span className="ms" aria-hidden="true" style={css("font-size: 18px; color: #16181D;")}>{"experiment"}</span>
              </span>
              <div style={css("min-width: 0")}>
                <div style={css("font-size: 14px; font-weight: 600")}>{tt("升温后连续反应")}</div>
                <div style={css("font-size: 12px; color: var(--muted)")}>{tt("DOE 第二轮 第 5 次 · 参数等第 4 次结果出来再算")}</div>
                <div style={css("font-size: 12px; color: var(--text-2); margin-top: 3px")}>{tt("收率按「出口 HPLC 在线读数」算，夜里不用等人填")}</div>
              </div>
              <div style={css("text-align: right; font-size: 12.5px")}><b className="mono">{tt("约 15:30 – 16:50")}</b></div>
            </div>
            <div style={css("display: flex; align-items: center; gap: 10px; padding: 0 12px 0 66px; height: 26px; font-size: 11.5px; color: var(--faint)")}>
              <span style={css("width: 1px; height: 100%; background: #E2E4E9")}></span>
              {tt("冲洗管路 5 min")}
            </div>
            <div style={css("display: grid; grid-template-columns: 24px 20px 36px minmax(0, 1fr) 150px; gap: 12px; align-items: center; padding: 12px 12px; border-radius: 12px; ")}>
              <span className="mono" style={css("font-size: 12px; color: var(--muted)")}>{"3"}</span>
              <span style={css("display: inline-flex; color: #C9CDD3")}>
                <span className="ms" aria-hidden="true" style={css("font-size: 16px;")}>{"drag_indicator"}</span>
              </span>
              <span style={css("width: 36px; height: 36px; border-radius: 50%; background: #fff; box-shadow: inset 0 0 0 1.5px #DADDE3; display: inline-flex; align-items: center; justify-content: center; flex: none")}>
                <span className="ms" aria-hidden="true" style={css("font-size: 18px; color: #16181D;")}>{"experiment"}</span>
              </span>
              <div style={css("min-width: 0")}>
                <div style={css("font-size: 14px; font-weight: 600")}>{tt("升温后连续反应")}</div>
                <div style={css("font-size: 12px; color: var(--muted)")}>{tt("DOE 第二轮 第 6 次 · 参数等第 5 次结果出来再算")}</div>
              </div>
              <div style={css("text-align: right; font-size: 12.5px")}><b className="mono">{tt("约 16:55 – 18:15")}</b></div>
            </div>
            <div style={css("display: flex; align-items: center; gap: 10px; padding: 0 12px 0 66px; height: 26px; font-size: 11.5px; color: var(--faint)")}>
              <span style={css("width: 1px; height: 100%; background: #E2E4E9")}></span>
              {tt("冲洗管路 5 min")}
            </div>
            <div style={css("display: grid; grid-template-columns: 24px 20px 36px minmax(0, 1fr) 150px; gap: 12px; align-items: center; padding: 12px 12px; border-radius: 12px; ")}>
              <span className="mono" style={css("font-size: 12px; color: var(--muted)")}>{"4"}</span>
              <span style={css("display: inline-flex; color: #C9CDD3")}>
                <span className="ms" aria-hidden="true" style={css("font-size: 16px;")}>{"drag_indicator"}</span>
              </span>
              <span style={css("width: 36px; height: 36px; border-radius: 50%; background: #fff; box-shadow: inset 0 0 0 1.5px #DADDE3; display: inline-flex; align-items: center; justify-content: center; flex: none")}>
                <span className="ms" aria-hidden="true" style={css("font-size: 18px; color: #16181D;")}>{"schema"}</span>
              </span>
              <div style={css("min-width: 0")}>
                <div style={css("font-size: 14px; font-weight: 600")}>{tt("背压对选择性的影响")}</div>
                <div style={css("font-size: 12px; color: var(--muted)")}>{tt("第 5 次 · 340 ℃ · 1.800 · 4.50（已定好）")}</div>
                <div style={css("font-size: 12px; color: #BA7517; margin-top: 3px")}>{tt("B 液不够：要 520 mL，现在只有 400 mL，跑到一半会自己停")}</div>
              </div>
              <div style={css("text-align: right; font-size: 12.5px")}><b className="mono">{tt("约 18:20 – 19:30")}</b></div>
            </div>
            <div style={css("display: flex; align-items: center; gap: 10px; padding: 0 12px 0 66px; height: 26px; font-size: 11.5px; color: var(--faint)")}>
              <span style={css("width: 1px; height: 100%; background: #E2E4E9")}></span>
              {tt("冲洗管路 15 min")}
            </div>
            <div style={css("display: grid; grid-template-columns: 24px 20px 36px minmax(0, 1fr) 150px; gap: 12px; align-items: center; padding: 12px 12px; border-radius: 12px; ")}>
              <span className="mono" style={css("font-size: 12px; color: var(--muted)")}>{"5"}</span>
              <span style={css("display: inline-flex; color: #C9CDD3")}>
                <span className="ms" aria-hidden="true" style={css("font-size: 16px;")}>{"drag_indicator"}</span>
              </span>
              <span style={css("width: 36px; height: 36px; border-radius: 50%; background: #fff; box-shadow: inset 0 0 0 1.5px #DADDE3; display: inline-flex; align-items: center; justify-content: center; flex: none")}>
                <span className="ms" aria-hidden="true" style={css("font-size: 18px; color: #16181D;")}>{"power_settings_new"}</span>
              </span>
              <div style={css("min-width: 0")}>
                <div style={css("font-size: 14px; font-weight: 600")}>{tt("关机")}</div>
                <div style={css("font-size: 12px; color: var(--muted)")}>{tt("高温炉降到 60 ℃ 以下 · 泵停 · 背压放掉 · 冷水机再转 30 min")}</div>
              </div>
              <div style={css("text-align: right; font-size: 12.5px")}>
                <b className="mono">{tt("约 19:45 – 20:30")}</b>
                <div style={css("font-size: 11px; color: var(--muted)")}>{tt("一定排在最后")}</div>
              </div>
            </div>
            <span style={css("flex: 1")}></span>
            <div style={css("font-size: 11.5px; color: var(--faint); padding-top: 10px; border-top: 1px solid var(--line-soft)")}>{tt("DOE 的下一次不用提前定参数：上一次结果出来，Ax 算好就自动填上。排进来之前会检查设备有没有冲突、原料够不够。")}</div>
          </section>
          <section className="card" style={css("width: 400px; flex: none; display: flex; flex-direction: column; min-height: 0")}>
            <div style={css("display: flex; align-items: center; gap: 10px")}>
              <h3 style={css("margin: 0")}>{tt("没人看着的时候")}</h3>
              <span style={css("flex: 1")}></span>
              <label className="mode" style={css("font-size: 12.5px")}>
                <span className="msw on" aria-hidden="true"><span></span></span>
                {tt("无人值守")}
              </label>
            </div>
            <div style={css("font-size: 12px; color: var(--text-2); margin: 10px 0 4px")}>{tt("出问题时")}</div>
            <label style={css("display: flex; gap: 10px; padding: 8px 10px; border-radius: 10px; background: #F2F3F6;")}>
              <span style={css("width: 18px; height: 18px; border-radius: 50%; box-shadow: inset 0 0 0 5.5px var(--text); flex: none; margin-top: 1px")}></span>
              <div>
                <div style={css("font-size: 13px; font-weight: 600")}>{tt("暂停整个队列，通知人")}</div>
                <div style={css("font-size: 11.5px; color: var(--muted)")}>{tt("设备保持现在的样子，等人来看")}</div>
              </div>
            </label>
            <label style={css("display: flex; gap: 10px; padding: 8px 10px; border-radius: 10px; ")}>
              <span style={css("width: 18px; height: 18px; border-radius: 50%; box-shadow: inset 0 0 0 1.5px #BFC4CC; flex: none; margin-top: 1px")}></span>
              <div>
                <div style={css("font-size: 13px; font-weight: 500")}>{tt("跳过这一个，接着下一个")}</div>
                <div style={css("font-size: 11.5px; color: var(--muted)")}>{tt("只适合互相不影响的流程")}</div>
              </div>
            </label>
            <div style={css("font-size: 12px; color: var(--text-2); margin: 12px 0 2px")}>{tt("除了每个流程自己的，夜里再加")}</div>
            <div style={css("display: flex; align-items: baseline; gap: 10px; padding: 7px 0; border-bottom: 1px solid var(--line-soft); font-size: 12.5px")}>
              <span style={css("color: var(--muted); white-space: nowrap")}>{tt("冷水机断了或水温超过 25 ℃")}</span>
              <span style={css("flex: 1")}></span>
              <span style={css("color: var(--text); font-weight: 500; text-align: right")}>{tt("马上走关机流程")}</span>
            </div>
            <div style={css("display: flex; align-items: baseline; gap: 10px; padding: 7px 0; border-bottom: 1px solid var(--line-soft); font-size: 12.5px")}>
              <span style={css("color: var(--muted); white-space: nowrap")}>{tt("原料低于 50 mL")}</span>
              <span style={css("flex: 1")}></span>
              <span style={css("color: var(--text); font-weight: 500; text-align: right")}>{tt("做完这一次就停")}</span>
            </div>
            <div style={css("display: flex; align-items: baseline; gap: 10px; padding: 7px 0; border-bottom: 1px solid var(--line-soft); font-size: 12.5px")}>
              <span style={css("color: var(--muted); white-space: nowrap")}>{tt("报警 10 min 没人确认")}</span>
              <span style={css("flex: 1")}></span>
              <span style={css("color: var(--text); font-weight: 500; text-align: right")}>{tt("再打一次电话")}</span>
            </div>
            <div style={css("font-size: 12px; color: var(--text-2); margin: 12px 0 2px")}>{tt("原料够不够跑完整个队列")}</div>
            <div style={css("padding: 7px 0; border-bottom: 1px solid var(--line-soft); font-size: 12.5px")}>
              <div style={css("display: flex; align-items: baseline; gap: 8px")}>
                <span>{tt("A 液")}</span>
                <span style={css("flex: 1")}></span>
                <span className="mono">
                  {tt("剩")}{" "}
                  <b>{"820"}</b>
                  {" "}{tt("/ 要 610 mL")}
                </span>
                <span style={css("color: #1D9E75; font-weight: 600; width: 36px; text-align: right")}>{tt("够")}</span>
              </div>
              <div style={css("height: 4px; border-radius: 2px; background: #EEF0F3; margin-top: 5px; position: relative")}>
                <span style={css("position: absolute; left: 0; top: 0; bottom: 0; width: 100%; border-radius: 2px; background: #16181D")}></span>
              </div>
            </div>
            <div style={css("padding: 7px 0; border-bottom: 1px solid var(--line-soft); font-size: 12.5px")}>
              <div style={css("display: flex; align-items: baseline; gap: 8px")}>
                <span>{tt("B 液")}</span>
                <span style={css("flex: 1")}></span>
                <span className="mono">
                  {tt("剩")}{" "}
                  <b>{"400"}</b>
                  {" "}{tt("/ 要 520 mL")}
                </span>
                <span style={css("color: #BA7517; font-weight: 600; width: 36px; text-align: right")}>{tt("不够")}</span>
              </div>
              <div style={css("height: 4px; border-radius: 2px; background: #EEF0F3; margin-top: 5px; position: relative")}>
                <span style={css("position: absolute; left: 0; top: 0; bottom: 0; width: 77%; border-radius: 2px; background: #BA7517")}></span>
              </div>
            </div>
            <div style={css("padding: 7px 0; border-bottom: 1px solid var(--line-soft); font-size: 12.5px")}>
              <div style={css("display: flex; align-items: baseline; gap: 8px")}>
                <span>{tt("N₂ 钢瓶")}</span>
                <span style={css("flex: 1")}></span>
                <span className="mono">
                  {tt("剩")}{" "}
                  <b>{"9.2"}</b>
                  {" "}{tt("/ 要 3.1 MPa")}
                </span>
                <span style={css("color: #1D9E75; font-weight: 600; width: 36px; text-align: right")}>{tt("够")}</span>
              </div>
              <div style={css("height: 4px; border-radius: 2px; background: #EEF0F3; margin-top: 5px; position: relative")}>
                <span style={css("position: absolute; left: 0; top: 0; bottom: 0; width: 100%; border-radius: 2px; background: #16181D")}></span>
              </div>
            </div>
            <div style={css("font-size: 12px; color: var(--text-2); margin: 12px 0 2px")}>{tt("通知谁")}</div>
            <div style={css("display: flex; align-items: baseline; gap: 10px; padding: 7px 0; border-bottom: 1px solid var(--line-soft); font-size: 12.5px")}>
              <span style={css("color: var(--muted); white-space: nowrap")}>{tt("张工")}</span>
              <span style={css("flex: 1")}></span>
              <span style={css("color: var(--text); font-weight: 500; text-align: right")}>{tt("手机 + 企业微信 · 报警、做完了")}</span>
            </div>
            <div style={css("display: flex; align-items: baseline; gap: 10px; padding: 7px 0; border-bottom: 1px solid var(--line-soft); font-size: 12.5px")}>
              <span style={css("color: var(--muted); white-space: nowrap")}>{tt("李工")}</span>
              <span style={css("flex: 1")}></span>
              <span style={css("color: var(--text); font-weight: 500; text-align: right")}>{tt("企业微信 · 只发做完了")}</span>
            </div>
            <span style={css("flex: 1")}></span>
            <div style={css("display: flex; align-items: center; gap: 8px; padding-top: 10px; border-top: 1px solid var(--line-soft); font-size: 12px; color: #BA7517")}>{tt("B 液不够，第 4 个会跑到一半停下。补料或者把它挪到明天。")}</div>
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
