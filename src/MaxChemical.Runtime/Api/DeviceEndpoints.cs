using MaxChemical.Contracts;
using MaxChemical.Runtime.Core.Channels;
using MaxChemical.Runtime.Core.Devices;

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

        api.MapGet("/devices", (IDeviceRegistry registry) => registry.GetAll());

        api.MapGet("/devices/{id}", (string id, IDeviceRegistry registry) =>
            registry.Get(id) is { } d ? Results.Ok(d) : NotFound(id));

        api.MapPost("/devices/{id}/connect", (string id, DeviceSupervisor supervisor) =>
            supervisor.RequestConnect(id) is { } d ? Results.Accepted($"/api/v1/devices/{id}", d) : NotFound(id));

        api.MapPost("/devices/{id}/disconnect", async (string id, DeviceSupervisor supervisor, CancellationToken ct) =>
        {
            try
            {
                return await supervisor.DisconnectAsync(id, ct) is { } d ? Results.Ok(d) : NotFound(id);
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

        // 急停：所有设备进入安全态。以后加权限时这个只要求「操作员」，不要求控制权（架构 4.8.1）。
        api.MapPost("/emergency-stop", (SafeStateService safeState, CancellationToken ct) =>
            safeState.EnterSafeStateAsync(SafeStateRequestReason.Manual, null, ct));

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

        return app;
    }

    private static IResult NotFound(string id) => Results.Problem($"没有设备「{id}」", statusCode: StatusCodes.Status404NotFound);
}
