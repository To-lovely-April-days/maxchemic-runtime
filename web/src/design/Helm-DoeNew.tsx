// @ts-nocheck
// 由 tools/dc2tsx.py 从设计稿画板「Helm-DoeNew.dc.html」生成，之后可手改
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
          <button type="button" className="on">
            <span className="ic">
              <span className="ms " aria-hidden="true" style={css("font-size: 18px;")}>{"experiment"}</span>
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
            <div className="muted" style={css("font-size: 11px")}>{tt("DOE / 新建")}</div>
            <div style={css("display: flex; align-items: baseline; gap: 10px")}>
              <span style={css("font-size: 20px; font-weight: 600")}>{tt("找升温后连续反应的最高收率")}</span>
              <span className="ms line" aria-hidden="true" style={css("font-size: 16px; color: var(--muted);")}>{"edit"}</span>
            </div>
          </div>
          <span style={css("flex: 1")}></span>
          <span className="muted" style={css("font-size: 12px")}>{tt("4 个变量 · 1 个目标 · 最多 20 次")}</span>
          <button type="button" className="btn line">
            <span className="ms" aria-hidden="true" style={css("font-size: 18px;")}>{"save"}</span>
            {tt("存草稿")}
          </button>
          <button type="button" className="btn primary" style={css("background: var(--text)")}>
            <span className="ms" aria-hidden="true" style={css("font-size: 18px;")}>{"play_arrow"}</span>
            {tt("开始，先跑第 1 组")}
          </button>
        </section>
        <div className="row" style={css("flex: 1 1 auto; min-height: 0; align-items: stretch")}>
          <section className="card" style={css("width: 330px; flex: none; display: flex; flex-direction: column; min-height: 0")}>
            <div style={css("display: flex; align-items: baseline; gap: 8px; margin-bottom: 6px")}>
              <h3 style={css("margin: 0")}>{tt("改哪些")}</h3>
              <span className="muted" style={css("font-size: 12px")}>{tt("从流程里挑 · 选了 4 个")}</span>
            </div>
            <button type="button" style={css("display: flex; align-items: center; gap: 10px; height: 44px; padding: 0 12px; border-radius: 12px; box-shadow: inset 0 0 0 1px var(--edge); background: #fff; text-align: left; margin-bottom: 4px")}>
              <span className="ms" aria-hidden="true" style={css("font-size: 18px; color: var(--text);")}>{"schema"}</span>
              <span style={css("flex: 1")}>
                <span style={css("display: block; font-size: 13px; font-weight: 600")}>{tt("升温后连续反应")}</span>
                <span style={css("display: block; font-size: 11px; color: var(--muted)")}>{tt("新建项目_20261209 · 12 步 · 约 52 min")}</span>
              </span>
              <span className="ms" aria-hidden="true" style={css("font-size: 18px; color: var(--muted);")}>{"unfold_more"}</span>
            </button>
            <div style={css("font-size: 11.5px; color: var(--muted); padding: 12px 8px 4px")}>{tt("流程变量")}</div>
            <label style={css("display: flex; align-items: center; gap: 10px; padding: 9px 8px; border-radius: 10px; background: #F7F8FA;")}>
              <span style={css("width: 16px; height: 16px; border-radius: 4px; background: var(--text); display: inline-flex; align-items: center; justify-content: center; flex: none")}>
                <span className="ms" aria-hidden="true" style={css("font-size: 13px; color: #fff;")}>{"check"}</span>
              </span>
              <div style={css("flex: 1; min-width: 0")}>
                <div style={css("font-size: 13px; font-weight: 600")}>{tt("目标炉温")}</div>
                <div style={css("font-size: 11.5px; color: var(--muted)")}>{tt("第 4 步「升温到」用它")}</div>
              </div>
              <span className="mono" style={css("font-size: 12px; color: var(--muted)")}>{"320 ℃"}</span>
            </label>
            <label style={css("display: flex; align-items: center; gap: 10px; padding: 9px 8px; border-radius: 10px; background: #F7F8FA;")}>
              <span style={css("width: 16px; height: 16px; border-radius: 4px; background: var(--text); display: inline-flex; align-items: center; justify-content: center; flex: none")}>
                <span className="ms" aria-hidden="true" style={css("font-size: 13px; color: #fff;")}>{"check"}</span>
              </span>
              <div style={css("flex: 1; min-width: 0")}>
                <div style={css("font-size: 13px; font-weight: 600")}>{tt("流速")}</div>
                <div style={css("font-size: 11.5px; color: var(--muted)")}>{tt("第 2 步「设流速」用它")}</div>
              </div>
              <span className="mono" style={css("font-size: 12px; color: var(--muted)")}>{"2.000 mL/min"}</span>
            </label>
            <label style={css("display: flex; align-items: center; gap: 10px; padding: 9px 8px; border-radius: 10px; ")}>
              <span style={css("width: 16px; height: 16px; border-radius: 4px; box-shadow: inset 0 0 0 1.5px #BFC4CC; display: inline-block; flex: none")}></span>
              <div style={css("flex: 1; min-width: 0")}>
                <div style={css("font-size: 13px; font-weight: 500")}>{tt("重复次数")}</div>
                <div style={css("font-size: 11.5px; color: var(--muted)")}>{tt("第 7 步「重复」")}</div>
              </div>
              <span className="mono" style={css("font-size: 12px; color: var(--muted)")}>{tt("3 次")}</span>
            </label>
            <div style={css("font-size: 11.5px; color: var(--muted); padding: 12px 8px 4px")}>{tt("步骤里写死的数")}</div>
            <label style={css("display: flex; align-items: center; gap: 10px; padding: 9px 8px; border-radius: 10px; background: #F7F8FA;")}>
              <span style={css("width: 16px; height: 16px; border-radius: 4px; background: var(--text); display: inline-flex; align-items: center; justify-content: center; flex: none")}>
                <span className="ms" aria-hidden="true" style={css("font-size: 13px; color: #fff;")}>{"check"}</span>
              </span>
              <div style={css("flex: 1; min-width: 0")}>
                <div style={css("font-size: 13px; font-weight: 600")}>{tt("背压")}</div>
                <div style={css("font-size: 11.5px; color: var(--muted)")}>{tt("第 5 步 设背压")}</div>
              </div>
              <span className="mono" style={css("font-size: 12px; color: var(--muted)")}>{"3.00 Bar"}</span>
            </label>
            <label style={css("display: flex; align-items: center; gap: 10px; padding: 9px 8px; border-radius: 10px; background: #F7F8FA;")}>
              <span style={css("width: 16px; height: 16px; border-radius: 4px; background: var(--text); display: inline-flex; align-items: center; justify-content: center; flex: none")}>
                <span className="ms" aria-hidden="true" style={css("font-size: 13px; color: #fff;")}>{"check"}</span>
              </span>
              <div style={css("flex: 1; min-width: 0")}>
                <div style={css("font-size: 13px; font-weight: 600")}>{tt("等待时长")}</div>
                <div style={css("font-size: 11.5px; color: var(--muted)")}>{tt("第 6 步 等待")}</div>
              </div>
              <span className="mono" style={css("font-size: 12px; color: var(--muted)")}>{"10 min"}</span>
            </label>
            <label style={css("display: flex; align-items: center; gap: 10px; padding: 9px 8px; border-radius: 10px; ")}>
              <span style={css("width: 16px; height: 16px; border-radius: 4px; box-shadow: inset 0 0 0 1.5px #BFC4CC; display: inline-block; flex: none")}></span>
              <div style={css("flex: 1; min-width: 0")}>
                <div style={css("font-size: 13px; font-weight: 500")}>{tt("升温速度")}</div>
                <div style={css("font-size: 11.5px; color: var(--muted)")}>{tt("第 4 步 升温到")}</div>
              </div>
              <span className="mono" style={css("font-size: 12px; color: var(--muted)")}>{"5 ℃/min"}</span>
            </label>
            <label style={css("display: flex; align-items: center; gap: 10px; padding: 9px 8px; border-radius: 10px; ")}>
              <span style={css("width: 16px; height: 16px; border-radius: 4px; box-shadow: inset 0 0 0 1.5px #BFC4CC; display: inline-block; flex: none")}></span>
              <div style={css("flex: 1; min-width: 0")}>
                <div style={css("font-size: 13px; font-weight: 500")}>{tt("每遍之间等")}</div>
                <div style={css("font-size: 11.5px; color: var(--muted)")}>{tt("第 7 步 重复")}</div>
              </div>
              <span className="mono" style={css("font-size: 12px; color: var(--muted)")}>{"5 min"}</span>
            </label>
            <span style={css("flex: 1")}></span>
            <div style={css("font-size: 11.5px; color: var(--faint); line-height: 1.5; padding-top: 10px; border-top: 1px solid var(--line-soft)")}>{tt("没勾的照流程里写的跑。变量越多要做的次数越多，一般 2–6 个比较合适。")}</div>
          </section>
          <section className="card" style={css("flex: 1; min-width: 0; display: flex; flex-direction: column; min-height: 0")}>
            <div style={css("display: flex; align-items: baseline; gap: 8px")}>
              <h3 style={css("margin: 0")}>{tt("每个变量的范围")}</h3>
              <span className="muted" style={css("font-size: 12px")}>{tt("只会在这个范围里试")}</span>
            </div>
            <div style={css("display: grid; grid-template-columns: 120px 120px 1fr 70px; align-items: center; gap: 12px; padding: 10px 0; border-bottom: 1px solid var(--line-soft)")}>
              <div>
                <div style={css("font-size: 13px; font-weight: 600")}>{tt("目标炉温")}</div>
                <div style={css("font-size: 11px; color: var(--faint)")}>{tt("现在 320 · 设备上限 1200")}</div>
              </div>
              <div className="seg" style={css("font-size: 12px;")}>
                <button type="button" className="on" style={css("background: var(--text); color: #fff; box-shadow: none")}>{tt("连续")}</button>
                <button type="button" className="" style={css("")}>{tt("选几个")}</button>
              </div>
              <div style={css("display: flex; align-items: center; gap: 8px")}>
                <span style={css("display: inline-flex; align-items: center; height: 32px; padding: 0 10px; border-radius: 8px; box-shadow: inset 0 0 0 1px var(--edge); background: #fff; width: 76px; font-size: 12.5px; font-family: var(--mono); font-weight: 600;")}>
                  {"280"}
                  <span style={css("margin-left: auto; padding-left: 6px; font-family: inherit; font-weight: 400; color: var(--muted); font-size: 11.5px")}></span>
                </span>
                <span style={css("color: var(--muted)")}>{tt("到")}</span>
                <span style={css("display: inline-flex; align-items: center; height: 32px; padding: 0 10px; border-radius: 8px; box-shadow: inset 0 0 0 1px var(--edge); background: #fff; width: 76px; font-size: 12.5px; font-family: var(--mono); font-weight: 600;")}>
                  {"360"}
                  <span style={css("margin-left: auto; padding-left: 6px; font-family: inherit; font-weight: 400; color: var(--muted); font-size: 11.5px")}></span>
                </span>
              </div>
              <span style={css("font-size: 12px; color: var(--muted)")}>{"℃"}</span>
            </div>
            <div style={css("display: grid; grid-template-columns: 120px 120px 1fr 70px; align-items: center; gap: 12px; padding: 10px 0; border-bottom: 1px solid var(--line-soft)")}>
              <div>
                <div style={css("font-size: 13px; font-weight: 600")}>{tt("流速")}</div>
                <div style={css("font-size: 11px; color: var(--faint)")}>{tt("现在 2.000 · 泵 0.01–10")}</div>
              </div>
              <div className="seg" style={css("font-size: 12px;")}>
                <button type="button" className="on" style={css("background: var(--text); color: #fff; box-shadow: none")}>{tt("连续")}</button>
                <button type="button" className="" style={css("")}>{tt("选几个")}</button>
              </div>
              <div style={css("display: flex; align-items: center; gap: 8px")}>
                <span style={css("display: inline-flex; align-items: center; height: 32px; padding: 0 10px; border-radius: 8px; box-shadow: inset 0 0 0 1px var(--edge); background: #fff; width: 76px; font-size: 12.5px; font-family: var(--mono); font-weight: 600;")}>
                  {"1.000"}
                  <span style={css("margin-left: auto; padding-left: 6px; font-family: inherit; font-weight: 400; color: var(--muted); font-size: 11.5px")}></span>
                </span>
                <span style={css("color: var(--muted)")}>{tt("到")}</span>
                <span style={css("display: inline-flex; align-items: center; height: 32px; padding: 0 10px; border-radius: 8px; box-shadow: inset 0 0 0 1px var(--edge); background: #fff; width: 76px; font-size: 12.5px; font-family: var(--mono); font-weight: 600;")}>
                  {"3.000"}
                  <span style={css("margin-left: auto; padding-left: 6px; font-family: inherit; font-weight: 400; color: var(--muted); font-size: 11.5px")}></span>
                </span>
              </div>
              <span style={css("font-size: 12px; color: var(--muted)")}>{"mL/min"}</span>
            </div>
            <div style={css("display: grid; grid-template-columns: 120px 120px 1fr 70px; align-items: center; gap: 12px; padding: 10px 0; border-bottom: 1px solid var(--line-soft)")}>
              <div>
                <div style={css("font-size: 13px; font-weight: 600")}>{tt("背压")}</div>
                <div style={css("font-size: 11px; color: var(--faint)")}>{tt("现在 3.00")}</div>
              </div>
              <div className="seg" style={css("font-size: 12px;")}>
                <button type="button" className="on" style={css("background: var(--text); color: #fff; box-shadow: none")}>{tt("连续")}</button>
                <button type="button" className="" style={css("")}>{tt("选几个")}</button>
              </div>
              <div style={css("display: flex; align-items: center; gap: 8px")}>
                <span style={css("display: inline-flex; align-items: center; height: 32px; padding: 0 10px; border-radius: 8px; box-shadow: inset 0 0 0 1px var(--edge); background: #fff; width: 76px; font-size: 12.5px; font-family: var(--mono); font-weight: 600;")}>
                  {"2.00"}
                  <span style={css("margin-left: auto; padding-left: 6px; font-family: inherit; font-weight: 400; color: var(--muted); font-size: 11.5px")}></span>
                </span>
                <span style={css("color: var(--muted)")}>{tt("到")}</span>
                <span style={css("display: inline-flex; align-items: center; height: 32px; padding: 0 10px; border-radius: 8px; box-shadow: inset 0 0 0 1px var(--edge); background: #fff; width: 76px; font-size: 12.5px; font-family: var(--mono); font-weight: 600;")}>
                  {"5.00"}
                  <span style={css("margin-left: auto; padding-left: 6px; font-family: inherit; font-weight: 400; color: var(--muted); font-size: 11.5px")}></span>
                </span>
              </div>
              <span style={css("font-size: 12px; color: var(--muted)")}>{"Bar"}</span>
            </div>
            <div style={css("display: grid; grid-template-columns: 120px 120px 1fr 70px; align-items: center; gap: 12px; padding: 10px 0; border-bottom: 1px solid var(--line-soft)")}>
              <div>
                <div style={css("font-size: 13px; font-weight: 600")}>{tt("等待时长")}</div>
                <div style={css("font-size: 11px; color: var(--faint)")}>{tt("现在 10")}</div>
              </div>
              <div className="seg" style={css("font-size: 12px;")}>
                <button type="button" className="" style={css("")}>{tt("连续")}</button>
                <button type="button" className="on" style={css("background: var(--text); color: #fff; box-shadow: none")}>{tt("选几个")}</button>
              </div>
              <div style={css("display: flex; align-items: center; gap: 8px")}>
                <span style={css("display: inline-flex; gap: 6px")}>
                  <span style={css("display: inline-flex; align-items: center; height: 30px; padding: 0 10px; border-radius: 99px; background: var(--text); color: #fff; font-family: var(--mono); font-size: 12px; font-weight: 600")}>{"5"}</span>
                  <span style={css("display: inline-flex; align-items: center; height: 30px; padding: 0 10px; border-radius: 99px; background: var(--text); color: #fff; font-family: var(--mono); font-size: 12px; font-weight: 600")}>{"10"}</span>
                  <span style={css("display: inline-flex; align-items: center; height: 30px; padding: 0 10px; border-radius: 99px; background: var(--text); color: #fff; font-family: var(--mono); font-size: 12px; font-weight: 600")}>{"15"}</span>
                  <span style={css("display: inline-flex; align-items: center; height: 30px; padding: 0 8px; border-radius: 99px; box-shadow: inset 0 0 0 1px var(--edge); color: var(--muted)")}>
                    <span className="ms" aria-hidden="true" style={css("font-size: 15px;")}>{"add"}</span>
                  </span>
                </span>
              </div>
              <span style={css("font-size: 12px; color: var(--muted)")}>{"min"}</span>
            </div>
            <div style={css("display: flex; align-items: center; gap: 8px; padding: 10px 0; font-size: 12.5px")}>
              <span style={css("color: var(--muted)")}>{tt("再加一条限制")}</span>
              <span className="ms" aria-hidden="true" style={css("font-size: 16px; color: var(--muted);")}>{"chevron_right"}</span>
              <span style={css("display: inline-flex; align-items: center; gap: 6px; padding: 6px 10px; border-radius: 8px; background: #F7F8FA")}>
                {tt("炉温高于")}{" "}
                <b className="mono">{"340"}</b>
                {" "}{tt("℃ 时，流速不超过")}{" "}
                <b className="mono">{"2.000"}</b>
              </span>
              <button type="button" className="link" style={css("color: var(--text)")}>
                <span className="ms" aria-hidden="true" style={css("font-size: 15px;")}>{"add"}</span>
                {tt("加限制")}
              </button>
            </div>
            <div style={css("display: flex; align-items: baseline; gap: 8px; margin-top: 18px; padding-top: 14px; border-top: 1px solid var(--line)")}>
              <h3 style={css("margin: 0")}>{tt("要它变好的是什么")}</h3>
              <span className="muted" style={css("font-size: 12px")}>{tt("目标")}</span>
            </div>
            <div style={css("display: grid; grid-template-columns: 120px 160px 1fr; align-items: center; gap: 12px; padding: 12px 0; border-bottom: 1px solid var(--line-soft)")}>
              <div>
                <div style={css("font-size: 13px; font-weight: 600")}>{tt("收率")}</div>
                <div style={css("font-size: 11px; color: var(--faint)")}>{"%"}</div>
              </div>
              <div className="seg" style={css("font-size: 12px;")}>
                <button type="button" className="on" style={css("background: var(--text); color: #fff; box-shadow: none")}>{tt("越大越好")}</button>
                <button type="button" className="" style={css("")}>{tt("越小越好")}</button>
              </div>
              <div style={css("display: flex; align-items: center; gap: 10px")}>
                <span style={css("font-size: 12px; color: var(--muted)")}>{tt("从哪来")}</span>
                <div className="seg" style={css("font-size: 12px;")}>
                  <button type="button" className="on" style={css("background: var(--text); color: #fff; box-shadow: none")}>{tt("每次跑完人工填")}</button>
                  <button type="button" className="" style={css("")}>{tt("从数据里算")}</button>
                </div>
              </div>
            </div>
            <div style={css("font-size: 11.5px; color: var(--faint); padding: 8px 0")}>{tt("比如做完送 HPLC，结果出来再填。没填之前，下一组建议会先按已有的结果给。")}</div>
            <button type="button" className="link" style={css("color: var(--text); font-size: 12.5px; align-self: flex-start")}>
              <span className="ms" aria-hidden="true" style={css("font-size: 15px;")}>{"add"}</span>
              {tt("再加一个目标（比如原料用得少）")}
            </button>
            <div style={css("display: flex; align-items: baseline; gap: 8px; margin-top: 18px; padding-top: 14px; border-top: 1px solid var(--line)")}><h3 style={css("margin: 0")}>{tt("跑的时候照样管着")}</h3></div>
            <div style={css("display: flex; align-items: baseline; gap: 10px; padding: 7px 0; border-bottom: 1px solid var(--line-soft); font-size: 12.5px")}>
              <span style={css("color: var(--muted); white-space: nowrap")}>{tt("自动停下的条件")}</span>
              <span style={css("flex: 1")}></span>
              <span style={css("color: var(--text); font-weight: 500; text-align: right")}>{tt("跟流程一样：设备断了、T1 超过 90 ℃、急停")}</span>
            </div>
            <div style={css("display: flex; align-items: baseline; gap: 10px; padding: 7px 0; border-bottom: 1px solid var(--line-soft); font-size: 12.5px")}>
              <span style={css("color: var(--muted); white-space: nowrap")}>{tt("某一次出错了")}</span>
              <span style={css("flex: 1")}></span>
              <span style={css("color: var(--text); font-weight: 500; text-align: right")}>{tt("这一次记成「没做成」，不算进模型，接着下一次")}</span>
            </div>
          </section>
          <section className="card" style={css("width: 330px; flex: none; display: flex; flex-direction: column; min-height: 0")}>
            <h3 style={css("margin: 0 0 6px")}>{tt("怎么试")}</h3>
            <div style={css("display: grid; grid-template-columns: 1fr auto; align-items: center; gap: 10px 12px; font-size: 12.5px; padding: 6px 0 10px")}>
              <span>{tt("先均匀铺几组")}</span>
              <span style={css("display: inline-flex; align-items: center; height: 32px; padding: 0 10px; border-radius: 8px; box-shadow: inset 0 0 0 1px var(--edge); background: #fff; width: 90px; font-size: 12.5px; font-family: var(--mono); font-weight: 600;")}>
                {"6"}
                <span style={css("margin-left: auto; padding-left: 6px; font-family: inherit; font-weight: 400; color: var(--muted); font-size: 11.5px")}>{tt("组")}</span>
              </span>
              <span>{tt("之后每次建议几组")}</span>
              <span style={css("display: inline-flex; align-items: center; height: 32px; padding: 0 10px; border-radius: 8px; box-shadow: inset 0 0 0 1px var(--edge); background: #fff; width: 90px; font-size: 12.5px; font-family: var(--mono); font-weight: 600;")}>
                {"1"}
                <span style={css("margin-left: auto; padding-left: 6px; font-family: inherit; font-weight: 400; color: var(--muted); font-size: 11.5px")}>{tt("组")}</span>
              </span>
              <span>{tt("最多做几次")}</span>
              <span style={css("display: inline-flex; align-items: center; height: 32px; padding: 0 10px; border-radius: 8px; box-shadow: inset 0 0 0 1px var(--edge); background: #fff; width: 90px; font-size: 12.5px; font-family: var(--mono); font-weight: 600;")}>
                {"20"}
                <span style={css("margin-left: auto; padding-left: 6px; font-family: inherit; font-weight: 400; color: var(--muted); font-size: 11.5px")}>{tt("次")}</span>
              </span>
            </div>
            <div style={css("display: flex; align-items: baseline; gap: 10px; padding: 7px 0; border-bottom: 1px solid var(--line-soft); font-size: 12.5px")}>
              <span style={css("color: var(--muted); white-space: nowrap")}>{tt("一次约")}</span>
              <span style={css("flex: 1")}></span>
              <span className="mono" style={css("color: var(--text); font-weight: 600; text-align: right")}>{"52 min"}</span>
            </div>
            <div style={css("display: flex; align-items: baseline; gap: 10px; padding: 7px 0; border-bottom: 1px solid var(--line-soft); font-size: 12.5px")}>
              <span style={css("color: var(--muted); white-space: nowrap")}>{tt("20 次全做完约")}</span>
              <span style={css("flex: 1")}></span>
              <span className="mono" style={css("color: var(--text); font-weight: 600; text-align: right")}>{"17 h 20 min"}</span>
            </div>
            <div style={css("display: flex; align-items: baseline; gap: 10px; padding: 7px 0; border-bottom: 1px solid var(--line-soft); font-size: 12.5px")}>
              <span style={css("color: var(--muted); white-space: nowrap")}>{tt("连着 5 次没变好")}</span>
              <span style={css("flex: 1")}></span>
              <span style={css("color: var(--text); font-weight: 500; text-align: right")}>{tt("停下来问人")}</span>
            </div>
            <div style={css("font-size: 12.5px; font-weight: 600; margin-top: 16px")}>{tt("前 6 组会这样铺开")}</div>
            <div style={css("font-size: 11px; color: var(--muted); margin-bottom: 4px")}>{tt("炉温 ℃ × 流速 mL/min · 另外两个也一样铺开")}</div>
            <svg width="260" height="170" aria-hidden="true" style={css("display: block")}>
              <line x1="34" y1="146" x2="252" y2="146" stroke="#EEF0F3" />
              <text x="28" y="150" textAnchor="end" fontSize="10" fill="#9AA1AC" fontFamily="JetBrains Mono, monospace">{"1"}</text>
              <line x1="34" y1="77" x2="252" y2="77" stroke="#EEF0F3" />
              <text x="28" y="80" textAnchor="end" fontSize="10" fill="#9AA1AC" fontFamily="JetBrains Mono, monospace">{"2"}</text>
              <line x1="34" y1="8" x2="252" y2="8" stroke="#EEF0F3" />
              <text x="28" y="12" textAnchor="end" fontSize="10" fill="#9AA1AC" fontFamily="JetBrains Mono, monospace">{"3"}</text>
              <text x="34" y="164" textAnchor="middle" fontSize="10" fill="#9AA1AC" fontFamily="JetBrains Mono, monospace">{"280"}</text>
              <text x="143" y="164" textAnchor="middle" fontSize="10" fill="#9AA1AC" fontFamily="JetBrains Mono, monospace">{"320"}</text>
              <text x="252" y="164" textAnchor="middle" fontSize="10" fill="#9AA1AC" fontFamily="JetBrains Mono, monospace">{"360"}</text>
              <circle cx="88.5" cy="132.2" r="5" fill="#fff" stroke="#16181D" strokeWidth="1.6" />
              <text x="96.5" y="136.2" fontSize="10" fill="#6B7280" fontFamily="JetBrains Mono, monospace">{"1"}</text>
              <circle cx="211.1" cy="35.6" r="5" fill="#fff" stroke="#16181D" strokeWidth="1.6" />
              <text x="219.1" y="39.6" fontSize="10" fill="#6B7280" fontFamily="JetBrains Mono, monospace">{"2"}</text>
              <circle cx="143.0" cy="83.9" r="5" fill="#fff" stroke="#16181D" strokeWidth="1.6" />
              <text x="151.0" y="87.9" fontSize="10" fill="#6B7280" fontFamily="JetBrains Mono, monospace">{"3"}</text>
              <circle cx="47.6" cy="14.9" r="5" fill="#fff" stroke="#16181D" strokeWidth="1.6" />
              <text x="55.6" y="18.9" fontSize="10" fill="#6B7280" fontFamily="JetBrains Mono, monospace">{"4"}</text>
              <circle cx="238.4" cy="118.4" r="5" fill="#fff" stroke="#16181D" strokeWidth="1.6" />
              <text x="246.4" y="122.4" fontSize="10" fill="#6B7280" fontFamily="JetBrains Mono, monospace">{"5"}</text>
              <circle cx="115.8" cy="56.3" r="5" fill="#fff" stroke="#16181D" strokeWidth="1.6" />
              <text x="123.8" y="60.3" fontSize="10" fill="#6B7280" fontFamily="JetBrains Mono, monospace">{"6"}</text>
            </svg>
            <span style={css("flex: 1")}></span>
            <div style={css("font-size: 11.5px; color: var(--faint); line-height: 1.5; padding-top: 10px; border-top: 1px solid var(--line-soft)")}>{tt("铺完以后用 Ax（BoTorch 高斯过程）按已有结果，一次建议一组最可能更好的参数。")}</div>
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
