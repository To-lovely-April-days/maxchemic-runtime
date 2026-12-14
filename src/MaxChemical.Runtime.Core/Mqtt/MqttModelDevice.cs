using System.Collections.Concurrent;
using System.Collections.ObjectModel;
using System.Globalization;
using System.Text.Json;
using System.Text.Json.Nodes;
using DevicePlugins.Devices;
using MaxChemical.Core;
using MaxChemical.Runtime.Core.Devices;

namespace MaxChemical.Runtime.Core.Mqtt;

/// <summary>
/// 经网关上云的设备：Runtime 当 MQTT 的订阅方，读数是网关推过来的，指令发到主题上、等回执。
/// 照一份说明文件（MqttProductModel）生成，一份文件一种设备，不用为每种设备写驱动。
///
/// - 读数：订 data 主题，最近一次的值记在这里；「获取所有数据」把记着的值交出去，基类的自动采集照常把它们变成画布上的读数。
///   别的订阅方（手机 APP）改了设定值，网关会把新值推过来，这里跟着变——不用区分是谁改的。
/// - 指令：文件里的每条指令是这台设备的一条命令。发出去以后按 commandId 等回执，回「失败」或者超时都算这一步没做成。
///   回执主题大家都收得到，只认自己发出去的 commandId。
/// - 在不在线：MQTT 服务连着、网关没说自己离线、文件里写的那么久（默认 90 秒）之内收到过消息。
/// - 报警：alarm 主题来的报警交给 MqttAlarmHub，进 Runtime 的报警列表。
/// - 模拟模式：不连外网，在内存里起一个假网关（MqttFakeGateway），走的是同一套主题和消息格式。
/// </summary>
public sealed class MqttModelDevice : Device, IHasTypeName
{
    public const string ReadAll = "获取所有数据";
    public const string DeviceNoParam = "设备编号";
    public const string TimeoutParam = "指令超时";

    private readonly MqttProductModel _model;
    private readonly ConcurrentDictionary<string, double> _values = new(StringComparer.Ordinal);
    private readonly ConcurrentDictionary<string, TaskCompletionSource<(bool Ok, string Desc)>> _pending = new(StringComparer.Ordinal);
    private readonly List<IDisposable> _subs = new();
    private readonly List<CollectableParameter> _collectables;
    private IMqttLink? _link;
    private MqttFakeGateway? _fake;
    private string _topicId = "";
    private long _lastMessageTicks;
    private long _lastDataTicks;
    private volatile bool _saidOffline;

    /// <summary>测试用：给一条现成的连接（不走真的 MQTT 服务）。</summary>
    internal IMqttLink? LinkOverride { get; set; }

    public MqttProductModel Model => _model;
    public string TypeName => _model.TypeName;

    public MqttModelDevice(MqttProductModel model)
    {
        _model = model;
        DeviceId = model.ProductKey;
        // 设备库里和串口直连的那种同名设备分得开
        Name = model.ModelName.Contains("MQTT", StringComparison.OrdinalIgnoreCase) ? model.ModelName : model.ModelName + "（MQTT）";
        Manufacturer = model.Manufacturer;
        Category = string.IsNullOrEmpty(model.Category) ? DeviceCategories.Reactors : model.Category;
        AllowedRegions = new List<RegionType> { RegionType.Feed, RegionType.PreHeat, RegionType.Reaction, RegionType.Quench, RegionType.PostProcess };

        Parameters.Variables.Add(new StringParameter(DeviceNoParam, "", "网关上这台设备的编号（MQTT 主题里的 deviceId）"));
        Parameters.Variables.Add(new NumberParameter(TimeoutParam, 2, 120, 10, "发指令以后等回执最多等几秒", false, "s") { DecimalPlaces = 0 });

        _collectables = model.Fields
            .Select(f => new CollectableParameter(f.Identifier, f.Name, f.Unit, ReadAll, f.Identifier, model.KeyFields.Contains(f.Identifier)))
            .ToList();

        Commands.Add(new DeviceCommand
        {
            Name = ReadAll,
            HelpText = "网关最近一次报上来的所有值（网关按自己的节奏报，不是现去读设备）",
            OutputParameters = new DeviceParameters { Variables = new ObservableCollection<ParameterBase>(model.Fields.Select(f => Output(f, 0))) },
            AsyncAction = _ => Task.FromResult(ReadCached()),
        });

        var used = new HashSet<string>(StringComparer.Ordinal) { ReadAll };
        foreach (var s in model.Services)
        {
            var name = used.Add(s.Name) ? s.Name : $"{s.Name}（{s.Identifier}）";
            used.Add(name);
            var service = s;
            Commands.Add(new DeviceCommand
            {
                Name = name,
                HelpText = $"经 MQTT 发给网关的指令 {s.Identifier}",
                InputParameters = new DeviceParameters { Variables = new ObservableCollection<ParameterBase>(s.Inputs.Select(Input)) },
                AsyncAction = async p => { await SendAsync(service, p).ConfigureAwait(false); return new DeviceParameters(); },
            });
        }
    }

    public override IReadOnlyList<CollectableParameter> CollectableParameters => _collectables;

    // 值是网关推来的，这里每秒只是把记着的值交一遍
    public override int AutoCollectIntervalMs => 1000;

    // 这种设备只有 MQTT 一种连法，不管全局的「通信方式」设成什么
    protected override CommunicationMode GetDeviceCommunicationMode() => CommunicationMode.Direct;

    // ---- 说明文件里的一个值 → 命令的参数 ----

    private static (double Value, string Label)[] ChoicesOf(MqttField f)
        => f.Options
            .Select(o => (Ok: double.TryParse(o.Key, NumberStyles.Float, CultureInfo.InvariantCulture, out var v), Value: v, Label: o.Value))
            .Where(x => x.Ok && x.Label != "")
            .OrderBy(x => x.Value)
            .Select(x => (x.Value, x.Label))
            .ToArray();

    // 读回来的值：范围放开（设备真报了个范围外的数也得显示出来，不能因为超范围就丢）
    private static NumberParameter Output(MqttField f, double value)
    {
        var p = new NumberParameter(f.Identifier, -1e12, 1e12, value, f.Name, true, f.Unit) { DecimalPlaces = f.Decimals };
        var choices = ChoicesOf(f);
        return choices.Length > 0 ? p.WithChoices(choices) : p;
    }

    // 发出去的参数：照文件里的范围卡；带选项的画成选项
    // 指令的参数自己没写选项、而同名的读数写了（控制模式 ctrlMode）：用读数的那一套，只留范围以内的
    private NumberParameter Input(MqttField f)
    {
        var choices = ChoicesOf(f);
        if (choices.Length == 0 && _model.Fields.FirstOrDefault(x => x.Identifier == f.Identifier) is { } same)
            choices = ChoicesOf(same).Where(c => (f.Min is not { } lo || c.Value >= lo) && (f.Max is not { } hi || c.Value <= hi)).ToArray();
        double min = f.Min ?? (choices.Length > 0 ? choices.Min(c => c.Value) : f.DataType == "bool" ? 0 : -1e12);
        double max = f.Max ?? (choices.Length > 0 ? choices.Max(c => c.Value) : f.DataType == "bool" ? 1 : 1e12);
        double start = Math.Clamp(0, min, max);
        var p = new NumberParameter(f.Identifier, min, max, start, f.Name, false, f.Unit) { DecimalPlaces = f.Decimals };
        if (choices.Length > 0) return p.WithChoices(choices);
        return f.DataType == "bool" ? p.WithChoices((0, "关"), (1, "开")) : p;
    }

    // ---- 连接 ----

    private string TopicDeviceId()
    {
        var id = (Parameters.GetValue<string>(DeviceNoParam) ?? "").Trim();
        if (id != "") return id;
        // 模拟的时候没填也行：用 Runtime 里这台设备自己的 ID
        if (IsSimulationMode) return string.IsNullOrEmpty(DeviceId) ? _model.ProductKey : DeviceId;
        throw new InvalidOperationException($"还没填「{DeviceNoParam}」（网关上这台设备的编号）。在设备面板的「连接设置」里填。");
    }

    public override async Task<bool> ConnectAsync()
    {
        if (IsConnected) return true;
        ConnectionStatus = DeviceConnectionStatus.Connecting;
        try
        {
            _topicId = TopicDeviceId();
            IMqttLink link;
            if (LinkOverride != null)
            {
                link = LinkOverride;
            }
            else if (IsSimulationMode)
            {
                link = new InMemoryMqttLink();
            }
            else
            {
                link = MqttLinks.For(_model.Broker);
            }
            await link.ConnectAsync(CancellationToken.None).ConfigureAwait(false);
            _link = link;
            _saidOffline = false;
            _values.Clear();
            Interlocked.Exchange(ref _lastDataTicks, 0);
            Interlocked.Exchange(ref _lastMessageTicks, DateTime.UtcNow.Ticks);   // 刚连上：给网关一个报数周期的时间

            await Subscribe(_model.Topics.Data, OnData).ConfigureAwait(false);
            await Subscribe(_model.Topics.CommandReply, OnReply).ConfigureAwait(false);
            await Subscribe(_model.Topics.Online, OnOnline).ConfigureAwait(false);
            await Subscribe(_model.Topics.Alarm, OnAlarm).ConfigureAwait(false);

            if (IsSimulationMode && LinkOverride == null)
            {
                _fake = new MqttFakeGateway(link, _model, _topicId);
                await _fake.StartAsync(Math.Min(_model.ReportIntervalMs, 2000)).ConfigureAwait(false);
            }

            ConnectionStatus = DeviceConnectionStatus.Connected;
            InfoLog($"MQTT 已订阅设备 {_topicId} 的主题" + (IsSimulationMode ? "（模拟：内存里的假网关）" : $"（{_model.Broker.Host}）"));
            return true;
        }
        catch (Exception ex)
        {
            Unsubscribe();
            ConnectionStatus = DeviceConnectionStatus.Error;
            ErrorLog("MQTT 设备连接失败", ex);
            throw;   // 原因要带出去：设备面板上写的是这句话
        }
    }

    private async Task Subscribe(string template, Action<string> handler)
    {
        if (string.IsNullOrEmpty(template) || _link == null) return;
        var sub = await _link.SubscribeAsync(MqttTopics.For(template, _topicId), payload =>
        {
            Interlocked.Exchange(ref _lastMessageTicks, DateTime.UtcNow.Ticks);
            handler(payload);
        }, CancellationToken.None).ConfigureAwait(false);
        lock (_subs) _subs.Add(sub);
    }

    private void Unsubscribe()
    {
        lock (_subs)
        {
            foreach (var s in _subs) s.Dispose();
            _subs.Clear();
        }
        _fake?.Dispose();
        _fake = null;
        foreach (var p in _pending.Values) p.TrySetResult((false, "连接断开了，没等到回执"));
        _pending.Clear();
    }

    public override Task<bool> DisconnectAsync()
    {
        Unsubscribe();
        _link = null;   // 真的连接是几台设备共用的，不在这里关
        ConnectionStatus = DeviceConnectionStatus.Disconnected;
        return Task.FromResult(true);
    }

    private TimeSpan Offline => TimeSpan.FromMilliseconds(_model.OfflineTimeoutMs);

    /// <summary>现在算不算在线，不在线的话是为什么。</summary>
    public (bool Alive, string? Why) Health()
    {
        if (_link is not { IsConnected: true }) return (false, "和 MQTT 服务的连接断了");
        if (_saidOffline) return (false, "网关说这台设备离线了");
        var quiet = DateTime.UtcNow - new DateTime(Interlocked.Read(ref _lastMessageTicks), DateTimeKind.Utc);
        return quiet > Offline ? (false, $"{(int)quiet.TotalSeconds} 秒没收到这台设备的消息") : (true, null);
    }

    public override Task<bool> CheckConnectionAsync()
    {
        if (!IsConnected) return Task.FromResult(false);
        var (alive, why) = Health();
        if (alive) LastHeartbeatTime = DateTime.Now;
        else
        {
            WarnLog("MQTT 设备掉线：" + why);
            Unsubscribe();
            ConnectionStatus = DeviceConnectionStatus.Error;
        }
        return Task.FromResult(alive);
    }

    // ---- 收到的消息 ----

    private static double? AsNumber(JsonElement v) => v.ValueKind switch
    {
        JsonValueKind.Number when v.TryGetDouble(out var d) && double.IsFinite(d) => d,
        JsonValueKind.True => 1,
        JsonValueKind.False => 0,
        JsonValueKind.String when double.TryParse(v.GetString(), NumberStyles.Float, CultureInfo.InvariantCulture, out var d) && double.IsFinite(d) => d,
        _ => null,
    };

    // { "data": { "bathTempPv": { "value": 78.5, "time": ... }, ... } }；也认直接写数的（"bathTempPv": 78.5）
    private void OnData(string payload)
    {
        try
        {
            using var doc = JsonDocument.Parse(payload);
            if (!doc.RootElement.TryGetProperty("data", out var data) || data.ValueKind != JsonValueKind.Object) return;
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
            _saidOffline = false;   // 还在报数就不算离线
        }
        catch (JsonException ex)
        {
            WarnLog("MQTT 读数消息看不懂：" + ex.Message);
        }
    }

    // { "params": { "commandId": "...", "result": { "response": "0", "desc": "success" }, "command": "..." } }
    private void OnReply(string payload)
    {
        try
        {
            using var doc = JsonDocument.Parse(payload);
            if (!doc.RootElement.TryGetProperty("params", out var p) || p.ValueKind != JsonValueKind.Object) return;
            var id = p.TryGetProperty("commandId", out var c) ? c.ToString() : "";
            // 别的订阅方发的指令，回执也会到这里：不是自己发的不理
            if (id == "" || !_pending.TryRemove(id, out var waiting)) return;
            var response = "";
            var desc = "";
            if (p.TryGetProperty("result", out var r) && r.ValueKind == JsonValueKind.Object)
            {
                response = r.TryGetProperty("response", out var x) ? x.ToString().Trim() : "";
                desc = r.TryGetProperty("desc", out var d) ? d.ToString() : "";
            }
            waiting.TrySetResult((response == "0", desc));
        }
        catch (JsonException ex)
        {
            WarnLog("MQTT 回执看不懂：" + ex.Message);
        }
    }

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
        catch (JsonException) { /* 看不懂就当没收到 */ }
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
            MqttAlarmHub.Publish(new MqttAlarmMessage(DeviceId, eventId, known?.Name ?? eventId, level, !cleared, typeLabel, string.Join("，", extra)));
        }
        catch (JsonException ex)
        {
            WarnLog("MQTT 报警消息看不懂：" + ex.Message);
        }
    }

    // ---- 命令 ----

    private DeviceParameters ReadCached()
    {
        var (alive, why) = Health();
        if (!alive) throw new InvalidOperationException(why);
        if (Interlocked.Read(ref _lastDataTicks) == 0) throw new InvalidOperationException("还没收到这台设备的读数（网关按自己的节奏报，等一个周期）");
        var age = DateTime.UtcNow - new DateTime(Interlocked.Read(ref _lastDataTicks), DateTimeKind.Utc);
        if (age > Offline) throw new InvalidOperationException($"{(int)age.TotalSeconds} 秒没收到这台设备的读数");

        var result = new DeviceParameters();
        foreach (var f in _model.Fields)
            if (_values.TryGetValue(f.Identifier, out var v)) result.Variables.Add(Output(f, v));
        return result;
    }

    private static bool IsWhole(MqttField f) => f.DataType is "int" or "uint16" or "int16" or "uint32" or "int32" or "bool" or "enum";

    private async Task SendAsync(MqttService service, DeviceParameters input)
    {
        var link = _link;
        if (link is not { IsConnected: true } || !IsConnected) throw new InvalidOperationException("MQTT 没连上，指令没发出去");

        var args = new JsonObject();
        foreach (var f in service.Inputs)
        {
            var v = input.GetValue<double>(f.Identifier);
            // 超出说明文件写的范围的不发：网关那头会不会拦不知道，这里先拦住
            if (!double.IsFinite(v) || (f.Min is { } lo && v < lo) || (f.Max is { } hi && v > hi))
                throw new InvalidOperationException($"「{f.Name}」填的 {v.ToString("0.###", CultureInfo.InvariantCulture)} 不在范围里（{f.Min?.ToString("0.###", CultureInfo.InvariantCulture) ?? "不限"} ～ {f.Max?.ToString("0.###", CultureInfo.InvariantCulture) ?? "不限"}{(f.Unit != "" ? " " + f.Unit : "")}），没有发出去");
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

        var seconds = Math.Clamp(Parameters.GetValue<double>(TimeoutParam), 2, 120);
        var waiting = new TaskCompletionSource<(bool Ok, string Desc)>(TaskCreationOptions.RunContinuationsAsynchronously);
        _pending[commandId] = waiting;
        try
        {
            await link.PublishAsync(MqttTopics.For(_model.Topics.Command, _topicId), payload.ToJsonString(), CancellationToken.None).ConfigureAwait(false);
            var done = await Task.WhenAny(waiting.Task, Task.Delay(TimeSpan.FromSeconds(seconds))).ConfigureAwait(false);
            if (done != waiting.Task)
                throw new TimeoutException($"「{service.Name}」发出去 {seconds:0} 秒没等到网关的回执。设备做没做不知道，看读数确认。");
            var (ok, desc) = await waiting.Task.ConfigureAwait(false);
            if (!ok) throw new InvalidOperationException($"网关说「{service.Name}」没做成" + (desc != "" ? $"：{desc}" : ""));
        }
        finally
        {
            _pending.TryRemove(commandId, out _);
        }
    }

    /// <summary>测试用：模拟模式下内存里的那个假网关。</summary>
    internal MqttFakeGateway? Fake => _fake;
}

/// <summary>网关报的一条报警（或者报警消了）。</summary>
public sealed record MqttAlarmMessage(string DeviceId, string Event, string Name, string Level, bool Active, string TypeLabel, string Extra);

/// <summary>设备收到的 MQTT 报警从这里交给 Runtime 的报警模块（设备是工厂建的，拿不到报警服务）。</summary>
public static class MqttAlarmHub
{
    public static event Action<MqttAlarmMessage>? Received;
    public static void Publish(MqttAlarmMessage message)
    {
        try { Received?.Invoke(message); } catch { /* 报警模块出错不能影响收消息 */ }
    }
}
