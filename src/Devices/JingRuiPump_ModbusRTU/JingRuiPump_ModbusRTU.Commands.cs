// JingRuiPump_ModbusRTU 的一部分：指令。整个驱动的说明在 JingRuiPump_ModbusRTU.cs 里。
using DevicePlugins.Devices;
using MaxChemical.Core;
using MaxChemical.Logging;
using System.Collections.Concurrent;
using System.Collections.ObjectModel;
using System.ComponentModel.Composition;
using System.Diagnostics;

namespace JingRuiPump_ModbusRTU
{
    public partial class JingRuiPump_ModbusRTU
    {
        private void InitializeCommands()
        {
            // 指令太多，按主题分在几个文件里；这里的先后就是指令库里的先后
            RegisterPumpCommands();   // 流量、启停、定量输送
            RegisterPressureAndReadCommands();   // 压力上下限、校零、消故障、读
        }
    }
}
