import { useEffect, useLayoutEffect, useRef, useState, type ReactNode } from "react";
import { api } from "../../api/rest";
import { useLive } from "../../api/live";
import type { DoeDto, DoeSurfaceDto, FlowDefinition, FlowNode, MaterialDto, MaterialOutlookDto, TagDto } from "../../api/types";
import { num, tagLook } from "../../app/format";
import { t as tt } from "../../i18n";
import { bestOf, fmt, madeOf, vfmt } from "../doe/ui";
import { stepLook, type Look, type StepCtx } from "../run/model";

/**
 * 大屏上的几块面板（照设计稿 docs/design/cockpit/wall.js 画的）。数都是真的：
 * 左面板——这次运行属于一个 DOE 时讲优化（做到第几组、结果走势、响应面），不属于时画读数曲线；
 * 右面板——待处理、物料余量、现场状态；中间下面——流程走到哪一步。
 * 设计稿里有、现在没有数据来源的不画：小桐的判断和值守时间轴、无人值守多久、物料几点用完、可燃气体、通风风速、门禁。
 */

// ---- 小零件 ----

/** 跟着格子大小画的 SVG：draw 拿到宽高，返回里面的东西 */
export function Fit({ className, draw }: { className?: string; draw: (W: number, H: number) => ReactNode }) {
  const box = useRef<HTMLDivElement>(null);
  const [size, setSize] = useState<[number, number]>([0, 0]);
  useLayoutEffect(() => {
    const el = box.current;
    if (!el) return;
    const go = () => setSize((s) => (s[0] === el.clientWidth && s[1] === el.clientHeight ? s : [el.clientWidth, el.clientHeight]));
    go();
    const ro = new ResizeObserver(go);
    ro.observe(el);
    // 字体、样式晚到时格子会再变一次大小：下一帧和稍后各再量一次，窗口变了也量
    const raf = requestAnimationFrame(go), late = window.setTimeout(go, 400);
    window.addEventListener("resize", go);
    return () => { ro.disconnect(); cancelAnimationFrame(raf); window.clearTimeout(late); window.removeEventListener("resize", go); };
  }, []);
  const [W, H] = size;
  return <div ref={box} className={"fitw" + (className ? " " + className : "")}>{W > 40 && H > 24 ? <svg width={W} height={H} aria-hidden="true">{draw(W, H)}</svg> : null}</div>;
}

export function Sh({ title, sub, right }: { title: string; sub?: ReactNode; right?: ReactNode }) {
  return (
    <div className="wsh">
      <h2>{tt(title)}</h2>
      {sub ? <span className="sub">{sub}</span> : null}
      <span className="sp"></span>
      {right}
    </div>
  );
}

type Pt = { t: number; v: number };
/** 余量、限值的写法：照 num() 的位数，末尾的 0 不写（180，不是 180.0） */
const amount = (v: number) => num(v).replace(/(\.\d*?)0+$/, "$1").replace(/\.$/, "");

/** 几路读数最近一段的曲线（只要 Good / 模拟的点），隔一会儿重取一次 */
function useHistory(tags: string[], minutes: number, points: number, everyMs: number): Record<string, Pt[]> {
  const [h, setH] = useState<Record<string, Pt[]>>({});
  const key = tags.join("|");
  useEffect(() => {
    let off = false;
    const load = () => tags.forEach((tag) => {
      api.tagHistory(tag, minutes, points).then((x) => {
        if (off) return;
        const pts = x.points.filter((p) => p.v != null && (p.q === "Good" || p.q === "Simulated")).map((p) => ({ t: new Date(p.t).getTime(), v: p.v as number }));
        setH((old) => ({ ...old, [tag]: pts }));
      }, () => {});
    });
    load();
    const timer = setInterval(load, everyMs);
    return () => { off = true; clearInterval(timer); };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key, minutes, points, everyMs]);
  return h;
}

export type Limit = { direction: "High" | "Low"; limit: number };
/** 一路要画曲线的读数：名字是「设备 · 读数」 */
export type Curve = { tag: string; name: string; unit: string; limit: Limit | null; cls: "" | "w" | "r" };

function range(vals: number[]): [number, number] {
  let lo = Math.min(...vals), hi = Math.max(...vals);
  if (!Number.isFinite(lo) || !Number.isFinite(hi)) return [0, 1];
  if (hi - lo < 1e-9) { const d = Math.abs(hi) * 0.02 || 1; lo -= d; hi += d; }
  const pad = (hi - lo) * 0.12;
  return [lo - pad, hi + pad];
}

/** 现在的值：过期、断了的是灰的 */
function useValue(tag: string, lost: boolean): { text: string; grey: boolean; t: TagDto | undefined } {
  const t = useLive((s) => s.tags[tag]);
  const look = tagLook(t, lost);
  return { text: look.text, grey: look.color !== "var(--text)", t };
}

// ---- 左面板：读数曲线（这次运行不属于 DOE 时） ----

function TrendRow({ c, pts, lost }: { c: Curve; pts: Pt[]; lost: boolean }) {
  const v = useValue(c.tag, lost);
  return (
    <div className="tr">
      <div className="trh">
        <span>{c.name}</span>
        <b className={v.grey ? "x" : c.cls}>{v.text}{c.unit ? <small>{" " + c.unit}</small> : null}</b>
      </div>
      <Fit draw={(W, H) => {
        const l = 38, r = W - 4, t = 6, b = H - 16, now = Date.now(), t0 = now - 30 * 60000;
        const seen = pts.filter((p) => p.t >= t0);
        if (seen.length < 2) return <text x={W / 2} y={H / 2} textAnchor="middle" className="f">{tt("这 30 分钟里还没有能画的点")}</text>;
        const [lo, hi] = range(seen.map((p) => p.v).concat(c.limit ? [c.limit.limit] : []));
        const x = (ms: number) => l + ((ms - t0) / (now - t0)) * (r - l), y = (val: number) => b - ((val - lo) / (hi - lo)) * (b - t);
        const d = seen.map((p, i) => `${i ? "L" : "M"}${x(p.t).toFixed(1)} ${y(p.v).toFixed(1)}`).join("");
        const last = seen[seen.length - 1];
        // 刻度写这段时间里实际的最低和最高；一直没变的只写一个
        const vs = seen.map((p) => p.v), vmin = Math.min(...vs), vmax = Math.max(...vs);
        return (
          <>
            {(vmax - vmin < 1e-9 ? [vmin] : [vmin, vmax]).map((val, i) => (
              <g key={i}><path d={`M${l} ${y(val)}H${r}`} stroke="var(--grid)" /><text className="m" x={l - 6} y={y(val) + 4} textAnchor="end">{num(val)}</text></g>
            ))}
            {c.limit ? (
              <>
                <path d={`M${l} ${y(c.limit.limit)}H${r}`} stroke="var(--k3)" strokeDasharray="3 3" />
                <text className="m h" x={r} y={y(c.limit.limit) + (c.limit.direction === "High" ? -4 : 12)} textAnchor="end">{`${c.limit.direction === "High" ? "≤" : "≥"} ${amount(c.limit.limit)}`}</text>
              </>
            ) : null}
            <path d={d} fill="none" stroke="var(--k1)" strokeWidth="1.6" strokeLinejoin="round" />
            <circle cx={x(last.t)} cy={y(last.v)} r="3.4" fill="var(--k1)" stroke="var(--kp)" strokeWidth="1.3" />
            <text className="f" x={l} y={H - 3}>{tt("30 min 前")}</text>
            <text className="f" x={r} y={H - 3} textAnchor="end">{tt("现在")}</text>
          </>
        );
      }} />
    </div>
  );
}

export function TrendPanel({ curves, lost }: { curves: Curve[]; lost: boolean }) {
  const h = useHistory(curves.map((c) => c.tag), 30, 240, 10000);
  return (
    <aside className="wp">
      <Sh title="读数曲线" sub={tt("近 30 分钟")} />
      {curves.length ? curves.map((c) => <TrendRow key={c.tag} c={c} pts={h[c.tag] ?? []} lost={lost} />)
        : <div className="none2">{tt("画布上的设备还没有能画曲线的读数：在设备面板「画布上显示」里勾上读数，这里就画它们的主读数")}</div>}
    </aside>
  );
}

// ---- 左面板：优化（这次运行是一个 DOE 里的一组时） ----

const withUnit = (text: string, unit: string | null | undefined) => (unit ? `${text} ${unit}` : text);
/** 结果的写法：最多两位小数，末尾的 0 不写（86.1，不是 86.10） */
const res = (v: number | null | undefined) => (v == null ? "—" : fmt(v, 2).replace(/(\.\d*?)0+$/, "$1").replace(/\.$/, ""));
/** 纵轴刻度：取整的 3–4 个数（1、2、5 的倍数），都在 [lo, hi] 里面 */
function niceTicks(lo: number, hi: number): number[] {
  const raw = (hi - lo) / 3, mag = Math.pow(10, Math.floor(Math.log10(raw))), step = [1, 2, 5, 10].map((k) => k * mag).find((x) => x >= raw) ?? raw;
  const out: number[] = [];
  for (let v = Math.ceil(lo / step) * step; v <= hi + step * 1e-6; v += step) out.push(Math.abs(v) < step * 1e-6 ? 0 : v);
  return out;
}

export function DoePanel({ d, surface }: { d: DoeDto; surface: DoeSurfaceDto | null }) {
  const made = madeOf(d);
  const running = d.trials.find((t) => t.status === "Running" || t.status === "Starting") ?? null;
  const best = bestOf(d);
  const unit = d.objective.unit;
  const initEnd = d.trials.filter((t) => t.source === "init").reduce((m, t) => Math.max(m, t.no), 0);
  const maxNo = Math.max(d.maxTrials, ...d.trials.map((t) => t.no), 1);
  const byNo = new Map(d.trials.map((t) => [t.no, t]));
  const sign = d.objective.direction === "min" ? -1 : 1;
  const xv = surface ? d.variables.find((v) => v.key === surface.xKey) : undefined;
  const yv = surface ? d.variables.find((v) => v.key === surface.yKey) : undefined;

  const cells = Array.from({ length: maxNo }, (_, i) => {
    const t = byNo.get(i + 1);
    const c = !t ? "" : t.status === "Done" ? "d" : t.status === "Running" || t.status === "Starting" ? "n" : t.status === "AwaitResult" ? "a" : t.status === "Failed" || t.status === "Skipped" ? "x" : "";
    return <i key={i} className={c + (initEnd > 0 && i === initEnd ? " g" : "")} title={t ? `第 ${t.no} 组` : undefined}></i>;
  });

  return (
    <aside className="wp">
      <div className="ws fx">
        <Sh title="实验进度" right={<span className="sub">{tt("做了")} <b>{made}</b> / <b>{d.maxTrials}</b> {tt("组")}</span>} />
        <div className="cells">{cells}</div>
        <div className="phs">
          {initEnd > 0 ? <span>{tt("铺点")} <b>{initEnd}</b> {tt("组")}</span> : null}
          <span>{running ? <>{tt("现在做第")} <b>{running.no}</b> {tt("组")}</> : d.status === "Done" ? tt("都做完了") : d.status === "Paused" ? tt("暂停着") : tt("这一组做完了，下一组还没开始")}</span>
        </div>
      </div>
      <div className="ws f1">
        <Sh title={`${d.objective.name}走势`} right={best ? <span className="sub">{tt("最优")} <b>{withUnit(res(best.result), unit)}</b></span> : null} />
        <Fit draw={(W, H) => {
          const done = d.trials.filter((t) => t.result != null && t.status !== "Skipped");
          if (!done.length && !(running && running.predMean != null)) return <text x={W / 2} y={H / 2} textAnchor="middle" className="f">{tt("还没有结果")}</text>;
          const l = 34, r = W - 4, t = 22, b = H - 20;
          const pm = running?.predMean ?? null, ps = running?.predStd ?? 0;
          const [lo, hi] = range(done.map((x) => x.result!).concat(pm != null ? [pm + ps, pm - ps] : []));
          const x = (no: number) => l + 12 + ((no - 1) / Math.max(1, maxNo - 1)) * (r - l - 24), y = (v: number) => b - ((v - lo) / (hi - lo)) * (b - t);
          const yt = niceTicks(lo, hi), dec = yt.some((v) => Math.abs(v - Math.round(v)) > 1e-6) ? (yt.some((v) => Math.abs(v * 10 - Math.round(v * 10)) > 1e-6) ? 2 : 1) : 0;
          const counted = done.filter((x) => x.counted && x.status === "Done").sort((p, q) => p.no - q.no);
          let m = -Infinity, path = "";
          for (const c of counted) if (sign * c.result! > m) { m = sign * c.result!; path += (path ? `H${x(c.no)}V` : `M${x(c.no)} `) + y(c.result!).toFixed(1); }
          const lastNo = running?.no ?? Math.max(0, ...d.trials.filter((x) => x.status !== "Planned").map((x) => x.no));
          if (path && lastNo > 0) path += `H${x(lastNo)}`;
          const left = Math.max(0, d.maxTrials - made);
          const split = initEnd > 0 && initEnd < maxNo ? (x(initEnd) + x(initEnd + 1)) / 2 : null;
          // 横轴写 1、三分之一、三分之二、最后一组；和正在做的那组的数挤在一起的不写
          const ticks = [1, Math.ceil(maxNo / 3), Math.ceil((2 * maxNo) / 3), maxNo].filter((v, i, a) => a.indexOf(v) === i && !(running && Math.abs(x(v) - x(running.no)) < 22));
          return (
            <>
              {lastNo > 0 && lastNo < maxNo ? <rect x={x(lastNo) + 10} y={t} width={Math.max(0, r - x(lastNo) - 10)} height={b - t} fill="var(--well)" /> : null}
              {yt.map((v, i) => (
                <g key={i}><path d={`M${l} ${y(v)}H${r}`} stroke="var(--grid)" /><text className="m" x={l - 6} y={y(v) + 4} textAnchor="end">{fmt(v, dec)}</text></g>
              ))}
              {split != null ? <><path d={`M${split} ${t}V${b}`} stroke="var(--line)" /><text x={l} y={11}>{tt("铺点")}</text><text x={split + 6} y={11}>{tt("模型寻优")}</text></> : null}
              {left > 0 && lastNo < maxNo - 2 ? <text className="f" x={r - 8} y={b - 8} textAnchor="end">{tt(`还剩 ${left} 组`)}</text> : null}
              {path ? <path d={path} fill="none" stroke="var(--chart)" strokeWidth="2" /> : null}
              {done.map((p) => {
                const isBest = best?.no === p.no, off = !p.counted || p.status !== "Done";
                return <circle key={p.no} cx={x(p.no)} cy={y(p.result!)} r={isBest ? 4.5 : 3.2} fill={isBest ? "var(--chart)" : "var(--panel)"} stroke={isBest ? "var(--panel)" : off ? "var(--k4)" : "var(--slate)"} strokeWidth="1.4" />;
              })}
              {running && pm != null ? (
                <>
                  {ps > 0 ? <path d={`M${x(running.no)} ${y(pm + ps)}V${y(pm - ps)}M${x(running.no) - 4} ${y(pm + ps)}h8M${x(running.no) - 4} ${y(pm - ps)}h8`} stroke="var(--green)" strokeWidth="1.5" /> : null}
                  <circle cx={x(running.no)} cy={y(pm)} r="3.8" fill="var(--panel)" stroke="var(--green)" strokeWidth="1.8" />
                </>
              ) : null}
              {ticks.map((n) => <text key={n} className="m" x={x(n)} y={H - 4} textAnchor="middle">{n}</text>)}
              {running ? <text className="m g" x={x(running.no)} y={H - 4} textAnchor="middle">{running.no}</text> : null}
            </>
          );
        }} />
      </div>
      <div className="ws f2">
        <Sh title="响应面" right={xv && yv ? <span className="sub">{`${withUnit(xv.label, xv.unit)} × ${withUnit(yv.label, yv.unit)}`}</span> : null} />
        {surface && xv && yv ? (
          <>
            <div className="lgd w2">
              {best ? <span><i className="o k"></i>{tt("最优")} <b>{withUnit(res(best.result), unit)}</b></span> : null}
              {running && running.predMean != null ? <span><i className="o g"></i>{tt("本组预测")} <b>{withUnit(res(running.predMean), unit)}</b></span> : running ? <span><i className="o g"></i>{tt("正在做的这组")}</span> : null}
              <span><i className="o"></i>{tt("铺点")}</span><span><i className="o f"></i>{tt("模型")}</span>
            </div>
            <Fit draw={(W, H) => {
              const s = surface, y0 = s.ys[0], y1 = s.ys[s.ys.length - 1];
              // 左边留多宽看纵轴的字有多长（温度这种 300.00 的比 1.5 长得多，写死会被裁掉头一位）
              const l = Math.max(30, Math.max(...[y0, (y0 + y1) / 2, y1].map((v) => vfmt(yv, v).length)) * 6.7 + 10), r = W - 4, t = 6, b = H - 20;
              const all = s.mean.flat(), mn = Math.min(...all), mx = Math.max(...all);
              const good = (v: number) => (mx - mn < 1e-9 ? 0.5 : d.objective.direction === "min" ? (mx - v) / (mx - mn) : (v - mn) / (mx - mn));
              const x0 = s.xs[0], x1 = s.xs[s.xs.length - 1];
              const px = (v: number) => l + ((v - x0) / (x1 - x0 || 1)) * (r - l), py = (v: number) => b - ((v - y0) / (y1 - y0 || 1)) * (b - t);
              const cw = (r - l) / s.xs.length, ch = (b - t) / s.ys.length;
              const inside = (cx: number, cy: number) => cx >= l - 1 && cx <= r + 1 && cy >= t - 1 && cy <= b + 1;
              const rx = running?.params[s.xKey], ry = running?.params[s.yKey];
              return (
                <>
                  {s.mean.map((row, i) => row.map((v, j) => (
                    <rect key={`${i}-${j}`} x={l + j * cw} y={t + (s.ys.length - 1 - i) * ch} width={cw + 0.6} height={ch + 0.6} fill={`var(--h${Math.min(4, Math.floor(good(v) * 5))})`} />
                  )))}
                  {[x0, (x0 + x1) / 2, x1].map((v, i) => <text key={"x" + i} className="m" x={px(v)} y={H - 5} textAnchor={i === 0 ? "start" : i === 2 ? "end" : "middle"}>{vfmt(xv, v)}</text>)}
                  {[y0, (y0 + y1) / 2, y1].map((v, i) => <text key={"y" + i} className="m" x={l - 6} y={py(v) + (i === 0 ? 0 : i === 2 ? 8 : 4)} textAnchor="end">{vfmt(yv, v)}</text>)}
                  {s.points.filter((p) => inside(px(p.x), py(p.y))).map((p) => {
                    const model = p.source === "model" || p.source === "manual" || p.source === "confirm";
                    return (
                      <g key={p.no}>
                        <circle cx={px(p.x)} cy={py(p.y)} r="3.4" fill={model ? "var(--k1)" : "var(--kp)"} stroke={model ? "var(--kp)" : "var(--k2)"} strokeWidth="1.3" />
                        {p.best ? <circle cx={px(p.x)} cy={py(p.y)} r="7.5" fill="none" stroke="var(--k1)" strokeWidth="1.5" /> : null}
                      </g>
                    );
                  })}
                  {rx != null && ry != null && inside(px(rx), py(ry)) ? <circle cx={px(rx)} cy={py(ry)} r="5" fill="var(--kp)" stroke="var(--green)" strokeWidth="2.2" /> : null}
                </>
              );
            }} />
          </>
        ) : <div className="none2">{tt(d.variables.length < 2 ? "只有一个变量，画不了响应面" : "模型还没建起来：结果够了以后，这里画它估的哪里好")}</div>}
      </div>
    </aside>
  );
}

// ---- 右面板 ----

export type Todo = { key: string; sev: "r" | "w" | "i"; title: string; sub: string; big?: string; bigNote?: string; when?: string };
const SEV_COLOR = { r: "var(--red)", w: "var(--amber)", i: "var(--slate)" };

export function TodoBlock({ items }: { items: Todo[] }) {
  const first = items[0], rest = items.slice(1, 4), more = items.length - 1 - rest.length;
  const red = items.some((x) => x.sev === "r");
  return (
    <div className="ws fx">
      <Sh title="待处理" right={items.length ? <span className={"wn" + (red ? " r" : "")}>{tt(`${items.length} 项`)}</span> : <span className="okk"><i></i>{tt("没有要处理的")}</span>} />
      {first ? (
        <div className="tk1">
          <span className="ms" aria-hidden="true" style={{ color: SEV_COLOR[first.sev] }}>{first.sev === "r" ? "error" : first.sev === "w" ? "warning" : "info"}</span>
          <div><h3>{first.title}</h3><small>{first.sub}</small></div>
          {first.big || first.when ? <div className="cdn"><small>{tt(first.big ? first.bigNote ?? "" : "已经")}</small><b style={{ color: SEV_COLOR[first.sev] }}>{first.big ?? first.when}</b></div> : null}
        </div>
      ) : <div className="none2">{tt("没有报警，设备都连着，流程没有在等人")}</div>}
      {rest.map((x) => (
        <div className="tk2" key={x.key}>
          <i style={{ color: SEV_COLOR[x.sev] }}></i><b>{x.title}</b><span>{x.sub}</span>{x.when ? <em>{x.when}</em> : null}
        </div>
      ))}
      {items.length ? <div className="tkf">{tt(`${more > 0 ? `还有 ${more} 项 · ` : ""}大屏只显示，去现场工作站处理`)}</div> : null}
    </div>
  );
}

/** 物料：队列里有排着的流程时，比「现有量」和「排着的要用多少」；没有时只画现有量占容器多少 */
export function MaterialsBlock({ items, outlook }: { items: MaterialDto[] | null; outlook: MaterialOutlookDto[] }) {
  if (!items) return <div className="ws f1"><Sh title="物料余量" /><div className="none2">{tt("正在读取…")}</div></div>;
  const need = outlook.filter((o) => o.need > 0 && items.some((m) => m.id === o.materialId));
  if (need.length) {
    const rows = need.map((o) => ({ o, m: items.find((x) => x.id === o.materialId)! }))
      .sort((a, b) => Number(a.o.enough) - Number(b.o.enough) || a.o.have / a.o.need - b.o.have / b.o.need).slice(0, 6);
    const short = need.filter((o) => !o.enough).length;
    return (
      <div className="ws f1">
        <Sh title="物料余量" right={short ? <span className="wn">{tt(`${short} 项不够`)}</span> : <span className="okk"><i></i>{tt("都够")}</span>} />
        <div className="lgd"><span><i className="a"></i>{tt("现有量")}</span><span><i className="b"></i>{tt("排着的流程要用")}</span></div>
        <div className="bl">
          {rows.map(({ o, m }) => {
            const k = (Math.min(2.6, o.have / o.need) / 2.6) * 100;
            return (
              <div key={m.id} className={"r" + (o.enough ? "" : " low")} title={o.why ?? undefined}>
                <span>{m.name}</span>
                <span className="bar"><i style={{ width: `${k.toFixed(1)}%` }}></i>{!o.enough && k < 38.5 ? <s style={{ left: `${k.toFixed(1)}%`, width: `${(38.5 - k).toFixed(1)}%` }}></s> : null}<u></u></span>
                <span className="v">{`${amount(o.have)} ${o.unit}`}</span>
              </div>
            );
          })}
        </div>
      </div>
    );
  }
  const low = (m: MaterialDto) => m.lowAt != null && m.amount <= m.lowAt;
  const rows = [...items].sort((a, b) => Number(low(b)) - Number(low(a))).slice(0, 6);
  const lows = items.filter(low).length;
  return (
    <div className="ws f1">
      <Sh title="物料余量" right={!items.length ? null : lows ? <span className="wn">{tt(`${lows} 项余量低`)}</span> : <span className="okk"><i></i>{tt("余量正常")}</span>} />
      {rows.length ? (
        <>
          <div className="lgd"><span><i className="a"></i>{tt("现有量")}</span><span>{tt("队列里没有排着的流程，只画现有量")}</span></div>
          <div className="bl">
            {rows.map((m) => (
              <div key={m.id} className={"r" + (low(m) ? " lo low" : "")}>
                <span>{m.name}</span>
                <span className="bar">{m.capacity ? <><em></em><i style={{ width: `${Math.max(0, Math.min(100, (m.amount / m.capacity) * 100)).toFixed(1)}%` }}></i></> : null}</span>
                <span className="v">{`${amount(m.amount)} ${m.unit}`}</span>
              </div>
            ))}
          </div>
        </>
      ) : <div className="none2">{tt("还没有登记原料：在「原料和试剂」里登记以后，这里显示余量")}</div>}
    </div>
  );
}

function SiteRow({ c, pts, lost }: { c: Curve; pts: Pt[]; lost: boolean }) {
  const v = useValue(c.tag, lost);
  const now = Date.now(), t0 = now - 10 * 60000, seen = pts.filter((p) => p.t >= t0);
  let spark: ReactNode = <svg viewBox="0 0 100 20" preserveAspectRatio="none" aria-hidden="true"></svg>;
  if (seen.length >= 2) {
    const [lo, hi] = range(seen.map((p) => p.v).concat(c.limit ? [c.limit.limit] : []));
    const Y = (val: number) => (17.5 - ((val - lo) / (hi - lo)) * 15).toFixed(1);
    const d = seen.map((p, i) => `${i ? "L" : "M"}${(((p.t - t0) / (now - t0)) * 100).toFixed(1)} ${Y(p.v)}`).join("");
    spark = (
      <svg viewBox="0 0 100 20" preserveAspectRatio="none" aria-hidden="true">
        {c.limit ? <path d={`M0 ${Y(c.limit.limit)}H100`} stroke="var(--k3)" strokeWidth="1" strokeDasharray="3 3" vectorEffect="non-scaling-stroke" fill="none" /> : null}
        <path d={d} stroke="var(--k1)" strokeWidth="1.5" strokeLinejoin="round" vectorEffect="non-scaling-stroke" fill="none" />
      </svg>
    );
  }
  return (
    <div className="r" title={c.name}>
      <span>{c.name}</span>{spark}
      <b className={v.grey ? "x" : c.cls}>{withUnit(v.text, c.unit)}</b>
      <small>{c.limit ? `${c.limit.direction === "High" ? "≤" : "≥"} ${amount(c.limit.limit)}` : ""}</small>
    </div>
  );
}

export type Pair = { name: string; value: string; cls?: "" | "w" | "r" | "x" };

/** 现场状态：设了报警限值的读数（最多 3 路，近 10 分钟的小曲线、现在的值、限值）+ 几项「名字 — 值」 */
export function SiteBlock({ curves, pairs, bad, lost }: { curves: Curve[]; pairs: Pair[]; bad: number; lost: boolean }) {
  const h = useHistory(curves.map((c) => c.tag), 10, 60, 10000);
  const rows: Pair[][] = [];
  for (let i = 0; i < pairs.length; i += 2) rows.push(pairs.slice(i, i + 2));
  return (
    <div className="ws f1">
      <Sh title="现场状态" sub={curves.length ? tt("近 10 分钟") : undefined} right={bad ? <span className="wn">{tt(`${bad} 项不正常`)}</span> : <span className="okk"><i></i>{tt("全部正常")}</span>} />
      <div className="sp3">
        {curves.map((c) => <SiteRow key={c.tag} c={c} pts={h[c.tag] ?? []} lost={lost} />)}
        {rows.map((r, i) => (
          <div className="s2" key={i}>
            {r.map((p) => <div key={p.name}><span>{tt(p.name)}</span><b className={p.cls ?? ""}>{p.value}</b></div>)}
          </div>
        ))}
      </div>
    </div>
  );
}

// ---- 中间下面：流程走到哪一步 ----

/** 主线上的步骤，按先后排成一串：循环、连着用的里面的步骤跟在它后面；并行和两头都有的判断只算它自己一步 */
export function mainSteps(flow: FlowDefinition): FlowNode[] {
  const out: FlowNode[] = [];
  const walk = (seq: FlowNode[]) => {
    for (const n of seq) {
      out.push(n);
      if (n.kind === "loop" || n.kind === "hold") walk(n.body);
      else if (n.kind === "if" && !(n.then.length && n.else.length)) walk(n.then.length ? n.then : n.else);
    }
  };
  walk(flow.nodes);
  return out;
}

const cut = (s: string, room: number) => {
  let w = 0;
  for (let i = 0; i < s.length; i++) {
    w += s.charCodeAt(i) > 255 ? 12 : 6.6;
    if (w > room) return s.slice(0, Math.max(1, i - 1)) + "…";
  }
  return s;
};

export function StepLine({ steps, ctx }: { steps: FlowNode[]; ctx: StepCtx }) {
  return (
    <Fit className="tl" draw={(W) => {
      const n = steps.length;
      if (!n) return <text x={W / 2} y={34} textAnchor="middle" className="f">{tt("这个流程里还没有步骤")}</text>;
      const l = 30, r = W - 30, y = 20, X = (i: number) => (n === 1 ? (l + r) / 2 : l + ((r - l) * i) / (n - 1));
      const looks: Look[] = steps.map((s) => stepLook(s.nodeId, ctx));
      const isNow = (k: Look) => k === "running" || k === "paused" || k === "retrying";
      const at = looks.findIndex(isNow);
      const reached = at >= 0 ? at : looks.reduce((m, k, i) => (k === "done" || k === "failed" || k === "cancelled" ? i : m), -1);
      const gap = n > 1 ? (r - l) / (n - 1) : r - l;
      const all = gap >= 60;
      const color = (k: Look) => (k === "running" ? "var(--green)" : k === "paused" || k === "retrying" ? "var(--amber)" : k === "failed" ? "var(--red)" : "var(--ind)");
      return (
        <>
          <path d={`M${X(0)} ${y}H${X(n - 1)}`} stroke="var(--track)" strokeWidth="3" strokeLinecap="round" />
          {reached > 0 ? <path d={`M${X(0)} ${y}H${X(reached)}`} stroke="var(--ind)" strokeWidth="3" strokeLinecap="round" /> : null}
          {steps.map((s, i) => {
            const k = looks[i], now = isNow(k), hollow = k === "pending" || k === "earlier" || k === "skipped";
            const show = all || now || i === at - 1 || i === at + 1 || (at < 0 && (i === 0 || i === n - 1 || i === reached));
            const anchor = i === 0 && !all ? "start" : i === n - 1 && !all ? "end" : "middle";
            return (
              <g key={s.nodeId}>
                {k === "running" ? <circle className="halo" cx={X(i)} cy={y} r="11" fill="var(--green)" /> : null}
                <circle cx={X(i)} cy={y} r={now ? 7 : n > 40 ? 3 : 5} fill={hollow ? "var(--panel)" : color(k)} stroke={hollow ? "var(--k4)" : "var(--panel)"} strokeWidth={n > 40 ? 1.2 : 2} />
                {show ? <text x={X(i)} y={48} textAnchor={anchor} className={now ? "b" : hollow ? "f" : ""} style={{ fontSize: 12 }}>{cut(s.displayName, all ? gap - 8 : now ? 220 : 120)}</text> : null}
              </g>
            );
          })}
        </>
      );
    }} />
  );
}
