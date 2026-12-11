using MaxChemical.Runtime.Core.Samples;
using MaxChemical.Contracts;
using MaxChemical.Runtime.Core.Accounts;
using MaxChemical.Runtime.Core.Doe;
using MaxChemical.Runtime.Core.Flows;
using MaxChemical.Runtime.Core.Projects;

namespace MaxChemical.Runtime.Api;

/// <summary>
/// DOE（画板 Helm-DoeList / DoeNew / DoeEdit / DoeFill）。登录了就能看；新建、改、停止、另开一轮要工艺员；
/// 开始、暂停、接着做、加一组、跳过要操作员和控制权（和开始流程一样）；填结果要操作员。权限和控制权由 ApiGate 先查，这里再查一遍角色。
/// </summary>
public static class DoeEndpoints
{
    public sealed record OnRequest(bool On);
    public sealed record ReasonRequest(string? Reason);

    public static IEndpointRouteBuilder MapDoeEndpoints(this IEndpointRouteBuilder app)
    {
        var api = app.MapGroup("/api/v1/doe");

        api.MapGet("", (DoeService s) => s.List());
        api.MapGet("/candidates/{projectId}", (string projectId, DoeService s) => Guard(() => s.Candidates(projectId)));
        api.MapGet("/{id}", (string id, DoeService s) => Guard(() => s.Get(id)));
        api.MapGet("/{id}/next", (string id, DoeService s, CancellationToken ct) => GuardAsync(() => s.NextAsync(id, ct)));
        api.MapGet("/engine", (DoeService s, CancellationToken ct) => GuardAsync(() => s.EngineStatusAsync(ct)));
        api.MapGet("/{id}/summary", (string id, DoeService s) => Guard(() => s.Summary(id)));
        api.MapGet("/{id}/write-back", (string id, string source, int? trial, DoeService s) => Guard(() => s.WriteBackPreview(id, source, trial)));
        api.MapGet("/{id}/surface", (string id, string x, string y, DoeService s) => Guard(() => s.Surface(id, x, y)));

        // 报告内容（界面排版、浏览器打印成 PDF）：登录了就能导，带校验码、记审计
        api.MapPost("/{id}/report", (string id, HttpContext http, DoeService s, TimeProvider time, MaxChemical.Runtime.Core.Settings.SystemSettingsStore settings) => Guard(() =>
        {
            var d = s.Get(id);
            DoeSummaryReportDto? sum = null;
            string? why = null;
            try { sum = s.Summary(id); }
            catch (FlowRuntimeException ex) { why = ex.Message; }
            var r = new DoeReportDto(d, sum, why, Who(http), time.GetLocalNow(), settings.StationName, "");
            var json = System.Text.Json.JsonSerializer.Serialize(r, new System.Text.Json.JsonSerializerOptions(System.Text.Json.JsonSerializerDefaults.Web));
            var hex = Convert.ToHexString(System.Security.Cryptography.SHA256.HashData(System.Text.Encoding.UTF8.GetBytes(json)))[..12];
            r = r with { Fingerprint = $"{hex[..4]}-{hex[4..8]}-{hex[8..12]}" };
            http.Target($"DOE「{d.Name}」");
            http.Change($"PDF · {d.Trials.Count} 次 · 校验码 {r.Fingerprint}");
            return r;
        }));

        api.MapPost("", (SaveDoeRequest body, HttpContext http, DoeService s) => Guard(() =>
        {
            Need(http, Permissions.DoeEdit);
            var d = s.SaveDraft(body.Doe ?? throw FlowRuntimeException.BadRequest("没有 DOE"), Who(http));
            http.Target($"DOE「{d.Name}」");
            http.Change($"{d.Variables.Count} 个变量 · 目标 {d.Objective.Name} · 最多 {d.MaxTrials} 次");
            return d;
        }));
        api.MapDelete("/{id}", (string id, HttpContext http, DoeService s) => Guard(() =>
        {
            Need(http, Permissions.DoeEdit);
            var d = s.Delete(id);
            http.Target($"DOE「{d.Name}」");
            return d;
        }));
        api.MapPost("/{id}/start", (string id, HttpContext http, DoeService s) => Act(http, Permissions.RunOperate, () => s.Start(id, Who(http))));
        api.MapPost("/{id}/resume", (string id, HttpContext http, DoeService s) => Act(http, Permissions.RunOperate, () => s.Resume(id, Who(http))));
        api.MapPost("/{id}/pause-after", (string id, OnRequest body, HttpContext http, DoeService s) => Act(http, Permissions.RunOperate, () => s.PauseAfterCurrent(id, body.On)));
        api.MapPost("/{id}/skip", (string id, HttpContext http, DoeService s, CancellationToken ct) => GuardAsync(async () =>
        {
            Need(http, Permissions.RunOperate);
            var d = await s.SkipNextAsync(id, Who(http), ct);
            http.Target($"DOE「{d.Name}」");
            return d;
        }));
        api.MapPost("/{id}/trials", (string id, AddDoeTrialRequest body, HttpContext http, DoeService s) => Act(http, Permissions.RunOperate, () => s.AddTrial(id, body.Params ?? new(), Who(http))));
        api.MapPost("/{id}/stop", (string id, ReasonRequest body, HttpContext http, DoeService s) => Act(http, Permissions.DoeEdit, () =>
        {
            var reason = body.Reason?.Trim();
            if (string.IsNullOrEmpty(reason)) throw FlowRuntimeException.BadRequest("写一下为什么停");
            http.Change(reason);
            return s.Stop(id, Who(http), reason);
        }));
        api.MapPost("/{id}/edit", (string id, EditDoeRequest body, HttpContext http, DoeService s) => Act(http, Permissions.DoeEdit, () =>
        {
            var d = s.Edit(id, body, Who(http));
            http.Change(d.Changes.LastOrDefault() is { } c ? $"{c.What} · 为什么：{c.Why}" : null);
            return d;
        }));
        // 再跑几次确认：做完 / 停了的 DOE 重新跑起来，还要「DOE 设置」的权限（工艺员）
        api.MapPost("/{id}/confirm", (string id, ConfirmDoeRequest body, HttpContext http, DoeService s) => Act(http, Permissions.RunOperate, () =>
        {
            if (s.Get(id).Status is "Done" or "Stopped") Need(http, Permissions.DoeEdit);
            return s.Confirm(id, body.Params ?? new(), body.Count, Who(http));
        }));
        // 写回流程：在最新发布的版本上改这几个数，提交审核。正文另带 signature（ApiGate 核对，意思「我执行」）
        api.MapPost("/{id}/write-back", (string id, WriteBackRequest body, HttpContext http, DoeService s, AccountService accounts, FlowValidator validator) => Guard(() =>
        {
            Need(http, Permissions.FlowSubmit);
            var me = http.AuthSession()!;
            FlowReviewStore.Who? reviewer = null;
            if (!string.IsNullOrEmpty(body.ReviewerId))
            {
                var u = accounts.GetUser(body.ReviewerId) ?? throw FlowRuntimeException.BadRequest("没有这个审核人");
                if (u.Disabled || Permissions.Refuse(u.Role, Permissions.FlowPublish) != null) throw FlowRuntimeException.BadRequest($"{AccountService.DisplayName(u)} 不能批准发布");
                reviewer = new FlowReviewStore.Who(u.Id, AccountService.DisplayName(u), Permissions.RoleName(u.Role));
            }
            var r = s.WriteBack(id, body, new FlowReviewStore.Who(me.UserId, me.DisplayName, Permissions.RoleName(me.Role)), reviewer,
                json => validator.Validate(ProjectArchive.Parse(json)));
            http.Target($"{r.ProjectId} v{r.Version}");
            http.Change($"DOE 写回 · 交给{r.Reviewer ?? "谁有空谁"}审核");
            return r;
        }));
        api.MapPost("/{id}/preview", (string id, EditDoeRequest body, DoeService s, CancellationToken ct) => GuardAsync(() => s.PreviewAsync(id, body, ct)));
        api.MapPost("/{id}/next-round", (string id, NextRoundRequest body, HttpContext http, DoeService s) => Act(http, Permissions.DoeEdit, () => s.NextRound(id, body, Who(http))));
        api.MapPost("/{id}/trials/{no:int}/fill", (string id, int no, FillDoeTrialRequest body, HttpContext http, DoeService s) => Act(http, Permissions.DoeFill, () =>
        {
            var d = s.Fill(id, no, body, Who(http));
            http.Change($"第 {no} 次 · {d.Objective.Name} {body.Result?.ToString("0.###") ?? "—"}" + (body.Submit ? "" : " · 先存着") + (body.Counted ? "" : " · 不算进模型"));
            return d;
        }));

        // 一个文件里好几个样品：按样品名对上第几次，给人看对应关系（只读）
        api.MapPost("/{id}/read-file", (string id, ReadResultFileRequest body, HttpContext http, DoeService s, SampleService sampleBook) => Guard(() =>
        {
            Need(http, Permissions.DoeFill);
            var d = s.Get(id);
            var bytes = FileBytes(body);
            var targets = new[] { d.Objective.Name }.Concat(d.Metrics.Select(m => m.Name)).ToList();
            var r = ResultFileReader.Read(body.FileName ?? "", bytes, targets, null);
            var fillable = d.Trials.Where(t => t.Status is "AwaitResult" or "Done").ToDictionary(t => t.No);
            var raw = r.Samples.Count > 0
                ? r.Samples.Select(x => (x.Name, x.Values)).ToList()
                : r.Found.Count > 0 ? new List<(string, IReadOnlyDictionary<string, double>)> { (r.Sample ?? r.FileName, r.Found.ToDictionary(f => f.Target, f => f.Value)) } : new();
            // 没写样品名的行（名字是「第 N 行（没写样品名）」）不按名字猜；只有文件名的按文件名猜，但要说一声
            var unnamed = raw.Select(x => x.Item1.EndsWith("（没写样品名）", StringComparison.Ordinal)).ToList();
            var byFileName = r.Samples.Count == 0 && r.Sample == null;
            // 样品名里有哪一次的样品码，就是那一次（流程「样品」步骤新建的码）；没有再按数字猜
            var codes = CodesOf(d, sampleBook);
            int? ByCode(string name) => codes.Where(c => ResultFileReader.HasCode(name, c.Code)).OrderByDescending(c => c.Code.Length).Select(c => (int?)c.No).FirstOrDefault();
            var guesses = raw.Select((x, i) => unnamed[i] ? null : ByCode(x.Item1) ?? ResultFileReader.TrialNumber(x.Item1)).ToList();
            var samples = raw.Select((x, i) =>
            {
                var no = guesses[i];
                string? note = null;
                if (unnamed[i]) note = "这一行没写样品名：选一下是第几次";
                else if (no == null) note = "从样品名认不出是第几次：选一下";
                else if (!d.Trials.Any(t => t.No == no)) { note = $"这个 DOE 没有第 {no} 次"; no = null; }
                else if (!fillable.ContainsKey(no.Value)) { note = $"第 {no} 次还没跑完，不能填"; no = null; }
                else if (guesses.Count(g => g == no) > 1) { note = $"好几个样品都像第 {no} 次：选一下"; no = null; }
                else if (fillable[no.Value].Status == "Done") note = $"第 {no} 次已经填过（{fillable[no.Value].Result?.ToString("0.###", System.Globalization.CultureInfo.InvariantCulture) ?? "—"}），会换成文件里的";
                else if (byFileName) note = "文件里没写样品名，是按文件名认的第几次：看一下对不对";
                return new DoeFileSampleDto(x.Item1, x.Item2, no, note);
            }).ToList();
            return new DoeFileReadDto(r.FileName, r.Encoding, samples, samples.Count == 0 ? (r.Why ?? "文件里没认出能填的数") : null);
        }));

        api.MapPost("/{id}/fill-many", (string id, FillManyRequest body, HttpContext http, DoeService s) => Act(http, Permissions.DoeFill, () =>
        {
            var items = (body.Items ?? Array.Empty<FillManyItem>()).Select(i => (i.No, new FillDoeTrialRequest(i.Result, i.Metrics, i.Note, i.Counted, body.Submit), i.WasStatus, i.WasResult)).ToList();
            if (items.Count > 200) throw FlowRuntimeException.BadRequest("一次最多填 200 次");
            var d = s.FillMany(id, items, Who(http));
            http.Change($"一次填 {items.Count} 次{(body.Submit ? "" : "（先存着）")}：" + string.Join("，", items.Take(20).Select(i => $"第 {i.No} 次 {i.Item2.Result?.ToString("0.###", System.Globalization.CultureInfo.InvariantCulture) ?? "—"}")));
            return d;
        }));

        api.MapPost("/{id}/trials/{no:int}/read-file", (string id, int no, ReadResultFileRequest body, HttpContext http, DoeService s, SampleService sampleBook) => Guard(() =>
        {
            Need(http, Permissions.DoeFill);
            var d = s.Get(id);
            if (d.Trials.All(t => t.No != no)) throw FlowRuntimeException.NotFound($"没有第 {no} 次");
            var bytes = FileBytes(body);
            return ResultFileReader.Read(body.FileName ?? "", bytes, new[] { d.Objective.Name }.Concat(d.Metrics.Select(m => m.Name)).ToList(), (int?)no,
                CodesOf(d, sampleBook).Where(c => c.No == no).Select(c => c.Code).ToList());
        }));

        return app;
    }

    private static byte[] FileBytes(ReadResultFileRequest body)
    {
        byte[] bytes;
        try { bytes = Convert.FromBase64String(body.Base64 ?? ""); }
        catch (FormatException) { throw FlowRuntimeException.BadRequest("文件没传对"); }
        if (bytes.Length == 0) throw FlowRuntimeException.BadRequest("文件是空的");
        if (bytes.Length > ResultFileReader.MaxBytes) throw FlowRuntimeException.BadRequest("文件太大了（最大 2 MB）：导出结果表就行，不要原始数据");
        if (bytes.Take(4096).Count(b => b == 0) > 64 && !(bytes.Length >= 2 && ((bytes[0] == 0xFF && bytes[1] == 0xFE) || (bytes[0] == 0xFE && bytes[1] == 0xFF))))
            throw FlowRuntimeException.BadRequest("这不是文字文件（像是仪器的原始数据）：在工作站软件里导出成 CSV 再拖进来");
        return bytes;
    }

    private static IResult Act(HttpContext http, string key, Func<DoeDto> f) => Guard(() =>
    {
        Need(http, key);
        var d = f();
        http.Target($"DOE「{d.Name}」");
        return d;
    });

    private static string Who(HttpContext http) => http.AuthSession()?.DisplayName ?? "?";

    private static void Need(HttpContext http, string key)
    {
        var s = http.AuthSession() ?? throw new FlowRuntimeException(401, "先登录");
        if (Permissions.Refuse(s.Role, key) is { } no) throw new FlowRuntimeException(403, no);
    }

    private static async Task<IResult> GuardAsync<T>(Func<Task<T>> action)
    {
        try
        {
            return Results.Ok(await action());
        }
        catch (FlowRuntimeException ex)
        {
            return Results.Problem(ex.Message, statusCode: ex.Status);
        }
    }

    private static IResult Guard<T>(Func<T> action)
    {
        try
        {
            return Results.Ok(action());
        }
        catch (FlowRuntimeException ex)
        {
            return Results.Problem(ex.Message, statusCode: ex.Status);
        }
    }

    /// <summary>每一次的样品码（那一次的运行里流程「样品」步骤新建的）。</summary>
    private static List<(string Code, int No)> CodesOf(DoeDto d, SampleService samples) =>
        d.Trials.Where(t => t.RunId != null).SelectMany(t => samples.OfRun(t.RunId!).Select(x => (x.Id, t.No))).ToList();

}
