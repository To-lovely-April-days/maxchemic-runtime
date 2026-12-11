using DevicePlugins.Devices;
using MaxChemical.Contracts;
using MaxChemical.Runtime.Core.Alarms;
using MaxChemical.Runtime.Core.Audit;
using MaxChemical.Runtime.Core.Devices;
using MaxChemical.Runtime.Core.Flows;
using MaxChemical.Runtime.Core.Interlocks;
using MaxChemical.Runtime.Core.Tags;
using MaxChemical.Runtime.Tests.Support;
using Microsoft.Extensions.Logging.Abstractions;
using static MaxChemical.Runtime.Tests.Support.Mcp;

namespace MaxChemical.Runtime.Tests;

/// <summary>联锁：持续够了才触发、动作、旁路（照样报警、到时间补做）、自动解除 / 现场复位、断线类。</summary>
public class InterlockTests
{
    private sealed class Registry : IDeviceRegistry
    {
        public Dictionary<string, DeviceRuntimeState> States { get; } = new();
        public IReadOnlyList<DeviceDto> GetAll() => States.Keys.Select(k => Get(k)!).ToList();
        public DeviceDto? Get(string id) => States.TryGetValue(id, out var s)
            ? new DeviceDto(id, id == "furnace" ? "高温炉" : id, "T", "C", true, s, "", 0, null, null, null, false, Array.Empty<TagDto>(), Array.Empty<string>())
            : null;
        public bool TryGet(string deviceId, out IDevice device) { device = null!; return false; }
        public Task<IReadOnlyList<string>> LoadAsync(IReadOnlyList<DeviceInstanceConfig> configs, CancellationToken ct) => Task.FromResult<IReadOnlyList<string>>(Array.Empty<string>());
        public Task UnloadAsync(CancellationToken ct) => Task.CompletedTask;
        public IDisposable AcquireRunLease(string owner) => new MemoryStream();
        public event EventHandler? Changed { add { } remove { } }
        public event EventHandler<DeviceStatusChangedDto>? StatusChanged { add { } remove { } }
    }

    private sealed class Safe : ISafeStateRunner
    {
        public List<string> Calls { get; } = new();
        public int FailNext { get; set; }
        public Task<IReadOnlyList<SafeStateResultDto>> EnterSafeStateAsync(SafeStateRequestReason reason, IReadOnlyList<string>? deviceIds, CancellationToken ct)
        {
            if (FailNext > 0) { FailNext--; throw new InvalidOperationException("驱动炸了"); }
            Calls.AddRange(deviceIds ?? Array.Empty<string>());
            return Task.FromResult<IReadOnlyList<SafeStateResultDto>>((deviceIds ?? Array.Empty<string>()).Select(d => new SafeStateResultDto(d, true, "EnterSafeStateAsync", null)).ToList());
        }
    }

    private sealed class Rig : IAsyncDisposable
    {
        public Rig()
        {
            H = new Harness();
            H.Devices.Add("pump1").Command("Start").Command("Stop");
            Registry.States["sic"] = DeviceRuntimeState.Connected;
            Registry.States["furnace"] = DeviceRuntimeState.Connected;
            Alarms = new AlarmService(H.Tags, Registry, H.Runtime, H.Time,
                new TestOptions<AlarmOptions>(new AlarmOptions { File = Path.Combine(H.Dir, "alarms.json"), RulesFile = Path.Combine(H.Dir, "rules.json") }), NullLogger<AlarmService>.Instance);
            Audit = new AuditLog(H.Time, new TestOptions<AuditOptions>(new AuditOptions { Folder = Path.Combine(H.Dir, "audit") }), NullLogger<AuditLog>.Instance);
            Service = New();
        }

        public InterlockService New() => new(H.Tags, Registry, Safe, Alarms, H.Runtime, Audit, H.Time,
            new TestOptions<InterlockOptions>(new InterlockOptions { File = Path.Combine(H.Dir, "il.json"), StateFile = Path.Combine(H.Dir, "il-state.json") }),
            NullLogger<InterlockService>.Instance);

        public Harness H { get; }
        public Registry Registry { get; } = new();
        public Safe Safe { get; } = new();
        public AlarmService Alarms { get; }
        public AuditLog Audit { get; }
        public InterlockService Service { get; set; }

        public void T1(double v) => H.Tags.Write("sic.T1", v, H.Time.GetLocalNow(), TagQuality.Good, new TagMeta("sic", "T1", "℃"));
        public Task Tick() => Service.TickAsync(CancellationToken.None);
        public string State(int n) => Service.Get().States.First(s => s.Number == n).State;
        public ValueTask DisposeAsync() => H.DisposeAsync();
    }

    private static InterlockRuleDto HighT1(string reset = "field") =>
        new(0, "碳化硅 T1 过高", new InterlockCauseDto("above", "sic", "sic.T1", 95), 3, new[] { "furnace" }, Alarm: true, PauseFlow: true, Reset: reset);

    [Fact]
    public async Task Test_all_checks_every_rule_without_touching_devices()
    {
        await using var rig = new Rig();
        Assert.Throws<FlowRuntimeException>(() => rig.Service.TestAll("张伟"));   // 一条都没有
        rig.T1(80);
        rig.Service.Save(HighT1(), "张伟");
        rig.Service.Save(new InterlockRuleDto(0, "高温炉通讯中断", new InterlockCauseDto("disconnected", "furnace", null, null), 0, Array.Empty<string>(), true, false, "field"), "张伟");
        // 读数没有、要停的设备不在：没通过
        rig.Service.Save(new InterlockRuleDto(0, "泵压过高", new InterlockCauseDto("above", "sic", "sic.P9", 5), 0, new[] { "ghost" }, true, false, "auto"), "张伟");
        rig.Service.Save(HighT1() with { Name = "停用的", Enabled = false }, "张伟");

        var run = rig.Service.TestAll("李娜");
        Assert.Equal((2, 1, 1, "李娜"), (run.Passed, run.Failed, run.Skipped, run.By));
        Assert.Equal(new[] { "pass", "pass", "fail", "skip" }, run.Items.Select(i => i.Result));
        Assert.Contains("sic.P9", run.Items[2].Text);
        Assert.Contains("ghost", run.Items[2].Text);
        Assert.Empty(rig.Safe.Calls);                                   // 没动设备
        Assert.DoesNotContain(rig.Alarms.Active(), a => a.Key.StartsWith("interlock:"));
        // 记在表里，重新读还在；表的版本没变
        var again = rig.New().Get();
        Assert.Equal((run.At, again.Version), (again.LastTest!.At, again.LastTest.TableVersion));
    }

    [Fact]
    public async Task Trips_after_delay_acts_and_waits_for_field_reset()
    {
        await using var rig = new Rig();
        var r = rig.Service.Save(HighT1(), "张伟");
        Assert.Equal(1, r.Number);

        rig.T1(96); await rig.Tick();
        Assert.Equal("Counting", rig.State(1));
        rig.H.Time.Advance(TimeSpan.FromSeconds(1)); rig.T1(80); await rig.Tick();
        Assert.Equal("Armed", rig.State(1));                     // 没持续够就回去了

        rig.T1(97); await rig.Tick();
        rig.H.Time.Advance(TimeSpan.FromSeconds(3)); rig.T1(97); await rig.Tick();
        Assert.Equal("Tripped", rig.State(1));
        Assert.Equal(new[] { "furnace" }, rig.Safe.Calls);
        Assert.Contains(rig.Alarms.Active(), a => a.Key == InterlockService.AlarmKey(1) && a.Priority == AlarmPriority.Critical);
        Assert.Contains("高温炉进入安全状态", rig.Service.Get().States[0].Done);

        Assert.Throws<FlowRuntimeException>(() => rig.Service.Reset(1, Array.Empty<string>(), null, "王磊", "现场工作站"));   // 条件还在
        Assert.Throws<FlowRuntimeException>(() => rig.Service.Delete(1, "张伟"));   // 触发着不能删

        rig.T1(70); await rig.Tick();
        Assert.Equal("AwaitReset", rig.State(1));
        Assert.Single(rig.Safe.Calls);                             // 没再做一次
        rig.Service.Reset(1, new[] { "到现场看过" }, "热电偶松了", "王磊", "现场工作站");
        Assert.Equal("Armed", rig.State(1));
        Assert.Contains("王磊", rig.Service.Get().States[0].LastReset);

        // 重启以后还记得
        rig.Service = rig.New();
        Assert.Equal("Armed", rig.State(1));
        Assert.Single(rig.Service.Get().Rules);
    }

    [Fact]
    public async Task Auto_reset_and_disconnect_cause()
    {
        await using var rig = new Rig();
        rig.Service.Save(HighT1("auto") with { DelaySeconds = 0, PauseFlow = false }, "张伟");
        rig.Service.Save(new InterlockRuleDto(0, "高温炉通讯中断", new InterlockCauseDto("disconnected", "furnace", null, null), 0, Array.Empty<string>(), true, false, "field"), "张伟");

        rig.T1(99); await rig.Tick();
        Assert.Equal("Tripped", rig.State(1));
        rig.T1(50); await rig.Tick();
        Assert.Equal("Armed", rig.State(1));                       // 自动解除

        rig.Registry.States["furnace"] = DeviceRuntimeState.Disconnected;   // 人手动断开：不算
        await rig.Tick();
        Assert.Equal("Armed", rig.State(2));
        rig.Registry.States["furnace"] = DeviceRuntimeState.Reconnecting;   // 掉线了
        await rig.Tick();
        Assert.Equal("Tripped", rig.State(2));
        rig.Registry.States["furnace"] = DeviceRuntimeState.Connected;
        await rig.Tick();
        Assert.Equal("AwaitReset", rig.State(2));

        // 读数旧了 / 看不到：不算成立
        rig.H.Tags.Write("sic.T1", 120.0, rig.H.Time.GetLocalNow(), TagQuality.Stale, new TagMeta("sic", "T1", "℃"));
        await rig.Tick();
        Assert.Equal("Armed", rig.State(1));
    }

    [Fact]
    public async Task Bypass_only_alarms_and_catches_up_when_it_expires()
    {
        await using var rig = new Rig();
        rig.Service.Save(HighT1() with { DelaySeconds = 0 }, "张伟");
        Assert.Throws<FlowRuntimeException>(() => rig.Service.Bypass(1, "换热电偶", 300, "张伟", "王磊"));   // 最长 4 h
        var b = rig.Service.Bypass(1, "换热电偶", 30, "张伟", "王磊");
        Assert.Equal(rig.H.Time.GetLocalNow().AddMinutes(30), b.Until);

        rig.T1(99); await rig.Tick();
        Assert.Equal("Tripped", rig.State(1));
        Assert.Empty(rig.Safe.Calls);                              // 旁路中不动设备
        Assert.Contains(rig.Alarms.Active(), a => a.Key == InterlockService.AlarmKey(1));   // 照样报警

        rig.H.Time.Advance(TimeSpan.FromMinutes(31)); rig.T1(99); await rig.Tick();
        Assert.Null(rig.Service.Get().States[0].Bypass);           // 到时间自动恢复
        Assert.Equal(new[] { "furnace" }, rig.Safe.Calls);         // 还在触发：补做

        var t = rig.Service.Test(HighT1(), 96, false);
        Assert.True(t.WouldTrip);
        Assert.Contains("3 s 后", t.Text);
        Assert.False(rig.Service.Test(HighT1(), 90, false).WouldTrip);
    }

    [Fact]
    public async Task Unreadable_value_neither_trips_nor_clears_and_blocks_reset()
    {
        await using var rig = new Rig();
        rig.Service.Save(HighT1() with { DelaySeconds = 0 }, "张伟");
        rig.T1(99); await rig.Tick();
        Assert.Equal("Tripped", rig.State(1));
        rig.H.Tags.Write("sic.T1", 20.0, rig.H.Time.GetLocalNow(), TagQuality.Stale, new TagMeta("sic", "T1", "℃"));
        await rig.Tick();
        Assert.Equal("Tripped", rig.State(1));                     // 读数旧了不算恢复
        Assert.NotNull(rig.Service.BlocksResume());                // 触发着不让流程接着跑
        rig.T1(50); await rig.Tick();
        Assert.Equal("AwaitReset", rig.State(1));
        Assert.Null(rig.Service.BlocksResume());
        rig.H.Tags.Write("sic.T1", 20.0, rig.H.Time.GetLocalNow(), TagQuality.Bad, new TagMeta("sic", "T1", "℃"));
        Assert.Throws<FlowRuntimeException>(() => rig.Service.Reset(1, Array.Empty<string>(), null, "王磊", "现场工作站"));   // 确认不了
    }

    [Fact]
    public async Task Failed_actions_retry_and_editing_never_strands_a_rule()
    {
        await using var rig = new Rig();
        rig.Service.Save(HighT1() with { DelaySeconds = 0 }, "张伟");
        rig.Safe.FailNext = 1;
        rig.T1(99); await rig.Tick();
        Assert.Equal("Tripped", rig.State(1));
        Assert.Empty(rig.Safe.Calls);
        Assert.Contains(rig.Alarms.Active(), a => a.Key == InterlockService.AlarmKey(1) + ":act");
        await rig.Tick();
        Assert.Empty(rig.Safe.Calls);                              // 10 s 内不重试
        rig.H.Time.Advance(TimeSpan.FromSeconds(11)); rig.T1(99); await rig.Tick();
        Assert.Equal(new[] { "furnace" }, rig.Safe.Calls);         // 再做一次，做成了
        Assert.DoesNotContain(rig.Alarms.Active(), a => a.Key == InterlockService.AlarmKey(1) + ":act" && a.State is AlarmState.ActiveUnacked or AlarmState.ActiveAcked);

        rig.T1(50); await rig.Tick();
        Assert.Equal("AwaitReset", rig.State(1));
        var rule = rig.Service.Get().Rules[0];
        Assert.Throws<FlowRuntimeException>(() => rig.Service.Save(rule with { Reset = "auto" }, "张伟", expectedVersion: 0));   // 版本不对
        rig.Service.Save(rule with { Reset = "auto" }, "张伟", rig.Service.Get().Version);
        Assert.Equal("Armed", rig.State(1));                       // 改成自动解除：不会卡在等复位

        rig.T1(99); await rig.Tick();
        Assert.Equal("Tripped", rig.State(1));
        rig.Service.Save(rig.Service.Get().Rules[0] with { Enabled = false }, "张伟");
        Assert.Equal("Disabled", rig.State(1));
        rig.Service.Delete(1, "张伟");                              // 停用了就能删
        Assert.Equal(2, rig.Service.Save(HighT1(), "张伟").Number); // 删掉的号不再用
    }
}
