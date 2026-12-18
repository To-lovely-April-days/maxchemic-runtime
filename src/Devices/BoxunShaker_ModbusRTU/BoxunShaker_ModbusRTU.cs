using DevicePlugins.Devices;
using MaxChemical.Core;
using MaxChemical.Logging;
using System.Collections.ObjectModel;
using System.ComponentModel.Composition;

namespace BoxunShaker_ModbusRTU
{
    /// <summary>
    /// 博讯 7 寸屏恒温摇床驱动（Modbus RTU / RS485）。依据厂家给的《博讯7寸摇床modbus通讯地址》。
    ///
    /// 通信：9600，8 位，偶校验，1 位停止位；设备地址 3。厂家写的是只支持 03（读）和 06（写一个寄存器）。
    /// 现场实测过的：03 06 10 05 00 01 5D 29（开照明）；03 04 00 10 00 02 71 EC（04 读只读区，通）；
    /// 03 06 07 D0 01 77 C9 13（往十进制 2000 写设定温度，通）；03 06 20 00 …（往 0x2000 写，不通）。
    ///
    /// 寄存器：
    ///   0x1000 设备启停（读 0 停止 / 1 运行；写 0 停止、1 启动）。厂家注明要设备有许可（lic_ok=1）才生效
    ///   0x1002 电机启停（同上）
    ///   0x1005 照明（文档叫「太阳光输出」；写 0 关、1 开）
    ///   只读区：测量温度 0x10、设定温度 0x11、测量转速 0x16、设定转速 0x17
    ///   设定值：定值模式 温度 2000、时间 2009、转速 2010；程序段 1 是 2020 / 2029 / 2030，往后每段依次类推，最多 60 段
    ///
    /// 文档里没写清楚、这里按最可能的做成了设备参数的三件事（都没和真机核对过，接上真机先读一遍对一下）：
    ///   1. 只读区用哪个功能码读：文档写「input」，又说只支持 03。默认「自动」：先用 04，设备不认再用 03，读通了的那个记下来。（现场：04 是通的）
    ///   2. 2000 / 2009 / 2010 是十六进制还是十进制：文档没写 0x。默认按十进制（现场试过：0x2000 不通，十进制 2000 通）。
    ///   3. 温度怎么换算：默认寄存器里是温度 ×10。时间的单位文档没写，这里原样读写寄存器里的数，不换算。
    /// 所以改设定值的指令都是：先读一次那个寄存器（读不通就不写）→ 写 → 再读回来对一下，对不上就报没写成。
    ///
    /// 没做的：蜂鸣器、温度 / 湿度 / CO2 自整定、定时启停、系统时钟、调试输出（加热 / 制冷 / 加湿 / 各路 LED）。
    /// 调试输出会直接翻转加热、制冷的电平，不该从这里点。
    /// </summary>
    [Export(typeof(IDevice))]
    public partial class BoxunShaker_ModbusRTU : Device
    {
        public override IReadOnlyList<CollectableParameter> CollectableParameters { get; } = new[]
        {
            new CollectableParameter("Temperature", "测量温度", "℃", source: "获取所有数据", isKey: true),
            new CollectableParameter("TemperatureSV", "设定温度", "℃", source: "获取所有数据"),
            new CollectableParameter("Speed", "测量转速", "RPM", source: "获取所有数据"),
            new CollectableParameter("SpeedSV", "设定转速", "RPM", source: "获取所有数据"),
        };

        public override int AutoCollectIntervalMs => 3000;

        private readonly ILogService _logger;

        internal const ushort RegRun = 0x1000;
        internal const ushort RegMotor = 0x1002;
        internal const ushort RegLight = 0x1005;
        internal const ushort RegTempPv = 0x0010;    // 0x10 测量温度、0x11 设定温度
        internal const ushort RegSpeedPv = 0x0016;   // 0x16 测量转速、0x17 设定转速
        internal const int MaxSegment = 60;

        public const string InputCodeParameter = "只读区功能码";
        public const string SetpointBaseParameter = "设定值地址";
        public const string TempDecimalsParameter = "温度小数位";
        public const string SetpointHex = "十六进制 0x2000";
        public const string SetpointDecimal = "十进制 2000";

        private const int MaxRetries = 3;
        private const int RetryDelayMs = 100;
        private const int IoTimeoutMs = 3000;

        // ── 模拟：设定值 → 测量值慢慢靠过去 ──
        private readonly object _simLock = new();
        private double _simTemp = 25, _simSpeed;
        private bool _simRun, _simMotor, _simLight;
        private readonly Dictionary<int, (double Temp, int Time, int Speed)> _simSegments = new() { [0] = (37, 0, 150) };

        public BoxunShaker_ModbusRTU()
        {
            _logger = LogManager.GetLogger<BoxunShaker_ModbusRTU>();

            DeviceId = "BXS0001";
            Name = "博讯恒温摇床";
            Manufacturer = "博讯 7 寸屏恒温摇床（Modbus RTU）";
            ImageLocation = "pack://siteoforigin:,,,/Resources/DeviceIcon/BoxunShaker.png";
            Category = DeviceCategories.Reactors;
            ComId = "BXS0001";
            ConnectionManager = DeviceConnectionManagerFactory.GetInstance();
            AllowedRegions = new List<RegionType>()
            {
                RegionType.Feed, RegionType.PreHeat, RegionType.Reaction, RegionType.Quench, RegionType.PostProcess
            };

            Parameters.Variables.Add(new StringParameter("DeviceId", "BXS0001", "ModbusRTU设备ID")
            {
                Options = new ObservableCollection<string>() { "BXS0001", "BXS0002", "BXS0003", "BXS0004", "BXS0005" },
            });

            // 厂家文档：9600，8 位，偶校验，1 位停止位
            DeviceParameterOptions.AddSerialParameters(Parameters, parity: "Even");
            Parameters.Variables.Add(new StringParameter("DTU序列号", "", "DTU 登录包(序列号)，通信方式选 RemoteServer 时才用"));
            Parameters.Variables.Add(new NumberParameter("Modbus站号", 1, 254, 3, "Modbus 从机站号（厂家文档写的是 3）"));

            Parameters.Variables.Add(new StringParameter(InputCodeParameter, "自动", "读测量温度、转速用哪个功能码。厂家文档没写清楚：自动 = 先用 04，设备不认再用 03")
            {
                Options = new ObservableCollection<string>() { "自动", "04", "03" },
            });
            Parameters.Variables.Add(new StringParameter(SetpointBaseParameter, SetpointDecimal, "设定温度 / 时间 / 转速的地址。厂家文档写的是 2000 / 2009 / 2010，没说进制；现场试过十进制是通的")
            {
                Options = new ObservableCollection<string>() { SetpointDecimal, SetpointHex },
            });
            Parameters.Variables.Add(new StringParameter(TempDecimalsParameter, "1", "寄存器里的温度带几位小数（1 = 37.5 ℃ 存成 375）。厂家文档没写，没和真机核对过")
            {
                Options = new ObservableCollection<string>() { "0", "1", "2" },
            });

            InitializeCommands();
        }

        public override bool SupportsZLanGateway => true;

        private Func<DeviceParameters, Task<DeviceParameters>> AsyncWrapAction(
            string commandName, Func<DeviceParameters, Task<DeviceParameters>> innerAsync)
            => WrapCommandAsync(_logger, "[博讯摇床命令", commandName, innerAsync);

        /// <summary>温度：寄存器里的数 ÷ 这个 = ℃。</summary>
        private double TempScale => (Parameters.GetValue<string>(TempDecimalsParameter) ?? "1").Trim() switch { "0" => 1, "2" => 100, _ => 10 };

        /// <summary>第几段（0 = 定值模式，1～60 = 程序段）的 温度 / 时间 / 转速 三个地址。</summary>
        internal (ushort Temp, ushort Time, ushort Speed) SetpointAddresses(int segment)
        {
            if (segment < 0 || segment > MaxSegment) throw new ArgumentOutOfRangeException(nameof(segment), $"程序段只有 1～{MaxSegment}");
            var hex = Parameters.GetValue<string>(SetpointBaseParameter) == SetpointHex;
            // 十六进制：0x2000 / 0x2009 / 0x2010，每段隔 0x20；十进制：2000 / 2009 / 2010，每段隔 20
            int start = hex ? 0x2000 + segment * 0x20 : 2000 + segment * 20;
            return ((ushort)start, (ushort)(start + 9), (ushort)(start + (hex ? 0x10 : 10)));
        }
    }
}
