using MaxChemical.Contracts;
using MaxChemical.Runtime.Core.Devices;
using MaxChemical.Runtime.Core.Flows;
using MaxChemical.Runtime.Core.History;
using MaxChemical.Runtime.Core.Settings;

namespace MaxChemical.Runtime.Api;

/// <summary>
/// 设置页（画板 Helm-SetGeneral / SetData / SetDrivers / SetAbout）。登录了就能看；改设置、备份、导出诊断信息要管理员（ApiGate），都记审计。
/// </summary>
public static class SettingsEndpoints
{
    public static IEndpointRouteBuilder MapSettingsEndpoints(this IEndpointRouteBuilder app)
    {
        var api = app.MapGroup("/api/v1");

        api.MapGet("/settings", (SystemSettingsStore store) => store.Current);

        api.MapPut("/settings", (SystemSettingsRequest body, HttpContext http, SystemSettingsStore store) =>
        {
            try
            {
                var (s, change) = store.Update(body, http.AuthSession()?.DisplayName ?? "?");
                http.Target("设置");
                http.Change(change.Length > 0 ? change : "没改");
                return Results.Ok(s);
            }
            catch (FlowRuntimeException ex)
            {
                return Results.Problem(ex.Message, statusCode: ex.Status);
            }
        });

        api.MapGet("/system/storage", (SystemMaintenance m) => m.Storage());
        // 改「原始读数存多久」之前：按这个天数现在会删多少（签了名的不算）
        api.MapGet("/system/retention-preview", async (int days, HistoryWriter writer, TimeProvider time, CancellationToken ct) =>
        {
            if (days <= 0) return Results.Ok(new RetentionPreviewDto(days, 0, 0));
            try
            {
                var (runs, points) = await writer.Store.OldReadingsAsync(time.GetLocalNow().AddDays(-days), ct);
                return Results.Ok(new RetentionPreviewDto(days, runs, points));
            }
            catch (Exception ex) when (ex is System.Data.Common.DbException or InvalidOperationException or TimeoutException)
            {
                return Results.Problem($"运行记录库连不上，算不了：{ex.Message}", statusCode: 503);
            }
        });

        api.MapPost("/system/backup", async (HttpContext http, SystemMaintenance m, CancellationToken ct) =>
        {
            try
            {
                var b = await m.BackupAsync(ct);
                http.Target(b.File);
                http.Change($"{b.Bytes / 1024.0 / 1024.0:0.0} MB" + (b.Note != null ? " · " + b.Note : ""));
                return Results.Ok(b);
            }
            catch (FlowRuntimeException ex)
            {
                return Results.Problem(ex.Message, statusCode: ex.Status);
            }
            catch (OperationCanceledException)
            {
                return Results.Problem("备份被打断了，没做成", statusCode: 400);
            }
            catch (Exception ex) when (ex is IOException or UnauthorizedAccessException or InvalidOperationException or System.Data.Common.DbException)
            {
                return Results.Problem($"备份没做成：{ex.Message}", statusCode: 500);
            }
        });

        // 从备份恢复：只是记下来，下次启动 Runtime 时换上（现有的数据改名留着）
        api.MapPost("/system/restore", (RestoreRequest body, HttpContext http, SystemMaintenance m) =>
        {
            try
            {
                var r = m.ScheduleRestore(body.File, http.AuthSession()?.DisplayName ?? "?");
                http.Target(body.File);
                http.Change("下次启动 Runtime 时换上这份备份");
                return Results.Ok(r);
            }
            catch (FlowRuntimeException ex) { return Results.Problem(ex.Message, statusCode: ex.Status); }
            catch (Exception ex) when (ex is IOException or UnauthorizedAccessException) { return Results.Problem($"没记下来：{ex.Message}", statusCode: 500); }
        });
        api.MapDelete("/system/restore", (HttpContext http, SystemMaintenance m) =>
        {
            try
            {
                var r = m.CancelRestore();
                http.Target("从备份恢复");
                http.Change("不恢复了");
                return Results.Ok(r);
            }
            catch (FlowRuntimeException ex) { return Results.Problem(ex.Message, statusCode: ex.Status); }
            catch (Exception ex) when (ex is IOException or UnauthorizedAccessException) { return Results.Problem($"没取消掉：{ex.Message}", statusCode: 500); }
        });

        api.MapGet("/system/drivers", (DevicePluginCatalog catalog) => Drivers(catalog));

        api.MapGet("/system/about", (SystemSettingsStore store, RuntimeClock clock) => SystemMaintenance.About(store.StationName, clock.StartedAt));

        // 导出诊断信息：最近 7 天日志 + 版本、驱动、设置（不含实验数据、账号、审计）
        api.MapPost("/system/diagnostics", async (HttpContext http, SystemMaintenance m, SystemSettingsStore store, RuntimeClock clock, DevicePluginCatalog catalog, CancellationToken ct) =>
        {
            try
            {
                var stream = await m.DiagnosticsAsync(SystemMaintenance.About(store.StationName, clock.StartedAt), Drivers(catalog), store.Current, ct);
                http.Target("诊断信息");
                http.Change($"{stream.Length / 1024.0:0} KB");
                return Results.File(stream, "application/zip", $"诊断信息-{DateTime.Now:yyyyMMdd-HHmm}.zip");
            }
            catch (Exception ex) when (ex is IOException or UnauthorizedAccessException)
            {
                return Results.Problem($"诊断信息没打包成：{ex.Message}", statusCode: 500);
            }
        });

        return app;
    }

    private static DriversDto Drivers(DevicePluginCatalog catalog) =>
        new(catalog.PluginPath, catalog.Types.Select(t => t.ToDto()).OrderBy(t => t.Assembly, StringComparer.Ordinal).ThenBy(t => t.Name, StringComparer.Ordinal).ToList(), catalog.LoadErrors);
}
