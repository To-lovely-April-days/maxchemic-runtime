import { useEffect, useState } from "react";
import { css } from "../design/css";
import { t as tt } from "../i18n";

/**
 * 在桌面外壳（MaxChemic.exe，WebView2）里时：网页的顶栏就是窗口的标题栏，没有另外一行。
 * 顶栏空白的地方能拖窗口、双击最大化（.mc-drag，样式在 tokens.css），最右边是最小化 / 最大化 / 关闭。
 * 在普通浏览器里这些都不出现。
 */
type Bridge = { postMessage: (m: string) => void; addEventListener: (t: "message", f: (e: { data: unknown }) => void) => void; removeEventListener: (t: "message", f: (e: { data: unknown }) => void) => void };
type ShellInfo = { nativeDrag?: boolean; maximized?: boolean };

function bridge(): Bridge | null {
  return (window as unknown as { chrome?: { webview?: Bridge } }).chrome?.webview ?? null;
}
function info(): ShellInfo {
  return (window as unknown as { __mcShell?: ShellInfo }).__mcShell ?? {};
}

// 开发时在浏览器里看样子：地址后面加 ?shell-preview（按钮点了没反应，只看摆得对不对）
export const inShell = !!bridge() || (import.meta.env.DEV && location.search.includes("shell-preview"));
if (inShell) document.documentElement.classList.add("mc-shell");

function send(what: "min" | "max" | "close" | "drag" | "mode:login" | "mode:app") {
  bridge()?.postMessage(what);
}

/**
 * 告诉外壳现在是登录（小窗口，只有登录卡片那么大）还是进来了（大窗口）。
 * 换窗口大小的那一下不让人看见：页面先藏起来（html.mc-switching），外壳把窗口藏起来换好大小、等页面按新大小排好再亮出来，
 * 然后回一句 "shown"，页面再淡入。不然看到的是小窗口猛地撑大、里面的东西跟着乱跳。
 */
export function shellMode(mode: "login" | "app") {
  const b = bridge();
  if (!b) return;
  const el = document.documentElement;
  el.classList.add("mc-switching");
  const done = () => { el.classList.remove("mc-switching"); b.removeEventListener("message", on); clearTimeout(timer); };
  const on = (e: { data: unknown }) => { if (e.data === "shown") done(); };
  b.addEventListener("message", on);
  const timer = setTimeout(done, 1500);   // 外壳没回（老版本）也别一直藏着
  send(mode === "login" ? "mode:login" : "mode:app");
}

/** 外壳不支持系统拖动区（老的 WebView2）时：自己把「按住顶栏空白拖」「双击最大化」告诉外壳。 */
export function dragHandlers() {
  if (!inShell || info().nativeDrag) return {};
  const blank = (e: React.MouseEvent) => !(e.target as HTMLElement).closest("button, a, input, select, textarea, [role='button'], [role='menu'], .mc-nodrag");
  return {
    onMouseDown: (e: React.MouseEvent) => { if (e.button === 0 && e.detail === 1 && blank(e)) send("drag"); },
    onDoubleClick: (e: React.MouseEvent) => { if (blank(e)) send("max"); },
  };
}

export function WindowControls({ dark, compact }: { dark?: boolean; compact?: boolean }) {
  const [max, setMax] = useState(info().maximized ?? true);
  useEffect(() => {
    const b = bridge();
    if (!b) return;
    const on = (e: { data: unknown }) => {
      if (e.data === "maximized") setMax(true);
      else if (e.data === "normal") setMax(false);
    };
    b.addEventListener("message", on);
    return () => b.removeEventListener("message", on);
  }, []);
  if (!inShell) return null;
  const color = dark ? "#fff" : "var(--text)";
  const btn = "width: 38px; height: 30px; display: inline-flex; align-items: center; justify-content: center; border-radius: 8px";
  return (
    <div className="mc-winctl" style={css("display: flex; align-items: center; gap: 2px; margin: 0 -12px 0 4px; flex: none")}>
      <button type="button" className="mc-wb" aria-label={tt("最小化")} title={tt("最小化")} onClick={() => send("min")} style={{ ...css(btn), color }}>
        <span className="ms line" aria-hidden="true" style={css("font-size: 18px")}>{"remove"}</span>
      </button>
      {compact ? null : (
        <button type="button" className="mc-wb" aria-label={tt(max ? "还原" : "最大化")} title={tt(max ? "还原" : "最大化")} onClick={() => send("max")} style={{ ...css(btn), color }}>
          <span className="ms line" aria-hidden="true" style={css("font-size: 15px")}>{max ? "filter_none" : "crop_square"}</span>
        </button>
      )}
      <button type="button" className="mc-wb close" aria-label={tt("关掉界面")} title={tt("关掉界面（流程照常跑）")} onClick={() => send("close")} style={{ ...css(btn), color }}>
        <span className="ms line" aria-hidden="true" style={css("font-size: 18px")}>{"close"}</span>
      </button>
    </div>
  );
}

/** 没有顶栏的页面（登录、大屏）：最上面一条透明的能拖，右上角放窗口按钮。 */
export function ShellStrip({ dark, compact }: { dark?: boolean; compact?: boolean }) {
  if (!inShell) return null;
  return (
    <div className="mc-drag" {...dragHandlers()} style={css("position: fixed; left: 0; right: 0; top: 0; height: 44px; z-index: 90; display: flex; justify-content: flex-end; align-items: center; padding: 0 20px")}>
      <WindowControls dark={dark} compact={compact} />
    </div>
  );
}
