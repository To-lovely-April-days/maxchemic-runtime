// HighLowTemperature_ModbusTCP 的一部分：指令。整个驱动的说明在 HighLowTemperature_ModbusTCP.cs 里。
using DevicePlugins.Devices;
using MaxChemical.Core;
using MaxChemical.Logging;
using System.Collections.ObjectModel;
using System.ComponentModel.Composition;
using System.Diagnostics;

namespace HighLowTemperature_ModbusTCP
{
    public partial class HighLowTemperature_ModbusTCP
    {
        /// <summary>
        /// 初始化设备命令
        /// </summary>
        /// <exception cref="InvalidOperationException"></exception>
        private void InitializeCommands()
        {
            // 指令太多，按主题分在几个文件里；这里的先后就是指令库里的先后
            RegisterTemperatureCommands();   // 读温度、读写设定温度
            RegisterScreenRefreshCommands();   // 定值 / 程式画面刷新的启动和停止
            RegisterModeAndStatusCommands();   // 运行模式、画面状态、全读
            RegisterStartStopCommands();   // 定值、程式的启动和停止
        }
    }
}
