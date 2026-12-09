// @ts-nocheck
// 由 tools/dc2tsx.py 从设计稿画板「Helm-MixCanvas.dc.html」生成，之后可手改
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
              <span className="muted" style={css("font-size: 12px")}>{tt("每台设备在属性框里选了不同的读数排法 · 工艺区 1 × 1")}</span>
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
              {" "}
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
                  <div style={css("margin-top: 8px; font-size: 10px; color: #7C8DB0; white-space: nowrap; display: inline-flex; align-items: center; gap: 4px")}>
                    <span style={css("width: 10px; height: 1px; background: #7C8DB0")}></span>
                    {tt("排法 · 两列清单")}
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
                  <div style={css("margin-top: 8px; font-size: 10px; color: #7C8DB0; white-space: nowrap; display: inline-flex; align-items: center; gap: 4px")}>
                    <span style={css("width: 10px; height: 1px; background: #7C8DB0")}></span>
                    {tt("排法 · 只有主读数")}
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
                  <div style={css("margin-top: 8px; font-size: 10px; color: #7C8DB0; white-space: nowrap; display: inline-flex; align-items: center; gap: 4px")}>
                    <span style={css("width: 10px; height: 1px; background: #7C8DB0")}></span>
                    {tt("排法 · 主读数 + 网格")}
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
                  <div style={css("margin-top: 8px; font-size: 10px; color: #7C8DB0; white-space: nowrap; display: inline-flex; align-items: center; gap: 4px")}>
                    <span style={css("width: 10px; height: 1px; background: #7C8DB0")}></span>
                    {tt("排法 · 一排关键数")}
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
                  <div style={css("margin-top: 8px; font-size: 10px; color: #7C8DB0; white-space: nowrap; display: inline-flex; align-items: center; gap: 4px")}>
                    <span style={css("width: 10px; height: 1px; background: #7C8DB0")}></span>
                    {tt("排法 · 侧边堆叠")}
                  </div>
                </div>
              </div>
              {" "}
              <div style={css("position: absolute; left: 14px; top: 14px; font-size: 11.5px; color: #7C8DB0; display: flex; align-items: center; gap: 6px")}>
                <span style={css("width: 14px; height: 1px; background: #7C8DB0")}></span>
                {tt("蓝灰小字是设计标注，告诉你每台设备用了哪种排法；正式界面里没有")}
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
