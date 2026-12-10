import { useCallback, useEffect, useRef, useState } from "react";
import { api } from "../api/rest";
import type { AuditEntryDto, DeploymentDto, ExperimentDetailDto, ExperimentDto, ExperimentFacetsDto, HistoryStatusDto } from "../api/types";
import { setRun, useLive } from "../api/live";
import { css } from "../design/css";
import { t as tt } from "../i18n";
import { go, goData, useRouteParam } from "../app/router";
import { ErrLine, Foot, Head, Modal, Note, TextArea } from "../app/dialog";
import { P, roleWhy, useMe } from "../app/permissions";
import { Lock, locked, useControl, useNow } from "../app/control";
import { Filters, RunList, rangeBounds, rangeText, type Range } from "./history/List";
import { Alarms, Curves, Header, Ops, Steps, Summary, Tabs, Vars, type Tab } from "./history/Detail";
import { ReportDialog } from "./history/Report";
import { ENDED, paramName } from "./history/model";

/**
 * 历史实验（画板 Helm-History / Helm-ReportExport，架构 4.7）：每一次运行都留着——步骤、读数、变量、报警、操作，不能改，只能补备注。
 * 左边按天列出，右边看一次的概要 / 步骤 / 曲线 / 变量 / 操作记录 / 报警，导出报告（PDF / Excel）。
 * 画板上 Runtime 还没有的：收率等结果、DOE 第几轮、批量导出、数据保留到哪年——不显示或灰着写「还没做」。
 */

const PAGE = 100;
/** Runtime 一次最多给这么多条；再多请缩小时间范围 */
const MAX = 2000;

function historyHash(runId: string | null) {
  const h = "#/history" + (runId ? "/" + encodeURIComponent(runId) : "");
  if (location.hash !== h) history.replaceState(null, "", h);
}

export function History() {
  const now = useNow(5000);
  const param = useRouteParam();
  const liveRun = useLive((s) => s.run);
  const [range, setRange] = useState<Range>({ id: "7d" });
  const [flow, setFlow] = useState("");
  const [state, setState] = useState("");
  const [who, setWho] = useState("");
  // 从别处带着搜索词过来：#/history?q=项目名
  const [q, setQ] = useState(() => new URLSearchParams(location.hash.split("?")[1] ?? "").get("q") ?? "");
  const [qDebounced, setQDebounced] = useState(q);
  const [items, setItems] = useState<ExperimentDto[]>([]);
  const [total, setTotal] = useState(0);
  const [limit, setLimit] = useState(PAGE);
  const [facets, setFacets] = useState<ExperimentFacetsDto | null>(null);
  const [status, setStatus] = useState<HistoryStatusDto | null>(null);
  const [listErr, setListErr] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [selected, setSelected] = useState<string | null>(param);
  const [detail, setDetail] = useState<ExperimentDetailDto | null>(null);
  const [detailErr, setDetailErr] = useState<string | null>(null);
  const [ops, setOps] = useState<AuditEntryDto[] | null>(null);
  const [tab, setTab] = useState<Tab>("summary");
  const [dialog, setDialog] = useState<"report" | "note" | "rerun" | null>(null);
  const [redeployed, setRedeployed] = useState(false);

  useEffect(() => { const h = setTimeout(() => setQDebounced(q.trim()), 300); return () => clearTimeout(h); }, [q]);
  useEffect(() => { if (param && param !== selected) setSelected(param); }, [param]); // eslint-disable-line react-hooks/exhaustive-deps

  // 只认最后一次请求的回复（筛选改得快、点得快时，慢回来的旧回复不能盖掉新的）
  const listSeq = useRef(0);
  const detailSeq = useRef(0);
  const selectedRef = useRef(selected);
  selectedRef.current = selected;

  const loadList = useCallback(async () => {
    const b = rangeBounds(range);
    const my = ++listSeq.current;
    try {
      const [page, f, st] = await Promise.all([
        api.experiments({ from: b.from?.toISOString(), to: b.to?.toISOString(), flow: flow || undefined, state: state || undefined, who: who || undefined, q: qDebounced || undefined, limit }),
        api.experimentFacets(),
        api.historyStatus().catch(() => null),
      ]);
      if (my !== listSeq.current) return;
      setItems(page.items);
      setTotal(page.total);
      setFacets(f);
      setStatus(st);
      setListErr(null);
    } catch (e) {
      if (my !== listSeq.current) return;
      setListErr(e instanceof Error ? e.message : String(e));
      setItems([]);
      setTotal(0);
      const st = await api.historyStatus().catch(() => null);
      if (my === listSeq.current) setStatus(st);
    } finally {
      if (my === listSeq.current) setLoading(false);
    }
  }, [range, flow, state, who, qDebounced, limit]);

  useEffect(() => { void loadList(); }, [loadList]);

  // 没选的时候选列表里第一条
  useEffect(() => {
    if (!selected && items.length) setSelected(items[0].runId);
  }, [items, selected]);

  const loadDetail = useCallback(async (id: string, quiet = false) => {
    if (!quiet) { setDetail(null); setOps(null); setDetailErr(null); }
    const my = ++detailSeq.current;
    try {
      const [d, o] = await Promise.all([api.experiment(id), api.experimentOperations(id).catch(() => [] as AuditEntryDto[])]);
      // 回来时已经选了别的、或者有更新的请求：不要了
      if (my !== detailSeq.current || selectedRef.current !== id) return;
      setDetail(d);
      setOps(o);
      setDetailErr(null);
    } catch (e) {
      if (!quiet && my === detailSeq.current && selectedRef.current === id) setDetailErr(e instanceof Error ? e.message : String(e));
    }
  }, []);

  useEffect(() => {
    historyHash(selected);
    if (selected) void loadDetail(selected);
  }, [selected, loadDetail]);

  // 正在跑的那次：状态变了刷新列表和详情（最多每 3 s 一次）
  const last = useRef(0);
  const liveKey = liveRun ? `${liveRun.runId}:${liveRun.state}:${liveRun.completedNodes}` : "";
  useEffect(() => {
    if (!liveRun) return;
    const wait = Math.max(0, 3000 - (Date.now() - last.current));
    const h = setTimeout(() => {
      last.current = Date.now();
      void loadList();
      // 用现在选的（不是排这个定时器时选的）
      if (selectedRef.current === liveRun.runId) void loadDetail(liveRun.runId, true);
    }, wait);
    return () => clearTimeout(h);
  }, [liveKey]); // eslint-disable-line react-hooks/exhaustive-deps

  const e = detail?.experiment ?? null;
  const ended = e ? ENDED.includes(e.state) : false;
  const firstText = facets?.first ? `从 ${new Date(facets.first).getFullYear()} 年 ${new Date(facets.first).getMonth() + 1} 月开始` : "";
  const sub = facets ? (facets.total ? `一共 ${facets.total.toLocaleString("zh-CN").replace(/,/g, " ")} 次 · ${firstText}` : "还没有运行记录") : "";
  const store = status ? (status.store === "MySql" ? "存在 MySQL" : "存在本机文件（没配 MySQL）") : null;

  return (
    <main className="page" style={css("flex: 1 1 auto; min-height: 0; position: relative")}>
      <section className="card" style={css("display: flex; align-items: center; gap: 16px; flex: none")}>
        <div style={css("min-width: 0")}>
          <div className="muted" style={css("font-size: 11px")}>{tt("历史实验")}</div>
          <div style={css("font-size: 20px; font-weight: 600")}>{tt("每一次运行")}</div>
        </div>
        <span className="muted" style={css("font-size: 12px; margin-left: 8px")}>{tt(sub)}</span>
        <span style={css("flex: 1")}></span>
        {status && !status.healthy ? (
          <span role="status" style={css("display: inline-flex; align-items: center; gap: 6px; font-size: 12px; color: #BA7517")}
            title={tt(`${status.where} · ${status.lastError ?? ""}`)}>
            <span className="dot blink" style={css("width: 8px; height: 8px; border-radius: 50%; background: #BA7517")}></span>
            {tt(`数据库连不上 · ${status.spooled} 条先记在本机，连上以后补写`)}
          </span>
        ) : null}
        <button type="button" className="btn line" disabled title={tt("还没做")} style={css("opacity: .55")}>
          <span className="ms" aria-hidden="true" style={css("font-size: 18px;")}>{"download"}</span>
          {tt("批量导出")}
        </button>
      </section>
      <div className="row" style={css("flex: 1 1 auto; min-height: 0; align-items: stretch")}>
        <section className="card" style={css("width: 520px; flex: none; display: flex; flex-direction: column; min-height: 0")}>
          <div className="pv" style={css("margin-bottom: 8px")}>
            <span className="ms line" aria-hidden="true" style={css("font-size: 18px; color: var(--muted);")}>{"search"}</span>
            <input value={q} onChange={(ev) => setQ(ev.target.value)} placeholder={tt("搜流程名、运行编号、谁开始的、说明")} aria-label={tt("搜运行记录")} style={css("font-family: inherit; font-weight: 400")} />
          </div>
          <Filters range={range} onRange={(r) => { setRange(r); setLimit(PAGE); }} flow={flow} onFlow={setFlow} state={state} onState={setState} who={who} onWho={setWho}
            facets={facets} count={loading ? tt("在取") : tt(`${total} 次`)} />
          <div style={css("flex: 1; min-height: 0; overflow: auto")}>
            {listErr ? <ErrLine text={listErr} /> : null}
            {!listErr && !loading && items.length === 0 ? (
              <div style={css("padding: 40px 12px; text-align: center; font-size: 12.5px; color: var(--muted)")}>
                {tt(facets?.total ? `${rangeText(range)}没有符合的运行 · 换个时间或条件看看` : "还没有运行记录 · 开始一次流程以后，这里会留下每一次的记录")}
              </div>
            ) : null}
            <RunList items={items} selected={selected} onSelect={(id) => { setSelected(id); setTab("summary"); }} now={now} />
            {items.length < total && limit >= MAX ? (
              <div style={css("padding: 10px; text-align: center; font-size: 12px; color: var(--muted)")}>{tt(`只列出最近的 ${MAX} 次 · 更早的请缩小时间范围或加条件`)}</div>
            ) : null}
            {items.length < total && limit < MAX ? (
              <div style={css("padding: 10px; text-align: center")}>
                <button type="button" className="link" style={css("color: var(--text)")} onClick={() => setLimit((l) => Math.min(MAX, l + PAGE))}>{tt(`再看 ${Math.min(PAGE, total - items.length)} 次`)}</button>
              </div>
            ) : null}
          </div>
          <div style={css("font-size: 11.5px; color: var(--faint); padding-top: 10px; border-top: 1px solid var(--line-soft)")}>
            {tt(`${rangeText(range)} ${total} 次 · 每一次的步骤、读数、变量、报警和操作都留着，不能改，只能补备注。`)}
          </div>
        </section>
        <section className="card" style={css("flex: 1; min-width: 0; display: flex; flex-direction: column; min-height: 0; overflow: auto")}>
          {!selected ? (
            <div style={css("margin: auto; font-size: 12.5px; color: var(--muted)")}>{tt("左边选一次运行")}</div>
          ) : detailErr ? (
            <div style={css("margin: auto; text-align: center")}><ErrLine text={detailErr} /></div>
          ) : !detail ? (
            <div style={css("margin: auto; font-size: 12.5px; color: var(--muted)")}>{tt("在取这次运行的记录")}</div>
          ) : (
            <>
              <Header d={detail} actions={<Actions d={detail} ended={ended} onReport={() => setDialog("report")} onRerun={(r) => { setRedeployed(r); setDialog("rerun"); }} />} />
              <Tabs tab={tab} onTab={setTab} d={detail} ops={ops} />
              {tab === "summary" ? <Summary d={detail} ops={ops} now={now} onTab={setTab} store={store} noteButton={<NoteButton onClick={() => setDialog("note")} />} />
                : tab === "steps" ? <Steps d={detail} />
                : tab === "curves" ? <Curves d={detail} now={now} />
                : tab === "vars" ? <Vars d={detail} />
                : tab === "ops" ? <Ops ops={ops} />
                : <Alarms d={detail} />}
            </>
          )}
        </section>
      </div>
      {dialog === "report" && detail ? <ReportDialog d={detail} ops={ops} onClose={() => { setDialog(null); if (selected) void loadDetail(selected, true); }} /> : null}
      {dialog === "note" && detail ? <NoteDialog d={detail} onClose={() => setDialog(null)} onSaved={() => { setDialog(null); void loadDetail(detail.experiment.runId, true); }} /> : null}
      {dialog === "rerun" && detail ? <RerunDialog d={detail} redeployed={redeployed} onClose={() => setDialog(null)} /> : null}
    </main>
  );
}

function NoteButton({ onClick }: { onClick: () => void }) {
  const me = useMe();
  const why = roleWhy(P.HistoryNote, me);
  return (
    <button type="button" className="link" disabled={!!why} onClick={onClick} {...locked(why)}
      style={{ ...css("color: var(--text); font-size: 12.5px"), ...(why ? css("opacity: .6") : {}) }}>
      <span className="ms" aria-hidden="true" style={css("font-size: 15px;")}>{"edit_note"}</span>
      {tt("补一条备注")}
      <Lock on={!!why} />
    </button>
  );
}

/** 右上角三个按钮：和另一次对比（去数据页）、照这次的参数再跑、导出报告 */
function Actions({ d, ended, onReport, onRerun }: { d: ExperimentDetailDto; ended: boolean; onReport: () => void; onRerun: (redeployed: boolean) => void }) {
  const control = useControl();
  const liveRun = useLive((s) => s.run);
  const [dep, setDep] = useState<DeploymentDto | null | undefined>(undefined);
  useEffect(() => { api.deployment().then(setDep, () => setDep(null)); }, [d.experiment.runId]);
  const e = d.experiment;
  const base = (v: string | null | undefined) => (v ?? "").split("+")[0];
  let rerunWhy: string | null = control.why();
  if (!rerunWhy) {
    if (!ended) rerunWhy = "这次运行还没结束";
    else if (liveRun && !ENDED.includes(liveRun.state)) rerunWhy = `「${liveRun.flowName}」正在跑，同一时间只能跑一个流程`;
    else if (dep === undefined) rerunWhy = "在看现在部署的是哪个项目";
    else if (!dep || !dep.canRun) rerunWhy = "现在没有部署能运行的流程";
    else if (dep.projectId !== e.projectId) rerunWhy = `现在部署的是「${dep.projectName ?? "别的项目"}」，不是这次的项目：先去部署「${e.projectName ?? e.flowName}」`;
  }
  const redeployed = !!dep && base(dep.flowVersion) !== base(e.flowVersion);
  return (
    <>
      <button type="button" className="link" style={css("color: var(--text); font-size: 12.5px")} title={tt("去数据页，和另一次运行的曲线叠在一起看")}
        onClick={() => goData({ compare: [e.runId] })}>
        <span className="ms" aria-hidden="true" style={css("font-size: 15px;")}>{"compare_arrows"}</span>
        {tt("和另一次对比")}
      </button>
      <button type="button" className="btn line" disabled={!!rerunWhy} onClick={() => onRerun(redeployed)} {...locked(rerunWhy)}>
        <span className="ms" aria-hidden="true" style={css("font-size: 18px;")}>{"replay"}</span>
        {tt("照这次的参数再跑")}
        <Lock on={!!rerunWhy} />
      </button>
      <button type="button" className="btn primary" style={{ ...css("background: var(--text)"), ...(ended ? {} : css("opacity: .5")) }} disabled={!ended}
        title={ended ? undefined : tt("这次运行还没结束，结束以后才能导出报告")} onClick={onReport}>
        <span className="ms" aria-hidden="true" style={css("font-size: 18px;")}>{"picture_as_pdf"}</span>
        {tt("导出报告")}
      </button>
    </>
  );
}

function NoteDialog({ d, onClose, onSaved }: { d: ExperimentDetailDto; onClose: () => void; onSaved: () => void }) {
  const [text, setText] = useState("");
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const save = async () => {
    setBusy(true);
    setErr(null);
    try {
      await api.addExperimentNote(d.experiment.runId, text.trim());
      onSaved();
    } catch (x) {
      setErr(x instanceof Error ? x.message : String(x));
      setBusy(false);
    }
  };
  return (
    <Modal label="补一条备注" width={560} onClose={onClose}>
      <Head icon="edit_note" title="补一条备注" sub={tt(`${d.experiment.flowName} · ${d.experiment.runId}`)} onClose={onClose} />
      <div style={css("padding: 14px 24px 0")}>
        <TextArea value={text} onChange={setText} label="备注" autoFocus minHeight={96} placeholder="比如：产物颜色偏黄，第 3 遍时背压有波动" />
        <ErrLine text={err} />
      </div>
      <Note>{tt("运行记录本身不能改，备注只能加、不能删改；会带上你的名字和时间，也记进审计。")}</Note>
      <Foot>
        <button type="button" className="btn line" onClick={onClose}>{tt("不加了")}</button>
        <button type="button" className="btn primary" style={css("background: var(--text)")} disabled={busy || !text.trim()} onClick={() => void save()}>{tt("加上")}</button>
      </Foot>
    </Modal>
  );
}

function RerunDialog({ d, redeployed, onClose }: { d: ExperimentDetailDto; redeployed: boolean; onClose: () => void }) {
  const e = d.experiment;
  const params = Object.entries(e.parameterOverrides);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const start = async () => {
    setBusy(true);
    setErr(null);
    try {
      const run = await api.startRun({ parameterOverrides: params.length ? e.parameterOverrides : undefined, simulation: e.simulation });
      setRun(run);
      go("run");
    } catch (x) {
      setErr(x instanceof Error ? x.message : String(x));
      setBusy(false);
    }
  };
  return (
    <Modal label="照这次的参数再跑" width={560} onClose={onClose}>
      <Head icon="replay" title="照这次的参数再跑" sub={tt(`${e.flowName} · 照 ${e.runId}`)} onClose={onClose}
        warn={redeployed ? tt("这次之后项目重新部署过（Runtime 重启也会重新部署），流程可能改过：参数对不上的，Runtime 会拒绝开始") : null} />
      <div style={css("padding: 10px 24px 0; font-size: 12.5px")}>
        {params.length ? params.map(([k, v]) => (
          <div key={k} style={css("display: flex; gap: 10px; padding: 6px 0; border-bottom: 1px solid var(--line-soft)")}>
            <span className="muted" title={k}>{paramName(k)}</span><span style={css("flex: 1")}></span><span className="mono">{v}</span>
          </div>
        )) : <div className="muted" style={css("padding: 6px 0")}>{tt("这次没有改参数：按流程里写的再跑一次")}</div>}
        <div className="muted" style={css("padding-top: 8px")}>{tt(e.simulation ? "用模拟设备（和这次一样）" : "用真实设备（和这次一样）")}</div>
        <ErrLine text={err} />
      </div>
      <Note>{tt("马上开始，跳到流程运行页。设备会动，确认现场可以开始。")}</Note>
      <Foot>
        <button type="button" className="btn line" onClick={onClose}>{tt("不跑")}</button>
        <button type="button" className="btn primary" disabled={busy} onClick={() => void start()}>
          <span className="ms" aria-hidden="true" style={css("font-size: 18px;")}>{"play_arrow"}</span>
          {tt(busy ? "在开始" : "开始")}
        </button>
      </Foot>
    </Modal>
  );
}

