// PenMeter_BLE 的一部分：通信层。整个驱动的说明在 PenMeter_BLE.cs 里。
using DevicePlugins.Devices;
using MaxChemical.Core;
using MaxChemical.Logging;
using System.Collections.ObjectModel;
using System.ComponentModel.Composition;
using System.Diagnostics;
using System.Text;

namespace PenMeter_BLE
{
    public partial class PenMeter_BLE
    {
        // ── 拼帧 ──

        /// <summary>
        /// 收到一片字节。载体给什么就拼什么,与是蓝牙还是串口无关。
        ///
        /// 蓝牙尤其需要这一层:BLE 默认 MTU 只有 23,一次通知最多带 20 字节负载,
        /// 而本协议最长的帧是 27 字节 —— **一帧必然被拆成两次通知送到**。
        /// 反过来仪器推得快时也会几帧粘在一片里。所以这里维护一个滚动缓冲区,
        /// 反复取帧、把剩下的挪回开头,半帧、粘包、垃圾字节全靠 TryReadFrame 的
        /// 重同步兜住。
        ///
        /// **可能被并发调用**(BLE 的 ValueChanged 跑在线程池上),所以整段加锁。
        /// </summary>
        private void OnBytes(byte[] chunk)
        {
            if (chunk is null || chunk.Length == 0) return;

            var frames = new List<PenFrame>(4);

            lock (_rxLock)
            {
                // 最长的帧是 6 + 21 = 27 字节,4KB 还装不下说明收的全是垃圾
                if (_rxLen + chunk.Length > _rxBuf.Length)
                {
                    _logger.LogWarning("[笔式酸度计] 接收缓冲溢出,丢弃并重新同步");
                    _rxLen = 0;
                    if (chunk.Length > _rxBuf.Length) return;
                }

                Buffer.BlockCopy(chunk, 0, _rxBuf, _rxLen, chunk.Length);
                _rxLen += chunk.Length;

                int offset = 0;
                while (offset < _rxLen)
                {
                    if (!PenMeterProtocol.TryReadFrame(_rxBuf, offset, _rxLen - offset, out var frame, out int consumed))
                    {
                        if (consumed == 0) break;      // 数据不够,等下一片
                        offset += consumed;            // 重同步
                        continue;
                    }

                    offset += consumed;
                    if (frame is not null) frames.Add(frame);
                }

                if (offset > 0)
                {
                    _rxLen -= offset;
                    if (_rxLen > 0) Buffer.BlockCopy(_rxBuf, offset, _rxBuf, 0, _rxLen);
                }
            }

            // 派发放在锁外:Dispatch 会记日志、触发事件,拿着接收锁做这些事
            // 等于让日志 IO 卡住下一片数据的拼接。
            foreach (var f in frames) Dispatch(f);
        }

        private void Dispatch(PenFrame frame)
        {
            Volatile.Write(ref _lastFrameTicks, DateTime.UtcNow.Ticks);
            _firstFrame?.TrySetResult(true);

            // 手册目前只定义了 0x10 一种机器类型,但备注里写着"(2) ...",
            // 说明以后会有别的型号。不是本机型的帧直接忽略,免得把别人的数据
            // 当成自己的填进快照。
            if (frame.MachineType != PenMeterProtocol.MachineTypePen) return;

            try
            {
                switch (frame.Func)
                {
                    case PenFunc.MeasureData:
                        _measure = PenMeterProtocol.ParseMeasure(frame.Data);
                        break;

                    case PenFunc.ModeData:
                        // 这一帧只带模式/电量/校准信息,测量值沿用上一帧
                        _measure = PenMeterProtocol.ParseModeData(frame.Data, _measure);
                        break;

                    case PenFunc.SettingData:
                        _settings = PenSettings.Parse(frame.Data);
                        break;

                    case PenFunc.CalibrationData:
                        _calibration = PenMeterProtocol.ParseCalibration(frame.Data);
                        break;

                    case PenFunc.WorkModeChanged:
                        if (frame.Data.Length >= 1)
                        {
                            Volatile.Write(ref _workMode, frame.Data[0]);
                            _logger.LogInformation(
                                $"[笔式酸度计] 工作模式切换为 {PenMeterProtocol.WorkModeText(frame.Data[0])}");
                        }
                        break;

                    case PenFunc.AlarmSignal:
                        if (frame.Data.Length >= 1) Volatile.Write(ref _alarm, frame.Data[0]);
                        break;

                    case PenFunc.ErrorCode:
                        if (frame.Data.Length >= 1)
                        {
                            Volatile.Write(ref _errorCode, frame.Data[0]);
                            _logger.LogWarning($"[笔式酸度计] 仪器上报错误编号 {frame.Data[0]}");
                        }
                        break;
                }
            }
            catch (Exception ex)
            {
                _logger.LogWarning($"[笔式酸度计] 功能码 0x{frame.Func:X2} 解析失败: {ex.Message}");
            }
        }

        /// <summary>
        /// 发一帧。**必须 await,不要改回同步阻塞** —— 蓝牙那条路径下,
        /// 命令处理链有可能就跑在 UI 线程上,在那儿阻塞等 WinRT 异步操作
        /// 轻则界面冻住、重则死锁。理由写在 IPenLink.WriteAsync 上。
        /// </summary>
        private async Task<bool> WriteRawAsync(byte[] frame)
        {
            IPenLink? link;
            lock (_linkLock) link = _link;

            if (link is null || !link.IsOpen)
            {
                _logger.LogWarning("[笔式酸度计] 链路未打开,命令没有发出");
                return false;
            }

            try
            {
                using var cts = new CancellationTokenSource(TimeSpan.FromSeconds(10));
                if (await link.WriteAsync(frame, cts.Token).ConfigureAwait(false)) return true;
                _logger.LogError($"[笔式酸度计] 发送失败:{link.LastError}");
                return false;
            }
            catch (Exception ex)
            {
                _logger.LogError(ex, "[笔式酸度计] 发送异常");
                return false;
            }
        }
    }
}
