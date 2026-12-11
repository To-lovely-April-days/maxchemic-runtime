using MaxChemical.Contracts;
using MaxChemical.Runtime.Core.Accounts;
using MaxChemical.Runtime.Core.Flows;
using MaxChemical.Runtime.Core.Interlocks;

namespace MaxChemical.Runtime.Api;

/// <summary>
/// 联锁（画板 Helm-Interlock / InterlockEdit / IlBypass / IlReset）。登录了就能看；
/// 加 / 改 / 删要管理员签名、写原因；旁路要工艺员签名 + 另一个人（操作员以上）签名批准；复位要操作员签名。都只能在现场工作站做（ApiGate）。
/// </summary>
public static class InterlockEndpoints
{
    public static IEndpointRouteBuilder MapInterlockEndpoints(this IEndpointRouteBuilder app)
    {
        var api = app.MapGroup("/api/v1/interlocks");

        api.MapGet("", (InterlockService s) => s.Get());

        // 加一条（Number = 0）/ 改一条
        api.MapPost("", (SaveInterlockRequest body, HttpContext http, InterlockService s) => Guard(() =>
        {
            Need(http, Permissions.InterlockEdit);
            var r = s.Save(body.Rule, Who(http), body.Version);
            http.Target($"{r.Number} 号联锁 · {r.Name}");
            http.Change($"{s.CauseText(r)} → {s.ActionsText(r)} · {(r.Reset == "auto" ? "自动解除" : "现场复位")}{(r.Enabled ? "" : " · 停用")}");
            return r;
        }));

        api.MapDelete("/{number:int}", (int number, HttpContext http, InterlockService s) => Guard(() =>
        {
            Need(http, Permissions.InterlockEdit);
            var r = s.Delete(number, Who(http));
            http.Target($"{r.Number} 号联锁 · {r.Name}");
            return r;
        }));

        // 旁路：申请人签名在正文的 signature 里（ApiGate 核对）；第二个人用自己的工号和签名密码
        api.MapPost("/{number:int}/bypass", (int number, BypassInterlockRequest body, HttpContext http, InterlockService s, AccountService accounts) => Guard(() =>
        {
            Need(http, Permissions.InterlockBypass);
            var me = http.AuthSession()!;
            var approver = accounts.FindByEmployeeNo(body.ApproverEmployeeNo ?? "") ?? throw FlowRuntimeException.BadRequest("第二个人的工号不对");
            if (approver.Id == me.UserId) throw FlowRuntimeException.BadRequest("旁路要两个人签：第二个人不能是你自己");
            if (approver.Disabled) throw FlowRuntimeException.BadRequest($"{AccountService.DisplayName(approver)}的账号停用了");
            if (approver.Role < UserRole.Operator) throw FlowRuntimeException.BadRequest($"{AccountService.DisplayName(approver)}只能看，不能批准旁路（要操作员以上）");
            try
            {
                accounts.VerifySignature(approver.Id, body.ApproverPassword);
            }
            catch (AuthException ex)
            {
                throw new FlowRuntimeException(ex.Status == 401 ? 400 : ex.Status, $"第二个人（{AccountService.DisplayName(approver)}）的签名：{ex.Message}");
            }
            var b = s.Bypass(number, body.Reason, body.Minutes, me.DisplayName, AccountService.DisplayName(approver));
            http.Target($"{number} 号联锁");
            http.Change($"旁路到 {b.Until:HH:mm} · {b.By} 申请、{b.ApprovedBy} 批准");
            return b;
        }));

        api.MapPost("/{number:int}/unbypass", async (int number, HttpContext http, InterlockService s) =>
        {
            try
            {
                Need(http, Permissions.InterlockBypass);
                await s.EndBypassAsync(number);
                http.Target($"{number} 号联锁");
                http.Change("提前结束旁路，联锁恢复");
                return Results.Ok(s.Get());
            }
            catch (FlowRuntimeException ex)
            {
                return Results.Problem(ex.Message, statusCode: ex.Status);
            }
        });

        api.MapPost("/{number:int}/reset", (int number, ResetInterlockRequest body, HttpContext http, InterlockService s) => Guard(() =>
        {
            Need(http, Permissions.InterlockReset);
            var me = http.AuthSession()!;
            s.Reset(number, body.Checked ?? Array.Empty<string>(), body.Note, me.DisplayName, me.Where);
            http.Target($"{number} 号联锁");
            http.Change((body.Checked is { Count: > 0 } c ? "查了：" + string.Join("、", c) : "") + (string.IsNullOrWhiteSpace(body.Note) ? "" : $" · {body.Note!.Trim()}"));
            return s.Get();
        }));

        // 试一下：不会真的发给设备
        api.MapPost("/test", (TestInterlockRequest body, InterlockService s) => Guard(() => s.Test(body.Rule, body.Value, body.Disconnected)));

        // 全部测试：每条都算一遍、查设备和读数还在不在；不会真的发给设备。记审计。
        api.MapPost("/test-all", (HttpContext http, InterlockService s) => Guard(() =>
        {
            var run = s.TestAll(http.AuthSession()?.DisplayName ?? "?");
            http.Target($"{run.Items.Count} 条 · 表 v{run.TableVersion}");
            http.Change($"{run.Passed} 条通过" + (run.Failed > 0 ? $" · {run.Failed} 条没通过（{string.Join("、", run.Items.Where(i => i.Result == "fail").Select(i => i.Number + " 号"))}）" : "") + (run.Skipped > 0 ? $" · {run.Skipped} 条停用没测" : ""));
            return run;
        }));

        return app;
    }

    private static string Who(HttpContext http) => http.AuthSession()?.DisplayName ?? "?";

    private static void Need(HttpContext http, string key)
    {
        var s = http.AuthSession() ?? throw new FlowRuntimeException(401, "先登录");
        if (Permissions.Refuse(s.Role, key) is { } no) throw new FlowRuntimeException(403, no);
    }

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
    }
}
