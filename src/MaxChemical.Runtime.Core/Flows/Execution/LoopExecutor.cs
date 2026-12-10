using System.Globalization;
using MaxChemical.Contracts;
using Microsoft.Extensions.Logging;

namespace MaxChemical.Runtime.Core.Flows.Execution;

/// <summary>
/// 循环（旧引擎 ExecuteLoopCommandAsync 及三种循环）：
/// 固定次数（次数可以是变量，执行时求值）、条件循环（while / do-while，可带容差）、无限循环。
/// 每次循环把循环变量（默认 i，从 0 开始）写进变量表；两次循环之间等 IntervalMs（固定次数最后一次之后不等）。
/// 后台循环：主流程不等它，流程结束前统一等它做完；它不受「别的分支在等待」影响（和旧引擎一样）。
/// 后台循环里出了没被出错策略接住的错，整个流程中止（旧引擎只记日志、循环悄悄停掉）；想要旧行为就给循环体的节点配「跳过继续」。
/// 条件求值出错按「不成立」处理（和旧引擎一样）。
/// </summary>
internal sealed class LoopExecutor : INodeExecutor
{
    private const int MaxConditionalIterations = 100000;
    private const int MaxInfiniteIterations = 1000000;

    public async Task<IReadOnlyDictionary<string, object?>?> ExecuteAsync(NodeExecution x)
    {
        var node = (LoopNode)x.Node;
        var ex = x.Executor;

        var count = node.Mode == LoopMode.FixedCount ? ResolveCount(node, x.Run, ex.Logger) : 0;
        var bodyCount = FlowCompiler.CountNodes(node.Body);

        // 续跑：从上次的那一次接着做
        int start = 0;
        var resuming = false;
        if (x.Plan != null)
        {
            var loopFrame = x.Plan.Get(FrameKind.Loop, x.Path);
            var iterations = x.Plan.IterationsUnder(x.Path);
            var current = loopFrame?.Iteration ?? int.MaxValue;   // 没有循环帧 = 循环上次已经做完了

            // 之前几次里上次还在后台跑的分支：重新拉起来，不重新执行做完的节点
            foreach (var n in iterations.Where(n => n < current))
                await ex.ExecuteSequenceAsync(x.Run, node.Body, $"{x.Path}/i{n}", x.Ctx with { ResumeInBackground = true }, x.Plan).ConfigureAwait(false);
            if (loopFrame == null) return null;

            if (x.Plan.Get(FrameKind.Sequence, $"{x.Path}/i{current}") != null)
            {
                start = current;
                resuming = true;
            }
            else if (loopFrame!.Phase == RunFrame.BodyDone)
            {
                // 上次在两次循环之间（这一次的循环体已经做完）：它下面的后台分支拉起来，从下一次开始
                if (iterations.Contains(current))
                    await ex.ExecuteSequenceAsync(x.Run, node.Body, $"{x.Path}/i{current}", x.Ctx with { ResumeInBackground = true }, x.Plan).ConfigureAwait(false);
                start = current + 1;
            }
            else
            {
                start = current;   // 这一次还没开始
            }
        }
        else if (node.Mode == LoopMode.FixedCount && count > 1 && bodyCount > 0)
        {
            // 预先把多出来的次数算进总节点数，进度才不会超过 100%
            x.Run.AddTotal((count - 1) * bodyCount);
        }

        if (node.RunInBackground)
        {
            ex.Logger.LogInformation("循环「{Node}」在后台执行", node.DisplayName);
            // 后台跑的不受外面那一步「最多做多久」的限（那一步马上就返回了）
            var bgCtx = x.Ctx.Unlimited() with { Background = true, ExemptFromWaitBlocks = true, ResumeInBackground = false };
            var plan = x.Plan;
            // 循环帧在返回之前就登记：检查点里不会出现「主流程越过了它、后台还没开始」的空档
            var bgFrame = BeginFrame(x, bgCtx, start);
            ex.StartBackground(x.Run, node.DisplayName, () => RunIterationsAsync(x, node, bgCtx, bgFrame, count, bodyCount, start, resuming ? plan : null));
            return null;
        }

        await RunIterationsAsync(x, node, x.Ctx, BeginFrame(x, x.Ctx, start), count, bodyCount, start, resuming ? x.Plan : null).ConfigureAwait(false);
        return null;
    }

    private static RunFrame BeginFrame(NodeExecution x, NodeContext ctx, int start)
        => x.Run.Frames.Begin(FrameKind.Loop, x.Path, x.Node.NodeId, x.Node.DisplayName, ctx.Background, x.Executor.Time.GetLocalNow(), f => f.Iteration = start);

    private static async Task RunIterationsAsync(NodeExecution x, LoopNode node, NodeContext ctx, RunFrame frame, int count, int bodyCount, int start, ResumePlan? plan)
    {
        var run = x.Run;
        var ex = x.Executor;
        var max = node.Mode == LoopMode.Infinite ? MaxInfiniteIterations : MaxConditionalIterations;
        try
        {
            var i = start;
            var first = true;
            while (true)
            {
                await WaitPauseAsync(run, ctx).ConfigureAwait(false);
                if (run.EndRequested) break;

                var resumedIteration = first && plan != null;
                if (node.Mode == LoopMode.FixedCount && i >= count) break;
                if (node.Mode != LoopMode.FixedCount && i >= max)
                {
                    ex.Logger.LogWarning("循环「{Node}」到了最大次数 {Max}，自动退出", node.DisplayName, max);
                    break;
                }
                if (node.Mode == LoopMode.Conditional && !node.DoWhile && !resumedIteration && !Check(node, run, ex.Logger))
                {
                    ex.Logger.LogDebug("循环「{Node}」第 {N} 次前条件不成立，退出", node.DisplayName, i + 1);
                    break;
                }

                // 条件 / 无限循环每多做一次，总节点数加一遍循环体
                if (node.Mode != LoopMode.FixedCount && i > 0 && !resumedIteration) run.AddTotal(bodyCount);

                var iteration = i;
                run.SetVariable(node.LoopVariable, iteration, node.NodeId);
                // 按一张表：这一遍用第 iteration 行，列名就是变量名
                // 续跑的这一遍不重设（检查点里的变量可能已经被这一遍里的步骤改过）
                if (node.Table is { } table && iteration < table.Rows.Count && !resumedIteration)
                {
                    var row = table.Rows[iteration];
                    for (var k = 0; k < table.Columns.Count; k++)
                    {
                        object? v = FlowCompiler.LoopTableNumber(row[k]) is { } d ? d : row[k];
                        run.SetVariable(table.Columns[k], v, node.NodeId);
                    }
                    ex.Logger.LogInformation("循环「{Node}」第 {N} 遍：{Row}", node.DisplayName, iteration + 1, string.Join("，", table.Columns.Select((c, k) => $"{c}={row[k]}")));
                }
                run.Frames.Update(frame, f =>
                {
                    f.Iteration = iteration;
                    f.Phase = null;
                });
                await ex.ExecuteSequenceAsync(run, node.Body, $"{x.Path}/i{iteration}", ctx, resumedIteration ? plan : null,
                    frame, f => f.Phase = RunFrame.BodyDone).ConfigureAwait(false);
                first = false;
                i++;
                if (run.EndRequested) break;

                var more = node.Mode != LoopMode.FixedCount || i < count;
                if (more && node.IntervalMs > 0)
                    await ex.DelayAsync(TimeSpan.FromMilliseconds(node.IntervalMs), ctx.Soft).ConfigureAwait(false);

                if (node.Mode == LoopMode.Conditional && node.DoWhile && !Check(node, run, ex.Logger))
                {
                    ex.Logger.LogDebug("循环「{Node}」第 {N} 次后条件不成立，退出", node.DisplayName, i);
                    break;
                }
            }
            ex.Logger.LogInformation("循环「{Node}」结束，共 {N} 次", node.DisplayName, i);
        }
        finally
        {
            run.Frames.End(frame);
        }
    }

    /// <summary>每次循环开始前看一下暂停（旧引擎在这里也等 _pauseEvent）。</summary>
    private static async Task WaitPauseAsync(FlowRun run, NodeContext ctx)
    {
        ctx.Soft.ThrowIfCancellationRequested();
        await run.PauseGate.WaitAsync(ctx.Soft).ConfigureAwait(false);
    }

    private static bool Check(LoopNode node, FlowRun run, ILogger logger)
    {
        try
        {
            var ok = ExpressionEvaluator.Evaluate(node.Condition!, run, out var left, out var right);
            logger.LogDebug("循环条件 {Expr}（左 = {Left}，右 = {Right}）→ {Result}", ExpressionEvaluator.Describe(node.Condition!), Values.Format(left), Values.Format(right), ok);
            return ok;
        }
        catch (Exception e)
        {
            logger.LogError(e, "循环「{Node}」的条件求值出错，按不成立处理", node.DisplayName);
            return false;
        }
    }

    /// <summary>次数可以是变量：整数、小数（取整）、能解析成整数的字符串；都不是按 1 次。</summary>
    private static int ResolveCount(LoopNode node, FlowRun run, ILogger logger)
    {
        var raw = node.Count ?? "1";
        var value = ExpressionEvaluator.Resolve(raw, run);
        int n;
        switch (value)
        {
            case int i: n = i; break;
            case double d: n = (int)d; break;
            default:
                if (!int.TryParse(Values.Format(value), NumberStyles.Integer, CultureInfo.InvariantCulture, out n))
                {
                    logger.LogWarning("循环「{Node}」的次数「{Raw}」求出来是 {Value}，不是整数，按 1 次执行", node.DisplayName, raw, Values.Format(value));
                    n = 1;
                }
                break;
        }
        return Math.Max(0, n);
    }
}
