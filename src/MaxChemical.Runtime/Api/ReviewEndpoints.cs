using System.Text.Json;
using MaxChemical.Contracts;
using MaxChemical.Runtime.Core.Accounts;
using MaxChemical.Runtime.Core.Flows;
using MaxChemical.Runtime.Core.Projects;

namespace MaxChemical.Runtime.Api;

/// <summary>
/// 流程审核（画板 Helm-FlowSubmit / FlowPublish / FlowReturned / FlowReply / FlowDiff）。
/// 提交要工艺员签名（我执行）；批准发布、退回要「审核发布」权限签名（我批准 / 我审核），不能是提交的人；
/// 回复、撤回、放弃草稿不用签名。都记审计（改动清单在审计的「改了什么」里）。
/// </summary>
public static class ReviewEndpoints
{
    public static IEndpointRouteBuilder MapReviewEndpoints(this IEndpointRouteBuilder app)
    {
        var api = app.MapGroup("/api/v1/projects/{id}");

        api.MapGet("/review", (string id, HttpContext http, ProjectStore store, FlowReviewStore reviews, FlowValidator validator, AccountService accounts) => Guard(() =>
        {
            var draft = store.Read(id) ?? throw FlowRuntimeException.NotFound($"没有项目「{id}」");
            FlowValidationDto? check = null;
            string? checkError = null;
            IReadOnlyList<FlowChangeDto> changes = Array.Empty<FlowChangeDto>();
            try
            {
                check = validator.Validate(ProjectArchive.Parse(draft));
                changes = reviews.DraftChanges(id);
            }
            catch (Exception ex) when (ex is JsonException or FormatException)
            {
                checkError = "草稿读不了：" + ex.Message;
            }
            var reviewers = accounts.Users()
                .Where(u => !u.Disabled && Permissions.Refuse(u.Role, Permissions.FlowPublish) == null)
                .Select(u => new ReviewerDto(u.Id, AccountService.DisplayName(u), RoleName(u.Role)))
                .ToList();
            var versions = reviews.Versions(id);
            return new ProjectReviewDto(id, versions, reviews.Review(id), changes, check, checkError, reviewers, versions.LastOrDefault()?.Version);
        }));

        // 提交（或退回以后再提交）。正文 { reasons: { 改动Id: "为什么" }, reviewerId, signature }
        api.MapPost("/review/submit", (string id, SubmitReviewRequest body, HttpContext http, ProjectStore store, FlowReviewStore reviews, FlowValidator validator, AccountService accounts) => Guard(() =>
        {
            Need(http, Permissions.FlowSubmit);
            ReviewerDto? reviewer = null;
            if (!string.IsNullOrEmpty(body.ReviewerId))
            {
                var u = accounts.GetUser(body.ReviewerId) ?? throw FlowRuntimeException.BadRequest("没有这个审核人");
                if (u.Disabled || Permissions.Refuse(u.Role, Permissions.FlowPublish) != null) throw FlowRuntimeException.BadRequest($"{AccountService.DisplayName(u)} 不能批准发布");
                reviewer = new ReviewerDto(u.Id, AccountService.DisplayName(u), RoleName(u.Role));
            }
            var r = reviews.Submit(id, body, Me(http), reviewer == null ? null : new FlowReviewStore.Who(reviewer.Id, reviewer.Name, reviewer.Role),
                json => validator.Validate(ProjectArchive.Parse(json)));
            http.Target(Name(store, id) + $" v{r.Version}");
            http.Change($"交给{r.Reviewer ?? "谁有空谁"}审核 · " + Changes(r.Changes));
            return r;
        }));

        api.MapPost("/review/withdraw", (string id, HttpContext http, ProjectStore store, FlowReviewStore reviews) => Guard(() =>
        {
            var me = http.AuthSession();
            Need(http, Permissions.ProjectEdit);
            var r = reviews.Withdraw(id, Me(http), me?.Role >= UserRole.Admin);
            http.Target(Name(store, id) + $" v{r.Version}");
            return r;
        }));

        // 退回。正文 { comment, verdicts: { 改动Id: { verdict: "ok"|"change", comment } }, signature }
        api.MapPost("/review/return", (string id, ReturnReviewRequest body, HttpContext http, ProjectStore store, FlowReviewStore reviews) => Guard(() =>
        {
            Need(http, Permissions.FlowPublish);
            var r = reviews.Return(id, body, Me(http));
            http.Target(Name(store, id) + $" v{r.Version}");
            http.Change($"退回给{r.SubmittedBy}：{Cut(r.ReturnComment ?? "", 80)}");
            return r;
        }));

        api.MapPost("/review/reply", (string id, ReviewReplyRequest body, HttpContext http, ProjectStore store, FlowReviewStore reviews) => Guard(() =>
        {
            Need(http, Permissions.ProjectEdit);
            var r = reviews.Reply(id, body, Me(http));
            http.Target(Name(store, id) + $" v{r.Version}");
            http.Change(Cut(body.Text?.Trim() ?? "", 80));
            return r;
        }));

        api.MapPost("/review/publish", (string id, HttpContext http, ProjectStore store, FlowReviewStore reviews) => Guard(() =>
        {
            Need(http, Permissions.FlowPublish);
            var v = reviews.Publish(id, Me(http));
            http.Target(Name(store, id) + $" v{v.Version}");
            http.Change($"{v.DraftedBy} 起草、{v.ApprovedBy} 批准 · " + Changes(v.Changes));
            return v;
        }));

        // 不要这次的改动了：草稿换回最新发布的版本
        api.MapPost("/review/discard", (string id, HttpContext http, ProjectStore store, FlowReviewStore reviews) => Guard(() =>
        {
            Need(http, Permissions.ProjectEdit);
            var n = reviews.Discard(id, Me(http), http.AuthSession()?.Role >= UserRole.Admin);
            http.Target(Name(store, id));
            http.Change($"草稿换回 v{n}");
            return new { version = n };
        }));

        // 版本对比：left / right 是 "v7" / "draft" / "pending"；不给就是最新发布的版本对草稿（在等审核时对提交的那份）
        api.MapGet("/diff", (string id, string? left, string? right, FlowReviewStore reviews) => Guard(() =>
        {
            var latest = reviews.Versions(id).LastOrDefault();
            var l = left ?? (latest != null ? $"v{latest.Version}" : null);
            var r = right ?? (reviews.Review(id) is { Status: "Pending" } ? "pending" : "draft");
            var rj = reviews.Snapshot(id, r) ?? throw FlowRuntimeException.NotFound($"没有「{r}」");
            var lj = l == null ? null : reviews.Snapshot(id, l) ?? throw FlowRuntimeException.NotFound($"没有「{l}」");
            var (changes, ls, rs) = FlowReviewStore.Diff(lj, rj);
            // 在审核中的那次：带上起草人写的为什么
            if (reviews.Review(id) is { } rv && (r is "pending" or "draft"))
            {
                var by = rv.Changes.ToDictionary(c => c.Id);
                changes = changes.Select(c => by.TryGetValue(c.Id, out var x) ? c with { Reason = x.Reason, Verdict = x.Verdict, Comment = x.Comment } : c).ToList();
            }
            else if (r.StartsWith('v') && reviews.Versions(id).FirstOrDefault(v => $"v{v.Version}" == r) is { } pv)
            {
                var by = pv.Changes.ToDictionary(c => c.Id);
                changes = changes.Select(c => by.TryGetValue(c.Id, out var x) ? c with { Reason = x.Reason } : c).ToList();
            }
            return new FlowDiffDto(id, l ?? "", r, ls, rs, changes);
        }));

        return app;
    }

    /// <summary>接口自己也查一遍权限（ApiGate 之外再挡一道）。</summary>
    private static void Need(HttpContext http, string key)
    {
        var s = http.AuthSession() ?? throw new FlowRuntimeException(401, "先登录");
        if (Permissions.Refuse(s.Role, key) is { } no) throw new FlowRuntimeException(403, no);
    }

    private static FlowReviewStore.Who Me(HttpContext http)
    {
        var s = http.AuthSession() ?? throw new FlowRuntimeException(401, "先登录");
        return new FlowReviewStore.Who(s.UserId, s.DisplayName, RoleName(s.Role));
    }

    private static string RoleName(UserRole r) => r switch { UserRole.Admin => "管理员", UserRole.Engineer => "工艺员", UserRole.Operator => "操作员", _ => "只能看" };

    private static string Name(ProjectStore store, string id)
    {
        try { return store.Read(id) is { } json ? ProjectArchive.Parse(json).ProjectName ?? id : id; }
        catch (Exception ex) when (ex is JsonException or FormatException) { return id; }
    }

    private static string Changes(IReadOnlyList<FlowChangeDto> cs) =>
        $"改了 {cs.Count} 处：" + Cut(string.Join("；", cs.Select(c => c.Text + (c.Reason != null ? $"（{c.Reason}）" : ""))), 400);

    private static string Cut(string s, int max) => s.Length <= max ? s : s[..max] + "…";

    private static IResult Guard<T>(Func<T> action)
    {
        try
        {
            return Results.Ok(action());
        }
        catch (FlowRuntimeException ex)
        {
            return Results.Problem(ex.Message, statusCode: ex.Status);
        }
        catch (Exception ex) when (ex is JsonException or FormatException)
        {
            return Results.Problem("存档读不了：" + ex.Message, statusCode: 400);
        }
        catch (Exception ex) when (ex is IOException or UnauthorizedAccessException)
        {
            return Results.Problem("版本文件读写出错：" + ex.Message, statusCode: 500);
        }
    }
}
