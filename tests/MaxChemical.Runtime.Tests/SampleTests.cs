using MaxChemical.Contracts;
using MaxChemical.Runtime.Core.Flows;
using MaxChemical.Runtime.Core.Samples;
using MaxChemical.Runtime.Tests.Support;
using Microsoft.Extensions.Logging.Abstractions;
using static MaxChemical.Runtime.Tests.Support.Mcp;

namespace MaxChemical.Runtime.Tests;

/// <summary>资源调度第 5 批：样品和位置、流程里的「样品」。</summary>
public class SampleTests
{
    private static SampleService New(Harness h) => new(h.Runtime, h.Time,
        new TestOptions<SampleOptions>(new SampleOptions { File = Path.Combine(h.Dir, "samples.json"), LogFile = Path.Combine(h.Dir, "sample-log.jsonl") }),
        NullLogger<SampleService>.Instance);

    private static (SampleLocationDto Rack, SampleLocationDto Port, SampleLocationDto Qc) Places(SampleService s)
    {
        var rack = s.SaveLocation(new SampleLocationDto("", "L-A", "样品架 A", "rack", 2, 3), "李娜");
        var port = s.SaveLocation(new SampleLocationDto("", "L-R1", "1 号釜取样口", "spot", Capacity: 1, DeviceId: "pump1"), "李娜");
        var qc = s.SaveLocation(new SampleLocationDto("", "", "送检", "spot", Out: true), "李娜");
        return (rack, port, qc);
    }

    [Fact]
    public async Task Racks_hold_one_per_slot_and_scans_find_samples_locations_and_slots()
    {
        await using var h = new Harness();
        var s = New(h);
        var (rack, port, qc) = Places(s);
        Assert.Equal("L-0003", qc.Code);   // 没写码用编号
        Assert.Contains("码是", Assert.Throws<FlowRuntimeException>(() => s.SaveLocation(new SampleLocationDto("", "l-a", "重复", "spot"), "李娜")).Message);
        Assert.Contains("行 1–", Assert.Throws<FlowRuntimeException>(() => s.SaveLocation(new SampleLocationDto("", "", "太大", "rack", 30, 3), "李娜")).Message);

        // 不写码：S-月日-序号；架子不写格子放第一个空格
        var a = s.Register(new RegisterSampleRequest(null, "2 mL 样品瓶", "标准品", rack.Id, null, null), "李娜");
        Assert.Matches(@"^S-\d{4}-001$", a.Id);
        Assert.Equal("A1", a.Slot);
        var b = s.Register(new RegisterSampleRequest("HPLC-778", "2 mL 样品瓶", "空白", rack.Id, "a2", null), "李娜");
        Assert.Equal("A2", b.Slot);
        Assert.Contains("已经放着", Assert.Throws<FlowRuntimeException>(() => s.Register(new RegisterSampleRequest(null, "瓶", "x", rack.Id, "A2", null), "李娜")).Message);
        Assert.Contains("没有格子", Assert.Throws<FlowRuntimeException>(() => s.Register(new RegisterSampleRequest(null, "瓶", "x", rack.Id, "C1", null), "李娜")).Message);
        Assert.Contains("已经有样品", Assert.Throws<FlowRuntimeException>(() => s.Register(new RegisterSampleRequest("hplc-778", "瓶", "x", null, null, null), "李娜")).Message);

        // 取样口最多 1 个
        s.Move(a.Id, new MoveSampleRequest(port.Id, null, null), "王工");
        Assert.Contains("满了", Assert.Throws<FlowRuntimeException>(() => s.Move(b.Id, new MoveSampleRequest(port.Code, null, null), "王工")).Message);
        // a 走了，A1 空出来
        var c = s.Register(new RegisterSampleRequest(null, "瓶", "x", rack.Id, null, null), "李娜");
        Assert.Equal("A1", c.Slot);
        Assert.EndsWith("-002", c.Id);

        // 扫码
        Assert.Equal("sample", s.Scan("hplc-778").Kind);
        Assert.Equal("location", s.Scan("L-R1").Kind);
        var slot = s.Scan("L-A-b3");
        Assert.Equal(("slot", "B3"), (slot.Kind, slot.Slot));
        Assert.Equal("unknown", s.Scan("L-A-D9").Kind);

        // 用完了不占地方；有样品的位置删不了、不能改小
        s.Used(a.Id, "王工", null);
        s.Move(b.Id, new MoveSampleRequest(port.Id, null, null), "王工");
        Assert.Contains("先移走", Assert.Throws<FlowRuntimeException>(() => s.DeleteLocation(port.Id)).Message);
        s.Move(c.Id, new MoveSampleRequest(rack.Id, "B3", null), "王工");
        Assert.Contains("改小", Assert.Throws<FlowRuntimeException>(() => s.SaveLocation(rack with { Rows = 1 }, "李娜")).Message);

        // 码不能和格子码混：扫的时候分不清
        Assert.Contains("分不清", Assert.Throws<FlowRuntimeException>(() => s.Register(new RegisterSampleRequest("L-A-A1", "瓶", "x", null, null, null), "李娜")).Message);
        Assert.Contains("分不清", Assert.Throws<FlowRuntimeException>(() => s.SaveLocation(new SampleLocationDto("", "L-A-B2", "另一个", "spot"), "李娜")).Message);

        var log = s.Log(b.Id);
        Assert.Equal(new[] { "move", "create" }, log.Select(e => e.What));
        Assert.Equal(("王工", port.Id), (log[0].By, log[0].ToLocationId));

        // 重新读文件还在
        var again = New(h).Get();
        Assert.Equal(3, again.Locations.Count);
        Assert.Equal("used", again.Samples.Single(x => x.Id == a.Id).State);
    }

    /// <summary>孔板分孔：板还是一个样品，孔里是什么一个一个记（可以写从哪个样品分进来的），能清掉，重新打开还在。</summary>
    [Fact]
    public async Task Plates_record_what_is_in_each_well()
    {
        await using var h = new Harness();
        var s = New(h);
        var (rack, _, _) = Places(s);
        var vial = s.Register(new RegisterSampleRequest("V-1", "2 mL 样品瓶", "粗品 第 3 次", rack.Id, null, null), "李娜");
        var plate = s.Register(new RegisterSampleRequest("P-1", "96 孔板", "筛选板", rack.Id, null, null, 8, 12), "李娜");
        Assert.Equal((8, 12), (plate.PlateRows, plate.PlateCols));
        Assert.Contains("26 行", Assert.Throws<FlowRuntimeException>(() => s.Register(new RegisterSampleRequest(null, "板", "x", null, null, null, 30, 12), "李娜")).Message);

        // 不是孔板的不分孔；孔要在板里
        Assert.Contains("不是孔板", Assert.Throws<FlowRuntimeException>(() => s.FillWells(vial.Id, new FillWellsRequest(new[] { "A1" }, "x", null, null), "李娜")).Message);
        Assert.Contains("没有「I1」", Assert.Throws<FlowRuntimeException>(() => s.FillWells("P-1", new FillWellsRequest(new[] { "I1" }, "x", null, null), "李娜")).Message);
        Assert.Contains("没有「A13」", Assert.Throws<FlowRuntimeException>(() => s.FillWells("P-1", new FillWellsRequest(new[] { "A13" }, "x", null, null), "李娜")).Message);
        Assert.Contains("先选孔", Assert.Throws<FlowRuntimeException>(() => s.FillWells("P-1", new FillWellsRequest(Array.Empty<string>(), "x", null, null), "李娜")).Message);
        Assert.Contains("自己", Assert.Throws<FlowRuntimeException>(() => s.FillWells("P-1", new FillWellsRequest(new[] { "A1" }, null, "p-1", null), "李娜")).Message);

        // 一次记几个孔；从哪个样品分进来的、内容空着用那个样品的
        plate = s.FillWells("p-1", new FillWellsRequest(new[] { "a1", "A02", "A1" }, "空白", null, null), "李娜");
        plate = s.FillWells("P-1", new FillWellsRequest(new[] { "B10", "B2" }, null, "v-1", "各 20 µL"), "王强");
        Assert.Equal(new[] { "A1", "A2", "B2", "B10" }, plate.Wells!.Keys);
        Assert.Equal(("粗品 第 3 次", "V-1", "各 20 µL", "王强"), (plate.Wells["B10"].Content, plate.Wells["B10"].FromSampleId, plate.Wells["B10"].Note, plate.Wells["B10"].By));
        Assert.Null(plate.Wells["A1"].FromSampleId);

        // 清掉；清空的孔再清一次不记
        plate = s.FillWells("P-1", new FillWellsRequest(new[] { "A2" }, null, null, null), "李娜");
        Assert.Equal(3, plate.Wells!.Count);
        s.FillWells("P-1", new FillWellsRequest(new[] { "A2", "H12" }, " ", null, null), "李娜");
        var log = s.Log("P-1");
        Assert.Equal(3, log.Count(e => e.What == "well"));
        Assert.Contains(log, e => e.What == "well" && e.Note == "B10、B2：粗品 第 3 次（从 V-1） · 各 20 µL" && e.By == "王强");
        Assert.Contains(log, e => e.What == "well" && e.Note == "清掉 A2");

        // 板整块移：孔跟着；重新打开还在
        s.Move("P-1", new MoveSampleRequest(rack.Id, "B3", null), "李娜");
        var again = New(h).Get().Samples.Single(x => x.Id == "P-1");
        Assert.Equal(("B3", 8, 12), (again.Slot, again.PlateRows, again.PlateCols));
        Assert.Equal(new[] { "A1", "B2", "B10" }, again.Wells!.Keys);

        // 用完了的不能再记
        s.Used("P-1", "李娜", null);
        Assert.Contains("用完了", Assert.Throws<FlowRuntimeException>(() => s.FillWells("P-1", new FillWellsRequest(new[] { "A1" }, "x", null, null), "李娜")).Message);
    }

    [Fact]
    public async Task Flow_steps_create_wait_move_and_use_samples()
    {
        await using var h = new Harness();
        h.Devices.Add("pump1").Command("Sample");
        var s = New(h);
        var (rack, port, qc) = Places(s);
        Dictionary<string, object?> Step(string id, string action, Dictionary<string, object?> more)
        {
            var p = new Dictionary<string, object?>(more) { ["SampleAction"] = action };
            return Logic(id, "Sample", p);
        }
        var d = await h.DeployAsync(Project(new[] { "pump1" },
            Dev("take", "pump1", "Sample"),
            Step("new", "create", new() { ["LocationId"] = port.Id, ["Container"] = "2 mL 样品瓶", ["Content"] = "反应液 · 取样" }),
            Step("toRack", "move", new() { ["From"] = "new", ["LocationId"] = rack.Id }),
            Step("waitQc", "wait", new() { ["LocationId"] = qc.Id, ["MaxWaitMinutes"] = "30" }),
            Step("done", "used", new() { ["From"] = "new" })));
        Assert.DoesNotContain(d.Diagnostics, x => x.Severity == FlowDiagnosticSeverity.Error);

        var run = await h.StartAsync();
        var ask = await h.WaitInteractionAsync(InteractionKind.SampleWait);
        Assert.Contains("送检", ask.Title);
        var made = s.OfRun(run.RunId).Single();
        Assert.Equal((rack.Id, "A1", "反应液 · 取样", "new"), (made.LocationId, made.Slot, made.Content, made.NodeId));

        // 人把它放到送检：流程往下走，最后记成用完
        s.Move(made.Id, new MoveSampleRequest(qc.Code, null, null), "王工");
        h.Time.Advance(TimeSpan.FromSeconds(1.1));
        var end = await h.WaitEndAsync();
        Assert.Equal(FlowRunState.Completed, end.State);
        Assert.Equal("used", s.OfRun(run.RunId).Single().State);
        Assert.Equal(new[] { "used", "move", "move", "create" }, s.Log(made.Id).Select(e => e.What));

        // 「移到」「用完」要用前面新建样品的那一步
        d = await h.DeployAsync(Project(new[] { "pump1" }, Step("bad", "used", new() { ["From"] = "take" })));
        Assert.Contains(d.Diagnostics, x => x.NodeId == "bad" && x.Message.Contains("新建的"));
        d = await h.DeployAsync(Project(new[] { "pump1" }, Step("w", "wait", new())));
        Assert.Contains(d.Diagnostics, x => x.NodeId == "w" && x.Message.Contains("等哪个位置"));
    }

    [Fact]
    public async Task Waiting_too_long_follows_the_setting()
    {
        await using var h = new Harness();
        h.Devices.Add("pump1").Command("Sample");
        var s = New(h);
        var (_, port, _) = Places(s);
        await h.DeployAsync(Project(new[] { "pump1" },
            Logic("w", "Sample", new() { ["SampleAction"] = "wait", ["LocationId"] = port.Id, ["MaxWaitMinutes"] = "1", ["OnTimeout"] = "continue" }),
            Dev("go", "pump1", "Sample")));
        await h.StartAsync();
        await h.WaitInteractionAsync(InteractionKind.SampleWait);
        h.Time.Advance(TimeSpan.FromMinutes(1.1));
        await Harness.Until(() => h.Devices.Devices["pump1"].Calls.Contains("Sample()"), "等不到接着做");
        Assert.Equal(FlowRunState.Completed, (await h.WaitEndAsync()).State);

        await h.DeployAsync(Project(new[] { "pump1" },
            Logic("w", "Sample", new() { ["SampleAction"] = "wait", ["LocationId"] = port.Id, ["MaxWaitMinutes"] = "1" })));
        var r = await h.StartAsync();
        await h.WaitInteractionAsync(InteractionKind.SampleWait);
        h.Time.Advance(TimeSpan.FromMinutes(1.1));
        await Harness.Until(() => h.Runtime.GetRun(r.RunId)!.State == FlowRunState.Error, "等不到出错");
        Assert.Contains("还没放到", h.Runtime.GetRun(r.RunId)!.Error);
    }

    [Fact]
    public async Task Flow_samples_are_created_once_per_pass_and_waits_ignore_old_samples()
    {
        await using var h = new Harness();
        var s = New(h);
        var (rack, port, _) = Places(s);
        ISampleBook book = s;
        var a = book.Create("run-1", "取样流程", "take", "1", "取样", false, rack.Id, null, null, null);
        var again = book.Create("run-1", "取样流程", "take", "1", "取样", false, rack.Id, null, null, null);   // 断电前做过、检查点没记上
        Assert.Equal(a, again);
        var next = book.Create("run-1", "取样流程", "take", "2/i2/0", "取样", false, rack.Id, null, null, null);   // 下一遍
        Assert.NotEqual(a.Code, next.Code);

        // 取样口上本来就有别人放的样品：这次运行的「等到位」不算
        var old = s.Register(new RegisterSampleRequest(null, "瓶", "以前的", port.Id, null, null), "李娜");
        h.Time.Advance(TimeSpan.FromMinutes(1));
        var since = h.Time.GetLocalNow();
        Assert.False(book.Present(port.Id, null, "run-2", since));
        Assert.True(book.Present(port.Id, null, "run-1", since - TimeSpan.FromMinutes(5)));   // 开始等以前放的也算（等的时候它还在）
        s.Move(old.Id, new MoveSampleRequest(rack.Id, null, null), "王工");
        s.Move(old.Id, new MoveSampleRequest(port.Id, null, null), "王工");   // 开始等以后放上去的算
        Assert.True(book.Present(port.Id, null, "run-2", since));
    }

    [Fact]
    public void Result_files_match_rows_by_sample_code()
    {
        var csv = System.Text.Encoding.UTF8.GetBytes("样品名,收率\nS-1211-0012 inj1,70.1\nS-1211-001 inj1,80.5\nS-1211-002 inj1,91.2\n");
        Assert.Equal(1, MaxChemical.Runtime.Core.Doe.ResultFileReader.Read("hplc.csv", csv, new[] { "收率" }, 7, new[] { "S-1211-001" }).MatchedSample);   // 不会对上 S-1211-0012
        Assert.Null(MaxChemical.Runtime.Core.Doe.ResultFileReader.TrialNumber("S-1211-003"));
        var r = MaxChemical.Runtime.Core.Doe.ResultFileReader.Read("hplc.csv", csv, new[] { "收率" }, 1, new[] { "S-1211-002" });
        Assert.Equal(2, r.MatchedSample);
        Assert.Equal(91.2, r.Found.Single().Value);
    }
}

