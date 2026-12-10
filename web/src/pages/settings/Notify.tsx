import { useCallback, useEffect, useMemo, useState } from "react";
import { api } from "../../api/rest";
import type { DutyShiftDto, NotifyEscalateDto, NotifyChannelDto, NotifyKind, NotifyPeopleDto, NotifyPersonDto, NotifyQuietDto, NotifySettingsDto, NotifyTestResultDto } from "../../api/types";
import { whenAt } from "../../app/format";
import { Body, ErrLine, Foot, Head, Label, Modal, Note, TextBox } from "../../app/dialog";
import { can, P, roleWhy, useMe } from "../../app/permissions";
import { css } from "../../design/css";
import { t as tt } from "../../i18n";
import { AdminOnly, Banner, Row, Section, Seg } from "./ui";

/**
 * 设置 · 通知（画板 Helm-SetNotify）：发到哪些地方（企业微信 / 钉钉 / 飞书群机器人、webhook、邮件）、
 * 什么事发到哪、夜里怎么办、最近发过的。地址和密钥只进不出。电话、短信要接第三方服务商，还没做。
 * 只有管理员、只能在现场工作站改。
 */

const KINDS: { id: NotifyKind; icon: string; name: string; sub: string }[] = [
  { id: "wecom", icon: "chat", name: "企业微信", sub: "群机器人" },
  { id: "dingtalk", icon: "forum", name: "钉钉", sub: "群机器人" },
  { id: "feishu", icon: "send", name: "飞书", sub: "群机器人" },
  { id: "webhook", icon: "webhook", name: "Webhook", sub: "发一段 JSON 给别的系统" },
  { id: "email", icon: "mail", name: "邮件", sub: "SMTP" },
];
const KIND = Object.fromEntries(KINDS.map((k) => [k.id, k])) as Record<NotifyKind, (typeof KINDS)[number]>;

const EVENTS = [
  { id: "alarm.critical", name: "严重报警", sub: "超上限、设备断线、联锁触发 · 夜里也发" },
  { id: "alarm.warning", name: "警告", sub: "接近上限这类" },
  { id: "interaction", name: "等人确认", sub: "流程里「等人确认」那一步" },
  { id: "run.paused", name: "停太久了", sub: "暂停了还没接着跑" },
  { id: "run.ended", name: "做完了", sub: "流程跑完、被停下、出错停了" },
  { id: "doe.await", name: "DOE 要填结果", sub: "离线分析的值等人填" },
  { id: "review", name: "流程审核", sub: "提交、退回、发布" },
];
// 能发给当班的人的几种事（和 Runtime 的 DutyEvents 一样）
const DUTY_EVENTS = ["alarm.critical", "alarm.warning", "interaction", "run.paused", "run.ended"];
// 一 … 日；值是 0 = 周日 … 6 = 周六
const DAYS = [1, 2, 3, 4, 5, 6, 0];
const DAY_NAME = "日一二三四五六";
const EVENT_NAME: Record<string, string> = { ...Object.fromEntries(EVENTS.map((e) => [e.id, e.name])), test: "试发", digest: "夜里的汇总", "alarm.escalate": "没人确认再提醒", "flow.notify": "流程里的通知" };

export function Notify() {
  const me = useMe();
  const isAdmin = can(P.SystemSettings, me);
  const why = !isAdmin ? roleWhy(P.SystemSettings, me) ?? "改设置要管理员" : me && !me.isField ? "设置只能在现场工作站改" : null;
  const [s, setS] = useState<NotifySettingsDto | null>(null);
  const [rules, setRules] = useState<Record<string, string[]>>({});
  const [quiet, setQuiet] = useState<NotifyQuietDto>({ enabled: false, start: "22:00", end: "07:00", weekend: false });
  const [people, setPeople] = useState<NotifyPeopleDto>({ robotId: null, emailId: null });
  const [reviewToPeople, setReviewToPeople] = useState(false);
  const [toDuty, setToDuty] = useState<Record<string, boolean>>({});
  const [pauseMin, setPauseMin] = useState(30);
  const [esc, setEsc] = useState<NotifyEscalateDto>({ enabled: false, minutes: 15, times: 3, userIds: [] });
  const [dirty, setDirty] = useState(false);
  // 值班表单独存（「存值班表」）
  const [shifts, setShifts] = useState<DutyShiftDto[]>([]);
  const [dutyDirty, setDutyDirty] = useState(false);
  const [dutyErr, setDutyErr] = useState<string | null>(null);
  const [folks, setFolks] = useState<NotifyPersonDto[] | null>(null);
  const [err, setErr] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [edit, setEdit] = useState<NotifyChannelDto | "new" | null>(null);
  const [tests, setTests] = useState<Record<string, NotifyTestResultDto | "busy">>({});

  const take = useCallback((x: NotifySettingsDto) => {
    setS(x);
    setRules(Object.fromEntries(x.rules.map((r) => [r.event, r.channelIds])));
    setQuiet(x.quiet);
    setPeople(x.people ?? { robotId: null, emailId: null });
    setReviewToPeople(!!x.rules.find((r) => r.event === "review")?.toPeople);
    setToDuty(Object.fromEntries(x.rules.map((r) => [r.event, !!r.toDuty])));
    setEsc(x.escalate ?? { enabled: false, minutes: 15, times: 3, userIds: [] });
    setPauseMin(x.pauseMinutes ?? 30);
    setShifts(x.duty ?? []);
    setDirty(false);
    setDutyDirty(false);
  }, []);
  const load = useCallback(() => { api.notifySettings().then((x) => { take(x); setErr(null); }, (e: Error) => setErr(e.message)); }, [take]);
  // 改了地方（加、改、删）以后：勾的还没存就只换地方和记录，不把勾的冲掉（删掉的地方从勾里拿掉）
  const refresh = () => {
    if (!dirty && !dutyDirty) { load(); return; }
    api.notifySettings().then((x) => {
      setS(x);
      const ids = new Set(x.channels.map((c) => c.id));
      setRules((r) => Object.fromEntries(Object.entries(r).map(([k, v]) => [k, v.filter((id) => ids.has(id))])));
      // 发给人用的群 / 邮箱被删了或者改了发法，Runtime 那边已经清掉了：跟着清
      setPeople((p) => ({
        robotId: p.robotId && x.channels.some((c) => c.id === p.robotId && (c.kind === "wecom" || c.kind === "dingtalk")) ? p.robotId : null,
        emailId: p.emailId && x.channels.some((c) => c.id === p.emailId && c.kind === "email") ? p.emailId : null,
      }));
    }, (e: Error) => setErr(e.message));
  };
  useEffect(() => { if (isAdmin) load(); }, [isAdmin, load]);
  useEffect(() => { if (isAdmin) api.notifyPeople().then(setFolks, () => setFolks([])); }, [isAdmin]);
  // 「最近发过的」：没改东西的时候 15 s 刷一次
  useEffect(() => {
    if (!isAdmin || dirty || dutyDirty) return;
    const h = window.setInterval(() => { api.notifySettings().then(take, () => {}); }, 15000);
    return () => window.clearInterval(h);
  }, [isAdmin, dirty, dutyDirty, take]);
  if (!isAdmin) return <AdminOnly why={roleWhy(P.SystemSettings, me) ?? "要管理员"} />;

  const toggle = (ev: string, id: string) => {
    setRules((r) => { const cur = r[ev] ?? []; return { ...r, [ev]: cur.includes(id) ? cur.filter((x) => x !== id) : [...cur, id] }; });
    setDirty(true);
  };
  const setQ = (q: Partial<NotifyQuietDto>) => { setQuiet((x) => ({ ...x, ...q })); setDirty(true); };
  const save = async () => {
    setBusy(true);
    setErr(null);
    try {
      const x = await api.saveNotifyRules(EVENTS.map((e) => ({ event: e.id, channelIds: rules[e.id] ?? [], toPeople: e.id === "review" && reviewToPeople, toDuty: DUTY_EVENTS.includes(e.id) && !!toDuty[e.id] })), quiet, people,
        esc.enabled ? esc : { ...esc, minutes: Number.isInteger(esc.minutes) && esc.minutes >= 1 && esc.minutes <= 240 ? esc.minutes : 15, times: Number.isInteger(esc.times) && esc.times >= 1 && esc.times <= 10 ? esc.times : 3 },
        pauseMin);
      // 值班表改了还没存的留着
      const keep = dutyDirty ? shifts : null;
      take(x);
      if (keep) { setShifts(keep); setDutyDirty(true); }
    }
    catch (e) { setErr((e as Error).message); } finally { setBusy(false); }
  };
  const saveDuty = async () => {
    setBusy(true);
    setDutyErr(null);
    try { const x = await api.saveNotifyDuty(shifts); setS(x); setShifts(x.duty); setDutyDirty(false); }
    catch (e) { setDutyErr((e as Error).message); api.notifyPeople().then(setFolks, () => {}); } finally { setBusy(false); }
  };
  const setShift = (i: number, ch: Partial<DutyShiftDto>) => { setShifts((l) => l.map((x, k) => (k === i ? { ...x, ...ch } : x))); setDutyDirty(true); };
  const canPeople = !!people.robotId || !!people.emailId;
  const setE = (x: Partial<NotifyEscalateDto>) => { setEsc((e) => ({ ...e, ...x })); setDirty(true); };
  const pauseBad = !Number.isInteger(pauseMin) || pauseMin < 1 || pauseMin > 720;
  const escBad = pauseBad || esc.enabled && (!Number.isInteger(esc.minutes) || esc.minutes < 1 || esc.minutes > 240 || !Number.isInteger(esc.times) || esc.times < 1 || esc.times > 10);
  const critOn = (rules["alarm.critical"] ?? []).length > 0 || !!toDuty["alarm.critical"];
  const test = async (id: string) => {
    setTests((t) => ({ ...t, [id]: "busy" }));
    try { const r = await api.testNotifyChannel(id); setTests((t) => ({ ...t, [id]: r })); }
    catch (e) { setTests((t) => ({ ...t, [id]: { ok: false, text: (e as Error).message } })); }
    api.notifySettings().then((x) => setS((old) => (old ? { ...old, recent: x.recent } : x)), () => {});
  };
  const remove = async (c: NotifyChannelDto) => {
    if (!confirm(tt(`删掉「${c.name}」？地址和密钥一起删掉，「什么事发到哪」里也拿掉。`))) return;
    setBusy(true);
    try { await api.deleteNotifyChannel(c.id); refresh(); } catch (e) { setErr((e as Error).message); } finally { setBusy(false); }
  };
  const channels = s?.channels ?? [];
  const cols = `minmax(200px, 1.6fr) ${channels.map(() => "minmax(84px, 1fr)").join(" ")} minmax(84px, 1fr)`;
  const dutyWhy = why ?? (!canPeople ? "先在「发给人」里选在哪 @ 他或者用哪个邮箱" : null);

  return (
    <div style={css("max-width: 960px")}>
      {err ? <div role="alert" style={css("font-size: 12.5px; color: var(--red); margin-top: 12px")}>{tt(err)}</div> : null}

      <Section title="从哪里发" note={s ? tt(`${channels.length} 个${s.updatedBy ? ` · ${s.updatedBy} ${whenAt(s.updatedAt)} 改的` : ""}`) : undefined}>
        {!s ? <div className="muted" style={css("font-size: 12.5px")}>{tt("在读…")}</div> : null}
        <div style={css("display: grid; grid-template-columns: repeat(auto-fill, minmax(280px, 1fr)); gap: 10px")}>
          {channels.map((c) => {
            const k = KIND[c.kind];
            const t = tests[c.id];
            return (
              <div key={c.id} style={css("display: flex; flex-direction: column; gap: 8px; padding: 12px 14px; border-radius: 12px; box-shadow: inset 0 0 0 1px var(--edge)")}>
                <div style={css("display: flex; align-items: center; gap: 12px")}>
                  <span style={css("width: 36px; height: 36px; border-radius: 10px; background: var(--track); display: inline-flex; align-items: center; justify-content: center; flex: none")}>
                    <span className="ms" aria-hidden="true" style={{ ...css("font-size: 18px"), color: c.enabled ? "var(--text)" : "var(--faint)" }}>{k.icon}</span>
                  </span>
                  <div style={css("flex: 1; min-width: 0")}>
                    <div style={css("display: flex; align-items: baseline; gap: 8px")}>
                      <b style={css("font-size: 13px; white-space: nowrap; overflow: hidden; text-overflow: ellipsis")}>{c.name}</b>
                      <span style={{ ...css("font-size: 11.5px; font-weight: 600; flex: none"), color: c.enabled ? "var(--green)" : "var(--faint)" }}>{tt(c.enabled ? "开着" : "关着")}</span>
                    </div>
                    <div className="muted" style={css("font-size: 11.5px; white-space: nowrap; overflow: hidden; text-overflow: ellipsis")}>
                      {tt(k.name)}{" · "}
                      {c.kind === "email"
                        ? <span className="mono">{`${c.smtpHost}:${c.smtpPort}${c.smtpSsl ? " SSL" : c.smtpStartTls ? "" : " 不加密"} → ${c.to.join(", ")}`}</span>
                        : c.hint ? <span className="mono">{c.hint}</span> : <span style={css("color: var(--amber)")}>{tt("没有地址")}</span>}
                    </div>
                  </div>
                </div>
                {t ? (
                  <div style={{ ...css("font-size: 12px"), color: t === "busy" ? "var(--muted)" : t.ok ? "var(--green)" : "var(--red)" }}>
                    {tt(t === "busy" ? "在发…" : t.ok ? t.text : `没发出去：${t.text}`)}
                  </div>
                ) : null}
                <div style={css("display: flex; gap: 6px")}>
                  <button type="button" className="btn line" style={css("height: 30px; font-size: 12px")} disabled={!!why || t === "busy"} title={why ? tt(why) : tt("马上发一条（不管夜里、不管开没开）")} onClick={() => void test(c.id)}>
                    <span className="ms" aria-hidden="true" style={css("font-size: 16px;")}>{"send"}</span>{tt("试发一条")}
                  </button>
                  <span style={css("flex: 1")}></span>
                  <button type="button" className="btn line" style={css("height: 30px; font-size: 12px")} disabled={!!why || busy} title={why ? tt(why) : undefined} onClick={() => setEdit(c)}>{tt("改")}</button>
                  <button type="button" className="btn line" style={css("height: 30px; font-size: 12px; color: var(--red)")} disabled={!!why || busy} title={why ? tt(why) : undefined} onClick={() => void remove(c)}>{tt("删")}</button>
                </div>
              </div>
            );
          })}
          <button type="button" disabled={!!why || busy || !s} title={why ? tt(why) : undefined} onClick={() => setEdit("new")}
            style={css(`display: flex; align-items: center; gap: 12px; padding: 12px 14px; border-radius: 12px; box-shadow: inset 0 0 0 1px var(--edge); text-align: left; min-height: 64px; ${why ? "opacity: .45" : ""}`)}>
            <span style={css("width: 36px; height: 36px; border-radius: 50%; background: var(--text); display: inline-flex; align-items: center; justify-content: center; flex: none")}>
              <span className="ms" aria-hidden="true" style={css("font-size: 20px; color: #fff")}>{why ? "lock" : "add"}</span>
            </span>
            <span>
              <span style={css("display: block; font-size: 13px; font-weight: 600")}>{tt("加一个地方")}</span>
              <span style={css("display: block; font-size: 11.5px; color: var(--muted)")}>{tt("企业微信、钉钉、飞书群，webhook，邮件")}</span>
            </span>
          </button>
          <div title={tt("要接短信 / 语音的服务商（阿里云、腾讯云这些），还没做")} style={css("display: flex; align-items: center; gap: 12px; padding: 12px 14px; border-radius: 12px; box-shadow: inset 0 0 0 1px var(--edge); opacity: .5; min-height: 64px")}>
            <span style={css("width: 36px; height: 36px; border-radius: 10px; background: var(--track); display: inline-flex; align-items: center; justify-content: center; flex: none")}>
              <span className="ms line" aria-hidden="true" style={css("font-size: 18px")}>{"call"}</span>
            </span>
            <div style={css("flex: 1; min-width: 0")}>
              <div style={css("font-size: 13px; font-weight: 600")}>{tt("电话 / 短信")}</div>
              <div style={css("font-size: 11.5px; color: var(--muted)")}>{tt("还没做：要接第三方服务商")}</div>
            </div>
          </div>
        </div>
      </Section>

      <Section title="什么事发到哪" note={tt("勾上就发；同一件事 10 分钟里只发一次")}>
        {s && !channels.length ? <div className="muted" style={css("font-size: 12.5px; padding: 6px 0")}>{tt("先在上面加一个地方，这里才有得勾。")}</div> : null}
        {channels.length ? (
          <div style={css("overflow-x: auto")}>
            <div style={{ ...css("display: grid; gap: 12px; padding-bottom: 8px; font-size: 12px; color: var(--muted); border-bottom: 1px solid var(--line)"), gridTemplateColumns: cols }}>
              <span>{tt("什么事")}</span>
              {channels.map((c) => <span key={c.id} style={css("text-align: center; white-space: nowrap; overflow: hidden; text-overflow: ellipsis")} title={c.name}>{c.name}</span>)}
              <span style={css("text-align: center; white-space: nowrap")} title={tt("现在当班的人：群里 @ 他或者发到他的邮箱（值班表在下面）")}>{tt("当班的人")}</span>
            </div>
            {EVENTS.map((e) => (
              <div key={e.id} style={{ ...css("display: grid; gap: 12px; align-items: center; padding: 9px 0; border-bottom: 1px solid var(--line-soft); font-size: 13px"), gridTemplateColumns: cols }}>
                <div>
                  <div style={css("font-weight: 600")}>{tt(e.name)}</div>
                  {e.id === "run.paused" ? (
                    <div style={css("font-size: 11.5px; color: var(--muted); display: flex; align-items: center; gap: 4px")}>
                      {tt("暂停超过")}
                      <input type="number" min={1} max={720} step={1} value={Number.isFinite(pauseMin) ? pauseMin : ""} disabled={!!why} aria-label={tt("暂停超过几分钟算太久")}
                        onChange={(ev) => { setPauseMin(ev.target.valueAsNumber); setDirty(true); }} className="mono"
                        style={{ ...css("height: 22px; width: 52px; border-radius: 6px; border: 1px solid var(--edge); padding: 0 4px; background: #fff; font-size: 11.5px"), borderColor: pauseBad ? "var(--red)" : undefined }} />
                      {tt("min 还没接着跑")}
                    </div>
                  ) : <div style={css("font-size: 11.5px; color: var(--muted)")}>{tt(e.sub)}</div>}
                </div>
                {channels.map((c) => {
                  const on = (rules[e.id] ?? []).includes(c.id);
                  return (
                    <span key={c.id} style={css("display: flex; justify-content: center")}>
                      <input type="checkbox" checked={on} disabled={!!why} aria-label={tt(`${e.name}发到${c.name}`)} onChange={() => toggle(e.id, c.id)}
                        style={css("width: 16px; height: 16px; accent-color: var(--text)")} />
                    </span>
                  );
                })}
                <span style={css("display: flex; justify-content: center")}>
                  {DUTY_EVENTS.includes(e.id) ? (
                    <input type="checkbox" checked={!!toDuty[e.id]} disabled={!!why || (!!dutyWhy && !toDuty[e.id])} title={dutyWhy ? tt(dutyWhy) : undefined} aria-label={tt(`${e.name}发给当班的人`)}
                      onChange={() => { setToDuty((d) => ({ ...d, [e.id]: !d[e.id] })); setDirty(true); }}
                      style={css("width: 16px; height: 16px; accent-color: var(--text)")} />
                  ) : <span className="muted" title={tt("这种事不按值班发")}>{"—"}</span>}
                </span>
              </div>
            ))}
          </div>
        ) : null}
      </Section>

      <Section title="发给人" note={tt("账号里填了手机号、邮箱的人才收得到（在「账号」里填）")}>
        <Row name="在哪个群里 @ 他" sub={tt("企业微信、钉钉群机器人按手机号 @；飞书的按手机号 @ 不了")}>
          <select value={people.robotId ?? ""} disabled={!!why} aria-label={tt("在哪个群里 @ 他")} onChange={(e) => { setPeople({ ...people, robotId: e.target.value || null }); setDirty(true); }}
            style={css("height: 34px; border-radius: 8px; border: 1px solid var(--edge); background: #fff; padding: 0 8px; font-size: 13px; min-width: 220px")}>
            <option value="">{tt("不在群里 @")}</option>
            {channels.filter((c) => c.kind === "wecom" || c.kind === "dingtalk").map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
          </select>
        </Row>
        <Row name="用哪个邮箱发给他" sub={tt("用这个邮件的服务器发到他自己的邮箱")}>
          <select value={people.emailId ?? ""} disabled={!!why} aria-label={tt("用哪个邮箱发给他")} onChange={(e) => { setPeople({ ...people, emailId: e.target.value || null }); setDirty(true); }}
            style={css("height: 34px; border-radius: 8px; border: 1px solid var(--edge); background: #fff; padding: 0 8px; font-size: 13px; min-width: 220px")}>
            <option value="">{tt("不发邮件")}</option>
            {channels.filter((c) => c.kind === "email").map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
          </select>
        </Row>
        <Row name="流程审核也发给有关的人" sub={tt("提交了 → 交给的审核人（交给「谁都行」的不单独发，只发到上面勾的群）；退回、发布了 → 起草的人")}>
          <label style={css("display: inline-flex; align-items: center; gap: 6px; font-size: 13px")}>
            <input type="checkbox" checked={reviewToPeople} disabled={!!why || (!people.robotId && !people.emailId && !reviewToPeople)} onChange={(e) => { setReviewToPeople(e.target.checked); setDirty(true); }} style={css("accent-color: var(--text)")} />
            {tt(!people.robotId && !people.emailId ? "先在上面选在哪 @ 他或者用哪个邮箱" : "发给他")}
          </label>
        </Row>
        <div className="muted" style={css("font-size: 12px; margin-top: 6px")}>{tt("流程里的「发通知」也可以选发给谁。夜里（下面）不是严重的同样攒到早上。")}</div>
      </Section>

      <Section title="轮到谁值班" note={s ? tt(!s.duty?.length ? "上面「当班的人」勾了的事，发给这时候在班上的人" : `${s.onDutyNow?.length ? `现在当班：${s.onDutyNow.join("、")}` : "现在没人当班"}${dutyDirty ? " · 改了还没存" : ""}${!s.rules.some((r) => r.toDuty) ? " · 上面「当班的人」还没勾" : ""}`) : undefined}>
        {s && !shifts.length ? <div className="muted" style={css("font-size: 12.5px; padding: 6px 0")}>{tt("还没有值班表。加一班，比如「白班」周一到周五 08:00–18:00 张伟。")}</div> : null}
        {shifts.map((sh, i) => {
          const known = new Set((folks ?? []).map((f) => f.id));
          const gone = sh.userIds.filter((u) => folks && !known.has(u));
          const lock = !!why || busy;
          const box = "height: 32px; border-radius: 8px; border: 1px solid var(--edge); background: #fff; padding: 0 8px; font-size: 13px";
          return (
            <div key={i} style={css("display: flex; flex-direction: column; gap: 8px; padding: 12px 0; border-bottom: 1px solid var(--line-soft)")}>
              <div style={css("display: flex; flex-wrap: wrap; align-items: center; gap: 10px")}>
                <input value={sh.name} disabled={lock} maxLength={20} aria-label={tt(`第 ${i + 1} 班的名字`)} placeholder={tt("白班")} onChange={(e) => setShift(i, { name: e.target.value })}
                  style={{ ...css(box + "; width: 110px; font-weight: 600"), borderColor: sh.name.trim() ? undefined : "var(--red)" }} />
                <div role="group" aria-label={tt("哪几天")} style={css("display: flex; gap: 4px")}>
                  {DAYS.map((d) => {
                    const on = sh.days.includes(d);
                    return (
                      <button key={d} type="button" disabled={lock} aria-pressed={on} aria-label={tt(`周${DAY_NAME[d]}`)}
                        onClick={() => setShift(i, { days: on ? sh.days.filter((x) => x !== d) : [...sh.days, d].sort() })}
                        style={css(`width: 28px; height: 28px; border-radius: 50%; font-size: 12px; ${on ? "background: var(--text); color: #fff" : "background: #fff; box-shadow: inset 0 0 0 1px var(--edge); color: var(--muted)"}`)}>
                        {tt(DAY_NAME[d])}
                      </button>
                    );
                  })}
                </div>
                <div style={css("display: flex; align-items: center; gap: 6px")}>
                  <input type="time" value={sh.start} disabled={lock} aria-label={tt(`第 ${i + 1} 班从几点`)} onChange={(e) => setShift(i, { start: e.target.value })} className="mono" style={css(box)} />
                  <span className="muted">{"–"}</span>
                  <input type="time" value={sh.end} disabled={lock} aria-label={tt(`第 ${i + 1} 班到几点`)} onChange={(e) => setShift(i, { end: e.target.value })} className="mono" style={css(box)} />
                </div>
                <span className="muted" style={css("font-size: 11.5px")}>
                  {tt(sh.start === sh.end ? "全天" : sh.start > sh.end ? "跨半夜，到第二天早上" : "")}
                </span>
                <span style={css("flex: 1")}></span>
                <button type="button" className="link" disabled={lock} aria-label={tt(`去掉「${sh.name || `第 ${i + 1} 班`}」`)} style={css("color: var(--muted)")}
                  onClick={() => { setShifts((l) => l.filter((_, k) => k !== i)); setDutyDirty(true); }}>
                  <span className="ms" aria-hidden="true" style={css("font-size: 16px")}>{"close"}</span>
                </button>
              </div>
              <div role="group" aria-label={tt(`「${sh.name}」有谁`)} style={css("display: flex; flex-wrap: wrap; gap: 6px 14px; font-size: 12.5px")}>
                {folks === null ? <span className="muted">{tt("在读…")}</span> : null}
                {(folks ?? []).map((f) => {
                  const on = sh.userIds.includes(f.id);
                  const how = [people.robotId && f.hasPhone ? "群里 @" : null, people.emailId && f.hasEmail ? "邮件" : null].filter(Boolean).join("、");
                  return (
                    <label key={f.id} style={css("display: inline-flex; align-items: center; gap: 5px")}>
                      <input type="checkbox" checked={on} disabled={lock} onChange={() => setShift(i, { userIds: on ? sh.userIds.filter((x) => x !== f.id) : [...sh.userIds, f.id] })} style={css("accent-color: var(--text)")} />
                      {f.name}
                      {!how ? <span style={css("color: var(--amber); font-size: 11px")} title={tt("没填手机号或邮箱，或者「发给人」里没选对应的群 / 邮箱")}>{tt("收不到")}</span> : null}
                    </label>
                  );
                })}
                {gone.map((u) => (
                  <label key={u} style={css("display: inline-flex; align-items: center; gap: 5px; color: var(--faint)")}>
                    <input type="checkbox" checked disabled={lock} onChange={() => setShift(i, { userIds: sh.userIds.filter((x) => x !== u) })} style={css("accent-color: var(--text)")} />
                    {tt(`${u}（停用了，去掉才存得了）`)}
                  </label>
                ))}
              </div>
            </div>
          );
        })}
        <div style={css("display: flex; align-items: center; gap: 12px; margin-top: 10px; flex-wrap: wrap")}>
          <button type="button" className="link" style={css("color: var(--text); font-size: 12.5px")} disabled={!!why || !s || shifts.length >= 20}
            onClick={() => { setShifts((l) => [...l, { id: "", name: l.length ? "" : "白班", days: [1, 2, 3, 4, 5], start: "08:00", end: "18:00", userIds: [] }]); setDutyDirty(true); }}>
            <span className="ms" aria-hidden="true" style={css("font-size: 15px;")}>{"add"}</span>{tt("加一班")}
          </button>
          <span className="muted" style={css("font-size: 11.5px")}>{tt("开始比结束晚就是跨半夜（22:00–08:00 从勾的那天晚上到第二天早上）；一样就是全天")}</span>
          <span style={css("flex: 1")}></span>
          {dutyErr ? <span role="alert" style={css("font-size: 12px; color: var(--red)")}>{tt(dutyErr)}</span> : null}
          {dutyDirty ? <button type="button" className="btn line" disabled={busy} onClick={() => { setShifts(s?.duty ?? []); setDutyDirty(false); setDutyErr(null); }}>{tt("不改了")}</button> : null}
          <button type="button" className="btn line" disabled={!!why || busy || !dutyDirty} title={why ? tt(why) : undefined} onClick={() => void saveDuty()}>{tt("存值班表")}</button>
        </div>
        {!canPeople ? <div style={css("font-size: 12px; color: var(--amber); margin-top: 6px")}>{tt("还要在「发给人」里选在哪 @ 他或者用哪个邮箱，当班的人才收得到。")}</div> : null}
      </Section>

      <Section title="严重报警没人确认" note={tt("到点还没人在报警中心确认就再提醒一次；确认了、恢复了、屏蔽了就不再提醒")}>
        <Row name="再提醒" sub={tt("发到上面「严重报警」勾的地方和当班的人；夜里也发")}>
          <Seg width={220} value={esc.enabled ? "on" : "off"} locked={why} onPick={(v) => setE({ enabled: v === "on" })}
            options={[{ id: "on", label: "打开" }, { id: "off", label: "不再提醒" }]} />
        </Row>
        <Row name="隔多久、最多几次" sub={tt("报出来以后每隔这么久提醒一次")}>
          <div style={css("display: flex; align-items: center; gap: 8px; font-size: 13px")}>
            <input type="number" min={1} max={240} step={1} value={Number.isFinite(esc.minutes) ? esc.minutes : ""} disabled={!!why || !esc.enabled} aria-label={tt("隔几分钟")} onChange={(e) => setE({ minutes: e.target.valueAsNumber })}
              className="mono" style={{ ...css("height: 34px; width: 72px; border-radius: 8px; border: 1px solid var(--edge); padding: 0 8px; background: #fff"), borderColor: esc.enabled && (!Number.isInteger(esc.minutes) || esc.minutes < 1 || esc.minutes > 240) ? "var(--red)" : undefined }} />
            <span className="muted">{tt("min，最多")}</span>
            <input type="number" min={1} max={10} step={1} value={Number.isFinite(esc.times) ? esc.times : ""} disabled={!!why || !esc.enabled} aria-label={tt("最多几次")} onChange={(e) => setE({ times: e.target.valueAsNumber })}
              className="mono" style={{ ...css("height: 34px; width: 60px; border-radius: 8px; border: 1px solid var(--edge); padding: 0 8px; background: #fff"), borderColor: esc.enabled && (!Number.isInteger(esc.times) || esc.times < 1 || esc.times > 10) ? "var(--red)" : undefined }} />
            <span className="muted">{tt("次")}</span>
          </div>
        </Row>
        <Row name="每次再多找一个人" sub={tt("第 1 次找第 1 个，第 2 次找第 2 个……人不够就一直找最后一个；按「发给人」的办法发")}>
          <div style={css("display: flex; flex-direction: column; gap: 6px; align-items: flex-start")}>
            {esc.userIds.map((u, i) => {
              const f = folks?.find((x) => x.id === u);
              return (
                <div key={u} style={css("display: flex; align-items: center; gap: 8px; font-size: 13px")}>
                  <span className="mono muted" style={css("font-size: 11.5px")}>{tt(`第 ${i + 1} 次`)}</span>
                  <span style={{ color: f || !folks ? undefined : "var(--faint)" }}>{f ? f.name : !folks ? u : tt(`${u}（停用了，去掉才存得了）`)}</span>
                  {f && !((people.robotId && f.hasPhone) || (people.emailId && f.hasEmail)) ? <span style={css("color: var(--amber); font-size: 11px")} title={tt("没填手机号或邮箱，或者「发给人」里没选对应的群 / 邮箱")}>{tt("收不到")}</span> : null}
                  <button type="button" className="link" disabled={!!why || !esc.enabled || i === 0} aria-label={tt(`把${f?.name ?? u}往前挪`)} style={css("color: var(--muted)")}
                    onClick={() => setE({ userIds: esc.userIds.map((x, k) => (k === i - 1 ? u : k === i ? esc.userIds[i - 1] : x)) })}>
                    <span className="ms" aria-hidden="true" style={css("font-size: 16px")}>{"arrow_upward"}</span>
                  </button>
                  <button type="button" className="link" disabled={!!why || !esc.enabled} aria-label={tt(`不找${f?.name ?? u}`)} style={css("color: var(--muted)")} onClick={() => setE({ userIds: esc.userIds.filter((x) => x !== u) })}>
                    <span className="ms" aria-hidden="true" style={css("font-size: 16px")}>{"close"}</span>
                  </button>
                </div>
              );
            })}
            <select value="" disabled={!!why || !esc.enabled || esc.userIds.length >= 10} aria-label={tt("加一个人")} onChange={(e) => { if (e.target.value) setE({ userIds: [...esc.userIds, e.target.value] }); }}
              style={css("height: 34px; border-radius: 8px; border: 1px solid var(--edge); background: #fff; padding: 0 8px; font-size: 13px; min-width: 220px")}>
              <option value="">{tt(esc.userIds.length ? "再加一个人" : "加一个人（可以不加）")}</option>
              {(folks ?? []).filter((f) => !esc.userIds.includes(f.id)).map((f) => <option key={f.id} value={f.id}>{f.name}</option>)}
            </select>
          </div>
        </Row>
        {esc.enabled && !critOn && !esc.userIds.length ? <div style={css("font-size: 12px; color: var(--amber); margin-top: 6px")}>{tt("「严重报警」没勾地方、没勾当班的人，这里也没加人：提醒没地方发。")}</div> : null}
        {esc.enabled && esc.userIds.length > 0 && !canPeople ? <div style={css("font-size: 12px; color: var(--amber); margin-top: 6px")}>{tt("还要在「发给人」里选在哪 @ 他或者用哪个邮箱，这里的人才收得到。")}</div> : null}
        <div className="muted" style={css("font-size: 12px; margin-top: 6px")}>{tt("电话、短信还没做：现在只能再发到群里、邮箱。Runtime 重启后从启动那一刻重新算时间。")}</div>
      </Section>

      <Section title="夜里" note={s?.held ? tt(`现在攒着 ${s.held} 条，夜里一过发一条汇总`) : tt("只发严重报警，别的攒着，夜里一过发一条汇总")}>
        <Row name="夜里少打扰" sub={tt("严重报警照样马上发")}>
          <Seg width={220} value={quiet.enabled ? "on" : "off"} locked={why} onPick={(v) => setQ({ enabled: v === "on" })}
            options={[{ id: "on", label: "打开" }, { id: "off", label: "不管白天夜里" }]} />
        </Row>
        <Row name="从几点到几点" sub={tt("跨过半夜也行，比如 22:00 – 07:00")}>
          <div style={css("display: flex; align-items: center; gap: 8px")}>
            <input type="time" value={quiet.start} disabled={!!why || !quiet.enabled} aria-label={tt("夜里从几点")} onChange={(e) => setQ({ start: e.target.value })}
              className="mono" style={css("height: 34px; border-radius: 8px; border: 1px solid var(--edge); padding: 0 8px; background: #fff")} />
            <span className="muted">{"–"}</span>
            <input type="time" value={quiet.end} disabled={!!why || !quiet.enabled} aria-label={tt("到几点")} onChange={(e) => setQ({ end: e.target.value })}
              className="mono" style={css("height: 34px; border-radius: 8px; border: 1px solid var(--edge); padding: 0 8px; background: #fff")} />
          </div>
        </Row>
        <Row name="周末" sub={tt("周六、周日全天按夜里算")}>
          <label style={css("display: inline-flex; align-items: center; gap: 6px; font-size: 13px")}>
            <input type="checkbox" checked={quiet.weekend} disabled={!!why || !quiet.enabled} onChange={(e) => setQ({ weekend: e.target.checked })} style={css("accent-color: var(--text)")} />
            {tt("周末也少打扰")}
          </label>
        </Row>
      </Section>

      <div style={css("display: flex; align-items: center; gap: 12px; margin-top: 16px; padding-top: 12px; border-top: 1px solid var(--line-soft)")}>
        <span style={css("font-size: 12px; color: var(--faint)")}>{tt(dirty ? "改了还没存" : "存了马上生效、记进审计")}</span>
        <span style={css("flex: 1")}></span>
        {dirty ? <button type="button" className="btn line" disabled={busy} onClick={() => { if (!s) return; const keep = dutyDirty ? shifts : null; take(s); if (keep) { setShifts(keep); setDutyDirty(true); } }}>{tt("不改了")}</button> : null}
        <button type="button" className="btn primary" style={css("background: var(--text)")} disabled={!!why || busy || !dirty || escBad} title={why ? tt(why) : pauseBad ? tt("「停太久了」的分钟数要 1–720") : escBad ? tt("「没人确认」的分钟数、次数不对") : undefined} onClick={() => void save()}>{tt("保存")}</button>
      </div>

      <Section title="最近发过的" note={s ? tt(`最近 ${Math.min(s.recent.length, 20)} 条 · Runtime 重启后清空`) : undefined}>
        {s && !s.recent.length ? <div className="muted" style={css("font-size: 12.5px")}>{tt("还没发过")}</div> : null}
        {s?.recent.slice(0, 20).map((l, i) => (
          <div key={i} style={css("display: grid; grid-template-columns: 8px 110px 120px 1fr; gap: 10px; align-items: baseline; padding: 6px 0; border-bottom: 1px solid var(--line-soft); font-size: 12.5px")}>
            <span style={{ ...css("width: 8px; height: 8px; border-radius: 50%; align-self: center"), background: l.ok ? "var(--green)" : "var(--red)" }}></span>
            <span className="mono muted">{whenAt(l.at)}</span>
            <span style={css("white-space: nowrap; overflow: hidden; text-overflow: ellipsis")}>{l.channelName}</span>
            <span style={css("min-width: 0")}>
              <span className="muted">{tt(EVENT_NAME[l.event] ?? l.event)}{" · "}</span>{l.title}
              {!l.ok ? <span style={css("color: var(--red)")}>{tt(` · 没发出去：${l.error ?? ""}`)}</span> : l.tries > 1 ? <span className="muted">{tt(` · 第 ${l.tries} 次才发出去`)}</span> : null}
            </span>
          </div>
        ))}
      </Section>

      <Banner icon="shield">
        {tt("机器人的地址里带着它的密钥：存到 Runtime 上加密，界面上只看得到是哪个网站和最后四位。加签密钥、邮箱密码也一样。换电脑要重新填。")}
        <br />
        {tt("公网地址只能用 https；http 只给本机和局域网。没发出去的隔 10 s、1 min、5 min 再试；地址或密钥不对的不再试，在「最近发过的」里写为什么。")}
        <br />
        {tt("通知只是提醒：报警还是要到报警中心确认。")}
      </Banner>
      {edit ? <EditChannel c={edit === "new" ? null : edit} onClose={() => setEdit(null)} onDone={() => { setEdit(null); refresh(); }} /> : null}
    </div>
  );
}

const URL_NOTE: Record<NotifyKind, string> = {
  wecom: "群设置 → 群机器人 → 添加 → 复制 webhook 地址",
  dingtalk: "群设置 → 机器人 → 添加自定义机器人 → 复制 webhook 地址",
  feishu: "群设置 → 群机器人 → 添加自定义机器人 → 复制 webhook 地址",
  webhook: "收 POST JSON 的地址：{event, level, title, text, station, at}",
  email: "",
};

function EditChannel({ c, onClose, onDone }: { c: NotifyChannelDto | null; onClose: () => void; onDone: () => void }) {
  const [kind, setKind] = useState<NotifyKind>(c?.kind ?? "wecom");
  const [name, setName] = useState(c?.name ?? "");
  const [enabled, setEnabled] = useState(c?.enabled ?? true);
  const [url, setUrl] = useState("");
  const [sign, setSign] = useState("");
  const [clearSign, setClearSign] = useState(false);
  const [clearPw, setClearPw] = useState(false);
  const [mention, setMention] = useState(c?.mention ?? "");
  const [host, setHost] = useState(c?.smtpHost ?? "");
  const [port, setPort] = useState(String(c?.smtpPort ?? 587));
  // 加密：STARTTLS（587）、一连上就加密 SSL（465）、不加密（只给本机、局域网不用登录的）
  const [enc, setEnc] = useState<"starttls" | "ssl" | "none">(c?.smtpSsl ? "ssl" : c ? (c.smtpStartTls ? "starttls" : "none") : "starttls");
  const pickEnc = (v: "starttls" | "ssl" | "none") => {
    setEnc(v);
    // 端口还是默认的就跟着换
    if (v === "ssl" && (port === "587" || port === "25")) setPort("465");
    if (v === "starttls" && (port === "465" || port === "25")) setPort("587");
  };
  const [user, setUser] = useState(c?.smtpUser ?? "");
  const [pw, setPw] = useState("");
  const [from, setFrom] = useState(c?.from ?? "");
  const [to, setTo] = useState((c?.to ?? []).join(", "));
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const sameKind = !!c && c.kind === kind;
  const keepSecret = sameKind && c!.hasSecret;
  const toList = useMemo(() => to.split(/[,，;；\s]+/).map((x) => x.trim()).filter(Boolean), [to]);
  const bad = !name.trim() || (kind === "email" ? !host.trim() || !from.trim() || !toList.length || !/^\d+$/.test(port) : !url.trim() && !keepSecret);
  const save = async () => {
    setBusy(true);
    setErr(null);
    try {
      await api.saveNotifyChannel({
        id: c?.id ?? null, kind, name: name.trim(), enabled,
        url: kind === "email" ? null : url.trim() || null,
        signSecret: kind === "dingtalk" || kind === "feishu" ? (clearSign ? "" : sign.trim() || null) : null,
        mention: kind === "wecom" || kind === "dingtalk" || kind === "feishu" ? mention.trim() || null : null,
        smtpHost: kind === "email" ? host.trim() : null, smtpPort: kind === "email" ? Number(port) : null, smtpStartTls: kind === "email" && enc === "starttls", smtpSsl: kind === "email" && enc === "ssl",
        smtpUser: kind === "email" ? user.trim() || null : null, password: kind === "email" ? (clearPw ? "" : pw || null) : null,
        from: kind === "email" ? from.trim() : null, to: kind === "email" ? toList : null,
      });
      onDone();
    } catch (e) { setErr((e as Error).message); setBusy(false); }
  };
  return (
    <Modal label={c ? "改发通知的地方" : "加一个地方"} width={620} onClose={onClose}>
      <Head icon="notifications" title={c ? `改「${c.name}」` : "加一个发通知的地方"} sub={tt("存好以后点「试发一条」看收不收得到")} onClose={onClose} />
      <Body>
        <Label text="发到哪" first />
        <div style={css("display: flex; flex-wrap: wrap; gap: 6px")}>
          {KINDS.map((k) => (
            <button key={k.id} type="button" onClick={() => setKind(k.id)} aria-pressed={kind === k.id}
              style={css(`height: 32px; padding: 0 12px; border-radius: 8px; font-size: 12.5px; display: inline-flex; align-items: center; gap: 6px; ${kind === k.id ? "background: var(--text); color: #fff; font-weight: 600" : "box-shadow: inset 0 0 0 1px var(--edge)"}`)}>
              <span className="ms" aria-hidden="true" style={css("font-size: 16px")}>{k.icon}</span>{tt(k.name)}
            </button>
          ))}
        </div>
        <div style={css("display: grid; grid-template-columns: 1fr auto; gap: 0 14px; align-items: end")}>
          <div><Label text="名字" note="界面上叫它什么" /><TextBox value={name} onChange={setName} label="名字" placeholder={kind === "email" ? "比如：值班邮箱" : "比如：实验室群"} /></div>
          <label style={css("display: inline-flex; align-items: center; gap: 6px; font-size: 13px; height: 38px")}>
            <input type="checkbox" checked={enabled} onChange={(e) => setEnabled(e.target.checked)} style={css("accent-color: var(--text)")} />{tt("开着")}
          </label>
        </div>
        {kind !== "email" ? (
          <>
            <Label text="地址" note={keepSecret ? `现在有（${c!.hint ?? ""}）· 空着不改` : URL_NOTE[kind]} />
            {c?.hasSecret && !sameKind ? <div style={css("font-size: 12px; color: var(--amber); margin-bottom: 4px")}>{tt("换了发法：原来的地址不会带过去，要重新填。")}</div> : null}
            <TextBox value={url} onChange={setUrl} label="地址" mono autoComplete="off" placeholder={keepSecret ? "填了就换成新的" : "https://…"} />
            {kind === "dingtalk" || kind === "feishu" ? (
              <>
                <Label text="加签密钥" note={sameKind && c?.hasSign ? (url.trim() ? "换了地址：要重新填" : "现在有 · 空着不改") : "机器人安全设置里选了「加签」才填（SEC 开头那串）"} />
                <TextBox value={sign} onChange={(v) => { setSign(v); setClearSign(false); }} label="加签密钥" type="password" autoComplete="off" mono placeholder={sameKind && c?.hasSign ? "填了就换成新的" : "没用加签就空着"} />
                {sameKind && c?.hasSign ? (
                  <label style={css("display: flex; align-items: center; gap: 6px; font-size: 12px; margin-top: 6px; color: var(--muted)")}>
                    <input type="checkbox" checked={clearSign} onChange={(e) => { setClearSign(e.target.checked); if (e.target.checked) setSign(""); }} />{tt("不用加签了（清掉）")}
                  </label>
                ) : null}
              </>
            ) : null}
            {kind !== "webhook" ? (
              <>
                <Label text="@ 谁" note={kind === "feishu" ? "填 all 就 @ 所有人" : "手机号，逗号隔开；all = 所有人"} />
                <TextBox value={mention} onChange={setMention} label="@ 谁" mono placeholder={kind === "feishu" ? "all" : "13800000000, all"} />
              </>
            ) : null}
            {kind !== "webhook" ? <div style={css("font-size: 12px; color: var(--muted); margin-top: 8px")}>{tt("机器人安全设置要是选了「自定义关键词」，把工作站的名字设成关键词（每条消息都带着它）。")}</div> : null}
          </>
        ) : (
          <>
            <div style={css("display: grid; grid-template-columns: 1fr 100px; gap: 0 14px")}>
              <div><Label text="邮件服务器" /><TextBox value={host} onChange={setHost} label="邮件服务器" mono placeholder="smtp.example.com" /></div>
              <div><Label text="端口" /><TextBox value={port} onChange={setPort} label="端口" mono placeholder="587" /></div>
            </div>
            <Label text="加密" note={enc === "none" ? "只给本机、局域网里不用登录的服务器" : enc === "ssl" ? "一连上就加密，一般是 465 端口" : "连上以后再加密，一般是 587 端口"} />
            <Seg width={360} value={enc} onPick={pickEnc} options={[{ id: "starttls", label: "STARTTLS · 587" }, { id: "ssl", label: "SSL · 465" }, { id: "none", label: "不加密" }]} />
            <div style={css("display: grid; grid-template-columns: 1fr 1fr; gap: 0 14px")}>
              <div><Label text="登录名" note="不用登录就空着" /><TextBox value={user} onChange={setUser} label="登录名" mono autoComplete="off" /></div>
              <div><Label text="密码" note={sameKind && c?.hasSecret ? "现在有 · 空着不改（换了服务器、登录名，或者改成不加密，要重新填）" : "有的邮箱叫「授权码」"} /><TextBox value={pw} onChange={(v) => { setPw(v); setClearPw(false); }} label="密码" type="password" autoComplete="new-password" placeholder={sameKind && c?.hasSecret ? "填了就换成新的" : ""} /></div>
            </div>
            {sameKind && c?.hasSecret ? (
              <label style={css("display: flex; align-items: center; gap: 6px; font-size: 12px; margin-top: 6px; color: var(--muted)")}>
                <input type="checkbox" checked={clearPw} onChange={(e) => { setClearPw(e.target.checked); if (e.target.checked) setPw(""); }} />{tt("清掉密码")}
              </label>
            ) : null}
            <Label text="发件人" />
            <TextBox value={from} onChange={setFrom} label="发件人" mono placeholder="robot@example.com" />
            <Label text="收件人" note="逗号隔开，最多 20 个" />
            <TextBox value={to} onChange={setTo} label="收件人" mono placeholder="duty@example.com, lead@example.com" />
          </>
        )}
        <ErrLine text={err} />
      </Body>
      <Note>{tt("地址、加签密钥、密码存到 Runtime 上加密，之后在界面上看不到原文；记进审计的是「换了地址或密钥」，不记它本身。")}</Note>
      <Foot>
        <button type="button" className="btn line" onClick={onClose}>{tt("取消")}</button>
        <button type="button" className="btn primary" style={css("background: var(--text)")} disabled={busy || bad} onClick={() => void save()}>
          <span className="ms" aria-hidden="true" style={css("font-size: 18px;")}>{"check"}</span>{tt(c ? "保存" : "加上")}
        </button>
      </Foot>
    </Modal>
  );
}
