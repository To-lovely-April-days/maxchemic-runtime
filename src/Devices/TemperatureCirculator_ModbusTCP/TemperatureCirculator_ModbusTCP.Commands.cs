// TemperatureCirculator_ModbusTCP 的一部分：指令。整个驱动的说明在 TemperatureCirculator_ModbusTCP.cs 里。
using System;
using System.Collections.Generic;
using System.Collections.ObjectModel;
using System.ComponentModel.Composition;
using System.Diagnostics;
using System.Linq;
using System.Threading;
using System.Threading.Tasks;
using DevicePlugins.Devices;
using MaxChemical.Core;
using MaxChemical.Logging;

namespace TemperatureCirculator_ModbusTCP
{
    public partial class TemperatureCirculator_ModbusTCP
    {
        private void InitializeCommands()
        {
            // 1. 设置温度
            Commands.Add(new DeviceCommand
            {
                Name = "设置温度",
                ImageLocation = "pack://siteoforigin:,,,/Resources/CommadIcon/temperature_set.png",
                HelpText = "设置循环器目标温度",
                InputParameters = new DeviceParameters
                {
                    Variables = new ObservableCollection<ParameterBase>
                    {
                        new NumberParameter("TargetTemperature", -80, 200, 25, "目标温度(℃)")
                    }
                },
                OutputParameters = new DeviceParameters
                {
                    Variables = new ObservableCollection<ParameterBase>
                    {
                        new BooleanParameter("Success", false, "设置成功") { IsVisibleInVariableManager = true },
                        new NumberParameter("SetTemperature", -80, 200, 0, "设置的温度", true, UnitTemperature)
                    }
                },
                AsyncAction = WrapAction("设置温度", async delegate (DeviceParameters parameters)
                {
                    ComId = Parameters.GetValue<string>("DeviceId");
                    double targetTemp = parameters.GetValue<double>("TargetTemperature");
                    bool success = false;

                    RaiseControlStateChanged("CommandState_设置温度", CommandExecutionState.Running);

                    try
                    {
                        if (DeviceConnectionConfig.CommunicationMode == CommunicationMode.ModbusTcp &&
                            ConnectionManager != null && !IsSimulationMode)
                        {
                            var deviceId = Parameters.GetValue<string>("DeviceId");
                            string command = deviceId == "TC0101" ? "YY_SV_Set_1" : "YY_SV_Set_2";
                            success = await ConnectionManager.WriteAsync(ComId, command, targetTemp);
                            InfoLog($"设置目标温度: {targetTemp}℃, 结果: {success}");
                        }
                        else if (IsSimulationMode)
                        {
                            await Task.Delay(1000);
                            lock (_stateLock) { _setTemperature = targetTemp; }
                            success = true;
                            InfoLog($"模拟模式设置温度: {targetTemp}℃");
                        }
                        else
                        {
                            throw new InvalidOperationException("设备未配置为ModbusTCP模式且非模拟模式");
                        }

                        RaiseControlStateChanged("SetTemperature", targetTemp);
                        RaiseControlStateChanged("CommandState_设置温度", CommandExecutionState.Succeeded);
                    }
                    catch (Exception ex)
                    {
                        RaiseControlStateChanged("CommandState_设置温度", CommandExecutionState.Error,
                            new Dictionary<string, object> { ["ErrorMessage"] = ex.Message });
                        ErrorLog($"设置温度失败: {ex.Message}");
                        throw;
                    }

                    return new DeviceParameters
                    {
                        Variables = new ObservableCollection<ParameterBase>
                        {
                            new BooleanParameter("Success", success, "设置成功") { IsVisibleInVariableManager = true },
                            new NumberParameter("SetTemperature", -80, 200, targetTemp, "设置的温度", true, UnitTemperature)
                        }
                    };
                })
            });

            // 2. 获取实际温度
            Commands.Add(new DeviceCommand
            {
                Name = "获取实际温度",
                ImageLocation = "pack://siteoforigin:,,,/Resources/CommadIcon/temperature.png",
                HelpText = "读取循环器当前实际温度",
                InputParameters = new DeviceParameters(),
                OutputParameters = new DeviceParameters
                {
                    Variables = new ObservableCollection<ParameterBase>
                    {
                        new NumberParameter("ActualTemperature", -80, 200, 0, "实际温度", true, UnitTemperature)
                    }
                },
                AsyncAction = WrapAction("获取实际温度", async delegate (DeviceParameters parameters)
                {
                    ComId = Parameters.GetValue<string>("DeviceId");
                    double actualTemp = 0;

                    try
                    {
                        if (DeviceConnectionConfig.CommunicationMode == CommunicationMode.ModbusTcp &&
                            ConnectionManager != null && !IsSimulationMode)
                        {
                            var deviceId = Parameters.GetValue<string>("DeviceId");
                            string command = deviceId == "TC0101" ? "YY_PV_Real_2" : "YY_PV_Real_4";
                            actualTemp = await ConnectionManager.ReadAsync<double>(ComId, command);
                            InfoLog($"获取实际温度: {actualTemp}℃");
                        }
                        else if (IsSimulationMode)
                        {
                            lock (_stateLock) { actualTemp = _actualTemperature; }
                            InfoLog($"模拟模式获取实际温度: {actualTemp}℃");
                        }
                        else
                        {
                            throw new InvalidOperationException("设备未配置为ModbusTCP模式且非模拟模式");
                        }
                    }
                    catch (Exception ex)
                    {
                        ErrorLog($"获取实际温度失败: {ex.Message}");
                        throw;
                    }

                    return new DeviceParameters
                    {
                        Variables = new ObservableCollection<ParameterBase>
                        {
                            new NumberParameter("ActualTemperature", -80, 200,
                                Math.Round(actualTemp, 1), "实际温度", true, UnitTemperature)
                        }
                    };
                })
            });

            // 3. 启动循环
            Commands.Add(new DeviceCommand
            {
                Name = "启动循环",
                ImageLocation = "pack://siteoforigin:,,,/Resources/CommadIcon/cycle_on.png",
                HelpText = "启动循环器循环功能",
                InputParameters = new DeviceParameters(),
                OutputParameters = new DeviceParameters
                {
                    Variables = new ObservableCollection<ParameterBase>
                    {
                        new BooleanParameter("Success", false, "启动成功") { IsVisibleInVariableManager = true }
                    }
                },
                AsyncAction = WrapAction("启动循环", async delegate (DeviceParameters parameters)
                {
                    AddActiveState("CirculatorRunning", "启动循环", "停止循环");
                    RaiseControlStateChanged("CommandState_启动循环", CommandExecutionState.Running);
                    ComId = Parameters.GetValue<string>("DeviceId");
                    bool success = false;

                    try
                    {
                        if (DeviceConnectionConfig.CommunicationMode == CommunicationMode.ModbusTcp &&
                            ConnectionManager != null && !IsSimulationMode)
                        {
                            var deviceId = Parameters.GetValue<string>("DeviceId");
                            string command = deviceId == "TC0101" ? "YY_Cycle_1" : "YY_Cycle_2";
                            success = await ConnectionManager.WriteAsync(ComId, command, true);
                            InfoLog($"启动循环, 结果: {success}");
                        }
                        else if (IsSimulationMode)
                        {
                            await Task.Delay(1000);
                            lock (_stateLock) { _isCycleRunning = true; }
                            success = true;
                            InfoLog("模拟模式启动循环");
                        }
                        else
                        {
                            throw new InvalidOperationException("设备未配置为ModbusTCP模式且非模拟模式");
                        }

                        RaiseControlStateChanged("IsCycleRunning", true);
                        RaiseControlStateChanged("CommandState_启动循环", CommandExecutionState.Succeeded);
                    }
                    catch (Exception ex)
                    {
                        RaiseControlStateChanged("CommandState_启动循环", CommandExecutionState.Failed);
                        ErrorLog($"启动循环失败: {ex.Message}");
                        throw;
                    }

                    return new DeviceParameters
                    {
                        Variables = new ObservableCollection<ParameterBase>
                        {
                            new BooleanParameter("Success", success, "启动成功") { IsVisibleInVariableManager = true }
                        }
                    };
                })
            });

            // 4. 停止循环
            Commands.Add(new DeviceCommand
            {
                Name = "停止循环",
                ImageLocation = "pack://siteoforigin:,,,/Resources/CommadIcon/cycle_off.png",
                HelpText = "停止循环器循环功能",
                InputParameters = new DeviceParameters(),
                OutputParameters = new DeviceParameters
                {
                    Variables = new ObservableCollection<ParameterBase>
                    {
                        new BooleanParameter("Success", false, "停止成功") { IsVisibleInVariableManager = true }
                    }
                },
                AsyncAction = WrapAction("停止循环", async delegate (DeviceParameters parameters)
                {
                    RaiseControlStateChanged("CommandState_停止循环", CommandExecutionState.Running);
                    ComId = Parameters.GetValue<string>("DeviceId");
                    bool success = false;

                    try
                    {
                        if (DeviceConnectionConfig.CommunicationMode == CommunicationMode.ModbusTcp &&
                            ConnectionManager != null && !IsSimulationMode)
                        {
                            var deviceId = Parameters.GetValue<string>("DeviceId");
                            string command = deviceId == "TC0101" ? "YY_Cycle_1" : "YY_Cycle_2";
                            success = await ConnectionManager.WriteAsync(ComId, command, false);
                            InfoLog($"停止循环, 结果: {success}");
                        }
                        else if (IsSimulationMode)
                        {
                            await Task.Delay(1000);
                            lock (_stateLock) { _isCycleRunning = false; }
                            success = true;
                            InfoLog("模拟模式停止循环");
                        }
                        else
                        {
                            throw new InvalidOperationException("设备未配置为ModbusTCP模式且非模拟模式");
                        }

                        if (success) RemoveActiveState("CirculatorRunning");

                        RaiseControlStateChanged("IsCycleRunning", false);
                        RaiseControlStateChanged("CommandState_停止循环", CommandExecutionState.Succeeded);
                    }
                    catch (Exception ex)
                    {
                        RaiseControlStateChanged("CommandState_停止循环", CommandExecutionState.Error,
                            new Dictionary<string, object> { ["ErrorMessage"] = ex.Message });
                        ErrorLog($"停止循环失败: {ex.Message}");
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

            // 5. 启动加热
            Commands.Add(new DeviceCommand
            {
                Name = "启动加热",
                ImageLocation = "pack://siteoforigin:,,,/Resources/CommadIcon/heat_on.png",
                HelpText = "启动循环器加热功能",
                InputParameters = new DeviceParameters(),
                OutputParameters = new DeviceParameters
                {
                    Variables = new ObservableCollection<ParameterBase>
                    {
                        new BooleanParameter("Success", false, "启动成功") { IsVisibleInVariableManager = true }
                    }
                },
                AsyncAction = WrapAction("启动加热", async delegate (DeviceParameters parameters)
                {
                    AddActiveState("HeatingRunning", "启动加热", "停止加热");
                    RaiseControlStateChanged("CommandState_启动加热", CommandExecutionState.Running);
                    ComId = Parameters.GetValue<string>("DeviceId");
                    bool success = false;

                    try
                    {
                        if (DeviceConnectionConfig.CommunicationMode == CommunicationMode.ModbusTcp &&
                            ConnectionManager != null && !IsSimulationMode)
                        {
                            var deviceId = Parameters.GetValue<string>("DeviceId");
                            string command = deviceId == "TC0101" ? "YY_Heat_1" : "YY_Heat_2";
                            success = await ConnectionManager.WriteAsync(ComId, command, true);
                            InfoLog($"启动加热, 结果: {success}");
                        }
                        else if (IsSimulationMode)
                        {
                            await Task.Delay(1000);
                            lock (_stateLock) { _isHeatingRunning = true; }
                            success = true;
                            InfoLog("模拟模式启动加热");
                        }
                        else
                        {
                            throw new InvalidOperationException("设备未配置为ModbusTCP模式且非模拟模式");
                        }

                        RaiseControlStateChanged("IsHeatingRunning", true);
                        RaiseControlStateChanged("CommandState_启动加热", CommandExecutionState.Succeeded);
                    }
                    catch (Exception ex)
                    {
                        RaiseControlStateChanged("CommandState_启动加热", CommandExecutionState.Error,
                            new Dictionary<string, object> { ["ErrorMessage"] = ex.Message });
                        ErrorLog($"启动加热失败: {ex.Message}");
                        throw;
                    }

                    return new DeviceParameters
                    {
                        Variables = new ObservableCollection<ParameterBase>
                        {
                            new BooleanParameter("Success", success, "启动成功") { IsVisibleInVariableManager = true }
                        }
                    };
                })
            });

            // 6. 停止加热
            Commands.Add(new DeviceCommand
            {
                Name = "停止加热",
                ImageLocation = "pack://siteoforigin:,,,/Resources/CommadIcon/heat_off.png",
                HelpText = "停止循环器加热功能",
                InputParameters = new DeviceParameters(),
                OutputParameters = new DeviceParameters
                {
                    Variables = new ObservableCollection<ParameterBase>
                    {
                        new BooleanParameter("Success", false, "停止成功") { IsVisibleInVariableManager = true }
                    }
                },
                AsyncAction = WrapAction("停止加热", async delegate (DeviceParameters parameters)
                {
                    RaiseControlStateChanged("CommandState_停止加热", CommandExecutionState.Running);
                    ComId = Parameters.GetValue<string>("DeviceId");
                    bool success = false;

                    try
                    {
                        if (DeviceConnectionConfig.CommunicationMode == CommunicationMode.ModbusTcp &&
                            ConnectionManager != null && !IsSimulationMode)
                        {
                            var deviceId = Parameters.GetValue<string>("DeviceId");
                            string command = deviceId == "TC0101" ? "YY_Heat_1" : "YY_Heat_2";
                            success = await ConnectionManager.WriteAsync(ComId, command, false);
                            InfoLog($"停止加热, 结果: {success}");
                        }
                        else if (IsSimulationMode)
                        {
                            await Task.Delay(1000);
                            lock (_stateLock) { _isHeatingRunning = false; }
                            success = true;
                            InfoLog("模拟模式停止加热");
                        }
                        else
                        {
                            throw new InvalidOperationException("设备未配置为ModbusTCP模式且非模拟模式");
                        }

                        if (success) RemoveActiveState("HeatingRunning");

                        RaiseControlStateChanged("IsHeatingRunning", false);
                        RaiseControlStateChanged("CommandState_停止加热", CommandExecutionState.Succeeded);
                    }
                    catch (Exception ex)
                    {
                        RaiseControlStateChanged("CommandState_停止加热", CommandExecutionState.Error,
                            new Dictionary<string, object> { ["ErrorMessage"] = ex.Message });
                        ErrorLog($"停止加热失败: {ex.Message}");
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

            // 7. 启动制冷
            Commands.Add(new DeviceCommand
            {
                Name = "启动制冷",
                ImageLocation = "pack://siteoforigin:,,,/Resources/CommadIcon/cool_on.png",
                HelpText = "启动循环器制冷功能",
                InputParameters = new DeviceParameters(),
                OutputParameters = new DeviceParameters
                {
                    Variables = new ObservableCollection<ParameterBase>
                    {
                        new BooleanParameter("Success", false, "启动成功") { IsVisibleInVariableManager = true }
                    }
                },
                AsyncAction = WrapAction("启动制冷", async delegate (DeviceParameters parameters)
                {
                    AddActiveState("CoolingRunning", "启动制冷", "停止制冷");
                    RaiseControlStateChanged("CommandState_启动制冷", CommandExecutionState.Running);
                    ComId = Parameters.GetValue<string>("DeviceId");
                    bool success = false;

                    try
                    {
                        if (DeviceConnectionConfig.CommunicationMode == CommunicationMode.ModbusTcp &&
                            ConnectionManager != null && !IsSimulationMode)
                        {
                            var deviceId = Parameters.GetValue<string>("DeviceId");
                            string command = deviceId == "TC0101" ? "YY_Cool_1" : "YY_Cool_2";
                            success = await ConnectionManager.WriteAsync(ComId, command, true);
                            InfoLog($"启动制冷, 结果: {success}");
                        }
                        else if (IsSimulationMode)
                        {
                            await Task.Delay(1000);
                            lock (_stateLock) { _isCoolingRunning = true; }
                            success = true;
                            InfoLog("模拟模式启动制冷");
                        }
                        else
                        {
                            throw new InvalidOperationException("设备未配置为ModbusTCP模式且非模拟模式");
                        }

                        RaiseControlStateChanged("IsCoolingRunning", true);
                        RaiseControlStateChanged("CommandState_启动制冷", CommandExecutionState.Succeeded);
                    }
                    catch (Exception ex)
                    {
                        RaiseControlStateChanged("CommandState_启动制冷", CommandExecutionState.Error,
                            new Dictionary<string, object> { ["ErrorMessage"] = ex.Message });
                        ErrorLog($"启动制冷失败: {ex.Message}");
                        throw;
                    }

                    return new DeviceParameters
                    {
                        Variables = new ObservableCollection<ParameterBase>
                        {
                            new BooleanParameter("Success", success, "启动成功") { IsVisibleInVariableManager = true }
                        }
                    };
                })
            });

            // 8. 停止制冷
            Commands.Add(new DeviceCommand
            {
                Name = "停止制冷",
                ImageLocation = "pack://siteoforigin:,,,/Resources/CommadIcon/cool_off.png",
                HelpText = "停止循环器制冷功能",
                InputParameters = new DeviceParameters(),
                OutputParameters = new DeviceParameters
                {
                    Variables = new ObservableCollection<ParameterBase>
                    {
                        new BooleanParameter("Success", false, "停止成功") { IsVisibleInVariableManager = true }
                    }
                },
                AsyncAction = WrapAction("停止制冷", async delegate (DeviceParameters parameters)
                {
                    RaiseControlStateChanged("CommandState_停止制冷", CommandExecutionState.Running);
                    ComId = Parameters.GetValue<string>("DeviceId");
                    bool success = false;

                    try
                    {
                        if (DeviceConnectionConfig.CommunicationMode == CommunicationMode.ModbusTcp &&
                            ConnectionManager != null && !IsSimulationMode)
                        {
                            var deviceId = Parameters.GetValue<string>("DeviceId");
                            string command = deviceId == "TC0101" ? "YY_Cool_1" : "YY_Cool_2";
                            success = await ConnectionManager.WriteAsync(ComId, command, false);
                            InfoLog($"停止制冷, 结果: {success}");
                        }
                        else if (IsSimulationMode)
                        {
                            await Task.Delay(1000);
                            lock (_stateLock) { _isCoolingRunning = false; }
                            success = true;
                            InfoLog("模拟模式停止制冷");
                        }
                        else
                        {
                            throw new InvalidOperationException("设备未配置为ModbusTCP模式且非模拟模式");
                        }

                        if (success) RemoveActiveState("CoolingRunning");

                        RaiseControlStateChanged("IsCoolingRunning", false);
                        RaiseControlStateChanged("CommandState_停止制冷", CommandExecutionState.Succeeded);
                    }
                    catch (Exception ex)
                    {
                        RaiseControlStateChanged("CommandState_停止制冷", CommandExecutionState.Error,
                            new Dictionary<string, object> { ["ErrorMessage"] = ex.Message });
                        ErrorLog($"停止制冷失败: {ex.Message}");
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
        }
    }
}
