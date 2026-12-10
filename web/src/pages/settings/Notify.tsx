import { css } from "../../design/css";
import { t as tt } from "../../i18n";
import { Banner, Section } from "./ui";

/**
 * 设置 · 通知（画板 Helm-SetNotify）：Runtime 还没有发通知的功能（企业微信、电话、邮件都没接），
 * 整页照画板的样子摆出来、全部灰着，不填假的人名和「连着」。
 */
const CHANNELS = [
  { icon: "chat", name: "企业微信", sub: "群机器人" },
  { icon: "call", name: "电话 / 短信", sub: "语音和短信服务" },
  { icon: "mail", name: "邮件", sub: "SMTP" },
];

const EVENTS = [
  { name: "高级报警", sub: "超上限、设备断线" },
  { name: "一般报警", sub: "接近上限、读数旧了" },
  { name: "等人确认", sub: "流程里「等人确认」那一步" },
  { name: "做完了", sub: "流程跑完、出错停了" },
  { name: "DOE 要填结果", sub: "离线分析的值等人填" },
];

const COLS = "minmax(0,1.6fr) 90px 90px 90px minmax(0,1fr)";

export function Notify() {
  const off = css("opacity: .5");
  return (
    <>
      <Banner icon="notifications_off">
        {tt("还没做：Runtime 现在不会往外发通知（企业微信、电话、短信、邮件都没接）。报警只在报警中心、顶栏的铃铛和大屏上看得到。下面是以后要做成的样子，现在都点不了。")}
      </Banner>
      <div style={off}>
        <Section title="从哪里发">
          <div style={css("display: grid; grid-template-columns: repeat(3, minmax(0,1fr)); gap: 12px")}>
            {CHANNELS.map((c) => (
              <div key={c.name} style={css("display: flex; align-items: center; gap: 12px; padding: 12px 14px; border-radius: 12px; box-shadow: inset 0 0 0 1px var(--edge)")}>
                <span style={css("width: 36px; height: 36px; border-radius: 10px; background: var(--track); display: inline-flex; align-items: center; justify-content: center; flex: none")}>
                  <span className="ms line" aria-hidden="true" style={css("font-size: 18px")}>{c.icon}</span>
                </span>
                <div style={css("flex: 1; min-width: 0")}>
                  <div style={css("font-size: 13px; font-weight: 600")}>{tt(c.name)}</div>
                  <div style={css("font-size: 11.5px; color: var(--muted)")}>{tt(c.sub)}</div>
                </div>
                <span style={css("font-size: 12px; color: var(--muted)")}>{tt("没接")}</span>
              </div>
            ))}
          </div>
        </Section>
        <Section title="什么事发给谁" note={tt("电话只给要人马上来的事")}>
          <div style={{ ...css("display: grid; gap: 14px; padding-bottom: 8px; font-size: 12px; color: var(--muted); border-bottom: 1px solid var(--line)"), gridTemplateColumns: COLS }}>
            <span>{tt("什么事")}</span><span style={css("text-align: center")}>{tt("企业微信")}</span><span style={css("text-align: center")}>{tt("电话")}</span><span style={css("text-align: center")}>{tt("邮件")}</span><span>{tt("发给")}</span>
          </div>
          {EVENTS.map((e) => (
            <div key={e.name} style={{ ...css("display: grid; gap: 14px; align-items: center; padding: 10px 0; border-bottom: 1px solid var(--line-soft); font-size: 13px"), gridTemplateColumns: COLS }}>
              <div>
                <div style={css("font-weight: 600")}>{tt(e.name)}</div>
                <div style={css("font-size: 11.5px; color: var(--muted)")}>{tt(e.sub)}</div>
              </div>
              {[0, 1, 2].map((i) => (
                <span key={i} style={css("display: flex; justify-content: center")}>
                  <span style={css("width: 16px; height: 16px; border-radius: 4px; box-shadow: inset 0 0 0 1.5px #BFC4CC")}></span>
                </span>
              ))}
              <span style={css("color: var(--faint)")}>{"—"}</span>
            </div>
          ))}
        </Section>
        <Section title="夜里" note={tt("比如 22:00 – 07:00")}>
          <div style={css("font-size: 12.5px; color: var(--muted); line-height: 2")}>
            {tt("只发高级报警，其他的攒到早上一起发 · 高级报警没人确认再打一次电话、换下一个人 · 周末也按夜里的规则")}
          </div>
        </Section>
      </div>
      <div style={css("display: flex; align-items: center; gap: 12px; margin-top: 16px; padding-top: 12px; border-top: 1px solid var(--line-soft)")}>
        <span style={css("font-size: 12px; color: var(--faint)")}>{tt("通知做好以后，改了马上生效、记进审计。")}</span>
        <span style={css("flex: 1")}></span>
        <button type="button" className="btn line" disabled title={tt("还没做")} style={css("opacity: .45")}>
          <span className="ms" aria-hidden="true" style={css("font-size: 18px;")}>{"send"}</span>
          {tt("给自己发一条试试")}
        </button>
        <button type="button" className="btn primary" disabled title={tt("还没做")} style={css("background: var(--text); opacity: .45")}>{tt("保存")}</button>
      </div>
    </>
  );
}
