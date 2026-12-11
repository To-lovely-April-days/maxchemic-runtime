import { useCallback, useEffect, useMemo, useState } from "react";
import { api } from "../../api/rest";
import type { DoeDto, DoeSummaryDto } from "../../api/types";
import { when, whenAt } from "../../app/format";
import { useControl } from "../../app/control";
import { P } from "../../app/permissions";
import { goDoe, goFlow } from "../../app/router";
import { css } from "../../design/css";
import { t as tt } from "../../i18n";
import { bestOf, fmt, madeOf, rangeText, ResultChart, statusLook } from "./ui";

/** 我的 DOE（#/doe，画板 Helm-DoeList）：在跑的和等人处理的排在前面；右边是选中那个的概要。 */

type Tab = "all" | "running" | "waiting" | "done" | "draft";
const RANK: Record<string, number> = { Running: 0, Paused: 1, Stopped: 3, Done: 4, Draft: 5 };

function tabOf(d: DoeSummaryDto): Tab {
  if (d.status === "Draft") return "draft";
  if (d.status === "Done" && !d.awaitCount) return "done";
  if (d.status === "Running" && !d.awaitCount) return "running";
  return d.status === "Stopped" && !d.awaitCount ? "done" : "waiting";
}

export function DoeList() {
  const control = useControl();
  const whyEdit = control.whyFor(P.DoeEdit);
  const [list, setList] = useState<DoeSummaryDto[] | null>(null);
  const [err, setErr] = useState<string | null>(null);
  const [tab, setTab] = useState<Tab>("all");
  const [q, setQ] = useState("");
  const [sel, setSel] = useState<string | null>(null);
  const [detail, setDetail] = useState<DoeDto | null>(null);

  const load = useCallback(() => { api.doeList().then((x) => { setList(x); setErr(null); }, (e: Error) => setErr(e.message)); }, []);
  useEffect(() => { load(); const t = setInterval(load, 3000); return () => clearInterval(t); }, [load]);

  const sorted = useMemo(() => (list ?? []).slice().sort((a, b) => {
    const ra = (RANK[a.status] ?? 9) - (a.awaitCount ? 1.5 : 0), rb = (RANK[b.status] ?? 9) - (b.awaitCount ? 1.5 : 0);
    return ra !== rb ? ra - rb : (b.startedAt ?? b.createdAt).localeCompare(a.startedAt ?? a.createdAt);
  }), [list]);
  const shown = sorted.filter((d) => (tab === "all" || tabOf(d) === tab) && (!q.trim() || d.name.includes(q.trim()) || d.projectName.includes(q.trim())));
  const count = (t: Tab) => sorted.filter((d) => tabOf(d) === t).length;
  const cur = sorted.find((d) => d.id === sel) ?? shown[0] ?? null;
  useEffect(() => {
    if (!cur) { setDetail(null); return; }
    api.doe(cur.id).then(setDetail, () => setDetail(null));
  }, [cur?.id, cur?.doneCount, cur?.status]); // eslint-disable-line react-hooks/exhaustive-deps

  const running = sorted.filter((d) => d.status === "Running").length;
  const waiting = count("waiting");
  const cols = "minmax(0, 1.5fr) minmax(0, 1.3fr) 130px 120px 60px 130px";

  return (
    <main className="page" style={css("flex: 1 1 auto; min-height: 0; position: relative")}>
      <section className="card" style={css("display: flex; align-items: center; gap: 16px; flex: none")}>
        <div>
          <div className="muted" style={css("font-size: 11px")}>{"DOE"}</div>
          <div style={css("font-size: 20px; font-weight: 700")}>{tt("我的 DOE")}</div>
        </div>
        <span className="muted" style={css("font-size: 12px")}>{tt(list ? `${list.length} 个 · ${running} 个在跑 · ${waiting} 个等人处理` : "")}</span>
        <span style={css("flex: 1")}></span>
        <button type="button" className="btn primary" style={css(whyEdit ? "background: var(--text); opacity: .45" : "background: var(--text)")} disabled={!!whyEdit}
          title={whyEdit ? tt(whyEdit) : undefined} onClick={() => goDoe("new")}>
          <span className="ms" aria-hidden="true" style={css("font-size: 18px;")}>{whyEdit ? "lock" : "add"}</span>{tt("新建 DOE")}
        </button>
      </section>
      <div className="row" style={css("flex: 1 1 auto; min-height: 0; align-items: stretch")}>
        <section className="card" style={css("flex: 1; min-width: 0; display: flex; flex-direction: column; min-height: 0")}>
          <div style={css("display: flex; align-items: center; gap: 12px; margin-bottom: 10px")}>
            <div className="seg" style={css("font-size: 12px")}>
              {([["all", "全部", list?.length ?? 0], ["running", "进行中", count("running")], ["waiting", "等人", waiting], ["done", "做完了", count("done")], ["draft", "草稿", count("draft")]] as const).map(([id, label, n]) => (
                <button key={id} type="button" className={tab === id ? "on" : ""} style={css(tab === id ? "background: var(--text); color: #fff; box-shadow: none" : "")} onClick={() => setTab(id)}>
                  {tt(label)} {n}
                </button>
              ))}
            </div>
            <span style={css("flex: 1")}></span>
            <div className="pv" style={css("width: 240px")}>
              <span className="ms line" aria-hidden="true" style={css("font-size: 18px; color: var(--muted);")}>{"search"}</span>
              <input placeholder={tt("搜名字或流程")} aria-label={tt("搜 DOE")} value={q} onChange={(e) => setQ(e.target.value)} />
            </div>
          </div>
          <div style={{ ...css("display: grid; gap: 12px; padding: 0 12px 8px; font-size: 12px; color: var(--muted); border-bottom: 1px solid var(--line)"), gridTemplateColumns: cols }}>
            <span>{tt("名字 · 用哪个流程")}</span><span>{tt("现在")}</span><span>{tt("做了几次")}</span><span>{tt("最好")}</span><span>{tt("变量")}</span><span>{tt("谁 · 什么时候")}</span>
          </div>
          <div style={css("flex: 1; min-height: 0; overflow: auto")}>
            {!list ? <div className="muted" style={css("padding: 20px 12px")}>{err ? tt("读不到 DOE：") + err : tt("在读…")}</div> : null}
            {list && !shown.length ? (
              <div className="muted" style={css("padding: 24px 12px; font-size: 13px")}>{tt(list.length ? "没有对得上的" : "还没有 DOE。点「新建 DOE」，从一个流程里挑几个数，让 Runtime 一次一次地试。")}</div>
            ) : null}
            {shown.map((d) => {
              const look = statusLook(d);
              const on = cur?.id === d.id;
              const pct = d.maxTrials ? Math.min(100, (d.doneCount / d.maxTrials) * 100) : 0;
              return (
                <button key={d.id} type="button" onClick={() => setSel(d.id)} onDoubleClick={() => goDoe(d.id)}
                  style={{ ...css("display: grid; gap: 12px; align-items: center; padding: 11px 12px; border-radius: 10px; width: 100%; text-align: left; border-bottom: 1px solid var(--line-soft)"), gridTemplateColumns: cols, background: on ? "#F2F3F6" : undefined }}>
                  <div style={css("min-width: 0")}>
                    <div style={css("font-weight: 600; font-size: 13px; white-space: nowrap; overflow: hidden; text-overflow: ellipsis")}>{d.name}</div>
                    <div style={css("font-size: 11.5px; color: var(--muted); display: flex; align-items: center; gap: 4px")}>
                      <span className="ms line" aria-hidden="true" style={css("font-size: 13px;")}>{"schema"}</span>{d.projectName}
                    </div>
                  </div>
                  <span style={{ ...css("font-size: 12.5px; display: flex; align-items: center; gap: 6px; min-width: 0"), color: look.color }}>
                    {d.status === "Done" && !d.awaitCount ? <span className="ms" aria-hidden="true" style={css("font-size: 15px;")}>{"check_circle"}</span>
                      : <span className={d.status === "Running" ? "dot pulse" : "dot"} style={{ ...css("width: 7px; height: 7px; border-radius: 50%; flex: none"), background: look.dot }}></span>}
                    <span style={css("white-space: nowrap; overflow: hidden; text-overflow: ellipsis")}>{tt(look.text)}</span>
                  </span>
                  <span style={css("display: flex; align-items: center; gap: 8px")}>
                    <span className="mono" style={css("font-size: 12.5px")}>{`${d.doneCount} / ${d.maxTrials}`}</span>
                    <span style={css("flex: 1; height: 4px; border-radius: 2px; background: #EEF0F3; position: relative")}>
                      <span style={{ ...css("position: absolute; left: 0; top: 0; bottom: 0; border-radius: 2px; background: #16181D"), width: `${pct}%` }}></span>
                    </span>
                  </span>
                  <span>
                    <span className="mono" style={css("font-size: 13px; font-weight: 600")}>{d.best != null ? `${fmt(d.best, 1)}${d.objectiveUnit ? " " + d.objectiveUnit : ""}` : "—"}</span>
                    <span style={css("display: block; font-size: 11px; color: var(--muted)")}>{tt(d.bestNo != null ? `第 ${d.bestNo} 次` : d.direction === "min" ? "越小越好" : "越大越好")}</span>
                  </span>
                  <span style={css("font-size: 12.5px")}>{tt(`${d.variableCount} 个`)}</span>
                  <span style={css("font-size: 12px")}>
                    {d.createdBy}
                    <span style={css("display: block; font-size: 11px; color: var(--muted)")}>{tt(d.startedAt ? `${whenAt(d.startedAt)} 开始` : `${when(d.createdAt)} 建`)}</span>
                  </span>
                </button>
              );
            })}
          </div>
          <div style={css("font-size: 11.5px; color: var(--faint); padding-top: 10px; border-top: 1px solid var(--line-soft)")}>{tt("在跑的和等人处理的（等填结果、暂停了）排在前面，做完的和草稿在后面。双击打开。")}</div>
        </section>
        <section className="card" style={css("width: 400px; flex: none; display: flex; flex-direction: column; min-height: 0; overflow: auto")}>
          {detail ? <Side d={detail} whyEdit={whyEdit} /> : <div className="muted" style={css("padding: 20px 0")}>{tt(list?.length ? "点左边一行看概要" : "还没有 DOE")}</div>}
        </section>
      </div>
    </main>
  );
}

function Side({ d, whyEdit }: { d: DoeDto; whyEdit: string | null }) {
  const best = bestOf(d);
  const done = madeOf(d);
  const running = d.trials.find((t) => t.status === "Running" || t.status === "Starting");
  return (
    <>
      <div className="muted" style={css("font-size: 11.5px; display: flex; align-items: center; gap: 4px")}>
        <button type="button" className="link" style={css("color: var(--muted)")} onClick={() => goFlow(d.projectId)}>{d.projectName}</button>
        {d.parentId ? <span>{tt(" · 接着上一轮做")}</span> : null}
      </div>
      <div style={css("font-size: 17px; font-weight: 600; margin-top: 2px")}>{d.name}</div>
      <div style={{ ...css("font-size: 12px; margin-top: 2px"), color: statusLook({ status: d.status, held: d.held, runningNo: running?.no ?? null, awaitCount: d.trials.filter((t) => t.status === "AwaitResult").length }).color }}>
        {tt(`${statusLook({ status: d.status, held: d.held, runningNo: running?.no ?? null, awaitCount: d.trials.filter((t) => t.status === "AwaitResult").length }).text} · 做了 ${done} / ${d.maxTrials} 次`)}
      </div>
      <div style={css("font-size: 12.5px; font-weight: 600; margin: 14px 0 6px")}>{tt(`${d.objective.name} · 每一次`)}</div>
      <ResultChart d={d} height={150} />
      <div style={css("font-size: 12.5px; font-weight: 600; margin: 14px 0 2px")}>{tt("变量和范围")}</div>
      {d.variables.map((v) => (
        <div key={v.key} style={css("display: flex; align-items: baseline; gap: 10px; padding: 6px 0; border-bottom: 1px solid var(--line-soft); font-size: 12.5px")}>
          <span style={css("color: var(--muted)")}>{v.label}</span>
          <span style={css("flex: 1")}></span>
          <span className="mono" style={css("font-weight: 500")}>{`${rangeText(v)}${v.unit ? " " + v.unit : ""}`}</span>
        </div>
      ))}
      <div style={css("font-size: 12.5px; font-weight: 600; margin: 14px 0 2px")}>{tt("现在最好")}</div>
      {best ? (
        <div style={css("font-size: 12.5px")}>
          <b>{tt(`第 ${best.no} 次`)}</b>
          <div className="mono" style={css("color: var(--text-2)")}>
            {`${fmt(best.result, 1)}${d.objective.unit ? " " + d.objective.unit : ""} · ${d.variables.map((v) => fmt(best.params[v.key], v.decimals)).join(" · ")}`}
          </div>
        </div>
      ) : <div className="muted" style={css("font-size: 12.5px")}>{tt("还没有结果")}</div>}
      <span style={css("flex: 1")}></span>
      <div style={css("display: flex; gap: 10px; padding-top: 12px; margin-top: 12px; border-top: 1px solid var(--line-soft)")}>
        <button type="button" className="btn line" disabled={!!whyEdit} title={whyEdit ? tt(whyEdit) : tt("用同样的流程、变量和设置再建一个草稿")} onClick={() => goDoe("new", { from: d.id })}>
          <span className="ms" aria-hidden="true" style={css("font-size: 17px;")}>{"content_copy"}</span>{tt("照这个再建一个")}
        </button>
        <span style={css("flex: 1")}></span>
        <button type="button" className="btn primary" style={css("background: var(--text)")} onClick={() => goDoe(d.id)}>
          {tt("打开")}<span className="ms" aria-hidden="true" style={css("font-size: 17px;")}>{"arrow_forward"}</span>
        </button>
      </div>
    </>
  );
}
