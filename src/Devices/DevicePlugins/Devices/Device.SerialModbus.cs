// Device（设备基类）的一部分：串口 / Modbus RTU 驱动共用的通信小工具（2026-12-14）。基类的说明在 Device.cs 里。
// 这几样以前是每个串口驱动各抄一份，一个字不差或者只差排版；现在只留这一份，驱动里各剩一行。
using System;
using System.Threading;
using System.Threading.Tasks;
using MaxChemical.Core;
using MaxChemical.Logging;

namespace DevicePlugins.Devices
{
    public abstract partial class Device
    {
        /// <summary>
        /// 按设备的连接设置（串口号、波特率、校验位、数据位、停止位）开一条通信通道；没填的用这里给的默认值。
        /// </summary>
        /// <param name="timeoutMs">读、写各等多久</param>
        /// <param name="lenient">波特率 / 数据位填的不是数字时：true 用默认值，false 直接报错（各驱动原来的做法不一样，照旧）</param>
        /// <param name="more">还要另外设的（按行收发、结束符这些）</param>
        protected Task<IDeviceTransport> OpenSerialAsync(int baudRate = 9600, string parity = "None", int dataBits = 8,
            int timeoutMs = 3000, bool lenient = false, Action<SerialPortConfig>? more = null)
        {
            int Number(string key, int fallback)
            {
                var text = Parameters.GetValue<string>(key);
                if (lenient) return int.TryParse(text, out var n) ? n : fallback;
                return int.Parse(text ?? fallback.ToString());
            }
            var config = new SerialPortConfig
            {
                PortName = Parameters.GetValue<string>("串口号") ?? "COM1",
                BaudRate = Number("波特率", baudRate),
                Parity = Parameters.GetValue<string>("校验位") ?? parity,
                DataBits = Number("数据位", dataBits),
                StopBits = Parameters.GetValue<string>("停止位") ?? "One",
                ReadTimeoutMs = timeoutMs,
                WriteTimeoutMs = timeoutMs,
            };
            more?.Invoke(config);
            return CreateTransportAsync(config);
        }

        /// <summary>占住这台设备的锁，开通道，发一帧（不等回话），关通道。</summary>
        /// <param name="open">驱动自己开通道的方法（各驱动的串口默认值不一样）</param>
        protected async Task<bool> SendOnceAsync(Func<Task<IDeviceTransport>> open, byte[] buffers, int offset, int count, CancellationToken token)
        {
            var sem = GetInstanceLock();
            await sem.WaitAsync(token).ConfigureAwait(false);
            try
            {
                using var transport = await open().ConfigureAwait(false);
                return await transport.SendAsync(buffers, offset, count, token).ConfigureAwait(false);
            }
            finally
            {
                sem.Release();
            }
        }

        /// <summary>
        /// 超时了就隔一会儿再试，一共试 maxRetries 次；都超时就报超时。
        /// 不是超时的错（协议不对、校验不对）不重试，直接往外抛。
        /// </summary>
        /// <param name="what">日志里写「读取」还是「写入」</param>
        /// <param name="logOtherErrors">不是超时的错要不要先记一条错误日志再抛（读的那几处原来记，写的不记）</param>
        protected async Task<T> RetryOnTimeoutAsync<T>(ILogService? log, string what, int maxRetries, int retryDelayMs,
            bool logOtherErrors, CancellationToken token, Func<Task<T>> once)
        {
            Exception? lastException = null;
            for (int attempt = 1; attempt <= maxRetries; attempt++)
            {
                try
                {
                    return await once().ConfigureAwait(false);
                }
                catch (TimeoutException ex)
                {
                    lastException = ex;
                    if (attempt < maxRetries)
                    {
                        log?.LogWarning("Modbus " + what + "超时 (第 {Attempt}/{Total} 次),{Delay}ms 后重试",
                            attempt, maxRetries, retryDelayMs);
                        await Task.Delay(retryDelayMs, token).ConfigureAwait(false);
                    }
                }
                catch (Exception ex) when (logOtherErrors)
                {
                    log?.LogError(ex, "Modbus " + what + "失败(非超时,不重试)");
                    throw;
                }
            }
            throw new TimeoutException($"Modbus {what}失败,{maxRetries} 次尝试后仍超时", lastException);
        }

        /// <summary>把一段字节原地倒过来（高低字节序互换时用）。</summary>
        protected static void ReverseArray(byte[] buffers)
        {
            if (buffers == null || buffers.Length == 0)
                throw new ArgumentException("输入数据为空", nameof(buffers));
            Array.Reverse(buffers);
        }

        /// <summary>从 Modbus RTU 读的回话里取出数据段（站号、功能码、长度之后，CRC 之前）。异常回话、长度对不上都报错。</summary>
        protected static byte[] ExtractPayload(byte[] frame)
        {
            if (frame == null || frame.Length < 5)
                throw new ArgumentException("报文长度无效");
            if (frame[1] >= 0x80)
                throw new ArgumentException($"Modbus 异常响应，异常码：{frame[2]:X2}");
            byte dataLen = frame[2];
            int dataStartIndex = 3;
            int crcIndex = dataStartIndex + dataLen;
            if (frame.Length < crcIndex + 2)
                throw new ArgumentException("Modbus RTU 报文长度不匹配");
            byte[] data = new byte[dataLen];
            Array.Copy(frame, dataStartIndex, data, 0, dataLen);
            return data;
        }
    }
}
