using System;
using System.Collections.Generic;
using System.Collections.ObjectModel;
using System.ComponentModel.Composition;
using System.Diagnostics;
using System.Linq;
using System.Threading;
using System.Threading.Tasks;
using DevicePlugins.Devices;
using MaxChemical.Core;
using MaxChemical.Logging;

namespace TemperatureCirculator_ModbusTCP
{
    [Export(typeof(IDevice))]
    public partial class TemperatureCirculator_ModbusTCP : Device, IDeviceUIInteraction, IControllableDevice, IFlowLifecycleAware
    {
        /// <summary>可监控参数白名单:声明了的才出现在监控界面并被自动采集,
        /// 其余输出参数(状态/回显/上下限等)不进入监控体系;取数复用既有读命令。</summary>
        public override IReadOnlyList<CollectableParameter> CollectableParameters { get; } = new[]
        {
            new CollectableParameter("ActualTemperature", "实际温度", "℃", source: "获取实际温度", isKey: true),
        };

        /// <summary>采集间隔(毫秒):控制通信与日志量。</summary>
        public override int AutoCollectIntervalMs => 2000;

        public event EventHandler<DeviceControlStateChangedEventArgs> ControlStateChanged;
        private readonly ILogService _logger;

        // 设备运行状态
        private double _setTemperature = 25.0;
        private double _actualTemperature = 25.0;
        private bool _isCycleRunning = false;
        private bool _isHeatingRunning = false;
        private bool _isCoolingRunning = false;
        private DateTime _startTime;
        private readonly object _stateLock = new object();

        // 状态跟踪相关字段

        // 状态轮询相关
        private CancellationTokenSource _statusPollingCts;
        private Task _statusPollingTask;
        private const int StatusPollingIntervalMs = 1000;
        // ═══ 命令节流(防止短时间连续发送命令导致设备拒绝/回滚)═══
        private DateTime _lastCommandTime = DateTime.MinValue;
        // ═══════════════════════════════════════════════════════
        //  单位常量(全项目统一标准)
        // ═══════════════════════════════════════════════════════
        private const string UnitTemperature = "℃";
        private readonly TimeSpan _minCommandInterval = TimeSpan.FromMilliseconds(800); // 命令最小间隔
        private readonly SemaphoreSlim _commandThrottleSemaphore = new SemaphoreSlim(1, 1);

        /// <summary>
        /// 命令节流:确保两次命令之间至少间隔 _minCommandInterval
        /// 用于防止高低温循环器在短时间内收到多条命令时静默回滚寄存器
        /// </summary>
        private async Task EnsureCommandIntervalAsync(string commandName)
        {
            await _commandThrottleSemaphore.WaitAsync().ConfigureAwait(false);
            try
            {
                var elapsed = DateTime.Now - _lastCommandTime;
                if (elapsed < _minCommandInterval)
                {
                    var waitTime = _minCommandInterval - elapsed;
                    InfoLog($"[命令节流] {commandName} 等待 {waitTime.TotalMilliseconds:F0}ms 以保证最小命令间隔");
                    await Task.Delay(waitTime).ConfigureAwait(false);
                }
                _lastCommandTime = DateTime.Now;
            }
            finally
            {
                _commandThrottleSemaphore.Release();
            }
        }

        public TemperatureCirculator_ModbusTCP()
        {
            _logger = LogManager.GetLogger<TemperatureCirculator_ModbusTCP>();

            Name = "高低温循环器";
            Manufacturer = "ModbusTCP高低温循环器";
            Category = DeviceCategories.PublicWorks;
            ComId = "TC0101";

            ConnectionManager = DeviceConnectionManagerFactory.GetInstance();

            AllowedRegions = new List<RegionType>()
            {
                RegionType.Feed,
                RegionType.PreHeat,
                RegionType.Reaction,
                RegionType.Quench,
                RegionType.PostProcess
            };

            ImageLocation = "CUSTOM_CONTROL:TemperatureControlSystemControl";

            Parameters.Variables.Add(new StringParameter("DeviceId", "TC0101")
            {
                Options = new ObservableCollection<string>(new List<string>() { "TC0101", "TC0201" }),
                HelpText = "ModbusTCP设备ID"
            });

            InitializeCommands();
            // 只差「做哪一个」的几条指令并成一条（Device.MergeCommands）：原来的还在、还能执行，老流程不受影响
            MergeCommands("循环", "启动或者停止循环", "动作", ("启动", "启动循环"), ("停止", "停止循环"));
            MergeCommands("加热", "启动或者停止加热", "动作", ("启动", "启动加热"), ("停止", "停止加热"));
            MergeCommands("制冷", "启动或者停止制冷", "动作", ("启动", "启动制冷"), ("停止", "停止制冷"));
        }

        // ── 基类重写方法 ──

        public override void Initialize()
        {
            InfoLog("开始初始化高低温循环器设备");

            try
            {
                base.Initialize();

                lock (_stateLock)
                {
                    _setTemperature = 25.0;
                    _actualTemperature = 25.0;
                    _isCycleRunning = false;
                    _isHeatingRunning = false;
                    _isCoolingRunning = false;
                }

                ClearActiveStates();

                InfoLog("高低温循环器设备初始化完成");
            }
            catch (Exception ex)
            {
                ErrorLog("高低温循环器设备初始化失败", ex);
                throw;
            }
        }

        public override void Shutdown()
        {
            InfoLog("开始关闭高低温循环器设备");

            try
            {
                var stopPollingTask = StopStatusPollingAsync();
                stopPollingTask.Wait(TimeSpan.FromSeconds(3));

                var stopTask = StopAllActiveStatesAsync();
                stopTask.Wait(TimeSpan.FromSeconds(5));

                lock (_stateLock)
                {
                    _isCycleRunning = false;
                    _isHeatingRunning = false;
                    _isCoolingRunning = false;
                    InfoLog("高低温循环器设备运行已停止");
                }

                base.Shutdown();
                InfoLog("高低温循环器设备关闭完成");
            }
            catch (Exception ex)
            {
                ErrorLog("高低温循环器设备关闭失败", ex);
                throw;
            }
        }

        protected override async Task<bool> OnConnectAsync()
        {
            InfoLog("高低温循环器连接");
            await Task.Delay(100);
            return true;
        }

        protected override async Task<bool> OnDisconnectAsync()
        {
            InfoLog("高低温循环器断开连接");
            await StopAllActiveStatesAsync();
            await Task.Delay(100);
            return true;
        }

        protected override async Task<bool> OnCheckConnectionAsync()
        {
            await Task.Delay(50);
            return true;
        }

        private Func<DeviceParameters, Task<DeviceParameters>> WrapAction(
     string commandName,
     Func<DeviceParameters, Task<DeviceParameters>> innerAsync)
            => WrapCommandAsync(_logger, "[命令", commandName, innerAsync, before: () => EnsureCommandIntervalAsync(commandName));
    }
}