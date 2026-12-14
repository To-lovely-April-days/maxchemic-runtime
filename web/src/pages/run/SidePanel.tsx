import { useEffect, useState, type ReactNode } from "react";
import type { FlowDefinition, FlowNode, InteractionRequestDto, NotifyPauseBriefDto } from "../../api/types";
import { api } from "../../api/rest";
import { useLive } from "../../api/live";
import { clock, duration, num, NONE } from "../../app/format";
import { css } from "../../design/css";
import { t as tt } from "../../i18n";
import { C, commandText, currentIter, loopTotal, nextOf, nodeIcon, policyText, type StepCtx } from "./model";
import { StepIcon } from "./StepStrip";
import { useControl } from "../../app/control";
import { useMeanings } from "../../app/meanings";
import { StopRunDialog } from "./StopDialog";

/** 右边一栏：现在这一步（画板右侧卡片）、要人回复的请求、出错时怎么办、变量。 */

const ROW = "display: flex; align-items: baseline; gap: 10px; padding: 7px 0; border-bottom: 1px solid var(--line-soft); font-size: 12.5px";

function Row({ name, children, mono, color }: { name: string; children: ReactNode; mono?: boolean; color?: string }) {
  return (
    <div style={css(ROW)}>
      <span style={css("color: var(--muted); white-space: nowrap")}>{tt(name)}</span>
      <span style={css("flex: 1")}></span>
      <span className={mono ? "mono" : undefined} style={css(`color: ${color ?? "var(--text)"}; font-weight: ${mono ? 600 : 500}; text-align: right; min-width: 0; overflow-wrap: anywhere`)}>{children}</span>
    </div>
  );
}

function Heading({ title, note }: { title: string; note?: string }) {
  return (
    <div style={css("display: flex; align-items: baseline; gap: 8px; margin-top: 16px; padding-bottom: 2px")}>
      <span style={css("font-size: 13px; font-weight: 600")}>{tt(title)}</span>
      <span style={css("font-size: 11px; color: var(--muted)")}>{note ? tt(note) : null}</span>
    </div>
  );
}

function show(v: unknown): string {
  if (v === null || v === undefined || v === "") return NONE;
  if (typeof v === "number") return Number.isInteger(v) ? String(v) : num(v);
  if (typeof v === "boolean") return v ? "是" : "否";
  if (typeof v === "string") return v;
  try { return JSON.stringify(v); } catch { return String(v); }
}

const STOPPY = /^(stop|abort|safe-stop)$/;

/** 一个请求的几个选项按钮：默认的是实心主按钮，「停止」一类是安静的红字，其余是线框按钮 */
function Options({ req }: { req: InteractionRequestDto }) {
  const control = useControl();
  const whyRespond = control.why("Respond");
  const whyStop = control.why("Stop");
  const [busy, setBusy] = useState<string | null>(null);
  const [err, setErr] = useState<string | null>(null);
  // 「停止」「中止」「安全停止」算停止整个流程：要签名、写原因
  const [stopping, setStopping] = useState<string | null>(null);
  const run = useLive((s) => s.run);
  const pick = async (id: string) => {
    if (STOPPY.test(id)) {
      setStopping(id);
      return;
    }
    setBusy(id);
    setErr(null);
    try {
      await api.respond(req.interactionId, id);
    } catch (e) {
      setErr((e as Error).message);
      setBusy(null);
    }
  };
  const main = req.options.filter((o) => !STOPPY.test(o.id));
  const quiet = req.options.filter((o) => STOPPY.test(o.id));
  return (
    <div style={css("display: flex; flex-direction: column; gap: 8px; margin-top: 10px")}>
      {main.map((o) => (
        <button key={o.id} type="button" className={o.isDefault || o.id === req.defaultOptionId ? "btn primary" : "btn line"}
          style={css(o.isDefault || o.id === req.defaultOptionId ? "background: var(--text); justify-content: center" : "justify-content: center")}
          disabled={busy != null || !!whyRespond} title={whyRespond ? tt(whyRespond) : undefined} onClick={() => void pick(o.id)}>
          {whyRespond ? <span className="ms" aria-hidden="true" style={css("font-size: 15px")}>{"lock"}</span> : null}
          {busy === o.id ? tt("正在发送…") : o.label}
        </button>
      ))}
      {quiet.length ? (
        <div style={css("display: flex; justify-content: center; gap: 18px; padding-top: 2px")}>
          {quiet.map((o) => (
            <button key={o.id} type="button" className="link" style={css(whyStop ? "color: var(--faint); font-size: 12.5px; cursor: default" : "color: var(--red); font-size: 12.5px")}
              disabled={busy != null || !!whyStop} title={whyStop ? tt(whyStop) : undefined} onClick={() => void pick(o.id)}>
              <span className="ms" aria-hidden="true" style={css("font-size: 15px;")}>{whyStop ? "lock" : "stop_circle"}</span>
              {busy === o.id ? tt("正在发送…") : o.label}
            </button>
          ))}
        </div>
      ) : null}
      {err ? <div style={css("font-size: 12px; color: var(--red)")}>{err}</div> : null}
      {stopping && run && run.runId === req.runId ? (
        <StopRunDialog run={run} interactionId={req.interactionId} option={req.options.find((o) => o.id === stopping)} onClose={() => setStopping(null)} />
      ) : null}
    </div>
  );
}

/** 倒计时、等稳定、条件到了：一张浅灰的小卡 */
function AskCard({ req, now, flow }: { req: InteractionRequestDto; now: number; flow: FlowDefinition }) {
  const d = req.details ?? {};
  let body: ReactNode = null;
  if (req.kind === "Countdown" && req.deadline) {
    const end = new Date(req.deadline).getTime();
    const total = typeof d.seconds === "number" ? d.seconds * 1000 : end - new Date(req.createdAt).getTime();
    const left = Math.max(0, end - now);
    const pct = total > 0 ? Math.min(1, 1 - left / total) : 1;
    body = (
      <>
        <div style={css("display: flex; align-items: baseline; gap: 8px; margin-top: 8px")}>
          <span className="muted" style={css("font-size: 12px")}>{tt("还剩")}</span>
          <span className="mono" style={css("font-size: 22px; font-weight: 600")}>{countdown(left)}</span>
          <span style={css("flex: 1")}></span>
          <span className="muted mono" style={css("font-size: 11.5px")}>{clock(req.deadline, true)} {tt("到")}</span>
        </div>
        <div style={css("height: 3px; border-radius: 2px; background: var(--line); margin-top: 6px; overflow: hidden")}>
          <div style={{ ...css("height: 100%; background: var(--text)"), width: `${pct * 100}%` }}></div>
        </div>
      </>
    );
  } else if (req.kind === "StabilityWait" && typeof d.total === "number") {
    const stable = typeof d.stable === "number" ? d.stable : 0;
    const unstable = Array.isArray(d.unstable) ? (d.unstable as unknown[]).map(String) : [];
    body = (
      <div style={css("margin-top: 6px")}>
        <Row name="稳了" mono>{stable} / {d.total as number}</Row>
        {typeof d.elapsedSeconds === "number" ? <Row name="已经等了" mono>{duration((d.elapsedSeconds as number) * 1000)}{typeof d.timeoutSeconds === "number" ? ` / ${duration((d.timeoutSeconds as number) * 1000)}` : ""}</Row> : null}
        {unstable.length ? <Row name="还没稳">{unstable.join("、")}</Row> : null}
      </div>
    );
  } else if (req.kind === "SampleWait") {
    // 等样品到位：等了多久、最多等到几点
    const since = typeof d.since === "string" ? Date.parse(d.since) : new Date(req.createdAt).getTime();
    body = (
      <div style={css("margin-top: 6px")}>
        {typeof d.where === "string" ? <Row name="位置">{d.where}</Row> : null}
        <Row name="已经等了" mono>{duration(now - since)}</Row>
        <Row name="最多等到" mono>{req.deadline ? clock(req.deadline) : tt("一直等")}</Row>
      </div>
    );
  } else if (req.kind === "ConditionMet") {
    body = (
      <div style={css("margin-top: 6px")}>
        {d.condition != null ? <Row name="条件">{show(d.condition)}</Row> : null}
        {d.currentValue !== undefined ? <Row name="现在" mono>{show(d.currentValue)}</Row> : null}
      </div>
    );
  }
  const node = req.nodeId ? findNode(flow.nodes, req.nodeId) : null;
  return (
    <div style={css("background: var(--well); border-radius: 14px; padding: 12px 14px; margin-bottom: 12px")}>
      <div style={css("display: flex; align-items: center; gap: 8px")}>
        <span className="ms" aria-hidden="true" style={css("font-size: 18px; color: var(--text)")}>{req.kind === "Countdown" ? "timer" : req.kind === "StabilityWait" ? "balance" : req.kind === "SampleWait" ? "science" : "rule"}</span>
        <span style={css("font-size: 13px; font-weight: 600; flex: 1; min-width: 0")}>{req.title}</span>
        {node && node.displayName !== req.title ? <span className="muted" style={css("font-size: 11px; white-space: nowrap")}>{node.displayName}</span> : null}
      </div>
      <div style={css("font-size: 12px; color: var(--muted); margin-top: 2px; white-space: pre-line")}>{req.message}</div>
      {body}
      <Options req={req} />
    </div>
  );
}

function countdown(ms: number): string {
  const s = Math.ceil(ms / 1000);
  const m = Math.floor(s / 60);
  return `${String(m).padStart(2, "0")}:${String(s % 60).padStart(2, "0")}`;
}

export function findNode(nodes: FlowNode[], id: string): FlowNode | null {
  for (const n of nodes) {
    if (n.nodeId === id) return n;
    const kids = n.kind === "loop" || n.kind === "hold" ? [n.body] : n.kind === "parallel" ? n.branches : n.kind === "if" ? [n.then, n.else] : [];
    for (const k of kids) {
      const f = findNode(k, id);
      if (f) return f;
    }
  }
  return null;
}

type Props = {
  flow: FlowDefinition;
  ctx: StepCtx;
  now: number;
  pausedAt: number | null;
  stepNo: Record<string, number>;
  onStop: () => void;
  /** 打开「暂停这个流程？」（现在能暂停时才给） */
  onPause?: () => void;
  /** 谁在控制那几行（流程运行页给） */
  control?: ReactNode;
};

export function SidePanel({ flow, ctx, now, pausedAt, stepNo, onStop, onPause, control }: Props) {
  const ctl = useControl();
  const whyStop = ctl.why("Stop");
  const whyPause = ctl.why("PauseResume");
  const [noting, setNoting] = useState<string | null>(null);
  const [noteErr, setNoteErr] = useState<string | null>(null);
  const variables = useLive((s) => s.variables);
  const interactions = useLive((s) => s.interactions);
  const devices = useLive((s) => s.devices);
  const { run, nodes, info } = ctx;

  const mine = run ? interactions.filter((i) => i.runId === run.runId) : [];
  const recovery = mine.find((i) => i.kind === "Recovery") ?? null;
  const decision = mine.find((i) => i.kind === "ErrorDecision") ?? null;
  const asks = mine.filter((i) => i !== recovery && i !== decision);

  // 现在这一步：最里面那层正在做的节点
  const actives = [...ctx.actives].sort((a, b) => b.path.split("/").length - a.path.split("/").length);
  const leafActives = actives.filter((a) => !actives.some((o) => o !== a && o.path.startsWith(a.path + "/")));
  const isBox = (id: string) => ["loop", "if", "parallel"].includes(info[id]?.node.kind ?? "");
  const workingSteps = leafActives.filter((a) => !isBox(a.nodeId));
  const failedEv = Object.values(nodes).filter((e) => e.status === "Failed").sort((a, b) => b.at.localeCompare(a.at))[0] ?? null;

  let focusId: string | null = decision?.nodeId ?? null;
  if (!focusId && run?.state === "Error" && failedEv) focusId = failedEv.nodeId;
  if (!focusId && leafActives.length) focusId = leafActives[0].nodeId;
  const focus = focusId ? info[focusId]?.node ?? null : null;
  const focusActive = focusId ? ctx.actives.find((a) => a.nodeId === focusId) ?? null : null;
  const focusEv = focusId ? nodes[focusId] : undefined;
  const loopInfo = focusId ? info[focusId]?.loop ?? null : null;
  const iter = loopInfo ? currentIter(loopInfo.path, run, nodes) : null;
  const total = loopInfo ? loopTotal(loopInfo.node) : null;
  const paused = run?.state === "Paused" || run?.state === "Pausing";

  const deviceName = (id: string) => flow.deviceDisplayNames[id] ?? devices.find((d) => d.id === id)?.name ?? id;
  const smallLine = (n: FlowNode) => [
    stepNo[n.nodeId] ? `第 ${stepNo[n.nodeId]} 步` : null,
    n.kind === "deviceCommand" ? n.deviceName ?? deviceName(n.deviceId) : null,
    iter != null ? (total ? `第 ${iter + 1} / ${total} 遍` : `第 ${iter + 1} 遍`) : null,
  ].filter(Boolean).join(" · ");

  // ---- 头：图标 + 小字 + 名字 + 状态字 ----
  let head: { icon: ReactNode; small: string; title: string; state: string; color: string; bold?: boolean };
  const iconOf = (n: FlowNode | null, look: "running" | "paused" | "failed" | "done", fallback = "play_arrow") => {
    if (!n) return <StepIcon shape="dark" icon={fallback} look={look === "done" ? "done" : "running"} size={40} container />;
    const { icon, shape } = nodeIcon(n);
    return <StepIcon shape={shape === "dark" || shape === "diamond" ? "line" : shape} icon={icon} look={look} size={40} container={false} />;
  };
  if (recovery) {
    head = { icon: <StepIcon shape="line" icon="restart_alt" look="paused" size={40} container={false} />, small: tt("Runtime 重新打开了"), title: recovery.title, state: tt("等你选"), color: C.amber, bold: true };
  } else if (decision && focus) {
    head = { icon: iconOf(focus, "failed"), small: smallLine(focus), title: `${focus.displayName} 没做成`, state: tt("等你处理"), color: C.red, bold: true };
  } else if (!run) {
    head = { icon: iconOf(null, "running"), small: `${countSteps(flow.nodes)} 步`, title: tt("还没开始"), state: "", color: C.muted };
  } else if (run.state === "Error") {
    head = { icon: focus ? iconOf(focus, "failed") : <StepIcon shape="line" icon="error" look="failed" size={40} container={false} />, small: focus ? smallLine(focus) : "", title: focus ? `${focus.displayName} 没做成` : tt("出错了"), state: tt("出错了"), color: C.red, bold: true };
  } else if (run.state === "Completed") {
    head = { icon: iconOf(null, "done", "flag"), small: flow.name, title: tt("做完了"), state: "", color: C.ink };
  } else if (run.state === "Stopped") {
    head = { icon: <StepIcon shape="dark" icon="stop" look="cancelled" size={40} container />, small: flow.name, title: tt("已停止"), state: "", color: C.muted };
  } else if (paused) {
    // 暂停是在两步之间停：点暂停时正在做的那一步还会做完（循环、判断、同时做这些「框」不算一步）
    const finishing = workingSteps.length > 0 && run.state !== "Pausing";
    const manual = run.pause?.manual !== false;
    const lastDone = Object.values(nodes).filter((e) => e.status === "Succeeded" && info[e.nodeId] && !(info[e.nodeId].node.kind === "loop" || info[e.nodeId].node.kind === "if" || info[e.nodeId].node.kind === "parallel" || info[e.nodeId].node.kind === "hold"))
      .sort((a, b) => b.at.localeCompare(a.at))[0];
    const lastNode = lastDone ? info[lastDone.nodeId]?.node ?? null : null;
    const lastLoop = lastDone ? info[lastDone.nodeId]?.loop ?? null : null;
    const lastIter = lastLoop ? currentIter(lastLoop.path, run, nodes) : null;
    const lastTotal = lastLoop ? loopTotal(lastLoop.node) : null;
    head = {
      icon: <StepIcon shape="dark" icon="pause" look="paused" size={40} container />,
      small: finishing ? `「${workingSteps[0].displayName}」做完就停` : lastNode ? `${stepNo[lastNode.nodeId] ? `第 ${stepNo[lastNode.nodeId]} 步` : `「${lastNode.displayName}」`}做完后停的${lastIter != null ? ` · ${lastTotal ? `第 ${lastIter + 1} / ${lastTotal} 遍` : `第 ${lastIter + 1} 遍`}` : ""}` : "",
      title: run.state === "Pausing" ? tt("正在暂停") : manual ? tt("手动暂停了") : tt("暂停了"),
      state: run.state === "Pausing" || finishing ? tt("这一步做完就停") : tt("已暂停"), color: C.amber, bold: true,
    };
  } else if (focus) {
    head = { icon: iconOf(focus, "running"), small: smallLine(focus), title: focus.displayName, state: tt("正在做"), color: C.green };
  } else {
    head = { icon: iconOf(null, "running"), small: flow.name, title: run.state === "Stopping" ? tt("正在停止") : run.state === "Recovering" ? tt("等待恢复") : tt("正在开始"), state: "", color: C.muted };
  }

  const policyNode = focus ?? null;
  const policy = policyNode?.onError ?? flow.defaultErrorPolicy;
  const anyTrouble = Object.values(nodes).some((e) => e.status === "Failed" || e.status === "Retrying");

  const outputs = focusEv?.outputs && Object.keys(focusEv.outputs).length ? focusEv.outputs : null;
  const focusCmd = focus?.kind === "deviceCommand" ? focus : null;
  const meaning = useMeanings([focusCmd?.deviceId]);
  const varNames = [...new Set([...flow.variables.map((v) => v.name), ...Object.keys(variables)])];
  const flowDevices = flow.deviceIds.map((id) => ({ id, name: deviceName(id), dev: devices.find((d) => d.id === id) }));

  return (
    <section className="card" style={css("width: 360px; flex: none; display: flex; flex-direction: column; min-height: 0; overflow-y: auto")}>
      {asks.map((r) => <AskCard key={r.interactionId} req={r} now={now} flow={flow} />)}

      <div style={css("display: flex; align-items: center; gap: 12px; padding-bottom: 12px; border-bottom: 1px solid var(--line-soft)")}>
        {head.icon}
        <div style={css("flex: 1; min-width: 0")}>
          <div style={css("font-size: 11px; color: var(--muted)")}>{head.small}</div>
          <div style={css("font-size: 16px; font-weight: 600")}>{head.title}</div>
        </div>
        {head.state ? <span style={css(`font-size: 12px; color: ${head.color}; white-space: nowrap${head.bold ? "; font-weight: 600" : ""}`)}>{head.state}</span> : null}
      </div>

      {recovery ? (
        <>
          {typeof recovery.details?.savedAt === "string" ? <Row name="中断的时间" mono>{clock(recovery.details.savedAt as string, true)}</Row> : null}
          {Array.isArray(recovery.details?.interruptedNodes) ? (
            <Row name="当时正在做" color={C.amber}>{(recovery.details.interruptedNodes as unknown[]).length ? (recovery.details.interruptedNodes as unknown[]).map(String).join("、") : tt("两步之间")}</Row>
          ) : null}
          {typeof recovery.details?.completedNodes === "number" ? <Row name="当时做完" mono>{`${recovery.details.completedNodes} / ${recovery.details.totalNodes ?? NONE}`}</Row> : null}
          <div style={css("font-size: 12px; color: var(--text-2); margin-top: 10px; white-space: pre-line")}>{recovery.message}</div>
          <Heading title="从哪接着跑？" />
          <Options req={recovery} />
        </>
      ) : decision ? (
        <>
          <Row name="为什么" color={C.red}>{show(decision.details?.error ?? decision.message)}</Row>
          {focus?.kind === "deviceCommand" ? <Row name="要做的">{commandText(focus)}</Row> : null}
          {focusEv && focusEv.attempt > 1 ? <Row name="试了" mono>{`${focusEv.attempt} 次`}</Row> : null}
          <Row name="已经等了" mono color={C.red}>{duration(now - new Date(decision.createdAt).getTime())}</Row>
          <Heading title="怎么处理" />
          <Options req={decision} />
        </>
      ) : !run ? (
        <>
          <Row name="第一步">{flow.nodes[0]?.displayName ?? NONE}</Row>
          <Row name="用到的设备">{flow.deviceIds.map(deviceName).join("、") || NONE}</Row>
        </>
      ) : run.state === "Error" ? (
        <>
          <Row name="为什么" color={C.red}>{failedEv?.error ?? run.error ?? run.message ?? NONE}</Row>
          {run.message && run.message !== (failedEv?.error ?? run.error) ? <Row name="Runtime 说">{run.message}</Row> : null}
          {focus?.kind === "deviceCommand" ? <Row name="要做的">{commandText(focus)}</Row> : null}
          {failedEv && failedEv.attempt > 1 ? <Row name="试了" mono>{`${failedEv.attempt} 次`}</Row> : null}
          <Row name="停下的时间" mono>{clock(run.endedAt ?? failedEv?.at, true)}</Row>
          <Row name="用了" mono>{duration((run.endedAt ? new Date(run.endedAt).getTime() : now) - new Date(run.startedAt).getTime())}</Row>
        </>
      ) : run.state === "Completed" || run.state === "Stopped" ? (
        <>
          <Row name="开始" mono>{clock(run.startedAt, true)}</Row>
          <Row name={run.state === "Completed" ? "做完的时间" : "停下的时间"} mono>{clock(run.endedAt, true)}</Row>
          <Row name="用了" mono>{run.endedAt ? duration(new Date(run.endedAt).getTime() - new Date(run.startedAt).getTime()) : NONE}</Row>
          {run.message ? <Row name="说明">{run.message}</Row> : null}
        </>
      ) : paused ? (
        <>
          {run.pause?.manual !== false && (run.pause?.by || run.pause?.where) ? <Row name="谁停的">{[run.pause?.by, run.pause?.where].filter(Boolean).join(" · ")}</Row> : null}
          {pausedAt ? <Row name="停下的时间" mono>{clock(new Date(pausedAt).toISOString(), true)}</Row> : null}
          {pausedAt ? <Row name="已经停了" mono color={C.amber}>{duration(now - pausedAt)}</Row> : null}
          {run.pause?.reason ? <Row name="为什么">{run.pause.reason}</Row>
            : run.pause?.manual !== false ? <Row name="为什么" color={C.muted}>{tt("没写")}</Row>
            : run.message ? <Row name="为什么">{run.message}</Row> : null}
          {noting != null ? (
            <div style={css("padding: 8px 0; border-bottom: 1px solid var(--line-soft)")}>
              <div className="pv" style={css("height: 34px")}>
                <input autoFocus value={noting} maxLength={500} placeholder={tt("比如：取样看一下颜色")} aria-label={tt("为什么停")} onChange={(e) => setNoting(e.target.value)}
                  onKeyDown={(e) => { if (e.key === "Escape") setNoting(null); }} style={css("font-family: inherit; font-weight: 400; font-size: 12.5px")} />
              </div>
              {noteErr ? <div style={css("font-size: 11.5px; color: var(--red); margin-top: 4px")}>{noteErr}</div> : null}
              <div style={css("display: flex; gap: 12px; justify-content: flex-end; margin-top: 6px; font-size: 12px")}>
                <button type="button" className="link" style={css("color: var(--muted)")} onClick={() => setNoting(null)}>{tt("不写了")}</button>
                <button type="button" className="link" style={css("color: var(--text); font-weight: 600")} disabled={!noting.trim()}
                  onClick={() => { setNoteErr(null); api.setPauseReason(run.runId, noting.trim()).then(() => setNoting(null), (e: Error) => setNoteErr(e.message)); }}>{tt("记上")}</button>
              </div>
            </div>
          ) : null}
          <Heading title="现在各台设备在做什么" note={run.pause ? (run.pause.keepDevices ? "选了保持现在的样子" : "选了让设备暂停正在做的") : undefined} />
          {flowDevices.map(({ id, name, dev }) => <DeviceRow key={id} name={name} dev={dev} />)}
          <Heading title="接着跑" />
          {(() => {
            const lastDone = Object.values(nodes).filter((e) => e.status === "Succeeded" && info[e.nodeId] && !["loop", "if", "parallel"].includes(info[e.nodeId].node.kind))
              .sort((a, b) => b.at.localeCompare(a.at))[0];
            const loopOfLast = lastDone ? info[lastDone.nodeId]?.loop ?? null : null;
            const iterOfLast = loopOfLast ? currentIter(loopOfLast.path, run, nodes) : null;
            const from = workingSteps.length ? `「${workingSteps[0].displayName}」做完以后的下一步` : lastDone ? nextOf(lastDone.nodeId, info, iterOfLast) ?? tt("没有了，接着跑就做完") : null;
            return from ? <Row name="从哪开始">{from}</Row> : null;
          })()}
          <PauseRemind />
          {run.pause?.keepDevices === false ? <Row name="设备">{tt("接着跑时先恢复设备暂停的事，再往下走")}</Row> : null}
        </>
      ) : (
        <>
          {focusActive ? <Row name="开始" mono>{clock(focusActive.startedAt, true)}</Row> : null}
          {focusActive ? <Row name="已经" mono>{duration(now - new Date(focusActive.startedAt).getTime())}</Row> : null}
          {focus?.kind === "deviceCommand" ? <Row name="要做的">{commandText(focus)}</Row> : null}
          {outputs ? <Outputs outputs={outputs} meaning={(k, v) => meaning(focusCmd?.deviceId, focusCmd?.commandName, k, v)} /> : null}
          {leafActives.length > 1 ? <Row name="同时在做">{leafActives.slice(1).map((a) => a.displayName).join("、")}</Row> : null}
          {focusId ? <Row name="下一步">{nextOf(focusId, info, iter) ?? tt("没有了")}</Row> : null}
          {run.message ? <Row name="Runtime 说">{run.message}</Row> : null}
        </>
      )}

      {!recovery && !decision && run?.state !== "Completed" && run?.state !== "Stopped" ? (
        <>
          <Heading title="这些情况会自己停下" note={anyTrouble ? "这次碰到过" : "都还没碰到"} />
          <Cond title={policyNode ? `「${policyNode.displayName}」出错` : "某一步出错"} sub={policyText(policy)} tag={policyNode?.onError ? "" : "流程默认"} />
          <Cond title="Runtime 中途关了" sub="再打开时会问你从哪接着跑" />
        </>
      ) : null}

      {varNames.length ? (
        <>
          <Heading title="变量" note={run ? "" : "开始后才有值"} />
          {varNames.map((n) => <Row key={n} name={n} mono>{show(variables[n])}</Row>)}
        </>
      ) : null}

      <span style={css("flex: 1")}></span>
      <div style={css("padding-top: 12px")}>{control}</div>
      <div style={css("display: flex; align-items: center; gap: 14px; padding-top: 12px; font-size: 12.5px")}>
        {(paused || decision) && run ? (
          <>
            {paused && run.pause?.manual !== false && noting == null ? (
              <button type="button" className="link" style={css(whyPause ? "color: var(--faint); cursor: default" : "color: var(--text)")} disabled={!!whyPause}
                title={whyPause ? tt(whyPause) : tt("记进审计和这次运行的操作记录")} onClick={() => { setNoting(run.pause?.reason ?? ""); setNoteErr(null); }}>
                <span className="ms" aria-hidden="true" style={css("font-size: 15px;")}>{whyPause ? "lock" : "edit_note"}</span>
                {tt(run.pause?.reason ? "改一下为什么" : "补一句为什么")}
              </button>
            ) : null}
            <span style={css("flex: 1")}></span>
            <button type="button" className="link" style={css(whyStop ? "color: var(--faint); cursor: default" : "color: var(--red)")} onClick={onStop}
              disabled={!!whyStop} title={whyStop ? tt(whyStop) : undefined}>
              <span className="ms" aria-hidden="true" style={css("font-size: 15px;")}>{whyStop ? "lock" : "stop_circle"}</span>
              {tt("停掉整个流程")}
            </button>
          </>
        ) : run && !["Completed", "Stopped", "Error"].includes(run.state) ? (
          <>
            <button type="button" className="link" style={css("color: var(--text); opacity: .45; cursor: default")} disabled title={tt("还没做")}>
              <span className="ms" aria-hidden="true" style={css("font-size: 15px;")}>{ctl.canOperate ? "skip_next" : "lock"}</span>
              {tt("跳过这一步")}
            </button>
            <button type="button" className="link" style={css(onPause ? "color: var(--text)" : "color: var(--text); opacity: .45; cursor: default")} disabled={!onPause}
              title={onPause ? tt("在两步之间停：正在做的这一步做完就停") : whyPause ? tt(whyPause) : tt("现在不能暂停")} onMouseDown={(e) => e.stopPropagation()} onClick={() => onPause?.()}>
              <span className="ms" aria-hidden="true" style={css("font-size: 15px;")}>{ctl.canOperate ? "pause_circle" : "lock"}</span>
              {tt("做完这一步就暂停")}
            </button>
          </>
        ) : null}
      </div>
      {!ctl.isField || ctl.state?.remote ? (
        <div style={css("font-size: 11.5px; color: var(--faint); padding-top: 6px")}>
          {tt(ctl.isField ? "点「收回控制」马上收回，不用等对方同意。" : ctl.holding ? "只能做现场同意的那几件事，现场随时能收回。急停只在现场。" : "要操作先点上面「申请控制」，现场同意后才能用。急停只在现场。")}
        </div>
      ) : null}
    </section>
  );
}

function Cond({ title, sub, tag }: { title: string; sub: string; tag?: string }) {
  return (
    <div style={css("display: flex; gap: 10px; padding: 8px 0; border-bottom: 1px solid var(--line-soft); font-size: 12.5px")}>
      <span style={css("width: 7px; height: 7px; border-radius: 50%; background: #C9CDD3; margin-top: 6px; flex: none")}></span>
      <div style={css("flex: 1; min-width: 0")}>
        <div>{tt(title)}</div>
        <div style={css("font-size: 11.5px; color: var(--muted)")}>{tt(sub)}</div>
      </div>
      <span style={css("font-size: 11px; color: var(--faint); white-space: nowrap")}>{tag ? tt(tag) : null}</span>
    </div>
  );
}

const DEV_STATE: Record<string, [string, string]> = {
  Connected: ["#1D9E75", "连着"], Connecting: ["#BA7517", "正在连"], Reconnecting: ["#BA7517", "正在重连"],
  Disconnected: ["#C42626", "连不上"], Faulted: ["#C42626", "出故障了"],
};

function DeviceRow({ name, dev }: { name: string; dev: import("../../api/types").DeviceDto | undefined }) {
  const [color, text] = dev ? DEV_STATE[dev.state] ?? ["#C9CDD3", dev.state] : ["#C9CDD3", "不知道"];
  return (
    <div style={css("display: flex; align-items: baseline; gap: 8px; padding: 7px 0; border-bottom: 1px solid var(--line-soft); font-size: 12.5px")}>
      <span style={css(`width: 7px; height: 7px; border-radius: 50%; background: ${color}; flex: none; transform: translateY(-1px)`)}></span>
      <span style={css("color: var(--muted); white-space: nowrap")}>{name}</span>
      <span style={css("flex: 1")}></span>
      <span style={css(`color: ${color === "#1D9E75" ? "var(--text)" : color}; font-weight: 500; text-align: right`)}>{tt(text)}{dev?.lastError && dev.state !== "Connected" ? ` · ${dev.lastError}` : ""}</span>
    </div>
  );
}

function countSteps(nodes: FlowNode[]): number {
  let n = 0;
  for (const x of nodes) {
    n++;
    if (x.kind === "loop" || x.kind === "hold") n += countSteps(x.body);
    else if (x.kind === "parallel") x.branches.forEach((b) => (n += countSteps(b)));
    else if (x.kind === "if") n += countSteps(x.then) + countSteps(x.else);
  }
  return n;
}

/** 设备命令回来的结果：Message 是设备回的一句话，Status 是 OK 时不用再说 */
function Outputs({ outputs, meaning }: { outputs: Record<string, unknown>; meaning: (name: string, v: unknown) => string | undefined }) {
  return (
    <>
      {Object.entries(outputs).filter(([k, v]) => !(k === "Status" && v === "OK") && k !== "Message").map(([k, v]) => (
        <Row key={k} name={`上次读到 ${k}`} mono>{meaning(k, v) ?? show(v)}</Row>
      ))}
      {typeof outputs.Message === "string" ? <Row name="设备上次回">{outputs.Message}</Row> : null}
    </>
  );
}

/** 暂停中「停太久了」：设置 · 通知里勾了就写停超过几分钟提醒谁；没勾就只说不会自己接着跑。 */
function PauseRemind() {
  const [b, setB] = useState<NotifyPauseBriefDto | null>(null);
  // 一分钟看一次（停着的时候有人改了设置也跟上）
  useEffect(() => {
    const get = () => { api.notifyPauseBrief().then(setB, () => setB(null)); };
    get();
    const h = window.setInterval(get, 60000);
    return () => window.clearInterval(h);
  }, []);
  if (b && b.to.length)
    return <Row name={`停超过 ${b.minutes} min`}>{tt(`提醒${b.to.join("、")}，不会自己接着跑`)}</Row>;
  return <Row name="停多久都行">{tt(b ? "不会自己接着跑，要人点「接着跑」（停太久了不提醒：设置 · 通知里没勾）" : "不会自己接着跑，要人点「接着跑」")}</Row>;
}
