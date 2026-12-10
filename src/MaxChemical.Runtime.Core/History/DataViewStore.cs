using System.Text.Json;
using MaxChemical.Contracts;
using MaxChemical.Runtime.Core.Flows;
using Microsoft.Extensions.Options;

namespace MaxChemical.Runtime.Core.History;

/// <summary>
/// 数据页「存过的组合」：一个 JSON 文件，大家共用。最多 50 组，每组最多 32 个字段。
/// 同名的再存一次就是改这一组（存的人和时间换成新的）。别人存的组合只有工艺员、管理员能改、能删。
/// </summary>
public sealed class DataViewStore
{
    public const int MaxViews = 50;
    public const int MaxFields = 32;

    private readonly string _path;
    private readonly TimeProvider _time;
    private readonly object _gate = new();
    private List<DataViewDto>? _views;

    public DataViewStore(IOptions<HistoryOptions> options, TimeProvider time)
    {
        var file = options.Value.DataViewsFile;
        _path = Path.IsPathRooted(file) ? file : Path.Combine(AppContext.BaseDirectory, file);
        _time = time;
    }

    public IReadOnlyList<DataViewDto> List()
    {
        lock (_gate) return Load().ToList();
    }

    public DataViewDto Save(DataViewRequest req, string by, string byId = "", bool manage = true)
    {
        var name = req.Name?.Trim() ?? "";
        if (name.Length == 0) throw FlowRuntimeException.BadRequest("给这一组起个名字");
        if (name.Length > 40) throw FlowRuntimeException.BadRequest("名字太长了（最多 40 字）");
        var fields = (req.Fields ?? Array.Empty<string>()).Select(f => f?.Trim() ?? "").Where(f => f.Length is > 0 and <= 200).Distinct(StringComparer.Ordinal).ToList();
        if (fields.Count == 0) throw FlowRuntimeException.BadRequest("先勾几个字段再存");
        if (fields.Count > MaxFields) throw FlowRuntimeException.BadRequest($"一组最多 {MaxFields} 个字段");
        lock (_gate)
        {
            var list = Load();
            var old = list.FindIndex(v => string.Equals(v.Name, name, StringComparison.Ordinal));
            if (old < 0 && list.Count >= MaxViews) throw FlowRuntimeException.BadRequest($"最多存 {MaxViews} 组，先删掉几组用不着的");
            if (old >= 0 && !manage && list[old].ById != byId)
                throw FlowRuntimeException.Conflict($"「{name}」是{list[old].By}存的：换个名字存，或者找工艺员改");
            var view = new DataViewDto(old >= 0 ? list[old].Id : Guid.NewGuid().ToString("N")[..8], name, fields, by, _time.GetLocalNow(), byId);
            if (old >= 0) list[old] = view; else list.Add(view);
            Write(list);
            return view;
        }
    }

    public DataViewDto? Delete(string id, string byId = "", bool manage = true)
    {
        lock (_gate)
        {
            var list = Load();
            var i = list.FindIndex(v => v.Id == id);
            if (i < 0) return null;
            if (!manage && list[i].ById != byId)
                throw new FlowRuntimeException(403, $"「{list[i].Name}」是{list[i].By}存的：只有存的人、工艺员和管理员能删");
            var gone = list[i];
            list.RemoveAt(i);
            Write(list);
            return gone;
        }
    }

    private List<DataViewDto> Load()
    {
        if (_views != null) return _views;
        try
        {
            _views = (File.Exists(_path) ? JsonSerializer.Deserialize<List<DataViewDto?>>(File.ReadAllText(_path), HistoryStore.Json) ?? new() : new())
                .Where(v => v is { Id: not null, Name: not null, Fields: not null }).Select(v => v!).ToList();
        }
        catch (Exception ex) when (ex is IOException or UnauthorizedAccessException)
        {
            // 读不了（被占用、没权限）：这次先不给，下次再试；不当成空的，免得存的时候把原来的盖掉
            throw new FlowRuntimeException(503, $"存过的组合现在读不了：{ex.Message}");
        }
        catch (JsonException)
        {
            // 文件坏了：留着原文件（改名），从空的开始，不挡数据页
            try { File.Move(_path, _path + ".bad-" + DateTime.Now.ToString("yyyyMMddHHmmss"), overwrite: true); } catch (IOException) { }
            _views = new();
        }
        return _views;
    }

    private void Write(List<DataViewDto> list)
    {
        Directory.CreateDirectory(Path.GetDirectoryName(_path)!);
        var tmp = _path + ".tmp";
        File.WriteAllText(tmp, JsonSerializer.Serialize(list, HistoryStore.Json));
        File.Move(tmp, _path, overwrite: true);
        _views = list;
    }
}
