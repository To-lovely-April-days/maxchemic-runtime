using System;
using System.Collections.Generic;
using System.Collections.ObjectModel;
using System.ComponentModel.Composition;
using System.Diagnostics;
using System.Globalization;
using System.IO.Ports;
using System.Linq;
using System.Threading;
using System.Threading.Tasks;
using DevicePlugins.Devices;
using MaxChemical.Core;
using MaxChemical.Logging;

namespace PeristalticPumps_ModbusTCP
{
    [Export(typeof(IDevice))]
    public partial class PeristalticPumps_ModbusTCP : Device, IDeviceUIInteraction, IControllableDevice, IFlowLifecycleAware
    {
        // ── 流程暂停 / 恢复 / 停止时对设备做什么 ──

        // 恢复时把暂停前的泵速带回去；记账的事基类管
        protected override Task OnResumeStateAsync(DeviceActiveState state)
        {
            var resumeParams = new DeviceParameters();
            if (state.StateData is double speed)
                resumeParams.Variables.Add(new NumberParameter("TargetSpeed", 0, 5000, speed, "目标泵速"));
            return RunCommandByNameAsync(state.ResumeCommand, resumeParams);
        }

        public event EventHandler<DeviceControlStateChangedEventArgs> ControlStateChanged;
        private readonly ILogService _logger;
        private bool _isRunning = false;
        private double _currentSpeed = 0;
        private DateTime _startTime;
        private readonly object _stateLock = new object();

        // *** 状态跟踪相关字段 ***

        // 泵速轮询任务和任务取消令牌
        private Task _dataPollingTask;
        private CancellationTokenSource _dataPollingCts;


        private CancellationTokenSource _statusPollingCts;
        private Task _statusPollingTask;
        private const int StatusPollingIntervalMs = 1000; // 每1秒轮询一次
        // ═══════════════════════════════════════════════════════
        //  单位常量(全项目统一标准)
        // ═══════════════════════════════════════════════════════
        private const string UnitTemperature = "℃";
        private const string UnitPressure = "MPa";
        private const string UnitFlow = "mL/min";
        private const string UnitPumpSpeed = "RPM";

        /// <summary>可监控参数白名单:声明了的才出现在监控界面并被自动采集,
        /// 其余输出参数(状态/回显/上下限等)不进入监控体系;取数复用既有读命令。</summary>
        public override IReadOnlyList<CollectableParameter> CollectableParameters { get; } = new[]
        {
            new CollectableParameter("FlowRate", "出口流量", "mL/min", source: "获取出口流量", isKey: true),
            new CollectableParameter("PumpSpeed", "泵速", "RPM", source: "获取泵速"),
            new CollectableParameter("Pressure", "出口压力", "MPa", source: "获取出口压力"),
            new CollectableParameter("Temperature", "出口温度", "℃", source: "获取出口温度"),
        };

        /// <summary>一轮采 4 条命令，间隔放宽到 2 秒控制通信负载。</summary>
        public override int AutoCollectIntervalMs => 2000;

        public PeristalticPumps_ModbusTCP()
        {
            _logger = LogManager.GetLogger<PeristalticPumps_ModbusTCP>();

            Name = "柱塞泵";
            Manufacturer = "ModbusTCP柱塞泵";
            Category = DeviceCategories.Pumps;
            ComId = "P0101"; // 对应ModbusTCP设备映射ID

            ConnectionManager = DeviceConnectionManagerFactory.GetInstance();

            AllowedRegions = new List<RegionType>()
            {
                RegionType.Feed,
                RegionType.PreHeat,
                RegionType.Reaction,
                RegionType.Quench,
                RegionType.PostProcess
            };

            //ImageLocation = "pack://siteoforigin:,,,/Resources/DeviceIcon/Pistonpumps.png";
            ImageLocation = "CUSTOM_CONTROL:PistonPumpControl";
            Parameters.Variables.Add(new StringParameter("DeviceId", "P0101")
            {
                Options = new ObservableCollection<string>(new List<string>() { "P0101", "P0111", "P0121" }),
                HelpText = "ModbusTCP设备ID"
            });

            InitializeCommands();
            // 只差「做哪一个」的几条指令并成一条（Device.MergeCommands）：原来的还在、还能执行，老流程不受影响
            MergeCommands("启停泵", "启动或者停止泵", "动作", ("启动", "启动泵"), ("停止", "停止泵"));
            // 四条单读拼成一条全读（Device.AddReadAll）：发给设备的和单读一样；单读收起来，老流程照样能跑
            AddReadAll("获取所有数据", "一次读回泵速、出口压力、出口温度、出口流量", "获取泵速", "获取出口压力", "获取出口温度", "获取出口流量");
        }

        // ── 基类重写方法 ──

        public override void Initialize()
        {
            InfoLog("开始初始化ModbusTCP蠕动泵设备");

            try
            {
                base.Initialize();

                lock (_stateLock)
                {
                    _isRunning = false;
                    _currentSpeed = 0;
                }

                ClearActiveStates();

                InfoLog("ModbusTCP蠕动泵设备初始化完成");
            }
            catch (Exception ex)
            {
                ErrorLog("ModbusTCP蠕动泵设备初始化失败", ex);
                throw;
            }
        }

        public override void Shutdown()
        {
            InfoLog("开始关闭ModbusTCP蠕动泵设备");

            try
            {
                // 先停止状态轮询
                var stopPollingTask = StopStatusPollingAsync();
                stopPollingTask.Wait(TimeSpan.FromSeconds(3));

                var stopTask = StopAllActiveStatesAsync();
                stopTask.Wait(TimeSpan.FromSeconds(5));

                lock (_stateLock)
                {
                    if (_isRunning)
                    {
                        _isRunning = false;
                        _currentSpeed = 0;
                        InfoLog("ModbusTCP蠕动泵设备运行已停止");
                    }
                }

                base.Shutdown();
                InfoLog("ModbusTCP蠕动泵设备关闭完成");
            }
            catch (Exception ex)
            {
                ErrorLog("ModbusTCP蠕动泵设备关闭失败", ex);
                throw;
            }
        }

        protected override async Task<bool> OnConnectAsync()
        {
            InfoLog("ModbusTCP蠕动泵连接");
            await Task.Delay(100);
            return true;
        }

        protected override async Task<bool> OnDisconnectAsync()
        {
            InfoLog("ModbusTCP蠕动泵断开连接");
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
            => WrapCommand(_logger, "[ModbusTCP蠕动泵命令", commandName, innerAsync);
    }
}