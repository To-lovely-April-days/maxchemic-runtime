// Chiller_ModbusRTU 的一部分：指令。整个驱动的说明在 ChilLer_ModbusRtu.cs 里。
using System.Linq;
using DevicePlugins.Devices;
using MaxChemical.Core;
using MaxChemical.Logging;
using System.Collections.Concurrent;
using System.Collections.ObjectModel;
using System.ComponentModel.Composition;
using System.Diagnostics;

namespace Chiller_ModbusRTU
{
    public partial class Chiller_ModbusRTU
    {
        // ── 命令 ──

        private void InitializeCommands()
        {
            // ── 读:一条命令读全 ─────────────────────────────────
            Commands.Add(new DeviceCommand
            {
                Name = "获取所有数据",
                HelpText = "一次读回系统信息 0x0000~0x000F 与常规参数 0x0400~0x0408。" +
                           "真机实测:0x0000 区单次最多干净回 16 个寄存器;0x04xx 区每次只回 1 个(逐寄存器读);" +
                           "0x0100 版本块与 0x0500 厂家块在本机上不存在(0x02 非法地址),不再读取。屏幕轮询用的就是它。",
                OutputParameters = new DeviceParameters { Variables = BuildAllOutputs() },
                AsyncAction = AsyncWrapAction("获取所有数据", _ => ReadAllAsync())
            });

            Commands.Add(new DeviceCommand
            {
                Name = "获取报警明细",
                HelpText = "把故障状态位 1(0x0004)/2(0x0005)/3(0x0006)拆成中文明细",
                OutputParameters = new DeviceParameters
                {
                    Variables = new ObservableCollection<ParameterBase>
                    {
                        new BooleanParameter("HasAlarm", false, "是否有报警", true),
                        new NumberParameter("Count", 0, 64, 0, "报警条数", true),
                        new StringParameter("Alarms", "", "报警明细,逗号分隔"),
                        new BooleanParameter("Success", false, "是否读到"),
                    }
                },
                AsyncAction = AsyncWrapAction("获取报警明细", _ => ReadAlarmsAsync())
            });

            // ── 用户操作命令:0x06 写单个寄存器 ──────────────────
            AddUserCmdCommand("开机", "0x0072 开机", Regs.UserCmd_PowerOn);
            AddUserCmdCommand("关机", "0x0070 关机", Regs.UserCmd_PowerOff);
            AddUserCmdCommand("压缩机允许", "0x006B 压缩机允许", Regs.UserCmd_CompressorAllow);
            AddUserCmdCommand("压缩机禁止", "0x0078 压缩机禁止", Regs.UserCmd_CompressorForbid);
            AddUserCmdCommand("消音", "0x0076 消音", Regs.UserCmd_Mute);
            AddUserCmdCommand("复位", "0x0075 复位", Regs.UserCmd_Reset);
            AddUserCmdCommand("1#压缩机累计时间清零", "0x0051 1#压缩机累计时间清零", Regs.UserCmd_ClearComp1Runtime);
            AddUserCmdCommand("2#压缩机累计时间清零", "0x005A 2#压缩机累计时间清零", Regs.UserCmd_ClearComp2Runtime);

            // ── 用户操作命令:0x05 写线圈 ─────────────────────────
            AddUserCoilCommand("开机(线圈)", "0x05 写线圈:相对地址 0x0000 开机", Regs.UserCoil_PowerOn);
            AddUserCoilCommand("关机(线圈)", "0x05 写线圈:相对地址 0x0001 关机", Regs.UserCoil_PowerOff);
            AddUserCoilCommand("压缩机允许(线圈)", "0x05 写线圈:相对地址 0x0002 压缩机允许", Regs.UserCoil_CompressorAllow);
            AddUserCoilCommand("压缩机禁止(线圈)", "0x05 写线圈:相对地址 0x0003 压缩机禁止", Regs.UserCoil_CompressorForbid);
            AddUserCoilCommand("消音(线圈)", "0x05 写线圈:相对地址 0x0004 消音", Regs.UserCoil_Mute);
            AddUserCoilCommand("复位(线圈)", "0x05 写线圈:相对地址 0x0005 复位", Regs.UserCoil_Reset);

            // ── 清故障 ─────────────────────────────────────────
            Commands.Add(new DeviceCommand
            {
                Name = "清除故障",
                HelpText = "文档说明:选中故障信息 1,按清除时将 1 写入 0x0003;" +
                           "选中故障信息 8,按清除时将 8 写入 0x0003;无故障写 0。",
                InputParameters = new DeviceParameters
                {
                    Variables = new ObservableCollection<ParameterBase>
                    {
                        new NumberParameter("FaultIndex", 0, 15, 0, "清除哪一条故障")
                            .WithChoices(Enumerable.Range(0, 16).Select(i => ((double)i, i == 0 ? "全部" : $"第 {i} 条")).ToArray())
                    }
                },
                OutputParameters = SuccessOnly(),
                AsyncAction = AsyncWrapAction("清除故障", async p =>
                {
                    if (IsSimulationMode) return Success(true);
                    ushort idx = RequiredInteger(p, "FaultIndex", 0, 15);
                    return Success(await WriteSingleAsync(Regs.RelayStatus, idx, CancellationToken.None));
                })
            });

            // ── 常规参数:设定温度 ──────────────────────────────
            Commands.Add(new DeviceCommand
            {
                Name = "设置设定温度",
                HelpText = "写常规参数 0x0001 设定温度,单位 0.1℃,文档范围 0.0~350.0℃。",
                InputParameters = new DeviceParameters
                {
                    Variables = new ObservableCollection<ParameterBase>
                    {
                        new NumberParameter("Temp", 0, 350, 80, "设定温度", false, "℃") { DecimalPlaces = 1 }
                    }
                },
                OutputParameters = SuccessOnly(),
                AsyncAction = AsyncWrapAction("设置设定温度", async p =>
                {
                    if (IsSimulationMode) return Success(true);
                    double t = RequiredNumber(p, "Temp", 0, 350);
                    short raw = checked((short)Math.Round(t * 10.0, MidpointRounding.AwayFromZero));
                    return Success(await WriteSingleAsync(Regs.SetTemp, unchecked((ushort)raw), CancellationToken.None));
                })
            });

            // ── 常规参数:起停方式 ──────────────────────────────
            Commands.Add(new DeviceCommand
            {
                Name = "设置起停方式",
                HelpText = "0=本地 / 1=本地+远程 / 2=远程",
                InputParameters = new DeviceParameters
                {
                    Variables = new ObservableCollection<ParameterBase>
                    {
                        new NumberParameter("TargetValue", 0, 2, 0, "起停方式", false).WithChoices("0=本地 / 1=本地+远程 / 2=远程")
                    }
                },
                OutputParameters = SuccessOnly(),
                AsyncAction = AsyncWrapAction("设置起停方式", async p =>
                {
                    if (IsSimulationMode) return Success(true);
                    ushort v = RequiredInteger(p, "TargetValue", 0, 2);
                    return Success(await WriteSingleAsync(Regs.StartStopMode, v, CancellationToken.None));
                })
            });

            // ── 常规参数:压缩机使用选择 ────────────────────────
            Commands.Add(new DeviceCommand
            {
                Name = "设置压缩机使用选择",
                HelpText = "1=1#压缩机,2=2#压缩机(仅在压缩机个数=2 时可选)",
                InputParameters = new DeviceParameters
                {
                    Variables = new ObservableCollection<ParameterBase>
                    {
                        new NumberParameter("TargetValue", 1, 2, 1, "压缩机选择", false).WithChoices((1, "1# 压缩机"), (2, "2# 压缩机"))
                    }
                },
                OutputParameters = SuccessOnly(),
                AsyncAction = AsyncWrapAction("设置压缩机使用选择", async p =>
                {
                    if (IsSimulationMode) return Success(true);
                    ushort v = RequiredInteger(p, "TargetValue", 1, 2);
                    return Success(await WriteSingleAsync(Regs.CompressorSelect, v, CancellationToken.None));
                })
            });

            // ── 常规参数:通讯地址 ──────────────────────────────
            Commands.Add(new DeviceCommand
            {
                Name = "设置通讯地址",
                HelpText = "通讯地址 0~99。文档备注:这个地址是指和上位机或者外部设备而言。",
                InputParameters = new DeviceParameters
                {
                    Variables = new ObservableCollection<ParameterBase>
                    {
                        new NumberParameter("TargetValue", 0, 99, 0, "通讯地址", false)
                    }
                },
                OutputParameters = SuccessOnly(),
                AsyncAction = AsyncWrapAction("设置通讯地址", async p =>
                {
                    if (IsSimulationMode) return Success(true);
                    ushort v = RequiredInteger(p, "TargetValue", 0, 99);
                    return Success(await WriteSingleAsync(Regs.CommAddress, v, CancellationToken.None));
                })
            });

            // ── 常规参数:波特率 ────────────────────────────────
            Commands.Add(new DeviceCommand
            {
                Name = "设置波特率",
                HelpText = "19200(编码 0) / 9600(编码 1) / 4800(编码 2)",
                InputParameters = new DeviceParameters
                {
                    Variables = new ObservableCollection<ParameterBase>
                    {
                        new NumberParameter("TargetValue", 0, 2, 1, "波特率", false).WithChoices((0, "19200"), (1, "9600"), (2, "4800"))
                    }
                },
                OutputParameters = SuccessOnly(),
                AsyncAction = AsyncWrapAction("设置波特率", async p =>
                {
                    if (IsSimulationMode) return Success(true);
                    ushort v = RequiredInteger(p, "TargetValue", 0, 2);
                    return Success(await WriteSingleAsync(Regs.BaudRate, v, CancellationToken.None));
                })
            });

            // ── 常规参数:校验位 ────────────────────────────────
            Commands.Add(new DeviceCommand
            {
                Name = "设置校验位",
                HelpText = "无校验(编码 0) / 奇校验(编码 1) / 偶校验(编码 2)",
                InputParameters = new DeviceParameters
                {
                    Variables = new ObservableCollection<ParameterBase>
                    {
                        new NumberParameter("TargetValue", 0, 2, 0, "校验位", false).WithChoices((0, "无校验"), (1, "奇校验"), (2, "偶校验"))
                    }
                },
                OutputParameters = SuccessOnly(),
                AsyncAction = AsyncWrapAction("设置校验位", async p =>
                {
                    if (IsSimulationMode) return Success(true);
                    ushort v = RequiredInteger(p, "TargetValue", 0, 2);
                    return Success(await WriteSingleAsync(Regs.Parity, v, CancellationToken.None));
                })
            });

            // ── 厂家参数:一键启动 ──────────────────────────────
            AddFactoryOnOffCommand("设置一键启动", "0x0000:0=禁用 / 1=使用", Regs.F_OneKeyStart);
            // ── 厂家参数:来电自动启动 ──────────────────────────
            AddFactoryOnOffCommand("设置来电自动启动", "0x0001:0=禁用 / 1=使用", Regs.F_AutoStartOnPower);
            // ── 厂家参数:报警输出方式 ──────────────────────────
            AddFactoryRangeCommand("设置报警输出方式", "0x0002:0=消音保持输出 / 1=消音停止输出", Regs.F_AlarmOutputMode, 0, 1);
            // ── 厂家参数:报警输出类型 ──────────────────────────
            AddFactoryRangeCommand("设置报警输出类型", "0x0003:0=常开 / 1=常闭", Regs.F_AlarmOutputType, 0, 1);
            // ── 厂家参数:DI5 输入选择 ──────────────────────────
            AddFactoryRangeCommand("设置 DI5 输入选择", "0x0004:0=水位检测 / 1=1#排气温度", Regs.F_DI5Select, 0, 1);
            // ── 厂家参数:DI9 输入选择 ──────────────────────────
            AddFactoryRangeCommand("设置 DI9 输入选择", "0x0005:0=相序检测 / 1=2#排气温度 / 2=冷却水流检测", Regs.F_DI9Select, 0, 2);
            // ── 厂家参数:水位低处理 ────────────────────────────
            AddFactoryRangeCommand("设置水位低处理", "0x0006:0=停水泵 / 1=不停水泵", Regs.F_WaterLevelLowAction, 0, 1);
            // ── 厂家参数:水流不足处理 ──────────────────────────
            AddFactoryRangeCommand("设置水流不足处理", "0x0007:0=停水泵 / 1=不停水泵", Regs.F_WaterFlowLowAction, 0, 1);
            // ── 厂家参数:三相电检测 ────────────────────────────
            AddFactoryRangeCommand("设置三相电检测", "0x0008:0=板载 / 1=开关量输入 / 2=禁用", Regs.F_ThreePhaseDetect, 0, 2);
            // ── 厂家参数:DI1 输入选择 ──────────────────────────
            AddFactoryRangeCommand("设置 DI1 输入选择", "0x0009:0=防冻 / 1=冷却过载", Regs.F_DI1Select, 0, 1);
            // ── 厂家参数:压缩机个数 ────────────────────────────
            AddFactoryRangeCommand("设置压缩机个数", "0x000A:1 或 2", Regs.F_CompressorCount, 1, 2);

            // ── 厂家参数:各类偏差 / 上下限 / 保护值(0.1 单位) ──
            AddFactoryTenthsCommand("设置加载偏差", "0x0010:0.0~10.0", Regs.F_LoadDeviation, 0.0, 10.0);
            AddFactoryTenthsCommand("设置卸载偏差", "0x0011:0.0~10.0", Regs.F_UnloadDeviation, 0.0, 10.0);
            AddFactoryTenthsCommand("设置设定温度最大值", "0x0012:-50.0~99.9", Regs.F_SetTempMax, -50.0, 99.9);
            AddFactoryTenthsCommand("设置设定温度最小值", "0x0013:-50.0~99.9", Regs.F_SetTempMin, -50.0, 99.9);
            AddFactoryTenthsCommand("设置液体探头温度补偿", "0x0014:-9.9~9.9", Regs.F_LiquidTempComp, -9.9, 9.9);
            AddFactoryTenthsCommand("设置低温保护", "0x0015:-55.0~99.9", Regs.F_LowTempProtect, -55.0, 99.9);
            AddFactoryTenthsCommand("设置超温预警", "0x0016:0.0~99.9", Regs.F_OverTempWarn, 0.0, 99.9);
            AddFactoryTenthsCommand("设置超温报警", "0x0017:0.0~99.9", Regs.F_OverTempAlarm, 0.0, 99.9);
            AddFactoryTenthsCommand("设置超温回差", "0x0018:0.0~99.9", Regs.F_OverTempHysteresis, 0.0, 99.9);
            AddFactoryTenthsCommand("设置防冻探头温度补偿", "0x0019:-9.9~9.9", Regs.F_AntiFreezeTempComp, -9.9, 9.9);

            // ── 厂家参数:各类延时 / 周期(整数) ─────────────────
            AddFactoryRangeCommand("设置冷冻启动延时", "0x0020:1~255", Regs.F_ChilledStartDelay, 1, 255);
            AddFactoryRangeCommand("设置冷却启动延时", "0x0021:1~255", Regs.F_CoolingStartDelay, 1, 255);
            AddFactoryRangeCommand("设置能量调节周期", "0x0022:0~255", Regs.F_EnergyCycle, 0, 255);
            AddFactoryRangeCommand("设置压缩机保护", "0x0023:0~255", Regs.F_CompressorProtect, 0, 255);
            AddFactoryRangeCommand("设置一般故障消", "0x0024:0~255", Regs.F_GeneralFaultClear, 0, 255);
            AddFactoryRangeCommand("设置水流不足延时", "0x0025:0~255", Regs.F_WaterFlowDelay, 0, 255);
            AddFactoryRangeCommand("设置低压检测延时", "0x0026:0~255", Regs.F_LowPressureDelay, 0, 255);
            AddFactoryRangeCommand("设置低压消", "0x0027:0~255", Regs.F_LowPressureClear, 0, 255);

            // ── 厂家参数:电流检测 / 额定电流 ────────────────────
            AddFactoryRangeCommand("设置电流检测", "0x0030:0=禁用 / 1=使用", Regs.F_CurrentDetect, 0, 1);
            AddFactoryTenthsCommand("设置 1#压缩机额定电流", "0x0031:0.0~35.0A", Regs.F_Comp1RatedCurrent, 0.0, 35.0);
            AddFactoryTenthsCommand("设置 2#压缩机额定电流", "0x0032:0.0~35.0A", Regs.F_Comp2RatedCurrent, 0.0, 35.0);
            AddFactoryTenthsCommand("设置冷冻泵额定电流", "0x0033:0.0~35.0A", Regs.F_ChilledPumpRated, 0.0, 35.0);
            AddFactoryTenthsCommand("设置冷却泵额定电流", "0x0034:0.0~35.0A", Regs.F_CoolingPumpRated, 0.0, 35.0);

            // ── 厂家参数:各类常开常闭开关 ──────────────────────
            AddFactoryRangeCommand("设置冷冻过载", "0x0040:0=常开 / 1=常闭", Regs.F_ChilledOverload, 0, 1);
            AddFactoryRangeCommand("设置冷冻水流开关", "0x0041:0=常开 / 1=常闭", Regs.F_ChilledFlowSwitch, 0, 1);
            AddFactoryRangeCommand("设置水位开关", "0x0042:0=常开 / 1=常闭", Regs.F_WaterLevelSwitch, 0, 1);
            AddFactoryRangeCommand("设置压缩机过载", "0x0043:0=常开 / 1=常闭", Regs.F_CompressorOverload, 0, 1);
            AddFactoryRangeCommand("设置压缩机低压", "0x0044:0=常开 / 1=常闭", Regs.F_CompressorLowPress, 0, 1);
            AddFactoryRangeCommand("设置压缩机高压", "0x0045:0=常开 / 1=常闭", Regs.F_CompressorHighPress, 0, 1);
            AddFactoryRangeCommand("设置三相电源故障", "0x0046:0=常开 / 1=常闭", Regs.F_ThreePhaseFault, 0, 1);
            AddFactoryRangeCommand("设置冷却过载", "0x0047:0=常开 / 1=常闭", Regs.F_CoolingOverload, 0, 1);

            // ── 厂家参数:密码 / 参数初始化 ──────────────────────
            AddFactoryRangeCommand("设置密码", "0x005F", Regs.F_Password, 0, 65535);

            Commands.Add(new DeviceCommand
            {
                Name = "参数初始化",
                HelpText = "文档说明:参数初始化,只初始化 0x0000~0x004F 的参数。" +
                           "初始化后命令要传到大板,传送数据 0X5A5A。然后重新读所有参数到屏上。",
                OutputParameters = SuccessOnly(),
                AsyncAction = AsyncWrapAction("参数初始化", async _ =>
                {
                    if (IsSimulationMode) return Success(true);
                    return Success(await WriteSingleAsync(Regs.F_ParamInit,
                        Regs.F_ParamInitMagic, CancellationToken.None));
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

        /// <summary>0x06 写单个寄存器到 0x0200 的用户命令。</summary>
        private void AddUserCmdCommand(string name, string help, ushort dataValue)
        {
            Commands.Add(new DeviceCommand
            {
                Name = name,
                HelpText = help,
                OutputParameters = SuccessOnly(),
                AsyncAction = AsyncWrapAction(name, async _ =>
                {
                    if (IsSimulationMode) return Success(true);
                    return Success(await WriteSingleAsync(Regs.UserCmdBase, dataValue, CancellationToken.None));
                })
            });
        }

        /// <summary>0x05 写线圈到 0x0200+相对地址的用户命令。</summary>
        private void AddUserCoilCommand(string name, string help, ushort relativeAddr)
        {
            Commands.Add(new DeviceCommand
            {
                Name = name,
                HelpText = help,
                OutputParameters = SuccessOnly(),
                AsyncAction = AsyncWrapAction(name, async _ =>
                {
                    if (IsSimulationMode) return Success(true);
                    return Success(await WriteSingleCoilAsync(
                        (ushort)(Regs.UserCmdBase + relativeAddr), true, CancellationToken.None));
                })
            });
        }

        /// <summary>厂家参数 0/1 开关。</summary>
        private void AddFactoryOnOffCommand(string name, string help, ushort reg)
            => AddFactoryRangeCommand(name, help, reg, 0, 1);

        /// <summary>厂家参数整数范围。</summary>
        private void AddFactoryRangeCommand(string name, string help, ushort reg, int min, int max)
        {
            Commands.Add(new DeviceCommand
            {
                Name = name,
                HelpText = help,
                InputParameters = new DeviceParameters
                {
                    Variables = new ObservableCollection<ParameterBase>
                    {
                        new NumberParameter("TargetValue", min, max, min, help, false).WithChoices(help, ParameterChoice.NameOf(name))
                    }
                },
                OutputParameters = SuccessOnly(),
                AsyncAction = AsyncWrapAction(name, async p =>
                {
                    if (IsSimulationMode) return Success(true);
                    ushort v = RequiredInteger(p, "TargetValue", min, max);
                    return Success(await WriteSingleAsync(reg, v, CancellationToken.None));
                })
            });
        }

        /// <summary>厂家参数 0.1 单位(温度/电流)。</summary>
        private void AddFactoryTenthsCommand(string name, string help, ushort reg, double min, double max)
        {
            Commands.Add(new DeviceCommand
            {
                Name = name,
                HelpText = help + "(单位 0.1)",
                InputParameters = new DeviceParameters
                {
                    Variables = new ObservableCollection<ParameterBase>
                    {
                        new NumberParameter("TargetValue", min, max, 0, help, false, "") { DecimalPlaces = 1 }
                    }
                },
                OutputParameters = SuccessOnly(),
                AsyncAction = AsyncWrapAction(name, async p =>
                {
                    if (IsSimulationMode) return Success(true);
                    double v = RequiredNumber(p, "TargetValue", min, max);
                    short raw = checked((short)Math.Round(v * 10.0, MidpointRounding.AwayFromZero));
                    return Success(await WriteSingleAsync(reg, unchecked((ushort)raw), CancellationToken.None));
                })
            });
        }
    }
}
