using System.Globalization;
using System.Text.Json;
using MaxChemical.Contracts;
using MaxChemical.Runtime.Core.Alarms;
using MaxChemical.Runtime.Core.Audit;
using MaxChemical.Runtime.Core.Devices;
using MaxChemical.Runtime.Core.Flows;
using MaxChemical.Runtime.Core.Tags;
using Microsoft.Extensions.Hosting;
using Microsoft.Extensions.Logging;
using Microsoft.Extensions.Options;

namespace MaxChemical.Runtime.Core.Interlocks;

/// <summary>联锁的配置，appsettings.json 的 "Interlocks" 段。</summary>
public sealed class InterlockOptions
{
    public const string Section = "Interlocks";
    public string File { get; set; } = "State/interlocks.json";
    public string StateFile { get; set; } = "State/interlock-state.json";
    public int CheckIntervalMs { get; set; } = 500;
    /// <summary>旁路最长多久（分钟）。</summary>
    public double MaxBypassMinutes { get; set; } = 240;
}

/// <summary>
/// 联锁（画板 Helm-Interlock / InterlockEdit / IlBypass / IlReset）：每 0.5 s 查一遍每条联锁的原因（读数超限 / 设备断线），
/// 持续够了就触发：指定的设备进入安全状态、报严重报警、正在跑的流程暂停。条件恢复后自动解除，或者等人到现场签名复位。
/// 旁路：两个人签名，最长 4 h，到时间自动恢复；旁路期间照样报警，只是不动设备、不暂停流程。
/// 这是 Runtime 里的软件联锁，不是 PLC / 安全系统里的硬联锁：Runtime 停了它也就不管了。
/// 触发、解除、旁路到期这些自动发生的事以「系统」的名义写进审计；人做的（改、旁路、复位）由接口记。
/// </summary>
public sealed class InterlockService : BackgroundService
{
    private readonly TagStore _tags;
    private readonly IDeviceRegistry _devices;
    private readonly ISafeStateRunner _safeState;
    private readonly AlarmService _alarms;
    private readonly FlowRuntime _flows;
    private readonly AuditLog _audit;
    private readonly TimeProvider _time;
    private readonly IOptionsMonitor<InterlockOptions> _options;
    private readonly ILogger<InterlockService> _logger;
    private readonly object _gate = new();
    private Table _table = new();
    private Dictionary<int, State> _states = new();
    private bool _loaded;
    // 正在做动作的联锁（锁外在等设备），不重复做；做失败的过一会儿再试
    private readonly HashSet<int> _acting = new();
    private readonly Dictionary<int, DateTimeOffset> _retryAt = new();
    private bool _broken;
    private const string BrokenKey = "interlock:service";

    public InterlockService(TagStore tags, IDeviceRegistry devices, ISafeStateRunner safeState, AlarmService alarms, FlowRuntime flows, AuditLog audit,
        TimeProvider time, IOptionsMonitor<InterlockOptions> options, ILogger<InterlockService> logger)
    {
        _tags = tags;
        _devices = devices;
        _safeState = safeState;
        _alarms = alarms;
        _flows = flows;
        _audit = audit;
        _time = time;
        _options = options;
        _logger = logger;
    }

    public event EventHandler? Changed;

    private sealed class Table
    {
        public int Version { get; set; }
        // 下一条的号：删掉的号不再用（免得新的一条接上旧的报警和状态）
        public int Next { get; set; }
        public string? UpdatedBy { get; set; }
        public DateTimeOffset? UpdatedAt { get; set; }
        public List<InterlockRuleDto> Rules { get; set; } = new();
        public InterlockTestRunDto? LastTest { get; set; }
    }

    private sealed class State
    {
        public string Kind { get; set; } = "Armed";
        public DateTimeOffset? Since { get; set; }
        public DateTimeOffset? TrippedAt { get; set; }
        public DateTimeOffset? ClearedAt { get; set; }
        public double? TripValue { get; set; }
        public string? Done { get; set; }
        public List<SafeStateResultDto> Results { get; set; } = new();
        // 触发时的动作做了没有（旁路中触发的没做；旁路到期时还在触发就补做）
        public bool ActionsDone { get; set; }
        public InterlockBypassDto? Bypass { get; set; }
        public string? LastReset { get; set; }
    }

    // ================= 读 =================

    public InterlocksDto Get()
    {
        lock (_gate)
        {
            EnsureLoaded();
            var now = _time.GetLocalNow();
            return new InterlocksDto(_table.Rules.OrderBy(r => r.Number).ToList(),
                _table.Rules.OrderBy(r => r.Number).Select(r => ToDto(r, StateOf(r.Number), now)).ToList(),
                _table.Version, _table.UpdatedBy, _table.UpdatedAt, _table.LastTest);
        }
    }

    private InterlockStateDto ToDto(InterlockRuleDto r, State s, DateTimeOffset now)
    {
        var (_, value, text) = Evaluate(r);
        var kind = r.Enabled ? s.Kind : "Disabled";
        if (s.Kind == "AwaitReset" && r.Cause.Kind == "disconnected") text = Connected(r.Cause.DeviceId) ? "连上了" : text;
        if (s.Kind == "Tripped" && s.TrippedAt is { } t && r.Cause.Kind == "disconnected") text = $"还断着 · {Ago(now - t)}";
        return new InterlockStateDto(r.Number, kind, s.Since, s.TrippedAt, s.ClearedAt, s.TripValue, s.Done, s.Results, s.Bypass, value, text, s.LastReset);
    }

    // ================= 改（人做的，接口记审计） =================

    /// <param name="expectedVersion">打开编辑时联锁表的版本；别人在这期间改过就不让存（免得悄悄盖掉）。</param>
    public InterlockRuleDto Save(InterlockRuleDto rule, string by, int? expectedVersion = null)
    {
        var clean = Validate(rule);
        var returnAlarms = false;
        lock (_gate)
        {
            EnsureLoaded();
            if (expectedVersion is { } ev && ev != _table.Version)
                throw FlowRuntimeException.Conflict($"联锁表在你改的时候被{_table.UpdatedBy ?? "别人"}改过了（现在是 v{_table.Version}），刷新后再改");
            var now = _time.GetLocalNow();
            var old = clean.Number == 0 ? null : _table.Rules.FirstOrDefault(r => r.Number == clean.Number) ?? throw FlowRuntimeException.NotFound($"没有 {clean.Number} 号联锁");
            if (clean.Number == 0)
            {
                _table.Next = Math.Max(_table.Next, _table.Rules.Count == 0 ? 0 : _table.Rules.Max(r => r.Number)) + 1;
                clean = clean with { Number = _table.Next };
            }
            clean = clean with { UpdatedBy = by, UpdatedAt = now };
            _table.Rules.RemoveAll(r => r.Number == clean.Number);
            _table.Rules.Add(clean);
            _table.Version++;
            _table.UpdatedBy = by;
            _table.UpdatedAt = now;
            SaveTable();
            var s = StateOf(clean.Number);
            if (old != null)
            {
                // 原因或开关改了：在等持续时间的从头算
                if (s.Kind == "Counting" && (!clean.Enabled || old.Cause != clean.Cause || old.DelaySeconds != clean.DelaySeconds)) { s.Kind = "Armed"; s.Since = null; }
                // 停用：触发着的一起解除（不然停用着没人能复位、也删不掉）
                if (!clean.Enabled && s.Kind is "Tripped" or "AwaitReset")
                {
                    s.Kind = "Armed"; s.Since = null; s.ClearedAt = now; s.Bypass = null;
                    returnAlarms = true;
                    Audit("联锁停用，触发状态一起解除", clean, null);
                }
                // 改成自动解除：等复位的直接回到待命
                else if (clean.Reset == "auto" && s.Kind == "AwaitReset")
                {
                    s.Kind = "Armed"; s.Since = null;
                    returnAlarms = true;
                    Audit("联锁改成自动解除，条件已经恢复，回到待命", clean, null);
                }
            }
            SaveStates();
        }
        if (returnAlarms) ReturnAlarms(clean.Number);
        Changed?.Invoke(this, EventArgs.Empty);
        return clean;
    }

    private void ReturnAlarms(int number)
    {
        _alarms.ReturnSystem(AlarmKey(number));
        _alarms.ReturnSystem(AlarmKey(number) + ":act");
    }

    public InterlockRuleDto Delete(int number, string by)
    {
        InterlockRuleDto gone;
        lock (_gate)
        {
            EnsureLoaded();
            gone = _table.Rules.FirstOrDefault(r => r.Number == number) ?? throw FlowRuntimeException.NotFound($"没有 {number} 号联锁");
            var s = StateOf(number);
            if (s.Kind is "Tripped" or "AwaitReset") throw FlowRuntimeException.Conflict($"{number} 号联锁触发着，先复位再删");
            _table.Rules.Remove(gone);
            _table.Version++;
            _table.UpdatedBy = by;
            _table.UpdatedAt = _time.GetLocalNow();
            _table.Next = Math.Max(_table.Next, number);
            _states.Remove(number);
            _retryAt.Remove(number);
            SaveTable();
            SaveStates();
        }
        ReturnAlarms(number);
        Changed?.Invoke(this, EventArgs.Empty);
        return gone;
    }

    public InterlockBypassDto Bypass(int number, string reason, double minutes, string by, string approvedBy)
    {
        reason = reason?.Trim() ?? "";
        if (reason.Length == 0) throw FlowRuntimeException.BadRequest("写一下为什么要旁路");
        var max = _options.CurrentValue.MaxBypassMinutes;
        if (!(minutes >= 1 && minutes <= max)) throw FlowRuntimeException.BadRequest($"旁路最短 1 min、最长 {max / 60:0.#} h");
        InterlockBypassDto b;
        lock (_gate)
        {
            EnsureLoaded();
            var r = Rule(number);
            if (!r.Enabled) throw FlowRuntimeException.Conflict($"{number} 号联锁停用着，不用旁路");
            var s = StateOf(number);
            var now = _time.GetLocalNow();
            b = new InterlockBypassDto(now, now.AddMinutes(minutes), reason.Length > 500 ? reason[..500] : reason, by, approvedBy);
            s.Bypass = b;
            SaveStates();
        }
        Changed?.Invoke(this, EventArgs.Empty);
        return b;
    }

    /// <summary>提前结束旁路（恢复联锁）。还在触发的，马上补做动作。</summary>
    /// <remarks>补做的动作不跟着请求走（浏览器关了也要做完），也不会和每 0.5 s 那一遍重复做。</remarks>
    public async Task EndBypassAsync(int number)
    {
        lock (_gate)
        {
            EnsureLoaded();
            Rule(number);
            var s = StateOf(number);
            if (s.Bypass == null) throw FlowRuntimeException.Conflict($"{number} 号联锁没在旁路");
            s.Bypass = null;
            SaveStates();
        }
        Changed?.Invoke(this, EventArgs.Empty);
        await TickAsync(CancellationToken.None).ConfigureAwait(false);
    }

    /// <summary>现场复位：条件已经恢复（断线类的设备要连上），回到待命。</summary>
    public void Reset(int number, IReadOnlyList<string> checkedItems, string? note, string by, string where)
    {
        lock (_gate)
        {
            EnsureLoaded();
            var r = Rule(number);
            var s = StateOf(number);
            if (s.Kind == "Tripped") throw FlowRuntimeException.Conflict(r.Cause.Kind == "disconnected" ? $"{DeviceName(r.Cause.DeviceId)}还没连上，不能复位" : "条件还没恢复，不能复位");
            if (s.Kind != "AwaitReset") throw FlowRuntimeException.Conflict($"{number} 号联锁不用复位（现在是{StateText(s.Kind)}）");
            var (met, _, text) = Evaluate(r);
            if (met == true) throw FlowRuntimeException.Conflict("条件又成立了，不能复位");
            if (met == null) throw FlowRuntimeException.Conflict($"{text}，确认不了条件已经恢复，不能复位");
            var now = _time.GetLocalNow();
            s.Kind = "Armed";
            s.Since = null;
            s.LastReset = $"{by} · {where} · {now:MM-dd HH:mm} 复位" + (checkedItems.Count > 0 ? $" · 查了 {checkedItems.Count} 项" : "") + (string.IsNullOrWhiteSpace(note) ? "" : $" · {note.Trim()}");
            SaveStates();
        }
        ReturnAlarms(number);
        Changed?.Invoke(this, EventArgs.Empty);
    }

    /// <summary>有触发着、要暂停流程、没旁路的联锁时，不让流程接着跑；返回原因。</summary>
    /// <param name="runId">要接着跑的那次运行：只看会暂停它的联锁（几个实验同时跑时，别的实验的联锁不拦它）。null 看全部。</param>
    public string? BlocksResume(string? runId = null)
    {
        var active = _flows.Active();
        var target = runId == null ? null : active.FirstOrDefault(x => x.RunId == runId) ?? (_flows.GetRun(runId) is { } one ? one : null);
        lock (_gate)
        {
            EnsureLoaded();
            var r = _table.Rules.OrderBy(x => x.Number).FirstOrDefault(x => x.Enabled && x.PauseFlow && StateOf(x.Number) is { Kind: "Tripped", Bypass: null }
                && (target == null || Holds(x, target)));
            return r == null ? null : $"{r.Number} 号联锁（{r.Name}）还触发着，条件恢复以后才能接着跑";
        }
    }

    /// <summary>这条联锁拦着这次运行接着跑吗：它用到联锁里的设备，或者就是被这条联锁暂停的。</summary>
    private static bool Holds(InterlockRuleDto r, FlowRunDto run)
    {
        if (run.Pause?.Reason is { } why && why.StartsWith($"{r.Number} 号联锁触发", StringComparison.Ordinal)) return true;
        var devices = new HashSet<string>(r.SafeDevices, StringComparer.Ordinal);
        if (!string.IsNullOrEmpty(r.Cause?.DeviceId)) devices.Add(r.Cause.DeviceId);
        return UsesAny(run, devices);
    }

    // 实验用到的设备：现在占着的，加上流程里按步骤借的（两步之间、在等的时候也算用着机械手）
    private static bool UsesAny(FlowRunDto run, HashSet<string> devices)
        => run.DeviceIds?.Any(devices.Contains) == true || run.TurnDeviceIds?.Any(devices.Contains) == true;

    /// <summary>
    /// 联锁触发时要暂停哪几个实验：用到联锁里的设备（原因那台、要进安全状态的）的那几个；
    /// 都没用到（比如整间实验室的气体报警）就全部暂停——宁可多停。
    /// </summary>
    internal static IReadOnlyList<FlowRunDto> AffectedRuns(InterlockRuleDto r, IReadOnlyList<FlowRunDto> active)
    {
        var devices = new HashSet<string>(r.SafeDevices, StringComparer.Ordinal);
        if (!string.IsNullOrEmpty(r.Cause?.DeviceId)) devices.Add(r.Cause.DeviceId);
        var hit = active.Where(x => UsesAny(x, devices)).ToList();
        return hit.Count > 0 ? hit : active;
    }

    /// <summary>试一下：不会真的发给设备。</summary>
    public TestInterlockResultDto Test(InterlockRuleDto rule, double? value, bool disconnected)
    {
        // 只看原因：名字、动作还没填也能试
        var c = rule.Cause ?? throw FlowRuntimeException.BadRequest("选一个原因");
        if (c.Kind is not ("above" or "below" or "disconnected")) throw FlowRuntimeException.BadRequest("原因只能是超上限、低于下限或设备断线");
        if (string.IsNullOrWhiteSpace(c.DeviceId)) throw FlowRuntimeException.BadRequest("选哪台设备");
        if (c.Kind != "disconnected")
        {
            if (string.IsNullOrWhiteSpace(c.Tag)) throw FlowRuntimeException.BadRequest("选一个读数");
            if (c.Limit is not { } lim || !double.IsFinite(lim)) throw FlowRuntimeException.BadRequest("限值要是数字");
            if (value is not { } tv || !double.IsFinite(tv)) throw FlowRuntimeException.BadRequest("填一个读数");
        }
        var r = rule with { SafeDevices = rule.SafeDevices ?? Array.Empty<string>() };
        var met = r.Cause.Kind switch
        {
            "disconnected" => disconnected,
            "above" => value is { } v && v > r.Cause.Limit,
            "below" => value is { } v2 && v2 < r.Cause.Limit,
            _ => false,
        };
        var assume = r.Cause.Kind == "disconnected" ? (disconnected ? $"假设{DeviceName(r.Cause.DeviceId)}断了" : $"假设{DeviceName(r.Cause.DeviceId)}连着")
            : $"假设{TagName(r.Cause.Tag!)} = {Num(value)}";
        if (!met) return new TestInterlockResultDto(false, $"{assume}：条件不成立，不会触发。");
        var after = r.DelaySeconds > 0 ? $"{r.DelaySeconds:0.#} s 后" : "马上";
        var acts = ActionsText(r);
        return new TestInterlockResultDto(true, $"{assume}：{after}触发" + (acts.Length > 0 ? $"，{acts}。" : "（还没选触发后做什么）。"));
    }

    /// <summary>
    /// 全部测试：每一条启用的联锁，假设条件成立、不成立各算一遍（成立要触发、不成立不能触发），
    /// 再查原因的设备和读数、触发时要进安全状态的设备还在不在，有没有选触发后做什么。不会真的发给设备。结果记在联锁表文件里。
    /// </summary>
    public InterlockTestRunDto TestAll(string by)
    {
        lock (_gate)
        {
            EnsureLoaded();
            if (_table.Rules.Count == 0) throw FlowRuntimeException.Conflict("还没有联锁，没什么可测的");
            var items = new List<InterlockTestItemDto>();
            foreach (var r in _table.Rules.OrderBy(x => x.Number))
            {
                if (!r.Enabled) { items.Add(new InterlockTestItemDto(r.Number, r.Name, "skip", "停用着，没测")); continue; }
                var bad = new List<string>();
                var c = r.Cause;
                if (_devices.Get(c.DeviceId) == null) bad.Add($"原因的设备「{c.DeviceId}」不在了");
                try
                {
                    if (c.Kind == "disconnected")
                    {
                        if (!Test(r, null, true).WouldTrip) bad.Add("假设断线，却不触发");
                        if (Test(r, null, false).WouldTrip) bad.Add("假设连着，却触发了");
                    }
                    else
                    {
                        if (c.Tag == null || _tags.Get(c.Tag) == null) bad.Add($"读数「{c.Tag}」现在没有（设备没连上，或者驱动里没有这个读数了）");
                        var lim = c.Limit ?? 0;
                        var step = Math.Max(Math.Abs(lim) * 0.01, 0.001);
                        var over = c.Kind == "above" ? lim + step : lim - step;
                        var inside = c.Kind == "above" ? lim - step : lim + step;
                        if (!Test(r, over, false).WouldTrip) bad.Add($"假设读数 {Num(over)}（过了限值 {Num(lim)}），却不触发");
                        if (Test(r, inside, false).WouldTrip) bad.Add($"假设读数 {Num(inside)}（没过限值 {Num(lim)}），却触发了");
                    }
                }
                catch (FlowRuntimeException ex) { bad.Add(ex.Message); }
                foreach (var d in r.SafeDevices.Where(d => _devices.Get(d) == null)) bad.Add($"要进安全状态的设备「{d}」不在了");
                if (r.SafeDevices.Count == 0 && !r.Alarm && !r.PauseFlow) bad.Add("没选触发后做什么");
                var acts = ActionsText(r);
                items.Add(bad.Count > 0
                    ? new InterlockTestItemDto(r.Number, r.Name, "fail", string.Join("；", bad))
                    : new InterlockTestItemDto(r.Number, r.Name, "pass", $"{CauseText(r)}：成立会触发、不成立不触发；{(acts.Length > 0 ? acts : "只记录")}；设备和读数都在"));
            }
            var run = new InterlockTestRunDto(_time.GetLocalNow(), by, _table.Version, items.Count(i => i.Result == "pass"), items.Count(i => i.Result == "fail"),
                items.Count(i => i.Result == "skip"), items);
            _table.LastTest = run;
            SaveTable();
            _logger.LogInformation("联锁全部测试：{Passed} 条通过，{Failed} 条没通过，{Skipped} 条没测 by {By}", run.Passed, run.Failed, run.Skipped, by);
            return run;
        }
    }

    // ================= 每 0.5 s =================

    protected override async Task ExecuteAsync(CancellationToken stoppingToken)
    {
        while (!stoppingToken.IsCancellationRequested)
        {
            try
            {
                await TickAsync(stoppingToken).ConfigureAwait(false);
                if (_broken) { _broken = false; _alarms.ReturnSystem(BrokenKey); }
            }
            catch (OperationCanceledException) when (stoppingToken.IsCancellationRequested)
            {
                break;
            }
            catch (Exception ex)
            {
                _logger.LogError(ex, "检查联锁时出错");
                if (!_broken)
                {
                    _broken = true;
                    _alarms.RaiseSystem(BrokenKey, AlarmPriority.Critical, "联锁没在查", ex.Message, "联锁表或状态读写出错，所有联锁都不会触发；看 Runtime 日志");
                }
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

    /// <summary>查一遍（测试里直接调）。</summary>
    internal async Task TickAsync(CancellationToken ct)
    {
        var toAct = new List<(InterlockRuleDto Rule, DateTimeOffset? TrippedAt)>();
        var changed = false;
        var returned = new List<int>();
        lock (_gate)
        {
            EnsureLoaded();
            var now = _time.GetLocalNow();
            foreach (var r in _table.Rules)
            {
                var s = StateOf(r.Number);
                // 旁路到时间：自动恢复（还在触发、动作没做的，下面补做）
                if (s.Bypass is { } b && b.Until <= now)
                {
                    s.Bypass = null;
                    changed = true;
                    Audit("联锁旁路到时间，自动恢复", r, $"原来旁路到 {b.Until:HH:mm} · {b.By} 申请、{b.ApprovedBy} 批准");
                }
                if (!r.Enabled)
                {
                    if (s.Kind == "Counting") { s.Kind = "Armed"; s.Since = null; changed = true; }
                    continue;
                }
                // met：true 成立、false 不成立、null 读不到（断了、旧了、不是数）——读不到时不触发，也不当成恢复
                var (met, value, _) = Evaluate(r);
                switch (s.Kind)
                {
                    case "Armed" when met == true:
                        s.Kind = "Counting";
                        s.Since = now;
                        changed = true;
                        if (r.DelaySeconds <= 0) goto case "Counting";
                        break;
                    case "Counting":
                        if (met != true) { s.Kind = "Armed"; s.Since = null; changed = true; }
                        else if ((now - s.Since!.Value).TotalSeconds >= r.DelaySeconds)
                        {
                            Trip(r, s, value, now);
                            changed = true;
                        }
                        break;
                    case "Tripped" when met == false:
                        s.ClearedAt = now;
                        if (r.Reset == "auto")
                        {
                            s.Kind = "Armed";
                            s.Since = null;
                            returned.Add(r.Number);
                            Audit("联锁条件恢复，自动解除", r, null);
                        }
                        else
                        {
                            s.Kind = "AwaitReset";
                            Audit("联锁条件恢复，等人到现场复位", r, null);
                        }
                        changed = true;
                        break;
                    case "AwaitReset" when met == true:
                        // 等复位时条件又成立了：再触发一次
                        Trip(r, s, value, now);
                        changed = true;
                        break;
                }
                // 触发着、没旁路、动作还没做（刚触发、旁路刚结束、上次做到一半出错或 Runtime 重启了）：做
                if (s.Kind == "Tripped" && s.Bypass == null && !s.ActionsDone && !_acting.Contains(r.Number)
                    && !(_retryAt.TryGetValue(r.Number, out var at) && now < at))
                {
                    _acting.Add(r.Number);
                    toAct.Add((r, s.TrippedAt));
                }
            }
            if (changed)
            {
                // 存不下也要接着做动作（写盘出错只记日志，下次变化再存）
                try { SaveStates(); }
                catch (Exception ex) when (ex is IOException or UnauthorizedAccessException) { }
            }
        }
        foreach (var n in returned) ReturnAlarms(n);
        if (changed) Changed?.Invoke(this, EventArgs.Empty);
        foreach (var (r, trippedAt) in toAct)
        {
            try
            {
                await ActAsync(r, trippedAt, ct).ConfigureAwait(false);
            }
            catch (OperationCanceledException) when (ct.IsCancellationRequested)
            {
                lock (_gate) _acting.Remove(r.Number);
                throw;
            }
            catch (Exception ex)
            {
                _logger.LogError(ex, "{Number} 号联锁的动作做到一半出错，10 s 后再做", r.Number);
                lock (_gate) _retryAt[r.Number] = _time.GetLocalNow().AddSeconds(10);
                _alarms.RaiseSystem(AlarmKey(r.Number) + ":act", AlarmPriority.Critical, $"{r.Number} 号联锁的动作没做完", CauseText(r), $"{ex.Message} · 10 s 后再做");
            }
            finally
            {
                lock (_gate) _acting.Remove(r.Number);
            }
            Changed?.Invoke(this, EventArgs.Empty);
        }
    }

    private void Trip(InterlockRuleDto r, State s, double? value, DateTimeOffset now)
    {
        s.Kind = "Tripped";
        s.TrippedAt = now;
        s.ClearedAt = null;
        s.TripValue = value;
        s.ActionsDone = false;
        s.Results = new();
        s.Done = s.Bypass != null ? "旁路中：只报警，没动设备、没暂停流程" : null;
        _retryAt.Remove(r.Number);
        _logger.LogWarning("{Number} 号联锁触发：{Name}（{Value}）", r.Number, r.Name, value);
        // 报警：旁路中也照样报
        if (r.Alarm || s.Bypass != null)
            _alarms.RaiseSystem(AlarmKey(r.Number), AlarmPriority.Critical, $"{r.Number} 号联锁触发：{r.Name}", CauseText(r),
                s.Bypass != null ? $"旁路中（到 {s.Bypass.Until:HH:mm}），没动设备" : ActionsText(r));
        Audit("联锁触发", r, (value is { } v ? $"读数 {Num(v)} · " : "") + (s.Bypass != null ? s.Done : ActionsText(r)));
    }

    /// <summary>
    /// 触发时的动作：先暂停流程（免得流程马上又把设备打开），再让设备进安全状态。在锁外做（要等设备）。
    /// 做完只记到同一次触发上（期间复位、删掉、又触发了的不记）。
    /// </summary>
    private async Task ActAsync(InterlockRuleDto r, DateTimeOffset? trippedAt, CancellationToken ct)
    {
        // 暂停用到这些设备的实验（几个实验同时跑时，别的照常）
        var pausedRuns = new List<string>();
        var pauseErrors = new List<(string Flow, string Error)>();
        var untouched = new List<string>();
        var runningNow = false;
        if (r.PauseFlow)
        {
            var active = _flows.Active().Where(x => x.State is not FlowRunState.Recovering).ToList();
            var affected = AffectedRuns(r, active);
            untouched.AddRange(active.Where(x => affected.All(a => a.RunId != x.RunId)).Select(x => x.FlowName));
            foreach (var run in affected)
            {
                switch (run.State)
                {
                    case FlowRunState.Pausing or FlowRunState.Paused:
                        pausedRuns.Add(run.FlowName);
                        runningNow = true;
                        break;
                    case FlowRunState.Running or FlowRunState.Starting or FlowRunState.Resuming:
                        runningNow = true;
                        try
                        {
                            await _flows.PauseAsync(run.RunId, new PauseRequest(KeepDevices: false, Reason: $"{r.Number} 号联锁触发：{r.Name}"), "联锁", "Runtime").ConfigureAwait(false);
                            pausedRuns.Add(run.FlowName);
                        }
                        catch (FlowRuntimeException ex)
                        {
                            pauseErrors.Add((run.FlowName, ex.Message));
                        }
                        break;
                }
            }
        }
        var paused = pausedRuns.Count > 0 && pauseErrors.Count == 0;
        var several = pausedRuns.Count + pauseErrors.Count + untouched.Count > 1;
        var results = r.SafeDevices.Count > 0
            ? await _safeState.EnterSafeStateAsync(SafeStateRequestReason.Interlock, r.SafeDevices, ct).ConfigureAwait(false)
            : Array.Empty<SafeStateResultDto>();
        var parts = new List<string>();
        foreach (var x in results)
            parts.Add(x.Succeeded ? $"{DeviceName(x.DeviceId)}进入安全状态" : $"{DeviceName(x.DeviceId)}没能进入安全状态（{x.Error}）");
        if (r.Alarm) parts.Add("报警");
        if (r.PauseFlow)
        {
            if (!several) parts.Add(paused ? "流程暂停" : pauseErrors.Count > 0 ? $"流程没暂停（{pauseErrors[0].Error}）" : runningNow ? "流程没暂停" : "当时没有在跑的流程");
            else
            {
                if (pausedRuns.Count > 0) parts.Add($"暂停了{string.Join("、", pausedRuns.Select(n => $"「{n}」"))}");
                parts.AddRange(pauseErrors.Select(e => $"「{e.Flow}」没暂停（{e.Error}）"));
                if (untouched.Count > 0) parts.Add($"{string.Join("、", untouched.Select(n => $"「{n}」"))}没用到这些设备，照常跑");
            }
        }
        lock (_gate)
        {
            if (!_states.TryGetValue(r.Number, out var s) || s.TrippedAt != trippedAt || _table.Rules.All(x => x.Number != r.Number)) return;
            s.ActionsDone = true;
            s.Results = results.ToList();
            s.Done = string.Join(" · ", parts);
            _retryAt.Remove(r.Number);
            try { SaveStates(); }
            catch (Exception ex) when (ex is IOException or UnauthorizedAccessException) { }
        }
        if (results.Any(x => !x.Succeeded))
            _alarms.RaiseSystem(AlarmKey(r.Number) + ":act", AlarmPriority.Critical, $"{r.Number} 号联锁有设备没能进入安全状态", CauseText(r), string.Join(" · ", parts));
        else
            _alarms.ReturnSystem(AlarmKey(r.Number) + ":act");
        Audit("联锁动作", r, string.Join(" · ", parts));
    }

    // ================= 判断 =================

    /// <summary>
    /// 条件成立吗（null = 读不到：断了、旧了、不是数，既不触发也不算恢复）、现在的读数、一句话。
    /// 断线类只认掉线（重连中 / 通讯故障）：开机时的「正在连接」、人手动断开不算。
    /// </summary>
    private (bool? Met, double? Value, string Now) Evaluate(InterlockRuleDto r)
    {
        var c = r.Cause;
        if (c.Kind == "disconnected")
        {
            var d = _devices.Get(c.DeviceId);
            if (d == null) return (null, null, "这台设备没部署");
            return d.State switch
            {
                DeviceRuntimeState.Reconnecting or DeviceRuntimeState.Faulted => (true, null, "断着"),
                DeviceRuntimeState.Connected => (false, null, "连着"),
                DeviceRuntimeState.Connecting => (null, null, "正在连"),
                _ => (null, null, "手动断开了"),
            };
        }
        var tag = c.Tag == null ? null : _tags.Get(c.Tag);
        if (tag == null) return (null, null, "读数看不到");
        if (tag.Quality is not (TagQuality.Good or TagQuality.Simulated)) return (null, null, tag.Quality == TagQuality.Stale ? "读数旧了" : "读数看不到");
        if (tag.Value is null) return (null, null, "读数看不到");
        double v;
        try { v = Convert.ToDouble(tag.Value, CultureInfo.InvariantCulture); }
        catch (Exception ex) when (ex is FormatException or InvalidCastException or OverflowException) { return (null, null, "读数不是数"); }
        if (!double.IsFinite(v)) return (null, null, "读数不是数");
        var hit = c.Kind == "above" ? v > c.Limit : v < c.Limit;
        return (hit, v, $"{TagName(c.Tag!)} {Num(v)}{(string.IsNullOrEmpty(tag.Unit) ? "" : " " + tag.Unit)}");
    }

    private bool Connected(string deviceId) => _devices.Get(deviceId)?.State == DeviceRuntimeState.Connected;

    private InterlockRuleDto Validate(InterlockRuleDto r)
    {
        var name = r.Name?.Trim() ?? "";
        if (name.Length == 0) throw FlowRuntimeException.BadRequest("给这条联锁起个名字");
        if (name.Length > 40) throw FlowRuntimeException.BadRequest("名字太长了（最多 40 字）");
        var c = r.Cause ?? throw FlowRuntimeException.BadRequest("选一个原因");
        if (string.IsNullOrWhiteSpace(c.DeviceId)) throw FlowRuntimeException.BadRequest("选哪台设备");
        if (c.Kind is "above" or "below")
        {
            if (string.IsNullOrWhiteSpace(c.Tag) || !c.Tag.StartsWith(c.DeviceId + ".", StringComparison.Ordinal)) throw FlowRuntimeException.BadRequest("选这台设备的一个读数");
            if (c.Limit is not { } l || !double.IsFinite(l)) throw FlowRuntimeException.BadRequest("限值要是数字");
        }
        else if (c.Kind != "disconnected") throw FlowRuntimeException.BadRequest("原因只能是超上限、低于下限或设备断线");
        if (!(r.DelaySeconds >= 0 && r.DelaySeconds <= 3600)) throw FlowRuntimeException.BadRequest("持续时间在 0–3600 s");
        var devices = (r.SafeDevices ?? Array.Empty<string>()).Where(x => !string.IsNullOrWhiteSpace(x)).Distinct().ToList();
        if (devices.Count == 0 && !r.Alarm && !r.PauseFlow) throw FlowRuntimeException.BadRequest("至少要做一件事：让设备进安全状态、报警或暂停流程");
        if (r.Reset is not ("auto" or "field")) throw FlowRuntimeException.BadRequest("解除方式只能是自动或现场复位");
        return r with { Name = name, Cause = c with { Tag = c.Kind == "disconnected" ? null : c.Tag, Limit = c.Kind == "disconnected" ? null : c.Limit }, SafeDevices = devices };
    }

    // ================= 文字 =================

    public string CauseText(InterlockRuleDto r) => r.Cause.Kind switch
    {
        "disconnected" => $"{DeviceName(r.Cause.DeviceId)}通讯中断" + (r.DelaySeconds > 0 ? $"，持续 {r.DelaySeconds:0.#} s" : ""),
        _ => $"{TagName(r.Cause.Tag!)} {(r.Cause.Kind == "above" ? ">" : "<")} {Num(r.Cause.Limit)}" + (r.DelaySeconds > 0 ? $"，持续 {r.DelaySeconds:0.#} s" : ""),
    };

    public string ActionsText(InterlockRuleDto r)
    {
        var parts = r.SafeDevices.Select(d => $"{DeviceName(d)}进入安全状态").ToList();
        if (r.Alarm) parts.Add("报严重报警");
        if (r.PauseFlow) parts.Add("正在跑的流程暂停");
        return string.Join("、", parts);
    }

    private static string StateText(string k) => k switch { "Armed" => "待命", "Counting" => "条件成立、在等持续时间", "Tripped" => "已触发", "AwaitReset" => "等复位", _ => k };

    private string DeviceName(string id) => _devices.Get(id)?.Name ?? id;

    private string TagName(string tag)
    {
        var t = _tags.Get(tag);
        var dot = tag.IndexOf('.');
        var dev = dot > 0 ? DeviceName(tag[..dot]) : "";
        return $"{dev} {(t?.DisplayName is { Length: > 0 } dn ? dn : dot > 0 ? tag[(dot + 1)..] : tag)}".Trim();
    }

    private static string Num(double? v) => v is { } d ? d.ToString("0.###", CultureInfo.InvariantCulture) : "—";

    private static string Ago(TimeSpan t) => t.TotalSeconds < 60 ? $"{(int)t.TotalSeconds} s" : t.TotalMinutes < 60 ? $"{(int)t.TotalMinutes} min {t.Seconds} s" : $"{(int)t.TotalHours} h {t.Minutes} min";

    public static string AlarmKey(int n) => $"interlock:{n}";

    private void Audit(string action, InterlockRuleDto r, string? change) =>
        _audit.Write(new AuditWrite(AuditLog.SystemUser, AuditLog.System, null, action, $"{r.Number} 号联锁 · {r.Name}", null, change));

    // ================= 文件 =================

    private InterlockRuleDto Rule(int n) => _table.Rules.FirstOrDefault(r => r.Number == n) ?? throw FlowRuntimeException.NotFound($"没有 {n} 号联锁");

    private State StateOf(int n)
    {
        if (!_states.TryGetValue(n, out var s)) _states[n] = s = new State();
        return s;
    }

    private static readonly JsonSerializerOptions Json = new(JsonSerializerDefaults.Web) { WriteIndented = true, Encoder = System.Text.Encodings.Web.JavaScriptEncoder.UnsafeRelaxedJsonEscaping };

    private static string PathOf(string f) => Path.IsPathRooted(f) ? f : Path.Combine(AppContext.BaseDirectory, f);

    private void EnsureLoaded()
    {
        if (_loaded) return;
        var o = _options.CurrentValue;
        var tablePath = PathOf(o.File);
        if (System.IO.File.Exists(tablePath))
        {
            // 联锁表坏了不能当成「没有联锁」：抛出去（每次查都报错，日志里看得到），不悄悄放行
            _table = JsonSerializer.Deserialize<Table>(System.IO.File.ReadAllText(tablePath), Json) ?? new Table();
        }
        var statePath = PathOf(o.StateFile);
        if (System.IO.File.Exists(statePath))
        {
            try
            {
                _states = JsonSerializer.Deserialize<Dictionary<int, State>>(System.IO.File.ReadAllText(statePath), Json) ?? new();
            }
            catch (JsonException ex)
            {
                _logger.LogError(ex, "联锁状态文件读不了，按全部待命开始（条件还在的会马上重新触发）");
                _states = new();
            }
        }
        // 重启前在等持续时间的，从头算
        foreach (var s in _states.Values.Where(s => s.Kind == "Counting")) { s.Kind = "Armed"; s.Since = null; }
        _loaded = true;
    }

    private void SaveTable() => Write(PathOf(_options.CurrentValue.File), JsonSerializer.Serialize(_table, Json));

    private void SaveStates() => Write(PathOf(_options.CurrentValue.StateFile), JsonSerializer.Serialize(_states, Json));

    private void Write(string path, string text)
    {
        try
        {
            Directory.CreateDirectory(Path.GetDirectoryName(path)!);
            var tmp = path + ".tmp";
            System.IO.File.WriteAllText(tmp, text);
            System.IO.File.Move(tmp, path, overwrite: true);
        }
        catch (Exception ex) when (ex is IOException or UnauthorizedAccessException)
        {
            _logger.LogError(ex, "写 {Path} 失败", path);
            throw;
        }
    }
}
