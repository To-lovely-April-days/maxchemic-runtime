import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { api } from "../api/rest";
import { useLive, useTagSubscription } from "../api/live";
import type { InterlockRuleDto, InterlockStateDto, InterlocksDto, InterlockTestRunDto } from "../api/types";
import { Body, Foot, Head, Modal, Note } from "../app/dialog";
import { clock, num, whenAt } from "../app/format";
import { go } from "../app/router";
import { useControl } from "../app/control";
import { can, P, roleWhy, useMe } from "../app/permissions";
import { readCanvas, type Canvas, type Raw } from "../canvas/archive";
import { css } from "../design/css";
import { t as tt } from "../i18n";
import { saveBlob } from "./history/model";
import { MiniCanvas } from "./interlocks/MiniCanvas";
import { BypassDialog, DeleteDialog, EditPanel, ResetDialog, TestBox, UnbypassDialog } from "./interlocks/Dialogs";

/**
 * 联锁（#/interlocks，画板 Helm-Interlock / InterlockEdit / IlBypass / IlReset）：
 * 上面是部署着的工艺画布（设备上标它参与的联锁编号，红的是已触发）和现在的情况；下面是因果表（一行一个原因，一列一个动作）；
 * 右边是选中的那条：触发了做了什么、试一下、旁路、现场复位、改、删。
 * 联锁在这台 Runtime 里执行，不是 PLC 里的硬联锁——页面上写明。
 */

export const STATE_LOOK: Record<InterlockStateDto["state"], { text: string; color: string }> = {
  Armed: { text: "待命", color: "#1D9E75" },
  Counting: { text: "条件成立，在等持续时间", color: "#BA7517" },
  Tripped: { text: "已触发", color: "#C42626" },
  AwaitReset: { text: "恢复了 · 等复位", color: "#BA7517" },
  Disabled: { text: "停用", color: "#9AA1AC" },
};

export function useDeviceNames() {
  const devices = useLive((s) => s.devices);
  return useCallback((id: string) => devices.find((d) => d.id === id)?.name ?? id, [devices]);
}

export function causeText(r: InterlockRuleDto, name: (id: string) => string, tagName: (tag: string) => string): string {
  if (r.cause.kind === "disconnected") return "通讯中断";
  return `${tagName(r.cause.tag ?? "")} ${r.cause.kind === "above" ? ">" : "<"} ${num(r.cause.limit)}`;
}

export function Interlocks() {
  const [d, setD] = useState<InterlocksDto | null>(null);
  const [err, setErr] = useState<string | null>(null);
  const [sel, setSel] = useState<number | null>(null);
  const [mode, setMode] = useState<null | "edit" | "new">(null);
  const [dlg, setDlg] = useState<null | "bypass" | "unbypass" | "reset" | "delete">(null);
  const [testing, setTesting] = useState(false);
  const [canvas, setCanvas] = useState<Canvas | null>(null);
  const [projectName, setProjectName] = useState<string | null>(null);
  const devices = useLive((s) => s.devices);
  const tags = useLive((s) => s.tags);
  const me = useMe();
  const control = useControl();
  const name = useDeviceNames();
  const tagName = useCallback((tag: string) => {
    const t = tags[tag];
    const dot = tag.indexOf(".");
    return `${dot > 0 ? name(tag.slice(0, dot)) : ""} ${t?.displayName || (dot > 0 ? tag.slice(dot + 1) : tag)}`.trim();
  }, [tags, name]);
  useTagSubscription(devices.map((x) => x.id));

  const load = useCallback(() => api.interlocks().then((x) => { setD(x); setErr(null); }, (e: Error) => setErr(e.message)), []);
  useEffect(() => {
    void load();
    const h = setInterval(() => void load(), 2000);
    return () => clearInterval(h);
  }, [load]);
  useEffect(() => {
    api.projects().then(async (list) => {
      const p = list.find((x) => x.deployed);
      if (!p) return;
      setProjectName(p.name);
      const raw = await api.project(p.id);
      setCanvas(readCanvas((typeof raw === "string" ? JSON.parse(raw) : raw) as Raw));
    }, () => {});
  }, []);
  useEffect(() => { if (d && sel == null && d.rules.length) setSel(d.rules[0].number); }, [d, sel]);

  const rules = d?.rules ?? [];
  const states = new Map((d?.states ?? []).map((s) => [s.number, s]));
  const rule = rules.find((r) => r.number === sel) ?? null;
  const st = rule ? states.get(rule.number) ?? null : null;
  // 因果表的动作列：用到过的设备（进安全状态）+ 报警 + 流程暂停
  const actionDevices = useMemo(() => [...new Set(rules.flatMap((r) => r.safeDevices))], [rules]);
  const tripped = rules.filter((r) => ["Tripped", "AwaitReset"].includes(states.get(r.number)?.state ?? "")).map((r) => r.number);
  const bypassed = rules.filter((r) => states.get(r.number)?.bypass);
  const fieldWhy = control.isField ? null : "只能在现场工作站做";
  const editWhy = !can(P.InterlockEdit, me) ? roleWhy(P.InterlockEdit, me) : fieldWhy;
  // 全部测试：不动设备，工艺员就能做（不用在现场）
  const testWhy = roleWhy(P.InterlockTest, me);
  const [testBusy, setTestBusy] = useState(false);
  const [testRun, setTestRun] = useState<InterlockTestRunDto | null>(null);
  const testAll = async () => {
    setTestBusy(true);
    try { setTestRun(await api.testAllInterlocks()); void load(); } catch (e) { setErr((e as Error).message); } finally { setTestBusy(false); }
  };

  const exportCsv = () => {
    const head = ["编号", "名字", "设备", "条件", "持续 (s)", ...actionDevices.map((x) => `${name(x)} 进安全状态`), "严重报警", "流程暂停", "解除", "状态", "旁路到"];
    const rows = rules.map((r) => {
      const s = states.get(r.number);
      return [r.number, r.name, name(r.cause.deviceId), causeText(r, name, tagName), r.delaySeconds, ...actionDevices.map((x) => (r.safeDevices.includes(x) ? "●" : "")),
        r.alarm ? "●" : "", r.pauseFlow ? "●" : "", r.reset === "auto" ? "自动" : "现场复位", s ? STATE_LOOK[s.state].text : "", s?.bypass ? s.bypass.until : ""];
    });
    const cell = (v: unknown) => { const x = String(v ?? ""); return /[",\n]/.test(x) ? `"${x.replace(/"/g, '""')}"` : x; };
    const text = "﻿" + [head, ...rows].map((r) => r.map(cell).join(",")).join("\r\n");
    saveBlob(new Blob([text], { type: "text/csv;charset=utf-8" }), `联锁表-v${d?.version ?? 0}.csv`);
  };

  const COLS = `32px minmax(150px,1.4fr) minmax(150px,1.3fr) 52px ${actionDevices.map(() => "64px").join(" ")} 56px 56px 72px minmax(120px,1fr)`;
  const dot = (on: boolean, color: string) => (
    <span style={css("display: flex; justify-content: center")}>
      {on ? <span style={{ ...css("width: 10px; height: 10px; border-radius: 50%"), background: color }}></span> : <span style={css("width: 6px; height: 6px; border-radius: 50%; background: #E2E4E9")}></span>}
    </span>
  );

  return (
    <main className="page" style={css("flex: 1 1 auto; min-height: 0")}>
      <section className="card" style={css("display: flex; align-items: center; gap: 16px; flex: none")}>
        <button type="button" className="round line" title={tt("回到工艺画布")} aria-label={tt("回到工艺画布")} onClick={() => go("canvas")}>
          <span className="ms" aria-hidden="true" style={css("font-size: 20px;")}>{"arrow_back"}</span>
        </button>
        <div style={css("min-width: 0")}>
          <div className="muted" style={css("font-size: 11px")}>{tt(`工艺设计 / ${projectName ?? "—"}`)}</div>
          <div style={css("display: flex; align-items: baseline; gap: 12px")}>
            <span style={css("font-size: 20px; font-weight: 600")}>{tt("联锁")}</span>
            <span className="muted" style={css("font-size: 12px")}>{tt(`${rules.length} 条${tripped.length ? ` · ${tripped.length} 条已触发` : ""}${bypassed.length ? ` · ${bypassed.length} 条旁路中` : ""}`)}</span>
          </div>
        </div>
        <span style={css("flex: 1")}></span>
        <span style={css("font-size: 12px; color: var(--muted); text-align: right; line-height: 1.4")}>
          {tt("在这台 Runtime 里执行，每 0.5 s 查一次")}<br />{tt("不是 PLC 里的硬联锁：Runtime 停了它也就不管了")}
        </span>
        <button type="button" className="btn line" disabled={!rules.length || !!testWhy || testBusy} title={testWhy ? tt(testWhy) : tt("每一条都算一遍、查设备和读数还在不在；不会真的发给设备")}
          style={css(testWhy ? "opacity: .45" : "")} onClick={() => void testAll()}>
          <span className="ms" aria-hidden="true" style={css("font-size: 18px;")}>{testWhy ? "lock" : "fact_check"}</span>{tt(testBusy ? "正在测…" : "全部测试")}
        </button>
        <button type="button" className="btn line" disabled={!rules.length} onClick={exportCsv}>
          <span className="ms" aria-hidden="true" style={css("font-size: 18px;")}>{"download"}</span>{tt("导出联锁表")}
        </button>
        <button type="button" className="btn primary" style={css(editWhy ? "background: var(--text); opacity: .45" : "background: var(--text)")} disabled={!!editWhy}
          title={editWhy ? tt(editWhy) : undefined} onClick={() => { setMode("new"); setTesting(false); }}>
          <span className="ms" aria-hidden="true" style={css("font-size: 18px;")}>{editWhy ? "lock" : "add"}</span>{tt("加一条")}
        </button>
      </section>
      {err ? <div className="check err" style={css("flex: none; align-items: center")}><span className="ms" aria-hidden="true">{"error"}</span><span>{tt("联锁读不到：") + err}</span></div> : null}
      <div className="row" style={css("flex: 1 1 auto; min-height: 0; align-items: stretch")}>
        <div style={css("flex: 1; min-width: 0; display: flex; flex-direction: column; gap: 16px; min-height: 0")}>
          <section className="card" style={css("flex: none; display: flex; gap: 18px; align-items: stretch")}>
            <div style={css("position: relative; width: 640px; height: 300px; flex: none; overflow: hidden; border-radius: 12px; background: #fff; box-shadow: inset 0 0 0 1px var(--line-soft)")}>
              <div style={css("position: absolute; inset: 0; display: flex")}>
                {canvas ? (
                    <MiniCanvas canvas={canvas} width={640} height={272} badges={(id) => {
                        const ns = rules.filter((r) => r.cause.deviceId === id || r.safeDevices.includes(id)).map((r) => r.number);
                        return ns.length ? ns.map((n) => (
                          <span key={n} style={{ ...css("min-width: 18px; height: 18px; padding: 0 4px; border-radius: 5px; color: #fff; font-size: 11px; font-weight: 700; display: inline-flex; align-items: center; justify-content: center; font-family: var(--mono)"), background: tripped.includes(n) ? "#C42626" : states.get(n)?.bypass ? "#BA7517" : "#16181D" }}>{n}</span>
                        )) : null;
                      }} />
                  ) : <div style={css("margin: auto; color: var(--faint); font-size: 12.5px")}>{tt("没有部署着的项目，画不出工艺画布")}</div>}
              </div>
              <div style={css("position: absolute; left: 10px; bottom: 8px; font-size: 11px; color: var(--muted); z-index: 4")}>{tt("设备上的数字是它参与的联锁 · 红色是已触发 · 琥珀色是旁路中")}</div>
            </div>
            <div style={css("flex: 1; min-width: 0; display: flex; flex-direction: column; font-size: 12.5px")}>
              <div style={css("font-size: 13px; font-weight: 600; margin-bottom: 4px")}>{tt("现在")}</div>
              {[
                ["联锁", `${rules.length} 条${rules.some((r) => !r.enabled) ? `（${rules.filter((r) => !r.enabled).length} 条停用）` : ""}`, null],
                ["已触发", tripped.length ? `${tripped.length} 条 · ${tripped.map((n) => n + " 号").join("、")}` : "没有", tripped.length ? "#C42626" : null],
                ["旁路中", bypassed.length ? `${bypassed.length} 条 · ${bypassed.map((r) => `${r.number} 号到 ${clock(states.get(r.number)!.bypass!.until)}`).join("、")}` : "没有", bypassed.length ? "#BA7517" : null],
                ["联锁表", d ? `v${d.version}${d.updatedBy ? ` · ${d.updatedBy} ${whenAt(d.updatedAt)} 改的` : ""}` : "—", null],
                ["执行在", "这台 Runtime（没有接 PLC）", null],
                lastTestRow(d?.lastTest ?? null, d?.version ?? 0),
              ].map(([k, v, c]) => (
                <div key={k as string} style={css(`display: flex; gap: 10px; padding: 7px 0; border-bottom: 1px solid var(--line-soft); ${k === "上次全部测试" && d?.lastTest ? "cursor: pointer" : ""}`)}
                  title={k === "上次全部测试" && d?.lastTest ? tt("点一下看每一条") : undefined} onClick={() => { if (k === "上次全部测试" && d?.lastTest) setTestRun(d.lastTest); }}>
                  <span className="muted" style={css("white-space: nowrap")}>{tt(k as string)}</span>
                  <span style={css("flex: 1")}></span>
                  <span style={{ ...css("text-align: right; font-weight: 500"), color: (c as string | null) ?? "var(--text)" }}>{tt(v as string)}</span>
                </div>
              ))}
            </div>
          </section>
          <section className="card" style={css("flex: 1; min-height: 0; display: flex; flex-direction: column")}>
            <div style={css("display: flex; align-items: baseline; gap: 10px; margin-bottom: 8px")}>
              <h3 style={css("margin: 0")}>{tt("因果表")}</h3>
              <span className="muted" style={css("font-size: 12px")}>{tt("每一行是一个原因，每一列是一个动作，点表示这个原因会触发这个动作")}</span>
            </div>
            <div style={css("flex: 1; min-height: 0; overflow: auto")}>
              <div style={{ ...css("display: grid; gap: 8px; align-items: end; padding: 0 10px 8px; font-size: 11.5px; color: var(--muted); border-bottom: 1px solid var(--line); min-width: max-content"), gridTemplateColumns: COLS }}>
                <span>{"#"}</span><span>{tt("原因 · 哪台设备")}</span><span>{tt("条件")}</span><span>{tt("持续")}</span>
                {actionDevices.map((x) => <span key={x} style={css("text-align: center; line-height: 1.3")}>{name(x)}<br />{tt("进安全状态")}</span>)}
                <span style={css("text-align: center; line-height: 1.3")}>{tt("严重")}<br />{tt("报警")}</span>
                <span style={css("text-align: center; line-height: 1.3")}>{tt("流程")}<br />{tt("暂停")}</span>
                <span>{tt("解除")}</span><span>{tt("状态")}</span>
              </div>
              {rules.map((r) => {
                const s = states.get(r.number);
                const hot = s && ["Tripped", "AwaitReset"].includes(s.state);
                const color = hot ? "#C42626" : s?.bypass ? "#BA7517" : "#16181D";
                const look = s ? STATE_LOOK[s.state] : STATE_LOOK.Armed;
                return (
                  <button key={r.number} type="button" onClick={() => { setSel(r.number); setMode(null); setTesting(false); }}
                    style={{ ...css("display: grid; gap: 8px; align-items: center; width: 100%; text-align: left; padding: 10px; border-radius: 10px; font-size: 12.5px; min-width: max-content"), gridTemplateColumns: COLS,
                      ...(sel === r.number ? css("background: var(--well); box-shadow: inset 0 0 0 1.5px var(--text)") : hot ? css("background: #FDECEC") : {}), ...(r.enabled ? {} : css("opacity: .55")) }}>
                    <span className="mono" style={css("color: var(--muted)")}>{r.number}</span>
                    <span style={css("font-weight: 600; min-width: 0; overflow: hidden; text-overflow: ellipsis; white-space: nowrap")} title={r.name}>{name(r.cause.deviceId)}<span className="muted" style={css("font-weight: 400")}>{` · ${r.name}`}</span></span>
                    <span className="mono" style={css("min-width: 0; overflow: hidden; text-overflow: ellipsis; white-space: nowrap")}>{causeText(r, name, tagName)}</span>
                    <span className="mono">{r.delaySeconds ? `${num(r.delaySeconds)} s` : tt("马上")}</span>
                    {actionDevices.map((x) => <span key={x}>{dot(r.safeDevices.includes(x), color)}</span>)}
                    {dot(r.alarm, color)}
                    {dot(r.pauseFlow, color)}
                    <span style={css("color: var(--text-2)")}>{tt(r.reset === "auto" ? "自动" : "现场复位")}</span>
                    <span style={{ ...css("display: inline-flex; align-items: center; gap: 6px; white-space: nowrap; font-weight: 600"), color: s?.bypass ? "#BA7517" : look.color }}>
                      <span className={s?.state === "Tripped" ? "blink" : ""} style={{ ...css("width: 8px; height: 8px; border-radius: 50%"), background: s?.bypass ? "#BA7517" : look.color }}></span>
                      {s?.bypass ? tt(`旁路到 ${clock(s.bypass.until)}`) : tt(look.text + (s?.state === "Tripped" && s.trippedAt ? ` ${clock(s.trippedAt)}` : ""))}
                    </span>
                  </button>
                );
              })}
              {d && !rules.length ? <div className="muted" style={css("padding: 20px 10px")}>{tt("还没有联锁。点右上角「加一条」：选一个原因（读数超限或设备断线）和触发时要做的事。")}</div> : null}
            </div>
          </section>
        </div>
        <section className="card" style={css("width: 380px; flex: none; display: flex; flex-direction: column; min-height: 0; overflow: auto")}>
          {mode ? (
            <EditPanel key={mode + (rule?.number ?? 0)} rule={mode === "edit" ? rule : null} version={d?.version ?? 0} tagName={tagName} name={name}
              onCancel={() => setMode(null)} onSaved={(r) => { setMode(null); setSel(r.number); void load(); }} />
          ) : rule && st ? (
            <Detail rule={rule} st={st} name={name} tagName={tagName} testing={testing} setTesting={setTesting}
              editWhy={editWhy} fieldWhy={fieldWhy} onEdit={() => setMode("edit")} onDialog={setDlg} />
          ) : <div className="muted" style={css("padding: 20px 0")}>{tt(rules.length ? "点左边一行看详细" : "还没有联锁")}</div>}
        </section>
      </div>
      {rule && dlg === "bypass" ? <BypassDialog rule={rule} causeText={causeText(rule, name, tagName)} name={name} onClose={() => setDlg(null)} onDone={() => { setDlg(null); void load(); }} /> : null}
      {rule && dlg === "unbypass" ? <UnbypassDialog rule={rule} onClose={() => setDlg(null)} onDone={() => { setDlg(null); void load(); }} /> : null}
      {rule && st && dlg === "reset" ? <ResetDialog rule={rule} st={st} name={name} onClose={() => setDlg(null)} onDone={() => { setDlg(null); void load(); }} /> : null}
      {rule && dlg === "delete" ? <DeleteDialog rule={rule} onClose={() => setDlg(null)} onDone={() => { setDlg(null); setSel(null); void load(); }} /> : null}
      {testRun ? <TestAllDialog run={testRun} onClose={() => setTestRun(null)} /> : null}
    </main>
  );
}

/** 「上次全部测试」那一行：几时、谁、都通过还是几条没通过；之后联锁表改过就说一声 */
function lastTestRow(t: InterlockTestRunDto | null, version: number): [string, string, string | null] {
  if (!t) return ["上次全部测试", "还没测过", "var(--faint)"];
  const stale = t.tableVersion !== version ? " · 之后表改过，再测一次" : "";
  return ["上次全部测试", `${whenAt(t.at)} · ${t.by} · ${t.failed ? `${t.failed} 条没通过` : "都通过"}${stale}`, t.failed ? "#C42626" : stale ? "#BA7517" : null];
}

/** 全部测试的结果：一条一行（通过 / 没通过 / 停用没测） */
function TestAllDialog({ run, onClose }: { run: InterlockTestRunDto; onClose: () => void }) {
  const look = { pass: ["check_circle", "var(--green)", "通过"], fail: ["error", "#C42626", "没通过"], skip: ["remove_circle", "var(--faint)", "没测"] } as const;
  return (
    <Modal label="全部测试" width={720} onClose={onClose}>
      <Head icon="fact_check" title={run.failed ? `全部测试：${run.failed} 条没通过` : "全部测试：都通过"} onClose={onClose}
        sub={tt(`${whenAt(run.at)} · ${run.by} · 联锁表 v${run.tableVersion} · ${run.passed} 条通过${run.skipped ? ` · ${run.skipped} 条停用没测` : ""}`)}
        warn={run.failed ? tt("没通过的要改：点那一条的「改」") : undefined} />
      <Body>
        {run.items.map((i) => {
          const [icon, color, word] = look[i.result];
          return (
            <div key={i.number} style={css("display: grid; grid-template-columns: 34px 20px minmax(0, 1fr) 64px; gap: 10px; align-items: start; padding: 9px 0; border-bottom: 1px solid var(--line-soft); font-size: 12.5px")}>
              <span className="mono" style={css("font-weight: 700")}>{i.number}</span>
              <span className="ms" aria-hidden="true" style={css(`font-size: 18px; color: ${color}`)}>{icon}</span>
              <div style={css("min-width: 0")}>
                <div style={css("font-weight: 600")}>{i.name}</div>
                <div style={css(`color: ${i.result === "fail" ? "#C42626" : "var(--text-2)"}; line-height: 1.5`)}>{tt(i.text)}</div>
              </div>
              <span style={css(`text-align: right; font-weight: 600; color: ${color}`)}>{tt(word)}</span>
            </div>
          );
        })}
        <Note>{tt("全部测试只是算和查：每一条假设条件成立、不成立各算一遍，再查用到的设备和读数还在不在。不会让设备进安全状态、不报警、不停流程；要验证设备真的会动，得在现场做一次真的触发。")}</Note>
      </Body>
      <Foot><button type="button" className="btn primary" style={css("background: var(--text)")} onClick={onClose}>{tt("知道了")}</button></Foot>
    </Modal>
  );
}

function Detail({ rule, st, name, tagName, testing, setTesting, editWhy, fieldWhy, onEdit, onDialog }: {
  rule: InterlockRuleDto; st: InterlockStateDto; name: (id: string) => string; tagName: (t: string) => string;
  testing: boolean; setTesting: (v: boolean) => void; editWhy: string | null; fieldWhy: string | null;
  onEdit: () => void; onDialog: (d: "bypass" | "unbypass" | "reset" | "delete") => void;
}) {
  const me = useMe();
  const look = STATE_LOOK[st.state];
  const bypassWhy = !can(P.InterlockBypass, me) ? roleWhy(P.InterlockBypass, me) : fieldWhy ?? (!rule.enabled ? "停用着，不用旁路" : null);
  const resetWhy = !can(P.InterlockReset, me) ? roleWhy(P.InterlockReset, me) : fieldWhy
    ?? (st.state === "Tripped" ? (rule.cause.kind === "disconnected" ? `${name(rule.cause.deviceId)}还没连上，不能复位` : "条件还没恢复，不能复位")
      : st.state !== "AwaitReset" ? "现在不用复位" : null);
  const Row = ({ k, v, color }: { k: string; v: string; color?: string }) => (
    <div style={css("display: flex; gap: 10px; padding: 7px 0; border-bottom: 1px solid var(--line-soft); font-size: 12.5px")}>
      <span className="muted" style={css("white-space: nowrap")}>{tt(k)}</span>
      <span style={css("flex: 1")}></span>
      <span style={{ ...css("text-align: right; font-weight: 500; overflow-wrap: anywhere"), color: color ?? "var(--text)" }}>{tt(v)}</span>
    </div>
  );
  const actions = [...rule.safeDevices.map((x) => `${name(x)}进入安全状态`), ...(rule.alarm ? ["报严重报警"] : []), ...(rule.pauseFlow ? ["流程暂停"] : [])].join(" · ");
  return (
    <>
      <div style={{ ...css("font-size: 12px; font-weight: 600"), color: st.bypass ? "#BA7517" : look.color }}>
        {tt(`${rule.number} 号 · ${st.bypass ? `旁路到 ${clock(st.bypass.until)}` : look.text}${st.state === "Tripped" && st.trippedAt ? ` ${clock(st.trippedAt, true)}` : ""}`)}
      </div>
      <div style={css("font-size: 18px; font-weight: 600; margin: 2px 0 8px")}>{rule.name}</div>
      <Row k="条件" v={`${causeText(rule, name, tagName)}${rule.delaySeconds ? `，持续 ${num(rule.delaySeconds)} s` : ""}`} />
      <Row k={st.state === "Tripped" || st.state === "AwaitReset" ? "已经做了" : "会做"} v={st.done ?? (actions || "—")} color={st.done && /没能|没暂停/.test(st.done) ? "#C42626" : undefined} />
      <Row k="现在" v={st.now ?? "—"} color={st.state === "Tripped" ? "#C42626" : undefined} />
      {st.tripValue != null && st.trippedAt ? <Row k="触发时" v={`${num(st.tripValue)} · ${clock(st.trippedAt, true)}`} /> : null}
      <Row k="解除" v={rule.reset === "auto" ? "条件恢复就自动解除" : "条件恢复后，要人到现场复位"} />
      {st.bypass ? <Row k="旁路" v={`到 ${clock(st.bypass.until)} · ${st.bypass.by} 申请、${st.bypass.approvedBy} 批准 · ${st.bypass.reason}`} color="#BA7517" /> : null}
      {st.lastReset ? <Row k="上次复位" v={st.lastReset} /> : null}
      <Row k="执行在" v="这台 Runtime（每 0.5 s 查一次）" />
      <Row k="上次改" v={rule.updatedBy ? `${rule.updatedBy} · ${whenAt(rule.updatedAt)} · 签了名` : "—"} />
      {testing ? <TestBox rule={rule} tagName={tagName} name={name} onClose={() => setTesting(false)} /> : null}
      <span style={css("flex: 1")}></span>
      {st.state === "AwaitReset" || st.state === "Tripped" ? (
        <div style={css("font-size: 11.5px; color: var(--muted); margin: 10px 0 4px")}>
          {tt(rule.cause.kind === "disconnected" && st.state === "Tripped" ? `${name(rule.cause.deviceId)}连上之前不能复位；复位只能在现场工作站做。` : rule.reset === "field" ? "条件恢复以后，到现场看过再复位；复位只能在现场工作站做。" : "条件恢复就自动解除。")}
        </div>
      ) : null}
      <div style={css("display: flex; flex-wrap: wrap; gap: 8px; margin-top: 10px")}>
        <button type="button" className="btn line" onClick={() => setTesting(!testing)}>
          <span className="ms" aria-hidden="true" style={css("font-size: 18px;")}>{"science"}</span>{tt("试一下")}
        </button>
        {st.bypass ? (
          <button type="button" className="btn line" disabled={!!bypassWhy} title={bypassWhy ? tt(bypassWhy) : tt("提前结束旁路，联锁马上恢复")} style={css(bypassWhy ? "opacity: .45" : "")} onClick={() => onDialog("unbypass")}>
            <span className="ms" aria-hidden="true" style={css("font-size: 18px;")}>{bypassWhy ? "lock" : "shield"}</span>{tt("结束旁路")}
          </button>
        ) : (
          <button type="button" className="btn line" disabled={!!bypassWhy} title={bypassWhy ? tt(bypassWhy) : undefined} style={css(bypassWhy ? "opacity: .45" : "")} onClick={() => onDialog("bypass")}>
            <span className="ms" aria-hidden="true" style={css("font-size: 18px;")}>{bypassWhy ? "lock" : "do_not_disturb_on"}</span>{tt("旁路…")}
          </button>
        )}
        <button type="button" className="btn line" disabled={!!editWhy} title={editWhy ? tt(editWhy) : undefined} style={css(editWhy ? "opacity: .45" : "")} onClick={onEdit}>{tt("改")}</button>
        <button type="button" className="btn line" disabled={!!editWhy} title={editWhy ? tt(editWhy) : undefined} style={css(editWhy ? "opacity: .45; color: #C42626" : "color: #C42626")} onClick={() => onDialog("delete")}>{tt("删")}</button>
        <span style={css("flex: 1")}></span>
        {rule.reset === "field" ? (
          <button type="button" className="btn primary" style={css(resetWhy ? "background: var(--text); opacity: .45" : "background: var(--text)")} disabled={!!resetWhy}
            title={resetWhy ? tt(resetWhy) : undefined} onClick={() => onDialog("reset")}>
            <span className="ms" aria-hidden="true" style={css("font-size: 18px;")}>{resetWhy ? "lock" : "restart_alt"}</span>{tt("现场复位")}
          </button>
        ) : null}
      </div>
    </>
  );
}
