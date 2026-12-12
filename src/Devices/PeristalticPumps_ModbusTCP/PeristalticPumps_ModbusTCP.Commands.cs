// PeristalticPumps_ModbusTCP 的一部分：指令。整个驱动的说明在 PeristalticPumps_ModbusTCP.cs 里。
using System;
using System.Collections.Generic;
using System.Collections.ObjectModel;
using System.ComponentModel.Composition;
using System.Diagnostics;
using System.Globalization;
using System.IO.Ports;
using System.Linq;
using System.Threading;
using System.Threading.Tasks;
using DevicePlugins.Devices;
using MaxChemical.Core;
using MaxChemical.Logging;

namespace PeristalticPumps_ModbusTCP
{
    public partial class PeristalticPumps_ModbusTCP
    {
        private void InitializeCommands()
        {
            //启动泵 - 写入40018设置为true
            Commands.Add(new DeviceCommand
            {
                Name = "启动泵",
                ImageLocation = "pack://siteoforigin:,,,/Resources/CommadIcon/open.png",
                HelpText = "启动柱塞泵（设置泵速为0）",
                InputParameters = new DeviceParameters(),
                OutputParameters = new DeviceParameters
                {
                    Variables = new ObservableCollection<ParameterBase>
                    {
                        new BooleanParameter("Success", false, "启动成功") { IsVisibleInVariableManager = true }
                    }
                },
                Action = WrapAction("启动泵", async delegate (DeviceParameters parameters)
                {
                    AddActiveState(
                    stateName: "PumpRunning",
                    activateCommand: "启动泵", //激活命令 - 如何启动这个状态
                    deactivateCommand: "停止泵",  // 停止命令 - 如何完全停止这个状态
                    pauseCommand: "停止泵",    // 蠕动泵暂停时直接关闭
                    resumeCommand: "启动泵"   // 恢复时重新开启
                );
                    // 1. 通知UI：开始加载
                    RaiseControlStateChanged("CommandState_启动泵", CommandExecutionState.Running);
                    ComId = Parameters.GetValue<string>("DeviceId");
                    bool success = false;
                   
                    try
                    {
                        if (DeviceConnectionConfig.CommunicationMode == CommunicationMode.ModbusTcp &&
                    ConnectionManager != null && !IsSimulationMode)
                        {
                            success = await ConnectionManager.WriteAsync(ComId, "P0101启动",true);
                            InfoLog($"启动蠕动泵（ModbusTCP地址400018设置为1）, 结果: {success}");
                        }
                        else if (IsSimulationMode)
                        {
                            await Task.Delay(3000);
                            lock (_stateLock)
                             {
                                _currentSpeed = 0;
                                _isRunning = false;
                            }
                            success = true;
                            InfoLog("模拟模式启动蠕动泵");
                        }
                        else
                        {
                            throw new InvalidOperationException("设备未配置为ModbusTCP模式且非模拟模式");
                        }
                        //  通知UI：泵已启动
                        RaiseControlStateChanged("IsRunning", true);

                        //  通知UI：命令执行成功
                        RaiseControlStateChanged("CommandState_启动泵", CommandExecutionState.Succeeded);
                        // *** 移除活跃状态 ***
                        //if (success)
                        //{
                        //
                        //    RemoveActiveState("PumpRunning");
                        //}
                    }
                    catch (Exception ex)
                    {
                        RaiseControlStateChanged("CommandState_启动泵", CommandExecutionState.Failed);
                        ErrorLog($"启动蠕动泵失败: {ex.Message}");
                        throw;
                    }

                    return new DeviceParameters
                    {
                        Variables = new ObservableCollection<ParameterBase>
                        {
                            new BooleanParameter("Success", success, "启动蠕动成功") { IsVisibleInVariableManager = true }
                        }
                    };
                })
            });
            // 1. 获取泵速 - 读取40001
            Commands.Add(new DeviceCommand
            {
                Name = "获取泵速",
                ImageLocation = "pack://siteoforigin:,,,/Resources/CommadIcon/speed.png",
                HelpText = "读取ModbusTCP地址40001获取泵速",
                InputParameters = new DeviceParameters(),
                OutputParameters = new DeviceParameters
                {
                    Variables = new ObservableCollection<ParameterBase>
                    {
                        new NumberParameter("PumpSpeed", 0, 5000, 0, "泵速", true, UnitPumpSpeed)
                    }
                },
                Action = WrapAction("获取泵速", async delegate (DeviceParameters parameters)
                {
                    ComId = Parameters.GetValue<string>("DeviceId");
                    double pumpSpeed = 0;

                    try
                    {
                        if (DeviceConnectionConfig.CommunicationMode == CommunicationMode.ModbusTcp && ConnectionManager != null && !IsSimulationMode)
                        {
                            pumpSpeed = await ConnectionManager.ReadAsync<double>(ComId, "P0101泵速");
                            InfoLog($"从ModbusTCP地址40001获取泵速: {pumpSpeed} RPM");
                        }
                        else if (IsSimulationMode)
                        {
                            lock (_stateLock)
                            {
                                pumpSpeed = _currentSpeed;
                            }
                            InfoLog($"模拟模式获取泵速: {pumpSpeed} RPM");
                        }
                        else
                        {
                            throw new InvalidOperationException("设备未配置为ModbusTCP模式且非模拟模式");
                        }
                    }
                    catch (Exception ex)
                    {
                        ErrorLog($"获取泵速失败: {ex.Message}");
                        throw;
                    }

                    return new DeviceParameters
                    {
                        Variables = new ObservableCollection<ParameterBase>
                        {
                            new NumberParameter("PumpSpeed", 0, 5000, Math.Round(pumpSpeed, 1), "泵速", true, UnitPumpSpeed)
                        }
                    };
                })
            });

            // 2. 设置泵速 - 写入40001
            Commands.Add(new DeviceCommand
            {
                Name = "设置泵速",
                ImageLocation = "pack://siteoforigin:,,,/Resources/CommadIcon/speed_set.png",
                HelpText = "写入ModbusTCP地址40001设置泵速",
                InputParameters = new DeviceParameters
                {
                    Variables = new ObservableCollection<ParameterBase>
                    {
                        new NumberParameter("TargetSpeed", 0, 200, 50, "目标泵速(RPM)")
                    }
                },
                OutputParameters = new DeviceParameters
                {
                    Variables = new ObservableCollection<ParameterBase>
                    {
                        new BooleanParameter("Success", false, "设置成功") { IsVisibleInVariableManager = true },
                        new NumberParameter("SetSpeed", 0, 5000, 0, "设置的泵速", true, UnitPumpSpeed)
                    }
                },
                Action = WrapAction("设置泵速", async delegate (DeviceParameters parameters)
                {
                    ComId = Parameters.GetValue<string>("DeviceId");
                    double targetSpeed = parameters.GetValue<double>("TargetSpeed");
                    bool success = false;
                   
                    // 1. 通知UI：开始加载
                    RaiseControlStateChanged("CommandState_设置泵速", CommandExecutionState.Running);
                    try
                    {
                        if (DeviceConnectionConfig.CommunicationMode == CommunicationMode.ModbusTcp && ConnectionManager != null&&!IsSimulationMode)
                        {
                            //1泵基准
                            success = await ConnectionManager.WriteAsync(ComId, "P0101泵基准模式",true);
                            InfoLog($"向ModbusTCP地址40001设置泵基准: {true}, 结果: {success}");
                            success = await ConnectionManager.WriteAsync(ComId, "P0101泵基准泵速", targetSpeed);
                            InfoLog($"向ModbusTCP地址40001设置泵速: {targetSpeed} RPM, 结果: {success}");
                        }
                        else if (IsSimulationMode)
                        {
                            await Task.Delay(3000);
                            lock (_stateLock)
                            {
                                _currentSpeed = targetSpeed;
                                _isRunning = targetSpeed > 0;
                                if (_isRunning && _startTime == default)
                                {
                                    _startTime = DateTime.Now;
                                }
                            }
                            success = true;
                            InfoLog($"模拟模式设置泵速: {targetSpeed} RPM");
                        }
                        else
                        {
                            throw new InvalidOperationException("设备未配置为ModbusTCP模式且非模拟模式");
                        }

                        // *** 状态跟踪 ***
                        if (success && targetSpeed > 0)
                        {
                            AddActiveState("PumpRunning", "设置泵速", "停止泵", stateData: targetSpeed);
                        }
                        else if (success && targetSpeed == 0)
                        {
                            RemoveActiveState("PumpRunning");
                        }
                        //  通知UI：泵速已更新
                        RaiseControlStateChanged("PumpSpeed", (int)targetSpeed);

                        //  通知UI：命令执行成功
                        RaiseControlStateChanged("CommandState_设置泵速", CommandExecutionState.Succeeded);
                    }
                    catch (Exception ex)
                    {
                        RaiseControlStateChanged("CommandState_设置泵速", CommandExecutionState.Error,
                    new Dictionary<string, object> { ["ErrorMessage"] = ex.Message });
                        ErrorLog($"设置泵速失败: {ex.Message}");
                        throw;
                    }

                    return new DeviceParameters
                    {
                        Variables = new ObservableCollection<ParameterBase>
                        {
                            new BooleanParameter("Success", success, "设置成功") { IsVisibleInVariableManager = true },
                            new NumberParameter("SetSpeed", 0, 5000, targetSpeed, "设置的泵速", true, UnitPumpSpeed)
                        }
                    };
                })
            });

            // 3. 停止泵 - 写入40018设置为false
            Commands.Add(new DeviceCommand
            {
                Name = "停止泵",
                ImageLocation = "pack://siteoforigin:,,,/Resources/CommadIcon/off.png",
                HelpText = "停止蠕动泵（设置泵速为0）",
                InputParameters = new DeviceParameters(),
                OutputParameters = new DeviceParameters
                {
                    Variables = new ObservableCollection<ParameterBase>
                    {
                        new BooleanParameter("Success", false, "停止成功") { IsVisibleInVariableManager = true }
                    }
                },
                Action = WrapAction("停止泵", async delegate (DeviceParameters parameters)
                {
                    RaiseControlStateChanged("CommandState_停止泵", CommandExecutionState.Running);
                    ComId = Parameters.GetValue<string>("DeviceId");
                    bool success = false;
                  
                    try
                    {
                        if (DeviceConnectionConfig.CommunicationMode == CommunicationMode.ModbusTcp && ConnectionManager != null&&!IsSimulationMode)
                        {
                            success = await ConnectionManager.WriteAsync(ComId, "P0101停止", false);
                            InfoLog($"停止蠕动泵（ModbusTCP地址400018设置为0）, 结果: {success}");
                        }
                        else if (IsSimulationMode)
                        {
                            await Task.Delay(3000);
                            lock (_stateLock)
                            {
                                _currentSpeed = 0;
                                _isRunning = false;
                            }
                            success = true;
                            InfoLog("模拟模式停止蠕动泵");
                        }
                        else
                        {
                            throw new InvalidOperationException("设备未配置为ModbusTCP模式且非模拟模式");
                        }

                        // *** 移除活跃状态 ***
                        if (success)
                        {
                            RemoveActiveState("PumpRunning");
                        }
                        //  通知UI：泵已停止
                        RaiseControlStateChanged("IsRunning", false);

                        //  通知UI：命令执行成功
                        RaiseControlStateChanged("CommandState_停止泵", CommandExecutionState.Succeeded);
                    }
                    catch (Exception ex)
                    { //  通知UI：命令执行异常
                        RaiseControlStateChanged("CommandState_停止泵", CommandExecutionState.Error,
                            new Dictionary<string, object> { ["ErrorMessage"] = ex.Message });
                        ErrorLog($"停止泵失败: {ex.Message}");
                        throw;
                    }

                    return new DeviceParameters
                    {
                        Variables = new ObservableCollection<ParameterBase>
                        {
                            new BooleanParameter("Success", success, "停止成功") { IsVisibleInVariableManager = true }
                        }
                    };
                })
            });

            // 4. 获取出口压力 - 读取40006
            Commands.Add(new DeviceCommand
            {
                Name = "获取出口压力",
                ImageLocation = "pack://siteoforigin:,,,/Resources/CommadIcon/pressure.png",
                HelpText = "读取ModbusTCP地址40006获取出口压力",
                InputParameters = new DeviceParameters(),
                OutputParameters = new DeviceParameters
                {
                    Variables = new ObservableCollection<ParameterBase>
                    {
                        new NumberParameter("Pressure", 0, 10, 0, "出口压力", true, UnitPressure)
                    }
                },
                Action = WrapAction("获取出口压力", async delegate (DeviceParameters parameters)
                {
                    ComId = Parameters.GetValue<string>("DeviceId");
                    double pressure = 0;

                    try
                    {
                        if (DeviceConnectionConfig.CommunicationMode == CommunicationMode.ModbusTcp && ConnectionManager != null)
                        {
                            pressure = await ConnectionManager.ReadAsync<double>(ComId, "P0101出口压力");
                            InfoLog($"从ModbusTCP地址40006获取出口压力: {pressure} MPa");
                        }
                        else if (IsSimulationMode)
                        {
                            pressure = 0.1 + new Random().NextDouble() * 0.5; // 模拟0.1-0.6MPa
                            InfoLog($"模拟模式获取出口压力: {pressure} MPa");
                        }
                        else
                        {
                            throw new InvalidOperationException("设备未配置为ModbusTCP模式且非模拟模式");
                        }
                    }
                    catch (Exception ex)
                    {
                        ErrorLog($"获取出口压力失败: {ex.Message}");
                        throw;
                    }

                    return new DeviceParameters
                    {
                        Variables = new ObservableCollection<ParameterBase>
                        {
                            new NumberParameter("Pressure", 0, 10, Math.Round(pressure, 3), "出口压力", true, UnitPressure)
                        }
                    };
                })
            });

            // 5. 获取出口温度 - 读取40008
            Commands.Add(new DeviceCommand
            {
                Name = "获取出口温度",
                ImageLocation = "pack://siteoforigin:,,,/Resources/CommadIcon/temperature.png",
                HelpText = "读取ModbusTCP地址40008获取出口温度",
                InputParameters = new DeviceParameters(),
                OutputParameters = new DeviceParameters
                {
                    Variables = new ObservableCollection<ParameterBase>
                    {
                        new NumberParameter("Temperature", -50, 200, 0, "出口温度", true, UnitTemperature)
                    }
                },
                Action = WrapAction("获取出口温度", async delegate (DeviceParameters parameters)
                {
                    ComId = Parameters.GetValue<string>("DeviceId");
                    double temperature = 0;

                    try
                    {
                        if (DeviceConnectionConfig.CommunicationMode == CommunicationMode.ModbusTcp && ConnectionManager != null)
                        {
                            temperature = await ConnectionManager.ReadAsync<double>(ComId, "P0101出口温度");
                            InfoLog($"从ModbusTCP地址40008获取出口温度: {temperature} ℃");
                        }
                        else if (IsSimulationMode)
                        {
                            temperature = 20 + new Random().NextDouble() * 60; // 模拟20-80℃
                            InfoLog($"模拟模式获取出口温度: {temperature} ℃");
                        }
                        else
                        {
                            throw new InvalidOperationException("设备未配置为ModbusTCP模式且非模拟模式");
                        }
                    }
                    catch (Exception ex)
                    {
                        ErrorLog($"获取出口温度失败: {ex.Message}");
                        throw;
                    }

                    return new DeviceParameters
                    {
                        Variables = new ObservableCollection<ParameterBase>
                        {
                            new NumberParameter("Temperature", -50, 200, Math.Round(temperature, 1), "出口温度", true, UnitTemperature)
                        }
                    };
                })
            });

            // 6. 获取出口流量 - 读取40010
            Commands.Add(new DeviceCommand
            {
                Name = "获取出口流量",
                ImageLocation = "pack://siteoforigin:,,,/Resources/CommadIcon/flowrate.png",
                HelpText = "读取ModbusTCP地址40010获取出口流量",
                InputParameters = new DeviceParameters(),
                OutputParameters = new DeviceParameters
                {
                    Variables = new ObservableCollection<ParameterBase>
                    {
                        new NumberParameter("FlowRate", 0, 1000, 0, "出口流量", true, UnitFlow)
                    }
                },
                Action = WrapAction("获取出口流量", async delegate (DeviceParameters parameters)
                {
                    ComId = Parameters.GetValue<string>("DeviceId");
                    double flowRate = 0;

                    try
                    {
                        if (DeviceConnectionConfig.CommunicationMode == CommunicationMode.ModbusTcp && ConnectionManager != null)
                        {
                            flowRate = await ConnectionManager.ReadAsync<double>(ComId, "P0101出口流量");
                            InfoLog($"从ModbusTCP地址40010获取出口流量: {flowRate} mL/min");
                        }
                        else if (IsSimulationMode)
                        {
                            lock (_stateLock)
                            {
                                flowRate = _currentSpeed * 0.085; // 简单的转速-流量转换
                            }
                            InfoLog($"模拟模式获取出口流量: {flowRate} mL/min");
                        }
                        else
                        {
                            throw new InvalidOperationException("设备未配置为ModbusTCP模式且非模拟模式");
                        }
                    }
                    catch (Exception ex)
                    {
                        ErrorLog($"获取出口流量失败: {ex.Message}");
                        throw;
                    }

                    return new DeviceParameters
                    {
                        Variables = new ObservableCollection<ParameterBase>
                        {
                            new NumberParameter("FlowRate", 0, 1000, Math.Round(flowRate, 2), "出口流量", true, UnitFlow)
                        }
                    };
                })
            });

            //// 7. 获取压力报警状态 - 读取40003
            //Commands.Add(new DeviceCommand
            //{
            //    Name = "获取压力报警",
            //    ImageLocation = "pack://siteoforigin:,,,/Resources/CommadIcon/alarm.png",
            //    HelpText = "读取ModbusTCP地址40003获取出口泄压压力上限报警状态",
            //    InputParameters = new DeviceParameters(),
            //    OutputParameters = new DeviceParameters
            //    {
            //        Variables = new ObservableCollection<ParameterBase>
            //        {
            //            new BooleanParameter("AlarmStatus", false, "压力报警状态") { IsVisibleInVariableManager = true }
            //        }
            //    },
            //    Action = WrapAction("获取压力报警", async delegate (DeviceParameters parameters)
            //    {
            //        bool alarmStatus = false;

            //        try
            //        {
            //            if (DeviceConnectionConfig.CommunicationMode == CommunicationMode.ModbusTcp && ConnectionManager != null)
            //            {
            //                alarmStatus = await ConnectionManager.ReadAsync<bool>(ComId, "P0101出口泄压压力_上限报警");
            //                InfoLog($"从ModbusTCP地址40003获取压力报警状态: {alarmStatus}");
            //            }
            //            else if (IsSimulationMode)
            //            {
            //                alarmStatus = new Random().NextDouble() < 0.1; // 10%概率报警
            //                InfoLog($"模拟模式获取压力报警状态: {alarmStatus}");
            //            }
            //            else
            //            {
            //                throw new InvalidOperationException("设备未配置为ModbusTCP模式且非模拟模式");
            //            }
            //        }
            //        catch (Exception ex)
            //        {
            //            ErrorLog($"获取压力报警状态失败: {ex.Message}");
            //            throw;
            //        }

            //        return new DeviceParameters
            //        {
            //            Variables = new ObservableCollection<ParameterBase>
            //            {
            //                new BooleanParameter("AlarmStatus", alarmStatus, "压力报警状态") { IsVisibleInVariableManager = true }
            //            }
            //        };
            //    })
            //});

            //// 8. 获取温度报警状态 - 读取40005
            //Commands.Add(new DeviceCommand
            //{
            //    Name = "获取温度报警",
            //    ImageLocation = "pack://siteoforigin:,,,/Resources/CommadIcon/alarm.png",
            //    HelpText = "读取ModbusTCP地址40005获取出口温度上限报警状态",
            //    InputParameters = new DeviceParameters(),
            //    OutputParameters = new DeviceParameters
            //    {
            //        Variables = new ObservableCollection<ParameterBase>
            //        {
            //            new BooleanParameter("AlarmStatus", false, "温度报警状态") { IsVisibleInVariableManager = true }
            //        }
            //    },
            //    Action = WrapAction("获取温度报警", async delegate (DeviceParameters parameters)
            //    {
            //        bool alarmStatus = false;

            //        try
            //        {
            //            if (DeviceConnectionConfig.CommunicationMode == CommunicationMode.ModbusTcp && ConnectionManager != null)
            //            {
            //                alarmStatus = await ConnectionManager.ReadAsync<bool>(ComId, "P0101出口温度上限报警");
            //                InfoLog($"从ModbusTCP地址40005获取温度报警状态: {alarmStatus}");
            //            }
            //            else if (IsSimulationMode)
            //            {
            //                alarmStatus = new Random().NextDouble() < 0.05; // 5%概率报警
            //                InfoLog($"模拟模式获取温度报警状态: {alarmStatus}");
            //            }
            //            else
            //            {
            //                throw new InvalidOperationException("设备未配置为ModbusTCP模式且非模拟模式");
            //            }
            //        }
            //        catch (Exception ex)
            //        {
            //            ErrorLog($"获取温度报警状态失败: {ex.Message}");
            //            throw;
            //        }

            //        return new DeviceParameters
            //        {
            //            Variables = new ObservableCollection<ParameterBase>
            //            {
            //                new BooleanParameter("AlarmStatus", alarmStatus, "温度报警状态") { IsVisibleInVariableManager = true }
            //            }
            //        };
            //    })
            //});
        }
    }
}
