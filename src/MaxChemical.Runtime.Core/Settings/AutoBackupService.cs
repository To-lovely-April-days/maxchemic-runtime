using MaxChemical.Contracts;
using MaxChemical.Runtime.Core.Audit;
using Microsoft.Extensions.Hosting;
using Microsoft.Extensions.Logging;

namespace MaxChemical.Runtime.Core.Settings;

/// <summary>
/// 自动备份（设置 · 数据和备份）：每 5 分钟看一眼到没到点（SystemMaintenance.AutoBackupIfDueAsync），到了就备份一次、记审计。
/// 那个点 Runtime 没开着的，开起来以后补做。出错隔 1 小时再试。改了设置马上再看一眼。
/// </summary>
public sealed class AutoBackupService : BackgroundService
{
    private readonly SystemMaintenance _maintenance;
    private readonly AuditLog _audit;
    private readonly TimeProvider _time;
    private readonly ILogger<AutoBackupService> _logger;
    private readonly SemaphoreSlim _kick = new(0, 1);

    public AutoBackupService(SystemSettingsStore settings, SystemMaintenance maintenance, AuditLog audit, TimeProvider time, ILogger<AutoBackupService> logger)
    {
        _maintenance = maintenance;
        _audit = audit;
        _time = time;
        _logger = logger;
        settings.Changed += (_, _) => { if (_kick.CurrentCount == 0) try { _kick.Release(); } catch (SemaphoreFullException) { } };
    }

    protected override async Task ExecuteAsync(CancellationToken stoppingToken)
    {
        try { await Task.Delay(TimeSpan.FromMinutes(2), _time, stoppingToken).ConfigureAwait(false); }
        catch (OperationCanceledException) { return; }
        while (!stoppingToken.IsCancellationRequested)
        {
            await RunOnceAsync(stoppingToken).ConfigureAwait(false);
            try { await _kick.WaitAsync(TimeSpan.FromMinutes(5), stoppingToken).ConfigureAwait(false); }
            catch (OperationCanceledException) { return; }
        }
    }

    /// <summary>看一眼、到点就做；测试里直接调。</summary>
    public async Task<BackupDto?> RunOnceAsync(CancellationToken ct)
    {
        try
        {
            var b = await _maintenance.AutoBackupIfDueAsync(ct).ConfigureAwait(false);
            if (b != null)
                _audit.Write(new AuditWrite(AuditLog.SystemUser, AuditLog.System, null, "自动备份", b.File, null,
                    $"{b.Bytes / 1024.0 / 1024.0:0.0} MB" + (b.Note != null ? " · " + b.Note : "")));
            return b;
        }
        catch (OperationCanceledException) when (ct.IsCancellationRequested) { return null; }
        catch (Exception ex)
        {
            _logger.LogWarning("自动备份没做成：{Error}", ex.Message);
            try { _audit.Write(new AuditWrite(AuditLog.SystemUser, AuditLog.System, null, "自动备份没做成", "备份", null, ex.Message)); }
            catch (Exception e2) when (e2 is IOException or InvalidOperationException) { }
            return null;
        }
    }
}
