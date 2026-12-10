using MaxChemical.Contracts;
using MaxChemical.Runtime.Core.Accounts;
using MaxChemical.Runtime.Core.Assistant;
using MaxChemical.Runtime.Core.Flows;

namespace MaxChemical.Runtime.Api;

/// <summary>
/// 小桐（画板 Helm-Xiaotong / XtDoe）。GET status 登录了就能看（开没开、哪个模型）；POST chat 登录了就能问；
/// 设置（模型、密钥、用哪个、发不发数据）只有管理员、只能在现场（ApiGate），密钥不回传。
/// </summary>
public static class AssistantEndpoints
{
    public static IEndpointRouteBuilder MapAssistantEndpoints(this IEndpointRouteBuilder app)
    {
        var api = app.MapGroup("/api/v1/assistant");

        api.MapGet("/status", (AssistantService s) => Guard(s.Status));
        api.MapGet("/settings", (HttpContext http, AssistantService s) => Guard(() => { Need(http, Permissions.SystemSettings); return s.Settings(); }));

        api.MapPost("/models", (SaveAssistantModelRequest body, HttpContext http, AssistantService s) => Guard(() =>
        {
            Need(http, Permissions.SystemSettings);
            var m = s.SaveModel(body, Who(http));
            http.Target($"小桐 · {m.Name}");
            http.Change($"{m.Provider} · {m.Model}{(m.BaseUrl != null ? " · " + m.BaseUrl : "")}{(body.ApiKey == null ? "" : body.ApiKey.Trim().Length == 0 ? " · 清掉密钥" : " · 换了密钥")}");
            return m;
        }));
        api.MapDelete("/models/{id}", (string id, HttpContext http, AssistantService s) => Guard(() =>
        {
            Need(http, Permissions.SystemSettings);
            var m = s.DeleteModel(id, Who(http));
            http.Target($"小桐 · {m.Name}");
            return m;
        }));
        api.MapPost("/active", (SetActiveAssistantRequest body, HttpContext http, AssistantService s) => Guard(() =>
        {
            Need(http, Permissions.SystemSettings);
            var r = s.SetActive(body, Who(http));
            http.Target("小桐");
            http.Change($"用 {r.Models.FirstOrDefault(m => m.Id == r.ActiveId)?.Name ?? "（关掉）"} · {(r.SendData ? "发实验数据" : "不发实验数据")}");
            return r;
        }));
        api.MapPost("/models/{id}/test", async (string id, HttpContext http, AssistantService s, CancellationToken ct) =>
        {
            try
            {
                Need(http, Permissions.SystemSettings);
                return Results.Ok(await s.TestAsync(id, ct));
            }
            catch (FlowRuntimeException ex) { return Results.Problem(ex.Message, statusCode: ex.Status); }
        });

        api.MapPost("/chat", async (AssistantChatRequest body, HttpContext http, AssistantService s, CancellationToken ct) =>
        {
            try
            {
                var q = body.Messages?.LastOrDefault()?.Text?.Trim() ?? "";
                http.Target($"小桐 · {body.Context?.Kind ?? "page"}{(body.Context?.Id is { } id ? " " + id : "")}");
                http.Change(q.Length > 120 ? q[..120] + "…" : q);
                return Results.Ok(await s.ChatAsync(body, Who(http), ct));
            }
            catch (FlowRuntimeException ex) { return Results.Problem(ex.Message, statusCode: ex.Status); }
        });

        api.MapPost("/draft-flow", async (FlowDraftRequest body, HttpContext http, FlowDrafter d, CancellationToken ct) =>
        {
            try
            {
                var q = body.Messages?.LastOrDefault()?.Text?.Trim() ?? "";
                http.Target($"小桐 · 写流程 {body.ProjectId}");
                http.Change(q.Length > 120 ? q[..120] + "…" : q);
                return Results.Ok(await d.DraftAsync(body, Who(http), ct));
            }
            catch (FlowRuntimeException ex) { return Results.Problem(ex.Message, statusCode: ex.Status); }
        });

        return app;
    }

    private static string Who(HttpContext http) => http.AuthSession()?.DisplayName ?? "?";

    private static void Need(HttpContext http, string key)
    {
        var s = http.AuthSession() ?? throw new FlowRuntimeException(401, "先登录");
        if (Permissions.Refuse(s.Role, key) is { } no) throw new FlowRuntimeException(403, no);
    }

    private static IResult Guard<T>(Func<T> action)
    {
        try { return Results.Ok(action()); }
        catch (FlowRuntimeException ex) { return Results.Problem(ex.Message, statusCode: ex.Status); }
    }
}
