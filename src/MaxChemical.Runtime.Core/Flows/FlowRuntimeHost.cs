using Microsoft.Extensions.Hosting;
using Microsoft.Extensions.Logging;

namespace MaxChemical.Runtime.Core.Flows;

/// <summary>
/// 流程运行时的启动和关闭。要排在设备宿主后面注册：启动时设备已经部署好，关闭时先于设备宿主停下。
/// 启动：编译配置里的存档 → 看有没有上次没做完的运行（有就进入 Recovering）→ 后台写检查点。
/// 关闭：保存检查点、停下运行（不算结束，下次启动时恢复）。
/// </summary>
public sealed class FlowRuntimeHost : BackgroundService
{
    private readonly FlowRuntime _runtime;
    private readonly ILogger<FlowRuntimeHost> _logger;

    public FlowRuntimeHost(FlowRuntime runtime, ILogger<FlowRuntimeHost> logger)
    {
        _runtime = runtime;
        _logger = logger;
    }

    public override async Task StartAsync(CancellationToken cancellationToken)
    {
        await _runtime.DeployStartupProjectAsync(cancellationToken).ConfigureAwait(false);
        try
        {
            await _runtime.RecoverAsync(cancellationToken).ConfigureAwait(false);
        }
        catch (Exception ex)
        {
            // 恢复出错不能让 Runtime 起不来；检查点文件还在，日志里能看到
            _logger.LogError(ex, "检查上次没做完的运行时出错");
        }
        await base.StartAsync(cancellationToken).ConfigureAwait(false);
    }

    protected override Task ExecuteAsync(CancellationToken stoppingToken)
        => Task.WhenAll(_runtime.RunCheckpointWriterAsync(stoppingToken), _runtime.RunTurnWatchAsync(stoppingToken));

    public override async Task StopAsync(CancellationToken cancellationToken)
    {
        try
        {
            await _runtime.ShutdownAsync().ConfigureAwait(false);
        }
        catch (Exception ex)
        {
            _logger.LogError(ex, "关闭流程运行时出错");
        }
        await base.StopAsync(cancellationToken).ConfigureAwait(false);
    }
}
