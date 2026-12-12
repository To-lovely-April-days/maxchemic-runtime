// TemperatureCirculator_ModbusTCP 的一部分：界面联动。整个驱动的说明在 TemperatureCirculator_ModbusTCP.cs 里。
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
        // ── IDeviceUIInteraction Implementation ──

        public async Task<CommandExecutionResult> ExecuteUICommandAsync(
            string commandName,
            Dictionary<string, object> parameters = null)
        {
            try
            {
                InfoLog($"收到UI命令: {commandName}");

                switch (commandName)
                {
                    case "启动循环":
                        return await StartCycleAsync();

                    case "停止循环":
                        return await StopCycleAsync();

                    case "启动加热":
                        return await StartHeatingAsync();

                    case "停止加热":
                        return await StopHeatingAsync();

                    case "启动制冷":
                        return await StartCoolingAsync();

                    case "停止制冷":
                        return await StopCoolingAsync();

                    case "设置温度":
                        if (parameters == null || !parameters.ContainsKey("TargetTemperature"))
                        {
                            return new CommandExecutionResult
                            {
                                Success = false,
                                Message = "缺少目标温度参数"
                            };
                        }

                        var targetTemp = Convert.ToDouble(parameters["TargetTemperature"]);
                        InfoLog($"从UI接收到目标温度: {targetTemp}");

                        return await SetTemperatureAsync(targetTemp);

                    default:
                        return new CommandExecutionResult
                        {
                            Success = false,
                            Message = $"未识别的命令: {commandName}"
                        };
                }
            }
            catch (Exception ex)
            {
                ErrorLog($"执行UI命令失败: {commandName}", ex);
                return new CommandExecutionResult
                {
                    Success = false,
                    Message = ex.Message,
                    Exception = ex
                };
            }
        }

        public override DeviceState GetCurrentState()
        {
            return new DeviceState
            {
                States = new Dictionary<string, object>
                {
                    ["IsCycleRunning"] = _isCycleRunning,
                    ["IsHeatingRunning"] = _isHeatingRunning,
                    ["IsCoolingRunning"] = _isCoolingRunning,
                    ["SetTemperature"] = _setTemperature,
                    ["ActualTemperature"] = _actualTemperature,
                    ["ComId"] = this.ComId
                }
            };
        }

        // ── UI命令内部实现 ──

        private async Task<CommandExecutionResult> StartCycleAsync()
        {
            try
            {
                RaiseControlStateChanged("CommandState_启动循环", CommandExecutionState.Running);
                ComId = Parameters.GetValue<string>("DeviceId");
                bool success = false;

                if (DeviceConnectionConfig.CommunicationMode == CommunicationMode.ModbusTcp &&
                    ConnectionManager != null && !IsSimulationMode)
                {
                    var deviceId = Parameters.GetValue<string>("DeviceId");
                    string command = deviceId == "TC0101" ? "YY_Cycle_1" : "YY_Cycle_2";
                    success = await ConnectionManager.WriteAsync(ComId, command, true);
                }
                else if (IsSimulationMode)
                {
                    await Task.Delay(1000);
                    lock (_stateLock) { _isCycleRunning = true; }
                    success = true;
                }

                if (success)
                {
                    lock (_stateLock) { _isCycleRunning = true; }
                    RaiseControlStateChanged("IsCycleRunning", true);
                    RaiseControlStateChanged("CommandState_启动循环", CommandExecutionState.Succeeded);
                    AddActiveState("CirculatorRunning", "启动循环", "停止循环");
                }
                else
                {
                    RaiseControlStateChanged("CommandState_启动循环", CommandExecutionState.Failed);
                }

                return new CommandExecutionResult
                {
                    Success = success,
                    Message = success ? "循环启动成功" : "循环启动失败",
                    OutputData = new Dictionary<string, object>
                    {
                        ["IsCycleRunning"] = success,
                        ["Timestamp"] = DateTime.Now
                    }
                };
            }
            catch (Exception ex)
            {
                RaiseControlStateChanged("CommandState_启动循环", CommandExecutionState.Error,
                    new Dictionary<string, object> { ["ErrorMessage"] = ex.Message });
                ErrorLog($"启动循环失败: {ex.Message}");
                return new CommandExecutionResult { Success = false, Message = ex.Message, Exception = ex };
            }
        }

        private async Task<CommandExecutionResult> StopCycleAsync()
        {
            try
            {
                RaiseControlStateChanged("CommandState_停止循环", CommandExecutionState.Running);
                ComId = Parameters.GetValue<string>("DeviceId");
                bool success = false;

                if (DeviceConnectionConfig.CommunicationMode == CommunicationMode.ModbusTcp &&
                    ConnectionManager != null && !IsSimulationMode)
                {
                    var deviceId = Parameters.GetValue<string>("DeviceId");
                    string command = deviceId == "TC0101" ? "YY_Cycle_1" : "YY_Cycle_2";
                    success = await ConnectionManager.WriteAsync(ComId, command, false);
                }
                else if (IsSimulationMode)
                {
                    await Task.Delay(1000);
                    lock (_stateLock) { _isCycleRunning = false; }
                    success = true;
                }

                if (success) RemoveActiveState("CirculatorRunning");

                RaiseControlStateChanged("IsCycleRunning", false);
                RaiseControlStateChanged("CommandState_停止循环", CommandExecutionState.Succeeded);

                return new CommandExecutionResult
                {
                    Success = success,
                    Message = success ? "循环停止成功" : "循环停止失败",
                    OutputData = new Dictionary<string, object>
                    {
                        ["IsCycleRunning"] = false,
                        ["Timestamp"] = DateTime.Now
                    }
                };
            }
            catch (Exception ex)
            {
                RaiseControlStateChanged("CommandState_停止循环", CommandExecutionState.Error,
                    new Dictionary<string, object> { ["ErrorMessage"] = ex.Message });
                ErrorLog($"停止循环失败: {ex.Message}");
                return new CommandExecutionResult { Success = false, Message = ex.Message, Exception = ex };
            }
        }

        private async Task<CommandExecutionResult> StartHeatingAsync()
        {
            try
            {
                RaiseControlStateChanged("CommandState_启动加热", CommandExecutionState.Running);
                ComId = Parameters.GetValue<string>("DeviceId");
                bool success = false;

                if (DeviceConnectionConfig.CommunicationMode == CommunicationMode.ModbusTcp &&
                    ConnectionManager != null && !IsSimulationMode)
                {
                    var deviceId = Parameters.GetValue<string>("DeviceId");
                    string command = deviceId == "TC0101" ? "YY_Heat_1" : "YY_Heat_2";
                    success = await ConnectionManager.WriteAsync(ComId, command, true);
                }
                else if (IsSimulationMode)
                {
                    await Task.Delay(1000);
                    lock (_stateLock) { _isHeatingRunning = true; }
                    success = true;
                }

                if (success)
                {
                    lock (_stateLock) { _isHeatingRunning = true; }
                    RaiseControlStateChanged("IsHeatingRunning", true);
                    RaiseControlStateChanged("CommandState_启动加热", CommandExecutionState.Succeeded);
                    AddActiveState("HeatingRunning", "启动加热", "停止加热");
                }
                else
                {
                    RaiseControlStateChanged("CommandState_启动加热", CommandExecutionState.Failed);
                }

                return new CommandExecutionResult
                {
                    Success = success,
                    Message = success ? "加热启动成功" : "加热启动失败",
                    OutputData = new Dictionary<string, object>
                    {
                        ["IsHeatingRunning"] = success,
                        ["Timestamp"] = DateTime.Now
                    }
                };
            }
            catch (Exception ex)
            {
                RaiseControlStateChanged("CommandState_启动加热", CommandExecutionState.Error,
                    new Dictionary<string, object> { ["ErrorMessage"] = ex.Message });
                ErrorLog($"启动加热失败: {ex.Message}");
                return new CommandExecutionResult { Success = false, Message = ex.Message, Exception = ex };
            }
        }

        private async Task<CommandExecutionResult> StopHeatingAsync()
        {
            try
            {
                RaiseControlStateChanged("CommandState_停止加热", CommandExecutionState.Running);
                ComId = Parameters.GetValue<string>("DeviceId");
                bool success = false;

                if (DeviceConnectionConfig.CommunicationMode == CommunicationMode.ModbusTcp &&
                    ConnectionManager != null && !IsSimulationMode)
                {
                    var deviceId = Parameters.GetValue<string>("DeviceId");
                    string command = deviceId == "TC0101" ? "YY_Heat_1" : "YY_Heat_2";
                    success = await ConnectionManager.WriteAsync(ComId, command, false);
                }
                else if (IsSimulationMode)
                {
                    await Task.Delay(1000);
                    lock (_stateLock) { _isHeatingRunning = false; }
                    success = true;
                }

                if (success) RemoveActiveState("HeatingRunning");

                RaiseControlStateChanged("IsHeatingRunning", false);
                RaiseControlStateChanged("CommandState_停止加热", CommandExecutionState.Succeeded);

                return new CommandExecutionResult
                {
                    Success = success,
                    Message = success ? "加热停止成功" : "加热停止失败",
                    OutputData = new Dictionary<string, object>
                    {
                        ["IsHeatingRunning"] = false,
                        ["Timestamp"] = DateTime.Now
                    }
                };
            }
            catch (Exception ex)
            {
                RaiseControlStateChanged("CommandState_停止加热", CommandExecutionState.Error,
                    new Dictionary<string, object> { ["ErrorMessage"] = ex.Message });
                ErrorLog($"停止加热失败: {ex.Message}");
                return new CommandExecutionResult { Success = false, Message = ex.Message, Exception = ex };
            }
        }

        private async Task<CommandExecutionResult> StartCoolingAsync()
        {
            try
            {
                RaiseControlStateChanged("CommandState_启动制冷", CommandExecutionState.Running);
                ComId = Parameters.GetValue<string>("DeviceId");
                bool success = false;

                if (DeviceConnectionConfig.CommunicationMode == CommunicationMode.ModbusTcp &&
                    ConnectionManager != null && !IsSimulationMode)
                {
                    var deviceId = Parameters.GetValue<string>("DeviceId");
                    string command = deviceId == "TC0101" ? "YY_Cool_1" : "YY_Cool_2";
                    success = await ConnectionManager.WriteAsync(ComId, command, true);
                }
                else if (IsSimulationMode)
                {
                    await Task.Delay(1000);
                    lock (_stateLock) { _isCoolingRunning = true; }
                    success = true;
                }

                if (success)
                {
                    lock (_stateLock) { _isCoolingRunning = true; }
                    RaiseControlStateChanged("IsCoolingRunning", true);
                    RaiseControlStateChanged("CommandState_启动制冷", CommandExecutionState.Succeeded);
                    AddActiveState("CoolingRunning", "启动制冷", "停止制冷");
                }
                else
                {
                    RaiseControlStateChanged("CommandState_启动制冷", CommandExecutionState.Failed);
                }

                return new CommandExecutionResult
                {
                    Success = success,
                    Message = success ? "制冷启动成功" : "制冷启动失败",
                    OutputData = new Dictionary<string, object>
                    {
                        ["IsCoolingRunning"] = success,
                        ["Timestamp"] = DateTime.Now
                    }
                };
            }
            catch (Exception ex)
            {
                RaiseControlStateChanged("CommandState_启动制冷", CommandExecutionState.Error,
                    new Dictionary<string, object> { ["ErrorMessage"] = ex.Message });
                ErrorLog($"启动制冷失败: {ex.Message}");
                return new CommandExecutionResult { Success = false, Message = ex.Message, Exception = ex };
            }
        }

        private async Task<CommandExecutionResult> StopCoolingAsync()
        {
            try
            {
                RaiseControlStateChanged("CommandState_停止制冷", CommandExecutionState.Running);
                ComId = Parameters.GetValue<string>("DeviceId");
                bool success = false;

                if (DeviceConnectionConfig.CommunicationMode == CommunicationMode.ModbusTcp &&
                    ConnectionManager != null && !IsSimulationMode)
                {
                    var deviceId = Parameters.GetValue<string>("DeviceId");
                    string command = deviceId == "TC0101" ? "YY_Cool_1" : "YY_Cool_2";
                    success = await ConnectionManager.WriteAsync(ComId, command, false);
                }
                else if (IsSimulationMode)
                {
                    await Task.Delay(1000);
                    lock (_stateLock) { _isCoolingRunning = false; }
                    success = true;
                }

                if (success) RemoveActiveState("CoolingRunning");

                RaiseControlStateChanged("IsCoolingRunning", false);
                RaiseControlStateChanged("CommandState_停止制冷", CommandExecutionState.Succeeded);

                return new CommandExecutionResult
                {
                    Success = success,
                    Message = success ? "制冷停止成功" : "制冷停止失败",
                    OutputData = new Dictionary<string, object>
                    {
                        ["IsCoolingRunning"] = false,
                        ["Timestamp"] = DateTime.Now
                    }
                };
            }
            catch (Exception ex)
            {
                RaiseControlStateChanged("CommandState_停止制冷", CommandExecutionState.Error,
                    new Dictionary<string, object> { ["ErrorMessage"] = ex.Message });
                ErrorLog($"停止制冷失败: {ex.Message}");
                return new CommandExecutionResult { Success = false, Message = ex.Message, Exception = ex };
            }
        }

        private async Task<CommandExecutionResult> SetTemperatureAsync(double targetTemperature)
        {
            try
            {
                RaiseControlStateChanged("CommandState_设置温度", CommandExecutionState.Running);
                ComId = Parameters.GetValue<string>("DeviceId");
                bool success = false;
                targetTemperature = Math.Max(-80, Math.Min(200, targetTemperature));

                if (DeviceConnectionConfig.CommunicationMode == CommunicationMode.ModbusTcp &&
                    ConnectionManager != null && !IsSimulationMode)
                {
                    var deviceId = Parameters.GetValue<string>("DeviceId");
                    string command = deviceId == "TC0101" ? "YY_SV_Set_1" : "YY_SV_Set_2";
                    success = await ConnectionManager.WriteAsync(ComId, command, targetTemperature);
                }
                else if (IsSimulationMode)
                {
                    await Task.Delay(1000);
                    lock (_stateLock) { _setTemperature = targetTemperature; }
                    success = true;
                }

                if (success)
                {
                    lock (_stateLock) { _setTemperature = targetTemperature; }
                    RaiseControlStateChanged("SetTemperature", targetTemperature);
                    RaiseControlStateChanged("CommandState_设置温度", CommandExecutionState.Succeeded);
                }
                else
                {
                    RaiseControlStateChanged("CommandState_设置温度", CommandExecutionState.Failed);
                }

                return new CommandExecutionResult
                {
                    Success = success,
                    Message = success ? $"温度设置为 {targetTemperature}℃" : "设置温度失败",
                    OutputData = new Dictionary<string, object>
                    {
                        ["SetTemperature"] = targetTemperature,
                        ["Timestamp"] = DateTime.Now
                    }
                };
            }
            catch (Exception ex)
            {
                RaiseControlStateChanged("CommandState_设置温度", CommandExecutionState.Error,
                    new Dictionary<string, object> { ["ErrorMessage"] = ex.Message });
                ErrorLog($"设置温度失败: {ex.Message}");
                return new CommandExecutionResult { Success = false, Message = ex.Message, Exception = ex };
            }
        }

        private void RaiseControlStateChanged(string stateName, object stateValue,
            Dictionary<string, object> additionalData = null)
        {// ★ 加这一行诊断日志
            InfoLog($"[诊断] this.DeviceId='{this.DeviceId}' | this.ComId='{this.ComId}' | this.HashCode={this.GetHashCode()} | stateName={stateName} | stateValue={stateValue}");
            ControlStateChanged?.Invoke(this, new DeviceControlStateChangedEventArgs
            {
                DeviceId = this.DeviceId,
                ComId = this.ComId,
                StateName = stateName,
                StateValue = stateValue,
                Timestamp = DateTime.Now,
                AdditionalData = additionalData ?? new Dictionary<string, object>()
            });

            InfoLog($"状态变化通知: {stateName} = {stateValue}");
        }
    }
}
