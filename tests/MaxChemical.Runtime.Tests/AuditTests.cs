using MaxChemical.Contracts;
using MaxChemical.Runtime.Core.Audit;
using MaxChemical.Runtime.Tests.Support;
using Microsoft.Extensions.Logging.Abstractions;
using Microsoft.Extensions.Time.Testing;

namespace MaxChemical.Runtime.Tests;

public sealed class AuditTests : IDisposable
{
    private readonly string _dir = Path.Combine(Path.GetTempPath(), "mc-audit-" + Guid.NewGuid().ToString("N"));
    private readonly FakeTimeProvider _time = new(new DateTimeOffset(2026, 11, 30, 23, 59, 0, TimeSpan.FromHours(8)));

    private AuditLog New() => new(_time, new TestOptions<AuditOptions>(new AuditOptions { Folder = _dir }), NullLogger<AuditLog>.Instance);

    public void Dispose()
    {
        try { Directory.Delete(_dir, true); } catch (IOException) { }
    }

    private static readonly AuditUserDto Zhang = new("u-1", "张伟");

    private void WriteSome(AuditLog log)
    {
        log.Write(new AuditWrite(Zhang, AuditLog.Field, "127.0.0.1", "开始流程", "升温后连续反应 · RUN-0004"));
        _time.Advance(TimeSpan.FromMinutes(2));   // 跨月：12 月的记在另一个文件
        log.Write(new AuditWrite(new("u-2", "赵敏"), AuditLog.Field, "127.0.0.1", "确认报警", "碳化硅 T1 超上限"));
        log.Write(new AuditWrite(Zhang, AuditLog.Field, "127.0.0.1", "停止整个流程", "升温后连续反应 · RUN-0004",
            "T1 第二次超过 80 ℃，先停下查背压阀", null, new AuditSignatureDto(SignatureMeaning.Execute, "张伟")));
        log.Write(new AuditWrite(new(null, "工号 HT-9"), "192.168.1.20", "192.168.1.20", "登录失败", Ok: false, Why: "工号或密码不对"));
    }

    [Fact]
    public void Entries_are_chained_and_queryable_newest_first()
    {
        var log = New();
        WriteSome(log);
        Assert.Equal(2, Directory.GetFiles(_dir, "*.jsonl").Length);

        var all = log.Find(new AuditLog.Query());
        Assert.Equal(new long[] { 4, 3, 2, 1 }, all.Select(e => e.Seq));
        Assert.Equal("", all[^1].PrevHash);
        Assert.Equal(all[1].Hash, all[0].PrevHash);
        Assert.Equal("没让做：工号或密码不对", all[0].Result);
        Assert.Equal("做了", all[1].Result);

        Assert.Single(log.Find(new AuditLog.Query(SignedOnly: true)));
        Assert.Equal(2, log.Find(new AuditLog.Query(User: "张伟")).Count);
        Assert.Single(log.Find(new AuditLog.Query(Q: "背压阀")));
        Assert.Single(log.Find(new AuditLog.Query(Terminal: "192.168")));
        Assert.Equal(2, log.Page(new AuditLog.Query(), 1, 2).Items.Count);
        Assert.Equal(4, log.Page(new AuditLog.Query(), 1, 2).Total);

        var v = log.Verify();
        Assert.True(v.Ok);
        Assert.Equal(4, v.Count);

        // 重新打开接着记，链不断
        var again = New();
        var e5 = again.Write(new AuditWrite(Zhang, AuditLog.Field, null, "退出登录"))!;
        Assert.Equal(5, e5.Seq);
        Assert.Equal(all[0].Hash, e5.PrevHash);
        Assert.True(again.Verify().Ok);

        var csv = again.Csv(again.Find(new AuditLog.Query()));
        Assert.StartsWith("﻿序号,时间,谁", csv);
        Assert.Contains(e5.Hash, csv);
    }

    [Fact]
    public void Changing_or_deleting_a_line_is_detected()
    {
        var log = New();
        WriteSome(log);
        var dec = Directory.GetFiles(_dir, "2026-12.jsonl").Single();
        var lines = File.ReadAllLines(dec);

        // 改一个字
        File.WriteAllLines(dec, new[] { lines[0], lines[1].Replace("背压阀", "背压泵"), lines[2] });
        var v = log.Verify();
        Assert.False(v.Ok);
        Assert.Equal(3, v.BrokenAtSeq);
        Assert.Contains("被改过", v.Problem);

        // 删一条
        File.WriteAllLines(dec, new[] { lines[0], lines[2] });
        v = log.Verify();
        Assert.False(v.Ok);
        Assert.Equal(3, v.BrokenAtSeq);
        Assert.Equal(2, v.Count);

        // 改了以后把指纹也重算（但上一条指纹接不上后面）：照样查得出来
        File.WriteAllLines(dec, lines);
        var nov = Directory.GetFiles(_dir, "2026-11.jsonl").Single();
        File.WriteAllText(nov, File.ReadAllText(nov).Replace("开始流程", "开始流程了"));
        v = log.Verify();
        Assert.False(v.Ok);
        Assert.Equal(1, v.BrokenAtSeq);
    }
}
