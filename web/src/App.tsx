import { css } from "./design/css";
import { TopBar } from "./app/TopBar";
import { currentUser, useRoute } from "./app/router";
import { Login } from "./pages/Login";
import { Projects } from "./pages/Projects";
import { ProcessCanvas } from "./pages/ProcessCanvas";
import { FlowRun } from "./pages/FlowRun";
import { FlowDesigner } from "./pages/FlowDesigner";
import { Alarms } from "./pages/Alarms";
import { AlarmBell } from "./app/AlarmBell";
import { ControlCard } from "./app/ControlCard";
import { useRuntimeLost } from "./api/live";

/** 应用框架：顶栏 + 当前页面。没登录先去登录页。和 Runtime 失联时整页顶部出横幅（读数可能是旧的）。 */
export default function App() {
  const route = useRoute();
  const lost = useRuntimeLost();
  if (route === "login" || !currentUser()) return <Login />;

  return (
    <div style={css("height: 100vh; min-width: 1280px; overflow: hidden; background: var(--bg); color: var(--text); font-family: Poppins, 'Noto Sans SC', system-ui, sans-serif; font-size: 13px; line-height: 1.45; font-variant-numeric: tabular-nums; display: flex; flex-direction: column")}>
      <TopBar route={route} />
      {lost ? (
        <div role="alert" style={css("flex: none; display: flex; align-items: center; gap: 8px; padding: 8px 24px; background: var(--amber-wash); color: var(--amber-deep); font-size: 12.5px; border-bottom: 1px solid var(--line)")}>
          <span className="ms" aria-hidden="true" style={css("font-size: 18px")}>{"link_off"}</span>
          和 Runtime 失联了：下面的读数和状态可能是旧的，正在重新连接
        </div>
      ) : null}
      {route === "projects" ? <Projects /> : route === "canvas" ? <ProcessCanvas /> : route === "flow" ? <FlowDesigner /> : route === "alarms" ? <Alarms /> : <FlowRun />}
      <AlarmBell route={route} />
      <ControlCard route={route} />
    </div>
  );
}
