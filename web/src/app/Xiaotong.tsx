import { useEffect, useRef, useState } from "react";
import { api } from "../api/rest";
import type { AssistantReplyDto, AssistantStatusDto } from "../api/types";
import { css } from "../design/css";
import { t as tt } from "../i18n";
import { can, P, useMe } from "./permissions";
import { goSettings, useRouteParam, type Route } from "./router";
import { XiaotongAvatar } from "./XiaotongAvatar";

/**
 * 小桐（画板 Helm-Xiaotong / XtDoe）：每页左下角「问点什么」，点开是左边的一栏对话。
 * 在哪一页问的就带上那一页的情况：运行页带这次运行和最近的读数、报警；DOE 带这个 DOE 的每一次和模型；流程设计带这个流程。
 * 只会看和出主意，不能动设备。用哪个模型在「设置 · 小桐」里选。
 */

type Msg = { role: "user" | "assistant"; text: string; reply?: AssistantReplyDto; error?: boolean };
type Ctx = { kind: "run" | "doe" | "flow" | "page"; id: string | null };

function contextOf(route: Route, param: string | null): Ctx {
  if (route === "run") return { kind: "run", id: null };
  if (route === "doe" && param && param !== "new") return { kind: "doe", id: param };
  if (route === "flow" && param) return { kind: "flow", id: param };
  return { kind: "page", id: null };
}

const SUGGEST: Record<Ctx["kind"], string[]> = {
  run: ["现在跑到哪了，有什么不对劲的吗", "最近的报警是怎么回事", "这一遍还要多久"],
  doe: ["为什么建议下一组这样", "哪个变量影响最大", "还要做几次才够"],
  flow: ["这个流程是在做什么", "哪一步最可能出问题", "怎么改能更安全一点"],
  page: ["现在有流程在跑吗，跑得怎么样", "最近有什么报警"],
};

// 还没问之前：说会带上哪一页的情况（真正看到了什么，回答下面的「依据」写）
const SEES: Record<Ctx["kind"], string> = {
  run: "问的时候带上：这次运行、读数、报警",
  doe: "问的时候带上：这个 DOE 的每一次、模型、流程",
  flow: "问的时候带上：这个流程的每一步",
  page: "问的时候带上：现在的运行和报警",
};

export function Xiaotong({ route }: { route: Route }) {
  const me = useMe();
  const param = useRouteParam();
  const ctx = contextOf(route, param);
  const key = `${ctx.kind}:${ctx.id ?? ""}`;
  const [open, setOpen] = useState(false);
  const [status, setStatus] = useState<AssistantStatusDto | null>(null);
  const [statusErr, setStatusErr] = useState<string | null>(null);
  const [threads, setThreads] = useState<Record<string, Msg[]>>({});
  const [input, setInput] = useState("");
  const [busy, setBusy] = useState(false);
  const listRef = useRef<HTMLDivElement>(null);
  const msgs = threads[key] ?? [];

  useEffect(() => {
    if (!open) return;
    setStatusErr(null);
    api.assistantStatus().then(setStatus, (e: Error) => { setStatus(null); setStatusErr(e.message); });
  }, [open]);
  // 换了人（锁屏换人、退出再登录）：上一个人的对话不留
  const uid = me?.user.id ?? null;
  useEffect(() => { setThreads({}); setInput(""); setOpen(false); }, [uid]);
  useEffect(() => { listRef.current?.scrollTo({ top: listRef.current.scrollHeight, behavior: "smooth" }); }, [msgs.length, busy]);

  if (!me || route === "login" || route === "screen") return null;

  const ask = async (text: string) => {
    const q = text.trim();
    if (!q || busy) return;
    const next: Msg[] = [...msgs.filter((m) => !m.error), { role: "user", text: q }];
    setThreads((t) => ({ ...t, [key]: next }));
    setInput("");
    setBusy(true);
    try {
      const r = await api.assistantChat(ctx, next.map((m) => ({ role: m.role, text: m.text })));
      setThreads((t) => ({ ...t, [key]: [...next, { role: "assistant", text: r.text, reply: r }] }));
    } catch (e) {
      setThreads((t) => ({ ...t, [key]: [...next, { role: "assistant", text: (e as Error).message, error: true }] }));
    } finally {
      setBusy(false);
    }
  };

  if (!open) {
    return (
      <button type="button" onClick={() => setOpen(true)} title={tt("小桐助手")}
        style={css("position: fixed; left: 22px; bottom: 18px; display: flex; align-items: flex-end; gap: 8px; z-index: 30")}>
        <XiaotongAvatar size={56} />
        <span style={css("height: 30px; padding: 0 12px; border-radius: 99px; background: #fff; box-shadow: 0 0 0 1px var(--line); font-size: 12px; color: var(--text-2); display: flex; align-items: center")}>{tt("问点什么")}</span>
      </button>
    );
  }

  const ready = status?.ready ?? false;
  const sees = [...msgs].reverse().find((m) => m.reply)?.reply?.sees ?? (status && !status.sendData ? "只看得到你的问题（管理员关了发数据）" : SEES[ctx.kind]);
  return (
    <aside aria-label={tt("小桐")} style={css("position: fixed; left: 16px; top: 76px; bottom: 16px; width: 420px; z-index: 40; display: flex; flex-direction: column; background: #fff; border-radius: 18px; box-shadow: 0 0 0 1px var(--line), 0 20px 50px -20px rgba(16,24,40,.35)")}>
      <div style={css("display: flex; align-items: flex-start; gap: 10px; padding: 14px 16px 10px; border-bottom: 1px solid var(--line-soft)")}>
        <XiaotongAvatar size={40} />
        <div style={css("flex: 1; min-width: 0")}>
          <div style={css("font-size: 14px; font-weight: 600")}>{tt("小桐")}{status?.modelName ? <span className="muted" style={css("font-size: 11.5px; font-weight: 400; margin-left: 6px")}>{status.modelName}</span> : null}</div>
          <div className="muted" style={css("font-size: 11.5px")}>{tt(sees)}</div>
          <div className="muted" style={css("font-size: 11.5px")}>{tt("只会看和出主意，动设备要你自己去点")}</div>
        </div>
        <button type="button" className="link" title={tt("新的对话")} aria-label={tt("新的对话")} disabled={busy || !msgs.length} onClick={() => setThreads((t) => ({ ...t, [key]: [] }))} style={css("color: var(--muted)")}>
          <span className="ms line" aria-hidden="true" style={css("font-size: 19px;")}>{"edit_square"}</span>
        </button>
        <button type="button" className="link" title={tt("收起")} aria-label={tt("收起")} onClick={() => setOpen(false)} style={css("color: var(--muted)")}>
          <span className="ms" aria-hidden="true" style={css("font-size: 20px;")}>{"close"}</span>
        </button>
      </div>
      <div ref={listRef} style={css("flex: 1; min-height: 0; overflow: auto; padding: 14px 16px; display: flex; flex-direction: column; gap: 12px")}>
        {!status ? <div className="muted" style={css("font-size: 12.5px")}>{tt(statusErr ? `看不了小桐的状态：${statusErr}` : "在看小桐能不能用…")}</div> : !ready ? (
          <div style={css("font-size: 12.5px; line-height: 1.7; padding: 12px; border-radius: 12px; background: var(--well)")}>
            {tt(status.why ?? "小桐还不能用")}
            {can(P.SystemSettings, me) ? (
              <div><button type="button" className="link" style={css("color: var(--text); font-size: 12.5px; margin-top: 4px")} onClick={() => { setOpen(false); goSettings("assistant"); }}>{tt("去设置 · 小桐")}</button></div>
            ) : <div className="muted">{tt("找管理员在「设置 · 小桐」里配置。")}</div>}
          </div>
        ) : null}
        {msgs.map((m, i) => m.role === "user" ? (
          <div key={i} style={css("align-self: flex-end; max-width: 85%; padding: 8px 12px; border-radius: 14px; background: #F2F3F6; font-size: 13px; white-space: pre-wrap")}>{m.text}</div>
        ) : (
          <div key={i} style={css("font-size: 13px; line-height: 1.7")}>
            <div style={{ ...css("white-space: pre-wrap"), color: m.error ? "#C42626" : undefined }}>{m.text}</div>
            {m.reply ? (
              <div className="muted" style={css("font-size: 11px; margin-top: 6px; display: flex; gap: 8px; align-items: center")}>
                <span style={css("flex: 1")}>{tt(`依据：${m.reply.sources.length ? m.reply.sources.join(" · ") : "只有你的问题"} · ${m.reply.modelName} · ${m.reply.seconds.toFixed(1)} s`)}</span>
                <button type="button" className="link" title={tt("复制")} aria-label={tt("复制")} style={css("color: var(--muted)")} onClick={() => void navigator.clipboard?.writeText(m.text)}>
                  <span className="ms line" aria-hidden="true" style={css("font-size: 15px;")}>{"content_copy"}</span>
                </button>
              </div>
            ) : null}
          </div>
        ))}
        {busy ? <div className="muted" style={css("font-size: 12.5px")}>{tt("小桐在想…（复杂的问题要几十秒）")}</div> : null}
        {ready && !msgs.length ? <div className="muted" style={css("font-size: 12px; line-height: 1.7")}>{tt("问它这一页上的事：为什么报警了、DOE 为什么这样建议、这个流程在做什么。它看到的是 Runtime 里的数，不知道的会说不知道。")}</div> : null}
      </div>
      <div style={css("padding: 10px 16px 14px; border-top: 1px solid var(--line-soft)")}>
        {ready && !busy ? (
          <div style={css("display: flex; flex-wrap: wrap; gap: 6px; margin-bottom: 8px")}>
            {SUGGEST[ctx.kind].map((s) => (
              <button key={s} type="button" onClick={() => void ask(s)} style={css("height: 28px; padding: 0 10px; border-radius: 99px; font-size: 12px; box-shadow: inset 0 0 0 1px var(--edge)")}>{tt(s)}</button>
            ))}
            {ctx.kind === "flow" ? (
              <button type="button" onClick={() => { setOpen(false); window.dispatchEvent(new Event("mc:xt-flow")); }}
                style={css("height: 28px; padding: 0 10px; border-radius: 99px; font-size: 12px; background: var(--text); color: #fff; display: inline-flex; align-items: center; gap: 4px")}>
                <span className="ms" aria-hidden="true" style={css("font-size: 15px")}>{"edit_note"}</span>{tt("帮你写流程")}
              </button>
            ) : null}
          </div>
        ) : null}
        <div style={css("display: flex; align-items: flex-end; gap: 8px; padding: 8px 8px 8px 12px; border-radius: 14px; box-shadow: inset 0 0 0 1px var(--edge)")}>
          <textarea value={input} onChange={(e) => setInput(e.target.value)} rows={2} disabled={!ready || busy} aria-label={tt("问小桐")}
            placeholder={tt(ready ? "问小桐，比如「T1 为什么又超了？」" : "小桐还不能用")}
            maxLength={2000}
            onKeyDown={(e) => { if (e.key === "Enter" && !e.shiftKey && !e.nativeEvent.isComposing && e.keyCode !== 229) { e.preventDefault(); void ask(input); } }}
            style={css("flex: 1; border: none; outline: none; resize: none; font: inherit; font-size: 13px; background: transparent")} />
          <button type="button" className="round" aria-label={tt("发送")} disabled={!ready || busy || !input.trim()} onClick={() => void ask(input)}
            style={css("width: 32px; height: 32px; border-radius: 50%; background: var(--text); color: #fff; display: inline-flex; align-items: center; justify-content: center; flex: none")}>
            <span className="ms" aria-hidden="true" style={css("font-size: 18px;")}>{"arrow_upward"}</span>
          </button>
        </div>
      </div>
    </aside>
  );
}
