// @ts-nocheck
// 由 tools/dc2tsx.py 从设计稿画板「Helm-Brand.dc.html」生成，之后可手改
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
      <main className="page" style={css("flex: 1 1 auto; min-height: 0")}>
        <section className="card" style={css("display: flex; align-items: center; gap: 16px; flex: none")}>
          <div style={css("flex: 1; min-width: 0")}>
            <div className="muted" style={css("font-size: 11px")}>{tt("工艺设计 / 我的项目")}</div>
            {" "}
            <div style={css("display: flex; align-items: baseline; gap: 10px")}>
              <span style={css("font-size: 20px; font-weight: 600")}>{tt("新建项目_20261209")}</span>
              {" "}
              <span className="muted" style={css("font-size: 12px")}>{tt("还没放设备 · 没保存过")}</span>
            </div>
          </div>
          {" "}
          <button type="button" className="tbtn ">
            <span className="tbtn-c">
              <span className="ms " aria-hidden="true" style={css("font-size: 18px;")}>{"note_add"}</span>
            </span>
            <span className="tbtn-l">{tt("新建")}</span>
          </button>
          <button type="button" className="tbtn ">
            <span className="tbtn-c">
              <span className="ms " aria-hidden="true" style={css("font-size: 18px;")}>{"folder_open"}</span>
            </span>
            <span className="tbtn-l">{tt("打开")}</span>
          </button>
          <button type="button" className="tbtn ">
            <span className="tbtn-c">
              <span className="ms " aria-hidden="true" style={css("font-size: 18px;")}>{"save_as"}</span>
            </span>
            <span className="tbtn-l">{tt("另存为")}</span>
          </button>
          {" "}
          <span style={css("width: 1px; height: 28px; background: var(--line); margin: 0 4px")}></span>
          {" "}
          <button type="button" className="orig">
            <span className="od" style={css("background: var(--green)")}>
              <span className="ms" aria-hidden="true" style={css("font-size: 15px; color: #fff")}>{"play_arrow"}</span>
            </span>
            {tt("开启")}
          </button>
          <button type="button" className="orig" disabled>
            <span className="od" style={css("background: var(--amber)")}>
              <span className="ms" aria-hidden="true" style={css("font-size: 15px; color: #fff")}>{"pause"}</span>
            </span>
            {tt("暂停")}
          </button>
          <button type="button" className="orig" disabled>
            <span className="od" style={css("background: var(--red)")}>
              <span className="ms" aria-hidden="true" style={css("font-size: 15px; color: #fff")}>{"stop"}</span>
            </span>
            {tt("停止")}
          </button>
          {" "}
          <label className="mode" title={tt("关掉就是模拟运行，不动真实设备")} style={css("margin-left: 6px")}>
            <span className="msw on" aria-hidden="true"><span></span></span>
            {tt("实际运行")}
          </label>
        </section>
        {" "}
        <div className="row" style={css("flex: 1 1 auto; min-height: 0; align-items: stretch")}>
          <section className="card" aria-labelledby="h-lib" style={css("width: 356px; flex: none; display: flex; flex-direction: column; min-height: 0; padding-bottom: 0")}>
            <div style={css("display: flex; align-items: center; gap: 8px; margin-bottom: 10px")}>
              <h3 id="h-lib" style={css("margin: 0; flex: 1")}>{tt("设备库")}</h3>
              {" "}
              <span className="muted" style={css("font-size: 12px")}>{tt("38 台")}</span>
              {" "}
              <button type="button" className="round line" style={css("width: 32px; height: 32px")} title={tt("收起设备库")} aria-label={tt("收起设备库")}>
                <span className="ms line" aria-hidden="true" style={css("font-size: 18px;")}>{"left_panel_close"}</span>
              </button>
            </div>
            {" "}
            <div className="pv" style={css("margin-bottom: 6px")}>
              <span className="ms line" aria-hidden="true" style={css("font-size: 18px; color: var(--muted)")}>{"search"}</span>
              <input placeholder={tt("搜设备")} aria-label={tt("搜设备")} style={css("font-family: inherit; font-weight: 400")} />
            </div>
            {" "}
            <div style={css("flex: 1 1 auto; min-height: 0; overflow: hidden")}>
              <div className="grp">
                <div className="ghead">
                  <span style={css("flex: 1; min-width: 0")}>
                    <b>{tt("泵设备")}</b>
                    <span className="gsub">{"7"}</span>
                  </span>
                  <span className="ms line" aria-hidden="true" style={css("font-size: 20px; color: var(--muted)")}>{"expand_more"}</span>
                </div>
                <div className="dgrid">
                  <button type="button" className="dsym" title={tt("拖到画布：HT-CFP100 柱塞泵")}>
                    <span className="dc"><img src="/design/plunger-pump.png" alt="" /></span>
                    <span className="dn">{tt("HT-CFP100 柱塞泵")}</span>
                  </button>
                  <button type="button" className="dsym" title={tt("拖到画布：YT600-1J 蠕动泵")}>
                    <span className="dc"><img src="/design/peristaltic.png" alt="" /></span>
                    <span className="dn">{tt("YT600-1J 蠕动泵")}</span>
                  </button>
                  <button type="button" className="dsym" title={tt("拖到画布：八通道蠕动泵")}>
                    <span className="dc"><img src="/design/pump8ch.png" alt="" /></span>
                    <span className="dn">{tt("八通道蠕动泵")}</span>
                  </button>
                  <button type="button" className="dsym" title={tt("拖到画布：精睿柱塞泵")}>
                    <span className="dc"><img src="/design/d-JingRuiPump.png" alt="" /></span>
                    <span className="dn">{tt("精睿柱塞泵")}</span>
                  </button>
                  <button type="button" className="dsym" title={tt("拖到画布：SN100CQ 蠕动泵")}>
                    <span className="dc"><img src="/design/d-PeristalticPumpSN100CQ.png" alt="" /></span>
                    <span className="dn">{tt("SN100CQ 蠕动泵")}</span>
                  </button>
                  <button type="button" className="dsym" title={tt("拖到画布：LC 蠕动泵")}>
                    <span className="dc"><img src="/design/d-PeristalticPumpLC.jpg" alt="" /></span>
                    <span className="dn">{tt("LC 蠕动泵")}</span>
                  </button>
                  <button type="button" className="dsym" title={tt("拖到画布：注射泵 C3000")}>
                    <span className="dc"><img src="/design/d-SyringePumpC3000.png" alt="" /></span>
                    <span className="dn">{tt("注射泵 C3000")}</span>
                  </button>
                </div>
              </div>
              <div className="grp">
                <div className="ghead">
                  <span style={css("flex: 1; min-width: 0")}>
                    <b>{tt("反应设备")}</b>
                    <span className="gsub">{"5"}</span>
                  </span>
                  <span className="ms line" aria-hidden="true" style={css("font-size: 20px; color: var(--muted)")}>{"expand_more"}</span>
                </div>
                <div className="dgrid">
                  <button type="button" className="dsym" title={tt("拖到画布：碳化硅微反应器")}>
                    <span className="dc"><img src="/design/sic-reactor.png" alt="" /></span>
                    <span className="dn">{tt("碳化硅微反应器")}</span>
                  </button>
                  <button type="button" className="dsym" title={tt("拖到画布：动态管式反应器")}>
                    <span className="dc"><img src="/design/dyn-tube-reactor.png" alt="" /></span>
                    <span className="dn">{tt("动态管式反应器")}</span>
                  </button>
                  <button type="button" className="dsym" title={tt("拖到画布：高压反应釜")}>
                    <span className="dc"><img src="/design/highpreactor.png" alt="" /></span>
                    <span className="dn">{tt("高压反应釜")}</span>
                  </button>
                  <button type="button" className="dsym" title={tt("拖到画布：管式高温炉")}>
                    <span className="dc"><img src="/design/tube-furnace.png" alt="" /></span>
                    <span className="dn">{tt("管式高温炉")}</span>
                  </button>
                </div>
              </div>
              <div className="grp">
                <div className="ghead">
                  <span style={css("flex: 1; min-width: 0")}>
                    <b>{tt("公用工具")}</b>
                    <span className="gsub">{"3"}</span>
                  </span>
                  <span className="ms line" aria-hidden="true" style={css("font-size: 20px; color: var(--muted)")}>{"expand_more"}</span>
                </div>
                <div className="dgrid">
                  <button type="button" className="dsym" title={tt("拖到画布：两液一气进料系统")}>
                    <span className="dc"><img src="/design/feed-2l1g.png" alt="" /></span>
                    <span className="dn">{tt("两液一气进料系统")}</span>
                  </button>
                  <button type="button" className="dsym" title={tt("拖到画布：磁力搅拌器")}>
                    <span className="dc"><img src="/design/stirrer.png" alt="" /></span>
                    <span className="dn">{tt("磁力搅拌器")}</span>
                  </button>
                </div>
              </div>
              <div className="grp">
                <div className="ghead">
                  <span style={css("flex: 1; min-width: 0")}>
                    <b>{tt("储罐")}</b>
                    <span className="gsub">{"1"}</span>
                  </span>
                  <span className="ms line" aria-hidden="true" style={css("font-size: 20px; color: var(--muted)")}>{"chevron_right"}</span>
                </div>
              </div>
              <div className="grp">
                <div className="ghead">
                  <span style={css("flex: 1; min-width: 0")}>
                    <b>{tt("传感器设备")}</b>
                    <span className="gsub">{"1"}</span>
                  </span>
                  <span className="ms line" aria-hidden="true" style={css("font-size: 20px; color: var(--muted)")}>{"chevron_right"}</span>
                </div>
              </div>
              <div className="grp">
                <div className="ghead">
                  <span style={css("flex: 1; min-width: 0")}>
                    <b>{tt("电子秤")}</b>
                    <span className="gsub">{"1"}</span>
                  </span>
                  <span className="ms line" aria-hidden="true" style={css("font-size: 20px; color: var(--muted)")}>{"chevron_right"}</span>
                </div>
              </div>
              <div className="grp">
                <div className="ghead">
                  <span style={css("flex: 1; min-width: 0")}>
                    <b>{tt("阀门设备")}</b>
                    <span className="gsub">{"4"}</span>
                  </span>
                  <span className="ms line" aria-hidden="true" style={css("font-size: 20px; color: var(--muted)")}>{"chevron_right"}</span>
                </div>
              </div>
              <div className="grp">
                <div className="ghead">
                  <span style={css("flex: 1; min-width: 0")}>
                    <b>{tt("在线监测")}</b>
                    <span className="gsub">{"3"}</span>
                  </span>
                  <span className="ms line" aria-hidden="true" style={css("font-size: 20px; color: var(--muted)")}>{"chevron_right"}</span>
                </div>
              </div>
            </div>
          </section>
          {" "}
          <section className="card" aria-labelledby="h-cv" style={css("flex: 1; min-width: 0; display: flex; flex-direction: column; min-height: 0")}>
            <div style={css("display: flex; align-items: center; gap: 14px; margin-bottom: 12px")}>
              <h3 id="h-cv" style={css("margin: 0")}>{tt("工艺画布")}</h3>
              {" "}
              <span className="muted" style={css("font-size: 12px")}>{tt("把设备拖进来，再用管道连起来 · 工艺区 1 × 1")}</span>
              {" "}
              <span style={css("flex: 1")}></span>
              {" "}
              <button type="button" className="tbtn " disabled>
                <span className="tbtn-c">
                  <span className="ms " aria-hidden="true" style={css("font-size: 18px;")}>{"undo"}</span>
                </span>
                <span className="tbtn-l">{tt("撤销")}</span>
              </button>
              <button type="button" className="tbtn " disabled>
                <span className="tbtn-c">
                  <span className="ms " aria-hidden="true" style={css("font-size: 18px;")}>{"redo"}</span>
                </span>
                <span className="tbtn-l">{tt("重做")}</span>
              </button>
              <button type="button" className="tbtn danger" disabled>
                <span className="tbtn-c">
                  <span className="ms " aria-hidden="true" style={css("font-size: 18px;")}>{"delete"}</span>
                </span>
                <span className="tbtn-l">{tt("删除")}</span>
              </button>
              {" "}
              <span style={css("width: 1px; height: 24px; background: var(--line)")}></span>
              {" "}
              <button type="button" className="tbtn ">
                <span className="tbtn-c">
                  <span className="ms " aria-hidden="true" style={css("font-size: 18px;")}>{"grid_view"}</span>
                </span>
                <span className="tbtn-l">{tt("工艺区")}</span>
              </button>
              <button type="button" className="tbtn ">
                <span className="tbtn-c">
                  <span className="ms " aria-hidden="true" style={css("font-size: 18px;")}>{"fit_screen"}</span>
                </span>
                <span className="tbtn-l">{tt("适应窗口")}</span>
              </button>
            </div>
            {" "}
            <div className="board">
              <span style={css("font-size: 13px; color: var(--faint)")}>{tt("把左边的设备拖到这里")}</span>
              {" "}
              <div style={css("position: absolute; right: 14px; top: 14px; width: 232px; padding: 10px 10px 8px; background: #fff; border-radius: 16px; box-shadow: 0 16px 40px -12px rgba(16,24,40,0.28), 0 0 0 1px rgba(16,24,40,0.06)")}>
                <div style={css("display: flex; align-items: center; justify-content: space-between; padding: 0 4px 6px")}>
                  <b style={css("font-size: 12.5px; font-weight: 600")}>{tt("管道")}</b>
                  <button type="button" title={tt("收起")} aria-label={tt("收起管道")} style={css("color: var(--muted)")}>
                    <span className="ms line" aria-hidden="true" style={css("font-size: 16px;")}>{"close_fullscreen"}</span>
                  </button>
                </div>
                {" "}
                <div style={css("display: grid; grid-template-columns: repeat(4, minmax(0, 1fr))")}>
                  <button type="button" className="psym" title={tt("拖到画布：直管")}>
                    <span className="pc">
                      <svg width="40" height="40" viewBox="0 0 40 40" aria-hidden="true">
                        <defs>
                          <lineargradient id="tH1" x1="0" y1="0" x2="0" y2="1">
                            <stop offset="0" stopColor="#727171" stopOpacity="1" />
                            <stop offset="0.26" stopColor="#727171" stopOpacity="0.35" />
                            <stop offset="0.42" stopColor="#727171" stopOpacity="0.1" />
                            <stop offset="0.5" stopColor="#727171" stopOpacity="0" />
                            <stop offset="0.58" stopColor="#727171" stopOpacity="0.1" />
                            <stop offset="0.72" stopColor="#727171" stopOpacity="0.35" />
                            <stop offset="1" stopColor="#727171" stopOpacity="1" />
                          </lineargradient>
                        </defs>
                        <rect x="4" y="15" width="32" height="10" fill="#fff" />
                        <rect x="4" y="15" width="32" height="10" fill="url(#tH1)" />
                        <rect x="4" y="15" width="32" height="10" fill="none" stroke="#000" strokeOpacity=".12" strokeWidth=".6" />
                        <rect x="2" y="13" width="3" height="14" rx="1.5" fill="#D9D9D9" stroke="#727171" strokeWidth=".8" />
                        <rect x="35" y="13" width="3" height="14" rx="1.5" fill="#D9D9D9" stroke="#727171" strokeWidth=".8" />
                      </svg>
                    </span>
                    <span className="dn">{tt("直管")}</span>
                  </button>
                  <button type="button" className="psym" title={tt("拖到画布：弯管 90°")}>
                    <span className="pc">
                      <svg width="40" height="40" viewBox="0 0 40 40" aria-hidden="true">
                        <defs>
                          <lineargradient id="tH2" x1="0" y1="0" x2="0" y2="1">
                            <stop offset="0" stopColor="#727171" stopOpacity="1" />
                            <stop offset="0.26" stopColor="#727171" stopOpacity="0.35" />
                            <stop offset="0.42" stopColor="#727171" stopOpacity="0.1" />
                            <stop offset="0.5" stopColor="#727171" stopOpacity="0" />
                            <stop offset="0.58" stopColor="#727171" stopOpacity="0.1" />
                            <stop offset="0.72" stopColor="#727171" stopOpacity="0.35" />
                            <stop offset="1" stopColor="#727171" stopOpacity="1" />
                          </lineargradient>
                          <lineargradient id="tV2" x1="0" y1="0" x2="1" y2="0">
                            <stop offset="0" stopColor="#727171" stopOpacity="1" />
                            <stop offset="0.26" stopColor="#727171" stopOpacity="0.35" />
                            <stop offset="0.42" stopColor="#727171" stopOpacity="0.1" />
                            <stop offset="0.5" stopColor="#727171" stopOpacity="0" />
                            <stop offset="0.58" stopColor="#727171" stopOpacity="0.1" />
                            <stop offset="0.72" stopColor="#727171" stopOpacity="0.35" />
                            <stop offset="1" stopColor="#727171" stopOpacity="1" />
                          </lineargradient>
                          <radialgradient id="tR2" gradientunits="userSpaceOnUse" cx="20" cy="23" r="15">
                            <stop offset="0.333" stopColor="#727171" stopOpacity="1" />
                            <stop offset="0.507" stopColor="#727171" stopOpacity="0.35" />
                            <stop offset="0.613" stopColor="#727171" stopOpacity="0.1" />
                            <stop offset="0.667" stopColor="#727171" stopOpacity="0" />
                            <stop offset="0.720" stopColor="#727171" stopOpacity="0.1" />
                            <stop offset="0.813" stopColor="#727171" stopOpacity="0.35" />
                            <stop offset="1.000" stopColor="#727171" stopOpacity="1" />
                          </radialgradient>
                        </defs>
                        <rect x="4" y="8" width="16" height="10" fill="#fff" />
                        <rect x="4" y="8" width="16" height="10" fill="url(#tH2)" />
                        <rect x="4" y="8" width="16" height="10" fill="none" stroke="#000" strokeOpacity=".12" strokeWidth=".6" />
                        <path d="M20 8A15 15 0 0 1 35 23L25 23A5 5 0 0 0 20 18Z" fill="#fff" />
                        <path d="M20 8A15 15 0 0 1 35 23L25 23A5 5 0 0 0 20 18Z" fill="url(#tR2)" />
                        <path d="M20 8A15 15 0 0 1 35 23L25 23A5 5 0 0 0 20 18Z" fill="none" stroke="#000" strokeOpacity=".12" strokeWidth=".6" />
                        <rect x="25" y="23" width="10" height="13" fill="#fff" />
                        <rect x="25" y="23" width="10" height="13" fill="url(#tV2)" />
                        <rect x="25" y="23" width="10" height="13" fill="none" stroke="#000" strokeOpacity=".12" strokeWidth=".6" />
                        <rect x="2" y="6" width="3" height="14" rx="1.5" fill="#D9D9D9" stroke="#727171" strokeWidth=".8" />
                        <rect x="23" y="35" width="14" height="3" rx="1.5" fill="#D9D9D9" stroke="#727171" strokeWidth=".8" />
                      </svg>
                    </span>
                    <span className="dn">{tt("弯管 90°")}</span>
                  </button>
                  <button type="button" className="psym" title={tt("拖到画布：Z 形")}>
                    <span className="pc">
                      <svg width="40" height="40" viewBox="0 0 40 40" aria-hidden="true">
                        <defs>
                          <lineargradient id="tH3" x1="0" y1="0" x2="0" y2="1">
                            <stop offset="0" stopColor="#727171" stopOpacity="1" />
                            <stop offset="0.26" stopColor="#727171" stopOpacity="0.35" />
                            <stop offset="0.42" stopColor="#727171" stopOpacity="0.1" />
                            <stop offset="0.5" stopColor="#727171" stopOpacity="0" />
                            <stop offset="0.58" stopColor="#727171" stopOpacity="0.1" />
                            <stop offset="0.72" stopColor="#727171" stopOpacity="0.35" />
                            <stop offset="1" stopColor="#727171" stopOpacity="1" />
                          </lineargradient>
                          <lineargradient id="tV3" x1="0" y1="0" x2="1" y2="0">
                            <stop offset="0" stopColor="#727171" stopOpacity="1" />
                            <stop offset="0.26" stopColor="#727171" stopOpacity="0.35" />
                            <stop offset="0.42" stopColor="#727171" stopOpacity="0.1" />
                            <stop offset="0.5" stopColor="#727171" stopOpacity="0" />
                            <stop offset="0.58" stopColor="#727171" stopOpacity="0.1" />
                            <stop offset="0.72" stopColor="#727171" stopOpacity="0.35" />
                            <stop offset="1" stopColor="#727171" stopOpacity="1" />
                          </lineargradient>
                          <radialgradient id="tR3a" gradientunits="userSpaceOnUse" cx="14" cy="17" r="12">
                            <stop offset="0.333" stopColor="#727171" stopOpacity="1" />
                            <stop offset="0.507" stopColor="#727171" stopOpacity="0.35" />
                            <stop offset="0.613" stopColor="#727171" stopOpacity="0.1" />
                            <stop offset="0.667" stopColor="#727171" stopOpacity="0" />
                            <stop offset="0.720" stopColor="#727171" stopOpacity="0.1" />
                            <stop offset="0.813" stopColor="#727171" stopOpacity="0.35" />
                            <stop offset="1.000" stopColor="#727171" stopOpacity="1" />
                          </radialgradient>
                          <radialgradient id="tR3b" gradientunits="userSpaceOnUse" cx="30" cy="23" r="12">
                            <stop offset="0.333" stopColor="#727171" stopOpacity="1" />
                            <stop offset="0.507" stopColor="#727171" stopOpacity="0.35" />
                            <stop offset="0.613" stopColor="#727171" stopOpacity="0.1" />
                            <stop offset="0.667" stopColor="#727171" stopOpacity="0" />
                            <stop offset="0.720" stopColor="#727171" stopOpacity="0.1" />
                            <stop offset="0.813" stopColor="#727171" stopOpacity="0.35" />
                            <stop offset="1.000" stopColor="#727171" stopOpacity="1" />
                          </radialgradient>
                        </defs>
                        <rect x="3" y="5" width="11" height="8" fill="#fff" />
                        <rect x="3" y="5" width="11" height="8" fill="url(#tH3)" />
                        <rect x="3" y="5" width="11" height="8" fill="none" stroke="#000" strokeOpacity=".12" strokeWidth=".6" />
                        <path d="M14 5A12 12 0 0 1 26 17L18 17A4 4 0 0 0 14 13Z" fill="#fff" />
                        <path d="M14 5A12 12 0 0 1 26 17L18 17A4 4 0 0 0 14 13Z" fill="url(#tR3a)" />
                        <path d="M14 5A12 12 0 0 1 26 17L18 17A4 4 0 0 0 14 13Z" fill="none" stroke="#000" strokeOpacity=".12" strokeWidth=".6" />
                        <rect x="18" y="17" width="8" height="6" fill="#fff" />
                        <rect x="18" y="17" width="8" height="6" fill="url(#tV3)" />
                        <rect x="18" y="17" width="8" height="6" fill="none" stroke="#000" strokeOpacity=".12" strokeWidth=".6" />
                        <path d="M18 23A12 12 0 0 0 30 35L30 27A4 4 0 0 1 26 23Z" fill="#fff" />
                        <path d="M18 23A12 12 0 0 0 30 35L30 27A4 4 0 0 1 26 23Z" fill="url(#tR3b)" />
                        <path d="M18 23A12 12 0 0 0 30 35L30 27A4 4 0 0 1 26 23Z" fill="none" stroke="#000" strokeOpacity=".12" strokeWidth=".6" />
                        <rect x="30" y="27" width="7" height="8" fill="#fff" />
                        <rect x="30" y="27" width="7" height="8" fill="url(#tH3)" />
                        <rect x="30" y="27" width="7" height="8" fill="none" stroke="#000" strokeOpacity=".12" strokeWidth=".6" />
                        <rect x="1.5" y="3" width="3" height="12" rx="1.5" fill="#D9D9D9" stroke="#727171" strokeWidth=".8" />
                        <rect x="36" y="25" width="3" height="12" rx="1.5" fill="#D9D9D9" stroke="#727171" strokeWidth=".8" />
                      </svg>
                    </span>
                    <span className="dn">{tt("Z 形")}</span>
                  </button>
                  <button type="button" className="psym" title={tt("拖到画布：三通")}>
                    <span className="pc">
                      <svg width="40" height="40" viewBox="0 0 40 40" aria-hidden="true">
                        <defs>
                          <lineargradient id="tH4" x1="0" y1="0" x2="0" y2="1">
                            <stop offset="0" stopColor="#727171" stopOpacity="1" />
                            <stop offset="0.26" stopColor="#727171" stopOpacity="0.35" />
                            <stop offset="0.42" stopColor="#727171" stopOpacity="0.1" />
                            <stop offset="0.5" stopColor="#727171" stopOpacity="0" />
                            <stop offset="0.58" stopColor="#727171" stopOpacity="0.1" />
                            <stop offset="0.72" stopColor="#727171" stopOpacity="0.35" />
                            <stop offset="1" stopColor="#727171" stopOpacity="1" />
                          </lineargradient>
                          <lineargradient id="tV4" x1="0" y1="0" x2="1" y2="0">
                            <stop offset="0" stopColor="#727171" stopOpacity="1" />
                            <stop offset="0.26" stopColor="#727171" stopOpacity="0.35" />
                            <stop offset="0.42" stopColor="#727171" stopOpacity="0.1" />
                            <stop offset="0.5" stopColor="#727171" stopOpacity="0" />
                            <stop offset="0.58" stopColor="#727171" stopOpacity="0.1" />
                            <stop offset="0.72" stopColor="#727171" stopOpacity="0.35" />
                            <stop offset="1" stopColor="#727171" stopOpacity="1" />
                          </lineargradient>
                        </defs>
                        <rect x="15" y="18" width="10" height="17" fill="#fff" />
                        <rect x="15" y="18" width="10" height="17" fill="url(#tV4)" />
                        <rect x="15" y="18" width="10" height="17" fill="none" stroke="#000" strokeOpacity=".12" strokeWidth=".6" />
                        <rect x="4" y="9" width="32" height="10" fill="#fff" />
                        <rect x="4" y="9" width="32" height="10" fill="url(#tH4)" />
                        <rect x="4" y="9" width="32" height="10" fill="none" stroke="#000" strokeOpacity=".12" strokeWidth=".6" />
                        <rect x="2" y="7" width="3" height="14" rx="1.5" fill="#D9D9D9" stroke="#727171" strokeWidth=".8" />
                        <rect x="35" y="7" width="3" height="14" rx="1.5" fill="#D9D9D9" stroke="#727171" strokeWidth=".8" />
                        <rect x="13" y="34" width="14" height="3" rx="1.5" fill="#D9D9D9" stroke="#727171" strokeWidth=".8" />
                      </svg>
                    </span>
                    <span className="dn">{tt("三通")}</span>
                  </button>
                </div>
                {" "}
                <div style={css("margin-top: 4px; padding: 8px 4px 2px; border-top: 1px solid var(--line-soft)")}>
                  <div style={css("font-size: 11px; color: var(--muted); padding-bottom: 4px")}>{tt("管内状态（运行时）")}</div>
                  <div style={css("display: flex; align-items: center; gap: 10px; height: 26px")}>
                    <svg width="96" height="20" viewBox="0 0 96 20" aria-hidden="true">
                      <defs>
                        <lineargradient id="tS0" x1="0" y1="0" x2="0" y2="1">
                          <stop offset="0" stopColor="#727171" stopOpacity="1" />
                          <stop offset="0.26" stopColor="#727171" stopOpacity="0.35" />
                          <stop offset="0.42" stopColor="#727171" stopOpacity="0.1" />
                          <stop offset="0.5" stopColor="#727171" stopOpacity="0" />
                          <stop offset="0.58" stopColor="#727171" stopOpacity="0.1" />
                          <stop offset="0.72" stopColor="#727171" stopOpacity="0.35" />
                          <stop offset="1" stopColor="#727171" stopOpacity="1" />
                        </lineargradient>
                        <clippath id="tC0"><rect x="4" y="4" width="88" height="12" /></clippath>
                      </defs>
                      <rect x="4" y="4" width="88" height="12" fill="#fff" />
                      <rect x="4" y="4" width="88" height="12" fill="#1EC1F4" />
                      <g clipPath="url(#tC0)">
                        <g className="pflow">
                          <circle cx="-22" cy="8" r="1.6" fill="#fff" fillOpacity=".55" />
                          <circle cx="-13" cy="12.5" r="1.1" fill="#fff" fillOpacity=".55" />
                          <circle cx="-5" cy="7" r="0.9" fill="#fff" fillOpacity=".55" />
                          <circle cx="0" cy="11" r="1.4" fill="#fff" fillOpacity=".55" />
                          <circle cx="10" cy="8" r="1.6" fill="#fff" fillOpacity=".55" />
                          <circle cx="19" cy="12.5" r="1.1" fill="#fff" fillOpacity=".55" />
                          <circle cx="27" cy="7" r="0.9" fill="#fff" fillOpacity=".55" />
                          <circle cx="32" cy="11" r="1.4" fill="#fff" fillOpacity=".55" />
                          <circle cx="42" cy="8" r="1.6" fill="#fff" fillOpacity=".55" />
                          <circle cx="51" cy="12.5" r="1.1" fill="#fff" fillOpacity=".55" />
                          <circle cx="59" cy="7" r="0.9" fill="#fff" fillOpacity=".55" />
                          <circle cx="64" cy="11" r="1.4" fill="#fff" fillOpacity=".55" />
                          <circle cx="74" cy="8" r="1.6" fill="#fff" fillOpacity=".55" />
                          <circle cx="83" cy="12.5" r="1.1" fill="#fff" fillOpacity=".55" />
                          <circle cx="91" cy="7" r="0.9" fill="#fff" fillOpacity=".55" />
                          <circle cx="96" cy="11" r="1.4" fill="#fff" fillOpacity=".55" />
                        </g>
                      </g>
                      <rect x="4" y="4" width="88" height="12" fill="url(#tS0)" />
                      <rect x="4" y="4" width="88" height="12" fill="none" stroke="#000" strokeOpacity=".12" strokeWidth=".6" />
                      <rect x="2" y="2" width="3" height="16" rx="1.5" fill="#D9D9D9" stroke="#727171" strokeWidth=".8" />
                      <rect x="91" y="2" width="3" height="16" rx="1.5" fill="#D9D9D9" stroke="#727171" strokeWidth=".8" />
                    </svg>
                    <span style={css("font-size: 12px; color: var(--text-2)")}>{tt("在流动")}</span>
                  </div>
                  <div style={css("display: flex; align-items: center; gap: 10px; height: 26px")}>
                    <svg width="96" height="20" viewBox="0 0 96 20" aria-hidden="true">
                      <defs>
                        <lineargradient id="tS1" x1="0" y1="0" x2="0" y2="1">
                          <stop offset="0" stopColor="#727171" stopOpacity="1" />
                          <stop offset="0.26" stopColor="#727171" stopOpacity="0.35" />
                          <stop offset="0.42" stopColor="#727171" stopOpacity="0.1" />
                          <stop offset="0.5" stopColor="#727171" stopOpacity="0" />
                          <stop offset="0.58" stopColor="#727171" stopOpacity="0.1" />
                          <stop offset="0.72" stopColor="#727171" stopOpacity="0.35" />
                          <stop offset="1" stopColor="#727171" stopOpacity="1" />
                        </lineargradient>
                      </defs>
                      <rect x="4" y="4" width="88" height="12" fill="#fff" />
                      <rect x="4" y="4" width="88" height="12" fill="url(#tS1)" />
                      <rect x="4" y="4" width="88" height="12" fill="none" stroke="#000" strokeOpacity=".12" strokeWidth=".6" />
                      <rect x="2" y="2" width="3" height="16" rx="1.5" fill="#D9D9D9" stroke="#727171" strokeWidth=".8" />
                      <rect x="91" y="2" width="3" height="16" rx="1.5" fill="#D9D9D9" stroke="#727171" strokeWidth=".8" />
                    </svg>
                    <span style={css("font-size: 12px; color: var(--muted)")}>{tt("停了 · 空管")}</span>
                  </div>
                  <div style={css("display: flex; align-items: center; gap: 10px; height: 26px")}>
                    <svg width="96" height="20" viewBox="0 0 96 20" aria-hidden="true" style={css("opacity: .55")}>
                      <defs>
                        <lineargradient id="tS2" x1="0" y1="0" x2="0" y2="1">
                          <stop offset="0" stopColor="#727171" stopOpacity="1" />
                          <stop offset="0.26" stopColor="#727171" stopOpacity="0.35" />
                          <stop offset="0.42" stopColor="#727171" stopOpacity="0.1" />
                          <stop offset="0.5" stopColor="#727171" stopOpacity="0" />
                          <stop offset="0.58" stopColor="#727171" stopOpacity="0.1" />
                          <stop offset="0.72" stopColor="#727171" stopOpacity="0.35" />
                          <stop offset="1" stopColor="#727171" stopOpacity="1" />
                        </lineargradient>
                      </defs>
                      <rect x="4" y="4" width="88" height="12" fill="#fff" />
                      <rect x="4" y="4" width="88" height="12" fill="#C9CDD3" />
                      <rect x="4" y="4" width="88" height="12" fill="url(#tS2)" />
                      <rect x="4" y="4" width="88" height="12" fill="none" stroke="#000" strokeOpacity=".12" strokeWidth=".6" />
                      <rect x="2" y="2" width="3" height="16" rx="1.5" fill="#D9D9D9" stroke="#727171" strokeWidth=".8" />
                      <rect x="91" y="2" width="3" height="16" rx="1.5" fill="#D9D9D9" stroke="#727171" strokeWidth=".8" />
                    </svg>
                    <span style={css("font-size: 12px; color: var(--faint)")}>{tt("通讯中断")}</span>
                  </div>
                </div>
              </div>
              {" "}
              <div style={css("position: absolute; right: 14px; bottom: 14px; display: flex; align-items: center; gap: 8px; padding: 4px; border-radius: 99px; background: #fff; box-shadow: 0 0 0 1px var(--line)")}>
                <button type="button" className="round line" style={css("width: 32px; height: 32px")} title={tt("缩小")} aria-label={tt("缩小")}>
                  <span className="ms " aria-hidden="true" style={css("font-size: 18px;")}>{"remove"}</span>
                </button>
                {" "}
                <span className="mono" style={css("font-size: 12px; font-weight: 600; width: 42px; text-align: center")}>{"100%"}</span>
                {" "}
                <button type="button" className="round line" style={css("width: 32px; height: 32px")} title={tt("放大")} aria-label={tt("放大")}>
                  <span className="ms " aria-hidden="true" style={css("font-size: 18px;")}>{"add"}</span>
                </button>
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
