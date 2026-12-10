using MaxChemical.Contracts;

namespace MaxChemical.Runtime.Core.Flows;

/// <summary>
/// 设备分给哪次运行（ISA-88 的资源仲裁 arbitration）。设备有三种用法（<see cref="DeviceUsageDto.Mode"/>）：
/// - 独占（单元分配 unit allocation）：一次运行开始时把它用到的独占设备一次全部分给它（要么全拿到，要么一个都不拿），做完才放；
/// - 同时用（shared-use）：开始时登记一个名额，名额满了就开始不了；
/// - 轮流用（exclusive-use resource，按步骤申请 / 释放）：开始时不分，用到的那一步（或「连着用」那一段）申请，一次只给一个，
///   要几台的一次全拿到；排队：急的先，同样急的先来先给，等太久的往前提；排在前面、要的设备还没空的，后面的不能插过去用它要的设备。
/// 独占设备开始时一次全拿到、「连着用」一次全拿到并且不能套，所以几次运行之间不会互相卡死。
/// 只管「这台设备现在归谁」；安全（急停、联锁、安全态）照样由各自的服务管。
/// </summary>
public sealed class ResourceArbiter
{
    private sealed record Owner(string RunId, string FlowName, DateTimeOffset Since, string? Step = null);

    private sealed class Waiter
    {
        public required string RunId;
        public required string FlowName;
        public required IReadOnlyList<string> Devices;
        public required bool Urgent;
        public required DateTimeOffset Since;
        public required TimeSpan BoostAfter;
        public string? Step;
        // 时间窗：最晚什么时候得开始（排在最前面，越早的越前）
        public DateTimeOffset? Deadline;
        public readonly TaskCompletionSource Done = new(TaskCreationOptions.RunContinuationsAsynchronously);
    }

    private readonly object _lock = new();
    private readonly Dictionary<string, Owner> _units = new(StringComparer.Ordinal);
    private readonly Dictionary<string, Owner> _turns = new(StringComparer.Ordinal);
    private readonly Dictionary<string, List<Owner>> _shares = new(StringComparer.Ordinal);
    private readonly List<Waiter> _waiters = new();
    private readonly Dictionary<string, string> _attention = new(StringComparer.Ordinal);
    private readonly TimeProvider _time;

    public ResourceArbiter(TimeProvider? time = null) => _time = time ?? TimeProvider.System;

    /// <summary>设备的用法（FlowRuntime 接上设备用法的设置；没接就都是独占，和第 1 批一样）。</summary>
    public Func<string, DeviceUsageDto>? Usage { get; set; }

    private DeviceUsageDto UsageOf(string id) => Usage?.Invoke(id) ?? new DeviceUsageDto(id);

    /// <summary>分配变了（分出去、放回来、有人开始等、「要人看」）。</summary>
    public event EventHandler? Changed;

    private int _version;
    /// <summary>每变一次加 1（哪怕这次运行没用设备）：排队 / DOE 等设备时看它变了没有再试。</summary>
    public int Version => Volatile.Read(ref _version);

    // ================= 开始时：独占、同时用 =================

    /// <summary>
    /// 一次运行开始：独占的设备整个分给它，同时用的设备各占一个名额，轮流用的不分（用到时再申请）。
    /// 有一台分不了就一台都不分，抛 <see cref="UnitBusyException"/>（写清楚是哪台、归谁）。
    /// </summary>
    /// <param name="names">设备 ID → 给人看的名字（错误信息里用）。</param>
    /// <returns>按步骤借的（轮流用的）设备：用法只在这里读一次，开始以后改了用法也不会两头都不管。</returns>
    internal IReadOnlySet<string> Allocate(string runId, string flowName, IReadOnlyCollection<string> deviceIds, IReadOnlyDictionary<string, string> names, DateTimeOffset now)
    {
        var turns = new HashSet<string>(StringComparer.Ordinal);
        lock (_lock)
        {
            ThrowIfBusyLocked(runId, deviceIds, names);
            foreach (var id in deviceIds.Distinct(StringComparer.Ordinal))
            {
                switch (UsageOf(id).Mode)
                {
                    case "turns": turns.Add(id); break;
                    case "shared":
                        if (!_shares.TryGetValue(id, out var list)) _shares[id] = list = new List<Owner>();
                        if (list.All(o => o.RunId != runId)) list.Add(new Owner(runId, flowName, now));
                        break;
                    default:
                        _units[id] = new Owner(runId, flowName, now);
                        break;
                }
            }
        }
        Bump();
        return turns;
    }

    /// <summary>这些设备开始时分不分得到（runId 以外的运行占着、名额满了）：分不到抛 <see cref="UnitBusyException"/>；不分配。</summary>
    internal void ThrowIfBusy(string? runId, IReadOnlyCollection<string> deviceIds, IReadOnlyDictionary<string, string> names)
    {
        lock (_lock) ThrowIfBusyLocked(runId, deviceIds, names);
    }

    private void ThrowIfBusyLocked(string? runId, IReadOnlyCollection<string> deviceIds, IReadOnlyDictionary<string, string> names)
    {
        string Name(string id) => names.TryGetValue(id, out var n) ? n : id;
        var busy = new List<(string Text, string RunId)>();
        foreach (var id in deviceIds.Distinct(StringComparer.Ordinal))
        {
            var u = UsageOf(id);
            if (u.Mode == "turns") continue;   // 用到时再排队
            if (_units.TryGetValue(id, out var o) && o.RunId != runId) { busy.Add(($"{Name(id)}正被「{o.FlowName}」用着", o.RunId)); continue; }
            if (_turns.TryGetValue(id, out var t) && t.RunId != runId) { busy.Add(($"{Name(id)}正被「{t.FlowName}」借着", t.RunId)); continue; }
            var sharers = _shares.TryGetValue(id, out var l) ? l.Where(x => x.RunId != runId).ToList() : new List<Owner>();
            if (u.Mode == "shared")
            {
                if (sharers.Count >= Math.Max(1, u.Capacity))
                    busy.Add(($"{Name(id)}最多 {Math.Max(1, u.Capacity)} 个实验同时用，已经满了（{string.Join("、", sharers.Select(s => $"「{s.FlowName}」"))}）", sharers[0].RunId));
            }
            else if (sharers.Count > 0)
                busy.Add(($"{Name(id)}正被{string.Join("、", sharers.Select(s => $"「{s.FlowName}」"))}一起用着", sharers[0].RunId));
        }
        if (busy.Count == 0) return;
        throw new UnitBusyException(string.Join("；", busy.Select(b => b.Text)) + "，它做完以后才能开始", busy.Select(b => b.RunId).Distinct().ToList());
    }

    // ================= 跑的时候：轮流用 =================

    /// <summary>
    /// 申请几台轮流用的设备（一次全拿到）。现在就能给就马上给；不然排队，轮到时返回。取消了就不排了。
    /// 「要人看」的设备不借出去，直到有人确认。
    /// </summary>
    /// <param name="boostAfter">等了这么久还没轮到就往前提一位（防止一直被急的插队）。</param>
    internal Task AcquireTurnsAsync(string runId, string flowName, IReadOnlyList<string> deviceIds, bool urgent, TimeSpan boostAfter, string? step, CancellationToken ct,
        DateTimeOffset? deadline = null)
    {
        var w = new Waiter
        {
            RunId = runId, FlowName = flowName, Devices = deviceIds.Distinct(StringComparer.Ordinal).ToList(), Urgent = urgent,
            Since = _time.GetLocalNow(), BoostAfter = boostAfter, Step = step, Deadline = deadline,
        };
        lock (_lock) _waiters.Add(w);
        Pump();
        Bump();   // 借到了，或者开始等了（界面上「在等」）
        if (w.Done.Task.IsCompleted) return w.Done.Task;
        var reg = ct.Register(() =>
        {
            bool removed;
            lock (_lock) removed = _waiters.Remove(w);
            if (removed)
            {
                w.Done.TrySetCanceled(ct);
                Pump();
                Bump();
            }
        });
        _ = w.Done.Task.ContinueWith(_ => reg.Dispose(), TaskScheduler.Default);
        return w.Done.Task;
    }

    /// <summary>还回来（之前先做「交出去之前」那条指令的是调用方）。attentionWhy 不为 null：同时标成「要人看」（在借给下一个之前）。</summary>
    internal void ReleaseTurns(string runId, IReadOnlyCollection<string> deviceIds, Func<string, string>? attentionWhy = null)
    {
        lock (_lock)
            foreach (var id in deviceIds)
                if (_turns.TryGetValue(id, out var o) && o.RunId == runId)
                {
                    _turns.Remove(id);
                    if (attentionWhy != null) _attention[id] = attentionWhy(id);
                }
        Pump();
        Bump();
    }

    /// <summary>重新看一遍谁该轮到（等太久往前提要靠时间推着走：FlowRuntime 定时调）。</summary>
    internal void Reconsider() => Pump();

    // 轮到谁：按顺序看排着的，能给的就给；排在前面还没轮到的，它要的设备后面的不能用
    private void Pump()
    {
        var granted = new List<Waiter>();
        lock (_lock)
        {
            var now = _time.GetLocalNow();
            var reserved = new HashSet<string>(StringComparer.Ordinal);
            foreach (var w in Ordered(now))
            {
                var free = w.Devices.All(id => !reserved.Contains(id) && FreeForTurnLocked(id, w.RunId));
                if (free)
                {
                    foreach (var id in w.Devices) _turns[id] = new Owner(w.RunId, w.FlowName, now, w.Step);
                    _waiters.Remove(w);
                    granted.Add(w);
                }
                else
                {
                    // 排在前面还没轮到：它要的设备后面的不能插过去用——只占着那些「等别的实验还回来」的；
                    // 被「要人看」、整个占着挡住的不占（不然一台设备要人看，要另一台的全都跟着等）
                    foreach (var id in w.Devices)
                        if (!_attention.ContainsKey(id) && !(_units.TryGetValue(id, out var u) && u.RunId != w.RunId)
                            && !(_shares.TryGetValue(id, out var sh) && sh.Any(x => x.RunId != w.RunId)))
                            reserved.Add(id);
                }
            }
        }
        foreach (var w in granted) w.Done.TrySetResult();
        if (granted.Count > 0) Bump();
    }

    // 在锁里调：排的先后（有时间窗的最前，越早到期越前；再是急的、等太久的；同样的先来先给）
    // 时间窗 5 min 内就到期的才排最前（还早的不插队，等太久往前提也照样管用）
    private List<Waiter> Ordered(DateTimeOffset now)
        => _waiters.OrderBy(w => Due(w, now) ? 0 : w.Urgent || now - w.Since >= w.BoostAfter ? 1 : 2)
            .ThenBy(w => Due(w, now) ? w.Deadline!.Value : DateTimeOffset.MaxValue).ThenBy(w => w.Since).ToList();

    private static bool Due(Waiter w, DateTimeOffset now) => w.Deadline is { } d && d - now <= TimeSpan.FromMinutes(5);

    private bool FreeForTurnLocked(string id, string runId)
    {
        if (_attention.ContainsKey(id)) return false;
        if (_turns.ContainsKey(id)) return false;   // 同一个实验的另一路借着也不行（两路同时动机械手）
        if (_units.TryGetValue(id, out var u) && u.RunId != runId) return false;   // 用法改过：还被以前开始的实验整个占着
        if (_shares.TryGetValue(id, out var s) && s.Any(x => x.RunId != runId)) return false;
        return true;
    }

    /// <summary>这次运行在等的（界面上「在等机械手」）：等哪几台、从什么时候、前面几个、谁占着。</summary>
    internal UnitWaitDto? WaitOf(string runId, double? maxWaitSeconds = null)
    {
        lock (_lock)
        {
            var w = _waiters.FirstOrDefault(x => x.RunId == runId);
            if (w == null) return null;
            var order = Ordered(_time.GetLocalNow());
            var ahead = order.TakeWhile(o => o != w).Count(o => o.Devices.Intersect(w.Devices).Any());
            var heldBy = w.Devices.Select(id => _turns.TryGetValue(id, out var t) ? t.FlowName : _units.TryGetValue(id, out var u) ? u.FlowName : null)
                .OfType<string>().Distinct().ToList();
            if (heldBy.Count == 0 && w.Devices.Any(_attention.ContainsKey)) heldBy.Add("要人看");
            return new UnitWaitDto(w.Devices, w.Since, ahead, heldBy, w.Urgent, w.Step, maxWaitSeconds);
        }
    }

    /// <summary>这次运行正借着的轮流用设备。</summary>
    public IReadOnlyList<string> TurnsHeldBy(string runId)
    {
        lock (_lock) return _turns.Where(p => p.Value.RunId == runId).Select(p => p.Key).ToList();
    }

    /// <summary>现在借着的（超时报警用）：设备、谁、从什么时候。</summary>
    internal IReadOnlyList<(string DeviceId, string RunId, string FlowName, DateTimeOffset Since, string? Step)> TurnHolds()
    {
        lock (_lock) return _turns.Select(p => (p.Key, p.Value.RunId, p.Value.FlowName, p.Value.Since, p.Value.Step)).ToList();
    }

    // ================= 要人看 =================

    /// <summary>交出去之前的指令没做成、急停、Runtime 重启前正借着：这台不再借给任何实验，直到有人确认。</summary>
    public void MarkAttention(string deviceId, string why)
    {
        lock (_lock) _attention[deviceId] = why;
        Bump();
    }

    public bool ClearAttention(string deviceId)
    {
        bool had;
        lock (_lock) had = _attention.Remove(deviceId);
        if (had) { Pump(); Bump(); }
        return had;
    }

    public string? AttentionOf(string deviceId)
    {
        lock (_lock) return _attention.TryGetValue(deviceId, out var w) ? w : null;
    }

    // ================= 放回来、查 =================

    /// <summary>
    /// 这次运行占着的设备全部放回来（独占、名额、借着的）；在排的也不排了。返回放回来时还借着的轮流用设备。
    /// attentionWhy：还借着的轮流用设备同时标成「要人看」（在锁里，借给下一个之前）。
    /// </summary>
    internal IReadOnlyList<string> Release(string runId, Func<string, string>? attentionWhy = null)
    {
        List<Waiter> dropped;
        List<string> turns;
        lock (_lock)
        {
            foreach (var id in _units.Where(p => p.Value.RunId == runId).Select(p => p.Key).ToList()) _units.Remove(id);
            turns = _turns.Where(p => p.Value.RunId == runId).Select(p => p.Key).ToList();
            foreach (var id in turns)
            {
                _turns.Remove(id);
                if (attentionWhy != null) _attention[id] = attentionWhy(id);
            }
            foreach (var l in _shares.Values) l.RemoveAll(o => o.RunId == runId);
            foreach (var id in _shares.Where(p => p.Value.Count == 0).Select(p => p.Key).ToList()) _shares.Remove(id);
            dropped = _waiters.Where(w => w.RunId == runId).ToList();
            foreach (var w in dropped) _waiters.Remove(w);
        }
        foreach (var w in dropped) w.Done.TrySetCanceled();
        Pump();
        Bump();
        return turns;
    }

    /// <summary>这台设备现在归哪次运行（独占的、正借着的；同时用的、没分出去的是 null）。</summary>
    public string? OwnerOf(string deviceId)
    {
        lock (_lock)
            return _units.TryGetValue(deviceId, out var o) ? o.RunId : _turns.TryGetValue(deviceId, out var t) ? t.RunId : null;
    }

    /// <summary>现在分出去的设备（独占、借着、同时用的）：有实验在跑时部署，这些不动。</summary>
    public IReadOnlyCollection<string> Allocated()
    {
        lock (_lock) return _units.Keys.Concat(_turns.Keys).Concat(_shares.Keys).Distinct(StringComparer.Ordinal).ToList();
    }

    /// <summary>别的运行（不是 runId）占着、借着、一起用着的设备：暂停 / 停止 runId 时不碰它们。</summary>
    public IReadOnlySet<string> AllocatedToOthers(string runId)
    {
        lock (_lock)
        {
            var set = _units.Where(p => p.Value.RunId != runId).Select(p => p.Key).ToHashSet(StringComparer.Ordinal);
            foreach (var p in _turns.Where(p => p.Value.RunId != runId)) set.Add(p.Key);
            foreach (var p in _shares.Where(p => p.Value.Any(o => o.RunId != runId))) set.Add(p.Key);
            return set;
        }
    }

    /// <summary>这次运行现在占着的设备（独占的、借着的、一起用的）。</summary>
    public IReadOnlyList<string> HeldBy(string runId)
    {
        lock (_lock)
            return _units.Where(p => p.Value.RunId == runId).Select(p => p.Key)
                .Concat(_turns.Where(p => p.Value.RunId == runId).Select(p => p.Key))
                .Concat(_shares.Where(p => p.Value.Any(o => o.RunId == runId)).Select(p => p.Key))
                .Distinct(StringComparer.Ordinal).OrderBy(x => x, StringComparer.Ordinal).ToList();
    }

    internal IReadOnlyList<(string DeviceId, string RunId, string FlowName, DateTimeOffset Since, string Kind, string? Step)> Snapshot()
    {
        lock (_lock)
            return _units.Select(p => (p.Key, p.Value.RunId, p.Value.FlowName, p.Value.Since, "exclusive", (string?)null))
                .Concat(_turns.Select(p => (p.Key, p.Value.RunId, p.Value.FlowName, p.Value.Since, "turns", p.Value.Step)))
                .Concat(_shares.SelectMany(p => p.Value.Select(o => (p.Key, o.RunId, o.FlowName, o.Since, "shared", (string?)null))))
                .OrderBy(x => x.Item1, StringComparer.Ordinal).ToList();
    }

    internal IReadOnlyList<DeviceWaiterDto> WaitersFor(string deviceId)
    {
        lock (_lock)
            return Ordered(_time.GetLocalNow()).Where(w => w.Devices.Contains(deviceId))
                .Select(w => new DeviceWaiterDto(w.RunId, w.FlowName, w.Since, w.Urgent, w.Step)).ToList();
    }

    private void Bump()
    {
        Interlocked.Increment(ref _version);
        try { Changed?.Invoke(this, EventArgs.Empty); }
        catch (Exception) { /* 订阅方自己记日志 */ }
    }
}

/// <summary>要的设备正被别的运行占着、同时跑的满了（409）。Owners：占着的那几次运行。</summary>
public sealed class UnitBusyException : FlowRuntimeException
{
    public UnitBusyException(string message, IReadOnlyList<string> owners) : base(409, message) => Owners = owners;
    public IReadOnlyList<string> Owners { get; }
}
