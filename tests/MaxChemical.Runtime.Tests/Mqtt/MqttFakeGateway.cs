using System.Text.Json;
using System.Text.Json.Nodes;

using MaxChemical.Runtime.Core.Mqtt;

namespace MaxChemical.Runtime.Tests.Mqtt;

/// <summary>
/// 假网关：照说明文件装成一台设备，按文件里的主题和消息格式说话。模拟模式和测试用，不连外网、不动真设备。
///
/// 它做的事：定时把所有值报一遍；收到指令，把参数里和读数同名的值改掉（设定温度 bathTempSv → 读数 bathTempSv），
/// 回一条「成功」再马上报一遍；文件里没有的指令回「失败」。
/// 另外让「实际值」慢慢靠向「设定值」（名字是 xxxPv / xxxSv 的一对），界面上看得到数在动。
/// </summary>
public sealed class MqttFakeGateway : IDisposable
{
    private readonly IMqttLink _link;
    private readonly MqttProductModel _model;
    private readonly string _deviceId;
    private readonly Dictionary<string, double> _values = new(StringComparer.Ordinal);
    private readonly object _lock = new();
    private IDisposable? _sub;
    private Timer? _timer;
    private int _seq;

    public MqttFakeGateway(IMqttLink link, MqttProductModel model, string deviceId)
    {
        _link = link;
        _model = model;
        _deviceId = deviceId;
        foreach (var f in model.Fields) _values[f.Identifier] = Start(f);
        // 设定值从实际值起：不然一开机实际值就朝 0 掉
        foreach (var f in model.Fields)
            if (f.Identifier.EndsWith("Sv", StringComparison.Ordinal) && _values.TryGetValue(f.Identifier[..^2] + "Pv", out var pv))
                _values[f.Identifier] = Math.Clamp(pv, f.Min ?? pv, f.Max ?? pv);
    }

    // 起始值：温度从室温起，别的取 0（0 不在范围里就取下限）
    private static double Start(MqttField f)
    {
        double v = f.Unit == "℃" && f.Identifier.EndsWith("Pv", StringComparison.Ordinal) ? 25 : 0;
        if (f.Min is { } min && v < min) v = min;
        if (f.Max is { } max && v > max) v = max;
        return v;
    }

    /// <summary>开始：订指令主题，报一条上线和一遍读数；everyMs 大于 0 就按这个间隔接着报。</summary>
    public async Task StartAsync(int everyMs, CancellationToken ct = default)
    {
        _sub = await _link.SubscribeAsync(MqttTopics.For(_model.Topics.Command, _deviceId), OnCommand, ct).ConfigureAwait(false);
        if (_model.Topics.Online != "")
            await Publish(_model.Topics.Online, new JsonObject { ["deviceId"] = _deviceId, ["productKey"] = _model.ProductKey, ["timestamp"] = Now(), ["status"] = "online" }).ConfigureAwait(false);
        await ReportAsync().ConfigureAwait(false);
        if (everyMs > 0) _timer = new Timer(_ => { Drift(); _ = SafeReport(); }, null, everyMs, everyMs);
    }

    public double Get(string identifier) { lock (_lock) return _values.GetValueOrDefault(identifier); }
    public void Set(string identifier, double value) { lock (_lock) _values[identifier] = value; }

    private static long Now() => DateTimeOffset.UtcNow.ToUnixTimeMilliseconds();

    private Task Publish(string template, JsonObject payload)
        => _link.PublishAsync(MqttTopics.For(template, _deviceId), payload.ToJsonString(), CancellationToken.None);

    private async Task SafeReport()
    {
        try { await ReportAsync().ConfigureAwait(false); } catch { /* 连接断了：下一轮再报 */ }
    }

    /// <summary>把所有值报一遍（device/{deviceId}/data）。</summary>
    public Task ReportAsync()
    {
        var data = new JsonObject();
        var time = Now();
        lock (_lock)
            foreach (var f in _model.Fields)
                data[f.Identifier] = new JsonObject { ["value"] = Math.Round(_values[f.Identifier], f.Decimals), ["time"] = time };
        var topic = MqttTopics.For(_model.Topics.Data, _deviceId);
        return Publish(_model.Topics.Data, new JsonObject
        {
            ["id"] = Interlocked.Increment(ref _seq).ToString(),
            ["deviceId"] = _deviceId,
            ["version"] = "1.0",
            ["sys"] = new JsonObject { ["ack"] = 1 },
            ["method"] = topic,
            ["data"] = data,
        });
    }

    /// <summary>报一条报警（device/{deviceId}/alarm）。</summary>
    public Task AlarmAsync(string eventId, int alarmType)
        => Publish(_model.Topics.Alarm, new JsonObject
        {
            ["id"] = Interlocked.Increment(ref _seq).ToString(),
            ["version"] = "1.0",
            ["params"] = new JsonObject { ["event"] = eventId, ["level"] = _model.Alarms.FirstOrDefault(a => a.Identifier == eventId)?.Level ?? "alert", ["alarmType"] = alarmType, ["timestamp"] = Now() },
            ["sys"] = new JsonObject { ["ack"] = 1 },
        });

    // 实际值每一轮朝设定值走 15%（至少走到差 0.05 以内就算到了）
    private void Drift()
    {
        lock (_lock)
            foreach (var f in _model.Fields)
            {
                if (!f.Identifier.EndsWith("Pv", StringComparison.Ordinal)) continue;
                var sv = f.Identifier[..^2] + "Sv";
                if (!_values.TryGetValue(sv, out var target)) continue;
                var now = _values[f.Identifier];
                _values[f.Identifier] = Math.Abs(target - now) < 0.05 ? target : now + (target - now) * 0.15;
            }
    }

    private void OnCommand(string payload)
    {
        string commandId = "", msgId = "", command = "";
        var ok = false;
        var desc = "";
        try
        {
            using var doc = JsonDocument.Parse(payload);
            var root = doc.RootElement;
            commandId = root.TryGetProperty("commandId", out var c) ? c.ToString() : "";
            msgId = root.TryGetProperty("msgId", out var m) ? m.ToString() : "";
            command = root.TryGetProperty("command", out var n) ? n.ToString() : "";
            var service = _model.Services.FirstOrDefault(s => s.Identifier == command);
            if (service == null)
            {
                desc = $"没有这条指令：{command}";
            }
            else
            {
                if (root.TryGetProperty("params", out var p) && p.ValueKind == JsonValueKind.Object)
                    lock (_lock)
                        foreach (var x in p.EnumerateObject())
                            if (_values.ContainsKey(x.Name) && x.Value.ValueKind == JsonValueKind.Number) _values[x.Name] = x.Value.GetDouble();
                ok = true;
                desc = "success";
            }
        }
        catch (Exception ex)
        {
            desc = "指令看不懂：" + ex.Message;
        }

        var topic = MqttTopics.For(_model.Topics.CommandReply, _deviceId);
        _ = Publish(_model.Topics.CommandReply, new JsonObject
        {
            ["id"] = Interlocked.Increment(ref _seq).ToString(),
            ["version"] = "1.0",
            ["params"] = new JsonObject
            {
                ["commandId"] = commandId,
                ["result"] = new JsonObject { ["response"] = ok ? "0" : "1", ["desc"] = desc },
                ["command"] = command,
            },
            ["msgId"] = msgId,
            ["deviceId"] = _deviceId,
            ["sys"] = new JsonObject { ["ack"] = 1 },
            ["method"] = topic,
        });
        if (ok) _ = SafeReport();
    }

    public void Dispose()
    {
        _timer?.Dispose();
        _sub?.Dispose();
    }
}
