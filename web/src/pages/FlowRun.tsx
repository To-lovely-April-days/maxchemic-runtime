import { useEffect, useMemo, useRef, useState } from "react";
import type { DeploymentDto, FlowDefinition, FlowNode } from "../api/types";
import { TERMINAL } from "../api/types";
import { api } from "../api/rest";
import { setRun, useLive, useTagSubscription } from "../api/live";
import { clock, duration, NONE } from "../app/format";
import { go } from "../app/router";
import { css } from "../design/css";
import { t as tt } from "../i18n";
import { activeOf, indexFlow, isActive, runLook, stepLook, type StepCtx } from "./run/model";
import { StepStrip } from "./run/StepStrip";
import { Curves } from "./run/Curves";
import { SidePanel } from "./run/SidePanel";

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
function numberSteps(nodes: FlowNode[]): Record<string, number> {
  const out: Record<string, number> = {};
  let k = 1;
  const walk = (seq: FlowNode[]) => {
    for (const n of seq) {
      out[n.nodeId] = ++k;
      if (n.kind === "loop") walk(n.body);
      else if (n.kind === "parallel") n.branches.forEach(walk);
      else if (n.kind === "if") { walk(n.then); walk(n.else); }
    }
  };
  walk(nodes);
  return out;
}

const STAT_ROW = "display: flex; align-items: center; gap: 6px";

function Stat({ icon, name, value, color }: { icon: string; name: string; value: string; color?: string }) {
  return (
    <div style={css(STAT_ROW)}>
      <span className="ms line" aria-hidden="true" style={css("font-size: 16px; color: var(--muted);")}>{icon}</span>
      <span className="muted">{tt(name)}</span>
      <b className="mono" style={css(`color: ${color ?? "var(--text)"}`)}>{value}</b>
    </div>
  );
}

export function FlowRun() {
  const [flow, setFlow] = useState<FlowDefinition | null>(null);
  const [deployment, setDeployment] = useState<DeploymentDto | null>(null);
  const [loaded, setLoaded] = useState(false);
  const [loadErr, setLoadErr] = useState<string | null>(null);

  const run = useLive((s) => s.run);
  const nodes = useLive((s) => s.nodes);
  const interactions = useLive((s) => s.interactions);
  const now = useNow(500);
  const latestRun = useRef(run);
  latestRun.current = run;

  // 部署的流程（换了版本再读一次）
  const runVersion = run?.flowVersion ?? null;
  useEffect(() => {
    let off = false;
    Promise.all([api.flow(), api.deployment()])
      .then(([f, d]) => { if (!off) { setFlow(f); setDeployment(d); setLoaded(true); setLoadErr(null); } })
      .catch((e: Error) => { if (!off) { setLoadErr(e.message); setLoaded(true); } });
    return () => { off = true; };
  }, [runVersion]);

  useTagSubscription(flow?.deviceIds ?? []);

  // 暂停的时间：只有在这一页亲眼看到它停下才知道
  const [pausedAt, setPausedAt] = useState<number | null>(null);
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
  const canStart = !active && !!deployment?.canRun && !busy;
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
  else if (TERMINAL.includes(r.state) && Object.keys(ctx.nodes).length === 0) stepLine = "这次运行已经结束 · 每一步的情况要页面开着时才看得到";
  else if (r.state === "Completed") stepLine = `都做完了 · 共 ${total} 步`;
  else if (failed) stepLine = `做完 ${done} 步 · 第 ${stepNo[failed[0]]} 步没做成 · 还剩 ${Math.max(0, total - done - 1)} 步`;
  else if (leaf.length) stepLine = `做完 ${done} 步 · ${paused ? "停在" : "正在"}第 ${leaf.map(([id]) => stepNo[id]).join("、")} 步 · 还剩 ${Math.max(0, total - done - leaf.length)} 步`;
  else stepLine = `做完 ${done} 步 · 还剩 ${Math.max(0, total - done)} 步`;

  const hint = recovery ? ["先在右边选", "从哪接着跑"] : decision ? ["先在右边选", "怎么处理"]
    : !r || !active ? (deployment && !deployment.canRun ? ["部署有问题", "现在不能开始"] : null) : null;
  const cantRunWhy = deployment && !deployment.canRun
    ? [...deployment.deviceErrors, ...deployment.diagnostics.filter((d) => d.severity === "Error").map((d) => (d.nodeName ? `「${d.nodeName}」${d.message}` : d.message))].join("\n")
    : "";

  return (
    <main className="page" style={css("flex: 1 1 auto; min-height: 0")}>
      <section className="card" style={css("display: flex; align-items: center; gap: 16px; flex: none")}>
        <button type="button" className="round line" title={tt("返回")} aria-label={tt("返回")} onClick={() => go("canvas")}>
          <span className="ms" aria-hidden="true" style={css("font-size: 20px;")}>{"arrow_back"}</span>
        </button>
        <div style={css("min-width: 0")}>
          <div className="muted" style={css("font-size: 11px")}>{tt("流程")} / {flow.projectName ?? deployment?.projectName ?? NONE}</div>
          <div style={css("display: flex; align-items: baseline; gap: 10px")}>
            <span style={css("font-size: 20px; font-weight: 600; white-space: nowrap")}>{flow.name}</span>
            <span style={css(`font-size: 13px; color: ${look.color}; font-weight: 600; white-space: nowrap`)}>{tt(look.text)}</span>
            {r ? (
              <span className="muted mono" style={css("font-size: 12px; white-space: nowrap")}>
                {clock(r.startedAt)} {tt("开始")}
                {pausedAt ? ` · ${clock(new Date(pausedAt).toISOString())} ${tt("停下")}` : ""}
                {r.endedAt ? ` · ${clock(r.endedAt)} ${tt("结束")}` : ""}
              </span>
            ) : null}
          </div>
        </div>
        <span style={css("flex: 1")}></span>
        <div style={css("font-size: 12px; line-height: 1.75")}>
          <Stat icon="donut_large" name="进度" value={r && r.totalNodes > 0 ? `${Math.min(100, Math.round((r.completedNodes / r.totalNodes) * 100))}%` : NONE} />
          <Stat icon="timer" name="已运行" value={r ? duration(endMs - startedMs) : NONE} />
        </div>
        <div style={css("font-size: 12px; line-height: 1.75; margin-right: 8px")}>
          {paused && pausedAt ? <Stat icon="pause_circle" name="已停" value={duration(now - pausedAt)} color="#BA7517" /> : null}
          <Stat icon="rule" name="要人确认" value={mine.length ? `${mine.length} 件` : tt("不用")} color={mine.length ? (decision ? "#C42626" : "#BA7517") : undefined} />
        </div>
        <span style={css("width: 1px; height: 28px; background: var(--line); margin: 0 2px")}></span>
        {hint ? (
          <span style={css("font-size: 11.5px; color: var(--muted); text-align: right; line-height: 1.35")} title={cantRunWhy || undefined}>
            {tt(hint[0])}
            <br />
            {tt(hint[1])}
          </span>
        ) : null}
        {confirmStop && r ? (
          <>
            <button type="button" className="btn primary" style={css("background: var(--red)")} disabled={busy}
              onClick={() => void act(() => api.stopRun(r.runId)).then(() => setConfirmStop(false))}>
              <span className="ms" aria-hidden="true">{"stop"}</span>
              {tt("停止这次运行")}
            </button>
            <button type="button" className="btn line" onClick={() => setConfirmStop(false)}>{tt("不停")}</button>
          </>
        ) : (
          <>
            {paused && r ? (
              <button type="button" className="orig" disabled={busy || recovery || decision} onClick={() => void act(() => api.resumeRun(r.runId))}>
                <span className="od" style={css("background: var(--green)")}>
                  <span className="ms" aria-hidden="true" style={css("font-size: 15px; color: #fff;")}>{"play_arrow"}</span>
                </span>
                {tt("接着跑")}
              </button>
            ) : (
              <button type="button" className="orig" disabled={!canStart} title={cantRunWhy || (active ? tt("正在运行") : undefined)}
                onClick={() => void act(() => api.startRun())}>
                <span className="od" style={css("background: var(--green)")}>
                  <span className="ms" aria-hidden="true" style={css("font-size: 15px; color: #fff;")}>{"play_arrow"}</span>
                </span>
                {r && !active ? tt("再跑一次") : tt("开始")}
              </button>
            )}
            <button type="button" className="orig" disabled={busy || !r || r.state !== "Running"} onClick={() => r && void act(() => api.pauseRun(r.runId))}>
              <span className="od" style={css("background: var(--amber)")}>
                <span className="ms" aria-hidden="true" style={css("font-size: 15px; color: #fff;")}>{"pause"}</span>
              </span>
              {tt("暂停")}
            </button>
            <button type="button" className="orig" disabled={busy || !active || r?.state === "Stopping"} onClick={() => setConfirmStop(true)}>
              <span className="od" style={css("background: var(--red)")}>
                <span className="ms" aria-hidden="true" style={css("font-size: 15px; color: #fff;")}>{"stop"}</span>
              </span>
              {tt("停止")}
            </button>
          </>
        )}
        {r ? (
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
      {run && !sameFlow ? (
        <div style={css("flex: none; margin-top: -6px; padding: 8px 14px; border-radius: 10px; background: var(--amber-wash); color: var(--amber-deep); font-size: 12.5px")}>
          {tt("上一次运行的是另一个流程（")}{run.flowName}{tt("），下面按现在部署的流程显示")}
        </div>
      ) : null}
      <div className="row" style={css("flex: 1 1 auto; min-height: 0; align-items: stretch")}>
        <div style={css("flex: 1; min-width: 0; display: flex; flex-direction: column; gap: 16px; min-height: 0")}>
          <section className="card" style={css("flex: none; padding-bottom: 14px")}>
            <div style={css("display: flex; align-items: center; gap: 12px; margin-bottom: 8px")}>
              <h3 style={css("margin: 0")}>{tt("步骤")}</h3>
              <span className="muted" style={css("font-size: 12px")}>{tt(stepLine)}</span>
              <span style={css("flex: 1")}></span>
              <span className="muted" style={css("font-size: 11.5px; margin-right: 6px")}>{tt("设计时定好的，跑起来不能改")}</span>
              <div className="seg" style={css("font-size: 12px")}>
                <button type="button" className="on" style={css("background: var(--text); color: #fff; box-shadow: none")}>{tt("步骤条")}</button>
                <button type="button" disabled title={tt("还没做")} style={css("opacity: .5; cursor: default")}>{tt("泳道")}</button>
              </div>
            </div>
            <StepStrip flow={flow} ctx={ctx} now={now} pausedAt={pausedAt} />
          </section>
          <Curves flow={flow} ctx={ctx} now={now} />
        </div>
        <SidePanel flow={flow} ctx={ctx} now={now} pausedAt={pausedAt} stepNo={stepNo} onStop={() => setConfirmStop(true)} />
      </div>
    </main>
  );
}
