// SyringePump_Tricontinent_C3000 的一部分：通信层。整个驱动的说明在 SyringePump_Tricontinent_C3000.cs 里。
using DevicePlugins.Devices;
using MaxChemical.Core;
using MaxChemical.Logging;
using System.Collections.ObjectModel;
using System.ComponentModel.Composition;
using System.Diagnostics;

namespace SyringePump_Tricontinent_C3000
{
    public partial class SyringePump_Tricontinent_C3000
    {
        // ── DT 协议收发 ──

        /// <summary>一次 DT 交互的结果。</summary>
        private readonly struct DtReply
        {
            public bool Ok { get; init; }        // 通讯成功且状态字节里没有错误码
            public bool Idle { get; init; }      // 状态字节 bit5
            public string Data { get; init; }    // 状态字节之后的数据段
            public string Error { get; init; }   // 错误描述,无错时为 "无错误"
        }

        /// <summary>
        /// 发一条动作命令。动作命令要加 "R" 立即执行 —— 不加的话只会排进缓冲区,
        /// 泵照样回一个成功应答,但什么都不会动,这是 DT 协议最容易踩的坑。
        /// </summary>
        private Task<DtReply> SendActionAsync(string body) => ExchangeAsync(body + "R");

        /// <summary>发一条查询命令(? 开头)。查询是立即应答的,不加 R。</summary>
        private Task<DtReply> QuerySafeAsync(string body) => ExchangeAsync(body);

        private async Task<DtReply> ExchangeAsync(string body)
        {
            try
            {
                string raw = await _proto.QueryAsync(body);
                return ParseDtReply(raw);
            }
            catch (TimeoutException)
            {
                _logger?.LogWarning("命令 {Body} 无应答", body);
                return new DtReply { Ok = false, Idle = false, Data = "", Error = "无应答(检查拨码地址与接线)" };
            }
        }

        /// <summary>
        /// 拆一帧 DT 应答。到这里时结束符已经被剥掉,剩下 "/0" + 状态字节 + 数据。
        /// 前缀留给这里自己校验,是为了能把"收到脏数据"和"设备报错"区分开 ——
        /// 交给通用 Strip 剥的话,一帧不以 "/0" 开头的垃圾会被当成状态字节 '/',
        /// 解出 0x2F & 0b1111 = 0b1111 = "命令溢出",一个完全不存在的故障。
        /// </summary>
        private static DtReply ParseDtReply(string raw)
        {
            if (string.IsNullOrEmpty(raw))
                return new DtReply { Ok = false, Data = "", Error = "空应答" };

            if (!raw.StartsWith("/0", StringComparison.Ordinal))
                return new DtReply { Ok = false, Data = "", Error = $"应答格式非法 <{raw}>" };

            string body = raw.Substring(2);
            if (body.Length == 0)
                return new DtReply { Ok = false, Data = "", Error = "应答缺少状态字节" };

            int status = body[0];
            bool idle = (status & (1 << 5)) != 0;
            int code = status & 0b1111;
            string error = ErrorCodes.TryGetValue(code, out var msg) ? msg : $"未知错误码 0x{code:X}";

            return new DtReply
            {
                Ok = code == 0,
                Idle = idle,
                Data = body.Substring(1),
                Error = error
            };
        }

        /// <summary>
        /// 轮询 ?Q 直到泵空闲。对应 PyLabware 的 execute_when_ready ——
        /// 泵在忙的时候收到新命令会直接拒绝(命令溢出),所以移动类命令前后都要等。
        /// 超时后不抛异常,只记警告并放行:卡在这里会让整条配方停摆,
        /// 真出问题的话下一条命令自己会报错,信息更准确。
        /// </summary>
        private async Task WaitUntilIdleAsync()
        {
            var sw = Stopwatch.StartNew();
            while (sw.ElapsedMilliseconds < BusyWaitTimeoutMs)
            {
                var r = await QuerySafeAsync(CmdGetStatus);
                _lastIdle = r.Idle;
                if (r.Idle) return;
                await Task.Delay(BusyPollIntervalMs);
            }
            _logger?.LogWarning("等待泵空闲超过 {Timeout}ms 仍未就绪,继续下发后续命令", BusyWaitTimeoutMs);
        }

        /// <summary>
        /// 按「拨码地址」参数刷新命令前缀。
        /// 每条命令执行前调一次而不是构造时定死 —— 用户可能在设备属性里改地址,
        /// 改完不该要求重启软件。命令是串行执行的,这里不加锁。
        /// </summary>
        private void SyncAddress()
        {
            ComId = Parameters.GetValue<string>("DeviceId");
            string dial = (Parameters.GetValue<string>("拨码地址") ?? "0").Trim().ToUpperInvariant();
            if (SwitchAddresses.TryGetValue(dial, out var addr))
            {
                _proto.CommandPrefix = "/" + addr;
            }
            else
            {
                _logger?.LogWarning("无效的拨码地址 <{Dial}>,按 0 处理", dial);
                _proto.CommandPrefix = "/1";
            }
        }

        private string GetResolutionMode()
            => (Parameters.GetValue<string>("分辨率模式") ?? "N0").Trim().ToUpperInvariant();

        private double GetSyringeVolumeMl()
        {
            double v = AsciiLineProtocol.ParseDouble(Parameters.GetValue<string>("注射器规格") ?? "5", 5);
            return v <= 0 ? 5 : v;   // 防止有人填 0 导致除零
        }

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
                Framing = SerialFraming.AsciiLine,
                // 分帧靠这个三字节结束符。设错了会一直读到超时,
                // 表现为"命令有效但每条都慢 3 秒",很难查。
                ReplyTerminator = "\u0003\r\n",
            };
            return CreateTransportAsync(serialConfig);
        }
    }
}
