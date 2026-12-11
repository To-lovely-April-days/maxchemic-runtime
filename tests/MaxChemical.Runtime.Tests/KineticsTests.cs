using System.Globalization;
using System.Net;
using System.Text;
using System.Text.Json;
using MaxChemical.Contracts;
using MaxChemical.Runtime.Core.Doe;
using MaxChemical.Runtime.Core.Flows;
using MaxChemical.Runtime.Core.Kinetics;
using MaxChemical.Runtime.Tests.Support;
using Microsoft.Extensions.Logging.Abstractions;

namespace MaxChemical.Runtime.Tests;

/// <summary>反应动力学和热安全（docs/architecture/动力学和热安全.md）：导入通用表格、段和基线、积分，以及发给 Python 服务的内容。</summary>
public class KineticsTests
{
    private sealed class FakePy : HttpMessageHandler
    {
        public string? Path;
        public JsonDocument? Body;
        public Func<string, (HttpStatusCode, string)> Reply = _ => (HttpStatusCode.OK, "{}");
        protected override async Task<HttpResponseMessage> SendAsync(HttpRequestMessage request, CancellationToken ct)
        {
            Path = request.RequestUri!.AbsolutePath;
            Body = JsonDocument.Parse(await request.Content!.ReadAsStringAsync(ct));
            var (code, text) = Reply(Path);
            return new HttpResponseMessage(code) { Content = new StringContent(text, Encoding.UTF8, "application/json") };
        }
    }

    private static (KineticsService S, FakePy Py, string Dir) New(string engine = "ax")
    {
        var dir = Path.Combine(Path.GetTempPath(), "kin-" + Guid.NewGuid().ToString("N"));
        var py = new FakePy();
        var s = new KineticsService(TimeProvider.System, new TestOptions<KineticsOptions>(new KineticsOptions { Folder = dir }),
            new TestOptions<DoeOptions>(new DoeOptions { Engine = engine, AxUrl = "http://py.test" }), NullLogger<KineticsService>.Instance, new HttpClient(py));
        return (s, py, dir);
    }

    /// <summary>一级反应的等温热流：Q = 201.6 kJ/kg，k(T) = 1.2e7·exp(−68400/RT)，再加一个 2 W/kg 的平基线。每 5 s 一个点。</summary>
    private static string Csv(double tempC, double minutes = 240, double offset = 2.0, string header = "time_s,Tr_C,Tj_C,q_Wkg")
    {
        var k = 1.2e7 * Math.Exp(-68400 / (8.314462618 * (tempC + 273.15)));
        var sb = new StringBuilder(header + "\n");
        for (var t = 0.0; t <= minutes * 60; t += 5)
            sb.Append(string.Create(CultureInfo.InvariantCulture, $"{t},{tempC + 0.01 * Math.Sin(t / 60)},{tempC - 1},{201600 * k * Math.Exp(-k * t) + offset}\n"));
        return sb.ToString();
    }

    private static string B64(string s) => Convert.ToBase64String(Encoding.UTF8.GetBytes(s));

    private static KinImportRequest Req(string csv, string name, double? temp = null, string heatUnit = "W/kg") =>
        new("RC.csv", B64(csv), new KinColumnPick(0, "s"), new KinColumnPick(1, "℃"), new KinColumnPick(3, heatUnit), "isothermal", temp, null, name, null);

    [Fact]
    public void Preview_guesses_columns_units_and_mode()
    {
        var (s, _, _) = New();
        var p = s.Preview(new KinFileRequest("RC.csv", B64(Csv(80))));
        Assert.Equal(new[] { "time", "temp", "none", "heat" }, p.Columns.Select(c => c.Guess));
        Assert.Equal(new[] { "s", "℃", "", "W/kg" }, p.Columns.Select(c => c.Unit));
        Assert.Equal("isothermal", p.ModeGuess);
        Assert.Equal(80, p.TempMeanC!.Value, 1);
        Assert.Equal(2881, p.RowCount);

        // DSC：括号里的单位、升温
        var sb = new StringBuilder("Time (min)\tTemperature (°C)\tHeat flow (mW/mg)\n");
        for (var i = 0; i <= 300; i++) sb.Append(string.Create(CultureInfo.InvariantCulture, $"{i * 0.1}\t{30 + i * 0.5}\t{0.01 * i}\n"));
        p = s.Preview(new KinFileRequest("dsc.txt", B64(sb.ToString())));
        Assert.Equal(new[] { ("time", "min"), ("temp", "℃"), ("heat", "mW/mg") }, p.Columns.Select(c => (c.Guess, c.Unit)));
        Assert.Equal("scanning", p.ModeGuess);
        Assert.Equal(5.0, p.HeatingRateKMin!.Value, 2);

        Assert.Contains("表头", Assert.Throws<FlowRuntimeException>(() => s.Preview(new KinFileRequest("x.csv", B64("1,2,3\n4,5,6\n")))).Message);
    }

    [Fact]
    public void Import_integrates_with_a_linear_baseline_and_converts_units()
    {
        var (s, _, _) = New();
        var d = s.Import(Req(Csv(80), "80 ℃ 恒温"), "李娜");
        Assert.Equal(("K-0001", "isothermal", 2881, true), (d.Id, d.Mode, d.Points, d.UseForFit));
        Assert.Equal(80, d.TemperatureC!.Value, 1);
        // 80 ℃ 4 h 基本做完：扣掉 2 W/kg 的基线后积分 ≈ 201.6 kJ/kg
        Assert.Equal(201.6, d.Summary.QKJkg, 0);
        Assert.Contains("已经有一组", Assert.Throws<FlowRuntimeException>(() => s.Import(Req(Csv(80), "80 ℃ 恒温"), "李娜")).Message);

        // 不扣基线：多出 2 W/kg × 4 h ≈ 28.8 kJ/kg
        var none = s.Save(d with { Baseline = "none" });
        Assert.Equal(201.6 + 28.8, none.Summary.QKJkg, 0);
        // 只积分前 30 min
        var seg = s.Save(d with { EndS = 1800 });
        Assert.True(seg.Summary.QKJkg < 150);
        Assert.Contains("至少 1 min", Assert.Throws<FlowRuntimeException>(() => s.Save(d with { StartS = 100, EndS = 120 })).Message);

        // W/g：数小 1000 倍；mW 要质量
        var csv = Csv(70).Replace("q_Wkg", "q_Wg");
        var lines = csv.Split('\n').Select((l, i) => i == 0 || l.Length == 0 ? l : string.Join(",", l.Split(',').Select((c, j) => j == 3 ? (double.Parse(c, CultureInfo.InvariantCulture) / 1000).ToString("R", CultureInfo.InvariantCulture) : c)));
        var g = s.Import(Req(string.Join("\n", lines), "70 ℃ W/g", heatUnit: "W/g"), "李娜");
        Assert.True(g.Summary.QKJkg > 150);
        Assert.Contains("样品质量", Assert.Throws<FlowRuntimeException>(() => s.Import(Req(Csv(60), "60", heatUnit: "mW"), "李娜")).Message);

        // 画图的点最多 2000 个（先改回全段）
        s.Save(d);
        var series = s.SeriesOf(d.Id);
        Assert.True(series.TimeS.Count <= 2000 && series.TimeS[^1] == 240 * 60);
        Assert.Equal(2.0, series.BaselineEndWkg, 1);

        // 重新读文件还在
        s.Delete(g.Id);
        Assert.Single(s.Get().Datasets);
    }

    [Fact]
    public async Task Fit_sends_baseline_corrected_data_and_needs_two_temperatures()
    {
        var (s, py, _) = New();
        var a = s.Import(Req(Csv(70), "70"), "李娜");
        var b = s.Import(Req(Csv(80), "80"), "李娜");
        s.Save(a with { ConcentrationMolKg = 1.8 });
        Assert.Contains("2 个不同温度", (await Assert.ThrowsAsync<FlowRuntimeException>(() => s.FitAsync(new KinFitRequest(new[] { a.Id }, "nth"), "王工", default))).Message);

        py.Reply = _ => (HttpStatusCode.OK, """
            {"model":"nth","n":{"value":1.0,"low":0.9,"high":1.1},"eaKJmol":{"value":68.4,"low":66,"high":70},"lnA":{"value":16.3,"low":15,"high":17},
             "dHrKJmol":null,"r2":0.99,"r2Alpha":0.999,"rmsWkg":1.2,"points":5762,
             "datasets":[{"name":"70","temperatureC":70,"qKJkg":201.0,"qMeasKJkg":200.5,"dHrKJmol":-111.7,"k":0.00046,"r2":0.99,"curve":[{"t":0,"alphaExp":0,"alphaFit":0,"qExp":90,"qFit":91}]},
                         {"name":"80","temperatureC":80,"qKJkg":202.0,"qMeasKJkg":201.6,"dHrKJmol":null,"k":0.0009,"r2":0.99,"curve":[]}],
             "friedman":[{"alpha":0.5,"eaKJmol":68.9}],"friedmanEaKJmol":68.9,"others":[{"model":"zero","r2":0.7}],"notes":["零级明显比这个模型差"]}
            """);
        var f = await s.FitAsync(new KinFitRequest(new[] { a.Id, b.Id }, "nth"), "王工", default);
        // 报告：用到的数据 + 拟合，校验码跟着内容变
        var rep = s.Report(new KinReportRequest(null, "给客户的"), "王工", "现场工作站");
        Assert.Equal(("反应动力学和热安全报告", 2, "王工"), (rep.Title, rep.Datasets.Count, rep.GeneratedBy));
        Assert.Matches(@"^[0-9A-F]{4}-[0-9A-F]{4}-[0-9A-F]{4}$", rep.Fingerprint);
        Assert.NotEqual(rep.Fingerprint, s.Report(new KinReportRequest("另一个标题", null), "王工", "现场工作站").Fingerprint);
        Assert.False(s.Get().FitStale);
        // 拟合用到的数据改了段：拟合还在，但标成要重新拟合
        s.Save(s.Dataset(b.Id)! with { EndS = 3600 });
        Assert.True(s.Get().FitStale);
        Assert.Equal("/kinetics/fit", py.Path);
        var sent = py.Body!.RootElement.GetProperty("datasets");
        Assert.Equal(2, sent.GetArrayLength());
        Assert.Equal(1.8, sent[0].GetProperty("concentrationMolKg").GetDouble());
        // 发过去的热流已经扣了基线：最后一个点接近 0（不是 2 W/kg）
        var q = sent[0].GetProperty("heatFlowWkg");
        Assert.True(Math.Abs(q[q.GetArrayLength() - 1].GetDouble()) < 0.5);
        Assert.Equal((68.4, a.Id, 201.5), (f.EaKJmol.Value, f.Datasets[0].DatasetId, f.MeanQKJkg));
        Assert.Equal("王工", s.Get().Fit!.By);

        // Python 说算不了：原话给人看
        py.Reply = _ => (HttpStatusCode.UnprocessableEntity, """{"detail":"「70」积分放热不是正的"}""");
        Assert.Contains("积分放热不是正的", (await Assert.ThrowsAsync<FlowRuntimeException>(() => s.FitAsync(new KinFitRequest(new[] { a.Id, b.Id }, "nth"), "王工", default))).Message);
        py.Reply = _ => (HttpStatusCode.NotFound, "{}");
        Assert.Contains("太旧", (await Assert.ThrowsAsync<FlowRuntimeException>(() => s.FitAsync(new KinFitRequest(new[] { a.Id, b.Id }, "nth"), "王工", default))).Message);
    }

    [Fact]
    public async Task Safety_uses_the_fit_and_decomposition_scans()
    {
        var (s, py, _) = New();
        Assert.Contains("还没有结果", Assert.Throws<FlowRuntimeException>(() => s.Report(new KinReportRequest(null, null), "王工", "站")).Message);
        var input = new KinSafetyInputDto(70, 1.9, "semibatch", 120, 118, true, Array.Empty<string>(), null);
        Assert.Contains("还没拟合", (await Assert.ThrowsAsync<FlowRuntimeException>(() => s.SafetyAsync(input, "王工", default))).Message);
        Assert.Contains("MTT", (await Assert.ThrowsAsync<FlowRuntimeException>(() => s.SafetyAsync(input with { MttC = 60 }, "王工", default))).Message);

        // 不用拟合、自己填放热；选一组升温的 DSC
        var sb = new StringBuilder("time_min,T_C,q_Wg\n");
        for (var i = 0; i <= 600; i++) sb.Append(string.Create(CultureInfo.InvariantCulture, $"{i * 0.1},{30 + i * 0.5},{Math.Exp(-Math.Pow((i - 300) / 30.0, 2))}\n"));
        var dsc = s.Import(new KinImportRequest("dsc.csv", B64(sb.ToString()), new KinColumnPick(0, "min"), new KinColumnPick(1, "℃"), new KinColumnPick(2, "W/g"), "scanning", null, null, "5 K/min", null), "王工");
        Assert.Equal(5.0, dsc.HeatingRateKMin!.Value, 1);
        Assert.Equal(180, dsc.Summary.PeakTempC!.Value, 0);
        py.Reply = _ => (HttpStatusCode.OK, """
            {"dTadK":106.1,"xMax":0.29,"tAtMaxMin":120,"mtsrC":100.8,"accumulation":[{"x":0,"y":0},{"x":120,"y":0.29}],"decomposition":null,
             "td24C":null,"tmrAtMtsrH":null,"stoessel":null,"why":["算分解动力学要 2 个以上升温速率的 DSC"],"alternative":null}
            """);
        var r = await s.SafetyAsync(input with { UseFit = false, QKJkg = 201.6, DecompositionIds = new[] { dsc.Id } }, "王工", default);
        Assert.Equal("/kinetics/safety", py.Path);
        var body = py.Body!.RootElement;
        Assert.Equal(201.6, body.GetProperty("qKJkg").GetDouble());
        Assert.False(body.TryGetProperty("kinetics", out _));
        Assert.Equal(1, body.GetProperty("decomposition").GetArrayLength());
        Assert.Equal((100.8, 201.6), (r.MtsrC, r.QKJkg));
        Assert.Equal(118, s.Get().SafetyInput!.MttC);
        // 选过的分解数据删了：不挡着算，也从记着的条件里去掉
        s.Delete(dsc.Id);
        Assert.Empty(s.Get().SafetyInput!.DecompositionIds);
        await s.SafetyAsync(input with { UseFit = false, QKJkg = 201.6, DecompositionIds = new[] { dsc.Id } }, "王工", default);
        Assert.Equal(0, py.Body!.RootElement.GetProperty("decomposition").GetArrayLength());

        // 放热朝下的仪器：导入时取反
        var neg = sb.ToString().Split('\n').Select((l, k) => k == 0 || l.Length == 0 ? l : string.Join(",", l.Split(',').Select((c, j) => j == 2 ? (-double.Parse(c, CultureInfo.InvariantCulture)).ToString("R", CultureInfo.InvariantCulture) : c)));
        var flipped = s.Import(new KinImportRequest("dsc2.csv", B64(string.Join("\n", neg)), new KinColumnPick(0, "min"), new KinColumnPick(1, "℃"), new KinColumnPick(2, "W/g"), "scanning", null, null, "朝下", null, ExoDown: true), "王工");
        Assert.Equal(dsc.Summary.QKJkg, flipped.Summary.QKJkg, 1);

        // 内置引擎：没有 Python 服务
        var (s2, _, _) = New("builtin");
        Assert.Contains("Python 服务", (await Assert.ThrowsAsync<FlowRuntimeException>(() => s2.SafetyAsync(input with { UseFit = false, QKJkg = 200 }, "王工", default))).Message);
    }
}
