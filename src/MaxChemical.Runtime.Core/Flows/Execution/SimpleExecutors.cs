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
            // 读数旧了怎么办：等它更新 / 当成出错 / 当成不成立
            var stale = ExpressionEvaluator.StaleOperands(node.Condition, x.Run, x.Executor.Time.GetLocalNow());
            if (stale.Count > 0 && node.Condition.Stale!.Action == StaleAction.Wait)
            {
                // 只在开始等的时候说一声（不每秒记一条）
                x.Executor.Logger.LogInformation("条件判断「{Node}」：读数旧了（{Stale}），等它更新", node.DisplayName, string.Join("，", stale));
                x.Run.SetMessage($"「{node.DisplayName}」在等读数更新（{string.Join("，", stale)}）");
                while (stale.Count > 0)
                {
                    await x.Executor.DelayAsync(TimeSpan.FromSeconds(1), x.Ctx.Soft).ConfigureAwait(false);
                    stale = ExpressionEvaluator.StaleOperands(node.Condition, x.Run, x.Executor.Time.GetLocalNow());
                }
            }
            if (stale.Count > 0 && node.Condition.Stale!.Action == StaleAction.Error)
                throw new InvalidOperationException($"读数旧了：{string.Join("，", stale)}（超过 {node.Condition.Stale.Seconds:0.#} s 没更新）");
            if (stale.Count > 0)
            {
                // 每一条单独看：「或」里另一条读数是新的、成立，照样走「是」
                result = ExpressionEvaluator.EvaluateStaleAsFalse(node.Condition, x.Run, x.Executor.Time.GetLocalNow());
                x.Executor.Logger.LogWarning("条件判断「{Node}」：读数旧了（{Stale}），用到它的那条按「不成立」算 → {Result}", node.DisplayName, string.Join("，", stale), result);
                x.Run.SetMessage($"「{node.DisplayName}」读数旧了（{string.Join("，", stale)}），用到它的条件按不成立算");
            }
            else
            {
                result = ExpressionEvaluator.Evaluate(node.Condition, x.Run, out var left, out var right);
                x.Executor.Logger.LogInformation("条件判断「{Node}」：{Expr}（左 = {Left}，右 = {Right}）→ {Result}",
                    node.DisplayName, ExpressionEvaluator.Describe(node.Condition), Values.Format(left), Values.Format(right), result);
            }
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

/// <summary>记一笔：读数 / 变量当时的值记成这一步的输出（运行记录里就有了），备注里的 ${变量} 换成当时的值。</summary>
internal sealed class LogExecutor : INodeExecutor
{
    public Task<IReadOnlyDictionary<string, object?>?> ExecuteAsync(NodeExecution x)
    {
        var node = (LogNode)x.Node;
        var outputs = new Dictionary<string, object?>(StringComparer.Ordinal);
        foreach (var item in node.Items)
        {
            object? v;
            // 包成 ${…} 求值：读不到的读数是 null（不会把这几个字本身记下来）
            try { v = ExpressionEvaluator.Resolve(item.StartsWith('$') ? item : "${" + item + "}", x.Run); }
            catch (Exception ex) { x.Executor.Logger.LogWarning(ex, "记一笔「{Item}」求值出错", item); v = null; }
            var label = LabelOf(item);
            while (outputs.ContainsKey(label)) label += "'";
            outputs[label] = v;
        }
        if (node.Note != null) outputs["备注"] = FlowText.Fill(node.Note, x.Run);
        x.Executor.Logger.LogInformation("记一笔「{Node}」：{Values}", node.DisplayName, string.Join("，", outputs.Select(kv => $"{kv.Key}={Values.Format(kv.Value)}")));
        return Task.FromResult<IReadOnlyDictionary<string, object?>?>(outputs);
    }

    /// <summary>「碳化硅#1.获取温度.T1」→「T1（碳化硅#1）」；「$流速」→「流速」。</summary>
    internal static string LabelOf(string item)
    {
        var t = item.Trim();
        if (t.StartsWith('$')) return ExpressionEvaluator.ExtractActualVariableName(t);
        var parts = t.Split('.');
        return parts.Length >= 3 ? $"{string.Join(".", parts.Skip(2))}（{parts[0]}）" : t;
    }
}

/// <summary>发通知：交给通知服务（设置 · 通知）去发；发不出去不让流程停，结果写进这一步的输出。</summary>
internal sealed class NotifyExecutor : INodeExecutor
{
    public Task<IReadOnlyDictionary<string, object?>?> ExecuteAsync(NodeExecution x)
    {
        var node = (NotifyNode)x.Node;
        var title = FlowText.Fill(node.Title, x.Run);
        var lines = node.Text == null ? new List<string>() : FlowText.Fill(node.Text, x.Run).Replace("\r\n", "\n").Split('\n').Select(l => l.TrimEnd()).Where(l => l.Length > 0).ToList();
        lines.Add($"流程「{x.Run.Flow.Name}」· {node.DisplayName}");
        string result;
        try { result = x.Executor.Control.Notify(new FlowNotice(x.Run.RunId, x.Run.Flow.Name, node.NodeId, title, lines, node.Level, node.ChannelIds, x.Run.Simulation, node.UserIds)); }
        catch (Exception ex) { x.Executor.Logger.LogWarning(ex, "流程里的通知没交出去"); result = "没发：" + ex.Message; }
        x.Executor.Logger.LogInformation("发通知「{Title}」：{Result}", title, result);
        return Task.FromResult<IReadOnlyDictionary<string, object?>?>(new Dictionary<string, object?> { ["标题"] = title, ["结果"] = result });
    }
}

/// <summary>文字里的 ${变量} / ${设备名.命令.读回名} 换成当时的值（求不出来写「—」）。</summary>
internal static class FlowText
{
    private static readonly System.Text.RegularExpressions.Regex Slot = new(@"\$\{([^}]{1,120})\}", System.Text.RegularExpressions.RegexOptions.Compiled);

    public static string Fill(string text, IExpressionScope scope) => Slot.Replace(text, m =>
    {
        try { return ExpressionEvaluator.Resolve("${" + m.Groups[1].Value + "}", scope) is { } v ? Values.Format(v) : "—"; }
        catch (Exception) { return "—"; }
    });
}
