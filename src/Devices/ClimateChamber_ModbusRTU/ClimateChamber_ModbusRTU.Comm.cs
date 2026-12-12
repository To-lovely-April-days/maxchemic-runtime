// ClimateChamber_ModbusRTU 的一部分：通信层。整个驱动的说明在 ClimateChamber_ModbusRTU.cs 里。
using DevicePlugins.Devices;
using MaxChemical.Core;
using MaxChemical.Logging;
using System.Collections.Concurrent;
using System.Collections.ObjectModel;
using System.ComponentModel.Composition;
using System.Diagnostics;

namespace ClimateChamber_ModbusRTU
{
    public partial class ClimateChamber_ModbusRTU
    {
        // ── 写 ──

        private async Task<DeviceParameters> WriteSegmentAsync(DeviceParameters? p)
        {
            if (IsSimulationMode) return Success(true);

            int seg = (int)(p?.GetNullableValue<double>("Segment") ?? 0);
            double temp = p?.GetNullableValue<double>("Temp") ?? 0;
            ushort time = (ushort)(int)(p?.GetNullableValue<double>("Time") ?? 0);
            double speed = p?.GetNullableValue<double>("Speed") ?? 0;

            ushort a = SegmentBase(seg);
            var token = CancellationToken.None;

            // 文档只支持 06,没有 0x10,所以三条分开发。
            // 三条之间不能插别的写命令 —— 实例锁保证了同一台仪器的 IO 串行,
            // 但锁是每条命令各拿一次的,严格说三条中间仍可能挤进别的写。
            // 这里的取舍:程序段是"人手动编辑"的低频操作,和自动轮询撞车的概率
            // 很低,而把三条包进一把大锁会让轮询卡住,得不偿失。
            bool ok = await WriteSingleAsync(a, Unscale(temp, TempDecimals), token)
                   && await WriteSingleAsync((ushort)(a + 9), time, token)
                   && await WriteSingleAsync((ushort)(a + 10), Unscale(speed, SpeedDecimals), token);

            InfoLog($"写程序段 {seg}(基址 {a}):{temp:F1}℃ / 时间 {time} / 转速 {speed} → {ok}");
            return Success(ok);
        }

        private async Task<DeviceParameters> WriteClockAsync(ushort baseReg, DateTime t)
        {
            if (IsSimulationMode) return Success(true);

            // 顺序:年 月 日 星期 时 分 秒。星期用 DayOfWeek(周日=0),
            // 文档没写星期的编码,这是最常见的一种;仪器若按周一=1,现场会看出来。
            ushort[] vals =
            {
                (ushort)t.Year, (ushort)t.Month, (ushort)t.Day,
                (ushort)(int)t.DayOfWeek,
                (ushort)t.Hour, (ushort)t.Minute, (ushort)t.Second,
            };

            var token = CancellationToken.None;
            for (int i = 0; i < vals.Length; i++)
            {
                if (!await WriteSingleAsync((ushort)(baseReg + i), vals[i], token))
                {
                    ErrorLog($"写时间失败于第 {i + 1} 项(0x{baseReg + i:X4}),前面几项已经写进去了 —— " +
                             "仪器里现在是半套时间,请重发一次");
                    return Success(false);
                }
            }

            InfoLog($"写时间 0x{baseReg:X4}~0x{baseReg + 6:X4} = {t:yyyy/MM/dd HH:mm:ss} 周{(int)t.DayOfWeek}");
            return Success(true);
        }

        // ── 通信层 ──

        private byte GetSlaveAddress() => ModbusStation(3);

        private Task<IDeviceTransport> GetTransportAsync()
        {
            var cfg = new SerialPortConfig
            {
                PortName = Parameters.GetValue<string>("串口号") ?? "COM1",
                BaudRate = int.TryParse(Parameters.GetValue<string>("波特率"), out var b) ? b : 9600,
                Parity = Parameters.GetValue<string>("校验位") ?? "Even",
                DataBits = int.TryParse(Parameters.GetValue<string>("数据位"), out var d) ? d : 8,
                StopBits = Parameters.GetValue<string>("停止位") ?? "One",
                ReadTimeoutMs = IoTimeoutMs,
                WriteTimeoutMs = IoTimeoutMs,
            };
            return CreateTransportAsync(cfg);
        }

        /// <summary>读保持寄存器(0x03)。</summary>
        private Task<ushort[]> ReadHoldingAsync(ushort start, ushort count, CancellationToken token)
            => ReadAsync(start, count, 0x03, token);

        /// <summary>
        /// 读测量值那一块。功能码由"测量值功能码"参数决定(03 或 04)。
        /// 文档在这一点上自相矛盾,见文件抬头第 2 条。
        /// </summary>
        private Task<ushort[]> ReadMeasureAsync(ushort start, ushort count, CancellationToken token)
        {
            byte fc = (Parameters.GetValue<string>("测量值功能码") ?? "03") == "04" ? (byte)0x04 : (byte)0x03;
            return ReadAsync(start, count, fc, token);
        }

        private async Task<ushort[]> ReadAsync(ushort start, ushort count, byte functionCode, CancellationToken token)
        {
            if (count < 1) return Array.Empty<ushort>();

            byte[] cmd = BuildReadCmd(start, count, functionCode);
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
                    int expectLen = 5 + expectBytes;

                    if (len < 5)
                    {
                        _logger.LogWarning($"[人工气候箱] 读 0x{start:X4} 应答太短:{len} 字节");
                        return Array.Empty<ushort>();
                    }
                    if (recv[0] != GetSlaveAddress())
                    {
                        _logger.LogWarning($"[人工气候箱] 站号不匹配:期望 {GetSlaveAddress()},实际 {recv[0]}");
                        return Array.Empty<ushort>();
                    }
                    if ((recv[1] & 0x80) != 0)
                    {
                        // 异常码 02 是这台仪器最常见的一种,而且是"地址不存在"这个
                        // 具体含义(文档明写),值得单独说清楚 —— 上层的分段退化逻辑
                        // 就是靠它触发的。
                        _logger.LogWarning(
                            $"[人工气候箱] 读 0x{start:X4}+{count} 被拒,异常码 0x{recv[2]:X2}" +
                            (recv[2] == 0x02 ? "(非法地址:这一段里有仪器上不存在的寄存器)" : ""));
                        return Array.Empty<ushort>();
                    }
                    if (recv[1] != functionCode || len < expectLen || recv[2] != expectBytes)
                    {
                        _logger.LogWarning(
                            $"[人工气候箱] 应答格式不对:功能码 0x{recv[1]:X2}(期望 0x{functionCode:X2})," +
                            $"字节数 {recv[2]},收到 {len} 字节,期望 {expectLen}");
                        return Array.Empty<ushort>();
                    }
                    if (!Crc16Modbus.VerifyPrefix(recv, expectLen))
                    {
                        _logger.LogWarning($"[人工气候箱] 读 0x{start:X4} 应答 CRC 校验失败,丢弃");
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

        /// <summary>写单个保持寄存器(0x06)。仪器回显原帧。</summary>
        private async Task<bool> WriteSingleAsync(ushort reg, ushort value, CancellationToken token)
        {
            byte[] cmd = BuildWriteCmd(reg, value);
            return await RetryAsync(async () =>
            {
                var sem = GetInstanceLock();
                await sem.WaitAsync(token).ConfigureAwait(false);
                try
                {
                    byte[] recv = new byte[64];
                    using var transport = await GetTransportAsync().ConfigureAwait(false);
                    int len = await transport.SendAndReceiveAsync(cmd, recv, IoTimeoutMs, token).ConfigureAwait(false);

                    if (len < 8) { _logger.LogWarning($"[人工气候箱] 写 0x{reg:X4} 应答太短:{len}"); return false; }
                    if ((recv[1] & 0x80) != 0)
                    {
                        _logger.LogWarning($"[人工气候箱] 写 0x{reg:X4}={value} 被拒,异常码 0x{recv[2]:X2}");
                        return false;
                    }
                    for (int i = 0; i < 6; i++)
                        if (recv[i] != cmd[i])
                        {
                            _logger.LogWarning($"[人工气候箱] 写 0x{reg:X4} 回显不一致,第 {i} 字节 {recv[i]:X2} != {cmd[i]:X2}");
                            return false;
                        }
                    return true;
                }
                finally { sem.Release(); }
            }, $"写 0x{reg:X4}={value}", token);
        }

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
                        _logger.LogWarning($"[人工气候箱] {what} 超时(第 {attempt}/{MaxRetries} 次),{RetryDelayMs}ms 后重试");
                        await Task.Delay(RetryDelayMs, token).ConfigureAwait(false);
                    }
                }
            }
            throw new TimeoutException($"{what} 失败,{MaxRetries} 次尝试后仍超时", last);
        }

        private byte[] BuildReadCmd(ushort reg, ushort count, byte functionCode) => ModbusRtuFrame.Read(GetSlaveAddress(), functionCode, reg, count);

        private byte[] BuildWriteCmd(ushort reg, ushort value) => ModbusRtuFrame.WriteSingle(GetSlaveAddress(), reg, value);
    }
}
