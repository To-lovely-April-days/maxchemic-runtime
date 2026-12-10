import { useState } from "react";
import type { DeploymentDto, FlowDefinition, FlowRunDto } from "../../api/types";
import { api } from "../../api/rest";
import { focusRun, setRun, useActiveRuns, useLive } from "../../api/live";
import { useControl } from "../../app/control";
import { css } from "../../design/css";
import { t as tt } from "../../i18n";
import { runLook } from "./model";

/**
 * 运行页上面一条：几个实验同时在跑时，点哪个看哪个；部署的项目没在跑、设备又空着时，可以也开始它。
 * 每个实验只占自己用到的设备（开始时整个分给它，做完才放），名字后面写着它占着哪几台。
 */
export function RunsStrip({ shown, deployment, deployedFlow, onError }: {
  shown: FlowRunDto | null;
  deployment: DeploymentDto | null;
  deployedFlow: FlowDefinition | null;
  onError: (message: string | null) => void;
}) {
  const active = useActiveRuns();
  const devices = useLive((s) => s.devices);
  const interactions = useLive((s) => s.interactions);
  const control = useControl();
  const [busy, setBusy] = useState(false);

  const name = (id: string) => deployedFlow?.deviceDisplayNames[id] ?? devices.find((d) => d.id === id)?.name ?? id;
  const deployedRunning = !!deployedFlow && active.some((a) => a.flowId === deployedFlow.flowId);
  const canOffer = !!deployment?.canRun && !!deployedFlow && !deployedRunning && active.length > 0;
  // 只有一个在跑、看的就是它、也没别的可开始：不用这一条
  if (active.length === 0 || (active.length === 1 && shown?.runId === active[0].runId && !canOffer)) return null;

  // 部署的项目要用的设备被谁占着
  const busyWith = deployedFlow
    ? deployedFlow.deviceIds.flatMap((id) => {
      const owner = active.find((a) => a.deviceIds?.includes(id));
      return owner ? [{ id, owner }] : [];
    })
    : [];
  const busyWhy = busyWith.length
    ? [...new Set(busyWith.map((b) => b.owner.runId))].map((rid) => {
      const owner = busyWith.find((b) => b.owner.runId === rid)!.owner;
      return `${busyWith.filter((b) => b.owner.runId === rid).map((b) => name(b.id)).join("、")}正被「${owner.flowName}」用着`;
    }).join("；")
    : null;
  const whyStart = control.why() ?? busyWhy;

  const start = async () => {
    setBusy(true);
    onError(null);
    try {
      setRun(await api.startRun({ deploymentVersion: deployment?.flowVersion ?? undefined }));
    } catch (e) {
      onError((e as Error).message);
    } finally {
      setBusy(false);
    }
  };

  return (
    <section className="card" style={css("display: flex; align-items: center; gap: 10px; flex: none; padding: 10px 14px; flex-wrap: wrap")}>
      <span style={css("font-size: 13px; font-weight: 600; white-space: nowrap")}>{tt("同时在跑")}</span>
      <span className="muted" style={css("font-size: 12px; white-space: nowrap")}>{tt(`${active.length} 个 · 设备各用各的`)}</span>
      {active.map((r) => {
        const on = shown?.runId === r.runId;
        const look = runLook(r, interactions);
        const devs = (r.deviceIds ?? []).map(name);
        return (
          <button key={r.runId} type="button" onClick={() => void focusRun(r.runId)} aria-pressed={on}
            title={devs.length ? tt(`占着：${devs.join("、")}`) : tt("没用设备")}
            style={css(`display: inline-flex; align-items: center; gap: 8px; height: 34px; padding: 0 12px 0 10px; border-radius: 99px; max-width: 380px; background: ${on ? "#F2F3F6" : "#fff"}; box-shadow: inset 0 0 0 ${on ? "1.5px var(--text)" : "1px var(--edge)"}`)}>
            <span style={css(`width: 8px; height: 8px; border-radius: 50%; background: ${look.color}; flex: none`)}></span>
            <span style={css("font-size: 13px; font-weight: 600; white-space: nowrap; overflow: hidden; text-overflow: ellipsis")}>{r.flowName}</span>
            {devs.length ? <span className="muted" style={css("font-size: 12px; white-space: nowrap; overflow: hidden; text-overflow: ellipsis")}>{devs.join("、")}</span> : null}
            <span style={css(`font-size: 12px; color: ${look.color}; white-space: nowrap`)}>{tt(look.text)}</span>
          </button>
        );
      })}
      <span style={css("flex: 1")}></span>
      {canOffer ? (
        <>
          <span style={css("font-size: 12px; color: var(--text-2); white-space: nowrap")}>
            {tt("部署的")}「{deployedFlow!.name}」{busyWhy ? <span style={css("color: #BA7517")}>{" · "}{tt(busyWhy)}</span> : tt(" · 设备空着，可以一起跑")}
          </span>
          <button type="button" className="orig" disabled={busy || !!whyStart} title={whyStart ? tt(whyStart) : undefined}
            style={css(whyStart ? "opacity: .6" : undefined)} onClick={() => void start()}>
            <span className="od" style={css("background: var(--green)")}>
              <span className="ms" aria-hidden="true" style={css("font-size: 15px; color: #fff;")}>{"play_arrow"}</span>
            </span>
            {tt("也开始")}
          </button>
        </>
      ) : null}
    </section>
  );
}
