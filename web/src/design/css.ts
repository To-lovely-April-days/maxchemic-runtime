import type { CSSProperties } from "react";

/** 设计稿里的 style="a: b; c: d" 字符串 → React 的 style 对象（同一串只解析一次） */
const cache = new Map<string, CSSProperties>();

export function css(s: string | undefined | null): CSSProperties | undefined {
  if (!s) return undefined;
  const hit = cache.get(s);
  if (hit) return hit;
  const o: Record<string, string> = {};
  // 按分号切，但不切括号里的（url(data:...;base64) 之类）
  let depth = 0, start = 0;
  const parts: string[] = [];
  for (let i = 0; i < s.length; i++) {
    const c = s[i];
    if (c === "(") depth++;
    else if (c === ")") depth--;
    else if (c === ";" && depth === 0) { parts.push(s.slice(start, i)); start = i + 1; }
  }
  parts.push(s.slice(start));
  for (const p of parts) {
    const i = p.indexOf(":");
    if (i < 0) continue;
    const k = p.slice(0, i).trim();
    const v = p.slice(i + 1).trim();
    if (!k) continue;
    if (k === "all") { o.all = v; continue; }
    const key = k.startsWith("--") ? k : k.replace(/^-(webkit|moz|ms)-/, (_m, x) => (x === "ms" ? "ms-" : x.charAt(0).toUpperCase() + x.slice(1) + "-")).replace(/-([a-z])/g, (_m, c) => c.toUpperCase());
    o[key] = v;
  }
  if (cache.size > 5000) cache.clear();
  cache.set(s, o as CSSProperties);
  return o as CSSProperties;
}
