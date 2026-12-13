// ============================================================================
//  PhMeter_TouchScreen.cs
//  触摸屏酸度计驱动(TTL 串口私有协议)。
//
//  ── 与本仓库其它驱动最大的不同 ──────────────────────────────────────
//  已有的二十几个驱动都是 Modbus/S7 的**请求-应答**模型:要数据就发一帧,
//  等一帧回来。这台仪器反过来:握手成功之后仪器每 ~800ms **主动推**一个
//  70 字节的测量参数包,协议里压根没有"读一次"的命令。
//
//  因此这里的结构是:
//      后台接收线程  → 连续收帧 → 解析 → 覆盖 _latest 快照
//      读命令        → 直接抄 _latest,不碰串口
//      写命令        → 单向发一个设置包,不等应答(协议没有规定应答)
//
//  后来维护的人请留意两件事:
//    · 给"获取测量数据"加一次串口往返是错的 —— 没有对应的请求命令;
//    · 快照有可能是 null(刚连上还没收到第一包),读命令要能容忍,
//      不能抛异常,否则屏幕一打开就是一片红。
//
//  ── 串口参数为什么写死 ────────────────────────────────────────────
//  手册原文:"串口通信接口参数是固定的" 9600/8/1/无校验。做成下拉框只会
//  让人误以为可调,调错了还查不出原因,所以只暴露"串口号"一项。
// ============================================================================

using DevicePlugins.Devices;
using MaxChemical.Core;
using MaxChemical.Logging;
using System.Collections.ObjectModel;
using System.ComponentModel.Composition;
using System.Diagnostics;
using System.IO.Ports;
using System.Text;

namespace PhMeter_TouchScreen
{
    [Export(typeof(IDevice))]
    public partial class PhMeter_TouchScreen : Device, IDeviceScreen
    {
        /// <summary>
        /// 源码版本戳。**改动本文件时请手动更新**。
        /// 蓝牙那个驱动吃过亏:改完代码重新生成,现场日志和改之前一模一样,
        /// 实际跑的还是旧程序集,只能靠逐行比对日志文本去猜。
        /// 连接时第一行就打出来,对不上立刻知道是构建没生效。
        /// </summary>
        public const string SourceStamp = "2026-08-28-a";

        private readonly ILogService _logger;

        /// <summary>
        /// 握手等待上限。手册说仪器"立即"回显,但真机上仪器可能正忙着刷屏,
        /// 而且它每 ~800ms 才推一次包 —— 2.5s 覆盖两个推包周期,留足余量。
        /// </summary>
        private const int HandshakeTimeoutMs = 2500;

        /// <summary>每种接线方式下的握手次数。</summary>
        private const int HandshakeRetries = 2;

        /// <summary>
        /// 串口打开之后、发第一包之前的静置时间。
        ///
        /// 不少 USB-TTL 芯片(CH340/CP2102 之流)在串口被打开时会翻转 DTR/RTS,
        /// 而这两根线在很多板子上是接到 MCU 复位脚的 —— 也就是说**开串口这个动作
        /// 本身就可能把仪器重启一次**。刚复位的仪器不会理你的请求连接包。
        /// 静置一下再开口说话。
        /// </summary>
        private const int SettleAfterOpenMs = 600;

        /// <summary>
        /// 判定"还活着"的推包间隔上限。仪器标称 ~800ms 一包,
        /// 给到 5 秒是留足余量:偶尔丢一两包不该被当成掉线。
        /// </summary>
        private const int StaleThresholdMs = 5000;

        private readonly object _portLock = new object();
        private SerialPort? _port;
        // 登记占用时的串口名和占用者名，释放时原样用它们（DeviceId 之后可能被改掉）
        private string? _ownedPortName;
        private string? _ownedBy;
        private Thread? _rxThread;
        private volatile bool _rxRunning;

        /// <summary>最新一包测量数据。读命令只读它,不碰串口。volatile + 整体替换,无需加锁。</summary>
        private volatile TouchPhSnapshot? _latest;

        /// <summary>最近一次收到**任何**合法帧的时刻,用于判活。</summary>
        private long _lastFrameTicks;

        /// <summary>握手用:接收线程看到任意一个合法帧时置位。</summary>
        private volatile TaskCompletionSource<bool>? _handshake;

        /// <summary>
        /// 串口上收到的**原始字节**,只留开头这些。
        ///
        /// 握手失败时最要命的问题是"不知道线上到底有没有东西":
        /// 收到一堆解不开的字节(波特率/接线不对),和一个字节都没收到
        /// (串口选错、线没插、仪器没开),处理方式完全相反,
        /// 而原来的日志"握手无回应"对这两种情况一模一样。
        /// 失败时把这段十六进制打出来,一眼就能分清。
        /// </summary>
        private readonly byte[] _rawPeek = new byte[256];
        private int _rawPeekLen;
        private long _rawTotal;
        private readonly object _rawLock = new object();

        /// <summary>记录上传用:发出查询命令后由接收线程往里塞记录,收到结束包时完成。</summary>
        private readonly object _recordLock = new object();
        private List<TouchPhRecord>? _recordSink;
        private TaskCompletionSource<bool>? _recordDone;

        public string ScreenKey => "PhMeterTouchScreen";

        public PhMeter_TouchScreen()
        {
            _logger = LogManager.GetLogger<PhMeter_TouchScreen>();

            DeviceId = "PHM0001";
            Name = "触摸屏酸度计";
            Manufacturer = "触摸屏酸度计(TTL 串口私有协议)";
            ImageLocation = "pack://siteoforigin:,,,/Resources/DeviceIcon/PhMeter_TouchScreen.png";
            Category = DeviceCategories.InlineDetection;
            ComId = "PHM0001";

            // 在线分析仪表,流程里哪一段都可能挂一支电极
            AllowedRegions = new List<RegionType>
            {
                RegionType.Feed,
                RegionType.PreHeat,
                RegionType.Reaction,
                RegionType.Quench,
                RegionType.PostProcess
            };

            Parameters.Variables.Add(new StringParameter("DeviceId", "PHM0001", "设备实例编号")
            {
                Options = new ObservableCollection<string> { "PHM0001", "PHM0002", "PHM0003", "PHM0004" }
            });

            Parameters.Variables.Add(new StringParameter("串口号", SerialPortOptions.DefaultPort(), "仪器 USB 线对应的串口")
            {
                Options = SerialPortOptions.CreateOptions()
            });

            // 只保留 Direct 一项:本机 USB 直连是这台仪器唯一的接法。
            // 留着这个参数是为了压住基类里的全局默认通信方式 —— 若不写,
            // GetDeviceCommunicationMode() 会退到 DeviceConnectionConfig 的全局值,
            // 那可能是 ModbusTcp,于是连接会被路由到根本不适用的分支上。
            Parameters.Variables.Add(new StringParameter("通信方式", "Direct", "本仪器仅支持 USB/TTL 串口直连")
            {
                Options = new ObservableCollection<string> { "Direct" }
            });

            InitializeCommands();
        }

        /// <summary>TTL 串口直连,不走 ZLAN 网关,不出现在网关绑定下拉框里。</summary>
        public override bool SupportsZLanGateway => false;

        // ── 可监控参数 ──

        public override IReadOnlyList<CollectableParameter> CollectableParameters => new[]
        {
            new CollectableParameter("PH",      "PH 值",    "pH", "获取测量数据", "PH",      isKey: true),
            new CollectableParameter("MV",      "电位",     "mV", "获取测量数据", "MV"),
            new CollectableParameter("PH_TEMP", "PH 温度",  "℃",  "获取测量数据", "PH_TEMP"),
            new CollectableParameter("COND",    "电导率",   "",   "获取测量数据", "COND"),
            new CollectableParameter("DO",      "溶解氧",   "",   "获取测量数据", "DO"),
        };

        public override int AutoCollectIntervalMs => 1000;

        // ── 日志包装 ──

        private Func<DeviceParameters, Task<DeviceParameters>> AsyncWrapAction(
            string commandName,
            Func<DeviceParameters?, Task<DeviceParameters>> innerAsync)
            => WrapCommandAsync(_logger, "[触摸屏酸度计命令", commandName, innerAsync, logStart: false);

    }
}
