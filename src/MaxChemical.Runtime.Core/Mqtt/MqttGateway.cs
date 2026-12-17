using System.Collections.Concurrent;
using System.Globalization;
using System.Text.Json;
using System.Text.Json.Nodes;
using DevicePlugins.Devices;
using MaxChemical.Core;

namespace MaxChemical.Runtime.Core.Mqtt;

/// <summary>
/// 通信方式 = MQTT 的设备从这里连。
///
/// 设备接在网关上，网关把读数发到 MQTT 服务；Runtime 是订阅方之一（手机 APP、别的 Runtime 也可以是）。
/// 驱动不用改：它照旧读写寄存器（Modbus RTU 帧），这里照这种设备的 MQTT 说明文件翻译——
///   读寄存器 → 拿网关最近报上来的数，按文件的寄存器表（modbus.registerMap）拼回寄存器的样子；
///   写寄存器 → 在文件的写入表（modbus.writeMap）里找到是哪条指令，发到 MQTT 上，等网关回执。
/// 文件里没有的寄存器读不了、写不了，会说是哪个寄存器。
/// </summary>
public sealed class MqttGateway : IMqttDeviceGateway
{
    public static MqttGateway Instance { get; } = new();

    private readonly ConcurrentDictionary<string, MqttProductModel> _models = new(StringComparer.Ordinal);
    private readonly ConcurrentDictionary<string, MqttDeviceSession> _sessions = new(StringComparer.Ordinal);

    /// <summary>怎么连 MQTT 服务。测试里换成内存里的。</summary>
    public Func<MqttBroker, IMqttLink> LinkFor { get; set; } = broker => MqttLinks.For(broker);

    /// <summary>登记一种驱动的说明文件（驱动的类名 → 文件）。</summary>
    public void Register(string deviceTypeName, MqttProductModel model)
    {
        model.DriverRegisters ??= MqttDriverMaps.For(deviceTypeName);
        _models[deviceTypeName] = model;
    }
    public void Clear() { foreach (var id in _sessions.Keys) Disconnect(id); _models.Clear(); }
    public IReadOnlyCollection<string> Drivers => _models.Keys.ToList();

    public bool Supports(string deviceTypeName) => _models.ContainsKey(deviceTypeName);

    public async Task ConnectAsync(string deviceTypeName, string deviceInstanceId, string mqttDeviceNo)
    {
        if (!_models.TryGetValue(deviceTypeName, out var model))
            throw new InvalidOperationException($"这台电脑上没有这种设备的 MQTT 说明文件。把文件命名为 {deviceTypeName}.json，放进 Runtime 程序目录的 MqttDevices 文件夹，再重启 Runtime。");
        Disconnect(deviceInstanceId);
        var link = LinkFor(model.Broker);
        await link.ConnectAsync(CancellationToken.None).ConfigureAwait(false);
        var session = new MqttDeviceSession(model, link, deviceInstanceId, mqttDeviceNo);
        await session.StartAsync().ConfigureAwait(false);
        _sessions[deviceInstanceId] = session;
    }

    public bool IsAlive(string deviceInstanceId, out string why)
    {
        if (!_sessions.TryGetValue(deviceInstanceId, out var s)) { why = "还没连"; return false; }
        var (alive, reason) = s.Health();
        why = reason ?? "";
        return alive;
    }

    public void Disconnect(string deviceInstanceId)
    {
        if (_sessions.TryRemove(deviceInstanceId, out var s)) s.Dispose();
    }

    public IDeviceTransport CreateTransport(string deviceInstanceId)
        => _sessions.TryGetValue(deviceInstanceId, out var s)
            ? new MqttModbusTransport(s)
            : throw new InvalidOperationException("MQTT 还没连上");

    public MqttDeviceSession? Session(string deviceInstanceId) => _sessions.GetValueOrDefault(deviceInstanceId);
}

/// <summary>一台设备在 MQTT 上的那一头：订它的主题，记着最近的读数，发指令、等回执。</summary>
public sealed class MqttDeviceSession : IDisposable
{
    private readonly MqttProductModel _model;
    private readonly IMqttLink _link;
    private readonly string _deviceId;      // Runtime 里这台设备的 ID（报警挂在它上面）
    private readonly string _topicId;       // 网关上的设备编号（主题里的 deviceId）
    // 网关报的名字大小写和说明文件不一定一样（实机上见过 motoralarm），按不分大小写找
    private readonly ConcurrentDictionary<string, double> _values = new(StringComparer.OrdinalIgnoreCase);
    private readonly ConcurrentDictionary<string, TaskCompletionSource<(bool Ok, string Desc)>> _pending = new(StringComparer.Ordinal);
    private readonly List<IDisposable> _subs = new();
    private long _lastMessageTicks;
    private long _lastDataTicks;
    private long _startedTicks;
    private long _messages;          // 这台设备的主题上一共收到几条消息
    private long _dataMessages;      // 其中读数主题上的
    private volatile string? _lastUnreadable;   // 最近一条读不出数的读数消息（开头一段），排查格式对不上用
    private string _dataTopic = "";
    private volatile bool _saidOffline;

    /// <summary>发指令以后等回执最多等多久。</summary>
    public TimeSpan ReplyTimeout { get; set; } = TimeSpan.FromSeconds(10);

    public MqttProductModel Model => _model;

    public MqttDeviceSession(MqttProductModel model, IMqttLink link, string deviceId, string topicId)
    {
        _model = model;
        _link = link;
        _deviceId = deviceId;
        _topicId = topicId;
    }

    public async Task StartAsync()
    {
        Interlocked.Exchange(ref _lastMessageTicks, DateTime.UtcNow.Ticks);   // 刚连上：给网关一个报数周期的时间
        Interlocked.Exchange(ref _startedTicks, DateTime.UtcNow.Ticks);
        _dataTopic = string.IsNullOrEmpty(_model.Topics.Data) ? "" : MqttTopics.For(_model.Topics.Data, _topicId);
        await Subscribe(_model.Topics.Data, OnData).ConfigureAwait(false);
        await Subscribe(_model.Topics.CommandReply, OnReply).ConfigureAwait(false);
        await Subscribe(_model.Topics.Online, OnOnline).ConfigureAwait(false);
        await Subscribe(_model.Topics.Alarm, OnAlarm).ConfigureAwait(false);
    }

    private async Task Subscribe(string template, Action<string> handler)
    {
        if (string.IsNullOrEmpty(template)) return;
        var sub = await _link.SubscribeAsync(MqttTopics.For(template, _topicId), payload =>
        {
            Interlocked.Exchange(ref _lastMessageTicks, DateTime.UtcNow.Ticks);
            Interlocked.Increment(ref _messages);
            handler(payload);
        }, CancellationToken.None).ConfigureAwait(false);
        lock (_subs) _subs.Add(sub);
    }

    public void Dispose()
    {
        lock (_subs)
        {
            foreach (var s in _subs) s.Dispose();
            _subs.Clear();
        }
        foreach (var p in _pending.Values) p.TrySetResult((false, "连接断开了，没等到回执"));
        _pending.Clear();
    }

    private TimeSpan Offline => TimeSpan.FromMilliseconds(_model.OfflineTimeoutMs);

    /// <summary>
    /// 现在算不算在线：MQTT 服务连着、网关没说离线、文件里写的那么久之内收到过这台设备的消息，
    /// 而且收到过读数（连上 MQTT 服务、订阅成了不等于设备在线：一直没有读数来，过了那么久就算没连上）。
    /// </summary>
    public (bool Alive, string? Why) Health()
    {
        if (!_link.IsConnected) return (false, "和 MQTT 服务的连接断了");
        if (_saidOffline) return (false, "网关说这台设备离线了");
        var now = DateTime.UtcNow;
        var quiet = now - new DateTime(Interlocked.Read(ref _lastMessageTicks), DateTimeKind.Utc);
        if (quiet > Offline) return (false, Interlocked.Read(ref _messages) == 0 ? NoDataWhy() : $"{(int)quiet.TotalSeconds} 秒没收到这台设备的消息");
        if (Interlocked.Read(ref _lastDataTicks) == 0 && now - new DateTime(Interlocked.Read(ref _startedTicks), DateTimeKind.Utc) > Offline)
            return (false, NoDataWhy());
        return (true, null);
    }

    /// <summary>已经收到过这台设备的读数（没收到过时「已连接」只是订阅成了）。</summary>
    public bool HasData => Interlocked.Read(ref _lastDataTicks) != 0;

    /// <summary>为什么还没有读数：一条消息都没收到（编号不对 / 设备或网关不在线），还是收到了但读不出数（格式对不上）。</summary>
    public string NoDataWhy()
    {
        var waited = (int)(DateTime.UtcNow - new DateTime(Interlocked.Read(ref _startedTicks), DateTimeKind.Utc)).TotalSeconds;
        var topic = _dataTopic == "" ? "（说明文件里没写读数的主题）" : _dataTopic;
        if (Interlocked.Read(ref _dataMessages) == 0)
            return $"还没收到这台设备的读数：MQTT 服务连上了、订阅了 {topic}，等了 {waited} 秒一条读数都没来。"
                 + $"看看「MQTT设备编号」（现在是 {_topicId}）对不对、设备和网关是不是开着在线";
        return $"还没收到这台设备的读数：{topic} 上来了 {Interlocked.Read(ref _dataMessages)} 条消息，但里面读不出数（格式和说明文件对不上）。"
             + (_lastUnreadable is { } s ? "最近一条开头是：" + s : "");
    }

    /// <summary>网关最近报上来的一个值。没收到过、或者太久没报了，抛异常（不拿旧数、不拿 0 充数）。</summary>
    public double Value(string identifier)
    {
        var (alive, why) = Health();
        if (!alive) throw new InvalidOperationException(why);
        if (Interlocked.Read(ref _lastDataTicks) == 0)
            throw new InvalidOperationException(NoDataWhy());
        var age = DateTime.UtcNow - new DateTime(Interlocked.Read(ref _lastDataTicks), DateTimeKind.Utc);
        if (age > Offline) throw new InvalidOperationException($"{(int)age.TotalSeconds} 秒没收到这台设备的读数");
        return _values.TryGetValue(identifier, out var v)
            ? v
            : throw new MaxChemical.Core.MqttValueMissingException(identifier, $"网关没有报「{NameOf(identifier)}」（{identifier}）这个值");
    }

    /// <summary>网关报过这个值没有。</summary>
    public bool Has(string identifier) => _values.ContainsKey(identifier);

    public string NameOf(string identifier) => _model.Fields.FirstOrDefault(f => f.Identifier == identifier)?.Name ?? identifier;

    // ---- 收到的消息 ----

    private static double? AsNumber(JsonElement v) => v.ValueKind switch
    {
        JsonValueKind.Number when v.TryGetDouble(out var d) && double.IsFinite(d) => d,
        JsonValueKind.True => 1,
        JsonValueKind.False => 0,
        JsonValueKind.String when double.TryParse(v.GetString(), NumberStyles.Float, CultureInfo.InvariantCulture, out var d) && double.IsFinite(d) => d,
        _ => null,
    };

    // { "data": { "bathTempPv": { "value": 78.5, "time": ... }, ... } }；也认直接写数的（"bathTempPv": 78.5）。
    // 实机上网关发的是 { "id": "48376", "params": { ... } }：值放在 params 里，两种都认。
    private void OnData(string payload)
    {
        Interlocked.Increment(ref _dataMessages);
        if (Interlocked.Read(ref _lastDataTicks) == 0) _lastUnreadable = payload.Length > 160 ? payload[..160] + "…" : payload;
        try
        {
            using var doc = JsonDocument.Parse(payload);
            if (doc.RootElement.ValueKind != JsonValueKind.Object) return;
            if ((!doc.RootElement.TryGetProperty("data", out var data) || data.ValueKind != JsonValueKind.Object)
                && (!doc.RootElement.TryGetProperty("params", out data) || data.ValueKind != JsonValueKind.Object)) return;
            var any = false;
            foreach (var p in data.EnumerateObject())
            {
                var v = p.Value.ValueKind == JsonValueKind.Object && p.Value.TryGetProperty("value", out var inner) ? AsNumber(inner) : AsNumber(p.Value);
                if (v is not { } number) continue;
                _values[p.Name] = number;
                any = true;
            }
            if (!any) return;
            Interlocked.Exchange(ref _lastDataTicks, DateTime.UtcNow.Ticks);
            _lastUnreadable = null;
            _saidOffline = false;   // 还在报数就不算离线
        }
        catch (JsonException) { /* 看不懂的消息当没收到 */ }
    }

    // { "params": { "commandId": "...", "result": { "response": "0", "desc": "success" }, "command": "..." } }
    // 指令编号和结果也认写在最外面的（实机上读数那条就和说明文件的写法不一样）。
    private void OnReply(string payload)
    {
        try
        {
            using var doc = JsonDocument.Parse(payload);
            var root = doc.RootElement;
            if (root.ValueKind != JsonValueKind.Object) { Unmatched(payload); return; }
            var p = root.TryGetProperty("params", out var inner) && inner.ValueKind == JsonValueKind.Object ? inner : default;
            // 别的订阅方发的指令，回执也会到这里：编号不是自己发的不理
            TaskCompletionSource<(bool Ok, string Desc)>? waiting = null;
            foreach (var holder in new[] { p, root })
            {
                if (holder.ValueKind != JsonValueKind.Object) continue;
                foreach (var key in new[] { "commandId", "msgId" })
                    if (waiting == null && holder.TryGetProperty(key, out var c) && c.ToString() is { Length: > 0 } id && _pending.TryRemove(id, out var w)) waiting = w;
            }
            if (waiting == null) { Unmatched(payload); return; }
            var response = "";
            var desc = "";
            foreach (var holder in new[] { p, root })
            {
                if (response != "" || holder.ValueKind != JsonValueKind.Object) continue;
                if (holder.TryGetProperty("result", out var r) && r.ValueKind == JsonValueKind.Object)
                {
                    response = r.TryGetProperty("response", out var x) ? x.ToString().Trim() : "";
                    desc = r.TryGetProperty("desc", out var d) ? d.ToString() : "";
                }
                else if (holder.TryGetProperty("response", out var x2))
                {
                    response = x2.ToString().Trim();
                    desc = holder.TryGetProperty("desc", out var d2) ? d2.ToString() : "";
                }
            }
            // 认出是自己那条、但里面找不到结果：不当成功，把收到的原样说出来
            if (response == "") { waiting.TrySetResult((false, "回执里没有写成没成（response），开头是：" + Head(payload))); return; }
            waiting.TrySetResult((response == "0", desc));
        }
        catch (JsonException) { Unmatched(payload); }
    }

    // 回执主题上来了、但认不出是自己哪条指令的消息：等回执超时的时候拿来说明
    private long _replySeen;
    private volatile string? _lastUnmatchedReply;
    private void Unmatched(string payload)
    {
        Interlocked.Increment(ref _replySeen);
        _lastUnmatchedReply = Head(payload);
    }
    private static string Head(string payload) => payload.Length > 220 ? payload[..220] + "…" : payload;

    // { "deviceId": "...", "status": "online" | "offline" }
    private void OnOnline(string payload)
    {
        try
        {
            using var doc = JsonDocument.Parse(payload);
            var status = doc.RootElement.TryGetProperty("status", out var s) ? s.ToString().Trim().ToLowerInvariant() : "";
            if (status == "offline") _saidOffline = true;
            else if (status == "online") _saidOffline = false;
        }
        catch (JsonException) { }
    }

    // { "params": { "event": "bathTempAlarm", "level": "alert", "alarmType": 1, "currentTemp": 305.2, "timestamp": ... } }
    private void OnAlarm(string payload)
    {
        try
        {
            using var doc = JsonDocument.Parse(payload);
            if (!doc.RootElement.TryGetProperty("params", out var p) || p.ValueKind != JsonValueKind.Object) return;
            var eventId = p.TryGetProperty("event", out var e) ? e.ToString() : "";
            if (eventId == "") return;
            var known = _model.Alarms.FirstOrDefault(a => a.Identifier == eventId);
            var type = p.TryGetProperty("alarmType", out var t) ? t.ToString().Trim() : "";
            var typeLabel = known != null && known.Types.TryGetValue(type, out var label) ? label : "";
            // 文件里把哪个数写成「正常」，哪个就是报警消了；没写的话 0 是消了
            var cleared = typeLabel != "" ? typeLabel.Contains("正常", StringComparison.Ordinal) : type == "0";
            var extra = p.EnumerateObject()
                .Where(x => x.Name is not ("event" or "level" or "alarmType" or "timestamp") && AsNumber(x.Value) != null)
                .Select(x => $"{x.Name} {AsNumber(x.Value)!.Value.ToString("0.###", CultureInfo.InvariantCulture)}");
            var level = p.TryGetProperty("level", out var l) && l.ToString() is { Length: > 0 } lv ? lv : known?.Level ?? "";
            MqttAlarmHub.Publish(new MqttAlarmMessage(_deviceId, eventId, known?.Name ?? eventId, level, !cleared, typeLabel, string.Join("，", extra)));
        }
        catch (JsonException) { }
    }

    // ---- 发指令 ----

    private static bool IsWhole(MqttField f) => f.DataType is "int" or "uint16" or "int16" or "uint32" or "int32" or "bool" or "enum";

    /// <summary>发一条指令、等回执。回「失败」、超时、超出文件里写的范围，都抛异常。</summary>
    public async Task SendAsync(MqttService service, IReadOnlyDictionary<string, double> values, CancellationToken ct)
    {
        if (!_link.IsConnected) throw new InvalidOperationException("和 MQTT 服务的连接断了，指令没发出去");

        var args = new JsonObject();
        foreach (var f in service.Inputs)
        {
            if (!values.TryGetValue(f.Identifier, out var v))
                throw new InvalidOperationException($"「{service.Name}」还要「{f.Name}」这个值，没有");
            // 超出说明文件写的范围的不发：网关那头会不会拦不知道，这里先拦住
            if (!double.IsFinite(v) || (f.Min is { } lo && v < lo) || (f.Max is { } hi && v > hi))
                throw new InvalidOperationException($"「{f.Name}」的 {v.ToString("0.###", CultureInfo.InvariantCulture)} 不在范围里（{f.Min?.ToString("0.###", CultureInfo.InvariantCulture) ?? "不限"} ～ {f.Max?.ToString("0.###", CultureInfo.InvariantCulture) ?? "不限"}{(f.Unit != "" ? " " + f.Unit : "")}），没有发出去");
            args[f.Identifier] = IsWhole(f) ? JsonValue.Create((long)Math.Round(v)) : JsonValue.Create(Math.Round(v, 6));
        }
        // 前缀带上这台 Runtime 的名字：回执主题大家都收得到，凭它认出是不是自己发的
        var commandId = $"{MqttLinks.ClientName}-{Guid.NewGuid():N}";
        var payload = new JsonObject
        {
            ["commandId"] = commandId,
            ["msgId"] = commandId,
            ["deviceId"] = _topicId,
            ["command"] = service.Identifier,
            ["params"] = args,
        };

        var waiting = new TaskCompletionSource<(bool Ok, string Desc)>(TaskCreationOptions.RunContinuationsAsynchronously);
        _pending[commandId] = waiting;
        var seenBefore = Interlocked.Read(ref _replySeen);
        try
        {
            await _link.PublishAsync(MqttTopics.For(_model.Topics.Command, _topicId), payload.ToJsonString(), ct).ConfigureAwait(false);
            var done = await Task.WhenAny(waiting.Task, Task.Delay(ReplyTimeout, ct)).ConfigureAwait(false);
            ct.ThrowIfCancellationRequested();
            if (done != waiting.Task)
            {
                var seen = Interlocked.Read(ref _replySeen) - seenBefore;
                var topic = MqttTopics.For(_model.Topics.CommandReply, _topicId);
                throw new InvalidOperationException($"「{service.Name}」发出去 {ReplyTimeout.TotalSeconds:0} 秒没等到网关的回执。设备做没做不知道，看读数确认。"
                    + (seen == 0
                        ? $"这段时间 {topic} 上一条消息都没来（网关没回，或者没收到这条指令）。"
                        : $"这段时间 {topic} 上来了 {seen} 条消息，但认不出是这条指令的回执（指令编号对不上，或者写法和说明文件不一样）。最近一条开头是：{_lastUnmatchedReply}"));
            }
            var (ok, desc) = await waiting.Task.ConfigureAwait(false);
            if (!ok) throw new InvalidOperationException($"网关说「{service.Name}」没做成" + (desc != "" ? $"：{desc}" : ""));
        }
        finally
        {
            _pending.TryRemove(commandId, out _);
        }
    }
}

/// <summary>
/// 给驱动用的字节通道：收的是 Modbus RTU 帧（03 / 04 读，06 / 10 写），照说明文件的寄存器表、写入表换成 MQTT 上的读数和指令，
/// 再拼一帧 Modbus 应答回去。驱动不知道底下换了。
/// </summary>
public sealed class MqttModbusTransport : IDeviceTransport
{
    private readonly MqttDeviceSession _session;
    public MqttModbusTransport(MqttDeviceSession session) => _session = session;

    public async Task<int> SendAndReceiveAsync(byte[] sendBuffer, byte[] recvBuffer, int recvTimeoutMs, CancellationToken ct)
    {
        var reply = await HandleAsync(sendBuffer, 0, sendBuffer.Length, ct).ConfigureAwait(false);
        var n = Math.Min(reply.Length, recvBuffer.Length);
        Array.Copy(reply, recvBuffer, n);
        return n;
    }

    public async Task<bool> SendAsync(byte[] buffer, int offset, int count, CancellationToken ct)
    {
        await HandleAsync(buffer, offset, count, ct).ConfigureAwait(false);
        return true;
    }

    public void Dispose() { }

    private async Task<byte[]> HandleAsync(byte[] b, int o, int n, CancellationToken ct)
    {
        if (n < 8) throw new InvalidOperationException("这一帧不是 Modbus RTU（太短），经 MQTT 发不了");
        byte slave = b[o], fc = b[o + 1];
        int address = (b[o + 2] << 8) | b[o + 3];
        switch (fc)
        {
            case 0x03:
            case 0x04:
            {
                int count = (b[o + 4] << 8) | b[o + 5];
                var words = Read(address, count);
                var frame = new byte[3 + count * 2];
                frame[0] = slave; frame[1] = fc; frame[2] = (byte)(count * 2);
                for (var i = 0; i < count; i++)
                {
                    frame[3 + i * 2] = (byte)(words[i] >> 8);
                    frame[4 + i * 2] = (byte)(words[i] & 0xFF);
                }
                return Crc16Modbus.AppendCrc(frame, 0, frame.Length);
            }
            case 0x06:
            {
                await WriteAsync(address, new[] { (ushort)((b[o + 4] << 8) | b[o + 5]) }, ct).ConfigureAwait(false);
                return b.AsSpan(o, n).ToArray();   // 06 的应答就是原样回
            }
            case 0x10:
            {
                int count = (b[o + 4] << 8) | b[o + 5];
                if (count < 1 || n < 9 + count * 2) throw new InvalidOperationException("写寄存器的这一帧不完整，经 MQTT 发不了");
                var words = new ushort[count];
                for (var i = 0; i < count; i++) words[i] = (ushort)((b[o + 7 + i * 2] << 8) | b[o + 8 + i * 2]);
                await WriteAsync(address, words, ct).ConfigureAwait(false);
                return Crc16Modbus.AppendCrc(new[] { slave, fc, b[o + 2], b[o + 3], b[o + 4], b[o + 5] }, 0, 6);
            }
            default:
                throw new InvalidOperationException($"Modbus 功能码 0x{fc:X2} 经 MQTT 发不了（只认 03 / 04 读和 06 / 10 写）");
        }
    }

    // 把网关报的值按寄存器表拼回寄存器里的数
    private ushort[] Read(int address, int count)
    {
        var model = _session.Model;
        var own = model.DriverRegisters;
        var table = own ?? model.Registers;
        var words = new ushort[count];
        for (var i = 0; i < count; i++)
        {
            int reg = address + i;
            // 32 位的占两个寄存器；16 位的只认它的第一个寄存器（文件里有把 16 位写成占两个的，第二个放什么不知道）
            var entry = table.FirstOrDefault(r => reg >= r.Address && reg < r.Address + (r.Is32 ? 2 : 1));
            if (entry == null)
                throw new InvalidOperationException(own != null
                    ? $"寄存器 0x{reg:X4}（{reg}）是哪个读数不知道（驱动的寄存器表里没有它），这个值经 MQTT 读不到"
                    : $"寄存器 0x{reg:X4}（{reg}）不在这种设备的 MQTT 说明文件的寄存器表里，这个值经 MQTT 读不到");
            var raw = Math.Round((_session.Value(entry.Identifier) - entry.Offset) / entry.Scale);
            if (entry.Is32)
            {
                var whole = unchecked((uint)(long)Math.Clamp(raw, int.MinValue, uint.MaxValue));
                words[i] = reg == entry.Address ? (ushort)(whole >> 16) : (ushort)(whole & 0xFFFF);   // 高位在前（ABCD）
            }
            else
            {
                words[i] = unchecked((ushort)(long)Math.Clamp(raw, short.MinValue, ushort.MaxValue));
            }
        }
        return words;
    }

    // 在写入表里找这次写的是哪条指令，发出去
    private async Task WriteAsync(int address, ushort[] words, CancellationToken ct)
    {
        var model = _session.Model;
        if (model.DriverRegisters is { } own)
        {
            await WriteByNameAsync(own, address, words, ct).ConfigureAwait(false);
            return;
        }
        var at = model.Writes.Where(w => w.Address == address).ToList();
        var entry = at.FirstOrDefault(w => w.Input != "" && w.Count == words.Length)
            ?? at.FirstOrDefault(w => w.Input != "");
        long raw = words.Length >= 2 ? unchecked((int)(((uint)words[0] << 16) | words[1])) : words[0];
        if (entry == null)
        {
            // 没有参数的指令（紧急停机：往几个寄存器写固定的数）不在这里发：写一个寄存器就发整条指令，会连带动到别的寄存器
            throw new InvalidOperationException($"寄存器 0x{address:X4}（{address}）不在这种设备的 MQTT 说明文件的写入表里，这条指令经 MQTT 发不了");
        }
        var service = model.Services.FirstOrDefault(s => s.Identifier == entry.Service)
            ?? throw new InvalidOperationException($"MQTT 说明文件的写入表里有指令 {entry.Service}，但指令清单里没有它，发不了");
        var input = service.Inputs.FirstOrDefault(f => f.Identifier == entry.Input)
            ?? throw new InvalidOperationException($"MQTT 说明文件里指令「{service.Name}」没有 {entry.Input} 这个参数，发不了");
        // 一个寄存器的：参数能是负数的按有符号读
        if (words.Length == 1 && input.Min is < 0) raw = unchecked((short)words[0]);

        var values = new Dictionary<string, double>(StringComparer.Ordinal) { [input.Identifier] = raw / entry.Scale };
        // 一条指令带好几个参数的（八段程序温度一次全发）：没改的那几个用网关最近报的值
        foreach (var other in service.Inputs)
            if (other.Identifier != input.Identifier) values[other.Identifier] = _session.Value(other.Identifier);
        await _session.SendAsync(service, values, ct).ConfigureAwait(false);
    }

    // 驱动有自己的寄存器表时：寄存器 → 读数的名字（驱动的表）→ 改这个读数的指令（说明文件），不比说明文件里的地址
    private async Task WriteByNameAsync(IReadOnlyList<MqttRegister> own, int address, ushort[] words, CancellationToken ct)
    {
        var model = _session.Model;
        var reg = own.FirstOrDefault(r => r.Address == address)
            ?? throw new InvalidOperationException($"寄存器 0x{address:X4}（{address}）是哪个读数不知道（驱动的寄存器表里没有它），这条指令经 MQTT 发不了");
        if (words.Length != reg.Count)
            throw new InvalidOperationException($"「{_session.NameOf(reg.Identifier)}」占 {reg.Count} 个寄存器，这一帧写了 {words.Length} 个，经 MQTT 发不了");

        var name = model.Writes.FirstOrDefault(w => string.Equals(w.Input, reg.Identifier, StringComparison.OrdinalIgnoreCase))?.Service;
        var service = (name != null ? model.Services.FirstOrDefault(s => s.Identifier == name) : null)
            ?? model.Services.FirstOrDefault(s => s.Inputs.Any(f => string.Equals(f.Identifier, reg.Identifier, StringComparison.OrdinalIgnoreCase)));
        var input = service?.Inputs.FirstOrDefault(f => string.Equals(f.Identifier, reg.Identifier, StringComparison.OrdinalIgnoreCase));
        if (service == null || input == null)
        {
            // 老写法的说明文件：参数名和读数名不一样（section / runningSection），但地址就是驱动这套，那就照地址找
            var legacy = model.Registers.Any(r => r.Address == address && r.Identifier == reg.Identifier)
                ? model.Writes.FirstOrDefault(w => w.Address == address && w.Input != "") : null;
            service = legacy != null ? model.Services.FirstOrDefault(s => s.Identifier == legacy.Service) : null;
            input = service?.Inputs.FirstOrDefault(f => f.Identifier == legacy!.Input);
            if (service == null || input == null)
                throw new InvalidOperationException($"MQTT 说明文件里没有能改「{_session.NameOf(reg.Identifier)}」（{reg.Identifier}）的指令，这条指令经 MQTT 发不了");
        }

        long raw = reg.Is32
            ? (reg.Signed ? unchecked((int)(((uint)words[0] << 16) | words[1])) : (long)(((uint)words[0] << 16) | words[1]))
            : (reg.Signed || input.Min is < 0 ? unchecked((short)words[0]) : words[0]);
        var values = new Dictionary<string, double>(StringComparer.Ordinal) { [input.Identifier] = Math.Round(raw * reg.Scale + reg.Offset, 6) };
        foreach (var other in service.Inputs)
            if (other.Identifier != input.Identifier) values[other.Identifier] = _session.Value(other.Identifier);
        await _session.SendAsync(service, values, ct).ConfigureAwait(false);
    }
}

/// <summary>网关报的一条报警（或者报警消了）。</summary>
public sealed record MqttAlarmMessage(string DeviceId, string Event, string Name, string Level, bool Active, string TypeLabel, string Extra);

/// <summary>收到的 MQTT 报警从这里交给 Runtime 的报警模块。</summary>
public static class MqttAlarmHub
{
    public static event Action<MqttAlarmMessage>? Received;
    public static void Publish(MqttAlarmMessage message)
    {
        try { Received?.Invoke(message); } catch { /* 报警模块出错不能影响收消息 */ }
    }
}
