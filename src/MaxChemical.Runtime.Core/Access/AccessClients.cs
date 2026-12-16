using System.Collections.Concurrent;

namespace MaxChemical.Runtime.Core.Access;

/// <summary>连哪台门禁。密码是明文（用的时候才解出来），不写日志。</summary>
public sealed record AccessEndpoint(string DeviceId, string Host, int Port, string UserName, string Password, bool Simulated);

public sealed record AccessDeviceInfo(string? Model, string? Serial, string? Version);

/// <summary>下发到门禁的一个人。ValidFrom / ValidTo 不给就是一直有效。</summary>
public sealed record AccessUserSpec(string UserId, string Name, DateTimeOffset? ValidFrom, DateTimeOffset? ValidTo);

/// <summary>门禁报上来的一次刷卡 / 刷脸（实时的和补拉的是同一个形状）。</summary>
public sealed record AccessEvent(string? UserId, string? CardNo, string Method, bool Granted, string? Error, int Door, DateTimeOffset At);

/// <summary>门禁说不行（接口返回了错误、照片不合格……）：Message 是给人看的话。</summary>
public sealed class AccessDeviceException : Exception
{
    public AccessDeviceException(string message, Exception? inner = null) : base(message, inner) { }
}

/// <summary>
/// 和一台门禁说话。所有设备通信都在这后面：大华 CGI（DahuaAccessClient）和没有硬件时用的模拟门禁（FakeAccessClient）。
/// 做不成的抛 AccessDeviceException（给人看的原因）或者网络异常。
/// </summary>
public interface IAccessDeviceClient
{
    Task<AccessDeviceInfo> GetInfoAsync(CancellationToken ct);
    /// <summary>加人，已经有了就改。</summary>
    Task UpsertUserAsync(AccessUserSpec user, CancellationToken ct);
    /// <summary>删人（门禁上没有这个人不算错）。</summary>
    Task RemoveUserAsync(string userId, CancellationToken ct);
    Task InsertCardsAsync(string userId, IReadOnlyList<string> cards, CancellationToken ct);
    Task RemoveCardsAsync(IReadOnlyList<string> cards, CancellationToken ct);
    Task SetFaceAsync(string userId, byte[] jpeg, CancellationToken ct);
    Task RemoveFaceAsync(string userId, CancellationToken ct);
    /// <summary>门禁上现在有哪些人员编号；这台门禁查不了的返回 null。</summary>
    Task<IReadOnlyList<string>?> ListUserIdsAsync(CancellationToken ct);
    /// <summary>一直收实时记录，连上以后调一次 connected；连接断了就抛异常或者返回（调用的地方自己重连）。</summary>
    Task ListenAsync(Action connected, Action<AccessEvent> onEvent, CancellationToken ct);
    /// <summary>补拉一段时间里的记录。</summary>
    Task<IReadOnlyList<AccessEvent>> FindRecordsAsync(DateTimeOffset from, DateTimeOffset to, CancellationToken ct);
}

public interface IAccessClientFactory
{
    IAccessDeviceClient Create(AccessEndpoint endpoint);
}

/// <summary>真门禁用大华 CGI，勾了「模拟门禁」的用内存里的模拟门禁。</summary>
public sealed class AccessClientFactory : IAccessClientFactory
{
    private readonly FakeAccessDevices _fakes;
    private readonly TimeProvider _time;

    public AccessClientFactory(FakeAccessDevices fakes, TimeProvider time)
    {
        _fakes = fakes;
        _time = time;
    }

    public IAccessDeviceClient Create(AccessEndpoint e)
        => e.Simulated ? new FakeAccessClient(_fakes.Get(e.DeviceId), _time) : new DahuaAccessClient(e, _time);
}

/// <summary>
/// 模拟门禁（没有硬件时演示和测试用）：人、卡、人脸、记录都只在内存里，Runtime 重启就空了（重启后会自动重新下发）。
/// Swipe 相当于有人在门禁上刷了一下。
/// </summary>
public sealed class FakeAccessDevice
{
    private readonly object _gate = new();
    public Dictionary<string, AccessUserSpec> Users { get; } = new(StringComparer.Ordinal);
    /// <summary>卡号 → 人员编号</summary>
    public Dictionary<string, string> Cards { get; } = new(StringComparer.Ordinal);
    public Dictionary<string, byte[]> Faces { get; } = new(StringComparer.Ordinal);
    public List<AccessEvent> Records { get; } = new();
    private event Action<AccessEvent>? Happened;
    /// <summary>测试用：下一次下发时报这个错（一次）。</summary>
    public string? FailNext { get; set; }

    public T With<T>(Func<FakeAccessDevice, T> f)
    {
        lock (_gate) return f(this);
    }

    public void With(Action<FakeAccessDevice> f)
    {
        lock (_gate) f(this);
    }

    public IDisposable Subscribe(Action<AccessEvent> on)
    {
        Happened += on;
        return new Unsub(() => Happened -= on);
    }

    /// <summary>刷卡（cardNo）或者刷脸（userId）。门禁认识、在有效期里就开门。</summary>
    public AccessEvent Swipe(string? cardNo, string? userId, DateTimeOffset at, bool raise = true)
    {
        AccessEvent e;
        lock (_gate)
        {
            if (cardNo != null)
            {
                var owner = Cards.GetValueOrDefault(cardNo);
                e = Judge(owner, cardNo, "卡", owner == null ? "门禁不认识这张卡" : null, at);
            }
            else
            {
                var known = userId != null && Faces.ContainsKey(userId);
                e = Judge(known ? userId : null, null, "人脸", known ? null : "门禁不认识这张脸", at);
            }
            Records.Add(e);
        }
        if (raise) Happened?.Invoke(e);
        return e;
    }

    private AccessEvent Judge(string? userId, string? cardNo, string method, string? unknown, DateTimeOffset at)
    {
        if (userId == null || !Users.TryGetValue(userId, out var u)) return new AccessEvent(null, cardNo, method, false, unknown ?? "门禁上没有这个人", 0, at);
        if (u.ValidFrom is { } f && at < f) return new AccessEvent(userId, cardNo, method, false, "还没到有效期", 0, at);
        if (u.ValidTo is { } t && at > t) return new AccessEvent(userId, cardNo, method, false, "过了有效期", 0, at);
        return new AccessEvent(userId, cardNo, method, true, null, 0, at);
    }

    private sealed class Unsub : IDisposable
    {
        private readonly Action _a;
        public Unsub(Action a) => _a = a;
        public void Dispose() => _a();
    }
}

public sealed class FakeAccessDevices
{
    private readonly ConcurrentDictionary<string, FakeAccessDevice> _all = new(StringComparer.Ordinal);
    public FakeAccessDevice Get(string deviceId) => _all.GetOrAdd(deviceId, _ => new FakeAccessDevice());
    public void Forget(string deviceId) => _all.TryRemove(deviceId, out _);
}

public sealed class FakeAccessClient : IAccessDeviceClient
{
    private readonly FakeAccessDevice _d;
    private readonly TimeProvider _time;

    public FakeAccessClient(FakeAccessDevice device, TimeProvider time)
    {
        _d = device;
        _time = time;
    }

    private void MaybeFail()
    {
        var why = _d.With(d => { var w = d.FailNext; d.FailNext = null; return w; });
        if (why != null) throw new AccessDeviceException(why);
    }

    public Task<AccessDeviceInfo> GetInfoAsync(CancellationToken ct) => Task.FromResult(new AccessDeviceInfo("模拟门禁", "SIM-0001", "模拟"));

    public Task UpsertUserAsync(AccessUserSpec user, CancellationToken ct)
    {
        MaybeFail();
        _d.With(d => { d.Users[user.UserId] = user; });
        return Task.CompletedTask;
    }

    public Task RemoveUserAsync(string userId, CancellationToken ct)
    {
        _d.With(d =>
        {
            d.Users.Remove(userId);
            d.Faces.Remove(userId);
            foreach (var c in d.Cards.Where(x => x.Value == userId).Select(x => x.Key).ToList()) d.Cards.Remove(c);
        });
        return Task.CompletedTask;
    }

    public Task InsertCardsAsync(string userId, IReadOnlyList<string> cards, CancellationToken ct)
    {
        MaybeFail();
        _d.With(d =>
        {
            if (!d.Users.ContainsKey(userId)) throw new AccessDeviceException("门禁上没有这个人，卡加不上");
            foreach (var c in cards)
            {
                if (d.Cards.TryGetValue(c, out var o) && o != userId) throw new AccessDeviceException($"卡 {c} 在门禁上已经是别人的了");
                d.Cards[c] = userId;
            }
        });
        return Task.CompletedTask;
    }

    public Task RemoveCardsAsync(IReadOnlyList<string> cards, CancellationToken ct)
    {
        _d.With(d => { foreach (var c in cards) d.Cards.Remove(c); });
        return Task.CompletedTask;
    }

    public Task SetFaceAsync(string userId, byte[] jpeg, CancellationToken ct)
    {
        MaybeFail();
        _d.With(d =>
        {
            if (!d.Users.ContainsKey(userId)) throw new AccessDeviceException("门禁上没有这个人，人脸加不上");
            d.Faces[userId] = jpeg;
        });
        return Task.CompletedTask;
    }

    public Task RemoveFaceAsync(string userId, CancellationToken ct)
    {
        _d.With(d => { d.Faces.Remove(userId); });
        return Task.CompletedTask;
    }

    public Task<IReadOnlyList<string>?> ListUserIdsAsync(CancellationToken ct)
        => Task.FromResult<IReadOnlyList<string>?>(_d.With(d => d.Users.Keys.ToList()));

    public async Task ListenAsync(Action connected, Action<AccessEvent> onEvent, CancellationToken ct)
    {
        using var sub = _d.Subscribe(onEvent);
        connected();
        await Task.Delay(Timeout.Infinite, ct);
    }

    public Task<IReadOnlyList<AccessEvent>> FindRecordsAsync(DateTimeOffset from, DateTimeOffset to, CancellationToken ct)
        => Task.FromResult<IReadOnlyList<AccessEvent>>(_d.With(d => d.Records.Where(r => r.At >= from && r.At <= to).ToList()));
}
