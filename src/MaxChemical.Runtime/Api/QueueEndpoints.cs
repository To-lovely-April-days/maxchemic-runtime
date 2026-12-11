using MaxChemical.Contracts;
using MaxChemical.Runtime.Core.Accounts;
using MaxChemical.Runtime.Core.Flows;
using MaxChemical.Runtime.Core.Materials;
using MaxChemical.Runtime.Core.Queue;

namespace MaxChemical.Runtime.Api;

/// <summary>
/// 排队（画板 Helm-Queue）。登录了就能看；加、删、换顺序、开始 / 停下队列要操作员和控制权（ApiGate）；
/// 停止队列连同正在跑的流程和「停止整个流程」一样要签名、写原因。
/// </summary>
public static class QueueEndpoints
{
    public static IEndpointRouteBuilder MapQueueEndpoints(this IEndpointRouteBuilder app)
    {
        var api = app.MapGroup("/api/v1/queue");

        api.MapGet("", (RunQueueService q) => q.Get());

        // 排进来之前查设备冲突（只看不改，登录了就能看）
        api.MapGet("/check", (string projectId, RunQueueService q) => Guard(() => q.Check(projectId)));

        api.MapPost("/items", (AddQueueItemRequest body, HttpContext http, RunQueueService q) => Guard(() =>
        {
            Need(http, Permissions.RunOperate);
            var added = q.Add(body.ProjectId ?? "", body.Note, body.Count, Who(http));
            http.Target(added.FirstOrDefault()?.ProjectName);
            http.Change(added.Count > 1 ? $"加了 {added.Count} 个" : null);
            return q.Get();
        }));

        api.MapPost("/doe", (AddQueueDoeRequest body, HttpContext http, RunQueueService q) => Guard(() =>
        {
            Need(http, Permissions.RunOperate);
            var added = q.AddDoe(body.DoeId ?? "", body.Note, body.Count, Who(http));
            http.Target($"DOE「{added.FirstOrDefault()?.ProjectName}」");
            http.Change($"从 DOE 加了 {added.Count} 次");
            return q.Get();
        }));

        api.MapDelete("/items/{id}", (string id, HttpContext http, RunQueueService q) => Guard(() =>
        {
            Need(http, Permissions.RunOperate);
            var gone = q.Remove(id);
            http.Target(gone.ProjectName);
            return q.Get();
        }));

        // 这一个等不等前一个做完：正文 { "on": true }
        api.MapPost("/items/{id}/after-previous", (string id, HttpContext http, RunQueueService q) => Guard(() =>
        {
            Need(http, Permissions.RunOperate);
            var on = http.BodyBool("on") ?? true;
            var i = q.SetAfterPrevious(id, on);
            http.Target(i.ProjectName);
            http.Change(on ? "等前一个做完再开始" : "前一个开始了、设备不冲突就一起跑");
            return q.Get();
        }));

        api.MapPost("/order", (QueueOrderRequest body, HttpContext http, RunQueueService q) => Guard(() =>
        {
            Need(http, Permissions.RunOperate);
            q.Reorder(body.Ids ?? Array.Empty<string>());
            return q.Get();
        }));

        api.MapPost("/settings", (QueueSettingsRequest body, HttpContext http, RunQueueService q) => Guard(() =>
        {
            Need(http, Permissions.RunOperate);
            q.Settings(body.OnError, body.PauseAfterCurrent, body.RinseProjectId);
            var rinse = q.Get();
            http.Change(string.Join(" · ", new[]
            {
                body.OnError switch { "pause" => "出问题时停下队列", "skip" => "出问题时跳过这一个", _ => null },
                body.PauseAfterCurrent switch { true => "这个做完就暂停队列", false => "做完接着下一个", _ => null },
                body.RinseProjectId switch { null => null, "" => "换下一个之前不冲洗", _ => $"换下一个之前先跑「{rinse.RinseProjectName}」冲洗管路" },
            }.Where(x => x != null)));
            return q.Get();
        }));

        api.MapPost("/clear", (HttpContext http, RunQueueService q) => Guard(() =>
        {
            Need(http, Permissions.RunOperate);
            http.Change($"清掉 {q.ClearFinished()} 个");
            return q.Get();
        }));

        api.MapPost("/start", (HttpContext http, RunQueueService q) => Guard(() =>
        {
            Need(http, Permissions.RunOperate);
            q.Start(Who(http));
            return q.Get();
        }));

        api.MapPost("/hold", (HttpContext http, RunQueueService q) => Guard(() =>
        {
            Need(http, Permissions.RunOperate);
            q.Hold($"{Who(http)}停下了队列");
            return q.Get();
        }));

        // 停止：队列停下，正在跑的流程也停止（正文 reason + signature，ApiGate 核对）
        api.MapPost("/stop", async (HttpContext http, RunQueueService q, FlowRuntime flows) =>
        {
            try
            {
                Need(http, Permissions.RunStop);
                var reason = http.BodyString("reason");
                q.Stop($"{Who(http)}停止了队列" + (string.IsNullOrWhiteSpace(reason) ? "" : "：" + reason.Trim()));
                if (q.CurrentRunId() is { } runId && flows.GetRun(runId) is { } run
                    && run.State is not (FlowRunState.Completed or FlowRunState.Stopped or FlowRunState.Error))
                {
                    http.Target($"{run.FlowName} · {runId}");
                    await flows.StopAsync(runId, $"被{Who(http)}停止（停止队列）" + (string.IsNullOrWhiteSpace(reason) ? "" : "：" + reason.Trim()));
                }
                return Results.Ok(q.Get());
            }
            catch (FlowRuntimeException ex)
            {
                return Results.Problem(ex.Message, statusCode: ex.Status);
            }
        });

        return app;
    }

    public static IEndpointRouteBuilder MapMaterialEndpoints(this IEndpointRouteBuilder app)
    {
        var api = app.MapGroup("/api/v1/materials");

        api.MapGet("", (MaterialService m) => Guard(m.Get));
        // 排着的流程要用多少、够不够跑完整个队列（按流程里泵的流量 × 时间估）
        api.MapGet("/needs", (MaterialNeedService n) => Guard(n.Get));

        api.MapGet("/{id}/log", (string id, int? limit, MaterialService m) => Guard(() => m.Log(id, limit ?? 200)));

        api.MapPost("", (SaveMaterialRequest body, HttpContext http, MaterialService m) => Guard(() =>
        {
            Need(http, Permissions.MaterialEdit);
            var isNew = string.IsNullOrEmpty(body.Material?.Id);
            var saved = m.Save(body.Material ?? throw FlowRuntimeException.BadRequest("没有原料"), Who(http));
            http.Target($"{saved.Id} · {saved.Name}");
            http.Change((isNew ? "登记 · " : "改 · ") + $"{saved.Amount:0.###} {saved.Unit}" + (saved.Batch != null ? $" · 批号 {saved.Batch}" : ""));
            return saved;
        }));

        api.MapDelete("/{id}", (string id, HttpContext http, MaterialService m) => Guard(() =>
        {
            Need(http, Permissions.MaterialEdit);
            var gone = m.Delete(id, Who(http));
            http.Target($"{gone.Id} · {gone.Name}");
            return gone;
        }));

        api.MapPost("/{id}/refill", (string id, RefillMaterialRequest body, HttpContext http, MaterialService m) => Guard(() =>
        {
            Need(http, Permissions.MaterialRefill);
            var before = m.Get().Items.FirstOrDefault(x => x.Id == id)?.Amount;
            var saved = m.Refill(id, body, Who(http));
            http.Target($"{saved.Id} · {saved.Name}");
            http.Change($"{before:0.###} → {saved.Amount:0.###} {saved.Unit}" + (body.NewBatch ? $" · 新的一批 {saved.Batch}" : ""));
            return saved;
        }));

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
