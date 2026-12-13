// ShakingIncubator_ModbusRTU 的一部分：指令。整个驱动的说明在 ShakingIncubator_ModbusRTU.cs 里。
using System.Linq;
using DevicePlugins.Devices;
using MaxChemical.Core;
using MaxChemical.Logging;
using System.Collections.Concurrent;
using System.Collections.ObjectModel;
using System.ComponentModel.Composition;
using System.Diagnostics;

namespace ShakingIncubator_ModbusRTU
{
    public partial class ShakingIncubator_ModbusRTU
    {
        // ── 命令 ──

        private void InitializeCommands()
        {
            // ── 读:一条命令读全 ─────────────────────────────────
            Commands.Add(new DeviceCommand
            {
                Name = "获取所有数据",
                HelpText = "一次读回协议相关寄存器(分两批,受手册单次 32 个的限制):" +
                           "温度/转速的测量值与设定值、量程、运行状态、报警位、" +
                           "功能开关、预约与系统时钟。屏幕轮询用的就是它。",
                OutputParameters = new DeviceParameters { Variables = BuildAllOutputs() },
                AsyncAction = AsyncWrapAction("获取所有数据", _ => ReadAllAsync())
            });

            Commands.Add(new DeviceCommand
            {
                Name = "获取报警明细",
                HelpText = "把报警状态 1 / 2 两个位域拆成中文明细",
                OutputParameters = new DeviceParameters
                {
                    Variables = new ObservableCollection<ParameterBase>
                    {
                        new BooleanParameter("HasAlarm", false, "是否有报警", true),
                        new NumberParameter("Count", 0, 32, 0, "报警条数", true),
                        new StringParameter("Alarms", "", "报警明细,逗号分隔"),
                        new BooleanParameter("Success", false, "是否读到"),
                    }
                },
                AsyncAction = AsyncWrapAction("获取报警明细", _ => ReadAlarmsAsync())
            });

            // ── 运行控制 ────────────────────────────────────────
            AddSwitchCommand("启动", "让仪器按当前模式开始运行", Regs.RunStop, 1);
            AddSwitchCommand("停止", "停止运行", Regs.RunStop, 0);
            AddOnOffCommand("照明开关", "0=关闭,1=开启(仅在照明功能开启时有效)", Regs.LightSwitch);
            AddOnOffCommand("灭菌开关", "0=关闭,1=开启(仅在灭菌功能开启时有效)", Regs.SterilizeSwitch);

            Commands.Add(new DeviceCommand
            {
                Name = "设置当前模式",
                HelpText = "0=定值模式,1~5=程式模式 1~5",
                InputParameters = new DeviceParameters
                {
                    Variables = new ObservableCollection<ParameterBase>
                    {
                        new NumberParameter("TargetValue", 0, 5, 0, "模式", false).WithChoices(ModeChoices(true))
                    }
                },
                OutputParameters = SuccessOnly(),
                AsyncAction = AsyncWrapAction("设置当前模式", async p =>
                {
                    ushort v = (ushort)(int)(p?.GetNullableValue<double>("TargetValue") ?? 0);
                    return Success(await WriteSingleAsync(Regs.SetMode, v, CancellationToken.None));
                })
            });

            // ── 定值模式参数 ────────────────────────────────────
            //
            // 这条命令就是日常"把温度调到 37 度"要用的那条。它不是写 0x0008,
            // 而是往编辑窗口写一批值再落一个写标志 —— 原因见文件抬头。
            Commands.Add(new DeviceCommand
            {
                Name = "设置定值参数",
                HelpText = "设置定值模式下的温度 / 转速 / 运行时长。" +
                           "按 2024-01-03 协议写入 0x0025~0x0028，随后设置 0x0020=2 提交并回读确认。" +
                           "不会自动切换当前模式。",
                InputParameters = new DeviceParameters
                {
                    Variables = new ObservableCollection<ParameterBase>
                    {
                        new NumberParameter("Temp", -40, 200, 37, "温度设定", false, "℃") { DecimalPlaces = 1 },
                        new NumberParameter("Speed", 0, 2000, 0, "转速设定", false, "RPM"),
                        new NumberParameter("Hour", 0, 999, 0, "运行时长-时", false, "h"),
                        new NumberParameter("Minute", 0, 59, 0, "运行时长-分", false, "min"),
                    }
                },
                OutputParameters = SuccessOnly(),
                AsyncAction = AsyncWrapAction("设置定值参数", p => WriteEditWindowAsync(p, programMode: false))
            });

            // ── 程式段编辑 ──────────────────────────────────────
            Commands.Add(new DeviceCommand
            {
                Name = "设置程式段",
                HelpText = "写一段程式。模式 1~5,段号 1~100。" +
                           "总周期/总段数只在程式模式下有意义,会与本段一起写下去。",
                InputParameters = new DeviceParameters
                {
                    Variables = new ObservableCollection<ParameterBase>
                    {
                        new NumberParameter("Mode", 1, 5, 1, "程式模式", false).WithChoices(ModeChoices(false)),
                        new NumberParameter("Segment", 1, 100, 1, "要修改的段号", false),
                        new NumberParameter("TotalCycle", 0, 999, 1, "此模式的总周期", false),
                        new NumberParameter("TotalSegment", 1, 100, 1, "此模式的总段数", false),
                        new NumberParameter("Hour", 0, 999, 0, "本段时长-时", false, "h"),
                        new NumberParameter("Minute", 0, 59, 0, "本段时长-分", false, "min"),
                        new NumberParameter("Temp", -40, 200, 37, "本段温度", false, "℃") { DecimalPlaces = 1 },
                        new NumberParameter("Speed", 0, 2000, 0, "本段转速", false, "RPM"),
                    }
                },
                OutputParameters = SuccessOnly(),
                AsyncAction = AsyncWrapAction("设置程式段", p => WriteEditWindowAsync(p, programMode: true))
            });

            Commands.Add(new DeviceCommand
            {
                Name = "读取程式段",
                HelpText = "读一段程式的设定值。先写模式/段号,再写 0x0020=1 读标志," +
                           "然后回读 0x0023~0x0028。模式填 0 表示读定值模式。",
                InputParameters = new DeviceParameters
                {
                    Variables = new ObservableCollection<ParameterBase>
                    {
                        new NumberParameter("Mode", 0, 5, 0, "模式", false).WithChoices(ModeChoices(true)),
                        new NumberParameter("Segment", 1, 100, 1, "段号(定值模式忽略)", false),
                    }
                },
                OutputParameters = new DeviceParameters
                {
                    Variables = new ObservableCollection<ParameterBase>
                    {
                        new NumberParameter("TotalCycle", 0, 999, 0, "此模式的总周期", true),
                        new NumberParameter("TotalSegment", 0, 100, 0, "此模式的总段数", true),
                        new NumberParameter("Hour", 0, 999, 0, "本段时长-时", true, "h"),
                        new NumberParameter("Minute", 0, 59, 0, "本段时长-分", true, "min"),
                        new NumberParameter("Temp", -100, 300, 0, "本段温度", true, "℃"),
                        new NumberParameter("Speed", 0, 65535, 0, "本段转速", true, "RPM"),
                        new BooleanParameter("Success", false, "是否读到"),
                    }
                },
                AsyncAction = AsyncWrapAction("读取程式段", ReadSegmentAsync)
            });

            // ── 预约 ────────────────────────────────────────────
            Commands.Add(new DeviceCommand
            {
                Name = "设置预约",
                HelpText = "设置预约启动时间并开关预约。仅在「预约功能」开启时有效。" +
                           "时间先写,预约启停最后写。",
                InputParameters = new DeviceParameters
                {
                    Variables = new ObservableCollection<ParameterBase>
                    {
                        new NumberParameter("Enable", 0, 1, 0, "预约", false).WithChoices((0, "关闭预约"), (1, "开启预约")),
                        new NumberParameter("Year", 2015, 2037, 2026, "年", false),
                        new NumberParameter("Month", 1, 12, 1, "月", false),
                        new NumberParameter("Day", 1, 31, 1, "日", false),
                        new NumberParameter("Hour", 0, 23, 0, "时", false),
                        new NumberParameter("Minute", 0, 59, 0, "分", false),
                    }
                },
                OutputParameters = SuccessOnly(),
                AsyncAction = AsyncWrapAction("设置预约", SetBookingAsync)
            });

            // ── 系统时钟 ────────────────────────────────────────
            Commands.Add(new DeviceCommand
            {
                Name = "同步系统时间",
                HelpText = "把上位机当前时间写进仪器的 0x0029~0x002E。" +
                           "预约和记录都依赖仪器自己的时钟,换季或断电后建议同步一次。",
                OutputParameters = SuccessOnly(),
                AsyncAction = AsyncWrapAction("同步系统时间", _ => SyncClockAsync())
            });
        }

        private static DeviceParameters SuccessOnly() => new()
        {
            Variables = new ObservableCollection<ParameterBase>
            {
                new BooleanParameter("Success", false, "是否下发成功", true)
            }
        };

        private static DeviceParameters Success(bool ok)
        {
            var o = SuccessOnly();
            o.SetValue("Success", ok);
            return o;
        }

        /// <summary>固定值的开关命令(启动/停止)。</summary>
        private void AddSwitchCommand(string name, string help, ushort reg, ushort value)
        {
            Commands.Add(new DeviceCommand
            {
                Name = name,
                HelpText = help,
                OutputParameters = SuccessOnly(),
                AsyncAction = AsyncWrapAction(name, async _ =>
                {
                    if (IsSimulationMode) return Success(true);
                    return Success(await WriteSingleAsync(reg, value, CancellationToken.None));
                })
            });
        }

        /// <summary>模式的选项：0 定值，1~5 程式 1~5。</summary>
        private static (double, string)[] ModeChoices(bool withFixed)
            => Enumerable.Range(withFixed ? 0 : 1, withFixed ? 6 : 5).Select(i => ((double)i, i == 0 ? "定值" : $"程式 {i}")).ToArray();

        /// <summary>0/1 参数的开关命令(照明/灭菌)。</summary>
        private void AddOnOffCommand(string name, string help, ushort reg)
        {
            Commands.Add(new DeviceCommand
            {
                Name = name,
                HelpText = help,
                InputParameters = new DeviceParameters
                {
                    Variables = new ObservableCollection<ParameterBase>
                    {
                        new NumberParameter("TargetValue", 0, 1, 0, help, false) { Label = name }.WithChoices((0, "关闭"), (1, "开启"))
                    }
                },
                OutputParameters = SuccessOnly(),
                AsyncAction = AsyncWrapAction(name, async p =>
                {
                    if (IsSimulationMode) return Success(true);
                    ushort v = (ushort)(int)(p?.GetNullableValue<double>("TargetValue") ?? 0);
                    return Success(await WriteSingleAsync(reg, v, CancellationToken.None));
                })
            });
        }
    }
}
