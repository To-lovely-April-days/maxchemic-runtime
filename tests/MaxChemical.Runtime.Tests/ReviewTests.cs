using System.Text.Json;
using MaxChemical.Contracts;
using MaxChemical.Runtime.Core.Flows;
using MaxChemical.Runtime.Core.Projects;
using MaxChemical.Runtime.Tests.Support;
using Microsoft.Extensions.Logging.Abstractions;
using Microsoft.Extensions.Time.Testing;

namespace MaxChemical.Runtime.Tests;

/// <summary>流程审核：提交、锁草稿、不能自己批、退回再提交、发布成版本、放弃改动、自动比出改动。</summary>
public class ReviewTests
{
    private static object Node(string id, string name, Dictionary<string, object>? p = null, object[]? children = null, Dictionary<string, object>? exec = null) => new Dictionary<string, object?>
    {
        ["NodeId"] = id, ["DisplayName"] = name, ["CommandType"] = "LogicCommand", ["LogicCommandType"] = "Wait", ["LogicCommandName"] = "等待",
        ["LogicCommandProperties"] = p ?? new Dictionary<string, object> { ["WaitTime"] = 5 },
        ["ExecutionProperties"] = exec ?? new Dictionary<string, object>(),
        ["Children"] = children ?? Array.Empty<object>(),
    };

    private static string Archive(params object[] nodes) => JsonSerializer.Serialize(new Dictionary<string, object?>
    {
        ["Id"] = "p1", ["Name"] = "升温后连续反应",
        ["CanvasDesign"] = new Dictionary<string, object?> { ["Devices"] = Array.Empty<object>(), ["Pipes"] = Array.Empty<object>() },
        ["FlowDesign"] = new Dictionary<string, object?> { ["Id"] = "f1", ["Name"] = "升温后连续反应", ["CommandNodes"] = nodes },
    });

    private static readonly FlowValidationDto OkDto = new(true, 1, Array.Empty<VariableDefinition>(), Array.Empty<FlowDiagnosticDto>());
    private static readonly Func<string, FlowValidationDto> Ok = _ => OkDto;
    private static readonly Func<string, FlowValidationDto> Bad = _ => OkDto with { CanRun = false };
    private static readonly FlowReviewStore.Who Li = new("u-li", "李娜", "工艺员");
    private static readonly FlowReviewStore.Who Zhang = new("u-zhang", "张伟", "管理员");
    private static readonly FlowReviewStore.Who Wang = new("u-wang", "王工", "管理员");

    private static (ProjectStore Projects, FlowReviewStore Reviews) Stores()
    {
        var dir = Path.Combine(Path.GetTempPath(), "mc-review-tests", Guid.NewGuid().ToString("N"));
        var projects = new ProjectStore(new TestOptions<ProjectOptions>(new ProjectOptions { Folder = dir }), NullLogger<ProjectStore>.Instance);
        return (projects, new FlowReviewStore(projects, new FakeTimeProvider(DateTimeOffset.Now), NullLogger<FlowReviewStore>.Instance));
    }

    [Fact]
    public void Submit_locks_draft_needs_another_person_and_publishes_versions()
    {
        var (projects, reviews) = Stores();
        projects.Save("p", Archive(Node("a", "等待"), Node("b", "稳一会儿")));

        // 第一次：没有发布过
        Assert.Equal("first", Assert.Single(reviews.DraftChanges("p")).Kind);
        var r1 = reviews.Submit("p", new SubmitReviewRequest(null, null), Li, null, Ok);
        Assert.Equal(1, r1.Version);
        Assert.NotNull(reviews.LockedWhy("p"));
        Assert.Throws<FlowRuntimeException>(() => reviews.SaveDraft("p", Archive(Node("a", "改了"))));   // 等审核时草稿存不了
        Assert.Throws<FlowRuntimeException>(() => reviews.Publish("p", Li));        // 不能自己批
        Assert.Throws<FlowRuntimeException>(() => reviews.Submit("p", new SubmitReviewRequest(null, null), Li, null, Ok));   // 已经在等审核
        var v1 = reviews.Publish("p", Zhang);
        Assert.Equal(1, v1.Version);
        Assert.Null(reviews.LockedWhy("p"));
        Assert.Equal(1, reviews.Latest("p")!.Value.Version);

        // 改了：参数、加一步、删一步
        projects.Save("p", Archive(Node("a", "等待", new() { ["WaitTime"] = 10 }), Node("c", "读温度")));
        var changes = reviews.DraftChanges("p");
        Assert.Contains(changes, c => c.Kind == "changed" && c.Text.Contains("WaitTime 5 → 10"));
        Assert.Contains(changes, c => c.Kind == "added" && c.Text.Contains("读温度"));
        Assert.Contains(changes, c => c.Kind == "removed" && c.Text.Contains("稳一会儿"));
        Assert.Throws<FlowRuntimeException>(() => reviews.Submit("p", new SubmitReviewRequest(null, null), Li, null, Bad));   // 检查没过

        var wait = changes.First(c => c.Kind == "changed");
        var r2 = reviews.Submit("p", new SubmitReviewRequest(new Dictionary<string, string> { [wait.Id] = "让温度稳一下" }, Zhang.Id), Li, Zhang, Ok);
        Assert.Equal(2, r2.Version);
        Assert.Equal("张伟", r2.Reviewer);
        Assert.Throws<FlowRuntimeException>(() => reviews.Publish("p", Wang));     // 指定了张伟审核

        // 退回：一处要改；草稿解锁；回复；再提交时为什么和意见跟着
        var back = reviews.Return("p", new ReturnReviewRequest("等待改回 5", new Dictionary<string, ChangeVerdictDto> { [wait.Id] = new("change", "保持 5") }), Zhang);
        Assert.Equal("Returned", back.Status);
        Assert.Null(reviews.LockedWhy("p"));
        Assert.Equal("change", back.Changes.First(c => c.Id == wait.Id).Verdict);
        reviews.Reply("p", new ReviewReplyRequest("好的，改回去", wait.Id), Li);
        Assert.Throws<FlowRuntimeException>(() => reviews.Return("p", new ReturnReviewRequest("x", null), Zhang));   // 已经退回了
        var again = reviews.Submit("p", new SubmitReviewRequest(null, Zhang.Id), Li, Zhang, Ok);
        Assert.Equal("让温度稳一下", again.Changes.First(c => c.Id == wait.Id).Reason);
        Assert.Contains(again.Thread, m => m.Kind == "reply");
        Assert.Contains(again.Thread, m => m.Kind == "resubmit");

        // 草稿在等审核时改了不算：发布的是提交时的那份
        var v2 = reviews.Publish("p", Zhang);
        Assert.Equal(2, v2.Version);
        Assert.Contains(ProjectArchive.Parse(reviews.Snapshot("p", "v2")!).Nodes, n => n.DisplayName == "读温度");
        Assert.Equal(new[] { 1, 2 }, reviews.Versions("p").Select(v => v.Version));

        // 发布过的版本存档丢了：不能悄悄退回去用草稿
        File.Delete(Path.Combine(projects.Folder, ".versions", "p", "v2.mcp"));
        Assert.Throws<FlowRuntimeException>(() => reviews.Latest("p"));
    }

    [Fact]
    public void Withdraw_and_discard()
    {
        var (projects, reviews) = Stores();
        projects.Save("p", Archive(Node("a", "等待")));
        reviews.Submit("p", new SubmitReviewRequest(null, null), Li, null, Ok);
        Assert.Throws<FlowRuntimeException>(() => reviews.Withdraw("p", Zhang, admin: false));   // 不是提交的人
        reviews.Withdraw("p", Li, admin: false);
        Assert.Null(reviews.Review("p"));
        Assert.Throws<FlowRuntimeException>(() => reviews.Discard("p", Li, admin: false));   // 没发布过，没有可以换回去的

        reviews.Submit("p", new SubmitReviewRequest(null, null), Li, null, Ok);
        reviews.Publish("p", Zhang);
        projects.Save("p", Archive(Node("a", "等待", new() { ["WaitTime"] = 99 })));
        Assert.Single(reviews.DraftChanges("p"));
        Assert.Equal(1, reviews.Discard("p", Li, admin: false));
        Assert.Empty(reviews.DraftChanges("p"));
        Assert.Throws<FlowRuntimeException>(() => reviews.Submit("p", new SubmitReviewRequest(null, null), Li, null, Ok));   // 没有改动
    }

    [Fact]
    public void Diff_numbers_steps_like_the_ui_and_spots_moves()
    {
        var left = Archive(Node("a", "设流速"), Node("loop", "重复", children: new[] { Node("x", "读温度"), Node("y", "记一笔") }), Node("z", "结束"));
        var right = Archive(Node("a", "设流速"), Node("loop", "重复", children: new[] { Node("y", "记一笔"), Node("x", "读温度") }), Node("z", "结束"));
        var (changes, ls, rs) = FlowReviewStore.Diff(left, right);
        Assert.Equal(new[] { 1, 2, 3, 4, 5 }, rs.Select(s => s.Step));   // 和流程设计器一样，第一步是第 1 步
        Assert.Equal(1, rs.First(s => s.NodeId == "x").Depth);
        var moved = Assert.Single(changes);
        Assert.Equal("moved", moved.Kind);
        Assert.Equal(5, ls.Count);
    }
}
