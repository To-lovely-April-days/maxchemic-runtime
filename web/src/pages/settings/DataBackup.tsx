import { useEffect, useState } from "react";
import { api } from "../../api/rest";
import type { BackupDto, StorageDto } from "../../api/types";
import { whenAt } from "../../app/format";
import { can, P, roleWhy, useMe } from "../../app/permissions";
import { css } from "../../design/css";
import { t as tt } from "../../i18n";
import { bytes, NotYet, Section , AdminOnly } from "./ui";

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

      <Section title="存多久" note={tt("照现在的规则写；改保留多久还没做")}>
        {s.retention.map((r) => (
          <div key={r.name} style={css("display: flex; gap: 20px; padding: 8px 0; border-bottom: 1px solid var(--line-soft); font-size: 13px")}>
            <span style={css("width: 240px; flex: none; color: var(--text-2)")}>{tt(r.name)}</span>
            <span style={css("flex: 1; text-align: right")}>{tt(r.rule)}</span>
          </div>
        ))}
      </Section>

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
