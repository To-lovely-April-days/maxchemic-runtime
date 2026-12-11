import { useCallback, useEffect, useState } from "react";
import { api } from "../api/rest";
import type { KineticsDto } from "../api/types";
import { useControl } from "../app/control";
import { P } from "../app/permissions";
import { css } from "../design/css";
import { t as tt } from "../i18n";
import { whenAt } from "../app/format";
import { DataTab } from "./kinetics/DataTab";
import { FitTab } from "./kinetics/FitTab";
import { SafetyTab } from "./kinetics/SafetyTab";
import { ImportDialog } from "./kinetics/ImportDialog";
import { MODEL_NAME, SegPick, STOESSEL } from "./kinetics/ui";

/**
 * 反应动力学和热安全（#/kinetics，docs/architecture/动力学和热安全.md，画板 Helm-KinData / KinImport / KinFit / KinSafety）。
 * 导入通用表格（时间、温度、热流）→ 选积分的段和基线 → 几个温度一起拟合零级 / N 级 → 算绝热温升、MTSR、TD24、TMRad、危险度分级。
 * 拟合和安全参数在 Python 服务（services/doe，scipy）里算；没开时页面照常看数据，算的按钮报原因。
 */
type Tab = "data" | "fit" | "safety";

export function Kinetics() {
  const control = useControl();
  const why = control.whyFor(P.KineticsEdit);
  const [k, setK] = useState<KineticsDto | null>(null);
  const [err, setErr] = useState<string | null>(null);
  const [tab, setTab] = useState<Tab>(() => {
    try { const v = sessionStorage.getItem("kin.tab"); return v === "fit" || v === "safety" ? v : "data"; } catch { return "data"; }
  });
  const pick = (t: Tab) => { setTab(t); try { sessionStorage.setItem("kin.tab", t); } catch { /* 不记也行 */ } };
  const [sel, setSel] = useState<string | null>(null);
  const [importing, setImporting] = useState(false);

  const load = useCallback(() => {
    api.kinetics().then((x) => { setK(x); setErr(null); }, (e: Error) => setErr(e.message));
  }, []);
  useEffect(() => { load(); }, [load]);

  const template = () => {
    const blob = new Blob(["﻿time_s,Tr_C,q_Wkg\n"], { type: "text/csv;charset=utf-8" });
    const a = document.createElement("a");
    a.href = URL.createObjectURL(blob);
    a.download = "动力学数据模板.csv";
    a.click();
    URL.revokeObjectURL(a.href);
  };

  const ds = k?.datasets ?? [];
  const status = tab === "data"
    ? <span className="muted" style={css("font-size: 12px")}>{ds.length ? tt(`${ds.length} 组数据`) + (k?.fit ? tt(` · 上次拟合 ${whenAt(k.fit.at)}`) : "") : tt("还没有数据")}</span>
    : tab === "fit"
      ? (k?.fit ? <span className="muted" style={css("font-size: 12px")}>{`${tt(MODEL_NAME[k.fit.model])} · R² ${k.fit.r2.toFixed(3)} · ${whenAt(k.fit.at)}`}</span>
        : <span className="muted" style={css("font-size: 12px")}>{tt("还没拟合")}</span>)
      : k?.safety ? (
        <>
          {k.safety.stoessel != null ? <span style={css(`font-size: 13px; font-weight: 600; color: ${STOESSEL[k.safety.stoessel][1]}`)}>{tt(`危险度 ${k.safety.stoessel} 级`)}</span> : null}
          <span className="muted" style={css("font-size: 12px")}>{`MTSR ${k.safety.mtsrC.toFixed(0)} ℃ · ΔTad ${k.safety.dTadK.toFixed(0)} K`}</span>
        </>
      ) : <span className="muted" style={css("font-size: 12px")}>{tt("还没算")}</span>;

  return (
    <main className="page" style={css("flex: 1 1 auto; min-height: 0; position: relative")}>
      <section className="card" style={css("display: flex; align-items: center; gap: 16px; flex: none")}>
        <SegPick value={tab} onPick={pick} size={13} options={[["data", "数据"], ["fit", "拟合"], ["safety", "安全参数"]]} />
        <span style={css("width: 1px; height: 28px; background: var(--line)")}></span>
        <div style={css("min-width: 0")}>
          <div className="muted" style={css("font-size: 11px")}>{tt("动力学和热安全")}</div>
          <div style={css("display: flex; align-items: baseline; gap: 10px; flex-wrap: wrap")}>
            <span style={css("font-size: 20px; font-weight: 700")}>{tt("反应动力学")}</span>
            {status}
          </div>
        </div>
        <span style={css("flex: 1")}></span>
        {tab === "data" ? (
          <>
            <button type="button" className="btn line" onClick={template} title={tt("通用格式：时间、温度、热流三列，第一行是表头")}>
              <span className="ms" aria-hidden="true" style={css("font-size: 18px;")}>{"download"}</span>{tt("下载表格模板")}
            </button>
            <button type="button" className="btn primary" style={css(`background: var(--text); ${why ? "opacity: .5" : ""}`)} disabled={!!why} title={why ? tt(why) : undefined} onClick={() => setImporting(true)}>
              <span className="ms" aria-hidden="true" style={css("font-size: 18px;")}>{why ? "lock" : "upload_file"}</span>{tt("导入表格")}
            </button>
          </>
        ) : null}
      </section>
      {err ? <div className="check err" style={css("flex: none")}><span className="ms" aria-hidden="true">{"error"}</span><span>{tt("读不到：") + err}</span></div> : null}
      {!k ? <div className="muted" style={css("padding: 20px")}>{err ? "" : tt("正在读…")}</div>
        : tab === "data" ? <DataTab k={k} sel={sel} setSel={setSel} why={why} reload={load} onImport={() => setImporting(true)} onFit={() => pick("fit")} />
          : tab === "fit" ? <FitTab k={k} why={why} reload={load} onSafety={() => pick("safety")} />
            : <SafetyTab k={k} why={why} reload={load} />}
      {importing ? <ImportDialog onClose={() => setImporting(false)} onDone={(id) => { setImporting(false); setSel(id); pick("data"); load(); }} /> : null}
    </main>
  );
}
