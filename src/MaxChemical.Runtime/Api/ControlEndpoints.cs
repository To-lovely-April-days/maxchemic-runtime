using MaxChemical.Contracts;
using MaxChemical.Runtime.Core.Control;
using MaxChemical.Runtime.Core.Flows;

namespace MaxChemical.Runtime.Api;

/// <summary>
/// 控制权（架构 4.5）接口。写操作要不要控制权由 ApiGate 统一查。
/// 终端靠请求头 X-Terminal-Id（浏览器自己生成、存在本地）认，人是登录的那个人（ApiGate 认出来的会话）；
/// 从 Runtime 本机来的连接算现场工作站，其它算远程。
/// </summary>
public static class ControlEndpoints
{
    public static Caller CallerOf(HttpContext http)
    {
        var o = ApiGate.OriginOf(http);
        return new Caller(o.TerminalId ?? "ip:" + o.Ip, o.IsField, o.Ip, http.AuthSession()?.DisplayName);
    }

    private static string Who(string? user, string ip) => user ?? ip;

    public static IEndpointRouteBuilder MapControlEndpoints(this IEndpointRouteBuilder app)
    {
        var api = app.MapGroup("/api/v1/control");

        api.MapGet("", (ControlService control) => control.State());
        api.MapGet("/me", (HttpContext http, ControlService control) => control.Me(CallerOf(http)));

        // 请求体里的 User 不再用：人是登录的那个人
        api.MapPost("/ask", (HttpContext http, ControlAskRequest body, ControlService control) => Guard(() =>
        {
            var req = control.Ask(CallerOf(http), body);
            http.Target("要" + string.Join("、", req.Scopes.Select(ControlService.ScopeName)));
            http.Change(req.UntilRunEnds ? "到流程结束" : $"{req.Minutes:0.#} 分钟");
            return req;
        }));
        api.MapPost("/cancel", (HttpContext http, ControlService control) => Guard(() => { control.Cancel(CallerOf(http)); return control.State(); }));
        api.MapPost("/requests/{id}/grant", (string id, HttpContext http, ControlService control) => Guard(() =>
        {
            if (control.State().Request is { } r && r.Id == id)
            {
                http.Target(Who(r.User, r.Ip) + " · 要" + string.Join("、", r.Scopes.Select(ControlService.ScopeName)));
                http.Change(r.UntilRunEnds ? "到流程结束" : $"{r.Minutes:0.#} 分钟");
            }
            control.Grant(CallerOf(http), id);
            return control.State();
        }));
        api.MapPost("/requests/{id}/deny", (string id, HttpContext http, ControlAnswerRequest? body, ControlService control) => Guard(() =>
        {
            if (control.State().Request is { } r && r.Id == id) http.Target(Who(r.User, r.Ip));
            control.Deny(CallerOf(http), id, body?.Reason);
            return control.State();
        }));
        api.MapPost("/release", (HttpContext http, ControlService control) => Guard(() => { control.Release(CallerOf(http)); return control.State(); }));
        api.MapPost("/take-back", (HttpContext http, ControlAnswerRequest? body, ControlService control) => Guard(() =>
        {
            if (control.State().Remote is { } r) http.Target(Who(r.User, r.Ip));
            control.TakeBack(CallerOf(http), body?.Reason);
            return control.State();
        }));
        return app;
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
