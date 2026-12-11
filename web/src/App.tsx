import { css } from "./design/css";
import { TopBar } from "./app/TopBar";
import { useRoute } from "./app/router";
import { Users } from "./pages/Users";
import { Audit } from "./pages/Audit";
import { History } from "./pages/History";
import { Data } from "./pages/Data";
import { BigScreen } from "./pages/BigScreen";
import { Settings } from "./pages/Settings";
import { FlowDiff } from "./pages/FlowDiff";
import { Interlocks } from "./pages/Interlocks";
import { refreshSettings, useSettings } from "./app/settings";
import { LockScreen, useIdleLock, useLocked } from "./app/lock";
import { useMe, refreshMe } from "./app/permissions";
import { useEffect } from "react";
import { Login } from "./pages/Login";
import { Projects } from "./pages/Projects";
import { ProcessCanvas } from "./pages/ProcessCanvas";
import { FlowRun } from "./pages/FlowRun";
import { FlowDesigner } from "./pages/FlowDesigner";
import { Samples } from "./pages/Samples";
import { Kinetics } from "./pages/Kinetics";
import { Schedule } from "./pages/Schedule";
import { Alarms } from "./pages/Alarms";
import { Queue } from "./pages/Queue";
import { Materials } from "./pages/Materials";
import { Doe } from "./pages/Doe";
import { AlarmBell } from "./app/AlarmBell";
import { Xiaotong } from "./app/Xiaotong";
import { ControlCard } from "./app/ControlCard";
import { useRuntimeLost } from "./api/live";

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
  useEffect(() => {
    if (!inside) return;
    void refreshMe();
    void refreshSettings();
    const h = setInterval(() => { void refreshMe(); void refreshSettings(); }, 60000);
    const focus = () => void refreshMe();
    window.addEventListener("focus", focus);
    return () => { clearInterval(h); window.removeEventListener("focus", focus); };
  }, [inside]);
  if (!inside) return <Login />;
  if (route === "screen") {
    return (
      <>
        <BigScreen />
        {lock ? <LockScreen lock={lock} /> : null}
      </>
    );
  }

  return (
    <div style={css("height: 100vh; min-width: 1280px; overflow: hidden; background: var(--bg); color: var(--text); font-family: Poppins, 'Noto Sans SC', system-ui, sans-serif; font-size: 13px; line-height: 1.45; font-variant-numeric: tabular-nums; display: flex; flex-direction: column")}>
      <TopBar route={route} />
      {lost ? (
        <div role="alert" style={css("flex: none; display: flex; align-items: center; gap: 8px; padding: 8px 24px; background: var(--amber-wash); color: var(--amber-deep); font-size: 12.5px; border-bottom: 1px solid var(--line)")}>
          <span className="ms" aria-hidden="true" style={css("font-size: 18px")}>{"link_off"}</span>
          和 Runtime 失联了：下面的读数和状态可能是旧的，正在重新连接
        </div>
      ) : null}
      {route === "projects" ? <Projects /> : route === "canvas" ? <ProcessCanvas /> : route === "flow" ? <FlowDesigner /> : route === "alarms" ? <Alarms />
        : route === "users" ? <Users /> : route === "audit" ? <Audit /> : route === "history" ? <History /> : route === "data" ? <Data /> : route === "settings" ? <Settings /> : route === "flowdiff" ? <FlowDiff /> : route === "interlocks" ? <Interlocks /> : route === "queue" ? <Queue /> : route === "materials" ? <Materials /> : route === "sched" ? <Schedule /> : route === "samples" ? <Samples /> : route === "kinetics" ? <Kinetics /> : route === "doe" ? <Doe /> : <FlowRun />}
      <AlarmBell route={route} />
      <Xiaotong route={route} />
      <ControlCard route={route} />
      {lock ? <LockScreen lock={lock} /> : null}
    </div>
  );
}
