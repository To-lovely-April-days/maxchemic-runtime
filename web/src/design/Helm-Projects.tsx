// @ts-nocheck
// 由 tools/dc2tsx.py 从设计稿画板「Helm-Projects.dc.html」生成，之后可手改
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
          <div style={css("min-width: 0")}>
            <div className="muted" style={css("font-size: 11px")}>{tt("工艺设计")}</div>
            <div style={css("font-size: 20px; font-weight: 600")}>{tt("我的项目")}</div>
          </div>
          <span className="muted" style={css("font-size: 12px; margin-left: 8px")}>{tt("7 个 · 现在没有流程在跑")}</span>
          <span style={css("flex: 1")}></span>
          <button type="button" className="btn line">
            <span className="ms" aria-hidden="true" style={css("font-size: 18px;")}>{"folder_open"}</span>
            {tt("打开文件")}
          </button>
          <button type="button" className="btn primary" style={css("background: var(--text)")}>
            <span className="ms" aria-hidden="true" style={css("font-size: 18px;")}>{"add"}</span>
            {tt("新建项目")}
          </button>
        </section>
        <div className="row" style={css("flex: 1 1 auto; min-height: 0; align-items: stretch")}>
          <section className="card" style={css("width: 230px; flex: none; display: flex; flex-direction: column; gap: 2px; min-height: 0")}>
            <button type="button" style={css("display: flex; align-items: center; gap: 10px; height: 38px; padding: 0 10px; border-radius: 10px; font-size: 13px; text-align: left; background: #F2F3F6; font-weight: 600; color: var(--text);")}>
              <span className="ms" aria-hidden="true" style={css("font-size: 18px;")}>{"folder"}</span>
              <span style={css("flex: 1")}>{tt("我的项目")}</span>
              <span className="mono" style={css("font-size: 11.5px; color: var(--faint)")}>{"7"}</span>
            </button>
            <button type="button" style={css("display: flex; align-items: center; gap: 10px; height: 38px; padding: 0 10px; border-radius: 10px; font-size: 13px; text-align: left; color: var(--text-2);")}>
              <span className="ms line" aria-hidden="true" style={css("font-size: 18px;")}>{"star"}</span>
              <span style={css("flex: 1")}>{tt("收藏")}</span>
              <span className="mono" style={css("font-size: 11.5px; color: var(--faint)")}>{"2"}</span>
            </button>
            <button type="button" style={css("display: flex; align-items: center; gap: 10px; height: 38px; padding: 0 10px; border-radius: 10px; font-size: 13px; text-align: left; color: var(--text-2);")}>
              <span className="ms line" aria-hidden="true" style={css("font-size: 18px;")}>{"group"}</span>
              <span style={css("flex: 1")}>{tt("共享给我的")}</span>
              <span className="mono" style={css("font-size: 11.5px; color: var(--faint)")}>{"3"}</span>
            </button>
            <button type="button" style={css("display: flex; align-items: center; gap: 10px; height: 38px; padding: 0 10px; border-radius: 10px; font-size: 13px; text-align: left; color: var(--text-2);")}>
              <span className="ms line" aria-hidden="true" style={css("font-size: 18px;")}>{"dashboard"}</span>
              <span style={css("flex: 1")}>{tt("模板")}</span>
              <span className="mono" style={css("font-size: 11.5px; color: var(--faint)")}>{"5"}</span>
            </button>
            <div style={css("height: 1px; background: var(--line-soft); margin: 8px 0")}></div>
            <button type="button" style={css("display: flex; align-items: center; gap: 10px; height: 38px; padding: 0 10px; border-radius: 10px; font-size: 13px; text-align: left; color: var(--text-2);")}>
              <span className="ms line" aria-hidden="true" style={css("font-size: 18px;")}>{"delete"}</span>
              <span style={css("flex: 1")}>{tt("回收站")}</span>
              <span className="mono" style={css("font-size: 11.5px; color: var(--faint)")}>{"1"}</span>
            </button>
            <span style={css("flex: 1")}></span>
            <div style={css("font-size: 11.5px; color: var(--faint); line-height: 1.5")}>
              {tt("项目 = 一张工艺画布 + 它的流程。")}
              <br />
              {tt("有流程在跑时，打开软件会直接进运行页。")}
            </div>
          </section>
          <section className="card" style={css("flex: 1; min-width: 0; display: flex; flex-direction: column; min-height: 0")}>
            <div style={css("display: flex; align-items: center; gap: 18px; margin-bottom: 12px")}>
              <div className="pv" style={css("width: 280px")}>
                <span className="ms line" aria-hidden="true" style={css("font-size: 18px; color: var(--muted);")}>{"search"}</span>
                <input placeholder={tt("搜项目、流程、设备")} aria-label={tt("搜项目")} style={css("font-family: inherit; font-weight: 400")} />
              </div>
              <button type="button" style={css("display: inline-flex; align-items: center; gap: 2px; font-size: 12.5px; color: var(--text); font-weight: 600")}>
                {tt("最近改过的在前")}
                <span className="ms" aria-hidden="true" style={css("font-size: 18px; color: var(--muted);")}>{"arrow_drop_down"}</span>
              </button>
              <button type="button" style={css("display: inline-flex; align-items: center; gap: 2px; font-size: 12.5px; color: var(--muted); font-weight: 400")}>
                {tt("所有设备")}
                <span className="ms" aria-hidden="true" style={css("font-size: 18px; color: var(--muted);")}>{"arrow_drop_down"}</span>
              </button>
              <span style={css("flex: 1")}></span>
            </div>
            <div style={css("flex: 1; min-height: 0; display: grid; grid-template-columns: repeat(4, 1fr); grid-auto-rows: max-content; gap: 16px; align-content: start")}>
              <div style={css("border-radius: 16px; background: #fff; overflow: hidden; box-shadow: 0 0 0 2px var(--text); display: flex; flex-direction: column")}>
                <div style={css("border-bottom: 1px solid var(--line-soft)")}>
                  <div style={css("position: relative; width: 100%; height: 184px; overflow: hidden; background: #fff")}>
                    <div style={css("position: absolute; left: 0; top: 0; width: 1246px; height: 736px; transform-origin: 0 0; transform: translate(-5.2px, -21.4px) scale(0.27)")}>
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
                  </div>
                </div>
                <div style={css("padding: 10px 12px 12px")}>
                  <div style={css("display: flex; align-items: center; gap: 6px")}>
                    <span style={css("font-size: 14px; font-weight: 600; flex: 1; white-space: nowrap; overflow: hidden; text-overflow: ellipsis")}>{tt("新建项目_20261209")}</span>
                    <span className="ms" aria-hidden="true" style={css("font-size: 16px; color: #4B5160;")}>{"star"}</span>
                    <button type="button" title={tt("更多")} aria-label={tt("更多")} style={css("width: 26px; height: 26px; border-radius: 50%; color: var(--slate); display: inline-flex; align-items: center; justify-content: center")}>
                      <span className="ms" aria-hidden="true" style={css("font-size: 18px;")}>{"more_horiz"}</span>
                    </button>
                  </div>
                  <div style={css("font-size: 11.5px; color: var(--muted)")}>{tt("6 台设备 · 3 个流程 · 今天 14:50 改过")}</div>
                  <div style={css("font-size: 11.5px; color: var(--text-2); margin-top: 6px; display: flex; align-items: center; gap: 4px; white-space: nowrap; overflow: hidden; text-overflow: ellipsis")}>
                    <span className="ms line" aria-hidden="true" style={css("font-size: 13px; color: var(--muted);")}>{"schema"}</span>
                    {tt("升温后连续反应 · 清洗管路 · 关机")}
                  </div>
                  <div style={css("font-size: 11px; color: var(--muted); margin-top: 2px")}>{tt("上次运行 今天 15:22 · 做完了")}</div>
                </div>
              </div>
              <div style={css("border-radius: 16px; background: #fff; overflow: hidden; box-shadow: 0 0 0 1px var(--line); display: flex; flex-direction: column")}>
                <div style={css("border-bottom: 1px solid var(--line-soft)")}>
                  <div style={css("position: relative; width: 100%; height: 184px; overflow: hidden; background: #fff")}>
                    <div style={css("position: absolute; left: 0; top: 0; width: 1000px; height: 400px; transform-origin: 0 0; transform: translate(-52.1px, 7.2px) scale(0.424)")}>
                      <svg width="1000" height="400" style={css("position: absolute; left: 0; top: 0")} aria-hidden="true">
                        <g>
                          <path d="M270.0 200 L340.0 200" fill="none" stroke="#7B7A7A" strokeWidth="12.00" />
                          <path d="M270.0 200 L340.0 200" fill="none" stroke="#8C8C8C" strokeWidth="10.80" />
                          <path d="M270.0 200 L340.0 200" fill="none" stroke="#9E9D9D" strokeWidth="9.60" />
                          <path d="M270.0 200 L340.0 200" fill="none" stroke="#B0AFAF" strokeWidth="8.40" />
                          <path d="M270.0 200 L340.0 200" fill="none" stroke="#C1C1C1" strokeWidth="7.20" />
                          <path d="M270.0 200 L340.0 200" fill="none" stroke="#D3D3D3" strokeWidth="5.76" />
                          <path d="M270.0 200 L340.0 200" fill="none" stroke="#E0E0E0" strokeWidth="4.32" />
                          <path d="M270.0 200 L340.0 200" fill="none" stroke="#EEEDED" strokeWidth="2.88" />
                          <path d="M270.0 200 L340.0 200" fill="none" stroke="#F9F9F9" strokeWidth="1.44" />
                          <rect x="267.5" y="190.5" width="5" height="19" rx="2.5" fill="#D9D9D9" stroke="#727171" strokeWidth=".8" />
                          <rect x="337.5" y="190.5" width="5" height="19" rx="2.5" fill="#D9D9D9" stroke="#727171" strokeWidth=".8" />
                        </g>
                        <g>
                          <path d="M450.0 200 L520.0 200" fill="none" stroke="#7B7A7A" strokeWidth="12.00" />
                          <path d="M450.0 200 L520.0 200" fill="none" stroke="#8C8C8C" strokeWidth="10.80" />
                          <path d="M450.0 200 L520.0 200" fill="none" stroke="#9E9D9D" strokeWidth="9.60" />
                          <path d="M450.0 200 L520.0 200" fill="none" stroke="#B0AFAF" strokeWidth="8.40" />
                          <path d="M450.0 200 L520.0 200" fill="none" stroke="#C1C1C1" strokeWidth="7.20" />
                          <path d="M450.0 200 L520.0 200" fill="none" stroke="#D3D3D3" strokeWidth="5.76" />
                          <path d="M450.0 200 L520.0 200" fill="none" stroke="#E0E0E0" strokeWidth="4.32" />
                          <path d="M450.0 200 L520.0 200" fill="none" stroke="#EEEDED" strokeWidth="2.88" />
                          <path d="M450.0 200 L520.0 200" fill="none" stroke="#F9F9F9" strokeWidth="1.44" />
                          <rect x="447.5" y="190.5" width="5" height="19" rx="2.5" fill="#D9D9D9" stroke="#727171" strokeWidth=".8" />
                          <rect x="517.5" y="190.5" width="5" height="19" rx="2.5" fill="#D9D9D9" stroke="#727171" strokeWidth=".8" />
                        </g>
                        <g>
                          <path d="M680.0 200 L750.0 200" fill="none" stroke="#7B7A7A" strokeWidth="12.00" />
                          <path d="M680.0 200 L750.0 200" fill="none" stroke="#8C8C8C" strokeWidth="10.80" />
                          <path d="M680.0 200 L750.0 200" fill="none" stroke="#9E9D9D" strokeWidth="9.60" />
                          <path d="M680.0 200 L750.0 200" fill="none" stroke="#B0AFAF" strokeWidth="8.40" />
                          <path d="M680.0 200 L750.0 200" fill="none" stroke="#C1C1C1" strokeWidth="7.20" />
                          <path d="M680.0 200 L750.0 200" fill="none" stroke="#D3D3D3" strokeWidth="5.76" />
                          <path d="M680.0 200 L750.0 200" fill="none" stroke="#E0E0E0" strokeWidth="4.32" />
                          <path d="M680.0 200 L750.0 200" fill="none" stroke="#EEEDED" strokeWidth="2.88" />
                          <path d="M680.0 200 L750.0 200" fill="none" stroke="#F9F9F9" strokeWidth="1.44" />
                          <rect x="677.5" y="190.5" width="5" height="19" rx="2.5" fill="#D9D9D9" stroke="#727171" strokeWidth=".8" />
                          <rect x="747.5" y="190.5" width="5" height="19" rx="2.5" fill="#D9D9D9" stroke="#727171" strokeWidth=".8" />
                        </g>
                      </svg>
                      <img src="/design/feed-2l1g.png" alt="" style={css("position: absolute; left: 170px; top: 132px; width: 100px; height: 135px; object-fit: contain")} />
                      <img src="/design/plunger-pump.png" alt="" style={css("position: absolute; left: 340px; top: 160px; width: 110px; height: 80px; object-fit: contain")} />
                      <img src="/design/tube-furnace.png" alt="" style={css("position: absolute; left: 520px; top: 152px; width: 160px; height: 95px; object-fit: contain")} />
                      <img src="/design/highpreactor.png" alt="" style={css("position: absolute; left: 750px; top: 134px; width: 80px; height: 132px; object-fit: contain")} />
                    </div>
                  </div>
                </div>
                <div style={css("padding: 10px 12px 12px")}>
                  <div style={css("display: flex; align-items: center; gap: 6px")}>
                    <span style={css("font-size: 14px; font-weight: 600; flex: 1; white-space: nowrap; overflow: hidden; text-overflow: ellipsis")}>{tt("两段加氢")}</span>
                    <button type="button" title={tt("更多")} aria-label={tt("更多")} style={css("width: 26px; height: 26px; border-radius: 50%; background: #E8EAEE; color: var(--text); display: inline-flex; align-items: center; justify-content: center")}>
                      <span className="ms" aria-hidden="true" style={css("font-size: 18px;")}>{"more_horiz"}</span>
                    </button>
                  </div>
                  <div style={css("font-size: 11.5px; color: var(--muted)")}>{tt("4 台设备 · 2 个流程 · 昨天 16:20")}</div>
                  <div style={css("font-size: 11.5px; color: var(--text-2); margin-top: 6px; display: flex; align-items: center; gap: 4px; white-space: nowrap; overflow: hidden; text-overflow: ellipsis")}>
                    <span className="ms line" aria-hidden="true" style={css("font-size: 13px; color: var(--muted);")}>{"schema"}</span>
                    {tt("两段加氢 · 降低副产物 B")}
                  </div>
                  <div style={css("font-size: 11px; color: var(--muted); margin-top: 2px")}>{tt("上次运行 12月8日 · 手动停了")}</div>
                </div>
              </div>
              <div style={css("border-radius: 16px; background: #fff; overflow: hidden; box-shadow: 0 0 0 1px var(--line); display: flex; flex-direction: column")}>
                <div style={css("border-bottom: 1px solid var(--line-soft)")}>
                  <div style={css("position: relative; width: 100%; height: 184px; overflow: hidden; background: #fff")}>
                    <div style={css("position: absolute; left: 0; top: 0; width: 1000px; height: 400px; transform-origin: 0 0; transform: translate(-208.4px, -55.4px) scale(0.737)")}>
                      <svg width="1000" height="400" style={css("position: absolute; left: 0; top: 0")} aria-hidden="true">
                        <g>
                          <path d="M420.0 200 L540.0 200" fill="none" stroke="#7B7A7A" strokeWidth="12.00" />
                          <path d="M420.0 200 L540.0 200" fill="none" stroke="#8C8C8C" strokeWidth="10.80" />
                          <path d="M420.0 200 L540.0 200" fill="none" stroke="#9E9D9D" strokeWidth="9.60" />
                          <path d="M420.0 200 L540.0 200" fill="none" stroke="#B0AFAF" strokeWidth="8.40" />
                          <path d="M420.0 200 L540.0 200" fill="none" stroke="#C1C1C1" strokeWidth="7.20" />
                          <path d="M420.0 200 L540.0 200" fill="none" stroke="#D3D3D3" strokeWidth="5.76" />
                          <path d="M420.0 200 L540.0 200" fill="none" stroke="#E0E0E0" strokeWidth="4.32" />
                          <path d="M420.0 200 L540.0 200" fill="none" stroke="#EEEDED" strokeWidth="2.88" />
                          <path d="M420.0 200 L540.0 200" fill="none" stroke="#F9F9F9" strokeWidth="1.44" />
                          <rect x="417.5" y="190.5" width="5" height="19" rx="2.5" fill="#D9D9D9" stroke="#727171" strokeWidth=".8" />
                          <rect x="537.5" y="190.5" width="5" height="19" rx="2.5" fill="#D9D9D9" stroke="#727171" strokeWidth=".8" />
                        </g>
                      </svg>
                      <img src="/design/plunger-pump.png" alt="" style={css("position: absolute; left: 310px; top: 160px; width: 110px; height: 80px; object-fit: contain")} />
                      <img src="/design/sic-reactor.png" alt="" style={css("position: absolute; left: 540px; top: 135px; width: 150px; height: 130px; object-fit: contain")} />
                    </div>
                  </div>
                </div>
                <div style={css("padding: 10px 12px 12px")}>
                  <div style={css("display: flex; align-items: center; gap: 6px")}>
                    <span style={css("font-size: 14px; font-weight: 600; flex: 1; white-space: nowrap; overflow: hidden; text-overflow: ellipsis")}>{tt("单段微反应")}</span>
                    <button type="button" title={tt("更多")} aria-label={tt("更多")} style={css("width: 26px; height: 26px; border-radius: 50%; color: var(--slate); display: inline-flex; align-items: center; justify-content: center")}>
                      <span className="ms" aria-hidden="true" style={css("font-size: 18px;")}>{"more_horiz"}</span>
                    </button>
                  </div>
                  <div style={css("font-size: 11.5px; color: var(--muted)")}>{tt("2 台设备 · 1 个流程 · 12月8日")}</div>
                  <div style={css("font-size: 11.5px; color: var(--text-2); margin-top: 6px; display: flex; align-items: center; gap: 4px; white-space: nowrap; overflow: hidden; text-overflow: ellipsis")}>
                    <span className="ms line" aria-hidden="true" style={css("font-size: 13px; color: var(--muted);")}>{"schema"}</span>
                    {tt("单段微反应")}
                  </div>
                  <div style={css("font-size: 11px; color: #C42626; margin-top: 2px")}>{tt("上次运行 12月8日 · 出错停了")}</div>
                </div>
              </div>
              <div style={css("border-radius: 16px; background: #fff; overflow: hidden; box-shadow: 0 0 0 1px var(--line); display: flex; flex-direction: column")}>
                <div style={css("border-bottom: 1px solid var(--line-soft)")}>
                  <div style={css("position: relative; width: 100%; height: 184px; overflow: hidden; background: #fff")}>
                    <div style={css("position: absolute; left: 0; top: 0; width: 1000px; height: 400px; transform-origin: 0 0; transform: translate(-85.6px, -6.2px) scale(0.491)")}>
                      <svg width="1000" height="400" style={css("position: absolute; left: 0; top: 0")} aria-hidden="true">
                        <g>
                          <path d="M335.0 200 L405.0 200" fill="none" stroke="#7B7A7A" strokeWidth="12.00" />
                          <path d="M335.0 200 L405.0 200" fill="none" stroke="#8C8C8C" strokeWidth="10.80" />
                          <path d="M335.0 200 L405.0 200" fill="none" stroke="#9E9D9D" strokeWidth="9.60" />
                          <path d="M335.0 200 L405.0 200" fill="none" stroke="#B0AFAF" strokeWidth="8.40" />
                          <path d="M335.0 200 L405.0 200" fill="none" stroke="#C1C1C1" strokeWidth="7.20" />
                          <path d="M335.0 200 L405.0 200" fill="none" stroke="#D3D3D3" strokeWidth="5.76" />
                          <path d="M335.0 200 L405.0 200" fill="none" stroke="#E0E0E0" strokeWidth="4.32" />
                          <path d="M335.0 200 L405.0 200" fill="none" stroke="#EEEDED" strokeWidth="2.88" />
                          <path d="M335.0 200 L405.0 200" fill="none" stroke="#F9F9F9" strokeWidth="1.44" />
                          <rect x="332.5" y="190.5" width="5" height="19" rx="2.5" fill="#D9D9D9" stroke="#727171" strokeWidth=".8" />
                          <rect x="402.5" y="190.5" width="5" height="19" rx="2.5" fill="#D9D9D9" stroke="#727171" strokeWidth=".8" />
                        </g>
                        <g>
                          <path d="M555.0 200 L625.0 200" fill="none" stroke="#7B7A7A" strokeWidth="12.00" />
                          <path d="M555.0 200 L625.0 200" fill="none" stroke="#8C8C8C" strokeWidth="10.80" />
                          <path d="M555.0 200 L625.0 200" fill="none" stroke="#9E9D9D" strokeWidth="9.60" />
                          <path d="M555.0 200 L625.0 200" fill="none" stroke="#B0AFAF" strokeWidth="8.40" />
                          <path d="M555.0 200 L625.0 200" fill="none" stroke="#C1C1C1" strokeWidth="7.20" />
                          <path d="M555.0 200 L625.0 200" fill="none" stroke="#D3D3D3" strokeWidth="5.76" />
                          <path d="M555.0 200 L625.0 200" fill="none" stroke="#E0E0E0" strokeWidth="4.32" />
                          <path d="M555.0 200 L625.0 200" fill="none" stroke="#EEEDED" strokeWidth="2.88" />
                          <path d="M555.0 200 L625.0 200" fill="none" stroke="#F9F9F9" strokeWidth="1.44" />
                          <rect x="552.5" y="190.5" width="5" height="19" rx="2.5" fill="#D9D9D9" stroke="#727171" strokeWidth=".8" />
                          <rect x="622.5" y="190.5" width="5" height="19" rx="2.5" fill="#D9D9D9" stroke="#727171" strokeWidth=".8" />
                        </g>
                      </svg>
                      <img src="/design/pump8ch.png" alt="" style={css("position: absolute; left: 215px; top: 148px; width: 120px; height: 105px; object-fit: contain")} />
                      <img src="/design/sic-reactor.png" alt="" style={css("position: absolute; left: 405px; top: 135px; width: 150px; height: 130px; object-fit: contain")} />
                      <img src="/design/tube-furnace.png" alt="" style={css("position: absolute; left: 625px; top: 152px; width: 160px; height: 95px; object-fit: contain")} />
                    </div>
                  </div>
                </div>
                <div style={css("padding: 10px 12px 12px")}>
                  <div style={css("display: flex; align-items: center; gap: 6px")}>
                    <span style={css("font-size: 14px; font-weight: 600; flex: 1; white-space: nowrap; overflow: hidden; text-overflow: ellipsis")}>{tt("八通道催化剂筛选")}</span>
                    <button type="button" title={tt("更多")} aria-label={tt("更多")} style={css("width: 26px; height: 26px; border-radius: 50%; color: var(--slate); display: inline-flex; align-items: center; justify-content: center")}>
                      <span className="ms" aria-hidden="true" style={css("font-size: 18px;")}>{"more_horiz"}</span>
                    </button>
                  </div>
                  <div style={css("font-size: 11.5px; color: var(--muted)")}>{tt("3 台设备 · 1 个流程 · 12月7日")}</div>
                  <div style={css("font-size: 11.5px; color: var(--text-2); margin-top: 6px; display: flex; align-items: center; gap: 4px; white-space: nowrap; overflow: hidden; text-overflow: ellipsis")}>
                    <span className="ms line" aria-hidden="true" style={css("font-size: 13px; color: var(--muted);")}>{"schema"}</span>
                    {tt("并行筛 8 种催化剂")}
                  </div>
                  <div style={css("font-size: 11px; color: var(--faint); margin-top: 2px")}>{tt("还没跑过")}</div>
                </div>
              </div>
              <div style={css("border-radius: 16px; background: #fff; overflow: hidden; box-shadow: 0 0 0 1px var(--line); display: flex; flex-direction: column")}>
                <div style={css("border-bottom: 1px solid var(--line-soft)")}>
                  <div style={css("position: relative; width: 100%; height: 184px; overflow: hidden; background: #fff")}>
                    <div style={css("position: absolute; left: 0; top: 0; width: 1000px; height: 400px; transform-origin: 0 0; transform: translate(-90.0px, -8.0px) scale(0.500)")}>
                      <svg width="1000" height="400" style={css("position: absolute; left: 0; top: 0")} aria-hidden="true">
                        <g>
                          <path d="M330.0 200 L400.0 200" fill="none" stroke="#7B7A7A" strokeWidth="12.00" />
                          <path d="M330.0 200 L400.0 200" fill="none" stroke="#8C8C8C" strokeWidth="10.80" />
                          <path d="M330.0 200 L400.0 200" fill="none" stroke="#9E9D9D" strokeWidth="9.60" />
                          <path d="M330.0 200 L400.0 200" fill="none" stroke="#B0AFAF" strokeWidth="8.40" />
                          <path d="M330.0 200 L400.0 200" fill="none" stroke="#C1C1C1" strokeWidth="7.20" />
                          <path d="M330.0 200 L400.0 200" fill="none" stroke="#D3D3D3" strokeWidth="5.76" />
                          <path d="M330.0 200 L400.0 200" fill="none" stroke="#E0E0E0" strokeWidth="4.32" />
                          <path d="M330.0 200 L400.0 200" fill="none" stroke="#EEEDED" strokeWidth="2.88" />
                          <path d="M330.0 200 L400.0 200" fill="none" stroke="#F9F9F9" strokeWidth="1.44" />
                          <rect x="327.5" y="190.5" width="5" height="19" rx="2.5" fill="#D9D9D9" stroke="#727171" strokeWidth=".8" />
                          <rect x="397.5" y="190.5" width="5" height="19" rx="2.5" fill="#D9D9D9" stroke="#727171" strokeWidth=".8" />
                        </g>
                        <g>
                          <path d="M560.0 200 L630.0 200" fill="none" stroke="#7B7A7A" strokeWidth="12.00" />
                          <path d="M560.0 200 L630.0 200" fill="none" stroke="#8C8C8C" strokeWidth="10.80" />
                          <path d="M560.0 200 L630.0 200" fill="none" stroke="#9E9D9D" strokeWidth="9.60" />
                          <path d="M560.0 200 L630.0 200" fill="none" stroke="#B0AFAF" strokeWidth="8.40" />
                          <path d="M560.0 200 L630.0 200" fill="none" stroke="#C1C1C1" strokeWidth="7.20" />
                          <path d="M560.0 200 L630.0 200" fill="none" stroke="#D3D3D3" strokeWidth="5.76" />
                          <path d="M560.0 200 L630.0 200" fill="none" stroke="#E0E0E0" strokeWidth="4.32" />
                          <path d="M560.0 200 L630.0 200" fill="none" stroke="#EEEDED" strokeWidth="2.88" />
                          <path d="M560.0 200 L630.0 200" fill="none" stroke="#F9F9F9" strokeWidth="1.44" />
                          <rect x="557.5" y="190.5" width="5" height="19" rx="2.5" fill="#D9D9D9" stroke="#727171" strokeWidth=".8" />
                          <rect x="627.5" y="190.5" width="5" height="19" rx="2.5" fill="#D9D9D9" stroke="#727171" strokeWidth=".8" />
                        </g>
                      </svg>
                      <img src="/design/plunger-pump.png" alt="" style={css("position: absolute; left: 220px; top: 160px; width: 110px; height: 80px; object-fit: contain")} />
                      <img src="/design/tube-furnace.png" alt="" style={css("position: absolute; left: 400px; top: 152px; width: 160px; height: 95px; object-fit: contain")} />
                      <img src="/design/sic-reactor.png" alt="" style={css("position: absolute; left: 630px; top: 135px; width: 150px; height: 130px; object-fit: contain")} />
                    </div>
                  </div>
                </div>
                <div style={css("padding: 10px 12px 12px")}>
                  <div style={css("display: flex; align-items: center; gap: 6px")}>
                    <span style={css("font-size: 14px; font-weight: 600; flex: 1; white-space: nowrap; overflow: hidden; text-overflow: ellipsis")}>{tt("停留时间研究")}</span>
                    <button type="button" title={tt("更多")} aria-label={tt("更多")} style={css("width: 26px; height: 26px; border-radius: 50%; color: var(--slate); display: inline-flex; align-items: center; justify-content: center")}>
                      <span className="ms" aria-hidden="true" style={css("font-size: 18px;")}>{"more_horiz"}</span>
                    </button>
                  </div>
                  <div style={css("font-size: 11.5px; color: var(--muted)")}>{tt("3 台设备 · 2 个流程 · 12月3日")}</div>
                  <div style={css("font-size: 11.5px; color: var(--text-2); margin-top: 6px; display: flex; align-items: center; gap: 4px; white-space: nowrap; overflow: hidden; text-overflow: ellipsis")}>
                    <span className="ms line" aria-hidden="true" style={css("font-size: 13px; color: var(--muted);")}>{"schema"}</span>
                    {tt("停留时间扫描 · 清洗管路")}
                  </div>
                  <div style={css("font-size: 11px; color: var(--muted); margin-top: 2px")}>{tt("上次运行 12月3日 · 做完了")}</div>
                </div>
              </div>
              <div style={css("border-radius: 16px; background: #fff; overflow: hidden; box-shadow: 0 0 0 1px var(--line); display: flex; flex-direction: column")}>
                <div style={css("border-bottom: 1px solid var(--line-soft)")}>
                  <div style={css("position: relative; width: 100%; height: 184px; overflow: hidden; background: #fff")}>
                    <div style={css("position: absolute; left: 0; top: 0; width: 1000px; height: 400px; transform-origin: 0 0; transform: translate(-277.5px, -83.0px) scale(0.875)")}>
                      <svg width="1000" height="400" style={css("position: absolute; left: 0; top: 0")} aria-hidden="true">
                        <g>
                          <path d="M440.0 200 L550.0 200" fill="none" stroke="#7B7A7A" strokeWidth="12.00" />
                          <path d="M440.0 200 L550.0 200" fill="none" stroke="#8C8C8C" strokeWidth="10.80" />
                          <path d="M440.0 200 L550.0 200" fill="none" stroke="#9E9D9D" strokeWidth="9.60" />
                          <path d="M440.0 200 L550.0 200" fill="none" stroke="#B0AFAF" strokeWidth="8.40" />
                          <path d="M440.0 200 L550.0 200" fill="none" stroke="#C1C1C1" strokeWidth="7.20" />
                          <path d="M440.0 200 L550.0 200" fill="none" stroke="#D3D3D3" strokeWidth="5.76" />
                          <path d="M440.0 200 L550.0 200" fill="none" stroke="#E0E0E0" strokeWidth="4.32" />
                          <path d="M440.0 200 L550.0 200" fill="none" stroke="#EEEDED" strokeWidth="2.88" />
                          <path d="M440.0 200 L550.0 200" fill="none" stroke="#F9F9F9" strokeWidth="1.44" />
                          <rect x="437.5" y="190.5" width="5" height="19" rx="2.5" fill="#D9D9D9" stroke="#727171" strokeWidth=".8" />
                          <rect x="547.5" y="190.5" width="5" height="19" rx="2.5" fill="#D9D9D9" stroke="#727171" strokeWidth=".8" />
                        </g>
                      </svg>
                      <img src="/design/feed-2l1g.png" alt="" style={css("position: absolute; left: 340px; top: 132px; width: 100px; height: 135px; object-fit: contain")} />
                      <img src="/design/plunger-pump.png" alt="" style={css("position: absolute; left: 550px; top: 160px; width: 110px; height: 80px; object-fit: contain")} />
                    </div>
                  </div>
                </div>
                <div style={css("padding: 10px 12px 12px")}>
                  <div style={css("display: flex; align-items: center; gap: 6px")}>
                    <span style={css("font-size: 14px; font-weight: 600; flex: 1; white-space: nowrap; overflow: hidden; text-overflow: ellipsis")}>{tt("清洗和关机模板")}</span>
                    <span className="ms" aria-hidden="true" style={css("font-size: 16px; color: #4B5160;")}>{"star"}</span>
                    <button type="button" title={tt("更多")} aria-label={tt("更多")} style={css("width: 26px; height: 26px; border-radius: 50%; color: var(--slate); display: inline-flex; align-items: center; justify-content: center")}>
                      <span className="ms" aria-hidden="true" style={css("font-size: 18px;")}>{"more_horiz"}</span>
                    </button>
                  </div>
                  <div style={css("font-size: 11.5px; color: var(--muted)")}>{tt("2 台设备 · 2 个流程 · 11月28日")}</div>
                  <div style={css("font-size: 11.5px; color: var(--text-2); margin-top: 6px; display: flex; align-items: center; gap: 4px; white-space: nowrap; overflow: hidden; text-overflow: ellipsis")}>
                    <span className="ms line" aria-hidden="true" style={css("font-size: 13px; color: var(--muted);")}>{"schema"}</span>
                    {tt("清洗管路 · 关机")}
                  </div>
                  <div style={css("font-size: 11px; color: var(--muted); margin-top: 2px")}>{tt("上次运行 12月5日 · 做完了")}</div>
                </div>
              </div>
              <div style={css("border-radius: 16px; background: #fff; overflow: hidden; box-shadow: 0 0 0 1px var(--line); display: flex; flex-direction: column")}>
                <div style={css("border-bottom: 1px solid var(--line-soft)")}>
                  <div style={css("width: 100%; height: 184px; background: #fff; display: flex; align-items: center; justify-content: center; background-image: linear-gradient(#F0F1F4 1px, transparent 1px), linear-gradient(90deg, #F0F1F4 1px, transparent 1px); background-size: 24px 24px")}>
                    <span style={css("font-size: 12px; color: var(--faint)")}>{tt("还没放设备")}</span>
                  </div>
                </div>
                <div style={css("padding: 10px 12px 12px")}>
                  <div style={css("display: flex; align-items: center; gap: 6px")}>
                    <span style={css("font-size: 14px; font-weight: 600; flex: 1; white-space: nowrap; overflow: hidden; text-overflow: ellipsis")}>{tt("新建项目_20261202")}</span>
                    <button type="button" title={tt("更多")} aria-label={tt("更多")} style={css("width: 26px; height: 26px; border-radius: 50%; color: var(--slate); display: inline-flex; align-items: center; justify-content: center")}>
                      <span className="ms" aria-hidden="true" style={css("font-size: 18px;")}>{"more_horiz"}</span>
                    </button>
                  </div>
                  <div style={css("font-size: 11.5px; color: var(--muted)")}>{tt("0 台设备 · 0 个流程 · 12月2日")}</div>
                  <div style={css("font-size: 11.5px; color: var(--text-2); margin-top: 6px; display: flex; align-items: center; gap: 4px; white-space: nowrap; overflow: hidden; text-overflow: ellipsis")}>
                    <span className="ms line" aria-hidden="true" style={css("font-size: 13px; color: var(--muted);")}>{"schema"}</span>
                    {tt("还没有流程")}
                  </div>
                  <div style={css("font-size: 11px; color: var(--faint); margin-top: 2px")}>{tt("还没跑过")}</div>
                </div>
              </div>
              <button type="button" style={css("border-radius: 16px; border: 1.5px dashed #C9CDD3; display: flex; flex-direction: column; align-items: center; justify-content: center; gap: 6px; color: var(--text-2); font-size: 13px")}>
                <span className="ms" aria-hidden="true" style={css("font-size: 24px;")}>{"add"}</span>
                {tt("新建项目")}
                <span style={css("font-size: 11.5px; color: var(--faint)")}>{tt("空画布，或者从模板开始")}</span>
              </button>
            </div>
          </section>
        </div>
        <div role="menu" aria-label={tt("两段加氢 的操作")} style={css("position: absolute; left: 846px; top: 392px; width: 250px; padding: 6px; background: #F7F8FA; border-radius: 14px; box-shadow: 0 16px 40px -12px rgba(16,24,40,0.28), 0 0 0 1px rgba(16,24,40,0.06); z-index: 9")}>
          <button type="button" style={css("display: flex; align-items: center; gap: 12px; width: 100%; height: 38px; padding: 0 12px; border-radius: 8px; text-align: left; font-size: 13px; color: var(--text);")}>
            <span className="ms line" aria-hidden="true" style={css("font-size: 18px; color: #6B7280;")}>{"open_in_new"}</span>
            <span style={css("flex: 1")}>{tt("打开")}</span>
            <span className="mono" style={css("font-size: 11px; color: var(--faint)")}>{"Enter"}</span>
          </button>
          <button type="button" style={css("display: flex; align-items: center; gap: 12px; width: 100%; height: 38px; padding: 0 12px; border-radius: 8px; text-align: left; font-size: 13px; color: var(--text); background: #E8EAEE;")}>
            <span className="ms line" aria-hidden="true" style={css("font-size: 18px; color: #6B7280;")}>{"schema"}</span>
            <span style={css("flex: 1")}>{tt("打开其中一个流程")}</span>
            <span className="ms" aria-hidden="true" style={css("font-size: 16px; color: var(--muted);")}>{"chevron_right"}</span>
          </button>
          <button type="button" style={css("display: flex; align-items: center; gap: 12px; width: 100%; height: 38px; padding: 0 12px; border-radius: 8px; text-align: left; font-size: 13px; color: var(--text);")}>
            <span className="ms line" aria-hidden="true" style={css("font-size: 18px; color: #6B7280;")}>{"tab"}</span>
            <span style={css("flex: 1")}>{tt("在新窗口打开")}</span>
          </button>
          <div style={css("height: 1px; background: #E6E8EC; margin: 4px 8px")}></div>
          <button type="button" style={css("display: flex; align-items: center; gap: 12px; width: 100%; height: 38px; padding: 0 12px; border-radius: 8px; text-align: left; font-size: 13px; color: var(--text);")}>
            <span className="ms line" aria-hidden="true" style={css("font-size: 18px; color: #6B7280;")}>{"edit"}</span>
            <span style={css("flex: 1")}>{tt("重命名")}</span>
            <span className="mono" style={css("font-size: 11px; color: var(--faint)")}>{"F2"}</span>
          </button>
          <button type="button" style={css("display: flex; align-items: center; gap: 12px; width: 100%; height: 38px; padding: 0 12px; border-radius: 8px; text-align: left; font-size: 13px; color: var(--text);")}>
            <span className="ms line" aria-hidden="true" style={css("font-size: 18px; color: #6B7280;")}>{"content_copy"}</span>
            <span style={css("flex: 1")}>{tt("复制一份")}</span>
            <span className="mono" style={css("font-size: 11px; color: var(--faint)")}>{"Ctrl D"}</span>
          </button>
          <button type="button" style={css("display: flex; align-items: center; gap: 12px; width: 100%; height: 38px; padding: 0 12px; border-radius: 8px; text-align: left; font-size: 13px; color: var(--text);")}>
            <span className="ms line" aria-hidden="true" style={css("font-size: 18px; color: #6B7280;")}>{"dashboard_customize"}</span>
            <span style={css("flex: 1")}>{tt("存成模板")}</span>
          </button>
          <button type="button" style={css("display: flex; align-items: center; gap: 12px; width: 100%; height: 38px; padding: 0 12px; border-radius: 8px; text-align: left; font-size: 13px; color: var(--text);")}>
            <span className="ms line" aria-hidden="true" style={css("font-size: 18px; color: #6B7280;")}>{"star"}</span>
            <span style={css("flex: 1")}>{tt("收藏")}</span>
          </button>
          <div style={css("height: 1px; background: #E6E8EC; margin: 4px 8px")}></div>
          <button type="button" style={css("display: flex; align-items: center; gap: 12px; width: 100%; height: 38px; padding: 0 12px; border-radius: 8px; text-align: left; font-size: 13px; color: var(--text);")}>
            <span className="ms line" aria-hidden="true" style={css("font-size: 18px; color: #6B7280;")}>{"ios_share"}</span>
            <span style={css("flex: 1")}>{tt("导出项目文件")}</span>
          </button>
          <button type="button" style={css("display: flex; align-items: center; gap: 12px; width: 100%; height: 38px; padding: 0 12px; border-radius: 8px; text-align: left; font-size: 13px; color: var(--text);")}>
            <span className="ms line" aria-hidden="true" style={css("font-size: 18px; color: #6B7280;")}>{"group_add"}</span>
            <span style={css("flex: 1")}>{tt("共享给…")}</span>
          </button>
          <button type="button" style={css("display: flex; align-items: center; gap: 12px; width: 100%; height: 38px; padding: 0 12px; border-radius: 8px; text-align: left; font-size: 13px; color: var(--text);")}>
            <span className="ms line" aria-hidden="true" style={css("font-size: 18px; color: #6B7280;")}>{"history"}</span>
            <span style={css("flex: 1")}>{tt("看运行记录")}</span>
          </button>
          <div style={css("height: 1px; background: #E6E8EC; margin: 4px 8px")}></div>
          <button type="button" style={css("display: flex; align-items: center; gap: 12px; width: 100%; height: 38px; padding: 0 12px; border-radius: 8px; text-align: left; font-size: 13px; color: #C42626;")}>
            <span className="ms line" aria-hidden="true" style={css("font-size: 18px; color: #C42626;")}>{"delete"}</span>
            <span style={css("flex: 1")}>{tt("移到回收站")}</span>
            <span className="mono" style={css("font-size: 11px; color: var(--faint)")}>{"Del"}</span>
          </button>
          <div style={css("font-size: 11px; color: var(--faint); padding: 6px 12px 4px; line-height: 1.5")}>{tt("回收站里放 30 天，之后才真正删掉")}</div>
        </div>
        <div role="menu" aria-label={tt("两段加氢 的流程")} style={css("position: absolute; left: 1100px; top: 430px; width: 290px; padding: 6px; background: #F7F8FA; border-radius: 14px; box-shadow: 0 16px 40px -12px rgba(16,24,40,0.28), 0 0 0 1px rgba(16,24,40,0.06); z-index: 10")}>
          <div style={css("font-size: 11px; color: var(--muted); padding: 6px 12px 4px")}>{tt("这个项目里的 2 个流程")}</div>
          <button type="button" style={css("display: flex; align-items: center; gap: 12px; width: 100%; padding: 8px 12px; border-radius: 8px; text-align: left")}>
            <span className="ms line" aria-hidden="true" style={css("font-size: 18px; color: #6B7280;")}>{"schema"}</span>
            <span style={css("flex: 1; min-width: 0")}>
              <span style={css("display: block; font-size: 13px")}>{tt("两段加氢")}</span>
              <span style={css("display: block; font-size: 11px; color: var(--muted)")}>{tt("12 步 · 约 1 h 10 min")}</span>
              <span style={css("display: block; font-size: 11px; color: #BA7517")}>{tt("上次 12月8日 · 手动停了")}</span>
            </span>
          </button>
          <button type="button" style={css("display: flex; align-items: center; gap: 12px; width: 100%; padding: 8px 12px; border-radius: 8px; text-align: left")}>
            <span className="ms line" aria-hidden="true" style={css("font-size: 18px; color: #6B7280;")}>{"schema"}</span>
            <span style={css("flex: 1; min-width: 0")}>
              <span style={css("display: block; font-size: 13px")}>{tt("降低副产物 B")}</span>
              <span style={css("display: block; font-size: 11px; color: var(--muted)")}>{tt("9 步 · 约 48 min · DOE 正在用")}</span>
              <span style={css("display: block; font-size: 11px; color: var(--muted)")}>{tt("上次 12月8日 · 做完了")}</span>
            </span>
          </button>
          <div style={css("height: 1px; background: #E6E8EC; margin: 4px 8px")}></div>
          <button type="button" style={css("display: flex; align-items: center; gap: 12px; width: 100%; height: 38px; padding: 0 12px; border-radius: 8px; text-align: left; font-size: 13px")}>
            <span className="ms" aria-hidden="true" style={css("font-size: 18px; color: #6B7280;")}>{"add"}</span>
            <span>{tt("在这个项目里新建流程")}</span>
          </button>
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
      <button type="button" data-bell="" title={tt("报警中心")} aria-label={tt("报警中心，0 条没确认")} style={css("position: absolute; right: 22px; bottom: 18px; display: flex; align-items: center; gap: 8px; z-index: 6")}>
        <span style={css("height: 30px; padding: 0 12px; border-radius: 99px; background: #fff; box-shadow: 0 0 0 1px var(--line); font-size: 12px; color: var(--muted); display: flex; align-items: center")}>{tt("没有报警")}</span>
        <span style={css("position: relative; width: 44px; height: 44px; border-radius: 50%; background: #fff; box-shadow: 0 0 0 1px var(--line); display: flex; align-items: center; justify-content: center")}>
          <span className="ms line" aria-hidden="true" style={css("font-size: 22px; color: var(--slate)")}>{"notifications"}</span>
        </span>
      </button>
    </div>
  );
}

export default function Board(props: any) {
  return <View {...demo(props)} />;
}
