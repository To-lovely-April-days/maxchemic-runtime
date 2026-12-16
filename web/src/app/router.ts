import { api, dataQuiet, session, setSession } from "../api/rest";
import { useSyncExternalStore } from "react";
import { flushSync } from "react-dom";

/** 页面：#/login、#/projects、#/canvas、#/run、#/flow/<项目 ID>（流程设计器）、#/alarms、#/users（用户和权限）、#/audit（审计记录）、#/history/<运行编号>（历史实验）、#/data?run=<运行编号>&f=<字段,…>（数据 · 一起看）、#/data?compare=<编号,编号>（数据 · 对比）、#/screen（投放到大屏，只看）、#/settings/<分页>（设置）、#/flowdiff/<项目 ID>（流程版本对比）、#/interlocks（联锁）、#/queue（排队）、#/materials（原料和试剂）、#/doe（DOE 列表）、#/doe/new?project=<项目>（新建）、#/doe/<ID>（草稿编辑或运行详情）。#board=名字 是设计稿对照页。 */
export type Route = "login" | "projects" | "canvas" | "run" | "flow" | "alarms" | "users" | "audit" | "history" | "data" | "screen" | "settings" | "flowdiff" | "interlocks" | "queue" | "materials" | "doe" | "sched" | "samples" | "kinetics";
const ROUTES: Route[] = ["login", "projects", "canvas", "run", "flow", "alarms", "users", "audit", "history", "data", "screen", "settings", "flowdiff", "interlocks", "queue", "materials", "doe", "sched", "samples", "kinetics"];

function read(): Route {
  const h = location.hash.replace(/^#\/?/, "").split("?")[0].split("/")[0];
  return (ROUTES as string[]).includes(h) ? (h as Route) : "projects";
}

// ---- 换页面 ----
// 2026-12-12 用户说「页面切换生硬，后到的数据也处理一下」：原来地址一变新的一页马上换上来，先是一个空架子，
// 数据回来以后里面的东西一块一块蹦出来、有的还把下面的内容顶下去。
// 现在：旧的一页先留在屏幕上（浏览器给整页拍一张照），后面把新的一页换好、等它要的数据取回来画上去（最多等 PAGE_WAIT_MS），
// 再从旧的那张照淡到新的一页（View Transitions，淡多久在 tokens.css）。浏览器不支持的（老内核）还是原来的直接换 + 淡入。
// 所有跟着地址变的地方都要用 onHash 订阅（不要自己听 hashchange）：那样才是和新的一页一起换，不会在拍照之前先动。
const PAGE_WAIT_MS = 320;
const hashListeners = new Set<() => void>();
const emitHash = () => hashListeners.forEach((l) => l());

export function onHash(l: () => void): () => void {
  hashListeners.add(l);
  return () => { hashListeners.delete(l); };
}

type Transition = { finished: Promise<void> };
const startTransition = (document as unknown as { startViewTransition?: (f: () => Promise<void>) => Transition }).startViewTransition?.bind(document);
if (startTransition) document.documentElement.classList.add("mc-vt");
const pagePath = () => location.hash.replace(/^#\/?/, "").split("?")[0];
let shownPath = pagePath();
let changing = false;

window.addEventListener("hashchange", () => {
  const next = pagePath(), from = shownPath;
  shownPath = next;
  const calm = window.matchMedia?.("(prefers-reduced-motion: reduce)").matches;
  // 只有问号后面的参数变了（同一页里换筛选）、进出登录页（外壳这时在换窗口大小）、窗口没在显示：直接换
  const plain = next === from || from.startsWith("login") || next.startsWith("login") || !session()
    || document.hidden || document.documentElement.classList.contains("mc-switching");
  // 上一次还没换完地址又变了（#/flow 自己再跳到 #/flow/<项目> 这种）：并进这一次里，不另起一次（另起的话是淡两遍、等两遍）
  if (!startTransition || calm || plain || changing) { emitHash(); return; }
  changing = true;
  const done = () => { changing = false; };
  try {
    const t = startTransition(async () => {
      flushSync(emitHash);
      await dataQuiet(PAGE_WAIT_MS);
    });
    t.finished.then(done, done);
  } catch { done(); emitHash(); }
});

/** 路由后面的参数：#/flow/两段加氢 → "两段加氢"（已解码）。 */
export function routeParam(): string | null {
  const parts = location.hash.replace(/^#\/?/, "").split("?")[0].split("/");
  return parts.length > 1 && parts[1] ? decodeURIComponent(parts.slice(1).join("/")) : null;
}

export function useRouteParam(): string | null {
  return useSyncExternalStore(
    onHash,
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
    onHash,
    read,
  );
}

// ---- 正在看的项目 ----
// 在工艺画布、流程设计里打开过哪个项目就记着（这个窗口里）。点顶栏的「流程设计」不带项目时去它的流程，
// 不是只认「部署着的那个」——没部署的项目从画布点过去，原来会说「还没有部署项目」。
const OPEN_KEY = "mc.openProject";
function noteOpenProject() {
  const r = read(), p = routeParam();
  if ((r === "canvas" || r === "flow") && p) { try { sessionStorage.setItem(OPEN_KEY, p); } catch { /* 存不了就算了 */ } }
}
window.addEventListener("hashchange", noteOpenProject);
noteOpenProject();

/** 这个窗口里正在看的项目（没打开过是 null）。 */
export function openProject(): string | null {
  try { return sessionStorage.getItem(OPEN_KEY); } catch { return null; }
}

/** 项目删了、改名了：别再记着它。 */
export function forgetOpenProject(id: string) {
  try { if (sessionStorage.getItem(OPEN_KEY) === id) sessionStorage.removeItem(OPEN_KEY); } catch { /* 同上 */ }
}

export function go(route: Route) {
  // 「流程设计」「工艺画布」：有正在看的项目就去它的
  const open = route === "flow" || route === "canvas" ? openProject() : null;
  location.hash = "#/" + route + (open ? "/" + encodeURIComponent(open) : "");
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
/** 去数据页：一次运行（可以带上先勾的字段），或者几次运行对比（最多 4 次）。 */
export function goData(opt: { run?: string | null; fields?: string[]; compare?: string[] } = {}) {
  const q = new URLSearchParams();
  if (opt.compare?.length) q.set("compare", opt.compare.join(","));
  else if (opt.run) q.set("run", opt.run);
  if (opt.fields?.length) q.set("f", opt.fields.join(","));
  const s = q.toString();
  location.hash = "#/data" + (s ? "?" + s : "");
}

/** 路由后面 ?a=b 的参数 */
export function hashQuery(): URLSearchParams {
  return new URLSearchParams(location.hash.split("?")[1] ?? "");
}

/** 去版本对比（#/flowdiff/<项目 ID>?left=v7&right=draft；不给就是最新发布的版本对草稿 / 提交的那份） */
export function goFlowDiff(projectId: string, left?: string, right?: string) {
  const q = new URLSearchParams();
  if (left) q.set("left", left);
  if (right) q.set("right", right);
  const s = q.toString();
  location.hash = "#/flowdiff/" + encodeURIComponent(projectId) + (s ? "?" + s : "");
}

export type SettingsTab = "general" | "notify" | "data" | "drivers" | "access" | "assistant" | "about";

/** 去设置页（#/settings/<分页>） */
export function goSettings(tab: SettingsTab = "general") {
  location.hash = "#/settings/" + tab;
}

export function goHistory(runId?: string | null) {
  location.hash = "#/history" + (runId ? "/" + encodeURIComponent(runId) : "");
}

/** 去 DOE：不给 ID 是列表；"new" 是新建（可以带项目、或者照哪个 DOE 再建一个）。 */
export function goDoe(id?: string | null, q?: { project?: string; from?: string }) {
  const qs = new URLSearchParams();
  if (q?.project) qs.set("project", q.project);
  if (q?.from) qs.set("from", q.from);
  const s = qs.toString();
  location.hash = "#/doe" + (id ? "/" + encodeURIComponent(id) : "") + (s ? "?" + s : "");
}
