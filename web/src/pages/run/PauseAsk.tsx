import { useEffect, useRef, useState, type ReactNode } from "react";
import { api } from "../../api/rest";
import { useLive } from "../../api/live";
import type { FlowDefinition, FlowRunDto } from "../../api/types";
import { duration } from "../../app/format";
import { css } from "../../design/css";
import { t as tt } from "../../i18n";
import { currentIter, loopTotal, type StepCtx } from "./model";

/** 单选的一行（画板 Helm-PauseAsk：选中是灰底 + 黑圈，灰掉的写为什么） */
function Choice({ on, title, sub, subColor, disabled, why, onPick }: {
  on: boolean; title: string; sub: ReactNode; subColor?: string; disabled?: boolean; why?: string; onPick: () => void;
}) {
  return (
    <label title={why ? tt(why) : undefined}
      style={{ ...css("display: flex; gap: 10px; padding: 9px 10px; border-radius: 10px; cursor: pointer"), ...(on ? css("background: #F2F3F6") : {}), ...(disabled ? css("opacity: .5; cursor: default") : {}) }}>
      <input type="radio" checked={on} disabled={disabled} onChange={onPick} aria-label={tt(title)} style={css("position: absolute; opacity: 0; width: 0; height: 0")} />
      <span style={css(on ? "width: 18px; height: 18px; border-radius: 50%; box-shadow: inset 0 0 0 5.5px var(--text); flex: none; margin-top: 1px" : "width: 18px; height: 18px; border-radius: 50%; box-shadow: inset 0 0 0 1.5px #BFC4CC; flex: none; margin-top: 1px")}></span>
      <div>
        <div style={css(on ? "font-size: 13px; font-weight: 600" : "font-size: 13px; font-weight: 500")}>{tt(title)}</div>
        <div style={{ ...css("font-size: 11.5px; line-height: 1.45"), color: subColor ?? "var(--muted)" }}>{sub}</div>
      </div>
    </label>
  );
}

/**
 * 点「暂停」后弹出来的小卡（画板 Helm-PauseAsk）：什么时候停、停着的时候设备怎么样、为什么停。
 * Runtime 只能在两步之间停（正在做的这一步做完），所以「现在就停」灰着。
 */
export function PauseAsk({ run, flow, ctx, stepNo, onClose, onDone }: {
  run: FlowRunDto; flow: FlowDefinition; ctx: StepCtx; stepNo: Record<string, number>;
  onClose: () => void; onDone: (r: FlowRunDto) => void;
}) {
  const devices = useLive((s) => s.devices);
  const interactions = useLive((s) => s.interactions);
  const [keep, setKeep] = useState(true);
  const [reason, setReason] = useState("");
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const box = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const click = (e: MouseEvent) => { if (box.current && !box.current.contains(e.target as Node)) onClose(); };
    const key = (e: KeyboardEvent) => { if (e.key === "Escape") onClose(); };
    document.addEventListener("mousedown", click);
    document.addEventListener("keydown", key);
    return () => { document.removeEventListener("mousedown", click); document.removeEventListener("keydown", key); };
  }, [onClose]);

  // 现在在做哪一步（最里面那层）
  const actives = [...ctx.actives].sort((a, b) => b.path.split("/").length - a.path.split("/").length);
  const isBox = (id: string) => ["loop", "if", "parallel", "hold"].includes(ctx.info[id]?.node.kind ?? "");
  // 最里面那层、而且是真正在做的一步（循环、判断这些「框」不算）
  const leaf = actives.find((a) => !isBox(a.nodeId) && !actives.some((o) => o !== a && o.path.startsWith(a.path + "/"))) ?? null;
  const loop = leaf ? ctx.info[leaf.nodeId]?.loop ?? null : null;
  const iter = loop ? currentIter(loop.path, run, ctx.nodes) : null;
  const total = loop ? loopTotal(loop.node) : null;
  const where = leaf
    ? [stepNo[leaf.nodeId] ? `现在在第 ${stepNo[leaf.nodeId]} 步「${leaf.displayName}」` : `现在在「${leaf.displayName}」`,
      iter != null ? (total ? `第 ${iter + 1} / ${total} 遍` : `第 ${iter + 1} 遍`) : null].filter(Boolean).join(" · ")
    : "现在在两步之间";
  // 正在等的倒计时：知道还要多久
  const countdown = interactions.find((i) => i.runId === run.runId && i.kind === "Countdown" && i.deadline && (!leaf || i.nodeId === leaf.nodeId));
  const left = countdown?.deadline ? new Date(countdown.deadline).getTime() - Date.now() : null;
  const afterStep = leaf
    ? `${left != null && left > 0 ? `大约还要 ${duration(left)}` : `「${leaf.displayName}」做完就停`} · 接着跑时从下一步开始`
    : "马上停 · 接着跑时从下一步开始";

  const busyDevices = flow.deviceIds
    .map((id) => ({ name: flow.deviceDisplayNames[id] ?? devices.find((d) => d.id === id)?.name ?? id, dev: devices.find((d) => d.id === id) }))
    .filter((x) => x.dev && x.dev.activeStates.length);
  const keepText = busyDevices.length
    ? busyDevices.map((x) => `${x.name} 照常（${x.dev!.activeStates.join("、")}）`).join(" · ")
    : "设备照常，只是流程不往下走";
  const stopText = busyDevices.length
    ? `${busyDevices.map((x) => x.name).join("、")} 暂停正在做的（泵停、停止加热……）· 接着跑时恢复`
    : "现在没有设备在做事；有的话会暂停（泵停、停止加热……），接着跑时恢复";

  const submit = async () => {
    setBusy(true);
    setErr(null);
    try {
      const r = await api.pauseRun(run.runId, { keepDevices: keep, reason: reason.trim() || undefined });
      onDone(r);
    } catch (e) {
      setErr((e as Error).message);
      setBusy(false);
    }
  };

  return (
    <div ref={box} role="dialog" aria-label={tt("暂停这个流程")}
      style={css("position: absolute; right: -40px; top: calc(100% + 12px); width: 400px; padding: 16px 18px 14px; background: #fff; border-radius: 16px; box-shadow: 0 16px 40px -12px rgba(16,24,40,0.28), 0 0 0 1px rgba(16,24,40,0.06); z-index: 30; text-align: left; cursor: default")}>
      <span style={css("position: absolute; right: 74px; top: -7px; width: 14px; height: 14px; background: #fff; transform: rotate(45deg); box-shadow: -1px -1px 0 rgba(16,24,40,0.06)")}></span>
      <div style={css("font-size: 15px; font-weight: 600")}>{tt("暂停这个流程？")}</div>
      <div style={css("font-size: 12px; color: var(--muted); margin-top: 2px")}>{tt(where)}</div>
      <div style={css("font-size: 12px; color: var(--text-2); margin: 14px 0 4px")}>{tt("什么时候停")}</div>
      <Choice on title="做完这一步再停" sub={tt(afterStep)} onPick={() => {}} />
      <Choice on={false} disabled title="现在就停" why="还没做：Runtime 现在只能在两步之间停"
        sub={tt("还没做：Runtime 现在只能在两步之间停，正在做的这一步会做完")} onPick={() => {}} />
      <div style={css("font-size: 12px; color: var(--text-2); margin: 12px 0 4px")}>{tt("停着的时候，设备")}</div>
      <Choice on={keep} title="保持现在的样子" sub={tt(keepText)} onPick={() => setKeep(true)} />
      <Choice on={!keep} title="都停下来" sub={tt(stopText)} subColor={busyDevices.length ? "var(--amber)" : undefined} onPick={() => setKeep(false)} />
      <div style={css("font-size: 12px; color: var(--text-2); margin: 12px 0 6px")}>
        {tt("为什么停")}{" "}
        <span style={css("color: var(--faint)")}>{tt("· 记进审计和这次运行的操作记录，可以不写")}</span>
      </div>
      <div className="pv">
        <input value={reason} maxLength={500} onChange={(e) => setReason(e.target.value)} placeholder={tt("比如：取样看一下颜色")} aria-label={tt("为什么停")}
          onKeyDown={(e) => { if (e.key === "Enter" && !busy) void submit(); }} style={css("font-family: inherit; font-weight: 400; font-size: 12.5px")} />
      </div>
      {err ? <div role="alert" style={css("font-size: 12px; color: var(--red); margin-top: 8px")}>{err}</div> : null}
      <div style={css("display: flex; align-items: center; gap: 12px; margin-top: 14px; padding-top: 12px; border-top: 1px solid var(--line-soft)")}>
        <span style={css("font-size: 11.5px; color: var(--faint)")}>{tt("急停不在这里，按机器上的红按钮")}</span>
        <span style={css("flex: 1")}></span>
        <button type="button" className="link" style={css("color: var(--text)")} onClick={onClose}>{tt("不停了")}</button>
        <button type="button" className="btn primary" style={css("background: var(--text)")} disabled={busy} onClick={() => void submit()}>
          <span className="ms" aria-hidden="true" style={css("font-size: 17px;")}>{"pause"}</span>
          {tt(busy ? "在暂停…" : "暂停")}
        </button>
      </div>
    </div>
  );
}
