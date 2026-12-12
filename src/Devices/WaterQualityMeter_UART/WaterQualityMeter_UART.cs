// ============================================================================
//  WaterQualityMeter_UART.cs
//  便携式三参数水质测定仪驱动(手持式按键款彩屏,pH / 电导率 / 溶解氧,
//  USB 转串口,私有帧协议)。依据《便携式三参数通信协议文档》V1.0。 
//
//  ── 与触摸屏酸度计那台的区别,后来维护的人先看这一段 ──────────────────
//  两台都是 0x15 … 0x16 的帧,长得像,骨子里完全不同:
//    · 酸度计:握手后仪器**主动推**测量包,驱动只是后台收帧、抄快照;
//    · 这一台:**主从问答**,不问就没有数据。每条读命令都是一次串口往返,
//      "获取测量数据"真的会发 15 01 06 16 出去等回应。
//    · 酸度计是小端 ARM;这一台是 8051,**大端**。float/u16/u32 全部高字节在前。
//  所以这里没有接收线程、没有快照缓存;结构就是 Modbus 驱动那种"发-等-解"。
//
//  ── 会话 ──────────────────────────────────────────────────────────
//  未联机(CMD_CONNECT)之前,仪器对其它命令**静默丢弃**,连错误应答都不给。
//  联机成功仪器蜂鸣一声、屏幕出现联机图标,并且联机期间不会自动关机。
//  于是命令超时的第一嫌疑永远是"联机状态丢了"(仪器被人关机重开、USB 掉过),
//  驱动在整轮重发都无应答后会**自动补一次联机再试一次**,不用人工重连。
//
//  ── 写设置没有"写单项"的命令 ──────────────────────────────────────
//  设置是一个 45 字节的整包,读(0x09)写(0x0A)同一结构。改任何一项都是
//  "读回整包 → 改一项 → 整包写回 → 再读回确认"。协议里三个手动温补字段
//  必须写同一个值,这一点已经压在 WqSetting 的结构上,这里不用再操心。
//
//  ── 串口参数写死 ──────────────────────────────────────────────────
//  文档:460800 / 8 / N / 1 固定不可配。只暴露"串口号"一项。需要装设备厂商的驱动不然无法识别到串口
// ============================================================================

using DevicePlugins.Devices;
using MaxChemical.Core;
using MaxChemical.Logging;
using System.Buffers.Binary;
using System.Collections.ObjectModel;
using System.ComponentModel.Composition;
using System.Diagnostics;
using System.IO.Ports;
using System.Text;

namespace WaterQualityMeter_UART
{
    [Export(typeof(IDevice))]
    public partial class WaterQualityMeter_UART : Device, IDeviceScreen
    {
        /// <summary>源码版本戳。**改动本文件时手动更新**,连接时第一行日志打出来,对不上就是构建没生效。</summary>
        public const string SourceStamp = "2026-09-04-a";

        private const string Tag = "[三参数水质仪]";

        private readonly ILogService _logger;

        /// <summary>文档 2:固定 460800 bps,8N1。</summary>
        private const int BaudRate = 460800;

        /// <summary>单条命令等应答的时间。文档建议 500ms~1s。</summary>
        private const int ResponseTimeoutMs = 800;

        /// <summary>同一条命令的发送次数上限。文档:超时可重发 2~3 次。</summary>
        private const int CommandRetries = 3;

        /// <summary>
        /// 串口打开之后、发第一包之前的静置时间。
        /// USB-TTL 芯片开口时翻转 DTR/RTS 可能把仪器复位一次,刚复位的仪器不理人。
        /// </summary>
        private const int SettleAfterOpenMs = 600;

        /// <summary>阻塞读的粒度:越小,等应答的循环检查截止时间越勤,但不至于空转吃 CPU。</summary>
        private const int PortReadTimeoutMs = 50;

        /// <summary>判活:这么久没有任何一次成功应答,就主动探一次。</summary>
        private const int StaleThresholdMs = 5000;

        /// <summary>同一台仪器的串口往返必须串行(一问一答,文档 1)。</summary>
        private readonly SemaphoreSlim _io = new(1, 1);

        private readonly object _portLock = new();
        private SerialPort? _port;
        // 登记占用时的串口名和占用者名，释放时原样用它们（DeviceId 之后可能被改掉）
        private string? _ownedPortName;
        private string? _ownedBy;

        /// <summary>联机应答里的设备信息(ID + 模式使能位图)。null = 还没联机。</summary>
        private volatile WqDeviceInfo? _info;

        /// <summary>最近一次读回的设置整包,写设置时以它为底。</summary>
        private volatile WqSetting? _setting;

        private long _lastOkTicks;
        private int _lineErrors;

        // 握手失败时留证用:线上到底有没有字节、是什么。见 DiagnoseRaw。
        private readonly byte[] _rawPeek = new byte[128];
        private int _rawPeekLen;
        private long _rawTotal;
        private readonly object _rawLock = new();

        /// <summary>模拟模式下的设置,让屏幕在没仪器时也能把设置改来改去。</summary>
        private WqSetting _simSetting = new()
        {
            ManualTemp = 25f, CondRefTemp = 25f, CondTempCoe = 2.0f, CondTdsCoe = 0.5f, CondK = 1.0f,
            DoSal = 0f, DoPressure = 101.3f, TempUnit = 0, IsBeep = 1, DeviceLock = 0, BgLight = 80,
            Shutdown = 5, PhWaterType = 0, PhStdType = 0, PhDispRes = 2, CondStdType = 0,
        };
        private byte _simMode = WqMode.PH;

        public string ScreenKey => "WaterQualityMeterScreen";

        public WaterQualityMeter_UART()
        {
            _logger = LogManager.GetLogger<WaterQualityMeter_UART>();

            DeviceId = "WQM0001";
            Name = "便携式三参数水质测定仪";
            Manufacturer = "手持式三参数水质测定仪(pH / 电导率 / 溶解氧,USB 串口私有协议)";
            ImageLocation = "pack://siteoforigin:,,,/Resources/DeviceIcon/WaterQualityMeter_UART.png";
            Category = DeviceCategories.InlineDetection;
            ComId = "WQM0001";

            AllowedRegions = new List<RegionType>
            {
                RegionType.Feed,
                RegionType.PreHeat,
                RegionType.Reaction,
                RegionType.Quench,
                RegionType.PostProcess
            };

            Parameters.Variables.Add(new StringParameter("DeviceId", "WQM0001", "设备实例编号")
            {
                Options = new ObservableCollection<string> { "WQM0001", "WQM0002", "WQM0003", "WQM0004" }
            });

            Parameters.Variables.Add(new StringParameter("串口号", SerialPortOptions.DefaultPort(), "仪器 USB 线对应的串口(460800 8N1,固定)")
            {
                Options = SerialPortOptions.CreateOptions()
            });

            // 只保留 Direct:压住基类的全局默认通信方式,免得被路由到 ModbusTcp 分支。
            Parameters.Variables.Add(new StringParameter("通信方式", "Direct", "本仪器仅支持 USB 串口直连")
            {
                Options = new ObservableCollection<string> { "Direct" }
            });

            InitializeCommands();
        }

        /// <summary>USB 直连,不走 ZLAN 网关。</summary>
        public override bool SupportsZLanGateway => false;

        // ── 可监控参数 ──

        public override IReadOnlyList<CollectableParameter> CollectableParameters => new[]
        {
            new CollectableParameter("VALUE",      "当前测量值",  "",  "获取测量数据", "VALUE", isKey: true),
            new CollectableParameter("TEMP",       "温度",        "℃", "获取测量数据", "TEMP"),
            new CollectableParameter("MODE_CODE",  "测量模式码",  "",  "获取测量数据", "MODE_CODE"),
            new CollectableParameter("POLE_LEVEL", "电极状态等级", "", "获取测量数据", "POLE_LEVEL"),
            new CollectableParameter("CAL_LEVEL",  "校准状态等级", "", "获取测量数据", "CAL_LEVEL"),
        };

        /// <summary>文档 7:实时数据轮询间隔建议 ≥ 200ms。</summary>
        public override int AutoCollectIntervalMs => 1000;

        // ── 连接管理 ──

        protected override async Task<bool> OnConnectAsync()
        {
            var portName = Parameters.GetValue<string>("串口号");
            if (string.IsNullOrWhiteSpace(portName))
            {
                _logger.LogError($"{Tag} 未配置串口号");
                return false;
            }

            _logger.LogInformation(
                $"{Tag} {SourceStamp} 连接 {portName} @ {BaudRate}/8/N/1(文档规定,不可改)。" +
                $"本机现有串口:{string.Join("、", SerialPortOptions.Scan())}");

            // DTR/RTS 两种接法都试:USB-TTL 芯片把这两根线引出来了,有的板子拿它当复位脚。
            foreach (bool assertDtrRts in new[] { true, false })
            {
                if (await TryConnectAsync(portName, assertDtrRts).ConfigureAwait(false))
                    return true;

                CloseInternal();
            }

            CloseInternal();
            _logger.LogError($"{Tag} {portName} 联机失败。" + DiagnoseRaw());
            return false;
        }

        private async Task<bool> TryConnectAsync(string portName, bool assertDtrRts)
        {
            CloseInternal();

            lock (_rawLock) { _rawPeekLen = 0; _rawTotal = 0; }
            Volatile.Write(ref _lineErrors, 0);

            // 登记占用：和 Runtime 的串口通道或别的设备配到同一个口时，给出明确原因而不是「拒绝访问」
            var owner = $"{GetType().Name}/{(string.IsNullOrEmpty(DeviceId) ? GetHashCode().ToString() : DeviceId)}";
            if (!SerialPortOwnership.TryAcquire(portName, owner, out var otherOwner))
            {
                _logger.LogError($"{Tag} {portName} 已被 {otherOwner} 占用,不能打开。检查是不是两台设备配了同一个串口号。");
                return false;
            }
            _ownedPortName = portName;
            _ownedBy = owner;

            try
            {
                var port = new SerialPort(portName, BaudRate, Parity.None, 8, StopBits.One)
                {
                    ReadTimeout = PortReadTimeoutMs,
                    WriteTimeout = 1000,
                    DtrEnable = assertDtrRts,
                    RtsEnable = assertDtrRts,
                };
                port.ErrorReceived += OnPortErrorReceived;
                port.Open();
                port.DiscardInBuffer();
                port.DiscardOutBuffer();

                lock (_portLock) _port = port;

                _logger.LogInformation($"{Tag} {portName} 已打开(DTR/RTS={assertDtrRts})");
            }
            catch (Exception ex)
            {
                _logger.LogError(ex, $"{Tag} 打开串口 {portName} 失败(DTR/RTS={assertDtrRts})");
                return false;
            }

            await Task.Delay(SettleAfterOpenMs).ConfigureAwait(false);

            // 先补一个断开:上一次没正常收尾的话仪器还认为自己连着,清干净再联机。
            // 仪器对断开不回应答;未联机时它会被静默丢弃 —— 两种情况都无害。
            WriteRaw(WqProtocol.BuildDisconnect());
            await Task.Delay(100).ConfigureAwait(false);

            var resp = await Task.Run(() => TransactCore(WqCmd.Connect, null, ResponseTimeoutMs, CommandRetries))
                                 .ConfigureAwait(false);
            if (resp is null)
            {
                _logger.LogWarning($"{Tag} 联机无应答(DTR/RTS={assertDtrRts})。" + DiagnoseRaw());
                return false;
            }
            if (!resp.Ok)
            {
                _logger.LogWarning($"{Tag} 联机被拒:{WqResult.Name(resp.Result)}");
                return false;
            }

            try
            {
                _info = WqProtocol.ParseDeviceInfo(resp.Param);
            }
            catch (Exception ex)
            {
                _logger.LogError(ex, $"{Tag} 联机应答参数解析失败:{WqProtocol.Hex(resp.Param)}");
                return false;
            }

            Volatile.Write(ref _lastOkTicks, DateTime.UtcNow.Ticks);

            var info = _info!;
            _logger.LogInformation(
                $"{Tag} 联机成功({portName},DTR/RTS={assertDtrRts})。设备 ID={info.DeviceId}," +
                $"已启用模式={info.EnabledModesText}(位图 0x{info.ModesSta:X4})");

            if (info.DeviceId != 1)
                _logger.LogWarning($"{Tag} 设备 ID={info.DeviceId},文档写本机型固定为 1,请确认接的是这台仪器");

            // 顺手把设置整包读回来缓存,屏幕打开时不用再等一次
            await FetchSettingAsync().ConfigureAwait(false);
            return true;
        }

        protected override Task<bool> OnDisconnectAsync()
        {
            // 断开命令不回应答,发完直接关串口(文档 6.2)。仪器会清联机图标并恢复自动关机计时。
            try { WriteRaw(WqProtocol.BuildDisconnect()); } catch { /* 收尾：关不掉、停不了也不影响后面，不用管 */ }
            CloseInternal();
            return Task.FromResult(true);
        }

        protected override async Task<bool> OnCheckConnectionAsync()
        {
            lock (_portLock)
            {
                if (_port is null || !_port.IsOpen) return false;
            }

            var last = new DateTime(Volatile.Read(ref _lastOkTicks), DateTimeKind.Utc);
            if ((DateTime.UtcNow - last).TotalMilliseconds < StaleThresholdMs) return true;

            // 一直没人读数据(比如屏幕没开、流程没跑),主动探一次,顺带刷新联机状态
            var resp = await TransactAsync(WqCmd.GetData).ConfigureAwait(false);
            if (resp is null)
                _logger.LogWarning($"{Tag} 探测无应答,判为离线");
            return resp is not null;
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
            lock (_portLock)
            {
                if (_port is not null)
                {
                    try { _port.ErrorReceived -= OnPortErrorReceived; } catch { /* 收尾：关不掉、停不了也不影响后面，不用管 */ }
                    try { _port.Close(); } catch { /* 收尾：关不掉、停不了也不影响后面，不用管 */ }
                    try { _port.Dispose(); } catch { /* 收尾：关不掉、停不了也不影响后面，不用管 */ }
                }
                _port = null;
            }
            if (_ownedPortName != null && _ownedBy != null)
            {
                SerialPortOwnership.Release(_ownedPortName, _ownedBy);
            }
            _ownedPortName = null;
            _ownedBy = null;
            _info = null;
            _setting = null;
        }

        private void OnPortErrorReceived(object sender, SerialErrorReceivedEventArgs e)
        {
            int n = Interlocked.Increment(ref _lineErrors);
            if (n <= 5)
                _logger.LogWarning($"{Tag} 串口线路错误({e.EventType}),第 {n} 次");
        }

        /// <summary>
        /// 联机失败时把线上收到的原始字节说清楚:一个字节都没有,和收到一堆解不开的字节,
        /// 排查方向完全相反。
        /// </summary>
        private string DiagnoseRaw()
        {
            long total;
            string hex;
            lock (_rawLock)
            {
                total = _rawTotal;
                hex = _rawPeekLen == 0 ? "" : BitConverter.ToString(_rawPeek, 0, _rawPeekLen).Replace('-', ' ');
            }
            int errors = Volatile.Read(ref _lineErrors);

            if (total == 0)
            {
                string s = "已发出联机命令(15 01 01 16),等待窗口内串口上一个字节都没收到。";
                if (errors > 0)
                    return s + $"但串口驱动报了 {errors} 次线路错误 —— 线上有电平在动、解不成字节,指向波特率或接线。" +
                               "注意这台仪器是 460800,普通 USB 转串口线有的跑不到这个速率。";
                return s + "线路错误也是 0,RX 完全安静。可能:串口选错(看设备管理器里哪个 COM 口随仪器 USB 线插拔出现)、" +
                           "仪器没开机、USB 线是只有电源的充电线。";
            }

            return $"串口上收到了 {total} 字节,但没有一个能解成合法应答帧(0x15 | 长度 | 0x00 … | 0x16)。" +
                   $"线是通的、数据对不上 —— 多半是串口号选到了别的设备,或波特率不匹配。开头这些字节:{hex}";
        }

        // ── 日志包装 ──

        private Func<DeviceParameters, Task<DeviceParameters>> AsyncWrapAction(
            string commandName,
            Func<DeviceParameters?, Task<DeviceParameters>> innerAsync)
            => WrapCommandAsync(_logger, $"{Tag}[命令", commandName, innerAsync, logStart: false);

    }
}
