import { useEffect, useState } from "react";
import { css } from "../design/css";
import { t as tt } from "../i18n";
import { api } from "../api/rest";
import { go, signIn } from "../app/router";

/**
 * 登录（设计稿 Helm-Login）。
 * Runtime 还没有账号系统（架构 4.10），所以现在不校验密码：只记住是谁在用，页面上写明了。
 * 设计稿上的「刷工牌登录」「忘了密码」、窗口的最小化 / 关闭在网页里做不了，去掉了。
 */
export function Login() {
  const [name, setName] = useState("");
  const [password, setPassword] = useState("");
  const [show, setShow] = useState(false);
  const [version, setVersion] = useState<string | null>(null);
  const [focus, setFocus] = useState<"name" | "password" | null>("name");

  useEffect(() => {
    api.status().then((s) => setVersion(s.version), () => setVersion(null));
  }, []);

  const submit = () => {
    if (!name.trim()) return;
    signIn(name.trim());
    go("projects");
  };

  const line = (on: boolean) => (on ? "border-bottom: 1.5px solid #16181D" : "border-bottom: 1px solid #DADDE3");

  return (
    <div style={css("min-height: 100vh; display: flex; align-items: center; justify-content: center; background: var(--bg); padding: 24px")}>
      <div style={css("position: relative; width: 960px; max-width: 100%; height: 600px; overflow: hidden; background: #FFFFFF; color: #16181D; border-radius: 14px; box-shadow: 0 0 0 1px #E2E4E9; font-family: Poppins, 'Noto Sans SC', system-ui, sans-serif; font-size: 13px; line-height: 1.45; font-variant-numeric: tabular-nums")}>
        <img src="/design/robot-arm.jpg" alt="" aria-hidden="true" style={css("position: absolute; right: -40px; top: -10px; height: 640px; filter: grayscale(1); mix-blend-mode: multiply; opacity: .09; pointer-events: none")} />
        <form
          onSubmit={(e) => { e.preventDefault(); submit(); }}
          style={css("position: absolute; left: 0; right: 0; top: 0; bottom: 52px; display: flex; flex-direction: column; align-items: center; justify-content: center")}
        >
          <div style={css("width: 340px")}>
            <div style={css("display: flex; align-items: center; justify-content: center; gap: 14px")}>
              <img src="/design/logo-htlab.svg" alt="HTLAB" style={css("height: 34px")} />
              <span style={css("width: 1px; height: 22px; background: #DADDE3")}></span>
              <span style={css("font-family: Poppins, sans-serif; font-size: 15px; font-weight: 600; letter-spacing: .2em; color: #16181D")}>{"AEVUM LABYREX"}</span>
            </div>
            <div style={css("text-align: center; font-size: 19px; font-weight: 600; color: #16181D; margin-top: 22px")}>{tt("智能流程控制系统")}</div>
            <label style={css("display: block; margin-top: 18px")}>
              <div style={css("font-size: 11.5px; color: #6B7280; padding-left: 32px")}>{tt("用户名")}</div>
              <div style={css(`display: flex; align-items: center; gap: 12px; height: 36px; ${line(focus === "name")}`)}>
                <span className="ms" aria-hidden="true" style={css(`font-size: 20px; color: ${focus === "name" ? "#16181D" : "#6B7280"};`)}>{"person"}</span>
                <input
                  autoFocus
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  onFocus={() => setFocus("name")}
                  onBlur={() => setFocus(null)}
                  autoComplete="username"
                  style={css("flex: 1; min-width: 0; border: 0; outline: 0; background: transparent; font: inherit; font-size: 14.5px; color: #16181D")}
                />
              </div>
            </label>
            <label style={css("display: block; margin-top: 18px")}>
              <div style={css("font-size: 11.5px; color: #6B7280; padding-left: 32px")}>{tt("密码")}</div>
              <div style={css(`display: flex; align-items: center; gap: 12px; height: 36px; ${line(focus === "password")}`)}>
                <span className="ms" aria-hidden="true" style={css(`font-size: 20px; color: ${focus === "password" ? "#16181D" : "#6B7280"};`)}>{"lock"}</span>
                <input
                  type={show ? "text" : "password"}
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  onFocus={() => setFocus("password")}
                  onBlur={() => setFocus(null)}
                  autoComplete="current-password"
                  style={css("flex: 1; min-width: 0; border: 0; outline: 0; background: transparent; font: inherit; font-size: 14.5px; color: #16181D")}
                />
                <button type="button" onClick={() => setShow(!show)} title={show ? tt("藏起密码") : tt("显示密码")} aria-label={show ? tt("藏起密码") : tt("显示密码")}>
                  <span className="ms" aria-hidden="true" style={css("font-size: 20px; color: #6B7280;")}>{show ? "visibility_off" : "visibility"}</span>
                </button>
              </div>
            </label>
            <button
              type="submit"
              disabled={!name.trim()}
              style={css(`width: 100%; height: 44px; margin-top: 28px; border-radius: 99px; background: #16181D; color: #fff; font-size: 14.5px; font-weight: 600; display: flex; align-items: center; justify-content: center; gap: 8px; opacity: ${name.trim() ? 1 : 0.4}`)}
            >
              {tt("登录")}
              <span className="ms" aria-hidden="true" style={css("font-size: 18px; color: #fff;")}>{"arrow_forward"}</span>
            </button>
            <div style={css("display: flex; align-items: center; justify-content: center; gap: 6px; margin-top: 14px; font-size: 12px; color: #6B7280")}>
              <span className="ms line" aria-hidden="true" style={css("font-size: 17px; color: #6B7280;")}>{"info"}</span>
              {tt("现在还没有账号系统：写上名字就能进，不校验密码")}
            </div>
          </div>
        </form>
        <div style={css("position: absolute; left: 0; right: 0; bottom: 0; height: 52px; background: #F7F8FA; border-top: 1px solid #E2E4E9; display: flex; align-items: center; padding: 0 24px; font-size: 12px; color: #6B7280")}>
          {`© 2026 AEVUM LABYREX ${tt("版本")} ${version ?? "—"}`}
          <span style={css("flex: 1")}></span>
          {version == null ? <span>{tt("连不上 Runtime")}</span> : null}
        </div>
      </div>
    </div>
  );
}
