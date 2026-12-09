using MaxChemical.Runtime.Core.Accounts;
using Microsoft.AspNetCore.SignalR;

namespace MaxChemical.Runtime.Hubs;

/// <summary>
/// 登录作废（退出、被停用、密码被重设、到期）时，推 SessionEnded(原因) 给用这些登录连着的实时连接：界面据此回到登录页。
/// 连接本身不强行断开（断开会让控制权以为远程断线），界面收到后自己断开。
/// </summary>
public sealed class SessionBroadcaster : IHostedService
{
    private readonly AccountService _accounts;
    private readonly IHubContext<RuntimeHub> _hub;
    private readonly ILogger<SessionBroadcaster> _logger;

    public SessionBroadcaster(AccountService accounts, IHubContext<RuntimeHub> hub, ILogger<SessionBroadcaster> logger)
    {
        _accounts = accounts;
        _hub = hub;
        _logger = logger;
    }

    public Task StartAsync(CancellationToken cancellationToken)
    {
        _accounts.SessionsEnded += OnEnded;
        return Task.CompletedTask;
    }

    public Task StopAsync(CancellationToken cancellationToken)
    {
        _accounts.SessionsEnded -= OnEnded;
        return Task.CompletedTask;
    }

    private void OnEnded(object? sender, SessionsEndedEventArgs e)
    {
        var connections = _accounts.ConnectionsOf(e.SessionIds);
        if (connections.Count == 0) return;
        _hub.Clients.Clients(connections).SendAsync("SessionEnded", e.Reason)
            .ContinueWith(t => _logger.LogWarning(t.Exception, "推送登录作废失败"), TaskContinuationOptions.OnlyOnFaulted);
    }
}
