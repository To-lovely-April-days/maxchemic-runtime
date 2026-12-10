using System.Text.Json;
using System.Text.Json.Serialization;
using MaxChemical.Contracts;
using Microsoft.Extensions.Logging;
using Microsoft.Extensions.Options;

namespace MaxChemical.Runtime.Core.Flows;

/// <summary>
/// 检查点文件（架构 4.4.7）：运行的定义、变量、命令输出、运行位置。
/// 几个实验同时跑：每次运行一个文件，放在 CheckpointFile 旁边的 runs 目录里（「State/runs/运行ID.json」）。
/// 以前的版本只有一个文件（CheckpointFile 本身）：读的时候也读它，恢复的那次运行结束时删掉。
/// 原子写入：先写临时文件并刷到磁盘，再替换正式文件；断电时要么是旧的完整文件，要么是新的完整文件。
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
    private readonly Dictionary<string, RunCheckpoint> _frozenSnapshots = new(StringComparer.Ordinal);
    // 旧版本留下的那一个文件属于哪次运行（读过以后才知道）
    private string? _legacyRunId;
    private readonly IOptionsMonitor<FlowOptions> _options;
    private readonly ILogger<CheckpointStore> _logger;

    public CheckpointStore(IOptionsMonitor<FlowOptions> options, ILogger<CheckpointStore> logger)
    {
        _options = options;
        _logger = logger;
    }

    /// <summary>旧版本的单个检查点文件。</summary>
    public string FilePath
    {
        get
        {
            var p = _options.CurrentValue.CheckpointFile;
            if (string.IsNullOrWhiteSpace(p)) p = "State/current-run.json";
            return Path.IsPathRooted(p) ? p : Path.Combine(AppContext.BaseDirectory, p);
        }
    }

    /// <summary>每次运行一个文件的目录。</summary>
    public string RunsDirectory => Path.Combine(Path.GetDirectoryName(FilePath)!, "runs");

    public string FileOf(string runId)
    {
        var safe = string.Concat(runId.Select(c => char.IsLetterOrDigit(c) || c is '-' or '_' or '.' ? c : '_'));
        return Path.Combine(RunsDirectory, safe + ".json");
    }

    /// <summary>现在有检查点的运行（测试、诊断用）。</summary>
    public IReadOnlyList<string> Files()
    {
        lock (_lock)
        {
            var list = Directory.Exists(RunsDirectory) ? Directory.GetFiles(RunsDirectory, "*.json").ToList() : new List<string>();
            if (File.Exists(FilePath)) list.Add(FilePath);
            return list;
        }
    }

    /// <summary>produce 在锁里调用：返回 null 表示运行已经结束，删掉文件。冻结以后什么都不做。</summary>
    internal void Save(string runId, Func<RunCheckpoint?> produce)
    {
        lock (_lock)
        {
            if (_frozen) return;
            var cp = produce();
            if (cp == null)
            {
                DeleteCore(runId);
                return;
            }

            WriteCore(cp);
        }
    }

    private void WriteCore(RunCheckpoint cp)
    {
        var path = FileOf(cp.RunId);
        Directory.CreateDirectory(Path.GetDirectoryName(path)!);
        var tmp = path + ".tmp";
        using (var fs = new FileStream(tmp, FileMode.Create, FileAccess.Write, FileShare.None, 64 * 1024, FileOptions.WriteThrough))
        {
            JsonSerializer.Serialize(fs, cp, Json);
            fs.Flush(flushToDisk: true);
        }
        File.Move(tmp, path, overwrite: true);
        // 旧版本的那个文件：这次运行已经有了自己的文件，旧的不要了
        if (_legacyRunId == cp.RunId && File.Exists(FilePath))
        {
            File.Delete(FilePath);
            _legacyRunId = null;
        }
    }

    public void Delete(string runId)
    {
        lock (_lock) DeleteCore(runId);
    }

    /// <summary>
    /// Runtime 关闭：给了的那几次运行最后写一次，然后冻结——之后各分支退出时不会再改写，下次启动按它们恢复。
    /// 写和冻结在同一把锁里，正在排队的写入不会把缺帧的快照盖上来。
    /// </summary>
    internal void Freeze(IEnumerable<Func<RunCheckpoint?>> finalSnapshots)
    {
        lock (_lock)
        {
            if (_frozen) return;
            foreach (var produce in finalSnapshots)
            {
                var cp = produce();
                if (cp == null) continue;
                WriteCore(cp);
                _frozenSnapshots[cp.RunId] = cp;
            }
            _frozen = true;
        }
    }

    /// <summary>
    /// 冻结以后，关闭过程中还有设备命令返回：把这些节点在冻结的检查点里补记成「已做完」，续跑时不再重发。
    /// 只改节点的阶段，不动其它位置信息。
    /// </summary>
    internal void MarkDoneWhileFrozen(string runId, IReadOnlyCollection<string> nodePaths)
    {
        lock (_lock)
        {
            if (!_frozen || !_frozenSnapshots.TryGetValue(runId, out var cp) || nodePaths.Count == 0) return;
            var changed = false;
            var frames = cp.Frames.Select(f =>
            {
                if (f.Kind != FrameKind.Node || f.Phase == RunFrame.Done || !nodePaths.Contains(f.Path)) return f;
                changed = true;
                return f with { Phase = RunFrame.Done };
            }).ToList();
            if (!changed) return;
            _frozenSnapshots[runId] = cp = cp with { Frames = frames };
            WriteCore(cp);
        }
    }

    private void DeleteCore(string runId)
    {
        var path = FileOf(runId);
        if (File.Exists(path)) File.Delete(path);
        if (_legacyRunId == runId)
        {
            if (File.Exists(FilePath)) File.Delete(FilePath);
            _legacyRunId = null;
        }
    }

    /// <summary>读全部检查点（按开始时间排）。文件坏了就改名成 .bad 留着查，跳过。</summary>
    public IReadOnlyList<RunCheckpoint> LoadAll()
    {
        lock (_lock)
        {
            var list = new List<RunCheckpoint>();
            if (Directory.Exists(RunsDirectory))
                foreach (var f in Directory.GetFiles(RunsDirectory, "*.json"))
                    if (Read(f) is { } cp) list.Add(cp);
            if (File.Exists(FilePath) && Read(FilePath) is { } legacy)
            {
                if (list.Any(c => c.RunId == legacy.RunId)) File.Delete(FilePath);   // 已经有新的文件了：旧的是多余的
                else
                {
                    _legacyRunId = legacy.RunId;
                    list.Add(legacy);
                }
            }
            return list.OrderBy(c => c.StartedAt).ToList();
        }
    }

    private RunCheckpoint? Read(string path)
    {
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
            _logger.LogError(ex, "检查点文件读不了，改名为 {Bad} 留着查；这次运行无法恢复", bad);
            File.Move(path, bad, overwrite: true);
            return null;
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
