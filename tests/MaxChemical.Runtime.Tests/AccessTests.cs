using System.Text;
using System.Text.Json;
using MaxChemical.Contracts;
using MaxChemical.Runtime.Core.Access;
using MaxChemical.Runtime.Core.Assistant;
using MaxChemical.Runtime.Core.Flows;
using MaxChemical.Runtime.Tests.Support;
using Microsoft.Extensions.Logging.Abstractions;
using Microsoft.Extensions.Time.Testing;
using Xunit;

namespace MaxChemical.Runtime.Tests;

/// <summary>门禁接入：用模拟门禁（没有硬件）把绑卡、人脸、下发、读卡、收记录、全量同步走一遍；大华回答的解析单独测。</summary>
public sealed class AccessTests : IDisposable
{
    private sealed class Rot : ISecretProtector
    {
        public string Protect(string plain) => "enc:" + new string(plain.Reverse().ToArray());
        public string Unprotect(string t) => t.StartsWith("enc:", StringComparison.Ordinal) ? new string(t[4..].Reverse().ToArray()) : throw new FormatException("bad");
    }

    private readonly string _dir = Path.Combine(Path.GetTempPath(), "mc-access-" + Guid.NewGuid().ToString("N"));
    private readonly FakeTimeProvider _time = new(new DateTimeOffset(2026, 12, 16, 9, 0, 0, TimeSpan.FromHours(8)));
    private readonly FakeAccessDevices _fakes = new();
    private readonly List<UserDto> _accounts = new();
    private readonly CancellationTokenSource _cts = new();
    private readonly List<AccessService> _started = new();
    private static readonly byte[] Jpeg = { 0xFF, 0xD8, 0xFF, 0xE0, 1, 2, 3, 4, 5, 6, 7, 8 };

    public AccessTests()
    {
        _time.SetLocalTimeZone(TimeZoneInfo.CreateCustomTimeZone("cn", TimeSpan.FromHours(8), "cn", "cn"));
        _accounts.Add(User("u1", "李娜", "HT900"));
        _accounts.Add(User("u2", "王强", "HT901"));
    }

    public void Dispose()
    {
        _cts.Cancel();
        foreach (var s in _started) s.StopAsync(CancellationToken.None).Wait(TimeSpan.FromSeconds(5));
        try { Directory.Delete(_dir, true); } catch (IOException) { }
    }

    private static UserDto User(string id, string name, string no, bool disabled = false)
        => new(id, name, null, no, null, null, UserRole.Operator, null, null, true, false, false, disabled, null, null, null, null, null, null, false, Array.Empty<string>(), DateTimeOffset.UnixEpoch);

    private int _poll = 10;

    private AccessService New()
    {
        var o = new AccessOptions { File = Path.Combine(_dir, "access.json"), RecordsFile = Path.Combine(_dir, "records.jsonl"), FacesFolder = Path.Combine(_dir, "faces"), RetrySeconds = 5, ReadCardSeconds = 2, PollSeconds = _poll };
        return new AccessService(new AccessClientFactory(_fakes, _time), _fakes, new Rot(), _time, new TestOptions<AccessOptions>(o), NullLogger<AccessService>.Instance)
        {
            Accounts = () => _accounts.ToList(),
        };
    }

    /// <summary>启动服务、加一台模拟门禁、等它连上。</summary>
    private async Task<(AccessService S, AccessDeviceDto Dev, FakeAccessDevice Fake)> StartAsync()
    {
        var s = New();
        _started.Add(s);
        await s.StartAsync(_cts.Token);
        var dev = s.SaveDevice(new SaveAccessDeviceRequest(null, "一号门", null, null, null, null, true), "管理员");
        await Until(() => s.Devices().Single().State == "Online");
        return (s, dev, _fakes.Get(dev.Id));
    }

    private static async Task Until(Func<bool> ok, int seconds = 10)
    {
        var end = DateTime.UtcNow.AddSeconds(seconds);
        while (!ok())
        {
            if (DateTime.UtcNow > end) throw new TimeoutException("等不到");
            await Task.Delay(20);
        }
    }

    private static SaveAccessPersonRequest Cards(params string[] cards) => new(cards, null, null, true);

    [Fact]
    public async Task 绑卡以后下发到门禁_刷卡开门_记录带上名字()
    {
        var (s, dev, fake) = await StartAsync();
        AccessRecordDto? pushed = null;
        s.RecordAdded += r => pushed = r;

        var p = await s.SavePersonAsync("u1", Cards("a1b2 c3d4"), default);

        Assert.Equal(new[] { "A1B2C3D4" }, p.Cards);
        Assert.True(p.OnDevice);
        Assert.Equal("Synced", Assert.Single(p.Sync).State);
        Assert.Equal("李娜", fake.With(f => f.Users["HT900"].Name));
        Assert.Equal("HT900", fake.With(f => f.Cards["A1B2C3D4"]));

        s.SimulateSwipe(dev.Id, new AccessSwipeRequest("A1B2C3D4", null));
        await Until(() => pushed != null);
        Assert.True(pushed!.Granted);
        Assert.Equal("李娜", pushed.Name);
        Assert.Equal("HT900", pushed.EmployeeNo);
        Assert.Equal("卡", pushed.Method);
        Assert.Equal(pushed.Id, Assert.Single(s.Records("u1", null, 10)).Id);
        Assert.Empty(s.Records("u2", null, 10));
    }

    [Fact]
    public async Task 不认识的卡不开门_也记一条()
    {
        var (s, dev, _) = await StartAsync();
        s.SimulateSwipe(dev.Id, new AccessSwipeRequest("DEADBEEF", null));
        await Until(() => s.Records(null, null, 10).Count == 1);
        var r = s.Records(null, null, 10).Single();
        Assert.False(r.Granted);
        Assert.Null(r.Name);
        Assert.Equal("DEADBEEF", r.CardNo);
    }

    [Fact]
    public async Task 读卡_等到有人刷一张卡就拿到卡号()
    {
        var (s, dev, _) = await StartAsync();
        await s.SavePersonAsync("u2", Cards("11112222"), default);
        var reading = s.ReadCardAsync(dev.Id, default);
        await Task.Delay(100);
        s.SimulateSwipe(dev.Id, new AccessSwipeRequest("0A0B0C0D", null));
        var card = await reading;
        Assert.Equal("0A0B0C0D", card.CardNo);
        Assert.Null(card.UsedBy);

        var again = s.ReadCardAsync(dev.Id, default);
        await Task.Delay(100);
        s.SimulateSwipe(dev.Id, new AccessSwipeRequest("11112222", null));
        Assert.Equal("王强", (await again).UsedBy);
    }

    [Fact]
    public async Task 读卡_没人刷就超时()
    {
        var (s, dev, _) = await StartAsync();
        var ex = await Assert.ThrowsAsync<FlowRuntimeException>(() => s.ReadCardAsync(dev.Id, default));
        Assert.Equal(408, ex.Status);
    }

    [Fact]
    public async Task 一张卡不能绑两个人_每人最多五张()
    {
        var (s, _, _) = await StartAsync();
        await s.SavePersonAsync("u1", Cards("AAAA0001"), default);
        var ex = await Assert.ThrowsAsync<FlowRuntimeException>(() => s.SavePersonAsync("u2", Cards("aaaa0001"), default));
        Assert.Equal(409, ex.Status);
        Assert.Contains("李娜", ex.Message);
        ex = await Assert.ThrowsAsync<FlowRuntimeException>(() => s.SavePersonAsync("u2", Cards("B001", "B002", "B003", "B004", "B005", "B006"), default));
        Assert.Equal(400, ex.Status);
        ex = await Assert.ThrowsAsync<FlowRuntimeException>(() => s.SavePersonAsync("u2", Cards("卡号"), default));
        Assert.Equal(400, ex.Status);
    }

    [Fact]
    public async Task 人脸_没勾同意不收_勾了才下发_照片加密存_删了门禁上也没了()
    {
        var (s, dev, fake) = await StartAsync();
        var photo = Convert.ToBase64String(Jpeg);
        var ex = await Assert.ThrowsAsync<FlowRuntimeException>(() => s.SaveFaceAsync("u1", new SaveAccessFaceRequest(photo, false), "管理员", default));
        Assert.Equal(400, ex.Status);
        Assert.Contains("同意", ex.Message);
        await Assert.ThrowsAsync<FlowRuntimeException>(() => s.SaveFaceAsync("u1", new SaveAccessFaceRequest(Convert.ToBase64String(new byte[] { 1, 2, 3, 4 }), true), "管理员", default));

        var p = await s.SaveFaceAsync("u1", new SaveAccessFaceRequest("data:image/jpeg;base64," + photo, true), "管理员", default);
        Assert.True(p.HasFace);
        Assert.Equal("管理员", p.FaceBy);
        Assert.Equal(Jpeg, fake.With(f => f.Faces["HT900"]));
        Assert.Equal(Jpeg, s.Face("u1"));   // 管理员能把录过的照片取回来看
        Assert.Null(s.Face("u2"));
        var stored = File.ReadAllText(Directory.GetFiles(Path.Combine(_dir, "faces")).Single());
        Assert.DoesNotContain(photo, stored);
        Assert.DoesNotContain(photo, File.ReadAllText(Path.Combine(_dir, "access.json")));

        s.SimulateSwipe(dev.Id, new AccessSwipeRequest(null, "HT900"));
        await Until(() => s.Records("u1", null, 10).Count == 1);
        Assert.Equal("人脸", s.Records("u1", null, 10).Single().Method);

        p = await s.DeleteFaceAsync("u1", default);
        Assert.False(p.HasFace);
        Assert.False(fake.With(f => f.Faces.ContainsKey("HT900")));
        Assert.False(fake.With(f => f.Users.ContainsKey("HT900")));   // 卡和人脸都没有了：门禁上不留这个人
        Assert.Empty(Directory.GetFiles(Path.Combine(_dir, "faces")));
    }

    [Fact]
    public async Task 账号停用_门禁上的人卡人脸都删掉_再启用又下发()
    {
        var (s, _, fake) = await StartAsync();
        await s.SavePersonAsync("u1", Cards("C0FFEE01"), default);
        await s.SaveFaceAsync("u1", new SaveAccessFaceRequest(Convert.ToBase64String(Jpeg), true), "管理员", default);

        _accounts[0] = User("u1", "李娜", "HT900", disabled: true);
        await s.SyncPendingAsync(default);
        Assert.Equal(0, fake.With(f => f.Users.Count + f.Cards.Count + f.Faces.Count));
        var p = s.Person("u1");
        Assert.False(p.OnDevice);
        Assert.Equal("账号停用了", p.WhyNot);

        _accounts[0] = User("u1", "李娜", "HT900");
        await s.SyncPendingAsync(default);
        Assert.Equal("HT900", fake.With(f => f.Cards["C0FFEE01"]));
        Assert.True(fake.With(f => f.Faces.ContainsKey("HT900")));
    }

    [Fact]
    public async Task 不让开门_从门禁上删掉_改名字会重新下发()
    {
        var (s, _, fake) = await StartAsync();
        await s.SavePersonAsync("u1", Cards("C0FFEE02"), default);
        _accounts[0] = User("u1", "李娜娜", "HT900");
        Assert.Equal("Pending", s.Person("u1").Sync.Single().State);
        await s.SyncPendingAsync(default);
        Assert.Equal("李娜娜", fake.With(f => f.Users["HT900"].Name));

        var p = await s.SavePersonAsync("u1", new SaveAccessPersonRequest(new[] { "C0FFEE02" }, null, null, false), default);
        Assert.False(p.OnDevice);
        Assert.Equal("没让开门", p.WhyNot);
        Assert.Equal(0, fake.With(f => f.Users.Count + f.Cards.Count));
        Assert.Equal(new[] { "C0FFEE02" }, p.Cards);   // 平台上的卡还留着
    }

    [Fact]
    public async Task 有效期下发到门禁_过期的刷卡不开门()
    {
        var (s, dev, _) = await StartAsync();
        var now = _time.GetLocalNow();
        await s.SavePersonAsync("u1", new SaveAccessPersonRequest(new[] { "E0000001" }, now.AddDays(-2), now.AddDays(-1), true), default);
        s.SimulateSwipe(dev.Id, new AccessSwipeRequest("E0000001", null));
        await Until(() => s.Records("u1", null, 10).Count == 1);
        var r = s.Records("u1", null, 10).Single();
        Assert.False(r.Granted);
        Assert.Equal("过了有效期", r.Error);
        await Assert.ThrowsAsync<FlowRuntimeException>(() => s.SavePersonAsync("u1", new SaveAccessPersonRequest(new[] { "E0000001" }, now, now.AddDays(-1), true), default));
    }

    [Fact]
    public async Task 下发失败记下原因_后面重试成了变成已同步()
    {
        var (s, _, fake) = await StartAsync();
        fake.With(f => { f.FailNext = "门禁存储满了"; });
        var p = await s.SavePersonAsync("u1", Cards("F0000001"), default);
        var sync = Assert.Single(p.Sync);
        Assert.Equal("Failed", sync.State);
        Assert.Equal("门禁存储满了", sync.Error);

        await s.SyncPendingAsync(default);
        Assert.Equal("Synced", s.Person("u1").Sync.Single().State);
        Assert.Equal("HT900", fake.With(f => f.Cards["F0000001"]));
    }

    [Fact]
    public async Task 全量同步_以平台为准_门禁上多出来的人删掉_少了的补上()
    {
        var (s, dev, fake) = await StartAsync();
        await s.SavePersonAsync("u1", Cards("AB000001"), default);
        fake.With(f =>
        {
            f.Users["GHOST"] = new AccessUserSpec("GHOST", "不在平台上的人", null, null);
            f.Cards.Remove("AB000001");   // 有人在门禁上把卡删了
        });

        var r = await s.FullSyncAsync(dev.Id, default);

        Assert.Equal(1, r.Removed);
        Assert.Equal(1, r.Pushed);
        Assert.Equal(0, r.Failed);
        Assert.Null(r.Note);
        Assert.False(fake.With(f => f.Users.ContainsKey("GHOST")));
        Assert.Equal("HT900", fake.With(f => f.Cards["AB000001"]));
    }

    [Fact]
    public async Task 断线期间的记录_重连后补回来_不重复()
    {
        var (s, dev, fake) = await StartAsync();
        await s.SavePersonAsync("u1", Cards("AC000001"), default);
        s.SimulateSwipe(dev.Id, new AccessSwipeRequest("AC000001", null));
        await Until(() => s.Records(null, null, 10).Count == 1);

        // 关掉这台门禁（不再收），门禁上又刷了一次，再打开：补回来 1 条，原来那条不重复
        s.SaveDevice(new SaveAccessDeviceRequest(dev.Id, "一号门", null, null, null, null, true, Enabled: false), "管理员");
        _time.Advance(TimeSpan.FromMinutes(10));
        fake.Swipe("AC000001", null, _time.GetLocalNow(), raise: false);
        _time.Advance(TimeSpan.FromMinutes(1));
        s.SaveDevice(new SaveAccessDeviceRequest(dev.Id, "一号门", null, null, null, null, true), "管理员");
        await Until(() => s.Records(null, null, 10).Count == 2);
        await Task.Delay(200);
        Assert.Equal(2, s.Records(null, null, 10).Count);

        // 重启 Runtime：记录从文件读回来
        var again = New();
        Assert.Equal(2, again.Records("u1", null, 10).Count);
    }

    [Fact]
    public async Task 长连接没报的记录_连着的时候定时查回来_读卡不认查回来的旧记录()
    {
        _poll = 1;
        var (s, dev, fake) = await StartAsync();
        await s.SavePersonAsync("u1", Cards("AD000001"), default);
        AccessRecordDto? pushed = null;
        s.RecordAdded += r => pushed = r;

        // 门禁上刷了一次，但长连接没报：不用等重连，几秒内查回来，也推给界面
        fake.Swipe("AD000001", null, _time.GetLocalNow(), raise: false);
        await Until(() => s.Records("u1", null, 10).Count == 1);
        await Until(() => pushed != null);

        // 之后每次再查都会带回这一条：不重复记，读卡也不把它当成刚刷的
        var ex = await Assert.ThrowsAsync<FlowRuntimeException>(() => s.ReadCardAsync(dev.Id, default));
        Assert.Equal(408, ex.Status);
        Assert.Single(s.Records(null, null, 10));
    }

    [Fact]
    public async Task 接口密码加密存_不往外给_真门禁要填密码和地址()
    {
        var s = New();
        var ex = Assert.Throws<FlowRuntimeException>(() => s.SaveDevice(new SaveAccessDeviceRequest(null, "北门", "192.168.1.100", null, "admin", null, false), "管理员"));
        Assert.Contains("密码", ex.Message);
        Assert.Throws<FlowRuntimeException>(() => s.SaveDevice(new SaveAccessDeviceRequest(null, "北门", "http://192.168.1.100", null, "admin", "p@ss-一二三", false), "管理员"));

        var d = s.SaveDevice(new SaveAccessDeviceRequest(null, "北门", "192.168.1.100", null, "admin", "p@ss-一二三", false), "管理员");
        Assert.True(d.PasswordSet);
        Assert.Equal(80, d.Port);
        Assert.DoesNotContain("p@ss", JsonSerializer.Serialize(d));
        Assert.DoesNotContain("p@ss-一二三", File.ReadAllText(Path.Combine(_dir, "access.json"), Encoding.UTF8));
        // 不填密码再存一次：留着原来的
        Assert.True(s.SaveDevice(new SaveAccessDeviceRequest(d.Id, "北门", "192.168.1.100", 8080, "admin", null, false), "管理员").PasswordSet);
        await Task.CompletedTask;
    }

    // ───────────── 大华的回答怎么解析 ─────────────

    [Fact]
    public void 大华_实时记录分几段到_也能拼出来()
    {
        var scanner = new DahuaAccessClient.EventScanner();
        var text = "--myboundary\r\nContent-Type: text/plain\r\nContent-Length: 9\r\n\r\nHeartbeat\r\n--myboundary\r\nContent-Type: text/plain\r\nContent-Length: 200\r\n\r\n"
            + "Code=AccessControl;action=Pulse;index=0;data={\n \"CardNo\" : \"A1B2C3D4\",\n \"CardName\" : \"带 } 括号的名字\",\n \"UserID\" : \"HT900\",\n \"Method\" : 1,\n \"Status\" : 1,\n \"Door\" : 0,\n \"UTC\" : 1797382800\n}\r\n"
            + "--myboundary\r\n\r\nCode=AccessControl;action=Pulse;index=0;data={\"CardNo\":\"DEADBEEF\",\"UserID\":\"\",\"Method\":1,\"Status\":0,\"ErrorCode\":16,\"UTC\":1797382860}\r\n";
        var got = new List<JsonElement>();
        for (var i = 0; i < text.Length; i += 37) got.AddRange(scanner.Feed(text.Substring(i, Math.Min(37, text.Length - i))));
        Assert.Equal(2, got.Count);

        var ok = DahuaAccessClient.ToEvent(got[0], _time)!;
        Assert.Equal(("HT900", "A1B2C3D4", "卡", true), (ok.UserId, ok.CardNo, ok.Method, ok.Granted));
        Assert.Equal(DateTimeOffset.FromUnixTimeSeconds(1797382800), ok.At);
        Assert.Equal(TimeSpan.FromHours(8), ok.At.Offset);

        var no = DahuaAccessClient.ToEvent(got[1], _time)!;
        Assert.Null(no.UserId);
        Assert.False(no.Granted);
        Assert.Contains("0x10", no.Error);
    }

    [Fact]
    public void 大华_补拉记录的回答()
    {
        var text = "found=2\r\nrecords[0].CardNo=A1B2C3D4\r\nrecords[0].CreateTime=1797382800\r\nrecords[0].Method=15\r\nrecords[0].Status=1\r\nrecords[0].UserID=HT900\r\nrecords[0].Door=0\r\n"
            + "records[1].CardNo=DEADBEEF\r\nrecords[1].CreateTime=1797382860\r\nrecords[1].Method=1\r\nrecords[1].Status=0\r\nrecords[1].ErrorCode=16\r\nrecords[1].UserID=\r\n";
        var list = DahuaAccessClient.ParseRecords(text, _time);
        Assert.Equal(2, list.Count);
        Assert.Equal(("HT900", "人脸", true), (list[0].UserId, list[0].Method, list[0].Granted));
        Assert.Equal((null, "DEADBEEF", false), (list[1].UserId, list[1].CardNo, list[1].Granted));
        Assert.Empty(DahuaAccessClient.ParseRecords("found=0\r\n", _time));
    }
}
