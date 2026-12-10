using System.Diagnostics;
using DevicePlugins.Devices;
using MaxChemical.Contracts;
using Microsoft.Extensions.Logging;

namespace MaxChemical.Runtime.Core.Flows.Execution;

/// <summary>
/// 设备命令（旧引擎 ExecuteDeviceCommandAsync）。设备经注册表找，不再从画布要。
/// 参数 = 驱动命令的参数模板 + 节点覆盖值；优先调用 AsyncAction，只有同步 Action 的放到线程池执行。
///
/// 驱动的命令不能中途取消：停止 / 出错中止时最多再等 CommandGraceSeconds，还没做完就不再等（命令仍在驱动里跑，日志里记下）。
/// 结束节点不打断设备命令。
/// </summary>
internal sealed class DeviceCommandExecutor : INodeExecutor
{
    public async Task<IReadOnlyDictionary<string, object?>?> ExecuteAsync(NodeExecution x)
    {
        var node = (DeviceCommandNode)x.Node;
        var ex = x.Executor;
        var label = x.Run.Flow.DeviceDisplayNames.TryGetValue(node.DeviceId, out var dn) ? $"{dn}({node.DeviceId})" : node.DeviceId;

        if (!ex.Devices.TryGetDevice(node.DeviceId, out var device))
            throw new InvalidOperationException($"设备 {label} 不在设备注册表里（被卸载了？）");

        var command = device.Commands?.FirstOrDefault(c => c.Name == node.CommandName)
                      ?? throw new InvalidOperationException($"设备 {label} 不支持命令「{node.CommandName}」");
        if (command.AsyncAction == null && command.Action == null)
            throw new InvalidOperationException($"设备命令「{command.Name}」既没有 Action 也没有 AsyncAction");

        var input = CommandParameters.Build(command, ResolveParameters(x, node, command));
        ex.Logger.LogInformation("执行设备命令开始：节点「{Node}」设备 {Device} 命令 {Command} 参数 {Params}",
            node.DisplayName, label, command.Name, CommandParameters.Format(input));

        // 这台设备上一条超时放弃的命令还没回：先等它（不然重试会和它叠在一起，比如加了两次料）
        if (x.Run.BusyDevices.TryGetValue(node.DeviceId, out var busy) && !busy.IsCompleted)
        {
            ex.Logger.LogWarning("设备 {Device} 上一条超时的命令还没回，等它做完再发 {Command}", label, command.Name);
            using var busyCts = x.Ctx.Limit.CanBeCanceled ? CancellationTokenSource.CreateLinkedTokenSource(x.Ctx.Soft, x.Ctx.Limit) : null;
            try { await busy.WaitAsync(busyCts?.Token ?? x.Ctx.Soft).ConfigureAwait(false); }
            catch (Exception e) when (e is not OperationCanceledException) { }   // 那条命令自己出错：不管，接着发这条
        }

        // 轮流用的设备（机械手、天平……）：这一步前借，做完还（在「连着用」里已经借着了就不用）
        await using var turn = await ex.Control.AcquireTurnsAsync(x.Run, new[] { node.DeviceId }, null, node.DisplayName, x.Ctx).ConfigureAwait(false);

        ex.Control.SaveCheckpointNow(x.Run);   // 命令发出前落盘：断电后知道这条命令可能已经发出去了
        var sw = Stopwatch.StartNew();
        // 驱动的 AsyncAction 在第一个 await 之前可能做同步的通讯，放到线程池里，不占执行器的线程
        var work = command.AsyncAction != null
            ? Task.Run(() => command.AsyncAction(input))
            : Task.Run(() => command.Action!(input));

        DeviceParameters output;
        // 有「最多做多久」时到点也不再等（驱动里的命令停不下来：和流程停止一样记成没等完的命令）
        using var waitCts = x.Ctx.Limit.CanBeCanceled ? CancellationTokenSource.CreateLinkedTokenSource(x.Ctx.Hard, x.Ctx.Limit) : null;
        try
        {
            output = await work.WaitAsync(waitCts?.Token ?? x.Ctx.Hard).ConfigureAwait(false);
        }
        catch (OperationCanceledException) when (!x.Ctx.Hard.IsCancellationRequested && x.Ctx.Limit.IsCancellationRequested)
        {
            if (work.IsCompletedSuccessfully)
            {
                // 正好在到点的时候做完了：算做完（记下来，重试、续跑都不会再发一遍）
                output = work.Result;
            }
            else
            {
                ex.Logger.LogWarning("设备 {Device} 的命令 {Command} 超过这一步的「最多做多久」还没回，不再等它（命令仍在驱动里执行；这台设备的下一条命令会先等它）", label, command.Name);
                x.Run.BusyDevices[node.DeviceId] = work;
                (turn as ITurnLease)?.Abandon($"超过最多做多久，「{command.Name}」没等它做完就不等了（设备可能还在动）");
                ex.TrackAbandoned(x.Run, work, $"{label} {command.Name}", waitAtEnd: false);
                throw;
            }
        }
        catch (OperationCanceledException) when (x.Ctx.Hard.IsCancellationRequested && !work.IsCompleted)
        {
            var grace = TimeSpan.FromSeconds(Math.Max(0, ex.Options.CommandGraceSeconds));
            if (await Task.WhenAny(work, Task.Delay(grace)).ConfigureAwait(false) != work)
            {
                ex.Logger.LogWarning("流程停止：设备 {Device} 的命令 {Command} {Seconds} 秒内没做完，不再等它（命令仍在驱动里执行）",
                    label, command.Name, grace.TotalSeconds);
                (turn as ITurnLease)?.Abandon($"停止时「{command.Name}」没等它做完（设备可能还在动）");
                ex.TrackAbandoned(x.Run, work, $"{label} {command.Name}");
            }
            else if (work.IsCompletedSuccessfully)
            {
                // 停止期间命令还是做完了：记下来（Runtime 关闭时，续跑就不会再发一遍）
                Completed(x, node, command.Name, work.Result);
            }
            throw;
        }
        sw.Stop();

        var values = Completed(x, node, command.Name, output);
        x.Ctx.Hard.ThrowIfCancellationRequested();
        ex.Logger.LogInformation("执行设备命令完成：节点「{Node}」设备 {Device} 命令 {Command} 用时 {Ms}ms 输出 {Output}",
            node.DisplayName, label, command.Name, sw.ElapsedMilliseconds, CommandParameters.Format(output));
        return values;
    }

    /// <summary>命令做完：记下输出，马上标记做完并落盘（在看停止之前）——断电 / Runtime 关闭后续跑不会再发一遍（比如加料）。</summary>
    /// <summary>
    /// 参数里写的 $变量 / ${变量}（按一张表重复、设变量算出来的）这时候换成当时的值；没有值、数超出设备能做的范围就算这一步出错
    /// （不悄悄用默认值）。
    /// </summary>
    private static IReadOnlyDictionary<string, string> ResolveParameters(NodeExecution x, DeviceCommandNode node, DevicePlugins.Devices.DeviceCommand command)
    {
        if (!node.Parameters.Values.Any(v => v.TrimStart().StartsWith('$'))) return node.Parameters;
        var defs = command.InputParameters?.Variables?.Where(v => v != null).ToDictionary(v => v.Name, StringComparer.Ordinal) ?? new();
        var result = new Dictionary<string, string>(node.Parameters, StringComparer.Ordinal);
        foreach (var (name, raw) in node.Parameters)
        {
            var t = raw.Trim();
            if (!t.StartsWith('$')) continue;
            var v = ExpressionEvaluator.Resolve(t, x.Run);
            if (v == null || (v is string sv && sv.Length == 0)) throw new InvalidOperationException($"参数「{name}」用的「{t}」现在没有值");
            var text = v switch
            {
                double d => d.ToString("R", System.Globalization.CultureInfo.InvariantCulture),
                float f => f.ToString("R", System.Globalization.CultureInfo.InvariantCulture),
                IFormattable fm => fm.ToString(null, System.Globalization.CultureInfo.InvariantCulture),
                _ => v.ToString() ?? "",
            };
            var def = defs.GetValueOrDefault(name);
            if (def is NumberParameter np)
            {
                // 「1,6」不当成 16（千位逗号的读法会把逗号小数读错）
                if (text.Contains(',') || !CommandParameters.TryParseNumber(text, out var n)) throw new InvalidOperationException($"参数「{name}」用的「{t}」是「{text}」，不是数（小数点要写成「.」）");
                if (n < np.MinValue || n > np.MaxValue) throw new InvalidOperationException($"参数「{name}」用的「{t}」= {text}，超出了设备能做的 {Values.Format(np.MinValue)} ~ {Values.Format(np.MaxValue)}");
            }
            else if (def is BooleanParameter && !CommandParameters.TryParseBool(text, out _))
                throw new InvalidOperationException($"参数「{name}」用的「{t}」是「{text}」，只能是 true / false");
            else if (def is EnumParameter ep && !CommandParameters.TryParseEnum(ep.EnumType, text, out _))
                throw new InvalidOperationException($"参数「{name}」用的「{t}」是「{text}」，不在可选的里面");
            result[name] = text;
        }
        // 记下这一步实际发给设备的值（运行记录里看到的是数，不是 $变量）
        x.Run.NoteResolvedInputs(x.Path, result);
        return result;
    }

    private static Dictionary<string, object?> Completed(NodeExecution x, DeviceCommandNode node, string command, DeviceParameters output)
    {
        var values = CommandParameters.ToDictionary(output);
        x.Run.RecordOutput(node.DeviceId, command, values, x.Executor.Time.GetLocalNow());
        x.Run.Frames.Update(x.Frame, f => f.Phase = RunFrame.Done);
        x.Executor.Control.SaveCheckpointNow(x.Run);
        return values;
    }
}
