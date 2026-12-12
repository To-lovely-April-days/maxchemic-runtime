import { useState, type ReactNode } from "react";
import { css } from "../../design/css";
import { t as tt } from "../../i18n";
import { deviceIcon, deviceImage } from "../../app/deviceImages";
import type { LogicTemplate } from "../../flow/archive";
import type { DeviceCommandDto } from "../../api/types";
import { commandForm, commandIcon, type CanvasDevice, type CmdState, type Sym } from "./model";
import { devCircle, devIconClass, NOT_YET, SYM_DEV_ICON, SYM_GEN_BG, SYM_GEN_ICON } from "./ui";

/** 左边「指令」面板（画板 Helm-Flow 左栏）：画布上每台设备一组，逻辑一组，通用一组。点一下就加。 */
import { dragSource } from "./Dnd";

export type AddWhat = { device: CanvasDevice; command: DeviceCommandDto } | { logic: LogicTemplate };

type Item = { key: string; label: string; sym: Sym; title?: string; disabled?: boolean; what?: AddWhat };

const LOGIC: Item[] = [
  { key: "if", label: "如果…否则", sym: { shape: "diamond", icon: "question_mark" }, what: { logic: "if" } },
  { key: "loop", label: "重复 N 次", sym: { shape: "logic", icon: "repeat" }, what: { logic: "loop" } },
  { key: "par", label: "两路同时", sym: { shape: "logic", icon: "call_split" }, what: { logic: "parallel" } },
  { key: "until", label: "等到条件成立", sym: { shape: "logic", icon: "hourglass_top" }, what: { logic: "waitUntil" } },
  { key: "hold", label: "连着用", sym: { shape: "logic", icon: "link" }, what: { logic: "hold" }, title: "里面几步用到的轮流用设备（机械手、天平……）开始前一起借、做完一起还，中间不让给别的实验（旧程序打不开带这一步的流程）" },
];
const GENERAL: Item[] = [
  { key: "wait", label: "等待", sym: { shape: "general", icon: "timer" }, what: { logic: "wait" } },
  { key: "var", label: "设变量", sym: { shape: "general", icon: "data_object" }, what: { logic: "setVariable" } },
  { key: "log", label: "记一笔", sym: { shape: "general", icon: "edit_note" }, what: { logic: "log" }, title: "把这时候的读数、变量记进运行记录（旧程序打不开带这一步的流程）" },
  { key: "note", label: "发通知", sym: { shape: "general", icon: "notifications" }, what: { logic: "notify" }, title: "按设置 · 通知发到群里或邮箱（旧程序打不开带这一步的流程）" },
  { key: "sample", label: "样品", sym: { shape: "general", icon: "science" }, what: { logic: "sample" }, title: "新建样品、等样品放到位、记成移到哪 / 用完了（只记、不搬；旧程序打不开带这一步的流程）" },
  { key: "end", label: "结束", sym: { shape: "general", icon: "flag" }, what: { logic: "end" }, title: "流程走到这里就结束" },
];

function LibSym({ sym }: { sym: Sym }) {
  if (sym.shape === "diamond") {
    return (
      <span style={css("width: 42px; height: 42px; display: inline-flex; align-items: center; justify-content: center; flex: none")}>
        <span style={css("width: 30px; height: 30px; background: var(--ind); border-radius: 6px; transform: rotate(45deg); display: inline-flex; align-items: center; justify-content: center")}>
          <span style={css("transform: rotate(-45deg); display: inline-flex")}>
            <span className="ms" aria-hidden="true" style={css("font-size: 17.64px; color: #fff;")}>{sym.icon}</span>
          </span>
        </span>
      </span>
    );
  }
  const shape =
    sym.shape === "dev" ? `border-radius: 50%; ${devCircle(sym.form)}`
      : sym.shape === "logic" ? "border-radius: 50%; background: var(--ind)"
        : `border-radius: 10px; background: ${SYM_GEN_BG}`;
  return (
    <span style={css(`width: 42px; height: 42px; ${shape}; display: inline-flex; align-items: center; justify-content: center; flex: none`)}>
      <span className={sym.shape === "dev" ? devIconClass(sym.form) : "ms"} aria-hidden="true" style={css(`font-size: 21.0px; color: ${sym.shape === "dev" ? SYM_DEV_ICON : sym.shape === "logic" ? "#fff" : SYM_GEN_ICON};`)}>{sym.icon}</span>
    </span>
  );
}

function Grid({ items, onAdd }: { items: Item[]; onAdd: (w: AddWhat) => void }) {
  return (
    <div style={css("display: grid; grid-template-columns: repeat(4, 1fr); gap: 8px 2px")}>
      {items.map((it) => (
        <button
          key={it.key}
          type="button"
          className="fd-lib"
          disabled={it.disabled}
          title={it.disabled ? it.title ?? NOT_YET : it.title}
          onClick={() => it.what && onAdd(it.what)}
          draggable={!it.disabled && !!it.what}
          {...dragSource(() => (it.what ? { add: it.what } : null))}
          style={css("display: flex; flex-direction: column; align-items: center; gap: 5px; padding: 4px 0; border-radius: 10px")}
        >
          <LibSym sym={it.sym} />
          <span style={css("font-size: 11.5px; color: var(--text-2); text-align: center; line-height: 1.25")}>{tt(it.label)}</span>
        </button>
      ))}
    </div>
  );
}

function GroupHead({ mark, name, sub }: { mark: ReactNode; name: string; sub: string }) {
  return (
    <div style={css("display: flex; align-items: center; gap: 10px; padding: 12px 4px 8px")}>
      {mark}
      <div style={css("min-width: 0")}>
        <div style={css("font-size: 13px; font-weight: 600")}>{name}</div>
        <div style={css("font-size: 11px; color: var(--muted)")}>{sub}</div>
      </div>
    </div>
  );
}

const REGULATE: Item[] = [
  { key: "reg-start", label: "开始调节", sym: { shape: "logic", icon: "play_arrow" }, what: { logic: "regulateStart" }, title: "让一个回路开始调：定目标是多少。这一步做完马上往下走，回路在后台一直调（旧程序打不开带这一步的流程）" },
  { key: "reg-set", label: "改目标", sym: { shape: "logic", icon: "adjust" }, what: { logic: "regulateSet" }, title: "给正在调的回路换一个目标" },
  { key: "reg-wait", label: "等到稳定", sym: { shape: "logic", icon: "hourglass_top" }, what: { logic: "regulateWait" }, title: "等回路的实际值到了目标附近、并且保持住一会儿，再往下走" },
  { key: "reg-stop", label: "停止调节", sym: { shape: "logic", icon: "stop" }, what: { logic: "regulateStop" }, title: "回路停下来，输出写成它的安全输出。流程结束时没停的回路也会自己停" },
];

export function Library({ devices, cmds, onAdd, target, loops }: { devices: CanvasDevice[]; cmds: Record<string, CmdState>; onAdd: (w: AddWhat) => void; target: ReactNode; /** 工艺画布里定义了几个回路 */ loops: number }) {
  const [q, setQ] = useState("");
  const query = q.trim().toLowerCase();
  const match = (s: string) => !query || s.toLowerCase().includes(query);
  const logic = LOGIC.filter((i) => match(i.label));
  const general = GENERAL.filter((i) => match(i.label));
  const regulate = REGULATE.filter((i) => match(i.label)).map((i) => (loops ? i : { ...i, disabled: true, title: "这个项目还没有回路。先到工艺画布里点「回路」加一个" }));

  return (
    <section className="card" style={css("width: 330px; flex: none; display: flex; flex-direction: column; min-height: 0; padding-bottom: 0")}>
      <div style={css("display: flex; align-items: center; margin-bottom: 10px")}>
        <h3 style={css("margin: 0; flex: 1")}>{tt("指令")}</h3>
        <span className="muted" style={css("font-size: 12px")}>{tt("只列画布上有的设备")}</span>
      </div>
      <div className="pv" style={css("margin-bottom: 2px")}>
        <span className="ms line" aria-hidden="true" style={css("font-size: 18px; color: var(--muted);")}>{"search"}</span>
        <input placeholder={tt("搜指令")} aria-label={tt("搜指令")} value={q} onChange={(e) => setQ(e.target.value)} style={css("font-family: inherit; font-weight: 400")} />
        {q ? (
          <button type="button" aria-label={tt("清掉")} onClick={() => setQ("")} style={css("display: inline-flex; color: var(--faint)")}>
            <span className="ms" aria-hidden="true" style={css("font-size: 16px;")}>{"close"}</span>
          </button>
        ) : null}
      </div>
      {target}
      <div style={css("flex: 1; min-height: 0; overflow: auto; padding-bottom: 14px")}>
        {regulate.length ? (
          <>
            <GroupHead
              mark={
                <span style={css("width: 34px; height: 34px; border-radius: 50%; background: var(--ind); display: inline-flex; align-items: center; justify-content: center; flex: none")}>
                  <span className="ms" aria-hidden="true" style={css("font-size: 17.0px; color: #fff;")}>{"tune"}</span>
                </span>
              }
              name={tt("调节")}
              sub={loops ? `用工艺画布里的回路 · ${loops} 个` : tt("工艺画布里还没有回路")}
            />
            <Grid items={regulate} onAdd={onAdd} />
          </>
        ) : null}
        {devices.length === 0 ? (
          <div style={css("font-size: 12px; color: var(--muted); padding: 12px 4px 0")}>{tt("工艺画布上还没有设备，先去工艺画布里放设备。")}</div>
        ) : null}
        {devices.map((d) => {
          const st = cmds[d.type];
          // 已经并进别的指令里的不再列（老流程里用着的步骤照样能跑）
          const list = (st?.list ?? []).filter((c) => !c.hidden && (match(c.name) || match(d.name)));
          if (query && st?.list && list.length === 0) return null;
          return (
            <div key={d.id}>
              <GroupHead
                mark={
                  <span style={css("width: 34px; height: 34px; border-radius: 50%; box-shadow: inset 0 0 0 1.5px var(--edge); display: flex; align-items: center; justify-content: center; background: #fff; flex: none")}>
                    {deviceImage(d.type) ? (
                      <img src={deviceImage(d.type)!} alt="" style={css("max-width: 26px; max-height: 24px; object-fit: contain")} />
                    ) : (
                      <span className="ms line" aria-hidden="true" style={css("font-size: 18px; color: var(--slate);")}>{deviceIcon(d.category)}</span>
                    )}
                  </span>
                }
                name={d.name}
                sub={tt("设备自带命令")}
              />
              {st?.error ? (
                <div className="perr" style={css("padding: 0 4px 4px")}>{`命令表读不出来：${st.error}`}</div>
              ) : !st?.list ? (
                <div style={css("font-size: 12px; color: var(--muted); padding: 0 4px 4px")}>{tt("正在读命令…")}</div>
              ) : st.list.length === 0 ? (
                <div style={css("font-size: 12px; color: var(--muted); padding: 0 4px 4px")}>{tt("这个驱动没有给命令")}</div>
              ) : (
                <Grid
                  items={list.map((c) => ({ key: c.name, label: c.name, sym: { shape: "dev", icon: commandIcon(c.name), form: commandForm(c.name) }, title: c.helpText || undefined, what: { device: d, command: c } }))}
                  onAdd={onAdd}
                />
              )}
            </div>
          );
        })}
        {logic.length ? (
          <>
            <GroupHead
              mark={
                <span style={css("width: 34px; height: 34px; border-radius: 50%; background: var(--ind); display: inline-flex; align-items: center; justify-content: center; flex: none")}>
                  <span className="ms" aria-hidden="true" style={css("font-size: 17.0px; color: #fff;")}>{"call_split"}</span>
                </span>
              }
              name={tt("逻辑")}
              sub={tt("电脑判断")}
            />
            <Grid items={logic} onAdd={onAdd} />
          </>
        ) : null}
        {general.length ? (
          <>
            <GroupHead
              mark={
                <span style={css(`width: 34px; height: 34px; border-radius: 10px; background: ${SYM_GEN_BG}; display: inline-flex; align-items: center; justify-content: center; flex: none`)}>
                  <span className="ms" aria-hidden="true" style={css(`font-size: 17.0px; color: ${SYM_GEN_ICON};`)}>{"edit_note"}</span>
                </span>
              }
              name={tt("通用")}
              sub={tt("电脑做")}
            />
            <Grid items={general} onAdd={onAdd} />
          </>
        ) : null}
      </div>
    </section>
  );
}
