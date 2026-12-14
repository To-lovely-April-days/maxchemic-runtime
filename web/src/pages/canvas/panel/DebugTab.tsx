import { useCallback, useEffect, useMemo, useState } from "react";
import { css } from "../../../design/css";
import { t as tt } from "../../../i18n";
import { api } from "../../../api/rest";
import { useLive } from "../../../api/live";
import { choiceOf, meaningOf, type CanvasDeviceDto, type CommandParameterDto, DeviceCommandDto, DeviceDto, ManualCommandResultDto } from "../../../api/types";
import { currentUser } from "../../../app/router";
import { clock } from "../../../app/format";
import { DOT, errText, show, stateText, VIA } from "./common";
import { useControl } from "../../../app/control";
import { P } from "../../../app/permissions";

/**
 * 「调试」（画板 Helm-DevDebug）：手动给设备发一条命令，看设备回了什么。
 * 左边命令按名字分组：「获取 / 读」开头的算读数，「设置 / 设定」开头的算设置，别的（报警复位、启动……）放「其它」。
 * 发之前问 Runtime 能不能发（/commands/history 的 blocked：流程在用这台设备、设备没连上）；流程状态变了再问一次。
 * 每条命令 Runtime 都会记下来（刚才发过的，每台 30 条）。
 */

/** 能不能发命令 + 刚才发过的（调试和设备屏幕共用）。 */
export function useCommandGate(id: string, live: DeviceDto | undefined, deployed: boolean, active: boolean) {
  const [blocked, setBlocked] = useState<string | null>(null);
  const [history, setHistory] = useState<ManualCommandResultDto[]>([]);
  const [error, setError] = useState<string | null>(null);
  // 哪个实验占着这台设备会变：几个实验同时跑时看全部在跑的
  const runKey = useLive((s) => [s.run ? `${s.run.runId}:${s.run.state}` : "", ...s.active.map((r) => `${r.runId}:${r.state}`)].join("|"));
  const whyControl = useControl().why(undefined, P.DeviceOperate); // 给设备发命令：操作员以上 + 控制权
  const liveId = live?.id ?? null;
  const state = live?.state ?? null;
  const refresh = useCallback(async () => {
    if (!liveId) return;
    try {
      const r = await api.commandHistory(liveId);
      setBlocked(r.blocked);
      setHistory(r.history);
      setError(null);
    } catch (e) {
      setError(errText(e));
    }
  }, [liveId]);
  useEffect(() => {
    if (active) void refresh();
  }, [refresh, runKey, state, active]);
  const why = whyControl ? whyControl : !deployed ? "这个项目没部署：部署以后才能给设备发命令" : !live ? "Runtime 里还没有这台设备：部署以后才能发命令" : blocked ?? error;
  return { why, history, refresh };
}

const GROUPS: { name: string; test: (n: string) => boolean }[] = [
  { name: "读数", test: (n) => /^(获取|读取|读)/.test(n) },
  { name: "设置", test: (n) => /^(设置|设定)/.test(n) },
  { name: "其它", test: () => true },
];

function rangeText(p: CommandParameterDto): string {
  const r = p.min != null && p.max != null ? `${p.min}–${p.max}` : p.min != null ? `≥ ${p.min}` : p.max != null ? `≤ ${p.max}` : "";
  return [r, p.unit].filter(Boolean).join(" ");
}

/** 填的值有没有问题（空着用默认值）。 */
function invalid(p: CommandParameterDto, v: string): string | null {
  const val = v.trim() === "" ? p.default ?? "" : v.trim();
  if (p.kind !== "number") return null;
  if (val === "") return `「${p.label || p.name}」要填一个数`;
  const n = Number(val);
  if (!Number.isFinite(n)) return `「${p.label || p.name}」要填一个数`;
  if (p.min != null && n < p.min) return `「${p.label || p.name}」不能小于 ${p.min}`;
  if (p.max != null && n > p.max) return `「${p.label || p.name}」不能大于 ${p.max}`;
  return null;
}

/** 一条命令记录的一行字：「设置温度 60」 */
export function historyLine(h: ManualCommandResultDto): string {
  const ps = Object.values(h.parameters ?? {}).filter((x) => x !== "");
  return ps.length ? `${h.command} ${ps.join(" ")}` : h.command;
}

export function DebugTab({ d, deployed, live, values, active, onClose }: {
  d: CanvasDeviceDto; deployed: boolean; live: DeviceDto | undefined; values: Record<string, string>; active: boolean; onClose: () => void;
}) {
  const [cmds, setCmds] = useState<DeviceCommandDto[] | null>(null);
  const [cmdError, setCmdError] = useState<string | null>(null);
  const [q, setQ] = useState("");
  const [selName, setSelName] = useState<string | null>(null);
  const [inputs, setInputs] = useState<Record<string, string>>({});
  const [sending, setSending] = useState(false);
  const [result, setResult] = useState<{ r: ManualCommandResultDto | null; error: string | null } | null>(null);
  const [connBusy, setConnBusy] = useState(false);
  const whyConn = useControl().why(undefined, P.DeviceOperate); // 连接、断开设备：操作员以上 + 控制权
  const [connError, setConnError] = useState<string | null>(null);
  const gate = useCommandGate(d.id, live, deployed, active);
  const [now, setNow] = useState(() => Date.now());

  useEffect(() => {
    const t = setInterval(() => setNow(Date.now()), 15000);
    return () => clearInterval(t);
  }, []);

  useEffect(() => {
    if (!d.typeName) return;
    api.commands(d.typeName).then(
      // 已经并进别的指令里的不再列（合并出来的那条发的帧和它们一样）
      (all) => { const c = all.filter((x) => !x.hidden); setCmds(c); setSelName((s) => s ?? c[0]?.name ?? null); },
      (e) => setCmdError(errText(e)),
    );
  }, [d.typeName]);

  const groups = useMemo(() => {
    const list = (cmds ?? []).filter((c) => !q.trim() || c.name.toLowerCase().includes(q.trim().toLowerCase()) || c.helpText.includes(q.trim()));
    const used = new Set<string>();
    return GROUPS.map((g) => {
      const items = list.filter((c) => !used.has(c.name) && g.test(c.name));
      items.forEach((c) => used.add(c.name));
      return { name: g.name, items };
    }).filter((g) => g.items.length);
  }, [cmds, q]);

  const cmd = cmds?.find((c) => c.name === selName) ?? null;
  const pick = (name: string) => {
    if (name === selName) return;
    setSelName(name);
    setInputs({});
    setResult(null);
  };
  const problem = cmd ? cmd.inputs.map((p) => invalid(p, inputs[p.name] ?? "")).find(Boolean) ?? null : null;

  const send = async () => {
    if (!cmd || !live) return;
    setSending(true);
    setResult(null);
    const params: Record<string, string> = {};
    for (const p of cmd.inputs) {
      const v = (inputs[p.name] ?? "").trim();
      const val = v === "" ? p.default ?? "" : v;
      if (val !== "") params[p.name] = val;
    }
    try {
      const r = await api.runCommand(live.id, cmd.name, params, currentUser() ?? undefined);
      setResult({ r, error: null });
    } catch (e) {
      setResult({ r: null, error: errText(e) });
    } finally {
      setSending(false);
      void gate.refresh();
    }
  };

  const connect = async (on: boolean) => {
    if (!live) return;
    setConnBusy(true);
    setConnError(null);
    try {
      await (on ? api.connectDevice(live.id) : api.disconnectDevice(live.id));
    } catch (e) {
      setConnError(`${on ? "没连上" : "没断开"}：${errText(e)}`);
    } finally {
      setConnBusy(false);
      void gate.refresh();
    }
  };

  const serial = [values["串口号"], values["波特率"], values["数据位"] && values["校验位"] && values["停止位"] ? `${values["数据位"]}${values["校验位"][0]}${({ One: "1", Two: "2", OnePointFive: "1.5", None: "0" } as Record<string, string>)[values["停止位"]] ?? values["停止位"]}` : ""].filter(Boolean).join(" · ");
  const outLabel = (name: string) => {
    const o = cmd?.outputs.find((x) => x.name === name);
    return o && o.label && o.label !== name ? `${o.label} ${name}` : name;
  };
  const outUnit = (name: string) => cmd?.outputs.find((x) => x.name === name)?.unit ?? "";
  // 设备回的是状态码时写成字，原来的数跟在后面（「正常运行（2）」）；开关写了两边叫什么的就只写字
  const outText = (name: string, v: unknown) => {
    const m = meaningOf(cmd?.outputs.find((x) => x.name === name)?.choices, v);
    if (m === undefined) return `${show(v)}${outUnit(name) ? ` ${outUnit(name)}` : ""}`;
    return typeof v === "number" ? `${m}（${show(v)}）` : m;
  };
  const canConnect = !!live && (live.state === "Disconnected" || live.state === "Faulted");

  return (
    <>
      <div style={css("flex: 1; min-height: 0; display: flex; gap: 0")}>
        <div className="col" style={css("width: 260px; padding: 12px 14px 12px 22px; border-right: 1px solid var(--line-soft)")}>
          <label style={css("display: flex; align-items: center; gap: 8px; height: 36px; padding: 0 12px; border-radius: 10px; background: var(--well); color: var(--faint); margin-bottom: 4px")}>
            <span className="ms" aria-hidden="true" style={css("font-size: 18px;")}>{"search"}</span>
            <input value={q} onChange={(e) => setQ(e.target.value)} placeholder={tt("找命令")} aria-label={tt("找命令")}
              style={css("flex: 1; min-width: 0; border: 0; outline: none; background: none; font: inherit; color: var(--text)")} />
          </label>
          <div style={css("overflow: auto; min-height: 0; flex: 1")}>
            {cmdError ? <div style={css("font-size: 12px; color: var(--red); padding: 10px")}>{`命令表读不出来：${cmdError}`}</div> : null}
            {cmds === null && !cmdError ? <div style={css("font-size: 12px; color: var(--faint); padding: 10px")}>{tt("正在读命令…")}</div> : null}
            {cmds && cmds.length === 0 ? <div style={css("font-size: 12px; color: var(--faint); padding: 10px")}>{tt("这种设备的驱动没有命令")}</div> : null}
            {cmds && cmds.length > 0 && groups.length === 0 ? <div style={css("font-size: 12px; color: var(--faint); padding: 10px")}>{tt("没有对得上的命令")}</div> : null}
            {groups.map((g) => (
              <div key={g.name}>
                <div className="cmdg">{`${g.name} · ${g.items.length}`}</div>
                {g.items.map((c) => (
                  <button type="button" key={c.name} className={c.name === selName ? "cmd on" : "cmd"} onClick={() => pick(c.name)} title={c.helpText || c.name}>
                    <span style={css("overflow: hidden; text-overflow: ellipsis; white-space: nowrap")}>{c.name}</span>
                  </button>
                ))}
              </div>
            ))}
          </div>
        </div>
        <div className="col" style={css("flex: 1; min-width: 0; padding: 16px 22px 12px; gap: 14px; overflow: auto")}>
          {!cmd ? (
            <div style={css("color: var(--muted); font-size: 13px")}>{cmds && cmds.length ? tt("左边挑一条命令") : ""}</div>
          ) : (
            <>
              <div>
                <div style={css("font-size: 18px; font-weight: 600")}>{cmd.name}</div>
                <div style={css("font-size: 12px; color: var(--muted); margin-top: 2px")}>
                  {[cmd.helpText, cmd.outputs.length ? `设备会回 ${cmd.outputs.length} 个值` : "设备不回值"].filter(Boolean).join(" · ")}
                </div>
              </div>
              <div style={css("max-width: 360px")}>
                <div className="kv" style={css("border-top: 0")}>
                  <span>{tt("现在能不能发")}</span>
                  <span style={{ ...css("font-family: inherit; font-weight: 500; display: inline-flex; align-items: center; gap: 6px; text-align: right"), color: gate.why ? "var(--amber)" : "var(--text)" }}>
                    <span style={{ ...css("width: 8px; height: 8px; border-radius: 50%; flex: none"), background: gate.why ? "var(--amber)" : "var(--green)" }}></span>
                    {gate.why ?? tt("能发")}
                  </span>
                </div>
              </div>
              {cmd.inputs.map((p) => (
                <div style={css("max-width: 360px")} key={p.name}>
                  <div style={css("display: flex; justify-content: space-between; gap: 10px; font-size: 12px; color: var(--text-2); padding-bottom: 6px")}>
                    <span>{p.label && p.label !== p.name ? `${p.label} ${p.name}` : p.name}</span>
                    <span className="mono" style={css("font-size: 11px; color: var(--faint)")}>{p.choices?.length ? "" : rangeText(p)}</span>
                  </div>
                  <Input p={p} value={inputs[p.name] ?? ""} onChange={(v) => setInputs((x) => ({ ...x, [p.name]: v }))} onEnter={() => { if (!gate.why && !problem && !sending) void send(); }} />
                </div>
              ))}
              {cmd.inputs.length ? <div style={css("font-size: 11.5px; color: var(--faint); margin-top: -6px")}>{tt("空着的用灰字的默认值")}</div> : null}
              <div style={css("display: flex; align-items: center; gap: 12px")}>
                <button type="button" className="btn primary" disabled={!!gate.why || !!problem || sending} title={gate.why ?? problem ?? undefined} onClick={() => void send()}>
                  <span className="ms" aria-hidden="true" style={css("font-size: 18px;")}>{"send"}</span>
                  {sending ? tt("正在发…") : tt("发送这条命令")}
                </button>
                {problem ? <span style={css("font-size: 12px; color: var(--red)")}>{problem}</span> : null}
              </div>
              {result ? (
                <div style={css("max-width: 360px; margin-top: 4px")} aria-live="polite">
                  {result.r ? (
                    <>
                      <div style={css("font-size: 12px; color: var(--muted); padding-bottom: 4px")}>
                        {tt("设备回的 ·")}{" "}
                        <span className="mono">{clock(result.r.at, true)}</span>
                        {` · ${result.r.durationMs} ms`}
                      </div>
                      <div className="kv">
                        <span>{tt("结果")}</span>
                        <span style={{ fontFamily: "inherit", color: result.r.success ? "var(--green)" : "var(--red)" }}>{result.r.success ? tt("成功") : tt("没成功")}</span>
                      </div>
                      {result.r.error ? <div style={css("font-size: 12.5px; color: var(--red); padding: 6px 0")}>{result.r.error}</div> : null}
                      {Object.entries(result.r.outputs ?? {}).map(([k, v]) => (
                        <div className="kv" key={k}>
                          <span>{outLabel(k)}</span>
                          <span>{outText(k, v)}</span>
                        </div>
                      ))}
                    </>
                  ) : (
                    <div className="check err" role="alert">
                      <span className="ms" aria-hidden="true">{"error"}</span>
                      <span>{`没发出去：${result.error}`}</span>
                    </div>
                  )}
                </div>
              ) : null}
            </>
          )}
        </div>
        <div className="col" style={css("width: 340px; padding: 16px 22px 12px; background: var(--well); border-left: 1px solid var(--line-soft)")}>
          <div className="colh">{tt("连接")}</div>
          <div style={css("background: #fff; border-radius: 14px; box-shadow: inset 0 0 0 1px #ECEEF2; padding: 4px 14px 10px")}>
            <div className="kv" style={css("border-top: 0")}>
              <span>{tt("状态")}</span>
              <span style={css("display: inline-flex; align-items: center; gap: 6px; font-family: inherit")}>
                <span style={{ ...css("width: 8px; height: 8px; border-radius: 50%"), background: live ? DOT[live.state] : "var(--faint)" }}></span>
                {live ? stateText(live, now) : deployed ? tt("还没部署") : tt("项目没部署")}
              </span>
            </div>
            {serial ? <div className="kv"><span>{tt("串口")}</span><span>{serial}</span></div> : null}
            {values["Modbus站号"] ? <div className="kv"><span>{tt("站号")}</span><span>{values["Modbus站号"]}</span></div> : null}
            {values["通信方式"] ? <div className="kv"><span>{tt("通信方式")}</span><span style={css("font-family: inherit")}>{VIA[values["通信方式"]] ?? values["通信方式"]}</span></div> : null}
            {live?.lastError ? <div className="kv"><span>{tt("上次出错")}</span><span style={css("font-family: inherit; font-weight: 500; color: var(--red); text-align: right")}>{live.lastError}</span></div> : null}
            <div style={css("display: flex; gap: 8px; padding-top: 8px")}>
              <button type="button" className="btn line" style={css("height: 32px")} disabled={!live || canConnect || connBusy || !!whyConn} title={whyConn ? tt(whyConn) : undefined} onClick={() => void connect(false)}>
                <span className="ms" aria-hidden="true" style={css("font-size: 16px;")}>{whyConn ? "lock" : "link_off"}</span>
                {tt("断开")}
              </button>
              <button type="button" className="btn line" style={css("height: 32px")} disabled={!live || !canConnect || connBusy || !!whyConn} title={whyConn ? tt(whyConn) : undefined} onClick={() => void connect(true)}>
                <span className="ms" aria-hidden="true" style={css("font-size: 16px;")}>{whyConn ? "lock" : "link"}</span>
                {tt("连接")}
              </button>
            </div>
            {connError ? <div style={css("font-size: 12px; color: var(--red); padding-top: 6px")}>{connError}</div> : null}
          </div>
          <div className="colh" style={css("padding-top: 16px")}>{tt("刚才发过的")}</div>
          <div style={css("flex: 1; min-height: 0; overflow: auto")}>
            {gate.history.length === 0 ? <div style={css("font-size: 12px; color: var(--faint)")}>{live ? tt("还没发过命令") : "—"}</div> : null}
            {gate.history.map((h, i) => (
              <div className="logr" key={h.at + i} title={[h.operator ? `${h.operator} 发的` : "", `${h.durationMs} ms`].filter(Boolean).join(" · ")}>
                <span className="mono" style={css("color: var(--muted)")}>{clock(h.at, true)}</span>
                <span style={css("color: var(--text-2); overflow: hidden; text-overflow: ellipsis; white-space: nowrap")}>{historyLine(h)}</span>
                <span style={{ ...css("max-width: 120px; overflow: hidden; text-overflow: ellipsis; white-space: nowrap"), color: h.success ? "var(--green)" : "var(--red)" }} title={h.error ?? undefined}>{h.success ? tt("成功") : h.error ?? tt("没成功")}</span>
              </div>
            ))}
          </div>
        </div>
      </div>
      <div style={css("display: flex; align-items: center; gap: 10px; padding: 14px 22px; border-top: 1px solid var(--line-soft)")}>
        <span style={css("font-size: 12.5px; color: var(--muted)")}>
          <span className="ms line" aria-hidden="true" style={css("font-size: 15px; color: var(--faint); vertical-align: -3px")}>{"info"}</span>
          {" "}{tt("流程在用这台设备时不能调试；每条命令 Runtime 都会记下来，包括谁发的。")}
        </span>
        <span style={css("flex: 1")}></span>
        <button type="button" className="btn line" onClick={onClose}>{tt("关闭")}</button>
      </div>
    </>
  );
}

/** 命令参数的输入：有选项的下拉，布尔的是 / 否，别的输入框（灰字是默认值）。 */
function Input({ p, value, onChange, onEnter }: { p: CommandParameterDto; value: string; onChange: (v: string) => void; onEnter: () => void }) {
  // 数或者开关其实是几选一：写的是意思，发的还是原来那个值
  if (p.choices?.length) {
    const cur = (choiceOf(p, value) ?? choiceOf(p, p.default))?.value ?? "";
    const send = (v: string) => onChange(p.kind === "boolean" ? (v.toLowerCase() === "true" ? "True" : "False") : v);
    if (p.choices.length <= 3) {
      return (
        <div className="seg" style={css("display: flex")}>
          {p.choices.map((c) => (
            <button type="button" key={c.value} className={cur === c.value ? "on" : ""} title={p.kind === "number" ? `发 ${c.value}` : undefined} onClick={() => send(c.value)}>{c.label}</button>
          ))}
        </div>
      );
    }
    return (
      <span className="sel" style={css("position: relative")}>
        <select value={cur} onChange={(e) => send(e.target.value)} aria-label={p.label || p.name}
          style={css("appearance: none; border: 0; outline: none; background: none; font: inherit; flex: 1; min-width: 0; height: 100%; cursor: pointer")}>
          {p.choices.map((c) => <option key={c.value} value={c.value}>{c.label}</option>)}
        </select>
        <span className="ms" aria-hidden="true" style={css("font-size: 20px; pointer-events: none")}>{"expand_more"}</span>
      </span>
    );
  }
  if (p.kind === "boolean") {
    const cur = (value || p.default || "").toLowerCase();
    return (
      <div className="seg" style={css("display: flex")}>
        {["true", "false"].map((v) => (
          <button type="button" key={v} className={cur === v ? "on" : ""} onClick={() => onChange(v === "true" ? "True" : "False")}>{v === "true" ? tt("是") : tt("否")}</button>
        ))}
      </div>
    );
  }
  if (p.options.length) {
    return (
      <span className="sel" style={css("position: relative")}>
        <select value={value || p.default || ""} onChange={(e) => onChange(e.target.value)} aria-label={p.label || p.name}
          style={css("appearance: none; border: 0; outline: none; background: none; font: inherit; flex: 1; min-width: 0; height: 100%; cursor: pointer")}>
          {p.options.map((o) => <option key={o} value={o}>{o}</option>)}
        </select>
        <span className="ms" aria-hidden="true" style={css("font-size: 20px; pointer-events: none")}>{"expand_more"}</span>
      </span>
    );
  }
  return (
    <span className="pv" style={css("height: 38px")}>
      <input value={value} placeholder={p.default ?? ""} aria-label={p.label || p.name} inputMode={p.kind === "number" ? "decimal" : undefined}
        onChange={(e) => onChange(e.target.value)} onKeyDown={(e) => { if (e.key === "Enter") onEnter(); }}
        style={css("font-size: 14px")} />
      {p.unit ? <span className="unit">{p.unit}</span> : null}
    </span>
  );
}
