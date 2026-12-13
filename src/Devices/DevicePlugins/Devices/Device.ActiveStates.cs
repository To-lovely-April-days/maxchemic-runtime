// Device（设备基类）的一部分：「正在做什么」的记账，暂停 / 恢复 / 停止。基类的说明在 Device.cs 里。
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
        // ── IControllableDevice Implementation ──

        public List<DeviceActiveState> ActiveStates
        {
            get
            {
                lock (_statesLock)
                {
                    return new List<DeviceActiveState>(_activeStates);
                }
            }
        }

        public event EventHandler<DeviceStateChangedEventArgs> StateChanged;

        public virtual async Task<bool> PauseAllActiveStatesAsync()
        {
            lock (_statesLock)
            {
                if (!_activeStates.Any())
                {
                    InfoLog("没有活跃状态需要暂停");
                    return true;
                }
                InfoLog($"暂停 {_activeStates.Count} 个活跃状态");
            }

            var pauseTasks = new List<Task<bool>>();
            DeviceActiveState[] statesToPause;
            lock (_statesLock)
            {
                statesToPause = _activeStates.ToArray();
            }

            foreach (var state in statesToPause)
                pauseTasks.Add(PauseStateAsync(state));

            try
            {
                var results = await Task.WhenAll(pauseTasks);
                bool allSuccess = results.All(r => r);

                if (allSuccess) InfoLog("所有活跃状态已暂停");
                else WarnLog("部分活跃状态暂停失败");

                return allSuccess;
            }
            catch (Exception ex)
            {
                ErrorLog("暂停活跃状态异常", ex);
                return false;
            }
        }

        public virtual async Task<bool> ResumeAllPausedStatesAsync()
        {
            lock (_statesLock)
            {
                if (!_pausedStates.Any())
                {
                    InfoLog("没有暂停的状态需要恢复");
                    return true;
                }
                InfoLog($"恢复 {_pausedStates.Count} 个暂停的状态");
            }

            var resumeTasks = new List<Task<bool>>();
            DeviceActiveState[] statesToResume;
            lock (_statesLock)
            {
                statesToResume = _pausedStates.ToArray();
            }

            foreach (var state in statesToResume)
                resumeTasks.Add(ResumeStateAsync(state));

            try
            {
                var results = await Task.WhenAll(resumeTasks);
                bool allSuccess = results.All(r => r);

                if (allSuccess) InfoLog("所有暂停状态已恢复");
                else WarnLog("部分暂停状态恢复失败");

                return allSuccess;
            }
            catch (Exception ex)
            {
                ErrorLog("恢复暂停状态异常", ex);
                return false;
            }
        }

        public virtual async Task<bool> StopAllActiveStatesAsync()
        {
            lock (_statesLock)
            {
                if (!_activeStates.Any() && !_pausedStates.Any())
                {
                    InfoLog("没有活跃或暂停的状态需要停止");
                    return true;
                }
                InfoLog($"停止 {_activeStates.Count} 个活跃状态和 {_pausedStates.Count} 个暂停状态");
            }

            var stopTasks = new List<Task<bool>>();
            DeviceActiveState[] allStates;
            lock (_statesLock)
            {
                allStates = _activeStates.Concat(_pausedStates).ToArray();
            }

            foreach (var state in allStates)
                stopTasks.Add(StopStateAsync(state));

            try
            {
                var results = await Task.WhenAll(stopTasks);
                bool allSuccess = results.All(r => r);

                lock (_statesLock)
                {
                    _activeStates.Clear();
                    _pausedStates.Clear();
                }

                if (allSuccess) InfoLog("所有状态已停止");
                else WarnLog("部分状态停止失败");

                return allSuccess;
            }
            catch (Exception ex)
            {
                ErrorLog("停止状态异常", ex);
                return false;
            }
        }

        // ── 状态管理内部方法 ──

        protected void AddActiveState(string stateName, string activateCommand, string deactivateCommand,
            string pauseCommand = null, string resumeCommand = null, object stateData = null)
        {
            lock (_statesLock)
            {
                var existing = _activeStates.FirstOrDefault(s => s.StateName == stateName);
                if (existing != null)
                {
                    // 轮询每一圈都会来报一次「还在运行」，这里只更新时间，不记日志
                    existing.ActivatedTime = DateTime.Now;
                    existing.StateData = stateData;
                    return;
                }

                var newState = new DeviceActiveState
                {
                    StateName = stateName,
                    ActivateCommand = activateCommand,
                    DeactivateCommand = deactivateCommand,
                    // 没单独指定就是：暂停 = 发停的那条指令，恢复 = 再发一次开的那条指令
                    PauseCommand = pauseCommand ?? deactivateCommand,
                    ResumeCommand = resumeCommand ?? activateCommand,
                    ActivatedTime = DateTime.Now,
                    IsPaused = false,
                    StateData = stateData
                };

                _activeStates.Add(newState);
                InfoLog($"添加活跃状态: {stateName}");
            }

            StateChanged?.Invoke(this, new DeviceStateChangedEventArgs
            {
                StateName = stateName,
                IsActive = true,
                Timestamp = DateTime.Now
            });
        }

        protected void RemoveActiveState(string stateName)
        {
            lock (_statesLock)
            {
                var state = _activeStates.FirstOrDefault(s => s.StateName == stateName);
                if (state != null)
                {
                    _activeStates.Remove(state);
                    InfoLog($"移除活跃状态: {stateName}");
                }

                var pausedState = _pausedStates.FirstOrDefault(s => s.StateName == stateName);
                if (pausedState != null)
                {
                    _pausedStates.Remove(pausedState);
                    InfoLog($"移除暂停状态: {stateName}");
                }
            }

            StateChanged?.Invoke(this, new DeviceStateChangedEventArgs
            {
                StateName = stateName,
                IsActive = false,
                Timestamp = DateTime.Now
            });
        }

        /// <summary>这条命令有没有可以执行的动作（同步的 Action 或者异步的 AsyncAction）。</summary>
        protected static bool HasAction(DeviceCommand command) => command?.AsyncAction != null || command?.Action != null;

        /// <summary>
        /// 执行一条命令自己的动作，不管它是同步写的还是异步写的。
        /// 2026-12-12 发现的问题：暂停 / 恢复 / 停止状态时原来只认同步的 Action，命令是用 AsyncAction 写的就当成「没找到命令」，
        /// 记一条警告、什么都不发、还回报成功——高低温循环器就是这样，流程暂停、停止时循环和加热其实没停。
        /// </summary>
        protected static async Task RunCommandActionAsync(DeviceCommand command, DeviceParameters parameters)
        {
            if (command.AsyncAction != null) await command.AsyncAction(parameters);
            else await Task.Run(() => command.Action(parameters));
        }

        /// <summary>
        /// 按名字执行这台设备自己的一条命令。暂停 / 恢复 / 停止状态时用。找不到这条命令只记一条警告。
        /// </summary>
        protected async Task RunCommandByNameAsync(string commandName, DeviceParameters parameters = null)
        {
            if (string.IsNullOrEmpty(commandName)) return;

            var command = Commands?.FirstOrDefault(c => c.Name == commandName);
            if (HasAction(command))
            {
                await RunCommandActionAsync(command, parameters ?? new DeviceParameters());
                InfoLog($"执行命令: {commandName}");
            }
            else
            {
                WarnLog($"未找到命令: {commandName}");
            }
        }

        /// <summary>
        /// 暂停一个状态时要对设备做什么。默认：发这个状态的暂停指令（没有就发停的那条），不带参数。
        /// 指令要带参数（比如要说是哪个阀）或者暂停时不该动设备的驱动，重写这一个方法；记账的事基类管。
        /// </summary>
        protected virtual Task OnPauseStateAsync(DeviceActiveState state)
            => RunCommandByNameAsync(!string.IsNullOrEmpty(state.PauseCommand) ? state.PauseCommand : state.DeactivateCommand);

        /// <summary>恢复一个状态时要对设备做什么。默认：发恢复指令（没有就再发一次开的那条），不带参数。</summary>
        protected virtual Task OnResumeStateAsync(DeviceActiveState state)
            => RunCommandByNameAsync(!string.IsNullOrEmpty(state.ResumeCommand) ? state.ResumeCommand : state.ActivateCommand);

        /// <summary>停掉一个状态时要对设备做什么。默认：发停的那条指令，不带参数。</summary>
        protected virtual Task OnStopStateAsync(DeviceActiveState state)
            => RunCommandByNameAsync(state.DeactivateCommand);

        /// <summary>把「正在做什么」的记录清空，不对设备发任何指令。断开连接、流程收尾时用。</summary>
        protected void ClearActiveStates()
        {
            lock (_statesLock)
            {
                _activeStates.Clear();
                _pausedStates.Clear();
            }
        }

        private async Task<bool> PauseStateAsync(DeviceActiveState state)
        {
            try
            {
                InfoLog($"暂停状态: {state.StateName}");
                await OnPauseStateAsync(state);

                lock (_statesLock)
                {
                    _activeStates.Remove(state);
                    state.IsPaused = true;
                    _pausedStates.Add(state);
                }

                return true;
            }
            catch (Exception ex)
            {
                ErrorLog($"暂停状态失败: {state.StateName}", ex);
                return false;
            }
        }

        private async Task<bool> ResumeStateAsync(DeviceActiveState state)
        {
            try
            {
                InfoLog($"恢复状态: {state.StateName}");
                await OnResumeStateAsync(state);

                lock (_statesLock)
                {
                    _pausedStates.Remove(state);
                    state.IsPaused = false;
                    state.ActivatedTime = DateTime.Now;
                    // 恢复时发的那条指令自己多半已经把这个状态重新登记了一遍，这里不能再加一条，
                    // 不然同一个状态记两条，停的时候停的指令也会发两遍
                    if (!_activeStates.Any(x => x.StateName == state.StateName)) _activeStates.Add(state);
                }

                return true;
            }
            catch (Exception ex)
            {
                ErrorLog($"恢复状态失败: {state.StateName}", ex);
                return false;
            }
        }

        private async Task<bool> StopStateAsync(DeviceActiveState state)
        {
            try
            {
                InfoLog($"停止状态: {state.StateName}");
                await OnStopStateAsync(state);
                return true;
            }
            catch (Exception ex)
            {
                ErrorLog($"停止状态失败: {state.StateName}", ex);
                return false;
            }
        }
    }
}
