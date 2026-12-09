using MaxChemical.Contracts;
using MaxChemical.Runtime.Core.Control;
using MaxChemical.Runtime.Core.Flows;
using MaxChemical.Runtime.Tests.Support;
using Microsoft.Extensions.Logging.Abstractions;

namespace MaxChemical.Runtime.Tests;

public class ControlTests
{
    private static readonly Caller Field = new("field-1", true, "127.0.0.1", "张工");
    private static readonly Caller Remote = new("remote-1", false, "10.0.0.8", "李工");
    private static readonly Caller Other = new("remote-2", false, "10.0.0.9", "王工");

    private static (ControlService C, Harness H) New(bool allowRemote = true)
    {
        var h = new Harness();
        var c = new ControlService(h.Time, new TestOptions<ControlOptions>(new ControlOptions { AllowRemote = allowRemote }), h.Runtime, NullLogger<ControlService>.Instance);
        return (c, h);
    }

    private static ControlAskRequest Ask(params ControlScope[] scopes) => new(scopes, 30, false, "T1 一直贴着 80，想看完第 2 遍再决定", null);

    [Fact]
    public async Task Field_operates_by_default_remote_only_watches()
    {
        var (c, h) = New();
        await using var _h = h;
        Assert.Null(c.Check(Field, WriteKind.Operate, null));
        Assert.Null(c.Check(Field, WriteKind.Edit, null));
        Assert.NotNull(c.Check(Remote, WriteKind.Operate, null));
        Assert.NotNull(c.Check(Remote, WriteKind.Scoped, ControlScope.PauseResume));
        Assert.Null(c.Check(Remote, WriteKind.None, null));   // 急停
        Assert.Equal("Field", c.State().Holder);
    }

    [Fact]
    public async Task Remote_cannot_ask_unless_allowed()
    {
        var (c, h) = New(allowRemote: false);
        await using var _h = h;
        var ex = Assert.Throws<FlowRuntimeException>(() => c.Ask(Remote, Ask(ControlScope.PauseResume)));
        Assert.Contains("没有开放远程控制", ex.Message);
    }

    [Fact]
    public async Task Granted_remote_can_do_only_what_it_asked_for_and_field_can_take_back()
    {
        var (c, h) = New();
        await using var _h = h;
        c.Connected("conn-r", Remote);
        var req = c.Ask(Remote, Ask(ControlScope.PauseResume, ControlScope.Respond));
        Assert.Throws<FlowRuntimeException>(() => c.Ask(Other, Ask(ControlScope.Stop)));   // 同一时间只能一个申请
        Assert.Throws<FlowRuntimeException>(() => c.Grant(Remote, req.Id));                // 远程不能自己同意
        c.Grant(Field, req.Id);

        var s = c.State();
        Assert.Equal("Remote", s.Holder);
        Assert.Equal(h.Time.GetLocalNow().AddMinutes(30), s.Remote!.Until);
        Assert.Null(c.Check(Remote, WriteKind.Scoped, ControlScope.PauseResume));
        Assert.Contains("停止整个流程", c.Check(Remote, WriteKind.Scoped, ControlScope.Stop));
        Assert.NotNull(c.Check(Remote, WriteKind.Operate, null));     // 开始运行、发设备命令：还是现场的事
        Assert.NotNull(c.Check(Remote, WriteKind.Edit, null));
        Assert.Contains("收回", c.Check(Field, WriteKind.Operate, null)); // 现场这时只能看，可以收回
        Assert.NotNull(c.Check(Other, WriteKind.Scoped, ControlScope.PauseResume));

        c.TakeBack(Field, "现场要处理");
        Assert.Equal("Field", c.State().Holder);
        Assert.Equal(ControlChangeKind.TakenBack, c.State().LastChange!.Kind);
        Assert.Null(c.Check(Field, WriteKind.Operate, null));
    }

    [Fact]
    public async Task Request_times_out_and_can_be_denied_with_a_reason()
    {
        var (c, h) = New();
        await using var _h = h;
        c.Ask(Remote, Ask(ControlScope.Respond));
        h.Time.Advance(TimeSpan.FromSeconds(61));
        c.Tick();
        Assert.Equal(ControlRequestStatus.TimedOut, c.State().Request!.Status);
        Assert.Equal("Field", c.State().Holder);

        var req = c.Ask(Remote, Ask(ControlScope.Respond));
        c.Deny(Field, req.Id, "马上要取样，等我做完");
        Assert.Equal(ControlRequestStatus.Denied, c.State().Request!.Status);
        Assert.Equal("马上要取样，等我做完", c.State().LastChange!.Reason);
    }

    [Fact]
    public async Task Control_returns_to_field_when_time_is_up_or_the_remote_disappears()
    {
        var (c, h) = New();
        await using var _h = h;
        c.Connected("conn-r", Remote);
        c.Grant(Field, c.Ask(Remote, Ask(ControlScope.PauseResume)).Id);
        h.Time.Advance(TimeSpan.FromMinutes(31));
        c.Tick();
        Assert.Equal(ControlChangeKind.Expired, c.State().LastChange!.Kind);

        c.Grant(Field, c.Ask(Remote, Ask(ControlScope.PauseResume)).Id);
        c.Disconnected("conn-r");
        h.Time.Advance(TimeSpan.FromSeconds(10));
        c.Tick();
        Assert.Equal("Remote", c.State().Holder);          // 断一会儿还在
        c.Connected("conn-r2", Remote);                     // 回来了
        c.Disconnected("conn-r2");
        h.Time.Advance(TimeSpan.FromSeconds(21));
        c.Tick();
        Assert.Equal("Field", c.State().Holder);
        Assert.Equal(ControlChangeKind.Lost, c.State().LastChange!.Kind);
    }

    [Fact]
    public async Task Remote_can_give_control_back()
    {
        var (c, h) = New();
        await using var _h = h;
        c.Connected("conn-r", Remote);
        c.Grant(Field, c.Ask(Remote, Ask(ControlScope.PauseResume)).Id);
        c.Release(Other);                                   // 别人交不回
        Assert.Equal("Remote", c.State().Holder);
        c.Release(Remote);
        Assert.Equal(ControlChangeKind.Released, c.State().LastChange!.Kind);
    }
}
