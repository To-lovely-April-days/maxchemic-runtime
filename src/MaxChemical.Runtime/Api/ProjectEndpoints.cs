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

        api.MapGet("/projects", (ProjectStore store, FlowRuntime flows) => store.List(flows.GetDeployment()?.ProjectId));

        // 存档原文（.mcp 的 JSON）
        api.MapGet("/projects/{id}", (string id, ProjectStore store) =>
            store.Read(id) is { } json ? Results.Text(json, "application/json") : Problem(404, $"没有项目「{id}」"));

        api.MapPut("/projects/{id}", async (string id, HttpContext http, HttpRequest request, ProjectStore store) =>
        {
            http.Target(id);
            using var reader = new StreamReader(request.Body);
            var json = await reader.ReadToEndAsync();
            try
            {
                store.Save(id, json);
                return Results.NoContent();
            }
            catch (Exception ex) when (ex is JsonException or FormatException or ArgumentException)
            {
                return Problem(400, "存档内容不对：" + ex.Message);
            }
        });

        api.MapPost("/projects", (HttpContext http, CreateProjectRequest body, ProjectStore store) =>
        {
            var id = store.Create(body.Name);
            http.Target(id);
            return Results.Created($"/api/v1/projects/{Uri.EscapeDataString(id)}", new { id });
        });

        // 删除 = 移到回收站
        api.MapDelete("/projects/{id}", (string id, ProjectStore store) =>
            store.Delete(id) ? Results.NoContent() : Problem(404, $"没有项目「{id}」"));

        // 部署这个项目：按存档重新部署设备、编译流程（和 POST /deployment 一样，只是存档从项目文件夹里取）
        api.MapPost("/projects/{id}/deploy", async (string id, HttpContext http, ProjectStore store, FlowRuntime flows, CancellationToken ct) =>
        {
            http.Target(id);
            if (store.Read(id) is not { } json) return Problem(404, $"没有项目「{id}」");
            ProjectArchive archive;
            try
            {
                archive = ProjectArchive.Parse(json);
            }
            catch (Exception ex) when (ex is JsonException or FormatException)
            {
                return Problem(400, "存档读不了：" + ex.Message);
            }
            try
            {
                return Results.Ok(await flows.DeployAsync(archive, loadDevices: true, ct, json));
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

    private static IResult Problem(int status, string detail) => Results.Problem(detail, statusCode: status);
}
