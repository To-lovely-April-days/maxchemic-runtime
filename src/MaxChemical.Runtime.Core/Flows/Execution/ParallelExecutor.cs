using MaxChemical.Contracts;
using Microsoft.Extensions.Logging;

namespace MaxChemical.Runtime.Core.Flows.Execution;

/// <summary>
/// 并行（旧引擎 ExecuteParallelCommandAsync）：每个分支一个任务，最多同时 MaxParallelism 个。
/// WaitAll：等全部分支；有分支出错，等其余分支做完后按第一个错处理（和旧引擎一样）。
/// WaitAny：任一分支做完就继续，其余分支转到后台；先做完的那个分支如果是出错结束的，按出错处理（旧引擎会把这个错丢掉）。
/// NoWait：全部分支在后台执行，主流程立即继续。
/// 超时（WaitAll / WaitAny）：取消还没做完的分支，节点按 TimeoutException 出错。
/// 后台分支里没被出错策略接住的错会让整个流程中止（旧引擎要等到主流程结束才报，或者只记日志）。
/// </summary>
internal sealed class ParallelExecutor : INodeExecutor
{
    public async Task<IReadOnlyDictionary<string, object?>?> ExecuteAsync(NodeExecution x)
    {
        var node = (ParallelNode)x.Node;
        var run = x.Run;
        var ex = x.Executor;
        if (node.Branches.Count == 0) return null;

        // 续跑：上次已经做完的分支不再做
        var saved = x.Plan?.Get(FrameKind.Parallel, x.Path);
        if (x.Plan != null && (saved == null || x.Ctx.ResumeInBackground && node.Wait == ParallelWaitStrategy.WaitAll))
        {
            // 并行帧不在 = 全部分支上次都做完了：只把分支里面还在后台跑的东西拉起来
            for (var k = 0; k < node.Branches.Count; k++)
                if (x.Plan.HasAt($"{x.Path}/b{k}"))
                    await ex.ExecuteSequenceAsync(run, node.Branches[k], $"{x.Path}/b{k}", x.Ctx with { ResumeInBackground = true }, x.Plan).ConfigureAwait(false);
            return null;
        }
        var done = saved?.CompletedBranches?.ToHashSet() ?? new HashSet<int>();
        // 做完的分支里面可能还有后台分支在跑：拉起来
        foreach (var k in done.Where(k => x.Plan!.HasAt($"{x.Path}/b{k}")))
            await ex.ExecuteSequenceAsync(run, node.Branches[k], $"{x.Path}/b{k}", x.Ctx with { ResumeInBackground = true }, x.Plan).ConfigureAwait(false);
        var toRun = Enumerable.Range(0, node.Branches.Count).Where(k => !done.Contains(k)).ToList();
        if (toRun.Count == 0) return null;

        var background = node.Wait == ParallelWaitStrategy.NoWait
                         || x.Ctx.ResumeInBackground
                         || (node.Wait == ParallelWaitStrategy.WaitAny && done.Count > 0);   // WaitAny 上次已经满足了

        var frame = run.Frames.Begin(FrameKind.Parallel, x.Path, node.NodeId, node.DisplayName, x.Ctx.Background || background,
            ex.Time.GetLocalNow(), f => f.CompletedBranches.UnionWith(done));

        var timeoutCts = new CancellationTokenSource();
        var branchCtx = (background ? x.Ctx.Unlimited() : x.Ctx) with { Background = x.Ctx.Background || background, ResumeInBackground = false };
        var hardCts = CancellationTokenSource.CreateLinkedTokenSource(branchCtx.Hard, timeoutCts.Token);
        var softCts = CancellationTokenSource.CreateLinkedTokenSource(branchCtx.Soft, timeoutCts.Token);
        branchCtx = branchCtx with { Hard = hardCts.Token, Soft = softCts.Token };
        var throttler = new SemaphoreSlim(Math.Max(1, node.MaxParallelism));

        ex.Logger.LogInformation("并行「{Node}」：{Count} 个分支，最多同时 {Max} 个，策略 {Wait}{Bg}",
            node.DisplayName, toRun.Count, node.MaxParallelism, node.Wait, background ? "（后台）" : "");

        var tasks = new Dictionary<int, Task>();
        foreach (var k in toRun)
        {
            var branch = k;
            var path = $"{x.Path}/b{branch}";
            var plan = x.Plan != null && x.Plan.HasAt(path) ? x.Plan : null;
            tasks[branch] = Task.Run(async () =>
            {
                await throttler.WaitAsync(branchCtx.Soft).ConfigureAwait(false);
                try
                {
                    await ex.ExecuteSequenceAsync(run, node.Branches[branch], path, branchCtx, plan,
                        frame, f => f.CompletedBranches.Add(branch)).ConfigureAwait(false);
                }
                finally
                {
                    throttler.Release();
                }
            });
        }

        // 全部分支结束后才收掉并行帧和取消源（「不等待」/ WaitAny 剩下的分支可能比节点活得久）
        var all = Task.WhenAll(tasks.Values);
        _ = all.ContinueWith(_ =>
        {
            run.Frames.End(frame);
            hardCts.Dispose();
            softCts.Dispose();
            timeoutCts.Dispose();
            throttler.Dispose();
        }, TaskScheduler.Default);

        if (background)
        {
            foreach (var (k, t) in tasks)
                ex.StartBackground(run, $"{node.DisplayName} 分支 {k + 1}", () => t);
            return null;
        }

        var timeout = node.TimeoutSeconds is > 0 ? TimeSpan.FromSeconds(node.TimeoutSeconds.Value) : (TimeSpan?)null;
        if (node.Wait == ParallelWaitStrategy.WaitAll)
        {
            if (timeout != null && !await CompletesWithinAsync(all, all, timeout.Value, x).ConfigureAwait(false))
            {
                await CancelBranchesAsync(timeoutCts, all, x).ConfigureAwait(false);
                throw new TimeoutException($"并行「{node.DisplayName}」等全部分支超时（{node.TimeoutSeconds} 秒）");
            }
            await all.ConfigureAwait(false);   // 有分支出错时在这里抛出第一个错
            return null;
        }

        // WaitAny
        var any = Task.WhenAny(tasks.Values);
        if (timeout != null && !await CompletesWithinAsync(any, all, timeout.Value, x).ConfigureAwait(false))
        {
            await CancelBranchesAsync(timeoutCts, all, x).ConfigureAwait(false);
            throw new TimeoutException($"并行「{node.DisplayName}」等任一分支超时（{node.TimeoutSeconds} 秒）");
        }
        var first = await any.ConfigureAwait(false);
        foreach (var (k, t) in tasks.Where(p => p.Value != first))
            ex.StartBackground(run, $"{node.DisplayName} 分支 {k + 1}", () => t);
        await first.ConfigureAwait(false);   // 先做完的分支出错了：按出错处理
        return null;
    }

    /// <summary>等 task 在 timeout 内结束（Runtime 计时）。流程停止 / 结束时抛 OperationCanceledException，抛之前把分支登记成后台任务（运行收尾时会等它们）。</summary>
    private static async Task<bool> CompletesWithinAsync(Task task, Task allBranches, TimeSpan timeout, NodeExecution x)
    {
        using var cts = CancellationTokenSource.CreateLinkedTokenSource(x.Ctx.Soft);
        var delay = Task.Delay(timeout, x.Executor.Time, cts.Token);
        var winner = await Task.WhenAny(task, delay).ConfigureAwait(false);
        cts.Cancel();
        if (x.Ctx.Soft.IsCancellationRequested)
        {
            x.Executor.TrackAbandoned(x.Run, allBranches, $"{x.Node.DisplayName} 的分支");
            throw new OperationCanceledException(x.Ctx.Soft);
        }
        return winner == task;
    }

    /// <summary>超时：取消还没做完的分支，等它们停下（最多 CommandGraceSeconds，正在执行的设备命令不能中途取消），
    /// 免得按出错策略重试时新旧命令在同一台设备上重叠。还没停下的登记成后台任务。</summary>
    private static async Task CancelBranchesAsync(CancellationTokenSource timeoutCts, Task allBranches, NodeExecution x)
    {
        timeoutCts.Cancel();
        var grace = TimeSpan.FromSeconds(Math.Max(0, x.Executor.Options.CommandGraceSeconds));
        if (await Task.WhenAny(allBranches, Task.Delay(grace)).ConfigureAwait(false) != allBranches)
            x.Executor.TrackAbandoned(x.Run, allBranches, $"{x.Node.DisplayName} 超时后取消的分支");
        else
            _ = allBranches.ContinueWith(t => _ = t.Exception, TaskContinuationOptions.OnlyOnFaulted);
    }
}
