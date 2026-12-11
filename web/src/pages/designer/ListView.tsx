import type { ReactNode } from "react";
import { css } from "../../design/css";
import { t as tt } from "../../i18n";
import { deviceIcon, deviceImage } from "../../app/deviceImages";
import type { EditNode } from "../../flow/archive";
import { deviceName, deviceOf, doneWhen, nodeId, summary, symbolOf, title, type Ctx } from "./model";
import { DeviceDot, StepSym } from "./ui";
import type { SlotTarget } from "./Lanes";
import { dragSource } from "./Dnd";

/** 列表视图（画板 Helm-FlowList）：# / 做什么 / 谁来做 / 参数 / 什么时候算做完，放在里面的步骤往右缩进。 */

const GRID = "display: grid; grid-template-columns: 34px 18px minmax(170px, 1fr) minmax(110px, 150px) minmax(140px, 210px) minmax(120px, 200px); align-items: center; min-height: 50px; padding: 0 12px; font-size: 12.5px; border-bottom: 1px solid var(--line-soft); ";
const HEAD = "display: grid; grid-template-columns: 34px 18px minmax(170px, 1fr) minmax(110px, 150px) minmax(140px, 210px) minmax(120px, 200px); align-items: center; height: 34px; padding: 0 12px; font-size: 11.5px; color: var(--muted); border-bottom: 1px solid var(--line)";
const SEL = "background: #F2F3F6; border-radius: 10px; border-bottom-color: transparent;";
const CELL = "color: var(--text-2); white-space: nowrap; overflow: hidden; text-overflow: ellipsis";

type Row = { kind: "node"; node: EditNode; depth: number; marker?: string } | { kind: "slot"; parent: EditNode; slot: string; label: string; depth: number };

function flatten(nodes: EditNode[], open: Set<string>, depth = 0, out: Row[] = []): Row[] {
  nodes.forEach((n) => {
    out.push({ kind: "node", node: n, depth });
    const showMarker = n.kind === "if" || n.kind === "parallel";
    n.slots.forEach((s) => {
      if (s.nodes.length === 0) {
        if (open.has(nodeId(n))) out.push({ kind: "slot", parent: n, slot: s.key, label: s.label, depth: depth + 1 });
        return;
      }
      const start = out.length;
      flatten(s.nodes, open, depth + 1, out);
      const first = out[start];
      if (showMarker && first?.kind === "node") first.marker = `${s.label} →`;
    });
  });
  return out;
}

function Guides({ depth }: { depth: number }) {
  return (
    <>
      {Array.from({ length: depth }, (_, j) => (
        <span key={j} style={css(`position: absolute; left: ${13 + 26 * j}px; top: 0; bottom: 0; width: 1px; background: #E2E4E9`)}></span>
      ))}
    </>
  );
}

function Computer() {
  return (
    <span style={css("display: inline-flex; align-items: center; gap: 8px; color: var(--muted)")}>
      <span style={css("width: 22px; height: 22px; border-radius: 50%; background: var(--ind); display: inline-flex; align-items: center; justify-content: center; flex: none")}>
        <span className="ms" aria-hidden="true" style={css("font-size: 11.0px; color: #fff;")}>{"memory"}</span>
      </span>
      {tt("电脑")}
    </span>
  );
}

export function ListView({
  ctx, selected, onSelect, openSlots, onSlot, slotTarget, onAddHere, addHereOn,
}: {
  ctx: Ctx; selected: string | null; onSelect: (id: string) => void; openSlots: Set<string>;
  onSlot: (t: SlotTarget) => void; slotTarget: SlotTarget; onAddHere: () => void; addHereOn: boolean;
}) {
  const rows = flatten(ctx.nodes, openSlots);
  const vars = ctx.validation?.variables ?? [];
  return (
    <div style={css("min-width: 720px")}>
      <div style={css(HEAD)}>
        <span>{"#"}</span>
        <span></span>
        <span>{tt("做什么")}</span>
        <span>{tt("谁来做")}</span>
        <span>{tt("参数")}</span>
        <span>{tt("什么时候算做完")}</span>
      </div>
      <div style={css(GRID)}>
        <span></span>
        <span></span>
        <div style={css("position: relative; display: flex; align-items: center; gap: 10px; padding-left: 0px; min-width: 0; align-self: stretch")}>
          <span style={css("width: 30px; height: 30px; border-radius: 50%; background: var(--ind); display: inline-flex; align-items: center; justify-content: center; flex: none")}>
            <span className="ms" aria-hidden="true" style={css("font-size: 15.0px; color: #fff;")}>{"play_arrow"}</span>
          </span>
          <span style={css("font-weight: 600; white-space: nowrap")}>{tt("开始")}</span>
        </div>
        <span style={css("white-space: nowrap")}><Computer /></span>
        <span style={css(CELL)}>{vars.length ? `${vars.length} 个变量：${vars.map((v) => v.name).join("、")}` : tt("没有流程变量")}</span>
        <span style={css(CELL)}></span>
      </div>
      {rows.map((r) => {
        if (r.kind === "slot") {
          const on = slotTarget?.parentId === nodeId(r.parent) && slotTarget.slot === r.slot;
          return (
            <div key={`slot-${nodeId(r.parent)}-${r.slot}`} style={css(GRID)}>
              <span></span>
              <span></span>
              <div style={css(`position: relative; display: flex; align-items: center; gap: 10px; padding-left: ${26 * r.depth}px; min-width: 0; align-self: stretch`)}>
                <Guides depth={r.depth} />
                <button
                  type="button"
                  data-fd-slot-parent={nodeId(r.parent)}
                  data-fd-slot={r.slot}
                  data-fd-slot-label={r.label}
                  onClick={() => onSlot(on ? null : { parentId: nodeId(r.parent), slot: r.slot })}
                  style={{
                    ...css("height: 30px; padding: 0 12px; border-radius: 10px; border: 1px dashed #C9CDD3; display: inline-flex; align-items: center; gap: 4px; font-size: 11.5px; color: var(--muted)"),
                    ...(on ? { borderColor: "var(--ind)", color: "var(--ind)", background: "var(--ind-wash)" } : {}),
                  }}
                >
                  <span className="ms" aria-hidden="true" style={css("font-size: 15px;")}>{"add"}</span>
                  {`「${r.label}」里还没有步骤 · 加到这里`}
                </button>
              </div>
              <span></span>
              <span></span>
              <span></span>
            </div>
          );
        }
        const n = r.node;
        const id = nodeId(n);
        const sel = selected === id;
        const diags = ctx.diag.get(id) ?? [];
        const mark = diags.some((d) => d.severity === "Error") ? "Error" : diags.length ? "Warning" : null;
        const dev = n.kind === "device" ? deviceOf(ctx, n) : null;
        const parts = summary(ctx, n);
        let who: ReactNode;
        if (n.kind === "device") {
          who = (
            <span style={css("display: inline-flex; align-items: center; gap: 8px; max-width: 100%")}>
              <DeviceDot image={dev ? deviceImage(dev.type) : null} icon={deviceIcon(dev?.category)} size={22} />
              <span style={{ ...css("overflow: hidden; text-overflow: ellipsis"), color: dev ? undefined : "var(--red)" }}>{deviceName(ctx, n)}</span>
            </span>
          );
        } else who = <Computer />;
        return (
          <div
            key={id}
            data-fd-node={id}
            draggable
            {...dragSource(() => ({ node: id }))}
            className={sel ? undefined : "fd-row"}
            onClick={() => onSelect(id)}
            title={diags.map((d) => d.message).join("\n") || undefined}
            style={{ ...css(GRID + (sel ? SEL : "")), cursor: "pointer" }}
          >
            <span className="mono" style={css("color: var(--faint); font-size: 11.5px")}>{ctx.numbers.get(id) ?? ""}</span>
            <span></span>
            <div style={css(`position: relative; display: flex; align-items: center; gap: 10px; padding-left: ${26 * r.depth}px; min-width: 0; align-self: stretch`)}>
              <Guides depth={r.depth} />
              {r.marker ? <span style={css("font-size: 11px; color: var(--muted); margin-right: 6px; white-space: nowrap")}>{r.marker}</span> : null}
              <StepSym sym={symbolOf(n)} size={30} selected={sel} mark={mark} />
              <span style={css("font-weight: 600; white-space: nowrap; overflow: hidden; text-overflow: ellipsis")}>{title(n)}</span>
            </div>
            <span style={css("white-space: nowrap; overflow: hidden")}>{who}</span>
            <span style={css(CELL)} title={parts.map((p) => p.text).join(" · ")}>
              {parts.map((p, i) => (
                <span key={i} style={p.muted ? css("color: var(--faint)") : undefined}>
                  {i ? " · " : ""}
                  {p.text}
                </span>
              ))}
            </span>
            <span style={css(CELL)}>{doneWhen(ctx, n)}</span>
          </div>
        );
      })}
      <button
        type="button"
        data-fd-end=""
        onClick={onAddHere}
        style={{
          ...css("margin: 10px 12px 0; height: 34px; border-radius: 10px; border: 1px dashed #C9CDD3; display: flex; align-items: center; justify-content: center; gap: 4px; font-size: 12px; color: var(--muted); width: calc(100% - 24px)"),
          ...(addHereOn ? { borderColor: "var(--ind)", color: "var(--ind)", background: "var(--ind-wash)" } : {}),
        }}
      >
        <span className="ms" aria-hidden="true" style={css("font-size: 16px;")}>{"add"}</span>
        {addHereOn ? tt("加在最后：再点左边的指令") : tt("加在最后…")}
      </button>
      <div style={css("padding: 12px; font-size: 11.5px; color: var(--faint)")}>{tt("点一行看它的设置 · ↑ ↓ 换选中的步骤 · Delete 删掉选中的步骤 · 指令、步骤可以拖着放 · 要放进「如果」「重复」「两路同时」里面，先选中它，在右边点「往这里加」")}</div>
    </div>
  );
}
