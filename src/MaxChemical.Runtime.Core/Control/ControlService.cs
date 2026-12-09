using MaxChemical.Contracts;
using MaxChemical.Runtime.Core.Flows;
using Microsoft.Extensions.Hosting;
using Microsoft.Extensions.Logging;
using Microsoft.Extensions.Options;

namespace MaxChemical.Runtime.Core.Control;

/// <summary>appsettings 的 "Control" 节。</summary>
public sealed class ControlOptions
{
    public const string Section = "Control";

    /// <summary>允许远程终端申请控制（架构 4.5：默认不允许，远程只能看）。远程访问还要把 Urls 改成监听局域网地址，并且只走内网 / VPN。</summary>
    public bool AllowRemote { get; set; }

    /// <summary>现场多少秒没回应，申请就算没同意。</summary>
    public double AnswerTimeoutSeconds { get; set; } = 60;

    /// <summary>远程在控制时断线多少秒，控制交回现场（给网络抖一下留点余地）。</summary>
    public double LostAfterSeconds { get; set; } = 20;

    /// <summary>一次申请最长多少分钟。</summary>
    public double MaxMinutes { get; set; } = 240;
}

/// <summary>请求者是谁：终端号（浏览器自己生成、存在本地）、是不是现场（Runtime 本机上的连接）、IP、登录名。</summary>
public sealed record Caller(string TerminalId, bool IsField, string Ip, string? User);

/// <summary>写操作要的权限：None = 不用控制权（急停、校验）；Edit = 只有现场能做（改项目、改规则）；
/// Operate = 有控制权才能做；Scoped = 有控制权、远程还得申请了这一项。</summary>
public enum WriteKind { None, Edit, Operate, Scoped }

/// <summary>
/// 控制权（架构 4.5）。现场工作站默认在控制；远程终端申请 → 现场同意 → 远程在控制（只能做申请过的事）；
/// 现场随时收回；远程交回、到时间、断线超过 LostAfterSeconds、申请时选了「到流程结束」而流程结束了，都交回现场。
/// 每次易手都记日志（审计）。急停永远不用控制权。
/// </summary>
public sealed class ControlService : BackgroundService
{
    private readonly object _lock = new();
    private readonly TimeProvider _time;
    private readonly IOptionsMonitor<ControlOptions> _options;
    private readonly FlowRuntime _flows;
    private readonly ILogger<ControlService> _logger;
    private readonly Dictionary<string, (string TerminalId, bool IsField)> _connections = new(StringComparer.Ordinal);
    private RemoteControlDto? _remote;
    private DateTimeOffset? _remoteGoneAt;
    private ControlRequestDto? _request;
    private ControlChangeDto? _last;
    private string? _fieldUser;

    public ControlService(TimeProvider time, IOptionsMonitor<ControlOptions> options, FlowRuntime flows, ILogger<ControlService> logger)
    {
        _time = time;
        _options = options;
        _flows = flows;
        _logger = logger;
    }

    public event EventHandler<ControlStateDto>? Changed;

    public ControlStateDto State()
    {
        lock (_lock) return Snapshot();
    }

    private ControlStateDto Snapshot()
        => new(_remote == null ? "Field" : "Remote", _remote, _request, _last, _options.CurrentValue.AllowRemote, _fieldUser);

    public ControlMeDto Me(Caller c)
    {
        lock (_lock)
        {
            if (_remote == null)
                return c.IsField
                    ? new ControlMeDto(c.TerminalId, true, true, Enum.GetValues<ControlScope>(), null)
                    : new ControlMeDto(c.TerminalId, false, false, Array.Empty<ControlScope>(), "远程只能看；要操作先申请控制");
            if (_remote.TerminalId == c.TerminalId)
                return new ControlMeDto(c.TerminalId, c.IsField, true, _remote.Scopes, null);
            return new ControlMeDto(c.TerminalId, c.IsField, false, Array.Empty<ControlScope>(),
                c.IsField ? $"控制在远程（{_remote.User ?? _remote.Ip}）：这台工作站现在只能看，可以随时收回" : $"控制在 {_remote.User ?? _remote.Ip}（远程）");
        }
    }

    /// <summary>这个请求能不能做。能做返回 null，不能做返回给人看的原因。</summary>
    public string? Check(Caller c, WriteKind kind, ControlScope? scope)
    {
        if (kind == WriteKind.None) return null;
        lock (_lock)
        {
            if (kind == WriteKind.Edit)
                return c.IsField ? null : "远程不能改项目和规则，只能看";
            if (_remote == null)
                return c.IsField ? null : "远程只能看；要操作先申请控制，等现场同意";
            if (_remote.TerminalId != c.TerminalId)
                return c.IsField ? $"控制在远程（{_remote.User ?? _remote.Ip}）：要操作先收回控制" : $"控制在 {_remote.User ?? _remote.Ip}（远程）";
            if (kind == WriteKind.Scoped && scope is { } s && !_remote.Scopes.Contains(s))
                return $"申请控制时没有选「{ScopeName(s)}」，这件事要现场来做";
            if (kind == WriteKind.Operate && !c.IsField)
                return "远程只能做申请过的事（暂停 / 接着跑、回复等待、停止），这件事要现场来做";
            return null;
        }
    }

    public static string ScopeName(ControlScope s) => s switch
    {
        ControlScope.PauseResume => "暂停、接着跑",
        ControlScope.Respond => "回复等待和确认",
        ControlScope.Stop => "停止整个流程",
        _ => s.ToString(),
    };

    // ---- 终端在不在 ----

    public void Connected(string connectionId, Caller c)
    {
        bool changed;
        lock (_lock)
        {
            _connections[connectionId] = (c.TerminalId, c.IsField);
            if (c.IsField && !string.IsNullOrWhiteSpace(c.User)) _fieldUser = c.User;
            changed = _remote?.TerminalId == c.TerminalId && !_remote.Connected;
            if (changed) { _remote = _remote! with { Connected = true }; _remoteGoneAt = null; }
        }
        if (changed) Raise();
    }

    public void Disconnected(string connectionId)
    {
        bool changed = false;
        lock (_lock)
        {
            if (!_connections.Remove(connectionId, out var who)) return;
            if (_remote?.TerminalId == who.TerminalId && !_connections.Values.Any(v => v.TerminalId == who.TerminalId))
            {
                _remote = _remote with { Connected = false };
                _remoteGoneAt = _time.GetLocalNow();
                changed = true;
            }
        }
        if (changed)
        {
            _logger.LogWarning("在控制的远程终端 {Terminal} 断线了，{Seconds} 秒内没回来就把控制交回现场", _remote?.TerminalId, _options.CurrentValue.LostAfterSeconds);
            Raise();
        }
    }

    // ---- 申请、同意、收回 ----

    public ControlRequestDto Ask(Caller c, ControlAskRequest r)
    {
        var o = _options.CurrentValue;
        if (c.IsField) throw FlowRuntimeException.BadRequest("现场工作站本来就能操作，不用申请");
        if (!o.AllowRemote) throw FlowRuntimeException.Conflict("这台 Runtime 没有开放远程控制，远程只能看（要开放请改 Runtime 配置 Control:AllowRemote）");
        if (r.Scopes == null || r.Scopes.Count == 0) throw FlowRuntimeException.BadRequest("选一下想做什么");
        if (string.IsNullOrWhiteSpace(r.Reason)) throw FlowRuntimeException.BadRequest("写一下为什么，现场要看");
        if (!r.UntilRunEnds && (r.Minutes is not > 0 || r.Minutes > o.MaxMinutes))
            throw FlowRuntimeException.BadRequest($"要多久：1 到 {o.MaxMinutes:0} 分钟，或者到流程结束");
        if (r.UntilRunEnds && !RunActive()) throw FlowRuntimeException.BadRequest("现在没有流程在跑，选一个时长");

        ControlRequestDto req;
        lock (_lock)
        {
            if (_remote?.TerminalId == c.TerminalId) throw FlowRuntimeException.Conflict("你已经在控制了");
            if (_remote != null) throw FlowRuntimeException.Conflict($"控制在 {_remote.User ?? _remote.Ip}（远程），等他交回以后再申请");
            if (_request is { Status: ControlRequestStatus.Pending } p && p.TerminalId != c.TerminalId)
                throw FlowRuntimeException.Conflict($"{p.User ?? p.Ip} 已经在申请了，等现场回应以后再试");
            var now = _time.GetLocalNow();
            req = new ControlRequestDto(Guid.NewGuid().ToString("N")[..10], c.TerminalId, c.User, c.Ip, r.Scopes.Distinct().ToList(),
                r.UntilRunEnds ? null : r.Minutes, r.UntilRunEnds, r.Reason.Trim(), now, now.AddSeconds(Math.Max(5, o.AnswerTimeoutSeconds)),
                ControlRequestStatus.Pending, null);
            _request = req;
        }
        _logger.LogInformation("控制权申请：{User}（{Ip}）想要 {Scopes}，{Duration}，原因：{Reason}",
            c.User, c.Ip, string.Join("、", req.Scopes.Select(ScopeName)), req.UntilRunEnds ? "到流程结束" : $"{req.Minutes} 分钟", req.Reason);
        Raise();
        return req;
    }

    public void Cancel(Caller c)
    {
        lock (_lock)
        {
            if (_request is not { Status: ControlRequestStatus.Pending } p || p.TerminalId != c.TerminalId) return;
            _request = p with { Status = ControlRequestStatus.Cancelled };
            _last = new ControlChangeDto(ControlChangeKind.Cancelled, _time.GetLocalNow(), c.User, null, c.TerminalId);
        }
        Raise();
    }

    public void Grant(Caller c, string requestId)
    {
        if (!c.IsField) throw FlowRuntimeException.Conflict("只有现场工作站能同意");
        var now = _time.GetLocalNow();
        ControlRequestDto req;
        lock (_lock)
        {
            if (_request is not { Status: ControlRequestStatus.Pending } p || p.Id != requestId)
                throw FlowRuntimeException.Conflict("这个申请已经不在了（撤回了或者超时了）");
            req = p;
            _request = p with { Status = ControlRequestStatus.Granted };
            var online = _connections.Values.Any(v => v.TerminalId == p.TerminalId);
            _remote = new RemoteControlDto(p.TerminalId, p.User, p.Ip, p.Scopes, now, p.UntilRunEnds ? null : now.AddMinutes(p.Minutes!.Value), p.UntilRunEnds, online);
            _remoteGoneAt = online ? null : now;
            _last = new ControlChangeDto(ControlChangeKind.Granted, now, c.User, null, p.TerminalId);
        }
        _logger.LogWarning("现场 {Field} 同意了 {User}（{Ip}）的控制申请：{Scopes}", c.User, req.User, req.Ip, string.Join("、", req.Scopes.Select(ScopeName)));
        Raise();
    }

    public void Deny(Caller c, string requestId, string? reason)
    {
        if (!c.IsField) throw FlowRuntimeException.Conflict("只有现场工作站能回应申请");
        lock (_lock)
        {
            if (_request is not { Status: ControlRequestStatus.Pending } p || p.Id != requestId)
                throw FlowRuntimeException.Conflict("这个申请已经不在了（撤回了或者超时了）");
            _request = p with { Status = ControlRequestStatus.Denied, DenyReason = string.IsNullOrWhiteSpace(reason) ? null : reason.Trim() };
            _last = new ControlChangeDto(ControlChangeKind.Denied, _time.GetLocalNow(), c.User, _request.DenyReason, p.TerminalId);
        }
        _logger.LogInformation("现场 {Field} 没同意控制申请：{Reason}", c.User, reason);
        Raise();
    }

    /// <summary>远程交回。</summary>
    public void Release(Caller c)
    {
        lock (_lock)
        {
            if (_remote?.TerminalId != c.TerminalId) return;
        }
        Return(ControlChangeKind.Released, c.User, null);
    }

    /// <summary>现场收回（随时可以）。</summary>
    public void TakeBack(Caller c, string? reason)
    {
        if (!c.IsField) throw FlowRuntimeException.Conflict("只有现场工作站能收回控制");
        Return(ControlChangeKind.TakenBack, c.User, reason);
    }

    private void Return(ControlChangeKind kind, string? by, string? reason)
    {
        RemoteControlDto? was;
        lock (_lock)
        {
            was = _remote;
            if (was == null) return;
            _remote = null;
            _remoteGoneAt = null;
            _last = new ControlChangeDto(kind, _time.GetLocalNow(), by, reason, was.TerminalId);
        }
        _logger.LogWarning("控制交回现场（{Kind}）：原来是 {User}（{Ip}），操作人 {By}，{Reason}", kind, was.User, was.Ip, by, reason);
        Raise();
    }

    // ---- 定时：申请超时、到时间、断线、流程结束 ----

    internal void Tick()
    {
        var now = _time.GetLocalNow();
        bool timedOut = false;
        ControlChangeKind? end = null;
        lock (_lock)
        {
            if (_request is { Status: ControlRequestStatus.Pending } p && now >= p.Deadline)
            {
                _request = p with { Status = ControlRequestStatus.TimedOut };
                _last = new ControlChangeDto(ControlChangeKind.TimedOut, now, null, null, p.TerminalId);
                timedOut = true;
            }
            if (_remote != null)
            {
                if (_remote.Until is { } u && now >= u) end = ControlChangeKind.Expired;
                else if (!_remote.Connected && _remoteGoneAt is { } g && (now - g).TotalSeconds >= _options.CurrentValue.LostAfterSeconds) end = ControlChangeKind.Lost;
                else if (_remote.UntilRunEnds && !RunActive()) end = ControlChangeKind.Expired;
            }
        }
        if (timedOut)
        {
            _logger.LogInformation("控制申请 {Seconds} 秒没人回应，算没同意", _options.CurrentValue.AnswerTimeoutSeconds);
            Raise();
        }
        if (end is { } k) Return(k, null, k == ControlChangeKind.Lost ? "远程断线" : "到时间了");
    }

    private bool RunActive() => _flows.Current is { } r && r.State is not (FlowRunState.Completed or FlowRunState.Stopped or FlowRunState.Error);

    protected override async Task ExecuteAsync(CancellationToken stoppingToken)
    {
        while (!stoppingToken.IsCancellationRequested)
        {
            try
            {
                Tick();
            }
            catch (Exception ex)
            {
                _logger.LogError(ex, "检查控制权出错");
            }
            try
            {
                await Task.Delay(TimeSpan.FromSeconds(1), _time, stoppingToken).ConfigureAwait(false);
            }
            catch (OperationCanceledException)
            {
                break;
            }
        }
    }

    private void Raise()
    {
        ControlStateDto s;
        lock (_lock) s = Snapshot();
        try { Changed?.Invoke(this, s); }
        catch (Exception ex) { _logger.LogError(ex, "控制权事件的订阅方出错"); }
    }
}
