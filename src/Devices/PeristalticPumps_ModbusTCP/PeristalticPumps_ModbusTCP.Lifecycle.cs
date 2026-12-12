// PeristalticPumps_ModbusTCP 的一部分：流程开始 / 结束时做什么。整个驱动的说明在 PeristalticPumps_ModbusTCP.cs 里。
using System;
using System.Collections.Generic;
using System.Collections.ObjectModel;
using System.ComponentModel.Composition;
using System.Diagnostics;
using System.Globalization;
using System.IO.Ports;
using System.Linq;
using System.Threading;
using System.Threading.Tasks;
using DevicePlugins.Devices;
using MaxChemical.Core;
using MaxChemical.Logging;

namespace PeristalticPumps_ModbusTCP
{
    public partial class PeristalticPumps_ModbusTCP
    {
        // ── IFlowLifecycleAware Implementation ──

        public virtual async Task<bool> OnFlowStartedAsync(FlowStartContext context)
        {
            try
            {
                InfoLog($"========== 流程启动 ==========");
                InfoLog($"设备ID: {this.DeviceId}");        // ⭐ 新增
                InfoLog($"ComId: {this.ComId}");            // ⭐ 新增
                InfoLog($"设备哈希: {this.GetHashCode()}"); // ⭐ 新增
                InfoLog($"流程名称: {context.FlowName}");
                InfoLog($"================================");

                InfoLog($"ModbusTCP蠕动泵流程开始: {context.FlowName}");

                ClearActiveStates();

                lock (_stateLock)
                {
                    _startTime = DateTime.Now;
                }

                if (!IsConnected)
                {
                    WarnLog("ModbusTCP蠕动泵设备未连接，但流程已开始");
                }

                // ⭐ 启动状态轮询
                StartStatusPolling();

                //
                await StartDataPollingAsync();

                InfoLog("ModbusTCP蠕动泵设备已准备好执行流程");
                return true;
            }
            catch (Exception ex)
            {
                ErrorLog("ModbusTCP蠕动泵流程开始处理失败", ex);
                return false;
            }
        }


        public virtual async Task<bool> OnFlowCompletedAsync(FlowCompletionContext context)
        {
            try
            {
                InfoLog($"ModbusTCP蠕动泵流程完成: {context.FlowName}, 成功: {context.IsSuccessful}");

                // 停止状态轮询
                await StopStatusPollingAsync();
                await StopDataPollingAsync();
                await StopAllActiveStatesAsync();
                InfoLog("ModbusTCP蠕动泵流程完成处理结束");
                return true;
            }
            catch (Exception ex)
            {
                ErrorLog("ModbusTCP蠕动泵流程完成处理失败", ex);
                return false;
            }
        }

        public virtual async Task<bool> OnFlowFailedAsync(FlowFailureContext context)
        {
            try
            {
                ErrorLog($"ModbusTCP蠕动泵流程失败: {context.FlowName}, 错误: {context.ErrorMessage}");

                //  停止状态轮询
                await StopStatusPollingAsync();
                await StopDataPollingAsync();
                await StopAllActiveStatesAsync();
                InfoLog("ModbusTCP蠕动泵流程失败处理完成");
                return true;
            }
            catch (Exception ex)
            {
                ErrorLog("ModbusTCP蠕动泵流程失败处理异常", ex);
                return false;
            }
        }
    }
}
