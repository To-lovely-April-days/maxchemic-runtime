import { useLayoutEffect, useRef, useState } from "react";
import type { NodeRecordDto, TagHistoryDto, PauseSpanDto } from "../../api/types";
import { clock, num } from "../../app/format";
import { t as tt } from "../../i18n";
import { topLevel } from "./model";

/** 曲线 8 色（tokens.md，和运行页一样） */
export const COLORS = ["#3B33A6", "#1AA3C8", "#E07A1F", "#C8262B", "#087A45", "#8E3BB0", "#B7791F", "#4B5160"];

/**
 * 历史实验的曲线（画板 Helm-History「概要」里那条）：上面一条是顶层每一步的时间段，下面是读数，横轴是这次运行的开始到结束。
 * 宽度跟着容器走。同一张图里的读数要同一个单位（不同单位分开画，见 Curves）。
 */
export function Chart({ series, nodes, from, to, height = 110, bands = true, colors, mono, width, pauses }: {
  series: TagHistoryDto[]; nodes: NodeRecordDto[]; from: number; to: number; height?: number; bands?: boolean; colors?: string[]; mono?: boolean;
  /** 停过的几段：画一块淡琥珀色的底，上面写「暂停」 */
  pauses?: PauseSpanDto[] | null;
  /** 给了就固定宽（打印用：打印前页面是藏着的，量不到宽度） */
  width?: number;
}) {
  const box = useRef<HTMLDivElement>(null);
  const [measured, setW] = useState(1040);
  const W = width ?? measured;
  useLayoutEffect(() => {
    const el = box.current;
    if (!el || width) return;
    const ro = new ResizeObserver(() => setW(Math.max(240, Math.floor(el.clientWidth))));
    ro.observe(el);
    return () => ro.disconnect();
  }, [width]);

  const H = height;
  const top = bands ? 26 : 6;
  const L = 8, R = W - 8, B = H - 16;
  const span = Math.max(1000, to - from);
  const x = (t: number) => L + ((t - from) / span) * (R - L);
  const vals = series.flatMap((s) => s.points.map((p) => p.v).filter((v): v is number => v != null));
  let lo = vals.length ? Math.min(...vals) : 0;
  let hi = vals.length ? Math.max(...vals) : 1;
  if (hi - lo < 1e-9) { lo -= 1; hi += 1; }
  const pad = (hi - lo) * 0.08;
  lo -= pad; hi += pad;
  const y = (v: number) => B - ((v - lo) / (hi - lo)) * (B - top - 4);

  const phases = bands ? topLevel(nodes).map((n) => ({ n, a: x(new Date(n.startedAt).getTime()), b: x(new Date(n.endedAt!).getTime()) })).filter((p) => p.b - p.a >= 2) : [];
  const mid = from + span / 2;
  const stops = (pauses ?? []).map((p) => {
    const a = Math.max(L, x(new Date(p.from).getTime()));
    const b = Math.min(R, x(p.to ? new Date(p.to).getTime() : to));
    return { p, a, b };
  }).filter((s) => s.b - s.a >= 1);

  return (
    <div ref={box} style={{ width: "100%" }}>
      <svg width={W} height={H} aria-hidden="true" style={{ display: "block" }}>
        {phases.map(({ n, a, b }) => {
          const w = b - a - 2;
          const label = w > 40 ? n.displayName : "";
          return (
            <g key={n.seq}>
              <rect x={a} y={2} width={w} height={18} rx={5} fill="#E8EAEE" />
              {label ? <text x={a + w / 2} y={15} textAnchor="middle" fontSize="10.5" fill="#4B5160">{fit(label, w)}</text> : null}
            </g>
          );
        })}
        {stops.map(({ p, a, b }, i) => (
          <g key={"p" + i}>
            <rect x={a} y={top} width={Math.max(1.5, b - a)} height={B - top} fill="#FAEEDA" opacity={0.75}>
              <title>{tt(`暂停 ${clock(p.from, true)} – ${p.to ? clock(p.to, true) : "没接着跑"}${p.manual ? ` · ${p.by ?? ""}` : " · 出错自动停下"}${p.reason ? ` · ${p.reason}` : ""}`)}</title>
            </rect>
            {b - a > 28 ? <text x={(a + b) / 2} y={top + 11} textAnchor="middle" fontSize="10" fill="#BA7517" fontWeight="600">{tt("暂停")}</text> : null}
          </g>
        ))}
        <line x1={L} y1={B} x2={R} y2={B} stroke="#E2E4E9" />
        <text x={L} y={top + 8} fontSize="10" fill="#9AA1AC" fontFamily="JetBrains Mono, monospace">{num(hi - pad)}</text>
        <text x={L} y={B - 3} fontSize="10" fill="#9AA1AC" fontFamily="JetBrains Mono, monospace">{num(lo + pad)}</text>
        {series.map((s, i) => {
          const pts = s.points.filter((p) => p.v != null).map((p) => `${x(new Date(p.t).getTime()).toFixed(1)},${y(p.v!).toFixed(1)}`).join(" ");
          return <polyline key={s.tag} points={pts} fill="none" stroke={mono && series.length === 1 ? "#16181D" : (colors ?? COLORS)[i % COLORS.length]} strokeWidth="1.8" />;
        })}
        {vals.length === 0 ? <text x={(L + R) / 2} y={(top + B) / 2} textAnchor="middle" fontSize="12" fill="#9AA1AC">{tt("这次运行没有记下这路读数")}</text> : null}
        <text x={L} y={H - 2} textAnchor="start" fontSize="10" fill="#9AA1AC" fontFamily="JetBrains Mono, monospace">{clock(new Date(from).toISOString())}</text>
        <text x={(L + R) / 2} y={H - 2} textAnchor="middle" fontSize="10" fill="#9AA1AC" fontFamily="JetBrains Mono, monospace">{clock(new Date(mid).toISOString())}</text>
        <text x={R} y={H - 2} textAnchor="end" fontSize="10" fill="#9AA1AC" fontFamily="JetBrains Mono, monospace">{clock(new Date(to).toISOString())}</text>
      </svg>
    </div>
  );
}

/** 阶段带里的字放不下就截断 */
function fit(text: string, width: number): string {
  const max = Math.max(1, Math.floor(width / 11));
  return text.length <= max ? text : text.slice(0, Math.max(1, max - 1)) + "…";
}
