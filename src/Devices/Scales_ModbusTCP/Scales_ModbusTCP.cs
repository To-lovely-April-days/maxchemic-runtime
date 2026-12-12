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

namespace Scales_ModbusTCP
{
    /// <summary>
    /// 天平 (ModbusTCP)：读称重、累计、全部数据。
    ///
    /// 称重反馈加料不在这个驱动里了（2026-12-12）：原来的「设置目标流量」「停止流量控制」「获取流量控制状态」三条指令
    /// 和背后的重量拟合流量、三档等待、防超调 PID、自动控制定时器已经从这里拿走；这个驱动不再往泵上写任何东西。
    /// 防超调 PID 原样搬到了 Runtime（MaxChemical.Runtime.Core/Loops/FeedPidAlgorithm.cs），是控制回路的一种算法（回路面板里选「防超调」）。
    /// 注意：这个驱动不发读数（见下面的说明），回路测不了它。称重反馈加料要用「电子秤」（DigitalScale_ModbusTCP）那个设备：
    /// 回路测「当前重量的变化速度」，调泵。旧代码在 git 历史里。
    /// </summary>
    [Export(typeof(IDevice))]
    public class Scales_ModbusTCP : Device, IControllableDevice, IFlowLifecycleAware, IDeviceUIInteraction
    {
        private readonly ILogService _logger;
        private readonly object _stateLock = new object();

        // 注意:本驱动的模拟读值路径有副作用(按「约 3 秒一次」的调用间隔假设扣重/累计),
        // 不能声明 CollectableParameters 提频调用;电子秤自动采集由 DigitalScale_ModbusTCP 承担。

        // 天平基础数据缓存
        private readonly Dictionary<string, double> _scaleData = new Dictionary<string, double>();

        // *** 密度参数 ***
        private double _currentDensity = 1.0;
        private readonly object _densityLock = new object();
        private const double DEFAULT_WATER_DENSITY = 1.0;
        private const double MIN_DENSITY = 0.1;
        private const double MAX_DENSITY = 2.0;

        // *** 状态跟踪 ***
        private readonly List<DeviceActiveState> _activeStates = new List<DeviceActiveState>();
        private readonly List<DeviceActiveState> _pausedStates = new List<DeviceActiveState>();
        private readonly object _statesLock = new object();

        // *** UI 事件 ***
        public event EventHandler<DeviceControlStateChangedEventArgs> ControlStateChanged;

        // *** 模拟用 ***
        private double _simulatedWeight = 5000.0;   // 模拟初始重量 5000g

        #region IDeviceUIInteraction 实现

        public async Task<CommandExecutionResult> ExecuteUICommandAsync(
            string commandName,
            Dictionary<string, object> parameters = null)
        {
            try
            {
                InfoLog($"收到UI命令: {commandName}");
                var command = Commands?.FirstOrDefault(c => c.Name == commandName);
                if (command?.Action == null)
                    return new CommandExecutionResult { Success = false, Message = $"未找到命令: {commandName}" };

                var deviceParams = ConvertToDeviceParameters(parameters, command.InputParameters);
                var outputParams = await Task.Run(() => command.Action(deviceParams));
                return ConvertToCommandResult(outputParams, commandName);
            }
            catch (Exception ex)
            {
                ErrorLog($"执行UI命令失败: {commandName}", ex);
                return new CommandExecutionResult { Success = false, Message = ex.Message, Exception = ex };
            }
        }

        public override DeviceState GetCurrentState()
        {
            double currentDensity;
            lock (_densityLock) { currentDensity = _currentDensity; }

            return new DeviceState
            {
                States = new Dictionary<string, object>
                {
                    ["Density"] = currentDensity,
                    ["ComId"] = this.ComId
                }
            };
        }

        #endregion

        #region 参数转换辅助方法

        private DeviceParameters ConvertToDeviceParameters(
            Dictionary<string, object> inputDict,
            DeviceParameters template)
        {
            var result = new DeviceParameters();
            if (inputDict == null || template?.Variables == null) return result;

            foreach (var templateParam in template.Variables)
            {
                if (!inputDict.ContainsKey(templateParam.Name))
                {
                    result.Variables.Add(templateParam.Clone() as ParameterBase);
                    continue;
                }

                var value = inputDict[templateParam.Name];
                if (templateParam is NumberParameter numParam)
                    result.Variables.Add(new NumberParameter(numParam.Name, numParam.MinValue, numParam.MaxValue,
                        Convert.ToDouble(value), numParam.HelpText));
                else if (templateParam is BooleanParameter boolParam)
                    result.Variables.Add(new BooleanParameter(boolParam.Name, Convert.ToBoolean(value), boolParam.HelpText));
                else if (templateParam is StringParameter strParam)
                    result.Variables.Add(new StringParameter(strParam.Name, value?.ToString() ?? "", strParam.HelpText));
            }
            return result;
        }

        private CommandExecutionResult ConvertToCommandResult(DeviceParameters outputParams, string commandName)
        {
            var success = false;
            var outputData = new Dictionary<string, object>();

            if (outputParams?.Variables != null)
            {
                foreach (var param in outputParams.Variables)
                {
                    outputData[param.Name] = param.Value;
                    if (param.Name == "Success" && param is BooleanParameter bp)
                        success = (bool)bp.Value;
                }
            }

            return new CommandExecutionResult
            {
                Success = success,
                Message = success ? $"{commandName} 执行成功" : $"{commandName} 执行失败",
                OutputData = outputData
            };
        }

        #endregion

        #region UI 状态通知

        private void RaiseControlStateChanged(string stateName, object stateValue,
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

        #endregion

        #region 重量数据读取

        /// <summary>
        /// 读取天平当前重量（g）
        /// </summary>
        private async Task<double> ReadCurrentWeightAsync()
        {
            try
            {
                if (DeviceConnectionConfig.CommunicationMode == CommunicationMode.ModbusTcp
                    && ConnectionManager != null && !IsSimulationMode)
                {
                    return await ConnectionManager.ReadAsync<double>(ComId, $"_{ComId}_g");
                }
                else if (IsSimulationMode)
                {
                    // 模拟：重量在原地带一点噪声（这个驱动不再管泵，不知道泵速，不再按泵速往下扣）
                    lock (_stateLock)
                    {
                        var rng = new Random();
                        double noise = (rng.NextDouble() - 0.5) * 0.4; // ±0.2g 噪声

                        _simulatedWeight = Math.Max(0, _simulatedWeight + noise);
                        return _simulatedWeight;
                    }
                }
                else
                {
                    throw new InvalidOperationException("设备未配置为有效的通信模式");
                }
            }
            catch (Exception ex)
            {
                ErrorLog($"读取重量失败: {ex.Message}");
                throw;
            }
        }

        #endregion

        #region 构造函数与命令初始化

        public Scales_ModbusTCP()
        {
            _logger = LogManager.GetLogger<Scales_ModbusTCP>();

            Name = "天平";
            Manufacturer = "ModbusTCP天平";
            Category = DeviceCategories.Sensors;
            ComId = "S0101";

            ConnectionManager = DeviceConnectionManagerFactory.GetInstance();

            AllowedRegions = new List<RegionType>
            {
                RegionType.Feed, RegionType.PreHeat, RegionType.Reaction,
                RegionType.Quench, RegionType.PostProcess
            };

            ImageLocation = "pack://siteoforigin:,,,/Resources/DeviceIcon/Scale.png";

            Parameters.Variables.Add(new StringParameter("DeviceId", "S0101")
            {
                Options = new ObservableCollection<string> { "S0101", "S0111", "S0121" },
                HelpText = "ModbusTCP天平设备ID"
            });

            InitializeCommands();
            // 这几条单读的，读回来的东西「天平全部数据」里都有：收起来，指令库里只留全读的（Device.FoldReadsInto），老流程不受影响
            FoldReadsInto("天平全部数据", "获取天平称重", "获取天平累计");
        }

        private void InitializeCommands()
        {
            // ── 1. 获取天平称重（保留原有）──
            Commands.Add(new DeviceCommand
            {
                Name = "获取天平称重",
                ImageLocation = "pack://siteoforigin:,,,/Resources/CommadIcon/weight.png",
                HelpText = "读取天平当前称重值",
                InputParameters = new DeviceParameters(),
                OutputParameters = new DeviceParameters
                {
                    Variables = new ObservableCollection<ParameterBase>
                    {
                        new StringParameter("ScaleId", "", "天平ID")                           { IsVisibleInVariableManager = true },
                        new NumberParameter("Weight", 0, 10000, 0, "称重值(g)")                { IsVisibleInVariableManager = true },
                        new BooleanParameter("Success", false, "读取成功")                     { IsVisibleInVariableManager = true }
                    }
                },
                Action = WrapAction("获取天平称重", async delegate (DeviceParameters parameters)
                {
                    ComId = Parameters.GetValue<string>("DeviceId");
                    double weight = 0;
                    bool success = false;

                    try
                    {
                        weight = await ReadCurrentWeightAsync();
                        success = true;
                        InfoLog($"天平 {ComId} 称重: {weight:F3}g");
                    }
                    catch (Exception ex)
                    {
                        ErrorLog($"读取天平称重失败: {ex.Message}");
                    }

                    return new DeviceParameters
                    {
                        Variables = new ObservableCollection<ParameterBase>
                        {
                            new StringParameter("ScaleId", ComId, "天平ID")                         { IsVisibleInVariableManager = true },
                            new NumberParameter("Weight", 0, 10000, Math.Round(weight, 3), "称重值(g)") { IsVisibleInVariableManager = true },
                            new BooleanParameter("Success", success, "读取成功")                     { IsVisibleInVariableManager = true }
                        }
                    };
                })
            });

            // ── 2. 获取天平累计（保留原有）──
            Commands.Add(new DeviceCommand
            {
                Name = "获取天平累计",
                ImageLocation = "pack://siteoforigin:,,,/Resources/CommadIcon/cumulative.png",
                HelpText = "读取天平累计值",
                InputParameters = new DeviceParameters(),
                OutputParameters = new DeviceParameters
                {
                    Variables = new ObservableCollection<ParameterBase>
                    {
                        new StringParameter("ScaleId", "", "天平ID")                               { IsVisibleInVariableManager = true },
                        new NumberParameter("CumulativeWeight", 0, 100000, 0, "累计值(g)")         { IsVisibleInVariableManager = true },
                        new BooleanParameter("Success", false, "读取成功")                         { IsVisibleInVariableManager = true }
                    }
                },
                Action = WrapAction("获取天平累计", async delegate (DeviceParameters parameters)
                {
                    ComId = Parameters.GetValue<string>("DeviceId");
                    double cumulative = 0;
                    bool success = false;

                    try
                    {
                        if (DeviceConnectionConfig.CommunicationMode == CommunicationMode.ModbusTcp
                            && ConnectionManager != null && !IsSimulationMode)
                        {
                            cumulative = await ConnectionManager.ReadAsync<double>(ComId, $"_{ComId}_Add_g");
                            success = true;
                        }
                        else if (IsSimulationMode)
                        {
                            lock (_stateLock)
                            {
                                string key = $"{ComId}_cumulative";
                                _scaleData[key] = _scaleData.ContainsKey(key)
                                    ? _scaleData[key] + new Random().NextDouble() * 10
                                    : 100 + new Random().NextDouble() * 5000;
                                cumulative = _scaleData[key];
                            }
                            success = true;
                        }
                        else throw new InvalidOperationException("设备未配置为有效通信模式");

                        InfoLog($"天平 {ComId} 累计: {cumulative:F3}g");
                    }
                    catch (Exception ex) { ErrorLog($"读取天平累计失败: {ex.Message}"); }

                    return new DeviceParameters
                    {
                        Variables = new ObservableCollection<ParameterBase>
                        {
                            new StringParameter("ScaleId", ComId, "天平ID")                                          { IsVisibleInVariableManager = true },
                            new NumberParameter("CumulativeWeight", 0, 100000, Math.Round(cumulative, 3), "累计值(g)") { IsVisibleInVariableManager = true },
                            new BooleanParameter("Success", success, "读取成功")                                      { IsVisibleInVariableManager = true }
                        }
                    };
                })
            });

            // ── 3. 天平全部数据（保留原有）──
            Commands.Add(new DeviceCommand
            {
                Name = "天平全部数据",
                ImageLocation = "pack://siteoforigin:,,,/Resources/CommadIcon/scale_all.png",
                HelpText = "一次性读取称重值和累计值",
                InputParameters = new DeviceParameters(),
                OutputParameters = new DeviceParameters
                {
                    Variables = new ObservableCollection<ParameterBase>
                    {
                        new StringParameter("ScaleId", "", "天平ID")                               { IsVisibleInVariableManager = true },
                        new NumberParameter("Weight", 0, 10000, 0, "称重值(g)")                    { IsVisibleInVariableManager = true },
                        new NumberParameter("CumulativeWeight", 0, 100000, 0, "累计值(g)")         { IsVisibleInVariableManager = true },
                        new BooleanParameter("Success", false, "读取成功")                         { IsVisibleInVariableManager = true }
                    }
                },
                Action = WrapAction("天平全部数据", async delegate (DeviceParameters parameters)
                {
                    ComId = Parameters.GetValue<string>("DeviceId");
                    double weight = 0, cumulative = 0;
                    bool success = false;

                    try
                    {
                        if (DeviceConnectionConfig.CommunicationMode == CommunicationMode.ModbusTcp
                            && ConnectionManager != null && !IsSimulationMode)
                        {
                            var wTask = ConnectionManager.ReadAsync<double>(ComId, $"_{ComId}_g");
                            var cTask = ConnectionManager.ReadAsync<double>(ComId, $"_{ComId}_Add_g");
                            await Task.WhenAll(wTask, cTask);
                            weight = await wTask;
                            cumulative = await cTask;
                            success = true;
                        }
                        else if (IsSimulationMode)
                        {
                            weight = await ReadCurrentWeightAsync();
                            lock (_stateLock)
                            {
                                string key = $"{ComId}_cumulative";
                                _scaleData[key] = _scaleData.ContainsKey(key)
                                    ? _scaleData[key] + weight * 0.1
                                    : 100 + new Random().NextDouble() * 5000;
                                cumulative = _scaleData[key];
                            }
                            success = true;
                        }
                        else throw new InvalidOperationException("设备未配置为有效通信模式");

                        InfoLog($"天平 {ComId} 全量: 称重={weight:F3}g 累计={cumulative:F3}g");
                    }
                    catch (Exception ex) { ErrorLog($"读取天平全量失败: {ex.Message}"); }

                    return new DeviceParameters
                    {
                        Variables = new ObservableCollection<ParameterBase>
                        {
                            new StringParameter("ScaleId", ComId, "天平ID")                                           { IsVisibleInVariableManager = true },
                            new NumberParameter("Weight", 0, 10000, Math.Round(weight, 3), "称重值(g)")                { IsVisibleInVariableManager = true },
                            new NumberParameter("CumulativeWeight", 0, 100000, Math.Round(cumulative, 3), "累计值(g)") { IsVisibleInVariableManager = true },
                            new BooleanParameter("Success", success, "读取成功")                                       { IsVisibleInVariableManager = true }
                        }
                    };
                })
            });
        }

        #endregion

        #region IControllableDevice 实现

        public List<DeviceActiveState> ActiveStates
        {
            get { lock (_statesLock) { return new List<DeviceActiveState>(_activeStates); } }
        }

        public event EventHandler<DeviceStateChangedEventArgs> StateChanged;

        public virtual async Task<bool> PauseAllActiveStatesAsync()
        {
            lock (_statesLock)
            {
                if (!_activeStates.Any()) { InfoLog("天平没有活跃状态"); return true; }
            }


            lock (_statesLock)
            {
                foreach (var s in _activeStates.ToArray())
                {
                    _activeStates.Remove(s);
                    s.IsPaused = true;
                    _pausedStates.Add(s);
                }
            }
            InfoLog("天平所有活跃状态已暂停");
            return true;
        }

        public virtual async Task<bool> ResumeAllPausedStatesAsync()
        {
            lock (_statesLock)
            {
                if (!_pausedStates.Any()) { InfoLog("天平没有暂停状态"); return true; }
            }

            lock (_statesLock)
            {
                foreach (var s in _pausedStates.ToArray())
                {
                    _pausedStates.Remove(s);
                    s.IsPaused = false;
                    s.ActivatedTime = DateTime.Now;
                    _activeStates.Add(s);
                }
            }

            InfoLog("天平所有暂停状态已恢复");
            return true;
        }

        public virtual async Task<bool> StopAllActiveStatesAsync()
        {
            lock (_statesLock)
            {
                _activeStates.Clear();
                _pausedStates.Clear();
            }
            InfoLog("天平所有状态已停止");
            return true;
        }

        #endregion

        #region IFlowLifecycleAware 实现

        public virtual async Task<bool> OnFlowStartedAsync(FlowStartContext context)
        {
            try
            {
                InfoLog($"天平流程开始: {context.FlowName}");
                lock (_statesLock) { _activeStates.Clear(); _pausedStates.Clear(); }
                lock (_stateLock) { _scaleData.Clear(); }
                return true;
            }
            catch (Exception ex) { ErrorLog("天平流程开始处理失败", ex); return false; }
        }

        public virtual async Task<bool> OnFlowCompletedAsync(FlowCompletionContext context)
        {
            try
            {
                InfoLog($"天平流程完成: {context.FlowName}");
                await StopAllActiveStatesAsync();
                return true;
            }
            catch (Exception ex) { ErrorLog("天平流程完成处理失败", ex); return false; }
        }

        public virtual async Task<bool> OnFlowFailedAsync(FlowFailureContext context)
        {
            try
            {
                ErrorLog($"天平流程失败: {context.FlowName} - {context.ErrorMessage}");
                await StopAllActiveStatesAsync();
                return true;
            }
            catch (Exception ex) { ErrorLog("天平流程失败处理异常", ex); return false; }
        }

        #endregion

        #region 状态管理

        protected void AddActiveState(string stateName, string activateCommand, string deactivateCommand,
            string pauseCommand = null, string resumeCommand = null, object stateData = null)
        {
            lock (_statesLock)
            {
                var existing = _activeStates.FirstOrDefault(s => s.StateName == stateName);
                if (existing != null) { existing.ActivatedTime = DateTime.Now; existing.StateData = stateData; return; }

                _activeStates.Add(new DeviceActiveState
                {
                    StateName = stateName,
                    ActivateCommand = activateCommand,
                    DeactivateCommand = deactivateCommand,
                    PauseCommand = pauseCommand ?? deactivateCommand,
                    ResumeCommand = resumeCommand ?? activateCommand,
                    ActivatedTime = DateTime.Now,
                    IsPaused = false,
                    StateData = stateData
                });
            }
            StateChanged?.Invoke(this, new DeviceStateChangedEventArgs
            { StateName = stateName, IsActive = true, Timestamp = DateTime.Now });
        }

        protected void RemoveActiveState(string stateName)
        {
            lock (_statesLock)
            {
                var s = _activeStates.FirstOrDefault(x => x.StateName == stateName);
                if (s != null) _activeStates.Remove(s);
                var ps = _pausedStates.FirstOrDefault(x => x.StateName == stateName);
                if (ps != null) _pausedStates.Remove(ps);
            }
            StateChanged?.Invoke(this, new DeviceStateChangedEventArgs
            { StateName = stateName, IsActive = false, Timestamp = DateTime.Now });
        }

        #endregion

        #region 基类重写

        public override void Initialize()
        {
            try
            {
                base.Initialize();
                lock (_stateLock) { _scaleData.Clear(); }
                lock (_statesLock) { _activeStates.Clear(); _pausedStates.Clear(); }
                lock (_densityLock) { _currentDensity = DEFAULT_WATER_DENSITY; }
                InfoLog("天平设备初始化完成");
            }
            catch (Exception ex) { ErrorLog("天平初始化失败", ex); throw; }
        }

        public override void Shutdown()
        {
            try
            {
                StopAllActiveStatesAsync().Wait(TimeSpan.FromSeconds(5));
                base.Shutdown();
                InfoLog("天平设备关闭完成");
            }
            catch (Exception ex) { ErrorLog("天平关闭失败", ex); throw; }
        }

        protected override async Task<bool> OnConnectAsync()
        {
            InfoLog("天平连接");
            await Task.Delay(100);
            return true;
        }

        protected override async Task<bool> OnDisconnectAsync()
        {
            InfoLog("天平断开连接");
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

        private Func<DeviceParameters, DeviceParameters> WrapAction(
            string commandName,
            Func<DeviceParameters, Task<DeviceParameters>> innerAsync)
            => WrapCommand(_logger, "[天平命令", commandName, innerAsync);
    }
}