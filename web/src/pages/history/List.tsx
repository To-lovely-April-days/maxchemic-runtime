import { useEffect, useRef, useState, type ReactNode } from "react";
import type { ExperimentDto, ExperimentFacetsDto } from "../../api/types";
import { clock } from "../../app/format";
import { css } from "../../design/css";
import { t as tt } from "../../i18n";
import { dayKey, dayLabel, runDuration, stateLook, ENDED } from "./model";

/** 左边：搜索、筛选（时间 / 流程 / 结果 / 人）、按天排的每一次运行（画板 Helm-History）。 */

export type RangeId = "today" | "7d" | "30d" | "month" | "lastMonth" | "all" | "custom";
export type Range = { id: RangeId; from?: Date; to?: Date };
export const RANGE_NAMES: Record<RangeId, string> = {
  today: "今天", "7d": "最近 7 天", "30d": "最近 30 天", month: "这个月", lastMonth: "上个月", all: "全部", custom: "这段时间",
};

const startOfDay = (d: Date) => new Date(d.getFullYear(), d.getMonth(), d.getDate());
const addDays = (d: Date, n: number) => new Date(d.getFullYear(), d.getMonth(), d.getDate() + n);

/** 时间范围 → [from, to)（本地时间按天） */
export function rangeBounds(r: Range): { from?: Date; to?: Date } {
  const today = startOfDay(new Date());
  switch (r.id) {
    case "today": return { from: today };
    case "7d": return { from: addDays(today, -6) };
    case "30d": return { from: addDays(today, -29) };
    case "month": return { from: new Date(today.getFullYear(), today.getMonth(), 1) };
    case "lastMonth": return { from: new Date(today.getFullYear(), today.getMonth() - 1, 1), to: new Date(today.getFullYear(), today.getMonth(), 1) };
    case "custom": return { from: r.from, to: r.to ? addDays(r.to, 1) : undefined };
    default: return {};
  }
}

export function rangeText(r: Range): string {
  if (r.id !== "custom" || !r.from) return RANGE_NAMES[r.id];
  const md = (d: Date) => `${d.getMonth() + 1}月${d.getDate()}日`;
  return r.to && r.to.getTime() !== r.from.getTime() ? `${md(r.from)} – ${md(r.to)}` : md(r.from);
}

export const STATES: { id: string; label: string }[] = [
  { id: "", label: "所有结果" },
  { id: "Completed", label: "做完了" },
  { id: "Stopped", label: "手动停了" },
  { id: "Error", label: "出错停了" },
  { id: "Running", label: "在跑" },
];

/** 筛选用的下拉（画板上是「最近 7 天 ▾」那种字 + 小三角，点开是系统下拉） */
export function Drop({ value, options, onPick, label }: { value: string; options: { id: string; label: string }[]; onPick: (v: string) => void; label: string }) {
  const cur = options.find((o) => o.id === value);
  const on = value !== "";
  return (
    <label style={css(on ? "position: relative; display: inline-flex; align-items: center; gap: 2px; color: var(--text); font-weight: 600; cursor: pointer; white-space: nowrap; max-width: 140px" : "position: relative; display: inline-flex; align-items: center; gap: 2px; color: var(--muted); font-weight: 400; cursor: pointer; white-space: nowrap; max-width: 140px")}>
      <span style={css("overflow: hidden; text-overflow: ellipsis")}>{tt(cur?.label ?? value)}</span>
      <span className="ms" aria-hidden="true" style={css("font-size: 18px; color: var(--muted);")}>{"arrow_drop_down"}</span>
      <select value={value} aria-label={tt(label)} onChange={(e) => onPick(e.target.value)} style={css("position: absolute; inset: 0; opacity: 0; cursor: pointer; font: inherit")}>
        {options.map((o) => <option key={o.id} value={o.id}>{tt(o.label)}</option>)}
      </select>
    </label>
  );
}

export function Filters({ range, onRange, flow, onFlow, state, onState, who, onWho, facets, count }: {
  range: Range; onRange: (r: Range) => void; flow: string; onFlow: (v: string) => void; state: string; onState: (v: string) => void;
  who: string; onWho: (v: string) => void; facets: ExperimentFacetsDto | null; count: ReactNode;
}) {
  const [open, setOpen] = useState(false);
  return (
    <div style={css("position: relative; display: flex; align-items: center; gap: 18px; padding: 2px 4px 6px; font-size: 12.5px; border-bottom: 1px solid var(--line-soft)")}>
      <button type="button" aria-expanded={open} onClick={() => setOpen((o) => !o)}
        style={css("display: inline-flex; align-items: center; gap: 2px; color: var(--text); font-weight: 600")}>
        {tt(rangeText(range))}
        <span className="ms" aria-hidden="true" style={css("font-size: 18px; color: var(--muted);")}>{"arrow_drop_down"}</span>
      </button>
      <Drop value={flow} label="按流程筛" onPick={onFlow}
        options={[{ id: "", label: "所有流程" }, ...(facets?.flows ?? []).map((f) => ({ id: f, label: f }))]} />
      <Drop value={state} label="按结果筛" onPick={onState} options={STATES} />
      <Drop value={who} label="按谁开始的筛" onPick={onWho}
        options={[{ id: "", label: "所有人" }, ...(facets?.people ?? []).map((f) => ({ id: f, label: f }))]} />
      <span style={css("flex: 1")}></span>
      <span style={css("font-size: 11.5px; color: var(--faint); white-space: nowrap")}>{count}</span>
      {open ? <RangePicker value={range} onClose={() => setOpen(false)} onPick={(r) => { onRange(r); setOpen(false); }} /> : null}
    </div>
  );
}

/** 时间范围弹出框（画板上那块：左边常用的几种，右边日历点两天选一段） */
function RangePicker({ value, onPick, onClose }: { value: Range; onPick: (r: Range) => void; onClose: () => void }) {
  const ref = useRef<HTMLDivElement>(null);
  const today = startOfDay(new Date());
  const b = rangeBounds(value);
  const [month, setMonth] = useState(() => { const d = b.from ?? today; return new Date(d.getFullYear(), d.getMonth(), 1); });
  const [a, setA] = useState<Date | null>(value.id === "custom" ? value.from ?? null : b.from ?? null);
  const [z, setZ] = useState<Date | null>(value.id === "custom" ? value.to ?? value.from ?? null : b.to ? addDays(b.to, -1) : b.from ? today : null);

  useEffect(() => {
    const down = (e: MouseEvent) => { if (ref.current && !ref.current.contains(e.target as Node)) onClose(); };
    const key = (e: KeyboardEvent) => { if (e.key === "Escape") onClose(); };
    setTimeout(() => window.addEventListener("mousedown", down), 0);
    window.addEventListener("keydown", key);
    return () => { window.removeEventListener("mousedown", down); window.removeEventListener("keydown", key); };
  }, [onClose]);

  const pick = (d: Date) => {
    if (!a || z) { setA(d); setZ(null); return; }
    if (d < a) { setZ(a); setA(d); } else setZ(d);
  };
  const first = month;
  const lead = (first.getDay() + 6) % 7;   // 一周从周一开始
  const days = new Date(first.getFullYear(), first.getMonth() + 1, 0).getDate();
  const cells: (Date | null)[] = [...Array(lead).fill(null), ...Array.from({ length: days }, (_, i) => new Date(first.getFullYear(), first.getMonth(), i + 1))];
  const lo = a, hi = z ?? a;
  const p = (n: number) => String(n).padStart(2, "0");
  const md = (d: Date | null) => (d ? `${p(d.getMonth() + 1)}-${p(d.getDate())}` : "—");
  const nextOk = new Date(month.getFullYear(), month.getMonth() + 1, 1) <= today;
  const quick: RangeId[] = ["today", "7d", "30d", "month", "lastMonth", "all"];

  return (
    <div ref={ref} style={css("position: absolute; left: 0; top: 30px; width: 470px; padding: 14px; background: #fff; border-radius: 16px; box-shadow: 0 16px 40px -12px rgba(16,24,40,0.28), 0 0 0 1px rgba(16,24,40,0.06); z-index: 8; display: flex; gap: 14px")}>
      <div style={css("width: 120px; flex: none; display: flex; flex-direction: column; gap: 2px; padding-right: 12px; border-right: 1px solid var(--line-soft)")}>
        {quick.map((id) => (
          <button key={id} type="button" onClick={() => onPick({ id })}
            style={css(value.id === id ? "text-align: left; height: 32px; padding: 0 10px; border-radius: 8px; font-size: 12.5px; background: #F2F3F6; font-weight: 600; color: var(--text);" : "text-align: left; height: 32px; padding: 0 10px; border-radius: 8px; font-size: 12.5px; color: var(--text-2);")}>
            {tt(RANGE_NAMES[id])}
          </button>
        ))}
      </div>
      <div style={css("flex: 1")}>
        <div style={css("display: flex; align-items: center; margin-bottom: 6px")}>
          <button type="button" aria-label={tt("上个月")} onClick={() => setMonth(new Date(month.getFullYear(), month.getMonth() - 1, 1))}
            style={css("width: 28px; height: 28px; display: inline-flex; align-items: center; justify-content: center; color: var(--slate)")}>
            <span className="ms" aria-hidden="true" style={css("font-size: 20px;")}>{"chevron_left"}</span>
          </button>
          <span style={css("flex: 1; text-align: center; font-size: 13px; font-weight: 600")}>{`${month.getFullYear()} 年 ${month.getMonth() + 1} 月`}</span>
          <button type="button" aria-label={tt("下个月")} disabled={!nextOk} onClick={() => setMonth(new Date(month.getFullYear(), month.getMonth() + 1, 1))}
            style={css(nextOk ? "width: 28px; height: 28px; display: inline-flex; align-items: center; justify-content: center; color: var(--slate)" : "width: 28px; height: 28px; display: inline-flex; align-items: center; justify-content: center; color: #C9CDD3")}>
            <span className="ms" aria-hidden="true" style={css("font-size: 20px;")}>{"chevron_right"}</span>
          </button>
        </div>
        <div style={css("display: grid; grid-template-columns: repeat(7, 34px); row-gap: 2px")}>
          {["一", "二", "三", "四", "五", "六", "日"].map((w) => <span key={w} style={css("text-align: center; font-size: 11px; color: var(--faint)")}>{tt(w)}</span>)}
          {cells.map((d, i) => {
            if (!d) return <span key={"e" + i}></span>;
            const future = d > today;
            const end = (lo && d.getTime() === lo.getTime()) || (hi && d.getTime() === hi.getTime());
            const inside = lo && hi && d > lo && d < hi;
            const look = end ? "background: var(--text); color: #fff; font-weight: 600; border-radius: 50%;" : inside ? "background: #F2F3F6;border-radius: 0;" : future ? "color: #C9CDD3;" : "";
            return (
              <button key={i} type="button" disabled={future} onClick={() => pick(d)}
                style={css("height: 32px; display: flex; align-items: center; justify-content: center; font-size: 12.5px; font-family: var(--mono); " + look)}>
                {d.getDate()}
              </button>
            );
          })}
        </div>
        <div style={css("display: flex; align-items: center; gap: 8px; margin-top: 10px; font-size: 12px")}>
          <span className="muted">{tt("从")}</span>
          <span style={css("display: inline-flex; align-items: center; height: 30px; padding: 0 10px; border-radius: 8px; box-shadow: inset 0 0 0 1px var(--edge); font-family: var(--mono); font-weight: 600")}>{lo ? md(lo) + " 00:00" : "—"}</span>
          <span className="muted">{tt("到")}</span>
          <span style={css("display: inline-flex; align-items: center; height: 30px; padding: 0 10px; border-radius: 8px; box-shadow: inset 0 0 0 1px var(--edge); font-family: var(--mono); font-weight: 600")}>
            {hi ? (hi.getTime() === today.getTime() ? md(hi) + " 现在" : md(hi) + " 24:00") : "—"}
          </span>
        </div>
        <div style={css("display: flex; align-items: center; gap: 10px; margin-top: 12px")}>
          <span style={css("font-size: 11.5px; color: var(--faint)")}>{tt("点两天选一段")}</span>
          <span style={css("flex: 1")}></span>
          <button type="button" className="link" style={css("color: var(--text); font-size: 12.5px")} onClick={() => { setA(null); setZ(null); }}>{tt("清除")}</button>
          <button type="button" className="btn primary" style={css("background: var(--text); height: 32px; padding: 0 14px")}
            onClick={() => onPick(lo ? { id: "custom", from: lo, to: hi ?? lo } : { id: "all" })}>{tt("好")}</button>
        </div>
      </div>
    </div>
  );
}

/** 按天分组的列表（时间 · 竖线上的圆点 · 流程名 + 一行说明） */
/** picked 不是 null：在勾选（批量导出），点一行就是勾 / 不勾；没结束的勾不了 */
export function RunList({ items, selected, onSelect, now, picked, onPick }: {
  items: ExperimentDto[]; selected: string | null; onSelect: (id: string) => void; now: number;
  picked?: Set<string> | null; onPick?: (id: string) => void;
}) {
  const rows: ReactNode[] = [];
  let lastDay = "";
  for (const e of items) {
    const k = dayKey(e.startedAt);
    if (k !== lastDay) {
      lastDay = k;
      rows.push(
        <div key={"d" + k} style={css(`display: grid; grid-template-columns: ${picked ? 72 : 50}px 22px minmax(0, 1fr); align-items: center; height: 34px; padding: 0 10px`)}>
          <span></span>
          <span style={css("position: relative; height: 100%; display: flex; justify-content: center")}>
            <span style={css("position: absolute; top: 0; bottom: 0; width: 2px; background: #E2E4E9")}></span>
            <span style={css("position: relative; align-self: center; width: 8px; height: 8px; border-radius: 50%; background: #fff; box-shadow: inset 0 0 0 2px #C9CDD3")}></span>
          </span>
          <span style={css("font-size: 12px; font-weight: 600; color: var(--text-2); padding-left: 8px")}>{tt(dayLabel(e.startedAt))}</span>
        </div>,
      );
    }
    const look = stateLook(e.state);
    const picking = !!picked;
    const canPick = ENDED.includes(e.state);
    const on = picking ? picked!.has(e.runId) : e.runId === selected;
    const bits = [e.simulation ? "模拟" : null, e.recovered ? "续跑过" : null, runDuration(e, now), e.startedBy].filter(Boolean).join(" · ");
    rows.push(
      <button key={e.runId} type="button" onClick={() => (picking ? canPick && onPick?.(e.runId) : onSelect(e.runId))} aria-current={!picking && on ? "true" : undefined}
        aria-pressed={picking ? on : undefined} aria-disabled={picking && !canPick ? true : undefined} title={picking && !canPick ? tt("还没结束，导不了") : undefined}
        style={css(`width: 100%; text-align: left; display: grid; grid-template-columns: ${picking ? 72 : 50}px 22px minmax(0, 1fr) 64px; align-items: stretch; padding: 0 10px; border-radius: 12px; ` + (on ? "background: #F2F3F6;" : ""))}>
        {picking ? (
          <span style={css("padding-top: 12px; display: flex; align-items: flex-start; gap: 4px")}>
            <span className="ms" aria-hidden="true" style={{ ...css("font-size: 18px"), color: on ? "var(--text)" : canPick ? "#BFC4CC" : "#E2E4E9" }}>{on ? "check_box" : "check_box_outline_blank"}</span>
            <span className="mono" style={css("font-size: 11px; color: var(--muted); padding-top: 2px")}>{clock(e.startedAt)}</span>
          </span>
        ) : (
          <span className="mono" style={css("font-size: 12px; color: var(--muted); padding-top: 14px")}>{clock(e.startedAt)}</span>
        )}
        <span style={css("position: relative; display: flex; justify-content: center")}>
          <span style={css("position: absolute; top: 0; bottom: 0; width: 2px; background: #E2E4E9")}></span>
          <span style={css("position: relative; margin-top: 12px")}>
            {look.icon ? (
              <span style={css(`width: 18px; height: 18px; border-radius: 50%; background: ${look.dot}; display: inline-flex; align-items: center; justify-content: center; box-shadow: 0 0 0 3px #fff`)}>
                <span className="ms" aria-hidden="true" style={css("font-size: 12px; color: #fff;")}>{look.icon}</span>
              </span>
            ) : (
              <span className="blink" style={css("display: inline-block; width: 18px; height: 18px; border-radius: 50%; background: #fff; box-shadow: inset 0 0 0 5px #1D9E75, 0 0 0 4px rgba(29,158,117,.18)")}></span>
            )}
          </span>
        </span>
        <div style={css("min-width: 0; padding: 10px 0 12px 8px")}>
          <div style={css("font-size: 13.5px; font-weight: 600; white-space: nowrap; overflow: hidden; text-overflow: ellipsis")}>{e.flowName}</div>
          <div style={css("font-size: 11.5px; color: var(--muted); white-space: nowrap; overflow: hidden; text-overflow: ellipsis")}>
            <span style={css(`color: ${look.color}`)}>{tt(look.text)}</span>
            {bits ? " · " + bits : ""}
          </div>
        </div>
        <div style={css("text-align: right; padding-top: 10px")}>
          {e.results?.length ? (
            <>
              <div className="mono" style={css("font-size: 12px; color: var(--text)")} title={e.results.map((r) => `${r.name} ${r.value}${r.unit ? " " + r.unit : ""}`).join(" · ")}>
                {`${Math.round(e.results[0].value * 100) / 100}${e.results[0].unit ? " " + e.results[0].unit : ""}`}
              </div>
              <div style={css("font-size: 10.5px; color: var(--faint)")}>{e.results[0].name}{e.results.length > 1 ? ` +${e.results.length - 1}` : ""}</div>
            </>
          ) : (
            <>
              <div className="mono" style={css("font-size: 12px; color: var(--muted)")} title={tt("做了几步")}>{e.totalNodes ? `${e.completedNodes}/${e.totalNodes}` : ""}</div>
              <div style={css("font-size: 10.5px; color: var(--faint)")}>{e.totalNodes ? tt("步") : ""}</div>
            </>
          )}
        </div>
      </button>,
    );
  }
  return <>{rows}</>;
}
