// @ts-nocheck
// 由 tools/dc2tsx.py 从设计稿画板「Helm-DoeEdit.dc.html」生成，之后可手改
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
          <button type="button" className="round line" title={tt("返回")} aria-label={tt("返回")}>
            <span className="ms" aria-hidden="true" style={css("font-size: 20px;")}>{"arrow_back"}</span>
          </button>
          <div style={css("min-width: 0")}>
            <div className="muted" style={css("font-size: 11px")}>{tt("DOE / 升温后连续反应")}</div>
            <div style={css("display: flex; align-items: baseline; gap: 10px")}>
              <span style={css("font-size: 20px; font-weight: 600")}>{tt("找升温后连续反应的最高收率")}</span>
              <span style={css("font-size: 13px; color: #1D9E75; font-weight: 600")}>{tt("进行中")}</span>
              <span className="muted mono" style={css("font-size: 12px")}>{tt("第 9 / 20 次 · 昨天 09:10 开始")}</span>
            </div>
          </div>
          <span style={css("flex: 1")}></span>
          <div style={css("font-size: 12px; line-height: 1.75; margin-right: 8px")}>
            <div style={css("display: flex; align-items: center; gap: 6px")}>
              <span className="ms line" aria-hidden="true" style={css("font-size: 16px; color: var(--muted);")}>{"star"}</span>
              <span className="muted">{tt("最好")}</span>
              <b className="mono">{"78.4 %"}</b>
              <span className="muted">{tt("· 第 7 次")}</span>
            </div>
            <div style={css("display: flex; align-items: center; gap: 6px")}>
              <span className="ms line" aria-hidden="true" style={css("font-size: 16px; color: var(--muted);")}>{"timer"}</span>
              <span className="muted">{tt("还剩最多")}</span>
              <b className="mono">{tt("11 次 · 约 9 h 30 min")}</b>
            </div>
          </div>
          <span style={css("width: 1px; height: 28px; background: var(--line); margin: 0 2px")}></span>
          <button type="button" className="orig">
            <span className="od" style={css("background: var(--amber)")}>
              <span className="ms" aria-hidden="true" style={css("font-size: 15px; color: #fff;")}>{"pause"}</span>
            </span>
            {tt("这次做完就暂停")}
          </button>
          <button type="button" className="orig">
            <span className="od" style={css("background: var(--red)")}>
              <span className="ms" aria-hidden="true" style={css("font-size: 15px; color: #fff;")}>{"stop"}</span>
            </span>
            {tt("停止 DOE")}
          </button>
        </section>
        <div className="row" style={css("flex: 1 1 auto; min-height: 0; align-items: stretch")}>
          <section className="card" style={css("flex: 1; min-width: 0; display: flex; flex-direction: column; min-height: 0")}>
            <div style={css("display: flex; align-items: baseline; gap: 10px; margin-bottom: 6px")}>
              <h3 style={css("margin: 0")}>{tt("每一次")}</h3>
              <span className="muted" style={css("font-size: 12px")}>{tt("做完 7 次 · 1 次等填收率 · 1 次在跑 · 最多 20 次")}</span>
              <span style={css("flex: 1")}></span>
              <button type="button" className="link" style={css("color: var(--text); font-size: 12.5px")}>
                <span className="ms" aria-hidden="true" style={css("font-size: 15px;")}>{"add"}</span>
                {tt("自己加一组")}
              </button>
              <button type="button" className="link" style={css("color: var(--text); font-size: 12.5px; margin-left: 12px")}>
                <span className="ms" aria-hidden="true" style={css("font-size: 15px;")}>{"download"}</span>
                {tt("导出")}
              </button>
            </div>
            <div style={css("display: grid; grid-template-columns: 36px 52px 70px 80px 64px 56px 1fr; align-items: center; gap: 8px; height: 32px; padding: 0 10px; font-size: 11.5px; color: var(--muted); border-bottom: 1px solid var(--line)")}>
              <span>{tt("次")}</span>
              <span>{tt("怎么来")}</span>
              <span>{tt("炉温 ℃")}</span>
              <span>{tt("流速")}</span>
              <span>{tt("背压")}</span>
              <span>{tt("等待")}</span>
              <span>{tt("收率 %")}</span>
            </div>
            <div style={css("display: grid; grid-template-columns: 36px 52px 70px 80px 64px 56px 1fr; align-items: center; gap: 8px; min-height: 40px; padding: 0 10px; border-bottom: 1px solid var(--line-soft); font-size: 12.5px; ")}>
              <span className="mono" style={css("color: var(--muted)")}>{"1"}</span>
              <span style={css("color: var(--muted)")}>{tt("铺点")}</span>
              <span className="mono">{"300"}</span>
              <span className="mono">{"1.200"}</span>
              <span className="mono">{"2.40"}</span>
              <span className="mono">{"5 min"}</span>
              <span style={css("display: flex; align-items: center; gap: 6px")}>
                <b className="mono" style={css("font-size: 13px")}>{"61.2"}</b>
                <span style={css("flex: 1")}></span>
                <span style={css("width: 67px; height: 4px; border-radius: 2px; background: #D5D9DF")}></span>
              </span>
            </div>
            <div style={css("display: grid; grid-template-columns: 36px 52px 70px 80px 64px 56px 1fr; align-items: center; gap: 8px; min-height: 40px; padding: 0 10px; border-bottom: 1px solid var(--line-soft); font-size: 12.5px; ")}>
              <span className="mono" style={css("color: var(--muted)")}>{"2"}</span>
              <span style={css("color: var(--muted)")}>{tt("铺点")}</span>
              <span className="mono">{"345"}</span>
              <span className="mono">{"2.600"}</span>
              <span className="mono">{"4.10"}</span>
              <span className="mono">{"15 min"}</span>
              <span style={css("display: flex; align-items: center; gap: 6px")}>
                <b className="mono" style={css("font-size: 13px")}>{"58.7"}</b>
                <span style={css("flex: 1")}></span>
                <span style={css("width: 65px; height: 4px; border-radius: 2px; background: #D5D9DF")}></span>
              </span>
            </div>
            <div style={css("display: grid; grid-template-columns: 36px 52px 70px 80px 64px 56px 1fr; align-items: center; gap: 8px; min-height: 40px; padding: 0 10px; border-bottom: 1px solid var(--line-soft); font-size: 12.5px; ")}>
              <span className="mono" style={css("color: var(--muted)")}>{"3"}</span>
              <span style={css("color: var(--muted)")}>{tt("铺点")}</span>
              <span className="mono">{"320"}</span>
              <span className="mono">{"1.900"}</span>
              <span className="mono">{"3.30"}</span>
              <span className="mono">{"10 min"}</span>
              <span style={css("display: flex; align-items: center; gap: 6px")}>
                <b className="mono" style={css("font-size: 13px")}>{"70.4"}</b>
                <span style={css("flex: 1")}></span>
                <span style={css("width: 77px; height: 4px; border-radius: 2px; background: #D5D9DF")}></span>
              </span>
            </div>
            <div style={css("display: grid; grid-template-columns: 36px 52px 70px 80px 64px 56px 1fr; align-items: center; gap: 8px; min-height: 40px; padding: 0 10px; border-bottom: 1px solid var(--line-soft); font-size: 12.5px; ")}>
              <span className="mono" style={css("color: var(--muted)")}>{"4"}</span>
              <span style={css("color: var(--muted)")}>{tt("铺点")}</span>
              <span className="mono">{"285"}</span>
              <span className="mono">{"2.900"}</span>
              <span className="mono">{"2.20"}</span>
              <span className="mono">{"10 min"}</span>
              <span style={css("display: flex; align-items: center; gap: 6px")}>
                <b className="mono" style={css("font-size: 13px")}>{"49.8"}</b>
                <span style={css("flex: 1")}></span>
                <span style={css("width: 55px; height: 4px; border-radius: 2px; background: #D5D9DF")}></span>
              </span>
            </div>
            <div style={css("display: grid; grid-template-columns: 36px 52px 70px 80px 64px 56px 1fr; align-items: center; gap: 8px; min-height: 40px; padding: 0 10px; border-bottom: 1px solid var(--line-soft); font-size: 12.5px; ")}>
              <span className="mono" style={css("color: var(--muted)")}>{"5"}</span>
              <span style={css("color: var(--muted)")}>{tt("铺点")}</span>
              <span className="mono">{"355"}</span>
              <span className="mono">{"1.400"}</span>
              <span className="mono">{"4.70"}</span>
              <span className="mono">{"5 min"}</span>
              <span style={css("display: flex; align-items: center; gap: 6px")}>
                <b className="mono" style={css("font-size: 13px")}>{"66.1"}</b>
                <span style={css("flex: 1")}></span>
                <span style={css("width: 73px; height: 4px; border-radius: 2px; background: #D5D9DF")}></span>
              </span>
            </div>
            <div style={css("display: grid; grid-template-columns: 36px 52px 70px 80px 64px 56px 1fr; align-items: center; gap: 8px; min-height: 40px; padding: 0 10px; border-bottom: 1px solid var(--line-soft); font-size: 12.5px; ")}>
              <span className="mono" style={css("color: var(--muted)")}>{"6"}</span>
              <span style={css("color: var(--muted)")}>{tt("铺点")}</span>
              <span className="mono">{"310"}</span>
              <span className="mono">{"2.300"}</span>
              <span className="mono">{"3.90"}</span>
              <span className="mono">{"15 min"}</span>
              <span style={css("display: flex; align-items: center; gap: 6px")}>
                <b className="mono" style={css("font-size: 13px")}>{"68.0"}</b>
                <span style={css("flex: 1")}></span>
                <span style={css("width: 75px; height: 4px; border-radius: 2px; background: #D5D9DF")}></span>
              </span>
            </div>
            <div style={css("display: grid; grid-template-columns: 36px 52px 70px 80px 64px 56px 1fr; align-items: center; gap: 8px; min-height: 40px; padding: 0 10px; border-bottom: 1px solid var(--line-soft); font-size: 12.5px; background: #F7F8FA; border-radius: 8px;")}>
              <span className="mono" style={css("color: var(--muted)")}>{"7"}</span>
              <span style={css("color: var(--text)")}>{tt("模型")}</span>
              <span className="mono">{"332"}</span>
              <span className="mono">{"1.700"}</span>
              <span className="mono">{"3.60"}</span>
              <span className="mono">{"10 min"}</span>
              <span style={css("display: flex; align-items: center; gap: 6px")}>
                <b className="mono" style={css("font-size: 14px")}>{"78.4"}</b>
                <span style={css("font-size: 11px; color: var(--text); padding: 1px 6px; border-radius: 99px; box-shadow: inset 0 0 0 1px var(--text)")}>{tt("最好")}</span>
                <span style={css("flex: 1")}></span>
                <span style={css("width: 86px; height: 4px; border-radius: 2px; background: #16181D")}></span>
              </span>
            </div>
            <div style={css("display: grid; grid-template-columns: 36px 52px 70px 80px 64px 56px 1fr; align-items: center; gap: 8px; min-height: 40px; padding: 0 10px; border-bottom: 1px solid var(--line-soft); font-size: 12.5px; ")}>
              <span className="mono" style={css("color: var(--muted)")}>{"8"}</span>
              <span style={css("color: var(--text)")}>{tt("模型")}</span>
              <span className="mono">{"338"}</span>
              <span className="mono">{"1.500"}</span>
              <span className="mono">{"4.00"}</span>
              <span className="mono">{"10 min"}</span>
              <span style={css("display: flex; align-items: center; gap: 8px")}>
                <span style={css("color: #BA7517; font-size: 12px")}>{tt("等填")}</span>
                <span style={css("display: inline-flex; align-items: center; height: 28px; width: 70px; padding: 0 8px; border-radius: 8px; box-shadow: inset 0 0 0 1.5px var(--text); background: #fff; font-family: var(--mono); font-weight: 600; font-size: 12.5px")}>
                  {"72.5"}
                  <span style={css("width: 1px; height: 13px; background: var(--text); margin-left: 1px")}></span>
                </span>
                <button type="button" className="link" style={css("color: var(--text); font-size: 12px")}>{tt("填好")}</button>
              </span>
            </div>
            <div style={css("display: grid; grid-template-columns: 36px 52px 70px 80px 64px 56px 1fr; align-items: center; gap: 8px; min-height: 40px; padding: 0 10px; border-bottom: 1px solid var(--line-soft); font-size: 12.5px; ")}>
              <span className="mono" style={css("color: var(--muted)")}>{"9"}</span>
              <span style={css("color: var(--text)")}>{tt("模型")}</span>
              <span className="mono">{"326"}</span>
              <span className="mono">{"1.800"}</span>
              <span className="mono">{"3.40"}</span>
              <span className="mono">{"15 min"}</span>
              <span style={css("display: flex; align-items: center; gap: 6px; color: #1D9E75; font-size: 12px")}>
                <span style={css("width: 7px; height: 7px; border-radius: 50%; background: #1D9E75")}></span>
                {tt("在跑 · 第 6 步 · 还要约 31 min")}
              </span>
            </div>
            <div style={css("display: grid; grid-template-columns: 36px 52px 70px 80px 64px 56px 1fr; align-items: center; gap: 8px; min-height: 40px; padding: 0 10px; font-size: 12.5px; color: var(--muted)")}>
              <span className="mono">{"10"}</span>
              <span>{tt("建议")}</span>
              <span className="mono">{"340"}</span>
              <span className="mono">{"1.600"}</span>
              <span className="mono">{"3.80"}</span>
              <span className="mono">{"10 min"}</span>
              <span>
                {tt("预计")}{" "}
                <b className="mono" style={css("color: var(--text)")}>{"80.1"}</b>
                {" "}{tt("± 3.2 · 第 9 次做完接着跑")}
              </span>
            </div>
            <div style={css("display: grid; grid-template-columns: 36px 52px 70px 80px 64px 56px 1fr; gap: 8px; min-height: 30px; align-items: center; padding: 0 10px; font-size: 12px; color: var(--faint)")}>
              <span className="mono">{"11"}</span>
              <span>{"—"}</span>
            </div>
            <div style={css("display: grid; grid-template-columns: 36px 52px 70px 80px 64px 56px 1fr; gap: 8px; min-height: 30px; align-items: center; padding: 0 10px; font-size: 12px; color: var(--faint)")}>
              <span className="mono">{"12"}</span>
              <span>{"—"}</span>
            </div>
            <span style={css("flex: 1")}></span>
            <div style={css("font-size: 11.5px; color: var(--faint); padding-top: 10px; border-top: 1px solid var(--line-soft)")}>{tt("点任意一行，看那一次的完整曲线和运行记录。")}</div>
          </section>
          <div style={css("width: 560px; flex: none; display: flex; flex-direction: column; gap: 16px; min-height: 0")}>
            <section className="card" style={css("flex: none")}>
              <div style={css("display: flex; align-items: center; gap: 10px")}>
                <h3 style={css("margin: 0")}>{tt("下一组建议")}</h3>
                <span className="muted" style={css("font-size: 12px")}>{tt("第 10 次 · 模型给的")}</span>
                <span style={css("flex: 1")}></span>
                <span style={css("font-size: 12px; color: var(--muted)")}>
                  {tt("预计收率")}{" "}
                  <b className="mono" style={css("color: var(--text); font-size: 15px")}>{"80.1"}</b>
                  {" ± 3.2 %"}
                </span>
              </div>
              <div style={css("display: grid; grid-template-columns: repeat(4, 1fr); gap: 0 18px; margin-top: 8px")}>
                <div style={css("padding: 6px 0; border-bottom: 1px solid var(--line-soft)")}>
                  <div style={css("font-size: 11.5px; color: var(--muted)")}>{tt("目标炉温")}</div>
                  <div className="mono" style={css("font-size: 16px; font-weight: 600")}>
                    {"340"}
                    <span style={css("font-size: 11px; color: var(--muted); font-weight: 400")}>{" ℃"}</span>
                  </div>
                </div>
                <div style={css("padding: 6px 0; border-bottom: 1px solid var(--line-soft)")}>
                  <div style={css("font-size: 11.5px; color: var(--muted)")}>{tt("流速")}</div>
                  <div className="mono" style={css("font-size: 16px; font-weight: 600")}>
                    {"1.600"}
                    <span style={css("font-size: 11px; color: var(--muted); font-weight: 400")}>{" mL/min"}</span>
                  </div>
                </div>
                <div style={css("padding: 6px 0; border-bottom: 1px solid var(--line-soft)")}>
                  <div style={css("font-size: 11.5px; color: var(--muted)")}>{tt("背压")}</div>
                  <div className="mono" style={css("font-size: 16px; font-weight: 600")}>
                    {"3.80"}
                    <span style={css("font-size: 11px; color: var(--muted); font-weight: 400")}>{" Bar"}</span>
                  </div>
                </div>
                <div style={css("padding: 6px 0; border-bottom: 1px solid var(--line-soft)")}>
                  <div style={css("font-size: 11.5px; color: var(--muted)")}>{tt("等待时长")}</div>
                  <div className="mono" style={css("font-size: 16px; font-weight: 600")}>
                    {"10"}
                    <span style={css("font-size: 11px; color: var(--muted); font-weight: 400")}>{" min"}</span>
                  </div>
                </div>
              </div>
              <div style={css("display: flex; align-items: center; gap: 12px; margin-top: 10px; font-size: 12.5px")}>
                <span style={css("color: #BA7517")}>{tt("第 8 次还没填收率，填了以后这组建议会重新算")}</span>
                <span style={css("flex: 1")}></span>
                <button type="button" className="link" style={css("color: var(--text)")}>{tt("改一下")}</button>
                <button type="button" className="link" style={css("color: var(--text)")}>{tt("跳过这组")}</button>
              </div>
            </section>
            <section className="card" style={css("flex: 1; min-height: 0; display: flex; flex-direction: column")}>
              <div style={css("display: flex; align-items: baseline; gap: 10px")}>
                <h3 style={css("margin: 0")}>{tt("收率 · 每一次")}</h3>
                <span className="muted" style={css("font-size: 12px")}>{tt("黑线是到这一次为止最好的")}</span>
              </div>
              <svg width="520" height="150" aria-hidden="true" style={css("display: block")}>
                <line x1="34" y1="128" x2="510" y2="128" stroke="#EEF0F3" />
                <text x="28" y="132" textAnchor="end" fontSize="10" fill="#9AA1AC" fontFamily="JetBrains Mono, monospace">{"40"}</text>
                <line x1="34" y1="80" x2="510" y2="80" stroke="#EEF0F3" />
                <text x="28" y="84" textAnchor="end" fontSize="10" fill="#9AA1AC" fontFamily="JetBrains Mono, monospace">{"60"}</text>
                <line x1="34" y1="32" x2="510" y2="32" stroke="#EEF0F3" />
                <text x="28" y="35" textAnchor="end" fontSize="10" fill="#9AA1AC" fontFamily="JetBrains Mono, monospace">{"80"}</text>
                <text x="34" y="144" textAnchor="middle" fontSize="10" fill="#9AA1AC" fontFamily="JetBrains Mono, monospace">{"1"}</text>
                <text x="77" y="144" textAnchor="middle" fontSize="10" fill="#9AA1AC" fontFamily="JetBrains Mono, monospace">{"2"}</text>
                <text x="121" y="144" textAnchor="middle" fontSize="10" fill="#9AA1AC" fontFamily="JetBrains Mono, monospace">{"3"}</text>
                <text x="164" y="144" textAnchor="middle" fontSize="10" fill="#9AA1AC" fontFamily="JetBrains Mono, monospace">{"4"}</text>
                <text x="207" y="144" textAnchor="middle" fontSize="10" fill="#9AA1AC" fontFamily="JetBrains Mono, monospace">{"5"}</text>
                <text x="250" y="144" textAnchor="middle" fontSize="10" fill="#9AA1AC" fontFamily="JetBrains Mono, monospace">{"6"}</text>
                <text x="294" y="144" textAnchor="middle" fontSize="10" fill="#9AA1AC" fontFamily="JetBrains Mono, monospace">{"7"}</text>
                <text x="337" y="144" textAnchor="middle" fontSize="10" fill="#9AA1AC" fontFamily="JetBrains Mono, monospace">{"8"}</text>
                <text x="380" y="144" textAnchor="middle" fontSize="10" fill="#9AA1AC" fontFamily="JetBrains Mono, monospace">{"9"}</text>
                <text x="423" y="144" textAnchor="middle" fontSize="10" fill="#9AA1AC" fontFamily="JetBrains Mono, monospace">{"10"}</text>
                <text x="467" y="144" textAnchor="middle" fontSize="10" fill="#9AA1AC" fontFamily="JetBrains Mono, monospace">{"11"}</text>
                <text x="510" y="144" textAnchor="middle" fontSize="10" fill="#9AA1AC" fontFamily="JetBrains Mono, monospace">{"12"}</text>
                <rect x="26" y="8" width="232" height="120" fill="#F7F8FA" />
                <text x="142" y="20" textAnchor="middle" fontSize="10.5" fill="#6B7280">{tt("均匀铺开")}</text>
                <path d="M34.0,77.1 L77.3,77.1 L77.3,77.1 L120.5,77.1 L120.5,55.0 L163.8,55.0 L163.8,55.0 L207.1,55.0 L207.1,55.0 L250.4,55.0 L250.4,55.0 L293.6,55.0 L293.6,35.8 L423.5,35.8" fill="none" stroke="#16181D" strokeWidth="1.6" />
                <circle cx="34.0" cy="77.1" r="4" fill="#fff" stroke="#16181D" strokeWidth="1.5" />
                <circle cx="77.3" cy="83.1" r="4" fill="#fff" stroke="#16181D" strokeWidth="1.5" />
                <circle cx="120.5" cy="55.0" r="4" fill="#fff" stroke="#16181D" strokeWidth="1.5" />
                <circle cx="163.8" cy="104.5" r="4" fill="#fff" stroke="#16181D" strokeWidth="1.5" />
                <circle cx="207.1" cy="65.4" r="4" fill="#fff" stroke="#16181D" strokeWidth="1.5" />
                <circle cx="250.4" cy="60.8" r="4" fill="#fff" stroke="#16181D" strokeWidth="1.5" />
                <circle cx="293.6" cy="35.8" r="4" fill="#16181D" stroke="#16181D" strokeWidth="1.5" />
                <line x1="423.5" y1="24.1" x2="423.5" y2="39.4" stroke="#16181D" strokeWidth="1.2" />
                <circle cx="423.5" cy="31.8" r="5" fill="#fff" stroke="#16181D" strokeWidth="1.5" strokeDasharray="2 2" />
                <text x="432.5" y="35.8" fontSize="10.5" fill="#16181D">{tt("建议 80.1 ± 3.2")}</text>
              </svg>
              <div style={css("display: flex; align-items: baseline; gap: 10px; margin-top: 12px; padding-top: 10px; border-top: 1px solid var(--line-soft)")}>
                <h3 style={css("margin: 0; white-space: nowrap")}>{tt("模型觉得哪里好")}</h3>
                <span className="muted" style={css("font-size: 12px; white-space: nowrap")}>{tt("越深越好")}</span>
                <span style={css("flex: 1")}></span>
                <div className="seg" style={css("font-size: 12px;")}>
                  <button type="button" className="on" style={css("background: var(--text); color: #fff; box-shadow: none")}>{tt("炉温×流速")}</button>
                  <button type="button" className="" style={css("")}>{tt("炉温×背压")}</button>
                  <button type="button" className="" style={css("")}>{tt("流速×背压")}</button>
                </div>
              </div>
              <div style={css("font-size: 11px; color: var(--muted); margin: 2px 0 4px")}>{tt("背压固定 3.80 Bar、等待 10 min 时 · 空心是铺开的点，实心是模型建议的点，大圈是最好的")}</div>
              <svg width="520" height="230" aria-hidden="true" style={css("display: block")}>
                <rect x="40.0" y="8.0" width="15.0" height="11.3" fill="#16181D" fillOpacity="0.000" />
                <rect x="40.0" y="19.0" width="15.0" height="11.3" fill="#16181D" fillOpacity="0.000" />
                <rect x="40.0" y="30.0" width="15.0" height="11.3" fill="#16181D" fillOpacity="0.000" />
                <rect x="40.0" y="41.0" width="15.0" height="11.3" fill="#16181D" fillOpacity="0.000" />
                <rect x="40.0" y="52.0" width="15.0" height="11.3" fill="#16181D" fillOpacity="0.000" />
                <rect x="40.0" y="63.0" width="15.0" height="11.3" fill="#16181D" fillOpacity="0.000" />
                <rect x="40.0" y="74.0" width="15.0" height="11.3" fill="#16181D" fillOpacity="0.000" />
                <rect x="40.0" y="85.0" width="15.0" height="11.3" fill="#16181D" fillOpacity="0.005" />
                <rect x="40.0" y="96.0" width="15.0" height="11.3" fill="#16181D" fillOpacity="0.012" />
                <rect x="40.0" y="107.0" width="15.0" height="11.3" fill="#16181D" fillOpacity="0.019" />
                <rect x="40.0" y="118.0" width="15.0" height="11.3" fill="#16181D" fillOpacity="0.025" />
                <rect x="40.0" y="129.0" width="15.0" height="11.3" fill="#16181D" fillOpacity="0.032" />
                <rect x="40.0" y="140.0" width="15.0" height="11.3" fill="#16181D" fillOpacity="0.039" />
                <rect x="40.0" y="151.0" width="15.0" height="11.3" fill="#16181D" fillOpacity="0.045" />
                <rect x="40.0" y="162.0" width="15.0" height="11.3" fill="#16181D" fillOpacity="0.052" />
                <rect x="40.0" y="173.0" width="15.0" height="11.3" fill="#16181D" fillOpacity="0.058" />
                <rect x="40.0" y="184.0" width="15.0" height="11.3" fill="#16181D" fillOpacity="0.065" />
                <rect x="40.0" y="195.0" width="15.0" height="11.3" fill="#16181D" fillOpacity="0.071" />
                <rect x="54.7" y="8.0" width="15.0" height="11.3" fill="#16181D" fillOpacity="0.000" />
                <rect x="54.7" y="19.0" width="15.0" height="11.3" fill="#16181D" fillOpacity="0.000" />
                <rect x="54.7" y="30.0" width="15.0" height="11.3" fill="#16181D" fillOpacity="0.000" />
                <rect x="54.7" y="41.0" width="15.0" height="11.3" fill="#16181D" fillOpacity="0.000" />
                <rect x="54.7" y="52.0" width="15.0" height="11.3" fill="#16181D" fillOpacity="0.000" />
                <rect x="54.7" y="63.0" width="15.0" height="11.3" fill="#16181D" fillOpacity="0.000" />
                <rect x="54.7" y="74.0" width="15.0" height="11.3" fill="#16181D" fillOpacity="0.000" />
                <rect x="54.7" y="85.0" width="15.0" height="11.3" fill="#16181D" fillOpacity="0.005" />
                <rect x="54.7" y="96.0" width="15.0" height="11.3" fill="#16181D" fillOpacity="0.012" />
                <rect x="54.7" y="107.0" width="15.0" height="11.3" fill="#16181D" fillOpacity="0.019" />
                <rect x="54.7" y="118.0" width="15.0" height="11.3" fill="#16181D" fillOpacity="0.026" />
                <rect x="54.7" y="129.0" width="15.0" height="11.3" fill="#16181D" fillOpacity="0.033" />
                <rect x="54.7" y="140.0" width="15.0" height="11.3" fill="#16181D" fillOpacity="0.039" />
                <rect x="54.7" y="151.0" width="15.0" height="11.3" fill="#16181D" fillOpacity="0.046" />
                <rect x="54.7" y="162.0" width="15.0" height="11.3" fill="#16181D" fillOpacity="0.052" />
                <rect x="54.7" y="173.0" width="15.0" height="11.3" fill="#16181D" fillOpacity="0.059" />
                <rect x="54.7" y="184.0" width="15.0" height="11.3" fill="#16181D" fillOpacity="0.065" />
                <rect x="54.7" y="195.0" width="15.0" height="11.3" fill="#16181D" fillOpacity="0.072" />
                <rect x="69.4" y="8.0" width="15.0" height="11.3" fill="#16181D" fillOpacity="0.000" />
                <rect x="69.4" y="19.0" width="15.0" height="11.3" fill="#16181D" fillOpacity="0.000" />
                <rect x="69.4" y="30.0" width="15.0" height="11.3" fill="#16181D" fillOpacity="0.000" />
                <rect x="69.4" y="41.0" width="15.0" height="11.3" fill="#16181D" fillOpacity="0.000" />
                <rect x="69.4" y="52.0" width="15.0" height="11.3" fill="#16181D" fillOpacity="0.000" />
                <rect x="69.4" y="63.0" width="15.0" height="11.3" fill="#16181D" fillOpacity="0.000" />
                <rect x="69.4" y="74.0" width="15.0" height="11.3" fill="#16181D" fillOpacity="0.000" />
                <rect x="69.4" y="85.0" width="15.0" height="11.3" fill="#16181D" fillOpacity="0.006" />
                <rect x="69.4" y="96.0" width="15.0" height="11.3" fill="#16181D" fillOpacity="0.013" />
                <rect x="69.4" y="107.0" width="15.0" height="11.3" fill="#16181D" fillOpacity="0.020" />
                <rect x="69.4" y="118.0" width="15.0" height="11.3" fill="#16181D" fillOpacity="0.027" />
                <rect x="69.4" y="129.0" width="15.0" height="11.3" fill="#16181D" fillOpacity="0.033" />
                <rect x="69.4" y="140.0" width="15.0" height="11.3" fill="#16181D" fillOpacity="0.040" />
                <rect x="69.4" y="151.0" width="15.0" height="11.3" fill="#16181D" fillOpacity="0.047" />
                <rect x="69.4" y="162.0" width="15.0" height="11.3" fill="#16181D" fillOpacity="0.053" />
                <rect x="69.4" y="173.0" width="15.0" height="11.3" fill="#16181D" fillOpacity="0.059" />
                <rect x="69.4" y="184.0" width="15.0" height="11.3" fill="#16181D" fillOpacity="0.066" />
                <rect x="69.4" y="195.0" width="15.0" height="11.3" fill="#16181D" fillOpacity="0.072" />
                <rect x="84.1" y="8.0" width="15.0" height="11.3" fill="#16181D" fillOpacity="0.000" />
                <rect x="84.1" y="19.0" width="15.0" height="11.3" fill="#16181D" fillOpacity="0.000" />
                <rect x="84.1" y="30.0" width="15.0" height="11.3" fill="#16181D" fillOpacity="0.000" />
                <rect x="84.1" y="41.0" width="15.0" height="11.3" fill="#16181D" fillOpacity="0.000" />
                <rect x="84.1" y="52.0" width="15.0" height="11.3" fill="#16181D" fillOpacity="0.000" />
                <rect x="84.1" y="63.0" width="15.0" height="11.3" fill="#16181D" fillOpacity="0.000" />
                <rect x="84.1" y="74.0" width="15.0" height="11.3" fill="#16181D" fillOpacity="0.000" />
                <rect x="84.1" y="85.0" width="15.0" height="11.3" fill="#16181D" fillOpacity="0.006" />
                <rect x="84.1" y="96.0" width="15.0" height="11.3" fill="#16181D" fillOpacity="0.014" />
                <rect x="84.1" y="107.0" width="15.0" height="11.3" fill="#16181D" fillOpacity="0.021" />
                <rect x="84.1" y="118.0" width="15.0" height="11.3" fill="#16181D" fillOpacity="0.028" />
                <rect x="84.1" y="129.0" width="15.0" height="11.3" fill="#16181D" fillOpacity="0.035" />
                <rect x="84.1" y="140.0" width="15.0" height="11.3" fill="#16181D" fillOpacity="0.042" />
                <rect x="84.1" y="151.0" width="15.0" height="11.3" fill="#16181D" fillOpacity="0.048" />
                <rect x="84.1" y="162.0" width="15.0" height="11.3" fill="#16181D" fillOpacity="0.054" />
                <rect x="84.1" y="173.0" width="15.0" height="11.3" fill="#16181D" fillOpacity="0.061" />
                <rect x="84.1" y="184.0" width="15.0" height="11.3" fill="#16181D" fillOpacity="0.067" />
                <rect x="84.1" y="195.0" width="15.0" height="11.3" fill="#16181D" fillOpacity="0.073" />
                <rect x="98.8" y="8.0" width="15.0" height="11.3" fill="#16181D" fillOpacity="0.000" />
                <rect x="98.8" y="19.0" width="15.0" height="11.3" fill="#16181D" fillOpacity="0.000" />
                <rect x="98.8" y="30.0" width="15.0" height="11.3" fill="#16181D" fillOpacity="0.000" />
                <rect x="98.8" y="41.0" width="15.0" height="11.3" fill="#16181D" fillOpacity="0.000" />
                <rect x="98.8" y="52.0" width="15.0" height="11.3" fill="#16181D" fillOpacity="0.000" />
                <rect x="98.8" y="63.0" width="15.0" height="11.3" fill="#16181D" fillOpacity="0.000" />
                <rect x="98.8" y="74.0" width="15.0" height="11.3" fill="#16181D" fillOpacity="0.000" />
                <rect x="98.8" y="85.0" width="15.0" height="11.3" fill="#16181D" fillOpacity="0.007" />
                <rect x="98.8" y="96.0" width="15.0" height="11.3" fill="#16181D" fillOpacity="0.015" />
                <rect x="98.8" y="107.0" width="15.0" height="11.3" fill="#16181D" fillOpacity="0.022" />
                <rect x="98.8" y="118.0" width="15.0" height="11.3" fill="#16181D" fillOpacity="0.030" />
                <rect x="98.8" y="129.0" width="15.0" height="11.3" fill="#16181D" fillOpacity="0.037" />
                <rect x="98.8" y="140.0" width="15.0" height="11.3" fill="#16181D" fillOpacity="0.044" />
                <rect x="98.8" y="151.0" width="15.0" height="11.3" fill="#16181D" fillOpacity="0.050" />
                <rect x="98.8" y="162.0" width="15.0" height="11.3" fill="#16181D" fillOpacity="0.056" />
                <rect x="98.8" y="173.0" width="15.0" height="11.3" fill="#16181D" fillOpacity="0.062" />
                <rect x="98.8" y="184.0" width="15.0" height="11.3" fill="#16181D" fillOpacity="0.068" />
                <rect x="98.8" y="195.0" width="15.0" height="11.3" fill="#16181D" fillOpacity="0.074" />
                <rect x="113.4" y="8.0" width="15.0" height="11.3" fill="#16181D" fillOpacity="0.000" />
                <rect x="113.4" y="19.0" width="15.0" height="11.3" fill="#16181D" fillOpacity="0.000" />
                <rect x="113.4" y="30.0" width="15.0" height="11.3" fill="#16181D" fillOpacity="0.000" />
                <rect x="113.4" y="41.0" width="15.0" height="11.3" fill="#16181D" fillOpacity="0.000" />
                <rect x="113.4" y="52.0" width="15.0" height="11.3" fill="#16181D" fillOpacity="0.000" />
                <rect x="113.4" y="63.0" width="15.0" height="11.3" fill="#16181D" fillOpacity="0.000" />
                <rect x="113.4" y="74.0" width="15.0" height="11.3" fill="#16181D" fillOpacity="0.001" />
                <rect x="113.4" y="85.0" width="15.0" height="11.3" fill="#16181D" fillOpacity="0.009" />
                <rect x="113.4" y="96.0" width="15.0" height="11.3" fill="#16181D" fillOpacity="0.017" />
                <rect x="113.4" y="107.0" width="15.0" height="11.3" fill="#16181D" fillOpacity="0.025" />
                <rect x="113.4" y="118.0" width="15.0" height="11.3" fill="#16181D" fillOpacity="0.033" />
                <rect x="113.4" y="129.0" width="15.0" height="11.3" fill="#16181D" fillOpacity="0.040" />
                <rect x="113.4" y="140.0" width="15.0" height="11.3" fill="#16181D" fillOpacity="0.047" />
                <rect x="113.4" y="151.0" width="15.0" height="11.3" fill="#16181D" fillOpacity="0.054" />
                <rect x="113.4" y="162.0" width="15.0" height="11.3" fill="#16181D" fillOpacity="0.059" />
                <rect x="113.4" y="173.0" width="15.0" height="11.3" fill="#16181D" fillOpacity="0.065" />
                <rect x="113.4" y="184.0" width="15.0" height="11.3" fill="#16181D" fillOpacity="0.070" />
                <rect x="113.4" y="195.0" width="15.0" height="11.3" fill="#16181D" fillOpacity="0.075" />
                <rect x="128.1" y="8.0" width="15.0" height="11.3" fill="#16181D" fillOpacity="0.000" />
                <rect x="128.1" y="19.0" width="15.0" height="11.3" fill="#16181D" fillOpacity="0.000" />
                <rect x="128.1" y="30.0" width="15.0" height="11.3" fill="#16181D" fillOpacity="0.000" />
                <rect x="128.1" y="41.0" width="15.0" height="11.3" fill="#16181D" fillOpacity="0.000" />
                <rect x="128.1" y="52.0" width="15.0" height="11.3" fill="#16181D" fillOpacity="0.000" />
                <rect x="128.1" y="63.0" width="15.0" height="11.3" fill="#16181D" fillOpacity="0.000" />
                <rect x="128.1" y="74.0" width="15.0" height="11.3" fill="#16181D" fillOpacity="0.002" />
                <rect x="128.1" y="85.0" width="15.0" height="11.3" fill="#16181D" fillOpacity="0.011" />
                <rect x="128.1" y="96.0" width="15.0" height="11.3" fill="#16181D" fillOpacity="0.020" />
                <rect x="128.1" y="107.0" width="15.0" height="11.3" fill="#16181D" fillOpacity="0.029" />
                <rect x="128.1" y="118.0" width="15.0" height="11.3" fill="#16181D" fillOpacity="0.037" />
                <rect x="128.1" y="129.0" width="15.0" height="11.3" fill="#16181D" fillOpacity="0.045" />
                <rect x="128.1" y="140.0" width="15.0" height="11.3" fill="#16181D" fillOpacity="0.052" />
                <rect x="128.1" y="151.0" width="15.0" height="11.3" fill="#16181D" fillOpacity="0.059" />
                <rect x="128.1" y="162.0" width="15.0" height="11.3" fill="#16181D" fillOpacity="0.064" />
                <rect x="128.1" y="173.0" width="15.0" height="11.3" fill="#16181D" fillOpacity="0.069" />
                <rect x="128.1" y="184.0" width="15.0" height="11.3" fill="#16181D" fillOpacity="0.073" />
                <rect x="128.1" y="195.0" width="15.0" height="11.3" fill="#16181D" fillOpacity="0.077" />
                <rect x="142.8" y="8.0" width="15.0" height="11.3" fill="#16181D" fillOpacity="0.000" />
                <rect x="142.8" y="19.0" width="15.0" height="11.3" fill="#16181D" fillOpacity="0.000" />
                <rect x="142.8" y="30.0" width="15.0" height="11.3" fill="#16181D" fillOpacity="0.000" />
                <rect x="142.8" y="41.0" width="15.0" height="11.3" fill="#16181D" fillOpacity="0.000" />
                <rect x="142.8" y="52.0" width="15.0" height="11.3" fill="#16181D" fillOpacity="0.000" />
                <rect x="142.8" y="63.0" width="15.0" height="11.3" fill="#16181D" fillOpacity="0.000" />
                <rect x="142.8" y="74.0" width="15.0" height="11.3" fill="#16181D" fillOpacity="0.004" />
                <rect x="142.8" y="85.0" width="15.0" height="11.3" fill="#16181D" fillOpacity="0.014" />
                <rect x="142.8" y="96.0" width="15.0" height="11.3" fill="#16181D" fillOpacity="0.024" />
                <rect x="142.8" y="107.0" width="15.0" height="11.3" fill="#16181D" fillOpacity="0.034" />
                <rect x="142.8" y="118.0" width="15.0" height="11.3" fill="#16181D" fillOpacity="0.043" />
                <rect x="142.8" y="129.0" width="15.0" height="11.3" fill="#16181D" fillOpacity="0.052" />
                <rect x="142.8" y="140.0" width="15.0" height="11.3" fill="#16181D" fillOpacity="0.060" />
                <rect x="142.8" y="151.0" width="15.0" height="11.3" fill="#16181D" fillOpacity="0.066" />
                <rect x="142.8" y="162.0" width="15.0" height="11.3" fill="#16181D" fillOpacity="0.070" />
                <rect x="142.8" y="173.0" width="15.0" height="11.3" fill="#16181D" fillOpacity="0.074" />
                <rect x="142.8" y="184.0" width="15.0" height="11.3" fill="#16181D" fillOpacity="0.077" />
                <rect x="142.8" y="195.0" width="15.0" height="11.3" fill="#16181D" fillOpacity="0.081" />
                <rect x="157.5" y="8.0" width="15.0" height="11.3" fill="#16181D" fillOpacity="0.000" />
                <rect x="157.5" y="19.0" width="15.0" height="11.3" fill="#16181D" fillOpacity="0.000" />
                <rect x="157.5" y="30.0" width="15.0" height="11.3" fill="#16181D" fillOpacity="0.000" />
                <rect x="157.5" y="41.0" width="15.0" height="11.3" fill="#16181D" fillOpacity="0.000" />
                <rect x="157.5" y="52.0" width="15.0" height="11.3" fill="#16181D" fillOpacity="0.000" />
                <rect x="157.5" y="63.0" width="15.0" height="11.3" fill="#16181D" fillOpacity="0.000" />
                <rect x="157.5" y="74.0" width="15.0" height="11.3" fill="#16181D" fillOpacity="0.007" />
                <rect x="157.5" y="85.0" width="15.0" height="11.3" fill="#16181D" fillOpacity="0.018" />
                <rect x="157.5" y="96.0" width="15.0" height="11.3" fill="#16181D" fillOpacity="0.029" />
                <rect x="157.5" y="107.0" width="15.0" height="11.3" fill="#16181D" fillOpacity="0.041" />
                <rect x="157.5" y="118.0" width="15.0" height="11.3" fill="#16181D" fillOpacity="0.052" />
                <rect x="157.5" y="129.0" width="15.0" height="11.3" fill="#16181D" fillOpacity="0.062" />
                <rect x="157.5" y="140.0" width="15.0" height="11.3" fill="#16181D" fillOpacity="0.070" />
                <rect x="157.5" y="151.0" width="15.0" height="11.3" fill="#16181D" fillOpacity="0.076" />
                <rect x="157.5" y="162.0" width="15.0" height="11.3" fill="#16181D" fillOpacity="0.079" />
                <rect x="157.5" y="173.0" width="15.0" height="11.3" fill="#16181D" fillOpacity="0.082" />
                <rect x="157.5" y="184.0" width="15.0" height="11.3" fill="#16181D" fillOpacity="0.083" />
                <rect x="157.5" y="195.0" width="15.0" height="11.3" fill="#16181D" fillOpacity="0.085" />
                <rect x="172.2" y="8.0" width="15.0" height="11.3" fill="#16181D" fillOpacity="0.000" />
                <rect x="172.2" y="19.0" width="15.0" height="11.3" fill="#16181D" fillOpacity="0.000" />
                <rect x="172.2" y="30.0" width="15.0" height="11.3" fill="#16181D" fillOpacity="0.000" />
                <rect x="172.2" y="41.0" width="15.0" height="11.3" fill="#16181D" fillOpacity="0.000" />
                <rect x="172.2" y="52.0" width="15.0" height="11.3" fill="#16181D" fillOpacity="0.000" />
                <rect x="172.2" y="63.0" width="15.0" height="11.3" fill="#16181D" fillOpacity="0.000" />
                <rect x="172.2" y="74.0" width="15.0" height="11.3" fill="#16181D" fillOpacity="0.011" />
                <rect x="172.2" y="85.0" width="15.0" height="11.3" fill="#16181D" fillOpacity="0.024" />
                <rect x="172.2" y="96.0" width="15.0" height="11.3" fill="#16181D" fillOpacity="0.037" />
                <rect x="172.2" y="107.0" width="15.0" height="11.3" fill="#16181D" fillOpacity="0.051" />
                <rect x="172.2" y="118.0" width="15.0" height="11.3" fill="#16181D" fillOpacity="0.064" />
                <rect x="172.2" y="129.0" width="15.0" height="11.3" fill="#16181D" fillOpacity="0.075" />
                <rect x="172.2" y="140.0" width="15.0" height="11.3" fill="#16181D" fillOpacity="0.083" />
                <rect x="172.2" y="151.0" width="15.0" height="11.3" fill="#16181D" fillOpacity="0.089" />
                <rect x="172.2" y="162.0" width="15.0" height="11.3" fill="#16181D" fillOpacity="0.091" />
                <rect x="172.2" y="173.0" width="15.0" height="11.3" fill="#16181D" fillOpacity="0.092" />
                <rect x="172.2" y="184.0" width="15.0" height="11.3" fill="#16181D" fillOpacity="0.091" />
                <rect x="172.2" y="195.0" width="15.0" height="11.3" fill="#16181D" fillOpacity="0.091" />
                <rect x="186.9" y="8.0" width="15.0" height="11.3" fill="#16181D" fillOpacity="0.000" />
                <rect x="186.9" y="19.0" width="15.0" height="11.3" fill="#16181D" fillOpacity="0.000" />
                <rect x="186.9" y="30.0" width="15.0" height="11.3" fill="#16181D" fillOpacity="0.000" />
                <rect x="186.9" y="41.0" width="15.0" height="11.3" fill="#16181D" fillOpacity="0.000" />
                <rect x="186.9" y="52.0" width="15.0" height="11.3" fill="#16181D" fillOpacity="0.000" />
                <rect x="186.9" y="63.0" width="15.0" height="11.3" fill="#16181D" fillOpacity="0.003" />
                <rect x="186.9" y="74.0" width="15.0" height="11.3" fill="#16181D" fillOpacity="0.016" />
                <rect x="186.9" y="85.0" width="15.0" height="11.3" fill="#16181D" fillOpacity="0.031" />
                <rect x="186.9" y="96.0" width="15.0" height="11.3" fill="#16181D" fillOpacity="0.047" />
                <rect x="186.9" y="107.0" width="15.0" height="11.3" fill="#16181D" fillOpacity="0.064" />
                <rect x="186.9" y="118.0" width="15.0" height="11.3" fill="#16181D" fillOpacity="0.079" />
                <rect x="186.9" y="129.0" width="15.0" height="11.3" fill="#16181D" fillOpacity="0.092" />
                <rect x="186.9" y="140.0" width="15.0" height="11.3" fill="#16181D" fillOpacity="0.101" />
                <rect x="186.9" y="151.0" width="15.0" height="11.3" fill="#16181D" fillOpacity="0.106" />
                <rect x="186.9" y="162.0" width="15.0" height="11.3" fill="#16181D" fillOpacity="0.107" />
                <rect x="186.9" y="173.0" width="15.0" height="11.3" fill="#16181D" fillOpacity="0.105" />
                <rect x="186.9" y="184.0" width="15.0" height="11.3" fill="#16181D" fillOpacity="0.102" />
                <rect x="186.9" y="195.0" width="15.0" height="11.3" fill="#16181D" fillOpacity="0.099" />
                <rect x="201.6" y="8.0" width="15.0" height="11.3" fill="#16181D" fillOpacity="0.000" />
                <rect x="201.6" y="19.0" width="15.0" height="11.3" fill="#16181D" fillOpacity="0.000" />
                <rect x="201.6" y="30.0" width="15.0" height="11.3" fill="#16181D" fillOpacity="0.000" />
                <rect x="201.6" y="41.0" width="15.0" height="11.3" fill="#16181D" fillOpacity="0.000" />
                <rect x="201.6" y="52.0" width="15.0" height="11.3" fill="#16181D" fillOpacity="0.000" />
                <rect x="201.6" y="63.0" width="15.0" height="11.3" fill="#16181D" fillOpacity="0.007" />
                <rect x="201.6" y="74.0" width="15.0" height="11.3" fill="#16181D" fillOpacity="0.022" />
                <rect x="201.6" y="85.0" width="15.0" height="11.3" fill="#16181D" fillOpacity="0.040" />
                <rect x="201.6" y="96.0" width="15.0" height="11.3" fill="#16181D" fillOpacity="0.060" />
                <rect x="201.6" y="107.0" width="15.0" height="11.3" fill="#16181D" fillOpacity="0.080" />
                <rect x="201.6" y="118.0" width="15.0" height="11.3" fill="#16181D" fillOpacity="0.098" />
                <rect x="201.6" y="129.0" width="15.0" height="11.3" fill="#16181D" fillOpacity="0.114" />
                <rect x="201.6" y="140.0" width="15.0" height="11.3" fill="#16181D" fillOpacity="0.124" />
                <rect x="201.6" y="151.0" width="15.0" height="11.3" fill="#16181D" fillOpacity="0.128" />
                <rect x="201.6" y="162.0" width="15.0" height="11.3" fill="#16181D" fillOpacity="0.127" />
                <rect x="201.6" y="173.0" width="15.0" height="11.3" fill="#16181D" fillOpacity="0.122" />
                <rect x="201.6" y="184.0" width="15.0" height="11.3" fill="#16181D" fillOpacity="0.115" />
                <rect x="201.6" y="195.0" width="15.0" height="11.3" fill="#16181D" fillOpacity="0.109" />
                <rect x="216.2" y="8.0" width="15.0" height="11.3" fill="#16181D" fillOpacity="0.000" />
                <rect x="216.2" y="19.0" width="15.0" height="11.3" fill="#16181D" fillOpacity="0.000" />
                <rect x="216.2" y="30.0" width="15.0" height="11.3" fill="#16181D" fillOpacity="0.000" />
                <rect x="216.2" y="41.0" width="15.0" height="11.3" fill="#16181D" fillOpacity="0.000" />
                <rect x="216.2" y="52.0" width="15.0" height="11.3" fill="#16181D" fillOpacity="0.000" />
                <rect x="216.2" y="63.0" width="15.0" height="11.3" fill="#16181D" fillOpacity="0.012" />
                <rect x="216.2" y="74.0" width="15.0" height="11.3" fill="#16181D" fillOpacity="0.030" />
                <rect x="216.2" y="85.0" width="15.0" height="11.3" fill="#16181D" fillOpacity="0.051" />
                <rect x="216.2" y="96.0" width="15.0" height="11.3" fill="#16181D" fillOpacity="0.075" />
                <rect x="216.2" y="107.0" width="15.0" height="11.3" fill="#16181D" fillOpacity="0.100" />
                <rect x="216.2" y="118.0" width="15.0" height="11.3" fill="#16181D" fillOpacity="0.122" />
                <rect x="216.2" y="129.0" width="15.0" height="11.3" fill="#16181D" fillOpacity="0.140" />
                <rect x="216.2" y="140.0" width="15.0" height="11.3" fill="#16181D" fillOpacity="0.151" />
                <rect x="216.2" y="151.0" width="15.0" height="11.3" fill="#16181D" fillOpacity="0.155" />
                <rect x="216.2" y="162.0" width="15.0" height="11.3" fill="#16181D" fillOpacity="0.151" />
                <rect x="216.2" y="173.0" width="15.0" height="11.3" fill="#16181D" fillOpacity="0.143" />
                <rect x="216.2" y="184.0" width="15.0" height="11.3" fill="#16181D" fillOpacity="0.132" />
                <rect x="216.2" y="195.0" width="15.0" height="11.3" fill="#16181D" fillOpacity="0.121" />
                <rect x="230.9" y="8.0" width="15.0" height="11.3" fill="#16181D" fillOpacity="0.000" />
                <rect x="230.9" y="19.0" width="15.0" height="11.3" fill="#16181D" fillOpacity="0.000" />
                <rect x="230.9" y="30.0" width="15.0" height="11.3" fill="#16181D" fillOpacity="0.000" />
                <rect x="230.9" y="41.0" width="15.0" height="11.3" fill="#16181D" fillOpacity="0.000" />
                <rect x="230.9" y="52.0" width="15.0" height="11.3" fill="#16181D" fillOpacity="0.001" />
                <rect x="230.9" y="63.0" width="15.0" height="11.3" fill="#16181D" fillOpacity="0.018" />
                <rect x="230.9" y="74.0" width="15.0" height="11.3" fill="#16181D" fillOpacity="0.039" />
                <rect x="230.9" y="85.0" width="15.0" height="11.3" fill="#16181D" fillOpacity="0.065" />
                <rect x="230.9" y="96.0" width="15.0" height="11.3" fill="#16181D" fillOpacity="0.094" />
                <rect x="230.9" y="107.0" width="15.0" height="11.3" fill="#16181D" fillOpacity="0.123" />
                <rect x="230.9" y="118.0" width="15.0" height="11.3" fill="#16181D" fillOpacity="0.150" />
                <rect x="230.9" y="129.0" width="15.0" height="11.3" fill="#16181D" fillOpacity="0.171" />
                <rect x="230.9" y="140.0" width="15.0" height="11.3" fill="#16181D" fillOpacity="0.184" />
                <rect x="230.9" y="151.0" width="15.0" height="11.3" fill="#16181D" fillOpacity="0.187" />
                <rect x="230.9" y="162.0" width="15.0" height="11.3" fill="#16181D" fillOpacity="0.180" />
                <rect x="230.9" y="173.0" width="15.0" height="11.3" fill="#16181D" fillOpacity="0.167" />
                <rect x="230.9" y="184.0" width="15.0" height="11.3" fill="#16181D" fillOpacity="0.151" />
                <rect x="230.9" y="195.0" width="15.0" height="11.3" fill="#16181D" fillOpacity="0.135" />
                <rect x="245.6" y="8.0" width="15.0" height="11.3" fill="#16181D" fillOpacity="0.000" />
                <rect x="245.6" y="19.0" width="15.0" height="11.3" fill="#16181D" fillOpacity="0.000" />
                <rect x="245.6" y="30.0" width="15.0" height="11.3" fill="#16181D" fillOpacity="0.000" />
                <rect x="245.6" y="41.0" width="15.0" height="11.3" fill="#16181D" fillOpacity="0.000" />
                <rect x="245.6" y="52.0" width="15.0" height="11.3" fill="#16181D" fillOpacity="0.004" />
                <rect x="245.6" y="63.0" width="15.0" height="11.3" fill="#16181D" fillOpacity="0.024" />
                <rect x="245.6" y="74.0" width="15.0" height="11.3" fill="#16181D" fillOpacity="0.049" />
                <rect x="245.6" y="85.0" width="15.0" height="11.3" fill="#16181D" fillOpacity="0.080" />
                <rect x="245.6" y="96.0" width="15.0" height="11.3" fill="#16181D" fillOpacity="0.115" />
                <rect x="245.6" y="107.0" width="15.0" height="11.3" fill="#16181D" fillOpacity="0.150" />
                <rect x="245.6" y="118.0" width="15.0" height="11.3" fill="#16181D" fillOpacity="0.182" />
                <rect x="245.6" y="129.0" width="15.0" height="11.3" fill="#16181D" fillOpacity="0.207" />
                <rect x="245.6" y="140.0" width="15.0" height="11.3" fill="#16181D" fillOpacity="0.221" />
                <rect x="245.6" y="151.0" width="15.0" height="11.3" fill="#16181D" fillOpacity="0.223" />
                <rect x="245.6" y="162.0" width="15.0" height="11.3" fill="#16181D" fillOpacity="0.213" />
                <rect x="245.6" y="173.0" width="15.0" height="11.3" fill="#16181D" fillOpacity="0.195" />
                <rect x="245.6" y="184.0" width="15.0" height="11.3" fill="#16181D" fillOpacity="0.173" />
                <rect x="245.6" y="195.0" width="15.0" height="11.3" fill="#16181D" fillOpacity="0.151" />
                <rect x="260.3" y="8.0" width="15.0" height="11.3" fill="#16181D" fillOpacity="0.000" />
                <rect x="260.3" y="19.0" width="15.0" height="11.3" fill="#16181D" fillOpacity="0.000" />
                <rect x="260.3" y="30.0" width="15.0" height="11.3" fill="#16181D" fillOpacity="0.000" />
                <rect x="260.3" y="41.0" width="15.0" height="11.3" fill="#16181D" fillOpacity="0.000" />
                <rect x="260.3" y="52.0" width="15.0" height="11.3" fill="#16181D" fillOpacity="0.009" />
                <rect x="260.3" y="63.0" width="15.0" height="11.3" fill="#16181D" fillOpacity="0.032" />
                <rect x="260.3" y="74.0" width="15.0" height="11.3" fill="#16181D" fillOpacity="0.061" />
                <rect x="260.3" y="85.0" width="15.0" height="11.3" fill="#16181D" fillOpacity="0.097" />
                <rect x="260.3" y="96.0" width="15.0" height="11.3" fill="#16181D" fillOpacity="0.137" />
                <rect x="260.3" y="107.0" width="15.0" height="11.3" fill="#16181D" fillOpacity="0.179" />
                <rect x="260.3" y="118.0" width="15.0" height="11.3" fill="#16181D" fillOpacity="0.217" />
                <rect x="260.3" y="129.0" width="15.0" height="11.3" fill="#16181D" fillOpacity="0.246" />
                <rect x="260.3" y="140.0" width="15.0" height="11.3" fill="#16181D" fillOpacity="0.262" />
                <rect x="260.3" y="151.0" width="15.0" height="11.3" fill="#16181D" fillOpacity="0.263" />
                <rect x="260.3" y="162.0" width="15.0" height="11.3" fill="#16181D" fillOpacity="0.249" />
                <rect x="260.3" y="173.0" width="15.0" height="11.3" fill="#16181D" fillOpacity="0.226" />
                <rect x="260.3" y="184.0" width="15.0" height="11.3" fill="#16181D" fillOpacity="0.197" />
                <rect x="260.3" y="195.0" width="15.0" height="11.3" fill="#16181D" fillOpacity="0.169" />
                <rect x="275.0" y="8.0" width="15.0" height="11.3" fill="#16181D" fillOpacity="0.000" />
                <rect x="275.0" y="19.0" width="15.0" height="11.3" fill="#16181D" fillOpacity="0.000" />
                <rect x="275.0" y="30.0" width="15.0" height="11.3" fill="#16181D" fillOpacity="0.000" />
                <rect x="275.0" y="41.0" width="15.0" height="11.3" fill="#16181D" fillOpacity="0.000" />
                <rect x="275.0" y="52.0" width="15.0" height="11.3" fill="#16181D" fillOpacity="0.013" />
                <rect x="275.0" y="63.0" width="15.0" height="11.3" fill="#16181D" fillOpacity="0.039" />
                <rect x="275.0" y="74.0" width="15.0" height="11.3" fill="#16181D" fillOpacity="0.073" />
                <rect x="275.0" y="85.0" width="15.0" height="11.3" fill="#16181D" fillOpacity="0.114" />
                <rect x="275.0" y="96.0" width="15.0" height="11.3" fill="#16181D" fillOpacity="0.162" />
                <rect x="275.0" y="107.0" width="15.0" height="11.3" fill="#16181D" fillOpacity="0.210" />
                <rect x="275.0" y="118.0" width="15.0" height="11.3" fill="#16181D" fillOpacity="0.254" />
                <rect x="275.0" y="129.0" width="15.0" height="11.3" fill="#16181D" fillOpacity="0.288" />
                <rect x="275.0" y="140.0" width="15.0" height="11.3" fill="#16181D" fillOpacity="0.305" />
                <rect x="275.0" y="151.0" width="15.0" height="11.3" fill="#16181D" fillOpacity="0.304" />
                <rect x="275.0" y="162.0" width="15.0" height="11.3" fill="#16181D" fillOpacity="0.287" />
                <rect x="275.0" y="173.0" width="15.0" height="11.3" fill="#16181D" fillOpacity="0.258" />
                <rect x="275.0" y="184.0" width="15.0" height="11.3" fill="#16181D" fillOpacity="0.223" />
                <rect x="275.0" y="195.0" width="15.0" height="11.3" fill="#16181D" fillOpacity="0.188" />
                <rect x="289.7" y="8.0" width="15.0" height="11.3" fill="#16181D" fillOpacity="0.000" />
                <rect x="289.7" y="19.0" width="15.0" height="11.3" fill="#16181D" fillOpacity="0.000" />
                <rect x="289.7" y="30.0" width="15.0" height="11.3" fill="#16181D" fillOpacity="0.000" />
                <rect x="289.7" y="41.0" width="15.0" height="11.3" fill="#16181D" fillOpacity="0.000" />
                <rect x="289.7" y="52.0" width="15.0" height="11.3" fill="#16181D" fillOpacity="0.018" />
                <rect x="289.7" y="63.0" width="15.0" height="11.3" fill="#16181D" fillOpacity="0.047" />
                <rect x="289.7" y="74.0" width="15.0" height="11.3" fill="#16181D" fillOpacity="0.085" />
                <rect x="289.7" y="85.0" width="15.0" height="11.3" fill="#16181D" fillOpacity="0.132" />
                <rect x="289.7" y="96.0" width="15.0" height="11.3" fill="#16181D" fillOpacity="0.186" />
                <rect x="289.7" y="107.0" width="15.0" height="11.3" fill="#16181D" fillOpacity="0.241" />
                <rect x="289.7" y="118.0" width="15.0" height="11.3" fill="#16181D" fillOpacity="0.292" />
                <rect x="289.7" y="129.0" width="15.0" height="11.3" fill="#16181D" fillOpacity="0.329" />
                <rect x="289.7" y="140.0" width="15.0" height="11.3" fill="#16181D" fillOpacity="0.348" />
                <rect x="289.7" y="151.0" width="15.0" height="11.3" fill="#16181D" fillOpacity="0.346" />
                <rect x="289.7" y="162.0" width="15.0" height="11.3" fill="#16181D" fillOpacity="0.325" />
                <rect x="289.7" y="173.0" width="15.0" height="11.3" fill="#16181D" fillOpacity="0.290" />
                <rect x="289.7" y="184.0" width="15.0" height="11.3" fill="#16181D" fillOpacity="0.249" />
                <rect x="289.7" y="195.0" width="15.0" height="11.3" fill="#16181D" fillOpacity="0.207" />
                <rect x="304.4" y="8.0" width="15.0" height="11.3" fill="#16181D" fillOpacity="0.000" />
                <rect x="304.4" y="19.0" width="15.0" height="11.3" fill="#16181D" fillOpacity="0.000" />
                <rect x="304.4" y="30.0" width="15.0" height="11.3" fill="#16181D" fillOpacity="0.000" />
                <rect x="304.4" y="41.0" width="15.0" height="11.3" fill="#16181D" fillOpacity="0.000" />
                <rect x="304.4" y="52.0" width="15.0" height="11.3" fill="#16181D" fillOpacity="0.022" />
                <rect x="304.4" y="63.0" width="15.0" height="11.3" fill="#16181D" fillOpacity="0.054" />
                <rect x="304.4" y="74.0" width="15.0" height="11.3" fill="#16181D" fillOpacity="0.096" />
                <rect x="304.4" y="85.0" width="15.0" height="11.3" fill="#16181D" fillOpacity="0.149" />
                <rect x="304.4" y="96.0" width="15.0" height="11.3" fill="#16181D" fillOpacity="0.209" />
                <rect x="304.4" y="107.0" width="15.0" height="11.3" fill="#16181D" fillOpacity="0.271" />
                <rect x="304.4" y="118.0" width="15.0" height="11.3" fill="#16181D" fillOpacity="0.327" />
                <rect x="304.4" y="129.0" width="15.0" height="11.3" fill="#16181D" fillOpacity="0.368" />
                <rect x="304.4" y="140.0" width="15.0" height="11.3" fill="#16181D" fillOpacity="0.389" />
                <rect x="304.4" y="151.0" width="15.0" height="11.3" fill="#16181D" fillOpacity="0.386" />
                <rect x="304.4" y="162.0" width="15.0" height="11.3" fill="#16181D" fillOpacity="0.362" />
                <rect x="304.4" y="173.0" width="15.0" height="11.3" fill="#16181D" fillOpacity="0.321" />
                <rect x="304.4" y="184.0" width="15.0" height="11.3" fill="#16181D" fillOpacity="0.273" />
                <rect x="304.4" y="195.0" width="15.0" height="11.3" fill="#16181D" fillOpacity="0.225" />
                <rect x="319.1" y="8.0" width="15.0" height="11.3" fill="#16181D" fillOpacity="0.000" />
                <rect x="319.1" y="19.0" width="15.0" height="11.3" fill="#16181D" fillOpacity="0.000" />
                <rect x="319.1" y="30.0" width="15.0" height="11.3" fill="#16181D" fillOpacity="0.000" />
                <rect x="319.1" y="41.0" width="15.0" height="11.3" fill="#16181D" fillOpacity="0.001" />
                <rect x="319.1" y="52.0" width="15.0" height="11.3" fill="#16181D" fillOpacity="0.026" />
                <rect x="319.1" y="63.0" width="15.0" height="11.3" fill="#16181D" fillOpacity="0.061" />
                <rect x="319.1" y="74.0" width="15.0" height="11.3" fill="#16181D" fillOpacity="0.106" />
                <rect x="319.1" y="85.0" width="15.0" height="11.3" fill="#16181D" fillOpacity="0.164" />
                <rect x="319.1" y="96.0" width="15.0" height="11.3" fill="#16181D" fillOpacity="0.229" />
                <rect x="319.1" y="107.0" width="15.0" height="11.3" fill="#16181D" fillOpacity="0.297" />
                <rect x="319.1" y="118.0" width="15.0" height="11.3" fill="#16181D" fillOpacity="0.358" />
                <rect x="319.1" y="129.0" width="15.0" height="11.3" fill="#16181D" fillOpacity="0.403" />
                <rect x="319.1" y="140.0" width="15.0" height="11.3" fill="#16181D" fillOpacity="0.425" />
                <rect x="319.1" y="151.0" width="15.0" height="11.3" fill="#16181D" fillOpacity="0.421" />
                <rect x="319.1" y="162.0" width="15.0" height="11.3" fill="#16181D" fillOpacity="0.394" />
                <rect x="319.1" y="173.0" width="15.0" height="11.3" fill="#16181D" fillOpacity="0.348" />
                <rect x="319.1" y="184.0" width="15.0" height="11.3" fill="#16181D" fillOpacity="0.294" />
                <rect x="319.1" y="195.0" width="15.0" height="11.3" fill="#16181D" fillOpacity="0.241" />
                <rect x="333.8" y="8.0" width="15.0" height="11.3" fill="#16181D" fillOpacity="0.000" />
                <rect x="333.8" y="19.0" width="15.0" height="11.3" fill="#16181D" fillOpacity="0.000" />
                <rect x="333.8" y="30.0" width="15.0" height="11.3" fill="#16181D" fillOpacity="0.000" />
                <rect x="333.8" y="41.0" width="15.0" height="11.3" fill="#16181D" fillOpacity="0.003" />
                <rect x="333.8" y="52.0" width="15.0" height="11.3" fill="#16181D" fillOpacity="0.029" />
                <rect x="333.8" y="63.0" width="15.0" height="11.3" fill="#16181D" fillOpacity="0.066" />
                <rect x="333.8" y="74.0" width="15.0" height="11.3" fill="#16181D" fillOpacity="0.115" />
                <rect x="333.8" y="85.0" width="15.0" height="11.3" fill="#16181D" fillOpacity="0.176" />
                <rect x="333.8" y="96.0" width="15.0" height="11.3" fill="#16181D" fillOpacity="0.246" />
                <rect x="333.8" y="107.0" width="15.0" height="11.3" fill="#16181D" fillOpacity="0.318" />
                <rect x="333.8" y="118.0" width="15.0" height="11.3" fill="#16181D" fillOpacity="0.383" />
                <rect x="333.8" y="129.0" width="15.0" height="11.3" fill="#16181D" fillOpacity="0.431" />
                <rect x="333.8" y="140.0" width="15.0" height="11.3" fill="#16181D" fillOpacity="0.454" />
                <rect x="333.8" y="151.0" width="15.0" height="11.3" fill="#16181D" fillOpacity="0.450" />
                <rect x="333.8" y="162.0" width="15.0" height="11.3" fill="#16181D" fillOpacity="0.419" />
                <rect x="333.8" y="173.0" width="15.0" height="11.3" fill="#16181D" fillOpacity="0.370" />
                <rect x="333.8" y="184.0" width="15.0" height="11.3" fill="#16181D" fillOpacity="0.312" />
                <rect x="333.8" y="195.0" width="15.0" height="11.3" fill="#16181D" fillOpacity="0.254" />
                <rect x="348.4" y="8.0" width="15.0" height="11.3" fill="#16181D" fillOpacity="0.000" />
                <rect x="348.4" y="19.0" width="15.0" height="11.3" fill="#16181D" fillOpacity="0.000" />
                <rect x="348.4" y="30.0" width="15.0" height="11.3" fill="#16181D" fillOpacity="0.000" />
                <rect x="348.4" y="41.0" width="15.0" height="11.3" fill="#16181D" fillOpacity="0.004" />
                <rect x="348.4" y="52.0" width="15.0" height="11.3" fill="#16181D" fillOpacity="0.031" />
                <rect x="348.4" y="63.0" width="15.0" height="11.3" fill="#16181D" fillOpacity="0.069" />
                <rect x="348.4" y="74.0" width="15.0" height="11.3" fill="#16181D" fillOpacity="0.120" />
                <rect x="348.4" y="85.0" width="15.0" height="11.3" fill="#16181D" fillOpacity="0.184" />
                <rect x="348.4" y="96.0" width="15.0" height="11.3" fill="#16181D" fillOpacity="0.257" />
                <rect x="348.4" y="107.0" width="15.0" height="11.3" fill="#16181D" fillOpacity="0.332" />
                <rect x="348.4" y="118.0" width="15.0" height="11.3" fill="#16181D" fillOpacity="0.400" />
                <rect x="348.4" y="129.0" width="15.0" height="11.3" fill="#16181D" fillOpacity="0.450" />
                <rect x="348.4" y="140.0" width="15.0" height="11.3" fill="#16181D" fillOpacity="0.474" />
                <rect x="348.4" y="151.0" width="15.0" height="11.3" fill="#16181D" fillOpacity="0.469" />
                <rect x="348.4" y="162.0" width="15.0" height="11.3" fill="#16181D" fillOpacity="0.437" />
                <rect x="348.4" y="173.0" width="15.0" height="11.3" fill="#16181D" fillOpacity="0.385" />
                <rect x="348.4" y="184.0" width="15.0" height="11.3" fill="#16181D" fillOpacity="0.323" />
                <rect x="348.4" y="195.0" width="15.0" height="11.3" fill="#16181D" fillOpacity="0.263" />
                <rect x="363.1" y="8.0" width="15.0" height="11.3" fill="#16181D" fillOpacity="0.000" />
                <rect x="363.1" y="19.0" width="15.0" height="11.3" fill="#16181D" fillOpacity="0.000" />
                <rect x="363.1" y="30.0" width="15.0" height="11.3" fill="#16181D" fillOpacity="0.000" />
                <rect x="363.1" y="41.0" width="15.0" height="11.3" fill="#16181D" fillOpacity="0.005" />
                <rect x="363.1" y="52.0" width="15.0" height="11.3" fill="#16181D" fillOpacity="0.032" />
                <rect x="363.1" y="63.0" width="15.0" height="11.3" fill="#16181D" fillOpacity="0.071" />
                <rect x="363.1" y="74.0" width="15.0" height="11.3" fill="#16181D" fillOpacity="0.123" />
                <rect x="363.1" y="85.0" width="15.0" height="11.3" fill="#16181D" fillOpacity="0.188" />
                <rect x="363.1" y="96.0" width="15.0" height="11.3" fill="#16181D" fillOpacity="0.262" />
                <rect x="363.1" y="107.0" width="15.0" height="11.3" fill="#16181D" fillOpacity="0.339" />
                <rect x="363.1" y="118.0" width="15.0" height="11.3" fill="#16181D" fillOpacity="0.408" />
                <rect x="363.1" y="129.0" width="15.0" height="11.3" fill="#16181D" fillOpacity="0.459" />
                <rect x="363.1" y="140.0" width="15.0" height="11.3" fill="#16181D" fillOpacity="0.483" />
                <rect x="363.1" y="151.0" width="15.0" height="11.3" fill="#16181D" fillOpacity="0.478" />
                <rect x="363.1" y="162.0" width="15.0" height="11.3" fill="#16181D" fillOpacity="0.445" />
                <rect x="363.1" y="173.0" width="15.0" height="11.3" fill="#16181D" fillOpacity="0.392" />
                <rect x="363.1" y="184.0" width="15.0" height="11.3" fill="#16181D" fillOpacity="0.329" />
                <rect x="363.1" y="195.0" width="15.0" height="11.3" fill="#16181D" fillOpacity="0.267" />
                <rect x="377.8" y="8.0" width="15.0" height="11.3" fill="#16181D" fillOpacity="0.000" />
                <rect x="377.8" y="19.0" width="15.0" height="11.3" fill="#16181D" fillOpacity="0.000" />
                <rect x="377.8" y="30.0" width="15.0" height="11.3" fill="#16181D" fillOpacity="0.000" />
                <rect x="377.8" y="41.0" width="15.0" height="11.3" fill="#16181D" fillOpacity="0.004" />
                <rect x="377.8" y="52.0" width="15.0" height="11.3" fill="#16181D" fillOpacity="0.032" />
                <rect x="377.8" y="63.0" width="15.0" height="11.3" fill="#16181D" fillOpacity="0.070" />
                <rect x="377.8" y="74.0" width="15.0" height="11.3" fill="#16181D" fillOpacity="0.122" />
                <rect x="377.8" y="85.0" width="15.0" height="11.3" fill="#16181D" fillOpacity="0.187" />
                <rect x="377.8" y="96.0" width="15.0" height="11.3" fill="#16181D" fillOpacity="0.261" />
                <rect x="377.8" y="107.0" width="15.0" height="11.3" fill="#16181D" fillOpacity="0.337" />
                <rect x="377.8" y="118.0" width="15.0" height="11.3" fill="#16181D" fillOpacity="0.406" />
                <rect x="377.8" y="129.0" width="15.0" height="11.3" fill="#16181D" fillOpacity="0.457" />
                <rect x="377.8" y="140.0" width="15.0" height="11.3" fill="#16181D" fillOpacity="0.481" />
                <rect x="377.8" y="151.0" width="15.0" height="11.3" fill="#16181D" fillOpacity="0.476" />
                <rect x="377.8" y="162.0" width="15.0" height="11.3" fill="#16181D" fillOpacity="0.443" />
                <rect x="377.8" y="173.0" width="15.0" height="11.3" fill="#16181D" fillOpacity="0.390" />
                <rect x="377.8" y="184.0" width="15.0" height="11.3" fill="#16181D" fillOpacity="0.327" />
                <rect x="377.8" y="195.0" width="15.0" height="11.3" fill="#16181D" fillOpacity="0.266" />
                <rect x="392.5" y="8.0" width="15.0" height="11.3" fill="#16181D" fillOpacity="0.000" />
                <rect x="392.5" y="19.0" width="15.0" height="11.3" fill="#16181D" fillOpacity="0.000" />
                <rect x="392.5" y="30.0" width="15.0" height="11.3" fill="#16181D" fillOpacity="0.000" />
                <rect x="392.5" y="41.0" width="15.0" height="11.3" fill="#16181D" fillOpacity="0.004" />
                <rect x="392.5" y="52.0" width="15.0" height="11.3" fill="#16181D" fillOpacity="0.030" />
                <rect x="392.5" y="63.0" width="15.0" height="11.3" fill="#16181D" fillOpacity="0.068" />
                <rect x="392.5" y="74.0" width="15.0" height="11.3" fill="#16181D" fillOpacity="0.118" />
                <rect x="392.5" y="85.0" width="15.0" height="11.3" fill="#16181D" fillOpacity="0.181" />
                <rect x="392.5" y="96.0" width="15.0" height="11.3" fill="#16181D" fillOpacity="0.253" />
                <rect x="392.5" y="107.0" width="15.0" height="11.3" fill="#16181D" fillOpacity="0.327" />
                <rect x="392.5" y="118.0" width="15.0" height="11.3" fill="#16181D" fillOpacity="0.394" />
                <rect x="392.5" y="129.0" width="15.0" height="11.3" fill="#16181D" fillOpacity="0.444" />
                <rect x="392.5" y="140.0" width="15.0" height="11.3" fill="#16181D" fillOpacity="0.467" />
                <rect x="392.5" y="151.0" width="15.0" height="11.3" fill="#16181D" fillOpacity="0.462" />
                <rect x="392.5" y="162.0" width="15.0" height="11.3" fill="#16181D" fillOpacity="0.431" />
                <rect x="392.5" y="173.0" width="15.0" height="11.3" fill="#16181D" fillOpacity="0.380" />
                <rect x="392.5" y="184.0" width="15.0" height="11.3" fill="#16181D" fillOpacity="0.319" />
                <rect x="392.5" y="195.0" width="15.0" height="11.3" fill="#16181D" fillOpacity="0.260" />
                <rect x="407.2" y="8.0" width="15.0" height="11.3" fill="#16181D" fillOpacity="0.000" />
                <rect x="407.2" y="19.0" width="15.0" height="11.3" fill="#16181D" fillOpacity="0.000" />
                <rect x="407.2" y="30.0" width="15.0" height="11.3" fill="#16181D" fillOpacity="0.000" />
                <rect x="407.2" y="41.0" width="15.0" height="11.3" fill="#16181D" fillOpacity="0.002" />
                <rect x="407.2" y="52.0" width="15.0" height="11.3" fill="#16181D" fillOpacity="0.028" />
                <rect x="407.2" y="63.0" width="15.0" height="11.3" fill="#16181D" fillOpacity="0.064" />
                <rect x="407.2" y="74.0" width="15.0" height="11.3" fill="#16181D" fillOpacity="0.112" />
                <rect x="407.2" y="85.0" width="15.0" height="11.3" fill="#16181D" fillOpacity="0.171" />
                <rect x="407.2" y="96.0" width="15.0" height="11.3" fill="#16181D" fillOpacity="0.240" />
                <rect x="407.2" y="107.0" width="15.0" height="11.3" fill="#16181D" fillOpacity="0.310" />
                <rect x="407.2" y="118.0" width="15.0" height="11.3" fill="#16181D" fillOpacity="0.374" />
                <rect x="407.2" y="129.0" width="15.0" height="11.3" fill="#16181D" fillOpacity="0.421" />
                <rect x="407.2" y="140.0" width="15.0" height="11.3" fill="#16181D" fillOpacity="0.444" />
                <rect x="407.2" y="151.0" width="15.0" height="11.3" fill="#16181D" fillOpacity="0.439" />
                <rect x="407.2" y="162.0" width="15.0" height="11.3" fill="#16181D" fillOpacity="0.410" />
                <rect x="407.2" y="173.0" width="15.0" height="11.3" fill="#16181D" fillOpacity="0.362" />
                <rect x="407.2" y="184.0" width="15.0" height="11.3" fill="#16181D" fillOpacity="0.305" />
                <rect x="407.2" y="195.0" width="15.0" height="11.3" fill="#16181D" fillOpacity="0.249" />
                <rect x="421.9" y="8.0" width="15.0" height="11.3" fill="#16181D" fillOpacity="0.000" />
                <rect x="421.9" y="19.0" width="15.0" height="11.3" fill="#16181D" fillOpacity="0.000" />
                <rect x="421.9" y="30.0" width="15.0" height="11.3" fill="#16181D" fillOpacity="0.000" />
                <rect x="421.9" y="41.0" width="15.0" height="11.3" fill="#16181D" fillOpacity="0.000" />
                <rect x="421.9" y="52.0" width="15.0" height="11.3" fill="#16181D" fillOpacity="0.025" />
                <rect x="421.9" y="63.0" width="15.0" height="11.3" fill="#16181D" fillOpacity="0.058" />
                <rect x="421.9" y="74.0" width="15.0" height="11.3" fill="#16181D" fillOpacity="0.103" />
                <rect x="421.9" y="85.0" width="15.0" height="11.3" fill="#16181D" fillOpacity="0.158" />
                <rect x="421.9" y="96.0" width="15.0" height="11.3" fill="#16181D" fillOpacity="0.222" />
                <rect x="421.9" y="107.0" width="15.0" height="11.3" fill="#16181D" fillOpacity="0.287" />
                <rect x="421.9" y="118.0" width="15.0" height="11.3" fill="#16181D" fillOpacity="0.346" />
                <rect x="421.9" y="129.0" width="15.0" height="11.3" fill="#16181D" fillOpacity="0.390" />
                <rect x="421.9" y="140.0" width="15.0" height="11.3" fill="#16181D" fillOpacity="0.412" />
                <rect x="421.9" y="151.0" width="15.0" height="11.3" fill="#16181D" fillOpacity="0.408" />
                <rect x="421.9" y="162.0" width="15.0" height="11.3" fill="#16181D" fillOpacity="0.381" />
                <rect x="421.9" y="173.0" width="15.0" height="11.3" fill="#16181D" fillOpacity="0.338" />
                <rect x="421.9" y="184.0" width="15.0" height="11.3" fill="#16181D" fillOpacity="0.286" />
                <rect x="421.9" y="195.0" width="15.0" height="11.3" fill="#16181D" fillOpacity="0.235" />
                <rect x="436.6" y="8.0" width="15.0" height="11.3" fill="#16181D" fillOpacity="0.000" />
                <rect x="436.6" y="19.0" width="15.0" height="11.3" fill="#16181D" fillOpacity="0.000" />
                <rect x="436.6" y="30.0" width="15.0" height="11.3" fill="#16181D" fillOpacity="0.000" />
                <rect x="436.6" y="41.0" width="15.0" height="11.3" fill="#16181D" fillOpacity="0.000" />
                <rect x="436.6" y="52.0" width="15.0" height="11.3" fill="#16181D" fillOpacity="0.020" />
                <rect x="436.6" y="63.0" width="15.0" height="11.3" fill="#16181D" fillOpacity="0.051" />
                <rect x="436.6" y="74.0" width="15.0" height="11.3" fill="#16181D" fillOpacity="0.092" />
                <rect x="436.6" y="85.0" width="15.0" height="11.3" fill="#16181D" fillOpacity="0.142" />
                <rect x="436.6" y="96.0" width="15.0" height="11.3" fill="#16181D" fillOpacity="0.200" />
                <rect x="436.6" y="107.0" width="15.0" height="11.3" fill="#16181D" fillOpacity="0.259" />
                <rect x="436.6" y="118.0" width="15.0" height="11.3" fill="#16181D" fillOpacity="0.313" />
                <rect x="436.6" y="129.0" width="15.0" height="11.3" fill="#16181D" fillOpacity="0.353" />
                <rect x="436.6" y="140.0" width="15.0" height="11.3" fill="#16181D" fillOpacity="0.373" />
                <rect x="436.6" y="151.0" width="15.0" height="11.3" fill="#16181D" fillOpacity="0.371" />
                <rect x="436.6" y="162.0" width="15.0" height="11.3" fill="#16181D" fillOpacity="0.347" />
                <rect x="436.6" y="173.0" width="15.0" height="11.3" fill="#16181D" fillOpacity="0.309" />
                <rect x="436.6" y="184.0" width="15.0" height="11.3" fill="#16181D" fillOpacity="0.263" />
                <rect x="436.6" y="195.0" width="15.0" height="11.3" fill="#16181D" fillOpacity="0.218" />
                <rect x="451.2" y="8.0" width="15.0" height="11.3" fill="#16181D" fillOpacity="0.000" />
                <rect x="451.2" y="19.0" width="15.0" height="11.3" fill="#16181D" fillOpacity="0.000" />
                <rect x="451.2" y="30.0" width="15.0" height="11.3" fill="#16181D" fillOpacity="0.000" />
                <rect x="451.2" y="41.0" width="15.0" height="11.3" fill="#16181D" fillOpacity="0.000" />
                <rect x="451.2" y="52.0" width="15.0" height="11.3" fill="#16181D" fillOpacity="0.016" />
                <rect x="451.2" y="63.0" width="15.0" height="11.3" fill="#16181D" fillOpacity="0.044" />
                <rect x="451.2" y="74.0" width="15.0" height="11.3" fill="#16181D" fillOpacity="0.080" />
                <rect x="451.2" y="85.0" width="15.0" height="11.3" fill="#16181D" fillOpacity="0.125" />
                <rect x="451.2" y="96.0" width="15.0" height="11.3" fill="#16181D" fillOpacity="0.176" />
                <rect x="451.2" y="107.0" width="15.0" height="11.3" fill="#16181D" fillOpacity="0.229" />
                <rect x="451.2" y="118.0" width="15.0" height="11.3" fill="#16181D" fillOpacity="0.277" />
                <rect x="451.2" y="129.0" width="15.0" height="11.3" fill="#16181D" fillOpacity="0.313" />
                <rect x="451.2" y="140.0" width="15.0" height="11.3" fill="#16181D" fillOpacity="0.331" />
                <rect x="451.2" y="151.0" width="15.0" height="11.3" fill="#16181D" fillOpacity="0.330" />
                <rect x="451.2" y="162.0" width="15.0" height="11.3" fill="#16181D" fillOpacity="0.310" />
                <rect x="451.2" y="173.0" width="15.0" height="11.3" fill="#16181D" fillOpacity="0.278" />
                <rect x="451.2" y="184.0" width="15.0" height="11.3" fill="#16181D" fillOpacity="0.238" />
                <rect x="451.2" y="195.0" width="15.0" height="11.3" fill="#16181D" fillOpacity="0.200" />
                <rect x="465.9" y="8.0" width="15.0" height="11.3" fill="#16181D" fillOpacity="0.000" />
                <rect x="465.9" y="19.0" width="15.0" height="11.3" fill="#16181D" fillOpacity="0.000" />
                <rect x="465.9" y="30.0" width="15.0" height="11.3" fill="#16181D" fillOpacity="0.000" />
                <rect x="465.9" y="41.0" width="15.0" height="11.3" fill="#16181D" fillOpacity="0.000" />
                <rect x="465.9" y="52.0" width="15.0" height="11.3" fill="#16181D" fillOpacity="0.011" />
                <rect x="465.9" y="63.0" width="15.0" height="11.3" fill="#16181D" fillOpacity="0.036" />
                <rect x="465.9" y="74.0" width="15.0" height="11.3" fill="#16181D" fillOpacity="0.068" />
                <rect x="465.9" y="85.0" width="15.0" height="11.3" fill="#16181D" fillOpacity="0.107" />
                <rect x="465.9" y="96.0" width="15.0" height="11.3" fill="#16181D" fillOpacity="0.152" />
                <rect x="465.9" y="107.0" width="15.0" height="11.3" fill="#16181D" fillOpacity="0.198" />
                <rect x="465.9" y="118.0" width="15.0" height="11.3" fill="#16181D" fillOpacity="0.239" />
                <rect x="465.9" y="129.0" width="15.0" height="11.3" fill="#16181D" fillOpacity="0.271" />
                <rect x="465.9" y="140.0" width="15.0" height="11.3" fill="#16181D" fillOpacity="0.288" />
                <rect x="465.9" y="151.0" width="15.0" height="11.3" fill="#16181D" fillOpacity="0.288" />
                <rect x="465.9" y="162.0" width="15.0" height="11.3" fill="#16181D" fillOpacity="0.272" />
                <rect x="465.9" y="173.0" width="15.0" height="11.3" fill="#16181D" fillOpacity="0.245" />
                <rect x="465.9" y="184.0" width="15.0" height="11.3" fill="#16181D" fillOpacity="0.213" />
                <rect x="465.9" y="195.0" width="15.0" height="11.3" fill="#16181D" fillOpacity="0.181" />
                <rect x="480.6" y="8.0" width="15.0" height="11.3" fill="#16181D" fillOpacity="0.000" />
                <rect x="480.6" y="19.0" width="15.0" height="11.3" fill="#16181D" fillOpacity="0.000" />
                <rect x="480.6" y="30.0" width="15.0" height="11.3" fill="#16181D" fillOpacity="0.000" />
                <rect x="480.6" y="41.0" width="15.0" height="11.3" fill="#16181D" fillOpacity="0.000" />
                <rect x="480.6" y="52.0" width="15.0" height="11.3" fill="#16181D" fillOpacity="0.007" />
                <rect x="480.6" y="63.0" width="15.0" height="11.3" fill="#16181D" fillOpacity="0.029" />
                <rect x="480.6" y="74.0" width="15.0" height="11.3" fill="#16181D" fillOpacity="0.056" />
                <rect x="480.6" y="85.0" width="15.0" height="11.3" fill="#16181D" fillOpacity="0.090" />
                <rect x="480.6" y="96.0" width="15.0" height="11.3" fill="#16181D" fillOpacity="0.128" />
                <rect x="480.6" y="107.0" width="15.0" height="11.3" fill="#16181D" fillOpacity="0.167" />
                <rect x="480.6" y="118.0" width="15.0" height="11.3" fill="#16181D" fillOpacity="0.203" />
                <rect x="480.6" y="129.0" width="15.0" height="11.3" fill="#16181D" fillOpacity="0.230" />
                <rect x="480.6" y="140.0" width="15.0" height="11.3" fill="#16181D" fillOpacity="0.245" />
                <rect x="480.6" y="151.0" width="15.0" height="11.3" fill="#16181D" fillOpacity="0.246" />
                <rect x="480.6" y="162.0" width="15.0" height="11.3" fill="#16181D" fillOpacity="0.234" />
                <rect x="480.6" y="173.0" width="15.0" height="11.3" fill="#16181D" fillOpacity="0.213" />
                <rect x="480.6" y="184.0" width="15.0" height="11.3" fill="#16181D" fillOpacity="0.188" />
                <rect x="480.6" y="195.0" width="15.0" height="11.3" fill="#16181D" fillOpacity="0.162" />
                <rect x="495.3" y="8.0" width="15.0" height="11.3" fill="#16181D" fillOpacity="0.000" />
                <rect x="495.3" y="19.0" width="15.0" height="11.3" fill="#16181D" fillOpacity="0.000" />
                <rect x="495.3" y="30.0" width="15.0" height="11.3" fill="#16181D" fillOpacity="0.000" />
                <rect x="495.3" y="41.0" width="15.0" height="11.3" fill="#16181D" fillOpacity="0.000" />
                <rect x="495.3" y="52.0" width="15.0" height="11.3" fill="#16181D" fillOpacity="0.003" />
                <rect x="495.3" y="63.0" width="15.0" height="11.3" fill="#16181D" fillOpacity="0.022" />
                <rect x="495.3" y="74.0" width="15.0" height="11.3" fill="#16181D" fillOpacity="0.045" />
                <rect x="495.3" y="85.0" width="15.0" height="11.3" fill="#16181D" fillOpacity="0.074" />
                <rect x="495.3" y="96.0" width="15.0" height="11.3" fill="#16181D" fillOpacity="0.106" />
                <rect x="495.3" y="107.0" width="15.0" height="11.3" fill="#16181D" fillOpacity="0.139" />
                <rect x="495.3" y="118.0" width="15.0" height="11.3" fill="#16181D" fillOpacity="0.169" />
                <rect x="495.3" y="129.0" width="15.0" height="11.3" fill="#16181D" fillOpacity="0.192" />
                <rect x="495.3" y="140.0" width="15.0" height="11.3" fill="#16181D" fillOpacity="0.206" />
                <rect x="495.3" y="151.0" width="15.0" height="11.3" fill="#16181D" fillOpacity="0.208" />
                <rect x="495.3" y="162.0" width="15.0" height="11.3" fill="#16181D" fillOpacity="0.199" />
                <rect x="495.3" y="173.0" width="15.0" height="11.3" fill="#16181D" fillOpacity="0.184" />
                <rect x="495.3" y="184.0" width="15.0" height="11.3" fill="#16181D" fillOpacity="0.164" />
                <rect x="495.3" y="195.0" width="15.0" height="11.3" fill="#16181D" fillOpacity="0.145" />
                <text x="34" y="210" textAnchor="end" fontSize="10" fill="#9AA1AC" fontFamily="JetBrains Mono, monospace">{"1"}</text>
                <text x="34" y="110" textAnchor="end" fontSize="10" fill="#9AA1AC" fontFamily="JetBrains Mono, monospace">{"2"}</text>
                <text x="34" y="12" textAnchor="end" fontSize="10" fill="#9AA1AC" fontFamily="JetBrains Mono, monospace">{"3"}</text>
                <text x="40" y="224" textAnchor="middle" fontSize="10" fill="#9AA1AC" fontFamily="JetBrains Mono, monospace">{"280"}</text>
                <text x="158" y="224" textAnchor="middle" fontSize="10" fill="#9AA1AC" fontFamily="JetBrains Mono, monospace">{"300"}</text>
                <text x="275" y="224" textAnchor="middle" fontSize="10" fill="#9AA1AC" fontFamily="JetBrains Mono, monospace">{"320"}</text>
                <text x="392" y="224" textAnchor="middle" fontSize="10" fill="#9AA1AC" fontFamily="JetBrains Mono, monospace">{"340"}</text>
                <text x="510" y="224" textAnchor="middle" fontSize="10" fill="#9AA1AC" fontFamily="JetBrains Mono, monospace">{"360"}</text>
                <circle cx="157.5" cy="186.2" r="4.5" fill="#fff" stroke="#16181D" strokeWidth="1.5" />
                <circle cx="421.9" cy="47.6" r="4.5" fill="#fff" stroke="#16181D" strokeWidth="1.5" />
                <circle cx="275.0" cy="116.9" r="4.5" fill="#fff" stroke="#16181D" strokeWidth="1.5" />
                <circle cx="69.4" cy="17.9" r="4.5" fill="#fff" stroke="#16181D" strokeWidth="1.5" />
                <circle cx="480.6" cy="166.4" r="4.5" fill="#fff" stroke="#16181D" strokeWidth="1.5" />
                <circle cx="216.2" cy="77.3" r="4.5" fill="#fff" stroke="#16181D" strokeWidth="1.5" />
                <circle cx="345.5" cy="136.7" r="4.5" fill="#16181D" stroke="#fff" strokeWidth="1.5" />
                <circle cx="380.8" cy="156.5" r="4.5" fill="#16181D" stroke="#fff" strokeWidth="1.5" />
                <circle cx="310.2" cy="126.8" r="4.5" fill="#16181D" stroke="#fff" strokeWidth="1.5" />
                <circle cx="345.5" cy="136.7" r="9" fill="none" stroke="#16181D" strokeWidth="1.5" />
                <circle cx="392.5" cy="146.6" r="7" fill="#fff" stroke="#16181D" strokeWidth="1.5" strokeDasharray="2 2" />
                <text x="404.5" y="162.6" fontSize="10.5" fill="#16181D" fontWeight="600">{tt("第 10 次建议")}</text>
              </svg>
            </section>
          </div>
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
      <div style={css("position: absolute; inset: 0; background: rgba(22,24,29,.32); z-index: 20")}></div>
      <div role="dialog" aria-label={tt("改这个 DOE")} style={css("position: absolute; left: 502px; top: 40px; width: 700px; background: #fff; border-radius: 20px; box-shadow: 0 24px 60px -16px rgba(16,24,40,.35); z-index: 21")}>
        <div style={css("display: flex; align-items: flex-start; gap: 14px; padding: 20px 24px 14px; border-bottom: 1px solid var(--line-soft)")}>
          <span style={css("width: 40px; height: 40px; border-radius: 50%; background: var(--track); display: inline-flex; align-items: center; justify-content: center; flex: none")}>
            <span className="ms" aria-hidden="true" style={css("font-size: 22px; color: #16181D;")}>{"tune"}</span>
          </span>
          <div style={css("flex: 1")}>
            <div style={css("font-size: 18px; font-weight: 600")}>{tt("改这个 DOE")}</div>
            <div style={css("font-size: 12.5px; color: var(--text-2); margin-top: 3px")}>{tt("最高收率 · 第二轮 · 做到第 9 / 20 次")}</div>
          </div>
          <button type="button" aria-label={tt("关闭")} style={css("width: 36px; height: 36px; display: inline-flex; align-items: center; justify-content: center; color: var(--slate)")}>
            <span className="ms" aria-hidden="true" style={css("font-size: 22px;")}>{"close"}</span>
          </button>
        </div>
        <div style={css("padding: 0 24px")}>
          <div style={css("display: flex; border-bottom: 1px solid var(--line); margin-top: 6px")}>
            <button type="button" style={css("height: 36px; padding: 0 2px; margin-right: 22px; font-size: 13.5px; font-weight: 600; color: var(--text); box-shadow: inset 0 -2px 0 var(--text)")}>{tt("改范围")}</button>
            <button type="button" style={css("height: 36px; padding: 0 2px; margin-right: 22px; font-size: 13.5px; font-weight: 400; color: var(--muted); box-shadow: none")}>{tt("加或去掉变量")}</button>
            <button type="button" style={css("height: 36px; padding: 0 2px; margin-right: 22px; font-size: 13.5px; font-weight: 400; color: var(--muted); box-shadow: none")}>{tt("改次数和目标")}</button>
            <button type="button" style={css("height: 36px; padding: 0 2px; margin-right: 22px; font-size: 13.5px; font-weight: 400; color: var(--muted); box-shadow: none")}>{tt("停掉")}</button>
          </div>
          <div style={css("font-size: 12px; color: var(--text-2); margin: 12px 0 6px")}>
            {tt("变量的范围")}
            <span style={css("color: var(--faint)")}></span>
          </div>
          <div style={css("display: grid; grid-template-columns: 90px 130px 1fr; gap: 12px; align-items: center; padding: 9px 0; border-bottom: 1px solid var(--line-soft); font-size: 13px")}>
            <span style={css("font-weight: 500")}>{tt("目标炉温")}</span>
            <span className="mono" style={css("font-size: 12px; color: var(--muted)")}>{tt("原来 280 – 360")}</span>
            <div style={css("display: flex; align-items: center; gap: 8px")}>
              <span className="mono" style={css("display: inline-flex; align-items: center; height: 32px; padding: 0 10px; border-radius: 8px; min-width: 64px; box-shadow: inset 0 0 0 1.5px var(--text); font-size: 13px")}>{"300"}</span>
              <span style={css("color: var(--faint)")}>{"–"}</span>
              <span className="mono" style={css("display: inline-flex; align-items: center; height: 32px; padding: 0 10px; border-radius: 8px; min-width: 64px; box-shadow: inset 0 0 0 1px var(--edge); font-size: 13px")}>{"360"}</span>
              <span style={css("font-size: 12px; color: var(--muted)")}>{"℃"}</span>
              <span style={css("font-size: 12px; color: #BA7517; margin-left: 6px")}>{tt("第 1、4 次在新范围外")}</span>
            </div>
          </div>
          <div style={css("display: grid; grid-template-columns: 90px 130px 1fr; gap: 12px; align-items: center; padding: 9px 0; border-bottom: 1px solid var(--line-soft); font-size: 13px")}>
            <span style={css("font-weight: 500")}>{tt("流速")}</span>
            <span className="mono" style={css("font-size: 12px; color: var(--muted)")}>{tt("原来 1.000 – 3.000")}</span>
            <div style={css("display: flex; align-items: center; gap: 8px")}>
              <span className="mono" style={css("display: inline-flex; align-items: center; height: 32px; padding: 0 10px; border-radius: 8px; min-width: 64px; box-shadow: inset 0 0 0 1px var(--edge); font-size: 13px")}>{"1.000"}</span>
              <span style={css("color: var(--faint)")}>{"–"}</span>
              <span className="mono" style={css("display: inline-flex; align-items: center; height: 32px; padding: 0 10px; border-radius: 8px; min-width: 64px; box-shadow: inset 0 0 0 1px var(--edge); font-size: 13px")}>{"3.000"}</span>
              <span style={css("font-size: 12px; color: var(--muted)")}>{"mL/min"}</span>
            </div>
          </div>
          <div style={css("display: grid; grid-template-columns: 90px 130px 1fr; gap: 12px; align-items: center; padding: 9px 0; border-bottom: 1px solid var(--line-soft); font-size: 13px")}>
            <span style={css("font-weight: 500")}>{tt("背压")}</span>
            <span className="mono" style={css("font-size: 12px; color: var(--muted)")}>{tt("原来 2.00 – 5.00")}</span>
            <div style={css("display: flex; align-items: center; gap: 8px")}>
              <span className="mono" style={css("display: inline-flex; align-items: center; height: 32px; padding: 0 10px; border-radius: 8px; min-width: 64px; box-shadow: inset 0 0 0 1px var(--edge); font-size: 13px")}>{"2.00"}</span>
              <span style={css("color: var(--faint)")}>{"–"}</span>
              <span className="mono" style={css("display: inline-flex; align-items: center; height: 32px; padding: 0 10px; border-radius: 8px; min-width: 64px; box-shadow: inset 0 0 0 1px var(--edge); font-size: 13px")}>{"5.00"}</span>
              <span style={css("font-size: 12px; color: var(--muted)")}>{"Bar"}</span>
            </div>
          </div>
          <div style={css("font-size: 12px; color: var(--text-2); margin: 12px 0 6px")}>
            {tt("范围外已经跑过的 2 次")}
            <span style={css("color: var(--faint)")}>{" "}{tt("· 第 1 次 300 ℃ 在边上，不算")}</span>
          </div>
          <div className="seg" style={css("display: flex; font-size: 12px")}>
            <button type="button" className="on" style={css("flex: 1; background: var(--text); color: #fff; box-shadow: none")}>{tt("还留在模型里")}</button>
            <button type="button" className="" style={css("flex: 1; ")}>{tt("不算进模型")}</button>
          </div>
          <div style={css("font-size: 11.5px; color: var(--muted); margin-top: 4px")}>{tt("留着能让模型知道低温那边不好，建议留着；它们不会再被选来建议。")}</div>
          <div style={css("font-size: 12px; color: var(--text-2); margin: 12px 0 6px")}>
            {tt("从哪一次起用新范围")}
            <span style={css("color: var(--faint)")}></span>
          </div>
          <div className="seg" style={css("display: flex; font-size: 12px")}>
            <button type="button" className="on" style={css("flex: 1; background: var(--text); color: #fff; box-shadow: none")}>{tt("第 10 次（下一组）")}</button>
            <button type="button" className="" style={css("flex: 1; ")}>{tt("第 9 次跑完再定")}</button>
          </div>
          <div style={css("margin-top: 14px; padding: 12px 14px; border-radius: 12px; box-shadow: inset 0 0 0 1px var(--line); font-size: 12.5px; line-height: 1.7")}>
            <div style={css("font-weight: 600")}>{tt("改了以后")}</div>
            {tt("模型按新范围重新算一遍，下一组建议从")}{" "}
            <span className="mono">{"340 · 1.600 · 3.80"}</span>
            {" "}{tt("变成")}{" "}
            <span className="mono">{"344 · 1.550 · 3.90"}</span>
            {tt("，预计")}{" "}
            <b>{"80.6 ± 3.4 %"}</b>
            {"。"}
            <br />
            <span style={css("color: var(--muted)")}>{tt("正在跑的第 9 次不受影响；排队里的第 10 次会换成新建议。")}</span>
          </div>
        </div>
        <div style={css("padding: 0 24px")}>
          <div style={css("font-size: 12px; color: var(--text-2); margin: 12px 0 6px")}>
            {tt("为什么改")}
            <span style={css("color: var(--faint)")}>{" "}{tt("· 必填")}</span>
          </div>
          <div style={css("min-height: 44px; padding: 10px 12px; border-radius: 10px; box-shadow: inset 0 0 0 1px var(--edge); font-size: 12.5px; line-height: 1.6; color: var(--text)")}>{tt("280–300 ℃ 两次收率都不到 50 %，没必要再试低温那边。")}</div>
        </div>
        <div style={css("margin: 16px 24px 0; padding: 10px 14px; border-radius: 12px; background: #F7F8FA; font-size: 12px; color: var(--text-2); line-height: 1.6")}>{tt("这次修改记进 DOE 的记录：谁、什么时候、改了什么、为什么。以后看总结时会标出「第 10 次起范围变了」。")}</div>
        <div style={css("display: flex; align-items: center; gap: 12px; padding: 16px 24px 20px")}>
          <span style={css("flex: 1")}></span>
          <button type="button" className="btn line">{tt("不改了")}</button>
          <button type="button" className="btn primary" style={css("background: var(--text)")}>
            <span className="ms" aria-hidden="true" style={css("font-size: 18px;")}>{"check"}</span>
            {tt("按新范围接着做")}
          </button>
        </div>
      </div>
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
