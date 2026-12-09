using MaxChemical.Contracts;
using MaxChemical.Runtime.Core.Tags;
using Microsoft.AspNetCore.SignalR;
using Microsoft.Extensions.Options;

namespace MaxChemical.Runtime.Hubs;

/// <summary>
/// 每 PushIntervalMs（默认 250ms）把 Tag Store 里变化过的 Tag 推给订阅者（TagsUpdated），
/// 每 HeartbeatSeconds（默认 5 秒）推一次 RuntimeHeartbeat。
/// 设备被卸载或重新部署时推 TagsRemoved(Tag 名列表)。推送失败的批次下一轮重推。
/// 一个客户端同时订阅了设备和其中某个 Tag 时会收到两遍同一个值；按 Tag 名覆盖即可，没有副作用。
/// 客户端合并更新时按 Timestamp：只用比手里更新的值（订阅时拿到的快照和紧接着的一批推送可能先后颠倒）。
/// </summary>
public sealed class TagBroadcaster : BackgroundService
{
    private readonly TagStore _store;
    private readonly IHubContext<RuntimeHub> _hub;
    private readonly IOptionsMonitor<TagOptions> _options;
    private readonly RuntimeClock _clock;
    private readonly ILogger<TagBroadcaster> _logger;

    public TagBroadcaster(TagStore store, IHubContext<RuntimeHub> hub, IOptionsMonitor<TagOptions> options, RuntimeClock clock, ILogger<TagBroadcaster> logger)
    {
        _store = store;
        _hub = hub;
        _options = options;
        _clock = clock;
        _logger = logger;
    }

    protected override async Task ExecuteAsync(CancellationToken stoppingToken)
    {
        var lastHeartbeat = DateTimeOffset.MinValue;
        while (!stoppingToken.IsCancellationRequested)
        {
            var opt = _options.CurrentValue;
            try
            {
                var removed = _store.DrainRemoved();
                if (removed.Count > 0)
                {
                    try
                    {
                        // 设备被卸载 / 重新部署：通知所有客户端把这些 Tag 去掉
                        await _hub.Clients.All.SendAsync("TagsRemoved", removed, stoppingToken);
                    }
                    catch (Exception) when (!stoppingToken.IsCancellationRequested)
                    {
                        _store.MarkRemoved(removed);
                        throw;
                    }
                }

                var changed = _store.DrainChanged();
                if (changed.Count > 0)
                {
                    try
                    {
                        await PushAsync(changed, stoppingToken);
                    }
                    catch (Exception) when (!stoppingToken.IsCancellationRequested)
                    {
                        // 这一批没推出去：重新标成变化，下一轮再推
                        _store.MarkDirty(changed.Select(t => t.Tag));
                        throw;
                    }
                }

                var now = DateTimeOffset.Now;
                if (now - lastHeartbeat >= TimeSpan.FromSeconds(Math.Max(1, opt.HeartbeatSeconds)))
                {
                    lastHeartbeat = now;
                    await _hub.Clients.All.SendAsync("RuntimeHeartbeat", new RuntimeHeartbeatDto(now, _clock.StartedAt), stoppingToken);
                }
            }
            catch (OperationCanceledException) when (stoppingToken.IsCancellationRequested)
            {
                break;
            }
            catch (Exception ex)
            {
                // 推送失败（客户端断开等）不能让推送循环停掉
                _logger.LogWarning(ex, "推送 Tag 变化出错");
            }

            try
            {
                await Task.Delay(Math.Max(50, opt.PushIntervalMs), stoppingToken);
            }
            catch (OperationCanceledException)
            {
                break;
            }
        }
    }

    private async Task PushAsync(IReadOnlyList<TagDto> changed, CancellationToken ct)
    {
        await _hub.Clients.Group(RuntimeHub.AllGroup).SendAsync("TagsUpdated", changed, ct);

        foreach (var byDevice in changed.Where(t => t.DeviceId != null).GroupBy(t => t.DeviceId!))
            await _hub.Clients.Group(RuntimeHub.DeviceGroup(byDevice.Key)).SendAsync("TagsUpdated", byDevice.ToList(), ct);

        foreach (var tag in changed)
            await _hub.Clients.Group(RuntimeHub.TagGroup(tag.Tag)).SendAsync("TagsUpdated", new[] { tag }, ct);
    }
}
