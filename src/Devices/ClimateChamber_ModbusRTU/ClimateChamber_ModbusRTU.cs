// ============================================================================
//  ClimateChamber_ModbusRTU.cs
//  人工气候箱驱动 —— Modbus RTU / RS485。
//  依据用户提供的《modbus 协议》文档(4 页,寄存器表)。
//
//  ── 关于设备名 ────────────────────────────────────────────────────
//      协议文档从头到尾没写这是什么设备,只给了寄存器表。从表里的
//      温度 PID / 湿度 PID / CO2 PID 自整定、太阳光输出、LED light1~3 + UV、
//      定时启停、60 段程序 这一组东西看,是一台人工气候箱(光照培养箱)。
//      名字只影响界面显示,不影响通信;如果实际是别的设备,改 Name 一处即可。
//
//  ── 通信参数(文档"项目/内容"表) ──────────────────────────────────
//      Modbus-RTU / RS485 / 设备地址 3(文档注"用户历史约定")
//      9600 / 8 数据位 / **Even 偶校验** / 1 停止位
//      只支持 03H(读保持寄存器)与 06H(写单个保持寄存器)
//      —— 注意没有 0x10,所以写多个寄存器只能一条条 06 发。
//      全部寄存器都是保持寄存器,uint16;int16 负数按补码;大端。
//      访问不存在的地址返回异常码 02。
//
//  ── 文档里两处说不死的地方,做成了参数,不要写死 ──────────────────
//  1) 程序段地址的进制。文档写"定值模式:设定温度2000,设定时间2009,
//     设定转速2010;程序段1:2020/2029/2030;以下依次类推最多60段"。
//     全文其它地址都带 0x 前缀,唯独这几个不带 —— 按字面是十进制,
//     但 步长 20 / 偏移 9、10 这一组数字换成十六进制也一样自洽。
//     猜错的话整张程序段表就全错了,所以把"基址"和"步长"做成设备参数
//     (默认 2000 / 20,即十进制那一种读法),现场对不上时改参数即可,
//     不用重新出驱动。
//
//  2) 测量值那一块的功能码。文档最后写"只读区 input:测量温度 0x10,
//     设定温度 0x11,测量转速 0x16,设定转速 0x17"。"input"像是在说
//     输入寄存器(功能码 04),但前面"功能码支持"一栏只列了 03 和 06。
//     默认按 03 读(以明确列出的那一栏为准),另给一个参数可切到 04。
//
//  3) 温度和转速的小数位。文档没有给任何标度说明。这类控制器温度通常是
//     ×10 传输,转速是整数,所以默认 1 位 / 0 位,同样做成参数 ——
//     现场看一眼仪器面板上的数就知道对不对,改参数比改代码快。
//
//  ── 读的时候为什么要分块 ──────────────────────────────────────────
//      0x1000~0x1015 这一段里,文档只列了 0x1000~0x1005、0x1007、
//      0x100B~0x100D、0x1014、0x1015,中间几个是空的。空的地址到底存不存在
//      文档没说,而访问不存在的地址会被整条拒掉(异常码 02)。
//      所以第一次读时先赌一把整段读,被拒了就退回按"文档列出来的连续小段"
//      逐段读,并把这个结论记下来,之后不再试。一次探测,长期受益。
// ============================================================================

using DevicePlugins.Devices;
using MaxChemical.Core;
using MaxChemical.Logging;
using System.Collections.Concurrent;
using System.Collections.ObjectModel;
using System.ComponentModel.Composition;
using System.Diagnostics;

namespace ClimateChamber_ModbusRTU
{
    /// <summary>寄存器地址表。全部为保持寄存器,读 03,写 06。</summary>
    internal static class Regs
    {
        // ── 只读测量区(文档末尾的"只读区 input") ──────────
        public const ushort TempPv = 0x0010;   // 测量温度
        public const ushort TempSet = 0x0011;   // 设定温度
        public const ushort SpeedPv = 0x0016;   // 测量转速
        public const ushort SpeedSet = 0x0017;   // 设定转速

        // ── 控制与状态区 ────────────────────────────────
        public const ushort RunState = 0x1000;   // 设备启停(需 lic_ok=1)
        public const ushort BuzzerClear = 0x1001;   // 蜂鸣器清除
        public const ushort MotorRun = 0x1002;   // 电机运行(需 lic_ok=1)
        public const ushort TempAutoTune = 0x1003;   // 温度 PID 自整定
        public const ushort HumiAutoTune = 0x1004;   // 湿度 PID 自整定
        public const ushort Sunlight = 0x1005;   // 太阳光输出
        public const ushort Strip = 0x1007;   // 剥离输出
        public const ushort Co2AutoTune = 0x100B;   // CO2 PID 自整定
        public const ushort TimerStartEn = 0x100C;   // 定时启动使能
        public const ushort TimerStopEn = 0x100D;   // 定时停止使能
        public const ushort RemainDebugSw = 0x1014;   // 标记剩余时间调试开关(写 0x5555 切换)
        public const ushort IoDebugEnable = 0x1015;   // IO 调试总使能(写 0x3333 切换)

        // ── 调试输出(写 0x0F 电平翻转) ─────────────────
        public const ushort DebugHeat = 0x1080;
        public const ushort DebugCool = 0x1081;
        public const ushort DebugHumi = 0x1082;
        public const ushort DebugOut1 = 0x1083;   // out1~out10 连续到 0x108C

        // ── LED 调试输出(写值直接赋值) ─────────────────
        public const ushort LedLight1 = 0x10A0;   // 写它会同时清 light2、light3
        public const ushort LedLight2 = 0x10A1;
        public const ushort LedLight3 = 0x10A2;
        public const ushort LedUv = 0x10A4;

        // ── 时间区(年/月/日/星期/时/分/秒,各占一个寄存器) ─
        public const ushort ClockYear = 0x1028;   // 0x1028~0x102E
        public const ushort TimerStartTime = 0x1030;   // 0x1030~0x1036,写后置位保存请求
        public const ushort TimerStopTime = 0x1038;   // 0x1038~0x103E,写后置位保存请求
        public const int TimeFieldCount = 7;

        // ── 状态区一次读全的范围(先赌这一段) ───────────
        public const ushort StatusWideStart = 0x1000;
        public const ushort StatusWideCount = 22;      // 0x1000~0x1015

        // ── 退化方案:文档明确列出的连续小段 ─────────────
        public static readonly (ushort Start, ushort Count)[] StatusChunks =
        {
            (0x1000, 6),   // 0x1000~0x1005
            (0x1007, 1),   // 剥离
            (0x100B, 3),   // 0x100B~0x100D
            (0x1014, 2),   // 0x1014~0x1015
        };

        public const ushort MeasureWideStart = 0x0010;
        public const ushort MeasureWideCount = 8;       // 0x0010~0x0017

        public static readonly (ushort Start, ushort Count)[] MeasureChunks =
        {
            (0x0010, 2),   // 测量温度、设定温度
            (0x0016, 2),   // 测量转速、设定转速
        };
    }

    /// <summary>
    /// 0x1000 / 0x1002 这类启停寄存器的写入值。
    /// 文档给了三组等价编码(0x0000/0x03/0x0303 都是停止),这里取最短的一组。
    /// </summary>
    internal static class RunCmd
    {
        public const ushort Stop = 0x0000;
        public const ushort Start = 0x0001;
        public const ushort Toggle = 0x0002;
    }

    [Export(typeof(IDevice))]
    public partial class ClimateChamber_ModbusRTU : Device, IDeviceScreen
    {
        /// <summary>源码版本戳。**改动本文件时手动更新**,现场日志第一行会打出来。</summary>
        public const string SourceStamp = "2026-09-01-a";

        private readonly ILogService _logger;

        private const int MaxRetries = 3;
        private const int RetryDelayMs = 100;
        private const int IoTimeoutMs = 3000;

        /// <summary>写 0x1014 / 0x1015 这两个"切换开关"的固定口令,文档规定。</summary>
        private const ushort RemainDebugMagic = 0x5555;
        private const ushort IoDebugMagic = 0x3333;

        /// <summary>写调试输出(0x1080~0x108C)的翻转口令,文档规定。</summary>
        private const ushort DebugToggleMagic = 0x000F;

        /// <summary>
        /// 一次探测的结论:这一块能不能整段读。null = 还没试过,true = 能,false = 得分段。
        /// 见文件抬头"读的时候为什么要分块"。
        ///
        /// 包成一个类而不是直接用 bool? 字段,是因为 ReadAdaptiveAsync 是 async 方法,
        /// C# 不允许 async 方法带 ref 参数,只能传引用类型进去让它就地改。
        /// </summary>
        private sealed class WideProbe { public bool? Ok; }

        private readonly WideProbe _statusProbe = new();
        private readonly WideProbe _measureProbe = new();

        public string ScreenKey => "ClimateChamberScreen";

        public ClimateChamber_ModbusRTU()
        {
            _logger = LogManager.GetLogger<ClimateChamber_ModbusRTU>();

            DeviceId = "CLC0001";
            Name = "全温振荡培养箱";
            Manufacturer = "全温振荡培养箱MB320(Modbus RTU / RS485)";
            ImageLocation = "pack://siteoforigin:,,,/Resources/DeviceIcon/ClimateChamber.png";
            Category = DeviceCategories.Reactors;
            ComId = "CLC0001";
            ConnectionManager = DeviceConnectionManagerFactory.GetInstance();

            AllowedRegions = new List<RegionType>
            {
                RegionType.Feed,
                RegionType.PreHeat,
                RegionType.Reaction,
                RegionType.Quench,
                RegionType.PostProcess
            };

            Parameters.Variables.Add(new StringParameter("DeviceId", "CLC0001", "设备实例编号")
            {
                Options = new ObservableCollection<string> { "CLC0001", "CLC0002", "CLC0003", "CLC0004" }
            });

            Parameters.Variables.Add(new StringParameter("串口号", SerialPortOptions.DefaultPort(), "RS485 转换器对应的串口")
            {
                Options = SerialPortOptions.CreateOptions()
            });

            Parameters.Variables.Add(new StringParameter("波特率", "9600", "文档规定 9600")
            {
                Options = new ObservableCollection<string> { "4800", "9600", "19200", "38400", "57600", "115200" }
            });

            // 默认 Even —— 这台跟仓库里其它 Modbus 设备不一样,别顺手改成 None。
            Parameters.Variables.Add(new StringParameter("校验位", "Even", "文档规定偶校验,与本仓库其它 Modbus 设备不同")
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

            // 文档写"设备地址 3(用户历史约定)",所以默认 3 而不是常见的 1。
            Parameters.Variables.Add(new NumberParameter("Modbus站号", 1, 254, 3, "Modbus 从机站号。文档给的是 3(用户历史约定)"));

            // ── 下面四个是"文档没说死"的项,见文件抬头 ──────────────
            Parameters.Variables.Add(new NumberParameter("程序段基址", 0, 65535, 2000,
                "定值模式的设定温度地址。文档写的是 2000 且没带 0x —— 按十进制理解就是 2000;" +
                "若现场发现是十六进制,填 8192(=0x2000)"));

            Parameters.Variables.Add(new NumberParameter("程序段步长", 1, 4096, 20,
                "相邻两个程序段之间的地址间隔。文档:程序段1 比定值模式高 20"));

            Parameters.Variables.Add(new NumberParameter("温度小数位", 0, 3, 1,
                "温度寄存器的小数位数。文档未给标度,默认 1 位(寄存器值 ÷10)。对不上就改这里"));

            Parameters.Variables.Add(new NumberParameter("转速小数位", 0, 3, 0,
                "转速寄存器的小数位数。文档未给标度,默认 0 位(寄存器值即实际值)"));

            Parameters.Variables.Add(new StringParameter("测量值功能码", "03",
                "读 0x0010/0x0011/0x0016/0x0017 用哪个功能码。文档「功能码支持」只列了 03," +
                "但末尾把这块叫「只读区 input」——「input」通常指功能码 04。默认 03,读不到再切 04")
            {
                Options = new ObservableCollection<string> { "03", "04" }
            });

            InitializeCommands();
            // 只差「做哪一个」的几条指令并成一条（Device.MergeCommands）：原来的还在、还能执行，老流程不受影响
            MergeCommands("启停设备", "启动或者停止设备", "动作", ("启动", "启动设备"), ("停止", "停止设备"));
            MergeCommands("电机启停", "启动或者停止电机", "动作", ("启动", "电机启动"), ("停止", "电机停止"));
        }

        public override bool SupportsZLanGateway => true;

        // ── 可监控参数 ──

        public override IReadOnlyList<CollectableParameter> CollectableParameters => new[]
        {
            new CollectableParameter("TEMP_PV",   "箱内温度", "℃",  "获取所有数据", "TEMP_PV", isKey: true),
            new CollectableParameter("TEMP_SET",  "温度设定", "℃",  "获取所有数据", "TEMP_SET"),
            new CollectableParameter("SPEED_PV",  "转速",     "RPM", "获取所有数据", "SPEED_PV"),
            new CollectableParameter("SPEED_SET", "转速设定", "RPM", "获取所有数据", "SPEED_SET"),
            new CollectableParameter("RUNNING",   "运行状态", "",    "获取所有数据", "RUNNING"),
        };

        public override int AutoCollectIntervalMs => 1500;

        // ── 连接 ──

        protected override Task<bool> OnConnectAsync() => ProbeAsync("直连");
        protected override Task<bool> OnConnectViaGatewayAsync() => ProbeAsync("ZLAN 网关");

        private async Task<bool> ProbeAsync(string via)
        {
            try
            {
                _logger.LogInformation(
                    $"[人工气候箱 {SourceStamp}] 经{via}连接,站号 {GetSlaveAddress()}," +
                    $"串口 {Parameters.GetValue<string>("串口号")} @ {Parameters.GetValue<string>("波特率")}/" +
                    $"{Parameters.GetValue<string>("数据位")}/{Parameters.GetValue<string>("校验位")}/" +
                    $"{Parameters.GetValue<string>("停止位")}");

                // 这台仪器没有身份寄存器,只能读一个一定存在的地址当连通性判据。
                // 0x1000 是文档里的第一条,设备启停状态,最稳。
                ushort[] r = await ReadHoldingAsync(Regs.RunState, 1, CancellationToken.None);
                if (r.Length < 1) { ErrorLog("连接失败:读 0x1000 没有得到有效应答"); return false; }

                InfoLog($"连接成功,设备启停状态 = {r[0]}({(r[0] != 0 ? "运行" : "停止")})");
                return true;
            }
            catch (TimeoutException)
            {
                ErrorLog("连接超时:串口通了但仪器没应答 —— 先确认站号(文档给的是 3)、" +
                         "偶校验有没有设对、485 的 A/B 有没有反接");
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
            try { return (await ReadHoldingAsync(Regs.RunState, 1, CancellationToken.None)).Length == 1; }
            catch { return false; }
        }

        // ── 日志包装 ──

        private Func<DeviceParameters, Task<DeviceParameters>> AsyncWrapAction(
            string commandName, Func<DeviceParameters?, Task<DeviceParameters>> inner)
            => WrapCommandAsync(_logger, "[人工气候箱命令", commandName, inner, logStart: false);

    }
}
