// MagneticStirrer_ModbusRTU 的一部分：通信层。整个驱动的说明在 MagneticStirrer_ModbusRTU.cs 里。
using DevicePlugins.Devices;
using MaxChemical.Core;
using MaxChemical.Logging;
using System.Collections.Concurrent;
using System.Collections.ObjectModel;
using System.ComponentModel.Composition;
using System.Diagnostics;

namespace MagneticStirrer_ModbusRTU
{
    public partial class MagneticStirrer_ModbusRTU
    {
        // ── Modbus RTU 底层(与平台其他 RTU 驱动一致的收发/CRC) ──

        /// <summary>把工程量换算成寄存器值并限幅到 0~65535。</summary>
        private static ushort ToRegister(double scaledValue)
        {
            int v = (int)Math.Round(scaledValue);
            if (v < 0) v = 0;
            if (v > 0xFFFF) v = 0xFFFF;
            return (ushort)v;
        }

        private static int Clamp(int value, int min, int max)
            => value < min ? min : (value > max ? max : value);

        /// <summary>取当前配置的 Modbus 从机站号 (1~254)。</summary>
        private byte GetSlaveAddress() => ModbusStation(1);

        /// <summary>构造 Modbus RTU 写单寄存器命令 (功能码 0x06),自动加 CRC。</summary>
        private byte[] BuildWriteCmd(ushort register, ushort value) => ModbusRtuFrame.WriteSingle(GetSlaveAddress(), register, value);

        /// <summary>构造 Modbus RTU 写多寄存器命令 (功能码 0x10),自动加 CRC。寄存器地址须连续。</summary>
        private byte[] BuildWriteMultiCmd(ushort startRegister, ushort[] values)
        {
            if (values == null || values.Length == 0)
                throw new ArgumentException("写多寄存器的数据不能为空", nameof(values));

            int byteCount = values.Length * 2;
            byte[] frame = new byte[7 + byteCount];
            frame[0] = GetSlaveAddress();
            frame[1] = 0x10;
            frame[2] = (byte)(startRegister >> 8);
            frame[3] = (byte)(startRegister & 0xFF);
            frame[4] = (byte)(values.Length >> 8);
            frame[5] = (byte)(values.Length & 0xFF);
            frame[6] = (byte)byteCount;
            for (int i = 0; i < values.Length; i++)
            {
                frame[7 + i * 2] = (byte)(values[i] >> 8);       // 高字节在前(大端)
                frame[8 + i * 2] = (byte)(values[i] & 0xFF);
            }
            return Crc16Modbus.AppendCrc(frame, 0, frame.Length);
        }

        /// <summary>构造 Modbus RTU 读保持寄存器命令 (功能码 0x03),自动加 CRC。</summary>
        private byte[] BuildReadCmd(ushort register, ushort count) => ModbusRtuFrame.ReadHolding(GetSlaveAddress(), register, count);

        /// <summary>写命令。自动重试 3 次以应对工业链路偶发抖动。</summary>
        private async Task<bool> WriteAsync(byte[] buffers, int offset, int count, CancellationToken token)
        {
            Exception? lastException = null;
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

        /// <summary>发送 FC03 读命令并解析应答中的 N 个 Int16 寄存器(自动重试 3 次)。</summary>
        private async Task<short[]> SendAndParseInt16ArrayAsync(byte[] sendCmd, int expectedCount, CancellationToken token)
        {
            Exception? lastException = null;
            for (int attempt = 1; attempt <= MaxRetries; attempt++)
            {
                try
                {
                    return await SendAndParseInt16ArrayOnceAsync(sendCmd, expectedCount, token).ConfigureAwait(false);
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
                    _logger?.LogError(ex, "Modbus 读取失败(非超时,不重试)");
                    throw;
                }
            }
            throw new TimeoutException($"Modbus 读取失败,{MaxRetries} 次尝试后仍超时", lastException);
        }

        private async Task<short[]> SendAndParseInt16ArrayOnceAsync(byte[] sendCmd, int expectedCount, CancellationToken token)
        {
            var sem = GetInstanceLock();
            await sem.WaitAsync(token).ConfigureAwait(false);
            try
            {
                byte[] recv = new byte[256];
                using var transport = await GetTransportAsync().ConfigureAwait(false);
                int len = await transport.SendAndReceiveAsync(sendCmd, recv, 3000, token).ConfigureAwait(false);

                // 应答最短:站号(1)+功能码(1)+字节数(1)+数据(2×N)+CRC(2)
                int minLen = 5 + expectedCount * 2;
                if (len < minLen)
                {
                    _logger?.LogWarning("应答帧长度不足:{Len} 字节,需要至少 {Min} 字节", len, minLen);
                    return new short[expectedCount];
                }

                byte expectedAddr = GetSlaveAddress();
                if (recv[0] != expectedAddr)
                {
                    _logger?.LogWarning("站号不匹配:期望 0x{Expected:X2},实际 0x{Actual:X2}", expectedAddr, recv[0]);
                    return new short[expectedCount];
                }
                if ((recv[1] & 0x80) != 0)
                {
                    _logger?.LogWarning("Modbus 异常应答,异常码 0x{Code:X2}", recv[2]);
                    return new short[expectedCount];
                }
                if (recv[1] != 0x03)
                {
                    _logger?.LogWarning("功能码不匹配:期望 0x03,实际 0x{Actual:X2}", recv[1]);
                    return new short[expectedCount];
                }

                byte dataLen = recv[2];
                int available = Math.Min(dataLen / 2, expectedCount);
                short[] result = new short[expectedCount];
                for (int i = 0; i < available; i++)
                {
                    // Modbus 大端:高字节在前
                    result[i] = (short)((recv[3 + i * 2] << 8) | recv[4 + i * 2]);
                }
                return result;
            }
            finally
            {
                sem.Release();
            }
        }

        /// <summary>通过基类的 CreateTransportAsync 获取 Transport(串口/网关)。</summary>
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

        /// <summary>ZLanGateway 模式下的连接实现:读一个寄存器,收到合法应答即视为连通。</summary>
        protected override async Task<bool> OnConnectViaGatewayAsync()
        {
            try
            {
                InfoLog("通过 ZLAN 网关测试连接");
                byte[] sendCmd = BuildReadCmd(RegStatusBits, 1);
                var regs = await SendAndParseInt16ArrayAsync(sendCmd, 1, CancellationToken.None);
                InfoLog($"网关连接成功,状态位 0x{(ushort)regs[0]:X4}");
                return true;
            }
            catch (TimeoutException)
            {
                ErrorLog("网关连接超时:链路通但设备无应答");
                return false;
            }
            catch (Exception e)
            {
                ErrorLog("网关连接失败", e);
                return false;
            }
        }
    }
}
