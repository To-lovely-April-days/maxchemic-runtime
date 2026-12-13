// PhMeter_TouchScreen 的一部分：通信层。整个驱动的说明在 PhMeter_TouchScreen.cs 里。
using DevicePlugins.Devices;
using MaxChemical.Core;
using MaxChemical.Logging;
using System.Collections.ObjectModel;
using System.ComponentModel.Composition;
using System.Diagnostics;
using System.IO.Ports;
using System.Text;

namespace PhMeter_TouchScreen
{
    public partial class PhMeter_TouchScreen
    {
        // ── 连接管理 ──

        protected override async Task<bool> OnConnectAsync()
        {
            var portName = Parameters.GetValue<string>("串口号");
            if (string.IsNullOrWhiteSpace(portName))
            {
                _logger.LogError("[触摸屏酸度计] 未配置串口号");
                return false;
            }

            _logger.LogInformation(
                $"[触摸屏酸度计 {SourceStamp}] 连接 {portName} @ 9600/8/N/1(手册规定,不可改)。" +
                $"本机现有串口:{string.Join("、", SerialPortOptions.Scan())}");

            // DTR/RTS 两种接法都试一遍。
            //
            // 这两根线在纯 TTL 接法里通常没有意义,但 USB-TTL 芯片会把它们引出来,
            // 而有的板子拿它当复位脚、有的仪器拿它当"上位机在线"的判据。
            // 到底该置位还是不置位,只有真机知道 —— 与其让人猜,不如两种都试。
            foreach (bool assertDtrRts in new[] { true, false })
            {
                if (await TryHandshakeAsync(portName, assertDtrRts).ConfigureAwait(false))
                    return true;

                CloseInternal();
            }

            _logger.LogError(
                $"[触摸屏酸度计] {portName} 握手失败。" + DiagnoseRaw() +
                "\r\n可依次排查:① 串口号是否选对(设备管理器里看仪器插拔时哪个口出现/消失);" +
                "② USB 线是否插牢、仪器是否已开机并停在测量界面;" +
                "③ 该口是否被别的软件占着(厂家自带的上位机、串口调试助手)。");
            CloseInternal();
            return false;
        }

        /// <summary>按一种 DTR/RTS 接法开口并握手。</summary>
        private async Task<bool> TryHandshakeAsync(string portName, bool assertDtrRts)
        {
            CloseInternal();

            lock (_rawLock) { _rawPeekLen = 0; _rawTotal = 0; }

            // 登记占用：和 Runtime 的串口通道或别的设备配到同一个口时，给出明确原因而不是「拒绝访问」
            var owner = $"{GetType().Name}/{(string.IsNullOrEmpty(DeviceId) ? GetHashCode().ToString() : DeviceId)}";
            if (!SerialPortOwnership.TryAcquire(portName, owner, out var otherOwner))
            {
                _logger.LogError($"[触摸屏酸度计] {portName} 已被 {otherOwner} 占用,不能打开。检查是不是两台设备配了同一个串口号。");
                return false;
            }
            _ownedPortName = portName;
            _ownedBy = owner;

            try
            {
                var port = new SerialPort(portName, 9600, Parity.None, 8, StopBits.One)
                {
                    // 读超时决定接收线程空转的节奏。200ms 既不会把 CPU 吃满,
                    // 也不会让"停止"指令等太久。
                    ReadTimeout = 200,
                    WriteTimeout = 1000,
                    DtrEnable = assertDtrRts,
                    RtsEnable = assertDtrRts,
                };
                port.Open();
                port.DiscardInBuffer();
                port.DiscardOutBuffer();

                lock (_portLock) _port = port;
            }
            catch (Exception ex)
            {
                _logger.LogError(ex, $"[触摸屏酸度计] 打开串口 {portName} 失败(DTR/RTS={assertDtrRts})");
                return false;
            }

            StartReceiver();

            // 开串口可能刚把仪器复位过,先静置一下再说话。见 SettleAfterOpenMs。
            await Task.Delay(SettleAfterOpenMs).ConfigureAwait(false);

            for (int attempt = 1; attempt <= HandshakeRetries; attempt++)
            {
                var tcs = new TaskCompletionSource<bool>(TaskCreationOptions.RunContinuationsAsynchronously);
                _handshake = tcs;

                // 先补一个"请求断开包"。上一次连接没正常收尾的话,仪器可能还认为
                // 自己连着上位机;先让它断干净,再请求连接。仪器对断开包不回应,
                // 发完稍等一下即可。手册说这个包不是必需的,这里是拿它清场。
                if (attempt > 1)
                {
                    WriteRaw(TouchPhProtocol.BuildDisconnect());
                    await Task.Delay(200).ConfigureAwait(false);
                }

                if (!WriteRaw(TouchPhProtocol.BuildConnect()))
                {
                    _handshake = null;
                    return false;
                }

                var finished = await Task.WhenAny(tcs.Task, Task.Delay(HandshakeTimeoutMs)).ConfigureAwait(false);
                _handshake = null;

                if (finished == tcs.Task)
                {
                    _logger.LogInformation(
                        $"[触摸屏酸度计] 握手成功({portName},DTR/RTS={assertDtrRts},第 {attempt} 次)");
                    Volatile.Write(ref _lastFrameTicks, DateTime.UtcNow.Ticks);
                    return true;
                }

                _logger.LogWarning(
                    $"[触摸屏酸度计] 第 {attempt} 次握手无回应(DTR/RTS={assertDtrRts})。" + DiagnoseRaw());
            }

            return false;
        }

        /// <summary>
        /// 把线上收到的原始字节说清楚。
        ///
        /// "握手无回应"这一句对两种截然不同的情况长得一模一样:
        ///   · 一个字节都没收到 —— 串口选错、线没插、仪器没开、口被别人占着;
        ///   · 收到一堆解不开的字节 —— 线通着,但波特率或接线不对。
        /// 两者的排查方向完全相反,所以必须分清。
        /// </summary>
        private string DiagnoseRaw()
        {
            long total;
            string hex;
            lock (_rawLock)
            {
                total = _rawTotal;
                hex = _rawPeekLen == 0
                    ? ""
                    : BitConverter.ToString(_rawPeek, 0, _rawPeekLen).Replace('-', ' ');
            }

            if (total == 0)
                return "串口上**一个字节都没收到** —— 说明线路根本不通:" +
                       "串口号选错、USB 线没插好、仪器没开机,或者这个口正被别的软件占着。";

            return $"串口上收到了 {total} 字节,但没有一个能解成合法帧(帧头 0x15 / 包尾 0x16)。" +
                   $"说明线是通的、但数据对不上 —— 多半是串口号选到了别的设备。开头这些字节:{hex}";
        }

        protected override Task<bool> OnDisconnectAsync()
        {
            // 请求断开包不是必需的(手册原话),但发了之后仪器屏幕右上角的电脑
            // 图标会消失,对操作员更友好。仪器不回应答,发完直接关。
            try { WriteRaw(TouchPhProtocol.BuildDisconnect()); } catch { /* 收尾：关不掉、停不了也不影响后面，不用管 */ }

            CloseInternal();
            return Task.FromResult(true);
        }

        protected override Task<bool> OnCheckConnectionAsync()
        {
            // 没有"心跳命令"可发 —— 判活只能看仪器还在不在推包。
            lock (_portLock)
            {
                if (_port is null || !_port.IsOpen) return Task.FromResult(false);
            }

            var last = new DateTime(Volatile.Read(ref _lastFrameTicks), DateTimeKind.Utc);
            bool alive = (DateTime.UtcNow - last).TotalMilliseconds < StaleThresholdMs;
            if (!alive)
                _logger.LogWarning($"[触摸屏酸度计] 已超过 {StaleThresholdMs}ms 没收到推包");
            return Task.FromResult(alive);
        }

        protected override void OnShutdown()
        {
            CloseInternal();
            base.OnShutdown();
        }

        protected override void Dispose(bool disposing)
        {
            if (disposing) CloseInternal();
            base.Dispose(disposing);
        }

        private void CloseInternal()
        {
            _rxRunning = false;

            var thread = _rxThread;
            _rxThread = null;
            // 接收线程最长阻塞一个 ReadTimeout(200ms),给 1 秒足够它自己退出。
            // join 不成也不强杀 —— 强杀会让串口句柄悬着,下次打开报"拒绝访问"。
            try { thread?.Join(1000); } catch { /* 收尾：关不掉、停不了也不影响后面，不用管 */ }

            lock (_portLock)
            {
                try { _port?.Close(); } catch { /* 收尾：关不掉、停不了也不影响后面，不用管 */ }
                try { _port?.Dispose(); } catch { /* 收尾：关不掉、停不了也不影响后面，不用管 */ }
                _port = null;
            }
            if (_ownedPortName != null && _ownedBy != null)
            {
                SerialPortOwnership.Release(_ownedPortName, _ownedBy);
            }
            _ownedPortName = null;
            _ownedBy = null;

            _latest = null;
            _handshake = null;

            lock (_recordLock)
            {
                _recordSink = null;
                _recordDone?.TrySetResult(false);
                _recordDone = null;
            }
        }

        // ── 接收线程 ──

        private void StartReceiver()
        {
            _rxRunning = true;
            _rxThread = new Thread(ReceiveLoop)
            {
                IsBackground = true,
                Name = $"TouchPhMeter-RX-{DeviceId}"
            };
            _rxThread.Start();
        }

        /// <summary>
        /// 收帧主循环。
        ///
        /// 用独立线程 + 阻塞读,而不是 SerialPort.DataReceived:
        /// DataReceived 在 .NET 上跑在串口内部的线程池回调里,重入与顺序都不好把握,
        /// 而这台仪器是持续推流,正好适合一根专线一直读。
        ///
        /// 缓冲区策略:收到的字节追加到 _buf 尾部,从头反复取帧,取完把剩余字节
        /// 挪到开头。半帧、粘包、垃圾字节都由 TryReadFrame 的重同步兜住。
        /// </summary>
        private void ReceiveLoop()
        {
            var buf = new byte[4096];
            int len = 0;
            var chunk = new byte[512];

            while (_rxRunning)
            {
                SerialPort? port;
                lock (_portLock) port = _port;
                if (port is null || !port.IsOpen) break;

                int read;
                try
                {
                    read = port.Read(chunk, 0, chunk.Length);
                }
                catch (TimeoutException)
                {
                    continue;                       // 正常:这段时间仪器没推东西
                }
                catch (Exception ex)
                {
                    if (_rxRunning)
                        _logger.LogWarning($"[触摸屏酸度计] 串口读取中断: {ex.Message}");
                    break;
                }

                if (read <= 0) continue;

                // 先把原始字节留个证,再谈解析。见 _rawPeek 的说明。
                lock (_rawLock)
                {
                    _rawTotal += read;
                    int room = _rawPeek.Length - _rawPeekLen;
                    if (room > 0)
                    {
                        int n = Math.Min(room, read);
                        Buffer.BlockCopy(chunk, 0, _rawPeek, _rawPeekLen, n);
                        _rawPeekLen += n;
                    }
                }

                // 缓冲区放不下就说明一直在收垃圾(正常帧最长 73 字节),清空重来,
                // 免得越积越多、每轮都从头扫一遍 4KB。
                if (len + read > buf.Length)
                {
                    _logger.LogWarning("[触摸屏酸度计] 接收缓冲溢出,丢弃并重新同步");
                    len = 0;
                    if (read > buf.Length) continue;
                }

                Buffer.BlockCopy(chunk, 0, buf, len, read);
                len += read;

                int offset = 0;
                while (offset < len)
                {
                    if (!TouchPhProtocol.TryReadFrame(buf, offset, len - offset, out var frame, out int consumed))
                    {
                        if (consumed == 0) break;   // 数据不够,等下一轮
                        offset += consumed;         // 重同步
                        continue;
                    }

                    offset += consumed;
                    if (frame is not null) Dispatch(frame);
                }

                // 把没消费完的挪到开头
                if (offset > 0)
                {
                    len -= offset;
                    if (len > 0) Buffer.BlockCopy(buf, offset, buf, 0, len);
                }
            }
        }

        private void Dispatch(TouchPhFrame frame)
        {
            Volatile.Write(ref _lastFrameTicks, DateTime.UtcNow.Ticks);

            // **收到任意一个合法帧就算连上了**,不只认 ConnectAck。
            // 手册写的是"仪器把请求连接包原封不动返回",但固件不见得都这么老实 ——
            // 有的直接开始推测量包。既然帧头、长度、包尾三项都对上了,
            // 对面就是这台仪器,没有理由因为它没回显就判失败。
            _handshake?.TrySetResult(true);

            switch (frame.Kind)
            {
                case TouchPhFrameKind.ConnectAck:
                    break;

                case TouchPhFrameKind.Params:
                    try { _latest = TouchPhProtocol.ParseParams(frame.Data); }
                    catch (Exception ex) { _logger.LogWarning($"[触摸屏酸度计] 测量包解析失败: {ex.Message}"); }
                    break;

                case TouchPhFrameKind.Record:
                    lock (_recordLock)
                    {
                        if (_recordSink is null) break;    // 没人在等记录,丢掉
                        try { _recordSink.Add(TouchPhProtocol.ParseRecord(frame.Data)); }
                        catch (Exception ex) { _logger.LogWarning($"[触摸屏酸度计] 记录包解析失败: {ex.Message}"); }
                    }
                    break;

                case TouchPhFrameKind.RecordEnd:
                    lock (_recordLock) _recordDone?.TrySetResult(true);
                    break;
            }
        }

        private bool WriteRaw(byte[] frame)
        {
            try
            {
                lock (_portLock)
                {
                    if (_port is null || !_port.IsOpen) return false;
                    _port.Write(frame, 0, frame.Length);
                }
                return true;
            }
            catch (Exception ex)
            {
                _logger.LogError(ex, "[触摸屏酸度计] 串口写入失败");
                return false;
            }
        }
    }
}
