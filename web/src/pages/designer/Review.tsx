import { useEffect, useState, type ReactNode } from "react";
import { api } from "../../api/rest";
import type { FlowChangeDto, ProjectReviewDto } from "../../api/types";
import { clock, whenAt } from "../../app/format";
import { Body, ErrLine, Foot, Head, Label, Modal, Note, Seg, TextArea, TextBox } from "../../app/dialog";
import { can, P, roleWhy, useMe } from "../../app/permissions";
import { SignRow, useSign } from "../../app/sign";
import { css } from "../../design/css";
import { t as tt } from "../../i18n";

/**
 * 流程审核（画板 Helm-FlowSubmit / FlowPublish / FlowReturned / FlowReply）：设计器头下面那条「版本」条，和四个弹出框。
 * 不单独通知交给的人：他打开这个项目才看得到（「我的项目」里也会标出来）；设置 · 通知勾了「流程审核」的会发到群里。
 */

const KIND: Record<FlowChangeDto["kind"], { icon: string; color: string }> = {
  added: { icon: "add", color: "#087A45" },
  removed: { icon: "remove", color: "#C42626" },
  changed: { icon: "edit", color: "#BA7517" },
  moved: { icon: "swap_vert", color: "#BA7517" },
  flow: { icon: "tune", color: "#BA7517" },
  canvas: { icon: "account_tree", color: "#BA7517" },
  first: { icon: "flag", color: "#16181D" },
};

export function ChangeIcon({ kind }: { kind: FlowChangeDto["kind"] }) {
  const k = KIND[kind];
  return (
    <span style={{ ...css("width: 22px; height: 22px; border-radius: 50%; display: inline-flex; align-items: center; justify-content: center; flex: none; background: var(--track)"), color: k.color }}>
      <span className="ms" aria-hidden="true" style={css("font-size: 15px")}>{k.icon}</span>
    </span>
  );
}

function Verdict({ c }: { c: FlowChangeDto }) {
  if (!c.verdict) return null;
  return c.verdict === "ok"
    ? <span style={css("font-size: 11.5px; color: #087A45; white-space: nowrap")}>{tt("同意")}</span>
    : <span style={css("font-size: 11.5px; color: #C42626; font-weight: 600; white-space: nowrap")}>{tt("要改")}</span>;
}

// ================= 版本条 =================

/** 设计器头下面那一条：现在是哪个版本、草稿改了几处、在等谁审核 / 被退回了，和能做的事。 */
export function ReviewBar({ r, dirty, onSubmit, onPublish, onReturned, onDiff, onWithdraw, busy }: {
  r: ProjectReviewDto; dirty: boolean; busy: boolean;
  onSubmit: () => void; onPublish: () => void; onReturned: () => void; onDiff: () => void; onWithdraw: () => void;
}) {
  const me = useMe();
  const latest = r.versions[r.versions.length - 1] ?? null;
  const rv = r.review;
  const changed = r.draftChanges.filter((c) => c.kind !== "first").length;
  const canSubmit = can(P.FlowSubmit, me);
  const submitWhy = !canSubmit ? roleWhy(P.FlowSubmit, me) : dirty ? "先保存" : r.check && !r.check.canRun ? "检查没通过，先改好" : latest && changed === 0 ? `草稿和 v${latest.version} 一样，没有改动` : null;
  const mine = rv && me && rv.submittedById === me.user.id;
  const canReview = rv && rv.status === "Pending" && can(P.FlowPublish, me) && !mine && (!rv.reviewerId || rv.reviewerId === me?.user.id);
  const reviewWhy = !rv ? null : mine ? "不能审核自己提交的" : !can(P.FlowPublish, me) ? roleWhy(P.FlowPublish, me) : rv.reviewerId && rv.reviewerId !== me?.user.id ? `交给${rv.reviewer}审核的` : null;

  let icon = "history_edu", text: ReactNode, tone = "var(--text-2)";
  if (rv?.status === "Pending") {
    icon = "hourglass_top"; tone = "#BA7517";
    text = <>{tt(`v${rv.version} 在等${rv.reviewer ?? "人"}审核`)}<span className="muted">{tt(` · ${rv.submittedBy} ${whenAt(rv.submittedAt)} 提交 · 草稿锁住了，审完或撤回才能改`)}</span></>;
  } else if (rv?.status === "Returned") {
    icon = "undo"; tone = "#C42626";
    const n = rv.changes.filter((c) => c.verdict === "change").length;
    text = <>{tt(`v${rv.version} 被${rv.returnedBy ?? ""}退回`)}<span className="muted">{tt(`${n ? ` · ${n} 处要改` : ""} · 「${rv.returnComment ?? ""}」`)}</span></>;
  } else if (!latest) {
    text = <>{tt("还没发布过")}<span className="muted">{tt(" · 部署时用的是草稿；提交审核、另一个人批准以后才算发布")}</span></>;
  } else if (changed) {
    text = <>{tt(`v${latest.version} 已发布 · 草稿改了 ${changed} 处`)}<span className="muted">{tt(` · 部署时还用 v${latest.version}，发布以后才会用`)}</span></>;
  } else {
    text = <>{tt(`v${latest.version} 已发布`)}<span className="muted">{tt(` · ${latest.draftedBy} 起草、${latest.approvedBy} ${whenAt(latest.publishedAt)} 批准 · 部署时用 v${latest.version}`)}</span></>;
  }

  return (
    <div style={css("flex: none; display: flex; align-items: center; gap: 12px; padding: 8px 14px; border-radius: 12px; background: #fff; box-shadow: inset 0 0 0 1px var(--line); font-size: 12.5px")}>
      <span className="ms" aria-hidden="true" style={{ ...css("font-size: 18px"), color: tone }}>{icon}</span>
      <span style={{ ...css("min-width: 0; flex: 1; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; font-weight: 600"), color: tone === "var(--text-2)" ? "var(--text)" : tone }}>{text}</span>
      {latest || rv ? (
        <button type="button" className="link" style={css("color: var(--text)")} onClick={onDiff}>
          <span className="ms" aria-hidden="true" style={css("font-size: 15px;")}>{"compare"}</span>{tt("版本对比")}
        </button>
      ) : null}
      {rv?.status === "Pending" ? (
        <>
          {mine || (me && me.user.role === "Admin") ? (
            <button type="button" className="btn line" disabled={busy} onClick={onWithdraw} title={tt("撤回以后草稿解锁，这次审核作废")}>{tt("撤回")}</button>
          ) : null}
          <button type="button" className="btn primary" style={css(canReview ? "background: var(--text)" : "background: var(--text); opacity: .45")} disabled={!canReview || busy}
            title={reviewWhy ? tt(reviewWhy) : undefined} onClick={onPublish}>
            <span className="ms" aria-hidden="true" style={css("font-size: 18px;")}>{canReview ? "verified" : "lock"}</span>{tt("去审核")}
          </button>
        </>
      ) : rv?.status === "Returned" ? (
        <button type="button" className="btn primary" style={css("background: var(--text)")} onClick={onReturned}>
          <span className="ms" aria-hidden="true" style={css("font-size: 18px;")}>{"rate_review"}</span>{tt("看意见")}
        </button>
      ) : (
        <button type="button" className="btn line" disabled={!!submitWhy || busy} title={submitWhy ? tt(submitWhy) : undefined} onClick={onSubmit}
          style={css(submitWhy ? "opacity: .55" : "")}>
          <span className="ms" aria-hidden="true" style={css("font-size: 18px;")}>{submitWhy && !canSubmit ? "lock" : "send"}</span>
          {tt(`提交 v${(latest?.version ?? 0) + 1} 审核`)}
        </button>
      )}
    </div>
  );
}

// ================= 提交 =================

export function SubmitDialog({ id, flowName, r, onClose, onDone }: { id: string; flowName: string; r: ProjectReviewDto; onClose: () => void; onDone: () => void }) {
  const me = useMe();
  const s = useSign("Execute");
  const latest = r.versions[r.versions.length - 1] ?? null;
  const next = (latest?.version ?? 0) + 1;
  const old = r.review?.changes ?? [];
  const changes = r.draftChanges.map((c) => old.find((o) => o.id === c.id) ? { ...c, reason: old.find((o) => o.id === c.id)!.reason, verdict: old.find((o) => o.id === c.id)!.verdict, comment: old.find((o) => o.id === c.id)!.comment } : c);
  const [reasons, setReasons] = useState<Record<string, string>>(() => Object.fromEntries(changes.map((c) => [c.id, c.reason ?? ""])));
  const others = r.reviewers.filter((x) => x.id !== me?.user.id);
  const [who, setWho] = useState<string>(() => {
    const prev = r.review?.reviewerId;
    return prev && others.some((x) => x.id === prev) ? prev : others[0]?.id ?? "";
  });
  if (!me) return null;
  const reviewerName = others.find((x) => x.id === who)?.name ?? null;
  const submit = () => s.submit((sig) => api.submitReview(id, { reasons, reviewerId: who || null, signature: sig }), onDone);
  return (
    <Modal label={`提交 v${next} 审核`} width={640} onClose={onClose}>
      <Head icon="send" title={`提交 ${flowName} v${next} 审核`} sub={tt(`${latest ? `v${latest.version} → ` : ""}v${next} · 起草：${me.displayName}${r.review ? " · 退回以后再提交" : ""}`)} onClose={onClose} />
      <Body>
        <Label text={`这次改了 ${changes.length} 处`} note={latest ? `自动和 v${latest.version} 对比出来的，每处写一句为什么，审核的人看得懂` : "第一次发布"} first />
        <div style={css("max-height: 300px; overflow: auto; display: flex; flex-direction: column; gap: 8px")}>
          {changes.map((c) => (
            <div key={c.id}>
              <div style={css("display: flex; align-items: center; gap: 8px; font-size: 13px; font-weight: 600")}>
                <ChangeIcon kind={c.kind} />
                <span style={css("flex: 1; min-width: 0")}>{c.text}</span>
                <Verdict c={c} />
              </div>
              {c.comment ? <div style={css("font-size: 11.5px; color: #C42626; margin: 2px 0 0 30px")}>{tt(`${r.review?.returnedBy ?? "审核人"}：${c.comment}`)}</div> : null}
              <div style={css("margin: 4px 0 0 30px")}>
                <TextBox value={reasons[c.id] ?? ""} onChange={(v) => setReasons((x) => ({ ...x, [c.id]: v }))} label={`为什么：${c.text}`} placeholder="写一句为什么（选填）" height={34} />
              </div>
            </div>
          ))}
        </div>
        <div style={css("display: grid; grid-template-columns: 1fr 1fr; gap: 16px")}>
          <div>
            <Label text="检查" />
            <div style={css("font-size: 12.5px; line-height: 1.8")}>
              {r.check?.canRun
                ? <span style={css("color: #087A45")}><span className="ms" aria-hidden="true" style={css("font-size: 15px; vertical-align: -3px")}>{"check"}</span> {tt("检查通过")}</span>
                : <span style={css("color: #C42626")}>{tt(r.checkError ?? "检查没通过")}</span>}
              <div className="muted">{tt("模拟跑一遍的记录还没做")}</div>
            </div>
          </div>
          <div>
            <Label text="交给谁审核" note="只列能批准发布的人" />
            <Seg value={who} onPick={setWho} options={[...others.map((x) => ({ id: x.id, label: x.name, title: x.role })), { id: "", label: "谁有空谁审" }]} />
            {!others.length ? <div style={css("font-size: 11.5px; color: #C42626; margin-top: 6px")}>{tt("除了你没有能批准发布的人（要管理员）：先在「用户和权限」里加一个")}</div> : null}
          </div>
        </div>
        <SignRow s={s} me={me} note="意思是「我执行」" onEnter={() => void submit()} />
        <ErrLine text={s.error} />
      </Body>
      <Note>
        {tt(`提交以后，v${next} 草稿锁住不能改，直到${reviewerName ?? "有人"}审核完，或者你撤回。设置 · 通知打开了「流程审核也发给有关的人」会发给${reviewerName ?? "审核的人"}（群里 @ 他或者发邮件），他打开这个项目也看得到。`)}
        <br />
        {tt(latest ? `现在部署着的、以后部署的都还用 v${latest.version}，发布以后才换。` : "发布以后，部署时用发布的版本，不再用草稿。")}
      </Note>
      <Foot>
        <button type="button" className="btn line" onClick={onClose}>{tt("再改改")}</button>
        <button type="button" className="btn primary" style={css("background: var(--text)")} disabled={s.busy || !s.password} onClick={() => void submit()}>
          <span className="ms" aria-hidden="true" style={css("font-size: 18px;")}>{"draw"}</span>{tt(s.busy ? "在提交…" : "签名并提交")}
        </button>
      </Foot>
    </Modal>
  );
}

// ================= 审核：批准发布 / 退回 =================

export function PublishDialog({ id, flowName, r, onClose, onDone, onDiff }: { id: string; flowName: string; r: ProjectReviewDto; onClose: () => void; onDone: (msg: string) => void; onDiff: () => void }) {
  const me = useMe();
  const rv = r.review!;
  const [mode, setMode] = useState<"publish" | "return">("publish");
  const pub = useSign("Approve");
  const ret = useSign("Review");
  const [comment, setComment] = useState("");
  const [verdicts, setVerdicts] = useState<Record<string, { verdict: "ok" | "change"; comment: string }>>(() =>
    Object.fromEntries(rv.changes.map((c) => [c.id, { verdict: "ok" as const, comment: "" }])));
  if (!me) return null;
  const base = rv.baseVersion;
  const publish = () => pub.submit((sig) => api.publishReview(id, sig), () => onDone(`v${rv.version} 发布了`));
  const back = () => ret.submit((sig) => api.returnReview(id, {
    comment: comment.trim(),
    verdicts: Object.fromEntries(Object.entries(verdicts).map(([k, v]) => [k, { verdict: v.verdict, comment: v.comment.trim() || null }])),
    signature: sig,
  }), () => onDone(`退回给${rv.submittedBy}了`));
  const submitMsg = rv.thread.filter((m) => m.kind === "submit" || m.kind === "resubmit").pop();

  return (
    <Modal label={`审核 v${rv.version}`} width={680} onClose={onClose}>
      <Head icon={mode === "publish" ? "verified" : "undo"} title={mode === "publish" ? `发布 ${flowName} v${rv.version}，要两个人签名` : `退回 ${flowName} v${rv.version}`}
        sub={tt(`${rv.submittedBy} ${whenAt(rv.submittedAt)} ${rv.thread.some((m) => m.kind === "resubmit") ? "再" : ""}提交 · 等你审核`)} onClose={onClose} />
      <Body>
        <div style={css("display: flex; align-items: center; gap: 10px; margin-top: 14px; font-size: 12.5px")}>
          <span style={css("display: inline-flex; align-items: center; gap: 6px; padding: 6px 10px; border-radius: 99px; background: var(--track)")}>
            <span className="ms" aria-hidden="true" style={css("font-size: 15px; color: #087A45")}>{"check_circle"}</span>{tt(`${rv.submittedBy} 起草并签名`)}
          </span>
          <span className="ms" aria-hidden="true" style={css("font-size: 16px; color: var(--faint)")}>{"arrow_forward"}</span>
          <span style={css("display: inline-flex; align-items: center; gap: 6px; padding: 6px 10px; border-radius: 99px; box-shadow: inset 0 0 0 1.5px var(--text); font-weight: 600")}>
            {tt(mode === "publish" ? `${me.displayName} 审核并批准` : `${me.displayName} 审核并退回`)}
          </span>
          {mode === "publish" ? (
            <>
              <span className="ms" aria-hidden="true" style={css("font-size: 16px; color: var(--faint)")}>{"arrow_forward"}</span>
              <span style={css("color: var(--muted)")}>{tt(`发布 v${rv.version}`)}</span>
            </>
          ) : null}
        </div>
        <div style={css("display: flex; align-items: baseline; margin-top: 12px")}>
          <Label text={base ? `和 v${base} 比，改了 ${rv.changes.length} 处` : "第一次发布"} first />
          <span style={css("flex: 1")}></span>
          <button type="button" className="link" style={css("color: var(--text)")} onClick={onDiff}>{tt("看完整对比")}<span className="ms" aria-hidden="true" style={css("font-size: 15px;")}>{"arrow_forward"}</span></button>
        </div>
        <div style={css("max-height: 300px; overflow: auto; display: flex; flex-direction: column")}>
          {rv.changes.map((c) => {
            const v = verdicts[c.id];
            return (
              <div key={c.id} style={css("padding: 8px 0; border-bottom: 1px solid var(--line-soft)")}>
                <div style={css("display: flex; align-items: center; gap: 8px; font-size: 13px")}>
                  <ChangeIcon kind={c.kind} />
                  <span style={css("flex: 1; min-width: 0; font-weight: 600")}>{c.text}</span>
                  {mode === "return" ? (
                    <div style={css("width: 140px; flex: none")}>
                      <Seg value={v.verdict} onPick={(x) => setVerdicts((m) => ({ ...m, [c.id]: { ...m[c.id], verdict: x } }))} options={[{ id: "ok", label: "同意" }, { id: "change", label: "要改" }]} />
                    </div>
                  ) : null}
                </div>
                <div style={css("font-size: 12px; color: var(--muted); margin: 2px 0 0 30px")}>{c.reason ? tt(`${rv.submittedBy}：${c.reason}`) : tt("没写为什么")}</div>
                {mode === "return" && v.verdict === "change" ? (
                  <div style={css("margin: 6px 0 0 30px")}>
                    <TextBox value={v.comment} onChange={(x) => setVerdicts((m) => ({ ...m, [c.id]: { ...m[c.id], comment: x } }))} label="这一处的意见" placeholder="怎么改（选填）" height={34} />
                  </div>
                ) : null}
              </div>
            );
          })}
        </div>
        {submitMsg?.text ? <div style={css("font-size: 12px; color: var(--muted); margin-top: 8px")}>{tt(`${submitMsg.by}：${submitMsg.text}`)}</div> : null}
        {mode === "return" ? (
          <>
            <Label text={`为什么退回`} note="必填，会发给起草的人、写进审计" />
            <TextArea value={comment} onChange={setComment} label="为什么退回" placeholder="比如：第 9 步改成 78 太早了，先保持 80" minHeight={60} autoFocus />
            <SignRow s={ret} me={me} note="意思是「我审核过」" onEnter={() => comment.trim() && void back()} />
            <ErrLine text={ret.error} />
          </>
        ) : (
          <>
            <Label text="检查" />
            <div style={css("font-size: 12.5px")}>{tt("提交时草稿检查通过（没通过的提交不了）")}<span className="muted">{tt(" · 发布的是提交时的那一份，不是现在的草稿")}</span></div>
            <SignRow s={pub} me={me} note="意思是「我批准」，不能是起草的人" onEnter={() => void publish()} />
            <ErrLine text={pub.error} />
          </>
        )}
      </Body>
      <Note>
        {mode === "publish"
          ? tt(`签了以后：${flowName} v${rv.version} 发布，${rv.submittedBy}起草、${me.displayName}批准，改动清单和两人的签名一起写进审计。${base ? `v${base} 留着，随时能看、能对比，不能再改。` : ""}下次部署这个项目时用 v${rv.version}，现在部署着的、正在跑的不受影响。`)
          : tt(`退回以后草稿解锁，${rv.submittedBy}可以接着改、回复你，改好再提交。退回也签名、写进审计。`)}
      </Note>
      <Foot>
        {mode === "publish" ? (
          <>
            <button type="button" className="btn line" onClick={() => setMode("return")}>{tt(`退回给${rv.submittedBy}`)}</button>
            <button type="button" className="btn primary" style={css("background: var(--text)")} disabled={pub.busy || !pub.password} onClick={() => void publish()}>
              <span className="ms" aria-hidden="true" style={css("font-size: 18px;")}>{"draw"}</span>{tt(pub.busy ? "在发布…" : "签名并发布")}
            </button>
          </>
        ) : (
          <>
            <button type="button" className="btn line" onClick={() => setMode("publish")}>{tt("回去看看")}</button>
            <button type="button" className="btn primary" style={css("background: #C42626")} disabled={ret.busy || !ret.password || !comment.trim()} onClick={() => void back()}>
              <span className="ms" aria-hidden="true" style={css("font-size: 18px;")}>{"draw"}</span>{tt(ret.busy ? "在退回…" : "签名并退回")}
            </button>
          </>
        )}
      </Foot>
    </Modal>
  );
}

// ================= 被退回：一处一处看 =================

export function ReturnedDialog({ id, r, stepOf, resubmitWhy, onLocate, onReply, onResubmit, onClose, onDiscarded }: {
  id: string; r: ProjectReviewDto; stepOf: (nodeId: string) => number | null; resubmitWhy: string | null;
  onLocate: (nodeId: string) => void; onReply: () => void; onResubmit: () => void; onClose: () => void; onDiscarded: (v: number) => void;
}) {
  const rv = r.review!;
  const me = useMe();
  const latest = r.versions[r.versions.length - 1] ?? null;
  const [confirm, setConfirm] = useState(false);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const discard = async () => {
    setBusy(true);
    setErr(null);
    try { onDiscarded((await api.discardDraft(id)).version); } catch (e) { setErr((e as Error).message); setBusy(false); }
  };
  const back = rv.thread.filter((m) => m.kind === "return").pop();
  return (
    <Modal label={`v${rv.version} 被退回`} width={600} onClose={onClose}>
      <Head icon="undo" title={`${rv.returnedBy ?? "审核人"}退回了${rv.submittedById === me?.user.id ? "你" : rv.submittedBy}的 v${rv.version}`} sub={tt(`${whenAt(rv.returnedAt)} · ${back?.role ?? ""} · 退回也签了名，写进审计`)} onClose={onClose} />
      <Body>
        <div style={css("margin-top: 14px; padding: 12px 14px; border-radius: 12px; background: var(--red-wash); font-size: 13px; line-height: 1.6")}>{`「${rv.returnComment ?? ""}」`}</div>
        <Label text="一处一处看" />
        {rv.changes.map((c) => {
          const step = c.nodeId ? stepOf(c.nodeId) : null;
          return (
            <div key={c.id} style={css("padding: 8px 0; border-bottom: 1px solid var(--line-soft)")}>
              <div style={css("display: flex; align-items: center; gap: 8px; font-size: 13px")}>
                <ChangeIcon kind={c.kind} />
                <span style={css("flex: 1; min-width: 0; font-weight: 600")}>{c.text}</span>
                <Verdict c={c} />
              </div>
              {c.comment ? <div style={css("font-size: 12px; color: #C42626; margin: 2px 0 0 30px")}>{tt(`${rv.returnedBy}：${c.comment}`)}</div> : null}
              {c.verdict === "change" && c.nodeId && step ? (
                <button type="button" className="link" style={css("color: var(--text); margin: 4px 0 0 30px")} onClick={() => onLocate(c.nodeId!)}>
                  <span className="ms" aria-hidden="true" style={css("font-size: 15px;")}>{"my_location"}</span>{tt(`定位到第 ${step} 步`)}
                </button>
              ) : null}
            </div>
          );
        })}
        {confirm ? (
          <div className="check warn" style={css("margin-top: 12px; align-items: center")}>
            <span className="ms" aria-hidden="true">{"warning"}</span>
            <span style={css("flex: 1")}>{tt(latest ? `草稿换回 v${latest.version}，这次改的都不要了（审计里记一笔）。` : "还没发布过，没有可以换回去的。")}</span>
            <button type="button" className="btn line" onClick={() => setConfirm(false)}>{tt("不换")}</button>
            <button type="button" className="btn primary" style={css("background: #C42626")} disabled={!latest || busy} onClick={() => void discard()}>{tt(`换回 v${latest?.version ?? ""}`)}</button>
          </div>
        ) : null}
        <ErrLine text={err} />
      </Body>
      <Note>{tt(`v${rv.version} 草稿解锁了，可以接着改；改完再提交，${rv.returnedBy ?? "审核人"}会看到这次又改了什么。`)}</Note>
      <Foot>
        <button type="button" className="link" style={css(latest && can(P.ProjectEdit, me) ? "color: #C42626" : "color: var(--faint)")} disabled={!latest || !can(P.ProjectEdit, me)}
          title={!latest ? tt("还没发布过，没有可以换回去的") : !can(P.ProjectEdit, me) ? tt(roleWhy(P.ProjectEdit, me) ?? "") : undefined}
          onClick={() => setConfirm(true)}>{tt(`不要 v${rv.version} 了`)}</button>
        {can(P.ProjectEdit, me) ? (
          <button type="button" className="btn line" onClick={onReply}>
            <span className="ms" aria-hidden="true" style={css("font-size: 18px;")}>{"reply"}</span>{tt(`回复${rv.returnedBy ?? ""}`)}
          </button>
        ) : null}
        {(() => {
          const why = !can(P.FlowSubmit, me) ? roleWhy(P.FlowSubmit, me) : resubmitWhy;
          return (
            <button type="button" className="btn primary" style={css(why ? "background: var(--text); opacity: .45" : "background: var(--text)")} disabled={!!why}
              title={why ? tt(why) : undefined} onClick={onResubmit}>{tt("改好了，再提交")}</button>
          );
        })()}
      </Foot>
    </Modal>
  );
}

// ================= 回复 =================

export function ReplyDialog({ id, r, onClose, onDone }: { id: string; r: ProjectReviewDto; onClose: () => void; onDone: () => void }) {
  const rv = r.review!;
  const [text, setText] = useState("");
  const [about, setAbout] = useState<string>("");
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const to = rv.status === "Returned" ? rv.returnedBy : rv.reviewer;
  const send = async () => {
    if (!text.trim()) return;
    setBusy(true);
    setErr(null);
    try { await api.replyReview(id, text.trim(), about || null); onDone(); } catch (e) { setErr((e as Error).message); setBusy(false); }
  };
  useEffect(() => {
    const k = (e: KeyboardEvent) => { if (e.key === "Enter" && (e.ctrlKey || e.metaKey)) void send(); };
    window.addEventListener("keydown", k);
    return () => window.removeEventListener("keydown", k);
  });
  const changeText = (cid: string | null) => rv.changes.find((c) => c.id === cid)?.text;
  return (
    <Modal label="回复审核意见" width={600} onClose={onClose}>
      <Head icon="forum" title={`v${rv.version} · ${rv.status === "Returned" ? "被退回" : "在等审核"}`} sub={tt(`这次审核的来回 · ${rv.thread.length} 条`)} onClose={onClose} />
      <Body>
        <div style={css("max-height: 280px; overflow: auto; margin-top: 12px; display: flex; flex-direction: column; gap: 10px")}>
          {rv.thread.map((m, i) => (
            <div key={i} style={css("display: flex; gap: 10px")}>
              <span style={css("width: 26px; height: 26px; border-radius: 50%; background: var(--track); display: inline-flex; align-items: center; justify-content: center; font-weight: 600; font-size: 12px; flex: none")}>{m.by.slice(0, 1)}</span>
              <div style={css("min-width: 0")}>
                <div style={css("font-size: 11.5px; color: var(--muted)")}>
                  {tt(`${m.by} · ${({ submit: "提交", resubmit: "再提交", return: "退回", comment: "意见", reply: "回复" } as Record<string, string>)[m.kind] ?? m.kind} · ${clock(m.at)}${m.signed ? " · 签了名" : ""}`)}
                </div>
                {m.changeId ? <div style={css("font-size: 11.5px; color: var(--text-2)")}>{changeText(m.changeId)}</div> : null}
                <div style={css("font-size: 13px; line-height: 1.55")}>{m.text}</div>
              </div>
            </div>
          ))}
        </div>
        <Label text="你的回复" note={`记进这次审核${to ? `，${to}打开这个项目能看到` : ""}`} />
        <TextArea value={text} onChange={setText} label="你的回复" placeholder="比如：同意不动这一轮，我把这处放到下一版" minHeight={70} autoFocus />
        <div style={css("display: flex; align-items: center; gap: 8px; margin-top: 8px; font-size: 12px")}>
          <span className="muted">{tt("说的是哪一处")}</span>
          <select value={about} onChange={(e) => setAbout(e.target.value)} aria-label={tt("说的是哪一处")} style={css("height: 30px; border-radius: 8px; border: 1px solid var(--edge); background: #fff; max-width: 360px")}>
            <option value="">{tt("整体")}</option>
            {rv.changes.map((c) => <option key={c.id} value={c.id}>{c.text}</option>)}
          </select>
          <span style={css("flex: 1")}></span>
          <span className="muted">{tt("按 Ctrl + Enter 发送")}</span>
        </div>
        <ErrLine text={err} />
      </Body>
      <Note>{tt("回复不用签名。不会单独通知对方：他打开这个项目才看得到。")}</Note>
      <Foot>
        <button type="button" className="btn line" onClick={onClose}>{tt("先不回")}</button>
        <button type="button" className="btn primary" style={css("background: var(--text)")} disabled={busy || !text.trim()} onClick={() => void send()}>
          <span className="ms" aria-hidden="true" style={css("font-size: 18px;")}>{"send"}</span>{tt("发送回复")}
        </button>
      </Foot>
    </Modal>
  );
}
