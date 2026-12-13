// ============================================================================
//  PeristalticPumpSN100CQ_ModbusRTU.cs
//  创锐 SN100CQ 蠕动泵驱动 —— Modbus RTU / RS485。
//  依据《SN100CQ 蠕动泵通讯规约》20230707-v1.0。
//
//  ── 通信参数 ──────────────────────────────────────────────────────
//      出厂 9600 / N / 8 / 1,从站地址 1(可在泵菜单里看)。大端。
//
//  ── 这台泵用了 Modbus 的三张表,别的驱动只用保持寄存器 ─────────────
//      线圈(0x01 读 / 0x05 写):   0 启停、1 全速。写 FF00 启动、0000 停止。
//      输入寄存器(0x04 只读):    0~1 实际转速 float。
//      保持寄存器(0x03/06/10):   1 方向、2~3 手控最大转速、4~5 模拟上限、
//                                 6~7 模拟下限、8~9 设定转速、10 本机地址、11 波特率。
//      所以通信层比培养箱那份多了 0x01 / 0x04 / 0x05 三个功能码。
//
//  ── 写指令只在「485 控制方式」下有效 ───────────────────────────────
//      手册注 4:"一切写指令都是在 485 控制方式使能情况下才有效,可随时读取"。
//      485 控制方式由泵背后的拨码开关决定(Bit1~3 全 OFF),协议里**没有**
//      寄存器能打开它。泵不在这个方式时,写命令照样回显成功、值却纹丝不动。
//      所以本驱动每次写完都回读比对,对不上就明说"泵大概不在 485 控制方式",
//      别让人对着"下发成功"的日志找半天。
//
//  ── float ─────────────────────────────────────────────────────────
//      两个寄存器一个 float,高字在前(手册示例 120rpm = 42 F0 00 00)。
// ============================================================================

using DevicePlugins.Devices;
using MaxChemical.Core;
using MaxChemical.Logging;
using System.Collections.Concurrent;
using System.Collections.ObjectModel;
using System.ComponentModel.Composition;
using System.Diagnostics;

namespace PeristalticPumpSN100CQ_ModbusRTU
{
    /// <summary>地址表。三张表各自从 0 起编号,注意别混用。</summary>
    internal static class Regs
    {
        // ── 线圈(0x01 / 0x05)────────────────────────────
        public const ushort CoilRun = 0;          // FF00 启动,0000 停止
        public const ushort CoilFullSpeed = 1;    // FF00 全速,0000 取消全速

        // ── 输入寄存器(0x04)─────────────────────────────
        public const ushort InSpeedPv = 0;        // float:0 停止;0.1~最大转速 运行

        // ── 保持寄存器(0x03 / 0x06 / 0x10)────────────────
        public const ushort Direction = 1;        // 0 逆时针,1 顺时针
        public const ushort MaxSpeed = 2;         // float 2~150 rpm,手控最大转速
        public const ushort AnalogHi = 4;         // float 2~手控最大转速
        public const ushort AnalogLo = 6;         // float 0.1~模拟上限
        public const ushort SpeedSet = 8;         // float 0.1~手控最大转速
        public const ushort Address = 10;         // 1~255,掉电保存
        public const ushort Baud = 11;            // 0~4,掉电保存

        /// <summary>保持寄存器一次读全:1~11 共 11 个。</summary>
        public const ushort HoldStart = 1;
        public const ushort HoldCount = 11;

        public static readonly string[] BaudNames = { "2400", "4800", "9600", "19200", "38400" };
        public static string BaudText(int code) => code >= 0 && code < BaudNames.Length ? BaudNames[code] : $"未知({code})";
        public static string DirectionText(int v) => v == 1 ? "顺时针" : v == 0 ? "逆时针" : $"未知({v})";
    }

    [Export(typeof(IDevice))]
    public partial class PeristalticPumpSN100CQ_ModbusRTU : Device, IDeviceScreen
    {
        /// <summary>源码版本戳。**改动本文件时手动更新**,连接时第一行日志打出来。</summary>
        public const string SourceStamp = "2026-09-11-a";

        private const string Tag = "[SN100CQ 蠕动泵]";

        private readonly ILogService _logger;

        private const int MaxRetries = 3;
        private const int RetryDelayMs = 100;
        private const int IoTimeoutMs = 2000;

        /// <summary>写完回读时允许的转速偏差。float 传输不会有误差,留 0.05 只是防止泵内部四舍五入。</summary>
        private const double SpeedTolerance = 0.05;

        /// <summary>手册硬上限:手控最大转速 2~150 rpm。</summary>
        private const double AbsMaxSpeed = 150.0;

        /// <summary>最近一次读到的手控最大转速,用来约束设定转速。没读到时按手册上限 150。</summary>
        private double _lastMaxSpeed = AbsMaxSpeed;

        // 模拟模式下的状态,让屏幕在没泵时也能演示
        private bool _simRunning;
        private bool _simFull;
        private int _simDirection = 1;
        private double _simSpeedSet = 60;
        private double _simMaxSpeed = 150;
        private double _simAnalogHi = 150;
        private double _simAnalogLo = 0;

        public string ScreenKey => "PeristalticPumpSN100CQScreen";

        public PeristalticPumpSN100CQ_ModbusRTU()
        {
            _logger = LogManager.GetLogger<PeristalticPumpSN100CQ_ModbusRTU>();

            DeviceId = "SNP0001";
            Name = "SN100CQ 蠕动泵";
            Manufacturer = "创锐 SN100CQ 蠕动泵(Modbus RTU / RS485)";
            ImageLocation = "pack://siteoforigin:,,,/Resources/DeviceIcon/PeristalticPumpSN100CQ.png";
            Category = DeviceCategories.Pumps;
            ComId = "SNP0001";
            ConnectionManager = DeviceConnectionManagerFactory.GetInstance();

            AllowedRegions = new List<RegionType>
            {
                RegionType.Feed,
                RegionType.PreHeat,
                RegionType.Reaction,
                RegionType.Quench,
                RegionType.PostProcess
            };

            Parameters.Variables.Add(new StringParameter("DeviceId", "SNP0001", "设备实例编号")
            {
                Options = new ObservableCollection<string> { "SNP0001", "SNP0002", "SNP0003", "SNP0004" }
            });

            Parameters.Variables.Add(new StringParameter("串口号", SerialPortOptions.DefaultPort(), "RS485 转换器对应的串口")
            {
                Options = SerialPortOptions.CreateOptions()
            });

            // 出厂 9600 8N1。泵上可以改波特率(寄存器 11),所以留下拉。
            Parameters.Variables.Add(new StringParameter("波特率", "9600", "出厂 9600;若用「设置波特率」改过,这里要跟着改")
            {
                Options = new ObservableCollection<string> { "2400", "4800", "9600", "19200", "38400" }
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
            Parameters.Variables.Add(new StringParameter("DTU序列号", "HTLHYRF2GFU9", "DTU 登录包(序列号)，需与云服务器侧该设备的 DTU 一致"));
            InitializeCommands();
            // 只差「做哪一个」的几条指令并成一条（Device.MergeCommands）：原来的还在、还能执行，老流程不受影响
            MergeCommands("启停", "启动或者停止泵", "动作", ("启动", "启动"), ("停止", "停止"));
        }

        public override bool SupportsZLanGateway => true;

        // ── 可监控参数 ──

        public override IReadOnlyList<CollectableParameter> CollectableParameters => new[]
        {
            new CollectableParameter("SPEED_PV",  "实际转速", "rpm", "获取所有数据", "SPEED_PV", isKey: true),
            new CollectableParameter("SPEED_SET", "设定转速", "rpm", "获取所有数据", "SPEED_SET"),
            new CollectableParameter("DIRECTION", "方向",     "",    "获取所有数据", "DIRECTION"),
        };

        public override int AutoCollectIntervalMs => 1000;

        // ── 连接 ──

        /// <summary>
        /// 连接探测:读保持寄存器 10「本机地址」,它应当等于我们用的站号。
        /// 这是这张表里唯一能拿来对身份的东西 —— 读别的寄存器读到什么都算通,
        /// 串口选错时会"连接成功"然后一路读垃圾。
        /// </summary>
        protected override async Task<bool> OnConnectAsync() => await ProbeAsync("直连");

        protected override Task<bool> OnConnectViaGatewayAsync() => ProbeAsync("ZLAN 网关");

        private async Task<bool> ProbeAsync(string via)
        {
            try
            {
                _logger.LogInformation(
                    $"{Tag} {SourceStamp} 经{via}连接,站号 {GetSlaveAddress()}," +
                    $"串口 {Parameters.GetValue<string>("串口号")} @ {Parameters.GetValue<string>("波特率")}/8/N/1");

                ushort[] r = await ReadHoldingAsync(Regs.Address, 2, CancellationToken.None);
                if (r.Length < 2)
                {
                    ErrorLog("连接失败:读本机地址/波特率没有得到有效应答");
                    return false;
                }

                if (r[0] != GetSlaveAddress())
                    _logger.LogWarning($"{Tag} 泵回报的本机地址是 {r[0]},与站号 {GetSlaveAddress()} 不一致,请确认没连到别的泵");

                InfoLog($"连接成功:本机地址 {r[0]},波特率 {Regs.BaudText(r[1])}。" +
                        "注意:写指令只在泵处于 485 控制方式(拨码 Bit1~3 全 OFF)时生效");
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
                var r = await ReadInputAsync(Regs.InSpeedPv, 2, CancellationToken.None);
                return r.Length == 2;
            }
            catch { return false; }
        }

        // ── 日志包装 ──

        private Func<DeviceParameters, Task<DeviceParameters>> AsyncWrapAction(
            string commandName, Func<DeviceParameters?, Task<DeviceParameters>> inner)
            => WrapCommandAsync(_logger, $"{Tag}[命令", commandName, inner, logStart: false);

    }
}
