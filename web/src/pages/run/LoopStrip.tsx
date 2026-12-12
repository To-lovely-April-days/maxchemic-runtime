import { css } from "../../design/css";
import { LOOP_STATE, loopNum, loopShown, useLoopLive } from "../../canvas/loopLive";

/**
 * 运行页步骤上面的一行：这个流程里正在调（或者暂停着、出了问题）的控制回路，每个一小段「● 名字 实际 / 目标 单位 · 输出 · 状态」。
 * 没有回路在调的时候什么都不显示。
 */
export function LoopStrip({ loops }: { loops: { id: string; name: string; measureTag: string }[] }) {
  const live = useLoopLive(loops, loops.length > 0);
  const shown = loops.filter((l) => loopShown(live[l.id]));
  if (!shown.length) return null;
  return (
    <div style={css("display: flex; flex-wrap: wrap; gap: 6px 18px; padding: 8px 2px 10px; margin-bottom: 8px; border-bottom: 1px solid var(--line-soft); font-size: 12.5px")}>
      {shown.map((l) => {
        const v = live[l.id];
        const st = LOOP_STATE[v.state] ?? LOOP_STATE.stopped;
        return (
          <span key={l.id} style={css("display: inline-flex; align-items: baseline; gap: 7px; white-space: nowrap")}>
            <span style={{ ...css("width: 8px; height: 8px; border-radius: 50%; align-self: center; flex: none"), background: st.color }}></span>
            <b style={css("font-weight: 600")}>{l.name}</b>
            <span className="mono" style={css("font-weight: 600")}>{loopNum(v.measured)}</span>
            <span className="muted">{"/ 目标 "}<span className="mono">{loopNum(v.target)}</span>{v.unit ? " " + v.unit : ""}</span>
            <span className="muted">{"· 输出 "}<span className="mono">{loopNum(v.output)}</span></span>
            <span style={{ color: st.color, fontWeight: 600 }}>{st.word}</span>
          </span>
        );
      })}
    </div>
  );
}
