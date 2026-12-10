// @ts-nocheck
// 由 tools/dc2tsx.py 从设计稿画板「Helm-InterlockEdit.dc.html」生成，之后可手改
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
          <button type="button" className="on">
            <span className="ic">
              <span className="ms " aria-hidden="true" style={css("font-size: 18px;")}>{"account_tree"}</span>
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
          <button type="button" className="round line" title={tt("回到工艺画布")} aria-label={tt("回到工艺画布")}>
            <span className="ms" aria-hidden="true" style={css("font-size: 20px;")}>{"arrow_back"}</span>
          </button>
          <div style={css("min-width: 0")}>
            <div className="muted" style={css("font-size: 11px")}>{tt("工艺设计 / 新建项目_20261209")}</div>
            <div style={css("font-size: 20px; font-weight: 600")}>{tt("联锁")}</div>
          </div>
          <span className="muted" style={css("font-size: 12px; margin-left: 8px")}>{tt("5 条 · 正在加第 6 条")}</span>
          <span style={css("flex: 1")}></span>
          <span style={css("font-size: 12px; color: var(--muted)")}>{tt("在现场工作站的设备层执行 · 不经过调度服务")}</span>
          <button type="button" className="btn line">
            <span className="ms" aria-hidden="true" style={css("font-size: 18px;")}>{"download"}</span>
            {tt("导出联锁表")}
          </button>
          <button type="button" className="btn primary" style={css("background: var(--text)")}>
            <span className="ms" aria-hidden="true" style={css("font-size: 18px;")}>{"add"}</span>
            {tt("加一条")}
          </button>
        </section>
        <div className="row" style={css("flex: 1 1 auto; min-height: 0; align-items: stretch")}>
          <div style={css("flex: 1; min-width: 0; display: flex; flex-direction: column; gap: 16px; min-height: 0")}>
            <section className="card" style={css("flex: none; display: flex; gap: 18px; align-items: stretch")}>
              <div style={css("position: relative; width: 640px; height: 300px; overflow: hidden; border-radius: 12px; background: #fff; box-shadow: inset 0 0 0 1px var(--line-soft)")}>
                <div style={css("position: absolute; left: 0; top: 0; width: 1246px; height: 736px; transform-origin: 0 0; transform: translate(14.0px, -60.0px) scale(0.5); opacity: .55")}>
                  <svg width="1246" height="736" viewBox="0 0 1246 736" style={css("position: absolute; left: 0; top: 0")} aria-hidden="true">
                    <g>
                      <path d="M184 300 L316 300" fill="none" stroke="#6D7679" strokeWidth="12.00" />
                      <path d="M184 300 L316 300" fill="none" stroke="#62808A" strokeWidth="10.80" />
                      <path d="M184 300 L316 300" fill="none" stroke="#588A9A" strokeWidth="9.60" />
                      <path d="M184 300 L316 300" fill="none" stroke="#4D94AA" strokeWidth="8.40" />
                      <path d="M184 300 L316 300" fill="none" stroke="#439EBB" strokeWidth="7.20" />
                      <path d="M184 300 L316 300" fill="none" stroke="#38A8CB" strokeWidth="5.76" />
                      <path d="M184 300 L316 300" fill="none" stroke="#30B0D8" strokeWidth="4.32" />
                      <path d="M184 300 L316 300" fill="none" stroke="#28B7E4" strokeWidth="2.88" />
                      <path d="M184 300 L316 300" fill="none" stroke="#22BEEE" strokeWidth="1.44" />
                      <path className="bub a" d="M184 300 L316 300" fill="none" stroke="#fff" strokeOpacity=".7" strokeWidth="2.6" strokeLinecap="round" strokeDasharray="0 16" />
                      <path className="bub b" d="M184 300 L316 300" fill="none" stroke="#fff" strokeOpacity=".55" strokeWidth="1.6" strokeLinecap="round" strokeDasharray="0 12" strokeDashoffset="5" />
                      <rect x="181.5" y="290.5" width="5" height="19" rx="2.5" fill="#D9D9D9" stroke="#727171" strokeWidth=".8" />
                      <rect x="313.5" y="290.5" width="5" height="19" rx="2.5" fill="#D9D9D9" stroke="#727171" strokeWidth=".8" />
                    </g>
                    <g>
                      <path d="M426 300 L446 300" fill="none" stroke="#6D7679" strokeWidth="12.00" />
                      <path d="M426 300 L446 300" fill="none" stroke="#62808A" strokeWidth="10.80" />
                      <path d="M426 300 L446 300" fill="none" stroke="#588A9A" strokeWidth="9.60" />
                      <path d="M426 300 L446 300" fill="none" stroke="#4D94AA" strokeWidth="8.40" />
                      <path d="M426 300 L446 300" fill="none" stroke="#439EBB" strokeWidth="7.20" />
                      <path d="M426 300 L446 300" fill="none" stroke="#38A8CB" strokeWidth="5.76" />
                      <path d="M426 300 L446 300" fill="none" stroke="#30B0D8" strokeWidth="4.32" />
                      <path d="M426 300 L446 300" fill="none" stroke="#28B7E4" strokeWidth="2.88" />
                      <path d="M426 300 L446 300" fill="none" stroke="#22BEEE" strokeWidth="1.44" />
                      <path className="bub a" d="M426 300 L446 300" fill="none" stroke="#fff" strokeOpacity=".7" strokeWidth="2.6" strokeLinecap="round" strokeDasharray="0 16" />
                      <path className="bub b" d="M426 300 L446 300" fill="none" stroke="#fff" strokeOpacity=".55" strokeWidth="1.6" strokeLinecap="round" strokeDasharray="0 12" strokeDashoffset="5" />
                      <rect x="423.5" y="290.5" width="5" height="19" rx="2.5" fill="#D9D9D9" stroke="#727171" strokeWidth=".8" />
                    </g>
                    <g>
                      <path d="M370 552 L438 552 A22 22 0 0 0 460 530 L460 314" fill="none" stroke="#7B7A7A" strokeWidth="12.00" />
                      <path d="M370 552 L438 552 A22 22 0 0 0 460 530 L460 314" fill="none" stroke="#8C8C8C" strokeWidth="10.80" />
                      <path d="M370 552 L438 552 A22 22 0 0 0 460 530 L460 314" fill="none" stroke="#9E9D9D" strokeWidth="9.60" />
                      <path d="M370 552 L438 552 A22 22 0 0 0 460 530 L460 314" fill="none" stroke="#B0AFAF" strokeWidth="8.40" />
                      <path d="M370 552 L438 552 A22 22 0 0 0 460 530 L460 314" fill="none" stroke="#C1C1C1" strokeWidth="7.20" />
                      <path d="M370 552 L438 552 A22 22 0 0 0 460 530 L460 314" fill="none" stroke="#D3D3D3" strokeWidth="5.76" />
                      <path d="M370 552 L438 552 A22 22 0 0 0 460 530 L460 314" fill="none" stroke="#E0E0E0" strokeWidth="4.32" />
                      <path d="M370 552 L438 552 A22 22 0 0 0 460 530 L460 314" fill="none" stroke="#EEEDED" strokeWidth="2.88" />
                      <path d="M370 552 L438 552 A22 22 0 0 0 460 530 L460 314" fill="none" stroke="#F9F9F9" strokeWidth="1.44" />
                      <rect x="367.5" y="542.5" width="5" height="19" rx="2.5" fill="#D9D9D9" stroke="#727171" strokeWidth=".8" />
                    </g>
                    <g>
                      <path d="M474 300 L530 300" fill="none" stroke="#6D7679" strokeWidth="12.00" />
                      <path d="M474 300 L530 300" fill="none" stroke="#62808A" strokeWidth="10.80" />
                      <path d="M474 300 L530 300" fill="none" stroke="#588A9A" strokeWidth="9.60" />
                      <path d="M474 300 L530 300" fill="none" stroke="#4D94AA" strokeWidth="8.40" />
                      <path d="M474 300 L530 300" fill="none" stroke="#439EBB" strokeWidth="7.20" />
                      <path d="M474 300 L530 300" fill="none" stroke="#38A8CB" strokeWidth="5.76" />
                      <path d="M474 300 L530 300" fill="none" stroke="#30B0D8" strokeWidth="4.32" />
                      <path d="M474 300 L530 300" fill="none" stroke="#28B7E4" strokeWidth="2.88" />
                      <path d="M474 300 L530 300" fill="none" stroke="#22BEEE" strokeWidth="1.44" />
                      <path className="bub a" d="M474 300 L530 300" fill="none" stroke="#fff" strokeOpacity=".7" strokeWidth="2.6" strokeLinecap="round" strokeDasharray="0 16" />
                      <path className="bub b" d="M474 300 L530 300" fill="none" stroke="#fff" strokeOpacity=".55" strokeWidth="1.6" strokeLinecap="round" strokeDasharray="0 12" strokeDashoffset="5" />
                      <rect x="527.5" y="290.5" width="5" height="19" rx="2.5" fill="#D9D9D9" stroke="#727171" strokeWidth=".8" />
                    </g>
                    <g>
                      <path d="M680 300 L790 300" fill="none" stroke="#6D7679" strokeWidth="12.00" />
                      <path d="M680 300 L790 300" fill="none" stroke="#62808A" strokeWidth="10.80" />
                      <path d="M680 300 L790 300" fill="none" stroke="#588A9A" strokeWidth="9.60" />
                      <path d="M680 300 L790 300" fill="none" stroke="#4D94AA" strokeWidth="8.40" />
                      <path d="M680 300 L790 300" fill="none" stroke="#439EBB" strokeWidth="7.20" />
                      <path d="M680 300 L790 300" fill="none" stroke="#38A8CB" strokeWidth="5.76" />
                      <path d="M680 300 L790 300" fill="none" stroke="#30B0D8" strokeWidth="4.32" />
                      <path d="M680 300 L790 300" fill="none" stroke="#28B7E4" strokeWidth="2.88" />
                      <path d="M680 300 L790 300" fill="none" stroke="#22BEEE" strokeWidth="1.44" />
                      <path className="bub a" d="M680 300 L790 300" fill="none" stroke="#fff" strokeOpacity=".7" strokeWidth="2.6" strokeLinecap="round" strokeDasharray="0 16" />
                      <path className="bub b" d="M680 300 L790 300" fill="none" stroke="#fff" strokeOpacity=".55" strokeWidth="1.6" strokeLinecap="round" strokeDasharray="0 12" strokeDashoffset="5" />
                      <rect x="677.5" y="290.5" width="5" height="19" rx="2.5" fill="#D9D9D9" stroke="#727171" strokeWidth=".8" />
                      <rect x="787.5" y="290.5" width="5" height="19" rx="2.5" fill="#D9D9D9" stroke="#727171" strokeWidth=".8" />
                    </g>
                    <g opacity=".6">
                      <path d="M950 300 L1028 300 A22 22 0 0 1 1050 322 L1050 470" fill="none" stroke="#777777" strokeWidth="12.00" />
                      <path d="M950 300 L1028 300 A22 22 0 0 1 1050 322 L1050 470" fill="none" stroke="#828283" strokeWidth="10.80" />
                      <path d="M950 300 L1028 300 A22 22 0 0 1 1050 322 L1050 470" fill="none" stroke="#8D8E90" strokeWidth="9.60" />
                      <path d="M950 300 L1028 300 A22 22 0 0 1 1050 322 L1050 470" fill="none" stroke="#98999C" strokeWidth="8.40" />
                      <path d="M950 300 L1028 300 A22 22 0 0 1 1050 322 L1050 470" fill="none" stroke="#A3A5A8" strokeWidth="7.20" />
                      <path d="M950 300 L1028 300 A22 22 0 0 1 1050 322 L1050 470" fill="none" stroke="#AEB0B5" strokeWidth="5.76" />
                      <path d="M950 300 L1028 300 A22 22 0 0 1 1050 322 L1050 470" fill="none" stroke="#B6B9BE" strokeWidth="4.32" />
                      <path d="M950 300 L1028 300 A22 22 0 0 1 1050 322 L1050 470" fill="none" stroke="#BEC2C7" strokeWidth="2.88" />
                      <path d="M950 300 L1028 300 A22 22 0 0 1 1050 322 L1050 470" fill="none" stroke="#C5C9CF" strokeWidth="1.44" />
                      <rect x="947.5" y="290.5" width="5" height="19" rx="2.5" fill="#D9D9D9" stroke="#727171" strokeWidth=".8" />
                      <rect x="1040.5" y="467.5" width="19" height="5" rx="2.5" fill="#D9D9D9" stroke="#727171" strokeWidth=".8" />
                    </g>
                    <rect x="447" y="285" width="27" height="30" rx="6" fill="#E4E5E7" stroke="#727171" strokeWidth=".8" />
                    <rect x="451" y="289" width="19" height="22" rx="4" fill="#F2F3F4" />
                  </svg>
                  <div style={css("position: absolute; left: 84px; top: 232px; width: 100px; height: 135px")}>
                    <img src="/design/feed-2l1g.png" alt="" style={css("width: 100px; height: 135px; object-fit: contain; display: block;")} />
                    <div style={css("position: absolute; left: 50%; top: calc(100% + 8px); transform: translateX(-50%); width: max-content; display: flex; flex-direction: column; align-items: center")}>
                      <div style={css("display: flex; align-items: center; gap: 6px; font-size: 11.5px; color: #8A909B; white-space: nowrap")}>
                        <span style={css("width: 6px; height: 6px; border-radius: 50%; background: var(--green)")}></span>
                        {tt("两液一气进料系统")}
                      </div>
                      <div style={css("display: grid; grid-template-columns: 1fr 1fr; gap: 0 16px; margin-top: 6px")}>
                        <div style={css("display: flex; justify-content: space-between; gap: 10px; font-size: 11.5px; line-height: 20px")}>
                          <span style={css("color: #B4B9C2")}>{tt("A 液")}</span>
                          <span style={css("font-family: Poppins, 'Noto Sans SC', sans-serif; font-variant-numeric: tabular-nums; letter-spacing: -0.02em; font-weight: 500; color: #16181D")}>{"1.000"}</span>
                        </div>
                        <div style={css("display: flex; justify-content: space-between; gap: 10px; font-size: 11.5px; line-height: 20px")}>
                          <span style={css("color: #B4B9C2")}>{tt("B 液")}</span>
                          <span style={css("font-family: Poppins, 'Noto Sans SC', sans-serif; font-variant-numeric: tabular-nums; letter-spacing: -0.02em; font-weight: 500; color: #16181D")}>{"1.000"}</span>
                        </div>
                        <div style={css("display: flex; justify-content: space-between; gap: 10px; font-size: 11.5px; line-height: 20px")}>
                          <span style={css("color: #B4B9C2")}>{"N₂ MPa"}</span>
                          <span style={css("font-family: Poppins, 'Noto Sans SC', sans-serif; font-variant-numeric: tabular-nums; letter-spacing: -0.02em; font-weight: 500; color: #16181D")}>{"0.42"}</span>
                        </div>
                        <div style={css("display: flex; justify-content: space-between; gap: 10px; font-size: 11.5px; line-height: 20px")}>
                          <span style={css("color: #B4B9C2")}>{tt("总 mL/min")}</span>
                          <span style={css("font-family: Poppins, 'Noto Sans SC', sans-serif; font-variant-numeric: tabular-nums; letter-spacing: -0.02em; font-weight: 500; color: #16181D")}>{"2.000"}</span>
                        </div>
                      </div>
                    </div>
                  </div>
                  <div style={css("position: absolute; left: 316px; top: 258px; width: 110px; height: 80px")}>
                    <img src="/design/plunger-pump.png" alt="" style={css("width: 110px; height: 80px; object-fit: contain; display: block;")} />
                    <div style={css("position: absolute; left: 50%; top: calc(100% + 8px); transform: translateX(-50%); width: max-content; display: flex; flex-direction: column; align-items: center")}>
                      <div style={css("display: flex; align-items: center; gap: 6px; font-size: 11.5px; color: #8A909B; white-space: nowrap")}>
                        <span style={css("width: 6px; height: 6px; border-radius: 50%; background: var(--green)")}></span>
                        {tt("HT-CFP100 柱塞泵")}
                      </div>
                      <div style={css("text-align: center; margin-top: 6px")}>
                        <div style={css("font-size: 10px; color: #B4B9C2; white-space: nowrap")}>{tt("流速")}</div>
                        <span style={css("font-family: Poppins, 'Noto Sans SC', sans-serif; font-variant-numeric: tabular-nums; letter-spacing: -0.02em; font-size: 30px; font-weight: 500; line-height: 1; color: #16181D")}>{"2.000"}</span>
                        <span style={css("font-size: 10px; color: #8A909B; margin-left: 2px")}>{"mL/min"}</span>
                      </div>
                    </div>
                  </div>
                  <div style={css("position: absolute; left: 250px; top: 500px; width: 120px; height: 105px")}>
                    <img src="/design/pump8ch.png" alt="" style={css("width: 120px; height: 105px; object-fit: contain; display: block;")} />
                    <div style={css("position: absolute; left: 50%; top: calc(100% + 8px); transform: translateX(-50%); width: max-content; display: flex; flex-direction: column; align-items: center")}>
                      <div style={css("display: flex; align-items: center; gap: 6px; font-size: 11.5px; color: #8A909B; white-space: nowrap")}>
                        <span style={css("width: 6px; height: 6px; border-radius: 50%; background: var(--faint)")}></span>
                        {tt("八通道蠕动泵")}
                      </div>
                      <div style={css("font-size: 11px; color: #B4B9C2; margin-top: 4px")}>{tt("8 路都停着")}</div>
                    </div>
                  </div>
                  <div style={css("position: absolute; left: 530px; top: 235px; width: 150px; height: 130px")}>
                    <img src="/design/sic-reactor.png" alt="" style={css("width: 150px; height: 130px; object-fit: contain; display: block;")} />
                    <div style={css("position: absolute; left: 50%; top: calc(100% + 8px); transform: translateX(-50%); width: max-content; display: flex; flex-direction: column; align-items: center")}>
                      <div style={css("display: flex; align-items: center; gap: 6px; font-size: 11.5px; color: #8A909B; white-space: nowrap")}>
                        <span style={css("width: 6px; height: 6px; border-radius: 50%; background: var(--red)")}></span>
                        {tt("碳化硅微反应器")}
                      </div>
                      <div style={css("margin-top: 6px")}>
                        <div style={css("font-size: 10px; color: #C42626; white-space: nowrap")}>{tt("T1 · 超上限 80")}</div>
                        <span style={css("font-family: Poppins, 'Noto Sans SC', sans-serif; font-variant-numeric: tabular-nums; letter-spacing: -0.02em; font-size: 28px; font-weight: 500; line-height: 1; color: #C42626")}>{"82.4"}</span>
                        <span style={css("font-size: 10px; color: #C42626; margin-left: 2px")}>{"℃"}</span>
                        <div style={css("display: grid; grid-template-columns: repeat(4, auto); gap: 6px 14px; margin-top: 8px")}>
                          <div style={css("display: flex; flex-direction: column")}>
                            <span style={css("font-size: 9.5px; color: #BA7517")}>{"T2"}</span>
                            <span style={css("font-family: Poppins, 'Noto Sans SC', sans-serif; font-variant-numeric: tabular-nums; letter-spacing: -0.02em; font-size: 12px; font-weight: 500; color: #BA7517")}>{"74.6"}</span>
                          </div>
                          <div style={css("display: flex; flex-direction: column")}>
                            <span style={css("font-size: 9.5px; color: #B4B9C2")}>{"T3"}</span>
                            <span style={css("font-family: Poppins, 'Noto Sans SC', sans-serif; font-variant-numeric: tabular-nums; letter-spacing: -0.02em; font-size: 12px; font-weight: 500; color: #16181D")}>{"45.2"}</span>
                          </div>
                          <div style={css("display: flex; flex-direction: column")}>
                            <span style={css("font-size: 9.5px; color: #B4B9C2")}>{"T4"}</span>
                            <span style={css("font-family: Poppins, 'Noto Sans SC', sans-serif; font-variant-numeric: tabular-nums; letter-spacing: -0.02em; font-size: 12px; font-weight: 500; color: #16181D")}>{"41.0"}</span>
                          </div>
                          <div style={css("display: flex; flex-direction: column")}>
                            <span style={css("font-size: 9.5px; color: #B4B9C2")}>{"T5"}</span>
                            <span style={css("font-family: Poppins, 'Noto Sans SC', sans-serif; font-variant-numeric: tabular-nums; letter-spacing: -0.02em; font-size: 12px; font-weight: 500; color: #16181D")}>{"38.6"}</span>
                          </div>
                          <div style={css("display: flex; flex-direction: column")}>
                            <span style={css("font-size: 9.5px; color: #B4B9C2")}>{"T6"}</span>
                            <span style={css("font-family: Poppins, 'Noto Sans SC', sans-serif; font-variant-numeric: tabular-nums; letter-spacing: -0.02em; font-size: 12px; font-weight: 500; color: #16181D")}>{"36.2"}</span>
                          </div>
                          <div style={css("display: flex; flex-direction: column")}>
                            <span style={css("font-size: 9.5px; color: #B4B9C2")}>{tt("背压")}</span>
                            <span style={css("font-family: Poppins, 'Noto Sans SC', sans-serif; font-variant-numeric: tabular-nums; letter-spacing: -0.02em; font-size: 12px; font-weight: 500; color: #16181D")}>{"3.12"}</span>
                          </div>
                          <div style={css("display: flex; flex-direction: column")}>
                            <span style={css("font-size: 9.5px; color: #B4B9C2")}>{tt("开度 %")}</span>
                            <span style={css("font-family: Poppins, 'Noto Sans SC', sans-serif; font-variant-numeric: tabular-nums; letter-spacing: -0.02em; font-size: 12px; font-weight: 500; color: #16181D")}>{"62"}</span>
                          </div>
                        </div>
                      </div>
                    </div>
                  </div>
                  <div style={css("position: absolute; left: 790px; top: 255px; width: 160px; height: 95px")}>
                    <img src="/design/tube-furnace.png" alt="" style={css("width: 160px; height: 95px; object-fit: contain; display: block;")} />
                    <div style={css("position: absolute; left: 50%; top: calc(100% + 8px); transform: translateX(-50%); width: max-content; display: flex; flex-direction: column; align-items: center")}>
                      <div style={css("display: flex; align-items: center; gap: 6px; font-size: 11.5px; color: #8A909B; white-space: nowrap")}>
                        <span style={css("width: 6px; height: 6px; border-radius: 50%; background: var(--green)")}></span>
                        {tt("管式高温炉")}
                      </div>
                      <div style={css("display: flex; gap: 20px; margin-top: 8px")}>
                        <div style={css("text-align: center")}>
                          <span style={css("font-family: Poppins, 'Noto Sans SC', sans-serif; font-variant-numeric: tabular-nums; letter-spacing: -0.02em; font-size: 20px; font-weight: 500; line-height: 1; color: #16181D")}>{"318"}</span>
                          <span style={css("font-size: 10px; color: #8A909B; margin-left: 2px")}>{"℃"}</span>
                          <div style={css("font-size: 10px; color: #B4B9C2; white-space: nowrap")}>{tt("炉温")}</div>
                        </div>
                        <div style={css("text-align: center")}>
                          <span style={css("font-family: Poppins, 'Noto Sans SC', sans-serif; font-variant-numeric: tabular-nums; letter-spacing: -0.02em; font-size: 20px; font-weight: 500; line-height: 1; color: #16181D")}>{"320"}</span>
                          <span style={css("font-size: 10px; color: #8A909B; margin-left: 2px")}>{"℃"}</span>
                          <div style={css("font-size: 10px; color: #B4B9C2; white-space: nowrap")}>{tt("设定")}</div>
                        </div>
                        <div style={css("text-align: center")}>
                          <span style={css("font-family: Poppins, 'Noto Sans SC', sans-serif; font-variant-numeric: tabular-nums; letter-spacing: -0.02em; font-size: 20px; font-weight: 500; line-height: 1; color: #16181D")}>{"5"}</span>
                          <span style={css("font-size: 10px; color: #8A909B; margin-left: 2px")}>{"℃/min"}</span>
                          <div style={css("font-size: 10px; color: #B4B9C2; white-space: nowrap")}>{tt("升温")}</div>
                        </div>
                      </div>
                    </div>
                  </div>
                  <div style={css("position: absolute; left: 1010px; top: 470px; width: 80px; height: 132px")}>
                    <img src="/design/highpreactor.png" alt="" style={css("width: 80px; height: 132px; object-fit: contain; display: block; opacity: .45; filter: grayscale(1);")} />
                    <div style={css("position: absolute; left: 50%; top: calc(100% + 8px); transform: translateX(-50%); width: max-content; display: flex; flex-direction: column; align-items: center")}>
                      <div style={css("display: flex; align-items: center; gap: 6px; font-size: 11.5px; color: #8A909B; white-space: nowrap")}>
                        <span style={css("width: 6px; height: 6px; border-radius: 50%; background: var(--faint)")}></span>
                        {tt("高压反应釜")}
                      </div>
                    </div>
                    <div style={css("position: absolute; left: calc(100% + 18px); top: 50%; transform: translateY(-50%); width: max-content")}>
                      <div style={css("display: flex; flex-direction: column; gap: 8px; opacity: .8")}>
                        <div>
                          <div style={css("font-size: 10px; color: #B4B9C2; white-space: nowrap")}>{tt("釜温")}</div>
                          <span style={css("font-family: Poppins, 'Noto Sans SC', sans-serif; font-variant-numeric: tabular-nums; letter-spacing: -0.02em; font-size: 20px; font-weight: 500; line-height: 1; color: #B4B9C2")}>{"—"}</span>
                          <span style={css("font-size: 10px; color: #B4B9C2; margin-left: 2px")}>{"℃"}</span>
                        </div>
                        <div>
                          <div style={css("font-size: 10px; color: #B4B9C2; white-space: nowrap")}>{tt("压力")}</div>
                          <span style={css("font-family: Poppins, 'Noto Sans SC', sans-serif; font-variant-numeric: tabular-nums; letter-spacing: -0.02em; font-size: 20px; font-weight: 500; line-height: 1; color: #B4B9C2")}>{"—"}</span>
                          <span style={css("font-size: 10px; color: #B4B9C2; margin-left: 2px")}>{"MPa"}</span>
                        </div>
                        <div>
                          <div style={css("font-size: 10px; color: #B4B9C2; white-space: nowrap")}>{tt("搅拌")}</div>
                          <span style={css("font-family: Poppins, 'Noto Sans SC', sans-serif; font-variant-numeric: tabular-nums; letter-spacing: -0.02em; font-size: 20px; font-weight: 500; line-height: 1; color: #B4B9C2")}>{"—"}</span>
                          <span style={css("font-size: 10px; color: #B4B9C2; margin-left: 2px")}>{"rpm"}</span>
                        </div>
                      </div>
                      <div style={css("font-size: 10.5px; color: var(--amber); margin-top: 8px; white-space: nowrap")}>{tt("通讯中断 · 12 s 前")}</div>
                      <div style={css("font-size: 10px; color: #B4B9C2; white-space: nowrap")}>{tt("上次 釜温 62.0 ℃")}</div>
                    </div>
                  </div>
                </div>
                <div style={css("position: absolute; left: 346.0px; top: 42.5px; display: flex; gap: 3px; z-index: 3")}>
                  <span className="mono" style={css("min-width: 18px; height: 18px; padding: 0 4px; border-radius: 5px; font-size: 11px; font-weight: 600; display: inline-flex; align-items: center; justify-content: center; background: #16181D; color: #fff")}>{"1"}</span>
                </div>
                <div style={css("position: absolute; left: 481.0px; top: 52.5px; display: flex; gap: 3px; z-index: 3")}>
                  <span className="mono" style={css("min-width: 18px; height: 18px; padding: 0 4px; border-radius: 5px; font-size: 11px; font-weight: 600; display: inline-flex; align-items: center; justify-content: center; background: #16181D; color: #fff")}>{"1"}</span>
                  <span className="mono" style={css("min-width: 18px; height: 18px; padding: 0 4px; border-radius: 5px; font-size: 11px; font-weight: 600; display: inline-flex; align-items: center; justify-content: center; background: #16181D; color: #fff")}>{"3"}</span>
                </div>
                <div style={css("position: absolute; left: 219.0px; top: 55.0px; display: flex; gap: 3px; z-index: 3")}>
                  <span className="mono" style={css("min-width: 18px; height: 18px; padding: 0 4px; border-radius: 5px; font-size: 11px; font-weight: 600; display: inline-flex; align-items: center; justify-content: center; background: #16181D; color: #fff")}>{"2"}</span>
                  <span className="mono" style={css("min-width: 18px; height: 18px; padding: 0 4px; border-radius: 5px; font-size: 11px; font-weight: 600; display: inline-flex; align-items: center; justify-content: center; background: #16181D; color: #fff")}>{"3"}</span>
                </div>
                <div style={css("position: absolute; left: 98.0px; top: 41.0px; display: flex; gap: 3px; z-index: 3")}>
                  <span className="mono" style={css("min-width: 18px; height: 18px; padding: 0 4px; border-radius: 5px; font-size: 11px; font-weight: 600; display: inline-flex; align-items: center; justify-content: center; background: #C42626; color: #fff")}>{"4"}</span>
                </div>
                <div style={css("position: absolute; left: 551.0px; top: 160.0px; display: flex; gap: 3px; z-index: 3")}>
                  <span className="mono" style={css("min-width: 18px; height: 18px; padding: 0 4px; border-radius: 5px; font-size: 11px; font-weight: 600; display: inline-flex; align-items: center; justify-content: center; background: #C42626; color: #fff")}>{"4"}</span>
                </div>
                <div style={css("position: absolute; left: 191.0px; top: 176.0px; display: flex; gap: 3px; z-index: 3")}>
                  <span className="mono" style={css("min-width: 18px; height: 18px; padding: 0 4px; border-radius: 5px; font-size: 11px; font-weight: 600; display: inline-flex; align-items: center; justify-content: center; background: #BA7517; color: #fff")}>{"5"}</span>
                </div>
                <div style={css("position: absolute; left: 10px; bottom: 8px; font-size: 11px; color: var(--muted)")}>{tt("设备上的数字是它参与的联锁 · 红色是已触发")}</div>
              </div>
              <div style={css("flex: 1; min-width: 0; display: flex; flex-direction: column; font-size: 12.5px")}>
                <div style={css("font-size: 13px; font-weight: 600; margin-bottom: 4px")}>{tt("现在")}</div>
                <div style={css("display: flex; align-items: baseline; gap: 10px; padding: 7px 0; border-bottom: 1px solid var(--line-soft); font-size: 12.5px")}>
                  <span style={css("color: var(--muted); white-space: nowrap")}>{tt("联锁")}</span>
                  <span style={css("flex: 1")}></span>
                  <span style={css("color: var(--text); font-weight: 500; text-align: right")}>{tt("5 条")}</span>
                </div>
                <div style={css("display: flex; align-items: baseline; gap: 10px; padding: 7px 0; border-bottom: 1px solid var(--line-soft); font-size: 12.5px")}>
                  <span style={css("color: var(--muted); white-space: nowrap")}>{tt("已触发")}</span>
                  <span style={css("flex: 1")}></span>
                  <span style={css("color: var(--text); font-weight: 500; text-align: right")}><span style={css("color: #C42626")}>{tt("1 条 · 4 号")}</span></span>
                </div>
                <div style={css("display: flex; align-items: baseline; gap: 10px; padding: 7px 0; border-bottom: 1px solid var(--line-soft); font-size: 12.5px")}>
                  <span style={css("color: var(--muted); white-space: nowrap")}>{tt("旁路中")}</span>
                  <span style={css("flex: 1")}></span>
                  <span style={css("color: var(--text); font-weight: 500; text-align: right")}>
                    <span style={css("color: #BA7517")}>{tt("1 条 · 5 号 · 到 16:00")}</span>
                  </span>
                </div>
                <div style={css("display: flex; align-items: baseline; gap: 10px; padding: 7px 0; border-bottom: 1px solid var(--line-soft); font-size: 12.5px")}>
                  <span style={css("color: var(--muted); white-space: nowrap")}>{tt("上次全部测试")}</span>
                  <span style={css("flex: 1")}></span>
                  <span style={css("color: var(--text); font-weight: 500; text-align: right")}>{tt("12月1日 · 张伟 · 都通过")}</span>
                </div>
                <div style={css("display: flex; align-items: baseline; gap: 10px; padding: 7px 0; border-bottom: 1px solid var(--line-soft); font-size: 12.5px")}>
                  <span style={css("color: var(--muted); white-space: nowrap")}>{tt("PLC 里的版本")}</span>
                  <span style={css("flex: 1")}></span>
                  <span style={css("color: var(--text); font-weight: 500; text-align: right")}>{tt("和这里一致 · v12")}</span>
                </div>
              </div>
            </section>
            <section className="card" style={css("flex: 1; min-height: 0; display: flex; flex-direction: column")}>
              <div style={css("display: flex; align-items: baseline; gap: 10px; margin-bottom: 10px")}>
                <h3 style={css("margin: 0")}>{tt("因果表")}</h3>
                <span className="muted" style={css("font-size: 12px")}>{tt("每一行是一个原因，每一列是一个动作，点表示这个原因会触发这个动作")}</span>
              </div>
              <div style={css("display: grid; grid-template-columns: 34px minmax(0, 1.5fr) minmax(0, 1.3fr) 54px 62px 62px 62px 62px 62px 62px 80px 104px; align-items: end; gap: 0; padding: 0 10px 8px; font-size: 11.5px; color: var(--muted); border-bottom: 1px solid var(--line)")}>
                <span>{"#"}</span>
                <span>{tt("原因 · 哪台设备")}</span>
                <span>{tt("条件")}</span>
                <span>{tt("持续")}</span>
                <span style={css("text-align: center; line-height: 1.3; color: var(--text-2)")}>
                  {tt("高温炉")}
                  <br />
                  {tt("停止加热")}
                </span>
                <span style={css("text-align: center; line-height: 1.3; color: var(--text-2)")}>
                  {tt("柱塞泵")}
                  <br />
                  {tt("停")}
                </span>
                <span style={css("text-align: center; line-height: 1.3; color: var(--text-2)")}>
                  {tt("进料")}
                  <br />
                  {tt("停")}
                </span>
                <span style={css("text-align: center; line-height: 1.3; color: var(--text-2)")}>
                  {tt("八通道")}
                  <br />
                  {tt("停")}
                </span>
                <span style={css("text-align: center; line-height: 1.3; color: var(--text-2)")}>
                  {tt("严重")}
                  <br />
                  {tt("报警")}
                </span>
                <span style={css("text-align: center; line-height: 1.3; color: var(--text-2)")}>
                  {tt("流程")}
                  <br />
                  {tt("暂停")}
                </span>
                <span style={css("text-align: center")}>{tt("解除")}</span>
                <span>{tt("状态")}</span>
              </div>
              <div style={css("display: grid; grid-template-columns: 34px minmax(0, 1.5fr) minmax(0, 1.3fr) 54px 62px 62px 62px 62px 62px 62px 80px 104px; align-items: center; min-height: 44px; padding: 0 10px; font-size: 12.5px; border-bottom: 1px solid var(--line-soft);")}>
                <span className="mono" style={css("color: var(--muted)")}>{"1"}</span>
                <span style={css("font-weight: 600; white-space: nowrap; overflow: hidden; text-overflow: ellipsis")}>{tt("碳化硅微反应器")}</span>
                <span className="mono" style={css("white-space: nowrap")}>{"T1 > 95 ℃"}</span>
                <span className="mono" style={css("color: var(--muted)")}>{"3 s"}</span>
                <span style={css("display: flex; justify-content: center")}>
                  <span style={css("width: 12px; height: 12px; border-radius: 50%; background: #16181D; display: inline-block")}></span>
                </span>
                <span style={css("display: flex; justify-content: center")}>
                  <span style={css("width: 8px; height: 8px; border-radius: 50%; box-shadow: inset 0 0 0 1px #E2E4E9; display: inline-block")}></span>
                </span>
                <span style={css("display: flex; justify-content: center")}>
                  <span style={css("width: 8px; height: 8px; border-radius: 50%; box-shadow: inset 0 0 0 1px #E2E4E9; display: inline-block")}></span>
                </span>
                <span style={css("display: flex; justify-content: center")}>
                  <span style={css("width: 8px; height: 8px; border-radius: 50%; box-shadow: inset 0 0 0 1px #E2E4E9; display: inline-block")}></span>
                </span>
                <span style={css("display: flex; justify-content: center")}>
                  <span style={css("width: 12px; height: 12px; border-radius: 50%; background: #16181D; display: inline-block")}></span>
                </span>
                <span style={css("display: flex; justify-content: center")}>
                  <span style={css("width: 12px; height: 12px; border-radius: 50%; background: #16181D; display: inline-block")}></span>
                </span>
                <span style={css("text-align: center; color: var(--text-2)")}>{tt("现场复位")}</span>
                <span style={css("display: flex; align-items: center; gap: 6px; color: #6B7280; font-weight: 400; white-space: nowrap")}>
                  <span className="" style={css("width: 8px; height: 8px; border-radius: 50%; background: #6B7280; display: inline-block; flex: none")}></span>
                  {tt("待命")}
                </span>
              </div>
              <div style={css("display: grid; grid-template-columns: 34px minmax(0, 1.5fr) minmax(0, 1.3fr) 54px 62px 62px 62px 62px 62px 62px 80px 104px; align-items: center; min-height: 44px; padding: 0 10px; font-size: 12.5px; border-bottom: 1px solid var(--line-soft);")}>
                <span className="mono" style={css("color: var(--muted)")}>{"2"}</span>
                <span style={css("font-weight: 600; white-space: nowrap; overflow: hidden; text-overflow: ellipsis")}>{tt("HT-CFP100 柱塞泵")}</span>
                <span className="mono" style={css("white-space: nowrap")}>{tt("出口压力 > 10 MPa")}</span>
                <span className="mono" style={css("color: var(--muted)")}>{"1 s"}</span>
                <span style={css("display: flex; justify-content: center")}>
                  <span style={css("width: 8px; height: 8px; border-radius: 50%; box-shadow: inset 0 0 0 1px #E2E4E9; display: inline-block")}></span>
                </span>
                <span style={css("display: flex; justify-content: center")}>
                  <span style={css("width: 12px; height: 12px; border-radius: 50%; background: #16181D; display: inline-block")}></span>
                </span>
                <span style={css("display: flex; justify-content: center")}>
                  <span style={css("width: 8px; height: 8px; border-radius: 50%; box-shadow: inset 0 0 0 1px #E2E4E9; display: inline-block")}></span>
                </span>
                <span style={css("display: flex; justify-content: center")}>
                  <span style={css("width: 8px; height: 8px; border-radius: 50%; box-shadow: inset 0 0 0 1px #E2E4E9; display: inline-block")}></span>
                </span>
                <span style={css("display: flex; justify-content: center")}>
                  <span style={css("width: 12px; height: 12px; border-radius: 50%; background: #16181D; display: inline-block")}></span>
                </span>
                <span style={css("display: flex; justify-content: center")}>
                  <span style={css("width: 12px; height: 12px; border-radius: 50%; background: #16181D; display: inline-block")}></span>
                </span>
                <span style={css("text-align: center; color: var(--text-2)")}>{tt("现场复位")}</span>
                <span style={css("display: flex; align-items: center; gap: 6px; color: #6B7280; font-weight: 400; white-space: nowrap")}>
                  <span className="" style={css("width: 8px; height: 8px; border-radius: 50%; background: #6B7280; display: inline-block; flex: none")}></span>
                  {tt("待命")}
                </span>
              </div>
              <div style={css("display: grid; grid-template-columns: 34px minmax(0, 1.5fr) minmax(0, 1.3fr) 54px 62px 62px 62px 62px 62px 62px 80px 104px; align-items: center; min-height: 44px; padding: 0 10px; font-size: 12.5px; border-bottom: 1px solid var(--line-soft);")}>
                <span className="mono" style={css("color: var(--muted)")}>{"3"}</span>
                <span style={css("font-weight: 600; white-space: nowrap; overflow: hidden; text-overflow: ellipsis")}>{tt("冷水机")}</span>
                <span className="mono" style={css("white-space: nowrap")}>{tt("断线 或 水温 > 25 ℃")}</span>
                <span className="mono" style={css("color: var(--muted)")}>{"10 s"}</span>
                <span style={css("display: flex; justify-content: center")}>
                  <span style={css("width: 12px; height: 12px; border-radius: 50%; background: #16181D; display: inline-block")}></span>
                </span>
                <span style={css("display: flex; justify-content: center")}>
                  <span style={css("width: 12px; height: 12px; border-radius: 50%; background: #16181D; display: inline-block")}></span>
                </span>
                <span style={css("display: flex; justify-content: center")}>
                  <span style={css("width: 8px; height: 8px; border-radius: 50%; box-shadow: inset 0 0 0 1px #E2E4E9; display: inline-block")}></span>
                </span>
                <span style={css("display: flex; justify-content: center")}>
                  <span style={css("width: 8px; height: 8px; border-radius: 50%; box-shadow: inset 0 0 0 1px #E2E4E9; display: inline-block")}></span>
                </span>
                <span style={css("display: flex; justify-content: center")}>
                  <span style={css("width: 12px; height: 12px; border-radius: 50%; background: #16181D; display: inline-block")}></span>
                </span>
                <span style={css("display: flex; justify-content: center")}>
                  <span style={css("width: 12px; height: 12px; border-radius: 50%; background: #16181D; display: inline-block")}></span>
                </span>
                <span style={css("text-align: center; color: var(--text-2)")}>{tt("现场复位")}</span>
                <span style={css("display: flex; align-items: center; gap: 6px; color: #6B7280; font-weight: 400; white-space: nowrap")}>
                  <span className="" style={css("width: 8px; height: 8px; border-radius: 50%; background: #6B7280; display: inline-block; flex: none")}></span>
                  {tt("待命")}
                </span>
              </div>
              <div style={css("display: grid; grid-template-columns: 34px minmax(0, 1.5fr) minmax(0, 1.3fr) 54px 62px 62px 62px 62px 62px 62px 80px 104px; align-items: center; min-height: 44px; padding: 0 10px; font-size: 12.5px; border-bottom: 1px solid var(--line-soft);")}>
                <span className="mono" style={css("color: var(--muted)")}>{"4"}</span>
                <span style={css("font-weight: 600; white-space: nowrap; overflow: hidden; text-overflow: ellipsis")}>{tt("高压反应釜")}</span>
                <span className="mono" style={css("white-space: nowrap")}>{tt("通讯中断")}</span>
                <span className="mono" style={css("color: var(--muted)")}>{"10 s"}</span>
                <span style={css("display: flex; justify-content: center")}>
                  <span style={css("width: 8px; height: 8px; border-radius: 50%; box-shadow: inset 0 0 0 1px #E2E4E9; display: inline-block")}></span>
                </span>
                <span style={css("display: flex; justify-content: center")}>
                  <span style={css("width: 8px; height: 8px; border-radius: 50%; box-shadow: inset 0 0 0 1px #E2E4E9; display: inline-block")}></span>
                </span>
                <span style={css("display: flex; justify-content: center")}>
                  <span style={css("width: 12px; height: 12px; border-radius: 50%; background: #C42626; display: inline-block; box-shadow: 0 0 0 4px rgba(196,38,38,.15)")}></span>
                </span>
                <span style={css("display: flex; justify-content: center")}>
                  <span style={css("width: 8px; height: 8px; border-radius: 50%; box-shadow: inset 0 0 0 1px #E2E4E9; display: inline-block")}></span>
                </span>
                <span style={css("display: flex; justify-content: center")}>
                  <span style={css("width: 12px; height: 12px; border-radius: 50%; background: #C42626; display: inline-block; box-shadow: 0 0 0 4px rgba(196,38,38,.15)")}></span>
                </span>
                <span style={css("display: flex; justify-content: center")}>
                  <span style={css("width: 12px; height: 12px; border-radius: 50%; background: #C42626; display: inline-block; box-shadow: 0 0 0 4px rgba(196,38,38,.15)")}></span>
                </span>
                <span style={css("text-align: center; color: var(--text-2)")}>{tt("现场复位")}</span>
                <span style={css("display: flex; align-items: center; gap: 6px; color: #C42626; font-weight: 600; white-space: nowrap")}>
                  <span className="blink" style={css("width: 8px; height: 8px; border-radius: 50%; background: #C42626; display: inline-block; flex: none")}></span>
                  {tt("已触发 14:43")}
                </span>
              </div>
              <div style={css("display: grid; grid-template-columns: 34px minmax(0, 1.5fr) minmax(0, 1.3fr) 54px 62px 62px 62px 62px 62px 62px 80px 104px; align-items: center; min-height: 44px; padding: 0 10px; font-size: 12.5px; border-bottom: 1px solid var(--line-soft);")}>
                <span className="mono" style={css("color: var(--muted)")}>{"5"}</span>
                <span style={css("font-weight: 600; white-space: nowrap; overflow: hidden; text-overflow: ellipsis")}>{tt("八通道蠕动泵")}</span>
                <span className="mono" style={css("white-space: nowrap")}>{tt("3 号通道堵转")}</span>
                <span className="mono" style={css("color: var(--muted)")}>{"2 s"}</span>
                <span style={css("display: flex; justify-content: center")}>
                  <span style={css("width: 8px; height: 8px; border-radius: 50%; box-shadow: inset 0 0 0 1px #E2E4E9; display: inline-block")}></span>
                </span>
                <span style={css("display: flex; justify-content: center")}>
                  <span style={css("width: 8px; height: 8px; border-radius: 50%; box-shadow: inset 0 0 0 1px #E2E4E9; display: inline-block")}></span>
                </span>
                <span style={css("display: flex; justify-content: center")}>
                  <span style={css("width: 8px; height: 8px; border-radius: 50%; box-shadow: inset 0 0 0 1px #E2E4E9; display: inline-block")}></span>
                </span>
                <span style={css("display: flex; justify-content: center")}>
                  <span style={css("width: 12px; height: 12px; border-radius: 50%; background: #BA7517; display: inline-block")}></span>
                </span>
                <span style={css("display: flex; justify-content: center")}>
                  <span style={css("width: 8px; height: 8px; border-radius: 50%; box-shadow: inset 0 0 0 1px #E2E4E9; display: inline-block")}></span>
                </span>
                <span style={css("display: flex; justify-content: center")}>
                  <span style={css("width: 8px; height: 8px; border-radius: 50%; box-shadow: inset 0 0 0 1px #E2E4E9; display: inline-block")}></span>
                </span>
                <span style={css("text-align: center; color: var(--text-2)")}>{tt("自动")}</span>
                <span style={css("display: flex; align-items: center; gap: 6px; color: #BA7517; font-weight: 600; white-space: nowrap")}>
                  <span className="" style={css("width: 8px; height: 8px; border-radius: 50%; background: #BA7517; display: inline-block; flex: none")}></span>
                  {tt("旁路到 16:00")}
                </span>
              </div>
              <div style={css("display: grid; grid-template-columns: 34px minmax(0, 1.5fr) minmax(0, 1.3fr) 54px 62px 62px 62px 62px 62px 62px 80px 104px; align-items: center; min-height: 48px; padding: 0 10px; font-size: 12.5px; background: #F2F3F6; border-radius: 10px; box-shadow: inset 0 0 0 1.5px var(--text)")}>
                <span className="mono" style={css("color: var(--muted)")}>{"6"}</span>
                <span style={css("font-weight: 600")}>{tt("碳化硅微反应器")}</span>
                <span className="mono">{tt("背压 > 5.50 Bar")}</span>
                <span className="mono" style={css("color: var(--muted)")}>{"2 s"}</span>
                <span style={css("display: flex; justify-content: center")}>
                  <span style={css("width: 20px; height: 20px; border-radius: 6px; background: var(--text); display: inline-flex; align-items: center; justify-content: center")}>
                    <span className="ms" aria-hidden="true" style={css("font-size: 14px; color: #fff;")}>{"check"}</span>
                  </span>
                </span>
                <span style={css("display: flex; justify-content: center")}>
                  <span style={css("width: 20px; height: 20px; border-radius: 6px; background: var(--text); display: inline-flex; align-items: center; justify-content: center")}>
                    <span className="ms" aria-hidden="true" style={css("font-size: 14px; color: #fff;")}>{"check"}</span>
                  </span>
                </span>
                <span style={css("display: flex; justify-content: center")}>
                  <span style={css("width: 20px; height: 20px; border-radius: 6px; box-shadow: inset 0 0 0 1.5px #BFC4CC; display: inline-flex; align-items: center; justify-content: center")}></span>
                </span>
                <span style={css("display: flex; justify-content: center")}>
                  <span style={css("width: 20px; height: 20px; border-radius: 6px; box-shadow: inset 0 0 0 1.5px #BFC4CC; display: inline-flex; align-items: center; justify-content: center")}></span>
                </span>
                <span style={css("display: flex; justify-content: center")}>
                  <span style={css("width: 20px; height: 20px; border-radius: 6px; background: var(--text); display: inline-flex; align-items: center; justify-content: center")}>
                    <span className="ms" aria-hidden="true" style={css("font-size: 14px; color: #fff;")}>{"check"}</span>
                  </span>
                </span>
                <span style={css("display: flex; justify-content: center")}>
                  <span style={css("width: 20px; height: 20px; border-radius: 6px; background: var(--text); display: inline-flex; align-items: center; justify-content: center")}>
                    <span className="ms" aria-hidden="true" style={css("font-size: 14px; color: #fff;")}>{"check"}</span>
                  </span>
                </span>
                <span style={css("text-align: center; color: var(--text-2)")}>{tt("现场复位")}</span>
                <span style={css("color: var(--text); font-weight: 600")}>{tt("新建中")}</span>
              </div>
            </section>
          </div>
          <section className="card" style={css("width: 400px; flex: none; display: flex; flex-direction: column; min-height: 0")}>
            <div style={css("font-size: 11px; color: var(--muted)")}>{tt("新建 · 第 6 行")}</div>
            <div style={css("font-size: 17px; font-weight: 600")}>{tt("碳化硅背压过高")}</div>
            <div style={css("font-size: 12px; color: var(--text-2); margin: 12px 0 6px")}>
              {tt("原因")}
              <span style={css("color: var(--faint)")}></span>
            </div>
            <div style={css("display: flex; gap: 6px")}>
              <span style={css("display: inline-flex; align-items: center; height: 34px; padding: 0 10px; border-radius: 9px; box-shadow: inset 0 0 0 1px var(--edge); background: #fff; width: 170px; font-size: 12.5px;  box-sizing: border-box")}>
                {tt("碳化硅微反应器")}
                <span style={css("margin-left: auto; padding-left: 6px; font-family: inherit; font-weight: 400; color: var(--muted); font-size: 11.5px")}></span>
                <span className="ms" aria-hidden="true" style={css("font-size: 18px; color: var(--muted);")}>{"arrow_drop_down"}</span>
              </span>
              <span style={css("display: inline-flex; align-items: center; height: 34px; padding: 0 10px; border-radius: 9px; box-shadow: inset 0 0 0 1px var(--edge); background: #fff; width: 100px; font-size: 12.5px;  box-sizing: border-box")}>
                {tt("背压")}
                <span style={css("margin-left: auto; padding-left: 6px; font-family: inherit; font-weight: 400; color: var(--muted); font-size: 11.5px")}></span>
                <span className="ms" aria-hidden="true" style={css("font-size: 18px; color: var(--muted);")}>{"arrow_drop_down"}</span>
              </span>
            </div>
            <div style={css("display: flex; gap: 6px; margin-top: 6px")}>
              <span style={css("display: inline-flex; align-items: center; height: 34px; padding: 0 10px; border-radius: 9px; box-shadow: inset 0 0 0 1px var(--edge); background: #fff; width: 54px; font-size: 12.5px; font-family: var(--mono); font-weight: 600; box-sizing: border-box")}>
                {">"}
                <span style={css("margin-left: auto; padding-left: 6px; font-family: inherit; font-weight: 400; color: var(--muted); font-size: 11.5px")}></span>
                <span className="ms" aria-hidden="true" style={css("font-size: 18px; color: var(--muted);")}>{"arrow_drop_down"}</span>
              </span>
              <span style={css("display: inline-flex; align-items: center; height: 34px; padding: 0 10px; border-radius: 9px; box-shadow: inset 0 0 0 1px var(--edge); background: #fff; width: 110px; font-size: 12.5px; font-family: var(--mono); font-weight: 600; box-sizing: border-box")}>
                {"5.50"}
                <span style={css("margin-left: auto; padding-left: 6px; font-family: inherit; font-weight: 400; color: var(--muted); font-size: 11.5px")}>{"Bar"}</span>
              </span>
              <span className="muted" style={css("align-self: center; font-size: 12px")}>{tt("持续")}</span>
              <span style={css("display: inline-flex; align-items: center; height: 34px; padding: 0 10px; border-radius: 9px; box-shadow: inset 0 0 0 1px var(--edge); background: #fff; width: 70px; font-size: 12.5px; font-family: var(--mono); font-weight: 600; box-sizing: border-box")}>
                {"2"}
                <span style={css("margin-left: auto; padding-left: 6px; font-family: inherit; font-weight: 400; color: var(--muted); font-size: 11.5px")}>{"s"}</span>
              </span>
            </div>
            <div style={css("font-size: 11.5px; color: var(--muted); margin-top: 6px")}>{tt("驱动给的背压量程 0–6 Bar · 现在 3.12")}</div>
            <div style={css("font-size: 12px; color: var(--text-2); margin: 12px 0 6px")}>
              {tt("动作")}
              <span style={css("color: var(--faint)")}>{" "}{tt("· 在左边表里勾，只能选驱动标成「安全」的")}</span>
            </div>
            <div style={css("display: flex; align-items: baseline; gap: 10px; padding: 7px 0; border-bottom: 1px solid var(--line-soft); font-size: 12.5px")}>
              <span style={css("color: var(--muted); white-space: nowrap")}>{tt("高温炉")}</span>
              <span style={css("flex: 1")}></span>
              <span style={css("color: var(--text); font-weight: 500; text-align: right")}>{tt("停止加热")}</span>
            </div>
            <div style={css("display: flex; align-items: baseline; gap: 10px; padding: 7px 0; border-bottom: 1px solid var(--line-soft); font-size: 12.5px")}>
              <span style={css("color: var(--muted); white-space: nowrap")}>{tt("柱塞泵")}</span>
              <span style={css("flex: 1")}></span>
              <span style={css("color: var(--text); font-weight: 500; text-align: right")}>{tt("停")}</span>
            </div>
            <div style={css("display: flex; align-items: baseline; gap: 10px; padding: 7px 0; border-bottom: 1px solid var(--line-soft); font-size: 12.5px")}>
              <span style={css("color: var(--muted); white-space: nowrap")}>{tt("也会")}</span>
              <span style={css("flex: 1")}></span>
              <span style={css("color: var(--text); font-weight: 500; text-align: right")}>{tt("报严重报警 · 正在跑的流程暂停")}</span>
            </div>
            <div style={css("font-size: 12px; color: var(--text-2); margin: 12px 0 6px")}>
              {tt("怎么解除")}
              <span style={css("color: var(--faint)")}></span>
            </div>
            <div className="seg" style={css("display: flex; font-size: 12px")}>
              <button type="button" className="" style={css("flex: 1; ")}>{tt("条件恢复就自动解除")}</button>
              <button type="button" className="on" style={css("flex: 1; background: var(--text); color: #fff; box-shadow: none")}>{tt("要人到现场复位")}</button>
            </div>
            <div style={css("margin-top: 12px; padding: 10px 12px; border-radius: 12px; background: #F7F8FA; font-size: 12px; line-height: 1.6")}>
              <div style={css("display: flex; align-items: center; gap: 8px")}>
                <b>{tt("试一下")}</b>
                <span className="muted">{tt("不会真的发给设备")}</span>
                <span style={css("flex: 1")}></span>
                <button type="button" className="link" style={css("color: var(--text); font-size: 12px")}>
                  <span className="ms" aria-hidden="true" style={css("font-size: 15px;")}>{"play_arrow"}</span>
                  {tt("假设背压 = 5.6")}
                </button>
              </div>
              <div style={css("color: var(--text-2)")}>{tt("2 s 后高温炉停止加热、柱塞泵停、报警、流程暂停。")}</div>
            </div>
            <span style={css("flex: 1")}></span>
            <div style={css("display: flex; align-items: center; gap: 10px; padding-top: 12px; border-top: 1px solid var(--line-soft)")}>
              <span style={css("font-size: 11.5px; color: var(--faint)")}>{tt("保存要管理员签名")}</span>
              <span style={css("flex: 1")}></span>
              <button type="button" className="btn line">{tt("不建了")}</button>
              <button type="button" className="btn primary" style={css("background: var(--text)")}>
                <span className="ms" aria-hidden="true" style={css("font-size: 18px;")}>{"draw"}</span>
                {tt("签名并保存")}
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
