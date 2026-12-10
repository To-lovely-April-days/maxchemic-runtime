using MaxChemical.Contracts;
using MaxChemical.Runtime.Core.Accounts;
using MaxChemical.Runtime.Core.Doe;
using MaxChemical.Runtime.Core.Flows;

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
        api.MapPost("/{id}/preview", (string id, EditDoeRequest body, DoeService s) => Guard(() => s.Preview(id, body)));
        api.MapPost("/{id}/next-round", (string id, NextRoundRequest body, HttpContext http, DoeService s) => Act(http, Permissions.DoeEdit, () => s.NextRound(id, body, Who(http))));
        api.MapPost("/{id}/trials/{no:int}/fill", (string id, int no, FillDoeTrialRequest body, HttpContext http, DoeService s) => Act(http, Permissions.DoeFill, () =>
        {
            var d = s.Fill(id, no, body, Who(http));
            http.Change($"第 {no} 次 · {d.Objective.Name} {body.Result?.ToString("0.###") ?? "—"}" + (body.Submit ? "" : " · 先存着") + (body.Counted ? "" : " · 不算进模型"));
            return d;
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
