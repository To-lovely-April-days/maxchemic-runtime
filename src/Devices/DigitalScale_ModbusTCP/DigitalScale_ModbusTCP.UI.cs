// DigitalScale_ModbusTCP 的一部分：界面联动。整个驱动的说明在 DigitalScale_ModbusTCP.cs 里。
using System;
using System.Collections.Generic;
using System.Collections.ObjectModel;
using System.ComponentModel.Composition;
using System.Diagnostics;
using System.IO;
using System.Linq;
using System.Text;
using System.Threading;
using System.Threading.Tasks;
using DevicePlugins.Devices;
using MaxChemical.Core;
using MaxChemical.Logging;

namespace DigitalScale_ModbusTCP
{
    public partial class DigitalScale_ModbusTCP
    {
        // ── IDeviceUIInteraction ──

        public event EventHandler<DeviceControlStateChangedEventArgs> ControlStateChanged;

        public async Task<CommandExecutionResult> ExecuteUICommandAsync(
            string commandName,
            Dictionary<string, object> parameters = null)
        {
            try
            {
                InfoLog($"收到UI命令: {commandName}");
                switch (commandName)
                {
                    case "开机": return await PowerOnAsync();
                    case "关机": return await PowerOffAsync();
                    case "去皮": return await TareAsync();
                    case "取消去皮": return await CancelTareAsync();
                    case "切换单位":
                        if (parameters == null || !parameters.ContainsKey("TargetUnit"))
                            return new CommandExecutionResult { Success = false, Message = "缺少目标单位参数" };
                        return await SwitchUnitAsync(parameters["TargetUnit"]);
                    default:
                        return new CommandExecutionResult { Success = false, Message = $"未识别的命令: {commandName}" };
                }
            }
            catch (Exception ex)
            {
                ErrorLog($"执行UI命令失败: {commandName}", ex);
                return new CommandExecutionResult { Success = false, Message = ex.Message, Exception = ex };
            }
        }

        public override DeviceState GetCurrentState()
        {
            return new DeviceState
            {
                States = new Dictionary<string, object>
                {
                    ["IsPoweredOn"] = _isPoweredOn,
                    ["WeightValue"] = _currentWeight,
                    ["CurrentUnit"] = _currentUnit,
                    ["IsTared"] = _isTared,
                    ["TareValue"] = _tareWeight,
                    ["TotalWeight"] = _totalWeight,
                }
            };
        }

        // ── UI 命令内部实现 ──

        private async Task<CommandExecutionResult> PowerOnAsync()
        {
            try
            {
                RaiseControlStateChanged("CommandState_开机", CommandExecutionState.Running);
                await Task.Delay(300);
                lock (_stateLock) { _isPoweredOn = true; }
                RaiseControlStateChanged("IsPoweredOn", true);
                RaiseControlStateChanged("CommandState_开机", CommandExecutionState.Succeeded);
                InfoLog("电子秤已开机");
                return new CommandExecutionResult
                {
                    Success = true,
                    Message = "开机成功",
                    OutputData = new Dictionary<string, object> { ["IsPoweredOn"] = true, ["Timestamp"] = DateTime.Now }
                };
            }
            catch (Exception ex)
            {
                ErrorLog($"开机失败: {ex.Message}");
                return new CommandExecutionResult { Success = false, Message = ex.Message, Exception = ex };
            }
        }

        private async Task<CommandExecutionResult> PowerOffAsync()
        {
            try
            {
                RaiseControlStateChanged("CommandState_关机", CommandExecutionState.Running);
                await Task.Delay(300);
                lock (_stateLock) { _isPoweredOn = false; }
                RaiseControlStateChanged("IsPoweredOn", false);
                RaiseControlStateChanged("CommandState_关机", CommandExecutionState.Succeeded);
                InfoLog("电子秤已关机");
                return new CommandExecutionResult
                {
                    Success = true,
                    Message = "关机成功",
                    OutputData = new Dictionary<string, object> { ["IsPoweredOn"] = false, ["Timestamp"] = DateTime.Now }
                };
            }
            catch (Exception ex)
            {
                ErrorLog($"关机失败: {ex.Message}");
                return new CommandExecutionResult { Success = false, Message = ex.Message, Exception = ex };
            }
        }

        private async Task<CommandExecutionResult> TareAsync()
        {
            try
            {
                RaiseControlStateChanged("CommandState_去皮", CommandExecutionState.Running);
                double currentWeight = 0;
                if (DeviceConnectionConfig.CommunicationMode == CommunicationMode.ModbusTcp
                    && ConnectionManager != null && !IsSimulationMode)
                    currentWeight = await ConnectionManager.ReadAsync<double>(ComId, $"_{_scaleId}_g");
                else if (IsSimulationMode)
                    lock (_stateLock) { currentWeight = _currentWeight; }

                lock (_stateLock) { _tareWeight = currentWeight; _isTared = true; }

                RaiseControlStateChanged("IsTared", true);
                RaiseControlStateChanged("CommandState_去皮", CommandExecutionState.Succeeded);
                AddActiveState($"ScaleTared_{_scaleId}", "去皮", "取消去皮",
                    stateData: new ScaleStateData { TareValue = _tareWeight, ScaleId = _scaleId });
                InfoLog($"电子秤已去皮 - 去皮值:{_tareWeight}g");

                return new CommandExecutionResult
                {
                    Success = true,
                    Message = "去皮成功",
                    OutputData = new Dictionary<string, object>
                    { ["TareValue"] = _tareWeight, ["IsTared"] = true, ["Timestamp"] = DateTime.Now }
                };
            }
            catch (Exception ex)
            {
                ErrorLog($"去皮失败: {ex.Message}");
                return new CommandExecutionResult { Success = false, Message = ex.Message, Exception = ex };
            }
        }

        private async Task<CommandExecutionResult> CancelTareAsync()
        {
            try
            {
                await Task.Delay(50);
                lock (_stateLock) { _tareWeight = 0; _isTared = false; }
                RaiseControlStateChanged("IsTared", false);
                RemoveActiveState($"ScaleTared_{_scaleId}");
                InfoLog("电子秤已取消去皮");
                return new CommandExecutionResult
                {
                    Success = true,
                    Message = "取消去皮成功",
                    OutputData = new Dictionary<string, object> { ["IsTared"] = false, ["Timestamp"] = DateTime.Now }
                };
            }
            catch (Exception ex)
            {
                ErrorLog($"取消去皮失败: {ex.Message}");
                return new CommandExecutionResult { Success = false, Message = ex.Message, Exception = ex };
            }
        }

        private async Task<CommandExecutionResult> SwitchUnitAsync(object targetUnit)
        {
            try
            {
                await Task.Delay(50);
                string newUnit = targetUnit switch
                {
                    int i => i switch { 0 => "g", 1 => "kg", 2 => "lb", 3 => "oz", _ => "g" },
                    WeightUnit w => GetUnitString(w),
                    string s => s,
                    _ => "g"
                };
                lock (_stateLock) { _currentUnit = newUnit; }
                RaiseControlStateChanged("CurrentUnit", newUnit);
                InfoLog($"单位已切换为: {newUnit}");
                return new CommandExecutionResult
                {
                    Success = true,
                    Message = $"单位已切换为 {newUnit}",
                    OutputData = new Dictionary<string, object> { ["CurrentUnit"] = newUnit, ["Timestamp"] = DateTime.Now }
                };
            }
            catch (Exception ex)
            {
                ErrorLog($"切换单位失败: {ex.Message}");
                return new CommandExecutionResult { Success = false, Message = ex.Message, Exception = ex };
            }
        }

        // ── 事件触发 ──

        private void RaiseControlStateChanged(
            string stateName, object stateValue,
            Dictionary<string, object> additionalData = null)
        {
            ControlStateChanged?.Invoke(this, new DeviceControlStateChangedEventArgs
            {
                DeviceId = this.DeviceId,
                ComId = this.ComId,
                StateName = stateName,
                StateValue = stateValue,
                Timestamp = DateTime.Now,
                AdditionalData = additionalData ?? new Dictionary<string, object>()
            });
        }
    }
}
