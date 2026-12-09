using System.Collections.Concurrent;
using MaxChemical.Contracts;
using Microsoft.Extensions.Logging;

namespace MaxChemical.Runtime.Core.Flows;

public enum RespondOutcome { Accepted, NotFound, AlreadyResolved, InvalidOption }

/// <summary>
/// 交互请求（架构 4.4.4，取代对话框）。Runtime 负责计时：倒计时到点由执行器自己结束请求，不需要任何客户端在线。
/// 多个客户端同时回复时，第一个有效回复生效。
/// </summary>
public sealed class InteractionManager
{
    private readonly ConcurrentDictionary<string, InteractionHandle> _pending = new(StringComparer.Ordinal);
    private readonly TimeProvider _time;
    private readonly ILogger<InteractionManager> _logger;

    public InteractionManager(TimeProvider time, ILogger<InteractionManager> logger)
    {
        _time = time;
        _logger = logger;
    }

    /// <summary>新的请求，或者已有请求的内容更新了（同一个 InteractionId，客户端覆盖）。</summary>
    public event EventHandler<InteractionRequestDto>? Requested;
    public event EventHandler<InteractionResolvedDto>? Resolved;

    public IReadOnlyList<InteractionRequestDto> GetPending(string? runId = null)
        => _pending.Values.Select(h => h.Current).Where(r => runId == null || r.RunId == runId).OrderBy(r => r.CreatedAt).ToList();

    public InteractionRequestDto? Get(string interactionId) => _pending.TryGetValue(interactionId, out var h) ? h.Current : null;

    internal InteractionHandle Open(string runId, string? nodeId, InteractionKind kind, string title, string message,
        DateTimeOffset? deadline, IReadOnlyList<InteractionOptionDto> options, IReadOnlyDictionary<string, object?>? details = null)
    {
        var dto = new InteractionRequestDto(
            InteractionId: "ix-" + Guid.NewGuid().ToString("N")[..12],
            RunId: runId,
            NodeId: nodeId,
            Kind: kind,
            Title: title,
            Message: message,
            CreatedAt: _time.GetLocalNow(),
            Deadline: deadline,
            Options: options,
            DefaultOptionId: options.FirstOrDefault(o => o.IsDefault)?.Id,
            Details: details ?? new Dictionary<string, object?>());
        var handle = new InteractionHandle(this, dto);
        _pending[dto.InteractionId] = handle;
        _logger.LogInformation("交互请求 {Id}（{Kind}）：{Title}", dto.InteractionId, kind, title);
        Raise(Requested, dto);
        return handle;
    }

    public RespondOutcome Respond(string interactionId, string optionId)
    {
        if (!_pending.TryGetValue(interactionId, out var handle)) return RespondOutcome.NotFound;
        if (handle.Current.Options.All(o => o.Id != optionId)) return RespondOutcome.InvalidOption;
        return handle.Complete(InteractionResolution.Responded, optionId) ? RespondOutcome.Accepted : RespondOutcome.AlreadyResolved;
    }

    /// <summary>流程结束时作废它的全部请求。</summary>
    internal void CancelRun(string runId)
    {
        foreach (var h in _pending.Values.Where(h => h.Current.RunId == runId).ToList())
            h.Complete(InteractionResolution.Cancelled, null);
    }

    internal void OnUpdated(InteractionHandle handle) => Raise(Requested, handle.Current);

    internal void OnCompleted(InteractionHandle handle, InteractionResolution resolution, string? optionId)
    {
        _pending.TryRemove(handle.Current.InteractionId, out _);
        _logger.LogInformation("交互请求 {Id} 结束：{Resolution} {Option}", handle.Current.InteractionId, resolution, optionId);
        Raise(Resolved, new InteractionResolvedDto(handle.Current.InteractionId, handle.Current.RunId, optionId, resolution, _time.GetLocalNow()));
    }

    private void Raise<T>(EventHandler<T>? handler, T args)
    {
        try { handler?.Invoke(this, args); }
        catch (Exception ex) { _logger.LogError(ex, "交互请求事件的订阅方出错"); }
    }
}

/// <summary>执行器手里的一个交互请求。Dispose 时还没结束就作废（Cancelled）。</summary>
internal sealed class InteractionHandle : IDisposable
{
    private readonly InteractionManager _owner;
    private readonly TaskCompletionSource<string?> _tcs = new(TaskCreationOptions.RunContinuationsAsynchronously);
    private readonly object _lock = new();
    private InteractionRequestDto _current;
    private int _completed;

    public InteractionHandle(InteractionManager owner, InteractionRequestDto dto)
    {
        _owner = owner;
        _current = dto;
    }

    public InteractionRequestDto Current
    {
        get { lock (_lock) return _current; }
    }

    public string Id => Current.InteractionId;

    /// <summary>有人回复时完成（选项 ID）；被作废 / 到点 / 条件满足时是 null。</summary>
    public Task<string?> Response => _tcs.Task;

    public bool IsCompleted => Volatile.Read(ref _completed) == 1;

    public void Update(Func<InteractionRequestDto, InteractionRequestDto> change)
    {
        if (IsCompleted) return;
        lock (_lock) _current = change(_current);
        _owner.OnUpdated(this);
    }

    public bool Complete(InteractionResolution resolution, string? optionId)
    {
        if (Interlocked.Exchange(ref _completed, 1) == 1) return false;
        _owner.OnCompleted(this, resolution, optionId);
        _tcs.TrySetResult(resolution == InteractionResolution.Responded ? optionId : null);
        return true;
    }

    public void Dispose() => Complete(InteractionResolution.Cancelled, null);
}
