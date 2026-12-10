import { Fragment, useEffect, useMemo, useRef, useState } from "react";
import { api } from "../../api/rest";
import type { AlarmRuleDto, ExperimentDetailDto, TagHistoryDto } from "../../api/types";
import { num } from "../../app/format";
import { goData } from "../../app/router";
import { css } from "../../design/css";
import { t as tt } from "../../i18n";
import { ENDED, saveBlob, spanOf } from "../history/model";
import { FieldRow } from "./Fields";
import { alignTo, baseVersion, fieldsOf, limitsOf, longName, paramLabel, pointsOf, segmentsOf, VAR, type Field, type Segment } from "./model";
import { elapsedText, Plot, valueAt, type Band, type Cell } from "./Plot";
import { RunPicker, runSub } from "./RunPicker";
import { useColors, useRules } from "./Together";

export const MAX_RUNS = 4;
const LETTERS = ["A", "B", "C", "D"];
const DASH = [undefined, "6 4", "2 3", "9 3 2 3"];
const DASH_NAME = ["实线", "虚线", "点线", "点划线"];

/** 几次运行的记录（还在跑的每 3 s 再取） */
function useDetails(runIds: string[]) {
  const [map, setMap] = useState<Record<string, ExperimentDetailDto>>({});
  const [errs, setErrs] = useState<Record<string, string>>({});
  const key = runIds.join(",");
  useEffect(() => {
    let off = false;
    const timers: ReturnType<typeof setTimeout>[] = [];
    for (const id of runIds) {
      const load = () => api.experiment(id).then(
        (d) => {
          if (off) return;
          setMap((m) => ({ ...m, [id]: d }));
          setErrs((e) => { const n = { ...e }; delete n[id]; return n; });
          if (!ENDED.includes(d.experiment.state)) timers.push(setTimeout(load, 3000));
        },
        (x) => {
          if (off) return;
          setErrs((e) => ({ ...e, [id]: x instanceof Error ? x.message : String(x) }));
          timers.push(setTimeout(load, 5000));
        },
      );
      void load();
    }
    return () => { off = true; timers.forEach(clearTimeout); };
  }, [key]); // eslint-disable-line react-hooks/exhaustive-deps
  return { map, errs };
}

/**
 * 数据 · 两次运行对比（画板 Helm-DataCompare）：最多 4 次叠在一起，A 实线、B 虚线……
 * 横轴是开始后过了多久；「按阶段对齐」时每一步按 A 的时长伸缩，比同一步里的变化。
 */
export function Compare({ runIds, initial }: { runIds: string[]; initial: string[] | null }) {
  const { map, errs } = useDetails(runIds);
  const rules = useRules();
  const ds = runIds.map((id) => map[id]).filter((d): d is ExperimentDetailDto => !!d);
  const ready = ds.length === runIds.length;
  const now = useNow(ds.some((d) => !ENDED.includes(d.experiment.state)));

  // 字段：几次里记过的都列；某一次没记的写出来
  const fields = useMemo(() => {
    const m = new Map<string, { f: Field; in: number[] }>();
    ds.forEach((d, i) => fieldsOf(d).forEach((f) => {
      const cur = m.get(f.key);
      if (cur) cur.in.push(i); else m.set(f.key, { f, in: [i] });
    }));
    return [...m.values()];
  }, [ds.map((d) => d.experiment.runId + d.series.length + d.variables.length).join()]); // eslint-disable-line react-hooks/exhaustive-deps

  const [picked, setPicked] = useState<string[] | null>(null);
  const [pickMsg, setPickMsg] = useState<string | null>(null);
  useEffect(() => {
    if (!ready || picked) return;
    const have = new Set(fields.map((x) => x.f.key));
    const from = (initial ?? []).filter((k) => have.has(k));
    const both = fields.filter((x) => x.in.length === runIds.length && x.f.deviceId).sort((a, b) => b.f.points - a.f.points);
    // 在跑的那次还没记下要的字段：等下一次取到再勾
    if (ds.some((d) => !ENDED.includes(d.experiment.state)) && ((initial?.length && !from.length) || !both.length)) return;
    setPicked(from.length ? from.slice(0, 6) : both.slice(0, 4).map((x) => x.f.key));
  }, [ready, fields, initial, picked, runIds.length]);
  const keys = useMemo(() => picked ?? [], [picked]);
  useEffect(() => {
    if (!picked) return;
    const q = new URLSearchParams({ compare: runIds.join(",") });
    if (picked.length) q.set("f", picked.join(","));
    history.replaceState(null, "", "#/data?" + q.toString());
  }, [picked, runIds]);
  const colorOf = useColors(keys);

  // ---- 读数：每次运行全程（抽稀到 1200 点）；还在跑的每 3 s 再取 ----
  const tags = keys.filter((k) => !k.startsWith(VAR));
  const [series, setSeries] = useState<Record<string, Record<string, TagHistoryDto>>>({});
  const [seriesErr, setSeriesErr] = useState<string | null>(null);
  const seq = useRef(0);
  const liveTick = Math.floor(now / 3000);
  useEffect(() => {
    if (!ready || !tags.length) return;
    const my = ++seq.current;
    Promise.all(ds.map((d) => {
      const id = d.experiment.runId;
      const live = !ENDED.includes(d.experiment.state);
      if (!live && series[id] && tags.every((t) => t in series[id] || !d.series.some((s) => s.tag === t))) return Promise.resolve([id, series[id]] as const);
      return api.experimentSeries(id, tags, 1200).then((list) => [id, Object.fromEntries(list.map((h) => [h.tag, h]))] as const);
    })).then(
      (pairs) => { if (my === seq.current) { setSeries(Object.fromEntries(pairs)); setSeriesErr(null); } },
      (x) => { if (my === seq.current) setSeriesErr(x instanceof Error ? x.message : String(x)); },
    );
  }, [ready, runIds.join(","), tags.join(","), ds.some((d) => !ENDED.includes(d.experiment.state)) ? liveTick : 0]); // eslint-disable-line react-hooks/exhaustive-deps

  // ---- 对齐 ----
  const [align, setAlign] = useState<"start" | "phase">("start");
  const segs = useMemo(() => ds.map((d) => segmentsOf(d, now)), [ds, now]);
  const starts = ds.map((d) => new Date(d.experiment.startedAt).getTime());
  const warps = useMemo(() => {
    if (!ready || ds.length < 2) return null;
    // 不同的流程不对齐（节点 ID 可能碰巧一样，配出来也没意义）
    if (new Set(ds.map((d) => d.experiment.projectId ?? d.experiment.flowName)).size > 1) return null;
    const ws = segs.map((s, i) => (i === 0 ? null : alignTo(segs[0], starts[0], s)));
    return ws.slice(1).every((w) => w) ? ws : null;
  }, [ready, segs]); // eslint-disable-line react-hooks/exhaustive-deps
  const phase = align === "phase" && !!warps;
  const toX = (i: number) => (t: number) => (phase && i > 0 ? warps![i]!(t) : t - starts[i]);

  const mappedBands: Band[][] = segs.map((ss, i) => ss.map((s: Segment) => ({ a: toX(i)(s.a), b: toX(i)(s.b), label: s.label })));
  const ends = ds.map((d, i) => toX(i)(spanOf(d, now)[1]));
  const x1 = Math.max(60e3, ...ends);

  const byKey = new Map(fields.map((x) => [x.f.key, x]));
  const cells: Cell[] = !ready ? [] : keys.filter((k) => byKey.has(k)).map((k) => {
    const { f } = byKey.get(k)!;
    const color = colorOf(k) ?? "#16181D";
    return {
      key: k,
      title: longName(f),
      unit: f.unit,
      legend: <span />,
      lines: ds.map((d, i) => {
        const pts = pointsOf(k, d, series[d.experiment.runId] ?? {}).map(([t, v]) => [toX(i)(t), v] as [number, number]);
        const last = pts.length ? pts[pts.length - 1][1] : null;
        return { id: `${i}|${k}`, label: LETTERS[i], color, dash: DASH[i], step: !f.deviceId, points: pts, end: last == null ? undefined : `${LETTERS[i]} ${num(last)}` };
      }),
      limits: limitsOf(rules as AlarmRuleDto[], f, true),
    };
  });

  const [hover, setHover] = useState<number | null>(null);
  const tooltip = (x: number) => {
    const two = ds.length === 2;
    const where = ds.map((_, i) => {
      const b = [...mappedBands[i]].reverse().find((s) => s.a <= x);
      if (!b) return `${LETTERS[i]} 还没开始`;
      if (x > b.b + 1000) return `${LETTERS[i]} 在「${b.label}」之后`;
      const f = b.b > b.a ? (x - b.a) / (b.b - b.a) : 0;
      return `${LETTERS[i]} 在「${b.label}」${f < 0.15 ? "开头" : f > 0.85 ? "快结束" : ""}`;
    });
    return (
      <>
        <div style={css("display: flex; justify-content: space-between; padding-bottom: 6px; border-bottom: 1px solid var(--line-soft); margin-bottom: 4px")}>
          <b className="mono">{tt(`第 ${elapsedText(x)}`)}</b>
          <span style={css("color: var(--muted)")}>{tt(phase ? "按 A 的阶段" : "从开始算")}</span>
        </div>
        <div style={{ display: "grid", gridTemplateColumns: `1fr repeat(${ds.length + (two ? 1 : 0)}, auto)`, columnGap: 10, rowGap: 2, alignItems: "baseline" }}>
          <span></span>
          {ds.map((_, i) => <span key={i} style={css("color: var(--muted); font-size: 11px; text-align: right")}>{LETTERS[i]}</span>)}
          {two ? <span style={css("color: var(--muted); font-size: 11px; text-align: right")}>{"A − B"}</span> : null}
          {cells.map((c) => {
            const vs = c.lines.map((l) => valueAt(l.points, x, l.step));
            const diff = two && vs[0] != null && vs[1] != null ? vs[0] - vs[1] : null;
            return (
              <Fragment key={c.key}>
                <span style={css("color: var(--muted); white-space: nowrap; overflow: hidden; text-overflow: ellipsis")}>{byKey.get(c.key)?.f.name}</span>
                {vs.map((v, i) => <b key={i} className="mono" style={css("text-align: right")}>{v == null ? "—" : num(v)}</b>)}
                {two ? <b className="mono" style={css("text-align: right; color: var(--text-2)")}>{diff == null ? "—" : Math.abs(diff) < 1e-9 ? "0" : (diff > 0 ? "+" : "−") + num(Math.abs(diff))}</b> : null}
              </Fragment>
            );
          })}
        </div>
        <div style={css("font-size: 11px; color: var(--muted); margin-top: 6px; padding-top: 6px; border-top: 1px solid var(--line-soft)")}>{where.join(" · ")}</div>
      </>
    );
  };

  const [exporting, setExporting] = useState(false);
  const [exportErr, setExportErr] = useState<string | null>(null);
  const exportCsv = async () => {
    setExporting(true); setExportErr(null);
    try {
      const blob = await api.exportData({ runs: runIds, fields: keys });
      const t = new Date();
      const p = (n: number) => String(n).padStart(2, "0");
      saveBlob(blob, `数据对比-${runIds.length}次-${t.getFullYear()}${p(t.getMonth() + 1)}${p(t.getDate())}-${p(t.getHours())}${p(t.getMinutes())}.csv`);
    } catch (x) {
      setExportErr(x instanceof Error ? x.message : String(x));
    } finally {
      setExporting(false);
    }
  };

  const replace = (i: number, id: string) => goData({ compare: runIds.map((r, j) => (j === i ? id : r)), fields: keys });
  const remove = (i: number) => goData({ compare: runIds.filter((_, j) => j !== i), fields: keys });
  const add = (id: string) => goData({ compare: [...runIds, id].slice(0, MAX_RUNS), fields: keys });
  const many = runIds.length > 2;

  return (
    <main className="page" style={css("flex: 1 1 auto; min-height: 0")}>
      <section className="card" style={css("display: flex; align-items: center; gap: 16px; flex: none")}>
        <button type="button" className="round line" style={css("width: 36px; height: 36px")} aria-label={tt("回到一起看")} title={tt("回到「一起看」，只看 A")}
          onClick={() => goData({ run: runIds[0], fields: keys })}>
          <span className="ms" aria-hidden="true" style={css("font-size: 20px;")}>{"arrow_back"}</span>
        </button>
        <div style={css("min-width: 0")}>
          <div className="muted" style={css("font-size: 11px")}>{tt("数据")}</div>
          <div style={css("font-size: 20px; font-weight: 600")}>{tt(runIds.length > 2 ? `${runIds.length} 次运行对比` : "两次运行对比")}</div>
        </div>
        <span style={css("flex: 1")}></span>
        <RunPicker label="再加一次运行" exclude={runIds} align="right" onPick={(e) => add(e.runId)}>
          {(open) => (
            <button type="button" className="link" style={css(runIds.length >= MAX_RUNS ? "color: var(--text); font-size: 12.5px; opacity: .45" : "color: var(--text); font-size: 12.5px")}
              disabled={runIds.length >= MAX_RUNS} title={runIds.length >= MAX_RUNS ? tt("最多一起比 4 次") : undefined} onClick={open}>
              <span className="ms" aria-hidden="true" style={css("font-size: 15px;")}>{"add"}</span>
              {tt("再加一次（最多 4 次）")}
            </button>
          )}
        </RunPicker>
        <button type="button" className="btn line" disabled={!keys.length || runIds.length < 2 || exporting} onClick={() => void exportCsv()}
          title={tt("导出这几次运行里勾的字段：每行一个点，带「开始后多少秒」")}>
          <span className="ms" aria-hidden="true" style={css("font-size: 18px;")}>{"download"}</span>
          {tt(exporting ? "在导出…" : "导出 CSV")}
        </button>
      </section>
      {exportErr ? <div role="alert" style={css("flex: none; color: #C42626; font-size: 12.5px; padding: 0 4px")}>{tt("导出不了：") + exportErr}</div> : null}
      <div className="row" style={css("flex: 1 1 auto; min-height: 0; align-items: stretch")}>
        <section className="card" style={css("width: 300px; flex: none; display: flex; flex-direction: column; min-height: 0; overflow: auto")}>
          <h3 style={css("margin: 0 0 10px")}>{tt(many ? "比哪几次" : "比哪两次")}</h3>
          {runIds.map((id, i) => {
            const d = map[id];
            return (
              <div key={id} style={css("display: flex; align-items: center; gap: 10px; padding: 10px 12px; border-radius: 12px; box-shadow: inset 0 0 0 1px var(--edge); margin-bottom: 8px")}>
                <span style={css(i === 0 ? "width: 24px; height: 24px; border-radius: 50%; background: var(--text); color: #fff; display: inline-flex; align-items: center; justify-content: center; font-size: 12px; font-weight: 700; flex: none" : "width: 24px; height: 24px; border-radius: 50%; box-shadow: inset 0 0 0 1.5px var(--text); color: var(--text); display: inline-flex; align-items: center; justify-content: center; font-size: 12px; font-weight: 700; flex: none")}>{LETTERS[i]}</span>
                <span style={css("min-width: 0; flex: 1")}>
                  <span style={css("display: block; font-size: 13px; font-weight: 600; white-space: nowrap; overflow: hidden; text-overflow: ellipsis")}>{d ? d.experiment.flowName : errs[id] ? tt("取不到") : tt("在取…")}</span>
                  <span style={css("display: block; font-size: 11px; color: var(--muted); white-space: nowrap; overflow: hidden; text-overflow: ellipsis")} title={errs[id]}>
                    {d ? runSub(d.experiment, false) : errs[id] ?? id}
                  </span>
                </span>
                <RunPicker label={`换掉 ${LETTERS[i]}`} exclude={runIds} align="right" onPick={(e) => replace(i, e.runId)}>
                  {(open) => (
                    <button type="button" onClick={open} aria-label={tt(`换掉 ${LETTERS[i]}`)} title={tt("换一次")} style={css("display: inline-flex; color: var(--muted)")}>
                      <span className="ms" aria-hidden="true" style={css("font-size: 18px;")}>{"swap_horiz"}</span>
                    </button>
                  )}
                </RunPicker>
                {runIds.length > 1 ? (
                  <button type="button" onClick={() => remove(i)} aria-label={tt(`不比 ${LETTERS[i]} 了`)} title={tt("不比这一次了")} style={css("display: inline-flex; color: var(--muted)")}>
                    <span className="ms" aria-hidden="true" style={css("font-size: 18px;")}>{"close"}</span>
                  </button>
                ) : null}
              </div>
            );
          })}
          {runIds.length < 2 ? (
            <RunPicker label="和哪一次比" exclude={runIds} onPick={(e) => add(e.runId)}>
              {(open) => (
                <button type="button" onClick={open} style={css("display: flex; align-items: center; gap: 10px; width: 100%; padding: 10px 12px; border-radius: 12px; box-shadow: inset 0 0 0 1px var(--edge); margin-bottom: 8px; color: var(--ind); font-weight: 600; text-align: left")}>
                  <span style={css("width: 24px; height: 24px; border-radius: 50%; box-shadow: inset 0 0 0 1.5px var(--ind); display: inline-flex; align-items: center; justify-content: center; font-size: 12px; flex: none")}>{"B"}</span>
                  {tt("选另一次运行")}
                </button>
              )}
            </RunPicker>
          ) : null}

          {ready && ds.length >= 2 ? <ParamDiff ds={ds} /> : null}

          <div style={css("margin-top: 14px; padding-top: 12px; border-top: 1px solid var(--line-soft)")}>
            <h3 style={css("margin: 0 0 6px")}>{tt("字段")}</h3>
            {fields.map(({ f, in: inRuns }) => (
              <FieldRow key={f.key} f={f} on={keys.includes(f.key)} color={colorOf(f.key)} draggable={false}
                label={longName(f) + (inRuns.length < ds.length ? ` · ${LETTERS.filter((_, i) => i < ds.length && !inRuns.includes(i)).join("、")} 没记` : "")}
                onToggle={() => {
                  const cur = picked ?? [];
                  if (!cur.includes(f.key) && cur.length >= 8) { setPickMsg("对比时最多 8 个字段：先取消几个"); return; }
                  setPickMsg(null);
                  setPicked(cur.includes(f.key) ? cur.filter((k) => k !== f.key) : [...cur, f.key]);
                }} />
            ))}
            {ready && !fields.length ? <div className="muted" style={css("font-size: 12px; padding: 6px 2px")}>{tt("这几次运行都没有记下读数")}</div> : null}
            {pickMsg ? <div role="alert" style={css("font-size: 11.5px; color: #8A5A0B; margin-top: 8px")}>{pickMsg}</div> : null}
            <div style={css("font-size: 11.5px; color: var(--faint); margin-top: 8px")}>{tt(`对比时每个字段 ${runIds.length} 条线，建议一次少选几个。`)}</div>
          </div>
        </section>
        <section className="card" style={css("flex: 1; min-width: 0; display: flex; flex-direction: column; min-height: 0; padding-bottom: 8px")}>
          <div style={css("display: flex; align-items: center; gap: 12px; margin-bottom: 8px; flex: none")}>
            <h3 style={css("margin: 0; white-space: nowrap")}>{tt(many ? "几次叠在一起" : "两次叠在一起")}</h3>
            {ds.map((_, i) => (
              <span key={i} style={css("display: inline-flex; align-items: center; gap: 6px; font-size: 12px; color: var(--text-2); white-space: nowrap")}>
                <span style={{ ...css("width: 18px"), borderTop: `2px ${i === 0 ? "solid" : i === 2 ? "dotted" : "dashed"} var(--text)` }}></span>
                {tt(`${LETTERS[i]} ${DASH_NAME[i]}`)}
              </span>
            ))}
            <span style={css("flex: 1")}></span>
            <span className="muted" style={css("font-size: 12px")}>{tt("怎么对齐")}</span>
            <div className="seg" style={css("font-size: 12px")}>
              <button type="button" className={!phase ? "on" : ""} style={css(!phase ? "background: var(--text); color: #fff; box-shadow: none" : "")} onClick={() => setAlign("start")}>{tt("从开始算")}</button>
              <button type="button" className={phase ? "on" : ""} style={css(phase ? "background: var(--text); color: #fff; box-shadow: none" : "")}
                disabled={!warps} title={warps ? tt("每一步按 A 的时长伸缩，比同一步里的变化") : tt("这几次的步骤配不上（流程不一样或者还没开始），只能从开始算")}
                onClick={() => setAlign("phase")}>{tt("按阶段对齐")}</button>
            </div>
          </div>
          {seriesErr ? <div role="alert" style={css("flex: none; font-size: 12px; color: #C42626; padding: 0 0 6px")}>{tt("读数取不到：") + seriesErr}</div> : null}
          <Plot cells={runIds.length >= 2 ? cells : []} x0={0} x1={x1} kind="elapsed"
            bands={runIds.length >= 2 ? mappedBands.map((b, i) => ({ label: LETTERS[i], bands: b })) : []}
            hover={hover} onHover={setHover} tooltip={tooltip}
            empty={runIds.length < 2 ? tt("左边再选一次运行") : !ready ? tt("在取运行记录…") : tt("左边勾几个字段")} />
        </section>
      </div>
    </main>
  );
}

/** 两次参数不一样的地方：运行时覆盖的参数（DOE 注入的、照参数再跑带的），再说一句流程版本一样不一样 */
function ParamDiff({ ds }: { ds: ExperimentDetailDto[] }) {
  const keys = [...new Set(ds.flatMap((d) => Object.keys(d.experiment.parameterOverrides)))].sort();
  const rows = keys.filter((k) => new Set(ds.map((d) => d.experiment.parameterOverrides[k] ?? "\u0000")).size > 1);
  const nodes = ds.flatMap((d) => d.nodes);
  const versions = ds.map((d) => baseVersion(d.experiment.flowVersion));
  const sameFlow = new Set(ds.map((d) => d.experiment.projectId ?? d.experiment.flowName)).size === 1;
  const sameVersion = sameFlow && versions.every((v) => v && v === versions[0]);
  return (
    <div style={css("margin-top: 6px")}>
      <h3 style={css("margin: 0 0 6px")}>{tt(ds.length > 2 ? "参数不一样的地方" : "两次参数不一样的地方")}</h3>
      {rows.length ? (
        <div style={{ display: "grid", gridTemplateColumns: `1fr repeat(${ds.length}, auto)`, columnGap: 12, fontSize: 12.5 }}>
          <span></span>
          {ds.map((_, i) => <span key={i} style={css("color: var(--muted); font-size: 11px; text-align: right; padding-bottom: 4px")}>{LETTERS[i]}</span>)}
          {rows.map((k) => (
            <Fragment key={k}>
              <span style={css("padding: 6px 0; border-top: 1px solid var(--line-soft); color: var(--text-2); min-width: 0; overflow-wrap: anywhere")}>{paramLabel(k, nodes)}</span>
              {ds.map((d, i) => {
                const v = d.experiment.parameterOverrides[k];
                return <b key={i} className="mono" style={css(v == null ? "padding: 6px 0; border-top: 1px solid var(--line-soft); text-align: right; font-weight: 400; color: var(--faint)" : "padding: 6px 0; border-top: 1px solid var(--line-soft); text-align: right")}>{v ?? tt("按流程")}</b>;
              })}
            </Fragment>
          ))}
        </div>
      ) : (
        <div style={css("font-size: 12.5px; color: var(--text-2)")}>{tt("运行时没有覆盖不一样的参数。")}</div>
      )}
      <div style={css("font-size: 11.5px; color: var(--muted); margin-top: 8px")}>
        {sameVersion
          ? tt(rows.length ? "用的是同一版流程，其他参数和步骤都一样。" : "用的是同一版流程，参数和步骤都一样。")
          : sameFlow
            ? tt("流程改过（部署的版本不一样）：步骤和流程里写的参数可能不一样，这里只比了运行时覆盖的参数。")
            : tt("不是同一个流程：步骤不一样，这里只比了运行时覆盖的参数。")}
      </div>
    </div>
  );
}

function useNow(live: boolean): number {
  const [now, setNow] = useState(Date.now());
  useEffect(() => {
    if (!live) return;
    const h = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(h);
  }, [live]);
  return now;
}

