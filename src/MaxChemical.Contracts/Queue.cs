namespace MaxChemical.Contracts;

/// <summary>
/// 队列里的一个（画板 Helm-Queue）。Status：Waiting 等着 / Starting 在部署 / Running 在跑 / Done 做完 / Failed 出错 / Stopped 被停（出问题时选了「跳过」的也记成 Failed，队列接着下一个）。
/// </summary>
public sealed record QueueItemDto(
    string Id,
    string ProjectId,
    string ProjectName,
    string? Note,
    string AddedBy,
    DateTimeOffset AddedAt,
    string Status,
    string? RunId,
    DateTimeOffset? StartedAt,
    DateTimeOffset? EndedAt,
    string? Result,
    // 按这个项目以前做完的几次算的平均时长；没跑完过的为空
    double? EstimateSeconds,
    int EstimateFrom,
    // 会跑哪一版：v3（发布的）或「草稿」（没发布过的）
    string? Version,
    // run：排进来的流程；rinse：换下一个之前队列自己加的冲洗管路；doe：轮到时跑这个 DOE 的下一次
    string Kind = "run",
    string? DoeId = null,
    // 等前一个做完再开始（默认）；不勾的：前一个开始了、设备不冲突就一起跑
    bool AfterPrevious = true);

/// <param name="On">队列开着：一个做完自动接下一个。</param>
/// <param name="PauseAfterCurrent">这个做完就把队列停下（不接下一个）。</param>
/// <param name="OnError">出问题时：pause 停下队列、等人来看；skip 跳过这一个、接着下一个。</param>
/// <param name="Held">队列停着的原因（谁停的、哪一个出错了…）。</param>
/// <param name="Waiting">队列开着但现在没在接下一个的原因（流程暂停着、有别的流程在跑…）。</param>
public sealed record RunQueueDto(
    IReadOnlyList<QueueItemDto> Items,
    bool On,
    bool PauseAfterCurrent,
    string OnError,
    string? Held,
    DateTimeOffset? HeldAt,
    string? Waiting,
    DateTimeOffset Now,
    // 换下一个之前先跑的冲洗流程（项目）；没设就不冲洗。RinseEstimateSeconds：按它以前做完的几次估的
    string? RinseProjectId = null,
    string? RinseProjectName = null,
    double? RinseEstimateSeconds = null,
    // 队列里跑过流程、还没冲洗：下一个开始之前会先冲洗
    bool NeedsRinse = false);

public sealed record AddQueueItemRequest(string ProjectId, string? Note, int Count = 1);

/// <summary>
/// 排进来之前先看一眼（只提醒，不拦）：这个项目要用的设备现在有没有被正在跑的实验占着、
/// 和排着的、能同时放行的哪个抢同一台设备。Devices 是会用到的设备名；Warnings 空着就是没发现冲突。
/// </summary>
public sealed record QueueCheckDto(IReadOnlyList<string> Devices, IReadOnlyList<string> Warnings);

/// <summary>从 DOE 加几次：轮到时跑这个 DOE 的下一次（排着的那组，或者模型按当时已有的结果给的下一组）。</summary>
public sealed record AddQueueDoeRequest(string DoeId, int Count = 1, string? Note = null);

public sealed record QueueOrderRequest(IReadOnlyList<string> Ids);

/// <param name="RinseProjectId">换下一个之前先跑的冲洗流程；"" = 不冲洗，null = 不改。</param>
public sealed record QueueSettingsRequest(string? OnError, bool? PauseAfterCurrent, string? RinseProjectId = null);
