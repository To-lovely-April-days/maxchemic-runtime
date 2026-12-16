using MaxChemical.Contracts;
using MaxChemical.Runtime.Core.Access;
using MaxChemical.Runtime.Core.Accounts;
using Microsoft.AspNetCore.SignalR;

namespace MaxChemical.Runtime.Hubs;

/// <summary>
/// 门禁的事推给界面：AccessRecord(一条进出记录，不带卡号——谁登录了都收得到，给看板用)、AccessChanged（门禁连上 / 断了、同步情况变了，界面自己再取）。
/// 账号变了（改名、停用、再启用）也在这里告诉门禁服务重新下发。
/// </summary>
public sealed class AccessBroadcaster : IHostedService
{
    private readonly AccessService _access;
    private readonly AccountService _accounts;
    private readonly IHubContext<RuntimeHub> _hub;
    private readonly ILogger<AccessBroadcaster> _logger;

    public AccessBroadcaster(AccessService access, AccountService accounts, IHubContext<RuntimeHub> hub, ILogger<AccessBroadcaster> logger)
    {
        _access = access;
        _accounts = accounts;
        _hub = hub;
        _logger = logger;
    }

    public Task StartAsync(CancellationToken cancellationToken)
    {
        _access.RecordAdded += OnRecord;
        _access.Changed += OnChanged;
        _accounts.UsersChanged += OnUsers;
        return Task.CompletedTask;
    }

    public Task StopAsync(CancellationToken cancellationToken)
    {
        _access.RecordAdded -= OnRecord;
        _access.Changed -= OnChanged;
        _accounts.UsersChanged -= OnUsers;
        return Task.CompletedTask;
    }

    private void OnUsers(object? sender, EventArgs e) => _access.AccountsChanged();

    private void OnRecord(AccessRecordDto r) => Send("AccessRecord", r with { CardNo = null });

    private void OnChanged() => Send("AccessChanged", null);

    private void Send(string method, object? arg)
        => (arg == null ? _hub.Clients.All.SendAsync(method) : _hub.Clients.All.SendAsync(method, arg))
            .ContinueWith(t => _logger.LogWarning(t.Exception, "推送门禁消息失败"), TaskContinuationOptions.OnlyOnFaulted);
}
