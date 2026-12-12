// Chiller_ModbusRTU 的一部分：寄存器地址和状态字。整个驱动的说明在 ChilLer_ModbusRtu.cs 里。
using DevicePlugins.Devices;
using MaxChemical.Core;
using MaxChemical.Logging;
using System.Collections.Concurrent;
using System.Collections.ObjectModel;
using System.ComponentModel.Composition;
using System.Diagnostics;

namespace Chiller_ModbusRTU
{
    /// <summary>
    /// 寄存器地址表。全部按《主机触模屏通讯协议2023》文档。
    /// 系统信息/版本信息用 0x03 读;用户命令用 0x06 写或 0x05 写线圈;
    /// 常规参数/厂家参数用 0x03 读、0x06 写单个、0x10 写多个。
    /// </summary>
    internal static class Regs
    {
        // ============================================================
        // 2.2.3 机组信息（系统信息，基地址 0x0000，只读）
        // ============================================================
        public const ushort RunState = 0x0000; // 机组运行状态
        public const ushort InputStatus = 0x0001; // 输入状态
        public const ushort AntiFreezeTemp = 0x0002; // 防冻温度
        public const ushort RelayStatus = 0x0003; // 继电器状态
        public const ushort FaultStatus1 = 0x0004; // 故障状态位 1
        public const ushort FaultStatus2 = 0x0005; // 故障状态位 2
        public const ushort FaultStatus3 = 0x0006; // 故障状态位 3
        public const ushort LiquidTemp = 0x0007; // 液体温度
        public const ushort Comp1Current = 0x0008; // 1#压缩机电流
        public const ushort Comp2Current = 0x0009; // 2#压缩机电流
        public const ushort ChilledPumpCurrent = 0x000A; // 冷冻泵电流
        public const ushort CoolingPumpCurrent = 0x000B; // 冷却泵电流
        public const ushort Comp1RunHours = 0x000C; // 1#压缩机累计运行时间(小时)
        public const ushort Comp1RunMinutes = 0x000D; // 1#压缩机累计运行时间(分钟)
        public const ushort Comp2RunHours = 0x000E; // 2#压缩机累计运行时间(小时)
        public const ushort Comp2RunMinutes = 0x000F; // 2#压缩机累计运行时间(分钟)
        public const ushort DisplayFault1 = 0x0010; // 显示故障信息 1
        public const ushort DisplayFault2 = 0x0011; // 显示故障信息 2
        public const ushort DisplayFault3 = 0x0012; // 显示故障信息 3
        public const ushort DisplayFault4 = 0x0013; // 显示故障信息 4
        public const ushort DisplayFault5 = 0x0014; // 显示故障信息 5
        public const ushort DisplayFault6 = 0x0015; // 显示故障信息 6
        public const ushort DisplayFault7 = 0x0016; // 显示故障信息 7
        public const ushort DisplayFault8 = 0x0017; // 显示故障信息 8
        public const ushort DisplayFault9 = 0x0018; // 显示故障信息 9
        public const ushort DisplayFault10 = 0x0019; // 显示故障信息 10
        public const ushort DisplayFault11 = 0x001A; // 显示故障信息 11
        public const ushort DisplayFault12 = 0x001B; // 显示故障信息 12
        public const ushort DisplayFault13 = 0x001C; // 显示故障信息 13
        public const ushort DisplayFault14 = 0x001D; // 显示故障信息 14
        public const ushort DisplayFault15 = 0x001E; // 显示故障信息 15

        // ============================================================
        // 2.2.2 版本信息（基地址 0x0100，只读，ASCII）
        // ============================================================
        public const ushort VersionBase = 0x0100;

        // ============================================================
        // 2.2.1 用户操作命令（基地址 0x0200，写）
        // ============================================================
        public const ushort UserCmdBase = 0x0200;

        // 0x06 功能码写入时的"数据值"
        public const ushort UserCmd_PowerOn = 0x0072; // 开机 114
        public const ushort UserCmd_PowerOff = 0x0070; // 关机 112
        public const ushort UserCmd_CompressorAllow = 0x006B; // 压缩机允许 107
        public const ushort UserCmd_CompressorForbid = 0x0078; // 压缩机禁止 120
        public const ushort UserCmd_Mute = 0x0076; // 消音
        public const ushort UserCmd_Reset = 0x0075; // 复位
        public const ushort UserCmd_ClearComp1Runtime = 0x0051; // 1#压缩机累计时间清零 81
        public const ushort UserCmd_ClearComp2Runtime = 0x005A; // 2#压缩机累计时间清零 90

        // 0x05 功能码写入时的"相对地址"
        public const ushort UserCoil_PowerOn = 0x0000;
        public const ushort UserCoil_PowerOff = 0x0001;
        public const ushort UserCoil_CompressorAllow = 0x0002;
        public const ushort UserCoil_CompressorForbid = 0x0003;
        public const ushort UserCoil_Mute = 0x0004;
        public const ushort UserCoil_Reset = 0x0005;

        // ============================================================
        // 2.3 常规参数（基地址 0x0400，读/写）
        // ============================================================
        public const ushort ParamBase = 0x0400;
        public const ushort Param0000 = 0x0400; // 用户参数（文档未命名）
        public const ushort SetTemp = 0x0401; // 设定温度 0.1℃
        public const ushort Param0002 = 0x0402; // 备用
        public const ushort StartStopMode = 0x0403; // 起停方式
        public const ushort CompressorSelect = 0x0404; // 压缩机使用选择
        public const ushort Language = 0x0405; // 多语言
        public const ushort CommAddress = 0x0406; // 通讯地址
        public const ushort BaudRate = 0x0407; // 波特率
        public const ushort Parity = 0x0408; // 校验位

        // ============================================================
        // 2.4 厂家参数（基地址 0x0500，读/写）
        // ============================================================
        public const ushort FactoryBase = 0x0500;

        public const ushort F_OneKeyStart = 0x0500; // 一键启动
        public const ushort F_AutoStartOnPower = 0x0501; // 来电自动启动
        public const ushort F_AlarmOutputMode = 0x0502; // 报警输出方式
        public const ushort F_AlarmOutputType = 0x0503; // 报警输出类型
        public const ushort F_DI5Select = 0x0504; // DI5 输入选择
        public const ushort F_DI9Select = 0x0505; // DI9 输入选择
        public const ushort F_WaterLevelLowAction = 0x0506; // 水位低处理
        public const ushort F_WaterFlowLowAction = 0x0507; // 水流不足处理
        public const ushort F_ThreePhaseDetect = 0x0508; // 三相电检测
        public const ushort F_DI1Select = 0x0509; // DI1 输入选择(防冻/冷却过载)
        public const ushort F_CompressorCount = 0x050A; // 压缩机个数
        // 0x000B 备用
        // 0x000C~0x000F 备用
        public const ushort F_LoadDeviation = 0x0510; // 加载偏差 0.1
        public const ushort F_UnloadDeviation = 0x0511; // 卸载偏差 0.1
        public const ushort F_SetTempMax = 0x0512; // 设定温度最大值 0.1
        public const ushort F_SetTempMin = 0x0513; // 设定温度最小值 0.1
        public const ushort F_LiquidTempComp = 0x0514; // 液体探头温度补偿 0.1
        public const ushort F_LowTempProtect = 0x0515; // 低温保护 0.1
        public const ushort F_OverTempWarn = 0x0516; // 超温预警 0.1
        public const ushort F_OverTempAlarm = 0x0517; // 超温报警 0.1
        public const ushort F_OverTempHysteresis = 0x0518; // 超温回差 0.1
        public const ushort F_AntiFreezeTempComp = 0x0519; // 防冻探头温度补偿 0.1
        // 0x001A~0x001F 备用
        public const ushort F_ChilledStartDelay = 0x0520; // 冷冻启动延时
        public const ushort F_CoolingStartDelay = 0x0521; // 冷却启动延时
        public const ushort F_EnergyCycle = 0x0522; // 能量调节周期
        public const ushort F_CompressorProtect = 0x0523; // 压缩机保护
        public const ushort F_GeneralFaultClear = 0x0524; // 一般故障消
        public const ushort F_WaterFlowDelay = 0x0525; // 水流不足延时
        public const ushort F_LowPressureDelay = 0x0526; // 低压检测延时
        public const ushort F_LowPressureClear = 0x0527; // 低压消
        // 0x0028~0x002F 备用
        public const ushort F_CurrentDetect = 0x0530; // 电流检测
        public const ushort F_Comp1RatedCurrent = 0x0531; // 1#压缩机额定电流 0.1A
        public const ushort F_Comp2RatedCurrent = 0x0532; // 2#压缩机额定电流 0.1A
        public const ushort F_ChilledPumpRated = 0x0533; // 冷冻泵额定电流 0.1A
        public const ushort F_CoolingPumpRated = 0x0534; // 冷却泵额定电流 0.1A
        // 0x0035~0x003F 备用
        public const ushort F_ChilledOverload = 0x0540; // 冷冻过载 常开~常闭
        public const ushort F_ChilledFlowSwitch = 0x0541; // 冷冻水流开关 常开~常闭
        public const ushort F_WaterLevelSwitch = 0x0542; // 水位开关 常开~常闭
        public const ushort F_CompressorOverload = 0x0543; // 压缩机过载 常开~常闭
        public const ushort F_CompressorLowPress = 0x0544; // 压缩机低压 常开~常闭
        public const ushort F_CompressorHighPress = 0x0545; // 压缩机高压 常开~常闭
        public const ushort F_ThreePhaseFault = 0x0546; // 三相电源故障 常开~常闭
        public const ushort F_CoolingOverload = 0x0547; // 冷却过载 常开~常闭
        // 0x0048~0x004F 备用
        public const ushort F_Password = 0x055F; // 密码
        public const ushort F_ParamInit = 0x005F; // 参数初始化

        // 文档：参数初始化只初始化 0x0000~0x004F 的参数。
        // 初始化后命令要传到大板，传送数据 0X5A5A。然后重新读所有参数到屏上。
        public const ushort F_ParamInitMagic = 0x5A5A;

        // 读取批量
        public const ushort SystemBlockStart = 0x0000;
        public const ushort SystemBlockCount = 0x1F; // 0x0000~0x001E 共 31 个

        /// <summary>
        /// 实测真机对 0x0000 系统区一次最多干净回 16 个寄存器(0x0000~0x000F);
        /// 一次读 31 个时,应答前 16 个是真实数据,尾部是脏缓冲(混着上一帧碎片)且 CRC 错误。
        /// 屏幕与命令输出用到的全部系统寄存器都在前 16 个之内,按 16 读即可。
        /// </summary>
        public const ushort SystemBlockReadCount = 0x10; // 一次干净读取 16 个
    }

    /// <summary>机组运行状态(0x0000)的取值。</summary>
    internal static class RunStateText
    {
        public static string Describe(int v) => v switch
        {
            0 => "空闲",
            1 => "准备启动",
            2 => "正常运行",
            3 => "延时停机",
            4 => "故障",
            _ => $"未知({v})",
        };
    }

    /// <summary>故障状态 1(0x0004)的位定义。</summary>
    internal static class Fault1Bits
    {
        public static readonly string[] Names =
        {
            "1#压缩机高压", "1#压缩机低压", "1#压缩机过载", "1#压缩机电流过高",
            "1#压缩机电流过低", "排气温度1过高", "2#压缩机高压", "2#压缩机低压",
            "2#压缩机过载", "2#压缩机电流过高", "2#压缩机电流过低", "排气温度2过高",
            "温度过低", "超温预警", "超温停机", "防冻故障",
        };
    }

    /// <summary>故障状态 2(0x0005)的位定义。</summary>
    internal static class Fault2Bits
    {
        public static readonly string[] Names =
        {
            "温度探头断路", "温度探头短路", "冷却风机过载", "冷却泵过载",
            "冷却电流过高", "冷却电流过低", "冷却水流不足", "冷冻流量不足",
            "冷冻泵过载", "送风机过载", "冷冻电流过高", "冷冻电流过低",
            "三相电源故障", "水位故障", "机组需维护", "备用",
        };
    }

    /// <summary>显示故障信息 1~15(0x0010~0x001E)的故障码 → 文字。</summary>
    internal static class FaultCodeText
    {
        public static string Describe(int code) => code switch
        {
            0 => "无故障",
            1 => "1#压缩机高压",
            2 => "1#压缩机低压",
            3 => "1#压缩机过载",
            4 => "1#压缩机电流过高",
            5 => "1#压缩机电流过低",
            6 => "排气温度1过高",
            7 => "2#压缩机高压",
            8 => "2#压缩机低压",
            9 => "2#压缩机过载",
            10 => "2#压缩机电流过高",
            11 => "2#压缩机电流过低",
            12 => "排气温度2过高",
            13 => "温度过低",
            14 => "超温预警",
            15 => "超温停机",
            16 => "防冻故障",
            17 => "温度探头断路",
            18 => "温度探头短路",
            19 => "冷却风机过载",
            20 => "冷却泵过载",
            21 => "冷却电流过高",
            22 => "冷却电流过低",
            23 => "冷却水流不足",
            24 => "冷冻流量不足",
            25 => "冷冻泵过载",
            26 => "送风机过载",
            27 => "冷冻电流过高",
            28 => "冷冻电流过低",
            29 => "三相电源故障",
            30 => "水位故障",
            31 => "机组需维护",
            _ => $"未知故障({code})",
        };
    }
}
