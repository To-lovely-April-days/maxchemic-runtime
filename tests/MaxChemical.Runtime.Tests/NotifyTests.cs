using MaxChemical.Contracts;
using MaxChemical.Runtime.Core.Alarms;
using MaxChemical.Runtime.Core.Assistant;
using MaxChemical.Runtime.Core.Devices;
using MaxChemical.Runtime.Core.Flows;
using MaxChemical.Runtime.Core.Notify;
using MaxChemical.Runtime.Core.Projects;
using MaxChemical.Runtime.Tests.Support;
using Microsoft.Extensions.Logging.Abstractions;
using static MaxChemical.Runtime.Tests.Support.Mcp;

namespace MaxChemical.Runtime.Tests;

/// <summary>通知：地址和密钥只进不出、发到哪、同一件事不重复发、夜里攒着早上一起发、没发出去再试。不连网：用假的发送。</summary>
public class NotifyTests
{
    private sealed class Fake : INotifySender
    {
        public readonly List<(ChannelSend Ch, NotifyMessage Msg)> Sent = new();
        public Func<int, Exception?> Fail { get; set; } = _ => null;
        private int _calls;
        public Task SendAsync(ChannelSend ch, NotifyMessage msg, CancellationToken ct)
        {
            if (Fail(++_calls) is { } ex) throw ex;
            lock (Sent) Sent.Add((ch, msg));
            return Task.CompletedTask;
        }
        public int Count { get { lock (Sent) return Sent.Count; } }
    }

    private sealed class Rot : ISecretProtector
    {
        public string Protect(string plain) => "enc:" + new string(plain.Reverse().ToArray());
        public string Unprotect(string t) => t.StartsWith("enc:", StringComparison.Ordinal) ? new string(t[4..].Reverse().ToArray()) : throw new InvalidOperationException("bad");
    }

    private sealed class NoDevices : MaxChemical.Runtime.Core.Devices.IDeviceRegistry
    {
        public IReadOnlyList<DeviceDto> GetAll() => Array.Empty<DeviceDto>();
        public DeviceDto? Get(string id) => null;
        public bool TryGet(string deviceId, out DevicePlugins.Devices.IDevice device) { device = null!; return false; }
        public Task<IReadOnlyList<string>> LoadAsync(IReadOnlyList<DeviceInstanceConfig> configs, CancellationToken ct) => Task.FromResult<IReadOnlyList<string>>(Array.Empty<string>());
        public Task UnloadAsync(CancellationToken ct) => Task.CompletedTask;
        public IDisposable AcquireRunLease(string owner) => new MemoryStream();
        public event EventHandler? Changed { add { } remove { } }
        public event EventHandler<DeviceStatusChangedDto>? StatusChanged { add { } remove { } }
    }

    private static async Task Until(Func<bool> ok)
    {
        for (var i = 0; i < 200 && !ok(); i++) await Task.Delay(25);
        Assert.True(ok());
    }

    [Fact]
    public async Task Channels_rules_dedupe_quiet_and_retry()
    {
        await using var h = new Harness();
        h.Devices.Add("pump1").Command("Start");
        var alarms = new AlarmService(h.Tags, new NoDevices(), h.Runtime, h.Time,
            new TestOptions<AlarmOptions>(new AlarmOptions { File = Path.Combine(h.Dir, "alarms.json"), RulesFile = Path.Combine(h.Dir, "rules.json") }), NullLogger<AlarmService>.Instance);
        var projects = new ProjectStore(new TestOptions<ProjectOptions>(new ProjectOptions { Folder = Path.Combine(h.Dir, "projects") }), NullLogger<ProjectStore>.Instance);
        var reviews = new FlowReviewStore(projects, h.Time, NullLogger<FlowReviewStore>.Instance);
        var deployer = new ProjectDeployer(projects, reviews, h.Runtime, new TestOptions<DeviceHostOptions>(new DeviceHostOptions())) { LoadDevices = false };
        var fake = new Fake();
        var file = Path.Combine(h.Dir, "notify.json");
        var s = new NotificationService(alarms, h.Interactions, h.Runtime, null, reviews, projects, () => "1 号工作站", fake, new Rot(), h.Time,
            new TestOptions<NotifyOptions>(new NotifyOptions { File = file, RetrySeconds = new[] { 0 } }), NullLogger<NotificationService>.Instance);

        // 地址要对
        Assert.Throws<FlowRuntimeException>(() => s.SaveChannel(new SaveNotifyChannelRequest(null, "wecom", "实验群", true, null, null, null, null, null, false, null, null, null, null), "管理员"));
        Assert.Throws<FlowRuntimeException>(() => s.SaveChannel(new SaveNotifyChannelRequest(null, "webhook", "x", true, "http://example.com/hook", null, null, null, null, false, null, null, null, null), "管理员"));
        Assert.Throws<FlowRuntimeException>(() => s.SaveChannel(new SaveNotifyChannelRequest(null, "webhook", "x", true, "https://u:p@example.com/hook", null, null, null, null, false, null, null, null, null), "管理员"));
        Assert.Throws<FlowRuntimeException>(() => s.SaveChannel(new SaveNotifyChannelRequest(null, "email", "x", true, null, null, null, "smtp.example.com", 465, true, null, null, "a@example.com", new[] { "b@example.com" }), "管理员"));
        Assert.Throws<FlowRuntimeException>(() => s.SaveChannel(new SaveNotifyChannelRequest(null, "email", "x", true, null, null, null, "smtp.example.com", 587, true, null, null, "a@example.com", new[] { "不是邮箱" }), "管理员"));
        Assert.Throws<FlowRuntimeException>(() => s.SaveChannel(new SaveNotifyChannelRequest(null, "email", "x", true, null, null, null, "smtp.example.com", 587, false, "me", "pw", "a@example.com", new[] { "b@example.com" }), "管理员"));   // 公网登录要 STARTTLS

        var wx = s.SaveChannel(new SaveNotifyChannelRequest(null, "wecom", "实验群", true, "https://qyapi.weixin.qq.com/cgi-bin/webhook/send?key=SECRET-KEY-9f3a", null, "13800000000", null, null, false, null, null, null, null), "管理员");
        Assert.True(wx.HasSecret);
        Assert.Equal("qyapi.weixin.qq.com …9f3a", wx.Hint);
        Assert.DoesNotContain("SECRET-KEY", File.ReadAllText(file));                    // 原文不落盘
        var mail = s.SaveChannel(new SaveNotifyChannelRequest(null, "email", "值班邮箱", true, null, null, null, "smtp.example.com", null, true, "robot", "mail-pw-1", "robot@example.com", new[] { "duty@example.com" }), "管理员");
        Assert.True(mail.HasSecret);
        Assert.Equal(587, mail.SmtpPort);
        Assert.DoesNotContain("mail-pw-1", File.ReadAllText(file));
        Assert.False(s.SaveChannel(new SaveNotifyChannelRequest(mail.Id, "email", "值班邮箱", true, null, null, null, "smtp.other.com", 587, true, "robot", null, "robot@example.com", new[] { "duty@example.com" }), "管理员").HasSecret);   // 换了服务器：密码不带过去
        mail = s.SaveChannel(new SaveNotifyChannelRequest(mail.Id, "email", "值班邮箱", true, null, null, null, "smtp.example.com", 587, true, "robot", "mail-pw-1", "robot@example.com", new[] { "duty@example.com" }), "管理员");
        var ding = s.SaveChannel(new SaveNotifyChannelRequest(null, "dingtalk", "钉钉群", true, "https://oapi.dingtalk.com/robot/send?access_token=t1", "SEC123", null, null, null, false, null, null, null, null), "管理员");
        Assert.True(ding.HasSign);
        Assert.False(s.SaveChannel(new SaveNotifyChannelRequest(ding.Id, "dingtalk", "钉钉群", true, "https://oapi.dingtalk.com/robot/send?access_token=t2", null, null, null, null, false, null, null, null, null), "管理员").HasSign);   // 换了地址：加签不带过去
        s.DeleteChannel(ding.Id, "管理员");
        wx = s.SaveChannel(new SaveNotifyChannelRequest(wx.Id, "wecom", "实验群", true, null, null, "13800000000", null, null, false, null, null, null, null), "管理员");   // null：地址不动
        Assert.True(wx.HasSecret);
        Assert.False(s.SaveChannel(new SaveNotifyChannelRequest(mail.Id, "email", "值班邮箱", true, null, null, null, "smtp.example.com", 587, true, null, null, "robot@example.com", new[] { "duty@example.com" }), "管理员").HasSecret);   // 不登录：密码不留

        Assert.Throws<FlowRuntimeException>(() => s.SaveRules(new SaveNotifyRulesRequest(new[] { new NotifyRuleDto("alarm.everything", new[] { wx.Id }) }, new NotifyQuietDto(false, "22:00", "07:00", false)), "管理员"));
        s.SaveRules(new SaveNotifyRulesRequest(new[]
        {
            new NotifyRuleDto("alarm.critical", new[] { wx.Id, mail.Id }),
            new NotifyRuleDto("alarm.warning", new[] { wx.Id }),
            new NotifyRuleDto("run.ended", new[] { wx.Id }),
        }, new NotifyQuietDto(false, "22:00", "07:00", false)), "管理员");

        await s.StartAsync(CancellationToken.None);
        try
        {
            // 严重报警：两个地方都发；密钥这时才解开
            alarms.RaiseSystem("test:1", AlarmPriority.Critical, "T1 超温", "T1 > 80", null);
            await Until(() => fake.Count == 2);
            Assert.All(fake.Sent, x => Assert.Contains("严重报警：T1 超温", x.Msg.Title));
            Assert.Equal("1 号工作站", fake.Sent[0].Msg.Station);
            Assert.Contains("SECRET-KEY-9f3a", fake.Sent.Single(x => x.Ch.Kind == "wecom").Ch.Url);

            // 同一件事 10 分钟内只发一次
            s.Raise("alarm.warning", "k1", "压力偏高", Array.Empty<string>(), "warning");
            s.Raise("alarm.warning", "k1", "压力偏高", Array.Empty<string>(), "warning");
            await Until(() => fake.Count == 3);
            await Task.Delay(100);
            Assert.Equal(3, fake.Count);

            // 流程做完：发一次
            projects.Save("p", Project(new[] { "pump1" }, Dev("a", "pump1", "Start")));
            await deployer.DeployAsync("p", false, CancellationToken.None);
            await h.StartAsync();
            await h.WaitEndAsync();
            await Until(() => fake.Count == 4);
            Assert.StartsWith("做完了：", fake.Sent[3].Msg.Title);

            // 夜里（07:00–09:00，现在 08:00）：警告攒着，严重的照发
            s.SaveRules(new SaveNotifyRulesRequest(s.Settings().Rules, new NotifyQuietDto(true, "07:00", "09:00", false)), "管理员");
            s.Raise("alarm.warning", "k2", "液位低", Array.Empty<string>(), "warning");
            s.Raise("alarm.warning", "k3", "流量低", Array.Empty<string>(), "warning");
            s.Raise("alarm.critical", "k4", "泄漏", Array.Empty<string>(), "critical");
            await Until(() => fake.Count == 6);
            Assert.Equal(2, s.Settings().Held);
            h.Time.Advance(TimeSpan.FromHours(1.5));
            s.Tick();
            await Until(() => fake.Count == 7);
            Assert.Equal("夜里攒下的 2 条", fake.Sent[6].Msg.Title);
            Assert.Equal(0, s.Settings().Held);

            // 没发出去：值得再试的再试一次；地址不对的不再试，记下为什么
            fake.Fail = n => n == 8 ? new NotifySendException("连不上", retry: true) : null;
            s.Raise("alarm.warning", "k5", "温度波动", Array.Empty<string>(), "warning");
            await Until(() => fake.Count == 8);
            Assert.Contains(s.Settings().Recent, l => l.Title == "温度波动" && l.Ok && l.Tries == 2);
            fake.Fail = _ => new NotifySendException("机器人没收（93000）：invalid webhook url", retry: false);
            s.Raise("alarm.warning", "k6", "搅拌慢", Array.Empty<string>(), "warning");
            await Until(() => s.Settings().Recent.Any(l => l.Title == "搅拌慢"));
            Assert.Contains(s.Settings().Recent, l => l.Title == "搅拌慢" && !l.Ok && l.Error!.Contains("93000"));

            // 试发：当场告诉结果
            fake.Fail = _ => null;
            Assert.True((await s.TestAsync(wx.Id, "管理员", CancellationToken.None)).Ok);

            // 关掉的不发；删掉的从规则里拿掉
            s.SaveChannel(new SaveNotifyChannelRequest(wx.Id, "wecom", "实验群", false, null, null, null, null, null, false, null, null, null, null), "管理员");
            var before = fake.Count;
            s.Raise("alarm.warning", "k7", "又一个", Array.Empty<string>(), "warning");
            await Task.Delay(150);
            Assert.Equal(before, fake.Count);
            s.DeleteChannel(wx.Id, "管理员");
            Assert.All(s.Settings().Rules, r => Assert.DoesNotContain(wx.Id, r.ChannelIds));
        }
        finally
        {
            await s.StopAsync(CancellationToken.None);
            s.Dispose();
        }
    }

    [Fact]
    public async Task Flow_log_and_notify_steps()
    {
        await using var h = new Harness();
        h.Devices.Add("pump1").Command("Start");
        var alarms = new AlarmService(h.Tags, new NoDevices(), h.Runtime, h.Time,
            new TestOptions<AlarmOptions>(new AlarmOptions { File = Path.Combine(h.Dir, "alarms.json"), RulesFile = Path.Combine(h.Dir, "rules.json") }), NullLogger<AlarmService>.Instance);
        var projects = new ProjectStore(new TestOptions<ProjectOptions>(new ProjectOptions { Folder = Path.Combine(h.Dir, "projects") }), NullLogger<ProjectStore>.Instance);
        var reviews = new FlowReviewStore(projects, h.Time, NullLogger<FlowReviewStore>.Instance);
        var fake = new Fake();
        var s = new NotificationService(alarms, h.Interactions, h.Runtime, null, reviews, projects, () => "1 号工作站", fake, new Rot(), h.Time,
            new TestOptions<NotifyOptions>(new NotifyOptions { File = Path.Combine(h.Dir, "notify.json"), RetrySeconds = new[] { 0 } }), NullLogger<NotificationService>.Instance);
        var wx = s.SaveChannel(new SaveNotifyChannelRequest(null, "wecom", "实验群", true, "https://qyapi.weixin.qq.com/cgi-bin/webhook/send?key=k-0001", null, null, null, null, false, null, null, null, null), "管理员");
        var outputs = new Dictionary<string, IReadOnlyDictionary<string, object?>?>();
        h.Runtime.NodeStatusChanged += (_, e) => { if (e.Status == NodeRunStatus.Succeeded) lock (outputs) outputs[e.NodeId] = e.Outputs; };

        var json = Project(new[] { "pump1" },
            Logic("v", "SetVariable", new() { ["VariableName"] = "流速", ["VariableValue"] = "1.6", ["VariableType"] = "Number" }),
            Logic("log", "Log", new() { ["Items"] = new[] { "$流速", "$没有这个" }, ["Note"] = "流速是 ${流速}" }),
            Logic("n1", "Notify", new() { ["Title"] = "做完了，流速 ${流速}", ["Text"] = "去取样", ["Level"] = "info", ["ChannelIds"] = new[] { wx.Id } }),
            Logic("n2", "Notify", new() { ["Title"] = "没选地方", ["ChannelIds"] = Array.Empty<string>() }));
        var dep = await h.DeployAsync(json);
        Assert.Contains(dep.Diagnostics, d => d.Message.Contains("没选发到哪"));   // 提醒，不挡着跑
        await s.StartAsync(CancellationToken.None);
        try
        {
            await h.StartAsync();
            var end = await h.WaitEndAsync();
            Assert.Equal(FlowRunState.Completed, end.State);
            Assert.Equal(1.6, Convert.ToDouble(outputs["log"]!["流速"]));
            Assert.Null(outputs["log"]!["没有这个"]);
            Assert.Equal("流速是 1.6", outputs["log"]!["备注"]);
            Assert.StartsWith("交给通知发到实验群", (string)outputs["n1"]!["结果"]!);
            Assert.Contains("没选发到哪", (string)outputs["n2"]!["结果"]!);
            await Until(() => fake.Count == 1);
            Assert.EndsWith("做完了，流速 1.6", fake.Sent[0].Msg.Title);
            Assert.Contains("去取样", fake.Sent[0].Msg.Lines);
            Assert.Equal("flow.notify", fake.Sent[0].Msg.Event);
        }
        finally
        {
            await s.StopAsync(CancellationToken.None);
            s.Dispose();
        }

        // 「记一笔」什么都没写：检查不过
        var bad = await h.DeployAsync(Project(new[] { "pump1" }, Logic("log", "Log", new() { ["Items"] = Array.Empty<string>() })));
        Assert.Contains(bad.Diagnostics, d => d.Severity == FlowDiagnosticSeverity.Error && d.Message.Contains("没写记什么"));
    }

    [Fact]
    public async Task Send_to_people()
    {
        await using var h = new Harness();
        h.Devices.Add("pump1").Command("Start");
        var alarms = new AlarmService(h.Tags, new NoDevices(), h.Runtime, h.Time,
            new TestOptions<AlarmOptions>(new AlarmOptions { File = Path.Combine(h.Dir, "alarms.json"), RulesFile = Path.Combine(h.Dir, "rules.json") }), NullLogger<AlarmService>.Instance);
        var projects = new ProjectStore(new TestOptions<ProjectOptions>(new ProjectOptions { Folder = Path.Combine(h.Dir, "projects") }), NullLogger<ProjectStore>.Instance);
        var reviews = new FlowReviewStore(projects, h.Time, NullLogger<FlowReviewStore>.Instance);
        var fake = new Fake();
        var s = new NotificationService(alarms, h.Interactions, h.Runtime, null, reviews, projects, () => "1 号工作站", fake, new Rot(), h.Time,
            new TestOptions<NotifyOptions>(new NotifyOptions { File = Path.Combine(h.Dir, "notify.json"), RetrySeconds = new[] { 0 } }), NullLogger<NotificationService>.Instance)
        {
            FindUser = id => id switch { "u-li" => ("李娜", "13800000001", "lina@example.com"), "u-zhang" => ("张伟", "13800000002", null), "u-wang" => ("王磊", null, null), _ => null },
        };
        var wx = s.SaveChannel(new SaveNotifyChannelRequest(null, "wecom", "实验群", true, "https://qyapi.weixin.qq.com/cgi-bin/webhook/send?key=k-0001", null, "all", null, null, false, null, null, null, null), "管理员");
        var mail = s.SaveChannel(new SaveNotifyChannelRequest(null, "email", "值班邮箱", true, null, null, null, "smtp.example.com", 587, true, null, null, "robot@example.com", new[] { "duty@example.com" }), "管理员");
        var fs = s.SaveChannel(new SaveNotifyChannelRequest(null, "feishu", "飞书群", true, "https://open.feishu.cn/open-apis/bot/v2/hook/x1234567", null, null, null, null, false, null, null, null, null), "管理员");
        var rules = s.Settings().Rules;
        Assert.Throws<FlowRuntimeException>(() => s.SaveRules(new SaveNotifyRulesRequest(rules, new NotifyQuietDto(false, "22:00", "07:00", false), new NotifyPeopleDto(fs.Id, null)), "管理员"));   // 飞书 @ 不了手机号
        s.SaveRules(new SaveNotifyRulesRequest(rules, new NotifyQuietDto(false, "22:00", "07:00", false), new NotifyPeopleDto(wx.Id, mail.Id)), "管理员");
        var outputs = new Dictionary<string, IReadOnlyDictionary<string, object?>?>();
        h.Runtime.NodeStatusChanged += (_, e) => { if (e.Status == NodeRunStatus.Succeeded) lock (outputs) outputs[e.NodeId] = e.Outputs; };
        await h.DeployAsync(Project(new[] { "pump1" },
            Logic("n", "Notify", new() { ["Title"] = "取样", ["ChannelIds"] = Array.Empty<string>(), ["UserIds"] = new[] { "u-li", "u-zhang", "u-wang" } })));
        await s.StartAsync(CancellationToken.None);
        try
        {
            await h.StartAsync();
            await h.WaitEndAsync();
            var result = (string)outputs["n"]!["结果"]!;
            Assert.Contains("发给李娜", result);
            Assert.Contains("王磊的账号里没有手机号、邮箱", result);
            await Until(() => fake.Count == 2);
            Assert.Equal("13800000001,13800000002", fake.Sent.Single(x => x.Ch.Kind == "wecom").Ch.Mention);   // 群里一条，@ 这几个人（不 @ 群里原来设的人）
            Assert.Equal(new[] { "lina@example.com" }, fake.Sent.Single(x => x.Ch.Kind == "email").Ch.To);

            // 值班表：警告发给现在当班的人（全天班：开始结束一样）
            Assert.Throws<FlowRuntimeException>(() => s.SaveDuty(new SaveDutyRequest(new[] { new DutyShiftDto("", "白班", Array.Empty<int>(), "08:00", "20:00", new[] { "u-zhang" }) }), "管理员"));   // 没勾哪天
            Assert.Throws<FlowRuntimeException>(() => s.SaveDuty(new SaveDutyRequest(new[] { new DutyShiftDto("", "白班", new[] { 1 }, "08:00", "20:00", new[] { "u-nobody" }) }), "管理员"));
            s.SaveDuty(new SaveDutyRequest(new[] { new DutyShiftDto("", "全天", new[] { 0, 1, 2, 3, 4, 5, 6 }, "00:00", "00:00", new[] { "u-zhang" }) }), "管理员");
            Assert.Equal(new[] { "张伟" }, s.Settings().OnDutyNow);
            var dutyRules = s.Settings().Rules.Select(x => x.Event == "alarm.warning" ? x with { ToDuty = true } : x).ToList();
            s.SaveRules(new SaveNotifyRulesRequest(dutyRules, new NotifyQuietDto(false, "22:00", "07:00", false), null), "管理员");
            var before = fake.Count;
            s.Raise("alarm.warning", "duty-1", "压力偏高", Array.Empty<string>(), "warning");
            await Until(() => fake.Count == before + 1);
            Assert.Equal("13800000002", fake.Sent.Last().Ch.Mention);
            Assert.True(s.Settings().Rules.Single(x => x.Event == "alarm.warning").ToDuty);
            // 夜里：当班的人照样马上收到（夜班就是这时候该收到的），不攒
            s.SaveRules(new SaveNotifyRulesRequest(dutyRules, new NotifyQuietDto(true, "07:00", "09:00", false), null), "管理员");
            var held0 = s.Settings().Held;
            s.Raise("alarm.warning", "duty-2", "温度偏高", Array.Empty<string>(), "warning");
            await Until(() => fake.Count == before + 2);
            Assert.Equal("13800000002", fake.Sent.Last().Ch.Mention);
            Assert.Equal(held0, s.Settings().Held);
            s.SaveRules(new SaveNotifyRulesRequest(rules, new NotifyQuietDto(false, "22:00", "07:00", false), null), "管理员");
            Assert.False(s.Settings().Rules.Single(x => x.Event == "review").ToDuty);

            // 夜里：攒着，早上给他发一条汇总
            s.SaveRules(new SaveNotifyRulesRequest(rules, new NotifyQuietDto(true, "07:00", "09:00", false), null), "管理员");
            Assert.Equal(wx.Id, s.Settings().People.RobotId);                                  // 没传就照旧
            await h.StartAsync();
            await h.WaitEndAsync();
            Assert.Equal(1, s.Settings().Held);
            h.Time.Advance(TimeSpan.FromHours(2));
            s.Tick();
            await Until(() => fake.Count == 7);                                               // 每个人一条：李娜群里 + 邮件，张伟群里（前面还有两条发给当班的）
            Assert.Contains(fake.Sent.Skip(3), x => x.Msg.Title.Contains("给你的") && x.Ch.Kind == "email");

            // 发给人用的群改成了飞书：不再用它发给人
            s.SaveChannel(new SaveNotifyChannelRequest(wx.Id, "feishu", "实验群", true, "https://open.feishu.cn/open-apis/bot/v2/hook/x7654321", null, null, null, null, false, null, null, null, null), "管理员");
            Assert.Null(s.Settings().People.RobotId);
            Assert.Equal(mail.Id, s.Settings().People.EmailId);

            // 删掉发给人用的那个地方：不再发给人
            s.DeleteChannel(mail.Id, "管理员");
            Assert.Null(s.Settings().People.EmailId);
        }
        finally
        {
            await s.StopAsync(CancellationToken.None);
            s.Dispose();
        }
    }

    [Fact]
    public async Task Unacked_critical_alarm_is_reminded_again()
    {
        await using var h = new Harness();
        var alarms = new AlarmService(h.Tags, new NoDevices(), h.Runtime, h.Time,
            new TestOptions<AlarmOptions>(new AlarmOptions { File = Path.Combine(h.Dir, "alarms.json"), RulesFile = Path.Combine(h.Dir, "rules.json") }), NullLogger<AlarmService>.Instance);
        var projects = new ProjectStore(new TestOptions<ProjectOptions>(new ProjectOptions { Folder = Path.Combine(h.Dir, "projects") }), NullLogger<ProjectStore>.Instance);
        var reviews = new FlowReviewStore(projects, h.Time, NullLogger<FlowReviewStore>.Instance);
        var fake = new Fake();
        var s = new NotificationService(alarms, h.Interactions, h.Runtime, null, reviews, projects, () => "1 号工作站", fake, new Rot(), h.Time,
            new TestOptions<NotifyOptions>(new NotifyOptions { File = Path.Combine(h.Dir, "notify.json"), RetrySeconds = new[] { 0 }, TickSeconds = 3600 }), NullLogger<NotificationService>.Instance)
        {
            FindUser = id => id switch { "u-li" => ("李娜", "13800000001", null), "u-zhang" => ("张伟", "13800000002", null), _ => null },
        };
        var wx = s.SaveChannel(new SaveNotifyChannelRequest(null, "wecom", "实验群", true, "https://qyapi.weixin.qq.com/cgi-bin/webhook/send?key=k-0001", null, null, null, null, false, null, null, null, null), "管理员");
        var rules = s.Settings().Rules.Select(x => x.Event == "alarm.critical" ? x with { ChannelIds = new[] { wx.Id } } : x).ToList();
        var quiet = new NotifyQuietDto(false, "22:00", "07:00", false);
        Assert.False(s.Settings().Escalate.Enabled);
        Assert.Throws<FlowRuntimeException>(() => s.SaveRules(new SaveNotifyRulesRequest(rules, quiet, null, new NotifyEscalateDto(true, 0, 2, Array.Empty<string>())), "管理员"));
        Assert.Throws<FlowRuntimeException>(() => s.SaveRules(new SaveNotifyRulesRequest(rules, quiet, null, new NotifyEscalateDto(true, 10, 2, new[] { "u-nobody" })), "管理员"));
        s.SaveRules(new SaveNotifyRulesRequest(rules, quiet, new NotifyPeopleDto(wx.Id, null), new NotifyEscalateDto(true, 10, 2, new[] { "u-li", "u-zhang" })), "管理员");
        s.SaveRules(new SaveNotifyRulesRequest(rules, quiet), "管理员");
        Assert.Equal(new[] { "u-li", "u-zhang" }, s.Settings().Escalate.UserIds);                // 没传就照旧
        await s.StartAsync(CancellationToken.None);
        try
        {
            alarms.RaiseSystem("test:1", AlarmPriority.Critical, "T1 超温", "T1 > 80", null);
            await Until(() => fake.Count == 1);
            h.Time.Advance(TimeSpan.FromMinutes(9));
            s.Tick();
            await Task.Delay(100);
            Assert.Equal(1, fake.Count);
            h.Time.Advance(TimeSpan.FromMinutes(1));
            s.Tick();
            await Until(() => fake.Count == 2);                                                   // 群里再发一次，@ 第 1 个人（发给人用的就是这个群：只发一条）
            Assert.Contains("第 1 次提醒", fake.Sent[1].Msg.Title);
            Assert.Equal("13800000001", fake.Sent[1].Ch.Mention);
            h.Time.Advance(TimeSpan.FromMinutes(10));
            s.Tick();
            await Until(() => fake.Count == 3);
            Assert.Equal("13800000002", fake.Sent[2].Ch.Mention);
            Assert.Contains("这是最后一次提醒", fake.Sent[2].Msg.Lines);
            h.Time.Advance(TimeSpan.FromMinutes(30));
            s.Tick();
            await Task.Delay(100);
            Assert.Equal(3, fake.Count);                                                            // 最多 2 次

            // 恢复了又报出来（同一条报警）：接着算，不重新补发
            alarms.ReturnSystem("test:1");
            alarms.RaiseSystem("test:1", AlarmPriority.Critical, "T1 超温", "T1 > 80", null);
            await Task.Delay(200);
            var again = fake.Count;
            h.Time.Advance(TimeSpan.FromMinutes(30));
            s.Tick();
            await Task.Delay(100);
            Assert.Equal(again, fake.Count);
            Assert.DoesNotContain(fake.Sent.Skip(3), x => x.Msg.Title.Contains("提醒"));
            alarms.Ack(alarms.Active().Single(a => a.Key == "test:1").Id, "张伟");

            // 确认了就不再提醒
            var before2 = fake.Count;
            alarms.RaiseSystem("test:2", AlarmPriority.Critical, "压力超上限", "P > 3", null);
            await Until(() => fake.Count == before2 + 1);
            alarms.Ack(alarms.Active().Single(a => a.Key == "test:2").Id, "张伟");
            h.Time.Advance(TimeSpan.FromMinutes(15));
            s.Tick();
            await Task.Delay(100);
            Assert.Equal(before2 + 1, fake.Count);
        }
        finally
        {
            await s.StopAsync(CancellationToken.None);
            s.Dispose();
        }
    }

    [Fact]
    public async Task Paused_too_long_is_sent_once_per_pause()
    {
        await using var h = new Harness();
        h.Devices.Add("pump1").Command("Start");
        var alarms = new AlarmService(h.Tags, new NoDevices(), h.Runtime, h.Time,
            new TestOptions<AlarmOptions>(new AlarmOptions { File = Path.Combine(h.Dir, "alarms.json"), RulesFile = Path.Combine(h.Dir, "rules.json") }), NullLogger<AlarmService>.Instance);
        var projects = new ProjectStore(new TestOptions<ProjectOptions>(new ProjectOptions { Folder = Path.Combine(h.Dir, "projects") }), NullLogger<ProjectStore>.Instance);
        var reviews = new FlowReviewStore(projects, h.Time, NullLogger<FlowReviewStore>.Instance);
        var fake = new Fake();
        var s = new NotificationService(alarms, h.Interactions, h.Runtime, null, reviews, projects, () => "1 号工作站", fake, new Rot(), h.Time,
            new TestOptions<NotifyOptions>(new NotifyOptions { File = Path.Combine(h.Dir, "notify.json"), RetrySeconds = new[] { 0 }, TickSeconds = 3600 }), NullLogger<NotificationService>.Instance);
        var wx = s.SaveChannel(new SaveNotifyChannelRequest(null, "wecom", "实验群", true, "https://qyapi.weixin.qq.com/cgi-bin/webhook/send?key=k-0001", null, null, null, null, false, null, null, null, null), "管理员");
        var rules = s.Settings().Rules.Select(x => x.Event == "run.paused" ? x with { ChannelIds = new[] { wx.Id } } : x).ToList();
        var quiet = new NotifyQuietDto(false, "22:00", "07:00", false);
        Assert.Equal(30, s.Settings().PauseMinutes);
        Assert.Equal(Array.Empty<string>(), s.PauseBrief().To);
        Assert.Throws<FlowRuntimeException>(() => s.SaveRules(new SaveNotifyRulesRequest(rules, quiet, null, null, 0), "管理员"));
        var none = s.Settings().Rules;                                                               // 先不勾地方
        s.SaveRules(new SaveNotifyRulesRequest(none, quiet, null, null, 20), "管理员");
        Assert.Equal(20, s.PauseBrief().Minutes);
        Assert.Empty(s.PauseBrief().To);
        await h.DeployAsync(Project(new[] { "pump1" }, Wait("w", 10), Dev("a", "pump1", "Start")));
        await s.StartAsync(CancellationToken.None);
        try
        {
            var started = await h.StartAsync();
            await h.WaitInteractionAsync(InteractionKind.Countdown);
            await h.Runtime.PauseAsync(started.RunId, new PauseRequest(KeepDevices: true, Reason: "取样"), "张工", "现场工作站");
            h.Time.Advance(TimeSpan.FromMinutes(19));
            s.Tick();
            await Task.Delay(100);
            Assert.Equal(0, fake.Count);
            h.Time.Advance(TimeSpan.FromMinutes(1));
            s.Tick();                                                                                  // 到点了但没地方发：不算发过
            await Task.Delay(100);
            Assert.Equal(0, fake.Count);
            s.SaveRules(new SaveNotifyRulesRequest(rules, quiet), "管理员");
            Assert.Equal(20, s.Settings().PauseMinutes);                                             // 没传就照旧
            Assert.Equal(new[] { "实验群" }, s.PauseBrief().To);
            s.Tick();
            await Until(() => fake.Count == 1);
            Assert.StartsWith("停太久了：", fake.Sent[0].Msg.Title);
            Assert.Contains("张工在现场工作站点的暂停", fake.Sent[0].Msg.Lines);
            Assert.Contains("为什么：取样", fake.Sent[0].Msg.Lines);
            h.Time.Advance(TimeSpan.FromMinutes(60));
            s.Tick();
            await Task.Delay(100);
            Assert.Equal(1, fake.Count);                                                             // 一次暂停只发一次

            // 接着跑了又停：是新的一次
            await h.Runtime.ResumeAsync(started.RunId);
            await h.Runtime.PauseAsync(started.RunId);
            h.Time.Advance(TimeSpan.FromMinutes(21));
            s.Tick();
            await Until(() => fake.Count == 2);
            await h.Runtime.ResumeAsync(started.RunId);
            await h.WaitEndAsync();
        }
        finally
        {
            await s.StopAsync(CancellationToken.None);
            s.Dispose();
        }
    }

    /// <summary>465：一连上就加密的 SMTP。本机起一个假的邮件服务器（自签证书），看登录、正文、密码不对。</summary>
    [Fact]
    public async Task Smtp_over_ssl_logs_in_and_sends()
    {
        using var rsa = System.Security.Cryptography.RSA.Create(2048);
        var req = new System.Security.Cryptography.X509Certificates.CertificateRequest("CN=localhost", rsa, System.Security.Cryptography.HashAlgorithmName.SHA256, System.Security.Cryptography.RSASignaturePadding.Pkcs1);
        using var tmp = req.CreateSelfSigned(DateTimeOffset.UtcNow.AddDays(-1), DateTimeOffset.UtcNow.AddDays(1));
        using var cert = new System.Security.Cryptography.X509Certificates.X509Certificate2(tmp.Export(System.Security.Cryptography.X509Certificates.X509ContentType.Pfx, "t"), "t");
        var listener = new System.Net.Sockets.TcpListener(System.Net.IPAddress.Loopback, 0);
        listener.Start();
        var port = ((System.Net.IPEndPoint)listener.LocalEndpoint).Port;
        var got = new List<string>();
        async Task Serve(string goodPassword)
        {
            using var tcp = await listener.AcceptTcpClientAsync();
            await using var ssl = new System.Net.Security.SslStream(tcp.GetStream());
            await ssl.AuthenticateAsServerAsync(cert);
            var r = new StreamReader(ssl);
            var w = new StreamWriter(ssl) { NewLine = "\r\n", AutoFlush = true };
            await w.WriteLineAsync("220 fake");
            while (await r.ReadLineAsync() is { } line)
            {
                got.Add(line);
                if (line.StartsWith("EHLO")) { await w.WriteLineAsync("250-fake"); await w.WriteLineAsync("250 AUTH LOGIN PLAIN"); }
                else if (line.StartsWith("AUTH PLAIN "))
                    await w.WriteLineAsync(System.Text.Encoding.UTF8.GetString(Convert.FromBase64String(line[11..])) == "\0robot@example.com\0" + goodPassword ? "235 ok" : "535 bad");
                else if (line == "DATA")
                {
                    await w.WriteLineAsync("354 go");
                    while (await r.ReadLineAsync() is { } d && d != ".") got.Add(d);
                    await w.WriteLineAsync("250 queued");
                }
                else if (line == "QUIT") { await w.WriteLineAsync("221 bye"); break; }
                else await w.WriteLineAsync("250 ok");
                if (got.Count > 0 && got[^1].StartsWith("535")) break;
            }
        }
        SslSmtp.Validate = (_, _, _, _) => true;
        try
        {
            var server = Serve("pw");
            await SslSmtp.SendAsync("localhost", port, "robot@example.com", "pw", "robot@example.com", new[] { "duty@example.com" }, "【1 号工作站】严重报警：T1 超温", "T1 超温\n读数 85", DateTimeOffset.Now, CancellationToken.None);
            await server;
            Assert.Contains("MAIL FROM:<robot@example.com>", got);
            Assert.Contains("RCPT TO:<duty@example.com>", got);
            // 标题分几段编码（续行以空格开头）
            var at = got.FindIndex(l => l.StartsWith("Subject:"));
            var parts = got.Skip(at).TakeWhile((l, i) => i == 0 || l.StartsWith(" ")).Select(l => l.Trim().Replace("Subject:", "").Trim()).ToList();
            Assert.Equal("【1 号工作站】严重报警：T1 超温", string.Concat(parts.Select(p => System.Text.Encoding.UTF8.GetString(Convert.FromBase64String(p[10..^2])))));
            // 很长的标题：拆成好几段，每行都不长
            var longMsg = SslSmtp.Message("a@example.com", new[] { "b@example.com" }, new string('温', 400), "x", DateTimeOffset.Now);
            Assert.All(longMsg.Split("\r\n"), l => Assert.True(l.Length <= 100));
            Assert.True(longMsg.Split("\r\n").Count(l => l.StartsWith(" =?UTF-8?B?")) > 20);
            var body = string.Concat(got.SkipWhile(l => l != "").Skip(1).TakeWhile(l => l != "QUIT"));
            Assert.Contains("读数 85", System.Text.Encoding.UTF8.GetString(Convert.FromBase64String(body)));

            // 密码不对：不再试，说可能要授权码
            got.Clear();
            server = Serve("right");
            var ex = await Assert.ThrowsAsync<NotifySendException>(() => SslSmtp.SendAsync("localhost", port, "robot@example.com", "wrong", "robot@example.com", new[] { "duty@example.com" }, "x", "y", DateTimeOffset.Now, CancellationToken.None));
            Assert.False(ex.Retry);
            Assert.Contains("授权码", ex.Message);
            Assert.DoesNotContain("wrong", ex.Message);
            await server.WaitAsync(TimeSpan.FromSeconds(5)).ContinueWith(_ => { });
        }
        finally
        {
            SslSmtp.Validate = null;
            listener.Stop();
        }

        // 设置：465 要选 SSL；SSL 和 STARTTLS 二选一；SSL 登录公网服务器可以
        await using var h = new Harness();
        var alarms = new AlarmService(h.Tags, new NoDevices(), h.Runtime, h.Time,
            new TestOptions<AlarmOptions>(new AlarmOptions { File = Path.Combine(h.Dir, "alarms.json"), RulesFile = Path.Combine(h.Dir, "rules.json") }), NullLogger<AlarmService>.Instance);
        var projects = new ProjectStore(new TestOptions<ProjectOptions>(new ProjectOptions { Folder = Path.Combine(h.Dir, "projects") }), NullLogger<ProjectStore>.Instance);
        var s = new NotificationService(alarms, h.Interactions, h.Runtime, null, new FlowReviewStore(projects, h.Time, NullLogger<FlowReviewStore>.Instance), projects, () => "1 号工作站", new Fake(), new Rot(), h.Time,
            new TestOptions<NotifyOptions>(new NotifyOptions { File = Path.Combine(h.Dir, "notify.json") }), NullLogger<NotificationService>.Instance);
        SaveNotifyChannelRequest Mail(int port, bool tls, bool ssl) => new(null, "email", "邮箱" + port + tls + ssl, true, null, null, null, "smtp.qq.com", port, tls, "robot@example.com", "pw", "robot@example.com", new[] { "duty@example.com" }, ssl);
        Assert.Throws<FlowRuntimeException>(() => s.SaveChannel(Mail(465, true, false), "管理员"));
        Assert.Throws<FlowRuntimeException>(() => s.SaveChannel(Mail(465, true, true), "管理员"));
        Assert.Throws<FlowRuntimeException>(() => s.SaveChannel(Mail(25, false, false), "管理员"));     // 登录公网服务器不加密
        var ok = s.SaveChannel(Mail(465, false, true), "管理员");
        Assert.True(ok.SmtpSsl);
        Assert.False(ok.SmtpStartTls);
        Assert.True(ok.HasSecret);
        // 只换端口和加密方式（同一个服务器）：密码留着；改成不加密：密码不带过去
        SaveNotifyChannelRequest Edit(int port, bool tls, bool ssl, string host) => new(ok.Id, "email", ok.Name, true, null, null, null, host, port, tls, "robot@example.com", null, "robot@example.com", new[] { "duty@example.com" }, ssl);
        Assert.True(s.SaveChannel(Edit(587, true, false, "smtp.qq.com"), "管理员").HasSecret);
        Assert.True(s.SaveChannel(Edit(465, false, true, "192.168.1.20"), "管理员").HasSecret is false);   // 换了服务器
        s.SaveChannel(new(ok.Id, "email", ok.Name, true, null, null, null, "192.168.1.20", 465, false, "robot@example.com", "pw2", "robot@example.com", new[] { "duty@example.com" }, true), "管理员");
        Assert.False(s.SaveChannel(Edit(25, false, false, "192.168.1.20"), "管理员").HasSecret);           // 局域网里改成不加密
    }

    // 周三（2026-12-02）
    [Theory]
    [InlineData(new[] { 3 }, "08:00", "20:00", 12, true)]
    [InlineData(new[] { 3 }, "08:00", "20:00", 21, false)]
    [InlineData(new[] { 2 }, "20:00", "08:00", 7, true)]       // 周二的夜班到周三早上
    [InlineData(new[] { 3 }, "20:00", "08:00", 7, false)]      // 周三的夜班还没开始
    [InlineData(new[] { 3 }, "20:00", "08:00", 22, true)]
    [InlineData(new[] { 3 }, "00:00", "00:00", 3, true)]       // 全天
    public void Who_is_on_duty(int[] days, string start, string end, int hour, bool on) =>
        Assert.Equal(on, NotificationService.OnDuty(new[] { new DutyShiftDto("x", "班", days, start, end, new[] { "u" }) }, new DateTimeOffset(2026, 12, 2, hour, 0, 0, TimeSpan.Zero)).Count == 1);

    [Theory]
    [InlineData("22:00", "07:00", 23, true)]
    [InlineData("22:00", "07:00", 6, true)]
    [InlineData("22:00", "07:00", 7, false)]
    [InlineData("22:00", "07:00", 12, false)]
    [InlineData("12:00", "13:00", 12, true)]
    public void Quiet_window(string start, string end, int hour, bool quiet) =>
        Assert.Equal(quiet, NotificationService.IsQuiet(new NotifyQuietDto(true, start, end, false), new DateTimeOffset(2026, 12, 2, hour, 0, 0, TimeSpan.Zero)));   // 周三
}
