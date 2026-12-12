/**
 * 控制回路现在的样子（实时）。Runtime 的 ControlLoopService 每调一次把这几个数写进 Tag：
 * loop.<回路ID>.state（running 在调 / holding 流程暂停着、保持输出 / stopped 停了 / faulted 自己出问题停了）、
 * .target 目标、.measured 实际、.output 输出。这里订阅这几个 Tag；单位用测的那个读数的 Tag 自己带的。
 * 回路从来没开始过的时候这些 Tag 不存在，返回里就没有它。
 */
import { useMemo } from "react";
import { useLive, useTagSubscription } from "../api/live";

export type LoopLive = { state: string; target: number | null; measured: number | null; output: number | null; unit: string };

function num(v: unknown): number | null {
  const x = typeof v === "number" ? v : typeof v === "string" && v.trim() !== "" ? Number(v) : NaN;
  return Number.isFinite(x) ? x : null;
}

export function useLoopLive(loops: { id: string; measureTag: string }[], on = true): Record<string, LoopLive> {
  const names = useMemo(
    () => (on ? loops.flatMap((l) => [`loop.${l.id}.state`, `loop.${l.id}.target`, `loop.${l.id}.measured`, `loop.${l.id}.output`, ...(l.measureTag ? [l.measureTag] : [])]) : []),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [on, loops.map((l) => l.id + "|" + l.measureTag).join(",")],
  );
  useTagSubscription([], names);
  const tags = useLive((s) => s.tags);
  const out: Record<string, LoopLive> = {};
  if (!on) return out;
  for (const l of loops) {
    const state = tags[`loop.${l.id}.state`]?.value;
    if (typeof state !== "string") continue;
    out[l.id] = {
      state, target: num(tags[`loop.${l.id}.target`]?.value), measured: num(tags[`loop.${l.id}.measured`]?.value),
      output: num(tags[`loop.${l.id}.output`]?.value), unit: tags[l.measureTag]?.unit ?? "",
    };
  }
  return out;
}

/** 在调、暂停着保持输出、出问题停了：这几种要在界面上显示；正常停了的不显示。 */
export function loopShown(l: LoopLive | undefined): l is LoopLive {
  return !!l && (l.state === "running" || l.state === "holding" || l.state === "faulted");
}

export const LOOP_STATE: Record<string, { word: string; color: string }> = {
  running: { word: "在调", color: "var(--green)" },
  holding: { word: "流程暂停着 · 保持输出", color: "var(--amber)" },
  faulted: { word: "出问题停了", color: "var(--red)" },
  stopped: { word: "停了", color: "var(--faint)" },
};

/** 读数显示几位：小于 10 的两位小数，小于 1000 的一位，再大不带小数。 */
export function loopNum(v: number | null): string {
  if (v == null) return "—";
  const a = Math.abs(v);
  return a < 10 ? v.toFixed(2) : a < 1000 ? v.toFixed(1) : v.toFixed(0);
}
