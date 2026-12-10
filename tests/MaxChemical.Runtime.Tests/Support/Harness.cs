using System.Collections.Concurrent;
using System.Text.Json;
using MaxChemical.Contracts;
using MaxChemical.Runtime.Core.Flows;
using MaxChemical.Runtime.Core.Tags;
using Microsoft.Extensions.Logging.Abstractions;
using Microsoft.Extensions.Options;
using Microsoft.Extensions.Time.Testing;

namespace MaxChemical.Runtime.Tests.Support;

public sealed class TestOptions<T> : IOptionsMonitor<T> where T : class
{
    public TestOptions(T value) => CurrentValue = value;
    public T CurrentValue { get; set; }
    public T Get(string? name) => CurrentValue;
    public IDisposable? OnChange(Action<T, string?> listener) => null;
}

/// <summary>拼 .mcp 存档（旧程序 ProjectDocument 的 JSON 形状）。</summary>
public static class Mcp
{
    public static Dictionary<string, object?> Dev(string id, string device, string command, Dictionary<string, string>? parameters = null)
        => new()
        {
            ["NodeId"] = id, ["DisplayName"] = id, ["CommandType"] = "DeviceCommand",
            ["DeviceCommandName"] = command, ["BoundDeviceId"] = device,
            ["ParameterOverrides"] = parameters ?? new Dictionary<string, string>(),
            ["Children"] = new List<object>(), ["ExecutionProperties"] = new Dictionary<string, object?>(),
        };

    public static Dictionary<string, object?> Logic(string id, string type, Dictionary<string, object?>? props = null, params Dictionary<string, object?>[] children)
        => new()
        {
            ["NodeId"] = id, ["DisplayName"] = id, ["CommandType"] = "LogicCommand",
            ["LogicCommandType"] = type, ["LogicCommandProperties"] = props ?? new Dictionary<string, object?>(),
            ["Children"] = children.ToList(), ["ExecutionProperties"] = new Dictionary<string, object?>(),
        };

    public static Dictionary<string, object?> Exec(this Dictionary<string, object?> node, string key, object? value)
    {
        ((Dictionary<string, object?>)node["ExecutionProperties"]!)[key] = value;
        return node;
    }

    public static Dictionary<string, object?> Wait(string id, double seconds, string? unit = null)
        => Logic(id, "Wait", new() { ["WaitTime"] = seconds, ["TimeUnit"] = unit ?? "Seconds", ["ConditionLeftVariable"] = "" });

    public static string Project(IEnumerable<string> deviceIds, params Dictionary<string, object?>[] nodes)
    {
        var doc = new Dictionary<string, object?>
        {
            ["Id"] = "p1",
            ["Name"] = "测试项目",
            ["CanvasDesign"] = new Dictionary<string, object?>
            {
                ["Devices"] = deviceIds.Select(id => new Dictionary<string, object?> { ["DeviceId"] = id, ["DeviceType"] = nameof(FakeDevice), ["DeviceName"] = id }).ToList(),
                ["DeviceDisplayNames"] = deviceIds.ToDictionary(id => id, id => id.StartsWith("pump", StringComparison.Ordinal) ? "泵#" + id[4..] : id),
            },
            ["FlowDesign"] = new Dictionary<string, object?> { ["Id"] = "f1", ["Name"] = "测试流程", ["CommandNodes"] = nodes.ToList() },
        };
        return JsonSerializer.Serialize(doc);
    }
}

/// <summary>一套不接硬件的流程运行时：假设备、可快进的时钟、临时检查点目录。</summary>
public sealed class Harness : IAsyncDisposable
{
    public Harness(FlowOptions? options = null, string? dir = null, FakeFlowDevices? devices = null, FakeTimeProvider? time = null)
    {
        Dir = dir ?? Path.Combine(Path.GetTempPath(), "mc-flow-tests", Guid.NewGuid().ToString("N"));
        Directory.CreateDirectory(Dir);
        Options = options ?? new FlowOptions();
        Options.CheckpointFile = Path.Combine(Dir, "current-run.json");
        Options.CheckpointMinIntervalMs = 0;
        Devices = devices ?? new FakeFlowDevices();
        Time = time ?? new FakeTimeProvider(new DateTimeOffset(2026, 12, 1, 8, 0, 0, TimeSpan.Zero));
        var flowOptions = new TestOptions<FlowOptions>(Options);
        Interactions = new InteractionManager(Time, NullLogger<InteractionManager>.Instance);
        Store = new CheckpointStore(flowOptions, NullLogger<CheckpointStore>.Instance);
        Tags = new TagStore(new TestOptions<TagOptions>(new TagOptions()));
        Usage = new MaxChemical.Runtime.Core.Devices.DeviceUsageStore(Time, NullLogger<MaxChemical.Runtime.Core.Devices.DeviceUsageStore>.Instance, Path.Combine(Dir, "device-usage.json"));
        Runtime = new FlowRuntime(Devices, new NoopRegistry(), Interactions, Store, Tags, Time, flowOptions,
            new TestOptions<MaxChemical.Runtime.Core.Devices.DeviceHostOptions>(new()), NullLoggerFactory.Instance, usage: Usage);
        Runtime.NodeStatusChanged += (_, e) => NodeEvents.Enqueue(e);
        _writer = Runtime.RunCheckpointWriterAsync(_cts.Token);
    }

    private readonly CancellationTokenSource _cts = new();
    private readonly Task _writer;

    public string Dir { get; }
    public FlowOptions Options { get; }
    public FakeFlowDevices Devices { get; }
    public FakeTimeProvider Time { get; }
    public InteractionManager Interactions { get; }
    public CheckpointStore Store { get; }
    public MaxChemical.Runtime.Core.Devices.DeviceUsageStore Usage { get; }
    public TagStore Tags { get; }
    public FlowRuntime Runtime { get; }
    public ConcurrentQueue<NodeStatusChangedDto> NodeEvents { get; } = new();

    /// <summary>还有没有检查点文件（每次运行一个）。</summary>
    public bool HasCheckpoint => Store.Files().Count > 0;

    public async Task<DeploymentDto> DeployAsync(string json)
        => await Runtime.DeployAsync(ProjectArchive.Parse(json), loadDevices: false, CancellationToken.None);

    public Task<FlowRunDto> StartAsync(StartRunRequest? request = null) => Runtime.StartAsync(request ?? new StartRunRequest(), CancellationToken.None);

    public static async Task Until(Func<bool> condition, string what, int timeoutMs = 5000)
    {
        var deadline = DateTime.UtcNow.AddMilliseconds(timeoutMs);
        while (!condition())
        {
            if (DateTime.UtcNow > deadline) throw new TimeoutException("等不到：" + what);
            await Task.Delay(5);
        }
    }

    public async Task<FlowRunDto> WaitEndAsync()
    {
        await Until(() => Runtime.Current is { State: FlowRunState.Completed or FlowRunState.Stopped or FlowRunState.Error }, "运行结束");
        return Runtime.Current!;
    }

    public async Task<InteractionRequestDto> WaitInteractionAsync(InteractionKind kind)
    {
        InteractionRequestDto? found = null;
        await Until(() => (found = Interactions.GetPending().FirstOrDefault(i => i.Kind == kind)) != null, "交互请求 " + kind);
        return found!;
    }

    public async ValueTask DisposeAsync()
    {
        _cts.Cancel();
        try { await _writer; } catch (OperationCanceledException) { }
    }
}
