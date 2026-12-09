using System.Text.Json;
using MaxChemical.Contracts;
using MaxChemical.Runtime.Core.Flows;

namespace MaxChemical.Runtime.Api;

/// <summary>
/// 流程相关 REST 接口（架构 4.8.1）。
/// 还没有：登录 / 权限 / 控制权（4.5、4.10）——以后「开始 / 暂停 / 继续 / 停止 / 回复交互」要求操作员 + 控制权，部署要求工艺员。
/// 项目管理（GET/PUT /projects）等界面的「我的项目」页一起做；现在部署直接把 .mcp 存档内容 POST 上来。
/// </summary>
public static class FlowEndpoints
{
    public static IEndpointRouteBuilder MapFlowEndpoints(this IEndpointRouteBuilder app)
    {
        var api = app.MapGroup("/api/v1");

        // ---- 部署 ----

        api.MapGet("/deployment", (FlowRuntime flows) =>
            flows.GetDeployment() is { } d ? Results.Ok(d) : Problem(404, "还没有部署流程"));

        // 部署一份存档：请求体就是 .mcp 文件的内容。devices=false 时不重新部署设备，只按现有设备编译流程。
        // 编译有错误时也返回 200（CanRun=false，Diagnostics 里列出错误），界面据此提示。
        api.MapPost("/deployment", async (HttpRequest request, bool? devices, FlowRuntime flows, CancellationToken ct) =>
        {
            ProjectArchive archive;
            string raw;
            try
            {
                using var reader = new StreamReader(request.Body);
                raw = await reader.ReadToEndAsync(ct);
                archive = ProjectArchive.Parse(raw);
            }
            catch (Exception ex) when (ex is JsonException or FormatException)
            {
                return Problem(400, "存档内容读不了：" + ex.Message);
            }
            return await Guard(() => flows.DeployAsync(archive, devices ?? true, ct, raw));
        });

        // 只校验不部署（流程设计器编辑时用）：请求体是 .mcp 存档内容
        api.MapPost("/flows/validate", async (HttpRequest request, FlowValidator validator) =>
        {
            using var reader = new StreamReader(request.Body);
            var raw = await reader.ReadToEndAsync();
            try
            {
                return Results.Ok(validator.Validate(ProjectArchive.Parse(raw)));
            }
            catch (Exception ex) when (ex is JsonException or FormatException)
            {
                return Problem(400, "存档内容读不了：" + ex.Message);
            }
        });

        // 当前部署的流程定义（编译结果，节点树）
        api.MapGet("/flow", (FlowRuntime flows) =>
            flows.GetFlow() is { } f ? Results.Ok(f) : Problem(404, "还没有可运行的流程（没部署，或者编译有错误）"));

        // ---- 运行 ----

        api.MapGet("/runs", (FlowRuntime flows) => flows.Runs());

        api.MapGet("/runs/current", (FlowRuntime flows) =>
            flows.Current is { } r ? Results.Ok(r) : Problem(404, "还没有运行过流程"));

        api.MapGet("/runs/{id}", (string id, FlowRuntime flows) =>
            flows.GetRun(id) is { } r ? Results.Ok(r) : Problem(404, $"没有运行 {id}"));

        api.MapGet("/runs/{id}/variables", (string id, FlowRuntime flows) =>
            flows.GetVariables(id) is { } v ? Results.Ok(v) : Problem(404, $"没有运行 {id}"));

        // 开始运行。请求体可以不给（用部署时的设置）。
        api.MapPost("/runs", async (HttpRequest request, FlowRuntime flows, CancellationToken ct) =>
        {
            StartRunRequest body;
            try
            {
                var hasBody = request.ContentLength > 0 || (request.ContentLength == null && request.Headers.TransferEncoding.Count > 0);
                if (hasBody && !request.HasJsonContentType())
                    return Problem(415, "请求内容要是 JSON（Content-Type: application/json）");
                body = hasBody ? await request.ReadFromJsonAsync<StartRunRequest>(ct) ?? new StartRunRequest() : new StartRunRequest();
            }
            catch (JsonException ex)
            {
                return Problem(400, "请求内容读不了：" + ex.Message);
            }
            return await Guard(async () =>
            {
                var run = await flows.StartAsync(body, ct);
                return Results.Created($"/api/v1/runs/{run.RunId}", run);
            });
        });

        api.MapPost("/runs/{id}/pause", (string id, FlowRuntime flows) => Guard(() => flows.PauseAsync(id)));
        api.MapPost("/runs/{id}/resume", (string id, FlowRuntime flows) => Guard(() => flows.ResumeAsync(id)));
        api.MapPost("/runs/{id}/stop", (string id, FlowRuntime flows) => Guard(() => flows.StopAsync(id)));

        // ---- 交互请求（取代对话框） ----

        api.MapGet("/interactions/pending", (InteractionManager interactions) => interactions.GetPending());

        // 回复：第一个有效回复生效；已经被别人回复 / 到点 / 作废的返回 409
        api.MapPost("/interactions/{id}/respond", (string id, InteractionResponseRequest body, InteractionManager interactions) =>
            interactions.Respond(id, body.OptionId) switch
            {
                RespondOutcome.Accepted => Results.Ok(),
                RespondOutcome.NotFound => Problem(404, "这个请求不在了（已经处理过，或者流程已经结束）"),
                RespondOutcome.AlreadyResolved => Problem(409, "这个请求已经被处理了"),
                _ => Problem(400, $"没有选项「{body.OptionId}」"),
            });

        return app;
    }

    private static async Task<IResult> Guard<T>(Func<Task<T>> action)
    {
        try
        {
            var result = await action();
            return result as IResult ?? Results.Ok(result);
        }
        catch (FlowRuntimeException ex)
        {
            return Problem(ex.Status, ex.Message);
        }
    }

    private static IResult Problem(int status, string detail) => Results.Problem(detail, statusCode: status);
}
