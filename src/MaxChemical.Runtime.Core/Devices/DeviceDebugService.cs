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
///
/// 这样建出来的设备，画布上删掉以后要跟着卸掉（UnloadAsync / UnloadRemovedAsync），不然它一直连着、串口一直被占着。
/// </summary>
public sealed class DeviceDebugService
{
    private readonly DeviceRegistry _registry;
    private readonly FlowRuntime _flows;
    private readonly ManualCommandService _manual;
    private readonly ProjectStore _projects;
    private readonly IOptionsMonitor<DeviceHostOptions> _options;
    // 调试时建出来的设备 → 是按哪个项目建的（项目存好时，看它们还在不在画布上）
    private readonly System.Collections.Concurrent.ConcurrentDictionary<string, string> _loadedFor = new(StringComparer.Ordinal);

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
        if (!Deployed(deviceId)) _loadedFor[deviceId] = projectId;
        return new DeviceDebugLoadDto(dto, existing == null, note);
    }

    /// <summary>
    /// 画布上删掉了一台设备：它要是没部署、只是调试时建出来的，就从 Runtime 卸掉（断开；只有它在用的串口 / 网关口跟着放掉）。
    /// 返回是不是真的卸了一台。Runtime 里本来就没有这台：什么都不做。部署带出来的、流程在用的不卸，说明原因（409）。
    /// </summary>
    public async Task<bool> UnloadAsync(string deviceId, CancellationToken ct)
    {
        if (string.IsNullOrWhiteSpace(deviceId)) throw FlowRuntimeException.BadRequest("没说是哪台设备");
        if (_registry.Get(deviceId) == null)
        {
            _loadedFor.TryRemove(deviceId, out _);
            return false;
        }
        if (Deployed(deviceId)) throw FlowRuntimeException.Conflict("这台设备是部署带出来的，现在还连着；重新部署以后才会卸掉");
        if (_manual.UsedBy(deviceId) is { } flow) throw FlowRuntimeException.Conflict($"流程「{flow}」在用这台设备，现在不卸；流程结束以后重新部署一次");
        var removed = await _registry.RemoveAsync(deviceId, ct).ConfigureAwait(false);
        _loadedFor.TryRemove(deviceId, out _);
        return removed;
    }

    /// <summary>
    /// 项目存好以后调：按这个项目调试时建出来的设备，存档里已经没有的（画布上删掉了），从 Runtime 卸掉。
    /// 部署带出来的、流程在用的照旧不动。返回卸掉的设备 ID。存档读不了就什么都不做。
    /// </summary>
    public async Task<IReadOnlyList<string>> UnloadRemovedAsync(string projectId, string json, CancellationToken ct)
    {
        var mine = _loadedFor.Where(kv => kv.Value == projectId).Select(kv => kv.Key).ToList();
        if (mine.Count == 0) return Array.Empty<string>();
        HashSet<string> still;
        try
        {
            using var doc = JsonDocument.Parse(json, new JsonDocumentOptions { AllowTrailingCommas = true, CommentHandling = JsonCommentHandling.Skip });
            still = ProjectDeviceReader.Read(doc.RootElement).Select(d => d.Id).ToHashSet(StringComparer.Ordinal);
        }
        catch (Exception ex) when (ex is JsonException or FormatException or InvalidOperationException)
        {
            return Array.Empty<string>();
        }
        var unloaded = new List<string>();
        foreach (var id in mine.Where(id => !still.Contains(id)))
        {
            try
            {
                if (await UnloadAsync(id, ct).ConfigureAwait(false)) unloaded.Add(id);
            }
            catch (FlowRuntimeException)
            {
                // 部署带出来的 / 流程在用的：留着，等重新部署
            }
        }
        return unloaded;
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
