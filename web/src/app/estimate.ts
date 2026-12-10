import { useEffect, useState } from "react";
import { api } from "../api/rest";
import type { FlowRunDto, RunEstimateDto } from "../api/types";
import { clock, duration } from "./format";

/**
 * 「预计做完」（运行页、大屏）：Runtime 按这个项目以前做完的几次给一个用时（中位数，含中间停的时间），
 * 这里减去这次已经过去的时间（同样含停的时间，两边算法一样）。没有可参考的、已经结束的不显示。
 * 取不到（库断了）一分钟后再取；取到了 5 分钟再取一次（这时候有别的运行做完了也跟上）。
 */
export function useFinishEstimate(run: FlowRunDto | null | undefined, now: number): { text: string; title: string; late: boolean } | null {
  const [est, setEst] = useState<RunEstimateDto | null>(null);
  const id = run && !run.endedAt ? run.runId : null;
  useEffect(() => {
    setEst(null);
    if (!id) return;
    let alive = true;
    let h = 0;
    const get = () => api.runEstimate(id).then(
      (x) => { if (alive) { setEst(x); h = window.setTimeout(get, 300_000); } },
      () => { if (alive) h = window.setTimeout(get, 60_000); });
    void get();
    return () => { alive = false; window.clearTimeout(h); };
  }, [id]);
  if (!run || run.endedAt || !est || est.seconds == null) return null;
  const done = Math.max(0, now - new Date(run.startedAt).getTime());
  const left = est.seconds * 1000 - done;
  const title = `按这个流程以前做完的 ${est.runs} 次${est.sameVersion ? "（同一版）" : ""}估的：一次约 ${duration(est.seconds * 1000)}（中位数，含中间停的时间），减去这次已经过去的时间。参数、循环次数不一样、这次停得久，都会差很多。`;
  const paused = run.state === "Paused" || run.state === "Pausing";
  if (left <= 0) return { text: "超过以往用时", title, late: true };
  if (paused) return { text: `停着 · 按以往还要约 ${duration(left)}`, title, late: false };
  return { text: clock(new Date(now + left).toISOString()), title, late: false };
}
