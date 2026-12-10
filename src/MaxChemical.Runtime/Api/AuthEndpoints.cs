using System.Globalization;
using System.Text;
using MaxChemical.Contracts;
using MaxChemical.Runtime.Core.Accounts;
using MaxChemical.Runtime.Core.Audit;

namespace MaxChemical.Runtime.Api;

/// <summary>
/// 登录、账号管理、审计记录的接口（架构 4.10）。
/// 拒绝时返回 problem（detail 是给人看的话，code 给界面分辨，见 ApiGate）。
/// </summary>
public static class AuthEndpoints
{
    public static IEndpointRouteBuilder MapAuthEndpoints(this IEndpointRouteBuilder app)
    {
        var auth = app.MapGroup("/api/v1/auth");

        auth.MapGet("/status", (HttpContext http, AccountService accounts, MaxChemical.Runtime.Core.Settings.SystemSettingsStore settings) =>
            new AuthStatusDto(accounts.NeedsSetup, ApiGate.OriginOf(http).IsField, accounts.MinPasswordLength, settings.StationName));

        // 第一次：一个账号都没有时，在现场工作站上建第一个管理员（建完直接登录）
        auth.MapPost("/setup", (HttpContext http, SetupRequest body, AccountService accounts) =>
        {
            http.Target($"{body.Name}（工号 {body.EmployeeNo}，管理员）");
            return Run(() => LoggedIn(http, accounts, accounts.Setup(body, ApiGate.OriginOf(http))));
        });

        auth.MapPost("/login", (HttpContext http, LoginRequest body, AccountService accounts) =>
        {
            try
            {
                return Results.Ok(LoggedIn(http, accounts, accounts.Login(body, ApiGate.OriginOf(http))));
            }
            catch (AuthException ex)
            {
                http.Action("登录失败");
                http.Who(ex.AuditUser ?? (string.IsNullOrWhiteSpace(body.EmployeeNo) ? null : "工号 " + body.EmployeeNo.Trim()));
                return ApiGate.Problem(ex);
            }
        });

        auth.MapGet("/me", (HttpContext http, AccountService accounts) =>
            accounts.Me(http.RequireSession().Sid) is { } me ? Results.Ok(me) : ApiGate.Problem(401, "login-required", "先登录", "先登录"));

        auth.MapPost("/logout", (HttpContext http, AccountService accounts) =>
        {
            accounts.Logout(http.RequireSession().Sid);
            return Results.NoContent();
        });

        // 锁屏后解锁：核对登录密码，输错照样计数（5 次锁 5 分钟）
        auth.MapPost("/unlock", (HttpContext http, UnlockRequest body, AccountService accounts) =>
            Run(() => { accounts.Unlock(http.RequireSession().Sid, body.Password); return (object?)null; }, noContent: true));

        // 改登录密码（用一次性密码登录后必须先做这个）
        auth.MapPost("/password", (HttpContext http, ChangePasswordRequest body, AccountService accounts) =>
            Run(() => { accounts.ChangePassword(http.RequireSession().Sid, body.Old, body.New); return accounts.Me(http.RequireSession().Sid); }));

        // 设 / 改签名密码：要先输登录密码
        auth.MapPost("/sign-password", (HttpContext http, SetSignPasswordRequest body, AccountService accounts) =>
            Run(() => { accounts.SetSignPassword(http.RequireSession().Sid, body.LoginPassword, body.NewSignPassword); return accounts.Me(http.RequireSession().Sid); }));

        // 每种角色能做什么（界面的权限表、按钮能不能点都按它）
        auth.MapGet("/permissions", () => Permissions.Matrix());

        MapUsers(app);
        MapAudit(app);
        return app;
    }

    /// <summary>登录成功：把会话放进这次请求，审计记成这个人。</summary>
    private static LoginResponse LoggedIn(HttpContext http, AccountService accounts, LoginResponse r)
    {
        if (accounts.Authenticate(r.Token, ApiGate.OriginOf(http)) is { } s) http.Items[ApiGate.SessionKey] = s;
        if (r.MustChangePassword) http.Change("用一次性密码登录，要先改密码");
        return r;
    }

    private static void MapUsers(IEndpointRouteBuilder app)
    {
        // 管理账号：管理员；写操作要签名（ApiGate 核对）
        var users = app.MapGroup("/api/v1/users");

        users.MapGet("", (AccountService accounts) => accounts.Users());
        users.MapGet("/{id}", (string id, AccountService accounts) =>
            accounts.GetUser(id) is { } u ? Results.Ok(u) : ApiGate.Problem(404, "user-not-found", "没有这个人", "没有这个账号"));

        users.MapPost("", (HttpContext http, CreateUserRequest body, AccountService accounts) =>
        {
            http.Target($"{body.Name}（工号 {body.EmployeeNo}）");
            return Run(() =>
            {
                var r = accounts.Create(http.RequireSession().UserId, body);
                http.Change($"{Permissions.RoleName(r.User.Role)} · " + (r.User.AllowRemote ? "现场工作站和办公室电脑能用" : "只能在现场工作站用"));
                return Results.Created($"/api/v1/users/{r.User.Id}", r);
            });
        });

        users.MapPut("/{id}", (string id, HttpContext http, UpdateUserRequest body, AccountService accounts) =>
        {
            NoteUser(http, accounts, id);
            return Run(() =>
            {
                var (before, after) = accounts.Update(http.RequireSession().UserId, id, body);
                var changes = new List<string>();
                if (before.Name != after.Name) changes.Add($"名字 {before.Name} → {after.Name}");
                if (before.ShortName != after.ShortName) changes.Add($"称呼 {before.ShortName ?? "无"} → {after.ShortName ?? "无"}");
                if (before.Department != after.Department) changes.Add($"部门 {before.Department ?? "无"} → {after.Department ?? "无"}");
                if (before.Phone != after.Phone) changes.Add("改了手机号");
                if (before.Email != after.Email) changes.Add("改了邮箱");
                if (before.AllowRemote != after.AllowRemote) changes.Add(after.AllowRemote ? "办公室电脑能用了" : "办公室电脑不能用了");
                http.Change(changes.Count == 0 ? "没有变化" : string.Join("；", changes));
                return after;
            });
        });

        users.MapPut("/{id}/role", (string id, HttpContext http, ChangeRoleRequest body, AccountService accounts) =>
        {
            NoteUser(http, accounts, id);
            return Run(() =>
            {
                var (before, after) = accounts.ChangeRole(http.RequireSession().UserId, id, body);
                http.Change($"{Permissions.RoleName(before.Role)} → {Permissions.RoleName(after.Role)}"
                    + (after.RoleUntil is { } u ? $"（到 {u.ToLocalTime().ToString("yyyy-MM-dd HH:mm", CultureInfo.InvariantCulture)} 自动改回{Permissions.RoleName(after.RevertTo ?? before.Role)}）" : ""));
                return after;
            });
        });

        users.MapPost("/{id}/reset", (string id, HttpContext http, ResetUserRequest body, AccountService accounts) =>
        {
            NoteUser(http, accounts, id);
            return Run(() =>
            {
                var s = http.RequireSession();
                var r = accounts.Reset(s.UserId, s.Sid, id, body);
                var what = new List<string>();
                if (body.Login) what.Add("登录密码（给了一次性密码，不记录）");
                if (body.Sign) what.Add("签名密码（她下次签名时自己设）");
                if (body.LogoutOthers) what.Add("退出了她在其他电脑上的登录");
                http.Change(string.Join("；", what));
                return r;
            });
        });

        users.MapPost("/{id}/disable", (string id, HttpContext http, DisableUserRequest body, AccountService accounts) =>
        {
            NoteUser(http, accounts, id);
            return Run(() =>
            {
                var (_, after) = accounts.Disable(http.RequireSession().UserId, id, body);
                http.Change(after.DisableAt is { } at ? $"到 {at.ToLocalTime().ToString("yyyy-MM-dd HH:mm", CultureInfo.InvariantCulture)} 停用" : "马上停用，登录着的已经退出");
                return after;
            });
        });

        users.MapPost("/{id}/enable", (string id, HttpContext http, AccountService accounts) =>
        {
            NoteUser(http, accounts, id);
            return Run(() => accounts.Enable(http.RequireSession().UserId, id));
        });
    }

    private static void NoteUser(HttpContext http, AccountService accounts, string id)
        => http.Target(accounts.GetUser(id) is { } u ? $"{u.Name}（工号 {u.EmployeeNo}）" : id);

    private static void MapAudit(IEndpointRouteBuilder app)
    {
        // 审计记录：工艺员和管理员能看（ApiGate 查），只能看，不能改、不能删
        var audit = app.MapGroup("/api/v1/audit");

        audit.MapGet("", (DateTimeOffset? from, DateTimeOffset? to, string? user, string? action, string? terminal, bool? signedOnly, string? q,
            int? offset, int? limit, AuditLog log) =>
            log.Page(new AuditLog.Query(from, to, user, action, terminal, signedOnly ?? false, q), offset ?? 0, limit ?? 100));

        audit.MapGet("/verify", (AuditLog log) => log.Verify());

        audit.MapGet("/export", (HttpContext http, DateTimeOffset? from, DateTimeOffset? to, string? user, string? action, string? terminal, bool? signedOnly, string? q, AuditLog log) =>
        {
            var entries = log.Find(new AuditLog.Query(from, to, user, action, terminal, signedOnly ?? false, q)).Reverse().ToList();
            var csv = log.Csv(entries);
            var s = http.RequireSession();
            var o = ApiGate.OriginOf(http);
            log.Write(new AuditWrite(s.AuditUser, o.Where, o.Ip, "导出审计记录", $"{entries.Count} 条"));
            var name = $"审计记录-{DateTimeOffset.Now:yyyyMMdd-HHmm}.csv";
            return Results.File(Encoding.UTF8.GetBytes(csv), "text/csv; charset=utf-8", name);
        });
    }

    private static IResult Run<T>(Func<T> action, bool noContent = false)
    {
        try
        {
            var r = action();
            if (noContent) return Results.NoContent();
            return r as IResult ?? Results.Ok(r);
        }
        catch (AuthException ex)
        {
            return ApiGate.Problem(ex);
        }
    }
}
