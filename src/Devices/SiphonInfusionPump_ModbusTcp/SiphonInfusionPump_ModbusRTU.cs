using DevicePlugins.Devices;
using MaxChemical.Core;
using MaxChemical.Logging;
using System.Collections.Concurrent;
using System.Collections.ObjectModel;
using System.ComponentModel.Composition;
using System.Diagnostics;

namespace SiphonInfusionPump_ModbusTcp
{
    [Export(typeof(IDevice))]
    public partial class SiphonInfusionPump_ModbusRTU : Device, IFlowLifecycleAware, IDeviceScreen
    {
        private readonly ILogService _logger;

        // 实时压力轮询任务相关
        private Task _dataTask;
        private CancellationTokenSource _dataCts;

        // 通信层重试参数
        private const int MaxRetries = 3;       // 总共尝试 3 次
        private const int RetryDelayMs = 100;   // 重试间隔 100ms

        public SiphonInfusionPump_ModbusRTU()
        {
            _logger = LogManager.GetLogger<SiphonInfusionPump_ModbusRTU>();

            DeviceId = "SIP0001";
            Name = "平流泵";
            Manufacturer = "ModbusRTU平流输液泵";
            ImageLocation = "pack://siteoforigin:,,,/Resources/DeviceIcon/SiphonInfusionPump_CY.png";
            Category = DeviceCategories.Pumps;
            ComId = "SIP0001";
            ConnectionManager = DeviceConnectionManagerFactory.GetInstance();
            AllowedRegions = new List<RegionType>()
            {
                RegionType.Feed,
                RegionType.PreHeat,
                RegionType.Reaction,
                RegionType.Quench,
                RegionType.PostProcess
            };

            Parameters.Variables.Add(new StringParameter("DeviceId", "SIP0001", "ModbusRTU设备ID")
            {
                Options = new ObservableCollection<string>() { "SIP0001", "SIP0002", "SIP0003", "SIP0004", "SIP0005" },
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
                Options = new ObservableCollection<string>() { "Direct", "PLC", "ModbusTcp", "ZLanGateway" }
            });

            // Modbus 从机站号 (1~254)
            Parameters.Variables.Add(new NumberParameter("Modbus站号", 1, 254, 1, "Modbus 从机站号 (1~254)"));

            InitializeCommands();
            // 只差「做哪一个」的几条指令并成一条（Device.MergeCommands）：原来的还在、还能执行，老流程不受影响
            MergeCommands("启停泵", "启动或者停止泵", "动作", ("启动", "启动泵"), ("停止", "停止泵"));
            // 这几条单读的，读回来的东西「获取所有数据」里都有：收起来，指令库里只留全读的（Device.FoldReadsInto），老流程不受影响
            FoldReadsInto("获取所有数据", "获取实时压力", "获取流量");
        }


        /// <summary>
        /// 声明本驱动支持通过 ZLAN 网关通信。
        /// </summary>
        public override bool SupportsZLanGateway => true;

        /// <summary>
        ///
        /// </summary>
        public string ScreenKey => "SiphonInfusionPump";

        /// <summary>可监控参数白名单:声明了的才出现在监控界面并被自动采集,
        /// 其余输出参数(状态/回显/上下限等)不进入监控体系;取数复用既有读命令。</summary>
        public override IReadOnlyList<CollectableParameter> CollectableParameters { get; } = new[]
        {
            new CollectableParameter("Flow", "实际流量", "mL/min", source: "获取所有数据", isKey: true),
            new CollectableParameter("Pressure", "实际压力", "MPa", source: "获取所有数据"),
        };

        // ── 模拟模式:进料状态(驱动电子秤减重) ──

        private readonly object _simPumpLock = new object();
        private double _simPumpFlow = 0;   // 设定流量(ml/min)
        private bool _simPumpOn = false;   // 泵启停

        /// <summary>把当前进料流量(运行时=设定流量,否则 0)发布到模拟中枢,电子秤据此减重。</summary>
        private void SimPublishPumpFeed()
        {
            double flow;
            lock (_simPumpLock) { flow = _simPumpOn ? _simPumpFlow : 0; }
            SimulationHub.PublishFeedFlow(DeviceId + "_pingliu", flow);
        }

        // ── 设备接口实现 ──

        protected override void OnInitialize()
        {
            InfoLog("开始初始化平流输液泵");
            try
            {
                base.OnInitialize();
                InfoLog("平流输液泵初始化完成");
            }
            catch (Exception e)
            {
                ErrorLog($"平流输液泵初始化失败", e);
                throw;
            }
        }

        protected override void OnShutdown()
        {
            InfoLog("开始关闭平流输液泵");
            try
            {
                base.OnShutdown();
                InfoLog("平流输液泵关闭完成");
            }
            catch (Exception e)
            {
                ErrorLog($"平流输液泵关闭失败", e);
                throw;
            }
        }

        /// <summary>
        /// Direct 模式下的连接实现。串口采用即用即建策略,这里只做逻辑标记。
        /// </summary>
        protected override Task<bool> OnConnectAsync()
        {
            InfoLog("Direct 模式串口连接(每次 IO 即用即建)");
            return Task.FromResult(true);
        }

        /// <summary>
        /// ZLanGateway 模式下的连接实现。发送 Modbus 读寄存器命令,若收到合法应答则视为连通。
        /// </summary>
        protected override async Task<bool> OnConnectViaGatewayAsync()
        {
            try
            {
                InfoLog("通过 ZLAN 网关测试连接");
                byte[] sendCmd = BuildReadCmd(register: 0x0004, count: 0x0001);
                var pressure = await SendAndParseInt16Async(sendCmd, CancellationToken.None);
                InfoLog($"网关连接成功,当前压力 {pressure}");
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

        protected override Task<bool> OnDisconnectAsync()
        {
            InfoLog("断开平流输液泵");
            return Task.FromResult(true);
        }

        // ── 命令包装(日志 + 异常封装) ──

        private Func<DeviceParameters, Task<DeviceParameters>> AsyncWrapAction(
            string commandName, Func<DeviceParameters, Task<DeviceParameters>> innerAsync)
            => WrapCommandAsync(_logger, "[ModbusRTU平流输液泵命令", commandName, innerAsync);

        // ── 流程生命周期接口实现 ──

        public async Task<bool> OnFlowStartedAsync(FlowStartContext context)
        {
            try
            {
                InfoLog($"平流输液泵流程开始:{context.FlowName}");
                await StartPressurePollingAsync();
                InfoLog("平流输液泵已准备好执行流程");
                return true;
            }
            catch (Exception e)
            {
                ErrorLog("平流输液泵流程开始处理失败", e);
                return false;
            }
        }

        public async Task<bool> OnFlowCompletedAsync(FlowCompletionContext context)
        {
            try
            {
                InfoLog($"平流输液泵流程完成:{context.FlowName},成功:{context.IsSuccessful}");
                await StopPressurePollingAsync();
                InfoLog("平流输液泵流程完成处理结束");
                return true;
            }
            catch (Exception e)
            {
                ErrorLog("平流输液泵流程完成处理失败", e);
                return false;
            }
        }

        public async Task<bool> OnFlowFailedAsync(FlowFailureContext context)
        {
            try
            {
                InfoLog($"平流输液泵流程失败:{context.FlowName},错误消息:{context.ErrorMessage}");
                await StopPressurePollingAsync();
                InfoLog("平流输液泵流程失败处理结束");
                return true;
            }
            catch (Exception e)
            {
                ErrorLog("平流输液泵流程失败处理异常", e);
                return false;
            }
        }

    }
}