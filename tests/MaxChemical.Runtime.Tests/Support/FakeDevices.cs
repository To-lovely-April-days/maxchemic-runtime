using System.Collections.Concurrent;
using System.Collections.ObjectModel;
using System.ComponentModel;
using DevicePlugins.Devices;
using MaxChemical.Contracts;
using MaxChemical.Core;
using MaxChemical.Runtime.Core.Flows;

namespace MaxChemical.Runtime.Tests.Support;

/// <summary>测试用的设备：命令由测试指定，每次执行记进 Calls。</summary>
public sealed class FakeDevice : IDevice
{
    public FakeDevice(string id) => DeviceId = id;

    public string DeviceId { get; set; }
    public string Name => "假设备 " + DeviceId;
    public List<RegionType> AllowedRegions { get; } = new();
    public string Manufacturer => "test";
    public string ImageLocation => "";
    public string Category => "test";
    public DeviceParameters Parameters { get; } = new();
    public List<DeviceCommand> Commands { get; } = new();
    public ConcurrentQueue<string> Calls { get; } = new();
    public Dictionary<string, object> State { get; } = new();
    public int PauseCalls, ResumeCalls, StopCalls;
    public bool HasActiveState = true;

    /// <summary>加一条命令：参数（数值，默认 0）+ 行为（默认原样返回一个 ok=true）。</summary>
    public FakeDevice Command(string name, Func<DeviceParameters, Task<DeviceParameters>>? action = null, params string[] numberParams)
    {
        var input = new DeviceParameters { Variables = new ObservableCollection<ParameterBase>(numberParams.Select(p => (ParameterBase)new NumberParameter(p, 0, 1000, 1))) };
        Commands.Add(new DeviceCommand
        {
            Name = name,
            InputParameters = input,
            AsyncAction = async p =>
            {
                Calls.Enqueue(name + "(" + string.Join(",", p.Variables.Select(v => $"{v.Name}={Values(v.Value)}")) + ")");
                if (action != null) return await action(p);
                return Output(("ok", true));
            },
        });
        return this;
    }

    private static string Values(object? v) => v is double d ? d.ToString(System.Globalization.CultureInfo.InvariantCulture) : v?.ToString() ?? "null";

    public static DeviceParameters Output(params (string Name, object? Value)[] values)
        => new() { Variables = new ObservableCollection<ParameterBase>(values.Select(v => (ParameterBase)new StringParameter(v.Name) { Value = v.Value })) };

    public void Initialize() { }
    public void Shutdown() { }
    public DeviceConnectionStatus ConnectionStatus => DeviceConnectionStatus.Connected;
    public bool IsConnected => true;
    public DateTime? ConnectedTime => DateTime.Now;
    public DateTime? LastHeartbeatTime => DateTime.Now;
    public int ConnectionTimeout { get; set; }
    public event EventHandler<DeviceConnectionStatusChangedEventArgs>? ConnectionStatusChanged { add { } remove { } }
    public Task<bool> ConnectAsync() => Task.FromResult(true);
    public Task<bool> DisconnectAsync() => Task.FromResult(true);
    public Task<bool> CheckConnectionAsync() => Task.FromResult(true);
    public bool IsSimulationMode { get; set; } = true;
    public List<DeviceActiveState> ActiveStates => HasActiveState ? new List<DeviceActiveState> { new() { StateName = "Running" } } : new();
    public Task<bool> PauseAllActiveStatesAsync() { Interlocked.Increment(ref PauseCalls); return Task.FromResult(true); }
    public Task<bool> ResumeAllPausedStatesAsync() { Interlocked.Increment(ref ResumeCalls); return Task.FromResult(true); }
    public Task<bool> StopAllActiveStatesAsync() { Interlocked.Increment(ref StopCalls); return Task.FromResult(true); }
    public event EventHandler<DeviceStateChangedEventArgs>? StateChanged { add { } remove { } }
    public DeviceState GetCurrentState() => new() { States = new Dictionary<string, object>(State) };
    public event EventHandler<DeviceControlStateChangedEventArgs>? ControlStateChanged { add { } remove { } }
    public bool SupportsZLanGateway => false;
    public event PropertyChangedEventHandler? PropertyChanged { add { } remove { } }
}

/// <summary>测试用的设备注册表 + 安全态。</summary>
public sealed class FakeFlowDevices : IFlowDevices
{
    public Dictionary<string, FakeDevice> Devices { get; } = new();
    public Dictionary<string, DeviceRuntimeState> States { get; } = new();
    public ConcurrentQueue<string> SafeStateCalls { get; } = new();
    public int Leases;
    /// <summary>这几台算真机（别的都是模拟）。</summary>
    public HashSet<string> Real { get; } = new();

    public FakeDevice Add(string id)
    {
        var d = new FakeDevice(id);
        Devices[id] = d;
        return d;
    }

    public bool TryGetDevice(string deviceId, out IDevice device)
    {
        if (Devices.TryGetValue(deviceId, out var d)) { device = d; return true; }
        device = null!;
        return false;
    }

    public IReadOnlyList<(string Id, IDevice Device)> All() => Devices.Select(p => (p.Key, (IDevice)p.Value)).ToList();

    public FlowDeviceStatus GetStatus(string deviceId)
        => Devices.ContainsKey(deviceId)
            ? new FlowDeviceStatus(true, !Real.Contains(deviceId), States.TryGetValue(deviceId, out var s) ? s : DeviceRuntimeState.Connected, null, nameof(FakeDevice))
            : new FlowDeviceStatus(false, false, DeviceRuntimeState.Disconnected, null, "");

    public void RequestConnect(string deviceId) { }

    public Task<IReadOnlyList<SafeStateResultDto>> EnterSafeStateAsync(SafeStateRequestReason reason, IReadOnlyList<string>? deviceIds, CancellationToken ct)
    {
        SafeStateCalls.Enqueue(reason + ":" + string.Join(",", deviceIds ?? Array.Empty<string>()));
        return Task.FromResult<IReadOnlyList<SafeStateResultDto>>(Array.Empty<SafeStateResultDto>());
    }

    public IDisposable AcquireRunLease(string owner)
    {
        Interlocked.Increment(ref Leases);
        return new Lease(this);
    }

    private sealed class Lease : IDisposable
    {
        private FakeFlowDevices? _o;
        public Lease(FakeFlowDevices o) => _o = o;
        public void Dispose()
        {
            if (Interlocked.Exchange(ref _o, null) is { } o) Interlocked.Decrement(ref o.Leases);
        }
    }
}

/// <summary>FlowRuntime 部署设备时要的注册表：测试里不重新部署设备，只实现接口。</summary>
public sealed class NoopRegistry : MaxChemical.Runtime.Core.Devices.IDeviceRegistry
{
    public IReadOnlyList<DeviceDto> GetAll() => Array.Empty<DeviceDto>();
    public DeviceDto? Get(string deviceId) => null;
    public bool TryGet(string deviceId, out IDevice device) { device = null!; return false; }
    public Task<IReadOnlyList<string>> LoadAsync(IReadOnlyList<DeviceInstanceConfig> configs, CancellationToken ct) => Task.FromResult<IReadOnlyList<string>>(Array.Empty<string>());
    public Task UnloadAsync(CancellationToken ct) => Task.CompletedTask;
    public IDisposable AcquireRunLease(string owner) => new NoopDisposable();
    public event EventHandler? Changed { add { } remove { } }
    public event EventHandler<DeviceStatusChangedDto>? StatusChanged { add { } remove { } }
    private sealed class NoopDisposable : IDisposable { public void Dispose() { } }
}
