import { api, session, setSession } from "../api/rest";
import { useSyncExternalStore } from "react";

/** 页面：#/login、#/projects、#/canvas、#/run、#/flow/<项目 ID>（流程设计器）、#/alarms、#/users（用户和权限）、#/audit（审计记录）、#/history/<运行编号>（历史实验）。#board=名字 是设计稿对照页。 */
export type Route = "login" | "projects" | "canvas" | "run" | "flow" | "alarms" | "users" | "audit" | "history";
const ROUTES: Route[] = ["login", "projects", "canvas", "run", "flow", "alarms", "users", "audit", "history"];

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

// ---- 登录（凭证在 api/rest.ts 的 session() 里，sessionStorage "mc.session"） ----

/** 登录的人在界面上显示的名字（称呼，没有就是真名）；没登录是 null。 */
export function currentUser(): string | null {
  return session()?.me.displayName ?? null;
}

/** 退出登录：告诉 Runtime 作废这次登录，清掉凭证。 */
export function signOut() {
  void api.logout().catch(() => setSession(null));
}

/** 去历史实验：给运行编号就直接打开那一次。 */
export function goHistory(runId?: string | null) {
  location.hash = "#/history" + (runId ? "/" + encodeURIComponent(runId) : "");
}
