using System.Text.Json;
using MaxChemical.Contracts;
using MaxChemical.Runtime.Core.Flows;

namespace MaxChemical.Runtime.Api;

/// <summary>
/// 流程相关 REST 接口（架构 4.8.1）。登录、权限、控制权、签名由 ApiGate 统一查（见 Permissions）：
/// 开始 / 暂停 / 接着跑 / 回复等待、部署要操作员 + 控制权；停止整个流程（含回复里选停止）还要签名、写原因。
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
        api.MapPost("/deployment", async (HttpContext http, HttpRequest request, bool? devices, FlowRuntime flows, CancellationToken ct) =>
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
            http.Target(archive.ProjectName);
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

        // 没结束的运行（几个实验同时跑时有几个）
        api.MapGet("/runs/active", (FlowRuntime flows) => flows.Active());

        // 每台分出去的设备归哪次运行（ISA-88 单元分配）
        api.MapGet("/allocations", (FlowRuntime flows) => flows.Allocations());

        // 排程：在跑的、队列里排着的几点开始、几点做完，每台设备什么时候被谁占着（OR-Tools CP-SAT 算的，只是预计）
        api.MapGet("/schedule", async (MaxChemical.Runtime.Core.Schedule.SchedulePlanner planner, CancellationToken ct) => await planner.GetAsync(ct));

        // 这次运行实际用的流程定义（部署可能已经换成了别的项目）
        api.MapGet("/runs/{id}/flow", (string id, FlowRuntime flows) =>
            flows.GetRunFlow(id) is { } f ? Results.Ok(f) : Problem(404, $"没有运行 {id}"));

        // 这次运行开始时的画布布局
        api.MapGet("/runs/{id}/canvas", (string id, FlowRuntime flows) =>
            flows.GetRunArchive(id) is { } a ? Results.Ok(a.Canvas) : Problem(404, $"运行 {id} 没有画布（Runtime 重启后恢复的运行看部署的画布）"));

        api.MapGet("/runs/{id}", (string id, FlowRuntime flows) =>
            flows.GetRun(id) is { } r ? Results.Ok(r) : Problem(404, $"没有运行 {id}"));

        api.MapGet("/runs/{id}/variables", (string id, FlowRuntime flows) =>
            flows.GetVariables(id) is { } v ? Results.Ok(v) : Problem(404, $"没有运行 {id}"));

        // 开始运行。请求体可以不给（用部署时的设置）。
        api.MapPost("/runs", async (HttpContext http, HttpRequest request, FlowRuntime flows, MaxChemical.Runtime.Core.History.HistoryRecorder history, CancellationToken ct) =>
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
                http.Target(flows.GetDeployment()?.ProjectName);
                var run = await flows.StartAsync(body, ct);
                http.Target($"{run.FlowName} · {run.RunId}");
                var session = http.AuthSession();
                history.NoteStarter(run.RunId, session?.DisplayName, session?.Where ?? ApiGate.OriginOf(http).Where);
                return Results.Created($"/api/v1/runs/{run.RunId}", run);
            });
        });

        // 暂停：正文选填 { "keepDevices": true, "reason": "…" }（不带正文 = 设备暂停正在做的、不写原因，和以前一样）
        api.MapPost("/runs/{id}/pause", (string id, HttpContext http, FlowRuntime flows) =>
        {
            NoteRun(http, flows, id);
            var keep = http.BodyBool("keepDevices") == true;
            var reason = http.BodyString("reason");
            http.Change(keep ? "设备保持现在的样子" : "设备暂停正在做的");
            var session = http.AuthSession();
            return Guard(() => flows.PauseAsync(id, new PauseRequest(keep, reason), session?.DisplayName, session?.Where ?? ApiGate.OriginOf(http).Where));
        });
        // 暂停着的时候补一句为什么
        api.MapPost("/runs/{id}/pause-reason", (string id, PauseReasonRequest body, HttpContext http, FlowRuntime flows) =>
        {
            NoteRun(http, flows, id);
            http.Change(body.Reason?.Trim() is { Length: > 60 } t ? t[..60] + "…" : body.Reason?.Trim());
            return Guard(() => flows.SetPauseReasonAsync(id, body.Reason ?? ""));
        });
        // 有要暂停流程的联锁还触发着时不让接着跑
        api.MapPost("/runs/{id}/resume", (string id, HttpContext http, FlowRuntime flows, MaxChemical.Runtime.Core.Interlocks.InterlockService interlocks) =>
        {
            NoteRun(http, flows, id);
            if (interlocks.BlocksResume(id == "current" ? flows.Current?.RunId : id) is { } no) return Task.FromResult(Results.Problem(no, statusCode: 409));
            return Guard(() => flows.ResumeAsync(id));
        });
        // 停止整个流程：正文 { "reason": "…", "signature": { "password": "…", "meaning": "Execute" } }（ApiGate 核对签名）
        api.MapPost("/runs/{id}/stop", (string id, HttpContext http, FlowRuntime flows) =>
        {
            NoteRun(http, flows, id);
            var reason = http.BodyString("reason");
            var who = http.AuthSession()?.DisplayName;
            return Guard(() => flows.StopAsync(id, $"被{who ?? "人"}停止" + (string.IsNullOrWhiteSpace(reason) ? "" : "：" + reason.Trim())));
        });

        // ---- 交互请求（取代对话框） ----

        api.MapGet("/interactions/pending", (InteractionManager interactions) => interactions.GetPending());

        // 回复：第一个有效回复生效；已经被别人回复 / 到点 / 作废的返回 409
        api.MapPost("/interactions/{id}/respond", (string id, HttpContext http, InteractionResponseRequest body, InteractionManager interactions, FlowRuntime flows) =>
        {
            if (interactions.Get(id) is { } req)
            {
                var run = flows.GetRun(req.RunId);
                http.Target((run != null ? $"{run.FlowName} · {run.RunId} · " : "") + req.Title);
                http.Change("选了「" + (req.Options.FirstOrDefault(o => o.Id == body.OptionId)?.Label ?? body.OptionId) + "」");
            }
            return interactions.Respond(id, body.OptionId) switch
            {
                RespondOutcome.Accepted => Results.Ok(),
                RespondOutcome.NotFound => Problem(404, "这个请求不在了（已经处理过，或者流程已经结束）"),
                RespondOutcome.AlreadyResolved => Problem(409, "这个请求已经被处理了"),
                _ => Problem(400, $"没有选项「{body.OptionId}」"),
            };
        });

        return app;
    }

    private static void NoteRun(HttpContext http, FlowRuntime flows, string id)
        => http.Target(flows.GetRun(id) is { } r ? $"{r.FlowName} · {r.RunId}" : id);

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
