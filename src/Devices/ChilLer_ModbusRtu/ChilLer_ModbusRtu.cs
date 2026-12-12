// ============================================================================
//  Chiller_ModbusRTU.cs
//  自研冷水机驱动 —— Modbus RTU / RS485。
//  依据《主机触模屏通讯协议2023》。
//
//  ── 通信参数(文档"1. 数据定义说明"写死) ───────────────────────────
//      9600 / N / 8 / 1,Modbus RTU + CRC16。
//      地址：大板的设备地址固定为：1。
//      当触摸屏与主板断开后再连接都需要重新传输一次所有需要的参数。
//
//  ── 寄存器全景 ────────────────────────────────────────────────────
//      0x0000~0x001E 读:系统信息(运行状态、输入状态、防冻温度、继电器、
//                          故障位、液体温度、压缩机电流、累计时间、故障明细)
//      0x0100~0x011F 读:版本信息(ASCII 表示版本号)
//      0x0200        写:用户操作命令(0x06 写单个,或 0x05 写线圈)
//      0x0400~0x0408 读/写:常规参数(设定温度、起停方式、压缩机选择、
//                            通讯地址、波特率、校验位)
//      0x0500~0x005F 读/写:厂家参数(一键启动、来电自启、报警输出、
//                            DI 选择、加载/卸载偏差、温度上下限、
//                            低温保护、超温预警/报警/回差、各类延时、
//                            电流检测与额定电流、各类常开常闭开关)
//      开机/关机有两条路:
//        (1) 0x06 写单个寄存器到 0x0200,数据值 0x0072 开机 / 0x0070 关机;
//        (2) 0x05 写线圈,地址 0x0200+相对地址,数据值 0xFF00 命令有效。
//      两条路都按文档保留,现场以固件实际支持为准。
//
//  ── 真机实测结论(2026-10-22 串口抓帧,与文档有出入,以实测为准) ─────
//      ① 0x0000 系统区一次最多干净回 16 个寄存器(0x0000~0x000F);
//         一次读 31 个时,应答前 16 个是真实数据,尾部是脏缓冲(混着上一帧
//         碎片)且 CRC 错误 —— 读 31 个会导致整条命令失败。
//      ② 0x04xx 常规参数区忽略读取数量,任何 count 都只回 1 个寄存器
//         —— 常规参数必须逐寄存器读。
//      ③ 0x0100 版本信息块、0x0500 厂家参数块在本机上不存在
//         (返回 Modbus 异常码 0x02 非法地址),驱动不再读取。
//      ④ 0x03 与 0x04 功能码对 0x0000 区都可用;系统区按 0x04 读。
//
//  ── 小数点 ────────────────────────────────────────────────────────
//      温度单位:0.1℃(寄存器值 = 实际值 ×10);电流单位:0.1A。
//      所有温度/电流进出都要 ×10 / ÷10,别只改一头。
// ============================================================================

using DevicePlugins.Devices;
using MaxChemical.Core;
using MaxChemical.Logging;
using System.Collections.Concurrent;
using System.Collections.ObjectModel;
using System.ComponentModel.Composition;
using System.Diagnostics;

namespace Chiller_ModbusRTU
{
    [Export(typeof(IDevice))]
    public partial class Chiller_ModbusRTU : Device, IDeviceScreen
    {
        /// <summary>
        /// 源码版本戳。**改动本文件时手动更新**。
        /// 现场日志第一行会打出来 —— 改完代码日志却没变,先看这里对不对。
        /// </summary>
        public const string SourceStamp = "2026-10-22-chiller-b";

        private readonly ILogService _logger;

        private const int MaxRetries = 3;
        private const int RetryDelayMs = 100;
        private const int IoTimeoutMs = 500; // 冷水机响应慢，给 1.5s

        public string ScreenKey => "ChillerScreen";

        public Chiller_ModbusRTU()
        {
            _logger = LogManager.GetLogger<Chiller_ModbusRTU>();

            DeviceId = "CHL0001";
            Name = "自研冷水机";
            Manufacturer = "自研冷水机 Modbus RTU / RS485";
            ImageLocation = "pack://siteoforigin:,,,/Resources/DeviceIcon/ChilLer.png";
            Category = DeviceCategories.Reactors;
            ComId = "CHL0001";

            AllowedRegions = new List<RegionType>
            {
                RegionType.Feed,
                RegionType.PreHeat,
                RegionType.Reaction,
                RegionType.Quench,
                RegionType.PostProcess
            };

            Parameters.Variables.Add(new StringParameter("DeviceId", "CHL0001", "设备实例编号")
            {
                Options = new ObservableCollection<string> { "CHL0001", "CHL0002", "CHL0003", "CHL0004" }
            });

            Parameters.Variables.Add(new StringParameter("串口号", SerialPortOptions.DefaultPort(), "RS485 转换器对应的串口")
            {
                Options = SerialPortOptions.CreateOptions()
            });

            // 文档"1. 数据定义说明"写死 9600,N,8,1。
            // 但常规参数 0x0407/0x0408 可改波特率/校验,所以做成可配。
            Parameters.Variables.Add(new StringParameter("波特率", "9600", "文档规定 9600")
            {
                Options = new ObservableCollection<string> { "4800", "9600", "19200", "38400" }
            });

            Parameters.Variables.Add(new StringParameter("校验位", "None", "文档规定无校验")
            {
                Options = new ObservableCollection<string> { "None", "Odd", "Even" }
            });

            Parameters.Variables.Add(new StringParameter("数据位", "8")
            {
                Options = new ObservableCollection<string> { "7", "8" }
            });

            Parameters.Variables.Add(new StringParameter("停止位", "One")
            {
                Options = new ObservableCollection<string> { "One", "Two" }
            });

            Parameters.Variables.Add(new StringParameter("通信方式", "Direct", "通信方式")
            {
                Options = new ObservableCollection<string> { "Direct", "ModbusTcp", "ZLanGateway", "RemoteServer" }
            });

            Parameters.Variables.Add(new StringParameter("DTU序列号", "HTVA8YXK7XKN",
                "RemoteServer 模式必填：DTU 登录包中的设备序列号"));

            // 文档:"大板的设备地址固定为：1"。做成可配是为了现场排查。
            Parameters.Variables.Add(new NumberParameter("Modbus站号", 1, 254, 1,
                "文档规定大板地址固定为 1，现场按仪器设置填"));

            InitializeCommands();
            // 只差「做哪一个」的几条指令并成一条（Device.MergeCommands）：原来的还在、还能执行，老流程不受影响
            MergeCommands("开关机", "开机或者关机", "动作", ("开机", "开机"), ("关机", "关机"));
            MergeCommands("压缩机允许 / 禁止", "允许或者禁止压缩机运行", "动作", ("允许", "压缩机允许"), ("禁止", "压缩机禁止"));
            MergeCommands("开关机(线圈)", "开机或者关机（写线圈的那种方式）", "动作", ("开机", "开机(线圈)"), ("关机", "关机(线圈)"));
            MergeCommands("压缩机允许 / 禁止(线圈)", "允许或者禁止压缩机运行（写线圈的那种方式）", "动作", ("允许", "压缩机允许(线圈)"), ("禁止", "压缩机禁止(线圈)"));
        }

        public override bool SupportsZLanGateway => true;

        // ── 可监控参数 ──


        public override IReadOnlyList<CollectableParameter> CollectableParameters => new[]
        {
            new CollectableParameter("LIQUID_TEMP",  "液体温度",  "℃", "获取所有数据", "LIQUID_TEMP", isKey: true),
            new CollectableParameter("SET_TEMP",     "设定温度",  "℃", "获取所有数据", "SET_TEMP"),
            new CollectableParameter("COMP1_CURRENT","1#压缩机电流", "A", "获取所有数据", "COMP1_CURRENT"),
            new CollectableParameter("COMP2_CURRENT","2#压缩机电流", "A", "获取所有数据", "COMP2_CURRENT"),
            new CollectableParameter("RUN_STATE",    "运行状态",  "",   "获取所有数据", "RUN_STATE_TEXT"),
        };

        public override int AutoCollectIntervalMs => 1000;

        // ── 连接 ──

        /// <summary>
        /// 直连模式的连接探测:读 0x0000 机组运行状态,再读 0x0100 版本信息。
        ///
        /// 文档没有给出"产品类型编号"这种身份寄存器,只能靠读系统信息是否成功
        /// 判断"对面是不是这台设备"。
        /// </summary>
        protected override async Task<bool> OnConnectAsync() => await ProbeAsync("直连");

        protected override Task<bool> OnConnectViaGatewayAsync() => ProbeAsync("ZLAN 网关");

        private async Task<bool> ProbeAsync(string via)
        {
            try
            {
                _logger.LogInformation(
                    $"[冷水机 {SourceStamp}] 经{via}连接,站号 {GetSlaveAddress()}," +
                    $"串口 {Parameters.GetValue<string>("串口号")} @ {Parameters.GetValue<string>("波特率")}/8/N/1");

                ushort[] regs = await ReadRegistersAsync(Regs.RunState, 1, CancellationToken.None);
                if (regs.Length < 1) { ErrorLog("连接失败:读运行状态没有得到有效应答"); return false; }

                // 真机没有版本信息块(0x0100 返回 0x02 非法地址),探测只读运行状态
                InfoLog($"连接成功:运行状态 {RunStateText.Describe(regs[0])}");
                return true;
            }
            catch (TimeoutException)
            {
                ErrorLog("连接超时:串口通了但仪器没应答 —— 多半是站号不对,或者 485 的 A/B 反接了");
                return false;
            }
            catch (Exception e)
            {
                ErrorLog($"连接失败:{e.Message}", e);
                return false;
            }
        }

        protected override async Task<bool> OnCheckConnectionAsync()
        {
            try
            {
                var regs = await ReadRegistersAsync(Regs.RunState, 1, CancellationToken.None);
                return regs.Length == 1;
            }
            catch { return false; }
        
        }

        // ── 日志包装 ──

        private Func<DeviceParameters, Task<DeviceParameters>> AsyncWrapAction(
            string commandName, Func<DeviceParameters?, Task<DeviceParameters>> inner)
            => WrapCommandAsync(_logger, "[冷水机命令", commandName, inner, logStart: false, requireSuccess: true);

    }
}