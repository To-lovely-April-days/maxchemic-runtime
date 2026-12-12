using DevicePlugins.Devices;
using MaxChemical.Core;
using MaxChemical.Logging;
using System.Collections.Concurrent;
using System.Collections.ObjectModel;
using System.ComponentModel.Composition;
using System.Diagnostics;
using System.IO.Ports;

namespace DynamicTubularReactor_ModbusRTU
{
    [Export(typeof(IDevice))]
    public partial class DynamicTubularReactor_ModbusRTU : Device, IFlowLifecycleAware, IDeviceScreen
    {
        /// <summary>可监控参数白名单:声明了的才出现在监控界面并被自动采集,
        /// 其余输出参数(状态/回显/上下限等)不进入监控体系;取数复用既有读命令。</summary>
        public override IReadOnlyList<CollectableParameter> CollectableParameters { get; } = new[]
        {
            new CollectableParameter("Temperature", "釜温", "℃", source: "获取所有数据", isKey: true),
            new CollectableParameter("Pressure", "压力", "MPa", source: "获取所有数据"),
            new CollectableParameter("PV", "搅拌转速PV", "RPM", source: "获取所有数据"),
        };

        /// <summary>采集间隔(毫秒):控制通信与日志量。</summary>
        public override int AutoCollectIntervalMs => 2000;

        private readonly ILogService _logger;

        private Task _dataTask;
        private CancellationTokenSource _dataCts;

        // 通信层重试参数
        private const int MaxRetries = 3;       // 总共尝试 3 次
        private const int RetryDelayMs = 100;   // 重试间隔 100ms

        public string ScreenKey => "DynamicTubularReactor";
        //4A 9B连接线
        public DynamicTubularReactor_ModbusRTU()
        {
            _logger = LogManager.GetLogger<DynamicTubularReactor_ModbusRTU>();

            DeviceId = "DTR0001";
            Name = "100ml动态管式反应釜";
            Manufacturer = "ModbusRTU 100ml动态管式反应釜";
            ImageLocation = "pack://siteoforigin:,,,/Resources/DeviceIcon/DynamicTubularReactor_CY.png";
            Category = DeviceCategories.Reactors;
            ComId = "DTR0001"; // 默认设备ID
            ConnectionManager = DeviceConnectionManagerFactory.GetInstance();
            AllowedRegions = new List<RegionType>()
            {
                RegionType.Feed,
                RegionType.PreHeat,
                RegionType.Reaction,
                RegionType.Quench,
                RegionType.PostProcess
            };

            Parameters.Variables.Add(new StringParameter("DeviceId", "DTR0001", "ModbusRTU设备ID")
            {
                Options = new ObservableCollection<string>() { "DTR0001", "DTR0002", "DTR0003", "DTR0004", "DTR0005" },
            });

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
            Parameters.Variables.Add(new StringParameter("DTU序列号", "HT8HTPA666ES", "DTU 登录包(序列号)，需与云服务器侧该设备的 DTU 一致"));
            // 32位浮点字节序 (Modbus 协议不规定，由设备决定，需现场确认)
            Parameters.Variables.Add(new StringParameter("浮点字节序", "ABCD", "32位浮点字节序：ABCD=大端, CDAB=字交换, BADC=字节交换, DCBA=小端")
            {
                Options = new ObservableCollection<string>() { "ABCD", "CDAB", "BADC", "DCBA" }
            });

            InitializeCommands();
            // 这几条单读的，读回来的东西「获取所有数据」里都有：收起来，指令库里只留全读的（Device.FoldReadsInto），老流程不受影响
            FoldReadsInto("获取所有数据", "获取搅拌 SV", "获取搅拌 PV", "获取反应釜温度", "获取反应釜压力", "获取搅拌 ON/OFF");
        }


        /// <summary>
        /// 声明本驱动支持通过 ZLAN 网关通信。
        /// </summary>
        public override bool SupportsZLanGateway => true;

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


        protected override async Task<bool> OnConnectViaGatewayAsync()
        {
            try
            {
                InfoLog("通过 ZLAN 网关测试连接");
                byte[] sendCmd = BuildReadCmd(register: 15, count: 1);
                var pressure = await SendAndParseInt16Async(sendCmd, CancellationToken.None);
                InfoLog($"网关连接成功,当前报警状态 {pressure}");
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


        // ── 命令包装(日志 + 异常封装) ──

        private Func<DeviceParameters, DeviceParameters> WrapAction(string commandName, Func<DeviceParameters, Task<DeviceParameters>> innerAsync)
            => WrapCommand(_logger, "[ModbusRTU100ml动态管式反应釜", commandName, innerAsync);

        private Func<DeviceParameters, Task<DeviceParameters>> AsyncWrapAction(
            string commandName, Func<DeviceParameters, Task<DeviceParameters>> innerAsync)
            => WrapCommandAsync(_logger, "[ModbusRTU平流输液泵命令", commandName, innerAsync);
    }
}
