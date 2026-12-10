import { goFlow, go } from "../../app/router";
import { css } from "../../design/css";
import { t as tt } from "../../i18n";

/** 流程设计的三个页签：流程（设计器）· 排队 · 原料（画板 Helm-Queue / Helm-Materials 头上那个）。 */
export type FlowTab = "flow" | "queue" | "materials" | "sched" | "samples";

export function FlowTabs({ on, onPick }: { on: FlowTab; onPick?: (t: FlowTab) => void }) {
  const pick = onPick ?? ((t: FlowTab) => (t === "flow" ? goFlow() : go(t)));
  const tabs: { id: FlowTab; label: string }[] = [{ id: "flow", label: "流程" }, { id: "queue", label: "排队" }, { id: "sched", label: "排程" }, { id: "materials", label: "原料" }, { id: "samples", label: "样品" }];
  return (
    <div className="seg" style={css("font-size: 13px; flex: none")}>
      {tabs.map((x) => (
        <button key={x.id} type="button" className={on === x.id ? "on" : ""} style={css(on === x.id ? "background: var(--text); color: #fff; box-shadow: none" : "")}
          onClick={() => { if (x.id !== on) pick(x.id); }}>{tt(x.label)}</button>
      ))}
    </div>
  );
}
