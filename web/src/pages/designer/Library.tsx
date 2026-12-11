import { useState, type ReactNode } from "react";
import { css } from "../../design/css";
import { t as tt } from "../../i18n";
import { deviceIcon, deviceImage } from "../../app/deviceImages";
import type { LogicTemplate } from "../../flow/archive";
import type { CommandParameterDto, DeviceCommandDto } from "../../api/types";
import { useLive } from "../../api/live";
import { commandIcon, type CanvasDevice, type CmdState, type Sym } from "./model";
import { NOT_YET } from "./ui";

/** 左边「指令」面板（画板 Helm-FlowEng 左栏 / Helm-FlowLib 方案 A）：画布上每台设备一组（组头是设备线稿），逻辑一组、通用一组（一开始收着）。一行一条指令，下面一行写要填什么。点一下就加。 */
export type AddWhat = { device: CanvasDevice; command: DeviceCommandDto } | { logic: LogicTemplate };

type Item = { key: string; label: string; hint?: string; sym: Sym; title?: string; disabled?: boolean; what?: AddWhat };

const LOGIC: Item[] = [
  { key: "if", label: "如果…否则", hint: "按条件走两支", sym: { shape: "diamond", icon: "question_mark" }, what: { logic: "if" } },
  { key: "loop", label: "重复 N 次", hint: "里面几步做 N 遍", sym: { shape: "logic", icon: "repeat" }, what: { logic: "loop" } },
  { key: "par", label: "两路同时", hint: "几路一起开始，都做完再往下", sym: { shape: "logic", icon: "call_split" }, what: { logic: "parallel" } },
  { key: "until", label: "等到条件成立", hint: "条件成立了才往下走", sym: { shape: "logic", icon: "hourglass_top" }, what: { logic: "waitUntil" } },
  { key: "hold", label: "连着用", hint: "几步一起借设备、一起还", sym: { shape: "logic", icon: "link" }, what: { logic: "hold" }, title: "里面几步用到的轮流用设备（机械手、天平……）开始前一起借、做完一起还，中间不让给别的实验（旧程序打不开带这一步的流程）" },
];
const GENERAL: Item[] = [
  { key: "wait", label: "等待", hint: "等一段时间", sym: { shape: "general", icon: "timer" }, what: { logic: "wait" } },
  { key: "var", label: "设变量", hint: "给流程变量一个值", sym: { shape: "general", icon: "data_object" }, what: { logic: "setVariable" } },
  { key: "log", label: "记一笔", hint: "读数、变量记进运行记录", sym: { shape: "general", icon: "edit_note" }, what: { logic: "log" }, title: "把这时候的读数、变量记进运行记录（旧程序打不开带这一步的流程）" },
  { key: "note", label: "发通知", hint: "发到群里或邮箱", sym: { shape: "general", icon: "notifications" }, what: { logic: "notify" }, title: "按设置 · 通知发到群里或邮箱（旧程序打不开带这一步的流程）" },
  { key: "sample", label: "样品", hint: "新建、等到位、移到、用完", sym: { shape: "general", icon: "science" }, what: { logic: "sample" }, title: "新建样品、等样品放到位、记成移到哪 / 用完了（只记、不搬；旧程序打不开带这一步的流程）" },
  { key: "end", label: "结束", hint: "流程到这里结束", sym: { shape: "general", icon: "flag" }, what: { logic: "end" }, title: "流程走到这里就结束" },
];

/** 指令下面那行小字：要填什么（参数名 + 单位）；不用填就写读回来什么 */
function cmdHint(c: DeviceCommandDto): string {
  const part = (p: CommandParameterDto) => `${p.label || p.name}${p.unit ? " " + p.unit : ""}`;
  if (c.inputs.length) return c.inputs.slice(0, 3).map(part).join(" · ") + (c.inputs.length > 3 ? ` 等 ${c.inputs.length} 项` : "");
  if (c.outputs.length) return "→ 变量 · " + c.outputs.slice(0, 3).map(part).join(" · ");
  return "";
}

/** 一条指令：符号 · 名字 + 一行小字 · 用了几次（鼠标移上去显示「+」） */
function Row({ it, used, onAdd }: { it: Item; used: number; onAdd: (w: AddWhat) => void }) {
  return (
    <button
      type="button"
      className="fd-lib fd-cmd"
      disabled={it.disabled}
      title={it.disabled ? it.title ?? NOT_YET : it.title}
      onClick={() => it.what && onAdd(it.what)}
      style={css("display: flex; align-items: center; gap: 10px; width: 100%; min-height: 42px; padding: 4px 8px; border-radius: 10px; text-align: left")}
    >
      <LibSym sym={it.sym} />
      <span style={css("min-width: 0; flex: 1; line-height: 1.35")}>
        <span style={css("display: block; font-size: 12.5px; font-weight: 500; white-space: nowrap; overflow: hidden; text-overflow: ellipsis")}>{tt(it.label)}</span>
        {it.hint ? <span style={css("display: block; font-size: 11px; color: var(--faint); white-space: nowrap; overflow: hidden; text-overflow: ellipsis")}>{tt(it.hint)}</span> : null}
      </span>
      {used ? <span className="fd-used" style={css("font-size: 11px; color: var(--faint); white-space: nowrap")}>{`用了 ${used}`}</span> : null}
      <span className="fd-plus" aria-hidden="true" style={css("width: 22px; height: 22px; border-radius: 50%; background: var(--text); color: #fff; align-items: center; justify-content: center; flex: none")}>
        <span className="ms" style={css("font-size: 15px;")}>{"add"}</span>
      </span>
    </button>
  );
}

function LibSym({ sym }: { sym: Sym }) {
  if (sym.shape === "diamond") {
    return (
      <span style={css("width: 26px; height: 26px; display: inline-flex; align-items: center; justify-content: center; flex: none")}>
        <span style={css("width: 19px; height: 19px; background: #16181D; border-radius: 4px; transform: rotate(45deg); display: inline-flex; align-items: center; justify-content: center")}>
          <span style={css("transform: rotate(-45deg); display: inline-flex")}>
            <span className="ms" aria-hidden="true" style={css("font-size: 13px; color: #fff;")}>{sym.icon}</span>
          </span>
        </span>
      </span>
    );
  }
  const shape =
    sym.shape === "dev" ? "border-radius: 50%; background: #fff; box-shadow: inset 0 0 0 1.5px #DADDE3"
      : sym.shape === "logic" ? "border-radius: 50%; background: #16181D"
        : "border-radius: 7px; background: #4B5160";
  return (
    <span style={css(`width: 26px; height: 26px; ${shape}; display: inline-flex; align-items: center; justify-content: center; flex: none`)}>
      <span className="ms" aria-hidden="true" style={css(`font-size: 15px; color: ${sym.shape === "dev" ? "#16181D" : "#fff"};`)}>{sym.icon}</span>
    </span>
  );
}

/** 组头：设备线稿（和工艺画布同一张图）/ 逻辑、通用的符号 · 名字 · 一行小字 · 几条 · 收起展开 */
function GroupHead({ mark, name, sub, count, open, onToggle, dot }: { mark: ReactNode; name: string; sub: string; count: number | null; open: boolean; onToggle: () => void; dot?: { color: string; title: string } | null }) {
  return (
    <button type="button" onClick={onToggle} aria-expanded={open} className="fd-lib"
      style={css(`display: flex; align-items: center; gap: 12px; width: 100%; padding: 8px 4px 6px; border-radius: 10px; text-align: left; ${open ? "" : "border-bottom: 1px solid var(--line-soft); border-radius: 0"}`)}>
      <span style={css("width: 48px; height: 34px; display: inline-flex; align-items: center; justify-content: center; flex: none")}>{mark}</span>
      <span style={css("min-width: 0; flex: 1")}>
        <span style={css("display: flex; align-items: center; gap: 6px; font-size: 13px; font-weight: 600")}>
          <span style={css("white-space: nowrap; overflow: hidden; text-overflow: ellipsis")}>{name}</span>
          {dot ? <span className="dot" title={tt(dot.title)} style={css(`width: 6px; height: 6px; background: ${dot.color}; flex: none`)}></span> : null}
        </span>
        <span className="mono" style={css("display: block; font-size: 11px; color: var(--muted); white-space: nowrap; overflow: hidden; text-overflow: ellipsis")}>{sub}</span>
      </span>
      {count != null ? <span className="mono" style={css("font-size: 11.5px; color: var(--text-2)")}>{count}</span> : null}
      <span className="ms" aria-hidden="true" style={css("font-size: 18px; color: var(--muted);")}>{open ? "expand_more" : "chevron_right"}</span>
    </button>
  );
}

const DOT_BY_STATE: Record<string, { color: string; title: string }> = {
  Connected: { color: "var(--green)", title: "连着" },
  Connecting: { color: "var(--amber)", title: "正在连" },
  Reconnecting: { color: "var(--amber)", title: "断了，正在重连" },
  Faulted: { color: "var(--red)", title: "出错了" },
  Disconnected: { color: "var(--faint)", title: "没连上" },
};

export function Library({ devices, cmds, onAdd, target, usage }: { devices: CanvasDevice[]; cmds: Record<string, CmdState>; onAdd: (w: AddWhat) => void; target: ReactNode; usage: Map<string, number> }) {
  const [q, setQ] = useState("");
  // 收起来的组：逻辑、通用一开始收着
  const [shut, setShut] = useState<Set<string>>(() => new Set(["@logic", "@general"]));
  const live = useLive((s) => s.devices);
  const query = q.trim().toLowerCase();
  const match = (s: string) => !query || s.toLowerCase().includes(query);
  const logic = LOGIC.filter((i) => match(i.label));
  const general = GENERAL.filter((i) => match(i.label));
  const isOpen = (k: string) => !!query || !shut.has(k);
  const toggle = (k: string) => setShut((s) => { const n = new Set(s); if (n.has(k)) n.delete(k); else n.add(k); return n; });
  const logicKey = (k: string) => `@${k}`;

  return (
    <section className="card" style={css("width: 340px; flex: none; display: flex; flex-direction: column; min-height: 0; padding-bottom: 0")}>
      <style>{".fd-cmd .fd-plus{display:none}.fd-cmd:hover:not(:disabled) .fd-plus{display:inline-flex}.fd-cmd:hover:not(:disabled) .fd-used{display:none}"}</style>
      <div style={css("display: flex; align-items: center; margin-bottom: 10px")}>
        <h3 style={css("margin: 0; flex: 1")}>{tt("指令")}</h3>
        <span className="muted" style={css("font-size: 12px")}>{tt("只列画布上有的设备")}</span>
      </div>
      <div className="pv" style={css("margin-bottom: 2px")}>
        <span className="ms line" aria-hidden="true" style={css("font-size: 18px; color: var(--muted);")}>{"search"}</span>
        <input placeholder={tt("搜指令、设备")} aria-label={tt("搜指令")} value={q} onChange={(e) => setQ(e.target.value)} style={css("font-family: inherit; font-weight: 400")} />
        {q ? (
          <button type="button" aria-label={tt("清掉")} onClick={() => setQ("")} style={css("display: inline-flex; color: var(--faint)")}>
            <span className="ms" aria-hidden="true" style={css("font-size: 16px;")}>{"close"}</span>
          </button>
        ) : null}
      </div>
      {target}
      <div style={css("flex: 1; min-height: 0; overflow: auto; padding-bottom: 14px")}>
        {devices.length === 0 ? (
          <div style={css("font-size: 12px; color: var(--muted); padding: 12px 4px 0")}>{tt("工艺画布上还没有设备，先去工艺画布里放设备。")}</div>
        ) : null}
        {devices.map((d) => {
          const st = cmds[d.type];
          const list = (st?.list ?? []).filter((c) => match(c.name) || match(d.name));
          if (query && st?.list && list.length === 0) return null;
          const open = isOpen(d.id);
          const ld = live.find((x) => x.id === d.id);
          const img = deviceImage(d.type);
          return (
            <div key={d.id}>
              <GroupHead
                mark={img ? <img src={img} alt="" style={css("max-width: 48px; max-height: 34px; object-fit: contain")} />
                  : <span className="ms line" aria-hidden="true" style={css("font-size: 22px; color: var(--slate);")}>{deviceIcon(d.category)}</span>}
                name={d.name}
                sub={[d.id, d.driverName || d.type].filter(Boolean).join(" · ")}
                count={st?.list ? st.list.length : null}
                open={open}
                onToggle={() => toggle(d.id)}
                dot={ld ? DOT_BY_STATE[ld.state] ?? null : live.length ? { color: "var(--faint)", title: "Runtime 里没有这台设备" } : null}
              />
              {!open ? null : st?.error ? (
                <div className="perr" style={css("padding: 0 4px 4px")}>{`命令表读不出来：${st.error}`}</div>
              ) : !st?.list ? (
                <div style={css("font-size: 12px; color: var(--muted); padding: 0 4px 4px")}>{tt("正在读命令…")}</div>
              ) : st.list.length === 0 ? (
                <div style={css("font-size: 12px; color: var(--muted); padding: 0 4px 4px")}>{tt("这个驱动没有给命令")}</div>
              ) : (
                list.map((c) => (
                  <Row key={c.name} used={usage.get(`${d.id}/${c.name}`) ?? 0} onAdd={onAdd}
                    it={{ key: c.name, label: c.name, hint: cmdHint(c), sym: { shape: "dev", icon: commandIcon(c.name) }, title: c.helpText || undefined, what: { device: d, command: c } }} />
                ))
              )}
            </div>
          );
        })}
        {logic.length ? (
          <div style={css("margin-top: 6px")}>
            <GroupHead
              mark={<LibSym sym={{ shape: "logic", icon: "call_split" }} />}
              name={tt("逻辑")}
              sub={tt("电脑判断 · 如果、重复、两路同时、等到、连着用")}
              count={LOGIC.length}
              open={isOpen(logicKey("logic"))}
              onToggle={() => toggle(logicKey("logic"))}
            />
            {isOpen(logicKey("logic")) ? logic.map((it) => <Row key={it.key} it={it} used={usage.get(`@${it.key}`) ?? 0} onAdd={onAdd} />) : null}
          </div>
        ) : null}
        {general.length ? (
          <div>
            <GroupHead
              mark={<LibSym sym={{ shape: "general", icon: "edit_note" }} />}
              name={tt("通用")}
              sub={tt("电脑做 · 等待、设变量、记一笔、发通知、样品、结束")}
              count={GENERAL.length}
              open={isOpen(logicKey("general"))}
              onToggle={() => toggle(logicKey("general"))}
            />
            {isOpen(logicKey("general")) ? general.map((it) => <Row key={it.key} it={it} used={usage.get(`@${it.key}`) ?? 0} onAdd={onAdd} />) : null}
          </div>
        ) : null}
      </div>
    </section>
  );
}
