/**
 * 大屏（驾驶舱）的样式。照设计稿 docs/design/cockpit/wall.js 抄的：深色，3D 场景铺满，左右和中间下面各压一块面板。
 * 颜色只在 .ck 这一块里换成深色的那一套（别的页面还是浅色）；主色在深色底上用淡蓝 #9DB3E6。
 */
export const CSS = `
.ck { --bg: #0D0F13; --panel: #16191F; --well: #1C2027; --track: #21252D; --line: #343842; --line-soft: #20242B; --edge: #363B46;
  --text: #ECEEF2; --text-2: #C5C9D1; --slate: #A6ABB6; --muted: #8B919D; --faint: #737A87;
  --ind: #9DB3E6; --ind-deep: #C4D2F2; --ind-wash: #1A2133; --ind-soft: #202A42; --ind-line: #34446B; --chart: #9DB3E6;
  --green: #35B37E; --amber: #DDA23E; --red: #EC5B60; --grid: #242830;
  --k1: #9DB3E6; --k2: #A6ABB6; --k3: #7A8494; --k4: #5E6673; --k5: #363B46; --k6: #20242B; --kt: #4A505C; --kb: #AEB4C0; --kc: #2A2E37; --kw: #2A2215; --kp: #16191F;
  --h0: #1A1D24; --h1: #1F2534; --h2: #253047; --h3: #2D3C59; --h4: #384C6E;
  position: relative; height: 100vh; min-width: 1280px; overflow: hidden; display: flex; flex-direction: column; background: var(--bg); color: var(--text);
  font-family: Poppins, "Noto Sans SC", system-ui, sans-serif; font-size: 13px; line-height: 1.45; font-variant-numeric: tabular-nums; user-select: none; }
.ck .wbg { position: absolute; inset: 0; } .ck .wbg iframe { position: absolute; inset: 0; width: 100%; height: 100%; border: 0; display: block; }
.ck .wbg .none { position: absolute; left: 50%; top: 42%; transform: translate(-50%, -50%); text-align: center; color: var(--muted); font-size: 14px; } .ck .wbg .none .ms { display: block; font-size: 44px; color: var(--faint); margin-bottom: 6px; }
/* 顶上一条：左边标志和运行状态、中间流程名和现在这一步、右边在线台数和时间 */
.ck .wh { position: relative; flex: none; height: 76px; display: grid; grid-template-columns: 1fr auto 1fr; align-items: center; padding: 0 20px; white-space: nowrap; pointer-events: none; } .ck .wh > * > * { pointer-events: auto; }
.ck .wl { display: flex; align-items: center; gap: 14px; font-size: 13px; color: var(--muted); min-width: 0; } .ck .wl b { font: 600 13px var(--mono); word-spacing: -.32em; color: var(--text); } .ck .wl img { height: 32px; width: auto; display: block; }
.ck .wb { position: relative; width: 34px; height: 34px; border-radius: 50%; border: 0; padding: 0; background: var(--panel); box-shadow: inset 0 0 0 1.5px var(--k5); color: var(--slate); display: flex; align-items: center; justify-content: center; cursor: pointer; } .ck .wb .ms { font-size: 20px; }
.ck .md { display: flex; align-items: center; gap: 7px; font-size: 14px; font-weight: 600; } .ck .md i { width: 8px; height: 8px; border-radius: 50%; background: currentColor; }
.ck .wc { text-align: center; min-width: 0; } .ck .wc h1 { margin: 0; font-size: clamp(22px, 1.5vw, 30px); font-weight: 600; line-height: 1.3; letter-spacing: .02em; } .ck .wc p { margin: 0; font-size: 13px; line-height: 20px; color: var(--muted); } .ck .wc p b { font-weight: 600; color: var(--text); } .ck .wc p b.m { font: 600 13px var(--mono); word-spacing: -.32em; }
.ck .wr { display: flex; align-items: center; justify-content: flex-end; gap: 18px; font-size: 13px; color: var(--muted); } .ck .ol { display: flex; align-items: center; gap: 7px; } .ck .ol i { width: 8px; height: 8px; border-radius: 50%; background: var(--green); } .ck .ol.w i { background: var(--amber); }
.ck .clk { text-align: right; line-height: 1.25; } .ck .clk b { display: block; font: 600 22px/26px var(--mono); letter-spacing: -.02em; color: var(--text); } .ck .clk small { font-size: 11.5px; }
.ck .lost { position: absolute; left: 50%; top: 64px; transform: translateX(-50%); z-index: 3; padding: 6px 16px; border-radius: 16px; background: var(--kw); box-shadow: inset 0 0 0 1px var(--amber); color: var(--amber); font-size: 13px; font-weight: 600; white-space: nowrap; }
/* 选场景的小菜单 */
.ck .pick { position: absolute; left: 20px; top: 62px; z-index: 4; width: 264px; padding: 6px; background: var(--panel); border: 1px solid var(--line); border-radius: 14px; pointer-events: auto; }
.ck .pick button { display: grid; grid-template-columns: 1fr 20px; align-items: center; width: 100%; padding: 8px 10px; border: 0; border-radius: 9px; background: none; color: var(--text); font: inherit; text-align: left; cursor: pointer; } .ck .pick button:hover { background: var(--well); }
.ck .pick b { font-size: 13px; font-weight: 600; } .ck .pick small { display: block; grid-column: 1; font-size: 11.5px; color: var(--muted); } .ck .pick .ms { grid-row: 1 / span 2; grid-column: 2; font-size: 18px; color: var(--ind); } .ck .pick p { margin: 4px 10px 6px; font-size: 11px; color: var(--faint); white-space: normal; }
/* 压在场景上的三块：左面板、中间下面一条、右面板 */
.ck .wm { position: relative; flex: 1; min-height: 0; display: grid; grid-template-columns: var(--pw) minmax(0, 1fr) var(--pw); gap: 16px; padding: 0 16px 16px; --pw: clamp(280px, 16vw, 308px); pointer-events: none; }
.ck .wp { background: var(--panel); border: 1px solid var(--line); border-radius: 16px; display: flex; flex-direction: column; min-height: 0; min-width: 0; overflow: hidden; pointer-events: auto; margin: 0; }
.ck .wz { display: flex; flex-direction: column; justify-content: flex-end; min-height: 0; min-width: 0; } .ck .wz .wp { flex: none; }
.ck .ws { display: flex; flex-direction: column; min-height: 0; border-top: 1px solid var(--line-soft); } .ck .ws:first-child { border-top: 0; } .ck .ws.f1 { flex: 1; } .ck .ws.f2 { flex: 1.15; } .ck .ws.fx { flex: none; }
.ck .wsh { flex: none; height: 40px; display: flex; align-items: center; gap: 10px; padding: 0 16px; white-space: nowrap; } .ck .wsh h2 { margin: 0; font-size: 14px; font-weight: 600; } .ck .wsh .sp { flex: 1; }
.ck .wsh .sub { font-size: 12px; color: var(--muted); min-width: 0; overflow: hidden; text-overflow: ellipsis; } .ck .wsh .sub b { font: 600 12px var(--mono); word-spacing: -.32em; color: var(--text); }
.ck .wsh .okk { display: flex; align-items: center; gap: 6px; font-size: 12px; font-weight: 600; color: var(--green); } .ck .wsh .okk i { width: 7px; height: 7px; border-radius: 50%; background: var(--green); } .ck .wsh .wn { font-size: 12px; font-weight: 600; color: var(--amber); } .ck .wsh .wn.r { color: var(--red); }
.ck .wsh .now { display: flex; align-items: center; gap: 7px; font-size: 12.5px; color: var(--text); min-width: 0; overflow: hidden; text-overflow: ellipsis; } .ck .wsh .now i { flex: none; width: 7px; height: 7px; border-radius: 50%; background: var(--green); }
.ck .none2 { padding: 2px 16px 14px; font-size: 12.5px; color: var(--muted); white-space: normal; }
.ck .fitw { flex: 1; min-height: 0; position: relative; margin: 0 16px 12px; } .ck .fitw > svg { position: absolute; inset: 0; display: block; }
.ck .fitw text { font: 400 11px Poppins, "Noto Sans SC", sans-serif; fill: var(--muted); } .ck .fitw text.m { font-family: var(--mono); font-weight: 500; word-spacing: -.32em; } .ck .fitw text.b { fill: var(--text); font-weight: 600; } .ck .fitw text.g { fill: var(--green); font-weight: 600; } .ck .fitw text.f { fill: var(--faint); } .ck .fitw text.h { paint-order: stroke; stroke: var(--panel); stroke-width: 4px; stroke-linejoin: round; }
.ck .lgd { flex: none; display: flex; flex-wrap: wrap; align-items: center; column-gap: 14px; height: 18px; overflow: hidden; padding: 0 16px; margin: -4px 0 4px; font-size: 11px; line-height: 18px; color: var(--muted); white-space: nowrap; } .ck .lgd span { display: inline-flex; align-items: center; gap: 5px; height: 18px; } .ck .lgd b { font: 600 11px var(--mono); word-spacing: -.32em; color: var(--text); }
.ck .lgd.w2 { height: auto; max-height: 36px; column-gap: 10px; } .ck .lgd .a { width: 14px; height: 6px; border-radius: 3px; background: var(--k3); } .ck .lgd .b { width: 1px; height: 12px; background: var(--kb); }
.ck .lgd .o { box-sizing: border-box; width: 9px; height: 9px; border-radius: 50%; border: 1.3px solid var(--k2); background: var(--kp); } .ck .lgd .o.f { background: var(--k1); border-color: var(--k1); } .ck .lgd .o.k { background: var(--k1); border: 0; box-shadow: 0 0 0 1.5px var(--kp), 0 0 0 3px var(--k1); margin: 0 3px; } .ck .lgd .o.g { border: 2px solid var(--green); }
/* 做到第几组：一格一组 */
.ck .cells { flex: none; display: flex; gap: 3px; padding: 0 16px; } .ck .cells i { flex: 1; height: 16px; border-radius: 3px; background: var(--kc); } .ck .cells i.d { background: var(--ind); } .ck .cells i.n { background: var(--green); } .ck .cells i.a { background: var(--amber); } .ck .cells i.x { background: var(--k4); } .ck .cells i.g { margin-left: 5px; }
.ck .phs { flex: none; display: flex; gap: 14px; padding: 6px 16px 12px; font-size: 11px; color: var(--muted); white-space: nowrap; } .ck .phs b { font: 600 11px var(--mono); color: var(--text); }
/* 读数曲线（没有 DOE 时左面板画这个）：一路一块，上面名字和现在的值，下面最近 30 分钟 */
.ck .tr { flex: 1; min-height: 0; display: flex; flex-direction: column; border-top: 1px solid var(--line-soft); } .ck .tr:first-of-type { border-top: 0; }
.ck .trh { flex: none; padding: 8px 16px 0; white-space: nowrap; } .ck .trh span { display: block; font-size: 12.5px; color: var(--muted); overflow: hidden; text-overflow: ellipsis; } .ck .trh b { display: block; font: 600 17px/1.3 var(--mono); letter-spacing: -.02em; word-spacing: -.32em; } .ck .trh b.x { color: var(--faint); } .ck .trh b.w { color: var(--amber); } .ck .trh b.r { color: var(--red); } .ck .trh small { font: 500 11px var(--mono); color: var(--muted); }
.ck .tr .fitw { margin: 4px 16px 8px; }
/* 待处理 */
.ck .tk1 { flex: none; display: flex; align-items: center; gap: 12px; padding: 2px 16px 10px; } .ck .tk1 > .ms { flex: none; font-size: 26px; } .ck .tk1 > div { min-width: 0; } .ck .tk1 h3 { margin: 0; font-size: 14px; font-weight: 600; line-height: 1.45; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; } .ck .tk1 small { display: -webkit-box; -webkit-box-orient: vertical; -webkit-line-clamp: 2; font-size: 11.5px; line-height: 1.45; color: var(--muted); white-space: normal; overflow: hidden; } .ck .tk1 .cdn small { display: block; white-space: nowrap; }
.ck .tk1 .cdn { margin-left: auto; flex: none; text-align: right; } .ck .tk1 .cdn b { display: block; font: 600 21px/1.25 var(--mono); letter-spacing: -.02em; word-spacing: -.32em; white-space: nowrap; } .ck .tk1 .cdn small { text-align: right; }
.ck .tk2 { flex: none; display: flex; align-items: center; gap: 10px; height: 36px; padding: 0 16px; border-top: 1px solid var(--line-soft); font-size: 12.5px; white-space: nowrap; } .ck .tk2 i { flex: none; width: 7px; height: 7px; border-radius: 50%; background: currentColor; } .ck .tk2 b { font-weight: 600; color: var(--text); min-width: 0; overflow: hidden; text-overflow: ellipsis; } .ck .tk2 span { color: var(--muted); min-width: 0; overflow: hidden; text-overflow: ellipsis; } .ck .tk2 em { margin-left: auto; flex: none; font: 500 11.5px var(--mono); font-style: normal; word-spacing: -.32em; color: var(--muted); }
.ck .tkf { flex: none; padding: 7px 16px 9px; border-top: 1px solid var(--line-soft); font-size: 11px; color: var(--faint); white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
/* 物料：条的长短是「现有量是要用的几倍」，所有行共用一条竖线 = 要用的量；够不着线的就是不够 */
.ck .bl { flex: 1; min-height: 0; display: flex; flex-direction: column; padding: 0 16px 8px; position: relative; } .ck .bl .r { flex: 1; min-height: 0; max-height: 52px; display: grid; grid-template-columns: 72px minmax(0, 1fr) 72px; align-items: center; column-gap: 10px; font-size: 12.5px; white-space: nowrap; } .ck .bl .r > span:first-child { overflow: hidden; text-overflow: ellipsis; }
.ck .bl .v { text-align: right; font: 600 12.5px var(--mono); word-spacing: -.32em; } .ck .bl .low .v { color: var(--amber); }
.ck .bl .bar { position: relative; align-self: stretch; height: auto; background: none; border-radius: 0; overflow: visible; }       /* 主程序的样式表里也有 .bar（4 像素高、带底色、裁掉伸出去的），这里要整个盖回来 */ .ck .bl .bar i, .ck .bl .bar s { position: absolute; top: 50%; height: 8px; margin-top: -4px; } .ck .bl .bar i { left: 0; border-radius: 4px; background: var(--k3); } .ck .bl .bar em { position: absolute; left: 0; right: 0; top: 50%; height: 8px; margin-top: -4px; border-radius: 4px; background: var(--kc); }
.ck .bl .bar u { position: absolute; left: 38.5%; top: 0; bottom: 0; width: 1px; background: var(--kb); } .ck .bl .r:first-child .bar u { top: calc(50% - 9px); } .ck .bl .r:last-child .bar u { bottom: calc(50% - 9px); }
.ck .bl .low .bar i { background: var(--amber); border-radius: 4px 0 0 4px; } .ck .bl .low .bar s { border-radius: 0 4px 4px 0; box-shadow: inset 0 0 0 1.5px var(--amber); background: var(--kw); } .ck .bl .lo .bar i { background: var(--amber); }
/* 现场：一行一项——名字、近 10 分钟的小曲线、现在的值、限值；下面几项状态也是「名字 — 值」 */
.ck .sp3 { flex: 1; min-height: 0; display: flex; flex-direction: column; padding: 0 16px 6px; }
.ck .sp3 .r, .ck .sp3 .s2 { flex: 1; min-height: 26px; max-height: 68px; border-top: 1px solid var(--line-soft); font-size: 12.5px; white-space: nowrap; } .ck .sp3 > :first-child { border-top: 0; }
.ck .sp3 .r { display: grid; grid-template-columns: 72px minmax(0, 1fr) auto 50px; align-items: center; column-gap: 10px; } .ck .sp3 .r > span:first-child { overflow: hidden; text-overflow: ellipsis; }
.ck .sp3 .r b, .ck .sp3 .s2 b { text-align: right; font: 600 12.5px var(--mono); word-spacing: -.32em; } .ck .sp3 .r small { text-align: right; font: 500 11px var(--mono); word-spacing: -.32em; color: var(--muted); } .ck .sp3 b.w { color: var(--amber); } .ck .sp3 b.r { color: var(--red); } .ck .sp3 b.x { color: var(--faint); }
.ck .sp3 svg { display: block; width: 100%; height: 20px; overflow: hidden; }
.ck .sp3 .s2 { display: grid; grid-template-columns: 1fr 1fr; align-items: stretch; } .ck .sp3 .s2 > div { display: flex; align-items: center; min-width: 0; } .ck .sp3 .s2 span { color: var(--text); } .ck .sp3 .s2 b { margin-left: auto; }
.ck .sp3 .s2 > div:first-child { padding-right: 14px; } .ck .sp3 .s2 > div + div { padding-left: 14px; border-left: 1px solid var(--line-soft); }
/* 右面板有多少东西就多高（最多到底）：物料没登记、没设报警限值时内容少，不把面板撑满留一大块空 */
.ck .wm > .wp.fitc { align-self: start; max-height: 100%; } .ck .fitc .ws.f1 { flex: 0 1 auto; } .ck .fitc .bl, .ck .fitc .sp3 { flex: 0 1 auto; }
.ck .fitc .bl .r { flex: 0 1 44px; } .ck .fitc .sp3 .r, .ck .fitc .sp3 .s2 { flex: 0 1 46px; }
/* 中间下面那条：流程走到哪一步 */
.ck .fitw.tl { flex: none; height: 62px; margin: 0 16px 10px; }
.ck .halo { animation: ck-halo 2s ease-out infinite; transform-box: fill-box; transform-origin: center; } @keyframes ck-halo { 0% { transform: scale(.6); opacity: .45; } 100% { transform: scale(1.7); opacity: 0; } }
@media (prefers-reduced-motion: reduce) { .ck .halo { animation: none; opacity: .2; } }
`;
