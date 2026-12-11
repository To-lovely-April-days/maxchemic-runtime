import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { css } from "../design/css";
import { t as tt } from "../i18n";
import { api } from "../api/rest";
import { useLive, useRuntimeLost, useTagSubscription } from "../api/live";
import type { AlarmDto, AlarmPriority } from "../api/types";
import { currentUser } from "../app/router";
import { Lock, useControl } from "../app/control";
import { P } from "../app/permissions";
import { AlarmRow, ListHead, ShelvedRow } from "./alarms/AlarmList";
import { Detail } from "./alarms/Detail";
import { RulesDialog } from "./alarms/RulesDialog";
import { PRIO, PRIORITIES, countsAsUnacked, sortAlarms } from "./alarms/model";

/**
 * 报警中心（#/alarms，画板 Helm-Alarm）。
 * 左边：现在的（实时推送的没结束的报警）/ 历史；右边：选中那条的详情、曲线、确认和屏蔽。
 * 画板上的现场蜂鸣器、消音、「自动做了什么」Runtime 都没有，不放。
 */
export function Alarms() {
  const alarms = useLive((s) => s.alarms);
  const tags = useLive((s) => s.tags);
  const lost = useRuntimeLost();
  const [tab, setTab] = useState<"now" | "history">("now");
  const [prio, setPrio] = useState<AlarmPriority | null>(null);
  const [history, setHistory] = useState<AlarmDto[] | null>(null);
  const [historyError, setHistoryError] = useState<string | null>(null);
  const [selId, setSelId] = useState<string | null>(null);
  const [shelveOpen, setShelveOpen] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [rulesOpen, setRulesOpen] = useState(false);
  const [now, setNow] = useState(() => Date.now());

  useEffect(() => {
    const t = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(t);
  }, []);

  const active = useMemo(() => sortAlarms(alarms.filter((a) => !a.shelved)), [alarms]);
  const shelved = useMemo(() => [...alarms.filter((a) => a.shelved)].sort((a, b) => (a.shelvedUntil ?? "").localeCompare(b.shelvedUntil ?? "")), [alarms]);
  const unacked = active.filter(countsAsUnacked).length;
  const ackedStill = active.filter((a) => a.state === "ActiveAcked").length;

  // 读数报警要显示实时值：订阅这些 Tag
  const watchTags = useMemo(() => [...new Set(alarms.map((a) => a.tag).filter((t): t is string => !!t))].sort(), [alarms]);
  useTagSubscription([], watchTags);

  const loadHistory = useCallback(() => {
    api.alarmHistory(200).then((h) => { setHistory([...h].sort((a, b) => (b.endedAt ?? b.raisedAt).localeCompare(a.endedAt ?? a.raisedAt))); setHistoryError(null); }, (e) => setHistoryError(e instanceof Error ? e.message : String(e)));
  }, []);

  // 切到历史时取一次；有报警结束了（从实时列表里拿走）再取
  useEffect(() => { if (tab === "history") loadHistory(); }, [tab, loadHistory]);
  const prevIds = useRef<Set<string>>(new Set());
  useEffect(() => {
    const ids = new Set(alarms.map((a) => a.id));
    const ended = [...prevIds.current].some((id) => !ids.has(id));
    prevIds.current = ids;
    if (ended && tab === "history") loadHistory();
  }, [alarms, tab, loadHistory]);

  const base = tab === "now" ? active : (history ?? []);
  const shown = prio ? base.filter((a) => a.priority === prio) : base;
  const countOf = (p: AlarmPriority) => base.filter((a) => a.priority === p).length;

  const pool = tab === "now" ? [...shown, ...shelved] : shown;
  const selected = pool.find((a) => a.id === selId) ?? pool[0] ?? null;

  const select = (id: string) => {
    if (id !== selected?.id) { setShelveOpen(false); setError(null); }
    setSelId(id);
  };

  const run = async (f: () => Promise<unknown>) => {
    setBusy(true);
    setError(null);
    try {
      await f();
      return true;
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
      return false;
    } finally {
      setBusy(false);
    }
  };
  const user = currentUser() ?? undefined;
  const sounding = alarms.filter((a) => a.sounding).length;
  const silencedN = alarms.filter((a) => a.silencedAt && !a.shelved && (a.state === "ActiveUnacked" || a.state === "ReturnedUnacked")).length;
  const whyOp = useControl().why(undefined, P.AlarmAck); // 确认全部：操作员以上 + 控制权
  const ack = (a: AlarmDto) => void run(() => api.ackAlarm(a.id, user));
  const shelve = async (a: AlarmDto, reason: string, minutes: number) => {
    if (await run(() => api.shelveAlarm(a.id, reason, minutes, user))) setShelveOpen(false);
  };
  const unshelve = (a: AlarmDto) => void run(() => api.unshelveAlarm(a.id, user));

  return (
    <main className="page" style={css("flex: 1 1 auto; min-height: 0; position: relative")}>
      <section className="card" style={css("display: flex; align-items: center; gap: 16px; flex: none")}>
        <div style={css("min-width: 0")}>
          <div className="muted" style={css("font-size: 11px")}>{tt("报警")}</div>
          <div style={css("display: flex; align-items: baseline; gap: 10px")}>
            <span style={css("font-size: 20px; font-weight: 700")}>{tt("报警中心")}</span>
            {unacked ? <span style={css("font-size: 13px; color: #C42626; font-weight: 600")}>{`${unacked} 条没确认`}</span>
              : <span className="muted" style={css("font-size: 13px; font-weight: 600")}>{alarms.length ? tt("都确认了") : tt("没有报警")}</span>}
            <span className="muted" style={css("font-size: 12px")}>{`· ${ackedStill} 条已确认还在 · ${shelved.length} 条屏蔽中`}</span>
          </div>
        </div>
        <span style={css("flex: 1")}></span>
        {sounding ? (
          <span style={css("display: inline-flex; align-items: center; gap: 6px; font-size: 12.5px; color: #C42626")} title={tt("现场工作站的喇叭在响（现场工作站开着这个软件时）")}>
            <span className="ms" aria-hidden="true" style={css("font-size: 18px; color: #C42626;")}>{"volume_up"}</span>
            {tt("现场蜂鸣器响着")}
          </span>
        ) : silencedN ? (
          <span style={css("display: inline-flex; align-items: center; gap: 6px; font-size: 12.5px; color: var(--muted)")}>
            <span className="ms" aria-hidden="true" style={css("font-size: 18px;")}>{"volume_off"}</span>
            {tt(`消音了 ${silencedN} 条`)}
          </span>
        ) : null}
        <button type="button" className="btn line" disabled={busy || !sounding || !!whyOp} title={whyOp ? tt(whyOp) : !sounding ? tt("现场蜂鸣器没在响") : tt("蜂鸣器不再为现在这几条响；报警还在，还要确认。又报出来会再响")}
          style={css(whyOp || !sounding ? "opacity: .6" : undefined)} onClick={() => void run(() => api.silenceAllAlarms())}>
          <span className="ms" aria-hidden="true" style={css("font-size: 18px;")}>{"volume_off"}</span>
          {tt("全部消音")}
          <Lock on={!!whyOp} />
        </button>
        <button type="button" className="btn line" onClick={() => setRulesOpen(true)}>
          <span className="ms" aria-hidden="true" style={css("font-size: 18px;")}>{"tune"}</span>
          {tt("报警规则")}
        </button>
      </section>

      <div className="row" style={css("flex: 1 1 auto; min-height: 0; align-items: stretch")}>
        <section className="card" style={css("flex: 1; min-width: 0; display: flex; flex-direction: column; min-height: 0")}>
          <div style={css("display: flex; align-items: center; gap: 12px; margin-bottom: 10px")}>
            <div className="seg" role="tablist" style={css("font-size: 12px")}>
              {([["now", `现在的 ${active.length}`], ["history", "历史"]] as const).map(([k, label]) => (
                <button type="button" role="tab" aria-selected={tab === k} key={k} className={tab === k ? "on" : ""}
                  style={css(tab === k ? "background: var(--text); color: #fff; box-shadow: none" : "")}
                  onClick={() => { setTab(k); setSelId(null); setShelveOpen(false); setError(null); }}>{tt(label)}</button>
              ))}
            </div>
            <div className="seg" style={css("font-size: 12px")}>
              <button type="button" className={prio === null ? "on" : ""} style={css(prio === null ? "background: var(--text); color: #fff; box-shadow: none" : "")}
                onClick={() => setPrio(null)}>{tt("全部级别")}</button>
              {PRIORITIES.map((p) => (
                <button type="button" key={p} className={prio === p ? "on" : ""} style={css(prio === p ? "background: var(--text); color: #fff; box-shadow: none" : "")}
                  onClick={() => setPrio(p)}>{`${tt(PRIO[p].text)} ${countOf(p)}`}</button>
              ))}
            </div>
            <span style={css("flex: 1")}></span>
            {tab === "now" && unacked ? (
              <button type="button" className="link" disabled={busy || !!whyOp} title={whyOp ? tt(whyOp) : undefined} style={css(`color: var(--text); font-size: 12.5px; ${whyOp ? "opacity: .6" : ""}`)}
                onClick={() => void run(() => api.ackAllAlarms(user))}>
                <span className="ms" aria-hidden="true" style={css("font-size: 15px;")}>{whyOp ? "lock" : "done_all"}</span>
                {tt("把看过的都确认")}
              </button>
            ) : null}
            {tab === "history" ? (
              <button type="button" className="link" style={css("color: var(--text); font-size: 12.5px")} onClick={loadHistory}>
                <span className="ms" aria-hidden="true" style={css("font-size: 15px;")}>{"refresh"}</span>
                {tt("刷新")}
              </button>
            ) : null}
          </div>
          <ListHead />
          <div role="grid" aria-label={tt("报警")} style={css("flex: 1 1 auto; min-height: 0; overflow: auto; display: flex; flex-direction: column")}>
            {tab === "history" && historyError ? <div className="perr" role="alert" style={css("padding: 14px")}>{`历史取不到：${historyError}`}</div> : null}
            {tab === "history" && !history && !historyError ? <div className="muted" style={css("padding: 18px 14px; font-size: 12.5px")}>{tt("正在取历史…")}</div> : null}
            {shown.length === 0 && (tab === "now" || history) ? (
              <div className="muted" style={css("padding: 18px 14px; font-size: 12.5px")}>
                {tab === "now" ? (prio ? tt("这个级别现在没有报警") : tt("现在没有报警")) : tt("没有结束了的报警")}
              </div>
            ) : null}
            {shown.map((a) => (
              <AlarmRow key={a.id} a={a} tag={a.tag ? tags[a.tag] : undefined} lost={lost} now={now} selected={selected?.id === a.id} busy={busy}
                onSelect={() => select(a.id)} onAck={() => ack(a)} onShelve={() => { select(a.id); setShelveOpen(true); }} />
            ))}
            {tab === "now" && shelved.length ? (
              <>
                <div style={css("display: flex; align-items: baseline; gap: 8px; margin-top: 18px; padding: 0 14px 6px")}>
                  <span style={css("font-size: 13px; font-weight: 600")}>{tt("屏蔽中")}</span>
                  <span className="muted" style={css("font-size: 12px")}>{`${shelved.length} 条 · 到时间会自动恢复`}</span>
                </div>
                {shelved.map((a) => (
                  <ShelvedRow key={a.id} a={a} now={now} selected={selected?.id === a.id} busy={busy} onSelect={() => select(a.id)} onUnshelve={() => unshelve(a)} />
                ))}
              </>
            ) : null}
          </div>
          {tab === "now" ? (
            <div style={css("font-size: 11.5px; color: var(--faint); padding-top: 10px; border-top: 1px solid var(--line-soft)")}>
              {tt("没确认的在上，再按级别排，同级别新的在上。报警恢复了也要有人确认才会从这里拿走，免得没人看到就过去了。")}
            </div>
          ) : (
            <div style={css("font-size: 11.5px; color: var(--faint); padding-top: 10px; border-top: 1px solid var(--line-soft)")}>
              {tt("最近结束的 200 条，新的在上。")}
            </div>
          )}
        </section>
        {selected ? (
          <Detail key={selected.id} a={selected} tag={selected.tag ? tags[selected.tag] : undefined} lost={lost} now={now} busy={busy} error={error}
            shelveOpen={shelveOpen} setShelveOpen={setShelveOpen}
            onAck={() => ack(selected)} onShelve={(r, m) => void shelve(selected, r, m)} onUnshelve={() => unshelve(selected)}
            onSilence={() => void run(() => api.silenceAlarm(selected.id))} />
        ) : (
          <section className="card" style={css("width: 420px; flex: none; display: flex; align-items: center; justify-content: center; color: var(--muted); font-size: 12.5px")}>
            {error ? <span className="perr">{error}</span> : tt("没有选中的报警")}
          </section>
        )}
      </div>
      {rulesOpen ? <RulesDialog onClose={() => setRulesOpen(false)} /> : null}
    </main>
  );
}
