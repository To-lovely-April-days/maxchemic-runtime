// BoxunShaker_ModbusRTU 的一部分：通信层。整个驱动的说明在 BoxunShaker_ModbusRTU.cs 里。
using DevicePlugins.Devices;
using MaxChemical.Core;

namespace BoxunShaker_ModbusRTU
{
    /// <summary>设备回了 Modbus 异常（功能码不认、地址不存在……）。</summary>
    public sealed class ModbusRefusedException : InvalidOperationException
    {
        public byte Code { get; }
        public ModbusRefusedException(byte functionCode, ushort register, byte code)
            : base($"设备不认这次{(functionCode == 0x06 ? "写" : "读")}（功能码 0x{functionCode:X2}，寄存器 0x{register:X4}）：{Why(code)}") => Code = code;

        private static string Why(byte code) => code switch
        {
            0x01 => "不支持这个功能码（异常码 01）",
            0x02 => "没有这个地址（异常码 02）",
            0x03 => "写的数不合法（异常码 03）",
            _ => $"异常码 {code:X2}",
        };
    }

    public partial class BoxunShaker_ModbusRTU
    {
        private byte Station => ModbusStation(3);

        private Task<IDeviceTransport> GetTransportAsync() => OpenSerialAsync(parity: "Even", timeoutMs: IoTimeoutMs);

        // 一问一答。回话不对（站号、功能码、长度、校验）都报错，不拿 0 充数。
        private async Task<byte[]> ExchangeAsync(byte[] frame, int replyLength, ushort register, CancellationToken token)
        {
            var sem = GetInstanceLock();
            await sem.WaitAsync(token).ConfigureAwait(false);
            try
            {
                var recv = new byte[256];
                using var transport = await GetTransportAsync().ConfigureAwait(false);
                int len = await transport.SendAndReceiveAsync(frame, recv, IoTimeoutMs, token).ConfigureAwait(false);
                if (len >= 5 && recv[0] == frame[0] && recv[1] == (frame[1] | 0x80) && Crc16Modbus.VerifyPrefix(recv, 5))
                    throw new ModbusRefusedException(frame[1], register, recv[2]);
                if (len < replyLength) throw new TimeoutException($"设备回话不完整：要 {replyLength} 个字节，只收到 {len} 个");
                if (recv[0] != frame[0]) throw new InvalidOperationException($"回话的站号不对：要 {frame[0]}，来的是 {recv[0]}");
                if (recv[1] != frame[1]) throw new InvalidOperationException($"回话的功能码不对：要 0x{frame[1]:X2}，来的是 0x{recv[1]:X2}");
                if (!Crc16Modbus.VerifyPrefix(recv, replyLength)) throw new InvalidOperationException("回话的校验不对（线路上有干扰，或者串口的校验位设错了）");
                return recv.AsSpan(0, replyLength).ToArray();
            }
            finally
            {
                sem.Release();
            }
        }

        /// <summary>读 count 个寄存器（03 或 04）。</summary>
        private Task<ushort[]> ReadAsync(byte functionCode, ushort register, ushort count, CancellationToken token = default)
            => RetryOnTimeoutAsync(_logger, "读取", MaxRetries, RetryDelayMs, false, token, async () =>
            {
                var reply = await ExchangeAsync(ModbusRtuFrame.Read(Station, functionCode, register, count), 5 + count * 2, register, token).ConfigureAwait(false);
                if (reply[2] != count * 2) throw new InvalidOperationException($"回话里的数据长度不对：要 {count * 2}，来的是 {reply[2]}");
                var values = new ushort[count];
                for (int i = 0; i < count; i++) values[i] = (ushort)((reply[3 + i * 2] << 8) | reply[4 + i * 2]);
                return values;
            });

        private Task<ushort[]> ReadHoldingAsync(ushort register, ushort count = 1) => ReadAsync(0x03, register, count);

        // 只读区读通了的功能码：0 = 还不知道
        private byte _inputCode;

        /// <summary>读只读区（测量温度、转速）。「自动」时先用 04，设备不认（回异常或者不回）再用 03，哪个通了记下来。</summary>
        private async Task<ushort[]> ReadInputAsync(ushort register, ushort count)
        {
            var choice = (Parameters.GetValue<string>(InputCodeParameter) ?? "自动").Trim();
            if (choice == "04") return await ReadAsync(0x04, register, count).ConfigureAwait(false);
            if (choice == "03") return await ReadAsync(0x03, register, count).ConfigureAwait(false);
            if (_inputCode != 0) return await ReadAsync(_inputCode, register, count).ConfigureAwait(false);

            Exception first;
            try
            {
                var values = await ReadAsync(0x04, register, count).ConfigureAwait(false);
                _inputCode = 0x04;
                InfoLog("只读区用功能码 04 读通了");
                return values;
            }
            catch (Exception e) when (e is ModbusRefusedException or TimeoutException) { first = e; }
            try
            {
                var values = await ReadAsync(0x03, register, count).ConfigureAwait(false);
                _inputCode = 0x03;
                InfoLog($"只读区用功能码 04 读不通（{first.Message}），用 03 读通了");
                return values;
            }
            catch (Exception second)
            {
                throw new InvalidOperationException($"只读区 0x{register:X4} 用 04 和 03 都读不通。04：{first.Message}；03：{second.Message}", second);
            }
        }

        /// <summary>写一个寄存器（06），等设备原样回一帧才算写进去了。</summary>
        private Task WriteAsync(ushort register, ushort value, CancellationToken token = default)
            => RetryOnTimeoutAsync(_logger, "写入", MaxRetries, RetryDelayMs, false, token, async () =>
            {
                var frame = ModbusRtuFrame.WriteSingle(Station, register, value);
                var reply = await ExchangeAsync(frame, 8, register, token).ConfigureAwait(false);
                if (!reply.AsSpan().SequenceEqual(frame)) throw new InvalidOperationException($"写 0x{register:X4} 的回话和发出去的不一样，设备可能没采用");
                return true;
            });

        /// <summary>经网关连接时：读一下运行状态，有合法回话才算连上。</summary>
        protected override async Task<bool> OnConnectViaGatewayAsync()
        {
            try
            {
                var run = await ReadHoldingAsync(RegRun).ConfigureAwait(false);
                InfoLog($"网关连接成功，运行状态 {run[0]}");
                return true;
            }
            catch (Exception e)
            {
                ErrorLog("网关连接失败：" + e.Message);
                return false;
            }
        }
    }
}
