using MaxChemical.Contracts;
using MaxChemical.Runtime.Core.Accounts;
using MaxChemical.Runtime.Core.Flows;
using MaxChemical.Runtime.Core.Kinetics;

namespace MaxChemical.Runtime.Api;

/// <summary>反应动力学和热安全（docs/architecture/动力学和热安全.md）：看要登录；导入、改、删、拟合、算安全参数要工艺员，不要控制权（不碰设备）。</summary>
public static class KineticsEndpoints
{
    public static IEndpointRouteBuilder MapKineticsEndpoints(this IEndpointRouteBuilder app)
    {
        var api = app.MapGroup("/api/v1/kinetics");

        api.MapGet("", (KineticsService k) => Guard(k.Get));
        api.MapGet("/datasets/{id}/series", (string id, KineticsService k) => Guard(() => k.SeriesOf(id)));

        // 导入前看一眼（不存东西，看的人也能用）
        api.MapPost("/preview", (KinFileRequest body, KineticsService k) => Guard(() => k.Preview(body)));

        api.MapPost("/datasets", (KinImportRequest body, HttpContext http, KineticsService k) => Guard(() =>
        {
            Need(http);
            var d = k.Import(body, Who(http));
            http.Target(d.Name);
            http.Change($"导入 {d.FileName} · {d.Points} 点 · {d.Columns}");
            return d;
        }));

        api.MapPost("/datasets/{id}", (string id, SaveKinDatasetRequest body, HttpContext http, KineticsService k) => Guard(() =>
        {
            Need(http);
            var x = body.Dataset ?? throw FlowRuntimeException.BadRequest("没有内容");
            var d = k.Save(x with { Id = id });
            http.Target(d.Name);
            http.Change($"{(d.Mode == "isothermal" ? $"等温 {d.TemperatureC} ℃" : $"升温 {d.HeatingRateKMin} K/min")} · 基线 {(d.Baseline == "end" ? "末段水平线" : d.Baseline == "linear" ? "两端连直线" : "不扣")} · 积分 {d.Summary.QKJkg:0.0} kJ/kg");
            return d;
        }));

        api.MapDelete("/datasets/{id}", (string id, HttpContext http, KineticsService k) => Guard(() =>
        {
            Need(http);
            var name = k.Dataset(id)?.Name ?? id;
            k.Delete(id);
            http.Target(name);
            return new { ok = true };
        }));

        api.MapPost("/fit", async (KinFitRequest body, HttpContext http, KineticsService k, CancellationToken ct) => await GuardAsync(async () =>
        {
            Need(http);
            var f = await k.FitAsync(body, Who(http), ct);
            http.Target($"{f.Datasets.Count} 组");
            http.Change($"{f.Model} · Ea {f.EaKJmol.Value:0.0} kJ/mol · n {f.N.Value:0.00} · R² {f.R2:0.000}");
            return f;
        }));

        api.MapPost("/safety", async (KinSafetyInputDto body, HttpContext http, KineticsService k, CancellationToken ct) => await GuardAsync(async () =>
        {
            Need(http);
            var s = await k.SafetyAsync(body, Who(http), ct);
            http.Target($"Tp {body.TpC} ℃");
            http.Change($"ΔTad {s.DTadK:0} K · MTSR {s.MtsrC:0} ℃" + (s.Stoessel is { } c ? $" · {c} 级" : ""));
            return s;
        }));

        // 报告内容（界面排版、浏览器打印成 PDF）：登录了就能导，带校验码、记审计
        api.MapPost("/report", (KinReportRequest body, HttpContext http, KineticsService k, MaxChemical.Runtime.Core.Settings.SystemSettingsStore settings) => Guard(() =>
        {
            var r = k.Report(body, Who(http), settings.StationName);
            http.Target(r.Title);
            http.Change($"PDF · 校验码 {r.Fingerprint}");
            return r;
        }));

        return app;
    }

    private static string Who(HttpContext http) => http.AuthSession()?.DisplayName ?? "?";

    private static void Need(HttpContext http)
    {
        var s = http.AuthSession() ?? throw new FlowRuntimeException(401, "先登录");
        if (Permissions.Refuse(s.Role, Permissions.KineticsEdit) is { } no) throw new FlowRuntimeException(403, no);
    }

    private static IResult Guard<T>(Func<T> action)
    {
        try { return Results.Ok(action()); }
        catch (FlowRuntimeException ex) { return Results.Problem(ex.Message, statusCode: ex.Status); }
    }

    private static async Task<IResult> GuardAsync<T>(Func<Task<T>> action)
    {
        try { return Results.Ok(await action()); }
        catch (FlowRuntimeException ex) { return Results.Problem(ex.Message, statusCode: ex.Status); }
    }
}
