/**
 * 去掉网页的痕迹（2026-12-12 用户定）：这是一个桌面软件，不该像网页那样——
 * 字能被随手拖选、右键出浏览器的菜单、图能被拖走、Ctrl + 滚轮把整个界面放大缩小。
 * 样式那一半在 tokens.css 最后；这里是要拦事件的那一半。在浏览器里打开和在桌面外壳里打开都生效
 * （外壳自己也关了浏览器的右键菜单、缩放和快捷键，见 MaxChemical.Shell/MainWindow.xaml.cs）。
 */
const typing = (t: EventTarget | null) => t instanceof HTMLElement && (t.isContentEditable || t.tagName === "INPUT" || t.tagName === "TEXTAREA");

export function nativeFeel() {
  // 右键：输入框里留着（要粘贴）；别处不出浏览器的菜单。我们自己的右键菜单（工艺区、项目卡片…）是各处自己弹的，不受影响
  document.addEventListener("contextmenu", (e) => { if (!typing(e.target)) e.preventDefault(); });
  // 拖：图和链接不能拖出去。标了 draggable 的是我们自己的拖放（设备库、指令库），照常
  document.addEventListener("dragstart", (e) => {
    const t = e.target as HTMLElement | null;
    if (!t || typing(t)) return;
    if (t.closest?.('[draggable="true"]')) return;
    e.preventDefault();
  });
  // 缩放：Ctrl + 滚轮、Ctrl + 加减号、Ctrl + 0 都不缩放整个界面（画布自己的缩放是画布上的按钮和滚轮，不走这里）
  document.addEventListener("wheel", (e) => { if (e.ctrlKey) e.preventDefault(); }, { passive: false, capture: true });
  document.addEventListener("keydown", (e) => {
    if ((e.ctrlKey || e.metaKey) && ["=", "+", "-", "0"].includes(e.key)) e.preventDefault();
  });
  // 触摸屏：两指捏不放大
  document.addEventListener("gesturestart", (e) => e.preventDefault());
}
