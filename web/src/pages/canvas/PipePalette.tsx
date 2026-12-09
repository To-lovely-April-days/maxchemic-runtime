import type { ReactElement } from "react";
import { css } from "../../design/css";
import { t as tt } from "../../i18n";
import type { PipeKind } from "../../canvas/archive";
import { DND_PIPE, PIPE_NAMES } from "./model";

/**
 * 画布右上角的「管道」卡片（画板 Helm-Brand）：拖直管 / 弯管 90° / Z 形到画布上，点一下放在画布中间。
 * 三通：存档格式里没有这种管道，先灰着。
 * 画板上的「管内状态（运行时）」图例（在流动 / 停了 · 空管 / 通讯中断）不照搬：Runtime 不知道管子里有没有在流，
 * 画布上的管道都画成同一种样子，图例只说这一句实话。
 */
const STRAIGHT = (
  <svg width="40" height="40" viewBox="0 0 40 40" aria-hidden="true">
      <defs>
        <linearGradient id="pp-tH1" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="#727171" stopOpacity="1" />
          <stop offset="0.26" stopColor="#727171" stopOpacity="0.35" />
          <stop offset="0.42" stopColor="#727171" stopOpacity="0.1" />
          <stop offset="0.5" stopColor="#727171" stopOpacity="0" />
          <stop offset="0.58" stopColor="#727171" stopOpacity="0.1" />
          <stop offset="0.72" stopColor="#727171" stopOpacity="0.35" />
          <stop offset="1" stopColor="#727171" stopOpacity="1" />
        </linearGradient>
      </defs>
      <rect x="4" y="15" width="32" height="10" fill="#fff" />
      <rect x="4" y="15" width="32" height="10" fill="url(#pp-tH1)" />
      <rect x="4" y="15" width="32" height="10" fill="none" stroke="#000" strokeOpacity=".12" strokeWidth=".6" />
      <rect x="2" y="13" width="3" height="14" rx="1.5" fill="#D9D9D9" stroke="#727171" strokeWidth=".8" />
      <rect x="35" y="13" width="3" height="14" rx="1.5" fill="#D9D9D9" stroke="#727171" strokeWidth=".8" />
  </svg>
);

const ELBOW = (
  <svg width="40" height="40" viewBox="0 0 40 40" aria-hidden="true">
      <defs>
        <linearGradient id="pp-tH2" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="#727171" stopOpacity="1" />
          <stop offset="0.26" stopColor="#727171" stopOpacity="0.35" />
          <stop offset="0.42" stopColor="#727171" stopOpacity="0.1" />
          <stop offset="0.5" stopColor="#727171" stopOpacity="0" />
          <stop offset="0.58" stopColor="#727171" stopOpacity="0.1" />
          <stop offset="0.72" stopColor="#727171" stopOpacity="0.35" />
          <stop offset="1" stopColor="#727171" stopOpacity="1" />
        </linearGradient>
        <linearGradient id="pp-tV2" x1="0" y1="0" x2="1" y2="0">
          <stop offset="0" stopColor="#727171" stopOpacity="1" />
          <stop offset="0.26" stopColor="#727171" stopOpacity="0.35" />
          <stop offset="0.42" stopColor="#727171" stopOpacity="0.1" />
          <stop offset="0.5" stopColor="#727171" stopOpacity="0" />
          <stop offset="0.58" stopColor="#727171" stopOpacity="0.1" />
          <stop offset="0.72" stopColor="#727171" stopOpacity="0.35" />
          <stop offset="1" stopColor="#727171" stopOpacity="1" />
        </linearGradient>
        <radialGradient id="pp-tR2" gradientUnits="userSpaceOnUse" cx="20" cy="23" r="15">
          <stop offset="0.333" stopColor="#727171" stopOpacity="1" />
          <stop offset="0.507" stopColor="#727171" stopOpacity="0.35" />
          <stop offset="0.613" stopColor="#727171" stopOpacity="0.1" />
          <stop offset="0.667" stopColor="#727171" stopOpacity="0" />
          <stop offset="0.720" stopColor="#727171" stopOpacity="0.1" />
          <stop offset="0.813" stopColor="#727171" stopOpacity="0.35" />
          <stop offset="1.000" stopColor="#727171" stopOpacity="1" />
        </radialGradient>
      </defs>
      <rect x="4" y="8" width="16" height="10" fill="#fff" />
      <rect x="4" y="8" width="16" height="10" fill="url(#pp-tH2)" />
      <rect x="4" y="8" width="16" height="10" fill="none" stroke="#000" strokeOpacity=".12" strokeWidth=".6" />
      <path d="M20 8A15 15 0 0 1 35 23L25 23A5 5 0 0 0 20 18Z" fill="#fff" />
      <path d="M20 8A15 15 0 0 1 35 23L25 23A5 5 0 0 0 20 18Z" fill="url(#pp-tR2)" />
      <path d="M20 8A15 15 0 0 1 35 23L25 23A5 5 0 0 0 20 18Z" fill="none" stroke="#000" strokeOpacity=".12" strokeWidth=".6" />
      <rect x="25" y="23" width="10" height="13" fill="#fff" />
      <rect x="25" y="23" width="10" height="13" fill="url(#pp-tV2)" />
      <rect x="25" y="23" width="10" height="13" fill="none" stroke="#000" strokeOpacity=".12" strokeWidth=".6" />
      <rect x="2" y="6" width="3" height="14" rx="1.5" fill="#D9D9D9" stroke="#727171" strokeWidth=".8" />
      <rect x="23" y="35" width="14" height="3" rx="1.5" fill="#D9D9D9" stroke="#727171" strokeWidth=".8" />
  </svg>
);

const ZSHAPE = (
  <svg width="40" height="40" viewBox="0 0 40 40" aria-hidden="true">
      <defs>
        <linearGradient id="pp-tH3" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="#727171" stopOpacity="1" />
          <stop offset="0.26" stopColor="#727171" stopOpacity="0.35" />
          <stop offset="0.42" stopColor="#727171" stopOpacity="0.1" />
          <stop offset="0.5" stopColor="#727171" stopOpacity="0" />
          <stop offset="0.58" stopColor="#727171" stopOpacity="0.1" />
          <stop offset="0.72" stopColor="#727171" stopOpacity="0.35" />
          <stop offset="1" stopColor="#727171" stopOpacity="1" />
        </linearGradient>
        <linearGradient id="pp-tV3" x1="0" y1="0" x2="1" y2="0">
          <stop offset="0" stopColor="#727171" stopOpacity="1" />
          <stop offset="0.26" stopColor="#727171" stopOpacity="0.35" />
          <stop offset="0.42" stopColor="#727171" stopOpacity="0.1" />
          <stop offset="0.5" stopColor="#727171" stopOpacity="0" />
          <stop offset="0.58" stopColor="#727171" stopOpacity="0.1" />
          <stop offset="0.72" stopColor="#727171" stopOpacity="0.35" />
          <stop offset="1" stopColor="#727171" stopOpacity="1" />
        </linearGradient>
        <radialGradient id="pp-tR3a" gradientUnits="userSpaceOnUse" cx="14" cy="17" r="12">
          <stop offset="0.333" stopColor="#727171" stopOpacity="1" />
          <stop offset="0.507" stopColor="#727171" stopOpacity="0.35" />
          <stop offset="0.613" stopColor="#727171" stopOpacity="0.1" />
          <stop offset="0.667" stopColor="#727171" stopOpacity="0" />
          <stop offset="0.720" stopColor="#727171" stopOpacity="0.1" />
          <stop offset="0.813" stopColor="#727171" stopOpacity="0.35" />
          <stop offset="1.000" stopColor="#727171" stopOpacity="1" />
        </radialGradient>
        <radialGradient id="pp-tR3b" gradientUnits="userSpaceOnUse" cx="30" cy="23" r="12">
          <stop offset="0.333" stopColor="#727171" stopOpacity="1" />
          <stop offset="0.507" stopColor="#727171" stopOpacity="0.35" />
          <stop offset="0.613" stopColor="#727171" stopOpacity="0.1" />
          <stop offset="0.667" stopColor="#727171" stopOpacity="0" />
          <stop offset="0.720" stopColor="#727171" stopOpacity="0.1" />
          <stop offset="0.813" stopColor="#727171" stopOpacity="0.35" />
          <stop offset="1.000" stopColor="#727171" stopOpacity="1" />
        </radialGradient>
      </defs>
      <rect x="3" y="5" width="11" height="8" fill="#fff" />
      <rect x="3" y="5" width="11" height="8" fill="url(#pp-tH3)" />
      <rect x="3" y="5" width="11" height="8" fill="none" stroke="#000" strokeOpacity=".12" strokeWidth=".6" />
      <path d="M14 5A12 12 0 0 1 26 17L18 17A4 4 0 0 0 14 13Z" fill="#fff" />
      <path d="M14 5A12 12 0 0 1 26 17L18 17A4 4 0 0 0 14 13Z" fill="url(#pp-tR3a)" />
      <path d="M14 5A12 12 0 0 1 26 17L18 17A4 4 0 0 0 14 13Z" fill="none" stroke="#000" strokeOpacity=".12" strokeWidth=".6" />
      <rect x="18" y="17" width="8" height="6" fill="#fff" />
      <rect x="18" y="17" width="8" height="6" fill="url(#pp-tV3)" />
      <rect x="18" y="17" width="8" height="6" fill="none" stroke="#000" strokeOpacity=".12" strokeWidth=".6" />
      <path d="M18 23A12 12 0 0 0 30 35L30 27A4 4 0 0 1 26 23Z" fill="#fff" />
      <path d="M18 23A12 12 0 0 0 30 35L30 27A4 4 0 0 1 26 23Z" fill="url(#pp-tR3b)" />
      <path d="M18 23A12 12 0 0 0 30 35L30 27A4 4 0 0 1 26 23Z" fill="none" stroke="#000" strokeOpacity=".12" strokeWidth=".6" />
      <rect x="30" y="27" width="7" height="8" fill="#fff" />
      <rect x="30" y="27" width="7" height="8" fill="url(#pp-tH3)" />
      <rect x="30" y="27" width="7" height="8" fill="none" stroke="#000" strokeOpacity=".12" strokeWidth=".6" />
      <rect x="1.5" y="3" width="3" height="12" rx="1.5" fill="#D9D9D9" stroke="#727171" strokeWidth=".8" />
      <rect x="36" y="25" width="3" height="12" rx="1.5" fill="#D9D9D9" stroke="#727171" strokeWidth=".8" />
  </svg>
);

const TEE = (
  <svg width="40" height="40" viewBox="0 0 40 40" aria-hidden="true">
      <defs>
        <linearGradient id="pp-tH4" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="#727171" stopOpacity="1" />
          <stop offset="0.26" stopColor="#727171" stopOpacity="0.35" />
          <stop offset="0.42" stopColor="#727171" stopOpacity="0.1" />
          <stop offset="0.5" stopColor="#727171" stopOpacity="0" />
          <stop offset="0.58" stopColor="#727171" stopOpacity="0.1" />
          <stop offset="0.72" stopColor="#727171" stopOpacity="0.35" />
          <stop offset="1" stopColor="#727171" stopOpacity="1" />
        </linearGradient>
        <linearGradient id="pp-tV4" x1="0" y1="0" x2="1" y2="0">
          <stop offset="0" stopColor="#727171" stopOpacity="1" />
          <stop offset="0.26" stopColor="#727171" stopOpacity="0.35" />
          <stop offset="0.42" stopColor="#727171" stopOpacity="0.1" />
          <stop offset="0.5" stopColor="#727171" stopOpacity="0" />
          <stop offset="0.58" stopColor="#727171" stopOpacity="0.1" />
          <stop offset="0.72" stopColor="#727171" stopOpacity="0.35" />
          <stop offset="1" stopColor="#727171" stopOpacity="1" />
        </linearGradient>
      </defs>
      <rect x="15" y="18" width="10" height="17" fill="#fff" />
      <rect x="15" y="18" width="10" height="17" fill="url(#pp-tV4)" />
      <rect x="15" y="18" width="10" height="17" fill="none" stroke="#000" strokeOpacity=".12" strokeWidth=".6" />
      <rect x="4" y="9" width="32" height="10" fill="#fff" />
      <rect x="4" y="9" width="32" height="10" fill="url(#pp-tH4)" />
      <rect x="4" y="9" width="32" height="10" fill="none" stroke="#000" strokeOpacity=".12" strokeWidth=".6" />
      <rect x="2" y="7" width="3" height="14" rx="1.5" fill="#D9D9D9" stroke="#727171" strokeWidth=".8" />
      <rect x="35" y="7" width="3" height="14" rx="1.5" fill="#D9D9D9" stroke="#727171" strokeWidth=".8" />
      <rect x="13" y="34" width="14" height="3" rx="1.5" fill="#D9D9D9" stroke="#727171" strokeWidth=".8" />
  </svg>
);

const KINDS: [PipeKind, ReactElement][] = [["Straight", STRAIGHT], ["Elbow", ELBOW], ["ZShape", ZSHAPE]];

export function PipePalette({ onAdd, onCollapse }: { onAdd: (kind: PipeKind) => void; onCollapse: () => void }) {
  return (
    <div onPointerDown={(e) => e.stopPropagation()} style={css("position: absolute; right: 14px; top: 14px; width: 232px; padding: 10px 10px 8px; background: #fff; border-radius: 16px; box-shadow: 0 16px 40px -12px rgba(16,24,40,0.28), 0 0 0 1px rgba(16,24,40,0.06); z-index: 3")}>
      <div style={css("display: flex; align-items: center; justify-content: space-between; padding: 0 4px 6px")}>
        <b style={css("font-size: 12.5px; font-weight: 600")}>{tt("管道")}</b>
        <button type="button" title={tt("收起")} aria-label={tt("收起管道")} style={css("color: var(--muted)")} onClick={onCollapse}>
          <span className="ms line" aria-hidden="true" style={css("font-size: 16px;")}>{"close_fullscreen"}</span>
        </button>
      </div>{" "}
      <div style={css("display: grid; grid-template-columns: repeat(4, minmax(0, 1fr))")}>
        {KINDS.map(([kind, sym]) => (
          <button type="button" className="psym" key={kind} title={`拖到画布：${PIPE_NAMES[kind]}（点一下放在画布中间）`} draggable
            onDragStart={(e) => {
              e.dataTransfer.setData(DND_PIPE, kind);
              e.dataTransfer.effectAllowed = "copy";
            }}
            onClick={() => onAdd(kind)}>
            <span className="pc">{sym}</span>
            <span className="dn">{tt(PIPE_NAMES[kind])}</span>
          </button>
        ))}
        <button type="button" className="psym" disabled title={tt("还没做：存档里还没有三通这种管道")} style={css("opacity: .45; cursor: default")}>
          <span className="pc">{TEE}</span>
          <span className="dn">{tt("三通")}</span>
        </button>
      </div>{" "}
      <div style={css("margin-top: 4px; padding: 8px 4px 2px; border-top: 1px solid var(--line-soft)")}>
        <div style={css("font-size: 11px; color: var(--muted); padding-bottom: 2px")}>{tt("管内状态（运行时）")}</div>
        <div style={css("font-size: 11.5px; color: var(--faint); line-height: 1.5")}>{tt("不显示：Runtime 不知道管子里有没有在流，管道只画位置。")}</div>
      </div>
    </div>
  );
}
