using DevicePlugins.Devices;
using MaxChemical.Core;
using MaxChemical.Logging;
using System.Collections.Concurrent;
using System.Collections.ObjectModel;
using System.ComponentModel.Composition;
using System.Diagnostics;

namespace JingRuiPump_ModbusRTU
{
    /// <summary>
    /// 精睿系列柱塞泵驱动(杭州精进科技,RS485 标准 Modbus 协议,手册第 7.4 节)。
    ///
    /// 通信设置:9600, 8 数据位, 1 停止位, 无校验(校验可改为奇/偶,改后需与本驱动参数同步);
    ///          出厂默认设备地址 9(面板「信息 → 仪器信息 → 通讯地址」可改,也可写寄存器改)。
    /// 功能码:  0x03 读保持寄存器 / 0x06 写单个保持寄存器。
    ///
    /// ── 寄存器地址的两种起点 ────────────────────────────────────────────
    /// 手册表格里的地址是 1 起点,而手册自己给的报文示例是 0 起点(表格下方注明:
    /// "以上起始地址为 1,如果起始地址为 0,则寄存器地址需要减 1")。
    /// 本驱动内部一律按 0 起点定义,与报文示例逐字节对得上;若现场设备实际是 1 起点,
    /// 把参数「寄存器起点」改成 1 即可,不需要改代码。
    ///
    /// 寄存器表(0 起点):
    ///   0  流量            W  0.01 mL/min  &lt;30000
    ///   1  流量2           W  0.1  mL/min  &lt;30000
    ///   2  最大设置压力     W  0.1  MPa     &lt;200   ← 改高限前务必确认不超过泵本体的最大压力
    ///   3  最小设置压力     W  0.1  MPa     &lt;200   ← 部分泵型有最低压力运行限值
    ///   4  实时压力值       R  0.001 MPa    &lt;20000
    ///   5  启动            W  写 1 启动
    ///   7  停止            W  写 1 停止
    ///   8  压力校零        W  写 1 校零
    ///   9  故障消除        W  写 1 清除故障
    ///  10  定量流量启动     W  0.1 mL       &lt;30000
    ///  14  当前系统状态     R  0 停止 / 1 运行
    ///  15  当前实时流量     R  0.1 mL/min(停止为 0)
    ///  16  故障状态        R  0 正常 / 5 超上限 / 6 超下限(另见 DCS 协议:1 电路 / 7 泵体 / 44 驱动器)
    ///  20  地址修改        W
    ///  21  验证序列号(后四位) W
    ///  22  读序列号最后四位  R/W
    ///  29  读设置流量       R  0.1  mL/min
    ///  30  读设置流量       R  0.01 mL/min
    ///  31  当前实时流量     R  0.01 mL/min
    ///
    /// ── 手册里三条会影响驱动写法的注意事项 ──────────────────────────────
    /// ① 485/232 写入只落 RAM 不落 Flash(频繁写 Flash 伤芯片),屏幕写入才两边都落。
    ///    → 所以本驱动不做周期性重复下发,只在真正需要改值时写一次。
    /// ② 手册建议:每次启动前先下发流量、再读回流量、比对一致后再启动。
    ///    否则泵可能按屏幕存在 Flash 里的旧流量跑。
    ///    → 「设置流量」自带回读比对;「按流量启动」= 设置流量(带比对) + 启动,推荐流程里用它。
    /// ③ 485 接线的 GND 必须接地,否则可能损坏通讯芯片(接线注意,非软件可控,写在帮助文本里提示)。
    ///
    /// 读取策略:写命令寄存器(5/7/8/9/10)在手册里标注"读取无效",跨过它们做整段读会被
    /// 部分固件判为非法地址。因此轮询拆成三帧,每帧只覆盖声明了 0x03 的连续区段:
    ///   帧1 读 4      (1 个) → 实时压力
    ///   帧2 读 14~16  (3 个) → 系统状态 / 实时流量(0.1) / 故障状态
    ///   帧3 读 29~31  (3 个) → 设定流量(0.1) / 设定流量(0.01) / 实时流量(0.01)
    /// 帧3 属于扩展区,老主板可能没有;首次读失败后自动降级,后续不再尝试,改用帧2 的 0.1 精度值。
    /// </summary>
    [Export(typeof(IDevice))]
    public partial class JingRuiPump_ModbusRTU : Device, IDeviceUIInteraction, IDeviceScreen
    {
        private readonly ILogService _logger;

        // ── 寄存器地址(0 起点)────────────────────────────────
        private const ushort RegFlow = 0;            // 流量        W 0.01 mL/min
        private const ushort RegFlow2 = 1;           // 流量2       W 0.1  mL/min
        private const ushort RegPressureMax = 2;     // 最大设置压力 W 0.1  MPa
        private const ushort RegPressureMin = 3;     // 最小设置压力 W 0.1  MPa
        private const ushort RegPressurePv = 4;      // 实时压力值   R 0.001 MPa
        private const ushort RegStart = 5;           // 启动        W 写 1
        private const ushort RegStop = 7;            // 停止        W 写 1
        private const ushort RegPressureZero = 8;    // 压力校零     W 写 1
        private const ushort RegFaultClear = 9;      // 故障消除     W 写 1
        private const ushort RegDoseStart = 10;      // 定量流量启动  W 0.1 mL
        private const ushort RegSystemState = 14;    // 当前系统状态  R 0 停 / 1 运行
        private const ushort RegSerialRead = 22;     // 读序列号最后四位 R
        private const ushort RegFlowSvExt = 29;      // 读设置流量 0.1 mL/min

        // 轮询帧2:14~16 连续三个只读寄存器
        private const ushort PollCoreStart = RegSystemState;
        private const ushort PollCoreCount = 3;
        // 轮询帧3:29~31 连续三个只读寄存器(扩展区)
        private const ushort PollExtStart = RegFlowSvExt;
        private const ushort PollExtCount = 3;

        // ── 换算刻度 ──────────────────────────────────────────
        private const double FlowScale001 = 100.0;   // 0.01 mL/min → 寄存器值 = 流量 × 100
        private const double FlowScale01 = 10.0;     // 0.1  mL/min → 寄存器值 = 流量 × 10
        private const double PressureSetScale = 10.0;    // 0.1   MPa → 寄存器值 = 压力 × 10
        private const double PressurePvScale = 1000.0;   // 0.001 MPa → 压力 = 寄存器值 / 1000
        private const double DoseScale = 10.0;       // 0.1 mL → 寄存器值 = 体积 × 10

        // 手册限值
        private const double MaxFlowRegister = 29999;    // 流量寄存器 <30000
        private const double MaxPressureSet = 19.9;      // 压力设定寄存器 <200 → 19.9 MPa
        private const double MaxDoseVolume = 2999.9;     // 定量寄存器 <30000 → 2999.9 mL

        // 通信层重试参数
        private const int MaxRetries = 3;
        private const int RetryDelayMs = 100;

        /// <summary>
        /// 扩展寄存器(29~31)是否还在读。老主板没有这段,读不到就没必要每轮都白发一帧。
        /// 但一次读不到不等于不支持 —— 485 总线偶发抖动很常见,所以连续失败若干次才放弃,
        /// 免得一次瞬时干扰就把精度永久降到 0.1 mL/min。
        /// </summary>
        private bool _extendedRegsSupported = true;
        private int _extendedRegsMissCount;
        private const int ExtendedRegsMissLimit = 3;

        // ── 最近一次的状态快照:供画布控件与屏幕初始化显示 ──
        private double _lastFlowPv;
        private double _lastFlowSv;
        private double _lastPressure;
        private double _lastPressureMax = 4.0;   // 只写寄存器读不回来,只能记住上次写的值
        private double _lastPressureMin = 0.0;
        private bool _lastRunning;
        private int _lastFault;
        private bool _lastDosing;
        private double _lastDoseVolume;

        // ── 模拟模式状态:无硬件时也能完整演示 ──
        private readonly object _simLock = new object();
        private double _simFlowSv;
        private double _simFlowPv;
        private double _simPressure;
        private bool _simRunning;
        private int _simFault;
        private double _simDoseRemain;

        public JingRuiPump_ModbusRTU()
        {
            _logger = LogManager.GetLogger<JingRuiPump_ModbusRTU>();

            DeviceId = "JRP0001";
            Name = "精睿柱塞泵";
            Manufacturer = "杭州精进科技 精睿系列泵 · RS485 Modbus RTU";
            // 画布上用实物照片,实时数据一律在设备屏幕上看(双击设备打开)。
            // 图片放在 Shell 输出目录的 Resources\DeviceIcon 下,不随工程走 git。
            ImageLocation = "pack://siteoforigin:,,,/Resources/DeviceIcon/JingRuiPump.png";
            Category = DeviceCategories.Pumps;
            ComId = "JRP0001";
            ConnectionManager = DeviceConnectionManagerFactory.GetInstance();
            AllowedRegions = new List<RegionType>()
            {
                RegionType.Feed,
                RegionType.PreHeat,
                RegionType.Reaction,
                RegionType.Quench,
                RegionType.PostProcess
            };

            Parameters.Variables.Add(new StringParameter("DeviceId", "JRP0001", "精睿泵设备ID")
            {
                Options = new ObservableCollection<string>() { "JRP0001", "JRP0002", "JRP0003", "JRP0004", "JRP0005" },
            });

            // 串口号/波特率/校验位/数据位/停止位/通信方式统一由 DeviceParameterOptions 维护。
            // 精睿泵默认 9600,N,8,1,与平台默认一致,故不需传参覆盖。
            DeviceParameterOptions.AddSerialParameters(Parameters);

            // Modbus 从机站号:精睿泵出厂默认 9(不是常见的 1)
            Parameters.Variables.Add(new NumberParameter("Modbus站号", 1, 254, 9, "Modbus 从机站号,精睿泵出厂默认 9"));

            // 寄存器起点:手册表格按 1 起点编号,报文示例按 0 起点。本驱动默认 0 起点。
            Parameters.Variables.Add(new NumberParameter("寄存器起点", 0, 1, 0,
                "0=报文示例口径(默认);1=手册表格口径。通讯不上时先试着改这一项"));

            // 泵本体量程:用于界面刻度与输入限幅,不参与通讯
            Parameters.Variables.Add(new NumberParameter("最大流量", 0.01, 299.99, 100,
                "泵本体最大流量,用于界面刻度与输入限幅", false, "mL/min"));
            Parameters.Variables.Add(new NumberParameter("最大压力", 0.1, 19.9, 10,
                "泵本体最大压力,用于界面刻度与输入限幅", false, "MPa"));

            InitializeCommands();
            // 只差「做哪一个」的几条指令并成一条（Device.MergeCommands）：原来的还在、还能执行，老流程不受影响
            MergeCommands("启停泵", "启动或者停止泵", "动作", ("启动", "启动泵"), ("停止", "停止泵"));
        }

        /// <summary>声明本驱动支持通过 ZLAN 网关通信(网口转 485)。</summary>
        public override bool SupportsZLanGateway => true;

        /// <summary>设备屏幕标识,对应 DeviceScreenRegistry 里注册的那块屏。</summary>
        public string ScreenKey => "JingRuiPumpScreen";

        /// <summary>可监控参数白名单:声明了的才出现在监控界面并被自动采集,
        /// 其余输出参数(设定回显/故障码等)不进入监控体系;取数复用「获取所有数据」。</summary>
        public override IReadOnlyList<CollectableParameter> CollectableParameters { get; } = new[]
        {
            new CollectableParameter("Flow", "实际流量", "mL/min", source: "获取所有数据", isKey: true),
            new CollectableParameter("Pressure", "实际压力", "MPa", source: "获取所有数据"),
            new CollectableParameter("FlowSV", "设定流量", "mL/min", source: "获取所有数据"),
        };

        /// <summary>采集间隔:一轮 2~3 帧 Modbus,1 秒足够,也不至于把 485 总线占满。</summary>
        public override int AutoCollectIntervalMs => 1000;

        // ── 模拟模式:进料状态(驱动电子秤减重) ──

        /// <summary>把当前进料流量(运行时=实时流量,否则 0)发布到模拟中枢,电子秤据此减重。</summary>
        private void SimPublishPumpFeed()
        {
            double flow;
            lock (_simLock) { flow = _simRunning ? _simFlowPv : 0; }
            SimulationHub.PublishFeedFlow(DeviceId + "_jingrui", flow);
        }

        /// <summary>把故障码翻译成人看的描述。0 以外的未知码原样报出来,不吞掉。</summary>
        public static string DescribeFault(int code) => code switch
        {
            0 => "正常",
            1 => "电路故障",
            5 => "压力超上限",
            6 => "压力超下限",
            7 => "泵体故障",
            44 => "驱动器故障",
            _ => $"未知故障({code})"
        };

        // ── 设备接口实现 ──

        protected override void OnInitialize()
        {
            InfoLog("开始初始化精睿柱塞泵");
            try
            {
                base.OnInitialize();
                InfoLog("精睿柱塞泵初始化完成");
            }
            catch (Exception e)
            {
                ErrorLog("精睿柱塞泵初始化失败", e);
                throw;
            }
        }

        protected override void OnShutdown()
        {
            InfoLog("开始关闭精睿柱塞泵");
            try
            {
                base.OnShutdown();
                InfoLog("精睿柱塞泵关闭完成");
            }
            catch (Exception e)
            {
                ErrorLog("精睿柱塞泵关闭失败", e);
                throw;
            }
        }

        /// <summary>Direct 模式下的连接实现。串口即用即建,这里只做逻辑标记。</summary>
        protected override Task<bool> OnConnectAsync()
        {
            InfoLog("Direct 模式串口连接(每次 IO 即用即建)");
            return Task.FromResult(true);
        }

        /// <summary>ZLanGateway 模式下的连接实现:读实时压力,收到合法应答即视为连通。</summary>
        protected override async Task<bool> OnConnectViaGatewayAsync()
        {
            try
            {
                InfoLog("通过 ZLAN 网关测试连接");
                var regs = await ReadRegistersAsync(RegPressurePv, 1, CancellationToken.None);
                if (regs == null || regs.Length < 1)
                {
                    ErrorLog("网关连接失败:未取到合法应答");
                    return false;
                }
                InfoLog($"网关连接成功,当前压力 {(ushort)regs[0] / PressurePvScale:F3} MPa");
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
            InfoLog("断开精睿柱塞泵");
            return Task.FromResult(true);
        }

        // ── 命令包装(日志 + 异常封装) ──

        private Func<DeviceParameters, Task<DeviceParameters>> AsyncWrapAction(
            string commandName, Func<DeviceParameters, Task<DeviceParameters>> innerAsync)
            => WrapCommandAsync(_logger, "[精睿泵命令", commandName, innerAsync);

    }
}
