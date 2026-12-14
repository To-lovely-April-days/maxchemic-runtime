import { useEffect, useState, type ReactNode } from "react";
import { api } from "../../api/rest";
import { css } from "../../design/css";
import { t as tt } from "../../i18n";
import { deviceIcon, deviceImage } from "../../app/deviceImages";
import { choiceOf, type CommandParameterDto, type DeviceUsageDto, NotifyChannelBriefDto, NotifyPersonDto, SampleLocationDto } from "../../api/types";
import { combineOf, execOf, moreConds, policyOf, props, setExec, setParam, setPolicy, setProps, setTimeLimit, str, timeLimitOf, walk, waitMode, type EditNode, type MoreCond, type Policy, type Raw } from "../../flow/archive";
import {
  cleanVar, commandOf, deviceName, deviceOf, isExpr, mentions, nodeId, OPS, overrides, suggestions, symbolOf, TIME_UNITS, title, whoDoes, type Ctx,
  logItems, notifyChannels, regulateKind,
  meaningsOf,
} from "./model";
import { Box, Check, DeviceDot, Hint, KV, Label, NOT_YET, Section, Seg, Select, StepSym, UnitSelect } from "./ui";
import type { SlotTarget } from "./Lanes";
import { loopProblems } from "../../canvas/loops";

/**
 * 右边的属性面板：按选中那一步的类型，照对应的画板（Helm-DvFlow / GnWait / LgWait / LgIf / LgRepeat / LgPar / GnVar）摆，
 * 只放 Runtime 认的属性（FlowCompiler 按这些名字读）。画板上有、Runtime 做不了的，按钮灰着，鼠标移上去写「还没做」。
 */

export type Change = (f: (n: EditNode) => EditNode, coalesce?: string) => void;

type Props = {
  ctx: Ctx;
  node: EditNode;
  number: number | undefined;
  change: Change;
  canUp: boolean;
  canDown: boolean;
  onMove: (d: -1 | 1) => void;
  onCopy: () => void;
  confirming: boolean;
  setConfirming: (v: boolean) => void;
  onDelete: () => void;
  slotTarget: SlotTarget;
  onSlot: (t: SlotTarget) => void;
  onSelect: (id: string) => void;
};

/** 数：规范写法存成数（和旧程序的存档一样），打到一半（「1.」）或变量存成字符串 */
function numOrStr(v: string): number | string {
  const t = v.trim();
  if (t !== "" && /^-?\d+(\.\d+)?$/.test(t) && String(Number(t)) === t) return Number(t);
  return v;
}

function isNumberLike(v: string) {
  return v.trim() !== "" && Number.isFinite(Number(v.trim()));
}

/** 输入时先留着打的字（「1.」），离开再按存的值显示 */
function NumBox(p: { value: string; onChange: (v: string) => void } & Omit<Parameters<typeof Box>[0], "value" | "onChange">) {
  const [draft, setDraft] = useState<string | null>(null);
  return (
    <span style={css("display: contents")} onBlur={() => setDraft(null)}>
      <Box {...p} value={draft ?? p.value} onChange={(v) => { setDraft(v); p.onChange(v); }} />
    </span>
  );
}

function Diags({ ctx, id }: { ctx: Ctx; id: string }) {
  const list = ctx.diag.get(id) ?? [];
  if (!list.length) return null;
  return (
    <div style={css("display: flex; flex-direction: column; gap: 6px; margin-top: 12px")}>
      {list.map((d, i) => (
        <div key={i} className={d.severity === "Error" ? "check err" : "check warn"}>
          <span className="ms" aria-hidden="true">{d.severity === "Error" ? "error" : "warning"}</span>
          <span>{d.message}</span>
        </div>
      ))}
    </div>
  );
}

// ---- 跑的时候：出错了 ----

function PolicyBox({ ctx, node, change }: { ctx: Ctx; node: EditNode; change: Change }) {
  const p = policyOf(node);
  const set = (q: Partial<Policy>, key?: string) => change((n) => setPolicy(n, { ...policyOf(n), ...q }), key);
  const retryN = p.kind === "Retry" ? p.retryCount : 2;
  return (
    <Section title={tt("跑的时候")} sub={tt("调度按这几条处理这一步")}>
      {!["setVariable", "log", "end"].includes(node.kind) ? <LimitBox node={node} change={change} /> : null}
      {!["setVariable", "log", "end"].includes(node.kind) ? <WindowBox ctx={ctx} node={node} change={change} /> : null}
      <Label>{tt("出错了")}</Label>
      <Seg
        value={p.kind}
        onChange={(k) => set({ kind: k as Policy["kind"], ...(k === "Retry" ? { retryCount: p.retryCount > 0 ? p.retryCount : 2, retryIntervalSeconds: p.retryIntervalSeconds } : {}) })}
        options={[
          { value: "PauseForOperator", label: "停下等人" },
          { value: "Retry", label: `重试 ${retryN} 次` },
          { value: "Continue", label: "跳过" },
          { value: "Abort", label: "中止", title: "整个流程停下，设备进安全态" },
        ]}
      />
      {p.kind === "Retry" ? (
        <div style={css("display: grid; grid-template-columns: 1fr 1fr; gap: 10px")}>
          <div>
            <Label>{tt("重试几次")}</Label>
            <NumBox value={String(p.retryCount)} unit={tt("次")} bad={!(Number(p.retryCount) >= 1)} onChange={(v) => set({ retryCount: Math.max(0, Math.round(Number(v) || 0)) }, "retry-n")} />
          </div>
          <div>
            <Label>{tt("每次隔")}</Label>
            <NumBox value={String(p.retryIntervalSeconds)} unit="s" onChange={(v) => set({ retryIntervalSeconds: Math.max(0, Number(v) || 0) }, "retry-s")} />
          </div>
        </div>
      ) : null}
      <Hint>
        {p.kind === "Abort" ? tt("整个流程中止，设备进安全态（不改就是这样）")
          : p.kind === "PauseForOperator" ? tt("流程停在这一步，等人在运行页决定重试、跳过还是中止")
            : p.kind === "Continue" ? tt("记下出错，当这一步做完了，接着往下走")
              : tt("重试都不行，就中止整个流程")}
      </Hint>
    </Section>
  );
}

/**
 * 读数旧了怎么办（新设计器加的）：条件里的设备读数超过 N 秒没更新（或者这次还没读过）算旧。
 * 如果：当成不成立 / 当成出错（按「出错了」处理）/ 等它更新；等到条件成立：接着等 / 当成出错。
 */
function StaleBox({ node, change, wait }: { node: EditNode; change: Change; wait: boolean }) {
  const p = props(node);
  const sec = str(p.StaleSeconds);
  const on = sec.trim() !== "";
  const set = (q: Raw, key?: string) => change((n) => setProps(n, q), key);
  const bad = on && !(Number(sec) > 0);
  return (
    <>
      <Label hint={tt("· 空着就是不管旧不旧")}>{tt("读数旧了怎么办")}</Label>
      <NumBox value={sec} bad={bad} placeholder={tt("不管")} unit="s" onChange={(v) => set({ StaleSeconds: v.trim() === "" ? "" : Number(v) || v }, "stale")} />
      <Hint>{tt("条件里的设备读数超过这么久没更新（或者这次还没读过）就算旧了，比如设备掉线了。")}</Hint>
      {on ? (
        <div style={css("margin-top: 6px")}>
          <Seg value={str(p.OnStale, wait ? "Wait" : "False")} onChange={(v) => set({ OnStale: v })}
            options={wait
              ? [{ value: "Wait", label: "接着等它更新" }, { value: "Error", label: "当成出错" }]
              : [{ value: "False", label: "当成不成立" }, { value: "Error", label: "当成出错" }, { value: "Wait", label: "等它更新" }]} />
          <Hint>{tt(str(p.OnStale, wait ? "Wait" : "False") === "Error" ? "按下面「出错了」处理（停下等人 / 重试 / 跳过 / 中止）；这次还没读过的也算旧，前面要有一步先读它" : str(p.OnStale) === "Wait" || wait ? "等到读数更新了再判断（要有别的步骤在读它；可以配合「最多做多久」）" : "走「不成立」那一支，运行页上写明是读数旧了")}</Hint>
        </div>
      ) : null}
    </>
  );
}

type LoopTableRaw = { Columns: string[]; Rows: string[][] };

function tableOf(n: EditNode): LoopTableRaw {
  const t = (props(n).Table ?? {}) as Raw;
  const cols = Array.isArray(t.Columns) ? (t.Columns as unknown[]).map((x) => String(x ?? "")) : [];
  const rows = Array.isArray(t.Rows) ? (t.Rows as unknown[]).map((r) => (Array.isArray(r) ? (r as unknown[]).map((x) => String(x ?? "")) : [])) : [];
  return { Columns: cols, Rows: rows.map((r) => cols.map((_, k) => r[k] ?? "")) };
}

/**
 * 按一张表重复（新设计器加的）：一行做一遍，每一遍开始时把这一行的值设成以列名为名的变量（里面的步骤写 $目标温度 这样用）。
 * 可以从 Excel 复制一块粘进来（第一行是列名）。
 */
function TableBox({ node, change }: { node: EditNode; change: Change }) {
  const t = tableOf(node);
  const [paste, setPaste] = useState("");
  const save = (next: LoopTableRaw, key?: string) => change((n) => setProps(n, { Table: next }), key);
  const loopVar = str(props(node).LoopVariable, "i");
  const badName = (c: string) => !c.trim() || /[\s.${}]/.test(c) || t.Columns.filter((x) => x === c).length > 1 || c === loopVar;
  const [pasteNote, setPasteNote] = useState<string | null>(null);
  const fromPaste = () => {
    // Excel 复制出来是 Tab 分隔；CSV 用逗号，双引号包着的照 CSV 规矩拆（"a,b"、""）
    const text = paste.replace(/\r\n?/g, "\n");
    const sep = text.split("\n")[0].includes("\t") ? "\t" : ",";
    const rows: string[][] = [];
    let row: string[] = [], cell = "", q = false;
    for (let i = 0; i < text.length; i++) {
      const ch = text[i];
      if (q) {
        if (ch === '"' && text[i + 1] === '"') { cell += '"'; i++; } else if (ch === '"') q = false; else cell += ch;
      } else if (ch === '"' && cell.trim() === "") { cell = ""; q = true; }
      else if (ch === sep) { row.push(cell.trim()); cell = ""; }
      else if (ch === "\n") { row.push(cell.trim()); rows.push(row); row = []; cell = ""; }
      else cell += ch;
    }
    if (cell !== "" || row.length) { row.push(cell.trim()); rows.push(row); }
    const cells = rows.filter((r) => r.some((x) => x !== ""));
    if (cells.length < 2) return;
    const cols = cells[0].slice(0, 20);
    const body = cells.slice(1);
    save({ Columns: cols, Rows: body.slice(0, 1000).map((r) => cols.map((_, k) => r[k] ?? "")) });
    setPasteNote(cells[0].length > 20 || body.length > 1000 ? `表最多 20 列、1000 行：多出来的没要（粘了 ${cells[0].length} 列、${body.length} 行）` : null);
    setPaste("");
  };
  const cellCss = "height: 28px; border-radius: 6px; border: 1px solid var(--edge); background: #fff; padding: 0 6px; font-size: 12px; width: 100%; min-width: 56px";
  return (
    <>
      <Label hint={tt("· 一行做一遍；列名就是变量名，里面的步骤写 $列名 用")}>{tt("表")}</Label>
      {t.Columns.length ? (
        <div style={css("overflow: auto; max-height: 260px; border-radius: 8px; box-shadow: inset 0 0 0 1px var(--line); padding: 6px")}>
          <table style={css("border-collapse: separate; border-spacing: 4px; font-size: 12px")}>
            <thead>
              <tr>
                <th></th>
                {t.Columns.map((c, k) => (
                  <th key={k} style={css("font-weight: 400")}>
                    <div style={css("display: flex; gap: 2px; align-items: center")}>
                      <input value={c} aria-label={tt(`第 ${k + 1} 列的名字`)} className="mono" placeholder={tt("列名")}
                        onChange={(e) => save({ ...t, Columns: t.Columns.map((x, j) => (j === k ? e.target.value : x)) }, `tc${k}`)}
                        style={{ ...css(cellCss + "; font-weight: 600"), borderColor: badName(c) ? "var(--red)" : undefined }} />
                      <button type="button" className="link" aria-label={tt("去掉这一列")} style={css("color: var(--muted)")}
                        onClick={() => save({ Columns: t.Columns.filter((_, j) => j !== k), Rows: t.Rows.map((r) => r.filter((_, j) => j !== k)) })}>
                        <span className="ms" aria-hidden="true" style={css("font-size: 14px")}>{"close"}</span>
                      </button>
                    </div>
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {t.Rows.map((r, i) => (
                <tr key={i}>
                  <td className="mono muted" style={css("font-size: 11px; text-align: right; padding-right: 2px")}>{i + 1}</td>
                  {r.map((v, k) => (
                    <td key={k}>
                      <input value={v} aria-label={tt(`第 ${i + 1} 行的${t.Columns[k] || "值"}`)} className="mono"
                        onChange={(e) => save({ ...t, Rows: t.Rows.map((row, a) => (a === i ? row.map((x, b) => (b === k ? e.target.value : x)) : row)) }, `t${i}-${k}`)}
                        style={{ ...css(cellCss), borderColor: v.trim() === "" ? "var(--amber)" : undefined }} />
                    </td>
                  ))}
                  <td>
                    <button type="button" className="link" aria-label={tt(`去掉第 ${i + 1} 行`)} style={css("color: var(--muted)")} onClick={() => save({ ...t, Rows: t.Rows.filter((_, a) => a !== i) })}>
                      <span className="ms" aria-hidden="true" style={css("font-size: 14px")}>{"close"}</span>
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      ) : <Hint>{tt("还没有表。加一列（比如「目标温度」），再加几行；或者从 Excel 复制一块粘到下面。")}</Hint>}
      <div style={css("display: flex; gap: 12px; margin-top: 6px")}>
        <button type="button" className="link" style={css("color: var(--text); font-size: 12.5px")} disabled={t.Columns.length >= 20}
          onClick={() => save({ Columns: [...t.Columns, ""], Rows: t.Rows.map((r) => [...r, ""]) })}>
          <span className="ms" aria-hidden="true" style={css("font-size: 15px;")}>{"add"}</span>{tt("加一列")}
        </button>
        <button type="button" className="link" style={css("color: var(--text); font-size: 12.5px")} disabled={!t.Columns.length || t.Rows.length >= 1000}
          onClick={() => save({ ...t, Rows: [...t.Rows, t.Rows.length ? [...t.Rows[t.Rows.length - 1]] : t.Columns.map(() => "")] })}>
          <span className="ms" aria-hidden="true" style={css("font-size: 15px;")}>{"add"}</span>{tt("加一行")}
        </button>
      </div>
      {t.Columns.some(badName) ? <Hint color="var(--red)">{tt("列名不能空着、不能重复，不能有空格、点、$")}</Hint> : null}
      <Label hint={tt("· 第一行是列名；会换掉上面的表")}>{tt("从 Excel 粘贴")}</Label>
      <textarea value={paste} onChange={(e) => setPaste(e.target.value)} rows={3} aria-label={tt("从 Excel 粘贴")} placeholder={"目标温度\t流速\n280\t1.6\n300\t1.8"}
        style={css("width: 100%; border-radius: 8px; border: 1px solid var(--edge); padding: 6px 8px; font: inherit; font-size: 12px; font-family: var(--mono, monospace); resize: vertical")} />
      <button type="button" className="btn line" style={css("height: 30px; margin-top: 4px")} disabled={paste.trim().split("\n").filter(Boolean).length < 2} onClick={fromPaste}>{tt("用这些换掉表")}</button>
      {pasteNote ? <Hint color="var(--amber-deep)">{tt(pasteNote)}</Hint> : null}
      <Hint>{tt(`一共 ${t.Rows.length} 遍。用了这一项的流程，旧程序打不开。`)}</Hint>
    </>
  );
}

const LIMIT_UNITS = [{ value: "1", label: "s" }, { value: "60", label: "min" }, { value: "3600", label: "h" }];

/** 最多做多久：到点还没做完就当出错，按「出错了」处理（新设计器加的） */
function LimitBox({ node, change }: { node: EditNode; change: Change }) {
  const limit = timeLimitOf(node);
  const pickUnit = (l: number | null) => (!l ? "60" : l % 3600 === 0 ? "3600" : l % 60 === 0 ? "60" : "1");
  const [unit, setUnit] = useState(() => pickUnit(limit));
  const [text, setText] = useState(() => (limit ? String(limit / Number(pickUnit(limit))) : ""));
  const f = Number(unit);
  // 撤销 / 重做改了存档里的值：输入框跟着变
  useEffect(() => {
    const shown = text.trim() === "" ? null : Number(text) * f;
    if ((limit ?? null) !== (shown != null && Number.isFinite(shown) && shown > 0 ? Math.round(shown * 1000) / 1000 : null)) {
      const u = pickUnit(limit);
      setUnit(u);
      setText(limit ? String(limit / Number(u)) : "");
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [limit]);
  const apply = (t: string, u: number) => {
    const v = t.trim() === "" ? null : Number(t);
    change((n) => setTimeLimit(n, v != null && Number.isFinite(v) && v > 0 ? Math.round(v * u * 1000) / 1000 : null), "limit");
  };
  const bad = text.trim() !== "" && !(Number(text) > 0);
  return (
    <>
      <Label hint={tt("· 空着就是不限")}>{tt("最多做多久")}</Label>
      <NumBox value={text} bad={bad} placeholder={tt("不限")}
        onChange={(v) => { setText(v); apply(v, f); }}
        suffix={<UnitSelect value={unit} options={LIMIT_UNITS} onChange={(u) => { setUnit(u); apply(text, Number(u)); }} />} />
      {limit ? <Hint>{tt("到点还没做完，就当这一步出错，按下面「出错了」处理（停下等人 / 重试 / 跳过 / 中止）。暂停的时间也算。设备命令到点不再等它，但命令还在设备里做。")}</Hint> : null}
    </>
  );
}

/**
 * 时间窗（画板 Helm-SchedFlow）：从前面哪一步做完算，这一步至少隔多久、最多隔多久开始；超了怎么办。
 * 排程按它排，跑的时候「至少隔」没到就等，「最多隔」快到了借设备排最前面。
 */
function WindowBox({ ctx, node, change }: { ctx: Ctx; node: EditNode; change: Change }) {
  const e = execOf(node);
  const after = str(e.WindowAfter);
  const myId = str(node.raw.NodeId);
  const mine = ctx.numbers.get(myId) ?? 0;
  // 能选的：编号在前面、不是套着这一步的那几层
  // 每一步外面套着哪几层（层用「容器 ID/分支」记：同一个「如果」的是、否两支算不同的层）
  const layers = new Map<string, string[]>();
  const collect = (list: EditNode[], trail: string[]) => list.forEach((n) => {
    const id = str(n.raw.NodeId);
    layers.set(id, trail);
    n.slots.forEach((s) => collect(s.nodes, [...trail, `${id}/${s.key}`]));
  });
  collect(ctx.nodes, []);
  const myLayers = layers.get(myId) ?? [];
  // 能选的：编号在前面、在同一层或外面一层（别的分支、循环里面的不一定做），不是套着这一步的
  const options: { value: string; label: string }[] = [{ value: "", label: tt("不设") }];
  walk(ctx.nodes, (n) => {
    const id = str(n.raw.NodeId);
    const no = ctx.numbers.get(id) ?? 0;
    const its = layers.get(id) ?? [];
    const outer = its.every((l) => myLayers.includes(l));
    const wraps = myLayers.some((l) => l.startsWith(id + "/"));
    if (id !== myId && no < mine && outer && !wraps) options.push({ value: id, label: `第 ${no} 步 · ${str(n.raw.DisplayName) || id}` });
  });
  const set = (patch: Raw, key?: string) => change((n) => setExec(n, patch), key);
  const min = str(e.WindowMinMinutes);
  const max = str(e.WindowMaxMinutes);
  const bad = (v: string) => v.trim() !== "" && !(Number(v) >= 0);
  const onMiss = str(e.WindowOnMiss, "alarm");
  return (
    <>
      <Label hint={tt("· 从前面哪一步做完算")}>{tt("时间窗")}</Label>
      <Select value={after} onChange={(v) => set(v ? { WindowAfter: v } : { WindowAfter: null, WindowMinMinutes: null, WindowMaxMinutes: null, WindowOnMiss: null })} options={options} />
      {after ? (
        <>
          <div style={css("display: grid; grid-template-columns: 1fr 1fr; gap: 10px; margin-top: 8px")}>
            <div>
              <Label hint={tt("· 没到就等")}>{tt("至少隔")}</Label>
              <NumBox value={min} unit="min" bad={bad(min)} placeholder={tt("不限")} onChange={(v) => set({ WindowMinMinutes: v.trim() }, "wmin")} />
            </div>
            <div>
              <Label hint={tt("· 超了按下面")}>{tt("最多隔")}</Label>
              <NumBox value={max} unit="min" bad={bad(max) || (min !== "" && max !== "" && Number(min) > Number(max))} placeholder={tt("不限")} onChange={(v) => set({ WindowMaxMinutes: v.trim() }, "wmax")} />
            </div>
          </div>
          {max ? (
            <>
              <Label>{tt("超了的时候")}</Label>
              <Seg value={onMiss} onChange={(v) => set({ WindowOnMiss: v })} options={[{ value: "alarm", label: "报警，接着做" }, { value: "pause", label: "暂停这个实验" }, { value: "error", label: "按出错处理" }]} />
            </>
          ) : null}
          <Hint>{tt("排程按它排；跑的时候「至少隔」没到就等，「最多隔」快到了这一步借设备排在最前面。超了记进运行记录。")}</Hint>
        </>
      ) : null}
    </>
  );
}

// ---- 条件（如果 / 等到条件成立 / 按条件重复） ----

function CondRow({ ctx, left, op, right, onLeft, onOp, onRight }: { ctx: Ctx; left: string; op: string; right: string; onLeft: (v: string) => void; onOp: (v: string) => void; onRight: (v: string) => void }) {
  const unit = left ? unitHint(ctx, left) : "";
  return (
    <>
      <div style={css("display: flex; align-items: center; gap: 6px; margin-bottom: 6px")}>
        <Box value={left} onChange={onLeft} mono={false} list="fd-sugg" placeholder={tt("$变量 或 设备.命令.输出")} width="auto" bad={!left.trim()} />
        <Select value={op === "Equals" ? "Equal" : op} onChange={onOp} mono width="64px" options={OPS} />
        <Box value={right} onChange={onRight} width="110px" unit={unit} list="fd-sugg" placeholder={tt("值")} />
      </div>
      <Meanings ctx={ctx} left={left} />
    </>
  );
}

/** 再加的几条条件（且 / 或）：存在 MoreConditions / Combine（新设计器加的，旧程序打不开） */
function MoreConds({ ctx, node, change }: { ctx: Ctx; node: EditNode; change: Change }) {
  const list = moreConds(node);
  const setList = (l: MoreCond[], key?: string) => change((n) => setProps(n, { MoreConditions: l }), key);
  const upd = (i: number, q: Partial<MoreCond>, key?: string) => setList(list.map((c, k) => (k === i ? { ...c, ...q } : c)), key ? `mc${i}${key}` : undefined);
  return (
    <>
      {list.length ? (
        <div style={css("margin: 2px 0 6px")}>
          <Seg value={combineOf(node)} onChange={(v) => change((n) => setProps(n, { Combine: v }))}
            options={[{ value: "And", label: "且 · 都成立才算" }, { value: "Or", label: "或 · 有一条成立就算" }]} />
        </div>
      ) : null}
      {list.map((c, i) => {
        const unit = c.Left ? unitHint(ctx, c.Left) : "";
        return (
          <div key={i} style={css("display: flex; align-items: center; flex-wrap: wrap; gap: 6px; margin-bottom: 6px")}>
            <span style={css("font-size: 12px; color: var(--muted); width: 14px; flex: none")}>{combineOf(node) === "Or" ? tt("或") : tt("且")}</span>
            <Box value={c.Left} onChange={(v) => upd(i, { Left: v }, "l")} mono={false} list="fd-sugg" placeholder={tt("$变量 或 设备.命令.输出")} width="auto" bad={!c.Left.trim()} />
            <Select value={c.Operator === "Equals" ? "Equal" : c.Operator} onChange={(v) => upd(i, { Operator: v })} mono width="64px" options={OPS} />
            <Box value={c.Right} onChange={(v) => upd(i, { Right: v }, "r")} width="90px" unit={unit} list="fd-sugg" placeholder={tt("值")} />
            <button type="button" className="link" aria-label={tt("去掉这一条")} style={css("color: var(--muted)")} onClick={() => setList(list.filter((_, k) => k !== i))}>
              <span className="ms" aria-hidden="true" style={css("font-size: 16px")}>{"close"}</span>
            </button>
            {meaningsOf(ctx, c.Left) ? <div style={css("flex-basis: 100%")}><Meanings ctx={ctx} left={c.Left} /></div> : null}
          </div>
        );
      })}
      <button type="button" className="link" disabled={list.length >= 10} style={css("color: var(--text); font-size: 12.5px")}
        onClick={() => setList([...list, { Left: "", Operator: "GreaterThan", Right: "" }])}>
        <span className="ms" aria-hidden="true" style={css("font-size: 15px;")}>{"add"}</span>
        {tt("再加一条（且 / 或）")}
      </button>
      {list.length ? <Hint>{tt("再加的条件是新设计器才有的，旧程序打不开这个流程。")}</Hint> : null}
    </>
  );
}

/** 条件左边是个状态码：下面写清楚右边填哪个数是什么意思 */
function Meanings({ ctx, left }: { ctx: Ctx; left: string }) {
  const m = meaningsOf(ctx, left);
  return m ? <Hint>{`右边填数：${m.map((c) => `${c.value} = ${c.label}`).join("，")}`}</Hint> : null;
}

function unitHint(ctx: Ctx, left: string): string {
  // 和摘要里一样：设备输出的单位，或者变量从哪个输出来的
  const parts = left.trim().split(".");
  if (parts.length >= 3) {
    const dev = ctx.devices.find((d) => d.name === parts.slice(0, -2).join("."));
    const cmd = dev ? ctx.cmds[dev.type]?.list?.find((c) => c.name === parts[parts.length - 2]) : null;
    const out = cmd?.outputs.find((o) => o.name === parts[parts.length - 1]);
    if (out) return out.unit;
  }
  let unit = "";
  const v = cleanVar(left.replace(/^\$/, ""));
  walk(ctx.nodes, (n) => {
    if (unit || n.kind !== "setVariable") return;
    const p = props(n);
    if (cleanVar(str(p.VariableName)) !== v) return;
    const src = str(p.VariableValue).trim().split(".");
    if (src.length < 3) return;
    const dev = ctx.devices.find((d) => d.name === src.slice(0, -2).join("."));
    const cmd = dev ? ctx.cmds[dev.type]?.list?.find((c) => c.name === src[src.length - 2]) : null;
    unit = cmd?.outputs.find((o) => o.name === src[src.length - 1])?.unit ?? "";
  });
  return unit;
}

// ---- 放进里面（容器的分支） ----

function SlotLine({ label, count, first, on, onPick }: { label: string; count: number; first: string | null; on: boolean; onPick: () => void }) {
  return (
    <div style={css("display: flex; align-items: baseline; gap: 10px; padding: 5px 0; font-size: 12.5px; border-top: 1px solid var(--line-soft)")}>
      <span style={css("color: var(--muted); white-space: nowrap")}>{label}</span>
      <span style={css("flex: 1; min-width: 0; color: var(--text); font-weight: 500; overflow: hidden; text-overflow: ellipsis; white-space: nowrap")}>
        {count ? `${count} 步${first ? " · 从「" + first + "」开始" : ""}` : <span className="muted" style={css("font-weight: 400")}>{tt("还没有步骤")}</span>}
      </span>
      <button type="button" className="link" onClick={onPick} style={{ ...css("color: var(--text); white-space: nowrap"), ...(on ? { color: "var(--ind)", fontWeight: 600 } : {}) }}>
        <span className="ms" aria-hidden="true" style={css("font-size: 15px;")}>{on ? "check" : "add"}</span>
        {on ? tt("加到这里 · 再点左边的指令") : tt("往这里加")}
      </button>
    </div>
  );
}

function Slots({ node, slotTarget, onSlot }: { node: EditNode; slotTarget: SlotTarget; onSlot: (t: SlotTarget) => void }) {
  const id = nodeId(node);
  return (
    <div>
      {node.slots.map((s) => {
        const on = slotTarget?.parentId === id && slotTarget.slot === s.key;
        return (
          <SlotLine
            key={s.key}
            label={node.kind === "if" ? `${s.label === "是" ? "成立时" : "不成立时"}（${s.label}）` : node.kind === "loop" ? tt("每一遍做") : s.label}
            count={s.nodes.length}
            first={s.nodes[0] ? title(s.nodes[0]) : null}
            on={on}
            onPick={() => onSlot(on ? null : { parentId: id, slot: s.key })}
          />
        );
      })}
    </div>
  );
}

// ---- 每种步骤 ----

function DevicePanel({ ctx, node, change }: { ctx: Ctx; node: EditNode; change: Change }) {
  const [help, setHelp] = useState(false);
  const dev = deviceOf(ctx, node);
  const cmd = commandOf(ctx, node);
  const st = dev ? ctx.cmds[dev.type] : undefined;
  const ov = overrides(node);
  const cmdName = str(node.raw.DeviceCommandName);
  const setP = (name: string, v: string | null) => change((n) => setParam(n, name, v), "p:" + name);
  return (
    <>
      <div style={css("display: flex; align-items: center; gap: 6px; font-size: 11.5px; color: var(--muted); padding: 7px 0 0")}>
        <span className="ms line" aria-hidden="true" style={css("font-size: 14px; color: var(--muted);")}>{"memory"}</span>
        <span style={css("min-width: 0; overflow: hidden; text-overflow: ellipsis; white-space: nowrap")}>
          {tt("来自驱动")}{" "}
          <b style={css("color: var(--text-2); font-weight: 500")}>{dev?.driverName || dev?.type || "—"}</b>
          {" "}{tt("· 命令")}{" "}
          <span className="mono">{cmdName}</span>
        </span>
        <span style={css("flex: 1")}></span>
        {cmd?.helpText ? (
          <button type="button" className="link" onClick={() => setHelp(!help)} style={css("color: var(--text); font-size: 11.5px")}>{help ? tt("收起") : tt("说明")}</button>
        ) : null}
      </div>
      {help && cmd?.helpText ? <div style={css("margin-top: 8px; padding: 8px 10px; border-radius: 10px; background: var(--well); font-size: 12px; color: var(--text-2)")}>{cmd.helpText}</div> : null}
      {!dev ? (
        <div className="check err" style={css("margin-top: 12px")}>
          <span className="ms" aria-hidden="true">{"error"}</span>
          <span>{`这一步用的设备「${deviceName(ctx, node)}」不在工艺画布上。删掉这一步，或者先在工艺画布里放上这台设备。`}</span>
        </div>
      ) : st?.error ? (
        <div className="check err" style={css("margin-top: 12px")}>
          <span className="ms" aria-hidden="true">{"error"}</span>
          <span>{`这个驱动的参数表读不出来：${st.error}`}</span>
        </div>
      ) : !st?.list ? (
        <Hint>{tt("正在读这个驱动的参数表…")}</Hint>
      ) : !cmd ? (
        <div className="check err" style={css("margin-top: 12px")}>
          <span className="ms" aria-hidden="true">{"error"}</span>
          <span>{`驱动里没有「${cmdName}」这个命令。`}</span>
        </div>
      ) : cmd.inputs.length === 0 ? (
        <Hint>{cmd.hidden && cmd.mergedInto ? `这个命令不用填参数。它现在并进了「${cmd.mergedInto}」，指令库里不再单独列；这一步照样能跑，不用改。` : tt("这个命令不用填参数。")}</Hint>
      ) : (
        <div style={css("display: grid; grid-template-columns: 1fr 1fr; gap: 0 10px")}>
          {cmd.inputs.map((p) => (
            <ParamField key={p.name} p={p} value={ov[p.name] ?? ""} onChange={(v) => setP(p.name, v)} wide={(p.kind === "enum" && p.options.length > 2) || (p.choices?.length ?? 0) > 2} />
          ))}
        </div>
      )}
      {cmd && cmd.outputs.length ? (
        <Section title={tt("读回来的值")} sub={tt("后面的步骤可以用这些名字")}>
          <div style={css("margin-top: 6px")}>
            {cmd.outputs.map((o) => (
              <KV key={o.name} k={`${o.label || o.name}${o.unit ? " · " + o.unit : ""}`}>
                <span className="mono" style={css("font-size: 11.5px")}>{`${dev?.name}.${cmd.name}.${o.name}`}</span>
                {o.choices?.length ? <span style={css("display: block; font-size: 11.5px; font-weight: 400; color: var(--muted)")}>{o.choices.map((c) => `${o.kind === "boolean" ? (c.value === "true" ? "是" : "否") : c.value} = ${c.label}`).join("，")}</span> : null}
              </KV>
            ))}
          </div>
        </Section>
      ) : null}
      <Label hint={tt("· 驱动没有给别的判断")}>{tt("什么时候算做完")}</Label>
      <div style={css("font-size: 12.5px")}>{tt("命令返回就算做完")}</div>
    </>
  );
}

function rangeText(p: CommandParameterDto): string {
  const u = p.unit ? ` ${p.unit}` : "";
  if (p.min != null && p.max != null) return `${p.min}–${p.max}${u}`;
  if (p.min != null) return `≥ ${p.min}${u}`;
  if (p.max != null) return `≤ ${p.max}${u}`;
  return "";
}

function ParamField({ p, value, onChange, wide }: { p: CommandParameterDto; value: string; onChange: (v: string | null) => void; wide: boolean }) {
  const label = p.label || p.name;
  const range = rangeText(p);
  const def = p.default ?? "";
  let field: ReactNode;
  let problem: string | null = null;
  const choices = p.choices ?? [];
  // 数其实是几选一：画成选项。已经填了 $变量、或者填的数不在选项里的，还是输入框（不然那个值就看不见了）
  const typed = value !== "" && !choiceOf(p, value);
  const [asText, setAsText] = useState(false);
  const pick = choices.length > 0 && !(p.kind === "number" && (typed || asText));
  if (pick) {
    const cur = (choiceOf(p, value) ?? choiceOf(p, def))?.value ?? "";
    const isDef = (v: string) => choiceOf(p, def)?.value === v;
    field = choices.length <= 3 ? (
      <Seg value={cur} onChange={(v) => onChange(isDef(v) ? null : v)} options={choices.map((c) => ({ value: c.value, label: c.label }))} />
    ) : (
      <Select value={cur} onChange={(v) => onChange(isDef(v) ? null : v)} options={choices.map((c) => ({ value: c.value, label: isDef(c.value) ? `${c.label}（默认）` : c.label }))} />
    );
  } else if (p.kind === "boolean") {
    const on = (value || def).toLowerCase() === "true";
    field = <Check on={on} onChange={(v) => onChange(String(v))}>{on ? tt("是") : tt("否")}</Check>;
  } else if (p.kind === "enum") {
    const cur = value || def;
    field = p.options.length <= 3 ? (
      <Seg value={cur} onChange={(v) => onChange(v === def ? null : v)} options={p.options.map((o) => ({ value: o, label: o }))} />
    ) : (
      <Select value={cur} onChange={(v) => onChange(v === def ? null : v)} options={p.options.map((o) => ({ value: o, label: o === def ? `${o}（默认）` : o }))} />
    );
  } else {
    if (value !== "" && !isExpr(value) && p.kind === "number") {
      if (!isNumberLike(value)) problem = tt("要填数，或者 $变量");
      else {
        const n = Number(value);
        if ((p.min != null && n < p.min) || (p.max != null && n > p.max)) problem = `超出范围 ${range}`;
        else if (p.decimals != null && (value.split(".")[1]?.length ?? 0) > p.decimals) problem = `最多 ${p.decimals} 位小数`;
      }
    }
    field = <NumBox value={value} onChange={(v) => onChange(v)} unit={choices.length ? "" : p.unit} mono={p.kind === "number"} placeholder={def} bad={!!problem} />;
  }
  // 选项和输入框之间来回换：用变量决定选哪个的流程要能写 $变量
  const swap = p.kind === "number" && choices.length > 0 ? (
    <button type="button" className="link" style={css("font-size: 12px; margin-top: 4px")}
      onClick={() => { if (pick) setAsText(true); else { setAsText(false); if (typed) onChange(null); } }}>
      {pick ? tt("改用 $变量") : tt("改回选项")}
    </button>
  ) : null;
  const meaning = !pick && choices.length ? choices.map((c) => `${c.value} = ${c.label}`).join("，") : "";
  return (
    <div style={wide ? css("grid-column: 1 / -1") : undefined}>
      <Label hint={range && !pick ? `· ${range}` : undefined}>{label}</Label>
      {field}
      {meaning ? <Hint>{meaning}</Hint> : null}
      {swap}
      {problem ? <div className="perr" style={css("margin-top: 4px")}>{problem}</div>
        : !pick && p.kind !== "boolean" && p.kind !== "enum" && value === "" ? <Hint>{def !== "" ? `不填就用默认值 ${def}${p.unit ? " " + p.unit : ""}` : tt("不填就用驱动的默认值")}</Hint>
          : null}
    </div>
  );
}

function WaitPanel({ ctx, node, change }: { ctx: Ctx; node: EditNode; change: Change }) {
  const p = props(node);
  const set = (q: Raw, key?: string) => change((n) => setProps(n, q), key);
  const stab = waitMode(node) === "Stability";
  const ids = (Array.isArray(p.StabilityDeviceIds) ? p.StabilityDeviceIds : []) as string[];
  const wt = str(p.WaitTime, "5");
  return (
    <>
      <Label>{tt("等到什么时候")}</Label>
      <Seg
        value="time"
        onChange={() => {}}
        options={[{ value: "time", label: "等一段时间" }, { value: "clock", label: "等到某个钟点", disabled: true }, { value: "person", label: "等人点继续", disabled: true }]}
      />
      <div style={css("display: grid; grid-template-columns: 1fr 1fr; gap: 10px")}>
        <div>
          <Label>{tt("等多久")}</Label>
          <NumBox
            value={wt}
            bad={!isExpr(wt) && !(isNumberLike(wt) && Number(wt) >= 0)}
            onChange={(v) => set({ WaitTime: numOrStr(v) }, "wt")}
            suffix={<UnitSelect value={str(p.TimeUnit, "Seconds")} options={TIME_UNITS} onChange={(v) => set({ TimeUnit: v })} />}
          />
        </div>
        <div>
          <Label>{tt("倒计时上写什么")}</Label>
          <Box value={str(p.Description)} mono={false} onChange={(v) => set({ Description: v }, "desc")} placeholder={title(node)} />
        </div>
      </div>
      <div style={css("margin-top: 12px")}>
        <Check on={stab} onChange={(v) => set({ WaitForStability: v, WaitMode: "Fixed" })} sub={tt("每秒看一次选的设备，都稳了才开始倒计时")}>{tt("先等设备稳定，再开始计时")}</Check>
        <Check on={false} disabled sub={tt("比如提前 1 min 通知要取样的人")}>{tt("快等完时提醒一下")}</Check>
      </div>
      {stab ? (
        <>
          <Label hint={tt("· 驱动没给「稳没稳」的设备当作稳了")}>{tt("等哪几台设备稳定")}</Label>
          {ctx.devices.length === 0 ? <Hint>{tt("工艺画布上没有设备")}</Hint> : null}
          {ctx.devices.map((d) => (
            <Check key={d.id} on={ids.includes(d.id)} onChange={(v) => set({ StabilityDeviceIds: v ? [...ids, d.id] : ids.filter((x) => x !== d.id) })}>
              <span style={css("display: inline-flex; align-items: center; gap: 8px")}>
                <DeviceDot image={deviceImage(d.type)} icon={deviceIcon(d.category)} size={20} />
                {d.name}
              </span>
            </Check>
          ))}
          <div style={css("display: grid; grid-template-columns: 1fr 1fr; gap: 10px")}>
            <div>
              <Label hint={tt("· 超过算出错")}>{tt("最多等稳定")}</Label>
              <NumBox value={str(p.StabilityTimeoutSeconds, "600")} unit="s" onChange={(v) => set({ StabilityTimeoutSeconds: numOrStr(v) }, "st")} />
            </div>
          </div>
        </>
      ) : null}
    </>
  );
}

function UntilPanel({ ctx, node, change }: { ctx: Ctx; node: EditNode; change: Change }) {
  const p = props(node);
  const set = (q: Raw, key?: string) => change((n) => setProps(n, q), key);
  const infinite = p.IsInfiniteTimeout === true;
  return (
    <>
      <Label>{tt("等什么")}</Label>
      <CondRow
        ctx={ctx}
        left={str(p.ConditionLeftVariable)}
        op={str(p.ConditionOperator, "GreaterThanOrEqual")}
        right={str(p.ConditionRightValue)}
        onLeft={(v) => set({ ConditionLeftVariable: v, WaitMode: "Condition" }, "cl")}
        onOp={(v) => set({ ConditionOperator: v })}
        onRight={(v) => set({ ConditionRightValue: v }, "cr")}
      />
      <MoreConds ctx={ctx} node={node} change={change} />
      <div style={css("display: grid; grid-template-columns: 1fr 1fr; gap: 10px")}>
        <div>
          <Label>{tt("多久看一次")}</Label>
          <NumBox value={str(p.CheckIntervalSeconds, "1")} unit="s" onChange={(v) => set({ CheckIntervalSeconds: numOrStr(v) }, "ci")} />
        </div>
        <div>
          <Label>{tt("最多等")}</Label>
          <NumBox value={infinite ? "" : str(p.TimeoutSeconds, "30")} placeholder={infinite ? tt("一直等") : ""} disabled={infinite} unit="s" onChange={(v) => set({ TimeoutSeconds: numOrStr(v) }, "to")} />
        </div>
      </div>
      <div style={css("margin-top: 8px")}>
        <Check on={infinite} onChange={(v) => set({ IsInfiniteTimeout: v })}>{tt("一直等，等到条件成立为止")}</Check>
      </div>
      <StaleBox node={node} change={change} wait />
      <Label>{tt("等不到")}</Label>
      <Seg
        value="go"
        onChange={() => {}}
        options={[{ value: "person", label: "停下等人", disabled: true }, { value: "timeout", label: "走「超时」", disabled: true }, { value: "go", label: "不管，接着往下" }]}
      />
      <Hint>{tt("条件成立后，运行页会请人点「继续执行」再往下走。")}</Hint>
      <Label>{tt("运行页上写什么")}</Label>
      <Box value={str(p.Description)} mono={false} onChange={(v) => set({ Description: v }, "desc")} placeholder={title(node)} />
    </>
  );
}

function IfPanel({ ctx, node, change, slotTarget, onSlot }: { ctx: Ctx; node: EditNode; change: Change; slotTarget: SlotTarget; onSlot: (t: SlotTarget) => void }) {
  const p = props(node);
  const set = (q: Raw, key?: string) => change((n) => setProps(n, q), key);
  return (
    <>
      <Label>{tt("条件")}</Label>
      <CondRow
        ctx={ctx}
        left={str(p.LeftOperand)}
        op={str(p.Operator, "GreaterThan")}
        right={str(p.RightOperand)}
        onLeft={(v) => set({ LeftOperand: v }, "l")}
        onOp={(v) => set({ Operator: v })}
        onRight={(v) => set({ RightOperand: v }, "r")}
      />
      <MoreConds ctx={ctx} node={node} change={change} />
      <StaleBox node={node} change={change} wait={false} />
      <Label>{tt("成立 / 不成立时做什么")}</Label>
      <Slots node={node} slotTarget={slotTarget} onSlot={onSlot} />
      <Hint>{tt("「否」里没有步骤就是跳过，接着往下走。")}</Hint>
    </>
  );
}

const MS_UNITS = [{ value: "1", label: "ms" }, { value: "1000", label: "s" }, { value: "60000", label: "min" }];

function MsBox({ ms, onChange }: { ms: number; onChange: (ms: number) => void }) {
  const [unit, setUnit] = useState(() => (ms >= 60000 && ms % 60000 === 0 ? "60000" : ms >= 1000 && ms % 1000 === 0 ? "1000" : "1"));
  const f = Number(unit);
  return (
    <NumBox
      value={String(ms / f)}
      bad={!(ms >= 0)}
      onChange={(v) => isNumberLike(v) && onChange(Math.round(Number(v) * f))}
      suffix={<UnitSelect value={unit} options={MS_UNITS} onChange={setUnit} />}
    />
  );
}

function LoopPanel({ ctx, node, change, slotTarget, onSlot }: { ctx: Ctx; node: EditNode; change: Change; slotTarget: SlotTarget; onSlot: (t: SlotTarget) => void }) {
  const p = props(node);
  const set = (q: Raw, key?: string) => change((n) => setProps(n, q), key);
  const type = str(p.LoopType, "FixedCount");
  const count = str(p.LoopCount, "1");
  const countBad = !isExpr(count) && !(/^\d+$/.test(count.trim()) && Number(count) > 0);
  const lv = str(p.LoopVariable, "i");
  return (
    <>
      <Label>{tt("怎么重复")}</Label>
      <Seg
        value={type}
        onChange={(v) => set({ LoopType: v })}
        options={[{ value: "FixedCount", label: "固定次数" }, { value: "Conditional", label: "按条件" }, { value: "Infinite", label: "一直重复" }, { value: "Table", label: "按一张表" }]}
      />
      {type === "Table" ? <TableBox node={node} change={change} /> : null}
      {type === "Conditional" ? (
        <>
          <Label hint={tt("· 成立就再做一遍")}>{tt("条件")}</Label>
          <CondRow
            ctx={ctx}
            left={str(p.LeftOperand)}
            op={str(p.Operator, "Equal")}
            right={str(p.RightOperand)}
            onLeft={(v) => set({ LeftOperand: v }, "l")}
            onOp={(v) => set({ Operator: v })}
            onRight={(v) => set({ RightOperand: v }, "r")}
          />
          <MoreConds ctx={ctx} node={node} change={change} />
          <div style={css("margin-top: 8px")}>
            <Check on={p.IsDoWhile === true} onChange={(v) => set({ IsDoWhile: v })}>{tt("先做一遍再判断")}</Check>
          </div>
        </>
      ) : null}
      <div style={css("display: grid; grid-template-columns: 1fr 1fr; gap: 10px")}>
        {type === "FixedCount" ? (
          <div>
            <Label hint={tt("· 写数，或者 $变量")}>{tt("次数")}</Label>
            <NumBox value={count} unit={tt("次")} list="fd-sugg" bad={countBad} onChange={(v) => set({ LoopCount: v }, "lc")} />
          </div>
        ) : null}
        <div>
          <Label>{tt("每遍之间等")}</Label>
          <MsBox ms={Number(p.WaitTime ?? 0) || 0} onChange={(ms) => set({ WaitTime: ms }, "lw")} />
        </div>
      </div>
      {type === "Infinite" ? <Hint color="var(--amber-deep)">{tt("只能靠「结束」步骤，或者在运行页停下来，才会出来。")}</Hint> : null}
      <Label>{tt("跑法")}</Label>
      <Seg
        value={str(p.ExecutionMode, "Synchronous") === "Asynchronous" ? "Asynchronous" : "Synchronous"}
        onChange={(v) => set({ ExecutionMode: v })}
        options={[{ value: "Synchronous", label: "做完再往下" }, { value: "Asynchronous", label: "后台跑" }]}
      />
      {str(p.ExecutionMode) === "Asynchronous" ? <Hint>{tt("主流程不等它，接着往下走；流程结束前会等它做完。")}</Hint> : null}
      <Label>{tt("提前结束")}</Label>
      <Check on={false} disabled sub={tt("剩下的遍数跳过，接着往下走")}>{tt("满足某个条件就不再重复")}</Check>
      <Label>{tt("里面可以用")}</Label>
      <div style={css("display: flex; align-items: center; gap: 10px; font-size: 12.5px")}>
        <span style={css("color: var(--muted); white-space: nowrap")}>{tt("第几遍存进")}</span>
        <Box value={lv} mono onChange={(v) => set({ LoopVariable: v }, "lv")} width="120px" />
        <span style={css("color: var(--text); font-weight: 500")}>{tt("从 0 开始")}</span>
      </div>
      {lv.trim() ? <Hint>{`后面的步骤里写 $${lv.trim()} 就是第几遍`}</Hint> : null}
      <Label>{tt("里面的步骤")}</Label>
      <Slots node={node} slotTarget={slotTarget} onSlot={onSlot} />
    </>
  );
}

/** 连着用（画板 Helm-SchedFlow）：里面几步、借哪些设备、最多等多久、等不到怎么办、急不急 */
function HoldPanel({ ctx, node, change, slotTarget, onSlot }: { ctx: Ctx; node: EditNode; change: Change; slotTarget: SlotTarget; onSlot: (t: SlotTarget) => void }) {
  const p = props(node);
  const set = (q: Raw, key?: string) => change((n) => setProps(n, q), key);
  const ids: string[] = [];
  walk(node.slots[0]?.nodes ?? [], (n) => {
    const id = str(n.raw.BoundDeviceId);
    if (n.kind === "device" && id && !ids.includes(id)) ids.push(id);
  });
  // 哪些是轮流用的（按设备的用法；Runtime 里还没有这台设备的问不到）
  const [usage, setUsage] = useState<Record<string, DeviceUsageDto | null>>({});
  const key = ids.join("|");
  useEffect(() => {
    let off = false;
    void Promise.all(ids.map((id) => api.deviceUsage(id).then((u) => [id, u.usage] as const).catch(() => [id, null] as const)))
      .then((list) => { if (!off) setUsage(Object.fromEntries(list)); });
    return () => { off = true; };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key]);
  const mode = (id: string) => usage[id]?.mode;
  const to = str(p.OnTimeout, "pause");
  const mw = str(p.MaxWaitMinutes, "5");
  return (
    <>
      <Label>{tt("连着做的几步")}</Label>
      <Slots node={node} slotTarget={slotTarget} onSlot={onSlot} />
      <Label hint={tt("· 按里面的步骤自动算")}>{tt("借哪些设备")}</Label>
      {ids.length === 0 ? <Hint>{tt("里面还没有用到设备的步骤")}</Hint> : (
        <div style={css("display: flex; flex-direction: column; gap: 4px")}>
          {ids.map((id) => (
            <div key={id} style={css("display: flex; align-items: baseline; gap: 8px; font-size: 12.5px")}>
              <span style={css("font-weight: 500")}>{ctx.deviceById.get(id)?.name ?? id}</span>
              <span style={css("flex: 1")}></span>
              <span style={css(`font-size: 12px; color: ${mode(id) === "turns" ? "var(--teal)" : "var(--muted)"}`)}>
                {tt(mode(id) === "turns" ? "轮流用 · 一起借、一起还" : mode(id) === "shared" ? "同时用 · 开始时就登记了，不用借" : mode(id) === "exclusive" ? "独占 · 开始时就占着了，不用借" : "还不知道（部署以后按设备的用法）")}
              </span>
            </div>
          ))}
        </div>
      )}
      <Hint>{tt("设备是独占、轮流用还是同时用，在工艺画布上点设备 · 「几个实验怎么用」里设。")}</Hint>
      <Label hint={tt("· 0 = 一直等")}>{tt("最多等多久")}</Label>
      <NumBox value={mw} unit="min" onChange={(v) => set({ MaxWaitMinutes: v }, "hw")} />
      <Label>{tt("等不到的时候")}</Label>
      <Seg value={to} onChange={(v) => set({ OnTimeout: v })} options={[{ value: "alarm", label: "报警，接着等" }, { value: "pause", label: "暂停这个实验" }, { value: "error", label: "按出错处理" }]} />
      <Hint>
        {to === "pause" ? tt("暂停这个实验、通知人，接着等；轮到以后要人点接着跑")
          : to === "error" ? tt("不等了，走这一步的出错策略（重试、跳过、停下等人、中止）")
            : tt("报一条警告，接着等")}
      </Hint>
      <Label>{tt("急不急")}</Label>
      <Seg value={p.Urgent === true ? "1" : "0"} onChange={(v) => set({ Urgent: v === "1" })} options={[{ value: "0", label: "普通" }, { value: "1", label: "急 · 排到前面" }]} />
      <Hint>{tt("取样时间卡死的选急。设备设成「先要先给」的，标了急也不插队。")}</Hint>
      <Hint>{tt("「连着用」里不能再套「连着用」；里面放长时间的等待，会一直占着借来的设备。")}</Hint>
    </>
  );
}

function ParallelPanel({ ctx, node, change, slotTarget, onSlot }: { ctx: Ctx; node: EditNode; change: Change; slotTarget: SlotTarget; onSlot: (t: SlotTarget) => void }) {
  const p = props(node);
  const set = (q: Raw, key?: string) => change((n) => setProps(n, q), key);
  const w = str(p.WaitStrategy, "WaitAll");
  // 几路用到的设备有没有重叠
  const perBranch = node.slots.map((s) => {
    const ids = new Set<string>();
    walk(s.nodes, (n) => {
      if (n.kind === "device") ids.add(str(n.raw.BoundDeviceId));
    });
    return ids;
  });
  const shared: string[] = [];
  perBranch.forEach((a, i) => perBranch.slice(i + 1).forEach((b) => a.forEach((id) => b.has(id) && !shared.includes(id) && shared.push(id))));
  const nonEmpty = node.slots.filter((s) => s.nodes.length).length;
  // 名字还是自动起的那种（「两路同时」「3 路同时」）时，路数变了名字跟着变；人改过名字的不动
  const autoName = (k: number) => (k === 2 ? "两路同时" : `${k} 路同时`);
  const rename = (n: EditNode, k: number): EditNode =>
    /^(两|[0-9]+ ?)路同时$/.test(str(n.raw.DisplayName).trim()) ? { ...n, raw: { ...n.raw, DisplayName: autoName(k) } } : n;
  const addBranch = () =>
    change((n) => rename({ ...n, slots: [...n.slots, { key: `b${n.slots.length}`, label: `第 ${n.slots.length + 1} 路`, nodes: [] }] }, n.slots.length + 1));
  // 一共几路：直接填数。加是在后面加空的；减只能减后面空着的（里面有步骤的不会被删掉）
  const MAX_BRANCHES = 16;
  const trailingEmpty = (() => { let k = 0; for (let i = node.slots.length - 1; i >= 0 && node.slots[i].nodes.length === 0; i--) k++; return k; })();
  const minBranches = Math.max(2, node.slots.length - trailingEmpty);
  const setBranches = (v: string) => {
    const want = Math.round(Number(v));
    if (!Number.isFinite(want) || v.trim() === "") return;
    const k = Math.min(MAX_BRANCHES, Math.max(minBranches, want));
    if (k === node.slots.length) return;
    change((n) => {
      const slots = k > n.slots.length
        ? [...n.slots, ...Array.from({ length: k - n.slots.length }, (_, i) => ({ key: `b${n.slots.length + i}`, label: `第 ${n.slots.length + i + 1} 路`, nodes: [] as EditNode[] }))]
        : n.slots.slice(0, k);
      return rename({ ...n, slots }, k);
    }, "pb");
  };
  const cap = Number(p.MaxParallelCount ?? 4) || 0;
  return (
    <>
      <Label hint={tt("· 这一步分成几路各做各的")}>{tt("一共几路")}</Label>
      <NumBox value={String(node.slots.length)} unit={tt("路")} onChange={setBranches} />
      {minBranches > 2 && trailingEmpty === 0 ? <Hint>{tt(`要减少：先把最后一路里的步骤挪走或删掉（现在 ${node.slots.length} 路里都有步骤）`)}</Hint> : null}
      <Label>{tt("这几路")}</Label>
      <Slots node={node} slotTarget={slotTarget} onSlot={onSlot} />
      <button type="button" className="link" onClick={addBranch} style={css("color: var(--text); font-size: 12.5px; margin-top: 4px")}>
        <span className="ms" aria-hidden="true" style={css("font-size: 15px;")}>{"add"}</span>
        {tt("加一路")}
      </button>
      {nonEmpty >= 2 ? (
        shared.length ? (
          <div style={css("display: flex; align-items: center; gap: 6px; font-size: 12px; color: var(--text-2); margin-top: 6px")}>
            <span className="ms" aria-hidden="true" style={css("font-size: 15px; color: var(--amber);")}>{"info"}</span>
            {`几路都用到 ${shared.map((id) => "「" + (ctx.deviceById.get(id)?.name ?? id) + "」").join("")}`}
          </div>
        ) : (
          <div style={css("display: flex; align-items: center; gap: 6px; font-size: 12px; color: var(--text-2); margin-top: 6px")}>
            <span className="ms" aria-hidden="true" style={css("font-size: 15px; color: #1D9E75;")}>{"check"}</span>
            {tt("几路用的设备不重叠，可以同时做")}
          </div>
        )
      ) : null}
      <Hint>{tt("空着的那一路保存时会去掉。")}</Hint>
      <Label>{tt("什么时候往下走")}</Label>
      <Seg value={w} onChange={(v) => set({ WaitStrategy: v })} options={[{ value: "WaitAll", label: "都做完" }, { value: "WaitAny", label: "任一路做完" }, { value: "NoWait", label: "不等，后台跑" }]} />
      <Hint>
        {w === "WaitAny" ? tt("选「任一路做完」时，没做完的那路转到后台接着做")
          : w === "NoWait" ? tt("各路都在后台跑，主流程马上往下走")
            : tt("各路都做完了才往下走")}
      </Hint>
      <Label>{tt("一路出错了")}</Label>
      <Seg value="rest" onChange={() => {}} options={[{ value: "all", label: "都停", disabled: true }, { value: "rest", label: "别的路接着做完" }]} />
      <div style={css("display: grid; grid-template-columns: 1fr 1fr; gap: 10px")}>
        <div>
          <Label hint={tt("· 超过算出错")}>{tt("一起最多等")}</Label>
          <NumBox value={str(p.TimeoutSeconds, "0")} unit="s" disabled={w === "NoWait"} onChange={(v) => set({ TimeoutSeconds: numOrStr(v) }, "pt")} />
          {Number(p.TimeoutSeconds ?? 0) === 0 ? <Hint>{tt("0 = 不限")}</Hint> : null}
        </div>
        <div>
          <Label hint={tt("· 不是一共几路")}>{tt("同时最多跑几路")}</Label>
          <NumBox value={str(p.MaxParallelCount, "4")} unit={tt("路")} onChange={(v) => set({ MaxParallelCount: numOrStr(v) }, "pm")} />
        </div>
      </div>
      <Hint>
        {cap > 0 && cap < node.slots.length
          ? tt(`一共 ${node.slots.length} 路，同时只跑 ${cap} 路，其余的排着，前面的做完一路再开一路。`)
          : tt("这是同时在跑的上限：路数比它多时，多出来的排着等。要改一共几路，改最上面的「一共几路」。")}
      </Hint>
    </>
  );
}

function VarPanel({ ctx, node, change, onSelect }: { ctx: Ctx; node: EditNode; change: Change; onSelect: (id: string) => void }) {
  const p = props(node);
  const set = (q: Raw, key?: string) => change((n) => setProps(n, q), key);
  const name = cleanVar(str(p.VariableName));
  const users: EditNode[] = [];
  if (name) walk(ctx.nodes, (n) => {
    if (n !== node && mentions(n, name)) users.push(n);
  });
  return (
    <>
      <Label>{tt("改哪个变量")}</Label>
      <Box value={name} mono={false} bad={!name} placeholder={tt("变量名，比如 T1")} onChange={(v) => set({ VariableName: v.replace(/^\$\{?|\}$/g, "") }, "vn")} />
      <Label hint={tt("· 写数、$变量，或者「设备.命令.输出」")}>{tt("设成")}</Label>
      <Box value={str(p.VariableValue)} mono={false} list="fd-sugg" onChange={(v) => set({ VariableValue: v }, "vv")} />
      <Label>{tt("是什么")}</Label>
      <Seg
        value={str(p.VariableType, "Number")}
        onChange={(v) => set({ VariableType: v })}
        options={[{ value: "Number", label: "数" }, { value: "Integer", label: "整数" }, { value: "String", label: "文字" }, { value: "Boolean", label: "是 / 否" }]}
      />
      <Label>{tt("不能超出")}</Label>
      <Check on={false} disabled sub={tt("超出就停下等人，不会硬设下去")}>{tt("给这个变量设个范围")}</Check>
      <Label>{tt("这个变量用在")}</Label>
      {users.length === 0 ? <Hint>{name ? tt("还没有步骤用它") : tt("先写变量名")}</Hint> : null}
      {users.map((u) => (
        <KV key={nodeId(u)} k={`第 ${ctx.numbers.get(nodeId(u)) ?? "?"} 步`} onClick={() => onSelect(nodeId(u))}>
          {`${title(u)}${u.kind === "device" ? " · " + deviceName(ctx, u) : ""}`}
        </KV>
      ))}
    </>
  );
}

/** 调节的三步：开始调节 / 改目标 / 停止调节。回路自己的设置在工艺画布里改，这里只选哪个回路、目标是多少。 */
function RegulatePanel({ ctx, node, change }: { ctx: Ctx; node: EditNode; change: Change }) {
  const p = props(node);
  const set = (q: Raw, key?: string) => change((n) => setProps(n, q), key);
  const kind = regulateKind(node);
  const loopId = str(p.LoopId);
  const loop = ctx.loops.find((l) => l.id === loopId);
  const bad = loop ? loopProblems(loop, new Set(ctx.devices.map((d) => d.id))) : [];
  const name = (id: string) => ctx.deviceById.get(id)?.name ?? "？";
  const reading = loop ? loop.measureSource.slice(loop.measureDeviceId.length + 1) + (loop.rate ? " 的变化速度" : "") : "";
  const PAUSE: Record<string, string> = { hold: "保持输出", safe: "写成安全输出", continue: "照常调" };
  const target = str(p.Target);
  return (
    <>
      <Label>{tt("哪个回路？")}</Label>
      {ctx.loops.length === 0 ? <Hint>{tt("这个项目还没有回路。先到工艺画布里点「回路」加一个。")}</Hint> : (
        <Select value={loopId} onChange={(v) => set({ LoopId: v })}
          options={[...(loopId ? [] : [{ value: "", label: "选一个回路" }]), ...ctx.loops.map((l) => ({ value: l.id, label: l.tagNo ? `${l.name} · ${l.tagNo}` : l.name }))]} />
      )}
      {loopId && !loop ? <Hint>{tt("选的这个回路画布里没有了，换一个。")}</Hint> : null}
      {loop ? (
        <>
          <div style={css("margin-top: 8px")}>
            <KV k={tt("测")}>{loop.measureTag ? `${name(loop.measureDeviceId)} · ${reading}` : "—"}</KV>
            <KV k={tt("调")}>{loop.outputDeviceId ? `${name(loop.outputDeviceId)} · ${loop.outputCommand || "—"}` : "—"}</KV>
            <KV k={tt("停下来时输出")}>{loop.safe == null ? "—" : String(loop.safe)}</KV>
            <KV k={tt("流程暂停时")}>{PAUSE[loop.onPause] ?? "—"}</KV>
          </div>
          {bad.length ? <Hint>{`这个回路还没填完（${bad.join("；")}），先到工艺画布里填完。`}</Hint> : <Hint>{tt("回路自己的设置在「工艺设计」的画布里改。")}</Hint>}
        </>
      ) : null}
      {kind === "wait" ? (
        <>
          <Label hint={tt("· 和测的那个读数一个单位")}>{tt("离目标 ± 多少以内算到了？")}</Label>
          <Box value={str(p.Tolerance)} bad={!(Number(str(p.Tolerance)) > 0)} width="140px" placeholder={tt("比如 0.05")} onChange={(v) => set({ Tolerance: v.trim() }, "tol")} />
          <Label hint={tt("· 中间出去过就重新数；0 = 一到就算")}>{tt("要保持多久？")}</Label>
          <Box value={str(p.HoldSeconds)} bad={str(p.HoldSeconds).trim() === "" || !(Number(str(p.HoldSeconds)) >= 0)} unit="s" width="140px" placeholder={tt("比如 30")} onChange={(v) => set({ HoldSeconds: v.trim() }, "hold")} />
          <Label hint={tt("· 到了还没稳，这一步算出错")}>{tt("最多等多久？")}</Label>
          <Box value={str(p.TimeoutSeconds)} unit="s" width="140px" placeholder={tt("空着 = 一直等")} onChange={(v) => set({ TimeoutSeconds: v.trim() }, "timeout")} />
          <Label>{tt("这一步做完")}</Label>
          <Hint>{tt("实际值进到「目标 ± 上面那个数」里，并且连着保持够久，才往下走。回路没在调的话这一步会出错，不会一直等。运行的时候可以点「跳过等待」。")}</Hint>
        </>
      ) : kind === "stop" ? (
        <>
          <Label>{tt("这一步做完")}</Label>
          <Hint>{tt("回路停下来，输出写成上面「停下来时」的那个数，然后往下走。没写这一步的话，流程结束时回路也会自己停。")}</Hint>
        </>
      ) : (
        <>
          <Label hint={tt("· 写数，或者 $变量")}>{kind === "set" ? tt("新目标") : tt("目标")}</Label>
          <Box value={target} bad={!target.trim()} list="fd-sugg" placeholder={tt("比如 1.2")} onChange={(v) => set({ Target: v }, "target")} />
          <Hint>{tt("单位和测的那个读数一样。")}</Hint>
          <Label>{tt("这一步做完")}</Label>
          <Hint>{kind === "set" ? tt("马上往下走，回路按新目标接着调。回路没在调的话这一步会出错。") : tt("马上往下走，回路在后台一直调，直到「停止调节」或者流程结束。")}</Hint>
          {kind === "start" ? (
            <>
              <Label>{tt("要等它稳了再往下？")}</Label>
              <Hint>{tt("在后面加一步「等到稳定」（指令库「调节」这一组里）。")}</Hint>
            </>
          ) : null}
        </>
      )}
    </>
  );
}

function LogPanel({ ctx, node, change }: { ctx: Ctx; node: EditNode; change: Change }) {
  const p = props(node);
  const items = logItems(node);
  const [add, setAdd] = useState("");
  const setItems = (list: string[]) => change((n) => setProps(n, { Items: list }));
  const push = () => {
    const v = add.trim();
    if (!v || items.includes(v)) return;
    setItems([...items, v]);
    setAdd("");
  };
  return (
    <>
      <Label hint={tt("· 记的是走到这一步时的值，在运行记录和历史实验里看")}>{tt("记什么")}</Label>
      {items.length === 0 ? <Hint>{tt("还没加。下面选一个读数或变量，点「加上」。")}</Hint> : null}
      {items.map((x) => (
        <div key={x} style={css("display: flex; align-items: center; gap: 8px; padding: 5px 0; border-bottom: 1px solid var(--line-soft); font-size: 12.5px")}>
          <span className="ms line" aria-hidden="true" style={css("font-size: 16px; color: var(--muted)")}>{x.startsWith("$") ? "data_object" : "sensors"}</span>
          <span style={css("flex: 1; min-width: 0; overflow: hidden; text-overflow: ellipsis; white-space: nowrap")} title={x}>{x.startsWith("$") ? `「${cleanVar(x)}」` : x}</span>
          <button type="button" className="link" style={css("color: var(--muted)")} aria-label={tt("去掉")} onClick={() => setItems(items.filter((y) => y !== x))}>
            <span className="ms" aria-hidden="true" style={css("font-size: 16px")}>{"close"}</span>
          </button>
        </div>
      ))}
      <div style={css("display: flex; gap: 6px; margin-top: 8px")}>
        <div style={css("flex: 1; min-width: 0")}><Box value={add} mono={false} list="fd-sugg" placeholder={tt("$变量，或「设备.命令.读回名」")} onChange={setAdd} /></div>
        <button type="button" className="btn line" style={css("height: 34px")} disabled={!add.trim() || items.length >= 30} onClick={push}>{tt("加上")}</button>
      </div>
      {suggestions(ctx).length === 0 ? <Hint>{tt("前面还没有读数的步骤：先加一步读温度、读压力这类命令，这里才有得选。")}</Hint> : null}
      <Label hint={tt("· 可以不写；${变量} 会换成当时的值")}>{tt("备注")}</Label>
      <Box value={str(p.Note)} mono={false} placeholder={tt("比如：取样 1，颜色 ${颜色}")} onChange={(v) => change((n) => setProps(n, { Note: v }), "note")} />
    </>
  );
}

/** 「样品」（资源调度第 5 批）：位置是样品页里加的；现在只记、不搬（没有机械手）。 */
function SamplePanel({ ctx, node, change }: { ctx: Ctx; node: EditNode; change: Change }) {
  const p = props(node);
  const action = str(p.SampleAction, "create");
  const [locs, setLocs] = useState<SampleLocationDto[] | null>(null);
  const [err, setErr] = useState<string | null>(null);
  useEffect(() => { api.samples().then((x) => setLocs(x.locations), (e: Error) => setErr(e.message)); }, []);
  const set = (q: Raw, key?: string) => change((n) => setProps(n, q), key);
  const loc = locs?.find((l) => l.id === str(p.LocationId)) ?? null;
  const myId = str(node.raw.NodeId);
  const mine = ctx.numbers.get(myId) ?? 0;
  const creates: { value: string; label: string }[] = [{ value: "", label: tt("选一步") }];
  walk(ctx.nodes, (n) => {
    const id = str(n.raw.NodeId);
    const no = ctx.numbers.get(id) ?? 0;
    if (n.kind === "sample" && str(props(n).SampleAction, "create") === "create" && id !== myId && no < mine) creates.push({ value: id, label: `第 ${no} 步 · ${str(n.raw.DisplayName) || id}` });
  });
  const slots: { value: string; label: string }[] = [{ value: "", label: tt(action === "wait" ? "哪一格都行" : "第一个空格") }];
  if (loc?.kind === "rack") for (let r = 0; r < loc.rows; r++) for (let c = 1; c <= loc.cols; c++) { const k = `${String.fromCharCode(65 + r)}${c}`; slots.push({ value: k, label: k }); }
  const needLoc = action !== "used";
  return (
    <>
      <Label>{tt("做什么")}</Label>
      <Seg value={action} onChange={(v) => set({ SampleAction: v })}
        options={[{ value: "create", label: "新建" }, { value: "wait", label: "等到位" }, { value: "move", label: "移到" }, { value: "used", label: "用完" }]} />
      {action === "move" || action === "used" ? (
        <>
          <Label hint={tt("· 这次运行里那一步最近新建的")}>{tt("哪个样品")}</Label>
          <Select value={str(p.From)} onChange={(v) => set({ From: v || null })} options={creates} />
          {creates.length === 1 ? <Hint>{tt("前面还没有「样品 · 新建」的步骤。")}</Hint> : null}
        </>
      ) : null}
      {needLoc ? (
        <>
          <Label hint={tt("· 在「流程设计 · 样品」里加")}>{tt(action === "wait" ? "等哪个位置" : "放到哪")}</Label>
          {err ? <Hint color="var(--red)">{err}</Hint> : !locs ? <Hint>{tt("在读…")}</Hint> : null}
          {locs ? (
            <Select value={str(p.LocationId)} onChange={(v) => set({ LocationId: v, LocationName: locs.find((l) => l.id === v)?.name ?? "", Slot: "" })}
              options={[{ value: "", label: tt("选一个位置") }, ...locs.map((l) => ({ value: l.id, label: `${l.name} · ${l.code}` }))]} />
          ) : null}
          {locs && !locs.length ? <Hint>{tt("还没有位置：先去「流程设计 · 样品」加架子或单个位置。")}</Hint> : null}
          {loc?.kind === "rack" ? (
            <>
              <Label>{tt("哪一格")}</Label>
              <Select value={str(p.Slot)} onChange={(v) => set({ Slot: v })} options={slots} mono />
            </>
          ) : null}
        </>
      ) : null}
      {action === "create" ? (
        <>
          <Label>{tt("容器")}</Label>
          <Box value={str(p.Container)} mono={false} placeholder={tt("2 mL 样品瓶")} onChange={(v) => set({ Container: v }, "container")} />
          <Label hint={tt("· 不写用这一步的名字")}>{tt("里面是什么")}</Label>
          <Box value={str(p.Content)} mono={false} placeholder={tt("反应液 · 取样 2 h")} onChange={(v) => set({ Content: v }, "content")} />
        </>
      ) : null}
      {action === "wait" ? (
        <>
          <Label hint={tt("· 空着一直等")}>{tt("最多等多久（min）")}</Label>
          <Box value={str(p.MaxWaitMinutes)} placeholder="30" bad={str(p.MaxWaitMinutes).trim() !== "" && !(Number(p.MaxWaitMinutes) > 0)} onChange={(v) => set({ MaxWaitMinutes: v }, "maxwait")} />
          <Label>{tt("等不到怎么办")}</Label>
          <Seg value={str(p.OnTimeout, "error")} onChange={(v) => set({ OnTimeout: v })} options={[{ value: "error", label: "按出错处理" }, { value: "continue", label: "接着做" }]} />
        </>
      ) : null}
      <Hint>{tt(action === "wait"
        ? "流程停在这一步，等人把样品放好、在样品页扫完码再往下走；等的时候可以点「不等了」或者停止流程。"
        : "现在没有能自己搬瓶子的设备：这一步只记一笔（样品码、位置写进运行记录），不真的搬。接上机械手以后，搬的命令放在这一步前面。")}</Hint>
    </>
  );
}

function NotifyPanel({ node, change }: { node: EditNode; change: Change }) {
  const p = props(node);
  const chosen = notifyChannels(node);
  const [chs, setChs] = useState<NotifyChannelBriefDto[] | null>(null);
  const [err, setErr] = useState<string | null>(null);
  const [folks, setFolks] = useState<NotifyPersonDto[] | null>(null);
  useEffect(() => { api.notifyChannelsBrief().then(setChs, (e: Error) => setErr(e.message)); api.notifyPeople().then(setFolks, () => setFolks([])); }, []);
  const users = Array.isArray(p.UserIds) ? (p.UserIds as unknown[]).map(String) : [];
  const set = (q: Raw, key?: string) => change((n) => setProps(n, q), key);
  const missing = chs ? chosen.filter((id) => !chs.some((c) => c.id === id)) : [];
  return (
    <>
      <Label hint={tt("· ${变量} 会换成当时的值")}>{tt("标题")}</Label>
      <Box value={str(p.Title)} mono={false} bad={!str(p.Title).trim()} placeholder={tt("比如：第 ${i} 遍做完了，T1 ${T1}")} onChange={(v) => set({ Title: v }, "title")} />
      <Label>{tt("再说几句")}</Label>
      <Box value={str(p.Text)} mono={false} placeholder={tt("可以不写，比如：去取样")} onChange={(v) => set({ Text: v }, "text")} />
      <Label>{tt("要紧吗")}</Label>
      <Seg value={str(p.Level, "info")} onChange={(v) => set({ Level: v })}
        options={[{ value: "info", label: "普通" }, { value: "warning", label: "要看一眼" }, { value: "critical", label: "严重 · 夜里也发" }]} />
      <Label hint={tt("· 地方在设置 · 通知里加")}>{tt("发到哪")}</Label>
      {err ? <Hint color="var(--red)">{err}</Hint> : !chs ? <Hint>{tt("在读…")}</Hint> : null}
      {chs && chs.length === 0 ? <Hint>{tt("还没有地方：请管理员在设置 · 通知里加企业微信、钉钉、飞书群或邮箱。")}</Hint> : null}
      {chs?.map((c) => {
        const on = chosen.includes(c.id);
        return (
          <Check key={c.id} on={on} sub={c.enabled ? undefined : tt("这个地方关着，不会发")}
            onChange={(v) => set({ ChannelIds: v ? [...chosen, c.id] : chosen.filter((x) => x !== c.id) })}>
            {c.name}
          </Check>
        );
      })}
      <Label hint={tt("· 设置 · 通知里选的群 @ 他、发到他的邮箱")}>{tt("也发给谁")}</Label>
      {!folks ? <Hint>{tt("在读…")}</Hint> : null}
      <div style={css("max-height: 160px; overflow: auto")}>
        {folks ? users.filter((id) => !folks.some((u) => u.id === id)).map((id) => (
          <Check key={id} on onChange={() => set({ UserIds: users.filter((x) => x !== id) })} sub={tt("这个账号停用了或者删了，收不到：点一下拿掉")}>
            {tt("（停用的账号）")}
          </Check>
        )) : null}
        {folks?.map((u) => (
          <Check key={u.id} on={users.includes(u.id)} sub={u.hasPhone || u.hasEmail ? undefined : tt("账号里没有手机号和邮箱，收不到")}
            onChange={(v) => set({ UserIds: v ? [...users, u.id] : users.filter((x) => x !== u.id) })}>
            {u.name}
          </Check>
        ))}
      </div>
      {missing.length ? (
        <Hint color="var(--amber-deep)">
          {tt(`有 ${missing.length} 个选过的地方已经被删了，发不过去。`)}
          <button type="button" className="link" style={css("color: var(--text); margin-left: 6px")} onClick={() => set({ ChannelIds: chosen.filter((x) => !missing.includes(x)) })}>{tt("拿掉")}</button>
        </Hint>
      ) : null}
      <Hint>{tt("发不出去不会让流程停下，结果记在这一步的运行记录里。夜里（设置 · 通知）不是严重的会攒到早上一起发。")}</Hint>
    </>
  );
}

// ---- 面板 ----

export function Panel(pr: Props) {
  const { ctx, node, change } = pr;
  const id = nodeId(node);
  const sym = symbolOf(node);
  const dev = node.kind === "device" ? deviceOf(ctx, node) : null;
  const inner = node.slots.reduce((a, s) => a + countAll(s.nodes), 0);
  const who = node.kind === "device" ? deviceName(ctx, node) : whoDoes(node);
  let body: ReactNode;
  switch (node.kind) {
    case "device": body = <DevicePanel ctx={ctx} node={node} change={change} />; break;
    case "wait": body = waitMode(node) === "Condition" ? <UntilPanel ctx={ctx} node={node} change={change} /> : <WaitPanel ctx={ctx} node={node} change={change} />; break;
    case "if": body = <IfPanel ctx={ctx} node={node} change={change} slotTarget={pr.slotTarget} onSlot={pr.onSlot} />; break;
    case "loop": body = <LoopPanel ctx={ctx} node={node} change={change} slotTarget={pr.slotTarget} onSlot={pr.onSlot} />; break;
    case "parallel": body = <ParallelPanel ctx={ctx} node={node} change={change} slotTarget={pr.slotTarget} onSlot={pr.onSlot} />; break;
    case "hold": body = <HoldPanel ctx={ctx} node={node} change={change} slotTarget={pr.slotTarget} onSlot={pr.onSlot} />; break;
    case "setVariable": body = <VarPanel ctx={ctx} node={node} change={change} onSelect={pr.onSelect} />; break;
    case "end": body = <Hint>{tt("流程走到这里就结束，后面的步骤不再做。")}</Hint>; break;
    case "log": body = <LogPanel ctx={ctx} node={node} change={change} />; break;
    case "notify": body = <NotifyPanel node={node} change={change} />; break;
    case "regulate": body = <RegulatePanel ctx={ctx} node={node} change={change} />; break;
    case "sample": body = <SamplePanel ctx={ctx} node={node} change={change} />; break;
    default: body = <Hint>{tt("这一步在存档里的类型这里还不认识，保存时原样留着。")}</Hint>;
  }
  return (
    <>
      <datalist id="fd-sugg">
        {suggestions(ctx).map((s) => (
          <option key={s.value} value={s.value}>{s.label}</option>
        ))}
      </datalist>
      <div style={css(`display: flex; align-items: center; gap: 12px; padding-bottom: ${node.kind === "device" ? 10 : 12}px; border-bottom: 1px solid var(--line-soft)`)}>
        {node.kind === "device" ? (
          <span style={css("width: 44px; height: 44px; border-radius: 50%; background: #fff; box-shadow: inset 0 0 0 2px var(--text), 0 0 0 4px rgba(22,24,29,.08); display: inline-flex; align-items: center; justify-content: center; flex: none")}>
            {dev && deviceImage(dev.type) ? (
              <img src={deviceImage(dev.type)!} alt="" style={css("max-width: 34px; max-height: 30px; object-fit: contain")} />
            ) : (
              <span className="ms" aria-hidden="true" style={css("font-size: 22px; color: var(--ind);")}>{sym.icon}</span>
            )}
          </span>
        ) : (
          <StepSym sym={sym} size={40} />
        )}
        <div style={css("flex: 1; min-width: 0")}>
          <div style={css("font-size: 11px; color: var(--muted); white-space: nowrap; overflow: hidden; text-overflow: ellipsis")}>{`第 ${pr.number ?? "?"} 步 · ${who}`}</div>
          <input
            className="fd-title"
            aria-label={tt("这一步叫什么")}
            title={tt("点这里改名字")}
            value={str(node.raw.DisplayName)}
            placeholder={title(node)}
            onChange={(e) => change((n) => ({ ...n, raw: { ...n.raw, DisplayName: e.target.value } }), "name")}
            style={css("font-size: 16px; font-weight: 600")}
          />
        </div>
      </div>
      <div style={css("flex: 1; min-height: 0; overflow: auto; padding-bottom: 12px")}>
        <Diags ctx={ctx} id={id} />
        {body}
        {node.kind !== "end" ? <PolicyBox ctx={ctx} node={node} change={change} /> : null}
      </div>
      {pr.confirming ? (
        <div style={css("display: flex; align-items: center; gap: 10px; padding-top: 10px; border-top: 1px solid var(--line-soft); font-size: 12.5px")}>
          <span style={css("flex: 1; min-width: 0")}>
            {`删掉「${title(node)}」？`}
            {inner ? <span className="muted">{`里面 ${inner} 步也一起删`}</span> : null}
          </span>
          <button type="button" className="btn line" onClick={() => pr.setConfirming(false)} autoFocus>{tt("不删")}</button>
          <button type="button" className="btn primary" onClick={pr.onDelete} style={css("background: var(--red)")}>{tt("删掉")}</button>
        </div>
      ) : (
        <div style={css("display: flex; align-items: center; gap: 14px; padding-top: 10px; border-top: 1px solid var(--line-soft); font-size: 12.5px")}>
          <button type="button" className="link" disabled={!pr.canUp} onClick={() => pr.onMove(-1)} style={css("color: var(--text)")}>
            <span className="ms" aria-hidden="true" style={css("font-size: 15px;")}>{"arrow_upward"}</span>
            {tt("上移")}
          </button>
          <button type="button" className="link" disabled={!pr.canDown} onClick={() => pr.onMove(1)} style={css("color: var(--text)")}>
            <span className="ms" aria-hidden="true" style={css("font-size: 15px;")}>{"arrow_downward"}</span>
            {tt("下移")}
          </button>
          <button type="button" className="link" onClick={pr.onCopy} style={css("color: var(--text)")}>
            <span className="ms" aria-hidden="true" style={css("font-size: 15px;")}>{"content_copy"}</span>
            {tt("复制一份")}
          </button>
          <span style={css("flex: 1")}></span>
          <button type="button" className="link" onClick={() => pr.setConfirming(true)} style={css("color: var(--red)")}>
            <span className="ms" aria-hidden="true" style={css("font-size: 15px;")}>{"delete"}</span>
            {tt("删掉")}
          </button>
        </div>
      )}
    </>
  );
}

function countAll(nodes: EditNode[]): number {
  let n = 0;
  walk(nodes, () => n++);
  return n;
}

/** 没选步骤时：整个流程的情况 */
export function Overview({ ctx, onSelect }: { ctx: Ctx; onSelect: (id: string) => void }) {
  const v = ctx.validation;
  const loose = v?.diagnostics.filter((d) => !d.nodeId || !ctx.numbers.has(d.nodeId)) ?? [];
  return (
    <>
      <div style={css("display: flex; align-items: center; gap: 12px; padding-bottom: 12px; border-bottom: 1px solid var(--line-soft)")}>
        <span style={css("width: 40px; height: 40px; border-radius: 50%; background: var(--ind); display: inline-flex; align-items: center; justify-content: center; flex: none")}>
          <span className="ms" aria-hidden="true" style={css("font-size: 20.0px; color: #fff;")}>{"play_arrow"}</span>
        </span>
        <div style={css("flex: 1")}>
          <div style={css("font-size: 11px; color: var(--muted)")}>{tt("整个流程")}</div>
          <div style={css("font-size: 16px; font-weight: 600")}>{tt("开始")}</div>
        </div>
      </div>
      <div style={css("flex: 1; min-height: 0; overflow: auto")}>
        <Hint>{tt("点中间的一步，这里显示它的设置。")}</Hint>
        <Label>{tt("流程变量")}</Label>
        {v?.variables.length ? (
          v.variables.map((x) => (
            <KV key={x.name} k={`$${x.name}`} onClick={ctx.numbers.has(x.definedByNodeId) ? () => onSelect(x.definedByNodeId) : undefined}>
              {`${x.type} · 第 ${ctx.numbers.get(x.definedByNodeId) ?? "?"} 步设的`}
            </KV>
          ))
        ) : (
          <Hint>{v ? tt("没有流程变量") : tt("正在检查…")}</Hint>
        )}
        {loose.length ? (
          <>
            <Label>{tt("整个流程的检查结果")}</Label>
            <div style={css("display: flex; flex-direction: column; gap: 6px")}>
              {loose.map((d, i) => (
                <div key={i} className={d.severity === "Error" ? "check err" : "check warn"}>
                  <span className="ms" aria-hidden="true">{d.severity === "Error" ? "error" : "warning"}</span>
                  <span>{d.nodeName ? `「${d.nodeName}」${d.message}` : d.message}</span>
                </div>
              ))}
            </div>
          </>
        ) : null}
      </div>
    </>
  );
}
