// TemperatureCirculator_ModbusTCP 的一部分：轮询。整个驱动的说明在 TemperatureCirculator_ModbusTCP.cs 里。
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
        // ── 状态轮询相关 ──

        private void StartStatusPolling()
        {
            try
            {
                if (_statusPollingTask != null && !_statusPollingTask.IsCompleted)
                {
                    InfoLog("检测到已有轮询任务，先停止");
                    StopStatusPollingAsync().Wait(TimeSpan.FromSeconds(2));
                }

                _statusPollingCts = new CancellationTokenSource();

                _statusPollingTask = Task.Run(async () =>
                {
                    await StatusPollingLoopAsync(_statusPollingCts.Token);
                }, _statusPollingCts.Token);

                InfoLog("状态轮询已启动");
            }
            catch (Exception ex)
            {
                ErrorLog("启动状态轮询失败", ex);
            }
        }

        private async Task StopStatusPollingAsync()
        {
            try
            {
                if (_statusPollingCts != null)
                {
                    InfoLog("正在停止状态轮询...");
                    _statusPollingCts.Cancel();

                    if (_statusPollingTask != null)
                    {
                        await Task.WhenAny(_statusPollingTask, Task.Delay(2000));
                    }

                    _statusPollingCts.Dispose();
                    _statusPollingCts = null;
                    _statusPollingTask = null;

                    InfoLog("状态轮询已停止");
                }
            }
            catch (Exception ex)
            {
                ErrorLog("停止状态轮询失败", ex);
            }
        }

        private async Task StatusPollingLoopAsync(CancellationToken cancellationToken)
        {
            InfoLog("状态轮询线程已启动");

            try
            {
                while (!cancellationToken.IsCancellationRequested)
                {
                    try
                    {
                        await PollCirculatorStateAsync(cancellationToken);
                        await Task.Delay(StatusPollingIntervalMs, cancellationToken);
                    }
                    catch (OperationCanceledException)
                    {
                        InfoLog("状态轮询被取消");
                        break;
                    }
                    catch (Exception ex)
                    {
                        ErrorLog($"状态轮询异常: {ex.Message}");
                        try
                        {
                            await Task.Delay(2000, cancellationToken);
                        }
                        catch (OperationCanceledException)
                        {
                            break;
                        }
                    }
                }
            }
            catch (Exception ex)
            {
                ErrorLog("状态轮询线程异常退出", ex);
            }
            finally
            {
                InfoLog("状态轮询线程已退出");
            }
        }

        private async Task PollCirculatorStateAsync(CancellationToken cancellationToken)
        {
            try
            {
                if (cancellationToken.IsCancellationRequested) return;

                bool cycleRunning = false;
                bool heatingRunning = false;
                bool coolingRunning = false;
                double actualTemp = 25.0;
                double setTemp = _setTemperature; // 默认保持内存值

                if (DeviceConnectionConfig.CommunicationMode == CommunicationMode.ModbusTcp &&
                    ConnectionManager != null && !IsSimulationMode)
                {
                    var deviceId = Parameters.GetValue<string>("DeviceId");

                    // 根据设备ID选择对应的命令前缀
                    string prefix = deviceId == "TC0101" ? "_1" : "_2";

                    cycleRunning = await ConnectionManager.ReadAsync<bool>(ComId, $"YY_Cycle{prefix}");
                    heatingRunning = await ConnectionManager.ReadAsync<bool>(ComId, $"YY_Heat{prefix}");
                    coolingRunning = await ConnectionManager.ReadAsync<bool>(ComId, $"YY_Cool{prefix}");

                    // 读取实际温度
                    actualTemp = await ConnectionManager.ReadAsync<double>(
                        ComId,
                        deviceId == "TC0101" ? "YY_PV_Real_2" : "YY_PV_Real_4");

                    //  新增：同步轮询设定温度
                    string setRegister = deviceId == "TC0101" ? "YY_SV_Set_1" : "YY_SV_Set_2";
                    setTemp = await ConnectionManager.ReadAsync<double>(ComId, setRegister);
                }
                else if (IsSimulationMode)
                {
                    lock (_stateLock)
                    {
                        cycleRunning = _isCycleRunning;
                        heatingRunning = _isHeatingRunning;
                        coolingRunning = _isCoolingRunning;
                        actualTemp = _actualTemperature;
                        setTemp = _setTemperature;
                    }
                }

                bool stateChanged = false;
                lock (_stateLock)
                {
                    if (_isCycleRunning != cycleRunning ||
                        _isHeatingRunning != heatingRunning ||
                        _isCoolingRunning != coolingRunning ||
                        Math.Abs(_actualTemperature - actualTemp) > 0.1 ||
                        Math.Abs(_setTemperature - setTemp) > 0.1)   //  新增设定温度变化检测
                    {
                        _isCycleRunning = cycleRunning;
                        _isHeatingRunning = heatingRunning;
                        _isCoolingRunning = coolingRunning;
                        _actualTemperature = actualTemp;
                        _setTemperature = setTemp;   //  更新内存设定温度
                        stateChanged = true;
                    }
                }

                if (stateChanged)
                {
                    InfoLog($"循环器状态变化 - 循环:{cycleRunning} 加热:{heatingRunning} " +
                            $"制冷:{coolingRunning} 实际温度:{actualTemp:F1}℃ 设定温度:{setTemp:F1}℃");

                    RaiseControlStateChanged("IsCycleRunning", cycleRunning);
                    RaiseControlStateChanged("IsHeatingRunning", heatingRunning);
                    RaiseControlStateChanged("IsCoolingRunning", coolingRunning);
                    RaiseControlStateChanged("ActualTemperature", actualTemp);
                    RaiseControlStateChanged("SetTemperature", setTemp);   //  推送设定温度变化

                    if (cycleRunning)
                        AddActiveState("CirculatorRunning", "启动循环", "停止循环");
                    else
                        RemoveActiveState("CirculatorRunning");

                    if (heatingRunning)
                        AddActiveState("HeatingRunning", "启动加热", "停止加热");
                    else
                        RemoveActiveState("HeatingRunning");

                    if (coolingRunning)
                        AddActiveState("CoolingRunning", "启动制冷", "停止制冷");
                    else
                        RemoveActiveState("CoolingRunning");
                }
            }
            catch (Exception ex)
            {
                ErrorLog($"轮询循环器状态失败: {ex.Message}");
            }
        }
    }
}
