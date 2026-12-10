using MaxChemical.Contracts;
using Microsoft.Extensions.Logging;

namespace MaxChemical.Runtime.Core.Flows.Execution;

/// <summary>
/// 「样品」（资源调度第 5 批）：新建 / 移到 / 用完只是记一笔（现在没有机械手，不真的搬）；
/// 等样品到位每秒看一次位置上有没有样品（人放好、扫完码），可以跳过或停止，最多等多久到了按设的办。
/// 输出写进这一步（运行记录里看得到样品码和位置）。
/// </summary>
internal sealed class SampleExecutor : INodeExecutor
{
    private const string Skip = "skip";
    private const string Stop = "stop";

    public async Task<IReadOnlyDictionary<string, object?>?> ExecuteAsync(NodeExecution x)
    {
        var node = (SampleNode)x.Node;
        var book = x.Executor.Control.Samples ?? throw new InvalidOperationException("样品记录没开，「样品」这一步做不了");
        var by = $"流程「{x.Run.Flow.Name}」";
        switch (node.Action)
        {
            case "create":
            {
                var (code, where) = book.Create(x.Run.RunId, x.Run.Flow.Name, node.NodeId, x.Path, node.DisplayName, x.Run.Simulation, node.LocationId!, node.Slot, node.Container, node.Content);
                x.Executor.Logger.LogInformation("「{Node}」新建样品 {Code}，放在 {Where}", node.DisplayName, code, where);
                return new Dictionary<string, object?> { ["样品"] = code, ["位置"] = where };
            }
            case "move":
            {
                var (code, where) = book.MoveLatest(x.Run.RunId, node.From!, node.LocationId!, node.Slot, by);
                x.Executor.Logger.LogInformation("「{Node}」把样品 {Code} 记到 {Where}", node.DisplayName, code, where);
                return new Dictionary<string, object?> { ["样品"] = code, ["位置"] = where };
            }
            case "used":
            {
                var code = book.UseLatest(x.Run.RunId, node.From!, by);
                return new Dictionary<string, object?> { ["样品"] = code, ["结果"] = "用完了" };
            }
            default:
                return await WaitAsync(x, node, book).ConfigureAwait(false);
        }
    }

    private static async Task<IReadOnlyDictionary<string, object?>?> WaitAsync(NodeExecution x, SampleNode node, ISampleBook book)
    {
        var ex = x.Executor;
        var where = book.Describe(node.LocationId!, node.Slot) ?? throw new InvalidOperationException($"没有位置「{node.LocationId}」（样品页里删了？）");
        // 从什么时候开始等（续跑时沿用上次的，最多等多久也不重新算）：这以后放上去的、这次运行的样品才算
        var start = x.Frame.Phase is { } ph && ph.StartsWith("sample:", StringComparison.Ordinal)
            && DateTimeOffset.TryParse(ph["sample:".Length..], System.Globalization.CultureInfo.InvariantCulture, System.Globalization.DateTimeStyles.RoundtripKind, out var st) ? st : ex.Time.GetLocalNow();
        var deadline = x.Frame.WaitDeadline ?? (node.MaxWaitMinutes is { } m ? start + TimeSpan.FromMinutes(m) : (DateTimeOffset?)null);
        x.Run.Frames.Update(x.Frame, f =>
        {
            f.Phase = "sample:" + start.ToString("O", System.Globalization.CultureInfo.InvariantCulture);
            f.WaitDeadline = deadline;
        });
        if (book.Present(node.LocationId!, node.Slot, x.Run.RunId, start)) return new Dictionary<string, object?> { ["位置"] = where, ["结果"] = "已经在了" };

        using var block = ex.Options.PauseOtherBranchesDuringWaits ? x.Run.WaitBlocks.Enter() : null;
        using var handle = ex.Interactions.Open(x.Run.RunId, node.NodeId, InteractionKind.SampleWait,
            $"等样品放到「{where}」", "放好以后在样品页扫码（先扫样品，再扫位置），流程自己往下走。之前就放在那里的、别的实验的样品不算。", deadline,
            new[] { new InteractionOptionDto(Skip, "不等了，接着做", false), new InteractionOptionDto(Stop, "停止流程", false) },
            new Dictionary<string, object?> { ["where"] = where, ["since"] = start, ["maxMinutes"] = node.MaxWaitMinutes });

        while (true)
        {
            x.Ctx.Soft.ThrowIfCancellationRequested();
            if (book.Present(node.LocationId!, node.Slot, x.Run.RunId, start))
            {
                handle.Complete(InteractionResolution.Satisfied, null);
                ex.Logger.LogInformation("「{Node}」：样品放到 {Where} 了", node.DisplayName, where);
                return new Dictionary<string, object?> { ["位置"] = where, ["结果"] = "放好了", ["等了"] = $"{(ex.Time.GetLocalNow() - start).TotalMinutes:0.#} min" };
            }
            if (deadline is { } d && ex.Time.GetLocalNow() >= d)
            {
                handle.Complete(InteractionResolution.DeadlineReached, null);
                if (node.OnTimeout == "continue")
                {
                    ex.Logger.LogWarning("「{Node}」等了 {Minutes} min 样品还没放到 {Where}，接着做", node.DisplayName, node.MaxWaitMinutes, where);
                    return new Dictionary<string, object?> { ["位置"] = where, ["结果"] = "没等到，接着做了" };
                }
                throw new TimeoutException($"等了 {node.MaxWaitMinutes:0.#} min，样品还没放到「{where}」");
            }
            using var delayCts = CancellationTokenSource.CreateLinkedTokenSource(x.Ctx.Soft);
            var winner = await Task.WhenAny(handle.Response, Task.Delay(TimeSpan.FromSeconds(1), ex.Time, delayCts.Token)).ConfigureAwait(false);
            delayCts.Cancel();
            x.Ctx.Soft.ThrowIfCancellationRequested();
            if (winner != handle.Response) continue;
            var choice = await handle.Response.ConfigureAwait(false);
            if (choice == Stop)
            {
                await ex.Control.RequestStopAsync(x.Run, $"有人在「{node.DisplayName}」等样品时点了停止").ConfigureAwait(false);
                x.Ctx.Soft.ThrowIfCancellationRequested();
                throw new OperationCanceledException("流程已停止");
            }
            if (choice == Skip)
            {
                ex.Logger.LogInformation("有人不等「{Node}」的样品了", node.DisplayName);
                return new Dictionary<string, object?> { ["位置"] = where, ["结果"] = "有人点了不等" };
            }
            x.Ctx.Soft.ThrowIfCancellationRequested();
        }
    }
}
