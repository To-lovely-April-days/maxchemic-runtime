// SiphonInfusionPump_ModbusRTU 的一部分：指令——启停、冲洗、压力和流量的设置。整个驱动的说明在 SiphonInfusionPump_ModbusRTU.cs 里。
using DevicePlugins.Devices;
using MaxChemical.Core;
using MaxChemical.Logging;
using System.Collections.Concurrent;
using System.Collections.ObjectModel;
using System.ComponentModel.Composition;
using System.Diagnostics;

namespace SiphonInfusionPump_ModbusTcp
{
    public partial class SiphonInfusionPump_ModbusRTU
    {
        /// <summary>启停、冲洗、压力和流量的设置</summary>
        private void RegisterWriteCommands()
        {
            // 停止 0x07
            Commands.Add(new DeviceCommand()
            {
                Name = "停止泵",
                ImageLocation = "",
                HelpText = "停止平流输液泵",
                OutputParameters = new DeviceParameters()
                {
                    Variables = new ObservableCollection<ParameterBase>()
                    {
                        new BooleanParameter("Success", true, "平流输液泵停止成功", true)
                    }
                },

                AsyncAction = AsyncWrapAction("停止泵", async parameter =>
                {
                    OnStateChanged("CommandState_停止水平输液泵", CommandExecutionState.Running);
                    try
                    {
                        ComId = Parameters.GetValue<string>("DeviceId");
                        bool success = false;

                        if (IsSimulationMode)
                        {
                            await Task.Delay(2000);
                            success = true;
                            lock (_simPumpLock) { _simPumpOn = false; }
                            SimPublishPumpFeed();   // 停泵→进料流量归零
                            InfoLog("模拟模式停止水平输液泵");
                        }
                        else
                        {
                            byte[] buffers = BuildWriteCmd(register: 0x0007, value: 0x0001);
                            success = await WriteAsync(buffers, 0, buffers.Length, CancellationToken.None);
                        }

                        OnStateChanged("CommandState_停止水平输液泵",
                            success ? CommandExecutionState.Succeeded : CommandExecutionState.Failed);

                        return new DeviceParameters()
                        {
                            Variables = new ObservableCollection<ParameterBase>()
                            {
                                new BooleanParameter("Success", success, "平流输液泵停止成功", true)
                            }
                        };
                    }
                    catch (Exception ex)
                    {
                        OnStateChanged("CommandState_停止水平输液泵", CommandExecutionState.Error);
                        ErrorLog($"平流输液泵停止失败:{ex.Message}");
                        throw;
                    }
                })
            });

            // 启动 0x05
            Commands.Add(new DeviceCommand()
            {
                Name = "启动泵",
                ImageLocation = "",
                HelpText = "启动平流输液泵",
                OutputParameters = new DeviceParameters()
                {
                    Variables = new ObservableCollection<ParameterBase>()
                    {
                        new BooleanParameter("Success", false, "平流输液泵启动成功", true)
                    }
                },

                AsyncAction = AsyncWrapAction("启动泵", async parameters =>
                {
                    try
                    {
                        ComId = parameters.GetValue<string>("DeviceId");
                        bool success = false;

                        if (IsSimulationMode)
                        {
                            await Task.Delay(2000);
                            success = true;
                            lock (_simPumpLock) { _simPumpOn = true; }
                            SimPublishPumpFeed();   // 启泵→按设定流量进料
                            InfoLog("模拟模式启动水平输液泵");
                        }
                        else
                        {
                            byte[] buffers = BuildWriteCmd(register: 0x0005, value: 0x0001);
                            success = await WriteAsync(buffers, 0, buffers.Length, CancellationToken.None);
                        }

                        OnStateChanged("CommandState_启动水平输液泵",
                            success ? CommandExecutionState.Succeeded : CommandExecutionState.Failed);

                        return new DeviceParameters()
                        {
                            Variables = new ObservableCollection<ParameterBase>()
                            {
                                new BooleanParameter("Success", success, "平流输液泵启动成功", true)
                            }
                        };
                    }
                    catch (Exception e)
                    {
                        OnStateChanged("CommandState_启动水平输液泵", CommandExecutionState.Error);
                        ErrorLog($"平流输液泵启动失败:{e.Message}");
                        throw;
                    }
                })
            });

            // 冲洗 0x06
            Commands.Add(new DeviceCommand()
            {
                Name = "冲洗",
                ImageLocation = "",
                HelpText = "冲洗平流输液泵",
                OutputParameters = new DeviceParameters()
                {
                    Variables = new ObservableCollection<ParameterBase>()
                    {
                        new BooleanParameter("Success", false, "冲洗成功", true)
                    }
                },

                AsyncAction = AsyncWrapAction("冲洗", async parameters =>
                {
                    try
                    {
                        ComId = parameters.GetValue<string>("DeviceId");
                        bool success = false;

                        if (IsSimulationMode)
                        {
                            await Task.Delay(2000);
                            success = true;
                            InfoLog("模拟模式冲洗平流输液泵");
                        }
                        else
                        {
                            byte[] buffers = BuildWriteCmd(register: 0x0006, value: 0x0001);
                            success = await WriteAsync(buffers, 0, buffers.Length, CancellationToken.None);
                        }

                        OnStateChanged("CommandState_冲洗水平输液泵",
                            success ? CommandExecutionState.Succeeded : CommandExecutionState.Failed);

                        return new DeviceParameters()
                        {
                            Variables = new ObservableCollection<ParameterBase>()
                            {
                                new BooleanParameter("Success", success, "冲洗成功", true)
                            }
                        };
                    }
                    catch (Exception e)
                    {
                        OnStateChanged("CommandState_冲洗输液泵", CommandExecutionState.Error);
                        ErrorLog($"平流输液泵冲洗失败:{e.Message}");
                        throw;
                    }
                })
            });

            // 重置压力 0x08
            Commands.Add(new DeviceCommand()
            {
                Name = "重置压力",
                ImageLocation = "",
                HelpText = "平流输液泵重置压力",
                OutputParameters = new DeviceParameters()
                {
                    Variables = new ObservableCollection<ParameterBase>()
                    {
                        new BooleanParameter("Success", false, "重置压力成功", true)
                    }
                },

                AsyncAction = AsyncWrapAction("重置压力", async parameters =>
                {
                    try
                    {
                        ComId = parameters.GetValue<string>("DeviceId");
                        bool success = false;

                        if (IsSimulationMode)
                        {
                            await Task.Delay(1000);
                            success = true;
                            InfoLog("模拟模式平流输液泵重置压力");
                        }
                        else
                        {
                            byte[] buffers = BuildWriteCmd(register: 0x0008, value: 0x0001);
                            success = await WriteAsync(buffers, 0, buffers.Length, CancellationToken.None);
                        }

                        OnStateChanged("CommandState_重置压力",
                            success ? CommandExecutionState.Succeeded : CommandExecutionState.Failed);

                        return new DeviceParameters()
                        {
                            Variables = new ObservableCollection<ParameterBase>()
                            {
                                new BooleanParameter("Success", success, "重置压力成功", true)
                            }
                        };
                    }
                    catch (Exception e)
                    {
                        OnStateChanged("CommandState_重置压力", CommandExecutionState.Error);
                        ErrorLog($"平流输液泵重置压力失败:{e.Message}");
                        throw;
                    }
                })
            });

            // 设置压力上限
            Commands.Add(new DeviceCommand()
            {
                Name = "设置压力上限",
                ImageLocation = "",
                HelpText = "设置平流输液泵压力上限",
                InputParameters = new DeviceParameters()
                {
                    Variables = new ObservableCollection<ParameterBase>()
                    {
                        new NumberParameter("PressureUpperLimit", 0, 25, 20, "设置的上限值", false)
                    }
                },
                OutputParameters = new DeviceParameters()
                {
                    Variables = new ObservableCollection<ParameterBase>()
                    {
                        new BooleanParameter("Success", true, "设置成功", true),
                        new NumberParameter("SetUpperLimit", 0, 100, 0, "设置的上限值", true)
                    }
                },

                AsyncAction = AsyncWrapAction("设置压力上限", async parameter =>
                {
                    try
                    {
                        ComId = Parameters.GetValue<string>("DeviceId");
                        bool success = false;
                        float upperLimit = parameter.GetValue<float>("PressureUpperLimit");

                        if (IsSimulationMode)
                        {
                            await Task.Delay(2000);
                            success = true;
                            InfoLog($"模拟模式设置平流输液泵压力上限:{upperLimit} Mpa");
                        }
                        else
                        {
                            byte[] buffers = BuildWriteCmd(register: 0x0002, value: (ushort)(upperLimit * 10));
                            success = await WriteAsync(buffers, 0, buffers.Length, CancellationToken.None);
                        }

                        return new DeviceParameters()
                        {
                            Variables = new ObservableCollection<ParameterBase>()
                            {
                                new BooleanParameter("Success", success, "设置成功", true),
                                new NumberParameter("SetUpperLimit", 0, 25, upperLimit, "设置的上限值", true)
                            }
                        };
                    }
                    catch (Exception e)
                    {
                        ErrorLog($"设置平流输液泵压力上限失败:{e.Message}");
                        throw;
                    }
                })
            });

            // 设置压力下限
            Commands.Add(new DeviceCommand()
            {
                Name = "设置压力下限",
                ImageLocation = "",
                HelpText = "设置平流输液泵的最小压力",
                InputParameters = new DeviceParameters()
                {
                    Variables = new ObservableCollection<ParameterBase>()
                    {
                        new NumberParameter("PressureLowerLimit", 0, 25, 0, "设置的下限值", false)
                    }
                },
                OutputParameters = new DeviceParameters()
                {
                    Variables = new ObservableCollection<ParameterBase>()
                    {
                        new BooleanParameter("Success", true, "设置成功", true),
                        new NumberParameter("SetLowerLimit", 0, 100, 0, "设置的下限值", true)
                    }
                },

                AsyncAction = AsyncWrapAction("设置压力下限", async parameter =>
                {
                    try
                    {
                        ComId = Parameters.GetValue<string>("DeviceId");
                        bool success = false;
                        float lowerLimit = parameter.GetValue<float>("PressureLowerLimit");

                        if (IsSimulationMode)
                        {
                            await Task.Delay(2000);
                            success = true;
                            InfoLog($"模拟模式设置平流输液泵压力下限:{lowerLimit} Mpa");
                        }
                        else
                        {
                            byte[] buffers = BuildWriteCmd(register: 0x0003, value: (ushort)(lowerLimit * 10));
                            success = await WriteAsync(buffers, 0, buffers.Length, CancellationToken.None);
                        }

                        return new DeviceParameters()
                        {
                            Variables = new ObservableCollection<ParameterBase>()
                            {
                                new BooleanParameter("Success", success, "设置成功", true),
                                new NumberParameter("SetLowerLimit", 0, 100, lowerLimit, "设置的下限值", true)
                            }
                        };
                    }
                    catch (Exception e)
                    {
                        ErrorLog($"设置平流输液泵压力下限失败:{e.Message}");
                        throw;
                    }
                })
            });

            // 设置流量
            Commands.Add(new DeviceCommand()
            {
                Name = "设置流量",
                ImageLocation = "",
                HelpText = "设置平流输液泵流量",
                InputParameters = new DeviceParameters()
                {
                    Variables = new ObservableCollection<ParameterBase>()
                    {
                        new NumberParameter("TargetFlow", 0, 9999, 0, "设置的目标值", true, "ml/min")
                    }
                },
                OutputParameters = new DeviceParameters()
                {
                    Variables = new ObservableCollection<ParameterBase>()
                    {
                        new BooleanParameter("Success", false, "设置平流输液泵流量成功", true),
                        new NumberParameter("SetFlow", 0, 9999, 0, "设置的目标值", true, "ml/min")
                    }
                },

                AsyncAction = AsyncWrapAction("设置流量", async parameters =>
                {
                    try
                    {
                        ComId = parameters.GetValue<string>("DeviceId");
                        bool success = false;
                        float target = parameters.GetValue<float>("TargetFlow");

                        if (IsSimulationMode)
                        {
                            await Task.Delay(2000);
                            success = true;
                            lock (_simPumpLock) { _simPumpFlow = target; }
                            SimPublishPumpFeed();   // 更新设定流量→刷新进料
                            InfoLog("模拟模式设置平流输液泵流量");
                        }
                        else
                        {
                            byte[] buffers = BuildWriteCmd(register: 0x0000, value: (ushort)(target * 100));
                            success = await WriteAsync(buffers, 0, buffers.Length, CancellationToken.None);
                        }

                        OnStateChanged("CommandState_设置平流输液泵流量",
                            success ? CommandExecutionState.Succeeded : CommandExecutionState.Failed);

                        return new DeviceParameters()
                        {
                            Variables = new ObservableCollection<ParameterBase>()
                            {
                                new BooleanParameter("Success", success, "设置平流输液泵流量成功", true),
                                new NumberParameter("SetFlow", 0, 9999, target, "设置的目标值", true, "ml/min")
                            }
                        };
                    }
                    catch (Exception e)
                    {
                        OnStateChanged("CommandState_设置平流输液泵流量", CommandExecutionState.Error);
                        ErrorLog($"设置平流输液泵流量失败:{e.Message}");
                        throw;
                    }
                })
            });

            // 设置流量2
            Commands.Add(new DeviceCommand()
            {
                Name = "设置流量2",
                ImageLocation = "",
                HelpText = "设置平流输液泵流量2",
                InputParameters = new DeviceParameters()
                {
                    Variables = new ObservableCollection<ParameterBase>()
                    {
                        new NumberParameter("TargetFlow2", 0, 9999, 0, "设置的目标值", true, "ml/min")
                    }
                },
                OutputParameters = new DeviceParameters()
                {
                    Variables = new ObservableCollection<ParameterBase>()
                    {
                        new BooleanParameter("Success", false, "设置平流输液泵流量2成功", true)
                    }
                },

                AsyncAction = AsyncWrapAction("设置流量2", async parameters =>
                {
                    try
                    {
                        ComId = parameters.GetValue<string>("DeviceId");
                        bool success = false;
                        float target = parameters.GetValue<float>("TargetFlow2");

                        if (IsSimulationMode)
                        {
                            await Task.Delay(2000);
                            success = true;
                            InfoLog("模拟模式设置平流输液泵流量2");
                        }
                        else
                        {
                            byte[] buffers = BuildWriteCmd(register: 0x0001, value: (ushort)(target * 10));
                            success = await WriteAsync(buffers, 0, buffers.Length, CancellationToken.None);
                        }

                        OnStateChanged("CommandState_设置平流输液泵流量2",
                            success ? CommandExecutionState.Succeeded : CommandExecutionState.Failed);

                        return new DeviceParameters()
                        {
                            Variables = new ObservableCollection<ParameterBase>()
                            {
                                new BooleanParameter("Success", success, "设置平流输液泵流量2成功", true)
                            }
                        };
                    }
                    catch (Exception e)
                    {
                        OnStateChanged("CommandState_设置平流输液泵流量2", CommandExecutionState.Error);
                        ErrorLog($"设置平流输液泵流量2失败:{e.Message}");
                        throw;
                    }
                })
            });
        }
    }
}
