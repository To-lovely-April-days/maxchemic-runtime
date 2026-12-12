// ============================================================================
//  PenMeter_BLE.cs
//  笔式酸度-电导率计驱动(BLE 协议,机器类型 0x10)。
//
//  ── 关于 BLE 怎么接进来 ────────────────────────────────────────────
//  协议本身是一条**字节流**:FF | 类型 | 功能码 | 长度 | 数据 | CRC8 | F0。
//  BLE 只是这条字节流的载体,协议内容与载体无关。所以载体做成了可换的
//  (IPenLink),两条路:
//
//    · 「蓝牙直连」(默认)—— 用电脑自带的蓝牙,走 Windows 原生 GATT。
//      不需要任何额外硬件,见 BleProxyLink.cs。
//    · 「透传串口」—— USB 口插一只 BLE 主机透传模块,模块枚举出一个 COM 口,
//      收到什么原样吐什么。给"电脑没有蓝牙 / 蓝牙被 IT 策略禁用"的场合留的退路。
//
//  蓝牙那条路不在本进程里做,而是启动独立的 MaxChemical.Ble.Proxy.exe,
//  跟它用 stdio 说话。原因是本工程必须保持 net8.0-windows:改成 win10 目标框架
//  会引入两个 WinRT 依赖,而驱动 dll 是被 MEF 从 Plugins\ 单独扫出来加载的,
//  依赖到不了旁边,加载会**静默失败** —— 设备库里直接没有这台设备且不报错。
//  详见 BleProxyLink.cs 与 PenMeter_BLE.csproj 顶部。
//
//  ── 与触摸屏酸度计驱动的异同 ──────────────────────────────────────
//  同:都是仪器**主动推**,上位机没有"读一次"的命令。所以同样是
//      "后台线程收帧 → 覆盖快照 → 读命令抄快照"。
//  异:字节序相反(这台是**大端**),且多了 CRC8 校验;
//      另外这台**没有握手包**,连上与否只能看有没有收到合法帧。
//
//  ── 下发设置为什么要先进配置模式 ──────────────────────────────────
//  0x81 一次性下发 21 个字节的完整配置,里面混着"恢复出厂""屏幕自检"这类
//  一碰就动作的项。凭空造这 21 个字节等于把仪器配坏,所以本驱动规定:
//  必须先收到仪器推来的 0x02(仪器进入配置模式时才推),以它为底稿改一项再发。
//  没有底稿就直接拒绝,并在错误信息里告诉操作员该怎么做。
// ============================================================================

using DevicePlugins.Devices;
using MaxChemical.Core;
using MaxChemical.Logging;
using System.Collections.ObjectModel;
using System.ComponentModel.Composition;
using System.Diagnostics;
using System.Text;

namespace PenMeter_BLE
{
    [Export(typeof(IDevice))]
    public partial class PenMeter_BLE : Device, IDeviceScreen
    {
        private readonly ILogService _logger;

        /// <summary>连上之后等第一帧的上限。仪器在测量模式下推得很勤,3 秒足够。</summary>
        private const int FirstFrameTimeoutMs = 3000;

        /// <summary>超过这个时间没收到任何合法帧就判定掉线(笔可能自动关机了)。</summary>
        private const int StaleThresholdMs = 8000;

        /// <summary>「连接方式」的两个取值。</summary>
        private const string ConnBluetooth = "蓝牙直连";
        private const string ConnSerial = "透传串口";

        private readonly object _linkLock = new object();
        private IPenLink? _link;

        /// <summary>拼帧缓冲区。BLE 的通知回调可能并发进来,所有操作都在 _rxLock 里。</summary>
        private readonly object _rxLock = new object();
        private readonly byte[] _rxBuf = new byte[4096];
        private int _rxLen;

        // ── 各功能码各自一份快照。读命令只抄快照,不碰串口。────────────
        private volatile PenMeasure? _measure;
        private volatile PenSettings? _settings;
        private volatile PenCalibration? _calibration;
        private int _workMode = 1;      // 0关机 1测量 2配置 4校准
        private int _alarm;             // 0x05 报警信号
        private int _errorCode;         // 0x06 错误编号

        private long _lastFrameTicks;
        private volatile TaskCompletionSource<bool>? _firstFrame;

        public string ScreenKey => "PenMeterBle";

        public PenMeter_BLE()
        {
            _logger = LogManager.GetLogger<PenMeter_BLE>();

            DeviceId = "PEN0001";
            Name = "笔式酸度-电导率计";
            Manufacturer = "笔式多参数酸度电导率仪(BLE 透传)";
            ImageLocation = "pack://siteoforigin:,,,/Resources/DeviceIcon/PenMeter_BLE.png";
            Category = DeviceCategories.InlineDetection;
            ComId = "PEN0001";

            AllowedRegions = new List<RegionType>
            {
                RegionType.Feed,
                RegionType.PreHeat,
                RegionType.Reaction,
                RegionType.Quench,
                RegionType.PostProcess
            };

            Parameters.Variables.Add(new StringParameter("DeviceId", "PEN0001", "设备实例编号")
            {
                Options = new ObservableCollection<string> { "PEN0001", "PEN0002", "PEN0003", "PEN0004" }
            });

            // ── 载体选择 ────────────────────────────────────────────
            // 注意参数名是「连接方式」而不是「通信方式」:后者被基类用来解析
            // CommunicationMode 枚举,往里塞 "蓝牙直连" 会解析失败并退回全局默认值
            // (可能是 ModbusTcp),于是连接被路由到根本不适用的分支上。
            Parameters.Variables.Add(new StringParameter("连接方式", ConnBluetooth, "默认用电脑自带蓝牙直连;没有蓝牙时才选透传串口")
            {
                Options = new ObservableCollection<string> { ConnBluetooth, ConnSerial }
            });

            // ── 蓝牙直连用 ──────────────────────────────────────────
            Parameters.Variables.Add(new StringParameter("蓝牙设备名", "",
                "仪器的蓝牙广播名(可只填一部分,不区分大小写)。不确定就先执行「扫描蓝牙设备」命令"));

            Parameters.Variables.Add(new StringParameter("蓝牙地址", "",
                "形如 AA:BB:CC:DD:EE:FF。填了就按地址连,比按名字可靠 —— 现场有多支同型号笔时尤其如此"));

            Parameters.Variables.Add(new NumberParameter("扫描超时", 2, 60, 10,
                "按名字找设备时的广播扫描上限", false, "s"));

            // 手册只规定了帧格式,没写该连哪个 GATT 服务/特征(那是蓝牙模块厂定的)。
            // 驱动会自动识别常见透传模块并按能力兜底,识别不了时才需要手工填这三项,
            // 照着日志里打印出来的服务/特征清单抄即可。短 UUID(如 FFE1)也认。
            Parameters.Variables.Add(new StringParameter("服务UUID", "", "留空=自动识别。手册未规定,由蓝牙模块决定"));
            Parameters.Variables.Add(new StringParameter("写特征UUID", "", "留空=自动识别"));
            Parameters.Variables.Add(new StringParameter("通知特征UUID", "", "留空=自动识别"));

            // ── 透传串口用 ──────────────────────────────────────────
            Parameters.Variables.Add(new StringParameter("串口号", SerialPortOptions.DefaultPort(), "BLE 透传模块枚举出的 COM 口")
            {
                Options = SerialPortOptions.CreateOptions()
            });

            // 波特率是**透传模块串口侧**的速率,由模块自己决定(常见 9600 与 115200),
            // 不是仪器规定的 —— 所以这里给出来让人选,而不是像触摸屏酸度计那样写死。
            Parameters.Variables.Add(new StringParameter("波特率", "115200", "透传模块串口侧速率,按模块说明书填")
            {
                Options = new ObservableCollection<string> { "9600", "19200", "38400", "57600", "115200", "230400" }
            });

            // 只留 Direct,压住基类的全局默认通信方式(否则可能被路由到 ModbusTcp 分支)
            Parameters.Variables.Add(new StringParameter("通信方式", "Direct", "本仪器不经 PLC/网关,固定直连")
            {
                Options = new ObservableCollection<string> { "Direct" }
            });

            InitializeCommands();
        }

        public override bool SupportsZLanGateway => false;

        // ── 可监控参数 ──

        public override IReadOnlyList<CollectableParameter> CollectableParameters => new[]
        {
            // 单位随测量模式变(pH / mV / uS/cm ...),所以这里不写死单位,
            // 由 VALUE_UNIT 那个字符串输出告诉界面当前是什么单位。
            new CollectableParameter("VALUE",   "测量值", "", "获取测量数据", "VALUE", isKey: true),
            new CollectableParameter("TEMP",    "温度",   "℃", "获取测量数据", "TEMP"),
            new CollectableParameter("BATTERY", "电量",   "%", "获取测量数据", "BATTERY"),
        };

        public override int AutoCollectIntervalMs => 1000;

        // ── 连接管理 ──

        protected override async Task<bool> OnConnectAsync()
        {
            CloseInternal();

            IPenLink link;
            try
            {
                link = CreateLink();
            }
            catch (Exception ex)
            {
                _logger.LogError(ex, "[笔式酸度计] 创建连接失败");
                return false;
            }

            link.BytesReceived += OnBytes;
            link.Closed += OnLinkClosed;
            lock (_linkLock) _link = link;

            // 协议里没有握手包,只能靠"收到一帧合法数据"来确认对面确实是这台仪器。
            // 这一步必须在 OpenAsync 之前挂上,因为蓝牙订阅成功后数据可能立刻就到。
            var tcs = new TaskCompletionSource<bool>(TaskCreationOptions.RunContinuationsAsynchronously);
            _firstFrame = tcs;

            using var cts = new CancellationTokenSource(TimeSpan.FromSeconds(45));
            bool opened;
            try
            {
                opened = await link.OpenAsync(cts.Token).ConfigureAwait(false);
            }
            catch (Exception ex)
            {
                _logger.LogError(ex, $"[笔式酸度计] 打开 {link.Description} 异常");
                CloseInternal();
                return false;
            }

            if (!opened)
            {
                _logger.LogError($"[笔式酸度计] 连接失败({link.Description}):{link.LastError}");
                CloseInternal();
                return false;
            }

            // 链路通了不等于对面是这台仪器:
            //   · 蓝牙:订阅成功但连错了设备,就永远收不到 0xFF 开头的帧;
            //   · 串口:透传模块没和笔配对时,COM 口照样开得了,只是没数据。
            // 两种情况都必须报连接失败,不能假装连上了。
            var finished = await Task.WhenAny(tcs.Task, Task.Delay(FirstFrameTimeoutMs)).ConfigureAwait(false);
            _firstFrame = null;

            if (finished == tcs.Task)
            {
                _logger.LogInformation($"[笔式酸度计] 已连接({link.Description})");
                return true;
            }

            _logger.LogError(
                $"[笔式酸度计] {link.Description} 上 {FirstFrameTimeoutMs}ms 内没收到合法数据帧。" +
                (IsBluetooth
                    ? "请确认:笔已开机(不在关机模式)、离电脑不太远、没有被手机 App 占用着;" +
                      "若「蓝牙设备名」填的不是这支笔,请先执行「扫描蓝牙设备」命令看看附近有哪些。"
                    : "请确认:笔已开机、透传模块已与笔配对、串口号与波特率选对。"));
            CloseInternal();
            return false;
        }

        private bool IsBluetooth =>
            !string.Equals(Parameters.GetValue<string>("连接方式"), ConnSerial, StringComparison.Ordinal);

        /// <summary>按「连接方式」造对应的字节管道。</summary>
        private IPenLink CreateLink()
        {
            if (!IsBluetooth)
            {
                var portName = Parameters.GetValue<string>("串口号");
                if (string.IsNullOrWhiteSpace(portName))
                    throw new InvalidOperationException("「连接方式」选了透传串口,但没有配置串口号。");

                if (!int.TryParse(Parameters.GetValue<string>("波特率"), out int baud) || baud <= 0)
                    baud = 115200;

                return new SerialPenLink(portName, baud);
            }

            int scanSec = (int)(Parameters.GetNullableValue<double>("扫描超时") ?? 10);
            return new BleProxyLink(
                Parameters.GetValue<string>("蓝牙设备名") ?? "",
                Parameters.GetValue<string>("蓝牙地址") ?? "",
                Parameters.GetValue<string>("服务UUID") ?? "",
                Parameters.GetValue<string>("写特征UUID") ?? "",
                Parameters.GetValue<string>("通知特征UUID") ?? "",
                Math.Clamp(scanSec, 2, 60) * 1000,
                msg => _logger.LogInformation($"[笔式酸度计/蓝牙] {msg}"));
        }

        /// <summary>底层链路断了(蓝牙断连 / 串口拔了)。</summary>
        private void OnLinkClosed()
        {
            _logger.LogWarning("[笔式酸度计] 链路已断开");
            // 这里只记日志,不改 ConnectionStatus:基类的心跳会调 OnCheckConnectionAsync,
            // 那边发现 _link 不可用或长时间没帧就会把状态打成掉线。
            // 在回调线程里直接改状态容易和正在进行的连接/断开操作打架。
        }

        protected override Task<bool> OnDisconnectAsync()
        {
            CloseInternal();
            return Task.FromResult(true);
        }

        protected override Task<bool> OnCheckConnectionAsync()
        {
            lock (_linkLock)
            {
                if (_link is null || !_link.IsOpen) return Task.FromResult(false);
            }

            var last = new DateTime(Volatile.Read(ref _lastFrameTicks), DateTimeKind.Utc);
            bool alive = (DateTime.UtcNow - last).TotalMilliseconds < StaleThresholdMs;
            if (!alive)
                _logger.LogWarning($"[笔式酸度计] 已超过 {StaleThresholdMs}ms 没收到帧(笔可能已自动关机)");
            return Task.FromResult(alive);
        }

        protected override void OnShutdown()
        {
            CloseInternal();
            base.OnShutdown();
        }

        protected override void Dispose(bool disposing)
        {
            if (disposing) CloseInternal();
            base.Dispose(disposing);
        }

        private void CloseInternal()
        {
            IPenLink? link;
            lock (_linkLock) { link = _link; _link = null; }

            if (link is not null)
            {
                link.BytesReceived -= OnBytes;
                link.Closed -= OnLinkClosed;
                try { link.Dispose(); } catch { /* 收尾：关不掉、停不了也不影响后面，不用管 */ }
            }

            lock (_rxLock) _rxLen = 0;

            _measure = null;
            _settings = null;
            _calibration = null;
            _firstFrame = null;
        }

        // ── 日志包装 ──

        private Func<DeviceParameters, Task<DeviceParameters>> AsyncWrapAction(
            string commandName,
            Func<DeviceParameters?, Task<DeviceParameters>> innerAsync)
            => WrapCommandAsync(_logger, "[笔式酸度计命令", commandName, innerAsync, logStart: false);

    }
}
