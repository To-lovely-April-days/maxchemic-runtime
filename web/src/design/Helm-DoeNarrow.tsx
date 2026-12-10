// @ts-nocheck
// 由 tools/dc2tsx.py 从设计稿画板「Helm-DoeNarrow.dc.html」生成，之后可手改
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
            <div className="muted" style={css("font-size: 11px")}>{tt("DOE / 升温后连续反应")}</div>
            <div style={css("display: flex; align-items: baseline; gap: 10px")}>
              <span style={css("font-size: 20px; font-weight: 600")}>{tt("找升温后连续反应的最高收率")}</span>
              <span style={css("font-size: 13px; color: var(--text); font-weight: 600")}>{tt("做完了")}</span>
              <span className="muted mono" style={css("font-size: 12px")}>{tt("16 / 20 次 · 最后 3 次都没超过第 13 次，张工提前停了 · 用了 14 h 05 min")}</span>
            </div>
          </div>
          <span style={css("flex: 1")}></span>
          <button type="button" className="link" style={css("color: var(--text); font-size: 12.5px")}>
            <span className="ms" aria-hidden="true" style={css("font-size: 15px;")}>{"description"}</span>
            {tt("导出报告")}
          </button>
          <button type="button" className="btn line">
            <span className="ms" aria-hidden="true" style={css("font-size: 18px;")}>{"zoom_in"}</span>
            {tt("缩小范围再做一轮")}
          </button>
          <button type="button" className="btn primary" style={css("background: var(--text)")}>
            <span className="ms" aria-hidden="true" style={css("font-size: 18px;")}>{"edit_note"}</span>
            {tt("把最好的参数写回流程")}
          </button>
        </section>
        <div className="row" style={css("flex: 1 1 auto; min-height: 0; align-items: stretch")}>
          <section className="card" style={css("width: 360px; flex: none; display: flex; flex-direction: column; min-height: 0")}>
            <div style={css("display: flex; align-items: baseline; gap: 8px")}>
              <h3 style={css("margin: 0")}>{tt("最好的一次")}</h3>
              <span className="muted" style={css("font-size: 12px")}>{tt("第 13 次")}</span>
            </div>
            <div style={css("display: flex; align-items: baseline; gap: 10px; margin: 10px 0 4px")}>
              <span style={css("font-family: Poppins, 'Noto Sans SC', sans-serif; font-variant-numeric: tabular-nums; letter-spacing: -0.02em; font-size: 52px; font-weight: 500; line-height: 1")}>{"82.6"}</span>
              <span style={css("font-size: 16px; color: var(--muted)")}>{tt("% 收率")}</span>
            </div>
            <div style={css("font-size: 12.5px; color: var(--text-2); margin-bottom: 8px")}>
              {tt("比原来的流程高")}{" "}
              <b className="mono" style={css("color: var(--text)")}>{"12.2"}</b>
              {" "}{tt("个点 · 原来 70.4 %")}
            </div>
            <div style={css("display: flex; font-size: 11px; color: var(--faint); justify-content: flex-end; padding-bottom: 2px")}>{tt("原来")}</div>
            <div style={css("padding: 10px 0; border-bottom: 1px solid var(--line-soft); display: flex; align-items: baseline; gap: 8px")}>
              <span style={css("font-size: 12.5px; color: var(--muted); width: 72px")}>{tt("目标炉温")}</span>
              <span style={css("font-family: Poppins, 'Noto Sans SC', sans-serif; font-variant-numeric: tabular-nums; letter-spacing: -0.02em; font-size: 24px; font-weight: 500")}>{"336"}</span>
              <span style={css("font-size: 12px; color: var(--muted)")}>{"℃"}</span>
              <span style={css("flex: 1")}></span>
              <span className="mono" style={css("font-size: 11.5px; color: var(--faint)")}>{"320"}</span>
            </div>
            <div style={css("padding: 10px 0; border-bottom: 1px solid var(--line-soft); display: flex; align-items: baseline; gap: 8px")}>
              <span style={css("font-size: 12.5px; color: var(--muted); width: 72px")}>{tt("流速")}</span>
              <span style={css("font-family: Poppins, 'Noto Sans SC', sans-serif; font-variant-numeric: tabular-nums; letter-spacing: -0.02em; font-size: 24px; font-weight: 500")}>{"1.620"}</span>
              <span style={css("font-size: 12px; color: var(--muted)")}>{"mL/min"}</span>
              <span style={css("flex: 1")}></span>
              <span className="mono" style={css("font-size: 11.5px; color: var(--faint)")}>{"2.000"}</span>
            </div>
            <div style={css("padding: 10px 0; border-bottom: 1px solid var(--line-soft); display: flex; align-items: baseline; gap: 8px")}>
              <span style={css("font-size: 12.5px; color: var(--muted); width: 72px")}>{tt("背压")}</span>
              <span style={css("font-family: Poppins, 'Noto Sans SC', sans-serif; font-variant-numeric: tabular-nums; letter-spacing: -0.02em; font-size: 24px; font-weight: 500")}>{"3.70"}</span>
              <span style={css("font-size: 12px; color: var(--muted)")}>{"Bar"}</span>
              <span style={css("flex: 1")}></span>
              <span className="mono" style={css("font-size: 11.5px; color: var(--faint)")}>{"3.00"}</span>
            </div>
            <div style={css("padding: 10px 0; border-bottom: 1px solid var(--line-soft); display: flex; align-items: baseline; gap: 8px")}>
              <span style={css("font-size: 12.5px; color: var(--muted); width: 72px")}>{tt("等待时长")}</span>
              <span style={css("font-family: Poppins, 'Noto Sans SC', sans-serif; font-variant-numeric: tabular-nums; letter-spacing: -0.02em; font-size: 24px; font-weight: 500")}>{"10"}</span>
              <span style={css("font-size: 12px; color: var(--muted)")}>{"min"}</span>
              <span style={css("flex: 1")}></span>
              <span className="mono" style={css("font-size: 11.5px; color: var(--faint)")}>{"10"}</span>
            </div>
            <div style={css("margin-top: 14px; font-size: 12.5px; font-weight: 600")}>{tt("模型算的最好点")}</div>
            <div style={css("display: flex; align-items: baseline; gap: 10px; padding: 7px 0; border-bottom: 1px solid var(--line-soft); font-size: 12.5px")}>
              <span style={css("color: var(--muted); white-space: nowrap")}>{tt("在")}</span>
              <span style={css("flex: 1")}></span>
              <span style={css("color: var(--text); font-weight: 500; text-align: right")}><span className="mono">{"338 ℃ · 1.580 · 3.80 · 10 min"}</span></span>
            </div>
            <div style={css("display: flex; align-items: baseline; gap: 10px; padding: 7px 0; border-bottom: 1px solid var(--line-soft); font-size: 12.5px")}>
              <span style={css("color: var(--muted); white-space: nowrap")}>{tt("预计收率")}</span>
              <span style={css("flex: 1")}></span>
              <span style={css("color: var(--text); font-weight: 500; text-align: right")}><span className="mono">{"83.1 ± 1.8 %"}</span></span>
            </div>
            <div style={css("font-size: 11.5px; color: var(--faint); margin-top: 8px; line-height: 1.5")}>{tt("和第 13 次很近。写回流程之前，建议在这一点再跑 2 次确认能复现。")}</div>
            <span style={css("flex: 1")}></span>
            <button type="button" className="btn line" style={css("justify-content: center; margin-top: 12px")}>
              <span className="ms" aria-hidden="true" style={css("font-size: 18px;")}>{"replay"}</span>
              {tt("在最好点再跑 2 次")}
            </button>
          </section>
          <section className="card" style={css("flex: 1; min-width: 0; display: flex; flex-direction: column; min-height: 0")}>
            <div style={css("display: flex; align-items: baseline; gap: 8px")}>
              <h3 style={css("margin: 0")}>{tt("每个变量影响多大")}</h3>
              <span className="muted" style={css("font-size: 12px")}>{tt("收率的变化有多少是它带来的")}</span>
            </div>
            <div style={css("margin-top: 6px; padding-bottom: 12px; border-bottom: 1px solid var(--line)")}>
              <div style={css("display: grid; grid-template-columns: 80px 1fr 44px; align-items: center; gap: 12px; padding: 7px 0; font-size: 12.5px")}>
                <span>{tt("目标炉温")}</span>
                <span style={css("height: 10px; border-radius: 5px; background: #EEF0F3; position: relative")}>
                  <span style={css("position: absolute; left: 0; top: 0; bottom: 0; width: 92%; border-radius: 5px; background: #16181D")}></span>
                </span>
                <b className="mono" style={css("text-align: right")}>{"46%"}</b>
              </div>
              <div style={css("display: grid; grid-template-columns: 80px 1fr 44px; align-items: center; gap: 12px; padding: 7px 0; font-size: 12.5px")}>
                <span>{tt("流速")}</span>
                <span style={css("height: 10px; border-radius: 5px; background: #EEF0F3; position: relative")}>
                  <span style={css("position: absolute; left: 0; top: 0; bottom: 0; width: 62%; border-radius: 5px; background: #4B5160")}></span>
                </span>
                <b className="mono" style={css("text-align: right")}>{"31%"}</b>
              </div>
              <div style={css("display: grid; grid-template-columns: 80px 1fr 44px; align-items: center; gap: 12px; padding: 7px 0; font-size: 12.5px")}>
                <span>{tt("背压")}</span>
                <span style={css("height: 10px; border-radius: 5px; background: #EEF0F3; position: relative")}>
                  <span style={css("position: absolute; left: 0; top: 0; bottom: 0; width: 30%; border-radius: 5px; background: #9AA1AC")}></span>
                </span>
                <b className="mono" style={css("text-align: right")}>{"15%"}</b>
              </div>
              <div style={css("display: grid; grid-template-columns: 80px 1fr 44px; align-items: center; gap: 12px; padding: 7px 0; font-size: 12.5px")}>
                <span>{tt("等待时长")}</span>
                <span style={css("height: 10px; border-radius: 5px; background: #EEF0F3; position: relative")}>
                  <span style={css("position: absolute; left: 0; top: 0; bottom: 0; width: 16%; border-radius: 5px; background: #9AA1AC")}></span>
                </span>
                <b className="mono" style={css("text-align: right")}>{"8%"}</b>
              </div>
            </div>
            <div style={css("display: flex; align-items: baseline; gap: 8px; margin-top: 12px")}>
              <h3 style={css("margin: 0")}>{tt("只动一个变量时，收率怎么变")}</h3>
              <span className="muted" style={css("font-size: 12px")}>{tt("其他变量放在最好点 · 灰带是模型拿不准的范围 · 琥珀短线是原来的值")}</span>
            </div>
            <div style={css("display: grid; grid-template-columns: 1fr 1fr; gap: 10px 20px; margin-top: 6px")}>
              <div>
                <div style={css("display: flex; align-items: baseline; gap: 6px; font-size: 12.5px; padding-left: 34px")}>
                  <b>{tt("目标炉温")}</b>
                  <span style={css("color: var(--muted)")}>{"℃"}</span>
                  <span style={css("flex: 1")}></span>
                  <span className="mono" style={css("font-size: 11.5px")}>{tt("最好 336")}</span>
                </div>
                <svg width="350" height="150" aria-hidden="true" style={css("display: block")}>
                  <line x1="34" y1="126" x2="340" y2="126" stroke="#EEF0F3" />
                  <text x="28" y="130" textAnchor="end" fontSize="10" fill="#9AA1AC" fontFamily="JetBrains Mono, monospace">{"50"}</text>
                  <line x1="34" y1="68" x2="340" y2="68" stroke="#EEF0F3" />
                  <text x="28" y="72" textAnchor="end" fontSize="10" fill="#9AA1AC" fontFamily="JetBrains Mono, monospace">{"70"}</text>
                  <line x1="34" y1="10" x2="340" y2="10" stroke="#EEF0F3" />
                  <text x="28" y="14" textAnchor="end" fontSize="10" fill="#9AA1AC" fontFamily="JetBrains Mono, monospace">{"90"}</text>
                  <text x="34" y="144" textAnchor="middle" fontSize="10" fill="#9AA1AC" fontFamily="JetBrains Mono, monospace">{"280"}</text>
                  <text x="110" y="144" textAnchor="middle" fontSize="10" fill="#9AA1AC" fontFamily="JetBrains Mono, monospace">{"300"}</text>
                  <text x="187" y="144" textAnchor="middle" fontSize="10" fill="#9AA1AC" fontFamily="JetBrains Mono, monospace">{"320"}</text>
                  <text x="264" y="144" textAnchor="middle" fontSize="10" fill="#9AA1AC" fontFamily="JetBrains Mono, monospace">{"340"}</text>
                  <text x="340" y="144" textAnchor="middle" fontSize="10" fill="#9AA1AC" fontFamily="JetBrains Mono, monospace">{"360"}</text>
                  <polygon points="34.0,75.9 39.1,76.1 44.2,76.3 49.3,76.5 54.4,76.7 59.5,76.9 64.6,77.0 69.7,77.2 74.8,77.3 79.9,77.5 85.0,77.5 90.1,77.6 95.2,77.6 100.3,77.6 105.4,77.4 110.5,77.2 115.6,76.9 120.7,76.5 125.8,75.9 130.9,75.2 136.0,74.4 141.1,73.3 146.2,72.1 151.3,70.6 156.4,68.9 161.5,67.0 166.6,64.8 171.7,62.4 176.8,59.9 181.9,57.1 187.0,54.2 192.1,51.2 197.2,48.1 202.3,45.0 207.4,41.9 212.5,39.0 217.6,36.3 222.7,33.8 227.8,31.4 232.9,29.1 238.0,27.3 243.1,26.0 248.2,25.1 253.3,24.8 258.4,25.0 263.5,25.6 268.6,26.8 273.7,28.4 278.8,30.4 283.9,32.7 289.0,35.3 294.1,38.2 299.2,41.2 304.3,44.3 309.4,47.4 314.5,50.4 319.6,53.4 324.7,56.2 329.8,58.9 334.9,61.4 340.0,63.7 340.0,87.8 334.9,85.1 329.8,82.2 324.7,79.1 319.6,75.8 314.5,72.4 309.4,68.9 304.3,65.4 299.2,61.9 294.1,58.5 289.0,55.2 283.9,52.2 278.8,49.4 273.7,47.0 268.6,44.9 263.5,43.4 258.4,42.2 253.3,41.6 248.2,41.6 243.1,42.0 238.0,42.9 232.9,44.3 227.8,46.1 222.7,48.5 217.6,51.4 212.5,54.6 207.4,57.9 202.3,61.4 197.2,64.9 192.1,68.4 187.0,71.9 181.9,75.2 176.8,78.4 171.7,81.4 166.6,84.3 161.5,86.8 156.4,89.2 151.3,91.3 146.2,93.2 141.1,94.9 136.0,96.4 130.9,97.7 125.8,98.8 120.7,99.8 115.6,100.7 110.5,101.4 105.4,102.0 100.3,102.6 95.2,103.1 90.1,103.5 85.0,103.9 79.9,104.2 74.8,104.5 69.7,104.8 64.6,105.1 59.5,105.3 54.4,105.6 49.3,105.8 44.2,106.0 39.1,106.3 34.0,106.5" fill="#16181D" fillOpacity=".08" />
                  <polyline points="34.0,91.2 39.1,91.2 44.2,91.2 49.3,91.1 54.4,91.1 59.5,91.1 64.6,91.1 69.7,91.0 74.8,90.9 79.9,90.8 85.0,90.7 90.1,90.5 95.2,90.3 100.3,90.1 105.4,89.7 110.5,89.3 115.6,88.8 120.7,88.2 125.8,87.4 130.9,86.5 136.0,85.4 141.1,84.1 146.2,82.6 151.3,81.0 156.4,79.0 161.5,76.9 166.6,74.5 171.7,71.9 176.8,69.1 181.9,66.2 187.0,63.0 192.1,59.8 197.2,56.5 202.3,53.2 207.4,49.9 212.5,46.8 217.6,43.8 222.7,41.1 227.8,38.7 232.9,36.7 238.0,35.1 243.1,34.0 248.2,33.3 253.3,33.2 258.4,33.6 263.5,34.5 268.6,35.9 273.7,37.7 278.8,39.9 283.9,42.4 289.0,45.3 294.1,48.3 299.2,51.5 304.3,54.8 309.4,58.2 314.5,61.4 319.6,64.6 324.7,67.7 329.8,70.6 334.9,73.3 340.0,75.7" fill="none" stroke="#16181D" strokeWidth="2" />
                  <line x1="248.2" y1="10" x2="248.2" y2="126" stroke="#16181D" strokeDasharray="3 3" />
                  <circle cx="248.2" cy="33.3" r="4.5" fill="#16181D" />
                  <line x1="187.0" y1="120" x2="187.0" y2="126" stroke="#BA7517" strokeWidth="2" />
                </svg>
              </div>
              <div>
                <div style={css("display: flex; align-items: baseline; gap: 6px; font-size: 12.5px; padding-left: 34px")}>
                  <b>{tt("流速")}</b>
                  <span style={css("color: var(--muted)")}>{"mL/min"}</span>
                  <span style={css("flex: 1")}></span>
                  <span className="mono" style={css("font-size: 11.5px")}>{tt("最好 1.62")}</span>
                </div>
                <svg width="350" height="150" aria-hidden="true" style={css("display: block")}>
                  <line x1="34" y1="126" x2="340" y2="126" stroke="#EEF0F3" />
                  <text x="28" y="130" textAnchor="end" fontSize="10" fill="#9AA1AC" fontFamily="JetBrains Mono, monospace">{"50"}</text>
                  <line x1="34" y1="68" x2="340" y2="68" stroke="#EEF0F3" />
                  <text x="28" y="72" textAnchor="end" fontSize="10" fill="#9AA1AC" fontFamily="JetBrains Mono, monospace">{"70"}</text>
                  <line x1="34" y1="10" x2="340" y2="10" stroke="#EEF0F3" />
                  <text x="28" y="14" textAnchor="end" fontSize="10" fill="#9AA1AC" fontFamily="JetBrains Mono, monospace">{"90"}</text>
                  <text x="34" y="144" textAnchor="middle" fontSize="10" fill="#9AA1AC" fontFamily="JetBrains Mono, monospace">{"1"}</text>
                  <text x="110" y="144" textAnchor="middle" fontSize="10" fill="#9AA1AC" fontFamily="JetBrains Mono, monospace">{"1.5"}</text>
                  <text x="187" y="144" textAnchor="middle" fontSize="10" fill="#9AA1AC" fontFamily="JetBrains Mono, monospace">{"2"}</text>
                  <text x="264" y="144" textAnchor="middle" fontSize="10" fill="#9AA1AC" fontFamily="JetBrains Mono, monospace">{"2.5"}</text>
                  <text x="340" y="144" textAnchor="middle" fontSize="10" fill="#9AA1AC" fontFamily="JetBrains Mono, monospace">{"3"}</text>
                  <polygon points="34.0,65.7 39.1,63.2 44.2,60.6 49.3,57.8 54.4,54.8 59.5,51.8 64.6,48.7 69.7,45.6 74.8,42.5 79.9,39.5 85.0,36.6 90.1,33.9 95.2,31.5 100.3,29.4 105.4,27.7 110.5,26.3 115.6,25.3 120.7,24.8 125.8,24.8 130.9,25.2 136.0,26.1 141.1,27.4 146.2,29.2 151.3,31.4 156.4,33.9 161.5,36.3 166.6,38.9 171.7,41.8 176.8,44.8 181.9,47.9 187.0,51.0 192.1,54.1 197.2,57.1 202.3,60.1 207.4,62.9 212.5,65.6 217.6,68.0 222.7,70.3 227.8,72.4 232.9,74.2 238.0,75.9 243.1,77.3 248.2,78.6 253.3,79.7 258.4,80.6 263.5,81.3 268.6,81.9 273.7,82.4 278.8,82.8 283.9,83.0 289.0,83.2 294.1,83.4 299.2,83.4 304.3,83.4 309.4,83.4 314.5,83.3 319.6,83.2 324.7,83.1 329.8,83.0 334.9,82.9 340.0,82.7 340.0,111.1 334.9,110.9 329.8,110.6 324.7,110.4 319.6,110.1 314.5,109.8 309.4,109.5 304.3,109.1 299.2,108.7 294.1,108.3 289.0,107.8 283.9,107.2 278.8,106.6 273.7,105.8 268.6,104.9 263.5,103.9 258.4,102.8 253.3,101.5 248.2,100.0 243.1,98.4 238.0,96.6 232.9,94.5 227.8,92.3 222.7,89.8 217.6,87.2 212.5,84.3 207.4,81.3 202.3,78.1 197.2,74.7 192.1,71.3 187.0,67.8 181.9,64.3 176.8,60.8 171.7,57.4 166.6,54.2 161.5,51.2 156.4,48.4 151.3,46.2 146.2,44.5 141.1,43.1 136.0,42.2 130.9,41.7 125.8,41.6 120.7,42.0 115.6,42.9 110.5,44.3 105.4,46.0 100.3,48.2 95.2,50.7 90.1,53.5 85.0,56.5 79.9,59.8 74.8,63.2 69.7,66.6 64.6,70.1 59.5,73.6 54.4,77.1 49.3,80.4 44.2,83.6 39.1,86.6 34.0,89.5" fill="#16181D" fillOpacity=".08" />
                  <polyline points="34.0,77.6 39.1,74.9 44.2,72.1 49.3,69.1 54.4,65.9 59.5,62.7 64.6,59.4 69.7,56.1 74.8,52.8 79.9,49.6 85.0,46.6 90.1,43.7 95.2,41.1 100.3,38.8 105.4,36.8 110.5,35.3 115.6,34.1 120.7,33.4 125.8,33.2 130.9,33.4 136.0,34.1 141.1,35.3 146.2,36.8 151.3,38.8 156.4,41.1 161.5,43.7 166.6,46.6 171.7,49.6 176.8,52.8 181.9,56.1 187.0,59.4 192.1,62.7 197.2,65.9 202.3,69.1 207.4,72.1 212.5,74.9 217.6,77.6 222.7,80.1 227.8,82.3 232.9,84.4 238.0,86.2 243.1,87.9 248.2,89.3 253.3,90.6 258.4,91.7 263.5,92.6 268.6,93.4 273.7,94.1 278.8,94.7 283.9,95.1 289.0,95.5 294.1,95.8 299.2,96.1 304.3,96.3 309.4,96.5 314.5,96.6 319.6,96.7 324.7,96.8 329.8,96.8 334.9,96.9 340.0,96.9" fill="none" stroke="#16181D" strokeWidth="2" />
                  <line x1="128.9" y1="10" x2="128.9" y2="126" stroke="#16181D" strokeDasharray="3 3" />
                  <circle cx="128.9" cy="33.3" r="4.5" fill="#16181D" />
                  <line x1="187.0" y1="120" x2="187.0" y2="126" stroke="#BA7517" strokeWidth="2" />
                </svg>
              </div>
              <div>
                <div style={css("display: flex; align-items: baseline; gap: 6px; font-size: 12.5px; padding-left: 34px")}>
                  <b>{tt("背压")}</b>
                  <span style={css("color: var(--muted)")}>{"Bar"}</span>
                  <span style={css("flex: 1")}></span>
                  <span className="mono" style={css("font-size: 11.5px")}>{tt("最好 3.7")}</span>
                </div>
                <svg width="350" height="150" aria-hidden="true" style={css("display: block")}>
                  <line x1="34" y1="126" x2="340" y2="126" stroke="#EEF0F3" />
                  <text x="28" y="130" textAnchor="end" fontSize="10" fill="#9AA1AC" fontFamily="JetBrains Mono, monospace">{"50"}</text>
                  <line x1="34" y1="68" x2="340" y2="68" stroke="#EEF0F3" />
                  <text x="28" y="72" textAnchor="end" fontSize="10" fill="#9AA1AC" fontFamily="JetBrains Mono, monospace">{"70"}</text>
                  <line x1="34" y1="10" x2="340" y2="10" stroke="#EEF0F3" />
                  <text x="28" y="14" textAnchor="end" fontSize="10" fill="#9AA1AC" fontFamily="JetBrains Mono, monospace">{"90"}</text>
                  <text x="34" y="144" textAnchor="middle" fontSize="10" fill="#9AA1AC" fontFamily="JetBrains Mono, monospace">{"2"}</text>
                  <text x="136" y="144" textAnchor="middle" fontSize="10" fill="#9AA1AC" fontFamily="JetBrains Mono, monospace">{"3"}</text>
                  <text x="238" y="144" textAnchor="middle" fontSize="10" fill="#9AA1AC" fontFamily="JetBrains Mono, monospace">{"4"}</text>
                  <text x="340" y="144" textAnchor="middle" fontSize="10" fill="#9AA1AC" fontFamily="JetBrains Mono, monospace">{"5"}</text>
                  <polygon points="34.0,48.4 39.1,48.4 44.2,48.3 49.3,48.2 54.4,48.1 59.5,47.9 64.6,47.7 69.7,47.4 74.8,47.1 79.9,46.7 85.0,46.2 90.1,45.6 95.2,45.0 100.3,44.3 105.4,43.6 110.5,42.8 115.6,41.9 120.7,40.9 125.8,39.9 130.9,38.9 136.0,37.8 141.1,36.7 146.2,35.6 151.3,34.5 156.4,33.5 161.5,32.4 166.6,31.5 171.7,30.6 176.8,29.9 181.9,29.2 187.0,28.7 192.1,28.0 197.2,27.4 202.3,27.0 207.4,26.8 212.5,26.8 217.6,26.9 222.7,27.1 227.8,27.5 232.9,28.0 238.0,28.7 243.1,29.5 248.2,30.3 253.3,31.3 258.4,32.3 263.5,33.4 268.6,34.4 273.7,35.5 278.8,36.6 283.9,37.7 289.0,38.8 294.1,39.8 299.2,40.7 304.3,41.6 309.4,42.4 314.5,43.2 319.6,43.9 324.7,44.5 329.8,45.0 334.9,45.5 340.0,45.9 340.0,72.0 334.9,71.3 329.8,70.5 324.7,69.7 319.6,68.8 314.5,67.8 309.4,66.8 304.3,65.7 299.2,64.5 294.1,63.2 289.0,62.0 283.9,60.6 278.8,59.3 273.7,57.9 268.6,56.5 263.5,55.1 258.4,53.8 253.3,52.5 248.2,51.2 243.1,50.1 238.0,49.0 232.9,48.0 227.8,47.2 222.7,46.5 217.6,46.0 212.5,45.6 207.4,45.4 202.3,45.3 197.2,45.4 192.1,45.7 187.0,46.1 181.9,46.9 176.8,47.8 171.7,48.9 166.6,50.1 161.5,51.3 156.4,52.6 151.3,53.9 146.2,55.3 141.1,56.7 136.0,58.1 130.9,59.5 125.8,60.8 120.7,62.1 115.6,63.3 110.5,64.5 105.4,65.6 100.3,66.7 95.2,67.7 90.1,68.6 85.0,69.4 79.9,70.2 74.8,70.9 69.7,71.5 64.6,72.1 59.5,72.6 54.4,73.0 49.3,73.5 44.2,73.9 39.1,74.2 34.0,74.5" fill="#16181D" fillOpacity=".08" />
                  <polyline points="34.0,61.5 39.1,61.3 44.2,61.1 49.3,60.9 54.4,60.6 59.5,60.3 64.6,59.9 69.7,59.4 74.8,59.0 79.9,58.4 85.0,57.8 90.1,57.1 95.2,56.3 100.3,55.5 105.4,54.6 110.5,53.6 115.6,52.6 120.7,51.5 125.8,50.4 130.9,49.2 136.0,47.9 141.1,46.7 146.2,45.5 151.3,44.2 156.4,43.0 161.5,41.9 166.6,40.8 171.7,39.8 176.8,38.8 181.9,38.0 187.0,37.4 192.1,36.8 197.2,36.4 202.3,36.2 207.4,36.1 212.5,36.2 217.6,36.4 222.7,36.8 227.8,37.4 232.9,38.0 238.0,38.8 243.1,39.8 248.2,40.8 253.3,41.9 258.4,43.0 263.5,44.2 268.6,45.5 273.7,46.7 278.8,47.9 283.9,49.2 289.0,50.4 294.1,51.5 299.2,52.6 304.3,53.6 309.4,54.6 314.5,55.5 319.6,56.3 324.7,57.1 329.8,57.8 334.9,58.4 340.0,59.0" fill="none" stroke="#16181D" strokeWidth="2" />
                  <line x1="207.4" y1="10" x2="207.4" y2="126" stroke="#16181D" strokeDasharray="3 3" />
                  <circle cx="207.4" cy="36.1" r="4.5" fill="#16181D" />
                  <line x1="136.0" y1="120" x2="136.0" y2="126" stroke="#BA7517" strokeWidth="2" />
                </svg>
              </div>
              <div>
                <div style={css("display: flex; align-items: baseline; gap: 6px; font-size: 12.5px; padding-left: 34px")}>
                  <b>{tt("等待时长")}</b>
                  <span style={css("color: var(--muted)")}>{"min"}</span>
                  <span style={css("flex: 1")}></span>
                  <span className="mono" style={css("font-size: 11.5px")}>{tt("最好 10")}</span>
                </div>
                <svg width="350" height="150" aria-hidden="true" style={css("display: block")}>
                  <line x1="34" y1="126" x2="340" y2="126" stroke="#EEF0F3" />
                  <text x="28" y="130" textAnchor="end" fontSize="10" fill="#9AA1AC" fontFamily="JetBrains Mono, monospace">{"50"}</text>
                  <line x1="34" y1="68" x2="340" y2="68" stroke="#EEF0F3" />
                  <text x="28" y="72" textAnchor="end" fontSize="10" fill="#9AA1AC" fontFamily="JetBrains Mono, monospace">{"70"}</text>
                  <line x1="34" y1="10" x2="340" y2="10" stroke="#EEF0F3" />
                  <text x="28" y="14" textAnchor="end" fontSize="10" fill="#9AA1AC" fontFamily="JetBrains Mono, monospace">{"90"}</text>
                  <text x="85" y="144" textAnchor="middle" fontSize="10" fill="#9AA1AC" fontFamily="JetBrains Mono, monospace">{"5"}</text>
                  <text x="187" y="144" textAnchor="middle" fontSize="10" fill="#9AA1AC" fontFamily="JetBrains Mono, monospace">{"10"}</text>
                  <text x="289" y="144" textAnchor="middle" fontSize="10" fill="#9AA1AC" fontFamily="JetBrains Mono, monospace">{"15"}</text>
                  <line x1="85.0" y1="40.4" x2="85.0" y2="60.8" stroke="#C9CDD3" strokeWidth="6" strokeLinecap="round" />
                  <circle cx="85.0" cy="50.6" r="4.5" fill="#fff" stroke="#16181D" strokeWidth="1.5" />
                  <line x1="187.0" y1="32.0" x2="187.0" y2="46.0" stroke="#C9CDD3" strokeWidth="6" strokeLinecap="round" />
                  <circle cx="187.0" cy="39.0" r="4.5" fill="#16181D" stroke="#16181D" strokeWidth="1.5" />
                  <line x1="289.0" y1="34.7" x2="289.0" y2="52.1" stroke="#C9CDD3" strokeWidth="6" strokeLinecap="round" />
                  <circle cx="289.0" cy="43.3" r="4.5" fill="#fff" stroke="#16181D" strokeWidth="1.5" />
                  <line x1="187.0" y1="120" x2="187.0" y2="126" stroke="#BA7517" strokeWidth="2" />
                </svg>
              </div>
            </div>
            <div style={css("font-size: 12px; color: var(--text-2); margin-top: auto; padding-top: 10px; border-top: 1px solid var(--line-soft); line-height: 1.6")}>
              {tt("一句话：")}
              <b>{tt("炉温在 335 ℃ 上下、流速降到 1.6 左右")}</b>
              {tt("收率最高；背压影响小；等待 10 min 就够，再长没好处。")}
            </div>
          </section>
          <section className="card" style={css("width: 460px; flex: none; display: flex; flex-direction: column; min-height: 0")}>
            <div style={css("display: flex; align-items: baseline; gap: 8px")}>
              <h3 style={css("margin: 0")}>{tt("收率 · 每一次")}</h3>
              <span className="muted" style={css("font-size: 12px")}>{tt("做了 16 次，第 13 次最好")}</span>
            </div>
            <svg width="420" height="160" aria-hidden="true" style={css("display: block")}>
              <line x1="34" y1="138" x2="410" y2="138" stroke="#EEF0F3" />
              <text x="28" y="142" textAnchor="end" fontSize="10" fill="#9AA1AC" fontFamily="JetBrains Mono, monospace">{"40"}</text>
              <line x1="34" y1="86" x2="410" y2="86" stroke="#EEF0F3" />
              <text x="28" y="90" textAnchor="end" fontSize="10" fill="#9AA1AC" fontFamily="JetBrains Mono, monospace">{"60"}</text>
              <line x1="34" y1="34" x2="410" y2="34" stroke="#EEF0F3" />
              <text x="28" y="37" textAnchor="end" fontSize="10" fill="#9AA1AC" fontFamily="JetBrains Mono, monospace">{"80"}</text>
              <text x="34" y="154" textAnchor="middle" fontSize="10" fill="#9AA1AC" fontFamily="JetBrains Mono, monospace">{"1"}</text>
              <text x="113" y="154" textAnchor="middle" fontSize="10" fill="#9AA1AC" fontFamily="JetBrains Mono, monospace">{"5"}</text>
              <text x="212" y="154" textAnchor="middle" fontSize="10" fill="#9AA1AC" fontFamily="JetBrains Mono, monospace">{"10"}</text>
              <text x="311" y="154" textAnchor="middle" fontSize="10" fill="#9AA1AC" fontFamily="JetBrains Mono, monospace">{"15"}</text>
              <text x="410" y="154" textAnchor="middle" fontSize="10" fill="#9AA1AC" fontFamily="JetBrains Mono, monospace">{"20"}</text>
              <rect x="28" y="8" width="111" height="130" fill="#F7F8FA" />
              <rect x="281" y="8" width="55" height="130" fill="#FAEEDA" opacity=".6" />
              <text x="307" y="20" textAnchor="middle" fontSize="10" fill="#BA7517">{tt("没再变好")}</text>
              <path d="M34.0,82.9 L53.8,82.9 L53.8,82.9 L73.6,82.9 L73.6,59.0 L93.4,59.0 L93.4,59.0 L113.2,59.0 L113.2,59.0 L132.9,59.0 L132.9,59.0 L152.7,59.0 L152.7,38.2 L172.5,38.2 L172.5,38.2 L192.3,38.2 L192.3,38.2 L212.1,38.2 L212.1,33.2 L231.9,33.2 L231.9,33.2 L251.7,33.2 L251.7,31.4 L271.5,31.4 L271.5,27.2 L291.3,27.2 L291.3,27.2 L311.1,27.2 L311.1,27.2 L330.8,27.2 L330.8,27.2" fill="none" stroke="#16181D" strokeWidth="1.6" />
              <circle cx="34.0" cy="82.9" r="3.5" fill="#fff" stroke="#16181D" strokeWidth="1.4" />
              <circle cx="53.8" cy="89.4" r="3.5" fill="#fff" stroke="#16181D" strokeWidth="1.4" />
              <circle cx="73.6" cy="59.0" r="3.5" fill="#fff" stroke="#16181D" strokeWidth="1.4" />
              <circle cx="93.4" cy="112.5" r="3.5" fill="#fff" stroke="#16181D" strokeWidth="1.4" />
              <circle cx="113.2" cy="70.1" r="3.5" fill="#fff" stroke="#16181D" strokeWidth="1.4" />
              <circle cx="132.9" cy="65.2" r="3.5" fill="#fff" stroke="#16181D" strokeWidth="1.4" />
              <circle cx="152.7" cy="38.2" r="3.5" fill="#16181D" stroke="#16181D" strokeWidth="1.4" />
              <circle cx="172.5" cy="53.5" r="3.5" fill="#16181D" stroke="#16181D" strokeWidth="1.4" />
              <circle cx="192.3" cy="42.1" r="3.5" fill="#16181D" stroke="#16181D" strokeWidth="1.4" />
              <circle cx="212.1" cy="33.2" r="3.5" fill="#16181D" stroke="#16181D" strokeWidth="1.4" />
              <circle cx="231.9" cy="36.3" r="3.5" fill="#16181D" stroke="#16181D" strokeWidth="1.4" />
              <circle cx="251.7" cy="31.4" r="3.5" fill="#16181D" stroke="#16181D" strokeWidth="1.4" />
              <circle cx="271.5" cy="27.2" r="5" fill="#16181D" stroke="#16181D" strokeWidth="1.4" />
              <circle cx="291.3" cy="31.9" r="3.5" fill="#16181D" stroke="#16181D" strokeWidth="1.4" />
              <circle cx="311.1" cy="29.6" r="3.5" fill="#16181D" stroke="#16181D" strokeWidth="1.4" />
              <circle cx="330.8" cy="28.5" r="3.5" fill="#16181D" stroke="#16181D" strokeWidth="1.4" />
            </svg>
            <div style={css("display: flex; align-items: baseline; gap: 8px; margin-top: 12px; padding-top: 10px; border-top: 1px solid var(--line-soft)")}>
              <h3 style={css("margin: 0")}>{tt("模型靠不靠谱")}</h3>
              <span className="muted" style={css("font-size: 12px")}>{tt("每次留出一个点让模型猜，越贴着虚线越准")}</span>
            </div>
            <svg width="420" height="200" aria-hidden="true" style={css("display: block")}>
              <line x1="34" y1="157" x2="410" y2="157" stroke="#EEF0F3" />
              <text x="28" y="161" textAnchor="end" fontSize="10" fill="#9AA1AC" fontFamily="JetBrains Mono, monospace">{"50"}</text>
              <line x1="34" y1="83" x2="410" y2="83" stroke="#EEF0F3" />
              <text x="28" y="86" textAnchor="end" fontSize="10" fill="#9AA1AC" fontFamily="JetBrains Mono, monospace">{"70"}</text>
              <line x1="34" y1="8" x2="410" y2="8" stroke="#EEF0F3" />
              <text x="28" y="12" textAnchor="end" fontSize="10" fill="#9AA1AC" fontFamily="JetBrains Mono, monospace">{"90"}</text>
              <text x="76" y="194" textAnchor="middle" fontSize="10" fill="#9AA1AC" fontFamily="JetBrains Mono, monospace">{"50"}</text>
              <text x="243" y="194" textAnchor="middle" fontSize="10" fill="#9AA1AC" fontFamily="JetBrains Mono, monospace">{"70"}</text>
              <text x="410" y="194" textAnchor="middle" fontSize="10" fill="#9AA1AC" fontFamily="JetBrains Mono, monospace">{"90"}</text>
              <line x1="34" y1="176" x2="410" y2="8" stroke="#C9CDD3" strokeDasharray="4 4" />
              <circle cx="169.4" cy="108.8" r="3.5" fill="#fff" stroke="#16181D" strokeWidth="1.4" />
              <circle cx="148.5" cy="119.6" r="3.5" fill="#fff" stroke="#16181D" strokeWidth="1.4" />
              <circle cx="246.2" cy="86.8" r="3.5" fill="#fff" stroke="#16181D" strokeWidth="1.4" />
              <circle cx="74.1" cy="147.6" r="3.5" fill="#fff" stroke="#16181D" strokeWidth="1.4" />
              <circle cx="210.3" cy="105.1" r="3.5" fill="#fff" stroke="#16181D" strokeWidth="1.4" />
              <circle cx="226.2" cy="84.5" r="3.5" fill="#fff" stroke="#16181D" strokeWidth="1.4" />
              <circle cx="313.1" cy="56.5" r="3.5" fill="#fff" stroke="#16181D" strokeWidth="1.4" />
              <circle cx="263.8" cy="64.7" r="3.5" fill="#fff" stroke="#16181D" strokeWidth="1.4" />
              <circle cx="300.5" cy="52.4" r="3.5" fill="#fff" stroke="#16181D" strokeWidth="1.4" />
              <circle cx="329.0" cy="47.6" r="3.5" fill="#fff" stroke="#16181D" strokeWidth="1.4" />
              <circle cx="318.9" cy="43.1" r="3.5" fill="#fff" stroke="#16181D" strokeWidth="1.4" />
              <circle cx="334.8" cy="40.5" r="3.5" fill="#fff" stroke="#16181D" strokeWidth="1.4" />
              <circle cx="348.2" cy="39.7" r="3.5" fill="#fff" stroke="#16181D" strokeWidth="1.4" />
              <circle cx="333.1" cy="37.9" r="3.5" fill="#fff" stroke="#16181D" strokeWidth="1.4" />
              <circle cx="340.6" cy="40.9" r="3.5" fill="#fff" stroke="#16181D" strokeWidth="1.4" />
              <circle cx="344.0" cy="36.4" r="3.5" fill="#fff" stroke="#16181D" strokeWidth="1.4" />
              <text x="40" y="20" fontSize="10.5" fill="#6B7280">{tt("模型预计")}</text>
              <text x="408" y="170" textAnchor="end" fontSize="10.5" fill="#6B7280">{tt("实际收率")}</text>
            </svg>
            <div style={css("display: flex; align-items: baseline; gap: 10px; padding: 7px 0; border-bottom: 1px solid var(--line-soft); font-size: 12.5px")}>
              <span style={css("color: var(--muted); white-space: nowrap")}>{tt("平均差")}</span>
              <span style={css("flex: 1")}></span>
              <span style={css("color: var(--text); font-weight: 500; text-align: right")}><span className="mono">{tt("1.6 个点")}</span></span>
            </div>
            <div style={css("display: flex; align-items: baseline; gap: 10px; padding: 7px 0; border-bottom: 1px solid var(--line-soft); font-size: 12.5px")}>
              <span style={css("color: var(--muted); white-space: nowrap")}>{tt("最差那次")}</span>
              <span style={css("flex: 1")}></span>
              <span style={css("color: var(--text); font-weight: 500; text-align: right")}><span className="mono">{tt("第 4 次 · 差 2.8")}</span></span>
            </div>
            <span style={css("flex: 1")}></span>
            <button type="button" className="link" style={css("color: var(--text); font-size: 12.5px; align-self: flex-start; margin-top: 10px")}>
              {tt("看全部 16 次")}
              <span className="ms" aria-hidden="true" style={css("font-size: 15px;")}>{"arrow_forward"}</span>
            </button>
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
      <div role="dialog" aria-label={tt("缩小范围再做一轮")} style={css("position: absolute; left: 492px; top: 22px; width: 720px; background: #fff; border-radius: 20px; box-shadow: 0 24px 60px -16px rgba(16,24,40,.35); z-index: 21")}>
        <div style={css("display: flex; align-items: flex-start; gap: 14px; padding: 20px 24px 14px; border-bottom: 1px solid var(--line-soft)")}>
          <span style={css("width: 40px; height: 40px; border-radius: 50%; background: var(--track); display: inline-flex; align-items: center; justify-content: center; flex: none")}>
            <span className="ms" aria-hidden="true" style={css("font-size: 22px; color: #16181D;")}>{"zoom_in"}</span>
          </span>
          <div style={css("flex: 1")}>
            <div style={css("font-size: 18px; font-weight: 600")}>{tt("缩小范围再做一轮")}</div>
            <div style={css("font-size: 12.5px; color: var(--text-2); margin-top: 3px")}>{tt("从「最高收率 · 第一轮」接着做 · 16 次 · 最好 82.6 %")}</div>
          </div>
          <button type="button" aria-label={tt("关闭")} style={css("width: 36px; height: 36px; display: inline-flex; align-items: center; justify-content: center; color: var(--slate)")}>
            <span className="ms" aria-hidden="true" style={css("font-size: 22px;")}>{"close"}</span>
          </button>
        </div>
        <div style={css("padding: 0 24px")}>
          <div style={css("font-size: 12px; color: var(--text-2); margin: 12px 0 6px")}>
            {tt("新一轮叫")}
            <span style={css("color: var(--faint)")}></span>
          </div>
          <span className="" style={css("display: flex; align-items: center; height: 38px; padding: 0 12px; border-radius: 10px;  box-shadow: inset 0 0 0 1.5px var(--text); font-size: 13px; color: var(--text)")}>{tt("最高收率 · 第二轮")}</span>
          <div style={css("font-size: 12px; color: var(--text-2); margin: 12px 0 6px")}>
            {tt("变量范围")}
            <span style={css("color: var(--faint)")}>{" "}{tt("· 按第一轮的结果自动缩到最好点附近，可以再改 · 黑段是新范围，圆圈是最好的一次")}</span>
          </div>
          <div style={css("display: grid; grid-template-columns: 90px 1fr 190px; gap: 14px; align-items: center; padding: 10px 0; border-bottom: 1px solid var(--line-soft); font-size: 13px")}>
            <span style={css("font-weight: 500")}>{tt("目标炉温")}</span>
            <div style={css("position: relative; height: 22px")}>
              <span style={css("position: absolute; left: 0; right: 0; top: 9px; height: 4px; border-radius: 2px; background: #EEF0F3")}></span>
              <span style={css("position: absolute; left: 50.0%; width: 37.5%; top: 8px; height: 6px; border-radius: 3px; background: var(--text)")}></span>
              <span style={css("position: absolute; left: calc(70.0% - 5px); top: 6px; width: 10px; height: 10px; border-radius: 50%; background: #fff; box-shadow: 0 0 0 2px var(--text)")}></span>
              <span className="mono" style={css("position: absolute; left: 0; top: 18px; font-size: 10.5px; color: var(--faint)")}>{"280"}</span>
              <span className="mono" style={css("position: absolute; right: 0; top: 18px; font-size: 10.5px; color: var(--faint)")}>{"360"}</span>
            </div>
            <div style={css("display: flex; align-items: center; gap: 6px")}>
              <span className="mono" style={css("display: flex; align-items: center; height: 38px; padding: 0 12px; border-radius: 10px; width: 64px; box-shadow: inset 0 0 0 1px var(--edge); font-size: 13px; color: var(--text)")}>{"320"}</span>
              <span style={css("color: var(--faint)")}>{"–"}</span>
              <span className="mono" style={css("display: flex; align-items: center; height: 38px; padding: 0 12px; border-radius: 10px; width: 64px; box-shadow: inset 0 0 0 1px var(--edge); font-size: 13px; color: var(--text)")}>{"350"}</span>
              <span style={css("font-size: 11.5px; color: var(--muted)")}>{"℃"}</span>
            </div>
          </div>
          <div style={css("display: grid; grid-template-columns: 90px 1fr 190px; gap: 14px; align-items: center; padding: 10px 0; border-bottom: 1px solid var(--line-soft); font-size: 13px")}>
            <span style={css("font-weight: 500")}>{tt("流速")}</span>
            <div style={css("position: relative; height: 22px")}>
              <span style={css("position: absolute; left: 0; right: 0; top: 9px; height: 4px; border-radius: 2px; background: #EEF0F3")}></span>
              <span style={css("position: absolute; left: 15.0%; width: 35.0%; top: 8px; height: 6px; border-radius: 3px; background: var(--text)")}></span>
              <span style={css("position: absolute; left: calc(31.0% - 5px); top: 6px; width: 10px; height: 10px; border-radius: 50%; background: #fff; box-shadow: 0 0 0 2px var(--text)")}></span>
              <span className="mono" style={css("position: absolute; left: 0; top: 18px; font-size: 10.5px; color: var(--faint)")}>{"1.000"}</span>
              <span className="mono" style={css("position: absolute; right: 0; top: 18px; font-size: 10.5px; color: var(--faint)")}>{"3.000"}</span>
            </div>
            <div style={css("display: flex; align-items: center; gap: 6px")}>
              <span className="mono" style={css("display: flex; align-items: center; height: 38px; padding: 0 12px; border-radius: 10px; width: 64px; box-shadow: inset 0 0 0 1px var(--edge); font-size: 13px; color: var(--text)")}>{"1.300"}</span>
              <span style={css("color: var(--faint)")}>{"–"}</span>
              <span className="mono" style={css("display: flex; align-items: center; height: 38px; padding: 0 12px; border-radius: 10px; width: 64px; box-shadow: inset 0 0 0 1px var(--edge); font-size: 13px; color: var(--text)")}>{"2.000"}</span>
              <span style={css("font-size: 11.5px; color: var(--muted)")}>{"mL/min"}</span>
            </div>
          </div>
          <div style={css("display: grid; grid-template-columns: 90px 1fr 190px; gap: 14px; align-items: center; padding: 10px 0; border-bottom: 1px solid var(--line-soft); font-size: 13px")}>
            <span style={css("font-weight: 500")}>{tt("背压")}</span>
            <div style={css("position: relative; height: 22px")}>
              <span style={css("position: absolute; left: 0; right: 0; top: 9px; height: 4px; border-radius: 2px; background: #EEF0F3")}></span>
              <span style={css("position: absolute; left: 33.3%; width: 50.0%; top: 8px; height: 6px; border-radius: 3px; background: var(--text)")}></span>
              <span style={css("position: absolute; left: calc(56.7% - 5px); top: 6px; width: 10px; height: 10px; border-radius: 50%; background: #fff; box-shadow: 0 0 0 2px var(--text)")}></span>
              <span className="mono" style={css("position: absolute; left: 0; top: 18px; font-size: 10.5px; color: var(--faint)")}>{"2.00"}</span>
              <span className="mono" style={css("position: absolute; right: 0; top: 18px; font-size: 10.5px; color: var(--faint)")}>{"5.00"}</span>
            </div>
            <div style={css("display: flex; align-items: center; gap: 6px")}>
              <span className="mono" style={css("display: flex; align-items: center; height: 38px; padding: 0 12px; border-radius: 10px; width: 64px; box-shadow: inset 0 0 0 1px var(--edge); font-size: 13px; color: var(--text)")}>{"3.00"}</span>
              <span style={css("color: var(--faint)")}>{"–"}</span>
              <span className="mono" style={css("display: flex; align-items: center; height: 38px; padding: 0 12px; border-radius: 10px; width: 64px; box-shadow: inset 0 0 0 1px var(--edge); font-size: 13px; color: var(--text)")}>{"4.50"}</span>
              <span style={css("font-size: 11.5px; color: var(--muted)")}>{"Bar"}</span>
            </div>
          </div>
          <div style={css("display: grid; grid-template-columns: 90px 1fr; gap: 14px; align-items: center; padding: 10px 0; border-bottom: 1px solid var(--line-soft); font-size: 13px")}>
            <span style={css("font-weight: 500; color: var(--muted)")}>{tt("等待时长")}</span>
            <span style={css("font-size: 12.5px; color: var(--muted)")}>
              {tt("固定在")}{" "}
              <span className="mono" style={css("color: var(--text)")}>{"10 min"}</span>
              {" "}{tt("· 第一轮看它只占 8 % 的影响，不再试")}
            </span>
          </div>
          <div style={css("font-size: 12px; color: var(--text-2); margin: 12px 0 6px")}>
            {tt("第一轮的结果带过来")}
            <span style={css("color: var(--faint)")}></span>
          </div>
          <div style={css("padding: 12px 14px; border-radius: 12px; box-shadow: inset 0 0 0 1px var(--line); font-size: 12.5px; line-height: 1.7")}>
            {tt("第一轮 16 次里有")}{" "}
            <b>{tt("7 次")}</b>
            {tt("落在新范围里，直接放进模型。")}
            <br />
            <span style={css("color: var(--muted)")}>{tt("所以开头只要铺 2 个点（第一轮铺了 6 个），后面全由模型建议。")}</span>
          </div>
          <div style={css("display: grid; grid-template-columns: 1fr 1fr; gap: 16px")}>
            <div>
              <div style={css("font-size: 12px; color: var(--text-2); margin: 12px 0 6px")}>
                {tt("最多做几次")}
                <span style={css("color: var(--faint)")}></span>
              </div>
              <div style={css("display: flex; align-items: center; gap: 10px")}>
                <div style={css("display: inline-flex; align-items: center; border-radius: 10px; box-shadow: inset 0 0 0 1px var(--edge); height: 38px")}>
                  <button type="button" style={css("width: 38px; height: 38px")}>
                    <span className="ms" aria-hidden="true" style={css("font-size: 18px;")}>{"remove"}</span>
                  </button>
                  <span className="mono" style={css("width: 54px; text-align: center; font-size: 14px; font-weight: 600")}>{"12"}</span>
                  <button type="button" style={css("width: 38px; height: 38px")}>
                    <span className="ms" aria-hidden="true" style={css("font-size: 18px;")}>{"add"}</span>
                  </button>
                </div>
                <span style={css("font-size: 12px; color: var(--muted)")}>{tt("约 10 h 30 min")}</span>
              </div>
            </div>
            <div>
              <div style={css("font-size: 12px; color: var(--text-2); margin: 12px 0 6px")}>
                {tt("用哪个版本的流程")}
                <span style={css("color: var(--faint)")}></span>
              </div>
              <div className="seg" style={css("display: flex; font-size: 12px")}>
                <button type="button" className="" style={css("flex: 1; ")}>{tt("v8 · 现在在用")}</button>
                <button type="button" className="on" style={css("flex: 1; background: var(--text); color: #fff; box-shadow: none")}>{tt("等 v9 发布")}</button>
              </div>
            </div>
          </div>
          <div style={css("font-size: 11.5px; color: var(--muted); margin-top: 4px")}>{tt("v9 就是刚写回最好参数的那一版，审核通过后自动开始。")}</div>
          <div style={css("font-size: 12px; color: var(--text-2); margin: 12px 0 6px")}>
            {tt("建好以后")}
            <span style={css("color: var(--faint)")}></span>
          </div>
          <div className="seg" style={css("display: flex; font-size: 12px")}>
            <button type="button" className="on" style={css("flex: 1; background: var(--text); color: #fff; box-shadow: none")}>{tt("排进今晚的队列")}</button>
            <button type="button" className="" style={css("flex: 1; ")}>{tt("先放着，我自己开始")}</button>
          </div>
        </div>
        <div style={css("margin: 16px 24px 0; padding: 10px 14px; border-radius: 12px; background: #F7F8FA; font-size: 12px; color: var(--text-2); line-height: 1.6")}>{tt("目标和提前停的条件照第一轮：收率越高越好，连续 4 次没超过最好就停。第二轮和第一轮在 DOE 列表里连在一起。")}</div>
        <div style={css("display: flex; align-items: center; gap: 12px; padding: 16px 24px 20px")}>
          <span style={css("flex: 1")}></span>
          <button type="button" className="btn line">{tt("取消")}</button>
          <button type="button" className="btn primary" style={css("background: var(--text)")}>
            <span className="ms" aria-hidden="true" style={css("font-size: 18px;")}>{"check"}</span>
            {tt("建好第二轮")}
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
