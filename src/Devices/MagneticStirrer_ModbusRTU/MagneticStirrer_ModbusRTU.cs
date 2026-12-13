using DevicePlugins.Devices;
using MaxChemical.Core;
using MaxChemical.Logging;
using System.Collections.Concurrent;
using System.Collections.ObjectModel;
using System.ComponentModel.Composition;
using System.Diagnostics;

namespace MagneticStirrer_ModbusRTU
{
    /// <summary>
    /// 磁力搅拌器驱动（RTC 系列控制器，Modbus RTU，功能码 03 读 / 06 写单个 / 10 写多个）。
    ///
    /// 通信设置：9600, N, 8, 1；RJ45 接口 2 脚=A+, 4 脚=B-；每次读取最多 32 个寄存器。
    ///
    /// 寄存器表（读区 0x0000~0x0011 均可用 FC03 读）：
    ///   0x0002 位状态（.0 外置温度异常 .1 内置温度异常 .2 上偏差 .3 传感器脱落 .4 内置温度保护
    ///                  .5 电机霍尔故障 .6 加热输出 .7 定时结束）
    ///   0x0003 温度最大设定值(×10)   0x0004 温度最小设定值(×10)
    ///   0x0005 外置温度(×10, 可负)   0x0006 内置温度(×10, 可负)
    ///   0x0007/0x0008/0x0009 计时 时/分/秒        0x000A 速度测量值(RPM)
    ///   0x000B 温度设定值(×10)                    0x000C/0x000D/0x000E 时间设定 时/分/秒
    ///   0x000F 速度设定值(RPM)                     0x0010 温度开关(0停/1启)   0x0011 速度开关(0停/1启)
    ///
    /// 写命令按"一件事一条指令"合并（地址不连续处自动拆帧，绝不越写相邻寄存器）：
    ///   温度控制：0x06 写 0x000B(温度×10) + 0x06 写 0x0010(开关)
    ///             —— 两址间隔着时间/速度设定，故不能用 0x10 连写，必须两帧
    ///   搅拌控制：0x10 写 0x000C~0x000F(时,分,秒,速度 共4个) + 0x06 写 0x0011(开关)
    ///             —— 前四个地址连续故一帧写完；速度开关与其间隔着温度开关，单独一帧
    /// </summary>
    [Export(typeof(IDevice))]
    public partial class MagneticStirrer_ModbusRTU : Device, IDeviceUIInteraction, IDeviceScreen
    {
        public string ScreenKey => "MagneticStirrerScreen";
        /// <summary>可监控参数白名单:声明了的才出现在监控界面并被自动采集,
        /// 其余输出参数(报警位/设定回显等)不进入监控体系;取数复用既有读命令。</summary>
        public override IReadOnlyList<CollectableParameter> CollectableParameters { get; } = new[]
        {
            new CollectableParameter("ExternalTemperature", "外置温度", "℃", source: "获取所有数据", isKey: true),
            new CollectableParameter("InternalTemperature", "内置温度", "℃", source: "获取所有数据"),
            new CollectableParameter("SpeedMeasured", "速度测量值", "RPM", source: "获取所有数据"),
            new CollectableParameter("TemperatureSV", "温度设定值", "℃", source: "获取所有数据"),
            new CollectableParameter("SpeedSV", "速度设定值", "RPM", source: "获取所有数据"),
        };

        /// <summary>采集间隔(毫秒):控制通信与日志量。</summary>
        public override int AutoCollectIntervalMs => 2000;

        private readonly ILogService _logger;

        // ── 寄存器地址 ──
        private const ushort RegStatusBits = 0x0002;   // 位状态(报警/加热输出/定时结束)
        private const ushort RegTempSetting = 0x000B;  // 温度设定值(×10)
        private const ushort RegTimeHour = 0x000C;     // 时间设定-小时(0x000C~0x000E 连续)
        private const ushort RegSpeedSetting = 0x000F; // 速度设定值(RPM)
        private const ushort RegTempSwitch = 0x0010;   // 温度开关 0停/1启
        private const ushort RegSpeedSwitch = 0x0011;  // 速度开关 0停/1启

        /// <summary>一次性读取的寄存器块:0x0002~0x0011 共 16 个(表中上限 32 个,安全)。</summary>
        private const ushort ReadBlockStart = RegStatusBits;
        private const ushort ReadBlockCount = 16;

        /// <summary>温度小数点位=1 → 寄存器值 = 温度 × 10。</summary>
        private const double TempScale = 10.0;

        // 通信层重试参数
        private const int MaxRetries = 3;
        private const int RetryDelayMs = 100;

        // ── 模拟模式状态:无硬件时也能完整演示(设定→测量值一阶逼近) ──
        private double _simTempSv = 60;      // 温度设定 ℃
        private double _simExtTemp = 25;     // 外置温度 ℃
        private double _simSpeedSv = 300;    // 速度设定 RPM
        private double _simSpeed;            // 速度测量 RPM
        private bool _simTempOn;
        private bool _simSpeedOn;
        private int _simHour, _simMinute, _simSecond;

        // ── 最近一次采集到的状态:供画布自定义控件(MagneticStirrerControl)显示 ──
        private double _lastExtTemp;
        private double _lastTempSv;
        private int _lastSpeed;
        private int _lastSpeedSv;
        private bool _lastTempOn;
        private bool _lastSpeedOn;

        public MagneticStirrer_ModbusRTU()
        {
            _logger = LogManager.GetLogger<MagneticStirrer_ModbusRTU>();

            DeviceId = "MST0001";
            Name = "磁力搅拌";
            Manufacturer = "ModbusRTU 磁力搅拌器(RTC 系列控制器)";
            // 画布上用自定义控件绘制,而不是静态图片 —— 这样搅拌开启时画布上的搅拌子
            // 和液面旋涡会跟着转,加热时陶瓷盘发红,示值也跟着实时数据走。
            // 若要退回静态图,换成 "pack://siteoforigin:,,,/Resources/DeviceIcon/magneticstirrer.png"。
            ImageLocation = "CUSTOM_CONTROL:MagneticStirrerControl";
            Category = DeviceCategories.PublicWorks;
            ComId = "MST0001";
            ConnectionManager = DeviceConnectionManagerFactory.GetInstance();
            AllowedRegions = new List<RegionType>()
            {
                RegionType.Feed,
                RegionType.PreHeat,
                RegionType.Reaction,
                RegionType.Quench,
                RegionType.PostProcess
            };

            Parameters.Variables.Add(new StringParameter("DeviceId", "MST0001", "ModbusRTU设备ID")
            {
                Options = new ObservableCollection<string>() { "MST0001", "MST0002", "MST0003", "MST0004", "MST0005" },
            });

            // 串口号/波特率/校验位/数据位/停止位/通信方式统一由 DeviceParameterOptions 维护:
            // 串口号取本机实际扫描结果,校验位/停止位/通信方式取自对应枚举,不再各驱动手写。
            // 本机默认 9600,N,8,1 —— 与 RTC 控制器协议规定一致,故不需传参覆盖。
            DeviceParameterOptions.AddSerialParameters(Parameters);

            // 自建云服务器参数（仅"通信方式=RemoteServer"时生效）
            Parameters.Variables.Add(new StringParameter("DTU序列号", "HTB8HYQ2UHFF", "DTU 登录包(序列号)，需与云服务器侧该设备的 DTU 一致"));

            // Modbus 从机站号 (1~254)
            Parameters.Variables.Add(new NumberParameter("Modbus站号", 1, 254, 1, "Modbus 从机站号 (1~254)"));

            InitializeCommands();
        }

        /// <summary>声明本驱动支持通过 ZLAN 网关通信(RJ45 转 485)。</summary>
        public override bool SupportsZLanGateway => true;

        // ── 命令包装(日志 + 异常封装) ──

        /// <summary>把命令执行体统一包一层:开始/完成/异常日志 + 异常封装成 DeviceCommandExecutionException。</summary>
        private Func<DeviceParameters, Task<DeviceParameters>> AsyncWrapAction(
            string commandName, Func<DeviceParameters, Task<DeviceParameters>> innerAsync)
            => WrapCommandAsync(_logger, "[磁力搅拌器命令", commandName, innerAsync);

    }
}
