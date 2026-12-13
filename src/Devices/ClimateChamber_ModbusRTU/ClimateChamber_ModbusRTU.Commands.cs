// ClimateChamber_ModbusRTU 的一部分：指令。整个驱动的说明在 ClimateChamber_ModbusRTU.cs 里。
using DevicePlugins.Devices;
using MaxChemical.Core;
using MaxChemical.Logging;
using System.Collections.Concurrent;
using System.Collections.ObjectModel;
using System.ComponentModel.Composition;
using System.Diagnostics;

namespace ClimateChamber_ModbusRTU
{
    public partial class ClimateChamber_ModbusRTU
    {
        // ── 命令 ──

        private void InitializeCommands()
        {
            Commands.Add(new DeviceCommand
            {
                Name = "获取所有数据",
                HelpText = "读回测量温度/设定温度/测量转速/设定转速,以及启停、电机、" +
                           "三路 PID 自整定、太阳光、剥离、定时使能、两个调试开关的状态。屏幕轮询用。",
                OutputParameters = new DeviceParameters { Variables = BuildAllOutputs() },
                AsyncAction = AsyncWrapAction("获取所有数据", _ => ReadAllAsync())
            });

            // ── 启停 ────────────────────────────────────────────
            //
            // 文档在 0x1000 和 0x1002 两条都标了"需要 license 许可 lic_ok=1"。
            // lic_ok 是仪器内部的授权标志,协议里没有给读它的地址,上位机看不到。
            // 所以这两条命令可能会写成功(仪器回显正常)但设备不动 —— 这不是驱动
            // 的 bug。判断办法:发完之后看 0x1000 读回来变没变。
            AddWriteCommand("启动设备", "写 0x1000 = 1。注意:仪器侧需要 license(lic_ok=1)才会真的动",
                Regs.RunState, RunCmd.Start);
            AddWriteCommand("停止设备", "写 0x1000 = 0", Regs.RunState, RunCmd.Stop);
            AddWriteCommand("电机启动", "写 0x1002 = 1。同样需要 license(lic_ok=1)", Regs.MotorRun, RunCmd.Start);
            AddWriteCommand("电机停止", "写 0x1002 = 0", Regs.MotorRun, RunCmd.Stop);
            AddWriteCommand("蜂鸣器清除", "写 0x1001 = 1", Regs.BuzzerClear, 1);

            // ── 输出 ────────────────────────────────────────────
            AddOnOffCommand("太阳光输出", "0 关闭 / 1 打开 / 2 翻转", Regs.Sunlight);
            AddOnOffCommand("剥离输出", "0 关闭请求 / 1 开启请求 / 2 翻转请求", Regs.Strip);

            // ── PID 自整定 ──────────────────────────────────────
            //
            // 文档三条都注了"1 启动(设备运行时才生效)"。设备没运行时发 1,
            // 仪器会正常回显但不进自整定 —— 和上面 lic_ok 是同一类情况。
            AddOnOffCommand("温度PID自整定", "0 退出 / 1 启动(设备运行时才生效) / 2 翻转", Regs.TempAutoTune);
            AddOnOffCommand("湿度PID自整定", "0 退出 / 1 启动(设备运行时才生效) / 2 翻转", Regs.HumiAutoTune);
            AddOnOffCommand("CO2PID自整定", "0 退出 / 1 启动(设备运行时才生效) / 2 翻转", Regs.Co2AutoTune);

            // ── 定时使能 ────────────────────────────────────────
            AddOnOffCommand("定时启动使能", "0 关闭 / 1 开启 / 2 翻转。写后仪器会自行保存", Regs.TimerStartEn);
            AddOnOffCommand("定时停止使能", "0 关闭 / 1 开启 / 2 翻转。写后仪器会自行保存", Regs.TimerStopEn);

            // ── 时间 ────────────────────────────────────────────
            Commands.Add(new DeviceCommand
            {
                Name = "同步系统时间",
                HelpText = "把上位机当前时间写进 0x1028~0x102E(年/月/日/星期/时/分/秒)。" +
                           "文档只支持 06,所以是连发七条单寄存器写。",
                OutputParameters = SuccessOnly(),
                AsyncAction = AsyncWrapAction("同步系统时间", _ => WriteClockAsync(Regs.ClockYear, DateTime.Now))
            });

            AddTimeCommand("设置定时启动时间", "写 0x1030~0x1036。写后仪器置位保存请求", Regs.TimerStartTime);
            AddTimeCommand("设置定时停止时间", "写 0x1038~0x103E。写后仪器置位保存请求", Regs.TimerStopTime);

            Commands.Add(new DeviceCommand
            {
                Name = "读取仪器时间",
                HelpText = "读 0x1028~0x102E",
                OutputParameters = new DeviceParameters
                {
                    Variables = new ObservableCollection<ParameterBase>
                    {
                        new StringParameter("Clock", "", "仪器当前时间"),
                        new BooleanParameter("Success", false, "是否读到"),
                    }
                },
                AsyncAction = AsyncWrapAction("读取仪器时间", _ => ReadClockAsync())
            });

            // ── 程序段 ──────────────────────────────────────────
            Commands.Add(new DeviceCommand
            {
                Name = "写程序段",
                HelpText = "写一个程序段的设定温度 / 设定时间 / 设定转速。" +
                           "段号 0 = 定值模式,1~60 = 程序段 1~60。" +
                           "地址 = 程序段基址 + 段号 × 程序段步长,偏移 +0 温度 / +9 时间 / +10 转速。",
                InputParameters = new DeviceParameters
                {
                    Variables = new ObservableCollection<ParameterBase>
                    {
                        new NumberParameter("Segment", 0, 60, 0, "段号,0=定值模式", false),
                        new NumberParameter("Temp", -100, 300, 25, "设定温度", false, "℃") { DecimalPlaces = 1 },
                        new NumberParameter("Time", 0, 65535, 0, "设定时间", false),
                        new NumberParameter("Speed", 0, 65535, 0, "设定转速", false, "RPM"),
                    }
                },
                OutputParameters = SuccessOnly(),
                AsyncAction = AsyncWrapAction("写程序段", WriteSegmentAsync)
            });

            Commands.Add(new DeviceCommand
            {
                Name = "读程序段",
                HelpText = "读一个程序段的设定温度 / 设定时间 / 设定转速",
                InputParameters = new DeviceParameters
                {
                    Variables = new ObservableCollection<ParameterBase>
                    {
                        new NumberParameter("Segment", 0, 60, 0, "段号,0=定值模式", false),
                    }
                },
                OutputParameters = new DeviceParameters
                {
                    Variables = new ObservableCollection<ParameterBase>
                    {
                        new NumberParameter("Temp", -100, 300, 0, "设定温度", true, "℃"),
                        new NumberParameter("Time", 0, 65535, 0, "设定时间", true),
                        new NumberParameter("Speed", 0, 65535, 0, "设定转速", true, "RPM"),
                        new NumberParameter("BaseAddress", 0, 65535, 0, "本段基址(排查用)", true),
                        new BooleanParameter("Success", false, "是否读到"),
                    }
                },
                AsyncAction = AsyncWrapAction("读程序段", ReadSegmentAsync)
            });

            // ── LED ─────────────────────────────────────────────
            //
            // 文档:写 light1 会同时清 light2、light3,写 light2 清 light1、light3……
            // 也就是三路是互斥的,同一时刻只有一路有值。界面上按"选一路+给一个值"
            // 来做才对,做成三个独立滑条会让人以为能同时点亮三路。
            Commands.Add(new DeviceCommand
            {
                Name = "设置LED",
                HelpText = "写 LED 调试输出。通道 1/2/3 三路互斥(写其中一路会清掉另两路)," +
                           "通道 4 = UV,独立。值直接赋给寄存器。",
                InputParameters = new DeviceParameters
                {
                    Variables = new ObservableCollection<ParameterBase>
                    {
                        new NumberParameter("Channel", 1, 4, 1, "通道(灯 1~3 互斥,UV 独立)", false).WithChoices((1, "灯 1"), (2, "灯 2"), (3, "灯 3"), (4, "UV")),
                        new NumberParameter("Value", 0, 65535, 0, "写入值", false),
                    }
                },
                OutputParameters = SuccessOnly(),
                AsyncAction = AsyncWrapAction("设置LED", SetLedAsync)
            });

            // ── 调试(仅命令,不上屏幕) ─────────────────────────
            //
            // 0x1080~0x108C 这些是直接翻转加热/制冷/加湿和十路通用输出的电平,
            // 绕过了仪器自己的控制逻辑。放在命令里是因为协议里有、调试时要用;
            // **没有放到屏幕上**,是因为屏幕是给日常操作用的,一个手滑点到
            // "翻转加热"的后果跟点错一个设定值不是一个量级。
            AddDebugToggleCommand("调试-翻转加热输出", Regs.DebugHeat);
            AddDebugToggleCommand("调试-翻转制冷输出", Regs.DebugCool);
            AddDebugToggleCommand("调试-翻转加湿输出", Regs.DebugHumi);

            Commands.Add(new DeviceCommand
            {
                Name = "调试-翻转通用输出",
                HelpText = "翻转 out1~out10(0x1083~0x108C)之一。需要先打开 IO 调试总使能。",
                InputParameters = new DeviceParameters
                {
                    Variables = new ObservableCollection<ParameterBase>
                    {
                        new NumberParameter("Index", 1, 10, 1, "输出序号 out1~out10", false),
                    }
                },
                OutputParameters = SuccessOnly(),
                AsyncAction = AsyncWrapAction("调试-翻转通用输出", async p =>
                {
                    if (IsSimulationMode) return Success(true);
                    int idx = (int)(p?.GetNullableValue<double>("Index") ?? 1);
                    idx = Math.Clamp(idx, 1, 10);
                    ushort reg = (ushort)(Regs.DebugOut1 + (idx - 1));
                    return Success(await WriteSingleAsync(reg, DebugToggleMagic, CancellationToken.None));
                })
            });

            Commands.Add(new DeviceCommand
            {
                Name = "调试-切换IO总使能",
                HelpText = "写 0x1015 = 0x3333 切换 IO 调试总使能。这是个切换动作,不是赋值 —— " +
                           "发一次开,再发一次关。0x1080~0x108C 那一组要它打开才有效。",
                OutputParameters = SuccessOnly(),
                AsyncAction = AsyncWrapAction("调试-切换IO总使能", async _ =>
                {
                    if (IsSimulationMode) return Success(true);
                    return Success(await WriteSingleAsync(Regs.IoDebugEnable, IoDebugMagic, CancellationToken.None));
                })
            });

            Commands.Add(new DeviceCommand
            {
                Name = "调试-切换剩余时间标记",
                HelpText = "写 0x1014 = 0x5555 切换「标记剩余时间调试开关」。同样是切换,不是赋值。",
                OutputParameters = SuccessOnly(),
                AsyncAction = AsyncWrapAction("调试-切换剩余时间标记", async _ =>
                {
                    if (IsSimulationMode) return Success(true);
                    return Success(await WriteSingleAsync(Regs.RemainDebugSw, RemainDebugMagic, CancellationToken.None));
                })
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

        /// <summary>固定值写命令。</summary>
        private void AddWriteCommand(string name, string help, ushort reg, ushort value)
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

        /// <summary>0/1/2(关/开/翻转)三态写命令。</summary>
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
                        new NumberParameter("TargetValue", 0, 2, 0, help, false).WithChoices(help, ParameterChoice.NameOf(name))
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

        private void AddDebugToggleCommand(string name, ushort reg)
        {
            Commands.Add(new DeviceCommand
            {
                Name = name,
                HelpText = $"写 0x{reg:X4} = 0x000F 翻转电平。需要先打开 IO 调试总使能。" +
                           "这是绕过仪器控制逻辑直接动执行器,只在调试时用。",
                OutputParameters = SuccessOnly(),
                AsyncAction = AsyncWrapAction(name, async _ =>
                {
                    if (IsSimulationMode) return Success(true);
                    return Success(await WriteSingleAsync(reg, DebugToggleMagic, CancellationToken.None));
                })
            });
        }

        private void AddTimeCommand(string name, string help, ushort baseReg)
        {
            Commands.Add(new DeviceCommand
            {
                Name = name,
                HelpText = help + "。星期由年月日自动算出,不用填。",
                InputParameters = new DeviceParameters
                {
                    Variables = new ObservableCollection<ParameterBase>
                    {
                        new NumberParameter("Year", 2000, 2099, DateTime.Now.Year, "年", false),
                        new NumberParameter("Month", 1, 12, DateTime.Now.Month, "月", false),
                        new NumberParameter("Day", 1, 31, DateTime.Now.Day, "日", false),
                        new NumberParameter("Hour", 0, 23, 0, "时", false),
                        new NumberParameter("Minute", 0, 59, 0, "分", false),
                        new NumberParameter("Second", 0, 59, 0, "秒", false),
                    }
                },
                OutputParameters = SuccessOnly(),
                AsyncAction = AsyncWrapAction(name, p =>
                {
                    if (IsSimulationMode) return Task.FromResult(Success(true));
                    DateTime t;
                    try
                    {
                        t = new DateTime(
                            (int)(p?.GetNullableValue<double>("Year") ?? DateTime.Now.Year),
                            (int)(p?.GetNullableValue<double>("Month") ?? 1),
                            (int)(p?.GetNullableValue<double>("Day") ?? 1),
                            (int)(p?.GetNullableValue<double>("Hour") ?? 0),
                            (int)(p?.GetNullableValue<double>("Minute") ?? 0),
                            (int)(p?.GetNullableValue<double>("Second") ?? 0));
                    }
                    catch (ArgumentOutOfRangeException)
                    {
                        // 2 月 30 日这种。与其把非法日期写进仪器让它自己发疯,不如在这里挡掉。
                        ErrorLog("日期非法(比如 2 月 30 日),没有下发");
                        return Task.FromResult(Success(false));
                    }
                    return WriteClockAsync(baseReg, t);
                })
            });
        }
    }
}
