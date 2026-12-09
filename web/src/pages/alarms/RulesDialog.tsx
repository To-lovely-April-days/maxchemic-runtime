import { useEffect, useMemo, useRef, useState } from "react";
import { css } from "../../design/css";
import { t as tt } from "../../i18n";
import { api } from "../../api/rest";
import { useLive } from "../../api/live";
import type { AlarmPriority, AlarmRuleDto } from "../../api/types";
import { PRIO, PRIORITIES } from "./model";
import { useControl } from "../../app/control";
import { P } from "../../app/permissions";
import { SignDialog } from "../../app/sign";
import type { SignatureRequest } from "../../api/types";

/**
 * 「报警规则」：读数超上限 / 下限的规则，整份存回 Runtime（PUT /alarms/rules）。
 * 解除用「回到多少才解除」来填，存的时候换成死区：上限 80、回到 78 → 死区 2。
 */
type Draft = {
  key: number; id: string; tag: string; direction: "High" | "Low"; limit: string; release: string; delay: string;
  priority: AlarmPriority; title: string; enabled: boolean;
};

let seq = 0;
const toDraft = (r: AlarmRuleDto): Draft => ({
  key: ++seq, id: r.id, tag: r.tag, direction: r.direction, limit: String(r.limit),
  release: String(r.direction === "High" ? r.limit - r.deadband : r.limit + r.deadband),
  delay: String(r.delaySeconds), priority: r.priority, title: r.title ?? "", enabled: r.enabled,
});

const numOf = (s: string) => (s.trim() === "" ? NaN : Number(s));

/** 一行有什么问题（没问题返回 null）。 */
function problem(d: Draft): string | null {
  if (!d.tag) return "选一个读数";
  const lim = numOf(d.limit);
  if (!Number.isFinite(lim)) return "限值要填数字";
  const rel = d.release.trim() === "" ? lim : numOf(d.release);
  if (!Number.isFinite(rel)) return "解除值要填数字";
  if (d.direction === "High" && rel > lim) return "上限报警的解除值不能比限值高";
  if (d.direction === "Low" && rel < lim) return "下限报警的解除值不能比限值低";
  const delay = d.delay.trim() === "" ? 0 : numOf(d.delay);
  if (!Number.isFinite(delay) || delay < 0) return "持续时间要填 0 或正数";
  return null;
}

function toRule(d: Draft): AlarmRuleDto {
  const lim = numOf(d.limit);
  const rel = d.release.trim() === "" ? lim : numOf(d.release);
  // 浮点误差：80 - 78.2 这种
  const deadband = Math.round(Math.abs(lim - rel) * 1e6) / 1e6;
  return {
    id: d.id, tag: d.tag, direction: d.direction, limit: lim, deadband,
    delaySeconds: d.delay.trim() === "" ? 0 : numOf(d.delay), priority: d.priority, title: d.title.trim() || null, enabled: d.enabled,
  };
}

const COLS = "display: grid; grid-template-columns: minmax(0, 1.6fr) 104px 110px 150px 96px 150px minmax(0, 1fr) 40px 32px; gap: 10px; align-items: center; ";
const SELECT = "appearance: none; border: 0; outline: none; background: none; font: inherit; flex: 1; min-width: 0; height: 100%; cursor: pointer";

export function RulesDialog({ onClose }: { onClose: () => void }) {
  const whyEdit = useControl().whyFor(P.AlarmRules); // 改规则：管理员，只有现场能做，要签名
  const [signing, setSigning] = useState(false);
  const signingRef = useRef(false);
  signingRef.current = signing;
  const devices = useLive((s) => s.devices);
  const [drafts, setDrafts] = useState<Draft[] | null>(null);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [saveError, setSaveError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [dirty, setDirty] = useState(false);
  const [saved, setSaved] = useState(false);
  const [tried, setTried] = useState(false);

  useEffect(() => {
    api.alarmRules().then((rs) => setDrafts(rs.map(toDraft)), (e) => setLoadError(e instanceof Error ? e.message : String(e)));
  }, []);

  useEffect(() => {
    const key = (e: KeyboardEvent) => { if (e.key === "Escape" && !signingRef.current) onClose(); };
    window.addEventListener("keydown", key);
    return () => window.removeEventListener("keydown", key);
  }, [onClose]);

  // 能选的读数：部署了的设备上的数值读数
  const tagInfo = useMemo(() => {
    const m = new Map<string, { device: string; name: string; unit: string }>();
    for (const d of devices) for (const t of d.tags) m.set(t.tag, { device: d.name, name: t.displayName || t.name, unit: t.unit });
    return m;
  }, [devices]);

  const edit = (key: number, patch: Partial<Draft>) => {
    setDrafts((ds) => ds && ds.map((d) => (d.key === key ? { ...d, ...patch } : d)));
    setDirty(true);
    setSaved(false);
  };

  const add = () => {
    setDrafts((ds) => [...(ds ?? []), { key: ++seq, id: "", tag: "", direction: "High", limit: "", release: "", delay: "5", priority: "Warning", title: "", enabled: true }]);
    setDirty(true);
    setSaved(false);
  };

  /** 先检查填好没有，再弹出签名框 */
  const save = async () => {
    if (!drafts) return;
    setTried(true);
    if (drafts.some((d) => problem(d))) { setSaveError(tt("有几行还没填好，见红字")); return; }
    setSaveError(null);
    setSigning(true);
  };
  /** 签名框里签了名才真的存（错误留在签名框里显示） */
  const saveSigned = async (signature: SignatureRequest, reason: string) => {
    if (!drafts) return;
    setSaving(true);
    try {
      const rs = await api.saveAlarmRules(drafts.map(toRule), { signature, reason: reason || undefined });
      setDrafts(rs.map(toDraft));
      setDirty(false);
      setSaved(true);
      setTried(false);
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="scrim" style={css("position: fixed")} onClick={onClose}>
      <div className="dialog dlg-in" role="dialog" aria-modal="true" aria-labelledby="rules-h" style={css("width: 1180px; max-height: calc(100vh - 80px); gap: 12px")} onClick={(e) => e.stopPropagation()}>
        <div style={css("display: flex; align-items: baseline; gap: 10px")}>
          <div id="rules-h" style={css("font-size: 16px; font-weight: 600")}>{tt("报警规则")}</div>
          <span className="muted" style={css("font-size: 12px")}>{tt("读数超了上限或下限、持续一段时间就报警")}</span>
          <span style={css("flex: 1")}></span>
          <button type="button" title={tt("关掉")} aria-label={tt("关掉")} onClick={onClose}
            style={css("width: 32px; height: 32px; display: inline-flex; align-items: center; justify-content: center; color: var(--slate)")}>
            <span className="ms" aria-hidden="true" style={css("font-size: 20px")}>{"close"}</span>
          </button>
        </div>
        <div className="check warn" style={css("display: flex; align-items: center; gap: 8px; padding: 8px 12px; border-radius: 10px; font-size: 12.5px")}>
          <span className="ms" aria-hidden="true" style={css("font-size: 18px")}>{"info"}</span>
          {tt("这些只是电脑上的提醒，不代替 PLC / 安全系统里的硬联锁；软件停了它们也就不报了。")}
        </div>

        <div style={css(COLS + "height: 30px; padding: 0 4px; font-size: 11.5px; color: var(--muted); border-bottom: 1px solid var(--line)")}>
          <span>{tt("读数")}</span>
          <span>{tt("超上限 / 下限")}</span>
          <span>{tt("限值")}</span>
          <span>{tt("回到多少才解除")}</span>
          <span>{tt("持续多久才报")}</span>
          <span>{tt("级别")}</span>
          <span>{tt("报警叫什么（可不填）")}</span>
          <span>{tt("启用")}</span>
          <span></span>
        </div>

        <div style={css("flex: 1 1 auto; min-height: 120px; overflow: auto; display: flex; flex-direction: column")}>
          {loadError ? <div className="perr" role="alert">{`规则取不到：${loadError}`}</div> : null}
          {!drafts && !loadError ? <div className="muted" style={css("padding: 16px 4px")}>{tt("正在取规则…")}</div> : null}
          {drafts && drafts.length === 0 ? <div className="muted" style={css("padding: 16px 4px; font-size: 12.5px")}>{tt("还没有规则。点「加一条」，选一个读数、填限值。")}</div> : null}
          {drafts?.map((d) => {
            const info = tagInfo.get(d.tag);
            const unit = info?.unit ?? "";
            const err = tried || (d.limit !== "" && d.tag) ? problem(d) : null;
            return (
              <div key={d.key} style={css("padding: 8px 4px; border-bottom: 1px solid var(--line-soft)")}>
                <div style={{ ...css(COLS), opacity: d.enabled ? 1 : 0.6 }}>
                  <span className="sel" style={css("height: 34px; border-radius: 8px; position: relative; padding-right: 6px; font-family: inherit; font-weight: 500; font-size: 12.5px")}>
                    <select value={d.tag} aria-label={tt("读数")} onChange={(e) => edit(d.key, { tag: e.target.value })} style={css(SELECT)}>
                      <option value="" disabled>{tt("选一个读数…")}</option>
                      {d.tag && !info ? <option value={d.tag}>{`${d.tag}（现在没有这个读数）`}</option> : null}
                      {devices.filter((dev) => dev.tags.length).map((dev) => (
                        <optgroup key={dev.id} label={dev.name}>
                          {dev.tags.map((t) => (
                            <option key={t.tag} value={t.tag}>{`${dev.name} · ${t.displayName || t.name}${t.unit ? ` · ${t.unit}` : ""}`}</option>
                          ))}
                        </optgroup>
                      ))}
                    </select>
                    <span className="ms" aria-hidden="true" style={css("font-size: 20px; pointer-events: none")}>{"expand_more"}</span>
                  </span>
                  <div className="seg" style={css("font-size: 12px")}>
                    {(["High", "Low"] as const).map((x) => (
                      <button type="button" key={x} className={d.direction === x ? "on" : ""} style={css("padding: 6px 8px")}
                        onClick={() => edit(d.key, { direction: x })}>{x === "High" ? tt("上限") : tt("下限")}</button>
                    ))}
                  </div>
                  <span className="pv" style={css("height: 34px; border-radius: 8px")}>
                    <input inputMode="decimal" value={d.limit} aria-label={tt("限值")} onChange={(e) => edit(d.key, { limit: e.target.value })} />
                    <span className="muted" style={css("font-size: 12px")}>{unit}</span>
                  </span>
                  <span style={css("display: flex; align-items: center; gap: 6px; font-size: 12px; color: var(--text-2)")}>
                    {tt("回到")}
                    <span className="pv" style={css("height: 34px; border-radius: 8px; width: 72px; padding: 0 8px")}>
                      <input inputMode="decimal" value={d.release} placeholder={d.limit} aria-label={tt("回到多少才解除")} onChange={(e) => edit(d.key, { release: e.target.value })} />
                    </span>
                    {d.direction === "High" ? tt("以下") : tt("以上")}
                  </span>
                  <span className="pv" style={css("height: 34px; border-radius: 8px")}>
                    <input inputMode="decimal" value={d.delay} aria-label={tt("持续多久才报（秒）")} onChange={(e) => edit(d.key, { delay: e.target.value })} />
                    <span className="muted" style={css("font-size: 12px")}>{"s"}</span>
                  </span>
                  <div className="seg" style={css("font-size: 12px")}>
                    {PRIORITIES.map((x) => (
                      <button type="button" key={x} className={d.priority === x ? "on" : ""} style={{ ...css("padding: 6px 6px"), color: d.priority === x ? PRIO[x].color : undefined }}
                        onClick={() => edit(d.key, { priority: x })}>{tt(PRIO[x].text)}</button>
                    ))}
                  </div>
                  <span className="pv" style={css("height: 34px; border-radius: 8px")}>
                    <input value={d.title} placeholder={info ? `${info.name} 超${d.direction === "High" ? "上限" : "下限"}` : ""} aria-label={tt("报警叫什么")}
                      onChange={(e) => edit(d.key, { title: e.target.value })} style={css("font-family: inherit; font-weight: 500")} />
                  </span>
                  <button type="button" role="checkbox" aria-checked={d.enabled} aria-label={tt("启用")} onClick={() => edit(d.key, { enabled: !d.enabled })}
                    style={css("display: inline-flex; align-items: center; justify-content: center; height: 32px")}>
                    <span className={d.enabled ? "chk on" : "chk"}>{d.enabled ? <span className="ms" aria-hidden="true">{"check"}</span> : null}</span>
                  </button>
                  <button type="button" title={tt("删掉这条")} aria-label={tt("删掉这条")}
                    onClick={() => { setDrafts((ds) => ds && ds.filter((x) => x.key !== d.key)); setDirty(true); setSaved(false); }}
                    style={css("width: 32px; height: 32px; display: inline-flex; align-items: center; justify-content: center; color: var(--slate)")}>
                    <span className="ms line" aria-hidden="true" style={css("font-size: 18px")}>{"delete"}</span>
                  </button>
                </div>
                {err ? <div className="perr" style={css("padding-top: 4px")}>{err}</div> : null}
              </div>
            );
          })}
          {drafts ? (
            <button type="button" className="link" onClick={add} style={css("align-self: flex-start; margin-top: 10px; font-size: 12.5px")}>
              <span className="ms" aria-hidden="true">{"add"}</span>
              {tt("加一条")}
            </button>
          ) : null}
        </div>

        <div style={css("display: flex; align-items: center; gap: 10px; padding-top: 10px; border-top: 1px solid var(--line-soft)")}>
          {saveError ? <span className="perr" role="alert">{saveError}</span>
            : saved ? <span style={css("font-size: 12.5px; color: var(--green)")}>{tt("存好了，马上按新规则判断")}</span>
              : <span className="muted" style={css("font-size: 12px")}>{whyEdit ? tt(whyEdit) : tt("存的时候整份替换 Runtime 里的规则。")}</span>}
          <span style={css("flex: 1")}></span>
          <button type="button" className="btn line" onClick={onClose}>{dirty ? tt("不存了，关掉") : tt("关掉")}</button>
          <button type="button" className="btn primary" disabled={!drafts || saving || !dirty || !!whyEdit} title={whyEdit ? tt(whyEdit) : undefined}
            style={css(whyEdit ? "opacity: .45; cursor: default" : undefined)} onClick={() => void save()}>
            {whyEdit ? <span className="ms" aria-hidden="true" style={css("font-size: 17px;")}>{"lock"}</span> : null}
            {saving ? tt("正在存…") : tt("存规则")}
          </button>
        </div>
        {signing ? (
          <SignDialog title="存报警规则，要签名" sub={tt(`一共 ${drafts?.length ?? 0} 条 · 存的时候整份替换 Runtime 里的规则`)} action="改报警规则"
            reasonLabel="为什么改" reasonPlaceholder="可不填" confirm="签名并存" cancel="先不存"
            onSign={saveSigned} onClose={() => setSigning(false)} />
        ) : null}
      </div>
    </div>
  );
}
