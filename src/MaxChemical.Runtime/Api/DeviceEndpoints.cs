using MaxChemical.Contracts;
using MaxChemical.Runtime.Core.Channels;
using MaxChemical.Runtime.Core.Devices;
using MaxChemical.Runtime.Core.Flows;
using MaxChemical.Runtime.Core.Tags;

namespace MaxChemical.Runtime.Api;

/// <summary>
/// 设备相关 REST 接口（架构 4.8.1）。登录、权限、控制权由 ApiGate 统一查：
/// 发命令、连接 / 断开、安全态要操作员 + 控制权；急停任何登录的人都能按（现场工作站上不登录也能按）。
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

        // 这种驱动能不能选「经网关走 MQTT」：这台电脑上放没放它的 MQTT 说明文件
        api.MapGet("/device-types/{typeName}/mqtt", (string typeName, DevicePluginCatalog catalog) =>
            Results.Ok(new MqttSupportDto(MaxChemical.Runtime.Core.Mqtt.MqttGateway.Instance.Supports(typeName), typeName + ".json", catalog.MqttModelPath)));

        // 一台已部署设备现在实际用的配置参数（Default 字段就是当前值）
        api.MapGet("/devices/{id}/parameters", (string id, IDeviceRegistry registry) =>
            registry.TryGet(id, out var device) ? Results.Ok(DeviceTypeEntry.CurrentParameters(device)) : NotFound(id));

        // 手动执行一条命令（设备面板的「调试」）。流程正在用这台设备、设备没连上时返回 409，原因是人话。
        api.MapPost("/devices/{id}/commands/{name}", async (string id, string name, HttpContext http, ManualCommandRequest? body, ManualCommandService manual, IDeviceRegistry registry, CancellationToken ct) =>
        {
            body ??= new ManualCommandRequest();
            http.Target($"{DeviceName(registry, id)} · {name}");
            if (body.Parameters is { Count: > 0 } ps) http.Change(string.Join("，", ps.Select(kv => $"{kv.Key} = {kv.Value}")));
            try
            {
                // 署名是登录的人，不用请求体里的 Operator
                return Results.Ok(await manual.ExecuteAsync(id, name, body with { Operator = http.AuthSession()?.DisplayName ?? body.Operator }, ct));
            }
            catch (FlowRuntimeException ex)
            {
                return Results.Problem(ex.Message, statusCode: ex.Status);
            }
        });

        // 不部署就调试：把项目画布上的这台设备按现在的设置建出来（已经有、设置一样就不动）
        api.MapPost("/devices/{id}/load", async (string id, string? project, HttpContext http, DeviceDebugService debug, CancellationToken ct) =>
        {
            if (string.IsNullOrWhiteSpace(project)) return Results.Problem("没说是哪个项目", statusCode: StatusCodes.Status400BadRequest);
            try
            {
                var r = await debug.LoadAsync(project, id, ct);
                http.Target(r.Device.Name ?? id);
                http.Change(r.Created ? $"建出来调试（{(r.Device.Simulation ? "模拟" : "真机")}）" : "已经有了，没动");
                return Results.Ok(r);
            }
            catch (FlowRuntimeException ex)
            {
                return Results.Problem(ex.Message, statusCode: ex.Status);
            }
        });

        // 画布上删掉了一台没部署、只是调试时建出来的设备：从 Runtime 卸掉（断开，只有它在用的串口 / 网关口跟着放掉）
        api.MapPost("/devices/{id}/unload", async (string id, HttpContext http, DeviceDebugService debug, IDeviceRegistry registry, CancellationToken ct) =>
        {
            http.Target(DeviceName(registry, id));
            try
            {
                var removed = await debug.UnloadAsync(id, ct);
                http.Change(removed ? "画布上删掉了，卸掉" : "Runtime 里没有这台，没动");
                return Results.Ok(new { removed });
            }
            catch (FlowRuntimeException ex)
            {
                return Results.Problem(ex.Message, statusCode: ex.Status);
            }
        });

        // 单独把一台设备切到模拟或真机（以后部署、重启都按这个）
        api.MapPost("/devices/{id}/simulation", async (string id, SetDeviceSimulationRequest body, HttpContext http, DeviceDebugService debug, IDeviceRegistry registry, CancellationToken ct) =>
        {
            http.Target(DeviceName(registry, id));
            http.Change(body.Simulation ? "切到模拟" : "切到真机");
            try
            {
                var d = await debug.SetSimulationAsync(id, body.Simulation, ct);
                return d != null ? Results.Ok(d) : Results.NoContent();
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

        // 几个实验之间怎么用：用法、谁占着、谁在等、要不要人看（ISA-88 资源仲裁）
        api.MapGet("/devices/usage", (IDeviceRegistry registry, FlowRuntime flows) =>
            registry.GetAll().Select(d => flows.UseStateOf(d.Id)).ToList());
        api.MapGet("/devices/{id}/usage", (string id, FlowRuntime flows) => flows.UseStateOf(id));
        // 改用法：正在跑的实验照旧，下一个实验开始时按新的（要工艺员、现场）
        api.MapPost("/devices/{id}/usage", (string id, DeviceUsageDto body, HttpContext http, IDeviceRegistry registry, DeviceUsageStore store, FlowRuntime flows) =>
        {
            Noted(http, registry, id);
            try
            {
                var cmds = registry.TryGet(id, out var dev) ? dev.Commands?.Select(c => c.Name).ToList() : null;
                var before = store.Get(id);
                var saved = store.Set(body with { DeviceId = id }, http.AuthSession()?.DisplayName, cmds);
                http.Change(UsageText(before) + " → " + UsageText(saved));
                return Results.Ok(flows.UseStateOf(id));
            }
            catch (FlowRuntimeException ex)
            {
                return Results.Problem(ex.Message, statusCode: ex.Status);
            }
        });
        // 「要人看」：到现场看过了，可以再借出去
        api.MapPost("/devices/{id}/usage/clear-attention", (string id, HttpContext http, IDeviceRegistry registry, FlowRuntime flows) =>
        {
            Noted(http, registry, id);
            var why = flows.Arbiter.AttentionOf(id);
            if (!flows.Arbiter.ClearAttention(id)) return Results.Problem("这台设备不用人看", statusCode: StatusCodes.Status409Conflict);
            flows.ClearAlert?.Invoke($"turn:attention:{id}");
            http.Change("看过了：" + why);
            return Results.Ok(flows.UseStateOf(id));
        });

        api.MapGet("/devices/{id}", (string id, IDeviceRegistry registry, TagStore tags) =>
            registry.Get(id) is { } d ? Results.Ok(WithTags(d, tags)) : NotFound(id));

        api.MapPost("/devices/{id}/connect", (string id, HttpContext http, DeviceSupervisor supervisor, IDeviceRegistry registry, TagStore tags) =>
            Noted(http, registry, id) && supervisor.RequestConnect(id) is { } d ? Results.Accepted($"/api/v1/devices/{id}", WithTags(d, tags)) : NotFound(id));

        api.MapPost("/devices/{id}/disconnect", async (string id, HttpContext http, DeviceSupervisor supervisor, IDeviceRegistry registry, TagStore tags, CancellationToken ct) =>
        {
            Noted(http, registry, id);
            try
            {
                return await supervisor.DisconnectAsync(id, ct) is { } d ? Results.Ok(WithTags(d, tags)) : NotFound(id);
            }
            catch (TimeoutException ex)
            {
                return Results.Problem(ex.Message, statusCode: StatusCodes.Status409Conflict);
            }
        });

        api.MapPost("/devices/{id}/safe-state", async (string id, HttpContext http, IDeviceRegistry registry, SafeStateService safeState, CancellationToken ct) =>
        {
            Noted(http, registry, id);
            if (registry.Get(id) == null) return NotFound(id);
            var results = await safeState.EnterSafeStateAsync(SafeStateRequestReason.Manual, new[] { id }, ct);
            return Results.Ok(results[0]);
        });

        // 急停：先让所有在跑的流程停下（不再发新命令；几个实验同时跑时全部停，不分哪一路），所有设备进入安全态，再等流程收尾。
        // 任何登录的人都能按，不要签名、不要控制权；现场工作站上没登录也能按（ApiGate）。
        api.MapPost("/emergency-stop", async (HttpContext http, SafeStateService safeState, FlowRuntime flows, CancellationToken ct) =>
        {
            var runs = flows.CancelForEmergency();
            if (runs.Count > 0)
                http.Target(string.Join("；", runs.Select(run => flows.GetRun(run.RunId) is { } r ? $"{r.FlowName} · {r.RunId}" : run.RunId)));
            var results = await safeState.EnterSafeStateAsync(SafeStateRequestReason.Manual, null, ct);
            await Task.WhenAll(runs.Select(flows.WaitFinishedAsync));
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

    private static string DeviceName(IDeviceRegistry registry, string id) => registry.Get(id)?.Name ?? id;

    private static bool Noted(HttpContext http, IDeviceRegistry registry, string id)
    {
        http.Target(DeviceName(registry, id));
        return true;
    }

    private static string[]? SplitList(string? csv)
        => string.IsNullOrWhiteSpace(csv) ? null : csv.Split(',', StringSplitOptions.RemoveEmptyEntries | StringSplitOptions.TrimEntries);

    private static string UsageText(DeviceUsageDto u) => u.Mode switch
    {
        "turns" => $"轮流用（{(u.Priority == "fifo" ? "先要先给" : "急的先给")}，一次最多占 {u.MaxHoldMinutes:0.#} min{(u.HandOverCommand != null ? $"，交出去之前「{u.HandOverCommand}」" : "")}）",
        "shared" => $"同时用（最多 {u.Capacity} 个）",
        _ => "独占",
    };

    private static IResult NotFound(string id) => Results.Problem($"没有设备「{id}」", statusCode: StatusCodes.Status404NotFound);
}
