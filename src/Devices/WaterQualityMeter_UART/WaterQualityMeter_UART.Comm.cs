// WaterQualityMeter_UART 的一部分：通信层。整个驱动的说明在 WaterQualityMeter_UART.cs 里。
using DevicePlugins.Devices;
using MaxChemical.Core;
using MaxChemical.Logging;
using System.Buffers.Binary;
using System.Collections.ObjectModel;
using System.ComponentModel.Composition;
using System.Diagnostics;
using System.IO.Ports;
using System.Text;

namespace WaterQualityMeter_UART
{
    public partial class WaterQualityMeter_UART
    {
        // ── 串口往返 ──

        /// <summary>
        /// 一次"发命令 → 等应答"的核心,同步阻塞,**只能在 Task.Run 里调**。
        /// 每次尝试先清接收缓冲再发,然后在 timeoutMs 内持续收字节、拆帧,
        /// 直到拿到 to_cmd 等于本命令的应答;别的应答(上一轮超时后迟到的)丢弃。
        /// 尝试 attempts 次都没有就返回 null。
        /// </summary>
        private WqResponse? TransactCore(byte cmd, byte[]? param, int timeoutMs, int attempts)
        {
            var frame = WqProtocol.BuildCommand(cmd, param ?? Array.Empty<byte>());
            var buf = new byte[512];
            var chunk = new byte[256];

            for (int attempt = 1; attempt <= attempts; attempt++)
            {
                SerialPort? port;
                lock (_portLock) port = _port;
                if (port is null || !port.IsOpen) return null;

                try
                {
                    port.DiscardInBuffer();
                    port.Write(frame, 0, frame.Length);
                }
                catch (Exception ex)
                {
                    _logger.LogError(ex, $"{Tag} 发送 {WqCmd.Name(cmd)} 失败");
                    return null;
                }

                int len = 0;
                long deadline = Environment.TickCount64 + timeoutMs;
                while (Environment.TickCount64 < deadline)
                {
                    int read;
                    try
                    {
                        read = port.Read(chunk, 0, chunk.Length);
                    }
                    catch (TimeoutException)
                    {
                        continue;                       // 这 50ms 里没字节,再等
                    }
                    catch (Exception ex)
                    {
                        _logger.LogWarning($"{Tag} 串口读取中断:{ex.Message}");
                        return null;
                    }
                    if (read <= 0) continue;

                    NoteRaw(chunk, read);

                    if (len + read > buf.Length)
                    {
                        // 应答最长 62 字节,装不下只能是垃圾,清掉重来
                        len = 0;
                        if (read > buf.Length) continue;
                    }
                    Buffer.BlockCopy(chunk, 0, buf, len, read);
                    len += read;

                    int offset = 0;
                    while (offset < len)
                    {
                        if (!WqProtocol.TryReadFrame(buf, offset, len - offset, out var resp, out int consumed))
                        {
                            if (consumed == 0) break;   // 帧没收全,等下一批字节
                            offset += consumed;         // 重同步
                            continue;
                        }

                        offset += consumed;
                        if (resp!.ToCmd == cmd) return resp;

                        _logger.LogWarning($"{Tag} 收到 {WqCmd.Name(resp.ToCmd)} 的迟到应答,正在等 {WqCmd.Name(cmd)},丢弃");
                    }

                    if (offset > 0)
                    {
                        len -= offset;
                        if (len > 0) Buffer.BlockCopy(buf, offset, buf, 0, len);
                    }
                }

                if (attempt < attempts)
                    _logger.LogWarning($"{Tag} {WqCmd.Name(cmd)} 第 {attempt} 次无应答({timeoutMs}ms),重发");
            }

            return null;
        }

        /// <summary>
        /// 串行化的串口往返。整轮重发都无应答时,按文档"未联机则静默丢弃"的规则,
        /// 补一次联机再试最后一次 —— 仪器被人关机重开、USB 掉过一次都会走到这里,
        /// 不用人工重连。
        /// </summary>
        private async Task<WqResponse?> TransactAsync(byte cmd, byte[]? param = null, bool rehandshake = true)
        {
            await _io.WaitAsync().ConfigureAwait(false);
            try
            {
                var resp = await Task.Run(() => TransactCore(cmd, param, ResponseTimeoutMs, CommandRetries))
                                     .ConfigureAwait(false);

                if (resp is null && rehandshake && cmd != WqCmd.Connect)
                {
                    _logger.LogWarning($"{Tag} {WqCmd.Name(cmd)} 连续 {CommandRetries} 次无应答,怀疑联机状态丢失,补一次联机再试");
                    var hs = await Task.Run(() => TransactCore(WqCmd.Connect, null, ResponseTimeoutMs, 1))
                                       .ConfigureAwait(false);
                    if (hs is { Ok: true })
                    {
                        try { _info = WqProtocol.ParseDeviceInfo(hs.Param); } catch (Exception ex) { _logger.LogWarning($"{Tag} 设备信息读回来了但解析不了（型号、已启用的模式会是空的）：{ex.Message}"); }
                        _logger.LogInformation($"{Tag} 重新联机成功,已启用模式={_info?.EnabledModesText}");
                        resp = await Task.Run(() => TransactCore(cmd, param, ResponseTimeoutMs, 1))
                                         .ConfigureAwait(false);
                    }
                }

                if (resp is not null) Volatile.Write(ref _lastOkTicks, DateTime.UtcNow.Ticks);
                return resp;
            }
            finally
            {
                _io.Release();
            }
        }

        private bool WriteRaw(byte[] frame)
        {
            try
            {
                lock (_portLock)
                {
                    if (_port is null || !_port.IsOpen) return false;
                    _port.Write(frame, 0, frame.Length);
                }
                return true;
            }
            catch (Exception ex)
            {
                _logger.LogError(ex, $"{Tag} 串口写入失败");
                return false;
            }
        }

        private void NoteRaw(byte[] chunk, int read)
        {
            lock (_rawLock)
            {
                _rawTotal += read;
                int room = _rawPeek.Length - _rawPeekLen;
                if (room > 0)
                {
                    int n = Math.Min(room, read);
                    Buffer.BlockCopy(chunk, 0, _rawPeek, _rawPeekLen, n);
                    _rawPeekLen += n;
                }
            }
        }

        /// <summary>读设置整包并缓存。失败返回 null,不抛。</summary>
        private async Task<WqSetting?> FetchSettingAsync()
        {
            var resp = await TransactAsync(WqCmd.GetSetting).ConfigureAwait(false);
            if (resp is null || !resp.Ok)
            {
                _logger.LogWarning($"{Tag} 读设置失败:{(resp is null ? "无应答" : WqResult.Name(resp.Result))}");
                return null;
            }

            try
            {
                var s = WqProtocol.ParseSetting(resp.Param);
                if (!s.TempFieldsConsistent)
                    _logger.LogWarning($"{Tag} 读回的三个手动温补字段不一致,按 ph_temp 为准(文档说读取时应相同)");
                _setting = s;
                return s;
            }
            catch (Exception ex)
            {
                _logger.LogWarning($"{Tag} 设置包解析失败:{ex.Message},原始:{WqProtocol.Hex(resp.Param)}");
                return null;
            }
        }

        private async Task<DeviceParameters> WriteSettingAsync(string name, DeviceParameters? input,
                                                               double min, double max, Action<WqSetting, double> apply)
        {
            var output = new DeviceParameters { Variables = BuildAckOutputs() };

            double v = input?.GetNullableValue<double>("TargetValue") ?? double.NaN;
            if (double.IsNaN(v) || v < min || v > max)
            {
                output.SetValue("Success", false);
                output.SetValue("Message", $"{name}:参数 {v} 超出范围 {min}~{max},未下发");
                return output;
            }

            if (IsSimulationMode)
            {
                apply(_simSetting, v);
                output.SetValue("Success", true);
                output.SetValue("Message", "模拟模式,已记录");
                return output;
            }

            // 读-改-写。不用缓存的旧包做底,总是先读回当前值:仪器面板上也能改设置,
            // 拿旧包整包写回会把别人刚在面板上改的项冲掉。
            var cur = await FetchSettingAsync().ConfigureAwait(false);
            if (cur is null)
            {
                output.SetValue("Success", false);
                output.SetValue("Message", $"{name}:读取当前设置失败,未写入");
                return output;
            }

            var next = cur.Clone();
            apply(next, v);

            var resp = await TransactAsync(WqCmd.SetSetting, next.ToBytes()).ConfigureAwait(false);
            if (resp is null)
            {
                output.SetValue("Success", false);
                output.SetValue("Message", $"{name}:写设置无应答");
                return output;
            }
            if (!resp.Ok)
            {
                output.SetValue("Success", false);
                output.SetValue("Message", $"{name}:仪器返回 {WqResult.Name(resp.Result)}");
                return output;
            }

            _setting = next;

            // 回读确认。仪器写成功后立即存 Flash 并刷新界面,回读是让缓存与仪器一致,
            // 也顺带把"仪器实际收下的值"(比如背光被夹到有效范围)拿回来。
            var back = await FetchSettingAsync().ConfigureAwait(false);
            if (back is not null) _setting = back;

            _logger.LogInformation($"{Tag} {name} = {v} 已写入");
            output.SetValue("Success", true);
            output.SetValue("Message", $"{name} 已写入");
            return output;
        }
    }
}
