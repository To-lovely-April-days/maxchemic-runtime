// Chiller_ModbusRTU 的一部分：通信层。整个驱动的说明在 ChilLer_ModbusRtu.cs 里。
using DevicePlugins.Devices;
using MaxChemical.Core;
using MaxChemical.Logging;
using System.Collections.Concurrent;
using System.Collections.ObjectModel;
using System.ComponentModel.Composition;
using System.Diagnostics;

namespace Chiller_ModbusRTU
{
    public partial class Chiller_ModbusRTU
    {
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
        /// 文档没写单次读取上限,这里按 Modbus 惯例 125 个寄存器做硬拦截。
        /// </summary>
        /// <summary>
        /// 读寄存器(0x03/0x04)。quiet=true 时失败只静默返回空数组不写警告日志,
        /// 供「该地址真机上可能不存在」的逐寄存器参数读取使用。
        /// </summary>
        private async Task<ushort[]> ReadRegistersAsync(ushort start, ushort count, CancellationToken token, bool quiet = false)
        {
            if (count is < 1 or > 125)
                throw new ArgumentOutOfRangeException(nameof(count), count, "单次读取寄存器数应为 1~125");

            byte[] cmd = BuildReadCmd(start, count);
            return await RetryAsync(async () =>
            {
                var sem = GetInstanceLock();
                await sem.WaitAsync(token).ConfigureAwait(false);
                try
                {
                    byte expectedFuncCode =(start < 0x0200) ? (byte)0x04 : (byte)0x03;
                    byte[] recv = new byte[512];
                    using var transport = await GetTransportAsync().ConfigureAwait(false);
                    int len = await transport.SendAndReceiveAsync(cmd, recv, IoTimeoutMs, token).ConfigureAwait(false);

                    int expectBytes = count * 2;
                    int expectLen = 5 + expectBytes; // 站号1+功能码1+字节数1+数据+CRC2

                    if (len < 5) { if (!quiet) _logger.LogWarning($"[冷水机] 应答太短:{len} 字节"); return Array.Empty<ushort>(); }
                    if (recv[0] != GetSlaveAddress())
                    {
                        if (!quiet) _logger.LogWarning($"[冷水机] 站号不匹配:期望 {GetSlaveAddress()},实际 {recv[0]}");
                        return Array.Empty<ushort>();
                    }
                    if ((recv[1] & 0x80) != 0)
                    {
                        if (!quiet)
                            _logger.LogWarning(
                                $"[冷水机] 读 0x{start:X4}+{count} 被拒,Modbus 异常码 0x{recv[2]:X2}" +
                                (recv[2] == 0x02 ? "(非法地址 —— 这一段里有仪器上不存在的寄存器)" : ""));
                        return Array.Empty<ushort>();
                    }
                    if (recv[1] != expectedFuncCode || len < expectLen || recv[2] != expectBytes)
                    {
                        if (!quiet)
                            _logger.LogWarning(
                                $"[冷水机] 应答格式不对:功能码 0x{recv[1]:X2},字节数 {recv[2]},收到 {len} 字节,期望 {expectLen}");
                        return Array.Empty<ushort>();
                    }
                    if (!Crc16Modbus.VerifyPrefix(recv, expectLen))
                    {
                        if (!quiet) _logger.LogWarning($"[冷水机] 读 0x{start:X4} 应答 CRC 校验失败,丢弃");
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
                    for (int i = 0; i < 6; i++)
                        if (recv[i] != cmd[i])
                        {
                            _logger.LogWarning($"[冷水机] 写 0x{reg:X4} 回显不一致,第 {i} 字节 {recv[i]:X2} != {cmd[i]:X2}");
                            return false;
                        }
                    return true;
                }
                finally { sem.Release(); }
            }, $"写 0x{reg:X4}={value}", token);
        }

        /// <summary>写单个线圈(0x05)。0xFF00 有效 / 0x0000 无效。</summary>
        private async Task<bool> WriteSingleCoilAsync(ushort addr, bool on, CancellationToken token)
        {
            byte[] cmd = BuildWriteCoilCmd(addr, on);
            return await RetryAsync(async () =>
            {
                var sem = GetInstanceLock();
                await sem.WaitAsync(token).ConfigureAwait(false);
                try
                {
                    byte[] recv = new byte[64];
                    using var transport = await GetTransportAsync().ConfigureAwait(false);
                    int len = await transport.SendAndReceiveAsync(cmd, recv, IoTimeoutMs, token).ConfigureAwait(false);

                    if (!ValidateWriteResponse(cmd, recv, len, $"写线圈 0x{addr:X4}={(on ? "ON" : "OFF")}")) return false;
                    for (int i = 0; i < 6; i++)
                        if (recv[i] != cmd[i])
                        {
                            _logger.LogWarning($"[冷水机] 写线圈 0x{addr:X4} 回显不一致,第 {i} 字节 {recv[i]:X2} != {cmd[i]:X2}");
                            return false;
                        }
                    return true;
                }
                finally { sem.Release(); }
            }, $"写线圈 0x{addr:X4}", token);
        }
        private bool ValidateWriteResponse(byte[] request, byte[] response, int length, string what)
        {
            _logger.LogInformation($"[冷水机] {what} TX={Convert.ToHexString(request)} " +
                $"RX={Convert.ToHexString(response, 0, Math.Clamp(length, 0, response.Length))}");
            if (length < 5 || length > response.Length)
            {
                _logger.LogWarning($"[冷水机] {what} 应答长度不对:{length}");
                return false;
            }
            bool exception = response[1] == (byte)(request[1] | 0x80);
            int frameLength = exception ? 5 : 8;
            if (length != frameLength || response[0] != request[0] ||
                !Crc16Modbus.VerifyPrefix(response, frameLength))
            {
                _logger.LogWarning($"[冷水机] {what} 应答站号/长度/CRC 校验失败:" +
                    Convert.ToHexString(response, 0, length));
                return false;
            }
            if (exception)
            {
                _logger.LogWarning($"[冷水机] {what} 被拒,Modbus 异常码 0x{response[2]:X2}");
                return false;
            }
            if (response[1] != request[1])
            {
                _logger.LogWarning($"[冷水机] {what} 功能码不符:0x{response[1]:X2}");
                return false;
            }
            return true;
        }

        /// <summary>
        /// 超时重试。只重试超时 —— 协议错、CRC 错、异常码这些重试没有意义。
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
                        _logger.LogWarning($"[冷水机] {what} 超时(第 {attempt}/{MaxRetries} 次),{RetryDelayMs}ms 后重试");
                        await Task.Delay(RetryDelayMs, token).ConfigureAwait(false);
                    }
                }
            }
            throw new TimeoutException($"{what} 失败,{MaxRetries} 次尝试后仍超时", last);
        }

        private byte[] BuildReadCmd(ushort reg, ushort count)
        {
            byte funcCode =(reg < 0x0200) ? (byte)0x04 : (byte)0x03;
            byte[] f =
            {
                GetSlaveAddress(), funcCode,
                (byte)(reg >> 8), (byte)(reg & 0xFF),
                (byte)(count >> 8), (byte)(count & 0xFF),
            };
            return Crc16Modbus.AppendCrc(f, 0, f.Length);
        }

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

        private byte[] BuildWriteCoilCmd(ushort addr, bool on)
        {
            byte[] f =
            {
                GetSlaveAddress(), 0x05,
                (byte)(addr >> 8), (byte)(addr & 0xFF),
                on ? (byte)0xFF : (byte)0x00, 0x00,
            };
            return Crc16Modbus.AppendCrc(f, 0, f.Length);
        }
    }
}
