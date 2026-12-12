using DevicePlugins.Devices;
using MaxChemical.Core;
using MaxChemical.Logging;
using System;
using System.Collections.Concurrent;
using System.Collections.Generic;
using System.Collections.ObjectModel;
using System.ComponentModel.Composition;
using System.IO;
using System.Linq;
using System.Threading;
using System.Threading.Tasks;

namespace MicroReactor_ModbusTCP
{
    /// <summary>
    /// 微反应器 (ModbusTCP)：读三路物料温度、出口温度和压力。
    ///
    /// 控温不在这个驱动里了（2026-12-12）：原来的「智能设置温度」「停止温度控制」两条指令和它们背后自己写的串级 MPC
    /// （MpcCore）已经删掉。要控温：在工艺画布上画一个回路——测这台设备的物料温度（TT1001 / TT1002 / TT1003 都是读数），
    /// 调高低温循环器的「设置温度」——算法选 PID 或 MPC，由 Runtime 的回路这一层去调（docs/architecture/回路MPC设计.md）。
    /// 循环器的循环、加热、制冷用循环器自己的指令在流程里开。
    /// 原来在真设备上调出来的那些规则整理在 回路MPC设计.md 的 8.5 节。旧代码在 git 历史里。
    /// 同目录的 CascadePidController.cs / SafetyMonitor.cs 是更早的串级 PID，主驱动已经不用，留着等以后搬成回路的一种算法。
    /// </summary>
    [Export(typeof(IDevice))]
    public class MicroReactor_ModbusTCP : Device, IControllableDevice, IFlowLifecycleAware
    {
        /// <summary>可监控参数白名单:声明了的才出现在监控界面并被自动采集,
        /// 其余输出参数(状态/回显/上下限等)不进入监控体系;取数复用既有读命令。</summary>
        public override IReadOnlyList<CollectableParameter> CollectableParameters { get; } = new[]
        {
            new CollectableParameter("TT1002_ActualTemp", "TT1002实际温度", "℃", source: "反应器数据", isKey: true),
            new CollectableParameter("TT1001_ActualTemp", "TT1001实际温度", "℃", source: "反应器数据"),
            new CollectableParameter("TT1003_ActualTemp", "TT1003实际温度", "℃", source: "反应器数据"),
            new CollectableParameter("TT0112_Temperature", "出口温度", "℃", source: "反应器数据"),
            new CollectableParameter("PT0112_Pressure", "出口压力", "MPa", source: "反应器数据"),
        };

        /// <summary>采集间隔(毫秒)。</summary>
        public override int AutoCollectIntervalMs => 2000;

        private readonly ILogService _logger;
        private readonly SmartControlLogger _controlLogger;

        private readonly ConcurrentDictionary<string, double> _deviceData
            = new ConcurrentDictionary<string, double>();

        private const string UnitTemperature = "℃";
        private const string UnitPressure = "MPa";

        private CancellationTokenSource _temperaturePollingCts;
        private Task _temperaturePollingTask;
        private static readonly TimeSpan TemperaturePollingInterval = TimeSpan.FromSeconds(2);

        public MicroReactor_ModbusTCP()
        {
            _logger = LogManager.GetLogger<MicroReactor_ModbusTCP>();
            _controlLogger = new SmartControlLogger();

            Name = "微反应器";
            Manufacturer = "ModbusTCP微反应器";
            Category = DeviceCategories.Reactors;
            ComId = "R0101";

            ConnectionManager = DeviceConnectionManagerFactory.GetInstance();

            AllowedRegions = new List<RegionType>()
            {
                RegionType.Feed,
                RegionType.PreHeat,
                RegionType.Reaction,
                RegionType.Quench,
                RegionType.PostProcess
            };

            ImageLocation = "CUSTOM_CONTROL:MicroreactorControl";

            Parameters.Variables.Add(new StringParameter("DeviceId", "R0101")
            {
                Options = new ObservableCollection<string>(new List<string>()
                {
                    "R0101", "R0201"
                }),
                HelpText = "ModbusTCP 微反应器设备 ID"
            });

            InitializeCommands();
        }

        public override DeviceState GetCurrentState()
        {
            var deviceId = ComId;
            var states = new Dictionary<string, object>();

            if (_deviceData.TryGetValue($"{deviceId}_TT1001_Actual", out double t1))
                states["TT1001_ActualTemp"] = t1;
            if (_deviceData.TryGetValue($"{deviceId}_TT1002_Actual", out double t2))
                states["TT1002_ActualTemp"] = t2;
            if (_deviceData.TryGetValue($"{deviceId}_TT1003_Actual", out double t3))
                states["TT1003_ActualTemp"] = t3;

            // 不再报 IsStable：这台设备自己不控温了，「稳了没有」由回路的「等到稳定」那一步判断。
            // （流程里的「等设备稳定」对没有 IsStable 的设备算稳定、不卡流程。）
            states["ComId"] = this.ComId;
            states["DeviceId"] = this.DeviceId;
            states["IsConnected"] = this.IsConnected;

            return new DeviceState { States = states };
        }

        #region IControllableDevice Implementation

        // 这台设备现在只读数，没有要暂停 / 恢复的动作
        public override Task<bool> PauseAllActiveStatesAsync() => Task.FromResult(true);

        public override Task<bool> ResumeAllPausedStatesAsync() => Task.FromResult(true);

        public override async Task<bool> StopAllActiveStatesAsync()
        {
            await StopTemperaturePollingAsync();
            _controlLogger?.Close();
            return true;
        }

        #endregion

        #region IFlowLifecycleAware Implementation

        public virtual async Task<bool> OnFlowStartedAsync(FlowStartContext context)
        {
            try
            {
                InfoLog($"流程开始: {context.FlowName}");
                _controlLogger.EnsureInitialized(context.FlowName);
                StartTemperaturePolling();
                InfoLog("微反应器准备好执行流程,温度轮询已启动");
                return true;
            }
            catch (Exception ex)
            {
                ErrorLog("流程开始处理失败", ex);
                return false;
            }
        }

        public virtual async Task<bool> OnFlowCompletedAsync(FlowCompletionContext context)
        {
            try
            {
                InfoLog($"流程完成: {context.FlowName}, 成功:{context.IsSuccessful}");

                return true;
            }
            catch (Exception ex)
            {
                ErrorLog("流程完成处理失败", ex);
                return false;
            }
        }

        public virtual async Task<bool> OnFlowFailedAsync(FlowFailureContext context)
        {
            try
            {
                ErrorLog($"流程失败: {context.FlowName}, 错误:{context.ErrorMessage}");
                _controlLogger?.LogError($"流程失败: {context.ErrorMessage}", null);

                await StopAllActiveStatesAsync();

                InfoLog("流程失败处理完成");
                return true;
            }
            catch (Exception ex)
            {
                ErrorLog("流程失败处理异常", ex);
                return false;
            }
        }

        #endregion

        // ============================================================
        // 命令初始化
        // ============================================================
        private void InitializeCommands()
        {
            InitializeReadDataCommand();
        }

        // ============================================================
        // 命令: 反应器数据
        // ============================================================
        private void InitializeReadDataCommand()
        {
            Commands.Add(new DeviceCommand
            {
                Name = "反应器数据",
                ImageLocation = "pack://siteoforigin:,,,/Resources/CommadIcon/cumulative.png",
                HelpText = "读取微反应器的实际温度、压力数据",
                InputParameters = new DeviceParameters(),
                OutputParameters = new DeviceParameters
                {
                    Variables = new ObservableCollection<ParameterBase>
                    {
                        new StringParameter("DeviceId", "", "设备ID") { IsVisibleInVariableManager = true },
                        new NumberParameter("TT1001_ActualTemp", -100, 500, 0, "TT1001实际温度", true, UnitTemperature),
                        new NumberParameter("TT1002_ActualTemp", -100, 500, 0, "TT1002实际温度", true, UnitTemperature),
                        new NumberParameter("TT1003_ActualTemp", -100, 500, 0, "TT1003实际温度", true, UnitTemperature),
                        new NumberParameter("PT0112_Pressure", 0, 100, 0, "出口压力", true, UnitPressure),
                        new NumberParameter("TT0112_Temperature", -100, 500, 0, "出口温度", true, UnitTemperature),
                        new BooleanParameter("Success", false, "读取成功") { IsVisibleInVariableManager = true }
                    }
                },
                AsyncAction = async (DeviceParameters parameters) =>
                {
                    return await ExecuteReadDataAsync(parameters);
                }
            });
        }

        private async Task<DeviceParameters> ExecuteReadDataAsync(DeviceParameters parameters)
        {
            ComId = Parameters.GetValue<string>("DeviceId");
            string deviceId = ComId;
            double tt1001 = 0, tt1002 = 0, tt1003 = 0, pt0112 = 0, tt0112 = 0;
            bool success = false;

            try
            {
                if (DeviceConnectionConfig.CommunicationMode == CommunicationMode.ModbusTcp && ConnectionManager != null && !IsSimulationMode)
                {
                    var t1Task = ConnectionManager.ReadAsync<double>(ComId, "TT1001_℃");
                    var t2Task = ConnectionManager.ReadAsync<double>(ComId, "TT1002_℃");
                    var t3Task = ConnectionManager.ReadAsync<double>(ComId, "TT1003_℃");
                    var pt0112Task = ConnectionManager.ReadAsync<double>(ComId, "PT0112_Mpa");
                    var tt0112Task = ConnectionManager.ReadAsync<double>(ComId, "TT0112_℃");

                    await Task.WhenAll(t1Task, t2Task, t3Task, pt0112Task, tt0112Task);

                    tt1001 = await t1Task;
                    tt1002 = await t2Task;
                    tt1003 = await t3Task;
                    pt0112 = await pt0112Task;
                    tt0112 = await tt0112Task;

                    InfoLog($"读取 {deviceId} 数据: TT1001={tt1001}, TT1002={tt1002}, TT1003={tt1003}");
                    success = true;
                }
                else if (IsSimulationMode)
                {
                    tt1001 = _deviceData.GetValueOrDefault($"{deviceId}_TT1001_Actual", 25.0);
                    tt1002 = _deviceData.GetValueOrDefault($"{deviceId}_TT1002_Actual", 25.0);
                    tt1003 = _deviceData.GetValueOrDefault($"{deviceId}_TT1003_Actual", 25.0);

                    var random = new Random();
                    pt0112 = 0.1 + random.NextDouble() * 5;
                    tt0112 = 20 + random.NextDouble() * 200;
                    success = true;
                }
                else
                {
                    throw new InvalidOperationException("设备未配置为 ModbusTcp 模式且非模拟模式");
                }

                if (success)
                {
                    OnStateChanged("TT1001_ActualTemp", tt1001);
                    OnStateChanged("TT1002_ActualTemp", tt1002);
                    OnStateChanged("TT1003_ActualTemp", tt1003);

                    _deviceData[$"{deviceId}_TT1001_Actual"] = tt1001;
                    _deviceData[$"{deviceId}_TT1002_Actual"] = tt1002;
                    _deviceData[$"{deviceId}_TT1003_Actual"] = tt1003;
                }
            }
            catch (Exception ex)
            {
                ErrorLog($"读取微反应器数据失败: {deviceId} - {ex.Message}");
                success = false;
            }

            return new DeviceParameters
            {
                Variables = new ObservableCollection<ParameterBase>
                {
                    new StringParameter("DeviceId", deviceId, "设备ID") { IsVisibleInVariableManager = true },
                    new NumberParameter("TT1001_ActualTemp", -100, 500, Math.Round(tt1001, 2), "TT1001实际温度", true, UnitTemperature),
                    new NumberParameter("TT1002_ActualTemp", -100, 500, Math.Round(tt1002, 2), "TT1002实际温度", true, UnitTemperature),
                    new NumberParameter("TT1003_ActualTemp", -100, 500, Math.Round(tt1003, 2), "TT1003实际温度", true, UnitTemperature),
                    new NumberParameter("PT0112_Pressure", 0, 100, Math.Round(pt0112, 3), "出口压力", true, UnitPressure),
                    new NumberParameter("TT0112_Temperature", -100, 500, Math.Round(tt0112, 2), "出口温度", true, UnitTemperature),
                    new BooleanParameter("Success", success, "读取成功") { IsVisibleInVariableManager = true }
                }
            };
        }

        // ============================================================
        // 温度轮询(用于 UI 实时显示)
        // ============================================================

        private void StartTemperaturePolling()
        {
            try
            {
                if (_temperaturePollingTask != null && !_temperaturePollingTask.IsCompleted)
                {
                    InfoLog("检测到已有温度轮询任务,先停止");
                    StopTemperaturePollingAsync().Wait(TimeSpan.FromSeconds(2));
                }

                _temperaturePollingCts = new CancellationTokenSource();

                _temperaturePollingTask = Task.Run(async () =>
                {
                    await TemperaturePollingLoopAsync(_temperaturePollingCts.Token);
                }, _temperaturePollingCts.Token);

                InfoLog("温度轮询已启动");
            }
            catch (Exception ex)
            {
                ErrorLog("启动温度轮询失败", ex);
            }
        }

        private async Task StopTemperaturePollingAsync()
        {
            try
            {
                if (_temperaturePollingCts != null)
                {
                    InfoLog("正在停止温度轮询...");
                    _temperaturePollingCts.Cancel();

                    if (_temperaturePollingTask != null)
                    {
                        await Task.WhenAny(_temperaturePollingTask, Task.Delay(2000));
                    }

                    _temperaturePollingCts.Dispose();
                    _temperaturePollingCts = null;
                    _temperaturePollingTask = null;

                    InfoLog("温度轮询已停止");
                }
            }
            catch (Exception ex)
            {
                ErrorLog("停止温度轮询失败", ex);
            }
        }

        private async Task TemperaturePollingLoopAsync(CancellationToken cancellationToken)
        {
            InfoLog("温度轮询线程已启动");

            try
            {
                while (!cancellationToken.IsCancellationRequested)
                {
                    try
                    {
                        await PollAndPublishTemperaturesAsync(cancellationToken);
                        await Task.Delay((int)TemperaturePollingInterval.TotalMilliseconds, cancellationToken);
                    }
                    catch (OperationCanceledException)
                    {
                        InfoLog("温度轮询被取消");
                        break;
                    }
                    catch (Exception ex)
                    {
                        ErrorLog($"温度轮询异常: {ex.Message}");
                        try { await Task.Delay(2000, cancellationToken); }
                        catch (OperationCanceledException) { break; }
                    }
                }
            }
            catch (Exception ex)
            {
                ErrorLog("温度轮询线程异常退出", ex);
            }
            finally
            {
                InfoLog("温度轮询线程已退出");
            }
        }

        private async Task PollAndPublishTemperaturesAsync(CancellationToken cancellationToken)
        {
            if (cancellationToken.IsCancellationRequested) return;

            ComId = Parameters.GetValue<string>("DeviceId");
            string deviceId = ComId;

            double tt1001 = 0, tt1002 = 0, tt1003 = 0;

            if (DeviceConnectionConfig.CommunicationMode == CommunicationMode.ModbusTcp
                && ConnectionManager != null && !IsSimulationMode)
            {
                var t1Task = ConnectionManager.ReadAsync<double>(deviceId, "TT1001_℃");
                var t2Task = ConnectionManager.ReadAsync<double>(deviceId, "TT1002_℃");
                var t3Task = ConnectionManager.ReadAsync<double>(deviceId, "TT1003_℃");

                await Task.WhenAll(t1Task, t2Task, t3Task);

                tt1001 = await t1Task;
                tt1002 = await t2Task;
                tt1003 = await t3Task;
            }
            else if (IsSimulationMode)
            {
                tt1001 = _deviceData.GetValueOrDefault($"{deviceId}_TT1001_Actual", 25.0);
                tt1002 = _deviceData.GetValueOrDefault($"{deviceId}_TT1002_Actual", 25.0);
                tt1003 = _deviceData.GetValueOrDefault($"{deviceId}_TT1003_Actual", 25.0);
            }
            else
            {
                return;
            }

            _deviceData[$"{deviceId}_TT1001_Actual"] = tt1001;
            _deviceData[$"{deviceId}_TT1002_Actual"] = tt1002;
            _deviceData[$"{deviceId}_TT1003_Actual"] = tt1003;

            OnStateChanged("TT1001_ActualTemp", tt1001);
            OnStateChanged("TT1002_ActualTemp", tt1002);
            OnStateChanged("TT1003_ActualTemp", tt1003);
        }

        // ============================================================
        // 基类重写
        // ============================================================

        public override void Initialize()
        {
            InfoLog("开始初始化 ModbusTCP 微反应器设备");

            try
            {
                base.Initialize();

                _deviceData.Clear();

                InfoLog("ModbusTCP 微反应器设备初始化完成");
            }
            catch (Exception ex)
            {
                ErrorLog("初始化失败", ex);
                throw;
            }
        }

        public override void Shutdown()
        {
            InfoLog("开始关闭 ModbusTCP 微反应器设备");
            try
            {
                var stopTask = StopAllActiveStatesAsync();
                stopTask.Wait(TimeSpan.FromSeconds(5));
                InfoLog("ModbusTCP 微反应器设备关闭完成");
            }
            catch (Exception ex)
            {
                ErrorLog("关闭失败", ex);
                throw;
            }
        }

        protected override async Task<bool> OnConnectAsync()
        {
            InfoLog("ModbusTCP 微反应器设备连接");
            await Task.Delay(100);
            return true;
        }

        protected override async Task<bool> OnDisconnectAsync()
        {
            InfoLog("ModbusTCP 微反应器设备断开连接");
            await StopAllActiveStatesAsync();
            await Task.Delay(100);
            return true;
        }

        protected override async Task<bool> OnCheckConnectionAsync()
        {
            await Task.Delay(50);
            return true;
        }
    }

    // ============================================================
    // SmartControlLogger - 修复版,保证日志永远在记录
    // ============================================================
    public class SmartControlLogger
    {
        private string _logFilePath;
        private readonly object _logLock = new object();
        private StreamWriter _logWriter;
        private bool _isInitialized = false;
        private string _currentFlowName = "";

        public void EnsureInitialized(string flowName)
        {
            if (_isInitialized) return;
            Initialize(flowName);
        }

        public void ForceReinitialize(string flowName)
        {
            try
            {
                lock (_logLock)
                {
                    if (_isInitialized && _logWriter != null)
                    {
                        try
                        {
                            _logWriter.WriteLine();
                            _logWriter.WriteLine("=".PadRight(80, '='));
                            _logWriter.WriteLine($"日志重建于: {DateTime.Now:yyyy-MM-dd HH:mm:ss}");
                            _logWriter.WriteLine("=".PadRight(80, '='));
                            _logWriter.Dispose();
                        }
                        catch { /* 这是另外写的一份明细日志，写不进去不能影响控制 */ }
                        _logWriter = null;
                    }
                    _isInitialized = false;
                }

                Initialize(flowName);
            }
            catch (Exception ex)
            {
                Console.WriteLine($"日志强制重建失败: {ex.Message}");
            }
        }

        public void Initialize(string flowName)
        {
            try
            {
                string logDirectory = Path.Combine(
                    AppDomain.CurrentDomain.BaseDirectory,
                    "ControlLogs",
                    DateTime.Now.ToString("yyyy-MM-dd")
                );

                Directory.CreateDirectory(logDirectory);

                string fileName = $"TempControl_{flowName}_{DateTime.Now:HHmmss}.log";
                _logFilePath = Path.Combine(logDirectory, fileName);
                _currentFlowName = flowName;

                lock (_logLock)
                {
                    _logWriter?.Dispose();
                    _logWriter = new StreamWriter(_logFilePath, append: true, encoding: System.Text.Encoding.UTF8)
                    {
                        AutoFlush = true
                    };

                    _isInitialized = true;

                    _logWriter.WriteLine("=".PadRight(80, '='));
                    _logWriter.WriteLine("经典串级 PID 温度控制系统日志");
                    _logWriter.WriteLine($"流程/任务名称: {flowName}");
                    _logWriter.WriteLine($"开始时间: {DateTime.Now:yyyy-MM-dd HH:mm:ss}");
                    _logWriter.WriteLine($"日志文件: {fileName}");
                    _logWriter.WriteLine("控制策略: 经典串级 PID (PI(D) + 前馈 + 抗饱和)");
                    _logWriter.WriteLine("内环说明: 由循环器自带 PID 处理(夹套油温),本驱动只控外环");
                    _logWriter.WriteLine("Kd 用'测量值变化率',防止目标突变时微分冲击");
                    _logWriter.WriteLine("简单限幅,不做动态限幅,让 PID 自由发挥");
                    _logWriter.WriteLine("=".PadRight(80, '='));
                    _logWriter.WriteLine();
                }
            }
            catch (Exception ex)
            {
                Console.WriteLine($"日志初始化失败: {ex.Message}");
            }
        }

        public void LogControlStart(string deviceId, string circulatorId)
        {
            EnsureInitialized("AutoStart");
            WriteLog("INFO", "启动智能温度控制系统", $"设备ID: {deviceId}, 循环器ID: {circulatorId}");
        }

        public void LogTemperatureReading(string sensorName, double actualTemp, double targetTemp, double error)
        {
            EnsureInitialized("AutoStart");
            WriteLog("DATA", $"温度读取 {sensorName}",
                $"物料温度: {actualTemp:F2}℃, 目标: {targetTemp:F2}℃, 偏差: {error:F2}℃");
        }

        public void LogStabilityCheck(string sensorName, bool isStable, string details)
        {
            EnsureInitialized("AutoStart");
            WriteLog("STABILITY", $"{sensorName}稳定性",
                $"稳定: {(isStable ? "是" : "否")}, 详情: {details}");
        }

        public void LogSystemStable()
        {
            EnsureInitialized("AutoStart");
            WriteLog("SUCCESS", "系统整体稳定", "可以开始进料反应");
        }

        public void LogWarning(string message, string details = "")
        {
            EnsureInitialized("AutoStart");
            WriteLog("WARN", message, details);
        }

        public void LogError(string message, Exception ex = null)
        {
            EnsureInitialized("AutoStart");
            string details = ex != null ? $"异常: {ex.Message}\n堆栈: {ex.StackTrace}" : "";
            WriteLog("ERROR", message, details);
        }

        public void LogInfo(string message, string details = "")
        {
            EnsureInitialized("AutoStart");
            WriteLog("INFO", message, details);
        }

        public void LogSuccess(string message, string details = "")
        {
            EnsureInitialized("AutoStart");
            WriteLog("SUCCESS", message, details);
        }

        public void LogDebug(string message, string details = "")
        {
            EnsureInitialized("AutoStart");
            WriteLog("DEBUG", message, details);
        }

        private void WriteLog(string level, string message, string details = "")
        {
            if (!_isInitialized || _logWriter == null) return;

            try
            {
                lock (_logLock)
                {
                    if (_logWriter == null) return;
                    var timestamp = DateTime.Now.ToString("HH:mm:ss.fff");
                    var threadId = Thread.CurrentThread.ManagedThreadId.ToString().PadLeft(3);

                    _logWriter.WriteLine($"[{timestamp}] [{level.PadRight(8)}] [T{threadId}] {message}");

                    if (!string.IsNullOrEmpty(details))
                    {
                        foreach (var line in details.Split('\n'))
                        {
                            if (!string.IsNullOrWhiteSpace(line))
                            {
                                _logWriter.WriteLine($"{"".PadRight(25)} | {line.Trim()}");
                            }
                        }
                    }
                    _logWriter.WriteLine();
                }
            }
            catch (Exception ex)
            {
                Console.WriteLine($"写日志失败: {ex.Message}");
            }
        }

        public void Close()
        {
            if (!_isInitialized) return;

            try
            {
                lock (_logLock)
                {
                    if (_logWriter != null)
                    {
                        _logWriter.WriteLine("=".PadRight(80, '='));
                        _logWriter.WriteLine($"日志结束: {DateTime.Now:yyyy-MM-dd HH:mm:ss}");
                        _logWriter.WriteLine("=".PadRight(80, '='));

                        _logWriter.Dispose();
                        _logWriter = null;
                    }
                    _isInitialized = false;
                }
            }
            catch (Exception ex)
            {
                Console.WriteLine($"关闭日志失败: {ex.Message}");
            }
        }
    }

    // ============================================================
    // SystemStabilityStatus
    // ============================================================
    public class SystemStabilityStatus
    {
        private volatile bool _tt1001Stable = false;
        private volatile bool _tt1002Stable = false;
        private volatile bool _tt1003Stable = false;

        public bool TT1001_Stable
        {
            get => _tt1001Stable;
            set => _tt1001Stable = value;
        }

        public bool TT1002_Stable
        {
            get => _tt1002Stable;
            set => _tt1002Stable = value;
        }

        public bool TT1003_Stable
        {
            get => _tt1003Stable;
            set => _tt1003Stable = value;
        }

        public bool IsSystemStable => _tt1001Stable || _tt1002Stable || _tt1003Stable;

        public string GetStatusReport()
        {
            return string.Format(
                "经典 PID 控制系统稳定性状态(OR 判据):\n" +
                "  TT1001: {0}\n" +
                "  TT1002: {1}\n" +
                "  TT1003: {2}\n" +
                "  整体: {3}",
                _tt1001Stable ? "稳定" : "调节中",
                _tt1002Stable ? "稳定" : "调节中",
                _tt1003Stable ? "稳定" : "调节中",
                IsSystemStable ? "已稳定(任一路达标)" : "调节中");
        }
    }
}