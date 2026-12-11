using DevicePlugins.Devices;
using MaxChemical.Contracts;
using MaxChemical.Runtime.Core.Alarms;
using MaxChemical.Runtime.Core.Audit;
using MaxChemical.Runtime.Core.Devices;
using MaxChemical.Runtime.Core.Doe;
using MaxChemical.Runtime.Core.Flows;
using MaxChemical.Runtime.Core.History;
using MaxChemical.Runtime.Core.Projects;
using MaxChemical.Runtime.Core.Queue;
using MaxChemical.Runtime.Tests.Support;
using Microsoft.Extensions.Logging.Abstractions;
using static MaxChemical.Runtime.Tests.Support.Mcp;

namespace MaxChemical.Runtime.Tests;

/// <summary>DOE：铺点、高斯过程建议、一次一次地跑、填结果、跑着改要写原因、做满停下。</summary>
public class DoeTests
{
    private static DoeVariableDto Speed(double lo = 10, double hi = 50) =>
        new("a.speed", "转速", "第 1 步「开泵」", "rpm", "range", lo, hi, Array.Empty<double>(), 30, 1, 0, 100);

    private static DoeVariableDto Temp() =>
        new("b.temp", "温度", "第 2 步", "℃", "range", 100, 200, Array.Empty<double>(), 150, 0);

    private static DoeDto Draft(params DoeVariableDto[] vars) => new("", "找最好的转速", "p", "", "Draft", "", DateTimeOffset.Now, null, null,
        vars, Array.Empty<DoeConstraintDto>(), new DoeObjectiveDto("收率", "%", "max", "manual"), new[] { new DoeMetricDto("纯度", "%") },
        InitialCount: 3, MaxTrials: 6, StopAfterNoImprove: 0, StopBelowGain: null, StopAt: null, Array.Empty<DoeTrialDto>(), Array.Empty<DoeChangeDto>(),
        PauseAfterCurrent: false, ParentId: null, Held: null);

    [Fact]
    public void Latin_hypercube_spreads_points_and_respects_limits()
    {
        var vars = new[] { Speed(), Temp() };
        var cs = new[] { new DoeConstraintDto("b.temp", 180, "a.speed", 20) };
        var pts = DoeModel.LatinHypercube(vars, cs, 10, 42);
        Assert.Equal(10, pts.Count);
        // 每一段正好一个点（没被限制重抽的那些）
        Assert.True(pts.Select(p => (int)((p["a.speed"] - 10) / 4)).Distinct().Count() >= 8);
        Assert.All(pts, p => Assert.True(DoeModel.Allowed(cs, p)));
        Assert.All(pts, p => Assert.InRange(p["b.temp"], 100, 200));
    }

    [Fact]
    public void Gaussian_process_fits_and_suggests_near_the_peak()
    {
        // y = 80 - (x-30)²/10，峰在 30
        var d = Draft(Speed()) with
        {
            Trials = new[] { 12.0, 20, 26, 41, 48 }.Select((x, i) => new DoeTrialDto(i + 1, "init", new Dictionary<string, double> { ["a.speed"] = x }, "Done", null, null, null,
                80 - (x - 30) * (x - 30) / 10, new Dictionary<string, double?>(), null, true, null, null, null, null)).ToList(),
        };
        var pred = DoeModel.Predict(d, new Dictionary<string, double> { ["a.speed"] = 26 })!.Value;
        Assert.InRange(pred.Mean, 76, 80);
        var s = DoeModel.Suggest(d, 1)!.Value;
        Assert.Equal("model", s.Suggestion.Source);
        Assert.InRange(s.Suggestion.Params["a.speed"], 24, 38);
        Assert.NotNull(s.Suggestion.PredStd);
        Assert.Equal(26, DoeModel.Best(d)!.Params["a.speed"]);

        var surf = DoeModel.Surface(d with { Variables = new[] { Speed(), Temp() } }, "a.speed", "b.temp");
        Assert.NotNull(surf);
        Assert.Equal(24, surf!.Xs.Count);

        // 越小越好：最好的反过来
        Assert.Contains(DoeModel.Best(d with { Objective = d.Objective with { Direction = "min" } })!.Params["a.speed"], new[] { 12.0, 48.0 });   // 两头一样低
    }

    [Fact]
    public void Choices_run_out_and_rounding_stays_in_range()
    {
        var a = new DoeVariableDto("a.x", "A", null, null, "choice", null, null, new[] { 1.0, 2.0 }, 1, 0);
        var b = new DoeVariableDto("b.y", "B", null, null, "choice", null, null, new[] { 5.0, 6.0 }, 5, 0);
        var trials = new[] { (1.0, 5.0), (1, 6), (2, 5), (2, 6) }.Select((p, i) => new DoeTrialDto(i + 1, "init", new Dictionary<string, double> { ["a.x"] = p.Item1, ["b.y"] = p.Item2 },
            "Done", null, null, null, i * 1.0, new Dictionary<string, double?>(), null, true, null, null, null, null)).ToList();
        Assert.Null(DoeModel.Suggest(Draft(a, b) with { Trials = trials }, 1));      // 四种组合都试过了：挑不出新的

        var c = new DoeVariableDto("c.z", "C", null, null, "range", 0.5, 1.5, Array.Empty<double>(), 1, 0);
        Assert.Equal(1.5, DoeModel.FromUnit(c, 1));                                    // 取整到 2 要拉回范围里
    }

    private sealed class NoDevices : IDeviceRegistry
    {
        public IReadOnlyList<DeviceDto> GetAll() => Array.Empty<DeviceDto>();
        public DeviceDto? Get(string id) => null;
        public bool TryGet(string deviceId, out IDevice device) { device = null!; return false; }
        public Task<IReadOnlyList<string>> LoadAsync(IReadOnlyList<DeviceInstanceConfig> configs, CancellationToken ct) => Task.FromResult<IReadOnlyList<string>>(Array.Empty<string>());
        public Task UnloadAsync(CancellationToken ct) => Task.CompletedTask;
        public IDisposable AcquireRunLease(string owner) => new MemoryStream();
        public event EventHandler? Changed { add { } remove { } }
        public event EventHandler<DeviceStatusChangedDto>? StatusChanged { add { } remove { } }
    }

    private sealed class DownEngine : IDoeEngine
    {
        public string Name => "Ax（测试：连不上）";
        public Task<(DoeSuggestionDto Suggestion, double? Gain)?> SuggestAsync(DoeDto d, int seed, CancellationToken ct) => throw new DoeEngineException("连不上 127.0.0.1:5090");
        public Task<DoeEngineStatusDto> StatusAsync(CancellationToken ct) => Task.FromResult(new DoeEngineStatusDto("ax", Name, null, false, "连不上"));
    }

    /// <summary>建议服务（Ax）连不上：铺点照跑，到要问模型时停下来问人，写为什么（不偷偷换成别的算法）。</summary>
    [Fact]
    public async Task Doe_pauses_when_the_suggestion_service_is_down()
    {
        await using var h = new Harness();
        var seen = new List<string>();
        h.Devices.Add("pump1").Command("Start", c => { seen.Add(Convert.ToDouble(c.Variables.First(v => v.Name == "speed").Value, System.Globalization.CultureInfo.InvariantCulture).ToString("F1", System.Globalization.CultureInfo.InvariantCulture)); return Task.FromResult(FakeDevice.Output()); }, "speed");
        var alarms = new AlarmService(h.Tags, new NoDevices(), h.Runtime, h.Time,
            new TestOptions<AlarmOptions>(new AlarmOptions { File = Path.Combine(h.Dir, "alarms.json"), RulesFile = Path.Combine(h.Dir, "rules.json") }), NullLogger<AlarmService>.Instance);
        var audit = new AuditLog(h.Time, new TestOptions<AuditOptions>(new AuditOptions { Folder = Path.Combine(h.Dir, "audit") }), NullLogger<AuditLog>.Instance);
        var projects = new ProjectStore(new TestOptions<ProjectOptions>(new ProjectOptions { Folder = Path.Combine(h.Dir, "projects") }), NullLogger<ProjectStore>.Instance);
        var reviews = new FlowReviewStore(projects, h.Time, NullLogger<FlowReviewStore>.Instance);
        var deployer = new ProjectDeployer(projects, reviews, h.Runtime, new TestOptions<DeviceHostOptions>(new DeviceHostOptions { Simulation = true })) { LoadDevices = false };
        var hopts = new HistoryOptions { LocalFile = Path.Combine(h.Dir, "history.db"), SpoolFolder = Path.Combine(h.Dir, "spool") };
        var writer = new HistoryWriter(Microsoft.Extensions.Options.Options.Create(hopts), alarms, h.Time, NullLogger<HistoryWriter>.Instance);
        var recorder = new HistoryRecorder(h.Runtime, h.Tags, alarms, writer, h.Time, Microsoft.Extensions.Options.Options.Create(hopts), NullLogger<HistoryRecorder>.Instance);
        var queue = new RunQueueService(h.Runtime, deployer, projects, writer, recorder, alarms, audit, h.Time,
            new TestOptions<RunQueueOptions>(new RunQueueOptions { File = Path.Combine(h.Dir, "queue.json") }), NullLogger<RunQueueService>.Instance);
        var opts = new TestOptions<DoeOptions>(new DoeOptions { Folder = Path.Combine(h.Dir, "doe") });
        DoeService New() => new(h.Runtime, deployer, projects, reviews, null, writer, recorder, queue, alarms, audit, h.Time, opts, NullLogger<DoeService>.Instance, new DownEngine())
        {
            CommandLookup = (_, name) => name == "Start"
                ? new DeviceCommandDto("Start", "", new[] { new CommandParameterDto("speed", "转速", "number", "30", 0, 100, 1, "rpm", Array.Empty<string>()) }, Array.Empty<CommandParameterDto>())
                : null,
        };
        var doe = New();
        projects.Save("p", Project(new[] { "pump1" }, Dev("a", "pump1", "Start", new() { ["speed"] = "30" })));
        var d = doe.Start(doe.SaveDraft(Draft(Speed()), "李娜").Id, "李娜");
        var deadline = DateTime.UtcNow.AddSeconds(5);
        while (doe.Get(d.Id).Status == "Running")
        {
            await doe.TickAsync(CancellationToken.None);
            if (DateTime.UtcNow > deadline) throw new TimeoutException("等不到停下：" + string.Join(",", doe.Get(d.Id).Trials.Select(t => t.Status)));
            await Task.Delay(10);
        }
        d = doe.Get(d.Id);
        Assert.Equal("Paused", d.Status);
        Assert.Contains("下一组建议没要到", d.Held);
        Assert.Contains("连不上", d.Held);
        Assert.Equal(3, d.Trials.Count(t => t.Status == "AwaitResult"));                                  // 铺点照跑
        Assert.Equal(503, (await Assert.ThrowsAsync<FlowRuntimeException>(() => doe.NextAsync(d.Id, CancellationToken.None))).Status);
        Assert.False((await doe.EngineStatusAsync(CancellationToken.None)).Ok);
    }

    private sealed class FakeHttp : HttpMessageHandler
    {
        public Func<HttpRequestMessage, string?, HttpResponseMessage> Reply { get; set; } = (_, _) => new HttpResponseMessage(System.Net.HttpStatusCode.OK);
        public string? Body;
        protected override async Task<HttpResponseMessage> SendAsync(HttpRequestMessage request, CancellationToken ct)
        {
            Body = request.Content == null ? null : await request.Content.ReadAsStringAsync(ct);
            return Reply(request, Body);
        }
    }

    /// <summary>Ax 引擎：发过去的是什么（做完的带结果，在跑 / 等结果 / 排着的当还没结果，其余当没做成）、回来的怎么换成建议。</summary>
    [Fact]
    public async Task Ax_engine_maps_trials_and_reads_suggestions()
    {
        var fake = new FakeHttp();
        var ax = new AxDoeEngine(new HttpClient(fake), "http://127.0.0.1:5090/");
        DoeTrialDto T(int no, string status, double? result, bool counted = true) =>
            new(no, "init", new Dictionary<string, double> { ["a.speed"] = 10 + no }, status, null, null, null, result, new Dictionary<string, double?>(), null, counted, null, null, null, null);
        var d = Draft(Speed()) with
        {
            Trials = new[] { T(1, "Done", 70), T(2, "Done", 60, counted: false), T(3, "AwaitResult", null), T(4, "Failed", null), T(5, "Skipped", null) },
            Objective = new DoeObjectiveDto("收率", "%", "min", "manual"),
        };
        fake.Reply = (_, _) => new HttpResponseMessage(System.Net.HttpStatusCode.OK)
        {
            Content = new StringContent("""{"suggestions":[{"params":{"a.speed":33.5},"source":"model","mean":71.2,"std":2.1,"gain":1.5}],"engine":"Ax 1.3.1 · BoTorch 0.18.1"}""", System.Text.Encoding.UTF8, "application/json"),
        };
        var s = await ax.SuggestAsync(d, 7, CancellationToken.None);
        Assert.NotNull(s);
        Assert.Equal((6, "model", 33.5, 71.2, 2.1, 1.5), (s!.Value.Suggestion.No, s.Value.Suggestion.Source, s.Value.Suggestion.Params["a.speed"], s.Value.Suggestion.PredMean, s.Value.Suggestion.PredStd, s.Value.Gain));
        Assert.Equal("Ax 1.3.1 · BoTorch 0.18.1", ax.Name);
        using var body = System.Text.Json.JsonDocument.Parse(fake.Body!);
        Assert.Equal("min", body.RootElement.GetProperty("direction").GetString());
        Assert.Equal(new[] { "done", "failed", "pending", "failed", "failed" }, body.RootElement.GetProperty("trials").EnumerateArray().Select(t => t.GetProperty("status").GetString()));
        Assert.Equal(70, body.RootElement.GetProperty("trials")[0].GetProperty("result").GetDouble());

        fake.Reply = (_, _) => new HttpResponseMessage(System.Net.HttpStatusCode.Conflict);
        Assert.Null(await ax.SuggestAsync(d, 7, CancellationToken.None));                              // 挑不出了
        fake.Reply = (_, _) => new HttpResponseMessage(System.Net.HttpStatusCode.OK) { Content = new StringContent("<html>别的程序</html>") };
        await Assert.ThrowsAsync<DoeEngineException>(() => ax.SuggestAsync(d, 7, CancellationToken.None));   // 看不懂的：当成出错
        fake.Reply = (_, _) => new HttpResponseMessage((System.Net.HttpStatusCode)422) { Content = new StringContent("""{"detail":"Ax 挑不出下一组：限制矛盾"}""") };
        Assert.Contains("限制矛盾", (await Assert.ThrowsAsync<DoeEngineException>(() => ax.SuggestAsync(d, 7, CancellationToken.None))).Message);
        fake.Reply = (_, _) => throw new HttpRequestException("拒绝连接");
        await Assert.ThrowsAsync<DoeEngineException>(() => ax.SuggestAsync(d, 7, CancellationToken.None));
        Assert.False((await ax.StatusAsync(CancellationToken.None)).Ok);
    }

    [Fact]
    public async Task Queue_runs_the_next_trials_of_a_doe()
    {
        await using var h = new Harness();
        var seen = new List<string>();
        h.Devices.Add("pump1").Command("Start", c => { seen.Add(Convert.ToDouble(c.Variables.First(v => v.Name == "speed").Value, System.Globalization.CultureInfo.InvariantCulture).ToString("F1", System.Globalization.CultureInfo.InvariantCulture)); return Task.FromResult(FakeDevice.Output()); }, "speed");
        var alarms = new AlarmService(h.Tags, new NoDevices(), h.Runtime, h.Time,
            new TestOptions<AlarmOptions>(new AlarmOptions { File = Path.Combine(h.Dir, "alarms.json"), RulesFile = Path.Combine(h.Dir, "rules.json") }), NullLogger<AlarmService>.Instance);
        var audit = new AuditLog(h.Time, new TestOptions<AuditOptions>(new AuditOptions { Folder = Path.Combine(h.Dir, "audit") }), NullLogger<AuditLog>.Instance);
        var projects = new ProjectStore(new TestOptions<ProjectOptions>(new ProjectOptions { Folder = Path.Combine(h.Dir, "projects") }), NullLogger<ProjectStore>.Instance);
        var reviews = new FlowReviewStore(projects, h.Time, NullLogger<FlowReviewStore>.Instance);
        var deployer = new ProjectDeployer(projects, reviews, h.Runtime, new TestOptions<DeviceHostOptions>(new DeviceHostOptions { Simulation = true })) { LoadDevices = false };
        var hopts = new HistoryOptions { LocalFile = Path.Combine(h.Dir, "history.db"), SpoolFolder = Path.Combine(h.Dir, "spool") };
        var writer = new HistoryWriter(Microsoft.Extensions.Options.Options.Create(hopts), alarms, h.Time, NullLogger<HistoryWriter>.Instance);
        var recorder = new HistoryRecorder(h.Runtime, h.Tags, alarms, writer, h.Time, Microsoft.Extensions.Options.Options.Create(hopts), NullLogger<HistoryRecorder>.Instance);
        var queue = new RunQueueService(h.Runtime, deployer, projects, writer, recorder, alarms, audit, h.Time,
            new TestOptions<RunQueueOptions>(new RunQueueOptions { File = Path.Combine(h.Dir, "queue.json") }), NullLogger<RunQueueService>.Instance);
        var opts = new TestOptions<DoeOptions>(new DoeOptions { Folder = Path.Combine(h.Dir, "doe") });
        DoeService New() => new(h.Runtime, deployer, projects, reviews, null, writer, recorder, queue, alarms, audit, h.Time, opts, NullLogger<DoeService>.Instance)
        {
            CommandLookup = (_, name) => name == "Start"
                ? new DeviceCommandDto("Start", "", new[] { new CommandParameterDto("speed", "转速", "number", "30", 0, 100, 1, "rpm", Array.Empty<string>()) }, Array.Empty<CommandParameterDto>())
                : null,
        };
        var doe = New();
        projects.Save("p", Project(new[] { "pump1" }, Dev("a", "pump1", "Start", new() { ["speed"] = "30" })));
        var d = doe.SaveDraft(Draft(Speed()), "李娜");
        Assert.Throws<FlowRuntimeException>(() => queue.AddDoe("nope", null, 1, "李娜"));
        var added = queue.AddDoe(d.Id, "夜里跑", 2, "李娜");
        Assert.All(added, i => Assert.Equal(("doe", d.Name), (i.Kind, i.ProjectName)));
        queue.Start("李娜");
        var deadline = DateTime.UtcNow.AddSeconds(5);
        while (queue.Get().Items.Any(i => i.Status != "Done"))
        {
            await queue.TickAsync(CancellationToken.None);
            await doe.TickAsync(CancellationToken.None);
            if (DateTime.UtcNow > deadline) throw new TimeoutException("等不到队列跑完：" + string.Join(",", queue.Get().Items.Select(i => i.Status + " " + i.Result)));
            await Task.Delay(10);
        }
        await doe.TickAsync(CancellationToken.None);
        d = doe.Get(d.Id);
        // 草稿的先把铺点排好；队列跑了前两组，DOE 自己没跑（暂停着、写交给队列）
        Assert.Equal("Paused", d.Status);
        Assert.Contains("交给队列", d.Held);
        Assert.Equal(2, d.Trials.Count(t => t.Status == "AwaitResult"));
        Assert.Equal(d.Trials.Where(t => t.Status == "AwaitResult").Select(t => t.Params["a.speed"].ToString("F1", System.Globalization.CultureInfo.InvariantCulture)), seen);
        Assert.Equal(new[] { "第 1 次 · 夜里跑", "第 2 次 · 夜里跑" }, queue.Get().Items.Select(i => i.Note));
        Assert.Equal(d.Trials.Where(t => t.Status == "AwaitResult").Select(t => t.RunId), queue.Get().Items.Select(i => i.RunId));

        // DOE 自己在跑：队列不让开始；有一次在跑的 DOE 删不了
        queue.ClearFinished();
        queue.AddDoe(d.Id, null, 1, "李娜");
        doe.Resume(d.Id, "李娜");
        Assert.Equal("Running", doe.Get(d.Id).Status);
        Assert.Throws<FlowRuntimeException>(() => queue.Start("李娜"));
    }

    /// <summary>「设变量」设成固定数的可以当 DOE 变量：每一次换一个数，后面用这个变量的步骤跟着变；设成读数、文字的不行。</summary>
    [Fact]
    public async Task A_flow_variable_set_to_a_number_can_be_a_doe_variable()
    {
        await using var h = new Harness();
        var seen = new List<string>();
        h.Devices.Add("pump1").Command("Start", c => { seen.Add(Convert.ToDouble(c.Variables.First(v => v.Name == "speed").Value, System.Globalization.CultureInfo.InvariantCulture).ToString("F1", System.Globalization.CultureInfo.InvariantCulture)); return Task.FromResult(FakeDevice.Output()); }, "speed");
        var alarms = new AlarmService(h.Tags, new NoDevices(), h.Runtime, h.Time,
            new TestOptions<AlarmOptions>(new AlarmOptions { File = Path.Combine(h.Dir, "alarms.json"), RulesFile = Path.Combine(h.Dir, "rules.json") }), NullLogger<AlarmService>.Instance);
        var audit = new AuditLog(h.Time, new TestOptions<AuditOptions>(new AuditOptions { Folder = Path.Combine(h.Dir, "audit") }), NullLogger<AuditLog>.Instance);
        var projects = new ProjectStore(new TestOptions<ProjectOptions>(new ProjectOptions { Folder = Path.Combine(h.Dir, "projects") }), NullLogger<ProjectStore>.Instance);
        var reviews = new FlowReviewStore(projects, h.Time, NullLogger<FlowReviewStore>.Instance);
        var deployer = new ProjectDeployer(projects, reviews, h.Runtime, new TestOptions<DeviceHostOptions>(new DeviceHostOptions { Simulation = true })) { LoadDevices = false };
        var hopts = new HistoryOptions { LocalFile = Path.Combine(h.Dir, "history.db"), SpoolFolder = Path.Combine(h.Dir, "spool") };
        var writer = new HistoryWriter(Microsoft.Extensions.Options.Options.Create(hopts), alarms, h.Time, NullLogger<HistoryWriter>.Instance);
        var recorder = new HistoryRecorder(h.Runtime, h.Tags, alarms, writer, h.Time, Microsoft.Extensions.Options.Options.Create(hopts), NullLogger<HistoryRecorder>.Instance);
        var queue = new RunQueueService(h.Runtime, deployer, projects, writer, recorder, alarms, audit, h.Time,
            new TestOptions<RunQueueOptions>(new RunQueueOptions { File = Path.Combine(h.Dir, "queue.json") }), NullLogger<RunQueueService>.Instance);
        var doe = new DoeService(h.Runtime, deployer, projects, reviews, null, writer, recorder, queue, alarms, audit, h.Time,
            new TestOptions<DoeOptions>(new DoeOptions { Folder = Path.Combine(h.Dir, "doe") }), NullLogger<DoeService>.Instance);
        projects.Save("p", Project(new[] { "pump1" },
            Logic("v", "SetVariable", new() { ["VariableName"] = "${rate}", ["VariableValue"] = "30.0", ["VariableType"] = "Number" }),
            Logic("n", "SetVariable", new() { ["VariableName"] = "遍数", ["VariableValue"] = "4", ["VariableType"] = "Integer" }),
            Logic("r", "SetVariable", new() { ["VariableName"] = "读数", ["VariableValue"] = "pump1.Read.flow", ["VariableType"] = "Number" }),
            Logic("t", "SetVariable", new() { ["VariableName"] = "批号", ["VariableValue"] = "12", ["VariableType"] = "String" }),
            Dev("a", "pump1", "Start", new() { ["speed"] = "${rate}" })));

        var cands = doe.Candidates("p").Candidates;
        Assert.Equal(new[] { "v.VariableValue", "n.VariableValue" }, cands.Select(c => c.Key));
        var rate = cands[0];
        Assert.Equal(("变量 rate", 30.0, 1, 21.0, 39.0), (rate.Label, rate.Current, rate.Decimals, rate.Min!.Value, rate.Max!.Value));
        Assert.Equal(("变量 遍数", 4.0, 0), (cands[1].Label, cands[1].Current, cands[1].Decimals));

        var d = doe.SaveDraft(Draft(rate with { Min = 10, Max = 50 }), "李娜");
        queue.AddDoe(d.Id, null, 2, "李娜");
        queue.Start("李娜");
        var deadline = DateTime.UtcNow.AddSeconds(5);
        while (queue.Get().Items.Any(i => i.Status != "Done"))
        {
            await queue.TickAsync(CancellationToken.None);
            await doe.TickAsync(CancellationToken.None);
            if (DateTime.UtcNow > deadline) throw new TimeoutException("等不到队列跑完：" + string.Join(",", queue.Get().Items.Select(i => i.Status + " " + i.Result)));
            await Task.Delay(10);
        }
        await doe.TickAsync(CancellationToken.None);
        d = doe.Get(d.Id);
        var ran = d.Trials.Where(t => t.Status == "AwaitResult").ToList();
        Assert.Equal(2, ran.Count);
        // 泵收到的转速就是这一次给变量的数
        Assert.Equal(ran.Select(t => t.Params["v.VariableValue"].ToString("F1", System.Globalization.CultureInfo.InvariantCulture)), seen);
        Assert.All(ran, t => Assert.InRange(t.Params["v.VariableValue"], 10, 50));
        Assert.NotEqual(seen[0], seen[1]);
    }

    [Fact]
    public async Task Several_trials_run_side_by_side_on_copies_of_the_flow()
    {
        await using var h = new Harness();
        var gate = new TaskCompletionSource(TaskCreationOptions.RunContinuationsAsynchronously);
        var started = new System.Collections.Concurrent.ConcurrentQueue<string>();
        Task<DevicePlugins.Devices.DeviceParameters> Slow(string who) { started.Enqueue(who); return gate.Task.ContinueWith(_ => FakeDevice.Output()); }
        h.Devices.Add("pump1").Command("Start", _ => Slow("pump1"), "speed");
        h.Devices.Add("pump2").Command("Start", _ => Slow("pump2"), "speed");
        var alarms = new AlarmService(h.Tags, new NoDevices(), h.Runtime, h.Time,
            new TestOptions<AlarmOptions>(new AlarmOptions { File = Path.Combine(h.Dir, "alarms.json"), RulesFile = Path.Combine(h.Dir, "rules.json") }), NullLogger<AlarmService>.Instance);
        var audit = new AuditLog(h.Time, new TestOptions<AuditOptions>(new AuditOptions { Folder = Path.Combine(h.Dir, "audit") }), NullLogger<AuditLog>.Instance);
        var projects = new ProjectStore(new TestOptions<ProjectOptions>(new ProjectOptions { Folder = Path.Combine(h.Dir, "projects") }), NullLogger<ProjectStore>.Instance);
        var reviews = new FlowReviewStore(projects, h.Time, NullLogger<FlowReviewStore>.Instance);
        var deployer = new ProjectDeployer(projects, reviews, h.Runtime, new TestOptions<DeviceHostOptions>(new DeviceHostOptions { Simulation = true })) { LoadDevices = false };
        var hopts = new HistoryOptions { LocalFile = Path.Combine(h.Dir, "history.db"), SpoolFolder = Path.Combine(h.Dir, "spool") };
        var writer = new HistoryWriter(Microsoft.Extensions.Options.Options.Create(hopts), alarms, h.Time, NullLogger<HistoryWriter>.Instance);
        var recorder = new HistoryRecorder(h.Runtime, h.Tags, alarms, writer, h.Time, Microsoft.Extensions.Options.Options.Create(hopts), NullLogger<HistoryRecorder>.Instance);
        var queue = new RunQueueService(h.Runtime, deployer, projects, writer, recorder, alarms, audit, h.Time,
            new TestOptions<RunQueueOptions>(new RunQueueOptions { File = Path.Combine(h.Dir, "queue.json") }), NullLogger<RunQueueService>.Instance);
        var doe = new DoeService(h.Runtime, deployer, projects, reviews, null, writer, recorder, queue, alarms, audit, h.Time,
            new TestOptions<DoeOptions>(new DoeOptions { Folder = Path.Combine(h.Dir, "doe") }), NullLogger<DoeService>.Instance)
        {
            CommandLookup = (_, name) => name == "Start"
                ? new DeviceCommandDto("Start", "", new[] { new CommandParameterDto("speed", "转速", "number", "30", 0, 100, 1, "rpm", Array.Empty<string>()) }, Array.Empty<CommandParameterDto>())
                : null,
        };
        // 同一个流程（步骤 ID 一样），一份用 1 号泵、一份用 2 号泵；另一个流程没有「a」这一步
        projects.Save("p", Project(new[] { "pump1" }, Dev("a", "pump1", "Start", new() { ["speed"] = "30" })));
        projects.Save("p2", Project(new[] { "pump2" }, Dev("a", "pump2", "Start", new() { ["speed"] = "30" })));
        projects.Save("other", Project(new[] { "pump2" }, Dev("x", "pump2", "Start", new() { ["speed"] = "30" })));

        Assert.Contains("没有", Assert.Throws<FlowRuntimeException>(() => doe.SaveDraft(Draft(Speed()) with { Parallel = 2, Lanes = new[] { "other" } }, "李娜")).Message);
        Assert.Contains("要有 2 个项目", Assert.Throws<FlowRuntimeException>(() => doe.SaveDraft(Draft(Speed()) with { Parallel = 2 }, "李娜")).Message);
        // 目标从数据里算的（某一台设备的数）不能分到别的设备上
        Assert.Contains("只能在一个项目上跑", Assert.Throws<FlowRuntimeException>(() => doe.SaveDraft(Draft(Speed()) with
            { Lanes = new[] { "p2" }, Objective = new DoeObjectiveDto("收率", "%", "max", "tag", "pump1.speed", "avg") }, "李娜")).Message);
        // 草稿再存一次：同时跑几组、别的项目也存下
        var d = doe.SaveDraft(Draft(Speed()), "李娜");
        d = doe.SaveDraft(d with { Parallel = 2, Lanes = new[] { "p2" } }, "李娜");
        Assert.Equal(2, d.Parallel);
        Assert.Equal(new[] { "p2" }, d.Lanes);
        d = doe.Start(d.Id, "李娜");

        var deadline = DateTime.UtcNow.AddSeconds(5);
        while (doe.Get(d.Id).Trials.Count(t => t.Status == "Running") < 2)
        {
            await doe.TickAsync(CancellationToken.None);
            if (DateTime.UtcNow > deadline) throw new TimeoutException("等不到两组一起跑：" + string.Join(",", doe.Get(d.Id).Trials.Select(t => t.Status)));
            await Task.Delay(10);
        }
        var running = doe.Get(d.Id).Trials.Where(t => t.Status == "Running").ToList();
        Assert.Equal(new[] { (string?)null, "p2" }, running.Select(t => t.Lane).OrderBy(x => x));   // 一组在 DOE 自己的项目、一组在 p2
        Assert.NotEqual(running[0].Params["a.speed"], running[1].Params["a.speed"]);
        Assert.Equal(2, h.Runtime.Active().Count);
        await doe.TickAsync(CancellationToken.None);
        Assert.Equal(2, doe.Get(d.Id).Trials.Count(t => t.Status is "Running" or "Starting"));   // 最多两组

        gate.SetResult();
        deadline = DateTime.UtcNow.AddSeconds(5);
        while (doe.Get(d.Id).Trials.Count(t => t.Status == "AwaitResult") < 3)
        {
            await doe.TickAsync(CancellationToken.None);
            if (DateTime.UtcNow > deadline) throw new TimeoutException("等不到铺点跑完：" + string.Join(",", doe.Get(d.Id).Trials.Select(t => t.Status)));
            await Task.Delay(10);
        }
        Assert.Contains("pump1", started);
        Assert.Contains("pump2", started);
    }

    [Fact]
    public async Task Runs_trials_one_by_one_with_overrides_and_needs_reasons_to_change()
    {
        await using var h = new Harness();
        var seen = new List<string>();
        h.Devices.Add("pump1").Command("Start", c => { seen.Add(Convert.ToDouble(c.Variables.First(v => v.Name == "speed").Value, System.Globalization.CultureInfo.InvariantCulture).ToString("F1", System.Globalization.CultureInfo.InvariantCulture)); return Task.FromResult(FakeDevice.Output()); }, "speed");
        var alarms = new AlarmService(h.Tags, new NoDevices(), h.Runtime, h.Time,
            new TestOptions<AlarmOptions>(new AlarmOptions { File = Path.Combine(h.Dir, "alarms.json"), RulesFile = Path.Combine(h.Dir, "rules.json") }), NullLogger<AlarmService>.Instance);
        var audit = new AuditLog(h.Time, new TestOptions<AuditOptions>(new AuditOptions { Folder = Path.Combine(h.Dir, "audit") }), NullLogger<AuditLog>.Instance);
        var projects = new ProjectStore(new TestOptions<ProjectOptions>(new ProjectOptions { Folder = Path.Combine(h.Dir, "projects") }), NullLogger<ProjectStore>.Instance);
        var reviews = new FlowReviewStore(projects, h.Time, NullLogger<FlowReviewStore>.Instance);
        var deployer = new ProjectDeployer(projects, reviews, h.Runtime, new TestOptions<DeviceHostOptions>(new DeviceHostOptions { Simulation = true })) { LoadDevices = false };
        var hopts = new HistoryOptions { LocalFile = Path.Combine(h.Dir, "history.db"), SpoolFolder = Path.Combine(h.Dir, "spool") };
        var writer = new HistoryWriter(Microsoft.Extensions.Options.Options.Create(hopts), alarms, h.Time, NullLogger<HistoryWriter>.Instance);
        var recorder = new HistoryRecorder(h.Runtime, h.Tags, alarms, writer, h.Time, Microsoft.Extensions.Options.Options.Create(hopts), NullLogger<HistoryRecorder>.Instance);
        var queue = new RunQueueService(h.Runtime, deployer, projects, writer, recorder, alarms, audit, h.Time,
            new TestOptions<RunQueueOptions>(new RunQueueOptions { File = Path.Combine(h.Dir, "queue.json") }), NullLogger<RunQueueService>.Instance);
        var opts = new TestOptions<DoeOptions>(new DoeOptions { Folder = Path.Combine(h.Dir, "doe") });
        DoeService New() => new(h.Runtime, deployer, projects, reviews, null, writer, recorder, queue, alarms, audit, h.Time, opts, NullLogger<DoeService>.Instance)
        {
            CommandLookup = (_, name) => name == "Start"
                ? new DeviceCommandDto("Start", "", new[] { new CommandParameterDto("speed", "转速", "number", "30", 0, 100, 1, "rpm", Array.Empty<string>()) }, Array.Empty<CommandParameterDto>())
                : null,
        };
        var doe = New();

        projects.Save("p", Project(new[] { "pump1" }, Dev("a", "pump1", "Start", new() { ["speed"] = "30" })));
        Assert.Throws<FlowRuntimeException>(() => doe.SaveDraft(Draft(Speed(10, 200)), "李娜"));    // 超过设备上限
        var d = doe.SaveDraft(Draft(Speed()), "李娜");
        Assert.Equal("Draft", d.Status);

        async Task Until(Func<DoeDto, bool> ok, string what)
        {
            var deadline = DateTime.UtcNow.AddSeconds(5);
            while (true)
            {
                await doe.TickAsync(CancellationToken.None);
                if (ok(doe.Get(d.Id))) return;
                if (DateTime.UtcNow > deadline) throw new TimeoutException("等不到：" + what + " · " + string.Join(",", doe.Get(d.Id).Trials.Select(t => t.Status)));
                await Task.Delay(10);
            }
        }

        d = doe.Start(d.Id, "李娜");
        Assert.Equal(3, d.Trials.Count(t => t.Source == "init"));
        doe.PauseAfterCurrent(d.Id, true);
        await Until(x => x.Status == "Paused", "这次做完就暂停");
        var paused = doe.Get(d.Id);
        Assert.Equal(3, paused.Trials.Count(t => t.Status == "Planned") + DoeService.Made(paused));   // 暂停不丢排着的
        Assert.Throws<FlowRuntimeException>(() => doe.Start(d.Id, "李娜"));            // 暂停着要「接着做」
        doe.Resume(d.Id, "李娜");
        Assert.Throws<FlowRuntimeException>(() => queue.Start("李娜"));                              // DOE 在跑，队列不让开始
        await Until(x => x.Trials.Count(t => t.Status == "AwaitResult") == 3, "铺点都跑完");
        d = doe.Get(d.Id);
        Assert.Equal(d.Trials.Take(3).Select(t => t.Params["a.speed"].ToString("F1", System.Globalization.CultureInfo.InvariantCulture)), seen.Take(3));   // 参数覆盖带进去了

        // 一次填好几次：有一次不对就一次都不改
        var first2 = d.Trials.Take(2).ToList();
        Assert.Throws<FlowRuntimeException>(() => doe.FillMany(d.Id, new[]
        {
            (first2[0].No, new FillDoeTrialRequest(70, null, null, true, true)),
            (first2[1].No, new FillDoeTrialRequest(null, null, null, true, true)),   // 提交没有结果
        }, "王磊"));
        Assert.All(doe.Get(d.Id).Trials.Take(2), t => Assert.Equal("AwaitResult", t.Status));
        Assert.Throws<FlowRuntimeException>(() => doe.FillMany(d.Id, new[] { (first2[0].No, new FillDoeTrialRequest(70, null, null, true, true)), (first2[0].No, new FillDoeTrialRequest(71, null, null, true, true)) }, "王磊"));

        // 没填结果也接着跑（第 4 组按已有的先给）；填了以后按模型
        foreach (var t in d.Trials.Take(1))
        {
            Assert.Throws<FlowRuntimeException>(() => doe.Fill(d.Id, t.No, new FillDoeTrialRequest(null, null, null, true, true), "王磊"));   // 提交要有结果
        }
        d = doe.FillMany(d.Id, d.Trials.Take(3).Select(t =>
        {
            var x = t.Params["a.speed"];
            return (t.No, new FillDoeTrialRequest(80 - (x - 30) * (x - 30) / 10, new() { ["纯度"] = 95 }, null, true, true));
        }).ToList(), "王磊");
        Assert.All(d.Trials.Take(3), t => Assert.Equal("Done", t.Status));
        // 读文件以后被别人填过了：不填；已经提交过的结果不能空着
        var t1 = d.Trials[0];
        Assert.Equal(409, Assert.Throws<FlowRuntimeException>(() => doe.FillMany(d.Id, new[] { (t1.No, new FillDoeTrialRequest(60, null, null, true, true), (string?)"AwaitResult", (double?)null) }, "王磊")).Status);
        Assert.Throws<FlowRuntimeException>(() => doe.Fill(d.Id, t1.No, new FillDoeTrialRequest(null, null, null, true, false), "王磊"));
        Assert.Equal("model", (await doe.NextAsync(d.Id, CancellationToken.None))!.Source);

        Assert.Throws<FlowRuntimeException>(() => doe.Edit(d.Id, new EditDoeRequest(MaxTrials: 7), "张伟"));   // 要写为什么
        d = doe.Edit(d.Id, new EditDoeRequest(MaxTrials: 5, Reason: "今天只有这么多原料"), "张伟");
        Assert.Contains(d.Changes, c => c.Why == "今天只有这么多原料" && c.By == "张伟");
        // 到某个时间就停：要选以后的时间；到点做完这一次停下来问人，接着做时过了的时间清掉
        Assert.Throws<FlowRuntimeException>(() => doe.Edit(d.Id, new EditDoeRequest(StopAt: h.Time.GetLocalNow().AddMinutes(-1), Reason: "下班"), "张伟"));
        d = doe.Edit(d.Id, new EditDoeRequest(StopAt: h.Time.GetLocalNow().AddMinutes(30), Reason: "下班前停"), "张伟");
        Assert.NotNull(d.StopAt);
        d = doe.Edit(d.Id, new EditDoeRequest(ClearStopAt: true, Reason: "不用停了"), "张伟");
        Assert.Null(d.StopAt);
        Assert.Contains(d.Changes, c => c.What.Contains("不按时间停了"));
        d = doe.Edit(d.Id, new EditDoeRequest(StopAt: h.Time.GetLocalNow().AddMinutes(30), Reason: "下班前停"), "张伟");
        h.Time.Advance(TimeSpan.FromMinutes(31));
        // 到点停下来问人；赶上最后一次刚做完就是「做满了」（谁先到看时机）
        await Until(x => x.Status is "Paused" or "Done", "到点停下");
        if (doe.Get(d.Id).Status == "Paused")
        {
            Assert.Contains("按设置停下", doe.Get(d.Id).Held);
            d = doe.Resume(d.Id, "张伟");
            Assert.Null(d.StopAt);
        }
        Assert.Throws<FlowRuntimeException>(() => doe.Edit(d.Id, new EditDoeRequest(Variables: new[] { Speed(), Temp() }, Reason: "加个变量"), "张伟"));   // 加变量要另开一轮

        await Until(x => x.Status == "Done", "做满 5 次");
        d = doe.Get(d.Id);
        Assert.Equal(5, d.Trials.Count(t => t.Status is "Done" or "AwaitResult"));
        Assert.Contains("做满", d.Held);

        Assert.Throws<FlowRuntimeException>(() => doe.Start(d.Id, "李娜"));            // 做完了不能再开始

        // 总结：最好的一次、模型最好点、影响、只动一个变量的曲线、留一法
        var sum = doe.Summary(d.Id);
        Assert.NotNull(sum.Best);
        Assert.NotNull(sum.ModelBest);
        Assert.Single(sum.Influence);
        Assert.Equal(1.0, sum.Influence[0].Share, 6);
        Assert.Equal(40, Assert.Single(sum.Curves).Xs.Count);
        Assert.Empty(sum.Loo);                                                         // 少于 4 次有结果：不算
        Assert.Equal(30, sum.Original["a.speed"]);

        // 在最好的那组再跑 2 次确认：做完的 DOE 接着跑这两次
        var bestNo = sum.Best!.No;
        d = doe.Confirm(d.Id, sum.Best.Params.ToDictionary(kv => kv.Key, kv => kv.Value), 2, "张伟");
        Assert.Equal("Running", d.Status);
        await Until(x => x.Status == "Done" && x.Trials.Count(t => t.Source == "confirm" && t.Status == "AwaitResult") == 2, "确认的两次跑完");
        foreach (var t in doe.Get(d.Id).Trials.Where(t => t.Source == "confirm"))
            doe.Fill(d.Id, t.No, new FillDoeTrialRequest(sum.Best.Result!.Value - 0.3, null, null, true, true), "王磊");
        Assert.Equal(2, doe.Summary(d.Id).Repeats.Count);
        var afterConfirm = doe.Get(d.Id);
        var firstConfirm = afterConfirm.Trials.First(t => t.Source == "confirm").No;
        Assert.DoesNotContain(afterConfirm.Trials, t => t.No > firstConfirm && t.Source == "model" && t.Status != "Skipped");   // 只跑确认的两次，不接着优化

        // 写回流程：在草稿上改这个数，提交审核
        var json0 = projects.Read("p");
        var wb = doe.WriteBackPreview(d.Id, "trial", bestNo);
        Assert.Null(wb.Blocked);
        Assert.Equal(30, Assert.Single(wb.Changes).Now);
        Assert.Throws<FlowRuntimeException>(() => doe.WriteBack(d.Id, new WriteBackRequest("trial", bestNo, null, true, ExpectedVersion: 3), new FlowReviewStore.Who("u1", "张伟", "工艺员"), null,
            _ => new FlowValidationDto(true, 1, Array.Empty<VariableDefinition>(), Array.Empty<FlowDiagnosticDto>())));   // 看的时候是 v3：版本对不上不写
        Assert.Throws<FlowRuntimeException>(() => doe.WriteBack(d.Id, new WriteBackRequest("trial", bestNo, "u1", true), new FlowReviewStore.Who("u1", "张伟", "工艺员"), new FlowReviewStore.Who("u1", "张伟", "工艺员"),
            _ => new FlowValidationDto(true, 1, Array.Empty<VariableDefinition>(), Array.Empty<FlowDiagnosticDto>())));   // 交给自己审：存之前就拒绝
        Assert.Equal(json0, projects.Read("p"));                                       // 拒绝了的不动草稿
        var review = doe.WriteBack(d.Id, new WriteBackRequest("trial", bestNo, null, true), new FlowReviewStore.Who("u1", "张伟", "工艺员"), null,
            _ => new FlowValidationDto(true, 1, Array.Empty<VariableDefinition>(), Array.Empty<FlowDiagnosticDto>()));
        Assert.Equal(1, review.Version);
        Assert.Contains("来自 DOE", review.Changes[0].Reason);
        Assert.Contains(sum.Best.Params["a.speed"].ToString("F1", System.Globalization.CultureInfo.InvariantCulture), projects.Read("p"));
        Assert.Contains("v1", doe.Get(d.Id).WrittenBack);
        Assert.NotNull(doe.WriteBackPreview(d.Id, "trial", bestNo).Blocked);          // 在等审核：不能再写

        // 另开一轮：做完的带过去
        var round = doe.NextRound(d.Id, new NextRoundRequest(null, new[] { Speed(20, 40) }), "张伟");
        Assert.Equal("Draft", round.Status);
        Assert.Equal(d.Id, round.ParentId);
        Assert.Equal(5, round.Trials.Count(t => t.Source == "prior"));                // 3 次 + 确认的 2 次

        // 缩小范围：只带落在新范围里的；固定的变量记下来
        var narrow = doe.NextRound(d.Id, new NextRoundRequest("缩小", new[] { Speed(25, 35) }, new Dictionary<string, double> { ["a.speed"] = 1 }, 2, 4, Narrow: true), "张伟");
        Assert.All(narrow.Trials, t => Assert.InRange(t.Params["a.speed"], 25, 35));
        Assert.Null(narrow.Fixed);                                                     // 还在变量里的不算固定
        Assert.Equal(4, narrow.MaxTrials);

        // 重启以后还在
        Assert.Equal(3, New().List().Count);
    }
}
