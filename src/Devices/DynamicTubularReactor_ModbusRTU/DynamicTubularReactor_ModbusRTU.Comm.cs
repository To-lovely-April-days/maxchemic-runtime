// DynamicTubularReactor_ModbusRTU 的一部分：通信层。整个驱动的说明在 DynamicTubularReactor_ModbusRTU.cs 里。
using DevicePlugins.Devices;
using MaxChemical.Core;
using MaxChemical.Logging;
using System.Collections.Concurrent;
using System.Collections.ObjectModel;
using System.ComponentModel.Composition;
using System.Diagnostics;
using System.IO.Ports;

namespace DynamicTubularReactor_ModbusRTU
{
    public partial class DynamicTubularReactor_ModbusRTU
    {
        /// <summary>
        /// 把两个寄存器(高字在前)按当前配置的浮点字节序拼成 float。
        /// 复用 RestoreFloatByteOrder + ReverseArray，与单点读 SendAndParseSingleAsync 一致。
        /// </summary>
        private float RegsToFloat(ushort high, ushort low)
        {
            byte[] data = new byte[4]
            {
                (byte)(high >> 8), (byte)(high & 0xFF),
                (byte)(low  >> 8), (byte)(low  & 0xFF),
            };
            byte[] abcd = RestoreFloatByteOrder(data);   // 按配置字节序还原成大端 ABCD
            if (BitConverter.IsLittleEndian)
                ReverseArray(abcd);                       // 大端 → 本机字节序
            return BitConverter.ToSingle(abcd, 0);
        }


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
        /// 构造 Modbus RTU 写多个寄存器（功能码 0x10），自动加CRC
        /// </summary>
        /// <param name="register"></param>
        /// <param name="value"></param>
        /// <returns></returns>
        /// <summary>
        /// 构造 Modbus RTU 写多个寄存器命令 (功能码 0x10)，写入一个 32 位 IEEE754 浮点值。
        /// 数据字节按配置的字节序排列，自动加 CRC。
        /// </summary>
        /// <param name="register">起始寄存器地址 (协议地址，0 基)</param>
        /// <param name="value">要写入的浮点值</param>
        private byte[] BuildMultWriteCmd(ushort register, float value)
        {
            byte slaveId = GetSlaveAddress();

            // 1. 取 IEEE754 标准的 4 字节 (BitConverter 在小端机器上得到的是 DCBA 顺序)
            byte[] raw = BitConverter.GetBytes(value);
            if (BitConverter.IsLittleEndian)
            {
                ReverseArray(raw);   // 统一翻成 ABCD (大端) 作为基准
            }

            // 2. 按配置的字节序重排
            byte[] data = ApplyFloatByteOrder(raw);

            // 3. 拼装 0x10 报文：站号 功能码 起始地址(2) 寄存器数量(2) 字节数(1) 数据(4)
            byte[] frame =
            {
        slaveId,
        0x10,
        (byte)(register >> 8), (byte)(register & 0xFF),
        0x00, 0x02,            // 写 2 个寄存器
        0x04,                  // 字节数 = 4
        data[0], data[1], data[2], data[3],
    };

            return Crc16Modbus.AppendCrc(frame, 0, frame.Length);
        }

        /// <summary>
        /// 构造 Modbus RTU 读保持寄存器命令 (功能码 0x03),自动加 CRC。
        /// </summary>
        private byte[] BuildReadCmd(ushort register, ushort count) => ModbusRtuFrame.ReadHolding(GetSlaveAddress(), register, count);

        /// <summary>
        /// 写命令。自动重试 3 次以应对工业链路偶发抖动。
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

            throw new TimeoutException(
                $"Modbus 写入失败,{MaxRetries} 次尝试后仍超时", lastException);
        }

        /// <summary>
        /// 写命令的单次执行实现。走实例锁排队,通过 IDeviceTransport 发出。
        /// </summary>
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
        /// 读命令的单次执行实现。走实例锁排队,加站号/功能码/长度校验。
        /// </summary>
        private async Task<short> SendAndParseInt16Async(byte[] sendCmd, CancellationToken token)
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

        /// <summary>
        /// 读取 Modbus 多个寄存器，并解析 float 数据
        /// </summary>
        /// <param name="sendCmd"></param>
        /// <param name="token"></param>
        /// <returns></returns>
        private async Task<float> SendAndParseSingleAsync(byte[] sendCmd, CancellationToken token)
        {
            var slim = GetInstanceLock();
            await slim.WaitAsync(token).ConfigureAwait(false);

            try
            {
                byte[] recv = new byte[256];
                using var transport = await GetTransportAsync().ConfigureAwait(false);
                int len = await transport.SendAndReceiveAsync(sendCmd, recv, 3000, token).ConfigureAwait(false);

                // 应答最短:站号(1)+功能码(1)+长度(1)+数据(4)+CRC(2) = 9 字节
                if (len < 9)
                {
                    _logger?.LogWarning("应答帧长度不足:{Len} 字节,需要至少 9 字节", len);
                    return 0;
                }

                // 校验站号
                byte expectedAddr = GetSlaveAddress();
                if (recv[0] != expectedAddr)
                {
                    _logger?.LogWarning("站号不匹配:期望 0x{Expected:X2},实际 0x{Actual:X2}", expectedAddr, recv[0]);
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

                // 提取数据载荷 (4 字节，设备按配置的字节序发送)
                byte[] data = ExtractPayload(recv);
              
                // 1. 先按配置的字节序还原成大端 ABCD 基准
                byte[] abcd = RestoreFloatByteOrder(data);

                // 2. 大端 → 本机字节序 (小端机器需翻转后再解析 IEEE754)
                if (BitConverter.IsLittleEndian)
                {
                    ReverseArray(abcd);
                }
                return BitConverter.ToSingle(abcd, 0);
            }
            finally
            {
                slim.Release();
            }
        }
        /// <summary>
        /// 把大端 ABCD 基准的 4 字节，按当前配置的字节序重排（用于发送）。
        /// </summary>
        private byte[] ApplyFloatByteOrder(byte[] abcd)
        {
            string order = Parameters.GetValue<string>("浮点字节序") ?? "ABCD";
            // abcd[0]=A abcd[1]=B abcd[2]=C abcd[3]=D
            switch (order)
            {
                case "CDAB": return new byte[] { abcd[2], abcd[3], abcd[0], abcd[1] };
                case "BADC": return new byte[] { abcd[1], abcd[0], abcd[3], abcd[2] };
                case "DCBA": return new byte[] { abcd[3], abcd[2], abcd[1], abcd[0] };
                case "ABCD":
                default: return new byte[] { abcd[0], abcd[1], abcd[2], abcd[3] };
            }
        }

        /// <summary>
        /// 把设备发来的（按配置字节序排列的）4 字节，还原成大端 ABCD 基准（用于接收）。
        /// 注意：这几种排列都是自反的，还原映射与发送映射一致。
        /// </summary>
        private byte[] RestoreFloatByteOrder(byte[] recv)
        {
            string order = Parameters.GetValue<string>("浮点字节序") ?? "ABCD";
            switch (order)
            {
                case "CDAB": return new byte[] { recv[2], recv[3], recv[0], recv[1] };
                case "BADC": return new byte[] { recv[1], recv[0], recv[3], recv[2] };
                case "DCBA": return new byte[] { recv[3], recv[2], recv[1], recv[0] };
                case "ABCD":
                default: return new byte[] { recv[0], recv[1], recv[2], recv[3] };
            }
        }
        /// <summary>
        /// 读取 Modbus 多个寄存器，并解析为 UInt16 数组
        /// </summary>
        /// <param name="sendCmd"></param>
        /// <param name="token"></param>
        /// <returns></returns>
        private async Task<ushort[]> SendAndParseUInt16ArrayAsync(byte[] sendCmd, CancellationToken token)
        {
            var slim = GetInstanceLock();
            await slim.WaitAsync(token).ConfigureAwait(false);

            try
            {
                byte[] recv = new byte[256];
                using var transport = await GetTransportAsync().ConfigureAwait(false);
                int len = await transport.SendAndReceiveAsync(sendCmd, recv, 3000, token).ConfigureAwait(false);

                // 应答最短:站号(1)+功能码(1)+长度(1)+数据(8)+CRC(2) = 13 字节
                if (len < 13)
                {
                    _logger?.LogWarning("应答帧长度不足:{Len} 字节,需要至少 13 字节", len);
                    return Array.Empty<ushort>();
                }

                // 校验站号
                byte expectedAddr = GetSlaveAddress();
                if (recv[0] != expectedAddr)
                {
                    _logger?.LogWarning("站号不匹配:期望 0x{Expected:X2},实际 0x{Actual:X2}", expectedAddr, recv[0]);
                    return Array.Empty<ushort>();
                }

                // 校验功能码(异常码 0x83 单独识别)
                if ((recv[1] & 0x80) != 0)
                {
                    _logger?.LogWarning("Modbus 异常应答,异常码 0x{Code:X2}", recv[2]);
                    return Array.Empty<ushort>();
                }
                if (recv[1] != 0x03)
                {
                    _logger?.LogWarning("功能码不匹配:期望 0x03,实际 0x{Actual:X2}", recv[1]);
                    return Array.Empty<ushort>();
                }

                byte[] data = ExtractPayload(recv);

                return ByteArrayToUshortArray(data);
            }
            finally
            {
                slim.Release();
            }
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

        /// <summary>
        /// 发送 Modbus 读取寄存器命令的包装方法，自动重试三次
        /// </summary>
        /// <typeparam name="T"></typeparam>
        /// <param name="sendCmd">指令报文</param>
        /// <param name="token">取消标记</param>
        /// <param name="function">执行的委托</param>
        /// <returns></returns>
        /// <exception cref="TimeoutException"></exception>
        private async Task<T> SendAndReceiveWrapperAsync<T>(byte[] sendCmd, CancellationToken token, Func<byte[], CancellationToken, Task<T>> function)
        {
            Exception lastException = null;

            for (int attempt = 1; attempt <= MaxRetries; attempt++)
            {
                try
                {
                    return await function(sendCmd, token).ConfigureAwait(false);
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
                    // 非超时异常(协议错、CRC 错、字节流非法)不重试,直接抛
                    _logger?.LogError(ex, "Modbus 读取失败(非超时,不重试)");
                    throw;
                }
            }

            throw new TimeoutException(
                $"Modbus 读取失败,{MaxRetries} 次尝试后仍超时", lastException);
        }

        private byte[] ExtractPayload(byte[] frame)
        {
            if (frame == null || frame.Length < 5)
            {
                throw new ArgumentException("报文长度无效");
            }

            if (frame[1] >= 0x80)
            {
                throw new ArgumentException($"Modbus 异常响应，异常码：{frame[2]:X2}");
            }

            byte dataLen = frame[2];
            int dataStartIndex = 3;
            int crcIndex = dataStartIndex + dataLen;

            if (frame.Length < crcIndex + 2)
                throw new ArgumentException("Modbus RTU 报文长度不匹配");

            byte[] data = new byte[dataLen];
            Array.Copy(frame, dataStartIndex, data, 0, dataLen);
            return data;
        }

        /// <summary>
        /// 反转字节数组
        /// </summary>
        /// <param name="buffers">输入数组</param>
        private void ReverseArray(byte[] buffers)
        {
            if (buffers == null || buffers.Length == 0)
            {
                throw new ArgumentException("输入数据为空", nameof(buffers));
            }

            byte temp = 0;
            int middle = buffers.Length / 2;
            int length = buffers.Length - 1;

            for (int i = 0; i < middle; i++)
            {
                temp = buffers[i];
                buffers[i] = buffers[length - i];
                buffers[length - i] = temp;
            }
        }

        /// <summary>
        /// 将字节数组转换成ushort数组
        /// </summary>
        /// <param name="data"></param>
        /// <returns></returns>
        /// <exception cref="ArgumentException"></exception>
        private ushort[] ByteArrayToUshortArray(byte[] data)
        {
            if (data == null)
            {
                throw new ArgumentNullException("输入字节数为空");
            }

            if (data.Length == 0 || data.Length%2 != 0)
            {
                throw new ArgumentException($"输入字节数组长度无效，应为2的倍数。数组长度：{data.Length}");
            }

            ushort[] result = new ushort[data.Length / 2];
            for (int i = 0; i < result.Length; i++)
            {
                result[i] = (ushort)(data[i * 2] << 8 | data[i * 2 + 1]);
            }
            return result;
        }
    }
}
