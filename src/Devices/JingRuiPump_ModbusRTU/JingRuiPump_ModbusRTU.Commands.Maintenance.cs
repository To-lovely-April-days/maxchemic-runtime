// JingRuiPump_ModbusRTU 的一部分：指令——压力上下限、校零、消故障、读。整个驱动的说明在 JingRuiPump_ModbusRTU.cs 里。
using DevicePlugins.Devices;
using MaxChemical.Core;
using MaxChemical.Logging;
using System.Collections.Concurrent;
using System.Collections.ObjectModel;
using System.ComponentModel.Composition;
using System.Diagnostics;

namespace JingRuiPump_ModbusRTU
{
    public partial class JingRuiPump_ModbusRTU
    {
        /// <summary>压力上下限、校零、消故障、读</summary>
        private void RegisterPressureAndReadCommands()
        {
            // ════════════ 设置压力上下限 ════════════
            Commands.Add(new DeviceCommand()
            {
                Name = "设置压力上下限",
                HelpText = "写寄存器 2 / 3(0.1 MPa)设定压力报警上下限。" +
                           "手册警示:通过 485 改最大压力时务必确认不超过泵本体的最大压力,否则可能损坏泵;" +
                           "部分泵型另有最低压力运行限值,下限不要随手写 0。这两个寄存器只写不可读,故不做回读比对。",

                InputParameters = new DeviceParameters()
                {
                    Variables = new ObservableCollection<ParameterBase>()
                    {
                        new NumberParameter("PressureMax", 0, 19.9, 4, "压力上限", true, "MPa"),
                        new NumberParameter("PressureMin", 0, 19.9, 0, "压力下限", true, "MPa")
                    }
                },
                OutputParameters = new DeviceParameters()
                {
                    Variables = new ObservableCollection<ParameterBase>()
                    {
                        new BooleanParameter("Success", false, "设置成功", true),
                        new NumberParameter("SetPressureMax", 0, 19.9, 0, "设定的压力上限", true, "MPa"),
                        new NumberParameter("SetPressureMin", 0, 19.9, 0, "设定的压力下限", true, "MPa")
                    }
                },

                AsyncAction = AsyncWrapAction("设置压力上下限", async parameter =>
                {
                    ComId = Parameters.GetValue<string>("DeviceId");
                    double pMax = ClampPressure(parameter.GetValue<double>("PressureMax"));
                    double pMin = ClampPressure(parameter.GetValue<double>("PressureMin"));

                    // 下限高于上限是配置错误,直接挡在通讯之前,别让泵拿到自相矛盾的两个限值
                    if (pMin > pMax)
                    {
                        ErrorLog($"压力下限 {pMin:F1} MPa 高于上限 {pMax:F1} MPa,拒绝下发");
                        OnStateChanged("CommandState_设置压力上下限", CommandExecutionState.Failed);
                        return new DeviceParameters()
                        {
                            Variables = new ObservableCollection<ParameterBase>()
                            {
                                new BooleanParameter("Success", false, "设置成功", true),
                                new NumberParameter("SetPressureMax", 0, 19.9, pMax, "设定的压力上限", true, "MPa"),
                                new NumberParameter("SetPressureMin", 0, 19.9, pMin, "设定的压力下限", true, "MPa")
                            }
                        };
                    }

                    bool success;
                    OnStateChanged("CommandState_设置压力上下限", CommandExecutionState.Running);

                    if (IsSimulationMode)
                    {
                        await Task.Delay(300);
                        success = true;
                        InfoLog($"模拟模式设置压力上下限:{pMax:F1} / {pMin:F1} MPa");
                    }
                    else
                    {
                        bool ok1 = await WriteRegisterAsync(RegPressureMax, ToRegister(pMax * PressureSetScale), CancellationToken.None);
                        bool ok2 = await WriteRegisterAsync(RegPressureMin, ToRegister(pMin * PressureSetScale), CancellationToken.None);
                        success = ok1 && ok2;
                    }

                    if (success)
                    {
                        _lastPressureMax = pMax;
                        _lastPressureMin = pMin;
                        OnStateChanged("PressureMax", pMax);
                        OnStateChanged("PressureMin", pMin);
                    }
                    OnStateChanged("CommandState_设置压力上下限",
                        success ? CommandExecutionState.Succeeded : CommandExecutionState.Failed);

                    return new DeviceParameters()
                    {
                        Variables = new ObservableCollection<ParameterBase>()
                        {
                            new BooleanParameter("Success", success, "设置成功", true),
                            new NumberParameter("SetPressureMax", 0, 19.9, pMax, "设定的压力上限", true, "MPa"),
                            new NumberParameter("SetPressureMin", 0, 19.9, pMin, "设定的压力下限", true, "MPa")
                        }
                    };
                })
            });

            // ════════════ 压力校零 ════════════
            Commands.Add(new DeviceCommand()
            {
                Name = "压力校零",
                HelpText = "写寄存器 8 = 1 做压力零点校准。必须在泵停止、管路完全泄压的状态下执行," +
                           "带压校零会把当前残压当作零点,之后所有压力读数都会偏低。",
                OutputParameters = new DeviceParameters()
                {
                    Variables = new ObservableCollection<ParameterBase>()
                    {
                        new BooleanParameter("Success", false, "校零成功", true)
                    }
                },

                AsyncAction = AsyncWrapAction("压力校零", async parameter =>
                {
                    ComId = Parameters.GetValue<string>("DeviceId");
                    bool success;

                    if (IsSimulationMode)
                    {
                        await Task.Delay(500);
                        lock (_simLock) { _simPressure = 0; }
                        success = true;
                        InfoLog("模拟模式压力校零");
                    }
                    else
                    {
                        success = await WriteRegisterAsync(RegPressureZero, 1, CancellationToken.None);
                    }

                    OnStateChanged("CommandState_压力校零",
                        success ? CommandExecutionState.Succeeded : CommandExecutionState.Failed);

                    return new DeviceParameters()
                    {
                        Variables = new ObservableCollection<ParameterBase>()
                        {
                            new BooleanParameter("Success", success, "校零成功", true)
                        }
                    };
                })
            });

            // ════════════ 故障消除 ════════════
            Commands.Add(new DeviceCommand()
            {
                Name = "故障消除",
                HelpText = "写寄存器 9 = 1 清除故障标志。只清标志,不解决成因 —— " +
                           "超压/欠压的根因(堵塞、漏液、限值设置不当)不排除的话,重启后会再次报警。",
                OutputParameters = new DeviceParameters()
                {
                    Variables = new ObservableCollection<ParameterBase>()
                    {
                        new BooleanParameter("Success", false, "故障消除成功", true)
                    }
                },

                AsyncAction = AsyncWrapAction("故障消除", async parameter =>
                {
                    ComId = Parameters.GetValue<string>("DeviceId");
                    bool success;

                    if (IsSimulationMode)
                    {
                        await Task.Delay(300);
                        lock (_simLock) { _simFault = 0; }
                        success = true;
                        InfoLog("模拟模式故障消除");
                    }
                    else
                    {
                        success = await WriteRegisterAsync(RegFaultClear, 1, CancellationToken.None);
                    }

                    if (success)
                    {
                        _lastFault = 0;
                        // 一律推 double —— 画布控件与屏幕都按 double 拆包,推 int 会被静默丢弃
                        OnStateChanged("FaultCode", 0.0);
                    }
                    OnStateChanged("CommandState_故障消除",
                        success ? CommandExecutionState.Succeeded : CommandExecutionState.Failed);

                    return new DeviceParameters()
                    {
                        Variables = new ObservableCollection<ParameterBase>()
                        {
                            new BooleanParameter("Success", success, "故障消除成功", true)
                        }
                    };
                })
            });

            // ════════════ 读序列号后四位 ════════════
            Commands.Add(new DeviceCommand()
            {
                Name = "读序列号后四位",
                HelpText = "读寄存器 22,取序列号最后四位。改 485 地址的前置步骤:" +
                           "读后四位 → 写寄存器 21 验证后四位 → 写寄存器 20 改地址。" +
                           "地址不明时可用广播地址 255 连接后再读。",
                OutputParameters = new DeviceParameters()
                {
                    Variables = new ObservableCollection<ParameterBase>()
                    {
                        new NumberParameter("SerialTail", 0, 65535, 0, "序列号后四位", true)
                    }
                },

                AsyncAction = AsyncWrapAction("读序列号后四位", async parameter =>
                {
                    ComId = Parameters.GetValue<string>("DeviceId");
                    int tail = 0;

                    if (IsSimulationMode)
                    {
                        await Task.Delay(200);
                        tail = 1202;   // 手册截图里的 JR20119011202
                        InfoLog($"模拟模式读序列号后四位:{tail}");
                    }
                    else
                    {
                        var regs = await ReadRegistersAsync(RegSerialRead, 1, CancellationToken.None);
                        if (regs != null && regs.Length >= 1) tail = (ushort)regs[0];
                    }

                    return new DeviceParameters()
                    {
                        Variables = new ObservableCollection<ParameterBase>()
                        {
                            new NumberParameter("SerialTail", 0, 65535, tail, "序列号后四位", true)
                        }
                    };
                })
            });

            // ════════════ 获取所有数据(监控/屏幕/自动采集的取数来源) ════════════
            Commands.Add(new DeviceCommand()
            {
                Name = "获取所有数据",
                HelpText = "一轮读取实时压力、系统状态、实时流量、故障状态与设定流量回显。" +
                           "拆成 2~3 帧 FC03,只覆盖手册标注可读的连续区段,不跨过只写寄存器。",

                OutputParameters = new DeviceParameters()
                {
                    Variables = new ObservableCollection<ParameterBase>()
                    {
                        new NumberParameter("Flow", 0, 30000, 0, "当前实时流量", true, "mL/min"),
                        new NumberParameter("FlowSV", 0, 30000, 0, "设定流量", true, "mL/min"),
                        new NumberParameter("Pressure", 0, 20, 0, "实时压力", true, "MPa"),
                        new NumberParameter("PressureMax", 0, 19.9, 0, "压力上限(上次下发值)", true, "MPa"),
                        new NumberParameter("PressureMin", 0, 19.9, 0, "压力下限(上次下发值)", true, "MPa"),
                        new NumberParameter("FaultCode", 0, 255, 0, "故障码", true),
                        new BooleanParameter("IsRunning", false, "泵正在运行", true).WithLabels("运行中", "已停止"),
                        new BooleanParameter("IsDosing", false, "定量输送中", true),
                        new BooleanParameter("FaultHighPressure", false, "压力超上限", true),
                        new BooleanParameter("FaultLowPressure", false, "压力超下限", true),
                        new BooleanParameter("FaultCircuit", false, "电路故障", true),
                        new BooleanParameter("FaultPumpBody", false, "泵体故障", true),
                        new BooleanParameter("FaultDriver", false, "驱动器故障", true)
                    }
                },

                AsyncAction = AsyncWrapAction("获取所有数据", async parameter =>
                {
                    ComId = Parameters.GetValue<string>("DeviceId");

                    double pressure, flowPv, flowSv;
                    bool running;
                    int fault;

                    if (IsSimulationMode)
                    {
                        await Task.Delay(200);
                        lock (_simLock)
                        {
                            // 流量向设定值一阶逼近,停机时归零
                            if (_simRunning) _simFlowPv += (_simFlowSv - _simFlowPv) * 0.35 + SimulationHub.Noise(0.02);
                            else _simFlowPv += (0 - _simFlowPv) * 0.5;
                            if (_simFlowPv < 0.005) _simFlowPv = 0;

                            // 压力大致随流量走,叠一点噪声
                            double pTarget = _simRunning ? 0.6 + _simFlowPv * 0.05 : 0;
                            _simPressure += (pTarget - _simPressure) * 0.25 + SimulationHub.Noise(0.01);
                            if (_simPressure < 0) _simPressure = 0;

                            // 定量:每轮扣掉这一秒送出的体积,送完自停
                            if (_simRunning && _simDoseRemain > 0)
                            {
                                _simDoseRemain -= _simFlowPv / 60.0 * (AutoCollectIntervalMs / 1000.0);
                                if (_simDoseRemain <= 0) { _simDoseRemain = 0; _simRunning = false; }
                            }

                            // 超过上限就报 5,与真机故障码一致
                            if (_simRunning && _simPressure > _lastPressureMax && _lastPressureMax > 0) _simFault = 5;

                            pressure = Math.Round(_simPressure, 3);
                            flowPv = Math.Round(_simFlowPv, 2);
                            flowSv = _simFlowSv;
                            running = _simRunning;
                            fault = _simFault;
                        }
                        SimPublishPumpFeed();
                    }
                    else
                    {
                        // 帧1:实时压力(0.001 MPa)
                        var pRegs = await ReadRegistersAsync(RegPressurePv, 1, CancellationToken.None);
                        pressure = pRegs != null && pRegs.Length >= 1
                            ? (ushort)pRegs[0] / PressurePvScale
                            : _lastPressure;

                        // 帧2:系统状态 / 实时流量(0.1) / 故障状态
                        var core = await ReadRegistersAsync(PollCoreStart, PollCoreCount, CancellationToken.None);
                        if (core != null && core.Length >= PollCoreCount)
                        {
                            running = core[0] != 0;
                            flowPv = (ushort)core[1] / FlowScale01;
                            fault = (ushort)core[2];
                        }
                        else
                        {
                            running = _lastRunning;
                            flowPv = _lastFlowPv;
                            fault = _lastFault;
                        }

                        // 帧3:扩展区 —— 设定流量与更高精度的实时流量。老主板没有这段,失败一次后就不再发。
                        flowSv = _lastFlowSv;
                        if (_extendedRegsSupported)
                        {
                            short[]? ext;
                            try
                            {
                                ext = await ReadRegistersAsync(PollExtStart, PollExtCount, CancellationToken.None);
                            }
                            catch (TimeoutException)
                            {
                                // 固件没有这段寄存器时,有的返回非法地址异常码(上面已按 null 处理),
                                // 有的干脆不应答。后者若不在这里吞掉,每轮采集都要白等 3 次重试才报错,
                                // 前两帧读到的好数据也会被一起丢掉。
                                ext = null;
                            }

                            if (ext != null && ext.Length >= PollExtCount)
                            {
                                _extendedRegsMissCount = 0;
                                // ext[0]=设定流量 0.1  ext[1]=设定流量 0.01  ext[2]=实时流量 0.01
                                flowSv = (ushort)ext[1] / FlowScale001;
                                if (flowSv <= 0) flowSv = (ushort)ext[0] / FlowScale01;
                                flowPv = (ushort)ext[2] / FlowScale001;
                            }
                            else if (++_extendedRegsMissCount >= ExtendedRegsMissLimit)
                            {
                                _extendedRegsSupported = false;
                                InfoLog($"扩展寄存器 29~31 连续 {ExtendedRegsMissLimit} 次读不到,判定本机不支持;" +
                                        "流量改用 0.1 mL/min 精度,设定流量以本地记录为准");
                            }
                        }
                    }

                    // 定量状态:泵自己停下来就说明这一次定量送完了
                    bool dosing = _lastDosing && running;
                    if (_lastDosing && !running) _lastDosing = false;

                    PushReadingsToUI(flowPv, flowSv, pressure, running, dosing, fault);

                    return new DeviceParameters()
                    {
                        Variables = new ObservableCollection<ParameterBase>()
                        {
                            new NumberParameter("Flow", 0, 30000, flowPv, "当前实时流量", true, "mL/min"),
                            new NumberParameter("FlowSV", 0, 30000, flowSv, "设定流量", true, "mL/min"),
                            new NumberParameter("Pressure", 0, 20, pressure, "实时压力", true, "MPa"),
                            new NumberParameter("PressureMax", 0, 19.9, _lastPressureMax, "压力上限(上次下发值)", true, "MPa"),
                            new NumberParameter("PressureMin", 0, 19.9, _lastPressureMin, "压力下限(上次下发值)", true, "MPa"),
                            new NumberParameter("FaultCode", 0, 255, fault, "故障码", true),
                            new BooleanParameter("IsRunning", running, "泵正在运行", true).WithLabels("运行中", "已停止"),
                            new BooleanParameter("IsDosing", dosing, "定量输送中", true),
                            new BooleanParameter("FaultHighPressure", fault == 5, "压力超上限", true),
                            new BooleanParameter("FaultLowPressure", fault == 6, "压力超下限", true),
                            new BooleanParameter("FaultCircuit", fault == 1, "电路故障", true),
                            new BooleanParameter("FaultPumpBody", fault == 7, "泵体故障", true),
                            new BooleanParameter("FaultDriver", fault == 44, "驱动器故障", true)
                        }
                    };
                })
            });
        }
    }
}
