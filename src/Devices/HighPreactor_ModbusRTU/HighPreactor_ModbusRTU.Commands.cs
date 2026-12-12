// HighPreactor_ModbusRTU 的一部分：指令。整个驱动的说明在 HighPreactor_ModbusRTU.cs 里。
using DevicePlugins.Devices;
using MaxChemical.Core;
using MaxChemical.Logging;
using System.Collections.Concurrent;
using System.Collections.ObjectModel;
using System.ComponentModel.Composition;
using System.Diagnostics;
using System.IO.Ports;

namespace HighPreactor_ModbusRTU
{
    public partial class HighPreactor_ModbusRTU
    {
        /// <summary>
        /// 初始化设备命令
        /// </summary>
        private void InitializeCommands()
        {
            // 指令太多，按主题分在几个文件里；这里的先后就是指令库里的先后
            RegisterReadingAndSetpointCommands();   // 读数和设定值
            RegisterLimitCommands();   // 上限、拟合阈值、升温斜率
            RegisterRunTimeCommands();   // 运行时间和运行段
            RegisterSegmentTemperatureCommands();   // 程序段温度 SP1–SP8
            RegisterSegmentTimeCommands();   // 程序段时间 ST1–ST8
            RegisterOverviewAndSwitchCommands();   // 全读、搅拌和加热开关
        }
    }
}
