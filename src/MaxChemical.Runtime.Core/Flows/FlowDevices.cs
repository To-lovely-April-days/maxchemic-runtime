using DevicePlugins.Devices;
using MaxChemical.Contracts;
using MaxChemical.Runtime.Core.Devices;

namespace MaxChemical.Runtime.Core.Flows;

public sealed record FlowDeviceStatus(bool Exists, bool Simulation, DeviceRuntimeState State, string? LastError, string TypeName);

/// <summary>流程运行时看到的设备：全部经设备注册表（架构 3.2 原则 2）。单独成接口是为了执行器能脱离硬件做单元测试。</summary>
public interface IFlowDevices : IFlowDeviceCatalog
{
    IReadOnlyList<(string Id, IDevice Device)> All();
    FlowDeviceStatus GetStatus(string deviceId);
    void RequestConnect(string deviceId);
    Task<IReadOnlyList<SafeStateResultDto>> EnterSafeStateAsync(SafeStateRequestReason reason, IReadOnlyList<string>? deviceIds, CancellationToken ct);
    /// <summary>运行期间持有：不能重新部署 / 卸载设备。</summary>
    IDisposable AcquireRunLease(string owner);

    /// <summary>这台设备部署时的设置（写进检查点）。</summary>
    DeviceInstanceConfig? ConfigOf(string deviceId) => null;
}

public sealed class RegistryFlowDevices : IFlowDevices
{
    private readonly DeviceRegistry _registry;
    private readonly DeviceSupervisor _supervisor;
    private readonly SafeStateService _safeState;

    public RegistryFlowDevices(DeviceRegistry registry, DeviceSupervisor supervisor, SafeStateService safeState)
    {
        _registry = registry;
        _supervisor = supervisor;
        _safeState = safeState;
    }

    public bool TryGetDevice(string deviceId, out IDevice device) => _registry.TryGet(deviceId, out device);

    public IReadOnlyList<(string Id, IDevice Device)> All() => _registry.Slots.Select(s => (s.Id, s.Device)).ToList();

    public FlowDeviceStatus GetStatus(string deviceId)
        => _registry.TryGetSlot(deviceId, out var slot)
            ? new FlowDeviceStatus(true, slot.Simulation, slot.State, slot.LastError, Devices.DeviceTypeNames.Of(slot.Device))
            : new FlowDeviceStatus(false, false, DeviceRuntimeState.Disconnected, null, "");

    public void RequestConnect(string deviceId) => _supervisor.RequestConnect(deviceId);

    public Task<IReadOnlyList<SafeStateResultDto>> EnterSafeStateAsync(SafeStateRequestReason reason, IReadOnlyList<string>? deviceIds, CancellationToken ct)
        => _safeState.EnterSafeStateAsync(reason, deviceIds, ct);

    public IDisposable AcquireRunLease(string owner) => _registry.AcquireRunLease(owner);

    public DeviceInstanceConfig? ConfigOf(string deviceId) => _registry.ConfigOf(deviceId);
}
