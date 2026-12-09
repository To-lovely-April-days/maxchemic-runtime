using System.Text.RegularExpressions;
using MaxChemical.Contracts;
using MaxChemical.Runtime.Core.Accounts;
using MaxChemical.Runtime.Core.Audit;
using MaxChemical.Runtime.Tests.Support;
using Microsoft.Extensions.Logging.Abstractions;
using Microsoft.Extensions.Time.Testing;

namespace MaxChemical.Runtime.Tests;

public sealed class AccountTests : IDisposable
{
    private static readonly Origin Field = new(true, "127.0.0.1", "t-field");
    private static readonly Origin Office = new(false, "192.168.1.20", "t-office");

    private readonly string _dir = Path.Combine(Path.GetTempPath(), "mc-acc-" + Guid.NewGuid().ToString("N"));
    private readonly FakeTimeProvider _time = new(new DateTimeOffset(2026, 12, 10, 9, 0, 0, TimeSpan.FromHours(8)));
    private readonly AuditLog _audit;
    private readonly AccountService _accounts;

    public AccountTests()
    {
        _audit = new AuditLog(_time, new TestOptions<AuditOptions>(new AuditOptions { Folder = Path.Combine(_dir, "audit") }), NullLogger<AuditLog>.Instance);
        _accounts = New();
    }

    private AccountService New() => new(_time, new TestOptions<AuthOptions>(new AuthOptions
    {
        UsersFile = Path.Combine(_dir, "users.json"),
        SessionsFile = Path.Combine(_dir, "sessions.json"),
        KeyFile = Path.Combine(_dir, "key.bin"),
        PasswordIterations = 1000,
    }), _audit, NullLogger<AccountService>.Instance);

    public void Dispose()
    {
        try { Directory.Delete(_dir, true); } catch (IOException) { }
    }

    private LoginResponse SetupAdmin() => _accounts.Setup(new SetupRequest("张伟", "张工", "admin", "工艺部", "admin-pass-1"), Field);

    /// <summary>加一个人并用一次性密码登录、改成自己的密码。</summary>
    private (UserDto User, LoginResponse Login) AddUser(string adminId, string no, UserRole role, bool remote = false, string password = "secret-1")
    {
        var r = _accounts.Create(adminId, new CreateUserRequest("测试" + no, null, no, null, null, role, remote));
        var first = _accounts.Login(new LoginRequest(no, r.OneTimePassword!), Field);
        Assert.True(first.MustChangePassword);
        _accounts.ChangePassword(SidOf(first), r.OneTimePassword!, password);
        var login = _accounts.Login(new LoginRequest(no, password), Field);
        Assert.False(login.MustChangePassword);
        return (login.Me.User, login);
    }

    private string SidOf(LoginResponse r) => _accounts.Authenticate(r.Token, Field)!.Sid;

    [Fact]
    public void Password_hash_is_salted_and_verified_in_constant_time()
    {
        var a = PasswordHasher.Hash("hello123", 1000);
        var b = PasswordHasher.Hash("hello123", 1000);
        Assert.NotEqual(a, b);                                    // 每次盐不一样
        Assert.StartsWith("pbkdf2-sha256$1000$", a);
        Assert.True(PasswordHasher.Verify("hello123", a));
        Assert.False(PasswordHasher.Verify("hello124", a));
        Assert.False(PasswordHasher.Verify("hello123", a.Replace("$1000$", "$1001$")));
        Assert.False(PasswordHasher.Verify("hello123", "garbage"));
        Assert.Contains(PasswordHasher.DefaultIterations, new[] { 120_000 });
        Assert.Matches(new Regex("^[A-Z][2-9]-[a-z2-9]{4}-[a-z2-9]{2}$"), PasswordHasher.OneTimePassword());
    }

    [Fact]
    public void First_admin_only_on_field_station_and_only_once()
    {
        Assert.True(_accounts.NeedsSetup);
        var remote = Assert.Throws<AuthException>(() => _accounts.Setup(new SetupRequest("张伟", null, "admin", null, "admin-pass-1"), Office));
        Assert.Equal(403, remote.Status);
        var shortPw = Assert.Throws<AuthException>(() => _accounts.Setup(new SetupRequest("张伟", null, "admin", null, "123"), Field));
        Assert.Contains("至少要 6 个字符", shortPw.Message);

        var r = SetupAdmin();
        Assert.Equal(UserRole.Admin, r.Me.User.Role);
        Assert.Equal("张工", r.Me.DisplayName);
        Assert.False(_accounts.NeedsSetup);
        Assert.Equal(409, Assert.Throws<AuthException>(() => SetupAdmin()).Status);

        // 存盘了：重新读一遍还在，原来的登录也还有效
        var again = New();
        Assert.Single(again.Users());
        Assert.NotNull(again.Authenticate(r.Token, Field));
    }

    [Fact]
    public void Five_wrong_passwords_lock_the_login_for_five_minutes()
    {
        SetupAdmin();
        for (var i = 0; i < 4; i++)
        {
            var ex = Assert.Throws<AuthException>(() => _accounts.Login(new LoginRequest("admin", "wrong-pass"), Field));
            Assert.Equal("工号或密码不对", ex.Message);
        }
        var locked = Assert.Throws<AuthException>(() => _accounts.Login(new LoginRequest("admin", "wrong-pass"), Field));
        Assert.Equal(423, locked.Status);
        // 锁着的时候对的密码也不行
        Assert.Equal(423, Assert.Throws<AuthException>(() => _accounts.Login(new LoginRequest("admin", "admin-pass-1"), Field)).Status);
        _time.Advance(TimeSpan.FromMinutes(5));
        Assert.NotNull(_accounts.Login(new LoginRequest("ADMIN", "admin-pass-1"), Field).Token);   // 工号不分大小写

        var unknown = Assert.Throws<AuthException>(() => _accounts.Login(new LoginRequest("nobody", "whatever"), Field));
        Assert.Equal("工号或密码不对", unknown.Message);
    }

    [Fact]
    public void Remote_login_needs_allow_remote_and_tokens_are_checked()
    {
        var admin = SetupAdmin();
        var (op, _) = AddUser(admin.Me.User.Id, "op1", UserRole.Operator, remote: false);
        var ex = Assert.Throws<AuthException>(() => _accounts.Login(new LoginRequest("op1", "secret-1"), Office));
        Assert.Equal("remote-not-allowed", ex.Code);
        Assert.Contains("只能在现场工作站登录", ex.Message);

        // 凭证被改过、或者拿到远程用（这个人没开通远程）都不认
        var login = _accounts.Login(new LoginRequest("op1", "secret-1"), Field);
        Assert.Null(_accounts.Authenticate(login.Token + "x", Field));
        Assert.Null(_accounts.Authenticate(login.Token, Office));
        Assert.Equal(op.Id, _accounts.Authenticate(login.Token, Field)!.UserId);

        // 到期
        _time.Advance(TimeSpan.FromHours(12));
        Assert.Null(_accounts.Authenticate(login.Token, Field));
    }

    [Fact]
    public void One_time_password_must_be_changed_and_expires_after_a_day()
    {
        var admin = SetupAdmin();
        var r = _accounts.Create(admin.Me.User.Id, new CreateUserRequest("周婷", null, "HT-0301", "工艺部", null, UserRole.Operator, true));
        Assert.NotNull(r.OneTimePassword);
        Assert.False(r.User.SignPasswordSet);
        _time.Advance(TimeSpan.FromHours(25));
        var ex = Assert.Throws<AuthException>(() => _accounts.Login(new LoginRequest("HT-0301", r.OneTimePassword!), Field));
        Assert.Equal("one-time-expired", ex.Code);
        Assert.DoesNotContain(r.OneTimePassword!, File.ReadAllText(Path.Combine(_dir, "users.json")));   // 不存明文
    }

    [Fact]
    public void Signature_needs_its_own_password_and_locks_after_three_wrong()
    {
        var admin = SetupAdmin();
        var (op, login) = AddUser(admin.Me.User.Id, "op1", UserRole.Operator);
        var notSet = Assert.Throws<AuthException>(() => _accounts.VerifySignature(op.Id, "anything"));
        Assert.Equal(409, notSet.Status);
        Assert.Equal("sign-password-not-set", notSet.Code);

        var sid = SidOf(login);
        Assert.Equal("sign-same-as-login", Assert.Throws<AuthException>(() => _accounts.SetSignPassword(sid, "secret-1", "secret-1")).Code);
        Assert.Equal("password-wrong", Assert.Throws<AuthException>(() => _accounts.SetSignPassword(sid, "bad-login", "sign-me-1")).Code);
        _accounts.SetSignPassword(sid, "secret-1", "sign-me-1");

        _accounts.VerifySignature(op.Id, "sign-me-1");
        Assert.Equal(428, Assert.Throws<AuthException>(() => _accounts.VerifySignature(op.Id, null)).Status);
        var wrong = Assert.Throws<AuthException>(() => _accounts.VerifySignature(op.Id, "secret-1"));   // 登录密码不能拿来签名
        Assert.Equal("sign-wrong", wrong.Code);
        Assert.Contains("还能试 2 次", wrong.Message);
        Assert.Throws<AuthException>(() => _accounts.VerifySignature(op.Id, "nope-1"));
        Assert.Equal("sign-locked", Assert.Throws<AuthException>(() => _accounts.VerifySignature(op.Id, "nope-2")).Code);
        Assert.Equal("sign-locked", Assert.Throws<AuthException>(() => _accounts.VerifySignature(op.Id, "sign-me-1")).Code);
        _time.Advance(TimeSpan.FromMinutes(5));
        _accounts.VerifySignature(op.Id, "sign-me-1");
    }

    [Fact]
    public void Unlock_counts_wrong_passwords_like_login()
    {
        var admin = SetupAdmin();
        var sid = SidOf(admin);
        for (var i = 0; i < 4; i++) Assert.Equal("password-wrong", Assert.Throws<AuthException>(() => _accounts.Unlock(sid, "x-wrong")).Code);
        Assert.Equal("login-locked", Assert.Throws<AuthException>(() => _accounts.Unlock(sid, "x-wrong")).Code);
        _time.Advance(TimeSpan.FromMinutes(5));
        _accounts.Unlock(sid, "admin-pass-1");
    }

    [Fact]
    public void Last_admin_cannot_be_demoted_or_disabled_and_nobody_disables_themselves()
    {
        var admin = SetupAdmin();
        var adminId = admin.Me.User.Id;
        var (eng, _) = AddUser(adminId, "eng1", UserRole.Engineer);

        Assert.Equal("self", Assert.Throws<AuthException>(() => _accounts.Disable(adminId, adminId, new DisableUserRequest("走了", null))).Code);
        Assert.Equal("self", Assert.Throws<AuthException>(() => _accounts.ChangeRole(adminId, adminId, new ChangeRoleRequest(UserRole.Viewer, null, "试试"))).Code);
        Assert.Equal("reason-required", Assert.Throws<AuthException>(() => _accounts.ChangeRole(adminId, eng.Id, new ChangeRoleRequest(UserRole.Admin, null, " "))).Code);

        // 临时管理员不算：唯一的正式管理员还是不能被别人停用
        _accounts.ChangeRole(adminId, eng.Id, new ChangeRoleRequest(UserRole.Admin, _time.GetLocalNow().AddDays(7), "年假代管"));
        Assert.Equal("last-admin", Assert.Throws<AuthException>(() => _accounts.Disable(eng.Id, adminId, new DisableUserRequest("调岗", null))).Code);
        Assert.Equal("last-admin", Assert.Throws<AuthException>(() => _accounts.ChangeRole(eng.Id, adminId, new ChangeRoleRequest(UserRole.Engineer, null, "调岗"))).Code);

        // 有了第二个正式管理员就可以
        _accounts.ChangeRole(adminId, eng.Id, new ChangeRoleRequest(UserRole.Admin, null, "转正"));
        var (_, after) = _accounts.ChangeRole(eng.Id, adminId, new ChangeRoleRequest(UserRole.Engineer, null, "调岗"));
        Assert.Equal(UserRole.Engineer, after.Role);
    }

    [Fact]
    public void Disable_and_reset_sign_out_immediately()
    {
        var admin = SetupAdmin();
        var adminId = admin.Me.User.Id;
        var (op, login) = AddUser(adminId, "op1", UserRole.Operator, remote: true);
        var office = _accounts.Login(new LoginRequest("op1", "secret-1"), Office);
        var ended = new List<string>();
        _accounts.SessionsEnded += (_, e) => ended.AddRange(e.SessionIds);

        var reset = _accounts.Reset(adminId, SidOf(admin), op.Id, new ResetUserRequest(Login: true, Sign: false, LogoutOthers: true));
        Assert.NotNull(reset.OneTimePassword);
        Assert.True(reset.User.MustChangePassword);
        Assert.Null(_accounts.Authenticate(login.Token, Field));
        Assert.Null(_accounts.Authenticate(office.Token, Office));
        Assert.Equal(3, ended.Count);   // 一次性密码那次、改完密码那次、办公室那次
        Assert.NotNull(_accounts.Authenticate(admin.Token, Field));   // 管理员自己的不动

        var again = _accounts.Login(new LoginRequest("op1", reset.OneTimePassword!), Field);
        var (_, off) = _accounts.Disable(adminId, op.Id, new DisableUserRequest("调岗到质检部", null));
        Assert.True(off.Disabled);
        Assert.Null(_accounts.Authenticate(again.Token, Field));
        Assert.Equal("disabled", Assert.Throws<AuthException>(() => _accounts.Login(new LoginRequest("op1", reset.OneTimePassword!), Field)).Code);
        _accounts.Enable(adminId, op.Id);
        Assert.NotNull(_accounts.Login(new LoginRequest("op1", reset.OneTimePassword!), Field).Token);

        // 退出登录
        var sid = SidOf(admin);
        _accounts.Logout(sid);
        Assert.Null(_accounts.Authenticate(admin.Token, Field));
    }

    [Fact]
    public void Temporary_role_reverts_on_time_and_scheduled_disable_happens_with_audit()
    {
        var admin = SetupAdmin();
        var adminId = admin.Me.User.Id;
        var (eng, engLogin) = AddUser(adminId, "eng1", UserRole.Engineer);
        var (op, opLogin) = AddUser(adminId, "op1", UserRole.Operator);
        var now = _time.GetLocalNow();

        var (_, temp) = _accounts.ChangeRole(adminId, eng.Id, new ChangeRoleRequest(UserRole.Admin, now.AddDays(7), "张伟年假，李娜代管"));
        Assert.Equal(UserRole.Admin, temp.Role);
        Assert.Equal(UserRole.Engineer, temp.RevertTo);
        Assert.Equal(UserRole.Admin, _accounts.Authenticate(engLogin.Token, Field)!.Role);   // 马上生效

        var (_, scheduled) = _accounts.Disable(adminId, op.Id, new DisableUserRequest("12 月底离职", now.AddDays(2)));
        Assert.False(scheduled.Disabled);
        Assert.NotNull(_accounts.Authenticate(opLogin.Token, Field));

        _time.Advance(TimeSpan.FromDays(2));
        _accounts.Tick();
        Assert.True(_accounts.GetUser(op.Id)!.Disabled);
        Assert.Null(_accounts.Authenticate(opLogin.Token, Field));
        Assert.Equal(UserRole.Admin, _accounts.GetUser(eng.Id)!.Role);

        _time.Advance(TimeSpan.FromDays(5));
        _accounts.Tick();
        var back = _accounts.GetUser(eng.Id)!;
        Assert.Equal(UserRole.Engineer, back.Role);
        Assert.Null(back.RoleUntil);

        var entries = _audit.Find(new AuditLog.Query(User: AuditLog.System));
        Assert.Contains(entries, e => e.Action == "临时角色到期改回" && e.Change == "管理员 → 工艺员" && e.Target == "测试eng1");
        Assert.Contains(entries, e => e.Action == "停用账号" && e.Target == "测试op1");
        Assert.True(_audit.Verify().Ok);
    }

    [Fact]
    public void Permission_matrix_follows_roles()
    {
        Assert.Null(Permissions.Refuse(UserRole.Viewer, Permissions.View));
        Assert.Null(Permissions.Refuse(UserRole.Viewer, Permissions.EmergencyStop));      // 急停谁都能按
        Assert.Equal("只能看的账号不能开始、暂停流程", Permissions.Refuse(UserRole.Viewer, Permissions.RunOperate));
        Assert.Null(Permissions.Refuse(UserRole.Operator, Permissions.RunOperate));
        Assert.Null(Permissions.Refuse(UserRole.Operator, Permissions.RunStop));
        Assert.Null(Permissions.Refuse(UserRole.Operator, Permissions.AlarmAck));
        Assert.NotNull(Permissions.Refuse(UserRole.Operator, Permissions.ProjectEdit));
        Assert.NotNull(Permissions.Refuse(UserRole.Operator, Permissions.AlarmShelve));
        Assert.NotNull(Permissions.Refuse(UserRole.Operator, Permissions.AuditRead));
        Assert.Null(Permissions.Refuse(UserRole.Engineer, Permissions.ProjectEdit));
        Assert.Null(Permissions.Refuse(UserRole.Engineer, Permissions.AuditRead));
        Assert.NotNull(Permissions.Refuse(UserRole.Engineer, Permissions.AlarmRules));
        Assert.NotNull(Permissions.Refuse(UserRole.Engineer, Permissions.UserManage));
        Assert.Null(Permissions.Refuse(UserRole.Admin, Permissions.UserManage));
        Assert.NotNull(Permissions.Refuse(UserRole.Admin, "made.up"));

        Assert.True(Permissions.NeedsSign(Permissions.RunStop));
        Assert.True(Permissions.NeedsReason(Permissions.RunStop));
        Assert.True(Permissions.NeedsSign(Permissions.AlarmRules));
        Assert.True(Permissions.NeedsSign(Permissions.UserManage));
        Assert.False(Permissions.NeedsSign(Permissions.RunOperate));

        var m = Permissions.Matrix();
        var stop = m.Rows.Single(r => r.Key == Permissions.RunStop);
        Assert.Equal("no", stop.Cells[UserRole.Viewer]);
        Assert.Equal("sign", stop.Cells[UserRole.Operator]);
        Assert.Equal("field", m.Rows.Single(r => r.Key == Permissions.RunOperate).Cells[UserRole.Operator]);
        Assert.Equal("yes", m.Rows.Single(r => r.Key == Permissions.EmergencyStop).Cells[UserRole.Viewer]);
        Assert.Equal("工艺员", m.RoleNames[UserRole.Engineer]);
        Assert.DoesNotContain(Permissions.ProjectEdit, Permissions.For(UserRole.Operator).Keys);
        Assert.Equal("sign", Permissions.For(UserRole.Admin)[Permissions.UserManage]);
    }
}
