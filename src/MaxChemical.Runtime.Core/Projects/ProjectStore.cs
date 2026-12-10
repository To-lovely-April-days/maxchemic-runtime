using System.Text;
using System.Text.Json;
using System.Text.Json.Nodes;
using MaxChemical.Contracts;
using MaxChemical.Runtime.Core.Devices;
using MaxChemical.Runtime.Core.Flows;
using Microsoft.Extensions.Logging;
using Microsoft.Extensions.Options;

namespace MaxChemical.Runtime.Core.Projects;

/// <summary>appsettings 的 "Projects" 节。</summary>
public sealed class ProjectOptions
{
    public const string Section = "Projects";

    /// <summary>项目存档（.mcp）放在这个文件夹里。相对路径相对于 Runtime 程序目录。删掉的项目移到它下面的 .trash。</summary>
    public string Folder { get; set; } = "Projects";

    /// <summary>示例项目（第一次用时「从示例开始」复制一份）。相对路径相对于 Runtime 程序目录；仓库里的 samples/projects 编译时拷过去。</summary>
    public string SamplesFolder { get; set; } = "Samples";
}

/// <summary>
/// 项目存储：一个文件夹里的 .mcp 文件，文件名（不带扩展名）就是项目 ID。
/// 存档格式和旧程序一样，旧程序存的文件直接拷进来就能用。删除是移到回收站（.trash），不真删。
/// </summary>
public sealed class ProjectStore
{
    private readonly IOptionsMonitor<ProjectOptions> _options;
    private readonly ILogger<ProjectStore> _logger;
    private readonly object _lock = new();

    public ProjectStore(IOptionsMonitor<ProjectOptions> options, ILogger<ProjectStore> logger)
    {
        _options = options;
        _logger = logger;
    }

    public string Folder => DeviceHostService.ResolveProjectFile(string.IsNullOrWhiteSpace(_options.CurrentValue.Folder) ? "Projects" : _options.CurrentValue.Folder);

    /// <param name="deployedProjectId">当前部署的存档里的项目 Id（存档内部的 Id，不是文件名），用来标出「已部署」。</param>
    public IReadOnlyList<ProjectSummaryDto> List(string? deployedProjectId) => ListIn(Folder, deployedProjectId);

    public string SamplesFolder => DeviceHostService.ResolveProjectFile(string.IsNullOrWhiteSpace(_options.CurrentValue.SamplesFolder) ? "Samples" : _options.CurrentValue.SamplesFolder);

    /// <summary>示例项目（按名字排）。</summary>
    public IReadOnlyList<ProjectSummaryDto> Samples() => ListIn(SamplesFolder, null).Where(p => p.Error == null).OrderBy(p => p.Name, StringComparer.Ordinal).ToList();

    /// <summary>复制一份示例到我的项目，返回新项目 ID。项目 Id 换新的（运行记录、版本不和别人的混）。</summary>
    public string CopySample(string sampleId)
    {
        if (sampleId != Path.GetFileName(sampleId) || sampleId.StartsWith('.') || sampleId.IndexOfAny(Path.GetInvalidFileNameChars()) >= 0)
            throw new ArgumentException("示例 ID 不对");
        var path = Path.Combine(SamplesFolder, sampleId + ".mcp");
        if (!File.Exists(path)) throw new FileNotFoundException($"没有示例「{sampleId}」");
        return Import(File.ReadAllText(path, Encoding.UTF8), null, newIdentity: true);
    }

    /// <summary>
    /// 导入一个存档（旧程序存的 .mcp 也行）：先按存档解析一遍，读不了的不收；名字给了就用给的。
    /// 存档里的项目 Id 和已有项目重了（同一个文件导两次）就换新的，免得「已部署」、运行记录对错项目。返回新项目 ID（文件名）。
    /// </summary>
    public string Import(string json, string? name, bool newIdentity = false)
    {
        var archive = ProjectArchive.Parse(json);
        if (JsonNode.Parse(json) is not JsonObject doc) throw new FormatException("存档不是一个 JSON 对象");
        name = string.IsNullOrWhiteSpace(name) ? archive.ProjectName ?? "导入的项目" : name.Trim();
        if (name.Length > 80) name = name[..80].Trim();
        lock (_lock)
        {
            Directory.CreateDirectory(Folder);
            var taken = ListIn(Folder, null).Select(p => Read(p.Id) is { } j ? TryArchiveId(j) : null).Where(x => x != null).ToHashSet();
            if (newIdentity || archive.ProjectId == null || taken.Contains(archive.ProjectId))
            {
                doc["Id"] = Guid.NewGuid().ToString();
                // 流程的 Id 也换新的（运行记录里的 FlowId 不和原来的混）
                if (doc["FlowDesign"] is JsonObject flow) flow["Id"] = Guid.NewGuid().ToString();
            }
            doc["Name"] = name;
            doc["LastModifiedTime"] = DateTime.Now;
            var stem = Sanitize(name);
            var id = stem;
            for (var i = 2; File.Exists(PathOf(id)) || Directory.Exists(Path.Combine(Folder, ".versions", id)); i++) id = $"{stem}_{i}";
            var path = PathOf(id) ?? throw new FormatException("名字不能当文件名");
            var tmp = path + ".tmp";
            File.WriteAllText(tmp, doc.ToJsonString(new JsonSerializerOptions { WriteIndented = true, Encoder = System.Text.Encodings.Web.JavaScriptEncoder.UnsafeRelaxedJsonEscaping }), Encoding.UTF8);
            File.Move(tmp, path);
            _logger.LogInformation("导入项目 {Id}", id);
            return id;
        }
    }

    private static string? TryArchiveId(string json)
    {
        try { return ProjectArchive.Parse(json).ProjectId; }
        catch (Exception ex) when (ex is JsonException or FormatException) { return null; }
    }

    private IReadOnlyList<ProjectSummaryDto> ListIn(string folder, string? deployedProjectId)
    {
        if (!Directory.Exists(folder)) return Array.Empty<ProjectSummaryDto>();
        var result = new List<ProjectSummaryDto>();
        foreach (var file in Directory.EnumerateFiles(folder, "*.mcp"))
        {
            var id = Path.GetFileNameWithoutExtension(file);
            var modified = new DateTimeOffset(File.GetLastWriteTime(file));
            try
            {
                var a = ProjectArchive.Load(file);
                result.Add(new ProjectSummaryDto(id, a.ProjectName ?? id, a.Description, modified, a.FlowName, CountArchiveNodes(a.Nodes),
                    a.Canvas, deployedProjectId != null && a.ProjectId == deployedProjectId, null, ArchiveId: a.ProjectId));
            }
            catch (Exception ex) when (ex is IOException or JsonException or FormatException or UnauthorizedAccessException)
            {
                result.Add(new ProjectSummaryDto(id, id, null, modified, "", 0, new CanvasLayoutDto(0, 0, Array.Empty<CanvasDeviceDto>(), Array.Empty<CanvasPipeDto>()), false,
                    "存档读不了：" + ex.Message));
            }
        }
        return result.OrderByDescending(p => p.ModifiedAt).ToList();
    }

    private static int CountArchiveNodes(IReadOnlyList<ArchiveNode> nodes) => nodes.Sum(n => 1 + CountArchiveNodes(n.Children));

    public string? Read(string id) => PathOf(id) is { } p && File.Exists(p) ? File.ReadAllText(p, Encoding.UTF8) : null;

    /// <summary>保存（覆盖）。内容先按存档解析一遍，读不了的不存。</summary>
    public void Save(string id, string json)
    {
        ProjectArchive.Parse(json);
        var path = PathOf(id) ?? throw new ArgumentException("项目 ID 不对");
        lock (_lock)
        {
            Directory.CreateDirectory(Folder);
            var tmp = path + ".tmp";
            File.WriteAllText(tmp, json, Encoding.UTF8);
            File.Move(tmp, path, overwrite: true);
        }
    }

    /// <summary>新建一个空项目（画布、流程都是空的），返回项目 ID。</summary>
    public string Create(string name)
    {
        name = string.IsNullOrWhiteSpace(name) ? $"新建项目_{DateTime.Now:yyyyMMdd}" : name.Trim();
        lock (_lock)
        {
            Directory.CreateDirectory(Folder);
            var stem = Sanitize(name);
            var id = stem;
            // 删掉的项目的版本记录可能还在（.versions 下）：新项目不用那个 ID，免得接上别人的版本
            for (var i = 2; File.Exists(PathOf(id)) || Directory.Exists(Path.Combine(Folder, ".versions", id)); i++) id = $"{stem}_{i}";
            var now = DateTime.Now;
            var doc = new Dictionary<string, object?>
            {
                ["Id"] = Guid.NewGuid().ToString(),
                ["Name"] = name,
                ["Description"] = "",
                ["CreatedTime"] = now,
                ["LastModifiedTime"] = now,
                ["Version"] = "1.0",
                ["ProjectType"] = "MaxChemical",
                ["CanvasDesign"] = new Dictionary<string, object?> { ["Name"] = "画布设计", ["Devices"] = Array.Empty<object>(), ["Pipes"] = Array.Empty<object>(), ["CanvasWidth"] = 1200, ["CanvasHeight"] = 800 },
                ["FlowDesign"] = new Dictionary<string, object?> { ["Id"] = Guid.NewGuid().ToString(), ["Name"] = "流程设计", ["CommandNodes"] = Array.Empty<object>() },
            };
            File.WriteAllText(PathOf(id)!, JsonSerializer.Serialize(doc, new JsonSerializerOptions { WriteIndented = true, Encoder = System.Text.Encodings.Web.JavaScriptEncoder.UnsafeRelaxedJsonEscaping }), Encoding.UTF8);
            _logger.LogInformation("新建项目 {Id}", id);
            return id;
        }
    }

    /// <summary>移到回收站（.trash），不真删。</summary>
    public bool Delete(string id)
    {
        var path = PathOf(id);
        if (path == null || !File.Exists(path)) return false;
        lock (_lock)
        {
            var trash = Path.Combine(Folder, ".trash");
            Directory.CreateDirectory(trash);
            var stamp = DateTime.Now.ToString("yyyyMMdd-HHmmss");
            File.Move(path, Path.Combine(trash, $"{id}.{stamp}.mcp"), overwrite: true);
            // 版本和审核记录跟着一起进回收站
            var versions = Path.Combine(Folder, ".versions", id);
            if (Directory.Exists(versions)) Directory.Move(versions, Path.Combine(trash, $"{id}.{stamp}.versions"));
        }
        _logger.LogInformation("项目 {Id} 移到回收站", id);
        return true;
    }

    /// <summary>项目 ID → 文件路径。ID 里不允许有路径（防止读写文件夹以外的文件）。</summary>
    private string? PathOf(string id)
    {
        if (string.IsNullOrWhiteSpace(id) || id != Path.GetFileName(id) || id.StartsWith('.') || id.IndexOfAny(Path.GetInvalidFileNameChars()) >= 0) return null;
        return Path.Combine(Folder, id + ".mcp");
    }

    private static string Sanitize(string name)
    {
        var bad = Path.GetInvalidFileNameChars().Concat(new[] { '/', '\\', ':' }).ToHashSet();
        var s = new string(name.Select(c => bad.Contains(c) ? '_' : c).ToArray()).Trim('.', ' ');
        return string.IsNullOrEmpty(s) ? "项目" : s;
    }
}
