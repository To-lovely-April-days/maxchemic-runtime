// @ts-nocheck
// 由 tools/dc2tsx.py 从设计稿画板「Helm-Data.dc.html」生成，之后可手改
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
          <button type="button" className="on">
            <span className="ic">
              <span className="ms " aria-hidden="true" style={css("font-size: 18px;")}>{"monitoring"}</span>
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
          <div style={css("min-width: 0")}>
            <div className="muted" style={css("font-size: 11px")}>{tt("数据")}</div>
            <div style={css("font-size: 20px; font-weight: 600")}>{tt("一起看")}</div>
          </div>
          <button type="button" style={css("display: flex; align-items: center; gap: 10px; height: 44px; padding: 0 12px 0 14px; border-radius: 12px; box-shadow: inset 0 0 0 1px var(--edge); background: #fff; margin-left: 12px; text-align: left")}>
            <span style={css("width: 8px; height: 8px; border-radius: 50%; background: #1D9E75")}></span>
            <span>
              <span style={css("display: block; font-size: 13px; font-weight: 600")}>{tt("升温后连续反应")}</span>
              <span style={css("display: block; font-size: 11px; color: var(--muted)")}>{tt("新建项目_20261209 · 今天 14:02 开始 · 运行中")}</span>
            </span>
            <span className="ms" aria-hidden="true" style={css("font-size: 18px; color: var(--muted);")}>{"unfold_more"}</span>
          </button>
          <button type="button" className="link" style={css("color: var(--text); font-size: 12.5px")}>
            <span className="ms" aria-hidden="true" style={css("font-size: 15px;")}>{"compare_arrows"}</span>
            {tt("和另一次运行对比")}
          </button>
          <span style={css("flex: 1")}></span>
          <div className="seg" style={css("font-size: 12px")}>
            <button type="button" className="on" style={css("background: var(--text); color: #fff; box-shadow: none")}>{tt("实时")}</button>
            <button type="button" className="" style={css("")}>{tt("回看")}</button>
          </div>
          <span className="muted" style={css("font-size: 12px")}>{tt("每 1 s 更新 · 1 s 前")}</span>
          <button type="button" className="btn line">
            <span className="ms" aria-hidden="true" style={css("font-size: 18px;")}>{"download"}</span>
            {tt("导出 CSV")}
          </button>
        </section>
        <div className="row" style={css("flex: 1 1 auto; min-height: 0; align-items: stretch")}>
          <section className="card" style={css("width: 248px; flex: none; display: flex; flex-direction: column; min-height: 0; padding-bottom: 12px")}>
            <div style={css("display: flex; align-items: center; margin-bottom: 8px")}>
              <h3 style={css("margin: 0; flex: 1")}>{tt("字段")}</h3>
              <span className="muted" style={css("font-size: 12px")}>{tt("选了 7 个")}</span>
            </div>
            <div className="pv" style={css("margin-bottom: 2px")}>
              <span className="ms line" aria-hidden="true" style={css("font-size: 18px; color: var(--muted);")}>{"search"}</span>
              <input placeholder={tt("搜字段")} aria-label={tt("搜字段")} style={css("font-family: inherit; font-weight: 400")} />
            </div>
            <div style={css("padding: 10px 0 4px; border-bottom: 1px solid var(--line-soft)")}>
              <div style={css("display: flex; align-items: center; font-size: 12px; margin-bottom: 8px")}>
                <span style={css("font-weight: 600")}>{tt("存过的组合")}</span>
                <span style={css("flex: 1")}></span>
                <button type="button" className="link" style={css("color: var(--text)")}>
                  <span className="ms" aria-hidden="true" style={css("font-size: 15px;")}>{"bookmark_add"}</span>
                  {tt("存成一组")}
                </button>
              </div>
              <div style={css("display: flex; flex-wrap: wrap; gap: 4px 16px")}>
                <button type="button" style={css("font-size: 12.5px; color: var(--text-2); padding: 2px 0")}>{tt("反应段温度")}</button>
                <button type="button" style={css("font-size: 12.5px; color: var(--text-2); padding: 2px 0")}>{tt("压力和流速")}</button>
                <button type="button" style={css("font-size: 12.5px; color: var(--text-2); padding: 2px 0")}>{tt("进料")}</button>
              </div>
            </div>
            <div style={css("flex: 1; min-height: 0; overflow: hidden")}>
              <div style={css("display: flex; align-items: center; gap: 8px; padding: 10px 2px 4px")}>
                <span style={css("width: 26px; height: 26px; border-radius: 50%; box-shadow: inset 0 0 0 1.5px var(--edge); display: inline-flex; align-items: center; justify-content: center; background: #fff; flex: none")}>
                  <img src="/design/sic-reactor.png" alt="" style={css("max-width: 20px; max-height: 18px; object-fit: contain;")} />
                </span>
                <span style={css("font-size: 12.5px; font-weight: 600")}>{tt("碳化硅微反应器")}</span>
                <span style={css("font-size: 11px; color: var(--muted)")}>{tt("8 个")}</span>
                <span style={css("flex: 1")}></span>
                <span className="ms" aria-hidden="true" style={css("font-size: 18px; color: var(--muted);")}>{"expand_more"}</span>
              </div>
              <label style={css("display: flex; align-items: center; gap: 8px; height: 28px; padding: 0 6px; border-radius: 8px; font-size: 12.5px; background: #F7F8FA;")}>
                <span style={css("width: 16px; height: 16px; border-radius: 4px; background: var(--text); display: inline-flex; align-items: center; justify-content: center; flex: none")}>
                  <span className="ms" aria-hidden="true" style={css("font-size: 13px; color: #fff;")}>{"check"}</span>
                </span>
                <span style={css("color: var(--text)")}>{tt("T1 温度")}</span>
                <span style={css("flex: 1")}></span>
                <span style={css("width: 14px; border-top: 2px solid #16181D; flex: none")}></span>
              </label>
              <label style={css("display: flex; align-items: center; gap: 8px; height: 28px; padding: 0 6px; border-radius: 8px; font-size: 12.5px; background: #F7F8FA;")}>
                <span style={css("width: 16px; height: 16px; border-radius: 4px; background: var(--text); display: inline-flex; align-items: center; justify-content: center; flex: none")}>
                  <span className="ms" aria-hidden="true" style={css("font-size: 13px; color: #fff;")}>{"check"}</span>
                </span>
                <span style={css("color: var(--text)")}>{tt("T2 温度")}</span>
                <span style={css("flex: 1")}></span>
                <span style={css("width: 14px; border-top: 2px solid #1AA3C8; flex: none")}></span>
              </label>
              <label style={css("display: flex; align-items: center; gap: 8px; height: 28px; padding: 0 6px; border-radius: 8px; font-size: 12.5px; background: #F7F8FA;")}>
                <span style={css("width: 16px; height: 16px; border-radius: 4px; background: var(--text); display: inline-flex; align-items: center; justify-content: center; flex: none")}>
                  <span className="ms" aria-hidden="true" style={css("font-size: 13px; color: #fff;")}>{"check"}</span>
                </span>
                <span style={css("color: var(--text)")}>{tt("T3 温度")}</span>
                <span style={css("flex: 1")}></span>
                <span style={css("width: 14px; border-top: 2px solid #6E5BD0; flex: none")}></span>
              </label>
              <label style={css("display: flex; align-items: center; gap: 8px; height: 28px; padding: 0 6px; border-radius: 8px; font-size: 12.5px; ")}>
                <span style={css("width: 16px; height: 16px; border-radius: 4px; box-shadow: inset 0 0 0 1.5px #BFC4CC; display: inline-block; flex: none")}></span>
                <span style={css("color: var(--text-2)")}>{tt("T4 温度")}</span>
                <span style={css("flex: 1")}></span>
                <span style={css("width: 14px; flex: none")}></span>
              </label>
              <label style={css("display: flex; align-items: center; gap: 8px; height: 28px; padding: 0 6px; border-radius: 8px; font-size: 12.5px; ")}>
                <span style={css("width: 16px; height: 16px; border-radius: 4px; box-shadow: inset 0 0 0 1.5px #BFC4CC; display: inline-block; flex: none")}></span>
                <span style={css("color: var(--text-2)")}>{tt("T5 温度")}</span>
                <span style={css("flex: 1")}></span>
                <span style={css("width: 14px; flex: none")}></span>
              </label>
              <label style={css("display: flex; align-items: center; gap: 8px; height: 28px; padding: 0 6px; border-radius: 8px; font-size: 12.5px; background: #F7F8FA;")}>
                <span style={css("width: 16px; height: 16px; border-radius: 4px; background: var(--text); display: inline-flex; align-items: center; justify-content: center; flex: none")}>
                  <span className="ms" aria-hidden="true" style={css("font-size: 13px; color: #fff;")}>{"check"}</span>
                </span>
                <span style={css("color: var(--text)")}>{tt("背压")}</span>
                <span style={css("flex: 1")}></span>
                <span style={css("width: 14px; border-top: 2px solid #3F6FB5; flex: none")}></span>
              </label>
              <label style={css("display: flex; align-items: center; gap: 8px; height: 28px; padding: 0 6px; border-radius: 8px; font-size: 12.5px; ")}>
                <span style={css("width: 16px; height: 16px; border-radius: 4px; box-shadow: inset 0 0 0 1.5px #BFC4CC; display: inline-block; flex: none")}></span>
                <span style={css("color: var(--text-2)")}>{tt("背压阀开度")}</span>
                <span style={css("flex: 1")}></span>
                <span style={css("width: 14px; flex: none")}></span>
              </label>
              <div style={css("display: flex; align-items: center; gap: 8px; padding: 10px 2px 4px")}>
                <span style={css("width: 26px; height: 26px; border-radius: 50%; box-shadow: inset 0 0 0 1.5px var(--edge); display: inline-flex; align-items: center; justify-content: center; background: #fff; flex: none")}>
                  <img src="/design/tube-furnace.png" alt="" style={css("max-width: 20px; max-height: 18px; object-fit: contain;")} />
                </span>
                <span style={css("font-size: 12.5px; font-weight: 600")}>{tt("管式高温炉")}</span>
                <span style={css("font-size: 11px; color: var(--muted)")}>{tt("3 个")}</span>
                <span style={css("flex: 1")}></span>
                <span className="ms" aria-hidden="true" style={css("font-size: 18px; color: var(--muted);")}>{"expand_more"}</span>
              </div>
              <label style={css("display: flex; align-items: center; gap: 8px; height: 28px; padding: 0 6px; border-radius: 8px; font-size: 12.5px; background: #F7F8FA;")}>
                <span style={css("width: 16px; height: 16px; border-radius: 4px; background: var(--text); display: inline-flex; align-items: center; justify-content: center; flex: none")}>
                  <span className="ms" aria-hidden="true" style={css("font-size: 13px; color: #fff;")}>{"check"}</span>
                </span>
                <span style={css("color: var(--text)")}>{tt("炉温")}</span>
                <span style={css("flex: 1")}></span>
                <span style={css("width: 14px; border-top: 2px solid #E07A1F; flex: none")}></span>
              </label>
              <label style={css("display: flex; align-items: center; gap: 8px; height: 28px; padding: 0 6px; border-radius: 8px; font-size: 12.5px; background: #F7F8FA;")}>
                <span style={css("width: 16px; height: 16px; border-radius: 4px; background: var(--text); display: inline-flex; align-items: center; justify-content: center; flex: none")}>
                  <span className="ms" aria-hidden="true" style={css("font-size: 13px; color: #fff;")}>{"check"}</span>
                </span>
                <span style={css("color: var(--text)")}>{tt("设定温度")}</span>
                <span style={css("flex: 1")}></span>
                <span style={css("width: 14px; border-top: 2px solid #9AA1AC; flex: none")}></span>
              </label>
              <label style={css("display: flex; align-items: center; gap: 8px; height: 28px; padding: 0 6px; border-radius: 8px; font-size: 12.5px; ")}>
                <span style={css("width: 16px; height: 16px; border-radius: 4px; box-shadow: inset 0 0 0 1.5px #BFC4CC; display: inline-block; flex: none")}></span>
                <span style={css("color: var(--text-2)")}>{tt("升温速率")}</span>
                <span style={css("flex: 1")}></span>
                <span style={css("width: 14px; flex: none")}></span>
              </label>
              <div style={css("display: flex; align-items: center; gap: 8px; padding: 10px 2px 4px")}>
                <span style={css("width: 26px; height: 26px; border-radius: 50%; box-shadow: inset 0 0 0 1.5px var(--edge); display: inline-flex; align-items: center; justify-content: center; background: #fff; flex: none")}>
                  <img src="/design/plunger-pump.png" alt="" style={css("max-width: 20px; max-height: 18px; object-fit: contain;")} />
                </span>
                <span style={css("font-size: 12.5px; font-weight: 600")}>{tt("HT-CFP100 柱塞泵")}</span>
                <span style={css("font-size: 11px; color: var(--muted)")}>{tt("2 个")}</span>
                <span style={css("flex: 1")}></span>
                <span className="ms" aria-hidden="true" style={css("font-size: 18px; color: var(--muted);")}>{"expand_more"}</span>
              </div>
              <label style={css("display: flex; align-items: center; gap: 8px; height: 28px; padding: 0 6px; border-radius: 8px; font-size: 12.5px; background: #F7F8FA;")}>
                <span style={css("width: 16px; height: 16px; border-radius: 4px; background: var(--text); display: inline-flex; align-items: center; justify-content: center; flex: none")}>
                  <span className="ms" aria-hidden="true" style={css("font-size: 13px; color: #fff;")}>{"check"}</span>
                </span>
                <span style={css("color: var(--text)")}>{tt("流速")}</span>
                <span style={css("flex: 1")}></span>
                <span style={css("width: 14px; border-top: 2px solid #1D9E75; flex: none")}></span>
              </label>
              <label style={css("display: flex; align-items: center; gap: 8px; height: 28px; padding: 0 6px; border-radius: 8px; font-size: 12.5px; ")}>
                <span style={css("width: 16px; height: 16px; border-radius: 4px; box-shadow: inset 0 0 0 1.5px #BFC4CC; display: inline-block; flex: none")}></span>
                <span style={css("color: var(--text-2)")}>{tt("压力")}</span>
                <span style={css("flex: 1")}></span>
                <span style={css("width: 14px; flex: none")}></span>
              </label>
              <div style={css("display: flex; align-items: center; gap: 8px; padding: 10px 2px 4px")}>
                <span style={css("width: 26px; height: 26px; border-radius: 50%; box-shadow: inset 0 0 0 1.5px var(--edge); display: inline-flex; align-items: center; justify-content: center; background: #fff; flex: none")}>
                  <img src="/design/feed-2l1g.png" alt="" style={css("max-width: 20px; max-height: 18px; object-fit: contain;")} />
                </span>
                <span style={css("font-size: 12.5px; font-weight: 600")}>{tt("两液一气进料系统")}</span>
                <span style={css("font-size: 11px; color: var(--muted)")}>{tt("4 个")}</span>
                <span style={css("flex: 1")}></span>
                <span className="ms" aria-hidden="true" style={css("font-size: 18px; color: var(--muted);")}>{"chevron_right"}</span>
              </div>
              <div style={css("display: flex; align-items: center; gap: 8px; padding: 10px 2px 4px")}>
                <span style={css("width: 26px; height: 26px; border-radius: 50%; box-shadow: inset 0 0 0 1.5px var(--edge); display: inline-flex; align-items: center; justify-content: center; background: #fff; flex: none")}>
                  <img src="/design/highpreactor.png" alt="" style={css("max-width: 20px; max-height: 18px; object-fit: contain; filter: grayscale(1); opacity: .5;")} />
                </span>
                <span style={css("font-size: 12.5px; font-weight: 600")}>{tt("高压反应釜")}</span>
                <span style={css("font-size: 11px; color: var(--amber)")}>{tt("通讯中断")}</span>
                <span style={css("flex: 1")}></span>
                <span className="ms" aria-hidden="true" style={css("font-size: 18px; color: var(--muted);")}>{"chevron_right"}</span>
              </div>
              <div style={css("display: flex; align-items: center; gap: 8px; padding: 10px 2px 4px")}>
                <span style={css("width: 26px; height: 26px; border-radius: 50%; background: var(--text); display: inline-flex; align-items: center; justify-content: center; flex: none")}>
                  <span className="ms" aria-hidden="true" style={css("font-size: 15px; color: #fff;")}>{"data_object"}</span>
                </span>
                <span style={css("font-size: 12.5px; font-weight: 600")}>{tt("流程变量")}</span>
                <span style={css("font-size: 11px; color: var(--muted)")}>{tt("3 个")}</span>
                <span style={css("flex: 1")}></span>
                <span className="ms" aria-hidden="true" style={css("font-size: 18px; color: var(--muted);")}>{"chevron_right"}</span>
              </div>
            </div>
          </section>
          <section className="card" style={css("flex: 1; min-width: 0; display: flex; flex-direction: column; min-height: 0; padding-bottom: 8px")}>
            <div style={css("display: flex; align-items: center; gap: 12px; margin-bottom: 8px")}>
              <h3 style={css("margin: 0")}>{tt("7 条线 · 4 格")}</h3>
              <span className="muted" style={css("font-size: 12px")}>{tt("同一单位放一格 · 时间轴对齐 · 鼠标移到哪，每格都显示那一刻的值")}</span>
              <span style={css("flex: 1")}></span>
              <div className="seg" style={css("font-size: 12px")}>
                <button type="button" className="" style={css("")}>{"10 min"}</button>
                <button type="button" className="" style={css("")}>{"30 min"}</button>
                <button type="button" className="" style={css("")}>{"2 h"}</button>
                <button type="button" className="on" style={css("background: var(--text); color: #fff; box-shadow: none")}>{tt("全程")}</button>
              </div>
              <button type="button" className="round line" title={tt("暂停滚动")} aria-label={tt("暂停滚动")} style={css("width: 34px; height: 34px")}>
                <span className="ms" aria-hidden="true" style={css("font-size: 18px;")}>{"pause"}</span>
              </button>
            </div>
            <div style={css("position: relative; flex: 1; min-height: 0")}>
              <div style={css("border-top: 1px solid var(--line-soft); padding-top: 8px")}>
                <div style={css("display: flex; align-items: baseline; gap: 8px; padding: 0 0 2px 46px; font-size: 12px")}>
                  <span style={css("font-weight: 600")}>{tt("碳化硅微反应器")}</span>
                  <span style={css("color: var(--muted)")}>{"℃"}</span>
                  <span style={css("display: inline-flex; align-items: center; gap: 5px; color: var(--text-2); margin-left: 8px")}>
                    <span style={css("width: 14px; border-top: 2px solid #16181D")}></span>
                    {"T1"}
                  </span>
                  <span style={css("display: inline-flex; align-items: center; gap: 5px; color: var(--text-2); margin-left: 8px")}>
                    <span style={css("width: 14px; border-top: 2px solid #1AA3C8")}></span>
                    {"T2"}
                  </span>
                  <span style={css("display: inline-flex; align-items: center; gap: 5px; color: var(--text-2); margin-left: 8px")}>
                    <span style={css("width: 14px; border-top: 2px solid #6E5BD0")}></span>
                    {"T3"}
                  </span>
                  <span style={css("flex: 1")}></span>
                  <span style={css("font-size: 11px; color: var(--faint); padding-right: 8px")}>{tt("可以把左边的字段拖到这一格")}</span>
                </div>
                <svg width="1340" height="236" viewBox="0 0 1340 236" style={css("display: block")} aria-hidden="true">
                  <rect x="74.4" y="4" width="537.1" height="18" rx="5" fill="#E8EAEE" />
                  <text x="343.9" y="17" textAnchor="middle" fontSize="11" fill="#4B5160" fontWeight="500">{tt("升温到 320 ℃ · 设背压")}</text>
                  <rect x="613.4" y="4" width="281.7" height="18" rx="5" fill="#E8EAEE" />
                  <text x="755.3" y="17" textAnchor="middle" fontSize="11" fill="#4B5160" fontWeight="500">{tt("等待 10 min")}</text>
                  <rect x="897.2" y="4" width="168.2" height="18" rx="5" fill="#E8EAEE" />
                  <text x="982.3" y="17" textAnchor="middle" fontSize="11" fill="#4B5160" fontWeight="500">{tt("第 1 遍")}</text>
                  <rect x="1067.4" y="4" width="139.9" height="18" rx="5" fill="#16181D" />
                  <text x="1138.3" y="17" textAnchor="middle" fontSize="11" fill="#fff" fontWeight="600">{tt("第 2 遍")}</text>
                  <line x1="74.4" y1="30" x2="74.4" y2="230" stroke="#E2E4E9" strokeDasharray="2 3" />
                  <line x1="613.4" y1="30" x2="613.4" y2="230" stroke="#E2E4E9" strokeDasharray="2 3" />
                  <line x1="897.2" y1="30" x2="897.2" y2="230" stroke="#E2E4E9" strokeDasharray="2 3" />
                  <line x1="1067.4" y1="30" x2="1067.4" y2="230" stroke="#E2E4E9" strokeDasharray="2 3" />
                  <line x1="46" y1="230.0" x2="1266" y2="230.0" stroke="#EEF0F3" />
                  <text x="38" y="233.5" textAnchor="end" fontSize="10.5" fill="#9AA1AC" fontFamily="JetBrains Mono, monospace">{"20"}</text>
                  <line x1="46" y1="180.0" x2="1266" y2="180.0" stroke="#EEF0F3" />
                  <text x="38" y="183.5" textAnchor="end" fontSize="10.5" fill="#9AA1AC" fontFamily="JetBrains Mono, monospace">{"40"}</text>
                  <line x1="46" y1="130.0" x2="1266" y2="130.0" stroke="#EEF0F3" />
                  <text x="38" y="133.5" textAnchor="end" fontSize="10.5" fill="#9AA1AC" fontFamily="JetBrains Mono, monospace">{"60"}</text>
                  <line x1="46" y1="80.0" x2="1266" y2="80.0" stroke="#EEF0F3" />
                  <text x="38" y="83.5" textAnchor="end" fontSize="10.5" fill="#9AA1AC" fontFamily="JetBrains Mono, monospace">{"80"}</text>
                  <line x1="46" y1="30.0" x2="1266" y2="30.0" stroke="#EEF0F3" />
                  <text x="38" y="33.5" textAnchor="end" fontSize="10.5" fill="#9AA1AC" fontFamily="JetBrains Mono, monospace">{"100"}</text>
                  <line x1="46" y1="80.0" x2="1266" y2="80.0" stroke="#C42626" strokeWidth="1.2" strokeDasharray="5 4" />
                  <text x="1262" y="75.0" textAnchor="end" fontSize="10.5" fill="#C42626">{tt("T1 上限 80")}</text>
                  <polyline points="46.0,217.5 53.1,217.5 60.2,217.5 67.3,217.5 74.4,217.5 81.5,212.4 88.6,207.5 95.7,202.8 102.7,198.3 109.8,193.9 116.9,189.7 124.0,185.7 131.1,181.8 138.2,178.1 145.3,174.5 152.4,171.0 159.5,167.7 166.6,164.5 173.7,161.4 180.8,158.4 187.9,155.6 195.0,152.8 202.0,150.2 209.1,147.6 216.2,145.2 223.3,142.8 230.4,140.6 237.5,138.4 244.6,136.3 251.7,134.3 258.8,132.3 265.9,130.5 273.0,128.7 280.1,126.9 287.2,125.3 294.3,123.7 301.3,122.1 308.4,120.6 315.5,119.2 322.6,117.8 329.7,116.5 336.8,115.2 343.9,114.0 351.0,112.8 358.1,111.7 365.2,110.6 372.3,109.5 379.4,108.5 386.5,107.6 393.6,106.6 400.7,105.7 407.7,104.9 414.8,104.0 421.9,103.2 429.0,102.4 436.1,101.7 443.2,101.0 450.3,100.3 457.4,99.6 464.5,99.0 471.6,98.4 478.7,97.8 485.8,97.2 492.9,96.7 500.0,96.2 507.0,95.7 514.1,95.2 521.2,94.7 528.3,94.2 535.4,93.8 542.5,93.4 549.6,93.0 556.7,92.6 563.8,92.2 570.9,91.9 578.0,91.5 585.1,91.2 592.2,90.9 599.3,90.6 606.3,90.3 613.4,90.1 620.5,90.0 627.6,89.7 634.7,89.2 641.8,88.7 648.9,88.2 656.0,87.9 663.1,87.9 670.2,88.0 677.3,88.2 684.4,88.3 691.5,88.2 698.6,88.0 705.7,87.8 712.7,87.7 719.8,87.9 726.9,88.3 734.0,88.7 741.1,89.0 748.2,89.2 755.3,89.2 762.4,89.1 769.5,89.1 776.6,89.3 783.7,89.6 790.8,90.1 797.9,90.5 805.0,90.7 812.0,90.7 819.1,90.5 826.2,90.4 833.3,90.4 840.4,90.6 847.5,90.9 854.6,91.2 861.7,91.3 868.8,91.3 875.9,91.0 883.0,90.7 890.1,90.5 897.2,90.5 904.3,90.6 911.3,90.8 918.4,91.0 925.5,90.0 932.6,89.6 939.7,89.0 946.8,88.1 953.9,87.2 961.0,86.2 968.1,85.1 975.2,83.9 982.3,82.7 989.4,81.4 996.5,80.0 1003.6,78.6 1010.7,77.1 1017.7,75.6 1024.8,74.1 1031.9,75.2 1039.0,76.3 1046.1,77.5 1053.2,78.6 1060.3,79.4 1067.4,79.9 1074.5,80.2 1081.6,80.5 1088.7,81.0 1095.8,81.6 1102.9,82.0 1110.0,82.2 1117.0,82.2 1124.1,82.2 1131.2,82.4 1138.3,82.7 1145.4,83.1 1152.5,83.1 1159.6,83.0 1166.7,82.9 1173.8,82.9 1180.9,83.1 1188.0,83.4 1195.1,83.5 1202.2,83.4 1209.3,83.2" fill="none" stroke="#16181D" strokeWidth="1.8" strokeLinejoin="round" />
                  <circle cx="1033.3" cy="75.4" r="3.5" fill="#fff" stroke="#16181D" strokeWidth="1.8" />
                  <polyline points="46.0,225.6 53.1,225.6 60.2,225.6 67.3,225.6 74.4,225.6 81.5,220.9 88.6,216.3 95.7,212.0 102.7,207.8 109.8,203.7 116.9,199.8 124.0,196.0 131.1,192.4 138.2,189.0 145.3,185.6 152.4,182.4 159.5,179.3 166.6,176.3 173.7,173.5 180.8,170.7 187.9,168.0 195.0,165.5 202.0,163.0 209.1,160.7 216.2,158.4 223.3,156.2 230.4,154.1 237.5,152.1 244.6,150.1 251.7,148.2 258.8,146.4 265.9,144.7 273.0,143.0 280.1,141.4 287.2,139.8 294.3,138.3 301.3,136.9 308.4,135.5 315.5,134.2 322.6,132.9 329.7,131.7 336.8,130.5 343.9,129.4 351.0,128.3 358.1,127.2 365.2,126.2 372.3,125.2 379.4,124.3 386.5,123.4 393.6,122.5 400.7,121.7 407.7,120.9 414.8,120.1 421.9,119.3 429.0,118.6 436.1,117.9 443.2,117.3 450.3,116.6 457.4,116.0 464.5,115.4 471.6,114.9 478.7,114.3 485.8,113.8 492.9,113.3 500.0,112.8 507.0,112.3 514.1,111.9 521.2,111.4 528.3,111.0 535.4,110.6 542.5,110.2 549.6,109.8 556.7,109.5 563.8,109.1 570.9,108.8 578.0,108.5 585.1,108.2 592.2,107.9 599.3,107.6 606.3,107.3 613.4,107.2 620.5,107.0 627.6,106.7 634.7,106.3 641.8,105.8 648.9,105.4 656.0,105.1 663.1,105.1 670.2,105.2 677.3,105.4 684.4,105.5 691.5,105.4 698.6,105.2 705.7,105.0 712.7,104.9 719.8,105.1 726.9,105.4 734.0,105.8 741.1,106.1 748.2,106.3 755.3,106.3 762.4,106.2 769.5,106.2 776.6,106.4 783.7,106.7 790.8,107.1 797.9,107.5 805.0,107.7 812.0,107.7 819.1,107.6 826.2,107.4 833.3,107.4 840.4,107.6 847.5,107.9 854.6,108.1 861.7,108.3 868.8,108.2 875.9,108.0 883.0,107.7 890.1,107.5 897.2,107.5 904.3,107.6 911.3,107.8 918.4,107.9 925.5,107.0 932.6,106.7 939.7,106.1 946.8,105.3 953.9,104.5 961.0,103.5 968.1,102.5 975.2,101.4 982.3,100.3 989.4,99.0 996.5,97.8 1003.6,96.4 1010.7,95.1 1017.7,93.6 1024.8,92.2 1031.9,93.3 1039.0,94.3 1046.1,95.4 1053.2,96.4 1060.3,97.2 1067.4,97.7 1074.5,97.9 1081.6,98.2 1088.7,98.7 1095.8,99.2 1102.9,99.6 1110.0,99.8 1117.0,99.8 1124.1,99.8 1131.2,100.0 1138.3,100.3 1145.4,100.6 1152.5,100.7 1159.6,100.6 1166.7,100.4 1173.8,100.5 1180.9,100.7 1188.0,100.9 1195.1,101.0 1202.2,100.9 1209.3,100.7" fill="none" stroke="#1AA3C8" strokeWidth="1.8" strokeLinejoin="round" />
                  <circle cx="1033.3" cy="93.5" r="3.5" fill="#fff" stroke="#1AA3C8" strokeWidth="1.8" />
                  <polyline points="46.0,217.5 53.1,217.5 60.2,217.5 67.3,217.5 74.4,217.5 81.5,215.7 88.6,213.9 95.7,212.2 102.7,210.6 109.8,209.0 116.9,207.5 124.0,206.1 131.1,204.7 138.2,203.3 145.3,202.0 152.4,200.8 159.5,199.6 166.6,198.4 173.7,197.3 180.8,196.2 187.9,195.2 195.0,194.2 202.0,193.3 209.1,192.4 216.2,191.5 223.3,190.6 230.4,189.8 237.5,189.0 244.6,188.3 251.7,187.5 258.8,186.8 265.9,186.2 273.0,185.5 280.1,184.9 287.2,184.3 294.3,183.7 301.3,183.2 308.4,182.6 315.5,182.1 322.6,181.6 329.7,181.1 336.8,180.7 343.9,180.2 351.0,179.8 358.1,179.4 365.2,179.0 372.3,178.6 379.4,178.3 386.5,177.9 393.6,177.6 400.7,177.3 407.7,176.9 414.8,176.6 421.9,176.4 429.0,176.1 436.1,175.8 443.2,175.6 450.3,175.3 457.4,175.1 464.5,174.8 471.6,174.6 478.7,174.4 485.8,174.2 492.9,174.0 500.0,173.8 507.0,173.6 514.1,173.5 521.2,173.3 528.3,173.1 535.4,173.0 542.5,172.8 549.6,172.7 556.7,172.5 563.8,172.4 570.9,172.3 578.0,172.2 585.1,172.0 592.2,171.9 599.3,171.8 606.3,171.7 613.4,171.6 620.5,171.6 627.6,171.5 634.7,171.3 641.8,171.1 648.9,171.0 656.0,170.9 663.1,170.8 670.2,170.9 677.3,171.0 684.4,171.0 691.5,171.0 698.6,170.9 705.7,170.8 712.7,170.8 719.8,170.8 726.9,171.0 734.0,171.1 741.1,171.2 748.2,171.3 755.3,171.3 762.4,171.3 769.5,171.3 776.6,171.3 783.7,171.5 790.8,171.6 797.9,171.8 805.0,171.8 812.0,171.8 819.1,171.8 826.2,171.7 833.3,171.7 840.4,171.8 847.5,171.9 854.6,172.0 861.7,172.1 868.8,172.1 875.9,172.0 883.0,171.9 890.1,171.8 897.2,171.8 904.3,171.8 911.3,171.9 918.4,171.9 925.5,171.6 932.6,171.5 939.7,171.2 946.8,170.9 953.9,170.6 961.0,170.2 968.1,169.8 975.2,169.4 982.3,169.0 989.4,168.5 996.5,168.0 1003.6,167.5 1010.7,167.0 1017.7,166.4 1024.8,165.9 1031.9,166.3 1039.0,166.7 1046.1,167.1 1053.2,167.5 1060.3,167.8 1067.4,168.0 1074.5,168.1 1081.6,168.2 1088.7,168.4 1095.8,168.6 1102.9,168.7 1110.0,168.8 1117.0,168.8 1124.1,168.8 1131.2,168.9 1138.3,169.0 1145.4,169.1 1152.5,169.1 1159.6,169.1 1166.7,169.0 1173.8,169.0 1180.9,169.1 1188.0,169.2 1195.1,169.3 1202.2,169.2 1209.3,169.1" fill="none" stroke="#6E5BD0" strokeWidth="1.8" strokeLinejoin="round" />
                  <circle cx="1033.3" cy="166.4" r="3.5" fill="#fff" stroke="#6E5BD0" strokeWidth="1.8" />
                  <circle cx="1209.3" cy="83.2" r="3" fill="#16181D" />
                  <text x="1274" y="87.2" fontSize="11.5" fill="#16181D" fontFamily="JetBrains Mono, monospace" fontWeight="600">{"78.7"}</text>
                  <circle cx="1209.3" cy="100.7" r="3" fill="#1AA3C8" />
                  <text x="1274" y="104.7" fontSize="11.5" fill="#1AA3C8" fontFamily="JetBrains Mono, monospace" fontWeight="600">{"71.7"}</text>
                  <circle cx="1209.3" cy="169.1" r="3" fill="#6E5BD0" />
                  <text x="1274" y="173.1" fontSize="11.5" fill="#6E5BD0" fontFamily="JetBrains Mono, monospace" fontWeight="600">{"44.3"}</text>
                  <line x1="1033.3" y1="4" x2="1033.3" y2="230" stroke="#16181D" strokeWidth="1" />
                </svg>
              </div>
              <div style={css("border-top: 1px solid var(--line-soft); padding-top: 8px")}>
                <div style={css("display: flex; align-items: baseline; gap: 8px; padding: 0 0 2px 46px; font-size: 12px")}>
                  <span style={css("font-weight: 600")}>{tt("管式高温炉")}</span>
                  <span style={css("color: var(--muted)")}>{"℃"}</span>
                  <span style={css("display: inline-flex; align-items: center; gap: 5px; color: var(--text-2); margin-left: 8px")}>
                    <span style={css("width: 14px; border-top: 2px solid #E07A1F")}></span>
                    {tt("炉温")}
                  </span>
                  <span style={css("display: inline-flex; align-items: center; gap: 5px; color: var(--text-2); margin-left: 8px")}>
                    <span style={css("width: 14px; border-top: 2px dashed #9AA1AC")}></span>
                    {tt("设定")}
                  </span>
                  <span style={css("flex: 1")}></span>
                  <span style={css("font-size: 11px; color: var(--faint); padding-right: 8px")}>{tt("可以把左边的字段拖到这一格")}</span>
                </div>
                <svg width="1340" height="134" viewBox="0 0 1340 134" style={css("display: block")} aria-hidden="true">
                  <line x1="74.4" y1="8" x2="74.4" y2="128" stroke="#E2E4E9" strokeDasharray="2 3" />
                  <line x1="613.4" y1="8" x2="613.4" y2="128" stroke="#E2E4E9" strokeDasharray="2 3" />
                  <line x1="897.2" y1="8" x2="897.2" y2="128" stroke="#E2E4E9" strokeDasharray="2 3" />
                  <line x1="1067.4" y1="8" x2="1067.4" y2="128" stroke="#E2E4E9" strokeDasharray="2 3" />
                  <line x1="46" y1="128.0" x2="1266" y2="128.0" stroke="#EEF0F3" />
                  <text x="38" y="131.5" textAnchor="end" fontSize="10.5" fill="#9AA1AC" fontFamily="JetBrains Mono, monospace">{"0"}</text>
                  <line x1="46" y1="93.7" x2="1266" y2="93.7" stroke="#EEF0F3" />
                  <text x="38" y="97.2" textAnchor="end" fontSize="10.5" fill="#9AA1AC" fontFamily="JetBrains Mono, monospace">{"100"}</text>
                  <line x1="46" y1="59.4" x2="1266" y2="59.4" stroke="#EEF0F3" />
                  <text x="38" y="62.9" textAnchor="end" fontSize="10.5" fill="#9AA1AC" fontFamily="JetBrains Mono, monospace">{"200"}</text>
                  <line x1="46" y1="25.1" x2="1266" y2="25.1" stroke="#EEF0F3" />
                  <text x="38" y="28.6" textAnchor="end" fontSize="10.5" fill="#9AA1AC" fontFamily="JetBrains Mono, monospace">{"300"}</text>
                  <polyline points="46.0,119.4 53.1,114.7 60.2,110.2 67.3,105.8 74.4,101.7 81.5,97.8 88.6,94.1 95.7,90.5 102.7,87.1 109.8,83.9 116.9,80.8 124.0,77.9 131.1,75.1 138.2,72.4 145.3,69.9 152.4,67.5 159.5,65.2 166.6,63.0 173.7,60.9 180.8,58.9 187.9,57.0 195.0,55.1 202.0,53.4 209.1,51.8 216.2,50.2 223.3,48.7 230.4,47.3 237.5,45.9 244.6,44.6 251.7,43.4 258.8,42.2 265.9,41.1 273.0,40.0 280.1,39.0 287.2,38.0 294.3,37.1 301.3,36.2 308.4,35.4 315.5,34.6 322.6,33.8 329.7,33.1 336.8,32.4 343.9,31.7 351.0,31.1 358.1,30.5 365.2,29.9 372.3,29.4 379.4,28.8 386.5,28.3 393.6,27.9 400.7,27.4 407.7,27.0 414.8,26.6 421.9,26.2 429.0,25.8 436.1,25.5 443.2,25.1 450.3,24.8 457.4,24.5 464.5,24.2 471.6,23.9 478.7,23.7 485.8,23.4 492.9,23.2 500.0,22.9 507.0,22.7 514.1,22.5 521.2,22.3 528.3,22.1 535.4,22.0 542.5,21.8 549.6,21.6 556.7,21.5 563.8,21.3 570.9,21.2 578.0,21.0 585.1,20.9 592.2,20.8 599.3,20.7 606.3,20.6 613.4,20.4 620.5,20.3 627.6,20.2 634.7,20.2 641.8,20.1 648.9,20.0 656.0,19.9 663.1,19.8 670.2,18.3 677.3,18.4 684.4,18.4 691.5,18.5 698.6,18.5 705.7,18.5 712.7,18.5 719.8,18.5 726.9,18.5 734.0,18.4 741.1,18.4 748.2,18.4 755.3,18.3 762.4,18.3 769.5,18.2 776.6,18.2 783.7,18.2 790.8,18.2 797.9,18.2 805.0,18.2 812.0,18.2 819.1,18.2 826.2,18.2 833.3,18.2 840.4,18.3 847.5,18.3 854.6,18.3 861.7,18.3 868.8,18.3 875.9,18.4 883.0,18.4 890.1,18.4 897.2,18.4 904.3,18.3 911.3,18.3 918.4,18.3 925.5,18.3 932.6,18.3 939.7,18.3 946.8,18.3 953.9,18.3 961.0,18.2 968.1,18.2 975.2,18.2 982.3,18.2 989.4,18.2 996.5,18.3 1003.6,18.3 1010.7,18.3 1017.7,18.3 1024.8,18.3 1031.9,18.3 1039.0,18.3 1046.1,18.3 1053.2,18.3 1060.3,18.3 1067.4,18.3 1074.5,18.3 1081.6,18.3 1088.7,18.3 1095.8,18.3 1102.9,18.3 1110.0,18.3 1117.0,18.3 1124.1,18.3 1131.2,18.3 1138.3,18.3 1145.4,18.3 1152.5,18.3 1159.6,18.3 1166.7,18.3 1173.8,18.3 1180.9,18.3 1188.0,18.3 1195.1,18.3 1202.2,18.3 1209.3,18.3" fill="none" stroke="#E07A1F" strokeWidth="1.8" strokeLinejoin="round" />
                  <circle cx="1033.3" cy="18.3" r="3.5" fill="#fff" stroke="#E07A1F" strokeWidth="1.8" />
                  <polyline points="46.0,18.3 53.1,18.3 60.2,18.3 67.3,18.3 74.4,18.3 81.5,18.3 88.6,18.3 95.7,18.3 102.7,18.3 109.8,18.3 116.9,18.3 124.0,18.3 131.1,18.3 138.2,18.3 145.3,18.3 152.4,18.3 159.5,18.3 166.6,18.3 173.7,18.3 180.8,18.3 187.9,18.3 195.0,18.3 202.0,18.3 209.1,18.3 216.2,18.3 223.3,18.3 230.4,18.3 237.5,18.3 244.6,18.3 251.7,18.3 258.8,18.3 265.9,18.3 273.0,18.3 280.1,18.3 287.2,18.3 294.3,18.3 301.3,18.3 308.4,18.3 315.5,18.3 322.6,18.3 329.7,18.3 336.8,18.3 343.9,18.3 351.0,18.3 358.1,18.3 365.2,18.3 372.3,18.3 379.4,18.3 386.5,18.3 393.6,18.3 400.7,18.3 407.7,18.3 414.8,18.3 421.9,18.3 429.0,18.3 436.1,18.3 443.2,18.3 450.3,18.3 457.4,18.3 464.5,18.3 471.6,18.3 478.7,18.3 485.8,18.3 492.9,18.3 500.0,18.3 507.0,18.3 514.1,18.3 521.2,18.3 528.3,18.3 535.4,18.3 542.5,18.3 549.6,18.3 556.7,18.3 563.8,18.3 570.9,18.3 578.0,18.3 585.1,18.3 592.2,18.3 599.3,18.3 606.3,18.3 613.4,18.3 620.5,18.3 627.6,18.3 634.7,18.3 641.8,18.3 648.9,18.3 656.0,18.3 663.1,18.3 670.2,18.3 677.3,18.3 684.4,18.3 691.5,18.3 698.6,18.3 705.7,18.3 712.7,18.3 719.8,18.3 726.9,18.3 734.0,18.3 741.1,18.3 748.2,18.3 755.3,18.3 762.4,18.3 769.5,18.3 776.6,18.3 783.7,18.3 790.8,18.3 797.9,18.3 805.0,18.3 812.0,18.3 819.1,18.3 826.2,18.3 833.3,18.3 840.4,18.3 847.5,18.3 854.6,18.3 861.7,18.3 868.8,18.3 875.9,18.3 883.0,18.3 890.1,18.3 897.2,18.3 904.3,18.3 911.3,18.3 918.4,18.3 925.5,18.3 932.6,18.3 939.7,18.3 946.8,18.3 953.9,18.3 961.0,18.3 968.1,18.3 975.2,18.3 982.3,18.3 989.4,18.3 996.5,18.3 1003.6,18.3 1010.7,18.3 1017.7,18.3 1024.8,18.3 1031.9,18.3 1039.0,18.3 1046.1,18.3 1053.2,18.3 1060.3,18.3 1067.4,18.3 1074.5,18.3 1081.6,18.3 1088.7,18.3 1095.8,18.3 1102.9,18.3 1110.0,18.3 1117.0,18.3 1124.1,18.3 1131.2,18.3 1138.3,18.3 1145.4,18.3 1152.5,18.3 1159.6,18.3 1166.7,18.3 1173.8,18.3 1180.9,18.3 1188.0,18.3 1195.1,18.3 1202.2,18.3 1209.3,18.3" fill="none" stroke="#9AA1AC" strokeWidth="1.4" strokeLinejoin="round" strokeDasharray="5 4" />
                  <circle cx="1033.3" cy="18.3" r="3.5" fill="#fff" stroke="#9AA1AC" strokeWidth="1.8" />
                  <circle cx="1209.3" cy="18.3" r="3" fill="#9AA1AC" />
                  <text x="1274" y="22.3" fontSize="11.5" fill="#9AA1AC" fontFamily="JetBrains Mono, monospace" fontWeight="600">{"320"}</text>
                  <circle cx="1209.3" cy="18.3" r="3" fill="#E07A1F" />
                  <text x="1274" y="37.3" fontSize="11.5" fill="#E07A1F" fontFamily="JetBrains Mono, monospace" fontWeight="600">{"320"}</text>
                  <line x1="1033.3" y1="8" x2="1033.3" y2="128" stroke="#16181D" strokeWidth="1" />
                </svg>
              </div>
              <div style={css("border-top: 1px solid var(--line-soft); padding-top: 8px")}>
                <div style={css("display: flex; align-items: baseline; gap: 8px; padding: 0 0 2px 46px; font-size: 12px")}>
                  <span style={css("font-weight: 600")}>{tt("碳化硅 背压")}</span>
                  <span style={css("color: var(--muted)")}>{"Bar"}</span>
                  <span style={css("display: inline-flex; align-items: center; gap: 5px; color: var(--text-2); margin-left: 8px")}>
                    <span style={css("width: 14px; border-top: 2px solid #3F6FB5")}></span>
                    {tt("背压")}
                  </span>
                  <span style={css("flex: 1")}></span>
                  <span style={css("font-size: 11px; color: var(--faint); padding-right: 8px")}>{tt("可以把左边的字段拖到这一格")}</span>
                </div>
                <svg width="1340" height="94" viewBox="0 0 1340 94" style={css("display: block")} aria-hidden="true">
                  <line x1="74.4" y1="8" x2="74.4" y2="88" stroke="#E2E4E9" strokeDasharray="2 3" />
                  <line x1="613.4" y1="8" x2="613.4" y2="88" stroke="#E2E4E9" strokeDasharray="2 3" />
                  <line x1="897.2" y1="8" x2="897.2" y2="88" stroke="#E2E4E9" strokeDasharray="2 3" />
                  <line x1="1067.4" y1="8" x2="1067.4" y2="88" stroke="#E2E4E9" strokeDasharray="2 3" />
                  <line x1="46" y1="88.0" x2="1266" y2="88.0" stroke="#EEF0F3" />
                  <text x="38" y="91.5" textAnchor="end" fontSize="10.5" fill="#9AA1AC" fontFamily="JetBrains Mono, monospace">{"0"}</text>
                  <line x1="46" y1="48.0" x2="1266" y2="48.0" stroke="#EEF0F3" />
                  <text x="38" y="51.5" textAnchor="end" fontSize="10.5" fill="#9AA1AC" fontFamily="JetBrains Mono, monospace">{"2"}</text>
                  <line x1="46" y1="8.0" x2="1266" y2="8.0" stroke="#EEF0F3" />
                  <text x="38" y="11.5" textAnchor="end" fontSize="10.5" fill="#9AA1AC" fontFamily="JetBrains Mono, monospace">{"4"}</text>
                  <polyline points="46.0,88.0 53.1,88.0 60.2,27.1 67.3,26.9 74.4,26.8 81.5,27.0 88.6,27.3 95.7,27.8 102.7,28.3 109.8,28.8 116.9,29.1 124.0,29.2 131.1,29.1 138.2,28.8 145.3,28.4 152.4,27.9 159.5,27.4 166.6,27.0 173.7,26.8 180.8,26.8 187.9,27.0 195.0,27.4 202.0,27.9 209.1,28.4 216.2,28.8 223.3,29.1 230.4,29.2 237.5,29.1 244.6,28.7 251.7,28.3 258.8,27.8 265.9,27.3 273.0,27.0 280.1,26.8 287.2,26.9 294.3,27.1 301.3,27.5 308.4,28.0 315.5,28.5 322.6,28.9 329.7,29.2 336.8,29.2 343.9,29.0 351.0,28.7 358.1,28.2 365.2,27.7 372.3,27.2 379.4,26.9 386.5,26.8 393.6,26.9 400.7,27.2 407.7,27.6 414.8,28.1 421.9,28.6 429.0,29.0 436.1,29.2 443.2,29.2 450.3,28.9 457.4,28.6 464.5,28.1 471.6,27.6 478.7,27.1 485.8,26.9 492.9,26.8 500.0,26.9 507.0,27.3 514.1,27.7 521.2,28.2 528.3,28.7 535.4,29.0 542.5,29.2 549.6,29.1 556.7,28.9 563.8,28.5 570.9,28.0 578.0,27.5 585.1,27.1 592.2,26.8 599.3,26.8 606.3,27.0 613.4,27.4 620.5,27.8 627.6,28.3 634.7,28.8 641.8,29.1 648.9,29.2 656.0,29.1 663.1,28.8 670.2,28.4 677.3,27.8 684.4,27.4 691.5,27.0 698.6,26.8 705.7,26.8 712.7,27.1 719.8,27.5 726.9,28.0 734.0,28.4 741.1,28.9 748.2,29.1 755.3,29.2 762.4,29.0 769.5,28.7 776.6,28.2 783.7,27.7 790.8,27.3 797.9,26.9 805.0,26.8 812.0,26.9 819.1,27.1 826.2,27.6 833.3,28.1 840.4,28.5 847.5,28.9 854.6,29.2 861.7,29.2 868.8,29.0 875.9,28.6 883.0,28.1 890.1,27.6 897.2,27.2 904.3,26.9 911.3,26.8 918.4,26.9 925.5,27.2 932.6,27.7 939.7,28.2 946.8,28.6 953.9,29.0 961.0,29.2 968.1,29.2 975.2,28.9 982.3,28.5 989.4,28.0 996.5,27.5 1003.6,27.1 1010.7,26.9 1017.7,24.4 1024.8,24.6 1031.9,24.9 1039.0,25.4 1046.1,25.9 1053.2,26.3 1060.3,26.7 1067.4,26.8 1074.5,26.7 1081.6,26.4 1088.7,26.0 1095.8,27.9 1102.9,27.4 1110.0,27.0 1117.0,26.8 1124.1,26.8 1131.2,27.0 1138.3,27.4 1145.4,27.9 1152.5,28.4 1159.6,28.8 1166.7,29.1 1173.8,29.2 1180.9,29.1 1188.0,28.8 1195.1,28.3 1202.2,27.8 1209.3,27.3" fill="none" stroke="#3F6FB5" strokeWidth="1.8" strokeLinejoin="round" />
                  <circle cx="1033.3" cy="25.0" r="3.5" fill="#fff" stroke="#3F6FB5" strokeWidth="1.8" />
                  <circle cx="1209.3" cy="27.3" r="3" fill="#3F6FB5" />
                  <text x="1274" y="31.3" fontSize="11.5" fill="#3F6FB5" fontFamily="JetBrains Mono, monospace" fontWeight="600">{"3.03"}</text>
                  <line x1="1033.3" y1="8" x2="1033.3" y2="88" stroke="#16181D" strokeWidth="1" />
                </svg>
              </div>
              <div style={css("border-top: 1px solid var(--line-soft); padding-top: 8px")}>
                <div style={css("display: flex; align-items: baseline; gap: 8px; padding: 0 0 2px 46px; font-size: 12px")}>
                  <span style={css("font-weight: 600")}>{tt("柱塞泵 流速")}</span>
                  <span style={css("color: var(--muted)")}>{"mL/min"}</span>
                  <span style={css("display: inline-flex; align-items: center; gap: 5px; color: var(--text-2); margin-left: 8px")}>
                    <span style={css("width: 14px; border-top: 2px solid #1D9E75")}></span>
                    {tt("流速")}
                  </span>
                  <span style={css("flex: 1")}></span>
                  <span style={css("font-size: 11px; color: var(--faint); padding-right: 8px")}>{tt("可以把左边的字段拖到这一格")}</span>
                </div>
                <svg width="1340" height="94" viewBox="0 0 1340 94" style={css("display: block")} aria-hidden="true">
                  <line x1="74.4" y1="8" x2="74.4" y2="88" stroke="#E2E4E9" strokeDasharray="2 3" />
                  <line x1="613.4" y1="8" x2="613.4" y2="88" stroke="#E2E4E9" strokeDasharray="2 3" />
                  <line x1="897.2" y1="8" x2="897.2" y2="88" stroke="#E2E4E9" strokeDasharray="2 3" />
                  <line x1="1067.4" y1="8" x2="1067.4" y2="88" stroke="#E2E4E9" strokeDasharray="2 3" />
                  <line x1="46" y1="88.0" x2="1266" y2="88.0" stroke="#EEF0F3" />
                  <text x="38" y="91.5" textAnchor="end" fontSize="10.5" fill="#9AA1AC" fontFamily="JetBrains Mono, monospace">{"1.6"}</text>
                  <line x1="46" y1="61.3" x2="1266" y2="61.3" stroke="#EEF0F3" />
                  <text x="38" y="64.8" textAnchor="end" fontSize="10.5" fill="#9AA1AC" fontFamily="JetBrains Mono, monospace">{"1.8"}</text>
                  <line x1="46" y1="34.7" x2="1266" y2="34.7" stroke="#EEF0F3" />
                  <text x="38" y="38.2" textAnchor="end" fontSize="10.5" fill="#9AA1AC" fontFamily="JetBrains Mono, monospace">{"2"}</text>
                  <line x1="46" y1="8.0" x2="1266" y2="8.0" stroke="#EEF0F3" />
                  <text x="38" y="11.5" textAnchor="end" fontSize="10.5" fill="#9AA1AC" fontFamily="JetBrains Mono, monospace">{"2.2"}</text>
                  <polyline points="46.0,34.7 53.1,34.7 53.1,34.7 60.2,34.7 60.2,34.7 67.3,34.7 67.3,34.7 74.4,34.7 74.4,34.7 81.5,34.7 81.5,34.7 88.6,34.7 88.6,34.7 95.7,34.7 95.7,34.7 102.7,34.7 102.7,34.7 109.8,34.7 109.8,34.7 116.9,34.7 116.9,34.7 124.0,34.7 124.0,34.7 131.1,34.7 131.1,34.7 138.2,34.7 138.2,34.7 145.3,34.7 145.3,34.7 152.4,34.7 152.4,34.7 159.5,34.7 159.5,34.7 166.6,34.7 166.6,34.7 173.7,34.7 173.7,34.7 180.8,34.7 180.8,34.7 187.9,34.7 187.9,34.7 195.0,34.7 195.0,34.7 202.0,34.7 202.0,34.7 209.1,34.7 209.1,34.7 216.2,34.7 216.2,34.7 223.3,34.7 223.3,34.7 230.4,34.7 230.4,34.7 237.5,34.7 237.5,34.7 244.6,34.7 244.6,34.7 251.7,34.7 251.7,34.7 258.8,34.7 258.8,34.7 265.9,34.7 265.9,34.7 273.0,34.7 273.0,34.7 280.1,34.7 280.1,34.7 287.2,34.7 287.2,34.7 294.3,34.7 294.3,34.7 301.3,34.7 301.3,34.7 308.4,34.7 308.4,34.7 315.5,34.7 315.5,34.7 322.6,34.7 322.6,34.7 329.7,34.7 329.7,34.7 336.8,34.7 336.8,34.7 343.9,34.7 343.9,34.7 351.0,34.7 351.0,34.7 358.1,34.7 358.1,34.7 365.2,34.7 365.2,34.7 372.3,34.7 372.3,34.7 379.4,34.7 379.4,34.7 386.5,34.7 386.5,34.7 393.6,34.7 393.6,34.7 400.7,34.7 400.7,34.7 407.7,34.7 407.7,34.7 414.8,34.7 414.8,34.7 421.9,34.7 421.9,34.7 429.0,34.7 429.0,34.7 436.1,34.7 436.1,34.7 443.2,34.7 443.2,34.7 450.3,34.7 450.3,34.7 457.4,34.7 457.4,34.7 464.5,34.7 464.5,34.7 471.6,34.7 471.6,34.7 478.7,34.7 478.7,34.7 485.8,34.7 485.8,34.7 492.9,34.7 492.9,34.7 500.0,34.7 500.0,34.7 507.0,34.7 507.0,34.7 514.1,34.7 514.1,34.7 521.2,34.7 521.2,34.7 528.3,34.7 528.3,34.7 535.4,34.7 535.4,34.7 542.5,34.7 542.5,34.7 549.6,34.7 549.6,34.7 556.7,34.7 556.7,34.7 563.8,34.7 563.8,34.7 570.9,34.7 570.9,34.7 578.0,34.7 578.0,34.7 585.1,34.7 585.1,34.7 592.2,34.7 592.2,34.7 599.3,34.7 599.3,34.7 606.3,34.7 606.3,34.7 613.4,34.7 613.4,34.7 620.5,34.7 620.5,34.7 627.6,34.7 627.6,34.7 634.7,34.7 634.7,34.7 641.8,34.7 641.8,34.7 648.9,34.7 648.9,34.7 656.0,34.7 656.0,34.7 663.1,34.7 663.1,34.7 670.2,34.7 670.2,34.7 677.3,34.7 677.3,34.7 684.4,34.7 684.4,34.7 691.5,34.7 691.5,34.7 698.6,34.7 698.6,34.7 705.7,34.7 705.7,34.7 712.7,34.7 712.7,34.7 719.8,34.7 719.8,34.7 726.9,34.7 726.9,34.7 734.0,34.7 734.0,34.7 741.1,34.7 741.1,34.7 748.2,34.7 748.2,34.7 755.3,34.7 755.3,34.7 762.4,34.7 762.4,34.7 769.5,34.7 769.5,34.7 776.6,34.7 776.6,34.7 783.7,34.7 783.7,34.7 790.8,34.7 790.8,34.7 797.9,34.7 797.9,34.7 805.0,34.7 805.0,34.7 812.0,34.7 812.0,34.7 819.1,34.7 819.1,34.7 826.2,34.7 826.2,34.7 833.3,34.7 833.3,34.7 840.4,34.7 840.4,34.7 847.5,34.7 847.5,34.7 854.6,34.7 854.6,34.7 861.7,34.7 861.7,34.7 868.8,34.7 868.8,34.7 875.9,34.7 875.9,34.7 883.0,34.7 883.0,34.7 890.1,34.7 890.1,34.7 897.2,34.7 897.2,34.7 904.3,34.7 904.3,34.7 911.3,34.7 911.3,34.7 918.4,34.7 918.4,34.7 925.5,34.7 925.5,34.7 932.6,34.7 932.6,34.7 939.7,34.7 939.7,34.7 946.8,34.7 946.8,34.7 953.9,34.7 953.9,34.7 961.0,34.7 961.0,34.7 968.1,34.7 968.1,34.7 975.2,34.7 975.2,34.7 982.3,34.7 982.3,34.7 989.4,34.7 989.4,34.7 996.5,34.7 996.5,34.7 1003.6,34.7 1003.6,34.7 1010.7,34.7 1010.7,34.7 1017.7,34.7 1017.7,34.7 1024.8,34.7 1024.8,34.7 1031.9,34.7 1031.9,61.3 1039.0,61.3 1039.0,61.3 1046.1,61.3 1046.1,61.3 1053.2,61.3 1053.2,61.3 1060.3,61.3 1060.3,61.3 1067.4,61.3 1067.4,61.3 1074.5,61.3 1074.5,61.3 1081.6,61.3 1081.6,61.3 1088.7,61.3 1088.7,61.3 1095.8,61.3 1095.8,61.3 1102.9,61.3 1102.9,61.3 1110.0,61.3 1110.0,61.3 1117.0,61.3 1117.0,61.3 1124.1,61.3 1124.1,61.3 1131.2,61.3 1131.2,61.3 1138.3,61.3 1138.3,61.3 1145.4,61.3 1145.4,61.3 1152.5,61.3 1152.5,61.3 1159.6,61.3 1159.6,61.3 1166.7,61.3 1166.7,61.3 1173.8,61.3 1173.8,61.3 1180.9,61.3 1180.9,61.3 1188.0,61.3 1188.0,61.3 1195.1,61.3 1195.1,61.3 1202.2,61.3 1202.2,61.3 1209.3,61.3 1209.3,61.3" fill="none" stroke="#1D9E75" strokeWidth="1.8" strokeLinejoin="round" />
                  <circle cx="1033.3" cy="61.3" r="3.5" fill="#fff" stroke="#1D9E75" strokeWidth="1.8" />
                  <circle cx="1209.3" cy="61.3" r="3" fill="#1D9E75" />
                  <text x="1274" y="65.3" fontSize="11.5" fill="#1D9E75" fontFamily="JetBrains Mono, monospace" fontWeight="600">{"1.800"}</text>
                  <line x1="1033.3" y1="8" x2="1033.3" y2="88" stroke="#16181D" strokeWidth="1" />
                </svg>
              </div>
              <svg width="1340" height="22" style={css("display: block; border-top: 1px solid var(--line-soft)")} aria-hidden="true">
                <text x="46.0" y="14" textAnchor="middle" fontSize="10.5" fill="#9AA1AC" fontFamily="JetBrains Mono, monospace">{"14:02"}</text>
                <text x="273.0" y="14" textAnchor="middle" fontSize="10.5" fill="#9AA1AC" fontFamily="JetBrains Mono, monospace">{"14:10"}</text>
                <text x="556.7" y="14" textAnchor="middle" fontSize="10.5" fill="#9AA1AC" fontFamily="JetBrains Mono, monospace">{"14:20"}</text>
                <text x="840.4" y="14" textAnchor="middle" fontSize="10.5" fill="#9AA1AC" fontFamily="JetBrains Mono, monospace">{"14:30"}</text>
                <text x="1124.1" y="14" textAnchor="middle" fontSize="10.5" fill="#9AA1AC" fontFamily="JetBrains Mono, monospace">{"14:40"}</text>
                <rect x="1001.3" y="1" width="64" height="18" rx="4" fill="#16181D" />
                <text x="1033.3" y="14" textAnchor="middle" fontSize="10.5" fill="#fff" fontFamily="JetBrains Mono, monospace">{"14:36:48"}</text>
                <text x="1209.3" y="14" textAnchor="middle" fontSize="10.5" fill="#1D9E75" fontFamily="JetBrains Mono, monospace" fontWeight="600">{tt("现在")}</text>
              </svg>
              <div style={css("position: absolute; left: 823px; top: 150px; width: 196px; padding: 10px 12px; background: #fff; border-radius: 12px; box-shadow: 0 12px 30px -10px rgba(16,24,40,0.25), 0 0 0 1px rgba(16,24,40,0.06); font-size: 12px; z-index: 3")}>
                <div style={css("display: flex; justify-content: space-between; padding-bottom: 6px; border-bottom: 1px solid var(--line-soft); margin-bottom: 4px")}>
                  <b className="mono">{"14:36:48"}</b>
                  <span style={css("color: var(--muted)")}>{tt("第 1 遍")}</span>
                </div>
                <div style={css("display: flex; align-items: center; gap: 6px; line-height: 22px")}>
                  <span style={css("width: 10px; border-top: 2px solid #16181D")}></span>
                  <span style={css("color: var(--muted)")}>{"T1"}</span>
                  <span style={css("flex: 1")}></span>
                  <b className="mono" style={css("color: #C42626")}>{"82.0"}</b>
                  <span style={css("color: var(--faint); width: 44px")}>{"℃"}</span>
                </div>
                <div style={css("display: flex; align-items: center; gap: 6px; line-height: 22px")}>
                  <span style={css("width: 10px; border-top: 2px solid #1AA3C8")}></span>
                  <span style={css("color: var(--muted)")}>{"T2"}</span>
                  <span style={css("flex: 1")}></span>
                  <b className="mono" style={css("color: #16181D")}>{"74.8"}</b>
                  <span style={css("color: var(--faint); width: 44px")}>{"℃"}</span>
                </div>
                <div style={css("display: flex; align-items: center; gap: 6px; line-height: 22px")}>
                  <span style={css("width: 10px; border-top: 2px solid #6E5BD0")}></span>
                  <span style={css("color: var(--muted)")}>{"T3"}</span>
                  <span style={css("flex: 1")}></span>
                  <b className="mono" style={css("color: #16181D")}>{"45.5"}</b>
                  <span style={css("color: var(--faint); width: 44px")}>{"℃"}</span>
                </div>
                <div style={css("display: flex; align-items: center; gap: 6px; line-height: 22px")}>
                  <span style={css("width: 10px; border-top: 2px solid #E07A1F")}></span>
                  <span style={css("color: var(--muted)")}>{tt("炉温")}</span>
                  <span style={css("flex: 1")}></span>
                  <b className="mono" style={css("color: #16181D")}>{"320"}</b>
                  <span style={css("color: var(--faint); width: 44px")}>{"℃"}</span>
                </div>
                <div style={css("display: flex; align-items: center; gap: 6px; line-height: 22px")}>
                  <span style={css("width: 10px; border-top: 2px solid #3F6FB5")}></span>
                  <span style={css("color: var(--muted)")}>{tt("背压")}</span>
                  <span style={css("flex: 1")}></span>
                  <b className="mono" style={css("color: #16181D")}>{"3.12"}</b>
                  <span style={css("color: var(--faint); width: 44px")}>{"Bar"}</span>
                </div>
                <div style={css("display: flex; align-items: center; gap: 6px; line-height: 22px")}>
                  <span style={css("width: 10px; border-top: 2px solid #1D9E75")}></span>
                  <span style={css("color: var(--muted)")}>{tt("流速")}</span>
                  <span style={css("flex: 1")}></span>
                  <b className="mono" style={css("color: #16181D")}>{"1.800"}</b>
                  <span style={css("color: var(--faint); width: 44px")}>{"mL/min"}</span>
                </div>
                <div style={css("font-size: 11px; color: var(--muted); margin-top: 4px; padding-top: 6px; border-top: 1px solid var(--line-soft)")}>{tt("14:36 流速 2.000 → 1.800（如果 T1 > 80）")}</div>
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
