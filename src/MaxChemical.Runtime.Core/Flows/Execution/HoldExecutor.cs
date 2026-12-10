using MaxChemical.Contracts;
using Microsoft.Extensions.Logging;

namespace MaxChemical.Runtime.Core.Flows.Execution;

/// <summary>
/// 「连着用」：里面用到的轮流用设备一起借（轮到才往下走），里面的步骤按顺序做，做完（出错、被停止也一样）先做「交出去之前」的指令再一起还。
/// 续跑（Runtime 重启后）：重新借；重启前借着的设备在恢复时已经标成「要人看」，有人确认以后才借得到。
/// </summary>
internal sealed class HoldExecutor : INodeExecutor
{
    public async Task<IReadOnlyDictionary<string, object?>?> ExecuteAsync(NodeExecution x)
    {
        var node = (HoldNode)x.Node;
        var ex = x.Executor;
        var prefix = $"{x.Path}/h";

        // 只拉起后台分支（续跑时这一段上次已经越过了）：不借设备，只把下面还在后台跑的拉起来
        if (x.Ctx.ResumeInBackground)
        {
            await ex.ExecuteSequenceAsync(x.Run, node.Body, prefix, x.Ctx, x.Plan).ConfigureAwait(false);
            return null;
        }

        await using var lease = await ex.Control.AcquireTurnsAsync(x.Run, node.DeviceIds, node, node.DisplayName, x.Ctx).ConfigureAwait(false);
        if (lease != null) ex.Logger.LogInformation("「{Node}」借到了设备，开始连着做", node.DisplayName);
        // 里面的步骤用这一段借着的设备，不用再借（同一个实验另一路要用得排队）
        var held = new HashSet<string>(x.Ctx.HeldTurns ?? new HashSet<string>(), StringComparer.Ordinal);
        foreach (var id in node.DeviceIds) held.Add(id);
        await ex.ExecuteSequenceAsync(x.Run, node.Body, prefix, x.Ctx with { HeldTurns = held }, x.Plan?.HasAt(prefix) == true ? x.Plan : null).ConfigureAwait(false);
        return null;
    }
}
