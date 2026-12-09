using System.Net;
using System.Text.Json;
using MaxChemical.Contracts;
using MaxChemical.Runtime.Core.Control;
using MaxChemical.Runtime.Core.Flows;

namespace MaxChemical.Runtime.Api;

/// <summary>
/// 控制权（架构 4.5）：接口 + 拦写操作的中间件。
/// 终端靠请求头 X-Terminal-Id（浏览器自己生成、存在本地）认，X-User 是登录名（URL 编码）；
/// 从 Runtime 本机来的连接算现场工作站，其它算远程。
/// </summary>
public static class ControlEndpoints
{
    public static Caller CallerOf(HttpContext http)
    {
        var ip = http.Connection.RemoteIpAddress;
        var isField = ip == null || IPAddress.IsLoopback(ip);
        var ipText = ip?.ToString() ?? "本机";
        var terminal = http.Request.Headers["X-Terminal-Id"].FirstOrDefault();
        if (string.IsNullOrWhiteSpace(terminal) || terminal.Length > 64) terminal = "ip:" + ipText;
        var user = http.Request.Headers["X-User"].FirstOrDefault();
        user = string.IsNullOrWhiteSpace(user) ? null : Uri.UnescapeDataString(user);
        return new Caller(terminal, isField, ipText, user);
    }

    public static IEndpointRouteBuilder MapControlEndpoints(this IEndpointRouteBuilder app)
    {
        var api = app.MapGroup("/api/v1/control");

        api.MapGet("", (ControlService control) => control.State());
        api.MapGet("/me", (HttpContext http, ControlService control) => control.Me(CallerOf(http)));

        api.MapPost("/ask", (HttpContext http, ControlAskRequest body, ControlService control) => Guard(() => control.Ask(CallerOf(http) with { User = body.User ?? CallerOf(http).User }, body)));
        api.MapPost("/cancel", (HttpContext http, ControlService control) => Guard(() => { control.Cancel(CallerOf(http)); return control.State(); }));
        api.MapPost("/requests/{id}/grant", (string id, HttpContext http, ControlAnswerRequest? body, ControlService control) =>
            Guard(() => { control.Grant(CallerOf(http) with { User = body?.User ?? CallerOf(http).User }, id); return control.State(); }));
        api.MapPost("/requests/{id}/deny", (string id, HttpContext http, ControlAnswerRequest? body, ControlService control) =>
            Guard(() => { control.Deny(CallerOf(http) with { User = body?.User ?? CallerOf(http).User }, id, body?.Reason); return control.State(); }));
        api.MapPost("/release", (HttpContext http, ControlService control) => Guard(() => { control.Release(CallerOf(http)); return control.State(); }));
        api.MapPost("/take-back", (HttpContext http, ControlAnswerRequest? body, ControlService control) =>
            Guard(() => { control.TakeBack(CallerOf(http) with { User = body?.User ?? CallerOf(http).User }, body?.Reason); return control.State(); }));
        return app;
    }

    /// <summary>所有写操作先过这里：没有控制权的拒绝（403，原因是人话）。急停、控制权本身、只校验的接口不拦。</summary>
    public static IApplicationBuilder UseControlGate(this IApplicationBuilder app)
        => app.Use(async (http, next) =>
        {
            var req = http.Request;
            if (HttpMethods.IsGet(req.Method) || HttpMethods.IsHead(req.Method) || HttpMethods.IsOptions(req.Method)
                || !req.Path.StartsWithSegments("/api/v1", out var rest))
            {
                await next();
                return;
            }

            var (kind, scope) = await ClassifyAsync(req, rest.Value ?? "");
            var why = http.RequestServices.GetRequiredService<ControlService>().Check(CallerOf(http), kind, scope);
            if (why != null)
            {
                await Results.Problem(why, statusCode: StatusCodes.Status403Forbidden, title: "没有控制权").ExecuteAsync(http);
                return;
            }
            await next();
        });

    private static async Task<(WriteKind, ControlScope?)> ClassifyAsync(HttpRequest req, string path)
    {
        var p = path.Trim('/');
        var parts = p.Split('/');
        if (p == "emergency-stop" || p.StartsWith("control", StringComparison.Ordinal) || p == "flows/validate") return (WriteKind.None, null);
        if ((parts[0] == "projects" && (HttpMethods.IsPost(req.Method) && parts.Length == 1 || HttpMethods.IsPut(req.Method) || HttpMethods.IsDelete(req.Method)))
            || p == "alarms/rules")
            return (WriteKind.Edit, null);
        if (parts.Length == 3 && parts[0] == "runs" && parts[2] is "pause" or "resume") return (WriteKind.Scoped, ControlScope.PauseResume);
        if (parts.Length == 3 && parts[0] == "runs" && parts[2] == "stop") return (WriteKind.Scoped, ControlScope.Stop);
        if (parts.Length == 3 && parts[0] == "interactions" && parts[2] == "respond")
        {
            // 回复里选「停止」「中止」「安全停止」的，算停止
            req.EnableBuffering();
            string? option = null;
            try
            {
                using var doc = await JsonDocument.ParseAsync(req.Body);
                foreach (var prop in doc.RootElement.EnumerateObject())
                    if (string.Equals(prop.Name, "optionId", StringComparison.OrdinalIgnoreCase)) option = prop.Value.GetString();
            }
            catch (JsonException) { /* 格式不对的交给接口本身报错 */ }
            req.Body.Position = 0;
            return (WriteKind.Scoped, option is "stop" or "abort" or "safe-stop" ? ControlScope.Stop : ControlScope.Respond);
        }
        return (WriteKind.Operate, null);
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
