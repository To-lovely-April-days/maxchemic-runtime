import { useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { css } from "../design/css";
import { t as tt } from "../i18n";
import { api } from "../api/rest";
import { TERMINAL, type ProjectSummaryDto } from "../api/types";
import { useActiveRuns, useLive } from "../api/live";
import { when } from "../app/format";
import { go, goCanvas, goFlow } from "../app/router";
import { Thumb } from "./projects/Thumb";
import { FirstRunCard, Samples, useFirstRunHidden } from "./projects/FirstRun";
import { Lock, useControl } from "../app/control";

/**
 * 我的项目（设计稿 Helm-Projects）。
 * 项目列表、缩略图、搜索、排序、卡片菜单（打开 / 运行流程 / 移到回收站）、新建项目接 Runtime。
 * Runtime 还没有的：收藏、共享、模板、回收站列表、重命名、复制、导出、打开文件——按钮留着但点不了（「还没做」）。
 */

const TODO = "还没做";
type Sort = "modified" | "name";

const SIDE_ON = "display: flex; align-items: center; gap: 10px; height: 38px; padding: 0 10px; border-radius: 10px; font-size: 13px; text-align: left; background: var(--ind-wash); font-weight: 600; color: var(--ind-deep);";
const SIDE = "display: flex; align-items: center; gap: 10px; height: 38px; padding: 0 10px; border-radius: 10px; font-size: 13px; text-align: left; color: var(--text-2);";
const MI = "display: flex; align-items: center; gap: 12px; width: 100%; height: 38px; padding: 0 12px; border-radius: 8px; text-align: left; font-size: 13px; color: var(--text);";
const MI_ON = "display: flex; align-items: center; gap: 12px; width: 100%; height: 38px; padding: 0 12px; border-radius: 8px; text-align: left; font-size: 13px; color: var(--text); background: #E8EAEE;";
const MENU = "position: fixed; width: 250px; padding: 6px; background: #F7F8FA; border-radius: 14px; box-shadow: 0 16px 40px -12px rgba(16,24,40,0.28), 0 0 0 1px rgba(16,24,40,0.06); z-index: 50";
const SEP = "height: 1px; background: #E6E8EC; margin: 4px 8px";

function today(): string {
  const d = new Date();
  const p = (x: number) => String(x).padStart(2, "0");
  return `${d.getFullYear()}${p(d.getMonth() + 1)}${p(d.getDate())}`;
}

type Notice = { id: string; text: string; bad: boolean };
type MenuState = { id: string; left: number; top: number; sub: boolean; confirm: boolean };

export function Projects() {
  const [list, setList] = useState<ProjectSummaryDto[] | null>(null);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [query, setQuery] = useState("");
  const [sort, setSort] = useState<Sort>("modified");
  const [sortOpen, setSortOpen] = useState(false);
  const [menu, setMenu] = useState<MenuState | null>(null);
  const [notice, setNotice] = useState<Notice | null>(null);
  const [busy, setBusy] = useState(false);
  const [firstRunHidden, hideFirstRun] = useFirstRunHidden();
  const fileRef = useRef<HTMLInputElement>(null);
  // 控制权：新建、移走是改项目（只有现场能做）；部署是操作（要有控制权）
  const control = useControl();
  const whyEdit = control.whyEdit;
  const run = useLive((s) => s.run);
  const running = run && !TERMINAL.includes(run.state) ? run : null;
  // 几个实验同时跑：每个项目卡片看它自己的那次
  const activeRuns = useActiveRuns();
  const runOf = (p: ProjectSummaryDto) => activeRuns.find((a) => !!p.archiveId && a.projectId === p.archiveId) ?? null;

  const load = useCallback(() => {
    api.projects().then(
      (ps) => { setList(ps); setLoadError(null); },
      (e: Error) => setLoadError(e.message || "连不上 Runtime"),
    );
  }, []);
  useEffect(load, [load]);

  const shown = useMemo(() => {
    if (!list) return [];
    const q = query.trim().toLowerCase();
    const hit = (p: ProjectSummaryDto) =>
      !q || p.name.toLowerCase().includes(q) || p.flowName.toLowerCase().includes(q) ||
      p.canvas.devices.some((d) => d.name.toLowerCase().includes(q));
    const out = list.filter(hit);
    out.sort(sort === "name"
      ? (a, b) => a.name.localeCompare(b.name, "zh-CN")
      : (a, b) => new Date(b.modifiedAt).getTime() - new Date(a.modifiedAt).getTime());
    return out;
  }, [list, query, sort]);

  /**
   * 打开：去这个项目的工艺画布（能编辑，不用先部署）。
   * 运行流程：部署这个项目再去运行页；已经部署着的就不再重新部署（重新部署会把设备重新连一遍，有流程在跑时 Runtime 也不让）。
   */
  const open = async (p: ProjectSummaryDto, to: "canvas" | "run") => {
    setMenu(null);
    if (to === "canvas") { goCanvas(p.id); return; }
    if (busy) return;
    if (p.deployed) { go(to); return; }
    const whyDeploy = control.why();
    if (whyDeploy) { setNotice({ id: p.id, text: "部署不了：" + whyDeploy, bad: true }); return; }
    setBusy(true);
    setNotice({ id: p.id, text: "正在部署这个项目，设备要重新连一遍…", bad: false });
    try {
      await api.deployProject(p.id);
      setNotice(null);
      go(to);
    } catch (e) {
      setNotice({ id: p.id, text: "打不开：" + ((e as Error).message || "Runtime 没说原因"), bad: true });
    } finally {
      setBusy(false);
    }
  };

  const remove = async (p: ProjectSummaryDto) => {
    setMenu(null);
    try {
      await api.deleteProject(p.id);
      load();
    } catch (e) {
      setNotice({ id: p.id, text: "没移走：" + ((e as Error).message || "Runtime 没说原因"), bad: true });
    }
  };

  const create = async () => {
    if (busy) return;
    setBusy(true);
    try {
      // 建好直接进它的工艺画布（先摆设备）
      const r = await api.createProject(`新建项目_${today()}`);
      goCanvas(r.id);
    } catch (e) {
      setLoadError(null);
      setNotice({ id: "", text: "没建成：" + ((e as Error).message || "Runtime 没说原因"), bad: true });
    } finally {
      setBusy(false);
    }
  };

  // 导入项目文件（.mcp，旧程序存的也行）：导进来以后直接打开它的工艺画布
  const importFile = async (f: File | undefined) => {
    if (!f || busy) return;
    setBusy(true);
    try {
      if (f.size > 20 * 1024 * 1024) throw new Error("文件太大了（超过 20 MB），不像项目存档");
      const r = await api.importProject(await f.text(), f.name);
      goCanvas(r.id);
    } catch (e) {
      setNotice({ id: "", text: "没导进来：" + ((e as Error).message || "Runtime 没说原因"), bad: true });
    } finally {
      setBusy(false);
      if (fileRef.current) fileRef.current.value = "";
    }
  };
  // 三步都做完时卡片自己不显示（第一步要看设备在不在线，在卡片里判断）
  const showFirstRun = !!list && !firstRunHidden;

  const openMenu = (p: ProjectSummaryDto, el: HTMLElement) => {
    if (menu?.id === p.id) { setMenu(null); return; }
    const r = el.getBoundingClientRect();
    const h = 520;
    setMenu({
      id: p.id,
      left: Math.max(8, Math.min(r.right - 250, innerWidth - 258)),
      top: r.bottom + h + 8 > innerHeight ? Math.max(8, innerHeight - h - 8) : r.bottom + 4,
      sub: false,
      confirm: false,
    });
  };

  // 点别处、按 Esc、滚动时关菜单
  const menuRef = useRef<HTMLDivElement>(null);
  const subRef = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!menu) return;
    const down = (e: MouseEvent) => {
      const t = e.target as Node;
      if (menuRef.current?.contains(t) || subRef.current?.contains(t)) return;
      if ((t as HTMLElement).closest?.("[data-more]")) return;
      setMenu(null);
    };
    const key = (e: KeyboardEvent) => { if (e.key === "Escape") setMenu(null); };
    const close = () => setMenu(null);
    document.addEventListener("mousedown", down);
    document.addEventListener("keydown", key);
    window.addEventListener("resize", close);
    return () => {
      document.removeEventListener("mousedown", down);
      document.removeEventListener("keydown", key);
      window.removeEventListener("resize", close);
    };
  }, [menu]);

  const menuProject = menu ? list?.find((p) => p.id === menu.id) ?? null : null;
  const count = list?.length ?? 0;
  const subtitle = list
    ? `${count} 个 · ${activeRuns.length > 1 ? `${activeRuns.length} 个实验在跑` : activeRuns.length === 1 ? `「${activeRuns[0].flowName}」在跑` : running ? `「${running.flowName}」在跑` : "现在没有流程在跑"}`
    : loadError ? "" : "正在读项目…";

  return (
    <main className="page mc-home" style={css("flex: 1 1 auto; min-height: 0; position: relative")}>
      <section className="card" style={css("display: flex; align-items: center; gap: 16px; flex: none")}>
        <div style={css("min-width: 0")}>
          <div style={css("font-size: 11px; font-weight: 600; color: var(--ind)")}>{tt("工艺设计")}</div>
          <div style={css("font-size: 20px; font-weight: 700")}>{tt("我的项目")}</div>
        </div>
        <span className="muted" style={css("font-size: 12px; margin-left: 8px")}>{subtitle}</span>
        <span style={css("flex: 1")}></span>
        {notice && notice.id === "" ? (
          <span style={css("font-size: 12px; color: var(--red)")}>{notice.text}</span>
        ) : null}
        <input ref={fileRef} type="file" accept=".mcp,application/json" hidden onChange={(e) => void importFile(e.target.files?.[0])} />
        <button type="button" className="btn line" disabled={busy || !list || !!whyEdit} title={whyEdit ? tt(whyEdit) : tt("旧程序存的 .mcp 也能导")} onClick={() => fileRef.current?.click()}>
          <span className="ms" aria-hidden="true" style={css("font-size: 18px;")}>{whyEdit ? "lock" : "upload_file"}</span>
          {tt("导入项目文件")}
        </button>
        <button type="button" className="btn primary" style={css(whyEdit ? "background: var(--text); opacity: .45; cursor: default" : "background: var(--text)")} onClick={create}
          disabled={busy || !list || !!whyEdit} title={whyEdit ? tt(whyEdit) : undefined}>
          <span className="ms" aria-hidden="true" style={css("font-size: 18px;")}>{whyEdit ? "lock" : "add"}</span>
          {tt("新建项目")}
        </button>
      </section>
      {showFirstRun ? <FirstRunCard list={list!} whyEdit={whyEdit} busy={busy} onCreate={create} onHide={hideFirstRun} /> : null}
      <div className="row" style={css("flex: 1 1 auto; min-height: 0; align-items: stretch")}>
        <section className="card mc-home-side" style={css("width: 230px; flex: none; display: flex; flex-direction: column; gap: 2px; min-height: 0")}>
          <button type="button" style={css(SIDE_ON)} aria-current="page">
            <span className="ms" aria-hidden="true" style={css("font-size: 18px; color: var(--ind)")}>{"folder"}</span>
            <span style={css("flex: 1")}>{tt("我的项目")}</span>
            <span className="mono" style={css("font-size: 11.5px; color: var(--ind); font-weight: 600")}>{list ? String(count) : ""}</span>
          </button>
          {([["star", "收藏"], ["group", "共享给我的"], ["dashboard", "模板"]] as const).map(([ic, name]) => (
            <div key={name} role="button" aria-disabled="true" className="mc-soon" style={css(SIDE)} title={TODO}>
              <span className="ms line" aria-hidden="true" style={css("font-size: 18px; color: var(--slate)")}>{ic}</span>
              <span style={css("flex: 1")}>{tt(name)}</span>
              <span className="mc-soon-tag">{tt("待开放")}</span>
            </div>
          ))}
          <div style={css("height: 1px; background: var(--line-soft); margin: 8px 0")}></div>
          <div role="button" aria-disabled="true" className="mc-soon" style={css(SIDE)} title={TODO}>
            <span className="ms line" aria-hidden="true" style={css("font-size: 18px; color: var(--slate)")}>{"delete"}</span>
            <span style={css("flex: 1")}>{tt("回收站")}</span>
            <span className="mc-soon-tag">{tt("待开放")}</span>
          </div>
          <span style={css("flex: 1")}></span>
          <div style={css("font-size: 11.5px; color: var(--faint); line-height: 1.5")}>
            {tt("项目 = 一张工艺画布 + 它的流程。")}
            <br />
            {tt("打开一个项目，Runtime 就按它连设备、装流程。")}
          </div>
        </section>
        <section className="card mc-home-work" style={css("flex: 1; min-width: 0; display: flex; flex-direction: column; min-height: 0")}>
          <div style={css("display: flex; align-items: center; gap: 18px; margin-bottom: 12px")}>
            <div className="pv" style={css("width: 280px")}>
              <span className="ms line" aria-hidden="true" style={css("font-size: 18px; color: var(--muted);")}>{"search"}</span>
              <input placeholder={tt("搜项目、流程、设备")} aria-label={tt("搜项目")} style={css("font-family: inherit; font-weight: 400")} value={query} onChange={(e) => setQuery(e.target.value)} />
              {query ? (
                <button type="button" title="清空" aria-label="清空" onClick={() => setQuery("")} style={css("display: inline-flex; color: var(--faint)")}>
                  <span className="ms" aria-hidden="true" style={css("font-size: 16px;")}>{"close"}</span>
                </button>
              ) : null}
            </div>
            <div style={css("position: relative")}>
              <button type="button" onClick={() => setSortOpen((x) => !x)} aria-haspopup="listbox" aria-expanded={sortOpen} style={css("display: inline-flex; align-items: center; gap: 2px; font-size: 12.5px; color: var(--text); font-weight: 600")}>
                {sort === "modified" ? tt("最近改过的在前") : tt("按名字排")}
                <span className="ms" aria-hidden="true" style={css("font-size: 18px; color: var(--muted);")}>{"arrow_drop_down"}</span>
              </button>
              {sortOpen ? (
                <div role="listbox" style={css("position: absolute; left: -6px; top: 28px; width: 180px; padding: 6px; background: #F7F8FA; border-radius: 14px; box-shadow: 0 16px 40px -12px rgba(16,24,40,0.28), 0 0 0 1px rgba(16,24,40,0.06); z-index: 20")}>
                  {([["modified", "最近改过的在前"], ["name", "按名字排"]] as const).map(([k, label]) => (
                    <button key={k} type="button" role="option" aria-selected={sort === k} style={css(sort === k ? MI_ON : MI)} onClick={() => { setSort(k); setSortOpen(false); }}>
                      <span style={css("flex: 1")}>{tt(label)}</span>
                      {sort === k ? <span className="ms" aria-hidden="true" style={css("font-size: 16px; color: var(--ind);")}>{"check"}</span> : null}
                    </button>
                  ))}
                </div>
              ) : null}
            </div>
            <button type="button" disabled title={TODO} style={css("display: inline-flex; align-items: center; gap: 2px; font-size: 12.5px; color: var(--muted); font-weight: 400")}>
              {tt("所有设备")}
              <span className="ms" aria-hidden="true" style={css("font-size: 18px; color: var(--muted);")}>{"arrow_drop_down"}</span>
            </button>
            <span style={css("flex: 1")}></span>
          </div>

          {loadError && !list ? (
            <Empty icon="link_off" text={loadError === "连不上 Runtime" ? "连不上 Runtime" : "读不到项目：" + loadError} sub="确认 Runtime 开着，再试一次。">
              <button type="button" className="btn line" onClick={load} style={css("margin-top: 6px")}>
                <span className="ms" aria-hidden="true" style={css("font-size: 18px;")}>{"refresh"}</span>
                {tt("再试一次")}
              </button>
            </Empty>
          ) : !list ? (
            <Empty icon="hourglass_empty" text="正在读项目…" />
          ) : list.length === 0 ? (
            <div style={css("flex: 1; min-height: 0; overflow: auto")}>
              <Samples whyEdit={whyEdit} onCopied={(id) => goCanvas(id)} />
              <div className="muted" style={css("font-size: 12.5px; margin-top: 24px")}>{tt("你自己建的项目会出现在这里：点「新建项目」从一张空画布开始，或者「导入项目文件」。")}</div>
            </div>
          ) : shown.length === 0 ? (
            <Empty icon="search_off" text={`没有和「${query.trim()}」对得上的项目、流程或设备。`} />
          ) : (
            <div style={css("flex: 1; min-height: 0; overflow: auto; margin: -2px; padding: 2px; display: grid; grid-template-columns: repeat(auto-fill, minmax(300px, 1fr)); grid-auto-rows: max-content; gap: 16px; align-content: start")}>
              {shown.map((p) => (
                <Card
                  key={p.id}
                  p={p}
                  menuOpen={menu?.id === p.id}
                  isRunning={!!runOf(p)}
                  runText={runOf(p) ? `第 ${runOf(p)!.completedNodes}/${runOf(p)!.totalNodes} 步` : ""}
                  notice={notice?.id === p.id ? notice : null}
                  onOpen={() => open(p, "canvas")}
                  onMore={(el) => openMenu(p, el)}
                />
              ))}
              <button type="button" onClick={create} disabled={busy || !!whyEdit} title={whyEdit ? tt(whyEdit) : undefined}
                style={css(whyEdit ? "border-radius: 8px; border: 1.5px dashed #C9CDD3; display: flex; flex-direction: column; align-items: center; justify-content: center; gap: 6px; color: var(--faint); font-size: 13px; min-height: 280px; cursor: default" : "border-radius: 8px; border: 1.5px dashed #C9CDD3; display: flex; flex-direction: column; align-items: center; justify-content: center; gap: 6px; color: var(--text-2); font-size: 13px; min-height: 280px")}>
                <span className="ms" aria-hidden="true" style={css(whyEdit ? "font-size: 24px;" : "font-size: 22px; width: 40px; height: 40px; border-radius: 50%; display: inline-flex; align-items: center; justify-content: center; background: var(--ind-wash); color: var(--ind)")}>{whyEdit ? "lock" : "add"}</span>
                {tt("新建项目")}
                <span style={css("font-size: 11.5px; color: var(--faint)")}>{whyEdit ? tt(control.isField ? "要工艺员以上才能新建" : "远程只能看") : tt("一张空画布")}</span>
              </button>
            </div>
          )}
        </section>
      </div>

      {menu && menuProject ? (
        <>
          <div ref={menuRef} role="menu" aria-label={`${menuProject.name} 的操作`} style={{ ...css(MENU), left: menu.left, top: menu.top }}>
            {menu.confirm ? (
              <div style={css("padding: 8px 10px 6px")}>
                <div style={css("font-size: 13px; font-weight: 600")}>{`把「${menuProject.name}」移到回收站？`}</div>
                <div style={css("font-size: 11.5px; color: var(--muted); margin-top: 4px; line-height: 1.5")}>
                  {tt("文件移到 Runtime 项目文件夹里的回收站（.trash），不会真的删掉，需要时还能拷回来。")}
                </div>
                {menuProject.deployed ? (
                  <div style={css("font-size: 11.5px; color: var(--amber-deep); margin-top: 4px; line-height: 1.5")}>{tt("它现在是部署着的项目：移走后 Runtime 里的设备和流程不变，只是列表里没有它了。")}</div>
                ) : null}
                <div style={css("display: flex; gap: 8px; margin-top: 12px")}>
                  <button type="button" className="btn primary" style={css("background: var(--red)")} onClick={() => remove(menuProject)}>{tt("删掉")}</button>
                  <button type="button" className="btn line" onClick={() => setMenu({ ...menu, confirm: false })}>{tt("不删")}</button>
                </div>
              </div>
            ) : (
              <>
                <button type="button" role="menuitem" style={css(MI)} onClick={() => open(menuProject, "canvas")}>
                  <span className="ms line" aria-hidden="true" style={css("font-size: 18px; color: #6B7280;")}>{"open_in_new"}</span>
                  <span style={css("flex: 1")}>{tt("打开")}</span>
                  <span className="mono" style={css("font-size: 11px; color: var(--faint)")}>{"Enter"}</span>
                </button>
                <button type="button" role="menuitem" aria-haspopup="menu" aria-expanded={menu.sub} style={css(menu.sub ? MI_ON : MI)} onClick={() => setMenu({ ...menu, sub: true })} onMouseEnter={() => setMenu({ ...menu, sub: true })}>
                  <span className="ms line" aria-hidden="true" style={css("font-size: 18px; color: #6B7280;")}>{"schema"}</span>
                  <span style={css("flex: 1")}>{tt("打开其中一个流程")}</span>
                  <span className="ms" aria-hidden="true" style={css("font-size: 16px; color: var(--muted);")}>{"chevron_right"}</span>
                </button>
                <MenuTodo icon="tab" label="在新窗口打开" />
                <div style={css(SEP)}></div>
                <MenuTodo icon="edit" label="重命名" keys="F2" />
                <MenuTodo icon="content_copy" label="复制一份" keys="Ctrl D" />
                <MenuTodo icon="dashboard_customize" label="存成模板" />
                <MenuTodo icon="star" label="收藏" />
                <div style={css(SEP)}></div>
                <MenuTodo icon="ios_share" label="导出项目文件" />
                <MenuTodo icon="group_add" label="共享给…" />
                <button type="button" role="menuitem" style={css(MI)} onClick={() => { location.hash = "#/history?q=" + encodeURIComponent(menuProject.name); }}>
                  <span className="ms line" aria-hidden="true" style={css("font-size: 18px; color: #6B7280;")}>{"history"}</span>
                  <span style={css("flex: 1")}>{tt("看运行记录")}</span>
                </button>
                <div style={css(SEP)}></div>
                <button type="button" role="menuitem" disabled={!!whyEdit} title={whyEdit ? tt(whyEdit) : undefined}
                  style={css(whyEdit ? "display: flex; align-items: center; gap: 12px; width: 100%; height: 38px; padding: 0 12px; border-radius: 8px; text-align: left; font-size: 13px; color: var(--faint); cursor: default" : "display: flex; align-items: center; gap: 12px; width: 100%; height: 38px; padding: 0 12px; border-radius: 8px; text-align: left; font-size: 13px; color: #C42626;")} onClick={() => setMenu({ ...menu, sub: false, confirm: true })}>
                  <span className="ms line" aria-hidden="true" style={css(whyEdit ? "font-size: 18px; color: var(--faint);" : "font-size: 18px; color: #C42626;")}>{"delete"}</span>
                  <span style={css("flex: 1")}>{tt("移到回收站")}</span>
                  <Lock on={!!whyEdit} />
                  <span className="mono" style={css("font-size: 11px; color: var(--faint)")}>{"Del"}</span>
                </button>
                <div style={css("font-size: 11px; color: var(--faint); padding: 6px 12px 4px; line-height: 1.5")}>{tt("回收站在 Runtime 的项目文件夹里，不会真的删掉")}</div>
              </>
            )}
          </div>
          {menu.sub && !menu.confirm ? (
            <div
              ref={subRef}
              role="menu"
              aria-label={`${menuProject.name} 的流程`}
              style={{ ...css(MENU), width: 290, left: menu.left + 254 + 290 > innerWidth ? menu.left - 294 : menu.left + 254, top: menu.top + 44 }}
            >
              <div style={css("font-size: 11px; color: var(--muted); padding: 6px 12px 4px")}>{menuProject.nodeCount > 0 ? tt("这个项目里的 1 个流程") : tt("这个项目里还没有流程")}</div>
              {(
                <button type="button" role="menuitem" style={css("display: flex; align-items: center; gap: 12px; width: 100%; padding: 8px 12px; border-radius: 8px; text-align: left")} onClick={() => goFlow(menuProject.id)}>
                  <span className="ms line" aria-hidden="true" style={css("font-size: 18px; color: #6B7280;")}>{"schema"}</span>
                  <span style={css("flex: 1; min-width: 0")}>
                    <span style={css("display: block; font-size: 13px")}>{menuProject.flowName || tt("流程")}</span>
                    <span style={css("display: block; font-size: 11px; color: var(--muted)")}>{menuProject.nodeCount > 0 ? `${menuProject.nodeCount} 步 · 打开流程设计` : tt("还没有步骤 · 打开流程设计")}</span>
                  </span>
                </button>
              )}
              <div style={css(SEP)}></div>
              <button type="button" disabled title={TODO} style={css("display: flex; align-items: center; gap: 12px; width: 100%; height: 38px; padding: 0 12px; border-radius: 8px; text-align: left; font-size: 13px")}>
                <span className="ms" aria-hidden="true" style={css("font-size: 18px; color: #6B7280;")}>{"add"}</span>
                <span>{tt("在这个项目里新建流程")}</span>
              </button>
            </div>
          ) : null}
        </>
      ) : null}
    </main>
  );
}

function MenuTodo({ icon, label, keys }: { icon: string; label: string; keys?: string }) {
  return (
    <button type="button" role="menuitem" disabled title={TODO} style={css(MI)}>
      <span className="ms line" aria-hidden="true" style={css("font-size: 18px; color: #6B7280;")}>{icon}</span>
      <span style={css("flex: 1")}>{tt(label)}</span>
      {keys ? <span className="mono" style={css("font-size: 11px; color: var(--faint)")}>{keys}</span> : null}
    </button>
  );
}

function Empty({ icon, text, sub, children }: { icon: string; text: string; sub?: string; children?: ReactNode }) {
  return (
    <div style={css("flex: 1; min-height: 0; display: flex; flex-direction: column; align-items: center; justify-content: center; gap: 6px; color: var(--muted); font-size: 13px")}>
      <span className="ms line" aria-hidden="true" style={css("font-size: 28px; color: var(--faint);")}>{icon}</span>
      <span>{tt(text)}</span>
      {sub ? <span style={css("font-size: 11.5px; color: var(--faint)")}>{tt(sub)}</span> : null}
      {children}
    </div>
  );
}

function Card({ p, menuOpen, isRunning, runText, notice, onOpen, onMore }: {
  p: ProjectSummaryDto; menuOpen: boolean; isRunning: boolean; runText: string; notice: Notice | null;
  onOpen: () => void; onMore: (el: HTMLElement) => void;
}) {
  const devices = p.canvas.devices.length;
  const flows = p.nodeCount > 0 ? 1 : 0;
  return (
    <div
      role="button"
      tabIndex={0}
      aria-label={`打开「${p.name}」`}
      onClick={onOpen}
      onKeyDown={(e) => { if (e.key === "Enter" && e.target === e.currentTarget) onOpen(); }}
      className={menuOpen ? "mc-pcard open" : "mc-pcard"}
      style={css("border-radius: 8px; background: #fff; overflow: hidden; display: flex; flex-direction: column; cursor: pointer")}
    >
      <div className="mc-pthumb" style={css("border-bottom: 1px solid var(--line-soft)")}>
        <Thumb canvas={p.canvas} />
      </div>
      <div style={css("padding: 10px 12px 12px")}>
        <div style={css("display: flex; align-items: center; gap: 6px")}>
          <span style={css("font-size: 14px; font-weight: 600; flex: 1; white-space: nowrap; overflow: hidden; text-overflow: ellipsis")} title={p.name}>{p.name}</span>
          {/* 在跑：名字右边一个小状态牌（2026-12-12 用户从四种里选的；原来是一整条淡绿底的胶囊，用户说丑） */}
          {isRunning && !p.error ? (
            <span className="mono" title={tt("流程在跑")} style={css("flex: none; height: 20px; padding: 0 6px; border-radius: 5px; box-shadow: inset 0 0 0 1.5px var(--green); color: var(--green); font-size: 11px; font-weight: 600; letter-spacing: .04em; display: inline-flex; align-items: center")}>{"RUN"}</span>
          ) : null}
          <button
            type="button"
            data-more=""
            title={tt("更多")}
            aria-label={tt("更多")}
            aria-haspopup="menu"
            aria-expanded={menuOpen}
            onClick={(e) => { e.stopPropagation(); onMore(e.currentTarget); }}
            onKeyDown={(e) => e.stopPropagation()}
            style={css(menuOpen
              ? "width: 26px; height: 26px; border-radius: 50%; background: #E8EAEE; color: var(--text); display: inline-flex; align-items: center; justify-content: center"
              : "width: 26px; height: 26px; border-radius: 50%; color: var(--slate); display: inline-flex; align-items: center; justify-content: center")}
          >
            <span className="ms" aria-hidden="true" style={css("font-size: 18px;")}>{"more_horiz"}</span>
          </button>
        </div>
        <div style={css("font-size: 11.5px; color: var(--muted); display: flex; align-items: center; gap: 4px; white-space: nowrap; overflow: hidden")}>
          <span className="ms line" aria-hidden="true" style={css("font-size: 13px; color: var(--teal)")}>{"precision_manufacturing"}</span>
          {`${devices} 台设备 · ${flows} 个流程 · ${when(p.modifiedAt)} 改过`}
        </div>
        <div style={css("font-size: 11.5px; color: var(--text-2); margin-top: 6px; display: flex; align-items: center; gap: 4px; white-space: nowrap; overflow: hidden; text-overflow: ellipsis")}>
          <span className="ms line" aria-hidden="true" style={css("font-size: 13px; color: var(--ind);")}>{"schema"}</span>
          {flows ? `${p.flowName} · ${p.nodeCount} 步` : tt("还没有流程")}
          {p.publishedVersion ? <span className="mono" style={css("color: var(--muted)")}>{` · v${p.publishedVersion}`}</span> : null}
        </div>
        {p.reviewText ? (
          <div style={css("font-size: 11px; color: #BA7517; margin-top: 2px; display: flex; align-items: center; gap: 6px")}>
            <span className="ms" aria-hidden="true" style={css("font-size: 13px")}>{"rate_review"}</span>
            {tt(p.reviewText)}
          </div>
        ) : null}
        {p.error ? (
          <div style={css("font-size: 11px; color: #C42626; margin-top: 2px")}>{"存档读不了：" + p.error}</div>
        ) : isRunning ? (
          <div style={css("font-size: 11.5px; color: var(--muted); margin-top: 6px")}>{`流程在跑 · ${runText}`}</div>
        ) : p.deployed ? (
          <div style={css("font-size: 11.5px; color: var(--muted); margin-top: 6px; display: flex; align-items: center; gap: 6px")}>
            <span style={css("width: 6px; height: 6px; border-radius: 50%; background: var(--ind)")}></span>
            {tt("已部署到 Runtime")}
          </div>
        ) : null}
        {notice ? (
          <div role={notice.bad ? "alert" : "status"} style={css(notice.bad ? "font-size: 11px; color: #C42626; margin-top: 4px; line-height: 1.45" : "font-size: 11px; color: var(--muted); margin-top: 4px; line-height: 1.45")}>{notice.text}</div>
        ) : null}
      </div>
    </div>
  );
}
