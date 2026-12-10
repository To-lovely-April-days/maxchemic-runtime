import { useEffect, useRef, useState } from "react";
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
  const { d, type, canvas, deployed, tab, onTab, onClose } = props;
  const devices = useLive((s) => s.devices);
  const lost = useRuntimeLost();
  // 只有部署着的项目才算这台设备「在线」（没部署的项目里同一个 ID 的设备是别的项目的）
  const live = deployed ? devices.find((x) => x.id === d.id) : undefined;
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
  const dot = !deployed ? "var(--faint)" : lost ? "var(--faint)" : live ? DOT[live.state] : "var(--faint)";
  const word = !deployed ? tt("这个项目没部署") : lost ? tt("和 Runtime 失联") : live ? stateText(live, now) : tt("还没部署（新放的）");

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
                {live?.simulation ? <span style={css("color: var(--faint)")}>{tt("· 模拟")}</span> : null}
              </span>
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
        <div style={css("padding: 6px 22px 0; border-bottom: 1px solid var(--line-soft)")}>
          <div className="tabs" role="tablist">
            {TABS.map((x) => (
              <button type="button" key={x.key} role="tab" aria-selected={tab === x.key} className={tab === x.key ? "on" : ""} onClick={() => onTab(x.key)}>{tt(x.name)}</button>
            ))}
          </div>
        </div>
        <Pane on={tab === "show"}>
          <ShowTab d={d} type={type} canvas={canvas} deployed={deployed} live={live} onClose={onClose} onSave={props.onSaveDisplay} />
        </Pane>
        <Pane on={tab === "debug"}>
          <DebugTab d={d} deployed={deployed} live={live} values={values} active={tab === "debug"} onClose={onClose} />
        </Pane>
        <Pane on={tab === "conn"}>
          <ConnTab d={d} canvas={canvas} deployed={deployed} live={live} params={typeParams} paramsError={typeParamsError} current={current}
            dirty={props.dirty} redeploy={props.redeploy} onClose={onClose} onSave={async (v, r) => { const res = await props.onSaveParams(v, r); reloadCurrent(); return res; }} />
        </Pane>
        <Pane on={tab === "screen"}>
          <ScreenTab d={d} deployed={deployed} live={live} active={tab === "screen"} onClose={onClose} onDebug={() => onTab("debug")} />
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
