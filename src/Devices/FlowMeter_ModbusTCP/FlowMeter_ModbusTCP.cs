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
    public partial class FlowMeter_ModbusTCP : Device, IDeviceUIInteraction,IControllableDevice, IFlowLifecycleAware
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
        //  新增：状态变化事件（设备驱动 → UI）
        public event EventHandler<DeviceControlStateChangedEventArgs> ControlStateChanged;

        //模拟相关
        private double _simulatedFlow = 0;
        private double _flowTrend = 0;
        private DateTime _lastSimulationTime = DateTime.Now;

        // 新增：流量轮询
        private Task _currentFlowPollingTask;
        private CancellationTokenSource _flowPollingTaskCts;

        // ── 参数转换辅助方法 ──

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


        // ── 设备初始化和其他方法 ──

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

        // ── IFlowLifecycleAware Implementation ──

        public virtual async Task<bool> OnFlowStartedAsync(FlowStartContext context)
        {
            try
            {
                InfoLog($"密度修正ModbusTCP流量计流程开始: {context.FlowName}");

                ClearActiveStates();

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

        // ── 基类重写方法 ──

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

                ClearActiveStates();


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

    }
}