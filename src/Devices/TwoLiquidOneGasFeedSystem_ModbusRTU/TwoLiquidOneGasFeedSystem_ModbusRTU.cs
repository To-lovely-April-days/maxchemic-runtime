using DevicePlugins.Devices;
using MaxChemical.Core;
using MaxChemical.Logging;
using System.Collections.Concurrent;
using System.Collections.ObjectModel;
using System.ComponentModel.Composition;
using System.Diagnostics;
using System.IO.Ports;

namespace TwoLiquidOneGasFeedSystem_ModbusRTU
{
    /// <summary>
    /// 两液一气进料系统 (ModbusRTU)。
    /// 包含:MFC 一路 + 液体泵 1/2 两路 + 报警/复位/消音/状态。
    /// 
    /// 寄存器地址说明:
    ///   - CSV 中地址按 MCGS PLC 地址 (Base 1) 标注
    ///   - 实际下发到 Modbus 帧的是 Protocol 地址 (Base 0),整体偏移 -1
    ///   - 本代码中所有寄存器地址均为减 1 后的实际下发地址
    ///   - Float 字节序:Big-endian (ABCD),高字寄存器在前
    /// 
    /// 寄存器布局 (实际下发地址):
    ///   Real (每个占 2 寄存器, IEEE-754 Float, Big-endian):
    ///     00  MFC F_SV          AI_SV_00H_1
    ///     02  MFC FLOW          _MFC_Lm
    ///     04  MFC Add           _MFC_ADD_L
    ///     06  泵1 F_SV          Flow_F_SV_3
    ///     08  泵1 FLOW          _泵1FLOW_mlm
    ///     10  泵1 Add           _泵1_ADD_mL
    ///     12  泵1 P             _泵1压力_MPa
    ///     14  泵2 F_SV          Flow_F_SV_4
    ///     16  泵2 FLOW          _泵2FLOW_mlm
    ///     18  泵2 Add           _泵2_ADD_mL
    ///     20  泵2 P             _泵2压力_MPa
    ///     22  MFC 量程上限      AI_SCH_0EH_1
    ///     24  MFC 量程下限      AI_SCL_0DH_1
    ///     26  MFC 流量修正      AI_Scb_10H_1
    ///     28  MFC Dpt           AI_dPt_0CH_1
    ///     30  泵1 压力上限      Flow_F_HIAL_SV_1
    ///     32  泵1 压力下限      Flow_F_LOAL_SV_1
    ///     34  泵2 压力上限      Flow_F_HIAL_SV_2
    ///     36  泵2 压力下限      Flow_F_LOAL_SV_2
    ///   Int (每个占 1 寄存器, 16位):
    ///     38  MFC ON/OFF        AI_Srun_1BH_1   (0:运行 1:停止)
    ///     39  泵1 ON/OFF        Liq_PP_Run_1    (1:运行 0:停止)
    ///     40  泵2 ON/OFF        Liq_PP_Run_2    (1:运行 0:停止)
    ///     41  泵1压力上限报警   Alarm1
    ///     42  泵2压力上限报警   Alarm2
    ///     43  MFC通信故障       Alarm3
    ///     44  泵1通信故障       Alarm4
    ///     45  泵2通信故障       Alarm5
    ///     46  报警复位          AL_Reset
    ///     47  报警消音          AL_Silence
    ///     48  报警状态          AL_Status
    ///      //4A 9B连接线
    /// </summary>
    [Export(typeof(IDevice))]
    public partial class TwoLiquidOneGasFeedSystem_ModbusRTU : Device, IFlowLifecycleAware,IDeviceScreen
    {
        /// <summary>可监控参数白名单:声明了的才出现在监控界面并被自动采集,
        /// 其余输出参数(状态/回显/上下限等)不进入监控体系;取数复用既有读命令。</summary>
        public override IReadOnlyList<CollectableParameter> CollectableParameters { get; } = new[]
        {
            new CollectableParameter("Pump1_FLOW", "泵1瞬时流量", "mL/min", source: "获取所有数据", isKey: true),
            new CollectableParameter("Pump2_FLOW", "泵2瞬时流量", "mL/min", source: "获取所有数据"),
            new CollectableParameter("Pump1_P", "泵1压力", "MPa", source: "获取所有数据"),
            new CollectableParameter("Pump2_P", "泵2压力", "MPa", source: "获取所有数据"),
            new CollectableParameter("Pump1_Add", "泵1累计量", "mL", source: "获取所有数据"),
            new CollectableParameter("Pump2_Add", "泵2累计量", "mL", source: "获取所有数据"),
            new CollectableParameter("MFC_FLOW", "MFC流量", "L/min", source: "获取所有数据"),
            new CollectableParameter("MFC_Add", "MFC累计量", "L", source: "获取所有数据"),
        };

        /// <summary>采集间隔(毫秒):控制通信与日志量。</summary>
        public override int AutoCollectIntervalMs => 2000;

        private readonly ILogService _logger;

        // 通信层重试参数
        private const int MaxRetries = 3;       // 总共尝试 3 次
        private const int RetryDelayMs = 100;   // 重试间隔 100ms

        public TwoLiquidOneGasFeedSystem_ModbusRTU()
        {
            _logger = LogManager.GetLogger<TwoLiquidOneGasFeedSystem_ModbusRTU>();

            DeviceId = "TLG0001";
            Name = "两液一气进料系统";
            Manufacturer = "ModbusRTU 两液一气进料系统";
            ImageLocation = "pack://siteoforigin:,,,/Resources/DeviceIcon/TwoLiquidOneGasFeedSystem.png";
            Category = DeviceCategories.PublicWorks;
            ComId = "TLG0001";
            ConnectionManager = DeviceConnectionManagerFactory.GetInstance();
            AllowedRegions = new List<RegionType>()
            {
                RegionType.Feed,
                RegionType.PreHeat,
                RegionType.Reaction,
                RegionType.Quench,
                RegionType.PostProcess
            };

            Parameters.Variables.Add(new StringParameter("DeviceId", "TLG0001", "ModbusRTU设备ID")
            {
                Options = new ObservableCollection<string>() { "TLG0001", "TLG0002", "TLG0003", "TLG0004", "TLG0005" },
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
            Parameters.Variables.Add(new StringParameter("DTU序列号", "HTRWEGE9VWQ9", "DTU 登录包(序列号)，需与云服务器侧该设备的 DTU 一致"));

            InitializeCommands();
            // 这几条单读的，读回来的东西「获取所有数据」里都有：收起来，指令库里只留全读的（Device.FoldReadsInto），老流程不受影响
            FoldReadsInto("获取所有数据", "获取MFC过程值", "获取泵1过程值", "获取泵2过程值", "获取MFC配置参数", "获取泵压力报警设置", "获取运行状态", "获取所有报警");
        }

        /// <summary>
        /// 声明本驱动支持通过 ZLAN 网关通信。
        /// </summary>
        public override bool SupportsZLanGateway => true;

        // ── 模拟模式:进料状态(驱动电子秤减重 + 连贯读数) ──

        private readonly object _simFeedLock = new object();
        private double _mfcFsv, _pump1Fsv, _pump2Fsv;      // 各设定流量(MFC:L/min, 泵:mL/min)
        private bool _mfcOn, _pump1On, _pump2On;           // 各运行状态
        private double _mfcAdd, _pump1Add, _pump2Add;      // 各累计流量
        private DateTime _lastFeedTime = DateTime.Now;

        /// <summary>写 Float 时记录设定流量并刷新对模拟中枢的进料流量发布。</summary>
        private void SimOnWriteFloat(ushort register, float value)
        {
            lock (_simFeedLock)
            {
                switch (register)
                {
                    case 0: _mfcFsv = value; break;   // MFC F_SV
                    case 6: _pump1Fsv = value; break; // 泵1 F_SV
                    case 14: _pump2Fsv = value; break; // 泵2 F_SV
                }
            }
            SimPublishFeed();
        }

        /// <summary>写 Int16 时记录 ON/OFF 并刷新进料流量发布。</summary>
        private void SimOnWriteInt16(ushort register, short value)
        {
            lock (_simFeedLock)
            {
                switch (register)
                {
                    case 38: _mfcOn = (value == 0); break;   // MFC 0:运行,1:停止
                    case 39: _pump1On = (value == 1); break; // 泵1 1:运行,0:停止
                    case 40: _pump2On = (value == 1); break; // 泵2 1:运行,0:停止
                }
            }
            SimPublishFeed();
        }

        /// <summary>把两台计量泵的液体进料总流量(mL/min)发布到模拟中枢,电子秤据此减重(气体 MFC 不计)。</summary>
        private void SimPublishFeed()
        {
            double flow;
            lock (_simFeedLock) { flow = (_pump1On ? _pump1Fsv : 0) + (_pump2On ? _pump2Fsv : 0); }
            SimulationHub.PublishFeedFlow(DeviceId + "_2L1G", flow);
        }

        /// <summary>按经过时间积分各路累计流量(仅运行的通道累计)。多个读命令调用也不会重复计,因锚点每次推进。</summary>
        private void SimAdvanceFeed()
        {
            lock (_simFeedLock)
            {
                var now = DateTime.Now;
                double dtMin = (now - _lastFeedTime).TotalMinutes;
                _lastFeedTime = now;
                if (dtMin <= 0) return;
                if (_mfcOn) _mfcAdd += _mfcFsv * dtMin;
                if (_pump1On) _pump1Add += _pump1Fsv * dtMin;
                if (_pump2On) _pump2Add += _pump2Fsv * dtMin;
            }
        }

        /// <summary>各 Float 字段的连贯模拟值(设定/瞬时/累计/压力/配置)。</summary>
        private double SimFloatValue(string key)
        {
            lock (_simFeedLock)
            {
                switch (key)
                {
                    case "MFC_FSV": return _mfcFsv;
                    case "MFC_FLOW": return _mfcOn ? _mfcFsv + SimulationHub.Noise(Math.Max(_mfcFsv * 0.01, 0.001)) : 0;
                    case "MFC_Add": return _mfcAdd;
                    case "Pump1_FSV": return _pump1Fsv;
                    case "Pump1_FLOW": return _pump1On ? _pump1Fsv + SimulationHub.Noise(Math.Max(_pump1Fsv * 0.01, 0.001)) : 0;
                    case "Pump1_Add": return _pump1Add;
                    case "Pump1_P": return _pump1On ? 0.30 + SimulationHub.Noise(0.01) : 0.0;
                    case "Pump2_FSV": return _pump2Fsv;
                    case "Pump2_FLOW": return _pump2On ? _pump2Fsv + SimulationHub.Noise(Math.Max(_pump2Fsv * 0.01, 0.001)) : 0;
                    case "Pump2_Add": return _pump2Add;
                    case "Pump2_P": return _pump2On ? 0.30 + SimulationHub.Noise(0.01) : 0.0;
                    case "MFC_RangeHigh": return 10.0;
                    case "MFC_RangeLow": return 0.0;
                    case "MFC_Correction": return 1.0;
                    case "MFC_Dpt": return 1.0;
                    case "Pump1_PHigh": return 1.0;
                    case "Pump1_PLow": return 0.0;
                    case "Pump2_PHigh": return 1.0;
                    case "Pump2_PLow": return 0.0;
                    default: return 0.0;
                }
            }
        }

        /// <summary>各 Int16 字段的连贯模拟值:ON/OFF 反映实际状态,报警/故障恒为 0(健康)。</summary>
        private short SimInt16Value(string key)
        {
            lock (_simFeedLock)
            {
                switch (key)
                {
                    case "MFC_OnOff": return (short)(_mfcOn ? 0 : 1);   // 0:运行,1:停止
                    case "Pump1_OnOff": return (short)(_pump1On ? 1 : 0);
                    case "Pump2_OnOff": return (short)(_pump2On ? 1 : 0);
                    default: return 0;   // 报警/通信故障全 0
                }
            }
        }

        public Task<bool> OnFlowCompletedAsync(FlowCompletionContext context) => Task.FromResult(true);
        public Task<bool> OnFlowFailedAsync(FlowFailureContext context) => Task.FromResult(true);
        public Task<bool> OnFlowStartedAsync(FlowStartContext context) => Task.FromResult(true);

        /// <summary>
        /// ZLanGateway 模式下的连接实现。使用报警状态寄存器 (48) 作为心跳探测。
        /// </summary>
        protected override async Task<bool> OnConnectViaGatewayAsync()
        {
            try
            {
                InfoLog("通过 ZLAN 网关测试连接");
                byte[] sendCmd = BuildReadCmd(register: 48, count: 1);
                short status = await SendAndParseInt16Async(sendCmd, CancellationToken.None);
                InfoLog($"网关连接成功,当前报警状态 {status}");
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

        /// <summary>
        /// 全异步命令的统一包装:日志 / 计时 / 异常归一化。
        /// </summary>
        private Func<DeviceParameters, Task<DeviceParameters>> AsyncWrapAction(
            string commandName,
            Func<DeviceParameters, Task<DeviceParameters>> innerAsync)
            => WrapCommandAsync(_logger, "[ModbusRTU两液一气", commandName, innerAsync);
    }
}