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
