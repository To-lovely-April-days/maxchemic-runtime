using System.Text;
using System.Text.Json;
using System.Threading.Channels;
using MaxChemical.Contracts;
using MaxChemical.Runtime.Core.Alarms;
using Microsoft.Extensions.Hosting;
using Microsoft.Extensions.Logging;
using Microsoft.Extensions.Options;

namespace MaxChemical.Runtime.Core.History;

/// <summary>
/// 写库（架构 4.7）：记录先进一个有界队列，后台按批写（一批一个事务）。流程运行从不等写库。
///
/// 数据库写不进去时：这一批按顺序记到本机文件（SpoolFolder，每批一个 .jsonl），报一条警告；之后每隔 RetrySeconds
/// 先按顺序把本机文件补写进去，补完才接着直接写（先后顺序不乱）。补写成功后警告自动恢复。
/// 能连上数据库、但某一批写不进去：一条一条重试，数据本身有问题的那几条挪到 SpoolFolder/bad（报警、记个数），不挡后面的；
/// 重试到一半数据库断了，没写的记回本机等补写。
/// 队列满了：设备读数直接丢（记个数），运行 / 步骤 / 变量 / 报警记录绕过队列直接记到本机文件。
/// </summary>
public sealed class HistoryWriter : BackgroundService
{
    private const string AlarmKey = "history:store";
    private const string BadAlarmKey = "history:bad";

    private readonly HistoryOptions _options;
    private readonly AlarmService _alarms;
    private readonly TimeProvider _time;
    private readonly ILogger<HistoryWriter> _logger;
    private readonly Channel<HistoryItem> _queue;
    private readonly object _spoolLock = new();
    private readonly string _spoolFolder;
    private long _spoolSeq;
    private long _dropped;
    private long _spooled;
    private long _bad;
    private int _queued;
    private volatile bool _healthy = true;
    private string? _lastError;
    private DateTimeOffset? _lastErrorAt;
    private DateTimeOffset? _lastWriteAt;
    private DateTimeOffset _nextRetry;

    public HistoryWriter(IOptions<HistoryOptions> options, AlarmService alarms, TimeProvider time, ILogger<HistoryWriter> logger)
    {
        _options = options.Value;
        _alarms = alarms;
        _time = time;
        _logger = logger;
        Store = new HistoryStore(_options, logger);
        _queue = Channel.CreateBounded<HistoryItem>(new BoundedChannelOptions(Math.Max(100, _options.QueueCapacity))
        {
            SingleReader = true,
            FullMode = BoundedChannelFullMode.Wait,   // 只用 TryWrite：满了 TryWrite 返回 false，由这里决定丢还是记本机
        });
        _spoolFolder = Path.IsPathRooted(_options.SpoolFolder) ? _options.SpoolFolder : Path.Combine(AppContext.BaseDirectory, _options.SpoolFolder);
        Directory.CreateDirectory(_spoolFolder);
        _spooled = CountSpooled();
        // 上次退出时还有没补写的：按「不正常」开始，补完了把上次报的警告恢复掉
        if (_spooled > 0) _healthy = false;
    }

    public HistoryStore Store { get; }

    /// <summary>还有没写进库的（队列里或本机文件里）。</summary>
    public bool HasPending => Volatile.Read(ref _queued) > 0 || Interlocked.Read(ref _spooled) > 0;

    public HistoryStatusDto Status() => new(
        Store.Kind == HistoryStore.Dialect.MySql ? "MySql" : "Local", Store.Where, _healthy && Interlocked.Read(ref _spooled) == 0,
        Volatile.Read(ref _queued), Interlocked.Read(ref _spooled), Interlocked.Read(ref _dropped), Interlocked.Read(ref _bad), _lastError, _lastErrorAt, _lastWriteAt);

    public void Enqueue(HistoryItem item)
    {
        if (_queue.Writer.TryWrite(item))
        {
            Interlocked.Increment(ref _queued);
            return;
        }
        if (item is SampleItem)
        {
            if (Interlocked.Increment(ref _dropped) % 1000 == 1)
                _logger.LogWarning("写库队列满了，丢掉设备读数（已丢 {Count} 条）", Interlocked.Read(ref _dropped));
            return;
        }
        // 运行 / 步骤记录不能丢：直接记本机，等补写。
        // 队列满（两万条）这种极端情况下，它可能比队列里更早的记录先写进去：运行记录是整条覆盖，最坏是状态晚一步，下一次状态变化会改回来。
        Spool(new[] { item });
    }

    protected override async Task ExecuteAsync(CancellationToken stoppingToken)
    {
        var batch = new List<HistoryItem>(_options.BatchSize);
        while (!stoppingToken.IsCancellationRequested)
        {
            try
            {
                // 本机有没补写的、又到了重试时间（比如刚启动）：不等，马上补；否则等有东西写，最多等 RetrySeconds
                var wait = Interlocked.Read(ref _spooled) > 0
                    ? _nextRetry - _time.GetUtcNow()
                    : TimeSpan.FromSeconds(Math.Max(1, _options.RetrySeconds));
                if (wait > TimeSpan.Zero)
                {
                    using var cts = CancellationTokenSource.CreateLinkedTokenSource(stoppingToken);
                    cts.CancelAfter(wait);
                    try
                    {
                        await _queue.Reader.WaitToReadAsync(cts.Token).ConfigureAwait(false);
                    }
                    catch (OperationCanceledException) when (!stoppingToken.IsCancellationRequested)
                    {
                        // 一段时间没东西写：顺便看看本机文件要不要补
                    }
                }
                Drain(batch);
                // 写库不跟着「要关闭了」一起取消：关闭时正在写的这批要写完（或者记到本机），不能丢。写库自己有超时。
                using var write = new CancellationTokenSource(TimeSpan.FromSeconds(60));
                await FlushAsync(batch, write.Token).ConfigureAwait(false);
                batch.Clear();
            }
            catch (OperationCanceledException) when (stoppingToken.IsCancellationRequested)
            {
                break;
            }
            catch (Exception ex)
            {
                // 不该到这里（FlushAsync 自己接住写库和文件的错）。保险：这批记本机，过一会儿再试，不空转
                _logger.LogError(ex, "写库线程出错");
                Spool(batch);
                batch.Clear();
                _nextRetry = _time.GetUtcNow().AddSeconds(Math.Max(1, _options.RetrySeconds));
            }
        }

        // 关闭：队列里剩下的（加上上面没写完的）最后写一次，写不进去就记本机
        var rest = new List<HistoryItem>();
        Drain(rest, int.MaxValue);
        batch.AddRange(rest);
        if (batch.Count > 0)
        {
            using var last = new CancellationTokenSource(TimeSpan.FromSeconds(5));
            try
            {
                if (Interlocked.Read(ref _spooled) > 0) Spool(batch);
                else await Store.WriteAsync(batch, last.Token).ConfigureAwait(false);
            }
            catch (Exception ex)
            {
                _logger.LogWarning(ex, "关闭前写库失败，{Count} 条记到本机，下次启动补写", batch.Count);
                Spool(batch);
            }
        }
    }

    private void Drain(List<HistoryItem> batch, int max = -1)
    {
        batch.Clear();
        var limit = max > 0 ? max : Math.Max(1, _options.BatchSize);
        while (batch.Count < limit && _queue.Reader.TryRead(out var item))
        {
            Interlocked.Decrement(ref _queued);
            batch.Add(item);
        }
    }

    /// <summary>把队列里现在有的全写掉（测试里用）。</summary>
    internal async Task FlushQueueAsync(CancellationToken ct)
    {
        var batch = new List<HistoryItem>();
        Drain(batch, int.MaxValue);
        await FlushAsync(batch, ct).ConfigureAwait(false);
    }

    /// <summary>
    /// 写一批（测试里直接调）。先补本机文件，补不完这批也记本机，保证先后顺序。
    /// 写库的错（包括超时）都在这里接住：要么写进去，要么记到本机，要么（确实是数据本身的问题）挪到 bad。
    /// </summary>
    internal async Task FlushAsync(List<HistoryItem> batch, CancellationToken ct)
    {
        if (Interlocked.Read(ref _spooled) > 0 && _time.GetUtcNow() >= _nextRetry)
            await ReplayAsync(ct).ConfigureAwait(false);

        if (batch.Count == 0) return;
        if (Interlocked.Read(ref _spooled) > 0)
        {
            Spool(batch);
            return;
        }
        try
        {
            await Store.WriteAsync(batch, ct).ConfigureAwait(false);
            Written();
        }
        catch (Exception ex)
        {
            if (!await ReachableAsync(ct).ConfigureAwait(false))
            {
                Failed(ex);
                Spool(batch);
                return;
            }
            // 数据库能连上，是这批里有写不进去的：一条一条试
            var rest = await WriteOneByOneAsync(batch, ex, ct).ConfigureAwait(false);
            if (rest != null) Spool(rest);
        }
    }

    /// <summary>
    /// 一条一条写。数据本身的问题（太长、外键对不上、类型不对）挪到 bad，报警；
    /// 写到一半数据库断了：返回还没写的（含这一条），由调用方记本机，以后补写，不会进 bad。全部处理完返回 null。
    /// </summary>
    private async Task<List<HistoryItem>?> WriteOneByOneAsync(List<HistoryItem> batch, Exception first, CancellationToken ct)
    {
        _logger.LogError(first, "这批记录写不进数据库（数据库能连上），逐条重试");
        var bad = new List<HistoryItem>();
        var wrote = false;
        for (int i = 0; i < batch.Count; i++)
        {
            var item = batch[i];
            try
            {
                await Store.WriteAsync(new[] { item }, ct).ConfigureAwait(false);
                wrote = true;
            }
            catch (Exception ex)
            {
                if (!HistoryStore.IsDataError(ex) && !await ReachableAsync(ct).ConfigureAwait(false))
                {
                    Failed(ex);
                    if (bad.Count > 0) ParkBad(bad, first);
                    return batch.Skip(i).ToList();
                }
                _logger.LogError(ex, "这条记录写不进数据库，挪到 bad：{Kind} {RunId}", item.GetType().Name, item.RunId);
                bad.Add(item);
            }
        }
        if (bad.Count > 0) ParkBad(bad, first);
        if (wrote) Written();
        return null;
    }

    private void ParkBad(List<HistoryItem> bad, Exception why)
    {
        try
        {
            WriteFile(Path.Combine(_spoolFolder, "bad"), bad);
        }
        catch (Exception ex)
        {
            _logger.LogError(ex, "挪到 bad 也失败，丢了 {Count} 条", bad.Count);
        }
        Interlocked.Add(ref _bad, bad.Count);
        _alarms.RaiseSystem(BadAlarmKey, AlarmPriority.Warning, "有实验记录写不进数据库",
            "数据库能连上、但某条记录本身写不进去（太长、对不上……）时报；这些记录留在本机的 history-spool/bad 里，要人看一下",
            $"{Store.Where}：{why.Message}");
    }

    private async Task ReplayAsync(CancellationToken ct)
    {
        lock (_spoolLock) _openSpool = null;   // 封口：补写期间新来的记到新文件
        foreach (var file in SpoolFiles())
        {
            try
            {
                List<HistoryItem> items;
                try
                {
                    items = ReadFile(file);
                }
                catch (Exception ex) when (ex is JsonException or NotSupportedException)
                {
                    _logger.LogError(ex, "本机记下的 {File} 读不了，挪到 bad", Path.GetFileName(file));
                    MoveToBad(file);
                    continue;
                }
                try
                {
                    await Store.WriteAsync(items, ct).ConfigureAwait(false);
                    Written();
                }
                catch (Exception ex)
                {
                    if (!await ReachableAsync(ct).ConfigureAwait(false))
                    {
                        Failed(ex);
                        return;
                    }
                    var rest = await WriteOneByOneAsync(items, ex, ct).ConfigureAwait(false);
                    if (rest != null)
                    {
                        // 写了一部分数据库又断了：文件里只留没写的，下次接着补（写过的不会再写一遍）
                        RewriteFile(file, rest);
                        Interlocked.Add(ref _spooled, rest.Count - items.Count);
                        return;
                    }
                }
                File.Delete(file);
                Interlocked.Add(ref _spooled, -items.Count);
            }
            catch (IOException ex)
            {
                // 文件被占着（杀毒软件？）、删不掉：过一会儿再试，不空转
                _logger.LogWarning(ex, "本机记下的 {File} 现在处理不了，{Seconds} s 后再试", Path.GetFileName(file), _options.RetrySeconds);
                _nextRetry = _time.GetUtcNow().AddSeconds(Math.Max(1, _options.RetrySeconds));
                return;
            }
            catch (UnauthorizedAccessException ex)
            {
                _logger.LogWarning(ex, "本机记下的 {File} 没权限处理，{Seconds} s 后再试", Path.GetFileName(file), _options.RetrySeconds);
                _nextRetry = _time.GetUtcNow().AddSeconds(Math.Max(1, _options.RetrySeconds));
                return;
            }
        }
        Interlocked.Exchange(ref _spooled, CountSpooled());
        if (Interlocked.Read(ref _spooled) == 0 && !_healthy) Recovered();
    }

    private void RewriteFile(string file, List<HistoryItem> items)
    {
        lock (_spoolLock)
        {
            var sb = new StringBuilder();
            foreach (var item in items) sb.Append(JsonSerializer.Serialize(item, HistoryStore.Json)).Append('\n');
            var tmp = file + ".tmp";
            File.WriteAllText(tmp, sb.ToString(), Encoding.UTF8);
            File.Move(tmp, file, overwrite: true);
        }
    }

    private async Task<bool> ReachableAsync(CancellationToken ct)
    {
        try
        {
            await Store.PingAsync(ct).ConfigureAwait(false);
            return true;
        }
        catch (Exception)
        {
            return false;
        }
    }

    private void Written()
    {
        _lastWriteAt = _time.GetLocalNow();
        if (!_healthy && Interlocked.Read(ref _spooled) == 0) Recovered();
        else if (!_firstWrite && Interlocked.Read(ref _spooled) == 0)
        {
            // 启动后第一次写成功：上一次运行时报的「写不进数据库」如果还挂着，恢复掉
            _alarms.ReturnSystem(AlarmKey);
        }
        _firstWrite = true;
    }

    private bool _firstWrite;

    private void Failed(Exception ex)
    {
        _nextRetry = _time.GetUtcNow().AddSeconds(Math.Max(1, _options.RetrySeconds));
        _lastError = ex.Message;
        _lastErrorAt = _time.GetLocalNow();
        if (!_healthy) return;
        _healthy = false;
        _logger.LogWarning(ex, "数据记录写不进 {Where}，先记在本机，{Seconds} s 后再试", Store.Where, _options.RetrySeconds);
        _alarms.RaiseSystem(AlarmKey, AlarmPriority.Warning, "数据记录写不进数据库",
            "写实验记录失败时报；先记在本机文件，连上以后自动补写，补完自动恢复",
            $"{Store.Where}：{ex.Message}");
    }

    private void Recovered()
    {
        _healthy = true;
        _logger.LogInformation("数据记录恢复正常，本机记下的都补写进 {Where} 了", Store.Where);
        _alarms.ReturnSystem(AlarmKey);
    }

    // ================= 本机文件 =================

    private void Spool(IReadOnlyList<HistoryItem> items)
    {
        if (items.Count == 0) return;
        try
        {
            WriteFile(_spoolFolder, items);
            Interlocked.Add(ref _spooled, items.Count);
        }
        catch (Exception ex)
        {
            // 本机也写不了（磁盘满了？）：只能丢，记日志。流程照跑。
            _logger.LogError(ex, "数据记录记到本机也失败，丢了 {Count} 条", items.Count);
        }
    }

    /// <summary>
    /// 记到本机：数据库断着的时候往同一个文件后面追加（满 SpoolFileItems 条换一个），免得一批一个文件堆成千上万个。
    /// 补写开始前会把当前文件「封口」，之后来的写新文件，不会和正在补写的混在一起。
    /// </summary>
    private void WriteFile(string folder, IReadOnlyList<HistoryItem> items)
    {
        lock (_spoolLock)
        {
            Directory.CreateDirectory(folder);
            var sb = new StringBuilder();
            foreach (var item in items) sb.Append(JsonSerializer.Serialize(item, HistoryStore.Json)).Append('\n');
            var spool = folder == _spoolFolder;
            if (spool && _openSpool != null && _openCount + items.Count <= SpoolFileItems && File.Exists(_openSpool))
            {
                File.AppendAllText(_openSpool, sb.ToString(), Encoding.UTF8);
                _openCount += items.Count;
                return;
            }
            var name = $"{_time.GetUtcNow():yyyyMMddHHmmssfff}-{Interlocked.Increment(ref _spoolSeq):D6}.jsonl";
            var tmp = Path.Combine(folder, name + ".tmp");
            File.WriteAllText(tmp, sb.ToString(), Encoding.UTF8);
            File.Move(tmp, Path.Combine(folder, name));
            if (spool)
            {
                _openSpool = Path.Combine(folder, name);
                _openCount = items.Count;
            }
        }
    }

    private const int SpoolFileItems = 2000;
    private string? _openSpool;
    private int _openCount;

    /// <summary>读本机记下的一个文件。最后一行没写完（追加到一半断电）的跳过，前面的照常补写。</summary>
    private List<HistoryItem> ReadFile(string file)
    {
        var lines = File.ReadAllLines(file, Encoding.UTF8).Where(l => l.Length > 0).ToList();
        var items = new List<HistoryItem>(lines.Count);
        for (int i = 0; i < lines.Count; i++)
        {
            try
            {
                items.Add(JsonSerializer.Deserialize<HistoryItem>(lines[i], HistoryStore.Json) ?? throw new JsonException("空的一行"));
            }
            catch (JsonException) when (i == lines.Count - 1)
            {
                _logger.LogWarning("本机记下的 {File} 最后一行不完整（可能写到一半断电），跳过这一行", Path.GetFileName(file));
            }
        }
        return items;
    }

    private IEnumerable<string> SpoolFiles()
    {
        lock (_spoolLock)
            return Directory.GetFiles(_spoolFolder, "*.jsonl").OrderBy(f => Path.GetFileName(f), StringComparer.Ordinal).ToList();
    }

    private long CountSpooled()
    {
        long n = 0;
        foreach (var f in SpoolFiles())
        {
            try { n += File.ReadLines(f).Count(l => l.Length > 0); }
            catch (IOException) { n++; }
        }
        return n;
    }

    private void MoveToBad(string file)
    {
        var bad = Path.Combine(_spoolFolder, "bad");
        Directory.CreateDirectory(bad);
        File.Move(file, Path.Combine(bad, Path.GetFileName(file)), overwrite: true);
    }
}
