using DevicePlugins.Devices;
using MaxChemical.Contracts;
using Microsoft.Extensions.Logging;
using Microsoft.Extensions.Options;

namespace MaxChemical.Runtime.Core.Devices;

/// <summary>
/// 让设备进入安全态（架构 4.2.5）。实现了 ISafeStateCapable 的驱动调用它；没实现的退回 StopAllActiveStatesAsync。
/// 所有设备同时做，每台最多等 SafeStateTimeoutSeconds，一台失败或卡住不影响别的。
///
/// ⚠️ 这只是监控层尽力而为：设备不在线时命令发不出去。真正的安全保障要靠设备自身或 PLC 的断线保护。
/// </summary>
/// <summary>让设备进入安全状态（联锁用它，测试里可以换掉）。</summary>
public interface ISafeStateRunner
{
    Task<IReadOnlyList<SafeStateResultDto>> EnterSafeStateAsync(SafeStateRequestReason reason, IReadOnlyList<string>? deviceIds, CancellationToken ct);
}

public sealed class SafeStateService : ISafeStateRunner
{
    private readonly DeviceRegistry _registry;
    private readonly IOptionsMonitor<DeviceHostOptions> _options;
    private readonly ILogger<SafeStateService> _logger;

    public SafeStateService(DeviceRegistry registry, IOptionsMonitor<DeviceHostOptions> options, ILogger<SafeStateService> logger)
    {
        _registry = registry;
        _options = options;
        _logger = logger;
    }

    /// <param name="deviceIds">null 表示全部设备。</param>
    public async Task<IReadOnlyList<SafeStateResultDto>> EnterSafeStateAsync(SafeStateRequestReason reason, IReadOnlyList<string>? deviceIds, CancellationToken ct)
    {
        var results = new List<SafeStateResultDto>();
        List<DeviceSlot> targets;
        if (deviceIds == null)
        {
            targets = _registry.Slots.ToList();
        }
        else
        {
            targets = new List<DeviceSlot>();
            foreach (var id in deviceIds.Distinct())
            {
                if (_registry.TryGetSlot(id, out var slot)) targets.Add(slot);
                else results.Add(new SafeStateResultDto(id, false, "-", "没有这台设备"));
            }
        }

        _logger.LogWarning("进入安全态：原因 {Reason}，{Count} 台设备", reason, targets.Count);
        var timeout = TimeSpan.FromSeconds(Math.Max(1, _options.CurrentValue.SafeStateTimeoutSeconds));
        var driverReason = Map(reason);

        var done = await Task.WhenAll(targets.Select(slot => EnterOneAsync(slot, driverReason, timeout, ct))).ConfigureAwait(false);
        results.AddRange(done);

        foreach (var r in done.Where(r => !r.Succeeded))
            _logger.LogError("设备 {Id} 没能进入安全态（{Method}）：{Error}", r.DeviceId, r.Method, r.Error);
        _logger.LogWarning("安全态处理完成：{Ok}/{Total} 台成功", done.Count(r => r.Succeeded), done.Length);
        return results;
    }

    private async Task<SafeStateResultDto> EnterOneAsync(DeviceSlot slot, SafeStateReason reason, TimeSpan timeout, CancellationToken ct)
    {
        var device = slot.Device;
        var method = device is ISafeStateCapable ? nameof(ISafeStateCapable.EnterSafeStateAsync) : nameof(IDevice.StopAllActiveStatesAsync);
        using var cts = CancellationTokenSource.CreateLinkedTokenSource(ct);
        cts.CancelAfter(timeout);
        try
        {
            Task<bool> work = device is ISafeStateCapable capable
                ? capable.EnterSafeStateAsync(reason, cts.Token).ContinueWith(t => { t.GetAwaiter().GetResult(); return true; }, TaskScheduler.Default)
                : device.StopAllActiveStatesAsync();

            // 驱动不一定理会取消令牌，这里自己限时
            var first = await Task.WhenAny(work, Task.Delay(Timeout.InfiniteTimeSpan, cts.Token)).ConfigureAwait(false);
            if (first == work) cts.Cancel();   // 驱动已经做完，结束上面那个等待
            else
            {
                _ = work.ContinueWith(t => _ = t.Exception, TaskContinuationOptions.OnlyOnFaulted);
                return new SafeStateResultDto(slot.Id, false, method, $"超过 {timeout.TotalSeconds} 秒没有完成");
            }

            var ok = await work.ConfigureAwait(false);
            return new SafeStateResultDto(slot.Id, ok, method, ok ? null : "驱动返回失败");
        }
        catch (Exception ex)
        {
            return new SafeStateResultDto(slot.Id, false, method, ex.Message);
        }
    }

    private static SafeStateReason Map(SafeStateRequestReason reason) => reason switch
    {
        SafeStateRequestReason.FlowAborted => SafeStateReason.FlowAborted,
        SafeStateRequestReason.RuntimeShutdown => SafeStateReason.RuntimeShutdown,
        SafeStateRequestReason.CommunicationLost => SafeStateReason.CommunicationLost,
        SafeStateRequestReason.Recovery => SafeStateReason.Recovery,
        _ => SafeStateReason.Manual,
    };
}
