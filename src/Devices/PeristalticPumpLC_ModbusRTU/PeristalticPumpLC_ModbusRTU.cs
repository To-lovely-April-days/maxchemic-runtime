// ============================================================================
//  PeristalticPumpLC_ModbusRTU.cs
//  创锐 LC / FC 系列蠕动泵(触摸屏款)驱动 —— Modbus RTU / RS485。
//  依据《LC 蠕动泵通讯规约》20250926-v4.3。
//
//  ── 通信参数 ──────────────────────────────────────────────────────
//      出厂 9600 / N / 8 / 1,从站地址 1(泵菜单里可看)。大端,float 高字在前。
//      只用保持寄存器:0x03 读、0x06 写单个、0x10 写多个。
//
//  ── 先开 485,再写别的 ─────────────────────────────────────────────
//      寄存器 254「485 状态」:写 3 使能、写 0 禁能,**掉电不存**;读回 3 = 使能、1 = 禁能。
//      手册:"一切写指令都是在 485 控制方式使能情况下且非校准状态才有效"。
//      所以驱动在连接时把 254 写成 3,之后每条写命令前再读一次 254,不是 3 就补写。
//      泵断电重启后 485 会回到禁能,这一步省不掉。
//
//  ── 三个"加 0x8000"的寄存器 ──────────────────────────────────────
//      泵头(10)、泵管(11)、运转模式(12)写入时要把最高位置 1,即 0x8000 + 编号;
//      读回来是不带 0x8000 的。手册还写"读取泵头号 / 泵管号时返回值为编号加 1",
//      但同一份手册第 9 页那段 25 个寄存器的整块示例里,寄存器 10 读到 0x0C 却注为
//      LP25(编号 0x0C),对不上"加 1"。这里按手册明文的"加 1"处理,并把原始值
//      一起透出(HEAD_RAW / TUBE_RAW),现场若发现差一位,只改 HeadReadOffset 一处。
//
//  ── 方向的取值,手册自相矛盾 ───────────────────────────────────────
//      第 2 页寄存器表:13 运转方向 "1 顺时针 0 逆时针";
//      第 7 页指令示例:"13 设置泵的运转方向 1 逆时针 0 顺时针"。
//      这里按寄存器表(1 = 顺时针),用 DirectionOneIsClockwise 一处开关;
//      屏幕上把数字和文字一起显示,真机对一眼就知道该不该翻。
//
//  ── 流速只能在传输模式下写 ────────────────────────────────────────
//      手册:"分配模式不能设置流速"。定量 / 定时 / 定时定量三种都属分配模式,
//      驱动在写流速前先看当前模式,不是传输模式就拒绝并说明,不发下去让泵默默吞掉。
// ============================================================================

using DevicePlugins.Devices;
using MaxChemical.Core;
using MaxChemical.Logging;
using System.Collections.Concurrent;
using System.Collections.ObjectModel;
using System.ComponentModel.Composition;
using System.Diagnostics;

namespace PeristalticPumpLC_ModbusRTU
{
    /// <summary>保持寄存器地址表。float 占两个地址,高字在前。</summary>
    internal static class Regs
    {
        public const ushort RunStop = 0;          // 1 启动,0 停止
        public const ushort FillVolume = 1;       // float ml,掉电存储
        public const ushort FillTime = 5;         // float s,掉电存储
        public const ushort Flow = 8;             // float ml/min,掉电不存,仅传输模式可写
        public const ushort Head = 10;            // 写 0x8000+编号;读 编号+1(见文件抬头)
        public const ushort Tube = 11;            // 同上
        public const ushort Mode = 12;            // 写 0x8000+模式;读 0~3
        public const ushort Direction = 13;       // 见文件抬头
        public const ushort FullSpeed = 14;       // 1 全速,0 取消
        public const ushort BackSpeed = 15;       // 回吸速度 10~300 rpm,掉电存储
        public const ushort BackAngle = 16;       // 回吸角度 0~3600°,掉电存储
        public const ushort ExtInput1 = 18;       // 只读:高字节 使能,低字节 启停类型
        public const ushort ExtInput2 = 19;       // 只读:高字节 方向类型,低字节 速度类型
        public const ushort CalVolume = 20;       // float 校准液量 ml,掉电不存
        public const ushort CalActual = 22;       // float 实测液量 ml,写入即触发校准
        public const ushort KValue = 252;         // float 当前流速系数 K,ml/(min·rpm)
        public const ushort Rs485 = 254;          // 写 3 使能 / 0 禁能;读 3 使能 / 1 禁能

        /// <summary>第一块:0~23 一次读全(手册示例一次读了 25 个)。</summary>
        public const ushort BlockAStart = 0;
        public const ushort BlockACount = 24;

        /// <summary>第二块:252~254。</summary>
        public const ushort BlockBStart = 252;
        public const ushort BlockBCount = 3;

        public const ushort WriteFlag = 0x8000;
        public const ushort Rs485On = 3;
        public const ushort Rs485Off = 0;

        /// <summary>读泵头 / 泵管时的偏移,手册明文"返回值为编号加 1"。见文件抬头。</summary>
        public const int HeadReadOffset = 1;

        /// <summary>方向寄存器 1 是否表示顺时针。按寄存器表为 true;示例段写反了。见文件抬头。</summary>
        public const bool DirectionOneIsClockwise = true;

        public static readonly string[] HeadNames =
        {
            "YZ1515x", "YZ15M", "313D", "TX315", "YZ2515x", "YZ25M", "BZ25", "KZ25",
            "DG(6)", "LP15", "BZ15", "YZ25L", "LP25", "YZ35", "KZ50", "DG(10)",
        };

        public static readonly string[] ModeNames = { "传输模式", "定量模式", "定时模式", "定时定量模式" };

        public static string HeadName(int code) => code >= 0 && code < HeadNames.Length ? HeadNames[code] : $"未知泵头({code})";
        public static string ModeName(int code) => code >= 0 && code < ModeNames.Length ? ModeNames[code] : $"未知模式({code})";

        public static string DirectionText(int v)
        {
            if (v != 0 && v != 1) return $"未知({v})";
            bool cw = (v == 1) == DirectionOneIsClockwise;
            return cw ? "顺时针" : "逆时针";
        }

        public static string ExtStartStopText(int v) => v switch
        {
            0 => "无外控启停", 1 => "上升沿", 2 => "下降沿", 3 => "电平", _ => $"未知({v})",
        };
        public static string ExtDirectionText(int v) => v switch
        {
            0 => "无外控方向", 1 => "高电平", 2 => "低电平", _ => $"未知({v})",
        };
        public static string ExtSpeedText(int v) => v switch
        {
            0 => "无外控模拟量", 1 => "0-5V", 2 => "0-10V", 3 => "4-20mA", 4 => "0-10kHz", _ => $"未知({v})",
        };
    }

    [Export(typeof(IDevice))]
    public partial class PeristalticPumpLC_ModbusRTU : Device, IDeviceScreen
    {
        /// <summary>源码版本戳。**改动本文件时手动更新**,连接时第一行日志打出来。</summary>
        public const string SourceStamp = "2026-09-11-a";

        private const string Tag = "[LC 蠕动泵]";

        private readonly ILogService _logger;

        private const int MaxRetries = 3;
        private const int RetryDelayMs = 100;
        private const int IoTimeoutMs = 2000;

        /// <summary>写 float 后回读的允许偏差(相对):泵内部可能按泵管系数换算过再存。</summary>
        private const double FloatTolerance = 0.01;

        /// <summary>最近一次读到的运转模式,写流速前用它判断是否在传输模式。-1 = 没读过。</summary>
        private int _lastMode = -1;

        // 模拟模式下的状态
        private bool _simRunning, _simFull;
        private int _simMode, _simDirection = 1, _simHead = 12, _simTube = 0;
        private double _simFlow = 6.0, _simFillVolume = 3.0, _simFillTime = 20.0, _simBackSpeed = 60, _simBackAngle = 90;
        private double _simCal = 7.0, _simActual = 7.0, _simK = 1.2;
        private bool _simRs485 = true;

        public string ScreenKey => "PeristalticPumpLCScreen";

        public PeristalticPumpLC_ModbusRTU()
        {
            _logger = LogManager.GetLogger<PeristalticPumpLC_ModbusRTU>();

            DeviceId = "LCP0001";
            Name = "LC 蠕动泵";
            Manufacturer = "创锐 LC/FC 系列蠕动泵(触摸屏款,Modbus RTU / RS485)";
            ImageLocation = "pack://siteoforigin:,,,/Resources/DeviceIcon/PeristalticPumpLC.jpg";
            Category = DeviceCategories.Pumps;
            ComId = "LCP0001";
            ConnectionManager = DeviceConnectionManagerFactory.GetInstance();

            AllowedRegions = new List<RegionType>
            {
                RegionType.Feed,
                RegionType.PreHeat,
                RegionType.Reaction,
                RegionType.Quench,
                RegionType.PostProcess
            };

            Parameters.Variables.Add(new StringParameter("DeviceId", "LCP0001", "设备实例编号")
            {
                Options = new ObservableCollection<string> { "LCP0001", "LCP0002", "LCP0003", "LCP0004" }
            });

            Parameters.Variables.Add(new StringParameter("串口号", SerialPortOptions.DefaultPort(), "RS485 转换器对应的串口")
            {
                Options = SerialPortOptions.CreateOptions()
            });

            Parameters.Variables.Add(new StringParameter("波特率", "9600", "出厂 9600")
            {
                Options = new ObservableCollection<string> { "2400", "4800", "9600", "19200", "38400", "57600", "115200" }
            });

            Parameters.Variables.Add(new StringParameter("校验位", "None", "手册规定无校验")
            {
                Options = new ObservableCollection<string> { "None", "Odd", "Even", "Mark", "Space" }
            });

            Parameters.Variables.Add(new StringParameter("数据位", "8")
            {
                Options = new ObservableCollection<string> { "5", "6", "7", "8" }
            });

            Parameters.Variables.Add(new StringParameter("停止位", "One")
            {
                Options = new ObservableCollection<string> { "None", "One", "Two", "OnePointFive" }
            });

            Parameters.Variables.Add(new StringParameter("通信方式", "Direct", "通信方式")
            {
                Options = new ObservableCollection<string> { "Direct", "ModbusTcp", "ZLanGateway", "RemoteServer" }
            });

            Parameters.Variables.Add(new NumberParameter("Modbus站号", 1, 254, 1, "泵的 485 地址,出厂 1,可在泵菜单查看"));
            Parameters.Variables.Add(new StringParameter("DTU序列号", "HTQK3GBNNWWK", "DTU 登录包(序列号)，需与云服务器侧该设备的 DTU 一致"));
            InitializeCommands();
            // 只差「做哪一个」的几条指令并成一条（Device.MergeCommands）：原来的还在、还能执行，老流程不受影响
            MergeCommands("启停", "启动或者停止泵", "动作", ("启动", "启动"), ("停止", "停止"));
            MergeCommands("485控制", "启用或者禁用 485 控制", "动作", ("启用", "启用485控制"), ("禁用", "禁用485控制"));
        }

        public override bool SupportsZLanGateway => true;

        // ── 可监控参数 ──

        public override IReadOnlyList<CollectableParameter> CollectableParameters => new[]
        {
            new CollectableParameter("FLOW",        "流速",     "mL/min", "获取所有数据", "FLOW", isKey: true),
            new CollectableParameter("FILL_VOLUME", "灌装量",   "mL",     "获取所有数据", "FILL_VOLUME"),
            new CollectableParameter("FILL_TIME",   "灌装时间", "s",      "获取所有数据", "FILL_TIME"),
            new CollectableParameter("K_VALUE",     "流速系数", "",       "获取所有数据", "K_VALUE"),
        };

        public override int AutoCollectIntervalMs => 1000;

        // ── 连接 ──

        protected override async Task<bool> OnConnectAsync() => await ProbeAsync("直连");

        protected override Task<bool> OnConnectViaGatewayAsync() => ProbeAsync("ZLAN 网关");

        /// <summary>连接:读 485 状态确认泵在线,然后把 485 使能写上(掉电不存,每次连接都得写)。</summary>
        private async Task<bool> ProbeAsync(string via)
        {
            try
            {
                _logger.LogInformation(
                    $"{Tag} {SourceStamp} 经{via}连接,站号 {GetSlaveAddress()}," +
                    $"串口 {Parameters.GetValue<string>("串口号")} @ {Parameters.GetValue<string>("波特率")}/8/N/1");

                var token = CancellationToken.None;
                ushort[] r = await ReadHoldingAsync(Regs.Rs485, 1, token);
                if (r.Length < 1)
                {
                    ErrorLog("连接失败:读 485 状态没有得到有效应答");
                    return false;
                }

                bool enabled = await EnsureRs485Async(token);
                InfoLog($"连接成功:485 状态原为 {(r[0] == Regs.Rs485On ? "使能" : "禁能")},现在 {(enabled ? "已使能" : "使能失败,写命令会被泵忽略")}");
                return true;
            }
            catch (TimeoutException)
            {
                ErrorLog("连接超时:串口通了但泵没应答 —— 多半是站号不对、波特率不对,或 485 的 A/B 反接");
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
                var r = await ReadHoldingAsync(Regs.RunStop, 1, CancellationToken.None);
                return r.Length == 1;
            }
            catch { return false; }
        }

        /// <summary>485 使能兜底:读 254,不是 3 就写 3 再回读。返回最终是否使能。</summary>
        private async Task<bool> EnsureRs485Async(CancellationToken token)
        {
            var r = await ReadHoldingAsync(Regs.Rs485, 1, token);
            if (r.Length == 1 && r[0] == Regs.Rs485On) return true;

            if (!await WriteSingleAsync(Regs.Rs485, Regs.Rs485On, token)) return false;

            r = await ReadHoldingAsync(Regs.Rs485, 1, token);
            bool ok = r.Length == 1 && r[0] == Regs.Rs485On;
            if (!ok) _logger.LogWarning($"{Tag} 写 485 使能后回读为 {(r.Length == 1 ? r[0].ToString() : "无")},不是 3");
            else _logger.LogInformation($"{Tag} 已写入 485 使能");
            return ok;
        }

        // ── 日志包装 ──

        private Func<DeviceParameters, Task<DeviceParameters>> AsyncWrapAction(
            string commandName, Func<DeviceParameters?, Task<DeviceParameters>> inner)
            => WrapCommandAsync(_logger, $"{Tag}[命令", commandName, inner, logStart: false);

    }
}
