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
    string? Version);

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
    DateTimeOffset Now);

public sealed record AddQueueItemRequest(string ProjectId, string? Note, int Count = 1);

public sealed record QueueOrderRequest(IReadOnlyList<string> Ids);

public sealed record QueueSettingsRequest(string? OnError, bool? PauseAfterCurrent);
