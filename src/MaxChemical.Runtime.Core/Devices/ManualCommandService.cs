using System.Collections.Concurrent;
using System.Diagnostics;
using MaxChemical.Contracts;
using MaxChemical.Runtime.Core.Flows;
using Microsoft.Extensions.Logging;

namespace MaxChemical.Runtime.Core.Devices;

/// <summary>
/// 手动执行设备命令（设备面板的「调试」，架构 4.8.1 的 POST /devices/{id}/commands/{name}）。
/// 所有设备操作经过同一个入口：这里记日志（谁、什么时候、什么参数、结果），每台设备保留最近 30 条。
///
/// 控制权、权限还没做（4.5、4.10），先守住最要紧的一条：流程正在用这台设备时不让手动发命令（会和流程抢设备）。
/// 设备没连上时也不发。
/// </summary>
public sealed class ManualCommandService
{
    private const int Keep = 30;
    private static readonly TimeSpan Timeout = TimeSpan.FromSeconds(60);

    private readonly DeviceRegistry _registry;
    private readonly FlowRuntime _flows;
    private readonly ILogger<ManualCommandService> _logger;
    private readonly ConcurrentDictionary<string, LinkedList<ManualCommandResultDto>> _history = new(StringComparer.Ordinal);

    public ManualCommandService(DeviceRegistry registry, FlowRuntime flows, ILogger<ManualCommandService> logger)
    {
        _registry = registry;
        _flows = flows;
        _logger = logger;
    }

    public IReadOnlyList<ManualCommandResultDto> History(string deviceId)
    {
        if (!_history.TryGetValue(deviceId, out var list)) return Array.Empty<ManualCommandResultDto>();
        lock (list) return list.ToList();
    }

    /// <summary>为什么现在不能手动发命令；能发返回 null。</summary>
    public string? Blocked(string deviceId)
    {
        if (!_registry.TryGetSlot(deviceId, out var slot)) return "没有这台设备";
        if (UsedBy(deviceId) is { } flow) return $"流程「{flow}」{(_flows.RunUsing(deviceId) != null ? "正在用" : "会用到")}这台设备，调试要等流程结束或停止以后再做";
        if (slot.State != DeviceRuntimeState.Connected) return "设备没连上，命令发不出去";
        return null;
    }

    /// <summary>哪个没结束的流程在用（或者会用到）这台设备；没有是 null。</summary>
    public string? UsedBy(string deviceId)
    {
        if (_flows.RunUsing(deviceId) is { } run && run.State is not (FlowRunState.Completed or FlowRunState.Stopped or FlowRunState.Error))
            return run.FlowName;
        // 同时用的、按步骤借的：有在跑的实验会用到它（两步之间也可能马上就要用）
        return _flows.Active().FirstOrDefault(r => r.DeviceIds?.Contains(deviceId) == true || r.TurnDeviceIds?.Contains(deviceId) == true)?.FlowName;
    }

    public async Task<ManualCommandResultDto> ExecuteAsync(string deviceId, string commandName, ManualCommandRequest request, CancellationToken ct)
    {
        if (!_registry.TryGetSlot(deviceId, out var slot)) throw FlowRuntimeException.NotFound($"没有设备「{deviceId}」");
        if (Blocked(deviceId) is { } why) throw FlowRuntimeException.Conflict(why);

        var command = slot.Device.Commands?.FirstOrDefault(c => c.Name == commandName)
                      ?? throw FlowRuntimeException.NotFound($"设备「{deviceId}」没有命令「{commandName}」");
        if (command.AsyncAction == null && command.Action == null)
            throw FlowRuntimeException.BadRequest($"命令「{commandName}」没有实现");

        var given = request.Parameters ?? new Dictionary<string, string>();
        var known = command.InputParameters?.Variables?.Select(v => v.Name).ToHashSet(StringComparer.Ordinal) ?? new HashSet<string>();
        var unknown = given.Keys.Where(k => !known.Contains(k)).ToList();
        if (unknown.Count > 0) throw FlowRuntimeException.BadRequest($"命令「{commandName}」没有参数：{string.Join("、", unknown)}");

        var input = CommandParameters.Build(command, given);
        var at = DateTimeOffset.Now;
        var sw = Stopwatch.StartNew();
        _logger.LogInformation("手动执行设备命令：{Operator} 设备 {Device} 命令 {Command} 参数 {Params}",
            request.Operator ?? "（没署名）", deviceId, commandName, CommandParameters.Format(input));

        ManualCommandResultDto result;
        try
        {
            var work = command.AsyncAction != null ? Task.Run(() => command.AsyncAction(input)) : Task.Run(() => command.Action!(input));
            var output = await work.WaitAsync(Timeout, ct).ConfigureAwait(false);
            result = new ManualCommandResultDto(deviceId, commandName, given, true, CommandParameters.ToDictionary(output), null, at, sw.ElapsedMilliseconds, request.Operator);
        }
        catch (TimeoutException)
        {
            result = new ManualCommandResultDto(deviceId, commandName, given, false, null, $"{Timeout.TotalSeconds:0} 秒没回来", at, sw.ElapsedMilliseconds, request.Operator);
        }
        catch (Exception ex) when (ex is not OperationCanceledException)
        {
            result = new ManualCommandResultDto(deviceId, commandName, given, false, null, ex.Message, at, sw.ElapsedMilliseconds, request.Operator);
        }

        if (result.Success)
            _logger.LogInformation("手动命令完成：设备 {Device} 命令 {Command} 用时 {Ms}ms", deviceId, commandName, result.DurationMs);
        else
            _logger.LogWarning("手动命令没成功：设备 {Device} 命令 {Command}：{Error}", deviceId, commandName, result.Error);

        var list = _history.GetOrAdd(deviceId, _ => new LinkedList<ManualCommandResultDto>());
        lock (list)
        {
            list.AddFirst(result);
            while (list.Count > Keep) list.RemoveLast();
        }
        return result;
    }
}
