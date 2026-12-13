using DevicePlugins.Devices;
using MaxChemical.Core;
using MaxChemical.Logging;
using System.Collections.ObjectModel;
using System.ComponentModel.Composition;
using System.Diagnostics;

namespace SyringePump_Tricontinent_C3000
{
    /// <summary>
    /// Tricontinent C3000 注射泵(带集成分配阀)驱动,DT 协议,RS-232/RS-485 ASCII。
    ///
    /// ── 协议来源 ────────────────────────────────────────────────────────
    /// 命令表移植自 PyLabware(Cronin Group,MIT License,Copyright (c) 2021),
    /// 文件 PyLabware/devices/tricontinent_c3000.py,原始依据是 Tricontinent 操作手册 8694-12 E。
    /// 只搬协议,不引入任何运行时依赖。
    ///
    /// ── 串口设置 ────────────────────────────────────────────────────────
    /// 9600, 8 数据位, 无校验, 1 停止位。
    ///
    /// ── 报文格式(DT 协议)──────────────────────────────────────────────
    /// 发送: "/" + 站号字符 + 命令串 + ["R"] + "\r\n"
    ///        站号字符不是数字,是泵体上拨码开关位置的映射:拨 0 → '1',拨 9 → ':',拨 A → ';' ……
    ///        结尾的 "R" 是"立即执行",不带 R 的命令只是排进缓冲区等后续 R 一起跑。
    ///        查询类命令(? 开头)不加 R —— 它们本来就是立即应答的。
    /// 接收: "/0" + 状态字节 + 数据 + "\u0003\r\n"
    ///        状态字节是一个 ASCII 字符,按位取含义:
    ///          bit5 = 1 空闲 / 0 忙
    ///          低 4 位 = 错误码(0 表示无错)
    ///        所以每一次应答都自带一次健康检查,这一点比 Modbus 设备友好得多。
    ///
    /// ── 体积与步数的换算 ────────────────────────────────────────────────
    /// 泵本身只认"步数"(increments),不认体积。满行程步数由分辨率模式决定:
    ///     N0 普通模式      = 3000 步(上电默认)
    ///     N1/N2 微步模式   = 24000 步
    /// 于是 步数 = 体积 / 注射器规格 × 满行程步数。
    /// 注射器规格必须与实际装的针筒一致,配错了泵不会报错,只会默默打错量 ——
    /// 这是这类泵现场最容易出的事故,所以规格做成了必填参数而不是写死。
    ///
    /// ── 阀位表示法 ──────────────────────────────────────────────────────
    /// Y 型阀 / 90°阀 / T 型阀用 IOBE 表示法:I=进样口, O=出样口, B=旁通, E=额外口。
    /// 6 通分配阀用 I1..I6 / O1..O6:I 是顺时针转过去,O 是逆时针转过去(选近的那个方向省时间)。
    /// 3 通分配阀两种都可能,取决于出厂 Uxx 配置。
    /// </summary>
    [Export(typeof(IDevice))]
    public partial class SyringePump_Tricontinent_C3000 : Device
    {
        private readonly ILogService _logger;
        private readonly AsciiLineProtocol _proto;

        /// <summary>
        /// 拨码开关位置 → 串口上的站号字符。照抄手册 p.23,注意 F 位不可用。
        /// 这层映射是 DT 协议特有的坑:面板上拨 "0",报文里要写 '1'。
        /// </summary>
        private static readonly Dictionary<string, string> SwitchAddresses = new()
        {
            ["0"] = "1",
            ["1"] = "2",
            ["2"] = "3",
            ["3"] = "4",
            ["4"] = "5",
            ["5"] = "6",
            ["6"] = "7",
            ["7"] = "8",
            ["8"] = "9",
            ["9"] = ":",
            ["A"] = ";",
            ["B"] = "<",
            ["C"] = "=",
            ["D"] = ">",
            ["E"] = "?",
            ["广播"] = "-",
        };

        /// <summary>
        /// 状态字节低 4 位的错误码,照抄手册 p.90 与 PyLabware 的 ERROR_CODES。
        /// </summary>
        private static readonly Dictionary<int, string> ErrorCodes = new()
        {
            [0b0000] = "无错误",
            [0b0001] = "初始化失败",
            [0b0010] = "无效命令",
            [0b0011] = "无效操作数",
            [0b0100] = "校验和错误",
            [0b0110] = "EEPROM 故障",
            [0b0111] = "设备未初始化",
            [0b1000] = "CAN 总线故障",
            [0b1001] = "柱塞过载",
            [0b1010] = "阀过载",
            [0b1011] = "当前阀位不允许柱塞移动(先切阀位)",
            [0b1111] = "命令溢出",
        };

        /// <summary>分辨率模式 → 满行程步数。</summary>
        private static int StrokeIncrements(string mode) => mode switch
        {
            "N1" => 24000,
            "N2" => 24000,
            _ => 3000,      // N0,上电默认
        };

        // ── 命令表(照抄自 PyLabware tricontinent_c3000.py)────────────────
        private const string CmdInitAllCw = "Z";     // 初始化柱塞与阀,阀位从注射器侧顺时针编号
        private const string CmdInitAllCcw = "Y";    // 同上,逆时针编号
        private const string CmdMoveAbs = "A";       // 柱塞移到绝对步数
        private const string CmdPickupRel = "P";     // 相对吸液(步数)
        private const string CmdDispenseRel = "D";   // 相对排液(步数)
        private const string CmdValveIn = "I";       // 阀转到进样口 / 顺时针第 n 位
        private const string CmdValveOut = "O";      // 阀转到出样口 / 逆时针第 n 位
        private const string CmdValveBypass = "B";   // 阀转到旁通位
        private const string CmdValveExtra = "E";    // 阀转到额外位
        private const string CmdTerminate = "T";     // 立即终止当前动作
        private const string CmdSetSpeedCode = "S";  // 速度档位 0~40
        private const string CmdSetResolution = "N"; // 分辨率模式
        private const string CmdGetStatus = "?Q";    // 查状态(只看状态字节)
        private const string CmdGetPlungerPos = "?"; // 查柱塞绝对步数
        private const string CmdGetValvePos = "?6";  // 查阀位
        private const string CmdGetInitStatus = "?19"; // 查是否已初始化
        private const string CmdGetFwVersion = "?23";  // 查固件版本

        /// <summary>忙等待的上限。柱塞满行程最慢档大约二十几秒,留足余量。</summary>
        private const int BusyWaitTimeoutMs = 60000;
        private const int BusyPollIntervalMs = 200;

        // ── 最近一次读数 ──
        private int _lastPlungerSteps;
        private double _lastVolume;
        private string _lastValvePos = "";
        private bool _lastIdle = true;
        private bool _lastInitialized;
        private string _lastError = "无错误";

        // ── 模拟模式状态 ──
        private int _simPlungerSteps;
        private string _simValvePos = "i";
        private bool _simInitialized;

        public SyringePump_Tricontinent_C3000()
        {
            _logger = LogManager.GetLogger<SyringePump_Tricontinent_C3000>();

            DeviceId = "C3000-01";
            Name = "注射泵(Tricontinent C3000)";
            Manufacturer = "Tricontinent C3000 · DT Protocol";
            ImageLocation = "pack://siteoforigin:,,,/Resources/DeviceIcon/SyringePumpC3000.png";
            Category = DeviceCategories.Pumps;
            ComId = "C3000-01";
            ConnectionManager = DeviceConnectionManagerFactory.GetInstance();
            AllowedRegions = new List<RegionType>()
            {
                RegionType.Feed,
                RegionType.Reaction,
                RegionType.Quench,
                RegionType.PostProcess
            };

            Parameters.Variables.Add(new StringParameter("DeviceId", "C3000-01", "设备ID")
            {
                Options = new ObservableCollection<string>() { "C3000-01", "C3000-02", "C3000-03", "C3000-04" },
            });

            // 拨码地址:泵体侧面那个旋钮的刻度,不是站号字符本身
            Parameters.Variables.Add(new StringParameter("拨码地址", "0",
                "泵体上旋转拨码开关的刻度(0~9/A~E)。F 位不可用。多台泵串在同一条 485 上时必须各不相同。")
            {
                Options = new ObservableCollection<string>()
                    { "0", "1", "2", "3", "4", "5", "6", "7", "8", "9", "A", "B", "C", "D", "E", "广播" },
            });

            // 注射器规格:必须与实际装的针筒一致,否则打量全错且泵不会报错
            Parameters.Variables.Add(new StringParameter("注射器规格", "5",
                "实际安装的针筒容量(mL)。这个值只用于体积↔步数换算,配错泵不会报错,只会默默打错量。")
            {
                Options = new ObservableCollection<string>()
                    { "0.05", "0.1", "0.25", "0.5", "1", "2.5", "5", "10", "25", "50" },
            });

            Parameters.Variables.Add(new StringParameter("分辨率模式", "N0",
                "N0=普通模式满行程 3000 步(上电默认);N1/N2=微步模式 24000 步。改这里只影响换算,真要切模式请用「设置分辨率」命令。")
            {
                Options = new ObservableCollection<string>() { "N0", "N1", "N2" },
            });

            // C3000 是 9600/8/None/1
            DeviceParameterOptions.AddSerialParameters(Parameters,
                baudRate: "9600", parity: "None", dataBits: "8", stopBits: "One");

            _proto = new AsciiLineProtocol(GetTransportAsync, msg => _logger?.LogDebug(msg))
            {
                // 前缀在每条命令下发前按拨码地址刷新(见 SyncAddress)
                CommandPrefix = "/1",
                // 结束符里不含 "R":要不要立即执行由每条命令自己决定,查询类命令加了 R 反而多一次空执行。
                CommandTerminator = "\r\n",
                // 前缀留空,自己在 ParseReply 里校验 —— 交给 Strip 剥的话,
                // 收到一帧不以 "/0" 开头的脏数据时会把 '/' 当状态字节,解出一个莫名其妙的"命令溢出"。
                ReplyPrefix = "",
                ReplyTerminator = "\u0003\r\n",
                ArgsDelimiter = "",
                TimeoutMs = 3000,
            };

            InitializeCommands();
        }

        public override IReadOnlyList<CollectableParameter> CollectableParameters { get; } = new[]
        {
            new CollectableParameter("CurrentVolume", "当前液量", "mL", source: "获取所有数据", isKey: true),
            new CollectableParameter("PlungerSteps", "柱塞步数", "步", source: "获取所有数据"),
            new CollectableParameter("ValvePosition", "阀位", "", source: "获取所有数据"),
        };

        public override int AutoCollectIntervalMs => 2000;

        public override bool SupportsZLanGateway => true;

        /// <summary>
        /// 吸液/排液/绝对移动三条命令的实现只差一个命令字母和方向,抽出来共用。
        /// </summary>
        /// <param name="command">P / D / A</param>
        /// <param name="label">日志用的中文名</param>
        /// <param name="direction">模拟模式下柱塞步数的变化方向:+1 吸, -1 排, 0 绝对定位</param>
        private Func<DeviceParameters, Task<DeviceParameters>> MoveActionFactory(
            string command, string label, int direction)
        {
            return async parameter =>
            {
                SyncAddress();
                double stroke = StrokeIncrements(GetResolutionMode());
                double syringeMl = GetSyringeVolumeMl();
                double volume = Math.Max(0, parameter.GetValue<double>("Volume"));
                bool wait = parameter.GetValue<bool>("WaitForCompletion");

                // 体积 → 步数。四舍五入到整步:泵不接受小数步。
                int steps = (int)Math.Round(volume / syringeMl * stroke);
                steps = (int)AsciiLineProtocol.Clamp(steps, 0, stroke);

                OnStateChanged($"CommandState_{label}", CommandExecutionState.Running);

                if (IsSimulationMode)
                {
                    await Task.Delay(600);
                    _simPlungerSteps = direction switch
                    {
                        +1 => Math.Min((int)stroke, _simPlungerSteps + steps),
                        -1 => Math.Max(0, _simPlungerSteps - steps),
                        _ => steps
                    };
                    OnStateChanged($"CommandState_{label}", CommandExecutionState.Succeeded);
                    return MoveResult(true, steps, "");
                }

                // 上一动作没做完就发下一条,泵会回「命令溢出」,先等空闲
                await WaitUntilIdleAsync();
                var r = await SendActionAsync(command + steps);

                if (r.Ok && wait)
                {
                    await WaitUntilIdleAsync();
                }
                InfoLog($"{label} {volume} mL({steps} 步):{(r.Ok ? "成功" : r.Error)}");

                OnStateChanged($"CommandState_{label}",
                    r.Ok ? CommandExecutionState.Succeeded : CommandExecutionState.Failed);
                return MoveResult(r.Ok, steps, r.Error);
            };
        }

        private static DeviceParameters InitResult(bool ok, string error) => new DeviceParameters()
        {
            Variables = new ObservableCollection<ParameterBase>()
            {
                new BooleanParameter("Success", ok, "执行成功", true),
                new StringParameter("Error", error ?? "", "错误描述", true)
            }
        };

        private static DeviceParameters MoveResult(bool ok, int steps, string error) => new DeviceParameters()
        {
            Variables = new ObservableCollection<ParameterBase>()
            {
                new BooleanParameter("Success", ok, "执行成功", true),
                new NumberParameter("Steps", 0, 24000, steps, "换算出的步数", true, "步"),
                new StringParameter("Error", error ?? "", "错误描述", true)
            }
        };

        public override DeviceState GetCurrentState()
        {
            return new DeviceState
            {
                States = new Dictionary<string, object>
                {
                    ["CurrentVolume"] = _lastVolume,
                    ["PlungerSteps"] = (double)_lastPlungerSteps,
                    ["ValvePosition"] = _lastValvePos,
                    ["IsIdle"] = _lastIdle,
                    ["IsInitialized"] = _lastInitialized
                }
            };
        }

        // ── 连接 ──

        protected override async Task<bool> OnConnectAsync()
        {
            if (IsSimulationMode) return true;

            try
            {
                SyncAddress();
                var r = await QuerySafeAsync(CmdGetFwVersion);
                if (!r.Ok && string.IsNullOrEmpty(r.Data))
                {
                    ErrorLog($"连接失败:{r.Error}", null);
                    return false;
                }
                InfoLog($"串口连接成功,固件版本 \"{r.Data}\"");

                // 上电后没初始化的话,后续所有移动命令都会被拒。这里只提示不自动初始化 ——
                // 初始化会把柱塞排空,在不知道管路里装着什么的情况下自动执行太危险。
                var init = await QuerySafeAsync(CmdGetInitStatus);
                _lastInitialized = init.Data?.Trim() == "1";
                if (!_lastInitialized)
                {
                    _logger?.LogWarning("泵尚未初始化,移动命令会被拒绝。请先执行「初始化」命令。");
                }
                return true;
            }
            catch (Exception e)
            {
                ErrorLog("串口连接失败", e);
                return false;
            }
        }

        protected override async Task<bool> OnConnectViaGatewayAsync() => await OnConnectAsync();

        protected override Task<bool> OnDisconnectAsync()
        {
            InfoLog("断开 Tricontinent C3000");
            return Task.FromResult(true);
        }

        // ── 命令包装 ──

        private Func<DeviceParameters, Task<DeviceParameters>> WrapAction(
            string commandName, Func<DeviceParameters, Task<DeviceParameters>> innerAsync)
            => WrapCommandAsync(_logger, "[C3000 命令", commandName, innerAsync);

    }
}
