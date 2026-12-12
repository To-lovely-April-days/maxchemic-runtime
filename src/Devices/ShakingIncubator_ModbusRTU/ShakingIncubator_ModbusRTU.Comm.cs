// ShakingIncubator_ModbusRTU 的一部分：通信层。整个驱动的说明在 ShakingIncubator_ModbusRTU.cs 里。
using DevicePlugins.Devices;
using MaxChemical.Core;
using MaxChemical.Logging;
using System.Collections.Concurrent;
using System.Collections.ObjectModel;
using System.ComponentModel.Composition;
using System.Diagnostics;

namespace ShakingIncubator_ModbusRTU
{
    public partial class ShakingIncubator_ModbusRTU
    {
        // ── 写 ──

        /// <summary>
        /// 往编辑窗口写一批参数并提交。定值模式与程式模式共用一段代码,
        /// 定值模式只写时/分/温度/速度;程式模式另外写段号/总周期/总段数。
        /// </summary>
        private async Task<DeviceParameters> WriteEditWindowAsync(DeviceParameters? p, bool programMode)
        {
            if (IsSimulationMode) return Success(true);
            var token = CancellationToken.None;
            double temp = RequiredNumber(p, "Temp", -40, 200); ushort speed = RequiredInteger(p, "Speed", 0, 2000);
            ushort hour = RequiredInteger(p, "Hour", 0, 999), minute = RequiredInteger(p, "Minute", 0, 59);
            ushort mode = programMode ? RequiredInteger(p, "Mode", 1, 5) : (ushort)0, seg = programMode ? RequiredInteger(p, "Segment", 1, 100) : (ushort)1;
            ushort cycles = programMode ? RequiredInteger(p, "TotalCycle", 0, 999) : (ushort)0, totalSeg = programMode ? RequiredInteger(p, "TotalSegment", 1, 100) : (ushort)1;
            if (programMode && seg > totalSeg) throw new ArgumentException("要修改的段号不能大于此模式的总段数");
            short tempRaw = checked((short)Math.Round(temp * 10.0, MidpointRounding.AwayFromZero));
            var expected = new ushort[] { cycles, totalSeg, hour, minute, unchecked((ushort)tempRaw), speed };
            var editLock = GetEditWindowLock(); await editLock.WaitAsync(token).ConfigureAwait(false);
            try
            {
                ushort[] state = await ReadRegistersAsync(Regs.TempLoLimit, 22, token).ConfigureAwait(false);
                if (state.Length != 22) throw new InvalidOperationException("未读到设备量程和功能状态,取消参数写入");
                ValidateDeviceRange(tempRaw, (short)state[0], (short)state[1], "温度(×10)"); ValidateDeviceRange(speed, (short)state[2], (short)state[3], "转速");
                ushort[] before = await LoadEditWindowAsync(mode, seg, token).ConfigureAwait(false); if (before.Length != 6) throw new InvalidOperationException("未能装载目标模式/段,取消参数写入");
                if (programMode)
                {
                    if (!await WriteMultipleAsync(Regs.EditMode, new[] { mode, seg, cycles, totalSeg, hour, minute, unchecked((ushort)tempRaw), speed }, token).ConfigureAwait(false)) throw new InvalidOperationException("程式段参数写入未得到有效应答,未提交");
                }
                else if (!await WriteMultipleAsync(Regs.EditHour, new[] { hour, minute, unchecked((ushort)tempRaw), speed }, token).ConfigureAwait(false)) throw new InvalidOperationException("定值参数写入未得到有效应答,未提交");
                if (!await WriteSingleAsync(Regs.EditFlag, 2, token).ConfigureAwait(false)) throw new InvalidOperationException("模式写标志 0x0020=2 未得到有效应答,不能确认设置成功");
                await Task.Delay(GetEditWaitMs(), token).ConfigureAwait(false);
                string mismatch = ""; bool verified = false;
                for (int attempt = 0; attempt < 3; attempt++)
                {
                    ushort[] actual = await LoadEditWindowAsync(mode, seg, token).ConfigureAwait(false); mismatch = DescribeEditMismatch(expected, actual, programMode);
                    if (mismatch.Length == 0) { verified = true; break; }
                    _logger.LogWarning($"[恒温振荡培养箱 2024-01-03] 模式{mode}/段{seg}回读不符({attempt + 1}/3):{mismatch}");
                }
                if (!verified) throw new InvalidOperationException("写入已应答,但重新装载后参数不符,不能确认保存成功:" + mismatch);
                if (!programMode) await VerifyCurrentFixedSettingsAsync(expected, token).ConfigureAwait(false);
                return Success(true);
            }
            finally { editLock.Release(); }
        }

        // ── 通信层 ──

        private byte GetSlaveAddress() => ModbusStation(1);

        private Task<IDeviceTransport> GetTransportAsync()
        {
            var cfg = new SerialPortConfig
            {
                PortName = Parameters.GetValue<string>("串口号") ?? "COM1",
                BaudRate = int.TryParse(Parameters.GetValue<string>("波特率"), out var b) ? b : 9600,
                Parity = Parameters.GetValue<string>("校验位") ?? "None",
                DataBits = int.TryParse(Parameters.GetValue<string>("数据位"), out var d) ? d : 8,
                StopBits = Parameters.GetValue<string>("停止位") ?? "One",
                ReadTimeoutMs = IoTimeoutMs,
                WriteTimeoutMs = IoTimeoutMs,
            };
            return CreateTransportAsync(cfg);
        }

        /// <summary>
        /// 读保持寄存器(0x03)。返回长度为 count 的数组;失败返回空数组。
        ///
        /// 手册规定单次最多 32 个,这里做硬拦截:超了就直接抛,而不是发出去等
        /// 仪器返回一个语焉不详的异常码 —— 越界是调用方的 bug,应该在这里就炸。
        /// </summary>
        private async Task<ushort[]> ReadRegistersAsync(ushort start, ushort count, CancellationToken token)
        {
            if (count is < 1 or > 32)
                throw new ArgumentOutOfRangeException(nameof(count), count, "手册规定每次最多读 32 个地址变量");

            byte[] cmd = BuildReadCmd(start, count);
            return await RetryAsync(async () =>
            {
                var sem = GetInstanceLock();
                await sem.WaitAsync(token).ConfigureAwait(false);
                try
                {
                    byte[] recv = new byte[512];
                    using var transport = await GetTransportAsync().ConfigureAwait(false);
                    int len = await transport.SendAndReceiveAsync(cmd, recv, IoTimeoutMs, token).ConfigureAwait(false);

                    int expectBytes = count * 2;
                    // 站号(1)+功能码(1)+字节数(1)+数据+CRC(2)
                    int expectLen = 5 + expectBytes;

                    if (len < 5)
                    {
                        _logger.LogWarning($"[恒温振荡培养箱] 应答太短:{len} 字节");
                        return Array.Empty<ushort>();
                    }
                    if (recv[0] != GetSlaveAddress())
                    {
                        _logger.LogWarning($"[恒温振荡培养箱] 站号不匹配:期望 {GetSlaveAddress()},实际 {recv[0]}");
                        return Array.Empty<ushort>();
                    }
                    if ((recv[1] & 0x80) != 0)
                    {
                        _logger.LogWarning(
                            $"[恒温振荡培养箱] 读 0x{start:X4}+{count} 被拒,Modbus 异常码 0x{recv[2]:X2}" +
                            (recv[2] == 0x02 ? "(非法地址 —— 这一段里有仪器上不存在的寄存器)" : ""));
                        return Array.Empty<ushort>();
                    }
                    if (recv[1] != 0x03 || len < expectLen || recv[2] != expectBytes)
                    {
                        _logger.LogWarning(
                            $"[恒温振荡培养箱] 应答格式不对:功能码 0x{recv[1]:X2},字节数 {recv[2]},收到 {len} 字节,期望 {expectLen}");
                        return Array.Empty<ushort>();
                    }
                    if (!Crc16Modbus.VerifyPrefix(recv, expectLen))
                    {
                        // 485 上 CRC 错通常是终端电阻/屏蔽地/波特率的问题。不重试:
                        // 同样的线况重试一百次也是错的,但要让人看见它错了。
                        _logger.LogWarning($"[恒温振荡培养箱] 读 0x{start:X4} 应答 CRC 校验失败,丢弃");
                        return Array.Empty<ushort>();
                    }

                    var result = new ushort[count];
                    for (int i = 0; i < count; i++)
                        result[i] = (ushort)(recv[3 + i * 2] << 8 | recv[4 + i * 2]);
                    return result;
                }
                finally { sem.Release(); }
            }, $"读 0x{start:X4}+{count}", token);
        }

        /// <summary>写单个保持寄存器(0x06)。仪器回显原帧,回显对不上算失败。</summary>
        private async Task<bool> WriteSingleAsync(ushort reg, ushort value, CancellationToken token)
        {
            byte[] cmd = BuildWriteSingleCmd(reg, value);
            return await RetryAsync(async () =>
            {
                var sem = GetInstanceLock();
                await sem.WaitAsync(token).ConfigureAwait(false);
                try
                {
                    byte[] recv = new byte[64];
                    using var transport = await GetTransportAsync().ConfigureAwait(false);
                    int len = await transport.SendAndReceiveAsync(cmd, recv, IoTimeoutMs, token).ConfigureAwait(false);

                    if (!ValidateWriteResponse(cmd, recv, len, $"写 0x{reg:X4}={value}")) return false;
                    // 0x06 的正常应答是把请求原样回显。逐字节比对是最省事的成功判据。
                    for (int i = 0; i < 6; i++)
                        if (recv[i] != cmd[i])
                        {
                            _logger.LogWarning($"[恒温振荡培养箱] 写 0x{reg:X4} 回显不一致,第 {i} 字节 {recv[i]:X2} != {cmd[i]:X2}");
                            return false;
                        }
                    return true;
                }
                finally { sem.Release(); }
            }, $"写 0x{reg:X4}={value}", token);
        }

        /// <summary>写多个保持寄存器(0x10)。应答是 站号+0x10+起始地址+数量+CRC。</summary>
        private async Task<bool> WriteMultipleAsync(ushort start, ushort[] values, CancellationToken token)
        {
            if (values == null || values.Length == 0) return false;

            byte[] cmd = BuildWriteMultipleCmd(start, values);
            return await RetryAsync(async () =>
            {
                var sem = GetInstanceLock();
                await sem.WaitAsync(token).ConfigureAwait(false);
                try
                {
                    byte[] recv = new byte[64];
                    using var transport = await GetTransportAsync().ConfigureAwait(false);
                    int len = await transport.SendAndReceiveAsync(cmd, recv, IoTimeoutMs, token).ConfigureAwait(false);

                    if (!ValidateWriteResponse(cmd, recv, len, $"写多个 0x{start:X4}+{values.Length}")) return false;

                    ushort echoStart = (ushort)(recv[2] << 8 | recv[3]);
                    ushort echoCount = (ushort)(recv[4] << 8 | recv[5]);
                    if (echoStart != start || echoCount != values.Length)
                    {
                        _logger.LogWarning(
                            $"[恒温振荡培养箱] 写多个回显不一致:仪器说写了 0x{echoStart:X4}+{echoCount}," +
                            $"我们发的是 0x{start:X4}+{values.Length}");
                        return false;
                    }
                    return true;
                }
                finally { sem.Release(); }
            }, $"写多个 0x{start:X4}+{values.Length}", token);
        }

        private bool ValidateWriteResponse(byte[] request, byte[] response, int length, string what)
        {
            _logger.LogInformation($"[恒温振荡培养箱] {what} TX={Convert.ToHexString(request)} " +
                $"RX={Convert.ToHexString(response, 0, Math.Clamp(length, 0, response.Length))}");
            if (length < 5 || length > response.Length)
            {
                _logger.LogWarning($"[恒温振荡培养箱] {what} 应答长度不对:{length}");
                return false;
            }
            bool exception = response[1] == (byte)(request[1] | 0x80);
            int frameLength = exception ? 5 : 8;
            if (length != frameLength || response[0] != request[0] ||
                !Crc16Modbus.VerifyPrefix(response, frameLength))
            {
                _logger.LogWarning($"[恒温振荡培养箱] {what} 应答站号/长度/CRC 校验失败:" +
                    Convert.ToHexString(response, 0, length));
                return false;
            }
            if (exception)
            {
                _logger.LogWarning($"[恒温振荡培养箱] {what} 被拒,Modbus 异常码 0x{response[2]:X2}");
                return false;
            }
            if (response[1] != request[1])
            {
                _logger.LogWarning($"[恒温振荡培养箱] {what} 功能码不符:0x{response[1]:X2}");
                return false;
            }
            return true;
        }

        /// <summary>
        /// 超时重试。只重试超时 —— 协议错、CRC 错、异常码这些重试没有意义,
        /// 同样的请求还会得到同样的结果,重试只是把故障拖后三秒才暴露。
        /// </summary>
        private async Task<T> RetryAsync<T>(Func<Task<T>> action, string what, CancellationToken token)
        {
            Exception? last = null;
            for (int attempt = 1; attempt <= MaxRetries; attempt++)
            {
                try { return await action().ConfigureAwait(false); }
                catch (TimeoutException ex)
                {
                    last = ex;
                    if (attempt < MaxRetries)
                    {
                        _logger.LogWarning($"[恒温振荡培养箱] {what} 超时(第 {attempt}/{MaxRetries} 次),{RetryDelayMs}ms 后重试");
                        await Task.Delay(RetryDelayMs, token).ConfigureAwait(false);
                    }
                }
            }
            throw new TimeoutException($"{what} 失败,{MaxRetries} 次尝试后仍超时", last);
        }

        private byte[] BuildReadCmd(ushort reg, ushort count) => ModbusRtuFrame.ReadHolding(GetSlaveAddress(), reg, count);

        private byte[] BuildWriteSingleCmd(ushort reg, ushort value)
        {
            byte[] f =
            {
                GetSlaveAddress(), 0x06,
                (byte)(reg >> 8), (byte)(reg & 0xFF),
                (byte)(value >> 8), (byte)(value & 0xFF),
            };
            return Crc16Modbus.AppendCrc(f, 0, f.Length);
        }

        private byte[] BuildWriteMultipleCmd(ushort start, ushort[] values)
        {
            int n = values.Length;
            byte[] f = new byte[7 + n * 2];
            f[0] = GetSlaveAddress();
            f[1] = 0x10;
            f[2] = (byte)(start >> 8);
            f[3] = (byte)(start & 0xFF);
            f[4] = (byte)(n >> 8);
            f[5] = (byte)(n & 0xFF);
            f[6] = (byte)(n * 2);
            for (int i = 0; i < n; i++)
            {
                f[7 + i * 2] = (byte)(values[i] >> 8);
                f[8 + i * 2] = (byte)(values[i] & 0xFF);
            }
            return Crc16Modbus.AppendCrc(f, 0, f.Length);
        }
    }
}
