import { useEffect, useState } from "react";
import { api } from "../../api/rest";
import type { AutoBackupStatusDto, BackupDto, RetentionPreviewDto, StorageDto, SystemSettingsDto } from "../../api/types";
import { whenAt } from "../../app/format";
import { can, P, roleWhy, useMe } from "../../app/permissions";
import { css } from "../../design/css";
import { t as tt } from "../../i18n";
import { bytes, NotYet, Section , AdminOnly, Row } from "./ui";

/**
 * 设置 · 数据和备份（画板 Helm-SetData）。
 * 照实际的写：数据放在哪、各占多少、硬盘还剩多少、各种数据存多久；「现在备份一次」打一个 zip 放进备份目录。
 * 自动备份：每天 / 每周到几点做一次，还能每次再拷一份到另一个文件夹（网络存储、移动硬盘）。
 * 从备份恢复：选一份 → 只是记下来，下次启动 Runtime 时换上（Runtime 跑着的时候数据文件都开着，换不了）；现有的数据改名留着。
 */
const SHADES = ["#16181D", "#4B5160", "#6B7280", "#9AA1AC", "#B4BAC4", "#C9CDD4", "#DADDE3"];

export function DataBackup() {
  const me = useMe();
  const editable = can(P.SystemSettings, me);
  const why = editable ? null : roleWhy(P.SystemSettings, me) ?? "备份要管理员";
  const canSee = editable;
  const seeWhy = why ?? "";
  const [s, setS] = useState<StorageDto | null>(null);
  const [err, setErr] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [done, setDone] = useState<BackupDto | null>(null);
  const [backupErr, setBackupErr] = useState<string | null>(null);
  const [ask, setAsk] = useState<BackupDto | null>(null);   // 要用哪一份恢复（在问）
  const [restoreBusy, setRestoreBusy] = useState(false);
  const restore = async (file: string | null) => {
    setRestoreBusy(true);
    setBackupErr(null);
    try {
      if (file) await api.restoreFrom(file); else await api.restoreCancel();
      setAsk(null);
      await load();
    } catch (e) {
      setBackupErr((e as Error).message);
    } finally {
      setRestoreBusy(false);
    }
  };

  const load = () => api.storage().then((x) => { setS(x); setErr(null); }, (e: Error) => setErr(e.message));
  useEffect(() => { if (canSee) void load(); }, [canSee]); // eslint-disable-line react-hooks/exhaustive-deps

  const backup = async () => {
    setBusy(true);
    setBackupErr(null);
    setDone(null);
    try {
      setDone(await api.backupNow());
      await load();
    } catch (e) {
      setBackupErr((e as Error).message);
    } finally {
      setBusy(false);
    }
  };

  if (!canSee) return <AdminOnly why={seeWhy} />;
  if (!s) return <div style={css("padding: 22px 0; color: var(--muted)")}>{err ? tt("读不到：") + err : tt("在读…")}</div>;

  const total = s.driveTotalBytes ?? 0;
  const used = total && s.driveFreeBytes != null ? total - s.driveFreeBytes : null;
  const parts = s.parts.filter((p) => p.bytes != null && p.bytes > 0);
  const ours = parts.reduce((n, p) => n + (p.bytes ?? 0), 0);
  const pct = (n: number) => (total ? `${Math.max(0.15, (n / total) * 100)}%` : "0%");
  const h = s.history;

  return (
    <>
      <Section title="这台电脑的硬盘" note={<span className="mono">{s.dataFolder}</span>}>
        <div style={css("display: flex; align-items: baseline")}>
          <span style={css("font-size: 13px")}>{tt("已用")}</span>
          <span style={css("flex: 1")}></span>
          <span className="mono" style={css("font-size: 13px")}>{used != null ? `${bytes(used)} / ${bytes(total)}` : tt("读不到硬盘大小")}</span>
        </div>
        {total ? (
          <div style={css("display: flex; height: 10px; border-radius: 5px; background: #EEF0F3; overflow: hidden; margin-top: 8px")} aria-hidden="true">
            {parts.map((p, i) => <span key={p.name} style={{ width: pct(p.bytes ?? 0), background: SHADES[i % SHADES.length] }}></span>)}
            {used != null && used > ours ? <span style={{ width: pct(used - ours), background: "#E2E4E9" }}></span> : null}
          </div>
        ) : null}
        <div style={css("font-size: 12px; color: var(--text-2); margin-top: 8px; line-height: 1.9")}>
          {parts.map((p, i) => (
            <span key={p.name} title={[p.where, p.note].filter(Boolean).join(" · ")} style={css("display: inline-flex; align-items: center; gap: 6px; margin-right: 18px")}>
              <span style={{ ...css("width: 10px; height: 10px; border-radius: 3px"), background: SHADES[i % SHADES.length] }}></span>
              {tt(p.name)}{" "}<span className="mono">{bytes(p.bytes)}</span>
            </span>
          ))}
          {used != null && used > ours ? (
            <span style={css("display: inline-flex; align-items: center; gap: 6px")}>
              <span style={css("width: 10px; height: 10px; border-radius: 3px; background: #E2E4E9")}></span>
              {tt("这台电脑上别的")}{" "}<span className="mono">{bytes(used - ours)}</span>
            </span>
          ) : null}
        </div>
        <div style={css("font-size: 12px; color: var(--muted); margin-top: 6px")}>
          {tt(`运行记录存在 ${h.where}`)}
          {h.healthy ? tt(" · 写得进去") : <span style={css("color: #BA7517")}>{tt(` · 现在写不进去，${h.spooled} 条先记在本机`)}</span>}
          {s.parts.filter((p) => p.bytes == null).map((p) => ` · ${p.name}：${p.note ?? p.where}`).join("")}
        </div>
      </Section>

      <Section title="存多久" note={tt("照现在的规则写；原始读数、日志、备份在下面改")}>
        {s.retention.map((r) => (
          <div key={r.name} style={css("display: flex; gap: 20px; padding: 8px 0; border-bottom: 1px solid var(--line-soft); font-size: 13px")}>
            <span style={css("width: 240px; flex: none; color: var(--text-2)")}>{tt(r.name)}</span>
            <span style={css("flex: 1; text-align: right")}>{tt(r.rule)}</span>
          </div>
        ))}
      </Section>

      <KeepEdit locked={!editable ? why : me && !me.isField ? "设置只能在现场工作站改" : null} onSaved={() => void load()} />

      <AutoEdit status={s.auto ?? null} locked={!editable ? why : me && !me.isField ? "设置只能在现场工作站改" : null} onSaved={() => void load()} />

      {s.restore?.pendingFile ? (
        <div role="status" style={css("margin-top: 14px; padding: 10px 14px; border-radius: 10px; background: var(--well); font-size: 12.5px; line-height: 1.7; display: flex; align-items: center; gap: 12px")}>
          <span className="ms" aria-hidden="true" style={css("font-size: 18px; color: var(--amber)")}>{"restore"}</span>
          <div style={css("flex: 1")}>
            <b>{tt(`下次启动 Runtime 时，用 ${s.restore.pendingFile} 恢复`)}</b>
            <div className="muted">{tt(`${s.restore.pendingBy ?? "?"} ${s.restore.pendingAt ? whenAt(s.restore.pendingAt) : ""} 定的 · 现在的数据还没动。确认没有流程在跑，把 Runtime 停掉再启动，就换上了；现在的数据会改名留着。`)}</div>
          </div>
          <button type="button" className="btn line" disabled={!editable || restoreBusy} onClick={() => void restore(null)}>{tt("不恢复了")}</button>
        </div>
      ) : null}
      {s.restore?.lastFile && !s.restore.pendingFile ? (
        <div style={css(`margin-top: 14px; padding: 8px 12px; border-radius: 10px; font-size: 12px; line-height: 1.7; ${s.restore.lastOk ? "background: var(--well); color: var(--text-2)" : "background: var(--red-wash); color: var(--red)"}`)}>
          {tt(`上一次从备份恢复：${s.restore.lastFile}${s.restore.lastAt ? "，" + whenAt(s.restore.lastAt) : ""}，${s.restore.lastOk ? "恢复好了" : "没恢复成"}。${s.restore.lastNote ?? ""}`)}
        </div>
      ) : null}

      <Section title="备份" note={<span>{tt("放在 ")}<span className="mono">{s.backupFolder}</span>{tt(" · 不含会话和签凭证的钥匙，但有账号的密码哈希：备份文件放在别人拿不到的地方")}</span>}>
        {s.backups.length ? s.backups.slice(0, 5).map((b) => (
          <div key={b.file} style={css("display: flex; gap: 16px; padding: 7px 0; border-bottom: 1px solid var(--line-soft); font-size: 12.5px")}>
            <span className="mono" style={css("flex: 1; min-width: 0; overflow: hidden; text-overflow: ellipsis")}>{b.file}</span>
            <span className="muted">{whenAt(b.at)}</span>
            <span className="mono" style={css("width: 80px; text-align: right")}>{bytes(b.bytes)}</span>
            <button type="button" className="link" disabled={!editable || !!(me && !me.isField)} title={tt(why ?? (me && !me.isField ? "恢复只能在现场工作站做" : "下次启动 Runtime 时换上这一份"))}
              style={css(`font-size: 12px; color: var(--text-2)${!editable || (me && !me.isField) ? "; opacity: .45" : ""}`)} onClick={() => setAsk(b)}>{tt("用这份恢复")}</button>
          </div>
        )) : <div className="muted" style={css("font-size: 12.5px; padding: 4px 0")}>{tt("还没有备份过")}</div>}
        {s.backups.length > 5 ? <div style={css("font-size: 11.5px; color: var(--faint); padding-top: 4px")}>{tt(s.backups.length >= 20 ? "还有更早的（这里只列最近 20 份）" : `还有 ${s.backups.length - 5} 份`)}</div> : null}
      </Section>

      {done ? (
        <div role="status" style={css("margin-top: 14px; padding: 10px 14px; border-radius: 10px; background: var(--well); font-size: 12.5px; line-height: 1.7")}>
          <b>{tt(`备份好了：${done.file}（${bytes(done.bytes)}）`)}</b>
          <div className="muted">{tt("里面有：" + done.contents.join("、"))}</div>
          {done.note ? <div style={css("color: #BA7517")}>{tt(done.note)}</div> : null}
        </div>
      ) : null}
      {backupErr ? <div role="alert" style={css("margin-top: 14px; padding: 8px 12px; border-radius: 10px; background: var(--red-wash); color: var(--red); font-size: 12.5px")}>{backupErr}</div> : null}

      <div style={css("display: flex; align-items: center; gap: 12px; margin-top: 16px; padding-top: 12px; border-top: 1px solid var(--line-soft)")}>
        <span className="muted" style={css("font-size: 12px")}>{tt("从备份恢复：在上面哪一份后面点「用这份恢复」。")}</span>
        <span style={css("flex: 1")}></span>
        <button type="button" className="btn line" disabled={!editable || busy} title={why ? tt(why) : tt("账号、报警、设置、审计、项目和本机运行记录打成一个 zip，记审计")}
          style={css(!editable ? "opacity: .45" : "")} onClick={() => void backup()}>
          <span className="ms" aria-hidden="true" style={css("font-size: 18px;")}>{"backup"}</span>
          {tt(busy ? "在备份…" : "现在备份一次")}
        </button>
      </div>

      {ask ? (
        <div role="dialog" aria-modal="true" aria-label={tt("从备份恢复")} style={css("position: fixed; inset: 0; z-index: 120; background: rgba(22,24,29,.32); display: flex; align-items: center; justify-content: center")} onClick={() => setAsk(null)}>
          <div onClick={(e) => e.stopPropagation()} style={css("width: 520px; max-width: calc(100vw - 32px); background: #fff; border-radius: 18px; padding: 20px 22px; display: flex; flex-direction: column; gap: 12px")}>
            <b style={css("font-size: 15px")}>{tt("用这份备份恢复？")}</b>
            <div className="mono" style={css("font-size: 12.5px")}>{`${ask.file} · ${whenAt(ask.at)} · ${bytes(ask.bytes)}`}</div>
            <div style={css("font-size: 12.5px; color: var(--text-2); line-height: 1.8")}>
              {tt("点了只是记下来，现在什么都不换。下次启动 Runtime 时：")}
              <div>{tt("· 账号、报警、设置、审计、项目、本机运行记录，都换成这份备份里的——备份以后新做的实验、新改的项目在界面上就看不到了。")}</div>
              <div>{tt("· 现在的数据不删，改名留在程序文件夹里（State.before-restore-时间、Projects.before-restore-时间），后悔了可以手动改回来。")}</div>
              <div>{tt("· 运行记录存在 MySQL 里的，不在备份里，不会动。")}</div>
              <div>{tt("· 登录不受影响（会话不在备份里）；账号和密码变回备份那时候的。")}</div>
            </div>
            {backupErr ? <div role="alert" style={css("font-size: 12.5px; color: var(--red)")}>{backupErr}</div> : null}
            <div style={css("display: flex; justify-content: flex-end; gap: 8px")}>
              <button type="button" className="btn line" onClick={() => setAsk(null)}>{tt("不恢复")}</button>
              <button type="button" className="btn primary" disabled={restoreBusy} onClick={() => void restore(ask.file)}>{tt(restoreBusy ? "在记…" : "下次启动时恢复")}</button>
            </div>
          </div>
        </div>
      ) : null}
    </>
  );
}

/** 自动备份：不做 / 每天 / 每周、几点、要不要每次再拷一份到另一个文件夹。存的时候才生效。 */
function AutoEdit({ status, locked, onSaved }: { status: AutoBackupStatusDto | null; locked: string | null; onSaved: () => void }) {
  const [cur, setCur] = useState<SystemSettingsDto | null>(null);
  const [mode, setMode] = useState<"off" | "daily" | "weekly">("off");
  const [hour, setHour] = useState(2);
  const [to, setTo] = useState("");
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const take = (x: SystemSettingsDto) => { setCur(x); setMode(x.autoBackup ?? "off"); setHour(x.autoBackupHour ?? 2); setTo(x.autoBackupCopyTo ?? ""); };
  useEffect(() => { api.settings().then(take, (e: Error) => setErr(e.message)); }, []);
  const dirty = !!cur && (mode !== (cur.autoBackup ?? "off") || hour !== (cur.autoBackupHour ?? 2) || to.trim() !== (cur.autoBackupCopyTo ?? ""));
  const save = async () => {
    setBusy(true);
    setErr(null);
    try { take(await api.saveSettings({ autoBackup: mode, autoBackupHour: hour, autoBackupCopyTo: to.trim() })); onSaved(); }
    catch (e) { setErr((e as Error).message); }
    finally { setBusy(false); }
  };
  const seg = (on: boolean) => css(`padding: 6px 14px; border-radius: 8px; font-size: 12.5px; ${on ? "background: var(--text); color: #fff; font-weight: 600" : "color: var(--text-2)"}`);
  const note = status?.lastError ? `上次没做成：${status.lastError}（1 小时后再试）`
    : status?.lastAt ? `上次 ${whenAt(status.lastAt)} · ${status.lastFile ?? ""}${status.copyNote ? " · " + status.copyNote : ""}` : "还没自动备份过";
  return (
    <Section title="自动备份" note={tt(mode === "off" && cur?.autoBackup === "off" ? "现在没开" : note)}>
      <Row name="多久备份一次" sub="那个点 Runtime 没开着，开起来以后补做">
        <div style={css("display: inline-flex; padding: 3px; border-radius: 10px; background: var(--track)")}>
          {([["off", "不做"], ["daily", "每天"], ["weekly", "每周"]] as const).map(([id, label]) => (
            <button key={id} type="button" disabled={!!locked} title={locked ? tt(locked) : undefined} style={seg(mode === id)} onClick={() => setMode(id)}>{tt(label)}</button>
          ))}
        </div>
      </Row>
      {mode !== "off" ? (
        <>
          <Row name="几点做" sub="挑没人做实验的时候；备份时流程照常跑">
            <select value={hour} disabled={!!locked} onChange={(e) => setHour(Number(e.target.value))} aria-label={tt("几点做")} style={css(selCss)}>
              {Array.from({ length: 24 }, (_, h) => <option key={h} value={h}>{`${String(h).padStart(2, "0")}:00`}</option>)}
            </select>
          </Row>
          <Row name="每次再拷一份到" sub="选填：网络存储或移动硬盘上的文件夹，写完整路径。拷不过去（盘没插、连不上）只记下来，本机那一份照样有">
            <input value={to} disabled={!!locked} onChange={(e) => setTo(e.target.value)} placeholder={"E:\\Backup 或 \\\\nas\\lab\\backup"} aria-label={tt("每次再拷一份到")}
              className="mono" style={css("height: 34px; border-radius: 8px; border: 1px solid var(--edge); padding: 0 10px; font-size: 12.5px; width: 320px")} />
          </Row>
          {status?.nextAt && cur?.autoBackup !== "off" && !dirty ? <div className="muted" style={css("font-size: 12px; padding-top: 6px")}>{tt(`下一次：${whenAt(status.nextAt)} 以后`)}</div> : null}
        </>
      ) : null}
      {err ? <div role="alert" style={css("font-size: 12.5px; color: var(--red); padding-top: 6px")}>{err}</div> : null}
      {dirty ? (
        <div style={css("display: flex; justify-content: flex-end; gap: 8px; padding-top: 10px")}>
          <button type="button" className="btn line" onClick={() => cur && take(cur)}>{tt("不改了")}</button>
          <button type="button" className="btn primary" disabled={busy || !!locked} onClick={() => void save()}>{tt(busy ? "在存…" : "存")}</button>
        </div>
      ) : null}
    </Section>
  );
}

const READINGS = [0, 90, 180, 365, 730, 1825];
const LOGS = [7, 14, 30, 90, 180, 365];
const daysText = (d: number) => (d === 0 ? "一直存" : d % 365 === 0 ? `${d / 365} 年（${d} 天）` : `${d} 天`);
const selCss = "height: 34px; border-radius: 8px; border: 1px solid var(--edge); background: #fff; padding: 0 8px; font-size: 13px; min-width: 200px";

/**
 * 改存多久：原始读数（运行结束多少天以后删；步骤、结果、报警、签名留着；签了名的不删）、日志留几天、备份留几份。
 * 改短原始读数之前先算一下现在会删多少，存的时候再问一遍。审计记录不在这里，永远不删。
 */
function KeepEdit({ locked, onSaved }: { locked: string | null; onSaved: () => void }) {
  const [cur, setCur] = useState<SystemSettingsDto | null>(null);
  const [readings, setReadings] = useState(0);
  const [logs, setLogs] = useState(30);
  const [backups, setBackups] = useState("30");
  const [preview, setPreview] = useState<RetentionPreviewDto | null>(null);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const take = (x: SystemSettingsDto) => { setCur(x); setReadings(x.readingsKeepDays); setLogs(x.logKeepDays); setBackups(String(x.keepBackups)); };
  useEffect(() => { api.settings().then(take, (e: Error) => setErr(e.message)); }, []);
  useEffect(() => {
    setPreview(null);
    if (!readings) return;
    let alive = true;
    api.retentionPreview(readings).then((p) => { if (alive) setPreview(p); }, () => {});
    return () => { alive = false; };
  }, [readings]);
  if (!cur) return err ? <div style={css("font-size: 12.5px; color: var(--red); margin-top: 12px")}>{tt(err)}</div> : null;
  const nb = Number(backups);
  const badB = !/^\d+$/.test(backups) || nb < 3 || nb > 1000;
  const dirty = readings !== cur.readingsKeepDays || logs !== cur.logKeepDays || nb !== cur.keepBackups;
  const save = async () => {
    setBusy(true);
    setErr(null);
    try {
      // 原始读数改了：存之前再算一遍现在会删多少（算不出来就不存），有要删的再问一遍
      if (readings > 0 && readings !== cur.readingsKeepDays) {
        const p = await api.retentionPreview(readings);
        setPreview(p);
        if (p.runs > 0 && !confirm(tt(`存了以后马上删掉 ${p.runs} 次运行的原始读数（${p.points} 笔，${readings} 天以前结束的）。步骤、结果、报警、签名留着，签了名的不删。删了找不回来（除非有备份）。接着存？`))) return;
      }
      take(await api.saveSettings({ readingsKeepDays: readings, logKeepDays: logs, keepBackups: nb })); onSaved(); }
    catch (e) { setErr((e as Error).message); } finally { setBusy(false); }
  };
  return (
    <Section title="改存多久" note={tt("只有管理员、在现场工作站改；改了记审计。审计记录永远不删、不能改")}>
      <Row name="每次运行的原始读数" sub={tt("运行结束多少天以后删掉；步骤、结果、报警、签名留着，签了名的不删")}>
        <select value={readings} disabled={!!locked} aria-label={tt("原始读数存多久")} onChange={(e) => setReadings(Number(e.target.value))} style={css(selCss)}>
          {READINGS.map((d) => <option key={d} value={d}>{tt(daysText(d))}</option>)}
        </select>
        {readings > 0 && preview ? (
          <div style={{ ...css("font-size: 12px; margin-top: 4px"), color: preview.runs > 0 ? "#BA7517" : "var(--muted)" }}>
            {tt(preview.runs > 0 ? `按这个，现在会删 ${preview.runs} 次运行的 ${preview.points} 笔读数` : "按这个，现在没有要删的")}
          </div>
        ) : null}
      </Row>
      <Row name="Runtime 日志" sub={tt("出了问题查原因用；「导出诊断信息」带最近 7 天的")}>
        <select value={logs} disabled={!!locked} aria-label={tt("日志留几天")} onChange={(e) => setLogs(Number(e.target.value))} style={css(selCss)}>
          {LOGS.map((d) => <option key={d} value={d}>{tt(`${d} 天`)}</option>)}
        </select>
      </Row>
      <Row name="备份留几份" sub={tt("「现在备份一次」多了就删最早的；3–1000")}>
        <input value={backups} disabled={!!locked} aria-label={tt("备份留几份")} inputMode="numeric" onChange={(e) => setBackups(e.target.value)} className="mono"
          style={{ ...css("height: 34px; width: 90px; border-radius: 8px; border: 1px solid var(--edge); padding: 0 8px; background: #fff"), borderColor: badB ? "var(--red)" : undefined }} />
      </Row>
      {err ? <div role="alert" style={css("font-size: 12.5px; color: var(--red); margin-top: 8px")}>{tt(err)}</div> : null}
      <div style={css("display: flex; gap: 10px; justify-content: flex-end; margin-top: 10px")}>
        {dirty ? <button type="button" className="btn line" disabled={busy} onClick={() => take(cur)}>{tt("不改了")}</button> : null}
        <button type="button" className="btn primary" style={css("background: var(--text)")} disabled={!!locked || busy || !dirty || badB} title={locked ? tt(locked) : undefined} onClick={() => void save()}>{tt("保存")}</button>
      </div>
    </Section>
  );
}
