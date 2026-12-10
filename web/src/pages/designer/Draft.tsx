import { useEffect, useRef, useState } from "react";
import { api } from "../../api/rest";
import type { DraftStepDto, FlowDraftDto } from "../../api/types";
import { XiaotongAvatar } from "../../app/XiaotongAvatar";
import { css } from "../../design/css";
import { newDeviceCommand, newLogic, setParam, setPolicy, setProps, setTimeLimit, type EditNode, type Policy } from "../../flow/archive";
import { t as tt } from "../../i18n";
import { commandIcon } from "./model";

/**
 * 小桐 · 帮你写流程（画板 XtFlow）：说一句要做什么，小桐写一份草稿；Runtime 一步一步查过（设备、命令、参数、范围）。
 * 「放进流程，接着改」把草稿变成真的步骤，加在选中的那一步后面（没选就加在最后），可以撤销；存、提交审核还是人做。
 * 认不了的步骤（标红）在的时候放不进去：接着说让它改，或者重写。
 */

type Turn = { role: "user" | "assistant"; text: string; draft?: FlowDraftDto; error?: boolean };

const EXAMPLE = "先把背压设到 3.5，炉子升到 330 度，稳了以后每 5 分钟读一次温度，超过 80 就把流速降到 1.4，一共读 6 次";

export function DraftPanel({ projectId, whyEdit, where, onInsert, onClose }: {
  projectId: string;
  whyEdit: string | null;
  // 「加在第 4 步后面」「加在最后」
  where: string;
  onInsert: (nodes: EditNode[], count: number) => void;
  onClose: () => void;
}) {
  const [turns, setTurns] = useState<Turn[]>([]);
  const [input, setInput] = useState("");
  const [busy, setBusy] = useState(false);
  const listRef = useRef<HTMLDivElement>(null);
  useEffect(() => { listRef.current?.scrollTo({ top: listRef.current.scrollHeight, behavior: "smooth" }); }, [turns.length, busy]);

  const last = [...turns].reverse().find((t) => t.draft)?.draft ?? null;
  const send = async (text: string) => {
    const q = text.trim();
    if (!q || busy) return;
    const kept = turns.filter((t) => !t.error);
    const next: Turn[] = [...kept, { role: "user", text: q }];
    setTurns(next);
    setInput("");
    setBusy(true);
    try {
      // 前面的草稿原样带回去（assistant 那一轮是草稿的 JSON），小桐在上面改
      const d = await api.draftFlow(projectId, next.map((t) => ({ role: t.role, text: t.draft ? t.draft.raw : t.text })));
      setTurns([...next, { role: "assistant", text: d.say, draft: d }]);
    } catch (e) {
      setTurns([...next, { role: "assistant", text: (e as Error).message, error: true }]);
    } finally {
      setBusy(false);
    }
  };
  const blocked = whyEdit ?? (last && last.problems > 0 ? `有 ${last.problems} 步认不了（标红的）：接着说让小桐改，或者重写` : null);

  return (
    <aside aria-label={tt("小桐 · 帮你写流程")}
      // 在这一栏里按的键不给设计器（不然删除、上下移会作用到选中的步骤）；Esc 关掉（输入法在选字时不算）
      onKeyDown={(e) => { e.stopPropagation(); if (e.key === "Escape" && !e.nativeEvent.isComposing) onClose(); }}
      style={css("position: fixed; left: 16px; top: 76px; bottom: 16px; width: 460px; z-index: 40; display: flex; flex-direction: column; background: #fff; border-radius: 18px; box-shadow: 0 0 0 1px var(--line), 0 20px 50px -20px rgba(16,24,40,.35)")}>
      <div style={css("display: flex; align-items: flex-start; gap: 10px; padding: 14px 16px 10px; border-bottom: 1px solid var(--line-soft)")}>
        <XiaotongAvatar size={40} />
        <div style={css("flex: 1; min-width: 0")}>
          <div style={css("font-size: 14px; font-weight: 600")}>{tt("小桐 · 帮你写流程")}</div>
          <div className="muted" style={css("font-size: 11.5px")}>{tt("只会写草稿，放进去之前你都能改")}</div>
        </div>
        <button type="button" className="link" title={tt("关闭")} aria-label={tt("关闭")} onClick={onClose} style={css("color: var(--muted)")}>
          <span className="ms" aria-hidden="true" style={css("font-size: 20px;")}>{"close"}</span>
        </button>
      </div>

      <div ref={listRef} style={css("flex: 1; min-height: 0; overflow: auto; padding: 14px 16px; display: flex; flex-direction: column; gap: 12px")}>
        {!turns.length ? (
          <div className="muted" style={css("font-size: 12.5px; line-height: 1.7")}>
            {tt("说说这个流程要做什么：用哪台设备、设成多少、等多久、什么时候判断。小桐只用工艺画布上的设备和它们的命令；写出来的每一步 Runtime 都会查一遍。")}
            <button type="button" onClick={() => setInput(EXAMPLE)} style={css("display: block; text-align: left; margin-top: 10px; padding: 10px 12px; border-radius: 12px; background: var(--well); font-size: 12.5px; color: var(--text-2); line-height: 1.6")}>
              <span className="muted" style={css("display: block; font-size: 11px; margin-bottom: 2px")}>{tt("比如（点一下填进去）")}</span>{tt(EXAMPLE)}
            </button>
          </div>
        ) : null}
        {turns.map((t, i) => t.role === "user" ? (
          <div key={i} style={css("align-self: flex-end; max-width: 85%; padding: 8px 12px; border-radius: 14px; background: #F2F3F6; font-size: 13px; white-space: pre-wrap")}>{t.text}</div>
        ) : t.draft ? (
          <DraftCard key={i} d={t.draft} stale={t.draft !== last} />
        ) : (
          <div key={i} role={t.error ? "alert" : undefined} style={{ ...css("font-size: 13px; line-height: 1.6"), color: t.error ? "var(--red)" : undefined }}>{t.text}</div>
        ))}
        {busy ? <div className="muted" style={css("font-size: 12.5px")}>{tt("小桐在写…（要几十秒）")}</div> : null}
      </div>

      <div style={css("padding: 10px 16px 14px; border-top: 1px solid var(--line-soft)")}>
        {last && !busy ? (
          <div style={css("display: flex; align-items: center; gap: 8px; margin-bottom: 10px")}>
            <button type="button" className="btn line" style={css("height: 34px")} onClick={() => { setTurns([]); setInput(""); }}>{tt("重写")}</button>
            <span style={css("flex: 1")}></span>
            <button type="button" className="btn primary" style={css(`height: 34px; background: var(--text)${blocked ? "; opacity: .45" : ""}`)} disabled={!!blocked}
              title={blocked ? tt(blocked) : tt(`${where}，可以撤销`)} onClick={() => onInsert(toNodes(last.steps), last.stepCount)}>
              <span className="ms" aria-hidden="true" style={css("font-size: 18px;")}>{"playlist_add"}</span>{tt("放进流程，接着改")}
            </button>
          </div>
        ) : null}
        {last && !busy && !blocked ? (
          <div className="muted" style={css("font-size: 11.5px; margin: -4px 0 8px; text-align: right")}>
            {tt(turns[turns.length - 1]?.error ? `刚才那句没改成，放进去的是上一份草稿 · ${where}` : where)}
          </div>
        ) : null}
        <div style={css("display: flex; align-items: flex-end; gap: 8px; padding: 8px 8px 8px 12px; border-radius: 14px; box-shadow: inset 0 0 0 1px var(--edge)")}>
          <textarea value={input} onChange={(e) => setInput(e.target.value)} rows={2} disabled={busy} aria-label={tt("跟小桐说要做什么")} maxLength={2000}
            placeholder={tt(last ? "接着说，比如「读温度的时候把压力也读上」" : "说说要做什么")}
            onKeyDown={(e) => { if (e.key === "Enter" && !e.shiftKey && !e.nativeEvent.isComposing && e.keyCode !== 229) { e.preventDefault(); void send(input); } }}
            style={css("flex: 1; border: none; outline: none; resize: none; font: inherit; font-size: 13px; background: transparent")} />
          <button type="button" className="round" aria-label={tt("发送")} disabled={busy || !input.trim()} onClick={() => void send(input)}
            style={css("width: 32px; height: 32px; border-radius: 50%; background: var(--text); color: #fff; display: inline-flex; align-items: center; justify-content: center; flex: none")}>
            <span className="ms" aria-hidden="true" style={css("font-size: 18px;")}>{"arrow_upward"}</span>
          </button>
        </div>
      </div>
    </aside>
  );
}

function DraftCard({ d, stale }: { d: FlowDraftDto; stale: boolean }) {
  return (
    <div style={{ ...css("font-size: 13px; line-height: 1.6"), opacity: stale ? 0.55 : 1 }}>
      <div>{d.say}</div>
      <div style={css("margin-top: 8px; border-radius: 12px; box-shadow: inset 0 0 0 1px var(--edge); padding: 10px 12px")}>
        <div style={css("display: flex; align-items: baseline; gap: 8px; margin-bottom: 6px")}>
          <b style={css("font-size: 13px")}>{tt(`草稿 · ${d.title}`)}</b>
          <span className="muted mono" style={css("font-size: 11.5px")}>{tt(`${d.stepCount} 步`)}</span>
          {stale ? <span className="muted" style={css("font-size: 11.5px")}>{tt("· 上一版")}</span> : null}
        </div>
        <StepList steps={d.steps} depth={0} />
      </div>
      {d.assumptions.length ? (
        <div style={css("margin-top: 10px")}>
          <div style={css("font-size: 12px; font-weight: 600")}>{tt("我替你定了这几样，不对就改")}</div>
          {d.assumptions.map((a, i) => <div key={i} style={css("font-size: 12px; color: var(--text-2)")}>{`· ${a}`}</div>)}
        </div>
      ) : null}
      {d.checks.length || d.warnings.length ? (
        <div style={css("margin-top: 10px")}>
          <div style={css("font-size: 12px; font-weight: 600")}>{tt("检查过了")}</div>
          {d.checks.map((c, i) => (
            <div key={i} style={{ ...css("display: flex; gap: 6px; font-size: 12px"), color: d.problems ? "var(--red)" : "var(--text-2)" }}>
              <span className="ms" aria-hidden="true" style={{ ...css("font-size: 15px; margin-top: 2px"), color: d.problems ? "var(--red)" : "var(--green)" }}>{d.problems ? "error" : "check_circle"}</span>{c}
            </div>
          ))}
          {d.warnings.map((w, i) => (
            <div key={i} style={css("display: flex; gap: 6px; font-size: 12px; color: var(--amber-deep)")}>
              <span className="ms" aria-hidden="true" style={css("font-size: 15px; margin-top: 2px; color: var(--amber)")}>{"warning"}</span>{w}
            </div>
          ))}
        </div>
      ) : null}
      <div className="muted" style={css("font-size: 11px; margin-top: 6px")}>{tt(`${d.sees} · ${d.modelName} · ${d.seconds.toFixed(1)} s`)}</div>
    </div>
  );
}

const ICON: Record<string, string> = { log: "edit_note", notify: "notifications", wait: "timer", waitStable: "hourglass_top", waitUntil: "hourglass_top", if: "question_mark", loop: "repeat", parallel: "call_split", set: "data_object", end: "flag" };
const BRANCH: Record<string, string[]> = { if: ["是", "否"], loop: ["每一遍"] };

function StepList({ steps, depth }: { steps: DraftStepDto[]; depth: number }) {
  return (
    <div style={{ paddingLeft: depth ? 14 : 0, borderLeft: depth ? "1.5px solid var(--line)" : undefined, marginLeft: depth ? 10 : 0 }}>
      {steps.map((s, i) => (
        <div key={i}>
          <div style={css("display: flex; gap: 8px; align-items: flex-start; padding: 3px 0")}>
            <span style={css(`width: 22px; height: 22px; flex: none; display: inline-flex; align-items: center; justify-content: center; ${s.do === "device" ? "border-radius: 50%; box-shadow: inset 0 0 0 1.5px #BFC4CC" : s.do === "if" || s.do === "loop" || s.do === "parallel" ? "border-radius: 50%; background: var(--text); color: #fff" : "border-radius: 6px; background: var(--track)"}`)}>
              <span className="ms" aria-hidden="true" style={css("font-size: 14px")}>{s.do === "device" ? commandIcon(s.command ?? "") : ICON[s.do] ?? "help"}</span>
            </span>
            <div style={css("min-width: 0; font-size: 12.5px")}>
              <span>{s.text}</span>
              {s.deviceName ? <span className="muted">{` · ${s.deviceName}`}</span> : null}
              {s.problem ? <div style={css("color: var(--red); font-size: 12px")}>{s.problem}</div> : null}
            </div>
          </div>
          {s.branches.map((b, k) => (
            <div key={k}>
              {s.do !== "loop" ? <div className="muted" style={css("font-size: 11px; margin-left: 30px")}>{tt(BRANCH[s.do]?.[k] ?? `第 ${k + 1} 路`)}{b.length ? "" : tt(" · 跳过")}</div> : null}
              {b.length ? <StepList steps={b} depth={depth + 1} /> : null}
            </div>
          ))}
        </div>
      ))}
    </div>
  );
}

/** 草稿 → 设计器里的步骤（默认值和左边点出来的一样，再填上草稿里的数）。 */
export function toNodes(steps: DraftStepDto[]): EditNode[] {
  return steps.map(toNodeAll);
}

/** 再加上每种步骤都能有的：再加的条件、最多做多久、出错了怎么办 */
function toNodeAll(s: DraftStepDto): EditNode {
  let n = toNode(s);
  if (s.more?.length && (s.do === "if" || s.do === "waitUntil"))
    n = setProps(n, { MoreConditions: s.more.map((c) => ({ Left: c.left, Operator: c.op, Right: c.right })), Combine: s.anyOf ? "Or" : "And" });
  if (s.timeLimitSeconds) n = setTimeLimit(n, s.timeLimitSeconds);
  const kind: Record<string, Policy["kind"]> = { pause: "PauseForOperator", retry: "Retry", skip: "Continue", stop: "Abort" };
  if (s.onError === "stop") {
    // 说了「出错就中止」：明写出来（不写会按流程默认的出错处理走，可能是跳过或重试）
    n = { ...n, raw: { ...n.raw, ExecutionProperties: { ...((n.raw.ExecutionProperties ?? {}) as Record<string, unknown>), ErrorPolicy: "Abort" } } };
  } else if (s.onError && kind[s.onError]) {
    // 重试之间隔 5 s（设备读不到马上再读多半还是读不到）
    n = setPolicy(n, { kind: kind[s.onError], retryCount: s.retries ?? 2, retryIntervalSeconds: 5 });
  }
  return n;
}

function toNode(s: DraftStepDto): EditNode {
  switch (s.do) {
    case "device": {
      let n = newDeviceCommand(s.deviceId ?? "", s.deviceName ?? "", s.command ?? "");
      for (const [k, v] of Object.entries(s.params)) n = setParam(n, k, v);
      return n;
    }
    case "wait":
      return setProps(newLogic("wait"), { WaitTime: s.waitValue ?? 5, TimeUnit: s.waitUnit ?? "Seconds", Description: s.text });
    case "waitStable":
      return setProps(newLogic("wait"), {
        WaitMode: "Stability", WaitForStability: true, StabilityDeviceIds: s.stableDeviceIds, WaitTime: s.waitValue ?? 0, TimeUnit: s.waitUnit ?? "Seconds",
        StabilityTimeoutSeconds: s.timeoutSeconds ?? 3600, Description: s.text,
      });
    case "waitUntil":
      return setProps(newLogic("waitUntil"), {
        ConditionLeftVariable: s.left ?? "", ConditionOperator: s.op ?? "GreaterThanOrEqual", ConditionRightValue: s.right ?? "",
        IsInfiniteTimeout: s.timeoutSeconds == null, TimeoutSeconds: s.timeoutSeconds ?? 30, Description: s.text,
      });
    case "if": {
      const n = setProps(newLogic("if"), { LeftOperand: s.left ?? "", Operator: s.op ?? "GreaterThan", RightOperand: s.right ?? "" });
      return { ...n, slots: n.slots.map((slot, k) => ({ ...slot, nodes: toNodes(s.branches[k] ?? []) })) };
    }
    case "loop": {
      const n = setProps(newLogic("loop"), { LoopCount: s.count ?? "1", WaitTime: s.gapMs ?? 0 });
      return { ...n, slots: [{ ...n.slots[0], nodes: toNodes(s.branches[0] ?? []) }] };
    }
    case "parallel": {
      const n = newLogic("parallel");
      return { ...n, slots: s.branches.map((b, k) => ({ key: `b${k}`, label: `第 ${k + 1} 路`, nodes: toNodes(b) })) };
    }
    case "log":
      return setProps(newLogic("log"), { Items: s.items, Note: s.note ?? "" });
    case "notify":
      return setProps(newLogic("notify"), { Title: s.title ?? "", Text: s.body ?? "", Level: s.level ?? "info", ChannelIds: s.channelIds });
    case "set":
      return setProps(newLogic("setVariable"), { VariableName: s.varName ?? "", VariableValue: s.varValue ?? "", VariableType: s.varType ?? "String" });
    default:
      return newLogic("end");
  }
}
