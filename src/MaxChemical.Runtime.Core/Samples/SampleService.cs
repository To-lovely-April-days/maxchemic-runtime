using System.Globalization;
using System.Text;
using System.Text.Json;
using System.Text.RegularExpressions;
using MaxChemical.Contracts;
using MaxChemical.Runtime.Core.Flows;
using Microsoft.Extensions.Logging;
using Microsoft.Extensions.Options;

namespace MaxChemical.Runtime.Core.Samples;

public sealed class SampleOptions
{
    public const string Section = "Samples";
    public string File { get; set; } = "State/samples.json";
    public string LogFile { get; set; } = "State/sample-log.jsonl";
}

/// <summary>
/// 样品和位置（资源调度第 5 批，画板 Helm-Samples）：位置（架子 / 单个位置）、样品（瓶、管、板）、每动一次记一笔。
/// 现在没有能自己搬瓶子的设备：人搬了扫码记，流程里「样品」这一步记新建、移到、用完、等样品到位。
/// 架子一格只放一个；单个位置 Capacity 为空不限个数。用完了的样品不占位置。
/// </summary>
public sealed class SampleService : ISampleBook, Microsoft.Extensions.Hosting.IHostedService
{
    private readonly TimeProvider _time;
    private readonly IOptionsMonitor<SampleOptions> _options;
    private readonly ILogger<SampleService> _logger;
    private readonly object _gate = new();
    private Data _data = new();
    private bool _loaded;

    public SampleService(FlowRuntime flows, TimeProvider time, IOptionsMonitor<SampleOptions> options, ILogger<SampleService> logger)
    {
        _time = time;
        _options = options;
        _logger = logger;
        flows.Samples = this;
    }

    public event EventHandler? Changed;

    // 只为了启动时建起来（建起来就挂到流程上）
    Task Microsoft.Extensions.Hosting.IHostedService.StartAsync(CancellationToken ct) => Task.CompletedTask;
    Task Microsoft.Extensions.Hosting.IHostedService.StopAsync(CancellationToken ct) => Task.CompletedTask;

    private sealed class Data
    {
        public int LocationSeq { get; set; }
        // 样品码 S-月日-序号：序号每天从 1 数
        public string? SeqDay { get; set; }
        public int SampleSeq { get; set; }
        public List<SampleLocationDto> Locations { get; set; } = new();
        public List<SampleDto> Samples { get; set; } = new();
    }

    private static readonly JsonSerializerOptions Json = new(JsonSerializerDefaults.Web) { WriteIndented = false };
    private static readonly JsonSerializerOptions JsonFile = new(JsonSerializerDefaults.Web) { WriteIndented = true };
    private static readonly Regex CodeRe = new(@"^[A-Za-z0-9][A-Za-z0-9\-_.:]{1,39}$", RegexOptions.Compiled);
    public const int MaxRows = 26;
    public const int MaxCols = 48;

    // ================= 读 =================

    public SamplesDto Get()
    {
        lock (_gate)
        {
            EnsureLoaded();
            // 用完了的只给最近 200 个（全部在记录里）
            var used = _data.Samples.Where(s => s.State == "used").OrderByDescending(s => s.MovedAt).Take(200);
            return new SamplesDto(_data.Locations.ToList(), _data.Samples.Where(s => s.State != "used").Concat(used).ToList(), _time.GetLocalNow());
        }
    }

    public IReadOnlyList<SampleDto> OfRun(string runId)
    {
        lock (_gate)
        {
            EnsureLoaded();
            return _data.Samples.Where(s => s.RunId == runId).OrderBy(s => s.CreatedAt).ToList();
        }
    }

    public IReadOnlyList<SampleMoveDto> Log(string sampleId, int limit = 200)
    {
        var path = PathOf(_options.CurrentValue.LogFile);
        if (!File.Exists(path)) return Array.Empty<SampleMoveDto>();
        var list = new List<SampleMoveDto>();
        lock (_gate)
        {
            foreach (var line in File.ReadLines(path, Encoding.UTF8))
            {
                if (line.Length == 0 || !line.Contains(sampleId, StringComparison.OrdinalIgnoreCase)) continue;
                try
                {
                    if (JsonSerializer.Deserialize<SampleMoveDto>(line, Json) is { } e && string.Equals(e.SampleId, sampleId, StringComparison.OrdinalIgnoreCase)) list.Add(e);
                }
                catch (JsonException) { }
            }
        }
        // 同一时刻的按写进去的先后倒过来
        return Enumerable.Reverse(list).OrderByDescending(e => e.At).Take(Math.Clamp(limit, 1, 1000)).ToList();
    }

    /// <summary>扫到一个码：样品码、位置码、格子码（位置码-格子，或者位置码:格子）。不认识的 Kind = unknown。</summary>
    public SampleScanDto Scan(string code)
    {
        var c = (code ?? "").Trim();
        lock (_gate)
        {
            EnsureLoaded();
            if (_data.Samples.FirstOrDefault(s => string.Equals(s.Id, c, StringComparison.OrdinalIgnoreCase)) is { } s) return new SampleScanDto(c, "sample", Sample: s);
            if (_data.Locations.FirstOrDefault(l => string.Equals(l.Code, c, StringComparison.OrdinalIgnoreCase)) is { } l) return new SampleScanDto(c, "location", Location: l);
            foreach (var loc in _data.Locations.Where(x => x.Kind == "rack").OrderByDescending(x => x.Code.Length))
            {
                if (c.Length <= loc.Code.Length + 1 || !c.StartsWith(loc.Code, StringComparison.OrdinalIgnoreCase)) continue;
                var sep = c[loc.Code.Length];
                if (sep is not ('-' or ':')) continue;
                var slot = NormalSlot(loc, c[(loc.Code.Length + 1)..]);
                if (slot != null) return new SampleScanDto(c, "slot", Location: loc, Slot: slot);
            }
            return new SampleScanDto(c, "unknown");
        }
    }

    // ================= 位置（工艺员） =================

    public SampleLocationDto SaveLocation(SampleLocationDto l, string by)
    {
        var name = (l.Name ?? "").Trim();
        if (name.Length == 0 || name.Length > 40) throw FlowRuntimeException.BadRequest("位置要有名字（40 个字以内）");
        if (l.Kind is not ("rack" or "spot")) throw FlowRuntimeException.BadRequest("位置是架子（几行几列）还是单个位置");
        if (l.Kind == "rack" && (l.Rows < 1 || l.Rows > MaxRows || l.Cols < 1 || l.Cols > MaxCols))
            throw FlowRuntimeException.BadRequest($"架子几行几列：行 1–{MaxRows}，列 1–{MaxCols}");
        if (l.Kind == "spot" && l.Capacity is < 1 or > 9999) throw FlowRuntimeException.BadRequest("最多放几个：1–9999，不限就空着");
        var note = string.IsNullOrWhiteSpace(l.Note) ? null : l.Note.Trim();
        SampleLocationDto result;
        lock (_gate)
        {
            EnsureLoaded();
            var now = _time.GetLocalNow();
            var old = string.IsNullOrEmpty(l.Id) ? null : _data.Locations.FirstOrDefault(x => x.Id == l.Id) ?? throw FlowRuntimeException.NotFound($"没有位置 {l.Id}");
            var seq = _data.LocationSeq;
            var id = old?.Id ?? $"L-{seq + 1:0000}";
            var code = string.IsNullOrWhiteSpace(l.Code) ? old?.Code ?? id : l.Code.Trim();
            if (!CodeRe.IsMatch(code)) throw FlowRuntimeException.BadRequest("位置的码：字母数字开头，2–40 个字母、数字或 - _ . :");
            if (_data.Locations.Any(x => x.Id != id && string.Equals(x.Code, code, StringComparison.OrdinalIgnoreCase)))
                throw FlowRuntimeException.Conflict($"已经有一个位置的码是「{code}」了");
            if (_data.Samples.Any(s => string.Equals(s.Id, code, StringComparison.OrdinalIgnoreCase)))
                throw FlowRuntimeException.Conflict($"「{code}」是一个样品的码");
            if (SlotOwner(code, id) is { } owner) throw FlowRuntimeException.Conflict($"「{code}」是「{owner}」上一格的码：扫的时候分不清");
            if (l.Kind == "rack" && ClashWithSlots(code, l.Rows, l.Cols) is { } clash) throw FlowRuntimeException.Conflict($"这个架子的格子码会和「{clash}」一样：换一个码");
            var saved = new SampleLocationDto(id, code, name, l.Kind, l.Kind == "rack" ? l.Rows : 0, l.Kind == "rack" ? l.Cols : 0,
                l.Kind == "spot" ? l.Capacity : null, string.IsNullOrWhiteSpace(l.DeviceId) ? null : l.DeviceId.Trim(), l.Out, note, by, now);
            var here = _data.Samples.Where(s => s.LocationId == id && s.State != "used").ToList();
            if (old != null && here.Count > 0)
            {
                // 改小了、换了种类：放着的样品要放得下
                if (saved.Kind != old.Kind) throw FlowRuntimeException.Conflict($"上面还放着 {here.Count} 个样品：先移走再改成{(saved.Kind == "rack" ? "架子" : "单个位置")}");
                if (saved.Kind == "rack" && here.Any(s => s.Slot == null || NormalSlot(saved, s.Slot) == null))
                    throw FlowRuntimeException.Conflict("改小了以后有的样品没地方放：先把外面几格的移走");
                if (saved.Capacity is { } cap && here.Count > cap) throw FlowRuntimeException.Conflict($"上面放着 {here.Count} 个，最多放几个不能比这少");
            }
            var snapshot = _data.Locations.ToList();
            if (old == null) { _data.LocationSeq++; _data.Locations.Add(saved); }
            else _data.Locations[_data.Locations.IndexOf(old)] = saved;
            try { SaveData(); }
            catch { _data.Locations = snapshot; _data.LocationSeq = seq; throw; }
            result = saved;
        }
        Changed?.Invoke(this, EventArgs.Empty);
        return result;
    }

    public SampleLocationDto DeleteLocation(string id)
    {
        SampleLocationDto gone;
        lock (_gate)
        {
            EnsureLoaded();
            var old = _data.Locations.FirstOrDefault(x => x.Id == id) ?? throw FlowRuntimeException.NotFound($"没有位置 {id}");
            var n = _data.Samples.Count(s => s.LocationId == id && s.State != "used");
            if (n > 0) throw FlowRuntimeException.Conflict($"上面还放着 {n} 个样品：先移走");
            var snapshot = _data.Locations.ToList();
            _data.Locations.Remove(old);
            try { SaveData(); }
            catch { _data.Locations = snapshot; throw; }
            gone = old;
        }
        Changed?.Invoke(this, EventArgs.Empty);
        return gone;
    }

    // ================= 样品（操作员） =================

    public SampleDto Register(RegisterSampleRequest r, string by)
    {
        var container = Text(r.Container, "容器", 30) ?? throw FlowRuntimeException.BadRequest("什么容器（2 mL 样品瓶、96 孔板……）");
        var content = Text(r.Content, "里面是什么", 60) ?? throw FlowRuntimeException.BadRequest("里面是什么");
        SampleDto saved;
        lock (_gate)
        {
            EnsureLoaded();
            var (loc, slot) = string.IsNullOrWhiteSpace(r.LocationId) ? (null, null) : Place(r.LocationId!, r.Slot, null);
            if (r.PlateRows != 0 || r.PlateCols != 0)
            {
                if (r.PlateRows < 1 || r.PlateRows > MaxRows || r.PlateCols < 1 || r.PlateCols > MaxCols) throw FlowRuntimeException.BadRequest($"孔板最多 {MaxRows} 行 × {MaxCols} 列");
            }
            saved = AddSample(r.Code, container, content, loc?.Id, slot, by, null, null, null, null, false, Text(r.Note, "备注", 200));
            if (r.PlateRows > 0)
            {
                var plate = saved with { PlateRows = r.PlateRows, PlateCols = r.PlateCols };
                Replace(saved, plate);
                saved = plate;
            }
        }
        Changed?.Invoke(this, EventArgs.Empty);
        return saved;
    }

    /// <summary>记孔板的几个孔里是什么（或者清掉）。板还是一个样品；每记一次在板的记录里加一笔。</summary>
    public SampleDto FillWells(string id, FillWellsRequest r, string by)
    {
        var content = Text(r.Content, "里面是什么", 60);
        var note = Text(r.Note, "备注", 200);
        SampleDto saved;
        lock (_gate)
        {
            EnsureLoaded();
            var old = Find(id);
            if (old.PlateRows < 1) throw FlowRuntimeException.BadRequest($"{old.Id} 不是孔板（登记时选「孔板」才分孔）");
            if (old.State == "used") throw FlowRuntimeException.Conflict($"{old.Id} 已经用完了");
            var grid = new SampleLocationDto("", "", "", "rack", old.PlateRows, old.PlateCols);
            var wells = new List<string>();
            foreach (var raw in r.Wells ?? Array.Empty<string>())
            {
                var w = NormalSlot(grid, raw) ?? throw FlowRuntimeException.BadRequest($"这块板没有「{raw}」这个孔（{old.PlateRows} 行 × {old.PlateCols} 列，A1 到 {(char)('A' + old.PlateRows - 1)}{old.PlateCols}）");
                if (!wells.Contains(w)) wells.Add(w);
            }
            if (wells.Count == 0) throw FlowRuntimeException.BadRequest("先选孔");
            SampleDto? from = null;
            if (!string.IsNullOrWhiteSpace(r.FromSampleId))
            {
                from = Find(r.FromSampleId!);
                if (from.Id == old.Id) throw FlowRuntimeException.BadRequest("不能从这块板自己分进来");
                content ??= from.Content.Length > 60 ? from.Content[..60] : from.Content;
            }
            var now = _time.GetLocalNow();
            var map = new SortedDictionary<string, SampleWellDto>(old.Wells?.ToDictionary(kv => kv.Key, kv => kv.Value) ?? new(), WellOrder);
            var clear = content == null;
            if (clear && !wells.Any(map.ContainsKey)) return old;
            foreach (var w in wells)
            {
                if (clear) map.Remove(w);
                else map[w] = new SampleWellDto(content!, from?.Id, note, by, now);
            }
            saved = old with { Wells = map };
            Replace(old, saved);
            var names = wells.Count <= 12 ? string.Join("、", wells) : string.Join("、", wells.Take(12)) + $" 等 {wells.Count} 个孔";
            var what = clear ? $"清掉 {names}" : $"{names}：{content}{(from != null ? $"（从 {from.Id}）" : "")}";
            if (note != null) what += " · " + note;
            AppendLog(new SampleMoveDto(now, old.Id, "well", old.LocationId, old.Slot, old.LocationId, old.Slot, by, null, what.Length > 400 ? what[..400] : what));
        }
        Changed?.Invoke(this, EventArgs.Empty);
        return saved;
    }

    // 孔的顺序：A1、A2 … A12、B1（不是按字符串排的 A1、A10、A11）
    private static readonly IComparer<string> WellOrder = Comparer<string>.Create((a, b) =>
        a[0] != b[0] ? a[0].CompareTo(b[0]) : int.Parse(a.AsSpan(1), CultureInfo.InvariantCulture).CompareTo(int.Parse(b.AsSpan(1), CultureInfo.InvariantCulture)));

    public SampleDto Move(string id, MoveSampleRequest r, string by, string? runId = null)
    {
        SampleDto saved;
        lock (_gate)
        {
            EnsureLoaded();
            saved = MoveLocked(id, r.LocationId, r.Slot, by, runId, Text(r.Note, "备注", 200));
        }
        Changed?.Invoke(this, EventArgs.Empty);
        return saved;
    }

    public SampleDto Used(string id, string by, string? note, string? runId = null)
    {
        SampleDto saved;
        lock (_gate)
        {
            EnsureLoaded();
            saved = UsedLocked(id, by, Text(note, "备注", 200), runId);
        }
        Changed?.Invoke(this, EventArgs.Empty);
        return saved;
    }

    // ================= 流程里的「样品」 =================

    (string Code, string Where) ISampleBook.Create(string runId, string flowName, string nodeId, string stepKey, string step, bool simulation, string locationId, string? slot, string? container, string? content)
    {
        SampleDto s;
        lock (_gate)
        {
            EnsureLoaded();
            // 断电前已经新建了（检查点没来得及记）：不再建一个
            if (_data.Samples.FirstOrDefault(x => x.RunId == runId && x.NodeId == nodeId && x.StepKey == stepKey) is { } done)
                return (done.Id, Where(done.LocationId, done.Slot));
            var (loc, sl) = Place(locationId, slot, null);
            s = AddSample(null, string.IsNullOrWhiteSpace(container) ? "样品瓶" : container.Trim(), string.IsNullOrWhiteSpace(content) ? step : content.Trim(),
                loc.Id, sl, $"流程「{flowName}」", runId, flowName, nodeId, step, simulation, null, stepKey);
        }
        Changed?.Invoke(this, EventArgs.Empty);
        return (s.Id, Where(s.LocationId, s.Slot));
    }

    bool ISampleBook.Present(string locationId, string? slot, string runId, DateTimeOffset since)
    {
        lock (_gate)
        {
            EnsureLoaded();
            var loc = _data.Locations.FirstOrDefault(x => x.Id == locationId) ?? throw FlowRuntimeException.NotFound($"没有位置「{locationId}」");
            var sl = slot == null ? null : NormalSlot(loc, slot) ?? throw FlowRuntimeException.BadRequest($"「{loc.Name}」没有格子 {slot}");
            return _data.Samples.Any(s => s.State != "used" && s.LocationId == loc.Id && (sl == null || s.Slot == sl) && (s.RunId == runId || s.MovedAt >= since));
        }
    }

    string? ISampleBook.Describe(string locationId, string? slot)
    {
        lock (_gate)
        {
            EnsureLoaded();
            return _data.Locations.Any(x => x.Id == locationId) ? Where(locationId, slot) : null;
        }
    }

    (string Code, string Where) ISampleBook.MoveLatest(string runId, string nodeId, string locationId, string? slot, string by)
    {
        SampleDto s;
        lock (_gate)
        {
            EnsureLoaded();
            var latest = Latest(runId, nodeId);
            s = MoveLocked(latest.Id, locationId, slot, by, runId, null);
        }
        Changed?.Invoke(this, EventArgs.Empty);
        return (s.Id, Where(s.LocationId, s.Slot));
    }

    string ISampleBook.UseLatest(string runId, string nodeId, string by)
    {
        SampleDto s;
        lock (_gate)
        {
            EnsureLoaded();
            s = UsedLocked(Latest(runId, nodeId).Id, by, null, runId);
        }
        Changed?.Invoke(this, EventArgs.Empty);
        return s.Id;
    }

    // ================= 里面 =================

    private SampleDto Latest(string runId, string nodeId) =>
        _data.Samples.Where(s => s.RunId == runId && s.NodeId == nodeId).OrderByDescending(s => s.CreatedAt).FirstOrDefault()
        ?? throw FlowRuntimeException.Conflict("这次运行里那一步还没新建样品");

    /// <summary>在锁里调：放到哪（架子不写格子给第一个空格；格子要空着；单个位置不超过最多几个）。moving：正在移的样品（它自己占的格子不算）。</summary>
    private (SampleLocationDto Loc, string? Slot) Place(string locationId, string? slot, SampleDto? moving)
    {
        var loc = _data.Locations.FirstOrDefault(x => x.Id == locationId)
            ?? _data.Locations.FirstOrDefault(x => string.Equals(x.Code, locationId, StringComparison.OrdinalIgnoreCase))
            ?? throw FlowRuntimeException.NotFound($"没有位置「{locationId}」");
        var here = _data.Samples.Where(s => s.State != "used" && s.LocationId == loc.Id && s.Id != moving?.Id).ToList();
        if (loc.Kind == "rack")
        {
            string? sl;
            if (string.IsNullOrWhiteSpace(slot))
            {
                var taken = here.Select(s => s.Slot).ToHashSet(StringComparer.Ordinal);
                sl = AllSlots(loc).FirstOrDefault(x => !taken.Contains(x)) ?? throw FlowRuntimeException.Conflict($"「{loc.Name}」放满了");
            }
            else
            {
                sl = NormalSlot(loc, slot) ?? throw FlowRuntimeException.BadRequest($"「{loc.Name}」没有格子 {slot}（{loc.Rows} 行 × {loc.Cols} 列）");
                if (here.FirstOrDefault(s => s.Slot == sl) is { } other) throw FlowRuntimeException.Conflict($"「{loc.Name}」{sl} 已经放着 {other.Id}");
            }
            return (loc, sl);
        }
        if (loc.Capacity is { } cap && here.Count >= cap) throw FlowRuntimeException.Conflict($"「{loc.Name}」最多放 {cap} 个，已经满了");
        return (loc, null);
    }

    private SampleDto AddSample(string? code, string container, string content, string? locationId, string? slot, string by,
        string? runId, string? flowName, string? nodeId, string? step, bool simulation, string? note, string? stepKey = null)
    {
        var now = _time.GetLocalNow();
        var day = now.ToString("MMdd", CultureInfo.InvariantCulture);
        var (seqDay, seq) = (_data.SeqDay, _data.SampleSeq);
        string id;
        if (!string.IsNullOrWhiteSpace(code))
        {
            id = code.Trim();
            if (!CodeRe.IsMatch(id)) throw FlowRuntimeException.BadRequest("样品码：字母数字开头，2–40 个字母、数字或 - _ . :");
            if (_data.Samples.Any(s => string.Equals(s.Id, id, StringComparison.OrdinalIgnoreCase))) throw FlowRuntimeException.Conflict($"已经有样品「{id}」了");
            if (_data.Locations.Any(l => string.Equals(l.Code, id, StringComparison.OrdinalIgnoreCase))) throw FlowRuntimeException.Conflict($"「{id}」是一个位置的码");
            if (SlotOwner(id, null) is { } owner) throw FlowRuntimeException.Conflict($"「{id}」是「{owner}」上一格的码：扫的时候分不清");
        }
        else
        {
            if (_data.SeqDay != day) { _data.SeqDay = day; _data.SampleSeq = 0; }
            do id = $"S-{day}-{++_data.SampleSeq:000}";
            while (_data.Samples.Any(s => string.Equals(s.Id, id, StringComparison.OrdinalIgnoreCase)));
        }
        var s = new SampleDto(id, container, content, locationId, slot, "here", by, now, now, runId, flowName, nodeId, step, simulation, note, stepKey);
        _data.Samples.Add(s);
        try
        {
            SaveData();
        }
        catch
        {
            _data.Samples.Remove(s);
            (_data.SeqDay, _data.SampleSeq) = (seqDay, seq);
            throw;
        }
        AppendLog(new SampleMoveDto(now, id, "create", null, null, locationId, slot, by, runId, note));
        return s;
    }

    private SampleDto MoveLocked(string id, string locationId, string? slot, string by, string? runId, string? note)
    {
        var old = Find(id);
        if (old.State == "used") throw FlowRuntimeException.Conflict($"{old.Id} 已经用完了");
        var (loc, sl) = Place(locationId, slot, old);
        if (old.LocationId == loc.Id && old.Slot == sl) return old;
        var now = _time.GetLocalNow();
        var saved = old with { LocationId = loc.Id, Slot = sl, MovedAt = now };
        Replace(old, saved);
        AppendLog(new SampleMoveDto(now, old.Id, "move", old.LocationId, old.Slot, loc.Id, sl, by, runId, note));
        return saved;
    }

    private SampleDto UsedLocked(string id, string by, string? note, string? runId)
    {
        var old = Find(id);
        if (old.State == "used") return old;
        var now = _time.GetLocalNow();
        var saved = old with { State = "used", MovedAt = now };
        Replace(old, saved);
        AppendLog(new SampleMoveDto(now, old.Id, "used", old.LocationId, old.Slot, null, null, by, runId, note));
        return saved;
    }

    private SampleDto Find(string id) =>
        _data.Samples.FirstOrDefault(s => string.Equals(s.Id, id?.Trim(), StringComparison.OrdinalIgnoreCase)) ?? throw FlowRuntimeException.NotFound($"没有样品「{id}」");

    private void Replace(SampleDto old, SampleDto saved)
    {
        var i = _data.Samples.IndexOf(old);
        _data.Samples[i] = saved;
        try { SaveData(); }
        catch { _data.Samples[i] = old; throw; }
    }

    private string Where(string? locationId, string? slot)
    {
        var loc = _data.Locations.FirstOrDefault(x => x.Id == locationId);
        if (loc == null) return "—";
        return slot == null ? loc.Name : $"{loc.Name} · {slot}";
    }

    /// <summary>这个码是不是哪个架子（不算 exceptId）上一格的码（「L-A-B3」）：是就返回那个架子的名字。</summary>
    private string? SlotOwner(string code, string? exceptId)
    {
        foreach (var loc in _data.Locations.Where(x => x.Kind == "rack" && x.Id != exceptId))
        {
            if (code.Length <= loc.Code.Length + 1 || !code.StartsWith(loc.Code, StringComparison.OrdinalIgnoreCase) || code[loc.Code.Length] is not ('-' or ':')) continue;
            if (NormalSlot(loc, code[(loc.Code.Length + 1)..]) != null) return loc.Name;
        }
        return null;
    }

    /// <summary>新的架子码 + 格子会不会和已有的样品码、位置码一样。</summary>
    private string? ClashWithSlots(string code, int rows, int cols)
    {
        var probe = new SampleLocationDto("", code, "", "rack", rows, cols);
        foreach (var c in _data.Samples.Select(s => s.Id).Concat(_data.Locations.Where(l => !string.Equals(l.Code, code, StringComparison.OrdinalIgnoreCase)).Select(l => l.Code)))
        {
            if (c.Length <= code.Length + 1 || !c.StartsWith(code, StringComparison.OrdinalIgnoreCase) || c[code.Length] is not ('-' or ':')) continue;
            if (NormalSlot(probe, c[(code.Length + 1)..]) != null) return c;
        }
        return null;
    }

    /// <summary>「b3」「B03」→「B3」；超出架子的、写法不对的返回 null。</summary>
    public static string? NormalSlot(SampleLocationDto loc, string raw)
    {
        var t = (raw ?? "").Trim().ToUpperInvariant();
        if (t.Length < 2 || t[0] < 'A' || t[0] > 'Z') return null;
        if (!int.TryParse(t.AsSpan(1), NumberStyles.None, CultureInfo.InvariantCulture, out var col)) return null;
        var row = t[0] - 'A' + 1;
        if (loc.Kind != "rack" || row > loc.Rows || col < 1 || col > loc.Cols) return null;
        return $"{t[0]}{col}";
    }

    private static IEnumerable<string> AllSlots(SampleLocationDto loc)
    {
        for (var r = 0; r < loc.Rows; r++)
            for (var c = 1; c <= loc.Cols; c++)
                yield return $"{(char)('A' + r)}{c}";
    }

    private static string? Text(string? s, string what, int max)
    {
        var t = s?.Trim();
        if (string.IsNullOrEmpty(t)) return null;
        if (t.Length > max) throw FlowRuntimeException.BadRequest($"{what}太长了（{max} 个字以内）");
        return t;
    }

    // ================= 存 =================

    private void EnsureLoaded()
    {
        if (_loaded) return;
        var path = PathOf(_options.CurrentValue.File);
        if (File.Exists(path))
        {
            try
            {
                _data = JsonSerializer.Deserialize<Data>(File.ReadAllText(path, Encoding.UTF8), JsonFile) ?? new Data();
            }
            catch (Exception ex)
            {
                // 读不出来不能当成空的（一存就把原来的盖掉了）：留着原文件，这次不让改
                _logger.LogError(ex, "样品记录 {Path} 读不出来", path);
                throw new FlowRuntimeException(500, $"样品记录读不出来（{Path.GetFileName(path)}）：看一下这个文件");
            }
        }
        _loaded = true;
    }

    private void SaveData()
    {
        var path = PathOf(_options.CurrentValue.File);
        Directory.CreateDirectory(Path.GetDirectoryName(path)!);
        var tmp = path + ".tmp";
        File.WriteAllText(tmp, JsonSerializer.Serialize(_data, JsonFile), Encoding.UTF8);
        File.Move(tmp, path, overwrite: true);
    }

    private void AppendLog(SampleMoveDto e)
    {
        try
        {
            var path = PathOf(_options.CurrentValue.LogFile);
            Directory.CreateDirectory(Path.GetDirectoryName(path)!);
            File.AppendAllText(path, JsonSerializer.Serialize(e, Json) + "\n", Encoding.UTF8);
        }
        catch (Exception ex)
        {
            _logger.LogError(ex, "样品移动记录写不进去：{Sample} {What}", e.SampleId, e.What);
        }
    }

    private static string PathOf(string p) => Path.IsPathRooted(p) ? p : Path.Combine(AppContext.BaseDirectory, p);
}
