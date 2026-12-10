import { useCallback, useEffect, useRef, useState } from "react";
import { api } from "../api/rest";
import type { AuditEntryDto, DeploymentDto, ExperimentDetailDto, ExperimentDto, ExperimentFacetsDto, HistoryStatusDto, ResultNameDto } from "../api/types";
import { setRun, useLive } from "../api/live";
import { css } from "../design/css";
import { t as tt } from "../i18n";
import { go, goData, useRouteParam } from "../app/router";
import { ErrLine, Foot, Head, Modal, Note, TextArea, TextBox, stamp } from "../app/dialog";
import { SignDialog } from "../app/sign";
import { FileDrop } from "./doe/ResultFile";
import { P, roleWhy, useMe } from "../app/permissions";
import { Lock, locked, useControl, useNow } from "../app/control";
import { Filters, RunList, rangeBounds, rangeText, type Range } from "./history/List";
import { Alarms, Curves, Header, Ops, Steps, Summary, Tabs, Vars, type Tab } from "./history/Detail";
import { ReportDialog } from "./history/Report";
import { ENDED, paramName, saveBlob } from "./history/model";

/**
 * 历史实验（画板 Helm-History / Helm-ReportExport，架构 4.7）：每一次运行都留着——步骤、读数、变量、报警、操作，不能改，只能补备注、填结果。
 * 左边按天列出，右边看一次的概要 / 步骤 / 曲线 / 变量 / 操作记录 / 报警，导出报告（PDF / Excel）。
 * 画板上 Runtime 还没有的：DOE 第几轮、数据保留到哪年——不显示或灰着写「还没做」。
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
  const [dialog, setDialog] = useState<"report" | "note" | "rerun" | "results" | "batch" | null>(null);
  // 批量导出：勾了哪几次（null = 没在勾）
  const [picked, setPicked] = useState<Set<string> | null>(null);
  const [pickNote, setPickNote] = useState<string | null>(null);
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
        {picked ? (
          <>
            <span style={css("font-size: 12.5px; color: var(--text-2)")}>{tt(`勾了 ${picked.size} 次`)}</span>
            <button type="button" className="link" style={css("font-size: 12.5px; color: var(--text)")}
              onClick={() => {
                const all = [...new Set([...picked, ...items.filter((e) => ENDED.includes(e.state)).map((e) => e.runId)])];
                setPicked(new Set(all.slice(0, 200)));
                setPickNote(all.length > 200 ? `一次最多 200 次，只勾了前 200 次（列出来的还有 ${all.length - 200} 次没勾）` : null);
              }}>{tt("勾上列出来的")}</button>
            {pickNote ? <span style={css("font-size: 12px; color: var(--amber-deep)")}>{tt(pickNote)}</span> : null}
            <button type="button" className="link" style={css("font-size: 12.5px; color: var(--muted)")} onClick={() => setPicked(new Set())}>{tt("清空")}</button>
            <button type="button" className="btn line" onClick={() => { setPicked(null); setPickNote(null); }}>{tt("不导了")}</button>
            <button type="button" className="btn primary" style={css("background: var(--text)")} disabled={!picked.size} onClick={() => setDialog("batch")}>
              <span className="ms" aria-hidden="true" style={css("font-size: 18px;")}>{"download"}</span>{tt(`导出 ${picked.size} 次`)}
            </button>
          </>
        ) : (
          <button type="button" className="btn line" title={tt("在列表上勾几次，导出一个 Excel（一次一行：参数、结果、用时）")} onClick={() => setPicked(new Set())}>
            <span className="ms" aria-hidden="true" style={css("font-size: 18px;")}>{"download"}</span>
            {tt("批量导出")}
          </button>
        )}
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
            <RunList items={items} selected={selected} onSelect={(id) => { setSelected(id); setTab("summary"); }} now={now}
              picked={picked} onPick={(id) => setPicked((s) => {
                const n = new Set(s ?? []);
                if (n.has(id)) { n.delete(id); setPickNote(null); } else if (n.size < 200) n.add(id); else setPickNote("一次最多 200 次");
                return n;
              })} />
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
            {tt(`${rangeText(range)} ${total} 次 · 每一次的步骤、读数、变量、报警和操作都留着，不能改，只能补备注、填结果。`)}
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
              {tab === "summary" ? <Summary d={detail} ops={ops} now={now} onTab={setTab} store={store} noteButton={<NoteButton onClick={() => setDialog("note")} />} resultsButton={<ResultsButton d={detail} onClick={() => setDialog("results")} />}
                signBox={<ReportSigns d={detail} onSigned={(x) => { setDetail(x); void loadList(); if (selected) void loadDetail(selected, true); }} />} />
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
      {dialog === "batch" && picked?.size ? <BatchDialog ids={[...picked]} items={items} onClose={() => setDialog(null)} onDone={() => { setDialog(null); setPicked(null); setPickNote(null); }} /> : null}
      {dialog === "results" && detail ? <ResultsDialog d={detail} onClose={() => setDialog(null)} onSaved={(x) => { setDialog(null); setDetail(x); void loadList(); }} /> : null}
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


function ResultsButton({ d, onClick }: { d: ExperimentDetailDto; onClick: () => void }) {
  const me = useMe();
  const ended = ENDED.includes(d.experiment.state);
  const why = roleWhy(P.HistoryNote, me) ?? (ended ? null : "这次运行还没结束，结束以后再填结果")
    ?? (d.signatures?.length ? "报告已经签了名，结果不能再改（要补充就写备注）" : null);
  const has = (d.experiment.results?.length ?? 0) > 0;
  return (
    <button type="button" className="link" disabled={!!why} onClick={onClick} {...locked(why)}
      style={{ ...css("color: var(--text); font-size: 12.5px"), ...(why ? css("opacity: .6") : {}) }}>
      <span className="ms" aria-hidden="true" style={css("font-size: 15px;")}>{has ? "edit" : "add"}</span>
      {tt(has ? "改结果" : "填结果")}
      <Lock on={!!why} />
    </button>
  );
}

/**
 * 报告签名（画板 Helm-ReportExport 报告底下那两格）：执行（操作员以上）、审核（工艺员以上，不能审核自己签执行的）。
 * 输签名密码，记审计；签了执行以后结果不能再改。
 */
function ReportSigns({ d, onSigned }: { d: ExperimentDetailDto; onSigned: (d: ExperimentDetailDto) => void }) {
  const me = useMe();
  const [signing, setSigning] = useState<"Execute" | "Review" | null>(null);
  const ended = ENDED.includes(d.experiment.state);
  const signs = d.signatures ?? [];
  const exec = signs.find((x) => x.meaning === "Execute");
  const review = signs.find((x) => x.meaning === "Review");
  const base = roleWhy(P.HistorySign, me) ?? (ended ? null : "这次运行还没结束，结束以后再签");
  const whyExec = base;
  const whyReview = base ?? (!exec ? "先要有人签执行，才能审核"
    : me && me.user.role !== "Engineer" && me.user.role !== "Admin" ? "审核签名要工艺员或管理员"
    : me && exec.userId === me.user.id ? "不能审核自己签执行的报告" : null);
  const cell = (label: string, s: typeof exec, why: string | null, meaning: "Execute" | "Review") => (
    <div style={css("flex: 1; min-width: 0; padding-top: 6px; border-top: 1px solid var(--text); font-size: 12.5px")}>
      {s ? (
        <>
          <div><b>{s.name}</b><span className="muted">{" · " + tt(label)}</span></div>
          <div className="mono muted" style={css("font-size: 11.5px")}>{stamp(s.at).slice(0, 16)}</div>
        </>
      ) : (
        <>
          <div className="muted">{tt(`${label} · 还没签`)}</div>
          <button type="button" className="link" disabled={!!why} onClick={() => setSigning(meaning)} {...locked(why)}
            style={{ ...css("color: var(--text); font-size: 12.5px; margin-top: 2px"), ...(why ? css("opacity: .6") : {}) }}>
            <span className="ms" aria-hidden="true" style={css("font-size: 15px;")}>{"draw"}</span>
            {tt(meaning === "Execute" ? "签名（我执行的）" : "签名（我审核过）")}
            <Lock on={!!why} />
          </button>
        </>
      )}
    </div>
  );
  return (
    <>
      <div style={css("font-size: 13px; font-weight: 600; margin: 16px 0 6px")}>
        {tt("报告签名")}{" "}
        <span style={css("font-size: 11.5px; color: var(--muted); font-weight: 400")}>{tt("· 签名密码签，记审计；签了以后结果不能再改，要补充就写备注")}</span>
      </div>
      <div style={css("display: flex; gap: 24px; max-width: 520px")}>
        {cell("执行", exec, whyExec, "Execute")}
        {cell("审核", review, whyReview, "Review")}
      </div>
      {signing ? (
        <SignDialog title={signing === "Execute" ? "在报告上签名 · 执行" : "在报告上签名 · 审核"} reasonLabel={null} withMeaning={false} meaning={signing}
          sub={tt([d.experiment.runId, d.experiment.flowName].join(" · "))}
          action={signing === "Execute" ? "在报告上签名（执行）" : "在报告上签名（审核）"}
          extra={<Note>{tt(signing === "Execute" ? "签了以后这次的结果不能再改；导出的报告上带着你的名字和签名时间。" : "确认这次的记录和结果看过了；导出的报告上带着你的名字和签名时间。")}</Note>}
          confirm="签名" onClose={() => setSigning(null)}
          onSign={async (sig) => { onSigned(await api.signExperiment(d.experiment.runId, sig)); }} />
      ) : null}
    </>
  );
}

const COMMON_RESULTS: ResultNameDto[] = [
  { name: "收率", unit: "%", times: 0 }, { name: "选择性", unit: "%", times: 0 }, { name: "纯度", unit: "%", times: 0 }, { name: "转化率", unit: "%", times: 0 },
];

type ResRow = { name: string; value: string; unit: string; source: string | null };

/** 填这一次的结果（收率、纯度……）：手填，或者把 HPLC 导出的 CSV 拖进来；整组存，可以再改。 */
function ResultsDialog({ d, onClose, onSaved }: { d: ExperimentDetailDto; onClose: () => void; onSaved: (d: ExperimentDetailDto) => void }) {
  const e = d.experiment;
  const [rows, setRows] = useState<ResRow[]>(() => (e.results ?? []).map((r) => ({ name: r.name, value: String(r.value), unit: r.unit ?? "", source: r.source })));
  const [names, setNames] = useState<ResultNameDto[]>([]);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  useEffect(() => { api.experimentResultNames(e.flowName).then(setNames, () => {}); }, [e.flowName]);
  const offer = [...names, ...COMMON_RESULTS].filter((n, i, all) => all.findIndex((x) => x.name === n.name) === i && !rows.some((r) => r.name.trim() === n.name)).slice(0, 8);
  const set = (i: number, q: Partial<ResRow>) => setRows((rs) => rs.map((r, k) => (k === i ? { ...r, ...q } : r)));
  // 只认普通的小数（「82,3」当 82.3；0x1A 这种不算）
  const num = (s: string) => {
    const t = s.trim().replace(/^([-+]?\d+),(\d+)$/, "$1.$2");
    return /^[-+]?(\d+\.?\d*|\.\d+)(e[-+]?\d+)?$/i.test(t) ? Number(t) : NaN;
  };
  const bad = rows.some((r) => !r.name.trim() || (r.value.trim() !== "" && !Number.isFinite(num(r.value))))
    || new Set(rows.map((r) => r.name.trim().toLowerCase())).size !== rows.length;
  const save = async () => {
    setBusy(true);
    setErr(null);
    try {
      onSaved(await api.saveExperimentResults(e.runId, rows.filter((r) => r.value.trim() !== "").map((r) => ({
        name: r.name.trim(), value: num(r.value), unit: r.unit.trim() || null, source: r.source,
      }))));
    } catch (x) {
      setErr(x instanceof Error ? x.message : String(x));
      setBusy(false);
    }
  };
  const targets = rows.filter((r) => r.name.trim()).map((r) => ({ name: r.name.trim(), unit: r.unit.trim() || null }));
  return (
    <Modal label="填结果" width={620} onClose={onClose}>
      <Head icon="science" title="这一次的结果" sub={tt(`${e.flowName} · ${e.runId}`)} onClose={onClose} />
      <div style={css("padding: 14px 24px 0")}>
        <FileDrop targets={targets} disabledWhy={targets.length ? null : "先在下面加上要填哪几项（比如收率、纯度）"}
          read={(name, b64) => api.readExperimentFile(e.runId, name, b64, targets.map((t) => t.name))}
          onFill={(vals, from) => setRows((rs) => rs.map((r) => (r.name.trim() in vals ? { ...r, value: vals[r.name.trim()] == null ? "" : String(vals[r.name.trim()]), source: vals[r.name.trim()] == null ? null : from[r.name.trim()] ?? r.source } : r)))} />
        <div style={css("margin-top: 12px")}>
          {rows.map((r, i) => {
            const v = num(r.value);
            const pctBad = r.unit.trim() === "%" && Number.isFinite(v) && (v > 100 || v < 0);
            return (
              <div key={i} style={css("display: grid; grid-template-columns: 1fr 120px 70px 28px; gap: 8px; align-items: center; padding: 4px 0")}>
                <TextBox value={r.name} onChange={(x) => set(i, { name: x })} label="名字" placeholder="比如：收率" height={34} bad={!r.name.trim()} />
                <TextBox value={r.value} onChange={(x) => set(i, { value: x, source: null })} label={`${r.name || "结果"}的数`} mono height={34} bad={(r.value.trim() !== "" && !Number.isFinite(v)) || pctBad} />
                <TextBox value={r.unit} onChange={(x) => set(i, { unit: x })} label="单位" placeholder="%" height={34} />
                <button type="button" className="link" aria-label={tt("去掉这一项")} style={css("color: var(--muted)")} onClick={() => setRows((rs) => rs.filter((_, k) => k !== i))}>
                  <span className="ms" aria-hidden="true" style={css("font-size: 18px")}>{"close"}</span>
                </button>
                {r.source || pctBad ? (
                  <div style={{ ...css("grid-column: 1 / -1; font-size: 11.5px; margin-top: -2px"), color: pctBad ? "var(--red)" : "var(--muted)" }}>
                    {pctBad ? tt("% 的数不能超过 100、不能小于 0，是不是多打了一位？") : tt(r.source!)}
                  </div>
                ) : null}
              </div>
            );
          })}
          {!rows.length ? <div className="muted" style={css("font-size: 12.5px; padding: 6px 0")}>{tt("还没有结果。点下面的名字加一项，或者自己写。")}</div> : null}
          <div style={css("display: flex; flex-wrap: wrap; gap: 6px; margin-top: 8px")}>
            {offer.map((n) => (
              <button key={n.name} type="button" onClick={() => setRows((rs) => [...rs, { name: n.name, value: "", unit: n.unit ?? "", source: null }])}
                style={css("height: 28px; padding: 0 10px; border-radius: 99px; font-size: 12px; box-shadow: inset 0 0 0 1px var(--edge)")}>
                {`+ ${n.name}${n.unit ? ` (${n.unit})` : ""}`}
              </button>
            ))}
            <button type="button" disabled={rows.length >= 20} onClick={() => setRows((rs) => [...rs, { name: "", value: "", unit: "", source: null }])}
              style={css("height: 28px; padding: 0 10px; border-radius: 99px; font-size: 12px; box-shadow: inset 0 0 0 1px var(--edge)")}>{tt("+ 别的")}</button>
          </div>
        </div>
        <ErrLine text={err} />
      </div>
      <Note>{tt("结果存在这一次的运行记录上，可以再改（改了记进审计）；导出报告里会带上。数空着的那一项不存。")}</Note>
      <Foot>
        <button type="button" className="btn line" onClick={onClose}>{tt("不改了")}</button>
        <button type="button" className="btn primary" style={css("background: var(--text)")} disabled={busy || bad} onClick={() => void save()}>{tt("存好")}</button>
      </Foot>
    </Modal>
  );
}

/** 批量导出（画板 Helm-ReportExport「一次导出几次」）：勾的几次一次一行，一个 Excel；带校验码、记审计。 */
function BatchDialog({ ids, items, onClose, onDone }: { ids: string[]; items: ExperimentDto[]; onClose: () => void; onDone: () => void }) {
  const [watermark, setWatermark] = useState("");
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const [fp, setFp] = useState<string | null>(null);
  const known = items.filter((e) => ids.includes(e.runId));
  const hidden = ids.length - known.length;
  const flows = [...new Set(known.map((e) => e.flowName))];
  const go = async () => {
    setBusy(true);
    setErr(null);
    try {
      const r = await api.batchReport(ids, watermark.trim() || null);
      const d = new Date();
      const p = (n: number) => String(n).padStart(2, "0");
      saveBlob(r.blob, `实验汇总-${ids.length}次-${d.getFullYear()}${p(d.getMonth() + 1)}${p(d.getDate())}-${p(d.getHours())}${p(d.getMinutes())}.xlsx`);
      setFp(r.fingerprint);
    } catch (x) {
      setErr(x instanceof Error ? x.message : String(x));
    } finally {
      setBusy(false);
    }
  };
  return (
    <Modal label="批量导出" width={560} onClose={fp ? onDone : onClose}>
      <Head icon="download" title={`导出 ${ids.length} 次`} onClose={fp ? onDone : onClose}
        sub={tt([flows.length ? flows.slice(0, 3).join("、") + (flows.length > 3 ? ` 等 ${flows.length} 个流程` : "") : "", hidden > 0 ? `另外 ${hidden} 次是之前勾的、现在不在列表里（换了筛选），也会导出` : ""].filter(Boolean).join(" · "))} />
      <div style={css("padding: 14px 24px 0; font-size: 12.5px; line-height: 1.7; color: var(--text-2)")}>
        <div>{tt("一个 Excel：「汇总」页一次一行——开始结束、用时、结果、做了几步、谁开始的，每个参数一列（那次实际用的值），填过的收率、纯度这些一列一个。「说明」页写导出人、时间和校验码。")}</div>
        <div className="muted" style={css("margin-top: 4px")}>{tt("每一次的步骤、曲线、报警要看单次报告（右边「导出报告」）。")}</div>
        <div style={css("margin-top: 12px")}>
          <TextBox value={watermark} onChange={setWatermark} label="水印" placeholder="水印（可以不写），比如：内部资料" height={34} />
        </div>
        {fp ? (
          <div style={css("display: flex; gap: 6px; margin-top: 10px; color: var(--green)")}>
            <span className="ms" aria-hidden="true" style={css("font-size: 16px; margin-top: 2px")}>{"check_circle"}</span>
            {tt(`导出了 · 校验码 ${fp ?? ""}（记在审计里）`)}
          </div>
        ) : null}
        <ErrLine text={err} />
      </div>
      <Note>{tt("导出这件事连同校验码记进审计。一次最多 200 次；还没结束的勾不了。")}</Note>
      <Foot>
        <button type="button" className="btn line" onClick={fp ? onDone : onClose}>{tt(fp ? "好了" : "不导了")}</button>
        {!fp ? (
          <button type="button" className="btn primary" style={css("background: var(--text)")} disabled={busy} onClick={() => void go()}>
            <span className="ms" aria-hidden="true" style={css("font-size: 18px;")}>{"download"}</span>{tt(busy ? "在导出…" : "导出 Excel")}
          </button>
        ) : null}
      </Foot>
    </Modal>
  );
}
