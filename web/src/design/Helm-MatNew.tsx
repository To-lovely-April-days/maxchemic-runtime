// @ts-nocheck
// 由 tools/dc2tsx.py 从设计稿画板「Helm-MatNew.dc.html」生成，之后可手改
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
          <button type="button" className="on">
            <span className="ic">
              <span className="ms " aria-hidden="true" style={css("font-size: 18px;")}>{"schema"}</span>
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
          <div className="seg" style={css("font-size: 13px")}>
            <button type="button" className="" style={css("")}>{tt("流程")}</button>
            <button type="button" className="" style={css("")}>{tt("排队")}</button>
            <button type="button" className="on" style={css("background: var(--text); color: #fff; box-shadow: none")}>{tt("原料")}</button>
          </div>
          <span style={css("width: 1px; height: 28px; background: var(--line)")}></span>
          <div>
            <div className="muted" style={css("font-size: 11px")}>{tt("流程设计 / 原料")}</div>
            <div style={css("display: flex; align-items: baseline; gap: 10px")}>
              <span style={css("font-size: 20px; font-weight: 600")}>{tt("原料和试剂")}</span>
              <span style={css("font-size: 13px; color: #BA7517; font-weight: 600")}>{tt("1 种不够跑完今天的队列")}</span>
            </div>
          </div>
          <span style={css("flex: 1")}></span>
        </section>
        <div className="row" style={css("flex: 1 1 auto; min-height: 0; align-items: stretch")}>
          <section className="card" style={css("flex: 1; min-width: 0; display: flex; flex-direction: column; min-height: 0")}>
            <div style={css("display: flex; align-items: center; gap: 12px; margin-bottom: 10px")}>
              <h3 style={css("margin: 0")}>{tt("在用的原料")}</h3>
              <span className="muted" style={css("font-size: 12px")}>{tt("6 种 · 接在设备上的 4 种")}</span>
              <span style={css("flex: 1")}></span>
              <button type="button" className="link" style={css("color: var(--text); font-size: 12.5px")}>
                <span className="ms" aria-hidden="true" style={css("font-size: 15px;")}>{"add"}</span>
                {tt("登记一种新原料")}
              </button>
            </div>
            <div style={css("display: grid; grid-template-columns: minmax(0,1.4fr) 150px 92px 190px 92px 66px 104px; gap: 12px; padding: 0 12px 8px; font-size: 12px; color: var(--muted); border-bottom: 1px solid var(--line)")}>
              <span>{tt("原料")}</span>
              <span>{tt("装在哪")}</span>
              <span>{tt("浓度")}</span>
              <span>{tt("剩多少")}</span>
              <span>{tt("队列要")}</span>
              <span>{tt("够吗")}</span>
              <span>{tt("有效期")}</span>
            </div>
            <div style={css("display: grid; grid-template-columns: minmax(0,1.4fr) 150px 92px 190px 92px 66px 104px; gap: 12px; align-items: center; padding: 11px 12px; border-radius: 10px; font-size: 13px; border-bottom: 1px solid var(--line-soft);")}>
              <div style={css("min-width: 0")}>
                <div style={css("font-weight: 600")}>{tt("A 液 · 底物")}</div>
                <div style={css("font-size: 11.5px; color: var(--muted)")}>{tt("批号 A-1205 · 李娜配")}</div>
              </div>
              <span style={css("font-size: 12.5px")}>{tt("进料瓶组 · 1 口")}</span>
              <span className="mono" style={css("font-size: 12.5px")}>{"0.50 M"}</span>
              <div>
                <div style={css("display: flex; align-items: baseline; gap: 4px")}>
                  <span style={css("font-family: Poppins, 'Noto Sans SC', sans-serif; font-variant-numeric: tabular-nums; letter-spacing: -0.02em; font-size: 15px; font-weight: 500")}>{"820"}</span>
                  <span style={css("font-size: 11.5px; color: var(--muted)")}>{"/ 2000 mL"}</span>
                </div>
                <div style={css("height: 4px; border-radius: 2px; background: #EEF0F3; margin-top: 4px; position: relative")}>
                  <span style={css("position: absolute; left: 0; top: 0; bottom: 0; width: 41%; border-radius: 2px; background: #16181D")}></span>
                </div>
                <div style={css("font-size: 11px; color: var(--faint); margin-top: 2px")}>{tt("按泵流量扣")}</div>
              </div>
              <span className="mono" style={css("font-size: 12.5px")}>{"610 mL"}</span>
              <span style={css("font-weight: 600; color: #16181D")}>{tt("够")}</span>
              <span style={css("font-size: 12px; color: var(--muted)")}>{"12-19"}</span>
            </div>
            <div style={css("display: grid; grid-template-columns: minmax(0,1.4fr) 150px 92px 190px 92px 66px 104px; gap: 12px; align-items: center; padding: 11px 12px; border-radius: 10px; font-size: 13px; background: #F2F3F6;")}>
              <div style={css("min-width: 0")}>
                <div style={css("font-weight: 600")}>{tt("B 液 · 氢化试剂")}</div>
                <div style={css("font-size: 11.5px; color: var(--muted)")}>{tt("批号 B-1207 · 李娜配")}</div>
              </div>
              <span style={css("font-size: 12.5px")}>{tt("进料瓶组 · 2 口")}</span>
              <span className="mono" style={css("font-size: 12.5px")}>{"1.20 M"}</span>
              <div>
                <div style={css("display: flex; align-items: baseline; gap: 4px")}>
                  <span style={css("font-family: Poppins, 'Noto Sans SC', sans-serif; font-variant-numeric: tabular-nums; letter-spacing: -0.02em; font-size: 15px; font-weight: 500")}>{"400"}</span>
                  <span style={css("font-size: 11.5px; color: var(--muted)")}>{"/ 2000 mL"}</span>
                </div>
                <div style={css("height: 4px; border-radius: 2px; background: #EEF0F3; margin-top: 4px; position: relative")}>
                  <span style={css("position: absolute; left: 0; top: 0; bottom: 0; width: 20%; border-radius: 2px; background: #BA7517")}></span>
                </div>
                <div style={css("font-size: 11px; color: var(--faint); margin-top: 2px")}>{tt("按泵流量扣")}</div>
              </div>
              <span className="mono" style={css("font-size: 12.5px")}>{"520 mL"}</span>
              <span style={css("font-weight: 600; color: #BA7517")}>{tt("不够")}</span>
              <span style={css("font-size: 12px; color: #BA7517")}>{tt("12-14 · 还有 5 天")}</span>
            </div>
            <div style={css("display: grid; grid-template-columns: minmax(0,1.4fr) 150px 92px 190px 92px 66px 104px; gap: 12px; align-items: center; padding: 11px 12px; border-radius: 10px; font-size: 13px; border-bottom: 1px solid var(--line-soft);")}>
              <div style={css("min-width: 0")}>
                <div style={css("font-weight: 600")}>{tt("乙醇 · 冲洗")}</div>
                <div style={css("font-size: 11.5px; color: var(--muted)")}>{tt("工业级")}</div>
              </div>
              <span style={css("font-size: 12.5px")}>{tt("八通道 · 1–4 路")}</span>
              <span className="mono" style={css("font-size: 12.5px")}>{"—"}</span>
              <div>
                <div style={css("display: flex; align-items: baseline; gap: 4px")}>
                  <span style={css("font-family: Poppins, 'Noto Sans SC', sans-serif; font-variant-numeric: tabular-nums; letter-spacing: -0.02em; font-size: 15px; font-weight: 500")}>{"3600"}</span>
                  <span style={css("font-size: 11.5px; color: var(--muted)")}>{"/ 5000 mL"}</span>
                </div>
                <div style={css("height: 4px; border-radius: 2px; background: #EEF0F3; margin-top: 4px; position: relative")}>
                  <span style={css("position: absolute; left: 0; top: 0; bottom: 0; width: 72%; border-radius: 2px; background: #16181D")}></span>
                </div>
                <div style={css("font-size: 11px; color: var(--faint); margin-top: 2px")}>{tt("按泵流量扣")}</div>
              </div>
              <span className="mono" style={css("font-size: 12.5px")}>{"1200 mL"}</span>
              <span style={css("font-weight: 600; color: #16181D")}>{tt("够")}</span>
              <span style={css("font-size: 12px; color: var(--muted)")}>{"—"}</span>
            </div>
            <div style={css("display: grid; grid-template-columns: minmax(0,1.4fr) 150px 92px 190px 92px 66px 104px; gap: 12px; align-items: center; padding: 11px 12px; border-radius: 10px; font-size: 13px; border-bottom: 1px solid var(--line-soft);")}>
              <div style={css("min-width: 0")}>
                <div style={css("font-weight: 600")}>{"N₂"}</div>
                <div style={css("font-size: 11.5px; color: var(--muted)")}>{tt("钢瓶 · 40 L")}</div>
              </div>
              <span style={css("font-size: 12.5px")}>{tt("背压阀前")}</span>
              <span className="mono" style={css("font-size: 12.5px")}>{"—"}</span>
              <div>
                <div style={css("display: flex; align-items: baseline; gap: 4px")}>
                  <span style={css("font-family: Poppins, 'Noto Sans SC', sans-serif; font-variant-numeric: tabular-nums; letter-spacing: -0.02em; font-size: 15px; font-weight: 500")}>{"9.2"}</span>
                  <span style={css("font-size: 11.5px; color: var(--muted)")}>{"/ 15 MPa"}</span>
                </div>
                <div style={css("height: 4px; border-radius: 2px; background: #EEF0F3; margin-top: 4px; position: relative")}>
                  <span style={css("position: absolute; left: 0; top: 0; bottom: 0; width: 61%; border-radius: 2px; background: #16181D")}></span>
                </div>
                <div style={css("font-size: 11px; color: var(--faint); margin-top: 2px")}>{tt("钢瓶压力表")}</div>
              </div>
              <span className="mono" style={css("font-size: 12.5px")}>{"3.1 MPa"}</span>
              <span style={css("font-weight: 600; color: #16181D")}>{tt("够")}</span>
              <span style={css("font-size: 12px; color: var(--muted)")}>{"—"}</span>
            </div>
            <div style={css("display: grid; grid-template-columns: minmax(0,1.4fr) 150px 92px 190px 92px 66px 104px; gap: 12px; align-items: center; padding: 11px 12px; border-radius: 10px; font-size: 13px; border-bottom: 1px solid var(--line-soft);")}>
              <div style={css("min-width: 0")}>
                <div style={css("font-weight: 600")}>{tt("Pd/C 催化剂")}</div>
                <div style={css("font-size: 11.5px; color: var(--muted)")}>{tt("装柱 · 2 g")}</div>
              </div>
              <span style={css("font-size: 12.5px")}>{tt("管式反应器")}</span>
              <span className="mono" style={css("font-size: 12.5px")}>{"5 %"}</span>
              <div>
                <div style={css("display: flex; align-items: baseline; gap: 4px")}>
                  <span style={css("font-family: Poppins, 'Noto Sans SC', sans-serif; font-variant-numeric: tabular-nums; letter-spacing: -0.02em; font-size: 15px; font-weight: 500")}>{"2"}</span>
                  <span style={css("font-size: 11.5px; color: var(--muted)")}>{tt("g · 已用 6 次")}</span>
                </div>
                <div style={css("height: 4px; border-radius: 2px; background: #EEF0F3; margin-top: 4px; position: relative")}>
                  <span style={css("position: absolute; left: 0; top: 0; bottom: 0; width: 0%; border-radius: 2px; background: #6B7280")}></span>
                </div>
                <div style={css("font-size: 11px; color: var(--faint); margin-top: 2px")}>{tt("不按体积")}</div>
              </div>
              <span className="mono" style={css("font-size: 12.5px")}>{"—"}</span>
              <span style={css("font-weight: 600; color: #6B7280")}>{"—"}</span>
              <span style={css("font-size: 12px; color: var(--muted)")}>{tt("装柱 12-02")}</span>
            </div>
            <div style={css("display: grid; grid-template-columns: minmax(0,1.4fr) 150px 92px 190px 92px 66px 104px; gap: 12px; align-items: center; padding: 11px 12px; border-radius: 10px; font-size: 13px; border-bottom: 1px solid var(--line-soft);")}>
              <div style={css("min-width: 0")}>
                <div style={css("font-weight: 600")}>{tt("甲苯")}</div>
                <div style={css("font-size: 11.5px; color: var(--muted)")}>{tt("试剂柜 · 没接设备")}</div>
              </div>
              <span style={css("font-size: 12.5px")}>{"—"}</span>
              <span className="mono" style={css("font-size: 12.5px")}>{"—"}</span>
              <div>
                <div style={css("display: flex; align-items: baseline; gap: 4px")}>
                  <span style={css("font-family: Poppins, 'Noto Sans SC', sans-serif; font-variant-numeric: tabular-nums; letter-spacing: -0.02em; font-size: 15px; font-weight: 500")}>{"1500"}</span>
                  <span style={css("font-size: 11.5px; color: var(--muted)")}>{"/ 2500 mL"}</span>
                </div>
                <div style={css("height: 4px; border-radius: 2px; background: #EEF0F3; margin-top: 4px; position: relative")}>
                  <span style={css("position: absolute; left: 0; top: 0; bottom: 0; width: 60%; border-radius: 2px; background: #6B7280")}></span>
                </div>
                <div style={css("font-size: 11px; color: var(--faint); margin-top: 2px")}>{tt("手填")}</div>
              </div>
              <span className="mono" style={css("font-size: 12.5px")}>{"—"}</span>
              <span style={css("font-weight: 600; color: #6B7280")}>{"—"}</span>
              <span style={css("font-size: 12px; color: var(--muted)")}>{"—"}</span>
            </div>
            <span style={css("flex: 1")}></span>
            <div style={css("font-size: 11.5px; color: var(--faint); padding-top: 10px; border-top: 1px solid var(--line-soft)")}>{tt("接在泵上的按泵实际流量往下扣；有天平的按天平读数；其他的补料时手填。排队前会按每个流程要的量算够不够。")}</div>
          </section>
          <section className="card" style={css("width: 400px; flex: none; display: flex; flex-direction: column; min-height: 0")}>
            <div style={css("font-size: 12px; color: #BA7517; font-weight: 600")}>{tt("不够 · 第 4 个流程会跑到一半停")}</div>
            <div style={css("font-size: 17px; font-weight: 600; margin-top: 4px")}>{tt("B 液 · 氢化试剂")}</div>
            <div style={css("display: flex; align-items: baseline; gap: 10px; padding: 7px 0; border-bottom: 1px solid var(--line-soft); font-size: 12.5px")}>
              <span style={css("color: var(--muted); white-space: nowrap")}>{tt("浓度")}</span>
              <span style={css("flex: 1")}></span>
              <span className="mono" style={css("color: var(--text); font-weight: 600; text-align: right")}>{"1.20 M"}</span>
            </div>
            <div style={css("display: flex; align-items: baseline; gap: 10px; padding: 7px 0; border-bottom: 1px solid var(--line-soft); font-size: 12.5px")}>
              <span style={css("color: var(--muted); white-space: nowrap")}>{tt("装在")}</span>
              <span style={css("flex: 1")}></span>
              <span style={css("color: var(--text); font-weight: 500; text-align: right")}>{tt("进料瓶组 · 2 口 · 2 L 瓶")}</span>
            </div>
            <div style={css("display: flex; align-items: baseline; gap: 10px; padding: 7px 0; border-bottom: 1px solid var(--line-soft); font-size: 12.5px")}>
              <span style={css("color: var(--muted); white-space: nowrap")}>{tt("剩")}</span>
              <span style={css("flex: 1")}></span>
              <span style={css("color: var(--text); font-weight: 500; text-align: right")}>{tt("400 mL · 按泵流量扣")}</span>
            </div>
            <div style={css("display: flex; align-items: baseline; gap: 10px; padding: 7px 0; border-bottom: 1px solid var(--line-soft); font-size: 12.5px")}>
              <span style={css("color: var(--muted); white-space: nowrap")}>{tt("今天的队列要")}</span>
              <span style={css("flex: 1")}></span>
              <span style={css("color: var(--text); font-weight: 500; text-align: right")}>{tt("520 mL · 第 2、4 个")}</span>
            </div>
            <div style={css("display: flex; align-items: baseline; gap: 10px; padding: 7px 0; border-bottom: 1px solid var(--line-soft); font-size: 12.5px")}>
              <span style={css("color: var(--muted); white-space: nowrap")}>{tt("低于多少提醒")}</span>
              <span style={css("flex: 1")}></span>
              <span style={css("color: var(--text); font-weight: 500; text-align: right")}>{"300 mL"}</span>
            </div>
            <div style={css("display: flex; align-items: baseline; gap: 10px; padding: 7px 0; border-bottom: 1px solid var(--line-soft); font-size: 12.5px")}>
              <span style={css("color: var(--muted); white-space: nowrap")}>{tt("有效期")}</span>
              <span style={css("flex: 1")}></span>
              <span style={css("color: var(--text); font-weight: 500; text-align: right")}><span style={css("color: #BA7517")}>{tt("12-14 · 还有 5 天")}</span></span>
            </div>
            <div style={css("font-size: 12.5px; font-weight: 600; margin: 18px 0 4px")}>{tt("补料")}</div>
            <div style={css("font-size: 12px; color: var(--text-2); margin: 12px 0 6px")}>
              {tt("加了多少")}
              <span style={css("color: var(--faint)")}></span>
            </div>
            <div style={css("display: flex; gap: 10px; align-items: center")}>
              <span className="mono" style={css("display: inline-flex; align-items: center; height: 38px; padding: 0 12px; border-radius: 10px; box-shadow: inset 0 0 0 1.5px var(--text); width: 120px; font-size: 14px")}>{"1000"}</span>
              <span className="muted">{"mL"}</span>
              <span style={css("flex: 1")}></span>
              <span style={css("font-size: 12px; color: var(--muted)")}>{tt("补完 1400 mL")}</span>
            </div>
            <div style={css("font-size: 12px; color: var(--text-2); margin: 12px 0 6px")}>
              {tt("这一瓶")}
              <span style={css("color: var(--faint)")}></span>
            </div>
            <div className="seg" style={css("display: flex; font-size: 12px")}>
              <button type="button" className="" style={css("flex: 1; ")}>{tt("和原来同一批")}</button>
              <button type="button" className="on" style={css("flex: 1; background: var(--text); color: #fff; box-shadow: none")}>{tt("新的一批")}</button>
            </div>
            <div style={css("display: grid; grid-template-columns: 1fr 1fr; gap: 10px; margin-top: 8px")}>
              <span style={css("display: flex; align-items: center; height: 36px; padding: 0 12px; border-radius: 10px; box-shadow: inset 0 0 0 1px var(--edge); font-size: 12.5px")}>{tt("批号 B-1209")}</span>
              <span style={css("display: flex; align-items: center; height: 36px; padding: 0 12px; border-radius: 10px; box-shadow: inset 0 0 0 1px var(--edge); font-size: 12.5px")}>{tt("有效期 12-23")}</span>
            </div>
            <span style={css("flex: 1")}></span>
            <div style={css("font-size: 11.5px; color: var(--faint); padding: 10px 0")}>{tt("补料记进运行记录，以后看结果能查到每一次用的是哪一批。")}</div>
            <div style={css("display: flex; gap: 10px; padding-top: 10px; border-top: 1px solid var(--line-soft)")}>
              <button type="button" className="btn line">{tt("看用量记录")}</button>
              <span style={css("flex: 1")}></span>
              <button type="button" className="btn primary" style={css("background: var(--text)")}>
                <span className="ms" aria-hidden="true" style={css("font-size: 18px;")}>{"water_drop"}</span>
                {tt("记下补料")}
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
      <div style={css("position: absolute; inset: 0; background: rgba(22,24,29,.32); z-index: 20")}></div>
      <div role="dialog" aria-label={tt("登记一种新原料")} style={css("position: absolute; left: 532px; top: 30px; width: 640px; background: #fff; border-radius: 20px; box-shadow: 0 24px 60px -16px rgba(16,24,40,.35); z-index: 21")}>
        <div style={css("display: flex; align-items: flex-start; gap: 14px; padding: 20px 24px 14px; border-bottom: 1px solid var(--line-soft)")}>
          <span style={css("width: 40px; height: 40px; border-radius: 50%; background: var(--track); display: inline-flex; align-items: center; justify-content: center; flex: none")}>
            <span className="ms" aria-hidden="true" style={css("font-size: 22px; color: #16181D;")}>{"science"}</span>
          </span>
          <div style={css("flex: 1")}>
            <div style={css("font-size: 18px; font-weight: 600")}>{tt("登记一种新原料")}</div>
            <div style={css("font-size: 12.5px; color: var(--text-2); margin-top: 3px")}>{tt("登记以后就能在流程里选它、排队时算够不够")}</div>
          </div>
          <button type="button" aria-label={tt("关闭")} style={css("width: 36px; height: 36px; display: inline-flex; align-items: center; justify-content: center; color: var(--slate)")}>
            <span className="ms" aria-hidden="true" style={css("font-size: 22px;")}>{"close"}</span>
          </button>
        </div>
        <div style={css("padding: 0 24px")}>
          <div style={css("display: grid; grid-template-columns: 1fr 1fr; gap: 14px")}>
            <div>
              <div style={css("font-size: 12px; color: var(--text-2); margin: 12px 0 6px")}>
                {tt("名字")}
                <span style={css("color: var(--faint)")}></span>
              </div>
              <span className="" style={css("display: flex; align-items: center; height: 38px; padding: 0 12px; border-radius: 10px;  box-shadow: inset 0 0 0 1.5px var(--text); font-size: 13px; color: var(--text)")}>{tt("C 液 · 碱")}</span>
            </div>
            <div>
              <div style={css("font-size: 12px; color: var(--text-2); margin: 12px 0 6px")}>
                {tt("编号")}
                <span style={css("color: var(--faint)")}></span>
              </div>
              <span className="" style={css("display: flex; align-items: center; height: 38px; padding: 0 12px; border-radius: 10px;  box-shadow: inset 0 0 0 1px var(--edge); font-size: 13px; color: var(--faint)")}>{tt("自动 · M-0007")}</span>
            </div>
          </div>
          <div style={css("font-size: 12px; color: var(--text-2); margin: 12px 0 6px")}>
            {tt("是什么")}
            <span style={css("color: var(--faint)")}></span>
          </div>
          <div className="seg" style={css("display: flex; font-size: 12px")}>
            <button type="button" className="on" style={css("flex: 1; background: var(--text); color: #fff; box-shadow: none")}>{tt("溶液")}</button>
            <button type="button" className="" style={css("flex: 1; ")}>{tt("纯试剂")}</button>
            <button type="button" className="" style={css("flex: 1; ")}>{tt("气体")}</button>
            <button type="button" className="" style={css("flex: 1; ")}>{tt("固体 / 催化剂")}</button>
          </div>
          <div style={css("display: grid; grid-template-columns: 1fr 1fr; gap: 14px")}>
            <div>
              <div style={css("font-size: 12px; color: var(--text-2); margin: 12px 0 6px")}>
                {tt("浓度")}
                <span style={css("color: var(--faint)")}></span>
              </div>
              <div style={css("display: flex; gap: 8px")}>
                <span className="mono" style={css("display: flex; align-items: center; height: 38px; padding: 0 12px; border-radius: 10px; width: 120px; box-shadow: inset 0 0 0 1px var(--edge); font-size: 13px; color: var(--text)")}>{"0.80"}</span>
                <span className="" style={css("display: flex; align-items: center; height: 38px; padding: 0 12px; border-radius: 10px; width: 70px; box-shadow: inset 0 0 0 1px var(--edge); font-size: 13px; color: var(--text)")}>{"M"}</span>
              </div>
            </div>
            <div>
              <div style={css("font-size: 12px; color: var(--text-2); margin: 12px 0 6px")}>
                {tt("溶剂")}
                <span style={css("color: var(--faint)")}></span>
              </div>
              <span className="" style={css("display: flex; align-items: center; height: 38px; padding: 0 12px; border-radius: 10px;  box-shadow: inset 0 0 0 1px var(--edge); font-size: 13px; color: var(--text)")}>{tt("甲醇")}</span>
            </div>
          </div>
          <div style={css("font-size: 12px; color: var(--text-2); margin: 12px 0 6px")}>
            {tt("装在哪")}
            <span style={css("color: var(--faint)")}></span>
          </div>
          <div style={css("display: flex; gap: 8px")}>
            <span className="" style={css("display: flex; align-items: center; height: 38px; padding: 0 12px; border-radius: 10px;  box-shadow: inset 0 0 0 1px var(--edge); font-size: 13px; color: var(--text)")}>{tt("进料瓶组 · 3 口（空着）")}</span>
            <span className="" style={css("display: flex; align-items: center; height: 38px; padding: 0 12px; border-radius: 10px; width: 120px; box-shadow: inset 0 0 0 1px var(--edge); font-size: 13px; color: var(--text)")}>{tt("2 L 瓶")}</span>
          </div>
          <div style={css("font-size: 11.5px; color: var(--muted); margin-top: 4px")}>{tt("只列空着的口。不接设备就选「试剂柜」。")}</div>
          <div style={css("display: grid; grid-template-columns: 1fr 1fr; gap: 14px")}>
            <div>
              <div style={css("font-size: 12px; color: var(--text-2); margin: 12px 0 6px")}>
                {tt("现在有多少")}
                <span style={css("color: var(--faint)")}></span>
              </div>
              <div style={css("display: flex; gap: 8px; align-items: center")}>
                <span className="mono" style={css("display: flex; align-items: center; height: 38px; padding: 0 12px; border-radius: 10px; width: 120px; box-shadow: inset 0 0 0 1px var(--edge); font-size: 13px; color: var(--text)")}>{"1500"}</span>
                <span className="muted">{"mL"}</span>
              </div>
            </div>
            <div>
              <div style={css("font-size: 12px; color: var(--text-2); margin: 12px 0 6px")}>
                {tt("低于多少提醒")}
                <span style={css("color: var(--faint)")}></span>
              </div>
              <div style={css("display: flex; gap: 8px; align-items: center")}>
                <span className="mono" style={css("display: flex; align-items: center; height: 38px; padding: 0 12px; border-radius: 10px; width: 120px; box-shadow: inset 0 0 0 1px var(--edge); font-size: 13px; color: var(--text)")}>{"300"}</span>
                <span className="muted">{"mL"}</span>
              </div>
            </div>
          </div>
          <div style={css("font-size: 12px; color: var(--text-2); margin: 12px 0 6px")}>
            {tt("余量怎么算")}
            <span style={css("color: var(--faint)")}></span>
          </div>
          <div className="seg" style={css("display: flex; font-size: 12px")}>
            <button type="button" className="on" style={css("flex: 1; background: var(--text); color: #fff; box-shadow: none")}>{tt("按泵流量扣")}</button>
            <button type="button" className="" style={css("flex: 1; ")}>{tt("天平读数")}</button>
            <button type="button" className="" style={css("flex: 1; ")}>{tt("补料时手填")}</button>
          </div>
          <div style={css("display: grid; grid-template-columns: 1fr 1fr; gap: 14px")}>
            <div>
              <div style={css("font-size: 12px; color: var(--text-2); margin: 12px 0 6px")}>
                {tt("批号")}
                <span style={css("color: var(--faint)")}></span>
              </div>
              <span className="mono" style={css("display: flex; align-items: center; height: 38px; padding: 0 12px; border-radius: 10px;  box-shadow: inset 0 0 0 1px var(--edge); font-size: 13px; color: var(--text)")}>{"C-1209"}</span>
            </div>
            <div>
              <div style={css("font-size: 12px; color: var(--text-2); margin: 12px 0 6px")}>
                {tt("有效期")}
                <span style={css("color: var(--faint)")}></span>
              </div>
              <span className="mono" style={css("display: flex; align-items: center; height: 38px; padding: 0 12px; border-radius: 10px;  box-shadow: inset 0 0 0 1px var(--edge); font-size: 13px; color: var(--text)")}>{"2026-12-30"}</span>
            </div>
          </div>
          <div style={css("font-size: 12px; color: var(--text-2); margin: 12px 0 6px")}>
            {tt("注意")}
            <span style={css("color: var(--faint)")}>{" "}{tt("· 选了会在画布和原料页上标出来")}</span>
          </div>
          <div style={css("display: flex; gap: 8px; flex-wrap: wrap")}>
            <span style={css("display: inline-flex; align-items: center; gap: 6px; height: 30px; padding: 0 12px; border-radius: 8px; font-size: 12.5px; background: var(--text); color: #fff;")}>{tt("易燃")}</span>
            <span style={css("display: inline-flex; align-items: center; gap: 6px; height: 30px; padding: 0 12px; border-radius: 8px; font-size: 12.5px; background: var(--text); color: #fff;")}>{tt("腐蚀")}</span>
            <span style={css("display: inline-flex; align-items: center; gap: 6px; height: 30px; padding: 0 12px; border-radius: 8px; font-size: 12.5px; box-shadow: inset 0 0 0 1px var(--edge); color: var(--text-2);")}>{tt("有毒")}</span>
            <span style={css("display: inline-flex; align-items: center; gap: 6px; height: 30px; padding: 0 12px; border-radius: 8px; font-size: 12.5px; box-shadow: inset 0 0 0 1px var(--edge); color: var(--text-2);")}>{tt("氧化性")}</span>
            <span style={css("display: inline-flex; align-items: center; gap: 6px; height: 30px; padding: 0 12px; border-radius: 8px; font-size: 12.5px; box-shadow: inset 0 0 0 1px var(--edge); color: var(--text-2);")}>{tt("怕水")}</span>
            <span style={css("display: inline-flex; align-items: center; gap: 6px; height: 30px; padding: 0 12px; border-radius: 8px; font-size: 12.5px; box-shadow: inset 0 0 0 1px var(--edge); color: var(--text-2);")}>{tt("要避光")}</span>
          </div>
        </div>
        <div style={css("margin: 16px 24px 0; padding: 10px 14px; border-radius: 12px; background: #F7F8FA; font-size: 12px; color: var(--text-2); line-height: 1.6")}>{tt("记进审计：李娜 · 登记了 C 液 · 1500 mL · 批号 C-1209。")}</div>
        <div style={css("display: flex; align-items: center; gap: 12px; padding: 16px 24px 20px")}>
          <span style={css("flex: 1")}></span>
          <button type="button" className="btn line">{tt("取消")}</button>
          <button type="button" className="btn primary" style={css("background: var(--text)")}>
            <span className="ms" aria-hidden="true" style={css("font-size: 18px;")}>{"check"}</span>
            {tt("登记")}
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
