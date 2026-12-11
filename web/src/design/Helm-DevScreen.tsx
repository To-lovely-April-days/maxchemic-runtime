// @ts-nocheck
// 由 tools/dc2tsx.py 从设计稿画板「Helm-DevScreen.dc.html」生成，之后可手改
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
              <span className="muted" style={css("font-size: 12px")}>
                {tt("6 台设备 · 6 段管道 · 已运行")}{" "}
                <span className="mono">{"00:12:40"}</span>
              </span>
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
          <button type="button" className="orig" disabled>
            <span className="od" style={css("background: var(--green)")}>
              <span className="ms" aria-hidden="true" style={css("font-size: 15px; color: #fff")}>{"play_arrow"}</span>
            </span>
            {tt("开启")}
          </button>
          <button type="button" className="orig">
            <span className="od" style={css("background: var(--amber)")}>
              <span className="ms" aria-hidden="true" style={css("font-size: 15px; color: #fff")}>{"pause"}</span>
            </span>
            {tt("暂停")}
          </button>
          <button type="button" className="orig">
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
              <span className="muted" style={css("font-size: 12px")}>{tt("选中「碳化硅微反应器」 · 工艺区 1 × 1")}</span>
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
              <svg width="1246" height="736" viewBox="0 0 1246 736" style={css("position: absolute; left: 0; top: 0")} aria-hidden="true">
                <g>
                  <path d="M196 197 L300 197" fill="none" stroke="#6D7679" strokeWidth="12.00" />
                  <path d="M196 197 L300 197" fill="none" stroke="#62808A" strokeWidth="10.80" />
                  <path d="M196 197 L300 197" fill="none" stroke="#588A9A" strokeWidth="9.60" />
                  <path d="M196 197 L300 197" fill="none" stroke="#4D94AA" strokeWidth="8.40" />
                  <path d="M196 197 L300 197" fill="none" stroke="#439EBB" strokeWidth="7.20" />
                  <path d="M196 197 L300 197" fill="none" stroke="#38A8CB" strokeWidth="5.76" />
                  <path d="M196 197 L300 197" fill="none" stroke="#30B0D8" strokeWidth="4.32" />
                  <path d="M196 197 L300 197" fill="none" stroke="#28B7E4" strokeWidth="2.88" />
                  <path d="M196 197 L300 197" fill="none" stroke="#22BEEE" strokeWidth="1.44" />
                  <path className="bub a" d="M196 197 L300 197" fill="none" stroke="#fff" strokeOpacity=".7" strokeWidth="2.6" strokeLinecap="round" strokeDasharray="0 16" />
                  <path className="bub b" d="M196 197 L300 197" fill="none" stroke="#fff" strokeOpacity=".55" strokeWidth="1.6" strokeLinecap="round" strokeDasharray="0 12" strokeDashoffset="5" />
                  <rect x="193.5" y="187.5" width="5" height="19" rx="2.5" fill="#D9D9D9" stroke="#727171" strokeWidth=".8" />
                  <rect x="297.5" y="187.5" width="5" height="19" rx="2.5" fill="#D9D9D9" stroke="#727171" strokeWidth=".8" />
                </g>
                <g>
                  <path d="M470 200 L538 200 A22 22 0 0 1 560 222 L560 336" fill="none" stroke="#6D7679" strokeWidth="12.00" />
                  <path d="M470 200 L538 200 A22 22 0 0 1 560 222 L560 336" fill="none" stroke="#62808A" strokeWidth="10.80" />
                  <path d="M470 200 L538 200 A22 22 0 0 1 560 222 L560 336" fill="none" stroke="#588A9A" strokeWidth="9.60" />
                  <path d="M470 200 L538 200 A22 22 0 0 1 560 222 L560 336" fill="none" stroke="#4D94AA" strokeWidth="8.40" />
                  <path d="M470 200 L538 200 A22 22 0 0 1 560 222 L560 336" fill="none" stroke="#439EBB" strokeWidth="7.20" />
                  <path d="M470 200 L538 200 A22 22 0 0 1 560 222 L560 336" fill="none" stroke="#38A8CB" strokeWidth="5.76" />
                  <path d="M470 200 L538 200 A22 22 0 0 1 560 222 L560 336" fill="none" stroke="#30B0D8" strokeWidth="4.32" />
                  <path d="M470 200 L538 200 A22 22 0 0 1 560 222 L560 336" fill="none" stroke="#28B7E4" strokeWidth="2.88" />
                  <path d="M470 200 L538 200 A22 22 0 0 1 560 222 L560 336" fill="none" stroke="#22BEEE" strokeWidth="1.44" />
                  <path className="bub a" d="M470 200 L538 200 A22 22 0 0 1 560 222 L560 336" fill="none" stroke="#fff" strokeOpacity=".7" strokeWidth="2.6" strokeLinecap="round" strokeDasharray="0 16" />
                  <path className="bub b" d="M470 200 L538 200 A22 22 0 0 1 560 222 L560 336" fill="none" stroke="#fff" strokeOpacity=".55" strokeWidth="1.6" strokeLinecap="round" strokeDasharray="0 12" strokeDashoffset="5" />
                  <rect x="467.5" y="190.5" width="5" height="19" rx="2.5" fill="#D9D9D9" stroke="#727171" strokeWidth=".8" />
                </g>
                <g>
                  <path d="M210 500 L538 500 A22 22 0 0 0 560 478 L560 364" fill="none" stroke="#7B7A7A" strokeWidth="12.00" />
                  <path d="M210 500 L538 500 A22 22 0 0 0 560 478 L560 364" fill="none" stroke="#8C8C8C" strokeWidth="10.80" />
                  <path d="M210 500 L538 500 A22 22 0 0 0 560 478 L560 364" fill="none" stroke="#9E9D9D" strokeWidth="9.60" />
                  <path d="M210 500 L538 500 A22 22 0 0 0 560 478 L560 364" fill="none" stroke="#B0AFAF" strokeWidth="8.40" />
                  <path d="M210 500 L538 500 A22 22 0 0 0 560 478 L560 364" fill="none" stroke="#C1C1C1" strokeWidth="7.20" />
                  <path d="M210 500 L538 500 A22 22 0 0 0 560 478 L560 364" fill="none" stroke="#D3D3D3" strokeWidth="5.76" />
                  <path d="M210 500 L538 500 A22 22 0 0 0 560 478 L560 364" fill="none" stroke="#E0E0E0" strokeWidth="4.32" />
                  <path d="M210 500 L538 500 A22 22 0 0 0 560 478 L560 364" fill="none" stroke="#EEEDED" strokeWidth="2.88" />
                  <path d="M210 500 L538 500 A22 22 0 0 0 560 478 L560 364" fill="none" stroke="#F9F9F9" strokeWidth="1.44" />
                  <rect x="207.5" y="490.5" width="5" height="19" rx="2.5" fill="#D9D9D9" stroke="#727171" strokeWidth=".8" />
                </g>
                <g>
                  <path d="M574 350 L650 350" fill="none" stroke="#6D7679" strokeWidth="12.00" />
                  <path d="M574 350 L650 350" fill="none" stroke="#62808A" strokeWidth="10.80" />
                  <path d="M574 350 L650 350" fill="none" stroke="#588A9A" strokeWidth="9.60" />
                  <path d="M574 350 L650 350" fill="none" stroke="#4D94AA" strokeWidth="8.40" />
                  <path d="M574 350 L650 350" fill="none" stroke="#439EBB" strokeWidth="7.20" />
                  <path d="M574 350 L650 350" fill="none" stroke="#38A8CB" strokeWidth="5.76" />
                  <path d="M574 350 L650 350" fill="none" stroke="#30B0D8" strokeWidth="4.32" />
                  <path d="M574 350 L650 350" fill="none" stroke="#28B7E4" strokeWidth="2.88" />
                  <path d="M574 350 L650 350" fill="none" stroke="#22BEEE" strokeWidth="1.44" />
                  <path className="bub a" d="M574 350 L650 350" fill="none" stroke="#fff" strokeOpacity=".7" strokeWidth="2.6" strokeLinecap="round" strokeDasharray="0 16" />
                  <path className="bub b" d="M574 350 L650 350" fill="none" stroke="#fff" strokeOpacity=".55" strokeWidth="1.6" strokeLinecap="round" strokeDasharray="0 12" strokeDashoffset="5" />
                  <rect x="647.5" y="340.5" width="5" height="19" rx="2.5" fill="#D9D9D9" stroke="#727171" strokeWidth=".8" />
                </g>
                <g>
                  <path d="M830 350 L900 350" fill="none" stroke="#6D7679" strokeWidth="12.00" />
                  <path d="M830 350 L900 350" fill="none" stroke="#62808A" strokeWidth="10.80" />
                  <path d="M830 350 L900 350" fill="none" stroke="#588A9A" strokeWidth="9.60" />
                  <path d="M830 350 L900 350" fill="none" stroke="#4D94AA" strokeWidth="8.40" />
                  <path d="M830 350 L900 350" fill="none" stroke="#439EBB" strokeWidth="7.20" />
                  <path d="M830 350 L900 350" fill="none" stroke="#38A8CB" strokeWidth="5.76" />
                  <path d="M830 350 L900 350" fill="none" stroke="#30B0D8" strokeWidth="4.32" />
                  <path d="M830 350 L900 350" fill="none" stroke="#28B7E4" strokeWidth="2.88" />
                  <path d="M830 350 L900 350" fill="none" stroke="#22BEEE" strokeWidth="1.44" />
                  <path className="bub a" d="M830 350 L900 350" fill="none" stroke="#fff" strokeOpacity=".7" strokeWidth="2.6" strokeLinecap="round" strokeDasharray="0 16" />
                  <path className="bub b" d="M830 350 L900 350" fill="none" stroke="#fff" strokeOpacity=".55" strokeWidth="1.6" strokeLinecap="round" strokeDasharray="0 12" strokeDashoffset="5" />
                  <rect x="827.5" y="340.5" width="5" height="19" rx="2.5" fill="#D9D9D9" stroke="#727171" strokeWidth=".8" />
                  <rect x="897.5" y="340.5" width="5" height="19" rx="2.5" fill="#D9D9D9" stroke="#727171" strokeWidth=".8" />
                </g>
                <g opacity=".6">
                  <path d="M1080 350 L1128 350 A22 22 0 0 1 1150 372 L1150 466" fill="none" stroke="#777777" strokeWidth="12.00" />
                  <path d="M1080 350 L1128 350 A22 22 0 0 1 1150 372 L1150 466" fill="none" stroke="#828283" strokeWidth="10.80" />
                  <path d="M1080 350 L1128 350 A22 22 0 0 1 1150 372 L1150 466" fill="none" stroke="#8D8E90" strokeWidth="9.60" />
                  <path d="M1080 350 L1128 350 A22 22 0 0 1 1150 372 L1150 466" fill="none" stroke="#98999C" strokeWidth="8.40" />
                  <path d="M1080 350 L1128 350 A22 22 0 0 1 1150 372 L1150 466" fill="none" stroke="#A3A5A8" strokeWidth="7.20" />
                  <path d="M1080 350 L1128 350 A22 22 0 0 1 1150 372 L1150 466" fill="none" stroke="#AEB0B5" strokeWidth="5.76" />
                  <path d="M1080 350 L1128 350 A22 22 0 0 1 1150 372 L1150 466" fill="none" stroke="#B6B9BE" strokeWidth="4.32" />
                  <path d="M1080 350 L1128 350 A22 22 0 0 1 1150 372 L1150 466" fill="none" stroke="#BEC2C7" strokeWidth="2.88" />
                  <path d="M1080 350 L1128 350 A22 22 0 0 1 1150 372 L1150 466" fill="none" stroke="#C5C9CF" strokeWidth="1.44" />
                  <rect x="1077.5" y="340.5" width="5" height="19" rx="2.5" fill="#D9D9D9" stroke="#727171" strokeWidth=".8" />
                  <rect x="1140.5" y="463.5" width="19" height="5" rx="2.5" fill="#D9D9D9" stroke="#727171" strokeWidth=".8" />
                </g>
                <rect x="547" y="335" width="27" height="30" rx="6" fill="#E4E5E7" stroke="#727171" strokeWidth=".8" />
                <rect x="551" y="339" width="19" height="22" rx="4" fill="#F2F3F4" />
              </svg>
              {" "}
              <div style={css("position: absolute; left: 70px; top: 112px; width: 126px; height: 170px")}>
                <img src="/design/feed-2l1g.png" alt={tt("两液一气进料系统")} style={css("width: 100%; height: 100%; object-fit: contain;")} />
                <div style={css("position: absolute; left: 50%; top: calc(100% + 10px); transform: translateX(-50%); white-space: nowrap; text-align: center")}>
                  <div style={css("display: flex; align-items: center; justify-content: center; gap: 6px; font-size: 12px; color: var(--text-2)")}>
                    <span style={css("width: 8px; height: 8px; border-radius: 50%; background: var(--green)")}></span>
                    {tt("两液一气进料系统")}
                  </div>
                  <div className="mono" style={css("font-size: 11px; color: var(--muted); margin-top: 2px")}>{tt("A 液 · B 液 · N₂")}</div>
                </div>
              </div>
              <div style={css("position: absolute; left: 300px; top: 140px; width: 170px; height: 121px")}>
                <img src="/design/plunger-pump.png" alt={tt("HT-CFP100 柱塞泵")} style={css("width: 100%; height: 100%; object-fit: contain;")} />
                <div style={css("position: absolute; left: 50%; top: calc(100% + 10px); transform: translateX(-50%); white-space: nowrap; text-align: center")}>
                  <div style={css("display: flex; align-items: center; justify-content: center; gap: 6px; font-size: 12px; color: var(--text-2)")}>
                    <span style={css("width: 8px; height: 8px; border-radius: 50%; background: var(--green)")}></span>
                    {tt("HT-CFP100 柱塞泵")}
                  </div>
                  <div className="mono" style={css("font-size: 11px; color: var(--muted); margin-top: 2px")}>{"2.000 mL/min · 3.1 MPa"}</div>
                </div>
              </div>
              <div style={css("position: absolute; left: 60px; top: 434px; width: 150px; height: 132px")}>
                <img src="/design/pump8ch.png" alt={tt("八通道蠕动泵")} style={css("width: 100%; height: 100%; object-fit: contain;")} />
                <div style={css("position: absolute; left: 50%; top: calc(100% + 10px); transform: translateX(-50%); white-space: nowrap; text-align: center")}>
                  <div style={css("display: flex; align-items: center; justify-content: center; gap: 6px; font-size: 12px; color: var(--text-2)")}>
                    <span style={css("width: 8px; height: 8px; border-radius: 50%; background: var(--faint)")}></span>
                    {tt("八通道蠕动泵")}
                  </div>
                  <div className="mono" style={css("font-size: 11px; color: var(--muted); margin-top: 2px")}>{tt("停了")}</div>
                </div>
              </div>
              <div style={css("position: absolute; left: 650px; top: 271px; width: 180px; height: 158px")}>
                <span style={css("position: absolute; left: -10px; top: -10px; right: -10px; bottom: -10px; border-radius: 14px; box-shadow: inset 0 0 0 1.5px var(--ind), 0 0 0 3px rgba(59, 51, 166,0.12)")}></span>
                <img src="/design/sic-reactor.png" alt={tt("碳化硅微反应器")} style={css("width: 100%; height: 100%; object-fit: contain;")} />
                <div style={css("position: absolute; left: 50%; top: calc(100% + 10px); transform: translateX(-50%); white-space: nowrap; text-align: center")}>
                  <div style={css("display: flex; align-items: center; justify-content: center; gap: 6px; font-size: 12px; color: var(--text-2)")}>
                    <span style={css("width: 8px; height: 8px; border-radius: 50%; background: var(--green)")}></span>
                    {tt("碳化硅微反应器")}
                  </div>
                  <div className="mono" style={css("font-size: 11px; color: var(--muted); margin-top: 2px")}>{"45.2 ℃"}</div>
                </div>
              </div>
              <div style={css("position: absolute; left: 900px; top: 297px; width: 180px; height: 107px")}>
                <img src="/design/tube-furnace.png" alt={tt("管式高温炉")} style={css("width: 100%; height: 100%; object-fit: contain;")} />
                <div style={css("position: absolute; left: 50%; top: calc(100% + 10px); transform: translateX(-50%); white-space: nowrap; text-align: center")}>
                  <div style={css("display: flex; align-items: center; justify-content: center; gap: 6px; font-size: 12px; color: var(--text-2)")}>
                    <span style={css("width: 8px; height: 8px; border-radius: 50%; background: var(--green)")}></span>
                    {tt("管式高温炉")}
                  </div>
                  <div className="mono" style={css("font-size: 11px; color: var(--muted); margin-top: 2px")}>{tt("320 ℃ · 设定 320 ℃")}</div>
                </div>
              </div>
              <div style={css("position: absolute; left: 1105px; top: 466px; width: 90px; height: 149px")}>
                <img src="/design/highpreactor.png" alt={tt("高压反应釜")} style={css("width: 100%; height: 100%; object-fit: contain; opacity: .45; filter: grayscale(1);")} />
                <div style={css("position: absolute; left: 50%; top: calc(100% + 10px); transform: translateX(-50%); white-space: nowrap; text-align: center")}>
                  <div style={css("display: flex; align-items: center; justify-content: center; gap: 6px; font-size: 12px; color: var(--faint)")}>
                    <span style={css("width: 8px; height: 8px; border-radius: 50%; background: var(--faint)")}></span>
                    {tt("高压反应釜")}
                  </div>
                  <div className="mono" style={css("font-size: 11px; color: var(--faint); margin-top: 2px")}>
                    <span style={css("color: var(--amber); font-family: inherit")}>{tt("通讯中断 · 12 s 前")}</span>
                  </div>
                </div>
              </div>
              {" "}
              <button type="button" title={tt("展开管道面板")} style={css("position: absolute; right: 14px; top: 14px; height: 32px; padding: 0 12px 0 8px; display: flex; align-items: center; gap: 6px; border-radius: 99px; background: #fff; font-size: 12.5px; color: var(--text-2); box-shadow: 0 0 0 1px var(--line)")}>
                <span className="ms line" aria-hidden="true" style={css("font-size: 18px")}>{"open_in_full"}</span>
                {tt("管道")}
              </button>
              {" "}
              <div style={css("position: absolute; left: 14px; bottom: 14px; display: flex; align-items: center; gap: 16px; padding: 7px 14px; border-radius: 99px; background: #fff; box-shadow: 0 0 0 1px var(--line); font-size: 12px; color: var(--muted)")}>
                <span style={css("display: flex; align-items: center; gap: 6px")}>
                  <span style={css("width: 18px; height: 6px; border-radius: 3px; background: #1EC1F4")}></span>
                  {tt("在流动")}
                </span>
                <span style={css("display: flex; align-items: center; gap: 6px")}>
                  <span style={css("width: 18px; height: 6px; border-radius: 3px; background: #fff; box-shadow: inset 0 0 0 1px #9A9A9A")}></span>
                  {tt("空管")}
                </span>
                <span style={css("display: flex; align-items: center; gap: 6px")}>
                  <span style={css("width: 18px; height: 6px; border-radius: 3px; background: #DADDE3")}></span>
                  {tt("通讯中断")}
                </span>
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
      <div style={css("position: absolute; inset: 0; background: rgba(22,24,29,0.32); display: flex; align-items: center; justify-content: center; z-index: 50")}>
        <div className="dlgx">
          <div style={css("display: flex; align-items: center; gap: 14px; padding: 18px 22px 0")}>
            <span style={css("width: 56px; height: 56px; border-radius: 50%; background: #fff; box-shadow: inset 0 0 0 1.5px var(--edge); display: flex; align-items: center; justify-content: center; flex: none")}>
              <img src="/design/sic-reactor.png" alt="" style={css("max-width: 42px; max-height: 38px; object-fit: contain")} />
            </span>
            <div style={css("min-width: 0")}>
              <div style={css("display: flex; align-items: center; gap: 10px")}>
                <span style={css("font-size: 18px; font-weight: 600")}>{tt("碳化硅微反应器")}</span>
                <span style={css("display: inline-flex; align-items: center; gap: 6px; font-size: 12px; color: var(--text-2)")}>
                  <span style={css("width: 8px; height: 8px; border-radius: 50%; background: var(--green)")}></span>
                  {tt("已连接")}
                </span>
              </div>
              <div style={css("font-size: 12px; color: var(--muted); margin-top: 2px")}>
                {tt("进料系统集成碳化硅芯片 · ModbusRTU ·")}{" "}
                <span className="mono">{tt("COM1 · 9600 · 站号 1")}</span>
              </div>
            </div>
            <span style={css("flex: 1")}></span>
            <button type="button" className="round line" title={tt("关闭")} aria-label={tt("关闭")}>
              <span className="ms" aria-hidden="true" style={css("font-size: 20px;")}>{"close"}</span>
            </button>
          </div>
          <div style={css("padding: 6px 22px 0; border-bottom: 1px solid var(--line-soft)")}>
            <div className="tabs">
              <button type="button" className="">{tt("画布上显示")}</button>
              <button type="button" className="">{tt("调试")}</button>
              <button type="button" className="">{tt("连接设置")}</button>
              <button type="button" className="on">{tt("设备屏幕")}</button>
            </div>
          </div>
          <div style={css("flex: 1; min-height: 0; display: flex; gap: 0")}>
            <div className="col" style={css("flex: 1; padding: 18px 24px 14px; gap: 12px")}>
              <div style={css("display: flex; align-items: baseline; gap: 10px")}>
                <span className="sec" style={css("padding: 0")}>{tt("设备自己的屏幕")}</span>
                <span style={css("font-size: 12px; color: var(--muted)")}>{tt("和机器面板上看到的一样 · 布局来自驱动")}</span>
                <span style={css("flex: 1")}></span>
                <span style={css("display: inline-flex; align-items: center; gap: 6px; font-size: 12px; color: var(--muted)")}>
                  <span style={css("width: 7px; height: 7px; border-radius: 50%; background: #1D9E75")}></span>
                  {tt("每 1 s 刷新 ·")}{" "}
                  <span className="mono">{"14:43:20"}</span>
                </span>
              </div>
              <div style={css("flex: 1; min-height: 0; display: grid; grid-template-columns: 1.15fr 1fr; gap: 18px; padding: 16px 18px; border-radius: 18px; background: #fff; box-shadow: inset 0 0 0 1.5px #E2E4E9, 0 1px 0 #fff")}>
                <div>
                  <div style={css("font-size: 12px; font-weight: 600; color: var(--text-2); padding-bottom: 2px")}>{tt("温度 · 6 路")}</div>
                  <div style={css("display: grid; grid-template-columns: 54px 1fr 76px; gap: 12px; align-items: center; padding: 9px 0; border-bottom: 1px solid var(--line-soft)")}>
                    <span style={css("font-size: 12.5px; color: #C42626; font-weight: 600")}>{tt("T1 出口")}</span>
                    <div>
                      <div style={css("display: flex; align-items: baseline; gap: 4px")}>
                        <span style={css("font-family: Poppins, 'Noto Sans SC', sans-serif; font-variant-numeric: tabular-nums; letter-spacing: -0.02em; font-size: 22px; font-weight: 500; color: #C42626")}>{"82.4"}</span>
                        <span style={css("font-size: 11.5px; color: var(--muted)")}>{"℃"}</span>
                      </div>
                      <div style={css("height: 4px; border-radius: 2px; background: #EEF0F3; margin-top: 4px; position: relative")}>
                        <span style={css("position: absolute; left: 0; top: 0; bottom: 0; width: 100%; border-radius: 2px; background: #C42626")}></span>
                      </div>
                    </div>
                    <span className="mono" style={css("font-size: 11.5px; color: var(--faint); text-align: right")}>{tt("上限 80")}</span>
                  </div>
                  <div style={css("display: grid; grid-template-columns: 54px 1fr 76px; gap: 12px; align-items: center; padding: 9px 0; border-bottom: 1px solid var(--line-soft)")}>
                    <span style={css("font-size: 12.5px; color: #BA7517; font-weight: 600")}>{"T2"}</span>
                    <div>
                      <div style={css("display: flex; align-items: baseline; gap: 4px")}>
                        <span style={css("font-family: Poppins, 'Noto Sans SC', sans-serif; font-variant-numeric: tabular-nums; letter-spacing: -0.02em; font-size: 22px; font-weight: 500; color: #BA7517")}>{"74.6"}</span>
                        <span style={css("font-size: 11.5px; color: var(--muted)")}>{"℃"}</span>
                      </div>
                      <div style={css("height: 4px; border-radius: 2px; background: #EEF0F3; margin-top: 4px; position: relative")}>
                        <span style={css("position: absolute; left: 0; top: 0; bottom: 0; width: 93%; border-radius: 2px; background: #BA7517")}></span>
                      </div>
                    </div>
                    <span className="mono" style={css("font-size: 11.5px; color: var(--faint); text-align: right")}>{tt("上限 80")}</span>
                  </div>
                  <div style={css("display: grid; grid-template-columns: 54px 1fr 76px; gap: 12px; align-items: center; padding: 9px 0; border-bottom: 1px solid var(--line-soft)")}>
                    <span style={css("font-size: 12.5px; color: var(--muted); font-weight: 400")}>{"T3"}</span>
                    <div>
                      <div style={css("display: flex; align-items: baseline; gap: 4px")}>
                        <span style={css("font-family: Poppins, 'Noto Sans SC', sans-serif; font-variant-numeric: tabular-nums; letter-spacing: -0.02em; font-size: 22px; font-weight: 500; color: #16181D")}>{"45.2"}</span>
                        <span style={css("font-size: 11.5px; color: var(--muted)")}>{"℃"}</span>
                      </div>
                      <div style={css("height: 4px; border-radius: 2px; background: #EEF0F3; margin-top: 4px; position: relative")}>
                        <span style={css("position: absolute; left: 0; top: 0; bottom: 0; width: 57%; border-radius: 2px; background: #9AA1AC")}></span>
                      </div>
                    </div>
                    <span className="mono" style={css("font-size: 11.5px; color: var(--faint); text-align: right")}>{tt("上限 80")}</span>
                  </div>
                  <div style={css("display: grid; grid-template-columns: 54px 1fr 76px; gap: 12px; align-items: center; padding: 9px 0; border-bottom: 1px solid var(--line-soft)")}>
                    <span style={css("font-size: 12.5px; color: var(--muted); font-weight: 400")}>{"T4"}</span>
                    <div>
                      <div style={css("display: flex; align-items: baseline; gap: 4px")}>
                        <span style={css("font-family: Poppins, 'Noto Sans SC', sans-serif; font-variant-numeric: tabular-nums; letter-spacing: -0.02em; font-size: 22px; font-weight: 500; color: #16181D")}>{"41.0"}</span>
                        <span style={css("font-size: 11.5px; color: var(--muted)")}>{"℃"}</span>
                      </div>
                      <div style={css("height: 4px; border-radius: 2px; background: #EEF0F3; margin-top: 4px; position: relative")}>
                        <span style={css("position: absolute; left: 0; top: 0; bottom: 0; width: 51%; border-radius: 2px; background: #9AA1AC")}></span>
                      </div>
                    </div>
                    <span className="mono" style={css("font-size: 11.5px; color: var(--faint); text-align: right")}>{tt("上限 80")}</span>
                  </div>
                  <div style={css("display: grid; grid-template-columns: 54px 1fr 76px; gap: 12px; align-items: center; padding: 9px 0; border-bottom: 1px solid var(--line-soft)")}>
                    <span style={css("font-size: 12.5px; color: var(--muted); font-weight: 400")}>{"T5"}</span>
                    <div>
                      <div style={css("display: flex; align-items: baseline; gap: 4px")}>
                        <span style={css("font-family: Poppins, 'Noto Sans SC', sans-serif; font-variant-numeric: tabular-nums; letter-spacing: -0.02em; font-size: 22px; font-weight: 500; color: #16181D")}>{"38.6"}</span>
                        <span style={css("font-size: 11.5px; color: var(--muted)")}>{"℃"}</span>
                      </div>
                      <div style={css("height: 4px; border-radius: 2px; background: #EEF0F3; margin-top: 4px; position: relative")}>
                        <span style={css("position: absolute; left: 0; top: 0; bottom: 0; width: 48%; border-radius: 2px; background: #9AA1AC")}></span>
                      </div>
                    </div>
                    <span className="mono" style={css("font-size: 11.5px; color: var(--faint); text-align: right")}>{tt("上限 80")}</span>
                  </div>
                  <div style={css("display: grid; grid-template-columns: 54px 1fr 76px; gap: 12px; align-items: center; padding: 9px 0; border-bottom: 1px solid var(--line-soft)")}>
                    <span style={css("font-size: 12.5px; color: var(--muted); font-weight: 400")}>{"T6"}</span>
                    <div>
                      <div style={css("display: flex; align-items: baseline; gap: 4px")}>
                        <span style={css("font-family: Poppins, 'Noto Sans SC', sans-serif; font-variant-numeric: tabular-nums; letter-spacing: -0.02em; font-size: 22px; font-weight: 500; color: #16181D")}>{"36.2"}</span>
                        <span style={css("font-size: 11.5px; color: var(--muted)")}>{"℃"}</span>
                      </div>
                      <div style={css("height: 4px; border-radius: 2px; background: #EEF0F3; margin-top: 4px; position: relative")}>
                        <span style={css("position: absolute; left: 0; top: 0; bottom: 0; width: 45%; border-radius: 2px; background: #9AA1AC")}></span>
                      </div>
                    </div>
                    <span className="mono" style={css("font-size: 11.5px; color: var(--faint); text-align: right")}>{tt("上限 80")}</span>
                  </div>
                </div>
                <div style={css("display: flex; flex-direction: column")}>
                  <div style={css("font-size: 12px; font-weight: 600; color: var(--text-2); padding-bottom: 6px")}>{tt("背压阀")}</div>
                  <div style={css("display: grid; grid-template-columns: 1fr 1fr; gap: 10px 14px; padding-bottom: 10px; border-bottom: 1px solid var(--line-soft)")}>
                    <div>
                      <div style={css("font-size: 11.5px; color: var(--muted)")}>{tt("压力 P")}</div>
                      <div style={css("display: flex; align-items: baseline; gap: 4px")}>
                        <span style={css("font-family: Poppins, 'Noto Sans SC', sans-serif; font-variant-numeric: tabular-nums; letter-spacing: -0.02em; font-size: 22px; font-weight: 500")}>{"3.12"}</span>
                        <span style={css("font-size: 11.5px; color: var(--muted)")}>{"Bar"}</span>
                      </div>
                    </div>
                    <div>
                      <div style={css("font-size: 11.5px; color: var(--muted)")}>{tt("设定 SV")}</div>
                      <div style={css("display: flex; align-items: baseline; gap: 4px")}>
                        <span style={css("font-family: Poppins, 'Noto Sans SC', sans-serif; font-variant-numeric: tabular-nums; letter-spacing: -0.02em; font-size: 22px; font-weight: 500")}>{"3.20"}</span>
                        <span style={css("font-size: 11.5px; color: var(--muted)")}>{"Bar"}</span>
                      </div>
                    </div>
                    <div>
                      <div style={css("font-size: 11.5px; color: var(--muted)")}>{tt("开度")}</div>
                      <div style={css("display: flex; align-items: baseline; gap: 4px")}>
                        <span style={css("font-family: Poppins, 'Noto Sans SC', sans-serif; font-variant-numeric: tabular-nums; letter-spacing: -0.02em; font-size: 22px; font-weight: 500")}>{"62"}</span>
                        <span style={css("font-size: 11.5px; color: var(--muted)")}>{"%"}</span>
                      </div>
                    </div>
                    <div>
                      <div style={css("font-size: 11.5px; color: var(--muted)")}>{tt("模式")}</div>
                      <div style={css("display: flex; align-items: baseline; gap: 4px")}>
                        <span style={css("font-family: Poppins, 'Noto Sans SC', sans-serif; font-variant-numeric: tabular-nums; letter-spacing: -0.02em; font-size: 22px; font-weight: 500")}>{tt("自动")}</span>
                        <span style={css("font-size: 11.5px; color: var(--muted)")}></span>
                      </div>
                    </div>
                  </div>
                  <div style={css("font-size: 12px; font-weight: 600; color: var(--text-2); padding: 10px 0 2px")}>{tt("报警灯")}</div>
                  <div style={css("display: flex; align-items: center; gap: 8px; padding: 6px 0; font-size: 12.5px")}>
                    <span className="blink" style={css("width: 12px; height: 12px; border-radius: 50%; background: #C42626; box-shadow: 0 0 0 4px rgba(196,38,38,.15)")}></span>
                    <span style={css("color: var(--text); font-weight: 600")}>{tt("温度报警 · T1")}</span>
                  </div>
                  <div style={css("display: flex; align-items: center; gap: 8px; padding: 6px 0; font-size: 12.5px")}>
                    <span className="" style={css("width: 12px; height: 12px; border-radius: 50%; background: #E2E4E9; box-shadow: none")}></span>
                    <span style={css("color: var(--muted); font-weight: 400")}>{tt("压力报警")}</span>
                  </div>
                  <div style={css("display: flex; align-items: center; gap: 8px; padding: 6px 0; font-size: 12.5px")}>
                    <span className="" style={css("width: 12px; height: 12px; border-radius: 50%; background: #E2E4E9; box-shadow: none")}></span>
                    <span style={css("color: var(--muted); font-weight: 400")}>{tt("温度检测通讯故障")}</span>
                  </div>
                  <div style={css("display: flex; align-items: center; gap: 8px; padding: 6px 0; font-size: 12.5px")}>
                    <span className="" style={css("width: 12px; height: 12px; border-radius: 50%; background: #E2E4E9; box-shadow: none")}></span>
                    <span style={css("color: var(--muted); font-weight: 400")}>{tt("压力检测通讯故障")}</span>
                  </div>
                  <span style={css("flex: 1")}></span>
                  <div style={css("font-size: 12px; font-weight: 600; color: var(--text-2); padding: 8px 0 8px")}>{tt("面板上的按键")}</div>
                  <div style={css("display: flex; gap: 8px")}>
                    <button type="button" style={css("display: flex; flex-direction: column; align-items: center; gap: 6px; flex: 1; padding: 10px 0; border-radius: 12px; background: #fff; box-shadow: inset 0 0 0 1px var(--edge); font-size: 12px; color: var(--text)")}>
                      <span style={css("position: relative; width: 36px; height: 36px; border-radius: 50%; background: var(--text); display: inline-flex; align-items: center; justify-content: center")}>
                        <span className="ms" aria-hidden="true" style={css("font-size: 18px; color: #fff;")}>{"restart_alt"}</span>
                      </span>
                      {tt("报警复位")}
                    </button>
                    <button type="button" style={css("display: flex; flex-direction: column; align-items: center; gap: 6px; flex: 1; padding: 10px 0; border-radius: 12px; background: #fff; box-shadow: inset 0 0 0 1px var(--edge); font-size: 12px; color: var(--text)")}>
                      <span style={css("position: relative; width: 36px; height: 36px; border-radius: 50%; background: var(--text); display: inline-flex; align-items: center; justify-content: center")}>
                        <span className="ms" aria-hidden="true" style={css("font-size: 18px; color: #fff;")}>{"volume_off"}</span>
                      </span>
                      {tt("消音")}
                    </button>
                    <button type="button" disabled style={css("display: flex; flex-direction: column; align-items: center; gap: 6px; flex: 1; padding: 10px 0; border-radius: 12px; background: #fff; box-shadow: inset 0 0 0 1px var(--edge); font-size: 12px; color: var(--faint)")}>
                      <span style={css("position: relative; width: 36px; height: 36px; border-radius: 50%; background: #F2F3F6; display: inline-flex; align-items: center; justify-content: center")}>
                        <span className="ms" aria-hidden="true" style={css("font-size: 18px; color: #B4B9C2;")}>{"power_settings_new"}</span>
                        <span style={css("position: absolute; right: -4px; bottom: -4px; width: 16px; height: 16px; border-radius: 50%; background: #fff; box-shadow: 0 0 0 1px var(--edge); display: inline-flex; align-items: center; justify-content: center")}>
                          <span className="ms" aria-hidden="true" style={css("font-size: 11px; color: var(--muted);")}>{"lock"}</span>
                        </span>
                      </span>
                      {tt("背压阀 关")}
                    </button>
                  </div>
                </div>
              </div>
            </div>
            <div className="col" style={css("width: 330px; padding: 18px 22px 12px; background: var(--well); border-left: 1px solid var(--line-soft)")}>
              <div className="colh">{tt("这一页")}</div>
              <div style={css("background: #fff; border-radius: 14px; box-shadow: inset 0 0 0 1px #ECEEF2; padding: 4px 14px 12px")}>
                <div className="kv" style={css("border-top: 0")}>
                  <span>{tt("布局来自")}</span>
                  <span style={css("font-family: inherit; font-weight: 500")}>{tt("驱动 v1.4")}</span>
                </div>
                <div className="kv">
                  <span>{tt("读的命令")}</span>
                  <span style={css("font-family: inherit; font-weight: 500")}>{tt("获取所有数据")}</span>
                </div>
                <div className="kv">
                  <span>{tt("回一次包")}</span>
                  <span>{"38 ms"}</span>
                </div>
              </div>
              <div className="colh" style={css("padding-top: 18px")}>{tt("按键能不能按")}</div>
              <div style={css("background: #fff; border-radius: 14px; box-shadow: inset 0 0 0 1px #ECEEF2; padding: 10px 14px 12px; font-size: 12.5px; line-height: 1.6")}>
                {tt("按这里的键，等于在机器面板上按，会直接发给设备，并记进审计。")}
                <div style={css("margin-top: 8px; padding-top: 8px; border-top: 1px solid var(--line-soft)")}>
                  <div style={css("display: flex; gap: 6px; align-items: baseline")}>
                    <span className="ms" aria-hidden="true" style={css("font-size: 14px; color: var(--muted);")}>{"lock"}</span>
                    <span>
                      <b>{tt("背压阀 关")}</b>
                      {" "}{tt("锁住了：流程「升温后连续反应」正在用背压阀，关掉会和流程抢。")}
                    </span>
                  </div>
                  <div style={css("display: flex; gap: 6px; align-items: baseline; margin-top: 6px")}>
                    <span className="ms line" aria-hidden="true" style={css("font-size: 14px; color: var(--muted);")}>{"visibility"}</span>
                    <span>{tt("远程打开时只能看，按键都锁住。")}</span>
                  </div>
                </div>
              </div>
              <div className="colh" style={css("padding-top: 18px")}>{tt("如果驱动没有提供屏幕")}</div>
              <div style={css("font-size: 12px; color: var(--muted); line-height: 1.6")}>{tt("就按「画布上显示」里勾的参数自动排一张，不会空着。")}</div>
            </div>
          </div>
          <div style={css("display: flex; align-items: center; gap: 10px; padding: 14px 22px; border-top: 1px solid var(--line-soft)")}>
            <span style={css("font-size: 12.5px; color: var(--muted)")}>
              <span className="ms line" aria-hidden="true" style={css("font-size: 15px; color: var(--faint);")}>{"info"}</span>
              {" "}{tt("这一页只显示设备现在的样子，要改参数去「调试」")}
            </span>
            <span style={css("flex: 1")}></span>
            <button type="button" className="btn line">{tt("在大一点的窗口打开")}</button>
            <button type="button" className="btn line">{tt("关闭")}</button>
          </div>
        </div>
      </div>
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
