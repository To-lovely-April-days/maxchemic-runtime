// JingRuiPump_ModbusRTU 的一部分：通信层。整个驱动的说明在 JingRuiPump_ModbusRTU.cs 里。
using DevicePlugins.Devices;
using MaxChemical.Core;
using MaxChemical.Logging;
using System.Collections.Concurrent;
using System.Collections.ObjectModel;
using System.ComponentModel.Composition;
using System.Diagnostics;

namespace JingRuiPump_ModbusRTU
{
    public partial class JingRuiPump_ModbusRTU
    {
        // ── 业务级通讯动作 ──

        /// <summary>
        /// 写流量并回读比对 —— 手册明确建议的动作序列。
        /// 回读优先用扩展寄存器 30(0.01 mL/min),与写入刻度一致;没有扩展区就退回寄存器 29(0.1)。
        /// 返回 (写成功, 回读一致, 回读值)。回读寄存器整段不可用时视为"无法验证",一致性判 false。
        /// </summary>
        private async Task<(bool written, bool verified, double readBack)> WriteAndVerifyFlowAsync(
            double targetFlow, CancellationToken token)
        {
            bool written = await WriteRegisterAsync(RegFlow, ToRegister(targetFlow * FlowScale001), token);
            if (!written) return (false, false, 0);

            // 屏幕在线时部分版本要等设备内部刷新完才回读得到新值,给一小段沉降时间
            await Task.Delay(120, token).ConfigureAwait(false);

            short[]? ext;
            try
            {
                ext = await ReadRegistersAsync(RegFlowSvExt, 2, token);
            }
            catch (TimeoutException)
            {
                // 回读超时不等于写失败 —— 写已经确认过了。但没读回来就是没验证过,
                // 照实返回 verified=false,由调用方决定要不要继续(「按流量启动」会拒绝启动)。
                ext = null;
            }

            if (ext == null || ext.Length < 2)
            {
                // 只报告"这一次没验证成功",不在这里判定固件支不支持 ——
                // 那个判定归轮询侧的连续失败计数管,写入路径不该顺手把精度降级掉。
                InfoLog("回读寄存器 29/30 无应答,本次流量无法验证");
                return (true, false, 0);
            }

            double back001 = (ushort)ext[1] / FlowScale001;   // 寄存器 30,0.01 mL/min
            double back01 = (ushort)ext[0] / FlowScale01;     // 寄存器 29,0.1  mL/min
            double readBack = back001 > 0 ? back001 : back01;

            // 允许半个最小刻度的误差:0.01 mL/min 精度下就是 0.005
            bool verified = Math.Abs(readBack - targetFlow) <= 0.005 + 1e-9;
            if (!verified)
                InfoLog($"流量回读不一致:设定 {targetFlow:F2},回读 {readBack:F2} mL/min");

            return (true, verified, readBack);
        }

        // ── Modbus RTU 底层 ──

        /// <summary>把工程量换算成寄存器值并限幅到 0~65535。</summary>
        private static ushort ToRegister(double scaledValue)
        {
            int v = (int)Math.Round(scaledValue);
            if (v < 0) v = 0;
            if (v > 0xFFFF) v = 0xFFFF;
            return (ushort)v;
        }

        /// <summary>流量限幅:不超过泵本体量程,也不超过寄存器 &lt;30000 的协议上限。</summary>
        private double ClampFlow(double flow)
        {
            double machineMax;
            try { machineMax = Parameters.GetValue<double>("最大流量"); }
            catch { machineMax = 100; }

            double limit = Math.Min(machineMax, MaxFlowRegister / FlowScale001);
            if (flow < 0) return 0;
            return flow > limit ? limit : flow;
        }

        /// <summary>压力限幅:不超过泵本体量程,也不超过寄存器 &lt;200 的协议上限。</summary>
        private double ClampPressure(double pressure)
        {
            double machineMax;
            try { machineMax = Parameters.GetValue<double>("最大压力"); }
            catch { machineMax = MaxPressureSet; }

            double limit = Math.Min(machineMax, MaxPressureSet);
            if (pressure < 0) return 0;
            return pressure > limit ? limit : pressure;
        }

        /// <summary>定量体积限幅:寄存器 &lt;30000,0.1 mL 刻度 → 上限 2999.9 mL。</summary>
        private static double ClampDose(double volume)
        {
            if (volume < 0) return 0;
            return volume > MaxDoseVolume ? MaxDoseVolume : volume;
        }

        /// <summary>取当前配置的 Modbus 从机站号 (1~254)。精睿泵出厂默认 9。</summary>
        private byte GetSlaveAddress() => ModbusStation(9);

        /// <summary>
        /// 把驱动内部的 0 起点寄存器号换算成实际报文里的地址。
        /// 参数「寄存器起点」= 1 时整体加 1,对应手册表格那套编号。
        /// </summary>
        private ushort MapRegister(ushort zeroBased)
        {
            try
            {
                var origin = (int)Parameters.GetValue<double>("寄存器起点");
                return origin == 1 ? (ushort)(zeroBased + 1) : zeroBased;
            }
            catch
            {
                return zeroBased;
            }
        }

        /// <summary>构造 Modbus RTU 写单寄存器命令 (功能码 0x06),自动加 CRC。</summary>
        private byte[] BuildWriteCmd(ushort register, ushort value)
        {
            ushort addr = MapRegister(register);
            byte[] frame = new byte[]
            {
                GetSlaveAddress(),
                0x06,
                (byte)(addr >> 8), (byte)(addr & 0xFF),
                (byte)(value >> 8), (byte)(value & 0xFF),
            };
            return Crc16Modbus.AppendCrc(frame, 0, frame.Length);
        }

        /// <summary>构造 Modbus RTU 读保持寄存器命令 (功能码 0x03),自动加 CRC。</summary>
        private byte[] BuildReadCmd(ushort register, ushort count)
        {
            ushort addr = MapRegister(register);
            byte[] frame = new byte[]
            {
                GetSlaveAddress(),
                0x03,
                (byte)(addr >> 8), (byte)(addr & 0xFF),
                (byte)(count >> 8), (byte)(count & 0xFF),
            };
            return Crc16Modbus.AppendCrc(frame, 0, frame.Length);
        }

        /// <summary>写一个寄存器。自动重试 3 次以应对工业链路偶发抖动。</summary>
        private async Task<bool> WriteRegisterAsync(ushort register, ushort value, CancellationToken token)
        {
            byte[] frame = BuildWriteCmd(register, value);
            Exception? lastException = null;

            for (int attempt = 1; attempt <= MaxRetries; attempt++)
            {
                try
                {
                    var sem = GetInstanceLock();
                    await sem.WaitAsync(token).ConfigureAwait(false);
                    try
                    {
                        using var transport = await GetTransportAsync().ConfigureAwait(false);
                        return await transport.SendAsync(frame, 0, frame.Length, token).ConfigureAwait(false);
                    }
                    finally
                    {
                        sem.Release();
                    }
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

        /// <summary>
        /// 读 N 个连续寄存器。自动重试 3 次。
        /// 与平台其他驱动不同的是:应答不合法时返回 null 而不是补零数组 ——
        /// 调用方要靠这个 null 区分"读到了 0"和"根本没读到",扩展寄存器的降级判断依赖它。
        /// </summary>
        private async Task<short[]?> ReadRegistersAsync(ushort register, ushort count, CancellationToken token)
        {
            byte[] sendCmd = BuildReadCmd(register, count);
            Exception? lastException = null;

            for (int attempt = 1; attempt <= MaxRetries; attempt++)
            {
                try
                {
                    return await ReadRegistersOnceAsync(sendCmd, count, token).ConfigureAwait(false);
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
                    // 非超时异常(协议错、字节流非法)不重试,直接抛
                    _logger?.LogError(ex, "Modbus 读取失败(非超时,不重试)");
                    throw;
                }
            }

            throw new TimeoutException($"Modbus 读取失败,{MaxRetries} 次尝试后仍超时", lastException);
        }

        private async Task<short[]?> ReadRegistersOnceAsync(byte[] sendCmd, ushort count, CancellationToken token)
        {
            var sem = GetInstanceLock();
            await sem.WaitAsync(token).ConfigureAwait(false);
            try
            {
                byte[] recv = new byte[256];
                using var transport = await GetTransportAsync().ConfigureAwait(false);
                int len = await transport.SendAndReceiveAsync(sendCmd, recv, 3000, token).ConfigureAwait(false);

                // 应答最短:站号(1)+功能码(1)+字节数(1)+数据(2×N)+CRC(2)
                int minLen = 5 + count * 2;
                if (len < minLen)
                {
                    _logger?.LogWarning("应答帧长度不足:{Len} 字节,需要至少 {Min} 字节", len, minLen);
                    return null;
                }

                byte expectedAddr = GetSlaveAddress();
                if (recv[0] != expectedAddr)
                {
                    _logger?.LogWarning("站号不匹配:期望 0x{Expected:X2},实际 0x{Actual:X2}", expectedAddr, recv[0]);
                    return null;
                }
                if ((recv[1] & 0x80) != 0)
                {
                    // 0x02 = 非法数据地址,通常意味着这台泵的固件没有这段寄存器
                    _logger?.LogWarning("Modbus 异常应答,异常码 0x{Code:X2}", recv[2]);
                    return null;
                }
                if (recv[1] != 0x03)
                {
                    _logger?.LogWarning("功能码不匹配:期望 0x03,实际 0x{Actual:X2}", recv[1]);
                    return null;
                }

                byte dataLen = recv[2];
                if (dataLen < count * 2)
                {
                    _logger?.LogWarning("数据字节数不足:{Actual},期望 {Expected}", dataLen, count * 2);
                    return null;
                }

                // CRC 校验:帧长 = 3 + dataLen + 2
                int frameLen = 3 + dataLen + 2;
                if (len >= frameLen)
                {
                    byte[] frame = new byte[frameLen];
                    Buffer.BlockCopy(recv, 0, frame, 0, frameLen);
                    if (!Crc16Modbus.Verify(frame))
                    {
                        _logger?.LogWarning("CRC 校验失败,丢弃本帧");
                        return null;
                    }
                }

                short[] result = new short[count];
                for (int i = 0; i < count; i++)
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
    }
}
