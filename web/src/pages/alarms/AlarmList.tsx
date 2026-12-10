import { css } from "../../design/css";
import { t as tt } from "../../i18n";
import { useControl } from "../../app/control";
import { P } from "../../app/permissions";
import type { AlarmDto, TagDto } from "../../api/types";
import { clock, num, tagLook } from "../../app/format";
import { PRIO, beyond, howLong, isUnacked, numVal, stateLook, dur } from "./model";

/** 画板 Helm-Alarm 左边的表：列宽和行样式照画板。 */
const GRID = "display: grid; grid-template-columns: 64px minmax(0, 1fr) 150px 150px 150px 170px; gap: 14px; align-items: center; ";

export function ListHead() {
  return (
    <div style={css(GRID + "height: 34px; padding: 0 14px; font-size: 11.5px; color: var(--muted); border-bottom: 1px solid var(--line)")}>
      <span>{tt("级别")}</span>
      <span>{tt("什么报警")}</span>
      <span>{tt("现在 / 限值")}</span>
      <span>{tt("从几点 · 多久")}</span>
      <span>{tt("状态")}</span>
      <span></span>
    </div>
  );
}

/** 现在 / 限值：读数报警拿实时值，还超着就带颜色；别的写「—」。历史里的写报警时的值。 */
function ValueCell({ a, tag, lost }: { a: AlarmDto; tag: TagDto | undefined; lost: boolean }) {
  if (a.source !== "TagLimit" || a.limit === null) {
    return <span style={css("font-size: 12.5px")}><span style={css("color: var(--faint)")}>{"—"}</span></span>;
  }
  const unit = a.unit ? " " + a.unit : "";
  if (a.state === "Ended") {
    return (
      <span style={css("font-size: 12.5px")} title={tt("报警时的值")}>
        <b className="mono" style={css("color: var(--text-2); font-weight: 500")}>{num(a.value)}</b>
        {` / ${num(a.limit)}${unit}`}
      </span>
    );
  }
  const look = tagLook(tag, lost);
  const v = numVal(tag);
  const over = beyond(a, v) && look.color === "var(--text)";
  const color = over && a.priority !== "Info" ? PRIO[a.priority].color : look.color;
  return (
    <span style={css("font-size: 12.5px")} title={look.note ?? undefined}>
      <b className="mono" style={{ color }}>{look.text}</b>
      {` / ${num(a.limit)}${unit}`}
    </span>
  );
}

export function AlarmRow({ a, tag, lost, now, selected, onSelect, onAck, onShelve, busy }: {
  a: AlarmDto; tag: TagDto | undefined; lost: boolean; now: number; selected: boolean;
  onSelect: () => void; onAck: () => void; onShelve: () => void; busy: boolean;
}) {
  const p = PRIO[a.priority];
  const st = stateLook(a);
  const unacked = isUnacked(a);
  const live = a.state !== "Ended";
  const ctl = useControl();
  const whyOp = ctl.why(undefined, P.AlarmAck); // 确认：操作员以上 + 控制权
  const whyShelve = ctl.whyFor(P.AlarmShelve); // 屏蔽：工艺员以上 + 控制权
  return (
    <div role="row" aria-selected={selected} tabIndex={0} onClick={onSelect}
      onKeyDown={(e) => { if ((e.key === "Enter" || e.key === " ") && e.target === e.currentTarget) { e.preventDefault(); onSelect(); } }}
      style={css(GRID + "min-height: 62px; padding: 0 14px; border-bottom: 1px solid var(--line-soft); cursor: pointer; outline-offset: -2px; "
        + (selected ? "background: #F2F3F6; border-radius: 12px; border-bottom: 1px solid transparent;" : ""))}>
      <span style={{ ...css("display: flex; align-items: center; gap: 8px; font-size: 12.5px; font-weight: 600"), color: p.color }}>
        <span className={a.state === "ActiveUnacked" ? "blink" : ""} style={{ ...css("width: 8px; height: 8px; border-radius: 50%; display: inline-block; flex: none"), background: p.color }}></span>
        {tt(p.text)}
      </span>
      <div style={css("min-width: 0")}>
        <div style={css(unacked ? "font-size: 14px; font-weight: 700" : "font-size: 14px; font-weight: 600")}>{a.title}</div>
        <div style={css("font-size: 12px; color: var(--muted); white-space: nowrap; overflow: hidden; text-overflow: ellipsis")}>{a.deviceName ?? (a.source === "Flow" ? tt("流程") : a.source === "System" ? tt("Runtime") : "—")}</div>
      </div>
      <ValueCell a={a} tag={tag} lost={lost} />
      <div style={css("font-size: 12.5px")}>
        <div className="mono">{a.state === "Ended" ? `${dayPrefix(a.raisedAt)}${clock(a.raisedAt, true)}` : clock(a.raisedAt, true)}</div>
        <div style={css("font-size: 11px; color: var(--muted)")}>{tt(howLong(a, now))}</div>
      </div>
      <div style={{ ...css("font-size: 12.5px"), color: st.color, fontWeight: st.weight }}>
        {tt(st.text)}
        {st.sub ? <div style={css("font-size: 11px; color: var(--muted); font-weight: 400")}>{st.sub}</div> : null}
      </div>
      <div style={css("display: flex; align-items: center; gap: 6px; justify-content: flex-end")}>
        {live && unacked ? (
          <button type="button" className="btn line" disabled={busy || !!whyOp} title={whyOp ? tt(whyOp) : undefined}
            style={css(whyOp ? "height: 32px; padding: 0 12px; font-size: 12.5px; opacity: .6" : "height: 32px; padding: 0 12px; font-size: 12.5px")}
            onClick={(e) => { e.stopPropagation(); onAck(); }}>
            <span className="ms" aria-hidden="true" style={css("font-size: 16px;")}>{whyOp ? "lock" : "done"}</span>
            {tt("确认")}
          </button>
        ) : null}
        {live ? (
          <button type="button" title={whyShelve ? tt(whyShelve) : tt("屏蔽")} aria-label={tt("屏蔽")} disabled={!!whyShelve} onClick={(e) => { e.stopPropagation(); onShelve(); }}
            style={css(whyShelve ? "width: 32px; height: 32px; display: inline-flex; align-items: center; justify-content: center; color: var(--faint)" : "width: 32px; height: 32px; display: inline-flex; align-items: center; justify-content: center; color: var(--slate)")}>
            <span className="ms line" aria-hidden="true" style={css("font-size: 18px;")}>{whyShelve ? "lock" : "notifications_paused"}</span>
          </button>
        ) : null}
      </div>
    </div>
  );
}

/** 历史里不是今天的，时间前面加日期。 */
function dayPrefix(iso: string): string {
  const d = new Date(iso), n = new Date();
  return d.toDateString() === n.toDateString() ? "" : `${d.getMonth() + 1}/${d.getDate()} `;
}

/** 「屏蔽中」一行（画板最下面那块）。 */
export function ShelvedRow({ a, now, selected, onSelect, onUnshelve, busy }: {
  a: AlarmDto; now: number; selected: boolean; onSelect: () => void; onUnshelve: () => void; busy: boolean;
}) {
  const left = a.shelvedUntil ? new Date(a.shelvedUntil).getTime() - now : NaN;
  const whyOp = useControl().whyFor(P.AlarmShelve); // 提前恢复：和屏蔽一样
  return (
    <div role="row" aria-selected={selected} tabIndex={0} onClick={onSelect}
      onKeyDown={(e) => { if ((e.key === "Enter" || e.key === " ") && e.target === e.currentTarget) { e.preventDefault(); onSelect(); } }}
      style={css(GRID + "min-height: 54px; padding: 0 14px; border-top: 1px solid var(--line-soft); color: var(--text-2); cursor: pointer; outline-offset: -2px; "
        + (selected ? "background: #F2F3F6; border-radius: 12px; border-top: 1px solid transparent;" : ""))}>
      <span style={css("display: flex; align-items: center; gap: 8px; font-size: 12.5px")}>
        <span className="ms line" aria-hidden="true" style={css("font-size: 16px; color: var(--muted);")}>{"notifications_paused"}</span>
        {tt(PRIO[a.priority].text)}
      </span>
      <div style={css("min-width: 0")}>
        <div style={css("font-size: 13.5px; font-weight: 600")}>{a.title}</div>
        <div style={css("font-size: 12px; color: var(--muted)")}>{a.deviceName ?? (a.source === "Flow" ? tt("流程") : a.source === "System" ? tt("Runtime") : "—")}</div>
      </div>
      <span style={css("font-size: 12.5px; color: var(--faint)")}>{"—"}</span>
      <div style={css("font-size: 12.5px")}>
        <div className="mono">{`屏蔽到 ${clock(a.shelvedUntil)}`}</div>
        <div style={css("font-size: 11px; color: var(--muted)")}>{Number.isFinite(left) ? (left > 0 ? `还有 ${dur(left)}` : tt("马上恢复")) : "—"}</div>
      </div>
      <div style={css("font-size: 12px; min-width: 0")}>
        <div>{a.shelvedBy ?? tt("没署名")}</div>
        <div style={css("color: var(--muted); overflow: hidden; text-overflow: ellipsis; white-space: nowrap")} title={a.shelveReason ?? undefined}>{a.shelveReason ? `「${a.shelveReason}」` : "—"}</div>
      </div>
      <div style={css("display: flex; justify-content: flex-end")}>
        <button type="button" className="link" disabled={busy || !!whyOp} title={whyOp ? tt(whyOp) : undefined}
          style={css(whyOp ? "color: var(--faint); font-size: 12.5px; cursor: default" : "color: var(--text); font-size: 12.5px")}
          onClick={(e) => { e.stopPropagation(); onUnshelve(); }}>{whyOp ? <span className="ms" aria-hidden="true" style={css("font-size: 15px;")}>{"lock"}</span> : null}{tt("提前恢复")}</button>
      </div>
    </div>
  );
}
