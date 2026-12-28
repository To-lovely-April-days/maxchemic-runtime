import { useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import { useLive } from "../../api/live";
import type { AlarmDto, DeviceDto, TagDto } from "../../api/types";
import { displayOf, type Canvas } from "../../canvas/archive";
import { readZones, zoneAt, zoneLabel } from "../../canvas/zones";
import { tagLook } from "../../app/format";
import { t as tt } from "../../i18n";
import { viewDevice } from "../canvas/model";
import { autoLayout, isLayout, label, pickMain, shownTags, type Shown } from "../canvas/DeviceNode";
import { allTagsOf, STATE_WORD } from "../canvas/panel/common";

/**
 * 大屏中间的 3D 现场。画的那一页是静态的 web/public/cockpit/stage.html（three.js，按设备清单自己搭场景、排读数），
 * 这里只管把真数据交给它：设备清单（工艺画布上的设备，按工艺区排）载入时给一次，读数和状态每变一次给一次。
 * 约定：window.mcCockpit = { scene: { devices }, rev, live }，那一页自己来取（同源的 iframe）。
 * - 读数就是每台设备在设备面板「画布上显示」里勾的那几个，主读数、排法也照那里选的（没选过按画布的自动规则）；
 * - 过期、断了的值是灰的（tagLook），在报警的读数带报警色，设备没连上、在报警时写一句为什么；
 * - 设备库里有 3D 模型的种类用它的模型，没有的画成通用机箱（不找一个样子差不多的冒充）。
 */

export type Tpl = "line" | "hood" | "cell" | "room";
export const TPLS: { key: Tpl; name: string; hint: string }[] = [
  { key: "line", name: "一字流水线", hint: "设备沿一面墙排开，多了往前加排" },
  { key: "hood", name: "一排通风橱", hint: "一个工艺区一个通风橱" },
  { key: "cell", name: "工作站单元", hint: "前后两排装在一个机柜里" },
  { key: "room", name: "整间实验室", hint: "设备沿三面墙摆一圈，矮的上岛台" },
];

/** 驱动类型 → 3D 模型。只写确实是这种设备的；别的走通用机箱。 */
const KIND: Record<string, string> = {
  TwoLiquidOneGasFeedSystem_ModbusRTU: "feed",
  PeristalticPumps_ModbusTCP: "pump",          // 驱动名叫蠕动泵，实际是 HT-CFP100 柱塞泵
  JingRuiPump_ModbusRTU: "pump",               // 精睿柱塞泵。pump 是一台台式柱塞泵的样子，不是照哪个牌子建的，两种柱塞泵都用它
  HighTempFurnace_ModbusRTU: "furnace",
  SiliconCarbideChip_ModbusRTU: "sic",
};

export type SceneDevice = { id: string; name: string; kind: string; zone: string };
type Reading = [string, string, string, string];
type LiveDevice = { lay: string; t: Reading[]; note: string; sev: "" | "w" | "r" | "x"; look: boolean };
type Cockpit = { scene: { devices: SceneDevice[] }; rev: number; live: Record<string, LiveDevice> };

function cockpit(): Cockpit {
  const w = window as unknown as { mcCockpit?: Cockpit };
  return (w.mcCockpit ??= { scene: { devices: [] }, rev: 0, live: {} });
}

/** 工艺画布上的设备，按工艺区（先行后列）再按从左到右排；没分工艺区的 zone 是空的。 */
export function sceneDevices(c: Canvas): SceneDevice[] {
  const z = readZones(c);
  const list = c.devices.map((d) => viewDevice(c, d)).filter((d) => d.id)
    .map((d) => ({ d, cell: z ? zoneAt(z, d.x + d.width / 2, d.y + d.height / 2) : 0 }));
  list.sort((a, b) => a.cell - b.cell || a.d.x - b.d.x || a.d.y - b.d.y);
  return list.map(({ d, cell }) => ({ id: d.id, name: d.name, kind: KIND[d.typeName] ?? "generic", zone: z ? zoneLabel(z, cell) : "" }));
}

const rank = (a: AlarmDto) => (a.priority === "Critical" ? 0 : a.priority === "Warning" ? 1 : 2);
export const activeAlarm = (a: AlarmDto) => (a.state === "ActiveUnacked" || a.state === "ActiveAcked") && !a.shelved;

function liveOf(devs: SceneDevice[], canvas: Canvas, devices: DeviceDto[], tags: Record<string, TagDto>, alarms: AlarmDto[], lost: boolean, look: Set<string>): Record<string, LiveDevice> {
  const out: Record<string, LiveDevice> = {};
  const act = alarms.filter(activeAlarm).sort((a, b) => rank(a) - rank(b));
  for (const d of devs) {
    const live = devices.find((x) => x.id === d.id);
    const disp = displayOf(canvas, d.id);
    const shown: Shown[] = live ? shownTags(allTagsOf(d.id, tags, live), disp.selected).map((t) => ({ tag: t, ...tagLook(t, lost) })) : [];
    const main = pickMain(shown, disp.main);
    const ordered = main ? [main, ...shown.filter((s) => s !== main)] : shown;
    const down = !live || live.state === "Disconnected" || live.state === "Faulted";
    const mine = act.filter((a) => a.deviceId === d.id);
    const t: Reading[] = ordered.map((s) => {
      const a = mine.find((x) => x.tag === s.tag.tag);
      const cls = down || s.color !== "var(--text)" ? "x" : a ? (a.priority === "Critical" ? "r" : a.priority === "Warning" ? "w" : "") : "";
      return [label(s.tag), s.text, s.tag.unit ?? "", cls];
    });
    const stale = shown.map((s) => s.note).find((n) => n && n !== "模拟") ?? null;
    let note = "", sev: LiveDevice["sev"] = "";
    if (!live) { note = "Runtime 里没有这台设备"; sev = "x"; }
    else if (live.state !== "Connected") { note = STATE_WORD[live.state] ?? live.state; sev = live.state === "Faulted" ? "r" : "w"; }
    else if (mine.length && mine[0].priority !== "Info") { note = mine[0].title; sev = mine[0].priority === "Critical" ? "r" : "w"; }
    else if (stale) { note = stale; sev = "x"; }
    out[d.id] = { lay: isLayout(disp.layout) ? disp.layout : autoLayout(shown, disp.main), t, note: tt(note), sev, look: look.has(d.id) };
  }
  return out;
}

/** 读数、状态一变就交给场景（不画东西）。单独一个组件：读数每 250 ms 来一批，只让它自己重算。 */
function Feed({ devs, canvas, lost, look }: { devs: SceneDevice[]; canvas: Canvas; lost: boolean; look: Set<string> }) {
  const devices = useLive((s) => s.devices);
  const tags = useLive((s) => s.tags);
  const alarms = useLive((s) => s.alarms);
  const last = useRef("");
  useEffect(() => {
    const live = liveOf(devs, canvas, devices, tags, alarms, lost, look);
    const json = JSON.stringify(live);
    if (json === last.current) return;
    last.current = json;
    const c = cockpit();
    c.live = live;
    c.rev++;
  }, [devs, canvas, devices, tags, alarms, lost, look]);
  return null;
}

/**
 * 场景那一层（铺满整页，面板压在它上面）。pad：四边被面板盖住多宽（左、右、上、下，像素），场景只往中间剩下的那块里排。
 */
export function Scene({ canvas, tpl, lost, look, pad }: { canvas: Canvas | null; tpl: Tpl; lost: boolean; look: Set<string>; pad: string }) {
  const devs = useMemo(() => (canvas ? sceneDevices(canvas) : []), [canvas]);
  // 清单或场景换了：整页重新载入（场景是按清单一次搭好的）
  const key = useMemo(() => tpl + "|" + JSON.stringify(devs), [tpl, devs]);
  const [ready, setReady] = useState("");
  const frame = useRef<HTMLIFrameElement>(null);
  useLayoutEffect(() => {
    const c = cockpit();
    c.scene = { devices: devs };
    setReady(key);
  }, [key, devs]);
  // 面板盖住多宽变了：告诉场景重新取景
  useEffect(() => {
    const f = frame.current;
    if (!f || f.dataset.pad === pad) return;
    f.dataset.pad = pad;
    try { f.contentWindow?.dispatchEvent(new Event("resize")); } catch { /* 还没载入 */ }
  }, [pad, ready]);
  if (!canvas || !devs.length) {
    return (
      <div className="wbg">
        <div className="none"><span className="ms line" aria-hidden="true">{"view_in_ar"}</span>{tt(canvas ? "这个项目的工艺画布上还没有设备" : "找不到部署着的项目的工艺画布")}</div>
      </div>
    );
  }
  return (
    <div className="wbg">
      {ready === key ? <iframe ref={frame} key={key} title={tt("实验室现场")} data-pad={pad} src={`/cockpit/stage.html?tpl=${tpl}&stage=dark&bg=0D0F13`} /> : null}
      <Feed devs={devs} canvas={canvas} lost={lost} look={look} />
    </div>
  );
}
