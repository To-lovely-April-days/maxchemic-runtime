// TemperatureCirculator_ModbusTCP 的一部分：流程开始 / 结束时做什么。整个驱动的说明在 TemperatureCirculator_ModbusTCP.cs 里。
using System;
using System.Collections.Generic;
using System.Collections.ObjectModel;
using System.ComponentModel.Composition;
using System.Diagnostics;
using System.Linq;
using System.Threading;
using System.Threading.Tasks;
using DevicePlugins.Devices;
using MaxChemical.Core;
using MaxChemical.Logging;

namespace TemperatureCirculator_ModbusTCP
{
    public partial class TemperatureCirculator_ModbusTCP
    {
        // ── IFlowLifecycleAware Implementation ──

        public virtual async Task<bool> OnFlowStartedAsync(FlowStartContext context)
        {
            try
            {
                InfoLog("========== 流程启动 ==========");
                InfoLog($"设备ID: {this.DeviceId}");
                InfoLog($"ComId: {this.ComId}");
                InfoLog($"设备哈希: {this.GetHashCode()}");
                InfoLog($"流程名称: {context.FlowName}");
                InfoLog("================================");

                InfoLog($"高低温循环器流程开始: {context.FlowName}");

                ClearActiveStates();

                lock (_stateLock)
                {
                    _startTime = DateTime.Now;
                }

                if (!IsConnected)
                {
                    WarnLog("高低温循环器设备未连接，但流程已开始");
                }

                // ① 先立即读取一次当前设定温度，推送给 UI
                await ReadAndPublishSetTemperatureAsync();

                // ② 启动周期轮询（包含设定温度）
                StartStatusPolling();

                InfoLog("高低温循环器设备已准备好执行流程");
                return true;
            }
            catch (Exception ex)
            {
                ErrorLog("高低温循环器流程开始处理失败", ex);
                return false;
            }
        }

        /// <summary>
        /// 单次读取设定温度并通过事件推送到 UI
        /// 在流程启动时调用，确保 TemperatureControlSystemControl 立即显示正确的设定值
        /// </summary>
        private async Task ReadAndPublishSetTemperatureAsync()
        {
            try
            {
                double setTemp = _setTemperature; // 默认回退到内存值

                if (DeviceConnectionConfig.CommunicationMode == CommunicationMode.ModbusTcp &&
                    ConnectionManager != null && !IsSimulationMode)
                {
                    var deviceId = Parameters.GetValue<string>("DeviceId");
                    // TC0101 读 YY_SV_Set_1，TC0201 读 YY_SV_Set_2
                    string register = deviceId == "TC0101" ? "YY_SV_Set_1" : "YY_SV_Set_2";

                    setTemp = await ConnectionManager.ReadAsync<double>(ComId, register);
                    InfoLog($"流程启动时读取设定温度: 寄存器={register}, 值={setTemp:F1}℃");
                }
                else if (IsSimulationMode)
                {
                    lock (_stateLock)
                    {
                        setTemp = _setTemperature;
                    }
                    InfoLog($"模拟模式：使用内存设定温度 {setTemp:F1}℃");
                }
                else
                {
                    InfoLog("设备未连接且非模拟模式，跳过设定温度初始读取");
                    return;
                }

                // 更新内存值
                lock (_stateLock)
                {
                    _setTemperature = setTemp;
                }

                // 推送到 UI（触发 HandleTemperatureCirculatorControlState → SetTargetTemperature）
                RaiseControlStateChanged("SetTemperature", setTemp);
                InfoLog($"已推送设定温度到UI: {setTemp:F1}℃");
            }
            catch (Exception ex)
            {
                ErrorLog($"读取初始设定温度失败: {ex.Message}");
            }
        }

        public virtual async Task<bool> OnFlowCompletedAsync(FlowCompletionContext context)
        {
            try
            {
                InfoLog($"高低温循环器流程完成: {context.FlowName}, 成功: {context.IsSuccessful}");

                await StopStatusPollingAsync();
                //await StopAllActiveStatesAsync();

                InfoLog("高低温循环器流程完成处理结束");
                return true;
            }
            catch (Exception ex)
            {
                ErrorLog("高低温循环器流程完成处理失败", ex);
                return false;
            }
        }

        public virtual async Task<bool> OnFlowFailedAsync(FlowFailureContext context)
        {
            try
            {
                ErrorLog($"高低温循环器流程失败: {context.FlowName}, 错误: {context.ErrorMessage}");

                await StopStatusPollingAsync();
                await StopAllActiveStatesAsync();

                InfoLog("高低温循环器流程失败处理完成");
                return true;
            }
            catch (Exception ex)
            {
                ErrorLog("高低温循环器流程失败处理异常", ex);
                return false;
            }
        }
    }
}
