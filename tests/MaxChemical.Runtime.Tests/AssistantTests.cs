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

/// <summary>小桐：模型设置（密钥只进不出、加密存盘）、换模型、带上运行和报警的情况、关掉发数据、出错说人话。不连网：用假的服务商。</summary>
public class AssistantTests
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

    [Fact]
    public async Task Models_keys_context_and_errors()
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

        Assert.False(s.Status().Ready);
        Assert.Throws<FlowRuntimeException>(() => s.SaveModel(new SaveAssistantModelRequest(null, "DeepSeek", "openai", null, "deepseek-chat", "sk-1"), "管理员"));   // OpenAI 兼容要地址
        Assert.Throws<FlowRuntimeException>(() => s.SaveModel(new SaveAssistantModelRequest(null, "x", "gemini", null, "m", null), "管理员"));
        var claude = s.SaveModel(new SaveAssistantModelRequest(null, "Claude Opus 5.5", "anthropic", null, "claude-opus-5-5", "sk-ant-secret-ABCD"), "管理员");
        Assert.True(claude.HasKey);
        Assert.Equal("…ABCD", claude.KeyHint);
        Assert.DoesNotContain("sk-ant-secret", File.ReadAllText(file));               // 原文不落盘
        Assert.True(s.Status().Ready);                                                 // 第一个自动选上
        var ds = s.SaveModel(new SaveAssistantModelRequest(null, "DeepSeek", "openai", "https://api.deepseek.com/", "deepseek-chat", "sk-ds-test-0001"), "管理员");
        Assert.Equal("https://api.deepseek.com", ds.BaseUrl);
        s.SaveModel(new SaveAssistantModelRequest(claude.Id, "Claude Opus 5.5", "anthropic", null, "claude-opus-5-5", null), "管理员");   // null：密钥不动
        Assert.True(s.Settings().Models.First(m => m.Id == claude.Id).HasKey);
        Assert.Throws<FlowRuntimeException>(() => s.SaveModel(new SaveAssistantModelRequest(null, "x", "openai", "http://example.com/v1", "m", null), "管理员"));       // 公网要 https
        Assert.Throws<FlowRuntimeException>(() => s.SaveModel(new SaveAssistantModelRequest(null, "x", "openai", "https://u:p@example.com/v1", "m", null), "管理员"));  // 不带用户名密码
        Assert.False(s.Settings().SendData);                                           // 默认不发实验数据
        s.SetActive(new SetActiveAssistantRequest(null, true), "管理员");

        // 带上这次运行和报警
        projects.Save("p", Project(new[] { "pump1" }, Dev("a", "pump1", "Start")));
        await deployer.DeployAsync("p", false, CancellationToken.None);
        await h.StartAsync();
        await h.WaitEndAsync();
        alarms.RaiseSystem("test:1", AlarmPriority.Critical, "T1 超温", "T1 > 80", null);
        var r = await s.ChatAsync(new AssistantChatRequest(new AssistantContextRequest("run", null), new[] { new AssistantMessageDto("user", "T1 为什么超了？") }), "王磊", CancellationToken.None);
        Assert.Equal("通了", r.Text);
        Assert.Equal("sk-ant-secret-ABCD", fake.Key);
        Assert.Equal("claude-opus-5-5", fake.Model!.Model);
        Assert.Contains("测试流程", fake.System);
        Assert.Contains("T1 超温", fake.System);
        Assert.Contains("这次运行", r.Sees);
        Assert.Contains("报警", r.Sees);

        // 换成 DeepSeek；关掉发数据
        s.SetActive(new SetActiveAssistantRequest(ds.Id, false), "管理员");
        r = await s.ChatAsync(new AssistantChatRequest(new AssistantContextRequest("run", null), new[] { new AssistantMessageDto("user", "在吗") }), "王磊", CancellationToken.None);
        Assert.Equal("deepseek-chat", fake.Model!.Model);
        Assert.Equal("https://api.deepseek.com", fake.Model.BaseUrl);
        Assert.DoesNotContain("T1 超温", fake.System);
        Assert.Contains("没发实验数据", r.Sees);

        // 出错：说人话；拒答：给一句话
        fake.Reply = () => throw new ChatProviderException(401, "401 invalid x-api-key");
        var ex = await Assert.ThrowsAsync<FlowRuntimeException>(() => s.ChatAsync(new AssistantChatRequest(new AssistantContextRequest("page", null), new[] { new AssistantMessageDto("user", "在吗") }), "王磊", CancellationToken.None));
        Assert.Contains("密钥不对", ex.Message);
        Assert.False((await s.TestAsync(ds.Id, CancellationToken.None)).Ok);
        fake.Reply = () => new ChatResult("", "refusal");
        r = await s.ChatAsync(new AssistantChatRequest(new AssistantContextRequest("page", null), new[] { new AssistantMessageDto("user", "在吗") }), "王磊", CancellationToken.None);
        Assert.Contains("不回答", r.Text);

        // 换地址、没填新密钥：原来的密钥不带过去
        var moved = s.SaveModel(new SaveAssistantModelRequest(claude.Id, "Claude Opus 5.5", "anthropic", "https://gateway.example.com", "claude-opus-5-5", null), "管理员");
        Assert.False(moved.HasKey);

        // 重启以后还在；删掉在用的：关掉，不自动换成别的
        s = New();
        Assert.Equal(2, s.Settings().Models.Count);
        Assert.Equal(ds.Id, s.Settings().ActiveId);
        s.DeleteModel(ds.Id, "管理员");
        Assert.Null(s.Settings().ActiveId);
        s.SaveModel(new SaveAssistantModelRequest(null, "本机", "openai", "http://127.0.0.1:11434/v1", "qwen", null), "管理员");   // 本机可以 http
        Assert.Null(s.Settings().ActiveId);                                            // 加模型不会悄悄打开
    }
}
