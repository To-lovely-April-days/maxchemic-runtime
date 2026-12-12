using MaxChemical.Contracts;
using Microsoft.Extensions.Logging;

namespace MaxChemical.Runtime.Core.Flows.Execution;

/// <summary>
/// 「开始调节 / 改目标 / 停止调节」（控制回路，docs/architecture/控制回路设计.md）。
/// 这三步自己都很快做完；回路在后台一直调，由 ControlLoopService 管，流程暂停 / 停止 / 出错时 FlowRuntime 去处理它。
/// </summary>
internal static class Regulate
{
    public static ControlLoopDefinition Loop(NodeExecution x, string loopId)
        => x.Run.Flow.ControlLoops.FirstOrDefault(l => l.Id == loopId)
           ?? throw new InvalidOperationException($"流程里没有回路「{loopId}」");

    public static Loops.ControlLoopService Service(NodeExecution x)
        => x.Executor.Loops ?? throw new InvalidOperationException("这个 Runtime 没有开控制回路");

    /// <summary>目标值：数，或者 ${变量}（这时候换成当时的值）。算不出一个数就算这一步出错，不悄悄用别的值。</summary>
    public static double Target(NodeExecution x, string text)
    {
        var value = ExpressionEvaluator.Resolve(text, x.Run);
        if (!Values.TryToDouble(value, out var number) || double.IsNaN(number) || double.IsInfinity(number))
            throw new InvalidOperationException($"目标值「{text}」现在不是一个数（{Values.Format(value)}）");
        return number;
    }
}

internal sealed class RegulateStartExecutor : INodeExecutor
{
    public Task<IReadOnlyDictionary<string, object?>?> ExecuteAsync(NodeExecution x)
    {
        var node = (RegulateStartNode)x.Node;
        var loop = Regulate.Loop(x, node.LoopId);
        var target = Regulate.Target(x, node.Target);
        Regulate.Service(x).Start(x.Run.RunId, loop, target);
        x.Executor.Logger.LogInformation("开始调节「{Node}」：回路「{Loop}」目标 {Target}", node.DisplayName, loop.Name, target);
        return Task.FromResult<IReadOnlyDictionary<string, object?>?>(new Dictionary<string, object?> { ["回路"] = loop.Name, ["目标"] = target });
    }
}

internal sealed class RegulateSetExecutor : INodeExecutor
{
    public Task<IReadOnlyDictionary<string, object?>?> ExecuteAsync(NodeExecution x)
    {
        var node = (RegulateSetNode)x.Node;
        var loop = Regulate.Loop(x, node.LoopId);
        var target = Regulate.Target(x, node.Target);
        if (!Regulate.Service(x).SetTarget(x.Run.RunId, loop.Id, target))
            throw new InvalidOperationException($"回路「{loop.Name}」没在调（还没开始、已经停了、或者自己出问题停了），改不了目标");
        x.Executor.Logger.LogInformation("改目标「{Node}」：回路「{Loop}」目标 {Target}", node.DisplayName, loop.Name, target);
        return Task.FromResult<IReadOnlyDictionary<string, object?>?>(new Dictionary<string, object?> { ["回路"] = loop.Name, ["目标"] = target });
    }
}

internal sealed class RegulateStopExecutor : INodeExecutor
{
    public async Task<IReadOnlyDictionary<string, object?>?> ExecuteAsync(NodeExecution x)
    {
        var node = (RegulateStopNode)x.Node;
        var loop = Regulate.Loop(x, node.LoopId);
        var error = await Regulate.Service(x).StopAsync(x.Run.RunId, loop.Id, $"流程里的「{node.DisplayName}」").ConfigureAwait(false);
        if (error != null)
            throw new InvalidOperationException($"回路「{loop.Name}」停了，但安全输出 {loop.SafeOutput} 没写进设备：{error}");
        x.Executor.Logger.LogInformation("停止调节「{Node}」：回路「{Loop}」停了，输出写成 {Safe}", node.DisplayName, loop.Name, loop.SafeOutput);
        return new Dictionary<string, object?> { ["回路"] = loop.Name, ["安全输出"] = loop.SafeOutput };
    }
}

/// <summary>
/// 等到稳定：每秒看一次这个回路的实际值，进到「目标 ± Tolerance」里并且连着 HoldSeconds 秒没出去，这一步才做完。
/// 中间出去过就重新数。回路没在调就直接出错（不然会一直等）。运行页上是一张「等稳定」的卡，可以跳过、可以停流程。
/// </summary>
internal sealed class RegulateWaitExecutor : INodeExecutor
{
    public async Task<IReadOnlyDictionary<string, object?>?> ExecuteAsync(NodeExecution x)
    {
        var node = (RegulateWaitNode)x.Node;
        var ex = x.Executor;
        var loop = Regulate.Loop(x, node.LoopId);
        var service = Regulate.Service(x);
        var start = ex.Time.GetLocalNow();
        DateTimeOffset? inSince = null;
        var hold = TimeSpan.FromSeconds(Math.Max(0, node.HoldSeconds));
        var limit = node.TimeoutSeconds is { } t ? $"超过 {t:0} 秒还不稳算出错。" : "不限时间，一直等。";

        using var block = ex.Options.PauseOtherBranchesDuringWaits ? x.Run.WaitBlocks.Enter() : null;
        using var handle = ex.Interactions.Open(x.Run.RunId, node.NodeId, InteractionKind.StabilityWait,
            $"等回路「{loop.Name}」稳定", $"实际值进到目标 ± {node.Tolerance:0.###} 里，保持 {node.HoldSeconds:0} 秒。{limit}", null,
            new[] { new InteractionOptionDto(WaitExecutor.Skip, "跳过等待", false), new InteractionOptionDto(WaitExecutor.Stop, "停止流程", false) });

        while (true)
        {
            x.Ctx.Soft.ThrowIfCancellationRequested();
            var now = ex.Time.GetLocalNow();
            var status = service.Snapshot(x.Run.RunId).FirstOrDefault(s => s.LoopId == loop.Id);
            if (status == null || status.State is not ("running" or "holding"))
                throw new InvalidOperationException($"回路「{loop.Name}」没在调（还没开始、已经停了、或者自己出问题停了），等不到它稳定");

            var inside = status.State == "running" && status.Measured is { } m && Math.Abs(m - status.Target) <= node.Tolerance;
            inSince = inside ? inSince ?? now : null;
            var held = inSince is { } since ? now - since : TimeSpan.Zero;
            var elapsed = now - start;
            var where = status.Measured is { } v ? $"{loop.Name}：实际 {v:0.###} / 目标 {status.Target:0.###}" : $"{loop.Name}：还没读到实际值";
            handle.Update(r => r with
            {
                Details = new Dictionary<string, object?>
                {
                    ["stable"] = inside && held >= hold ? 1 : 0,
                    ["total"] = 1,
                    ["elapsedSeconds"] = Math.Round(elapsed.TotalSeconds),
                    ["timeoutSeconds"] = node.TimeoutSeconds,
                    ["unstable"] = new[] { inside ? $"{where}，已保持 {held.TotalSeconds:0} / {hold.TotalSeconds:0} 秒" : where },
                },
            });

            if (inside && held >= hold)
            {
                handle.Complete(InteractionResolution.Satisfied, null);
                ex.Logger.LogInformation("等到稳定「{Node}」：回路「{Loop}」稳了（等了 {Seconds:0} 秒）", node.DisplayName, loop.Name, elapsed.TotalSeconds);
                return new Dictionary<string, object?> { ["回路"] = loop.Name, ["实际"] = status.Measured, ["目标"] = status.Target, ["等了秒"] = Math.Round(elapsed.TotalSeconds) };
            }
            if (node.TimeoutSeconds is { } max && elapsed.TotalSeconds > max)
                throw new TimeoutException($"等回路「{loop.Name}」稳定超时（{max:0} 秒）：{where}");

            using var delayCts = CancellationTokenSource.CreateLinkedTokenSource(x.Ctx.Soft);
            var winner = await Task.WhenAny(handle.Response, Task.Delay(TimeSpan.FromSeconds(1), ex.Time, delayCts.Token)).ConfigureAwait(false);
            delayCts.Cancel();
            x.Ctx.Soft.ThrowIfCancellationRequested();
            if (winner == handle.Response)
            {
                await WaitExecutor.OnChoiceAsync(x, await handle.Response.ConfigureAwait(false), "等到稳定").ConfigureAwait(false);
                return null;
            }
        }
    }
}
