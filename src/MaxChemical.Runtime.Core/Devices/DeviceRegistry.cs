using System.Collections.Concurrent;
using System.Diagnostics.CodeAnalysis;
using DevicePlugins.Devices;
using MaxChemical.Contracts;
using MaxChemical.Core;
using MaxChemical.Runtime.Core.Channels;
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

    /// <summary>
    /// 有实验在跑时部署：已有的设备都留着不动（正被实验占着的、没变的、这次没提到的——冷水机、环境读数这些别的实验可能在看），
    /// 只把设置变了而且没被占着的换掉、把新的加上。keep 里（被占着的）设置不一样的也照旧，写进返回的错误里。不看运行租约。
    /// </summary>
    Task<IReadOnlyList<string>> LoadKeepingAsync(IReadOnlyList<DeviceInstanceConfig> configs, IReadOnlyCollection<string> keep, CancellationToken ct)
        => throw new NotSupportedException("这个设备注册表不支持边跑边部署");

    /// <summary>只补上还没有的设备（Runtime 重启后恢复几个实验：它们的设备不一定都在最后部署的项目里）。已有的不动。</summary>
    Task<IReadOnlyList<string>> AddMissingAsync(IReadOnlyList<DeviceInstanceConfig> configs, CancellationToken ct)
        => Task.FromResult<IReadOnlyList<string>>(Array.Empty<string>());

    /// <summary>这台设备部署时的设置（存进检查点，重启后按它补回来）。</summary>
    DeviceInstanceConfig? ConfigOf(string deviceId) => null;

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

    private readonly DeviceModeStore _modes;
    private readonly ChannelManager? _channels;

    public DeviceRegistry(DeviceInstanceFactory factory, IOptionsMonitor<DeviceHostOptions> options, ILogger<DeviceRegistry> logger, DeviceModeStore? modes = null, ChannelManager? channels = null)
    {
        _modes = modes ?? new DeviceModeStore();
        _channels = channels;
        _factory = factory;
        _options = options;
        _logger = logger;
    }

    public event EventHandler? Changed;
    public event EventHandler<DeviceStatusChangedDto>? StatusChanged;

    /// <summary>给监督器和安全态服务用：当前所有设备槽。</summary>
    internal IReadOnlyCollection<DeviceSlot> Slots => _slots.Values.ToList();

    /// <summary>设备列表。读数、Stale、LastSampleAt 不在这里填（在 Tag Store 里），由 API 层合起来。</summary>
    public IReadOnlyList<DeviceDto> GetAll() => _slots.Values.Select(s => s.ToDto()).OrderBy(d => d.Id).ToList();

    public DeviceDto? Get(string deviceId) => _slots.TryGetValue(deviceId, out var s) ? s.ToDto() : null;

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
            var old = await UnloadCoreAsync(ct).ConfigureAwait(false);

            var errors = new List<string>();
            var slots = new Dictionary<string, DeviceSlot>(StringComparer.Ordinal);
            Create(configs, slots, errors);
            _slots = slots;
            await ReleaseLinksAsync(old).ConfigureAwait(false);
            Changed?.Invoke(this, EventArgs.Empty);
            return errors;
        }
        finally
        {
            _deployLock.Release();
        }
    }

    public async Task<IReadOnlyList<string>> LoadKeepingAsync(IReadOnlyList<DeviceInstanceConfig> configs, IReadOnlyCollection<string> keep, CancellationToken ct)
    {
        await _deployLock.WaitAsync(ct).ConfigureAwait(false);
        try
        {
            var current = _slots;
            var busy = keep.ToHashSet(StringComparer.Ordinal);
            var errors = new List<string>();
            var replace = new List<DeviceInstanceConfig>();
            var add = new List<DeviceInstanceConfig>();
            foreach (var c in configs.Where(c => !string.IsNullOrWhiteSpace(c.Id)).GroupBy(c => c.Id).Select(g => g.First()))
            {
                if (!current.TryGetValue(c.Id, out var slot)) add.Add(c);
                else if (SameConfig(c, slot.Config)) continue;
                else if (busy.Contains(c.Id)) errors.Add($"设备「{c.Name ?? c.Id}」正被别的实验用着，这次部署里它的设置不一样，先照旧；那个实验做完以后再部署一次");
                else replace.Add(c);
            }
            if (replace.Count == 0 && add.Count == 0) return errors;

            var old = replace.Select(c => current[c.Id]).ToList();
            var slots = new Dictionary<string, DeviceSlot>(current, StringComparer.Ordinal);
            foreach (var c in replace) slots.Remove(c.Id);
            _slots = new Dictionary<string, DeviceSlot>(slots, StringComparer.Ordinal);   // 先摘下要换掉的，监督器不再碰它们
            await UnloadSlotsAsync(old, ct).ConfigureAwait(false);

            Create(replace.Concat(add), slots, errors);
            _slots = slots;
            await ReleaseLinksAsync(old).ConfigureAwait(false);
            _logger.LogInformation("有实验在跑时部署设备：换了 {Replaced} 台、加了 {Added} 台，别的不动", replace.Count, add.Count);
            Changed?.Invoke(this, EventArgs.Empty);
            return errors;
        }
        finally
        {
            _deployLock.Release();
        }
    }

    public async Task<IReadOnlyList<string>> AddMissingAsync(IReadOnlyList<DeviceInstanceConfig> configs, CancellationToken ct)
    {
        await _deployLock.WaitAsync(ct).ConfigureAwait(false);
        try
        {
            var current = _slots;
            var missing = configs.Where(c => !string.IsNullOrWhiteSpace(c.Id) && !current.ContainsKey(c.Id)).ToList();
            if (missing.Count == 0) return Array.Empty<string>();
            var errors = new List<string>();
            var slots = new Dictionary<string, DeviceSlot>(current, StringComparer.Ordinal);
            Create(missing, slots, errors);
            _slots = slots;
            Changed?.Invoke(this, EventArgs.Empty);
            return errors;
        }
        finally
        {
            _deployLock.Release();
        }
    }

    /// <summary>这台设备建出来会是模拟的还是真机：设备面板里选过的 → 设备设置里写的 → Devices:Simulation。</summary>
    public bool WillSimulate(DeviceInstanceConfig config)
        => _modes.Get(config.Id) ?? config.Simulation ?? _options.CurrentValue.Simulation;

    /// <summary>
    /// 加上一台，或者把已有的这一台按新设置重建（设备面板里不部署就调试、换了连接设置时用）。别的设备不动。
    /// 调的人先确认没有流程在用它。建不出来时抛 InvalidOperationException，原来那台已经卸掉了。
    /// </summary>
    public async Task PutAsync(DeviceInstanceConfig config, CancellationToken ct)
    {
        await _deployLock.WaitAsync(ct).ConfigureAwait(false);
        try
        {
            var slots = new Dictionary<string, DeviceSlot>(_slots, StringComparer.Ordinal);
            if (slots.Remove(config.Id, out var old))
            {
                _slots = new Dictionary<string, DeviceSlot>(slots, StringComparer.Ordinal);   // 先摘下来，监督器不再碰它
                await UnloadSlotsAsync(new[] { old }, ct).ConfigureAwait(false);
            }
            var errors = new List<string>();
            Create(new[] { config }, slots, errors);
            _slots = slots;
            if (old != null) await ReleaseLinksAsync(new[] { old }).ConfigureAwait(false);
            Changed?.Invoke(this, EventArgs.Empty);
            if (errors.Count > 0) throw new InvalidOperationException(errors[0]);
        }
        finally
        {
            _deployLock.Release();
        }
    }

    /// <summary>
    /// 卸掉一台：断开、释放，它独占的连接（串口、网关口）跟着关掉；同一个口上还有别的设备要用的不关。别的设备不动。
    /// 画布上删掉了一台没部署、只是调试时建出来的设备时用。调的人先确认没有流程在用它。没有这台返回 false。
    /// </summary>
    public async Task<bool> RemoveAsync(string deviceId, CancellationToken ct)
    {
        await _deployLock.WaitAsync(ct).ConfigureAwait(false);
        try
        {
            var slots = new Dictionary<string, DeviceSlot>(_slots, StringComparer.Ordinal);
            if (!slots.Remove(deviceId, out var old)) return false;
            _slots = slots;   // 先摘下来，监督器不再碰它
            await UnloadSlotsAsync(new[] { old }, ct).ConfigureAwait(false);
            await ReleaseLinksAsync(new[] { old }).ConfigureAwait(false);
            Changed?.Invoke(this, EventArgs.Empty);
            return true;
        }
        finally
        {
            _deployLock.Release();
        }
    }

    /// <summary>
    /// 把一台设备切到模拟或真机：记下来（以后部署、重启都按这个），已经建出来的那台按新模式重建。
    /// 调的人先确认没有流程在用它。
    /// </summary>
    public async Task SetSimulationAsync(string deviceId, bool simulation, CancellationToken ct)
    {
        _modes.Set(deviceId, simulation);
        if (_slots.TryGetValue(deviceId, out var slot) && slot.Simulation != simulation)
            await PutAsync(slot.Config, ct).ConfigureAwait(false);
    }

    public DeviceInstanceConfig? ConfigOf(string deviceId) => _slots.TryGetValue(deviceId, out var s) ? s.Config : null;

    /// <summary>两份设备设置连的是不是同一台、同样的连法（参数字典按内容比；显示名、自动连接不算）。</summary>
    internal static bool SameConfig(DeviceInstanceConfig a, DeviceInstanceConfig b)
        => System.Text.Json.JsonSerializer.Serialize(Normalize(a)) == System.Text.Json.JsonSerializer.Serialize(Normalize(b));

    private static object Normalize(DeviceInstanceConfig c) => new
    {
        c.Id, c.TypeName, c.Simulation,
        Parameters = c.Parameters?.OrderBy(p => p.Key, StringComparer.Ordinal).Select(p => new[] { p.Key, p.Value }).ToList(),
    };

    // 在部署锁里调：按设置创建设备，放进 slots（已有的 ID 跳过）
    private void Create(IEnumerable<DeviceInstanceConfig> configs, Dictionary<string, DeviceSlot> slots, List<string> errors)
    {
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
                    var simulation = _modes.Get(config.Id) ?? config.Simulation ?? globalSimulation;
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
    }

    public async Task UnloadAsync(CancellationToken ct)
    {
        ThrowIfLeased("卸载");
        await _deployLock.WaitAsync(ct).ConfigureAwait(false);
        try
        {
            ThrowIfLeased("卸载");
            var old = await UnloadCoreAsync(ct).ConfigureAwait(false);
            await ReleaseLinksAsync(old).ConfigureAwait(false);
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

    private async Task<IReadOnlyList<DeviceSlot>> UnloadCoreAsync(CancellationToken ct)
    {
        var old = _slots.Values.ToList();
        if (old.Count == 0) return old;
        _slots = new Dictionary<string, DeviceSlot>();
        await UnloadSlotsAsync(old, ct).ConfigureAwait(false);
        return old;
    }

    // ---- 连接（串口、网关口）跟着设备放掉 ----

    /// <summary>
    /// 在部署锁里、新的设备集合已经放好以后调：卸掉的这几台从通道的「谁借过」里划掉，再把没人用的通道关掉。
    /// 原样留着的（同一个 ID、设置一样、真机 / 模拟也一样，只是重新部署时重建了一遍）把借用记到新的那个名下：它的串口不用白关一次再开。
    /// </summary>
    private async Task ReleaseLinksAsync(IReadOnlyCollection<DeviceSlot> unloaded)
    {
        if (_channels == null) return;
        var now = _slots;
        foreach (var old in unloaded)
        {
            if (now.TryGetValue(old.Id, out var cur) && cur.Simulation == old.Simulation && SameConfig(cur.Config, old.Config))
                _channels.HandOver(old.Device, cur.Device);
            else
                _channels.Forget(old.Device);
        }
        await CloseUnusedLinksCoreAsync().ConfigureAwait(false);
    }

    /// <summary>
    /// 把没有设备要用的通道关掉（监督器每一轮、手动断开一台以后调）。正在部署 / 卸载时不做：那边做完自己会关。
    /// 每一轮都扫一遍是兜底：设备断开的那一下，驱动里正好有一条读数命令没做完，会把刚关掉的串口又打开。
    /// </summary>
    internal async Task CloseUnusedLinksAsync()
    {
        if (_channels == null) return;
        if (!await _deployLock.WaitAsync(0).ConfigureAwait(false)) return;
        try
        {
            await CloseUnusedLinksCoreAsync().ConfigureAwait(false);
        }
        finally
        {
            _deployLock.Release();
        }
    }

    // 在部署锁里调（设备集合这时候不会变）
    private async Task CloseUnusedLinksCoreAsync()
    {
        if (_channels == null) return;
        try
        {
            // 还要连着的（没点过断开）和还连着的设备：它们借过的通道留着
            var known = new HashSet<object>(ReferenceEqualityComparer.Instance);
            var needed = new HashSet<object>(ReferenceEqualityComparer.Instance);
            foreach (var slot in _slots.Values)
            {
                known.Add(slot.Device);
                bool connected;
                try { connected = slot.Device.IsConnected; } catch { connected = true; }
                if (slot.WantConnected || connected) needed.Add(slot.Device);
            }
            var closed = await _channels.CloseUnusedAsync(needed, known).ConfigureAwait(false);
            if (closed.Count > 0) _logger.LogInformation("没有设备在用了，已关闭通道：{Channels}", string.Join("、", closed));
        }
        catch (Exception ex)
        {
            _logger.LogWarning(ex, "关闭没人用的通道出错");
        }
    }

    private async Task UnloadSlotsAsync(IReadOnlyList<DeviceSlot> old, CancellationToken ct)
    {
        if (old.Count == 0) return;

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

    internal TimeSpan StaleAfter(DeviceSlot slot)
    {
        var configured = _options.CurrentValue.Supervisor.StaleAfterSeconds;
        if (configured > 0) return TimeSpan.FromSeconds(configured);
        var interval = (slot.Device as Device)?.AutoCollectIntervalMs ?? 1000;
        return TimeSpan.FromMilliseconds(Math.Max(5000, interval * 3));
    }

    public void Dispose()
    {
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

    public DeviceSlot(DeviceInstanceConfig config, IDevice device, bool simulation, Action<DeviceSlot, DeviceStatusChangedDto> onStatusChanged)
    {
        Config = config;
        Device = device;
        Simulation = simulation;
        WantConnected = config.AutoConnect;
        _onStatusChanged = onStatusChanged;
        device.ConnectionStatusChanged += OnDriverStatusChanged;
    }

    public string Id => Config.Id;
    public DeviceInstanceConfig Config { get; }
    public IDevice Device { get; }
    public bool Simulation { get; }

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

    /// <summary>设备的运行状态。Tags / Stale / LastSampleAt 留空，由 API 层从 Tag Store 补上。</summary>
    public DeviceDto ToDto()
    {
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
                LastSampleAt: null,
                Stale: false,
                Tags: Array.Empty<TagDto>(),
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
