import { useEffect, useState } from "react";
import { css } from "../design/css";
import { t as tt } from "../i18n";

/**
 * 在桌面外壳里时：网页的顶栏就是窗口的标题栏，没有另外一行。
 * 顶栏空白的地方能拖窗口、双击最大化（.mc-drag，样式在 tokens.css），最右边是最小化 / 最大化 / 关闭。
 * 在普通浏览器里这些都不出现。
 *
 * 外壳有两个：新的（shell/，Tauri 2，Windows / macOS / Linux 都能跑）给页面一个 window.__mcBridge；
 * 旧的（src/MaxChemical.Shell，WPF + WebView2，只有 Windows）用 window.chrome.webview。两边说的话一样。
 * macOS 上窗口左上角是系统的红黄绿三个圆点（nativeControls），页面不画自己的窗口按钮，顶栏左边给圆点让出位置（html.mc-mac）。
 */
type Bridge = { postMessage: (m: string) => void; addEventListener: (t: "message", f: (e: { data: unknown }) => void) => void; removeEventListener: (t: "message", f: (e: { data: unknown }) => void) => void };
type ShellInfo = { nativeDrag?: boolean; maximized?: boolean; platform?: "windows" | "macos" | "linux"; nativeControls?: boolean; screen?: boolean };

function bridge(): Bridge | null {
  // 先看新外壳的：它在 Windows 上也是 WebView2，那里 chrome.webview 也在，但那条路不是给我们用的
  const w = window as unknown as { __mcBridge?: Bridge; chrome?: { webview?: Bridge } };
  return w.__mcBridge ?? w.chrome?.webview ?? null;
}
function info(): ShellInfo {
  return (window as unknown as { __mcShell?: ShellInfo }).__mcShell ?? {};
}

// 开发时在浏览器里看样子：地址后面加 ?shell-preview（按钮点了没反应，只看摆得对不对）
export const inShell = !!bridge() || (import.meta.env.DEV && location.search.includes("shell-preview"));
if (inShell) document.documentElement.classList.add("mc-shell");
/** 窗口按钮是系统画的（macOS 的红黄绿圆点）：页面不画自己的 */
export const nativeControls = inShell && !!info().nativeControls;
if (nativeControls) document.documentElement.classList.add("mc-mac");

function send(what: "min" | "max" | "close" | "drag" | "mode:login" | "mode:app" | "screen" | "fullscreen") {
  bridge()?.postMessage(what);
}

/**
 * 在外壳里开大屏：网页的 window.open 在外壳里没人接（Mac 上点了什么都不出来），所以让外壳自己另开一个窗口。
 * 返回 false 是「不在外壳里，或者外壳是老的、不认这句话」——调用的地方照浏览器的办法开。
 */
export function shellOpenScreen(): boolean {
  if (!bridge() || !info().screen) return false;
  send("screen");
  return true;
}

/** 外壳的大屏窗口里按 F11：全屏 ↔ 退出全屏（浏览器里 F11 是浏览器自己管的，外壳里没有，所以自己接）。 */
export function useShellFullscreenKey() {
  useEffect(() => {
    if (!bridge() || !info().screen) return;
    const on = (e: KeyboardEvent) => {
      if (e.key !== "F11") return;
      e.preventDefault();
      send("fullscreen");
    };
    window.addEventListener("keydown", on);
    return () => window.removeEventListener("keydown", on);
  }, []);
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
  if (!inShell || nativeControls) return null;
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

/**
 * 标题栏：最上面单独的一条，品牌红底、白色的标志和软件名，最右边是窗口按钮（2026-12-12 用户定，照旧的 WPF 软件：
 * 那里标题栏就是单独一条品牌红，下面才是菜单）。导航在它下面的白色顶栏里（TopBar）。
 * 在外壳里它就是窗口的标题栏：空白处能拖、双击最大化；macOS 上左边给系统的红黄绿圆点让出位置。在浏览器里也有这一条，只是没有窗口按钮。
 */
export function TitleBar() {
  return (
    <div className="mc-titlebar mc-drag" {...dragHandlers()}>
      <img src="/design/logo-htlab.svg" alt="" />
      <span>{tt("智能流程控制系统")}</span>
      <span style={css("flex: 1")}></span>
      <WindowControls dark />
    </div>
  );
}
