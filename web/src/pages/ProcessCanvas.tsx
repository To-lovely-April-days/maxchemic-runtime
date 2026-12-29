import { joinZones, makeZones, readZones, setZones, splitZone, zoneAt, zoneLabel, zoneMismatch, zoneRoot } from "../canvas/zones";
import { ZoneMenu, ZonesPanel, type ZoneMenuAt } from "./canvas/ZonesPanel";
import { useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { css } from "../design/css";
import { t as tt } from "../i18n";
import { api, ApiError } from "../api/rest";
import { setRun, useActiveRuns, useLive } from "../api/live";
import { TERMINAL, type DeploymentDto, type DeviceTypeDto, type FlowRunState, type ProjectSummaryDto } from "../api/types";
import { go, goCanvas, useRouteParam } from "../app/router";
import { clock, when } from "../app/format";
import {
  addDevice, addLoop, addPipe, asNewProject, loopsUsingDevice, moveDevice, readCanvas, removeDevice, removeLoop, removePipe, renameDevice, resizeDevice, rotatePipe,
  setDeviceParams, setDisplay, stepsUsingDevice, stepsUsingLoop, updateLoop, updatePipe, writeCanvas, type Canvas, type PipeKind, type Raw,
} from "../canvas/archive";
import { viewLoop } from "../canvas/loops";
import { useLoopLive } from "../canvas/loopLive";
import { LoopsPanel } from "./canvas/LoopsPanel";
import { Library } from "./canvas/Library";
import { Stage, type DeviceDrop, type StageHandle } from "./canvas/Stage";
import { PipePalette } from "./canvas/PipePalette";
import { DeviceInspector, Hints, PipeInspector } from "./canvas/Inspector";
import { PIPE_SIZE, viewDevice, viewPipe, type Sel } from "./canvas/model";
import { DevicePanel, type PanelTab } from "./canvas/panel/DevicePanel";
import { typeOf } from "./canvas/panel/common";
import { Lock, useControl } from "../app/control";
import { StopRunDialog } from "./run/StopDialog";

/**
 * 工艺画布（#/canvas/<项目>，画板 Helm-Brand「工艺设计器」和 Helm-MixCanvas）：编辑一个项目的工艺画布。
 * #/canvas 不带项目时打开当前部署的项目。
 * 改动都经过 src/canvas/archive.ts（只换 CanvasDesign 里的设备 / 管道 / 显示名，流程部分原样写回）；撤销 / 重做存旧的 Canvas 对象。
 * 只有部署着的项目显示实时读数，而且只给 Runtime 里有的设备显示。
 */

const RUN_WORD: Partial<Record<FlowRunState, string>> = {
  Starting: "正在开始", Running: "已运行", Pausing: "正在暂停", Paused: "暂停中 · 已运行", Resuming: "正在继续",
  Stopping: "正在停止", Recovering: "正在恢复",
};

function hms(ms: number) {
  const s = Math.max(0, Math.floor(ms / 1000));
  const p = (x: number) => String(x).padStart(2, "0");
  return `${p(Math.floor(s / 3600))}:${p(Math.floor(s / 60) % 60)}:${p(s % 60)}`;
}

function message(e: unknown) {
  return e instanceof ApiError || e instanceof Error ? e.message : String(e);
}

function today() {
  const d = new Date();
  const p = (x: number) => String(x).padStart(2, "0");
  return `${d.getFullYear()}${p(d.getMonth() + 1)}${p(d.getDate())}`;
}

/**
 * 没保存就被顶栏切走（这页拦不住顶栏）时，画布的改动先放在这里；回到同一个项目时接着用。
 * 只留画布部分：回来时流程部分用重新读到的存档（流程设计器可能已经改过流程）。刷新页面就没了（关页面前会提醒）。
 */
const drafts = new Map<string, Canvas>();

function Center({ children }: { children: ReactNode }) {
  return <main className="page" style={css("flex: 1 1 auto; min-height: 0; align-items: center; justify-content: center")}>{children}</main>;
}

function Notice({ icon, head, text, children }: { icon: string; head: string; text?: string; children?: ReactNode }) {
  return (
    <Center>
      <section className="card" style={css("display: flex; flex-direction: column; align-items: center; gap: 12px; padding: 32px 40px; max-width: 480px; text-align: center")}>
        <span className="ms line" aria-hidden="true" style={css("font-size: 32px; color: var(--faint)")}>{icon}</span>
        <div style={css("font-size: 16px; font-weight: 600")}>{head}</div>
        {text ? <div className="muted">{text}</div> : null}
        {children}
      </section>
    </Center>
  );
}

async function createNew(): Promise<string> {
  const r = await api.createProject(`新建项目_${today()}`);
  return r.id;
}

export function ProcessCanvas() {
  const routeId = useRouteParam();
  const [deployedId, setDeployedId] = useState<string | null | undefined>(undefined);
  const [findError, setFindError] = useState<string | null>(null);
  const whyNew = useControl().whyEdit;
  const [creating, setCreating] = useState(false);

  useEffect(() => {
    if (routeId) return;
    setDeployedId(undefined);
    setFindError(null);
    api.projects().then(
      (list) => setDeployedId(list.find((p) => p.deployed)?.id ?? null),
      (e) => setFindError(message(e)),
    );
  }, [routeId]);

  const id = routeId ?? deployedId;
  if (!routeId && findError) {
    return (
      <Notice icon="link_off" head={tt("项目列表读不出来")} text={findError}>
        <button type="button" className="btn line" onClick={() => location.reload()}>{tt("再试一次")}</button>
      </Notice>
    );
  }
  if (id === undefined) return <Center><div className="muted">{tt("正在找当前部署的项目…")}</div></Center>;
  if (id === null) {
    const create = async () => {
      setCreating(true);
      try {
        goCanvas(await createNew());
      } catch (e) {
        setFindError(`没能新建：${message(e)}`);
      } finally {
        setCreating(false);
      }
    };
    return (
      <Notice icon="account_tree" head={tt("还没有部署项目")} text={tt("新建一个项目开始画工艺，或者去「我的项目」打开一个。")}>
        <div style={css("display: flex; gap: 10px")}>
          <button type="button" className="btn line" disabled={creating || !!whyNew} title={whyNew ? tt(whyNew) : undefined} style={css(whyNew ? "opacity: .6" : undefined)} onClick={() => void create()}>
            <span className="ms" aria-hidden="true">{whyNew ? "lock" : "note_add"}</span>
            {creating ? tt("正在新建…") : tt("新建项目")}
          </button>
          <button type="button" className="btn primary" onClick={() => go("projects")}>
            <span className="ms" aria-hidden="true">{"folder_open"}</span>
            {tt("去我的项目")}
          </button>
        </div>
      </Notice>
    );
  }
  return <Editor key={id} id={id} />;
}

type Ed = { doc: Raw; canvas: Canvas; past: Canvas[]; future: Canvas[]; lastKey: string | null; lastAt: number };
/** deployedDevices：这个项目正部署着时，部署下去的那一版画布上的设备（画布上后来删掉的也在里面）；没部署是空的 */
type Info = { summary: ProjectSummaryDto | null; deployment: DeploymentDto | null; deployedDevices: { id: string; name: string }[] };
type Busy = "save" | "saveAs" | "new" | "start" | "pause" | "stop" | "leave" | null;

function Editor({ id }: { id: string }) {
  const [ed, setEdState] = useState<Ed | null>(null);
  /** 最新的编辑状态（同一个事件里连着改两次也不会互相盖掉） */
  const edRef = useRef<Ed | null>(null);
  const setEd = useCallback((next: Ed | null | ((e: Ed | null) => Ed | null)) => {
    const v = typeof next === "function" ? next(edRef.current) : next;
    edRef.current = v;
    setEdState(v);
  }, []);
  const [saved, setSaved] = useState<Canvas | null>(null);
  const [savedAt, setSavedAt] = useState<Date | null>(null);
  // 控制权：存项目只有现场能做；开启（部署 + 开始）、暂停、停止要有控制权
  const control = useControl();
  const whyEdit = control.whyEdit;
  const [restored, setRestored] = useState(false);
  const [info, setInfo] = useState<Info | null>(null);
  const [loadError, setLoadError] = useState<{ text: string; missing: boolean } | null>(null);
  /** 拖动中的画布（还没记进撤销） */
  const [draft, setDraft] = useState<Canvas | null>(null);
  const draftRef = useRef<Canvas | null>(null);
  const [sel, setSel] = useState<Sel>(null);
  const [types, setTypes] = useState<DeviceTypeDto[] | null>(null);
  const [typesError, setTypesError] = useState<string | null>(null);
  const [libOpen, setLibOpen] = useState(true);
  const [paletteOpen, setPaletteOpen] = useState(true);
  const [zonesOpen, setZonesOpen] = useState(false);
  const [zoneMenu, setZoneMenu] = useState<ZoneMenuAt | null>(null);
  const closeZoneMenu = useCallback(() => setZoneMenu(null), []);
  const [zoom, setZoom] = useState(1);
  const [fitKey, setFitKey] = useState(0);
  const [busy, setBusy] = useState<Busy>(null);
  const [actionError, setActionError] = useState<string | null>(null);
  const [deployProblems, setDeployProblems] = useState<DeploymentDto | null>(null);
  const [leaving, setLeaving] = useState<{ label: string; go: () => void | Promise<void> } | null>(null);
  const [confirmDel, setConfirmDel] = useState<{ id: string; name: string; steps: string[]; loops: string[]; connected: boolean } | null>(null);
  const [loopsOpen, setLoopsOpen] = useState(false);
  const [confirmDeploy, setConfirmDeploy] = useState(false);
  const [saveAs, setSaveAs] = useState<string | null>(null);
  /** 打开着的设备面板 */
  const [panel, setPanel] = useState<{ id: string; tab: PanelTab } | null>(null);
  const savedThisSession = useRef(false);
  const discard = useRef(false);
  const stage = useRef<StageHandle | null>(null);
  // 这个项目在跑的那次（几个实验同时跑时，别的项目在跑不影响这一页）
  const activeRuns = useActiveRuns();
  const focused = useLive((s) => s.run);
  const archiveId = info?.summary?.archiveId ?? null;
  const run = archiveId ? (activeRuns.find((a) => a.projectId === archiveId) ?? (focused?.projectId === archiveId ? focused : null)) : null;
  const liveDevices = useLive((s) => s.devices);
  const [now, setNow] = useState(() => Date.now());

  // ---- 读 ----
  const loadInfo = useCallback(async () => {
    const [list, deployment] = await Promise.all([api.projects(), api.deployment()]);
    const summary = list.find((p) => p.id === id) ?? null;
    // 部署下去的那一版画布：用来认出「画布上删掉了、Runtime 里还连着」的设备。读不到只是少一句提示
    const deployedCanvas = summary?.deployed ? await api.deployedCanvas().catch(() => null) : null;
    setInfo({ summary, deployment, deployedDevices: (deployedCanvas?.devices ?? []).map((d) => ({ id: d.id, name: d.name })) });
  }, [id]);

  const load = useCallback(async () => {
    setLoadError(null);
    try {
      const [raw] = await Promise.all([api.project(id), loadInfo()]);
      const doc = (typeof raw === "string" ? JSON.parse(raw) : raw) as Raw;
      const fresh = readCanvas(doc);
      // 不在这里删：开发时 StrictMode 会读两遍；离开时（下面）再按有没有改动留下或删掉
      const kept = drafts.get(id);
      setEd({ doc, canvas: kept ?? fresh, past: [], future: [], lastKey: null, lastAt: 0 });
      setSaved(fresh);
      setRestored(!!kept);
    } catch (e) {
      setLoadError({ text: message(e), missing: e instanceof ApiError && e.status === 404 });
    }
  }, [id, loadInfo, setEd]);

  useEffect(() => {
    void load();
    api.deviceTypes().then(setTypes, (e) => setTypesError(message(e)));
  }, [load]);

  const dirty = !!ed && !!saved && ed.canvas !== saved;

  // 关页面 / 刷新前提醒；被顶栏切走时把改动留着
  useEffect(() => {
    if (!dirty) return;
    const h = (e: BeforeUnloadEvent) => {
      e.preventDefault();
      e.returnValue = "";
    };
    window.addEventListener("beforeunload", h);
    return () => window.removeEventListener("beforeunload", h);
  }, [dirty]);
  const keep = useRef<{ dirty: boolean; canvas: Canvas | null }>({ dirty: false, canvas: null });
  keep.current = { dirty, canvas: ed?.canvas ?? null };
  useEffect(() => () => {
    if (!keep.current.canvas) return; // 还没读完（StrictMode 的假卸载也在这时候）
    if (!discard.current && keep.current.dirty) drafts.set(id, keep.current.canvas);
    else drafts.delete(id);
  }, [id]);

  const active = run != null && !TERMINAL.includes(run.state);
  useEffect(() => {
    if (!active) return;
    const t = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(t);
  }, [active]);

  // ---- 改 ----
  /** 记一步撤销。key 相同、隔得很近的连续改动（方向键一下一下挪）算一步。 */
  const apply = useCallback((fn: (c: Canvas) => Canvas | null, key?: string) => {
    setEd((e) => {
      if (!e) return e;
      const next = fn(e.canvas);
      if (!next || next === e.canvas) return e;
      const t = Date.now();
      const merge = !!key && e.lastKey === key && t - e.lastAt < 1000;
      return { ...e, canvas: next, past: merge ? e.past : [...e.past, e.canvas].slice(-200), future: [], lastKey: key ?? null, lastAt: t };
    });
  }, [setEd]);
  const undo = useCallback(() => setEd((e) => (e && e.past.length ? { ...e, canvas: e.past[e.past.length - 1], past: e.past.slice(0, -1), future: [e.canvas, ...e.future], lastKey: null } : e)), [setEd]);
  const redo = useCallback(() => setEd((e) => (e && e.future.length ? { ...e, canvas: e.future[0], past: [...e.past, e.canvas], future: e.future.slice(1), lastKey: null } : e)), [setEd]);

  const canvas = draft ?? ed?.canvas ?? null;
  const devicesView = useMemo(() => (canvas ? canvas.devices.map((d) => viewDevice(canvas, d)) : []), [canvas]);
  const pipesView = useMemo(() => (canvas ? canvas.pipes.map(viewPipe) : []), [canvas]);
  // 工艺区：分成的几块、每一块里有几台设备（设备的中心落在哪块算哪块）
  const zones = useMemo(() => (canvas ? readZones(canvas) : null), [canvas]);
  const zoneDots = useMemo(() => devicesView.map((d) => ({ x: d.x + d.width / 2, y: d.y + d.height / 2 })), [devicesView]);
  const zoneArea = () => stage.current?.area() ?? { x0: 0, y0: 0, w: 1000, h: 560 };
  const nameZone = (index: number, name: string) => {
    setZoneMenu(null);
    apply((c) => {
      const z = readZones(c) ?? makeZones(zoneArea(), 1, 1);
      const root = zoneRoot(z, index);
      return setZones(c, { ...z, names: z.names.map((n, k) => (k === root ? name : n)) });
    }, "zones-name-" + index);
  };
  const editZones = (fn: (z: NonNullable<typeof zones>) => NonNullable<typeof zones>) => {
    setZoneMenu(null);
    apply((c) => { const z = readZones(c); return z ? setZones(c, fn(z)) : c; });
  };
  const selDevice = sel?.kind === "device" ? devicesView.find((d) => d.id === sel.id) : undefined;
  const selPipe = sel?.kind === "pipe" ? pipesView.find((p) => p.id === sel.id) : undefined;
  const loopsView = useMemo(() => (canvas ? canvas.loops.map(viewLoop) : []), [canvas]);
  const selLoop = sel?.kind === "loop" ? loopsView.find((l) => l.id === sel.id) : undefined;
  const hasSel = !!selDevice || !!selPipe || !!selLoop;
  // 部署着的项目：回路在调的时候画布上显示实际 / 目标
  const loopLive = useLoopLive(loopsView, !!info?.summary?.deployed);

  /** 放在 (x, y) 附近；那里已经有东西就往右下错开一点，免得叠在一起 */
  const freeSpot = (x: number, y: number) => {
    let k = 0;
    while (k < 20 && devicesView.some((d) => Math.abs(d.x - (x + k * 24)) < 8 && Math.abs(d.y - (y + k * 24)) < 8)) k++;
    return { x: x + k * 24, y: y + k * 24 };
  };
  const placeDevice = (t: DeviceDrop, cx: number, cy: number, spread: boolean) => {
    if (!ed) return;
    let x = Math.round((cx - 70) / 10) * 10, y = Math.round((cy - 55) / 10) * 10;
    if (spread) ({ x, y } = freeSpot(x, y));
    const r = addDevice(edRef.current?.canvas ?? ed.canvas, t, x, y);
    apply(() => r.canvas);
    setSel({ kind: "device", id: r.id });
  };
  const placePipe = (kind: PipeKind, cx: number, cy: number, spread: boolean) => {
    if (!ed) return;
    const size = PIPE_SIZE[kind];
    let x = Math.round((cx - size.w / 2) / 10) * 10, y = Math.round((cy - size.h / 2) / 10) * 10;
    if (spread) {
      let k = 0;
      while (k < 20 && pipesView.some((p) => Math.abs(p.x - (x + k * 24)) < 8 && Math.abs(p.y - (y + k * 24)) < 8)) k++;
      x += k * 24;
      y += k * 24;
    }
    const r = addPipe(edRef.current?.canvas ?? ed.canvas, kind, x, y);
    apply(() => r.canvas);
    setSel({ kind: "pipe", id: r.id });
  };
  const atCenter = () => stage.current?.center() ?? { x: 500, y: 280 };

  const rename = (devId: string, name: string): string | null => {
    if (!ed) return null;
    const n = name.trim();
    if (!n) return tt("名字不能空着");
    const next = renameDevice(edRef.current?.canvas ?? ed.canvas, devId, n);
    if (!next) return `「${n}」已经有别的设备在用了`;
    apply(() => next);
    return null;
  };

  /** 删回路：流程里还有步骤用着它就不删，先说清楚是哪几步 */
  const removeLoopById = (loopId: string) => {
    if (!ed) return;
    const steps = stepsUsingLoop(ed.doc, loopId);
    if (steps.length) {
      const name = loopsView.find((l) => l.id === loopId)?.name ?? "";
      setActionError(`回路「${name}」删不了：流程里有 ${steps.length} 步在用它（${steps.slice(0, 4).map((x) => `「${x}」`).join("、")}${steps.length > 4 ? " 等" : ""}）。先到流程设计里把这些步骤删掉或者换成别的回路。`);
      return;
    }
    apply((c) => removeLoop(c, loopId));
    setSel(null);
    setLoopsOpen(true);
  };

  // 这台设备是不是部署带出来的（这个项目正部署着，部署下去的那一版里有它）
  const deployedHere = (deviceId: string) => !!info?.summary?.deployed && info.deployedDevices.some((d) => d.id === deviceId);
  // 删设备。这台要是只在设备面板里调试着（Runtime 已经把它建出来、连上了，但不是部署带出来的），顺手让 Runtime 卸掉：
  // 不然它一直连着，串口一直被占着。部署带出来的不在这里卸（重新部署以后才生效，删之前会说）；
  // 卸不了（没控制权、流程在用）不拦着删，存好以后 Runtime 还会再卸一次。
  const dropDevice = (deviceId: string) => {
    apply((c) => removeDevice(c, deviceId));
    if (!deployedHere(deviceId) && liveDevices.some((d) => d.id === deviceId)) void api.unloadDevice(deviceId).catch(() => { /* 存好以后 Runtime 会再卸一次 */ });
  };

  const removeSelected = () => {
    if (!ed || !sel) return;
    if (sel.kind === "pipe") {
      apply((c) => removePipe(c, sel.id));
      setSel(null);
      return;
    }
    if (sel.kind === "loop") {
      removeLoopById(sel.id);
      return;
    }
    const steps = stepsUsingDevice(ed.doc, sel.id);
    const loops = loopsUsingDevice(edRef.current?.canvas ?? ed.canvas, sel.id);
    // 部署带出来、现在还连着的：删了画布上的，Runtime 里那台要重新部署以后才断开、才放连接（串口），删之前说一声
    const connected = deployedHere(sel.id) && liveDevices.some((d) => d.id === sel.id && d.state !== "Disconnected");
    if (steps.length || loops.length || connected) {
      setConfirmDel({ id: sel.id, name: devicesView.find((d) => d.id === sel.id)?.name ?? "", steps, loops, connected });
      return;
    }
    dropDevice(sel.id);
    setSel(null);
  };

  const nudge = (dx: number, dy: number) => {
    if (!sel || sel.kind === "loop") return;
    const id = sel.id;
    // 按最新的画布算（按住方向键时一次渲染里可能来好几下）
    if (sel.kind === "device") {
      apply((c) => {
        const d = c.devices.find((x) => x.DeviceId === id);
        return d ? moveDevice(c, id, (Number(d.X) || 0) + dx, (Number(d.Y) || 0) + dy) : null;
      }, "nudge:" + id);
    } else {
      apply((c) => {
        const p = c.pipes.find((x) => x.PipeId === id);
        return p ? updatePipe(c, id, { X: (Number(p.X) || 0) + dx, Y: (Number(p.Y) || 0) + dy }) : null;
      }, "nudge:" + id);
    }
  };

  // ---- 存 ----
  const doSave = async (): Promise<boolean> => {
    const cur = edRef.current;
    if (!cur) return false;
    const c = cur.canvas;
    setBusy((b) => b ?? "save");
    setActionError(null);
    try {
      await api.saveProject(id, JSON.stringify(writeCanvas(cur.doc, c), null, 2));
      setSaved(c);
      setSavedAt(new Date());
      setRestored(false);
      savedThisSession.current = true;
      void loadInfo().catch(() => { /* 只影响状态行 */ });
      return true;
    } catch (e) {
      setActionError(`没存上：${message(e)}`);
      return false;
    } finally {
      setBusy((b) => (b === "save" ? null : b));
    }
  };

  /** 要离开这个项目：没保存就先问「留下 / 不保存，走 / 保存再走」 */
  const guard = (label: string, then: () => void | Promise<void>) => {
    if (dirty) setLeaving({ label, go: then });
    else void then();
  };
  const leaveNow = async (then: () => void | Promise<void>, save: boolean) => {
    setLeaving(null);
    if (save) {
      setBusy("leave");
      const ok = await doSave();
      setBusy(null);
      if (!ok) return;
    } else {
      discard.current = true;
    }
    try {
      await then();
    } catch (e) {
      discard.current = false;
      setActionError(message(e));
    }
  };

  const newProject = async () => {
    setBusy("new");
    try {
      const newId = await createNew();
      discard.current = true;
      goCanvas(newId);
    } catch (e) {
      setActionError(`没能新建：${message(e)}`);
    } finally {
      setBusy(null);
    }
  };

  const doSaveAs = async (name: string) => {
    if (!ed) return;
    const n = name.trim();
    if (!n) return;
    setBusy("saveAs");
    setActionError(null);
    try {
      const r = await api.createProject(n);
      await api.saveProject(r.id, JSON.stringify(asNewProject(writeCanvas(ed.doc, ed.canvas), n), null, 2));
      setSaveAs(null);
      discard.current = true;
      goCanvas(r.id);
    } catch (e) {
      setActionError(`没能另存：${message(e)}`);
    } finally {
      setBusy(null);
    }
  };

  // ---- 部署和运行 ----
  const summary = info?.summary ?? null;
  const deployment = info?.deployment ?? null;
  const isDeployed = !!summary?.deployed;
  const changedSinceDeploy = isDeployed && (dirty || savedThisSession.current
    || (!!deployment && !!summary && new Date(summary.modifiedAt).getTime() > new Date(deployment.deployedAt).getTime()));
  const needDeploy = !isDeployed || changedSinceDeploy;
  // 画布上删掉了、Runtime 里还连着的设备（部署带出来的）：它占着的连接（串口）要重新部署以后才放掉
  const stillHeld = isDeployed
    ? (info?.deployedDevices ?? []).filter((d) => !devicesView.some((c) => c.id === d.id) && liveDevices.some((l) => l.id === d.id && l.state !== "Disconnected"))
    : [];

  const start = async () => {
    setBusy("start");
    setActionError(null);
    setDeployProblems(null);
    setConfirmDeploy(false);
    try {
      if (dirty && !(await doSave())) return;
      const [list, dep] = await Promise.all([api.projects(), api.deployment()]);
      const me = list.find((p) => p.id === id);
      const stale = !me?.deployed || !dep || savedThisSession.current || new Date(me.modifiedAt).getTime() > new Date(dep.deployedAt).getTime();
      let d = dep;
      if (stale) {
        d = await api.deployProject(id);
        savedThisSession.current = false;
        void loadInfo().catch(() => {});
      }
      if (!d || !d.canRun) {
        if (d) setDeployProblems(d);
        else setActionError(tt("部署以后还是不能运行"));
        return;
      }
      const r = await api.startRun({ deploymentVersion: d.flowVersion ?? undefined });
      setRun(r);
      go("run");
    } catch (e) {
      setActionError(`没能开始：${message(e)}`);
    } finally {
      setBusy(null);
    }
  };
  const [stopOpen, setStopOpen] = useState(false);
  const act = async (kind: "pause" | "stop") => {
    if (!run) return;
    setBusy(kind);
    setActionError(null);
    try {
      setRun(kind === "pause" ? await api.pauseRun(run.runId) : await api.stopRun(run.runId));
    } catch (e) {
      setActionError(`${kind === "pause" ? "没能暂停" : "没能停止"}：${message(e)}`);
    } finally {
      setBusy(null);
    }
  };

  // ---- 键盘 ----
  const keyRef = useRef<(e: KeyboardEvent) => void>(() => {});
  keyRef.current = (e: KeyboardEvent) => {
    const el = e.target as HTMLElement | null;
    const typing = !!el && (el.tagName === "INPUT" || el.tagName === "TEXTAREA" || el.tagName === "SELECT" || el.isContentEditable);
    const mod = e.metaKey || e.ctrlKey;
    if (document.querySelector(".scrim")) return; // 有弹窗开着（比如回路的「帮我调参数」）：键盘归弹窗，Delete 不能删到画布上的东西
    if (panel) return; // 设备面板开着：键盘归面板（Esc 关面板；Delete 之类不能删到画布上的设备）
    if (mod && e.key.toLowerCase() === "s") {
      e.preventDefault();
      if (dirty && !busy && !whyEdit) void doSave();
      return;
    }
    if (typing || draft) return;
    if (mod && e.key.toLowerCase() === "z") {
      e.preventDefault();
      if (e.shiftKey) redo();
      else undo();
      return;
    }
    if (mod && e.key.toLowerCase() === "y") {
      e.preventDefault();
      redo();
      return;
    }
    if (mod) return;
    if (e.key === "Escape") {
      if (confirmDel) setConfirmDel(null);
      else if (saveAs != null) setSaveAs(null);
      else setSel(null);
      return;
    }
    if (confirmDel || saveAs != null) return;
    if ((e.key === "Delete" || e.key === "Backspace") && hasSel) {
      e.preventDefault();
      removeSelected();
      return;
    }
    if ((e.key === "r" || e.key === "R") && selPipe) {
      e.preventDefault();
      apply((c) => rotatePipe(c, selPipe.id));
      return;
    }
    const step = e.shiftKey ? 10 : 1;
    const arrows: Record<string, [number, number]> = { ArrowLeft: [-step, 0], ArrowRight: [step, 0], ArrowUp: [0, -step], ArrowDown: [0, step] };
    if (arrows[e.key] && hasSel) {
      e.preventDefault();
      nudge(...arrows[e.key]);
    }
  };
  useEffect(() => {
    const h = (e: KeyboardEvent) => keyRef.current(e);
    window.addEventListener("keydown", h);
    return () => window.removeEventListener("keydown", h);
  }, []);

  // ---- 画 ----
  if (loadError) {
    return (
      <Notice icon={loadError.missing ? "search_off" : "link_off"} head={loadError.missing ? `找不到项目「${id}」` : tt("项目读不出来")} text={loadError.missing ? tt("可能被删了，或者改了名字。") : loadError.text}>
        <div style={css("display: flex; gap: 10px")}>
          {loadError.missing ? null : <button type="button" className="btn line" onClick={() => void load()}>{tt("再试一次")}</button>}
          <button type="button" className="btn primary" onClick={() => go("projects")}>{tt("去我的项目")}</button>
        </div>
      </Notice>
    );
  }
  if (!ed || !canvas) return <Center><div className="muted">{tt("正在读项目…")}</div></Center>;

  const projectName = summary?.name ?? (typeof ed.doc.Name === "string" && ed.doc.Name ? ed.doc.Name : id);
  const nDev = devicesView.length, nPipe = pipesView.length;
  const what = nDev === 0 && nPipe === 0 ? tt("还没放设备") : `${nDev} 台设备 · ${nPipe} 段管道`;
  const savedWord = dirty ? null : savedAt ? `已保存 · ${clock(savedAt.toISOString())}` : summary ? `已保存 · ${when(summary.modifiedAt)}` : tt("没保存过");

  // 运行模式（实际 / 模拟）由部署时设备的模式决定，这里只显示：先看流程用到的设备，没有就看画布上的
  const flowDevices = deployment ? liveDevices.filter((d) => deployment.flowDeviceIds.includes(d.id)) : [];
  const modeDevices = !isDeployed ? [] : flowDevices.length ? flowDevices : liveDevices.filter((d) => devicesView.some((c) => c.id === d.id));
  const allSim = modeDevices.length > 0 && modeDevices.every((d) => d.simulation);
  const myRun = active;
  const whyStart = control.why();
  const whyPause = control.why("PauseResume");
  const whyStop = control.why("Stop");
  const canStart = !active && busy == null && !whyStart;
  const startWhy = whyStart ? tt(whyStart) : active ? tt("流程正在运行") : needDeploy ? tt(activeRuns.length ? "要先部署：别的实验正在用的设备不动，其余的重新连一遍，然后开始运行" : "要先部署：设备会重新连一遍，然后开始运行") : undefined;
  const problems = isDeployed && deployment && !changedSinceDeploy
    ? [...deployment.diagnostics.filter((d) => d.severity === "Error").map((d) => (d.nodeName ? `「${d.nodeName}」${d.message}` : d.message)), ...deployment.deviceErrors]
    : [];

  let status: { tone: "info" | "warn"; text: string } | null = null;
  if (!isDeployed) status = { tone: "info", text: tt("这个项目没部署：画布上看不到实时读数。点「开启」会先部署") };
  else if (stillHeld.length) status = { tone: "warn", text: `删掉的${stillHeld.slice(0, 3).map((d) => `「${d.name}」`).join("、")}${stillHeld.length > 3 ? ` 等 ${stillHeld.length} 台` : ""}还连着，占着的连接（比如串口）要重新部署以后才放掉。点「开启」会先部署` };
  else if (changedSinceDeploy) status = { tone: "warn", text: tt("改过的设备要重新部署才生效。点「开启」会先部署") };

  const onStartClick = () => {
    if (needDeploy) setConfirmDeploy(true);
    else void start();
  };

  // ---- 设备面板 ----
  const panelDevice = panel ? devicesView.find((d) => d.id === panel.id) : undefined;
  const redeployState = !isDeployed ? { ok: false, why: tt("这个项目没部署") }
    : whyStart ? { ok: false, why: tt(whyStart) }
    : active ? { ok: false, why: tt("流程正在运行，现在不能重新部署") }
      : busy != null ? { ok: false, why: tt("正在忙别的") } : { ok: true, why: null };
  /** 连接设置：改画布（一步撤销）→ 存项目 →（能的话）重新部署，Runtime 部署时才按新设置连设备。 */
  const saveParams = async (devId: string, values: Record<string, string | null>, redeploy: boolean): Promise<{ ok: boolean; message: string }> => {
    apply((c) => setDeviceParams(c, devId, values));
    if (!(await doSave())) return { ok: false, message: tt("没存上，看页面上面的提示") };
    if (!redeploy) return { ok: true, message: isDeployed ? tt("已保存。重新部署以后按新设置连") : tt("已保存。这台设备马上按新设置重新连（没在跑流程的话）") };
    try {
      const d = await api.deployProject(id);
      savedThisSession.current = false;
      void loadInfo().catch(() => {});
      if (!d.canRun) setDeployProblems(d);
      return d.deviceErrors.length
        ? { ok: false, message: `已保存并重新部署，但有设备没连上：${d.deviceErrors.join("；")}` }
        : { ok: true, message: tt("已保存并重新部署") };
    } catch (e) {
      return { ok: false, message: `已保存，但没能重新部署：${message(e)}` };
    }
  };
  const closePanel = () => setPanel(null);

  return (
    <main className="page" style={css("flex: 1 1 auto; min-height: 0; position: relative")}>
      <section className="card" style={css("display: flex; align-items: center; gap: 16px; flex: none")}>
        <div style={css("flex: 1; min-width: 0")}>
          <div className="muted" style={css("font-size: 11px")}>
            {tt("工艺设计 / ")}
            <a href="#/projects" style={css("color: inherit")} onClick={(e) => { e.preventDefault(); guard("去我的项目", () => go("projects")); }}>{tt("我的项目")}</a>
          </div>{" "}
          <div style={css("display: flex; align-items: baseline; gap: 10px; min-width: 0")}>
            <span style={css("font-size: 20px; font-weight: 700; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; min-width: 0")} title={projectName}>{projectName}</span>{" "}
            <span className="muted" style={css("font-size: 12px; white-space: nowrap; display: inline-flex; align-items: center; gap: 6px")}>
              {what}
              {" · "}
              {dirty ? (
                <>
                  <span style={css("width: 8px; height: 8px; border-radius: 50%; background: var(--amber)")}></span>
                  {tt("没保存")}
                </>
              ) : savedWord}
              {myRun && run ? (
                <>
                  {` · ${RUN_WORD[run.state] ?? run.state} `}
                  <span className="mono">{hms(now - new Date(run.startedAt).getTime())}</span>
                </>
              ) : null}
            </span>
            {/* 「没部署」「改过要重新部署」这句话接在同一行后面（放不下省略，鼠标移上去看全）：
                原来另起一行，一出现、一消失整页就上下跳一下（拖一下设备、点一下保存都会）。 */}
            {status ? (
              <span title={status.text} style={{ ...css("font-size: 12px; flex: 1; min-width: 0; white-space: nowrap; overflow: hidden; text-overflow: ellipsis"), color: status.tone === "warn" ? "var(--amber-deep, var(--amber))" : "var(--muted)" }}>
                <span className="ms line" aria-hidden="true" style={css("font-size: 15px; vertical-align: -3px; margin-right: 4px")}>{status.tone === "warn" ? "sync_problem" : "info"}</span>
                {status.text}
              </span>
            ) : null}
          </div>
          {problems.length ? (
            <div style={css("font-size: 12px; color: var(--red); margin-top: 4px")} role="alert">{problems.join("；")}</div>
          ) : null}
        </div>{" "}
        <button type="button" className="tbtn " disabled={busy != null || !!whyEdit} title={whyEdit ? tt(whyEdit) : tt("新建一个空项目")} onClick={() => guard("新建项目", newProject)}>
          <span className="tbtn-c">
            <span className="ms " aria-hidden="true" style={css("font-size: 18px;")}>{whyEdit ? "lock" : "note_add"}</span>
          </span>
          <span className="tbtn-l">{busy === "new" ? tt("正在新建…") : tt("新建")}</span>
        </button>
        <button type="button" className="tbtn " onClick={() => guard("去我的项目", () => go("projects"))} title={tt("去「我的项目」选一个")}>
          <span className="tbtn-c">
            <span className="ms " aria-hidden="true" style={css("font-size: 18px;")}>{"folder_open"}</span>
          </span>
          <span className="tbtn-l">{tt("打开")}</span>
        </button>
        <span style={css("position: relative; display: inline-flex")}>
          <button type="button" className="tbtn " disabled={busy != null || !!whyEdit} title={whyEdit ? tt(whyEdit) : tt("存成一个新项目")} onClick={() => setSaveAs((v) => (v == null ? `${projectName} 副本` : null))}>
            <span className="tbtn-c">
              <span className="ms " aria-hidden="true" style={css("font-size: 18px;")}>{whyEdit ? "lock" : "save_as"}</span>
            </span>
            <span className="tbtn-l">{tt("另存为")}</span>
          </button>
          {saveAs != null ? (
            <SaveAsPop name={saveAs} setName={setSaveAs} original={projectName} busy={busy === "saveAs"} onOk={() => void doSaveAs(saveAs)} onCancel={() => setSaveAs(null)} />
          ) : null}
        </span>
        <button type="button" className="tbtn " disabled={!dirty || busy != null || !!whyEdit} title={whyEdit ? tt(whyEdit) : tt("存到项目文件（Ctrl+S）")} onClick={() => void doSave()}>
          <span className="tbtn-c">
            <span className="ms " aria-hidden="true" style={css("font-size: 18px;")}>{whyEdit ? "lock" : "save"}</span>
          </span>
          <span className="tbtn-l">{busy === "save" ? tt("正在存…") : tt("保存")}</span>
        </button>{" "}
        <span style={css("width: 1px; height: 28px; background: var(--line); margin: 0 4px")}></span>{" "}
        <button type="button" className="orig" disabled={!canStart} title={startWhy} onClick={onStartClick}>
          <span className="od" style={css("background: var(--green)")}>
            <span className="ms" aria-hidden="true" style={css("font-size: 15px; color: #fff")}>{"play_arrow"}</span>
          </span>
          {busy === "start" ? (needDeploy ? tt("正在部署…") : tt("正在开始…")) : tt("开启")}
          <Lock on={!!whyStart} />
        </button>
        <button type="button" className="orig" disabled={!myRun || run?.state !== "Running" || busy != null || !!whyPause} title={whyPause ? tt(whyPause) : myRun && run?.state === "Running" ? undefined : tt("这个项目的流程在运行时才能暂停")} onClick={() => void act("pause")}>
          <span className="od" style={css("background: var(--amber)")}>
            <span className="ms" aria-hidden="true" style={css("font-size: 15px; color: #fff")}>{"pause"}</span>
          </span>
          {tt("暂停")}
          <Lock on={!!whyPause} />
        </button>
        <button type="button" className="orig" disabled={!myRun || run?.state === "Stopping" || busy != null || !!whyStop} title={whyStop ? tt(whyStop) : myRun ? undefined : tt("这个项目现在没有在运行的流程")} onClick={() => setStopOpen(true)}>
          <span className="od" style={css("background: var(--red)")}>
            <span className="ms" aria-hidden="true" style={css("font-size: 15px; color: #fff")}>{"stop"}</span>
          </span>
          {tt("停止")}
          <Lock on={!!whyStop} />
        </button>{" "}
        {modeDevices.length ? (
          <label className="mode" title={allSim ? tt("用到的设备现在都是模拟的，不动真实设备。要换哪台，在它的设备面板里切") : tt("每台设备单独选模拟还是真机：在设备面板里切；全是模拟才算模拟运行")} style={css("margin-left: 6px; cursor: default")}>
            <span className={allSim ? "msw" : "msw on"} aria-hidden="true"><span></span></span>
            {tt("实际运行")}
          </label>
        ) : null}
      </section>{" "}
      {stopOpen && myRun && run ? <StopRunDialog run={run} onClose={() => setStopOpen(false)} onDone={(r) => { if (r) setRun(r); }} /> : null}

      {leaving ? (
        <div className="check warn" style={css("flex: none; align-items: center")}>
          <span className="ms" aria-hidden="true">{"warning"}</span>
          <span style={css("flex: 1")}>{`画布改的还没保存。要${leaving.label}吗？`}</span>
          <button type="button" className="btn line" onClick={() => setLeaving(null)}>{tt("留下")}</button>
          <button type="button" className="btn line" onClick={() => void leaveNow(leaving.go, false)}>{tt("不保存，走")}</button>
          <button type="button" className="btn primary" disabled={!!whyEdit} title={whyEdit ? tt(whyEdit) : undefined} onClick={() => void leaveNow(leaving.go, true)}>{busy === "leave" ? tt("正在存…") : tt("保存再走")}</button>
        </div>
      ) : null}
      {confirmDeploy ? (
        <div className="check warn" style={css("flex: none; align-items: center")}>
          <span className="ms" aria-hidden="true">{"sync"}</span>
          <span style={css("flex: 1")}>
            {dirty ? tt("先保存，") : ""}
            {isDeployed ? tt("要先重新部署：设备会重新连一遍，然后开始运行。") : `要先部署「${projectName}」：设备会重新连一遍，现在部署着的「${deployment?.projectName ?? "别的项目"}」会被换下来，然后开始运行。`}
          </span>
          <button type="button" className="btn line" onClick={() => setConfirmDeploy(false)}>{tt("先不")}</button>
          <button type="button" className="btn primary" onClick={() => void start()}>{tt("部署并开启")}</button>
        </div>
      ) : null}
      {restored ? (
        /* 浮在画布上面，不占一行：点保存、点「知道了」它消失时下面的东西不跟着往上跳 */
        <div style={css("flex: none; position: relative; height: 0; margin-bottom: -16px; z-index: 5")}>
        <div className="check info" style={css("position: absolute; left: 0; right: 0; top: 0; align-items: center; box-shadow: 0 10px 24px -14px rgba(16,24,40,.35)")}>
          <span className="ms" aria-hidden="true">{"history"}</span>
          <span style={css("flex: 1")}>{tt("上次离开时画布改的还没保存，接着用的是那些改动。")}</span>
          <button type="button" className="link" style={css("color: var(--text)")} onClick={() => { if (saved) setEd({ ...ed, canvas: saved, past: [], future: [], lastKey: null }); setRestored(false); setSel(null); }}>{tt("不要了，用文件里的")}</button>
          <button type="button" className="link" style={css("color: var(--text)")} onClick={() => setRestored(false)}>{tt("知道了")}</button>
        </div>
        </div>
      ) : null}
      {actionError ? (
        <div className="check err" style={css("flex: none; align-items: center")} role="alert">
          <span className="ms" aria-hidden="true">{"error"}</span>
          <span style={css("flex: 1")}>{actionError}</span>
          <button type="button" className="link" onClick={() => setActionError(null)} style={css("color: var(--text)")}>{tt("知道了")}</button>
        </div>
      ) : null}
      {deployProblems ? (
        <div className="check err" style={css("flex: none")} role="alert">
          <span className="ms" aria-hidden="true">{"error"}</span>
          <div style={css("flex: 1")}>
            <div style={css("font-weight: 600")}>{tt("部署了，但现在不能运行：")}</div>
            {deployProblems.deviceErrors.map((x, i) => <div key={"d" + i}>{x}</div>)}
            {deployProblems.diagnostics.filter((d) => d.severity === "Error").map((d, i) => <div key={"g" + i}>{d.nodeName ? `「${d.nodeName}」${d.message}` : d.message}</div>)}
          </div>
          <button type="button" className="link" onClick={() => setDeployProblems(null)} style={css("color: var(--text)")}>{tt("知道了")}</button>
        </div>
      ) : null}

      <div className="row" style={css("flex: 1 1 auto; min-height: 0; align-items: stretch")}>
        {libOpen ? (
          <Library types={types} error={typesError} onCollapse={() => setLibOpen(false)}
            onAdd={(t) => { const c = atCenter(); placeDevice({ typeName: t.typeName, name: t.name, category: t.category }, c.x, c.y, true); }} />
        ) : null}{" "}
        <section className="card" aria-labelledby="h-cv" style={css("flex: 1; min-width: 0; display: flex; flex-direction: column; min-height: 0")}>
          <div style={css("display: flex; align-items: center; gap: 14px; margin-bottom: 12px")}>
            {!libOpen ? (
              <button type="button" className="round line" style={css("width: 32px; height: 32px")} title={tt("展开设备库")} aria-label={tt("展开设备库")} onClick={() => setLibOpen(true)}>
                <span className="ms line" aria-hidden="true" style={css("font-size: 18px;")}>{"left_panel_open"}</span>
              </button>
            ) : null}
            <h3 id="h-cv" style={css("margin: 0")}>{tt("工艺画布")}</h3>{" "}
            <span className="muted" style={css("font-size: 12px; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; min-width: 0")}>
              {isDeployed && deployment ? `把设备拖进来，再用管道连起来 · ${when(deployment.deployedAt)} 部署 · 读数是实时的` : tt("把设备拖进来，再用管道连起来")}
            </span>{" "}
            <span style={css("flex: 1")}></span>{" "}
            <button type="button" className="tbtn " disabled={!ed.past.length || !!draft} title={tt("撤销（Ctrl+Z）")} onClick={undo}>
              <span className="tbtn-c">
                <span className="ms " aria-hidden="true" style={css("font-size: 18px;")}>{"undo"}</span>
              </span>
              <span className="tbtn-l">{tt("撤销")}</span>
            </button>
            <button type="button" className="tbtn " disabled={!ed.future.length || !!draft} title={tt("重做（Ctrl+Shift+Z）")} onClick={redo}>
              <span className="tbtn-c">
                <span className="ms " aria-hidden="true" style={css("font-size: 18px;")}>{"redo"}</span>
              </span>
              <span className="tbtn-l">{tt("重做")}</span>
            </button>
            <button type="button" className="tbtn danger" disabled={!hasSel} title={hasSel ? tt("删掉选中的（Delete）") : tt("先点选一台设备或一段管道")} onClick={removeSelected}>
              <span className="tbtn-c">
                <span className="ms " aria-hidden="true" style={css("font-size: 18px;")}>{"delete"}</span>
              </span>
              <span className="tbtn-l">{tt("删除")}</span>
            </button>{" "}
            <span style={css("width: 1px; height: 24px; background: var(--line)")}></span>{" "}
            <button type="button" className="tbtn " title={tt("把画布分成几块（进料、反应、后处理…），用虚线分开")} aria-pressed={zonesOpen} onClick={() => { setLoopsOpen(false); if (selLoop) setSel(null); setZonesOpen((v) => !v); }}>
              <span className="tbtn-c" style={zonesOpen ? css("background: var(--text); color: #fff; box-shadow: 0 0 0 3px rgba(22,24,29,.10)") : undefined}>
                <span className="ms " aria-hidden="true" style={css("font-size: 18px;")}>{"grid_view"}</span>
              </span>
              <span className="tbtn-l" style={zonesOpen ? css("font-weight: 600") : undefined}>{tt("工艺区")}</span>
            </button>
            <button type="button" className="tbtn " title={tt("控制回路：测一个量，自动调另一台设备（比如测压力调泵的流量）")} aria-pressed={loopsOpen || !!selLoop}
              onClick={() => { const on = loopsOpen || !!selLoop; setZoneMenu(null); setZonesOpen(false); setLoopsOpen(!on); if (selLoop) setSel(null); }}>
              <span className="tbtn-c" style={loopsOpen || selLoop ? css("background: var(--text); color: #fff; box-shadow: 0 0 0 3px rgba(22,24,29,.10)") : undefined}>
                <span className="ms " aria-hidden="true" style={css("font-size: 18px;")}>{"tune"}</span>
              </span>
              <span className="tbtn-l" style={loopsOpen || selLoop ? css("font-weight: 600") : undefined}>{loopsView.length ? `回路 ${loopsView.length}` : tt("回路")}</span>
            </button>
            <button type="button" className="tbtn " onClick={() => { setZoom(1); setFitKey((k) => k + 1); }} title={tt("把整张画布放进窗口")}>
              <span className="tbtn-c">
                <span className="ms " aria-hidden="true" style={css("font-size: 18px;")}>{"fit_screen"}</span>
              </span>
              <span className="tbtn-l">{tt("适应窗口")}</span>
            </button>
            <button type="button" className="tbtn " onClick={() => go("interlocks")} title={tt("这台 Runtime 的联锁：因果表、旁路、复位")}>
              <span className="tbtn-c">
                <span className="ms " aria-hidden="true" style={css("font-size: 18px;")}>{"shield"}</span>
              </span>
              <span className="tbtn-l">{tt("联锁")}</span>
            </button>
          </div>{" "}
          <Stage key={archiveId ?? "new"} canvas={canvas} fitKey={fitKey} zoom={zoom} setZoom={setZoom} sel={hasSel ? sel : null} onSelect={setSel}
            onDrag={(c) => { draftRef.current = c; setDraft(c); }}
            onDragEnd={() => {
              const d = draftRef.current;
              draftRef.current = null;
              setDraft(null);
              if (d) apply(() => d);
            }}
            onDropDevice={(t, x, y) => placeDevice(t, x, y, false)}
            onDropPipe={(k, x, y) => placePipe(k, x, y, false)}
            onRename={rename} liveOn={isDeployed} loadedLive handle={stage}
            loops={loopsView} loopLive={loopLive}
            onZoneMenu={(index, x, y) => setZoneMenu({ index, x, y })} zonePick={zoneMenu?.index ?? null}
            flowing={isDeployed && !!run && run.state === "Running"}
            onOpenPanel={(devId) => { setSel({ kind: "device", id: devId }); setPanel({ id: devId, tab: "show" }); }}
            overlay={
              <>
                {zoneMenu ? <ZoneMenu key={zoneMenu.index + ":" + zoneMenu.x + ":" + zoneMenu.y} at={zoneMenu} zones={zones ?? makeZones(zoneArea(), 1, 1)} onPick={(n) => nameZone(zoneMenu.index, n)}
                  onJoin={(other) => editZones((z) => joinZones(z, zoneMenu.index, other))} onSplit={() => editZones((z) => splitZone(z, zoneMenu.index))} onClose={closeZoneMenu} /> : null}
                {selLoop || loopsOpen ? (
                  <LoopsPanel live={loopLive} deployed={isDeployed} whyOperate={whyStart ? tt(whyStart) : null} loops={loopsView} sel={selLoop?.id ?? null} devices={devicesView} types={types}
                    onSelect={(loopId) => { setLoopsOpen(true); setSel(loopId ? { kind: "loop", id: loopId } : null); }}
                    onAdd={() => { if (!ed) return; const r = addLoop(edRef.current?.canvas ?? ed.canvas); apply(() => r.canvas); setSel({ kind: "loop", id: r.id }); }}
                    onPatch={(loopId, patch, key) => apply((c) => updateLoop(c, loopId, patch), "loop:" + loopId + ":" + key)}
                    onDelete={removeLoopById} onClose={() => { setLoopsOpen(false); if (selLoop) setSel(null); }} />
                ) : zonesOpen ? (
                  <ZonesPanel zones={zones} devices={zoneDots} picked={zoneMenu?.index ?? null} onMenu={setZoneMenu} area={zoneArea}
                    onChange={(z, key) => { setZoneMenu(null); apply((c) => setZones(c, z), key); }} onClose={() => { setZoneMenu(null); setZonesOpen(false); }} />
                ) : paletteOpen ? (
                  <PipePalette onCollapse={() => setPaletteOpen(false)} onAdd={(k) => { const c = atCenter(); placePipe(k, c.x, c.y, true); }} />
                ) : (
                  <button type="button" onPointerDown={(e) => e.stopPropagation()} onClick={() => setPaletteOpen(true)} title={tt("展开管道")} style={css("position: absolute; right: 14px; top: 14px; height: 32px; padding: 0 12px 0 8px; display: flex; align-items: center; gap: 6px; border-radius: 99px; background: #fff; font-size: 12.5px; color: var(--text-2); box-shadow: 0 0 0 1px var(--line); z-index: 3")}>
                    <span className="ms line" aria-hidden="true" style={css("font-size: 18px")}>{"open_in_full"}</span>
                    {tt("管道")}
                  </button>
                )}
                {selDevice ? (
                  <DeviceInspector d={selDevice} zone={zones && (zones.names.length > 1 || zones.names[0]?.trim()) ? zoneLabel(zones, zoneAt(zones, selDevice.x + selDevice.width / 2, selDevice.y + selDevice.height / 2)) : null}
                    zoneWarn={zones ? zoneMismatch(zones.names[zoneAt(zones, selDevice.x + selDevice.width / 2, selDevice.y + selDevice.height / 2)] ?? "", typeOf(types, selDevice.typeName)?.allowedRegions) : null} onRename={(n) => rename(selDevice.id, n)}
                    onMove={(x, y) => apply((c) => moveDevice(c, selDevice.id, x, y), "insp-move:" + selDevice.id)}
                    onResize={(w, h) => apply((c) => resizeDevice(c, selDevice.id, w, h), "insp-size:" + selDevice.id)}
                    onDelete={removeSelected} onOpenPanel={() => setPanel({ id: selDevice.id, tab: "show" })} />
                ) : selPipe ? (
                  <PipeInspector p={selPipe} onPatch={(patch) => apply((c) => updatePipe(c, selPipe.id, patch), "insp-pipe:" + selPipe.id + ":" + Object.keys(patch).join(","))}
                    onRotate={() => apply((c) => rotatePipe(c, selPipe.id))} onDelete={removeSelected} />
                ) : nDev + nPipe > 0 ? <Hints /> : null}
              </>
            } />
        </section>
      </div>

      {panel && panelDevice ? (
        <DevicePanel d={panelDevice} type={typeOf(types, panelDevice.typeName)} canvas={canvas} projectId={id ?? null} deployed={isDeployed} dirty={dirty}
          redeploy={redeployState} tab={panel.tab} onTab={(tab) => setPanel({ ...panel, tab })} onClose={closePanel}
          onSaveDisplay={(opts) => apply((c) => setDisplay(c, panelDevice.id, opts))}
          onSaveParams={async (values, redeploy) => saveParams(panelDevice.id, values, redeploy)} />
      ) : null}
      {confirmDel ? (
        <div className="scrim" style={css("position: fixed")} onClick={() => setConfirmDel(null)}>
          <div className="dialog dlg-in" role="dialog" aria-modal="true" aria-labelledby="del-h" style={css("width: 440px")} onClick={(e) => e.stopPropagation()}>
            <div id="del-h" style={css("font-size: 16px; font-weight: 600")}>{`删掉「${confirmDel.name}」？`}</div>
            <div style={css("font-size: 13px; line-height: 1.6")}>
              {confirmDel.steps.length ? `流程里有 ${confirmDel.steps.length} 步用到「${confirmDel.name}」：${confirmDel.steps.slice(0, 6).map((x) => `「${x}」`).join("、")}${confirmDel.steps.length > 6 ? " 等" : ""}。删掉以后这些步骤要重新选设备。` : ""}
              {confirmDel.loops.length ? `回路${confirmDel.loops.map((x) => `「${x}」`).join("、")}要测它或者调它，会跟着一起删掉。` : ""}
              {confirmDel.connected ? tt("这台设备现在还连着。删掉以后要重新部署，它才会断开，占着的连接（比如串口）才会放掉；想马上放掉，先在设备面板里点「断开」再删。") : ""}
            </div>
            <div style={css("display: flex; justify-content: flex-end; gap: 10px; margin-top: 6px")}>
              <button type="button" className="btn line" autoFocus onClick={() => setConfirmDel(null)}>{tt("不删")}</button>
              <button type="button" className="btn primary" style={css("background: var(--red)")} onClick={() => {
                const d = confirmDel;
                setConfirmDel(null);
                dropDevice(d.id);
                setSel(null);
              }}>{tt("删掉")}</button>
            </div>
          </div>
        </div>
      ) : null}
    </main>
  );
}

function SaveAsPop({ name, setName, original, busy, onOk, onCancel }: {
  name: string; setName: (v: string) => void; original: string; busy: boolean; onOk: () => void; onCancel: () => void;
}) {
  return (
    <div className="menu" style={css("position: absolute; top: calc(100% + 8px); left: 50%; transform: translateX(-50%); width: 300px; padding: 14px; display: flex; flex-direction: column; gap: 10px; z-index: 20")}>
      <div style={css("font-size: 13px; font-weight: 600")}>{tt("另存为新项目")}</div>
      <span className="pv" style={css("height: 34px; border-radius: 8px")}>
        <input autoFocus value={name} aria-label={tt("新项目的名字")} onFocus={(e) => e.currentTarget.select()} onChange={(e) => setName(e.target.value)}
          onKeyDown={(e) => {
            e.stopPropagation();
            if (e.key === "Enter" && name.trim() && !busy) onOk();
            if (e.key === "Escape") onCancel();
          }}
          style={css("font-family: inherit; font-weight: 500")} />
      </span>
      <div style={css("font-size: 11.5px; color: var(--muted); line-height: 1.5")}>{`画布和流程都存进新项目，原来的「${original}」不动。`}</div>
      <div style={css("display: flex; justify-content: flex-end; gap: 8px")}>
        <button type="button" className="btn line" onClick={onCancel}>{tt("不存了")}</button>
        <button type="button" className="btn primary" disabled={!name.trim() || busy} onClick={onOk}>{busy ? tt("正在存…") : tt("另存")}</button>
      </div>
    </div>
  );
}
