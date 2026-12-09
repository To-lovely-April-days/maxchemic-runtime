using System;
using System.Collections.Generic;
using System.Linq;
using System.Text;
using System.Text.RegularExpressions;
using System.Threading;

namespace MaxChemical.Core
{
    /// <summary>
    /// 日志消息缓存：收集日志，每 200ms 把新增的一批推给订阅方。缓存里最多留 MaxLogCount 条（默认 1000），
    /// 订阅方来不及取时丢掉最早的。
    ///
    /// 不依赖任何界面框架：LogMessageReceived 在线程池线程上触发，订阅方要自己切回界面线程
    /// （WPF 用 Dispatcher，Runtime 里直接转发给 SignalR）。全部方法线程安全。
    /// </summary>
    public sealed class LogMessageCache
    {
        private static readonly Lazy<LogMessageCache> _lazy =
            new Lazy<LogMessageCache>(() => new LogMessageCache(), LazyThreadSafetyMode.ExecutionAndPublication);

        private const int FlushIntervalMs = 200;

        // 待推送的日志，受 _msgLock 保护
        private readonly Queue<LogMessage> _logMessages = new Queue<LogMessage>();
        private readonly object _msgLock = new object();

        private volatile int _maxLogCount = 1000;

        private readonly System.Threading.Timer _timer;
        // 1 = 正在推送；防止订阅方处理慢时定时器重入、并发推送
        private int _flushing;
        private volatile bool _stopped;

        private LogMessageCache()
        {
            _timer = new System.Threading.Timer(_ => Flush(), null, FlushIntervalMs, FlushIntervalMs);
        }

        /// <summary>
        /// 获取日志记录缓存实例
        /// </summary>
        public static LogMessageCache Instance => _lazy.Value;

        /// <summary>
        /// 日志记录最大缓存数（大于 0 才生效）
        /// </summary>
        public int MaxLogCount
        {
            get => _maxLogCount;
            set
            {
                if (value <= 0 || value == _maxLogCount) return;
                lock (_msgLock)
                {
                    _maxLogCount = value;
                    while (_logMessages.Count > value) _logMessages.Dequeue();
                }
            }
        }

        /// <summary>
        /// 日志消息接收事件 缓存容器 -> 订阅方（在线程池线程上触发；订阅/取消订阅本身线程安全）
        /// </summary>
        public event EventHandler<List<LogMessage>>? LogMessageReceived;

        #region 添加日志记录的相关公共方法

        public void AddTrace(string templateMessage, params object[] args) => AddLogMessage(LogMessageLevel.Trace, templateMessage, args);

        public void AddDebug(string templateMessage, params object[] args) => AddLogMessage(LogMessageLevel.Debug, templateMessage, args);

        public void AddInfo(string templateMessage, params object[] args) => AddLogMessage(LogMessageLevel.Info, templateMessage, args);

        public void AddWarn(string templateMessage, params object[] args) => AddLogMessage(LogMessageLevel.Warn, templateMessage, args);

        public void AddError(string templateMessage, params object[] args) => AddLogMessage(LogMessageLevel.Err, templateMessage, args);

        public void AddCritical(string templateMessage, params object[] args) => AddLogMessage(LogMessageLevel.Crit, templateMessage, args);

        #endregion

        /// <summary>
        /// 应用程序退出时调用：清空缓存并停止推送。之后添加的日志会被忽略。
        /// </summary>
        public void Clear()
        {
            _stopped = true;
            _timer.Dispose();
            lock (_msgLock)
            {
                _logMessages.Clear();
            }
        }

        /// <summary>
        /// 定时把缓存里的日志整批推给订阅方
        /// </summary>
        private void Flush()
        {
            if (_stopped) return;
            var handler = LogMessageReceived;
            // 没人订阅时日志留在缓存里（最多 MaxLogCount 条），等有人订阅再推
            if (handler is null) return;
            if (Interlocked.Exchange(ref _flushing, 1) == 1) return;

            try
            {
                List<LogMessage> batch;
                lock (_msgLock)
                {
                    if (_logMessages.Count == 0) return;
                    batch = new List<LogMessage>(_logMessages);
                    _logMessages.Clear();
                }

                try
                {
                    handler.Invoke(this, batch);
                }
                catch (Exception ex)
                {
                    // 订阅方出错不能让定时器停掉，也不能再写日志（会递归），只输出到调试器
                    System.Diagnostics.Debug.WriteLine($"LogMessageCache 订阅方处理日志出错：{ex}");
                }
            }
            finally
            {
                Volatile.Write(ref _flushing, 0);
            }
        }

        /// <summary>
        /// 添加日志消息（线程安全，按调用顺序入队，满了丢最早的）
        /// </summary>
        private void AddLogMessage(LogMessageLevel level, string templateMessage, params object[] args)
        {
            if (_stopped) return;

            var msg = new LogMessage
            {
                Timestamp = DateTime.Now.ToString("HH:mm:ss"),
                Level = level.ToString(),
                Content = ParseMessageTemplate(templateMessage, args)
            };

            lock (_msgLock)
            {
                while (_logMessages.Count >= _maxLogCount)
                {
                    _logMessages.Dequeue();
                }
                _logMessages.Enqueue(msg);
            }
        }

        /// <summary>
        /// 解析模板化的字符串：依次用 args 替换 {任意文本}
        /// </summary>
        private static string ParseMessageTemplate(string templateMessage, params object[] args)
        {
            if (string.IsNullOrWhiteSpace(templateMessage))
            {
                return "";
            }

            if (args == null || args.Length == 0)
            {
                return templateMessage;
            }

            try
            {
                int index = 0;

                return Regex.Replace(templateMessage, "\\{[^{}]*\\}", match =>
                {
                    if (index < args.Length)
                    {
                        return string.Format("{0}", args[index++]);
                    }
                    return match.Value;
                });
            }
            catch (Exception)
            {
                return templateMessage;
            }
        }
    }

    /// <summary>
    /// 日志记录实体对象
    /// </summary>
    public sealed class LogMessage
    {
        /// <summary>
        /// 时间
        /// </summary>
        public string Timestamp { get; set; } = "";

        /// <summary>
        /// 日志的严重等级
        /// </summary>
        public string Level { get; set; } = "";

        /// <summary>
        /// 日志的来源
        /// </summary>
        public string Source { get; set; } = "";

        /// <summary>
        /// 日志的内容
        /// </summary>
        public string Content { get; set; } = "";
    }


    /// <summary>
    /// 日志记录的严重等级
    /// </summary>
    public enum LogMessageLevel
    {
        Trace,
        Debug,
        Info,
        Warn,
        Err,
        Crit
    }
}
