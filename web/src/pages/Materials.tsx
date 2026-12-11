import { useCallback, useEffect, useMemo, useState } from "react";
import { api } from "../api/rest";
import { useLive, useTagSubscription } from "../api/live";
import type { MaterialDto, MaterialKind, MaterialLogDto, MaterialNeedsDto, MaterialOutlookDto, MaterialTrack } from "../api/types";
import { num, whenAt } from "../app/format";
import { Body, ErrLine, Foot, Head, Label, Modal, Note, Seg, TextBox } from "../app/dialog";
import { useControl } from "../app/control";
import { P, useMe } from "../app/permissions";
import { css } from "../design/css";
import { t as tt } from "../i18n";
import { FlowTabs } from "./queue/FlowTabs";

/**
 * 原料和试剂（#/materials，画板 Helm-Materials / Helm-MatNew）：在用的原料、剩多少、补料、登记新原料。
 * 余量由 Runtime 算：按泵流量扣 / 按读数 / 补料时手填。
 * 「队列要」「够吗」：接在泵上的原料，按排着的流程里给泵设的流量 × 这个流量维持多久估（GET materials/needs）；别的原料算不出，只按提醒线看。
 */

export const KIND_NAMES: Record<MaterialKind, string> = { solution: "溶液", pure: "纯试剂", gas: "气体", solid: "固体 / 催化剂" };
export const TRACK_NAMES: Record<MaterialTrack, string> = { flow: "按泵流量扣", reading: "按读数", manual: "补料时手填" };
const HAZARDS = ["易燃", "腐蚀", "有毒", "氧化性", "怕水", "要避光"];

function daysLeft(expiry: string | null, now: number): number | null {
  if (!expiry) return null;
  const d = Date.parse(expiry + "T23:59:59");
  return Number.isFinite(d) ? Math.floor((d - now) / 86400000) : null;
}

/** 不补 0 的数：500、1.2、0.375 */
function plain(v: number | null | undefined): string {
  return v == null || !Number.isFinite(v) ? "—" : String(Math.round(v * 1000) / 1000);
}

function amountText(m: MaterialDto): string {
  return num(m.amount, m.amount < 10 ? 2 : m.amount < 100 ? 1 : 0);
}

export function Materials() {
  const control = useControl();
  const devices = useLive((s) => s.devices);
  const tags = useLive((s) => s.tags);
  const [items, setItems] = useState<MaterialDto[] | null>(null);
  const [needs, setNeeds] = useState<MaterialNeedsDto | null>(null);
  const [err, setErr] = useState<string | null>(null);
  const [sel, setSel] = useState<string | null>(null);
  const [dlg, setDlg] = useState<null | "new" | "edit" | "log" | "delete">(null);
  const now = Date.now();
  // 读数名单、单位（登记时选流量读数、天平读数要用）
  useTagSubscription(devices.map((x) => x.id));

  const load = useCallback(() => {
    api.materials().then((x) => { setItems(x.items); setErr(null); }, (e: Error) => setErr(e.message));
    api.materialNeeds().then(setNeeds, () => setNeeds(null));
  }, []);
  useEffect(() => {
    load();
    const t = setInterval(load, 2000);
    return () => clearInterval(t);
  }, [load]);

  const devName = (id: string | null) => (id ? devices.find((d) => d.id === id)?.name ?? id : null);
  const tagName = (t: string | null) => (t ? tags[t]?.displayName || t.split(".").slice(1).join(".") : "");
  const list = items ?? [];
  const m = list.find((x) => x.id === sel) ?? list[0] ?? null;
  const onDevice = list.filter((x) => x.deviceId).length;
  const low = list.filter((x) => x.lowAt != null && x.amount < x.lowAt);
  const expired = list.filter((x) => (daysLeft(x.expiry, now) ?? 1) < 0);
  const whyEdit = control.whyFor(P.MaterialEdit);
  const whyRefill = control.whyFor(P.MaterialRefill);
  const where = (x: MaterialDto) => [devName(x.deviceId), x.where].filter(Boolean).join(" · ") || "—";
  const cols = "minmax(0,1.4fr) 160px 92px 200px 120px 104px";

  return (
    <main className="page" style={css("flex: 1 1 auto; min-height: 0; position: relative")}>
      <section className="card" style={css("display: flex; align-items: center; gap: 16px; flex: none")}>
        <FlowTabs on="materials" />
        <span style={css("width: 1px; height: 28px; background: var(--line)")}></span>
        <div>
          <div className="muted" style={css("font-size: 11px")}>{tt("流程设计 / 原料")}</div>
          <div style={css("display: flex; align-items: baseline; gap: 10px")}>
            <span style={css("font-size: 20px; font-weight: 600")}>{tt("原料和试剂")}</span>
            {low.length ? <span style={css("font-size: 13px; color: #BA7517; font-weight: 600")}>{tt(`${low.length} 种低于提醒线`)}</span> : null}
            {expired.length ? <span style={css("font-size: 13px; color: #C42626; font-weight: 600")}>{tt(`${expired.length} 种过期了`)}</span> : null}
          </div>
        </div>
        <span style={css("flex: 1")}></span>
      </section>
      <div className="row" style={css("flex: 1 1 auto; min-height: 0; align-items: stretch")}>
        <section className="card" style={css("flex: 1; min-width: 0; display: flex; flex-direction: column; min-height: 0")}>
          <div style={css("display: flex; align-items: center; gap: 12px; margin-bottom: 10px")}>
            <h3 style={css("margin: 0")}>{tt("在用的原料")}</h3>
            <span className="muted" style={css("font-size: 12px")}>{tt(`${list.length} 种 · 接在设备上的 ${onDevice} 种`)}</span>
            <span style={css("flex: 1")}></span>
            <button type="button" className="link" style={css("color: var(--text); font-size: 12.5px")} disabled={!!whyEdit} title={whyEdit ? tt(whyEdit) : undefined} onClick={() => setDlg("new")}>
              <span className="ms" aria-hidden="true" style={css("font-size: 15px;")}>{whyEdit ? "lock" : "add"}</span>{tt("登记一种新原料")}
            </button>
          </div>
          <div style={{ ...css("display: grid; gap: 12px; padding: 0 12px 8px; font-size: 12px; color: var(--muted); border-bottom: 1px solid var(--line)"), gridTemplateColumns: cols }}>
            <span>{tt("原料")}</span>
            <span>{tt("装在哪")}</span>
            <span>{tt("浓度")}</span>
            <span>{tt("剩多少")}</span>
            <span>{tt("够吗")}</span>
            <span>{tt("有效期")}</span>
          </div>
          <div style={css("flex: 1; min-height: 0; overflow: auto")}>
            {!items ? <div className="muted" style={css("padding: 20px 12px")}>{err ? tt("读不到原料：") + err : tt("在读…")}</div> : null}
            {items && !list.length ? <div className="muted" style={css("padding: 24px 12px; font-size: 13px")}>{tt("还没登记原料。点「登记一种新原料」，接在泵上的可以按泵的流量自动往下扣。")}</div> : null}
            {list.map((x) => {
              const isLow = x.lowAt != null && x.amount < x.lowAt;
              const d = daysLeft(x.expiry, now);
              const pct = x.capacity ? Math.max(0, Math.min(100, (x.amount / x.capacity) * 100)) : null;
              const on = m?.id === x.id;
              return (
                <button key={x.id} type="button" onClick={() => setSel(x.id)}
                  style={{ ...css("display: grid; gap: 12px; align-items: center; padding: 11px 12px; border-radius: 10px; font-size: 13px; border-bottom: 1px solid var(--line-soft); width: 100%; text-align: left"), gridTemplateColumns: cols, background: on ? "#F2F3F6" : undefined }}>
                  <div style={css("min-width: 0")}>
                    <div style={css("font-weight: 600; white-space: nowrap; overflow: hidden; text-overflow: ellipsis")}>{x.name}</div>
                    <div style={css("font-size: 11.5px; color: var(--muted); white-space: nowrap; overflow: hidden; text-overflow: ellipsis")}>
                      {tt([x.batch ? `批号 ${x.batch}` : KIND_NAMES[x.kind], x.preparedBy ? `${x.preparedBy}配` : null, x.hazards.length ? x.hazards.join("、") : null].filter(Boolean).join(" · "))}
                    </div>
                  </div>
                  <span style={css("font-size: 12.5px")}>{tt(where(x))}</span>
                  <span className="mono" style={css("font-size: 12.5px")}>{x.conc != null ? `${num(x.conc)} ${x.concUnit ?? ""}` : "—"}</span>
                  <div>
                    <div style={css("display: flex; align-items: baseline; gap: 4px")}>
                      <span style={css("font-variant-numeric: tabular-nums; letter-spacing: -0.02em; font-size: 15px; font-weight: 500")}>{amountText(x)}</span>
                      <span style={css("font-size: 11.5px; color: var(--muted)")}>{x.capacity != null ? `/ ${plain(x.capacity)} ${x.unit}` : x.unit}</span>
                    </div>
                    {pct != null ? (
                      <div style={css("height: 4px; border-radius: 2px; background: #EEF0F3; margin-top: 4px; position: relative")}>
                        <span style={{ ...css("position: absolute; left: 0; top: 0; bottom: 0; border-radius: 2px"), width: `${pct}%`, background: isLow ? "#BA7517" : "#16181D" }}></span>
                      </div>
                    ) : null}
                    <div style={{ ...css("font-size: 11px; margin-top: 2px"), color: x.trackProblem ? "#BA7517" : "var(--faint)" }}>{tt(x.trackProblem ?? TRACK_NAMES[x.track])}</div>
                  </div>
                  {(() => {
                    // 接在泵上的、队列里有流程要用它：写够不够跑完队列；别的还是只按提醒线看
                    const o = needs?.materials.find((y) => y.materialId === x.id);
                    if (o && o.need > 0) {
                      return (
                        <span style={{ ...css("font-weight: 600; line-height: 1.3"), color: !o.enough ? "#BA7517" : "#16181D" }} title={o.why ? tt(o.why) : undefined}>
                          {tt(!o.enough ? `不够 · 第 ${o.shortAtIndex} 个会没料` : o.why ? "够（有的算不出）" : "够")}
                          <span style={css("display: block; font-weight: 400; font-size: 11px; color: var(--muted)")}>{tt(`队列${o.rough ? "约" : ""}要 ${plain(Math.round(o.need))} ${o.unit}`)}</span>
                        </span>
                      );
                    }
                    return <span style={{ ...css("font-weight: 600"), color: isLow ? "#BA7517" : x.lowAt != null ? "#16181D" : "#6B7280" }}>{tt(isLow ? "快没了" : x.lowAt != null ? "没到提醒线" : "—")}</span>;
                  })()}
                  <span style={{ ...css("font-size: 12px"), color: d != null && d < 0 ? "#C42626" : d != null && d <= 7 ? "#BA7517" : "var(--muted)" }}>
                    {x.expiry ? tt(`${x.expiry.slice(5)}${d != null && d < 0 ? " · 过期了" : d != null && d <= 7 ? ` · 还有 ${d} 天` : ""}`) : "—"}
                  </span>
                </button>
              );
            })}
          </div>
          <div style={css("font-size: 11.5px; color: var(--faint); padding-top: 10px; border-top: 1px solid var(--line-soft)")}>
            {tt("接在泵上的按泵实际流量往下扣（读数读不到的那段不扣）；天平、压力表直接用读数；其他的补料时手填。低于提醒线报一条警告。「够吗」：接在泵上的，按排着的流程里给泵设的流量 × 这个流量维持多久估队列要多少（不是量出来的）；别的原料只按提醒线看。")}
          </div>
        </section>
        <section className="card" style={css("width: 400px; flex: none; display: flex; flex-direction: column; min-height: 0; overflow: auto")}>
          {m ? <Detail key={m.id} m={m} outlook={needs?.materials.find((y) => y.materialId === m.id) ?? null} waiting={needs?.waiting ?? 0} where={where(m)} tagName={tagName} whyRefill={whyRefill} whyEdit={whyEdit} now={now}
            onSaved={(x) => setItems((l) => l?.map((y) => (y.id === x.id ? x : y)) ?? l)} onDialog={setDlg} />
            : <div className="muted" style={css("padding: 20px 0")}>{tt(list.length ? "点左边一行看详细、补料" : "还没有原料")}</div>}
        </section>
      </div>
      {dlg === "new" || (dlg === "edit" && m) ? (
        <EditDialog m={dlg === "edit" ? m : null} onClose={() => setDlg(null)} onDone={(x) => { setDlg(null); setSel(x.id); load(); }} />
      ) : null}
      {dlg === "log" && m ? <LogDialog m={m} onClose={() => setDlg(null)} /> : null}
      {dlg === "delete" && m ? <DeleteDialog m={m} onClose={() => setDlg(null)} onDone={() => { setDlg(null); setSel(null); load(); }} /> : null}
    </main>
  );
}

/** 右边「排着的队列要」那一行 */
function outlookText(m: MaterialDto, o: MaterialOutlookDto | null, waiting: number): string {
  if (m.track !== "flow") return "算不出（不是接在泵上按流量扣的）";
  if (!o) return "—";
  if (waiting === 0) return "队列里没有排着的";
  if (o.need <= 0) return o.why ? `算不出：${o.why}` : "排着的流程不用它";
  const need = `${o.rough ? "约 " : ""}${plain(Math.round(o.need))} ${o.unit}（按流程里设的流量 × 时间估）`;
  if (!o.enough) return `${need} · 不够，队列里第 ${o.shortAtIndex} 个会跑到一半没料`;
  return o.why ? `${need} · 够，但有的流程算不出` : `${need} · 够`;
}

function Row({ k, v, color }: { k: string; v: string; color?: string }) {
  return (
    <div style={css("display: flex; align-items: baseline; gap: 10px; padding: 7px 0; border-bottom: 1px solid var(--line-soft); font-size: 12.5px")}>
      <span style={css("color: var(--muted); white-space: nowrap")}>{tt(k)}</span>
      <span style={css("flex: 1")}></span>
      <span style={{ ...css("font-weight: 500; text-align: right"), color: color ?? "var(--text)" }}>{tt(v)}</span>
    </div>
  );
}

function Detail({ m, outlook, waiting, where, tagName, whyRefill, whyEdit, now, onSaved, onDialog }: {
  m: MaterialDto; outlook: MaterialOutlookDto | null; waiting: number; where: string; tagName: (t: string | null) => string; whyRefill: string | null; whyEdit: string | null; now: number;
  onSaved: (m: MaterialDto) => void; onDialog: (d: "edit" | "log" | "delete") => void;
}) {
  const isLow = m.lowAt != null && m.amount < m.lowAt;
  const d = daysLeft(m.expiry, now);
  const reading = m.track === "reading";
  const [mode, setMode] = useState<"add" | "set">("add");
  const [amount, setAmount] = useState(m.capacity != null ? String(Math.max(0, Math.round(m.capacity - m.amount))) : "");
  const [newBatch, setNewBatch] = useState(false);
  const [batch, setBatch] = useState("");
  const [expiry, setExpiry] = useState("");
  const [err, setErr] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [done, setDone] = useState<string | null>(null);
  const v = amount.trim() === "" ? NaN : Number(amount);
  const vBad = !Number.isFinite(v) || (mode === "add" ? v <= 0 : v < 0);
  const after = mode === "add" ? m.amount + (vBad ? 0 : v) : vBad ? m.amount : v;
  const over = m.capacity != null && after > m.capacity * 1.05;
  const submit = async () => {
    setBusy(true);
    setErr(null);
    try {
      const x = await api.refillMaterial(m.id, { added: mode === "add" ? v : null, setTo: mode === "set" ? v : null, newBatch, batch: newBatch ? batch.trim() : null, expiry: expiry || null, note: null });
      onSaved(x);
      setDone(`记下了：现在 ${amountText(x)} ${x.unit}${newBatch ? ` · 批号 ${x.batch}` : ""}`);
      setAmount(x.capacity != null ? String(Math.max(0, Math.round(x.capacity - x.amount))) : "");
      setNewBatch(false);
      setBatch("");
      setExpiry("");
    } catch (e) {
      setErr((e as Error).message);
    } finally {
      setBusy(false);
    }
  };
  return (
    <>
      <div style={{ ...css("font-size: 12px; font-weight: 600"), color: isLow ? "#BA7517" : "var(--muted)" }}>
        {tt(isLow ? `快没了 · 低于提醒线 ${plain(m.lowAt)} ${m.unit}` : m.trackProblem ? m.trackProblem : `${m.id} · ${KIND_NAMES[m.kind]}`)}
      </div>
      <div style={css("display: flex; align-items: baseline; gap: 8px; margin-top: 4px")}>
        <span style={css("font-size: 17px; font-weight: 600; min-width: 0; overflow: hidden; text-overflow: ellipsis; white-space: nowrap")}>{m.name}</span>
        <span style={css("flex: 1")}></span>
        <button type="button" className="link" style={css("font-size: 12px; color: var(--text)")} disabled={!!whyEdit} title={whyEdit ? tt(whyEdit) : undefined} onClick={() => onDialog("edit")}>{tt("改")}</button>
        <button type="button" className="link" style={css("font-size: 12px; color: #C42626")} disabled={!!whyEdit} title={whyEdit ? tt(whyEdit) : undefined} onClick={() => onDialog("delete")}>{tt("删")}</button>
      </div>
      {m.conc != null ? <Row k="浓度" v={`${num(m.conc)} ${m.concUnit ?? ""}${m.solvent ? ` · ${m.solvent}` : ""}`} /> : m.solvent ? <Row k="溶剂" v={m.solvent} /> : null}
      <Row k="装在" v={[where, m.container].filter((x) => x && x !== "—").join(" · ") || "—"} />
      <Row k="剩" v={`${amountText(m)} ${m.unit} · ${TRACK_NAMES[m.track]}${m.tag ? `（${tagName(m.tag)}）` : ""}`} color={isLow ? "#BA7517" : undefined} />
      {m.amountAt ? <Row k="余量更新于" v={whenAt(m.amountAt)} /> : null}
      <Row k="低于多少提醒" v={m.lowAt != null ? `${plain(m.lowAt)} ${m.unit}` : "不提醒"} />
      <Row k="有效期" v={m.expiry ? `${m.expiry}${d != null ? (d < 0 ? " · 过期了" : ` · 还有 ${d} 天`) : ""}` : "—"} color={d != null && d < 0 ? "#C42626" : d != null && d <= 7 ? "#BA7517" : undefined} />
      {m.batch ? <Row k="批号" v={m.batch + (m.preparedBy ? ` · ${m.preparedBy}配` : "")} /> : null}
      {m.hazards.length ? <Row k="注意" v={m.hazards.join("、")} /> : null}
      <Row k="排着的队列要" v={outlookText(m, outlook, waiting)} color={outlook && !outlook.enough ? "#BA7517" : outlook && outlook.need > 0 && !outlook.why ? undefined : "var(--muted)"} />

      <div style={css("font-size: 12.5px; font-weight: 600; margin: 18px 0 4px")}>{tt("补料")}</div>
      {reading ? (
        <div className="muted" style={css("font-size: 12px")}>{tt(`余量直接读「${tagName(m.tag)}」，不用手填。换了一瓶就等读数变。`)}</div>
      ) : (
        <>
          <div style={css("margin: 8px 0 6px")}>
            <Seg value={mode} onPick={setMode} options={[{ id: "add", label: "加了多少" }, { id: "set", label: "现在一共多少" }]} />
          </div>
          <div style={css("display: flex; gap: 10px; align-items: center")}>
            <div style={css("width: 120px")}><TextBox value={amount} onChange={setAmount} label={mode === "add" ? "加了多少" : "现在一共多少"} mono height={38} bad={amount.trim() !== "" && vBad} /></div>
            <span className="muted">{m.unit}</span>
            <span style={css("flex: 1")}></span>
            <span style={{ ...css("font-size: 12px"), color: over ? "#C42626" : "var(--muted)" }}>{tt(vBad ? "" : over ? `超过容器的 ${plain(m.capacity)} ${m.unit}` : `补完 ${num(after, after < 10 ? 2 : 0)} ${m.unit}`)}</span>
          </div>
          <div style={css("font-size: 12px; color: var(--text-2); margin: 12px 0 6px")}>{tt("这一瓶")}</div>
          <Seg value={newBatch ? "new" : "same"} onPick={(x) => setNewBatch(x === "new")} options={[{ id: "same", label: "和原来同一批" }, { id: "new", label: "新的一批" }]} />
          {newBatch ? (
            <div style={css("display: grid; grid-template-columns: 1fr 1fr; gap: 10px; margin-top: 8px")}>
              <TextBox value={batch} onChange={setBatch} label="批号" placeholder="批号（必填）" height={36} />
              <TextBox value={expiry} onChange={setExpiry} label="有效期" type="date" height={36} />
            </div>
          ) : null}
          <ErrLine text={err} />
          {done ? <div style={css("font-size: 12px; color: #087A45; margin-top: 6px")}>{tt(done)}</div> : null}
        </>
      )}
      <span style={css("flex: 1")}></span>
      <div style={css("font-size: 11.5px; color: var(--faint); padding: 10px 0")}>{tt("补料记进用量记录和审计（带当时在跑的运行编号），以后能查到每一次用的是哪一批。")}</div>
      <div style={css("display: flex; gap: 10px; padding-top: 10px; border-top: 1px solid var(--line-soft)")}>
        <button type="button" className="btn line" onClick={() => onDialog("log")}>{tt("看用量记录")}</button>
        <span style={css("flex: 1")}></span>
        {!reading ? (
          <button type="button" className="btn primary" style={css("background: var(--text)")} disabled={busy || !!whyRefill || vBad || over || (newBatch && !batch.trim())}
            title={whyRefill ? tt(whyRefill) : undefined} onClick={() => void submit()}>
            <span className="ms" aria-hidden="true" style={css("font-size: 18px;")}>{whyRefill ? "lock" : "water_drop"}</span>{tt("记下补料")}
          </button>
        ) : null}
      </div>
    </>
  );
}

// ================= 登记 / 改（画板 Helm-MatNew） =================

function EditDialog({ m, onClose, onDone }: { m: MaterialDto | null; onClose: () => void; onDone: (m: MaterialDto) => void }) {
  const me = useMe();
  const devices = useLive((s) => s.devices);
  const tags = useLive((s) => s.tags);
  const [f, setF] = useState<MaterialDto>(() => m ?? {
    id: "", name: "", kind: "solution", conc: null, concUnit: "M", solvent: null, deviceId: null, where: null, container: null,
    amount: 0, capacity: null, unit: "mL", lowAt: null, track: "manual", tag: null, batch: null, preparedBy: me?.displayName ?? null, expiry: null, hazards: [],
  });
  const numStr = (v: number | null) => (v == null ? "" : String(v));
  const [conc, setConc] = useState(numStr(f.conc));
  const [amount, setAmount] = useState(m ? numStr(m.amount) : "");
  const [capacity, setCapacity] = useState(numStr(f.capacity));
  const [lowAt, setLowAt] = useState(numStr(f.lowAt));
  const [err, setErr] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const set = (p: Partial<MaterialDto>) => setF((x) => ({ ...x, ...p }));
  const parse = (s: string) => (s.trim() === "" ? null : Number(s));
  const bad = (s: string, required = false) => (s.trim() === "" ? required : !Number.isFinite(Number(s)) || Number(s) < 0);
  const devTags = useMemo(() => Object.values(tags).filter((t) => t.deviceId === f.deviceId && typeof t.value === "number"), [tags, f.deviceId]);
  const flowTags = devTags.filter((t) => /l\s*\/\s*(min|h|s)$/i.test(t.unit ?? ""));
  const tagChoices = f.track === "flow" ? flowTags : devTags;
  // 改的时候按流量扣的余量由 Runtime 算，这里不改（要改用补料的「现在一共多少」）
  const amountRequired = f.track !== "reading" && !(m && m.track !== "manual" && f.track !== "manual");
  const anyBad = bad(conc) || bad(amount, amountRequired) || bad(capacity) || bad(lowAt) || !f.name.trim() || (f.track !== "manual" && (!f.deviceId || !f.tag)) || (f.track === "flow" && f.unit !== "mL");
  const submit = async () => {
    setBusy(true);
    setErr(null);
    try {
      const x = await api.saveMaterial({ ...f, conc: parse(conc), amount: parse(amount) ?? 0, capacity: parse(capacity), lowAt: parse(lowAt) });
      onDone(x);
    } catch (e) {
      setErr((e as Error).message);
    } finally {
      setBusy(false);
    }
  };
  const audit = `${me?.displayName ?? "你"} · ${m ? "改了" : "登记了"} ${f.name || "…"}${amount ? ` · ${amount} ${f.unit}` : ""}${f.batch ? ` · 批号 ${f.batch}` : ""}`;
  return (
    <Modal label={m ? "改原料" : "登记一种新原料"} width={680} onClose={onClose}>
      <Head icon="science" title={m ? `改「${m.name}」` : "登记一种新原料"} sub={tt("登记以后在原料页、排队页看余量和补料；接在泵上的可以按流量自动扣")} onClose={onClose} />
      <Body>
        <div style={css("display: grid; grid-template-columns: 1fr 1fr; gap: 0 14px")}>
          <div><Label text="名字" first /><TextBox value={f.name} onChange={(v) => set({ name: v })} label="名字" placeholder="比如：C 液 · 碱" autoFocus /></div>
          <div><Label text="编号" first /><div className="muted mono" style={css("height: 38px; display: flex; align-items: center; padding: 0 12px; border-radius: 10px; background: var(--well)")}>{m?.id ?? tt("自动编号")}</div></div>
        </div>
        <Label text="是什么" />
        <Seg value={f.kind} onPick={(k) => set({ kind: k, unit: k === "gas" ? "MPa" : k === "solid" ? "g" : "mL", track: k === "gas" ? "reading" : f.track === "flow" && k !== "solution" && k !== "pure" ? "manual" : f.track, tag: null })}
          options={(Object.keys(KIND_NAMES) as MaterialKind[]).map((k) => ({ id: k, label: KIND_NAMES[k] }))} />
        <div style={css("display: grid; grid-template-columns: 1fr 1fr; gap: 0 14px")}>
          <div>
            <Label text="浓度" note="选填" />
            <div style={css("display: grid; grid-template-columns: 1fr 90px; gap: 8px")}>
              <TextBox value={conc} onChange={setConc} label="浓度" mono bad={bad(conc)} />
              <TextBox value={f.concUnit ?? ""} onChange={(v) => set({ concUnit: v || null })} label="浓度单位" placeholder="M、%" />
            </div>
          </div>
          <div><Label text="溶剂" note="选填" /><TextBox value={f.solvent ?? ""} onChange={(v) => set({ solvent: v || null })} label="溶剂" placeholder="甲醇" /></div>
        </div>
        <Label text="装在哪" note="不接设备就选「不接设备」，比如在试剂柜里" />
        <div style={css("display: grid; grid-template-columns: 1.2fr 1fr 1fr; gap: 8px")}>
          <select value={f.deviceId ?? ""} onChange={(e) => set({ deviceId: e.target.value || null, tag: null, track: e.target.value ? f.track : "manual" })} aria-label={tt("哪台设备")}
            style={css("height: 38px; border-radius: 10px; border: 1px solid var(--edge); background: #fff; padding: 0 8px")}>
            <option value="">{tt("不接设备")}</option>
            {devices.map((d) => <option key={d.id} value={d.id}>{d.name}</option>)}
            {f.deviceId && !devices.some((d) => d.id === f.deviceId) ? <option value={f.deviceId}>{f.deviceId}</option> : null}
          </select>
          <TextBox value={f.where ?? ""} onChange={(v) => set({ where: v || null })} label="哪个口" placeholder={f.deviceId ? "3 口、1–4 路" : "试剂柜"} />
          <TextBox value={f.container ?? ""} onChange={(v) => set({ container: v || null })} label="容器" placeholder="2 L 瓶" />
        </div>
        <Label text="余量怎么算" />
        <Seg value={f.track} onPick={(t) => set({ track: t, tag: null, unit: t === "flow" ? "mL" : f.unit })}
          options={(Object.keys(TRACK_NAMES) as MaterialTrack[]).map((t) => ({ id: t, label: TRACK_NAMES[t] }))} />
        {f.track !== "manual" ? (
          <div style={css("margin-top: 8px")}>
            <select value={f.tag ?? ""} onChange={(e) => set({ tag: e.target.value || null })} aria-label={tt("用哪个读数")} disabled={!f.deviceId}
              style={css("width: 100%; height: 38px; border-radius: 10px; border: 1px solid var(--edge); background: #fff; padding: 0 8px")}>
              <option value="">{tt(!f.deviceId ? "先选装在哪台设备" : f.track === "flow" ? (flowTags.length ? "选这台泵的流量读数" : "这台设备没有流量读数（mL/min 这类）") : "选用哪个读数（天平、压力表）")}</option>
              {tagChoices.map((t) => <option key={t.tag} value={t.tag}>{`${t.displayName || t.name}${t.unit ? ` (${t.unit})` : ""}`}</option>)}
              {f.tag && !tagChoices.some((t) => t.tag === f.tag) ? <option value={f.tag}>{f.tag}</option> : null}
            </select>
            <div className="muted" style={css("font-size: 11.5px; margin-top: 4px")}>
              {tt(f.track === "flow" ? "每秒按这个流量往下扣；读数读不到的那段不扣。余量单位是 mL。" : "余量就是这个读数，不用手填。")}
            </div>
          </div>
        ) : null}
        <div style={css("display: grid; grid-template-columns: 1fr 1fr 1fr; gap: 0 14px")}>
          <div>
            <Label text={f.track === "reading" ? "现在读到" : "现在有多少"} />
            <div style={css("display: grid; grid-template-columns: 1fr 70px; gap: 8px")}>
              {f.track === "reading" || (m && m.track !== "manual" && f.track !== "manual")
                ? <div className="muted" style={css("height: 38px; display: flex; align-items: center; padding: 0 12px; border-radius: 10px; background: var(--well); font-size: 12px")}>{tt(f.track === "reading" ? "用读数" : "Runtime 在扣")}</div>
                : <TextBox value={amount} onChange={setAmount} label="现在有多少" mono bad={bad(amount, true)} />}
              <TextBox value={f.unit} onChange={(v) => set({ unit: v })} label="单位" />
            </div>
          </div>
          <div><Label text="容器装多少" note="选填" /><TextBox value={capacity} onChange={setCapacity} label="容器装多少" mono bad={bad(capacity)} right={<span className="unit">{f.unit}</span>} /></div>
          <div><Label text="低于多少提醒" note="选填" /><TextBox value={lowAt} onChange={setLowAt} label="低于多少提醒" mono bad={bad(lowAt)} right={<span className="unit">{f.unit}</span>} /></div>
        </div>
        <div style={css("display: grid; grid-template-columns: 1fr 1fr 1fr; gap: 0 14px")}>
          <div><Label text="批号" note="选填" /><TextBox value={f.batch ?? ""} onChange={(v) => set({ batch: v || null })} label="批号" placeholder="C-1209" /></div>
          <div><Label text="谁配的" note="选填" /><TextBox value={f.preparedBy ?? ""} onChange={(v) => set({ preparedBy: v || null })} label="谁配的" /></div>
          <div><Label text="有效期" note="选填" /><TextBox value={f.expiry ?? ""} onChange={(v) => set({ expiry: v || null })} label="有效期" type="date" /></div>
        </div>
        <Label text="注意" note="选了会在原料页标出来" />
        <div style={css("display: flex; gap: 8px; flex-wrap: wrap")}>
          {HAZARDS.map((h) => {
            const on = f.hazards.includes(h);
            return (
              <button key={h} type="button" onClick={() => set({ hazards: on ? f.hazards.filter((x) => x !== h) : [...f.hazards, h] })}
                style={css(`height: 30px; padding: 0 12px; border-radius: 8px; font-size: 12.5px; ${on ? "background: var(--text); color: #fff; font-weight: 600" : "box-shadow: inset 0 0 0 1px var(--edge)"}`)}>
                {tt(h)}
              </button>
            );
          })}
        </div>
        <ErrLine text={err} />
      </Body>
      <Note>{tt(`记进审计：${audit}。`)}</Note>
      <Foot>
        <button type="button" className="btn line" onClick={onClose}>{tt("取消")}</button>
        <button type="button" className="btn primary" style={css("background: var(--text)")} disabled={busy || anyBad} onClick={() => void submit()}>
          <span className="ms" aria-hidden="true" style={css("font-size: 18px;")}>{"check"}</span>{tt(m ? "保存" : "登记")}
        </button>
      </Foot>
    </Modal>
  );
}

const LOG_KIND: Record<MaterialLogDto["kind"], string> = { refill: "补料", set: "改余量", used: "运行用掉", create: "登记", delete: "删掉" };

function LogDialog({ m, onClose }: { m: MaterialDto; onClose: () => void }) {
  const [log, setLog] = useState<MaterialLogDto[] | null>(null);
  const [err, setErr] = useState<string | null>(null);
  useEffect(() => { api.materialLog(m.id).then(setLog, (e: Error) => setErr(e.message)); }, [m.id]);
  const n = (v: number | null) => (v == null ? "—" : num(v, Math.abs(v) < 10 ? 2 : 0));
  return (
    <Modal label="用量记录" width={720} onClose={onClose}>
      <Head icon="receipt_long" title={`${m.name} · 用量记录`} sub={tt("补料、改余量、每次运行按泵流量用掉多少；最新的在上面")} onClose={onClose} />
      <Body>
        {!log ? <div className="muted">{err ? tt("读不到：") + err : tt("在读…")}</div> : null}
        {log && !log.length ? <div className="muted">{tt("还没有记录")}</div> : null}
        {log?.length ? (
          <div style={css("max-height: 420px; overflow: auto")}>
            {log.map((e, i) => (
              <div key={i} style={css("display: grid; grid-template-columns: 96px 80px 110px minmax(0,1fr); gap: 10px; padding: 7px 0; border-bottom: 1px solid var(--line-soft); font-size: 12.5px; align-items: baseline")}>
                <span className="mono muted">{whenAt(e.at)}</span>
                <span style={css("font-weight: 600")}>{tt(LOG_KIND[e.kind] ?? e.kind)}</span>
                <span className="mono" style={{ color: (e.amount ?? 0) < 0 ? "#C42626" : (e.amount ?? 0) > 0 ? "#087A45" : undefined }}>
                  {e.amount != null ? `${e.amount > 0 ? "+" : ""}${n(e.amount)} ${m.unit}` : "—"}
                </span>
                <span style={css("min-width: 0; color: var(--text-2)")}>
                  {tt([e.before != null || e.after != null ? `${n(e.before)} → ${n(e.after)}` : null, e.batch ? `批号 ${e.batch}` : null, e.by, e.runId ? `运行 ${e.runId}` : null, e.note].filter(Boolean).join(" · "))}
                </span>
              </div>
            ))}
          </div>
        ) : null}
      </Body>
      <Foot>
        <button type="button" className="btn line" onClick={onClose}>{tt("关上")}</button>
      </Foot>
    </Modal>
  );
}

function DeleteDialog({ m, onClose, onDone }: { m: MaterialDto; onClose: () => void; onDone: () => void }) {
  const [err, setErr] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const go = async () => {
    setBusy(true);
    try {
      await api.deleteMaterial(m.id);
      onDone();
    } catch (e) {
      setErr((e as Error).message);
      setBusy(false);
    }
  };
  return (
    <Modal label="删掉原料" width={520} onClose={onClose}>
      <Head icon="delete" title={`删掉「${m.name}」`} sub={tt(`${m.id}${m.batch ? ` · 批号 ${m.batch}` : ""} · 剩 ${amountText(m)} ${m.unit}`)} onClose={onClose} />
      <Body>
        <div style={css("font-size: 13px")}>{tt("删掉以后不再算它的余量、不再提醒；以前的用量记录还在。")}</div>
        <ErrLine text={err} />
      </Body>
      <Foot>
        <button type="button" className="btn line" onClick={onClose}>{tt("不删")}</button>
        <button type="button" className="btn primary" style={css("background: #C42626")} disabled={busy} onClick={() => void go()}>{tt("删掉")}</button>
      </Foot>
    </Modal>
  );
}

