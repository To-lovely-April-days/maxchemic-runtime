// @ts-nocheck
// 由 tools/dc2tsx.py 从设计稿画板「Helm-Login.dc.html」生成，之后可手改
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
    <div style={css("position: relative; width: 960px; height: 600px; overflow: hidden; background: #FFFFFF; color: #16181D; border-radius: 14px; box-shadow: 0 0 0 1px #E2E4E9; font-family: Poppins, 'Noto Sans SC', system-ui, sans-serif; font-size: 13px; line-height: 1.45; font-variant-numeric: tabular-nums")}>
      <img src="/design/robot-arm.jpg" alt="" aria-hidden="true" style={css("position: absolute; right: -40px; top: -10px; height: 640px; filter: grayscale(1); mix-blend-mode: multiply; opacity: .09; pointer-events: none")} />
      <div style={css("position: absolute; left: 0; right: 0; top: 0; bottom: 52px; display: flex; flex-direction: column; align-items: center; justify-content: center")}>
        <div style={css("width: 340px")}>
          <div style={css("display: flex; align-items: center; justify-content: center; gap: 14px")}>
            <img src="/design/logo-htlab.svg" alt="HTLAB" style={css("height: 34px")} />
            <span style={css("width: 1px; height: 22px; background: #DADDE3")}></span>
            <span style={css("font-family: Poppins, sans-serif; font-size: 15px; font-weight: 600; letter-spacing: .2em; color: #16181D")}>{"AEVUM LABYREX"}</span>
          </div>
          <div style={css("text-align: center; font-size: 19px; font-weight: 600; color: #16181D; margin-top: 22px")}>{tt("智能流程控制系统")}</div>
          <div style={css("margin-top: 18px")}>
            <div style={css("font-size: 11.5px; color: #6B7280; padding-left: 32px")}>{tt("用户名")}</div>
            <div style={css("display: flex; align-items: center; gap: 12px; height: 36px; border-bottom: 1px solid #DADDE3")}>
              <span className="ms" aria-hidden="true" style={css("font-size: 20px; color: #6B7280;")}>{"person"}</span>
              <span style={css("flex: 1; font-size: 14.5px; color: #16181D; letter-spacing: 0")}>{tt("李娜")}</span>
            </div>
          </div>
          <div style={css("margin-top: 18px")}>
            <div style={css("font-size: 11.5px; color: #6B7280; padding-left: 32px")}>{tt("密码")}</div>
            <div style={css("display: flex; align-items: center; gap: 12px; height: 36px; border-bottom: 1.5px solid #16181D")}>
              <span className="ms" aria-hidden="true" style={css("font-size: 20px; color: #16181D;")}>{"lock"}</span>
              <span style={css("flex: 1; font-size: 14.5px; color: #16181D; letter-spacing: 3px")}>
                {"●●●●●●"}
                <span style={css("display: inline-block; width: 1px; height: 18px; background: #16181D; margin-left: 2px; vertical-align: -3px")}></span>
              </span>
              <span className="ms" aria-hidden="true" style={css("font-size: 20px; color: #6B7280;")}>{"visibility"}</span>
            </div>
          </div>
          <div style={css("display: flex; align-items: center; margin-top: 16px; font-size: 12.5px; color: #6B7280")}>
            <span style={css("width: 16px; height: 16px; border-radius: 4px; box-shadow: inset 0 0 0 1.5px #DADDE3; margin-right: 8px")}></span>
            {tt("记住我")}
            <span style={css("flex: 1")}></span>
            <button type="button" style={css("font-size: 12.5px; color: #6B7280")}>{tt("忘了密码")}</button>
          </div>
          <button type="button" style={css("width: 100%; height: 44px; margin-top: 24px; border-radius: 99px; background: #16181D; color: #fff; font-size: 14.5px; font-weight: 600; display: flex; align-items: center; justify-content: center; gap: 8px")}>
            {tt("登录")}
            <span className="ms" aria-hidden="true" style={css("font-size: 18px; color: #fff;")}>{"arrow_forward"}</span>
          </button>
          <div style={css("display: flex; align-items: center; justify-content: center; gap: 6px; margin-top: 14px; font-size: 12px; color: #6B7280")}>
            <span className="ms line" aria-hidden="true" style={css("font-size: 17px; color: #6B7280;")}>{"badge"}</span>
            {tt("也可以刷工牌登录")}
          </div>
        </div>
      </div>
      <div style={css("position: absolute; left: 0; right: 0; bottom: 0; height: 52px; background: #F7F8FA; border-top: 1px solid #E2E4E9; display: flex; align-items: center; padding: 0 24px; font-size: 12px; color: #6B7280")}>
        {tt("© 2026 AEVUM LABYREX 版本 3.2.0")}
        <span style={css("flex: 1")}></span>
        <button type="button" style={css("font-size: 12px; color: #6B7280; text-decoration: underline; text-underline-offset: 3px")}>{tt("使用说明")}</button>
        <button type="button" style={css("font-size: 12px; color: #6B7280; text-decoration: underline; text-underline-offset: 3px; margin-left: 22px")}>{tt("联系管理员")}</button>
      </div>
      <div style={css("position: absolute; right: 10px; top: 10px; display: flex; gap: 2px; align-items: center; z-index: 2")}>
        <button type="button" title={tt("切换语言")} aria-label={tt("切换语言，现在是中文")} style={css("height: 28px; padding: 0 8px 0 10px; border-radius: 8px; display: inline-flex; align-items: center; gap: 5px; color: #6B7280; font-size: 12.5px; box-shadow: inset 0 0 0 1px #DADDE3")}>
          <span className="ms line" aria-hidden="true" style={css("font-size: 16px;")}>{"translate"}</span>
          {tt("中文")}
          <span className="ms" aria-hidden="true" style={css("font-size: 16px;")}>{"expand_more"}</span>
        </button>
        <span style={css("width: 1px; height: 16px; background: #DADDE3; margin: 0 6px")}></span>
        <button type="button" title={tt("最小化")} aria-label={tt("最小化")} style={css("width: 32px; height: 28px; border-radius: 8px; display: inline-flex; align-items: center; justify-content: center; color: #6B7280")}>
          <span className="ms" aria-hidden="true" style={css("font-size: 18px;")}>{"remove"}</span>
        </button>
        <button type="button" title={tt("关闭")} aria-label={tt("关闭")} style={css("width: 32px; height: 28px; border-radius: 8px; display: inline-flex; align-items: center; justify-content: center; color: #6B7280")}>
          <span className="ms" aria-hidden="true" style={css("font-size: 18px;")}>{"close"}</span>
        </button>
      </div>
    </div>
  );
}

export default function Board(props: any) {
  return <View {...demo(props)} />;
}
