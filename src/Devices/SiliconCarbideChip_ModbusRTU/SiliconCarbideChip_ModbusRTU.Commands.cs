// SiliconCarbideChip_ModbusRTU 的一部分：指令。整个驱动的说明在 SiliconCarbideChip_ModbusRTU.cs 里。
using DevicePlugins.Devices;
using MaxChemical.Core;
using MaxChemical.Logging;
using System.Collections.Concurrent;
using System.Collections.ObjectModel;
using System.ComponentModel.Composition;
using System.Diagnostics;
using System.IO.Ports;

namespace SiliconCarbideChip_ModbusRTU
{
    public partial class SiliconCarbideChip_ModbusRTU
    {
        /// <summary>
        /// 初始化设备命令
        /// </summary>
        private void InitializeCommands()
        {
            // 指令太多，按主题分在几个文件里；这里的先后就是指令库里的先后
            RegisterReadCommands();   // 读
            RegisterBackPressureValveCommands();   // 背压阀的设置
            RegisterAlarmCommands();   // 报警复位、消音、设置报警
        }
    }
}
