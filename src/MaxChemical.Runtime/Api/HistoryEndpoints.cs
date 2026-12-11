using System.Globalization;
using MaxChemical.Contracts;
using MaxChemical.Runtime.Core.Doe;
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

        // 列表：from / to 按开始时间（含 from、不含 to），flow 流程名，state 结果，who 谁开始的，q 搜运行编号 / 流程 / 人 / 说明，projectId 只要这个项目的
        api.MapGet("/experiments", (DateTimeOffset? from, DateTimeOffset? to, string? flow, string? state, string? who, string? q, string? projectId, int? offset, int? limit,
                HistoryWriter writer, HistoryRecorder recorder, CancellationToken ct) =>
            Db(writer, async () =>
            {
                var page = await writer.Store.ListAsync(new HistoryStore.Query(from, to, flow, state, who, q, string.IsNullOrWhiteSpace(projectId) ? null : projectId), offset ?? 0, limit ?? 50, ct);
                return Results.Ok(page with { Items = page.Items.Select(e => recorder.Fix(recorder.Live(e.RunId) ?? e) with { Results = e.Results, Pauses = null, Limits = null }).ToList() });
            }));

        api.MapGet("/experiments/facets", (HistoryWriter writer, CancellationToken ct) =>
            Db(writer, async () => Results.Ok(await writer.Store.FacetsAsync(ct))));

        api.MapGet("/experiments/{id}", (string id, HistoryWriter writer, HistoryRecorder recorder, AuditLog audit, CancellationToken ct) =>
            Db(writer, async () => await Detail(id, writer, recorder, ct) is { } d ? Results.Ok(d) : Missing(id)));

        // 结果（收率、纯度……）：运行结束以后填，可以改；整组换掉
        api.MapPost("/experiments/{id}/results", (string id, SaveExperimentResultsRequest body, HttpContext http, HistoryWriter writer, HistoryRecorder recorder, TimeProvider time, CancellationToken ct) =>
            Db(writer, async () =>
            {
                var list = body.Results ?? Array.Empty<ExperimentResultInput>();
                if (list.Count > 20) return Problem(400, "一次最多 20 项结果");
                var clean = new List<ExperimentResultInput>();
                foreach (var r in list)
                {
                    var name = r.Name?.Trim() ?? "";
                    if (name.Length == 0) return Problem(400, "有一项没写名字");
                    if (name.Length > 40) return Problem(400, $"「{name[..20]}…」名字太长了（最多 40 字）");
                    if (clean.Any(x => string.Equals(x.Name, name, StringComparison.OrdinalIgnoreCase))) return Problem(400, $"「{name}」写了两遍");
                    if (r.Value is { } v && !double.IsFinite(v)) return Problem(400, $"「{name}」要是数");
                    var unit = string.IsNullOrWhiteSpace(r.Unit) ? null : r.Unit.Trim();
                    if (unit is { Length: > 20 }) return Problem(400, $"「{name}」的单位太长了");
                    var source = string.IsNullOrWhiteSpace(r.Source) ? null : r.Source.Trim();
                    clean.Add(new ExperimentResultInput(name, r.Value, unit, source is { Length: > 300 } ? source[..300] : source));
                }
                var e = recorder.Live(id) ?? await writer.Store.GetAsync(id, ct);
                if (e == null) return Missing(id);
                e = recorder.Fix(e);
                if (e.State is not (nameof(FlowRunState.Completed) or nameof(FlowRunState.Stopped) or nameof(FlowRunState.Error) or "Interrupted" or "Unknown"))
                    return Problem(409, "这次运行还没结束，结束以后再填结果");
                if ((await writer.Store.SignaturesOfAsync(id, ct)).Count > 0)
                    return Problem(409, "报告已经签了名，结果不能再改（要补充就写备注）");
                var who = http.AuthSession()?.DisplayName ?? "?";
                var before = await writer.Store.ResultsOfAsync(id, ct);
                try { await writer.Store.SetResultsAsync(id, clean, who, time.GetLocalNow(), replaceAll: true, ct); }
                catch (HistoryStore.SignedException ex) { return Problem(409, ex.Message); }
                http.Target($"{e.FlowName} · {e.RunId}");
                // 审计里写改之前是多少（结果能改，原来的数要留得住）
                static string V(double? v, string? u) => v is { } x ? x.ToString("0.###", CultureInfo.InvariantCulture) + (u != null ? " " + u : "") : "—";
                var changes = new List<string>();
                foreach (var r in clean.Where(r => r.Value != null))
                {
                    var was = before.FirstOrDefault(b => string.Equals(b.Name, r.Name, StringComparison.OrdinalIgnoreCase));
                    if (was == null) changes.Add($"{r.Name} {V(r.Value, r.Unit)}");
                    else if (!was.Value.Equals(r.Value) || was.Unit != r.Unit) changes.Add($"{r.Name} {V(was.Value, was.Unit)} → {V(r.Value, r.Unit)}");
                }
                foreach (var b in before.Where(b => clean.All(r => r.Value == null || !string.Equals(r.Name, b.Name, StringComparison.OrdinalIgnoreCase))))
                    changes.Add($"去掉 {b.Name}（原来 {V(b.Value, b.Unit)}）");
                http.Change(changes.Count == 0 ? "没改" : string.Join("，", changes));
                return await Detail(id, writer, recorder, ct) is { } d ? Results.Ok(d) : Missing(id);
            }));

        // 报告签名：执行（操作员以上）、审核（工艺员以上，不能是签执行的那个人）；签名密码在 ApiGate 验过
        api.MapPost("/experiments/{id}/sign", (string id, SignExperimentRequest body, HttpContext http, HistoryWriter writer, HistoryRecorder recorder, TimeProvider time, CancellationToken ct) =>
            Db(writer, async () =>
            {
                var session = http.AuthSession();
                if (session == null) return Problem(401, "先登录");
                // 意思用 ApiGate 验签名时记进审计的那个（和审计里写的一定一样）
                var meaning = http.Items.TryGetValue(ApiGate.SignatureKey, out var sk) && sk is AuditSignatureDto sig ? sig.Meaning : body.Signature?.Meaning ?? SignatureMeaning.Execute;
                if (meaning is not (SignatureMeaning.Execute or SignatureMeaning.Review)) return Problem(400, "报告只签执行或审核");
                var e = recorder.Live(id) ?? await writer.Store.GetAsync(id, ct);
                if (e == null) return Missing(id);
                e = recorder.Fix(e);
                if (e.State is not (nameof(FlowRunState.Completed) or nameof(FlowRunState.Stopped) or nameof(FlowRunState.Error) or "Interrupted" or "Unknown"))
                    return Problem(409, "这次运行还没结束，结束以后再签");
                var signs = await writer.Store.SignaturesOfAsync(id, ct);
                if (signs.FirstOrDefault(s => s.Meaning == meaning) is { } done)
                    return Problem(409, $"{done.Name} 已经签过{(meaning == SignatureMeaning.Execute ? "执行" : "审核")}了");
                if (meaning == SignatureMeaning.Review)
                {
                    if (session.Role < UserRole.Engineer) return Problem(403, "审核签名要工艺员或管理员");
                    if (signs.FirstOrDefault(s => s.Meaning == SignatureMeaning.Execute) is not { } exec) return Problem(409, "先要有人签执行，才能审核");
                    if (exec.UserId == session.UserId) return Problem(409, "不能审核自己签执行的报告");
                }
                if (!await writer.Store.SignAsync(id, meaning, session.UserId, session.DisplayName, time.GetLocalNow(), ct))
                    return Problem(409, "刚刚有人签过了，刷新一下");
                http.Target($"{e.FlowName} · {e.RunId}");
                http.Change($"报告签名 · {(meaning == SignatureMeaning.Execute ? "执行" : "审核")}");
                return await Detail(id, writer, recorder, ct) is { } d ? Results.Ok(d) : Missing(id);
            }));

        api.MapGet("/experiments/result-names", (string? flow, HistoryWriter writer, CancellationToken ct) =>
            Db(writer, async () => Results.Ok(await writer.Store.ResultNamesAsync(flow, ct))));

        // 填结果时拖进来的分析仪文件：只读，按要认的几项找
        api.MapPost("/experiments/{id}/read-file", (string id, ReadResultFileRequest body, HttpContext http) =>
        {
            byte[] bytes;
            try { bytes = Convert.FromBase64String(body.Base64 ?? ""); }
            catch (FormatException) { return Problem(400, "文件没传对"); }
            if (bytes.Length == 0) return Problem(400, "文件是空的");
            if (bytes.Length > ResultFileReader.MaxBytes) return Problem(400, "文件太大了（最大 2 MB）：导出结果表就行，不要原始数据");
            if (bytes.Take(4096).Count(b => b == 0) > 64 && !(bytes.Length >= 2 && ((bytes[0] == 0xFF && bytes[1] == 0xFE) || (bytes[0] == 0xFE && bytes[1] == 0xFF))))
                return Problem(400, "这不是文字文件（像是仪器的原始数据）：在工作站软件里导出成 CSV 再拖进来");
            var targets = (body.Targets ?? Array.Empty<string>()).Where(t => t != null).Select(t => t.Trim()).Where(t => t.Length is > 0 and <= 40).Distinct().Take(20).ToList();
            if (targets.Count == 0) return Problem(400, "先写要填哪几项（比如收率、纯度），再拖文件");
            return Results.Ok(ResultFileReader.Read(body.FileName ?? "", bytes, targets, null));
        });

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
        // 预计要多久：按这个项目以前做完的几次（同样是模拟或真实设备）
        api.MapGet("/runs/{id}/estimate", (string id, HistoryWriter writer, HistoryRecorder recorder, TimeProvider time, CancellationToken ct) =>
            Db(writer, async () =>
            {
                var run = recorder.Live(id);
                // 内存里的不知道是哪个项目（比如续跑的）：用库里的
                if (run?.ProjectId == null) run = await writer.Store.GetAsync(id, ct) ?? run;
                if (run == null) return Missing(id);
                if (run.ProjectId == null) return Results.Ok(new RunEstimateDto(null, 0, false));
                var page = await writer.Store.ListAsync(new HistoryStore.Query(From: time.GetLocalNow().AddDays(-180), State: nameof(FlowRunState.Completed), ProjectId: run.ProjectId), 0, 50, ct);
                return Results.Ok(RunEstimate.For(run, page.Items));
            }));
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

        // 批量导出：选的几次一次一行（Excel），带校验码、记审计
        api.MapPost("/experiments/batch-report", (BatchReportRequest body, HttpContext http, HistoryWriter writer, HistoryRecorder recorder, TimeProvider time, CancellationToken ct) =>
            Db(writer, async () =>
            {
                var ids = (body.RunIds ?? Array.Empty<string>()).Where(x => !string.IsNullOrWhiteSpace(x)).Select(x => x.Trim()).Distinct(StringComparer.Ordinal).ToList();
                if (ids.Count == 0) return Problem(400, "先在列表上勾几次");
                if (ids.Count > ExperimentReport.MaxBatch) return Problem(400, $"一次最多导出 {ExperimentReport.MaxBatch} 次");
                if (body.Watermark is { Length: > 60 }) return Problem(400, "水印太长了（最多 60 字）");
                var runs = new List<ExperimentDto>();
                var stored = await writer.Store.GetManyAsync(ids, ct);
                foreach (var id in ids)
                {
                    var db = stored.GetValueOrDefault(id);
                    var live = recorder.Live(id);
                    // 刚结束、还没写进库的：用内存里的（结果是直接写库的，读不到就是没填）
                    if (db == null && live == null) return Problem(404, $"没有运行记录「{id}」");
                    var e = recorder.Fix(live is { } l ? l with { Results = db?.Results, Pauses = null, Limits = null } : db!);
                    if (e.State is not (nameof(FlowRunState.Completed) or nameof(FlowRunState.Stopped) or nameof(FlowRunState.Error) or "Interrupted" or "Unknown"))
                        return Problem(409, $"「{e.FlowName} · {e.RunId}」还没结束，结束以后才能导出");
                    runs.Add(e);
                }
                runs = runs.OrderBy(r => r.StartedAt).ToList();
                var who = http.AuthSession()?.DisplayName ?? "?";
                var at = time.GetLocalNow();
                var watermark = string.IsNullOrWhiteSpace(body.Watermark) ? null : body.Watermark.Trim();
                var fp = ExperimentReport.BatchFingerprint(runs, who, at, watermark);
                var bytes = ExperimentReport.BatchExcel(runs, who, at, fp, watermark);
                http.Target($"批量导出 {runs.Count} 次");
                http.Change($"Excel · 校验码 {fp} · {string.Join("、", runs.Select(r => r.RunId).Take(20))}{(runs.Count > 20 ? $" 等 {runs.Count} 次" : "")}");
                http.Response.Headers["X-Report-Fingerprint"] = fp;
                return Results.File(bytes, "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet", $"实验汇总-{runs.Count}次-{at:yyyyMMdd-HHmm}.xlsx");
            }));

        // 导出报告：format=excel 直接回 .xlsx；format=pdf 回报告内容（界面排版、用浏览器打印成 PDF）。两种都带校验码、都记审计。
        api.MapPost("/experiments/{id}/report", (string id, ReportRequest body, HttpContext http, HistoryWriter writer, HistoryRecorder recorder, AuditLog audit,
                TimeProvider time, CancellationToken ct) =>
            Db(writer, async () =>
            {
                var format = (body.Format ?? "").ToLowerInvariant();
                if (format is not ("excel" or "pdf")) return Problem(400, "格式只能是 excel 或 pdf");
                var lang = string.IsNullOrWhiteSpace(body.Language) ? "zh" : body.Language.Trim().ToLowerInvariant();
                if (lang is not ("zh" or "en")) return Problem(400, "语言只能是 zh 或 en");
                body = body with { Language = lang };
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
                http.Change($"{(format == "excel" ? "Excel" : "PDF")} · {(lang == "en" ? "英文" : "中文")} · 校验码 {report.Fingerprint}");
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
        Signatures = o.Signatures ? d.Signatures : null,
        Experiment = (o.Parameters ? d.Experiment : d.Experiment with { ParameterOverrides = new Dictionary<string, string>() }) with { Limits = o.Curves ? d.Experiment.Limits : null },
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
        if (d == null)
        {
            // 运行记录还没写进库（刚结束、还在队列里）：结果是直接写的，单独读
            IReadOnlyList<ExperimentResultDto>? results = null;
            try { var rs = await writer.Store.ResultsOfAsync(id, ct); results = rs.Count > 0 ? rs : null; }
            catch (Exception ex) when (ex is System.Data.Common.DbException or InvalidOperationException or TimeoutException or IOException) { }
            d = new ExperimentDetailDto(live! with { Results = results }, Array.Empty<ExperimentDeviceDto>(), nodes, Array.Empty<VariableRecordDto>(),
                Array.Empty<ExperimentAlarmDto>(), Array.Empty<ExperimentNoteDto>(), Array.Empty<SeriesInfoDto>(), true);
        }
        IReadOnlyList<ExperimentSignatureDto> signs = Array.Empty<ExperimentSignatureDto>();
        // 还在跑的不会有签名：不去库里查（库断了时少等一次）
        var running = live != null && recorder.Fix(live).State is not (nameof(FlowRunState.Completed) or nameof(FlowRunState.Stopped) or nameof(FlowRunState.Error) or "Interrupted" or "Unknown");
        if (!running)
            try { signs = await writer.Store.SignaturesOfAsync(id, ct); }
        catch (Exception ex) when (ex is System.Data.Common.DbException or InvalidOperationException or TimeoutException or IOException) { }
        return d with { Experiment = recorder.Fix(live ?? d.Experiment) with { Results = d.Experiment.Results, Limits = live?.Limits ?? d.Experiment.Limits }, Nodes = nodes, Pending = writer.HasPending, Signatures = signs };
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
