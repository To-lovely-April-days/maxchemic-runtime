// ShakingIncubator_ModbusRTU 的一部分：寄存器地址和状态字。整个驱动的说明在 ShakingIncubator_ModbusRTU.cs 里。
using DevicePlugins.Devices;
using MaxChemical.Core;
using MaxChemical.Logging;
using System.Collections.Concurrent;
using System.Collections.ObjectModel;
using System.ComponentModel.Composition;
using System.Diagnostics;

namespace ShakingIncubator_ModbusRTU
{
    /// <summary>
    /// 寄存器地址表。全部是保持寄存器,读 0x03,写 0x06 / 0x10。
    /// 名字后缀 Pv = 测量值,Set = 设定值。
    /// </summary>
    internal static class Regs
    {
        // 2024-01-03 协议：0x0000~0x0019 为读区/功能状态，0x001A~0x0032 为可读写区。
        public const ushort ProductType = 0x0000;
        public const ushort SerialNo = 0x0001;
        public const ushort Alarm1 = 0x0002;
        public const ushort Alarm2 = 0x0003;
        public const ushort TempLoLimit = 0x0004; // s16，协议小数点 1 位
        public const ushort TempHiLimit = 0x0005;
        public const ushort SpeedLoLimit = 0x0006;
        public const ushort SpeedHiLimit = 0x0007;
        public const ushort TempSet = 0x0008; // 只读当前设定，×10
        public const ushort TempPv = 0x0009;  // ×10
        public const ushort SpeedSet = 0x000A;
        public const ushort SpeedPv = 0x000B;
        public const ushort ElapsedHour = 0x000C;
        public const ushort ElapsedMinute = 0x000D;
        public const ushort SetHour = 0x000E;
        public const ushort SetMinute = 0x000F;
        public const ushort CurrentMode = 0x0010;
        public const ushort RunSegment = 0x0011;
        public const ushort RunCycle = 0x0012;
        public const ushort SetSegment = 0x0013;
        public const ushort SetCycle = 0x0014;
        public const ushort RunState = 0x0015;
        public const ushort AlarmState = 0x0016;
        public const ushort LightFunc = 0x0017;
        public const ushort SterilizeFunc = 0x0018;
        public const ushort BookFunc = 0x0019;

        // 2024-01-03 可读写区（没有风机功能/风速寄存器）。
        public const ushort BookOnOff = 0x001A;
        public const ushort BookYear = 0x001B;
        public const ushort BookMonth = 0x001C;
        public const ushort BookDay = 0x001D;
        public const ushort BookHour = 0x001E;
        public const ushort BookMinute = 0x001F;
        public const ushort EditFlag = 0x0020;
        public const ushort EditMode = 0x0021;
        public const ushort EditSegment = 0x0022;
        public const ushort EditTotalCycle = 0x0023;
        public const ushort EditTotalSegment = 0x0024;
        public const ushort EditHour = 0x0025;
        public const ushort EditMinute = 0x0026;
        public const ushort EditTemp = 0x0027;
        public const ushort EditSpeed = 0x0028;
        public const ushort ClockYear = 0x0029;
        public const ushort ClockMonth = 0x002A;
        public const ushort ClockDay = 0x002B;
        public const ushort ClockHour = 0x002C;
        public const ushort ClockMinute = 0x002D;
        public const ushort ClockSecond = 0x002E;
        public const ushort SetMode = 0x002F;
        public const ushort RunStop = 0x0030;
        public const ushort LightSwitch = 0x0031;
        public const ushort SterilizeSwitch = 0x0032;

        // 每次最多 32 个；读全量时用两个不重叠的块。
        public const ushort BlockAStart = 0x0000;
        public const ushort BlockACount = 32; // 0x0000~0x001F
        public const ushort BlockBStart = 0x0020;
        public const ushort BlockBCount = 19; // 0x0020~0x0032
        public const ushort ExpectedProductType = 0x140B;
    }

    /// <summary>报警状态 1(0x0002)的位定义,低位在前。</summary>
    internal static class Alarm1Bits
    {
        public static readonly string[] Names =
        {
            "主温上偏差报警", "主温下偏差报警", "开门超时报警", "主温故障",
            "门温故障", "蒸发器温度故障", "环温故障", "温控板通信故障",
        };

        // bit8/bit9 不是故障,是照明/灭菌的开关状态,单独取
        public const int LightStateBit = 8;
        public const int SterilizeStateBit = 9;
    }

    /// <summary>报警状态 2(0x0003)的位定义,全部是电机板故障。</summary>
    internal static class Alarm2Bits
    {
        public static readonly string[] Names =
        {
            "IPM故障", "堵转故障", "霍尔故障", "欠压故障", "过压故障",
            "初始位置错误故障", "z相故障", "超速报警故障", "电机板通信故障",
        };
    }
}
