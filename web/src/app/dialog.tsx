import { useEffect, useState, type ReactNode } from "react";
import { css } from "../design/css";
import { t as tt } from "../i18n";

/**
 * 弹出框的零件（从画板 Helm-SignStop / UserAdd / UserRole / UserReset / UserOff 的弹出框原样拿来）：
 * 灰色遮罩 + 660 宽的白框、头（圆图标 + 标题 + 一行说明 + 关闭）、小标题、输入框、勾选、单选、分段按钮、底下灰色说明条、按钮行。
 */

export function Modal({ label, width = 660, onClose, children }: { label: string; width?: number; onClose: () => void; children: ReactNode }) {
  useEffect(() => {
    const key = (e: KeyboardEvent) => { if (e.key === "Escape") onClose(); };
    window.addEventListener("keydown", key);
    return () => window.removeEventListener("keydown", key);
  }, [onClose]);
  return (
    <div style={css("position: fixed; inset: 0; background: rgba(22,24,29,.32); z-index: 30; overflow: auto; display: flex; justify-content: center; align-items: flex-start; padding: 40px 16px")}
      onMouseDown={(e) => { if (e.target === e.currentTarget) onClose(); }}>
      <div role="dialog" aria-modal="true" aria-label={tt(label)} className="dlg-in"
        style={{ ...css("max-width: 100%; background: #fff; border-radius: 20px; box-shadow: 0 24px 60px -16px rgba(16,24,40,.35); flex: none"), width }}>
        {children}
      </div>
    </div>
  );
}

/** image 给了就用这张图当图标（不带底下的圆），不用 icon 的字形 */
export function Head({ icon, image, title, sub, warn, onClose }: { icon: string; image?: string; title: string; sub?: ReactNode; warn?: ReactNode; onClose: () => void }) {
  return (
    <div style={css("display: flex; align-items: flex-start; gap: 14px; padding: 20px 24px 14px; border-bottom: 1px solid var(--line-soft)")}>
      {image ? <img src={image} alt="" aria-hidden="true" style={css("width: 40px; height: 40px; flex: none")} /> : (
        <span style={css("width: 40px; height: 40px; border-radius: 50%; background: var(--track); display: inline-flex; align-items: center; justify-content: center; flex: none")}>
          <span className="ms" aria-hidden="true" style={css("font-size: 22px; color: #16181D;")}>{icon}</span>
        </span>
      )}
      <div style={css("flex: 1; min-width: 0")}>
        <div style={css("font-size: 18px; font-weight: 600")}>{tt(title)}</div>
        {sub ? <div style={css("font-size: 12.5px; color: var(--text-2); margin-top: 3px")}>{sub}</div> : null}
        {warn ? <div style={css("font-size: 12.5px; color: #C42626; margin-top: 2px")}>{warn}</div> : null}
      </div>
      <button type="button" title={tt("关闭")} aria-label={tt("关闭")} onClick={onClose}
        style={css("width: 36px; height: 36px; display: inline-flex; align-items: center; justify-content: center; color: var(--slate)")}>
        <span className="ms" aria-hidden="true" style={css("font-size: 22px;")}>{"close"}</span>
      </button>
    </div>
  );
}

/** 弹出框中间那块（左右 24 留白） */
export function Body({ children }: { children: ReactNode }) {
  return <div style={css("padding: 0 24px")}>{children}</div>;
}

/** 小标题：「为什么停 · 必填，会写进审计记录」 */
export function Label({ text, note, first }: { text: string; note?: string; first?: boolean }) {
  return (
    <div style={css(first ? "font-size: 12px; color: var(--text-2); margin: 14px 0 6px" : "font-size: 12px; color: var(--text-2); margin: 12px 0 6px")}>
      {tt(text)}
      {note ? <span style={css("color: var(--faint)")}>{" "}{tt(`· ${note}`)}</span> : null}
    </div>
  );
}

const BOX = "display: flex; align-items: center; height: 38px; padding: 0 12px; border-radius: 10px; font-size: 13px; color: var(--text); background: #fff; ";

/** 一行输入框（画板的样子：灰细框，正在输入时黑一点的框） */
export function TextBox({ value, onChange, placeholder, type = "text", mono, autoFocus, label, height = 38, autoComplete, right, bad }: {
  value: string; onChange: (v: string) => void; placeholder?: string; type?: string; mono?: boolean; autoFocus?: boolean; label: string;
  height?: number; autoComplete?: string; right?: ReactNode; bad?: boolean;
}) {
  const [focus, setFocus] = useState(false);
  const ring = bad ? "box-shadow: inset 0 0 0 1.5px var(--red)" : focus ? "box-shadow: inset 0 0 0 1.5px var(--text)" : "box-shadow: inset 0 0 0 1px var(--edge)";
  return (
    <span style={{ ...css(BOX + ring), height }}>
      <input type={type} value={value} placeholder={placeholder ? tt(placeholder) : undefined} aria-label={tt(label)} autoFocus={autoFocus} autoComplete={autoComplete ?? "off"}
        onChange={(e) => onChange(e.target.value)} onFocus={() => setFocus(true)} onBlur={() => setFocus(false)}
        className={mono ? "mono" : undefined}
        style={css(type === "password" && value ? "flex: 1; min-width: 0; height: 100%; border: 0; outline: 0; background: transparent; font: inherit; font-size: 16px; letter-spacing: 3px; color: var(--text)" : "flex: 1; min-width: 0; height: 100%; border: 0; outline: 0; background: transparent; font: inherit; color: var(--text)")} />
      {right}
    </span>
  );
}

/** 原因之类的多行字 */
export function TextArea({ value, onChange, placeholder, label, autoFocus, minHeight = 52 }: {
  value: string; onChange: (v: string) => void; placeholder?: string; label: string; autoFocus?: boolean; minHeight?: number;
}) {
  const [focus, setFocus] = useState(false);
  return (
    <textarea value={value} onChange={(e) => onChange(e.target.value)} placeholder={placeholder ? tt(placeholder) : undefined} aria-label={tt(label)} autoFocus={autoFocus}
      onFocus={() => setFocus(true)} onBlur={() => setFocus(false)} rows={2}
      style={{ ...css(`width: 100%; display: block; resize: vertical; padding: 9px 12px; border: 0; outline: 0; border-radius: 10px; font: inherit; font-size: 12.5px; line-height: 1.5; color: var(--text); background: #fff; box-shadow: ${focus ? "inset 0 0 0 1.5px var(--text)" : "inset 0 0 0 1px var(--edge)"}`), minHeight }} />
  );
}

/** 方勾选框（黑底白勾） */
export function Check({ on, onChange, children, disabled, title, small }: { on: boolean; onChange?: (v: boolean) => void; children: ReactNode; disabled?: boolean; title?: string; small?: boolean }) {
  const size = small ? 16 : 18;
  return (
    <label title={title ? tt(title) : undefined}
      style={{ ...css(small ? "display: flex; gap: 8px; font-size: 12.5px; padding: 3px 0" : "display: inline-flex; align-items: center; gap: 8px; margin-right: 22px; font-size: 13px"), opacity: disabled ? 0.5 : 1, cursor: disabled ? "default" : "pointer" }}>
      <input type="checkbox" checked={on} disabled={disabled} onChange={(e) => onChange?.(e.target.checked)} style={css("position: absolute; opacity: 0; width: 0; height: 0")} />
      <span style={{ ...css(on ? "border-radius: 5px; background: var(--text); display: inline-flex; align-items: center; justify-content: center; flex: none" : "border-radius: 5px; box-shadow: inset 0 0 0 1.5px #BFC4CC; flex: none"), width: size, height: size, marginTop: small ? 2 : 0 }}>
        {on ? <span className="ms" aria-hidden="true" style={{ ...css("color: #fff;"), fontSize: small ? 13 : 14 }}>{"check"}</span> : null}
      </span>
      {children}
    </label>
  );
}

/** 小圆单选（「我执行这个操作 / 我审核过 / 我批准」那种） */
export function Radio({ on, onPick, children }: { on: boolean; onPick: () => void; children: ReactNode }) {
  return (
    <label style={css(on ? "display: inline-flex; align-items: center; gap: 6px; font-weight: 600; cursor: pointer" : "display: inline-flex; align-items: center; gap: 6px; color: var(--text-2); cursor: pointer")}>
      <input type="radio" checked={on} onChange={onPick} style={css("position: absolute; opacity: 0; width: 0; height: 0")} />
      <span style={css(on ? "width: 16px; height: 16px; border-radius: 50%; box-shadow: inset 0 0 0 5px var(--text); flex: none" : "width: 16px; height: 16px; border-radius: 50%; box-shadow: inset 0 0 0 1.5px #BFC4CC; flex: none")}></span>
      {children}
    </label>
  );
}

/** 分段按钮（选中的黑底白字） */
export function Seg<T extends string>({ value, options, onPick, stretch = true, disabled }: {
  value: T; options: { id: T; label: string; title?: string; disabled?: boolean }[]; onPick: (v: T) => void; stretch?: boolean; disabled?: boolean;
}) {
  return (
    <div className="seg" style={css(stretch ? "display: flex; font-size: 12px" : "font-size: 12px")}>
      {options.map((o) => (
        <button key={o.id} type="button" className={value === o.id ? "on" : ""} disabled={disabled || o.disabled} title={o.title ? tt(o.title) : undefined}
          style={css(value === o.id ? (stretch ? "flex: 1; background: var(--text); color: #fff; box-shadow: none" : "background: var(--text); color: #fff; box-shadow: none") : (stretch ? "flex: 1; " : ""))}
          onClick={() => onPick(o.id)}>{tt(o.label)}</button>
      ))}
    </div>
  );
}

/** 底下那条浅灰说明（「会记进审计：……」） */
export function Note({ children, first }: { children: ReactNode; first?: boolean }) {
  return <div style={css(first ? "margin: 18px 24px 0; padding: 12px 14px; border-radius: 12px; background: #F7F8FA; font-size: 12px; color: var(--text-2); line-height: 1.6" : "margin: 16px 24px 0; padding: 10px 14px; border-radius: 12px; background: #F7F8FA; font-size: 12px; color: var(--text-2); line-height: 1.6")}>{children}</div>;
}

/** 按钮行：左边一句小字，右边「取消」+ 主按钮 */
export function Foot({ left, children }: { left?: ReactNode; children: ReactNode }) {
  return (
    <div style={css("display: flex; align-items: center; gap: 12px; padding: 16px 24px 20px")}>
      {left ? <span style={css("font-size: 11.5px; color: var(--faint)")}>{left}</span> : null}
      <span style={css("flex: 1")}></span>
      {children}
    </div>
  );
}

/** 一行红字错误 */
export function ErrLine({ text }: { text: string | null | undefined }) {
  return text ? <div role="alert" style={css("font-size: 12px; color: var(--red); margin-top: 8px; line-height: 1.5")}>{text}</div> : null;
}

/** 「2026-12-09 14:43:31」 */
export function stamp(d: Date | string | null | undefined): string {
  if (!d) return "—";
  const x = typeof d === "string" ? new Date(d) : d;
  if (Number.isNaN(x.getTime())) return "—";
  const p = (n: number) => String(n).padStart(2, "0");
  return `${x.getFullYear()}-${p(x.getMonth() + 1)}-${p(x.getDate())} ${p(x.getHours())}:${p(x.getMinutes())}:${p(x.getSeconds())}`;
}

/** 复制到剪贴板（http 下 navigator.clipboard 不能用时退回老办法） */
export async function copyText(text: string): Promise<boolean> {
  try {
    if (navigator.clipboard && window.isSecureContext) {
      await navigator.clipboard.writeText(text);
      return true;
    }
  } catch { /* 用下面的办法 */ }
  try {
    const ta = document.createElement("textarea");
    ta.value = text;
    ta.style.position = "fixed";
    ta.style.opacity = "0";
    document.body.appendChild(ta);
    ta.select();
    const ok = document.execCommand("copy");
    ta.remove();
    return ok;
  } catch {
    return false;
  }
}
