using MaxChemical.Contracts;
using Microsoft.Extensions.Logging;
using Microsoft.Extensions.Options;

namespace MaxChemical.Runtime.Core.Devices;

/// <summary>
/// 监督器（架构 4.2.4）：每隔 CheckIntervalSeconds 看一遍所有设备。
/// - 该连没连上的：按退避间隔（1s、2s、4s……最长 30s）重连；
/// - 连续失败 FaultAfterFailures 次：标为 Faulted、报通讯故障，之后继续按最长间隔重试；
/// - 已连接的真实设备：每 HealthCheckIntervalSeconds 调一次驱动的 CheckConnectionAsync（旧程序的心跳定时器没人启动过）；
/// - 每台设备单独跑、单独兜异常，一台卡住或出错不影响别的设备。
/// 驱动的连接 / 检查卡住超过 OperationTimeoutSeconds 时按失败处理，但不会对同一台设备再发第二个操作，等它自己结束。
/// </summary>
public sealed class DeviceSupervisor
{
    private readonly DeviceRegistry _registry;
    private readonly IOptionsMonitor<DeviceHostOptions> _options;
    private readonly ILogger<DeviceSupervisor> _logger;
    private readonly SemaphoreSlim _wake = new(0, int.MaxValue);

    public DeviceSupervisor(DeviceRegistry registry, IOptionsMonitor<DeviceHostOptions> options, ILogger<DeviceSupervisor> logger)
    {
        _registry = registry;
        _options = options;
        _logger = logger;
    }

    private SupervisorOptions Opt => _options.CurrentValue.Supervisor;

    public async Task RunAsync(CancellationToken ct)
    {
        _logger.LogInformation("设备监督器已启动");
        while (!ct.IsCancellationRequested)
        {
            try
            {
                foreach (var slot in _registry.Slots)
                {
                    Dispatch(slot, ct);
                }
                // 没有设备要用的通道（串口、网关口）关掉。不等它：要等通道上正在进行的请求结束
                _ = _registry.CloseUnusedLinksAsync();
            }
            catch (Exception ex)
            {
                _logger.LogError(ex, "设备监督器本轮出错");
            }

            try
            {
                await _wake.WaitAsync(TimeSpan.FromSeconds(Math.Max(0.2, Opt.CheckIntervalSeconds)), ct).ConfigureAwait(false);
            }
            catch (OperationCanceledException)
            {
                break;
            }
        }
        _logger.LogInformation("设备监督器已停止");
    }

    /// <summary>要求连接（API 的「连接」按钮）。立刻唤醒监督器，不等退避。</summary>
    public DeviceDto? RequestConnect(string deviceId)
    {
        if (!_registry.TryGetSlot(deviceId, out var slot)) return null;
        slot.SetWantConnected(true);
        _wake.Release();
        return _registry.Get(deviceId);
    }

    /// <summary>要求断开（API 的「断开」按钮）。断开后监督器不再自动重连这台设备，直到再次要求连接；只有它在用的通道（串口、网关口）跟着关掉。</summary>
    public async Task<DeviceDto?> DisconnectAsync(string deviceId, CancellationToken ct)
    {
        if (!_registry.TryGetSlot(deviceId, out var slot)) return null;
        slot.SetWantConnected(false);

        var timeout = TimeSpan.FromSeconds(Math.Max(1, Opt.OperationTimeoutSeconds));
        if (!await slot.OperationLock.WaitAsync(timeout, ct).ConfigureAwait(false))
            throw new TimeoutException($"设备 {deviceId} 上一个操作还没结束，暂时不能断开");
        try
        {
            var (completed, _, _) = await WithTimeout(slot.Device.DisconnectAsync(), timeout, ct).ConfigureAwait(false);
            if (!completed) _logger.LogWarning("设备 {Id} 断开超时", deviceId);
            slot.Transition(DeviceRuntimeState.Disconnected, resetFailures: true);
        }
        finally
        {
            slot.OperationLock.Release();
        }
        // 这台断开了：只有它在用的串口 / 网关口放掉（同一个口上还有别的设备要连着的不关）
        await _registry.CloseUnusedLinksAsync().ConfigureAwait(false);
        return _registry.Get(deviceId);
    }

    private void Dispatch(DeviceSlot slot, CancellationToken ct)
    {
        if (slot.Retired) return;
        if (!slot.OperationLock.Wait(0)) return;   // 这台设备上一个操作还在进行

        _ = Task.Run(async () =>
        {
            Task? stillRunning = null;
            try
            {
                stillRunning = await SuperviseAsync(slot, ct).ConfigureAwait(false);
            }
            catch (OperationCanceledException) when (ct.IsCancellationRequested)
            {
            }
            catch (Exception ex)
            {
                _logger.LogError(ex, "监督设备 {Id} 时出错", slot.Id);
            }
            finally
            {
                if (stillRunning != null)
                {
                    // 驱动的操作超时了但还没结束：等它结束再放开这台设备，避免对同一台设备并发操作
                    _ = stillRunning.ContinueWith(_ => slot.OperationLock.Release(), TaskScheduler.Default);
                }
                else
                {
                    slot.OperationLock.Release();
                }
            }
        }, CancellationToken.None);
    }

    /// <summary>处理一台设备一轮。返回值：超时但还没结束的驱动操作（没有则为 null）。</summary>
    private async Task<Task?> SuperviseAsync(DeviceSlot slot, CancellationToken ct)
    {
        var opt = Opt;
        var device = slot.Device;
        var now = DateTimeOffset.Now;
        var timeout = TimeSpan.FromSeconds(Math.Max(1, opt.OperationTimeoutSeconds));

        if (!slot.WantConnected)
        {
            if (!device.IsConnected && slot.State != DeviceRuntimeState.Disconnected)
                slot.Transition(DeviceRuntimeState.Disconnected, resetFailures: true);
            return null;
        }

        if (device.IsConnected)
        {
            if (slot.State != DeviceRuntimeState.Connected)
            {
                slot.Transition(DeviceRuntimeState.Connected, resetFailures: true);
                _logger.LogInformation("设备 {Id} 已连接", slot.Id);
            }

            var healthEvery = TimeSpan.FromSeconds(Math.Max(1, opt.HealthCheckIntervalSeconds));
            if (slot.Simulation || (slot.LastHealthCheckAt is { } last && now - last < healthEvery)) return null;

            slot.LastHealthCheckAt = now;
            var check = device.CheckConnectionAsync();
            var (completed, alive, _) = await WithTimeout(check, timeout, ct).ConfigureAwait(false);
            if (completed && alive) return null;

            Fail(slot, completed ? "连接检查失败：设备没有应答" : $"连接检查超过 {timeout.TotalSeconds} 秒没有结果", opt);
            if (!completed) return check;

            // 驱动的检查返回失败却没把自己的状态改掉时，主动断开，下一轮走重连（否则会在已连接 / 重连之间来回跳，永远到不了 Faulted）
            if (device.IsConnected)
            {
                var disconnect = device.DisconnectAsync();
                var (gone, _, _) = await WithTimeout(disconnect, timeout, ct).ConfigureAwait(false);
                if (!gone) return disconnect;
            }
            return null;
        }

        // 该连着但没连上
        if (slot.NextAttemptAt is { } next && next > now) return null;

        if (slot.State is DeviceRuntimeState.Disconnected or DeviceRuntimeState.Connected)
        {
            slot.Transition(slot.State == DeviceRuntimeState.Connected ? DeviceRuntimeState.Reconnecting : DeviceRuntimeState.Connecting);
            if (slot.State == DeviceRuntimeState.Reconnecting)
                _logger.LogWarning("设备 {Id} 掉线了（驱动状态 {Status}），开始重连", slot.Id, device.ConnectionStatus);
        }

        var connect = device.ConnectAsync();
        var (done, ok, error) = await WithTimeout(connect, timeout, ct).ConfigureAwait(false);
        if (done && ok)
        {
            slot.Transition(DeviceRuntimeState.Connected, resetFailures: true);
            slot.LastHealthCheckAt = DateTimeOffset.Now;
            _logger.LogInformation("设备 {Id} 已连接", slot.Id);
            return null;
        }

        Fail(slot, !done ? $"连接超过 {timeout.TotalSeconds} 秒没有结果"
                         : error != null ? $"连接出错：{error.Message}"
                         : $"连接失败（驱动状态 {device.ConnectionStatus}）", opt);
        return done ? null : connect;
    }

    private void Fail(DeviceSlot slot, string message, SupervisorOptions opt)
    {
        var failures = slot.RecordFailure(message, opt);
        var faultAt = Math.Max(1, opt.FaultAfterFailures);
        if (failures >= faultAt)
        {
            if (slot.State != DeviceRuntimeState.Faulted)
            {
                // 报警模块（架构 4.6）做好之前，通讯故障先记错误日志 + 推 DeviceStatusChanged
                _logger.LogError("设备 {Id} 通讯故障：连续 {Count} 次失败，最后一次：{Message}。继续每 {Seconds} 秒重试。",
                    slot.Id, failures, message, slot.Backoff.TotalSeconds);
            }
            slot.Transition(DeviceRuntimeState.Faulted, message);
        }
        else
        {
            _logger.LogWarning("设备 {Id} 第 {Count} 次失败：{Message}。{Seconds} 秒后重试。", slot.Id, failures, message, slot.Backoff.TotalSeconds);
            slot.Transition(DeviceRuntimeState.Reconnecting, message);
        }
    }

    /// <summary>等驱动操作，最多等 timeout。驱动抛异常按失败处理（error 带出来）。</summary>
    private static async Task<(bool Completed, bool Result, Exception? Error)> WithTimeout(Task<bool> task, TimeSpan timeout, CancellationToken ct)
    {
        using var delayCts = CancellationTokenSource.CreateLinkedTokenSource(ct);
        var first = await Task.WhenAny(task, Task.Delay(timeout, delayCts.Token)).ConfigureAwait(false);
        delayCts.Cancel();
        if (first != task)
        {
            // 超时或 Runtime 正在关闭：不再等，但也不抛——调用方把这个还在跑的任务交回 Dispatch，
            // 由它等驱动操作真正结束后才放开这台设备，卸载 / 断开不会和它同时进行
            ObserveLater(task);
            return (false, false, null);
        }
        try
        {
            return (true, await task.ConfigureAwait(false), null);
        }
        catch (Exception ex)
        {
            return (true, false, ex);
        }
    }

    /// <summary>超时放弃等待的任务，之后要是出异常也要观察掉，免得变成未观察异常。</summary>
    private static void ObserveLater(Task task)
        => _ = task.ContinueWith(t => _ = t.Exception, TaskContinuationOptions.OnlyOnFaulted | TaskContinuationOptions.ExecuteSynchronously);
}
