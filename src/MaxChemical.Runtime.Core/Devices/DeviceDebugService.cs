using System.Text.Json;
using MaxChemical.Contracts;
using MaxChemical.Runtime.Core.Flows;
using MaxChemical.Runtime.Core.Projects;
using Microsoft.Extensions.Options;

namespace MaxChemical.Runtime.Core.Devices;

/// <summary>
/// 设备面板里两件不用部署就能做的事：
/// 把画布上的一台设备按项目里现在的设置建出来（之后连接、看读数、发命令和部署过的一样），
/// 和把一台设备单独切到模拟或真机。
/// 流程在用的设备都不动；已部署的项目里的设备不拿草稿的设置去换（那要重新部署）。
/// </summary>
public sealed class DeviceDebugService
{
    private readonly DeviceRegistry _registry;
    private readonly FlowRuntime _flows;
    private readonly ManualCommandService _manual;
    private readonly ProjectStore _projects;
    private readonly IOptionsMonitor<DeviceHostOptions> _options;

    public DeviceDebugService(DeviceRegistry registry, FlowRuntime flows, ManualCommandService manual, ProjectStore projects, IOptionsMonitor<DeviceHostOptions> options)
    {
        _registry = registry;
        _flows = flows;
        _manual = manual;
        _projects = projects;
        _options = options;
    }

    /// <summary>这台设备是不是部署带出来的（已部署项目的存档里有，或者写在配置 Devices:Instances 里）。</summary>
    private bool Deployed(string deviceId)
        => _flows.GetDeployedArchive()?.Devices.Any(d => d.Id == deviceId) == true
           || _options.CurrentValue.Instances.Any(i => i.Id == deviceId);

    /// <summary>按项目草稿里的设置把这台设备建出来；已经有而且设置一样就什么都不做。</summary>
    public async Task<DeviceDebugLoadDto> LoadAsync(string projectId, string deviceId, CancellationToken ct)
    {
        if (_projects.Read(projectId) is not { } json) throw FlowRuntimeException.NotFound($"没有项目「{projectId}」");
        IReadOnlyList<DeviceInstanceConfig> devices;
        try
        {
            using var doc = JsonDocument.Parse(json, new JsonDocumentOptions { AllowTrailingCommas = true, CommentHandling = JsonCommentHandling.Skip });
            devices = ProjectDeviceReader.Read(doc.RootElement);
        }
        catch (JsonException ex)
        {
            throw FlowRuntimeException.BadRequest("存档读不了：" + ex.Message);
        }
        var config = devices.FirstOrDefault(d => d.Id == deviceId)
                     ?? throw FlowRuntimeException.NotFound($"项目里没有设备「{deviceId}」（刚拖上来的要等画布存好）");

        string? note = null;
        var existing = _registry.ConfigOf(deviceId);
        if (existing != null && !DeviceRegistry.SameConfig(config, existing))
        {
            if (Deployed(deviceId))
                note = "这台设备现在按已部署的设置在用；画布上改过的设置要重新部署才生效";
            else if (_manual.UsedBy(deviceId) is { } flow)
                note = $"流程「{flow}」在用这台设备，先照原来的设置；流程结束以后再打开就按新设置";
            else
                existing = null;   // 调试时建出来的、设置改了：按新设置重建
        }
        if (existing == null)
        {
            try
            {
                await _registry.PutAsync(config, ct).ConfigureAwait(false);
            }
            catch (InvalidOperationException ex)
            {
                throw FlowRuntimeException.Conflict(ex.Message);
            }
        }
        var dto = _registry.Get(deviceId) ?? throw FlowRuntimeException.Conflict($"设备「{deviceId}」没建出来");
        return new DeviceDebugLoadDto(dto, existing == null, note);
    }

    /// <summary>把一台设备切到模拟或真机。流程在用时不让切。设备还没建出来也能选（建的时候按这个）。</summary>
    public async Task<DeviceDto?> SetSimulationAsync(string deviceId, bool simulation, CancellationToken ct)
    {
        if (string.IsNullOrWhiteSpace(deviceId)) throw FlowRuntimeException.BadRequest("没说是哪台设备");
        if (_registry.Get(deviceId) is { } now && now.Simulation != simulation && _manual.UsedBy(deviceId) is { } flow)
            throw FlowRuntimeException.Conflict($"流程「{flow}」在用这台设备，现在不能切{(simulation ? "模拟" : "真机")}；等流程结束或停止以后再切");
        try
        {
            await _registry.SetSimulationAsync(deviceId, simulation, ct).ConfigureAwait(false);
        }
        catch (InvalidOperationException ex)
        {
            throw FlowRuntimeException.Conflict(ex.Message);
        }
        return _registry.Get(deviceId);
    }
}
