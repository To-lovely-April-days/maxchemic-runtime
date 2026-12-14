using DevicePlugins.Devices;
using MaxChemical.Contracts;
using MaxChemical.Core;
using MaxChemical.Runtime.Core.Devices;
using Microsoft.Extensions.Hosting;
using Microsoft.Extensions.Logging;
using Microsoft.Extensions.Options;

namespace MaxChemical.Runtime.Core.Tags;

/// <summary>
/// 把设备的数据接进 Tag Store（架构 4.2.3、4.3）。Tag 名：{设备ID}.{参数名}。
///
/// 两个来源：
/// 1. 自动采集样本（Device 基类按驱动声明的可监控参数定时读，经 DeviceSampleHub 发出）：
///    数值，按设备采集周期判断过期（默认周期 × 3、至少 5 秒）。
/// 2. 驱动的状态变化事件（ControlStateChanged，例如磁力搅拌器的 ExternalTemperature、SpeedSV）：
///    驱动只在值变了的时候发，所以这类 Tag 不按时间判过期；设备连上时用 GetCurrentState() 补一次当前值
///    （和旧界面初始化的做法一样）。命令执行状态（CommandState_*）不算过程数据，不进 Tag Store。
///
/// 质量：模拟设备的值是 Simulated；设备不在「已连接」状态时，它的所有 Tag 标成 Bad；
/// 重新连上时先标成 Stale（值是掉线前的），采集样本到了变回 Good，状态类 Tag 用 GetCurrentState() 刷新；
/// GetCurrentState() 里没有的状态类 Tag 要等它的值下次变化才回到 Good（驱动只在变化时发事件）。
/// 另外每秒检查一次过期。
/// </summary>
public sealed class DeviceTagBridge : BackgroundService
{
    private const string CommandStatePrefix = "CommandState_";

    private readonly DeviceRegistry _registry;
    private readonly TagStore _store;
    private readonly IOptionsMonitor<TagOptions> _options;
    private readonly ILogger<DeviceTagBridge> _logger;
    private readonly object _subLock = new();
    private readonly Dictionary<string, (IDevice Device, EventHandler<DeviceControlStateChangedEventArgs> Handler)> _subscribed = new(StringComparer.Ordinal);

    public DeviceTagBridge(DeviceRegistry registry, TagStore store, IOptionsMonitor<TagOptions> options, ILogger<DeviceTagBridge> logger)
    {
        _registry = registry;
        _store = store;
        _options = options;
        _logger = logger;
    }

    public override Task StartAsync(CancellationToken cancellationToken)
    {
        DeviceSampleHub.SampleCollected += OnSample;
        _registry.StatusChanged += OnStatusChanged;
        _registry.Changed += OnDevicesChanged;
        Resync();
        return base.StartAsync(cancellationToken);
    }

    public override async Task StopAsync(CancellationToken cancellationToken)
    {
        DeviceSampleHub.SampleCollected -= OnSample;
        _registry.StatusChanged -= OnStatusChanged;
        _registry.Changed -= OnDevicesChanged;
        lock (_subLock)
        {
            foreach (var (device, handler) in _subscribed.Values) device.ControlStateChanged -= handler;
            _subscribed.Clear();
        }
        await base.StopAsync(cancellationToken).ConfigureAwait(false);
    }

    /// <summary>后台：定时检查过期。</summary>
    protected override async Task ExecuteAsync(CancellationToken stoppingToken)
    {
        while (!stoppingToken.IsCancellationRequested)
        {
            try
            {
                _store.SweepStale(DateTimeOffset.Now);
            }
            catch (Exception ex)
            {
                _logger.LogError(ex, "检查 Tag 过期出错");
            }

            try
            {
                await Task.Delay(Math.Max(100, _options.CurrentValue.StaleSweepMs), stoppingToken).ConfigureAwait(false);
            }
            catch (OperationCanceledException)
            {
                break;
            }
        }
    }

    // ---- 设备集合变化：订阅新设备的状态事件，清掉已卸载设备的 Tag ----

    private void OnDevicesChanged(object? sender, EventArgs e)
    {
        try { Resync(); }
        catch (Exception ex) { _logger.LogError(ex, "设备集合变化后同步 Tag 出错"); }
    }

    private void Resync()
    {
        var toSeed = new List<DeviceSlot>();
        lock (_subLock)
        {
            // 在锁里取设备集合：两次 Resync 同时进行时，不会让旧的集合最后生效
            var current = _registry.Slots.ToDictionary(s => s.Id, StringComparer.Ordinal);
            foreach (var id in _subscribed.Keys.ToList())
            {
                var (device, handler) = _subscribed[id];
                if (current.TryGetValue(id, out var slot) && ReferenceEquals(slot.Device, device)) continue;
                device.ControlStateChanged -= handler;
                _subscribed.Remove(id);
                _store.RemoveDevice(id);
            }

            foreach (var slot in current.Values)
            {
                if (_subscribed.ContainsKey(slot.Id)) continue;
                var id = slot.Id;
                EventHandler<DeviceControlStateChangedEventArgs> handler = (_, args) => OnControlState(id, args);
                slot.Device.ControlStateChanged += handler;
                _subscribed[id] = (slot.Device, handler);
                if (slot.Device.IsConnected) toSeed.Add(slot);
            }
        }

        // GetCurrentState 是驱动代码，不在锁里调
        foreach (var slot in toSeed) SeedFromCurrentState(slot);
    }

    // ---- 来源 1：自动采集样本 ----

    private void OnSample(object? sender, DeviceSampleEventArgs e)
    {
        try
        {
            if (string.IsNullOrEmpty(e.DeviceId) || !_registry.TryGetSlot(e.DeviceId, out var slot)) return;
            var variables = e.Output?.Variables;
            if (variables == null) return;

            var quality = QualityFor(slot);
            var staleAfter = _registry.StaleAfter(slot);
            var at = new DateTimeOffset(e.Timestamp);
            var collectables = (slot.Device as Device)?.CollectableParameters ?? Array.Empty<CollectableParameter>();

            foreach (var v in variables)
            {
                if (v == null || string.IsNullOrEmpty(v.Name)) continue;
                var cp = collectables.FirstOrDefault(c => c.Name == v.Name);
                var display = cp?.DisplayName ?? (string.IsNullOrEmpty(v.HelpText) ? v.Name : v.HelpText);
                var unit = !string.IsNullOrEmpty(v.Unit) ? v.Unit : cp?.Unit ?? "";
                _store.Write($"{slot.Id}.{v.Name}", v.Value, at, quality, new TagMeta(slot.Id, display, unit, staleAfter, cp == null ? null : MeaningOf(slot.Device, cp)));
            }
        }
        catch (Exception ex)
        {
            // 订阅方出错不能影响驱动的采集循环
            _logger.LogError(ex, "处理设备 {Device} 的采集样本出错", e.DeviceId);
        }
    }

    // 采集来的值都是数。它在驱动里要是个状态（开关，或者写了「0 是什么、1 是什么」的数），把每个数的意思带上，界面显示成字。
    // 驱动是不会变的，一台设备的一个参数只查一次。
    private readonly System.Runtime.CompilerServices.ConditionalWeakTable<IDevice, System.Collections.Concurrent.ConcurrentDictionary<string, IReadOnlyList<ParameterChoiceDto>>> _meanings = new();

    private IReadOnlyList<ParameterChoiceDto> MeaningOf(IDevice device, CollectableParameter cp)
        => _meanings.GetOrCreateValue(device).GetOrAdd(cp.Name, _ => SampleMeaning(device, cp));

    /// <summary>可监控参数的来源（驱动某条读命令的某个输出）写的意思 → 采集值（数）对应的字。没写、不是状态就是空的。</summary>
    public static IReadOnlyList<ParameterChoiceDto> SampleMeaning(IDevice device, CollectableParameter cp)
    {
        var source = device.Commands?.FirstOrDefault(c => c.Name == cp.SourceCommand)?
            .OutputParameters?.Variables?.FirstOrDefault(v => v.Name == cp.SourceParam);
        switch (source)
        {
            case BooleanParameter b:
                // 开关采集成 1 / 0；驱动没写两边叫什么就是「是 / 否」
                string on = b.Choices.FirstOrDefault(c => c.Value == "true")?.Label ?? "是";
                string off = b.Choices.FirstOrDefault(c => c.Value == "false")?.Label ?? "否";
                return new[] { new ParameterChoiceDto("1", on), new ParameterChoiceDto("0", off) };
            case NumberParameter n when n.Choices.Count > 0:
                return n.Choices.Select(c => new ParameterChoiceDto(c.Value, c.Label)).ToList();
            default:
                return Array.Empty<ParameterChoiceDto>();
        }
    }

    // ---- 来源 2：驱动的状态变化事件 ----

    private void OnControlState(string deviceId, DeviceControlStateChangedEventArgs e)
    {
        try
        {
            if (string.IsNullOrEmpty(e.StateName) || e.StateName.StartsWith(CommandStatePrefix, StringComparison.Ordinal)) return;
            if (!IsScalar(e.StateValue)) return;
            if (!_registry.TryGetSlot(deviceId, out var slot)) return;

            var quality = QualityFor(slot);
            _store.Write($"{deviceId}.{e.StateName}", e.StateValue, new DateTimeOffset(e.Timestamp), quality, new TagMeta(deviceId));
        }
        catch (Exception ex)
        {
            _logger.LogError(ex, "处理设备 {Device} 的状态事件出错", deviceId);
        }
    }

    /// <summary>设备连上时用驱动缓存的当前状态补一次值（状态类 Tag 只在变化时推送，不补的话掉线重连后会一直不更新）。</summary>
    private void SeedFromCurrentState(DeviceSlot slot)
    {
        try
        {
            var states = slot.Device.GetCurrentState()?.States;
            if (states == null) return;
            var quality = QualityFor(slot);
            var now = DateTimeOffset.Now;
            // 自动采集的参数不用快照补：它们马上会有新样本，用驱动缓存的旧值标 Good 反而会掩盖「还没采到」
            var sampled = ((slot.Device as Device)?.CollectableParameters ?? Array.Empty<CollectableParameter>())
                .Select(c => c.Name).ToHashSet(StringComparer.Ordinal);
            foreach (var (name, value) in states)
            {
                if (string.IsNullOrEmpty(name) || name.StartsWith(CommandStatePrefix, StringComparison.Ordinal) || !IsScalar(value)) continue;
                if (NonProcessStates.Contains(name) || sampled.Contains(name)) continue;
                _store.Write($"{slot.Id}.{name}", value, now, quality, new TagMeta(slot.Id));
            }
        }
        catch (Exception ex)
        {
            _logger.LogWarning(ex, "读设备 {Device} 的当前状态出错", slot.Id);
        }
    }

    // ---- 质量跟着设备状态走 ----

    private void OnStatusChanged(object? sender, DeviceStatusChangedDto e)
    {
        try
        {
            if (e.State == DeviceRuntimeState.Connected)
            {
                // 值是掉线前的：先标 Stale，采集样本到了自然变回 Good；状态类 Tag 用驱动的当前状态刷新
                _store.SetDeviceQuality(e.DeviceId, TagQuality.Stale);
                if (_registry.TryGetSlot(e.DeviceId, out var slot)) SeedFromCurrentState(slot);
            }
            else
            {
                _store.SetDeviceQuality(e.DeviceId, TagQuality.Bad);
            }
        }
        catch (Exception ex)
        {
            _logger.LogError(ex, "按设备 {Device} 的状态更新 Tag 质量出错", e.DeviceId);
        }
    }

    /// <summary>
    /// 值的质量跟着监督器对设备的判断走：不在「已连接」状态时一律 Bad。
    /// （驱动自己认为连着时也会发样本和状态事件，比如监督器正在重连、驱动还没把状态改掉的那一会儿。）
    /// </summary>
    private static TagQuality QualityFor(DeviceSlot slot)
        => slot.State != DeviceRuntimeState.Connected ? TagQuality.Bad
         : slot.Simulation ? TagQuality.Simulated
         : TagQuality.Good;

    /// <summary>基类 GetCurrentState 带的连接信息，不是过程数据。</summary>
    private static readonly HashSet<string> NonProcessStates = new(StringComparer.Ordinal) { "DeviceId", "ComId", "IsConnected" };

    private static bool IsScalar(object? v) => v is null or bool or string or Enum
        or double or float or decimal or sbyte or byte or short or ushort or int or uint or long or ulong;
}
