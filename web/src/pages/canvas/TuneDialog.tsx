import { useEffect, useRef, useState, type ReactNode } from "react";
import { css } from "../../design/css";
import { t as tt } from "../../i18n";
import { api, ApiError } from "../../api/rest";
import type { LoopIdentifyResultDto, LoopPidDto, LoopProcessModelDto, LoopSimulationDto, LoopStepTestStatusDto, LoopSuggestResultDto } from "../../api/types";
import type { LoopView } from "../../canvas/loops";

/**
 * 回路「帮我调参数」（设计稿 docs/design/loop/帮我调参数）：
 * ① 先看设备是怎么响应的：现在试一下（把输出从一个数改到另一个数，记下测量怎么变，试完写回去），或者拿历史里的一段；
 * ② Runtime 从这段数据算出设备怎么响应（三句大白话 + 模型和实际对得上多少）；
 * ③ 按模型给一组建议的比例 / 积分 / 微分，并且仿真「目标改一下」现在的参数和建议的参数各会怎么走。
 * 只给建议：点「把建议的填进回路」才填，填了还要保存、重新部署才生效。算的都在 Runtime（LoopTuning），这里只管问和画。
 */
type Speed = "steady" | "normal" | "fast";

function message(e: unknown) {
  return e instanceof ApiError || e instanceof Error ? e.message : String(e);
}

/** 给人看的数：三位有效数字 */
function nice(v: number | null | undefined): string {
  if (v == null || !Number.isFinite(v)) return "—";
  if (v === 0) return "0";
  const a = Math.abs(v);
  return a >= 100 ? v.toFixed(0) : a >= 10 ? v.toFixed(1) : a >= 1 ? v.toFixed(2) : String(Number(v.toPrecision(2)));
}

function span(seconds: number | null | undefined): string {
  if (seconds == null) return "—";
  const s = Math.round(seconds);
  return s < 60 ? `${s} s` : `${Math.floor(s / 60)} min${s % 60 ? ` ${s % 60} s` : ""}`;
}

type Series = { values: number[]; color: string; dash?: string; width?: number };

/** 几条线画在一个框里，共用一个纵轴（按所有线的最小最大值撑满）。 */
function Lines({ series, height = 118, title }: { series: Series[]; height?: number; title: string }) {
  const all = series.flatMap((s) => s.values).filter((v) => Number.isFinite(v));
  if (all.length < 2) return <div style={{ ...css("display: flex; align-items: center; justify-content: center; font-size: 12px; color: var(--faint)"), height }}>{tt("还没有数据")}</div>;
  let lo = Math.min(...all), hi = Math.max(...all);
  if (hi - lo < 1e-9) { lo -= 1; hi += 1; }
  const pad = (hi - lo) * 0.08;
  lo -= pad; hi += pad;
  const W = 400;
  const points = (a: number[]) => a.map((y, i) => `${((i / Math.max(1, a.length - 1)) * W).toFixed(1)},${(height - ((y - lo) / (hi - lo)) * height).toFixed(1)}`).join(" ");
  return (
    <svg viewBox={`0 0 ${W} ${height}`} preserveAspectRatio="none" style={{ width: "100%", height, display: "block" }} role="img">
      <title>{title}</title>
      {series.map((s, i) => s.values.length > 1 ? (
        <polyline key={i} points={points(s.values)} fill="none" vectorEffect="non-scaling-stroke" style={{ stroke: s.color, strokeWidth: s.width ?? 1.5, strokeDasharray: s.dash }} />
      ) : null)}
    </svg>
  );
}

function Legend({ items, right }: { items: { label: string; color: string; dash?: boolean }[]; right?: string }) {
  return (
    <div style={css("display: flex; gap: 14px; font-size: 11px; color: var(--muted); margin-top: 4px; align-items: center")}>
      {items.map((it) => (
        <span key={it.label} style={css("display: inline-flex; align-items: center; gap: 5px")}>
          <i style={{ display: "inline-block", width: 16, height: 0, borderTop: `2px ${it.dash ? "dashed" : "solid"} ${it.color}` }}></i>{it.label}
        </span>
      ))}
      {right ? <span className="mono" style={css("margin-left: auto")}>{right}</span> : null}
    </div>
  );
}

const FIELD = "height: 30px; border-radius: 8px; box-shadow: inset 0 0 0 1px var(--edge); background: #fff; padding: 0 8px; font-size: 12px; box-sizing: border-box; display: inline-flex; align-items: center";

function NumIn({ value, onChange, label, width = 64, placeholder }: { value: string; onChange: (v: string) => void; label: string; width?: number; placeholder?: string }) {
  return (
    <span style={{ ...css(FIELD), width }}>
      <input value={value} aria-label={label} placeholder={placeholder} inputMode="decimal" onChange={(e) => onChange(e.target.value)} onKeyDown={(e) => e.stopPropagation()}
        style={css("font-family: var(--mono); font-weight: 600; font-size: 12px; width: 100%; min-width: 0; text-align: right; border: 0; outline: 0; background: transparent; padding: 0")} />
    </span>
  );
}

function SegPick<T extends string>({ value, options, onChange }: { value: T; options: { value: T; label: string; disabled?: boolean; title?: string }[]; onChange: (v: T) => void }) {
  return (
    <div className="seg" style={css("display: flex; font-size: 12px")}>
      {options.map((o) => (
        <button key={o.value} type="button" className={o.value === value ? "on" : ""} disabled={o.disabled} title={o.title} aria-pressed={o.value === value}
          style={css(o.value === value ? "flex: 1; background: var(--text); color: #fff; box-shadow: none" : "flex: 1")} onClick={() => o.value !== value && onChange(o.value)}>{tt(o.label)}</button>
      ))}
    </div>
  );
}

function Head({ n, children }: { n: number; children: ReactNode }) {
  return (
    <div style={css("font-size: 13px; font-weight: 600; display: flex; align-items: center; gap: 8px; margin-bottom: 8px")}>
      <span className="mono" style={css("width: 20px; height: 20px; border-radius: 50%; background: var(--ind); color: #fff; font-size: 11px; display: inline-flex; align-items: center; justify-content: center")}>{n}</span>
      {children}
    </div>
  );
}

function KV({ k, children }: { k: string; children: ReactNode }) {
  return (
    <div style={css("display: flex; justify-content: space-between; align-items: baseline; gap: 12px; padding: 6px 0; border-bottom: 1px solid var(--line-soft); font-size: 12.5px")}>
      <span style={css("color: var(--muted)")}>{k}</span><span className="mono" style={css("white-space: nowrap")}>{children}</span>
    </div>
  );
}

export function TuneDialog({ loop, measureName, outputName, unit, outUnit, deployed, whyNot, onApply, onClose, mpcWhy, onUseModel }: {
  /** 这台机器现在用不了 MPC 的原因；能用是 null */
  mpcWhy: string | null;
  /** 「用这个模型做 MPC」：把模型存到回路上，算法换成 MPC */
  onUseModel: (model: LoopProcessModelDto) => void;
  loop: LoopView;
  /** 「碳化硅微反应器#1 背压压力」「精睿柱塞泵#1 流量」这样的说法，和它们的单位 */
  measureName: string; outputName: string; unit: string; outUnit: string;
  /** 这个项目部署着（设备连着、读数是活的）才能试 */
  deployed: boolean;
  /** 现在不能往设备写的原因（没有控制权之类）；能写是 null */
  whyNot: string | null;
  onApply: (pid: LoopPidDto) => void; onClose: () => void;
}) {
  const [source, setSource] = useState<"test" | "history">("test");
  const [from, setFrom] = useState("");
  const [to, setTo] = useState("");
  const [seconds, setSeconds] = useState("");
  const [minutes, setMinutes] = useState<"10" | "30" | "60">("30");
  const [test, setTest] = useState<LoopStepTestStatusDto | null>(null);
  const [history, setHistory] = useState<LoopIdentifyResultDto | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [speed, setSpeed] = useState<Speed>("normal");
  const [simFrom, setSimFrom] = useState("");
  const [simTo, setSimTo] = useState("");
  const [suggest, setSuggest] = useState<LoopSuggestResultDto | null>(null);
  const [suggestError, setSuggestError] = useState<string | null>(null);

  // 这个回路的测试才算数（Runtime 同一时间只做一个，可能是别的回路的）
  const mine = (s: LoopStepTestStatusDto | null | undefined) =>
    s && s.request.measureTag === loop.measureTag && s.request.outputDeviceId === loop.outputDeviceId && s.request.outputCommand === loop.outputCommand ? s : null;
  const running = test?.state === "running";

  // 打开时看一眼有没有这个回路的测试（正在做的接着看，做完的直接用结果）；在做的时候每秒问一次
  useEffect(() => {
    let alive = true;
    api.loopStepTest().then((s) => { if (alive) setTest(mine(s)); }, () => { /* 读不出来：当没做过 */ });
    return () => { alive = false; };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  useEffect(() => {
    if (!running) return;
    const timer = setInterval(() => { api.loopStepTest().then((s) => setTest(mine(s)), () => {}); }, 1000);
    return () => clearInterval(timer);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [running]);

  const result = source === "test" ? test?.result ?? null : history;
  const model = result?.model ?? null;
  const usable = !!model && !result?.why;

  // 有了能用的模型：仿真里的目标先用这段数据开头和结尾的测量（真数），人可以改
  const seeded = useRef<LoopIdentifyResultDto | null>(null);
  useEffect(() => {
    if (!usable || !result || seeded.current === result) return;
    seeded.current = result;
    setSimFrom(nice(result.measured[0]));
    setSimTo(nice(result.measured[result.measured.length - 1]));
  }, [usable, result]);

  // 建议的参数和仿真：模型、想要多快、目标一变就重算
  const a = Number(simFrom), b = Number(simTo);
  const simOk = usable && simFrom.trim() !== "" && simTo.trim() !== "" && Number.isFinite(a) && Number.isFinite(b) && a !== b;
  useEffect(() => {
    if (!simOk || !model) { setSuggest(null); return; }
    let alive = true;
    setSuggestError(null);
    api.loopSuggest({
      model, speed, current: { kp: loop.kp ?? 0, ki: loop.ki ?? 0, kd: loop.kd ?? 0, reverse: loop.reverse },
      from: a, to: b, periodSeconds: loop.period ?? 1, outputMin: loop.outMin ?? -1e9, outputMax: loop.outMax ?? 1e9, maxStep: loop.maxStep,
    }).then((r) => { if (alive) setSuggest(r); }, (e) => { if (alive) { setSuggest(null); setSuggestError(message(e)); } });
    return () => { alive = false; };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [simOk, model, speed, a, b]);

  // MPC 的仿真：真的去问 Runtime 旁边的 MPC 小程序，要一两秒，所以等人停手半秒再算
  const [mpcSim, setMpcSim] = useState<LoopSimulationDto | null>(null);
  const [mpcSimError, setMpcSimError] = useState<string | null>(null);
  const rangeOk = loop.outMin != null && loop.outMax != null && loop.outMin < loop.outMax;
  useEffect(() => {
    setMpcSim(null);
    setMpcSimError(null);
    if (!simOk || !model || mpcWhy || !rangeOk) return;
    let alive = true;
    const timer = setTimeout(() => {
      api.loopSimulateMpc({
        model, from: a, to: b, periodSeconds: loop.period ?? 1, outputMin: loop.outMin!, outputMax: loop.outMax!, maxStep: loop.maxStep,
        weight: loop.mpcWeight, horizonSeconds: loop.mpcHorizon, measuredMin: loop.measuredMin, measuredMax: loop.measuredMax,
      }).then((r) => { if (alive) setMpcSim(r); }, (e) => { if (alive) setMpcSimError(message(e)); });
    }, 500);
    return () => { alive = false; clearTimeout(timer); };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [simOk, model, a, b, mpcWhy, rangeOk]);

  // ---- 现在试一下 ----
  const f = Number(from), t = Number(to), secs = Number(seconds);
  const inRange = (v: number) => (loop.outMin == null || v >= loop.outMin) && (loop.outMax == null || v <= loop.outMax);
  const whyNoTest = !deployed ? "这个项目没部署，设备没连着。先部署"
    : whyNot ? whyNot
      : from.trim() === "" || to.trim() === "" || !Number.isFinite(f) || !Number.isFinite(t) ? "先填从多少改到多少"
        : f === t ? "两个数要不一样"
          : !inRange(f) || !inRange(t) ? `要在回路的输出范围 ${nice(loop.outMin)}–${nice(loop.outMax)} 里`
            : seconds.trim() === "" || !(secs >= 20 && secs <= 3600) ? "试多久填 20 到 3600 秒" : null;
  const startTest = async () => {
    setBusy(true);
    setError(null);
    try {
      setTest(await api.startLoopStepTest({
        measureTag: loop.measureTag, outputDeviceId: loop.outputDeviceId, outputCommand: loop.outputCommand, outputParameter: loop.outputParameter,
        from: f, to: t, seconds: secs, periodSeconds: loop.period ?? 1,
      }));
    } catch (e) {
      setError(message(e));
    } finally {
      setBusy(false);
    }
  };
  const cancelTest = async () => {
    try { setTest(mine(await api.cancelLoopStepTest()) ?? null); } catch (e) { setError(message(e)); }
  };
  const useHistory = async () => {
    setBusy(true);
    setError(null);
    try {
      setHistory(await api.loopIdentifyHistory(loop.measureTag, `loop.${loop.id}.output`, Number(minutes)));
    } catch (e) {
      setError(message(e));
    } finally {
      setBusy(false);
    }
  };

  const data = result && result.measured.length > 1 ? result : null;
  const cur = { kp: loop.kp ?? 0, ki: loop.ki ?? 0, kd: loop.kd ?? 0 };
  const sug = suggest?.suggested ?? null;
  const flips = !!sug && sug.reverse !== loop.reverse;

  return (
    <div className="scrim" style={css("position: fixed; z-index: 50; padding: 20px")} onPointerDown={(e) => { if (e.target === e.currentTarget && !running) onClose(); }}>
      <div role="dialog" aria-modal="true" aria-labelledby="tune-h" onPointerDown={(e) => e.stopPropagation()}
        style={css("width: 940px; max-width: calc(100vw - 40px); max-height: calc(100vh - 40px); background: #fff; border-radius: 12px; box-shadow: 0 24px 60px -20px rgba(16,24,40,.45), 0 0 0 1px rgba(16,24,40,.08); display: flex; flex-direction: column; overflow: hidden")}>
        <div style={css("display: flex; align-items: center; gap: 10px; padding: 14px 20px; border-bottom: 1px solid var(--line-soft); flex: none")}>
          <span className="ms" aria-hidden="true" style={css("font-size: 19px; color: var(--ind)")}>{"tune"}</span>
          <b id="tune-h" style={css("font-size: 15px; font-weight: 600; white-space: nowrap")}>{tt("帮我调参数")}</b>
          <span style={css("color: var(--muted); font-size: 12.5px; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; min-width: 0; flex: 1")}>
            {`${loop.name}${loop.tagNo ? " · " + loop.tagNo : ""} · 测 ${measureName} → 调 ${outputName}`}
          </span>
          <button type="button" aria-label={tt("关掉")} title={running ? tt("测试还在做。关掉窗口它会接着做完，做完把输出写回去") : tt("关掉")} style={css("display: inline-flex; color: var(--slate)")} onClick={onClose}>
            <span className="ms line" aria-hidden="true" style={css("font-size: 19px")}>{"close"}</span>
          </button>
        </div>

        <div style={css("display: flex; min-height: 0; flex: 1; overflow: auto")}>
          {/* ---- 左：设备是怎么响应的 ---- */}
          <div style={css("flex: 1; min-width: 0; padding: 16px 20px")}>
            <Head n={1}>{tt("先看设备是怎么响应的")}</Head>
            <SegPick value={source} onChange={setSource} options={[{ value: "test", label: "现在试一下", disabled: running }, { value: "history", label: "用历史里的一段", disabled: running }]} />
            {source === "test" ? (
              <>
                <div style={css("display: flex; align-items: center; gap: 8px; margin-top: 10px; font-size: 12.5px; flex-wrap: wrap")}>
                  <span style={css("color: var(--muted)")}>{`把${outputName.split(" ").pop() ?? "输出"}从`}</span>
                  <NumIn value={from} onChange={setFrom} label={tt("从多少")} />
                  <span style={css("color: var(--muted)")}>{tt("改到")}</span>
                  <NumIn value={to} onChange={setTo} label={tt("改到多少")} />
                  <span style={css("color: var(--muted)")}>{`${outUnit ? outUnit + "，" : ""}一共试`}</span>
                  <NumIn value={seconds} onChange={setSeconds} label={tt("试多久")} placeholder="120" />
                  <span style={css("color: var(--muted)")}>{"s"}</span>
                </div>
                <div style={css("display: flex; align-items: center; gap: 10px; margin-top: 10px")}>
                  {running ? (
                    <button type="button" className="btn line" style={css("height: 32px")} onClick={() => void cancelTest()}>
                      <span className="ms" aria-hidden="true" style={css("font-size: 16px")}>{"stop"}</span>{tt("不试了，写回去")}
                    </button>
                  ) : (
                    <button type="button" className="btn line" style={css("height: 32px")} disabled={busy || !!whyNoTest} title={whyNoTest ? tt(whyNoTest) : tt("会真的往设备写。先写成起点等一小会儿，再改到终点，到时间写回起点")} onClick={() => void startTest()}>
                      <span className="ms" aria-hidden="true" style={css("font-size: 16px")}>{"play_arrow"}</span>{test ? tt("再试一次") : tt("开始试")}
                    </button>
                  )}
                  <span style={css("font-size: 11.5px; color: var(--muted); line-height: 1.5; flex: 1")}>
                    {running ? `正在试 · ${span(test!.elapsedSeconds)} / ${span(test!.totalSeconds)}` : whyNoTest ? tt(whyNoTest) : tt("会真的往设备写，人要在旁边看着。到时间自动写回起点。")}
                  </span>
                </div>
              </>
            ) : (
              <div style={css("display: flex; align-items: center; gap: 10px; margin-top: 10px; font-size: 12.5px")}>
                <span style={css("color: var(--muted)")}>{tt("最近")}</span>
                <div style={css("width: 190px")}><SegPick value={minutes} onChange={setMinutes} options={[{ value: "10", label: "10 min" }, { value: "30", label: "30 min" }, { value: "60", label: "1 h" }]} /></div>
                <button type="button" className="btn line" style={css("height: 32px")} disabled={busy} onClick={() => void useHistory()}>{busy ? tt("正在算…") : tt("用这一段")}</button>
                <span style={css("font-size: 11.5px; color: var(--muted); flex: 1; line-height: 1.5")}>{tt("回路调过才有输出的记录；中间目标要改过，才看得出规律。")}</span>
              </div>
            )}
            {error ? <div role="alert" style={css("font-size: 12px; color: var(--red); margin-top: 8px; line-height: 1.5")}>{error}</div> : null}

            <div style={css("border-radius: 10px; box-shadow: inset 0 0 0 1px var(--line); padding: 8px 10px 6px; margin: 10px 0 4px")}>
              <Lines title={tt("测量：实际和模型")} series={data ? [{ values: data.measured, color: "#9AA1AC", width: 1.2 }, ...(data.modelled ? [{ values: data.modelled, color: "var(--ind)", dash: "6 4", width: 1.8 }] : [])] : []} />
              {data ? <div style={css("border-top: 1px solid var(--line-soft); margin-top: 4px; padding-top: 4px")}><Lines title={tt("输出")} height={26} series={[{ values: data.output, color: "#0E7C86", width: 1.6 }]} /></div> : null}
              <Legend items={[{ label: `${unit ? "测量（" + unit + "）" : "测量"}`, color: "#9AA1AC" }, ...(data?.modelled ? [{ label: tt("模型"), color: "var(--ind)", dash: true }] : []), { label: `${outUnit ? "输出（" + outUnit + "）" : "输出"}`, color: "#0E7C86" }]}
                right={data ? span(data.stepSeconds * (data.measured.length - 1)) : undefined} />
            </div>
            {source === "test" && test && !running ? (
              <div style={{ ...css("display: flex; align-items: flex-start; gap: 6px; font-size: 12px; margin: 8px 0 2px; line-height: 1.5"), color: test.state === "done" && test.restored ? "var(--green)" : test.restored ? "var(--muted)" : "var(--red)" }}>
                <span className="ms" aria-hidden="true" style={css("font-size: 15px; margin-top: 1px")}>{test.state === "done" && test.restored ? "check_circle" : test.restored ? "info" : "error"}</span>
                <span>{`${test.state === "done" ? "试完了" : test.state === "cancelled" ? "取消了" : "没试成"}${test.message && test.state !== "cancelled" ? "：" + test.message : ""}${test.restored ? ` · 输出已经写回 ${nice(test.request.from)}${outUnit ? " " + outUnit : ""}` : ""}`}</span>
              </div>
            ) : null}

            <div style={css("margin-top: 12px")}><Head n={2}>{tt("算出来设备是这样的")}</Head></div>
            {model ? (
              <>
                <KV k={`输出每加 1${outUnit ? " " + outUnit : ""}，测量最后${model.gain >= 0 ? "升" : "降"}`}>{`${nice(Math.abs(model.gain))}${unit ? " " + unit : ""}`}</KV>
                <KV k={tt("变到位大概要")}>{span(model.timeConstantSeconds * 3)}</KV>
                <KV k={tt("改了以后过多久才开始动")}>{span(model.delaySeconds)}</KV>
                <KV k={tt("模型和实际对得上多少")}><span style={{ color: result?.why ? "var(--red)" : undefined }}>{`${nice(model.fitPercent)} %`}</span></KV>
              </>
            ) : null}
            {result?.why ? <div style={css("font-size: 12px; color: var(--amber); line-height: 1.55; margin-top: 8px")}>{result.why}</div>
              : !model ? <div style={css("font-size: 12px; color: var(--faint); line-height: 1.55")}>{running ? tt("试完以后在这里算。") : tt("还没有数据。先在上面试一下，或者用历史里的一段。")}</div> : null}
          </div>

          {/* ---- 右：建议的参数 ---- */}
          <div style={css("flex: 1; min-width: 0; padding: 16px 20px; border-left: 1px solid var(--line-soft)")}>
            <Head n={3}>{tt("建议的参数")}</Head>
            {!usable ? <div style={css("font-size: 12px; color: var(--faint); line-height: 1.55")}>{tt("左边算出设备怎么响应以后，这里给建议。")}</div> : (
              <>
                <div style={css("font-size: 12px; color: var(--muted); margin-bottom: 6px")}>{tt("想要多快？")}</div>
                <SegPick value={speed} onChange={setSpeed} options={[{ value: "steady", label: "稳一点" }, { value: "normal", label: "适中" }, { value: "fast", label: "快一点" }]} />
                <table style={css("width: 100%; border-collapse: collapse; font-size: 12.5px; margin-top: 10px")}>
                  <thead><tr>{["", "现在的", "建议的"].map((h, i) => <th key={i} style={css(`font-weight: 400; color: var(--muted); font-size: 11.5px; padding: 4px 0; text-align: ${i ? "right" : "left"}`)}>{tt(h)}</th>)}</tr></thead>
                  <tbody>
                    {([["比例", cur.kp, sug?.kp], ["积分", cur.ki, sug?.ki], ["微分", cur.kd, sug?.kd]] as const).map(([k, now, next]) => (
                      <tr key={k}>
                        <td style={css("padding: 6px 0; border-top: 1px solid var(--line-soft); color: var(--muted)")}>{tt(k)}</td>
                        <td className="mono" style={css("padding: 6px 0; border-top: 1px solid var(--line-soft); text-align: right")}>{nice(now)}</td>
                        <td className="mono" style={css("padding: 6px 0; border-top: 1px solid var(--line-soft); text-align: right; font-weight: 600; color: var(--ind)")}>{nice(next)}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
                {flips ? <div style={css("font-size: 12px; color: var(--amber); line-height: 1.5; margin-top: 6px")}>{`这台设备输出加大、测量反而${model!.gain < 0 ? "降" : "升"}：方向要改成「测得比目标高时${sug!.reverse ? "加大" : "减小"}输出」，填进去时一起改。`}</div> : null}

                <div style={css("display: flex; align-items: center; gap: 8px; font-size: 12px; color: var(--muted); margin: 14px 0 0; flex-wrap: wrap")}>
                  {tt("目标从")}<NumIn value={simFrom} onChange={setSimFrom} label={tt("仿真里目标从多少")} width={58} />
                  {tt("改到")}<NumIn value={simTo} onChange={setSimTo} label={tt("仿真里目标改到多少")} width={58} />
                  {`${unit ? unit + "，" : ""}按模型算会是这样：`}
                </div>
                <div style={css("border-radius: 10px; box-shadow: inset 0 0 0 1px var(--line); padding: 8px 10px 6px; margin: 8px 0 4px")}>
                  <Lines title={tt("仿真：现在的参数和建议的参数")} height={128}
                    series={suggest ? [
                      { values: suggest.withSuggested.measured.map((_, i) => (i < Math.max(1, Math.floor(suggest.withSuggested.measured.length / 15)) ? a : b)), color: "#9AA1AC", dash: "4 3", width: 1 },
                      { values: suggest.withCurrent.measured, color: "#B5BBC6", width: 1.5 },
                      { values: suggest.withSuggested.measured, color: "var(--ind)", width: 1.9 },
                      // MPC 那条点数少（最多 400 个）：按时间对齐到同一个横轴上
                      ...(mpcSim ? [{ values: suggest.withSuggested.measured.map((_, i) => mpcSim.measured[Math.min(mpcSim.measured.length - 1, Math.round((i * suggest.withSuggested.stepSeconds) / mpcSim.stepSeconds))]).filter((_, i) => i * suggest.withSuggested.stepSeconds <= (mpcSim.measured.length - 1) * mpcSim.stepSeconds), color: "#0E7C86", width: 1.9 }] : []),
                    ] : []} />
                  <Legend items={[{ label: tt("目标"), color: "#9AA1AC", dash: true }, { label: tt("现在的参数"), color: "#B5BBC6" }, { label: tt("建议的参数"), color: "var(--ind)" }, ...(mpcSim ? [{ label: "MPC", color: "#0E7C86" }] : [])]}
                    right={suggest ? span(suggest.withSuggested.stepSeconds * (suggest.withSuggested.measured.length - 1)) : undefined} />
                </div>
                {suggestError ? <div role="alert" style={css("font-size: 12px; color: var(--red)")}>{`没算出来：${suggestError}`}</div> : null}
                {mpcSim ? (
                  <div style={css("font-size: 12px; color: var(--muted); line-height: 1.5; margin: 2px 0 6px")}>
                    <b style={css("color: #0E7C86; font-weight: 600")}>{"MPC"}</b>
                    {`：到目标附近 ${mpcSim.settleSeconds == null ? "这段时间里没稳住" : span(mpcSim.settleSeconds)}，${mpcSim.overshoot > Math.abs(b - a) * 0.01 ? `最多冲过头 ${nice(mpcSim.overshoot)}${unit ? " " + unit : ""}` : "不冲过头"}`}
                  </div>
                ) : mpcSimError ? <div style={css("font-size: 12px; color: var(--amber); line-height: 1.5")}>{`MPC 的曲线没算出来：${mpcSimError}`}</div>
                  : mpcWhy ? <div style={css("font-size: 11.5px; color: var(--faint); line-height: 1.5")}>{`这台机器现在用不了 MPC（${mpcWhy}），只画 PID 的。`}</div>
                    : !rangeOk ? <div style={css("font-size: 11.5px; color: var(--faint)")}>{tt("回路的输出范围填了以后，这里再画一条 MPC 的。")}</div> : null}
                {suggest ? (
                  <table style={css("width: 100%; border-collapse: collapse; font-size: 12.5px")}>
                    <thead><tr>{["", "现在的", "建议的"].map((h, i) => <th key={i} style={css(`font-weight: 400; color: var(--muted); font-size: 11.5px; padding: 4px 0; text-align: ${i ? "right" : "left"}`)}>{tt(h)}</th>)}</tr></thead>
                    <tbody>
                      {([
                        ["到目标附近要多久", suggest.withCurrent.settleSeconds == null ? "这段时间里没稳住" : span(suggest.withCurrent.settleSeconds), suggest.withSuggested.settleSeconds == null ? "这段时间里没稳住" : span(suggest.withSuggested.settleSeconds)],
                        // 不到改动量 1 % 的不算冲过头
                        ["最多冲过头", ...[suggest.withCurrent, suggest.withSuggested].map((x) => (x.overshoot > Math.abs(b - a) * 0.01 ? `${nice(x.overshoot)}${unit ? " " + unit : ""}` : "不冲过头")) as [string, string]],
                      ] as const).map(([k, now, next]) => (
                        <tr key={k}>
                          <td style={css("padding: 6px 0; border-top: 1px solid var(--line-soft); color: var(--muted)")}>{tt(k)}</td>
                          <td className="mono" style={css("padding: 6px 0; border-top: 1px solid var(--line-soft); text-align: right")}>{now}</td>
                          <td className="mono" style={css("padding: 6px 0; border-top: 1px solid var(--line-soft); text-align: right; font-weight: 600")}>{next}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                ) : null}
              </>
            )}
          </div>
        </div>

        <div style={css("display: flex; align-items: center; gap: 10px; padding: 12px 20px; border-top: 1px solid var(--line-soft); flex: none")}>
          <span className="ms line" aria-hidden="true" style={css("font-size: 16px; color: var(--muted)")}>{"info"}</span>
          <span style={css("font-size: 12px; color: var(--muted); flex: 1; line-height: 1.5")}>{tt("这是按模型算的，真设备上会有出入。填进去以后要保存、重新部署才生效。")}</span>
          <button type="button" className="btn line" onClick={onClose}>{tt("不用了")}</button>
          <button type="button" className="btn line" disabled={!usable || !!mpcWhy} title={mpcWhy ? tt(mpcWhy) : usable ? tt("把左边算出来的模型存到回路上，算法换成 MPC（模型预测控制）") : tt("先算出设备怎么响应")} onClick={() => { if (model) onUseModel(model); }}>
            {tt("用这个模型做 MPC")}
          </button>
          <button type="button" className="btn primary" disabled={!sug} title={sug ? undefined : tt("先算出建议的参数")} onClick={() => { if (sug) onApply(sug); }}>
            <span className="ms" aria-hidden="true" style={css("font-size: 16px")}>{"check"}</span>{tt("把建议的填进回路")}
          </button>
        </div>
      </div>
    </div>
  );
}
