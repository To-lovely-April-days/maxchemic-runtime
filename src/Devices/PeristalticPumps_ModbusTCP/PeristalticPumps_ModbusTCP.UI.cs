// PeristalticPumps_ModbusTCP 的一部分：界面联动。整个驱动的说明在 PeristalticPumps_ModbusTCP.cs 里。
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
        // ── 新增: IDeviceUIInteraction 实现 ──

        /// <summary>
        /// 执行 UI 命令 (UI → 设备驱动)
        /// </summary>
        public async Task<CommandExecutionResult> ExecuteUICommandAsync(
            string commandName,
            Dictionary<string, object> parameters = null)
        {
            try
            {
                InfoLog($"收到UI命令: {commandName}");
              
                switch (commandName)
                {
                    case "启动泵":
                        return await StartPumpAsync();

                    case "停止泵":
                        return await StopPumpAsync();

                    case "设置泵速":
                        if (parameters == null || !parameters.ContainsKey("TargetSpeed"))
                        {
                            return new CommandExecutionResult
                            {
                                Success = false,
                                Message = "缺少目标速度参数"
                            };
                        }

                        // 关键修复：正确转换参数类型
                        var targetSpeed = Convert.ToDouble(parameters["TargetSpeed"]);
                        InfoLog($"📥 从UI接收到目标速度: {targetSpeed}"); //  添加日志

                        return await SetSpeedAsync(targetSpeed);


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

        /// <summary>
        /// 获取当前设备状态 (设备驱动 → UI)
        /// </summary>
        public override DeviceState GetCurrentState()
        {
            return new DeviceState
            {
                States = new Dictionary<string, object>
                {
                    ["IsRunning"] = _isRunning,
                    ["PumpSpeed"] = _currentSpeed,
                    ["ComId"] = this.ComId
                }
            };
        }

        // ── 新增: UI 命令内部实现 ──

        /// <summary>
        /// 启动泵 (内部实现)
        /// </summary>
        private async Task<CommandExecutionResult> StartPumpAsync()
        {
            try
            {
                // 1. 通知UI：开始加载
                RaiseControlStateChanged("CommandState_启动泵", CommandExecutionState.Running);

                ComId = Parameters.GetValue<string>("DeviceId");
                bool success = false;

                // 2. 执行实际命令
                if (DeviceConnectionConfig.CommunicationMode == CommunicationMode.ModbusTcp &&
                    ConnectionManager != null && !IsSimulationMode)
                {
                    success = await ConnectionManager.WriteAsync(ComId, "P0101启动", true);
                }
                else if (IsSimulationMode)
                {
                    await Task.Delay(3000);
                    lock (_stateLock)
                    {
                        _isRunning = true;
                    }
                    success = true;
                    await Task.Delay(500); // 模拟执行时间
                }

                // 3. 更新内部状态并通知UI
                if (success)
                {
                    lock (_stateLock)
                    {
                        _isRunning = true;
                    }

                    //  通知UI：泵已启动
                    RaiseControlStateChanged("IsRunning", true);

                    //  通知UI：命令执行成功
                    RaiseControlStateChanged("CommandState_启动泵", CommandExecutionState.Succeeded);

                    AddActiveState("PumpRunning", "启动泵", "停止泵");
                }
                else
                {
                    //  通知UI：命令执行失败
                    RaiseControlStateChanged("CommandState_启动泵", CommandExecutionState.Failed);
                }

                return new CommandExecutionResult
                {
                    Success = success,
                    Message = success ? "启动成功" : "启动失败",
                    OutputData = new Dictionary<string, object>
                    {
                        ["IsRunning"] = success,
                        ["Timestamp"] = DateTime.Now
                    }
                };
            }
            catch (Exception ex)
            {
                //  通知UI：命令执行异常
                RaiseControlStateChanged("CommandState_启动泵", CommandExecutionState.Error,
                    new Dictionary<string, object> { ["ErrorMessage"] = ex.Message });

                ErrorLog($"启动泵失败: {ex.Message}");
                return new CommandExecutionResult
                {
                    Success = false,
                    Message = ex.Message,
                    Exception = ex
                };
            }
        }


        /// <summary>
        /// 停止泵 (内部实现)
        /// </summary>
        private async Task<CommandExecutionResult> StopPumpAsync()
        {
            try
            {
                RaiseControlStateChanged("CommandState_停止泵", CommandExecutionState.Running);
                ComId = Parameters.GetValue<string>("DeviceId");
                bool success = false;

                if (DeviceConnectionConfig.CommunicationMode == CommunicationMode.ModbusTcp &&
                    ConnectionManager != null && !IsSimulationMode)
                {
                    success = await ConnectionManager.WriteAsync(ComId, "P0101停止", false);
                    InfoLog($"停止蠕动泵（ModbusTCP），结果: {success}");
                }
                else if (IsSimulationMode)
                {
                    await Task.Delay(3000);
                    lock (_stateLock)
                    {
                        _isRunning = false;
                        _currentSpeed = 0;
                    }
                    success = true;
                    InfoLog("模拟模式停止蠕动泵");
                }

                if (success)
                {
                    RemoveActiveState("PumpRunning");
                }
                //  通知UI：泵已停止
                RaiseControlStateChanged("IsRunning", false);

                //  通知UI：命令执行成功
                RaiseControlStateChanged("CommandState_停止泵", CommandExecutionState.Succeeded);
                return new CommandExecutionResult
                {
                    Success = success,
                    Message = success ? "停止成功" : "停止失败",
                    OutputData = new Dictionary<string, object>
                    {
                        ["IsRunning"] = false,
                        ["Timestamp"] = DateTime.Now
                    }
                };
            }
            catch (Exception ex)
            {   //  通知UI：命令执行异常
                RaiseControlStateChanged("CommandState_停止泵", CommandExecutionState.Error,
                    new Dictionary<string, object> { ["ErrorMessage"] = ex.Message });
                ErrorLog($"停止泵失败: {ex.Message}");
                return new CommandExecutionResult
                {
                    Success = false,
                    Message = ex.Message,
                    Exception = ex
                };
            }
        }

        /// <summary>
        /// 设置泵速 (内部实现)
        /// </summary>
        private async Task<CommandExecutionResult> SetSpeedAsync(double targetSpeed)
        {
            try
            {
                // 1. 通知UI：开始加载
                RaiseControlStateChanged("CommandState_设置泵速", CommandExecutionState.Running);

                ComId = Parameters.GetValue<string>("DeviceId");
                bool success = false;
                targetSpeed = Math.Max(0, Math.Min(100, targetSpeed));

                // 2. 执行实际命令
                if (DeviceConnectionConfig.CommunicationMode == CommunicationMode.ModbusTcp &&
                    ConnectionManager != null && !IsSimulationMode)
                {
                    await ConnectionManager.WriteAsync(ComId, "P0101泵基准模式", true);
                    success = await ConnectionManager.WriteAsync(ComId, "P0101泵基准泵速", targetSpeed);
                }
                else if (IsSimulationMode)
                {
                    await Task.Delay(3000);
                    lock (_stateLock)
                    {
                        _currentSpeed = targetSpeed;
                        _isRunning = targetSpeed > 0;
                    }
                    success = true;
                    await Task.Delay(300); // 模拟执行时间
                }

                // 3. 更新内部状态并通知UI
                if (success)
                {
                    lock (_stateLock)
                    {
                        _currentSpeed = targetSpeed;
                    }

                    //  通知UI：泵速已更新
                    RaiseControlStateChanged("PumpSpeed", (int)targetSpeed);

                    //  通知UI：命令执行成功
                    RaiseControlStateChanged("CommandState_设置泵速", CommandExecutionState.Succeeded);
                }
                else
                {
                    //  通知UI：命令执行失败
                    RaiseControlStateChanged("CommandState_设置泵速", CommandExecutionState.Failed);
                }

                return new CommandExecutionResult
                {
                    Success = success,
                    Message = success ? $"速度设置为 {targetSpeed}" : "设置速度失败",
                    OutputData = new Dictionary<string, object>
                    {
                        ["PumpSpeed"] = targetSpeed,
                        ["Timestamp"] = DateTime.Now
                    }
                };
            }
            catch (Exception ex)
            {
                RaiseControlStateChanged("CommandState_设置泵速", CommandExecutionState.Error,
                    new Dictionary<string, object> { ["ErrorMessage"] = ex.Message });

                ErrorLog($"设置泵速失败: {ex.Message}");
                return new CommandExecutionResult
                {
                    Success = false,
                    Message = ex.Message,
                    Exception = ex
                };
            }
        }


        //  触发状态变化事件的辅助方法
        private void RaiseControlStateChanged(string stateName, object stateValue, Dictionary<string, object> additionalData = null)
        {
            ControlStateChanged?.Invoke(this, new DeviceControlStateChangedEventArgs
            {
                DeviceId = this.DeviceId,
                ComId=this.ComId,
                StateName = stateName,
                StateValue = stateValue,
                Timestamp = DateTime.Now,
                AdditionalData = additionalData ?? new Dictionary<string, object>()
            });

            InfoLog($"状态变化通知: {stateName} = {stateValue}");
        }
    }
}
