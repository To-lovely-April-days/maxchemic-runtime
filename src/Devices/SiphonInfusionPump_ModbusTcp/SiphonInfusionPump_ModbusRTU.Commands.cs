// SiphonInfusionPump_ModbusRTU 的一部分：指令。整个驱动的说明在 SiphonInfusionPump_ModbusRTU.cs 里。
using DevicePlugins.Devices;
using MaxChemical.Core;
using MaxChemical.Logging;
using System.Collections.Concurrent;
using System.Collections.ObjectModel;
using System.ComponentModel.Composition;
using System.Diagnostics;

namespace SiphonInfusionPump_ModbusTcp
{
    public partial class SiphonInfusionPump_ModbusRTU
    {
        private void InitializeCommands()
        {
            // 指令太多，按主题分在几个文件里；这里的先后就是指令库里的先后
            RegisterWriteCommands();   // 启停、冲洗、压力和流量的设置
            RegisterReadCommands();   // 读
        }
    }
}
