import type { ReactNode } from "react";
import { css } from "../../design/css";
import { t as tt } from "../../i18n";

/** 设置页共用的几样（画板 Helm-Set*）：一节的标题、一行「名字 + 说明 | 控件」、分段选择、灰着的说明。 */

export function Section({ title, note, children }: { title: string; note?: ReactNode; children?: ReactNode }) {
  return (
    <>
      <div style={css("display: flex; align-items: baseline; gap: 10px; margin: 22px 0 8px")}>
        <span style={css("font-size: 14px; font-weight: 600")}>{tt(title)}</span>
        {note ? <span className="muted" style={css("font-size: 12px")}>{note}</span> : null}
      </div>
      {children}
    </>
  );
}

export function Row({ name, sub, children }: { name: string; sub?: ReactNode; children: ReactNode }) {
  return (
    <div style={css("display: grid; grid-template-columns: 260px 1fr; gap: 20px; align-items: center; padding: 7px 0; border-bottom: 1px solid var(--line-soft)")}>
      <div>
        <div style={css("font-size: 13px")}>{tt(name)}</div>
        {sub ? <div style={css("font-size: 11.5px; color: var(--muted)")}>{sub}</div> : null}
      </div>
      <div style={css("min-width: 0")}>{children}</div>
    </div>
  );
}

export type SegOption<T extends string | number> = { id: T; label: string; disabled?: boolean; why?: string };

/** 分段选择：选中的是黑底白字；灰着的鼠标放上去写为什么 */
export function Seg<T extends string | number>({ value, options, onPick, width, locked }: {
  value: T; options: SegOption<T>[]; onPick: (v: T) => void; width: number; locked?: string | null;
}) {
  return (
    <div style={{ maxWidth: width }} title={locked ? tt(locked) : undefined}>
      <div className="seg" style={css("display: flex; font-size: 12px")}>
        {options.map((o) => {
          const on = o.id === value;
          const off = !!o.disabled || (!!locked && !on);
          return (
            <button key={String(o.id)} type="button" className={on ? "on" : ""} disabled={off || on} title={o.why ? tt(o.why) : undefined}
              aria-pressed={on} onClick={() => onPick(o.id)}
              style={{ ...css("flex: 1"), ...(on ? css("background: var(--text); color: #fff; box-shadow: none; opacity: 1; cursor: default") : off ? css("opacity: .45") : {}) }}>
              {tt(o.label)}
            </button>
          );
        })}
      </div>
    </div>
  );
}

/** 只显示的一格（像输入框，但不能改） */
export function Box({ children, width = 300, muted }: { children: ReactNode; width?: number; muted?: boolean }) {
  return (
    <span style={{ ...css("display: flex; align-items: center; height: 38px; padding: 0 12px; border-radius: 10px; box-shadow: inset 0 0 0 1px var(--edge); font-size: 13px"), width, color: muted ? "var(--muted)" : "var(--text)" }}>
      {children}
    </span>
  );
}

/** 「还没做」的一行小字 */
export function NotYet({ children }: { children: ReactNode }) {
  return <span style={css("font-size: 11.5px; color: var(--faint)")}>{children}</span>;
}

export function Banner({ icon = "info", children }: { icon?: string; children: ReactNode }) {
  return (
    <div style={css("display: flex; gap: 10px; align-items: flex-start; margin-top: 18px; padding: 12px 14px; border-radius: 12px; background: var(--well); font-size: 12.5px; color: var(--text-2); line-height: 1.6")}>
      <span className="ms line" aria-hidden="true" style={css("font-size: 18px; color: var(--muted); margin-top: 1px")}>{icon}</span>
      <div>{children}</div>
    </div>
  );
}

export function bytes(n: number | null | undefined): string {
  if (n == null) return "—";
  if (n < 1024) return `${n} B`;
  const units = ["KB", "MB", "GB", "TB"];
  let v = n / 1024, i = 0;
  while (v >= 1024 && i < units.length - 1) { v /= 1024; i++; }
  return `${v >= 100 ? v.toFixed(0) : v >= 10 ? v.toFixed(1) : v.toFixed(2)} ${units[i]}`;
}

/** 只有管理员能看的分页（里面有数据目录、插件目录、系统版本） */
export function AdminOnly({ why }: { why: string }) {
  return (
    <div style={css("display: flex; flex-direction: column; align-items: center; justify-content: center; gap: 8px; padding: 80px 0; color: var(--muted); text-align: center")}>
      <span className="ms line" aria-hidden="true" style={css("font-size: 32px; color: var(--faint)")}>{"lock"}</span>
      <div style={css("font-size: 14px; color: var(--text-2)")}>{tt("只有管理员能看这一页")}</div>
      <div style={css("font-size: 12px")}>{tt(`${why}：这里有数据目录、插件目录、系统版本这些`)}</div>
    </div>
  );
}
