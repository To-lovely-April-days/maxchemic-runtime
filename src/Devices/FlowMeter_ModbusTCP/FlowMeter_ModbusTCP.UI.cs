// FlowMeter_ModbusTCP 的一部分：界面联动。整个驱动的说明在 FlowMeter_ModbusTCP.cs 里。
using System;
using System.Collections.Generic;
using System.Collections.ObjectModel;
using System.ComponentModel.Composition;
using System.Diagnostics;
using System.Globalization;
using System.IO;
using System.IO.Ports;
using System.Linq;
using System.Text;
using System.Threading;
using System.Threading.Tasks;
using DevicePlugins.Devices;
using MaxChemical.Core;
using MaxChemical.Logging;

namespace FlowMeter_ModbusTCP
{
    public partial class FlowMeter_ModbusTCP
    {
        // ── IDeviceUIInteraction 实现 ──

        /// <summary>
        /// 执行 UI 命令（UI → 设备驱动）
        /// </summary>
        public async Task<CommandExecutionResult> ExecuteUICommandAsync(
            string commandName,
            Dictionary<string, object> parameters = null)
        {
            try
            {
                InfoLog($"收到UI命令: {commandName}");

                //  查找对应的 DeviceCommand
                var command = Commands?.FirstOrDefault(c => c.Name == commandName);

                if (command?.Action == null)
                {
                    return new CommandExecutionResult
                    {
                        Success = false,
                        Message = $"未找到命令: {commandName}"
                    };
                }

                //  转换参数格式
                var deviceParams = ConvertToDeviceParameters(parameters, command.InputParameters);

                //  直接执行 Command.Action
                var outputParams = await Task.Run(() => command.Action(deviceParams));

                //  从 OutputParameters 提取结果
                return ConvertToCommandResult(outputParams, commandName);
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
        /// 获取当前设备状态（设备驱动 → UI）
        /// </summary>
        public override DeviceState GetCurrentState()
        {
            double currentDensity;
            lock (_densityLock)
            {
                currentDensity = _currentDensity;
            }

            return new DeviceState
            {
                States = new Dictionary<string, object>
                {
                    ["CurrentFlow"] = _currentFlow,
                    ["Density"] = currentDensity,
                    ["ComId"] = this.ComId
                }
            };
        }

        // ── 新增：UI 命令内部实现 ──

      

        private void RaiseControlStateChanged(string stateName, object stateValue, Dictionary<string, object> additionalData = null)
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

            InfoLog($"状态变化通知: {stateName} = {stateValue}");
        }
    }
}
