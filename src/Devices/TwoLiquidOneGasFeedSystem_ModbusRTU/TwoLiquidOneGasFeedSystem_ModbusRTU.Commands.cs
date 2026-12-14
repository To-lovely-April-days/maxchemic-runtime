// TwoLiquidOneGasFeedSystem_ModbusRTU 的一部分：指令。整个驱动的说明在 TwoLiquidOneGasFeedSystem_ModbusRTU.cs 里。
using DevicePlugins.Devices;
using MaxChemical.Core;
using MaxChemical.Logging;
using System.Collections.Concurrent;
using System.Collections.ObjectModel;
using System.ComponentModel.Composition;
using System.Diagnostics;
using System.IO.Ports;

namespace TwoLiquidOneGasFeedSystem_ModbusRTU
{
    public partial class TwoLiquidOneGasFeedSystem_ModbusRTU
    {
        private void InitializeCommands()
        {
            #region 批量读命令 (8 个)

            // 1. 获取 MFC 过程值: MFC F_SV / FLOW / Add (地址 0~5, 3 个 Float)
            AddBatchReadCommand(
                name: "获取MFC过程值",
                helpText: "一次读取 MFC 设定流量 / 瞬时流量 / 累计流量",
                startRegister: 0,
                floatFields: new[]
                {
                    ("MFC_FSV",  "MFC 设定流量", "L/min"),
                    ("MFC_FLOW", "MFC 瞬时流量", "L/min"),
                    ("MFC_Add",  "MFC 累计流量", "L"),
                });

            // 2. 获取泵1 过程值: F_SV / FLOW / Add / P (地址 6~13, 4 个 Float)
            AddBatchReadCommand(
                name: "获取泵1过程值",
                helpText: "一次读取 泵1 设定流量 / 瞬时流量 / 累计流量 / 压力",
                startRegister: 6,
                floatFields: new[]
                {
                    ("Pump1_FSV",  "泵1 设定流量", "mL/min"),
                    ("Pump1_FLOW", "泵1 瞬时流量", "mL/min"),
                    ("Pump1_Add",  "泵1 累计流量", "mL"),
                    ("Pump1_P",    "泵1 压力",     "MPa"),
                });

            // 3. 获取泵2 过程值: F_SV / FLOW / Add / P (地址 14~21, 4 个 Float)
            AddBatchReadCommand(
                name: "获取泵2过程值",
                helpText: "一次读取 泵2 设定流量 / 瞬时流量 / 累计流量 / 压力",
                startRegister: 14,
                floatFields: new[]
                {
                    ("Pump2_FSV",  "泵2 设定流量", "mL/min"),
                    ("Pump2_FLOW", "泵2 瞬时流量", "mL/min"),
                    ("Pump2_Add",  "泵2 累计流量", "mL"),
                    ("Pump2_P",    "泵2 压力",     "MPa"),
                });

            // 4. 获取 MFC 配置参数: 量程上下限 / 流量修正 / Dpt (地址 22~29, 4 个 Float)
            AddBatchReadCommand(
                name: "获取MFC配置参数",
                helpText: "一次读取 MFC 量程上限 / 量程下限 / 流量修正 / Dpt",
                startRegister: 22,
                floatFields: new[]
                {
                    ("MFC_RangeHigh",  "MFC 量程上限", "L/min"),
                    ("MFC_RangeLow",   "MFC 量程下限", "L/min"),
                    ("MFC_Correction", "MFC 流量修正", ""),
                    ("MFC_Dpt",        "MFC Dpt",     ""),
                });

            // 5. 获取泵压力报警设置: 泵1 / 泵2 压力上下限 (地址 30~37, 4 个 Float)
            AddBatchReadCommand(
                name: "获取泵压力报警设置",
                helpText: "一次读取 泵1/泵2 压力上下限报警值",
                startRegister: 30,
                floatFields: new[]
                {
                    ("Pump1_PHigh", "泵1 压力上限", "MPa"),
                    ("Pump1_PLow",  "泵1 压力下限", "MPa"),
                    ("Pump2_PHigh", "泵2 压力上限", "MPa"),
                    ("Pump2_PLow",  "泵2 压力下限", "MPa"),
                });

            // 6. 获取运行状态: MFC/泵1/泵2 ON/OFF (地址 38~40, 3 个 Int16)
            AddBatchReadInt16Command(
                name: "获取运行状态",
                helpText: "一次读取 MFC/泵1/泵2 运行状态",
                startRegister: 38,
                intFields: new[]
                {
                    ("MFC_OnOff",   "MFC ON/OFF (0:运行,1:停止)", false),
                    ("Pump1_OnOff", "泵1 ON/OFF (1:运行,0:停止)", false),
                    ("Pump2_OnOff", "泵2 ON/OFF (1:运行,0:停止)", false),
                });

            // 7. 获取所有报警: 5 个 Alarm + 复位 + 消音 + 状态 (地址 41~48, 8 个 Int16, 全部按 Bool 处理)
            AddBatchReadInt16Command(
                name: "获取所有报警",
                helpText: "一次读取所有报警位/复位/消音/状态",
                startRegister: 41,
                intFields: new[]
                {
                    ("Pump1_PAlarm",    "泵1 压力上限报警", true),
                    ("Pump2_PAlarm",    "泵2 压力上限报警", true),
                    ("MFC_CommAlarm",   "MFC 通信故障",     true),
                    ("Pump1_CommAlarm", "泵1 通信故障",     true),
                    ("Pump2_CommAlarm", "泵2 通信故障",     true),
                    ("AlarmReset",      "报警复位结果",     true),
                    ("AlarmSilence",    "报警消音结果",     true),
                    ("AlarmStatus",     "报警状态 (1:有报警)", true),
                });

            // 8. 获取所有数据 (一把梭, 调试用): 地址 0~48, 19 Float + 11 Int16 = 49 寄存器
            AddReadAllCommand();

            #endregion

            #region 写命令 (单点写入)

            // Float 写入 (功能码 0x10, 2 寄存器)
            AddWriteFloatCommand("设置MFC F_SV", "设置 MFC 流量设定值", "MFC F_SV", 0, "L/min");
            AddWriteFloatCommand("设置泵1 F_SV", "设置 泵1 流量设定值", "泵1 F_SV", 6, "mL/min");
            AddWriteFloatCommand("设置泵2 F_SV", "设置 泵2 流量设定值", "泵2 F_SV", 14, "mL/min");
            AddWriteFloatCommand("设置MFC量程上限", "设置 MFC 量程上限", "MFC 量程上限", 22, "L/min");
            AddWriteFloatCommand("设置MFC量程下限", "设置 MFC 量程下限", "MFC 量程下限", 24, "L/min");
            AddWriteFloatCommand("设置MFC流量修正", "设置 MFC 流量修正系数", "MFC 流量修正", 26);
            AddWriteFloatCommand("设置MFC Dpt", "设置 MFC 小数点位 (固定为1)", "MFC Dpt", 28);
            AddWriteFloatCommand("设置泵1压力上限", "设置 泵1 压力上限报警值", "泵1压力上限", 30, "MPa");
            AddWriteFloatCommand("设置泵1压力下限", "设置 泵1 压力下限报警值", "泵1压力下限", 32, "MPa");
            AddWriteFloatCommand("设置泵2压力上限", "设置 泵2 压力上限报警值", "泵2压力上限", 34, "MPa");
            AddWriteFloatCommand("设置泵2压力下限", "设置 泵2 压力下限报警值", "泵2压力下限", 36, "MPa");

            // Int16 写入 (功能码 0x06, 1 寄存器)
            AddWriteInt16Command("设置MFC ON/OFF", "设置 MFC 运行状态 (0:运行,1:停止)", "MFC ON/OFF", 38);
            AddWriteInt16Command("设置泵1 ON/OFF", "设置 泵1 运行状态 (1:运行,0:停止)", "泵1 ON/OFF", 39);
            AddWriteInt16Command("设置泵2 ON/OFF", "设置 泵2 运行状态 (1:运行,0:停止)", "泵2 ON/OFF", 40);

            // 触发型动作 (固定写 1)
            AddTriggerCommand("报警复位", "对所有报警执行复位 (写1)", 46);
            AddTriggerCommand("报警消音", "执行报警消音 (写1)", 47);

            #endregion
        }

        // ── 命令工厂方法 ──

        /// <summary>
        /// 批量读 Float (功能码 0x03, 一次读取多个连续 Float, 拆分到多个输出参数)。
        /// </summary>
        private void AddBatchReadCommand(
            string name,
            string helpText,
            ushort startRegister,
            (string Key, string Desc, string Unit)[] floatFields)
        {
            int count = floatFields.Length;
            ushort regCount = (ushort)(count * 2);

            // 默认输出参数 (全 0)
            var defaultOutputs = new ObservableCollection<ParameterBase>();
            foreach (var (key, desc, unit) in floatFields)
            {
                defaultOutputs.Add(new NumberParameter(key, -1000000, 1000000, 0, desc, true, unit));
            }

            Commands.Add(new DeviceCommand()
            {
                Name = name,
                HelpText = helpText,
                OutputParameters = new DeviceParameters() { Variables = defaultOutputs },

                AsyncAction = AsyncWrapAction(name, async parameter =>
                {
                    ComId = Parameters.GetValue<string>("DeviceId");
                    var outputs = new ObservableCollection<ParameterBase>();

                    if (IsSimulationMode)
                    {
                        await Task.Delay(200);
                        SimAdvanceFeed();
                        foreach (var (key, desc, unit) in floatFields)
                        {
                            float v = (float)Math.Round(SimFloatValue(key), 3);
                            outputs.Add(new NumberParameter(key, -1000000, 1000000, v, desc, true, unit));
                        }
                        InfoLog($"模拟模式 {name},共 {count} 个 Float");
                    }
                    else
                    {
                        byte[] sendCmd = BuildReadCmd(startRegister, regCount);
                        float[] values = await SendAndParseFloatsAsync(sendCmd, count, CancellationToken.None);

                        for (int i = 0; i < count; i++)
                        {
                            var (key, desc, unit) = floatFields[i];
                            outputs.Add(new NumberParameter(key, -1000000, 1000000, values[i], desc, true, unit));
                        }
                        InfoLog($"{name} 完成,起始地址 {startRegister},读 {count} 个 Float");
                    }

                    return new DeviceParameters() { Variables = outputs };
                })
            });
        }

        /// <summary>
        /// 批量读 Int16 (功能码 0x03, 一次读取多个连续 Int16 寄存器, 按需输出为 Bool 或 Number)。
        /// </summary>
        // 读回来的状态值是什么意思（界面上显示成字）。MFC 和泵的 0 / 1 是反的：MFC 0 运行，泵 1 运行。
        private static ParameterBase WithMeaning(ParameterBase p)
        {
            switch (p)
            {
                case NumberParameter n when n.Name == "MFC_OnOff":
                    n.Label = "MFC"; return n.WithChoices((0, "运行"), (1, "停止"));
                case NumberParameter n when n.Name == "Pump1_OnOff" || n.Name == "Pump2_OnOff":
                    n.Label = n.Name == "Pump1_OnOff" ? "泵1" : "泵2"; return n.WithChoices((1, "运行"), (0, "停止"));
                case BooleanParameter b when b.Name == "AlarmStatus":
                    b.Label = "报警状态"; return b.WithLabels("有报警", "无报警");
                default:
                    return p;
            }
        }

        private void AddBatchReadInt16Command(
            string name,
            string helpText,
            ushort startRegister,
            (string Key, string Desc, bool AsBool)[] intFields)
        {
            int count = intFields.Length;
            ushort regCount = (ushort)count;

            var defaultOutputs = new ObservableCollection<ParameterBase>();
            foreach (var (key, desc, asBool) in intFields)
            {
                if (asBool)
                    defaultOutputs.Add(WithMeaning(new BooleanParameter(key, false, desc, true)));
                else
                    defaultOutputs.Add(WithMeaning(new NumberParameter(key, -32768, 32767, 0, desc, true)));
            }

            Commands.Add(new DeviceCommand()
            {
                Name = name,
                HelpText = helpText,
                OutputParameters = new DeviceParameters() { Variables = defaultOutputs },

                AsyncAction = AsyncWrapAction(name, async parameter =>
                {
                    ComId = Parameters.GetValue<string>("DeviceId");
                    var outputs = new ObservableCollection<ParameterBase>();

                    if (IsSimulationMode)
                    {
                        await Task.Delay(200);
                        foreach (var (key, desc, asBool) in intFields)
                        {
                            short v = SimInt16Value(key);
                            if (asBool)
                                outputs.Add(new BooleanParameter(key, v == 1, desc, true));
                            else
                                outputs.Add(new NumberParameter(key, -32768, 32767, v, desc, true));
                        }
                        InfoLog($"模拟模式 {name},共 {count} 个 Int16");
                    }
                    else
                    {
                        byte[] sendCmd = BuildReadCmd(startRegister, regCount);
                        short[] values = await SendAndParseInt16sAsync(sendCmd, count, CancellationToken.None);

                        for (int i = 0; i < count; i++)
                        {
                            var (key, desc, asBool) = intFields[i];
                            if (asBool)
                                outputs.Add(new BooleanParameter(key, values[i] == 1, desc, true));
                            else
                                outputs.Add(new NumberParameter(key, -32768, 32767, values[i], desc, true));
                        }
                        InfoLog($"{name} 完成,起始地址 {startRegister},读 {count} 个 Int16");
                    }

                    return new DeviceParameters() { Variables = outputs };
                })
            });
        }

        /// <summary>
        /// 获取所有数据 (一次读 49 个寄存器: 19 Float + 11 Int16)。
        /// 注意:Modbus 单次最多 125 个寄存器,49 满足要求。
        /// </summary>
        private void AddReadAllCommand()
        {
            // Float 字段定义 (与上面批量读保持一致)
            var floats = new (string Key, string Desc, string Unit)[]
            {
                ("MFC_FSV",        "MFC 设定流量",   "L/min"),
                ("MFC_FLOW",       "MFC 瞬时流量",   "L/min"),
                ("MFC_Add",        "MFC 累计流量",   "L"),
                ("Pump1_FSV",      "泵1 设定流量",   "mL/min"),
                ("Pump1_FLOW",     "泵1 瞬时流量",   "mL/min"),
                ("Pump1_Add",      "泵1 累计流量",   "mL"),
                ("Pump1_P",        "泵1 压力",       "MPa"),
                ("Pump2_FSV",      "泵2 设定流量",   "mL/min"),
                ("Pump2_FLOW",     "泵2 瞬时流量",   "mL/min"),
                ("Pump2_Add",      "泵2 累计流量",   "mL"),
                ("Pump2_P",        "泵2 压力",       "MPa"),
                ("MFC_RangeHigh",  "MFC 量程上限",   "L/min"),
                ("MFC_RangeLow",   "MFC 量程下限",   "L/min"),
                ("MFC_Correction", "MFC 流量修正",   ""),
                ("MFC_Dpt",        "MFC Dpt",        ""),
                ("Pump1_PHigh",    "泵1 压力上限",   "MPa"),
                ("Pump1_PLow",     "泵1 压力下限",   "MPa"),
                ("Pump2_PHigh",    "泵2 压力上限",   "MPa"),
                ("Pump2_PLow",     "泵2 压力下限",   "MPa"),
            };

            // Int16 字段定义 (从地址 38 开始)
            var ints = new (string Key, string Desc, bool AsBool)[]
            {
                ("MFC_OnOff",       "MFC ON/OFF",    false),
                ("Pump1_OnOff",     "泵1 ON/OFF",    false),
                ("Pump2_OnOff",     "泵2 ON/OFF",    false),
                ("Pump1_PAlarm",    "泵1 压力上限报警", true),
                ("Pump2_PAlarm",    "泵2 压力上限报警", true),
                ("MFC_CommAlarm",   "MFC 通信故障",     true),
                ("Pump1_CommAlarm", "泵1 通信故障",     true),
                ("Pump2_CommAlarm", "泵2 通信故障",     true),
                ("AlarmReset",      "报警复位结果",     true),
                ("AlarmSilence",    "报警消音结果",     true),
                ("AlarmStatus",     "报警状态",         true),
            };

            // 默认输出
            var defaultOutputs = new ObservableCollection<ParameterBase>();
            foreach (var (key, desc, unit) in floats)
                defaultOutputs.Add(new NumberParameter(key, -1000000, 1000000, 0, desc, true, unit));
            foreach (var (key, desc, asBool) in ints)
            {
                if (asBool) defaultOutputs.Add(WithMeaning(new BooleanParameter(key, false, desc, true)));
                else defaultOutputs.Add(WithMeaning(new NumberParameter(key, -32768, 32767, 0, desc, true)));
            }

            Commands.Add(new DeviceCommand()
            {
                Name = "获取所有数据",
                HelpText = "一次读取所有过程值/配置/状态/报警 (调试用,共 49 个寄存器)",
                OutputParameters = new DeviceParameters() { Variables = defaultOutputs },

                AsyncAction = AsyncWrapAction("获取所有数据", async parameter =>
                {
                    ComId = Parameters.GetValue<string>("DeviceId");
                    var outputs = new ObservableCollection<ParameterBase>();

                    if (IsSimulationMode)
                    {
                        await Task.Delay(200);
                        SimAdvanceFeed();
                        foreach (var (key, desc, unit) in floats)
                            outputs.Add(new NumberParameter(key, -1000000, 1000000, (float)Math.Round(SimFloatValue(key), 3), desc, true, unit));
                        foreach (var (key, desc, asBool) in ints)
                        {
                            short v = SimInt16Value(key);
                            if (asBool) outputs.Add(new BooleanParameter(key, v == 1, desc, true));
                            else outputs.Add(new NumberParameter(key, -32768, 32767, v, desc, true));
                        }
                        InfoLog("模拟模式 获取所有数据");
                    }
                    else
                    {
                        // 一次读 49 个寄存器 (地址 0~48)
                        byte[] sendCmd = BuildReadCmd(0, 49);
                        ushort[] regs = await SendAndParseRegistersAsync(sendCmd, 49, CancellationToken.None);

                        // 解 19 个 Float (寄存器 0~37, 每对寄存器 = 1 Float, Big-endian)
                        for (int i = 0; i < floats.Length; i++)
                        {
                            float v = RegistersToFloat(regs[i * 2], regs[i * 2 + 1]);
                            var (key, desc, unit) = floats[i];
                            outputs.Add(new NumberParameter(key, -1000000, 1000000, v, desc, true, unit));
                        }

                        // 解 11 个 Int16 (寄存器 38~48)
                        for (int i = 0; i < ints.Length; i++)
                        {
                            short v = (short)regs[38 + i];
                            var (key, desc, asBool) = ints[i];
                            if (asBool) outputs.Add(new BooleanParameter(key, v == 1, desc, true));
                            else outputs.Add(new NumberParameter(key, -32768, 32767, v, desc, true));
                        }

                        InfoLog("获取所有数据 完成,共 49 个寄存器");
                    }

                    return new DeviceParameters() { Variables = outputs };
                })
            });
        }

        /// <summary>
        /// Float 写入 (功能码 0x10, 2 寄存器, IEEE-754 Big-endian)。
        /// </summary>
        private void AddWriteFloatCommand(string commandName, string helpText, string targetDesc, ushort register, string unit = "")
        {
            Commands.Add(new DeviceCommand()
            {
                Name = commandName,
                HelpText = helpText,

                InputParameters = new DeviceParameters()
                {
                    Variables = new ObservableCollection<ParameterBase>()
                    {
                        new NumberParameter("TargetValue", -1000000, 1000000, 0, $"{targetDesc} 目标值", true, unit)
                    }
                },

                OutputParameters = new DeviceParameters()
                {
                    Variables = new ObservableCollection<ParameterBase>()
                    {
                        new BooleanParameter("Success", false, "设置成功", true),
                        new NumberParameter("SetTargetValue", -1000000, 1000000, 0, $"设置的 {targetDesc} 值", true, unit)
                    }
                },

                AsyncAction = AsyncWrapAction(commandName, async parameter =>
                {
                    ComId = Parameters.GetValue<string>("DeviceId");
                    float target = parameter.GetValue<float>("TargetValue");
                    bool success;

                    if (IsSimulationMode)
                    {
                        await Task.Delay(200);
                        success = true;
                        SimOnWriteFloat(register, target);   // 记录设定流量并发布进料
                        InfoLog($"模拟模式 {commandName},目标值:{target}");
                    }
                    else
                    {
                        byte[] frame = BuildMultWriteFloatCmd(register, target);
                        success = await WriteAsync(frame, 0, frame.Length, CancellationToken.None);
                        InfoLog($"{commandName} 完成,成功:{success},目标值:{target}");
                    }

                    return new DeviceParameters()
                    {
                        Variables = new ObservableCollection<ParameterBase>()
                        {
                            new BooleanParameter("Success", success, "设置成功", true),
                            new NumberParameter("SetTargetValue", -1000000, 1000000, target, $"设置的 {targetDesc} 值", true, unit)
                        }
                    };
                })
            });
        }

        /// <summary>
        /// Int16 写入 (功能码 0x06, 1 寄存器)。
        /// </summary>
        private void AddWriteInt16Command(string commandName, string helpText, string targetDesc, ushort register)
        {
            Commands.Add(new DeviceCommand()
            {
                Name = commandName,
                HelpText = helpText,

                InputParameters = new DeviceParameters()
                {
                    Variables = new ObservableCollection<ParameterBase>()
                    {
                        new NumberParameter("TargetValue", -32768, 32767, 0, $"{targetDesc} 目标值", true)
                    }
                },

                OutputParameters = new DeviceParameters()
                {
                    Variables = new ObservableCollection<ParameterBase>()
                    {
                        new BooleanParameter("Success", false, "设置成功", true),
                        new NumberParameter("SetTargetValue", -32768, 32767, 0, $"设置的 {targetDesc}", true)
                    }
                },

                AsyncAction = AsyncWrapAction(commandName, async parameter =>
                {
                    ComId = Parameters.GetValue<string>("DeviceId");
                    short target = parameter.GetValue<short>("TargetValue");
                    bool success;

                    if (IsSimulationMode)
                    {
                        await Task.Delay(200);
                        success = true;
                        SimOnWriteInt16(register, target);   // 记录 ON/OFF 并发布进料
                        InfoLog($"模拟模式 {commandName},目标值:{target}");
                    }
                    else
                    {
                        byte[] frame = BuildWriteCmd(register, (ushort)target);
                        success = await WriteAsync(frame, 0, frame.Length, CancellationToken.None);
                        InfoLog($"{commandName} 完成,成功:{success},目标值:{target}");
                    }

                    return new DeviceParameters()
                    {
                        Variables = new ObservableCollection<ParameterBase>()
                        {
                            new BooleanParameter("Success", success, "设置成功", true),
                            new NumberParameter("SetTargetValue", -32768, 32767, target, $"设置的 {targetDesc}", true)
                        }
                    };
                })
            });
        }

        /// <summary>
        /// 触发型命令 (无输入,固定写 1)。用于报警复位/消音。
        /// </summary>
        private void AddTriggerCommand(string commandName, string helpText, ushort register)
        {
            Commands.Add(new DeviceCommand()
            {
                Name = commandName,
                HelpText = helpText,

                OutputParameters = new DeviceParameters()
                {
                    Variables = new ObservableCollection<ParameterBase>()
                    {
                        new BooleanParameter("Success", false, $"{commandName} 成功", true)
                    }
                },

                AsyncAction = AsyncWrapAction(commandName, async parameter =>
                {
                    ComId = Parameters.GetValue<string>("DeviceId");
                    bool success;

                    if (IsSimulationMode)
                    {
                        await Task.Delay(200);
                        success = true;
                        InfoLog($"模拟模式 {commandName}");
                    }
                    else
                    {
                        byte[] frame = BuildWriteCmd(register, 1);
                        success = await WriteAsync(frame, 0, frame.Length, CancellationToken.None);
                        InfoLog($"{commandName} 完成,成功:{success}");
                    }

                    return new DeviceParameters()
                    {
                        Variables = new ObservableCollection<ParameterBase>()
                        {
                            new BooleanParameter("Success", success, $"{commandName} 成功", true)
                        }
                    };
                })
            });
        }
    }
}
