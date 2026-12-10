using System.Globalization;
using MaxChemical.Contracts;
using MaxChemical.Runtime.Core.Audit;
using MaxChemical.Runtime.Core.Flows;
using MaxChemical.Runtime.Core.History;

namespace MaxChemical.Runtime.Api;

/// <summary>
/// 历史实验（架构 4.7）：每一次运行、步骤、读数、变量、报警、备注，导出报告。登录了就能看；补备注要操作员以上。
/// 数据库查不了时回 503 和一句人话（流程照常跑，记录先记在本机，恢复后补写）。
/// </summary>
public static class HistoryEndpoints
{
    public static IEndpointRouteBuilder MapHistoryEndpoints(this IEndpointRouteBuilder app)
    {
        var api = app.MapGroup("/api/v1");

        api.MapGet("/history/status", (HistoryWriter writer) => writer.Status());

        // 列表：from / to 按开始时间（含 from、不含 to），flow 流程名，state 结果，who 谁开始的，q 搜运行编号 / 流程 / 人 / 说明
        api.MapGet("/experiments", (DateTimeOffset? from, DateTimeOffset? to, string? flow, string? state, string? who, string? q, int? offset, int? limit,
                HistoryWriter writer, HistoryRecorder recorder, CancellationToken ct) =>
            Db(writer, async () =>
            {
                var page = await writer.Store.ListAsync(new HistoryStore.Query(from, to, flow, state, who, q), offset ?? 0, limit ?? 50, ct);
                return Results.Ok(page with { Items = page.Items.Select(e => recorder.Fix(recorder.Live(e.RunId) ?? e)).ToList() });
            }));

        api.MapGet("/experiments/facets", (HistoryWriter writer, CancellationToken ct) =>
            Db(writer, async () => Results.Ok(await writer.Store.FacetsAsync(ct))));

        api.MapGet("/experiments/{id}", (string id, HistoryWriter writer, HistoryRecorder recorder, AuditLog audit, CancellationToken ct) =>
            Db(writer, async () => await Detail(id, writer, recorder, ct) is { } d ? Results.Ok(d) : Missing(id)));

        // 这次运行相关的操作（审计里对象写着这个运行编号的，含系统自己做的）
        api.MapGet("/experiments/{id}/operations", (string id, HistoryWriter writer, HistoryRecorder recorder, AuditLog audit, CancellationToken ct) =>
            Db(writer, async () =>
            {
                var e = recorder.Live(id) ?? await writer.Store.GetAsync(id, ct);
                return e == null ? Missing(id) : Results.Ok(Operations(audit, e));
            }));

        // 读数：tags 用逗号分开（设备ID.参数名），maxPoints 默认 800
        // from / to 选填：只取这一段（数据页看最近 10 min 时用）
        api.MapGet("/experiments/{id}/series", (string id, string? tags, int? maxPoints, DateTimeOffset? from, DateTimeOffset? to,
                HistoryWriter writer, HistoryRecorder recorder, CancellationToken ct) =>
            Db(writer, async () =>
            {
                var e = recorder.Live(id) ?? await writer.Store.GetAsync(id, ct);
                if (e == null) return Missing(id);
                var list = new List<TagHistoryDto>();
                foreach (var tag in (tags ?? "").Split(',', StringSplitOptions.RemoveEmptyEntries | StringSplitOptions.TrimEntries).Distinct().Take(32))
                    if (await writer.Store.SeriesAsync(id, tag, Math.Clamp(maxPoints ?? 800, 10, 20000), e.Simulation, ct, from, to, edges: true) is { } h)
                        list.Add(h);
                return Results.Ok(list);
            }));

        // 运行页刷新后用：每一步的记录 / 每一步最近一次的状态
        api.MapGet("/runs/{id}/nodes", (string id, HistoryWriter writer, HistoryRecorder recorder, CancellationToken ct) =>
            Db(writer, async () => Results.Ok(await recorder.NodesAsync(id, ct))));
        api.MapGet("/runs/{id}/nodes/latest", (string id, HistoryWriter writer, HistoryRecorder recorder, CancellationToken ct) =>
            Db(writer, async () => Results.Ok(await recorder.LatestAsync(id, ct))));

        // 补备注（运行记录本身不能改）
        api.MapPost("/experiments/{id}/notes", (string id, ExperimentNoteRequest body, HttpContext http, HistoryWriter writer, HistoryRecorder recorder, TimeProvider time, CancellationToken ct) =>
            Db(writer, async () =>
            {
                var text = body.Text?.Trim();
                if (string.IsNullOrEmpty(text)) return Problem(400, "备注不能是空的");
                if (text.Length > 2000) return Problem(400, "备注太长了（最多 2000 字）");
                var e = recorder.Live(id) ?? await writer.Store.GetAsync(id, ct);
                if (e == null) return Missing(id);
                http.Target($"{e.FlowName} · {e.RunId}");
                http.Change(text.Length > 60 ? text[..60] + "…" : text);
                var who = http.AuthSession()?.DisplayName ?? "?";
                return Results.Ok(await writer.Store.AddNoteAsync(id, text, who, time.GetLocalNow(), ct));
            }));

        // 导出报告：format=excel 直接回 .xlsx；format=pdf 回报告内容（界面排版、用浏览器打印成 PDF）。两种都带校验码、都记审计。
        api.MapPost("/experiments/{id}/report", (string id, ReportRequest body, HttpContext http, HistoryWriter writer, HistoryRecorder recorder, AuditLog audit,
                TimeProvider time, CancellationToken ct) =>
            Db(writer, async () =>
            {
                var format = (body.Format ?? "").ToLowerInvariant();
                if (format is not ("excel" or "pdf")) return Problem(400, "格式只能是 excel 或 pdf");
                var d = await Detail(id, writer, recorder, ct);
                if (d == null) return Missing(id);
                var e = d.Experiment;
                if (e.State is not (nameof(FlowRunState.Completed) or nameof(FlowRunState.Stopped) or nameof(FlowRunState.Error) or "Interrupted" or "Unknown"))
                    return Problem(409, "这次运行还没结束，结束以后才能导出报告");

                // 不指定就放记的笔数最多的 3 路（读数有变化才会多记）
                var tags = (body.Tags is { Count: > 0 } t ? t : d.Series.OrderByDescending(s => s.Points).Take(3).Select(s => s.Tag)).Distinct().Take(8).ToList();
                var curves = new List<TagHistoryDto>();
                if (body.Curves)
                    foreach (var tag in tags)
                        if (await writer.Store.SeriesAsync(id, tag, ExperimentReport.CurvePoints, e.Simulation, ct) is { } h) curves.Add(h);
                var ops = body.Operations || body.Audit ? Operations(audit, e) : Array.Empty<AuditEntryDto>();
                var who = http.AuthSession()?.DisplayName ?? "?";
                var report = new ReportDto(Guid.NewGuid().ToString("N")[..10], time.GetLocalNow(), who, "", body,
                    Trim(d, body), curves, ops);
                report = report with { Fingerprint = ExperimentReport.Fingerprint(report) };

                http.Target($"{e.FlowName} · {e.RunId}");
                http.Change($"{(format == "excel" ? "Excel" : "PDF")} · 校验码 {report.Fingerprint}");
                if (format == "pdf") return Results.Ok(report);

                var raw = new List<TagHistoryDto>();
                if (body.RawData)
                    foreach (var s in d.Series)
                        if (await writer.Store.SeriesAsync(id, s.Tag, 0, e.Simulation, ct) is { } h) raw.Add(h);
                var bytes = ExperimentReport.Excel(report, raw);
                http.Response.Headers["X-Report-Fingerprint"] = report.Fingerprint;
                var name = $"实验报告-{e.FlowName}-{e.StartedAt.ToLocalTime():yyyyMMdd-HHmm}.xlsx";
                return Results.File(bytes, "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet", name);
            }));

        return app;
    }

    /// <summary>只留选了的内容（没选的不进报告，也不进校验码）。</summary>
    private static ExperimentDetailDto Trim(ExperimentDetailDto d, ReportRequest o) => d with
    {
        Nodes = o.Steps ? d.Nodes : Array.Empty<NodeRecordDto>(),
        Variables = o.Steps ? d.Variables : Array.Empty<VariableRecordDto>(),
        Alarms = o.Alarms ? d.Alarms : Array.Empty<ExperimentAlarmDto>(),
        Experiment = o.Parameters ? d.Experiment : d.Experiment with { ParameterOverrides = new Dictionary<string, string>() },
    };

    private static async Task<ExperimentDetailDto?> Detail(string id, HistoryWriter writer, HistoryRecorder recorder, CancellationToken ct)
    {
        var live = recorder.Live(id);
        ExperimentDetailDto? d;
        try
        {
            d = await writer.Store.DetailAsync(id, ct);
        }
        catch (Exception ex) when (live != null && ex is System.Data.Common.DbException or InvalidOperationException or TimeoutException or IOException)
        {
            d = null;   // 数据库查不了，但这次运行还在内存里（正在跑的、刚跑完的）：先给内存里有的
        }
        if (d == null && live == null) return null;
        // 内存里的更新（库里可能还在队列里）：运行概要和步骤用内存的
        var nodes = live != null ? await recorder.NodesAsync(id, ct) : d!.Nodes;
        d ??= new ExperimentDetailDto(live!, Array.Empty<ExperimentDeviceDto>(), nodes, Array.Empty<VariableRecordDto>(),
            Array.Empty<ExperimentAlarmDto>(), Array.Empty<ExperimentNoteDto>(), Array.Empty<SeriesInfoDto>(), true);
        return d with { Experiment = recorder.Fix(live ?? d.Experiment), Nodes = nodes, Pending = writer.HasPending };
    }

    private static IReadOnlyList<AuditEntryDto> Operations(AuditLog audit, ExperimentDto e)
    {
        var list = audit.Find(new AuditLog.Query(From: e.StartedAt.AddMinutes(-1), Q: e.RunId)).ToList();
        list.Reverse();   // Find 是新的在前；这里按先后
        return list;
    }

    private static async Task<IResult> Db(HistoryWriter writer, Func<Task<IResult>> action)
    {
        try
        {
            return await action();
        }
        catch (Exception ex) when (ex is System.Data.Common.DbException or InvalidOperationException or TimeoutException or IOException)
        {
            return Problem(503, $"实验记录现在查不了（{writer.Store.Where}）：{ex.Message}。流程照常跑，记录先记在本机，连上以后补写。");
        }
    }

    private static IResult Missing(string id) => Problem(404, $"没有运行 {id} 的记录");

    private static IResult Problem(int status, string detail) => Results.Problem(detail, statusCode: status);
}
