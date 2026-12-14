using DevicePlugins.Devices;
using MaxChemical.Core;
using MaxChemical.Logging;
using System.Collections.Concurrent;
using System.Collections.ObjectModel;
using System.ComponentModel.Composition;
using System.Diagnostics;
using System.IO.Ports;

namespace HighPreactor_ModbusRTU
{
    [Export(typeof(IDevice))]
    public partial class HighPreactor_ModbusRTU : Device, IFlowLifecycleAware, IDeviceScreen
    {
        /// <summary>可监控参数白名单:声明了的才出现在监控界面并被自动采集,
        /// 其余输出参数(状态/回显/上下限等)不进入监控体系;取数复用既有读命令。</summary>
        public override IReadOnlyList<CollectableParameter> CollectableParameters { get; } = new[]
        {
            new CollectableParameter("BathTemperaturePv", "釜温PV", "℃", source: "获取可视化界面参数", isKey: true),
            new CollectableParameter("FurnacePv", "炉温PV", "℃", source: "获取可视化界面参数"),
            // 该寄存器实际按 Bar 计量(模拟路径 SimPressureBar、「获取压力」命令日志均为 Bar;
            // 命令输出模板标注的 Mpa 是历史笔误),白名单单位以 Bar 为准
            new CollectableParameter("Pressure", "反应釜压力", "Bar", source: "获取可视化界面参数"),
            new CollectableParameter("SpeedPv", "搅拌PV", "RPM", source: "获取可视化界面参数"),
        };

        /// <summary>采集间隔(毫秒)。</summary>
        public override int AutoCollectIntervalMs => 3000;

        private readonly ILogService _logger;

        // 通信层重试参数
        private const int MaxRetries = 3;       // 总共尝试 3 次
        private const int RetryDelayMs = 100;   // 重试间隔 100ms

        // ─────────── 模拟模式:自加热物理状态 ───────────
        // 微型反应釜自带加热炉,温度由「自身设定温度 + 加热开关」决定(不由高低温设备控制)。
        // 釜温从锚点按恒定斜率一阶趋近目标温度;加热关闭时回落到环境温度。
        private readonly object _simLock = new object();
        private double _simSetpointC = SimulationHub.AmbientTemperatureC;   // 设定温度 SV(℃)
        private double _simAnchorC = SimulationHub.AmbientTemperatureC;     // 上次改变目标时的釜温(℃)
        private DateTime _simAnchorTime = DateTime.Now;                     // 上次改变目标的时刻
        private double _simStirRpm = 0;                                     // 搅拌速度 SV(RPM)
        private bool _simStirOn = false;                                    // 搅拌启停
        private bool _simHeatOn = false;                                    // 加热开关
        private const double SimRampCPerSec = 0.8;                         // 釜温升降速率(℃/秒)

        // 当前釜温(锁内计算):加热开→趋近设定温度;加热关→趋近环境温度。纯时间函数,读取无副作用。
        private double SimBathTempNoLock()
        {
            double target = _simHeatOn ? _simSetpointC : SimulationHub.AmbientTemperatureC;
            double elapsed = Math.Max(0.0, (DateTime.Now - _simAnchorTime).TotalSeconds);
            double diff = target - _simAnchorC;
            double step = Math.Sign(diff) * Math.Min(Math.Abs(diff), SimRampCPerSec * elapsed);
            return _simAnchorC + step;
        }

        // 改变设定温度/加热状态前调用,以当前釜温为新锚点,保持温度曲线连续、无跳变。
        private void SimReanchorNoLock()
        {
            _simAnchorC = SimBathTempNoLock();
            _simAnchorTime = DateTime.Now;
        }

        private double SimBathTemperatureC() { lock (_simLock) { return SimBathTempNoLock(); } }
        private double SimFurnaceTemperatureC() { lock (_simLock) { return SimBathTempNoLock() + 5.0; } } // 炉温略高于釜温
        // 釜压随温度升高(饱和蒸气压近似):环境 ~1 Bar,每高 1℃ 增 ~0.02 Bar。
        private double SimPressureBar(double bathC) => 1.0 + Math.Max(0.0, bathC - SimulationHub.AmbientTemperatureC) * 0.02;


        public HighPreactor_ModbusRTU()
        {
            _logger = LogManager.GetLogger<HighPreactor_ModbusRTU>();

            DeviceId = "HP0001";
            Name = "微型反应釜";
            Manufacturer = "ModbusRTU 微型反应釜";
            ImageLocation = "pack://siteoforigin:,,,/Resources/DeviceIcon/highpreactor.png";
            Category = DeviceCategories.Reactors;
            ComId = "HP0001"; // 默认设备ID
            ConnectionManager = DeviceConnectionManagerFactory.GetInstance();
            AllowedRegions = new List<RegionType>()
            {
                RegionType.Feed,
                RegionType.PreHeat,
                RegionType.Reaction,
                RegionType.Quench,
                RegionType.PostProcess
            };

            Parameters.Variables.Add(new StringParameter("DeviceId", "HP0001", "ModbusRTU设备ID")
            {
                Options = new ObservableCollection<string>() { "HP0001", "HP0002", "HP0003", "HP0004", "HP0005" },
            });

            Parameters.Variables.Add(new NumberParameter("SlaveId", 1, 254, 1, "从站ID"));

            Parameters.Variables.Add(new StringParameter("串口号", "COM1")
            {
                Options = new ObservableCollection<string>() { "COM1", "COM2", "COM3", "COM4", "COM5", "COM6", "COM7" }
            });

            Parameters.Variables.Add(new StringParameter("波特率", "9600")
            {
                Options = new ObservableCollection<string>() { "4800", "9600", "19200", "38400", "57600", "115200", "230400" }
            });

            Parameters.Variables.Add(new StringParameter("校验位", "None")
            {
                Options = new ObservableCollection<string>() { "None", "Odd", "Even", "Mark", "Space" }
            });

            Parameters.Variables.Add(new StringParameter("数据位", "8")
            {
                Options = new ObservableCollection<string>() { "5", "6", "7", "8" }
            });

            Parameters.Variables.Add(new StringParameter("停止位", "One")
            {
                Options = new ObservableCollection<string>() { "None", "One", "Two", "OnePointFive" }
            });

            // 通信方式
            Parameters.Variables.Add(new StringParameter("通信方式", "Direct", "通信方式")
            {
                Options = new ObservableCollection<string>() { "Direct", "PLC", "ModbusTcp", "ZLanGateway", "RemoteServer" }
            });

            // Modbus 从机站号 (1~254)
            Parameters.Variables.Add(new NumberParameter("Modbus站号", 1, 254, 1, "Modbus 从机站号 (1~254)"));

            // 自建云服务器参数（仅"通信方式=RemoteServer"时生效）
            Parameters.Variables.Add(new StringParameter("DTU序列号", "HTLWVDTTHLJV", "DTU 登录包(序列号)，需与云服务器侧该设备的 DTU 一致"));

            // 经网关走 MQTT（通信方式里多一个 Mqtt，要填 MQTT设备编号）
            DeviceParameterOptions.AddMqtt(Parameters);

            // 初始化命令
            InitializeCommands();
        }


        /// <summary>
        /// 声明本驱动支持通过 ZLAN 网关通信。
        /// </summary>
        public override bool SupportsZLanGateway => true;

        public string ScreenKey => "HighPreactorScreen";


        /// <summary>
        /// ZLanGateway 模式下的连接实现。发送 Modbus 读寄存器命令,若收到合法应答则视为连通。
        /// </summary>
        protected override async Task<bool> OnConnectViaGatewayAsync()
        {
            try
            {
                InfoLog("通过 ZLAN 网关测试连接");
                byte[] sendCmd = BuildReadCmd(register: 251, count: 1);
                var pressure = await SendAndReceiveWrapperAsync(sendCmd, CancellationToken.None, SendAndParseInt16Async);
                InfoLog($"网关连接成功,当前搅拌速度 PV {pressure}");
                return true;
            }
            catch (TimeoutException)
            {
                ErrorLog("网关连接超时:链路通但设备无应答");
                return false;
            }
            catch (Exception e)
            {
                ErrorLog("网关连接失败", e);
                return false;
            }
        }


        public Task<bool> OnFlowCompletedAsync(FlowCompletionContext context)
        {
            return Task.FromResult(true);
        }

        public Task<bool> OnFlowFailedAsync(FlowFailureContext context)
        {
            return Task.FromResult(true);
        }

        public Task<bool> OnFlowStartedAsync(FlowStartContext context)
        {
            return Task.FromResult(true);
        }


        // ── 命令包装(日志 + 异常封装) ──

        private Func<DeviceParameters, DeviceParameters> WrapAction(string commandName, Func<DeviceParameters, Task<DeviceParameters>> innerAsync)
            => WrapCommand(_logger, "[ModbusRTU 微型反应釜", commandName, innerAsync);

        private Func<DeviceParameters, Task<DeviceParameters>> AsyncWrapAction(
            string commandName, Func<DeviceParameters, Task<DeviceParameters>> innerAsync)
            => WrapCommandAsync(_logger, "[ModbusRTU 微型反应釜", commandName, innerAsync);
    }
}
