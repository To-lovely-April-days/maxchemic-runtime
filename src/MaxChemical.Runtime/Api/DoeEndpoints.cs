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
        api.MapGet("/{id}/next", (string id, DoeService s) => Guard(() => s.Next(id)));
        api.MapGet("/{id}/summary", (string id, DoeService s) => Guard(() => s.Summary(id)));
        api.MapGet("/{id}/write-back", (string id, string source, int? trial, DoeService s) => Guard(() => s.WriteBackPreview(id, source, trial)));
        api.MapGet("/{id}/surface", (string id, string x, string y, DoeService s) => Guard(() => s.Surface(id, x, y)));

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
        api.MapPost("/{id}/skip", (string id, HttpContext http, DoeService s) => Act(http, Permissions.RunOperate, () => s.SkipNext(id, Who(http))));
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
        api.MapPost("/{id}/preview", (string id, EditDoeRequest body, DoeService s) => Guard(() => s.Preview(id, body)));
        api.MapPost("/{id}/next-round", (string id, NextRoundRequest body, HttpContext http, DoeService s) => Act(http, Permissions.DoeEdit, () => s.NextRound(id, body, Who(http))));
        api.MapPost("/{id}/trials/{no:int}/fill", (string id, int no, FillDoeTrialRequest body, HttpContext http, DoeService s) => Act(http, Permissions.DoeFill, () =>
        {
            var d = s.Fill(id, no, body, Who(http));
            http.Change($"第 {no} 次 · {d.Objective.Name} {body.Result?.ToString("0.###") ?? "—"}" + (body.Submit ? "" : " · 先存着") + (body.Counted ? "" : " · 不算进模型"));
            return d;
        }));

        api.MapPost("/{id}/trials/{no:int}/read-file", (string id, int no, ReadResultFileRequest body, HttpContext http, DoeService s) => Guard(() =>
        {
            Need(http, Permissions.DoeFill);
            var d = s.Get(id);
            if (d.Trials.All(t => t.No != no)) throw FlowRuntimeException.NotFound($"没有第 {no} 次");
            byte[] bytes;
            try { bytes = Convert.FromBase64String(body.Base64 ?? ""); }
            catch (FormatException) { throw FlowRuntimeException.BadRequest("文件没传对"); }
            if (bytes.Length == 0) throw FlowRuntimeException.BadRequest("文件是空的");
            if (bytes.Length > ResultFileReader.MaxBytes) throw FlowRuntimeException.BadRequest("文件太大了（最大 2 MB）：导出结果表就行，不要原始数据");
            if (bytes.Take(4096).Count(b => b == 0) > 64 && !(bytes.Length >= 2 && ((bytes[0] == 0xFF && bytes[1] == 0xFE) || (bytes[0] == 0xFE && bytes[1] == 0xFF))))
                throw FlowRuntimeException.BadRequest("这不是文字文件（像是仪器的原始数据）：在工作站软件里导出成 CSV 再拖进来");
            return ResultFileReader.Read(body.FileName ?? "", bytes, new[] { d.Objective.Name }.Concat(d.Metrics.Select(m => m.Name)).ToList(), (int?)no);
        }));

        return app;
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
}
