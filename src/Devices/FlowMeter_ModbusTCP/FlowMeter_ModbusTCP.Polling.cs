// FlowMeter_ModbusTCP 的一部分：轮询。整个驱动的说明在 FlowMeter_ModbusTCP.cs 里。
using System;
using System.Collections.Generic;
using System.Collections.ObjectModel;
using System.ComponentModel.Composition;
using System.Diagnostics;
using System.Globalization;
using System.IO;
using System.IO.Ports;
using System.Linq;
using System.Text;
using System.Threading;
using System.Threading.Tasks;
using DevicePlugins.Devices;
using MaxChemical.Core;
using MaxChemical.Logging;

namespace FlowMeter_ModbusTCP
{
    public partial class FlowMeter_ModbusTCP
    {
        // ── 当前流量轮询 ──

        private async Task StartCurrentFlowPollingAsync()
        {
            InfoLog("启动流量轮询任务");
            try
            {
                if (!_currentFlowPollingTask?.IsCompleted ?? false)
                {
                    InfoLog("已有流量轮询任务，先停止");
                    await StopCurrentFlowPollingAsync();
                }

                _flowPollingTaskCts = new CancellationTokenSource();
                _currentFlowPollingTask = Task.Run(async () => await CurrentFlowPollingAsync(_flowPollingTaskCts.Token), _flowPollingTaskCts.Token);

                InfoLog("流量轮询已启动");
            }
            catch (Exception e)
            {
                ErrorLog("流量轮询启动失败", e);
            }
        }

        private async Task CurrentFlowPollingAsync(CancellationToken token)
        {
            InfoLog("当前流量轮询任务已启动");

            while (!token.IsCancellationRequested)
            {
                try
                {
                    ComId = Parameters.GetValue<string>("DeviceId");
                    double flowValue = 0;
                    bool changed = false;

                    if (IsSimulationMode)
                    {
                        Random random = new Random();
                        flowValue = random.NextDouble() + 10;
                    }
                    else if (ConnectionManager != null && DeviceConnectionConfig.CommunicationMode == CommunicationMode.ModbusTcp)
                    {
                        flowValue = await ConnectionManager.ReadAsync<double>(ComId, "_FT0101_g_m");
                    }
                    else
                    {
                        return;
                    }

                    lock (_stateLock)
                    {
                        if (_currentFlow != flowValue)
                        {
                            _currentFlow = flowValue;
                            changed = true;
                        }
                    }
                    // 更新UI界面
                    if (changed)
                    {
                        RaiseControlStateChanged("CurrentFlow", flowValue);
                    }
                    // 等待
                    await Task.Delay(1000, token);
                }
                catch(OperationCanceledException)
                {
                    InfoLog("当前流量轮询任务已取消");
                    break;
                }
                catch (Exception e)
                {
                    ErrorLog("当前流量轮询任务异常", e);

                    try
                    {
                        await Task.Delay(1000, token); // 发生异常，等待一段时间再进行轮询
                    }
                    catch (OperationCanceledException)
                    {
                        break; // 操作取消，结束轮询
                    }
                }
            }

            InfoLog("当前流量轮询任务已退出");
        }

        private async Task StopCurrentFlowPollingAsync()
        {
            try
            {
                if (_flowPollingTaskCts != null)
                {
                    InfoLog("正在停止流量轮询");
                    _flowPollingTaskCts.Cancel();
                    try
                    {
                        if (_currentFlowPollingTask != null)
                        {
                            // 等待任务结束
                            await _currentFlowPollingTask.WaitAsync(TimeSpan.FromSeconds(2));
                        }
                    }
                    catch (TimeoutException)
                    {
                        // 轮询 2 秒内没停下来：它还会继续读设备，记下来便于排查
                        WarnLog("流量轮询 2 秒内没有停下来");
                    }
                    catch (Exception) { }   // 轮询任务被取消或自身出错：已经停了，不用管

                    _flowPollingTaskCts.Dispose();
                    _flowPollingTaskCts = null;
                    _currentFlowPollingTask = null;
                    InfoLog("流量轮询已停止");
                }
            }
            catch (Exception e)
            {
                ErrorLog("停止轮询失败",e);
            }
        }
    }
}
