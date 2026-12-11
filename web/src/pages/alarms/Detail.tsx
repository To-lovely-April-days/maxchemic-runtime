import { useEffect, useMemo, useState, type ReactNode } from "react";
import { css } from "../../design/css";
import { t as tt } from "../../i18n";
import { api } from "../../api/rest";
import type { AlarmDto, TagDto, TagPointDto } from "../../api/types";
import { clock, num, tagLook } from "../../app/format";
import { go } from "../../app/router";
import { Lock, useControl } from "../../app/control";
import { P } from "../../app/permissions";
import { PRIO, beyond, direction, dur, isUnacked, numVal, stateText } from "./model";

function Row({ k, children }: { k: string; children: ReactNode }) {
  return (
    <div style={css("display: flex; align-items: baseline; gap: 10px; padding: 7px 0; border-bottom: 1px solid var(--line-soft); font-size: 12.5px")}>
      <span style={css("color: var(--muted); white-space: nowrap")}>{tt(k)}</span>
      <span style={css("flex: 1")}></span>
      <span style={css("color: var(--text); font-weight: 500; text-align: right")}>{children}</span>
    </div>
  );
}

const SHELVE_CHOICES = [
  { label: "30 min", minutes: 30 },
  { label: "1 h", minutes: 60 },
  { label: "4 h", minutes: 240 },
  { label: "8 h", minutes: 480 },
];

export function Detail({ a, tag, lost, now, busy, error, shelveOpen, setShelveOpen, onAck, onShelve, onUnshelve, onSilence }: {
  a: AlarmDto; tag: TagDto | undefined; lost: boolean; now: number; busy: boolean; error: string | null;
  shelveOpen: boolean; setShelveOpen: (v: boolean) => void;
  onAck: () => void; onShelve: (reason: string, minutes: number) => void; onUnshelve: () => void; onSilence: () => void;
}) {
  const p = PRIO[a.priority];
  const live = a.state !== "Ended";
  const ctl = useControl();
  const whyOp = ctl.why(undefined, P.AlarmAck); // 确认：操作员以上 + 控制权
  const whyShelve = ctl.whyFor(P.AlarmShelve); // 屏蔽、提前恢复：工艺员以上 + 控制权
  const unacked = isUnacked(a);
  const dir = direction(a);
  const look = tagLook(tag, lost);
  const v = numVal(tag);
  const over = beyond(a, v) && look.color === "var(--text)";
  const bigColor = a.source === "TagLimit" && live ? (over ? (a.priority === "Info" ? "var(--text)" : p.color) : look.color) : "var(--text-2)";
  const since = a.state === "ActiveUnacked" || a.state === "ActiveAcked"
    ? `已 ${dur(now - new Date(a.raisedAt).getTime())}`
    : a.returnedAt ? `${clock(a.returnedAt)} 恢复` : a.endedAt ? `${clock(a.endedAt)} 结束` : "";
  const limitText = a.limit !== null ? `${dir === "Low" ? "下限" : "上限"} ${num(a.limit)}` : null;

  return (
    <section className="card" style={css("width: 420px; flex: none; display: flex; flex-direction: column; min-height: 0; overflow: auto")}>
      <div style={{ ...css("display: flex; align-items: center; gap: 8px; font-size: 12.5px; font-weight: 600"), color: p.color }}>
        <span className={a.state === "ActiveUnacked" && !a.shelved ? "blink" : ""} style={{ ...css("width: 8px; height: 8px; border-radius: 50%; display: inline-block; flex: none"), background: p.color }}></span>
        {`${tt(p.text)} · ${tt(stateText(a))}`}
      </div>
      <div style={css("font-size: 18px; font-weight: 600; margin-top: 4px")}>{a.title}</div>
      {a.deviceName ? <div className="muted" style={css("font-size: 12px")}>{a.deviceName}</div> : null}

      {a.source === "TagLimit" ? (
        <>
          <div style={css("display: flex; align-items: baseline; gap: 8px; margin: 6px 0 2px")}>
            <span title={live ? look.note ?? undefined : tt("报警时的值")} style={{ ...css("font-family: Poppins, 'Noto Sans SC', sans-serif; font-variant-numeric: tabular-nums; letter-spacing: -0.02em; font-size: 34px; font-weight: 500"), color: bigColor }}>
              {live ? look.text : num(a.value)}
            </span>
            <span style={{ color: bigColor }}>{a.unit ?? ""}</span>
            <span className="muted" style={css("font-size: 12.5px")}>
              {[live ? null : tt("报警时"), limitText, since].filter(Boolean).join(" · ")}
              {live && look.note ? ` · ${look.note}` : ""}
            </span>
          </div>
          {live && a.tag ? <Curve a={a} tag={a.tag} live={tag} now={now} /> : null}
        </>
      ) : null}

      <div style={css("margin-top: 6px")}>
        {a.source === "Communication" ? (
          <>
            <Row k="设备">{a.deviceName ?? "—"}</Row>
            <Row k="最后的错误">{a.context ?? "—"}</Row>
            <Row k="规则">{a.rule}</Row>
          </>
        ) : (
          <>
            <Row k="规则">{a.rule}</Row>
            <Row k={a.source === "Flow" || a.source === "System" ? "出了什么错" : "当时在做"}>{a.context ?? "—"}</Row>
          </>
        )}
        <Row k="今天第几次">{`第 ${a.timesToday} 次`}</Row>
        <Row k="确认">{a.ackedAt ? `${a.ackedBy ?? tt("没署名")} ${clock(a.ackedAt)}` : <span style={{ color: unacked ? p.color : "var(--muted)" }}>{tt("还没人确认")}</span>}</Row>
        {live ? (
          <Row k="现场蜂鸣器">
            {a.sounding ? <span style={css("color: #C42626")}>{tt("响着")}</span>
              : a.silencedAt ? `${tt("消音了")} · ${a.silencedBy ?? tt("没署名")} ${clock(a.silencedAt)}`
                : <span style={css("color: var(--muted)")}>{tt(a.priority === "Info" ? "提示级的不响" : a.shelved ? "屏蔽中，不响" : "不响")}</span>}
          </Row>
        ) : null}
        {a.shelved ? (
          <Row k="屏蔽">{`${a.shelvedBy ?? tt("没署名")} · 到 ${clock(a.shelvedUntil)} · 「${a.shelveReason ?? ""}」`}</Row>
        ) : null}
      </div>

      <span style={css("flex: 1")}></span>
      {shelveOpen && live && !a.shelved ? (
        <ShelveForm busy={busy || !!whyShelve} onCancel={() => setShelveOpen(false)} onOk={onShelve} />
      ) : null}
      {error ? <div className="perr" role="alert" style={css("padding-top: 8px")}>{error}</div> : null}
      {live ? (
        <>
          <div style={css("font-size: 11.5px; color: var(--faint); padding: 10px 0")}>
            {a.source === "TagLimit"
              ? tt("确认 = 我看到了，不会让报警消失；读数回到规则里的解除值才算恢复。")
              : a.source === "Communication"
                ? tt("确认 = 我看到了，不会让报警消失；设备重新连上才算恢复。")
                : a.source === "System"
                  ? tt("确认 = 我看到了，不会让报警消失；问题没了（比如数据库连上、补写完）才算恢复。")
                  : tt("确认 = 我看到了。")}
          </div>
          <div style={css("display: flex; align-items: center; gap: 10px")}>
            <button type="button" className="btn line" disabled={busy || !a.sounding || !!whyOp} title={whyOp ? tt(whyOp) : !a.sounding ? tt("现场蜂鸣器没在为这条响") : tt("蜂鸣器不再为这条响；报警还在，还要确认")}
              style={css(whyOp || !a.sounding ? "opacity: .5" : undefined)} onClick={onSilence}>
              <span className="ms" aria-hidden="true" style={css("font-size: 18px;")}>{"volume_off"}</span>
              {tt("消音")}
              <Lock on={!!whyOp} />
            </button>
            {a.shelved ? (
              <button type="button" className="btn line" disabled={busy || !!whyShelve} title={whyShelve ? tt(whyShelve) : undefined} style={css(whyShelve ? "opacity: .6" : undefined)} onClick={onUnshelve}>
                <span className="ms" aria-hidden="true" style={css("font-size: 18px;")}>{"notifications_active"}</span>
                {tt("提前恢复")}
                <Lock on={!!whyShelve} />
              </button>
            ) : (
              <button type="button" className="btn line" aria-expanded={shelveOpen} disabled={!!whyShelve} title={whyShelve ? tt(whyShelve) : undefined} style={css(whyShelve ? "opacity: .6" : undefined)} onClick={() => setShelveOpen(!shelveOpen)}>
                <span className="ms" aria-hidden="true" style={css("font-size: 18px;")}>{"notifications_paused"}</span>
                {tt("屏蔽…")}
                <Lock on={!!whyShelve} />
              </button>
            )}
            {a.source === "Flow" ? (
              <button type="button" className="btn line" onClick={() => go("run")}>
                <span className="ms" aria-hidden="true" style={css("font-size: 18px;")}>{"play_circle"}</span>
                {tt("去运行页看")}
              </button>
            ) : null}
            <span style={css("flex: 1")}></span>
            {unacked ? (
              <button type="button" className="btn primary" disabled={busy || !!whyOp} title={whyOp ? tt(whyOp) : undefined} style={css(whyOp ? "background: var(--text); opacity: .45; cursor: default" : "background: var(--text)")} onClick={onAck}>
                <span className="ms" aria-hidden="true" style={css("font-size: 18px;")}>{whyOp ? "lock" : "done"}</span>
                {tt("确认")}
              </button>
            ) : null}
          </div>
        </>
      ) : null}
    </section>
  );
}

function ShelveForm({ busy, onCancel, onOk }: { busy: boolean; onCancel: () => void; onOk: (reason: string, minutes: number) => void }) {
  const [reason, setReason] = useState("");
  const [minutes, setMinutes] = useState(60);
  const ok = reason.trim().length > 0;
  return (
    <div style={css("display: flex; flex-direction: column; gap: 8px; padding: 12px; margin-top: 10px; border-radius: 12px; box-shadow: inset 0 0 0 1px var(--line); background: #fff")}>
      <div style={css("font-size: 13px; font-weight: 600")}>{tt("屏蔽多久？")}</div>
      <div className="seg" style={css("font-size: 12px; align-self: flex-start")}>
        {SHELVE_CHOICES.map((c) => (
          <button type="button" key={c.minutes} className={minutes === c.minutes ? "on" : ""} onClick={() => setMinutes(c.minutes)}>{c.label}</button>
        ))}
      </div>
      <span className="pv" style={css("height: 34px; border-radius: 8px")}>
        <input autoFocus value={reason} placeholder={tt("为什么屏蔽（必填）")} aria-label={tt("屏蔽原因")} onChange={(e) => setReason(e.target.value)}
          onKeyDown={(e) => { if (e.key === "Enter" && ok && !busy) onOk(reason.trim(), minutes); if (e.key === "Escape") onCancel(); }}
          style={css("font-family: inherit; font-weight: 500")} />
      </span>
      <div style={css("font-size: 11.5px; color: var(--muted); line-height: 1.5")}>
        {tt("屏蔽要写原因，会记下是谁屏蔽的；到时间自动恢复。屏蔽中的不算进没确认的数里。")}
      </div>
      <div style={css("display: flex; justify-content: flex-end; gap: 8px")}>
        <button type="button" className="btn line" onClick={onCancel}>{tt("不屏蔽了")}</button>
        <button type="button" className="btn line" disabled={!ok || busy} onClick={() => onOk(reason.trim(), minutes)}>
          {busy ? tt("正在屏蔽…") : tt(`屏蔽 ${SHELVE_CHOICES.find((c) => c.minutes === minutes)?.label ?? ""}`)}
        </button>
      </div>
    </div>
  );
}

// ---- 小曲线：Runtime 记的最近 30 min + 实时推过来的值接在后面；虚线是规则里的限值 ----
const W = 380, H = 150, X0 = 30, X1 = 372, Y0 = 6, Y1 = 130, MINUTES = 30;

function niceStep(span: number): number {
  const raw = span / 2;
  const p = Math.pow(10, Math.floor(Math.log10(raw)));
  const f = raw / p;
  return (f <= 1 ? 1 : f <= 2 ? 2 : f <= 2.5 ? 2.5 : f <= 5 ? 5 : 10) * p;
}

function Curve({ a, tag, live, now }: { a: AlarmDto; tag: string; live: TagDto | undefined; now: number }) {
  const [points, setPoints] = useState<TagPointDto[] | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let off = false;
    setPoints(null);
    setError(null);
    api.tagHistory(tag, MINUTES, 400).then(
      (h) => { if (!off) setPoints(h.points); },
      (e) => { if (!off) setError(e instanceof Error ? e.message : String(e)); },
    );
    return () => { off = true; };
  }, [tag]);

  useEffect(() => {
    if (!live) return;
    const v = numVal(live);
    setPoints((ps) => {
      if (!ps) return ps;
      const last = ps[ps.length - 1];
      if (last && new Date(last.t).getTime() >= new Date(live.timestamp).getTime()) return ps;
      return [...ps, { t: live.timestamp, v, q: live.quality }];
    });
  }, [live]);

  const from = now - MINUTES * 60000;
  const inRange = useMemo(() => (points ?? []).filter((p) => new Date(p.t).getTime() >= from), [points, from]);
  const vals = inRange.map((p) => p.v).filter((v): v is number => v !== null && Number.isFinite(v));

  if (error) return <div className="perr" style={css("height: 150px; display: flex; align-items: center")}>{`曲线取不到：${error}`}</div>;
  if (!points) return <div className="muted" style={css("height: 150px; display: flex; align-items: center; font-size: 12px")}>{tt("正在取曲线…")}</div>;
  if (!vals.length) return <div className="muted" style={css("height: 150px; display: flex; align-items: center; font-size: 12px")}>{tt("最近 30 min 没有记录")}</div>;

  let lo = Math.min(...vals), hi = Math.max(...vals);
  if (a.limit !== null) { lo = Math.min(lo, a.limit); hi = Math.max(hi, a.limit); }
  if (hi - lo < 1e-9) { lo -= 1; hi += 1; }
  const pad = (hi - lo) * 0.08;
  lo -= pad; hi += pad;
  const step = niceStep(hi - lo);
  const y0 = Math.floor(lo / step) * step, y1 = Math.ceil(hi / step) * step;
  const ticks: number[] = [];
  for (let v = y0; v <= y1 + step / 2; v += step) ticks.push(v);
  const y = (v: number) => Y1 - ((v - y0) / (y1 - y0 || 1)) * (Y1 - Y0);
  const x = (t: number) => X0 + ((t - from) / (now - from || 1)) * (X1 - X0);
  const segs: string[] = [];
  let cur: string[] = [];
  for (const p of inRange) {
    if (p.v === null || !Number.isFinite(p.v)) {
      if (cur.length) segs.push(cur.join(" "));
      cur = [];
      continue;
    }
    cur.push(`${x(new Date(p.t).getTime()).toFixed(1)},${y(p.v).toFixed(1)}`);
  }
  if (cur.length) segs.push(cur.join(" "));
  const raised = new Date(a.raisedAt).getTime();
  const endAt = a.returnedAt ? new Date(a.returnedAt).getTime() : now;
  const xr = raised >= from ? x(raised) : null;
  const shadeFrom = Math.max(X0, x(raised)), shadeTo = Math.min(X1, x(endAt));
  const p = PRIO[a.priority];
  const wash = a.priority === "Critical" ? "#FCEBEB" : a.priority === "Warning" ? "#FFF6E5" : "#F2F3F6";
  const fmt = (v: number) => num(v, step < 1 ? (step < 0.1 ? 2 : 1) : 0);

  return (
    <svg width={W} height={H} role="img" aria-label={tt(`${a.title} 最近 30 min 的曲线`)} style={css("display: block")}>
      {ticks.map((v) => (
        <g key={v}>
          <line x1={X0} y1={y(v)} x2={X1} y2={y(v)} stroke="#EEF0F3" />
          <text x={X0 - 6} y={y(v) + 4} textAnchor="end" fontSize="10" fill="#9AA1AC" fontFamily="JetBrains Mono, monospace">{fmt(v)}</text>
        </g>
      ))}
      {shadeTo > shadeFrom ? <rect x={shadeFrom} y={Y0} width={shadeTo - shadeFrom} height={Y1 - Y0} fill={wash} opacity=".6" /> : null}
      {a.limit !== null ? (
        <>
          <line x1={X0} y1={y(a.limit)} x2={X1} y2={y(a.limit)} stroke={p.color} strokeDasharray="5 4" />
          <text x={X0 + 4} y={y(a.limit) - 4} fontSize="10" fill={p.color}>{`报警 ${num(a.limit)}`}</text>
        </>
      ) : null}
      {segs.map((s, i) => <polyline key={i} points={s} fill="none" stroke="#16181D" strokeWidth="2" />)}
      {xr !== null ? <line x1={xr} y1={Y0} x2={xr} y2={Y1} stroke={p.color} /> : null}
      <text x={X0} y={H - 4} textAnchor="middle" fontSize="10" fill="#9AA1AC" fontFamily="JetBrains Mono, monospace">{clock(new Date(from).toISOString())}</text>
      <text x={(X0 + X1) / 2} y={H - 4} textAnchor="middle" fontSize="10" fill="#9AA1AC" fontFamily="JetBrains Mono, monospace">{clock(new Date((from + now) / 2).toISOString())}</text>
      <text x={X1} y={H - 4} textAnchor="end" fontSize="10" fill="#9AA1AC" fontFamily="JetBrains Mono, monospace">{clock(new Date(now).toISOString())}</text>
    </svg>
  );
}
