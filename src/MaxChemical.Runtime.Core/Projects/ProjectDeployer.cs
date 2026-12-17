using System.Text.Json;
using MaxChemical.Contracts;
using MaxChemical.Runtime.Core.Devices;
using MaxChemical.Runtime.Core.Flows;
using Microsoft.Extensions.Options;

namespace MaxChemical.Runtime.Core.Projects;

/// <summary>
/// 部署一个项目：发布过的部署最新发布的版本，没发布过的部署草稿；
/// 发布过的项目要跑草稿（draft=true）只能在模拟的设备上试跑：用到的设备里有真机就不让开始。部署接口和队列共用。
/// </summary>
public sealed class ProjectDeployer
{
    private readonly ProjectStore _store;
    private readonly FlowReviewStore _reviews;
    private readonly FlowRuntime _flows;
    private readonly IOptionsMonitor<DeviceHostOptions> _devices;

    public ProjectDeployer(ProjectStore store, FlowReviewStore reviews, FlowRuntime flows, IOptionsMonitor<DeviceHostOptions> devices)
    {
        _store = store;
        _reviews = reviews;
        _flows = flows;
        _devices = devices;
    }

    /// <summary>部署时连不连设备（测试里不连）。</summary>
    internal bool LoadDevices { get; set; } = true;

    /// <summary>会跑哪一版：「v3」或 null（草稿）。</summary>
    public string? VersionOf(string id) => _reviews.Latest(id) is { } l ? $"v{l.Version}" : null;

    /// <returns>部署结果和一句话（给审计）。</returns>
    public async Task<(DeploymentDto Deployment, string Change)> DeployAsync(string id, bool draft, CancellationToken ct)
    {
        var (archive, json, label, change) = Prepare(id, draft);
        // 发布过的项目的草稿：只能在模拟的设备上试跑（开始时逐台看，有真机就不让开始）
        var trialOnly = label == null && _reviews.Latest(id) != null;
        return (await _flows.DeployAsync(archive, loadDevices: LoadDevices, ct, json, label, trialOnly).ConfigureAwait(false), change);
    }

    /// <summary>
    /// 部署这个项目最新发布的版本，马上开始（队列、DOE 用）：中间不让别人换部署。
    /// 现在部署的已经是这一版就不重新部署（不重连设备）。用到的设备被别的实验占着时抛 UnitBusyException。
    /// </summary>
    public async Task<(DeploymentDto Deployment, FlowRunDto Run)> DeployAndStartAsync(string id, StartRunRequest request, CancellationToken ct)
    {
        var (archive, json, label, _) = Prepare(id, draft: false);
        return await _flows.DeployAndStartAsync(archive, LoadDevices, request, ct, json, label, reuse: true).ConfigureAwait(false);
    }

    /// <summary>这个项目会跑的那一版的存档（排程看它用哪些设备）。</summary>
    public ProjectArchive ArchiveOf(string id) => Prepare(id, draft: false).Archive;

    private (ProjectArchive Archive, string Json, string? Label, string Change) Prepare(string id, bool draft)
    {
        if (_store.Read(id) is not { } json) throw FlowRuntimeException.NotFound($"没有项目「{id}」");
        string? label = null;
        var latest = _reviews.Latest(id);
        if (draft && latest != null)
        {
            // 草稿照部署；能不能跑在开始时看：用到的设备全是模拟的才行（FlowRuntime 的 TrialOnly）
        }
        else if (latest is { } l)
        {
            json = l.Json;
            label = $"v{l.Version}";
        }
        var change = label != null ? $"部署发布的 {label}" : draft ? "部署草稿（模拟试跑）" : "部署草稿（还没发布过）";
        ProjectArchive archive;
        try
        {
            archive = ProjectArchive.Parse(json);
        }
        catch (Exception ex) when (ex is JsonException or FormatException)
        {
            throw FlowRuntimeException.BadRequest("存档读不了：" + ex.Message);
        }
        return (archive, json, label, change);
    }
}
