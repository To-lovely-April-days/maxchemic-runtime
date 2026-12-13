// Device（设备基类）的一部分：界面上的指令、状态、事件。基类的说明在 Device.cs 里。
using System;
using System.Collections.Generic;
using System.ComponentModel;
using System.Diagnostics;
using System.Linq;
using System.Runtime.CompilerServices;
using System.Threading;
using System.Threading.Tasks;
using DevicePlugins.Devices.Remote;
using MaxChemical.Core;
using MaxChemical.Logging;

namespace DevicePlugins.Devices
{
    public abstract partial class Device
    {
        // ── UI 命令 / 状态 / 事件 ──

        public virtual async Task<CommandExecutionResult> ExecuteUICommandAsync(
            string commandName,
            Dictionary<string, object> parameters = null)
        {
            var command = Commands?.FirstOrDefault(c => c.Name == commandName);
            if (command?.Action == null)
            {
                return new CommandExecutionResult
                {
                    Success = false,
                    Message = $"未找到命令: {commandName}"
                };
            }

            try
            {
                var inputParams = new DeviceParameters();
                if (parameters != null)
                {
                    foreach (var kvp in parameters)
                    {
                        // 添加参数到 inputParams
                    }
                }

                var output = await Task.Run(() => command.Action(inputParams));
                var success = output?.GetValue<bool>("Success") ?? false;

                return new CommandExecutionResult
                {
                    Success = success,
                    Message = success ? "命令执行成功" : "命令执行失败",
                    OutputData = ConvertToOutputData(output)
                };
            }
            catch (Exception ex)
            {
                return new CommandExecutionResult
                {
                    Success = false,
                    Message = ex.Message,
                    Exception = ex
                };
            }
        }

        public virtual DeviceState GetCurrentState()
        {
            return new DeviceState
            {
                States = new Dictionary<string, object>
                {
                    ["DeviceId"] = this.DeviceId,
                    ["ComId"] = this.ComId,
                    ["IsConnected"] = this.IsConnected
                }
            };
        }

        protected Func<DeviceParameters, DeviceParameters> WrapActionWithAutoStateSync(
            string commandName,
            Func<DeviceParameters, Task<DeviceParameters>> innerAsync,
            Action<DeviceParameters> onSuccessStateSync = null,
            Action onStartStateSync = null,
            Action<DeviceParameters> onFailureStateSync = null,
            Action<string> onErrorStateSync = null)
        {
            return (DeviceParameters parameters) =>
            {
                var sw = Stopwatch.StartNew();

                try
                {
                    OnCommandStateChanged(commandName, CommandExecutionState.Running);
                    onStartStateSync?.Invoke();

                    var output = innerAsync(parameters).GetAwaiter().GetResult();
                    sw.Stop();

                    var success = output?.GetValue<bool>("Success") ?? false;

                    if (success)
                    {
                        onSuccessStateSync?.Invoke(output);
                        OnCommandStateChanged(commandName, CommandExecutionState.Succeeded, output);
                    }
                    else
                    {
                        onFailureStateSync?.Invoke(output);
                        OnCommandStateChanged(commandName, CommandExecutionState.Failed, output);
                    }

                    return output;
                }
                catch (Exception ex)
                {
                    sw.Stop();
                    onErrorStateSync?.Invoke(ex.Message);
                    OnCommandStateChanged(commandName, CommandExecutionState.Error, errorMessage: ex.Message);
                    throw new DeviceCommandExecutionException(Name, commandName, ex.Message, ex);
                }
            };
        }

        protected virtual void OnCommandStateChanged(
            string commandName,
            CommandExecutionState state,
            DeviceParameters output = null,
            string errorMessage = null)
        {
            try
            {
                var eventArgs = new DeviceControlStateChangedEventArgs
                {
                    DeviceId = this.DeviceId,
                    ComId = this.ComId,
                    CommandName = commandName,
                    StateName = $"CommandState_{commandName}",
                    StateValue = state,
                    ExecutionState = state,
                    Timestamp = DateTime.Now,
                    AdditionalData = new Dictionary<string, object>()
                };

                if (output != null)
                    eventArgs.AdditionalData["OutputParameters"] = output;
                if (!string.IsNullOrEmpty(errorMessage))
                    eventArgs.AdditionalData["ErrorMessage"] = errorMessage;

                ControlStateChanged?.Invoke(this, eventArgs);
            }
            catch (Exception ex)
            {
                Debug.WriteLine($"触发命令状态事件失败: {ex.Message}");
            }
        }

        protected virtual void OnStateChanged(string stateName, object stateValue)
        {
            try
            {
                ControlStateChanged?.Invoke(this, new DeviceControlStateChangedEventArgs
                {
                    DeviceId = this.DeviceId,
                    ComId = this.ComId,
                    StateName = stateName,
                    StateValue = stateValue,
                    Timestamp = DateTime.Now
                });
            }
            catch (Exception ex)
            {
                Debug.WriteLine($"触发状态变化事件失败: {ex.Message}");
            }
        }

        private Dictionary<string, object> ConvertToOutputData(DeviceParameters output)
        {
            var data = new Dictionary<string, object>();
            if (output?.Variables != null)
            {
                foreach (var variable in output.Variables)
                {
                    data[variable.Name] = variable.Value;
                }
            }
            return data;
        }
    }
}
