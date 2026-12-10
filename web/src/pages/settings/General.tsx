import { useEffect, useState } from "react";
import { api } from "../../api/rest";
import { whenAt } from "../../app/format";
import { can, P, roleWhy, useMe } from "../../app/permissions";
import { setSettings, useSettings } from "../../app/settings";
import { css } from "../../design/css";
import { t as tt } from "../../i18n";
import { Box, NotYet, Row, Section, Seg } from "./ui";

/**
 * 设置 · 通用（画板 Helm-SetGeneral）。
 * 能改的（存在 Runtime 上，所有终端都跟着变）：时间 24 / 12 小时、工作站名字、没人动自动锁屏。
 * 界面只有中文、单位换算和小数位还没做，灰着；时区跟着电脑；现场 / 远程按连接自动判断。
 */
export function General() {
  const s = useSettings();
  const me = useMe();
  const editable = can(P.SystemSettings, me);
  const why = !editable ? roleWhy(P.SystemSettings, me) ?? "改设置要管理员" : me && !me.isField ? "设置只能在现场工作站改" : null;
  const [name, setName] = useState(s.stationName);
  const [err, setErr] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  useEffect(() => setName(s.stationName), [s.stationName]);

  const save = async (req: Parameters<typeof api.saveSettings>[0]) => {
    setBusy(true);
    setErr(null);
    try {
      setSettings(await api.saveSettings(req));
    } catch (e) {
      setErr((e as Error).message);
    } finally {
      setBusy(false);
    }
  };

  const pad = (n: number) => String(n).padStart(2, "0");
  const d = new Date();
  const offset = -d.getTimezoneOffset();
  const tz = `(UTC${offset >= 0 ? "+" : "−"}${pad(Math.floor(Math.abs(offset) / 60))}:${pad(Math.abs(offset) % 60)}) ${Intl.DateTimeFormat().resolvedOptions().timeZone}`;
  const h = d.getHours();
  const sample24 = `${pad(h)}:${pad(d.getMinutes())}`;
  const sample12 = `${h % 12 || 12}:${pad(d.getMinutes())} ${h < 12 ? "AM" : "PM"}`;
  const field = me?.isField ?? null;

  return (
    <>
      {err ? <div role="alert" style={css("margin-top: 14px; padding: 8px 12px; border-radius: 10px; background: var(--red-wash); color: var(--red); font-size: 12.5px")}>{err}</div> : null}
      <Section title="语言和地区">
        <Row name="界面语言" sub={tt("现在只有中文")}>
          <Seg width={240} value="zh" onPick={() => {}} options={[{ id: "zh", label: "中文" }, { id: "en", label: "English", disabled: true, why: "还没做：界面现在只有中文" }]} />
        </Row>
        <Row name="时间" sub={tt("所有终端都跟着变（别的终端最多 1 min 后跟上）；曲线的横轴、大屏的时钟还是 24 小时")}>
          <Seg width={360} value={s.timeFormat} locked={why} onPick={(v) => !busy && void save({ timeFormat: v })}
            options={[{ id: "24h", label: `24 小时 · ${sample24}` }, { id: "12h", label: `12 小时 · ${sample12}` }]} />
        </Row>
        <Row name="日期">
          <Seg width={420} value="iso" onPick={() => {}} options={[
            { id: "iso", label: `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}` },
            { id: "cn", label: `${d.getMonth() + 1}月${d.getDate()}日`, disabled: true, why: "还没做：日期的写法现在是固定的" },
            { id: "dmy", label: `${pad(d.getDate())}/${pad(d.getMonth() + 1)}/${d.getFullYear()}`, disabled: true, why: "还没做：日期的写法现在是固定的" },
          ]} />
        </Row>
        <Row name="时区" sub={tt("跟着这台电脑的系统设置；运行记录按 Runtime 那台电脑的本地时间存")}>
          <Box>{tz}</Box>
        </Row>
      </Section>

      <Section title="单位" note={tt("还没做：现在按设备给的单位显示，不换算")}>
        <Row name="温度"><Box muted width={260}>{tt("按设备给的（多是 ℃）")}</Box></Row>
        <Row name="压力"><Box muted width={260}>{tt("按设备给的（Bar / MPa）")}</Box></Row>
        <Row name="流速"><Box muted width={260}>{tt("按设备给的（mL/min）")}</Box></Row>
        <Row name="小数位" sub={tt("读数显示几位")}>
          <div style={css("display: flex; align-items: center; gap: 10px")}>
            <Box muted width={200}>{tt("按数的大小自动定")}</Box>
            <NotYet>{tt("指定位数还没做")}</NotYet>
          </div>
        </Row>
      </Section>

      <Section title="这台电脑">
        <Row name="名字" sub={tt("出现在登录页和「关于」里")}>
          <div style={css("display: flex; align-items: center; gap: 10px")} title={why ? tt(why) : undefined}>
            <div className="pv" style={css("width: 300px")}>
              <input value={name} maxLength={40} disabled={!!why} aria-label={tt("这台工作站的名字")} onChange={(e) => setName(e.target.value)}
                onKeyDown={(e) => { if (e.key === "Enter" && name.trim() && name.trim() !== s.stationName) void save({ stationName: name }); }}
                style={css("font-family: inherit; font-weight: 400")} />
            </div>
            {!why && name.trim() !== s.stationName ? (
              <>
                <button type="button" className="btn primary" style={css("background: var(--text)")} disabled={busy || !name.trim()} onClick={() => void save({ stationName: name })}>{tt("保存")}</button>
                <button type="button" className="link" style={css("color: var(--muted)")} onClick={() => setName(s.stationName)}>{tt("不改了")}</button>
              </>
            ) : null}
          </div>
        </Row>
        <Row name="是现场还是远程" sub={tt("只有现场能控制设备、急停")}>
          <div style={css("display: flex; align-items: center; gap: 10px")}>
            <Box width={260}>{field == null ? "—" : field ? tt("现场工作站") : tt(`远程 · ${me?.where ?? ""}`)}</Box>
            <NotYet>{tt("按连到 Runtime 的地址自动判断（本机打开的是现场），这里改不了")}</NotYet>
          </div>
        </Row>
        <Row name="没人动自动锁屏" sub={tt("锁屏时流程照常跑；用观察员账号登录的大屏不锁")}>
          <Seg width={360} value={s.autoLockMinutes} locked={why} onPick={(v) => !busy && void save({ autoLockMinutes: v })}
            options={[{ id: 5, label: "5 min" }, { id: 10, label: "10 min" }, { id: 30, label: "30 min" }, { id: 0, label: "不锁" }]} />
        </Row>
      </Section>
      <div style={css("font-size: 11.5px; color: var(--faint); margin-top: 14px")}>
        {s.updatedAt ? tt(`上次改：${s.updatedBy ?? "?"} · ${whenAt(s.updatedAt)}`) : tt("还没改过，用的是默认设置")}
        {why ? ` · ${tt(why)}` : ""}
      </div>
    </>
  );
}
