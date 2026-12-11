import type { Canvas, Raw } from "./archive";

/**
 * 工艺区：把工艺画布分成几行几列，每一块起个名字（进料、反应、后处理…），用虚线分开。
 * 只是画出来给人看的，不影响设备和流程；设备的中心落在哪一块就算哪一块的。
 *
 * 存在存档的 CanvasDesign.ProcessZones 里（这个仓库新加的字段；2026-12-11 用户定：不沿用旧程序的 RegionLayout，旧程序会忽略这个字段）：
 *   Xs：竖线的位置（画布坐标），列数 + 1 个（含最左、最右）；Ys：横线的位置，行数 + 1 个；Names：每一块的名字，先行后列。
 * 最左、最右、最上、最下那四条不画，边上的块一直延伸到画布边。
 */
export type Zones = { xs: number[]; ys: number[]; names: string[] };

export const MAX_ROWS = 3;
export const MAX_COLS = 4;
/** 相邻两条线最近多近 */
const MIN_GAP = 60;

/** 旧程序里的五种区域，当成常用的名字给人挑（也可以自己写别的） */
export const ZONE_PRESETS = ["进料", "预热 / 预冷", "反应", "淬灭", "后处理"];

export function zoneRows(z: Zones): number { return z.ys.length - 1; }
export function zoneCols(z: Zones): number { return z.xs.length - 1; }

export function readZones(c: Canvas): Zones | null {
  const raw = c.rest.ProcessZones as Raw | undefined;
  if (!raw || typeof raw !== "object") return null;
  const nums = (v: unknown) => (Array.isArray(v) ? v.map(Number).filter((x) => Number.isFinite(x)) : []);
  const xs = nums(raw.Xs), ys = nums(raw.Ys);
  if (xs.length < 2 || ys.length < 2 || xs.length - 1 > MAX_COLS || ys.length - 1 > MAX_ROWS) return null;
  if (xs.some((x, i) => i > 0 && x <= xs[i - 1]) || ys.some((y, i) => i > 0 && y <= ys[i - 1])) return null;
  const count = (xs.length - 1) * (ys.length - 1);
  const names = Array.from({ length: count }, (_, i) => (Array.isArray(raw.Names) && typeof raw.Names[i] === "string" ? (raw.Names[i] as string) : ""));
  return { xs, ys, names };
}

export function setZones(c: Canvas, z: Zones | null): Canvas {
  const rest = { ...c.rest };
  if (z && (zoneRows(z) > 1 || zoneCols(z) > 1 || z.names.some((n) => n.trim()))) {
    rest.ProcessZones = { Xs: z.xs.map(Math.round), Ys: z.ys.map(Math.round), Names: z.names.map((n) => n.trim().slice(0, 20)) };
  } else delete rest.ProcessZones;
  return { ...c, rest };
}

function split(from: number, to: number, n: number): number[] {
  return Array.from({ length: n + 1 }, (_, i) => Math.round(from + ((to - from) * i) / n));
}

/** 在一块范围里等分成 rows × cols。names 按位置带过来（原来第几行第几列的名字还在那儿）。 */
export function makeZones(area: { x0: number; y0: number; w: number; h: number }, rows: number, cols: number, old?: Zones | null, names?: string[]): Zones {
  rows = Math.min(MAX_ROWS, Math.max(1, Math.round(rows)));
  cols = Math.min(MAX_COLS, Math.max(1, Math.round(cols)));
  const w = Math.max(area.w, cols * MIN_GAP * 2), h = Math.max(area.h, rows * MIN_GAP * 2);
  const out: string[] = [];
  for (let r = 0; r < rows; r++) for (let c = 0; c < cols; c++) {
    const given = names?.[r * cols + c];
    out.push(given ?? (old && r < zoneRows(old) && c < zoneCols(old) ? old.names[r * zoneCols(old) + c] : ""));
  }
  return { xs: split(area.x0, area.x0 + w, cols), ys: split(area.y0, area.y0 + h, rows), names: out };
}

/** 改成几行几列：外面那一圈不动，里面重新等分。 */
export function resizeZones(z: Zones, rows: number, cols: number): Zones {
  return makeZones({ x0: z.xs[0], y0: z.ys[0], w: z.xs[z.xs.length - 1] - z.xs[0], h: z.ys[z.ys.length - 1] - z.ys[0] }, rows, cols, z);
}

/** 拖一条里面的线（index 从 1 数到 行 / 列数 − 1），夹在两边的线之间。 */
export function moveLine(z: Zones, axis: "x" | "y", index: number, value: number): Zones {
  const list = axis === "x" ? [...z.xs] : [...z.ys];
  if (index <= 0 || index >= list.length - 1) return z;
  list[index] = Math.round(Math.min(list[index + 1] - MIN_GAP, Math.max(list[index - 1] + MIN_GAP, value)));
  return axis === "x" ? { ...z, xs: list } : { ...z, ys: list };
}

/** 一个点在第几块（先行后列，从 0 数）。边上的块往外一直延伸。 */
export function zoneAt(z: Zones, x: number, y: number): number {
  const pick = (list: number[], v: number) => {
    let k = 0;
    for (let i = 1; i < list.length - 1; i++) if (v >= list[i]) k = i;
    return k;
  };
  return pick(z.ys, y) * zoneCols(z) + pick(z.xs, x);
}

export function zoneLabel(z: Zones, index: number): string {
  return z.names[index]?.trim() || `第 ${index + 1} 块`;
}
