import { useEffect, useMemo, useRef, useState } from "react";
import { api } from "../../api/rest";
import type { KinBaseline, KinDatasetDto, KinMode, KinSeriesDto, KineticsDto } from "../../api/types";
import { whenAt } from "../../app/format";
import { css } from "../../design/css";
import { t as tt } from "../../i18n";
import { Chart, FieldLabel, fix, Kv, minutes, NumField, numOrNull, Rnd, SegPick, str, type Axes } from "./ui";

/** 「数据」（画板 Helm-KinData）：左边导入的几组，中间这组的热流（拖「起」「止」选积分的段，虚线是基线），右边这组的资料。 */
export function DataTab({ k, sel, setSel, why, reload, onImport, onFit }: {
  k: KineticsDto; sel: string | null; setSel: (id: string | null) => void; why: string | null; reload: () => void; onImport: () => void; onFit: () => void;
}) {
  const list = k.datasets;
  const cur = list.find((d) => d.id === sel) ?? list[0] ?? null;
  const [err, setErr] = useState<string | null>(null);

  const toggle = async (d: KinDatasetDto) => {
    if (why || d.mode !== "isothermal") return;
    try { await api.kinSave({ ...d, useForFit: !d.useForFit }); reload(); } catch (e) { setErr((e as Error).message); }
  };

  const group = (mode: KinMode, title: string, sub: string) => {
    const items = list.filter((d) => d.mode === mode);
    if (!items.length) return null;
    return (
      <>
        <div style={css("display: flex; justify-content: space-between; font-size: 11.5px; color: var(--muted); margin: 12px 2px 4px")}>
          <span>{tt(title)}</span><span style={css("color: var(--faint)")}>{tt(sub)}</span>
        </div>
        {items.map((d) => {
          const on = cur?.id === d.id;
          return (
            <div key={d.id} style={css(`display: flex; gap: 10px; align-items: flex-start; padding: 9px 10px; border-radius: 10px; ${on ? "background: #F2F3F6;" : ""}`)}>
              {d.mode === "isothermal" ? (
                <button type="button" role="checkbox" aria-checked={d.useForFit} aria-label={tt(`「${d.name}」拿去拟合`)} disabled={!!why} title={why ? tt(why) : tt("勾上的拿去拟合")}
                  onClick={() => void toggle(d)}
                  style={css(`width: 18px; height: 18px; border-radius: 5px; flex: none; margin-top: 1px; display: inline-flex; align-items: center; justify-content: center; ${d.useForFit ? "background: var(--text); color: #fff" : "box-shadow: inset 0 0 0 1.5px #BFC4CC"}`)}>
                  {d.useForFit ? <span className="ms" aria-hidden="true" style={css("font-size: 14px")}>{"check"}</span> : null}
                </button>
              ) : <span className="ms line" aria-hidden="true" style={css("font-size: 18px; color: var(--slate); flex: none")}>{"local_fire_department"}</span>}
              <button type="button" onClick={() => setSel(d.id)} style={css("min-width: 0; flex: 1; text-align: left")}>
                <div style={css("font-size: 13px; font-weight: 600")}>{d.name}</div>
                <div style={css("font-size: 11.5px; color: var(--muted); white-space: nowrap; overflow: hidden; text-overflow: ellipsis")}>{`${d.fileName} · ${d.importedBy} ${whenAt(d.importedAt)} ${tt("导入")}`}</div>
                <div className="mono" style={css("font-size: 11.5px; color: var(--text-2); margin-top: 2px")}>
                  {`${minutes(d.durationS)} · ${d.points.toLocaleString()} ${tt("点")} · ${d.mode === "isothermal" ? tt("放热") : tt("分解热")} ${fix(d.summary.qKJkg)} kJ/kg`}
                </div>
              </button>
            </div>
          );
        })}
      </>
    );
  };

  if (!list.length) {
    return (
      <section className="card" style={css("flex: 1; display: flex; flex-direction: column; align-items: center; justify-content: center; gap: 12px; text-align: center")}>
        <span className="ms line" aria-hidden="true" style={css("font-size: 40px; color: var(--faint)")}>{"upload_file"}</span>
        <div style={css("font-size: 16px; font-weight: 600")}>{tt("还没有数据")}</div>
        <div className="muted" style={css("font-size: 12.5px; max-width: 520px")}>
          {tt("导入通用表格：一行一个时间点，第一行是表头，至少要时间、温度、热流三列（csv、xlsx 都行）。等温的（反应量热）拿来拟合动力学，要 2 个以上不同温度；升温的（DSC）拿来算分解，要 2 个以上升温速率。")}
        </div>
        <button type="button" className="btn primary" style={css("background: var(--text)")} disabled={!!why} title={why ? tt(why) : undefined} onClick={onImport}>
          <span className="ms" aria-hidden="true" style={css("font-size: 18px;")}>{why ? "lock" : "upload_file"}</span>{tt("导入表格")}
        </button>
      </section>
    );
  }

  return (
    <div className="row" style={css("flex: 1 1 auto; min-height: 0; align-items: stretch")}>
      <section className="card" style={css("width: 340px; flex: none; display: flex; flex-direction: column; min-height: 0")}>
        <div style={css("display: flex; align-items: baseline; justify-content: space-between")}>
          <h3 style={css("margin: 0")}>{tt("数据")}</h3>
          <span className="muted" style={css("font-size: 12px")}>{tt(`${list.length} 组 · 勾上的拿去拟合`)}</span>
        </div>
        <div style={css("flex: 1; min-height: 0; overflow: auto")}>
          {group("isothermal", "等温（反应量热）", "温度不同的几组")}
          {group("scanning", "升温（DSC）", "算分解温度用")}
        </div>
        {err ? <div className="perr" style={css("padding-top: 6px")}>{err}</div> : null}
      </section>
      {cur ? <Detail key={cur.id} d={cur} why={why} reload={reload} onFit={onFit} onGone={() => setSel(null)} /> : null}
    </div>
  );
}

function Detail({ d, why, reload, onFit, onGone }: { d: KinDatasetDto; why: string | null; reload: () => void; onFit: () => void; onGone: () => void }) {
  const [s, setS] = useState<KinSeriesDto | null>(null);
  const [loadErr, setLoadErr] = useState<string | null>(null);
  const [name, setName] = useState(d.name);
  const [mode, setMode] = useState<KinMode>(d.mode);
  const [temp, setTemp] = useState(str(d.temperatureC));
  const [rate, setRate] = useState(str(d.heatingRateKMin));
  const [mass, setMass] = useState(str(d.massKg));
  const [conc, setConc] = useState(str(d.concentrationMolKg));
  const [cp, setCp] = useState(str(d.cpKJkgK));
  const [baseline, setBaseline] = useState<KinBaseline>(d.baseline);
  const [seg, setSeg] = useState<[number, number]>([d.summary.startS, d.summary.endS]);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const [confirmDel, setConfirmDel] = useState(false);

  // 保存以后服务器把段对到最近的点上：跟着改回来，免得一直显示「段改了」
  useEffect(() => { setSeg([d.summary.startS, d.summary.endS]); }, [d.summary.startS, d.summary.endS]);
  const segChanged = Math.abs(seg[0] - d.summary.startS) > 0.5 || Math.abs(seg[1] - d.summary.endS) > 0.5;
  const dirty = name !== d.name || mode !== d.mode || temp !== str(d.temperatureC) || rate !== str(d.heatingRateKMin) || mass !== str(d.massKg)
    || conc !== str(d.concentrationMolKg) || cp !== str(d.cpKJkgK) || baseline !== d.baseline || segChanged;

  useEffect(() => {
    let off = false;
    api.kinSeries(d.id).then((x) => { if (!off) setS(x); }, (e: Error) => { if (!off) setLoadErr(e.message); });
    return () => { off = true; };
  }, [d.id, d.summary.qKJkg, d.baseline, d.startS, d.endS]);

  const save = async () => {
    setBusy(true); setErr(null);
    try {
      await api.kinSave({
        ...d, name: name.trim(), mode, temperatureC: numOrNull(temp), heatingRateKMin: numOrNull(rate), massKg: numOrNull(mass),
        concentrationMolKg: numOrNull(conc), cpKJkgK: numOrNull(cp), baseline,
        startS: seg[0] <= 0.5 ? null : seg[0], endS: seg[1] >= d.durationS - 0.5 ? null : seg[1],
      });
      reload();
    } catch (e) { setErr((e as Error).message); } finally { setBusy(false); }
  };
  const del = async () => {
    setBusy(true); setErr(null);
    try { await api.kinDelete(d.id); onGone(); reload(); } catch (e) { setErr((e as Error).message); setBusy(false); }
  };

  // ---- 曲线：等温横轴是时间（min），升温横轴是温度 ----
  const iso = d.mode === "isothermal";
  const xs = useMemo(() => (s ? (iso ? s.timeS.map((t) => t / 60) : s.tempC) : []), [s, iso]);
  const heat = useMemo(() => (s ? xs.map((x, i) => [x, s.heatFlowWkg[i]] as [number, number]) : []), [s, xs]);
  const tempLine = useMemo(() => (s ? s.timeS.map((t, i) => [t / 60, s.tempC[i]] as [number, number]) : []), [s]);
  // 段（秒）→ 横轴上的位置
  const xAt = (sec: number): number => {
    if (!s) return 0;
    if (iso) return sec / 60;
    let j = s.timeS.findIndex((t) => t >= sec);
    if (j < 0) j = s.timeS.length - 1;
    return s.tempC[j];
  };
  const secAt = (x: number): number => {
    if (!s) return 0;
    if (iso) return Math.min(d.durationS, Math.max(0, x * 60));
    let best = 0;
    s.tempC.forEach((t, i) => { if (Math.abs(t - x) < Math.abs(s.tempC[best] - x)) best = i; });
    return s.timeS[best];
  };
  // 基线（扣的那条）：按当前段算（还没保存的段，画的是保存过的基线两端值连到新段，保存以后重新算）
  const bl = (sec: number) => {
    if (!s || baseline === "none") return 0;
    if (baseline === "end") return s.baselineEndWkg;
    const span = Math.max(1e-9, s.endS - s.startS);
    return s.baselineStartWkg + ((s.baselineEndWkg - s.baselineStartWkg) * (sec - s.startS)) / span;
  };

  const drag = useRef<0 | 1 | null>(null);
  const svgRef = useRef<SVGGElement | null>(null);
  const axesRef = useRef<Axes | null>(null);
  useEffect(() => {
    const move = (e: PointerEvent) => {
      const which = drag.current;
      const a = axesRef.current;
      const g = svgRef.current?.ownerSVGElement;
      if (which == null || !a || !g) return;
      const r = g.getBoundingClientRect();
      const sec = secAt(a.Xi(e.clientX - r.left));
      setSeg((p) => (which === 0 ? [Math.min(sec, p[1] - 60), p[1]] : [p[0], Math.max(sec, p[0] + 60)]));
    };
    const up = () => { drag.current = null; };
    window.addEventListener("pointermove", move);
    window.addEventListener("pointerup", up);
    return () => { window.removeEventListener("pointermove", move); window.removeEventListener("pointerup", up); };
  });

  const chart = s ? (
    <Chart height={360} series={[{ points: heat, color: "#3B33A6" }]} xLabel={iso ? "时间 min" : "温度 ℃"} yLabel="热流 W/kg"
      over={(a) => {
        axesRef.current = a;
        const inSeg = heat.filter((_, i) => s.timeS[i] >= seg[0] && s.timeS[i] <= seg[1]);
        const fill = inSeg.map(([x, y]) => `${a.X(x).toFixed(1)},${a.Y(y).toFixed(1)}`).join(" ");
        const x0 = xAt(seg[0]), x1 = xAt(seg[1]);
        return (
          <g ref={svgRef}>
            {inSeg.length > 1 ? <polygon points={`${a.X(inSeg[0][0])},${a.Y(bl(seg[0]))} ${fill} ${a.X(inSeg[inSeg.length - 1][0])},${a.Y(bl(seg[1]))}`} fill="#3B33A6" opacity=".08" /> : null}
            {baseline !== "none" ? <line x1={a.X(x0)} x2={a.X(x1)} y1={a.Y(bl(seg[0]))} y2={a.Y(bl(seg[1]))} stroke="#16181D" strokeWidth="1" strokeDasharray="4 3" /> : null}
          </g>
        );
      }}
      top={(a) => (
        <>
          {([0, 1] as const).map((w) => {
            const x = a.X(xAt(seg[w]));
            return (
              <g key={w} style={css(why ? "" : "cursor: ew-resize")} onPointerDown={(e) => { if (why) return; e.preventDefault(); drag.current = w; }}>
                <line x1={x} x2={x} y1={a.T + 14} y2={a.B} stroke="#16181D" strokeWidth="1.2" />
                <rect x={x - 10} y={a.T} width="20" height="16" rx="4" fill="#16181D" />
                <text x={x} y={a.T + 11.5} textAnchor="middle" fontSize="10.5" fill="#fff">{tt(w === 0 ? "起" : "止")}</text>
                <rect x={x - 8} y={a.T} width="16" height={a.B - a.T} fill="transparent" />
              </g>
            );
          })}
        </>
      )} />
  ) : <div className="muted" style={css("height: 360px; display: flex; align-items: center; justify-content: center")}>{loadErr ?? tt("正在读…")}</div>;

  const sm = d.summary;
  return (
    <>
      <section className="card" style={css("flex: 1; min-width: 0; display: flex; flex-direction: column; min-height: 0")}>
        <div style={css("display: flex; align-items: center; gap: 12px; margin-bottom: 6px")}>
          <h3 style={css("margin: 0")}>{d.name}</h3>
          <span className="muted" style={css("font-size: 12px")}>{tt(why ? "积分的段和基线（只能看）" : "拖「起」「止」选积分的那段 · 黑虚线是扣掉的基线")}</span>
          {segChanged ? <span style={css("font-size: 12px; color: var(--amber-deep)")}>{tt("段改了，保存以后重新积分")}</span> : null}
        </div>
        {chart}
        {s ? (
          <div style={css("margin-top: 6px")}>
            <Chart height={120} series={[{ points: tempLine, color: "#1AA3C8" }]} xLabel="时间 min" yLabel="温度 ℃" yTicks={3} />
          </div>
        ) : null}
        <span style={css("flex: 1")}></span>
        <div style={css("display: grid; grid-template-columns: 1fr 1fr; gap: 0 36px; padding-top: 6px")}>
          <Kv k={iso ? "积分放热" : "分解热"}>{`${fix(sm.qKJkg)} kJ/kg`}</Kv>
          <Kv k="最大热流">{`${fix(sm.qMaxWkg)} W/kg · ${iso ? minutes(sm.qMaxAtS) : `${fix(sm.peakTempC)} ℃`}`}</Kv>
          <Kv k="积分的段">{iso ? `${(sm.startS / 60).toFixed(1)} – ${(sm.endS / 60).toFixed(1)} min` : `${fix(xAt(sm.startS), 0)} – ${fix(xAt(sm.endS), 0)} ℃`}</Kv>
          <Kv k="最后 5 min 热流" title={tt("还没扣基线；接近基线说明反应基本做完了")}>{`${fix(sm.endHeatFlowWkg)} W/kg`}</Kv>
        </div>
      </section>

      <section className="card" style={css("width: 380px; flex: none; display: flex; flex-direction: column; min-height: 0")}>
        <div style={css("padding-bottom: 10px; border-bottom: 1px solid var(--line-soft)")}>
          <div className="muted" style={css("font-size: 11.5px")}>{tt("这组数据")}</div>
          <input className="fd-title" aria-label={tt("名字")} value={name} disabled={!!why} onChange={(e) => setName(e.target.value)}
            style={css("font-size: 17px; font-weight: 600; border: 0; outline: none; background: none; width: 100%; padding: 0")} />
        </div>
        <div style={css("flex: 1; min-height: 0; overflow: auto")}>
          <FieldLabel text="实验方式" />
          <SegPick value={mode} disabled={!!why} onPick={setMode} options={[["isothermal", "等温"], ["scanning", "升温"]]} />
          {mode === "isothermal" ? (
            <>
              <FieldLabel text="温度" hint={`从数据看：平均 ${fix(d.tempMeanC, 2)} ℃ · 波动 ±${fix(d.tempSpreadC / 2, 2)}`} />
              <NumField label="温度" value={temp} onChange={setTemp} unit="℃" disabled={!!why} />
            </>
          ) : (
            <>
              <FieldLabel text="升温速率" />
              <NumField label="升温速率" value={rate} onChange={setRate} unit="K/min" disabled={!!why} />
            </>
          )}
          <div style={css("display: grid; grid-template-columns: 1fr 1fr; gap: 0 10px")}>
            <div><FieldLabel text="物料质量" hint="只记着，不改热流" /><NumField label="物料质量" value={mass} onChange={setMass} unit="kg" disabled={!!why} /></div>
            <div><FieldLabel text="反应物浓度" hint="算每摩尔反应热" /><NumField label="反应物浓度" value={conc} onChange={setConc} unit="mol/kg" disabled={!!why} /></div>
          </div>
          <FieldLabel text="比热 cp" hint="不知道就填溶剂的" />
          <NumField label="比热" value={cp} onChange={setCp} unit="kJ/(kg·K)" disabled={!!why} />
          <FieldLabel text="基线" hint={baseline === "end" ? "反应做完热流回到基线" : baseline === "linear" ? "头、尾各取 5 min 平均连直线" : "热流原样积分"} />
          <SegPick value={baseline} disabled={!!why} onPick={setBaseline} options={[["end", "末段水平线"], ["linear", "两端连直线"], ["none", "不扣"]]} />
          <div style={css("margin-top: 14px")}>
            <Kv k="来自" mono={false}>{d.fileName}</Kv>
            <Kv k="列" mono={false}>{d.columns}</Kv>
            <Kv k="导入" mono={false}>{`${d.importedBy} · ${whenAt(d.importedAt)}`}</Kv>
          </div>
        </div>
        {err ? <div className="perr" style={css("padding-top: 8px")}>{err}</div> : null}
        {confirmDel ? (
          <div style={css("display: flex; align-items: center; gap: 10px; padding-top: 12px; border-top: 1px solid var(--line-soft); font-size: 12.5px")}>
            <span style={css("flex: 1")}>{tt(`删掉「${d.name}」？`)}</span>
            <button type="button" className="btn line" onClick={() => setConfirmDel(false)}>{tt("不删")}</button>
            <button type="button" className="btn primary" style={css("background: var(--red)")} disabled={busy} onClick={() => void del()}>{tt("删掉")}</button>
          </div>
        ) : (
          <div style={css("display: flex; justify-content: space-around; padding-top: 14px; border-top: 1px solid var(--line-soft)")}>
            <Rnd icon="delete" label="删掉" danger disabled={!!why || busy} title={why ?? undefined} onClick={() => setConfirmDel(true)} />
            <Rnd icon="save" label={busy ? "正在存…" : "保存"} disabled={!dirty || !!why || busy} title={why ?? undefined} onClick={() => void save()} />
            <Rnd icon="functions" label="去拟合" primary onClick={onFit} />
          </div>
        )}
      </section>
    </>
  );
}
