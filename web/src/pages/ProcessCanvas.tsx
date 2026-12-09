import { useCallback, useEffect, useState } from "react";
import { css } from "../design/css";
import { t as tt } from "../i18n";
import { api, ApiError } from "../api/rest";
import { setRun, useLive } from "../api/live";
import { TERMINAL, type CanvasLayoutDto, type DeploymentDto, type DeviceTypeDto, type FlowRunState } from "../api/types";
import { go } from "../app/router";
import { when } from "../app/format";
import { Library } from "./canvas/Library";
import { Stage } from "./canvas/Stage";

/**
 * 工艺画布（#/canvas，画板 Helm-MixCanvas）：显示已部署项目的工艺画布和实时读数。
 * 这一版只看不改：拖设备、画管道、撤销重做、删除、新建 / 另存为都还没做（按钮灰着）。
 */
type Loaded = { deployment: DeploymentDto | null; layout: CanvasLayoutDto | null };

const RUN_WORD: Partial<Record<FlowRunState, string>> = {
  Starting: "正在开始", Running: "已运行", Pausing: "正在暂停", Paused: "暂停中 · 已运行", Resuming: "正在继续",
  Stopping: "正在停止", Recovering: "正在恢复",
};

function hms(ms: number) {
  const s = Math.max(0, Math.floor(ms / 1000));
  const p = (x: number) => String(x).padStart(2, "0");
  return `${p(Math.floor(s / 3600))}:${p(Math.floor(s / 60) % 60)}:${p(s % 60)}`;
}

function message(e: unknown) {
  return e instanceof ApiError || e instanceof Error ? e.message : String(e);
}

export function ProcessCanvas() {
  const [data, setData] = useState<Loaded | null>(null);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [types, setTypes] = useState<DeviceTypeDto[] | null>(null);
  const [typesError, setTypesError] = useState<string | null>(null);
  const [libOpen, setLibOpen] = useState(true);
  const [zoom, setZoom] = useState(1);
  const [busy, setBusy] = useState<"start" | "pause" | "stop" | null>(null);
  const [actionError, setActionError] = useState<string | null>(null);
  const run = useLive((s) => s.run);
  const devices = useLive((s) => s.devices);
  const [now, setNow] = useState(() => Date.now());

  const load = useCallback(async () => {
    setLoadError(null);
    try {
      const [deployment, layout] = await Promise.all([api.deployment(), api.deployedCanvas()]);
      setData({ deployment, layout });
    } catch (e) {
      setLoadError(message(e));
    }
  }, []);

  useEffect(() => {
    void load();
    api.deviceTypes().then(setTypes, (e) => setTypesError(message(e)));
  }, [load]);

  const active = run != null && !TERMINAL.includes(run.state);
  useEffect(() => {
    if (!active) return;
    const t = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(t);
  }, [active]);

  if (loadError) {
    return (
      <main className="page" style={css("flex: 1 1 auto; min-height: 0; align-items: center; justify-content: center")}>
        <section className="card" style={css("display: flex; flex-direction: column; align-items: center; gap: 12px; padding: 32px 40px")}>
          <span className="ms line" aria-hidden="true" style={css("font-size: 32px; color: var(--faint)")}>{"link_off"}</span>
          <div>{`画布读不出来：${loadError}`}</div>
          <button type="button" className="btn line" onClick={() => void load()}>{tt("再试一次")}</button>
        </section>
      </main>
    );
  }
  if (!data) {
    return (
      <main className="page" style={css("flex: 1 1 auto; min-height: 0; align-items: center; justify-content: center")}>
        <div className="muted">{tt("正在读画布…")}</div>
      </main>
    );
  }
  if (!data.deployment || !data.layout) {
    return (
      <main className="page" style={css("flex: 1 1 auto; min-height: 0; align-items: center; justify-content: center")}>
        <section className="card" style={css("display: flex; flex-direction: column; align-items: center; gap: 12px; padding: 32px 40px; max-width: 460px; text-align: center")}>
          <span className="ms line" aria-hidden="true" style={css("font-size: 32px; color: var(--faint)")}>{"account_tree"}</span>
          <div style={css("font-size: 16px; font-weight: 600")}>{tt("还没有部署项目")}</div>
          <div className="muted">{tt("先在「我的项目」里选一个项目部署，这里就会显示它的工艺画布和设备读数。")}</div>
          <button type="button" className="btn primary" onClick={() => go("projects")}>
            <span className="ms" aria-hidden="true">{"folder_open"}</span>
            {tt("去我的项目")}
          </button>
        </section>
      </main>
    );
  }

  const { deployment, layout } = data;
  // 运行模式（实际 / 模拟）由部署时设备的模式决定，这里只显示：先看流程用到的设备，没有就看画布上的
  const flowDevices = devices.filter((d) => deployment.flowDeviceIds.includes(d.id));
  const modeDevices = flowDevices.length ? flowDevices : devices.filter((d) => layout.devices.some((c) => c.id === d.id));
  const allSim = modeDevices.length > 0 && modeDevices.every((d) => d.simulation);
  const canStart = deployment.canRun && !active && busy == null;
  const startWhy = active ? "流程正在运行" : !deployment.canRun ? "这个项目现在不能运行，原因见下面" : undefined;

  const start = async () => {
    setBusy("start");
    setActionError(null);
    try {
      const r = await api.startRun();
      setRun(r);
      go("run");
    } catch (e) {
      setActionError(`没能开始：${message(e)}`);
    } finally {
      setBusy(null);
    }
  };
  const act = async (kind: "pause" | "stop") => {
    if (!run) return;
    setBusy(kind);
    setActionError(null);
    try {
      setRun(kind === "pause" ? await api.pauseRun(run.runId) : await api.stopRun(run.runId));
    } catch (e) {
      setActionError(`${kind === "pause" ? "没能暂停" : "没能停止"}：${message(e)}`);
    } finally {
      setBusy(null);
    }
  };

  const problems = [...deployment.diagnostics.filter((d) => d.severity === "Error").map((d) => (d.nodeName ? `「${d.nodeName}」${d.message}` : d.message)), ...deployment.deviceErrors];

  return (
    <main className="page" style={css("flex: 1 1 auto; min-height: 0")}>
      <section className="card" style={css("display: flex; align-items: center; gap: 16px; flex: none")}>
        <div style={css("flex: 1; min-width: 0")}>
          <div className="muted" style={css("font-size: 11px")}>
            {tt("工艺设计 / ")}
            <a href="#/projects" style={css("color: inherit")}>{tt("我的项目")}</a>
          </div>{" "}
          <div style={css("display: flex; align-items: baseline; gap: 10px")}>
            <span style={css("font-size: 20px; font-weight: 600")}>{deployment.projectName ?? tt("（没有名字的项目）")}</span>{" "}
            <span className="muted" style={css("font-size: 12px")}>
              {`${layout.devices.length} 台设备 · ${layout.pipes.length} 段管道`}
              {active && run ? (
                <>
                  {` · ${RUN_WORD[run.state] ?? run.state} `}
                  <span className="mono">{hms(now - new Date(run.startedAt).getTime())}</span>
                </>
              ) : null}
            </span>
          </div>
          {actionError || problems.length ? (
            <div style={css("font-size: 12px; color: var(--red); margin-top: 4px")} role="alert">
              {actionError ?? problems.join("；")}
            </div>
          ) : null}
        </div>{" "}
        <button type="button" className="tbtn " disabled title={tt("还没做")}>
          <span className="tbtn-c">
            <span className="ms " aria-hidden="true" style={css("font-size: 18px;")}>{"note_add"}</span>
          </span>
          <span className="tbtn-l">{tt("新建")}</span>
        </button>
        <button type="button" className="tbtn " onClick={() => go("projects")} title={tt("去「我的项目」选一个")}>
          <span className="tbtn-c">
            <span className="ms " aria-hidden="true" style={css("font-size: 18px;")}>{"folder_open"}</span>
          </span>
          <span className="tbtn-l">{tt("打开")}</span>
        </button>
        <button type="button" className="tbtn " disabled title={tt("还没做")}>
          <span className="tbtn-c">
            <span className="ms " aria-hidden="true" style={css("font-size: 18px;")}>{"save_as"}</span>
          </span>
          <span className="tbtn-l">{tt("另存为")}</span>
        </button>{" "}
        <span style={css("width: 1px; height: 28px; background: var(--line); margin: 0 4px")}></span>{" "}
        <button type="button" className="orig" disabled={!canStart} title={startWhy} onClick={() => void start()}>
          <span className="od" style={css("background: var(--green)")}>
            <span className="ms" aria-hidden="true" style={css("font-size: 15px; color: #fff")}>{"play_arrow"}</span>
          </span>
          {busy === "start" ? tt("正在开始…") : tt("开启")}
        </button>
        <button type="button" className="orig" disabled={run?.state !== "Running" || busy != null} title={run?.state === "Running" ? undefined : tt("流程在运行时才能暂停")} onClick={() => void act("pause")}>
          <span className="od" style={css("background: var(--amber)")}>
            <span className="ms" aria-hidden="true" style={css("font-size: 15px; color: #fff")}>{"pause"}</span>
          </span>
          {tt("暂停")}
        </button>
        <button type="button" className="orig" disabled={!active || run?.state === "Stopping" || busy != null} title={active ? undefined : tt("现在没有在运行的流程")} onClick={() => void act("stop")}>
          <span className="od" style={css("background: var(--red)")}>
            <span className="ms" aria-hidden="true" style={css("font-size: 15px; color: #fff")}>{"stop"}</span>
          </span>
          {tt("停止")}
        </button>{" "}
        {modeDevices.length ? (
          <label className="mode" title={allSim ? tt("现在是模拟运行，不动真实设备。要换模式得重新部署项目") : tt("运行模式跟着部署走：要换模式得重新部署项目")} style={css("margin-left: 6px; cursor: default")}>
            <span className={allSim ? "msw" : "msw on"} aria-hidden="true"><span></span></span>
            {tt("实际运行")}
          </label>
        ) : null}
      </section>{" "}
      <div className="row" style={css("flex: 1 1 auto; min-height: 0; align-items: stretch")}>
        {libOpen ? (
          <Library types={types} error={typesError} onCollapse={() => setLibOpen(false)} />
        ) : null}{" "}
        <section className="card" aria-labelledby="h-cv" style={css("flex: 1; min-width: 0; display: flex; flex-direction: column; min-height: 0")}>
          <div style={css("display: flex; align-items: center; gap: 14px; margin-bottom: 12px")}>
            {!libOpen ? (
              <button type="button" className="round line" style={css("width: 32px; height: 32px")} title={tt("展开设备库")} aria-label={tt("展开设备库")} onClick={() => setLibOpen(true)}>
                <span className="ms line" aria-hidden="true" style={css("font-size: 18px;")}>{"left_panel_open"}</span>
              </button>
            ) : null}
            <h3 id="h-cv" style={css("margin: 0")}>{tt("工艺画布")}</h3>{" "}
            <span className="muted" style={css("font-size: 12px")}>{`${when(deployment.deployedAt)} 部署 · 读数是实时的`}</span>{" "}
            <span style={css("flex: 1")}></span>{" "}
            <button type="button" className="tbtn " disabled title={tt("还没做")}>
              <span className="tbtn-c">
                <span className="ms " aria-hidden="true" style={css("font-size: 18px;")}>{"undo"}</span>
              </span>
              <span className="tbtn-l">{tt("撤销")}</span>
            </button>
            <button type="button" className="tbtn " disabled title={tt("还没做")}>
              <span className="tbtn-c">
                <span className="ms " aria-hidden="true" style={css("font-size: 18px;")}>{"redo"}</span>
              </span>
              <span className="tbtn-l">{tt("重做")}</span>
            </button>
            <button type="button" className="tbtn danger" disabled title={tt("还没做")}>
              <span className="tbtn-c">
                <span className="ms " aria-hidden="true" style={css("font-size: 18px;")}>{"delete"}</span>
              </span>
              <span className="tbtn-l">{tt("删除")}</span>
            </button>{" "}
            <span style={css("width: 1px; height: 24px; background: var(--line)")}></span>{" "}
            <button type="button" className="tbtn " disabled title={tt("还没做")}>
              <span className="tbtn-c">
                <span className="ms " aria-hidden="true" style={css("font-size: 18px;")}>{"grid_view"}</span>
              </span>
              <span className="tbtn-l">{tt("工艺区")}</span>
            </button>
            <button type="button" className="tbtn " onClick={() => setZoom(1)} title={tt("把整张画布放进窗口")}>
              <span className="tbtn-c">
                <span className="ms " aria-hidden="true" style={css("font-size: 18px;")}>{"fit_screen"}</span>
              </span>
              <span className="tbtn-l">{tt("适应窗口")}</span>
            </button>
          </div>{" "}
          <Stage layout={layout} zoom={zoom} setZoom={setZoom} />
        </section>
      </div>
    </main>
  );
}
