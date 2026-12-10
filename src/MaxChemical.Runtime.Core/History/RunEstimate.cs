using MaxChemical.Contracts;

namespace MaxChemical.Runtime.Core.History;

/// <summary>
/// 估一次运行大概要多久：同一个项目、同样是模拟或真实设备、以前做完了的最近 5 次，用时取中位数（含中间停的时间）。
/// 同一版流程做完过 2 次以上就只看这一版。一次都没有就不估（界面上不显示，不编一个数）。
/// </summary>
public static class RunEstimate
{
    public const int Take = 5;

    public static RunEstimateDto For(ExperimentDto run, IEnumerable<ExperimentDto> history)
    {
        if (run.ProjectId == null) return new RunEstimateDto(null, 0, false);
        var done = history.Where(e => e.RunId != run.RunId && e.ProjectId == run.ProjectId && e.Simulation == run.Simulation
                && e.State == nameof(FlowRunState.Completed) && e.DurationSeconds is > 0)
            .OrderByDescending(e => e.StartedAt).ToList();
        var same = done.Where(e => e.FlowVersion == run.FlowVersion && run.FlowVersion != null).ToList();
        var pick = (same.Count >= 2 ? same : done).Take(Take).Select(e => e.DurationSeconds!.Value).OrderBy(x => x).ToList();
        if (pick.Count == 0) return new RunEstimateDto(null, 0, false);
        var mid = pick.Count % 2 == 1 ? pick[pick.Count / 2] : (pick[pick.Count / 2 - 1] + pick[pick.Count / 2]) / 2;
        return new RunEstimateDto(Math.Round(mid, 1), pick.Count, same.Count >= 2);
    }
}
