// PeristalticPumps_CY 的一部分：流程开始 / 结束时做什么。整个驱动的说明在 PeristalticPumps_CY.cs 里。
using System;
using System.Collections.Generic;
using System.Collections.ObjectModel;
using System.ComponentModel.Composition;
using System.Data;
using System.Diagnostics;
using System.Globalization;
using System.IO.Ports;
using System.Linq;
using System.Text;
using System.Threading;
using System.Threading.Tasks;
using DevicePlugins.Devices;
using MaxChemical.Core;
using MaxChemical.Logging;

namespace PeristalticPumps_CY
{
    public partial class PeristalticPumps_CY
    {
        // ── IFlowLifecycleAware Implementation ──

        /// <summary>
        /// 流程开始时的处理
        /// </summary>
        public virtual async Task<bool> OnFlowStartedAsync(FlowStartContext context)
        {
            ComId = Parameters.GetValue<string>("COM Port");
            try
            {
                InfoLog($"流程开始: {context.FlowName}, 预计节点数: {context.ExpectedNodeCount}");

                // 1. 清空之前的状态
                ClearActiveStates();

                // 2. 重置设备状态
                lock (_stateLock)
                {
                    _totalVolume = 0;
                    _startTime = DateTime.Now;
                }

                // 3. 检查设备连接状态
                if (!IsConnected)
                {
                    WarnLog("设备未连接，但流程已开始");
                }

                // 4. 执行设备预热或初始化序列（如果需要）
                await ExecutePreparationSequenceAsync();

                InfoLog("设备已准备好执行流程");
                return true;
            }
            catch (Exception ex)
            {
                ErrorLog("流程开始处理失败", ex);
                return false;
            }
        }

        /// <summary>
        /// 流程完成时的处理 - 关键方法
        /// </summary>
        public virtual async Task<bool> OnFlowCompletedAsync(FlowCompletionContext context)
        {
            try
            {
                InfoLog($"流程完成处理开始: {context.FlowName}, 成功: {context.IsSuccessful}, 持续时间: {context.Duration}");

                // 1. 停止所有活跃状态
                InfoLog("停止所有活跃状态");
                await StopAllActiveStatesAsync();

                // 2. 执行设备特定的完成逻辑
                //await ExecuteCompletionSequenceAsync(context);

                // 3. 记录统计信息
                RecordFlowStatistics(context);

                // 4. 清理和重置
                await CleanupAfterFlowAsync();

                InfoLog($"流程完成处理结束: {context.FlowName}");
                return true;
            }
            catch (Exception ex)
            {
                ErrorLog("流程完成处理失败", ex);
                return false;
            }
        }

        /// <summary>
        /// 流程失败时的处理
        /// </summary>
        public virtual async Task<bool> OnFlowFailedAsync(FlowFailureContext context)
        {
            try
            {
                ErrorLog($"流程失败处理: {context.FlowName}, 失败节点: {context.FailedNodeName}, 错误: {context.ErrorMessage}");

                // 1. 紧急停止所有操作
                await EmergencyStopAsync();

                // 2. 记录失败信息
                RecordFailureStatistics(context);

                // 3. 清理状态
                await CleanupAfterFlowAsync();

                InfoLog("流程失败处理完成");
                return true;
            }
            catch (Exception ex)
            {
                ErrorLog("流程失败处理异常", ex);
                return false;
            }
        }

        // ── 私有辅助方法 ──

        /// <summary>
        /// 执行准备序列
        /// </summary>
        private async Task ExecutePreparationSequenceAsync()
        {
            try
            {
                InfoLog("执行设备准备序列");

                // 1. 检查设备状态
                if (IsSimulationMode)
                {
                    InfoLog("模拟模式：跳过硬件检查");
                }
                else
                {
                    // 实际模式下的硬件检查
                    if (_serialPort?.IsOpen == true)
                    {
                        // 发送状态查询命令
                        byte[] statusCmd = System.Text.Encoding.GetEncoding("GBK").GetBytes("STATUS?");
                        _serialPort.Write(statusCmd, 0, statusCmd.Length);
                        await Task.Delay(100);
                    }
                }

                // 2. 初始化温度监控
                lock (_stateLock)
                {
                    _currentTemperature = 25.0; // 初始室温
                }

                InfoLog("设备准备序列完成");
            }
            catch (Exception ex)
            {
                ErrorLog("设备准备序列失败", ex);
            }
        }


        /// <summary>
        /// 紧急停止
        /// </summary>
        private async Task EmergencyStopAsync()
        {
            try
            {
                InfoLog("执行紧急停止");

                // 立即停止所有操作
                lock (_stateLock)
                {
                    _isRunning = false;
                    _currentSpeed = 0;
                    _currentFlowRate = 0;
                }

                // 发送紧急停止指令
                if (_serialPort?.IsOpen == true)
                {
                    byte[] emergencyStopCmd = System.Text.Encoding.GetEncoding("GBK").GetBytes("EMERGENCY_STOP");
                    _serialPort.Write(emergencyStopCmd, 0, emergencyStopCmd.Length);
                }

                await Task.Delay(100);
                InfoLog("紧急停止完成");
            }
            catch (Exception ex)
            {
                ErrorLog("紧急停止失败", ex);
            }
        }

        /// <summary>
        /// 记录流程统计信息
        /// </summary>
        private void RecordFlowStatistics(FlowCompletionContext context)
        {
            try
            {
                var stats = new
                {
                    FlowName = context.FlowName,
                    Duration = context.Duration,
                    IsSuccessful = context.IsSuccessful,
                    TotalVolume = _totalVolume,
                    AverageFlowRate = context.Duration.TotalMinutes > 0 ? _totalVolume / context.Duration.TotalMinutes : 0,
                    MaxTemperature = _currentTemperature,
                    CompletionTime = context.CompletionTime
                };

                InfoLog($"流程统计: {System.Text.Json.JsonSerializer.Serialize(stats)}");
            }
            catch (Exception ex)
            {
                ErrorLog("记录统计信息失败", ex);
            }
        }

        /// <summary>
        /// 记录失败统计信息
        /// </summary>
        private void RecordFailureStatistics(FlowFailureContext context)
        {
            try
            {
                var failureStats = new
                {
                    FlowName = context.FlowName,
                    FailedNodeId = context.FailedNodeId,
                    FailedNodeName = context.FailedNodeName,
                    ErrorMessage = context.ErrorMessage,
                    PartialVolume = _totalVolume,
                    PartialDuration = context.Duration,
                    FailureTime = context.CompletionTime
                };

                ErrorLog($"流程失败统计: {System.Text.Json.JsonSerializer.Serialize(failureStats)}");
            }
            catch (Exception ex)
            {
                ErrorLog("记录失败统计失败", ex);
            }
        }

        /// <summary>
        /// 流程后清理
        /// </summary>
        private async Task CleanupAfterFlowAsync()
        {
            try
            {
                InfoLog("执行流程后清理");

                // 1. 清空所有状态
                ClearActiveStates();

                // 2. 重置统计数据
                lock (_stateLock)
                {
                    _totalVolume = 0;
                }

                // 3. 等待一段时间确保所有操作完成
                await Task.Delay(1000);
                //if (!DeviceConnectionConfig.UsePLCMode)
                //{
                //    _serialPort.Close();
                //    _serialPort.Dispose();
                //}
                InfoLog("流程后清理完成");
            }
            catch (Exception ex)
            {
                ErrorLog("流程后清理失败", ex);
            }
        }
    }
}
