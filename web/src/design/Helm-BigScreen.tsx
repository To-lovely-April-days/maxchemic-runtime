// @ts-nocheck
// 由 tools/dc2tsx.py 从设计稿画板「Helm-BigScreen.dc.html」生成，之后可手改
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
    <div style={css("position: relative; width: 1920px; height: 1080px; overflow: hidden; background: var(--bg); color: var(--text); font-family: Poppins, 'Noto Sans SC', system-ui, sans-serif; font-size: 13px; line-height: 1.45; font-variant-numeric: tabular-nums; display: flex; flex-direction: column")}>
      <header style={css("flex: none; display: flex; align-items: center; gap: 28px; height: 96px; padding: 0 36px; background: #fff; border-bottom: 1px solid var(--line)")}>
        <img src="/design/logo-htlab.svg" alt="HTLAB" style={css("height: 30px")} />
        <div>
          <div style={css("font-size: 14px; color: var(--muted)")}>{tt("工艺 · 新建项目_20261209")}</div>
          <div style={css("display: flex; align-items: baseline; gap: 14px")}>
            <span style={css("font-size: 30px; font-weight: 600")}>{tt("升温后连续反应")}</span>
            <span style={css("font-size: 20px; color: #1D9E75; font-weight: 600")}>{tt("运行中")}</span>
          </div>
        </div>
        <span style={css("flex: 1")}></span>
        <div style={css("width: 520px")}>
          <div style={css("display: flex; align-items: baseline; gap: 12px; font-size: 16px")}>
            <span style={css("font-weight: 600")}>{tt("第 8 步 · 读温度")}</span>
            <span style={css("color: var(--muted)")}>{tt("重复第 2 / 3 遍")}</span>
            <span style={css("flex: 1")}></span>
            <span style={css("font-family: Poppins, 'Noto Sans SC', sans-serif; font-variant-numeric: tabular-nums; letter-spacing: -0.02em; font-size: 22px; font-weight: 500")}>{"51%"}</span>
          </div>
          <div style={css("height: 8px; border-radius: 4px; background: var(--track); margin-top: 8px; overflow: hidden")}>
            <div style={css("width: 51%; height: 100%; background: var(--text); border-radius: 4px")}></div>
          </div>
          <div style={css("display: flex; gap: 18px; font-size: 14px; color: var(--muted); margin-top: 6px")}>
            <span>
              {tt("已运行")}{" "}
              <b className="mono" style={css("color: var(--text)")}>{"41 min"}</b>
            </span>
            <span>
              {tt("预计做完")}{" "}
              <b className="mono" style={css("color: var(--text)")}>{"15:22"}</b>
            </span>
            <span>{tt("14:02 开始")}</span>
          </div>
        </div>
        <span style={css("width: 1px; height: 52px; background: var(--line)")}></span>
        <div style={css("text-align: right")}>
          <div style={css("font-family: Poppins, 'Noto Sans SC', sans-serif; font-variant-numeric: tabular-nums; letter-spacing: -0.02em; font-size: 40px; font-weight: 500; line-height: 1")}>
            {"14:43"}
            <span style={css("font-size: 24px; color: var(--muted)")}>{":20"}</span>
          </div>
          <div style={css("font-size: 14px; color: var(--muted); margin-top: 4px")}>{tt("12月9日 周三 · 10/12 台在线")}</div>
        </div>
      </header>
      <main style={css("flex: 1 1 auto; min-height: 0; display: flex; flex-direction: column; gap: 16px; padding: 16px 16px 16px")}>
        <div style={css("display: flex; gap: 16px; min-height: 0")}>
          <section style={css("flex: none; position: relative; width: 1440px; height: 660px; overflow: hidden; background: #fff; border-radius: 22px")}>
            <div style={css("position: absolute; left: 0; top: 0; width: 1246px; height: 736px; transform-origin: 0 0; transform: translate(-10px, -185px) scale(1.22)")}>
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
            <div style={css("position: absolute; left: 24px; top: 20px; font-size: 18px; font-weight: 600")}>{tt("工艺画布")}</div>
            <div style={css("position: absolute; right: 24px; top: 22px; font-size: 14px; color: var(--muted)")}>{tt("画面更新 1 s 前 · 控制在现场工作站 · 张工")}</div>
          </section>
          <section className="card" style={css("flex: 1; min-width: 0; display: flex; flex-direction: column; padding: 22px 26px")}>
            <div style={css("display: flex; align-items: baseline; gap: 10px")}>
              <span style={css("font-size: 20px; font-weight: 600")}>{tt("需要注意")}</span>
              <span style={css("font-size: 15px; color: var(--muted)")}>{tt("2 条")}</span>
            </div>
            <div style={css("display: flex; gap: 14px; padding: 16px 0; border-bottom: 1px solid var(--line-soft)")}>
              <span className="blink" style={css("width: 12px; height: 12px; border-radius: 50%; background: #C42626; margin-top: 9px; flex: none")}></span>
              <div style={css("flex: 1; min-width: 0")}>
                <div style={css("font-size: 17px; font-weight: 600")}>{tt("碳化硅微反应器 · T1")}</div>
                <div style={css("display: flex; align-items: baseline; gap: 10px; margin-top: 2px")}>
                  <span style={css("font-family: Poppins, 'Noto Sans SC', sans-serif; font-variant-numeric: tabular-nums; letter-spacing: -0.02em; font-size: 34px; font-weight: 500; color: #C42626; line-height: 1.1")}>
                    {"82.4"}
                    <span style={css("font-size: 18px")}>{" ℃"}</span>
                  </span>
                  <span style={css("font-size: 15px; color: #C42626")}>{tt("超上限 80 · 1 min 12 s")}</span>
                </div>
              </div>
            </div>
            <div style={css("display: flex; gap: 14px; padding: 16px 0; border-bottom: 1px solid var(--line-soft)")}>
              <span className="" style={css("width: 12px; height: 12px; border-radius: 50%; background: #BA7517; margin-top: 9px; flex: none")}></span>
              <div style={css("flex: 1; min-width: 0")}>
                <div style={css("font-size: 17px; font-weight: 600")}>{tt("高压反应釜")}</div>
                <div style={css("display: flex; align-items: baseline; gap: 10px; margin-top: 2px")}>
                  <span style={css("font-family: Poppins, 'Noto Sans SC', sans-serif; font-variant-numeric: tabular-nums; letter-spacing: -0.02em; font-size: 34px; font-weight: 500; color: #BA7517; line-height: 1.1")}><span style={css("color: var(--faint)")}>{"—"}</span></span>
                  <span style={css("font-size: 15px; color: #BA7517")}>{tt("通讯中断 · 12 s")}</span>
                </div>
              </div>
            </div>
            <div style={css("display: flex; align-items: baseline; gap: 10px; margin-top: 22px")}>
              <span style={css("font-size: 18px; font-weight: 600")}>{tt("T1 · 最近 30 min")}</span>
            </div>
            <div style={css("margin-top: 10px")}>
              <svg width="380" height="300" viewBox="0 0 380 300" style={css("display: block")} aria-hidden="true">
                <defs>
                  <clippath id="bb"><rect x="0" y="99.3" width="380" height="300" /></clippath>
                  <clippath id="ba"><rect x="0" y="0" width="380" height="99.3" /></clippath>
                </defs>
                <line x1="40" y1="270.0" x2="372" y2="270.0" stroke="#EEF0F3" />
                <text x="32" y="275.0" textAnchor="end" fontSize="14" fill="#B4B9C2" fontFamily="JetBrains Mono, monospace">{"60"}</text>
                <line x1="40" y1="184.7" x2="372" y2="184.7" stroke="#EEF0F3" />
                <text x="32" y="189.7" textAnchor="end" fontSize="14" fill="#B4B9C2" fontFamily="JetBrains Mono, monospace">{"70"}</text>
                <line x1="40" y1="99.3" x2="372" y2="99.3" stroke="#EEF0F3" />
                <text x="32" y="104.3" textAnchor="end" fontSize="14" fill="#B4B9C2" fontFamily="JetBrains Mono, monospace">{"80"}</text>
                <line x1="40" y1="14.0" x2="372" y2="14.0" stroke="#EEF0F3" />
                <text x="32" y="19.0" textAnchor="end" fontSize="14" fill="#B4B9C2" fontFamily="JetBrains Mono, monospace">{"90"}</text>
                <line x1="40" y1="99.3" x2="372" y2="99.3" stroke="#C42626" strokeWidth="2" strokeDasharray="7 5" />
                <text x="44" y="91.3" fontSize="15" fill="#C42626" fontWeight="600">{tt("上限 80")}</text>
                <polyline points="40.0,184.7 42.8,183.4 45.6,182.2 48.4,181.0 51.2,179.9 53.9,178.7 56.7,177.6 59.5,176.6 62.3,175.6 65.1,174.6 67.9,173.7 70.7,172.9 73.5,172.1 76.3,171.4 79.1,170.7 81.8,170.1 84.6,169.6 87.4,169.2 90.2,168.8 93.0,168.6 95.8,168.3 98.6,168.2 101.4,168.1 104.2,168.1 107.0,168.2 109.7,168.3 112.5,168.5 115.3,168.8 118.1,169.1 120.9,169.4 123.7,169.8 126.5,170.2 129.3,170.7 132.1,171.2 134.9,171.7 137.6,172.3 140.4,172.8 143.2,173.4 146.0,173.9 148.8,174.5 151.6,175.0 154.4,175.5 157.2,176.0 160.0,176.5 162.8,177.0 165.5,177.4 168.3,177.7 171.1,178.0 173.9,178.3 176.7,178.5 179.5,178.6 182.3,178.7 185.1,178.7 187.9,178.6 190.7,178.5 193.4,178.2 196.2,177.9 199.0,177.6 201.8,177.1 204.6,176.6 207.4,175.9 210.2,175.2 213.0,174.5 215.8,173.6 218.6,172.7 221.3,171.7 224.1,170.6 226.9,169.4 229.7,168.2 232.5,166.9 235.3,165.6 238.1,164.1 240.9,162.7 243.7,161.2 246.5,159.6 249.2,158.0 252.0,156.4 254.8,154.7 257.6,153.0 260.4,151.2 263.2,149.5 266.0,147.7 268.8,146.0 271.6,144.2 274.4,142.4 277.1,140.6 279.9,138.8 282.7,137.0 285.5,135.3 288.3,133.5 291.1,131.8 293.9,130.1 296.7,128.4 299.5,126.7 302.3,125.1 305.0,123.5 307.8,121.9 310.6,120.3 313.4,118.8 316.2,117.3 319.0,115.9 321.8,114.4 324.6,113.0 327.4,111.7 330.2,110.3 332.9,109.0 335.7,107.8 338.5,106.5 341.3,105.3 344.1,104.0 346.9,102.8 349.7,100.9 352.5,97.5 355.3,94.1 358.1,90.7 360.8,87.3 363.6,83.9 366.4,80.5 369.2,77.0 372.0,73.6" fill="none" stroke="#16181D" strokeWidth="3" strokeLinejoin="round" clipPath="url(#bb)" />
                <polyline points="40.0,184.7 42.8,183.4 45.6,182.2 48.4,181.0 51.2,179.9 53.9,178.7 56.7,177.6 59.5,176.6 62.3,175.6 65.1,174.6 67.9,173.7 70.7,172.9 73.5,172.1 76.3,171.4 79.1,170.7 81.8,170.1 84.6,169.6 87.4,169.2 90.2,168.8 93.0,168.6 95.8,168.3 98.6,168.2 101.4,168.1 104.2,168.1 107.0,168.2 109.7,168.3 112.5,168.5 115.3,168.8 118.1,169.1 120.9,169.4 123.7,169.8 126.5,170.2 129.3,170.7 132.1,171.2 134.9,171.7 137.6,172.3 140.4,172.8 143.2,173.4 146.0,173.9 148.8,174.5 151.6,175.0 154.4,175.5 157.2,176.0 160.0,176.5 162.8,177.0 165.5,177.4 168.3,177.7 171.1,178.0 173.9,178.3 176.7,178.5 179.5,178.6 182.3,178.7 185.1,178.7 187.9,178.6 190.7,178.5 193.4,178.2 196.2,177.9 199.0,177.6 201.8,177.1 204.6,176.6 207.4,175.9 210.2,175.2 213.0,174.5 215.8,173.6 218.6,172.7 221.3,171.7 224.1,170.6 226.9,169.4 229.7,168.2 232.5,166.9 235.3,165.6 238.1,164.1 240.9,162.7 243.7,161.2 246.5,159.6 249.2,158.0 252.0,156.4 254.8,154.7 257.6,153.0 260.4,151.2 263.2,149.5 266.0,147.7 268.8,146.0 271.6,144.2 274.4,142.4 277.1,140.6 279.9,138.8 282.7,137.0 285.5,135.3 288.3,133.5 291.1,131.8 293.9,130.1 296.7,128.4 299.5,126.7 302.3,125.1 305.0,123.5 307.8,121.9 310.6,120.3 313.4,118.8 316.2,117.3 319.0,115.9 321.8,114.4 324.6,113.0 327.4,111.7 330.2,110.3 332.9,109.0 335.7,107.8 338.5,106.5 341.3,105.3 344.1,104.0 346.9,102.8 349.7,100.9 352.5,97.5 355.3,94.1 358.1,90.7 360.8,87.3 363.6,83.9 366.4,80.5 369.2,77.0 372.0,73.6" fill="none" stroke="#C42626" strokeWidth="3" strokeLinejoin="round" clipPath="url(#ba)" />
                <line x1="372.0" y1="14" x2="372.0" y2="270" stroke="#16181D" strokeWidth="1.5" />
                <circle cx="372.0" cy="73.6" r="6" fill="#C42626" stroke="#fff" strokeWidth="2.5" />
                <text x="40.0" y="294" textAnchor="start" fontSize="14" fill="#B4B9C2" fontFamily="JetBrains Mono, monospace">{"14:13"}</text>
                <text x="206.0" y="294" textAnchor="middle" fontSize="14" fill="#B4B9C2" fontFamily="JetBrains Mono, monospace">{"14:28"}</text>
                <text x="372.0" y="294" textAnchor="end" fontSize="14" fill="#B4B9C2" fontFamily="JetBrains Mono, monospace">{"14:43"}</text>
              </svg>
            </div>
            <span style={css("flex: 1")}></span>
            <div style={css("font-size: 14px; color: var(--faint)")}>{tt("大屏只显示，不能操作 · 去现场工作站处理")}</div>
          </section>
        </div>
        <section className="card" style={css("flex: none; display: flex; align-items: center; gap: 24px; padding: 14px 26px")}>
          <div style={css("flex: none; width: 150px")}>
            <div style={css("font-size: 20px; font-weight: 600")}>{tt("流程")}</div>
            <div style={css("font-size: 14px; color: var(--muted); margin-top: 2px")}>{tt("做完 6 步 · 还剩 5 步")}</div>
          </div>
          <div style={css("flex: 1; height: 213px; position: relative")}>
            <div style={css("position: absolute; left: 0; top: 0; width: 1052px; height: 150px; transform-origin: 0 0; transform: scale(1.42)")}>
              <svg width="1052" height="150" style={css("position: absolute; left: 0; top: 0")} aria-hidden="true">
                <defs>
                  <marker id="ahk" viewBox="0 0 8 8" refx="7" refy="4" markerwidth="6" markerheight="6" orient="auto"><path d="M0 0 L8 4 L0 8 Z" fill="#16181D" /></marker>
                </defs>
                <rect x="556.0" y="4" width="336.0" height="112" rx="14" fill="none" stroke="#16181D" strokeWidth="1.2" strokeDasharray="5 4" />
                <path d="M878.0 116 L878.0 130 L519.0 130 L519.0 84" fill="none" stroke="#16181D" strokeWidth="1.2" strokeDasharray="4 4" markerEnd="url(#ahk)" />
                <line x1="63.0" y1="42" x2="101.0" y2="42" stroke="#16181D" strokeWidth="1.6" />
                <line x1="145.0" y1="42" x2="183.0" y2="42" stroke="#16181D" strokeWidth="1.6" />
                <line x1="227.0" y1="42" x2="256" y2="42" stroke="#16181D" strokeWidth="1.6" />
                <path d="M256 42 L256 18 L260 18" fill="none" stroke="#16181D" strokeWidth="1.6" />
                <path d="M256 42 L256 102 L260 102" fill="none" stroke="#16181D" strokeWidth="1.6" />
                <path d="M396 18 L407.0 18 L407.0 102 L376 102" fill="none" stroke="#16181D" strokeWidth="1.6" />
                <line x1="407.0" y1="42" x2="415.0" y2="42" stroke="#16181D" strokeWidth="1.6" />
                <line x1="459.0" y1="42" x2="497.0" y2="42" stroke="#16181D" strokeWidth="1.6" />
                <line x1="541.0" y1="42" x2="579.0" y2="42" stroke="#D5D9DF" strokeWidth="1.6" strokeDasharray="4 4" />
                <line x1="623.0" y1="42" x2="661.0" y2="42" stroke="#D5D9DF" strokeWidth="1.6" strokeDasharray="4 4" />
                <line x1="705.0" y1="42" x2="743.0" y2="42" stroke="#D5D9DF" strokeWidth="1.6" strokeDasharray="4 4" />
                <line x1="787.0" y1="42" x2="825.0" y2="42" stroke="#D5D9DF" strokeWidth="1.6" strokeDasharray="4 4" />
                <line x1="869.0" y1="42" x2="907.0" y2="42" stroke="#D5D9DF" strokeWidth="1.6" strokeDasharray="4 4" />
                <line x1="951.0" y1="42" x2="989.0" y2="42" stroke="#D5D9DF" strokeWidth="1.6" strokeDasharray="4 4" />
              </svg>
              <div style={css("position: absolute; left: -19.0px; top: 22px; width: 120px; display: flex; flex-direction: column; align-items: center; text-align: center")}>
                <span style={css("position: relative; display: inline-flex; flex: none")}>
                  <span style={css("width: 40px; height: 40px; border-radius: 50%; background: #16181D; box-shadow: none; display: inline-flex; align-items: center; justify-content: center")}>
                    <span className="ms" aria-hidden="true" style={css("font-size: 20.0px; color: #fff;")}>{"play_arrow"}</span>
                  </span>
                  <span style={css("position: absolute; right: -3px; bottom: -3px; width: 16px; height: 16px; border-radius: 50%; background: #1D9E75; box-shadow: 0 0 0 2px #fff; display: inline-flex; align-items: center; justify-content: center")}>
                    <span className="ms" aria-hidden="true" style={css("font-size: 12px; color: #fff;")}>{"check"}</span>
                  </span>
                </span>
                <div style={css("font-size: 12.5px; font-weight: 600; color: var(--text); margin-top: 8px; white-space: nowrap")}>{tt("开始")}</div>
                <div className="mono" style={css("font-size: 11px; color: #6B7280; white-space: nowrap; margin-top: 1px")}>{"14:02"}</div>
              </div>
              <div style={css("position: absolute; left: 63.0px; top: 22px; width: 120px; display: flex; flex-direction: column; align-items: center; text-align: center")}>
                <span style={css("position: relative; display: inline-flex; flex: none")}>
                  <span style={css("width: 40px; height: 40px; border-radius: 50%; background: #fff; box-shadow: inset 0 0 0 1.5px #DADDE3; display: inline-flex; align-items: center; justify-content: center")}>
                    <span className="ms" aria-hidden="true" style={css("font-size: 20.0px; color: #16181D;")}>{"speed"}</span>
                  </span>
                  <span style={css("position: absolute; right: -3px; bottom: -3px; width: 16px; height: 16px; border-radius: 50%; background: #1D9E75; box-shadow: 0 0 0 2px #fff; display: inline-flex; align-items: center; justify-content: center")}>
                    <span className="ms" aria-hidden="true" style={css("font-size: 12px; color: #fff;")}>{"check"}</span>
                  </span>
                </span>
                <div style={css("font-size: 12.5px; font-weight: 600; color: var(--text); margin-top: 8px; white-space: nowrap")}>{tt("设流速")}</div>
                <div className="mono" style={css("font-size: 11px; color: #6B7280; white-space: nowrap; margin-top: 1px")}>{"2.000 mL/min"}</div>
              </div>
              <div style={css("position: absolute; left: 145.0px; top: 22px; width: 120px; display: flex; flex-direction: column; align-items: center; text-align: center")}>
                <span style={css("position: relative; display: inline-flex; flex: none")}>
                  <span style={css("width: 40px; height: 40px; border-radius: 50%; background: #16181D; box-shadow: none; display: inline-flex; align-items: center; justify-content: center")}>
                    <span className="ms" aria-hidden="true" style={css("font-size: 20.0px; color: #fff;")}>{"call_split"}</span>
                  </span>
                  <span style={css("position: absolute; right: -3px; bottom: -3px; width: 16px; height: 16px; border-radius: 50%; background: #1D9E75; box-shadow: 0 0 0 2px #fff; display: inline-flex; align-items: center; justify-content: center")}>
                    <span className="ms" aria-hidden="true" style={css("font-size: 12px; color: #fff;")}>{"check"}</span>
                  </span>
                </span>
                <div style={css("font-size: 12.5px; font-weight: 600; color: var(--text); margin-top: 8px; white-space: nowrap")}>{tt("两路同时")}</div>
                <div className="mono" style={css("font-size: 11px; color: #6B7280; white-space: nowrap; margin-top: 1px")}>{"14:02"}</div>
              </div>
              <div style={css("position: absolute; left: 262px; top: 0px; display: flex; align-items: center; gap: 8px")}>
                <span style={css("position: relative; display: inline-flex; flex: none")}>
                  <span style={css("width: 36px; height: 36px; border-radius: 50%; background: #fff; box-shadow: inset 0 0 0 1.5px #DADDE3; display: inline-flex; align-items: center; justify-content: center")}>
                    <span className="ms" aria-hidden="true" style={css("font-size: 18.0px; color: #16181D;")}>{"device_thermostat"}</span>
                  </span>
                  <span style={css("position: absolute; right: -3px; bottom: -3px; width: 16px; height: 16px; border-radius: 50%; background: #1D9E75; box-shadow: 0 0 0 2px #fff; display: inline-flex; align-items: center; justify-content: center")}>
                    <span className="ms" aria-hidden="true" style={css("font-size: 12px; color: #fff;")}>{"check"}</span>
                  </span>
                </span>
                <div>
                  <div style={css("font-size: 12.5px; font-weight: 600; color: var(--text); white-space: nowrap")}>{tt("升温到 320 ℃")}</div>
                  <div className="mono" style={css("font-size: 11px; color: #6B7280; white-space: nowrap")}>{tt("用了 22 min")}</div>
                </div>
              </div>
              <div style={css("position: absolute; left: 262px; top: 84px; display: flex; align-items: center; gap: 8px")}>
                <span style={css("position: relative; display: inline-flex; flex: none")}>
                  <span style={css("width: 36px; height: 36px; border-radius: 50%; background: #fff; box-shadow: inset 0 0 0 1.5px #DADDE3; display: inline-flex; align-items: center; justify-content: center")}>
                    <span className="ms" aria-hidden="true" style={css("font-size: 18.0px; color: #16181D;")}>{"tune"}</span>
                  </span>
                  <span style={css("position: absolute; right: -3px; bottom: -3px; width: 16px; height: 16px; border-radius: 50%; background: #1D9E75; box-shadow: 0 0 0 2px #fff; display: inline-flex; align-items: center; justify-content: center")}>
                    <span className="ms" aria-hidden="true" style={css("font-size: 12px; color: #fff;")}>{"check"}</span>
                  </span>
                </span>
                <div>
                  <div style={css("font-size: 12.5px; font-weight: 600; color: var(--text); white-space: nowrap")}>{tt("设背压")}</div>
                  <div className="mono" style={css("font-size: 11px; color: #6B7280; white-space: nowrap")}>{"3.00 Bar"}</div>
                </div>
              </div>
              <div style={css("position: absolute; left: 377.0px; top: 22px; width: 120px; display: flex; flex-direction: column; align-items: center; text-align: center")}>
                <span style={css("position: relative; display: inline-flex; flex: none")}>
                  <span style={css("width: 40px; height: 40px; border-radius: 10px; background: #4B5160; box-shadow: none; display: inline-flex; align-items: center; justify-content: center")}>
                    <span className="ms" aria-hidden="true" style={css("font-size: 20.0px; color: #fff;")}>{"timer"}</span>
                  </span>
                  <span style={css("position: absolute; right: -3px; bottom: -3px; width: 16px; height: 16px; border-radius: 50%; background: #1D9E75; box-shadow: 0 0 0 2px #fff; display: inline-flex; align-items: center; justify-content: center")}>
                    <span className="ms" aria-hidden="true" style={css("font-size: 12px; color: #fff;")}>{"check"}</span>
                  </span>
                </span>
                <div style={css("font-size: 12.5px; font-weight: 600; color: var(--text); margin-top: 8px; white-space: nowrap")}>{tt("等待")}</div>
                <div className="mono" style={css("font-size: 11px; color: #6B7280; white-space: nowrap; margin-top: 1px")}>{"10 min"}</div>
              </div>
              <div style={css("position: absolute; left: 459.0px; top: 22px; width: 120px; display: flex; flex-direction: column; align-items: center; text-align: center")}>
                <span style={css("position: relative; display: inline-flex; flex: none")}>
                  <span style={css("width: 40px; height: 40px; border-radius: 50%; background: #16181D; box-shadow: none; display: inline-flex; align-items: center; justify-content: center")}>
                    <span className="ms" aria-hidden="true" style={css("font-size: 20.0px; color: #fff;")}>{"repeat"}</span>
                  </span>
                </span>
                <div style={css("font-size: 12.5px; font-weight: 600; color: var(--text); margin-top: 8px; white-space: nowrap")}>{tt("重复 3 次")}</div>
                <div className="mono" style={css("font-size: 11px; color: #6B7280; white-space: nowrap; margin-top: 1px")}>{tt("第 2 遍")}</div>
              </div>
              <div style={css("position: absolute; left: 541.0px; top: 22px; width: 120px; display: flex; flex-direction: column; align-items: center; text-align: center")}>
                <span style={css("position: relative; display: inline-flex; flex: none")}>
                  <span className="runhalo" style={css("width: 40px; height: 40px; border-radius: 50%; background: #fff; box-shadow: inset 0 0 0 2px #1D9E75, 0 0 0 5px rgba(29,158,117,.18); display: inline-flex; align-items: center; justify-content: center")}>
                    <span className="ms" aria-hidden="true" style={css("font-size: 20.0px; color: #16181D;")}>{"thermostat"}</span>
                  </span>
                </span>
                <div style={css("font-size: 12.5px; font-weight: 600; color: var(--text); margin-top: 8px; white-space: nowrap")}>{tt("读温度")}</div>
                <div className="mono" style={css("font-size: 11px; color: #1D9E75; white-space: nowrap; margin-top: 1px")}>{tt("已 18 s")}</div>
              </div>
              <div style={css("position: absolute; left: 623.0px; top: 22px; width: 120px; display: flex; flex-direction: column; align-items: center; text-align: center")}>
                <span style={css("position: relative; display: inline-flex; flex: none")}>
                  <span style={css("width: 40px; height: 40px; display: inline-flex; align-items: center; justify-content: center")}>
                    <span style={css("width: 29px; height: 29px; background: #C9CDD3; border-radius: 6px; transform: rotate(45deg); display: inline-flex; align-items: center; justify-content: center")}>
                      <span style={css("transform: rotate(-45deg); display: inline-flex")}>
                        <span className="ms" aria-hidden="true" style={css("font-size: 16.8px; color: #fff;")}>{"question_mark"}</span>
                      </span>
                    </span>
                  </span>
                </span>
                <div style={css("font-size: 12.5px; font-weight: 600; color: var(--muted); margin-top: 8px; white-space: nowrap")}>{tt("如果 T1 > 80 ℃")}</div>
                <div className="mono" style={css("font-size: 11px; color: #9AA1AC; white-space: nowrap; margin-top: 1px")}>{tt("上一遍走了「是」")}</div>
              </div>
              <div style={css("position: absolute; left: 705.0px; top: 22px; width: 120px; display: flex; flex-direction: column; align-items: center; text-align: center")}>
                <span style={css("position: relative; display: inline-flex; flex: none")}>
                  <span style={css("width: 40px; height: 40px; border-radius: 50%; background: #fff; box-shadow: inset 0 0 0 1.5px #E2E4E9; display: inline-flex; align-items: center; justify-content: center")}>
                    <span className="ms" aria-hidden="true" style={css("font-size: 20.0px; color: #C9CDD3;")}>{"speed"}</span>
                  </span>
                </span>
                <div style={css("font-size: 12.5px; font-weight: 600; color: var(--muted); margin-top: 8px; white-space: nowrap")}>{tt("流速减 0.2")}</div>
                <div className="mono" style={css("font-size: 11px; color: #9AA1AC; white-space: nowrap; margin-top: 1px")}>{tt("现在 1.800")}</div>
              </div>
              <div style={css("position: absolute; left: 787.0px; top: 22px; width: 120px; display: flex; flex-direction: column; align-items: center; text-align: center")}>
                <span style={css("position: relative; display: inline-flex; flex: none")}>
                  <span style={css("width: 40px; height: 40px; border-radius: 10px; background: #C9CDD3; box-shadow: none; display: inline-flex; align-items: center; justify-content: center")}>
                    <span className="ms" aria-hidden="true" style={css("font-size: 20.0px; color: #fff;")}>{"edit_note"}</span>
                  </span>
                </span>
                <div style={css("font-size: 12.5px; font-weight: 600; color: var(--muted); margin-top: 8px; white-space: nowrap")}>{tt("记一笔")}</div>
                <div className="mono" style={css("font-size: 11px; color: #9AA1AC; white-space: nowrap; margin-top: 1px")}>{tt("已记 1 条")}</div>
              </div>
              <div style={css("position: absolute; left: 869.0px; top: 22px; width: 120px; display: flex; flex-direction: column; align-items: center; text-align: center")}>
                <span style={css("position: relative; display: inline-flex; flex: none")}>
                  <span style={css("width: 40px; height: 40px; border-radius: 10px; background: #C9CDD3; box-shadow: none; display: inline-flex; align-items: center; justify-content: center")}>
                    <span className="ms" aria-hidden="true" style={css("font-size: 20.0px; color: #fff;")}>{"notifications"}</span>
                  </span>
                </span>
                <div style={css("font-size: 12.5px; font-weight: 600; color: var(--muted); margin-top: 8px; white-space: nowrap")}>{tt("发通知")}</div>
                <div className="mono" style={css("font-size: 11px; color: #9AA1AC; white-space: nowrap; margin-top: 1px")}>{tt("约 15:22")}</div>
              </div>
              <div style={css("position: absolute; left: 951.0px; top: 22px; width: 120px; display: flex; flex-direction: column; align-items: center; text-align: center")}>
                <span style={css("position: relative; display: inline-flex; flex: none")}>
                  <span style={css("width: 40px; height: 40px; border-radius: 50%; background: #C9CDD3; box-shadow: none; display: inline-flex; align-items: center; justify-content: center")}>
                    <span className="ms" aria-hidden="true" style={css("font-size: 20.0px; color: #fff;")}>{"flag"}</span>
                  </span>
                </span>
                <div style={css("font-size: 12.5px; font-weight: 600; color: var(--muted); margin-top: 8px; white-space: nowrap")}>{tt("结束")}</div>
                <div className="mono" style={css("font-size: 11px; color: #9AA1AC; white-space: nowrap; margin-top: 1px")}></div>
              </div>
              <div style={css("position: absolute; left: 742.0px; top: 123px; background: #fff; padding: 0 6px; display: flex; align-items: center; gap: 6px; font-size: 11px; font-weight: 600")}>
                {tt("重复 · 第 2 / 3 遍")}
                <span style={css("width: 7px; height: 7px; border-radius: 50%; background: #16181D")}></span>
                <span style={css("width: 7px; height: 7px; border-radius: 50%; background: #1D9E75")}></span>
                <span style={css("width: 7px; height: 7px; border-radius: 50%; background: #C9CDD3")}></span>
              </div>
            </div>
          </div>
        </section>
      </main>
    </div>
  );
}

export default function Board(props: any) {
  return <View {...demo(props)} />;
}
