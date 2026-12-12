// JingRuiPump_ModbusRTU 的一部分：指令——流量、启停、定量输送。整个驱动的说明在 JingRuiPump_ModbusRTU.cs 里。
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
        /// <summary>流量、启停、定量输送</summary>
        private void RegisterPumpCommands()
        {
            // ════════════ 设置流量(写 + 回读比对) ════════════
            Commands.Add(new DeviceCommand()
            {
                Name = "设置流量",
                HelpText = "写寄存器 0(0.01 mL/min)设定流量,随后回读设定流量做一致性比对。" +
                           "手册明确建议启动前先写流量再读回比对,否则泵可能按屏幕存在 Flash 里的旧流量运行。" +
                           "回读不一致时本命令返回 Verified=false,不会掩盖问题。",

                InputParameters = new DeviceParameters()
                {
                    Variables = new ObservableCollection<ParameterBase>()
                    {
                        new NumberParameter("TargetFlow", 0, 299.99, 0, "流量设定值", true, "mL/min")
                    }
                },
                OutputParameters = new DeviceParameters()
                {
                    Variables = new ObservableCollection<ParameterBase>()
                    {
                        new BooleanParameter("Success", false, "设置流量成功", true),
                        new BooleanParameter("Verified", false, "回读流量与设定值一致", true),
                        new NumberParameter("SetFlow", 0, 299.99, 0, "设定的流量", true, "mL/min"),
                        new NumberParameter("ReadBackFlow", 0, 299.99, 0, "回读到的设定流量", true, "mL/min")
                    }
                },

                AsyncAction = AsyncWrapAction("设置流量", async parameter =>
                {
                    ComId = Parameters.GetValue<string>("DeviceId");
                    double target = ClampFlow(parameter.GetValue<double>("TargetFlow"));
                    bool success;
                    bool verified;
                    double readBack;

                    OnStateChanged("CommandState_设置流量", CommandExecutionState.Running);

                    if (IsSimulationMode)
                    {
                        await Task.Delay(200);
                        lock (_simLock) { _simFlowSv = target; }
                        SimPublishPumpFeed();
                        success = true;
                        verified = true;
                        readBack = target;
                        InfoLog($"模拟模式设置流量:{target:F2} mL/min");
                    }
                    else
                    {
                        (success, verified, readBack) = await WriteAndVerifyFlowAsync(target, CancellationToken.None);
                    }

                    if (success)
                    {
                        _lastFlowSv = target;
                        OnStateChanged("FlowSV", target);
                    }
                    OnStateChanged("CommandState_设置流量",
                        success ? CommandExecutionState.Succeeded : CommandExecutionState.Failed);

                    return new DeviceParameters()
                    {
                        Variables = new ObservableCollection<ParameterBase>()
                        {
                            new BooleanParameter("Success", success, "设置流量成功", true),
                            new BooleanParameter("Verified", verified, "回读流量与设定值一致", true),
                            new NumberParameter("SetFlow", 0, 299.99, target, "设定的流量", true, "mL/min"),
                            new NumberParameter("ReadBackFlow", 0, 299.99, readBack, "回读到的设定流量", true, "mL/min")
                        }
                    };
                })
            });

            // ════════════ 启动泵 ════════════
            Commands.Add(new DeviceCommand()
            {
                Name = "启动泵",
                HelpText = "写寄存器 5 = 1 启动。只发启动,不改流量 —— 泵会按它当前的设定流量运行。" +
                           "若不确定泵内设定值,请改用「按流量启动」。",
                OutputParameters = new DeviceParameters()
                {
                    Variables = new ObservableCollection<ParameterBase>()
                    {
                        new BooleanParameter("Success", false, "启动成功", true)
                    }
                },

                AsyncAction = AsyncWrapAction("启动泵", async parameter =>
                {
                    ComId = Parameters.GetValue<string>("DeviceId");
                    bool success;

                    OnStateChanged("CommandState_启动泵", CommandExecutionState.Running);

                    if (IsSimulationMode)
                    {
                        await Task.Delay(400);
                        lock (_simLock) { _simRunning = true; _simFault = 0; }
                        SimPublishPumpFeed();
                        success = true;
                        InfoLog("模拟模式启动精睿泵");
                    }
                    else
                    {
                        success = await WriteRegisterAsync(RegStart, 1, CancellationToken.None);
                    }

                    if (success)
                    {
                        _lastRunning = true;
                        OnStateChanged("IsRunning", true);
                    }
                    OnStateChanged("CommandState_启动泵",
                        success ? CommandExecutionState.Succeeded : CommandExecutionState.Failed);

                    return new DeviceParameters()
                    {
                        Variables = new ObservableCollection<ParameterBase>()
                        {
                            new BooleanParameter("Success", success, "启动成功", true)
                        }
                    };
                })
            });

            // ════════════ 停止泵 ════════════
            Commands.Add(new DeviceCommand()
            {
                Name = "停止泵",
                HelpText = "写寄存器 7 = 1 停止。定量运行中同样用这条中止。",
                OutputParameters = new DeviceParameters()
                {
                    Variables = new ObservableCollection<ParameterBase>()
                    {
                        new BooleanParameter("Success", false, "停止成功", true)
                    }
                },

                AsyncAction = AsyncWrapAction("停止泵", async parameter =>
                {
                    ComId = Parameters.GetValue<string>("DeviceId");
                    bool success;

                    OnStateChanged("CommandState_停止泵", CommandExecutionState.Running);

                    if (IsSimulationMode)
                    {
                        await Task.Delay(400);
                        lock (_simLock) { _simRunning = false; _simDoseRemain = 0; }
                        SimPublishPumpFeed();
                        success = true;
                        InfoLog("模拟模式停止精睿泵");
                    }
                    else
                    {
                        success = await WriteRegisterAsync(RegStop, 1, CancellationToken.None);
                    }

                    if (success)
                    {
                        _lastRunning = false;
                        _lastDosing = false;
                        OnStateChanged("IsRunning", false);
                        OnStateChanged("IsDosing", false);
                    }
                    OnStateChanged("CommandState_停止泵",
                        success ? CommandExecutionState.Succeeded : CommandExecutionState.Failed);

                    return new DeviceParameters()
                    {
                        Variables = new ObservableCollection<ParameterBase>()
                        {
                            new BooleanParameter("Success", success, "停止成功", true)
                        }
                    };
                })
            });

            // ════════════ 按流量启动(手册推荐的启动流程) ════════════
            Commands.Add(new DeviceCommand()
            {
                Name = "按流量启动",
                HelpText = "手册推荐的启动流程,一条命令完成三步:写流量 → 回读比对 → 启动。" +
                           "回读与设定不一致时直接判失败并且不启动,避免泵按 Flash 里的旧流量跑起来。" +
                           "流程编排里的进料动作建议一律用这条,而不是「设置流量」+「启动泵」两条。",

                InputParameters = new DeviceParameters()
                {
                    Variables = new ObservableCollection<ParameterBase>()
                    {
                        new NumberParameter("TargetFlow", 0, 299.99, 0, "流量设定值", true, "mL/min")
                    }
                },
                OutputParameters = new DeviceParameters()
                {
                    Variables = new ObservableCollection<ParameterBase>()
                    {
                        new BooleanParameter("Success", false, "按流量启动成功", true),
                        new BooleanParameter("Verified", false, "回读流量与设定值一致", true),
                        new NumberParameter("SetFlow", 0, 299.99, 0, "设定的流量", true, "mL/min"),
                        new NumberParameter("ReadBackFlow", 0, 299.99, 0, "回读到的设定流量", true, "mL/min")
                    }
                },

                AsyncAction = AsyncWrapAction("按流量启动", async parameter =>
                {
                    ComId = Parameters.GetValue<string>("DeviceId");
                    double target = ClampFlow(parameter.GetValue<double>("TargetFlow"));
                    bool written, verified, started;
                    double readBack;

                    OnStateChanged("CommandState_按流量启动", CommandExecutionState.Running);

                    if (IsSimulationMode)
                    {
                        await Task.Delay(500);
                        lock (_simLock) { _simFlowSv = target; _simRunning = true; _simFault = 0; }
                        SimPublishPumpFeed();
                        written = verified = started = true;
                        readBack = target;
                        InfoLog($"模拟模式按流量启动:{target:F2} mL/min");
                    }
                    else
                    {
                        (written, verified, readBack) = await WriteAndVerifyFlowAsync(target, CancellationToken.None);

                        if (written && verified)
                        {
                            started = await WriteRegisterAsync(RegStart, 1, CancellationToken.None);
                        }
                        else
                        {
                            // 比对不过就不启动 —— 宁可这一步失败,也不让泵按未知流量进料
                            started = false;
                            ErrorLog($"流量回读比对不通过(设定 {target:F2},回读 {readBack:F2} mL/min),已放弃启动");
                        }
                    }

                    bool success = written && verified && started;

                    if (written)
                    {
                        _lastFlowSv = target;
                        OnStateChanged("FlowSV", target);
                    }
                    if (success)
                    {
                        _lastRunning = true;
                        OnStateChanged("IsRunning", true);
                    }
                    OnStateChanged("CommandState_按流量启动",
                        success ? CommandExecutionState.Succeeded : CommandExecutionState.Failed);

                    return new DeviceParameters()
                    {
                        Variables = new ObservableCollection<ParameterBase>()
                        {
                            new BooleanParameter("Success", success, "按流量启动成功", true),
                            new BooleanParameter("Verified", verified, "回读流量与设定值一致", true),
                            new NumberParameter("SetFlow", 0, 299.99, target, "设定的流量", true, "mL/min"),
                            new NumberParameter("ReadBackFlow", 0, 299.99, readBack, "回读到的设定流量", true, "mL/min")
                        }
                    };
                })
            });

            // ════════════ 定量输送 ════════════
            Commands.Add(new DeviceCommand()
            {
                Name = "定量输送",
                HelpText = "写寄存器 10(0.1 mL)启动定量输送,泵按当前设定流量送完指定体积后自行停止。" +
                           "可选在定量前先下发流量(带回读比对)。中途要停用「停止泵」。" +
                           "注:手册报文示例里 20 mL 写的是 20 而不是 200,手册同时注明示例值可能与实际不符;" +
                           "本驱动按寄存器表的 0.1 mL 刻度实现,首次使用请用小体积实测标定一次。",

                InputParameters = new DeviceParameters()
                {
                    Variables = new ObservableCollection<ParameterBase>()
                    {
                        new NumberParameter("Volume", 0.1, 2999.9, 10, "定量体积", true, "mL"),
                        new NumberParameter("TargetFlow", 0, 299.99, 0, "定量流量(0=沿用泵内当前设定)", true, "mL/min")
                    }
                },
                OutputParameters = new DeviceParameters()
                {
                    Variables = new ObservableCollection<ParameterBase>()
                    {
                        new BooleanParameter("Success", false, "定量输送启动成功", true),
                        new NumberParameter("SetVolume", 0, 2999.9, 0, "定量体积", true, "mL")
                    }
                },

                AsyncAction = AsyncWrapAction("定量输送", async parameter =>
                {
                    ComId = Parameters.GetValue<string>("DeviceId");
                    double volume = ClampDose(parameter.GetValue<double>("Volume"));
                    double target = ClampFlow(parameter.GetValue<double>("TargetFlow"));
                    bool success;

                    OnStateChanged("CommandState_定量输送", CommandExecutionState.Running);

                    if (IsSimulationMode)
                    {
                        await Task.Delay(400);
                        lock (_simLock)
                        {
                            if (target > 0) _simFlowSv = target;
                            _simDoseRemain = volume;
                            _simRunning = true;
                            _simFault = 0;
                        }
                        SimPublishPumpFeed();
                        success = true;
                        InfoLog($"模拟模式定量输送 {volume:F1} mL");
                    }
                    else
                    {
                        bool flowOk = true;
                        if (target > 0)
                        {
                            var (w, v, _) = await WriteAndVerifyFlowAsync(target, CancellationToken.None);
                            flowOk = w && v;
                            if (!flowOk) ErrorLog($"定量前的流量比对不通过(设定 {target:F2} mL/min),已放弃定量启动");
                        }

                        success = flowOk
                               && await WriteRegisterAsync(RegDoseStart, ToRegister(volume * DoseScale), CancellationToken.None);
                    }

                    if (success)
                    {
                        if (target > 0) { _lastFlowSv = target; OnStateChanged("FlowSV", target); }
                        _lastDosing = true;
                        _lastDoseVolume = volume;
                        _lastRunning = true;
                        OnStateChanged("IsDosing", true);
                        OnStateChanged("DoseVolume", volume);
                        OnStateChanged("IsRunning", true);
                    }
                    OnStateChanged("CommandState_定量输送",
                        success ? CommandExecutionState.Succeeded : CommandExecutionState.Failed);

                    return new DeviceParameters()
                    {
                        Variables = new ObservableCollection<ParameterBase>()
                        {
                            new BooleanParameter("Success", success, "定量输送启动成功", true),
                            new NumberParameter("SetVolume", 0, 2999.9, volume, "定量体积", true, "mL")
                        }
                    };
                })
            });
        }
    }
}
