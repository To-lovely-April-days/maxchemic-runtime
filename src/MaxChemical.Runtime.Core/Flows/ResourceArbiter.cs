using MaxChemical.Contracts;

namespace MaxChemical.Runtime.Core.Flows;

/// <summary>
/// 设备分给哪次运行（ISA-88 的资源仲裁 arbitration / 单元分配 unit allocation）。
/// 第 1 批只有「独占」：一次运行开始时把它用到的设备一次全部分给它（要么全拿到，要么一个都不拿），做完才放。
/// 跑的过程中不再要新的设备，所以几次运行之间不会互相卡死。
/// 只管「这台设备现在归谁」；安全（急停、联锁、安全态）照样由各自的服务管。
/// </summary>
public sealed class ResourceArbiter
{
    private sealed record Owner(string RunId, string FlowName, DateTimeOffset Since);

    private readonly object _lock = new();
    private readonly Dictionary<string, Owner> _units = new(StringComparer.Ordinal);

    /// <summary>分配变了（分出去、放回来）。</summary>
    public event EventHandler? Changed;

    private int _version;
    /// <summary>每分一次、放一次（哪怕这次运行没用设备）都加 1：排队 / DOE 等设备时看它变了没有再试。</summary>
    public int Version => Volatile.Read(ref _version);

    /// <summary>
    /// 把这些设备整个分给这次运行。有一台已经归了别的运行就一台都不分，抛 <see cref="UnitBusyException"/>（写清楚是哪台、归谁）。
    /// </summary>
    /// <param name="names">设备 ID → 给人看的名字（错误信息里用）。</param>
    internal void Allocate(string runId, string flowName, IReadOnlyCollection<string> deviceIds, IReadOnlyDictionary<string, string> names, DateTimeOffset now)
    {
        lock (_lock)
        {
            ThrowIfBusyLocked(runId, deviceIds, names);
            foreach (var id in deviceIds) _units[id] = new Owner(runId, flowName, now);
        }
        Interlocked.Increment(ref _version);
        if (deviceIds.Count > 0) Raise();
    }

    /// <summary>这些设备有被（runId 以外的）运行占着的就抛 <see cref="UnitBusyException"/>；不分配。</summary>
    internal void ThrowIfBusy(string? runId, IReadOnlyCollection<string> deviceIds, IReadOnlyDictionary<string, string> names)
    {
        lock (_lock) ThrowIfBusyLocked(runId, deviceIds, names);
    }

    private void ThrowIfBusyLocked(string? runId, IReadOnlyCollection<string> deviceIds, IReadOnlyDictionary<string, string> names)
    {
        var busy = deviceIds.Distinct(StringComparer.Ordinal)
            .Where(id => _units.TryGetValue(id, out var o) && o.RunId != runId)
            .Select(id => (Id: id, Name: names.TryGetValue(id, out var n) ? n : id, _units[id].FlowName, _units[id].RunId))
            .ToList();
        if (busy.Count == 0) return;
        var text = string.Join("；", busy.GroupBy(b => (b.FlowName, b.RunId))
            .Select(g => $"{string.Join("、", g.Select(b => b.Name))}正被「{g.Key.FlowName}」用着"));
        throw new UnitBusyException(text + "，它做完以后才能开始", busy.Select(b => b.RunId).Distinct().ToList());
    }

    /// <summary>这次运行占着的设备全部放回来。</summary>
    internal void Release(string runId)
    {
        bool any;
        lock (_lock)
        {
            var mine = _units.Where(p => p.Value.RunId == runId).Select(p => p.Key).ToList();
            foreach (var id in mine) _units.Remove(id);
            any = mine.Count > 0;
        }
        Interlocked.Increment(ref _version);
        if (any) Raise();
    }

    /// <summary>这台设备现在归哪次运行（没分出去是 null）。</summary>
    public string? OwnerOf(string deviceId)
    {
        lock (_lock) return _units.TryGetValue(deviceId, out var o) ? o.RunId : null;
    }

    /// <summary>现在分出去的设备。</summary>
    public IReadOnlyCollection<string> Allocated()
    {
        lock (_lock) return _units.Keys.ToList();
    }

    /// <summary>分给别的运行（不是 runId）的设备。</summary>
    public IReadOnlySet<string> AllocatedToOthers(string runId)
    {
        lock (_lock) return _units.Where(p => p.Value.RunId != runId).Select(p => p.Key).ToHashSet(StringComparer.Ordinal);
    }

    internal IReadOnlyList<(string DeviceId, string RunId, string FlowName, DateTimeOffset Since)> Snapshot()
    {
        lock (_lock) return _units.Select(p => (p.Key, p.Value.RunId, p.Value.FlowName, p.Value.Since)).OrderBy(x => x.Key, StringComparer.Ordinal).ToList();
    }

    private void Raise()
    {
        try { Changed?.Invoke(this, EventArgs.Empty); }
        catch (Exception) { /* 订阅方自己记日志 */ }
    }
}

/// <summary>要的设备正被别的运行占着（409）。Owners：占着的那几次运行。</summary>
public sealed class UnitBusyException : FlowRuntimeException
{
    public UnitBusyException(string message, IReadOnlyList<string> owners) : base(409, message) => Owners = owners;
    public IReadOnlyList<string> Owners { get; }
}
