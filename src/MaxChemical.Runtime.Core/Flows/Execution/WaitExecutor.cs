using System.Globalization;
using DevicePlugins.Devices;
using MaxChemical.Contracts;
using Microsoft.Extensions.Logging;

namespace MaxChemical.Runtime.Core.Flows.Execution;

/// <summary>
/// 等待（旧引擎 ExecuteWaitCommandAsync 的三种）。旧引擎在这里弹对话框、靠对话框计时；现在全部由 Runtime 计时，
/// 发一个交互请求给界面显示，没有任何客户端在线也照常走（架构 3.2 原则 4、附录 B）。
///
/// 固定时长：到点自动继续；可以「跳过等待」或「停止流程」。
/// 等稳定：每秒看一次所选设备的 IsStable（驱动没这个字段 / 读不到算稳定，不卡流程），都稳定后再停留固定时长；
///        超过 StabilityTimeoutSeconds 还不稳定算出错。
/// 条件等待：每 CheckIntervalSeconds 判断一次；超时不算失败，节点直接结束；条件满足后请人确认继续
///        （配置了 ConditionConfirmTimeoutSeconds 时到点自动继续）。
/// 等待期间其它前台分支在节点之间停住（FlowOptions.PauseOtherBranchesDuringWaits）。
/// 续跑时固定时长只等剩下的时间。
/// </summary>
internal sealed class WaitExecutor : INodeExecutor
{
    internal const string Skip = "skip";
    internal const string Stop = "stop";
    private const string Continue = "continue";

    public async Task<IReadOnlyDictionary<string, object?>?> ExecuteAsync(NodeExecution x)
    {
        var node = (WaitNode)x.Node;
        switch (node.Mode)
        {
            case WaitMode.Condition:
                await ConditionAsync(x, node).ConfigureAwait(false);
                break;
            case WaitMode.Stability:
                if (x.Frame.Phase != "dwell" && !await StabilityAsync(x, node).ConfigureAwait(false)) break;
                await CountdownAsync(x, node, Duration(x, node), stabilized: true).ConfigureAwait(false);
                break;
            default:
                await CountdownAsync(x, node, Duration(x, node), stabilized: false).ConfigureAwait(false);
                break;
        }
        return null;
    }

    private static TimeSpan Duration(NodeExecution x, WaitNode node)
    {
        var value = ExpressionEvaluator.Resolve(node.Duration, x.Run);
        var n = 5.0;
        if (value != null && !double.TryParse(Values.Format(value), NumberStyles.Float, CultureInfo.InvariantCulture, out n))
        {
            x.Executor.Logger.LogWarning("等待「{Node}」的时长「{Raw}」求出来是 {Value}，不是数字，按 5 {Unit} 处理", node.DisplayName, node.Duration, Values.Format(value), UnitText(node.Unit));
            n = 5;
        }
        n = Math.Max(0, n);
        return node.Unit switch
        {
            WaitTimeUnit.Milliseconds => TimeSpan.FromMilliseconds(n),
            WaitTimeUnit.Minutes => TimeSpan.FromMinutes(n),
            WaitTimeUnit.Hours => TimeSpan.FromHours(n),
            _ => TimeSpan.FromSeconds(n),
        };
    }

    // ---- 固定时长（也是等稳定的第二阶段） ----

    private static async Task CountdownAsync(NodeExecution x, WaitNode node, TimeSpan span, bool stabilized)
    {
        var ex = x.Executor;
        var now = ex.Time.GetLocalNow();
        var deadline = x.Frame.WaitDeadline ?? now + span;   // 续跑时沿用上次的到点时间
        x.Run.Frames.Update(x.Frame, f =>
        {
            f.WaitDeadline = deadline;
            f.Phase = "dwell";
        });

        var title = stabilized
            ? $"设备已稳定，停留 {Human(span)}"
            : !string.IsNullOrWhiteSpace(node.Description) && node.Description != "等待指定时间" ? node.Description! : $"等待 {Human(span)}";

        using var block = x.Executor.Options.PauseOtherBranchesDuringWaits ? x.Run.WaitBlocks.Enter() : null;
        using var handle = ex.Interactions.Open(x.Run.RunId, node.NodeId, InteractionKind.Countdown, title,
            "时间到了自动继续。", deadline,
            new[] { new InteractionOptionDto(Skip, "跳过等待", false), new InteractionOptionDto(Stop, "停止流程", false) },
            new Dictionary<string, object?> { ["seconds"] = span.TotalSeconds, ["residenceTime"] = node.IsResidenceTimeWait });

        var left = deadline - ex.Time.GetLocalNow();
        if (left > TimeSpan.Zero)
        {
            using var delayCts = CancellationTokenSource.CreateLinkedTokenSource(x.Ctx.Soft);
            var delay = Task.Delay(left, ex.Time, delayCts.Token);
            var winner = await Task.WhenAny(handle.Response, delay).ConfigureAwait(false);
            delayCts.Cancel();
            x.Ctx.Soft.ThrowIfCancellationRequested();
            if (winner == handle.Response)
            {
                await OnChoiceAsync(x, await handle.Response.ConfigureAwait(false), "倒计时").ConfigureAwait(false);
                return;
            }
        }
        handle.Complete(InteractionResolution.DeadlineReached, null);
        ex.Logger.LogInformation("等待「{Node}」完成（{Span}）", node.DisplayName, Human(span));
    }

    // ---- 等稳定 ----

    /// <returns>false 表示有人点了跳过（整个节点结束）。</returns>
    private static async Task<bool> StabilityAsync(NodeExecution x, WaitNode node)
    {
        var ex = x.Executor;
        var devices = new List<(string Id, IDevice Device)>();
        foreach (var id in node.StabilityDeviceIds)
        {
            if (ex.Devices.TryGetDevice(id, out var d)) devices.Add((id, d));
            else ex.Logger.LogWarning("等稳定：设备 {Id} 不在设备注册表里，不看它", id);
        }
        if (devices.Count == 0) return true;

        x.Run.Frames.Update(x.Frame, f => f.Phase = "stability");
        var start = ex.Time.GetLocalNow();
        var timeout = TimeSpan.FromSeconds(Math.Max(0, node.StabilityTimeoutSeconds));
        string Name(string id) => x.Run.Flow.DeviceDisplayNames.TryGetValue(id, out var n) ? n : id;

        using var block = x.Executor.Options.PauseOtherBranchesDuringWaits ? x.Run.WaitBlocks.Enter() : null;
        using var handle = ex.Interactions.Open(x.Run.RunId, node.NodeId, InteractionKind.StabilityWait,
            $"等待 {devices.Count} 台设备稳定", $"都稳定后再停留 {Human(Duration(x, node))}。超过 {timeout.TotalSeconds:0} 秒还不稳定算出错。", null,
            new[] { new InteractionOptionDto(Skip, "跳过等待", false), new InteractionOptionDto(Stop, "停止流程", false) });

        while (true)
        {
            x.Ctx.Soft.ThrowIfCancellationRequested();
            var unstable = devices.Where(d => !IsStable(d.Device)).Select(d => Name(d.Id)).ToList();
            var elapsed = ex.Time.GetLocalNow() - start;
            handle.Update(r => r with
            {
                Details = new Dictionary<string, object?>
                {
                    ["stable"] = devices.Count - unstable.Count,
                    ["total"] = devices.Count,
                    ["elapsedSeconds"] = Math.Round(elapsed.TotalSeconds),
                    ["timeoutSeconds"] = timeout.TotalSeconds,
                    ["unstable"] = unstable,
                },
            });

            if (unstable.Count == 0)
            {
                handle.Complete(InteractionResolution.Satisfied, null);
                ex.Logger.LogInformation("等待「{Node}」：设备都稳定了（{Seconds:0} 秒）", node.DisplayName, elapsed.TotalSeconds);
                return true;
            }
            if (elapsed > timeout)
                throw new TimeoutException($"等待设备稳定超时（{timeout.TotalSeconds:0} 秒）：{string.Join("、", unstable)}");

            using var delayCts = CancellationTokenSource.CreateLinkedTokenSource(x.Ctx.Soft);
            var winner = await Task.WhenAny(handle.Response, Task.Delay(TimeSpan.FromSeconds(1), ex.Time, delayCts.Token)).ConfigureAwait(false);
            delayCts.Cancel();
            x.Ctx.Soft.ThrowIfCancellationRequested();
            if (winner == handle.Response)
            {
                await OnChoiceAsync(x, await handle.Response.ConfigureAwait(false), "等稳定").ConfigureAwait(false);
                return false;
            }
        }
    }

    /// <summary>驱动状态里的 IsStable。没有这个字段、读不出来、读状态出错都算稳定，不卡流程（和旧引擎一样）。</summary>
    private static bool IsStable(IDevice device)
    {
        try
        {
            var states = device.GetCurrentState()?.States;
            if (states == null || !states.TryGetValue("IsStable", out var raw)) return true;
            if (raw is bool b) return b;
            return raw == null || !bool.TryParse(raw.ToString(), out var parsed) || parsed;
        }
        catch (Exception)
        {
            return true;
        }
    }

    // ---- 条件等待 ----

    private static async Task ConditionAsync(NodeExecution x, WaitNode node)
    {
        var ex = x.Executor;
        var cond = node.Until!;
        var expr = ExpressionEvaluator.Describe(cond);
        var start = ex.Time.GetLocalNow();
        var interval = TimeSpan.FromSeconds(Math.Max(0.05, node.CheckIntervalSeconds));
        var lastStale = "";

        while (true)
        {
            x.Ctx.Soft.ThrowIfCancellationRequested();
            if (node.ConditionTimeoutSeconds is { } limit && (ex.Time.GetLocalNow() - start).TotalSeconds >= limit)
            {
                // 超时 = 条件没满足，节点正常结束（不算失败），和旧引擎一样
                ex.Logger.LogInformation("条件等待「{Node}」超时（{Limit} 秒），条件 {Expr} 没满足，节点结束{Why}", node.DisplayName, limit, expr, lastStale.Length > 0 ? $"（读数旧了：{lastStale}）" : "");
                if (lastStale.Length > 0) x.Run.SetMessage($"「{node.DisplayName}」等到超时，条件没满足：读数旧了（{lastStale}）");
                return;
            }

            object? left = null, right = null;
            bool met;
            // 读数旧了：当成出错就停在这里；当成不成立 / 等它更新都是接着等
            var stale = ExpressionEvaluator.StaleOperands(cond, x.Run, ex.Time.GetLocalNow());
            if (stale.Count > 0 && cond.Stale!.Action == StaleAction.Error)
                throw new InvalidOperationException($"读数旧了：{string.Join("，", stale)}（超过 {cond.Stale.Seconds:0.#} s 没更新）");
            var staleKey = string.Join("，", stale);
            if (staleKey != lastStale)
            {
                // 旧没旧变了才说一声（等的时候到底是条件不成立还是读数旧了，运行页上看得出来）
                if (stale.Count > 0)
                {
                    ex.Logger.LogInformation("条件等待「{Node}」：读数旧了（{Stale}），用到它的条件按不成立算", node.DisplayName, staleKey);
                    x.Run.SetMessage($"「{node.DisplayName}」读数旧了（{staleKey}），接着等");
                }
                lastStale = staleKey;
            }
            if (stale.Count > 0) { try { met = ExpressionEvaluator.EvaluateStaleAsFalse(cond, x.Run, ex.Time.GetLocalNow()); } catch (Exception) { met = false; } }
            else try
            {
                met = ExpressionEvaluator.Evaluate(cond, x.Run, out left, out right);
            }
            catch (Exception e)
            {
                ex.Logger.LogError(e, "条件等待「{Node}」的条件求值出错，按不成立处理", node.DisplayName);
                met = false;
            }

            if (met)
            {
                ex.Logger.LogInformation("条件等待「{Node}」：条件满足 {Expr}（当前 {Left}）", node.DisplayName, expr, Values.Format(left));
                if (await ConfirmAsync(x, node, expr, left, right).ConfigureAwait(false)) return;
            }

            await ex.DelayAsync(interval, x.Ctx.Soft).ConfigureAwait(false);
        }
    }

    /// <returns>true：继续（节点结束）。</returns>
    private static async Task<bool> ConfirmAsync(NodeExecution x, WaitNode node, string expr, object? left, object? right)
    {
        var ex = x.Executor;
        var confirmTimeout = ex.Options.ConditionConfirmTimeoutSeconds;
        var deadline = confirmTimeout > 0 ? ex.Time.GetLocalNow() + TimeSpan.FromSeconds(confirmTimeout) : (DateTimeOffset?)null;

        using var block = ex.Options.PauseOtherBranchesDuringWaits ? x.Run.WaitBlocks.Enter() : null;
        using var handle = ex.Interactions.Open(x.Run.RunId, node.NodeId, InteractionKind.ConditionMet,
            node.IsWarning ? "注意：条件已满足" : "条件已满足",
            $"{expr}，当前值 {Values.Format(left)}。确认后继续执行。", deadline,
            new[] { new InteractionOptionDto(Continue, "继续执行", true), new InteractionOptionDto(Stop, "停止流程", false) },
            new Dictionary<string, object?>
            {
                ["condition"] = expr,
                ["parameter"] = node.Until!.Left,
                ["currentValue"] = left,
                ["threshold"] = right,
                ["isWarning"] = node.IsWarning,
                ["asyncMode"] = node.RunAsync,
            });

        string? choice;
        if (deadline is { } d)
        {
            using var delayCts = CancellationTokenSource.CreateLinkedTokenSource(x.Ctx.Soft);
            var winner = await Task.WhenAny(handle.Response, Task.Delay(d - ex.Time.GetLocalNow(), ex.Time, delayCts.Token)).ConfigureAwait(false);
            delayCts.Cancel();
            x.Ctx.Soft.ThrowIfCancellationRequested();
            if (winner != handle.Response)
            {
                handle.Complete(InteractionResolution.DeadlineReached, Continue);
                ex.Logger.LogInformation("条件等待「{Node}」：{Seconds} 秒没人确认，按配置自动继续", node.DisplayName, confirmTimeout);
                return true;
            }
            choice = await handle.Response.ConfigureAwait(false);
        }
        else
        {
            choice = await handle.Response.WaitAsync(x.Ctx.Soft).ConfigureAwait(false);
        }

        if (choice == Continue) return true;
        await OnChoiceAsync(x, choice, "条件确认").ConfigureAwait(false);
        return true;
    }

    internal static async Task OnChoiceAsync(NodeExecution x, string? choice, string where)
    {
        if (choice == Stop)
        {
            x.Executor.Logger.LogInformation("有人在{Where}里选择了停止流程", where);
            await x.Executor.Control.RequestStopAsync(x.Run, $"有人在「{x.Node.DisplayName}」的{where}里点了停止").ConfigureAwait(false);
            x.Ctx.Soft.ThrowIfCancellationRequested();
            throw new OperationCanceledException("流程已停止");
        }
        if (choice == Skip)
        {
            x.Executor.Logger.LogInformation("有人跳过了「{Node}」的{Where}", x.Node.DisplayName, where);
            return;
        }
        // 请求被作废（流程停止 / 结束）
        x.Ctx.Soft.ThrowIfCancellationRequested();
    }

    private static string Human(TimeSpan t)
    {
        if (t.TotalHours >= 1) return $"{t.TotalHours:0.##} 小时";
        if (t.TotalMinutes >= 1) return $"{t.TotalMinutes:0.##} 分钟";
        if (t.TotalSeconds >= 1) return $"{t.TotalSeconds:0.##} 秒";
        return $"{t.TotalMilliseconds:0} 毫秒";
    }

    private static string UnitText(WaitTimeUnit u) => u switch
    {
        WaitTimeUnit.Milliseconds => "毫秒",
        WaitTimeUnit.Minutes => "分钟",
        WaitTimeUnit.Hours => "小时",
        _ => "秒",
    };
}
