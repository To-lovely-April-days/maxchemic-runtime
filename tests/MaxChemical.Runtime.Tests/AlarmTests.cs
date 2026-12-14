using DevicePlugins.Devices;
using MaxChemical.Contracts;
using MaxChemical.Runtime.Core.Alarms;
using MaxChemical.Runtime.Core.Tags;
using MaxChemical.Runtime.Tests.Support;
using Microsoft.Extensions.Logging.Abstractions;
using static MaxChemical.Runtime.Tests.Support.Mcp;

namespace MaxChemical.Runtime.Tests;

public class AlarmTests
{
    private sealed class Registry : MaxChemical.Runtime.Core.Devices.IDeviceRegistry
    {
        public List<DeviceDto> Devices { get; } = new();
        public IReadOnlyList<DeviceDto> GetAll() => Devices;
        public DeviceDto? Get(string deviceId) => Devices.FirstOrDefault(d => d.Id == deviceId);
        public bool TryGet(string deviceId, out IDevice device) { device = null!; return false; }
        public Task<IReadOnlyList<string>> LoadAsync(IReadOnlyList<DeviceInstanceConfig> configs, CancellationToken ct) => Task.FromResult<IReadOnlyList<string>>(Array.Empty<string>());
        public Task UnloadAsync(CancellationToken ct) => Task.CompletedTask;
        public IDisposable AcquireRunLease(string owner) => new MemoryStream();
        public event EventHandler? Changed { add { } remove { } }
        public event EventHandler<DeviceStatusChangedDto>? StatusChanged { add { } remove { } }

        public void Set(string id, DeviceRuntimeState state)
        {
            Devices.RemoveAll(d => d.Id == id);
            Devices.Add(new DeviceDto(id, id, "T", "c", true, state, "", 0, "没应答", null, null, false, Array.Empty<TagDto>(), Array.Empty<string>()));
        }
    }

    private static (AlarmService Alarms, Harness H, Registry Reg, List<AlarmDto> Events) New()
    {
        var h = new Harness();
        var reg = new Registry();
        var dir = Path.Combine(h.Dir, "alarms");
        var alarms = new AlarmService(h.Tags, reg, h.Runtime, h.Time,
            new TestOptions<AlarmOptions>(new AlarmOptions { File = Path.Combine(dir, "alarms.json"), RulesFile = Path.Combine(dir, "rules.json") }),
            NullLogger<AlarmService>.Instance);
        var events = new List<AlarmDto>();
        alarms.Changed += (_, a) => events.Add(a);
        return (alarms, h, reg, events);
    }

    private static void Write(Harness h, string tag, double v, TagQuality q = TagQuality.Good)
        => h.Tags.Write(tag, v, h.Time.GetLocalNow(), q, new TagMeta("sic1", "T1", "℃"));

    [Fact]
    public async Task High_limit_with_delay_and_deadband()
    {
        var (alarms, h, _, _) = New();
        await using var _h = h;
        alarms.SaveRules(new[] { new AlarmRuleDto("", "sic1.T1", "High", 80, 2, 5, AlarmPriority.Critical, null, true) });

        Write(h, "sic1.T1", 82);
        alarms.Evaluate();
        Assert.Empty(alarms.Active());                 // 还没到 5 s 延时
        h.Time.Advance(TimeSpan.FromSeconds(3));
        Write(h, "sic1.T1", 79);                       // 中途回落：重新计时
        alarms.Evaluate();
        h.Time.Advance(TimeSpan.FromSeconds(3));
        Write(h, "sic1.T1", 83);
        alarms.Evaluate();
        h.Time.Advance(TimeSpan.FromSeconds(5));
        Write(h, "sic1.T1", 83);
        alarms.Evaluate();
        var a = Assert.Single(alarms.Active());
        Assert.Equal(AlarmState.ActiveUnacked, a.State);
        Assert.Equal("T1 超上限", a.Title);
        Assert.Equal("T1 超过 80 ℃ 持续 5 s 就报，回到 78 ℃ 以下才解除", a.Rule);

        Write(h, "sic1.T1", 79);                       // 没回到 78 以下：不解除
        alarms.Evaluate();
        Assert.Equal(AlarmState.ActiveUnacked, alarms.Active()[0].State);
        Write(h, "sic1.T1", 77);
        alarms.Evaluate();
        Assert.Equal(AlarmState.ReturnedUnacked, alarms.Active()[0].State);   // 恢复了，还没人确认

        alarms.Ack(a.Id, "李娜");
        Assert.Empty(alarms.Active());
        var ended = Assert.Single(alarms.History(10));
        Assert.Equal("李娜", ended.AckedBy);
    }

    [Fact]
    public async Task Acked_alarm_ends_when_condition_clears_and_stale_values_are_ignored()
    {
        var (alarms, h, _, _) = New();
        await using var _h = h;
        alarms.SaveRules(new[] { new AlarmRuleDto("", "sic1.T1", "Low", 10, 0, 0, AlarmPriority.Warning, "温度太低", true) });
        Write(h, "sic1.T1", 5);
        alarms.Evaluate();
        var a = Assert.Single(alarms.Active());
        alarms.Ack(a.Id, null);
        Assert.Equal(AlarmState.ActiveAcked, alarms.Active()[0].State);

        Write(h, "sic1.T1", 20, TagQuality.Stale);    // 旧数据不拿来解除
        alarms.Evaluate();
        Assert.Single(alarms.Active());
        Write(h, "sic1.T1", 20);
        alarms.Evaluate();
        Assert.Empty(alarms.Active());
        Assert.Equal(AlarmState.Ended, alarms.History(1)[0].State);
    }

    [Fact]
    public async Task Removing_a_rule_returns_its_alarm()
    {
        var (alarms, h, _, _) = New();
        await using var _h = h;
        var saved = alarms.SaveRules(new[] { new AlarmRuleDto("", "sic1.T1", "High", 80, 0, 0, AlarmPriority.Warning, null, true) });
        Write(h, "sic1.T1", 90);
        alarms.Evaluate();
        Assert.Equal(AlarmState.ActiveUnacked, Assert.Single(alarms.Active()).State);
        alarms.SaveRules(Array.Empty<AlarmRuleDto>());
        Assert.Equal(AlarmState.ReturnedUnacked, Assert.Single(alarms.Active()).State);
    }

    [Fact]
    public async Task Silencing_stops_the_horn_until_the_alarm_comes_back()
    {
        var (alarms, h, _, _) = New();
        await using var _h = h;
        alarms.SaveRules(new[] { new AlarmRuleDto("", "sic1.T1", "High", 80, 0, 0, AlarmPriority.Warning, null, true) });
        Write(h, "sic1.T1", 90);
        alarms.Evaluate();
        var a = Assert.Single(alarms.Active());
        Assert.True(a.Sounding);

        var silenced = Assert.Single(alarms.SilenceAll("王工"));
        Assert.False(silenced.Sounding);
        Assert.Equal(("王工", AlarmState.ActiveUnacked), (silenced.SilencedBy, silenced.State));   // 消音不等于确认

        Write(h, "sic1.T1", 70);                       // 恢复了还没确认：同一条，消音了还是不响
        alarms.Evaluate();
        Assert.False(alarms.Active()[0].Sounding);
        Write(h, "sic1.T1", 91);                       // 又报出来：再响
        alarms.Evaluate();
        Assert.True(Assert.Single(alarms.Active()).Sounding);
        alarms.Ack(a.Id, "王工");
        Assert.False(alarms.Active()[0].Sounding);      // 确认了不响

        // 恢复了还没人确认、也没消音的照样响（「流程出错停下了」就是一报出来就恢复的）
        Write(h, "sic1.T1", 70);
        alarms.Evaluate();
        Assert.Empty(alarms.Active());                 // 确认过的恢复了就结束
        Write(h, "sic1.T1", 95);
        alarms.Evaluate();
        Write(h, "sic1.T1", 70);
        alarms.Evaluate();
        var back = Assert.Single(alarms.Active());
        Assert.Equal(AlarmState.ReturnedUnacked, back.State);
        Assert.True(back.Sounding);
    }

    [Fact]
    public async Task Shelving_needs_a_reason_and_expires()
    {
        var (alarms, h, _, _) = New();
        await using var _h = h;
        alarms.SaveRules(new[] { new AlarmRuleDto("", "sic1.T1", "High", 80, 0, 0, AlarmPriority.Info, null, true) });
        Write(h, "sic1.T1", 90);
        alarms.Evaluate();
        var a = alarms.Active()[0];
        Assert.ThrowsAny<Exception>(() => alarms.Shelve(a.Id, " ", 30, "李娜"));
        var s = alarms.Shelve(a.Id, "传感器在校准", 30, "李娜");
        Assert.True(s.Shelved);
        h.Time.Advance(TimeSpan.FromMinutes(31));
        alarms.Evaluate();
        Assert.False(alarms.Active()[0].Shelved);
    }

    [Fact]
    public async Task Communication_fault_alarm_raises_and_returns()
    {
        var (alarms, h, reg, _) = New();
        await using var _h = h;
        reg.Set("pump1", DeviceRuntimeState.Reconnecting);
        alarms.Evaluate();
        Assert.Empty(alarms.Active());
        reg.Set("pump1", DeviceRuntimeState.Faulted);
        alarms.Evaluate();
        var a = Assert.Single(alarms.Active());
        Assert.Equal(AlarmSource.Communication, a.Source);
        Assert.Equal("没应答", a.Context);
        reg.Set("pump1", DeviceRuntimeState.Connected);
        alarms.Evaluate();
        Assert.Equal(AlarmState.ReturnedUnacked, alarms.Active()[0].State);
    }

    [Fact]
    public async Task Flow_error_raises_a_critical_alarm_to_acknowledge()
    {
        var (alarms, h, _, _) = New();
        await using var _h = h;
        var cts = new CancellationTokenSource();
        var loop = alarms.StartAsync(cts.Token);
        h.Devices.Add("flaky").Command("Always", _ => throw new IOException("坏了"));
        await h.DeployAsync(Project(new[] { "flaky" }, Dev("x", "flaky", "Always")));
        await h.StartAsync();
        await h.WaitEndAsync();
        await Harness.Until(() => alarms.Active().Any(a => a.Source == AlarmSource.Flow), "流程报警");
        var a = alarms.Active().Single(a => a.Source == AlarmSource.Flow);
        Assert.Equal(AlarmPriority.Critical, a.Priority);
        Assert.Equal(AlarmState.ReturnedUnacked, a.State);
        Assert.Contains("「x」", a.Context);
        await alarms.StopAsync(CancellationToken.None);
        cts.Cancel();
    }

    [Fact]
    public async Task Alarms_a_device_reports_over_mqtt_show_up_once_and_return_when_it_says_normal()
    {
        var (alarms, h, reg, _) = New();
        await using var _h = h;
        reg.Set("reactor1", DeviceRuntimeState.Connected);

        var over = new MaxChemical.Runtime.Core.Mqtt.MqttAlarmMessage("reactor1", "bathTempAlarm", "釜温异常报警", "alert", true, "温度过高", "currentTemp 305.2");
        alarms.OnDeviceReported(over);
        alarms.OnDeviceReported(over);   // 网关每个周期都报一遍：还是那一条
        var a = Assert.Single(alarms.Active());
        Assert.Equal(("device:reactor1:bathTempAlarm", AlarmPriority.Warning, "reactor1", "currentTemp 305.2"), (a.Key, a.Priority, a.DeviceId, a.Context));
        Assert.Contains("釜温异常报警", a.Title);
        Assert.Contains("温度过高", a.Rule);

        alarms.OnDeviceReported(new MaxChemical.Runtime.Core.Mqtt.MqttAlarmMessage("reactor1", "motorAlarm", "设备故障", "error", true, "电机堵转", ""));
        Assert.Contains(alarms.Active(), x => x.Key == "device:reactor1:motorAlarm" && x.Priority == AlarmPriority.Critical);

        alarms.OnDeviceReported(over with { Active = false, TypeLabel = "恢复正常" });
        Assert.DoesNotContain(alarms.Active(), x => x.Key == "device:reactor1:bathTempAlarm" && x.State is AlarmState.ActiveUnacked or AlarmState.ActiveAcked);
    }

    [Fact]
    public async Task Alarms_survive_a_restart()
    {
        var (alarms, h, reg, _) = New();
        await using var _h = h;
        reg.Set("pump1", DeviceRuntimeState.Faulted);
        await alarms.StartAsync(CancellationToken.None);
        await Harness.Until(() => alarms.Active().Count == 1, "通讯报警");
        await alarms.StopAsync(CancellationToken.None);   // 停的时候存盘

        var again = new AlarmService(h.Tags, reg, h.Runtime, h.Time,
            new TestOptions<AlarmOptions>(new AlarmOptions { File = Path.Combine(h.Dir, "alarms", "alarms.json"), RulesFile = Path.Combine(h.Dir, "alarms", "rules.json") }),
            NullLogger<AlarmService>.Instance);
        again.Load();
        Assert.Equal(alarms.Active()[0].Id, again.Active()[0].Id);
    }
}
