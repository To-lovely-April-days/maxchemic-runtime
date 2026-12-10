import { useEffect, useState } from "react";
import { css } from "../../../design/css";
import { t as tt } from "../../../i18n";
import { api } from "../../../api/rest";
import type { CanvasDeviceDto, DeviceCommandDto, DeviceUsageDto, DeviceUseStateDto } from "../../../api/types";
import { useControl } from "../../../app/control";
import { P } from "../../../app/permissions";
import { clock, duration } from "../../../app/format";
import { errText } from "./common";

/**
 * 设备面板「几个实验怎么用」（画板 Helm-SchedDevice）：独占 / 轮流用 / 同时用（ISA-88），谁先给、一次最多占多久、交给下一个之前先做什么；
 * 右边是现在谁在用、谁在等、要不要人看。改了以后正在跑的实验照旧，下一个实验开始时按新的。
 */
type Mode = DeviceUsageDto["mode"];
const MODES: { mode: Mode; name: string; text: string; who: string }[] = [
  { mode: "exclusive", name: "独占", text: "一个实验开始时占上，做完才放。", who: "反应釜、高温炉、泵、背压阀这种中途不能换人的。" },
  { mode: "turns", name: "轮流用", text: "一次只给一个实验，只在用到的那一步借，用完马上还。", who: "机械手、天平、选择阀、取样器。" },
  { mode: "shared", name: "同时用", text: "几个实验可以一起用，设个上限。", who: "冷水机给几台釜供冷、氮气总管。" },
];

export function UsageTab({ d, active, onClose }: { d: CanvasDeviceDto; active: boolean; onClose: () => void }) {
  const [state, setState] = useState<DeviceUseStateDto | null>(null);
  const [loadErr, setLoadErr] = useState<string | null>(null);
  const [cmds, setCmds] = useState<DeviceCommandDto[] | null>(null);
  const [edit, setEdit] = useState<Omit<DeviceUsageDto, "deviceId"> | null>(null);
  const [busy, setBusy] = useState(false);
  const [done, setDone] = useState<{ ok: boolean; message: string } | null>(null);
  const [now, setNow] = useState(() => Date.now());
  const control = useControl();
  const whySave = control.whyFor(P.DeviceUsage) ?? control.whyEdit;
  const whyClear = control.why(undefined, P.DeviceOperate);

  // 现在谁在用、谁在等：开着这一页时每 5 s 看一眼
  useEffect(() => {
    if (!active) return;
    let off = false;
    const load = () => api.deviceUsage(d.id).then((s) => { if (!off) { setState(s); setLoadErr(null); setNow(Date.now()); } }, (e) => { if (!off) setLoadErr(errText(e)); });
    void load();
    const t = setInterval(load, 5000);
    return () => { off = true; clearInterval(t); };
  }, [active, d.id]);

  useEffect(() => {
    if (!d.typeName) return;
    api.commands(d.typeName).then(setCmds, () => setCmds([]));
  }, [d.typeName]);

  const u = edit ?? state?.usage ?? null;
  const changed = !!edit && !!state && JSON.stringify({ ...state.usage, updatedBy: null, updatedAt: null }) !== JSON.stringify({ ...state.usage, ...edit, updatedBy: null, updatedAt: null });
  const set = (patch: Partial<DeviceUsageDto>) => { setDone(null); setEdit({ ...(edit ?? state!.usage), ...patch }); };
  const problem = !u ? null
    : u.mode === "turns" && (!(u.maxHoldMinutes >= 1) || u.maxHoldMinutes > 240) ? "一次最多占多久：1–240 min"
      : u.mode === "shared" && (!(u.capacity >= 1) || u.capacity > 20 || !Number.isInteger(u.capacity)) ? "最多几个实验同时用：1–20"
        : null;

  const save = async () => {
    if (!u) return;
    setBusy(true);
    try {
      const s = await api.setDeviceUsage(d.id, { mode: u.mode, capacity: u.capacity, priority: u.priority, maxHoldMinutes: u.maxHoldMinutes, handOverCommand: u.handOverCommand });
      setState(s);
      setEdit(null);
      setDone({ ok: true, message: "存好了：正在跑的实验照旧，下一个实验开始时按新的" });
    } catch (e) {
      setDone({ ok: false, message: errText(e) });
    } finally {
      setBusy(false);
    }
  };
  const clear = async () => {
    setBusy(true);
    try {
      setState(await api.clearAttention(d.id));
      setDone({ ok: true, message: "可以再借出去了" });
    } catch (e) {
      setDone({ ok: false, message: errText(e) });
    } finally {
      setBusy(false);
    }
  };

  const radio = (on: boolean) => css(`width: 18px; height: 18px; border-radius: 50%; flex: none; margin-top: 2px; box-shadow: ${on ? "inset 0 0 0 5.5px var(--text)" : "inset 0 0 0 1.5px #BFC4CC"}`);
  const since = (iso: string) => `${clock(iso)} 起 · ${duration(now - new Date(iso).getTime())}`;

  return (
    <>
      <div style={css("flex: 1; min-height: 0; display: flex; gap: 0")}>
        <div className="col" style={css("flex: 1; min-width: 0; padding: 18px 26px 14px; gap: 16px; overflow: auto")}>
          {loadErr ? <div className="check err"><span className="ms" aria-hidden="true">{"error"}</span><span>{`读不出来：${loadErr}`}</span></div> : null}
          {!u ? <div className="muted">{tt("正在读…")}</div> : (
            <>
              <div>
                <div style={css("font-size: 15px; font-weight: 600")}>{tt("几个实验同时跑的时候，这台怎么用？")}</div>
                <div className="muted" style={css("font-size: 12px; margin-top: 2px")}>{tt("默认独占，和以前一样。动作短、做完能回到原样的设备才改成轮流用。照 ISA-88 的单元分配和资源仲裁。")}</div>
              </div>
              <div style={css("display: grid; grid-template-columns: repeat(3, minmax(0, 1fr)); gap: 10px")}>
                {MODES.map((m) => {
                  const on = u.mode === m.mode;
                  return (
                    <button type="button" key={m.mode} aria-pressed={on} onClick={() => set({ mode: m.mode })}
                      style={css(`display: flex; gap: 10px; padding: 12px; border-radius: 14px; text-align: left; ${on ? "background: #F2F3F6; box-shadow: inset 0 0 0 1.5px var(--text)" : "box-shadow: inset 0 0 0 1px var(--line)"}`)}>
                      <span style={radio(on)}></span>
                      <span>
                        <span style={css("display: block; font-size: 13.5px; font-weight: 600")}>{tt(m.name)}</span>
                        <span style={css("display: block; font-size: 12px; color: var(--muted); margin-top: 2px")}>{tt(m.text)}<br />{tt(m.who)}</span>
                      </span>
                    </button>
                  );
                })}
              </div>
              {u.mode === "turns" ? (
                <div style={css("display: grid; grid-template-columns: 1fr 1fr; gap: 24px")}>
                  <div>
                    <div style={css("font-size: 12px; color: var(--text-2); margin-bottom: 4px")}>{tt("几个实验同时要的时候")}</div>
                    {([["fifo", "先要先给", "按开始等的时间排"], ["urgent", "急的先给", "流程里标了「急」的排到前面；等太久的也往前提"]] as const).map(([v, name, sub]) => (
                      <button type="button" key={v} onClick={() => set({ priority: v })}
                        style={css(`display: flex; gap: 10px; width: 100%; padding: 8px 10px; border-radius: 10px; text-align: left; ${u.priority === v ? "background: #F2F3F6" : ""}`)}>
                        <span style={radio(u.priority === v)}></span>
                        <span><span style={css(`display: block; font-size: 13px; font-weight: ${u.priority === v ? 600 : 500}`)}>{tt(name)}</span><span style={css("display: block; font-size: 11.5px; color: var(--muted)")}>{tt(sub)}</span></span>
                      </button>
                    ))}
                  </div>
                  <div style={css("display: flex; flex-direction: column; gap: 12px")}>
                    <div className="field">
                      <label>{tt("一次最多占多久")}<span className="range">1–240 min</span></label>
                      <div className="pv"><input type="number" min={1} max={240} value={u.maxHoldMinutes} onChange={(e) => set({ maxHoldMinutes: Number(e.target.value) })} aria-label={tt("一次最多占多久")} /><span className="unit">min</span></div>
                      <div style={css("font-size: 11.5px; color: var(--muted)")}>{tt("超过了报警，不抢回来：动作做到一半交给别人更危险。")}</div>
                    </div>
                    <div className="field">
                      <label>{tt("交给下一个之前先做")}</label>
                      <select className="pv" value={u.handOverCommand ?? ""} onChange={(e) => set({ handOverCommand: e.target.value || null })} aria-label={tt("交给下一个之前先做")}
                        style={css("font: inherit; font-weight: 600")}>
                        <option value="">{tt("什么都不做")}</option>
                        {(cmds ?? []).map((c) => <option key={c.name} value={c.name}>{c.name}</option>)}
                        {u.handOverCommand && cmds && !cmds.some((c) => c.name === u.handOverCommand) ? <option value={u.handOverCommand}>{u.handOverCommand}</option> : null}
                      </select>
                      <div style={css("font-size: 11.5px; color: var(--muted)")}>{tt("正常还、出错还、被停止都先做这一条（参数用默认值；急停时不做）。做失败了这台标成「要人看」，不再借给任何实验，有人在这里确认以后才恢复。")}</div>
                    </div>
                  </div>
                </div>
              ) : u.mode === "shared" ? (
                <div className="field" style={css("max-width: 280px")}>
                  <label>{tt("最多几个实验同时用")}<span className="range">1–20</span></label>
                  <div className="pv"><input type="number" min={1} max={20} value={u.capacity} onChange={(e) => set({ capacity: Number(e.target.value) })} aria-label={tt("最多几个实验同时用")} /><span className="unit">{tt("个")}</span></div>
                  <div style={css("font-size: 11.5px; color: var(--muted)")}>{tt("满了的时候，再要用它的实验开始不了，等一个做完。")}</div>
                </div>
              ) : null}
            </>
          )}
        </div>
        <div className="col" style={css("width: 340px; padding: 18px 22px 12px; background: var(--well); border-left: 1px solid var(--line-soft); overflow: auto")}>
          <div className="colh">{tt("现在")}</div>
          <div style={css("background: #fff; border-radius: 14px; box-shadow: inset 0 0 0 1px #ECEEF2; padding: 4px 14px 12px")}>
            {state?.attention ? (
              <div style={css("padding: 10px 0; border-bottom: 1px solid var(--line-soft)")}>
                <div style={css("display: flex; align-items: center; gap: 6px; font-size: 12.5px; font-weight: 600; color: #BA7517")}>
                  <span className="ms" aria-hidden="true" style={css("font-size: 16px")}>{"back_hand"}</span>
                  {tt("要人看")}
                </div>
                <div style={css("font-size: 12px; color: var(--text-2); margin: 4px 0 8px")}>{state.attention}</div>
                <button type="button" className="btn line" style={css("height: 32px")} disabled={busy || !!whyClear} title={whyClear ? tt(whyClear) : undefined} onClick={() => void clear()}>
                  <span className="ms" aria-hidden="true" style={css("font-size: 16px;")}>{whyClear ? "lock" : "check"}</span>
                  {tt("看过了，可以借出去")}
                </button>
              </div>
            ) : null}
            <div className="kv" style={css("border-top: 0")}>
              <span>{tt("谁在用")}</span>
              <span style={css("font-family: inherit; font-weight: 500; text-align: right")}>
                {state?.holders.length ? state.holders.map((h) => `「${h.flowName}」${h.kind === "turns" ? `借着${h.step ? ` · ${h.step}` : ""}` : h.kind === "shared" ? "一起用" : "占着"}`).join("、") : tt("空着")}
              </span>
            </div>
            {state?.holders.map((h) => (
              <div className="kv" key={h.runId}><span>{tt("从")}</span><span style={css("font-weight: 500")}>{since(h.since)}</span></div>
            ))}
            <div className="kv">
              <span>{tt("在等")}</span>
              <span style={css(`font-family: inherit; font-weight: 500; text-align: right; color: ${state?.waiting.length ? "#BA7517" : "var(--muted)"}`)}>
                {state?.waiting.length ? state.waiting.map((w) => `「${w.flowName}」${w.urgent ? "（急）" : ""} · ${duration(now - new Date(w.since).getTime())}`).join("、") : tt("没有")}
              </span>
            </div>
            {state?.usage.updatedBy ? (
              <div className="kv"><span>{tt("用法谁改的")}</span><span style={css("font-family: inherit; font-weight: 500")}>{`${state.usage.updatedBy}${state.usage.updatedAt ? ` · ${clock(state.usage.updatedAt)}` : ""}`}</span></div>
            ) : null}
          </div>
        </div>
      </div>
      <div style={css("display: flex; align-items: center; gap: 10px; padding: 14px 22px; border-top: 1px solid var(--line-soft)")}>
        <span role={done ? "status" : undefined} style={{ ...css("font-size: 12.5px; min-width: 0"), color: done ? (done.ok ? "var(--green)" : "var(--red)") : problem ? "var(--red)" : "var(--muted)" }}>
          {done ? tt(done.message) : problem ? tt(problem) : tt("改了以后正在跑的实验照旧，下一个实验开始时按新的。改要工艺员，在现场改，会记审计。")}
        </span>
        <span style={css("flex: 1")}></span>
        <button type="button" className="btn line" onClick={onClose}>{changed ? tt("不改") : tt("关闭")}</button>
        <button type="button" className="btn primary" disabled={busy || !changed || !!problem || !!whySave} title={whySave ? tt(whySave) : undefined} onClick={() => void save()}>
          {whySave ? <span className="ms" aria-hidden="true" style={css("font-size: 17px;")}>{"lock"}</span> : null}
          {busy ? tt("正在保存…") : tt("保存")}
        </button>
      </div>
    </>
  );
}
