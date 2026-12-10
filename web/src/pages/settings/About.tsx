import { useEffect, useState } from "react";
import { api } from "../../api/rest";
import type { AboutDto } from "../../api/types";
import { whenAt } from "../../app/format";
import { can, P, roleWhy, useMe } from "../../app/permissions";
import { css } from "../../design/css";
import { t as tt } from "../../i18n";
import { saveBlob } from "../history/model";
import { NotYet, Section , AdminOnly } from "./ui";

/**
 * 设置 · 关于（画板 Helm-SetAbout）：版本、运行环境、用到的开源组件、导出诊断信息（最近 7 天日志，不含实验数据）。
 * 许可和检查更新还没做（这一版不检查许可）。
 */
export function About() {
  const me = useMe();
  const editable = can(P.SystemSettings, me);
  const why = editable ? null : roleWhy(P.SystemSettings, me) ?? "导出诊断信息要管理员";
  const canSee = editable;
  const seeWhy = why ?? "";
  const [a, setA] = useState<AboutDto | null>(null);
  const [err, setErr] = useState<string | null>(null);
  const [all, setAll] = useState(false);
  const [busy, setBusy] = useState(false);
  const [diagErr, setDiagErr] = useState<string | null>(null);
  useEffect(() => { if (canSee) api.about().then(setA, (e: Error) => setErr(e.message)); }, [canSee]);

  const diagnostics = async () => {
    setBusy(true);
    setDiagErr(null);
    try {
      const d = new Date();
      const p = (n: number) => String(n).padStart(2, "0");
      saveBlob(await api.diagnostics(), `诊断信息-${d.getFullYear()}${p(d.getMonth() + 1)}${p(d.getDate())}-${p(d.getHours())}${p(d.getMinutes())}.zip`);
    } catch (e) {
      setDiagErr((e as Error).message);
    } finally {
      setBusy(false);
    }
  };

  if (!canSee) return <AdminOnly why={seeWhy} />;
  if (!a) return <div style={css("padding: 22px 0; color: var(--muted)")}>{err ? tt("读不到：") + err : tt("在读…")}</div>;
  const comps = all ? a.components : a.components.slice(0, 6);
  const row = (k: string, v: string, mono = false) => (
    <div style={css("display: flex; gap: 20px; padding: 8px 0; border-bottom: 1px solid var(--line-soft); font-size: 13px")}>
      <span style={css("width: 200px; flex: none; color: var(--muted)")}>{tt(k)}</span>
      <span className={mono ? "mono" : undefined} style={css("flex: 1; text-align: right; overflow-wrap: anywhere")}>{v}</span>
    </div>
  );

  return (
    <>
      <div style={css("display: flex; align-items: center; gap: 18px; margin: 22px 0 6px")}>
        <img src="/design/logo-htlab.svg" alt="HTLAB" style={css("height: 28px")} />
        <div>
          <div style={css("font-size: 18px; font-weight: 600")}>{tt(a.product)}</div>
          <div style={css("font-size: 12px; color: var(--muted)")}>{tt(`AEVUM LABYREX · 版本 ${a.version}${a.builtAt ? `（${a.builtAt.slice(0, 10)} 构建）` : ""}`)}</div>
        </div>
        <span style={css("flex: 1")}></span>
        <button type="button" className="btn line" disabled title={tt("还没做：现在要手动换新版本")} style={css("opacity: .45")}>
          <span className="ms" aria-hidden="true" style={css("font-size: 18px;")}>{"sync"}</span>{tt("检查更新")}
        </button>
      </div>

      <Section title="这台 Runtime">
        {row("工作站", a.station)}
        {row("这次启动", whenAt(a.startedAt))}
        {row(".NET", a.runtime, true)}
        {row("系统", a.os, true)}
      </Section>

      <Section title="许可" note={tt("还没做：这一版不检查许可，现场和远程的数量不限")}>
        <div style={css("display: flex; gap: 10px; margin-top: 4px")}>
          <button type="button" className="btn line" disabled title={tt("还没做")} style={css("opacity: .45")}>
            <span className="ms" aria-hidden="true" style={css("font-size: 18px;")}>{"upload_file"}</span>{tt("导入新的许可文件")}
          </button>
          <button type="button" className="btn line" disabled title={tt("还没做")} style={css("opacity: .45")}>
            <span className="ms" aria-hidden="true" style={css("font-size: 18px;")}>{"content_copy"}</span>{tt("复制机器码")}
          </button>
        </div>
      </Section>

      <Section title="用到的开源组件" note={tt("感谢这些项目")}>
        {comps.map((c) => (
          <div key={c.name} style={css("display: grid; grid-template-columns: minmax(0,1fr) 120px 100px minmax(0,0.8fr); gap: 14px; padding: 7px 0; border-bottom: 1px solid var(--line-soft); font-size: 12.5px")}>
            <span>{c.name}</span>
            <span className="mono">{c.version}</span>
            <span className="mono">{c.license}</span>
            <span className="muted">{tt(c.where)}</span>
          </div>
        ))}
        {a.components.length > 6 ? (
          <button type="button" className="link" style={css("color: var(--text); margin-top: 8px")} onClick={() => setAll((v) => !v)}>
            {tt(all ? "收起" : `看全部 ${a.components.length} 个`)}
            <span className="ms" aria-hidden="true" style={css("font-size: 15px;")}>{all ? "expand_less" : "arrow_forward"}</span>
          </button>
        ) : null}
      </Section>

      <Section title="联系我们">
        <div style={css("font-size: 12.5px; color: var(--text-2)")}>{tt("缺设备驱动、遇到问题，联系 AEVUM LABYREX 技术支持。")}</div>
        <div style={css("display: flex; align-items: center; gap: 12px; margin-top: 10px")}>
          <button type="button" className="link" style={css(editable ? "color: var(--text)" : "color: var(--faint); cursor: default")} disabled={!editable || busy}
            title={why ? tt(why) : tt("记审计")} onClick={() => void diagnostics()}>
            <span className="ms" aria-hidden="true" style={css("font-size: 15px;")}>{editable ? "description" : "lock"}</span>
            {tt(busy ? "在打包…" : "导出诊断信息")}
          </button>
          <NotYet>{tt("打包最近 7 天的 Runtime 日志和版本、驱动、设置，发给我们；不含运行记录、账号和审计文件（日志里会有步骤名和出错信息）")}</NotYet>
        </div>
        {diagErr ? <div role="alert" style={css("margin-top: 8px; color: var(--red); font-size: 12.5px")}>{diagErr}</div> : null}
      </Section>
    </>
  );
}
