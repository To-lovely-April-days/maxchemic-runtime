// SiphonInfusionPump_ModbusRTU 的一部分：通信层。整个驱动的说明在 SiphonInfusionPump_ModbusRTU.cs 里。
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
        // ── 通信层 ──

        /// <summary>
        /// 取当前配置的 Modbus 从机站号 (1~254)。
        /// </summary>
        private byte GetSlaveAddress() => ModbusStation(1);

        /// <summary>
        /// 构造 Modbus RTU 写单寄存器命令 (功能码 0x06),自动加 CRC。
        /// </summary>
        private byte[] BuildWriteCmd(ushort register, ushort value) => ModbusRtuFrame.WriteSingle(GetSlaveAddress(), register, value);

        /// <summary>
        /// 构造 Modbus RTU 读保持寄存器命令 (功能码 0x03),自动加 CRC。
        /// </summary>
        private byte[] BuildReadCmd(ushort register, ushort count) => ModbusRtuFrame.ReadHolding(GetSlaveAddress(), register, count);

        /// <summary>
        /// 写命令。自动重试 3 次以应对工业链路偶发抖动。
        /// </summary>
        private Task<bool> WriteAsync(byte[] buffers, int offset, int count, CancellationToken token)
            => RetryOnTimeoutAsync(_logger, "写入", MaxRetries, RetryDelayMs, false, token, () => WriteOnceAsync(buffers, offset, count, token));

        /// <summary>
        /// 写命令的单次执行实现。走实例锁排队,通过 IDeviceTransport 发出。
        /// </summary>
        private Task<bool> WriteOnceAsync(byte[] buffers, int offset, int count, CancellationToken token)
            => SendOnceAsync(GetTransportAsync, buffers, offset, count, token);

        /// <summary>
        /// 发送 Modbus 读寄存器命令并解析应答中的 Int16 数据。
        /// 自动重试 3 次以应对工业链路偶发抖动。
        /// </summary>
        private Task<short> SendAndParseInt16Async(byte[] sendCmd, CancellationToken token)
            => RetryOnTimeoutAsync(_logger, "读取", MaxRetries, RetryDelayMs, true, token, () => SendAndParseInt16OnceAsync(sendCmd, token));

        /// <summary>
        /// 读命令的单次执行实现。走实例锁排队,加站号/功能码/长度校验。
        /// </summary>
        private async Task<short> SendAndParseInt16OnceAsync(byte[] sendCmd, CancellationToken token)
        {
            var sem = GetInstanceLock();
            await sem.WaitAsync(token).ConfigureAwait(false);
            try
            {
                byte[] recv = new byte[256];
                using var transport = await GetTransportAsync().ConfigureAwait(false);
                int len = await transport.SendAndReceiveAsync(sendCmd, recv, 3000, token).ConfigureAwait(false);

                // 应答最短:站号(1)+功能码(1)+长度(1)+数据(2)+CRC(2) = 7 字节
                if (len < 7)
                {
                    _logger?.LogWarning("应答帧长度不足:{Len} 字节,需要至少 7 字节", len);
                    return 0;
                }

                // 校验站号
                byte expectedAddr = GetSlaveAddress();
                if (recv[0] != expectedAddr)
                {
                    _logger?.LogWarning("站号不匹配:期望 0x{Expected:X2},实际 0x{Actual:X2}",
                        expectedAddr, recv[0]);
                    return 0;
                }

                // 校验功能码(异常码 0x83 单独识别)
                if ((recv[1] & 0x80) != 0)
                {
                    _logger?.LogWarning("Modbus 异常应答,异常码 0x{Code:X2}", recv[2]);
                    return 0;
                }
                if (recv[1] != 0x03)
                {
                    _logger?.LogWarning("功能码不匹配:期望 0x03,实际 0x{Actual:X2}", recv[1]);
                    return 0;
                }

                // 提取数据载荷
                byte[] data = ExtractPayload(recv);
                if (BitConverter.IsLittleEndian)
                {
                    ReverseArray(data);
                }
                return BitConverter.ToInt16(data, 0);
            }
            finally
            {
                sem.Release();
            }
        }

        private Task<short[]> SendAndParseInt16ArrayAsync(byte[] sendCmd, CancellationToken token)
            => RetryOnTimeoutAsync(_logger, "读取", MaxRetries, RetryDelayMs, true, token, () => SendAndParseInt16ArrayOnceAsync(sendCmd, token));

        private async Task<short[]> SendAndParseInt16ArrayOnceAsync(byte[] sendCmd, CancellationToken token)
        {
            var sem = GetInstanceLock();
            await sem.WaitAsync(token).ConfigureAwait(false);
            try
            {
                byte[] recv = new byte[256];
                using var transport = await GetTransportAsync().ConfigureAwait(false);
                int len = await transport.SendAndReceiveAsync(sendCmd, recv, 3000, token).ConfigureAwait(false);

                // 应答最短:站号(1)+功能码(1)+长度(1)+数据(2)+CRC(2) = 7 字节
                if (len < 7)
                {
                    _logger?.LogWarning("应答帧长度不足:{Len} 字节,需要至少 7 字节", len);
                    return Array.Empty<short>();
                }

                // 校验站号
                byte expectedAddr = GetSlaveAddress();
                if (recv[0] != expectedAddr)
                {
                    _logger?.LogWarning("站号不匹配:期望 0x{Expected:X2},实际 0x{Actual:X2}",
                        expectedAddr, recv[0]);
                    return Array.Empty<short>();
                }

                // 校验功能码(异常码 0x83 单独识别)
                if ((recv[1] & 0x80) != 0)
                {
                    _logger?.LogWarning("Modbus 异常应答,异常码 0x{Code:X2}", recv[2]);
                    return Array.Empty<short>();
                }
                if (recv[1] != 0x03)
                {
                    _logger?.LogWarning("功能码不匹配:期望 0x03,实际 0x{Actual:X2}", recv[1]);
                    return Array.Empty<short>();
                }

                // 提取数据载荷
                byte[] data = ExtractPayload(recv);
                
                return ByteArrayToShortArray(data);
            }
            finally
            {
                sem.Release();
            }
        }

        /// <summary>
        /// 通过基类的 CreateTransportAsync 获取 Transport。
        /// </summary>
        private Task<IDeviceTransport> GetTransportAsync() => OpenSerialAsync();

        // ── Modbus 工具 ──

        /// <summary>
        /// 字节数组转 ushort 数组（每 2 字节一个，高字节在前）。
        /// </summary>
        private short[] ByteArrayToShortArray(byte[] data)
        {
            if (data == null) throw new ArgumentNullException(nameof(data), "输入字节数为空");
            if (data.Length == 0 || data.Length % 2 != 0)
                throw new ArgumentException($"输入字节数组长度无效，应为2的倍数。长度：{data.Length}");

            short[] result = new short[data.Length / 2];
            for (int i = 0; i < result.Length; i++)
                result[i] = (short)(data[i * 2] << 8 | data[i * 2 + 1]);
            return result;
        }

    }
}
