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
    public partial class DigitalScale_ModbusTCP : Device, IDeviceUIInteraction, IControllableDevice, IFlowLifecycleAware
    {
        // ── 流程暂停 / 恢复 / 停止时对设备做什么 ──

        // 这台设备的状态只是记个账：流程暂停 / 恢复 / 停止时不对设备发指令（原来就是这样）
        protected override Task OnPauseStateAsync(DeviceActiveState state) => Task.CompletedTask;
        protected override Task OnResumeStateAsync(DeviceActiveState state) => Task.CompletedTask;
        protected override Task OnStopStateAsync(DeviceActiveState state) => Task.CompletedTask;

        // 停止时除了清记录，还要把后台读重量的轮询停掉
        public override async Task<bool> StopAllActiveStatesAsync()
        {
            try
            {
                await StopWeightPollingAsync();
                return await base.StopAllActiveStatesAsync();
            }
            catch (Exception ex) { ErrorLog("停止所有状态失败", ex); return false; }
        }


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

        // ── 基础状态字段 ──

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


        private string _scaleId = "S0101";
        private CancellationTokenSource _statusPollingCts;
        private Task _statusPollingTask;
        private const int WEIGHT_POLLING_MS = 500;

        // ── 重量状态轮询 ──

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

        // ── 辅助：读重量 ──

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

        // ── IFlowLifecycleAware ──

        public virtual async Task<bool> OnFlowStartedAsync(FlowStartContext context)
        {
            try
            {
                ClearActiveStates();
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

        // ── 构造函数 ──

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

        // ── 设备生命周期 ──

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
                ClearActiveStates();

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

        // ── 单位转换 ──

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

        // ── 日志封装 ──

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

        // ── 枚举与数据类 ──

        public enum WeightUnit { Gram, Kilogram, Pound, Ounce }

        private class ScaleStateData
        {
            public string ScaleId { get; set; }
            public double TareValue { get; set; }
        }

    }
}