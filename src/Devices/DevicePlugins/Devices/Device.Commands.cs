// Device（设备基类）的一部分：给驱动注册指令用的辅助方法（合并指令、单读收进全读、指令包装）。基类的说明在 Device.cs 里。
using System;
using System.Collections.Generic;
using System.ComponentModel;
using System.Diagnostics;
using System.Linq;
using System.Runtime.CompilerServices;
using System.Threading;
using System.Threading.Tasks;
using DevicePlugins.Devices.Remote;
using MaxChemical.Core;
using MaxChemical.Logging;

namespace DevicePlugins.Devices
{
    public abstract partial class Device
    {
        /// <summary>
        /// 给一条命令包一层：记开始 / 完成 / 出错（带用了多久），出错统一包成 DeviceCommandExecutionException。
        /// 以前每个驱动各抄一份（AsyncWrapAction / WrapAction），只有日志开头那几个字不一样；现在驱动里只留一行调这里。
        /// </summary>
        /// <param name="log">驱动自己的日志（日志的类别不变）</param>
        /// <param name="head">日志开头到「-开始]」之前的字，比如 "[磁力搅拌器命令"</param>
        /// <param name="logStart">记不记「开始」那一条（有的驱动原来就不记）</param>
        /// <param name="requireSuccess">读回里有 Success 且是 false 的当成出错（不让「执行成功」盖住「设置失败」）</param>
        /// <param name="before">开始之前先做的事（比如两条命令之间隔够时间）</param>
        /// <summary>合并出来的指令里，「做哪一个」那个参数的名字。</summary>
        public const string MergedChoiceParameter = "Action";

        /// <summary>
        /// 把几条只差「做哪一个」的指令（启动 / 停止、打开 / 关闭……）并成一条，多一个选项参数（2026-12-12）。
        /// 新指令不自己发帧：按选的那一项去执行原来那条指令，所以发给设备的东西一个字节都不变。
        /// 原来那几条标成 Hidden：指令库里不再列，但还在、还能执行——老流程里写着旧名字的步骤照样能跑。
        /// 只合并「同一件事的两个方向」这种；读和写、不相干的设置不往一起凑。在驱动注册完自己的指令以后叫。
        /// </summary>
        /// <param name="name">合并以后叫什么（「启停」「开关电磁阀」）</param>
        /// <param name="choiceLabel">选项参数给人看的名字（「动作」）</param>
        /// <param name="choices">每个选项叫什么、对应原来哪条指令；第一个是默认的</param>
        protected void MergeCommands(string name, string helpText, string choiceLabel, params (string Option, string Command)[] choices)
        {
            var olds = new List<(string Option, DeviceCommand Command)>();
            foreach (var (option, commandName) in choices)
            {
                var old = Commands.FirstOrDefault(c => c.Name == commandName)
                          ?? throw new InvalidOperationException($"要合并成「{name}」的指令「{commandName}」不存在");
                olds.Add((option, old));
            }

            var inputs = new DeviceParameters();
            inputs.Variables.Add(new StringParameter(MergedChoiceParameter, olds[0].Option, choiceLabel)
            {
                Options = new System.Collections.ObjectModel.ObservableCollection<string>(olds.Select(o => o.Option)),
            });
            var outputs = new DeviceParameters();
            foreach (var (_, old) in olds)
            {
                foreach (var v in old.InputParameters?.Variables ?? new System.Collections.ObjectModel.ObservableCollection<ParameterBase>())
                    if (v != null && inputs.Variables.All(x => x.Name != v.Name)) inputs.Variables.Add(v);
                foreach (var v in old.OutputParameters?.Variables ?? new System.Collections.ObjectModel.ObservableCollection<ParameterBase>())
                    if (v != null && outputs.Variables.All(x => x.Name != v.Name)) outputs.Variables.Add(v);
            }

            var merged = new DeviceCommand
            {
                Name = name, HelpText = helpText, ImageLocation = olds[0].Command.ImageLocation,
                InputParameters = inputs, OutputParameters = outputs,
                AsyncAction = async parameters =>
                {
                    var option = (parameters?.GetValue<string>(MergedChoiceParameter) ?? "").Trim();
                    if (option.Length == 0) option = olds[0].Option;
                    var hit = olds.FirstOrDefault(o => o.Option == option);
                    if (hit.Command == null)
                        throw new ArgumentException($"「{name}」的「{choiceLabel}」只能是：{string.Join(" / ", olds.Select(o => o.Option))}，现在是「{option}」");
                    if (hit.Command.AsyncAction != null) return await hit.Command.AsyncAction(parameters!);
                    if (hit.Command.Action != null) return await Task.Run(() => hit.Command.Action(parameters!));
                    throw new InvalidOperationException($"指令「{hit.Command.Name}」没有实现");
                },
            };
            Commands.Insert(Commands.IndexOf(olds[0].Command), merged);
            foreach (var (_, old) in olds) { old.Hidden = true; old.MergedInto = name; }
        }

        /// <summary>
        /// 给只有几条单读、没有「全读」的驱动拼一条全读出来（2026-12-13）。
        /// 新指令不自己发帧：按给的先后把那几条单读各执行一遍，把读回来的东西合在一起——发给设备的和单读一模一样。
        /// 输出里同名的只留一份（「设备 ID」这种）；「Success」是每一条都成功才算成功。哪一条出错，整条就出错。
        /// 那几条单读随后收起来（Hidden）：指令库里只列全读，老流程里写着单读名字的步骤照样能跑。
        /// 只给不带输入参数的单读用；在驱动注册完自己的指令以后叫。
        /// </summary>
        protected void AddReadAll(string name, string helpText, params string[] singleReads)
        {
            if (Commands.Any(c => c.Name == name))
                throw new InvalidOperationException($"指令「{name}」已经有了");
            var olds = new List<DeviceCommand>();
            foreach (var commandName in singleReads)
            {
                var old = Commands.FirstOrDefault(c => c.Name == commandName)
                          ?? throw new InvalidOperationException($"要拼进「{name}」的指令「{commandName}」不存在");
                if (old.InputParameters?.Variables?.Count > 0)
                    throw new InvalidOperationException($"「{commandName}」带输入参数，不能拼进全读「{name}」");
                olds.Add(old);
            }

            var outputs = new DeviceParameters();
            foreach (var old in olds)
                foreach (var v in old.OutputParameters?.Variables ?? new System.Collections.ObjectModel.ObservableCollection<ParameterBase>())
                    if (v != null && outputs.Variables.All(x => x.Name != v.Name)) outputs.Variables.Add(v);

            var all = new DeviceCommand
            {
                Name = name, HelpText = helpText, ImageLocation = olds[0].ImageLocation,
                InputParameters = new DeviceParameters(), OutputParameters = outputs,
                AsyncAction = async parameters =>
                {
                    var result = new DeviceParameters();
                    bool? success = null;
                    foreach (var old in olds)
                    {
                        DeviceParameters part;
                        if (old.AsyncAction != null) part = await old.AsyncAction(parameters ?? new DeviceParameters());
                        else if (old.Action != null) part = await Task.Run(() => old.Action(parameters ?? new DeviceParameters()));
                        else throw new InvalidOperationException($"指令「{old.Name}」没有实现");

                        foreach (var v in part?.Variables ?? new System.Collections.ObjectModel.ObservableCollection<ParameterBase>())
                        {
                            if (v == null) continue;
                            if (v.Name == "Success" && v.Value is bool ok) { success = (success ?? true) && ok; continue; }
                            if (result.Variables.All(x => x.Name != v.Name)) result.Variables.Add(v);
                        }
                    }
                    if (success != null) result.Variables.Add(new BooleanParameter("Success", success.Value, "读取成功") { IsVisibleInVariableManager = true });
                    return result;
                },
            };
            Commands.Insert(Commands.IndexOf(olds[^1]) + 1, all);
            FoldReadsInto(name, singleReads);
        }

        /// <summary>
        /// 几条「只读其中一样」的指令，读回来的东西在一条「全读」的指令里都有（输出的名字也一样）：把它们收起来，指令库里只留全读的那条（2026-12-12）。
        /// 被收起来的还在、还能执行，老流程不受影响。只在「输出全都包含在全读里」时用；全读里没有的（报警明细、上下限……）不收。
        /// 全读那条发的帧比单读的多，读得慢一点——在意这一点的老流程可以继续用单读的。
        /// </summary>
        protected void FoldReadsInto(string readAllCommand, params string[] singleReads)
        {
            if (Commands.All(c => c.Name != readAllCommand))
                throw new InvalidOperationException($"要收进去的全读指令「{readAllCommand}」不存在");
            foreach (var name in singleReads)
            {
                var old = Commands.FirstOrDefault(c => c.Name == name)
                          ?? throw new InvalidOperationException($"要收进「{readAllCommand}」的指令「{name}」不存在");
                old.Hidden = true;
                old.MergedInto = readAllCommand;
            }
        }

        protected Func<DeviceParameters, Task<DeviceParameters>> WrapCommandAsync(
            ILogService log, string head, string commandName, Func<DeviceParameters, Task<DeviceParameters>> inner,
            bool logStart = true, bool requireSuccess = false, Func<Task>? before = null)
        {
            return async (DeviceParameters parameters) =>
            {
                if (before != null) await before().ConfigureAwait(false);
                if (logStart) log.LogInformation($"{head}-开始] Device={Name} Command={commandName}");
                var sw = System.Diagnostics.Stopwatch.StartNew();
                try
                {
                    var output = await inner(parameters).ConfigureAwait(false);
                    if (requireSuccess) EnsureCommandSucceeded(output);
                    sw.Stop();
                    log.LogInformation($"{head}-完成] Device={Name} Command={commandName} DurationMs={sw.ElapsedMilliseconds}");
                    return output;
                }
                catch (Exception ex)
                {
                    sw.Stop();
                    log.LogError(ex, $"{head}-异常] Device={Name} Command={commandName} DurationMs={sw.ElapsedMilliseconds}");
                    throw new DeviceCommandExecutionException(Name, commandName, ex.Message, ex);
                }
            };
        }

        /// <summary>同上，给同步的 Action 用：在调用的线程上等命令做完（原来这些驱动就是这么写的）。</summary>
        protected Func<DeviceParameters, DeviceParameters> WrapCommand(
            ILogService log, string head, string commandName, Func<DeviceParameters, Task<DeviceParameters>> inner,
            bool logStart = true, bool requireSuccess = false)
        {
            return (DeviceParameters parameters) =>
            {
                if (logStart) log.LogInformation($"{head}-开始] Device={Name} Command={commandName}");
                var sw = System.Diagnostics.Stopwatch.StartNew();
                try
                {
                    var output = inner(parameters).GetAwaiter().GetResult();
                    if (requireSuccess) EnsureCommandSucceeded(output);
                    sw.Stop();
                    log.LogInformation($"{head}-完成] Device={Name} Command={commandName} DurationMs={sw.ElapsedMilliseconds}");
                    return output;
                }
                catch (Exception ex)
                {
                    sw.Stop();
                    log.LogError(ex, $"{head}-异常] Device={Name} Command={commandName} DurationMs={sw.ElapsedMilliseconds}");
                    throw new DeviceCommandExecutionException(Name, commandName, ex.Message, ex);
                }
            };
        }

        private static void EnsureCommandSucceeded(DeviceParameters output)
        {
            if (output.Variables.Any(v => v.Name == "Success") && !output.GetValue<bool>("Success"))
                throw new InvalidOperationException("设备未确认命令成功,请查看通信日志中的应答和异常码");
        }
    }
}
