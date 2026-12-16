import { useCallback, useEffect, useState } from "react";
import { api } from "../../api/rest";
import type { AccessDeviceDto, AccessFullSyncDto, AccessRecordDto, AccessTestResultDto } from "../../api/types";
import { css } from "../../design/css";
import { t as tt } from "../../i18n";
import { when } from "../../app/format";
import { Body, Check, ErrLine, Foot, Head, Label, Modal, Note, TextBox } from "../../app/dialog";
import { P, can, roleWhy, useMe } from "../../app/permissions";
import { AdminOnly, Banner, Section } from "./ui";

/**
 * 设置 · 门禁：接进来的人脸门禁一体机（名字、地址、接口账号）、连没连上、试连、全量同步；下面是最近的进出记录。
 * 给人绑卡、录人脸在「用户和权限」里选中一个人做。加 / 改 / 删门禁按「改设置」（管理员，在现场工作站）。
 * 没有硬件时加一台「模拟门禁」，可以在这里模拟刷卡。
 */
const COLS = "minmax(0,1.2fr) minmax(0,1fr) minmax(0,1.3fr) 250px";

export const STATE_DOT: Record<string, string> = { Online: "#1D9E75", Offline: "#BA7517", Off: "#C9CDD4" };

export function AccessDevices() {
  const me = useMe();
  const allowed = can(P.AccessManage, me);
  const canEdit = can(P.SystemSettings, me);
  const [list, setList] = useState<AccessDeviceDto[] | null>(null);
  const [records, setRecords] = useState<AccessRecordDto[]>([]);
  const [err, setErr] = useState<string | null>(null);
  const [edit, setEdit] = useState<AccessDeviceDto | "new" | null>(null);
  const [del, setDel] = useState<AccessDeviceDto | null>(null);
  const [full, setFull] = useState<AccessDeviceDto | null>(null);
  const [tests, setTests] = useState<Record<string, AccessTestResultDto | "busy">>({});
  const [swipe, setSwipe] = useState<Record<string, string>>({});
  const [swipeMsg, setSwipeMsg] = useState<Record<string, string>>({});

  const load = useCallback(() => {
    api.accessDevices().then((x) => { setList(x); setErr(null); }, (e: Error) => setErr(e.message));
    api.accessRecords(null, 20).then(setRecords, () => {});
  }, []);
  useEffect(() => {
    if (!allowed) return;
    load();
    window.addEventListener("mc-access", load);
    window.addEventListener("mc-access-record", load);
    return () => { window.removeEventListener("mc-access", load); window.removeEventListener("mc-access-record", load); };
  }, [allowed, load]);

  if (!allowed) return <AdminOnly why={roleWhy(P.AccessManage, me) ?? "要管理员"} />;
  if (!list) return <div style={css("padding: 22px 0; color: var(--muted)")}>{err ? tt("读不到：") + err : tt("在读…")}</div>;

  const test = async (id: string) => {
    setTests((x) => ({ ...x, [id]: "busy" }));
    try { const r = await api.testAccessDevice(id); setTests((x) => ({ ...x, [id]: r })); load(); }
    catch (e) { setTests((x) => ({ ...x, [id]: { ok: false, text: (e as Error).message, model: null, serial: null, version: null } })); }
  };
  const doSwipe = async (d: AccessDeviceDto) => {
    const v = (swipe[d.id] ?? "").trim();
    if (!v) return;
    try {
      await api.swipeAccessDevice(d.id, v, null);
      setSwipeMsg((x) => ({ ...x, [d.id]: `刷了 ${v}，看下面的记录` }));
    } catch (e) { setSwipeMsg((x) => ({ ...x, [d.id]: (e as Error).message })); }
  };
  const editWhy = canEdit ? undefined : tt(roleWhy(P.SystemSettings, me) ?? "要管理员");

  return (
    <>
      <Section title="门禁" note={tt(`${list.length} 台 · ${list.filter((d) => d.state === "Online").length} 台连着`)}>
        <div style={{ ...css("display: grid; gap: 14px; padding-bottom: 8px; font-size: 12px; color: var(--muted); border-bottom: 1px solid var(--line)"), gridTemplateColumns: COLS }}>
          <span>{tt("门禁")}</span><span>{tt("地址")}</span><span>{tt("现在")}</span><span></span>
        </div>
        {list.map((d) => {
          const tr = tests[d.id];
          return (
            <div key={d.id} style={css("border-bottom: 1px solid var(--line-soft); padding: 12px 0")}>
              <div style={{ ...css("display: grid; gap: 14px; align-items: center; font-size: 13px"), gridTemplateColumns: COLS }}>
                <div style={css("display: flex; align-items: center; gap: 12px; min-width: 0")}>
                  <span style={css("width: 34px; height: 34px; border-radius: 10px; background: var(--track); display: inline-flex; align-items: center; justify-content: center; flex: none")}>
                    <span className="ms line" aria-hidden="true" style={css("font-size: 18px; color: #16181D;")}>{"door_front"}</span>
                  </span>
                  <div style={css("min-width: 0")}>
                    <div style={css("font-weight: 600; overflow-wrap: anywhere")}>{d.name}</div>
                    <div className="mono" style={css("font-size: 11px; color: var(--muted)")}>{[d.model, d.serial].filter(Boolean).join(" · ") || "—"}</div>
                  </div>
                </div>
                <span className="mono" style={css("font-size: 12.5px; overflow-wrap: anywhere")}>{d.simulated ? tt("模拟门禁（没有硬件）") : `${d.host}:${d.port} · ${d.userName}`}</span>
                <div style={css("min-width: 0")}>
                  <span style={css("display: inline-flex; align-items: center; gap: 6px; font-size: 12.5px")}>
                    <span style={{ ...css("width: 8px; height: 8px; border-radius: 50%; flex: none"), background: STATE_DOT[d.state] }}></span>
                    {tt(d.state === "Online" ? "连着" : d.state === "Off" ? "关着" : "没连上")}
                  </span>
                  <div style={css("font-size: 11.5px; color: var(--muted); overflow-wrap: anywhere")}>
                    {d.state === "Offline" ? d.stateText : d.lastRecordAt ? tt("最近一条记录 ") + when(d.lastRecordAt) : tt("还没有记录")}
                  </div>
                </div>
                <div style={css("display: flex; align-items: center; gap: 12px; justify-content: flex-end; font-size: 12.5px")}>
                  <button type="button" className="link" style={css("color: var(--text)")} disabled={tr === "busy"} onClick={() => void test(d.id)}>{tt(tr === "busy" ? "在连…" : "试连")}</button>
                  <button type="button" className="link" style={css(d.state === "Online" ? "color: var(--text)" : "color: var(--faint); cursor: default")} disabled={d.state !== "Online"}
                    title={d.state === "Online" ? tt("以平台为准：门禁上多出来的人删掉，平台上的全部重新下发") : tt("门禁没连上")} onClick={() => setFull(d)}>{tt("全量同步")}</button>
                  <button type="button" className="link" style={css(canEdit ? "color: var(--text)" : "color: var(--faint); cursor: default")} disabled={!canEdit} title={editWhy} onClick={() => setEdit(d)}>{tt("改")}</button>
                  <button type="button" className="link" style={css(canEdit ? "color: var(--red)" : "color: var(--faint); cursor: default")} disabled={!canEdit} title={editWhy} onClick={() => setDel(d)}>{tt("删")}</button>
                </div>
              </div>
              {tr && tr !== "busy" ? (
                <div style={css(tr.ok ? "font-size: 12px; color: #1D9E75; margin: 8px 0 0 46px" : "font-size: 12px; color: var(--red); margin: 8px 0 0 46px")}>
                  {tt(tr.ok ? `连上了${[tr.model, tr.serial ? "序列号 " + tr.serial : null, tr.version ? "版本 " + tr.version : null].filter(Boolean).map((x) => " · " + x).join("")}` : `没连上：${tr.text}`)}
                </div>
              ) : null}
              {d.simulated && d.state === "Online" ? (
                <div style={css("display: flex; align-items: center; gap: 10px; margin: 10px 0 0 46px; font-size: 12.5px")}>
                  <span className="muted">{tt("模拟刷卡")}</span>
                  <input className="mono" value={swipe[d.id] ?? ""} onChange={(e) => setSwipe((x) => ({ ...x, [d.id]: e.target.value }))} placeholder={tt("卡号，比如 A1B2C3D4")} aria-label={tt("模拟刷卡的卡号")}
                    onKeyDown={(e) => { if (e.key === "Enter") void doSwipe(d); }}
                    style={css("height: 30px; width: 200px; padding: 0 10px; border-radius: 8px; box-shadow: inset 0 0 0 1px var(--edge); font-size: 12.5px")} />
                  <button type="button" className="link" style={css("color: var(--text)")} onClick={() => void doSwipe(d)}>{tt("刷一下")}</button>
                  {swipeMsg[d.id] ? <span className="muted" style={css("font-size: 11.5px")}>{tt(swipeMsg[d.id])}</span> : null}
                </div>
              ) : null}
            </div>
          );
        })}
        {!list.length ? <div className="muted" style={css("padding: 12px 0; font-size: 12.5px")}>{tt("还没有接门禁。没有硬件可以先加一台「模拟门禁」试。")}</div> : null}
        {err ? <ErrLine text={err} /> : null}
        <div style={css("display: flex; align-items: center; gap: 12px; margin-top: 12px")}>
          <button type="button" className="btn line" disabled={!canEdit} title={editWhy} style={css(canEdit ? "" : "opacity: .45")} onClick={() => setEdit("new")}>
            <span className="ms" aria-hidden="true" style={css("font-size: 18px;")}>{"add"}</span>{tt("加一台门禁")}
          </button>
          <span className="muted" style={css("font-size: 11.5px")}>{tt("给人绑卡、录人脸：到「用户和权限」里选中一个人。")}</span>
        </div>
      </Section>

      <Section title="最近的进出记录" note={tt("门禁报上来的，新的在前")}>
        <Records list={records} showName />
      </Section>

      <Banner>
        <div>{tt("人以平台账号为准：门禁上的人员编号就是工号。账号停用了，门禁上这个人的卡和人脸会自动删掉。")}</div>
        <div>{tt("真门禁现在按大华门禁常见的 HTTP 接口做的，还没在实机上核对过：试连、下发、收记录哪一步对不上，把这里的提示发给技术支持。")}</div>
      </Banner>

      {edit ? <DeviceDialog device={edit === "new" ? null : edit} onClose={() => setEdit(null)} onSaved={() => { setEdit(null); load(); }} /> : null}
      {del ? <DeleteDialog device={del} onClose={() => setDel(null)} onDone={() => { setDel(null); load(); }} /> : null}
      {full ? <FullSyncDialog device={full} onClose={() => { setFull(null); load(); }} /> : null}
    </>
  );
}

/** 进出记录的表（设置页和某个人的门禁框里都用） */
export function Records({ list, showName }: { list: AccessRecordDto[]; showName?: boolean }) {
  const cols = showName ? "150px minmax(0,1fr) 90px minmax(0,1fr) minmax(0,1.2fr)" : "150px 90px minmax(0,1fr) minmax(0,1.2fr)";
  if (!list.length) return <div className="muted" style={css("padding: 10px 0; font-size: 12.5px")}>{tt("还没有记录")}</div>;
  return (
    <>
      {list.map((r) => (
        <div key={r.id} style={{ ...css("display: grid; gap: 12px; align-items: baseline; padding: 7px 0; border-bottom: 1px solid var(--line-soft); font-size: 12.5px"), gridTemplateColumns: cols }}>
          <span className="mono">{when(r.at)}</span>
          {showName ? <span style={css("overflow-wrap: anywhere")}>{r.name ? `${r.name} · ${r.employeeNo}` : r.employeeNo ?? <span className="muted">{tt("不认识的人")}</span>}</span> : null}
          <span>{tt(r.method)}</span>
          <span style={css(r.granted ? "color: #1D9E75" : "color: var(--red)")}>{tt(r.granted ? "开门了" : r.error ?? "没开门")}</span>
          <span className="muted" style={css("overflow-wrap: anywhere")}>{r.deviceName}{r.cardNo ? <span className="mono">{` · ${r.cardNo}`}</span> : null}</span>
        </div>
      ))}
    </>
  );
}

function DeviceDialog({ device, onClose, onSaved }: { device: AccessDeviceDto | null; onClose: () => void; onSaved: () => void }) {
  const [name, setName] = useState(device?.name ?? "");
  const [sim, setSim] = useState(device?.simulated ?? false);
  const [host, setHost] = useState(device?.host ?? "");
  const [port, setPort] = useState(String(device?.port ?? 80));
  const [user, setUser] = useState(device?.userName ?? "admin");
  const [password, setPassword] = useState("");
  const [enabled, setEnabled] = useState(device?.enabled ?? true);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const portNo = Number(port);
  const missing = !name.trim() ? "要填名字" : sim ? null : !host.trim() ? "要填门禁的 IP 地址" : !Number.isInteger(portNo) || portNo < 1 || portNo > 65535 ? "端口是 1–65535"
    : !device?.passwordSet && !password ? "要填接口账号的密码" : null;
  const save = async () => {
    if (missing) { setErr(missing); return; }
    setBusy(true);
    setErr(null);
    try {
      await api.saveAccessDevice({ id: device?.id ?? null, name: name.trim(), host: sim ? null : host.trim(), port: sim ? null : portNo, userName: sim ? null : user.trim(), password: sim || !password ? null : password, simulated: sim, enabled });
      onSaved();
    } catch (e) { setErr((e as Error).message); } finally { setBusy(false); }
  };
  return (
    <Modal label={device ? "改门禁" : "加一台门禁"} width={560} onClose={onClose}>
      <Head icon="door_front" title={device ? `改门禁：${device.name}` : "加一台门禁"} sub={tt("人脸门禁一体机，Runtime 通过它的 HTTP 接口下发人、卡、人脸，收进出记录")} onClose={onClose} />
      <Body>
        <Label text="名字" first />
        <TextBox value={name} onChange={setName} label="名字" placeholder="比如 实验室正门" autoFocus />
        <div style={css("margin-top: 12px")}>
          <Check on={sim} onChange={setSim}>{tt("模拟门禁（没有硬件时试用：人、卡、人脸只记在 Runtime 里，可以模拟刷卡）")}</Check>
        </div>
        {!sim ? (
          <>
            <div style={css("display: grid; grid-template-columns: 1fr 120px; gap: 14px")}>
              <div><Label text="IP 地址" /><TextBox value={host} onChange={setHost} label="IP 地址" mono placeholder="192.168.1.100" /></div>
              <div><Label text="端口" /><TextBox value={port} onChange={setPort} label="端口" mono /></div>
            </div>
            <div style={css("display: grid; grid-template-columns: 1fr 1fr; gap: 14px")}>
              <div><Label text="接口账号" /><TextBox value={user} onChange={setUser} label="接口账号" mono autoComplete="off" /></div>
              <div>
                <Label text="密码" note={device?.passwordSet ? "不改就空着" : undefined} />
                <TextBox value={password} onChange={setPassword} label="密码" type="password" autoComplete="new-password" placeholder={device?.passwordSet ? "已经存了" : ""} />
              </div>
            </div>
          </>
        ) : null}
        <div style={css("margin-top: 12px")}>
          <Check on={enabled} onChange={setEnabled}>{tt("开着（关着的不连、不下发、不收记录）")}</Check>
        </div>
        <ErrLine text={err} />
      </Body>
      <Note>{tt("密码加密存在 Runtime 上，存了以后不再显示，也不写进日志和审计。")}</Note>
      <Foot>
        <button type="button" className="btn line" onClick={onClose}>{tt("取消")}</button>
        <button type="button" className="btn primary" disabled={busy} style={css("background: var(--text)")} onClick={() => void save()}>{tt(busy ? "在存…" : "存下来")}</button>
      </Foot>
    </Modal>
  );
}

function DeleteDialog({ device, onClose, onDone }: { device: AccessDeviceDto; onClose: () => void; onDone: () => void }) {
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const go = async () => {
    setBusy(true);
    try { await api.deleteAccessDevice(device.id); onDone(); }
    catch (e) { setErr((e as Error).message); setBusy(false); }
  };
  return (
    <Modal label="删门禁" width={520} onClose={onClose}>
      <Head icon="delete" title={`删掉门禁「${device.name}」？`} sub={tt("平台不再连它、不再往它下发、不再收它的记录")} onClose={onClose} />
      <Body>
        <div style={css("margin-top: 14px; font-size: 13px; line-height: 1.7")}>
          {tt("门禁机器里已经有的人、卡、人脸不会动，要清掉得在门禁机器上自己删。已经收到的进出记录留着。")}
        </div>
        <ErrLine text={err} />
      </Body>
      <Foot>
        <button type="button" className="btn line" onClick={onClose}>{tt("不删")}</button>
        <button type="button" className="btn primary" disabled={busy} style={css("background: var(--red)")} onClick={() => void go()}>{tt(busy ? "在删…" : "删掉")}</button>
      </Foot>
    </Modal>
  );
}

function FullSyncDialog({ device, onClose }: { device: AccessDeviceDto; onClose: () => void }) {
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const [done, setDone] = useState<AccessFullSyncDto | null>(null);
  const go = async () => {
    setBusy(true);
    setErr(null);
    try { setDone(await api.fullSyncAccessDevice(device.id)); }
    catch (e) { setErr((e as Error).message); } finally { setBusy(false); }
  };
  return (
    <Modal label="全量同步" width={520} onClose={onClose}>
      <Head icon="sync" title={`全量同步「${device.name}」`} sub={tt("以平台为准")} onClose={onClose} />
      <Body>
        {done ? (
          <div style={css("margin-top: 14px; font-size: 13px; line-height: 1.8")}>
            <div>{tt(`重新下发了 ${done.pushed} 人 · 从门禁上删了 ${done.removed} 人${done.failed ? ` · ${done.failed} 个没成` : ""}`)}</div>
            {done.failed ? <div style={css("color: var(--red)")}>{tt("没成的到「用户和权限」里看那个人的同步情况，上面写着原因。")}</div> : null}
            {done.note ? <div style={css("color: #BA7517")}>{tt(done.note)}</div> : null}
          </div>
        ) : (
          <div style={css("margin-top: 14px; font-size: 13px; line-height: 1.7")}>
            <div>{tt("门禁上有、平台上不该有的人，会从门禁上删掉（包括直接在门禁机器上加的人）。")}</div>
            <div>{tt("平台上该有的人，卡和人脸全部重新下发一遍。")}</div>
          </div>
        )}
        <ErrLine text={err} />
      </Body>
      <Foot>
        {done ? (
          <button type="button" className="btn primary" style={css("background: var(--text)")} onClick={onClose}>{tt("关掉")}</button>
        ) : (
          <>
            <button type="button" className="btn line" onClick={onClose}>{tt("取消")}</button>
            <button type="button" className="btn primary" disabled={busy} style={css("background: var(--text)")} onClick={() => void go()}>{tt(busy ? "在同步…" : "开始同步")}</button>
          </>
        )}
      </Foot>
    </Modal>
  );
}
