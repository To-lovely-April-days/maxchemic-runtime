import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { api } from "../api/rest";
import { useLive } from "../api/live";
import type { SampleDto, SampleLocationDto, SampleMoveDto } from "../api/types";
import { clock, duration, whenAt } from "../app/format";
import { Body, Check, ErrLine, Foot, Head, Label, Modal, Note, Seg, TextBox } from "../app/dialog";
import { useControl } from "../app/control";
import { P } from "../app/permissions";
import { css } from "../design/css";
import { t as tt } from "../i18n";
import { FlowTabs } from "./queue/FlowTabs";
import { isPlate, PLATE_SIZES, PlateDialog, PlateView } from "./samples/Plate";

/**
 * 样品和位置（#/samples，资源调度第 5 批，画板 Helm-Samples）。
 * 左边位置（架子 / 挂在设备上 / 存放和送出），中间选中的架子俯视图和上面的样品，右边选中样品的资料和动过几次。
 * 扫码枪当键盘用：先扫样品，再扫位置或格子（或者点一格）就记一次移动。现在没有能自己搬瓶子的设备，只记、不搬；没接标签打印机，打标签灰着。
 */

const MONO = "JetBrains Mono, monospace";

function slotsOf(l: SampleLocationDto): string[] {
  const out: string[] = [];
  for (let r = 0; r < l.rows; r++) for (let c = 1; c <= l.cols; c++) out.push(`${String.fromCharCode(65 + r)}${c}`);
  return out;
}

function groupOf(l: SampleLocationDto): string {
  return l.kind === "rack" ? "架子" : l.deviceId ? "挂在设备上" : "存放和送出";
}

export function Samples() {
  const control = useControl();
  const devices = useLive((s) => s.devices);
  const [locs, setLocs] = useState<SampleLocationDto[] | null>(null);
  const [samples, setSamples] = useState<SampleDto[]>([]);
  const [err, setErr] = useState<string | null>(null);
  const [locSel, setLocSel] = useState<string | null>(null);
  const [sel, setSel] = useState<string | null>(null);
  // 扫码：扫到 / 点了「移到…」的样品，等扫位置或点格子
  const [picked, setPickedState] = useState<SampleDto | null>(null);
  // 扫码枪打字很快：扫位置时用最新扫到的样品（不等页面重画）
  const pickedRef = useRef<SampleDto | null>(null);
  const setPicked = (x: SampleDto | null) => { pickedRef.current = x; setPickedState(x); };
  const [scan, setScan] = useState("");
  const [scanMsg, setScanMsg] = useState<{ text: string; bad?: boolean } | null>(null);
  const [dlg, setDlg] = useState<null | "loc-new" | "loc-edit" | "register" | "move" | "plate">(null);
  const [busy, setBusy] = useState(false);
  const scanRef = useRef<HTMLInputElement>(null);
  const now = Date.now();
  const whyLoc = control.whyFor(P.SampleLocationEdit);
  const whyMove = control.whyFor(P.SampleMove);

  const load = useCallback(() => {
    api.samples().then((x) => { setLocs(x.locations); setSamples(x.samples); setErr(null); }, (e: Error) => setErr(e.message));
  }, []);
  useEffect(() => {
    load();
    const t = setInterval(load, 2000);
    return () => clearInterval(t);
  }, [load]);

  const list = locs ?? [];
  const here = samples.filter((s) => s.state === "here");
  const loc = list.find((l) => l.id === locSel) ?? list[0] ?? null;
  const onLoc = loc ? here.filter((s) => s.locationId === loc.id) : [];
  const sample = samples.find((s) => s.id === sel) ?? null;
  const pickedSample = picked ? samples.find((s) => s.id === picked.id) ?? picked : null;
  const outLocs = list.filter((l) => l.out);
  const outIds = new Set(outLocs.map((l) => l.id));
  const nOut = here.filter((s) => s.locationId != null && outIds.has(s.locationId)).length;
  const locName = (id: string | null, slot: string | null) => {
    const l = list.find((x) => x.id === id);
    return l ? (slot ? `${l.name} · ${slot}` : l.name) : "—";
  };
  const devName = (id: string | null) => (id ? devices.find((d) => d.id === id)?.name ?? id : null);

  const move = async (s: SampleDto, locationId: string, slot: string | null) => {
    setBusy(true);
    try {
      const x = await api.moveSample(s.id, locationId, slot);
      setScanMsg({ text: `${x.id} → ${locName(x.locationId, x.slot)}` });
      setPicked(null);
      setSel(x.id);
      load();
    } catch (e) {
      setScanMsg({ text: (e as Error).message, bad: true });
    } finally {
      setBusy(false);
      scanRef.current?.focus();
    }
  };

  const onScan = async () => {
    const code = scan.trim();
    setScan("");
    if (!code) return;
    try {
      const r = await api.sampleScan(code);
      if (r.kind === "sample" && r.sample) {
        if (r.sample.state === "used") { setPicked(null); setSel(r.sample.id); setScanMsg({ text: `${r.sample.id} 已经用完了` }); return; }
        setPicked(whyMove ? null : r.sample);
        setSel(r.sample.id);
        if (r.sample.locationId) setLocSel(r.sample.locationId);
        setScanMsg(null);
      } else if ((r.kind === "location" || r.kind === "slot") && r.location) {
        setLocSel(r.location.id);
        const p = pickedRef.current;
        if (p && !whyMove) await move(p, r.location.id, r.slot);
        else setScanMsg({ text: `${r.location.name}${r.slot ? " · " + r.slot : ""}：先扫样品，再扫这里` });
      } else {
        setScanMsg({ text: `不认识「${code}」：要登记成新样品，点「登记样品」`, bad: true });
      }
    } catch (e) {
      setScanMsg({ text: (e as Error).message, bad: true });
    }
  };

  const clickSlot = (slot: string) => {
    if (!loc) return;
    const s = onLoc.find((x) => x.slot === slot);
    if (s) { setSel(s.id); return; }
    if (pickedRef.current && !whyMove) void move(pickedRef.current, loc.id, slot);
  };

  const groups = ["架子", "挂在设备上", "存放和送出"].map((g) => ({ g, items: list.filter((l) => groupOf(l) === g) })).filter((x) => x.items.length);

  return (
    <main className="page" style={css("flex: 1 1 auto; min-height: 0; position: relative")}>
      <section className="card" style={css("display: flex; align-items: center; gap: 18px; flex: none; padding: 14px 18px")}>
        <FlowTabs on="samples" />
        <span style={css("width: 1px; height: 30px; background: var(--line)")}></span>
        <div>
          <div className="muted" style={css("font-size: 11px")}>{tt("流程设计 / 样品")}</div>
          <div style={css("font-size: 20px; font-weight: 700")}>{tt("样品和位置")}</div>
        </div>
        <div style={css("display: flex; flex-direction: column; gap: 3px; margin-left: 12px")}>
          <Meta icon="inventory_2" k="放着" v={String(here.length - nOut)} />
          <Meta icon="local_shipping" k="送检" v={String(nOut)} />
        </div>
        <span style={css("flex: 1")}></span>
        <div style={css("width: 470px")}>
          <div style={css("display: flex; justify-content: space-between; font-size: 12px; margin-bottom: 4px")}>
            <span style={css("color: var(--text-2)")}>{tt("扫码")}</span>
            <span style={{ ...css("white-space: nowrap; overflow: hidden; text-overflow: ellipsis; max-width: 380px"), color: scanMsg?.bad ? "var(--red)" : "var(--faint)" }}>
              {tt(scanMsg?.text ?? "先扫样品，再扫位置（或点一格）")}
            </span>
          </div>
          <div style={css("display: flex; align-items: center; gap: 10px; height: 40px; padding: 0 12px; border-radius: 10px; background: #fff; box-shadow: inset 0 0 0 1.5px var(--text)")}>
            <span className="ms" aria-hidden="true" style={css("font-size: 20px")}>barcode_scanner</span>
            {pickedSample ? (
              <>
                <span className="mono" style={css("font-size: 14px; font-weight: 600")}>{pickedSample.id}</span>
                <span style={css("height: 20px; padding: 0 8px; border-radius: 6px; background: var(--track); font-size: 11.5px; color: var(--text-2); display: inline-flex; align-items: center; white-space: nowrap")}>
                  {tt(`${pickedSample.container} · ${locName(pickedSample.locationId, pickedSample.slot)}`)}
                </span>
              </>
            ) : null}
            <input ref={scanRef} value={scan} onChange={(e) => setScan(e.target.value)} title={whyMove ? tt(`只能查：${whyMove}`) : undefined}
              onKeyDown={(e) => { if (e.key === "Enter") void onScan(); if (e.key === "Escape") { setPicked(null); setScanMsg(null); } }}
              aria-label={tt("扫码")} placeholder={tt(pickedSample ? "扫位置的码" : "扫样品的码，或者手打")}
              style={css("flex: 1; min-width: 0; border: 0; outline: none; background: transparent; font-family: var(--mono); font-size: 13px")} />
            {pickedSample ? (
              <>
                <span style={css("font-size: 12px; color: var(--muted); white-space: nowrap")}>{tt("等扫位置")}</span>
                <span className="dot blink" style={css("background: var(--green)")}></span>
                <button type="button" title={tt("不移了")} aria-label={tt("不移了")} onClick={() => { setPicked(null); setScanMsg(null); }}>
                  <span className="ms" aria-hidden="true" style={css("font-size: 18px; color: var(--muted)")}>close</span>
                </button>
              </>
            ) : null}
          </div>
        </div>
        <div className="rnd primary" style={css("margin-left: 6px")}>
          <button type="button" className="round primary" disabled={!!whyMove || !list.length} title={whyMove ? tt(whyMove) : !list.length ? tt("先加一个位置") : undefined}
            aria-label={tt("登记样品")} onClick={() => setDlg("register")}>
            <span className="ms" aria-hidden="true" style={css("font-size: 22px")}>{whyMove ? "lock" : "add"}</span>
          </button>
          <span>{tt("登记样品")}</span>
        </div>
      </section>

      <div className="row" style={css("flex: 1 1 auto; min-height: 0; align-items: stretch")}>
        {/* 左：位置 */}
        <section className="card" style={css("width: 316px; flex: none; display: flex; flex-direction: column; min-height: 0")}>
          <div style={css("display: flex; align-items: baseline; justify-content: space-between")}>
            <h3 style={css("margin: 0")}>{tt("位置")}</h3>
            <span className="muted" style={css("font-size: 12px")}>{tt(`共 ${list.length} 个`)}</span>
          </div>
          <div style={css("flex: 1; min-height: 0; overflow: auto")}>
            {!locs ? <div className="muted" style={css("padding: 16px 2px")}>{err ? tt("读不到样品记录：") + err : tt("在读…")}</div> : null}
            {locs && !list.length ? <div className="muted" style={css("padding: 16px 2px; font-size: 12.5px")}>{tt("还没有位置。先加架子（几行几列）或者单个位置（天平盘、取样口、送检），再登记样品。")}</div> : null}
            {groups.map(({ g, items }) => (
              <div key={g}>
                <div className="muted" style={css("font-size: 11.5px; margin: 12px 0 4px; padding-left: 2px")}>{tt(g)}</div>
                {items.map((l) => {
                  const n = here.filter((s) => s.locationId === l.id);
                  const on = loc?.id === l.id;
                  return (
                    <button key={l.id} type="button" onClick={() => setLocSel(l.id)}
                      style={{ ...css("display: flex; align-items: center; gap: 12px; padding: 9px 10px; border-radius: 10px; width: 100%; text-align: left"), ...(on ? css("background: var(--ind-wash); box-shadow: inset 0 0 0 1.5px var(--ind)") : {}) }}>
                      {l.kind === "rack" ? <MiniRack l={l} taken={new Set(n.map((s) => s.slot ?? ""))} /> : <IconBox icon={l.out ? "local_shipping" : l.deviceId ? "science" : "kitchen"} />}
                      <div style={css("min-width: 0; flex: 1")}>
                        <div style={css("font-weight: 600; font-size: 13px; white-space: nowrap; overflow: hidden; text-overflow: ellipsis")}>{l.name}</div>
                        <div style={css("font-size: 11.5px; color: var(--muted); white-space: nowrap; overflow: hidden; text-overflow: ellipsis")}>
                          {tt([l.code, l.kind === "rack" ? `${l.rows} × ${l.cols}` : devName(l.deviceId) ?? (l.out ? "送出去的" : l.capacity ? `最多 ${l.capacity} 个` : "不分格")].join(" · "))}
                        </div>
                      </div>
                      <span className="mono" style={css("font-size: 12px; color: var(--text-2)")}>
                        {l.kind === "rack" ? `${n.length}/${l.rows * l.cols}` : l.capacity ? `${n.length}/${l.capacity}` : n.length}
                      </span>
                    </button>
                  );
                })}
              </div>
            ))}
          </div>
          <button type="button" className="link" disabled={!!whyLoc} title={whyLoc ? tt(whyLoc) : undefined} onClick={() => setDlg("loc-new")}
            style={css("color: var(--text); font-size: 12.5px; padding: 10px 2px 0; border-top: 1px solid var(--line-soft)")}>
            <span className="ms" aria-hidden="true" style={css("font-size: 15px;")}>{whyLoc ? "lock" : "add"}</span>{tt("加一个位置")}
          </button>
        </section>

        {/* 中：架子俯视 + 上面的样品 */}
        <section className="card" style={css("flex: 1; min-width: 0; display: flex; flex-direction: column; min-height: 0")}>
          {loc ? (
            <>
              <div style={css("display: flex; align-items: center; gap: 12px; padding-bottom: 10px; border-bottom: 1px solid var(--line-soft)")}>
                <div>
                  <div style={css("font-size: 15px; font-weight: 600")}>{loc.name}</div>
                  <div className="muted" style={css("font-size: 12px")}>
                    {tt([loc.code, loc.kind === "rack" ? `${loc.rows} × ${loc.cols}` : loc.capacity ? `最多 ${loc.capacity} 个` : "不分格", devName(loc.deviceId) ? `挂在「${devName(loc.deviceId)}」上` : null, loc.out ? "放在这里算送检了" : null, `放着 ${onLoc.length} 个`].filter(Boolean).join(" · "))}
                  </div>
                </div>
                <span style={css("flex: 1")}></span>
                {loc.kind === "rack" ? <span className="muted" style={css("font-size: 12px")}>{tt(`俯视 · A1 在左上角（圆点）${pickedSample ? " · 点空格放进去" : ""}`)}</span> : null}
                <button type="button" className="link" disabled={!!whyLoc} title={whyLoc ? tt(whyLoc) : undefined} onClick={() => setDlg("loc-edit")} style={css("color: var(--text); font-size: 12.5px")}>
                  <span className="ms" aria-hidden="true" style={css("font-size: 15px;")}>{whyLoc ? "lock" : "edit"}</span>{tt("改这个位置")}
                </button>
              </div>
              {loc.kind === "rack" ? (
                <div style={css("padding: 10px 0 4px; flex: none")}>
                  <RackView l={loc} samples={onLoc} sel={sample?.id ?? null} picking={!!pickedSample && !whyMove} onSlot={clickSlot} />
                </div>
              ) : null}
              <div style={css("display: flex; justify-content: space-between; align-items: baseline; margin: 6px 0")}>
                <span style={css("font-size: 12.5px; font-weight: 600")}>{tt(loc.kind === "rack" ? "这个架子上的" : "放在这里的")}</span>
                <span style={css("font-size: 11.5px; color: var(--faint)")}>{tt(`${onLoc.length} 个 · 放得久的在下面`)}</span>
              </div>
              <SampleTable rows={[...onLoc].sort((a, b) => Date.parse(b.movedAt) - Date.parse(a.movedAt))} sel={sample?.id ?? null} now={now} onPick={setSel} />
            </>
          ) : <div className="muted" style={css("padding: 20px 0")}>{tt(list.length ? "点左边一个位置" : "还没有位置")}</div>}
        </section>

        {/* 右：样品 */}
        <section className="card" style={css("width: 392px; flex: none; display: flex; flex-direction: column; min-height: 0; overflow: auto")}>
          {sample ? (
            <SampleDetail key={sample.id} s={sample} where={locName(sample.locationId, sample.slot)} locName={locName} out={outLocs[0] ?? null} outIds={outIds} whyMove={whyMove} busy={busy}
              onPlate={() => setDlg("plate")}
              onMove={() => { setPicked(sample); setDlg("move"); }}
              onOut={() => outLocs[0] && void move(sample, outLocs[0].id, null)}
              onUsed={async () => {
                setBusy(true);
                try { await api.sampleUsed(sample.id); load(); } catch (e) { setScanMsg({ text: (e as Error).message, bad: true }); } finally { setBusy(false); }
              }} />
          ) : <div className="muted" style={css("padding: 20px 0; font-size: 12.5px")}>{tt("扫一个样品的码，或者点中间的一格、一行")}</div>}
        </section>
      </div>

      {dlg === "loc-new" || (dlg === "loc-edit" && loc) ? (
        <LocationDialog l={dlg === "loc-edit" ? loc : null} devices={devices.map((d) => ({ id: d.id, name: d.name }))} onClose={() => setDlg(null)}
          onDone={(x) => { setDlg(null); if (x) setLocSel(x.id); load(); }} />
      ) : null}
      {dlg === "register" ? (
        <RegisterDialog locs={list} defLoc={loc} samples={here} code={scanMsg?.bad && scanMsg.text.startsWith("不认识「") ? scanMsg.text.slice(4, scanMsg.text.indexOf("」")) : ""}
          onClose={() => setDlg(null)} onDone={(x) => { setDlg(null); setSel(x.id); setScanMsg({ text: `登记了 ${x.id}` }); if (x.locationId) setLocSel(x.locationId); load(); }} />
      ) : null}
      {dlg === "plate" && sample && isPlate(sample) ? (
        <PlateDialog s={sample} samples={here} why={whyMove} onClose={() => setDlg(null)} onSaved={(x) => { setSamples((old) => old.map((o) => (o.id === x.id ? x : o))); load(); }} />
      ) : null}
      {dlg === "move" && pickedSample ? (
        <MoveDialog s={pickedSample} locs={list} samples={here} onClose={() => { setDlg(null); setPicked(null); }}
          onPick={(l, slot) => { setDlg(null); void move(pickedSample, l, slot); }} />
      ) : null}
    </main>
  );
}

function Meta({ icon, k, v }: { icon: string; k: string; v: string }) {
  return (
    <div style={css("display: flex; align-items: center; gap: 8px; font-size: 12.5px")}>
      <span className="ms" aria-hidden="true" style={css("font-size: 16px; color: var(--slate)")}>{icon}</span>
      <span className="muted">{tt(k)}</span><span className="mono" style={css("font-weight: 600")}>{v}</span>
    </div>
  );
}

function IconBox({ icon }: { icon: string }) {
  return (
    <span style={css("width: 46px; height: 31px; border-radius: 6px; background: var(--well); box-shadow: inset 0 0 0 1px var(--line); display: flex; align-items: center; justify-content: center; flex: none")}>
      <span className="ms line" aria-hidden="true" style={css("font-size: 18px; color: var(--slate)")}>{icon}</span>
    </span>
  );
}

/** 左边列表里的架子缩略图：有样品的格子实心。 */
function MiniRack({ l, taken }: { l: SampleLocationDto; taken: Set<string> }) {
  const W = 46, H = 31;
  const dx = (W - 6) / Math.max(1, l.cols), dy = (H - 6) / Math.max(1, l.rows);
  const r = Math.max(0.8, Math.min(dx, dy) * 0.32);
  return (
    <svg width={W} height={H} viewBox={`0 0 ${W} ${H}`} aria-hidden="true" style={css("flex: none")}>
      <rect x="0.75" y="0.75" width={W - 1.5} height={H - 1.5} rx="4" fill="#F7F8FA" stroke="#B7BCC6" strokeWidth="1.2" />
      {slotsOf(l).map((s, i) => {
        const row = Math.floor(i / l.cols), col = i % l.cols;
        return <circle key={s} cx={3 + dx * (col + 0.5)} cy={3 + dy * (row + 0.5)} r={r} fill={taken.has(s) ? "#6B7280" : "#fff"} stroke="#B7BCC6" strokeWidth="0.8" />;
      })}
    </svg>
  );
}

/** 架子俯视：平面线稿，一格一个圆；有样品的画出瓶盖和隔垫，下面写码的后 3 位；选中的用主色圈出来。 */
function RackView({ l, samples, sel, picking, onSlot }: { l: SampleLocationDto; samples: SampleDto[]; sel: string | null; picking: boolean; onSlot: (slot: string) => void }) {
  const [w, setW] = useState(760);
  const ref = useCallback((el: HTMLDivElement | null) => {
    if (!el) return;
    const ro = new ResizeObserver(() => setW(Math.max(320, el.clientWidth)));
    ro.observe(el);
    setW(Math.max(320, el.clientWidth));
  }, []);
  const pad = 60;
  const cell = Math.max(26, Math.min(100, (Math.min(w, 900) - pad * 2) / l.cols, 340 / l.rows));
  const R = cell * 0.36;
  const W = cell * l.cols + pad * 2, H = cell * l.rows + 64;
  const by = useMemo(() => new Map(samples.map((s) => [s.slot ?? "", s])), [samples]);
  return (
    <div ref={ref} style={css("width: 100%")}>
      <svg width={W} height={H} viewBox={`0 0 ${W} ${H}`} role="img" aria-label={l.name} style={css("display: block; margin: 0 auto")}>
        <rect x={pad - 20} y="24" width={W - (pad - 20) * 2} height={H - 30} rx="16" fill="#F7F8FA" stroke="#9AA1AC" strokeWidth="1.5" />
        <rect x={pad - 8} y="36" width={W - (pad - 8) * 2} height={H - 54} rx="10" fill="none" stroke="#DADDE3" />
        <circle cx={pad + 2} cy="46" r="3" fill="#9AA1AC" />
        {Array.from({ length: l.cols }, (_, c) => (
          <text key={c} x={pad + cell * (c + 0.5)} y="16" textAnchor="middle" fontFamily={MONO} fontSize="12" fill="#6B7280">{c + 1}</text>
        ))}
        {Array.from({ length: l.rows }, (_, r) => {
          const L = String.fromCharCode(65 + r);
          const cy = 40 + cell * (r + 0.5);
          return (
            <g key={r}>
              <text x={pad - 34} y={cy + 4} textAnchor="middle" fontFamily={MONO} fontSize="12" fontWeight="600" fill="#6B7280">{L}</text>
              {Array.from({ length: l.cols }, (_, c) => {
                const k = `${L}${c + 1}`;
                const s = by.get(k);
                const cx = pad + cell * (c + 0.5);
                const on = !!s && s.id === sel;
                return (
                  <g key={k} onClick={() => onSlot(k)} style={{ cursor: s || picking ? "pointer" : "default" }}>
                    <title>{s ? `${k} · ${s.id} · ${s.content}` : picking ? `${k} · 点一下放进去` : `${k} · 空`}</title>
                    <circle cx={cx} cy={cy} r={R} fill={!s && picking ? "var(--ind-wash)" : "#fff"} stroke={on ? "var(--ind)" : "#C9CDD5"} strokeWidth={on ? 2.5 : 1.2} />
                    {s ? (
                      <>
                        <circle cx={cx} cy={cy} r={R * 0.63} fill="#E2E4E9" stroke="#6B7280" strokeWidth="1.2" />
                        <circle cx={cx} cy={cy} r={R * 0.26} fill="#fff" stroke="#9AA1AC" />
                        <text x={cx} y={cy + R + 13} textAnchor="middle" fontFamily={MONO} fontSize="11" fontWeight={on ? 700 : 400} fill={on ? "var(--ind)" : "#3F4450"}>{s.id.slice(-3)}</text>
                      </>
                    ) : cell >= 40 ? <text x={cx} y={cy + 4} textAnchor="middle" fontFamily={MONO} fontSize="10.5" fill="#B7BCC6">{k}</text> : null}
                  </g>
                );
              })}
            </g>
          );
        })}
      </svg>
    </div>
  );
}

function SampleTable({ rows, sel, now, onPick }: { rows: SampleDto[]; sel: string | null; now: number; onPick: (id: string) => void }) {
  const cols = "56px 132px minmax(0,1fr) minmax(0,1.2fr) 96px";
  return (
    <>
      <div style={{ ...css("display: grid; gap: 12px; padding: 0 10px 6px; font-size: 11.5px; color: var(--muted); border-bottom: 1px solid var(--line)"), gridTemplateColumns: cols }}>
        <span>{tt("位")}</span><span>{tt("码")}</span><span>{tt("里面是")}</span><span>{tt("从哪来")}</span><span>{tt("放了")}</span>
      </div>
      <div style={css("flex: 1; min-height: 0; overflow: auto")}>
        {!rows.length ? <div className="muted" style={css("padding: 14px 10px; font-size: 12.5px")}>{tt("这里没放样品")}</div> : null}
        {rows.map((s) => {
          const on = s.id === sel;
          return (
            <button key={s.id} type="button" onClick={() => onPick(s.id)}
              style={{ ...css("display: grid; gap: 12px; align-items: center; padding: 7px 10px; border-radius: 8px; font-size: 12.5px; width: 100%; text-align: left"), gridTemplateColumns: cols, ...(on ? css("background: var(--ind-wash)") : css("border-bottom: 1px solid var(--line-soft)")) }}>
              <span className="mono" style={css("font-weight: 600")}>{s.slot ?? "—"}</span>
              <span className="mono" style={on ? css("font-weight: 700; color: var(--ind)") : undefined}>{s.id}</span>
              <span style={css("white-space: nowrap; overflow: hidden; text-overflow: ellipsis")}>{s.content}</span>
              <span style={css("white-space: nowrap; overflow: hidden; text-overflow: ellipsis; color: var(--muted)")}>
                {tt(s.flowName ? `${s.flowName} · ${s.stepName ?? ""}${s.simulation ? " · 模拟" : ""}` : `${s.createdBy}登记`)}
              </span>
              <span className="mono" style={css("color: var(--text-2)")}>{duration(now - Date.parse(s.movedAt))}</span>
            </button>
          );
        })}
      </div>
    </>
  );
}

function Field({ k, v, hint, mono }: { k: string; v: React.ReactNode; hint?: string; mono?: boolean }) {
  return (
    <div style={css("margin-top: 10px")}>
      <div style={css("display: flex; justify-content: space-between; font-size: 12px; margin-bottom: 4px")}>
        <span style={css("color: var(--text-2)")}>{tt(k)}</span><span style={css("color: var(--faint)")}>{hint ? tt(hint) : ""}</span>
      </div>
      <div className={mono ? "mono" : undefined} style={css("display: flex; align-items: center; min-height: 36px; padding: 6px 12px; border-radius: 10px; background: var(--well); font-size: 13px; font-weight: 500")}>{v}</div>
    </div>
  );
}

const WHAT: Record<SampleMoveDto["what"], string> = { create: "新建", move: "放到", used: "用完了", edit: "改了", well: "记孔" };

function SampleDetail({ s, where, locName, out, outIds, whyMove, busy, onMove, onOut, onUsed, onPlate }: {
  s: SampleDto; where: string; locName: (id: string | null, slot: string | null) => string; out: SampleLocationDto | null; outIds: Set<string>; whyMove: string | null; busy: boolean;
  onMove: () => void; onOut: () => void; onUsed: () => void; onPlate: () => void;
}) {
  const [log, setLog] = useState<SampleMoveDto[] | null>(null);
  useEffect(() => {
    let live = true;
    const read = () => api.sampleLog(s.id).then((x) => { if (live) setLog(x); }, () => {});
    read();
    const t = setInterval(read, 3000);
    return () => { live = false; clearInterval(t); };
  }, [s.id, s.movedAt]);
  const used = s.state === "used";
  const isOut = !used && s.locationId != null && outIds.has(s.locationId);
  const look = used ? { t: "用完了", bg: "var(--track)", c: "var(--muted)" } : isOut ? { t: "送检了", bg: "#FFF6E5", c: "var(--amber-deep)" } : { t: "放着", bg: "#E7F4EC", c: "var(--green)" };
  const lock = (icon: string) => (whyMove ? "lock" : icon);
  return (
    <>
      <div style={css("display: flex; align-items: center; gap: 12px; padding-bottom: 12px; border-bottom: 1px solid var(--line-soft)")}>
        <svg width="34" height="44" viewBox="0 0 34 44" aria-hidden="true" style={css("flex: none")}>
          <rect x="9" y="2" width="16" height="7" rx="2" fill="#E2E4E9" stroke="#6B7280" strokeWidth="1.2" />
          <path d="M10 9 h14 v28 a7 5 0 0 1 -14 0 z" fill="#fff" stroke="#6B7280" strokeWidth="1.2" />
          {!used ? <path d="M10.6 22 h12.8 v15 a6.4 4.4 0 0 1 -12.8 0 z" fill="var(--ind-soft)" /> : null}
        </svg>
        <div style={css("min-width: 0; flex: 1")}>
          <div className="muted" style={css("font-size: 11.5px")}>{tt(`样品 · ${s.container}`)}</div>
          <div className="mono" style={css("font-size: 18px; font-weight: 700; word-break: break-all")}>{s.id}</div>
        </div>
        <span style={{ ...css("height: 24px; padding: 0 9px; border-radius: 6px; font-size: 11px; font-weight: 700; display: inline-flex; align-items: center; letter-spacing: 0.04em; flex: none"), background: look.bg, color: look.c }}>{tt(look.t)}</span>
      </div>
      <Field k="里面是" v={s.content} />
      <Field k="从哪来" v={s.flowName ? `${s.flowName} · ${s.stepName ?? ""}${s.simulation ? " · 模拟运行" : ""}` : `${s.createdBy}登记 · ${whenAt(s.createdAt)}`} />
      {s.runId ? <Field k="运行" v={s.runId} mono /> : null}
      <Field k="现在在" v={used ? "—" : where} hint={used ? "用完了不占位置" : undefined} />
      {s.note ? <Field k="备注" v={s.note} /> : null}
      {isPlate(s) ? (
        <>
          <div style={css("display: flex; justify-content: space-between; align-items: baseline; margin: 16px 0 6px")}>
            <span style={css("font-size: 12.5px; font-weight: 600")}>{tt("孔")}</span>
            <span style={css("font-size: 11.5px; color: var(--faint)")}>{tt(`${s.plateRows} × ${s.plateCols} · ${Object.keys(s.wells ?? {}).length} / ${s.plateRows * s.plateCols} 个有东西`)}</span>
          </div>
          <button type="button" onClick={onPlate} aria-label={tt("看 / 记孔")} title={tt("看 / 记孔")} style={css("display: block; width: 100%; padding: 6px 0; border-radius: 10px; box-shadow: inset 0 0 0 1px var(--line)")}>
            <PlateView s={s} width={340} />
          </button>
          <button type="button" className="link" onClick={onPlate} style={css("color: var(--text); font-size: 12.5px; margin-top: 6px; align-self: flex-start")}>
            <span className="ms" aria-hidden="true" style={css("font-size: 15px;")}>{"grid_on"}</span>{tt(used || whyMove ? "看孔" : "看 / 记孔")}
          </button>
        </>
      ) : null}
      <div style={css("display: flex; justify-content: space-between; align-items: baseline; margin: 16px 0 0")}>
        <span style={css("font-size: 12.5px; font-weight: 600")}>{tt("动过几次")}</span>
        <span style={css("font-size: 11.5px; color: var(--faint)")}>{tt("只加不改")}</span>
      </div>
      {!log ? <div className="muted" style={css("font-size: 12px; padding: 8px 0")}>{tt("在读…")}</div> : null}
      {(log ?? []).map((e, i) => (
        <div key={i} style={css("display: flex; align-items: center; gap: 12px; padding: 8px 10px; border-radius: 10px; box-shadow: inset 0 0 0 1px var(--line); margin-top: 6px")}>
          <span className="mono" style={{ ...css("width: 26px; height: 26px; border-radius: 50%; font-size: 11.5px; font-weight: 700; display: flex; align-items: center; justify-content: center; flex: none"), ...(i === 0 ? css("background: var(--ind); color: #fff") : css("background: #fff; box-shadow: inset 0 0 0 1.5px var(--edge); color: var(--text-2)")) }}>
            {String(log!.length - i).padStart(2, "0")}
          </span>
          <div style={css("min-width: 0")}>
            <div style={css("font-size: 12.5px; font-weight: 600")}>{tt(e.what === "create" ? `新建 · 在 ${locName(e.toLocationId, e.toSlot)}` : e.what === "move" ? `放到 ${locName(e.toLocationId, e.toSlot)}` : e.what === "well" ? `孔 · ${e.note ?? ""}` : WHAT[e.what])}</div>
            <div className="muted" style={css("font-size: 11.5px")}>{tt([clock(e.at), e.by, e.what === "well" ? null : e.note].filter(Boolean).join(" · "))}</div>
          </div>
        </div>
      ))}
      <span style={css("flex: 1")}></span>
      <div style={css("display: flex; justify-content: space-around; padding-top: 14px; border-top: 1px solid var(--line-soft); margin-top: 12px")}>
        <div className="rnd" style={css("opacity: 0.45")} title={tt("没接标签打印机：码可以复制，拿别的软件打")}>
          <button type="button" className="round line" disabled aria-label={tt("打标签")}><span className="ms" aria-hidden="true" style={css("font-size: 20px")}>print</span></button>
          <span>{tt("打标签")}</span>
        </div>
        <div className="rnd">
          <button type="button" className="round line" disabled={used || busy || !!whyMove} title={whyMove ? tt(whyMove) : undefined} aria-label={tt("用完了")} onClick={onUsed}>
            <span className="ms" aria-hidden="true" style={css("font-size: 20px")}>{lock("check_circle")}</span>
          </button>
          <span>{tt("用完了")}</span>
        </div>
        <div className="rnd">
          <button type="button" className="round line" disabled={used || busy || !out || isOut || !!whyMove} title={whyMove ? tt(whyMove) : !out ? tt("还没有「送出去的」位置：加位置时勾上") : undefined}
            aria-label={tt("送检")} onClick={onOut}>
            <span className="ms" aria-hidden="true" style={css("font-size: 20px")}>{lock("local_shipping")}</span>
          </button>
          <span>{tt("送检")}</span>
        </div>
        <div className="rnd primary">
          <button type="button" className="round primary" disabled={used || busy || !!whyMove} title={whyMove ? tt(whyMove) : undefined} aria-label={tt("移到…")} onClick={onMove}>
            <span className="ms" aria-hidden="true" style={css("font-size: 20px")}>{lock("move_down")}</span>
          </button>
          <span>{tt("移到…")}</span>
        </div>
      </div>
      <div style={css("font-size: 11px; color: var(--faint); text-align: center; margin-top: 8px")}>{tt("打标签：没接标签打印机，码可以复制")}</div>
    </>
  );
}

// ---------------- 对话框 ----------------

function LocationDialog({ l, devices, onClose, onDone }: { l: SampleLocationDto | null; devices: { id: string; name: string }[]; onClose: () => void; onDone: (x: SampleLocationDto | null) => void }) {
  const [name, setName] = useState(l?.name ?? "");
  const [code, setCode] = useState(l?.code ?? "");
  const [kind, setKind] = useState<"rack" | "spot">(l?.kind ?? "rack");
  const [rows, setRows] = useState(String(l?.rows || 4));
  const [cols, setCols] = useState(String(l?.cols || 6));
  const [cap, setCap] = useState(l?.capacity != null ? String(l.capacity) : "");
  const [dev, setDev] = useState(l?.deviceId ?? "");
  const [out, setOut] = useState(l?.out ?? false);
  const [note, setNote] = useState(l?.note ?? "");
  const [err, setErr] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const save = async () => {
    setBusy(true);
    setErr(null);
    try {
      const x = await api.saveSampleLocation({
        id: l?.id ?? "", code: code.trim(), name: name.trim(), kind, rows: kind === "rack" ? Number(rows) : 0, cols: kind === "rack" ? Number(cols) : 0,
        capacity: kind === "spot" && cap.trim() ? Number(cap) : null, deviceId: dev || null, out, note: note.trim() || null,
      });
      onDone(x);
    } catch (e) { setErr((e as Error).message); } finally { setBusy(false); }
  };
  const del = async () => {
    if (!l) return;
    setBusy(true);
    setErr(null);
    try { await api.deleteSampleLocation(l.id); onDone(null); } catch (e) { setErr((e as Error).message); } finally { setBusy(false); }
  };
  return (
    <Modal label={tt(l ? "改位置" : "加一个位置")} onClose={onClose} width={560}>
      <Head icon="grid_view" title={tt(l ? `改「${l.name}」` : "加一个位置")} sub={tt("放样品的地方：架子按格子放，一格一个；单个位置是天平盘、取样口、冰箱一层、送检")} onClose={onClose} />
      <Body>
        <Label text="名字" first />
        <TextBox value={name} onChange={setName} placeholder={tt("样品架 A、1 号釜取样口")} label={tt("名字")} autoFocus />
        <Label text="码" note="贴在架子上，扫得到；不写用编号" />
        <TextBox value={code} onChange={setCode} placeholder="L-A" label={tt("码")} mono />
        <Label text="是什么" />
        <Seg value={kind} options={[{ id: "rack", label: tt("架子（几行几列）") }, { id: "spot", label: tt("单个位置") }]} onPick={setKind} />
        {kind === "rack" ? (
          <div style={css("display: flex; gap: 10px; align-items: center; margin-top: 10px; font-size: 12.5px")}>
            <TextBox value={rows} onChange={setRows} label={tt("几行")} mono /><span className="muted">{tt("行（A–Z）×")}</span>
            <TextBox value={cols} onChange={setCols} label={tt("几列")} mono /><span className="muted">{tt("列")}</span>
          </div>
        ) : (
          <>
            <Label text="最多放几个" note="不限就空着" />
            <TextBox value={cap} onChange={setCap} placeholder={tt("不限")} label={tt("最多放几个")} mono />
          </>
        )}
        <Label text="挂在哪台设备上" note="取样口挂在反应釜上；可以不挂" />
        <select value={dev} onChange={(e) => setDev(e.target.value)} aria-label={tt("挂在哪台设备上")}
          style={css("width: 100%; height: 38px; border-radius: 10px; border: 0; box-shadow: inset 0 0 0 1px var(--edge); padding: 0 10px; background: #fff")}>
          <option value="">{tt("不挂")}</option>
          {devices.map((d) => <option key={d.id} value={d.id}>{d.name}</option>)}
        </select>
        <div style={css("margin-top: 12px")}><Check on={out} onChange={setOut}>{tt("送出去的（送检）：放在这里的样品算送检了")}</Check></div>
        <Label text="备注" />
        <TextBox value={note} onChange={setNote} label={tt("备注")} />
        <ErrLine text={err} />
      </Body>
      <Foot left={l ? <button type="button" className="btn line" disabled={busy} onClick={del} style={css("color: var(--red)")}>{tt("删掉这个位置")}</button> : undefined}>
        <button type="button" className="btn line" onClick={onClose}>{tt("不改了")}</button>
        <button type="button" className="btn primary" disabled={busy || !name.trim()} onClick={save}>{tt(l ? "存下" : "加上")}</button>
      </Foot>
    </Modal>
  );
}

function SlotPicker({ locs, samples, locId, slot, onLoc, onSlot, self }: {
  locs: SampleLocationDto[]; samples: SampleDto[]; locId: string; slot: string; onLoc: (id: string) => void; onSlot: (s: string) => void; self?: string;
}) {
  const l = locs.find((x) => x.id === locId) ?? null;
  const taken = new Set(samples.filter((s) => s.locationId === locId && s.id !== self).map((s) => s.slot ?? ""));
  return (
    <>
      <select value={locId} onChange={(e) => { onLoc(e.target.value); onSlot(""); }} aria-label={tt("放到哪")}
        style={css("width: 100%; height: 38px; border-radius: 10px; border: 0; box-shadow: inset 0 0 0 1px var(--edge); padding: 0 10px; background: #fff")}>
        {locs.map((x) => <option key={x.id} value={x.id}>{`${x.name} · ${x.code}`}</option>)}
      </select>
      {l?.kind === "rack" ? (
        <div style={{ ...css("display: grid; gap: 4px; margin-top: 8px"), gridTemplateColumns: `repeat(${l.cols}, minmax(0, 36px))` }}>
          {slotsOf(l).map((k) => {
            const busy = taken.has(k);
            const on = slot === k;
            return (
              <button key={k} type="button" disabled={busy} onClick={() => onSlot(on ? "" : k)} title={busy ? tt(`${k} 放着样品`) : k}
                style={{ ...css("height: 28px; border-radius: 6px; font-family: var(--mono); font-size: 11px"), ...(on ? css("background: var(--ind); color: #fff") : busy ? css("background: var(--track); color: var(--faint)") : css("background: #fff; box-shadow: inset 0 0 0 1px var(--edge)")) }}>{k}</button>
            );
          })}
        </div>
      ) : null}
      {l?.kind === "rack" ? <Note>{tt(slot ? `放在 ${slot}` : "不选格子放第一个空格")}</Note> : null}
    </>
  );
}

function RegisterDialog({ locs, defLoc, samples, code: code0, onClose, onDone }: {
  locs: SampleLocationDto[]; defLoc: SampleLocationDto | null; samples: SampleDto[]; code: string; onClose: () => void; onDone: (x: SampleDto) => void;
}) {
  const [code, setCode] = useState(code0);
  const [container, setContainer] = useState("2 mL 样品瓶");
  const [plate, setPlate] = useState("");   // 孔板的大小（PLATE_SIZES 的 id）；空 = 不是孔板
  const [content, setContent] = useState("");
  const [locId, setLocId] = useState(defLoc?.id ?? locs[0]?.id ?? "");
  const [slot, setSlot] = useState("");
  const [note, setNote] = useState("");
  const [err, setErr] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const save = async () => {
    setBusy(true);
    setErr(null);
    try {
      const size = PLATE_SIZES.find((x) => x.id === plate);
      onDone(await api.registerSample({ code: code.trim() || null, container: container.trim(), content: content.trim(), locationId: locId || null, slot: slot || null, note: note.trim() || null,
        plateRows: size?.rows ?? 0, plateCols: size?.cols ?? 0 }));
    } catch (e) { setErr((e as Error).message); } finally { setBusy(false); }
  };
  return (
    <Modal label={tt("登记样品")} onClose={onClose} width={560}>
      <Head icon="science" title={tt("登记样品")} sub={tt("流程「样品」步骤新建的不用登记；这里登记人拿来的瓶、管、板")} onClose={onClose} />
      <Body>
        <Label text="码" note="扫已经贴好的；空着由 Runtime 给一个 S-月日-序号" first />
        <TextBox value={code} onChange={setCode} placeholder="S-1211-001" label={tt("码")} mono autoFocus />
        <Label text="是什么" note={plate ? "孔板登记以后在右边「看 / 记孔」里一个孔一个孔记" : undefined} />
        <Seg value={plate} options={[{ id: "", label: "瓶、管" }, ...PLATE_SIZES.map((x) => ({ id: x.id, label: `${x.label}板` }))]}
          onPick={(v) => { setPlate(v); setContainer(v ? `${PLATE_SIZES.find((x) => x.id === v)!.label}板` : "2 mL 样品瓶"); }} />
        <div style={css("display: grid; grid-template-columns: 1fr 1.4fr; gap: 10px")}>
          <div><Label text="容器" /><TextBox value={container} onChange={setContainer} label={tt("容器")} /></div>
          <div><Label text="里面是什么" /><TextBox value={content} onChange={setContent} placeholder={tt("标准品 0.5 M、反应液 · 取样 2 h")} label={tt("里面是什么")} /></div>
        </div>
        <Label text="放到哪" />
        <SlotPicker locs={locs} samples={samples} locId={locId} slot={slot} onLoc={setLocId} onSlot={setSlot} />
        <Label text="备注" />
        <TextBox value={note} onChange={setNote} label={tt("备注")} />
        <ErrLine text={err} />
      </Body>
      <Foot>
        <button type="button" className="btn line" onClick={onClose}>{tt("不登记了")}</button>
        <button type="button" className="btn primary" disabled={busy || !container.trim() || !content.trim()} onClick={save}>{tt("登记")}</button>
      </Foot>
    </Modal>
  );
}

function MoveDialog({ s, locs, samples, onClose, onPick }: { s: SampleDto; locs: SampleLocationDto[]; samples: SampleDto[]; onClose: () => void; onPick: (loc: string, slot: string | null) => void }) {
  const [locId, setLocId] = useState(locs.find((l) => l.id !== s.locationId)?.id ?? locs[0]?.id ?? "");
  const [slot, setSlot] = useState("");
  return (
    <Modal label={tt("移样品")} onClose={onClose} width={520}>
      <Head icon="move_down" title={tt(`把 ${s.id} 移到…`)} sub={tt("也可以关掉这个框，直接扫位置的码或者点架子上的空格")} onClose={onClose} />
      <Body>
        <Label text="放到哪" first />
        <SlotPicker locs={locs} samples={samples} locId={locId} slot={slot} onLoc={setLocId} onSlot={setSlot} self={s.id} />
      </Body>
      <Foot>
        <button type="button" className="btn line" onClick={onClose}>{tt("不移了")}</button>
        <button type="button" className="btn primary" disabled={!locId} onClick={() => onPick(locId, slot || null)}>{tt("移过去")}</button>
      </Foot>
    </Modal>
  );
}
