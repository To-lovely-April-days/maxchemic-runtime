// SiphonInfusionPump_ModbusRTU 的一部分：轮询。整个驱动的说明在 SiphonInfusionPump_ModbusRTU.cs 里。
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
        // ── 实时压力轮询 ──

        private async Task StartPressurePollingAsync()
        {
            try
            {
                InfoLog("实时压力轮询启动");
                if (_dataTask != null && !_dataTask.IsCompleted)
                {
                    InfoLog("已存在实时压力轮询任务,先停止");
                    await StopPressurePollingAsync();
                }

                _dataCts = new CancellationTokenSource();
                _dataTask = Task.Run(async () =>
                {
                    await PressurePollingAsync(_dataCts.Token);
                }, _dataCts.Token);
                InfoLog("实时压力轮询已启动");
            }
            catch (Exception e)
            {
                ErrorLog("实时压力轮询启动失败", e);
            }
        }

        private async Task StopPressurePollingAsync()
        {
            try
            {
                if (_dataCts != null)
                {
                    InfoLog("停止实时压力轮询");
                    _dataCts.Cancel();
                    try
                    {
                        if (_dataTask != null)
                        {
                            await _dataTask.WaitAsync(TimeSpan.FromSeconds(2));
                        }
                    }
                    catch (TimeoutException)
                    {
                        // 轮询 2 秒内没停下来：它还会继续读设备，记下来便于排查
                        WarnLog("实时压力轮询 2 秒内没有停下来");
                    }
                    catch { }   // 轮询任务被取消或自身出错：已经停了，不用管
                    _dataCts.Dispose();
                    _dataCts = null;
                    _dataTask = null;
                    InfoLog("实时压力轮询已停止");
                }
            }
            catch (Exception e)
            {
                ErrorLog("实时压力轮询停止异常", e);
            }
        }

        private async Task PressurePollingAsync(CancellationToken token)
        {
            InfoLog("实时压力轮询任务已启动");
            var rng = new Random();

            while (!token.IsCancellationRequested)
            {
                try
                {
                    ComId = Parameters.GetValue<string>("DeviceId");
                    double pressure = 0;

                    if (IsSimulationMode)
                    {
                        await Task.Delay(2000, token);
                        lock (_simPumpLock) { pressure = _simPumpOn ? 20 + SimulationHub.Noise(1) : 0; }
                    }
                    else
                    {
                        byte[] sendCmd = BuildReadCmd(register: 0x0004, count: 0x0001);
                        pressure = await SendAndParseInt16Async(sendCmd, token);
                    }

                    // 轮询间隔加随机抖动,避免与心跳探测精确撞车
                    int delay = 800 + rng.Next(0, 400);
                    await Task.Delay(delay, token);
                }
                catch (OperationCanceledException)
                {
                    InfoLog("实时压力轮询任务已取消");
                    break;
                }
                catch (Exception e)
                {
                    ErrorLog("实时压力轮询任务执行失败", e);
                    try { await Task.Delay(1000, token); }
                    catch { break; }
                }
            }
        }
    }
}
