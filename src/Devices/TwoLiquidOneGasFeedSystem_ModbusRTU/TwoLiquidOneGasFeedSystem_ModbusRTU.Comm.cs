// TwoLiquidOneGasFeedSystem_ModbusRTU 的一部分：通信层。整个驱动的说明在 TwoLiquidOneGasFeedSystem_ModbusRTU.cs 里。
using DevicePlugins.Devices;
using MaxChemical.Core;
using MaxChemical.Logging;
using System.Collections.Concurrent;
using System.Collections.ObjectModel;
using System.ComponentModel.Composition;
using System.Diagnostics;
using System.IO.Ports;

namespace TwoLiquidOneGasFeedSystem_ModbusRTU
{
    public partial class TwoLiquidOneGasFeedSystem_ModbusRTU
    {
        // ── 通信层 - 命令帧构造 ──

        /// <summary>
        /// 取当前配置的 Modbus 从机站号 (1~254)。
        /// </summary>
        private byte GetSlaveAddress() => ModbusStation(1);

        /// <summary>
        /// 构造读保持寄存器命令 (功能码 0x03)。
        /// </summary>
        private byte[] BuildReadCmd(ushort register, ushort count) => ModbusRtuFrame.ReadHolding(GetSlaveAddress(), register, count);

        /// <summary>
        /// 构造写单寄存器命令 (功能码 0x06)。
        /// </summary>
        private byte[] BuildWriteCmd(ushort register, ushort value) => ModbusRtuFrame.WriteSingle(GetSlaveAddress(), register, value);

        /// <summary>
        /// 构造写多个寄存器命令 (功能码 0x10),写入一个 IEEE-754 Float (4 字节, 2 寄存器, Big-endian)。
        /// </summary>
        private byte[] BuildMultWriteFloatCmd(ushort register, float value)
        {
            byte[] floatBytes = BitConverter.GetBytes(value);
            if (BitConverter.IsLittleEndian)
            {
                ReverseArray(floatBytes);   // 转大端
            }

            byte[] frame =
            {
                GetSlaveAddress(),
                0x10,
                (byte)(register >> 8), (byte)(register & 0xFF),
                0x00, 0x02,    // 寄存器数量 = 2
                0x04,          // 字节数 = 4
                floatBytes[0], floatBytes[1], floatBytes[2], floatBytes[3],
            };

            return Crc16Modbus.AppendCrc(frame, 0, frame.Length);
        }

        // ── 通信层 - 异步收发 ──

        /// <summary>
        /// 写命令并自动重试 3 次。
        /// </summary>
        private async Task<bool> WriteAsync(byte[] buffers, int offset, int count, CancellationToken token)
        {
            Exception lastException = null;

            for (int attempt = 1; attempt <= MaxRetries; attempt++)
            {
                try
                {
                    return await WriteOnceAsync(buffers, offset, count, token).ConfigureAwait(false);
                }
                catch (TimeoutException ex)
                {
                    lastException = ex;
                    if (attempt < MaxRetries)
                    {
                        _logger?.LogWarning("Modbus 写入超时 (第 {Attempt}/{Total} 次),{Delay}ms 后重试",
                            attempt, MaxRetries, RetryDelayMs);
                        await Task.Delay(RetryDelayMs, token).ConfigureAwait(false);
                    }
                }
            }

            throw new TimeoutException($"Modbus 写入失败,{MaxRetries} 次尝试后仍超时", lastException);
        }

        private async Task<bool> WriteOnceAsync(byte[] buffers, int offset, int count, CancellationToken token)
        {
            var sem = GetInstanceLock();
            await sem.WaitAsync(token).ConfigureAwait(false);
            try
            {
                using var transport = await GetTransportAsync().ConfigureAwait(false);
                return await transport.SendAsync(buffers, offset, count, token).ConfigureAwait(false);
            }
            finally
            {
                sem.Release();
            }
        }

        /// <summary>
        /// 通用读寄存器:发送 + 解析校验 + 提取 N 个寄存器原始值 (ushort)。
        /// 自动重试 3 次。
        /// </summary>
        private async Task<ushort[]> SendAndParseRegistersAsync(byte[] sendCmd, int expectedRegCount, CancellationToken token)
        {
            Exception lastException = null;

            for (int attempt = 1; attempt <= MaxRetries; attempt++)
            {
                try
                {
                    return await SendAndParseRegistersOnceAsync(sendCmd, expectedRegCount, token).ConfigureAwait(false);
                }
                catch (TimeoutException ex)
                {
                    lastException = ex;
                    if (attempt < MaxRetries)
                    {
                        _logger?.LogWarning("Modbus 读取超时 (第 {Attempt}/{Total} 次),{Delay}ms 后重试",
                            attempt, MaxRetries, RetryDelayMs);
                        await Task.Delay(RetryDelayMs, token).ConfigureAwait(false);
                    }
                }
                catch (Exception ex)
                {
                    _logger?.LogError(ex, "Modbus 读取失败 (非超时,不重试)");
                    throw;
                }
            }

            throw new TimeoutException($"Modbus 读取失败,{MaxRetries} 次尝试后仍超时", lastException);
        }

        /// <summary>
        /// 单次读寄存器:实例锁排队 + 站号/功能码/长度校验 + 拆分为 ushort[]。
        /// </summary>
        private async Task<ushort[]> SendAndParseRegistersOnceAsync(byte[] sendCmd, int expectedRegCount, CancellationToken token)
        {
            var sem = GetInstanceLock();
            await sem.WaitAsync(token).ConfigureAwait(false);
            try
            {
                byte[] recv = new byte[512];
                using var transport = await GetTransportAsync().ConfigureAwait(false);

                // === 诊断日志:打印实际发送的字节 ===
                _logger?.LogInformation("[诊断] 发送字节: {Hex} (站号={Slave}, 期望寄存器数={Count})",
                    BitConverter.ToString(sendCmd),
                    GetSlaveAddress(),
                    expectedRegCount);

                int len = await transport.SendAndReceiveAsync(sendCmd, recv, 3000, token).ConfigureAwait(false);

                // === 诊断日志:打印实际收到的字节 ===
                byte[] recvDump = new byte[Math.Max(0, Math.Min(len, recv.Length))];
                if (recvDump.Length > 0) Array.Copy(recv, recvDump, recvDump.Length);
                _logger?.LogInformation("[诊断] 接收字节: {Hex} (长度={Len})",
                    BitConverter.ToString(recvDump),
                    len);

                int expectedDataLen = expectedRegCount * 2;
                int minFrameLen = 3 + expectedDataLen + 2;   // 站号+功能码+长度 + 数据 + CRC
                if (len < minFrameLen)
                {
                    _logger?.LogWarning("应答帧长度不足:{Len} 字节,期望至少 {Min} 字节", len, minFrameLen);
                    return new ushort[expectedRegCount];     // 全 0
                }

                byte expectedAddr = GetSlaveAddress();
                if (recv[0] != expectedAddr)
                {
                    _logger?.LogWarning("站号不匹配:期望 0x{Expected:X2},实际 0x{Actual:X2}", expectedAddr, recv[0]);
                    return new ushort[expectedRegCount];
                }

                if ((recv[1] & 0x80) != 0)
                {
                    _logger?.LogWarning("Modbus 异常应答,异常码 0x{Code:X2}", recv[2]);
                    return new ushort[expectedRegCount];
                }
                if (recv[1] != 0x03)
                {
                    _logger?.LogWarning("功能码不匹配:期望 0x03,实际 0x{Actual:X2}", recv[1]);
                    return new ushort[expectedRegCount];
                }

                byte dataLen = recv[2];
                if (dataLen != expectedDataLen)
                {
                    _logger?.LogWarning("数据长度不匹配:期望 {Expected},实际 {Actual}", expectedDataLen, dataLen);
                    return new ushort[expectedRegCount];
                }

                // 拆成 ushort[],Modbus 寄存器是大端 (高字节在前)
                ushort[] result = new ushort[expectedRegCount];
                for (int i = 0; i < expectedRegCount; i++)
                {
                    result[i] = (ushort)((recv[3 + i * 2] << 8) | recv[3 + i * 2 + 1]);
                }
                return result;
            }
            finally
            {
                sem.Release();
            }
        }

        /// <summary>
        /// 读 N 个 Int16 (有符号)。
        /// </summary>
        private async Task<short[]> SendAndParseInt16sAsync(byte[] sendCmd, int count, CancellationToken token)
        {
            ushort[] regs = await SendAndParseRegistersAsync(sendCmd, count, token).ConfigureAwait(false);
            short[] result = new short[count];
            for (int i = 0; i < count; i++) result[i] = (short)regs[i];
            return result;
        }

        /// <summary>
        /// 读单个 Int16 (兼容旧接口,网关心跳用)。
        /// </summary>
        private async Task<short> SendAndParseInt16Async(byte[] sendCmd, CancellationToken token)
        {
            short[] arr = await SendAndParseInt16sAsync(sendCmd, 1, token).ConfigureAwait(false);
            return arr[0];
        }

        /// <summary>
        /// 读 N 个 IEEE-754 Float (Big-endian, 高字寄存器在前)。
        /// </summary>
        private async Task<float[]> SendAndParseFloatsAsync(byte[] sendCmd, int count, CancellationToken token)
        {
            ushort[] regs = await SendAndParseRegistersAsync(sendCmd, count * 2, token).ConfigureAwait(false);
            float[] result = new float[count];
            for (int i = 0; i < count; i++)
            {
                result[i] = RegistersToFloat(regs[i * 2], regs[i * 2 + 1]);
            }
            return result;
        }

        /// <summary>
        /// 把两个寄存器 (高字在前) 拼成一个 IEEE-754 Float。
        /// </summary>
        private static float RegistersToFloat(ushort high, ushort low)
        {
            byte[] bytes = new byte[4]
            {
                (byte)(high >> 8), (byte)(high & 0xFF),
                (byte)(low >> 8),  (byte)(low & 0xFF),
            };
            if (BitConverter.IsLittleEndian)
            {
                Array.Reverse(bytes);
            }
            return BitConverter.ToSingle(bytes, 0);
        }

        /// <summary>
        /// 通过基类的 CreateTransportAsync 获取 Transport。
        /// </summary>
        private Task<IDeviceTransport> GetTransportAsync()
        {
            var serialConfig = new SerialPortConfig
            {
                PortName = Parameters.GetValue<string>("串口号") ?? "COM1",
                BaudRate = int.Parse(Parameters.GetValue<string>("波特率") ?? "9600"),
                Parity = Parameters.GetValue<string>("校验位") ?? "None",
                DataBits = int.Parse(Parameters.GetValue<string>("数据位") ?? "8"),
                StopBits = Parameters.GetValue<string>("停止位") ?? "One",
                ReadTimeoutMs = 3000,
                WriteTimeoutMs = 3000,
            };
            return CreateTransportAsync(serialConfig);
        }
        public string ScreenKey => "TwoLiquidOneGasFeed";
        /// <summary>
        /// 反转字节数组 (用于大小端转换)。
        /// </summary>
        private static void ReverseArray(byte[] buffers)
        {
            if (buffers == null || buffers.Length == 0)
                throw new ArgumentException("输入数据为空", nameof(buffers));

            int middle = buffers.Length / 2;
            int last = buffers.Length - 1;
            for (int i = 0; i < middle; i++)
            {
                byte temp = buffers[i];
                buffers[i] = buffers[last - i];
                buffers[last - i] = temp;
            }
        }
    }
}
