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
        Assert.Equal(1, (await rig.Writer.Store.ListAsync(new HistoryStore.Query(Q: "张"), 0, 10, CancellationToken.None)).Total);
        Assert.Equal(0, (await rig.Writer.Store.ListAsync(new HistoryStore.Query(From: run.StartedAt.AddMinutes(1)), 0, 10, CancellationToken.None)).Total);
        var facets = await rig.Writer.Store.FacetsAsync(CancellationToken.None);
        Assert.Equal(new[] { "张伟" }, facets.People);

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
        await h.DeployAsync(Project(new[] { "pump1" }, Dev("a", "pump1", "Start"), Dev("read", "pump1", "Read")));
        await h.StartAsync();
        var run = await h.WaitEndAsync();
        await rig.FlushAsync();
        var d = (await rig.Writer.Store.DetailAsync(run.RunId, CancellationToken.None))!;

        var options = new ReportRequest("excel", RawData: true, Watermark: "仅供内部使用");
        var report = new ReportDto("r1", h.Time.GetLocalNow(), "张伟", "", options, d, Array.Empty<TagHistoryDto>(), Array.Empty<AuditEntryDto>());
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
