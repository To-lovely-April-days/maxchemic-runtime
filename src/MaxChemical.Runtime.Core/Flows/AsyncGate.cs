namespace MaxChemical.Runtime.Core.Flows;

/// <summary>可以 await 的手动复位开关（打开时 WaitAsync 立即返回）。取代旧引擎在线程池线程上阻塞等待的 ManualResetEventSlim。</summary>
internal sealed class AsyncGate
{
    private readonly object _lock = new();
    private TaskCompletionSource _tcs;

    public AsyncGate(bool open)
    {
        _tcs = new TaskCompletionSource(TaskCreationOptions.RunContinuationsAsynchronously);
        if (open) _tcs.SetResult();
    }

    public bool IsOpen
    {
        get { lock (_lock) return _tcs.Task.IsCompleted; }
    }

    public void Open()
    {
        lock (_lock) _tcs.TrySetResult();
    }

    public void Close()
    {
        lock (_lock)
        {
            if (_tcs.Task.IsCompleted) _tcs = new TaskCompletionSource(TaskCreationOptions.RunContinuationsAsynchronously);
        }
    }

    public Task WaitAsync(CancellationToken ct)
    {
        Task t;
        lock (_lock) t = _tcs.Task;
        return t.IsCompleted ? Task.CompletedTask : t.WaitAsync(ct);
    }
}

/// <summary>「有分支在等人 / 等计时」的计数：大于 0 时其它前台分支在节点之间停住（旧引擎的 _userInteractionPauseEvent）。</summary>
internal sealed class WaitBlockCounter
{
    private readonly object _lock = new();
    private readonly AsyncGate _gate = new(open: true);
    private int _count;
    private bool _released;

    public IDisposable Enter()
    {
        lock (_lock)
        {
            if (++_count == 1 && !_released) _gate.Close();
        }
        return new Releaser(this);
    }

    public Task WaitAsync(CancellationToken ct) => _gate.WaitAsync(ct);

    /// <summary>停止时全部放开，之后不再关上。</summary>
    public void ReleaseAll()
    {
        lock (_lock)
        {
            _released = true;
            _gate.Open();
        }
    }

    private void Exit()
    {
        lock (_lock)
        {
            if (--_count == 0) _gate.Open();
        }
    }

    private sealed class Releaser : IDisposable
    {
        private WaitBlockCounter? _owner;
        public Releaser(WaitBlockCounter owner) => _owner = owner;
        public void Dispose() => Interlocked.Exchange(ref _owner, null)?.Exit();
    }
}
