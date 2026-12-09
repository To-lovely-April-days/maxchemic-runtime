using MaxChemical.Contracts;
using MaxChemical.Runtime.Core.Channels;
using MaxChemical.Runtime.Core.Devices;
using MaxChemical.Runtime.Core.Flows;
using MaxChemical.Runtime.Core.Tags;

namespace MaxChemical.Runtime.Api;

/// <summary>
/// 设备相关 REST 接口（架构 4.8.1）。
/// 还没有：登录 / 权限 / 控制权（4.5、4.10）和 POST /devices/{id}/commands/{name}——
/// 手动执行设备命令要等控制权和设备占用检查做好再开，否则会和运行中的流程抢设备。
/// 现在 Runtime 默认只监听 localhost。
/// </summary>
public static class DeviceEndpoints
{
    public static IEndpointRouteBuilder MapDeviceEndpoints(this IEndpointRouteBuilder app)
    {
        var api = app.MapGroup("/api/v1");

        api.MapGet("/device-types", (DevicePluginCatalog catalog) =>
            catalog.Types.Select(t => t.ToDto()).OrderBy(t => t.Category).ThenBy(t => t.Name).ToList());

        // 一种驱动的命令和参数表（流程设计器的属性面板用）。类型名或驱动的显示名都认。
        api.MapGet("/device-types/{typeName}/commands", (string typeName, DevicePluginCatalog catalog) =>
        {
            var entry = catalog.TryGetType(typeName, out var e) ? e : catalog.Types.FirstOrDefault(t => t.Template.Name == typeName);
            return entry != null ? Results.Ok(entry.Commands()) : Results.Problem($"没有驱动「{typeName}」", statusCode: StatusCodes.Status404NotFound);
        });

        // 一种驱动的配置参数（连接设置：串口号、波特率、站号……）
        api.MapGet("/device-types/{typeName}/parameters", (string typeName, DevicePluginCatalog catalog) =>
        {
            var entry = catalog.TryGetType(typeName, out var e) ? e : catalog.Types.FirstOrDefault(t => t.Template.Name == typeName);
            return entry != null ? Results.Ok(entry.ConfigParameters()) : Results.Problem($"没有驱动「{typeName}」", statusCode: StatusCodes.Status404NotFound);
        });

        // 一台已部署设备现在实际用的配置参数（Default 字段就是当前值）
        api.MapGet("/devices/{id}/parameters", (string id, IDeviceRegistry registry) =>
            registry.TryGet(id, out var device) ? Results.Ok(DeviceTypeEntry.CurrentParameters(device)) : NotFound(id));

        // 手动执行一条命令（设备面板的「调试」）。流程正在用这台设备、设备没连上时返回 409，原因是人话。
        api.MapPost("/devices/{id}/commands/{name}", async (string id, string name, ManualCommandRequest? body, ManualCommandService manual, CancellationToken ct) =>
        {
            try
            {
                return Results.Ok(await manual.ExecuteAsync(id, name, body ?? new ManualCommandRequest(), ct));
            }
            catch (FlowRuntimeException ex)
            {
                return Results.Problem(ex.Message, statusCode: ex.Status);
            }
        });

        // 最近手动发过的命令（每台设备 30 条，Runtime 重启后清空）和现在能不能发
        api.MapGet("/devices/{id}/commands/history", (string id, IDeviceRegistry registry, ManualCommandService manual) =>
            registry.Get(id) == null ? NotFound(id) : Results.Ok(new { blocked = manual.Blocked(id), history = manual.History(id) }));

        // 这台电脑上的串口和现在谁在用
        api.MapGet("/system/serial-ports", () =>
            System.IO.Ports.SerialPort.GetPortNames().Distinct().OrderBy(p => p)
                .Select(p => new SerialPortDto(p, MaxChemical.Core.SerialPortOwnership.OwnerOf(p))).ToList());

        api.MapGet("/devices", (IDeviceRegistry registry, TagStore tags) =>
            registry.GetAll().Select(d => WithTags(d, tags)).ToList());

        api.MapGet("/devices/{id}", (string id, IDeviceRegistry registry, TagStore tags) =>
            registry.Get(id) is { } d ? Results.Ok(WithTags(d, tags)) : NotFound(id));

        api.MapPost("/devices/{id}/connect", (string id, DeviceSupervisor supervisor, TagStore tags) =>
            supervisor.RequestConnect(id) is { } d ? Results.Accepted($"/api/v1/devices/{id}", WithTags(d, tags)) : NotFound(id));

        api.MapPost("/devices/{id}/disconnect", async (string id, DeviceSupervisor supervisor, TagStore tags, CancellationToken ct) =>
        {
            try
            {
                return await supervisor.DisconnectAsync(id, ct) is { } d ? Results.Ok(WithTags(d, tags)) : NotFound(id);
            }
            catch (TimeoutException ex)
            {
                return Results.Problem(ex.Message, statusCode: StatusCodes.Status409Conflict);
            }
        });

        api.MapPost("/devices/{id}/safe-state", async (string id, IDeviceRegistry registry, SafeStateService safeState, CancellationToken ct) =>
        {
            if (registry.Get(id) == null) return NotFound(id);
            var results = await safeState.EnterSafeStateAsync(SafeStateRequestReason.Manual, new[] { id }, ct);
            return Results.Ok(results[0]);
        });

        // 急停：先让正在运行的流程停下（不再发新命令），所有设备进入安全态，再等流程收尾。
        // 以后加权限时这个只要求「操作员」，不要求控制权（架构 4.8.1）。
        api.MapPost("/emergency-stop", async (SafeStateService safeState, FlowRuntime flows, CancellationToken ct) =>
        {
            var run = flows.CancelForEmergency();
            var results = await safeState.EnterSafeStateAsync(SafeStateRequestReason.Manual, null, ct);
            if (run != null) await flows.WaitFinishedAsync(run);
            return results;
        });

        api.MapGet("/channels", (ChannelManager channels) => channels.GetAll());

        api.MapGet("/system/health", (IDeviceRegistry registry, ChannelManager channels) =>
        {
            var devices = registry.GetAll();
            var byState = Enum.GetValues<DeviceRuntimeState>().ToDictionary(s => s, s => devices.Count(d => d.State == s));
            var faulted = devices.Where(d => d.State == DeviceRuntimeState.Faulted).Select(d => d.Id).ToList();
            var channelList = channels.GetAll();
            var healthy = faulted.Count == 0 && channelList.All(c => c.Health != ChannelHealth.Disconnected);
            return new SystemHealthDto(healthy, devices.Count, byState, faulted, channelList);
        });

        // ---- 实时数据（架构 4.3） ----

        // 快照：devices、tags 用逗号分隔；都不给就是全部。客户端连上 / 重连时先取一次，再收 TagsUpdated 增量。
        api.MapGet("/tags/snapshot", (string? devices, string? tags, TagStore store) =>
            store.Snapshot(SplitList(devices), SplitList(tags)));

        // 最近一段时间的数值（趋势曲线）：默认最近 30 分钟，最多 600 个点（超出时每段保留最小和最大值）
        api.MapGet("/tags/history", (string tag, double? minutes, int? maxPoints, TagStore store) =>
        {
            var to = DateTimeOffset.Now;
            var from = to - TimeSpan.FromMinutes(Math.Clamp(minutes ?? 30, 0.1, 24 * 60));
            return store.History(tag, from, to, Math.Clamp(maxPoints ?? 600, 2, 20000)) is { } h
                ? Results.Ok(h)
                : Results.Problem($"没有 Tag「{tag}」", statusCode: StatusCodes.Status404NotFound);
        });

        return app;
    }

    /// <summary>设备 + 它在 Tag Store 里的 Tag、最后更新时间、是否有过期的值。</summary>
    private static DeviceDto WithTags(DeviceDto d, TagStore store)
    {
        var tags = store.ForDevice(d.Id);
        return d with
        {
            Tags = tags,
            LastSampleAt = tags.Count == 0 ? null : tags.Max(t => t.Timestamp),
            Stale = tags.Any(t => t.Quality == TagQuality.Stale),
        };
    }

    private static string[]? SplitList(string? csv)
        => string.IsNullOrWhiteSpace(csv) ? null : csv.Split(',', StringSplitOptions.RemoveEmptyEntries | StringSplitOptions.TrimEntries);

    private static IResult NotFound(string id) => Results.Problem($"没有设备「{id}」", statusCode: StatusCodes.Status404NotFound);
}
