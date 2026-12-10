import { useEffect, useRef, useState, type ReactNode } from "react";
import { api } from "../../api/rest";
import type { ExperimentDto } from "../../api/types";
import { clock } from "../../app/format";
import { css } from "../../design/css";
import { t as tt } from "../../i18n";
import { dayLabel, stateLook } from "../history/model";

/** 「今天 14:02 开始 · 运行中」「12月6日 10:12 · 做完了」 */
export function runSub(e: ExperimentDto, withProject = true): string {
  const look = stateLook(e.state);
  const day = dayLabel(e.startedAt).split(" · ")[0];
  const at = `${day} ${clock(e.startedAt)}`;
  const ended = !!e.endedAt;
  return [withProject && e.projectName ? e.projectName : null, ended ? at : `${at} 开始`, look.text].filter(Boolean).join(" · ");
}

/**
 * 挑一次运行：点开是一张小卡，上面搜索，下面最近的运行（新的在前）。
 * exclude 里的不让选（对比时已经选了的）。
 */
export function RunPicker({ onPick, exclude = [], children, align = "left", label }: {
  onPick: (e: ExperimentDto) => void;
  exclude?: string[];
  children: (open: () => void) => ReactNode;
  align?: "left" | "right";
  label: string;
}) {
  const [open, setOpen] = useState(false);
  // 卡片按窗口定位（放在会滚动的面板里也不会把面板撑开）
  const [at, setAt] = useState<{ top: number; left: number; maxH: number }>({ top: 0, left: 0, maxH: 440 });
  const [q, setQ] = useState("");
  const [items, setItems] = useState<ExperimentDto[] | null>(null);
  const [err, setErr] = useState<string | null>(null);
  const box = useRef<HTMLDivElement>(null);
  const seq = useRef(0);

  useEffect(() => {
    if (!open) return;
    const my = ++seq.current;
    const h = setTimeout(() => {
      api.experiments({ q: q.trim() || undefined, limit: 50 }).then(
        (p) => { if (my === seq.current) { setItems(p.items); setErr(null); } },
        (x) => { if (my === seq.current) { setItems([]); setErr(x instanceof Error ? x.message : String(x)); } },
      );
    }, q ? 250 : 0);
    return () => clearTimeout(h);
  }, [open, q]);

  useEffect(() => {
    if (!open) return;
    const click = (ev: MouseEvent) => { if (box.current && !box.current.contains(ev.target as Node)) setOpen(false); };
    const key = (ev: KeyboardEvent) => { if (ev.key === "Escape") setOpen(false); };
    document.addEventListener("mousedown", click);
    document.addEventListener("keydown", key);
    return () => { document.removeEventListener("mousedown", click); document.removeEventListener("keydown", key); };
  }, [open]);

  return (
    <div ref={box} style={css("position: relative; display: inline-flex")}>
      {children(() => {
        const r = box.current?.getBoundingClientRect();
        if (r) {
          const W = 380;
          const left = align === "right" ? r.right - W : r.left;
          setAt({ top: r.bottom + 6, left: Math.max(8, Math.min(left, window.innerWidth - W - 8)), maxH: Math.max(200, Math.min(440, window.innerHeight - r.bottom - 16)) });
        }
        setOpen((o) => !o);
        setQ("");
      })}
      {open ? (
        <div role="dialog" aria-label={tt(label)} className="menu" style={{
          ...css("position: fixed; width: 380px; display: flex; flex-direction: column; z-index: 40; padding: 12px"),
          top: at.top, left: at.left, maxHeight: at.maxH,
        }}>
          <div style={css("font-size: 12px; font-weight: 600; margin-bottom: 8px")}>{tt(label)}</div>
          <div className="pv" style={css("margin-bottom: 6px")}>
            <span className="ms line" aria-hidden="true" style={css("font-size: 18px; color: var(--muted);")}>{"search"}</span>
            <input autoFocus value={q} onChange={(e) => setQ(e.target.value)} placeholder={tt("搜运行编号、流程、谁做的")} aria-label={tt("搜运行")}
              style={css("font-family: inherit; font-weight: 400")} />
          </div>
          <div style={css("flex: 1; min-height: 0; overflow: auto")}>
            {items == null ? <div className="muted" style={css("padding: 10px 4px; font-size: 12px")}>{tt("在取…")}</div> : null}
            {err ? <div style={css("padding: 10px 4px; font-size: 12px; color: #C42626")}>{tt("取不到：") + err}</div> : null}
            {items && !items.length && !err ? <div className="muted" style={css("padding: 10px 4px; font-size: 12px")}>{tt(q ? "没有找到" : "还没有运行记录")}</div> : null}
            {items?.map((e) => {
              const look = stateLook(e.state);
              const taken = exclude.includes(e.runId);
              return (
                <button key={e.runId} type="button" disabled={taken} title={taken ? tt("已经选了这一次") : undefined}
                  onClick={() => { setOpen(false); onPick(e); }}
                  style={css(taken ? "display: flex; align-items: center; gap: 10px; width: 100%; padding: 8px 6px; border-radius: 8px; text-align: left; opacity: .45; cursor: default" : "display: flex; align-items: center; gap: 10px; width: 100%; padding: 8px 6px; border-radius: 8px; text-align: left")}>
                  <span className={look.blink ? "blink" : undefined} style={{ ...css("width: 8px; height: 8px; border-radius: 50%; flex: none"), background: look.dot }}></span>
                  <span style={css("min-width: 0; flex: 1")}>
                    <span style={css("display: block; font-size: 13px; font-weight: 600; white-space: nowrap; overflow: hidden; text-overflow: ellipsis")}>{e.flowName}</span>
                    <span style={css("display: block; font-size: 11px; color: var(--muted); white-space: nowrap; overflow: hidden; text-overflow: ellipsis")}>{runSub(e)}</span>
                  </span>
                  <span className="mono" style={css("font-size: 11px; color: var(--faint)")}>{e.runId.slice(-6)}</span>
                </button>
              );
            })}
          </div>
        </div>
      ) : null}
    </div>
  );
}
