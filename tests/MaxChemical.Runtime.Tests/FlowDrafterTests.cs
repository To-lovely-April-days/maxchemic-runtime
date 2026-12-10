using DevicePlugins.Devices;
using MaxChemical.Contracts;
using MaxChemical.Runtime.Core.Alarms;
using MaxChemical.Runtime.Core.Assistant;
using MaxChemical.Runtime.Core.Audit;
using MaxChemical.Runtime.Core.Devices;
using MaxChemical.Runtime.Core.Doe;
using MaxChemical.Runtime.Core.Flows;
using MaxChemical.Runtime.Core.History;
using MaxChemical.Runtime.Core.Projects;
using MaxChemical.Runtime.Core.Queue;
using MaxChemical.Runtime.Core.Tags;
using MaxChemical.Runtime.Tests.Support;
using Microsoft.Extensions.Logging.Abstractions;
using static MaxChemical.Runtime.Tests.Support.Mcp;

namespace MaxChemical.Runtime.Tests;

/// <summary>小桐 · 帮你写流程：画布上的设备和命令表发给模型；回来的草稿一步一步查（设备、命令、参数名、范围、式子、条件引用）。不连网：用假的服务商。</summary>
public class FlowDrafterTests
{
    private sealed class Fake : IChatProvider
    {
        public string? System { get; private set; }
        public string? Key { get; private set; }
        public ChatModelConfig? Model { get; private set; }
        public Func<ChatResult> Reply { get; set; } = () => new ChatResult("通了", "end_turn");
        public Task<ChatResult> CompleteAsync(ChatModelConfig model, string apiKey, string system, IReadOnlyList<ChatTurn> turns, CancellationToken ct)
        {
            Model = model; Key = apiKey; System = system;
            return Task.FromResult(Reply());
        }
    }

    // 「加密」：前面加个记号再反过来（测试只看原文不落盘）
    private sealed class Rot : ISecretProtector
    {
        public string Protect(string plain) => "enc:" + new string(plain.Reverse().ToArray());
        public string Unprotect(string t) => t.StartsWith("enc:", StringComparison.Ordinal) ? new string(t[4..].Reverse().ToArray()) : throw new InvalidOperationException("bad");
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

    private static readonly IReadOnlyList<DeviceCommandDto> PumpCmds = new[]
    {
        new DeviceCommandDto("设流速", "", new[] { new CommandParameterDto("Flow", "流速", "number", "1", 0, 10, 3, "mL/min", Array.Empty<string>()) }, Array.Empty<CommandParameterDto>()),
        new DeviceCommandDto("读压力", "", Array.Empty<CommandParameterDto>(), new[] { new CommandParameterDto("Pressure", "压力", "number", null, null, null, 3, "MPa", Array.Empty<string>()) }),
    };
    private static readonly IReadOnlyList<DeviceCommandDto> FurnaceCmds = new[]
    {
        new DeviceCommandDto("升温", "", new[] { new CommandParameterDto("Target", "目标温度", "number", "25", 0, 300, 1, "℃", Array.Empty<string>()) }, Array.Empty<CommandParameterDto>()),
        new DeviceCommandDto("读温度", "", Array.Empty<CommandParameterDto>(), new[] { new CommandParameterDto("T1", "T1", "number", null, null, null, 1, "℃", Array.Empty<string>()) }),
    };

    [Fact]
    public async Task Draft_is_checked_step_by_step()
    {
        await using var h = new Harness();
        h.Devices.Add("pump1").Command("Start");
        var alarms = new AlarmService(h.Tags, new NoDevices(), h.Runtime, h.Time,
            new TestOptions<AlarmOptions>(new AlarmOptions { File = Path.Combine(h.Dir, "alarms.json"), RulesFile = Path.Combine(h.Dir, "rules.json") }), NullLogger<AlarmService>.Instance);
        var audit = new AuditLog(h.Time, new TestOptions<AuditOptions>(new AuditOptions { Folder = Path.Combine(h.Dir, "audit") }), NullLogger<AuditLog>.Instance);
        var projects = new ProjectStore(new TestOptions<ProjectOptions>(new ProjectOptions { Folder = Path.Combine(h.Dir, "projects") }), NullLogger<ProjectStore>.Instance);
        var reviews = new FlowReviewStore(projects, h.Time, NullLogger<FlowReviewStore>.Instance);
        var deployer = new ProjectDeployer(projects, reviews, h.Runtime, new TestOptions<DeviceHostOptions>(new DeviceHostOptions())) { LoadDevices = false };
        var hopts = new HistoryOptions { LocalFile = Path.Combine(h.Dir, "history.db"), SpoolFolder = Path.Combine(h.Dir, "spool") };
        var writer = new HistoryWriter(Microsoft.Extensions.Options.Options.Create(hopts), alarms, h.Time, NullLogger<HistoryWriter>.Instance);
        var recorder = new HistoryRecorder(h.Runtime, h.Tags, alarms, writer, h.Time, Microsoft.Extensions.Options.Options.Create(hopts), NullLogger<HistoryRecorder>.Instance);
        var queue = new RunQueueService(h.Runtime, deployer, projects, writer, recorder, alarms, audit, h.Time,
            new TestOptions<RunQueueOptions>(new RunQueueOptions { File = Path.Combine(h.Dir, "queue.json") }), NullLogger<RunQueueService>.Instance);
        var doe = new DoeService(h.Runtime, deployer, projects, reviews, null, writer, recorder, queue, alarms, audit, h.Time,
            new TestOptions<DoeOptions>(new DoeOptions { Folder = Path.Combine(h.Dir, "doe") }), NullLogger<DoeService>.Instance);
        var fake = new Fake();
        var file = Path.Combine(h.Dir, "assistant.json");
        AssistantService New() => new(h.Runtime, alarms, h.Tags, doe, projects, reviews, new Rot(),
            new ChatProviders(new (string, IChatProvider)[] { ("anthropic", fake), ("openai", fake) }), audit, h.Time,
            new TestOptions<AssistantOptions>(new AssistantOptions { File = file }), NullLogger<AssistantService>.Instance);
        var s = New();
        var claude = s.SaveModel(new SaveAssistantModelRequest(null, "Claude", "anthropic", null, "claude-opus-5-5", "sk-ant-secret-ABCD"), "管理员");
        projects.Save("p", Project(new[] { "pump1", "furnace" }, Dev("a", "pump1", "Start")));
        var d = new FlowDrafter(s, projects) { CommandLookup = _ => null };
        // 两台设备都是 FakeDevice：按 ID 分不出来，这里按名字给命令表（泵#1 有泵的命令、furnace 有炉子的）
        d.CommandLookup = _ => PumpCmds.Concat(FurnaceCmds).ToList();

        fake.Reply = () => new ChatResult("""
            好的：
            ```json
            {"title":"升温后读 6 次","say":"按你说的写了一个草稿：","assumptions":["升温速度用默认"],"cannot":["没有「发通知」这种步骤"],
             "steps":[
              {"do":"device","device":"泵#1","command":"设流速","params":{"Flow":"1.6"}},
              {"do":"device","device":"furnace","command":"升温","params":{"Target":"330"}},
              {"do":"waitStable","devices":["furnace"],"hold":1,"unit":"min","timeoutMin":40},
              {"do":"loop","count":6,"gapSec":300,"body":[
                {"do":"device","device":"furnace","command":"读温度"},
                {"do":"if","left":"furnace.读温度.T1","op":">","right":"80","then":[{"do":"device","device":"泵#1","command":"设流速","params":{"流速":"1.4"}}],"else":[]}
              ]},
              {"do":"set","name":"流速","value":"$流速 - 0.2"},
              {"do":"waitUntil","left":"泵#1.读压力.Pressure","op":">=","right":"3.5"},
              {"do":"device","device":"搅拌器","command":"启动"},
              {"do":"end"}
             ]}
            ```
            """, null);
        var r = await d.DraftAsync(new FlowDraftRequest("p", new[] { new AssistantMessageDto("user", "背压设好，炉子升到 330 度，稳了每 5 分钟读一次温度，超过 80 就把流速降到 1.4") }), "王磊", CancellationToken.None);
        Assert.Contains("泵#1", fake.System);                    // 设备和命令表发过去了
        Assert.Contains("Flow（流速） number mL/min 范围 0–10", fake.System);
        Assert.Equal("升温后读 6 次", r.Title);
        Assert.Equal(11, r.StepCount);
        Assert.Equal(3, r.Problems);                              // 330 超范围、式子、画布上没有的设备
        Assert.Contains("超出了设备能做的 0–300 ℃", r.Steps[1].Problem);
        Assert.Equal("Flow", r.Steps[3].Branches[0][1].Branches[0][0].Params.Keys.Single());   // 参数写成了中文名，换回英文名
        Assert.Equal("GreaterThan", r.Steps[3].Branches[0][1].Op);
        Assert.Contains("不会算式子", r.Steps[4].Problem);
        Assert.Contains("搅拌器", r.Steps[6].Problem);
        Assert.Null(r.Steps[0].Problem);
        Assert.Equal("pump1", r.Steps[0].DeviceId);
        Assert.Contains(r.Warnings, w => w.StartsWith("做不到："));
        Assert.Contains(r.Warnings, w => w.Contains("前面没有执行这条命令"));   // 等压力，但没读过压力
        Assert.Contains(r.Checks, c => c.Contains("3 步认不了"));
        Assert.Contains("升温后读 6 次", r.Raw);

        // 不是有限的数、套在里面的「结束」、变量类型、等稳住一定有最多等多久
        fake.Reply = () => new ChatResult("""
            {"title":"边角","steps":[
              {"do":"wait","value":"NaN","unit":"s"},
              {"do":"device","device":"泵#1","command":"设流速","params":{"Flow":"Infinity"}},
              {"do":"loop","count":2,"gapSec":"1e999","body":[{"do":"end"}]},
              {"do":"set","name":"状态","value":"高温"},
              {"do":"set","name":"开着","value":"true"},
              {"do":"set","name":"目标","value":"3.5"},
              {"do":"waitStable","devices":["furnace"],"hold":1,"unit":"min"}
            ]}
            """, null);
        r = await d.DraftAsync(new FlowDraftRequest("p", new[] { new AssistantMessageDto("user", "x") }), "王磊", CancellationToken.None);
        Assert.NotNull(r.Steps[0].Problem);
        Assert.NotNull(r.Steps[1].Problem);
        Assert.Equal(0, r.Steps[2].GapMs);
        Assert.NotNull(r.Steps[2].Branches[0][0].Problem);
        Assert.Equal(new[] { "String", "Boolean", "Number" }, r.Steps.Skip(3).Take(3).Select(x => x.VarType));
        Assert.Equal(3600, r.Steps[6].TimeoutSeconds);
        Assert.Equal(3, r.Problems);
        System.Text.Json.JsonSerializer.Serialize(r);                      // 能写成 JSON（没有 NaN）

        // 太多步：算认不了
        fake.Reply = () => new ChatResult("{\"title\":\"长\",\"steps\":[" + string.Join(",", Enumerable.Repeat("{\"do\":\"wait\",\"value\":1}", 90)) + "]}", null);
        r = await d.DraftAsync(new FlowDraftRequest("p", new[] { new AssistantMessageDto("user", "x") }), "王磊", CancellationToken.None);
        Assert.Equal(FlowDrafter.MaxSteps, r.StepCount);
        Assert.True(r.Problems > 0);

        // 记一笔、发通知：发到的地方按名字换成 ID；没有的地方、没读过的读数要说
        d.Channels = () => new[] { ("ch1", "实验群", true), ("ch2", "旧邮箱", false) };
        fake.Reply = () => new ChatResult("""
            {"title":"读完通知","steps":[
              {"do":"device","device":"furnace","command":"读温度"},
              {"do":"log","items":["furnace.读温度.T1","泵#1.读压力.Pressure"],"note":"取样 1"},
              {"do":"notify","title":"T1 ${furnace.读温度.T1}","level":"warning","to":["实验群","旧邮箱"]},
              {"do":"notify","title":"x","to":["没有的群"]},
              {"do":"log","items":["furnace.读温度.不存在"]}
            ]}
            """, null);
        r = await d.DraftAsync(new FlowDraftRequest("p", new[] { new AssistantMessageDto("user", "读一次温度记下来，发群里") }), "王磊", CancellationToken.None);
        Assert.Contains("实验群", fake.System);
        Assert.Equal(new[] { "furnace.读温度.T1", "泵#1.读压力.Pressure" }, r.Steps[1].Items);
        Assert.Equal("取样 1", r.Steps[1].Note);
        Assert.Contains(r.Warnings, w => w.Contains("读压力"));                  // 压力没读过
        Assert.Equal(new[] { "ch1", "ch2" }, r.Steps[2].ChannelIds);
        Assert.Equal("warning", r.Steps[2].Level);
        Assert.Contains(r.Warnings, w => w.Contains("旧邮箱") && w.Contains("关着"));
        Assert.Contains("没有「没有的群」", r.Steps[3].Problem);
        Assert.NotNull(r.Steps[4].Problem);
        Assert.Equal(2, r.Problems);

        // 再加的条件（或）、最多做多久、出错了怎么办
        fake.Reply = () => new ChatResult("""
            {"title":"条件和时限","steps":[
              {"do":"device","device":"furnace","command":"读温度","limitMin":2,"onError":"retry","retries":3},
              {"do":"if","left":"furnace.读温度.T1","op":">","right":"80","more":[{"left":"furnace.读温度.T1","op":"<","right":"10"}],"combine":"or","then":[{"do":"end"}],"else":[]},
              {"do":"wait","value":30,"unit":"min","limitMin":20,"onError":"pause"},
              {"do":"device","device":"泵#1","command":"设流速","params":{"Flow":"1"},"onError":"jump"},
              {"do":"set","name":"a","value":"1","limitMin":5}
            ]}
            """, null);
        r = await d.DraftAsync(new FlowDraftRequest("p", new[] { new AssistantMessageDto("user", "超过 2 分钟没读到就重试 3 次") }), "王磊", CancellationToken.None);
        Assert.Equal(120, r.Steps[0].TimeLimitSeconds);
        Assert.Equal(("retry", 3), (r.Steps[0].OnError, r.Steps[0].Retries));
        Assert.True(r.Steps[1].AnyOf);
        Assert.Equal("LessThan", r.Steps[1].More.Single().Op);
        Assert.Contains(" 或 ", r.Steps[1].Text);
        Assert.NotNull(r.Steps[1].Branches[0][0].Problem);                     // 套在里面的结束
        Assert.Equal("pause", r.Steps[2].OnError);
        Assert.Contains("不认识", r.Steps[3].Problem);
        Assert.Null(r.Steps[4].TimeLimitSeconds);
        Assert.Contains(r.Warnings, w => w.Contains("不用写"));

        // 回的不是 JSON
        fake.Reply = () => new ChatResult("我不太明白你的意思。", null);
        var ex = await Assert.ThrowsAsync<FlowRuntimeException>(() => d.DraftAsync(new FlowDraftRequest("p", new[] { new AssistantMessageDto("user", "随便写点") }), "王磊", CancellationToken.None));
        Assert.Contains("不是草稿", ex.Message);

        // 没有项目、小桐关着
        await Assert.ThrowsAsync<FlowRuntimeException>(() => d.DraftAsync(new FlowDraftRequest("nope", new[] { new AssistantMessageDto("user", "x") }), "王磊", CancellationToken.None));
        s.SetActive(new SetActiveAssistantRequest("", null), "管理员");
        ex = await Assert.ThrowsAsync<FlowRuntimeException>(() => d.DraftAsync(new FlowDraftRequest("p", new[] { new AssistantMessageDto("user", "x") }), "王磊", CancellationToken.None));
        Assert.Equal(409, ex.Status);
    }
}
