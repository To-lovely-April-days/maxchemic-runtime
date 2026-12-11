import type { CSSProperties, ReactNode } from "react";
import { css } from "./css";
import { t as tt } from "../i18n";

/**
 * 工程化页头 / 面板里反复用到的几样（画板 Helm-RunEng / Helm-FlowEng / Helm-Samples）：
 * 名字下面写字的圆按钮、「图标 名字 值」的一行、24 高的状态牌。
 */

/** 圆按钮，名字写在下面。tone：primary 实心（一块面板里只放一个）、line 白圆灰圈、danger 白圆红字 */
export function Rnd({
  icon, label, tone = "line", disabled, title, onClick, locked, pressed, style,
}: {
  icon: string; label: string; tone?: "primary" | "line" | "danger"; disabled?: boolean; title?: string; onClick?: () => void;
  /** 没有权限 / 拿不到控制权：图标换成锁 */
  locked?: boolean; pressed?: boolean; style?: CSSProperties;
}) {
  const cls = tone === "primary" ? "round primary" : tone === "danger" ? "round danger" : "round line";
  return (
    <div className={`rnd${tone === "primary" ? " primary" : tone === "danger" ? " danger" : ""}`} title={title} style={{ ...css(`font-size: 11.5px; white-space: nowrap; ${disabled ? "opacity: .45" : ""}`), ...style }}>
      <button type="button" className={cls} disabled={disabled} aria-label={tt(label)} aria-pressed={pressed} onClick={onClick}
        style={pressed ? css("box-shadow: inset 0 0 0 2px var(--text)") : undefined}>
        <span className="ms" aria-hidden="true" style={css("font-size: 20px")}>{locked ? "lock" : icon}</span>
      </button>
      <span>{tt(label)}</span>
    </div>
  );
}

/** 页头里的一行：小图标 · 灰字名字 · 等宽的值 */
export function Meta({ icon, name, children, color, title, onClick }: { icon: string; name: string; children: ReactNode; color?: string; title?: string; onClick?: () => void }) {
  const inner = (
    <>
      <span className="ms" aria-hidden="true" style={css("font-size: 16px; color: var(--slate)")}>{icon}</span>
      <span style={css("color: var(--muted)")}>{tt(name)}</span>
      <b className="mono" style={{ ...css("font-weight: 600; min-width: 0; overflow: hidden; text-overflow: ellipsis"), color }}>{children}</b>
    </>
  );
  const st = css("display: flex; align-items: center; gap: 8px; font-size: 12.5px; white-space: nowrap; min-width: 0; text-align: left");
  return onClick ? <button type="button" onClick={onClick} title={title} style={st}>{inner}</button> : <div title={title} style={st}>{inner}</div>;
}

/** 状态牌：RUN / PAU / ERR / END …（24 高，字距拉开） */
export function Plate({ text, tone, title }: { text: string; tone: "run" | "warn" | "err" | "idle" | "draft"; title?: string }) {
  const c = {
    run: ["#fff", "var(--green)"], warn: ["#fff", "var(--amber)"], err: ["#fff", "var(--red)"], idle: ["var(--text-2)", "var(--track)"], draft: ["var(--amber-deep)", "var(--amber-wash)"],
  }[tone];
  return (
    <span className="mono" title={title} style={css(`height: 22px; padding: 0 8px; border-radius: 6px; background: ${c[1]}; color: ${c[0]}; font-size: 11px; font-weight: 700; display: inline-flex; align-items: center; letter-spacing: 0.06em; flex: none`)}>
      {text}
    </span>
  );
}

/** 两段之间的竖线 */
export function VSep({ h = 36 }: { h?: number }) {
  return <span style={css(`width: 1px; height: ${h}px; background: var(--line); flex: none`)}></span>;
}
