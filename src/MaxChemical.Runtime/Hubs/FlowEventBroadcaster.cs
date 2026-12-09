using System.Threading.Channels;
using MaxChemical.Contracts;
using MaxChemical.Runtime.Core.Alarms;
using MaxChemical.Runtime.Core.Flows;
using Microsoft.AspNetCore.SignalR;

namespace MaxChemical.Runtime.Hubs;

/// <summary>
/// 把流程运行时的事件推给 SignalR 客户端（架构 4.8.2），推给所有连接：
///   RunStateChanged(FlowRunDto)            —— 运行状态变了（开始、暂停、停止、出错、完成……）
///   NodeStatusChanged(NodeStatusChangedDto) —— 节点开始 / 成功 / 失败 / 跳过 / 重试 / 被打断
///   ProgressChanged(RunProgressDto)        —— 进度，最多每 250ms 一次（只推最新的）
///   VariableChanged(VariableChangedDto)    —— 变量变了
///   InteractionRequested(InteractionRequestDto) —— 新的交互请求，或者已有请求的内容更新（按 InteractionId 覆盖）
///   InteractionResolved(InteractionResolvedDto) —— 交互请求结束（有人回复 / 到点 / 条件满足 / 作废），关掉提示
///   ControlChanged(ControlStateDto)        —— 控制权在谁手里、有没有人在申请、最近一次易手
///   AlarmChanged(AlarmDto)                 —— 报警新出现、恢复、被确认 / 屏蔽、结束（按 Id 覆盖；State = Ended 的从「现在的」里去掉）
/// 引擎不等客户端：事件先进队列，由这里按顺序发出去；发送失败只记日志。
/// 客户端连上 / 重连时先 GET /api/v1/runs/current 和 /api/v1/interactions/pending 取一次全量。
/// </summary>
public sealed class FlowEventBroadcaster : BackgroundService
{
    private readonly FlowRuntime _flows;
    private readonly InteractionManager _interactions;
    private readonly AlarmService _alarms;
    private readonly MaxChemical.Runtime.Core.Control.ControlService _control;
    private readonly IHubContext<RuntimeHub> _hub;
    private readonly ILogger<FlowEventBroadcaster> _logger;
    private readonly Channel<(string Method, object Payload)> _queue = Channel.CreateUnbounded<(string, object)>(new UnboundedChannelOptions { SingleReader = true });
    private RunProgressDto? _pendingProgress;

    public FlowEventBroadcaster(FlowRuntime flows, InteractionManager interactions, AlarmService alarms, MaxChemical.Runtime.Core.Control.ControlService control, IHubContext<RuntimeHub> hub, ILogger<FlowEventBroadcaster> logger)
    {
        _control = control;
        _alarms = alarms;
        _flows = flows;
        _interactions = interactions;
        _hub = hub;
        _logger = logger;
    }

    public override Task StartAsync(CancellationToken cancellationToken)
    {
        _flows.RunChanged += OnRunChanged;
        _flows.NodeStatusChanged += OnNodeStatus;
        _flows.ProgressChanged += OnProgress;
        _flows.VariableChanged += OnVariable;
        _interactions.Requested += OnInteractionRequested;
        _interactions.Resolved += OnInteractionResolved;
        _alarms.Changed += OnAlarm;
        _control.Changed += OnControl;
        return base.StartAsync(cancellationToken);
    }

    public override Task StopAsync(CancellationToken cancellationToken)
    {
        _flows.RunChanged -= OnRunChanged;
        _flows.NodeStatusChanged -= OnNodeStatus;
        _flows.ProgressChanged -= OnProgress;
        _flows.VariableChanged -= OnVariable;
        _interactions.Requested -= OnInteractionRequested;
        _interactions.Resolved -= OnInteractionResolved;
        _alarms.Changed -= OnAlarm;
        _control.Changed -= OnControl;
        _queue.Writer.TryComplete();
        return base.StopAsync(cancellationToken);
    }

    private void OnRunChanged(object? sender, FlowRunDto e) => Enqueue("RunStateChanged", e);
    private void OnNodeStatus(object? sender, NodeStatusChangedDto e) => Enqueue("NodeStatusChanged", e);
    private void OnVariable(object? sender, VariableChangedDto e) => Enqueue("VariableChanged", e);
    private void OnInteractionRequested(object? sender, InteractionRequestDto e) => Enqueue("InteractionRequested", e);
    private void OnInteractionResolved(object? sender, InteractionResolvedDto e) => Enqueue("InteractionResolved", e);
    private void OnControl(object? sender, ControlStateDto e) => Enqueue("ControlChanged", e);
    private void OnAlarm(object? sender, AlarmDto e) => Enqueue("AlarmChanged", e);
    private void OnProgress(object? sender, RunProgressDto e) => Interlocked.Exchange(ref _pendingProgress, e);

    private void Enqueue(string method, object payload) => _queue.Writer.TryWrite((method, payload));

    protected override async Task ExecuteAsync(CancellationToken stoppingToken)
    {
        var progressLoop = PushProgressAsync(stoppingToken);
        try
        {
            await foreach (var (method, payload) in _queue.Reader.ReadAllAsync(stoppingToken))
                await SendAsync(method, payload, stoppingToken);
        }
        catch (OperationCanceledException) when (stoppingToken.IsCancellationRequested)
        {
        }
        await progressLoop;
    }

    private async Task PushProgressAsync(CancellationToken ct)
    {
        while (!ct.IsCancellationRequested)
        {
            try
            {
                await Task.Delay(250, ct);
            }
            catch (OperationCanceledException)
            {
                return;
            }
            if (Interlocked.Exchange(ref _pendingProgress, null) is { } p) Enqueue("ProgressChanged", p);
        }
    }

    private async Task SendAsync(string method, object payload, CancellationToken ct)
    {
        try
        {
            await _hub.Clients.All.SendAsync(method, payload, ct);
        }
        catch (Exception ex) when (ex is not OperationCanceledException || !ct.IsCancellationRequested)
        {
            _logger.LogWarning(ex, "推送 {Method} 失败", method);
        }
    }
}
