import { useEffect, useState, type ReactNode } from "react";
import { css } from "../../design/css";
import { t as tt } from "../../i18n";
import { api } from "../../api/rest";
import type { CanvasDeviceDto, DeviceCommandDto, DeviceTypeDto } from "../../api/types";
import type { Raw } from "../../canvas/archive";
import { loopProblems, nextTagNo, splitTagNo, tagLetter, type LoopView } from "../../canvas/loops";
import { Seg } from "../designer/ui";
import { typeOf } from "./panel/common";
import { TuneDialog } from "./TuneDialog";
import { LOOP_STATE, loopNum, loopShown, type LoopLive } from "../../canvas/loopLive";

/**
 * 画布右上角的「回路」面板（设计稿 docs/design/loop/画布上定义回路）：
 * 没选回路时是这个项目的回路清单和「加一个回路」；选了一个（点清单里的一行，或者点画布上的线 / 圆圈）就是它的设置。
 * 回路 = 每隔一会儿读一个量、算一下、把结果写给另一台设备的一条指令。什么时候开始调、目标是多少，在流程里用「开始调节」那一步定。
 * 每一项改了就生效（算一步撤销），和画布一起保存。停下来时的输出、暂停时怎么办没有默认值，必须自己填。
 */
const PANEL = "position: absolute; right: 14px; top: 14px; width: 316px; max-height: calc(100% - 28px); overflow: auto; background: #fff; border-radius: 16px; padding: 14px 16px 14px; box-shadow: 0 12px 32px rgba(22,24,29,.10), 0 0 0 1px var(--line); z-index: 4; cursor: default";
const LABEL = "font-size: 11.5px; color: var(--muted); flex: none; width: 84px; line-height: 1.35";
const FIELD = "height: 30px; border-radius: 8px; box-shadow: inset 0 0 0 1px var(--edge); background: #fff; padding: 0 8px; font-size: 12px; box-sizing: border-box; min-width: 0";

function Row({ label, children, top }: { label: string; children: ReactNode; top?: boolean }) {
  return (
    <div style={css(`display: flex; align-items: ${top ? "flex-start" : "center"}; gap: 8px; min-height: 30px`)}>
      <span style={css(LABEL + (top ? "; padding-top: 7px" : ""))}>{label}</span>
      <div style={css("flex: 1; min-width: 0; display: flex; align-items: center; gap: 6px; flex-wrap: wrap")}>{children}</div>
    </div>
  );
}

function Pick({ value, options, placeholder, onChange, label }: { value: string; options: { value: string; label: string }[]; placeholder: string; onChange: (v: string) => void; label: string }) {
  const known = !value || options.some((o) => o.value === value);
  return (
    <select value={value} aria-label={label} onChange={(e) => onChange(e.target.value)} style={{ ...css(FIELD + "; flex: 1 1 100%; width: 100%; border: 0; outline: 0; text-overflow: ellipsis"), color: value ? "var(--text)" : "var(--faint)" }}>
      <option value="">{placeholder}</option>
      {known ? null : <option value={value}>{`${value}（现在没有了）`}</option>}
      {options.map((o) => <option key={o.value} value={o.value}>{o.label}</option>)}
    </select>
  );
}

/** 数字框：输到一半不是数时先不动；清空 = 不填（null）。 */
function Num({ value, onChange, label, unit, width = 76, placeholder }: { value: number | null; onChange: (v: number | null) => void; label: string; unit?: string; width?: number; placeholder?: string }) {
  const [text, setText] = useState(value == null ? "" : String(value));
  useEffect(() => {
    setText((t) => (t.trim() === "" ? value == null : Number(t) === value) ? t : value == null ? "" : String(value));
  }, [value]);
  return (
    <span style={{ ...css(FIELD + "; display: inline-flex; align-items: center; gap: 4px"), width }}>
      <input value={text} aria-label={label} inputMode="decimal" placeholder={placeholder}
        onChange={(e) => {
          const t = e.target.value;
          setText(t);
          if (t.trim() === "") { if (value != null) onChange(null); return; }
          const v = Number(t);
          if (Number.isFinite(v) && v !== value) onChange(v);
        }}
        onBlur={() => setText(value == null ? "" : String(value))}
        onKeyDown={(e) => e.stopPropagation()}
        style={css("font-family: var(--mono); font-weight: 600; font-size: 12px; width: 100%; min-width: 0; text-align: right; border: 0; outline: 0; background: transparent; padding: 0")} />
      {unit ? <span style={css("font-size: 11px; color: var(--muted); white-space: nowrap")}>{unit}</span> : null}
    </span>
  );
}

function Text({ value, onChange, label, mono, width }: { value: string; onChange: (v: string) => void; label: string; mono?: boolean; width?: number | string }) {
  const [text, setText] = useState(value);
  useEffect(() => setText(value), [value]);
  return (
    <span style={{ ...css(FIELD + "; display: inline-flex; align-items: center"), width: width ?? "100%" }}>
      <input value={text} aria-label={label} onChange={(e) => { setText(e.target.value); if (e.target.value.trim()) onChange(e.target.value.trim()); }}
        onBlur={() => setText(value)} onKeyDown={(e) => e.stopPropagation()}
        style={css(`width: 100%; min-width: 0; font-size: 12px; border: 0; outline: 0; background: transparent; padding: 0; ${mono ? "font-family: var(--mono); font-weight: 600" : "font-family: inherit; font-weight: 500"}`)} />
    </span>
  );
}

function TagBubble({ tagNo }: { tagNo: string }) {
  const [a, b] = splitTagNo(tagNo);
  return (
    <span className="mono" aria-hidden="true" style={css("width: 34px; height: 34px; border-radius: 50%; box-shadow: inset 0 0 0 1.5px var(--ind); color: var(--ind); display: inline-flex; flex-direction: column; align-items: center; justify-content: center; font-size: 8.5px; line-height: 1.25; flex: none; font-weight: 600")}>
      <span>{a || "—"}</span>
      {b ? <span style={css("font-weight: 400")}>{b}</span> : null}
    </span>
  );
}

/** 回路在调的时候，设置上面的一块：状态、目标、实际、输出和最近 10 分钟的曲线（实际是实线，目标是虚线）。 */
function LiveBlock({ id, v, outUnit }: { id: string; v: LoopLive; outUnit: string }) {
  const [pts, setPts] = useState<{ m: number[]; t: number[] } | null>(null);
  useEffect(() => {
    let alive = true;
    const get = () => {
      Promise.all([api.tagHistory(`loop.${id}.measured`, 10, 120), api.tagHistory(`loop.${id}.target`, 10, 120)]).then(([m, t]) => {
        if (!alive) return;
        const vals = (h: { points: { v: number | null }[] }) => h.points.map((p) => p.v).filter((x): x is number => x != null);
        setPts({ m: vals(m), t: vals(t) });
      }, () => { /* 曲线读不出来：只是不画，上面的数照样看 */ });
    };
    get();
    const timer = setInterval(get, 5000);
    return () => { alive = false; clearInterval(timer); };
  }, [id]);
  const st = LOOP_STATE[v.state] ?? LOOP_STATE.stopped;
  const all = pts ? [...pts.m, ...pts.t] : [];
  const lo = Math.min(...all), hi = Math.max(...all), span = hi - lo || 1;
  const line = (a: number[]) => a.map((y, i) => `${(i / Math.max(1, a.length - 1)) * 240},${60 - ((y - lo) / span) * 52 - 4}`).join(" ");
  const KV = ({ k, children }: { k: string; children: ReactNode }) => (
    <div style={css("display: flex; justify-content: space-between; align-items: baseline; padding: 4px 0; border-bottom: 1px solid var(--line-soft); font-size: 12px")}>
      <span style={css("color: var(--muted)")}>{k}</span><span className="mono">{children}</span>
    </div>
  );
  return (
    <div style={css("margin: 2px 0 8px; padding: 8px 10px 10px; border-radius: 10px; background: var(--well)")}>
      <div style={css("display: flex; align-items: center; gap: 7px; font-size: 12px; font-weight: 600; margin-bottom: 2px")}>
        <span style={{ ...css("width: 8px; height: 8px; border-radius: 50%"), background: st.color }}></span>
        <span style={{ color: st.color }}>{st.word}</span>
      </div>
      <KV k={tt("目标")}>{`${loopNum(v.target)}${v.unit ? " " + v.unit : ""}`}</KV>
      <KV k={tt("实际")}><b style={css("font-weight: 600; font-size: 13.5px")}>{`${loopNum(v.measured)}${v.unit ? " " + v.unit : ""}`}</b></KV>
      <KV k={tt("输出")}>{`${loopNum(v.output)}${outUnit ? " " + outUnit : ""}`}</KV>
      {pts && pts.m.length > 1 ? (
        <>
          <svg viewBox="0 0 240 60" preserveAspectRatio="none" style={css("width: 100%; height: 60px; margin-top: 8px; display: block")} role="img">
            <title>{tt("最近 10 分钟的目标和实际")}</title>
            {pts.t.length > 1 ? <polyline points={line(pts.t)} fill="none" vectorEffect="non-scaling-stroke" style={{ stroke: "var(--faint)", strokeWidth: 1, strokeDasharray: "4 3" }} /> : null}
            <polyline points={line(pts.m)} fill="none" vectorEffect="non-scaling-stroke" style={{ stroke: "var(--ind)", strokeWidth: 1.6 }} />
          </svg>
          <div style={css("display: flex; justify-content: space-between; font-size: 10.5px; color: var(--muted); margin-top: 2px")}><span>{tt("最近 10 min")}</span><span>{tt("虚线 目标 · 实线 实际")}</span></div>
        </>
      ) : null}
      <div style={css("font-size: 11px; color: var(--muted); line-height: 1.5; margin-top: 6px")}>{tt("现在改下面的设置，要保存、重新部署以后才生效。")}</div>
    </div>
  );
}

export function LoopsPanel({ loops, sel, devices, types, onSelect, onAdd, onPatch, onDelete, onClose, live, deployed, whyOperate }: {
  live?: Record<string, LoopLive>;
  /** 这个项目部署着（「帮我调参数」里的「现在试一下」要设备连着） */
  deployed: boolean;
  /** 现在不能往设备写的原因；能写是 null */
  whyOperate: string | null;
  loops: LoopView[]; sel: string | null; devices: CanvasDeviceDto[]; types: DeviceTypeDto[] | null;
  onSelect: (id: string | null) => void; onAdd: () => void;
  /** key：同一项连着改（一个字一个字输）算一步撤销 */
  onPatch: (id: string, patch: Raw, key: string) => void;
  onDelete: (id: string) => void; onClose: () => void;
}) {
  const ids = new Set(devices.map((d) => d.id));
  const cur = sel ? loops.find((l) => l.id === sel) : undefined;
  const nameOf = (id: string) => devices.find((d) => d.id === id)?.name ?? "";
  const readingOf = (l: LoopView) => {
    const d = devices.find((x) => x.id === l.measureDeviceId);
    const name = l.measureSource.slice(l.measureDeviceId.length + 1);
    return typeOf(types, d?.typeName ?? "")?.collectableParameters.find((p) => p.name === name) ?? null;
  };

  if (cur) {
    return (
      <div onPointerDown={(e) => e.stopPropagation()} style={css(PANEL)}>
        <Editor key={cur.id} live={live?.[cur.id]} deployed={deployed} whyOperate={whyOperate} l={cur} loops={loops} devices={devices} types={types} problems={loopProblems(cur, ids)} reading={readingOf(cur)}
          onBack={() => onSelect(null)} onPatch={(patch, key) => onPatch(cur.id, patch, key)} onDelete={() => onDelete(cur.id)} />
      </div>
    );
  }
  return (
    <div onPointerDown={(e) => e.stopPropagation()} style={css(PANEL)}>
      <div style={css("display: flex; align-items: center; gap: 8px")}>
        <span className="ms" aria-hidden="true" style={css("font-size: 18px")}>{"tune"}</span>
        <b style={css("font-size: 14px; font-weight: 600; flex: 1")}>{tt("回路")}</b>
        <button type="button" title={tt("收起")} aria-label={tt("收起回路")} style={css("color: var(--muted); display: inline-flex")} onClick={onClose}>
          <span className="ms line" aria-hidden="true" style={css("font-size: 16px")}>{"close_fullscreen"}</span>
        </button>
      </div>
      <div style={css("font-size: 12px; color: var(--muted); margin: 4px 0 10px; line-height: 1.55")}>{tt("回路 = 测一个量，自动调另一台设备。比如测压力，调泵的流量。什么时候开始调、目标是多少，由流程里的「开始调节」那一步定。")}</div>
      {loops.length ? (
        <div style={css("display: flex; flex-direction: column")}>
          {loops.map((l) => {
            const bad = loopProblems(l, ids);
            const r = readingOf(l);
            const from = l.measureTag ? `${nameOf(l.measureDeviceId) || "？"} · ${r?.displayName || l.measureSource.slice(l.measureDeviceId.length + 1)}${l.rate ? " 的变化速度" : ""}` : "";
            const to = l.outputDeviceId ? `${nameOf(l.outputDeviceId) || "？"}${l.outputParameter ? " · " + l.outputParameter : ""}` : "";
            return (
              <button key={l.id} type="button" onClick={() => onSelect(l.id)} style={css("display: flex; align-items: center; gap: 10px; padding: 8px 2px; border-top: 1px solid var(--line-soft); text-align: left; width: 100%")}>
                <TagBubble tagNo={l.tagNo} />
                <span style={css("flex: 1; min-width: 0")}>
                  <span style={css("display: block; font-size: 12.5px; font-weight: 600; white-space: nowrap; overflow: hidden; text-overflow: ellipsis")}>{l.name}</span>
                  <span style={css("display: block; font-size: 11px; color: var(--muted); white-space: nowrap; overflow: hidden; text-overflow: ellipsis")}>
                    {from || to ? `测 ${from || "—"} → 调 ${to || "—"}` : tt("还没选测什么、调什么")}
                  </span>
                </span>
                {bad.length ? <span title={`还差：${bad.join("；")}`} style={css("font-size: 11px; color: var(--amber); white-space: nowrap; flex: none")}>{tt("没填完")}</span> : null}
                <span className="ms line" aria-hidden="true" style={css("font-size: 16px; color: var(--faint); flex: none")}>{"chevron_right"}</span>
              </button>
            );
          })}
        </div>
      ) : null}
      <button type="button" className="btn line" style={css("height: 32px; justify-content: center; width: 100%; margin-top: 10px")} disabled={devices.length === 0}
        title={devices.length === 0 ? tt("先往画布上放设备") : undefined} onClick={onAdd}>
        <span className="ms" aria-hidden="true" style={css("font-size: 16px")}>{"add"}</span>
        {tt("加一个回路")}
      </button>
    </div>
  );
}

function Editor({ l, loops, devices, types, problems, reading, onBack, onPatch, onDelete, live, deployed, whyOperate }: {
  live?: LoopLive; deployed: boolean; whyOperate: string | null;
  l: LoopView; loops: LoopView[]; devices: CanvasDeviceDto[]; types: DeviceTypeDto[] | null; problems: string[];
  reading: { name: string; displayName: string; unit: string } | null;
  onBack: () => void; onPatch: (patch: Raw, key: string) => void; onDelete: () => void;
}) {
  const mDev = devices.find((d) => d.id === l.measureDeviceId);
  const oDev = devices.find((d) => d.id === l.outputDeviceId);
  const readings = typeOf(types, mDev?.typeName ?? "")?.collectableParameters ?? [];
  const readingName = l.measureSource.startsWith(l.measureDeviceId + ".") ? l.measureSource.slice(l.measureDeviceId.length + 1) : "";
  // 回路测的量的单位：测变化速度时是「原单位/min」
  const mUnit = reading ? (l.rate ? `${reading.unit}/min` : reading.unit) : "";

  // 要调的那台设备有哪些指令（只列带数字参数的：回路要往里填一个数）
  const [commands, setCommands] = useState<DeviceCommandDto[] | null>(null);
  const [cmdError, setCmdError] = useState<string | null>(null);
  const oType = oDev?.typeName ?? "";
  useEffect(() => {
    setCommands(null);
    setCmdError(null);
    if (!oType) return;
    let alive = true;
    api.commands(oType).then((c) => { if (alive) setCommands(c); }, (e) => { if (alive) setCmdError(e instanceof Error ? e.message : String(e)); });
    return () => { alive = false; };
  }, [oType]);
  const usable = (commands ?? []).filter((c) => (!c.hidden || c.name === l.outputCommand) && c.inputs.some((p) => p.kind === "number"));
  const command = usable.find((c) => c.name === l.outputCommand);
  const params = command?.inputs.filter((p) => p.kind === "number") ?? [];
  const param = params.find((p) => p.name === l.outputParameter);
  const unit = param?.unit ?? "";

  const [tuning, setTuning] = useState(false);
  const isMpc = l.algorithm === "mpc";
  const isFlow = l.algorithm === "flowpid";
  const isFeed = l.algorithm === "feedpid" || isFlow;
  const isCascade = l.algorithm === "cascadepid";
  // 这台 Runtime 现在能不能用 MPC（没装 MPC 的 Python 环境就不能）：不能时写明原因
  const [mpcWhy, setMpcWhy] = useState<string | null>(null);
  useEffect(() => { api.loopMpcStatus().then((s) => setMpcWhy(s.available ? null : s.why ?? "用不了"), () => { /* 问不到：先当能用，部署时 Runtime 还会查 */ }); }, []);
  const fmt = (v: number) => (Math.abs(v) >= 100 ? v.toFixed(0) : Math.abs(v) >= 10 ? v.toFixed(1) : String(Number(v.toPrecision(3))));

  const pickReading = (name: string) => {
    const r = readings.find((x) => x.name === name);
    const patch: Raw = { MeasureTag: name ? `${l.measureDeviceId}.${name}` : null };
    if (r && !l.tagNo) patch.TagNo = nextTagNo(tagLetter(r.displayName || r.name, r.unit), loops.filter((x) => x.id !== l.id).map((x) => x.tagNo));
    // 名字还是自动起的「回路 1」：换成测的那个量的名字
    if (r && /^回路 \d+$/.test(l.name) && !loops.some((x) => x.id !== l.id && x.name === (r.displayName || r.name))) patch.Name = r.displayName || r.name;
    onPatch(patch, "measure");
  };
  const pickCommand = (name: string) => {
    const c = usable.find((x) => x.name === name);
    const nums = c?.inputs.filter((p) => p.kind === "number") ?? [];
    pickParam(name, nums.length === 1 ? nums[0].name : "", nums.length === 1 ? nums[0] : undefined);
  };
  const pickParam = (cmd: string, name: string, p = params.find((x) => x.name === name)) => {
    const patch: Raw = { OutputCommand: cmd || null, OutputParameter: name || null };
    // 输出范围还空着：先用驱动给这个参数写的上下限（都有的时候）
    if (p && p.min != null && p.max != null && l.outMin == null && l.outMax == null) { patch.OutputMin = p.min; patch.OutputMax = p.max; }
    onPatch(patch, "output");
  };

  return (
    <div style={css("display: flex; flex-direction: column; gap: 6px")}>
      <div style={css("display: flex; align-items: center; gap: 6px; margin-bottom: 2px")}>
        <button type="button" title={tt("回到回路清单")} aria-label={tt("回到回路清单")} style={css("color: var(--muted); display: inline-flex; margin-left: -4px")} onClick={onBack}>
          <span className="ms line" aria-hidden="true" style={css("font-size: 18px")}>{"chevron_left"}</span>
        </button>
        <span className="ms" aria-hidden="true" style={css("font-size: 17px; color: var(--ind)")}>{"tune"}</span>
        <b style={css("font-size: 14px; font-weight: 600; flex: 1; white-space: nowrap; overflow: hidden; text-overflow: ellipsis")}>{l.name}</b>
        <button type="button" className="tbtn danger" title={tt("删掉这个回路")} aria-label={tt("删掉这个回路")} onClick={onDelete}>
          <span className="tbtn-c" style={css("width: 28px; height: 28px")}>
            <span className="ms" aria-hidden="true" style={css("font-size: 16px")}>{"delete"}</span>
          </span>
        </button>
      </div>

      {loopShown(live) ? <LiveBlock id={l.id} v={live} outUnit={unit} /> : null}
      <Row label={tt("名字")}><Text value={l.name} label={tt("回路的名字")} onChange={(v) => onPatch({ Name: v }, "name")} /></Row>
      <Row label={tt("位号")}>
        <Text value={l.tagNo} label={tt("位号")} mono width={110} onChange={(v) => onPatch({ TagNo: v }, "tagno")} />
        <span style={css("font-size: 11px; color: var(--faint)")}>{tt("圆圈里写的")}</span>
      </Row>

      <Row label={tt("测什么")} top>
        <Pick value={l.measureDeviceId} label={tt("测哪台设备")} placeholder={tt("选设备")} options={devices.map((d) => ({ value: d.id, label: d.name }))}
          onChange={(v) => onPatch({ MeasureDeviceId: v || null, MeasureTag: null }, "measure-dev")} />
        {l.measureDeviceId ? (
          readings.length || readingName ? (
            <Pick value={readingName} label={tt("测哪个读数")} placeholder={tt("选读数")} onChange={pickReading}
              options={readings.map((r) => ({ value: r.name, label: r.unit ? `${r.displayName || r.name}（${r.unit}）` : r.displayName || r.name }))} />
          ) : <span style={css("font-size: 11.5px; color: var(--amber)")}>{types ? tt("这种设备没有能测的读数") : tt("正在读设备的读数…")}</span>
        ) : null}
      </Row>
      {readingName ? (
        <>
          <Row label={tt("测的是")}>
            <div style={css("flex: 1")}>
              <Seg value={l.rate ? "rate" : "value"} onChange={(v) => onPatch(v === "rate" ? { MeasureRateWindowSeconds: 30, MeasureRateInvert: true } : { MeasureRateWindowSeconds: null, MeasureRateInvert: null }, "rate")}
                options={[{ value: "value", label: tt("读数本身") }, { value: "rate", label: tt("它的变化速度"), title: tt("每分钟变多少。比如电子秤只有重量：重量每分钟少多少克，就是进料的流速") }]} />
            </div>
          </Row>
          {l.rate ? (
            <>
              <Row label={tt("哪边算正")}>
                <div style={css("flex: 1")}>
                  <Seg value={l.rate.invert ? "down" : "up"} onChange={(v) => onPatch({ MeasureRateInvert: v === "down" }, "rate-invert")}
                    options={[{ value: "down", label: tt("减少算正"), title: tt("读数往下掉得越快，数越大（料瓶的重量）") }, { value: "up", label: tt("增加算正"), title: tt("读数往上涨得越快，数越大（接收瓶的重量）") }]} />
                </div>
              </Row>
              <Row label={tt("平均多久")}>
                <Num value={l.rate.windowSeconds} label={tt("算变化速度时平均多久")} unit="s" onChange={(v) => onPatch({ MeasureRateWindowSeconds: v ?? 30 }, "rate-window")} />
                <span style={css("font-size: 11px; color: var(--faint)")}>{`得 ${mUnit}`}</span>
              </Row>
              <div style={css("font-size: 11px; color: var(--muted); line-height: 1.5")}>{tt("拿最近这么久的读数拟一条直线算出来的。越长越稳、反应越慢；刚部署、设备刚连上时要等半个这么久才有数。")}</div>
            </>
          ) : null}
        </>
      ) : null}

      <Row label={tt("调什么")} top>
        <Pick value={l.outputDeviceId} label={tt("调哪台设备")} placeholder={tt("选设备")} options={devices.map((d) => ({ value: d.id, label: d.name }))}
          onChange={(v) => onPatch({ OutputDeviceId: v || null, OutputCommand: null, OutputParameter: null }, "output-dev")} />
        {l.outputDeviceId ? (
          cmdError ? <span style={css("font-size: 11.5px; color: var(--red)")}>{`指令读不出来：${cmdError}`}</span>
            : commands == null ? <span style={css("font-size: 11.5px; color: var(--muted)")}>{tt("正在读设备的指令…")}</span>
              : usable.length || l.outputCommand ? (
                <>
                  <Pick value={l.outputCommand} label={tt("用哪条指令")} placeholder={tt("选指令")} options={usable.map((c) => ({ value: c.name, label: c.name }))} onChange={pickCommand} />
                  {l.outputCommand && (params.length > 1 || (l.outputParameter && !param)) ? (
                    <Pick value={l.outputParameter} label={tt("填哪个参数")} placeholder={tt("选参数")} onChange={(v) => pickParam(l.outputCommand, v)}
                      options={params.map((p) => ({ value: p.name, label: p.unit ? `${p.label || p.name}（${p.unit}）` : p.label || p.name }))} />
                  ) : null}
                </>
              ) : <span style={css("font-size: 11.5px; color: var(--amber)")}>{tt("这种设备没有带数字参数的指令，回路调不了它")}</span>
        ) : null}
      </Row>

      <div style={css("height: 1px; background: var(--line-soft); margin: 4px 0")}></div>

      <Row label={tt("算法")}>
        <div style={css("flex: 1")}>
          <select value={isMpc ? "mpc" : isFlow ? "flowpid" : isFeed ? "feedpid" : isCascade ? "cascadepid" : "pid"} aria-label={tt("算法")} onChange={(e) => onPatch({ Algorithm: e.target.value }, "algorithm")}
            title={isMpc && mpcWhy ? tt(mpcWhy) : undefined} style={css(FIELD + "; width: 100%; border: 0; outline: 0")}>
            <option value="pid">{tt("PID（通用）")}</option>
            <option value="feedpid">{tt("防超调 PID（称重加料）")}</option>
            <option value="flowpid">{tt("防超调 PID（流量计加料）")}</option>
            <option value="cascadepid">{tt("控温 PID（调循环器的设定温度）")}</option>
            <option value="mpc" disabled={!isMpc && !!mpcWhy}>{mpcWhy && !isMpc ? tt("MPC（这台机器没装，用不了）") : tt("MPC（按模型往前算）")}</option>
          </select>
        </div>
      </Row>
      {isMpc ? (
        <>
          {mpcWhy ? <div style={css("font-size: 11.5px; color: var(--red); line-height: 1.5")}>{`这台机器现在用不了 MPC：${mpcWhy}。部署以后这个回路开不起来。`}</div> : null}
          <div style={css("font-size: 11.5px; color: var(--muted); margin-top: 2px")}>{tt("模型（设备怎么响应）")}</div>
          {l.model ? (
            <div style={css("border-radius: 8px; background: var(--well); padding: 2px 10px; font-size: 12px")}>
              {([
                [`输出每加 1${unit ? " " + unit : ""}，测量最后${l.model.gain >= 0 ? "升" : "降"}`, `${fmt(Math.abs(l.model.gain))}${mUnit ? " " + mUnit : ""}`],
                ["变到位大概要", `${fmt(l.model.timeConstantSeconds * 3)} s`],
                ["改了以后过多久才开始动", `${fmt(l.model.delaySeconds)} s`],
              ] as const).map(([k, v], i) => (
                <div key={k} style={css(`display: flex; justify-content: space-between; gap: 8px; padding: 5px 0; ${i ? "border-top: 1px solid var(--line-soft)" : ""}`)}>
                  <span style={css("color: var(--muted)")}>{k}</span><span className="mono" style={css("white-space: nowrap")}>{v}</span>
                </div>
              ))}
            </div>
          ) : <div style={css("font-size: 11.5px; color: var(--amber); line-height: 1.5")}>{tt("还没有模型。点下面「帮我调参数」，算出设备怎么响应以后点「用这个模型做 MPC」。")}</div>}
          <Row label={tt("往前看多远")}>
            <Num value={l.mpcHorizon} label={tt("往前看多远")} unit="s" placeholder={tt("自动")} width={96} onChange={(v) => onPatch({ MpcHorizonSeconds: v }, "horizon")} />
            <span style={css("font-size: 11px; color: var(--faint)")}>{tt("空着按模型定")}</span>
          </Row>
          <Seg value={l.mpcWeight} onChange={(v) => onPatch({ MpcWeight: v }, "weight")}
            options={[{ value: "tight", label: tt("跟得紧"), title: tt("目标跟得紧，输出动得勤") }, { value: "normal", label: tt("适中") }, { value: "steady", label: tt("动得稳"), title: tt("输出动得慢、动得少，到目标慢一点") }]} />
          <Row label={tt("测量不许超过")}>
            <Num value={l.measuredMin} label={tt("测量下限")} width={58} placeholder={tt("不管")} onChange={(v) => onPatch({ MeasuredMin: v }, "ymin")} />
            <span style={css("color: var(--faint)")}>{"–"}</span>
            <Num value={l.measuredMax} label={tt("测量上限")} width={mUnit ? 112 : 58} unit={mUnit || undefined} placeholder={tt("不管")} onChange={(v) => onPatch({ MeasuredMax: v }, "ymax")} />
          </Row>
          <div style={css("font-size: 11px; color: var(--muted); line-height: 1.5")}>{tt("这是按模型提前收，模型不准时还是可能超，不是保证。一定不能超的要靠联锁。")}</div>
        </>
      ) : (
        <>
          <Row label={isCascade ? tt("比例 · 积分时间 · 微分时间") : tt("比例 · 积分 · 微分")}>
            <Num value={l.kp} label={tt("比例")} width={56} onChange={(v) => onPatch({ Kp: v ?? 0 }, "kp")} />
            <Num value={l.ki} label={tt("积分")} width={56} onChange={(v) => onPatch({ Ki: v ?? 0 }, "ki")} />
            <Num value={l.kd} label={tt("微分")} width={56} onChange={(v) => onPatch({ Kd: v ?? 0 }, "kd")} />
          </Row>
          {isCascade ? (
            <div style={css("font-size: 11px; color: var(--muted); line-height: 1.5")}>
              {tt("从微反应器的串级控温原样搬过来的：测物料温度，输出是给循环器的设定温度。后两个数是积分时间、微分时间（秒）。原来用的是 0.5 · 300 · 30，5 秒调一次。输出最多离目标 ±30 ℃。")}
              {l.kp === 0.5 && l.ki === 300 && l.kd === 30 ? null : (
                <button type="button" className="link" style={css("margin-left: 6px; color: var(--ind); font-weight: 600")} onClick={() => onPatch({ Kp: 0.5, Ki: 300, Kd: 30, PeriodSeconds: 5 }, "cascade-defaults")}>{tt("用原来的数")}</button>
              )}
            </div>
          ) : null}
          {isFeed ? (
            <div style={css("font-size: 11px; color: var(--muted); line-height: 1.5")}>
              {isFlow
                ? tt("流量计驱动里原来用的是 1.8 · 0.15 · 0.12，20 秒调一次。这三个数是「每个周期」的，周期改了要跟着重调。只管往上加料的情况（测得比目标高就减小输出）。")
                : tt("天平驱动里原来用的是 1.5 · 0.10 · 0.08，20 秒调一次。这三个数是「每个周期」的，周期改了要跟着重调。只管往上加料的情况（测得比目标高就减小输出）。")}
              {(isFlow ? l.kp === 1.8 && l.ki === 0.15 && l.kd === 0.12 : l.kp === 1.5 && l.ki === 0.1 && l.kd === 0.08) ? null : (
                <button type="button" className="link" style={css("margin-left: 6px; color: var(--ind); font-weight: 600")}
                  onClick={() => onPatch(isFlow ? { Kp: 1.8, Ki: 0.15, Kd: 0.12, PeriodSeconds: 20 } : { Kp: 1.5, Ki: 0.1, Kd: 0.08, PeriodSeconds: 20 }, "feed-defaults")}>{tt("用原来的数")}</button>
              )}
            </div>
          ) : null}
        </>
      )}
      <button type="button" className="btn line" style={css("height: 30px; justify-content: center; width: 100%; font-size: 12.5px")}
        disabled={!l.measureTag || !l.outputDeviceId || !l.outputCommand || !l.outputParameter} onClick={() => setTuning(true)}
        title={!l.measureTag || !l.outputCommand || !l.outputParameter ? tt("先选好测什么、调什么") : tt("试一下设备怎么响应：给一组建议的比例、积分、微分，也可以拿算出来的模型做 MPC")}>
        <span className="ms" aria-hidden="true" style={css("font-size: 15px")}>{"auto_fix_high"}</span>
        {tt("帮我调参数")}
      </button>
      {tuning ? (
        <TuneDialog loop={l} deployed={deployed} whyNot={whyOperate} unit={mUnit} outUnit={unit}
          measureName={`${mDev?.name ?? ""} ${reading?.displayName || readingName}${l.rate ? " 的变化速度" : ""}`.trim()} outputName={`${oDev?.name ?? ""} ${param?.label || l.outputParameter}`.trim()}
          onClose={() => setTuning(false)}
          mpcWhy={mpcWhy}
          onUseModel={(m) => {
            onPatch({ Algorithm: "mpc", ModelGain: m.gain, ModelTimeConstantSeconds: m.timeConstantSeconds, ModelDelaySeconds: m.delaySeconds, ModelFitPercent: m.fitPercent, ModelBaseOutput: m.baseOutput, ModelBaseMeasured: m.baseMeasured }, "model");
            setTuning(false);
          }}
          onApply={(pid) => { onPatch({ Algorithm: "pid", Kp: pid.kp, Ki: pid.ki, Kd: pid.kd, Reverse: pid.reverse }, "tune"); setTuning(false); }} />
      ) : null}
      {isMpc || isFeed || isCascade ? null : (
        <Row label={tt("测得比目标高时")}>
          <div style={css("flex: 1")}>
            <Seg value={l.reverse ? "up" : "down"} onChange={(v) => onPatch({ Reverse: v === "up" }, "reverse")}
              options={[{ value: "down", label: tt("减小输出"), title: tt("一般的情况：压力高了就把泵调慢") }, { value: "up", label: tt("加大输出"), title: tt("反过来的情况：比如温度高了要加大制冷") }]} />
          </div>
        </Row>
      )}
      <Row label={tt("多久调一次")}><Num value={l.period} label={tt("多久调一次")} unit="s" onChange={(v) => onPatch({ PeriodSeconds: v }, "period")} /></Row>
      <Row label={tt("输出范围")}>
        <Num value={l.outMin} label={tt("输出下限")} width={58} onChange={(v) => onPatch({ OutputMin: v }, "min")} />
        <span style={css("color: var(--faint)")}>{"–"}</span>
        <Num value={l.outMax} label={tt("输出上限")} width={unit ? 104 : 58} unit={unit || undefined} onChange={(v) => onPatch({ OutputMax: v }, "max")} />
      </Row>
      <Row label={tt("每次最多变")}>
        <Num value={l.maxStep} label={tt("每次最多变多少")} width={unit ? 118 : 76} unit={unit || undefined} placeholder={tt("不限")} onChange={(v) => onPatch({ MaxStep: v }, "step")} />
        <span style={css("font-size: 11px; color: var(--faint)")}>{tt("空着不限")}</span>
      </Row>

      <div style={css("height: 1px; background: var(--line-soft); margin: 4px 0")}></div>

      <Row label={tt("停下来时输出写成")}><Num value={l.safe} label={tt("停下来时输出写成多少")} width={unit ? 118 : 76} unit={unit || undefined} onChange={(v) => onPatch({ SafeOutput: v }, "safe")} /></Row>
      <div style={css("font-size: 11.5px; color: var(--muted); margin-top: 2px")}>{tt("流程暂停时")}</div>
      <Seg value={l.onPause} onChange={(v) => onPatch({ OnPause: v }, "pause")}
        options={[{ value: "hold", label: tt("保持输出"), title: tt("输出停在现在的数上，不再调；继续以后接着调") }, { value: "safe", label: tt("写成安全输出"), title: tt("把输出写成上面「停下来时」的那个数；继续以后接着调") }, { value: "continue", label: tt("照常调"), title: tt("暂停不管它，一直调") }]} />

      {problems.length ? (
        <div style={css("display: flex; gap: 6px; font-size: 11.5px; color: var(--amber); line-height: 1.55; margin-top: 6px")}>
          <span className="ms" aria-hidden="true" style={css("font-size: 14px; margin-top: 2px")}>{"info"}</span>
          <span>{`还差：${problems.join("；")}。填完以前，这个项目部署以后流程不能运行。`}</span>
        </div>
      ) : (
        <div style={css("font-size: 11.5px; color: var(--muted); line-height: 1.55; margin-top: 6px")}>
          {`填完了。目标是多少${mUnit ? "（" + mUnit + "）" : ""}、什么时候开始调，到「流程设计」里加「开始调节」那一步来定。`}
        </div>
      )}
    </div>
  );
}
