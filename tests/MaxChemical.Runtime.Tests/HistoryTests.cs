using ClosedXML.Excel;
using DevicePlugins.Devices;
using MaxChemical.Contracts;
using MaxChemical.Runtime.Core.Alarms;
using MaxChemical.Runtime.Core.History;
using MaxChemical.Runtime.Core.Tags;
using MaxChemical.Runtime.Tests.Support;
using Microsoft.Extensions.Logging.Abstractions;
using Microsoft.Extensions.Options;
using static MaxChemical.Runtime.Tests.Support.Mcp;

namespace MaxChemical.Runtime.Tests;

/// <summary>数据记录（架构 4.7）：用本机 SQLite 测写库、查询、采样、数据库写不进去时先记本机再补写。</summary>
public class HistoryTests
{
    private sealed class NoDevices : MaxChemical.Runtime.Core.Devices.IDeviceRegistry
    {
        public IReadOnlyList<DeviceDto> GetAll() => Array.Empty<DeviceDto>();
        public DeviceDto? Get(string deviceId) => null;
        public bool TryGet(string deviceId, out IDevice device) { device = null!; return false; }
        public Task<IReadOnlyList<string>> LoadAsync(IReadOnlyList<DeviceInstanceConfig> configs, CancellationToken ct) => Task.FromResult<IReadOnlyList<string>>(Array.Empty<string>());
        public Task UnloadAsync(CancellationToken ct) => Task.CompletedTask;
        public IDisposable AcquireRunLease(string owner) => new MemoryStream();
        public event EventHandler? Changed { add { } remove { } }
        public event EventHandler<DeviceStatusChangedDto>? StatusChanged { add { } remove { } }
    }

    private sealed class Rig : IAsyncDisposable
    {
        public Rig(string? localFile = null)
        {
            H = new Harness();
            H.Devices.Add("pump1").Command("Start", null, "speed").Command("Stop")
                .Command("Read", _ => Task.FromResult(FakeDevice.Output(("flow", 2.5))));
            Options = new HistoryOptions
            {
                LocalFile = localFile ?? Path.Combine(H.Dir, "history.db"),
                SpoolFolder = Path.Combine(H.Dir, "spool"),
                RetrySeconds = 30,
            };
            Alarms = new AlarmService(H.Tags, new NoDevices(), H.Runtime, H.Time,
                new TestOptions<AlarmOptions>(new AlarmOptions { File = Path.Combine(H.Dir, "alarms.json"), RulesFile = Path.Combine(H.Dir, "rules.json") }),
                NullLogger<AlarmService>.Instance);
            Writer = new HistoryWriter(Microsoft.Extensions.Options.Options.Create(Options), Alarms, H.Time, NullLogger<HistoryWriter>.Instance);
            Recorder = NewRecorder();
            Recorder.Attach();
        }

        public Harness H { get; }
        public HistoryOptions Options { get; }
        public AlarmService Alarms { get; }
        public HistoryWriter Writer { get; }
        public HistoryRecorder Recorder { get; }

        public HistoryRecorder NewRecorder() =>
            new(H.Runtime, H.Tags, Alarms, Writer, H.Time, Microsoft.Extensions.Options.Options.Create(Options), NullLogger<HistoryRecorder>.Instance);

        public Task FlushAsync() => Writer.FlushQueueAsync(CancellationToken.None);

        public ValueTask DisposeAsync() => H.DisposeAsync();
    }

    [Fact]
    public async Task Records_run_steps_and_variables_and_reads_them_back()
    {
        await using var rig = new Rig();
        var h = rig.H;
        await h.DeployAsync(Project(new[] { "pump1" },
            Dev("a", "pump1", "Start", new() { ["speed"] = "30" }),
            Dev("read", "pump1", "Read"),
            Logic("set", "SetVariable", new() { ["VariableName"] = "${flow}", ["VariableValue"] = "泵#1.Read.flow", ["VariableType"] = "Number" }),
            Logic("loop", "Loop", new() { ["LoopType"] = "FixedCount", ["LoopCount"] = "3", ["WaitTime"] = 0 },
                Dev("tick", "pump1", "Stop"))));
        var started = await h.StartAsync();
        rig.Recorder.NoteStarter(started.RunId, "张伟", "现场工作站");
        var run = await h.WaitEndAsync();
        await rig.FlushAsync();

        var page = await rig.Writer.Store.ListAsync(new HistoryStore.Query(), 0, 10, CancellationToken.None);
        var e = Assert.Single(page.Items);
        Assert.Equal(run.RunId, e.RunId);
        Assert.Equal("Completed", e.State);
        Assert.Equal("张伟", e.StartedBy);
        Assert.Equal("现场工作站", e.Terminal);
        Assert.Equal(run.StartedAt, e.StartedAt);
        Assert.NotNull(e.EndedAt);

        var d = (await rig.Writer.Store.DetailAsync(run.RunId, CancellationToken.None))!;
        // 循环里的 tick 每遍一条
        Assert.Equal(3, d.Nodes.Count(n => n.NodeId == "tick"));
        Assert.All(d.Nodes, n => Assert.NotEqual(NodeRunStatus.Running, n.Status));
        Assert.Equal(d.Nodes.Select(n => n.Seq).OrderBy(x => x), d.Nodes.Select(n => n.Seq));
        var a = d.Nodes.Single(n => n.NodeId == "a");
        Assert.Equal("deviceCommand", a.NodeType);
        Assert.Equal("pump1", a.DeviceId);
        Assert.Equal("Start", a.CommandName);
        Assert.Equal("30", a.Inputs!["speed"]);
        var read = d.Nodes.Single(n => n.NodeId == "read");
        Assert.Equal("2.5", read.Outputs!["flow"]!.ToString());
        Assert.Contains(d.Variables, v => v.Name == "flow" && v.Value == "2.5");
        Assert.Contains(d.Devices, x => x.DeviceId == "pump1");

        // 筛选
        Assert.Equal(1, (await rig.Writer.Store.ListAsync(new HistoryStore.Query(State: "Completed"), 0, 10, CancellationToken.None)).Total);
        Assert.Equal(0, (await rig.Writer.Store.ListAsync(new HistoryStore.Query(State: "Error"), 0, 10, CancellationToken.None)).Total);
        Assert.Equal(0, (await rig.Writer.Store.ListAsync(new HistoryStore.Query(ProjectId: "别的项目"), 0, 10, CancellationToken.None)).Total);
        Assert.Equal(1, (await rig.Writer.Store.ListAsync(new HistoryStore.Query(ProjectId: page.Items.Single().ProjectId), 0, 10, CancellationToken.None)).Total);
        Assert.Equal(1, (await rig.Writer.Store.ListAsync(new HistoryStore.Query(Q: "张"), 0, 10, CancellationToken.None)).Total);
        Assert.Equal(0, (await rig.Writer.Store.ListAsync(new HistoryStore.Query(From: run.StartedAt.AddMinutes(1)), 0, 10, CancellationToken.None)).Total);
        var facets = await rig.Writer.Store.FacetsAsync(CancellationToken.None);
        Assert.Equal(new[] { "张伟" }, facets.People);

        // 结果：整组换掉；只换几项的（DOE 带过来的）不动别的；列表、详情都带着；没有数的项去掉
        var st = rig.Writer.Store;
        await st.SetResultsAsync(run.RunId, new[] { new ExperimentResultInput("收率", 82.3, "%", "手填"), new ExperimentResultInput("纯度", 98.1, "%", "从文件 a.csv 第 8 行") }, "王磊", h.Time.GetLocalNow(), replaceAll: true, CancellationToken.None);
        await st.SetResultsAsync(run.RunId, new[] { new ExperimentResultInput("收率", 80.0, "%", "DOE「x」第 1 次"), new ExperimentResultInput("选择性", null, "%", "DOE「x」第 1 次") }, "李娜", h.Time.GetLocalNow(), replaceAll: false, CancellationToken.None);
        var rs = (await st.GetAsync(run.RunId, CancellationToken.None))!.Results!;
        Assert.Equal(80.0, rs.Single(x => x.Name == "收率").Value);
        Assert.Equal("李娜", rs.Single(x => x.Name == "收率").FilledBy);
        Assert.Equal(98.1, rs.Single(x => x.Name == "纯度").Value);
        Assert.DoesNotContain(rs, x => x.Name == "选择性");
        Assert.Equal(2, (await st.ListAsync(new HistoryStore.Query(), 0, 10, CancellationToken.None)).Items.Single().Results!.Count);
        Assert.Equal(2, (await st.DetailAsync(run.RunId, CancellationToken.None))!.Experiment.Results!.Count);
        // 整组再存一遍、只改了纯度：收率还是李娜填的；名字大小写不同算同一项
        await st.SetResultsAsync(run.RunId, new[] { new ExperimentResultInput("收率", 80.0, "%", "DOE「x」第 1 次"), new ExperimentResultInput("纯度", 97.0, "%", "手填") }, "王磊", h.Time.GetLocalNow(), replaceAll: true, CancellationToken.None);
        rs = (await st.GetAsync(run.RunId, CancellationToken.None))!.Results!;
        Assert.Equal("李娜", rs.Single(x => x.Name == "收率").FilledBy);
        Assert.Equal("王磊", rs.Single(x => x.Name == "纯度").FilledBy);
        await st.SetResultsAsync(run.RunId, new[] { new ExperimentResultInput("Yield", 1, null, null) }, "王磊", h.Time.GetLocalNow(), replaceAll: false, CancellationToken.None);
        await st.SetResultsAsync(run.RunId, new[] { new ExperimentResultInput("yield", 2, null, null) }, "王磊", h.Time.GetLocalNow(), replaceAll: false, CancellationToken.None);
        rs = (await st.GetAsync(run.RunId, CancellationToken.None))!.Results!;
        Assert.Equal(2, rs.Single(x => x.Name.Equals("yield", StringComparison.OrdinalIgnoreCase)).Value);
        await st.SetResultsAsync(run.RunId, new[] { new ExperimentResultInput("yield", null, null, null) }, "王磊", h.Time.GetLocalNow(), replaceAll: false, CancellationToken.None);
        var names = await st.ResultNamesAsync(run.FlowName, CancellationToken.None);
        Assert.Equal(new[] { "收率", "纯度" }.OrderBy(x => x), names.Select(n => n.Name).OrderBy(x => x));
        await st.SetResultsAsync(run.RunId, Array.Empty<ExperimentResultInput>(), "王磊", h.Time.GetLocalNow(), replaceAll: true, CancellationToken.None);
        Assert.Null((await st.GetAsync(run.RunId, CancellationToken.None))!.Results);

        // 报告签名：执行、审核各一次，签过的再签不上
        Assert.Empty(await st.SignaturesOfAsync(run.RunId, CancellationToken.None));
        Assert.True(await st.SignAsync(run.RunId, SignatureMeaning.Execute, "u-zhang", "张伟", h.Time.GetLocalNow(), CancellationToken.None));
        Assert.False(await st.SignAsync(run.RunId, SignatureMeaning.Execute, "u-li", "李娜", h.Time.GetLocalNow(), CancellationToken.None));
        Assert.True(await st.SignAsync(run.RunId, SignatureMeaning.Review, "u-li", "李娜", h.Time.GetLocalNow(), CancellationToken.None));
        var signs = await st.SignaturesOfAsync(run.RunId, CancellationToken.None);
        Assert.Equal(new[] { ("张伟", SignatureMeaning.Execute), ("李娜", SignatureMeaning.Review) }, signs.Select(x => (x.Name, x.Meaning)));
        // 签了名：结果改不了（DOE 带过来的也一样）
        await Assert.ThrowsAsync<HistoryStore.SignedException>(() => st.SetResultsAsync(run.RunId, new[] { new ExperimentResultInput("收率", 1, "%", null) }, "王磊", h.Time.GetLocalNow(), replaceAll: false, CancellationToken.None));

        // 运行页刷新：新的记录器（内存里没有）从库里读出每一步最后的状态
        var latest = await rig.NewRecorder().LatestAsync(run.RunId, CancellationToken.None);
        Assert.Equal(NodeRunStatus.Succeeded, latest["tick"].Status);
        Assert.Equal(NodeRunStatus.Succeeded, latest["loop"].Status);

        // 补备注
        await rig.Writer.Store.AddNoteAsync(run.RunId, "颜色偏黄", "李娜", h.Time.GetLocalNow(), CancellationToken.None);
        var notes = (await rig.Writer.Store.DetailAsync(run.RunId, CancellationToken.None))!.Notes;
        Assert.Equal("颜色偏黄", Assert.Single(notes).Text);
    }

    [Fact]
    public async Task Samples_readings_with_deadband_and_max_interval_only_while_running()
    {
        await using var rig = new Rig();
        var h = rig.H;
        await h.DeployAsync(Project(new[] { "pump1" }, Wait("w", 600)));
        var run = await h.StartAsync();
        await h.WaitInteractionAsync(InteractionKind.Countdown);

        void Write(double v, TagQuality q = TagQuality.Good) => h.Tags.Write("pump1.T", v, h.Time.GetLocalNow(), q, new TagMeta("pump1", "温度", "℃"));
        void Step(double seconds) => h.Time.Advance(TimeSpan.FromSeconds(seconds));

        Write(20); rig.Recorder.Sample();                 // 第一笔
        Step(1); Write(20.5); rig.Recorder.Sample();      // 变了，但不到 2 s
        Step(1); Write(20.5); rig.Recorder.Sample();      // 变了（比上次写的 20）且到了 2 s → 写
        Step(1); Write(20.55); rig.Recorder.Sample();     // 变化不到 1 %
        Step(4); Write(20.55); rig.Recorder.Sample();     // 没怎么变，但离上次写到了 5 s → 写
        Step(5); Write(99, TagQuality.Bad); rig.Recorder.Sample();   // 断了的不记

        await h.Runtime.StopAsync(run.RunId);
        await h.WaitEndAsync();
        Step(10); Write(30); rig.Recorder.Sample();       // 不在跑了，不记
        await rig.FlushAsync();

        var d = (await rig.Writer.Store.DetailAsync(run.RunId, CancellationToken.None))!;
        var s = Assert.Single(d.Series);
        Assert.Equal("pump1.T", s.Tag);
        Assert.Equal("温度", s.Name);
        Assert.Equal("℃", s.Unit);
        Assert.Equal(3, s.Points);
        var series = (await rig.Writer.Store.SeriesAsync(run.RunId, "pump1.T", 800, simulation: false, CancellationToken.None))!;
        Assert.Equal(new[] { 20, 20.5, 20.55 }, series.Points.Select(p => p.V));

        // 只取一段：第 2 笔到第 3 笔之间（含两头）
        var mid = (await rig.Writer.Store.SeriesAsync(run.RunId, "pump1.T", 800, false, CancellationToken.None, series.Points[1].T, series.Points[2].T))!;
        Assert.Equal(new[] { 20.5, 20.55 }, mid.Points.Select(p => p.V));
        Assert.Null(await rig.Writer.Store.SeriesAsync(run.RunId, "pump1.T", 800, false, CancellationToken.None, series.Points[2].T.AddSeconds(1)));
        // 画图时两头各多带一笔：这一段里没有点，也能画出前后那两笔连的线
        var between = (await rig.Writer.Store.SeriesAsync(run.RunId, "pump1.T", 800, false, CancellationToken.None,
            series.Points[0].T.AddMilliseconds(1), series.Points[1].T.AddMilliseconds(-1), edges: true))!;
        Assert.Equal(new[] { 20, 20.5 }, between.Points.Select(p => p.V));
        var tail = (await rig.Writer.Store.SeriesAsync(run.RunId, "pump1.T", 800, false, CancellationToken.None, series.Points[1].T, edges: true))!;
        Assert.Equal(new[] { 20, 20.5, 20.55 }, tail.Points.Select(p => p.V));

        // 导出 CSV：一次运行按时刻一行，每个字段一列
        var csv = System.Text.Encoding.UTF8.GetString(DataExport.Csv(new[]
        {
            new DataExport.Run(d.Experiment, new[]
            {
                new DataExport.Field("pump1.T", DataExport.Label(d, "pump1.T"), "℃", series.Points.Select(p => (p.T, p.V.ToString(System.Globalization.CultureInfo.InvariantCulture))).ToList()),
            }),
        }));
        Assert.StartsWith("\uFEFF时间,开始后 (s),泵#1 温度 (℃)", csv);
        Assert.Equal(4, csv.Split("\r\n", StringSplitOptions.RemoveEmptyEntries).Length);
    }

    [Fact]
    public void Csv_for_several_runs_is_one_point_per_line_and_escapes_cells()
    {
        var t0 = new DateTimeOffset(2026, 12, 1, 8, 0, 0, TimeSpan.FromHours(8));
        ExperimentDto Run(string id, string flow) => new(id, flow, null, null, null, "Completed", false, t0, t0.AddMinutes(5), 300, 1, 1, null, null, null, null,
            new Dictionary<string, string>(), false);
        var csv = System.Text.Encoding.UTF8.GetString(DataExport.Csv(new[]
        {
            new DataExport.Run(Run("a", "升温, 反应"), new[] { new DataExport.Field("d.T", "釜 \"T1\"", "℃", new[] { (t0.AddSeconds(1.5), "20") }) }),
            new DataExport.Run(Run("b", "=HYPERLINK(1)"), new[] { new DataExport.Field("var:x", "变量 x", null, new[] { (t0.AddSeconds(3), "-1") }) }),
        }));
        var lines = csv.TrimStart('\uFEFF').Split("\r\n", StringSplitOptions.RemoveEmptyEntries);
        Assert.Equal(3, lines.Length);
        Assert.Equal("运行,流程,开始,字段,单位,时间,开始后 (s),值", lines[0]);
        Assert.Contains("\"升温, 反应\"", lines[1]);
        Assert.Contains("\"釜 \"\"T1\"\"\"", lines[1]);
        Assert.Contains(",1.5,20", lines[1]);
        Assert.Contains("'=HYPERLINK(1)", lines[2]);   // 不让 Excel 当公式
        Assert.StartsWith("\uFEFF", csv);
        Assert.EndsWith(",3,-1", lines[2]);             // 负数照常
    }

    [Fact]
    public void Csv_numbers_drop_single_precision_noise()
    {
        Assert.Equal("24.9", DataExport.Num((double)24.9f));
        Assert.Equal("0.1", DataExport.Num(0.1));
        Assert.Equal("3.0000000001", DataExport.Num(3.0000000001));
        Assert.Equal("-2", DataExport.Num(-2));
    }

    [Fact]
    public void Variable_points_keep_only_numbers_and_booleans()
    {
        var t0 = DateTimeOffset.Now;
        var d = new ExperimentDetailDto(
            new ExperimentDto("r", "f", null, null, null, "Completed", false, t0, t0, 1, 0, 0, null, null, null, null, new Dictionary<string, string>(), false),
            Array.Empty<ExperimentDeviceDto>(), Array.Empty<NodeRecordDto>(),
            new[]
            {
                new VariableRecordDto("x", "1.5", "Number", null, t0), new VariableRecordDto("x", "abc", "String", null, t0.AddSeconds(1)),
                new VariableRecordDto("x", "True", "Boolean", null, t0.AddSeconds(2)), new VariableRecordDto("y", "3", "Number", null, t0.AddSeconds(3)),
            },
            Array.Empty<ExperimentAlarmDto>(), Array.Empty<ExperimentNoteDto>(), Array.Empty<SeriesInfoDto>(), false);
        Assert.Equal(new[] { "1.5", "1" }, DataExport.VariablePoints(d, "x", null, null).Select(p => p.Value));
        Assert.Equal("变量 x", DataExport.Label(d, "var:x"));
    }

    [Fact]
    public void Data_views_are_shared_saved_by_name_and_deletable()
    {
        var dir = Path.Combine(Path.GetTempPath(), "mc-history-tests", Guid.NewGuid().ToString("N"));
        var file = Path.Combine(dir, "views.json");
        var time = new Microsoft.Extensions.Time.Testing.FakeTimeProvider(DateTimeOffset.Now);
        var store = new DataViewStore(Microsoft.Extensions.Options.Options.Create(new HistoryOptions { DataViewsFile = file }), time);
        var a = store.Save(new DataViewRequest(" 反应段温度 ", new[] { "r.T1", "r.T2", "r.T1", "" }), "张伟");
        Assert.Equal("反应段温度", a.Name);
        Assert.Equal(new[] { "r.T1", "r.T2" }, a.Fields);
        var again = store.Save(new DataViewRequest("反应段温度", new[] { "r.T3" }), "李娜");   // 同名就是改这一组
        Assert.Equal(a.Id, again.Id);
        Assert.Equal("李娜", again.By);

        // 换一个（Runtime 重启以后）也读得到
        var reopened = new DataViewStore(Microsoft.Extensions.Options.Options.Create(new HistoryOptions { DataViewsFile = file }), time);
        Assert.Equal(new[] { "r.T3" }, Assert.Single(reopened.List()).Fields);

        Assert.Throws<MaxChemical.Runtime.Core.Flows.FlowRuntimeException>(() => store.Save(new DataViewRequest("", new[] { "x" }), "张伟"));
        Assert.Throws<MaxChemical.Runtime.Core.Flows.FlowRuntimeException>(() => store.Save(new DataViewRequest("空的", Array.Empty<string>()), "张伟"));
        Assert.Throws<MaxChemical.Runtime.Core.Flows.FlowRuntimeException>(() =>
            store.Save(new DataViewRequest("太多", Enumerable.Range(0, DataViewStore.MaxFields + 1).Select(i => $"d.p{i}").ToList()), "张伟"));

        // 别人存的：操作员改不了、删不了；工艺员（manage）可以
        var mine = store.Save(new DataViewRequest("压力", new[] { "p.P" }), "张伟", "u1", manage: false);
        Assert.Equal("u1", mine.ById);
        Assert.Throws<MaxChemical.Runtime.Core.Flows.FlowRuntimeException>(() => store.Save(new DataViewRequest("压力", new[] { "x.y" }), "李娜", "u2", manage: false));
        Assert.Throws<MaxChemical.Runtime.Core.Flows.FlowRuntimeException>(() => store.Delete(mine.Id, "u2", manage: false));
        Assert.Equal("u1", store.Save(new DataViewRequest("压力", new[] { "p.P", "p.Q" }), "张伟", "u1", manage: false).ById);
        Assert.NotNull(store.Delete(mine.Id, "u3", manage: true));
        reopened = new DataViewStore(Microsoft.Extensions.Options.Options.Create(new HistoryOptions { DataViewsFile = file }), time);

        Assert.NotNull(reopened.Delete(a.Id));
        Assert.Null(reopened.Delete(a.Id));
        Assert.Empty(new DataViewStore(Microsoft.Extensions.Options.Options.Create(new HistoryOptions { DataViewsFile = file }), time).List());

        // 文件坏了：从空的开始，原文件留着
        File.WriteAllText(file, "{坏的");
        Assert.Empty(new DataViewStore(Microsoft.Extensions.Options.Options.Create(new HistoryOptions { DataViewsFile = file }), time).List());
        Assert.Single(Directory.GetFiles(dir, "views.json.bad-*"));
    }

    [Fact]
    public async Task Database_down_spools_locally_raises_alarm_and_replays_in_order()
    {
        var dir = Path.Combine(Path.GetTempPath(), "mc-history-tests", Guid.NewGuid().ToString("N"));
        var dbPath = Path.Combine(dir, "history.db");
        Directory.CreateDirectory(dbPath);   // 库文件的位置被一个文件夹占着：打不开，相当于数据库连不上
        await using var rig = new Rig(dbPath);
        var h = rig.H;
        await h.DeployAsync(Project(new[] { "pump1" }, Dev("a", "pump1", "Start"), Dev("b", "pump1", "Stop")));
        await h.StartAsync();
        var run = await h.WaitEndAsync();
        await rig.FlushAsync();

        var st = rig.Writer.Status();
        Assert.False(st.Healthy);
        Assert.True(st.Spooled > 0);
        Assert.NotNull(st.LastError);
        Assert.Contains(rig.Alarms.Active(), a => a.Title == "数据记录写不进数据库" && a.Source == AlarmSource.System);

        // 数据库好了；还没到重试时间时新来的也先记本机（不插队）
        Directory.Delete(dbPath);
        await h.StartAsync();
        var run2 = await h.WaitEndAsync();
        await rig.FlushAsync();
        Assert.True(rig.Writer.Status().Spooled > st.Spooled);

        h.Time.Advance(TimeSpan.FromSeconds(31));
        await rig.FlushAsync();
        st = rig.Writer.Status();
        Assert.True(st.Healthy);
        Assert.Equal(0, st.Spooled);
        Assert.DoesNotContain(rig.Alarms.Active(), a => a.Title == "数据记录写不进数据库" && a.State == AlarmState.ActiveUnacked);

        var page = await rig.Writer.Store.ListAsync(new HistoryStore.Query(), 0, 10, CancellationToken.None);
        Assert.Equal(2, page.Total);
        Assert.All(page.Items, e => Assert.Equal("Completed", e.State));
        Assert.Equal(2, (await rig.Writer.Store.DetailAsync(run.RunId, CancellationToken.None))!.Nodes.Count);
        Assert.Equal(2, (await rig.Writer.Store.DetailAsync(run2.RunId, CancellationToken.None))!.Nodes.Count);
    }

    [Fact]
    public async Task Report_has_fingerprint_and_excel_sheets()
    {
        await using var rig = new Rig();
        var h = rig.H;
        // 开始时的报警限值：开着的都记（关着的不记）
        rig.Alarms.SaveRules(new[]
        {
            new AlarmRuleDto("", "pump1.flow", "High", 80, 0, 0, AlarmPriority.Critical, null, true),
            new AlarmRuleDto("", "pump1.flow", "Low", 1, 0, 0, AlarmPriority.Warning, null, false),
            new AlarmRuleDto("", "other.T1", "High", 300, 0, 0, AlarmPriority.Warning, null, true),
        });
        await h.DeployAsync(Project(new[] { "pump1" }, Dev("a", "pump1", "Start"), Dev("read", "pump1", "Read")));
        await h.StartAsync();
        var run = await h.WaitEndAsync();
        await rig.FlushAsync();
        rig.Alarms.SaveRules(Array.Empty<AlarmRuleDto>());                                           // 后来改了规则：这次记下的不变
        var d = (await rig.Writer.Store.DetailAsync(run.RunId, CancellationToken.None))!;
        Assert.Equal(new[] { ("pump1.flow", "High", 80.0), ("other.T1", "High", 300.0) }, d.Experiment.Limits!.Select(l => (l.Tag, l.Direction, l.Limit)));
        Assert.Null((await rig.Writer.Store.ListAsync(new HistoryStore.Query(), 0, 10, CancellationToken.None)).Items.Single().Limits);
        // 停过的几段存进库、详情里读得回来
        var t0 = h.Time.GetLocalNow();
        rig.Writer.Enqueue(new RunItem(d.Experiment with { Pauses = new[] { new PauseSpanDto(t0, t0.AddMinutes(3), "张伟", "取样", true) } }));
        await rig.FlushAsync();
        d = (await rig.Writer.Store.DetailAsync(run.RunId, CancellationToken.None))!;
        Assert.Equal("取样", Assert.Single(d.Experiment.Pauses!).Reason);
        Assert.Null((await rig.Writer.Store.ListAsync(new HistoryStore.Query(), 0, 10, CancellationToken.None)).Items.Single().Pauses);   // 列表里不带

        var options = new ReportRequest("excel", RawData: true, Watermark: "仅供内部使用");
        // 报告里只列这次记了读数的那几路上的限值（other.T1 没记，不列）
        d = d with { Series = d.Series.Append(new SeriesInfoDto("pump1.flow", "pump1", "泵#1", "流量", "mL/min", 10, t0, t0)).ToList() };
        d = d with { Signatures = new[] { new ExperimentSignatureDto(SignatureMeaning.Review, "u-li", "李娜", h.Time.GetLocalNow()), new ExperimentSignatureDto(SignatureMeaning.Execute, "u-zhang", "张伟", h.Time.GetLocalNow()) } };
        var report = new ReportDto("r1", h.Time.GetLocalNow(), "张伟", "", options, d, Array.Empty<TagHistoryDto>(), Array.Empty<AuditEntryDto>());
        // 签名也算在校验码里
        Assert.NotEqual(ExperimentReport.Fingerprint(report), ExperimentReport.Fingerprint(report with { Detail = d with { Signatures = null } }));
        var fp = ExperimentReport.Fingerprint(report);
        Assert.Matches("^[0-9A-F]{4}-[0-9A-F]{4}-[0-9A-F]{4}$", fp);
        Assert.Equal(fp, ExperimentReport.Fingerprint(report with { Fingerprint = "随便" }));
        // 改一个数就对不上
        var changed = report with { Detail = d with { Experiment = d.Experiment with { CompletedNodes = d.Experiment.CompletedNodes + 1 } } };
        Assert.NotEqual(fp, ExperimentReport.Fingerprint(changed));

        var bytes = ExperimentReport.Excel(report with { Fingerprint = fp }, Array.Empty<TagHistoryDto>());
        using var wb = new XLWorkbook(new MemoryStream(bytes));
        Assert.Contains(wb.Worksheets, ws => ws.Name == "概要");
        Assert.Contains(wb.Worksheets, ws => ws.Name == "步骤");
        Assert.Contains(wb.Worksheets, ws => ws.Name == "原始数据");
        var summary = wb.Worksheet("概要");
        Assert.Contains(summary.CellsUsed(), c => c.GetString() == fp);
        Assert.Contains(summary.CellsUsed(), c => c.GetString() == "仅供内部使用");
        Assert.Contains(summary.CellsUsed(), c => c.GetString() == "执行" && c.CellRight().GetString().StartsWith("张伟 · "));
        Assert.Contains(summary.CellsUsed(), c => c.GetString() == "审核" && c.CellRight().GetString().StartsWith("李娜 · "));
        Assert.Contains(summary.CellsUsed(), c => c.GetString() == "暂停" && c.CellRight().GetString().Contains("张伟：取样"));
        Assert.Contains(summary.CellsUsed(), c => c.GetString() == "报警限值" && c.CellRight().GetString().StartsWith("泵#1 流量（mL/min） 上限 80"));
        Assert.DoesNotContain(summary.CellsUsed(), c => c.GetString() == "报警限值" && c.CellRight().GetString().Contains("300"));

        // 英文版：报告自己的字是英文，人写的（流程名、备注）照原样
        var enBytes = ExperimentReport.Excel(report with { Options = options with { Language = "en" }, Fingerprint = fp }, Array.Empty<TagHistoryDto>());
        using var enWb = new XLWorkbook(new MemoryStream(enBytes));
        Assert.Contains(enWb.Worksheets, ws => ws.Name == "Summary");
        Assert.Contains(enWb.Worksheets, ws => ws.Name == "Steps");
        Assert.Contains(enWb.Worksheets, ws => ws.Name == "Raw data");
        var enSum = enWb.Worksheet("Summary");
        Assert.Contains(enSum.CellsUsed(), c => c.GetString() == "Fingerprint" && c.CellRight().GetString() == fp);
        Assert.Contains(enSum.CellsUsed(), c => c.GetString() == "Outcome" && c.CellRight().GetString() == "Completed");
        Assert.Contains(enSum.CellsUsed(), c => c.GetString() == "Executed" && c.CellRight().GetString().StartsWith("张伟 · "));
        Assert.Contains(enSum.CellsUsed(), c => c.GetString() == "Alarm limit" && c.CellRight().GetString().Contains("high 80 (Critical"));
        Assert.Contains(enSum.CellsUsed(), c => c.GetString() == "Flow" && c.CellRight().GetString() == d.Experiment.FlowName);
        Assert.DoesNotContain(enSum.Column(1).CellsUsed(), c => System.Text.RegularExpressions.Regex.IsMatch(c.GetString(), "[一-龥]") && c.GetString() != "仅供内部使用");
    }

    [Fact]
    public async Task Old_readings_are_cleared_but_signed_runs_and_records_stay()
    {
        await using var rig = new Rig();
        var h = rig.H;
        await h.DeployAsync(Project(new[] { "pump1" }, Dev("a", "pump1", "Start")));
        var ids = new List<string>();
        for (var i = 0; i < 2; i++)
        {
            var started = await h.StartAsync();
            await h.WaitEndAsync();
            ids.Add(started.RunId);
            for (var k = 0; k < 5; k++)
                rig.Writer.Enqueue(new SampleItem(started.RunId, "pump1", "泵#1", "flow", "流量", "mL/min", k, h.Time.GetLocalNow().AddSeconds(k)));
        }
        await rig.FlushAsync();
        var st = rig.Writer.Store;
        Assert.True(await st.SignAsync(ids[1], SignatureMeaning.Execute, "u-zhang", "张伟", h.Time.GetLocalNow(), CancellationToken.None));   // 签了名的不删

        // 还没到时间：不删
        Assert.Equal((0, 0L), await st.OldReadingsAsync(h.Time.GetLocalNow().AddDays(-30), CancellationToken.None));
        // 30 天以后：只删没签名的那次（5 笔）
        h.Time.Advance(TimeSpan.FromDays(31));
        var before = h.Time.GetLocalNow().AddDays(-30);
        Assert.Equal((1, 5L), await st.OldReadingsAsync(before, CancellationToken.None));
        var batches = new List<IReadOnlyList<string>>();
        Assert.Equal(1, await st.ClearOldReadingsAsync(before, h.Time.GetLocalNow(), CancellationToken.None, batches.Add));
        Assert.Equal(new[] { ids[0] }, Assert.Single(batches));                                     // 记审计用：删了哪几次
        Assert.Equal(0, await st.ClearOldReadingsAsync(before, h.Time.GetLocalNow(), CancellationToken.None));
        var d0 = (await st.DetailAsync(ids[0], CancellationToken.None))!;
        Assert.Empty(d0.Series);
        Assert.NotNull(d0.Experiment.ReadingsClearedAt);
        Assert.NotEmpty(d0.Nodes);                                                                 // 步骤还在
        var d1 = (await st.DetailAsync(ids[1], CancellationToken.None))!;
        Assert.NotEmpty(d1.Series);
        Assert.Null(d1.Experiment.ReadingsClearedAt);
    }

    [Fact]
    public void Estimate_uses_the_median_of_recent_finished_runs()
    {
        var t0 = new DateTimeOffset(2026, 12, 1, 8, 0, 0, TimeSpan.Zero);
        ExperimentDto E(string id, string? project, string? ver, bool sim, string state, double? secs, int day) => new(id, "升温", project, "p", ver, state, sim, t0.AddDays(day), t0.AddDays(day).AddSeconds(secs ?? 0), secs,
            5, 5, null, null, null, null, new Dictionary<string, string>(), false);
        var cur = E("now", "p1", "v2", true, "Running", null, 30);
        // 没有可参考的：不估
        Assert.Null(RunEstimate.For(cur, Array.Empty<ExperimentDto>()).Seconds);
        Assert.Null(RunEstimate.For(cur with { ProjectId = null }, new[] { E("a", "p1", "v2", true, "Completed", 60, 1) }).Seconds);
        var history = new[]
        {
            E("a", "p1", "v1", true, "Completed", 100, 1), E("b", "p1", "v1", true, "Completed", 300, 2), E("c", "p1", "v1", true, "Completed", 200, 3),
            E("x", "p1", "v1", false, "Completed", 9999, 4),   // 真实设备的不算
            E("y", "p2", "v1", true, "Completed", 9999, 5),    // 别的项目
            E("z", "p1", "v1", true, "Stopped", 9999, 6),      // 没做完的
        };
        var r = RunEstimate.For(cur, history);
        Assert.Equal((200.0, 3, false), (r.Seconds!.Value, r.Runs, r.SameVersion));
        // 同一版做完过 2 次以上：只看这一版（偶数次取中间两个的平均）
        r = RunEstimate.For(cur, history.Concat(new[] { E("d", "p1", "v2", true, "Completed", 40, 7), E("e", "p1", "v2", true, "Completed", 60, 8) }));
        Assert.Equal((50.0, 2, true), (r.Seconds!.Value, r.Runs, r.SameVersion));
    }

    [Fact]
    public void Downsample_keeps_peaks()
    {
        var t0 = new DateTimeOffset(2026, 12, 1, 8, 0, 0, TimeSpan.Zero);
        var points = Enumerable.Range(0, 1000).Select(i => new TagPointDto(t0.AddSeconds(i), i == 500 ? 99 : 1, TagQuality.Good)).ToList();
        var d = HistoryStore.Downsample(points, 100);
        Assert.True(d.Count <= 102);
        Assert.Contains(d, p => p.V == 99);
        Assert.Equal(d.Select(p => p.T).OrderBy(t => t), d.Select(p => p.T));
    }
}
