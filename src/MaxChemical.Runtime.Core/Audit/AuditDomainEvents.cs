using MaxChemical.Contracts;
using MaxChemical.Runtime.Core.Control;
using MaxChemical.Runtime.Core.Flows;
using Microsoft.Extensions.Hosting;

namespace MaxChemical.Runtime.Core.Audit;

/// <summary>
/// 不是哪个人点出来、而是系统自己发生的事，也记进审计：
/// 控制申请没人回应、远程断线 / 到时间控制交回现场、流程出错停下了。
/// 人做的操作由接口那边按请求记（AuditMiddleware），这里不重复记。
/// </summary>
public sealed class AuditDomainEvents : IHostedService
{
    private readonly AuditLog _audit;
    private readonly ControlService _control;
    private readonly FlowRuntime _flows;
    private readonly object _lock = new();
    private ControlChangeDto? _lastControl;
    private readonly Dictionary<string, FlowRunState> _runStates = new(StringComparer.Ordinal);

    public AuditDomainEvents(AuditLog audit, ControlService control, FlowRuntime flows)
    {
        _audit = audit;
        _control = control;
        _flows = flows;
    }

    public Task StartAsync(CancellationToken cancellationToken)
    {
        _lastControl = _control.State().LastChange;
        _control.Changed += OnControl;
        _flows.RunChanged += OnRun;
        return Task.CompletedTask;
    }

    public Task StopAsync(CancellationToken cancellationToken)
    {
        _control.Changed -= OnControl;
        _flows.RunChanged -= OnRun;
        return Task.CompletedTask;
    }

    internal void OnControl(object? sender, ControlStateDto s)
    {
        var c = s.LastChange;
        lock (_lock)
        {
            if (c == null || Equals(c, _lastControl)) return;
            _lastControl = c;
        }
        var who = s.Request?.TerminalId == c.TerminalId ? s.Request?.User ?? s.Request?.Ip : null;
        var (action, reason) = c.Kind switch
        {
            ControlChangeKind.TimedOut => ("控制申请没人回应", $"现场一直没回应，算没同意"),
            ControlChangeKind.Lost => ("控制交回现场", "远程断线了"),
            ControlChangeKind.Expired => ("控制交回现场", "申请的时间到了"),
            _ => ((string?)null, (string?)null),
        };
        if (action == null) return;
        _audit.Write(new AuditWrite(AuditLog.SystemUser, AuditLog.System, null, action, who ?? c.TerminalId, reason));
    }

    internal void OnRun(object? sender, FlowRunDto run)
    {
        lock (_lock)
        {
            _runStates.TryGetValue(run.RunId, out var was);
            _runStates[run.RunId] = run.State;
            if (_runStates.Count > 50)
                foreach (var k in _runStates.Keys.Where(k => k != run.RunId).Take(_runStates.Count - 50).ToList()) _runStates.Remove(k);
            if (run.State != FlowRunState.Error || was == FlowRunState.Error) return;
        }
        _audit.Write(new AuditWrite(AuditLog.SystemUser, AuditLog.System, null, "流程出错停下了", $"{run.FlowName} · {run.RunId}",
            run.Error ?? run.Message));
    }
}
