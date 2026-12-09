using MaxChemical.Contracts;
using Microsoft.Extensions.Logging;

namespace MaxChemical.Runtime.Core.Flows.Execution;

/// <summary>条件判断（旧引擎 ExecuteIfCommandAsync）。续跑时走上次选中的分支，不重新判断。</summary>
internal sealed class IfExecutor : INodeExecutor
{
    public async Task<IReadOnlyDictionary<string, object?>?> ExecuteAsync(NodeExecution x)
    {
        var node = (IfNode)x.Node;
        bool result;
        ResumePlan? plan = null;
        if (x.Plan?.Get(FrameKind.Sequence, x.Path + "/then") != null || x.Plan?.HasAt(x.Path + "/then") == true)
        {
            result = true;
            plan = x.Plan;
        }
        else if (x.Plan?.Get(FrameKind.Sequence, x.Path + "/else") != null || x.Plan?.HasAt(x.Path + "/else") == true)
        {
            result = false;
            plan = x.Plan;
        }
        else
        {
            result = ExpressionEvaluator.Evaluate(node.Condition, x.Run, out var left, out var right);
            x.Executor.Logger.LogInformation("条件判断「{Node}」：{Expr}（左 = {Left}，右 = {Right}）→ {Result}",
                node.DisplayName, ExpressionEvaluator.Describe(node.Condition), Values.Format(left), Values.Format(right), result);
        }

        // 没走的分支不算进总节点数，进度才能到 100%
        if (plan == null) x.Run.AddTotal(-FlowCompiler.CountNodes(result ? node.Else : node.Then));
        await x.Executor.ExecuteSequenceAsync(x.Run, result ? node.Then : node.Else, x.Path + (result ? "/then" : "/else"), x.Ctx, plan,
            x.Frame, f => f.Phase = RunFrame.Done).ConfigureAwait(false);
        return null;
    }
}

/// <summary>设置变量（旧引擎 ExecuteSetVariableCommandAsync）。值求值后按类型转换；变量同时写到 Tag「var.变量名」。</summary>
internal sealed class SetVariableExecutor : INodeExecutor
{
    public Task<IReadOnlyDictionary<string, object?>?> ExecuteAsync(NodeExecution x)
    {
        var node = (SetVariableNode)x.Node;
        var resolved = ExpressionEvaluator.Resolve(node.Value, x.Run);
        var value = ExpressionEvaluator.ConvertTo(resolved, node.VariableType);
        x.Run.SetVariable(node.Variable, value, node.NodeId);
        x.Executor.Logger.LogInformation("设置变量 {Name} = {Value}（{Type}）", node.Variable, Values.Format(value), node.VariableType);
        return Task.FromResult<IReadOnlyDictionary<string, object?>?>(null);
    }
}

/// <summary>结束节点（旧引擎 ExecuteEndCommandAsync）：结束整个流程，算正常完成。</summary>
internal sealed class EndExecutor : INodeExecutor
{
    public Task<IReadOnlyDictionary<string, object?>?> ExecuteAsync(NodeExecution x)
    {
        x.Executor.Logger.LogInformation("执行结束节点「{Node}」，结束整个流程", x.Node.DisplayName);
        x.Run.RequestEnd();
        return Task.FromResult<IReadOnlyDictionary<string, object?>?>(null);
    }
}
