import { useSyncExternalStore } from "react";

/** 页面：#/login、#/projects、#/canvas、#/run。#board=名字 是设计稿对照页。 */
export type Route = "login" | "projects" | "canvas" | "run";
const ROUTES: Route[] = ["login", "projects", "canvas", "run"];

function read(): Route {
  const h = location.hash.replace(/^#\/?/, "").split("?")[0];
  return (ROUTES as string[]).includes(h) ? (h as Route) : "projects";
}

export function useRoute(): Route {
  return useSyncExternalStore(
    (l) => {
      window.addEventListener("hashchange", l);
      return () => window.removeEventListener("hashchange", l);
    },
    read,
  );
}

export function go(route: Route) {
  location.hash = "#/" + route;
}

// ---- 登录（Runtime 还没有账号系统：这里只记住是谁在用，不校验密码，架构 4.10 做好后接上） ----
const KEY = "mc.user";

export function currentUser(): string | null {
  try {
    return sessionStorage.getItem(KEY);
  } catch {
    return null;
  }
}

export function signIn(name: string) {
  try {
    sessionStorage.setItem(KEY, name);
  } catch { /* 存不下就只在这一页有效 */ }
}

export function signOut() {
  try {
    sessionStorage.removeItem(KEY);
  } catch { /* 无所谓 */ }
}
