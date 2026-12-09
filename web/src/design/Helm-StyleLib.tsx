// @ts-nocheck
// 由 tools/dc2tsx.py 从设计稿画板「Helm-StyleLib.dc.html」生成，之后可手改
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
      <div style={css("padding: 28px 32px 32px; display: flex; flex-direction: column; gap: 18px; height: 100%")}>
        <div>
          <div style={css("font-size: 20px; font-weight: 600")}>{tt("读数排法 · 8 种，在属性框里选")}</div>
          <div style={css("font-size: 12.5px; color: var(--muted); margin-top: 2px")}>{tt("同一台设备、同一组数 · 每台设备可以选不同的排法 · 都只靠字号、灰度和对齐，不加框")}</div>
        </div>
        <div style={css("flex: 1; display: grid; grid-template-columns: repeat(4, 1fr); grid-template-rows: 1fr 1fr; gap: 14px")}>
          <div style={css("background: #fff; border-radius: 18px; display: flex; flex-direction: column; overflow: hidden")}>
            <div style={css("display: flex; align-items: center; gap: 10px; padding: 14px 16px 0")}>
              <span style={css("display: inline-flex; width: 56px; height: 40px; border-radius: 8px; background: #fff; box-shadow: inset 0 0 0 1px var(--line);")}>
                <svg width="56" height="40" viewBox="0 0 56 40" aria-hidden="true">
                  <rect x="18" y="3" width="20" height="14" rx="3" fill="#D5D8DE" />
                  <rect x="17" y="20" width="16" height="5" rx="1.5" fill="#9AA1AC" />
                  <rect x="10" y="28" width="7" height="2.4" rx="1.5" fill="#C9CDD3" />
                  <rect x="19" y="28" width="7" height="2.4" rx="1.5" fill="#C9CDD3" />
                  <rect x="28" y="28" width="7" height="2.4" rx="1.5" fill="#C9CDD3" />
                  <rect x="37" y="28" width="7" height="2.4" rx="1.5" fill="#C9CDD3" />
                  <rect x="10" y="33" width="7" height="2.4" rx="1.5" fill="#C9CDD3" />
                  <rect x="19" y="33" width="7" height="2.4" rx="1.5" fill="#C9CDD3" />
                  <rect x="28" y="33" width="7" height="2.4" rx="1.5" fill="#C9CDD3" />
                </svg>
              </span>
              <div>
                <div style={css("font-size: 14px; font-weight: 600")}>
                  <span className="mono" style={css("font-size: 12px; margin-right: 6px")}>{"1"}</span>
                  {tt("主读数 + 网格")}
                </div>
                <div style={css("font-size: 11.5px; color: var(--muted)")}>{tt("一个放大，其余小字成网格")}</div>
              </div>
            </div>
            <div style={css("flex: 1; display: flex; align-items: center; justify-content: center; padding: 8px")}>
              <div style={css("display: inline-flex; flex-direction: column; align-items: center")}>
                <img src="/design/sic-reactor.png" alt="" style={css("width: 130px; height: 108px; object-fit: contain; display: block")} />
                <div style={css("margin-top: 6px")}>
                  <div style={css("display: flex; align-items: center; gap: 6px; font-size: 11.5px; color: #8A909B; white-space: nowrap")}>
                    <span style={css("width: 6px; height: 6px; border-radius: 50%; background: #C42626")}></span>
                    {tt("碳化硅微反应器")}
                  </div>
                </div>
                <div style={css("margin-top: 6px")}>
                  <div>
                    <div style={css("font-size: 10px; color: #C42626; white-space: nowrap")}>{tt("T1 · 超上限 80")}</div>
                    <span style={css("font-family: Poppins, 'Noto Sans SC', sans-serif; font-variant-numeric: tabular-nums; letter-spacing: -0.02em; font-size: 28px; font-weight: 500; line-height: 1; color: #C42626")}>{"82.4"}</span>
                    <span style={css("font-size: 10px; color: #C42626; margin-left: 2px")}>{"℃"}</span>
                  </div>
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
                      <span style={css("font-size: 9.5px; color: #B4B9C2")}>{tt("开度")}</span>
                      <span style={css("font-family: Poppins, 'Noto Sans SC', sans-serif; font-variant-numeric: tabular-nums; letter-spacing: -0.02em; font-size: 12px; font-weight: 500; color: #16181D")}>{"62"}</span>
                    </div>
                  </div>
                </div>
              </div>
            </div>
          </div>
          <div style={css("background: #fff; border-radius: 18px; display: flex; flex-direction: column; overflow: hidden")}>
            <div style={css("display: flex; align-items: center; gap: 10px; padding: 14px 16px 0")}>
              <span style={css("display: inline-flex; width: 56px; height: 40px; border-radius: 8px; background: #fff; box-shadow: inset 0 0 0 1px var(--line);")}>
                <svg width="56" height="40" viewBox="0 0 56 40" aria-hidden="true">
                  <rect x="18" y="3" width="20" height="14" rx="3" fill="#D5D8DE" />
                  <rect x="19" y="21" width="18" height="5.5" rx="1.5" fill="#9AA1AC" />
                  <rect x="9" y="31" width="38" height="2.4" rx="1.5" fill="#C9CDD3" />
                </svg>
              </span>
              <div>
                <div style={css("font-size: 14px; font-weight: 600")}>
                  <span className="mono" style={css("font-size: 12px; margin-right: 6px")}>{"2"}</span>
                  {tt("主读数 + 一行")}
                </div>
                <div style={css("font-size: 11.5px; color: var(--muted)")}>{tt("一个放大，其余挤成一行")}</div>
              </div>
            </div>
            <div style={css("flex: 1; display: flex; align-items: center; justify-content: center; padding: 8px")}>
              <div style={css("display: inline-flex; flex-direction: column; align-items: center")}>
                <img src="/design/sic-reactor.png" alt="" style={css("width: 130px; height: 108px; object-fit: contain; display: block")} />
                <div style={css("margin-top: 6px")}>
                  <div style={css("display: flex; align-items: center; gap: 6px; font-size: 11.5px; color: #8A909B; white-space: nowrap")}>
                    <span style={css("width: 6px; height: 6px; border-radius: 50%; background: #C42626")}></span>
                    {tt("碳化硅微反应器")}
                  </div>
                </div>
                <div style={css("margin-top: 6px")}>
                  <div style={css("text-align: center")}>
                    <div style={css("font-size: 10px; color: #C42626; white-space: nowrap")}>{tt("T1 · 超上限 80")}</div>
                    <span style={css("font-family: Poppins, 'Noto Sans SC', sans-serif; font-variant-numeric: tabular-nums; letter-spacing: -0.02em; font-size: 28px; font-weight: 500; line-height: 1; color: #C42626")}>{"82.4"}</span>
                    <span style={css("font-size: 10px; color: #C42626; margin-left: 2px")}>{"℃"}</span>
                    <div style={css("font-size: 11.5px; margin-top: 6px; white-space: nowrap")}>
                      <span style={css("color: #BA7517")}>{"T2"}</span>
                      {" "}
                      <span style={css("font-family: Poppins, 'Noto Sans SC', sans-serif; font-variant-numeric: tabular-nums; letter-spacing: -0.02em; color: #BA7517")}>{"74.6"}</span>
                      {" · "}
                      <span style={css("color: #B4B9C2")}>{"T3"}</span>
                      {" "}
                      <span style={css("font-family: Poppins, 'Noto Sans SC', sans-serif; font-variant-numeric: tabular-nums; letter-spacing: -0.02em; color: #16181D")}>{"45.2"}</span>
                      {" · "}
                      <span style={css("color: #B4B9C2")}>{"T4"}</span>
                      {" "}
                      <span style={css("font-family: Poppins, 'Noto Sans SC', sans-serif; font-variant-numeric: tabular-nums; letter-spacing: -0.02em; color: #16181D")}>{"41.0"}</span>
                      {" · "}
                      <span style={css("color: #B4B9C2")}>{"T5"}</span>
                      {" "}
                      <span style={css("font-family: Poppins, 'Noto Sans SC', sans-serif; font-variant-numeric: tabular-nums; letter-spacing: -0.02em; color: #16181D")}>{"38.6"}</span>
                      {" "}
                      <span style={css("color: #B4B9C2")}>{"+3"}</span>
                    </div>
                  </div>
                </div>
              </div>
            </div>
          </div>
          <div style={css("background: #fff; border-radius: 18px; display: flex; flex-direction: column; overflow: hidden")}>
            <div style={css("display: flex; align-items: center; gap: 10px; padding: 14px 16px 0")}>
              <span style={css("display: inline-flex; width: 56px; height: 40px; border-radius: 8px; background: #fff; box-shadow: inset 0 0 0 1px var(--line);")}>
                <svg width="56" height="40" viewBox="0 0 56 40" aria-hidden="true">
                  <rect x="18" y="3" width="20" height="14" rx="3" fill="#D5D8DE" />
                  <rect x="17" y="22" width="22" height="7" rx="1.5" fill="#9AA1AC" />
                </svg>
              </span>
              <div>
                <div style={css("font-size: 14px; font-weight: 600")}>
                  <span className="mono" style={css("font-size: 12px; margin-right: 6px")}>{"3"}</span>
                  {tt("只有主读数")}
                </div>
                <div style={css("font-size: 11.5px; color: var(--muted)")}>{tt("最干净，其余点开再看")}</div>
              </div>
            </div>
            <div style={css("flex: 1; display: flex; align-items: center; justify-content: center; padding: 8px")}>
              <div style={css("display: inline-flex; flex-direction: column; align-items: center")}>
                <img src="/design/sic-reactor.png" alt="" style={css("width: 130px; height: 108px; object-fit: contain; display: block")} />
                <div style={css("margin-top: 6px")}>
                  <div style={css("display: flex; align-items: center; gap: 6px; font-size: 11.5px; color: #8A909B; white-space: nowrap")}>
                    <span style={css("width: 6px; height: 6px; border-radius: 50%; background: #C42626")}></span>
                    {tt("碳化硅微反应器")}
                  </div>
                </div>
                <div style={css("margin-top: 6px")}>
                  <div style={css("text-align: center")}>
                    <div style={css("font-size: 10px; color: #C42626; white-space: nowrap")}>{tt("T1 · 超上限 80")}</div>
                    <span style={css("font-family: Poppins, 'Noto Sans SC', sans-serif; font-variant-numeric: tabular-nums; letter-spacing: -0.02em; font-size: 32px; font-weight: 500; line-height: 1; color: #C42626")}>{"82.4"}</span>
                    <span style={css("font-size: 10px; color: #C42626; margin-left: 2px")}>{"℃"}</span>
                  </div>
                </div>
              </div>
            </div>
          </div>
          <div style={css("background: #fff; border-radius: 18px; display: flex; flex-direction: column; overflow: hidden")}>
            <div style={css("display: flex; align-items: center; gap: 10px; padding: 14px 16px 0")}>
              <span style={css("display: inline-flex; width: 56px; height: 40px; border-radius: 8px; background: #fff; box-shadow: inset 0 0 0 1px var(--line);")}>
                <svg width="56" height="40" viewBox="0 0 56 40" aria-hidden="true">
                  <rect x="18" y="3" width="20" height="14" rx="3" fill="#D5D8DE" />
                  <rect x="8" y="22" width="11" height="4.5" rx="1.5" fill="#9AA1AC" />
                  <rect x="22" y="22" width="11" height="4.5" rx="1.5" fill="#9AA1AC" />
                  <rect x="36" y="22" width="11" height="4.5" rx="1.5" fill="#9AA1AC" />
                  <rect x="20" y="31" width="16" height="2" rx="1.5" fill="#C9CDD3" />
                </svg>
              </span>
              <div>
                <div style={css("font-size: 14px; font-weight: 600")}>
                  <span className="mono" style={css("font-size: 12px; margin-right: 6px")}>{"4"}</span>
                  {tt("一排关键数")}
                </div>
                <div style={css("font-size: 11.5px; color: var(--muted)")}>{tt("三个中号数横排")}</div>
              </div>
            </div>
            <div style={css("flex: 1; display: flex; align-items: center; justify-content: center; padding: 8px")}>
              <div style={css("display: inline-flex; flex-direction: column; align-items: center")}>
                <img src="/design/sic-reactor.png" alt="" style={css("width: 130px; height: 108px; object-fit: contain; display: block")} />
                <div style={css("margin-top: 6px")}>
                  <div style={css("display: flex; align-items: center; gap: 6px; font-size: 11.5px; color: #8A909B; white-space: nowrap")}>
                    <span style={css("width: 6px; height: 6px; border-radius: 50%; background: #C42626")}></span>
                    {tt("碳化硅微反应器")}
                  </div>
                </div>
                <div style={css("margin-top: 6px")}>
                  <div style={css("display: flex; gap: 20px")}>
                    <div style={css("text-align: center")}>
                      <span style={css("font-family: Poppins, 'Noto Sans SC', sans-serif; font-variant-numeric: tabular-nums; letter-spacing: -0.02em; font-size: 20px; font-weight: 500; line-height: 1; color: #C42626")}>{"82.4"}</span>
                      <span style={css("font-size: 10px; color: #C42626; margin-left: 2px")}>{"℃"}</span>
                      <div style={css("font-size: 10px; color: #C42626; white-space: nowrap")}>{"T1"}</div>
                    </div>
                    <div style={css("text-align: center")}>
                      <span style={css("font-family: Poppins, 'Noto Sans SC', sans-serif; font-variant-numeric: tabular-nums; letter-spacing: -0.02em; font-size: 20px; font-weight: 500; line-height: 1; color: #BA7517")}>{"74.6"}</span>
                      <span style={css("font-size: 10px; color: #BA7517; margin-left: 2px")}>{"℃"}</span>
                      <div style={css("font-size: 10px; color: #BA7517; white-space: nowrap")}>{"T2"}</div>
                    </div>
                    <div style={css("text-align: center")}>
                      <span style={css("font-family: Poppins, 'Noto Sans SC', sans-serif; font-variant-numeric: tabular-nums; letter-spacing: -0.02em; font-size: 20px; font-weight: 500; line-height: 1; color: #16181D")}>{"3.12"}</span>
                      <span style={css("font-size: 10px; color: #8A909B; margin-left: 2px")}>{"Bar"}</span>
                      <div style={css("font-size: 10px; color: #B4B9C2; white-space: nowrap")}>{tt("背压")}</div>
                    </div>
                  </div>
                  <div style={css("font-size: 10.5px; color: #B4B9C2; text-align: center; margin-top: 6px")}>{tt("还有 5 个")}</div>
                </div>
              </div>
            </div>
          </div>
          <div style={css("background: #fff; border-radius: 18px; display: flex; flex-direction: column; overflow: hidden")}>
            <div style={css("display: flex; align-items: center; gap: 10px; padding: 14px 16px 0")}>
              <span style={css("display: inline-flex; width: 56px; height: 40px; border-radius: 8px; background: #fff; box-shadow: inset 0 0 0 1px var(--line);")}>
                <svg width="56" height="40" viewBox="0 0 56 40" aria-hidden="true">
                  <rect x="18" y="3" width="20" height="14" rx="3" fill="#D5D8DE" />
                  <rect x="8" y="21.0" width="18" height="2.4" rx="1.5" fill="#9AA1AC" />
                  <rect x="30" y="21.0" width="18" height="2.4" rx="1.5" fill="#C9CDD3" />
                  <rect x="8" y="25.5" width="18" height="2.4" rx="1.5" fill="#C9CDD3" />
                  <rect x="30" y="25.5" width="18" height="2.4" rx="1.5" fill="#C9CDD3" />
                  <rect x="8" y="30.0" width="18" height="2.4" rx="1.5" fill="#C9CDD3" />
                  <rect x="30" y="30.0" width="18" height="2.4" rx="1.5" fill="#C9CDD3" />
                  <rect x="8" y="34.5" width="18" height="2.4" rx="1.5" fill="#C9CDD3" />
                  <rect x="30" y="34.5" width="18" height="2.4" rx="1.5" fill="#C9CDD3" />
                </svg>
              </span>
              <div>
                <div style={css("font-size: 14px; font-weight: 600")}>
                  <span className="mono" style={css("font-size: 12px; margin-right: 6px")}>{"5"}</span>
                  {tt("两列清单")}
                </div>
                <div style={css("font-size: 11.5px; color: var(--muted)")}>{tt("名字和数字左右对齐")}</div>
              </div>
            </div>
            <div style={css("flex: 1; display: flex; align-items: center; justify-content: center; padding: 8px")}>
              <div style={css("display: inline-flex; flex-direction: column; align-items: center")}>
                <img src="/design/sic-reactor.png" alt="" style={css("width: 130px; height: 108px; object-fit: contain; display: block")} />
                <div style={css("margin-top: 6px")}>
                  <div style={css("display: flex; align-items: center; gap: 6px; font-size: 11.5px; color: #8A909B; white-space: nowrap")}>
                    <span style={css("width: 6px; height: 6px; border-radius: 50%; background: #C42626")}></span>
                    {tt("碳化硅微反应器")}
                  </div>
                </div>
                <div style={css("margin-top: 6px")}>
                  <div style={css("display: grid; grid-template-columns: 1fr 1fr; gap: 0 22px; min-width: 170px")}>
                    <div style={css("display: flex; justify-content: space-between; gap: 10px; font-size: 11.5px; line-height: 20px")}>
                      <span style={css("color: #C42626")}>{"T1"}</span>
                      <span style={css("font-family: Poppins, 'Noto Sans SC', sans-serif; font-variant-numeric: tabular-nums; letter-spacing: -0.02em; font-weight: 500; color: #C42626")}>{"82.4"}</span>
                    </div>
                    <div style={css("display: flex; justify-content: space-between; gap: 10px; font-size: 11.5px; line-height: 20px")}>
                      <span style={css("color: #BA7517")}>{"T2"}</span>
                      <span style={css("font-family: Poppins, 'Noto Sans SC', sans-serif; font-variant-numeric: tabular-nums; letter-spacing: -0.02em; font-weight: 500; color: #BA7517")}>{"74.6"}</span>
                    </div>
                    <div style={css("display: flex; justify-content: space-between; gap: 10px; font-size: 11.5px; line-height: 20px")}>
                      <span style={css("color: #B4B9C2")}>{"T3"}</span>
                      <span style={css("font-family: Poppins, 'Noto Sans SC', sans-serif; font-variant-numeric: tabular-nums; letter-spacing: -0.02em; font-weight: 500; color: #16181D")}>{"45.2"}</span>
                    </div>
                    <div style={css("display: flex; justify-content: space-between; gap: 10px; font-size: 11.5px; line-height: 20px")}>
                      <span style={css("color: #B4B9C2")}>{"T4"}</span>
                      <span style={css("font-family: Poppins, 'Noto Sans SC', sans-serif; font-variant-numeric: tabular-nums; letter-spacing: -0.02em; font-weight: 500; color: #16181D")}>{"41.0"}</span>
                    </div>
                    <div style={css("display: flex; justify-content: space-between; gap: 10px; font-size: 11.5px; line-height: 20px")}>
                      <span style={css("color: #B4B9C2")}>{"T5"}</span>
                      <span style={css("font-family: Poppins, 'Noto Sans SC', sans-serif; font-variant-numeric: tabular-nums; letter-spacing: -0.02em; font-weight: 500; color: #16181D")}>{"38.6"}</span>
                    </div>
                    <div style={css("display: flex; justify-content: space-between; gap: 10px; font-size: 11.5px; line-height: 20px")}>
                      <span style={css("color: #B4B9C2")}>{"T6"}</span>
                      <span style={css("font-family: Poppins, 'Noto Sans SC', sans-serif; font-variant-numeric: tabular-nums; letter-spacing: -0.02em; font-weight: 500; color: #16181D")}>{"36.2"}</span>
                    </div>
                    <div style={css("display: flex; justify-content: space-between; gap: 10px; font-size: 11.5px; line-height: 20px")}>
                      <span style={css("color: #B4B9C2")}>{tt("背压")}</span>
                      <span style={css("font-family: Poppins, 'Noto Sans SC', sans-serif; font-variant-numeric: tabular-nums; letter-spacing: -0.02em; font-weight: 500; color: #16181D")}>{"3.12"}</span>
                    </div>
                    <div style={css("display: flex; justify-content: space-between; gap: 10px; font-size: 11.5px; line-height: 20px")}>
                      <span style={css("color: #B4B9C2")}>{tt("开度")}</span>
                      <span style={css("font-family: Poppins, 'Noto Sans SC', sans-serif; font-variant-numeric: tabular-nums; letter-spacing: -0.02em; font-weight: 500; color: #16181D")}>{"62"}</span>
                    </div>
                  </div>
                </div>
              </div>
            </div>
          </div>
          <div style={css("background: #fff; border-radius: 18px; display: flex; flex-direction: column; overflow: hidden")}>
            <div style={css("display: flex; align-items: center; gap: 10px; padding: 14px 16px 0")}>
              <span style={css("display: inline-flex; width: 56px; height: 40px; border-radius: 8px; background: #fff; box-shadow: inset 0 0 0 1px var(--line);")}>
                <svg width="56" height="40" viewBox="0 0 56 40" aria-hidden="true">
                  <rect x="4" y="9" width="20" height="16" rx="3" fill="#D5D8DE" />
                  <line x1="29" y1="6" x2="29" y2="34" stroke="#C9CDD3" strokeWidth="1" />
                  <rect x="33" y="7" width="6" height="2" rx="1.5" fill="#C9CDD3" />
                  <rect x="42" y="7" width="10" height="2.4" rx="1.5" fill="#9AA1AC" />
                  <rect x="33" y="12" width="6" height="2" rx="1.5" fill="#C9CDD3" />
                  <rect x="42" y="12" width="10" height="2.4" rx="1.5" fill="#9AA1AC" />
                  <rect x="33" y="17" width="6" height="2" rx="1.5" fill="#C9CDD3" />
                  <rect x="42" y="17" width="10" height="2.4" rx="1.5" fill="#9AA1AC" />
                  <rect x="33" y="22" width="6" height="2" rx="1.5" fill="#C9CDD3" />
                  <rect x="42" y="22" width="10" height="2.4" rx="1.5" fill="#9AA1AC" />
                  <rect x="33" y="27" width="6" height="2" rx="1.5" fill="#C9CDD3" />
                  <rect x="42" y="27" width="10" height="2.4" rx="1.5" fill="#9AA1AC" />
                  <rect x="33" y="32" width="6" height="2" rx="1.5" fill="#C9CDD3" />
                  <rect x="42" y="32" width="10" height="2.4" rx="1.5" fill="#9AA1AC" />
                </svg>
              </span>
              <div>
                <div style={css("font-size: 14px; font-weight: 600")}>
                  <span className="mono" style={css("font-size: 12px; margin-right: 6px")}>{"6"}</span>
                  {tt("侧边数列")}
                </div>
                <div style={css("font-size: 11.5px; color: var(--muted)")}>{tt("细线靠着设备，数字右对齐")}</div>
              </div>
            </div>
            <div style={css("flex: 1; display: flex; align-items: center; justify-content: center; padding: 8px")}>
              <div style={css("display: inline-flex; align-items: center; gap: 16px")}>
                <div style={css("display: flex; flex-direction: column; align-items: center")}>
                  <img src="/design/sic-reactor.png" alt="" style={css("width: 130px; height: 108px; object-fit: contain; display: block")} />
                  <div style={css("margin-top: 6px")}>
                    <div style={css("display: flex; align-items: center; gap: 6px; font-size: 11.5px; color: #8A909B; white-space: nowrap")}>
                      <span style={css("width: 6px; height: 6px; border-radius: 50%; background: #C42626")}></span>
                      {tt("碳化硅微反应器")}
                    </div>
                  </div>
                </div>
                <div style={css("border-left: 1px solid #E2E4E9; padding-left: 12px")}>
                  <div style={css("display: grid; grid-template-columns: 30px 46px 26px; align-items: baseline; height: 19px")}>
                    <span style={css("font-size: 10.5px; color: #C42626")}>{"T1"}</span>
                    <span style={css("font-family: Poppins, 'Noto Sans SC', sans-serif; font-variant-numeric: tabular-nums; letter-spacing: -0.02em; font-size: 13px; font-weight: 500; text-align: right; color: #C42626")}>{"82.4"}</span>
                    <span style={css("font-size: 9.5px; color: #C42626; padding-left: 3px")}>{"℃"}</span>
                  </div>
                  <div style={css("display: grid; grid-template-columns: 30px 46px 26px; align-items: baseline; height: 19px")}>
                    <span style={css("font-size: 10.5px; color: #BA7517")}>{"T2"}</span>
                    <span style={css("font-family: Poppins, 'Noto Sans SC', sans-serif; font-variant-numeric: tabular-nums; letter-spacing: -0.02em; font-size: 13px; font-weight: 500; text-align: right; color: #BA7517")}>{"74.6"}</span>
                    <span style={css("font-size: 9.5px; color: #BA7517; padding-left: 3px")}>{"℃"}</span>
                  </div>
                  <div style={css("display: grid; grid-template-columns: 30px 46px 26px; align-items: baseline; height: 19px")}>
                    <span style={css("font-size: 10.5px; color: #B4B9C2")}>{"T3"}</span>
                    <span style={css("font-family: Poppins, 'Noto Sans SC', sans-serif; font-variant-numeric: tabular-nums; letter-spacing: -0.02em; font-size: 13px; font-weight: 500; text-align: right; color: #16181D")}>{"45.2"}</span>
                    <span style={css("font-size: 9.5px; color: #B4B9C2; padding-left: 3px")}>{"℃"}</span>
                  </div>
                  <div style={css("display: grid; grid-template-columns: 30px 46px 26px; align-items: baseline; height: 19px")}>
                    <span style={css("font-size: 10.5px; color: #B4B9C2")}>{"T4"}</span>
                    <span style={css("font-family: Poppins, 'Noto Sans SC', sans-serif; font-variant-numeric: tabular-nums; letter-spacing: -0.02em; font-size: 13px; font-weight: 500; text-align: right; color: #16181D")}>{"41.0"}</span>
                    <span style={css("font-size: 9.5px; color: #B4B9C2; padding-left: 3px")}>{"℃"}</span>
                  </div>
                  <div style={css("display: grid; grid-template-columns: 30px 46px 26px; align-items: baseline; height: 19px")}>
                    <span style={css("font-size: 10.5px; color: #B4B9C2")}>{"T5"}</span>
                    <span style={css("font-family: Poppins, 'Noto Sans SC', sans-serif; font-variant-numeric: tabular-nums; letter-spacing: -0.02em; font-size: 13px; font-weight: 500; text-align: right; color: #16181D")}>{"38.6"}</span>
                    <span style={css("font-size: 9.5px; color: #B4B9C2; padding-left: 3px")}>{"℃"}</span>
                  </div>
                  <div style={css("display: grid; grid-template-columns: 30px 46px 26px; align-items: baseline; height: 19px")}>
                    <span style={css("font-size: 10.5px; color: #B4B9C2")}>{"T6"}</span>
                    <span style={css("font-family: Poppins, 'Noto Sans SC', sans-serif; font-variant-numeric: tabular-nums; letter-spacing: -0.02em; font-size: 13px; font-weight: 500; text-align: right; color: #16181D")}>{"36.2"}</span>
                    <span style={css("font-size: 9.5px; color: #B4B9C2; padding-left: 3px")}>{"℃"}</span>
                  </div>
                  <div style={css("display: grid; grid-template-columns: 30px 46px 26px; align-items: baseline; height: 19px")}>
                    <span style={css("font-size: 10.5px; color: #B4B9C2")}>{tt("背压")}</span>
                    <span style={css("font-family: Poppins, 'Noto Sans SC', sans-serif; font-variant-numeric: tabular-nums; letter-spacing: -0.02em; font-size: 13px; font-weight: 500; text-align: right; color: #16181D")}>{"3.12"}</span>
                    <span style={css("font-size: 9.5px; color: #B4B9C2; padding-left: 3px")}>{"Bar"}</span>
                  </div>
                  <div style={css("display: grid; grid-template-columns: 30px 46px 26px; align-items: baseline; height: 19px")}>
                    <span style={css("font-size: 10.5px; color: #B4B9C2")}>{tt("开度")}</span>
                    <span style={css("font-family: Poppins, 'Noto Sans SC', sans-serif; font-variant-numeric: tabular-nums; letter-spacing: -0.02em; font-size: 13px; font-weight: 500; text-align: right; color: #16181D")}>{"62"}</span>
                    <span style={css("font-size: 9.5px; color: #B4B9C2; padding-left: 3px")}>{"%"}</span>
                  </div>
                </div>
              </div>
            </div>
          </div>
          <div style={css("background: #fff; border-radius: 18px; display: flex; flex-direction: column; overflow: hidden")}>
            <div style={css("display: flex; align-items: center; gap: 10px; padding: 14px 16px 0")}>
              <span style={css("display: inline-flex; width: 56px; height: 40px; border-radius: 8px; background: #fff; box-shadow: inset 0 0 0 1px var(--line);")}>
                <svg width="56" height="40" viewBox="0 0 56 40" aria-hidden="true">
                  <rect x="4" y="9" width="20" height="16" rx="3" fill="#D5D8DE" />
                  <rect x="30" y="8" width="20" height="6" rx="1.5" fill="#9AA1AC" />
                  <rect x="30" y="18" width="6" height="2.4" rx="1.5" fill="#C9CDD3" />
                  <rect x="38" y="18" width="6" height="2.4" rx="1.5" fill="#C9CDD3" />
                  <rect x="46" y="18" width="6" height="2.4" rx="1.5" fill="#C9CDD3" />
                  <rect x="30" y="23" width="6" height="2.4" rx="1.5" fill="#C9CDD3" />
                  <rect x="38" y="23" width="6" height="2.4" rx="1.5" fill="#C9CDD3" />
                </svg>
              </span>
              <div>
                <div style={css("font-size: 14px; font-weight: 600")}>
                  <span className="mono" style={css("font-size: 12px; margin-right: 6px")}>{"7"}</span>
                  {tt("侧边主读数")}
                </div>
                <div style={css("font-size: 11.5px; color: var(--muted)")}>{tt("数字放设备右边")}</div>
              </div>
            </div>
            <div style={css("flex: 1; display: flex; align-items: center; justify-content: center; padding: 8px")}>
              <div style={css("display: inline-flex; align-items: center; gap: 16px")}>
                <div style={css("display: flex; flex-direction: column; align-items: center")}>
                  <img src="/design/sic-reactor.png" alt="" style={css("width: 130px; height: 108px; object-fit: contain; display: block")} />
                  <div style={css("margin-top: 6px")}>
                    <div style={css("display: flex; align-items: center; gap: 6px; font-size: 11.5px; color: #8A909B; white-space: nowrap")}>
                      <span style={css("width: 6px; height: 6px; border-radius: 50%; background: #C42626")}></span>
                      {tt("碳化硅微反应器")}
                    </div>
                  </div>
                </div>
                <div>
                  <div style={css("font-size: 10px; color: #C42626; white-space: nowrap")}>{tt("T1 · 超上限 80")}</div>
                  <span style={css("font-family: Poppins, 'Noto Sans SC', sans-serif; font-variant-numeric: tabular-nums; letter-spacing: -0.02em; font-size: 32px; font-weight: 500; line-height: 1; color: #C42626")}>{"82.4"}</span>
                  <span style={css("font-size: 10px; color: #C42626; margin-left: 2px")}>{"℃"}</span>
                  <div style={css("display: grid; grid-template-columns: repeat(3, auto); gap: 6px 14px; margin-top: 10px")}>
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
                  </div>
                </div>
              </div>
            </div>
          </div>
          <div style={css("background: #fff; border-radius: 18px; display: flex; flex-direction: column; overflow: hidden")}>
            <div style={css("display: flex; align-items: center; gap: 10px; padding: 14px 16px 0")}>
              <span style={css("display: inline-flex; width: 56px; height: 40px; border-radius: 8px; background: #fff; box-shadow: inset 0 0 0 1px var(--line);")}>
                <svg width="56" height="40" viewBox="0 0 56 40" aria-hidden="true">
                  <rect x="4" y="9" width="20" height="16" rx="3" fill="#D5D8DE" />
                  <rect x="30" y="7" width="14" height="4.5" rx="1.5" fill="#9AA1AC" />
                  <rect x="30" y="16" width="14" height="4.5" rx="1.5" fill="#9AA1AC" />
                  <rect x="30" y="25" width="14" height="4.5" rx="1.5" fill="#9AA1AC" />
                </svg>
              </span>
              <div>
                <div style={css("font-size: 14px; font-weight: 600")}>
                  <span className="mono" style={css("font-size: 12px; margin-right: 6px")}>{"8"}</span>
                  {tt("侧边堆叠")}
                </div>
                <div style={css("font-size: 11.5px; color: var(--muted)")}>{tt("三个中号数竖着叠")}</div>
              </div>
            </div>
            <div style={css("flex: 1; display: flex; align-items: center; justify-content: center; padding: 8px")}>
              <div style={css("display: inline-flex; align-items: center; gap: 16px")}>
                <div style={css("display: flex; flex-direction: column; align-items: center")}>
                  <img src="/design/sic-reactor.png" alt="" style={css("width: 130px; height: 108px; object-fit: contain; display: block")} />
                  <div style={css("margin-top: 6px")}>
                    <div style={css("display: flex; align-items: center; gap: 6px; font-size: 11.5px; color: #8A909B; white-space: nowrap")}>
                      <span style={css("width: 6px; height: 6px; border-radius: 50%; background: #C42626")}></span>
                      {tt("碳化硅微反应器")}
                    </div>
                  </div>
                </div>
                <div style={css("display: flex; flex-direction: column; gap: 8px")}>
                  <div>
                    <div style={css("font-size: 10px; color: #C42626; white-space: nowrap")}>{"T1"}</div>
                    <span style={css("font-family: Poppins, 'Noto Sans SC', sans-serif; font-variant-numeric: tabular-nums; letter-spacing: -0.02em; font-size: 20px; font-weight: 500; line-height: 1; color: #C42626")}>{"82.4"}</span>
                    <span style={css("font-size: 10px; color: #C42626; margin-left: 2px")}>{"℃"}</span>
                  </div>
                  <div>
                    <div style={css("font-size: 10px; color: #BA7517; white-space: nowrap")}>{"T2"}</div>
                    <span style={css("font-family: Poppins, 'Noto Sans SC', sans-serif; font-variant-numeric: tabular-nums; letter-spacing: -0.02em; font-size: 20px; font-weight: 500; line-height: 1; color: #BA7517")}>{"74.6"}</span>
                    <span style={css("font-size: 10px; color: #BA7517; margin-left: 2px")}>{"℃"}</span>
                  </div>
                  <div>
                    <div style={css("font-size: 10px; color: #B4B9C2; white-space: nowrap")}>{tt("背压")}</div>
                    <span style={css("font-family: Poppins, 'Noto Sans SC', sans-serif; font-variant-numeric: tabular-nums; letter-spacing: -0.02em; font-size: 20px; font-weight: 500; line-height: 1; color: #16181D")}>{"3.12"}</span>
                    <span style={css("font-size: 10px; color: #8A909B; margin-left: 2px")}>{"Bar"}</span>
                  </div>
                  <div style={css("font-size: 10.5px; color: #B4B9C2")}>{tt("还有 5 个")}</div>
                </div>
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}

export default function Board(props: any) {
  return <View {...demo(props)} />;
}
