using MaxChemical.Contracts;
using MaxChemical.Runtime.Core.Audit;
using MaxChemical.Runtime.Core.History;
using Microsoft.Extensions.Hosting;
using Microsoft.Extensions.Logging;

namespace MaxChemical.Runtime.Core.Settings;

/// <summary>
/// 按设置里的「存多久」清理（启动 1 分钟后、之后每 6 小时、改了设置马上）：
/// 原始读数（运行结束 N 天以后；步骤、结果、报警、签名留着，签了名的不删）、Runtime 日志（runtime-*.log 超过 N 天的）、多出来的旧备份。
/// 删了原始读数记一条审计（系统做的）。审计记录不在这里，永远不删。
/// </summary>
public sealed class RetentionService : BackgroundService
{
    private readonly SystemSettingsStore _settings;
    private readonly HistoryWriter _history;
    private readonly SystemMaintenance _maintenance;
    private readonly AuditLog _audit;
    private readonly TimeProvider _time;
    private readonly ILogger<RetentionService> _logger;
    private readonly SemaphoreSlim _kick = new(0, 1);
    private readonly SemaphoreSlim _once = new(1, 1);

    public RetentionService(SystemSettingsStore settings, HistoryWriter history, SystemMaintenance maintenance, AuditLog audit, TimeProvider time, ILogger<RetentionService> logger)
    {
        _settings = settings;
        _history = history;
        _maintenance = maintenance;
        _audit = audit;
        _time = time;
        _logger = logger;
        settings.Changed += (_, _) => { if (_kick.CurrentCount == 0) try { _kick.Release(); } catch (SemaphoreFullException) { } };
    }

    protected override async Task ExecuteAsync(CancellationToken stoppingToken)
    {
        try { await Task.Delay(TimeSpan.FromMinutes(1), _time, stoppingToken).ConfigureAwait(false); }
        catch (OperationCanceledException) { return; }
        while (!stoppingToken.IsCancellationRequested)
        {
            try { await RunOnceAsync(stoppingToken).ConfigureAwait(false); }
            catch (OperationCanceledException) when (stoppingToken.IsCancellationRequested) { return; }
            catch (Exception ex) { _logger.LogWarning(ex, "按保留设置清理没做完，下次再试"); }
            try { await _kick.WaitAsync(TimeSpan.FromHours(6), stoppingToken).ConfigureAwait(false); }
            catch (OperationCanceledException) { return; }
        }
    }

    /// <summary>清理一遍；返回删了原始读数的运行数。测试里直接调。</summary>
    public async Task<int> RunOnceAsync(CancellationToken ct)
    {
        await _once.WaitAsync(ct).ConfigureAwait(false);
        try
        {
            var s = _settings.Current;
            var now = _time.GetLocalNow();
            var runs = 0;
            try
            {
                if (s.ReadingsKeepDays > 0)
                    // 每删完一批记一条审计（写明是哪几次运行）：中途出错，前面删了的也有记录
                    runs = await _history.Store.ClearOldReadingsAsync(now.AddDays(-s.ReadingsKeepDays), now, ct, ids =>
                    {
                        _logger.LogInformation("按保留设置删了 {Runs} 次运行的原始读数（{Days} 天以前结束的）", ids.Count, s.ReadingsKeepDays);
                        _audit.Write(new AuditWrite(AuditLog.SystemUser, AuditLog.System, null, "按保留设置删原始读数", "运行记录", null,
                            $"{ids.Count} 次运行（{s.ReadingsKeepDays} 天以前结束的；步骤、结果、报警、签名留着，签了名的不删）：{string.Join("、", ids)}"));
                    }).ConfigureAwait(false);
            }
            finally
            {
                // 删读数出错也照样清日志和旧备份
                CleanLogs(s.LogKeepDays, now);
                _maintenance.Prune();
            }
            return runs;
        }
        finally { _once.Release(); }
    }

    private void CleanLogs(int days, DateTimeOffset now)
    {
        // 和 Program.cs 里 Serilog 写的是同一个目录
        var folder = Path.Combine(AppContext.BaseDirectory, "Logs");
        if (!Directory.Exists(folder)) return;
        var cut = now.AddDays(-Math.Max(1, days)).UtcDateTime;
        foreach (var f in new DirectoryInfo(folder).EnumerateFiles("runtime-*.log").Where(f => f.LastWriteTimeUtc < cut))
        {
            try { f.Delete(); }
            catch (Exception ex) when (ex is IOException or UnauthorizedAccessException) { _logger.LogDebug("删旧日志 {File} 失败：{Error}", f.Name, ex.Message); }
        }
    }
}
