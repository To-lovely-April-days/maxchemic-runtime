// PeristalticPumps_ModbusTCP 的一部分：轮询。整个驱动的说明在 PeristalticPumps_ModbusTCP.cs 里。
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
        // ========== 新增：状态轮询方法 ==========
        // ── 状态轮询相关 ──

        /// <summary>
        /// 启动状态轮询
        /// </summary>
        private void StartStatusPolling()
        {
            try
            {
                // 如果已经在轮询，先停止
                if (_statusPollingTask != null && !_statusPollingTask.IsCompleted)
                {
                    InfoLog("检测到已有轮询任务，先停止");
                    StopStatusPollingAsync().Wait(TimeSpan.FromSeconds(2));
                }

                // 创建新的取消令牌
                _statusPollingCts = new CancellationTokenSource();

                // 启动后台轮询任务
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

        /// <summary>
        /// 停止状态轮询
        /// </summary>
        private async Task StopStatusPollingAsync()
        {
            try
            {
                if (_statusPollingCts != null)
                {
                    InfoLog("正在停止状态轮询...");
                    _statusPollingCts.Cancel();

                    // 等待轮询任务结束（最多等待2秒）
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

        /// <summary>
        /// 状态轮询循环（后台线程）
        /// </summary>
        private async Task StatusPollingLoopAsync(CancellationToken cancellationToken)
        {
            InfoLog("状态轮询线程已启动");

            try
            {
                while (!cancellationToken.IsCancellationRequested)
                {
                    try
                    {
                        // 1️⃣ 读取泵启动状态
                        await PollPumpRunningStateAsync(cancellationToken);

                        // 2   等待下次轮询（带取消检查）
                        await Task.Delay(StatusPollingIntervalMs, cancellationToken);
                    }
                    catch (OperationCanceledException)
                    {
                        InfoLog("状态轮询被取消");
                        break;
                    }
                    catch (Exception ex)
                    {
                        // 单次轮询失败不中断整个循环
                        ErrorLog($"状态轮询异常: {ex.Message}");

                        // 失败后稍微等待，避免疯狂重试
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

        /// <summary>
        /// 轮询泵启动状态
        /// </summary>
        private async Task PollPumpRunningStateAsync(CancellationToken cancellationToken)
        {
            try
            {
                if (cancellationToken.IsCancellationRequested) return;

                bool isRunning = false;

                if (DeviceConnectionConfig.CommunicationMode == CommunicationMode.ModbusTcp &&
                    ConnectionManager != null && !IsSimulationMode)
                {
                    // 读取设备启动状态
                    isRunning = await ConnectionManager.ReadAsync<bool>(ComId, "P0101启动");
                    //InfoLog($"轮询泵启动状态: {isRunning}");
                }
                else if (IsSimulationMode)
                {
                    lock (_stateLock)
                    {
                        isRunning = _isRunning;
                    }
                }

                // 检查状态是否变化
                bool stateChanged = false;
                lock (_stateLock)
                {
                    if (_isRunning != isRunning)
                    {
                        _isRunning = isRunning;
                        stateChanged = true;
                    }
                }

                // 状态变化时通知UI
                if (stateChanged)
                {
                    InfoLog($"泵运行状态变化: {isRunning}");
                    RaiseControlStateChanged("IsRunning", isRunning);

                    // 同步更新活跃状态列表
                    if (isRunning)
                    {
                        AddActiveState("PumpRunning", "启动泵", "停止泵");
                    }
                    else
                    {
                        RemoveActiveState("PumpRunning");
                    }
                }
            }
            catch (Exception ex)
            {
                ErrorLog($"轮询泵启动状态失败: {ex.Message}");
            }
        }

        // ── 泵速轮询 ──

        private async Task StartDataPollingAsync()
        {
            try
            {
                InfoLog("启动泵速轮询");
                if (_dataPollingTask != null && !_dataPollingTask.IsCompleted)
                {
                    InfoLog("已存在泵速轮询任务，先停止");
                    await StopDataPollingAsync();
                }

                _dataPollingCts = new CancellationTokenSource();
                _dataPollingTask = Task.Run(async () => { await DataPollingAsync(_dataPollingCts.Token); }, _dataPollingCts.Token);
                InfoLog("泵速轮询已启动");
            }
            catch (Exception e)
            {
                ErrorLog("泵速轮询启动失败", e);
            }
        }

        private async Task StopDataPollingAsync()
        {
            try
            {
                if (_dataPollingCts != null)
                {
                    InfoLog("正在停止泵速轮询");
                    _dataPollingCts.Cancel();
                    if (_dataPollingTask != null)
                    {
                        try
                        {
                            await _dataPollingTask.WaitAsync(TimeSpan.FromSeconds(2));
                        }
                        catch (Exception)
                        {

                        }
                    }
                    _dataPollingCts.Dispose();
                    _dataPollingCts = null;
                    _dataPollingTask = null;
                    InfoLog("泵速轮询已停止");
                }
            }
            catch (Exception e)
            {
                ErrorLog("泵速轮询停止失败", e);
            }
        }

        private async Task DataPollingAsync(CancellationToken token)
        {
            InfoLog("泵速轮询任务已启动");
            while (!token.IsCancellationRequested)
            {
                try
                {
                    ComId = Parameters.GetValue<string>("DeviceId");
                    double speed = 0;

                    if (IsSimulationMode)
                    {
                        speed = 20 + new Random().NextDouble() * 60; // 模拟20-80
                    }
                    else if (DeviceConnectionConfig.CommunicationMode == CommunicationMode.ModbusTcp && ConnectionManager != null)
                    {
                        speed = await ConnectionManager.ReadAsync<double>(ComId, "P0101泵速");
                    }
                    else
                    {
                        return;
                    }
                    // 数据是否发生变化
                    bool changed = false;
                    lock (_stateLock)
                    {
                        if (_currentSpeed != speed)
                        {
                            _currentSpeed = speed;
                            changed = true;
                        }
                    }

                    // 更新UI显示
                    if (changed)
                    {
                        RaiseControlStateChanged("PumpSpeed", (int)speed);
                    }
                    // 等待间隔
                    await Task.Delay(1000, token);
                }
                catch (OperationCanceledException)
                {
                    InfoLog("泵速轮询任务已取消");
                    break;
                }
                catch (Exception e)
                {
                    ErrorLog("泵速轮询任务失败", e);
                    try
                    {
                        await Task.Delay(1000, token);
                    }
                    catch (OperationCanceledException)
                    {
                        break;
                    }
                }
            }
        }
    }
}
