using System.Globalization;
using System.Text.Json;
using System.Text.Json.Serialization;
using MaxChemical.Contracts;
using MaxChemical.Runtime.Core.Devices;
using MaxChemical.Runtime.Core.Flows;
using MaxChemical.Runtime.Core.Tags;
using Microsoft.Extensions.Hosting;
using Microsoft.Extensions.Logging;
using Microsoft.Extensions.Options;

namespace MaxChemical.Runtime.Core.Alarms;

/// <summary>appsettings 的 "Alarms" 节。</summary>
public sealed class AlarmOptions
{
    public const string Section = "Alarms";

    /// <summary>报警（现在的 + 最近的历史）存在这里。Runtime 重启后照样在。MySQL 接上以后改存 alarms / alarm_events 表。</summary>
    public string File { get; set; } = "State/alarms.json";

    /// <summary>读数报警规则存在这里（报警中心里改）。</summary>
    public string RulesFile { get; set; } = "State/alarm-rules.json";

    /// <summary>多久检查一次读数规则（毫秒）。</summary>
    public int CheckIntervalMs { get; set; } = 500;

    /// <summary>历史里保留多少条已结束的报警。</summary>
    public int KeepHistory { get; set; } = 500;

    /// <summary>设备连不上（Faulted）时报「通讯中断」。</summary>
    public bool CommunicationAlarms { get; set; } = true;

    /// <summary>流程出错停下时报警。</summary>
    public bool FlowAlarms { get; set; } = true;
}

/// <summary>
/// 报警管理（架构 4.6，精简版）。三种来源：读数超限（按规则，带死区和延时）、设备通讯中断（Faulted）、流程出错。
/// 状态按 ISA-18.2：没确认 → 已确认 →（条件消失）结束；条件先消失的是「恢复了没确认」，确认以后结束。
/// 屏蔽要写原因和时长，到时间自动恢复；屏蔽中的报警照样判断、照样记，只是不在「现在的」里打扰人。
/// 读数质量是 Stale / Bad 时不判断（不拿旧数据报警，也不拿旧数据解除；设备断了由通讯报警管）。
/// 不能替代 PLC / SIS 的硬联锁：这里只是监控层提醒人。
/// </summary>
public sealed class AlarmService : BackgroundService
{
    private static readonly JsonSerializerOptions Json = new()
    {
        WriteIndented = true,
        Encoder = System.Text.Encodings.Web.JavaScriptEncoder.UnsafeRelaxedJsonEscaping,
        NumberHandling = JsonNumberHandling.AllowNamedFloatingPointLiterals,
        Converters = { new JsonStringEnumConverter() },
    };

    private readonly TagStore _tags;
    private readonly IDeviceRegistry _registry;
    private readonly FlowRuntime _flows;
    private readonly TimeProvider _time;
    private readonly IOptionsMonitor<AlarmOptions> _options;
    private readonly ILogger<AlarmService> _logger;
    private readonly object _lock = new();
    private readonly Dictionary<string, AlarmDto> _active = new(StringComparer.Ordinal);   // 按 Key：没结束的
    private readonly LinkedList<AlarmDto> _history = new();                                // 结束了的，新的在前
    private readonly Dictionary<string, DateTimeOffset> _pending = new(StringComparer.Ordinal);   // 规则超限开始的时间（还没到延时）
    private List<AlarmRuleDto> _rules = new();
    private int _dirty;

    public AlarmService(TagStore tags, IDeviceRegistry registry, FlowRuntime flows, TimeProvider time, IOptionsMonitor<AlarmOptions> options, ILogger<AlarmService> logger)
    {
        _tags = tags;
        _registry = registry;
        _flows = flows;
        _time = time;
        _options = options;
        _logger = logger;
    }

    /// <summary>
    /// 设备自己报的报警（经网关走 MQTT 来的）：一种报警一条，报着就不重复；网关说恢复正常了按「恢复」处理。
    /// 级别照说明文件：error 是紧急，别的是警告。
    /// </summary>
    public void OnDeviceReported(Mqtt.MqttAlarmMessage m)
    {
        var key = $"device:{m.DeviceId}:{m.Event}";
        var now = _time.GetLocalNow();
        if (!m.Active)
        {
            Return(key, now);
            return;
        }
        lock (_lock)
            if (_active.TryGetValue(key, out var a) && a.State is AlarmState.ActiveUnacked or AlarmState.ActiveAcked) return;
        var name = _registry.Get(m.DeviceId)?.Name ?? m.DeviceId;
        var priority = string.Equals(m.Level, "error", StringComparison.OrdinalIgnoreCase) ? AlarmPriority.Critical : AlarmPriority.Warning;
        Activate(key, AlarmSource.System, priority, $"{name} {m.Name}", m.DeviceId, name, null, null, null, null,
            string.IsNullOrEmpty(m.TypeLabel) ? "设备报的" : $"设备报的：{m.TypeLabel}", now, string.IsNullOrEmpty(m.Extra) ? null : m.Extra);
    }

    /// <summary>有报警新出现、状态变了、被确认 / 屏蔽。推给 SignalR。</summary>
    public event EventHandler<AlarmDto>? Changed;

    // ================= 查询 =================

    public IReadOnlyList<AlarmDto> Active()
    {
        lock (_lock) return _active.Values.OrderBy(a => a.Priority).ThenByDescending(a => a.RaisedAt).ToList();
    }

    public IReadOnlyList<AlarmDto> History(int limit)
    {
        lock (_lock) return _history.Take(Math.Clamp(limit, 1, 1000)).ToList();
    }

    public AlarmDto? Get(string id)
    {
        lock (_lock) return _active.Values.FirstOrDefault(a => a.Id == id) ?? _history.FirstOrDefault(a => a.Id == id);
    }

    public IReadOnlyList<AlarmRuleDto> Rules()
    {
        lock (_lock) return _rules.ToList();
    }

    // ================= 操作 =================

    public AlarmDto Ack(string id, string? who)
    {
        AlarmDto updated;
        lock (_lock)
        {
            var a = _active.Values.FirstOrDefault(x => x.Id == id) ?? throw FlowRuntimeException.NotFound("这条报警不在了（已经结束）");
            if (a.State is AlarmState.ActiveAcked) return a;
            var now = _time.GetLocalNow();
            updated = a.State == AlarmState.ReturnedUnacked
                ? a with { State = AlarmState.Ended, AckedAt = now, AckedBy = who, EndedAt = now }
                : a with { State = AlarmState.ActiveAcked, AckedAt = now, AckedBy = who };
            Store(updated);
        }
        _logger.LogInformation("报警确认：{Title}（{Id}）by {Who}", updated.Title, id, who ?? "（没署名）");
        Raise(updated);
        return updated;
    }

    public IReadOnlyList<AlarmDto> AckAll(string? who)
    {
        var ids = Active().Where(a => !a.Shelved && a.State is AlarmState.ActiveUnacked or AlarmState.ReturnedUnacked).Select(a => a.Id).ToList();
        return ids.Select(id => Ack(id, who)).ToList();
    }

    /// <summary>消音：现场蜂鸣器不再为这条响（报警还在，还要有人确认）。</summary>
    public AlarmDto Silence(string id, string? who)
    {
        AlarmDto updated;
        lock (_lock)
        {
            var a = _active.Values.FirstOrDefault(x => x.Id == id) ?? throw FlowRuntimeException.NotFound("这条报警不在了（已经结束）");
            if (a.SilencedAt != null) return a;
            updated = a with { SilencedAt = _time.GetLocalNow(), SilencedBy = who };
            Store(updated);
        }
        _logger.LogInformation("报警消音：{Title}（{Id}）by {Who}", updated.Title, id, who ?? "（没署名）");
        Raise(updated);
        return updated;
    }

    /// <summary>全部消音：现在响着的都消音。</summary>
    public IReadOnlyList<AlarmDto> SilenceAll(string? who)
    {
        var ids = Active().Where(a => a.Sounding).Select(a => a.Id).ToList();
        var done = new List<AlarmDto>();
        foreach (var id in ids)
        {
            // 中间结束了的跳过（别让一条没了把整个「全部消音」变成失败）
            try { done.Add(Silence(id, who)); }
            catch (FlowRuntimeException) { }
        }
        return done;
    }

    public AlarmDto Shelve(string id, string reason, double minutes, string? who)
    {
        if (string.IsNullOrWhiteSpace(reason)) throw FlowRuntimeException.BadRequest("屏蔽要写原因");
        if (minutes <= 0 || minutes > 24 * 60) throw FlowRuntimeException.BadRequest("屏蔽时长要在 1 分钟到 24 小时之间");
        AlarmDto updated;
        lock (_lock)
        {
            var a = _active.Values.FirstOrDefault(x => x.Id == id) ?? throw FlowRuntimeException.NotFound("这条报警不在了（已经结束）");
            updated = a with { Shelved = true, ShelvedUntil = _time.GetLocalNow().AddMinutes(minutes), ShelvedBy = who, ShelveReason = reason.Trim() };
            Store(updated);
        }
        _logger.LogWarning("报警屏蔽 {Minutes} 分钟：{Title}（{Id}）by {Who}，原因：{Reason}", minutes, updated.Title, id, who ?? "（没署名）", reason);
        Raise(updated);
        return updated;
    }

    public AlarmDto Unshelve(string id, string? who)
    {
        AlarmDto updated;
        lock (_lock)
        {
            var a = _active.Values.FirstOrDefault(x => x.Id == id) ?? throw FlowRuntimeException.NotFound("这条报警不在了（已经结束）");
            updated = Unshelved(a);
            Store(updated);
        }
        _logger.LogInformation("报警提前恢复（取消屏蔽）：{Title}（{Id}）by {Who}", updated.Title, id, who ?? "（没署名）");
        Raise(updated);
        return updated;
    }

    private static AlarmDto Unshelved(AlarmDto a) => a with { Shelved = false, ShelvedUntil = null, ShelvedBy = null, ShelveReason = null };

    public IReadOnlyList<AlarmRuleDto> SaveRules(IReadOnlyList<AlarmRuleDto> rules)
    {
        var clean = new List<AlarmRuleDto>();
        foreach (var r in rules)
        {
            if (string.IsNullOrWhiteSpace(r.Tag)) throw FlowRuntimeException.BadRequest("规则要选一个读数");
            if (r.Direction is not ("High" or "Low")) throw FlowRuntimeException.BadRequest($"「{r.Tag}」：方向只能是上限或下限");
            if (!double.IsFinite(r.Limit)) throw FlowRuntimeException.BadRequest($"「{r.Tag}」：限值要是数字");
            clean.Add(r with
            {
                Id = string.IsNullOrWhiteSpace(r.Id) ? Guid.NewGuid().ToString("N")[..10] : r.Id,
                Deadband = Math.Max(0, r.Deadband),
                DelaySeconds = Math.Max(0, r.DelaySeconds),
            });
        }
        lock (_lock)
        {
            _rules = clean;
            _pending.Clear();
        }
        WriteRules(clean);
        _logger.LogInformation("报警规则已保存：{Count} 条", clean.Count);

        // 删掉或停用的规则：它报出来的报警不会再被判断，按「恢复」处理（没确认的还要人确认才结束）
        var live = clean.Where(r => r.Enabled).Select(r => $"tag:{r.Tag}:{r.Direction}:{r.Id}").ToHashSet(StringComparer.Ordinal);
        List<string> orphaned;
        lock (_lock) orphaned = _active.Keys.Where(k => k.StartsWith("tag:", StringComparison.Ordinal) && !live.Contains(k)).ToList();
        var now = _time.GetLocalNow();
        foreach (var k in orphaned) Return(k, now);
        return clean;
    }

    // ================= Runtime 自己报的 =================

    /// <summary>Runtime 自己发现的问题（比如数据记录写不进数据库）：报一条，已经报着就不重复。</summary>
    public void RaiseSystem(string key, AlarmPriority priority, string title, string rule, string? context)
    {
        lock (_lock)
            if (_active.TryGetValue(key, out var a) && a.State is AlarmState.ActiveUnacked or AlarmState.ActiveAcked) return;
        Activate(key, AlarmSource.System, priority, title, null, null, null, null, null, null, rule, _time.GetLocalNow(), context);
    }

    /// <summary>问题没了：按「恢复」处理（没确认的还要人确认才结束）。</summary>
    public void ReturnSystem(string key) => Return(key, _time.GetLocalNow());

    // ================= 判断 =================

    protected override async Task ExecuteAsync(CancellationToken stoppingToken)
    {
        Load();
        _flows.RunChanged += OnRunChanged;
        Mqtt.MqttAlarmHub.Received += OnDeviceReported;
        // 轮流用的设备：等太久、借太久、要人看（流程运行时报，这里记成系统报警）
        _flows.Alert = (key, title, rule) => RaiseSystem(key, AlarmPriority.Warning, title, rule, null);
        _flows.ClearAlert = ReturnSystem;
        try
        {
            while (!stoppingToken.IsCancellationRequested)
            {
                try
                {
                    Evaluate();
                    if (Interlocked.Exchange(ref _dirty, 0) == 1) Save();
                }
                catch (Exception ex)
                {
                    _logger.LogError(ex, "检查报警出错");
                }
                try
                {
                    await Task.Delay(TimeSpan.FromMilliseconds(Math.Max(100, _options.CurrentValue.CheckIntervalMs)), _time, stoppingToken).ConfigureAwait(false);
                }
                catch (OperationCanceledException)
                {
                    break;
                }
            }
        }
        finally
        {
            _flows.RunChanged -= OnRunChanged;
            Mqtt.MqttAlarmHub.Received -= OnDeviceReported;
            _flows.Alert = null;
            _flows.ClearAlert = null;
            if (Interlocked.Exchange(ref _dirty, 0) == 1) Save();
        }
    }

    /// <summary>判断一轮：读数规则、设备通讯、屏蔽到期。测试里直接调。</summary>
    internal void Evaluate()
    {
        var now = _time.GetLocalNow();
        EvaluateRules(now);
        if (_options.CurrentValue.CommunicationAlarms) EvaluateCommunication(now);
        EvaluateShelves(now);
    }

    private void EvaluateRules(DateTimeOffset now)
    {
        List<AlarmRuleDto> rules;
        lock (_lock) rules = _rules.Where(r => r.Enabled).ToList();
        foreach (var r in rules)
        {
            var key = $"tag:{r.Tag}:{r.Direction}:{r.Id}";
            var tag = _tags.Get(r.Tag);
            // 拿不到、是旧的、断了的：不报也不解除
            if (tag == null || tag.Quality is TagQuality.Stale or TagQuality.Bad || !TryNumber(tag.Value, out var v)) continue;

            var high = r.Direction == "High";
            var beyond = high ? v > r.Limit : v < r.Limit;
            var back = high ? v < r.Limit - r.Deadband : v > r.Limit + r.Deadband;
            bool active;
            lock (_lock) active = _active.ContainsKey(key) && _active[key].State is AlarmState.ActiveUnacked or AlarmState.ActiveAcked;

            if (!active)
            {
                if (!beyond)
                {
                    lock (_lock) _pending.Remove(key);
                    continue;
                }
                DateTimeOffset since;
                lock (_lock)
                {
                    if (!_pending.TryGetValue(key, out since)) _pending[key] = since = now;
                }
                if ((now - since).TotalSeconds < r.DelaySeconds) continue;
                lock (_lock) _pending.Remove(key);
                var (deviceId, deviceName) = DeviceOf(tag);
                var name = string.IsNullOrWhiteSpace(tag.DisplayName) ? tag.Name : tag.DisplayName;
                Activate(key, AlarmSource.TagLimit, r.Priority,
                    string.IsNullOrWhiteSpace(r.Title) ? $"{name} {(high ? "超上限" : "低于下限")}" : r.Title!,
                    deviceId, deviceName, r.Tag, tag.Unit, v, r.Limit, RuleText(r, name, tag.Unit), now, null);
            }
            else if (back)
            {
                Return(key, now);
            }
        }
    }

    private void EvaluateCommunication(DateTimeOffset now)
    {
        var devices = _registry.GetAll();
        foreach (var d in devices)
        {
            var key = $"comm:{d.Id}";
            bool active;
            lock (_lock) active = _active.TryGetValue(key, out var a) && a.State is AlarmState.ActiveUnacked or AlarmState.ActiveAcked;
            if (d.State == DeviceRuntimeState.Faulted && !active)
            {
                Activate(key, AlarmSource.Communication, AlarmPriority.Warning, "通讯中断", d.Id, Name(d.Id) ?? d.Name, null, null, null, null,
                    "设备连续连不上就报，重新连上以后解除", now, d.LastError);
            }
            else if (d.State == DeviceRuntimeState.Connected && active)
            {
                Return(key, now);
            }
        }
        // 设备被卸载了：它的通讯报警算恢复
        var ids = devices.Select(d => d.Id).ToHashSet(StringComparer.Ordinal);
        List<string> gone;
        lock (_lock) gone = _active.Keys.Where(k => k.StartsWith("comm:", StringComparison.Ordinal) && !ids.Contains(k[5..])).ToList();
        foreach (var k in gone) Return(k, now);
    }

    private void EvaluateShelves(DateTimeOffset now)
    {
        List<AlarmDto> due;
        lock (_lock) due = _active.Values.Where(a => a.Shelved && a.ShelvedUntil <= now).ToList();
        foreach (var a in due)
        {
            AlarmDto updated;
            lock (_lock)
            {
                if (!_active.TryGetValue(a.Key, out var cur) || !cur.Shelved) continue;
                updated = Unshelved(cur);
                Store(updated);
            }
            _logger.LogInformation("报警屏蔽到时间，恢复显示：{Title}", updated.Title);
            Raise(updated);
        }
    }

    private void OnRunChanged(object? sender, FlowRunDto run)
    {
        if (!_options.CurrentValue.FlowAlarms || run.State != FlowRunState.Error) return;
        var now = _time.GetLocalNow();
        var key = $"flow:{run.RunId}";
        lock (_lock)
        {
            if (_active.ContainsKey(key) || _history.Any(h => h.Key == key)) return;
        }
        // 出错是一次性的事：报出来就算「恢复了没确认」，有人确认以后结束
        Activate(key, AlarmSource.Flow, AlarmPriority.Critical, "流程出错停下了", null, null, null, null, null, null,
            "流程里有一步出错、按出错策略中止时报", now, $"{run.FlowName}：{run.Message ?? run.Error}");
        Return(key, now);
    }

    // ================= 状态变化 =================

    private void Activate(string key, AlarmSource source, AlarmPriority priority, string title, string? deviceId, string? deviceName,
        string? tag, string? unit, double? value, double? limit, string rule, DateTimeOffset now, string? context)
    {
        AlarmDto alarm;
        lock (_lock)
        {
            // 同一个 Key 恢复了还没人确认又来了：还是那一条，回到「没确认」
            if (_active.TryGetValue(key, out var old))
            {
                alarm = old with { State = AlarmState.ActiveUnacked, ReturnedAt = null, Value = value ?? old.Value, AckedAt = null, AckedBy = null, SilencedAt = null, SilencedBy = null };
            }
            else
            {
                var today = now.Date;
                var times = 1 + _history.Count(h => h.Key == key && h.RaisedAt.Date == today);
                alarm = new AlarmDto(Guid.NewGuid().ToString("N")[..12], key, source, priority, title, deviceId, deviceName, tag, unit, value, limit, rule,
                    AlarmState.ActiveUnacked, false, now, null, null, null, null, null, null, null, context ?? RunContext(deviceId), times);
            }
            Store(alarm);
        }
        _logger.LogWarning("报警：{Title} {Device} {Value} {Context}", alarm.Title, alarm.DeviceName, alarm.Value, alarm.Context);
        Raise(alarm);
    }

    private void Return(string key, DateTimeOffset now)
    {
        AlarmDto updated;
        lock (_lock)
        {
            if (!_active.TryGetValue(key, out var a) || a.State is AlarmState.ReturnedUnacked or AlarmState.Ended) return;
            updated = a.State == AlarmState.ActiveAcked
                ? a with { State = AlarmState.Ended, ReturnedAt = now, EndedAt = now }
                : a with { State = AlarmState.ReturnedUnacked, ReturnedAt = now };
            Store(updated);
        }
        _logger.LogInformation("报警恢复：{Title} {Device}", updated.Title, updated.DeviceName);
        Raise(updated);
    }

    /// <summary>在锁里调：结束了的移到历史，其余放在 _active。</summary>
    private void Store(AlarmDto a)
    {
        if (a.State == AlarmState.Ended)
        {
            _active.Remove(a.Key);
            _history.AddFirst(a);
            while (_history.Count > Math.Max(10, _options.CurrentValue.KeepHistory)) _history.RemoveLast();
        }
        else
        {
            _active[a.Key] = a;
        }
        Interlocked.Exchange(ref _dirty, 1);
    }

    private void Raise(AlarmDto a)
    {
        try { Changed?.Invoke(this, a); }
        catch (Exception ex) { _logger.LogError(ex, "报警事件的订阅方出错"); }
    }

    // ================= 小工具 =================

    private (string? Id, string? Name) DeviceOf(TagDto tag)
        => tag.DeviceId == null ? (null, null) : (tag.DeviceId, Name(tag.DeviceId) ?? tag.DeviceId);

    private string? Name(string deviceId)
        => _flows.GetDeployedArchive()?.DeviceDisplayNames.TryGetValue(deviceId, out var n) == true ? n : _registry.Get(deviceId)?.Name;

    /// <summary>报警时在跑什么：这台设备分给了哪个实验就是哪个；没分给谁（或者不是设备的报警）就是最近开始的那个。</summary>
    private string? RunContext(string? deviceId)
    {
        var run = (deviceId != null ? _flows.RunUsing(deviceId) : null) ?? _flows.Active().LastOrDefault();
        if (run == null || run.State is FlowRunState.Completed or FlowRunState.Stopped or FlowRunState.Error) return null;
        var node = run.ActiveNodes.LastOrDefault();
        return node == null ? run.FlowName : $"{run.FlowName} · {node.DisplayName}";
    }

    internal static string RuleText(AlarmRuleDto r, string name, string unit)
    {
        string N(double x) => x.ToString("0.###", CultureInfo.InvariantCulture) + (string.IsNullOrEmpty(unit) ? "" : " " + unit);
        var high = r.Direction == "High";
        var trigger = $"{name} {(high ? "超过" : "低于")} {N(r.Limit)}" + (r.DelaySeconds > 0 ? $" 持续 {r.DelaySeconds:0.#} s 就报" : " 就报");
        var release = r.Deadband > 0 ? $"，回到 {N(high ? r.Limit - r.Deadband : r.Limit + r.Deadband)} {(high ? "以下" : "以上")}才解除" : "，回到限值以内就解除";
        return trigger + release;
    }

    private static bool TryNumber(object? v, out double d)
    {
        switch (v)
        {
            case double x: d = x; return double.IsFinite(x);
            case int i: d = i; return true;
            case long l: d = l; return true;
            case float f: d = f; return float.IsFinite(f);
            case bool b: d = b ? 1 : 0; return true;
            case JsonElement { ValueKind: JsonValueKind.Number } e: d = e.GetDouble(); return true;
            default: d = 0; return false;
        }
    }

    // ================= 存盘 =================

    private sealed record Saved(List<AlarmDto> Active, List<AlarmDto> History);

    private string PathOf(string file) => Path.IsPathRooted(file) ? file : Path.Combine(AppContext.BaseDirectory, file);

    internal void Load()
    {
        try
        {
            var rulesPath = PathOf(_options.CurrentValue.RulesFile);
            if (File.Exists(rulesPath))
                lock (_lock) _rules = JsonSerializer.Deserialize<List<AlarmRuleDto>>(File.ReadAllText(rulesPath), Json) ?? new();
        }
        catch (Exception ex) when (ex is IOException or JsonException)
        {
            _logger.LogError(ex, "报警规则读不了，先不按规则报警");
        }
        try
        {
            var path = PathOf(_options.CurrentValue.File);
            if (!File.Exists(path)) return;
            var saved = JsonSerializer.Deserialize<Saved>(File.ReadAllText(path), Json);
            if (saved == null) return;
            lock (_lock)
            {
                foreach (var a in saved.Active) _active[a.Key] = a;
                foreach (var h in saved.History) _history.AddLast(h);
            }
            _logger.LogInformation("读到上次的报警：{Active} 条没结束，{History} 条历史", saved.Active.Count, saved.History.Count);
        }
        catch (Exception ex) when (ex is IOException or JsonException)
        {
            _logger.LogError(ex, "报警记录读不了，从空的开始");
        }
    }

    private void Save()
    {
        Saved data;
        lock (_lock) data = new Saved(_active.Values.ToList(), _history.ToList());
        Write(PathOf(_options.CurrentValue.File), JsonSerializer.Serialize(data, Json));
    }

    private void WriteRules(List<AlarmRuleDto> rules) => Write(PathOf(_options.CurrentValue.RulesFile), JsonSerializer.Serialize(rules, Json));

    private void Write(string path, string text)
    {
        try
        {
            Directory.CreateDirectory(Path.GetDirectoryName(path)!);
            var tmp = path + ".tmp";
            File.WriteAllText(tmp, text);
            File.Move(tmp, path, overwrite: true);
        }
        catch (Exception ex) when (ex is IOException or UnauthorizedAccessException)
        {
            // 存不下不影响报警本身（还在内存里），只是重启后会丢
            _logger.LogError(ex, "保存报警记录到 {Path} 失败", path);
        }
    }
}
