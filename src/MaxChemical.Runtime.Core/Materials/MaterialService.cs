using System.Globalization;
using System.Text;
using System.Text.Json;
using MaxChemical.Contracts;
using MaxChemical.Runtime.Core.Alarms;
using MaxChemical.Runtime.Core.Flows;
using MaxChemical.Runtime.Core.Tags;
using Microsoft.Extensions.Hosting;
using Microsoft.Extensions.Logging;
using Microsoft.Extensions.Options;

namespace MaxChemical.Runtime.Core.Materials;

public sealed class MaterialOptions
{
    public const string Section = "Materials";
    public string File { get; set; } = "State/materials.json";
    public string LogFile { get; set; } = "State/material-log.jsonl";
    public int CheckIntervalMs { get; set; } = 1000;
}

/// <summary>
/// 原料和试剂（画板 Helm-Materials / Helm-MatNew）：登记、补料、余量。
/// 余量三种算法：按泵的实际流量读数往下扣（每秒积一次，读数读不到的那段不扣，界面上写着）；直接用一个读数（天平、钢瓶压力表）；补料时手填。
/// 低于提醒线报一条警告，补上去自动恢复。每次运行按流量扣了多少记进用量记录（带运行编号），补料也记（带批号）。
/// 流程里没有写每次要用多少原料，所以算不出「队列要多少、够不够」，界面上不显示假的数。
/// </summary>
public sealed class MaterialService : BackgroundService
{
    private readonly TagStore _tags;
    private readonly AlarmService _alarms;
    private readonly FlowRuntime _flows;
    private readonly TimeProvider _time;
    private readonly IOptionsMonitor<MaterialOptions> _options;
    private readonly ILogger<MaterialService> _logger;
    private readonly object _gate = new();
    private Data _data = new();
    private bool _loaded;
    private bool _dirty;
    private DateTimeOffset _lastTick;
    private DateTimeOffset _lastSave;
    // 这次运行每种原料按流量扣了多少
    // 每次运行每种原料用了多少（按泵流量算的，运行结束时记一笔）
    private readonly Dictionary<(string RunId, string MaterialId), double> _used = new();
    private readonly Dictionary<string, string> _problems = new();
    private readonly HashSet<string> _low = new();

    public MaterialService(TagStore tags, AlarmService alarms, FlowRuntime flows, TimeProvider time, IOptionsMonitor<MaterialOptions> options, ILogger<MaterialService> logger)
    {
        _tags = tags;
        _alarms = alarms;
        _flows = flows;
        _time = time;
        _options = options;
        _logger = logger;
    }

    public event EventHandler? Changed;

    private sealed class Data
    {
        public int Seq { get; set; }
        public List<MaterialDto> Items { get; set; } = new();
    }

    public static readonly string[] Kinds = { "solution", "pure", "gas", "solid" };
    public static readonly string[] Tracks = { "flow", "reading", "manual" };
    public static readonly string[] HazardList = { "易燃", "腐蚀", "有毒", "氧化性", "怕水", "要避光" };

    // ================= 读 =================

    public MaterialsDto Get()
    {
        lock (_gate)
        {
            EnsureLoaded();
            return new MaterialsDto(_data.Items.Select(m => m with { TrackProblem = _problems.GetValueOrDefault(m.Id) }).ToList(), _time.GetLocalNow());
        }
    }

    public IReadOnlyList<MaterialLogDto> Log(string id, int limit = 200)
    {
        var path = PathOf(_options.CurrentValue.LogFile);
        if (!File.Exists(path)) return Array.Empty<MaterialLogDto>();
        var list = new List<MaterialLogDto>();
        lock (_gate)
        {
            foreach (var line in File.ReadLines(path, Encoding.UTF8))
            {
                if (line.Length == 0 || !line.Contains(id, StringComparison.Ordinal)) continue;
                try
                {
                    if (JsonSerializer.Deserialize<MaterialLogDto>(line, Json) is { } e && e.MaterialId == id) list.Add(e);
                }
                catch (JsonException) { }
            }
        }
        return list.OrderByDescending(e => e.At).Take(Math.Clamp(limit, 1, 1000)).ToList();
    }

    // ================= 改（接口记审计） =================

    public MaterialDto Save(MaterialDto m, string by)
    {
        var clean = Validate(m);
        MaterialDto saved;
        lock (_gate)
        {
            EnsureLoaded();
            var now = _time.GetLocalNow();
            var old = string.IsNullOrEmpty(clean.Id) ? null : _data.Items.FirstOrDefault(x => x.Id == clean.Id) ?? throw FlowRuntimeException.NotFound($"没有原料 {clean.Id}");
            if (_data.Items.Any(x => x.Id != clean.Id && x.Name == clean.Name && x.Batch == clean.Batch))
                throw FlowRuntimeException.Conflict($"已经有「{clean.Name}」{(clean.Batch != null ? "批号 " + clean.Batch : "")}了");
            MaterialLogDto? log;
            var snapshot = _data.Items.ToList();
            var seq = _data.Seq;
            if (old == null)
            {
                _data.Seq++;
                saved = clean with { Id = $"M-{_data.Seq:0000}", UpdatedBy = by, UpdatedAt = now, AmountAt = now };
                _data.Items.Add(saved);
                log = new MaterialLogDto(now, saved.Id, "create", saved.Amount, null, saved.Amount, saved.Batch, by, null, null);
            }
            else
            {
                // 按流量扣、按读数的余量由 Runtime 算：改资料不动余量（免得把打开编辑以后扣掉的又加回去）
                var amount = old.Track == "manual" && clean.Track == "manual" ? clean.Amount : old.Amount;
                saved = clean with { Amount = amount, UpdatedBy = by, UpdatedAt = now, AmountAt = amount != old.Amount ? now : old.AmountAt };
                _data.Items[_data.Items.IndexOf(old)] = saved;
                log = amount != old.Amount
                    ? new MaterialLogDto(now, saved.Id, "set", amount - old.Amount, old.Amount, amount, saved.Batch, by, _flows.Current?.RunId, "改资料时改了余量")
                    : null;
            }
            try
            {
                SaveData();
            }
            catch
            {
                _data.Items = snapshot;
                _data.Seq = seq;
                throw;
            }
            if (log != null) AppendLog(log);
        }
        CheckLow(saved.Id);
        Changed?.Invoke(this, EventArgs.Empty);
        return saved;
    }

    public MaterialDto Delete(string id, string by)
    {
        MaterialDto gone;
        lock (_gate)
        {
            EnsureLoaded();
            gone = _data.Items.FirstOrDefault(x => x.Id == id) ?? throw FlowRuntimeException.NotFound($"没有原料 {id}");
            _data.Items.Remove(gone);
            try
            {
                SaveData();
            }
            catch
            {
                _data.Items.Add(gone);
                throw;
            }
            foreach (var k in _used.Keys.Where(k => k.MaterialId == id).ToList()) _used.Remove(k);
            AppendLog(new MaterialLogDto(_time.GetLocalNow(), id, "delete", null, gone.Amount, null, gone.Batch, by, null, gone.Name));
        }
        CheckLow(id);
        Changed?.Invoke(this, EventArgs.Empty);
        return gone;
    }

    public MaterialDto Refill(string id, RefillMaterialRequest r, string by)
    {
        if ((r.Added == null) == (r.SetTo == null)) throw FlowRuntimeException.BadRequest("填加了多少，或者现在一共多少");
        if (r.Added is { } a && !(double.IsFinite(a) && a > 0)) throw FlowRuntimeException.BadRequest("加了多少要大于 0");
        if (r.SetTo is { } t && !(double.IsFinite(t) && t >= 0)) throw FlowRuntimeException.BadRequest("现在一共多少不能小于 0");
        var batch = r.Batch?.Trim();
        if (r.NewBatch && string.IsNullOrEmpty(batch)) throw FlowRuntimeException.BadRequest("新的一批要写批号");
        var expiry = r.Expiry is { Length: > 0 } e ? ParseDate(e) : null;
        var note = string.IsNullOrWhiteSpace(r.Note) ? null : r.Note.Trim();
        MaterialDto saved;
        lock (_gate)
        {
            EnsureLoaded();
            var m = _data.Items.FirstOrDefault(x => x.Id == id) ?? throw FlowRuntimeException.NotFound($"没有原料 {id}");
            if (m.Track == "reading") throw FlowRuntimeException.Conflict($"「{m.Name}」的余量直接读{TagLabel(m.Tag)}，不用手填");
            var now = _time.GetLocalNow();
            var after = r.Added is { } add ? m.Amount + add : r.SetTo!.Value;
            if (m.Capacity is { } cap && after > cap * 1.05) throw FlowRuntimeException.BadRequest($"补完 {Num(after)} {m.Unit}，超过容器的 {Num(cap)} {m.Unit}");
            saved = m with
            {
                Amount = after,
                AmountAt = now,
                Batch = r.NewBatch ? batch : m.Batch,
                Expiry = r.NewBatch ? expiry : expiry ?? m.Expiry,
                UpdatedBy = by,
                UpdatedAt = now,
            };
            var k = _data.Items.IndexOf(m);
            _data.Items[k] = saved;
            try
            {
                SaveData();
            }
            catch
            {
                _data.Items[k] = m;   // 没存上：不算补了（不然重试会补两次）
                throw;
            }
            AppendLog(new MaterialLogDto(now, id, r.Added != null ? "refill" : "set", after - m.Amount, m.Amount, after, saved.Batch, by, _flows.Current?.RunId,
                (r.NewBatch ? "新的一批" : "同一批") + (note != null ? " · " + note : "")));
        }
        CheckLow(saved.Id);
        Changed?.Invoke(this, EventArgs.Empty);
        return saved;
    }

    private MaterialDto Validate(MaterialDto m)
    {
        var name = m.Name?.Trim() ?? "";
        if (name.Length == 0) throw FlowRuntimeException.BadRequest("写一下名字");
        if (name.Length > 40) throw FlowRuntimeException.BadRequest("名字太长了（最多 40 字）");
        if (!Kinds.Contains(m.Kind)) throw FlowRuntimeException.BadRequest("是什么：溶液、纯试剂、气体或固体");
        if (!Tracks.Contains(m.Track)) throw FlowRuntimeException.BadRequest("余量怎么算：按泵流量扣、按读数或补料时手填");
        var unit = m.Unit?.Trim() ?? "";
        if (unit.Length is 0 or > 8) throw FlowRuntimeException.BadRequest("余量的单位要填（mL、g、MPa…）");
        if (!double.IsFinite(m.Amount) || m.Amount < 0) throw FlowRuntimeException.BadRequest("现在有多少不能小于 0");
        if (m.Capacity is { } c && !(double.IsFinite(c) && c > 0)) throw FlowRuntimeException.BadRequest("容量要大于 0");
        if (m.LowAt is { } l && !(double.IsFinite(l) && l >= 0)) throw FlowRuntimeException.BadRequest("提醒线不能小于 0");
        if (m.Conc is { } k && !(double.IsFinite(k) && k >= 0)) throw FlowRuntimeException.BadRequest("浓度不能小于 0");
        var tag = string.IsNullOrWhiteSpace(m.Tag) ? null : m.Tag.Trim();
        if (m.Track != "manual")
        {
            if (tag == null) throw FlowRuntimeException.BadRequest(m.Track == "flow" ? "选哪台泵的流量读数" : "选用哪个读数");
            if (string.IsNullOrWhiteSpace(m.DeviceId) || !tag.StartsWith(m.DeviceId + ".", StringComparison.Ordinal))
                throw FlowRuntimeException.BadRequest("读数要是「装在哪」那台设备的");
            if (m.Track == "flow" && unit != "mL") throw FlowRuntimeException.BadRequest("按泵流量扣的，余量单位要是 mL");
        }
        var hazards = (m.Hazards ?? Array.Empty<string>()).Where(HazardList.Contains).Distinct().ToList();
        return m with
        {
            Name = name,
            Unit = unit,
            Tag = m.Track == "manual" ? null : tag,
            DeviceId = string.IsNullOrWhiteSpace(m.DeviceId) ? null : m.DeviceId.Trim(),
            Where = Trim(m.Where, 40),
            Container = Trim(m.Container, 40),
            Solvent = Trim(m.Solvent, 40),
            ConcUnit = Trim(m.ConcUnit, 10),
            Batch = Trim(m.Batch, 40),
            PreparedBy = Trim(m.PreparedBy, 20),
            Expiry = m.Expiry is { Length: > 0 } e ? ParseDate(e) : null,
            Hazards = hazards,
            TrackProblem = null,
        };
    }

    private static string? Trim(string? s, int max)
    {
        s = s?.Trim();
        if (string.IsNullOrEmpty(s)) return null;
        if (s.Length > max) throw FlowRuntimeException.BadRequest($"「{s[..Math.Min(8, s.Length)]}…」太长了（最多 {max} 字）");
        return s;
    }

    private static string ParseDate(string s) =>
        DateOnly.TryParseExact(s.Trim(), "yyyy-MM-dd", CultureInfo.InvariantCulture, DateTimeStyles.None, out var d)
            ? d.ToString("yyyy-MM-dd", CultureInfo.InvariantCulture)
            : throw FlowRuntimeException.BadRequest("有效期写成 2026-12-30 这样");

    // ================= 每秒：按流量扣、读读数 =================

    protected override async Task ExecuteAsync(CancellationToken stoppingToken)
    {
        while (!stoppingToken.IsCancellationRequested)
        {
            try
            {
                Tick();
            }
            catch (Exception ex)
            {
                _logger.LogError(ex, "算原料余量出错");
            }
            try
            {
                await Task.Delay(TimeSpan.FromMilliseconds(Math.Max(200, _options.CurrentValue.CheckIntervalMs)), _time, stoppingToken).ConfigureAwait(false);
            }
            catch (OperationCanceledException)
            {
                break;
            }
        }
        lock (_gate) if (_dirty) SaveData();
    }

    /// <summary>算一遍（测试里直接调）。</summary>
    internal void Tick()
    {
        var changed = new List<MaterialDto>();
        lock (_gate)
        {
            EnsureLoaded();
            var now = _time.GetLocalNow();
            // 两次之间最多算 30 s（读数本身 5 s 不更新就算旧了，不会扣）
            var dt = _lastTick == default ? 0 : Math.Clamp((now - _lastTick).TotalSeconds, 0, 30);
            _lastTick = now;
            // 用量记到哪次运行：泵分给了哪个实验就是哪个，没分给谁就是最近开始的那个
            var active = _flows.Active();
            string? RunFor(TagDto? t) => (t?.DeviceId is { } dev ? _flows.Arbiter.OwnerOf(dev) : null) ?? active.LastOrDefault()?.RunId;
            for (var k = 0; k < _data.Items.Count; k++)
            {
                var m = _data.Items[k];
                if (m.Track == "manual") { _problems.Remove(m.Id); continue; }
                var tag = m.Tag == null ? null : _tags.Get(m.Tag);
                var (v, problem) = Read(tag);
                if (problem != null) { _problems[m.Id] = problem; continue; }
                if (m.Track == "reading")
                {
                    _problems.Remove(m.Id);
                    if (v != m.Amount) { _data.Items[k] = m = m with { Amount = v, AmountAt = now }; _dirty = true; changed.Add(m); }
                    continue;
                }
                // flow：读数是流量，换成 mL/s
                var perSec = FlowToMlPerSecond(v, tag!.Unit);
                if (perSec == null) { _problems[m.Id] = $"流量单位认不出（{tag.Unit}）"; continue; }
                _problems.Remove(m.Id);
                if (perSec <= 0 || dt <= 0) continue;
                var used = Math.Min(m.Amount, perSec.Value * dt);
                if (used <= 0) continue;
                _data.Items[k] = m = m with { Amount = m.Amount - used, AmountAt = now };
                if (RunFor(tag) is { } rid) _used[(rid, m.Id)] = _used.GetValueOrDefault((rid, m.Id)) + used;
                _dirty = true;
                changed.Add(m);
            }
            // 结束了的运行：把它用了多少记下来
            FlushUsed(now, active.Select(a => a.RunId).ToHashSet());
            if (_dirty && now - _lastSave > TimeSpan.FromSeconds(10))
            {
                try { SaveData(); }
                catch (FlowRuntimeException) { }
            }
        }
        foreach (var m in changed) CheckLow(m.Id);
        if (changed.Count > 0) Changed?.Invoke(this, EventArgs.Empty);
    }

    // 在锁里调
    private void FlushUsed(DateTimeOffset now, IReadOnlySet<string> stillRunning)
    {
        foreach (var ((runId, id), used) in _used.Where(p => !stillRunning.Contains(p.Key.RunId)).ToList())
        {
            _used.Remove((runId, id));
            var m = _data.Items.FirstOrDefault(x => x.Id == id);
            if (m == null || used <= 0) continue;
            // 期间可能补过料，「用之前」不可靠，只记用了多少和现在剩多少
            AppendLog(new MaterialLogDto(now, id, "used", -used, null, m.Amount, m.Batch, "按泵流量", runId, null));
        }
    }

    private static (double Value, string? Problem) Read(TagDto? tag)
    {
        if (tag == null) return (0, "读数看不到（设备没部署？）");
        if (tag.Quality is not (TagQuality.Good or TagQuality.Simulated)) return (0, tag.Quality == TagQuality.Stale ? "读数旧了，这段时间没扣" : "读数看不到，这段时间没扣");
        if (tag.Value is null) return (0, "读数看不到");
        try
        {
            var v = Convert.ToDouble(tag.Value, CultureInfo.InvariantCulture);
            return double.IsFinite(v) ? (v, null) : (0, "读数不是数");
        }
        catch (Exception ex) when (ex is FormatException or InvalidCastException or OverflowException)
        {
            return (0, "读数不是数");
        }
    }

    /// <summary>流量读数换成 mL/s；单位认不出返回 null。</summary>
    public static double? FlowToMlPerSecond(double v, string? unit)
    {
        var u = (unit ?? "").Replace(" ", "").Replace("μ", "u").Replace("µ", "u").ToLowerInvariant();
        return u switch
        {
            "ml/min" => v / 60,
            "ml/h" => v / 3600,
            "ml/s" => v,
            "ul/min" => v / 60_000,
            "l/min" => v * 1000 / 60,
            "l/h" => v * 1000 / 3600,
            _ => null,
        };
    }

    /// <summary>按现在的余量报 / 恢复「快用完了」（删掉了的恢复）。</summary>
    private void CheckLow(string id)
    {
        MaterialDto? m;
        bool raise, clear;
        lock (_gate)
        {
            m = _data.Items.FirstOrDefault(x => x.Id == id);
            var low = m is { LowAt: { } l } && m.Amount < l;
            raise = low && _low.Add(id);
            clear = !low && _low.Remove(id);
            // 报 / 恢复也在锁里做，免得和补料、删掉交错（AlarmService 有自己的锁，不会回调这里）
            if (raise)
                _alarms.RaiseSystem(AlarmKey(id), AlarmPriority.Warning, $"{m!.Name}快用完了", $"剩 {Num(m.Amount)} {m.Unit}，低于提醒线 {Num(m.LowAt)} {m.Unit}", "到「原料」页补料");
            if (clear || m == null) _alarms.ReturnSystem(AlarmKey(id));
        }
    }

    public static string AlarmKey(string id) => $"material:{id}";

    private string TagLabel(string? tag) => tag == null ? "读数" : _tags.Get(tag)?.DisplayName is { Length: > 0 } d ? d : tag;

    private static string Num(double? v) => v is { } d ? d.ToString("0.###", CultureInfo.InvariantCulture) : "—";

    // ================= 文件 =================

    private static readonly JsonSerializerOptions Json = new(JsonSerializerDefaults.Web) { WriteIndented = false, Encoder = System.Text.Encodings.Web.JavaScriptEncoder.UnsafeRelaxedJsonEscaping };
    private static readonly JsonSerializerOptions JsonPretty = new(Json) { WriteIndented = true };

    private static string PathOf(string f) => Path.IsPathRooted(f) ? f : Path.Combine(AppContext.BaseDirectory, f);

    private void EnsureLoaded()
    {
        if (_loaded) return;
        var path = PathOf(_options.CurrentValue.File);
        // 原料表坏了：抛出去（不悄悄当成空的，免得补料、登记把它盖掉）
        if (File.Exists(path))
        {
            try
            {
                _data = JsonSerializer.Deserialize<Data>(File.ReadAllText(path, Encoding.UTF8), JsonPretty) ?? new Data();
            }
            catch (JsonException ex)
            {
                _logger.LogError(ex, "原料表读不了");
                throw FlowRuntimeException.Conflict($"原料表 {path} 读不了（{ex.Message}），修好或挪走以后再用");
            }
        }
        _loaded = true;
        foreach (var m in _data.Items) if (m.LowAt is { } l && m.Amount < l) _low.Add(m.Id);
    }

    private void SaveData()
    {
        var path = PathOf(_options.CurrentValue.File);
        try
        {
            Directory.CreateDirectory(Path.GetDirectoryName(path)!);
            var tmp = path + ".tmp";
            File.WriteAllText(tmp, JsonSerializer.Serialize(_data, JsonPretty), Encoding.UTF8);
            File.Move(tmp, path, overwrite: true);
            _dirty = false;
            _lastSave = _time.GetLocalNow();
        }
        catch (Exception ex) when (ex is IOException or UnauthorizedAccessException)
        {
            _logger.LogError(ex, "写原料表失败");
            throw FlowRuntimeException.Conflict("原料表写不进去：" + ex.Message);
        }
    }

    private void AppendLog(MaterialLogDto e)
    {
        var path = PathOf(_options.CurrentValue.LogFile);
        try
        {
            Directory.CreateDirectory(Path.GetDirectoryName(path)!);
            File.AppendAllText(path, JsonSerializer.Serialize(e, Json) + "\n", Encoding.UTF8);
        }
        catch (Exception ex) when (ex is IOException or UnauthorizedAccessException)
        {
            _logger.LogError(ex, "写原料用量记录失败");
        }
    }
}
