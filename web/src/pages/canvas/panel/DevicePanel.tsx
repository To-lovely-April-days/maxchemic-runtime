import { useCallback, useEffect, useRef, useState } from "react";
import { css } from "../../../design/css";
import { t as tt } from "../../../i18n";
import { api } from "../../../api/rest";
import { useLive, useRuntimeLost } from "../../../api/live";
import type { CanvasDeviceDto, CommandParameterDto, DeviceTypeDto } from "../../../api/types";
import { deviceIcon, deviceImage } from "../../../app/deviceImages";
import { deviceParams, type Canvas, type DisplayOptions } from "../../../canvas/archive";
import { connSummary, DOT, paramValue, protocolOf, stateText } from "./common";
import { ShowTab } from "./ShowTab";
import { DebugTab } from "./DebugTab";
import { ConnTab, type SaveParams } from "./ConnTab";
import { ScreenTab } from "./ScreenTab";
import { UsageTab } from "./UsageTab";
import { useControl } from "../../../app/control";
import { P } from "../../../app/permissions";

/**
 * 设备面板（画板 Helm-DevShow / Helm-DevDebug / Helm-DevConn / Helm-DevScreen）：盖在工艺画布上的对话框。
 * 从选中设备的小卡片「设备面板」、或双击设备画打开。四页：画布上显示 / 调试 / 连接设置 / 设备屏幕。
 * 切页时各页填了一半的东西留着（几页都挂着，只是藏起来）。Esc 关。
 */
export type PanelTab = "show" | "debug" | "conn" | "screen" | "usage";
const TABS: { key: PanelTab; name: string }[] = [
  { key: "show", name: "画布上显示" }, { key: "debug", name: "调试" }, { key: "conn", name: "连接设置" }, { key: "screen", name: "设备屏幕" }, { key: "usage", name: "几个实验怎么用" },
];

export type PanelProps = {
  d: CanvasDeviceDto;
  type: DeviceTypeDto | undefined;
  canvas: Canvas;
  /** 哪个项目的画布（不部署也能调试：按这个项目里存着的设置把设备建出来） */
  projectId: string | null;
  /** 这个项目正部署着 */
  deployed: boolean;
  /** 画布上还有没保存的改动 */
  dirty: boolean;
  /** 能不能顺手重新部署（部署着、没有流程在跑）；不能时是为什么 */
  redeploy: { ok: boolean; why: string | null };
  tab: PanelTab;
  onTab: (t: PanelTab) => void;
  onClose: () => void;
  onSaveDisplay: (opts: DisplayOptions) => void;
  onSaveParams: SaveParams;
};

export function DevicePanel(props: PanelProps) {
  const { d, type, canvas, deployed, projectId, dirty, tab, onTab, onClose } = props;
  const devices = useLive((s) => s.devices);
  const lost = useRuntimeLost();
  const whyControl = useControl().why(undefined, P.DeviceOperate);
  // 不部署也能调试：打开面板时让 Runtime 按项目里存着的设置把这台设备建出来（已经有、设置一样就不动）
  const [loaded, setLoaded] = useState<{ ok: boolean; busy: boolean; error: string | null; note: string | null }>({ ok: false, busy: false, error: null, note: null });
  const ensure = useCallback(async () => {
    if (!projectId || whyControl) return;
    setLoaded((x) => ({ ...x, busy: true }));
    try {
      const r = await api.loadDevice(d.id, projectId);
      setLoaded({ ok: true, busy: false, error: null, note: r.note });
    } catch (e) {
      setLoaded({ ok: false, busy: false, error: e instanceof Error ? e.message : String(e), note: null });
    }
  }, [d.id, projectId, whyControl]);
  // 画布存好以后再试一次（刚拖上来的设备要等存好 Runtime 才看得到）
  useEffect(() => { void ensure(); }, [ensure, dirty]);
  // 部署着的项目、或者刚按这个项目建出来的，才算这台设备「在线」（别的项目里同一个 ID 的设备不算）
  const usable = deployed || loaded.ok;
  const live = usable ? devices.find((x) => x.id === d.id) : undefined;
  const [modeBusy, setModeBusy] = useState(false);
  const [modeError, setModeError] = useState<string | null>(null);
  const setMode = async (simulation: boolean) => {
    if (!live || live.simulation === simulation || modeBusy) return;
    setModeBusy(true);
    setModeError(null);
    try {
      await api.setDeviceSimulation(d.id, simulation);
    } catch (e) {
      setModeError(e instanceof Error ? e.message : String(e));
    } finally {
      setModeBusy(false);
    }
  };
  const [now, setNow] = useState(() => Date.now());
  const [typeParams, setTypeParams] = useState<CommandParameterDto[] | null>(null);
  const [typeParamsError, setTypeParamsError] = useState<string | null>(null);
  const [current, setCurrent] = useState<Record<string, string> | null>(null);
  const box = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const t = setInterval(() => setNow(Date.now()), 15000);
    return () => clearInterval(t);
  }, []);

  useEffect(() => {
    if (!d.typeName) return;
    api.typeParameters(d.typeName).then(setTypeParams, (e) => setTypeParamsError(e instanceof Error ? e.message : String(e)));
  }, [d.typeName]);

  const liveId = live?.id ?? null;
  const reloadCurrent = () => {
    if (!liveId) { setCurrent(null); return; }
    api.deviceParameters(liveId).then(
      (ps) => setCurrent(Object.fromEntries(ps.map((p) => [p.name, p.default ?? ""]))),
      () => setCurrent(null),
    );
  };
  // eslint-disable-next-line react-hooks/exhaustive-deps
  useEffect(reloadCurrent, [liveId]);

  // 打开时把焦点放进对话框，关的时候还给原来的地方；Esc 关
  useEffect(() => {
    const before = document.activeElement as HTMLElement | null;
    box.current?.focus();
    return () => before?.focus?.();
  }, []);
  useEffect(() => {
    const key = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        e.preventDefault();
        e.stopPropagation();
        onClose();
      }
    };
    window.addEventListener("keydown", key, true);
    return () => window.removeEventListener("keydown", key, true);
  }, [onClose]);
  // Tab 键不跑出对话框
  const trap = (e: React.KeyboardEvent) => {
    if (e.key !== "Tab" || !box.current) return;
    const els = [...box.current.querySelectorAll<HTMLElement>("button:not([disabled]), input:not([disabled]), select:not([disabled]), [tabindex]:not([tabindex='-1'])")]
      .filter((el) => el.offsetParent !== null);
    if (!els.length) return;
    const first = els[0], last = els[els.length - 1];
    if (e.shiftKey && (document.activeElement === first || document.activeElement === box.current)) { e.preventDefault(); last.focus(); }
    else if (!e.shiftKey && document.activeElement === last) { e.preventDefault(); first.focus(); }
  };

  const saved = deviceParams(canvas, d.id);
  const values: Record<string, string> = current ?? Object.fromEntries((typeParams ?? []).map((p) => [p.name, paramValue(p, saved)]));
  const sub = [type?.name ?? d.typeName, protocolOf(d.typeName)].filter(Boolean).join(" · ");
  const conn = connSummary(values);
  const img = deviceImage(d.typeName);
  const dot = lost ? "var(--faint)" : live ? DOT[live.state] : "var(--faint)";
  const word = lost ? tt("和 Runtime 失联") : live ? stateText(live, now) : loaded.busy ? tt("正在把设备建出来…") : tt("Runtime 里还没有这台设备");
  // 没建出来时说为什么；建出来了但有话要说（按已部署的设置在用）也说
  const hint = modeError ?? (live ? loaded.note : whyControl ? `${whyControl}：不能把设备建出来调试` : loaded.error);

  return (
    <div className="scrim" style={css("position: fixed; z-index: 50; padding: 20px")} onPointerDown={(e) => { if (e.target === e.currentTarget) onClose(); }}>
      <div ref={box} className="dlgx dlg-in" role="dialog" aria-modal="true" aria-labelledby="dp-h" tabIndex={-1} onKeyDown={trap}
        style={css("max-width: calc(100vw - 40px); max-height: calc(100vh - 40px); outline: none")}>
        <div style={css("display: flex; align-items: center; gap: 14px; padding: 18px 22px 0")}>
          <span style={css("width: 56px; height: 56px; border-radius: 50%; background: #fff; box-shadow: inset 0 0 0 1.5px var(--edge); display: flex; align-items: center; justify-content: center; flex: none")}>
            {img ? <img src={img} alt="" style={css("max-width: 42px; max-height: 38px; object-fit: contain")} />
              : <span className="ms line" aria-hidden="true" style={css("font-size: 26px; color: var(--faint)")}>{deviceIcon(d.category)}</span>}
          </span>
          <div style={css("min-width: 0")}>
            <div style={css("display: flex; align-items: center; gap: 10px")}>
              <span id="dp-h" style={css("font-size: 18px; font-weight: 600; white-space: nowrap; overflow: hidden; text-overflow: ellipsis")}>{d.name}</span>
              <span style={css("display: inline-flex; align-items: center; gap: 6px; font-size: 12px; color: var(--text-2); white-space: nowrap")}>
                <span style={{ ...css("width: 8px; height: 8px; border-radius: 50%"), background: dot }}></span>
                {word}
              </span>
              {live ? (
                <span className="seg" role="group" aria-label={tt("模拟还是真机")} title={whyControl ? tt(whyControl) : tt("只管这一台：模拟不动真设备，真机按连接设置去连。流程在用这台设备时不能切")}
                  style={css("display: inline-flex; border-radius: 8px; background: var(--track); padding: 2px; gap: 2px; flex: none")}>
                  {[{ sim: true, name: "模拟" }, { sim: false, name: "真机" }].map((m) => (
                    <button type="button" key={m.name} aria-pressed={live.simulation === m.sim} disabled={!!whyControl || modeBusy} onClick={() => void setMode(m.sim)}
                      style={css(`font-size: 12px; padding: 3px 10px; border-radius: 6px; ${live.simulation === m.sim ? "background: #fff; color: var(--text); font-weight: 600; box-shadow: 0 0 0 1px var(--edge)" : "color: var(--text-2)"}`)}>
                      {tt(m.name)}
                    </button>
                  ))}
                </span>
              ) : null}
            </div>
            <div style={css("font-size: 12px; color: var(--muted); margin-top: 2px; white-space: nowrap; overflow: hidden; text-overflow: ellipsis")}>
              {sub}
              {conn ? <>{" · "}<span className="mono">{conn}</span></> : null}
            </div>
          </div>
          <span style={css("flex: 1")}></span>
          <button type="button" className="round line" title={tt("关闭（Esc）")} aria-label={tt("关闭")} onClick={onClose}>
            <span className="ms" aria-hidden="true" style={css("font-size: 20px;")}>{"close"}</span>
          </button>
        </div>
        {hint ? (
          <div role="status" style={css(`margin: 10px 22px 0; padding: 8px 12px; border-radius: 8px; background: var(--track); font-size: 12.5px; color: ${modeError || (!live && loaded.error) ? "#C42626" : "var(--text-2)"}`)}>
            {tt(hint)}
          </div>
        ) : null}
        <div style={css("padding: 6px 22px 0; border-bottom: 1px solid var(--line-soft)")}>
          <div className="tabs" role="tablist">
            {TABS.map((x) => (
              <button type="button" key={x.key} role="tab" aria-selected={tab === x.key} className={tab === x.key ? "on" : ""} onClick={() => onTab(x.key)}>{tt(x.name)}</button>
            ))}
          </div>
        </div>
        <Pane on={tab === "show"}>
          <ShowTab d={d} type={type} canvas={canvas} deployed={usable} live={live} onClose={onClose} onSave={props.onSaveDisplay} />
        </Pane>
        <Pane on={tab === "debug"}>
          <DebugTab d={d} deployed={usable} live={live} values={values} active={tab === "debug"} onClose={onClose} />
        </Pane>
        <Pane on={tab === "conn"}>
          <ConnTab d={d} canvas={canvas} deployed={deployed} live={live} params={typeParams} paramsError={typeParamsError} current={current}
            dirty={props.dirty} redeploy={props.redeploy} onClose={onClose} onSave={async (v, r) => { const res = await props.onSaveParams(v, r); await ensure(); reloadCurrent(); return res; }} />
        </Pane>
        <Pane on={tab === "screen"}>
          <ScreenTab d={d} deployed={usable} live={live} active={tab === "screen"} onClose={onClose} onDebug={() => onTab("debug")} />
        </Pane>
        <Pane on={tab === "usage"}>
          <UsageTab d={d} active={tab === "usage"} onClose={onClose} />
        </Pane>
      </div>
    </div>
  );
}

function Pane({ on, children }: { on: boolean; children: React.ReactNode }) {
  return <div role="tabpanel" hidden={!on} style={on ? css("flex: 1; min-height: 0; display: flex; flex-direction: column") : undefined}>{children}</div>;
}
