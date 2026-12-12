// ============================================================================
//  ShakingIncubator_ModbusRTU.cs
//  恒温振荡培养箱(摇床)驱动 —— Modbus RTU / RS485。
//  依据《0x140B 恒温振荡培养箱 485 通讯协议 PHRYH_ST70_206Ti 20240103》。
//
//  ── 通信参数(手册"说明"列写死) ────────────────────────────────────
//      9600 / N / 8 / 1,Modbus RTU + CRC,**每次读取最多 32 个地址变量**。
//      手册没有给从站地址,做成可配参数,默认 1。
//
//  ── 寄存器全景 ────────────────────────────────────────────────────
//      0x0000~0x0019  读:身份、报警位、量程、当前测量/设定值、运行状态和功能
//      0x001A~0x0032  可读可写:预约、程式编辑窗口、系统时钟、运行/照明/灭菌
//      读全量使用 0x0000+32 与 0x0020+19,每次均不超过 32 个地址。
//
//  ── 这台仪器最容易踩的坑:改温度不是"写一个温度寄存器" ─────────────
//      0x0008「当前温度设定值」在手册里只有"读数据0x03",是**只读**的。
//      真正改设定值要走 0x0020~0x0028 这个"程式编辑窗口":
//          先写 要修改的模式/段数/时/分/温度/转速,
//          最后写 0x0020 = 2(写标志),随后等待并重新装载目标段校验。
//      读某一段的设定值同理:先写 模式/段数,再写 0x0020 = 1(读标志),
//      然后回读 0x0023~0x0028。
//      协议表只给出了标志值,未明确触发时序;此处不把原实现的顺序当成厂家保证。
//      写应答仅证明 Modbus 事务应答正常,必须通过回读确认参数是否被采用。
//      后来维护的人如果把"设置温度"改成直接写 0x0008,仪器不会报错,
//      但设定值一点都不会变,而且很难看出来。
//
//  ── 小数点 ────────────────────────────────────────────────────────
//      手册"小数点位"列:温度 1 位(寄存器值 = 实际值 ×10),转速 0 位。
//      所有温度进出都要 ×10 / ÷10,别只改一头。
// ============================================================================

using DevicePlugins.Devices;
using MaxChemical.Core;
using MaxChemical.Logging;
using System.Collections.Concurrent;
using System.Collections.ObjectModel;
using System.ComponentModel.Composition;
using System.Diagnostics;

namespace ShakingIncubator_ModbusRTU
{
    [Export(typeof(IDevice))]
    public partial class ShakingIncubator_ModbusRTU : Device, IDeviceScreen
    {
        /// <summary>
        /// 源码版本戳。**改动本文件时手动更新**。
        /// 现场日志第一行会打出来 —— 改完代码日志却没变,先看这里对不对,
        /// 免得对着旧程序集查半天(蓝牙那个驱动吃过这个亏)。
        /// </summary>
        public const string SourceStamp = "2024-01-03-write-verify-a";

        private readonly ILogService _logger;

        private const int MaxRetries = 3;
        private const int RetryDelayMs = 100;
        private const int IoTimeoutMs = 3000;

        // 一帧 IO 的锁不能保护整个编辑窗口:选段、写参数、提交、装载和回读必须串行。
        private static readonly ConcurrentDictionary<string, SemaphoreSlim> _editWindowLocks = new();

        public string ScreenKey => "ShakingIncubatorScreen";

        public ShakingIncubator_ModbusRTU()
        {
            _logger = LogManager.GetLogger<ShakingIncubator_ModbusRTU>();

            DeviceId = "SKI0001";
            Name = "组合式培养箱";
            Manufacturer = "恒温振荡培养箱  MB-820 PHRYH_ST70_206Ti(Modbus RTU / RS485)";
            ImageLocation = "pack://siteoforigin:,,,/Resources/DeviceIcon/ShakingIncubator.png";
            Category = DeviceCategories.Reactors;
            ComId = "SKI0001";
            // 此驱动使用 Device.CreateTransportAsync 的字节传输层。
            // 不在构造函数中调用连接管理器工厂：Direct 模式没有全局 manager，RemoteServer 也不需要它。

            AllowedRegions = new List<RegionType>
            {
                RegionType.Feed,
                RegionType.PreHeat,
                RegionType.Reaction,
                RegionType.Quench,
                RegionType.PostProcess
            };

            Parameters.Variables.Add(new StringParameter("DeviceId", "SKI0001", "设备实例编号")
            {
                Options = new ObservableCollection<string> { "SKI0001", "SKI0002", "SKI0003", "SKI0004" }
            });

            Parameters.Variables.Add(new StringParameter("串口号", SerialPortOptions.DefaultPort(), "RS485 转换器对应的串口")
            {
                Options = SerialPortOptions.CreateOptions()
            });

            // 手册"说明"列写死 9600,N,8,1。仍然做成下拉是因为现场常见"仪器被人
            // 改过通信参数"这种事,锁死了反而没法救;默认值按手册给。
            Parameters.Variables.Add(new StringParameter("波特率", "9600", "手册规定 9600")
            {
                Options = new ObservableCollection<string> { "4800", "9600", "19200", "38400", "57600", "115200" }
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

            // RemoteServer 模式下由云端 DTU 网关按登录包中的序列号路由原始 Modbus RTU 字节。
            Parameters.Variables.Add(new StringParameter("DTU序列号", "HTVA8YXK7XKN", "RemoteServer 模式必填：DTU 登录包中的设备序列号"));

            // 手册没写从站地址。现场大多是出厂默认 1,做成可配.
            Parameters.Variables.Add(new NumberParameter("Modbus站号", 1, 254, 1, "Modbus 从机站号 (1~254),手册未规定,现场按仪器设置填"));

            Parameters.Variables.Add(new NumberParameter("编辑等待毫秒", 120, 5000, 300,
                "编辑窗口读写标志后的等待时间;协议未规定,默认 300ms,设备响应慢时可增大", false, "ms"));

            InitializeCommands();
            // 只差「做哪一个」的几条指令并成一条（Device.MergeCommands）：原来的还在、还能执行，老流程不受影响
            MergeCommands("启停", "启动或者停止培养箱", "动作", ("启动", "启动"), ("停止", "停止"));
        }

        public override bool SupportsZLanGateway => true;

        // ── 可监控参数 ──

        public override IReadOnlyList<CollectableParameter> CollectableParameters => new[]
        {
            new CollectableParameter("TEMP_PV",  "腔内温度", "℃",  "获取所有数据", "TEMP_PV", isKey: true),
            new CollectableParameter("TEMP_SET", "温度设定", "℃",  "获取所有数据", "TEMP_SET"),
            new CollectableParameter("SPEED_PV", "转速",     "RPM", "获取所有数据", "SPEED_PV"),
            new CollectableParameter("SPEED_SET","转速设定", "RPM", "获取所有数据", "SPEED_SET"),
        };

        public override int AutoCollectIntervalMs => 1000;

        // ── 连接 ──

        /// <summary>
        /// 直连模式的连接探测:读 0x0000 产品类型编号。
        ///
        /// 这台仪器难得地给了一个身份寄存器,能把"串口通了"和"对面确实是这台仪器"
        /// 分开 —— 别的 Modbus 驱动只能读一个普通寄存器,读到什么都算连上,
        /// 结果串口号选错时会"连接成功"然后一路读出垃圾。
        ///
        /// 编号对不上只告警不拦:同系列不同型号编号可能不同,为一个型号码
        /// 把人挡在门外,比让人看见一条告警更糟。
        /// </summary>
        protected override async Task<bool> OnConnectAsync() => await ProbeAsync("直连");

        protected override Task<bool> OnConnectViaGatewayAsync() => ProbeAsync("ZLAN 网关");

        private async Task<bool> ProbeAsync(string via)
        {
            try
            {
                _logger.LogInformation(
                    $"[恒温振荡培养箱 {SourceStamp}] 经{via}连接,站号 {GetSlaveAddress()}," +
                    $"串口 {Parameters.GetValue<string>("串口号")} @ {Parameters.GetValue<string>("波特率")}/8/N/1");

                ushort[] regs = await ReadRegistersAsync(Regs.ProductType, 2, CancellationToken.None);
                if (regs.Length < 2) { ErrorLog("连接失败:读产品类型编号没有得到有效应答"); return false; }

                if (regs[0] != Regs.ExpectedProductType)
                    _logger.LogWarning(
                        $"[恒温振荡培养箱] 产品类型编号是 0x{regs[0]:X4},手册标称 0x{Regs.ExpectedProductType:X4}。" +
                        "仍按本协议继续,但如果读数明显不对,先确认站号/串口有没有选到别的仪器。");

                InfoLog($"连接成功:产品类型编号 0x{regs[0]:X4},产品序列号 {regs[1]}");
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
            => WrapCommandAsync(_logger, "[恒温振荡培养箱命令", commandName, inner, logStart: false, requireSuccess: true);

    }
}
