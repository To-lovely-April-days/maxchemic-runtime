import { useEffect, useMemo, useState } from "react";
import { api } from "../api/rest";
import type { DiffStepDto, FlowDiffDto, ProjectReviewDto } from "../api/types";
import { whenAt } from "../app/format";
import { goFlow, goFlowDiff, hashQuery, useRouteParam } from "../app/router";
import { css } from "../design/css";
import { t as tt } from "../i18n";
import { ChangeIcon } from "./designer/Review";

/**
 * 流程版本对比（#/flowdiff/<项目 ID>?left=v7&right=draft，画板 Helm-FlowDiff）：左边旧的、右边新的，一步一步对；
 * 右边是自动比出来的改动和起草人写的为什么，点一处跳到那一步。
 */
type Row = { left: DiffStepDto | null; right: DiffStepDto | null; mark: DiffStepDto["mark"] };

function rowsOf(d: FlowDiffDto): Row[] {
  const rows: Row[] = [];
  const inRight = new Set(d.rightSteps.map((s) => s.nodeId));
  const leftById = new Map(d.leftSteps.map((s) => [s.nodeId, s]));
  let li = 0;
  const flushRemoved = (until: number) => {
    while (li < until) {
      const l = d.leftSteps[li++];
      if (!inRight.has(l.nodeId)) rows.push({ left: l, right: null, mark: "removed" });
    }
  };
  for (const r of d.rightSteps) {
    const l = leftById.get(r.nodeId) ?? null;
    if (l) flushRemoved(d.leftSteps.indexOf(l) + 1);
    rows.push({ left: l, right: r, mark: r.mark });
  }
  flushRemoved(d.leftSteps.length);
  return rows;
}

const MARK_BG: Record<string, string> = { added: "#EAF6EF", removed: "#FDECEC", changed: "#FFF6E5" };

function Cell({ s, mark, side }: { s: DiffStepDto | null; mark: Row["mark"]; side: "l" | "r" }) {
  if (!s) return <div style={css("height: 40px; border-radius: 10px; box-shadow: inset 0 0 0 1px dashed var(--line); background: repeating-linear-gradient(45deg, transparent, transparent 6px, #F7F8FA 6px, #F7F8FA 12px)")}></div>;
  const bg = mark && !(side === "l" && mark === "added") && !(side === "r" && mark === "removed") ? MARK_BG[mark] : undefined;
  return (
    <div style={{ ...css("display: flex; align-items: center; gap: 10px; height: 40px; padding: 0 12px; border-radius: 10px; font-size: 13px; min-width: 0"), background: bg, paddingLeft: 12 + s.depth * 18 }}>
      <span className="mono" style={css("width: 24px; font-size: 11.5px; color: var(--muted); flex: none")}>{s.step}</span>
      <span style={css("flex: 1; min-width: 0; white-space: nowrap; overflow: hidden; text-overflow: ellipsis")}>{s.text}</span>
    </div>
  );
}

export function FlowDiff() {
  const id = useRouteParam() ?? "";
  const q = hashQuery();
  const left = q.get("left");
  const right = q.get("right");
  const [d, setD] = useState<FlowDiffDto | null>(null);
  const [r, setR] = useState<ProjectReviewDto | null>(null);
  const [err, setErr] = useState<string | null>(null);
  const [onlyChanged, setOnlyChanged] = useState(false);
  const [hot, setHot] = useState<string | null>(null);

  useEffect(() => {
    setD(null);
    setErr(null);
    api.flowDiff(id, left, right).then(setD, (e: Error) => setErr(e.message));
    api.projectReview(id).then(setR, () => setR(null));
  }, [id, left, right]);

  const rows = useMemo(() => (d ? rowsOf(d) : []), [d]);
  const shown = onlyChanged ? rows.filter((x) => x.mark) : rows;
  const same = rows.filter((x) => !x.mark).length;
  const label = (w: string) => w === "draft" ? "草稿" : w === "pending" ? `v${r?.review?.version ?? ""} · 提交审核的那份` : w;
  const describe = (w: string) => {
    if (w === "draft") return "草稿 · 项目文件里现在的样子";
    if (w === "pending" && r?.review) return `等${r.review.reviewer ?? "人"}审核 · ${r.review.submittedBy} 提交`;
    const v = r?.versions.find((x) => `v${x.version}` === w);
    const latest = r?.versions[r.versions.length - 1];
    return v ? `${latest?.version === v.version ? "最新发布 · " : ""}${whenAt(v.publishedAt)} 发布 · ${v.draftedBy} 起草、${v.approvedBy} 批准` : "";
  };
  const options = [...(r?.versions.map((v) => `v${v.version}`) ?? []), ...(r?.review?.status === "Pending" ? ["pending"] : []), "draft"];
  const pick = (side: "l" | "r", v: string) => goFlowDiff(id, side === "l" ? v : d?.left || undefined, side === "r" ? v : d?.right || undefined);

  return (
    <main className="page" style={css("flex: 1 1 auto; min-height: 0")}>
      <section className="card" style={css("display: flex; align-items: center; gap: 16px; flex: none")}>
        <button type="button" className="round line" title={tt("回到流程设计")} aria-label={tt("返回")} onClick={() => goFlow(id)}>
          <span className="ms" aria-hidden="true" style={css("font-size: 20px;")}>{"arrow_back"}</span>
        </button>
        <div style={css("min-width: 0")}>
          <div className="muted" style={css("font-size: 11px")}>{tt(`流程设计 / ${id} / 版本`)}</div>
          <div style={css("font-size: 20px; font-weight: 700")}>{d ? tt(`${d.left ? label(d.left) : "空的"} 和 ${label(d.right)} 对比`) : tt("版本对比")}</div>
        </div>
        <span className="muted" style={css("font-size: 12px")}>{tt("左边旧的，右边新的")}</span>
        <span style={css("flex: 1")}></span>
        <div className="seg" style={css("font-size: 12px")}>
          <button type="button" className={onlyChanged ? "on" : ""} style={css(onlyChanged ? "background: var(--text); color: #fff; box-shadow: none" : "")} onClick={() => setOnlyChanged(true)}>{tt("只看改了的")}</button>
          <button type="button" className={!onlyChanged ? "on" : ""} style={css(!onlyChanged ? "background: var(--text); color: #fff; box-shadow: none" : "")} onClick={() => setOnlyChanged(false)}>{tt("全部步骤")}</button>
        </div>
        {d ? (
          <>
            <select value={d.left} onChange={(e) => pick("l", e.target.value)} aria-label={tt("左边")} style={css("height: 34px; border-radius: 10px; border: 1px solid var(--edge); background: #fff; padding: 0 8px")}>
              {!d.left ? <option value="">{tt("空的")}</option> : null}
              {options.map((o) => <option key={o} value={o}>{tt(label(o))}</option>)}
            </select>
            <span className="muted" style={css("font-size: 12px")}>{tt("和")}</span>
            <select value={d.right} onChange={(e) => pick("r", e.target.value)} aria-label={tt("右边")} style={css("height: 34px; border-radius: 10px; border: 1px solid var(--edge); background: #fff; padding: 0 8px")}>
              {options.map((o) => <option key={o} value={o}>{tt(label(o))}</option>)}
            </select>
          </>
        ) : null}
      </section>
      <div className="row" style={css("flex: 1 1 auto; min-height: 0; align-items: stretch")}>
        <section className="card" style={css("flex: 1; min-width: 0; display: flex; flex-direction: column; min-height: 0")}>
          {!d ? <div className="muted" style={css("padding: 20px 0")}>{err ? tt("比不了：") + err : tt("在比…")}</div> : (
            <>
              <div style={css("display: grid; grid-template-columns: 1fr 24px 1fr; gap: 8px; padding-bottom: 10px; border-bottom: 1px solid var(--line); margin-bottom: 6px")}>
                <div><span style={css("font-size: 15px; font-weight: 600")}>{d.left ? tt(label(d.left)) : tt("（还没有发布过）")}</span><span className="muted" style={css("font-size: 12px")}>{d.left ? ` · ${tt(describe(d.left))}` : ""}</span></div>
                <span></span>
                <div><span style={css("font-size: 15px; font-weight: 600")}>{tt(label(d.right))}</span><span className="muted" style={css("font-size: 12px")}>{` · ${tt(describe(d.right))}`}</span></div>
              </div>
              <div style={css("flex: 1; min-height: 0; overflow: auto")}>
                {shown.map((x, i) => {
                  const nid = (x.right ?? x.left)!.nodeId;
                  const isHot = hot != null && d.changes.some((c) => c.id === hot && c.nodeId === nid);
                  return (
                    <div key={nid + i} id={"diff-" + nid} style={{ ...css("display: grid; grid-template-columns: 1fr 24px 1fr; gap: 8px; align-items: center; padding: 2px 0; border-radius: 12px"), ...(isHot ? css("box-shadow: 0 0 0 2px var(--text)") : {}) }}>
                      <Cell s={x.left} mark={x.mark} side="l" />
                      <span className="ms" aria-hidden="true" style={{ ...css("font-size: 16px; text-align: center"), color: x.mark === "added" ? "#087A45" : x.mark === "removed" ? "#C42626" : x.mark ? "#BA7517" : "transparent" }}>
                        {x.mark === "added" ? "add" : x.mark === "removed" ? "remove" : "arrow_forward"}
                      </span>
                      <Cell s={x.right} mark={x.mark} side="r" />
                    </div>
                  );
                })}
                {!shown.length ? <div className="muted" style={css("padding: 20px 0")}>{tt(onlyChanged ? "步骤没有改" : "没有步骤")}</div> : null}
              </div>
            </>
          )}
        </section>
        <section className="card" style={css("width: 380px; flex: none; display: flex; flex-direction: column; min-height: 0")}>
          <div style={css("display: flex; align-items: baseline; gap: 8px")}>
            <span style={css("font-size: 15px; font-weight: 600")}>{tt(`改了 ${d?.changes.length ?? 0} 处`)}</span>
            <span className="muted" style={css("font-size: 12px")}>{tt("自动比出来的 · 点一处跳到那一步")}</span>
          </div>
          <div style={css("flex: 1; min-height: 0; overflow: auto; margin-top: 8px")}>
            {d?.changes.map((c) => (
              <button key={c.id} type="button" onClick={() => { setHot(c.id); if (c.nodeId) document.getElementById("diff-" + c.nodeId)?.scrollIntoView({ block: "center", behavior: "smooth" }); }}
                style={css(hot === c.id ? "display: flex; gap: 10px; width: 100%; text-align: left; padding: 10px; border-radius: 10px; background: var(--well)" : "display: flex; gap: 10px; width: 100%; text-align: left; padding: 10px; border-radius: 10px")}>
                <ChangeIcon kind={c.kind} />
                <span style={css("min-width: 0")}>
                  <span style={css("display: block; font-size: 13px; font-weight: 600")}>{c.text}</span>
                  {c.reason ? <span style={css("display: block; font-size: 12px; color: var(--muted)")}>{c.reason}</span> : null}
                  {c.verdict === "change" ? <span style={css("display: block; font-size: 12px; color: #C42626")}>{tt(`要改${c.comment ? "：" + c.comment : ""}`)}</span> : null}
                </span>
              </button>
            ))}
            {d && !d.changes.length ? <div className="muted" style={css("font-size: 12.5px; padding: 8px 0")}>{tt("两边一样")}</div> : null}
          </div>
          {d ? (
            <div style={css("padding-top: 10px; border-top: 1px solid var(--line-soft); font-size: 12.5px")}>
              <div style={css("display: flex; justify-content: space-between; padding: 4px 0")}><span className="muted">{tt("没变的")}</span><span>{tt(`${same} 步一样`)}</span></div>
            </div>
          ) : null}
          <div style={css("display: flex; gap: 10px; margin-top: 12px")}>
            <button type="button" className="btn line" disabled title={tt("还没做")} style={css("opacity: .45")}>
              <span className="ms" aria-hidden="true" style={css("font-size: 18px;")}>{"download"}</span>{tt("导出对比")}
            </button>
            <span style={css("flex: 1")}></span>
            <button type="button" className="btn primary" style={css("background: var(--text)")} onClick={() => goFlow(id)}>{tt(r?.review?.status === "Pending" ? "回到审核" : "回到流程设计")}</button>
          </div>
        </section>
      </div>
    </main>
  );
}
