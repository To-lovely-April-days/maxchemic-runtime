import { useEffect, useState, useSyncExternalStore } from "react";
import { api } from "../api/rest";
import { useLive } from "../api/live";
import { hashQuery } from "../app/router";
import { css } from "../design/css";
import { t as tt } from "../i18n";
import { Compare, MAX_RUNS } from "./data/Compare";
import { Together } from "./data/Together";

/**
 * 数据页（画板 Helm-Data「一起看」、Helm-DataCompare「两次运行对比」）。
 * #/data?run=<运行编号>&f=<字段,…>：一次运行；#/data?compare=<编号,编号>&f=…：几次运行对比（最多 4 次）。
 * 什么都没带：有在跑的看在跑的，没有就看最近的一次。
 * 看的都是运行期间记下的读数（历史实验那一套记录），不是设备现在的读数。
 */
export function Data() {
  const hash = useSyncExternalStore(
    (l) => { window.addEventListener("hashchange", l); return () => window.removeEventListener("hashchange", l); },
    () => location.hash,
  );
  const q = hashQuery();
  void hash;
  const run = q.get("run");
  const compare = (q.get("compare") ?? "").split(",").map((x) => x.trim()).filter(Boolean).filter((x, i, a) => a.indexOf(x) === i).slice(0, MAX_RUNS);
  const fields = q.get("f")?.split(",").filter(Boolean) ?? null;

  const liveRun = useLive((s) => s.run);
  const [latest, setLatest] = useState<string | null | undefined>(undefined);
  const [err, setErr] = useState<string | null>(null);
  const need = !run && !compare.length;
  useEffect(() => {
    if (!need || liveRun) return;
    api.experiments({ limit: 1 }).then((p) => setLatest(p.items[0]?.runId ?? null), (x) => setErr(x instanceof Error ? x.message : String(x)));
  }, [need, liveRun]);

  if (compare.length) return <Compare key={compare.join(",")} runIds={compare} initial={fields} />;
  const id = run ?? liveRun?.runId ?? latest;
  if (id) return <Together key={id} runId={id} initial={fields} />;
  return (
    <main className="page" style={css("flex: 1 1 auto; min-height: 0")}>
      <section className="card" style={css("flex: 1; display: flex; flex-direction: column; align-items: center; justify-content: center; gap: 6px; color: var(--muted)")}>
        <span className="ms line" aria-hidden="true" style={css("font-size: 32px; color: var(--faint)")}>{"monitoring"}</span>
        {err ? tt("运行记录取不到：") + err
          : latest === null ? tt("还没有运行记录：跑一次流程以后，这里能看运行期间记下的读数")
          : tt("在取运行记录…")}
      </section>
    </main>
  );
}
