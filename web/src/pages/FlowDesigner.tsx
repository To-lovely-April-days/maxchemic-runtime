import { useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { PublishDialog, ReplyDialog, ReturnedDialog, ReviewBar, SubmitDialog } from "./designer/Review";
import { css } from "../design/css";
import { t as tt } from "../i18n";
import { api, ApiError } from "../api/rest";
import { setRun, useActiveRuns, useLive } from "../api/live";
import { TERMINAL, type DeploymentDto, type FlowDiagnosticDto, type FlowValidationDto, type ProjectReviewDto } from "../api/types";
import { go, goFlowDiff, useRouteParam, forgetOpenProject } from "../app/router";
import { clock } from "../app/format";
import { viewLoop } from "../canvas/loops";
import {
  cloneNode, countNodes, find, insertAfter, insertAt, move, newDeviceCommand, newLogic, parseProject, remove, serializeProject, str, update, walk,
  type EditNode, type Loc, type Raw,
} from "../flow/archive";
import { nodeId, readCanvas, symbolOf, title, usedDevices, type CmdState, type Ctx } from "./designer/model";

/** 检查结果里的话给人看时短一点：设备后面括号里那一长串编号去掉（完整的原话在提示里）。 */
function shortIssue(message: string): string {
  return message.replace(/\s*[（(][0-9a-fA-F]{8}-[0-9a-fA-F-]{27}[）)]/g, "").trim();
}
import { DraftPanel } from "./designer/Draft";
import { Library, type AddWhat } from "./designer/Library";
import { Lanes, type SlotTarget } from "./designer/Lanes";
import { ListView } from "./designer/ListView";
import { TimeView } from "./designer/TimeView";
import { DropArea, type DragWhat, type DropDest } from "./designer/Dnd";
import { Overview, Panel, type Change } from "./designer/Panel";
import { DesignerStyle, StepSym } from "./designer/ui";
import { Lock, useControl } from "../app/control";
import { FlowTabs } from "./queue/FlowTabs";

/**
 * 流程设计器（#/flow/<项目 ID>，画板 Helm-Flow / Helm-FlowList，右边按步骤类型用 Helm-DvFlow / GnWait / LgWait / LgIf / LgRepeat / LgPar / GnVar）。
 * 读项目存档（.mcp）→ 改 FlowDesign.CommandNodes（flow/archive.ts）→ 存回去。每改一下，停 0.4 秒后让 Runtime 检查一遍（不部署）。
 * 没给项目 ID 时打开当前部署的那个项目。
 */

type Ed = { doc: Raw; nodes: EditNode[]; past: EditNode[][]; future: EditNode[][]; lastKey: string | null; lastAt: number };
type Target = SlotTarget | "end";

function message(e: unknown) {
  return e instanceof ApiError || e instanceof Error ? e.message : String(e);
}

function Center({ children }: { children: ReactNode }) {
  return (
    <main className="page" style={css("flex: 1 1 auto; min-height: 0; align-items: center; justify-content: center")}>
      {children}
    </main>
  );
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

export function FlowDesigner() {
  const routeId = useRouteParam();
  const [deployedId, setDeployedId] = useState<string | null | undefined>(undefined);
  const [findError, setFindError] = useState<string | null>(null);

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
    return (
      <Notice icon="schema" head={tt("还没有部署项目")} text={tt("在「我的项目」里打开一个项目的流程，或者先部署一个项目，这里就会打开它的流程。")}>
        <button type="button" className="btn primary" onClick={() => go("projects")}>
          <span className="ms" aria-hidden="true">{"folder_open"}</span>
          {tt("去我的项目")}
        </button>
      </Notice>
    );
  }
  return <Designer key={id} id={id} />;
}

function Designer({ id }: { id: string }) {
  const [ed, setEd] = useState<Ed | null>(null);
  const [loadError, setLoadError] = useState<{ text: string; missing: boolean } | null>(null);
  const [saved, setSaved] = useState<EditNode[] | null>(null);
  const [savedAt, setSavedAt] = useState<Date | null>(null);
  // 控制权：可以照常改，但存进项目只有现场能做；跑一遍（部署 + 开始）要有控制权
  const control = useControl();
  // 流程审核：在等审核时草稿锁住，不能存
  const [review, setReview] = useState<ProjectReviewDto | null>(null);
  const [reviewErr, setReviewErr] = useState<string | null>(null);
  const [dlg, setDlg] = useState<null | "submit" | "publish" | "returned" | "reply">(null);
  const [reviewMsg, setReviewMsg] = useState<string | null>(null);
  const loadReview = useCallback(() => api.projectReview(id).then((r) => { setReview(r); setReviewErr(null); }, (e) => setReviewErr(message(e))), [id]);
  useEffect(() => { void loadReview(); }, [loadReview]);
  const reviewLock = review?.review?.status === "Pending" ? `v${review.review.version} 在等${review.review.reviewer ?? "人"}审核，草稿锁住了；要改先撤回` : null;
  const whyEdit = control.whyEdit ?? reviewLock;
  const [categories, setCategories] = useState<Record<string, { category: string; name: string }>>({});
  const [cmds, setCmds] = useState<Record<string, CmdState>>({});
  const [validation, setValidation] = useState<FlowValidationDto | null>(null);
  const [valError, setValError] = useState<string | null>(null);
  const [checking, setChecking] = useState(false);
  const [view, setView] = useState<"lanes" | "list" | "time">("lanes");
  const [timeTotal, setTimeTotal] = useState("");
  const [selected, setSelected] = useState<string | null>(null);
  const [target, setTarget] = useState<Target | null>(null);
  const [confirming, setConfirming] = useState(false);
  const [busy, setBusy] = useState<"save" | "run" | "back" | null>(null);
  const [actionError, setActionError] = useState<string | null>(null);
  const [deployProblems, setDeployProblems] = useState<DeploymentDto | null>(null);
  const [showDiags, setShowDiags] = useState(false);
  const [leaving, setLeaving] = useState<null | "projects" | "canvas" | "queue" | "materials" | "sched" | "samples">(null);
  const [drafting, setDrafting] = useState(false);
  // 小桐对话里点「帮你写流程」
  useEffect(() => {
    const h = () => setDrafting(true);
    window.addEventListener("mc:xt-flow", h);
    return () => window.removeEventListener("mc:xt-flow", h);
  }, []);
  const savedThisSession = useRef(false);
  const run = useLive((s) => s.run);
  const activeRuns = useActiveRuns();
  const liveDevices = useLive((s) => s.devices);

  // ---- 读 ----
  const load = useCallback(async () => {
    setLoadError(null);
    try {
      const json = await api.project(id);
      const p = parseProject(typeof json === "string" ? json : JSON.stringify(json));
      setEd({ doc: p.doc, nodes: p.nodes, past: [], future: [], lastKey: null, lastAt: 0 });
      setSaved(p.nodes);
    } catch (e) {
      if (e instanceof ApiError && e.status === 404) forgetOpenProject(id);
      setLoadError({ text: message(e), missing: e instanceof ApiError && e.status === 404 });
    }
  }, [id]);

  useEffect(() => {
    void load();
    api.deviceTypes().then(
      (types) => setCategories(Object.fromEntries(types.map((t) => [t.typeName, { category: t.category, name: t.name }]))),
      () => { /* 只影响图标和驱动名 */ },
    );
  }, [load]);

  const doc = ed?.doc;
  const canvasTypes = useMemo(() => {
    if (!doc) return [] as string[];
    return [...new Set(readCanvas(doc, {}).map((d) => d.type).filter(Boolean))];
  }, [doc]);

  useEffect(() => {
    canvasTypes.forEach((t) => {
      setCmds((c) => (c[t] ? c : { ...c, [t]: { list: null, error: null } }));
      api.commands(t).then(
        (list) => setCmds((c) => ({ ...c, [t]: { list, error: null } })),
        (e) => setCmds((c) => ({ ...c, [t]: { list: null, error: message(e) } })),
      );
    });
  }, [canvasTypes]);

  // ---- 检查（每次改完停 0.4 秒；刚打开的第一次不等，马上查：
  //      等的话检查结果比页面晚 0.4 秒才出来，看着是页面出来以后又蹦出一块。换页面时会等它，见 app/router.ts） ----
  const valSeq = useRef(0);
  const checkedOnce = useRef(false);
  const nodes = ed?.nodes;
  useEffect(() => {
    if (!doc || !nodes) return;
    const seq = ++valSeq.current;
    setChecking(true);
    const timer = setTimeout(() => {
      api.validateFlow(serializeProject({ doc, nodes })).then(
        (r) => {
          checkedOnce.current = true;   // 有过一次结果以后才开始「停 0.4 秒再查」（打开时流程是分几步装进来的，每一步都会走到这里）
          if (seq !== valSeq.current) return;
          setValidation(r);
          setValError(null);
          setChecking(false);
        },
        (e) => {
          if (seq !== valSeq.current) return;
          setValError(message(e));
          setChecking(false);
        },
      );
    }, checkedOnce.current ? 400 : 0);
    return () => clearTimeout(timer);
  }, [doc, nodes]);

  const dirty = !!ed && ed.nodes !== saved;

  useEffect(() => {
    if (!dirty) return;
    const h = (e: BeforeUnloadEvent) => {
      e.preventDefault();
      e.returnValue = "";
    };
    window.addEventListener("beforeunload", h);
    return () => window.removeEventListener("beforeunload", h);
  }, [dirty]);

  // ---- 上下文 ----
  const ctx: Ctx | null = useMemo(() => {
    if (!ed) return null;
    const devices = readCanvas(ed.doc, categories);
    const diag = new Map<string, FlowDiagnosticDto[]>();
    validation?.diagnostics.forEach((d) => {
      if (d.nodeId) diag.set(d.nodeId, [...(diag.get(d.nodeId) ?? []), d]);
    });
    const numbers = new Map<string, number>();
    let k = 0;
    walk(ed.nodes, (n) => numbers.set(nodeId(n), ++k));
    const loops = (Array.isArray(ed.doc.ControlLoops) ? (ed.doc.ControlLoops as Raw[]) : []).map(viewLoop);
    return { devices, deviceById: new Map(devices.map((d) => [d.id, d])), cmds, diag, numbers, nodes: ed.nodes, validation, loops };
  }, [ed, categories, cmds, validation]);

  // ---- 改 ----
  const apply = useCallback((f: (nodes: EditNode[]) => EditNode[], key?: string) => {
    setEd((e) => {
      if (!e) return e;
      const next = f(e.nodes);
      if (next === e.nodes) return e;
      const now = Date.now();
      const merge = !!key && e.lastKey === key && now - e.lastAt < 1500;
      return { ...e, nodes: next, past: merge ? e.past : [...e.past, e.nodes].slice(-200), future: [], lastKey: key ?? null, lastAt: now };
    });
  }, []);

  const undo = useCallback(() => {
    setEd((e) => (e && e.past.length ? { ...e, nodes: e.past[e.past.length - 1], past: e.past.slice(0, -1), future: [e.nodes, ...e.future], lastKey: null } : e));
    setConfirming(false);
  }, []);
  const redo = useCallback(() => {
    setEd((e) => (e && e.future.length ? { ...e, nodes: e.future[0], past: [...e.past, e.nodes], future: e.future.slice(1), lastKey: null } : e));
    setConfirming(false);
  }, []);

  const sel = ed && selected && find(ed.nodes, selected) ? selected : null;
  const selHit = ed && sel ? find(ed.nodes, sel) : null;

  const select = useCallback((nid: string | null) => {
    setSelected(nid);
    setConfirming(false);
    setTarget(null);
  }, []);

  const order = useMemo(() => {
    const out: string[] = [];
    if (ed) walk(ed.nodes, (n) => out.push(nodeId(n)));
    return out;
  }, [ed]);

  /** 新做一步。调节的三步：项目里只有一个回路时直接选上它 */
  const make = (w: AddWhat): EditNode => {
    if ("device" in w) return newDeviceCommand(w.device.id, w.device.name, w.command.name);
    const n = newLogic(w.logic);
    const only = n.kind === "regulate" && ctx?.loops.length === 1 ? ctx.loops[0].id : null;
    return only ? { ...n, raw: { ...n.raw, LogicCommandProperties: { ...((n.raw.LogicCommandProperties ?? {}) as Raw), LoopId: only } } } : n;
  };

  const add = (w: AddWhat) => {
    if (!ed) return;
    const node = make(w);
    const t = target;
    apply((ns) => {
      if (t && t !== "end") {
        const parent = find(ns, t.parentId);
        const slot = parent?.node.slots.find((s) => s.key === t.slot);
        if (parent && slot) return insertAt(ns, { parentId: t.parentId, slot: t.slot, index: slot.nodes.length }, node);
      }
      if (t === "end") return [...ns, node];
      return insertAfter(ns, sel, node);
    });
    setSelected(nodeId(node));
    setTarget(null);
    setConfirming(false);
  };

  /** 拖放：放在哪一步前面 / 后面、放进哪一支里、放在最后。步骤不能放进自己里面。 */
  const whyNoDrop = (what: DragWhat, dest: DropDest): string | null => {
    if (!ed || !("node" in what) || dest === "end") return null;
    const moving = find(ed.nodes, what.node);
    if (!moving) return "这一步不在了";
    const to = "parentId" in dest ? dest.parentId : "before" in dest ? dest.before : dest.after;
    let inside = false;
    walk([moving.node], (n) => { if (nodeId(n) === to) inside = true; });
    if (!inside) return null;
    return to === what.node && !("parentId" in dest) ? "就在这里" : "不能放进它自己里面";
  };
  const dropAt = (what: DragWhat, dest: DropDest) => {
    if (!ed || whyNoDrop(what, dest)) return;
    const locOf = (ns: EditNode[]): Loc | null => {
      if (dest === "end") return { parentId: null, slot: null, index: ns.length };
      if ("parentId" in dest) {
        const s = find(ns, dest.parentId)?.node.slots.find((x) => x.key === dest.slot);
        return s ? { parentId: dest.parentId, slot: dest.slot, index: s.nodes.length } : null;
      }
      const hit = find(ns, "before" in dest ? dest.before : dest.after);
      return hit ? { ...hit.loc, index: hit.loc.index + ("after" in dest ? 1 : 0) } : null;
    };
    if ("add" in what) {
      const node = make(what.add);
      apply((ns) => { const loc = locOf(ns); return loc ? insertAt(ns, loc, node) : ns; });
      setSelected(nodeId(node));
    } else {
      const moving = find(ed.nodes, what.node);
      if (!moving) return;
      // 放回原来的地方：不算改
      const without = remove(ed.nodes, what.node);
      const to = locOf(without);
      if (!to || (to.parentId === moving.loc.parentId && to.slot === moving.loc.slot && to.index === moving.loc.index)) { setSelected(what.node); return; }
      apply((ns) => { const w = remove(ns, what.node); const loc = locOf(w); return loc ? insertAt(w, loc, moving.node) : ns; });
      setSelected(what.node);
    }
    setTarget(null);
    setConfirming(false);
  };

  /** 小桐写的草稿放进来：加在选中的那一步后面（没选就加在最后），一次撤销能全拿掉 */
  const insertDraft = (draft: EditNode[], count: number) => {
    let list = draft;
    if (!list.length) return;
    // 流程里已经有步骤：草稿最后的「结束」不要（放在中间会把后面的停掉；流程自己有结尾）
    if (ed && ed.nodes.length && list[list.length - 1].kind === "end") list = list.slice(0, -1);
    if (!list.length) return;
    apply((ns) => {
      // 选了哪一步：加在它后面；选的是「结束」、或者没选：加在那个「结束」 / 最后的「结束」前面（结束后面的不会做）
      const anchor = sel ? find(ns, sel) : null;
      const loc: Loc = anchor
        ? anchor.node.kind === "end" ? anchor.loc : { ...anchor.loc, index: anchor.loc.index + 1 }
        : { parentId: null, slot: null, index: ns.length && ns[ns.length - 1].kind === "end" ? ns.length - 1 : ns.length };
      let out = ns;
      list.forEach((n, i) => { out = insertAt(out, { ...loc, index: loc.index + i }, n); });
      return out;
    });
    setSelected(nodeId(list[0]));
    setTarget(null);
    setDrafting(false);
    setReviewMsg(tt(`小桐写的 ${count - (draft.length - list.length)} 步放进来了（还没保存；不要可以撤销）`));
  };

  const change: Change = (f, key) => {
    if (!sel) return;
    apply((ns) => update(ns, sel, f), key ? `${sel}:${key}` : undefined);
  };

  const doDelete = () => {
    if (!sel || !ed) return;
    const i = order.indexOf(sel);
    const inside = new Set<string>();
    const hit = find(ed.nodes, sel);
    if (hit) walk([hit.node], (n) => inside.add(nodeId(n)));
    const next = order.slice(i + 1).find((x) => !inside.has(x)) ?? order.slice(0, i).reverse().find((x) => !inside.has(x)) ?? null;
    apply((ns) => remove(ns, sel));
    setSelected(next);
    setConfirming(false);
  };

  const copy = () => {
    if (!selHit) return;
    const c = cloneNode(selHit.node);
    apply((ns) => insertAfter(ns, sel, c));
    setSelected(nodeId(c));
  };

  // ---- 存 ----
  const doSave = async (): Promise<boolean> => {
    if (!ed) return false;
    setBusy((b) => b ?? "save");
    setActionError(null);
    try {
      await api.saveProject(id, serializeProject({ doc: ed.doc, nodes: ed.nodes }));
      setSaved(ed.nodes);
      setSavedAt(new Date());
      savedThisSession.current = true;
      void loadReview();
      return true;
    } catch (e) {
      setActionError(`没存上：${message(e)}`);
      return false;
    } finally {
      setBusy((b) => (b === "save" ? null : b));
    }
  };

  const saveAndGo = async (to: "projects" | "canvas" | "queue" | "materials" | "sched" | "samples") => {
    setBusy(to === "canvas" ? "back" : "save");
    const ok = !dirty || (await doSave());
    setBusy(null);
    if (ok) go(to);
  };

  // 这个项目在跑才拦着（几个实验同时跑时，别的项目在跑不影响试跑这个）
  const archiveId = typeof ed?.doc.Id === "string" ? ed.doc.Id : null;
  const runActive = activeRuns.some((a) => a.projectId != null && a.projectId === archiveId) || (run != null && !TERMINAL.includes(run.state) && !run.projectId);
  const errors = validation?.diagnostics.filter((d) => d.severity === "Error") ?? [];
  const warnings = validation?.diagnostics.filter((d) => d.severity === "Warning") ?? [];

  const runOnce = async () => {
    setBusy("run");
    setActionError(null);
    setDeployProblems(null);
    try {
      if (dirty && !(await doSave())) return;
      const [list, dep] = await Promise.all([api.projects(), api.deployment()]);
      const me = list.find((p) => p.id === id);
      // 部署着的是发布的版本（v7+…）而这里要跑草稿时也要重新部署
      const publishedDeployed = !!dep?.flowVersion && /^v\d+\+/.test(dep.flowVersion);
      const stale = !me?.deployed || !dep || savedThisSession.current || new Date(me.modifiedAt).getTime() > new Date(dep.deployedAt).getTime()
        || (!!review?.versions.length && publishedDeployed);
      let d = dep;
      if (stale) {
        // 发布过的项目：设计器里跑的是正在改的草稿（试跑，只有模拟模式能跑）；没发布过的本来就部署草稿
        d = await api.deployProject(id, !!review?.versions.length);
        savedThisSession.current = false;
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

  // ---- 键盘 ----
  const keyRef = useRef<(e: KeyboardEvent) => void>(() => {});
  keyRef.current = (e: KeyboardEvent) => {
    const el = e.target as HTMLElement | null;
    const typing = !!el && (el.tagName === "INPUT" || el.tagName === "TEXTAREA" || el.tagName === "SELECT" || el.isContentEditable);
    const mod = e.metaKey || e.ctrlKey;
    if (mod && e.key.toLowerCase() === "s") {
      e.preventDefault();
      if (dirty && !busy && !whyEdit) void doSave();
      return;
    }
    if (typing) return;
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
    if (e.key === "Escape") {
      if (confirming) setConfirming(false);
      else if (target) setTarget(null);
      else if (showDiags) setShowDiags(false);
      return;
    }
    if ((e.key === "Delete" || e.key === "Backspace") && sel) {
      e.preventDefault();
      setConfirming(true);
      return;
    }
    if (e.key === "ArrowDown" || e.key === "ArrowUp") {
      if (!order.length) return;
      e.preventDefault();
      const i = sel ? order.indexOf(sel) : -1;
      const j = e.key === "ArrowDown" ? Math.min(order.length - 1, i + 1) : i < 0 ? order.length - 1 : Math.max(0, i - 1);
      select(order[j]);
    }
  };
  useEffect(() => {
    const h = (e: KeyboardEvent) => keyRef.current(e);
    window.addEventListener("keydown", h);
    return () => window.removeEventListener("keydown", h);
  }, []);

  // 选中的那一步滚到看得见的地方
  useEffect(() => {
    if (!sel) return;
    const el = document.querySelector(`[data-fd-node="${CSS.escape(sel)}"]`);
    el?.scrollIntoView({ block: "nearest", inline: "nearest" });
  }, [sel, view]);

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
  if (!ed || !ctx) return <Center><div className="muted">{tt("正在读流程…")}</div></Center>;

  const flowName = str((ed.doc.FlowDesign as Raw | undefined)?.Name) || str(ed.doc.Name) || id;
  const projectName = str(ed.doc.Name) || id;
  const steps = countNodes(ed.nodes);
  const openSlots = new Set<string>();
  if (sel && selHit && selHit.node.slots.length) openSlots.add(sel);
  if (target && target !== "end") openSlots.add(target.parentId);

  // 「模拟跑一遍」只在流程用到的设备在 Runtime 里都是模拟的时候这么叫
  const flowDevs = usedDevices(ctx);
  const allSim = flowDevs.length > 0 && flowDevs.every((d) => liveDevices.find((x) => x.id === d)?.simulation === true);
  const runLabel = allSim ? "模拟跑一遍" : "保存并跑一遍";
  const whyRun = control.why() ?? (dirty ? whyEdit : null);
  const runWhy = whyRun ? tt(whyRun) : runActive ? tt("这个项目的流程正在运行，先在运行页把它停下来")
    : errors.length ? `有 ${errors.length} 处要改，改好了才能跑`
      : review?.versions.length ? tt(`试跑草稿：保存、部署草稿（不是发布的 v${review.versions[review.versions.length - 1].version}），在运行页从头跑一遍；只有 Runtime 在模拟模式时能跑草稿`)
      : allSim ? tt("保存、部署这个项目，然后在运行页从头跑一遍（这些设备在 Runtime 里是模拟的）")
        : tt("保存、部署这个项目，然后在运行页从头跑一遍");

  const firstProblem = (errors[0] ?? warnings[0])?.nodeId ?? null;
  const loc = selHit?.loc;
  const siblings = loc ? (loc.parentId ? find(ed.nodes, loc.parentId)?.node.slots.find((s) => s.key === loc.slot)?.nodes ?? [] : ed.nodes) : [];

  let targetHint: ReactNode;
  if (target === "end") targetHint = tt("接下来点的指令加在最后");
  else if (target) {
    const p = find(ed.nodes, target.parentId)?.node;
    const s = p?.slots.find((x) => x.key === target.slot);
    targetHint = p && s ? `接下来点的指令放进「${title(p)}」的「${s.label}」里` : null;
  }

  const views = (
    <div className="seg" style={css("font-size: 12px")}>
      {(["lanes", "list", "time"] as const).map((v) => (
        <button key={v} type="button" className={view === v ? "on" : ""} onClick={() => setView(v)} style={css(view === v ? "background: var(--text); color: #fff; box-shadow: none" : "")}>
          {v === "lanes" ? tt("泳道") : v === "list" ? tt("列表") : tt("时间线")}
        </button>
      ))}
    </div>
  );

  const dropProps = {
    nameOf: (x: string) => { const h = find(ed.nodes, x); return h ? title(h.node) : x; },
    firstSlot: (x: string) => { const s = find(ed.nodes, x)?.node.slots[0]; return s ? { key: s.key, label: s.label } : null; },
    canDrop: whyNoDrop,
    onDrop: dropAt,
  };
  const viewProps = {
    ctx, selected: sel, onSelect: (x: string) => select(x), openSlots,
    onSlot: (t: SlotTarget) => { setTarget(t); setConfirming(false); },
    slotTarget: target && target !== "end" ? target : null,
    onAddHere: () => { setSelected(null); setTarget(target === "end" ? null : "end"); },
    addHereOn: target === "end",
  };

  return (
    <main className="page" style={css("flex: 1 1 auto; min-height: 0")}>
      <DesignerStyle />
      <section className="card" style={css("display: flex; align-items: center; gap: 16px; flex: none; position: relative")}>
        <button type="button" className="round line" title={tt("返回我的项目")} aria-label={tt("返回")} onClick={() => (dirty ? setLeaving("projects") : go("projects"))}>
          <span className="ms" aria-hidden="true" style={css("font-size: 20px;")}>{"arrow_back"}</span>
        </button>
        <FlowTabs on="flow" onPick={(t) => { if (t !== "flow") { if (dirty) setLeaving(t); else go(t); } }} />
        <span style={css("width: 1px; height: 28px; background: var(--line); flex: none")}></span>
        <div style={css("min-width: 0")}>
          <div className="muted" style={css("font-size: 11px; white-space: nowrap; overflow: hidden; text-overflow: ellipsis")}>{`流程设计 / ${projectName}`}</div>
          <div style={css("font-size: 20px; font-weight: 700; white-space: nowrap; overflow: hidden; text-overflow: ellipsis")}>{flowName}</div>
        </div>
        {/* 2026-12-12 用户定：不要灰底的胶囊，只是一个小图标加一行字 */}
        <span style={css("display: inline-flex; align-items: center; gap: 7px; font-size: 12px; color: var(--text-2); margin-left: 8px; white-space: nowrap")}>
          <span className="ms line" aria-hidden="true" style={css("font-size: 16px; color: var(--faint);")}>{"account_tree"}</span>
          {"设备来自工艺画布 · "}<span className="mono">{ctx.devices.length}</span>{" 台"}
        </span>
        <span style={css("flex: 1")}></span>
        <div style={css("font-size: 12px; line-height: 1.7; position: relative; white-space: nowrap")}>
          <div style={css("display: flex; align-items: center; gap: 6px")}>
            <span className="ms line" aria-hidden="true" style={css("font-size: 16px; color: var(--muted);")}>{"format_list_numbered"}</span>
            <b className="mono">{`${steps} 步`}</b>
            <span className="muted">{validation ? `· ${validation.variables.length} 个变量` : "· —"}</span>
          </div>
          {valError ? (
            <div style={css("display: flex; align-items: center; gap: 6px; color: var(--text-2)")} title={valError}>
              <span className="ms" aria-hidden="true" style={css("font-size: 16px; color: var(--faint);")}>{"cloud_off"}</span>
              {tt("检查不了：连不上 Runtime")}
            </div>
          ) : !validation ? (
            <div style={css("display: flex; align-items: center; gap: 6px; color: var(--muted)")}>
              <span className="ms line" aria-hidden="true" style={css("font-size: 16px;")}>{"hourglass_empty"}</span>
              {tt("正在检查…")}
            </div>
          ) : (
            <button
              type="button"
              onClick={() => {
                if (firstProblem && ctx.numbers.has(firstProblem)) select(firstProblem);
                setShowDiags(!showDiags && validation.diagnostics.length > 0);
              }}
              title={validation.diagnostics.length ? tt("点一下看是哪几处") : undefined}
              style={{ ...css("display: flex; align-items: center; gap: 6px; color: var(--text-2)"), opacity: checking ? 0.6 : 1 }}
            >
              {errors.length ? (
                <>
                  <span className="ms" aria-hidden="true" style={css("font-size: 16px; color: var(--red);")}>{"error"}</span>
                  <span style={css("color: var(--red); font-weight: 600")}>{`有 ${errors.length} 处要改`}</span>
                </>
              ) : (
                <>
                  <span className="ms" aria-hidden="true" style={css("font-size: 16px; color: var(--green);")}>{"check_circle"}</span>
                  {tt("检查通过")}
                </>
              )}
              {warnings.length ? <span style={css("color: var(--amber-deep)")}>{`· ${warnings.length} 处提醒`}</span> : null}
            </button>
          )}
          {showDiags && validation?.diagnostics.length ? (
            <div className="menu" style={css("position: absolute; right: 0; top: calc(100% + 8px); width: 380px; max-height: 380px; overflow: auto; z-index: 20; white-space: normal; border-radius: 10px; padding: 0")}>
              {/* 2026-12-12 用户从十几种里选的：每条前面是那一步在流程里的同一个符号（角上红点 = 要改，黄点 = 提醒），右边上面是第几步和名字，下面是问题。
                  设备那一长串编号不显示（鼠标移上去的提示里有完整的原话）。 */}
              <div style={css("display: flex; gap: 12px; padding: 9px 14px; border-bottom: 1px solid var(--line-soft); font-size: 12px")}>
                {errors.length ? <span style={css("color: var(--red); font-weight: 600")}>{`要改 ${errors.length}`}</span> : null}
                {warnings.length ? <span style={css("color: var(--amber-deep); font-weight: 600")}>{`提醒 ${warnings.length}`}</span> : null}
                <span style={css("flex: 1")}></span>
                <span style={css("color: var(--faint)")}>{tt("点一条定位到那一步")}</span>
              </div>
              <div style={css("padding: 4px")}>
                {validation.diagnostics.map((d, i) => {
                  const hit = d.nodeId ? find(ed.nodes, d.nodeId) : null;
                  const no = d.nodeId ? ctx.numbers.get(d.nodeId) : undefined;
                  const mark = d.severity === "Error" ? "Error" as const : "Warning" as const;
                  return (
                    <button
                      key={i}
                      type="button"
                      title={d.message}
                      style={css("min-height: 46px; padding: 6px 10px; border-radius: 8px; gap: 12px")}
                      onClick={() => {
                        if (d.nodeId && ctx.numbers.has(d.nodeId)) select(d.nodeId);
                        setShowDiags(false);
                      }}
                    >
                      {hit ? <StepSym sym={symbolOf(hit.node)} size={30} mark={mark} /> : (
                        <span style={css("width: 30px; height: 30px; border-radius: 8px; background: var(--track); display: inline-flex; align-items: center; justify-content: center; flex: none")}>
                          <span className="ms line" aria-hidden="true" style={{ ...css("font-size: 17px"), color: mark === "Error" ? "var(--red)" : "var(--amber)" }}>{mark === "Error" ? "error" : "warning"}</span>
                        </span>
                      )}
                      <span style={css("min-width: 0; flex: 1; font-size: 12.5px; line-height: 1.45")}>
                        <span style={css("display: block; white-space: nowrap; overflow: hidden; text-overflow: ellipsis")}>
                          {no != null ? <span className="mono" style={css("color: var(--muted); margin-right: 6px")}>{String(no).padStart(2, "0")}</span> : null}
                          <b style={css("font-weight: 600")}>{d.nodeName ?? tt("整个流程")}</b>
                        </span>
                        <span style={css("display: block; color: var(--muted); font-size: 12px")}>{shortIssue(d.message)}</span>
                      </span>
                    </button>
                  );
                })}
              </div>
            </div>
          ) : null}
        </div>
        <button type="button" className="round line" title={tt("撤销（Ctrl+Z）")} aria-label={tt("撤销")} disabled={!ed.past.length} onClick={undo} style={ed.past.length ? undefined : css("opacity: .45")}>
          <span className="ms" aria-hidden="true" style={css("font-size: 20px;")}>{"undo"}</span>
        </button>
        <button type="button" className="round line" title={tt("重做（Ctrl+Shift+Z）")} aria-label={tt("重做")} disabled={!ed.future.length} onClick={redo} style={ed.future.length ? undefined : css("opacity: .45")}>
          <span className="ms" aria-hidden="true" style={css("font-size: 20px;")}>{"redo"}</span>
        </button>
        <div style={css("display: flex; flex-direction: column; align-items: flex-end; gap: 2px")}>
          <button type="button" className="btn line" disabled={!dirty || busy != null || !!whyEdit} onClick={() => void doSave()} title={whyEdit ? tt(whyEdit) : tt("存到项目文件（Ctrl+S）")}>
            <span className="ms" aria-hidden="true" style={css("font-size: 18px;")}>{whyEdit ? "lock" : "save"}</span>
            {busy === "save" ? tt("正在存…") : tt("保存")}
          </button>
        </div>
        <span style={css("font-size: 11.5px; color: var(--muted); display: inline-flex; align-items: center; gap: 6px; white-space: nowrap; margin-left: -8px")}>
          {dirty ? (
            <>
              <span className="dot" style={css("width: 8px; height: 8px; border-radius: 50%; background: var(--amber)")}></span>
              {tt("没保存")}
            </>
          ) : savedAt ? (
            `已保存 · ${clock(savedAt.toISOString())}`
          ) : null}
        </span>
        <button type="button" className="btn line" disabled={runActive || errors.length > 0 || busy != null || !!whyRun} title={runWhy} style={css(whyRun ? "opacity: .6" : undefined)} onClick={() => void runOnce()}>
          <span className="ms" aria-hidden="true" style={css("font-size: 18px;")}>{"science"}</span>
          {busy === "run" ? tt("正在准备…") : tt(runLabel)}
          <Lock on={!!whyRun} />
        </button>
        <button type="button" className="btn primary" style={css("background: var(--text)")} disabled={busy != null || (dirty && !!whyEdit)} title={dirty && whyEdit ? tt(whyEdit) : undefined} onClick={() => void saveAndGo("canvas")}>
          <span className="ms" aria-hidden="true" style={css("font-size: 18px;")}>{"check"}</span>
          {busy === "back" ? tt("正在存…") : tt("保存，回到工艺")}
        </button>
      </section>

      {review ? (
        <ReviewBar r={review} dirty={dirty} busy={busy != null}
          onSubmit={() => setDlg("submit")} onPublish={() => setDlg("publish")} onReturned={() => setDlg("returned")}
          onDiff={() => goFlowDiff(id)}
          onWithdraw={() => { setActionError(null); api.withdrawReview(id).then(() => { setReviewMsg(tt("撤回了，草稿解锁")); void loadReview(); }, (e) => setActionError(message(e))); }} />
      ) : reviewErr ? (
        <div className="check info" style={css("flex: none; align-items: center")}>
          <span className="ms" aria-hidden="true">{"history_edu"}</span>
          <span style={css("flex: 1")}>{tt("版本和审核读不到：") + reviewErr}</span>
        </div>
      ) : null}
      {drafting ? (
        <DraftPanel projectId={id} whyEdit={whyEdit} onClose={() => setDrafting(false)} onInsert={insertDraft}
          where={sel && selHit && selHit.node.kind !== "end" ? `加在第 ${ctx.numbers.get(sel) ?? "?"} 步「${title(selHit.node)}」后面` : ed.nodes[ed.nodes.length - 1]?.kind === "end" ? "加在最后（「结束」前面）" : "加在最后"} />
      ) : null}
      {reviewMsg ? (
        <div className="check info" style={css("flex: none; align-items: center")}>
          <span className="ms" aria-hidden="true">{"check_circle"}</span>
          <span style={css("flex: 1")}>{reviewMsg}</span>
          <button type="button" className="link" onClick={() => setReviewMsg(null)} style={css("color: var(--text)")}>{tt("知道了")}</button>
        </div>
      ) : null}
      {review && dlg === "submit" ? (
        <SubmitDialog id={id} flowName={flowName} r={review} onClose={() => setDlg(null)}
          onDone={() => { setDlg(null); setReviewMsg(tt("提交了，草稿锁住，等审核")); void loadReview(); }} />
      ) : null}
      {review?.review && dlg === "publish" ? (
        <PublishDialog id={id} flowName={flowName} r={review} onClose={() => setDlg(null)} onDiff={() => goFlowDiff(id)}
          onDone={(m) => { setDlg(null); setReviewMsg(tt(m)); void loadReview(); }} />
      ) : null}
      {review?.review && dlg === "returned" ? (
        <ReturnedDialog id={id} r={review} stepOf={(nid) => ctx.numbers.get(nid) ?? null} onClose={() => setDlg(null)}
          resubmitWhy={dirty ? "先保存改好的草稿" : review.check && !review.check.canRun ? "检查没通过，先改好" : null}
          onLocate={(nid) => { setDlg(null); select(nid); }} onReply={() => setDlg("reply")} onResubmit={() => setDlg("submit")}
          onDiscarded={(v) => { setDlg(null); setReviewMsg(tt(`草稿换回 v${v} 了`)); void load(); void loadReview(); }} />
      ) : null}
      {review?.review && dlg === "reply" ? (
        <ReplyDialog id={id} r={review} onClose={() => setDlg("returned")} onDone={() => { setDlg(null); setReviewMsg(tt("回复发了")); void loadReview(); }} />
      ) : null}
      {leaving ? (
        <div className="check warn" style={css("flex: none; align-items: center")}>
          <span className="ms" aria-hidden="true">{"warning"}</span>
          <span style={css("flex: 1")}>{tt("改的还没保存。")}</span>
          <button type="button" className="btn line" onClick={() => setLeaving(null)}>{tt("留下")}</button>
          <button type="button" className="btn line" onClick={() => go(leaving)}>{tt("不保存，走")}</button>
          <button type="button" className="btn primary" disabled={!!whyEdit} title={whyEdit ? tt(whyEdit) : undefined} onClick={() => { const to = leaving; setLeaving(null); void saveAndGo(to); }}>{tt("保存再走")}</button>
        </div>
      ) : null}
      {actionError ? (
        <div className="check err" style={css("flex: none; align-items: center")}>
          <span className="ms" aria-hidden="true">{"error"}</span>
          <span style={css("flex: 1")}>{actionError}</span>
          <button type="button" className="link" onClick={() => setActionError(null)} style={css("color: var(--text)")}>{tt("知道了")}</button>
        </div>
      ) : null}
      {deployProblems ? (
        <div className="check err" style={css("flex: none")}>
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
        <Library loops={ctx?.loops.length ?? 0}
          devices={ctx.devices}
          cmds={cmds}
          onAdd={add}
          target={
            <div style={css("display: flex; align-items: center; gap: 6px; min-height: 26px; font-size: 11.5px; color: var(--muted); padding: 4px 2px 0")}>
              <span className="ms line" aria-hidden="true" style={css("font-size: 15px;")}>{"subdirectory_arrow_right"}</span>
              <span style={{ ...css("flex: 1; min-width: 0; overflow: hidden; text-overflow: ellipsis; white-space: nowrap"), ...(target ? { color: "var(--ind)", fontWeight: 600 } : {}) }}>
                {targetHint ?? (sel && selHit ? `点一下就加在「${title(selHit.node)}」后面` : tt("点一下就加在最后"))}
              </span>
              {target ? <button type="button" className="link" onClick={() => setTarget(null)} style={css("color: var(--text)")}>{tt("取消")}</button> : null}
            </div>
          }
        />
        <section className="card" style={css("flex: 1; min-width: 0; display: flex; flex-direction: column; min-height: 0; padding-bottom: 0")}>
          <div style={css("display: flex; align-items: center; gap: 12px; margin-bottom: 10px")}>
            <h3 style={css("margin: 0")}>{tt("步骤")}</h3>
            <span className="muted" style={css("font-size: 12px; white-space: nowrap")}>{view === "time" && timeTotal ? tt(timeTotal) : `开始 → ${steps} 步 → 结束`}</span>
            <span style={css("flex: 1")}></span>
            {views}
          </div>
          {ed.nodes.length === 0 ? (
            <div style={css("padding: 8px 4px 0; font-size: 12.5px; color: var(--muted)")}>{tt("还没有步骤。点左边的指令，就加进来。")}</div>
          ) : null}
          {view === "lanes" ? (
            <DropArea {...dropProps}>
              <div style={css("flex: 1; min-height: 0; overflow: auto; border-radius: 12px; background: #fff; box-shadow: inset 0 0 0 1px #ECEEF2; margin-bottom: 16px")}>
                <Lanes {...viewProps} />
              </div>
            </DropArea>
          ) : view === "list" ? (
            <DropArea {...dropProps}>
              <div style={css("flex: 1; min-height: 0; overflow: auto")}>
                <ListView {...viewProps} />
              </div>
            </DropArea>
          ) : <TimeView ctx={ctx} projectId={id} selected={sel} onSelect={(x) => select(x)} onTotal={setTimeTotal} />}
        </section>
        <section className="card" style={css("width: clamp(340px, 26vw, 430px); flex: none; display: flex; flex-direction: column; min-height: 0; overflow: hidden")}>
          {selHit ? (
            <Panel
              key={sel!}
              ctx={ctx}
              node={selHit.node}
              number={ctx.numbers.get(sel!)}
              change={change}
              canUp={selHit.loc.index > 0}
              canDown={selHit.loc.index < siblings.length - 1}
              onMove={(d) => apply((ns) => move(ns, sel!, d))}
              onCopy={copy}
              confirming={confirming}
              setConfirming={setConfirming}
              onDelete={doDelete}
              slotTarget={target && target !== "end" ? target : null}
              onSlot={(t) => setTarget(t)}
              onSelect={(x) => select(x)}
            />
          ) : (
            <Overview ctx={ctx} onSelect={(x) => select(x)} />
          )}
        </section>
      </div>
    </main>
  );
}
