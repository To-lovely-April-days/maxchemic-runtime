using System.Text.Json;
using MaxChemical.Contracts;
using MaxChemical.Runtime.Core.Flows;
using MaxChemical.Runtime.Core.Projects;

namespace MaxChemical.Runtime.Api;

/// <summary>
/// 项目（工艺存档）接口（架构 4.8.1）。存档放在 Projects:Folder 文件夹里，格式和旧程序一样。
/// 读要登录；存 / 新建 / 删要工艺员（只能在现场工作站），部署要操作员 + 控制权（ApiGate 查）。
/// </summary>
public static class ProjectEndpoints
{
    public static IEndpointRouteBuilder MapProjectEndpoints(this IEndpointRouteBuilder app)
    {
        var api = app.MapGroup("/api/v1");

        api.MapGet("/projects", (ProjectStore store, FlowReviewStore reviews, FlowRuntime flows) => store.List(flows.GetDeployment()?.ProjectId).Select(p =>
        {
            try
            {
                var r = reviews.Review(p.Id);
                return p with
                {
                    PublishedVersion = reviews.Versions(p.Id).LastOrDefault()?.Version,
                    ReviewText = r == null ? null : r.Status == "Pending" ? $"v{r.Version} 等{r.Reviewer ?? "人"}审核" : $"v{r.Version} 被{r.ReturnedBy}退回",
                };
            }
            catch (FlowRuntimeException ex)
            {
                return p with { ReviewText = ex.Message };
            }
        }).ToList());

        // 存档原文（.mcp 的 JSON）
        api.MapGet("/projects/{id}", (string id, ProjectStore store) =>
            store.Read(id) is { } json ? Results.Text(json, "application/json") : Problem(404, $"没有项目「{id}」"));

        api.MapPut("/projects/{id}", async (string id, HttpContext http, HttpRequest request, ProjectStore store, FlowReviewStore reviews,
            MaxChemical.Runtime.Core.Devices.DeviceDebugService debug, ILoggerFactory logs, CancellationToken ct) =>
        {
            http.Target(id);
            using var reader = new StreamReader(request.Body);
            var json = await reader.ReadToEndAsync();
            try
            {
                reviews.SaveDraft(id, json);
                // 画布上删掉的设备：没部署、只是调试时建出来的那种跟着卸掉（断开，放掉它独占的串口）。卸不掉不影响保存
                try
                {
                    await debug.UnloadRemovedAsync(id, json, ct);
                }
                catch (Exception ex) when (ex is not OperationCanceledException)
                {
                    logs.CreateLogger("Projects").LogWarning(ex, "项目「{Id}」存好了，卸掉画布上删掉的设备时出错", id);
                }
                return Results.NoContent();
            }
            catch (Exception ex) when (ex is JsonException or FormatException or ArgumentException)
            {
                return Problem(400, "存档内容不对：" + ex.Message);
            }
            catch (FlowRuntimeException ex)
            {
                return Problem(ex.Status, ex.Message);
            }
        });

        api.MapPost("/projects", (HttpContext http, CreateProjectRequest body, ProjectStore store) =>
        {
            var id = store.Create(body.Name);
            http.Target(id);
            return Results.Created($"/api/v1/projects/{Uri.EscapeDataString(id)}", new { id });
        });

        // 示例项目：第一次用时「从示例开始」（画板 Helm-FirstRun）
        api.MapGet("/project-samples", (ProjectStore store) => store.Samples());

        api.MapPost("/project-samples/{sample}/copy", (string sample, HttpContext http, ProjectStore store) =>
        {
            http.Target(sample);
            try
            {
                var id = store.CopySample(sample);
                http.Change($"复制成「{id}」");
                return Results.Created($"/api/v1/projects/{Uri.EscapeDataString(id)}", new { id });
            }
            catch (FileNotFoundException ex) { return Problem(404, ex.Message); }
            catch (Exception ex) when (ex is ArgumentException or JsonException or FormatException) { return Problem(400, "示例读不了：" + ex.Message); }
        });

        // 导入项目文件：{ "name": "…（选填）", "content": "存档 JSON 原文" }
        api.MapPost("/projects/import", (HttpContext http, ImportProjectRequest body, ProjectStore store) =>
        {
            if (string.IsNullOrWhiteSpace(body.Content)) return Problem(400, "文件是空的");
            try
            {
                var id = store.Import(body.Content, body.Name);
                http.Target(id);
                http.Change(body.FileName != null ? $"从 {body.FileName} 导入" : null);
                return Results.Created($"/api/v1/projects/{Uri.EscapeDataString(id)}", new { id });
            }
            catch (Exception ex) when (ex is JsonException or FormatException or ArgumentException or InvalidOperationException)
            {
                return Problem(400, "这个文件不是能用的项目存档：" + ex.Message);
            }
        });

        // 删除 = 移到回收站
        api.MapDelete("/projects/{id}", (string id, ProjectStore store, FlowReviewStore reviews) =>
            Locked(reviews, id) is { } why ? Problem(409, why) : store.Delete(id) ? Results.NoContent() : Problem(404, $"没有项目「{id}」"));

        // 部署这个项目：按存档重新部署设备、编译流程（和 POST /deployment 一样，只是存档从项目文件夹里取）
        // 发布过的项目部署最新发布的版本（草稿里的改动发布以后才会跑）；没发布过的部署草稿
        // draft=true：试跑草稿（流程设计器的「跑一遍」）。只有 Runtime 在模拟模式时允许：实际设备上只跑发布过的版本
        api.MapPost("/projects/{id}/deploy", async (string id, bool? draft, HttpContext http, ProjectDeployer deployer, CancellationToken ct) =>
        {
            http.Target(id);
            try
            {
                var (d, change) = await deployer.DeployAsync(id, draft == true, ct);
                http.Change(change);
                return Results.Ok(d);
            }
            catch (FlowRuntimeException ex)
            {
                return Problem(ex.Status, ex.Message);
            }
        });

        // 当前部署的项目的画布布局（工艺画布页显示设备位置、管道，读数从 Tag 来）
        api.MapGet("/deployment/canvas", (FlowRuntime flows) =>
            flows.GetDeployedArchive() is { } a ? Results.Ok(a.Canvas) : Problem(404, "还没有部署项目"));

        return app;
    }

    private static string? Locked(FlowReviewStore reviews, string id)
    {
        try { return reviews.LockedWhy(id); }
        catch (FlowRuntimeException ex) { return ex.Message; }
    }

    private static IResult Problem(int status, string detail) => Results.Problem(detail, statusCode: status);
}
