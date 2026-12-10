using MaxChemical.Contracts;
using MaxChemical.Runtime.Core.Accounts;
using MaxChemical.Runtime.Core.Flows;
using MaxChemical.Runtime.Core.Notify;

namespace MaxChemical.Runtime.Api;

/// <summary>通知（画板 Helm-SetNotify）：发到哪些地方、哪种事发到哪、夜里、最近发过的。都要管理员（ApiGate），地址和密钥不回传。</summary>
public static class NotifyEndpoints
{
    public static IEndpointRouteBuilder MapNotifyEndpoints(this IEndpointRouteBuilder app)
    {
        var api = app.MapGroup("/api/v1/notify");

        api.MapGet("/channels/brief", (HttpContext http, NotificationService s) => Guard(() =>
        {
            if (http.AuthSession() == null) throw new FlowRuntimeException(401, "先登录");
            return s.Brief();
        }));
        // 流程里「发通知」选人用：名字、有没有手机号 / 邮箱（不给号码本身）
        api.MapGet("/people", (HttpContext http, AccountService accounts) => Guard(() =>
        {
            if (http.AuthSession() == null) throw new FlowRuntimeException(401, "先登录");
            return accounts.Users().Where(u => !u.Disabled).OrderBy(u => u.Name, StringComparer.Ordinal)
                .Select(u => new NotifyPersonDto(u.Id, AccountService.DisplayName(u), !string.IsNullOrWhiteSpace(u.Phone), !string.IsNullOrWhiteSpace(u.Email))).ToList();
        }));
        // 运行页「暂停中」：停超过几分钟提醒谁（只给地方的名字）
        api.MapGet("/pause-brief", (HttpContext http, NotificationService s) => Guard(() =>
        {
            if (http.AuthSession() == null) throw new FlowRuntimeException(401, "先登录");
            return s.PauseBrief();
        }));
        api.MapGet("/settings", (HttpContext http, NotificationService s) => Guard(() => { Need(http); return s.Settings(); }));

        api.MapPost("/channels", (SaveNotifyChannelRequest body, HttpContext http, NotificationService s) => Guard(() =>
        {
            Need(http);
            var c = s.SaveChannel(body, Who(http));
            http.Target($"通知 · {c.Name}");
            var secret = body.Kind == "email" ? body.Password : body.Url;
            http.Change($"{c.Kind}{(c.Enabled ? "" : " · 关着")}{(c.Hint != null ? " · " + c.Hint : "")}{(c.SmtpHost != null ? $" · {c.SmtpHost}:{c.SmtpPort} → {string.Join("、", c.To)}" : "")}"
                + (secret == null ? "" : secret.Length == 0 ? " · 清掉密钥" : " · 换了地址或密钥") + (body.SignSecret is { } sg ? (sg.Length == 0 ? " · 清掉加签" : " · 换了加签") : ""));
            return c;
        }));
        api.MapDelete("/channels/{id}", (string id, HttpContext http, NotificationService s) => Guard(() =>
        {
            Need(http);
            var c = s.DeleteChannel(id, Who(http));
            http.Target($"通知 · {c.Name}");
            return c;
        }));
        api.MapPost("/duty", (SaveDutyRequest body, HttpContext http, NotificationService s) => Guard(() =>
        {
            Need(http);
            var r = s.SaveDuty(body, Who(http));
            http.Target("通知 · 值班表");
            http.Change(r.Duty.Count == 0 ? "清空值班表" : string.Join("；", r.Duty.Select(x => $"{x.Name} {string.Join("", x.Days.Select(d => "日一二三四五六"[d]))} {x.Start}–{x.End} {x.UserIds.Count} 人")));
            return r;
        }));
        api.MapPost("/rules", (SaveNotifyRulesRequest body, HttpContext http, NotificationService s) => Guard(() =>
        {
            Need(http);
            var r = s.SaveRules(body, Who(http));
            http.Target("通知 · 发到哪");
            var names = r.Channels.ToDictionary(c => c.Id, c => c.Name);
            http.Change(string.Join("；", r.Rules.Where(x => x.ChannelIds.Count > 0).Select(x => $"{x.Event} → {string.Join("、", x.ChannelIds.Select(i => names.GetValueOrDefault(i, i)))}"))
                + (r.Rules.Any(x => x.ToDuty) ? $"；发给当班的人：{string.Join("、", r.Rules.Where(x => x.ToDuty).Select(x => x.Event))}" : "")
                + $"；暂停 {r.PauseMinutes} min 算太久"
                + (r.Escalate.Enabled ? $"；严重报警 {r.Escalate.Minutes} min 没人确认再提醒，最多 {r.Escalate.Times} 次，再找 {r.Escalate.UserIds.Count} 人" : "；没人确认不再提醒")
                + $"；夜里{(r.Quiet.Enabled ? $" {r.Quiet.Start}–{r.Quiet.End}{(r.Quiet.Weekend ? " + 周末" : "")}" : "不管")}");
            return r;
        }));
        api.MapPost("/channels/{id}/test", async (string id, HttpContext http, NotificationService s, CancellationToken ct) =>
        {
            try
            {
                Need(http);
                var r = await s.TestAsync(id, Who(http), ct);
                http.Target("通知 · 试发");
                http.Change(r.Ok ? "发出去了" : "没发出去：" + r.Text);
                return Results.Ok(r);
            }
            catch (FlowRuntimeException ex) { return Results.Problem(ex.Message, statusCode: ex.Status); }
        });
        return app;
    }

    private static string Who(HttpContext http) => http.AuthSession()?.DisplayName ?? "?";

    private static void Need(HttpContext http)
    {
        var s = http.AuthSession() ?? throw new FlowRuntimeException(401, "先登录");
        if (Permissions.Refuse(s.Role, Permissions.SystemSettings) is { } no) throw new FlowRuntimeException(403, no);
    }

    private static IResult Guard<T>(Func<T> action)
    {
        try { return Results.Ok(action()); }
        catch (FlowRuntimeException ex) { return Results.Problem(ex.Message, statusCode: ex.Status); }
    }
}
