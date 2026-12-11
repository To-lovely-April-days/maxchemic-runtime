import { useEffect, useMemo, useRef, useState } from "react";
import type { DeploymentDto, FlowDefinition, FlowNode } from "../api/types";
import { TERMINAL } from "../api/types";
import { api } from "../api/rest";
import { setRun, useLive, useTagSubscription } from "../api/live";
import { RunsStrip } from "./run/RunsStrip";
import { clock, duration, NONE } from "../app/format";
import { currentUser, go } from "../app/router";
import { Lock, leftText, remoteName, scopesText, useControl } from "../app/control";
import { openAskControl, secsLeft, useAskOpen } from "../app/ControlCard";
import { css } from "../design/css";
import { t as tt } from "../i18n";
import { activeOf, indexFlow, isActive, runLook, stepLook, type StepCtx } from "./run/model";
import { StepStrip } from "./run/StepStrip";
import { StepTable } from "./run/StepTable";
import { Curves } from "./run/Curves";
import { SidePanel } from "./run/SidePanel";
import { StopRunDialog } from "./run/StopDialog";
import { PauseAsk } from "./run/PauseAsk";
import { useFinishEstimate } from "../app/estimate";
import { P } from "../app/permissions";
import { Meta, Plate, Rnd, VSep } from "../design/eng";

/** 流程运行（#/run）：画板 Helm-FlowRun / Helm-FlowPause / Helm-FlowError。 */

function useNow(ms: number): number {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    const h = setInterval(() => setNow(Date.now()), ms);
    return () => clearInterval(h);
  }, [ms]);
  return now;
}

/** 步骤编号：「开始」是第 1 步，往后按步骤条上的顺序 */
export function numberSteps(nodes: FlowNode[]): Record<string, number> {
  const out: Record<string, number> = {};
  let k = 1;
  const walk = (seq: FlowNode[]) => {
    for (const n of seq) {
      out[n.nodeId] = ++k;
      if (n.kind === "loop" || n.kind === "hold") walk(n.body);
      else if (n.kind === "parallel") n.branches.forEach(walk);
      else if (n.kind === "if") { walk(n.then); walk(n.else); }
    }
  };
  walk(nodes);
  return out;
}

/** 状态牌：RUN / PAU / ERR / END / STP …（画板 Helm-RunEng 名字后面那块） */
function plateOf(st: string): { text: string; tone: "run" | "warn" | "err" | "idle" } {
  switch (st) {
    case "Running": case "Starting": case "Resuming": return { text: "RUN", tone: "run" };
    case "Pausing": case "Paused": return { text: "PAU", tone: "warn" };
    case "Recovering": return { text: "REC", tone: "warn" };
    case "Stopping": return { text: "STP", tone: "warn" };
    case "Error": return { text: "ERR", tone: "err" };
    case "Completed": return { text: "END", tone: "idle" };
    default: return { text: "STP", tone: "idle" };
  }
}

/** 页头 meta 里的一格，参数和原来的 Stat 一样 */
function MetaStat({ icon, name, value, color, title }: { icon: string; name: string; value: string; color?: string; title?: string }) {
  return <Meta icon={icon} name={name} color={color} title={title ? tt(title) : undefined}>{value}</Meta>;
}

export function FlowRun() {
  const [deployedFlow, setFlow] = useState<FlowDefinition | null>(null);
  const [deployment, setDeployment] = useState<DeploymentDto | null>(null);
  const [loaded, setLoaded] = useState(false);
  const [loadErr, setLoadErr] = useState<string | null>(null);

  const run = useLive((s) => s.run);
  const nodes = useLive((s) => s.nodes);
  const interactions = useLive((s) => s.interactions);
  const now = useNow(500);
  const latestRun = useRef(run);
  latestRun.current = run;

  // 部署的流程（换了版本再读一次；几个实验同时跑时别处可能部署了别的项目：每 5 s 看一眼部署换没换）
  const runVersion = run?.flowVersion ?? null;
  const [depKey, setDepKey] = useState<string | null>(null);
  useEffect(() => {
    let off = false;
    const h = setInterval(() => {
      api.deployment().then((d) => { if (!off) setDepKey(d ? `${d.projectId}:${d.flowVersion}:${d.deployedAt}` : null); }).catch(() => {});
    }, 5000);
    return () => { off = true; clearInterval(h); };
  }, []);
  useEffect(() => {
    let off = false;
    Promise.all([api.flow(), api.deployment()])
      .then(([f, d]) => { if (!off) { setFlow(f); setDeployment(d); setLoaded(true); setLoadErr(null); } })
      .catch((e: Error) => { if (!off) { setLoadErr(e.message); setLoaded(true); } });
    return () => { off = true; };
  }, [runVersion, depKey]);

  // 看的这次运行自己的流程（几个实验同时跑时，部署可能已经换成了别的项目）
  const [runFlow, setRunFlow] = useState<{ runId: string; flow: FlowDefinition | null } | null>(null);
  const runId = run?.runId ?? null;
  useEffect(() => {
    if (!runId) return;
    let off = false;
    api.runFlow(runId).then((f) => { if (!off) setRunFlow({ runId, flow: f }); }).catch(() => { if (!off) setRunFlow({ runId, flow: null }); });
    return () => { off = true; };
  }, [runId]);
  const flow = run && runFlow?.runId === run.runId && runFlow.flow ? runFlow.flow : deployedFlow;

  useTagSubscription(flow?.deviceIds ?? []);

  // 暂停的时间：Runtime 记着（run.pause.at）；旧的 Runtime 没有时，只有在这一页亲眼看到它停下才知道
  const [seenPausedAt, setPausedAt] = useState<number | null>(null);
  const pausedAt = run?.pause?.at ? new Date(run.pause.at).getTime() : seenPausedAt;
  const prevState = useRef<string | null>(null);
  useEffect(() => {
    const st = run?.state ?? null;
    const p = (s: string | null) => s === "Paused" || s === "Pausing";
    if (p(st) && prevState.current !== null && !p(prevState.current)) setPausedAt(Date.now());
    if (!p(st)) setPausedAt(null);
    prevState.current = st;
  }, [run?.state, run?.runId]);

  const info = useMemo(() => (flow ? indexFlow(flow) : {}), [flow]);
  const stepNo = useMemo(() => (flow ? numberSteps(flow.nodes) : {}), [flow]);
  // 运行的不是现在部署的这一版时，节点对不上：只按部署的流程画
  const sameFlow = !!run && !!flow && run.flowId === flow.flowId;
  const ctx: StepCtx = useMemo(() => {
    const r = sameFlow ? run : null;
    const ns = r ? nodes : {};
    const actives = activeOf(r, ns);
    const active = new Set(actives.map((a) => a.nodeId));
    const tops = actives.map((a) => info[a.nodeId]?.top).filter((x): x is number => x != null);
    return { run: r, nodes: ns, info, active, actives, activeTop: tops.length ? Math.min(...tops) : -1, live: true };
  }, [run, nodes, info, sameFlow]);

  // 开始 / 暂停 / 接着跑 / 停止
  const [busy, setBusy] = useState(false);
  const [actErr, setActErr] = useState<string | null>(null);
  const [confirmStop, setConfirmStop] = useState(false);
  const [askPause, setAskPause] = useState(false);
  const act = async (f: () => Promise<unknown>) => {
    setBusy(true);
    setActErr(null);
    try {
      const r = await f();
      // 推送可能比 REST 的返回先到：只有是新的一次运行时才用返回值，免得把新状态盖成旧的
      if (r && typeof r === "object" && "runId" in r && latestRun.current?.runId !== (r as { runId: string }).runId) setRun(r as never);
    } catch (e) {
      setActErr((e as Error).message);
    } finally {
      setBusy(false);
    }
  };
  useEffect(() => { if (!isActive(run)) setConfirmStop(false); }, [run]);
  useEffect(() => { if (run?.state !== "Running") setAskPause(false); }, [run?.state]);

  // 控制权（画板 Helm-FlowRemote / CtrlOn / CtrlField / CtrlWait）
  const control = useControl();
  const askOpen = useAskOpen();
  const [confirmTake, setConfirmTake] = useState(false);
  const cs = control.state;
  const remoteHolder = cs?.remote ?? null;
  useEffect(() => { if (!remoteHolder) setConfirmTake(false); }, [remoteHolder]);
  useEffect(() => { if (!control.can("Stop")) setConfirmStop(false); });

  // 「预计做完」（hook 放在提前 return 前面）
  const finish = useFinishEstimate(ctx.run, now);
  // 步骤用表还是步骤条（记在这台电脑上）
  const [view, setView] = useState<"table" | "strip">(() => {
    try { return localStorage.getItem("run.view") === "strip" ? "strip" : "table"; } catch { return "table"; }
  });
  const pickView = (v: "table" | "strip") => { setView(v); try { localStorage.setItem("run.view", v); } catch { /* 存不了就算了 */ } };
  if (!loaded) return <main className="page" style={css("flex: 1 1 auto; min-height: 0")}><div className="muted">{tt("正在读取…")}</div></main>;

  if (!flow) {
    return (
      <main className="page" style={css("flex: 1 1 auto; min-height: 0")}>
        <section className="card" style={css("flex: 1; display: flex; flex-direction: column; align-items: center; justify-content: center; gap: 12px; text-align: center")}>
          <span className="ms line" aria-hidden="true" style={css("font-size: 40px; color: var(--faint)")}>{"account_tree"}</span>
          <div style={css("font-size: 16px; font-weight: 600")}>{loadErr ? tt("读不到部署的流程") : tt("还没有部署流程")}</div>
          <div className="muted" style={css("font-size: 12.5px")}>{loadErr ?? tt("先在「我的项目」里选一个项目，部署到这台工作站")}</div>
          <button type="button" className="btn line" onClick={() => go("projects")}>
            <span className="ms" aria-hidden="true">{"folder_open"}</span>
            {tt("去我的项目")}
          </button>
        </section>
      </main>
    );
  }

  const r = ctx.run;
  const active = isActive(r);
  const look = runLook(r, interactions);
  const mine = r ? interactions.filter((i) => i.runId === r.runId) : [];
  const recovery = mine.some((i) => i.kind === "Recovery");
  const decision = mine.some((i) => i.kind === "ErrorDecision");
  const paused = r?.state === "Paused";
  const whyStart = control.why();
  const whyPause = control.why("PauseResume");
  const whyStop = control.why("Stop");
  const whyAsk = control.whyFor(P.ControlAsk);
  const whyTake = control.whyFor(P.ControlAnswer);
  const canStart = !active && !!deployment?.canRun && !busy && !whyStart;
  const remoteView = !control.isField; // 这台是远程
  const fieldLocked = control.isField && !!remoteHolder; // 现场，但控制在远程
  const pendingMine = cs?.request?.status === "Pending" && cs.request.terminalId === control.me?.terminalId ? cs.request : null;
  const holdLeft = remoteHolder ? (remoteHolder.untilRunEnds ? "到流程结束" : `还有 ${leftText(remoteHolder.until, now)}`) : "";
  const grantedBy = cs?.lastChange?.kind === "Granted" ? cs.lastChange.by : null;
  const pct = r && r.totalNodes > 0 ? Math.min(100, Math.round((r.completedNodes / r.totalNodes) * 100)) : 0;
  const startedMs = r ? new Date(r.startedAt).getTime() : 0;
  const endMs = r?.endedAt ? new Date(r.endedAt).getTime() : now;

  // 步骤面板上那行小字
  const ids = Object.keys(info);
  const looks = ids.map((id) => [id, stepLook(id, ctx)] as const);
  const total = ids.length + 1;
  const done = looks.filter(([, l]) => l === "done").length + (r ? 1 : 0);
  const running = looks.filter(([, l]) => l === "running" || l === "paused" || l === "retrying");
  const leaf = running.filter(([id]) => !running.some(([o]) => o !== id && info[o]?.path.startsWith(info[id].path + "/")));
  const failed = looks.find(([, l]) => l === "failed");
  let stepLine: string;
  if (!r) stepLine = `共 ${total} 步 · 还没开始`;
  else if (TERMINAL.includes(r.state) && Object.keys(ctx.nodes).length === 0) stepLine = "这次运行已经结束 · 运行记录里没有步骤（记录可能还没写完，或者数据库连不上）";
  else if (r.state === "Completed") stepLine = `都做完了 · 共 ${total} 步`;
  else if (failed) stepLine = `做完 ${done} 步 · 第 ${stepNo[failed[0]]} 步没做成 · 还剩 ${Math.max(0, total - done - 1)} 步`;
  else if (leaf.length) stepLine = `做完 ${done} 步 · ${paused ? "停在" : "正在"}第 ${leaf.map(([id]) => stepNo[id]).join("、")} 步 · 还剩 ${Math.max(0, total - done - leaf.length)} 步`;
  else stepLine = `做完 ${done} 步 · 还剩 ${Math.max(0, total - done)} 步`;

  const hint = recovery ? ["先在右边选", "从哪接着跑"] : decision ? ["先在右边选", "怎么处理"]
    : !r || !active ? (deployment && !deployment.canRun ? ["部署有问题", "现在不能开始"] : null) : null;
  const cantRunWhy = deployment && !deployment.canRun
    ? [...deployment.deviceErrors, ...deployment.diagnostics.filter((d) => d.severity === "Error").map((d) => (d.nodeName ? `「${d.nodeName}」${d.message}` : d.message))].join("\n")
    : "";

  const stepsHead = (
    <div style={css("display: flex; align-items: center; gap: 12px; margin-bottom: 8px; min-width: 0")}>
      <h3 style={css("margin: 0")}>{tt("步骤")}</h3>
      <span className="muted" style={css("font-size: 12px; min-width: 0; overflow: hidden; text-overflow: ellipsis; white-space: nowrap")} title={tt(stepLine)}>{tt(stepLine)}</span>
      <span style={css("flex: 1")}></span>
      {view === "strip" ? <span className="muted" style={css("font-size: 11.5px; margin-right: 6px; white-space: nowrap")}>{tt("设计时定好的，跑起来不能改")}</span> : null}
      <div className="seg" style={css("font-size: 12px; flex: none")}>
        {(["table", "strip"] as const).map((v) => (
          <button key={v} type="button" className={view === v ? "on" : ""} onClick={() => pickView(v)}
            style={css(view === v ? "background: var(--text); color: #fff; box-shadow: none" : "")}>{v === "table" ? tt("表") : tt("步骤条")}</button>
        ))}
      </div>
    </div>
  );

  return (
    <main className="page" style={css("flex: 1 1 auto; min-height: 0")}>
      <section className="card" style={css("display: flex; align-items: center; gap: 16px; flex: none")}>
        <button type="button" className="round line" title={tt("返回")} aria-label={tt("返回")} onClick={() => go("canvas")}>
          <span className="ms" aria-hidden="true" style={css("font-size: 20px;")}>{"arrow_back"}</span>
        </button>
        <div style={css("min-width: 230px; flex: 0 1 auto")}>
          <div className="muted" style={css("font-size: 11px")}>{tt("流程")} / {flow.projectName ?? deployment?.projectName ?? NONE}</div>
          <div style={css("display: flex; align-items: baseline; gap: 10px")}>
            <span style={css("font-size: 20px; font-weight: 600; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; max-width: 320px")}>{flow.name}</span>
            {r ? <Plate {...plateOf(r.state)} /> : null}
            <span style={css(`font-size: 13px; color: ${look.color}; font-weight: 600; white-space: nowrap`)}>{tt(look.text)}</span>
            {remoteView || fieldLocked ? (
              <span style={css("display: inline-flex; align-items: center; gap: 6px; height: 26px; padding: 0 10px 0 6px; border-radius: 99px; background: var(--track); font-size: 12px; color: var(--text-2); margin-left: 4px; align-self: center; white-space: nowrap")}>
                <span className="ms" aria-hidden="true" style={css("font-size: 15px; color: var(--text);")}>{control.holding ? "touch_app" : "visibility"}</span>
                {control.holding ? (
                  <>{tt("远程 · 你在控制 ·")}{" "}<b className="mono">{tt(holdLeft)}</b></>
                ) : fieldLocked && remoteHolder ? (
                  <>{tt(`控制在 ${remoteName(remoteHolder)} · 远程 ·`)}{" "}<b className="mono">{tt(holdLeft)}</b></>
                ) : tt("远程 · 只能看")}
              </span>
            ) : null}
          </div>
        </div>
        <VSep h={40} />
        <div style={css("display: grid; grid-template-columns: repeat(3, auto); column-gap: 24px; row-gap: 3px; min-width: 0")}>
          <Meta icon="play_circle" name="开始">{r ? clock(r.startedAt, true) : NONE}</Meta>
          <Meta icon="timer" name="已运行">{r ? duration(endMs - startedMs) : NONE}</Meta>
          {r?.endedAt ? <Meta icon="flag" name="结束">{clock(r.endedAt, true)}</Meta>
            : <Meta icon="flag" name="预计做完" color={finish?.late ? "#BA7517" : undefined} title={finish?.title ? tt(finish.title) : undefined}>{finish ? tt(finish.text) : NONE}</Meta>}
          <Meta icon="format_list_numbered" name="做完">{r && r.totalNodes > 0 ? `${r.completedNodes} / ${r.totalNodes} 步` : NONE}</Meta>
          <Meta icon="rule" name="要人确认" color={mine.length ? (decision ? "#C42626" : "#BA7517") : undefined}>{mine.length ? `${mine.length} 件` : tt("不用")}</Meta>
          <Meta icon="tag" name="运行号" title={r?.runId}>{r ? r.runId : NONE}</Meta>
          {r?.waiting ? (
            <MetaStat icon="hourglass_top" name="在等" color="#BA7517"
              value={`${r.waiting.deviceIds.map((id) => flow.deviceDisplayNames[id] ?? id).join("、")} · ${duration(now - new Date(r.waiting.since).getTime())}`}
              title={`${r.waiting.heldBy.length ? `现在${r.waiting.heldBy.includes("要人看") ? "设备要人看（设备属性里确认）" : `「${r.waiting.heldBy.join("」「")}」在用`}` : "马上轮到"} · 前面还有 ${r.waiting.ahead} 个${r.waiting.maxWaitSeconds ? ` · 最多等 ${Math.round(r.waiting.maxWaitSeconds / 60)} min` : ""}${r.waiting.urgent ? " · 急" : ""}`} />
          ) : null}
          {paused && pausedAt ? <MetaStat icon="pause_circle" name="已停" value={`${clock(new Date(pausedAt).toISOString())} 起 · ${duration(now - pausedAt)}`} color="#BA7517" /> : null}
        </div>
        <div style={css("width: 150px; flex: none")}>
          <div style={css("display: flex; justify-content: space-between; font-size: 11.5px; margin-bottom: 5px")}>
            <span style={css("color: var(--muted)")}>{tt("进度")}</span>
            <b className="mono">{r && r.totalNodes > 0 ? `${pct} %` : NONE}</b>
          </div>
          <div style={css("height: 6px; border-radius: 3px; background: var(--track); overflow: hidden")}>
            <div style={css(`width: ${pct}%; height: 100%; background: ${r?.state === "Error" ? "var(--red)" : paused ? "var(--amber)" : "var(--ind)"}`)}></div>
          </div>
        </div>
        <span style={css("flex: 1")}></span>
        <span style={css("width: 1px; height: 28px; background: var(--line); margin: 0 2px")}></span>
        {hint ? (
          <span style={css("font-size: 11.5px; color: var(--muted); text-align: right; line-height: 1.35")} title={cantRunWhy || undefined}>
            {tt(hint[0])}
            <br />
            {tt(hint[1])}
          </span>
        ) : null}
        {remoteView && !control.holding ? (
          <span style={css("font-size: 11.5px; color: var(--muted); text-align: right; line-height: 1.35; white-space: nowrap")}>
            {remoteHolder ? tt(`控制在 ${remoteName(remoteHolder)}`) : tt("控制在现场工作站")}
            <br />
            {remoteHolder ? tt("远程 · 你只能看") : cs?.fieldUser ? tt(cs.fieldUser) : tt("你只能看")}
          </span>
        ) : control.holding && remoteHolder ? (
          <span style={css("font-size: 11.5px; color: var(--muted); text-align: right; line-height: 1.35; white-space: nowrap")}>
            {tt(`${grantedBy ?? cs?.fieldUser ?? "现场"} ${clock(remoteHolder.since)} 同意的`)}
            <br />
            {tt("现场随时能收回")}
          </span>
        ) : fieldLocked ? (
          <span style={css("font-size: 11.5px; color: var(--muted); text-align: right; line-height: 1.35; white-space: nowrap")}>
            {tt("这台现在只能看")}
            <br />
            {tt("急停照常能用")}
          </span>
        ) : null}
        {confirmTake && remoteHolder ? (
          <>
            <span style={css("font-size: 12.5px; color: var(--text-2); white-space: nowrap")}>{tt(`收回后 ${remoteName(remoteHolder)} 只能看`)}</span>
            <button type="button" className="btn primary" style={css("background: var(--text)")} disabled={busy}
              onClick={() => void act(() => api.takeBackControl()).then(() => setConfirmTake(false))}>
              <span className="ms" aria-hidden="true">{"back_hand"}</span>
              {tt("马上收回")}
            </button>
            <button type="button" className="btn line" onClick={() => setConfirmTake(false)}>{tt("不收回")}</button>
          </>
        ) : (
          <>
            <div style={css("display: flex; gap: 16px; align-items: flex-start")}>
              {paused && r ? (
                <Rnd icon="play_arrow" label="接着跑" tone="primary" disabled={busy || recovery || decision || !!whyPause} locked={!!whyPause}
                  title={whyPause ? tt(whyPause) : undefined} onClick={() => void act(() => api.resumeRun(r.runId))} />
              ) : (
                <Rnd icon="play_arrow" label={r && !active ? "再跑一次" : "开始"} tone={active ? "line" : "primary"} disabled={!canStart} locked={!!whyStart}
                  title={whyStart ? tt(whyStart) : cantRunWhy || (active ? tt("正在运行") : undefined)}
                  onClick={() => void act(() => api.startRun({ deploymentVersion: deployment?.flowVersion ?? undefined }))} />
              )}
              <span style={css("position: relative; display: inline-flex")} onMouseDown={(e) => e.stopPropagation()}>
                <Rnd icon="pause" label="暂停" tone={r?.state === "Running" ? "primary" : "line"} disabled={busy || !r || r.state !== "Running" || !!whyPause} locked={!!whyPause}
                  title={whyPause ? tt(whyPause) : undefined} pressed={askPause} onClick={() => setAskPause((v) => !v)} />
                {askPause && r && r.state === "Running" ? (
                  <PauseAsk run={r} flow={flow} ctx={ctx} stepNo={stepNo} onClose={() => setAskPause(false)}
                    onDone={() => setAskPause(false)} />
                ) : null}
              </span>
              <Rnd icon="stop" label="停止" tone="danger" disabled={busy || !active || r?.state === "Stopping" || !!whyStop} locked={!!whyStop}
                title={whyStop ? tt(whyStop) : undefined} onClick={() => setConfirmStop(true)} />
            </div>
          </>
        )}
        {remoteView ? (
          control.holding ? (
            <button type="button" className="btn line" style={css("margin-left: 4px")} disabled={busy} onClick={() => void act(() => api.releaseControl())}>
              <span className="ms" aria-hidden="true" style={css("font-size: 18px;")}>{"undo"}</span>
              {tt("交回控制")}
            </button>
          ) : pendingMine ? (
            <button type="button" className="btn line" disabled style={css("margin-left: 4px; opacity: .7")}>
              <span className="ms" aria-hidden="true" style={css("font-size: 18px;")}>{"hourglass_top"}</span>
              {tt("等现场回应 ·")}{" "}
              <span className="mono">{`${secsLeft(pendingMine.deadline, now, pendingMine.requestedAt)} s`}</span>
            </button>
          ) : (
            <button type="button" className="btn line" disabled={!cs?.remoteAllowed || !!remoteHolder || !!whyAsk}
              title={whyAsk ? tt(whyAsk) : !cs?.remoteAllowed ? tt("这台 Runtime 没有开放远程控制") : remoteHolder ? tt(`控制在 ${remoteName(remoteHolder)}（远程），等他交回以后再申请`) : undefined}
              style={css(!cs?.remoteAllowed || remoteHolder || whyAsk ? "margin-left: 4px; opacity: .45; cursor: default" : askOpen ? "margin-left: 4px; box-shadow: inset 0 0 0 2px var(--text)" : "margin-left: 4px")}
              onClick={openAskControl}>
              <span className="ms" aria-hidden="true" style={css("font-size: 18px;")}>{"front_hand"}</span>
              {tt("申请控制")}
              <Lock on={!!whyAsk} />
            </button>
          )
        ) : fieldLocked && !confirmTake ? (
          <button type="button" className="btn primary" disabled={!!whyTake} title={whyTake ? tt(whyTake) : undefined}
            style={css(whyTake ? "background: var(--text); margin-left: 4px; opacity: .45; cursor: default" : "background: var(--text); margin-left: 4px")} onClick={() => setConfirmTake(true)}>
            <span className="ms" aria-hidden="true" style={css("font-size: 18px;")}>{whyTake ? "lock" : "back_hand"}</span>
            {tt("收回控制")}
          </button>
        ) : null}
        {r && !remoteView && !fieldLocked ? (
          <label className="mode" title={tt("跑起来以后不能切换")} style={css("margin-left: 6px; opacity: .6; cursor: default")}>
            <span className={r.simulation ? "msw" : "msw on"} aria-hidden="true"><span></span></span>
            {r.simulation ? tt("模拟") : tt("实际运行")}
          </label>
        ) : null}
      </section>
      {actErr ? (
        <div role="alert" style={css("flex: none; margin-top: -6px; display: flex; align-items: center; gap: 8px; padding: 8px 14px; border-radius: 10px; background: var(--red-wash); color: var(--red); font-size: 12.5px")}>
          <span className="ms" aria-hidden="true" style={css("font-size: 18px")}>{"error"}</span>
          <span style={css("flex: 1; white-space: pre-line")}>{actErr}</span>
          <button type="button" className="link" style={css("color: var(--red)")} onClick={() => setActErr(null)}>{tt("知道了")}</button>
        </div>
      ) : null}
      <RunsStrip shown={r ?? run} deployment={deployment} deployedFlow={deployedFlow} onError={setActErr} />
      {r?.waiting ? (
        <div style={css("flex: none; margin-top: -6px; display: flex; align-items: center; gap: 8px; padding: 9px 14px; border-radius: 10px; background: var(--amber-wash); font-size: 12.5px; color: var(--text-2)")}>
          <span className="ms" aria-hidden="true" style={css("font-size: 18px; color: #BA7517")}>{"hourglass_top"}</span>
          <span style={css("flex: 1")}>
            <b style={css("color: #BA7517")}>{tt(`「${r.waiting.step ?? "这一步"}」在等${r.waiting.deviceIds.map((id) => flow.deviceDisplayNames[id] ?? id).join("、")}`)}</b>
            {" · "}
            {tt(r.waiting.heldBy.includes("要人看") ? "设备要人看：在它的设备属性「几个实验怎么用」里确认以后才借得出去"
              : r.waiting.heldBy.length ? `现在「${r.waiting.heldBy.join("」「")}」在用` : "马上轮到")}
            {tt(` · 前面还有 ${r.waiting.ahead} 个 · 已等 ${duration(now - new Date(r.waiting.since).getTime())}`)}
            {r.waiting.maxWaitSeconds ? tt(` · 最多等 ${Math.round(r.waiting.maxWaitSeconds / 60)} min`) : ""}
            {r.waiting.urgent ? tt(" · 急") : ""}
          </span>
          <span className="muted" style={css("font-size: 11.5px")}>{tt("等的时候别的设备保持现在的样子")}</span>
        </div>
      ) : null}
      {run && !sameFlow ? (
        <div style={css("flex: none; margin-top: -6px; padding: 8px 14px; border-radius: 10px; background: var(--amber-wash); color: var(--amber-deep); font-size: 12.5px")}>
          {tt("上一次运行的是另一个流程（")}{run.flowName}{tt("），下面按现在部署的流程显示")}
        </div>
      ) : null}
      <div className="row" style={css("flex: 1 1 auto; min-height: 0; align-items: stretch")}>
        {view === "table" ? (
          <>
            <StepTable flow={flow} ctx={ctx} now={now} stepNo={stepNo} head={stepsHead} />
            <div style={css("flex: 1; min-width: 0; display: flex; flex-direction: column; min-height: 0")}>
              <Curves flow={flow} ctx={ctx} now={now} />
            </div>
          </>
        ) : (
          <div style={css("flex: 1; min-width: 0; display: flex; flex-direction: column; gap: 16px; min-height: 0")}>
            <section className="card" style={css("flex: none; padding-bottom: 14px")}>
              {stepsHead}
              <StepStrip flow={flow} ctx={ctx} now={now} pausedAt={pausedAt} />
            </section>
            <Curves flow={flow} ctx={ctx} now={now} />
          </div>
        )}
        <SidePanel flow={flow} ctx={ctx} now={now} pausedAt={pausedAt} stepNo={stepNo} onStop={() => setConfirmStop(true)}
          onPause={r?.state === "Running" && !whyPause ? () => setAskPause(true) : undefined}
          control={<ControlRows />} />
      </div>
      {confirmStop && r && active ? <StopRunDialog run={r} onClose={() => setConfirmStop(false)} /> : null}
    </main>
  );
}

/** 右边一栏底下：谁在控制 / 你 / 到 Runtime 的连接（画板 Helm-FlowRemote / CtrlOn / CtrlField） */
function ControlRows() {
  const control = useControl();
  const connection = useLive((s) => s.connection);
  const cs = control.state;
  if (!cs) return null;
  const remote = cs.remote;
  const until = remote ? (remote.untilRunEnds ? "到流程结束" : `到 ${clock(remote.until)}`) : "";
  const conn = connection === "online" ? "正常" : connection === "connecting" ? "正在连" : "断了";
  const connColor = connection === "online" ? undefined : "#BA7517";
  const me = currentUser() ?? "你";
  const rows: [string, string, string?][] = [];
  if (control.isField) {
    if (!remote) rows.push(["谁在控制", `这台工作站 · ${me}`]);
    else {
      rows.push(["谁在控制", `${remoteName(remote)} · ${remote.ip} · ${until}`]);
      rows.push(["给了他", scopesText(remote.scopes)]);
      if (!remote.connected) rows.push(["他那边", "断线了，20 s 没回来就自动交回这台", "#BA7517"]);
    }
  } else if (control.holding && remote) {
    rows.push(["谁在控制", `你 · ${me} · ${until}`]);
    rows.push(["现场", `${cs.fieldUser ?? "现场工作站"} · 只能看，随时能收回`]);
    rows.push(["到 Runtime 的连接", connection === "online" ? "正常 · 断了 20 s 就自动交回" : conn, connColor]);
  } else {
    rows.push(["谁在控制", remote ? `${remoteName(remote)} · 远程` : `现场工作站${cs.fieldUser ? ` · ${cs.fieldUser}` : ""}`]);
    rows.push(["你", `${me} · ${control.me?.isField === false ? "远程 · " : ""}只能看`]);
    rows.push(["到 Runtime 的连接", conn, connColor]);
  }
  return (
    <>
      {rows.map(([k, v, c]) => (
        <div key={k} style={css("display: flex; align-items: baseline; gap: 10px; padding: 7px 0; border-bottom: 1px solid var(--line-soft); font-size: 12.5px")}>
          <span style={css("color: var(--muted); white-space: nowrap")}>{tt(k)}</span>
          <span style={css("flex: 1")}></span>
          <span style={css(`color: ${c ?? "var(--text)"}; font-weight: 500; text-align: right`)}>{tt(v)}</span>
        </div>
      ))}
    </>
  );
}
