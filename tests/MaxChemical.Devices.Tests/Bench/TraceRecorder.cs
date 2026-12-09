using System.Text;

namespace MaxChemical.Devices.Tests.Bench;

/// <summary>
/// 录一段驱动行为：发了哪些帧、收到什么、调了连接管理器的哪些读写。
///
/// 通过 AsyncLocal 挂在当前异步流上：命令里启动的后台任务、定时器也会写到同一个录制器。
/// 录制结束（Close）后再写入的一律丢掉，免得一条命令留下的后台循环混进下一条命令的记录。
///
/// 为了让结果稳定：同一条记录第三次出现时（轮询循环、失败重试）就停止录制，只记一句「之后开始重复」。
/// 允许出现两次，是因为正常命令也会把同一帧发两遍（启动 / 停止写同一个地址、写完再读回校验）。
/// 这样循环转了几圈、重试了几次（取决于时间）基本不影响记录；仍然受时间影响的段落由 DriverRunner 的多次运行比对兜住。
/// </summary>
public sealed class TraceRecorder
{
    private static readonly AsyncLocal<TraceRecorder?> CurrentSlot = new();

    private readonly object _lock = new();
    private readonly List<string> _lines = new();
    private readonly Dictionary<string, int> _seen = new();
    private const int StopAtOccurrence = 3;
    private bool _closed;
    private bool _repeating;

    public static TraceRecorder? Current => CurrentSlot.Value;

    /// <summary>把当前异步流挂到这个录制器上，返回的对象 Dispose 时恢复。</summary>
    public IDisposable Activate()
    {
        var previous = CurrentSlot.Value;
        CurrentSlot.Value = this;
        return new Restore(previous);
    }

    /// <summary>记一条通讯事件（参与重复检测）。</summary>
    public void Event(string line)
    {
        lock (_lock)
        {
            if (_closed || _repeating) return;
            _seen[line] = _seen.TryGetValue(line, out var n) ? n + 1 : 1;
            if (_seen[line] >= StopAtOccurrence)
            {
                _repeating = true;
                _lines.Add("…（之后开始重复，不再记录）");
                return;
            }
            _lines.Add(line);
        }
    }

    /// <summary>记一条说明（不参与重复检测，重复之后也照记，比如命令结果）。</summary>
    public void Note(string line)
    {
        lock (_lock)
        {
            if (_closed) return;
            _lines.Add(line);
        }
    }

    public IReadOnlyList<string> Close()
    {
        lock (_lock)
        {
            _closed = true;
            return _lines.ToList();
        }
    }

    public static string Hex(byte[] buffer, int offset, int count)
    {
        var sb = new StringBuilder(count * 3);
        for (int i = 0; i < count; i++)
        {
            if (i > 0) sb.Append(' ');
            sb.Append(buffer[offset + i].ToString("X2"));
        }
        return sb.ToString();
    }

    /// <summary>ASCII 协议的帧按文本显示，控制字符转义。</summary>
    public static string Ascii(byte[] buffer, int offset, int count)
    {
        var sb = new StringBuilder("\"");
        for (int i = 0; i < count; i++)
        {
            var b = buffer[offset + i];
            sb.Append(b switch
            {
                (byte)'\r' => "\\r",
                (byte)'\n' => "\\n",
                (byte)'"' => "\\\"",
                (byte)'\\' => "\\\\",
                >= 0x20 and < 0x7F => ((char)b).ToString(),
                _ => $"\\x{b:X2}",
            });
        }
        return sb.Append('"').ToString();
    }

    private sealed class Restore : IDisposable
    {
        private readonly TraceRecorder? _previous;
        public Restore(TraceRecorder? previous) => _previous = previous;
        public void Dispose() => CurrentSlot.Value = _previous;
    }
}
