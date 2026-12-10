import { useEffect, useState } from "react";
import { api } from "../../api/rest";
import type { DoeDto, DoeSummaryReportDto, DoeVariableDto, ProjectReviewDto, WriteBackPreviewDto } from "../../api/types";
import { duration } from "../../app/format";
import { Body, ErrLine, Foot, Head, Label, Modal, Note, Seg, TextBox } from "../../app/dialog";
import { useMe } from "../../app/permissions";
import { SignRow, useSign } from "../../app/sign";
import { css } from "../../design/css";
import { t as tt } from "../../i18n";
import { fmt, vfmt, stopAtText } from "./ui";

/** 做完以后的两个弹出框：缩小范围再做一轮（画板 Helm-DoeNarrow）、把最好的参数写回流程（Helm-DoeWriteBack）。 */

const num = (s: string) => (s.trim() === "" ? NaN : Number(s));

// ================= 缩小范围再做一轮 =================

/** 默认新范围：以最好的一次为中心、原来范围的 ±20 %，碰到边就往里挪。 */
function around(v: DoeVariableDto, center: number): [number, number] {
  const lo = v.min ?? center, hi = v.max ?? center;
  const half = (hi - lo) * 0.2;
  let a = center - half, b = center + half;
  if (a < lo) { b += lo - a; a = lo; }
  if (b > hi) { a -= b - hi; b = hi; }
  const r = (x: number) => Number(Math.max(lo, Math.min(hi, x)).toFixed(Math.max(0, Math.min(6, v.decimals))));
  return [r(a), r(b)];
}

export function NarrowDialog({ d, s, onClose, onDone }: { d: DoeDto; s: DoeSummaryReportDto; onClose: () => void; onDone: (round: DoeDto, start: boolean) => void }) {
  const best = s.best;
  const center = (v: DoeVariableDto) => best?.params[v.key] ?? s.modelBest?.[v.key] ?? v.current;
  const share = (k: string) => s.influence.find((x) => x.key === k)?.share ?? null;
  const [name, setName] = useState(() => (/第一轮/.test(d.name) ? d.name.replace("第一轮", "第二轮") : `${d.name} · 缩小范围`));
  const [f, setF] = useState(() => d.variables.filter((v) => v.kind === "range").map((v) => {
    const [a, b] = around(v, center(v));
    const sh = share(v.key);
    return { key: v.key, min: String(a), max: String(b), fix: d.variables.length > 1 && sh != null && sh < 0.1 };
  }));
  const [max, setMax] = useState(String(Math.max(6, Math.round(d.maxTrials * 0.6))));
  const [after, setAfter] = useState<"start" | "keep">("keep");
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const choiceVars = d.variables.filter((v) => v.kind === "choice");
  const vars = d.variables.filter((v) => v.kind === "range");
  const kept: DoeVariableDto[] = [
    ...vars.filter((v) => !f.find((x) => x.key === v.key)!.fix).map((v) => { const x = f.find((y) => y.key === v.key)!; return { ...v, min: num(x.min), max: num(x.max) }; }),
    ...choiceVars,
  ];
  const fixed = Object.fromEntries(vars.filter((v) => f.find((x) => x.key === v.key)!.fix).map((v) => [v.key, center(v)]));
  const bad = (v: DoeVariableDto) => { const x = f.find((y) => y.key === v.key)!; const a = num(x.min), b = num(x.max); return !(Number.isFinite(a) && Number.isFinite(b) && b > a && a >= (v.min ?? -Infinity) - 1e-9 && b <= (v.max ?? Infinity) + 1e-9); };
  const anyBad = vars.some((v) => !f.find((x) => x.key === v.key)!.fix && bad(v)) || kept.length === 0 || !name.trim();
  const nMax = num(max);
  const carried = d.trials.filter((t) => t.status === "Done" && t.counted && t.result != null && kept.every((v) => {
    const x = t.params[v.key];
    return x != null && (v.kind === "choice" ? true : x >= v.min! - 1e-9 && x <= v.max! + 1e-9);
  }) && Object.entries(fixed).every(([k, x]) => Math.abs((t.params[k] ?? x) - x) < 1e-6 * Math.max(1, Math.abs(x)))).length;
  // Runtime 开始时铺「先铺几组 − 带过来的几次」个点：这里送原来的「先铺几组」，显示减掉以后的
  const spread = Math.max(0, d.initialCount - carried);
  const go = async () => {
    setBusy(true);
    setErr(null);
    try {
      const round = await api.doeNextRound(d.id, name.trim(), kept, { fixed, initialCount: d.initialCount, maxTrials: nMax, narrow: true });
      onDone(round, after === "start");
    } catch (e) { setErr((e as Error).message); setBusy(false); }
  };
  return (
    <Modal label="缩小范围再做一轮" width={720} onClose={onClose}>
      <Head icon="zoom_in" title="缩小范围再做一轮" sub={tt(`从「${d.name}」接着做 · ${d.trials.filter((t) => t.status === "Done").length} 次${best ? ` · 最好 ${fmt(best.result, 1)}${d.objective.unit ? " " + d.objective.unit : ""}` : ""}`)} onClose={onClose} />
      <Body>
        <Label text="新一轮叫" first />
        <TextBox value={name} onChange={setName} label="新一轮叫" />
        <Label text="变量范围" note="按上一轮的结果缩到最好的那次附近，可以再改 · 黑段是新范围，圆圈是最好的一次" />
        {vars.map((v) => {
          const x = f.find((y) => y.key === v.key)!;
          const lo = v.min ?? 0, hi = v.max ?? 1;
          const pos = (val: number) => `${((val - lo) / (hi - lo || 1)) * 100}%`;
          const a = num(x.min), b = num(x.max);
          const sh = share(v.key);
          return (
            <div key={v.key} style={css("display: grid; grid-template-columns: 110px 1fr 240px; gap: 12px; align-items: center; padding: 8px 0; border-bottom: 1px solid var(--line-soft); font-size: 12.5px")}>
              <div>
                <b>{v.label}</b>
                {sh != null ? <div className="muted" style={css("font-size: 11px")}>{tt(`影响 ${Math.round(sh * 100)}%`)}</div> : null}
              </div>
              {x.fix ? (
                <span className="muted">{tt(`固定在 ${vfmt(v, center(v))}${v.unit ? " " + v.unit : ""} · 影响小，不再试`)}</span>
              ) : (
                <div>
                  <div style={css("position: relative; height: 14px")}>
                    <span style={css("position: absolute; left: 0; right: 0; top: 6px; height: 2px; background: #E2E4E9")}></span>
                    {Number.isFinite(a) && Number.isFinite(b) && b > a ? <span style={{ ...css("position: absolute; top: 5px; height: 4px; border-radius: 2px; background: #16181D"), left: pos(Math.max(lo, a)), width: `calc(${pos(Math.min(hi, b))} - ${pos(Math.max(lo, a))})` }}></span> : null}
                    {best ? <span style={{ ...css("position: absolute; top: 1px; width: 12px; height: 12px; margin-left: -6px; border-radius: 50%; background: #fff; box-shadow: inset 0 0 0 2px #16181D"), left: pos(best.params[v.key]) }}></span> : null}
                  </div>
                  <div style={css("display: flex; justify-content: space-between; font-size: 10.5px; color: var(--faint)")}><span className="mono">{vfmt(v, lo)}</span><span className="mono">{vfmt(v, hi)}</span></div>
                </div>
              )}
              <div style={css("display: flex; align-items: center; gap: 6px")}>
                {!x.fix ? (
                  <>
                    <div className="pv" style={{ ...css("height: 32px; width: 80px"), boxShadow: bad(v) ? "inset 0 0 0 1.5px #C42626" : undefined }}><input className="mono" value={x.min} onChange={(e) => setF(f.map((y) => (y.key === v.key ? { ...y, min: e.target.value } : y)))} aria-label={tt(`${v.label} 新的最小`)} /></div>
                    <span className="muted">{"–"}</span>
                    <div className="pv" style={{ ...css("height: 32px; width: 80px"), boxShadow: bad(v) ? "inset 0 0 0 1.5px #C42626" : undefined }}><input className="mono" value={x.max} onChange={(e) => setF(f.map((y) => (y.key === v.key ? { ...y, max: e.target.value } : y)))} aria-label={tt(`${v.label} 新的最大`)} /></div>
                  </>
                ) : <span style={css("flex: 1")}></span>}
                <button type="button" className="link" style={css("font-size: 11.5px; color: var(--muted); white-space: nowrap")} onClick={() => setF(f.map((y) => (y.key === v.key ? { ...y, fix: !y.fix } : y)))}>{tt(x.fix ? "还要试" : "固定")}</button>
              </div>
            </div>
          );
        })}
        {choiceVars.length ? <div className="muted" style={css("font-size: 11.5px; margin-top: 6px")}>{tt(`只在几个值里挑的（${choiceVars.map((v) => v.label).join("、")}）照原样带过去。`)}</div> : null}
        <Label text="上一轮的结果带过来" />
        <div style={css("padding: 10px 12px; border-radius: 10px; box-shadow: inset 0 0 0 1px var(--line); font-size: 12.5px; line-height: 1.7")}>
          {tt(`上一轮 ${d.trials.filter((t) => t.status === "Done" && t.counted).length} 次里有 ${carried} 次落在新范围里，直接放进模型。`)}
          <br />
          {tt(spread ? `所以开头只要铺 ${spread} 个点（上一轮铺了 ${d.initialCount} 个），后面由模型建议。` : `够模型用了：开头不用再铺点，一开始就由模型建议。`)}
        </div>
        <div style={css("display: grid; grid-template-columns: 1fr 1fr; gap: 16px")}>
          <div>
            <Label text="最多做几次" note="这一轮新做的" />
            <div style={css("display: flex; align-items: center; gap: 8px")}>
              <div className="pv" style={{ ...css("height: 34px; width: 80px"), boxShadow: !(Number.isInteger(nMax) && nMax >= 1 && nMax <= 200) ? "inset 0 0 0 1.5px #C42626" : undefined }}><input className="mono" value={max} onChange={(e) => setMax(e.target.value)} aria-label={tt("最多做几次")} /></div>
              <span className="muted" style={css("font-size: 12px")}>{d.minutesPerRun != null && Number.isFinite(nMax) ? tt(`约 ${duration(nMax * d.minutesPerRun * 60000)}`) : ""}</span>
            </div>
          </div>
          <div>
            <Label text="用哪个版本的流程" />
            <div style={css("font-size: 12.5px")}>{tt("现在发布的版本（没发布过就是草稿）")}</div>
            <div className="muted" style={css("font-size: 11.5px")}>{tt("「等写回的新版发布后再自动开始」还没做")}</div>
          </div>
        </div>
        <Label text="建好以后" />
        <Seg value={after} onPick={setAfter} options={[{ id: "keep", label: "先放着，我自己开始" }, { id: "start", label: "马上开始" }]} />
        <div className="muted" style={css("font-size: 11.5px; margin-top: 4px")}>{tt("排进今晚的队列：还没做（队列只排流程，不排 DOE）。")}</div>
        <ErrLine text={err} />
      </Body>
      <Note>{tt(`目标和提前停的条件照上一轮：${d.objective.name}越${d.objective.direction === "min" ? "低" : "高"}越好${d.stopAfterNoImprove ? `，连续 ${d.stopAfterNoImprove} 次没超过最好就停` : ""}${d.stopAt && new Date(d.stopAt).getTime() > Date.now() ? `，${stopAtText(d.stopAt)}` : ""}。两轮在 DOE 列表里连在一起；上一轮停在这里。`)}</Note>
      <Foot>
        <button type="button" className="btn line" onClick={onClose}>{tt("取消")}</button>
        <button type="button" className="btn primary" style={css("background: var(--text)")} disabled={busy || anyBad || !(Number.isInteger(nMax) && nMax >= 1 && nMax <= 200)} onClick={() => void go()}>
          <span className="ms" aria-hidden="true" style={css("font-size: 18px;")}>{"check"}</span>{tt("建好新一轮")}
        </button>
      </Foot>
    </Modal>
  );
}

// ================= 把最好的参数写回流程 =================

export function WriteBackDialog({ d, s, onClose, onDone }: { d: DoeDto; s: DoeSummaryReportDto; onClose: () => void; onDone: (text: string) => void }) {
  const me = useMe();
  const sign = useSign("Execute");
  const [source, setSource] = useState<"trial" | "model">(s.best ? "trial" : "model");
  const [p, setP] = useState<WriteBackPreviewDto | null>(null);
  const [perr, setPerr] = useState<string | null>(null);
  const [review, setReview] = useState<ProjectReviewDto | null>(null);
  const [reviewer, setReviewer] = useState<string>("");
  const [attach, setAttach] = useState(true);
  useEffect(() => {
    setP(null);
    api.doeWriteBackPreview(d.id, source, source === "trial" ? s.best?.no ?? null : null).then((x) => { setP(x); setPerr(null); }, (e: Error) => setPerr(e.message));
  }, [d.id, source, s.best?.no]);
  useEffect(() => { api.projectReview(d.projectId).then(setReview, () => setReview(null)); }, [d.projectId]);
  if (!me) return null;
  const unit = d.objective.unit ? " " + d.objective.unit : "";
  const changed = p?.changes.filter((c) => c.now == null || Math.abs(c.now - c.new) > Math.pow(10, -c.decimals) / 2) ?? [];
  const reps = source === "trial" ? s.repeats : [];
  const submit = () => sign.submit(async (sig) => {
    // 带上看到的版本和值：之后又发布了、或者模型又变了，Runtime 不写
    const r = await api.doeWriteBack(d.id, { source, trialNo: source === "trial" ? s.best!.no : null, reviewerId: reviewer || null, attachSummary: attach,
      expectedVersion: p!.baseVersionNo, params: Object.fromEntries(p!.changes.map((c) => [c.key, c.new])) }, sig);
    onDone(`写回了：v${r.version} 草稿已经提交，交给${r.reviewer ?? "谁有空谁"}审核`);
  }, () => {});
  return (
    <Modal label="把最好的参数写回流程" width={720} onClose={onClose}>
      <Head icon="edit_note" title="把最好的参数写回流程" sub={tt(`${d.name}${s.best ? ` · 第 ${s.best.no} 次最好 · ${fmt(s.best.result, 1)}${unit}` : ""}`)} onClose={onClose} />
      <Body>
        <Label text="用哪一组参数" first />
        <Seg value={source} onPick={setSource} options={[
          ...(s.best ? [{ id: "trial" as const, label: `第 ${s.best.no} 次 · 实测 ${fmt(s.best.result, 1)}${unit}` }] : []),
          ...(s.modelBest ? [{ id: "model" as const, label: `模型最好点 · 预计 ${fmt(s.modelBestMean, 1)}${unit}` }] : []),
        ]} />
        <div className="muted" style={css("font-size: 11.5px; margin-top: 4px")}>{tt("建议用实测过的；模型最好点还没真跑过。")}</div>
        <Label text="会改流程里的这几个数" note="别的步骤不动" />
        {!p ? <div className="muted" style={css("font-size: 12.5px")}>{perr ? <span style={css("color: #C42626")}>{tt(perr)}</span> : tt("在算…")}</div> : (
          <div>
            <div style={css("display: grid; grid-template-columns: 1fr 1.3fr 110px 20px 120px 40px; gap: 8px; padding: 0 0 6px; font-size: 11.5px; color: var(--muted); border-bottom: 1px solid var(--line)")}>
              <span>{tt("参数")}</span><span>{tt("在哪一步")}</span><span>{tt(`现在 ${p.baseVersion ?? "草稿"}`)}</span><span></span><span>{tt("写回后")}</span><span></span>
            </div>
            {p.changes.map((c) => {
              const same = c.now != null && Math.abs(c.now - c.new) <= Math.pow(10, -c.decimals) / 2;
              return (
                <div key={c.key} style={css("display: grid; grid-template-columns: 1fr 1.3fr 110px 20px 120px 40px; gap: 8px; padding: 7px 0; font-size: 12.5px; border-bottom: 1px solid var(--line-soft); align-items: baseline")}>
                  <b>{c.label}</b>
                  <span className="muted" style={css("white-space: nowrap; overflow: hidden; text-overflow: ellipsis")}>{c.step ?? ""}</span>
                  <span className="mono">{c.now != null ? `${fmt(c.now, c.decimals)} ${c.unit ?? ""}` : "—"}</span>
                  <span className="ms muted" aria-hidden="true" style={css("font-size: 15px")}>{same ? "" : "arrow_forward"}</span>
                  <b className="mono">{`${fmt(c.new, c.decimals)} ${c.unit ?? ""}`}</b>
                  <span className="muted" style={css("font-size: 11px")}>{tt(same ? "不变" : "")}</span>
                </div>
              );
            })}
          </div>
        )}
        <Label text="写回之前，确认能复现" />
        <div style={{ ...css("display: flex; align-items: center; gap: 10px; padding: 10px 12px; border-radius: 10px; font-size: 12.5px"), boxShadow: `inset 0 0 0 1px ${reps.length ? "#B9DEC9" : "var(--line)"}` }}>
          <span className="ms" aria-hidden="true" style={{ ...css("font-size: 20px"), color: reps.length ? "#087A45" : "#BA7517" }}>{reps.length ? "check_circle" : "info"}</span>
          <span style={css("flex: 1")}>
            {reps.length
              ? tt(`在这组参数又跑了 ${reps.length} 次 · ${reps.map((t) => fmt(t.result, 1)).join("、")}${unit} · 和第 ${s.best!.no} 次最多差 ${fmt(Math.max(...reps.map((t) => Math.abs((t.result ?? 0) - (s.best!.result ?? 0)))), 1)}`)
              : tt(source === "model" ? "模型最好点没真跑过：写回以后最好先跑几次看看" : "这组参数还没再跑过：建议先在总结页「在最好的那组再跑 2 次」")}
          </span>
        </div>
        <div style={css("display: grid; grid-template-columns: 1fr 1fr; gap: 16px")}>
          <div>
            <Label text="写成" />
            <div style={css("font-size: 13px")}><b>{tt(`${d.projectName} v${p?.nextVersion ?? "?"}`)}</b>{tt(" 草稿")}</div>
            <div className="muted" style={css("font-size: 11.5px")}>{tt(p?.baseVersion ? `基于现在在用的 ${p.baseVersion}` : "这个流程还没发布过：基于草稿")}</div>
          </div>
          <div>
            <Label text="交给谁审核" />
            <select value={reviewer} onChange={(e) => setReviewer(e.target.value)} aria-label={tt("交给谁审核")}
              style={css("height: 36px; border-radius: 10px; border: 1px solid var(--edge); background: #fff; padding: 0 8px; width: 100%")}>
              <option value="">{tt("谁有空谁审")}</option>
              {(review?.reviewers ?? []).filter((x) => x.id !== me.user.id).map((x) => <option key={x.id} value={x.id}>{`${x.name} · ${x.role}`}</option>)}
            </select>
          </div>
        </div>
        <label style={css("display: flex; align-items: center; gap: 8px; margin-top: 12px; font-size: 12.5px")}>
          <input type="checkbox" checked={attach} onChange={(e) => setAttach(e.target.checked)} />
          <span><b>{tt("把这次 DOE 的总结附给审核的人")}</b> <span className="muted">{tt("改动说明里带上 DOE 的地址，他能看到为什么改成这几个数")}</span></span>
        </label>
        <SignRow s={sign} me={me} note="意思是「我执行」" onEnter={() => void submit()} />
        {p?.note ? <div style={css("font-size: 12px; color: #BA7517; margin-top: 8px")}>{tt(p.note)}</div> : null}
        <ErrLine text={sign.error ?? (p?.blocked ?? null)} />
      </Body>
      <Note>
        {tt(`改动说明自动写好：「来自 DOE ${d.name}${source === "trial" && s.best ? ` 第 ${s.best.no} 次，复现 ${reps.length} 次` : " 的模型最好点"}」。`)}
        <br />
        {tt(`v${p?.nextVersion ?? "?"} 发布之前，现在跑的、排着队的、DOE 都还用${p?.baseVersion ? ` ${p.baseVersion}` : "草稿"}。`)}
      </Note>
      <Foot>
        <button type="button" className="btn line" onClick={onClose}>{tt("先不写回")}</button>
        <button type="button" className="btn primary" style={css("background: var(--text)")} disabled={sign.busy || !sign.password || !p || !!p.blocked || changed.length === 0} onClick={() => void submit()}
          title={p && changed.length === 0 ? tt("这组参数和流程里的一样") : undefined}>
          <span className="ms" aria-hidden="true" style={css("font-size: 18px;")}>{"send"}</span>{tt(`生成 v${p?.nextVersion ?? ""} 并提交审核`)}
        </button>
      </Foot>
    </Modal>
  );
}
