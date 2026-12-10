import { useEffect, useMemo, useState } from "react";
import { api } from "../../api/rest";
import { useLive } from "../../api/live";
import type { DeviceTypeDto, DriversDto } from "../../api/types";
import { css } from "../../design/css";
import { t as tt } from "../../i18n";
import { NotYet, Section , AdminOnly } from "./ui";
import { can, P, roleWhy, useMe } from "../../app/permissions";

/**
 * 设置 · 设备驱动（画板 Helm-SetDrivers）：插件目录里加载上的驱动（一个插件程序集一行）、各管哪些设备、
 * 现在配了几台、几台连着；没加载上的插件和原因。装 / 更新 / 停用驱动还没做（要换插件目录里的文件、重启 Runtime）。
 */
const COLS = "minmax(0,1.3fr) 90px minmax(0,1.6fr) 170px";

export function Drivers() {
  const [d, setD] = useState<DriversDto | null>(null);
  const [err, setErr] = useState<string | null>(null);
  const devices = useLive((s) => s.devices);
  const me = useMe();
  const canSee = can(P.SystemSettings, me);
  const seeWhy = roleWhy(P.SystemSettings, me) ?? "";
  useEffect(() => { if (canSee) api.drivers().then(setD, (e: Error) => setErr(e.message)); }, [canSee]);

  const groups = useMemo(() => {
    const m = new Map<string, DeviceTypeDto[]>();
    for (const t of d?.types ?? []) m.set(t.assembly, [...(m.get(t.assembly) ?? []), t]);
    return [...m.entries()];
  }, [d]);

  if (!canSee) return <AdminOnly why={seeWhy} />;
  if (!d) return <div style={css("padding: 22px 0; color: var(--muted)")}>{err ? tt("读不到：") + err : tt("在读…")}</div>;
  const used = groups.filter(([, ts]) => devices.some((x) => ts.some((t) => t.typeName === x.typeName))).length;

  return (
    <>
      <Section title="已装的驱动插件" note={tt(`${groups.length} 个 · ${used} 个有设备在用 · 目录 `) }>
        <div className="mono" style={css("font-size: 11.5px; color: var(--muted); margin: -4px 0 10px")}>{d.pluginPath}</div>
        <div style={{ ...css("display: grid; gap: 14px; padding-bottom: 8px; font-size: 12px; color: var(--muted); border-bottom: 1px solid var(--line)"), gridTemplateColumns: COLS }}>
          <span>{tt("驱动")}</span><span>{tt("版本")}</span><span>{tt("管哪些设备")}</span><span>{tt("状态")}</span>
        </div>
        {groups.map(([asm, ts]) => {
          const mine = devices.filter((x) => ts.some((t) => t.typeName === x.typeName));
          const online = mine.filter((x) => x.state === "Connected").length;
          const makers = [...new Set(ts.map((t) => t.manufacturer).filter(Boolean))];
          const [dot, text] = !mine.length ? ["#C9CDD4", "已加载 · 没有设备用它"]
            : online === mine.length ? ["#1D9E75", `已加载 · ${online} 台连着`]
            : online ? ["#BA7517", `已加载 · ${online} / ${mine.length} 台连着`] : ["#BA7517", `已加载 · ${mine.length} 台都没连上`];
          return (
            <div key={asm} style={{ ...css("display: grid; gap: 14px; align-items: center; padding: 12px 0; border-bottom: 1px solid var(--line-soft); font-size: 13px"), gridTemplateColumns: COLS }}>
              <div style={css("display: flex; align-items: center; gap: 12px; min-width: 0")}>
                <span style={css("width: 34px; height: 34px; border-radius: 10px; background: var(--track); display: inline-flex; align-items: center; justify-content: center; flex: none")}>
                  <span className="ms line" aria-hidden="true" style={css("font-size: 18px; color: #16181D;")}>{"extension"}</span>
                </span>
                <div style={css("min-width: 0")}>
                  <div style={css("font-weight: 600; overflow-wrap: anywhere")}>{asm}</div>
                  <div className="mono" style={css("font-size: 11px; color: var(--muted)")}>{makers.join(" · ") || "—"}</div>
                </div>
              </div>
              <span className="mono" style={css("font-size: 12.5px")}>{ts[0].assemblyVersion ?? "—"}</span>
              <span style={css("font-size: 12.5px; color: var(--text-2)")}>{ts.map((t) => t.name).join("、")}</span>
              <span style={css("display: inline-flex; align-items: center; gap: 6px; font-size: 12.5px")}>
                <span style={{ ...css("width: 8px; height: 8px; border-radius: 50%; flex: none"), background: dot }}></span>
                {tt(text)}
              </span>
            </div>
          );
        })}
        {d.errors.map((e) => (
          <div key={e.file} style={{ ...css("display: grid; gap: 14px; align-items: center; padding: 12px 0; border-bottom: 1px solid var(--line-soft); font-size: 13px"), gridTemplateColumns: COLS }}>
            <div style={css("display: flex; align-items: center; gap: 12px; min-width: 0")}>
              <span style={css("width: 34px; height: 34px; border-radius: 10px; background: var(--amber-wash); display: inline-flex; align-items: center; justify-content: center; flex: none")}>
                <span className="ms line" aria-hidden="true" style={css("font-size: 18px; color: #BA7517;")}>{"extension_off"}</span>
              </span>
              <div style={css("font-weight: 600; min-width: 0; overflow-wrap: anywhere")}>{e.file}</div>
            </div>
            <span className="mono" style={css("font-size: 12.5px")}>{"—"}</span>
            <span style={css("font-size: 12.5px; color: #BA7517")}>{e.error}</span>
            <span style={css("display: inline-flex; align-items: center; gap: 6px; font-size: 12.5px; color: #BA7517")}>
              <span style={css("width: 8px; height: 8px; border-radius: 50%; background: #BA7517; flex: none")}></span>
              {tt("没加载上")}
            </span>
          </div>
        ))}
        {!groups.length && !d.errors.length ? <div className="muted" style={css("padding: 12px 0")}>{tt("插件目录里没有驱动")}</div> : null}
      </Section>
      <div style={css("margin-top: 18px; padding: 12px 14px; border-radius: 12px; background: var(--well); font-size: 12.5px; color: var(--text-2); line-height: 1.7")}>
        <b>{tt("驱动怎么来")}</b>
        <div>{tt("每种设备的通讯协议做成一个驱动插件（dll），放进上面的插件目录，重启 Runtime 后加载，设备就出现在工艺设计左边的设备库里。")}</div>
        <div>{tt("少了哪种设备的驱动，联系技术支持。")}</div>
      </div>
      <div style={css("display: flex; align-items: center; gap: 12px; margin-top: 16px; padding-top: 12px; border-top: 1px solid var(--line-soft)")}>
        <NotYet>{tt("在这里装、更新、停用驱动还没做：现在要把插件文件放进插件目录，再重启 Runtime。")}</NotYet>
        <span style={css("flex: 1")}></span>
        <button type="button" className="btn line" disabled title={tt("还没做")} style={css("opacity: .45")}>
          <span className="ms" aria-hidden="true" style={css("font-size: 18px;")}>{"sync"}</span>{tt("检查更新")}
        </button>
        <button type="button" className="btn primary" disabled title={tt("还没做")} style={css("background: var(--text); opacity: .45")}>
          <span className="ms" aria-hidden="true" style={css("font-size: 18px;")}>{"upload_file"}</span>{tt("装驱动插件…")}
        </button>
      </div>
    </>
  );
}
