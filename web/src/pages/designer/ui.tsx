import type { ReactNode } from "react";
import { css } from "../../design/css";
import { t as tt } from "../../i18n";
import type { Sym } from "./model";

/**
 * 设计器里反复用到的小零件，样式串照画板（Helm-Flow / Helm-GnWait / Helm-LgIf …）原样抄过来，
 * 只是把画板里的静态框换成真的输入框。
 */

export const NOT_YET = "还没做";

/** 画板里没有的：输入框得到焦点时的一圈（和 .pv:focus-within 一样的颜色） */
export function DesignerStyle() {
  return (
    <style>{`
.fd-box:focus-within { box-shadow: inset 0 0 0 1.5px var(--ind), 0 0 0 3px rgba(31,49,87,0.12) !important; }
.fd-box input, .fd-box select { border: 0; outline: none; background: none; font: inherit; color: inherit; min-width: 0; padding: 0; }
.fd-box select { appearance: none; -webkit-appearance: none; cursor: pointer; }
.fd-card:hover .fd-t { text-decoration: underline; text-decoration-color: #C9CDD3; text-underline-offset: 3px; }
.fd-lib:hover:not(:disabled) { background: var(--well); }
.fd-row:hover { background: var(--well); }
.fd-title { border: 0; outline: none; background: none; font: inherit; color: inherit; padding: 0; width: 100%; border-radius: 6px; }
.fd-title:focus { box-shadow: 0 0 0 1.5px var(--ind); }
`}</style>
  );
}

// ---- 符号 ----

// 三类步子三种样子，颜色各管一类（2026-12-12 主色换成藏青以后重新配的：原来逻辑是主色实心、通用是石板灰实心，两个都是一团深色，分不出来）：
//   设备的步  圆的，颜色是主色（2026-12-12 用户定：图标和圆圈用藏青）。按这条指令干什么分三档（规则在 flow/commandIcon.ts）：
//             读 = 白底 + 浅色细圈 + 线条图标；设 = 很浅的主色底 + 实心图标；动作 = 白底 + 主色的圈 + 实心图标
//   逻辑的步  主色（藏青）实心，圆或者菱形，白图标（一个流程里就那么几个，最重，一眼看得到流程怎么走）
//   通用的步  浅灰的圆角方块 + 石板灰图标（等待、记一笔这些，最不起眼）
// 指令库（Library.tsx）和运行页的泳道（run/RunLanes.tsx）自己画符号，用的是同一组颜色。
export const SYM_DEV_RING = "var(--ind-line)";
export const SYM_DEV_ICON = "var(--ind)";
export const SYM_SET_BG = "#E3E8F1";
/** 设备的步那个圆的底和圈（form 没给当「读」） */
export function devCircle(form?: "read" | "set" | "act"): string {
  return form === "set" ? `background: ${SYM_SET_BG}`
    : form === "act" ? "background: #fff; box-shadow: inset 0 0 0 1.5px var(--ind)"
      : `background: #fff; box-shadow: inset 0 0 0 1.5px ${SYM_DEV_RING}`;
}
/** 设备的步图标用线条的（读）还是实心的（设、动作） */
export function devIconClass(form?: "read" | "set" | "act"): string {
  return form === "set" || form === "act" ? "ms" : "ms line";
}
export const SYM_GEN_BG = "#EEF0F3";
export const SYM_GEN_ICON = "#4B5160";
const SEL_DEV = "inset 0 0 0 2px var(--ind), 0 0 0 4px rgba(31,49,87,.14)";
const SEL_DARK = "0 0 0 2px #fff, 0 0 0 3.5px var(--ind)";

/** 一步的符号。size 40（泳道 / 面板）、30（列表）、42（指令库） */
export function StepSym({ sym, size, selected, mark }: { sym: Sym; size: number; selected?: boolean; mark?: "Error" | "Warning" | null }) {
  const f = (size / 2).toFixed(1);
  let inner: ReactNode;
  if (sym.shape === "diamond") {
    const d = Math.round(size * 0.72);
    inner = (
      <span style={css(`width: ${size}px; height: ${size}px; display: inline-flex; align-items: center; justify-content: center; flex: none`)}>
        <span style={{ ...css(`width: ${d}px; height: ${d}px; background: var(--ind); border-radius: 6px; transform: rotate(45deg); display: inline-flex; align-items: center; justify-content: center`), boxShadow: selected ? SEL_DARK : undefined }}>
          <span style={css("transform: rotate(-45deg); display: inline-flex")}>
            <span className="ms" aria-hidden="true" style={css(`font-size: ${(size * 0.42).toFixed(2)}px; color: #fff;`)}>{sym.icon}</span>
          </span>
        </span>
      </span>
    );
  } else if (sym.shape === "dev") {
    inner = (
      <span style={{ ...css(`width: ${size}px; height: ${size}px; border-radius: 50%; ${devCircle(sym.form)}; display: inline-flex; align-items: center; justify-content: center; flex: none`), ...(selected ? { boxShadow: SEL_DEV } : {}) }}>
        <span className={devIconClass(sym.form)} aria-hidden="true" style={css(`font-size: ${f}px; color: ${SYM_DEV_ICON};`)}>{sym.icon}</span>
      </span>
    );
  } else {
    const shape = sym.shape === "logic" ? "border-radius: 50%; background: var(--ind)" : `border-radius: ${size >= 40 ? 10 : 8}px; background: ${SYM_GEN_BG}`;
    inner = (
      <span style={{ ...css(`width: ${size}px; height: ${size}px; ${shape}; display: inline-flex; align-items: center; justify-content: center; flex: none`), boxShadow: selected ? SEL_DARK : undefined }}>
        <span className="ms" aria-hidden="true" style={css(`font-size: ${f}px; color: ${sym.shape === "logic" ? "#fff" : SYM_GEN_ICON};`)}>{sym.icon}</span>
      </span>
    );
  }
  return (
    <span style={css("position: relative; display: inline-flex; flex: none")}>
      {inner}
      {mark ? (
        <span
          title={mark === "Error" ? tt("这一步有要改的地方") : tt("这一步有提醒")}
          style={{ ...css("position: absolute; right: -3px; top: -3px; width: 10px; height: 10px; border-radius: 50%; box-shadow: 0 0 0 2px #fff"), background: mark === "Error" ? "var(--red)" : "var(--amber)" }}
        ></span>
      ) : null}
    </span>
  );
}

/** 设备图（画布同一张图）放在小圆里；没有图就用类别图标 */
export function DeviceDot({ image, icon, size }: { image: string | null; icon: string; size: number }) {
  const img = Math.round(size * 0.76);
  return (
    <span style={css(`width: ${size}px; height: ${size}px; border-radius: 50%; box-shadow: inset 0 0 0 1.5px var(--edge); display: inline-flex; align-items: center; justify-content: center; background: #fff; flex: none`)}>
      {image ? (
        <img src={image} alt="" style={css(`max-width: ${img}px; max-height: ${Math.round(img * 0.92)}px; object-fit: contain`)} />
      ) : (
        <span className="ms line" aria-hidden="true" style={css(`font-size: ${Math.round(size * 0.55)}px; color: var(--slate);`)}>{icon}</span>
      )}
    </span>
  );
}

// ---- 表单零件（画板右侧面板） ----

export function Label({ children, hint }: { children: ReactNode; hint?: ReactNode }) {
  return (
    <div style={css("font-size: 12px; color: var(--text-2); margin: 12px 0 6px")}>
      {children}
      <span style={css("color: var(--faint)")}>{hint ? <>{" "}{hint}</> : null}</span>
    </div>
  );
}

const BOX = "display: inline-flex; align-items: center; height: 34px; padding: 0 10px; border-radius: 9px; box-shadow: inset 0 0 0 1px var(--edge); background: #fff; font-size: 12.5px; box-sizing: border-box";
const UNIT = "margin-left: auto; padding-left: 6px; font-family: inherit; font-weight: 400; color: var(--muted); font-size: 11.5px; white-space: nowrap";

/** 输入框。mono = 数（等宽加粗）；值以 $ 开头时按画板的「fx」样子显示（灰底） */
export function Box({
  value, onChange, placeholder, unit, mono = true, width, bad, list, title, disabled, suffix,
}: {
  value: string; onChange: (v: string) => void; placeholder?: string; unit?: ReactNode; mono?: boolean; width?: string;
  bad?: boolean; list?: string; title?: string; disabled?: boolean; suffix?: ReactNode;
}) {
  const expr = value.trim().startsWith("$");
  return (
    <span
      className="fd-box"
      title={title}
      style={{
        ...css(BOX + (mono ? "; font-family: var(--mono); font-weight: 600" : "")),
        width: width ?? "100%",
        background: expr ? "#F2F3F6" : disabled ? "var(--well)" : "#fff",
        ...(bad ? { boxShadow: "inset 0 0 0 1.5px var(--red)" } : {}),
      }}
    >
      {expr ? <span style={css("color: var(--text-2); font-style: italic; font-weight: 600; margin-right: 6px")}>{"fx"}</span> : null}
      <input
        value={value}
        placeholder={placeholder}
        list={list}
        disabled={disabled}
        onChange={(e) => onChange(e.target.value)}
        style={css("flex: 1; height: 100%")}
      />
      {unit ? <span style={css(UNIT)}>{unit}</span> : null}
      {suffix}
    </span>
  );
}

/** 下拉（画板里是带 arrow_drop_down 的框） */
export function Select({
  value, options, onChange, width, mono, title,
}: { value: string; options: { value: string; label: string; disabled?: boolean }[]; onChange: (v: string) => void; width?: string; mono?: boolean; title?: string }) {
  const known = options.some((o) => o.value === value);
  return (
    <span className="fd-box" title={title} style={{ ...css(BOX + (mono ? "; font-family: var(--mono); font-weight: 600" : "") + "; position: relative; padding-right: 4px"), width: width ?? "100%" }}>
      <select value={value} onChange={(e) => onChange(e.target.value)} style={css("flex: 1; height: 100%; padding-right: 20px")}>
        {known ? null : <option value={value}>{value || "—"}</option>}
        {options.map((o) => (
          <option key={o.value} value={o.value} disabled={o.disabled}>{o.label}</option>
        ))}
      </select>
      <span className="ms" aria-hidden="true" style={css("font-size: 18px; color: var(--muted); position: absolute; right: 6px; pointer-events: none")}>{"arrow_drop_down"}</span>
    </span>
  );
}

/** 小单位下拉（放在 Box 里面当单位用） */
export function UnitSelect({ value, options, onChange }: { value: string; options: { value: string; label: string }[]; onChange: (v: string) => void }) {
  return (
    <select
      value={value}
      onChange={(e) => onChange(e.target.value)}
      aria-label={tt("单位")}
      style={css("margin-left: auto; padding-left: 6px; min-width: 42px; flex: none; font-family: Poppins, 'Noto Sans SC', system-ui, sans-serif; font-weight: 400; color: var(--muted); font-size: 11.5px; text-align: right")}
    >
      {options.map((o) => (
        <option key={o.value} value={o.value}>{o.label}</option>
      ))}
    </select>
  );
}

export type SegOption = { value: string; label: string; disabled?: boolean; title?: string };

/** 分段按钮：选中的是黑底白字（画板里右侧面板的样子） */
export function Seg({ value, options, onChange }: { value: string; options: SegOption[]; onChange: (v: string) => void }) {
  return (
    <div className="seg" style={css("display: flex; font-size: 12px")}>
      {options.map((o) => {
        const on = o.value === value;
        return (
          <button
            key={o.value}
            type="button"
            className={on ? "on" : ""}
            disabled={o.disabled}
            title={o.disabled ? o.title ?? NOT_YET : o.title}
            aria-pressed={on}
            onClick={() => !on && onChange(o.value)}
            style={css(on ? "flex: 1;background: var(--text); color: #fff; box-shadow: none" : "flex: 1;")}
          >
            {o.label}
          </button>
        );
      })}
    </div>
  );
}

/** 勾选框（画板里的黑色小方块） */
export function Check({ on, onChange, children, sub, disabled, title }: { on: boolean; onChange?: (v: boolean) => void; children: ReactNode; sub?: ReactNode; disabled?: boolean; title?: string }) {
  return (
    <button
      type="button"
      role="checkbox"
      aria-checked={on}
      disabled={disabled}
      title={disabled ? title ?? NOT_YET : title}
      onClick={() => onChange?.(!on)}
      style={css("display: flex; gap: 8px; font-size: 12.5px; padding: 3px 0; text-align: left; width: 100%")}
    >
      {on ? (
        <span style={css("width: 16px; height: 16px; border-radius: 4px; background: var(--text); display: inline-flex; align-items: center; justify-content: center; flex: none; margin-top: 2px")}>
          <span className="ms" aria-hidden="true" style={css("font-size: 13px; color: #fff;")}>{"check"}</span>
        </span>
      ) : (
        <span style={css("width: 16px; height: 16px; border-radius: 4px; box-shadow: inset 0 0 0 1.5px #BFC4CC; flex: none; margin-top: 2px")}></span>
      )}
      <span>
        {children}
        {sub ? <span style={css("display: block; font-size: 11px; color: var(--muted)")}>{sub}</span> : null}
      </span>
    </button>
  );
}

/** 「名字 — 值」一行 */
export function KV({ k, children, onClick }: { k: ReactNode; children: ReactNode; onClick?: () => void }) {
  const body = (
    <>
      <span style={css("color: var(--muted); white-space: nowrap")}>{k}</span>
      <span style={css("flex: 1")}></span>
      <span style={css("color: var(--text); font-weight: 500; text-align: right; min-width: 0; overflow-wrap: anywhere")}>{children}</span>
    </>
  );
  if (onClick) {
    return (
      <button type="button" onClick={onClick} style={css("display: flex; align-items: baseline; gap: 10px; padding: 5px 0; font-size: 12.5px; width: 100%; text-align: left")}>
        {body}
      </button>
    );
  }
  return <div style={css("display: flex; align-items: baseline; gap: 10px; padding: 5px 0; font-size: 12.5px")}>{body}</div>;
}

export function Hint({ children, color }: { children: ReactNode; color?: string }) {
  return <div style={{ ...css("font-size: 11.5px; color: var(--muted); margin-top: 6px"), ...(color ? { color } : {}) }}>{children}</div>;
}

/** 一组（「跑的时候」那样的小标题 + 说明） */
export function Section({ title, sub, children }: { title: string; sub?: string; children: ReactNode }) {
  return (
    <div style={css("margin-top: 14px; padding-top: 10px; border-top: 1px solid var(--line)")}>
      <div style={css("display: flex; align-items: baseline; gap: 8px")}>
        <span style={css("font-size: 13px; font-weight: 600")}>{title}</span>
        {sub ? <span style={css("font-size: 11px; color: var(--muted)")}>{sub}</span> : null}
      </div>
      {children}
    </div>
  );
}
