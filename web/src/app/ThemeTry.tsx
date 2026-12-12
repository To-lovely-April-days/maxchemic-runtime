import { useState } from "react";

/**
 * 临时的：给用户在真的页面上比几套配色用（2026-12-12）。屏幕下面中间一个小条，点一下整套主色就换，记在这台电脑上。
 * 颜色的值在 tokens.css 最后（html[data-theme="…"]）。定了以后把选中的那一套写成默认的，删掉这个文件和 App.tsx 里用它的那一行。
 */
const THEMES = [
  ["indigo", "靛蓝", "#3B33A6"],
  ["cobalt", "钴蓝", "#1F55C9"],
  ["teal", "青绿", "#0B7A75"],
  ["forest", "松绿", "#1F6B4F"],
  ["navy", "藏青", "#1F3157"],
  ["violet", "紫", "#6A3CC0"],
] as const;
const KEY = "mc.theme.try";

function saved(): string {
  try { return localStorage.getItem(KEY) ?? "indigo"; } catch { return "indigo"; }
}
document.documentElement.dataset.theme = saved();

export function ThemeTry() {
  const [now, setNow] = useState(saved);
  const pick = (k: string) => {
    document.documentElement.dataset.theme = k;
    try { localStorage.setItem(KEY, k); } catch { /* 记不住就算了 */ }
    setNow(k);
  };
  return (
    <div className="mc-themetry" role="group" aria-label="配色试样（临时的）">
      配色试样
      {THEMES.map(([k, name, color]) => (
        <button key={k} type="button" className={now === k ? "on" : undefined} onClick={() => pick(k)}>
          <i style={{ background: color }} />
          {name}
        </button>
      ))}
    </div>
  );
}
