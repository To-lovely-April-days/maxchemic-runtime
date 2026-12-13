// PeristalticPumpLC_ModbusRTU 的一部分：通信层。整个驱动的说明在 PeristalticPumpLC_ModbusRTU.cs 里。
using DevicePlugins.Devices;
using MaxChemical.Core;
using MaxChemical.Logging;
using System.Collections.Concurrent;
using System.Collections.ObjectModel;
using System.ComponentModel.Composition;
using System.Diagnostics;

namespace PeristalticPumpLC_ModbusRTU
{
    public partial class PeristalticPumpLC_ModbusRTU
    {
        // ── 写(带回读) ──

        /// <summary>写单个寄存器并回读比对。写前保证 485 使能。</summary>
        private async Task<bool> WriteSingleVerifiedAsync(ushort reg, ushort value, string what, CancellationToken token)
        {
            if (!await EnsureRs485Async(token)) return false;
            if (!await WriteSingleAsync(reg, value, token)) return false;
            var r = await ReadHoldingAsync(reg, 1, token);
            if (r.Length == 1 && r[0] == value) return true;
            _logger.LogWarning($"{Tag} {what} 写 {value} 后回读为 {(r.Length == 1 ? r[0].ToString() : "无")},不一致。泵可能正在校准,或值超出允许范围");
            return false;
        }

        /// <summary>
        /// 写"加 0x8000"类寄存器(泵头 / 泵管 / 模式):发 0x8000+code,回读期望 code+readOffset。
        /// </summary>
        private async Task<bool> WriteFlaggedVerifiedAsync(ushort reg, ushort code, int readOffset, string what, CancellationToken token)
        {
            if (!await EnsureRs485Async(token)) return false;
            if (!await WriteSingleAsync(reg, (ushort)(Regs.WriteFlag | code), token)) return false;

            var r = await ReadHoldingAsync(reg, 1, token);
            if (r.Length != 1) return false;

            int got = r[0] & 0x7FFF;
            if (got == code + readOffset) return true;

            // 手册里"读值 = 编号 + 1"这条本身就存疑(见文件抬头),回读差 1 时只告警不判失败,
            // 差得更多才是真的没写进去。
            if (readOffset != 0 && got == code)
            {
                _logger.LogWarning($"{Tag} {what} 写 {code} 后回读 {got}:与手册'读值加 1'的说法差 1,按已写入处理;若现场确认无偏移,请把 HeadReadOffset 改为 0");
                return true;
            }

            _logger.LogWarning($"{Tag} {what} 写 {code} 后回读 {got},不一致");
            return false;
        }

        /// <summary>写 float(两个寄存器,0x10)并回读。返回 (回显是否成功, 回读是否一致, 回读值)。</summary>
        private async Task<(bool ok, bool verified, double back)> WriteFloatVerifiedAsync(ushort start, float value, string what, CancellationToken token)
        {
            if (!await WriteMultipleAsync(start, Split(value), token)) return (false, false, double.NaN);

            var r = await ReadHoldingAsync(start, 2, token);
            if (r.Length < 2) return (true, false, double.NaN);

            double back = F(r, 0);
            double tol = Math.Max(1e-4, Math.Abs(value) * FloatTolerance);
            bool verified = Math.Abs(back - value) <= tol;
            if (!verified)
                _logger.LogWarning($"{Tag} {what} 写 {value:G6} 后回读 {back:G6},不一致");
            return (true, verified, back);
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

        /// <summary>一次请求-应答,校验站号 / 异常位 / 帧长 / CRC,返回整帧;格式错不重试,只有超时才重试。</summary>
        private async Task<byte[]?> ExchangeAsync(byte[] cmd, string what, CancellationToken token)
        {
            return await RetryAsync(async () =>
            {
                var sem = GetInstanceLock();
                await sem.WaitAsync(token).ConfigureAwait(false);
                try
                {
                    byte[] recv = new byte[512];
                    using var transport = await GetTransportAsync().ConfigureAwait(false);
                    int len = await transport.SendAndReceiveAsync(cmd, recv, IoTimeoutMs, token).ConfigureAwait(false);

                    if (len < 5) { _logger.LogWarning($"{Tag} {what} 应答太短:{len} 字节"); return null; }
                    if (recv[0] != GetSlaveAddress())
                    {
                        _logger.LogWarning($"{Tag} {what} 站号不匹配:期望 {GetSlaveAddress()},实际 {recv[0]}");
                        return null;
                    }
                    if ((recv[1] & 0x80) != 0)
                    {
                        _logger.LogWarning($"{Tag} {what} 被拒,Modbus 异常码 0x{recv[2]:X2}" +
                                           (recv[2] == 0x02 ? "(非法地址)" : recv[2] == 0x03 ? "(非法数据值)" : ""));
                        return null;
                    }

                    int frameLen = recv[1] switch
                    {
                        0x03 => 5 + recv[2],
                        0x06 or 0x10 => 8,
                        _ => -1,
                    };
                    if (frameLen < 0 || len < frameLen)
                    {
                        _logger.LogWarning($"{Tag} {what} 应答格式不对:功能码 0x{recv[1]:X2},收到 {len} 字节,期望 {frameLen}");
                        return null;
                    }
                    if (!Crc16Modbus.VerifyPrefix(recv, frameLen))
                    {
                        _logger.LogWarning($"{Tag} {what} 应答 CRC 校验失败,丢弃");
                        return null;
                    }

                    var frame = new byte[frameLen];
                    Buffer.BlockCopy(recv, 0, frame, 0, frameLen);
                    return frame;
                }
                finally { sem.Release(); }
            }, what, token);
        }

        /// <summary>读保持寄存器(0x03)。失败返回空数组。</summary>
        private async Task<ushort[]> ReadHoldingAsync(ushort start, ushort count, CancellationToken token)
        {
            var frame = await ExchangeAsync(BuildFrame(0x03, start, count), $"读 {start}+{count}", token);
            if (frame is null || frame[1] != 0x03 || frame[2] != count * 2) return Array.Empty<ushort>();
            var r = new ushort[count];
            for (int i = 0; i < count; i++)
                r[i] = (ushort)(frame[3 + i * 2] << 8 | frame[4 + i * 2]);
            return r;
        }

        /// <summary>写单个保持寄存器(0x06)。泵回显原帧。</summary>
        private async Task<bool> WriteSingleAsync(ushort reg, ushort value, CancellationToken token)
        {
            byte[] cmd = BuildFrame(0x06, reg, value);
            var frame = await ExchangeAsync(cmd, $"写 {reg}=0x{value:X4}", token);
            if (frame is null) return false;
            for (int i = 0; i < 6; i++)
                if (frame[i] != cmd[i])
                {
                    _logger.LogWarning($"{Tag} 写 {reg} 回显不一致,第 {i} 字节 {frame[i]:X2} != {cmd[i]:X2}");
                    return false;
                }
            return true;
        }

        /// <summary>写多个保持寄存器(0x10)。</summary>
        private async Task<bool> WriteMultipleAsync(ushort start, ushort[] values, CancellationToken token)
        {
            int n = values.Length;
            byte[] f = new byte[7 + n * 2];
            f[0] = GetSlaveAddress();
            f[1] = 0x10;
            f[2] = (byte)(start >> 8); f[3] = (byte)(start & 0xFF);
            f[4] = (byte)(n >> 8); f[5] = (byte)(n & 0xFF);
            f[6] = (byte)(n * 2);
            for (int i = 0; i < n; i++)
            {
                f[7 + i * 2] = (byte)(values[i] >> 8);
                f[8 + i * 2] = (byte)(values[i] & 0xFF);
            }
            byte[] cmd = Crc16Modbus.AppendCrc(f, 0, f.Length);

            var frame = await ExchangeAsync(cmd, $"写多个 {start}+{n}", token);
            if (frame is null || frame[1] != 0x10) return false;
            ushort echoStart = (ushort)(frame[2] << 8 | frame[3]);
            ushort echoCount = (ushort)(frame[4] << 8 | frame[5]);
            if (echoStart != start || echoCount != n)
            {
                _logger.LogWarning($"{Tag} 写多个回显不一致:泵说写了 {echoStart}+{echoCount},我们发的是 {start}+{n}");
                return false;
            }
            return true;
        }

        private byte[] BuildFrame(byte fc, ushort a, ushort b)
        {
            byte[] f =
            {
                GetSlaveAddress(), fc,
                (byte)(a >> 8), (byte)(a & 0xFF),
                (byte)(b >> 8), (byte)(b & 0xFF),
            };
            return Crc16Modbus.AppendCrc(f, 0, f.Length);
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
                        _logger.LogWarning($"{Tag} {what} 超时(第 {attempt}/{MaxRetries} 次),{RetryDelayMs}ms 后重试");
                        await Task.Delay(RetryDelayMs, token).ConfigureAwait(false);
                    }
                }
            }
            throw new TimeoutException($"{what} 失败,{MaxRetries} 次尝试后仍超时", last);
        }

        /// <summary>两个寄存器 → float,高字在前(手册示例 6 mL/min = 40 C0 00 00)。</summary>
        private static float F(ushort[] r, int i) => BitConverter.Int32BitsToSingle(r[i] << 16 | r[i + 1]);

        private static ushort[] Split(float v)
        {
            int bits = BitConverter.SingleToInt32Bits(v);
            return new[] { (ushort)(bits >> 16 & 0xFFFF), (ushort)(bits & 0xFFFF) };
        }
    }
}
