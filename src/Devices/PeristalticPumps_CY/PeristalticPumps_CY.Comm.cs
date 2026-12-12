// PeristalticPumps_CY 的一部分：通信层。整个驱动的说明在 PeristalticPumps_CY.cs 里。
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
        /// <summary>
        /// 发送命令并等待响应（线程安全版本）
        /// </summary>
        private async Task<string> SendCommandAndWaitResponseAsync(string command, int timeoutMs = 5000)
        {
            if (IsSimulationMode)
            {
                // 模拟模式下也要有一点延时，模拟真实通信
                await Task.Delay(new Random().Next(50, 200));
                return GenerateSimulatedResponse(command);
            }

            if (_serialPort?.IsOpen != true)
            {
                throw new InvalidOperationException("串口未连接");
            }

            // *** 关键：只对串口通信加锁，保证数据包完整性 ***
            await _serialPortSemaphore.WaitAsync(timeoutMs);

            try
            {
                DebugLog($"[串口通信] 开始发送命令: {command}");

                // 清空接收缓冲区，避免上次的残留数据
                lock (_serialLock)
                {
                    try
                    {
                        _serialPort.DiscardInBuffer();
                        _serialPort.DiscardOutBuffer();
                    }
                    catch (Exception ex)
                    {
                        WarnLog($"清空串口缓冲区失败: {ex.Message}");
                    }
                }

                // 短暂等待确保缓冲区清空
                await Task.Delay(50);

                // 发送命令
                await SendCommandAsync(command);

                // 等待响应
                var response = await WaitForResponseAsync(timeoutMs);

                DebugLog($"[串口通信] 命令响应完成: {command} -> {response}");
                return response;
            }
            finally
            {
                // *** 立即释放串口锁，允许其他命令使用串口 ***
                _serialPortSemaphore.Release();
                DebugLog($"[串口通信] 释放串口锁: {command}");
            }
        }
        /// <summary>
        /// 生成模拟响应
        /// </summary>
        private string GenerateSimulatedResponse(string command)
        {
            return command switch
            {
                "获取温度指令" => $"TEMP:{25.0 + new Random().NextDouble() * 10:F1}",
                "获取流量指令" => $"FLOW:{_currentFlowRate:F2}",
                "获取压力指令" => $"PRESSURE:{_currentPressure:F1}",
                "开启指令" => "START:OK",
                "关闭指令" => "STOP:OK",
                _ => "OK"
            };
        }
        /// <summary>
        /// 发送命令（不等待响应）
        /// </summary>
        private async Task SendCommandAsync(string command)
        {
            await Task.Run(() =>
            {
                lock (_serialLock)
                {
                    try
                    {
                        byte[] data = System.Text.Encoding.GetEncoding("GBK").GetBytes(command + "\r\n");
                        _serialPort.Write(data, 0, data.Length);
                        _serialPort.BaseStream.Flush();

                        DebugLog($"[串口发送] {command} ({data.Length} bytes)");
                    }
                    catch (Exception ex)
                    {
                        throw new InvalidOperationException($"发送命令失败: {ex.Message}", ex);
                    }
                }
            });
        }

        /// <summary>
        /// 等待串口响应（改进版本）
        /// </summary>
        private async Task<string> WaitForResponseAsync(int timeoutMs)
        {
            var startTime = DateTime.Now;
            var response = new StringBuilder();
            var lastDataTime = DateTime.Now;
            const int NO_DATA_TIMEOUT = 500; // 500ms内没有新数据认为接收完成

            while ((DateTime.Now - startTime).TotalMilliseconds < timeoutMs)
            {
                try
                {
                    bool hasNewData = false;

                    lock (_serialLock)
                    {
                        if (_serialPort?.IsOpen == true && _serialPort.BytesToRead > 0)
                        {
                            string newData = _serialPort.ReadExisting();
                            response.Append(newData);
                            lastDataTime = DateTime.Now;
                            hasNewData = true;

                            DebugLog($"[串口接收] 数据片段: '{newData}' (累计长度: {response.Length})");
                        }
                    }

                    // 检查是否接收到完整响应
                    var responseStr = response.ToString();
                    if (IsCompleteResponse(responseStr))
                    {
                        var finalResponse = CleanupResponse(responseStr);
                        DebugLog($"[串口接收] 完整响应: '{finalResponse}'");
                        return finalResponse;
                    }

                    // 如果有数据但不完整，继续等待
                    if (hasNewData)
                    {
                        await Task.Delay(50);
                        continue;
                    }

                    // 如果一段时间没有新数据且有部分数据，可能接收完成
                    if (response.Length > 0 && (DateTime.Now - lastDataTime).TotalMilliseconds > NO_DATA_TIMEOUT)
                    {
                        var partialResponse = CleanupResponse(responseStr);
                        WarnLog($"[串口接收] 可能完成（超时）: '{partialResponse}'");
                        return partialResponse;
                    }

                    await Task.Delay(50);
                }
                catch (Exception ex)
                {
                    throw new InvalidOperationException($"读取响应失败: {ex.Message}", ex);
                }
            }

            var timeoutResponse = response.ToString();
            throw new TimeoutException($"等待响应超时({timeoutMs}ms)，已接收: '{timeoutResponse}'");
        }

        /// <summary>
        /// 判断是否为完整响应
        /// </summary>
        private bool IsCompleteResponse(string response)
        {
            if (string.IsNullOrEmpty(response))
                return false;

            // 方案1：检查结束符
            if (response.Contains(RESPONSE_DELIMITER) || response.Contains("\n") || response.Contains("\r"))
            {
                return true;
            }

            // 方案2：检查特定格式的完整性
            if (response.Contains("TEMP:") && response.Length >= 8) // 例如 "TEMP:25.6"
            {
                return true;
            }

            // 方案3：纯数字格式，检查是否包含小数点和足够长度
            if (response.Length >= 4 &&
                System.Text.RegularExpressions.Regex.IsMatch(response, @"^\d+\.?\d*$"))
            {
                return true;
            }

            // 方案4：包含温度单位
            if (response.Contains("°C") || response.Contains("℃"))
            {
                return true;
            }

            // 方案5：长度限制，防止无限等待
            if (response.Length >= MAX_RESPONSE_LENGTH)
            {
                WarnLog($"响应长度达到最大限制({MAX_RESPONSE_LENGTH})，强制认为完整");
                return true;
            }

            return false;
        }

        /// <summary>
        /// 清理响应数据
        /// </summary>
        private string CleanupResponse(string response)
        {
            if (string.IsNullOrEmpty(response))
                return string.Empty;

            // 移除常见的控制字符和空白
            var cleaned = response
                .Replace("\r", "")
                .Replace("\n", "")
                .Trim();

            // 如果有多个响应粘连，尝试提取第一个有效响应
            if (cleaned.Contains("TEMP:"))
            {
                var tempIndex = cleaned.IndexOf("TEMP:");
                var tempMatch = System.Text.RegularExpressions.Regex.Match(
                    cleaned.Substring(tempIndex), @"TEMP:[\d\.\-]+");
                if (tempMatch.Success)
                {
                    return tempMatch.Value;
                }
            }

            return cleaned;
        }

        /// <summary>
        /// 从设备响应中解析温度值（改进版本）
        /// </summary>
        private double ParseTemperatureFromResponse(string response)
        {
            if (string.IsNullOrWhiteSpace(response))
            {
                throw new InvalidOperationException("设备响应为空");
            }

            try
            {
                response = response.Trim();
                InfoLog($"解析温度响应: '{response}'");

                // 处理粘包情况：如果包含多个响应，提取最后一个有效的
                var responses = SplitMultipleResponses(response); // 确保这里返回List<string>

                // *** 修正：确保 responses 是可枚举的 ***
                if (responses != null && responses.Any())
                {
                    // 从最后一个开始尝试
                    for (int i = responses.Count - 1; i >= 0; i--)
                    {
                        if (TryParseTemperature(responses[i], out double temperature))
                        {
                            InfoLog($"成功解析温度: {temperature}°C (来源: '{responses[i]}')");
                            return temperature;
                        }
                    }
                }

                throw new FormatException($"无法从任何响应中解析温度值: '{response}'");
            }
            catch (Exception ex)
            {
                throw new InvalidOperationException($"解析温度响应失败: {ex.Message}, 响应内容: '{response}'", ex);
            }
        }

        /// <summary>
        /// 分割可能粘连的多个响应
        /// </summary>
        private List<string> SplitMultipleResponses(string response)
        {
            var responses = new List<string>();

            // 方案1：按换行符分割
            var lines = response.Split(new[] { '\r', '\n' }, StringSplitOptions.RemoveEmptyEntries);
            responses.AddRange(lines);

            // 方案2：按TEMP:分割
            if (response.Contains("TEMP:"))
            {
                var tempParts = response.Split(new[] { "TEMP:" }, StringSplitOptions.RemoveEmptyEntries);
                for (int i = 1; i < tempParts.Length; i++) // 跳过第一个空元素
                {
                    responses.Add("TEMP:" + tempParts[i]);
                }
            }

            // 如果没有分割出任何内容，返回原始响应
            if (!responses.Any())
            {
                responses.Add(response);
            }

            return responses.Where(r => !string.IsNullOrWhiteSpace(r)).ToList();
        }

        /// <summary>
        /// 尝试解析单个温度值
        /// </summary>
        private bool TryParseTemperature(string singleResponse, out double temperature)
        {
            temperature = 0;

            if (string.IsNullOrWhiteSpace(singleResponse))
                return false;

            singleResponse = singleResponse.Trim();

            try
            {
                // 方案1: TEMP:25.6 格式
                if (singleResponse.StartsWith("TEMP:", StringComparison.OrdinalIgnoreCase))
                {
                    var tempStr = singleResponse.Substring(5).Trim();
                    // 提取数字部分
                    var match = System.Text.RegularExpressions.Regex.Match(tempStr, @"[-+]?\d*\.?\d+");
                    if (match.Success && double.TryParse(match.Value, NumberStyles.Float, CultureInfo.InvariantCulture, out temperature))
                    {
                        return true;
                    }
                }

                // 方案2: 25.6°C 或 25.6℃ 格式
                if (singleResponse.Contains("°C") || singleResponse.Contains("℃"))
                {
                    var match = System.Text.RegularExpressions.Regex.Match(singleResponse, @"[-+]?\d*\.?\d+");
                    if (match.Success && double.TryParse(match.Value, NumberStyles.Float, CultureInfo.InvariantCulture, out temperature))
                    {
                        return true;
                    }
                }

                // 方案3: 纯数字格式
                var numberMatch = System.Text.RegularExpressions.Regex.Match(singleResponse, @"^[-+]?\d*\.?\d+$");
                if (numberMatch.Success && double.TryParse(numberMatch.Value, NumberStyles.Float, CultureInfo.InvariantCulture, out temperature))
                {
                    return true;
                }

                return false;
            }
            catch
            {
                return false;
            }
        }
    }
}
