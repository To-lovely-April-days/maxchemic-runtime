import { useEffect, useMemo, useState } from "react";
import { css } from "../../../design/css";
import { t as tt } from "../../../i18n";
import { api } from "../../../api/rest";
import { useLive } from "../../../api/live";
import type { CanvasDeviceDto, CommandParameterDto, DeviceDto, SerialPortDto } from "../../../api/types";
import { deviceParams, type Canvas } from "../../../canvas/archive";
import { connSummary, DOT, errText, paramValue, stateText, VIA } from "./common";
import { useControl } from "../../../app/control";

/**
 * 「连接设置」（画板 Helm-DevConn）：驱动的配置参数（/device-types/{类型}/parameters）。
 * 值存在画布存档里这台设备的 Parameters（archive.setDeviceParams，空着 = 驱动默认值），Runtime 部署时才套到驱动上：
 * 所以「保存」= 画布改动 + 存项目；部署着、没有流程在跑时可以顺手重新部署，别的情况下次部署生效。
 * 部署着的设备还列出「现在在用」的值（/devices/{id}/parameters），和填的不一样的标出来。
 */

/** 返回 null 表示都好了；否则是一句给人看的话。 */
export type SaveParams = (values: Record<string, string | null>, redeploy: boolean) => Promise<{ ok: boolean; message: string }>;

const MQTT_NO = "MQTT设备编号";
const SERIAL = ["串口号", "波特率", "停止位", "数据位", "校验位"];
const VIA_HINT: Record<string, string> = {
  Direct: "电脑的串口直接接设备，下面填串口参数。",
  PLC: "经 PLC 转发到设备。",
  ModbusTcp: "经网线按 Modbus TCP 连。",
  ZLanGateway: "经 ZLAN 网关（串口服务器）转发。",
  RemoteServer: "经远程服务器连，要填 DTU 序列号。",
  Mqtt: "设备接在网关上，读数是网关经 MQTT 推过来的（按网关的节奏，不是每秒现读），指令也经 MQTT 发给网关、等它回执。指令和流程还是原来那一套。",
};
/** 选项的人话（原值照样写在前面，和画板「None · 不校验」一样） */
const OPTION_WORD: Record<string, Record<string, string>> = {
  校验位: { None: "None · 不校验", Odd: "Odd · 奇校验", Even: "Even · 偶校验", Mark: "Mark", Space: "Space" },
  停止位: { One: "1", Two: "2", OnePointFive: "1.5", None: "None" },
};

function optWord(p: CommandParameterDto, o: string): string {
  if (p.name === "通信方式") return VIA[o] ?? o;
  return OPTION_WORD[p.name]?.[o] ?? o;
}

/** 字段名：驱动的说明短就用说明，长的用参数名（说明放到下面一行） */
function title(p: CommandParameterDto): { head: string; hint: string | null } {
  const l = p.label?.trim() ?? "";
  if (!l || l === p.name) return { head: p.name, hint: null };
  if (l.length <= 12 && !/[（(]/.test(l)) return { head: l, hint: null };
  return { head: p.name, hint: l };
}

function rangeOf(p: CommandParameterDto): string {
  if (p.min != null && p.max != null) return `${p.min}–${p.max}`;
  if (p.min != null) return `≥ ${p.min}`;
  if (p.max != null) return `≤ ${p.max}`;
  return "";
}

function bad(p: CommandParameterDto, v: string): string | null {
  if (p.kind !== "number" || v.trim() === "") return null;
  const n = Number(v);
  if (!Number.isFinite(n)) return "要填一个数";
  if (p.min != null && n < p.min) return `不能小于 ${p.min}`;
  if (p.max != null && n > p.max) return `不能大于 ${p.max}`;
  return null;
}

export function ConnTab({ d, canvas, deployed, live, params, paramsError, current, dirty, redeploy, onClose, onSave }: {
  d: CanvasDeviceDto; canvas: Canvas; deployed: boolean; live: DeviceDto | undefined;
  params: CommandParameterDto[] | null; paramsError: string | null; current: Record<string, string> | null;
  dirty: boolean; redeploy: { ok: boolean; why: string | null }; onClose: () => void; onSave: SaveParams;
}) {
  const saved = deviceParams(canvas, d.id);
  const initial = useMemo(() => Object.fromEntries((params ?? []).map((p) => [p.name, paramValue(p, saved)])), [params, saved]);
  const [edits, setEdits] = useState<Record<string, string>>({});
  const [ports, setPorts] = useState<SerialPortDto[] | null>(null);
  const [portsError, setPortsError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const whyEdit = useControl().whyEdit; // 连接设置存进项目：只有现场能改
  const [done, setDone] = useState<{ ok: boolean; message: string } | null>(null);
  const devices = useLive((s) => s.devices);
  const [now] = useState(() => Date.now());

  useEffect(() => {
    api.serialPorts().then(setPorts, (e) => setPortsError(errText(e)));
  }, []);
  // 能不能选 MQTT：这台电脑上有没有这种设备的 MQTT 说明文件
  const [mqtt, setMqtt] = useState<{ ready: boolean; file: string; folder: string } | null>(null);
  const hasMqtt = !!params?.some((p) => p.name === "通信方式" && p.options.includes("Mqtt"));
  useEffect(() => {
    if (hasMqtt) api.mqttSupport(d.typeName).then(setMqtt, () => setMqtt(null));
  }, [hasMqtt, d.typeName]);

  const value = (p: CommandParameterDto) => edits[p.name] ?? initial[p.name] ?? "";
  const set = (p: CommandParameterDto, v: string) => { setEdits((x) => ({ ...x, [p.name]: v })); setDone(null); };
  const changed = (params ?? []).filter((p) => edits[p.name] !== undefined && edits[p.name] !== initial[p.name]);
  const problems = (params ?? []).map((p) => bad(p, value(p))).filter(Boolean);

  const via = params?.find((p) => p.name === "通信方式");
  const viaMqtt = !!via && value(via) === "Mqtt";
  // 走 MQTT 时串口那几项用不上，不显示；「MQTT设备编号」只在走 MQTT 时显示
  const serial = viaMqtt ? [] : (params ?? []).filter((p) => SERIAL.includes(p.name)).sort((a, b) => SERIAL.indexOf(a.name) - SERIAL.indexOf(b.name));
  const mqttNo = viaMqtt ? (params ?? []).filter((p) => p.name === MQTT_NO) : [];
  const others = (params ?? []).filter((p) => p !== via && !SERIAL.includes(p.name) && p.name !== MQTT_NO);
  const mqttMissing = mqtt && !mqtt.ready ? `这台电脑上还没有这种设备的 MQTT 说明文件：把 ${mqtt.file} 放进 ${mqtt.folder}，再重启 Runtime` : null;

  const save = async () => {
    const patch: Record<string, string | null> = {};
    for (const p of changed) {
      const v = value(p).trim();
      patch[p.name] = v === "" || v === (p.default ?? "") ? null : v;
    }
    setBusy(true);
    setDone(null);
    try {
      const r = await onSave(patch, redeploy.ok);
      setDone(r);
      if (r.ok) setEdits({});
    } finally {
      setBusy(false);
    }
  };

  const nameOf = (devId: string) => (devId === d.id ? "本设备" : devices.find((x) => x.id === devId)?.name ?? devId);

  const field = (p: CommandParameterDto) => {
    const t = title(p);
    const v = value(p);
    const cur = current?.[p.name];
    const differs = cur !== undefined && cur !== v;
    const problem = bad(p, v);
    let input: React.ReactNode;
    const opts = p.name === "串口号"
      ? [...new Set([...p.options, ...(ports ?? []).map((x) => x.name), ...(v ? [v] : [])])]
      : p.options.length && v && !p.options.includes(v) ? [...p.options, v] : p.options;
    if (p.kind === "boolean") {
      const cur2 = v.toLowerCase();
      input = (
        <div className="seg" style={css("display: flex")}>
          {["true", "false"].map((x) => (
            <button type="button" key={x} className={cur2 === x ? "on" : ""} aria-pressed={cur2 === x} onClick={() => set(p, x === "true" ? "True" : "False")}>{x === "true" ? tt("是") : tt("否")}</button>
          ))}
        </div>
      );
    } else if (opts.length && opts.length <= 4 && opts.every((o) => optWord(p, o).length <= 4)) {
      input = (
        <div className="seg" style={css("display: flex")}>
          {opts.map((o) => <button type="button" key={o} className={v === o ? "on" : ""} aria-pressed={v === o} onClick={() => set(p, o)}>{optWord(p, o)}</button>)}
        </div>
      );
    } else if (opts.length) {
      input = (
        <span className="sel">
          <select value={v} onChange={(e) => set(p, e.target.value)} aria-label={t.head}
            style={css("appearance: none; border: 0; outline: none; background: none; font: inherit; flex: 1; min-width: 0; height: 100%; cursor: pointer")}>
            {opts.map((o) => <option key={o} value={o}>{optWord(p, o)}</option>)}
          </select>
          <span className="ms" aria-hidden="true" style={css("font-size: 20px; pointer-events: none")}>{"expand_more"}</span>
        </span>
      );
    } else {
      input = (
        <span className={problem ? "pv bad" : "pv"} style={css("height: 38px")}>
          <input value={v} placeholder={p.default ?? ""} aria-label={t.head} inputMode={p.kind === "number" ? "decimal" : undefined}
            onChange={(e) => set(p, e.target.value)} style={css("font-size: 13px")} />
          {p.unit && !/[~～–-]/.test(p.unit) ? <span className="unit">{p.unit}</span> : null}
        </span>
      );
    }
    return (
      <div key={p.name} style={css("min-width: 0")}>
        <div className="fl">
          <span title={p.label || p.name} style={css("white-space: nowrap; overflow: hidden; text-overflow: ellipsis")}>{t.head}</span>
          <span className="r">{rangeOf(p)}</span>
        </div>
        {input}
        {problem ? <div style={css("font-size: 11.5px; color: var(--red); padding-top: 4px")}>{problem}</div> : null}
        {differs ? <div style={css("font-size: 11.5px; color: var(--amber); padding-top: 4px")}>{`现在在用 ${optWord(p, cur!) || "（空）"}`}</div> : null}
        {t.hint ? <div style={css("font-size: 11px; color: var(--faint); padding-top: 4px; line-height: 1.4")}>{t.hint}</div> : null}
      </div>
    );
  };

  const curSummary = current ? connSummary(current) : "";
  const note = done
    ? done.message
    : redeploy.ok ? "保存项目，再重新部署：所有设备按新设置重新连一遍"
      : deployed ? `${redeploy.why ?? "现在不能重新部署"}：先保存，下次部署时生效`
        : "保存以后这台设备马上按新设置重新连（流程在用它时等流程结束）；别的设备不动";

  return (
    <>
      <div style={css("flex: 1; min-height: 0; display: flex; gap: 0")}>
        <div className="col" style={css("flex: 1; min-width: 0; padding: 18px 26px 14px; gap: 20px; overflow: auto")}>
          {paramsError ? <div className="check err"><span className="ms" aria-hidden="true">{"error"}</span><span>{`驱动的连接参数读不出来：${paramsError}`}</span></div> : null}
          {!params && !paramsError ? <div className="muted">{tt("正在读驱动的连接参数…")}</div> : null}
          {params && params.length === 0 ? <div className="muted">{tt("这种设备的驱动没有连接参数。")}</div> : null}
          {params && params.length ? (
            <>
              <div>
                <div className="sec">{tt("怎么连")}</div>
                {via ? (
                  <>
                    <div className="seg" style={css("display: flex")}>
                      {(via.options.length ? via.options : [value(via)]).map((o) => (
                        <button type="button" key={o} className={value(via) === o ? "on" : ""} aria-pressed={value(via) === o} onClick={() => set(via, o)}
                          disabled={o === "Mqtt" && !!mqttMissing && value(via) !== o} title={o === "Mqtt" && mqttMissing ? mqttMissing : undefined}
                          style={o === "Mqtt" && mqttMissing && value(via) !== o ? css("opacity: .45; cursor: not-allowed") : undefined}>{VIA[o] ?? o}</button>
                      ))}
                    </div>
                    <div style={css("font-size: 12px; color: var(--muted); padding-top: 8px")}>
                      {VIA_HINT[value(via)] ?? ""}
                      {hasMqtt && mqttMissing ? <span style={css("display: block; padding-top: 4px; color: var(--amber)")}>{`MQTT 现在选不了：${mqttMissing}。`}</span> : null}
                      {current?.["通信方式"] !== undefined && current["通信方式"] !== value(via) ? <span style={css("color: var(--amber)")}>{` 现在在用「${VIA[current["通信方式"]] ?? current["通信方式"]}」。`}</span> : null}
                    </div>
                  </>
                ) : (
                  <div style={css("font-size: 12.5px; color: var(--muted)")}>{tt("这种设备的驱动没有「通信方式」这一项，按驱动自己的方式连，这里改不了。")}</div>
                )}
              </div>
              {mqttNo.length ? (
                <div>
                  <div className="sec">MQTT</div>
                  <div className="g2">{mqttNo.map(field)}</div>
                </div>
              ) : null}
              {serial.length ? (
                <div>
                  <div className="sec">{tt("串口")}</div>
                  <div className="g2">{serial.map(field)}</div>
                </div>
              ) : null}
              {others.length ? (
                <div>
                  <div className="sec">{tt("设备")}</div>
                  <div className="g2">{others.map(field)}</div>
                </div>
              ) : null}
            </>
          ) : null}
        </div>
        <div className="col" style={css("width: 340px; padding: 18px 22px 12px; background: var(--well); border-left: 1px solid var(--line-soft); overflow: auto")}>
          <div className="colh">{tt("现在的连接")}</div>
          <div style={css("background: #fff; border-radius: 14px; box-shadow: inset 0 0 0 1px #ECEEF2; padding: 4px 14px 12px")}>
            <div className="kv" style={css("border-top: 0")}>
              <span>{tt("状态")}</span>
              <span style={css("display: inline-flex; align-items: center; gap: 6px; font-family: inherit")}>
                <span style={{ ...css("width: 8px; height: 8px; border-radius: 50%"), background: live ? DOT[live.state] : "var(--faint)" }}></span>
                {live ? stateText(live, now) : tt("Runtime 里还没有")}
              </span>
            </div>
            {live ? (
              <>
                <div className="kv"><span>{tt("实际在用")}</span><span>{curSummary || "—"}</span></div>
                {live.lastError ? <div className="kv"><span>{tt("上次出错")}</span><span style={css("font-family: inherit; font-weight: 500; color: var(--red); text-align: right")}>{live.lastError}</span></div> : null}
                {live.simulation ? <div className="kv"><span>{tt("模式")}</span><span style={css("font-family: inherit; font-weight: 500")}>{tt("模拟（不连真设备）")}</span></div> : null}
              </>
            ) : null}
            <div style={css("display: flex; gap: 8px; padding-top: 10px")}>
              <button type="button" className="btn line" style={css("height: 32px")} disabled title={tt("还没做")}>
                <span className="ms" aria-hidden="true" style={css("font-size: 16px;")}>{"network_check"}</span>
                {tt("试一下能不能连上")}
              </button>
            </div>
          </div>
          {viaMqtt ? null : (
            <>
          <div className="colh" style={css("padding-top: 18px")}>{tt("这台电脑上的串口")}</div>
          <div style={css("background: #fff; border-radius: 14px; box-shadow: inset 0 0 0 1px #ECEEF2; padding: 4px 14px 6px")}>
            {portsError ? <div style={css("font-size: 12px; color: var(--red); padding: 6px 0")}>{`读不出来：${portsError}`}</div> : null}
            {ports && ports.length === 0 ? <div style={css("font-size: 12px; color: var(--muted); padding: 6px 0")}>{tt("这台电脑上没有串口")}</div> : null}
            {(ports ?? []).map((x, i) => (
              <div className="kv" key={x.name} style={i === 0 ? css("border-top: 0") : undefined}>
                <span style={css("overflow: hidden; text-overflow: ellipsis; white-space: nowrap")} title={x.name}>{x.name}</span>
                <span style={css(x.usedBy ? "font-family: inherit; font-weight: 500; white-space: nowrap" : "font-family: inherit; font-weight: 500; color: var(--muted); white-space: nowrap")}>{x.usedBy ? `${nameOf(x.usedBy)}在用` : tt("空着")}</span>
              </div>
            ))}
          </div>
            </>
          )}
        </div>
      </div>
      <div style={css("display: flex; align-items: center; gap: 10px; padding: 14px 22px; border-top: 1px solid var(--line-soft)")}>
        <span role={done ? "status" : undefined} style={{ ...css("font-size: 12.5px; min-width: 0"), color: done ? (done.ok ? "var(--green)" : "var(--red)") : "var(--muted)" }}>
          {note}
          {!done && dirty ? tt("；画布上别的没保存的改动也会一起存") : ""}
        </span>
        <span style={css("flex: 1")}></span>
        <button type="button" className="btn line" onClick={onClose}>{changed.length ? tt("不改") : tt("关闭")}</button>
        <button type="button" className="btn primary" disabled={busy || changed.length === 0 || problems.length > 0 || !params || !!whyEdit} title={whyEdit ? tt(whyEdit) : undefined} onClick={() => void save()}>
          {whyEdit ? <span className="ms" aria-hidden="true" style={css("font-size: 17px;")}>{"lock"}</span> : null}
          {busy ? (redeploy.ok ? tt("正在保存、重新部署…") : tt("正在保存…")) : redeploy.ok ? tt("保存并重新部署") : tt("保存")}
        </button>
      </div>
    </>
  );
}
