// @ts-nocheck
// 由 tools/dc2tsx.py 从设计稿画板「Helm-DataCompare.dc.html」生成，之后可手改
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
          <button type="button" className="round line" title={tt("回到一起看")} aria-label={tt("回到一起看")}>
            <span className="ms" aria-hidden="true" style={css("font-size: 20px;")}>{"arrow_back"}</span>
          </button>
          <div style={css("min-width: 0")}>
            <div className="muted" style={css("font-size: 11px")}>{tt("数据")}</div>
            <div style={css("font-size: 20px; font-weight: 600")}>{tt("两次运行对比")}</div>
          </div>
          <span style={css("flex: 1")}></span>
          <button type="button" className="link" style={css("color: var(--text); font-size: 12.5px")}>
            <span className="ms" aria-hidden="true" style={css("font-size: 15px;")}>{"add"}</span>
            {tt("再加一次（最多 4 次）")}
          </button>
          <button type="button" className="btn line">
            <span className="ms" aria-hidden="true" style={css("font-size: 18px;")}>{"download"}</span>
            {tt("导出 CSV")}
          </button>
        </section>
        <div className="row" style={css("flex: 1 1 auto; min-height: 0; align-items: stretch")}>
          <section className="card" style={css("width: 280px; flex: none; display: flex; flex-direction: column; min-height: 0; padding-bottom: 12px")}>
            <h3 style={css("margin: 0 0 8px")}>{tt("比哪两次")}</h3>
            <div style={css("display: flex; gap: 10px; padding: 10px; border-radius: 12px; box-shadow: inset 0 0 0 1px var(--edge); margin-bottom: 8px")}>
              <span style={css("width: 26px; height: 26px; border-radius: 50%; background: var(--text); color: #fff; box-shadow: inset 0 0 0 1.5px var(--text);  display: inline-flex; align-items: center; justify-content: center; font-weight: 600; font-size: 12px; flex: none")}>{"A"}</span>
              <div style={css("flex: 1; min-width: 0")}>
                <div style={css("font-size: 13px; font-weight: 600")}>{tt("升温后连续反应")}</div>
                <div style={css("font-size: 11.5px; color: var(--muted); display: flex; align-items: center; gap: 5px")}>
                  <span style={css("width: 6px; height: 6px; border-radius: 50%; background: #1D9E75")}></span>
                  {tt("今天 14:02 · 运行中")}
                </div>
              </div>
              <span className="ms" aria-hidden="true" style={css("font-size: 18px; color: var(--muted);")}>{"swap_horiz"}</span>
            </div>
            <div style={css("display: flex; gap: 10px; padding: 10px; border-radius: 12px; box-shadow: inset 0 0 0 1px var(--edge); margin-bottom: 8px")}>
              <span style={css("width: 26px; height: 26px; border-radius: 50%; background: #fff; color: var(--text); box-shadow: inset 0 0 0 1.5px var(--text); border: 1.5px dashed var(--text); box-shadow: none; box-sizing: border-box; display: inline-flex; align-items: center; justify-content: center; font-weight: 600; font-size: 12px; flex: none")}>{"B"}</span>
              <div style={css("flex: 1; min-width: 0")}>
                <div style={css("font-size: 13px; font-weight: 600")}>{tt("DOE 第一轮 · 第 13 次")}</div>
                <div style={css("font-size: 11.5px; color: var(--muted); display: flex; align-items: center; gap: 5px")}>{tt("12月6日 · 收率 82.6 % · 做完了")}</div>
              </div>
              <span className="ms" aria-hidden="true" style={css("font-size: 18px; color: var(--muted);")}>{"swap_horiz"}</span>
            </div>
            <div style={css("font-size: 12.5px; font-weight: 600; margin: 8px 0 2px")}>{tt("两次参数不一样的地方")}</div>
            <div style={css("display: grid; grid-template-columns: 1fr 56px 56px; gap: 6px; font-size: 11px; color: var(--muted); padding: 4px 0")}>
              <span></span>
              <span style={css("text-align: right")}>{"A"}</span>
              <span style={css("text-align: right")}>{"B"}</span>
            </div>
            <div style={css("display: grid; grid-template-columns: 1fr 56px 56px; gap: 6px; padding: 6px 0; border-bottom: 1px solid var(--line-soft); font-size: 12.5px")}>
              <span style={css("color: var(--muted)")}>
                {tt("目标炉温")}{" "}
                <span style={css("font-size: 11px")}>{"℃"}</span>
              </span>
              <b className="mono" style={css("text-align: right")}>{"320"}</b>
              <span className="mono" style={css("text-align: right; color: var(--muted)")}>{"336"}</span>
            </div>
            <div style={css("display: grid; grid-template-columns: 1fr 56px 56px; gap: 6px; padding: 6px 0; border-bottom: 1px solid var(--line-soft); font-size: 12.5px")}>
              <span style={css("color: var(--muted)")}>
                {tt("流速")}{" "}
                <span style={css("font-size: 11px")}>{"mL/min"}</span>
              </span>
              <b className="mono" style={css("text-align: right")}>{"2.000"}</b>
              <span className="mono" style={css("text-align: right; color: var(--muted)")}>{"1.620"}</span>
            </div>
            <div style={css("display: grid; grid-template-columns: 1fr 56px 56px; gap: 6px; padding: 6px 0; border-bottom: 1px solid var(--line-soft); font-size: 12.5px")}>
              <span style={css("color: var(--muted)")}>
                {tt("背压")}{" "}
                <span style={css("font-size: 11px")}>{"Bar"}</span>
              </span>
              <b className="mono" style={css("text-align: right")}>{"3.00"}</b>
              <span className="mono" style={css("text-align: right; color: var(--muted)")}>{"3.70"}</span>
            </div>
            <div style={css("font-size: 11.5px; color: var(--faint); padding: 6px 0 10px")}>{tt("其他参数和步骤都一样。")}</div>
            <div style={css("font-size: 12.5px; font-weight: 600; margin: 4px 0 4px; padding-top: 10px; border-top: 1px solid var(--line-soft)")}>{tt("字段")}</div>
            <label style={css("display: flex; align-items: center; gap: 8px; height: 28px; padding: 0 6px; border-radius: 8px; font-size: 12.5px; background: #F7F8FA;")}>
              <span style={css("width: 16px; height: 16px; border-radius: 4px; background: var(--text); display: inline-flex; align-items: center; justify-content: center; flex: none")}>
                <span className="ms" aria-hidden="true" style={css("font-size: 13px; color: #fff;")}>{"check"}</span>
              </span>
              <span>{tt("碳化硅 T1")}</span>
              <span style={css("flex: 1")}></span>
              <span style={css("width: 14px; border-top: 2px solid #16181D")}></span>
            </label>
            <label style={css("display: flex; align-items: center; gap: 8px; height: 28px; padding: 0 6px; border-radius: 8px; font-size: 12.5px; ")}>
              <span style={css("width: 16px; height: 16px; border-radius: 4px; box-shadow: inset 0 0 0 1.5px #BFC4CC; display: inline-block; flex: none")}></span>
              <span>{tt("碳化硅 T2")}</span>
              <span style={css("flex: 1")}></span>
            </label>
            <label style={css("display: flex; align-items: center; gap: 8px; height: 28px; padding: 0 6px; border-radius: 8px; font-size: 12.5px; background: #F7F8FA;")}>
              <span style={css("width: 16px; height: 16px; border-radius: 4px; background: var(--text); display: inline-flex; align-items: center; justify-content: center; flex: none")}>
                <span className="ms" aria-hidden="true" style={css("font-size: 13px; color: #fff;")}>{"check"}</span>
              </span>
              <span>{tt("管式高温炉 炉温")}</span>
              <span style={css("flex: 1")}></span>
              <span style={css("width: 14px; border-top: 2px solid #E07A1F")}></span>
            </label>
            <label style={css("display: flex; align-items: center; gap: 8px; height: 28px; padding: 0 6px; border-radius: 8px; font-size: 12.5px; background: #F7F8FA;")}>
              <span style={css("width: 16px; height: 16px; border-radius: 4px; background: var(--text); display: inline-flex; align-items: center; justify-content: center; flex: none")}>
                <span className="ms" aria-hidden="true" style={css("font-size: 13px; color: #fff;")}>{"check"}</span>
              </span>
              <span>{tt("碳化硅 背压")}</span>
              <span style={css("flex: 1")}></span>
              <span style={css("width: 14px; border-top: 2px solid #3F6FB5")}></span>
            </label>
            <label style={css("display: flex; align-items: center; gap: 8px; height: 28px; padding: 0 6px; border-radius: 8px; font-size: 12.5px; background: #F7F8FA;")}>
              <span style={css("width: 16px; height: 16px; border-radius: 4px; background: var(--text); display: inline-flex; align-items: center; justify-content: center; flex: none")}>
                <span className="ms" aria-hidden="true" style={css("font-size: 13px; color: #fff;")}>{"check"}</span>
              </span>
              <span>{tt("柱塞泵 流速")}</span>
              <span style={css("flex: 1")}></span>
              <span style={css("width: 14px; border-top: 2px solid #1D9E75")}></span>
            </label>
            <label style={css("display: flex; align-items: center; gap: 8px; height: 28px; padding: 0 6px; border-radius: 8px; font-size: 12.5px; ")}>
              <span style={css("width: 16px; height: 16px; border-radius: 4px; box-shadow: inset 0 0 0 1.5px #BFC4CC; display: inline-block; flex: none")}></span>
              <span>{tt("柱塞泵 压力")}</span>
              <span style={css("flex: 1")}></span>
            </label>
            <div style={css("font-size: 11.5px; color: var(--faint); padding-top: 8px")}>{tt("对比时每个字段两条线，建议一次少选几个。")}</div>
          </section>
          <section className="card" style={css("flex: 1; min-width: 0; display: flex; flex-direction: column; min-height: 0; padding-bottom: 8px")}>
            <div style={css("display: flex; align-items: center; gap: 12px; margin-bottom: 4px")}>
              <h3 style={css("margin: 0")}>{tt("两次叠在一起")}</h3>
              <span style={css("display: inline-flex; align-items: center; gap: 6px; font-size: 12px; color: var(--text-2)")}>
                <span style={css("width: 18px; border-top: 2px solid var(--text)")}></span>
                {tt("A 实线")}
              </span>
              <span style={css("display: inline-flex; align-items: center; gap: 6px; font-size: 12px; color: var(--text-2)")}>
                <span style={css("width: 18px; border-top: 2px dashed var(--text)")}></span>
                {tt("B 虚线")}
              </span>
              <span style={css("flex: 1")}></span>
              <span className="muted" style={css("font-size: 12px")}>{tt("怎么对齐")}</span>
              <div className="seg" style={css("font-size: 12px")}>
                <button type="button" className="on" style={css("background: var(--text); color: #fff; box-shadow: none")}>{tt("从开始算")}</button>
                <button type="button" className="" style={css("")}>{tt("按阶段对齐")}</button>
              </div>
            </div>
            <div style={css("position: relative; flex: 1; min-height: 0")}>
              <svg width="1310" height="48" style={css("display: block")} aria-hidden="true">
                <text x="38" y="17" textAnchor="end" fontSize="11" fill="#6B7280" fontWeight="600">{"A"}</text>
                <rect x="67.2" y="4" width="401.5" height="18" rx="5" fill="#E8EAEE" stroke="none" strokeDasharray="3 2" />
                <text x="269.0" y="17" textAnchor="middle" fontSize="11" fill="#4B5160">{tt("升温到 320")}</text>
                <rect x="470.7" y="4" width="210.4" height="18" rx="5" fill="#E8EAEE" stroke="none" strokeDasharray="3 2" />
                <text x="576.9" y="17" textAnchor="middle" fontSize="11" fill="#4B5160">{tt("等待")}</text>
                <rect x="683.1" y="4" width="125.4" height="18" rx="5" fill="#E8EAEE" stroke="none" strokeDasharray="3 2" />
                <text x="746.8" y="17" textAnchor="middle" fontSize="11" fill="#4B5160">{tt("第 1 遍")}</text>
                <rect x="810.5" y="4" width="104.2" height="18" rx="5" fill="#E8EAEE" stroke="none" strokeDasharray="3 2" />
                <text x="863.6" y="17" textAnchor="middle" fontSize="11" fill="#4B5160">{tt("第 2 遍")}</text>
                <text x="38" y="39" textAnchor="end" fontSize="11" fill="#6B7280" fontWeight="600">{"B"}</text>
                <rect x="67.2" y="26" width="465.2" height="18" rx="5" fill="#fff" stroke="#C9CDD3" strokeDasharray="3 2" />
                <text x="300.8" y="39" textAnchor="middle" fontSize="11" fill="#4B5160">{tt("升温到 336")}</text>
                <rect x="534.4" y="26" width="210.4" height="18" rx="5" fill="#fff" stroke="#C9CDD3" strokeDasharray="3 2" />
                <text x="640.6" y="39" textAnchor="middle" fontSize="11" fill="#4B5160">{tt("等待")}</text>
                <rect x="746.8" y="26" width="125.4" height="18" rx="5" fill="#fff" stroke="#C9CDD3" strokeDasharray="3 2" />
                <text x="810.5" y="39" textAnchor="middle" fontSize="11" fill="#4B5160">{tt("第 1 遍")}</text>
                <rect x="874.2" y="26" width="125.4" height="18" rx="5" fill="#fff" stroke="#C9CDD3" strokeDasharray="3 2" />
                <text x="937.9" y="39" textAnchor="middle" fontSize="11" fill="#4B5160">{tt("第 2 遍")}</text>
                <rect x="1001.6" y="26" width="125.4" height="18" rx="5" fill="#fff" stroke="#C9CDD3" strokeDasharray="3 2" />
                <text x="1065.3" y="39" textAnchor="middle" fontSize="11" fill="#4B5160">{tt("第 3 遍")}</text>
                <line x1="683.1" y1="0" x2="683.1" y2="48" stroke="#16181D" strokeWidth="1" />
              </svg>
              <div style={css("border-top: 1px solid var(--line-soft); padding-top: 8px")}>
                <div style={css("display: flex; align-items: baseline; gap: 8px; padding: 0 0 2px 46px; font-size: 12px")}>
                  <span style={css("font-weight: 600")}>{tt("碳化硅 T1")}</span>
                  <span style={css("color: var(--muted)")}>{"℃"}</span>
                </div>
                <svg width="1310" height="204" viewBox="0 0 1310 204" style={css("display: block")} aria-hidden="true">
                  <line x1="46" y1="198.0" x2="1214" y2="198.0" stroke="#EEF0F3" />
                  <text x="38" y="201.5" textAnchor="end" fontSize="10.5" fill="#9AA1AC" fontFamily="JetBrains Mono, monospace">{"20"}</text>
                  <line x1="46" y1="150.5" x2="1214" y2="150.5" stroke="#EEF0F3" />
                  <text x="38" y="154.0" textAnchor="end" fontSize="10.5" fill="#9AA1AC" fontFamily="JetBrains Mono, monospace">{"40"}</text>
                  <line x1="46" y1="103.0" x2="1214" y2="103.0" stroke="#EEF0F3" />
                  <text x="38" y="106.5" textAnchor="end" fontSize="10.5" fill="#9AA1AC" fontFamily="JetBrains Mono, monospace">{"60"}</text>
                  <line x1="46" y1="55.5" x2="1214" y2="55.5" stroke="#EEF0F3" />
                  <text x="38" y="59.0" textAnchor="end" fontSize="10.5" fill="#9AA1AC" fontFamily="JetBrains Mono, monospace">{"80"}</text>
                  <line x1="46" y1="8.0" x2="1214" y2="8.0" stroke="#EEF0F3" />
                  <text x="38" y="11.5" textAnchor="end" fontSize="10.5" fill="#9AA1AC" fontFamily="JetBrains Mono, monospace">{"100"}</text>
                  <line x1="46" y1="55.5" x2="1214" y2="55.5" stroke="#C42626" strokeWidth="1.2" strokeDasharray="5 4" />
                  <text x="1210" y="50.5" textAnchor="end" fontSize="10.5" fill="#C42626">{tt("上限 80")}</text>
                  <polyline points="46.0,186.1 51.3,186.1 56.6,186.1 61.9,186.1 67.2,186.1 72.5,181.5 77.9,177.1 83.2,172.8 88.5,168.7 93.8,164.7 99.1,160.9 104.4,157.1 109.7,153.6 115.0,150.1 120.3,146.8 125.6,143.6 130.9,140.5 136.3,137.5 141.6,134.6 146.9,131.8 152.2,129.1 157.5,126.5 162.8,124.0 168.1,121.6 173.4,119.2 178.7,117.0 184.0,114.8 189.3,112.7 194.7,110.7 200.0,108.8 205.3,106.9 210.6,105.1 215.9,103.3 221.2,101.6 226.5,100.0 231.8,98.4 237.1,96.9 242.4,95.4 247.7,94.0 253.1,92.6 258.4,91.3 263.7,90.1 269.0,88.8 274.3,87.6 279.6,86.5 284.9,85.4 290.2,84.3 295.5,83.3 300.8,82.3 306.1,81.4 311.5,80.4 316.8,79.6 322.1,78.7 327.4,77.9 332.7,77.1 338.0,76.3 343.3,75.6 348.6,74.8 353.9,74.1 359.2,73.5 364.5,72.8 369.9,72.2 375.2,71.6 380.5,71.0 385.8,70.5 391.1,69.9 396.4,69.4 401.7,68.9 407.0,68.4 412.3,68.0 417.6,67.5 422.9,67.1 428.3,66.7 433.6,66.2 438.9,65.9 444.2,65.5 449.5,65.1 454.8,64.8 460.1,64.4 465.4,64.1 470.7,63.8 476.0,63.5 481.3,63.2 486.7,62.9 492.0,62.6 497.3,62.2 502.6,61.9 507.9,61.8 513.2,61.8 518.5,61.8 523.8,61.8 529.1,61.8 534.4,61.6 539.7,61.3 545.1,61.1 550.4,61.0 555.7,61.0 561.0,61.1 566.3,61.3 571.6,61.5 576.9,61.7 582.2,61.7 587.5,61.6 592.8,61.5 598.1,61.5 603.5,61.6 608.8,61.8 614.1,62.1 619.4,62.4 624.7,62.6 630.0,62.7 635.3,62.7 640.6,62.6 645.9,62.5 651.2,62.6 656.5,62.7 661.9,63.0 667.2,63.2 672.5,63.4 677.8,63.5 683.1,63.4 688.4,63.3 693.7,63.1 699.0,63.0 704.3,63.1 709.6,63.2 714.9,63.4 720.3,63.5 725.6,63.5 730.9,63.4 736.2,63.2 741.5,63.0 746.8,62.8 752.1,62.7 757.4,62.8 762.7,62.9 768.0,63.0 773.3,63.0 778.7,63.0 784.0,62.8 789.3,62.5 794.6,62.3 799.9,62.2 805.2,62.2 810.5,62.4 815.8,62.5 821.1,62.6 826.4,62.6 831.7,62.5 837.1,62.3 842.4,62.1 847.7,62.0 853.0,62.0 858.3,62.2 863.6,62.4 868.9,62.5 874.2,62.6 879.5,62.6 884.8,62.4 890.1,62.3 895.5,62.2 900.8,62.2 906.1,62.3 911.4,62.5 916.7,62.7 922.0,62.9 927.3,62.8 932.6,62.7 937.9,62.6 943.2,62.4 948.5,62.4 953.9,62.5 959.2,62.7 964.5,62.9 969.8,63.0 975.1,63.1 980.4,62.9 985.7,62.8 991.0,62.6 996.3,62.5 1001.6,62.6 1006.9,62.7 1012.3,62.9 1017.6,63.0 1022.9,63.1 1028.2,63.0 1033.5,62.8 1038.8,62.6 1044.1,62.5 1049.4,62.4 1054.7,62.5 1060.0,62.7 1065.3,62.9 1070.7,62.9 1076.0,62.9 1081.3,62.7 1086.6,62.5 1091.9,62.4 1097.2,62.3 1102.5,62.4 1107.8,62.5 1113.1,62.7 1118.4,62.8 1123.7,62.8 1129.1,62.7 1134.4,62.5 1139.7,62.3 1145.0,62.3 1150.3,62.3" fill="none" stroke="#16181D" strokeWidth="1.6" strokeDasharray="6 4" opacity=".75" />
                  <polyline points="46.0,186.1 51.3,186.1 56.6,186.1 61.9,186.1 67.2,186.1 72.5,181.3 77.9,176.6 83.2,172.2 88.5,167.9 93.8,163.7 99.1,159.7 104.4,155.9 109.7,152.2 115.0,148.7 120.3,145.3 125.6,142.0 130.9,138.8 136.3,135.8 141.6,132.8 146.9,130.0 152.2,127.3 157.5,124.7 162.8,122.2 168.1,119.8 173.4,117.4 178.7,115.2 184.0,113.0 189.3,111.0 194.7,109.0 200.0,107.1 205.3,105.2 210.6,103.4 215.9,101.7 221.2,100.1 226.5,98.5 231.8,97.0 237.1,95.5 242.4,94.1 247.7,92.7 253.1,91.4 258.4,90.2 263.7,89.0 269.0,87.8 274.3,86.7 279.6,85.6 284.9,84.6 290.2,83.6 295.5,82.6 300.8,81.7 306.1,80.8 311.5,79.9 316.8,79.1 322.1,78.3 327.4,77.6 332.7,76.8 338.0,76.1 343.3,75.4 348.6,74.8 353.9,74.2 359.2,73.6 364.5,73.0 369.9,72.4 375.2,71.9 380.5,71.4 385.8,70.9 391.1,70.4 396.4,69.9 401.7,69.5 407.0,69.0 412.3,68.6 417.6,68.2 422.9,67.8 428.3,67.5 433.6,67.1 438.9,66.8 444.2,66.5 449.5,66.1 454.8,65.8 460.1,65.6 465.4,65.3 470.7,65.1 476.0,65.0 481.3,64.7 486.7,64.2 492.0,63.7 497.3,63.3 502.6,63.0 507.9,63.0 513.2,63.1 518.5,63.3 523.8,63.4 529.1,63.3 534.4,63.1 539.7,62.9 545.1,62.8 550.4,63.0 555.7,63.3 561.0,63.7 566.3,64.1 571.6,64.2 576.9,64.2 582.2,64.1 587.5,64.1 592.8,64.3 598.1,64.6 603.5,65.1 608.8,65.4 614.1,65.6 619.4,65.6 624.7,65.5 630.0,65.4 635.3,65.4 640.6,65.5 645.9,65.8 651.2,66.1 656.5,66.3 661.9,66.2 667.2,66.0 672.5,65.7 677.8,65.5 683.1,65.5 688.4,65.6 693.7,65.8 699.0,65.9 704.3,65.0 709.6,64.6 714.9,64.0 720.3,63.2 725.6,62.4 730.9,61.4 736.2,60.4 741.5,59.2 746.8,58.1 752.1,56.8 757.4,55.5 762.7,54.2 768.0,52.8 773.3,51.3 778.7,49.9 784.0,50.9 789.3,52.0 794.6,53.1 799.9,54.1 805.2,54.9 810.5,55.4 815.8,55.7 821.1,56.0 826.4,56.5 831.7,57.0 837.1,57.4 842.4,57.6 847.7,57.6 853.0,57.6 858.3,57.8 863.6,58.1 868.9,58.4 874.2,58.5 879.5,58.4 884.8,58.2 890.1,58.3 895.5,58.5 900.8,58.7 906.1,58.8 911.4,58.7 916.7,58.5" fill="none" stroke="#16181D" strokeWidth="2" />
                  <circle cx="916.7" cy="58.5" r="3.5" fill="#16181D" />
                  <text x="924.7" y="62.5" fontSize="11" fill="#16181D" fontFamily="JetBrains Mono, monospace" fontWeight="600">{"A 78.7"}</text>
                  <text x="1222" y="74.3" fontSize="11" fill="#16181D" fontFamily="JetBrains Mono, monospace" opacity=".8">{"B 77.1"}</text>
                  <circle cx="683.1" cy="65.5" r="3.5" fill="#fff" stroke="#16181D" strokeWidth="1.8" />
                  <circle cx="683.1" cy="63.4" r="3.5" fill="#fff" stroke="#16181D" strokeWidth="1.8" />
                  <line x1="683.1" y1="0" x2="683.1" y2="198" stroke="#16181D" strokeWidth="1" />
                </svg>
              </div>
              <div style={css("border-top: 1px solid var(--line-soft); padding-top: 8px")}>
                <div style={css("display: flex; align-items: baseline; gap: 8px; padding: 0 0 2px 46px; font-size: 12px")}>
                  <span style={css("font-weight: 600")}>{tt("管式高温炉 炉温")}</span>
                  <span style={css("color: var(--muted)")}>{"℃"}</span>
                </div>
                <svg width="1310" height="134" viewBox="0 0 1310 134" style={css("display: block")} aria-hidden="true">
                  <line x1="46" y1="128.0" x2="1214" y2="128.0" stroke="#EEF0F3" />
                  <text x="38" y="131.5" textAnchor="end" fontSize="10.5" fill="#9AA1AC" fontFamily="JetBrains Mono, monospace">{"0"}</text>
                  <line x1="46" y1="93.7" x2="1214" y2="93.7" stroke="#EEF0F3" />
                  <text x="38" y="97.2" textAnchor="end" fontSize="10.5" fill="#9AA1AC" fontFamily="JetBrains Mono, monospace">{"100"}</text>
                  <line x1="46" y1="59.4" x2="1214" y2="59.4" stroke="#EEF0F3" />
                  <text x="38" y="62.9" textAnchor="end" fontSize="10.5" fill="#9AA1AC" fontFamily="JetBrains Mono, monospace">{"200"}</text>
                  <line x1="46" y1="25.1" x2="1214" y2="25.1" stroke="#EEF0F3" />
                  <text x="38" y="28.6" textAnchor="end" fontSize="10.5" fill="#9AA1AC" fontFamily="JetBrains Mono, monospace">{"300"}</text>
                  <polyline points="46.0,119.4 51.3,114.8 56.6,110.3 61.9,106.1 67.2,102.0 72.5,98.1 77.9,94.4 83.2,90.8 88.5,87.4 93.8,84.1 99.1,81.0 104.4,78.1 109.7,75.2 115.0,72.5 120.3,69.9 125.6,67.4 130.9,65.0 136.3,62.7 141.6,60.5 146.9,58.5 152.2,56.5 157.5,54.6 162.8,52.7 168.1,51.0 173.4,49.3 178.7,47.7 184.0,46.2 189.3,44.7 194.7,43.3 200.0,42.0 205.3,40.7 210.6,39.5 215.9,38.4 221.2,37.2 226.5,36.2 231.8,35.2 237.1,34.2 242.4,33.2 247.7,32.3 253.1,31.5 258.4,30.7 263.7,29.9 269.0,29.2 274.3,28.4 279.6,27.8 284.9,27.1 290.2,26.5 295.5,25.9 300.8,25.3 306.1,24.8 311.5,24.2 316.8,23.7 322.1,23.3 327.4,22.8 332.7,22.4 338.0,22.0 343.3,21.6 348.6,21.2 353.9,20.8 359.2,20.5 364.5,20.1 369.9,19.8 375.2,19.5 380.5,19.2 385.8,18.9 391.1,18.7 396.4,18.4 401.7,18.2 407.0,17.9 412.3,17.7 417.6,17.5 422.9,17.3 428.3,17.1 433.6,16.9 438.9,16.7 444.2,16.5 449.5,16.4 454.8,16.2 460.1,16.1 465.4,15.9 470.7,15.8 476.0,15.7 481.3,15.5 486.7,15.4 492.0,15.3 497.3,15.2 502.6,15.1 507.9,15.0 513.2,14.9 518.5,14.8 523.8,14.7 529.1,14.6 534.4,13.0 539.7,13.0 545.1,13.0 550.4,13.0 555.7,13.0 561.0,12.9 566.3,12.9 571.6,12.9 576.9,12.8 582.2,12.8 587.5,12.8 592.8,12.7 598.1,12.7 603.5,12.7 608.8,12.7 614.1,12.7 619.4,12.7 624.7,12.7 630.0,12.7 635.3,12.8 640.6,12.8 645.9,12.8 651.2,12.8 656.5,12.8 661.9,12.9 667.2,12.9 672.5,12.9 677.8,12.9 683.1,12.9 688.4,12.9 693.7,12.8 699.0,12.8 704.3,12.8 709.6,12.8 714.9,12.8 720.3,12.8 725.6,12.8 730.9,12.8 736.2,12.8 741.5,12.8 746.8,12.8 752.1,12.8 757.4,12.8 762.7,12.8 768.0,12.8 773.3,12.8 778.7,12.8 784.0,12.8 789.3,12.8 794.6,12.8 799.9,12.8 805.2,12.8 810.5,12.8 815.8,12.8 821.1,12.8 826.4,12.8 831.7,12.8 837.1,12.8 842.4,12.8 847.7,12.8 853.0,12.8 858.3,12.8 863.6,12.8 868.9,12.8 874.2,12.8 879.5,12.8 884.8,12.8 890.1,12.8 895.5,12.8 900.8,12.8 906.1,12.8 911.4,12.8 916.7,12.8 922.0,12.8 927.3,12.8 932.6,12.8 937.9,12.8 943.2,12.8 948.5,12.8 953.9,12.8 959.2,12.8 964.5,12.8 969.8,12.8 975.1,12.8 980.4,12.8 985.7,12.8 991.0,12.8 996.3,12.8 1001.6,12.8 1006.9,12.8 1012.3,12.8 1017.6,12.8 1022.9,12.8 1028.2,12.8 1033.5,12.8 1038.8,12.8 1044.1,12.8 1049.4,12.8 1054.7,12.8 1060.0,12.8 1065.3,12.8 1070.7,12.8 1076.0,12.8 1081.3,12.8 1086.6,12.8 1091.9,12.8 1097.2,12.8 1102.5,12.8 1107.8,12.8 1113.1,12.8 1118.4,12.8 1123.7,12.8 1129.1,12.8 1134.4,12.8 1139.7,12.8 1145.0,12.8 1150.3,12.8" fill="none" stroke="#E07A1F" strokeWidth="1.6" strokeDasharray="6 4" opacity=".75" />
                  <polyline points="46.0,119.4 51.3,114.7 56.6,110.2 61.9,105.8 67.2,101.7 72.5,97.8 77.9,94.1 83.2,90.5 88.5,87.1 93.8,83.9 99.1,80.8 104.4,77.9 109.7,75.1 115.0,72.4 120.3,69.9 125.6,67.5 130.9,65.2 136.3,63.0 141.6,60.9 146.9,58.9 152.2,57.0 157.5,55.1 162.8,53.4 168.1,51.8 173.4,50.2 178.7,48.7 184.0,47.3 189.3,45.9 194.7,44.6 200.0,43.4 205.3,42.2 210.6,41.1 215.9,40.0 221.2,39.0 226.5,38.0 231.8,37.1 237.1,36.2 242.4,35.4 247.7,34.6 253.1,33.8 258.4,33.1 263.7,32.4 269.0,31.7 274.3,31.1 279.6,30.5 284.9,29.9 290.2,29.4 295.5,28.8 300.8,28.3 306.1,27.9 311.5,27.4 316.8,27.0 322.1,26.6 327.4,26.2 332.7,25.8 338.0,25.5 343.3,25.1 348.6,24.8 353.9,24.5 359.2,24.2 364.5,23.9 369.9,23.7 375.2,23.4 380.5,23.2 385.8,22.9 391.1,22.7 396.4,22.5 401.7,22.3 407.0,22.1 412.3,22.0 417.6,21.8 422.9,21.6 428.3,21.5 433.6,21.3 438.9,21.2 444.2,21.0 449.5,20.9 454.8,20.8 460.1,20.7 465.4,20.6 470.7,20.4 476.0,20.3 481.3,20.2 486.7,20.2 492.0,20.1 497.3,20.0 502.6,19.9 507.9,19.8 513.2,18.3 518.5,18.4 523.8,18.4 529.1,18.5 534.4,18.5 539.7,18.5 545.1,18.5 550.4,18.5 555.7,18.5 561.0,18.4 566.3,18.4 571.6,18.4 576.9,18.3 582.2,18.3 587.5,18.2 592.8,18.2 598.1,18.2 603.5,18.2 608.8,18.2 614.1,18.2 619.4,18.2 624.7,18.2 630.0,18.2 635.3,18.2 640.6,18.3 645.9,18.3 651.2,18.3 656.5,18.3 661.9,18.3 667.2,18.4 672.5,18.4 677.8,18.4 683.1,18.4 688.4,18.3 693.7,18.3 699.0,18.3 704.3,18.3 709.6,18.3 714.9,18.3 720.3,18.3 725.6,18.3 730.9,18.2 736.2,18.2 741.5,18.2 746.8,18.2 752.1,18.2 757.4,18.3 762.7,18.3 768.0,18.3 773.3,18.3 778.7,18.3 784.0,18.3 789.3,18.3 794.6,18.3 799.9,18.3 805.2,18.3 810.5,18.3 815.8,18.3 821.1,18.3 826.4,18.3 831.7,18.3 837.1,18.3 842.4,18.3 847.7,18.3 853.0,18.3 858.3,18.3 863.6,18.3 868.9,18.3 874.2,18.3 879.5,18.3 884.8,18.3 890.1,18.3 895.5,18.3 900.8,18.3 906.1,18.3 911.4,18.3 916.7,18.3" fill="none" stroke="#E07A1F" strokeWidth="2" />
                  <circle cx="916.7" cy="18.3" r="3.5" fill="#E07A1F" />
                  <text x="924.7" y="22.3" fontSize="11" fill="#E07A1F" fontFamily="JetBrains Mono, monospace" fontWeight="600">{"A 320"}</text>
                  <text x="1222" y="8.8" fontSize="11" fill="#E07A1F" fontFamily="JetBrains Mono, monospace" opacity=".8">{"B 336"}</text>
                  <circle cx="683.1" cy="18.4" r="3.5" fill="#fff" stroke="#E07A1F" strokeWidth="1.8" />
                  <circle cx="683.1" cy="12.9" r="3.5" fill="#fff" stroke="#E07A1F" strokeWidth="1.8" />
                  <line x1="683.1" y1="0" x2="683.1" y2="128" stroke="#16181D" strokeWidth="1" />
                </svg>
              </div>
              <div style={css("border-top: 1px solid var(--line-soft); padding-top: 8px")}>
                <div style={css("display: flex; align-items: baseline; gap: 8px; padding: 0 0 2px 46px; font-size: 12px")}>
                  <span style={css("font-weight: 600")}>{tt("碳化硅 背压")}</span>
                  <span style={css("color: var(--muted)")}>{"Bar"}</span>
                </div>
                <svg width="1310" height="104" viewBox="0 0 1310 104" style={css("display: block")} aria-hidden="true">
                  <line x1="46" y1="98.0" x2="1214" y2="98.0" stroke="#EEF0F3" />
                  <text x="38" y="101.5" textAnchor="end" fontSize="10.5" fill="#9AA1AC" fontFamily="JetBrains Mono, monospace">{"0"}</text>
                  <line x1="46" y1="53.0" x2="1214" y2="53.0" stroke="#EEF0F3" />
                  <text x="38" y="56.5" textAnchor="end" fontSize="10.5" fill="#9AA1AC" fontFamily="JetBrains Mono, monospace">{"2"}</text>
                  <line x1="46" y1="8.0" x2="1214" y2="8.0" stroke="#EEF0F3" />
                  <text x="38" y="11.5" textAnchor="end" fontSize="10.5" fill="#9AA1AC" fontFamily="JetBrains Mono, monospace">{"4"}</text>
                  <polyline points="46.0,98.0 51.3,98.0 56.6,14.0 61.9,13.7 67.2,13.6 72.5,13.7 77.9,13.9 83.2,14.2 88.5,14.6 93.8,15.0 99.1,15.4 104.4,15.7 109.7,15.8 115.0,15.9 120.3,15.7 125.6,15.4 130.9,15.1 136.3,14.6 141.6,14.2 146.9,13.9 152.2,13.7 157.5,13.6 162.8,13.7 168.1,13.9 173.4,14.3 178.7,14.7 184.0,15.1 189.3,15.5 194.7,15.7 200.0,15.9 205.3,15.8 210.6,15.7 215.9,15.4 221.2,15.0 226.5,14.5 231.8,14.2 237.1,13.8 242.4,13.7 247.7,13.6 253.1,13.8 258.4,14.0 263.7,14.4 269.0,14.8 274.3,15.2 279.6,15.6 284.9,15.8 290.2,15.9 295.5,15.8 300.8,15.6 306.1,15.3 311.5,14.9 316.8,14.4 322.1,14.1 327.4,13.8 332.7,13.6 338.0,13.6 343.3,13.8 348.6,14.1 353.9,14.5 359.2,14.9 364.5,15.3 369.9,15.6 375.2,15.8 380.5,15.9 385.8,15.8 391.1,15.5 396.4,15.2 401.7,14.8 407.0,14.3 412.3,14.0 417.6,13.7 422.9,13.6 428.3,13.7 433.6,13.9 438.9,14.2 444.2,14.6 449.5,15.0 454.8,15.4 460.1,15.7 465.4,15.8 470.7,15.9 476.0,15.7 481.3,15.4 486.7,15.1 492.0,14.7 497.3,14.3 502.6,13.9 507.9,13.7 513.2,13.6 518.5,13.7 523.8,13.9 529.1,14.3 534.4,14.7 539.7,15.1 545.1,15.5 550.4,15.7 555.7,15.9 561.0,15.8 566.3,15.7 571.6,15.4 576.9,15.0 582.2,14.6 587.5,14.2 592.8,13.9 598.1,13.7 603.5,13.6 608.8,13.8 614.1,14.0 619.4,14.4 624.7,14.8 630.0,15.2 635.3,15.5 640.6,15.8 645.9,15.9 651.2,15.8 656.5,15.6 661.9,15.3 667.2,14.9 672.5,14.5 677.8,14.1 683.1,13.8 688.4,13.6 693.7,13.6 699.0,13.8 704.3,14.1 709.6,14.5 714.9,14.9 720.3,15.3 725.6,15.6 730.9,15.8 736.2,15.9 741.5,15.8 746.8,15.5 752.1,15.2 757.4,14.8 762.7,14.4 768.0,14.0 773.3,13.7 778.7,13.6 784.0,13.7 789.3,13.9 794.6,14.2 799.9,14.6 805.2,15.0 810.5,15.4 815.8,15.7 821.1,15.8 826.4,15.9 831.7,15.7 837.1,15.5 842.4,15.1 847.7,14.7 853.0,14.3 858.3,13.9 863.6,13.7 868.9,13.6 874.2,13.7 879.5,13.9 884.8,14.3 890.1,14.7 895.5,15.1 900.8,15.5 906.1,15.7 911.4,15.9 916.7,15.8 922.0,15.7 927.3,15.4 932.6,15.0 937.9,14.6 943.2,14.2 948.5,13.9 953.9,13.7 959.2,13.6 964.5,13.7 969.8,14.0 975.1,14.4 980.4,14.8 985.7,15.2 991.0,15.5 996.3,15.8 1001.6,15.9 1006.9,15.8 1012.3,15.6 1017.6,15.3 1022.9,14.9 1028.2,14.5 1033.5,14.1 1038.8,13.8 1044.1,13.6 1049.4,13.6 1054.7,13.8 1060.0,14.1 1065.3,14.5 1070.7,14.9 1076.0,15.3 1081.3,15.6 1086.6,15.8 1091.9,15.9 1097.2,15.8 1102.5,15.5 1107.8,15.2 1113.1,14.8 1118.4,14.4 1123.7,14.0 1129.1,13.7 1134.4,13.6 1139.7,13.7 1145.0,13.9 1150.3,14.2" fill="none" stroke="#3F6FB5" strokeWidth="1.6" strokeDasharray="6 4" opacity=".75" />
                  <polyline points="46.0,98.0 51.3,98.0 56.6,29.5 61.9,29.2 67.2,29.2 72.5,29.4 77.9,29.7 83.2,30.3 88.5,30.8 93.8,31.4 99.1,31.7 104.4,31.8 109.7,31.7 115.0,31.4 120.3,30.9 125.6,30.4 130.9,29.8 136.3,29.4 141.6,29.2 146.9,29.2 152.2,29.4 157.5,29.9 162.8,30.4 168.1,31.0 173.4,31.4 178.7,31.8 184.0,31.8 189.3,31.7 194.7,31.3 200.0,30.8 205.3,30.3 210.6,29.7 215.9,29.3 221.2,29.2 226.5,29.2 231.8,29.5 237.1,30.0 242.4,30.5 247.7,31.1 253.1,31.5 258.4,31.8 263.7,31.8 269.0,31.6 274.3,31.2 279.6,30.7 284.9,30.1 290.2,29.6 295.5,29.3 300.8,29.2 306.1,29.3 311.5,29.6 316.8,30.1 322.1,30.6 327.4,31.2 332.7,31.6 338.0,31.8 343.3,31.8 348.6,31.6 353.9,31.1 359.2,30.6 364.5,30.0 369.9,29.5 375.2,29.2 380.5,29.2 385.8,29.3 391.1,29.7 396.4,30.2 401.7,30.8 407.0,31.3 412.3,31.7 417.6,31.8 422.9,31.8 428.3,31.5 433.6,31.0 438.9,30.5 444.2,29.9 449.5,29.5 454.8,29.2 460.1,29.2 465.4,29.4 470.7,29.8 476.0,30.3 481.3,30.9 486.7,31.4 492.0,31.7 497.3,31.8 502.6,31.7 507.9,31.4 513.2,30.9 518.5,30.3 523.8,29.8 529.1,29.4 534.4,29.2 539.7,29.2 545.1,29.5 550.4,29.9 555.7,30.4 561.0,31.0 566.3,31.5 571.6,31.8 576.9,31.8 582.2,31.7 587.5,31.3 592.8,30.8 598.1,30.2 603.5,29.7 608.8,29.3 614.1,29.2 619.4,29.2 624.7,29.5 630.0,30.0 635.3,30.6 640.6,31.1 645.9,31.6 651.2,31.8 656.5,31.8 661.9,31.6 667.2,31.2 672.5,30.7 677.8,30.1 683.1,29.6 688.4,29.3 693.7,29.2 699.0,29.3 704.3,29.6 709.6,30.1 714.9,30.7 720.3,31.2 725.6,31.6 730.9,31.8 736.2,31.8 741.5,31.5 746.8,31.1 752.1,30.5 757.4,30.0 762.7,29.5 768.0,29.2 773.3,26.5 778.7,26.6 784.0,27.0 789.3,27.5 794.6,28.1 799.9,28.6 805.2,29.0 810.5,29.1 815.8,29.1 821.1,28.8 826.4,28.3 831.7,30.4 837.1,29.9 842.4,29.4 847.7,29.2 853.0,29.2 858.3,29.4 863.6,29.8 868.9,30.4 874.2,30.9 879.5,31.4 884.8,31.7 890.1,31.8 895.5,31.7 900.8,31.4 906.1,30.9 911.4,30.3 916.7,29.8" fill="none" stroke="#3F6FB5" strokeWidth="2" />
                  <circle cx="916.7" cy="29.8" r="3.5" fill="#3F6FB5" />
                  <text x="924.7" y="33.8" fontSize="11" fill="#3F6FB5" fontFamily="JetBrains Mono, monospace" fontWeight="600">{"A 3.03"}</text>
                  <text x="1222" y="18.2" fontSize="11" fill="#3F6FB5" fontFamily="JetBrains Mono, monospace" opacity=".8">{"B 3.73"}</text>
                  <circle cx="683.1" cy="29.6" r="3.5" fill="#fff" stroke="#3F6FB5" strokeWidth="1.8" />
                  <circle cx="683.1" cy="13.8" r="3.5" fill="#fff" stroke="#3F6FB5" strokeWidth="1.8" />
                  <line x1="683.1" y1="0" x2="683.1" y2="98" stroke="#16181D" strokeWidth="1" />
                </svg>
              </div>
              <div style={css("border-top: 1px solid var(--line-soft); padding-top: 8px")}>
                <div style={css("display: flex; align-items: baseline; gap: 8px; padding: 0 0 2px 46px; font-size: 12px")}>
                  <span style={css("font-weight: 600")}>{tt("柱塞泵 流速")}</span>
                  <span style={css("color: var(--muted)")}>{"mL/min"}</span>
                </div>
                <svg width="1310" height="104" viewBox="0 0 1310 104" style={css("display: block")} aria-hidden="true">
                  <line x1="46" y1="98.0" x2="1214" y2="98.0" stroke="#EEF0F3" />
                  <text x="38" y="101.5" textAnchor="end" fontSize="10.5" fill="#9AA1AC" fontFamily="JetBrains Mono, monospace">{"1.4"}</text>
                  <line x1="46" y1="53.0" x2="1214" y2="53.0" stroke="#EEF0F3" />
                  <text x="38" y="56.5" textAnchor="end" fontSize="10.5" fill="#9AA1AC" fontFamily="JetBrains Mono, monospace">{"1.8"}</text>
                  <line x1="46" y1="8.0" x2="1214" y2="8.0" stroke="#EEF0F3" />
                  <text x="38" y="11.5" textAnchor="end" fontSize="10.5" fill="#9AA1AC" fontFamily="JetBrains Mono, monospace">{"2.2"}</text>
                  <polyline points="46.0,73.2 51.3,73.2 51.3,73.2 56.6,73.2 56.6,73.2 61.9,73.2 61.9,73.2 67.2,73.2 67.2,73.2 72.5,73.2 72.5,73.2 77.9,73.2 77.9,73.2 83.2,73.2 83.2,73.2 88.5,73.2 88.5,73.2 93.8,73.2 93.8,73.2 99.1,73.2 99.1,73.2 104.4,73.2 104.4,73.2 109.7,73.2 109.7,73.2 115.0,73.2 115.0,73.2 120.3,73.2 120.3,73.2 125.6,73.2 125.6,73.2 130.9,73.2 130.9,73.2 136.3,73.2 136.3,73.2 141.6,73.2 141.6,73.2 146.9,73.2 146.9,73.2 152.2,73.2 152.2,73.2 157.5,73.2 157.5,73.2 162.8,73.2 162.8,73.2 168.1,73.2 168.1,73.2 173.4,73.2 173.4,73.2 178.7,73.2 178.7,73.2 184.0,73.2 184.0,73.2 189.3,73.2 189.3,73.2 194.7,73.2 194.7,73.2 200.0,73.2 200.0,73.2 205.3,73.2 205.3,73.2 210.6,73.2 210.6,73.2 215.9,73.2 215.9,73.2 221.2,73.2 221.2,73.2 226.5,73.2 226.5,73.2 231.8,73.2 231.8,73.2 237.1,73.2 237.1,73.2 242.4,73.2 242.4,73.2 247.7,73.2 247.7,73.2 253.1,73.2 253.1,73.2 258.4,73.2 258.4,73.2 263.7,73.2 263.7,73.2 269.0,73.2 269.0,73.2 274.3,73.2 274.3,73.2 279.6,73.2 279.6,73.2 284.9,73.2 284.9,73.2 290.2,73.2 290.2,73.2 295.5,73.2 295.5,73.2 300.8,73.2 300.8,73.2 306.1,73.2 306.1,73.2 311.5,73.2 311.5,73.2 316.8,73.2 316.8,73.2 322.1,73.2 322.1,73.2 327.4,73.2 327.4,73.2 332.7,73.2 332.7,73.2 338.0,73.2 338.0,73.2 343.3,73.2 343.3,73.2 348.6,73.2 348.6,73.2 353.9,73.2 353.9,73.2 359.2,73.2 359.2,73.2 364.5,73.2 364.5,73.2 369.9,73.2 369.9,73.2 375.2,73.2 375.2,73.2 380.5,73.2 380.5,73.2 385.8,73.2 385.8,73.2 391.1,73.2 391.1,73.2 396.4,73.2 396.4,73.2 401.7,73.2 401.7,73.2 407.0,73.2 407.0,73.2 412.3,73.2 412.3,73.2 417.6,73.2 417.6,73.2 422.9,73.2 422.9,73.2 428.3,73.2 428.3,73.2 433.6,73.2 433.6,73.2 438.9,73.2 438.9,73.2 444.2,73.2 444.2,73.2 449.5,73.2 449.5,73.2 454.8,73.2 454.8,73.2 460.1,73.2 460.1,73.2 465.4,73.2 465.4,73.2 470.7,73.2 470.7,73.2 476.0,73.2 476.0,73.2 481.3,73.2 481.3,73.2 486.7,73.2 486.7,73.2 492.0,73.2 492.0,73.2 497.3,73.2 497.3,73.2 502.6,73.2 502.6,73.2 507.9,73.2 507.9,73.2 513.2,73.2 513.2,73.2 518.5,73.2 518.5,73.2 523.8,73.2 523.8,73.2 529.1,73.2 529.1,73.2 534.4,73.2 534.4,73.2 539.7,73.2 539.7,73.2 545.1,73.2 545.1,73.2 550.4,73.2 550.4,73.2 555.7,73.2 555.7,73.2 561.0,73.2 561.0,73.2 566.3,73.2 566.3,73.2 571.6,73.2 571.6,73.2 576.9,73.2 576.9,73.2 582.2,73.2 582.2,73.2 587.5,73.2 587.5,73.2 592.8,73.2 592.8,73.2 598.1,73.2 598.1,73.2 603.5,73.2 603.5,73.2 608.8,73.2 608.8,73.2 614.1,73.2 614.1,73.2 619.4,73.2 619.4,73.2 624.7,73.2 624.7,73.2 630.0,73.2 630.0,73.2 635.3,73.2 635.3,73.2 640.6,73.2 640.6,73.2 645.9,73.2 645.9,73.2 651.2,73.2 651.2,73.2 656.5,73.2 656.5,73.2 661.9,73.2 661.9,73.2 667.2,73.2 667.2,73.2 672.5,73.2 672.5,73.2 677.8,73.2 677.8,73.2 683.1,73.2 683.1,73.2 688.4,73.2 688.4,73.2 693.7,73.2 693.7,73.2 699.0,73.2 699.0,73.2 704.3,73.2 704.3,73.2 709.6,73.2 709.6,73.2 714.9,73.2 714.9,73.2 720.3,73.2 720.3,73.2 725.6,73.2 725.6,73.2 730.9,73.2 730.9,73.2 736.2,73.2 736.2,73.2 741.5,73.2 741.5,73.2 746.8,73.2 746.8,73.2 752.1,73.2 752.1,73.2 757.4,73.2 757.4,73.2 762.7,73.2 762.7,73.2 768.0,73.2 768.0,73.2 773.3,73.2 773.3,73.2 778.7,73.2 778.7,73.2 784.0,73.2 784.0,73.2 789.3,73.2 789.3,73.2 794.6,73.2 794.6,73.2 799.9,73.2 799.9,73.2 805.2,73.2 805.2,73.2 810.5,73.2 810.5,73.2 815.8,73.2 815.8,73.2 821.1,73.2 821.1,73.2 826.4,73.2 826.4,73.2 831.7,73.2 831.7,73.2 837.1,73.2 837.1,73.2 842.4,73.2 842.4,73.2 847.7,73.2 847.7,73.2 853.0,73.2 853.0,73.2 858.3,73.2 858.3,73.2 863.6,73.2 863.6,73.2 868.9,73.2 868.9,73.2 874.2,73.2 874.2,73.2 879.5,73.2 879.5,73.2 884.8,73.2 884.8,73.2 890.1,73.2 890.1,73.2 895.5,73.2 895.5,73.2 900.8,73.2 900.8,73.2 906.1,73.2 906.1,73.2 911.4,73.2 911.4,73.2 916.7,73.2 916.7,73.2 922.0,73.2 922.0,73.2 927.3,73.2 927.3,73.2 932.6,73.2 932.6,73.2 937.9,73.2 937.9,73.2 943.2,73.2 943.2,73.2 948.5,73.2 948.5,73.2 953.9,73.2 953.9,73.2 959.2,73.2 959.2,73.2 964.5,73.2 964.5,73.2 969.8,73.2 969.8,73.2 975.1,73.2 975.1,73.2 980.4,73.2 980.4,73.2 985.7,73.2 985.7,73.2 991.0,73.2 991.0,73.2 996.3,73.2 996.3,73.2 1001.6,73.2 1001.6,73.2 1006.9,73.2 1006.9,73.2 1012.3,73.2 1012.3,73.2 1017.6,73.2 1017.6,73.2 1022.9,73.2 1022.9,73.2 1028.2,73.2 1028.2,73.2 1033.5,73.2 1033.5,73.2 1038.8,73.2 1038.8,73.2 1044.1,73.2 1044.1,73.2 1049.4,73.2 1049.4,73.2 1054.7,73.2 1054.7,73.2 1060.0,73.2 1060.0,73.2 1065.3,73.2 1065.3,73.2 1070.7,73.2 1070.7,73.2 1076.0,73.2 1076.0,73.2 1081.3,73.2 1081.3,73.2 1086.6,73.2 1086.6,73.2 1091.9,73.2 1091.9,73.2 1097.2,73.2 1097.2,73.2 1102.5,73.2 1102.5,73.2 1107.8,73.2 1107.8,73.2 1113.1,73.2 1113.1,73.2 1118.4,73.2 1118.4,73.2 1123.7,73.2 1123.7,73.2 1129.1,73.2 1129.1,73.2 1134.4,73.2 1134.4,73.2 1139.7,73.2 1139.7,73.2 1145.0,73.2 1145.0,73.2 1150.3,73.2 1150.3,73.2" fill="none" stroke="#1D9E75" strokeWidth="1.6" strokeDasharray="6 4" opacity=".75" />
                  <polyline points="46.0,30.5 51.3,30.5 51.3,30.5 56.6,30.5 56.6,30.5 61.9,30.5 61.9,30.5 67.2,30.5 67.2,30.5 72.5,30.5 72.5,30.5 77.9,30.5 77.9,30.5 83.2,30.5 83.2,30.5 88.5,30.5 88.5,30.5 93.8,30.5 93.8,30.5 99.1,30.5 99.1,30.5 104.4,30.5 104.4,30.5 109.7,30.5 109.7,30.5 115.0,30.5 115.0,30.5 120.3,30.5 120.3,30.5 125.6,30.5 125.6,30.5 130.9,30.5 130.9,30.5 136.3,30.5 136.3,30.5 141.6,30.5 141.6,30.5 146.9,30.5 146.9,30.5 152.2,30.5 152.2,30.5 157.5,30.5 157.5,30.5 162.8,30.5 162.8,30.5 168.1,30.5 168.1,30.5 173.4,30.5 173.4,30.5 178.7,30.5 178.7,30.5 184.0,30.5 184.0,30.5 189.3,30.5 189.3,30.5 194.7,30.5 194.7,30.5 200.0,30.5 200.0,30.5 205.3,30.5 205.3,30.5 210.6,30.5 210.6,30.5 215.9,30.5 215.9,30.5 221.2,30.5 221.2,30.5 226.5,30.5 226.5,30.5 231.8,30.5 231.8,30.5 237.1,30.5 237.1,30.5 242.4,30.5 242.4,30.5 247.7,30.5 247.7,30.5 253.1,30.5 253.1,30.5 258.4,30.5 258.4,30.5 263.7,30.5 263.7,30.5 269.0,30.5 269.0,30.5 274.3,30.5 274.3,30.5 279.6,30.5 279.6,30.5 284.9,30.5 284.9,30.5 290.2,30.5 290.2,30.5 295.5,30.5 295.5,30.5 300.8,30.5 300.8,30.5 306.1,30.5 306.1,30.5 311.5,30.5 311.5,30.5 316.8,30.5 316.8,30.5 322.1,30.5 322.1,30.5 327.4,30.5 327.4,30.5 332.7,30.5 332.7,30.5 338.0,30.5 338.0,30.5 343.3,30.5 343.3,30.5 348.6,30.5 348.6,30.5 353.9,30.5 353.9,30.5 359.2,30.5 359.2,30.5 364.5,30.5 364.5,30.5 369.9,30.5 369.9,30.5 375.2,30.5 375.2,30.5 380.5,30.5 380.5,30.5 385.8,30.5 385.8,30.5 391.1,30.5 391.1,30.5 396.4,30.5 396.4,30.5 401.7,30.5 401.7,30.5 407.0,30.5 407.0,30.5 412.3,30.5 412.3,30.5 417.6,30.5 417.6,30.5 422.9,30.5 422.9,30.5 428.3,30.5 428.3,30.5 433.6,30.5 433.6,30.5 438.9,30.5 438.9,30.5 444.2,30.5 444.2,30.5 449.5,30.5 449.5,30.5 454.8,30.5 454.8,30.5 460.1,30.5 460.1,30.5 465.4,30.5 465.4,30.5 470.7,30.5 470.7,30.5 476.0,30.5 476.0,30.5 481.3,30.5 481.3,30.5 486.7,30.5 486.7,30.5 492.0,30.5 492.0,30.5 497.3,30.5 497.3,30.5 502.6,30.5 502.6,30.5 507.9,30.5 507.9,30.5 513.2,30.5 513.2,30.5 518.5,30.5 518.5,30.5 523.8,30.5 523.8,30.5 529.1,30.5 529.1,30.5 534.4,30.5 534.4,30.5 539.7,30.5 539.7,30.5 545.1,30.5 545.1,30.5 550.4,30.5 550.4,30.5 555.7,30.5 555.7,30.5 561.0,30.5 561.0,30.5 566.3,30.5 566.3,30.5 571.6,30.5 571.6,30.5 576.9,30.5 576.9,30.5 582.2,30.5 582.2,30.5 587.5,30.5 587.5,30.5 592.8,30.5 592.8,30.5 598.1,30.5 598.1,30.5 603.5,30.5 603.5,30.5 608.8,30.5 608.8,30.5 614.1,30.5 614.1,30.5 619.4,30.5 619.4,30.5 624.7,30.5 624.7,30.5 630.0,30.5 630.0,30.5 635.3,30.5 635.3,30.5 640.6,30.5 640.6,30.5 645.9,30.5 645.9,30.5 651.2,30.5 651.2,30.5 656.5,30.5 656.5,30.5 661.9,30.5 661.9,30.5 667.2,30.5 667.2,30.5 672.5,30.5 672.5,30.5 677.8,30.5 677.8,30.5 683.1,30.5 683.1,30.5 688.4,30.5 688.4,30.5 693.7,30.5 693.7,30.5 699.0,30.5 699.0,30.5 704.3,30.5 704.3,30.5 709.6,30.5 709.6,30.5 714.9,30.5 714.9,30.5 720.3,30.5 720.3,30.5 725.6,30.5 725.6,30.5 730.9,30.5 730.9,30.5 736.2,30.5 736.2,30.5 741.5,30.5 741.5,30.5 746.8,30.5 746.8,30.5 752.1,30.5 752.1,30.5 757.4,30.5 757.4,30.5 762.7,30.5 762.7,30.5 768.0,30.5 768.0,30.5 773.3,30.5 773.3,30.5 778.7,30.5 778.7,30.5 784.0,30.5 784.0,53.0 789.3,53.0 789.3,53.0 794.6,53.0 794.6,53.0 799.9,53.0 799.9,53.0 805.2,53.0 805.2,53.0 810.5,53.0 810.5,53.0 815.8,53.0 815.8,53.0 821.1,53.0 821.1,53.0 826.4,53.0 826.4,53.0 831.7,53.0 831.7,53.0 837.1,53.0 837.1,53.0 842.4,53.0 842.4,53.0 847.7,53.0 847.7,53.0 853.0,53.0 853.0,53.0 858.3,53.0 858.3,53.0 863.6,53.0 863.6,53.0 868.9,53.0 868.9,53.0 874.2,53.0 874.2,53.0 879.5,53.0 879.5,53.0 884.8,53.0 884.8,53.0 890.1,53.0 890.1,53.0 895.5,53.0 895.5,53.0 900.8,53.0 900.8,53.0 906.1,53.0 906.1,53.0 911.4,53.0 911.4,53.0 916.7,53.0 916.7,53.0" fill="none" stroke="#1D9E75" strokeWidth="2" />
                  <circle cx="916.7" cy="53.0" r="3.5" fill="#1D9E75" />
                  <text x="924.7" y="57.0" fontSize="11" fill="#1D9E75" fontFamily="JetBrains Mono, monospace" fontWeight="600">{"A 1.800"}</text>
                  <text x="1222" y="77.2" fontSize="11" fill="#1D9E75" fontFamily="JetBrains Mono, monospace" opacity=".8">{"B 1.620"}</text>
                  <circle cx="683.1" cy="30.5" r="3.5" fill="#fff" stroke="#1D9E75" strokeWidth="1.8" />
                  <circle cx="683.1" cy="73.2" r="3.5" fill="#fff" stroke="#1D9E75" strokeWidth="1.8" />
                  <line x1="683.1" y1="0" x2="683.1" y2="98" stroke="#16181D" strokeWidth="1" />
                </svg>
              </div>
              <svg width="1310" height="22" style={css("display: block; border-top: 1px solid var(--line-soft)")} aria-hidden="true">
                <text x="46.0" y="14" textAnchor="middle" fontSize="10.5" fill="#9AA1AC" fontFamily="JetBrains Mono, monospace">{"0 min"}</text>
                <text x="258.4" y="14" textAnchor="middle" fontSize="10.5" fill="#9AA1AC" fontFamily="JetBrains Mono, monospace">{"10 min"}</text>
                <text x="470.7" y="14" textAnchor="middle" fontSize="10.5" fill="#9AA1AC" fontFamily="JetBrains Mono, monospace">{"20 min"}</text>
                <text x="895.5" y="14" textAnchor="middle" fontSize="10.5" fill="#9AA1AC" fontFamily="JetBrains Mono, monospace">{"40 min"}</text>
                <text x="1107.8" y="14" textAnchor="middle" fontSize="10.5" fill="#9AA1AC" fontFamily="JetBrains Mono, monospace">{"50 min"}</text>
                <rect x="649.1" y="1" width="68" height="18" rx="4" fill="#16181D" />
                <text x="683.1" y="14" textAnchor="middle" fontSize="10.5" fill="#fff" fontFamily="JetBrains Mono, monospace">{tt("第 30 min")}</text>
              </svg>
              <div style={css("position: absolute; left: 363px; top: 150px; width: 300px; padding: 10px 12px; background: #fff; border-radius: 12px; box-shadow: 0 12px 30px -10px rgba(16,24,40,0.25), 0 0 0 1px rgba(16,24,40,0.06); font-size: 12px; z-index: 3")}>
                <div style={css("display: grid; grid-template-columns: 1fr 56px 56px 56px; gap: 6px; padding-bottom: 6px; border-bottom: 1px solid var(--line-soft); margin-bottom: 2px; color: var(--muted)")}>
                  <b className="mono" style={css("color: var(--text)")}>{tt("第 30 min")}</b>
                  <span style={css("text-align: right")}>{"A"}</span>
                  <span style={css("text-align: right")}>{"B"}</span>
                  <span style={css("text-align: right")}>{"A − B"}</span>
                </div>
                <div style={css("display: grid; grid-template-columns: 1fr 56px 56px 56px; gap: 6px; line-height: 22px; align-items: center")}>
                  <span style={css("display: flex; align-items: center; gap: 6px")}>
                    <span style={css("width: 10px; border-top: 2px solid #16181D")}></span>
                    <span style={css("color: var(--muted)")}>{"T1"}</span>
                  </span>
                  <b className="mono" style={css("text-align: right")}>{"76.4"}</b>
                  <span className="mono" style={css("text-align: right; color: var(--muted)")}>{"77.2"}</span>
                  <b className="mono" style={css("text-align: right")}>{"−0.8"}</b>
                </div>
                <div style={css("display: grid; grid-template-columns: 1fr 56px 56px 56px; gap: 6px; line-height: 22px; align-items: center")}>
                  <span style={css("display: flex; align-items: center; gap: 6px")}>
                    <span style={css("width: 10px; border-top: 2px solid #E07A1F")}></span>
                    <span style={css("color: var(--muted)")}>{tt("炉温")}</span>
                  </span>
                  <b className="mono" style={css("text-align: right")}>{"320"}</b>
                  <span className="mono" style={css("text-align: right; color: var(--muted)")}>{"336"}</span>
                  <b className="mono" style={css("text-align: right")}>{"−16"}</b>
                </div>
                <div style={css("display: grid; grid-template-columns: 1fr 56px 56px 56px; gap: 6px; line-height: 22px; align-items: center")}>
                  <span style={css("display: flex; align-items: center; gap: 6px")}>
                    <span style={css("width: 10px; border-top: 2px solid #3F6FB5")}></span>
                    <span style={css("color: var(--muted)")}>{tt("背压")}</span>
                  </span>
                  <b className="mono" style={css("text-align: right")}>{"3.03"}</b>
                  <span className="mono" style={css("text-align: right; color: var(--muted)")}>{"3.71"}</span>
                  <b className="mono" style={css("text-align: right")}>{"−0.68"}</b>
                </div>
                <div style={css("display: grid; grid-template-columns: 1fr 56px 56px 56px; gap: 6px; line-height: 22px; align-items: center")}>
                  <span style={css("display: flex; align-items: center; gap: 6px")}>
                    <span style={css("width: 10px; border-top: 2px solid #1D9E75")}></span>
                    <span style={css("color: var(--muted)")}>{tt("流速")}</span>
                  </span>
                  <b className="mono" style={css("text-align: right")}>{"2.000"}</b>
                  <span className="mono" style={css("text-align: right; color: var(--muted)")}>{"1.620"}</span>
                  <b className="mono" style={css("text-align: right")}>{"+0.380"}</b>
                </div>
                <div style={css("font-size: 11px; color: var(--muted); margin-top: 4px; padding-top: 6px; border-top: 1px solid var(--line-soft)")}>{tt("A 在「第 1 遍」开头 · B 还在「等待」")}</div>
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
