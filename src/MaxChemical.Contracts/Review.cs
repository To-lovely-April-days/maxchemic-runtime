namespace MaxChemical.Contracts;

// 流程审核（画板 Helm-FlowSubmit / FlowPublish / FlowReturned / FlowReply / FlowDiff）：
// 项目文件是草稿；提交审核时和上一个发布的版本自动比出改了哪几处，每处写为什么、起草人签名；
// 别的人（有「审核发布」权限）签名批准就发布成 v{N}，或者签名退回、一处一处给意见；起草人可以回复、改好再提交。
// 发布过的项目，部署时用最新发布的版本，草稿里的改动发布以后才会跑。

/// <summary>和上一版比出来的一处改动。</summary>
public sealed record FlowChangeDto(
    string Id,
    // added / removed / changed / moved / flow / canvas / first
    string Kind,
    string? NodeId,
    // 在新版本里是第几步（「开始」是第 1 步）；删掉的写旧版本里的
    int? Step,
    // 「第 4 步「升温到」 升温速度 5 → 4」
    string Text,
    string? Reason,
    // 审核人的意见：ok（同意）/ change（要改）/ null（没说）
    string? Verdict,
    string? Comment);

/// <summary>审核里的一条来回（提交、退回、回复、再提交、撤回）。</summary>
public sealed record ReviewMessageDto(string Kind, string By, string? Role, DateTimeOffset At, string? Text, string? ChangeId, bool Signed);

/// <summary>在审核中的一次提交（同一个项目同时只有一个）。</summary>
public sealed record FlowReviewDto(
    string ProjectId,
    // 批准以后是第几版
    int Version,
    int? BaseVersion,
    // Pending（等审核，草稿锁住）/ Returned（退回了，草稿可以改）
    string Status,
    string SubmittedBy,
    string SubmittedById,
    DateTimeOffset SubmittedAt,
    // 指定的审核人；null = 谁有空谁审
    string? Reviewer,
    string? ReviewerId,
    IReadOnlyList<FlowChangeDto> Changes,
    IReadOnlyList<ReviewMessageDto> Thread,
    string? ReturnComment,
    string? ReturnedBy,
    DateTimeOffset? ReturnedAt);

/// <summary>发布过的一个版本。</summary>
public sealed record FlowVersionDto(int Version, DateTimeOffset PublishedAt, string DraftedBy, string ApprovedBy, IReadOnlyList<FlowChangeDto> Changes);

public sealed record ReviewerDto(string Id, string Name, string Role);

/// <summary>一个项目的版本和审核：发布过的版本、在审核中的那次、草稿和最新版本比改了什么、草稿检查结果、能批准的人。</summary>
public sealed record ProjectReviewDto(
    string ProjectId,
    IReadOnlyList<FlowVersionDto> Versions,
    FlowReviewDto? Review,
    IReadOnlyList<FlowChangeDto> DraftChanges,
    FlowValidationDto? Check,
    string? CheckError,
    IReadOnlyList<ReviewerDto> Reviewers,
    // 部署时用哪个：最新发布的版本号；没发布过是 null（部署草稿）
    int? DeploysVersion);

/// <summary>提交审核：每处改动写为什么（按改动 Id），交给谁（null = 谁有空谁审）。正文里另带签名。</summary>
public sealed record SubmitReviewRequest(IReadOnlyDictionary<string, string>? Reasons, string? ReviewerId);

public sealed record ChangeVerdictDto(string Verdict, string? Comment);

/// <summary>退回：一句总的意见（必填），每处给「同意 / 要改」和意见。正文里另带签名。</summary>
public sealed record ReturnReviewRequest(string Comment, IReadOnlyDictionary<string, ChangeVerdictDto>? Verdicts);

public sealed record ReviewReplyRequest(string Text, string? ChangeId);

public sealed record DiffStepDto(string NodeId, int Step, int Depth, string Text, string? Mark);

/// <summary>两个版本一步一步对（左边旧的，右边新的；草稿写 "draft"）。</summary>
public sealed record FlowDiffDto(string ProjectId, string Left, string Right, IReadOnlyList<DiffStepDto> LeftSteps, IReadOnlyList<DiffStepDto> RightSteps, IReadOnlyList<FlowChangeDto> Changes);
