import { useSyncExternalStore } from "react";

/** 页面：#/login、#/projects、#/canvas、#/run、#/flow/<项目 ID>（流程设计器）。#board=名字 是设计稿对照页。 */
export type Route = "login" | "projects" | "canvas" | "run" | "flow" | "alarms";
const ROUTES: Route[] = ["login", "projects", "canvas", "run", "flow", "alarms"];

function read(): Route {
  const h = location.hash.replace(/^#\/?/, "").split("?")[0].split("/")[0];
  return (ROUTES as string[]).includes(h) ? (h as Route) : "projects";
}

/** 路由后面的参数：#/flow/两段加氢 → "两段加氢"（已解码）。 */
export function routeParam(): string | null {
  const parts = location.hash.replace(/^#\/?/, "").split("?")[0].split("/");
  return parts.length > 1 && parts[1] ? decodeURIComponent(parts.slice(1).join("/")) : null;
}

export function useRouteParam(): string | null {
  return useSyncExternalStore(
    (l) => {
      window.addEventListener("hashchange", l);
      return () => window.removeEventListener("hashchange", l);
    },
    routeParam,
  );
}

/** 去工艺画布：不给项目就打开当前部署的那个。 */
export function goCanvas(projectId?: string | null) {
  location.hash = "#/canvas" + (projectId ? "/" + encodeURIComponent(projectId) : "");
}

/** 去流程设计器：不给项目就打开当前部署的那个。 */
export function goFlow(projectId?: string | null) {
  location.hash = "#/flow" + (projectId ? "/" + encodeURIComponent(projectId) : "");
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
