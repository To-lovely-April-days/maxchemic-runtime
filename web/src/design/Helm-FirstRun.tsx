// @ts-nocheck
// 由 tools/dc2tsx.py 从设计稿画板「Helm-FirstRun.dc.html」生成，之后可手改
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
          <div>
            <div style={css("font-size: 20px; font-weight: 600")}>{tt("我的项目")}</div>
            <div className="muted" style={css("font-size: 12px")}>{tt("还没有项目")}</div>
          </div>
          <span style={css("flex: 1")}></span>
          <button type="button" className="btn line">
            <span className="ms" aria-hidden="true" style={css("font-size: 18px;")}>{"upload_file"}</span>
            {tt("导入项目文件")}
          </button>
          <button type="button" className="btn primary" style={css("background: var(--text)")}>
            <span className="ms" aria-hidden="true" style={css("font-size: 18px;")}>{"add"}</span>
            {tt("新建项目")}
          </button>
        </section>
        <div style={css("flex: 1 1 auto; min-height: 0; display: flex; flex-direction: column; gap: 16px")}>
          <section className="card" style={css("flex: none")}>
            <div style={css("display: flex; align-items: baseline; gap: 10px")}>
              <h3 style={css("margin: 0")}>{tt("第一次用，按这三步来")}</h3>
              <span className="muted" style={css("font-size: 12px")}>{tt("做完一步自动打勾 · 随时可以关掉")}</span>
              <span style={css("flex: 1")}></span>
              <button type="button" className="link" style={css("font-size: 12.5px; color: var(--muted)")}>{tt("不用了，关掉")}</button>
            </div>
            <div style={css("display: flex; gap: 14px; margin-top: 14px")}>
              <div style={css("flex: 1; display: flex; gap: 12px; padding: 16px 18px; border-radius: 14px; ")}>
                <span style={css("width: 28px; height: 28px; border-radius: 50%; background: #1D9E75; display: inline-flex; align-items: center; justify-content: center; flex: none")}>
                  <span className="ms" aria-hidden="true" style={css("font-size: 17px; color: #fff;")}>{"check"}</span>
                </span>
                <div style={css("flex: 1")}>
                  <div style={css("font-size: 14px; font-weight: 600; color: var(--text)")}>{tt("设备连上了")}</div>
                  <div style={css("font-size: 12px; color: var(--muted); margin-top: 2px; line-height: 1.6")}>
                    {tt("装了 6 个驱动插件，找到 5 台设备在线。")}
                    <br />
                    {tt("少了哪台，找我们发对应的驱动插件。")}
                  </div>
                  <button type="button" className="link" style={css("font-size: 12px; color: var(--text); margin-top: 6px")}>
                    <span className="ms" aria-hidden="true" style={css("font-size: 15px;")}>{"extension"}</span>
                    {tt("看已装的驱动")}
                  </button>
                </div>
              </div>
              <div style={css("flex: 1; display: flex; gap: 12px; padding: 16px 18px; border-radius: 14px; background: #F7F8FA;")}>
                <span style={css("width: 28px; height: 28px; border-radius: 50%; background: var(--text); color: #fff; box-shadow: none; display: inline-flex; align-items: center; justify-content: center; font-size: 13px; font-weight: 600; flex: none")}>{"2"}</span>
                <div style={css("flex: 1")}>
                  <div style={css("font-size: 14px; font-weight: 600; color: var(--text)")}>{tt("画工艺")}</div>
                  <div style={css("font-size: 12px; color: var(--muted); margin-top: 2px; line-height: 1.6")}>{tt("新建一个项目，把设备从左边拖进画布，连上管路。")}</div>
                  <button type="button" className="btn primary" style={css("background: var(--text); margin-top: 10px; height: 34px")}>
                    <span className="ms" aria-hidden="true" style={css("font-size: 16px;")}>{"add"}</span>
                    {tt("新建项目")}
                  </button>
                </div>
              </div>
              <div style={css("flex: 1; display: flex; gap: 12px; padding: 16px 18px; border-radius: 14px; ")}>
                <span style={css("width: 28px; height: 28px; border-radius: 50%; background: #fff; color: var(--faint); box-shadow: inset 0 0 0 1.5px var(--edge); display: inline-flex; align-items: center; justify-content: center; font-size: 13px; font-weight: 600; flex: none")}>{"3"}</span>
                <div style={css("flex: 1")}>
                  <div style={css("font-size: 14px; font-weight: 600; color: var(--faint)")}>{tt("写第一个流程")}</div>
                  <div style={css("font-size: 12px; color: var(--muted); margin-top: 2px; line-height: 1.6")}>{tt("在流程设计里排步骤：升温、开泵、等稳定、记数据。先点「模拟跑一遍」再真跑。")}</div>
                </div>
              </div>
            </div>
          </section>
          <section className="card" style={css("flex: 1 1 auto; min-height: 0")}>
            <div style={css("display: flex; align-items: baseline; gap: 10px")}>
              <h3 style={css("margin: 0")}>{tt("也可以从示例开始")}</h3>
              <span className="muted" style={css("font-size: 12px")}>{tt("复制一份到你的项目里，设备换成你自己的")}</span>
            </div>
            <div style={css("display: flex; gap: 28px; margin-top: 16px")}>
              <div style={css("width: 360px; flex: none")}>
                <svg width="100%" height="150" viewBox="0 0 360 150" aria-hidden="true" style={css("display: block; border-radius: 12px; background: #F7F8FA")}>
                  <g fill="#fff" stroke="#C9CDD4" strokeWidth="1.2">
                    <rect x="30" y="50" width="44" height="54" rx="6" />
                    <rect x="110" y="60" width="56" height="38" rx="6" />
                    <rect x="200" y="44" width="62" height="62" rx="8" />
                    <rect x="296" y="56" width="36" height="48" rx="6" />
                  </g>
                  <g stroke="#C9CDD4" strokeWidth="2">
                    <line x1="74" y1="78" x2="110" y2="78" />
                    <line x1="166" y1="78" x2="200" y2="78" />
                    <line x1="262" y1="78" x2="296" y2="78" />
                  </g>
                </svg>
                <div style={css("font-size: 13.5px; font-weight: 600; margin-top: 10px")}>{tt("连续流加氢")}</div>
                <div style={css("font-size: 12px; color: var(--muted)")}>{tt("进料 → 柱塞泵 → 碳化硅微反应器 → 背压 · 3 个流程")}</div>
              </div>
              <div style={css("width: 360px; flex: none")}>
                <svg width="100%" height="150" viewBox="0 0 360 150" aria-hidden="true" style={css("display: block; border-radius: 12px; background: #F7F8FA")}>
                  <g fill="#fff" stroke="#C9CDD4" strokeWidth="1.2">
                    <rect x="30" y="50" width="44" height="54" rx="6" />
                    <rect x="110" y="60" width="56" height="38" rx="6" />
                    <rect x="200" y="44" width="62" height="62" rx="8" />
                    <rect x="296" y="56" width="36" height="48" rx="6" />
                  </g>
                  <g stroke="#C9CDD4" strokeWidth="2">
                    <line x1="74" y1="78" x2="110" y2="78" />
                    <line x1="166" y1="78" x2="200" y2="78" />
                    <line x1="262" y1="78" x2="296" y2="78" />
                  </g>
                </svg>
                <div style={css("font-size: 13.5px; font-weight: 600; margin-top: 10px")}>{tt("釜式合成")}</div>
                <div style={css("font-size: 12px; color: var(--muted)")}>{tt("高压反应釜 + 八通道加料 · 2 个流程")}</div>
              </div>
              <div style={css("width: 360px; flex: none")}>
                <svg width="100%" height="150" viewBox="0 0 360 150" aria-hidden="true" style={css("display: block; border-radius: 12px; background: #F7F8FA")}>
                  <g fill="#fff" stroke="#C9CDD4" strokeWidth="1.2">
                    <rect x="30" y="50" width="44" height="54" rx="6" />
                    <rect x="110" y="60" width="56" height="38" rx="6" />
                    <rect x="200" y="44" width="62" height="62" rx="8" />
                    <rect x="296" y="56" width="36" height="48" rx="6" />
                  </g>
                  <g stroke="#C9CDD4" strokeWidth="2">
                    <line x1="74" y1="78" x2="110" y2="78" />
                    <line x1="166" y1="78" x2="200" y2="78" />
                    <line x1="262" y1="78" x2="296" y2="78" />
                  </g>
                </svg>
                <div style={css("font-size: 13.5px; font-weight: 600; margin-top: 10px")}>{tt("DOE 寻优示例")}</div>
                <div style={css("font-size: 12px; color: var(--muted)")}>{tt("带一个做好的 DOE，可以先看看结果长什么样")}</div>
              </div>
            </div>
            <div style={css("font-size: 12px; color: var(--faint); margin-top: 22px")}>{tt("你自己建的项目会出现在这里。")}</div>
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
