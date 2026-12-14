using System.Collections.Concurrent;
using MaxChemical.Contracts;
using Microsoft.Extensions.Options;

namespace MaxChemical.Runtime.Core.Tags;

/// <summary>appsettings 的 "Tags" 节。</summary>
public sealed class TagOptions
{
    public const string Section = "Tags";

    /// <summary>每个数值 Tag 保留最近多少个点。按 1 秒采一次算，7200 个点约 2 小时。</summary>
    public int HistoryCapacity { get; set; } = 7200;

    /// <summary>变化合并后推送的间隔。</summary>
    public int PushIntervalMs { get; set; } = 250;

    /// <summary>RuntimeHeartbeat 的间隔。</summary>
    public double HeartbeatSeconds { get; set; } = 5;

    /// <summary>多久检查一次过期。</summary>
    public int StaleSweepMs { get; set; } = 1000;
}

/// <summary>写 Tag 时附带的说明。为 null 的字段保持原值。</summary>
public sealed record TagMeta(string? DeviceId = null, string? DisplayName = null, string? Unit = null, TimeSpan? StaleAfter = null,
    // 值是状态码时每个数的意思；null = 不动原来的
    IReadOnlyList<ParameterChoiceDto>? Choices = null);

/// <summary>
/// 实时数据中心（架构 4.3）：所有实时数据都经过这里，每个值带时间戳和质量。
/// - 当前值在内存里；数值型 Tag 另有一个环形缓冲（默认最近 7200 个点）供趋势曲线用。
/// - 变化（值或质量变了）记成「脏」，由推送服务按 250ms 一批取走（DrainChanged）。
/// - 过期：设了 StaleAfter 的 Tag 超时没更新，SweepStale 把它标成 Stale。
/// 线程安全：每个 Tag 一把锁，Tag 之间互不阻塞。
/// </summary>
public sealed class TagStore
{
    private readonly ConcurrentDictionary<string, TagEntry> _tags = new(StringComparer.Ordinal);
    private readonly ConcurrentDictionary<string, byte> _dirty = new(StringComparer.Ordinal);
    private readonly ConcurrentDictionary<string, byte> _removed = new(StringComparer.Ordinal);
    private readonly IOptionsMonitor<TagOptions> _options;

    public TagStore(IOptionsMonitor<TagOptions> options)
    {
        _options = options;
    }

    /// <summary>
    /// 写一个值。value 会规整成 double / bool / string（其余类型转成字符串，null 保持 null）。
    /// 值或质量和原来不同才算变化；时间戳每次都更新（用于过期判断），数值每次都进历史。
    /// 时间戳比当前值还旧的写入被忽略。
    /// </summary>
    public void Write(string tag, object? value, DateTimeOffset timestamp, TagQuality quality, TagMeta? meta = null)
    {
        var entry = _tags.GetOrAdd(tag, t => new TagEntry(t, _options.CurrentValue.HistoryCapacity));
        if (entry.Write(Normalize(value), timestamp, quality, meta))
            _dirty[tag] = 0;
    }

    /// <summary>把某台设备的所有 Tag 改成指定质量（设备掉线时标 Bad），值和时间戳不变。</summary>
    public void SetDeviceQuality(string deviceId, TagQuality quality)
    {
        foreach (var entry in _tags.Values)
        {
            if (entry.DeviceId == deviceId && entry.SetQuality(quality))
                _dirty[entry.Tag] = 0;
        }
    }

    /// <summary>删掉某台设备的所有 Tag（设备被卸载、重新部署时）。删掉的 Tag 名记下来，推送服务通知客户端（TagsRemoved）。</summary>
    public void RemoveDevice(string deviceId)
    {
        foreach (var entry in _tags.Values.Where(e => e.DeviceId == deviceId).ToList())
        {
            _tags.TryRemove(entry.Tag, out _);
            _dirty.TryRemove(entry.Tag, out _);
            _removed[entry.Tag] = 0;
        }
    }

    /// <summary>取走自上次以来被删掉的 Tag 名。</summary>
    public IReadOnlyList<string> DrainRemoved()
    {
        var result = new List<string>();
        foreach (var tag in _removed.Keys)
        {
            // 删了以后又被重新写入（同一个设备 ID 重新部署）的，不算删除
            if (_removed.TryRemove(tag, out _) && !_tags.ContainsKey(tag)) result.Add(tag);
        }
        return result;
    }

    /// <summary>推送失败时把这批 Tag 重新标成变化，下一轮再推（状态类 Tag 只在变化时更新，丢了就再也不会补）。</summary>
    public void MarkDirty(IEnumerable<string> tags)
    {
        foreach (var tag in tags)
            if (_tags.ContainsKey(tag)) _dirty[tag] = 0;
    }

    /// <summary>推送失败时把这批删除重新记上。</summary>
    public void MarkRemoved(IEnumerable<string> tags)
    {
        foreach (var tag in tags) _removed[tag] = 0;
    }

    /// <summary>超时没更新的 Tag 标成 Stale。由后台每秒调一次。</summary>
    public void SweepStale(DateTimeOffset now)
    {
        foreach (var entry in _tags.Values)
        {
            if (entry.MarkStaleIfExpired(now))
                _dirty[entry.Tag] = 0;
        }
    }

    public TagDto? Get(string tag) => _tags.TryGetValue(tag, out var e) ? e.ToDto() : null;

    /// <summary>快照。devices、tags 都为空时返回全部；否则返回属于这些设备的 Tag，加上点名的 Tag。</summary>
    public IReadOnlyList<TagDto> Snapshot(IReadOnlyCollection<string>? deviceIds = null, IReadOnlyCollection<string>? tags = null)
    {
        bool all = (deviceIds == null || deviceIds.Count == 0) && (tags == null || tags.Count == 0);
        var deviceSet = deviceIds == null ? null : new HashSet<string>(deviceIds, StringComparer.Ordinal);
        var tagSet = tags == null ? null : new HashSet<string>(tags, StringComparer.Ordinal);
        return _tags.Values
            .Where(e => all
                        || (deviceSet != null && e.DeviceId != null && deviceSet.Contains(e.DeviceId))
                        || (tagSet != null && tagSet.Contains(e.Tag)))
            .Select(e => e.ToDto())
            .OrderBy(t => t.Tag, StringComparer.Ordinal)
            .ToList();
    }

    public IReadOnlyList<TagDto> ForDevice(string deviceId) => Snapshot(new[] { deviceId });

    /// <summary>取走自上次以来变化过的 Tag 的当前值。</summary>
    public IReadOnlyList<TagDto> DrainChanged()
    {
        var result = new List<TagDto>();
        foreach (var tag in _dirty.Keys)
        {
            if (!_dirty.TryRemove(tag, out _)) continue;
            if (_tags.TryGetValue(tag, out var e)) result.Add(e.ToDto());
        }
        return result;
    }

    /// <summary>最近一段时间的数值。maxPoints 以内原样返回；超出时分段取每段的最小和最大值（不丢尖峰）。</summary>
    public TagHistoryDto? History(string tag, DateTimeOffset from, DateTimeOffset to, int maxPoints)
        => _tags.TryGetValue(tag, out var e) ? e.History(from, to, Math.Max(2, maxPoints)) : null;

    /// <summary>规整值：数字一律 double，bool、string 原样，枚举用名字，其他转字符串。</summary>
    internal static object? Normalize(object? value) => value switch
    {
        null => null,
        bool or string => value,
        // NaN / 无穷大不能序列化成 JSON（会让整批推送失败），也不是有效读数：当成没有值
        double d => double.IsFinite(d) ? d : null,
        float f => float.IsFinite(f) ? (double)f : null,
        decimal m => (double)m,
        Enum e => e.ToString(),
        sbyte or byte or short or ushort or int or uint or long or ulong => (object)Convert.ToDouble(value, System.Globalization.CultureInfo.InvariantCulture),
        IFormattable f => f.ToString(null, System.Globalization.CultureInfo.InvariantCulture),
        _ => value.ToString(),
    };

    private sealed class TagEntry
    {
        private readonly object _lock = new();
        private readonly int _capacity;
        private NumericRing? _ring;
        private object? _value;
        private DateTimeOffset _timestamp;
        private TagQuality _quality = TagQuality.Bad;
        private string _displayName;
        private string _unit = "";
        private TimeSpan _staleAfter;
        private IReadOnlyList<ParameterChoiceDto>? _choices;

        public TagEntry(string tag, int capacity)
        {
            Tag = tag;
            _capacity = Math.Max(10, capacity);
            var dot = tag.IndexOf('.');
            Name = dot > 0 ? tag[(dot + 1)..] : tag;
            _displayName = Name;
        }

        public string Tag { get; }
        public string Name { get; }
        public string? DeviceId { get; private set; }

        public bool Write(object? value, DateTimeOffset timestamp, TagQuality quality, TagMeta? meta)
        {
            lock (_lock)
            {
                if (meta != null)
                {
                    if (meta.DeviceId != null) DeviceId = meta.DeviceId;
                    if (!string.IsNullOrEmpty(meta.DisplayName)) _displayName = meta.DisplayName!;
                    if (meta.Unit != null) _unit = meta.Unit;
                    if (meta.StaleAfter != null) _staleAfter = meta.StaleAfter.Value;
                    if (meta.Choices != null) _choices = meta.Choices.Count > 0 ? meta.Choices : null;
                }

                // 比当前值旧的写入（迟到的事件、连接时补的快照比事件还晚到）直接丢掉，免得新值被旧值盖掉、历史乱序
                if (timestamp < _timestamp) return false;

                bool changed = !Equals(_value, value) || _quality != quality;
                _value = value;
                _timestamp = timestamp;
                _quality = quality;

                if (value is double d)
                {
                    _ring ??= new NumericRing(_capacity);
                    _ring.Add(timestamp.UtcTicks, d, quality);
                }
                return changed;
            }
        }

        public bool SetQuality(TagQuality quality)
        {
            lock (_lock)
            {
                if (_quality == quality) return false;
                _quality = quality;
                return true;
            }
        }

        public bool MarkStaleIfExpired(DateTimeOffset now)
        {
            lock (_lock)
            {
                if (_staleAfter <= TimeSpan.Zero) return false;
                if (_quality is not (TagQuality.Good or TagQuality.Simulated)) return false;
                if (now - _timestamp <= _staleAfter) return false;
                _quality = TagQuality.Stale;
                return true;
            }
        }

        public TagDto ToDto()
        {
            lock (_lock)
            {
                return new TagDto(Tag, DeviceId, Name, _displayName, _unit, _value, _timestamp, _quality, _choices);
            }
        }

        public TagHistoryDto History(DateTimeOffset from, DateTimeOffset to, int maxPoints)
        {
            lock (_lock)
            {
                var points = _ring?.Query(from.UtcTicks, to.UtcTicks, maxPoints) ?? new List<TagPointDto>();
                return new TagHistoryDto(Tag, _unit, points);
            }
        }
    }

    /// <summary>定长环形缓冲：时间（UTC ticks）、值、质量分开存，省内存。</summary>
    private sealed class NumericRing
    {
        private readonly long[] _ticks;
        private readonly double[] _values;
        private readonly TagQuality[] _qualities;
        private int _start;
        private int _count;

        public NumericRing(int capacity)
        {
            _ticks = new long[capacity];
            _values = new double[capacity];
            _qualities = new TagQuality[capacity];
        }

        public void Add(long ticks, double value, TagQuality quality)
        {
            int index;
            if (_count < _ticks.Length)
            {
                index = (_start + _count) % _ticks.Length;
                _count++;
            }
            else
            {
                index = _start;
                _start = (_start + 1) % _ticks.Length;
            }
            _ticks[index] = ticks;
            _values[index] = value;
            _qualities[index] = quality;
        }

        public List<TagPointDto> Query(long fromTicks, long toTicks, int maxPoints)
        {
            var selected = new List<int>();
            for (int i = 0; i < _count; i++)
            {
                int idx = (_start + i) % _ticks.Length;
                if (_ticks[idx] >= fromTicks && _ticks[idx] <= toTicks) selected.Add(idx);
            }

            var result = new List<TagPointDto>(Math.Min(selected.Count, maxPoints));
            if (selected.Count <= maxPoints)
            {
                foreach (var idx in selected) result.Add(Point(idx));
                return result;
            }

            // 分成 maxPoints/2 段，每段按时间先后放最小值和最大值
            int buckets = Math.Max(1, maxPoints / 2);
            double per = (double)selected.Count / buckets;
            for (int b = 0; b < buckets; b++)
            {
                int lo = (int)(b * per);
                int hi = Math.Min(selected.Count, (int)((b + 1) * per));
                if (hi <= lo) continue;
                int minI = selected[lo], maxI = selected[lo];
                for (int k = lo + 1; k < hi; k++)
                {
                    int idx = selected[k];
                    if (_values[idx] < _values[minI]) minI = idx;
                    if (_values[idx] > _values[maxI]) maxI = idx;
                }
                if (minI == maxI)
                {
                    result.Add(Point(minI));
                }
                else if (_ticks[minI] <= _ticks[maxI])
                {
                    result.Add(Point(minI));
                    result.Add(Point(maxI));
                }
                else
                {
                    result.Add(Point(maxI));
                    result.Add(Point(minI));
                }
            }
            return result;
        }

        private TagPointDto Point(int idx) => new(new DateTimeOffset(_ticks[idx], TimeSpan.Zero), _values[idx], _qualities[idx]);
    }
}
