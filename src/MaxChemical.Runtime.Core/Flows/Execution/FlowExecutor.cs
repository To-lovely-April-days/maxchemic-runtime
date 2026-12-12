using MaxChemical.Contracts;
using Microsoft.Extensions.Logging;
using Microsoft.Extensions.Options;

namespace MaxChemical.Runtime.Core.Flows.Execution;

/// <summary>
/// 执行时的取消和身份：
/// Hard —— 停止 / 出错中止（还包括并行超时）；设备命令只看它。
/// Soft —— Hard 再加上结束节点；所有等待（计时、交互、暂停闸门）看它。
/// Background —— 在后台分支里（后台循环、不等待的并行分支）。
/// ExemptFromWaitBlocks —— 别的分支在等待时自己不停（旧引擎的后台循环就是这样）。
/// ResumeInBackground —— 续跑时，这个节点只是把上次在后台跑的东西重新拉起来（主流程早就越过它了）。
/// </summary>
/// <param name="Limit">这一步（或它外面那一步）「最多做多久」到点：设备命令也不再等（驱动里的命令停不下来，只是不等了）。</param>
/// <param name="RunSoft">不带「最多做多久」的停止令牌：后台跑的循环 / 分支、等人决定的对话框用它（它们不该被外面那一步的时限掐掉）。</param>
internal sealed record NodeContext(CancellationToken Hard, CancellationToken Soft, bool Background, bool ExemptFromWaitBlocks, bool ResumeInBackground = false,
    CancellationToken Limit = default, CancellationToken RunSoft = default)
{
    /// <summary>外面的「连着用」替这一段借着的轮流用设备（里面的步骤不用再借）。</summary>
    public IReadOnlySet<string>? HeldTurns { get; init; }

    /// <summary>去掉外面那几步的时限（后台工作、等人决定）。</summary>
    public NodeContext Unlimited() => RunSoft.CanBeCanceled ? this with { Soft = RunSoft, Limit = default } : this;
}

/// <summary>交给每个节点执行器的东西。Plan 不为 null 表示这个节点是续跑进来的。</summary>
internal sealed record NodeExecution(FlowRun Run, FlowNode Node, string Path, NodeContext Ctx, ResumePlan? Plan, RunFrame Frame, FlowExecutor Executor);

internal interface INodeExecutor
{
    /// <returns>设备命令的输出（推给界面显示），其它节点返回 null。</returns>
    Task<IReadOnlyDictionary<string, object?>?> ExecuteAsync(NodeExecution x);
}

/// <summary>执行器要用到的、由 FlowRuntime 提供的运行控制。</summary>
internal interface IFlowRunControl
{
    /// <summary>交互请求里有人点了「停止流程」：和 API 的停止一样（设备停下）。</summary>
    Task RequestStopAsync(FlowRun run, string reason);

    /// <summary>出错策略 PauseForOperator：暂停流程（设备暂停），返回是否真的由这里暂停的。</summary>
    Task<bool> PauseForOperatorAsync(FlowRun run);

    Task ResumeAfterOperatorAsync(FlowRun run);

    /// <summary>马上同步写一次检查点（设备命令发出前、做完后：断电时不会重做已经做完的命令）。</summary>
    void SaveCheckpointNow(FlowRun run);

    /// <summary>流程里的「发通知」：交给通知去发，返回一句话（发到了哪、为什么没发）。不抛异常。</summary>
    string Notify(FlowNotice notice);

    /// <summary>
    /// 借轮流用的设备（ISA-88 申请）：deviceIds 里这次运行按步骤借的、还没借着的，一起借；轮到才返回。
    /// 返回的东西 Dispose 时先做「交出去之前」的指令再还回去；不用借（都不是轮流用的、已经借着了）返回 null。
    /// hold：「连着用」的设置（最多等多久、等不到怎么办、急不急）；单条设备命令是 null（一直等，不急）。
    /// </summary>
    Task<IAsyncDisposable?> AcquireTurnsAsync(FlowRun run, IReadOnlyCollection<string> deviceIds, HoldNode? hold, string step, NodeContext ctx, DateTimeOffset? deadline = null);

    /// <summary>样品记录（资源调度第 5 批）；没开是 null。</summary>
    ISampleBook? Samples { get; }

    /// <summary>时间窗超了：报警（同一步只报一次）；pause 时暂停这个实验（设备保持现在的样子），等人接着跑。</summary>
    Task WindowMissedAsync(FlowRun run, string text, bool pause);
}

/// <summary>借来的轮流用设备：Dispose 时还回去。</summary>
internal interface ITurnLease : IAsyncDisposable
{
    /// <summary>借来的这台上，命令没等它做完就不等了：还的时候不做交出去之前的指令，标成「要人看」。</summary>
    void Abandon(string why);

    /// <summary>借到了还没用就还回去（不做交出去之前的指令）。</summary>
    ValueTask ReleaseUnusedAsync();
}

/// <summary>节点出错，按出错策略中止。</summary>
public sealed class FlowNodeFailedException : Exception
{
    public FlowNodeFailedException(string nodeId, string displayName, string path, Exception inner)
        : base($"节点「{displayName}」出错：{inner.Message}", inner)
    {
        NodeId = nodeId;
        DisplayName = displayName;
        Path = path;
    }

    public string NodeId { get; }
    public string DisplayName { get; }
    public string Path { get; }
}

/// <summary>出错后有人选了「中止流程」：不再经过外层节点的出错策略。</summary>
public sealed class FlowAbortedByOperatorException : Exception
{
    public FlowAbortedByOperatorException(string displayName, Exception inner)
        : base($"节点「{displayName}」出错，有人选择了中止流程：{inner.Message}", inner)
    {
    }
}

/// <summary>
/// 流程执行器（架构 4.4.3）：按顺序调度节点，在节点之间检查暂停 / 结束，按出错策略处理异常，维护运行位置（检查点）。
/// 每种节点由单独的执行器类处理（DeviceCommandExecutor、IfExecutor……），从旧引擎逐个移植。
/// </summary>
internal sealed class FlowExecutor
{
    private readonly Dictionary<Type, INodeExecutor> _executors;

    public FlowExecutor(IFlowDevices devices, InteractionManager interactions, IFlowRunControl control, TimeProvider time,
        IOptionsMonitor<FlowOptions> options, ILogger logger)
    {
        Devices = devices;
        Interactions = interactions;
        Control = control;
        Time = time;
        OptionsMonitor = options;
        Logger = logger;
        _executors = new Dictionary<Type, INodeExecutor>
        {
            [typeof(DeviceCommandNode)] = new DeviceCommandExecutor(),
            [typeof(IfNode)] = new IfExecutor(),
            [typeof(LoopNode)] = new LoopExecutor(),
            [typeof(ParallelNode)] = new ParallelExecutor(),
            [typeof(WaitNode)] = new WaitExecutor(),
            [typeof(SetVariableNode)] = new SetVariableExecutor(),
            [typeof(EndNode)] = new EndExecutor(),
            [typeof(LogNode)] = new LogExecutor(),
            [typeof(NotifyNode)] = new NotifyExecutor(),
            [typeof(HoldNode)] = new HoldExecutor(),
            [typeof(SampleNode)] = new SampleExecutor(),
            [typeof(RegulateStartNode)] = new RegulateStartExecutor(),
            [typeof(RegulateSetNode)] = new RegulateSetExecutor(),
            [typeof(RegulateStopNode)] = new RegulateStopExecutor(),
            [typeof(RegulateWaitNode)] = new RegulateWaitExecutor(),
        };
    }

    public IFlowDevices Devices { get; }
    /// <summary>控制回路（FlowRuntime 接上；没接是 null）。</summary>
    public Loops.ControlLoopService? Loops { get; set; }
    public InteractionManager Interactions { get; }
    public IFlowRunControl Control { get; }
    public TimeProvider Time { get; }
    public IOptionsMonitor<FlowOptions> OptionsMonitor { get; }
    public FlowOptions Options => OptionsMonitor.CurrentValue;
    public ILogger Logger { get; }

    public static string ChildPath(string prefix, int index) => prefix.Length == 0 ? index.ToString() : $"{prefix}/{index}";

    /// <summary>流程从头（或从检查点）执行。</summary>
    public Task RunAsync(FlowRun run, ResumePlan? plan)
    {
        var ctx = new NodeContext(run.StopCts.Token, run.EndCts.Token, Background: false, ExemptFromWaitBlocks: false);
        return ExecuteSequenceAsync(run, run.Flow.Nodes, "", ctx, plan);
    }

    // ---- 顺序执行一串节点 ----

    /// <param name="whenDone">序列正常做完时，和删掉序列帧在同一把锁里对另一个帧做的修改（标记容器「这部分做完了」）。
    /// 这样检查点里不会出现「序列已经没了、容器却还不知道它做完」的中间状态，续跑时也就不会重做。</param>
    public async Task ExecuteSequenceAsync(FlowRun run, IReadOnlyList<FlowNode> nodes, string prefix, NodeContext ctx, ResumePlan? plan,
        RunFrame? whenDoneTarget = null, Action<RunFrame>? whenDone = null)
    {
        var seq = run.Frames.Begin(FrameKind.Sequence, prefix, null, null, ctx.Background, Time.GetLocalNow());
        var completed = false;
        try
        {
            var start = 0;
            if (plan != null)
            {
                // 检查点里没有这个序列的帧 = 它上次已经做完了（帧在序列开始时登记、全部做完才删）。
                // 这时只把它下面还在后台跑的东西重新拉起来，一个节点都不重新执行。
                var saved = plan.Get(FrameKind.Sequence, prefix);
                var children = plan.ChildIndexes(prefix);
                var current = saved?.Index ?? nodes.Count;
                run.Frames.Update(seq, s => s.Index = current);

                // 已经越过、但下面上次还有后台分支在跑的节点（后台循环、不等待的并行，或者里面套着它们的容器）：重新拉起来
                foreach (var j in children.Where(j => j < current && j < nodes.Count))
                    await ExecuteNodeAsync(run, nodes[j], ChildPath(prefix, j), ctx with { ResumeInBackground = true }, plan, null, j).ConfigureAwait(false);

                if (current < nodes.Count)
                {
                    var path = ChildPath(prefix, current);
                    await ExecuteNodeAsync(run, nodes[current], path, ctx, plan.HasAt(path) ? plan : null, seq, current).ConfigureAwait(false);
                }
                start = current + 1;
            }

            for (var i = start; i < nodes.Count; i++)
            {
                if (run.EndRequested) return;
                var index = i;
                run.Frames.Update(seq, s => s.Index = index);
                await ExecuteNodeAsync(run, nodes[i], ChildPath(prefix, i), ctx, null, seq, i).ConfigureAwait(false);
            }
            completed = !run.EndRequested;
        }
        finally
        {
            if (completed && whenDoneTarget != null && whenDone != null) run.Frames.End(seq, whenDoneTarget, whenDone);
            else run.Frames.End(seq);
        }
    }

    // ---- 执行一个节点：闸门、状态、出错策略、运行位置 ----

    public async Task ExecuteNodeAsync(FlowRun run, FlowNode node, string path, NodeContext ctx, ResumePlan? plan, RunFrame? parentSeq, int index)
    {
        if (run.EndRequested) return;
        await WaitGatesAsync(run, ctx).ConfigureAwait(false);
        if (run.EndRequested) return;
        ctx.Soft.ThrowIfCancellationRequested();

        var saved = plan?.Get(FrameKind.Node, path);
        var isLeaf = node is not (IfNode or LoopNode or ParallelNode or HoldNode);
        if (ctx.ResumeInBackground && isLeaf) return;   // 只拉起后台分支时，叶子节点不执行
        if (saved?.Phase == RunFrame.Done)
        {
            // 上次这个节点已经做完了（设备命令已返回 / 容器已做完），只是位置还没推过去：不再执行，
            // 容器下面还在后台跑的分支拉起来
            if (!isLeaf)
            {
                var relaunch = run.Frames.Begin(FrameKind.Node, path, node.NodeId, node.DisplayName, ctx.Background, Time.GetLocalNow(), f => f.Phase = RunFrame.Done);
                try
                {
                    await _executors[node.GetType()].ExecuteAsync(new NodeExecution(run, node, path, ctx with { ResumeInBackground = true }, plan, relaunch, this)).ConfigureAwait(false);
                }
                finally
                {
                    run.Frames.End(relaunch);
                }
            }
            run.NodeEnds.TryAdd(node.NodeId, Time.GetLocalNow());   // 检查点里有这一步做完的时间就用它（时间窗从这里算）
            ReportCore(run, node, path, NodeRunStatus.Succeeded, 0, null, null);
            if (parentSeq != null) run.Frames.Update(parentSeq, s => s.Index = Math.Max(s.Index, index + 1));
            if (!ctx.ResumeInBackground) run.NodeCompleted();
            return;
        }
        if (plan != null && isLeaf && plan.Mode == ResumeMode.NextNode && saved != null)
        {
            // 「从下一个节点续跑」：上次正在执行的这个节点不再执行
            Report(run, node, path, NodeRunStatus.Skipped, 0, "恢复时选择了从下一个节点续跑，跳过", null);
            if (parentSeq != null) run.Frames.Update(parentSeq, s => s.Index = Math.Max(s.Index, index + 1));
            run.NodeCompleted();
            return;
        }

        var frame = run.Frames.Begin(FrameKind.Node, path, node.NodeId, node.DisplayName, ctx.Background, Time.GetLocalNow(), f =>
        {
            if (saved == null) return;
            f.WaitDeadline = saved.WaitDeadline;
            f.Phase = saved.Phase;
        });
        var isCommand = node is DeviceCommandNode;

        using var scope = Logger.BeginScope(new Dictionary<string, object?> { ["RunId"] = run.RunId, ["NodeId"] = node.NodeId });
        var succeeded = false;
        try
        {
            var attempt = 0;
            var executor = _executors[node.GetType()];
            while (true)
            {
                attempt++;
                Report(run, node, path, NodeRunStatus.Running, attempt, null, null);
                // 时间窗「至少隔」：没到就等（不算进「最多做多久」）；续跑进来的也看
                var windowNow = attempt == 1 && node.Window != null && saved?.Phase != RunFrame.Done;
                if (windowNow) await WaitWindowAsync(run, node, ctx).ConfigureAwait(false);
                // 「最多做多久」：到点把这一步（连同里面的步骤）停下，当成出错，下面按出错策略走（重试 / 跳过 / 停下等人 / 中止）
                using var limitTimer = node.TimeLimitSeconds is { } limit ? new CancellationTokenSource(TimeSpan.FromSeconds(limit), Time) : null;
                using var limitCts = limitTimer != null ? CancellationTokenSource.CreateLinkedTokenSource(ctx.Soft, limitTimer.Token) : null;
                using var limitAll = limitTimer != null ? CancellationTokenSource.CreateLinkedTokenSource(ctx.Limit, limitTimer.Token) : null;
                var stepCtx = limitCts == null ? ctx : ctx with { Soft = limitCts.Token, Limit = limitAll!.Token, RunSoft = ctx.RunSoft.CanBeCanceled ? ctx.RunSoft : ctx.Soft };
                try
                {
                    IReadOnlyDictionary<string, object?>? outputs;
                    // 时间窗「最多隔」：已经超了按设的办（第一次做的时候看，重试不再看）
                    if (windowNow) await CheckWindowAsync(run, node, stepCtx).ConfigureAwait(false);
                    try
                    {
                        outputs = await executor.ExecuteAsync(new NodeExecution(run, node, path, stepCtx, plan, frame, this)).ConfigureAwait(false);
                    }
                    catch (Exception ex) when (limitTimer is { IsCancellationRequested: true } && !ctx.Soft.IsCancellationRequested && (ex is OperationCanceledException || Unwrap(ex) is OperationCanceledException))
                    {
                        throw new TimeoutException($"超过 {LimitText(node.TimeLimitSeconds!.Value)} 还没做完（这一步设了最多做多久）");
                    }
                    Report(run, node, path, NodeRunStatus.Succeeded, attempt, null, outputs);
                    succeeded = true;
                    break;
                }
                catch (OperationCanceledException) when (ctx.Soft.IsCancellationRequested)
                {
                    Report(run, node, path, NodeRunStatus.Cancelled, attempt, null, null);
                    throw;
                }
                catch (FlowAbortedByOperatorException)
                {
                    Report(run, node, path, NodeRunStatus.Failed, attempt, "有人选择了中止流程", null);
                    throw;
                }
                catch (Exception ex)
                {
                    var reason = Unwrap(ex).Message;
                    var policy = node.OnError ?? run.Flow.DefaultErrorPolicy;
                    Logger.LogError(ex, "节点「{Node}」({Path}) 第 {Attempt} 次执行出错，出错策略 {Policy}", node.DisplayName, path, attempt, policy.Kind);

                    if (policy.Kind == ErrorPolicyKind.Retry && attempt <= policy.RetryCount)
                    {
                        Report(run, node, path, NodeRunStatus.Retrying, attempt, reason, null);
                        if (policy.RetryIntervalSeconds > 0)
                            await Task.Delay(TimeSpan.FromSeconds(policy.RetryIntervalSeconds), Time, ctx.Soft).ConfigureAwait(false);
                        await WaitGatesAsync(run, ctx).ConfigureAwait(false);   // 暂停中不重试
                        plan = null;   // 重试就是从头执行这个节点
                        run.Frames.Update(frame, f => { f.WaitDeadline = null; f.Phase = null; });   // 等待重新计时
                        continue;
                    }

                    if (policy.Kind == ErrorPolicyKind.Continue)
                    {
                        Report(run, node, path, NodeRunStatus.Skipped, attempt, reason, null);
                        Logger.LogWarning("节点「{Node}」出错，按出错策略跳过继续：{Error}", node.DisplayName, reason);
                        run.SetMessage($"节点「{node.DisplayName}」出错已跳过：{reason}");
                        succeeded = true;
                        break;
                    }

                    if (policy.Kind == ErrorPolicyKind.PauseForOperator)
                    {
                        Report(run, node, path, NodeRunStatus.Failed, attempt, reason, null);
                        // 等人决定的时候不被外面那一步的时限打断（人正在看）
                        var choice = await AskOperatorAsync(run, node, path, reason, ctx.Unlimited()).ConfigureAwait(false);
                        if (choice == "retry")
                        {
                            await WaitGatesAsync(run, ctx).ConfigureAwait(false);   // 流程原本就被人暂停着：等继续了再重试
                            attempt = 0;
                            plan = null;
                            run.Frames.Update(frame, f => { f.WaitDeadline = null; f.Phase = null; });
                            continue;
                        }
                        if (choice == "skip")
                        {
                            Report(run, node, path, NodeRunStatus.Skipped, attempt, "有人选择了跳过：" + reason, null);
                            succeeded = true;
                            break;
                        }
                        throw new FlowAbortedByOperatorException(node.DisplayName, Unwrap(ex));
                    }

                    // Abort，或重试次数用完
                    Report(run, node, path, NodeRunStatus.Failed, attempt, reason, null);
                    if (ex is FlowNodeFailedException) throw;   // 里层节点的错，保留最初出错的节点
                    throw new FlowNodeFailedException(node.NodeId, node.DisplayName, path, ex);
                }
            }
        }
        finally
        {
            if (succeeded && parentSeq != null)
                run.Frames.End(frame, parentSeq, s => s.Index = Math.Max(s.Index, index + 1));
            else
                run.Frames.End(frame);
            // 发通知做完也马上写：断电续跑时不会把同一条通知再发一遍
            if (isCommand || node is NotifyNode or SampleNode) Control.SaveCheckpointNow(run);
        }

        if (!ctx.ResumeInBackground) run.NodeCompleted();
    }

    private static string LimitText(double s) => s >= 3600 && s % 3600 == 0 ? $"{s / 3600:0} h" : s >= 60 && s % 60 == 0 ? $"{s / 60:0} min" : $"{s:0.#} s";

    private static Exception Unwrap(Exception ex) => ex is FlowNodeFailedException f && f.InnerException != null ? Unwrap(f.InnerException) : ex;

    /// <summary>暂停闸门 + 「别的分支在等待」闸门（旧引擎的 _pauseEvent / _userInteractionPauseEvent）。只在节点之间检查。</summary>
    public async Task WaitGatesAsync(FlowRun run, NodeContext ctx)
    {
        while (true)
        {
            await run.PauseGate.WaitAsync(ctx.Soft).ConfigureAwait(false);
            if (!ctx.ExemptFromWaitBlocks && Options.PauseOtherBranchesDuringWaits)
                await run.WaitBlocks.WaitAsync(ctx.Soft).ConfigureAwait(false);
            if (run.PauseGate.IsOpen) return;
        }
    }

    private async Task<string?> AskOperatorAsync(FlowRun run, FlowNode node, string path, string reason, NodeContext ctx)
    {
        var paused = await Control.PauseForOperatorAsync(run).ConfigureAwait(false);
        string? choice = null;
        try
        {
        using (var handle = Interactions.Open(run.RunId, node.NodeId, InteractionKind.ErrorDecision,
                   $"「{node.DisplayName}」出错了", $"{reason}\n流程已暂停，请选择怎么处理。", null,
                   new[]
                   {
                       new InteractionOptionDto("retry", "重试这个节点", false),
                       new InteractionOptionDto("skip", "跳过这个节点，继续往下", false),
                       new InteractionOptionDto("abort", "中止流程（设备进入安全态）", false),
                   },
                   new Dictionary<string, object?> { ["path"] = path, ["error"] = reason }))
        {
            choice = await handle.Response.WaitAsync(ctx.Soft).ConfigureAwait(false);
        }
        }
        finally
        {
            // 选了重试 / 跳过，或者等的时候别的分支走到了结束节点：设备恢复（停止时状态已经是 Stopping，这里不会恢复）。
            // 选了中止：设备由出错收尾进入安全态。
            if (paused && choice != "abort") await Control.ResumeAfterOperatorAsync(run).ConfigureAwait(false);
        }
        return choice;
    }

    public void Report(FlowRun run, FlowNode node, string path, NodeRunStatus status, int attempt, string? error, IReadOnlyDictionary<string, object?>? outputs)
    {
        if (status == NodeRunStatus.Succeeded) run.NodeEnds[node.NodeId] = Time.GetLocalNow();
        // 又开始了（循环的下一遍）：上一遍做完的时间不算了；记第几次开始（时间窗「同一次只办一次」按它分）
        if (status == NodeRunStatus.Running && attempt <= 1)
        {
            run.NodeEnds.TryRemove(node.NodeId, out _);
            run.NodeStarts.AddOrUpdate(node.NodeId, 1, (_, n) => n + 1);
        }
        ReportCore(run, node, path, status, attempt, error, outputs);
    }

    private void ReportCore(FlowRun run, FlowNode node, string path, NodeRunStatus status, int attempt, string? error, IReadOnlyDictionary<string, object?>? outputs)
        => run.ReportNode(new NodeStatusChangedDto(run.RunId, node.NodeId, node.DisplayName, path, status, Time.GetLocalNow(), error, attempt, outputs,
            status is NodeRunStatus.Running or NodeRunStatus.Retrying ? null : run.TakeResolvedInputs(path)));

    // ---- 时间窗 ----

    /// <summary>这一步最晚什么时候开始（时间窗的「最多隔」；前面那步还没做完、没设的是 null）。</summary>
    public DateTimeOffset? WindowDeadline(FlowRun run, FlowNode node)
        => node.Window is { MaxSeconds: { } max } w && run.NodeEnds.TryGetValue(w.AfterNodeId, out var t0) ? t0 + TimeSpan.FromSeconds(max) : null;

    private async Task WaitWindowAsync(FlowRun run, FlowNode node, NodeContext ctx)
    {
        if (node.Window is not { MinSeconds: { } min } w || !run.NodeEnds.TryGetValue(w.AfterNodeId, out var t0)) return;
        var until = t0 + TimeSpan.FromSeconds(min);
        var left = until - Time.GetLocalNow();
        if (left <= TimeSpan.Zero) return;
        Logger.LogInformation("「{Node}」离前面那步做完至少隔 {Min}，等到 {Until:HH:mm:ss}", node.DisplayName, LimitText(min), until);
        run.SetMessage($"「{node.DisplayName}」等到 {until.ToLocalTime():HH:mm:ss}（时间窗：至少隔 {LimitText(min)}）");
        await Task.Delay(left, Time, ctx.Soft).ConfigureAwait(false);
        await WaitGatesAsync(run, ctx).ConfigureAwait(false);
    }

    /// <summary>超了时间窗的「最多隔」吗：超了按设的办（报警接着做 / 暂停这个实验等人接着跑 / 按出错处理）。借到设备以后也再看一次。</summary>
    public async Task CheckWindowAsync(FlowRun run, FlowNode node, NodeContext ctx)
    {
        if (node.Window is not { } w || WindowDeadline(run, node) is not { } deadline) return;
        var late = Time.GetLocalNow() - deadline;
        if (late <= TimeSpan.Zero) return;
        if (!run.WindowHandled.TryAdd($"{node.NodeId}#{run.NodeStarts.GetValueOrDefault(node.NodeId)}", 0)) return;
        var anchor = FindName(run.Flow.Nodes, w.AfterNodeId) ?? w.AfterNodeId;
        var text = $"「{node.DisplayName}」离「{anchor}」做完超过 {LimitText(w.MaxSeconds!.Value)}（晚了 {LimitText(Math.Ceiling(late.TotalSeconds))}）";
        if (!run.WindowMisses.Contains(text)) run.WindowMisses.Enqueue(text);
        Logger.LogWarning("时间窗超了：{Text}", text);
        run.SetMessage("时间窗超了：" + text);
        switch (w.OnMiss)
        {
            case "error":
                throw new TimeoutException("时间窗超了：" + text);
            case "pause":
                await Control.WindowMissedAsync(run, text, pause: true).ConfigureAwait(false);
                await WaitGatesAsync(run, ctx).ConfigureAwait(false);
                break;
            default:
                await Control.WindowMissedAsync(run, text, pause: false).ConfigureAwait(false);
                break;
        }
    }

    /// <summary>
    /// 这一步借轮流用的设备（时间窗快到期的排前面）；借到了再看时间窗：超了、设的是暂停，就先把设备还回去（没用过，不做交出去之前的指令），
    /// 暂停等人接着跑，再重新排——不占着设备干等人。
    /// </summary>
    public async Task<IAsyncDisposable?> AcquireForStepAsync(FlowRun run, FlowNode node, IReadOnlyCollection<string> devices, HoldNode? hold, NodeContext ctx)
    {
        while (true)
        {
            var lease = await Control.AcquireTurnsAsync(run, devices, hold, node.DisplayName, ctx, WindowDeadline(run, node)).ConfigureAwait(false);
            if (lease == null) return null;
            if (node.Window is { OnMiss: "pause" } && WindowDeadline(run, node) is { } d && Time.GetLocalNow() > d
                && !run.WindowHandled.ContainsKey($"{node.NodeId}#{run.NodeStarts.GetValueOrDefault(node.NodeId)}"))
            {
                if (lease is ITurnLease tl) await tl.ReleaseUnusedAsync().ConfigureAwait(false);
                else await lease.DisposeAsync().ConfigureAwait(false);
                await CheckWindowAsync(run, node, ctx).ConfigureAwait(false);
                continue;
            }
            try
            {
                await CheckWindowAsync(run, node, ctx).ConfigureAwait(false);
            }
            catch
            {
                await lease.DisposeAsync().ConfigureAwait(false);
                throw;
            }
            return lease;
        }
    }

    private static string? FindName(IEnumerable<FlowNode> nodes, string id)
    {
        foreach (var n in nodes)
        {
            if (n.NodeId == id) return n.DisplayName;
            var kids = n switch
            {
                IfNode i => i.Then.Concat(i.Else),
                LoopNode l => l.Body,
                ParallelNode p => p.Branches.SelectMany(b => b),
                HoldNode h => h.Body,
                _ => Enumerable.Empty<FlowNode>(),
            };
            if (FindName(kids, id) is { } found) return found;
        }
        return null;
    }

    // ---- 后台分支 ----

    /// <summary>后台跑一段（后台循环、不等待的并行分支）。里面出了没被出错策略接住的错，整个运行中止。</summary>
    public void StartBackground(FlowRun run, string what, Func<Task> body)
    {
        var task = Task.Run(async () =>
        {
            try
            {
                await body().ConfigureAwait(false);
            }
            catch (OperationCanceledException) when (run.StopRequested || run.EndRequested)
            {
                Logger.LogInformation("后台分支「{What}」随流程停止 / 结束", what);
            }
            catch (Exception ex)
            {
                Logger.LogError(ex, "后台分支「{What}」出错，流程中止", what);
                run.Fail(ex);
            }
        });
        run.TrackBackground(task);
    }

    /// <summary>已经不需要结果的任务（比如超时后被取消的并行分支）：只等它结束，出的错记日志。</summary>
    /// <param name="waitAtEnd">流程结束前等它做完；false：不等（「最多做多久」到点放弃的命令可能永远不回，不能让流程一直结束不了），只记日志。</param>
    public void TrackAbandoned(FlowRun run, Task task, string what, bool waitAtEnd = true)
    {
        var observed = task.ContinueWith(t =>
        {
            if (t.IsFaulted) Logger.LogWarning(t.Exception?.GetBaseException(), "已放弃的「{What}」结束时出错", what);
            else if (!waitAtEnd) Logger.LogInformation("超时放弃的「{What}」后来做完了", what);
        }, TaskScheduler.Default);
        if (waitAtEnd) run.TrackBackground(observed);
    }

    /// <summary>可取消的延时（Runtime 计时，测试时可以快进）。</summary>
    public Task DelayAsync(TimeSpan delay, CancellationToken ct)
        => delay <= TimeSpan.Zero ? Task.CompletedTask : Task.Delay(delay, Time, ct);
}
