import { useEffect, useState } from "react";
import { api } from "../../api/rest";
import { useLive } from "../../api/live";
import type { DeviceTypeDto, ProjectSummaryDto } from "../../api/types";
import { goFlow, goSettings } from "../../app/router";
import { P, roleWhy, useMe } from "../../app/permissions";
import { css } from "../../design/css";
import { t as tt } from "../../i18n";
import { Thumb } from "./Thumb";

/**
 * 第一次用（画板 Helm-FirstRun）：我的项目页上的三步引导 + 从示例开始。
 * 每一步看真的数据打勾：驱动装了、有设备在线；有项目的画布上放了设备；有项目写了流程步骤。三步都做完就不再显示。
 * 「不用了，关掉」记在这台电脑这个人的浏览器里（只是不想看引导，不影响别的）。
 */

const hideKey = (userId: string | undefined) => `mc.firstrun.hidden.${userId ?? "anon"}`;

export function useFirstRunHidden(): [boolean, () => void] {
  const me = useMe();
  const id = me?.user.id;
  // 不知道是谁之前先不显示（免得闪一下，也免得记到别人头上）
  const read = () => { if (!id) return true; try { return localStorage.getItem(hideKey(id)) === "1"; } catch { return false; } };
  const [hidden, setHidden] = useState(read);
  useEffect(() => setHidden(read()), [id]); // eslint-disable-line react-hooks/exhaustive-deps
  const hide = () => {
    if (id) { try { localStorage.setItem(hideKey(id), "1"); } catch { /* 存不了就只是这次不显示 */ } }
    setHidden(true);
  };
  return [hidden, hide];
}

export function firstRunSteps(list: ProjectSummaryDto[]) {
  const drawn = list.find((p) => p.canvas.devices.length > 0) ?? null;
  const flow = list.find((p) => p.nodeCount > 0) ?? null;
  return { drawn, flow };
}

type StepState = "done" | "now" | "later";

function Step({ n, state, title, children }: { n: number; state: StepState; title: string; children: React.ReactNode }) {
  return (
    <div style={{ ...css("flex: 1; min-width: 0; display: flex; gap: 12px; padding: 16px 18px; border-radius: 14px"), background: state === "now" ? "#F7F8FA" : undefined }}>
      {state === "done" ? (
        <span style={css("width: 28px; height: 28px; border-radius: 50%; background: #1D9E75; display: inline-flex; align-items: center; justify-content: center; flex: none")}>
          <span className="ms" aria-hidden="true" style={css("font-size: 17px; color: #fff;")}>{"check"}</span>
        </span>
      ) : (
        <span style={css(state === "now"
          ? "width: 28px; height: 28px; border-radius: 50%; background: var(--text); color: #fff; display: inline-flex; align-items: center; justify-content: center; font-size: 13px; font-weight: 600; flex: none"
          : "width: 28px; height: 28px; border-radius: 50%; background: #fff; color: var(--faint); box-shadow: inset 0 0 0 1.5px var(--edge); display: inline-flex; align-items: center; justify-content: center; font-size: 13px; font-weight: 600; flex: none")}>{n}</span>
      )}
      <div style={css("flex: 1; min-width: 0")}>
        <div style={{ ...css("font-size: 14px; font-weight: 600"), color: state === "later" ? "var(--faint)" : "var(--text)" }}>{tt(title)}</div>
        {children}
      </div>
    </div>
  );
}

export function FirstRunCard({ list, whyEdit, busy, onCreate, onHide }: {
  list: ProjectSummaryDto[]; whyEdit: string | null; busy: boolean; onCreate: () => void; onHide: () => void;
}) {
  const me = useMe();
  const devices = useLive((s) => s.devices);
  const [types, setTypes] = useState<DeviceTypeDto[] | null>(null);
  useEffect(() => { api.deviceTypes().then(setTypes, () => setTypes(null)); }, []);
  const plugins = new Set((types ?? []).map((t) => t.assembly)).size;
  const online = devices.filter((d) => d.state === "Connected").length;
  const step1 = !!types?.length && online > 0;
  const { drawn, flow } = firstRunSteps(list);
  const step2 = !!drawn;
  const step3 = !!flow;
  const state = (done: boolean, i: number): StepState => (done ? "done" : [step1, step2, step3].findIndex((x) => !x) === i ? "now" : "later");
  const driversWhy = roleWhy(P.SystemSettings, me);
  // 三步都做完：不再显示（第一步要等驱动列表读回来才知道）
  if (types != null && step1 && step2 && step3) return null;

  const devText = types == null ? "读不到驱动列表。"
    : !types.length ? "还没装驱动插件：把驱动放进 Runtime 的插件文件夹，再重启 Runtime。"
    : !devices.length ? `装了 ${plugins} 个驱动插件（${types.length} 种设备）。现在没有部署着的设备：部署一个项目以后才看得到哪些设备在线。`
    : `装了 ${plugins} 个驱动插件，${devices.length} 台设备里 ${online} 台在线。`;

  return (
    <section className="card" style={css("flex: none")}>
      <div style={css("display: flex; align-items: baseline; gap: 10px")}>
        <h3 style={css("margin: 0")}>{tt("第一次用，按这三步来")}</h3>
        <span className="muted" style={css("font-size: 12px")}>{tt("做完一步自动打勾 · 随时可以关掉")}</span>
        <span style={css("flex: 1")}></span>
        <button type="button" className="link" style={css("font-size: 12.5px; color: var(--muted)")} onClick={onHide}>{tt("不用了，关掉")}</button>
      </div>
      <div style={css("display: flex; gap: 14px; margin-top: 14px")}>
        <Step n={1} state={state(step1, 0)} title={step1 ? "设备连上了" : "连上设备"}>
          <div style={css("font-size: 12px; color: var(--muted); margin-top: 2px; line-height: 1.6")}>
            {tt(devText)}
            <br />
            {tt("少了哪台，找我们发对应的驱动插件。")}
          </div>
          <button type="button" className="link" style={css("font-size: 12px; color: var(--text); margin-top: 6px")} disabled={!!driversWhy}
            title={driversWhy ? tt(driversWhy) : undefined} onClick={() => goSettings("drivers")}>
            <span className="ms" aria-hidden="true" style={css("font-size: 15px;")}>{driversWhy ? "lock" : "extension"}</span>{tt("看已装的驱动")}
          </button>
        </Step>
        <Step n={2} state={state(step2, 1)} title="画工艺">
          <div style={css("font-size: 12px; color: var(--muted); margin-top: 2px; line-height: 1.6")}>
            {tt(drawn ? `「${drawn.name}」的画布上放了 ${drawn.canvas.devices.length} 台设备。` : "新建一个项目，把设备从左边拖进画布，连上管路。")}
          </div>
          {!step2 ? (
            <button type="button" className="btn primary" style={css(whyEdit ? "background: var(--text); margin-top: 10px; height: 34px; opacity: .45" : "background: var(--text); margin-top: 10px; height: 34px")}
              disabled={busy || !!whyEdit} title={whyEdit ? tt(whyEdit) : undefined} onClick={onCreate}>
              <span className="ms" aria-hidden="true" style={css("font-size: 16px;")}>{whyEdit ? "lock" : "add"}</span>{tt("新建项目")}
            </button>
          ) : null}
        </Step>
        <Step n={3} state={state(step3, 2)} title="写第一个流程">
          <div style={css("font-size: 12px; color: var(--muted); margin-top: 2px; line-height: 1.6")}>
            {tt(flow ? `「${flow.name}」的流程有 ${flow.nodeCount} 步。` : "在流程设计里排步骤：升温、开泵、等稳定、记数据。先点「跑一遍」模拟试过再真跑。")}
          </div>
          {!step3 && drawn ? (
            <button type="button" className="btn primary" style={css("background: var(--text); margin-top: 10px; height: 34px")} onClick={() => goFlow(drawn.id)}>
              <span className="ms" aria-hidden="true" style={css("font-size: 16px;")}>{"schema"}</span>{tt("去流程设计")}
            </button>
          ) : null}
        </Step>
      </div>
    </section>
  );
}

/** 从示例开始：Runtime 带的示例项目（仓库 samples/projects），复制一份到我的项目。 */
export function Samples({ whyEdit, onCopied }: { whyEdit: string | null; onCopied: (id: string) => void }) {
  const [samples, setSamples] = useState<ProjectSummaryDto[] | null>(null);
  const [err, setErr] = useState<string | null>(null);
  const [busy, setBusy] = useState<string | null>(null);
  useEffect(() => { api.projectSamples().then(setSamples, (e: Error) => setErr(e.message)); }, []);
  const copy = async (id: string) => {
    setBusy(id);
    setErr(null);
    try {
      const r = await api.copySample(id);
      onCopied(r.id);
    } catch (e) {
      setErr((e as Error).message);
    } finally {
      setBusy(null);
    }
  };
  if (samples && !samples.length && !err) return null;
  return (
    <div>
      <div style={css("display: flex; align-items: baseline; gap: 10px")}>
        <h3 style={css("margin: 0")}>{tt("也可以从示例开始")}</h3>
        <span className="muted" style={css("font-size: 12px")}>{tt("复制一份到你的项目里，设备换成你自己的")}</span>
      </div>
      {err ? <div style={css("font-size: 12px; color: #C42626; margin-top: 8px")}>{tt(err)}</div> : null}
      <div style={css("display: grid; grid-template-columns: repeat(auto-fill, minmax(300px, 360px)); gap: 28px; margin-top: 16px")}>
        {(samples ?? []).map((s) => (
          <div key={s.id} style={css("min-width: 0")}>
            <div style={css("border-radius: 12px; overflow: hidden; box-shadow: 0 0 0 1px var(--line-soft)")}><Thumb canvas={s.canvas} /></div>
            <div style={css("display: flex; align-items: center; gap: 10px; margin-top: 10px")}>
              <div style={css("min-width: 0; flex: 1")}>
                <div style={css("font-size: 13.5px; font-weight: 600")}>{s.name}</div>
                <div style={css("font-size: 12px; color: var(--muted); white-space: nowrap; overflow: hidden; text-overflow: ellipsis")}
                  title={s.canvas.devices.map((d) => d.name).join(" → ")}>
                  {tt(`${s.canvas.devices.map((d) => d.name).join(" → ") || "没有设备"} · ${s.nodeCount} 步`)}
                </div>
              </div>
              <button type="button" className="btn line" style={css("height: 32px; flex: none")} disabled={!!busy || !!whyEdit} title={whyEdit ? tt(whyEdit) : undefined} onClick={() => void copy(s.id)}>
                <span className="ms" aria-hidden="true" style={css("font-size: 16px;")}>{whyEdit ? "lock" : "content_copy"}</span>{tt(busy === s.id ? "在复制…" : "复制一份")}
              </button>
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}
