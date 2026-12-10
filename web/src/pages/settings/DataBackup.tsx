import { useEffect, useState } from "react";
import { api } from "../../api/rest";
import type { BackupDto, RetentionPreviewDto, StorageDto, SystemSettingsDto } from "../../api/types";
import { whenAt } from "../../app/format";
import { can, P, roleWhy, useMe } from "../../app/permissions";
import { css } from "../../design/css";
import { t as tt } from "../../i18n";
import { bytes, NotYet, Section , AdminOnly, Row } from "./ui";

/**
 * 设置 · 数据和备份（画板 Helm-SetData）。
 * 照实际的写：数据放在哪、各占多少、硬盘还剩多少、各种数据存多久；「现在备份一次」打一个 zip 放进备份目录。
 * 自动备份、从备份恢复、改保留多久还没做，灰着。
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

      <Section title="自动备份" note={tt("还没做：现在只能手动备份")}>
        <div style={css("display: grid; grid-template-columns: repeat(2, minmax(0,1fr)); gap: 12px; opacity: .5")}>
          {[["每天定时备份到网络存储（NAS）", "比如每天 02:00"], ["每周再拷一份到移动硬盘", "插着盘时才拷"]].map(([a, b]) => (
            <div key={a} style={css("display: flex; align-items: center; gap: 12px; padding: 12px 14px; border-radius: 12px; box-shadow: inset 0 0 0 1px var(--edge)")}>
              <div style={css("flex: 1")}>
                <div style={css("font-size: 13px; font-weight: 600")}>{tt(a)}</div>
                <div style={css("font-size: 11.5px; color: var(--muted)")}>{tt(b)}</div>
              </div>
              <span className="sw" aria-hidden="true"><span></span></span>
            </div>
          ))}
        </div>
      </Section>

      <Section title="手动备份" note={<span>{tt("放在 ")}<span className="mono">{s.backupFolder}</span>{tt(" · 不含会话和签凭证的钥匙，但有账号的密码哈希：备份文件放在别人拿不到的地方")}</span>}>
        {s.backups.length ? s.backups.slice(0, 5).map((b) => (
          <div key={b.file} style={css("display: flex; gap: 16px; padding: 7px 0; border-bottom: 1px solid var(--line-soft); font-size: 12.5px")}>
            <span className="mono" style={css("flex: 1; min-width: 0; overflow: hidden; text-overflow: ellipsis")}>{b.file}</span>
            <span className="muted">{whenAt(b.at)}</span>
            <span className="mono" style={css("width: 80px; text-align: right")}>{bytes(b.bytes)}</span>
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
        <NotYet>{tt("从备份恢复还没做（要先停 Runtime，再把备份里的文件拷回去）。")}</NotYet>
        <span style={css("flex: 1")}></span>
        <button type="button" className="btn line" disabled={!editable || busy} title={why ? tt(why) : tt("账号、报警、设置、审计、项目和本机运行记录打成一个 zip，记审计")}
          style={css(!editable ? "opacity: .45" : "")} onClick={() => void backup()}>
          <span className="ms" aria-hidden="true" style={css("font-size: 18px;")}>{"backup"}</span>
          {tt(busy ? "在备份…" : "现在备份一次")}
        </button>
        <button type="button" className="btn line" disabled title={tt("还没做")} style={css("opacity: .45")}>
          <span className="ms" aria-hidden="true" style={css("font-size: 18px;")}>{"restore"}</span>
          {tt("从备份恢复…")}
        </button>
      </div>
    </>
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
