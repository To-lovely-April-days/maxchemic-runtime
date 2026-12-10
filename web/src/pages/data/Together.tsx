import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { api } from "../../api/rest";
import { useLive } from "../../api/live";
import type { AlarmRuleDto, DataViewDto, ExperimentDetailDto, TagHistoryDto } from "../../api/types";
import { clock, num } from "../../app/format";
import { goData } from "../../app/router";
import { css } from "../../design/css";
import { t as tt } from "../../i18n";
import { ENDED, saveBlob, spanOf, stateLook } from "../history/model";
import { Fields } from "./Fields";
import { fieldsOf, LINE_COLORS, limitsOf, longName, numeric, pointsOf, segmentAt, segmentsOf, VAR, type Field } from "./model";
import { Plot, valueAt, type Cell } from "./Plot";
import { RunPicker, runSub } from "./RunPicker";

type Win = "10m" | "30m" | "2h" | "all";
const WINS: { id: Win; label: string; ms: number }[] = [
  { id: "10m", label: "10 min", ms: 10 * 60e3 },
  { id: "30m", label: "30 min", ms: 30 * 60e3 },
  { id: "2h", label: "2 h", ms: 2 * 3600e3 },
  { id: "all", label: "全程", ms: 0 },
];
const REFRESH_MS = 2000;
const MAX_FIELDS = 24;

/** 运行还在跑时每 3 s 重新取一次运行记录（步骤、变量、记了哪些读数） */
function useDetail(runId: string) {
  const [d, setD] = useState<ExperimentDetailDto | null>(null);
  const [err, setErr] = useState<string | null>(null);
  useEffect(() => {
    let off = false;
    let timer: ReturnType<typeof setTimeout> | undefined;
    const load = () => api.experiment(runId).then(
      (x) => {
        if (off) return;
        setD(x); setErr(null);
        if (!ENDED.includes(x.experiment.state)) timer = setTimeout(load, 3000);
      },
      (x) => {
        if (off) return;
        setErr(x instanceof Error ? x.message : String(x));
        timer = setTimeout(load, 5000);
      },
    );
    void load();
    return () => { off = true; clearTimeout(timer); };
  }, [runId]);
  return { d, err };
}

export function useRules(): AlarmRuleDto[] {
  const [rules, setRules] = useState<AlarmRuleDto[]>([]);
  useEffect(() => { api.alarmRules().then(setRules, () => setRules([])); }, []);
  return rules;
}

/** 选的字段的颜色：勾上时给一个还没人用的颜色，之后不变（取消再勾可能换） */
export function useColors(picked: string[]) {
  const map = useRef(new Map<string, string>());
  for (const k of [...map.current.keys()]) if (!picked.includes(k)) map.current.delete(k);
  for (const k of picked) {
    if (map.current.has(k)) continue;
    const used = new Set(map.current.values());
    map.current.set(k, LINE_COLORS.find((c) => !used.has(c)) ?? LINE_COLORS[map.current.size % LINE_COLORS.length]);
  }
  return (k: string) => map.current.get(k);
}

/**
 * 数据 · 一起看（画板 Helm-Data）：一次运行里挑几个字段，同一台设备同一单位放一格，时间轴对齐。
 * 还在跑的可以「实时」跟着走（每 2 s 取一次库里新记的），也可以停下来「回看」；按住拖一段放大。
 */
export function Together({ runId, initial }: { runId: string; initial: string[] | null }) {
  const { d, err } = useDetail(runId);
  const rules = useRules();
  const liveDevices = useLive((s) => s.devices);
  const [views, setViews] = useState<DataViewDto[] | null>(null);
  const [viewsErr, setViewsErr] = useState<string | null>(null);
  const loadViews = useCallback(() => api.dataViews().then((v) => { setViews(v); setViewsErr(null); }, (x) => setViewsErr(x instanceof Error ? x.message : String(x))), []);
  useEffect(() => { void loadViews(); }, [loadViews]);

  const fields = useMemo(() => (d ? fieldsOf(d) : []), [d]);
  const [picked, setPicked] = useState<string[] | null>(null);
  // 第一次拿到运行记录：先勾链接里带的；没带就勾记得最多的 4 路
  useEffect(() => {
    if (!d || picked) return;
    const have = new Set(fields.map((f) => f.key));
    const from = (initial ?? []).filter((k) => have.has(k));
    // 刚开始跑、还没记下（或者链接里要的那路还没记下）：等下一次取到再勾，不先勾个空的
    if (!ENDED.includes(d.experiment.state) && (!fields.some((f) => f.deviceId) || (initial?.length && !from.length))) return;
    setPicked(from.length ? from : [...fields].filter((f) => f.deviceId).sort((a, b) => b.points - a.points).slice(0, 4).map((f) => f.key));
  }, [d, fields, initial, picked]);
  const keys = useMemo(() => picked ?? [], [picked]);
  // 勾的字段写进地址（刷新、发给别人都还在）
  useEffect(() => {
    if (!picked) return;
    const q = new URLSearchParams({ run: runId });
    if (picked.length) q.set("f", picked.join(","));
    history.replaceState(null, "", "#/data?" + q.toString());
  }, [picked, runId]);
  const colorOf = useColors(keys);

  const live = !!d && !ENDED.includes(d.experiment.state);
  const [now, setNow] = useState(Date.now());
  useEffect(() => {
    if (!live) return;
    const h = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(h);
  }, [live]);

  const [win, setWin] = useState<Win>("all");
  const [follow, setFollow] = useState(true);
  const [frozenAt, setFrozenAt] = useState<number | null>(null);
  const [zoom, setZoom] = useState<[number, number] | null>(null);
  const [hover, setHover] = useState<number | null>(null);
  const [cellOf, setCellOf] = useState<Record<string, string>>({});
  const [msg, setMsg] = useState<string | null>(null);

  // 跑完了：暂停点没用了（「全程」就是整次运行）；放大的那一段留着
  useEffect(() => { if (d && !live) setFrozenAt(null); }, [d && !live]); // eslint-disable-line react-hooks/exhaustive-deps

  const [runStart, runEnd] = d ? spanOf(d, now) : [0, 1];
  const following = live && follow;
  let x0: number, x1: number;
  if (zoom) [x0, x1] = zoom;
  else {
    const end = following ? now : frozenAt ?? runEnd;
    const w = WINS.find((x) => x.id === win)!;
    x0 = w.ms ? Math.max(runStart, end - w.ms) : runStart;
    x1 = Math.max(x0 + 1000, end);
  }

  // ---- 读数：按看的这一段取；实时时每 2 s 再取一次 ----
  const tags = keys.filter((k) => !k.startsWith(VAR));
  const ranged = !!zoom || win !== "all";
  const [series, setSeries] = useState<Record<string, TagHistoryDto>>({});
  const [seriesErr, setSeriesErr] = useState<string | null>(null);
  const [fetchedAt, setFetchedAt] = useState<number | null>(null);
  const seq = useRef(0);
  // 实时跟着走时按「看多长」+ 每 2 s 一拍取（不按每秒在变的开头时刻取）；上一次还没回来就跳过这一拍
  const rangeKey = !ranged ? "all" : following ? `live-${win}` : `${Math.round(x0 / 1000)}-${Math.round(x1 / 1000)}`;
  const tick = following ? Math.floor(now / REFRESH_MS) : 0;
  const busy = useRef<{ key: string; at: number } | null>(null);
  useEffect(() => {
    if (!d || !tags.length) return;
    const key = `${tags.join(",")}|${rangeKey}`;
    if (following && busy.current && busy.current.key === key && Date.now() - busy.current.at < 15000) return;
    busy.current = { key, at: Date.now() };
    const my = ++seq.current;
    const from = ranged ? new Date(x0).toISOString() : null;
    const to = ranged && !following ? new Date(x1).toISOString() : null;
    api.experimentSeries(runId, tags, 1600, from, to).then(
      (list) => {
        if (busy.current?.key === key) busy.current = null;
        if (my !== seq.current) return;
        setSeries(Object.fromEntries(list.map((h) => [h.tag, h])));
        setSeriesErr(null);
        setFetchedAt(Date.now());
      },
      (x) => {
        if (busy.current?.key === key) busy.current = null;
        if (my === seq.current) setSeriesErr(x instanceof Error ? x.message : String(x));
      },
    );
  }, [runId, !!d, tags.join(","), rangeKey, tick]); // eslint-disable-line react-hooks/exhaustive-deps

  // ---- 分格：默认同一台设备、同一单位一格；拖过去的按拖的 ----
  const byKey = useMemo(() => new Map(fields.map((f) => [f.key, f])), [fields]);
  const defaultCell = (f: Field) => (f.deviceId ? `${f.deviceId}|${f.unit}` : "vars");
  const cellKeyOf = (f: Field) => cellOf[f.key] ?? defaultCell(f);
  const segs = useMemo(() => (d ? segmentsOf(d, now) : []), [d, now]);

  const cells: Cell[] = useMemo(() => {
    if (!d) return [];
    const groups = new Map<string, Field[]>();
    for (const k of keys) {
      const f = byKey.get(k);
      if (!f) continue;
      const c = cellKeyOf(f);
      groups.set(c, [...(groups.get(c) ?? []), f]);
    }
    return [...groups.entries()].map(([key, fs]) => {
      const devices = [...new Set(fs.map((f) => f.deviceName))];
      const mixed = devices.length > 1;
      return {
        key,
        title: fs[0].deviceId ? (mixed ? devices.join(" / ") : devices[0]) : "流程变量",
        unit: fs[0].unit,
        lines: fs.map((f) => ({
          id: f.key, label: mixed ? longName(f) : f.name, color: colorOf(f.key) ?? "#16181D",
          step: !f.deviceId, points: pointsOf(f.key, d, series),
        })),
        limits: fs.flatMap((f) => limitsOf(rules, f, !live)),
      };
    });
  }, [d, keys, byKey, cellOf, series, rules]); // eslint-disable-line react-hooks/exhaustive-deps

  const drop = (cellKey: string, key: string) => {
    const f = byKey.get(key);
    const target = cells.find((c) => c.key === cellKey);
    if (!f || !target) return;
    const targetVars = target.lines.every((l) => l.id.startsWith(VAR));
    if (!f.deviceId !== targetVars) {
      setMsg(f.deviceId ? "流程变量那一格只放变量" : "变量放在「流程变量」那一格，不和读数放一起");
      return;
    }
    if ((f.unit || "") !== (target.unit || "")) {
      setMsg(`「${longName(f)}」${f.unit ? "的单位是 " + f.unit : "没有单位"}，这一格${target.unit ? "是 " + target.unit : "没有单位"}：单位不一样的不放在一格`);
      return;
    }
    setMsg(null);
    setCellOf((m) => ({ ...m, [key]: cellKey }));
    setPicked((p) => (p && !p.includes(key) ? [...p, key] : p));
  };

  const toggle = (key: string) => {
    const cur = picked ?? [];
    if (!cur.includes(key) && cur.length >= MAX_FIELDS) {
      setMsg(`最多一起看 ${MAX_FIELDS} 个字段：先取消几个`);
      return;
    }
    setMsg(null);
    setPicked(cur.includes(key) ? cur.filter((k) => k !== key) : [...cur, key]);
    setCellOf((m) => { const n = { ...m }; delete n[key]; return n; });
  };

  const [exporting, setExporting] = useState(false);
  const [exportErr, setExportErr] = useState<string | null>(null);
  const exportCsv = async () => {
    if (!d) return;
    setExporting(true); setExportErr(null);
    try {
      const blob = await api.exportData({ runs: [runId], fields: keys });
      const t = new Date(d.experiment.startedAt);
      const p = (n: number) => String(n).padStart(2, "0");
      saveBlob(blob, `数据-${d.experiment.flowName}-${t.getFullYear()}${p(t.getMonth() + 1)}${p(t.getDate())}-${p(t.getHours())}${p(t.getMinutes())}.csv`);
    } catch (x) {
      setExportErr(x instanceof Error ? x.message : String(x));
    } finally {
      setExporting(false);
    }
  };

  const saveView = async (name: string) => {
    try {
      await api.saveDataView(name, keys);
      await loadViews();
      return null;
    } catch (x) {
      return x instanceof Error ? x.message : String(x);
    }
  };
  const deleteView = async (v: DataViewDto) => {
    if (!confirm(tt(`删掉存过的组合「${v.name}」？大家都看不到了。`))) return;
    try { await api.deleteDataView(v.id); } catch (x) { setViewsErr(x instanceof Error ? x.message : String(x)); }
    await loadViews();
  };

  // ---- 鼠标那一刻的小卡 ----
  const tooltip = (x: number) => {
    const seg = segmentAt(segs, x);
    const span = x1 - x0;
    const near = Math.max(5000, span / 80);
    const events: string[] = [];
    if (d) {
      const last = new Map<string, string | null>();
      for (const v of d.variables) {
        const t = new Date(v.at).getTime();
        const before = last.get(v.name);
        last.set(v.name, v.value);
        if (Math.abs(t - x) <= near && before !== undefined && before !== v.value) {
          const a = numeric(before), b = numeric(v.value);
          events.push(`${clock(v.at)} ${v.name} ${a != null ? num(a) : before ?? "—"} → ${b != null ? num(b) : v.value ?? "—"}`);
        }
      }
    }
    return (
      <>
        <div style={css("display: flex; justify-content: space-between; gap: 8px; padding-bottom: 6px; border-bottom: 1px solid var(--line-soft); margin-bottom: 4px")}>
          <b className="mono">{clock(new Date(x).toISOString(), true)}</b>
          <span style={css("color: var(--muted); white-space: nowrap; overflow: hidden; text-overflow: ellipsis")}>{seg ? seg.label : ""}</span>
        </div>
        {cells.flatMap((c) => c.lines.map((l) => {
          const v = valueAt(l.points, x, l.step);
          const f = byKey.get(l.id);
          const over = v != null && f && live ? rules.some((r) => r.enabled && r.tag === f.key && (r.direction === "High" ? v > r.limit : v < r.limit)) : false;
          return (
            <div key={l.id} style={css("display: flex; align-items: center; gap: 6px; line-height: 22px")}>
              <span style={{ ...css("width: 10px; flex: none"), borderTop: `2px solid ${l.color}` }}></span>
              <span style={css("color: var(--muted); white-space: nowrap; overflow: hidden; text-overflow: ellipsis; min-width: 0")}>{l.label}</span>
              <span style={css("flex: 1")}></span>
              <b className="mono" style={css(over ? "color: #C42626" : "color: #16181D")}>{v == null ? "—" : num(v)}</b>
              <span style={css("color: var(--faint); width: 44px; white-space: nowrap; overflow: hidden")}>{c.unit}</span>
            </div>
          );
        }))}
        {events.length ? (
          <div style={css("font-size: 11px; color: var(--muted); margin-top: 4px; padding-top: 6px; border-top: 1px solid var(--line-soft)")}>
            {events.slice(0, 3).map((e, i) => <div key={i}>{e}</div>)}
          </div>
        ) : null}
      </>
    );
  };

  if (!d) {
    return (
      <main className="page" style={css("flex: 1 1 auto; min-height: 0")}>
        <section className="card" style={css("flex: 1; display: flex; align-items: center; justify-content: center; color: var(--muted)")}>
          {err ? tt("运行记录取不到：") + err : tt("在取运行记录…")}
        </section>
      </main>
    );
  }

  const e = d.experiment;
  const look = stateLook(e.state);
  const lineCount = cells.reduce((n, c) => n + c.lines.length, 0);
  const ago = fetchedAt ? Math.max(0, Math.round((now - fetchedAt) / 1000)) : null;

  return (
    <main className="page" style={css("flex: 1 1 auto; min-height: 0")}>
      <section className="card" style={css("display: flex; align-items: center; gap: 16px; flex: none")}>
        <div style={css("min-width: 0")}>
          <div className="muted" style={css("font-size: 11px")}>{tt("数据")}</div>
          <div style={css("font-size: 20px; font-weight: 600")}>{tt("一起看")}</div>
        </div>
        <RunPicker label="看哪一次运行" onPick={(x) => goData({ run: x.runId })}>
          {(open) => (
            <button type="button" onClick={open} aria-label={tt("换一次运行")}
              style={css("display: flex; align-items: center; gap: 10px; height: 44px; padding: 0 12px 0 14px; border-radius: 12px; box-shadow: inset 0 0 0 1px var(--edge); background: #fff; margin-left: 12px; text-align: left; max-width: 420px")}>
              <span className={look.blink ? "blink" : undefined} style={{ ...css("width: 8px; height: 8px; border-radius: 50%; flex: none"), background: look.dot }}></span>
              <span style={css("min-width: 0")}>
                <span style={css("display: block; font-size: 13px; font-weight: 600; white-space: nowrap; overflow: hidden; text-overflow: ellipsis")}>{e.flowName}</span>
                <span style={css("display: block; font-size: 11px; color: var(--muted); white-space: nowrap; overflow: hidden; text-overflow: ellipsis")}>{runSub(e)}</span>
              </span>
              <span className="ms" aria-hidden="true" style={css("font-size: 18px; color: var(--muted);")}>{"unfold_more"}</span>
            </button>
          )}
        </RunPicker>
        <button type="button" className="link" style={css("color: var(--text); font-size: 12.5px")} onClick={() => goData({ compare: [runId], fields: keys })}>
          <span className="ms" aria-hidden="true" style={css("font-size: 15px;")}>{"compare_arrows"}</span>
          {tt("和另一次运行对比")}
        </button>
        <span style={css("flex: 1")}></span>
        <div className="seg" style={css("font-size: 12px")}>
          <button type="button" className={following && !zoom ? "on" : ""} style={css(following && !zoom ? "background: var(--text); color: #fff; box-shadow: none" : "")}
            disabled={!live} title={live ? tt("跟着最新的走") : tt("这次运行已经结束，只能回看")}
            onClick={() => { setFollow(true); setFrozenAt(null); setZoom(null); }}>{tt("实时")}</button>
          <button type="button" className={!(following && !zoom) ? "on" : ""} style={css(!(following && !zoom) ? "background: var(--text); color: #fff; box-shadow: none" : "")}
            onClick={() => { if (live && follow) { setFollow(false); setFrozenAt(now); } }}>{tt("回看")}</button>
        </div>
        <span className="muted" style={css("font-size: 12px; white-space: nowrap")}>
          {following && !zoom ? tt(`每 2 s 更新 · ${ago == null ? "—" : ago + " s 前"}`)
            : live ? tt(`停在 ${clock(new Date(zoom ? zoom[1] : frozenAt ?? now).toISOString(), true)}`) : tt("这次运行已经结束")}
        </span>
        <button type="button" className="btn line" disabled={!keys.length || exporting} onClick={() => void exportCsv()}
          title={keys.length ? tt("导出这次运行里勾的字段，全部记下的点（不抽稀）") : tt("先勾几个字段")}>
          <span className="ms" aria-hidden="true" style={css("font-size: 18px;")}>{"download"}</span>
          {tt(exporting ? "在导出…" : "导出 CSV")}
        </button>
      </section>
      {exportErr ? <div role="alert" style={css("flex: none; color: #C42626; font-size: 12.5px; padding: 0 4px")}>{tt("导出不了：") + exportErr}</div> : null}
      <div className="row" style={css("flex: 1 1 auto; min-height: 0; align-items: stretch")}>
        <Fields fields={fields} picked={keys} colorOf={colorOf} onToggle={toggle} onPick={(k) => { setPicked(k); setCellOf({}); }}
          runDevices={d.devices} liveDevices={liveDevices} live={live} views={views} viewsErr={viewsErr} onSaveView={saveView} onDeleteView={(v) => void deleteView(v)} />
        <section className="card" style={css("flex: 1; min-width: 0; display: flex; flex-direction: column; min-height: 0; padding-bottom: 8px")}>
          <div style={css("display: flex; align-items: center; gap: 12px; margin-bottom: 8px; flex: none")}>
            <h3 style={css("margin: 0; white-space: nowrap")}>{tt(`${lineCount} 条线 · ${cells.length} 格`)}</h3>
            <span className="muted" style={css("font-size: 12px; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; min-width: 0")}>
              {tt("同一台设备、同一单位放一格 · 时间轴对齐 · 鼠标移到哪，每格都显示那一刻的值 · 按住拖一段放大")}
            </span>
            <span style={css("flex: 1")}></span>
            {zoom ? (
              <button type="button" className="link" style={css("color: var(--text); font-size: 12px; white-space: nowrap")} onClick={() => setZoom(null)}>
                <span className="ms" aria-hidden="true" style={css("font-size: 15px;")}>{"zoom_out"}</span>
                {tt(`${clock(new Date(zoom[0]).toISOString())}–${clock(new Date(zoom[1]).toISOString())} · 还原`)}
              </button>
            ) : null}
            <div className="seg" style={css("font-size: 12px")}>
              {WINS.map((w) => {
                const on = !zoom && win === w.id;
                return (
                  <button key={w.id} type="button" className={on ? "on" : ""} style={css(on ? "background: var(--text); color: #fff; box-shadow: none" : "")}
                    onClick={() => { setWin(w.id); setZoom(null); }}>{tt(w.label)}</button>
                );
              })}
            </div>
            <button type="button" className="round line" disabled={!live || !!zoom}
              title={!live ? tt("这次运行已经结束，不会再滚动") : follow ? tt("暂停滚动") : tt("接着滚动")} aria-label={follow ? tt("暂停滚动") : tt("接着滚动")}
              style={css(live && !zoom ? "width: 34px; height: 34px" : "width: 34px; height: 34px; opacity: .45")}
              onClick={() => { if (follow) { setFollow(false); setFrozenAt(now); } else { setFollow(true); setFrozenAt(null); } }}>
              <span className="ms" aria-hidden="true" style={css("font-size: 18px;")}>{!live || following ? "pause" : "play_arrow"}</span>
            </button>
          </div>
          {msg ? <div role="alert" style={css("flex: none; font-size: 12px; color: #8A5A0B; padding: 0 0 6px")}>{msg}</div> : null}
          {seriesErr ? <div role="alert" style={css("flex: none; font-size: 12px; color: #C42626; padding: 0 0 6px")}>{tt("读数取不到：") + seriesErr}</div> : null}
          <Plot cells={cells} x0={x0} x1={x1} kind="clock" bands={[{ bands: segs.map((s) => ({ ...s, on: live && s === segs[segs.length - 1] && s.b >= now - 1500 })) }]}
            now={live ? now : null} hover={hover} onHover={setHover} tooltip={tooltip}
            onBrush={(a, b) => { setZoom([a, b]); if (live) { setFollow(false); setFrozenAt(b); } }}
            onDrop={drop} dropHint={tt("可以把左边的字段拖到这一格")}
            empty={fields.length ? tt("左边勾几个字段") : tt("这次运行没有记下设备读数")} />
        </section>
      </div>
    </main>
  );
}
