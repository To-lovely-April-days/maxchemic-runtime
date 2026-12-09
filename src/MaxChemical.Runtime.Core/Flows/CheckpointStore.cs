using System.Text.Json;
using System.Text.Json.Serialization;
using MaxChemical.Contracts;
using Microsoft.Extensions.Logging;
using Microsoft.Extensions.Options;

namespace MaxChemical.Runtime.Core.Flows;

/// <summary>
/// 检查点文件（架构 4.4.7）：当前运行的定义、变量、命令输出、运行位置。
/// 原子写入：先写临时文件并刷到磁盘，再替换正式文件；断电时要么是旧的完整文件，要么是新的完整文件。
/// 同一时间只有一个运行，所以只有一个文件。
/// </summary>
public sealed class CheckpointStore
{
    internal static readonly JsonSerializerOptions Json = new()
    {
        WriteIndented = false,
        // 设备输出里可能有 NaN / 无穷大：不允许的话这次运行之后每次写检查点都会失败
        NumberHandling = JsonNumberHandling.AllowNamedFloatingPointLiterals,
        Converters = { new JsonStringEnumConverter() },
    };

    private readonly object _lock = new();
    private bool _frozen;
    private RunCheckpoint? _frozenSnapshot;
    private readonly IOptionsMonitor<FlowOptions> _options;
    private readonly ILogger<CheckpointStore> _logger;

    public CheckpointStore(IOptionsMonitor<FlowOptions> options, ILogger<CheckpointStore> logger)
    {
        _options = options;
        _logger = logger;
    }

    public string FilePath
    {
        get
        {
            var p = _options.CurrentValue.CheckpointFile;
            if (string.IsNullOrWhiteSpace(p)) p = "State/current-run.json";
            return Path.IsPathRooted(p) ? p : Path.Combine(AppContext.BaseDirectory, p);
        }
    }

    /// <summary>produce 在锁里调用：返回 null 表示运行已经结束，删掉文件。冻结以后什么都不做。</summary>
    internal void Save(Func<RunCheckpoint?> produce)
    {
        lock (_lock)
        {
            if (_frozen) return;
            var cp = produce();
            if (cp == null)
            {
                DeleteCore();
                return;
            }

            WriteCore(cp);
        }
    }

    private void WriteCore(RunCheckpoint cp)
    {
            var path = FilePath;
            Directory.CreateDirectory(Path.GetDirectoryName(path)!);
            var tmp = path + ".tmp";
            using (var fs = new FileStream(tmp, FileMode.Create, FileAccess.Write, FileShare.None, 64 * 1024, FileOptions.WriteThrough))
            {
                JsonSerializer.Serialize(fs, cp, Json);
                fs.Flush(flushToDisk: true);
            }
            File.Move(tmp, path, overwrite: true);
    }

    public void Delete()
    {
        lock (_lock) DeleteCore();
    }

    /// <summary>
    /// Runtime 关闭：（给了 finalSnapshot 就）最后写一次，然后冻结——之后各分支退出时不会再改写它，下次启动按它恢复。
    /// 写和冻结在同一把锁里，正在排队的写入不会把缺帧的快照盖上来。
    /// </summary>
    internal void Freeze(Func<RunCheckpoint?>? finalSnapshot)
    {
        lock (_lock)
        {
            if (_frozen) return;
            if (finalSnapshot != null)
            {
                var cp = finalSnapshot();
                if (cp != null) WriteCore(cp);
                _frozenSnapshot = cp;
            }
            _frozen = true;
        }
    }

    /// <summary>
    /// 冻结以后，关闭过程中还有设备命令返回：把这些节点在冻结的检查点里补记成「已做完」，续跑时不再重发。
    /// 只改节点的阶段，不动其它位置信息。
    /// </summary>
    internal void MarkDoneWhileFrozen(IReadOnlyCollection<string> nodePaths)
    {
        lock (_lock)
        {
            if (!_frozen || _frozenSnapshot is not { } cp || nodePaths.Count == 0) return;
            var changed = false;
            var frames = cp.Frames.Select(f =>
            {
                if (f.Kind != FrameKind.Node || f.Phase == RunFrame.Done || !nodePaths.Contains(f.Path)) return f;
                changed = true;
                return f with { Phase = RunFrame.Done };
            }).ToList();
            if (!changed) return;
            _frozenSnapshot = cp with { Frames = frames };
            WriteCore(_frozenSnapshot);
        }
    }

    private void DeleteCore()
    {
        var path = FilePath;
        if (File.Exists(path)) File.Delete(path);
    }

    /// <summary>读检查点。文件坏了就改名成 .bad 留着查，返回 null。</summary>
    public RunCheckpoint? Load()
    {
        lock (_lock)
        {
            var path = FilePath;
            if (!File.Exists(path)) return null;
            try
            {
                var cp = JsonSerializer.Deserialize<RunCheckpoint>(File.ReadAllText(path), Json);
                if (cp == null || cp.Format != RunCheckpoint.CurrentFormat)
                    throw new InvalidDataException($"检查点格式版本不对（{cp?.Format}）");
                return Normalize(cp);
            }
            catch (Exception ex) when (ex is JsonException or InvalidDataException or NotSupportedException)
            {
                var bad = path + "." + DateTime.Now.ToString("yyyyMMdd-HHmmss") + ".bad";
                _logger.LogError(ex, "检查点文件读不了，改名为 {Bad} 留着查；上次的运行无法恢复", bad);
                File.Move(path, bad, overwrite: true);
                return null;
            }
        }
    }

    /// <summary>反序列化出来的 object 值都是 JsonElement，转回普通值（字符串、数字、布尔……）。</summary>
    private static RunCheckpoint Normalize(RunCheckpoint cp) => cp with
    {
        Variables = cp.Variables.ToDictionary(p => p.Key, p => Plain(p.Value), StringComparer.Ordinal),
        Outputs = cp.Outputs.Select(o => o with { Values = o.Values.ToDictionary(p => p.Key, p => Plain(p.Value), StringComparer.Ordinal) }).ToList(),
    };

    internal static object? Plain(object? v) => v is JsonElement e ? ProjectArchive.ToPlain(e) : v;
}
