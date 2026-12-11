import { css } from "./design/css";
import { TopBar } from "./app/TopBar";
import { useRoute } from "./app/router";
import { refreshSettings, useSettings } from "./app/settings";
import { LockScreen, useIdleLock, useLocked } from "./app/lock";
import { useMe, refreshMe } from "./app/permissions";
import { lazy, Suspense, useEffect, useLayoutEffect } from "react";
import { Login } from "./pages/Login";
import { Projects } from "./pages/Projects";
import { AlarmBell } from "./app/AlarmBell";
import { Xiaotong } from "./app/Xiaotong";
import { ControlCard } from "./app/ControlCard";
import { useRuntimeLost } from "./api/live";
import { inShell, shellMode, ShellStrip } from "./app/shell";

// 页面按需加载：启动时只带登录和「我的项目」，别的页面各一个包。登录以后趁空闲把它们都先取回来，点过去时已经在了，不会白一下。
const loaders = {
  Users: () => import("./pages/Users").then((m) => ({ default: m.Users })),
  Audit: () => import("./pages/Audit").then((m) => ({ default: m.Audit })),
  History: () => import("./pages/History").then((m) => ({ default: m.History })),
  Data: () => import("./pages/Data").then((m) => ({ default: m.Data })),
  BigScreen: () => import("./pages/BigScreen").then((m) => ({ default: m.BigScreen })),
  Settings: () => import("./pages/Settings").then((m) => ({ default: m.Settings })),
  FlowDiff: () => import("./pages/FlowDiff").then((m) => ({ default: m.FlowDiff })),
  Interlocks: () => import("./pages/Interlocks").then((m) => ({ default: m.Interlocks })),
  ProcessCanvas: () => import("./pages/ProcessCanvas").then((m) => ({ default: m.ProcessCanvas })),
  FlowRun: () => import("./pages/FlowRun").then((m) => ({ default: m.FlowRun })),
  FlowDesigner: () => import("./pages/FlowDesigner").then((m) => ({ default: m.FlowDesigner })),
  Samples: () => import("./pages/Samples").then((m) => ({ default: m.Samples })),
  Kinetics: () => import("./pages/Kinetics").then((m) => ({ default: m.Kinetics })),
  Schedule: () => import("./pages/Schedule").then((m) => ({ default: m.Schedule })),
  Alarms: () => import("./pages/Alarms").then((m) => ({ default: m.Alarms })),
  Queue: () => import("./pages/Queue").then((m) => ({ default: m.Queue })),
  Materials: () => import("./pages/Materials").then((m) => ({ default: m.Materials })),
  Doe: () => import("./pages/Doe").then((m) => ({ default: m.Doe })),
};
const Users = lazy(loaders.Users);
const Audit = lazy(loaders.Audit);
const History = lazy(loaders.History);
const Data = lazy(loaders.Data);
const BigScreen = lazy(loaders.BigScreen);
const Settings = lazy(loaders.Settings);
const FlowDiff = lazy(loaders.FlowDiff);
const Interlocks = lazy(loaders.Interlocks);
const ProcessCanvas = lazy(loaders.ProcessCanvas);
const FlowRun = lazy(loaders.FlowRun);
const FlowDesigner = lazy(loaders.FlowDesigner);
const Samples = lazy(loaders.Samples);
const Kinetics = lazy(loaders.Kinetics);
const Schedule = lazy(loaders.Schedule);
const Alarms = lazy(loaders.Alarms);
const Queue = lazy(loaders.Queue);
const Materials = lazy(loaders.Materials);
const Doe = lazy(loaders.Doe);

function preloadPages() {
  const go = () => { for (const load of Object.values(loaders)) void load().catch(() => {}); };
  const idle = (window as unknown as { requestIdleCallback?: (f: () => void, o?: { timeout: number }) => void }).requestIdleCallback;
  if (idle) idle(go, { timeout: 3000 }); else setTimeout(go, 800);
}

/**
 * 应用框架：顶栏 + 当前页面。没登录（或者还得先改一次性密码）先去登录页。和 Runtime 失联时整页顶部出横幅（读数可能是旧的）。
 * 锁屏时页面上面盖一层锁屏（下面照常刷新）。自己的角色每分钟、切回窗口时重新取一次（管理员改了马上跟上）。
 */
export default function App() {
  const route = useRoute();
  // 设置变了（比如时间改成 12 小时）整页重画一遍
  useSettings();
  const lost = useRuntimeLost();
  const me = useMe();
  const lock = useLocked();
  const inside = route !== "login" && !!me && !me.user.mustChangePassword;
  // 大屏用「观察员」账号登录时不自动锁屏（墙上的屏幕没人碰）；别的账号照常锁
  useIdleLock(inside && !(route === "screen" && me?.user.role === "Viewer"));
  // 桌面外壳：登录时是一个小窗口（只有登录卡片那么大），进来以后放大
  useLayoutEffect(() => { if (inShell) shellMode(inside ? "app" : "login"); }, [inside]);   // 画出来之前就藏好，不闪一下
  useEffect(() => {
    if (!inside) return;
    preloadPages();
    void refreshMe();
    void refreshSettings();
    const h = setInterval(() => { void refreshMe(); void refreshSettings(); }, 60000);
    const focus = () => void refreshMe();
    window.addEventListener("focus", focus);
    return () => { clearInterval(h); window.removeEventListener("focus", focus); };
  }, [inside]);
  if (!inside) return <><Login /><ShellStrip compact /></>;
  if (route === "screen") {
    return (
      <>
        <Suspense fallback={null}><BigScreen /></Suspense>
        {lock ? <LockScreen lock={lock} /> : null}
        <ShellStrip />
      </>
    );
  }

  return (
    <div style={css("height: 100vh; min-width: 1100px; overflow: hidden; background: var(--bg); color: var(--text); font-family: Poppins, 'Noto Sans SC', system-ui, sans-serif; font-size: 13px; line-height: 1.45; font-variant-numeric: tabular-nums; display: flex; flex-direction: column")}>
      <TopBar route={route} />
      {lost ? (
        <div role="alert" style={css("flex: none; display: flex; align-items: center; gap: 8px; padding: 8px 24px; background: var(--amber-wash); color: var(--amber-deep); font-size: 12.5px; border-bottom: 1px solid var(--line)")}>
          <span className="ms" aria-hidden="true" style={css("font-size: 18px")}>{"link_off"}</span>
          和 Runtime 失联了：下面的读数和状态可能是旧的，正在重新连接
        </div>
      ) : null}
      <Suspense fallback={<main className="page" style={css("flex: 1 1 auto; min-height: 0")}></main>}>
        {route === "projects" ? <Projects /> : route === "canvas" ? <ProcessCanvas /> : route === "flow" ? <FlowDesigner /> : route === "alarms" ? <Alarms />
          : route === "users" ? <Users /> : route === "audit" ? <Audit /> : route === "history" ? <History /> : route === "data" ? <Data /> : route === "settings" ? <Settings /> : route === "flowdiff" ? <FlowDiff /> : route === "interlocks" ? <Interlocks /> : route === "queue" ? <Queue /> : route === "materials" ? <Materials /> : route === "sched" ? <Schedule /> : route === "samples" ? <Samples /> : route === "kinetics" ? <Kinetics /> : route === "doe" ? <Doe /> : <FlowRun />}
      </Suspense>
      <AlarmBell route={route} />
      <Xiaotong route={route} />
      <ControlCard route={route} />
      {lock ? <><LockScreen lock={lock} /><ShellStrip /></> : null}
    </div>
  );
}
