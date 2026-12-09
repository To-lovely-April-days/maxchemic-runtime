using MaxChemical.Contracts;
using MaxChemical.Runtime.Api;
using MaxChemical.Runtime.Core.Accounts;
using MaxChemical.Runtime.Core.Tags;
using Microsoft.AspNetCore.SignalR;

namespace MaxChemical.Runtime.Hubs;

/// <summary>
/// 实时推送（架构 4.8.2）。
///
/// 服务端 → 客户端：
///   TagsUpdated(TagDto[])            —— 订阅范围内变化了的 Tag，每 250ms 合并一批
///   DeviceStatusChanged / DevicesChanged / ChannelHealthChanged —— 设备和通道状态（推给所有连接）
///   TagsRemoved(string[])            —— 设备被卸载 / 重新部署，这些 Tag 没了（推给所有连接）
///   RuntimeHeartbeat(RuntimeHeartbeatDto) —— 每 5 秒一次，收不到就说明和 Runtime 失联了
///   RunStateChanged / NodeStatusChanged / ProgressChanged / VariableChanged —— 流程运行（推给所有连接，见 FlowEventBroadcaster）
///   InteractionRequested / InteractionResolved —— 交互请求（倒计时、条件确认、出错处理、恢复）
///   合并 TagsUpdated 时按 Timestamp，只用比手里更新的值。
///
/// 客户端 → 服务端：
///   Subscribe(deviceIds, tags) 返回订阅范围内的当前快照：先订阅、后取快照，中间不会漏掉变化。
///   deviceIds 里写 "*" 表示订阅全部。重连以后要重新订阅（SignalR 的组不跨连接保留）。
///   Hello(terminalId)：连上以后报一下自己是哪个终端（控制权靠它知道远程还在不在）。人是连接时带的登录凭证认出来的。
///   连接要登录：凭证放在 access_token 查询参数里（SignalR 客户端的 accessTokenFactory 会自动带）。
///   登录作废（退出、被停用、密码被重设、到期）时推 SessionEnded(原因)，界面回登录页。
///   Unsubscribe(deviceIds, tags)：只取消对应的订阅。订阅了 "*" 以后要用 Unsubscribe(["*"]) 取消，
///   不能靠取消单个设备来排除它。
/// 命令不走 SignalR，统一走 REST。
/// </summary>
public sealed class RuntimeHub : Hub
{
    public const string AllGroup = "tags:all";
    public static string DeviceGroup(string deviceId) => "tags:device:" + deviceId;
    public static string TagGroup(string tag) => "tags:tag:" + tag;

    private readonly TagStore _tags;
    private readonly MaxChemical.Runtime.Core.Control.ControlService _control;
    private readonly AccountService _accounts;

    public RuntimeHub(TagStore tags, MaxChemical.Runtime.Core.Control.ControlService control, AccountService accounts)
    {
        _tags = tags;
        _control = control;
        _accounts = accounts;
    }

    /// <summary>连接时 ApiGate 认出来的登录；已经作废的不让再用。</summary>
    private SessionInfo CurrentSession()
    {
        var s = Context.GetHttpContext()?.AuthSession();
        if (s == null || _accounts.Me(s.Sid) == null) throw new HubException("登录已经失效了，重新登录");
        return s;
    }

    public override Task OnConnectedAsync()
    {
        if (Context.GetHttpContext()?.AuthSession() is { } s) _accounts.Attach(Context.ConnectionId, s.Sid);
        return base.OnConnectedAsync();
    }

    public Task Hello(string terminalId)
    {
        var s = CurrentSession();
        var http = Context.GetHttpContext()!;
        var origin = ApiGate.OriginOf(http);
        if (string.IsNullOrWhiteSpace(terminalId) || terminalId.Length > 64) terminalId = "ip:" + origin.Ip;
        _control.Connected(Context.ConnectionId, new MaxChemical.Runtime.Core.Control.Caller(terminalId, origin.IsField, origin.Ip, s.DisplayName));
        return Task.CompletedTask;
    }

    public override Task OnDisconnectedAsync(Exception? exception)
    {
        _control.Disconnected(Context.ConnectionId);
        _accounts.Detach(Context.ConnectionId);
        return base.OnDisconnectedAsync(exception);
    }

    public async Task<IReadOnlyList<TagDto>> Subscribe(string[]? deviceIds, string[]? tags)
    {
        CurrentSession();
        deviceIds ??= Array.Empty<string>();
        tags ??= Array.Empty<string>();

        if (deviceIds.Contains("*"))
        {
            await Groups.AddToGroupAsync(Context.ConnectionId, AllGroup);
            return _tags.Snapshot();
        }

        foreach (var id in deviceIds.Where(d => !string.IsNullOrWhiteSpace(d)).Distinct())
            await Groups.AddToGroupAsync(Context.ConnectionId, DeviceGroup(id));
        foreach (var tag in tags.Where(t => !string.IsNullOrWhiteSpace(t)).Distinct())
            await Groups.AddToGroupAsync(Context.ConnectionId, TagGroup(tag));

        if (deviceIds.Length == 0 && tags.Length == 0) return Array.Empty<TagDto>();
        return _tags.Snapshot(deviceIds, tags);
    }

    public async Task Unsubscribe(string[]? deviceIds, string[]? tags)
    {
        foreach (var id in deviceIds ?? Array.Empty<string>())
        {
            if (id == "*") await Groups.RemoveFromGroupAsync(Context.ConnectionId, AllGroup);
            else await Groups.RemoveFromGroupAsync(Context.ConnectionId, DeviceGroup(id));
        }
        foreach (var tag in tags ?? Array.Empty<string>())
            await Groups.RemoveFromGroupAsync(Context.ConnectionId, TagGroup(tag));
    }
}
