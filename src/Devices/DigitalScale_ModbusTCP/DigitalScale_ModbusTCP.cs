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
    /// <summary>
    /// 电子秤驱动：读当前重量和累计重量，去皮、换单位，手动的「定时计量验证」。
    ///
    /// 流速闭环控制不在这个驱动里了（2026-12-12）：原来的「设置目标流速」「停止流速控制」「获取流速控制状态」三条指令，
    /// 和它们背后自己写的 MPC、卡尔曼观测器、自动物理标定已经删掉；这个驱动不再往泵上写任何东西。
    /// 以后要按重量反馈控制进料流速，用 Runtime 的控制回路做（docs/architecture/回路MPC设计.md）。
    /// 回路要测的「流速」不用这个驱动发：回路上选「测当前重量的变化速度」，Runtime 从重量算出每分钟少多少克（文档 8.7 节）。
    /// 原来在真设备上调出来的那些参数和规则整理在文档 8.5 节。旧代码在 git 历史里。
    /// </summary>
    [Export(typeof(IDevice))]
    public class DigitalScale_ModbusTCP : Device, IDeviceUIInteraction, IControllableDevice, IFlowLifecycleAware
    {

        private readonly ILogService _logger;

        /// <summary>可监控参数白名单:声明了的才出现在监控界面并被自动采集,
        /// 其余输出参数(状态/回显/上下限等)不进入监控体系;取数复用既有读命令。</summary>
        public override IReadOnlyList<CollectableParameter> CollectableParameters { get; } = new[]
        {
            new CollectableParameter("CurrentWeight", "当前重量", "g", source: "获取称重值", isKey: true),
            new CollectableParameter("TotalWeight", "累计重量", "g", source: "获取称重值"),
        };

        private const string UnitGram = "g";
        private const string UnitFlowRate = "g/min";
        private const string UnitTimeSec = "s";

        #region ── 基础状态字段 ───────────────────────────────────────

        private double _currentWeight = 0.0;
        private double _totalWeight = 0.0;
        private double _tareWeight = 0.0;
        private double _initialTotalWeight = 0.0;
        private string _currentUnit = "g";
        private bool _isTared = false;
        private bool _isPoweredOn = false;
        private readonly object _stateLock = new object();

        // ─────────── 模拟模式:持续减重(料瓶被进料泵抽取) ───────────
        private const double SimInitialWeightG = 5000.0;   // 料瓶初始重量(g)
        private const double SimDemoDrainGPerMin = 5.0;    // 保底消耗速率(g/min),保证读数"一直减少"
        private DateTime _lastSimDepleteTime = DateTime.Now;

        private readonly List<DeviceActiveState> _activeStates = new List<DeviceActiveState>();
        private readonly List<DeviceActiveState> _pausedStates = new List<DeviceActiveState>();
        private readonly object _statesLock = new object();

        private string _scaleId = "S0101";
        private CancellationTokenSource _statusPollingCts;
        private Task _statusPollingTask;
        private const int WEIGHT_POLLING_MS = 500;

        #endregion

        #region ── IDeviceUIInteraction ────────────────────────────────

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

        #endregion

        #region ── UI 命令内部实现 ────────────────────────────────────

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

        #endregion

        #region ── 重量状态轮询 ───────────────────────────────────────

        private void StartWeightPolling()
        {
            try
            {
                if (_statusPollingTask != null && !_statusPollingTask.IsCompleted)
                    StopWeightPollingAsync().Wait(TimeSpan.FromSeconds(2));

                _statusPollingCts = new CancellationTokenSource();
                _statusPollingTask = Task.Run(() => WeightPollingLoopAsync(_statusPollingCts.Token));
                InfoLog("重量轮询已启动");
            }
            catch (Exception ex) { ErrorLog("启动重量轮询失败", ex); }
        }

        private async Task StopWeightPollingAsync()
        {
            try
            {
                if (_statusPollingCts == null) return;
                _statusPollingCts.Cancel();
                if (_statusPollingTask != null)
                    await Task.WhenAny(_statusPollingTask, Task.Delay(2000));
                _statusPollingCts.Dispose();
                _statusPollingCts = null;
                _statusPollingTask = null;
                InfoLog("重量轮询已停止");
            }
            catch (Exception ex) { ErrorLog("停止重量轮询失败", ex); }
        }

        private async Task WeightPollingLoopAsync(CancellationToken ct)
        {
            while (!ct.IsCancellationRequested)
            {
                try
                {
                    double w = 0, total = 0;
                    if (DeviceConnectionConfig.CommunicationMode == CommunicationMode.ModbusTcp
                        && ConnectionManager != null && !IsSimulationMode)
                    {
                        w = await ConnectionManager.ReadAsync<double>(_scaleId, $"_{_scaleId}_g");
                        total = await ConnectionManager.ReadAsync<double>(_scaleId, $"_{_scaleId}_Add_g");
                    }
                    else if (IsSimulationMode)
                    {
                        SimAdvanceWeight();   // 持续减重
                        lock (_stateLock) { w = _currentWeight; total = _totalWeight; }
                    }

                    bool changed = false;
                    lock (_stateLock)
                    {
                        if (Math.Abs(_currentWeight - w) >= 0.01 || Math.Abs(_totalWeight - total) > 0.01)
                        {
                            _currentWeight = w; _totalWeight = total; changed = true;
                        }
                    }
                    if (changed) RaiseControlStateChanged("WeightValue", w);
                    await Task.Delay(WEIGHT_POLLING_MS, ct);
                }
                catch (OperationCanceledException) { break; }
                catch (Exception ex)
                {
                    ErrorLog($"重量轮询异常: {ex.Message}");
                    try { await Task.Delay(2000, ct); } catch { break; }
                }
            }
        }

        #endregion

        #region ── 辅助：读重量 ─────────────────────────────

        /// <summary>
        /// 模拟模式:按经过时间持续扣减料瓶重量,使电子秤读数"一直减少"。
        /// 消耗速率 = max(进料泵总流量 mL/min≈g/min, 保底速率)。
        /// </summary>
        private void SimAdvanceWeight()
        {
            lock (_stateLock)
            {
                if (_currentWeight <= 0) _currentWeight = SimInitialWeightG;   // 初始化/补料

                var now = DateTime.Now;
                double elapsedMin = (now - _lastSimDepleteTime).TotalMinutes;
                _lastSimDepleteTime = now;
                if (elapsedMin <= 0) return;

                double rate = Math.Max(SimulationHub.TotalFeedFlowMlPerMin, SimDemoDrainGPerMin);
                double consumed = rate * elapsedMin;
                _currentWeight = Math.Max(0.0, _currentWeight - consumed);
                _totalWeight += consumed;   // 累计发料量随之增加
            }
        }

        private async Task<double> ReadWeightAsync()
        {
            if (DeviceConnectionConfig.CommunicationMode == CommunicationMode.ModbusTcp
                && ConnectionManager != null && !IsSimulationMode)
                return await ConnectionManager.ReadAsync<double>(_scaleId, $"_{_scaleId}_g");

            if (IsSimulationMode)
            {
                // 模拟：料瓶按进料泵的流量一直往下掉（和重量轮询用的是同一套）
                SimAdvanceWeight();
                lock (_stateLock) { return _currentWeight; }
            }

            throw new InvalidOperationException("设备未配置为 ModbusTCP 模式且非模拟模式");
        }

        #endregion

        #region ── 事件触发 ───────────────────────────────────────────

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

        #endregion

        #region ── IControllableDevice ────────────────────────────────

        public List<DeviceActiveState> ActiveStates
        {
            get { lock (_statesLock) { return new List<DeviceActiveState>(_activeStates); } }
        }

        public event EventHandler<DeviceStateChangedEventArgs> StateChanged;

        public virtual async Task<bool> PauseAllActiveStatesAsync()
        {
            lock (_statesLock)
            {
                if (!_activeStates.Any()) return true;
                foreach (var s in _activeStates.ToArray())
                {
                    _activeStates.Remove(s);
                    s.IsPaused = true;
                    _pausedStates.Add(s);
                }
            }
            InfoLog("所有活跃状态已暂停");
            return true;
        }

        public virtual async Task<bool> ResumeAllPausedStatesAsync()
        {
            lock (_statesLock)
            {
                if (!_pausedStates.Any()) return true;
                foreach (var s in _pausedStates.ToArray())
                {
                    _pausedStates.Remove(s);
                    s.IsPaused = false;
                    _activeStates.Add(s);
                }
            }
            InfoLog("所有暂停状态已恢复");
            return true;
        }

        public virtual async Task<bool> StopAllActiveStatesAsync()
        {
            try
            {
                await StopWeightPollingAsync();
                lock (_statesLock) { _activeStates.Clear(); _pausedStates.Clear(); }
                InfoLog("所有状态及后台任务已停止");
                return true;
            }
            catch (Exception ex) { ErrorLog("停止所有状态失败", ex); return false; }
        }

        #endregion

        #region ── IFlowLifecycleAware ────────────────────────────────

        public virtual async Task<bool> OnFlowStartedAsync(FlowStartContext context)
        {
            try
            {
                lock (_statesLock) { _activeStates.Clear(); _pausedStates.Clear(); }
                lock (_stateLock) { _tareWeight = 0; _isTared = false; }

                _scaleId = Parameters.GetValue<string>("ScaleId");

                try
                {
                    if (DeviceConnectionConfig.CommunicationMode == CommunicationMode.ModbusTcp
                        && ConnectionManager != null && !IsSimulationMode)
                    {
                        _initialTotalWeight = await ConnectionManager.ReadAsync<double>(
                            _scaleId, $"_{_scaleId}_Add_g");
                        InfoLog($"记录初始累计重量: {_initialTotalWeight}g");
                    }
                }
                catch (Exception ex) { WarnLog($"读取初始累计值失败: {ex.Message}"); }

                StartWeightPolling();
                InfoLog("电子秤已准备好执行流程");
                return true;
            }
            catch (Exception ex) { ErrorLog("流程开始处理失败", ex); return false; }
        }

        public virtual async Task<bool> OnFlowCompletedAsync(FlowCompletionContext context)
        {
            try
            {
                InfoLog($"流程完成: {context.FlowName}");
                await StopWeightPollingAsync();
                await StopAllActiveStatesAsync();

                try
                {
                    if (DeviceConnectionConfig.CommunicationMode == CommunicationMode.ModbusTcp
                        && ConnectionManager != null && !IsSimulationMode)
                    {
                        var finalTotal = await ConnectionManager.ReadAsync<double>(ComId, $"_{_scaleId}_Add_g");
                        InfoLog($"流程汇总 — 初始:{_initialTotalWeight:F2}g  最终:{finalTotal:F2}g  增量:{finalTotal - _initialTotalWeight:F2}g");
                    }
                }
                catch (Exception ex) { WarnLog($"读取最终累计值失败: {ex.Message}"); }

                lock (_stateLock) { _tareWeight = 0; _isTared = false; _initialTotalWeight = 0; }
                return true;
            }
            catch (Exception ex) { ErrorLog("流程完成处理失败", ex); return false; }
        }

        public virtual async Task<bool> OnFlowFailedAsync(FlowFailureContext context)
        {
            try
            {
                ErrorLog($"流程失败: {context.FlowName}  节点:{context.FailedNodeName}  错误:{context.ErrorMessage}");
                await StopWeightPollingAsync();
                await StopAllActiveStatesAsync();
                lock (_stateLock) { _tareWeight = 0; _isTared = false; _initialTotalWeight = 0; }
                return true;
            }
            catch (Exception ex) { ErrorLog("流程失败处理异常", ex); return false; }
        }

        #endregion

        #region ── 构造函数 ───────────────────────────────────────────

        public DigitalScale_ModbusTCP()
        {
            _logger = LogManager.GetLogger<DigitalScale_ModbusTCP>();

            Name = "电子秤";
            Manufacturer = "电子秤_CY";
            Category = DeviceCategories.ElectronicScales;
            ComId = "S0101";
            ConnectionManager = DeviceConnectionManagerFactory.GetInstance();

            AllowedRegions = new List<RegionType>
            {
                RegionType.Feed, RegionType.PreHeat, RegionType.Reaction,
                RegionType.Quench, RegionType.PostProcess
            };

            ImageLocation = "CUSTOM_CONTROL:DigitalScaleControl";

            Parameters.Variables.Add(new StringParameter("ScaleId", "S0101")
            {
                Options = new ObservableCollection<string> { "S0101", "S0111", "S0121" },
                HelpText = "选择要控制的电子秤（S0101/S0111/S0121）"
            });

            InitializeCommands();
        }

        #endregion

        #region ── 命令初始化 ─────────────────────────────────────────

        private void InitializeCommands()
        {
            // ── 命令 1：获取称重值 ─────────────────────────────────────────────
            Commands.Add(new DeviceCommand
            {
                Name = "获取称重值",
                HelpText = "获取电子秤当前重量和累计重量",
                InputParameters = new DeviceParameters
                {
                    Variables = new ObservableCollection<ParameterBase>
                    {
                        new EnumParameter("Unit", typeof(WeightUnit), WeightUnit.Gram, "重量单位"),
                        new BooleanParameter("ApplyTare", true, "是否应用去皮值")
                    }
                },
                OutputParameters = new DeviceParameters
                {
                    Variables = new ObservableCollection<ParameterBase>
        {
            new StringParameter("Status",        "PENDING", "执行状态")    { IsVisibleInVariableManager = false },
            new NumberParameter("CurrentWeight", -1000, 10000, 0, "当前重量", true, UnitGram),
            new NumberParameter("TotalWeight",   0, 999999, 0, "累计重量",   true, UnitGram),
            new StringParameter("Unit",          "g",       "重量单位")    { IsVisibleInVariableManager = false },
            new StringParameter("Timestamp",     "",        "采集时间")    { IsVisibleInVariableManager = false }
        }
                },
                Action = WrapAction("获取称重值", async delegate (DeviceParameters parameters)
                {
                    var unit = parameters.GetValue<WeightUnit>("Unit");
                    _scaleId = Parameters.GetValue<string>("ScaleId");

                    double currentWeight = 0, totalWeight = 0;
                    try
                    {
                        if (DeviceConnectionConfig.CommunicationMode == CommunicationMode.ModbusTcp
                            && ConnectionManager != null && !IsSimulationMode)
                        {
                            currentWeight = await ConnectionManager.ReadAsync<double>(_scaleId, $"_{_scaleId}_g");
                            totalWeight = await ConnectionManager.ReadAsync<double>(_scaleId, $"_{_scaleId}_Add_g");
                        }
                        else if (IsSimulationMode)
                        {
                            SimAdvanceWeight();   // 持续减重
                            lock (_stateLock) { currentWeight = _currentWeight; totalWeight = _totalWeight; }
                        }
                        else throw new InvalidOperationException("设备未连接且非模拟模式");

                        lock (_stateLock) { _currentWeight = currentWeight; _totalWeight = totalWeight; }
                    }
                    catch (Exception ex)
                    {
                        throw new InvalidOperationException($"获取称重值失败: {ex.Message}", ex);
                    }

                    return new DeviceParameters
                    {
                        Variables = new ObservableCollection<ParameterBase>
        {
            new StringParameter("Status", "OK", "") { IsVisibleInVariableManager = false },
            new NumberParameter("CurrentWeight", -1000, 10000,
                Math.Round(ConvertWeight(currentWeight, WeightUnit.Gram, unit), 3), "当前重量",
                true, GetUnitString(unit)),
            new NumberParameter("TotalWeight", 0, 999999,
                Math.Round(ConvertWeight(totalWeight, WeightUnit.Gram, unit), 2), "累计重量",
                true, GetUnitString(unit)),
            new StringParameter("Unit",      GetUnitString(unit), "") { IsVisibleInVariableManager = false },
            new StringParameter("Timestamp", DateTime.Now.ToString("yyyy-MM-dd HH:mm:ss.fff"), "")
                { IsVisibleInVariableManager = false }
        }
                    };
                }),
                ImageLocation = "pack://siteoforigin:,,,/Resources/CommadIcon/flowrate.png",
            });

            // ── 命令 2：定时计量验证（手动测试工具） ───────────
            Commands.Add(new DeviceCommand
            {
                Name = "定时计量验证",
                HelpText = "手动精确计时：这段时间重量少了多少，折成每分钟多少克（只读，不动任何设备）",
                InputParameters = new DeviceParameters
                {
                    Variables = new ObservableCollection<ParameterBase>
                    {
                        new NumberParameter("MeasureDurationSec", 10, 300, 60, "计量时长(秒)")
                    }
                },
                OutputParameters = new DeviceParameters
                {
                    Variables = new ObservableCollection<ParameterBase>
        {
            new NumberParameter("W1",             -1000, 99999, 0, "起始重量",      true, UnitGram),
            new NumberParameter("W2",             -1000, 99999, 0, "结束重量",      true, UnitGram),
            new NumberParameter("Consumed",           0,  9999, 0, "消耗重量",      true, UnitGram),
            new NumberParameter("ActualDtSec",        0,  9999, 0, "实际计时",      true, UnitTimeSec),
            new NumberParameter("ActualFlowRate",     0,   500, 0, "实际流量",      true, UnitFlowRate)
        }
                },
                Action = WrapAction("定时计量验证", async delegate (DeviceParameters parameters)
                {
                    double duration = parameters.GetValue<double>("MeasureDurationSec");
                    _scaleId = Parameters.GetValue<string>("ScaleId");

                    double w1 = await ReadWeightAsync();
                    var t1 = DateTime.UtcNow;
                    InfoLog($"[计量验证] 开始 W1={w1:F3}g，等待{duration:F0}秒...");

                    await Task.Delay(TimeSpan.FromSeconds(duration));

                    double w2 = await ReadWeightAsync();
                    var t2 = DateTime.UtcNow;

                    double actualDtSec = (t2 - t1).TotalSeconds;
                    double actualDtMin = actualDtSec / 60.0;
                    double consumed = w1 - w2;
                    double actualFlow = consumed / actualDtMin;

                    InfoLog($"[计量验证] 结束 W2={w2:F3}g");
                    InfoLog($"[计量验证] 实际耗时={actualDtSec:F2}s  消耗={consumed:F3}g  实际流量={actualFlow:F4}g/min");

                    return new DeviceParameters
                    {
                        Variables = new ObservableCollection<ParameterBase>
        {
            new NumberParameter("W1",           -1000, 99999, Math.Round(w1, 3),         "起始重量",      true, UnitGram),
            new NumberParameter("W2",           -1000, 99999, Math.Round(w2, 3),         "结束重量",      true, UnitGram),
            new NumberParameter("Consumed",         0,  9999, Math.Round(consumed, 3),   "消耗重量",      true, UnitGram),
            new NumberParameter("ActualDtSec",      0,  9999, Math.Round(actualDtSec, 2),"实际计时",      true, UnitTimeSec),
            new NumberParameter("ActualFlowRate",   0,   500, Math.Round(actualFlow, 4), "实际流量",      true, UnitFlowRate)
        }
                    };


                }),
                ImageLocation = "pack://siteoforigin:,,,/Resources/CommadIcon/flowrate.png",
            });
        }

        #endregion

        #region ── 设备生命周期 ───────────────────────────────────────

        public override void Initialize()
        {
            InfoLog("初始化电子秤 v9.2");
            try
            {
                base.Initialize();
                _scaleId = Parameters.GetValue<string>("ScaleId");
                ComId = _scaleId;

                lock (_stateLock)
                {
                    _currentWeight = 0; _totalWeight = 0; _tareWeight = 0;
                    _initialTotalWeight = 0; _isTared = false; _isPoweredOn = false;
                }
                lock (_statesLock) { _activeStates.Clear(); _pausedStates.Clear(); }

                InfoLog($"电子秤初始化完成 | 秤:{_scaleId}");
            }
            catch (Exception ex) { ErrorLog("设备初始化失败", ex); throw; }
        }

        public override void Shutdown()
        {
            InfoLog("关闭电子秤");
            try
            {
                StopWeightPollingAsync().Wait(TimeSpan.FromSeconds(2));
                StopAllActiveStatesAsync().Wait(TimeSpan.FromSeconds(5));
                base.Shutdown();
                InfoLog("电子秤已关闭");
            }
            catch (Exception ex) { ErrorLog("设备关闭失败", ex); throw; }
        }

        protected override async Task<bool> OnConnectAsync()
        {
            try
            {
                if (IsSimulationMode)
                {
                    lock (_stateLock) { if (_currentWeight <= 0) _currentWeight = 5000.0; }
                    await Task.Delay(500);
                    InfoLog("仿真模式连接成功");
                    return true;
                }
                if (DeviceConnectionConfig.CommunicationMode == CommunicationMode.ModbusTcp
                    && ConnectionManager != null)
                    return await ConnectionManager.ConnectAsync(ComId);

                ErrorLog("需要 PLC 模式或仿真模式");
                return false;
            }
            catch (Exception ex) { ErrorLog($"连接失败: {ex.Message}"); return false; }
        }

        protected override async Task<bool> OnDisconnectAsync()
        {
            try
            {
                await StopAllActiveStatesAsync();
                if (ConnectionManager != null) await ConnectionManager.DisconnectAsync(ComId);
                InfoLog("连接已断开");
                return true;
            }
            catch (Exception ex) { ErrorLog($"断开连接失败: {ex.Message}"); return false; }
        }

        protected override async Task<bool> OnCheckConnectionAsync()
        {
            try
            {
                if (IsSimulationMode) { await Task.Delay(50); return true; }
                return ConnectionManager != null && await ConnectionManager.CheckConnectionAsync(ComId);
            }
            catch { return false; }
        }

        #endregion

        #region ── 单位转换 ───────────────────────────────────────────

        private double ConvertWeight(double valueInGrams, WeightUnit fromUnit, WeightUnit toUnit)
        {
            if (fromUnit == toUnit) return valueInGrams;
            double grams = fromUnit switch
            {
                WeightUnit.Gram => valueInGrams,
                WeightUnit.Kilogram => valueInGrams * 1000,
                WeightUnit.Pound => valueInGrams * 453.592,
                WeightUnit.Ounce => valueInGrams * 28.3495,
                _ => valueInGrams
            };
            return toUnit switch
            {
                WeightUnit.Gram => grams,
                WeightUnit.Kilogram => grams / 1000,
                WeightUnit.Pound => grams / 453.592,
                WeightUnit.Ounce => grams / 28.3495,
                _ => grams
            };
        }

        private string GetUnitString(WeightUnit unit) => unit switch
        {
            WeightUnit.Gram => "g",
            WeightUnit.Kilogram => "kg",
            WeightUnit.Pound => "lb",
            WeightUnit.Ounce => "oz",
            _ => "g"
        };

        #endregion

        #region ── 状态管理 ───────────────────────────────────────────

        protected void AddActiveState(
            string stateName, string activateCommand, string deactivateCommand,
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
                    PauseCommand = pauseCommand,
                    ResumeCommand = resumeCommand,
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

        #region ── 日志封装 ───────────────────────────────────────────

        private Func<DeviceParameters, DeviceParameters> WrapAction(
            string commandName,
            Func<DeviceParameters, Task<DeviceParameters>> innerAsync)
        {
            return (DeviceParameters parameters) =>
            {
                _logger.LogInformation($"[{Name}] 命令开始: {commandName}");
                var sw = Stopwatch.StartNew();
                try
                {
                    var output = innerAsync(parameters).GetAwaiter().GetResult();
                    sw.Stop();
                    _logger.LogInformation($"[{Name}] 命令完成: {commandName}  耗时:{sw.ElapsedMilliseconds}ms");
                    return output;
                }
                catch (DeviceCommandExecutionException) { throw; }
                catch (Exception ex)
                {
                    sw.Stop();
                    _logger.LogError(ex, $"[{Name}] 命令异常: {commandName}  耗时:{sw.ElapsedMilliseconds}ms");
                    throw new DeviceCommandExecutionException(Name, commandName, ex.Message, ex);
                }
            };
        }

        protected void InfoLog(string msg) => _logger.LogInformation($"[{Name}({_scaleId})] {msg}");
        protected void WarnLog(string msg) => _logger.LogWarning($"[{Name}({_scaleId})] {msg}");
        protected void ErrorLog(string msg, Exception ex = null) => _logger.LogError(ex, $"[{Name}({_scaleId})] {msg}");
        protected void DebugLog(string msg) => _logger.LogDebug($"[{Name}({_scaleId})] {msg}");

        #endregion

        #region ── 枚举与数据类 ───────────────────────────────────────

        public enum WeightUnit { Gram, Kilogram, Pound, Ounce }

        private class ScaleStateData
        {
            public string ScaleId { get; set; }
            public double TareValue { get; set; }
        }

        #endregion
    }
}