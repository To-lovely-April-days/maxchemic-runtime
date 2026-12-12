import { useEffect, useState, type ReactNode } from "react";
import { css } from "../../design/css";
import { t as tt } from "../../i18n";
import { api } from "../../api/rest";
import type { CanvasDeviceDto, DeviceCommandDto, DeviceTypeDto } from "../../api/types";
import type { Raw } from "../../canvas/archive";
import { loopProblems, nextTagNo, splitTagNo, tagLetter, type LoopView } from "../../canvas/loops";
import { Seg } from "../designer/ui";
import { typeOf } from "./panel/common";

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

export function LoopsPanel({ loops, sel, devices, types, onSelect, onAdd, onPatch, onDelete, onClose }: {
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
    const name = l.measureTag.slice(l.measureDeviceId.length + 1);
    return typeOf(types, d?.typeName ?? "")?.collectableParameters.find((p) => p.name === name) ?? null;
  };

  if (cur) {
    return (
      <div onPointerDown={(e) => e.stopPropagation()} style={css(PANEL)}>
        <Editor key={cur.id} l={cur} loops={loops} devices={devices} types={types} problems={loopProblems(cur, ids)} reading={readingOf(cur)}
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
            const from = l.measureTag ? `${nameOf(l.measureDeviceId) || "？"} · ${r?.displayName || l.measureTag.slice(l.measureDeviceId.length + 1)}` : "";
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

function Editor({ l, loops, devices, types, problems, reading, onBack, onPatch, onDelete }: {
  l: LoopView; loops: LoopView[]; devices: CanvasDeviceDto[]; types: DeviceTypeDto[] | null; problems: string[];
  reading: { name: string; displayName: string; unit: string } | null;
  onBack: () => void; onPatch: (patch: Raw, key: string) => void; onDelete: () => void;
}) {
  const mDev = devices.find((d) => d.id === l.measureDeviceId);
  const oDev = devices.find((d) => d.id === l.outputDeviceId);
  const readings = typeOf(types, mDev?.typeName ?? "")?.collectableParameters ?? [];
  const readingName = l.measureTag.startsWith(l.measureDeviceId + ".") ? l.measureTag.slice(l.measureDeviceId.length + 1) : "";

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
  const usable = (commands ?? []).filter((c) => c.inputs.some((p) => p.kind === "number"));
  const command = usable.find((c) => c.name === l.outputCommand);
  const params = command?.inputs.filter((p) => p.kind === "number") ?? [];
  const param = params.find((p) => p.name === l.outputParameter);
  const unit = param?.unit ?? "";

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
          <Seg value="pid" onChange={() => {}} options={[{ value: "pid", label: "PID" }, { value: "mpc", label: "MPC", disabled: true, title: tt("模型预测控制还没搬过来，现在只有 PID") }]} />
        </div>
      </Row>
      <Row label={tt("比例 · 积分 · 微分")}>
        <Num value={l.kp} label={tt("比例")} width={56} onChange={(v) => onPatch({ Kp: v ?? 0 }, "kp")} />
        <Num value={l.ki} label={tt("积分")} width={56} onChange={(v) => onPatch({ Ki: v ?? 0 }, "ki")} />
        <Num value={l.kd} label={tt("微分")} width={56} onChange={(v) => onPatch({ Kd: v ?? 0 }, "kd")} />
      </Row>
      <Row label={tt("测得比目标高时")}>
        <div style={css("flex: 1")}>
          <Seg value={l.reverse ? "up" : "down"} onChange={(v) => onPatch({ Reverse: v === "up" }, "reverse")}
            options={[{ value: "down", label: tt("减小输出"), title: tt("一般的情况：压力高了就把泵调慢") }, { value: "up", label: tt("加大输出"), title: tt("反过来的情况：比如温度高了要加大制冷") }]} />
        </div>
      </Row>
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
          {`填完了。目标是多少${reading?.unit ? "（" + reading.unit + "）" : ""}、什么时候开始调，由流程里的「开始调节」那一步定——流程设计页里这一步的界面还没做，做好以前这个回路还用不起来。`}
        </div>
      )}
    </div>
  );
}
