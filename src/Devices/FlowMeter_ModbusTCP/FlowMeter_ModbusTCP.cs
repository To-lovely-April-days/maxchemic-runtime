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
    /// <summary>
    /// 流量计 (ModbusTCP)：读基准质量流量，设液体密度（质量流量和体积流量之间换算用）。
    ///
    /// 流量反馈控制不在这个驱动里了（2026-12-12）：原来的「设置基准流量」「停止流量控制」「获取控制状态」三条指令
    /// 和背后的三档等待、防超调 PID、自动控制定时器、写泵速、专门的控制日志已经从这里拿走；这个驱动不再往泵上写任何东西。
    /// 防超调 PID 原样搬到了 Runtime（Loops/FeedPidAlgorithm.cs 的 FlowMeter 那一组门槛，回路算法 flowpid，面板里选「防超调 PID（流量计加料）」）。
    /// 要按流量反馈调泵：在工艺画布上画回路，测这台流量计的「基准质量流量」，调泵的转速 / 流量指令。旧代码在 git 历史里。
    /// </summary>
    [Export(typeof(IDevice))]
    public class FlowMeter_ModbusTCP : Device, IDeviceUIInteraction,IControllableDevice, IFlowLifecycleAware
    {
        /// <summary>可监控参数白名单:声明了的才出现在监控界面并被自动采集,
        /// 其余输出参数(状态/回显/上下限等)不进入监控体系;取数复用既有读命令。</summary>
        public override IReadOnlyList<CollectableParameter> CollectableParameters { get; } = new[]
        {
            new CollectableParameter("BaseFlow", "基准质量流量", "g/min", source: "获取基准流量", isKey: true),
            new CollectableParameter("CurrentDensity", "液体密度", "g/cm³", source: "获取基准流量"),
        };

        /// <summary>采集间隔(毫秒)。</summary>
        public override int AutoCollectIntervalMs => 2000;

        private readonly ILogService _logger;
        private double _currentFlow = 0;
        private double _targetFlow = 0; // 基准流量设定值
        private readonly object _stateLock = new object();
        private const int MAX_FLOW_RATE = 100;

        // *** 密度相关参数 ***
        private double _currentDensity = 1.0; // 当前液体密度，默认水的密度
        private readonly object _densityLock = new object();
        private const double DEFAULT_WATER_DENSITY = 1.0; // 水的密度
        private const double MIN_DENSITY = 0.1; // 最小密度限制
        private const double MAX_DENSITY = 2.0; // 最大密度限制

        // ═══════════════════════════════════════════════════════
        //  单位常量集中定义,与监控图表的轴分类对齐
        //   - g/min(质量流量)→ "流量轴" (F)
        //   - cm³/min(体积流量)→ 与质量流量物理量不同,归未分类
        //   - g/cm³ / RPM / % → 未分类
        // ═══════════════════════════════════════════════════════
        private const string UnitMassFlow = "g/min";
        private const string UnitVolumeFlow = "cm³/min";
        private const string UnitDensity = "g/cm³";
        private const string UnitPercent = "%";
        // *** 状态跟踪相关字段 ***
        private readonly List<DeviceActiveState> _activeStates = new List<DeviceActiveState>();
        private readonly List<DeviceActiveState> _pausedStates = new List<DeviceActiveState>();
        private readonly object _statesLock = new object();
        //  新增：状态变化事件（设备驱动 → UI）
        public event EventHandler<DeviceControlStateChangedEventArgs> ControlStateChanged;

        //模拟相关
        private double _simulatedFlow = 0;
        private double _flowTrend = 0;
        private DateTime _lastSimulationTime = DateTime.Now;

        // 新增：流量轮询
        private Task _currentFlowPollingTask;
        private CancellationTokenSource _flowPollingTaskCts;

        #region IDeviceUIInteraction 实现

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

        #endregion

        #region 参数转换辅助方法

        /// <summary>
        /// 将 Dictionary 参数转换为 DeviceParameters
        /// </summary>
        private DeviceParameters ConvertToDeviceParameters(
            Dictionary<string, object> inputDict,
            DeviceParameters template)
        {
            var result = new DeviceParameters();

            if (inputDict == null || template?.Variables == null)
            {
                return result;
            }

            foreach (var templateParam in template.Variables)
            {
                if (!inputDict.ContainsKey(templateParam.Name))
                {
                    // 使用模板默认值
                    result.Variables.Add(templateParam.Clone() as ParameterBase);
                    continue;
                }

                var value = inputDict[templateParam.Name];

                // 根据参数类型创建对应的 Parameter
                if (templateParam is NumberParameter numParam)
                {
                    var convertedValue = Convert.ToDouble(value);
                    result.Variables.Add(new NumberParameter(
                        numParam.Name,
                        numParam.MinValue,
                        numParam.MaxValue,
                        convertedValue,
                        numParam.HelpText));
                }
                else if (templateParam is BooleanParameter boolParam)
                {
                    var convertedValue = Convert.ToBoolean(value);
                    result.Variables.Add(new BooleanParameter(
                        boolParam.Name,
                        convertedValue,
                        boolParam.HelpText));
                }
                else if (templateParam is StringParameter strParam)
                {
                    var convertedValue = value?.ToString() ?? "";
                    result.Variables.Add(new StringParameter(
                        strParam.Name,
                        convertedValue,
                        strParam.HelpText));
                }
            }

            return result;
        }

        /// <summary>
        /// 将 DeviceParameters 转换为 CommandExecutionResult
        /// </summary>
        private CommandExecutionResult ConvertToCommandResult(
            DeviceParameters outputParams,
            string commandName)
        {
            var success = false;
            var message = "";
            var outputData = new Dictionary<string, object>();

            if (outputParams?.Variables != null)
            {
                foreach (var param in outputParams.Variables)
                {
                    var value = param.Value;
                    outputData[param.Name] = value;

                    // 查找 Success 参数
                    if (param.Name == "Success" && param is BooleanParameter boolParam)
                    {
                        success = (bool)boolParam.Value;
                    }
                }
            }

            message = success ? $"{commandName} 执行成功" : $"{commandName} 执行失败";

            return new CommandExecutionResult
            {
                Success = success,
                Message = message,
                OutputData = outputData
            };
        }

        #endregion

        #region  新增：UI 命令内部实现

      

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


        #endregion

        #region 设备初始化和其他方法

        public FlowMeter_ModbusTCP()
        {
            _logger = LogManager.GetLogger<FlowMeter_ModbusTCP>();

            Name = "流量计";
            Manufacturer = "ModbusTCP流量计";
            Category = DeviceCategories.Flowmeter;
            ComId = "FT0101";

            ConnectionManager = DeviceConnectionManagerFactory.GetInstance();

            AllowedRegions = new List<RegionType>()
            {
                RegionType.Feed,
                RegionType.PreHeat,
                RegionType.Reaction,
                RegionType.Quench,
                RegionType.PostProcess
            };

            //ImageLocation = "pack://siteoforigin:,,,/Resources/DeviceIcon/D07-19BMassFlowMeter.png";
            ImageLocation = "CUSTOM_CONTROL:MassFlowMeterControl";
            Parameters.Variables.Add(new StringParameter("DeviceId", "FT0101")
            {
                Options = new ObservableCollection<string>(new List<string>() { "FT0101", "FT0102", "FT0103" }),
                HelpText = "ModbusTCP流量计设备ID"
            });

            InitializeCommands();
        }

        #endregion

        #region 命令初始化

        private void InitializeCommands()
        {
            // 1. 获取基准流量
            Commands.Add(new DeviceCommand
            {
                Name = "获取基准流量",
                ImageLocation = "pack://siteoforigin:,,,/Resources/CommadIcon/flowrate.png",
                HelpText = "读取ModbusTCP地址40030获取基准质量流量",
                InputParameters = new DeviceParameters(),
                OutputParameters = new DeviceParameters
                {
                    Variables = new ObservableCollection<ParameterBase>
        {
            new NumberParameter("BaseFlow", 0, MAX_FLOW_RATE, 0, "基准质量流量",        true, UnitMassFlow),
            new NumberParameter("CurrentDensity", MIN_DENSITY, MAX_DENSITY, 0, "当前液体密度", true, UnitDensity)
        }
                },
                Action = WrapAction("获取基准流量", async delegate (DeviceParameters parameters)
                {
                    ComId = Parameters.GetValue<string>("DeviceId");
                    double baseFlow = 0;
                    double currentDensity;

                    lock (_densityLock)
                    {
                        currentDensity = _currentDensity;
                    }

                    try
                    {
                        if (DeviceConnectionConfig.CommunicationMode == CommunicationMode.ModbusTcp && ConnectionManager != null && !IsSimulationMode)
                        {
                            baseFlow = await ConnectionManager.ReadAsync<double>(ComId, "_FT0101_g_m");
                            InfoLog($"从ModbusTCP地址40030获取基准质量流量: {baseFlow} g/min (密度: {currentDensity} g/cm³)");
                        }
                        else if (IsSimulationMode)
                        {
                            lock (_stateLock)
                            {
                                double targetFlow = _currentFlow;

                                // 初始化模拟流量
                                if (_simulatedFlow == 0)
                                {
                                    _simulatedFlow = targetFlow;
                                }

                                // 计算时间间隔
                                var now = DateTime.Now;
                                double deltaTime = (now - _lastSimulationTime).TotalSeconds;
                                _lastSimulationTime = now;

                                // 趋势衰减（逐渐回归目标值）
                                double returnRate = 0.1; // 10% 回归速率
                                _flowTrend += (targetFlow - _simulatedFlow) * returnRate * deltaTime;

                                // 添加随机扰动
                                double randomChange = (Random.Shared.NextDouble() - 0.5) * 2 * targetFlow * 0.01; // ±1%
                                _flowTrend += randomChange;

                                // 限制趋势变化速率
                                double maxTrendChange = targetFlow * 0.05; // 最大 5%/秒
                                _flowTrend = Math.Clamp(_flowTrend, -maxTrendChange, maxTrendChange);

                                // 更新模拟流量
                                _simulatedFlow += _flowTrend * deltaTime;

                                // 限制在合理范围
                                _simulatedFlow = Math.Clamp(_simulatedFlow, targetFlow * 0.7, targetFlow * 1.3);
                                _simulatedFlow = Math.Max(0, _simulatedFlow);

                                baseFlow = _simulatedFlow;
                            }
                            InfoLog($"模拟模式获取基准质量流量: {baseFlow} g/min (密度: {currentDensity} g/cm³)");
                        }
                        else
                        {
                            throw new InvalidOperationException("设备未配置为ModbusTCP模式且非模拟模式");
                        }

                        //  通知UI：当前流量已更新
                        RaiseControlStateChanged("CurrentFlow", baseFlow);
                    }
                    catch (Exception ex)
                    { //  通知UI：命令执行异常
                        RaiseControlStateChanged("CommandState_获取基准流量", CommandExecutionState.Error,
                            new Dictionary<string, object> { ["ErrorMessage"] = ex.Message });
                        ErrorLog($"获取基准流量失败: {ex.Message}");
                        throw;
                    }

                    return new DeviceParameters
                    {
                        Variables = new ObservableCollection<ParameterBase>
        {
            new NumberParameter("BaseFlow", 0, MAX_FLOW_RATE, Math.Round(baseFlow, 2), "基准质量流量",            true, UnitMassFlow),
            new NumberParameter("CurrentDensity", MIN_DENSITY, MAX_DENSITY, Math.Round(currentDensity, 2), "当前液体密度", true, UnitDensity)
        }
                    };
                })
            });


            // 5. 设置液体密度命令
            Commands.Add(new DeviceCommand
            {
                Name = "设置液体密度",
                ImageLocation = "pack://siteoforigin:,,,/Resources/CommadIcon/density.png",
                HelpText = "单独设置液体密度参数，用于不同液体的切换",
                InputParameters = new DeviceParameters
                {
                    Variables = new ObservableCollection<ParameterBase>
        {
            new NumberParameter("Density", MIN_DENSITY, MAX_DENSITY, DEFAULT_WATER_DENSITY, "液体密度(g/cm³)")
            {
                HelpText = "常见液体密度：水=1.0，乙醇=0.789，导热油=0.8-0.9，甘油=1.26"
            }
        }
                },
                OutputParameters = new DeviceParameters
                {
                    Variables = new ObservableCollection<ParameterBase>
{
    new BooleanParameter("Success", false, "设置成功") { IsVisibleInVariableManager = true },
    new NumberParameter("SetDensity", MIN_DENSITY, MAX_DENSITY, 0, "设置的密度",      true, UnitDensity),
    new NumberParameter("PreviousDensity", MIN_DENSITY, MAX_DENSITY, 0, "之前的密度", true, UnitDensity)
}
                },
                Action = WrapAction("设置液体密度", async delegate (DeviceParameters parameters)
                {
                    //  1. 通知UI：开始执行
                    RaiseControlStateChanged("CommandState_设置液体密度", CommandExecutionState.Running);

                    double newDensity = parameters.GetValue<double>("Density");
                    double previousDensity;
                    bool success = false;

                    // 参数验证和限制
                    newDensity = Math.Max(MIN_DENSITY, Math.Min(MAX_DENSITY, newDensity));

                    try
                    {
                        lock (_densityLock)
                        {
                            previousDensity = _currentDensity;
                            _currentDensity = newDensity;
                        }

                        success = true;
                        InfoLog($"液体密度已更新: {previousDensity:F2} → {newDensity:F2} g/cm³");

                        //  2. 通知UI：密度已更新
                        RaiseControlStateChanged("Density", newDensity);

                    }
                    catch (Exception ex)
                    {
                        ErrorLog($"设置液体密度失败: {ex.Message}");

                        lock (_densityLock)
                        {
                            previousDensity = _currentDensity;
                        }

                        //  通知UI：命令执行异常
                        RaiseControlStateChanged("CommandState_设置液体密度", CommandExecutionState.Error,
                            new Dictionary<string, object> { ["ErrorMessage"] = ex.Message });

                        throw;
                    }

                    return new DeviceParameters
                    {
                        Variables = new ObservableCollection<ParameterBase>
{
    new BooleanParameter("Success", success, "设置成功") { IsVisibleInVariableManager = true },
    new NumberParameter("SetDensity", MIN_DENSITY, MAX_DENSITY, newDensity, "设置的密度",        true, UnitDensity),
    new NumberParameter("PreviousDensity", MIN_DENSITY, MAX_DENSITY, previousDensity, "之前的密度", true, UnitDensity)
}
                    };
                })
            });
        }

        #endregion

        #region IControllableDevice Implementation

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
                    InfoLog("密度修正ModbusTCP流量计没有活跃状态需要暂停");
                    return true;
                }
                InfoLog($"暂停密度修正ModbusTCP流量计的 {_activeStates.Count} 个活跃状态");
            }


            var pauseTasks = new List<Task<bool>>();
            DeviceActiveState[] statesToPause;

            lock (_statesLock)
            {
                statesToPause = _activeStates.ToArray();
            }

            foreach (var state in statesToPause)
            {
                pauseTasks.Add(PauseStateAsync(state));
            }

            try
            {
                var results = await Task.WhenAll(pauseTasks);
                bool allSuccess = results.All(r => r);
                InfoLog(allSuccess ? "密度修正ModbusTCP流量计所有活跃状态已暂停" : "密度修正ModbusTCP流量计部分活跃状态暂停失败");
                return allSuccess;
            }
            catch (Exception ex)
            {
                ErrorLog("密度修正ModbusTCP流量计暂停活跃状态异常", ex);
                return false;
            }
        }

        public virtual async Task<bool> ResumeAllPausedStatesAsync()
        {
            lock (_statesLock)
            {
                if (!_pausedStates.Any())
                {
                    InfoLog("密度修正ModbusTCP流量计没有暂停的状态需要恢复");
                    return true;
                }
                InfoLog($"恢复密度修正ModbusTCP流量计的 {_pausedStates.Count} 个暂停的状态");
            }

            var resumeTasks = new List<Task<bool>>();
            DeviceActiveState[] statesToResume;

            lock (_statesLock)
            {
                statesToResume = _pausedStates.ToArray();
            }

            foreach (var state in statesToResume)
            {
                resumeTasks.Add(ResumeStateAsync(state));
            }

            try
            {
                var results = await Task.WhenAll(resumeTasks);
                bool allSuccess = results.All(r => r);

                if (allSuccess)
                {
                }

                InfoLog(allSuccess ? "密度修正ModbusTCP流量计所有暂停状态已恢复" : "密度修正ModbusTCP流量计部分暂停状态恢复失败");
                return allSuccess;
            }
            catch (Exception ex)
            {
                ErrorLog("密度修正ModbusTCP流量计恢复暂停状态异常", ex);
                return false;
            }
        }

        public virtual async Task<bool> StopAllActiveStatesAsync()
        {
            lock (_statesLock)
            {
                if (!_activeStates.Any() && !_pausedStates.Any())
                {
                    InfoLog("密度修正ModbusTCP流量计没有活跃或暂停的状态需要停止");
                    return true;
                }
                InfoLog($"停止密度修正ModbusTCP流量计的 {_activeStates.Count} 个活跃状态和 {_pausedStates.Count} 个暂停状态");
            }


            var stopTasks = new List<Task<bool>>();
            DeviceActiveState[] allStates;

            lock (_statesLock)
            {
                allStates = _activeStates.Concat(_pausedStates).ToArray();
            }

            foreach (var state in allStates)
            {
                stopTasks.Add(StopStateAsync(state));
            }

            try
            {
                var results = await Task.WhenAll(stopTasks);
                bool allSuccess = results.All(r => r);

                lock (_statesLock)
                {
                    _activeStates.Clear();
                    _pausedStates.Clear();
                }

                InfoLog(allSuccess ? "密度修正ModbusTCP流量计所有状态已停止" : "密度修正ModbusTCP流量计部分状态停止失败");
                return allSuccess;
            }
            catch (Exception ex)
            {
                ErrorLog("密度修正ModbusTCP流量计停止状态异常", ex);
                return false;
            }
        }

        #endregion

        #region IFlowLifecycleAware Implementation

        public virtual async Task<bool> OnFlowStartedAsync(FlowStartContext context)
        {
            try
            {
                InfoLog($"密度修正ModbusTCP流量计流程开始: {context.FlowName}");

                lock (_statesLock)
                {
                    _activeStates.Clear();
                    _pausedStates.Clear();
                }

                if (!IsConnected)
                {
                    WarnLog("密度修正ModbusTCP流量计设备未连接，但流程已开始");
                }

                // 启动流量轮询
                await StartCurrentFlowPollingAsync();

                InfoLog("密度修正ModbusTCP流量计设备已准备好执行流程");
                return true;
            }
            catch (Exception ex)
            {
                ErrorLog("密度修正ModbusTCP流量计流程开始处理失败", ex);
                return false;
            }
        }

        public virtual async Task<bool> OnFlowCompletedAsync(FlowCompletionContext context)
        {
            try
            {
                InfoLog($"密度修正ModbusTCP流量计流程完成: {context.FlowName}, 成功: {context.IsSuccessful}");
                //StopAutoControl();
                await StopCurrentFlowPollingAsync();
                await StopAllActiveStatesAsync();
                InfoLog("密度修正ModbusTCP流量计流程完成处理结束");
                return true;
            }
            catch (Exception ex)
            {
                ErrorLog("密度修正ModbusTCP流量计流程完成处理失败", ex);
                return false;
            }
        }

        public virtual async Task<bool> OnFlowFailedAsync(FlowFailureContext context)
        {
            try
            {
                ErrorLog($"密度修正ModbusTCP流量计流程失败: {context.FlowName}, 错误: {context.ErrorMessage}");
                await StopCurrentFlowPollingAsync();
                await StopAllActiveStatesAsync();
                InfoLog("密度修正ModbusTCP流量计流程失败处理完成");
                return true;
            }
            catch (Exception ex)
            {
                ErrorLog("密度修正ModbusTCP流量计流程失败处理异常", ex);
                return false;
            }
        }

        #endregion

        #region 状态管理内部方法

        protected void AddActiveState(string stateName, string activateCommand, string deactivateCommand,
            string pauseCommand = null, string resumeCommand = null, object stateData = null)
        {
            lock (_statesLock)
            {
                var existing = _activeStates.FirstOrDefault(s => s.StateName == stateName);
                if (existing != null)
                {
                    existing.ActivatedTime = DateTime.Now;
                    existing.StateData = stateData;
                    return;
                }

                var newState = new DeviceActiveState
                {
                    StateName = stateName,
                    ActivateCommand = activateCommand,
                    DeactivateCommand = deactivateCommand,
                    PauseCommand = pauseCommand ?? deactivateCommand,
                    ResumeCommand = resumeCommand ?? activateCommand,
                    ActivatedTime = DateTime.Now,
                    IsPaused = false,
                    StateData = stateData
                };

                _activeStates.Add(newState);
                InfoLog($"密度修正ModbusTCP流量计添加活跃状态: {stateName}");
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
                    InfoLog($"密度修正ModbusTCP流量计移除活跃状态: {stateName}");
                }

                var pausedState = _pausedStates.FirstOrDefault(s => s.StateName == stateName);
                if (pausedState != null)
                {
                    _pausedStates.Remove(pausedState);
                    InfoLog($"密度修正ModbusTCP流量计移除暂停状态: {stateName}");
                }
            }

            StateChanged?.Invoke(this, new DeviceStateChangedEventArgs
            {
                StateName = stateName,
                IsActive = false,
                Timestamp = DateTime.Now
            });
        }

        private async Task<bool> PauseStateAsync(DeviceActiveState state)
        {
            try
            {
                InfoLog($"暂停密度修正ModbusTCP流量计状态: {state.StateName}");

                if (!string.IsNullOrEmpty(state.PauseCommand))
                {
                    await ExecuteDeviceCommandByNameAsync(state.PauseCommand);
                }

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
                ErrorLog($"密度修正ModbusTCP流量计暂停状态失败: {state.StateName}", ex);
                return false;
            }
        }

        private async Task<bool> ResumeStateAsync(DeviceActiveState state)
        {
            try
            {
                InfoLog($"恢复密度修正ModbusTCP流量计状态: {state.StateName}");

                if (!string.IsNullOrEmpty(state.ResumeCommand))
                {
                    var resumeParams = new DeviceParameters();
                    if (state.StateData != null)
                    {
                        // 处理包含密度信息的状态数据
                        if (state.StateData is double flow)
                        {
                            resumeParams.Variables.Add(new NumberParameter("TargetFlow", 0, MAX_FLOW_RATE, flow, "目标流量"));
                            double currentDensity;
                            lock (_densityLock)
                            {
                                currentDensity = _currentDensity;
                            }
                            resumeParams.Variables.Add(new NumberParameter("Density", MIN_DENSITY, MAX_DENSITY, currentDensity, "液体密度"));
                            resumeParams.Variables.Add(new BooleanParameter("EnableAutoControl", true, "启用密度修正防超调智能控制"));
                        }
                        else if (state.StateData.GetType().GetProperty("targetFlow") != null)
                        {
                            // 处理匿名对象包含targetFlow和density
                            var data = state.StateData;
                            var targetFlowProp = data.GetType().GetProperty("targetFlow");
                            var densityProp = data.GetType().GetProperty("density");

                            if (targetFlowProp != null && densityProp != null)
                            {
                                var targetFlow = (double)targetFlowProp.GetValue(data);
                                var density = (double)densityProp.GetValue(data);

                                resumeParams.Variables.Add(new NumberParameter("TargetFlow", 0, MAX_FLOW_RATE, targetFlow, "目标流量"));
                                resumeParams.Variables.Add(new NumberParameter("Density", MIN_DENSITY, MAX_DENSITY, density, "液体密度"));
                                resumeParams.Variables.Add(new BooleanParameter("EnableAutoControl", true, "启用密度修正防超调智能控制"));
                            }
                        }
                    }
                    await ExecuteDeviceCommandByNameAsync(state.ResumeCommand, resumeParams);
                }

                lock (_statesLock)
                {
                    _pausedStates.Remove(state);
                    state.IsPaused = false;
                    state.ActivatedTime = DateTime.Now;
                    _activeStates.Add(state);
                }

                return true;
            }
            catch (Exception ex)
            {
                ErrorLog($"密度修正ModbusTCP流量计恢复状态失败: {state.StateName}", ex);
                return false;
            }
        }

        private async Task<bool> StopStateAsync(DeviceActiveState state)
        {
            try
            {
                InfoLog($"停止密度修正ModbusTCP流量计状态: {state.StateName}");

                if (!string.IsNullOrEmpty(state.DeactivateCommand))
                {
                    await ExecuteDeviceCommandByNameAsync(state.DeactivateCommand);
                }

                return true;
            }
            catch (Exception ex)
            {
                ErrorLog($"密度修正ModbusTCP流量计停止状态失败: {state.StateName}", ex);
                return false;
            }
        }

        private async Task ExecuteDeviceCommandByNameAsync(string commandName, DeviceParameters parameters = null)
        {
            var command = Commands?.FirstOrDefault(c => c.Name == commandName);
            if (command?.Action != null)
            {
                var inputParams = parameters ?? new DeviceParameters();
                await Task.Run(() => command.Action(inputParams));
                InfoLog($"密度修正ModbusTCP流量计执行命令: {commandName}");
            }
            else
            {
                WarnLog($"密度修正ModbusTCP流量计未找到命令: {commandName}");
            }
        }

        #endregion

        #region 基类重写方法

        public override void Initialize()
        {

            try
            {
                base.Initialize();

                lock (_stateLock)
                {
                    _currentFlow = 0;
                    _targetFlow = 0;
                }

                lock (_densityLock)
                {
                    _currentDensity = DEFAULT_WATER_DENSITY;
                }

                lock (_statesLock)
                {
                    _activeStates.Clear();
                    _pausedStates.Clear();
                }


                InfoLog("密度修正ModbusTCP流量计设备初始化完成");
            }
            catch (Exception ex)
            {
                ErrorLog("密度修正ModbusTCP流量计设备初始化失败", ex);
                throw;
            }
        }

        public override void Shutdown()
        {

            try
            {

                var stopTask = StopAllActiveStatesAsync();
                stopTask.Wait(TimeSpan.FromSeconds(5));

                lock (_stateLock)
                {
                    _currentFlow = 0;
                    _targetFlow = 0;
                }

                lock (_densityLock)
                {
                    _currentDensity = DEFAULT_WATER_DENSITY;
                }


                base.Shutdown();
                InfoLog("密度修正ModbusTCP流量计设备关闭完成");
            }
            catch (Exception ex)
            {
                ErrorLog("密度修正ModbusTCP流量计设备关闭失败", ex);
                throw;
            }
        }

        protected override async Task<bool> OnConnectAsync()
        {
            InfoLog("密度修正ModbusTCP流量计连接");
            await Task.Delay(100);
            return true;
        }

        protected override async Task<bool> OnDisconnectAsync()
        {
            InfoLog("密度修正ModbusTCP流量计断开连接");
            await StopAllActiveStatesAsync();
            await Task.Delay(100);
            return true;
        }

        protected override async Task<bool> OnCheckConnectionAsync()
        {
            await Task.Delay(50);
            return true;
        }

        #endregion

        private Func<DeviceParameters, DeviceParameters> WrapAction(string commandName, Func<DeviceParameters, Task<DeviceParameters>> innerAsync)
        {
            return (DeviceParameters parameters) =>
            {
                _logger.LogInformation($"[密度修正ModbusTCP流量计命令-开始] Device={Name} Command={commandName}");

                var sw = Stopwatch.StartNew();
                try
                {
                    var output = innerAsync(parameters).GetAwaiter().GetResult();
                    sw.Stop();

                    _logger.LogInformation($"[密度修正ModbusTCP流量计命令-完成] Device={Name} Command={commandName} DurationMs={sw.ElapsedMilliseconds}");
                    return output;
                }
                catch (Exception ex)
                {
                    sw.Stop();
                    _logger.LogError(ex, $"[密度修正ModbusTCP流量计命令-异常] Device={Name} Command={commandName} DurationMs={sw.ElapsedMilliseconds}");
                    throw new DeviceCommandExecutionException(Name, commandName, ex.Message, ex);
                }
            };
        }

        public void Dispose()
        {
            try
            {
                Shutdown();
                _logger.LogInformation("[{DeviceName}] 资源已释放", Name);
            }
            catch (Exception ex)
            {
                _logger.LogError(ex, "[{DeviceName}] 释放资源异常", Name);
            }
        }

        #region 当前流量轮询

        private async Task StartCurrentFlowPollingAsync()
        {
            InfoLog("启动流量轮询任务");
            try
            {
                if (!_currentFlowPollingTask?.IsCompleted ?? false)
                {
                    InfoLog("已有流量轮询任务，先停止");
                    await StopCurrentFlowPollingAsync();
                }

                _flowPollingTaskCts = new CancellationTokenSource();
                _currentFlowPollingTask = Task.Run(async () => await CurrentFlowPollingAsync(_flowPollingTaskCts.Token), _flowPollingTaskCts.Token);

                InfoLog("流量轮询已启动");
            }
            catch (Exception e)
            {
                ErrorLog("流量轮询启动失败", e);
            }
        }

        private async Task CurrentFlowPollingAsync(CancellationToken token)
        {
            InfoLog("当前流量轮询任务已启动");

            while (!token.IsCancellationRequested)
            {
                try
                {
                    ComId = Parameters.GetValue<string>("DeviceId");
                    double flowValue = 0;
                    bool changed = false;

                    if (IsSimulationMode)
                    {
                        Random random = new Random();
                        flowValue = random.NextDouble() + 10;
                    }
                    else if (ConnectionManager != null && DeviceConnectionConfig.CommunicationMode == CommunicationMode.ModbusTcp)
                    {
                        flowValue = await ConnectionManager.ReadAsync<double>(ComId, "_FT0101_g_m");
                    }
                    else
                    {
                        return;
                    }

                    lock (_stateLock)
                    {
                        if (_currentFlow != flowValue)
                        {
                            _currentFlow = flowValue;
                            changed = true;
                        }
                    }
                    // 更新UI界面
                    if (changed)
                    {
                        RaiseControlStateChanged("CurrentFlow", flowValue);
                    }
                    // 等待
                    await Task.Delay(1000, token);
                }
                catch(OperationCanceledException)
                {
                    InfoLog("当前流量轮询任务已取消");
                    break;
                }
                catch (Exception e)
                {
                    ErrorLog("当前流量轮询任务异常", e);

                    try
                    {
                        await Task.Delay(1000, token); // 发生异常，等待一段时间再进行轮询
                    }
                    catch (OperationCanceledException)
                    {
                        break; // 操作取消，结束轮询
                    }
                }
            }

            InfoLog("当前流量轮询任务已退出");
        }

        private async Task StopCurrentFlowPollingAsync()
        {
            try
            {
                if (_flowPollingTaskCts != null)
                {
                    InfoLog("正在停止流量轮询");
                    _flowPollingTaskCts.Cancel();
                    try
                    {
                        if (_currentFlowPollingTask != null)
                        {
                            // 等待任务结束
                            await _currentFlowPollingTask.WaitAsync(TimeSpan.FromSeconds(2));
                        }
                    }
                    catch (TimeoutException)
                    {
                        // 轮询 2 秒内没停下来：它还会继续读设备，记下来便于排查
                        WarnLog("流量轮询 2 秒内没有停下来");
                    }
                    catch (Exception) { }   // 轮询任务被取消或自身出错：已经停了，不用管

                    _flowPollingTaskCts.Dispose();
                    _flowPollingTaskCts = null;
                    _currentFlowPollingTask = null;
                    InfoLog("流量轮询已停止");
                }
            }
            catch (Exception e)
            {
                ErrorLog("停止轮询失败",e);
            }
        }

        #endregion
    }
}