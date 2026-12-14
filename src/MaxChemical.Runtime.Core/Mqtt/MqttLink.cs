using System.Collections.Concurrent;
using System.Security.Cryptography;
using System.Text;
using MQTTnet;
using MQTTnet.Client;

namespace MaxChemical.Runtime.Core.Mqtt;

/// <summary>一条到 MQTT 服务的连接：订主题、发消息。主题都是写全的，不用通配符。</summary>
public interface IMqttLink
{
    bool IsConnected { get; }
    Task ConnectAsync(CancellationToken ct);
    /// <summary>订一个主题；返回的东西 Dispose 掉就不再收。</summary>
    Task<IDisposable> SubscribeAsync(string topic, Action<string> onPayload, CancellationToken ct);
    Task PublishAsync(string topic, string payload, CancellationToken ct);
}

/// <summary>订阅表：两种连接共用。一个主题可以有几家订（同一台设备被两处用到时）。</summary>
internal sealed class MqttSubscriptions
{
    private readonly ConcurrentDictionary<string, ConcurrentDictionary<Guid, Action<string>>> _byTopic = new(StringComparer.Ordinal);

    public IReadOnlyCollection<string> Topics => _byTopic.Where(p => !p.Value.IsEmpty).Select(p => p.Key).ToList();

    /// <summary>返回：这个主题是不是头一回有人订（头一回才要去服务器上订）。</summary>
    public (IDisposable Handle, bool First) Add(string topic, Action<string> handler, Action<string>? onEmpty = null)
    {
        var set = _byTopic.GetOrAdd(topic, _ => new ConcurrentDictionary<Guid, Action<string>>());
        var first = set.IsEmpty;
        var id = Guid.NewGuid();
        set[id] = handler;
        return (new Handle(() =>
        {
            set.TryRemove(id, out _);
            if (set.IsEmpty) onEmpty?.Invoke(topic);
        }), first);
    }

    public void Dispatch(string topic, string payload)
    {
        if (!_byTopic.TryGetValue(topic, out var set)) return;
        foreach (var h in set.Values)
        {
            // 一家处理出错不影响别家，也不能把收消息的线程带崩
            try { h(payload); } catch { /* 处理方自己记日志 */ }
        }
    }

    private sealed class Handle : IDisposable
    {
        private Action? _dispose;
        public Handle(Action dispose) => _dispose = dispose;
        public void Dispose() => Interlocked.Exchange(ref _dispose, null)?.Invoke();
    }
}

/// <summary>
/// 内存里的 MQTT：发到一个主题的消息，当场交给订了它的人。两个用处：
/// 模拟模式下设备和假网关之间用它（不连外网、不动真设备）；测试用它。
/// </summary>
public sealed class InMemoryMqttLink : IMqttLink
{
    private readonly MqttSubscriptions _subs = new();
    public bool IsConnected { get; private set; }
    /// <summary>发过的消息（测试看）。</summary>
    public ConcurrentQueue<(string Topic, string Payload)> Sent { get; } = new();

    public Task ConnectAsync(CancellationToken ct) { IsConnected = true; return Task.CompletedTask; }
    public void Drop() => IsConnected = false;

    public Task<IDisposable> SubscribeAsync(string topic, Action<string> onPayload, CancellationToken ct)
        => Task.FromResult(_subs.Add(topic, onPayload).Handle);

    public Task PublishAsync(string topic, string payload, CancellationToken ct)
    {
        if (!IsConnected) throw new InvalidOperationException("MQTT 没连上");
        Sent.Enqueue((topic, payload));
        while (Sent.Count > 200) Sent.TryDequeue(out _);
        _subs.Dispatch(topic, payload);
        return Task.CompletedTask;
    }
}

/// <summary>
/// 真的 MQTT 连接（MQTTnet）。按阿里云微消息队列 MQTT 版的签名方式登录：
///   客户端 ID = {groupId}@@@{自己的编号}；用户名 = Signature|{accessKey}|{instanceId}；
///   密码 = Base64(HMAC-SHA1(客户端 ID, secretKey))。
/// 没给 accessKey 的（自己搭的服务）就不带用户名密码。
/// 断了自己重连（5 秒起，最长 1 分钟），连上后把订过的主题重新订一遍。
/// </summary>
public sealed class MqttNetLink : IMqttLink, IDisposable
{
    private readonly MqttBroker _broker;
    private readonly string _clientId;
    private readonly IMqttClient _client;
    private readonly MqttSubscriptions _subs = new();
    private readonly SemaphoreSlim _connectGate = new(1, 1);
    private readonly CancellationTokenSource _stop = new();
    private int _wanted;       // 有人要过连接：断了才自己重连
    private int _reconnecting;

    /// <summary>上一次没连上是为什么（界面上显示）。</summary>
    public string? LastError { get; private set; }
    public string ClientId => _clientId;

    public MqttNetLink(MqttBroker broker, string clientId)
    {
        _broker = broker;
        _clientId = clientId;
        _client = new MqttFactory().CreateMqttClient();
        _client.ApplicationMessageReceivedAsync += e =>
        {
            _subs.Dispatch(e.ApplicationMessage.Topic, e.ApplicationMessage.ConvertPayloadToString() ?? "");
            return Task.CompletedTask;
        };
        _client.DisconnectedAsync += e =>
        {
            if (e.Exception != null) LastError = e.Exception.Message;
            if (Volatile.Read(ref _wanted) == 1 && !_stop.IsCancellationRequested) _ = ReconnectLoopAsync();
            return Task.CompletedTask;
        };
    }

    public bool IsConnected => _client.IsConnected;

    /// <summary>阿里云签名：Base64(HMAC-SHA1(clientId, secretKey))。</summary>
    public static string Sign(string clientId, string secretKey)
    {
        using var mac = new HMACSHA1(Encoding.UTF8.GetBytes(secretKey));
        return Convert.ToBase64String(mac.ComputeHash(Encoding.UTF8.GetBytes(clientId)));
    }

    public static string ClientIdFor(MqttBroker broker, string own)
        => string.IsNullOrEmpty(broker.GroupId) ? own : $"{broker.GroupId}@@@{own}";

    private MqttClientOptions Options()
    {
        var b = new MqttClientOptionsBuilder()
            .WithTcpServer(_broker.Host, _broker.Port)
            .WithClientId(_clientId)
            .WithCleanSession(_broker.CleanSession)
            .WithKeepAlivePeriod(TimeSpan.FromSeconds(Math.Clamp(_broker.KeepAliveSeconds, 10, 600)))
            .WithTimeout(TimeSpan.FromSeconds(10));
        if (!string.IsNullOrEmpty(_broker.AccessKey))
            b = b.WithCredentials($"Signature|{_broker.AccessKey}|{_broker.InstanceId}", Sign(_clientId, _broker.SecretKey));
        return b.Build();
    }

    public async Task ConnectAsync(CancellationToken ct)
    {
        Volatile.Write(ref _wanted, 1);
        if (_client.IsConnected) return;
        await _connectGate.WaitAsync(ct).ConfigureAwait(false);
        try
        {
            if (_client.IsConnected) return;
            try
            {
                await _client.ConnectAsync(Options(), ct).ConfigureAwait(false);
                LastError = null;
            }
            catch (Exception ex)
            {
                LastError = ex.Message;
                throw new InvalidOperationException($"连不上 MQTT 服务 {_broker.Host}:{_broker.Port}：{ex.Message}", ex);
            }
            foreach (var topic in _subs.Topics)
                await _client.SubscribeAsync(topic, cancellationToken: ct).ConfigureAwait(false);
        }
        finally
        {
            _connectGate.Release();
        }
    }

    private async Task ReconnectLoopAsync()
    {
        if (Interlocked.Exchange(ref _reconnecting, 1) == 1) return;
        try
        {
            var delay = TimeSpan.FromSeconds(5);
            while (!_stop.IsCancellationRequested && !_client.IsConnected)
            {
                try { await Task.Delay(delay, _stop.Token).ConfigureAwait(false); } catch (OperationCanceledException) { return; }
                try { await ConnectAsync(_stop.Token).ConfigureAwait(false); }
                catch { delay = TimeSpan.FromSeconds(Math.Min(60, delay.TotalSeconds * 2)); }
            }
        }
        finally
        {
            Volatile.Write(ref _reconnecting, 0);
        }
    }

    public async Task<IDisposable> SubscribeAsync(string topic, Action<string> onPayload, CancellationToken ct)
    {
        var (handle, first) = _subs.Add(topic, onPayload, t =>
        {
            if (_client.IsConnected) _ = _client.UnsubscribeAsync(t);
        });
        if (first && _client.IsConnected) await _client.SubscribeAsync(topic, cancellationToken: ct).ConfigureAwait(false);
        return handle;
    }

    public async Task PublishAsync(string topic, string payload, CancellationToken ct)
    {
        if (!_client.IsConnected) throw new InvalidOperationException("MQTT 没连上");
        await _client.PublishStringAsync(topic, payload, cancellationToken: ct).ConfigureAwait(false);
    }

    public void Dispose()
    {
        Volatile.Write(ref _wanted, 0);
        _stop.Cancel();
        try { _client.Dispose(); } catch { /* 正在关 */ }
    }
}

/// <summary>
/// 同一个 MQTT 服务只连一条：几台设备共用（阿里云上同一个客户端 ID 连两条会互相踢下线）。
/// </summary>
public static class MqttLinks
{
    private static readonly ConcurrentDictionary<string, MqttNetLink> Links = new(StringComparer.Ordinal);

    /// <summary>
    /// 这台 Runtime 在 MQTT 上叫什么（客户端 ID 里 @@@ 后面那一段的结尾）。不能和别的订阅方一样。
    /// 默认按电脑名算一个；appsettings 的 Devices:MqttClientName 可以自己定。
    /// </summary>
    public static string ClientName { get; set; } = DefaultClientName();

    public static string DefaultClientName()
    {
        var hash = SHA256.HashData(Encoding.UTF8.GetBytes(Environment.MachineName));
        return "RT" + Convert.ToHexString(hash, 0, 4);
    }

    /// <summary>自己的编号：文件里的前缀 + 这台 Runtime 的名字。阿里云限 64 个字符以内、只能是字母数字和 - _。</summary>
    public static string OwnId(MqttBroker broker)
    {
        var raw = string.IsNullOrEmpty(broker.ClientIdPrefix) ? ClientName : $"{broker.ClientIdPrefix}-{ClientName}";
        var clean = new string(raw.Select(c => char.IsAsciiLetterOrDigit(c) || c is '-' or '_' ? c : '-').ToArray());
        var room = 64 - (string.IsNullOrEmpty(broker.GroupId) ? 0 : broker.GroupId.Length + 3);
        return clean.Length > room ? clean[^Math.Max(1, room)..] : clean;
    }

    public static MqttNetLink For(MqttBroker broker)
    {
        var clientId = MqttNetLink.ClientIdFor(broker, OwnId(broker));
        return Links.GetOrAdd($"{broker.Host}:{broker.Port}|{broker.InstanceId}|{broker.AccessKey}|{clientId}", _ => new MqttNetLink(broker, clientId));
    }
}
