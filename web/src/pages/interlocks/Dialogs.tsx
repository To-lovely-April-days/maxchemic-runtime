import { useEffect, useMemo, useState } from "react";
import { api } from "../../api/rest";
import { useLive } from "../../api/live";
import type { DeviceTypeDto, InterlockRuleDto, InterlockStateDto } from "../../api/types";
import { clock, num } from "../../app/format";
import { Body, Check, ErrLine, Foot, Head, Label, Modal, Note, Seg, TextArea, TextBox } from "../../app/dialog";
import { useMe } from "../../app/permissions";
import { SignRow, useSign } from "../../app/sign";
import { css } from "../../design/css";
import { t as tt } from "../../i18n";

/** 联锁的几个弹出框和右边的编辑栏（画板 Helm-InterlockEdit / IlBypass / IlReset）。 */

// ================= 试一下 =================

export function TestBox({ rule, tagName, name, onClose }: { rule: InterlockRuleDto; tagName: (t: string) => string; name: (id: string) => string; onClose?: () => void }) {
  const tags = useLive((s) => s.tags);
  const cur = rule.cause.tag ? tags[rule.cause.tag] : undefined;
  const [value, setValue] = useState(() => (rule.cause.limit != null ? String(rule.cause.kind === "above" ? rule.cause.limit + 1 : rule.cause.limit - 1) : ""));
  const [disc, setDisc] = useState(true);
  const [res, setRes] = useState<{ wouldTrip: boolean; text: string } | null>(null);
  const [err, setErr] = useState<string | null>(null);
  const run = () => {
    setErr(null);
    setRes(null);
    const v = value.trim() === "" ? NaN : Number(value);
    if (rule.cause.kind !== "disconnected" && !Number.isFinite(v)) { setErr(tt("填一个数")); return; }
    api.testInterlock(rule, rule.cause.kind === "disconnected" ? null : v, disc).then(setRes, (e: Error) => setErr(e.message));
  };
  return (
    <div style={css("margin-top: 12px; padding: 12px; border-radius: 12px; background: var(--well); font-size: 12.5px")}>
      <div style={css("display: flex; align-items: center; gap: 8px")}>
        <b>{tt("试一下")}</b><span className="muted">{tt("不会真的发给设备")}</span>
        <span style={css("flex: 1")}></span>
        {onClose ? <button type="button" className="link" style={css("color: var(--muted)")} onClick={onClose}>{tt("收起")}</button> : null}
      </div>
      <div style={css("display: flex; align-items: center; gap: 8px; margin-top: 8px")}>
        {rule.cause.kind === "disconnected" ? (
          <Seg value={disc ? "y" : "n"} onPick={(v) => setDisc(v === "y")} options={[{ id: "y", label: `假设${name(rule.cause.deviceId)}断了` }, { id: "n", label: "假设连着" }]} />
        ) : (
          <>
            <span>{tt(`假设${tagName(rule.cause.tag ?? "")} =`)}</span>
            <div className="pv" style={css("width: 110px; height: 32px")}><input value={value} onChange={(e) => setValue(e.target.value)} aria-label={tt("假设的读数")} inputMode="decimal" /></div>
          </>
        )}
        <button type="button" className="btn line" style={css("height: 32px")} onClick={run}>{tt("试")}</button>
      </div>
      {cur && rule.cause.kind !== "disconnected" ? <div className="muted" style={css("margin-top: 4px")}>{tt(`现在是 ${num(cur.value)} ${cur.unit}`)}</div> : null}
      {res ? <div style={{ ...css("margin-top: 8px; font-weight: 600"), color: res.wouldTrip ? "#C42626" : "var(--text-2)" }}>{res.text}</div> : null}
      <ErrLine text={err} />
    </div>
  );
}

// ================= 加 / 改 =================

export function EditPanel({ rule, version, tagName, name, onCancel, onSaved }: {
  rule: InterlockRuleDto | null; version: number; tagName: (t: string) => string; name: (id: string) => string; onCancel: () => void; onSaved: (r: InterlockRuleDto) => void;
}) {
  const me = useMe();
  const s = useSign("Execute");
  // 打开时的联锁表版本（之后每 2 s 刷新也不变）：别人这期间改过，Runtime 不让存
  const [baseVersion] = useState(version);
  const devices = useLive((x) => x.devices);
  const tags = useLive((x) => x.tags);
  const [types, setTypes] = useState<DeviceTypeDto[]>([]);
  useEffect(() => { api.deviceTypes().then(setTypes, () => setTypes([])); }, []);
  const [r, setR] = useState<InterlockRuleDto>(() => rule ?? {
    number: 0, name: "", cause: { kind: "above", deviceId: devices[0]?.id ?? "", tag: null, limit: null }, delaySeconds: 3,
    safeDevices: [], alarm: true, pauseFlow: true, reset: "field", enabled: true,
  });
  // 设备列表晚到时，新建的那条补上第一台（不然下拉框显示第一台、存的却是空的）
  useEffect(() => {
    if (!r.cause.deviceId && devices.length) setR((x) => (x.cause.deviceId ? x : { ...x, cause: { ...x.cause, deviceId: devices[0].id } }));
  }, [devices, r.cause.deviceId]);
  const [limit, setLimit] = useState(() => (rule?.cause.limit != null ? String(rule.cause.limit) : ""));
  const [delay, setDelay] = useState(() => String(rule?.delaySeconds ?? 3));
  const [reason, setReason] = useState("");
  const devTags = useMemo(() => Object.values(tags).filter((t) => t.deviceId === r.cause.deviceId && typeof t.value === "number"), [tags, r.cause.deviceId]);
  const cur = r.cause.tag ? tags[r.cause.tag] : undefined;
  const delayNum = delay.trim() === "" ? NaN : Number(delay);
  const delayBad = !(Number.isFinite(delayNum) && delayNum >= 0 && delayNum <= 3600);
  const limitNum = limit.trim() === "" ? NaN : Number(limit);
  const limitBad = r.cause.kind !== "disconnected" && !Number.isFinite(limitNum);
  const full: InterlockRuleDto = { ...r, cause: { ...r.cause, limit: Number.isFinite(limitNum) ? limitNum : null }, delaySeconds: delayBad ? 0 : delayNum };
  const supports = (id: string) => types.find((t) => t.typeName === devices.find((d) => d.id === id)?.typeName)?.supportsSafeState;
  if (!me) return null;
  const submit = () => s.submit(async (sig) => { const x = await api.saveInterlock(full, reason.trim(), sig, baseVersion); onSaved(x); }, () => {});

  return (
    <>
      <div style={css("font-size: 12px; font-weight: 600; color: var(--muted)")}>{tt(rule ? `改 ${rule.number} 号` : "新建")}</div>
      <TextBox value={r.name} onChange={(v) => setR({ ...r, name: v })} label="名字" placeholder="比如：碳化硅背压过高" height={38} />
      <Label text="原因" />
      <div style={css("display: flex; flex-direction: column; gap: 8px")}>
        <select value={r.cause.deviceId} onChange={(e) => setR({ ...r, cause: { ...r.cause, deviceId: e.target.value, tag: null } })} aria-label={tt("哪台设备")}
          style={css("height: 36px; border-radius: 10px; border: 1px solid var(--edge); background: #fff; padding: 0 8px")}>
          {!devices.length ? <option value="">{tt("没有设备（先部署项目）")}</option> : null}
          {devices.map((d) => <option key={d.id} value={d.id}>{d.name}</option>)}
          {r.cause.deviceId && !devices.some((d) => d.id === r.cause.deviceId) ? <option value={r.cause.deviceId}>{r.cause.deviceId}</option> : null}
        </select>
        <Seg value={r.cause.kind} onPick={(k) => setR({ ...r, cause: { ...r.cause, kind: k } })} options={[{ id: "above", label: "超上限" }, { id: "below", label: "低于下限" }, { id: "disconnected", label: "通讯中断" }]} />
        {r.cause.kind !== "disconnected" ? (
          <div style={css("display: flex; gap: 8px; align-items: center")}>
            <select value={r.cause.tag ?? ""} onChange={(e) => setR({ ...r, cause: { ...r.cause, tag: e.target.value || null } })} aria-label={tt("哪个读数")}
              style={css("flex: 1; min-width: 0; height: 36px; border-radius: 10px; border: 1px solid var(--edge); background: #fff; padding: 0 8px")}>
              <option value="">{tt("选一个读数")}</option>
              {devTags.map((t) => <option key={t.tag} value={t.tag}>{`${t.displayName || t.name}${t.unit ? ` (${t.unit})` : ""}`}</option>)}
              {r.cause.tag && !devTags.some((t) => t.tag === r.cause.tag) ? <option value={r.cause.tag}>{r.cause.tag}</option> : null}
            </select>
            <span>{r.cause.kind === "above" ? ">" : "<"}</span>
            <div className="pv" style={css("width: 90px; height: 36px")}><input value={limit} onChange={(e) => setLimit(e.target.value)} aria-label={tt("限值")} inputMode="decimal" /></div>
          </div>
        ) : null}
        <div style={css("display: flex; gap: 8px; align-items: center; font-size: 12.5px")}>
          <span>{tt("持续")}</span>
          <div className="pv" style={css("width: 80px; height: 32px")}><input value={delay} onChange={(e) => setDelay(e.target.value)} aria-label={tt("持续多少秒")} inputMode="decimal" /><span className="unit">{"s"}</span></div>
          <span className="muted">{tt("才算（防止读数一下子跳）")}</span>
        </div>
        {delayBad ? <div style={css("font-size: 11.5px; color: #C42626")}>{tt("持续时间填 0–3600 之间的数")}</div> : null}
        {limitBad && limit.trim() !== "" ? <div style={css("font-size: 11.5px; color: #C42626")}>{tt("限值要是数字")}</div> : null}
        {cur ? <div className="muted" style={css("font-size: 11.5px")}>{tt(`${tagName(cur.tag)} 现在 ${num(cur.value)} ${cur.unit}`)}</div> : null}
      </div>
      <Label text="动作" note="触发时这些设备进入安全状态" />
      {devices.map((d) => {
        const on = r.safeDevices.includes(d.id);
        const sup = supports(d.id);
        return (
          <Check key={d.id} small on={on} onChange={() => setR({ ...r, safeDevices: on ? r.safeDevices.filter((x) => x !== d.id) : [...r.safeDevices, d.id] })}>
            <span>{name(d.id)}<span className="muted" style={css("font-size: 11px")}>{tt(sup === true ? " · 驱动定义了安全动作" : sup === false ? " · 驱动没定义安全动作，停掉它正在做的事" : "")}</span></span>
          </Check>
        );
      })}
      <Label text="也会" />
      <Check small on={r.alarm} onChange={() => setR({ ...r, alarm: !r.alarm })}><span>{tt("报严重报警")}</span></Check>
      <Check small on={r.pauseFlow} onChange={() => setR({ ...r, pauseFlow: !r.pauseFlow })}><span>{tt("正在跑的流程暂停")}</span></Check>
      <Label text="怎么解除" />
      <Seg value={r.reset} onPick={(v) => setR({ ...r, reset: v })} options={[{ id: "auto", label: "条件恢复就自动解除" }, { id: "field", label: "要人到现场复位" }]} />
      <div style={css("margin-top: 8px")}><Check small on={!r.enabled} onChange={() => setR({ ...r, enabled: !r.enabled })}><span>{tt("先停用（不判断、不动作）")}</span></Check></div>
      {((full.cause.tag && !limitBad) || full.cause.kind === "disconnected") && full.cause.deviceId ? <TestBox key={JSON.stringify(full)} rule={full} tagName={tagName} name={name} /> : null}
      <Label text="为什么改" note="必填，写进审计" />
      <TextArea value={reason} onChange={setReason} label="为什么改" placeholder="比如：背压超过 5.5 Bar 时管路有爆的风险" minHeight={48} />
      <SignRow s={s} me={me} note="保存要管理员签名" onEnter={() => void submit()} />
      <ErrLine text={s.error} />
      <div style={css("display: flex; gap: 10px; margin-top: 12px")}>
        <span style={css("flex: 1")}></span>
        <button type="button" className="btn line" onClick={onCancel}>{tt(rule ? "不改了" : "不建了")}</button>
        <button type="button" className="btn primary" style={css("background: var(--text)")} disabled={s.busy || !s.password || !reason.trim() || !r.name.trim() || delayBad || limitBad || !r.cause.deviceId} onClick={() => void submit()}>
          <span className="ms" aria-hidden="true" style={css("font-size: 18px;")}>{"draw"}</span>{tt("签名并保存")}
        </button>
      </div>
    </>
  );
}

// ================= 旁路 =================

const MINUTES = [15, 30, 60, 120, 240];

export function BypassDialog({ rule, causeText, name, onClose, onDone }: { rule: InterlockRuleDto; causeText: string; name: (id: string) => string; onClose: () => void; onDone: () => void }) {
  const me = useMe();
  const s = useSign("Execute");
  const [reason, setReason] = useState("");
  const [minutes, setMinutes] = useState(30);
  const [no, setNo] = useState("");
  const [pw, setPw] = useState("");
  if (!me) return null;
  const until = new Date(Date.now() + minutes * 60000).toISOString();
  const actions = [...rule.safeDevices.map((x) => `${name(x)}不会自动进入安全状态`), ...(rule.pauseFlow ? ["流程不会自动暂停"] : [])].join("、");
  const submit = () => s.submit((sig) => api.bypassInterlock(rule.number, { reason: reason.trim(), minutes, approverEmployeeNo: no.trim(), approverPassword: pw, signature: sig }), onDone);
  return (
    <Modal label={`旁路 ${rule.number} 号联锁`} width={620} onClose={onClose}>
      <Head icon="do_not_disturb_on" title={`旁路 ${rule.number} 号联锁，要两个人签名`} sub={tt(`${causeText} · ${rule.name}`)}
        warn={tt(`旁路期间，条件成立时${actions || "不做动作"}。`)} onClose={onClose} />
      <Body>
        <Label text="为什么要旁路" note="必填" first />
        <TextArea value={reason} onChange={setReason} label="为什么要旁路" placeholder="比如：T1 热电偶在换，读数会乱跳，换完马上恢复" minHeight={56} autoFocus />
        <Label text="旁路多久" note="最长 4 h，到时间自动恢复" />
        <Seg value={String(minutes)} onPick={(v) => setMinutes(Number(v))} options={MINUTES.map((m) => ({ id: String(m), label: m < 60 ? `${m} min` : `${m / 60} h` }))} />
        <div style={css("font-size: 12.5px; margin-top: 10px; line-height: 1.8")}>
          <div><span className="ms" aria-hidden="true" style={css("font-size: 15px; vertical-align: -3px; color: #087A45")}>{"check"}</span> {tt("旁路期间照样报警 · 只是不动设备，报警和记录都照常")}</div>
          <div className="muted"><span className="ms" aria-hidden="true" style={css("font-size: 15px; vertical-align: -3px")}>{"notifications_off"}</span> {tt("每 10 min 提醒一次还在旁路：还没做（没有通知）")}</div>
        </div>
        <SignRow s={s} me={me} note="第一个人 · 申请" />
        <Label text="第二个人 · 批准" note="不能是你自己，要操作员以上，用他自己的签名密码" />
        <div style={css("display: grid; grid-template-columns: 1fr 1fr; gap: 10px")}>
          <TextBox value={no} onChange={setNo} label="第二个人的工号" placeholder="工号" height={40} autoComplete="off" />
          <TextBox type="password" value={pw} onChange={setPw} label="第二个人的签名密码" placeholder="他的签名密码" height={40} autoComplete="off" />
        </div>
        <div className="muted" style={css("font-size: 11.5px; margin-top: 4px")}>{tt("刷工牌还没做，现在用工号 + 签名密码。")}</div>
        <ErrLine text={s.error} />
      </Body>
      <Note>
        {tt(`签了以后：${rule.number} 号联锁旁路到 ${clock(until)}，${actions || "条件成立时不做动作"}。你申请、第二个人批准，原因和时间写进审计，之后不能改。`)}
        <br />
        {tt("画布和因果表上这一行会变成琥珀色；到时间自动恢复，不用人记着。到时间还在触发的，马上补做动作。")}
      </Note>
      <Foot>
        <button type="button" className="btn line" onClick={onClose}>{tt("不旁路")}</button>
        <button type="button" className="btn primary" style={css("background: #BA7517")} disabled={s.busy || !s.password || !reason.trim() || !no.trim() || !pw} onClick={() => void submit()}>
          <span className="ms" aria-hidden="true" style={css("font-size: 18px;")}>{"draw"}</span>{tt("签名并旁路")}
        </button>
      </Foot>
    </Modal>
  );
}

export function UnbypassDialog({ rule, onClose, onDone }: { rule: InterlockRuleDto; onClose: () => void; onDone: () => void }) {
  const me = useMe();
  const s = useSign("Execute");
  const [reason, setReason] = useState("换完了，提前恢复");
  if (!me) return null;
  const submit = () => s.submit((sig) => api.unbypassInterlock(rule.number, reason.trim(), sig), onDone);
  return (
    <Modal label="结束旁路" width={520} onClose={onClose}>
      <Head icon="shield" title={`结束 ${rule.number} 号联锁的旁路`} sub={tt(rule.name)} onClose={onClose} />
      <Body>
        <Label text="为什么" first />
        <TextBox value={reason} onChange={setReason} label="为什么" height={38} />
        <SignRow s={s} me={me} onEnter={() => void submit()} />
        <ErrLine text={s.error} />
      </Body>
      <Note>{tt("联锁马上恢复；条件还成立的，马上做动作。")}</Note>
      <Foot>
        <button type="button" className="btn line" onClick={onClose}>{tt("先不")}</button>
        <button type="button" className="btn primary" style={css("background: var(--text)")} disabled={s.busy || !s.password || !reason.trim()} onClick={() => void submit()}>{tt("签名并恢复")}</button>
      </Foot>
    </Modal>
  );
}

// ================= 现场复位 =================

export function ResetDialog({ rule, st, name, onClose, onDone }: { rule: InterlockRuleDto; st: InterlockStateDto; name: (id: string) => string; onClose: () => void; onDone: () => void }) {
  const me = useMe();
  const s = useSign("Execute");
  const dev = name(rule.cause.deviceId);
  const items = [
    "到现场看过了，管路没有泄漏、没有异常",
    rule.cause.kind === "disconnected" ? `${dev}的通讯线插好了` : `${dev}的读数正常了`,
    "已经告诉在用这些设备的人",
  ];
  const [checked, setChecked] = useState<string[]>([]);
  const [note, setNote] = useState("");
  if (!me) return null;
  const all = checked.length === items.length;
  const submit = () => s.submit((sig) => api.resetInterlock(rule.number, checked, note.trim() || null, sig), onDone);
  return (
    <Modal label={`现场复位 ${rule.number} 号联锁`} width={600} onClose={onClose}>
      <Head icon="restart_alt" title={`现场复位 ${rule.number} 号联锁`} sub={tt(`${rule.name}${st.trippedAt ? ` · ${clock(st.trippedAt)} 触发` : ""}`)} onClose={onClose} />
      <Body>
        <Label text="1 · 条件已经恢复" first />
        <div style={css("font-size: 12.5px; padding: 8px 12px; border-radius: 10px; background: var(--well)")}>
          {tt(`${st.clearedAt ? `${clock(st.clearedAt, true)} 恢复 · ` : ""}现在：${st.now ?? "—"}`)}
        </div>
        <Label text="2 · 到现场看过了" />
        {items.map((it) => (
          <Check key={it} small on={checked.includes(it)} onChange={() => setChecked((c) => (c.includes(it) ? c.filter((x) => x !== it) : [...c, it]))}><span>{tt(it)}</span></Check>
        ))}
        <Label text="复位以后" />
        <div style={css("font-size: 12.5px; line-height: 1.7")}>
          {tt(`${rule.number} 号联锁回到待命。`)}
          {rule.safeDevices.length ? <><b>{tt(`${rule.safeDevices.map(name).join("、")}不会自己开`)}</b>{tt("：")}</> : null}
          {tt(rule.pauseFlow ? "暂停的流程要在运行页点「接着跑」，设备要手动开。" : "设备要手动开。")}
        </div>
        <Label text="备注" note="选填" />
        <TextBox value={note} onChange={setNote} label="备注" placeholder="比如：通讯线松了，已经重新插紧" height={38} />
        <SignRow s={s} me={me} onEnter={() => all && void submit()} />
        <ErrLine text={s.error} />
      </Body>
      <Note>{tt(`这个按钮只在现场工作站能用。复位会记下：${me.displayName} · ${me.where} · 检查了哪几项 · 备注。`)}</Note>
      <Foot left={all ? undefined : tt(`第 2 步还有 ${items.length - checked.length} 项没勾，勾完才能签。`)}>
        <button type="button" className="btn line" onClick={onClose}>{tt("先不复位")}</button>
        <button type="button" className="btn primary" style={css("background: var(--text)")} disabled={s.busy || !s.password || !all} onClick={() => void submit()}>
          <span className="ms" aria-hidden="true" style={css("font-size: 18px;")}>{"draw"}</span>{tt("签名并复位")}
        </button>
      </Foot>
    </Modal>
  );
}

export function DeleteDialog({ rule, onClose, onDone }: { rule: InterlockRuleDto; onClose: () => void; onDone: () => void }) {
  const me = useMe();
  const s = useSign("Execute");
  const [reason, setReason] = useState("");
  if (!me) return null;
  const submit = () => s.submit((sig) => api.deleteInterlock(rule.number, reason.trim(), sig), onDone);
  return (
    <Modal label="删联锁" width={520} onClose={onClose}>
      <Head icon="delete" title={`删掉 ${rule.number} 号联锁`} sub={tt(rule.name)} warn={tt("删掉以后这个原因不会再触发任何动作。")} onClose={onClose} />
      <Body>
        <Label text="为什么删" note="必填，写进审计" first />
        <TextBox value={reason} onChange={setReason} label="为什么删" height={38} />
        <SignRow s={s} me={me} onEnter={() => reason.trim() && void submit()} />
        <ErrLine text={s.error} />
      </Body>
      <Foot>
        <button type="button" className="btn line" onClick={onClose}>{tt("不删")}</button>
        <button type="button" className="btn primary" style={css("background: #C42626")} disabled={s.busy || !s.password || !reason.trim()} onClick={() => void submit()}>{tt("签名并删掉")}</button>
      </Foot>
    </Modal>
  );
}
