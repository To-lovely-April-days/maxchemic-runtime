import { useEffect, useMemo, useState } from "react";
import { css } from "../../../design/css";
import { t as tt } from "../../../i18n";
import { api } from "../../../api/rest";
import { useLive, useRuntimeLost, useTagSubscription } from "../../../api/live";
import type { CanvasDeviceDto, DeviceCommandDto, DeviceDto, ManualCommandResultDto } from "../../../api/types";
import { currentUser } from "../../../app/router";
import { clock, tagLook } from "../../../app/format";
import { label } from "../DeviceNode";
import { allTagsOf, errText } from "./common";
import { useCommandGate } from "./DebugTab";

/**
 * 「设备屏幕」（画板 Helm-DevScreen）。旧程序有 17 种设备各自的专用屏幕，Runtime 还没有按驱动的屏幕布局，
 * 这里先做通用的：这台设备的全部读数（画板的一行一个数的样子，没有上下限所以不画进度条）、
 * 设备报上来的状态（DeviceDto.activeStates）、上次出错，驱动有「报警复位」「消音」命令时给两个按键（和「调试」一样的发送规则）。
 */
const NUM = "font-family: Poppins, 'Noto Sans SC', sans-serif; font-variant-numeric: tabular-nums; letter-spacing: -0.02em; font-size: 22px; font-weight: 500";
const KEYS: { names: string[]; icon: string; text: string }[] = [
  { names: ["报警复位"], icon: "restart_alt", text: "报警复位" },
  { names: ["消音", "报警消音"], icon: "volume_off", text: "消音" },
];

export function ScreenTab({ d, deployed, live, active, onClose, onDebug }: {
  d: CanvasDeviceDto; deployed: boolean; live: DeviceDto | undefined; active: boolean; onClose: () => void; onDebug: () => void;
}) {
  useTagSubscription(live && active ? [d.id] : []);
  const tagMap = useLive((s) => s.tags);
  const lost = useRuntimeLost();
  const tags = useMemo(() => (live ? allTagsOf(d.id, tagMap, live) : []), [live, d.id, tagMap]);
  const [cmds, setCmds] = useState<DeviceCommandDto[] | null>(null);
  const gate = useCommandGate(d.id, live, deployed, active);
  const [sending, setSending] = useState<string | null>(null);
  const [last, setLast] = useState<{ text: string; r: ManualCommandResultDto | null; error: string | null } | null>(null);

  useEffect(() => {
    if (d.typeName) api.commands(d.typeName).then(setCmds, () => setCmds([]));
  }, [d.typeName]);

  const keys = KEYS.map((k) => ({ ...k, cmd: cmds?.find((c) => k.names.includes(c.name)) })).filter((k) => k.cmd);
  const latest = tags.reduce<string | null>((a, t) => (t.timestamp && (!a || t.timestamp > a) ? t.timestamp : a), null);

  const press = async (name: string, text: string) => {
    if (!live) return;
    setSending(name);
    setLast(null);
    try {
      const r = await api.runCommand(live.id, name, {}, currentUser() ?? undefined);
      setLast({ text, r, error: null });
    } catch (e) {
      setLast({ text, r: null, error: errText(e) });
    } finally {
      setSending(null);
      void gate.refresh();
    }
  };

  const half = Math.ceil(tags.length / 2);
  const cols = tags.length > 6 ? [tags.slice(0, half), tags.slice(half)] : [tags];

  return (
    <>
      <div style={css("flex: 1; min-height: 0; display: flex; gap: 0")}>
        <div className="col" style={css("flex: 1; min-width: 0; padding: 18px 24px 14px; gap: 12px")}>
          <div style={css("display: flex; align-items: baseline; gap: 10px")}>
            <span className="sec" style={css("padding: 0")}>{tt("设备的读数")}</span>
            <span style={css("font-size: 12px; color: var(--muted)")}>{tt("这台设备的专用屏幕还没做，先显示全部读数")}</span>
            <span style={css("flex: 1")}></span>
            {live ? (
              <span style={css("display: inline-flex; align-items: center; gap: 6px; font-size: 12px; color: var(--muted); white-space: nowrap")}>
                <span style={{ ...css("width: 7px; height: 7px; border-radius: 50%"), background: lost ? "var(--faint)" : "#1D9E75" }}></span>
                {tt("实时 · 上次采到")}{" "}
                <span className="mono">{clock(latest ?? live.lastSampleAt, true)}</span>
              </span>
            ) : null}
          </div>
          <div style={css("flex: 1; min-height: 0; overflow: auto; display: grid; grid-template-columns: 1.15fr 1fr; gap: 18px; padding: 16px 18px; border-radius: 18px; background: #fff; box-shadow: inset 0 0 0 1.5px #E2E4E9, 0 1px 0 #fff")}>
            <div style={css("display: grid; grid-template-columns: " + (cols.length > 1 ? "1fr 1fr" : "1fr") + "; gap: 0 18px; align-content: start")}>
              {!live ? (
                <div style={css("font-size: 13px; color: var(--muted)")}>{deployed ? tt("Runtime 里还没有这台设备：部署以后才有读数") : tt("这个项目没部署：部署以后才有读数")}</div>
              ) : tags.length === 0 ? (
                <div style={css("font-size: 13px; color: var(--muted)")}>{tt("这台设备没有定时采集的读数")}</div>
              ) : cols.map((col, ci) => (
                <div key={ci}>
                  {col.map((t) => {
                    const lk = tagLook(t, lost);
                    return (
                      <div key={t.tag} style={css("display: grid; grid-template-columns: minmax(54px, auto) 1fr auto; gap: 12px; align-items: center; padding: 9px 0; border-bottom: 1px solid var(--line-soft)")}>
                        <span style={css("font-size: 12.5px; color: var(--muted); font-weight: 400; white-space: nowrap")} title={t.name}>{label(t)}</span>
                        <div style={css("display: flex; align-items: baseline; gap: 4px; min-width: 0")}>
                          <span style={{ ...css(NUM), color: lk.color }}>{lk.text}</span>
                          <span style={css("font-size: 11.5px; color: var(--muted)")}>{t.unit}</span>
                        </div>
                        <span className="mono" style={{ ...css("font-size: 11.5px; text-align: right; white-space: nowrap"), color: lk.note && lk.note !== "模拟" ? "var(--amber)" : "var(--faint)" }}>{lk.note ?? ""}</span>
                      </div>
                    );
                  })}
                </div>
              ))}
            </div>
            <div style={css("display: flex; flex-direction: column")}>
              <div style={css("font-size: 12px; font-weight: 600; color: var(--text-2); padding-bottom: 2px")}>{tt("设备报的状态")}</div>
              {!live ? <div style={css("font-size: 12.5px; color: var(--faint); padding: 6px 0")}>{"—"}</div>
                : live.activeStates.length === 0 ? <div style={css("font-size: 12.5px; color: var(--muted); padding: 6px 0")}>{tt("没有报什么")}</div>
                  : live.activeStates.map((s) => (
                    <div key={s} style={css("display: flex; align-items: center; gap: 8px; padding: 6px 0; font-size: 12.5px")}>
                      <span style={css("width: 12px; height: 12px; border-radius: 50%; background: var(--amber); box-shadow: 0 0 0 4px rgba(186,117,23,.15)")}></span>
                      <span style={css("color: var(--text); font-weight: 600")}>{s}</span>
                    </div>
                  ))}
              {live?.lastError ? (
                <>
                  <div style={css("font-size: 12px; font-weight: 600; color: var(--text-2); padding: 10px 0 2px")}>{tt("上次出错")}</div>
                  <div style={css("display: flex; align-items: center; gap: 8px; padding: 6px 0; font-size: 12.5px")}>
                    <span className={live.state === "Faulted" ? "blink" : ""} style={css("width: 12px; height: 12px; border-radius: 50%; background: #C42626; box-shadow: 0 0 0 4px rgba(196,38,38,.15); flex: none")}></span>
                    <span style={css("color: var(--text)")}>{live.lastError}</span>
                  </div>
                </>
              ) : null}
              <span style={css("flex: 1")}></span>
              {keys.length ? (
                <>
                  <div style={css("font-size: 12px; font-weight: 600; color: var(--text-2); padding: 8px 0 8px")}>{tt("面板上的按键")}</div>
                  <div style={css("display: flex; gap: 8px")}>
                    {keys.map((k) => {
                      const off = !!gate.why || sending != null;
                      return (
                        <button type="button" key={k.text} disabled={off} title={gate.why ?? `发「${k.cmd!.name}」给设备`} onClick={() => void press(k.cmd!.name, k.text)}
                          style={css(off
                            ? "display: flex; flex-direction: column; align-items: center; gap: 6px; flex: 1; padding: 10px 0; border-radius: 12px; background: #fff; box-shadow: inset 0 0 0 1px var(--edge); font-size: 12px; color: var(--faint)"
                            : "display: flex; flex-direction: column; align-items: center; gap: 6px; flex: 1; padding: 10px 0; border-radius: 12px; background: #fff; box-shadow: inset 0 0 0 1px var(--edge); font-size: 12px; color: var(--text)")}>
                          <span style={css(off
                            ? "position: relative; width: 36px; height: 36px; border-radius: 50%; background: #F2F3F6; display: inline-flex; align-items: center; justify-content: center"
                            : "position: relative; width: 36px; height: 36px; border-radius: 50%; background: var(--text); display: inline-flex; align-items: center; justify-content: center")}>
                            <span className="ms" aria-hidden="true" style={css(off ? "font-size: 18px; color: #B4B9C2;" : "font-size: 18px; color: #fff;")}>{k.icon}</span>
                          </span>
                          {sending === k.cmd!.name ? tt("正在发…") : tt(k.text)}
                        </button>
                      );
                    })}
                  </div>
                  {last ? (
                    <div role="status" style={{ ...css("font-size: 12px; padding-top: 8px"), color: last.r?.success ? "var(--green)" : "var(--red)" }}>
                      {last.r ? (last.r.success ? `「${last.text}」设备回了：成功 · ${clock(last.r.at, true)}` : `「${last.text}」没成功：${last.r.error ?? "设备没说为什么"}`) : `「${last.text}」没发出去：${last.error}`}
                    </div>
                  ) : null}
                </>
              ) : null}
            </div>
          </div>
        </div>
        <div className="col" style={css("width: 330px; padding: 18px 22px 12px; background: var(--well); border-left: 1px solid var(--line-soft)")}>
          <div className="colh">{tt("这一页")}</div>
          <div style={css("background: #fff; border-radius: 14px; box-shadow: inset 0 0 0 1px #ECEEF2; padding: 4px 14px 12px")}>
            <div className="kv" style={css("border-top: 0")}>
              <span>{tt("布局")}</span>
              <span style={css("font-family: inherit; font-weight: 500")}>{tt("通用（还没有专用屏幕）")}</span>
            </div>
            <div className="kv">
              <span>{tt("读数来自")}</span>
              <span style={css("font-family: inherit; font-weight: 500")}>{tt("Runtime 定时采集")}</span>
            </div>
            <div className="kv">
              <span>{tt("读数个数")}</span>
              <span>{live ? String(tags.length) : "—"}</span>
            </div>
          </div>
          {keys.length ? (
            <>
              <div className="colh" style={css("padding-top: 18px")}>{tt("按键能不能按")}</div>
              <div style={css("background: #fff; border-radius: 14px; box-shadow: inset 0 0 0 1px #ECEEF2; padding: 10px 14px 12px; font-size: 12.5px; line-height: 1.6")}>
                {tt("按这里的键会直接发给设备，Runtime 会记下来是谁按的。")}
                {gate.why ? (
                  <div style={css("margin-top: 8px; padding-top: 8px; border-top: 1px solid var(--line-soft)")}>
                    <div style={css("display: flex; gap: 6px; align-items: baseline")}>
                      <span className="ms" aria-hidden="true" style={css("font-size: 14px; color: var(--muted);")}>{"lock"}</span>
                      <span>{`现在锁住了：${gate.why}`}</span>
                    </div>
                  </div>
                ) : null}
              </div>
            </>
          ) : null}
          <div className="colh" style={css("padding-top: 18px")}>{tt("专用屏幕")}</div>
          <div style={css("font-size: 12px; color: var(--muted); line-height: 1.6")}>{tt("旧程序里有些设备有自己的屏幕（按机器面板画的），新的还没做；做好以前这里按读数自动排。")}</div>
        </div>
      </div>
      <div style={css("display: flex; align-items: center; gap: 10px; padding: 14px 22px; border-top: 1px solid var(--line-soft)")}>
        <span style={css("font-size: 12.5px; color: var(--muted)")}>
          <span className="ms line" aria-hidden="true" style={css("font-size: 15px; color: var(--faint); vertical-align: -3px")}>{"info"}</span>
          {" "}{tt("这一页只显示设备现在的样子，要发别的命令去")}{" "}
          <button type="button" className="link" style={css("font-size: 12.5px")} onClick={onDebug}>{tt("「调试」")}</button>
        </span>
        <span style={css("flex: 1")}></span>
        <button type="button" className="btn line" disabled title={tt("还没做")}>{tt("在大一点的窗口打开")}</button>
        <button type="button" className="btn line" onClick={onClose}>{tt("关闭")}</button>
      </div>
    </>
  );
}
