using MaxChemical.Contracts;
using MaxChemical.Runtime.Core.Accounts;
using MaxChemical.Runtime.Core.Flows;
using MaxChemical.Runtime.Core.Samples;

namespace MaxChemical.Runtime.Api;

/// <summary>样品和位置（资源调度第 5 批）：位置要工艺员，登记、移、用完要操作员，都不要控制权（和原料一样）。</summary>
public static class SampleEndpoints
{
    public static IEndpointRouteBuilder MapSampleEndpoints(this IEndpointRouteBuilder app)
    {
        var api = app.MapGroup("/api/v1/samples");

        api.MapGet("", (SampleService s) => Guard(s.Get));
        api.MapGet("/scan", (string code, SampleService s) => Guard(() => s.Scan(code)));
        api.MapGet("/run/{runId}", (string runId, SampleService s) => Guard(() => s.OfRun(runId)));
        api.MapGet("/{id}/log", (string id, int? limit, SampleService s) => Guard(() => s.Log(id, limit ?? 200)));

        api.MapPost("/locations", (SaveSampleLocationRequest body, HttpContext http, SampleService s) => Guard(() =>
        {
            Need(http, Permissions.SampleLocationEdit);
            var isNew = string.IsNullOrEmpty(body.Location?.Id);
            var saved = s.SaveLocation(body.Location ?? throw FlowRuntimeException.BadRequest("没有位置"), Who(http));
            http.Target($"{saved.Code} · {saved.Name}");
            http.Change((isNew ? "加 · " : "改 · ") + (saved.Kind == "rack" ? $"架子 {saved.Rows} × {saved.Cols}" : "单个位置" + (saved.Capacity is { } c ? $" · 最多 {c} 个" : "")));
            return saved;
        }));

        api.MapDelete("/locations/{id}", (string id, HttpContext http, SampleService s) => Guard(() =>
        {
            Need(http, Permissions.SampleLocationEdit);
            var gone = s.DeleteLocation(id);
            http.Target($"{gone.Code} · {gone.Name}");
            return gone;
        }));

        api.MapPost("", (RegisterSampleRequest body, HttpContext http, SampleService s) => Guard(() =>
        {
            Need(http, Permissions.SampleMove);
            var saved = s.Register(body, Who(http));
            http.Target(saved.Id);
            http.Change($"{saved.Container} · {saved.Content}");
            return saved;
        }));

        api.MapPost("/{id}/move", (string id, MoveSampleRequest body, HttpContext http, SampleService s) => Guard(() =>
        {
            Need(http, Permissions.SampleMove);
            var saved = s.Move(id, body, Who(http));
            http.Target(saved.Id);
            var to = s.Get().Locations.FirstOrDefault(l => l.Id == saved.LocationId);
            http.Change($"→ {to?.Name ?? saved.LocationId}{(to != null ? $"（{to.Code}）" : "")}{(saved.Slot != null ? " · " + saved.Slot : "")}");
            return saved;
        }));

        api.MapPost("/{id}/wells", (string id, FillWellsRequest body, HttpContext http, SampleService s) => Guard(() =>
        {
            Need(http, Permissions.SampleMove);
            var before = s.Get().Samples.FirstOrDefault(x => string.Equals(x.Id, id?.Trim(), StringComparison.OrdinalIgnoreCase))?.Wells?.Count ?? 0;
            var saved = s.FillWells(id, body ?? throw FlowRuntimeException.BadRequest("没有内容"), Who(http));
            http.Target(saved.Id);
            var n = (body.Wells ?? Array.Empty<string>()).Select(w => w?.Trim().ToUpperInvariant()).Distinct().Count();
            var after = saved.Wells?.Count ?? 0;
            var clear = string.IsNullOrWhiteSpace(body.Content) && string.IsNullOrWhiteSpace(body.FromSampleId);
            http.Change(clear ? (before == after ? "要清的孔本来就是空的，没动" : $"清掉 {before - after} 个孔") : $"{n} 个孔：{(string.IsNullOrWhiteSpace(body.Content) ? "从 " + body.FromSampleId : body.Content!.Trim())}");
            return saved;
        }));

        api.MapPost("/{id}/used", (string id, SampleUsedRequest body, HttpContext http, SampleService s) => Guard(() =>
        {
            Need(http, Permissions.SampleMove);
            var saved = s.Used(id, Who(http), body?.Note);
            http.Target(saved.Id);
            http.Change("记成用完了" + (string.IsNullOrWhiteSpace(body?.Note) ? "" : " · " + body!.Note!.Trim()));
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
