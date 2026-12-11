using DevicePlugins.Devices;
using MaxChemical.Contracts;
using MaxChemical.Runtime.Core.Alarms;
using MaxChemical.Runtime.Core.Audit;
using MaxChemical.Runtime.Core.Devices;
using MaxChemical.Runtime.Core.Flows;
using MaxChemical.Runtime.Core.History;
using MaxChemical.Runtime.Core.Materials;
using MaxChemical.Runtime.Core.Projects;
using MaxChemical.Runtime.Core.Queue;
using MaxChemical.Runtime.Core.Tags;
using MaxChemical.Runtime.Tests.Support;
using Microsoft.Extensions.Logging.Abstractions;
using static MaxChemical.Runtime.Tests.Support.Mcp;

namespace MaxChemical.Runtime.Tests;

/// <summary>排队（一个做完自动部署、开始下一个；出错停下或跳过）和原料（按流量扣、读数、补料、提醒线）。</summary>
public class QueueMaterialTests
{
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

    private sealed class Rig : IAsyncDisposable
    {
        public Rig()
        {
            H = new Harness();
            H.Devices.Add("pump1").Command("Start").Command("Stop")
                .Command("Fail", _ => throw new InvalidOperationException("泵报错"));
            Alarms = new AlarmService(H.Tags, new NoDevices(), H.Runtime, H.Time,
                new TestOptions<AlarmOptions>(new AlarmOptions { File = Path.Combine(H.Dir, "alarms.json"), RulesFile = Path.Combine(H.Dir, "rules.json") }), NullLogger<AlarmService>.Instance);
            Audit = new AuditLog(H.Time, new TestOptions<AuditOptions>(new AuditOptions { Folder = Path.Combine(H.Dir, "audit") }), NullLogger<AuditLog>.Instance);
            Projects = new ProjectStore(new TestOptions<ProjectOptions>(new ProjectOptions { Folder = Path.Combine(H.Dir, "projects") }), NullLogger<ProjectStore>.Instance);
            var reviews = new FlowReviewStore(Projects, H.Time, NullLogger<FlowReviewStore>.Instance);
            Deployer = new ProjectDeployer(Projects, reviews, H.Runtime, new TestOptions<DeviceHostOptions>(new DeviceHostOptions { Simulation = true })) { LoadDevices = false };
            var hopts = new HistoryOptions { LocalFile = Path.Combine(H.Dir, "history.db"), SpoolFolder = Path.Combine(H.Dir, "spool") };
            var writer = new HistoryWriter(Microsoft.Extensions.Options.Options.Create(hopts), Alarms, H.Time, NullLogger<HistoryWriter>.Instance);
            var recorder = new HistoryRecorder(H.Runtime, H.Tags, Alarms, writer, H.Time, Microsoft.Extensions.Options.Options.Create(hopts), NullLogger<HistoryRecorder>.Instance);
            Writer = writer;
            QueueOptions = new RunQueueOptions { File = Path.Combine(H.Dir, "queue.json") };
            Queue = NewQueue(writer, recorder);
            NewQueueAgain = () => NewQueue(writer, recorder);
            Materials = NewMaterials();
        }

        private RunQueueService NewQueue(HistoryWriter w, HistoryRecorder r) =>
            new(H.Runtime, Deployer, Projects, w, r, Alarms, Audit, H.Time, new TestOptions<RunQueueOptions>(QueueOptions), NullLogger<RunQueueService>.Instance);

        public MaterialService NewMaterials() => new(H.Tags, Alarms, H.Runtime, H.Time,
            new TestOptions<MaterialOptions>(new MaterialOptions { File = Path.Combine(H.Dir, "materials.json"), LogFile = Path.Combine(H.Dir, "material-log.jsonl") }),
            NullLogger<MaterialService>.Instance);

        public Harness H { get; }
        public HistoryWriter Writer { get; }
        public AlarmService Alarms { get; }
        public AuditLog Audit { get; }
        public ProjectStore Projects { get; }
        public ProjectDeployer Deployer { get; }
        public RunQueueOptions QueueOptions { get; }
        public RunQueueService Queue { get; set; }
        public Func<RunQueueService> NewQueueAgain { get; }
        public MaterialService Materials { get; set; }

        public async Task UntilQueue(Func<RunQueueDto, bool> ok, string what)
        {
            var deadline = DateTime.UtcNow.AddSeconds(5);
            while (true)
            {
                await Queue.TickAsync(CancellationToken.None);
                if (ok(Queue.Get())) return;
                if (DateTime.UtcNow > deadline) throw new TimeoutException("等不到：" + what);
                await Task.Delay(10);
            }
        }

        public ValueTask DisposeAsync() => H.DisposeAsync();
    }

    [Fact]
    public async Task Queue_runs_one_after_another_and_stops_on_error()
    {
        await using var rig = new Rig();
        rig.Projects.Save("ok", Project(new[] { "pump1" }, Dev("a", "pump1", "Start")));
        rig.Projects.Save("bad", Project(new[] { "pump1" }, Dev("a", "pump1", "Fail")));
        rig.Queue.Add("ok", null, 2, "李娜");
        rig.Queue.Add("bad", null, 1, "李娜");
        rig.Queue.Add("ok", "最后一个", 1, "李娜");
        Assert.Throws<FlowRuntimeException>(() => rig.Queue.Add("nope", null, 1, "李娜"));
        Assert.Equal(4, rig.Queue.Get().Items.Count);

        await rig.Queue.TickAsync(CancellationToken.None);
        Assert.Equal("Waiting", rig.Queue.Get().Items[0].Status);    // 没开始队列：不动

        rig.Queue.Start("李娜");
        await rig.UntilQueue(q => q.Items[2].Status is "Failed", "第 3 个出错");
        var q = rig.Queue.Get();
        Assert.Equal(new[] { "Done", "Done", "Failed", "Waiting" }, q.Items.Select(i => i.Status));
        Assert.False(q.On);                                           // 默认出错停下队列
        Assert.Contains("没做完", q.Held);
        Assert.Contains(rig.Alarms.Active(), a => a.Key == "queue:held");
        Assert.NotEqual(q.Items[0].RunId, q.Items[1].RunId);

        // 换成跳过：再开始，最后一个接着做
        rig.Queue.Settings("skip", null);
        rig.Queue.Start("李娜");
        await rig.UntilQueue(x => x.Items[3].Status == "Done", "最后一个做完");
        Assert.False(rig.Queue.Get().On);                             // 都做完了：关上
        Assert.Equal(3, rig.Queue.ClearFinished() - 1);               // 做完 3 个 + 出错 1 个
        Assert.Empty(rig.Queue.Get().Items);
    }

    [Fact]
    public async Task Items_that_do_not_wait_run_alongside_and_the_schedule_shows_it()
    {
        await using var rig = new Rig();
        rig.H.Devices.Add("pump2").Command("Start");
        rig.Projects.Save("a", Project(new[] { "pump1" }, Dev("a", "pump1", "Start"), Wait("w", 1, "Hours")));
        rig.Projects.Save("b", Project(new[] { "pump2" }, Dev("b", "pump2", "Start"), Wait("w", 1, "Hours")));
        rig.Projects.Save("c", Project(new[] { "pump1" }, Dev("c", "pump1", "Start")));
        rig.Queue.Add("a", null, 1, "李娜");
        rig.Queue.Add("b", null, 1, "李娜");
        rig.Queue.Add("c", null, 1, "李娜");
        var items = rig.Queue.Get().Items;
        rig.Queue.SetAfterPrevious(items[1].Id, false);   // b 不等 a 做完

        var planner = new MaxChemical.Runtime.Core.Schedule.SchedulePlanner(rig.H.Runtime, rig.Queue, rig.Deployer, rig.Writer, rig.H.Time,
            new TestOptions<FlowOptions>(rig.H.Options), NullLogger<MaxChemical.Runtime.Core.Schedule.SchedulePlanner>.Instance);
        var plan = await planner.PlanAsync(CancellationToken.None);
        Assert.StartsWith("OR-Tools CP-SAT", plan.Solver);
        var ja = plan.Jobs.Single(j => j.QueueItemId == items[0].Id);
        var jb = plan.Jobs.Single(j => j.QueueItemId == items[1].Id);
        var jc = plan.Jobs.Single(j => j.QueueItemId == items[2].Id);
        Assert.Equal(ja.Start, jb.Start);           // 设备不冲突、不等：一起开始
        Assert.True(jc.Start >= ja.End);            // c 等前面做完（也要 pump1）
        Assert.Contains(plan.Bars, x => x.DeviceId == "pump1" && x.JobKey == ja.Key);

        rig.Queue.Start("李娜");
        await rig.UntilQueue(q => q.Items[0].Status == "Running" && q.Items[1].Status == "Running", "a、b 一起跑");
        Assert.Equal("Waiting", rig.Queue.Get().Items[2].Status);
        Assert.Equal(2, rig.H.Runtime.Active().Count);

        plan = await planner.PlanAsync(CancellationToken.None);
        Assert.Equal(2, plan.Jobs.Count(j => j.Kind == "run"));
        Assert.Contains(plan.Jobs, j => j.QueueItemId == items[2].Id && j.State == "planned");
        Assert.Throws<FlowRuntimeException>(() => rig.Queue.SetAfterPrevious(items[0].Id, false));   // 开始了的不能改
    }

    [Fact]
    public async Task Check_before_adding_warns_about_devices_in_use_but_does_not_block()
    {
        await using var rig = new Rig();
        rig.H.Devices.Add("pump2").Command("Start");
        rig.Projects.Save("a", Project(new[] { "pump1" }, Dev("a", "pump1", "Start"), Wait("w", 1, "Hours")));
        rig.Projects.Save("b", Project(new[] { "pump2" }, Dev("b", "pump2", "Start"), Wait("w", 1, "Hours")));
        rig.Projects.Save("c", Project(new[] { "pump1" }, Dev("c", "pump1", "Start")));
        Assert.Empty(rig.Queue.Check("c").Warnings);                 // 没人在跑、没排着的：没冲突
        Assert.Single(rig.Queue.Check("c").Devices);
        Assert.Throws<FlowRuntimeException>(() => rig.Queue.Check("nope"));

        rig.Queue.Add("a", null, 1, "李娜");
        rig.Queue.Add("b", null, 1, "李娜");
        rig.Queue.SetAfterPrevious(rig.Queue.Get().Items[1].Id, false);   // b 能和别的同时跑
        Assert.Empty(rig.Queue.Check("c").Warnings);                 // c 用 pump1，b 用 pump2：不抢
        Assert.Contains(rig.Queue.Check("b").Warnings, w => w.Contains("不会同时跑"));   // 再加一个 b：和排着的 b 抢 pump2

        rig.Queue.Start("李娜");
        await rig.UntilQueue(q => q.Items[0].Status == "Running" && q.Items[1].Status == "Running", "a、b 一起跑");
        Assert.Contains(rig.Queue.Check("c").Warnings, w => w.Contains("占着"));   // pump1 被 a 占着：提醒，要等
        rig.Queue.Add("c", null, 1, "李娜");                          // 只提醒，照样能加
        Assert.Equal(3, rig.Queue.Get().Items.Count);
    }

    [Fact]
    public async Task Queue_rinses_between_runs_and_holds_if_rinse_fails()
    {
        await using var rig = new Rig();
        rig.Projects.Save("ok", Project(new[] { "pump1" }, Dev("a", "pump1", "Start")));
        rig.Projects.Save("rinse", Project(new[] { "pump1" }, Dev("a", "pump1", "Stop")));
        rig.Projects.Save("bad", Project(new[] { "pump1" }, Dev("a", "pump1", "Fail")));
        Assert.Throws<FlowRuntimeException>(() => rig.Queue.Settings(null, null, "nope"));
        rig.Queue.Settings("skip", null, "rinse");
        Assert.Equal("rinse", rig.Queue.Get().RinseProjectId);
        rig.Queue.Add("ok", null, 2, "李娜");

        // 第一个之前不冲洗（队列里还没跑过）；两个之间冲洗一次
        Assert.False(rig.Queue.Get().NeedsRinse);
        rig.Queue.Start("李娜");
        await rig.UntilQueue(q => !q.On, "都做完");
        var q = rig.Queue.Get();
        Assert.Equal(new[] { ("run", "Done"), ("rinse", "Done"), ("run", "Done") }, q.Items.Select(i => (i.Kind, i.Status)));
        Assert.Equal("rinse", q.Items[1].ProjectId);

        // 清掉做完的也记得：上一个跑过还没冲洗，下一批第一个之前先冲洗
        Assert.True(rig.Queue.Get().NeedsRinse);
        rig.Queue.ClearFinished();
        Assert.True(rig.Queue.Get().NeedsRinse);
        // 冲洗没做完：就算「出问题时跳过」也停下队列；再开始时先重新冲洗
        rig.Queue.Settings(null, null, "bad");
        rig.Queue.Add("ok", null, 2, "李娜");
        rig.Queue.Start("李娜");
        await rig.UntilQueue(x => !x.On, "冲洗出错停下");
        q = rig.Queue.Get();
        Assert.Equal(new[] { ("rinse", "Failed"), ("run", "Waiting"), ("run", "Waiting") }, q.Items.Select(i => (i.Kind, i.Status)));
        Assert.Contains("冲洗管路", q.Held);
        rig.Queue.Settings(null, null, "rinse");
        rig.Queue.Start("李娜");
        await rig.UntilQueue(x => !x.On, "重新冲洗以后做完");
        Assert.Equal(new[] { ("rinse", "Failed"), ("rinse", "Done"), ("run", "Done"), ("rinse", "Done"), ("run", "Done") }, rig.Queue.Get().Items.Select(i => (i.Kind, i.Status)));

        // 不冲洗
        rig.Queue.Settings(null, null, "");
        Assert.Null(rig.Queue.Get().RinseProjectId);
    }

    [Fact]
    public async Task Queue_pause_after_current_reorder_and_restart_holds()
    {
        await using var rig = new Rig();
        rig.Projects.Save("ok", Project(new[] { "pump1" }, Dev("a", "pump1", "Start")));
        var added = rig.Queue.Add("ok", null, 3, "李娜");
        rig.Queue.Reorder(new[] { added[2].Id, added[0].Id, added[1].Id });
        Assert.Equal(added[2].Id, rig.Queue.Get().Items[0].Id);
        Assert.Throws<FlowRuntimeException>(() => rig.Queue.Reorder(new[] { added[0].Id }));   // 少了：不让排

        rig.Queue.Settings(null, true);
        rig.Queue.Start("李娜");
        await rig.UntilQueue(x => !x.On, "做完一个就停");
        Assert.Equal(new[] { "Done", "Waiting", "Waiting" }, rig.Queue.Get().Items.Select(i => i.Status));
        Assert.False(rig.Queue.Get().PauseAfterCurrent);

        // 假装重启前队列开着、第 2 个正在部署
        var json = File.ReadAllText(rig.QueueOptions.File).Replace("\"on\": false", "\"on\": true");
        var at = json.IndexOf("\"status\": \"Waiting\"", StringComparison.Ordinal);
        File.WriteAllText(rig.QueueOptions.File, json[..at] + "\"status\": \"Starting\"" + json[(at + "\"status\": \"Waiting\"".Length)..]);
        rig.Queue = rig.NewQueueAgain();                              // 重启：开着的队列先停下
        Assert.Equal(new[] { "Done", "Failed", "Waiting" }, rig.Queue.Get().Items.Select(i => i.Status));   // 重启时在部署的：不重跑，交给人看
        Assert.False(rig.Queue.Get().On);
        Assert.Contains("重启", rig.Queue.Get().Held);
    }

    private static MaterialDto Liquid(string track = "flow", string? tag = "pump1.Flow") =>
        new("", "B 液", "solution", 1.2, "M", "甲醇", "pump1", "2 口", "2 L 瓶", 400, 2000, "mL", 500, track, tag, "B-1207", "李娜", "2026-12-30", new[] { "易燃", "乱写的" });

    /// <summary>排着的流程要用多少原料：流程里给泵设的流量 × 这个流量维持多久；够不够跑完整个队列、第几个会不够。</summary>
    [Fact]
    public async Task Queue_material_needs_come_from_flow_rate_times_time()
    {
        await using var rig = new Rig();
        static Task<DeviceParameters> Ok(DeviceParameters _) => Task.FromResult(FakeDevice.Output());
        rig.H.Devices.Add("pump2").Command("SetFlow", Ok, "flow").Command("Stop").Command("SetFlow1", Ok, "flow").Command("SetFlow2", Ok, "flow").Command("设置停留时间", Ok, "flow");
        DeviceCommandDto? Lookup(string device, string command) => command.StartsWith("SetFlow", StringComparison.Ordinal) || command == "设置停留时间"
            ? new DeviceCommandDto(command, "", new[] { new CommandParameterDto("flow", "流量", "number", "0", 0, 100, 2, "mL/min", Array.Empty<string>()) }, Array.Empty<CommandParameterDto>())
            : new DeviceCommandDto(command, "", Array.Empty<CommandParameterDto>(), Array.Empty<CommandParameterDto>());
        FlowDefinition Flow(params Dictionary<string, object?>[] nodes) => rig.H.Runtime.Probe(ProjectArchive.Parse(Project(new[] { "pump2" }, nodes)))!;
        var one = new FlowVolumes.Key("pump2", null);

        // 6 mL/min 走 10 min，停了以后再等的 5 min 不算
        var v = FlowVolumes.Estimate(Flow(Dev("a", "pump2", "SetFlow", new() { ["flow"] = "6" }), Wait("w", 10, "Minutes"), Dev("s", "pump2", "Stop"), Wait("w2", 5, "Minutes")), Lookup);
        Assert.Equal(60, v[one].Ml, 6);
        Assert.False(v[one].Rough);
        // 中途改流量；没写「停」的，流程走完就算停
        v = FlowVolumes.Estimate(Flow(Dev("a", "pump2", "SetFlow", new() { ["flow"] = "6" }), Wait("w", 60), Dev("b", "pump2", "SetFlow", new() { ["flow"] = "3" }), Wait("w2", 2, "Minutes")), Lookup);
        Assert.Equal(6 + 6, v[one].Ml, 6);
        // 带「停」字但其实在设流量的命令不当成停
        v = FlowVolumes.Estimate(Flow(Dev("a", "pump2", "设置停留时间", new() { ["flow"] = "6" }), Wait("w", 60)), Lookup);
        Assert.Equal(6, v[one].Ml, 6);
        // 重复 2 遍、每遍 3 mL/min 走 1 min
        v = FlowVolumes.Estimate(Flow(Logic("l", "Loop", new() { ["LoopType"] = "FixedCount", ["LoopCount"] = "2", ["WaitTime"] = 0 },
            Dev("a", "pump2", "SetFlow", new() { ["flow"] = "3" }).Exec("LoopChildIndex", 0), Wait("w", 60).Exec("LoopChildIndex", 1), Dev("s", "pump2", "Stop").Exec("LoopChildIndex", 2))), Lookup);
        Assert.Equal(6, v[one].Ml, 6);
        Assert.False(v[one].Rough);
        // 等条件的不知道多久：按 5 min，标成粗估
        v = FlowVolumes.Estimate(Flow(Dev("a", "pump2", "SetFlow", new() { ["flow"] = "6" }),
            Logic("c", "Wait", new() { ["WaitTime"] = 0, ["ConditionLeftVariable"] = "$x", ["ConditionOperator"] = ">", ["ConditionRightValue"] = "1" })), Lookup);
        Assert.Equal(30, v[one].Ml, 6);
        Assert.True(v[one].Rough);
        // 流量写的是变量：算不出，说是哪一步
        v = FlowVolumes.Estimate(Flow(Dev("a", "pump2", "SetFlow", new() { ["flow"] = "${rate}" }), Wait("w", 60)), Lookup);
        Assert.Contains("不是一个数", v[one].Why);
        // 两路：按名字里的数字分开；原料的读数叫 Flow2 就是第 2 路
        v = FlowVolumes.Estimate(Flow(Dev("a", "pump2", "SetFlow1", new() { ["flow"] = "1" }), Dev("b", "pump2", "SetFlow2", new() { ["flow"] = "4" }), Wait("w", 60)), Lookup);
        Assert.Equal((1.0, 4.0), (Math.Round(v[new FlowVolumes.Key("pump2", 1)].Ml, 6), Math.Round(v[new FlowVolumes.Key("pump2", 2)].Ml, 6)));
        var second = Liquid(tag: "pump2.Flow2") with { DeviceId = "pump2" };
        Assert.Equal(4, FlowVolumes.For(second, null, v).Ml, 6);
        Assert.Contains("对不上", FlowVolumes.For(Liquid(tag: "pump2.Flow") with { DeviceId = "pump2" }, null, v).Why);
        // 只设了第 1 路：装在第 2 路上的原料这个流程不用，不能把第 1 路的量算到它头上
        v = FlowVolumes.Estimate(Flow(Dev("a", "pump2", "SetFlow1", new() { ["flow"] = "1" }), Wait("w", 60)), Lookup);
        Assert.Equal(0, FlowVolumes.For(second, null, v).Ml);
        Assert.Null(FlowVolumes.For(second, null, v).Why);
        // 不等的那一路主流程不等它，但它照样在用料：6 mL/min 走 10 min
        v = FlowVolumes.Estimate(Flow(Logic("p", "Parallel", new() { ["WaitStrategy"] = "NoWait", ["MaxParallelCount"] = 2 },
            Dev("a", "pump2", "SetFlow", new() { ["flow"] = "6" }).Exec("BranchIndex", 0), Wait("w", 10, "Minutes").Exec("BranchIndex", 0))), Lookup);
        Assert.Equal(60, v[one].Ml, 6);
        // 「如果」两支：留用得多的那一支（不是时间长的那一支）
        v = FlowVolumes.Estimate(Flow(Logic("i", "If", new() { ["LeftOperand"] = "$x", ["Operator"] = ">", ["RightOperand"] = "1" },
            Wait("t", 30, "Minutes").Exec("BranchType", "True"),
            Dev("a", "pump2", "SetFlow", new() { ["flow"] = "6" }).Exec("BranchType", "False"), Wait("f", 60).Exec("BranchType", "False"), Dev("s", "pump2", "Stop").Exec("BranchType", "False"))), Lookup);
        Assert.Equal(6, v[one].Ml, 6);
        Assert.True(v[one].Rough);
        // 读不到命令说明的：算不出，不能当成不用
        v = FlowVolumes.Estimate(Flow(Dev("a", "pump2", "SetFlow", new() { ["flow"] = "6" }), Wait("w", 60)), (_, _) => null);
        Assert.Contains("读不到", FlowVolumes.For(Liquid(tag: "pump2.Flow") with { DeviceId = "pump2" }, null, v).Why);
        Assert.Equal(0, FlowVolumes.For(Liquid(), null, v).Ml);   // 装在 pump1 上的：这个流程不用它

        // 队列：一个流程 60 mL，排 3 个要 180；瓶里 150 → 第 3 个会不够
        rig.Projects.Save("feed", Project(new[] { "pump2" }, Dev("a", "pump2", "SetFlow", new() { ["flow"] = "6" }), Wait("w", 10, "Minutes"), Dev("s", "pump2", "Stop")));
        rig.Projects.Save("dry", Project(new[] { "pump1" }, Dev("a", "pump1", "Start"), Wait("w", 1)));
        var m = rig.Materials.Save(Liquid(tag: "pump2.Flow") with { DeviceId = "pump2", Amount = 150 }, "李娜");
        var needs = new MaterialNeedService(rig.Materials, rig.Queue, rig.Deployer, rig.H.Runtime, null, rig.H.Tags, rig.H.Time, NullLogger<MaterialNeedService>.Instance) { CommandLookup = Lookup };
        Assert.Empty(needs.Get().Items);
        Assert.True(needs.Get().Materials.Single().Enough);
        rig.Queue.Add("feed", null, 2, "李娜");
        rig.Queue.Add("dry", null, 1, "李娜");
        rig.Queue.Add("feed", null, 1, "李娜");
        var got = needs.Get();
        Assert.Equal(4, got.Waiting);
        Assert.Equal(new double?[] { 60, 60, null, 60 }, got.Items.Select(i => i.Needs.SingleOrDefault()?.Amount));
        var look = got.Materials.Single();
        Assert.Equal((m.Id, 150.0, 180.0, false, 4, false), (look.MaterialId, look.Have, look.Need, look.Enough, look.ShortAtIndex!.Value, look.Rough));
        Assert.Equal(got.Items[3].ItemId, look.ShortAtItemId);
        // 补了料就够了
        rig.Materials.Refill(m.Id, new RefillMaterialRequest(100, null, false, null, null, null), "王磊");
        Assert.True(needs.Get().Materials.Single().Enough);
    }

    [Fact]
    public async Task Materials_count_down_by_flow_log_runs_and_refill()
    {
        await using var rig = new Rig();
        var m = rig.Materials.Save(Liquid(), "李娜");
        Assert.Equal("M-0001", m.Id);
        Assert.Equal(new[] { "易燃" }, m.Hazards);
        Assert.Throws<FlowRuntimeException>(() => rig.Materials.Save(Liquid() with { Unit = "g" }, "李娜"));   // 按流量扣要 mL
        Assert.Throws<FlowRuntimeException>(() => rig.Materials.Save(Liquid(tag: "other.Flow"), "李娜"));    // 读数要是那台设备的

        var meta = new TagMeta("pump1", "Flow", "mL/min");
        rig.H.Tags.Write("pump1.Flow", 6.0, rig.H.Time.GetLocalNow(), TagQuality.Good, meta);
        rig.Materials.Tick();
        rig.H.Time.Advance(TimeSpan.FromSeconds(2)); rig.H.Tags.Write("pump1.Flow", 6.0, rig.H.Time.GetLocalNow(), TagQuality.Good, meta);
        rig.Materials.Tick();
        Assert.Equal(399.8, rig.Materials.Get().Items[0].Amount, 6);  // 6 mL/min × 2 s = 0.2 mL
        rig.Materials.Save(Liquid() with { Id = "M-0001", LowAt = 600 }, "李娜");   // 改资料：带着打开时的 400，不能把扣掉的加回去
        Assert.Equal(399.8, rig.Materials.Get().Items[0].Amount, 6);
        Assert.DoesNotContain(rig.Materials.Log("M-0001"), e => e.Kind == "set");

        // 读数旧了：那段不扣，界面上写着
        rig.H.Time.Advance(TimeSpan.FromSeconds(2)); rig.H.Tags.Write("pump1.Flow", 6.0, rig.H.Time.GetLocalNow(), TagQuality.Stale, meta);
        rig.Materials.Tick();
        Assert.Equal(399.8, rig.Materials.Get().Items[0].Amount, 6);
        Assert.Contains("旧了", rig.Materials.Get().Items[0].TrackProblem);

        // 低于提醒线报警，补料后恢复
        Assert.Contains(rig.Alarms.Active(), a => a.Key == MaterialService.AlarmKey("M-0001"));
        Assert.Throws<FlowRuntimeException>(() => rig.Materials.Refill("M-0001", new RefillMaterialRequest(1000, null, true, null, null, null), "王磊"));   // 新的一批要批号
        Assert.Throws<FlowRuntimeException>(() => rig.Materials.Refill("M-0001", new RefillMaterialRequest(5000, null, false, null, null, null), "王磊"));  // 超过容器
        var after = rig.Materials.Refill("M-0001", new RefillMaterialRequest(1000, null, true, "B-1209", "2027-01-05", null), "王磊");
        Assert.Equal(1399.8, after.Amount, 6);
        Assert.Equal("B-1209", after.Batch);
        Assert.Equal("2027-01-05", after.Expiry);
        Assert.DoesNotContain(rig.Alarms.Active(), a => a.Key == MaterialService.AlarmKey("M-0001") && a.State is AlarmState.ActiveUnacked or AlarmState.ActiveAcked);

        // 运行期间扣的记成这次运行用了多少
        rig.Projects.Save("ok", Project(new[] { "pump1" }, Wait("w", 60)));
        await rig.Deployer.DeployAsync("ok", false, CancellationToken.None);
        var run = await rig.H.StartAsync();
        rig.Materials.Tick();
        rig.H.Time.Advance(TimeSpan.FromSeconds(5)); rig.H.Tags.Write("pump1.Flow", 12.0, rig.H.Time.GetLocalNow(), TagQuality.Good, meta);
        rig.Materials.Tick();
        await rig.H.Runtime.StopAsync(run.RunId);
        await rig.H.WaitEndAsync();
        rig.Materials.Tick();
        var log = rig.Materials.Log("M-0001");
        var used = Assert.Single(log, e => e.Kind == "used");
        Assert.Equal(run.RunId, used.RunId);
        Assert.Equal(-1.0, used.Amount!.Value, 6);                    // 12 mL/min × 5 s
        Assert.Contains(log, e => e.Kind == "refill" && e.Batch == "B-1209" && e.By == "王磊");

        // 读数类：直接用读数，不能手填
        var gas = rig.Materials.Save(new MaterialDto("", "N₂", "gas", null, null, null, "pump1", "背压阀前", "40 L 钢瓶", 0, 15, "MPa", 2, "reading", "pump1.P", null, null, null, Array.Empty<string>()), "李娜");
        rig.H.Tags.Write("pump1.P", 9.2, rig.H.Time.GetLocalNow(), TagQuality.Good, new TagMeta("pump1", "P", "MPa"));
        rig.Materials.Tick();
        Assert.Equal(9.2, rig.Materials.Get().Items.First(x => x.Id == gas.Id).Amount);
        Assert.Throws<FlowRuntimeException>(() => rig.Materials.Refill(gas.Id, new RefillMaterialRequest(1, null, false, null, null, null), "王磊"));

        // 重启以后还在
        rig.Materials = rig.NewMaterials();
        Assert.Equal(2, rig.Materials.Get().Items.Count);
        Assert.Equal("M-0003", rig.Materials.Save(Liquid() with { Batch = "B-2" }, "李娜").Id);
    }
}
