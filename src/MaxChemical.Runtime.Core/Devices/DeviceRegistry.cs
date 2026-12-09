using System.Collections.Concurrent;
using System.Diagnostics.CodeAnalysis;
using DevicePlugins.Devices;
using MaxChemical.Contracts;
using MaxChemical.Core;
using Microsoft.Extensions.Logging;
using Microsoft.Extensions.Options;

namespace MaxChemical.Runtime.Core.Devices;

/// <summary>
/// 设备注册表：运行中设备实例唯一的所有者（架构 3.2 原则 2、4.2.1），取代旧程序的画布设备集合和 RequestCanvasDevicesEvent。
/// 画布、监控、流程、小桐都只拿设备 ID，经注册表或 API 访问设备。
/// </summary>
public interface IDeviceRegistry
{
    IReadOnlyList<DeviceDto> GetAll();
    DeviceDto? Get(string deviceId);
    bool TryGet(string deviceId, out IDevice device);

    /// <summary>
    /// 按部署配置创建全部设备（先卸载已有的，卸载同 UnloadAsync，不做安全态）。单台设备创建失败不影响其余，错误逐条返回。
    /// 流程运行期间（有人持有运行租约）不允许，抛 InvalidOperationException。
    /// </summary>
    Task<IReadOnlyList<string>> LoadAsync(IReadOnlyList<DeviceInstanceConfig> configs, CancellationToken ct);

    /// <summary>
    /// 断开、释放全部设备。不做安全态：需要的话调用方先调 SafeStateService（Runtime 关闭时 DeviceHostService 会先做）。
    /// 流程运行期间不允许。
    /// </summary>
    Task UnloadAsync(CancellationToken ct);

    /// <summary>流程运行期间持有：持有期间不能重新部署或卸载设备（否则运行中的流程引用的设备会被换掉）。</summary>
    IDisposable AcquireRunLease(string owner);

    /// <summary>设备集合变了（部署 / 卸载）。</summary>
    event EventHandler? Changed;

    /// <summary>某台设备的运行状态变了。</summary>
    event EventHandler<DeviceStatusChangedDto>? StatusChanged;
}

public sealed class DeviceRegistry : IDeviceRegistry, IDisposable
{
    private readonly DeviceInstanceFactory _factory;
    private readonly IOptionsMonitor<DeviceHostOptions> _options;
    private readonly ILogger<DeviceRegistry> _logger;
    private readonly SemaphoreSlim _deployLock = new(1, 1);
    private readonly object _leaseLock = new();
    private readonly HashSet<RunLease> _leases = new();
    private volatile IReadOnlyDictionary<string, DeviceSlot> _slots = new Dictionary<string, DeviceSlot>();

    public DeviceRegistry(DeviceInstanceFactory factory, IOptionsMonitor<DeviceHostOptions> options, ILogger<DeviceRegistry> logger)
    {
        _factory = factory;
        _options = options;
        _logger = logger;
        DeviceSampleHub.SampleCollected += OnSampleCollected;
    }

    public event EventHandler? Changed;
    public event EventHandler<DeviceStatusChangedDto>? StatusChanged;

    /// <summary>给监督器和安全态服务用：当前所有设备槽。</summary>
    internal IReadOnlyCollection<DeviceSlot> Slots => _slots.Values.ToList();

    public IReadOnlyList<DeviceDto> GetAll() => _slots.Values.Select(s => s.ToDto(StaleAfter(s))).OrderBy(d => d.Id).ToList();

    public DeviceDto? Get(string deviceId) => _slots.TryGetValue(deviceId, out var s) ? s.ToDto(StaleAfter(s)) : null;

    public bool TryGet(string deviceId, out IDevice device)
    {
        if (_slots.TryGetValue(deviceId, out var slot))
        {
            device = slot.Device;
            return true;
        }
        device = null!;
        return false;
    }

    internal bool TryGetSlot(string deviceId, [MaybeNullWhen(false)] out DeviceSlot slot) => _slots.TryGetValue(deviceId, out slot);

    public IDisposable AcquireRunLease(string owner)
    {
        var lease = new RunLease(this, owner);
        lock (_leaseLock) _leases.Add(lease);
        return lease;
    }

    private void ThrowIfLeased(string action)
    {
        lock (_leaseLock)
        {
            if (_leases.Count > 0)
                throw new InvalidOperationException($"流程正在运行（{string.Join("、", _leases.Select(l => l.Owner))}），现在不能{action}设备。请等流程结束或停止后再试。");
        }
    }

    public async Task<IReadOnlyList<string>> LoadAsync(IReadOnlyList<DeviceInstanceConfig> configs, CancellationToken ct)
    {
        ThrowIfLeased("重新部署");
        await _deployLock.WaitAsync(ct).ConfigureAwait(false);
        try
        {
            ThrowIfLeased("重新部署");
            await UnloadCoreAsync(ct).ConfigureAwait(false);

            var errors = new List<string>();
            var slots = new Dictionary<string, DeviceSlot>(StringComparer.Ordinal);
            var globalSimulation = _options.CurrentValue.Simulation;

            foreach (var config in configs)
            {
                if (string.IsNullOrWhiteSpace(config.Id))
                {
                    errors.Add($"有一台「{config.TypeName}」设备没有 ID，跳过");
                    continue;
                }
                if (slots.ContainsKey(config.Id))
                {
                    errors.Add($"设备 ID「{config.Id}」重复，只保留第一台");
                    continue;
                }
                try
                {
                    var simulation = config.Simulation ?? globalSimulation;
                    var device = _factory.Create(config, simulation);
                    var slot = new DeviceSlot(config, device, simulation, OnSlotStatusChanged);
                    slots[config.Id] = slot;
                    _logger.LogInformation("设备已部署：{Id}（{Type}{Sim}）", config.Id, device.GetType().Name, simulation ? "，模拟" : "");
                }
                catch (Exception ex)
                {
                    errors.Add($"设备「{config.Id}」创建失败：{ex.Message}");
                    _logger.LogError(ex, "设备 {Id}（{Type}）创建失败", config.Id, config.TypeName);
                }
            }

            _slots = slots;
            Changed?.Invoke(this, EventArgs.Empty);
            return errors;
        }
        finally
        {
            _deployLock.Release();
        }
    }

    public async Task UnloadAsync(CancellationToken ct)
    {
        ThrowIfLeased("卸载");
        await _deployLock.WaitAsync(ct).ConfigureAwait(false);
        try
        {
            ThrowIfLeased("卸载");
            await UnloadCoreAsync(ct).ConfigureAwait(false);
            Changed?.Invoke(this, EventArgs.Empty);
        }
        finally
        {
            _deployLock.Release();
        }
    }

    /// <summary>Runtime 关闭时用：不管有没有运行租约都卸载（安全态已由宿主先做过）。</summary>
    internal async Task ShutdownAsync(CancellationToken ct)
    {
        await _deployLock.WaitAsync(ct).ConfigureAwait(false);
        try
        {
            await UnloadCoreAsync(ct).ConfigureAwait(false);
        }
        finally
        {
            _deployLock.Release();
        }
    }

    private async Task UnloadCoreAsync(CancellationToken ct)
    {
        var old = _slots.Values.ToList();
        if (old.Count == 0) return;
        _slots = new Dictionary<string, DeviceSlot>();

        var timeout = TimeSpan.FromSeconds(Math.Max(1, _options.CurrentValue.Supervisor.OperationTimeoutSeconds));
        await Task.WhenAll(old.Select(async slot =>
        {
            slot.Retire();
            // 等监督器对这台设备正在做的连接 / 检查结束，免得断开、释放和它同时进行
            var locked = await slot.OperationLock.WaitAsync(timeout, CancellationToken.None).ConfigureAwait(false);
            if (!locked) _logger.LogWarning("设备 {Id} 的连接操作 {Seconds} 秒还没结束，不再等，直接断开", slot.Id, timeout.TotalSeconds);
            try
            {
                var disconnect = slot.Device.DisconnectAsync();
                if (await Task.WhenAny(disconnect, Task.Delay(timeout, ct)).ConfigureAwait(false) != disconnect)
                    _logger.LogWarning("设备 {Id} 断开超时（{Seconds} 秒），直接释放", slot.Id, timeout.TotalSeconds);
            }
            catch (Exception ex)
            {
                _logger.LogWarning(ex, "设备 {Id} 断开出错", slot.Id);
            }
            try
            {
                (slot.Device as IDisposable)?.Dispose();
            }
            catch (Exception ex)
            {
                _logger.LogWarning(ex, "设备 {Id} 释放出错", slot.Id);
            }
            finally
            {
                if (locked) slot.OperationLock.Release();
            }
        })).ConfigureAwait(false);
        _logger.LogInformation("已卸载 {Count} 台设备", old.Count);
    }

    private void OnSlotStatusChanged(DeviceSlot slot, DeviceStatusChangedDto dto)
    {
        try { StatusChanged?.Invoke(this, dto); }
        catch (Exception ex) { _logger.LogError(ex, "设备状态变化的订阅方出错"); }
    }

    private void OnSampleCollected(object? sender, DeviceSampleEventArgs e)
    {
        if (string.IsNullOrEmpty(e.DeviceId) || !_slots.TryGetValue(e.DeviceId, out var slot)) return;
        slot.RecordSample(e);
    }

    internal TimeSpan StaleAfter(DeviceSlot slot)
    {
        var configured = _options.CurrentValue.Supervisor.StaleAfterSeconds;
        if (configured > 0) return TimeSpan.FromSeconds(configured);
        var interval = (slot.Device as Device)?.AutoCollectIntervalMs ?? 1000;
        return TimeSpan.FromMilliseconds(Math.Max(5000, interval * 3));
    }

    public void Dispose()
    {
        DeviceSampleHub.SampleCollected -= OnSampleCollected;
    }

    private sealed class RunLease : IDisposable
    {
        private readonly DeviceRegistry _owner;
        private int _disposed;

        public RunLease(DeviceRegistry owner, string name)
        {
            _owner = owner;
            Owner = name;
        }

        public string Owner { get; }

        public void Dispose()
        {
            if (Interlocked.Exchange(ref _disposed, 1) == 1) return;
            lock (_owner._leaseLock) _owner._leases.Remove(this);
        }
    }
}

/// <summary>注册表里的一台设备：驱动实例 + 监督器维护的运行状态。状态字段受 Gate 保护。</summary>
internal sealed class DeviceSlot
{
    private readonly Action<DeviceSlot, DeviceStatusChangedDto> _onStatusChanged;
    private readonly object _gate = new();
    private readonly ConcurrentDictionary<string, DeviceReadingDto> _readings = new();
    private readonly Dictionary<string, CollectableParameter> _collectables;

    public DeviceSlot(DeviceInstanceConfig config, IDevice device, bool simulation, Action<DeviceSlot, DeviceStatusChangedDto> onStatusChanged)
    {
        Config = config;
        Device = device;
        Simulation = simulation;
        WantConnected = config.AutoConnect;
        _onStatusChanged = onStatusChanged;
        _collectables = ((device as Device)?.CollectableParameters ?? Array.Empty<CollectableParameter>())
            .GroupBy(p => p.Name).ToDictionary(g => g.Key, g => g.First());
        device.ConnectionStatusChanged += OnDriverStatusChanged;
    }

    public string Id => Config.Id;
    public DeviceInstanceConfig Config { get; }
    public IDevice Device { get; }
    public bool Simulation { get; }
    public bool HasCollectables => _collectables.Count > 0;

    /// <summary>监督器串行处理一台设备：同一时刻只有一个连接 / 检查操作在跑。</summary>
    public SemaphoreSlim OperationLock { get; } = new(1, 1);

    // ---- 以下由监督器读写，受 _gate 保护 ----
    public bool WantConnected { get; private set; }
    public DeviceRuntimeState State { get; private set; } = DeviceRuntimeState.Disconnected;
    public int ConsecutiveFailures { get; private set; }
    public string? LastError { get; private set; }
    public DateTimeOffset? LastChangeAt { get; private set; }
    public DateTimeOffset? NextAttemptAt { get; private set; }
    public TimeSpan Backoff { get; private set; }
    public DateTimeOffset? LastHealthCheckAt { get; set; }
    public DateTimeOffset? LastSampleAt { get; private set; }
    public bool Retired { get; private set; }

    public void SetWantConnected(bool want)
    {
        lock (_gate)
        {
            WantConnected = want;
            if (want)
            {
                // 人手动要求连接：不用等退避
                NextAttemptAt = null;
            }
        }
    }

    public void Retire()
    {
        lock (_gate)
        {
            Retired = true;
            WantConnected = false;
        }
        Device.ConnectionStatusChanged -= OnDriverStatusChanged;
    }

    public void Transition(DeviceRuntimeState state, string? error = null, bool resetFailures = false)
    {
        DeviceStatusChangedDto? dto = null;
        lock (_gate)
        {
            if (resetFailures)
            {
                ConsecutiveFailures = 0;
                Backoff = TimeSpan.Zero;
                NextAttemptAt = null;
            }
            if (error != null) LastError = error;
            else if (state == DeviceRuntimeState.Connected) LastError = null;

            if (State != state)
            {
                State = state;
                LastChangeAt = DateTimeOffset.Now;
                dto = new DeviceStatusChangedDto(Id, State, Device.ConnectionStatus.ToString(), ConsecutiveFailures, LastError, LastChangeAt.Value);
            }
        }
        if (dto != null) _onStatusChanged(this, dto);
    }

    /// <summary>记一次失败并安排下次重试时间。返回失败后的连续失败次数。</summary>
    public int RecordFailure(string error, SupervisorOptions options)
    {
        lock (_gate)
        {
            ConsecutiveFailures++;
            LastError = error;
            var initial = TimeSpan.FromSeconds(Math.Max(0.1, options.InitialBackoffSeconds));
            var max = TimeSpan.FromSeconds(Math.Max(options.InitialBackoffSeconds, options.MaxBackoffSeconds));
            Backoff = Backoff == TimeSpan.Zero ? initial : TimeSpan.FromTicks(Math.Min(Backoff.Ticks * 2, max.Ticks));
            NextAttemptAt = DateTimeOffset.Now + Backoff;
            return ConsecutiveFailures;
        }
    }

    public void RecordSample(DeviceSampleEventArgs e)
    {
        var at = new DateTimeOffset(e.Timestamp);
        var variables = e.Output?.Variables;
        if (variables == null) return;
        foreach (var v in variables)
        {
            if (v?.Value == null) continue;
            double value;
            try { value = Convert.ToDouble(v.Value, System.Globalization.CultureInfo.InvariantCulture); }
            catch { continue; }
            var display = _collectables.TryGetValue(v.Name, out var cp) ? cp.DisplayName : (string.IsNullOrEmpty(v.HelpText) ? v.Name : v.HelpText);
            var unit = !string.IsNullOrEmpty(v.Unit) ? v.Unit : cp?.Unit ?? "";
            _readings[v.Name] = new DeviceReadingDto(v.Name, display, value, unit, at);
        }
        lock (_gate) LastSampleAt = at;
    }

    public bool IsStale(TimeSpan staleAfter)
    {
        if (!HasCollectables) return false;
        lock (_gate)
        {
            if (State != DeviceRuntimeState.Connected) return LastSampleAt != null;
            var since = LastSampleAt ?? LastChangeAt;
            return since != null && DateTimeOffset.Now - since.Value > staleAfter;
        }
    }

    public DeviceDto ToDto(TimeSpan staleAfter)
    {
        var stale = IsStale(staleAfter);
        List<string> active;
        try { active = Device.ActiveStates?.Select(s => s.StateName).ToList() ?? new List<string>(); }
        catch { active = new List<string>(); }
        lock (_gate)
        {
            return new DeviceDto(
                Id,
                string.IsNullOrWhiteSpace(Config.Name) ? Device.Name : Config.Name!,
                Device.GetType().Name,
                Device.Category,
                Simulation,
                State,
                Device.ConnectionStatus.ToString(),
                ConsecutiveFailures,
                LastError,
                LastChangeAt,
                LastSampleAt,
                stale,
                _readings.Values.OrderBy(r => r.Name).ToList(),
                active);
        }
    }

    /// <summary>驱动自己把连接状态改成 Error / Timeout（心跳、读写失败）时，交给监督器下一轮处理。</summary>
    private void OnDriverStatusChanged(object? sender, DeviceConnectionStatusChangedEventArgs e)
    {
        if (e.NewStatus is DeviceConnectionStatus.Error or DeviceConnectionStatus.Timeout)
        {
            lock (_gate)
            {
                if (State == DeviceRuntimeState.Connected) NextAttemptAt = null;
            }
        }
    }
}
