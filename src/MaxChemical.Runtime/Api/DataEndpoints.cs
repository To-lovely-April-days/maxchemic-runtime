using MaxChemical.Contracts;
using MaxChemical.Runtime.Core.Flows;
using MaxChemical.Runtime.Core.History;

namespace MaxChemical.Runtime.Api;

/// <summary>
/// 数据页（画板 Helm-Data / Helm-DataCompare）：存过的字段组合、导出 CSV。
/// 读数本身用历史实验的接口取（/experiments/{id}/series，可以只取一段时间）。
/// </summary>
public static class DataEndpoints
{
    public const int MaxRuns = 4;

    public static IEndpointRouteBuilder MapDataEndpoints(this IEndpointRouteBuilder app)
    {
        var api = app.MapGroup("/api/v1/data");

        api.MapGet("/views", (DataViewStore views) =>
        {
            try { return Results.Ok(views.List()); }
            catch (FlowRuntimeException ex) { return Results.Problem(ex.Message, statusCode: ex.Status); }
        });

        api.MapPost("/views", (DataViewRequest body, HttpContext http, DataViewStore views) =>
        {
            try
            {
                var me = http.AuthSession();
                var v = views.Save(body, me?.DisplayName ?? "?", me?.UserId ?? "", CanManage(me));
                http.Target(v.Name);
                http.Change($"{v.Fields.Count} 个字段");
                return Results.Ok(v);
            }
            catch (FlowRuntimeException ex)
            {
                return Results.Problem(ex.Message, statusCode: ex.Status);
            }
        });

        api.MapDelete("/views/{id}", (string id, HttpContext http, DataViewStore views) =>
        {
            try
            {
                var me = http.AuthSession();
                var gone = views.Delete(id, me?.UserId ?? "", CanManage(me));
                if (gone == null) return Results.Problem("没有这一组（可能别人已经删了）", statusCode: 404);
                http.Target(gone.Name);
                return Results.Ok(gone);
            }
            catch (FlowRuntimeException ex)
            {
                return Results.Problem(ex.Message, statusCode: ex.Status);
            }
        });

        // 导出 CSV：全部的点，不抽稀
        api.MapPost("/export", async (DataExportRequest body, HttpContext http, HistoryWriter writer, HistoryRecorder recorder, CancellationToken ct) =>
        {
            var runIds = (body.Runs ?? Array.Empty<string>()).Where(r => !string.IsNullOrWhiteSpace(r)).Distinct().ToList();
            var keys = (body.Fields ?? Array.Empty<string>()).Where(f => !string.IsNullOrWhiteSpace(f)).Distinct().ToList();
            if (runIds.Count == 0) return Results.Problem("选一次运行", statusCode: 400);
            if (runIds.Count > MaxRuns) return Results.Problem($"最多一起导出 {MaxRuns} 次运行", statusCode: 400);
            if (keys.Count == 0) return Results.Problem("先勾几个字段", statusCode: 400);
            if (keys.Count > DataViewStore.MaxFields) return Results.Problem($"一次最多导出 {DataViewStore.MaxFields} 个字段", statusCode: 400);
            try
            {
                var runs = new List<DataExport.Run>();
                var total = 0;
                IResult TooMany() => Results.Problem($"点太多了（超过 {DataExport.MaxPoints:N0} 个）：少选几个字段，或者少比几次", statusCode: 400);
                foreach (var id in runIds)
                {
                    var d = await writer.Store.DetailAsync(id, ct);
                    if (d == null) return Results.Problem($"没有运行 {id} 的记录", statusCode: 404);
                    var e = recorder.Fix(recorder.Live(id) ?? d.Experiment);
                    var fields = new List<DataExport.Field>();
                    foreach (var key in keys)
                    {
                        if (key.StartsWith(DataExport.VarPrefix, StringComparison.Ordinal))
                        {
                            var pts = DataExport.VariablePoints(d, key[DataExport.VarPrefix.Length..], body.From, body.To);
                            if ((total += pts.Count) > DataExport.MaxPoints) return TooMany();
                            fields.Add(new DataExport.Field(key, DataExport.Label(d, key), null, pts));
                        }
                        else if (await writer.Store.SeriesAsync(id, key, 0, e.Simulation, ct, body.From, body.To) is { } h)
                        {
                            if ((total += h.Points.Count) > DataExport.MaxPoints) return TooMany();
                            fields.Add(new DataExport.Field(key, DataExport.Label(d, key), h.Unit,
                                h.Points.Select(p => (p.T, DataExport.Num(p.V))).ToList()));
                        }
                        else
                        {
                            fields.Add(new DataExport.Field(key, DataExport.Label(d, key), null, Array.Empty<(DateTimeOffset, string)>()));
                        }
                    }
                    runs.Add(new DataExport.Run(e, fields));
                }
                var first = runs[0].Experiment;
                http.Target(runs.Count == 1 ? $"{first.FlowName} · {first.RunId}" : string.Join("、", runs.Select(r => r.Experiment.RunId)));
                http.Change($"CSV · {keys.Count} 个字段");
                var name = runs.Count == 1
                    ? $"数据-{first.FlowName}-{first.StartedAt.ToLocalTime():yyyyMMdd-HHmm}.csv"
                    : $"数据对比-{runs.Count}次-{DateTime.Now:yyyyMMdd-HHmm}.csv";
                return Results.File(DataExport.Csv(runs), "text/csv; charset=utf-8", name);
            }
            catch (Exception ex) when (ex is System.Data.Common.DbException or InvalidOperationException or TimeoutException or IOException)
            {
                return Results.Problem($"实验记录现在查不了（{writer.Store.Where}）：{ex.Message}", statusCode: 503);
            }
        });

        return app;
    }

    /// <summary>工艺员、管理员能改、删别人存的组合；其他人只能改、删自己的。</summary>
    private static bool CanManage(MaxChemical.Runtime.Core.Accounts.SessionInfo? me) => me != null && me.Role >= UserRole.Engineer;
}
