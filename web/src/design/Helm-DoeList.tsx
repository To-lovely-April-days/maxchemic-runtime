// @ts-nocheck
// 由 tools/dc2tsx.py 从设计稿画板「Helm-DoeList.dc.html」生成，之后可手改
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
          <div style={css("min-width: 0")}>
            <div className="muted" style={css("font-size: 11px")}>{"DOE"}</div>
            <div style={css("font-size: 20px; font-weight: 600")}>{tt("我的 DOE")}</div>
          </div>
          <span className="muted" style={css("font-size: 12px; margin-left: 8px")}>{tt("6 个 · 1 个在跑 · 2 个等人处理")}</span>
          <span style={css("flex: 1")}></span>
          <button type="button" className="btn primary" style={css("background: var(--text)")}>
            <span className="ms" aria-hidden="true" style={css("font-size: 18px;")}>{"add"}</span>
            {tt("新建 DOE")}
          </button>
        </section>
        <div className="row" style={css("flex: 1 1 auto; min-height: 0; align-items: stretch")}>
          <section className="card" style={css("flex: 1; min-width: 0; display: flex; flex-direction: column; min-height: 0")}>
            <div style={css("display: flex; align-items: center; gap: 12px; margin-bottom: 10px")}>
              <div className="seg" style={css("font-size: 12px;")}>
                <button type="button" className="on" style={css("background: var(--text); color: #fff; box-shadow: none")}>{tt("全部 6")}</button>
                <button type="button" className="" style={css("")}>{tt("进行中 1")}</button>
                <button type="button" className="" style={css("")}>{tt("等人 2")}</button>
                <button type="button" className="" style={css("")}>{tt("做完了 1")}</button>
                <button type="button" className="" style={css("")}>{tt("草稿 1")}</button>
              </div>
              <span style={css("flex: 1")}></span>
              <div className="pv" style={css("width: 220px")}>
                <span className="ms line" aria-hidden="true" style={css("font-size: 18px; color: var(--muted);")}>{"search"}</span>
                <input placeholder={tt("搜名字或流程")} aria-label={tt("搜 DOE")} style={css("font-family: inherit; font-weight: 400")} />
              </div>
            </div>
            <div style={css("display: grid; grid-template-columns: minmax(0, 1fr) 210px 150px 110px 60px 130px; gap: 16px; align-items: center; height: 34px; padding: 0 14px; font-size: 11.5px; color: var(--muted); border-bottom: 1px solid var(--line)")}>
              <span>{tt("名字 · 用哪个流程")}</span>
              <span>{tt("现在")}</span>
              <span>{tt("做了几次")}</span>
              <span>{tt("最好")}</span>
              <span>{tt("变量")}</span>
              <span>{tt("谁 · 什么时候")}</span>
            </div>
            <div style={css("display: grid; grid-template-columns: minmax(0, 1fr) 210px 150px 110px 60px 130px; gap: 16px; align-items: center; min-height: 64px; padding: 0 14px; border-bottom: 1px solid var(--line-soft); background: #F2F3F6; border-radius: 12px; border-bottom-color: transparent;")}>
              <div style={css("min-width: 0")}>
                <div style={css("font-size: 14px; font-weight: 600; white-space: nowrap; overflow: hidden; text-overflow: ellipsis")}>{tt("最高收率 · 第二轮（缩小范围）")}</div>
                <div style={css("font-size: 12px; color: var(--muted); display: flex; align-items: center; gap: 4px")}>
                  <span className="ms line" aria-hidden="true" style={css("font-size: 14px; color: var(--muted);")}>{"schema"}</span>
                  {tt("升温后连续反应")}
                </div>
              </div>
              <div style={css("display: flex; align-items: center; gap: 8px; font-size: 12.5px; color: #1D9E75")}>
                <span style={css("width: 8px; height: 8px; border-radius: 50%; background: #1D9E75; flex: none")}></span>
                <span>{tt("进行中 · 第 4 次在跑")}</span>
              </div>
              <div style={css("display: flex; align-items: center; gap: 8px")}>
                <span className="mono" style={css("font-size: 12.5px; width: 56px; white-space: nowrap")}>{"3 / 12"}</span>
                <span style={css("flex: 1; height: 4px; border-radius: 2px; background: #EEF0F3; position: relative")}>
                  <span style={css("position: absolute; left: 0; top: 0; bottom: 0; width: 25%; border-radius: 2px; background: #4B5160")}></span>
                </span>
              </div>
              <div>
                <div className="mono" style={css("font-size: 14px; font-weight: 600")}>{"83.4 %"}</div>
                <div style={css("font-size: 11px; color: var(--muted)")}>{tt("第 2 次")}</div>
              </div>
              <span className="mono" style={css("font-size: 12.5px")}>{tt("4 个")}</span>
              <div style={css("font-size: 12px")}>
                <div>{tt("张工")}</div>
                <div style={css("color: var(--muted)")}>{tt("今天 08:30 开始")}</div>
              </div>
            </div>
            <div style={css("display: grid; grid-template-columns: minmax(0, 1fr) 210px 150px 110px 60px 130px; gap: 16px; align-items: center; min-height: 64px; padding: 0 14px; border-bottom: 1px solid var(--line-soft); ")}>
              <div style={css("min-width: 0")}>
                <div style={css("font-size: 14px; font-weight: 600; white-space: nowrap; overflow: hidden; text-overflow: ellipsis")}>{tt("降低副产物 B")}</div>
                <div style={css("font-size: 12px; color: var(--muted); display: flex; align-items: center; gap: 4px")}>
                  <span className="ms line" aria-hidden="true" style={css("font-size: 14px; color: var(--muted);")}>{"schema"}</span>
                  {tt("两段加氢")}
                </div>
              </div>
              <div style={css("display: flex; align-items: center; gap: 8px; font-size: 12.5px; color: #BA7517")}>
                <span style={css("width: 8px; height: 8px; border-radius: 50%; background: #BA7517; flex: none")}></span>
                <span>{tt("等填结果 · 第 6 次")}</span>
              </div>
              <div style={css("display: flex; align-items: center; gap: 8px")}>
                <span className="mono" style={css("font-size: 12.5px; width: 56px; white-space: nowrap")}>{"5 / 15"}</span>
                <span style={css("flex: 1; height: 4px; border-radius: 2px; background: #EEF0F3; position: relative")}>
                  <span style={css("position: absolute; left: 0; top: 0; bottom: 0; width: 33%; border-radius: 2px; background: #4B5160")}></span>
                </span>
              </div>
              <div>
                <div className="mono" style={css("font-size: 14px; font-weight: 600")}>{"3.2 %"}</div>
                <div style={css("font-size: 11px; color: var(--muted)")}>{tt("越小越好")}</div>
              </div>
              <span className="mono" style={css("font-size: 12.5px")}>{tt("3 个")}</span>
              <div style={css("font-size: 12px")}>
                <div>{tt("李工")}</div>
                <div style={css("color: var(--muted)")}>{tt("昨天 14:00 开始")}</div>
              </div>
            </div>
            <div style={css("display: grid; grid-template-columns: minmax(0, 1fr) 210px 150px 110px 60px 130px; gap: 16px; align-items: center; min-height: 64px; padding: 0 14px; border-bottom: 1px solid var(--line-soft); ")}>
              <div style={css("min-width: 0")}>
                <div style={css("font-size: 14px; font-weight: 600; white-space: nowrap; overflow: hidden; text-overflow: ellipsis")}>{tt("背压对选择性的影响")}</div>
                <div style={css("font-size: 12px; color: var(--muted); display: flex; align-items: center; gap: 4px")}>
                  <span className="ms line" aria-hidden="true" style={css("font-size: 14px; color: var(--muted);")}>{"schema"}</span>
                  {tt("升温后连续反应")}
                </div>
              </div>
              <div style={css("display: flex; align-items: center; gap: 8px; font-size: 12.5px; color: #BA7517")}>
                <span style={css("width: 8px; height: 8px; border-radius: 50%; background: #BA7517; flex: none")}></span>
                <span>{tt("暂停了 · 张工 手动停的")}</span>
              </div>
              <div style={css("display: flex; align-items: center; gap: 8px")}>
                <span className="mono" style={css("font-size: 12.5px; width: 56px; white-space: nowrap")}>{"4 / 10"}</span>
                <span style={css("flex: 1; height: 4px; border-radius: 2px; background: #EEF0F3; position: relative")}>
                  <span style={css("position: absolute; left: 0; top: 0; bottom: 0; width: 40%; border-radius: 2px; background: #4B5160")}></span>
                </span>
              </div>
              <div>
                <div className="mono" style={css("font-size: 14px; font-weight: 600")}>{"91.0 %"}</div>
                <div style={css("font-size: 11px; color: var(--muted)")}>{tt("选择性")}</div>
              </div>
              <span className="mono" style={css("font-size: 12.5px")}>{tt("2 个")}</span>
              <div style={css("font-size: 12px")}>
                <div>{tt("张工")}</div>
                <div style={css("color: var(--muted)")}>{tt("12月7日 开始")}</div>
              </div>
            </div>
            <div style={css("display: grid; grid-template-columns: minmax(0, 1fr) 210px 150px 110px 60px 130px; gap: 16px; align-items: center; min-height: 64px; padding: 0 14px; border-bottom: 1px solid var(--line-soft); ")}>
              <div style={css("min-width: 0")}>
                <div style={css("font-size: 14px; font-weight: 600; white-space: nowrap; overflow: hidden; text-overflow: ellipsis")}>{tt("最高收率 · 第一轮")}</div>
                <div style={css("font-size: 12px; color: var(--muted); display: flex; align-items: center; gap: 4px")}>
                  <span className="ms line" aria-hidden="true" style={css("font-size: 14px; color: var(--muted);")}>{"schema"}</span>
                  {tt("升温后连续反应")}
                </div>
              </div>
              <div style={css("display: flex; align-items: center; gap: 8px; font-size: 12.5px; color: var(--text-2)")}>
                <span className="ms" aria-hidden="true" style={css("font-size: 15px; color: #16181D;")}>{"check_circle"}</span>
                <span>{tt("做完了")}</span>
              </div>
              <div style={css("display: flex; align-items: center; gap: 8px")}>
                <span className="mono" style={css("font-size: 12.5px; width: 56px; white-space: nowrap")}>{"16 / 20"}</span>
                <span style={css("flex: 1; height: 4px; border-radius: 2px; background: #EEF0F3; position: relative")}>
                  <span style={css("position: absolute; left: 0; top: 0; bottom: 0; width: 80%; border-radius: 2px; background: #16181D")}></span>
                </span>
              </div>
              <div>
                <div className="mono" style={css("font-size: 14px; font-weight: 600")}>{"82.6 %"}</div>
                <div style={css("font-size: 11px; color: var(--muted)")}>{tt("第 13 次")}</div>
              </div>
              <span className="mono" style={css("font-size: 12.5px")}>{tt("4 个")}</span>
              <div style={css("font-size: 12px")}>
                <div>{tt("张工")}</div>
                <div style={css("color: var(--muted)")}>{tt("12月5日–6日")}</div>
              </div>
            </div>
            <div style={css("display: grid; grid-template-columns: minmax(0, 1fr) 210px 150px 110px 60px 130px; gap: 16px; align-items: center; min-height: 64px; padding: 0 14px; border-bottom: 1px solid var(--line-soft); ")}>
              <div style={css("min-width: 0")}>
                <div style={css("font-size: 14px; font-weight: 600; white-space: nowrap; overflow: hidden; text-overflow: ellipsis")}>{tt("停留时间扫描")}</div>
                <div style={css("font-size: 12px; color: var(--muted); display: flex; align-items: center; gap: 4px")}>
                  <span className="ms line" aria-hidden="true" style={css("font-size: 14px; color: var(--muted);")}>{"schema"}</span>
                  {tt("单段微反应")}
                </div>
              </div>
              <div style={css("display: flex; align-items: center; gap: 8px; font-size: 12.5px; color: #C42626")}>
                <span style={css("width: 8px; height: 8px; border-radius: 50%; background: #C42626; flex: none")}></span>
                <span>{tt("停了 · 第 8 次碳化硅报警")}</span>
              </div>
              <div style={css("display: flex; align-items: center; gap: 8px")}>
                <span className="mono" style={css("font-size: 12.5px; width: 56px; white-space: nowrap")}>{"7 / 12"}</span>
                <span style={css("flex: 1; height: 4px; border-radius: 2px; background: #EEF0F3; position: relative")}>
                  <span style={css("position: absolute; left: 0; top: 0; bottom: 0; width: 58%; border-radius: 2px; background: #4B5160")}></span>
                </span>
              </div>
              <div>
                <div className="mono" style={css("font-size: 14px; font-weight: 600")}>{"64.1 %"}</div>
                <div style={css("font-size: 11px; color: var(--muted)")}>{tt("第 5 次")}</div>
              </div>
              <span className="mono" style={css("font-size: 12.5px")}>{tt("2 个")}</span>
              <div style={css("font-size: 12px")}>
                <div>{tt("王工")}</div>
                <div style={css("color: var(--muted)")}>{tt("12月3日")}</div>
              </div>
            </div>
            <div style={css("display: grid; grid-template-columns: minmax(0, 1fr) 210px 150px 110px 60px 130px; gap: 16px; align-items: center; min-height: 64px; padding: 0 14px; border-bottom: 1px solid var(--line-soft); ")}>
              <div style={css("min-width: 0")}>
                <div style={css("font-size: 14px; font-weight: 600; white-space: nowrap; overflow: hidden; text-overflow: ellipsis")}>{tt("八通道并行筛催化剂")}</div>
                <div style={css("font-size: 12px; color: var(--muted); display: flex; align-items: center; gap: 4px")}>
                  <span className="ms line" aria-hidden="true" style={css("font-size: 14px; color: var(--muted);")}>{"schema"}</span>
                  {tt("八通道蠕动泵进料")}
                </div>
              </div>
              <div style={css("display: flex; align-items: center; gap: 8px; font-size: 12.5px; color: var(--text-2)")}>
                <span style={css("width: 8px; height: 8px; border-radius: 50%; background: #9AA1AC; flex: none")}></span>
                <span>{tt("草稿 · 还没开始")}</span>
              </div>
              <div style={css("display: flex; align-items: center; gap: 8px")}>
                <span className="mono" style={css("font-size: 12.5px; width: 56px; white-space: nowrap")}>{"0 / 24"}</span>
                <span style={css("flex: 1; height: 4px; border-radius: 2px; background: #EEF0F3; position: relative")}>
                  <span style={css("position: absolute; left: 0; top: 0; bottom: 0; width: 0%; border-radius: 2px; background: #4B5160")}></span>
                </span>
              </div>
              <div>
                <div className="mono" style={css("font-size: 14px; font-weight: 600")}>{"—"}</div>
                <div style={css("font-size: 11px; color: var(--muted)")}>{tt("一次 8 组")}</div>
              </div>
              <span className="mono" style={css("font-size: 12.5px")}>{tt("6 个")}</span>
              <div style={css("font-size: 12px")}>
                <div>{tt("李工")}</div>
                <div style={css("color: var(--muted)")}>{tt("12月2日 建")}</div>
              </div>
            </div>
            <span style={css("flex: 1")}></span>
            <div style={css("font-size: 11.5px; color: var(--faint); padding-top: 10px; border-top: 1px solid var(--line-soft)")}>{tt("在跑的和等人处理的（等填结果、暂停了）排在前面，做完的和草稿在后面。")}</div>
          </section>
          <section className="card" style={css("width: 400px; flex: none; display: flex; flex-direction: column; min-height: 0")}>
            <div className="muted" style={css("font-size: 11px")}>{tt("升温后连续反应 · 从「最高收率 · 第一轮」接着做")}</div>
            <div style={css("font-size: 17px; font-weight: 600")}>{tt("最高收率 · 第二轮（缩小范围）")}</div>
            <div style={css("display: flex; align-items: center; gap: 6px; font-size: 12.5px; color: #1D9E75; margin-top: 4px")}>
              <span style={css("width: 8px; height: 8px; border-radius: 50%; background: #1D9E75")}></span>
              {tt("第 4 次在跑 · 第 7 步 · 还要约 24 min")}
            </div>
            <div style={css("font-size: 12.5px; font-weight: 600; margin-top: 16px")}>{tt("收率 · 每一次")}</div>
            <svg width="360" height="120" aria-hidden="true" style={css("display: block")}>
              <line x1="30" y1="100" x2="350" y2="100" stroke="#EEF0F3" />
              <text x="24" y="104" textAnchor="end" fontSize="10" fill="#9AA1AC" fontFamily="JetBrains Mono, monospace">{"70"}</text>
              <line x1="30" y1="53" x2="350" y2="53" stroke="#EEF0F3" />
              <text x="24" y="56" textAnchor="end" fontSize="10" fill="#9AA1AC" fontFamily="JetBrains Mono, monospace">{"80"}</text>
              <line x1="30" y1="6" x2="350" y2="6" stroke="#EEF0F3" />
              <text x="24" y="10" textAnchor="end" fontSize="10" fill="#9AA1AC" fontFamily="JetBrains Mono, monospace">{"90"}</text>
              <text x="30" y="116" textAnchor="middle" fontSize="10" fill="#9AA1AC" fontFamily="JetBrains Mono, monospace">{"1"}</text>
              <text x="117" y="116" textAnchor="middle" fontSize="10" fill="#9AA1AC" fontFamily="JetBrains Mono, monospace">{"4"}</text>
              <text x="234" y="116" textAnchor="middle" fontSize="10" fill="#9AA1AC" fontFamily="JetBrains Mono, monospace">{"8"}</text>
              <text x="350" y="116" textAnchor="middle" fontSize="10" fill="#9AA1AC" fontFamily="JetBrains Mono, monospace">{"12"}</text>
              <line x1="30" y1="41" x2="350" y2="41" stroke="#9AA1AC" strokeDasharray="4 4" />
              <text x="348" y="37" textAnchor="end" fontSize="10" fill="#6B7280">{tt("第一轮最好 82.6")}</text>
              <circle cx="30.0" cy="53.9" r="4" fill="#16181D" />
              <circle cx="59.1" cy="37.0" r="4" fill="#16181D" />
              <circle cx="88.2" cy="44.1" r="4" fill="#16181D" />
              <circle cx="117.3" cy="34.7" r="4.5" fill="#fff" stroke="#1D9E75" strokeWidth="1.8" />
            </svg>
            <div style={css("font-size: 12.5px; font-weight: 600; margin-top: 14px")}>{tt("范围比第一轮小")}</div>
            <div style={css("display: flex; align-items: baseline; gap: 10px; padding: 7px 0; border-bottom: 1px solid var(--line-soft); font-size: 12.5px")}>
              <span style={css("color: var(--muted); white-space: nowrap")}>{tt("目标炉温")}</span>
              <span style={css("flex: 1")}></span>
              <span style={css("color: var(--text); font-weight: 500; text-align: right")}><span className="mono">{"325–350 ℃"}</span></span>
            </div>
            <div style={css("display: flex; align-items: baseline; gap: 10px; padding: 7px 0; border-bottom: 1px solid var(--line-soft); font-size: 12.5px")}>
              <span style={css("color: var(--muted); white-space: nowrap")}>{tt("流速")}</span>
              <span style={css("flex: 1")}></span>
              <span style={css("color: var(--text); font-weight: 500; text-align: right")}><span className="mono">{"1.300–2.000"}</span></span>
            </div>
            <div style={css("display: flex; align-items: baseline; gap: 10px; padding: 7px 0; border-bottom: 1px solid var(--line-soft); font-size: 12.5px")}>
              <span style={css("color: var(--muted); white-space: nowrap")}>{tt("背压")}</span>
              <span style={css("flex: 1")}></span>
              <span style={css("color: var(--text); font-weight: 500; text-align: right")}><span className="mono">{"3.20–4.20 Bar"}</span></span>
            </div>
            <div style={css("display: flex; align-items: baseline; gap: 10px; padding: 7px 0; border-bottom: 1px solid var(--line-soft); font-size: 12.5px")}>
              <span style={css("color: var(--muted); white-space: nowrap")}>{tt("等待时长")}</span>
              <span style={css("flex: 1")}></span>
              <span style={css("color: var(--text); font-weight: 500; text-align: right")}><span className="mono">{tt("10 min（不动）")}</span></span>
            </div>
            <div style={css("font-size: 12.5px; font-weight: 600; margin-top: 14px")}>{tt("现在最好")}</div>
            <div style={css("display: flex; align-items: baseline; gap: 10px; padding: 7px 0; border-bottom: 1px solid var(--line-soft); font-size: 12.5px")}>
              <span style={css("color: var(--muted); white-space: nowrap")}>{tt("第 2 次")}</span>
              <span style={css("flex: 1")}></span>
              <span style={css("color: var(--text); font-weight: 500; text-align: right")}><span className="mono">{"83.4 % · 339 ℃ · 1.540 · 3.85"}</span></span>
            </div>
            <span style={css("flex: 1")}></span>
            <div style={css("display: flex; align-items: center; gap: 10px; padding-top: 12px; border-top: 1px solid var(--line-soft)")}>
              <button type="button" className="link" style={css("color: var(--text); font-size: 12.5px")}>
                <span className="ms" aria-hidden="true" style={css("font-size: 15px;")}>{"content_copy"}</span>
                {tt("照这个再建一个")}
              </button>
              <span style={css("flex: 1")}></span>
              <button type="button" className="btn primary" style={css("background: var(--text)")}>
                {tt("打开")}
                <span className="ms" aria-hidden="true" style={css("font-size: 17px;")}>{"arrow_forward"}</span>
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
