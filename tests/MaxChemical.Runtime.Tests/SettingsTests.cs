using System.IO.Compression;
using MaxChemical.Contracts;
using MaxChemical.Runtime.Core.Alarms;
using MaxChemical.Runtime.Core.Flows;
using MaxChemical.Runtime.Core.History;
using MaxChemical.Runtime.Core.Projects;
using MaxChemical.Runtime.Core.Settings;
using MaxChemical.Runtime.Core.Tags;
using MaxChemical.Runtime.Tests.Support;
using Microsoft.Extensions.Logging.Abstractions;
using Microsoft.Extensions.Time.Testing;
using Opt = Microsoft.Extensions.Options.Options;

namespace MaxChemical.Runtime.Tests;

/// <summary>设置页：能改的几项、数据占多少、现在备份一次。</summary>
public class SettingsTests
{
    private static string NewDir() => Path.Combine(Path.GetTempPath(), "mc-settings-tests", Guid.NewGuid().ToString("N"));

    private static string Cfg(string station) => station;

    [Fact]
    public void Settings_default_from_config_validate_persist_and_describe_changes()
    {
        var dir = NewDir();
        var opts = Opt.Create(new SettingsOptions { File = Path.Combine(dir, "settings.json") });
        var time = new FakeTimeProvider(DateTimeOffset.Now);
        var store = new SystemSettingsStore(opts, Cfg("1 号实验室"), time);
        Assert.Equal("1 号实验室", store.Current.StationName);
        Assert.Equal(10, store.Current.AutoLockMinutes);
        Assert.Equal("24h", store.Current.TimeFormat);

        SystemSettingsDto? pushed = null;
        store.Changed += (_, s) => pushed = s;
        var (s, change) = store.Update(new SystemSettingsRequest(StationName: " 2 号实验室 ", AutoLockMinutes: 0), "王工");
        Assert.Equal("2 号实验室", s.StationName);
        Assert.Equal(0, s.AutoLockMinutes);
        Assert.Equal("王工", s.UpdatedBy);
        Assert.Contains("名字 1 号实验室 → 2 号实验室", change);
        Assert.Contains("自动锁屏 10 min → 不锁", change);
        Assert.Same(s, pushed);

        // 没改的：不写、不算改动
        Assert.Equal("", store.Update(new SystemSettingsRequest(StationName: "2 号实验室"), "王工").Change);

        Assert.Throws<FlowRuntimeException>(() => store.Update(new SystemSettingsRequest(AutoLockMinutes: 7), "王工"));
        Assert.Throws<FlowRuntimeException>(() => store.Update(new SystemSettingsRequest(TimeFormat: "13h"), "王工"));
        Assert.Throws<FlowRuntimeException>(() => store.Update(new SystemSettingsRequest(StationName: "  "), "王工"));

        // 存多久：只能选给的几种
        Assert.Equal((0, 30, 30), (store.Current.ReadingsKeepDays, store.Current.LogKeepDays, store.Current.KeepBackups));
        Assert.Throws<FlowRuntimeException>(() => store.Update(new SystemSettingsRequest(ReadingsKeepDays: 10), "王工"));
        Assert.Throws<FlowRuntimeException>(() => store.Update(new SystemSettingsRequest(LogKeepDays: 1000), "王工"));
        Assert.Throws<FlowRuntimeException>(() => store.Update(new SystemSettingsRequest(KeepBackups: 1), "王工"));
        var (kept, keepChange) = store.Update(new SystemSettingsRequest(ReadingsKeepDays: 365, LogKeepDays: 90, KeepBackups: 10), "王工");
        Assert.Equal((365, 90, 10), (kept.ReadingsKeepDays, kept.LogKeepDays, kept.KeepBackups));
        Assert.Contains("原始读数 一直存 → 365 天", keepChange);

        // 重启以后还在
        var again = new SystemSettingsStore(opts, Cfg("1 号实验室"), time);
        Assert.Equal(365, again.Current.ReadingsKeepDays);
        Assert.Equal("2 号实验室", again.StationName);
        Assert.Equal(0, again.Current.AutoLockMinutes);

        // 文件坏了：用默认的，不挡启动
        File.WriteAllText(Path.Combine(dir, "settings.json"), "{坏的");
        Assert.Equal("1 号实验室", new SystemSettingsStore(opts, Cfg("1 号实验室"), time).StationName);
    }

    [Fact]
    public async Task Backup_has_state_projects_and_history_but_not_login_secrets_and_keeps_last_n()
    {
        var dir = NewDir();
        var state = Path.Combine(dir, "State");
        Directory.CreateDirectory(Path.Combine(state, "audit"));
        File.WriteAllText(Path.Combine(state, "users.json"), "[]");
        File.WriteAllText(Path.Combine(state, "sessions.json"), "secret");
        File.WriteAllText(Path.Combine(state, "login-sessions.json"), "secret");   // 配了别的名字的会话文件也不能进备份
        File.WriteAllText(Path.Combine(state, "auth-key.bin"), "secret");
        File.WriteAllText(Path.Combine(state, "audit", "2026-12.jsonl"), "{}");
        var projects = Path.Combine(dir, "Projects");
        Directory.CreateDirectory(projects);
        File.WriteAllText(Path.Combine(projects, "a.mcp"), "{}");

        var time = new FakeTimeProvider(new DateTimeOffset(2026, 12, 10, 9, 0, 0, TimeSpan.FromHours(8)));
        var historyOptions = new HistoryOptions { LocalFile = Path.Combine(state, "history.db"), SpoolFolder = Path.Combine(state, "history-spool") };
        var h = new Harness(dir: Path.Combine(dir, "h"));
        var alarms = new AlarmService(h.Tags, new NoDevicesRegistry(), h.Runtime, time,
            new TestOptions<AlarmOptions>(new AlarmOptions { File = Path.Combine(dir, "alarms.json"), RulesFile = Path.Combine(dir, "rules.json") }), NullLogger<AlarmService>.Instance);
        var writer = new HistoryWriter(Opt.Create(historyOptions), alarms, time, NullLogger<HistoryWriter>.Instance);
        await writer.Store.ListAsync(new HistoryStore.Query(), 0, 1, CancellationToken.None);   // 建好库
        var settings = new TestOptions<SettingsOptions>(new SettingsOptions { DataFolder = dir, BackupFolder = "Backups", KeepBackups = 2 });
        var m = new SystemMaintenance(writer, new ProjectStore(new TestOptions<ProjectOptions>(new ProjectOptions { Folder = projects }), NullLogger<ProjectStore>.Instance),
            settings, new TestOptions<TagOptions>(new TagOptions()), new TestOptions<AlarmOptions>(new AlarmOptions()),
            new TestOptions<MaxChemical.Runtime.Core.Accounts.AuthOptions>(new MaxChemical.Runtime.Core.Accounts.AuthOptions { SessionsFile = "State/login-sessions.json" }),
            new TestOptions<MaxChemical.Runtime.Core.Audit.AuditOptions>(new MaxChemical.Runtime.Core.Audit.AuditOptions()), time, NullLogger<SystemMaintenance>.Instance);

        var b = await m.BackupAsync(CancellationToken.None);
        Assert.Null(b.Note);
        using (var zip = ZipFile.OpenRead(Path.Combine(dir, "Backups", b.File)))
        {
            var names = zip.Entries.Select(e => e.FullName).ToList();
            Assert.Contains("State/users.json", names);
            Assert.Contains("State/audit/2026-12.jsonl", names);
            Assert.Contains("Projects/a.mcp", names);
            Assert.Contains("State/history.db", names);
            Assert.DoesNotContain("State/sessions.json", names);
            Assert.DoesNotContain("State/auth-key.bin", names);
            Assert.DoesNotContain("State/login-sessions.json", names);
            Assert.DoesNotContain(names, n => n.EndsWith(".tmp"));
        }

        // 同一秒再备份不会盖掉上一份；只留最近 2 份
        var same = await m.BackupAsync(CancellationToken.None);
        Assert.NotEqual(b.File, same.File);
        time.Advance(TimeSpan.FromSeconds(1)); await m.BackupAsync(CancellationToken.None);
        Assert.Equal(2, Directory.GetFiles(Path.Combine(dir, "Backups"), "helm-backup-*.zip").Length);

        var storage = m.Storage();
        Assert.Contains(storage.Parts, p => p.Name == "运行记录和曲线" && p.Bytes > 0);
        Assert.Contains(storage.Parts, p => p.Name == "审计记录" && p.Bytes == 2);
        Assert.Equal(2, storage.Backups.Count);
        Assert.Empty(Directory.GetFiles(Path.Combine(dir, "Backups"), "*.tmp"));
        Assert.Contains(storage.Retention, r => r.Name == "审计记录");
        await h.DisposeAsync();
    }

    private sealed class NoDevicesRegistry : MaxChemical.Runtime.Core.Devices.IDeviceRegistry
    {
        public IReadOnlyList<DeviceDto> GetAll() => Array.Empty<DeviceDto>();
        public DeviceDto? Get(string deviceId) => null;
        public bool TryGet(string deviceId, out DevicePlugins.Devices.IDevice device) { device = null!; return false; }
        public Task<IReadOnlyList<string>> LoadAsync(IReadOnlyList<DeviceInstanceConfig> configs, CancellationToken ct) => Task.FromResult<IReadOnlyList<string>>(Array.Empty<string>());
        public Task UnloadAsync(CancellationToken ct) => Task.CompletedTask;
        public IDisposable AcquireRunLease(string owner) => new MemoryStream();
        public event EventHandler? Changed { add { } remove { } }
        public event EventHandler<DeviceStatusChangedDto>? StatusChanged { add { } remove { } }
    }
}
