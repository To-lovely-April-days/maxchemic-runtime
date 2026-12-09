import { useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { api } from "../api/rest";
import type { AuditEntryDto, AuditPageDto, AuditQuery, AuditVerifyDto } from "../api/types";
import { css } from "../design/css";
import { t as tt } from "../i18n";
import { clock, when } from "../app/format";
import { stamp } from "../app/dialog";
import { MEANINGS, MEANING_SHORT } from "../app/sign";
import { P, can, useMe } from "../app/permissions";
import { go } from "../app/router";

/**
 * 审计记录（画板 Helm-Audit）：谁、什么时候、在哪、做了什么、对什么、为什么、改了什么、签没签名。只能看。
 * 顶上是整条记录链的校验（GET /audit/verify）；导出 CSV 带指纹列（要带登录凭证，所以用 fetch 取回来再存）。
 * 工艺员和管理员能打开。画板上「当时在第几步」「设备怎么办」「看这次运行」Runtime 没记，不显示。
 */

type Range = "today" | "7d" | "30d" | "all" | "custom";
const PAGE = 50;
const COLS = "display: grid; grid-template-columns: 96px 72px 104px 130px minmax(0, 1.3fr) minmax(0, 1fr) 56px; gap: 12px; align-items: center; padding: 0 12px";

const ACTIONS = [
  "登录", "退出登录", "解锁", "改登录密码", "设签名密码",
  "开始流程", "暂停流程", "接着跑", "停止整个流程", "回复等待", "部署项目",
  "新建项目", "保存项目", "删除项目",
  "发设备命令", "连接设备", "断开设备",
  "确认报警", "确认全部报警", "屏蔽报警", "取消屏蔽报警", "改报警规则",
  "申请控制", "同意远程控制", "没同意远程控制", "收回控制", "交回控制", "急停",
  "加人", "改账号资料", "改角色", "重设密码", "停用账号", "启用账号", "导出审计记录",
];

function startOfDay(d: Date) {
  return new Date(d.getFullYear(), d.getMonth(), d.getDate());
}

function rangeQuery(r: Range, from: string, to: string): Pick<AuditQuery, "from" | "to"> {
  const now = new Date();
  if (r === "today") return { from: startOfDay(now).toISOString() };
  if (r === "7d") return { from: new Date(startOfDay(now).getTime() - 6 * 86400000).toISOString() };
  if (r === "30d") return { from: new Date(startOfDay(now).getTime() - 29 * 86400000).toISOString() };
  if (r === "custom") {
    return {
      from: from ? new Date(from + "T00:00").toISOString() : undefined,
      to: to ? new Date(new Date(to + "T00:00").getTime() + 86400000).toISOString() : undefined,
    };
  }
  return {};
}

function Drop({ value, options, onPick, label }: { value: string; options: { id: string; label: string }[]; onPick: (v: string) => void; label: string }) {
  const cur = options.find((o) => o.id === value);
  const on = value !== "";
  return (
    <label style={css(on ? "position: relative; display: inline-flex; align-items: center; gap: 2px; color: var(--text); font-weight: 600; cursor: pointer; white-space: nowrap" : "position: relative; display: inline-flex; align-items: center; gap: 2px; color: var(--muted); font-weight: 400; cursor: pointer; white-space: nowrap")}>
      {tt(cur?.label ?? value)}
      <span className="ms" aria-hidden="true" style={css("font-size: 18px; color: var(--muted);")}>{"arrow_drop_down"}</span>
      <select value={value} aria-label={tt(label)} onChange={(e) => onPick(e.target.value)} style={css("position: absolute; inset: 0; opacity: 0; cursor: pointer; font: inherit")}>
        {options.map((o) => <option key={o.id} value={o.id}>{tt(o.label)}</option>)}
      </select>
    </label>
  );
}

function Row({ k, children, mono }: { k: string; children: ReactNode; mono?: boolean }) {
  return (
    <div style={css("display: flex; align-items: baseline; gap: 10px; padding: 7px 0; border-bottom: 1px solid var(--line-soft); font-size: 12.5px")}>
      <span style={css("color: var(--muted); white-space: nowrap")}>{tt(k)}</span>
      <span style={css("flex: 1")}></span>
      <span className={mono ? "mono" : undefined} style={css("color: var(--text); font-weight: 500; text-align: right; min-width: 0; overflow-wrap: anywhere")}>{children}</span>
    </div>
  );
}

const short = (h: string) => (h && h.length > 10 ? `${h.slice(0, 4)}…${h.slice(-4)}` : h || "—");

function readHashUser(): string {
  const q = location.hash.split("?")[1] ?? "";
  return new URLSearchParams(q).get("user") ?? "";
}

export function Audit() {
  const me = useMe();
  const allowed = me ? can(P.AuditRead, me) : false;
  const [range, setRange] = useState<Range>(() => (readHashUser() ? "30d" : "today"));
  const [from, setFrom] = useState("");
  const [to, setTo] = useState("");
  const [user, setUser] = useState(readHashUser);
  const [action, setAction] = useState("");
  const [terminal, setTerminal] = useState("");
  const [signedOnly, setSignedOnly] = useState(false);
  const [q, setQ] = useState("");
  const [qDebounced, setQDebounced] = useState("");
  const [offset, setOffset] = useState(0);
  const [page, setPage] = useState<AuditPageDto | null>(null);
  const [err, setErr] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  const [verify, setVerify] = useState<AuditVerifyDto | null>(null);
  const [verifyErr, setVerifyErr] = useState<string | null>(null);
  const [sel, setSel] = useState<AuditEntryDto | null>(null);
  const [exporting, setExporting] = useState(false);
  const [exportErr, setExportErr] = useState<string | null>(null);
  // 见过的人和终端（下拉里用；工艺员没有人员列表，只能从记录里攒）
  const seenUsers = useRef(new Map<string, string>());
  const seenTerms = useRef(new Set<string>());
  const [, bump] = useState(0);

  useEffect(() => {
    const h = setTimeout(() => setQDebounced(q.trim()), 300);
    return () => clearTimeout(h);
  }, [q]);

  const query: AuditQuery = useMemo(() => ({
    ...rangeQuery(range, from, to),
    user: user || undefined, action: action || undefined, terminal: terminal || undefined,
    signedOnly: signedOnly || undefined, q: qDebounced || undefined,
  }), [range, from, to, user, action, terminal, signedOnly, qDebounced]);
  const key = JSON.stringify(query);
  useEffect(() => setOffset(0), [key]);

  const load = () => {
    if (!allowed) return;
    setLoading(true);
    api.audit({ ...query, offset, limit: PAGE }).then((p) => {
      setPage(p);
      setErr(null);
      for (const e of p.items) {
        if (e.user.id) seenUsers.current.set(e.user.id, e.user.name);
        if (e.terminal) seenTerms.current.add(e.terminal === "现场工作站" ? e.terminal : e.ip ?? e.terminal);
      }
      bump((x) => x + 1);
      setSel((s) => (s && p.items.some((x) => x.seq === s.seq) ? s : p.items[0] ?? null));
    }, (e) => setErr((e as Error).message)).finally(() => setLoading(false));
  };
  // eslint-disable-next-line react-hooks/exhaustive-deps
  useEffect(load, [key, offset, allowed]);

  const check = () => {
    setVerifyErr(null);
    api.auditVerify().then(setVerify, (e) => setVerifyErr((e as Error).message));
  };
  // eslint-disable-next-line react-hooks/exhaustive-deps
  useEffect(() => { if (allowed) check(); }, [allowed]);

  if (!allowed) {
    return (
      <main className="page" style={css("flex: 1 1 auto; min-height: 0")}>
        <section className="card" style={css("flex: 1; display: flex; flex-direction: column; align-items: center; justify-content: center; gap: 12px; text-align: center")}>
          <span className="ms line" aria-hidden="true" style={css("font-size: 40px; color: var(--faint)")}>{"lock"}</span>
          <div style={css("font-size: 16px; font-weight: 600")}>{tt("审计记录只有工艺员和管理员能看")}</div>
          <button type="button" className="btn line" onClick={() => go("projects")}>{tt("回我的项目")}</button>
        </section>
      </main>
    );
  }

  const exportCsv = async () => {
    setExporting(true);
    setExportErr(null);
    try {
      const blob = await api.auditExport(query);
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      const n = new Date();
      const p = (x: number) => String(x).padStart(2, "0");
      a.href = url;
      a.download = `审计记录-${n.getFullYear()}${p(n.getMonth() + 1)}${p(n.getDate())}-${p(n.getHours())}${p(n.getMinutes())}.csv`;
      document.body.appendChild(a);
      a.click();
      a.remove();
      setTimeout(() => URL.revokeObjectURL(url), 5000);
      check();
    } catch (e) {
      setExportErr((e as Error).message);
    } finally {
      setExporting(false);
    }
  };

  const userOpts = [{ id: "", label: "所有人" }, ...[...seenUsers.current.entries()].map(([id, name]) => ({ id, label: name }))];
  if (user && !userOpts.some((o) => o.id === user)) userOpts.push({ id: user, label: user });
  const actionOpts = [{ id: "", label: "所有操作" }, ...ACTIONS.map((a) => ({ id: a, label: a }))];
  const termOpts = [{ id: "", label: "所有工作站" }, { id: "现场工作站", label: "现场工作站" }, ...[...seenTerms.current].filter((x) => x !== "现场工作站").map((x) => ({ id: x, label: `远程 ${x}` }))];
  const rangeOpts = [
    { id: "today", label: "今天" }, { id: "7d", label: "最近 7 天" }, { id: "30d", label: "最近 30 天" }, { id: "all", label: "全部" }, { id: "custom", label: "选日期" },
  ];
  const multiDay = range !== "today";
  const total = page?.total ?? 0;
  const brokenFrom = verify && !verify.ok ? verify.brokenAtSeq : null;

  return (
    <main className="page" style={css("flex: 1 1 auto; min-height: 0; position: relative")}>
      <section className="card" style={css("display: flex; align-items: center; gap: 16px; flex: none")}>
        <div style={css("min-width: 0")}>
          <div className="muted" style={css("font-size: 11px")}>{tt("系统")}</div>
          <div style={css("font-size: 20px; font-weight: 600")}>{tt("审计记录")}</div>
        </div>
        <span className="muted" style={css("font-size: 12px; margin-left: 8px")}>{tt("谁、什么时候、在哪、做了什么、为什么 · 只能看")}</span>
        <span style={css("flex: 1")}></span>
        {verifyErr ? (
          <span style={css("font-size: 12.5px; color: var(--red)")}>{tt(`查不了：${verifyErr}`)}</span>
        ) : verify ? (
          verify.ok ? (
            <span style={css("display: inline-flex; align-items: center; gap: 6px; font-size: 12.5px; color: var(--text-2)")}>
              <span className="ms" aria-hidden="true" style={css("font-size: 16px; color: #1D9E75;")}>{"verified"}</span>
              {tt(`全部 ${verify.count} 条校验通过 · ${when(verify.checkedAt)} 查过`)}
            </span>
          ) : (
            <span role="alert" style={css("display: inline-flex; align-items: center; gap: 6px; font-size: 12.5px; color: #C42626; font-weight: 600")} title={verify.problem ?? undefined}>
              <span className="ms" aria-hidden="true" style={css("font-size: 16px;")}>{"gpp_bad"}</span>
              {tt(verify.brokenAtSeq != null ? `第 ${verify.brokenAtSeq} 条起对不上${verify.problem ? `：${verify.problem}` : ""}` : `校验没通过${verify.problem ? `：${verify.problem}` : ""}`)}
            </span>
          )
        ) : <span className="muted" style={css("font-size: 12.5px")}>{tt("正在校验…")}</span>}
        <button type="button" className="link" style={css("color: var(--muted); font-size: 12px")} onClick={check}>{tt("再查一次")}</button>
        <button type="button" className="btn line" disabled={exporting} onClick={() => void exportCsv()} title={tt("按现在的筛选导出 CSV，每条带指纹")}>
          <span className="ms" aria-hidden="true" style={css("font-size: 18px;")}>{"download"}</span>
          {exporting ? tt("正在导出…") : tt("导出（带校验）")}
        </button>
      </section>
      {exportErr ? <div className="check err" style={css("flex: none")}><span className="ms" aria-hidden="true">{"error"}</span>{tt(`没导出来：${exportErr}`)}</div> : null}
      <div className="row" style={css("flex: 1 1 auto; min-height: 0; align-items: stretch")}>
        <section className="card" style={css("flex: 1; min-width: 0; display: flex; flex-direction: column; min-height: 0")}>
          <div style={css("display: flex; align-items: center; gap: 18px; padding: 2px 4px 8px; font-size: 12.5px; flex-wrap: wrap")}>
            <Drop label="时间" value={range} options={rangeOpts} onPick={(v) => setRange(v as Range)} />
            {range === "custom" ? (
              <span style={css("display: inline-flex; align-items: center; gap: 6px")}>
                <input type="date" value={from} onChange={(e) => setFrom(e.target.value)} aria-label={tt("从哪天")} style={css("font: inherit; font-size: 12px; border: 0; box-shadow: inset 0 0 0 1px var(--edge); border-radius: 8px; padding: 4px 8px")} />
                {tt("到")}
                <input type="date" value={to} onChange={(e) => setTo(e.target.value)} aria-label={tt("到哪天")} style={css("font: inherit; font-size: 12px; border: 0; box-shadow: inset 0 0 0 1px var(--edge); border-radius: 8px; padding: 4px 8px")} />
              </span>
            ) : null}
            <Drop label="谁" value={user} options={userOpts} onPick={setUser} />
            <Drop label="做了什么" value={action} options={actionOpts} onPick={setAction} />
            <Drop label="在哪" value={terminal} options={termOpts} onPick={setTerminal} />
            <label style={css(signedOnly ? "display: inline-flex; align-items: center; gap: 6px; color: var(--text); font-weight: 600; cursor: pointer" : "display: inline-flex; align-items: center; gap: 6px; color: var(--muted); cursor: pointer")}>
              <input type="checkbox" checked={signedOnly} onChange={(e) => setSignedOnly(e.target.checked)} style={css("position: absolute; opacity: 0; width: 0; height: 0")} />
              <span style={css(signedOnly ? "width: 16px; height: 16px; border-radius: 4px; background: var(--text); display: inline-flex; align-items: center; justify-content: center" : "width: 16px; height: 16px; border-radius: 4px; box-shadow: inset 0 0 0 1.5px #BFC4CC")}>
                {signedOnly ? <span className="ms" aria-hidden="true" style={css("font-size: 13px; color: #fff")}>{"check"}</span> : null}
              </span>
              {tt("只看要签名的")}
            </label>
            <span style={css("flex: 1")}></span>
            <div className="pv" style={css("width: 240px")}>
              <span className="ms line" aria-hidden="true" style={css("font-size: 18px; color: var(--muted);")}>{"search"}</span>
              <input value={q} onChange={(e) => setQ(e.target.value)} placeholder={tt("搜人、操作、对象")} aria-label={tt("搜审计记录")} style={css("font-family: inherit; font-weight: 400")} />
            </div>
          </div>
          <div style={css(COLS + "; height: 34px; font-size: 11.5px; color: var(--muted); border-bottom: 1px solid var(--line)")}>
            <span>{tt("时间")}</span>
            <span>{tt("谁")}</span>
            <span>{tt("在哪")}</span>
            <span>{tt("做了什么")}</span>
            <span>{tt("对象 · 原因")}</span>
            <span>{tt("改了什么")}</span>
            <span>{tt("签名")}</span>
          </div>
          <div style={css("flex: 1 1 auto; min-height: 0; overflow: auto")}>
            {err ? <div className="perr" role="alert" style={css("padding: 12px")}>{tt(`取不到：${err}`)}</div> : null}
            {page && !page.items.length ? <div className="muted" style={css("padding: 16px 12px; font-size: 12.5px")}>{tt("这段时间没有对得上的记录")}</div> : null}
            {page?.items.map((e) => {
              const on = sel?.seq === e.seq;
              const bad = brokenFrom != null && e.seq >= brokenFrom;
              return (
                <button type="button" key={e.seq} onClick={() => setSel(e)} aria-pressed={on}
                  style={css(COLS + (on ? "; min-height: 48px; padding-top: 4px; padding-bottom: 4px; font-size: 12.5px; background: #F2F3F6; border-radius: 10px; width: 100%; text-align: left" : "; min-height: 48px; padding-top: 4px; padding-bottom: 4px; font-size: 12.5px; border-bottom: 1px solid var(--line-soft); width: 100%; text-align: left"))}>
                  <span className="mono" style={css(bad ? "color: #C42626; font-size: 12px" : "color: var(--muted); font-size: 12px")}>
                    {multiDay ? <span style={css("display: block; font-size: 11px")}>{stamp(e.at).slice(5, 10)}</span> : null}
                    {clock(e.at, true)}
                  </span>
                  <span style={css(e.user.id ? "color: var(--text); overflow: hidden; text-overflow: ellipsis; white-space: nowrap" : "color: var(--muted); overflow: hidden; text-overflow: ellipsis; white-space: nowrap")}>{e.user.name}</span>
                  <span style={css("color: var(--muted); font-size: 12px; overflow: hidden; text-overflow: ellipsis; white-space: nowrap")} title={e.ip ?? undefined}>{e.terminal || "—"}</span>
                  <span style={css(e.ok ? "font-weight: 600; color: var(--text)" : "font-weight: 600; color: #C42626")}>{e.action}</span>
                  <div style={css("min-width: 0")}>
                    <div style={css("white-space: nowrap; overflow: hidden; text-overflow: ellipsis")}>{e.target ?? "—"}</div>
                    {!e.ok && e.result ? <div style={css("font-size: 11.5px; color: #C42626; white-space: nowrap; overflow: hidden; text-overflow: ellipsis")}>{e.result}</div>
                      : e.reason ? <div style={css("font-size: 11.5px; color: var(--muted); white-space: nowrap; overflow: hidden; text-overflow: ellipsis")}>{e.reason}</div> : null}
                  </div>
                  <span className="mono" style={css("font-size: 12px; white-space: nowrap; overflow: hidden; text-overflow: ellipsis")} title={e.change ?? undefined}>{e.change ?? ""}</span>
                  {e.signature ? (
                    <span style={css("display: inline-flex; align-items: center; gap: 3px; font-size: 12px")}>
                      <span className="ms" aria-hidden="true" style={css("font-size: 14px; color: #16181D;")}>{"draw"}</span>
                      {tt(MEANING_SHORT[e.signature.meaning] ?? e.signature.meaning)}
                    </span>
                  ) : <span style={css("color: #C9CDD3")}>{"—"}</span>}
                </button>
              );
            })}
          </div>
          <div style={css("display: flex; align-items: center; gap: 12px; font-size: 11.5px; color: var(--faint); padding-top: 10px; border-top: 1px solid var(--line-soft)")}>
            <span>
              {page ? tt(total ? `共 ${total} 条 · 这里是第 ${offset + 1}–${Math.min(total, offset + PAGE)} 条 · ` : "") : ""}
              {tt("记录只能看、不能改、不能删，连管理员也一样。")}
              {loading ? tt(" 正在取…") : ""}
            </span>
            <span style={css("flex: 1")}></span>
            <button type="button" className="btn line" style={css("height: 30px; padding: 0 12px; font-size: 12px")} disabled={offset === 0} onClick={() => setOffset(Math.max(0, offset - PAGE))}>{tt("新一点的")}</button>
            <button type="button" className="btn line" style={css("height: 30px; padding: 0 12px; font-size: 12px")} disabled={offset + PAGE >= total} onClick={() => setOffset(offset + PAGE)}>{tt("更早的")}</button>
          </div>
        </section>

        <section className="card" style={css("width: 400px; flex: none; display: flex; flex-direction: column; min-height: 0; overflow: auto")}>
          {sel ? (
            <>
              <div className="muted mono" style={css("font-size: 11px")}>{tt(`第 ${sel.seq} 条`)}</div>
              <div style={css("font-size: 17px; font-weight: 600; margin-top: 2px")}>{`${sel.user.name} ${sel.action}`}</div>
              {sel.signature ? (
                <div style={css("display: inline-flex; align-items: center; gap: 4px; font-size: 12.5px; margin-top: 4px")}>
                  <span className="ms" aria-hidden="true" style={css("font-size: 15px; color: #16181D;")}>{"draw"}</span>
                  {tt(`${sel.signature.signer} 签了名 · 意思是「${MEANINGS.find((m) => m.id === sel.signature!.meaning)?.label ?? sel.signature.meaning}」`)}
                </div>
              ) : null}
              <div style={css("margin-top: 12px")}>
                <Row k="时间" mono>{stamp(sel.at)}</Row>
                <Row k="谁">{sel.user.name}</Row>
                <Row k="在哪">{[sel.terminal, sel.ip && sel.ip !== sel.terminal ? sel.ip : null].filter(Boolean).join(" · ") || "—"}</Row>
                <Row k="对象">{sel.target ?? "—"}</Row>
                {sel.reason ? <Row k="原因">{sel.reason}</Row> : null}
                {sel.change ? <Row k="改了什么">{sel.change}</Row> : null}
                <Row k="结果">{sel.ok ? <span>{tt(sel.result || "做成了")}</span> : <span style={css("color: #C42626")}>{sel.result || tt("没做成")}</span>}</Row>
              </div>
              <div style={css("font-size: 12.5px; font-weight: 600; margin-top: 16px")}>{tt(brokenFrom != null && sel.seq >= brokenFrom ? "这条记录对不上" : "这条记录没被动过")}</div>
              <Row k="校验">
                {!verify ? "—" : brokenFrom != null && sel.seq >= brokenFrom ? (
                  <span style={css("display: inline-flex; align-items: center; gap: 4px; color: #C42626")}>
                    <span className="ms" aria-hidden="true" style={css("font-size: 15px;")}>{"gpp_bad"}</span>
                    {tt(`从第 ${brokenFrom} 条起对不上`)}
                  </span>
                ) : (
                  <span style={css("display: inline-flex; align-items: center; gap: 4px")}>
                    <span className="ms" aria-hidden="true" style={css("font-size: 15px; color: #1D9E75;")}>{"verified"}</span>
                    {tt("对得上")}
                  </span>
                )}
              </Row>
              <Row k="指纹"><span className="mono" style={css("font-size: 11.5px")} title={sel.hash}>{short(sel.hash)}</span></Row>
              <Row k="接在"><span className="mono" style={css("font-size: 11.5px")} title={sel.prevHash}>{sel.seq > 1 ? tt(`第 ${sel.seq - 1} 条后面 · ${short(sel.prevHash)}`) : tt("第一条")}</span></Row>
              <div style={css("font-size: 11.5px; color: var(--faint); margin-top: 6px; line-height: 1.5")}>{tt("每条记录都带上一条的指纹，中间删一条或改一个字，后面都会对不上。")}</div>
              <span style={css("flex: 1; min-height: 12px")}></span>
              {sel.user.id ? (
                <div style={css("display: flex; align-items: center; gap: 14px; padding-top: 10px; border-top: 1px solid var(--line-soft); font-size: 12.5px")}>
                  <button type="button" className="link" style={css("color: var(--text)")} onClick={() => { setUser(sel.user.id!); setRange("today"); setAction(""); setTerminal(""); setQ(""); }}>
                    <span className="ms" aria-hidden="true" style={css("font-size: 15px;")}>{"person"}</span>
                    {tt(`${sel.user.name}今天做的`)}
                  </button>
                </div>
              ) : null}
            </>
          ) : (
            <div className="muted" style={css("font-size: 12.5px")}>{page ? tt("左边选一条") : tt("正在取…")}</div>
          )}
        </section>
      </div>
    </main>
  );
}
