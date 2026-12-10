import type { AlarmRuleDto, ExperimentDetailDto, NodeRecordDto, TagHistoryDto } from "../../api/types";
import { ENDED } from "../history/model";
import type { Band } from "./Plot";

/**
 * 数据页共用：字段有哪些、阶段带怎么切、两次运行怎么按阶段对齐。
 * 字段的写法和 Runtime 一样：设备读数 "{设备ID}.{参数名}"，流程变量 "var:{变量名}"。
 */

/** 线的颜色（画板 Helm-Data 用的这一组） */
export const LINE_COLORS = ["#16181D", "#1AA3C8", "#6E5BD0", "#E07A1F", "#3F6FB5", "#1D9E75", "#C8262B", "#B7791F", "#8E3BB0", "#4B5160"];

export const VAR = "var:";

/**
 * 读数两笔之间隔了这么久就当作断了（不连线、鼠标处不给值）：运行期间每路最多 5 s 记一笔，
 * 断了、过期的读数不记，所以隔得久就是那段时间没有数，不能用直线连起来冒充。
 */
export const GAP_MS = 15_000;

export type Field = {
  key: string;
  /** 设备读数是设备 ID；流程变量是 null */
  deviceId: string | null;
  deviceName: string;
  name: string;
  unit: string;
  /** 记了几笔 */
  points: number;
};

export function fieldsOf(d: ExperimentDetailDto): Field[] {
  const out: Field[] = d.series.map((s) => ({ key: s.tag, deviceId: s.deviceId, deviceName: s.deviceName ?? s.deviceId, name: s.name, unit: s.unit ?? "", points: s.points }));
  const vars = new Map<string, number>();
  for (const v of d.variables) if (numeric(v.value) != null) vars.set(v.name, (vars.get(v.name) ?? 0) + 1);
  for (const [name, n] of vars) out.push({ key: VAR + name, deviceId: null, deviceName: "流程变量", name, unit: "", points: n });
  return out;
}

/** 变量的值能不能当数画：数字、真假（真 = 1） */
export function numeric(v: string | null): number | null {
  if (v == null || v.trim() === "") return null;
  const n = Number(v);
  if (Number.isFinite(n)) return n;
  const l = v.toLowerCase();
  return l === "true" ? 1 : l === "false" ? 0 : null;
}

/** 一个字段在这次运行里的点（时刻，毫秒）。读数从取回来的 series 里拿，变量从运行记录里拿。 */
export function pointsOf(key: string, d: ExperimentDetailDto, series: Record<string, TagHistoryDto>): [number, number][] {
  if (key.startsWith(VAR)) {
    const name = key.slice(VAR.length);
    const out: [number, number][] = [];
    for (const v of d.variables) {
      if (v.name !== name) continue;
      const n = numeric(v.value);
      if (n != null) out.push([new Date(v.at).getTime(), n]);
    }
    return out;
  }
  const out: [number, number][] = [];
  for (const p of series[key]?.points ?? []) {
    const t = new Date(p.t).getTime();
    // 中间断了：插一个 NaN，画线和取值都在这里断开
    if (out.length && t - out[out.length - 1][0] > GAP_MS) out.push([t - 1, NaN]);
    out.push([t, p.v ?? NaN]);
  }
  return out;
}

/** 字段给人看的名字：「T1 温度」，同名的在别处再带设备名 */
export function shortName(f: Field): string {
  return f.name;
}

export function longName(f: Field): string {
  return f.deviceId ? `${f.deviceName} ${f.name}` : `变量 ${f.name}`;
}

/** 报警规则里的上下限 → 「T1 上限 80」 */
export function limitsOf(rules: AlarmRuleDto[], f: Field, ended = false): { v: number; label: string }[] {
  // 规则只有现在的一份：看以前的运行时写明是「现在的」，那次运行时的限值可能不一样
  return rules
    .filter((r) => r.enabled && r.tag === f.key)
    .map((r) => ({ v: r.limit, label: `${f.name} ${ended ? "现在的" : ""}${r.direction === "High" ? "上限" : "下限"} ${r.limit}` }));
}

export type Segment = Band & { key: string };

/**
 * 阶段带：顶层每一步一段；循环那一步按第几遍再切开（「第 1 遍」「第 2 遍」）。
 * 重试的同一步合成一段。还在做的，到「现在」为止。
 */
export function segmentsOf(d: ExperimentDetailDto, now: number): Segment[] {
  const live = !ENDED.includes(d.experiment.state);
  const end = (n: NodeRecordDto) => (n.endedAt ? new Date(n.endedAt).getTime() : live && n.status === "Running" ? now : new Date(n.startedAt).getTime());
  const byPath = new Map<string, NodeRecordDto[]>();
  for (const n of d.nodes) if (!n.path.includes("/")) byPath.set(n.path, [...(byPath.get(n.path) ?? []), n]);
  const out: Segment[] = [];
  for (const [path, recs] of byPath) {
    const first = recs[0];
    const a = Math.min(...recs.map((r) => new Date(r.startedAt).getTime()));
    const b = Math.max(...recs.map(end));
    if (first.nodeType === "loop") {
      // 循环里的子步骤路径是 "{path}/i{第几遍}/…"
      const iters = new Map<number, [number, number]>();
      for (const n of d.nodes) {
        const m = n.path.match(new RegExp(`^${path.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}/i(\\d+)(/|$)`));
        if (!m) continue;
        const k = Number(m[1]);
        const s = new Date(n.startedAt).getTime(), e = end(n);
        const cur = iters.get(k);
        iters.set(k, cur ? [Math.min(cur[0], s), Math.max(cur[1], e)] : [s, e]);
      }
      if (iters.size) {
        for (const [k, [s, e]] of [...iters].sort((x, y) => x[0] - y[0])) out.push({ key: `${first.nodeId}#${k}`, a: s, b: e, label: `第 ${k + 1} 遍` });
        continue;
      }
    }
    out.push({ key: first.nodeId, a, b: Math.max(a, b), label: first.displayName });
  }
  return out.sort((x, y) => x.a - y.a);
}

/** 某一刻在哪一段（段之间的空隙算前一段） */
export function segmentAt(segs: Segment[], t: number): Segment | null {
  let hit: Segment | null = null;
  for (const s of segs) if (s.a <= t) hit = s; else break;
  return hit;
}

/**
 * 按阶段对齐：把 run 的时间换算到参照（A）的「开始后过了多久」。
 * 两次按顺序配对同一步（同一个节点、同一遍）；配上的段里按比例伸缩，配不上的地方原样往后接。
 * 返回 null 表示一段都配不上（比如两个不同的流程），这时只能按开始算。
 */
export function alignTo(ref: Segment[], refStart: number, segs: Segment[]): ((t: number) => number) | null {
  const pairs: { s: Segment; r: Segment }[] = [];
  let j = 0;
  for (const s of segs) {
    const k = ref.findIndex((r, i) => i >= j && r.key === s.key);
    if (k < 0) continue;
    pairs.push({ s, r: ref[k] });
    j = k + 1;
  }
  if (!pairs.length) return null;
  return (t: number) => {
    // 在哪一对里
    for (const { s, r } of pairs) {
      if (t >= s.a && t <= s.b) {
        const f = s.b > s.a ? (t - s.a) / (s.b - s.a) : 0;
        return r.a - refStart + f * (r.b - r.a);
      }
    }
    // 不在任何一对里：接在前面最近一对的后面（或者第一对的前面），但不越过下一对的开头，免得线往回走
    let prev: { s: Segment; r: Segment } | null = null;
    let next: { s: Segment; r: Segment } | null = null;
    for (const p of pairs) { if (p.s.b <= t) prev = p; else if (!next && p.s.a > t) next = p; }
    if (prev) {
      const x = prev.r.b - refStart + (t - prev.s.b);
      return next ? Math.min(x, next.r.a - refStart) : x;
    }
    const p0 = pairs[0];
    return p0.r.a - refStart - (p0.s.a - t);
  };
}

/** 参数覆盖的键 "节点ID.参数名" → 「步骤名 · 参数名」 */
export function paramLabel(key: string, nodes: NodeRecordDto[]): string {
  const i = key.lastIndexOf(".");
  if (i <= 0) return key;
  const id = key.slice(0, i);
  const step = nodes.find((n) => n.nodeId === id)?.displayName;
  return step ? `${step} · ${key.slice(i + 1)}` : key.slice(i + 1);
}

/** 流程版本里 "+" 后面是部署时加的，同一版存档部署两次也算同一版 */
export function baseVersion(v: string | null | undefined): string {
  return (v ?? "").split("+")[0];
}
