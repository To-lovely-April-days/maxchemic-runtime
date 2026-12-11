using System.Net.Http.Json;
using System.Text;
using System.Text.Json;
using System.Text.Json.Serialization;
using MaxChemical.Contracts;
using MaxChemical.Runtime.Core.Doe;
using MaxChemical.Runtime.Core.Flows;
using Microsoft.Extensions.Logging;
using Microsoft.Extensions.Options;

namespace MaxChemical.Runtime.Core.Kinetics;

public sealed class KineticsOptions
{
    public const string Section = "Kinetics";
    public string Folder { get; set; } = "State/kinetics";
    public int MaxDatasets { get; set; } = 100;
}

/// <summary>
/// 反应动力学和热安全（docs/architecture/动力学和热安全.md，画板 Helm-KinData / KinImport / KinFit / KinSafety）。
/// 这里管：导入通用表格（时间、温度、热流）、存（State/kinetics/index.json + data/&lt;Id&gt;.json）、按段和基线积分；
/// 拟合和安全参数交给 Python 服务（services/doe 的 /kinetics/*，和 DOE 的 Ax 同一个服务，用 scipy），这里只把扣好基线的数发过去。
/// </summary>
public sealed class KineticsService
{
    private readonly TimeProvider _time;
    private readonly IOptionsMonitor<KineticsOptions> _options;
    private readonly IOptionsMonitor<DoeOptions> _doe;
    private readonly ILogger<KineticsService> _logger;
    private readonly HttpClient _http;
    private readonly object _gate = new();
    private readonly SemaphoreSlim _one = new(1, 1);
    private Index _index = new();
    private bool _loaded;

    public KineticsService(TimeProvider time, IOptionsMonitor<KineticsOptions> options, IOptionsMonitor<DoeOptions> doe, ILogger<KineticsService> logger, HttpClient? http = null)
    {
        _time = time;
        _options = options;
        _doe = doe;
        _logger = logger;
        _http = http ?? new HttpClient { Timeout = Timeout.InfiniteTimeSpan };
    }

    private sealed class Index
    {
        public int Seq { get; set; }
        public List<KinDatasetDto> Datasets { get; set; } = new();
        public KinFitDto? Fit { get; set; }
        public KinSafetyDto? Safety { get; set; }
        public KinSafetyInputDto? SafetyInput { get; set; }
        public bool FitStale { get; set; }
    }

    private sealed class Series
    {
        public double[] T { get; set; } = Array.Empty<double>();
        public double[] Temp { get; set; } = Array.Empty<double>();
        public double[] Q { get; set; } = Array.Empty<double>();
    }

    private static readonly JsonSerializerOptions JsonFile = new(JsonSerializerDefaults.Web) { WriteIndented = true };
    private static readonly JsonSerializerOptions JsonData = new(JsonSerializerDefaults.Web);
    private static readonly JsonSerializerOptions JsonApi = new(JsonSerializerDefaults.Web) { DefaultIgnoreCondition = JsonIgnoreCondition.WhenWritingNull };

    // ================= 读 =================

    public KineticsDto Get()
    {
        lock (_gate)
        {
            EnsureLoaded();
            return new KineticsDto(_index.Datasets.ToList(), _index.Fit, _index.Safety, _index.SafetyInput, _index.FitStale);
        }
    }

    public KinDatasetDto? Dataset(string id)
    {
        lock (_gate) { EnsureLoaded(); return _index.Datasets.FirstOrDefault(d => d.Id == id); }
    }

    /// <summary>画图用：最多 2000 点（均匀取），基线是段两端的值。</summary>
    public KinSeriesDto SeriesOf(string id)
    {
        KinDatasetDto d;
        Series s;
        lock (_gate)
        {
            EnsureLoaded();
            d = _index.Datasets.FirstOrDefault(x => x.Id == id) ?? throw FlowRuntimeException.NotFound($"没有这组数据（{id}）");
            s = LoadSeries(id);
        }
        var n = s.T.Length;
        var idx = Enumerable.Range(0, Math.Min(2000, n)).Select(i => (int)Math.Round(i * (n - 1.0) / Math.Max(1, Math.Min(2000, n) - 1))).Distinct().ToList();
        var (a, b, b0, b1) = Segment(d, s);
        return new KinSeriesDto(id, idx.Select(i => s.T[i]).ToList(), idx.Select(i => s.Temp[i]).ToList(), idx.Select(i => s.Q[i]).ToList(), b0, b1, s.T[a], s.T[b]);
    }

    /// <summary>报告：拟合、安全参数和它们用到的数据，带校验码（内容的 SHA-256 前 12 位）。至少要拟合过或算过安全参数。</summary>
    public KinReportDto Report(KinReportRequest r, string by, string station)
    {
        lock (_gate)
        {
            EnsureLoaded();
            if (_index.Fit == null && _index.Safety == null) throw FlowRuntimeException.Conflict("还没有结果：先拟合，或者算一次安全参数");
            var used = new HashSet<string>(_index.Fit?.Datasets.Select(d => d.DatasetId) ?? Enumerable.Empty<string>());
            foreach (var id in _index.Safety?.Input.DecompositionIds ?? Array.Empty<string>()) used.Add(id);
            var title = string.IsNullOrWhiteSpace(r.Title) ? "反应动力学和热安全报告" : r.Title.Trim();
            if (title.Length > 80) throw FlowRuntimeException.BadRequest("标题最多 80 个字");
            var note = string.IsNullOrWhiteSpace(r.Note) ? null : r.Note.Trim();
            if (note is { Length: > 500 }) throw FlowRuntimeException.BadRequest("备注最多 500 个字");
            var report = new KinReportDto(title, note, _index.Datasets.Where(d => used.Contains(d.Id)).ToList(), _index.Fit, _index.Safety, _index.FitStale,
                by, _time.GetLocalNow(), station, "");
            var hex = Convert.ToHexString(System.Security.Cryptography.SHA256.HashData(Encoding.UTF8.GetBytes(JsonSerializer.Serialize(report, JsonData))))[..12];
            return report with { Fingerprint = $"{hex[..4]}-{hex[4..8]}-{hex[8..12]}" };
        }
    }

    // ================= 导入、改、删 =================

    public KinPreviewDto Preview(KinFileRequest r) => KineticsTable.Preview(r.FileName, Bytes(r.ContentBase64));

    public KinDatasetDto Import(KinImportRequest r, string by)
    {
        var name = (r.Name ?? "").Trim();
        if (name.Length == 0) throw FlowRuntimeException.BadRequest("给这组数据起个名字");
        if (name.Length > 60) throw FlowRuntimeException.BadRequest("名字最多 60 个字");
        if (r.Mode is not ("isothermal" or "scanning")) throw FlowRuntimeException.BadRequest("实验方式是等温或升温");
        var table = KineticsTable.Read(r.FileName, Bytes(r.ContentBase64));
        var (t, temp, q, _) = KineticsTable.Extract(table, r.Time, r.Temp, r.Heat, r.MassKg, r.ExoDown);
        var mean = temp.Average();
        var spread = temp.Max() - temp.Min();
        double? rate = r.HeatingRateKMin;
        if (r.Mode == "scanning")
        {
            rate ??= Math.Round(KineticsTable.Slope(t, temp) * 60, 2);
            if (rate is not > 0) throw FlowRuntimeException.BadRequest("升温的数据温度要往上走（算出来的升温速率不是正的）");
        }
        var cols = $"时间 {r.Time.Unit} · 温度 {r.Temp.Unit} · 热流 {r.Heat.Unit}";
        lock (_gate)
        {
            EnsureLoaded();
            if (_index.Datasets.Count >= _options.CurrentValue.MaxDatasets) throw FlowRuntimeException.Conflict($"最多 {_options.CurrentValue.MaxDatasets} 组，先删掉几组不用的");
            if (_index.Datasets.Any(x => string.Equals(x.Name, name, StringComparison.OrdinalIgnoreCase))) throw FlowRuntimeException.Conflict($"已经有一组叫「{name}」了");
            var id = $"K-{++_index.Seq:0000}";
            var series = new Series { T = t, Temp = temp, Q = q };
            var d = new KinDatasetDto(id, name, r.Mode, r.Mode == "isothermal" ? r.TemperatureC ?? Math.Round(mean, 2) : null, r.Mode == "scanning" ? rate : null,
                r.MassKg, null, null, r.Mode == "isothermal" ? "end" : "linear", null, null, r.Mode == "isothermal", Path.GetFileName(r.FileName), cols, t.Length, t[^1],
                Math.Round(mean, 3), Math.Round(spread, 3), by, _time.GetLocalNow(), new KinSummaryDto(0, 0, 0, null, 0, 0, t[^1]));
            d = d with { Summary = Summarize(d, series) };
            SaveSeries(id, series);
            _index.Datasets.Add(d);
            SaveIndex();
            _logger.LogInformation("动力学：导入「{Name}」（{Points} 点，{File}）by {By}", name, t.Length, r.FileName, by);
            return d;
        }
    }

    /// <summary>改名字、温度、质量、浓度、比热、基线、积分的段、拿不拿去拟合（数据本身不改）。</summary>
    public KinDatasetDto Save(KinDatasetDto x)
    {
        lock (_gate)
        {
            EnsureLoaded();
            var i = _index.Datasets.FindIndex(d => d.Id == x.Id);
            if (i < 0) throw FlowRuntimeException.NotFound($"没有这组数据（{x.Id}）");
            var old = _index.Datasets[i];
            var name = (x.Name ?? "").Trim();
            if (name.Length == 0 || name.Length > 60) throw FlowRuntimeException.BadRequest("名字 1–60 个字");
            if (_index.Datasets.Any(d => d.Id != x.Id && string.Equals(d.Name, name, StringComparison.OrdinalIgnoreCase))) throw FlowRuntimeException.Conflict($"已经有一组叫「{name}」了");
            if (x.Mode is not ("isothermal" or "scanning")) throw FlowRuntimeException.BadRequest("实验方式是等温或升温");
            if (x.Baseline is not ("end" or "linear" or "none")) throw FlowRuntimeException.BadRequest("基线是末段水平线、两端连直线或不扣");
            Positive(x.MassKg, "质量"); Positive(x.ConcentrationMolKg, "浓度"); Positive(x.CpKJkgK, "比热"); Positive(x.HeatingRateKMin, "升温速率");
            if (x.Mode == "scanning" && x.HeatingRateKMin is null) throw FlowRuntimeException.BadRequest("升温的要填升温速率");
            if (x.Mode == "isothermal" && x.TemperatureC is null) throw FlowRuntimeException.BadRequest("等温的要填温度");
            if (x.StartS is { } a && x.EndS is { } b && b - a < 60) throw FlowRuntimeException.BadRequest("积分的段至少 1 min");
            var d = old with
            {
                Name = name, Mode = x.Mode, TemperatureC = x.TemperatureC, HeatingRateKMin = x.HeatingRateKMin, MassKg = x.MassKg,
                ConcentrationMolKg = x.ConcentrationMolKg, CpKJkgK = x.CpKJkgK, Baseline = x.Baseline,
                StartS = x.StartS is { } s0 ? Math.Clamp(s0, 0, old.DurationS) : null, EndS = x.EndS is { } e0 ? Math.Clamp(e0, 0, old.DurationS) : null,
                UseForFit = x.UseForFit && x.Mode == "isothermal",
            };
            d = d with { Summary = Summarize(d, LoadSeries(d.Id)) };
            _index.Datasets[i] = d;
            if (UsedByFit(d.Id) && (d.Summary != old.Summary || d.TemperatureC != old.TemperatureC || d.ConcentrationMolKg != old.ConcentrationMolKg || d.Mode != old.Mode))
                _index.FitStale = true;
            SaveIndex();
            return d;
        }
    }

    public void Delete(string id)
    {
        lock (_gate)
        {
            EnsureLoaded();
            if (_index.Datasets.RemoveAll(d => d.Id == id) == 0) throw FlowRuntimeException.NotFound($"没有这组数据（{id}）");
            if (UsedByFit(id)) _index.FitStale = true;
            if (_index.SafetyInput is { } si && si.DecompositionIds.Contains(id))
                _index.SafetyInput = si with { DecompositionIds = si.DecompositionIds.Where(x => x != id).ToList() };
            SaveIndex();
            try { File.Delete(DataPath(id)); } catch (IOException) { }
        }
    }

    private bool UsedByFit(string id) => _index.Fit?.Datasets.Any(f => f.DatasetId == id) == true;

    private static void Positive(double? v, string what)
    {
        if (v is { } x && (!double.IsFinite(x) || x <= 0)) throw FlowRuntimeException.BadRequest($"{what}要是正数");
    }

    // ================= 段、基线、积分 =================

    /// <summary>段的下标和基线两端的值（W/kg）。头、尾各取 5 min（段太短就各取 5 % 的点）平均：end 两端都用尾巴的（水平线），linear 头连尾。</summary>
    private static (int A, int B, double B0, double B1) Segment(KinDatasetDto d, Series s)
    {
        var n = s.T.Length;
        var a = d.StartS is { } st ? Math.Max(0, Array.FindIndex(s.T, x => x >= st)) : 0;
        var b = d.EndS is { } en ? Array.FindLastIndex(s.T, x => x <= en) : n - 1;
        if (b <= a + 5) { a = 0; b = n - 1; }
        if (d.Baseline == "none") return (a, b, 0, 0);
        var span = s.T[b] - s.T[a];
        double Avg(int from, int to) => s.Q.Skip(from).Take(Math.Max(1, to - from + 1)).Average();
        int k;
        if (span >= 20 * 60)
        {
            var aEnd = Array.FindIndex(s.T, a, x => x > s.T[a] + 300);
            var bStart = Array.FindLastIndex(s.T, b, x => x < s.T[b] - 300);
            var tail = Avg(Math.Max(a, bStart + 1), b);
            return (a, b, d.Baseline == "end" ? tail : Avg(a, Math.Max(a, aEnd - 1)), tail);
        }
        k = Math.Max(1, (b - a) / 20);
        var tl = Avg(b - k, b);
        return (a, b, d.Baseline == "end" ? tl : Avg(a, a + k), tl);
    }

    /// <summary>段里扣了基线的 时间（从段头算）、热流、温度。</summary>
    private static (double[] T, double[] Q, double[] Temp) Corrected(KinDatasetDto d, Series s)
    {
        var (a, b, b0, b1) = Segment(d, s);
        var t0 = s.T[a];
        var span = Math.Max(1e-9, s.T[b] - t0);
        var len = b - a + 1;
        var t = new double[len]; var q = new double[len]; var temp = new double[len];
        for (var i = 0; i < len; i++)
        {
            var j = a + i;
            t[i] = s.T[j] - t0;
            q[i] = s.Q[j] - (b0 + (b1 - b0) * (s.T[j] - t0) / span);
            temp[i] = s.Temp[j];
        }
        return (t, q, temp);
    }

    private static KinSummaryDto Summarize(KinDatasetDto d, Series s)
    {
        var (a, b, _, _) = Segment(d, s);
        var (t, q, temp) = Corrected(d, s);
        double area = 0;
        for (var i = 1; i < t.Length; i++) area += (q[i] + q[i - 1]) / 2 * (t[i] - t[i - 1]);
        var im = 0;
        for (var i = 1; i < q.Length; i++) if (q[i] > q[im]) im = i;
        var tail = s.Q.Where((_, i) => i <= b && s.T[i] >= s.T[b] - 300 && i >= a).DefaultIfEmpty(s.Q[b]).Average();
        return new KinSummaryDto(area / 1000, q[im], t[im] + s.T[a], d.Mode == "scanning" ? temp[im] : null, tail, s.T[a], s.T[b]);
    }

    // ================= 拟合、安全参数（Python 服务） =================

    private sealed record PyIso(string Name, double TemperatureC, double[] TimeS, double[] HeatFlowWkg, double? ConcentrationMolKg);
    private sealed record PyFitRequest(IReadOnlyList<PyIso> Datasets, string Model);
    private sealed record PyScan(string Name, double HeatingRateKMin, double[] TemperatureC, double[] HeatFlowWkg, double[] TimeS);
    private sealed record PyKinetics(double N, double EaKJmol, double LnA);
    private sealed record PySafetyRequest(double TpC, double CpKJkgK, [property: JsonPropertyName("qKJkg")] double QKJkg, string Mode, double DoseMin, double? MttC, PyKinetics? Kinetics, IReadOnlyList<PyScan> Decomposition);
    private sealed record PyDatasetFit(string Name, double TemperatureC, double QKJkg, double QMeasKJkg, double? DHrKJmol, double K, double R2, List<KinCurvePointDto> Curve);
    private sealed record PyFit(string Model, KinCiDto N, KinCiDto EaKJmol, KinCiDto LnA, KinCiDto? DHrKJmol, double R2, double R2Alpha, double RmsWkg, int Points,
        List<PyDatasetFit> Datasets, List<KinFriedmanDto> Friedman, double? FriedmanEaKJmol, List<KinModelCheckDto> Others, List<string> Notes);
    private sealed record PySafety(double DTadK, double XMax, double TAtMaxMin, double MtsrC, List<KinPointDto> Accumulation, KinDecompositionDto? Decomposition,
        double? Td24C, double? TmrAtMtsrH, int? Stoessel, List<string> Why, KinScenarioDto? Alternative);

    public async Task<KinFitDto> FitAsync(KinFitRequest r, string by, CancellationToken ct)
    {
        if (r.Model is not ("zero" or "nth" or "first")) throw FlowRuntimeException.BadRequest("模型是零级、N 级或一级");
        List<(KinDatasetDto D, Series S)> sets;
        lock (_gate)
        {
            EnsureLoaded();
            var ids = r.DatasetIds.Distinct().ToList();
            sets = ids.Select(id => _index.Datasets.FirstOrDefault(d => d.Id == id) ?? throw FlowRuntimeException.NotFound($"没有这组数据（{id}）"))
                .Select(d => (d, LoadSeries(d.Id))).ToList();
        }
        if (sets.Any(x => x.D.Mode != "isothermal")) throw FlowRuntimeException.BadRequest("拟合只用等温的数据（升温的 DSC 在「安全参数」里算分解）");
        if (sets.Select(x => Math.Round(x.D.TemperatureC ?? 0, 1)).Distinct().Count() < 2) throw FlowRuntimeException.BadRequest("至少选 2 个不同温度的等温数据，才算得出活化能");
        var req = new PyFitRequest(sets.Select(x =>
        {
            var (t, q, _) = Corrected(x.D, x.S);
            return new PyIso(x.D.Name, x.D.TemperatureC!.Value, t, q, x.D.ConcentrationMolKg);
        }).ToList(), r.Model);
        var py = await PostAsync<PyFit>("/kinetics/fit", req, ct).ConfigureAwait(false);
        var fit = new KinFitDto(py.Model, py.N, py.EaKJmol, py.LnA, py.DHrKJmol, py.R2, py.R2Alpha, py.RmsWkg, py.Points,
            py.Datasets.Select((d, i) => new KinDatasetFitDto(sets[i].D.Id, d.Name, d.TemperatureC, d.QKJkg, d.QMeasKJkg, d.DHrKJmol, d.K, d.R2, d.Curve)).ToList(),
            py.Friedman, py.FriedmanEaKJmol, py.Others, py.Notes, _time.GetLocalNow(), by, py.Datasets.Average(d => d.QKJkg));
        lock (_gate)
        {
            EnsureLoaded();
            _index.Fit = fit;
            _index.FitStale = false;
            SaveIndex();
        }
        return fit;
    }

    public async Task<KinSafetyDto> SafetyAsync(KinSafetyInputDto i, string by, CancellationToken ct)
    {
        if (!double.IsFinite(i.TpC)) throw FlowRuntimeException.BadRequest("填工艺温度");
        if (!(i.CpKJkgK > 0 && i.CpKJkgK < 20)) throw FlowRuntimeException.BadRequest("比热 cp 要在 0–20 kJ/(kg·K) 之间");
        if (i.Mode is not ("batch" or "semibatch")) throw FlowRuntimeException.BadRequest("加料方式是一次加完或滴加");
        if (i.Mode == "semibatch" && !(i.DoseMin > 0 && i.DoseMin <= 7 * 24 * 60)) throw FlowRuntimeException.BadRequest("滴加时间要在 0–7 天之间");
        if (i.MttC is { } mtt && mtt <= i.TpC) throw FlowRuntimeException.BadRequest("最高技术温度 MTT 要比工艺温度高");
        KinFitDto? fit;
        bool stale;
        List<(KinDatasetDto D, Series S)> dec;
        lock (_gate)
        {
            EnsureLoaded();
            stale = i.UseFit && _index.FitStale;
            fit = i.UseFit ? _index.Fit ?? throw FlowRuntimeException.Conflict("还没拟合：先在「拟合」里拟合一次，或者不用拟合的动力学（按全部积累算）") : null;
            // 删掉了的分解数据不算（不报错）
            dec = i.DecompositionIds.Distinct().Select(id => _index.Datasets.FirstOrDefault(d => d.Id == id)).OfType<KinDatasetDto>()
                .Select(d => (d, LoadSeries(d.Id))).ToList();
        }
        if (dec.Any(x => x.D.Mode != "scanning")) throw FlowRuntimeException.BadRequest("分解数据要选升温的（DSC）");
        var q = i.QKJkg ?? fit?.MeanQKJkg ?? throw FlowRuntimeException.BadRequest("填反应放热（或者先拟合，用拟合出来的）");
        if (!(q > 0)) throw FlowRuntimeException.BadRequest("反应放热要是正数");
        lock (_gate)
        {
            _index.SafetyInput = i with { DecompositionIds = dec.Select(x => x.D.Id).ToList() };
            SaveIndex();
        }
        var req = new PySafetyRequest(i.TpC, i.CpKJkgK, q, i.Mode, i.DoseMin, i.MttC,
            fit is null ? null : new PyKinetics(fit.N.Value, fit.EaKJmol.Value, fit.LnA.Value),
            dec.Select(x =>
            {
                var (t, qq, temp) = Corrected(x.D, x.S);
                return new PyScan(x.D.Name, x.D.HeatingRateKMin ?? 0, temp, qq, t);
            }).ToList());
        var py = await PostAsync<PySafety>("/kinetics/safety", req, ct).ConfigureAwait(false);
        var why = py.Why.ToList();
        if (stale) why.Insert(0, "拟合以后用到的数据改过或删过，这里用的还是原来的拟合：重新拟合一次再算");
        var s = new KinSafetyDto(i, q, py.DTadK, py.XMax, py.TAtMaxMin, py.MtsrC, py.Accumulation, py.Decomposition, py.Td24C, py.TmrAtMtsrH, py.Stoessel, why,
            py.Alternative, _time.GetLocalNow(), by, fit?.At);
        lock (_gate)
        {
            EnsureLoaded();
            _index.Safety = s;
            SaveIndex();
        }
        return s;
    }

    private async Task<T> PostAsync<T>(string path, object body, CancellationToken ct)
    {
        var o = _doe.CurrentValue;
        if (!string.Equals(o.Engine, "ax", StringComparison.OrdinalIgnoreCase))
            throw FlowRuntimeException.Conflict("动力学要用 Python 服务（services/doe，和 DOE 的 Ax 是同一个），现在 Doe:Engine 设成了内置的，Runtime 没带起 Python 服务");
        var url = o.AxUrl.TrimEnd('/') + path;
        await _one.WaitAsync(ct).ConfigureAwait(false);
        try
        {
            HttpResponseMessage resp;
            try
            {
                using var cts = CancellationTokenSource.CreateLinkedTokenSource(ct);
                cts.CancelAfter(TimeSpan.FromSeconds(120));
                resp = await _http.PostAsJsonAsync(url, body, JsonApi, cts.Token).ConfigureAwait(false);
            }
            catch (OperationCanceledException) when (!ct.IsCancellationRequested) { throw FlowRuntimeException.Conflict("Python 服务 2 分钟没算完"); }
            catch (HttpRequestException ex) { throw FlowRuntimeException.Conflict($"连不上 Python 服务（{o.AxUrl}）：{ex.Message}。DOE 和动力学都靠它，看看 services/doe 装好没有"); }
            using (resp)
            {
                var text = await resp.Content.ReadAsStringAsync(ct).ConfigureAwait(false);
                if ((int)resp.StatusCode == 404) throw FlowRuntimeException.Conflict("Python 服务太旧，没有动力学：更新代码后重启 Runtime（它会带起新的）");
                if ((int)resp.StatusCode == 422)
                {
                    string? detail = null;
                    try { var doc = JsonDocument.Parse(text); if (doc.RootElement.TryGetProperty("detail", out var dd) && dd.ValueKind == JsonValueKind.String) detail = dd.GetString(); } catch (JsonException) { }
                    throw FlowRuntimeException.BadRequest(detail ?? "算不了：数据或条件不对");
                }
                if (!resp.IsSuccessStatusCode) throw FlowRuntimeException.Conflict($"Python 服务出错（{(int)resp.StatusCode}）");
                try { return JsonSerializer.Deserialize<T>(text, JsonApi) ?? throw new JsonException("空的"); }
                catch (JsonException ex) { throw FlowRuntimeException.Conflict($"Python 服务回的看不懂：{ex.Message}"); }
            }
        }
        finally { _one.Release(); }
    }

    // ================= 存 =================

    private static byte[] Bytes(string b64)
    {
        try { return Convert.FromBase64String(b64 ?? ""); }
        catch (FormatException) { throw FlowRuntimeException.BadRequest("文件内容不对（不是 base64）"); }
    }

    private string Folder() { var f = _options.CurrentValue.Folder; return Path.IsPathRooted(f) ? f : Path.Combine(AppContext.BaseDirectory, f); }
    private string IndexPath() => Path.Combine(Folder(), "index.json");
    private string DataPath(string id) => Path.Combine(Folder(), "data", id + ".json");

    private void EnsureLoaded()
    {
        if (_loaded) return;
        var path = IndexPath();
        if (File.Exists(path))
        {
            try { _index = JsonSerializer.Deserialize<Index>(File.ReadAllText(path, Encoding.UTF8), JsonFile) ?? new Index(); }
            catch (Exception ex)
            {
                _logger.LogError(ex, "动力学记录 {Path} 读不出来", path);
                throw new FlowRuntimeException(500, "动力学记录读不出来（State/kinetics/index.json）：看一下这个文件");
            }
        }
        _loaded = true;
    }

    private void SaveIndex() => Atomic(IndexPath(), JsonSerializer.Serialize(_index, JsonFile));

    private void SaveSeries(string id, Series s) => Atomic(DataPath(id), JsonSerializer.Serialize(s, JsonData));

    private Series LoadSeries(string id)
    {
        var p = DataPath(id);
        if (!File.Exists(p)) throw new FlowRuntimeException(500, $"这组的数据文件不见了（{Path.GetFileName(p)}）");
        return JsonSerializer.Deserialize<Series>(File.ReadAllText(p), JsonData) ?? throw new FlowRuntimeException(500, "数据文件读不出来");
    }

    private static void Atomic(string path, string text)
    {
        Directory.CreateDirectory(Path.GetDirectoryName(path)!);
        var tmp = path + ".tmp";
        File.WriteAllText(tmp, text, Encoding.UTF8);
        File.Move(tmp, path, overwrite: true);
    }
}
