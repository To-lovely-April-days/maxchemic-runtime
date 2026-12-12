using MaxChemical.Contracts;
using MaxChemical.Runtime.Core.Devices;
using MaxChemical.Runtime.Core.Flows;
using MaxChemical.Runtime.Core.Tags;
using Microsoft.Extensions.Logging;

namespace MaxChemical.Runtime.Core.Loops;

/// <summary>
/// 回路「帮我调参数」里的「现在试一下」：把输出先写成 From 等一小会儿（开头的 15 %，至少 5 个点），再写成 To，
/// 每个周期记一次测量，到时间把输出写回 From，然后把这段数据拿去辨识（LoopTuning.Identify）。
/// 同一时间只做一个。往设备写走「手动发命令」那条路（ManualCommandService）：有流程在用这台设备、设备没连上时不让做，
/// 理由和设备面板「调试」里一样。中途取消、出错都会试着把输出写回 From；没写回去会明说，要人去看。
/// Runtime 在测试中途被关掉的话输出停在当时的值上（没有人替它写回去）。
/// 历史数据辨识（IdentifyHistory）不碰设备：把两条 Tag 的历史按同样的间隔对齐了再辨识。
/// </summary>
public sealed class LoopStepTestService
{
    private readonly TagStore _tags;
    private readonly ManualCommandService _manual;
    private readonly ILogger<LoopStepTestService> _logger;
    private readonly TimeProvider _time;
    private readonly object _lock = new();
    private Test? _current;

    public LoopStepTestService(TagStore tags, ManualCommandService manual, ILogger<LoopStepTestService> logger, TimeProvider? time = null)
    {
        _tags = tags; _manual = manual; _logger = logger; _time = time ?? TimeProvider.System;
    }

    private sealed class Test
    {
        public required LoopStepTestRequest Request;
        public string? Operator;
        public string State = "running";
        public DateTimeOffset StartedAt;
        public double Elapsed;
        public string? Message;
        public bool Restored;
        public LoopIdentifyResultDto? Result;
        public readonly List<double> U = new(), Y = new();
        public double Step;
        public readonly CancellationTokenSource Cts = new();
        public Task? Work;
    }

    public LoopStepTestStatusDto? Status()
    {
        lock (_lock)
        {
            if (_current is not { } t) return null;
            // 还在试的时候也把已经记下来的点给出去（界面边试边画）
            var result = t.Result ?? (t.U.Count > 0 ? new LoopIdentifyResultDto(t.Step, t.U.ToArray(), t.Y.ToArray(), null, null, null) : null);
            return new LoopStepTestStatusDto(t.State, t.Elapsed, t.Request.Seconds, t.Message, t.Restored, t.Request, result, t.Operator);
        }
    }

    public LoopStepTestStatusDto Start(LoopStepTestRequest r, string? @operator)
    {
        if (string.IsNullOrWhiteSpace(r.MeasureTag) || string.IsNullOrWhiteSpace(r.OutputDeviceId) || string.IsNullOrWhiteSpace(r.OutputCommand) || string.IsNullOrWhiteSpace(r.OutputParameter))
            throw FlowRuntimeException.BadRequest("回路还没选测什么、调什么");
        if (double.IsNaN(r.From) || double.IsNaN(r.To) || r.From == r.To) throw FlowRuntimeException.BadRequest("起点和终点要是两个不一样的数");
        if (!(r.Seconds >= 20 && r.Seconds <= 3600)) throw FlowRuntimeException.BadRequest("试多久要在 20 秒到 1 小时之间");
        if (Usable(_tags.Get(r.MeasureTag)) == null) throw FlowRuntimeException.Conflict($"现在读不到测量（{r.MeasureTag}）。项目要部署着、设备要连着");
        if (_manual.Blocked(r.OutputDeviceId) is { } why) throw FlowRuntimeException.Conflict(why);

        Test test;
        lock (_lock)
        {
            if (_current is { State: "running" }) throw FlowRuntimeException.Conflict("已经有一个测试在做，等它做完或者先取消");
            test = _current = new Test { Request = r, Operator = @operator, StartedAt = _time.GetLocalNow(), Step = Math.Clamp(r.PeriodSeconds > 0 ? r.PeriodSeconds : 1, 0.5, 10) };
        }
        _logger.LogInformation("回路阶跃测试开始：{Operator} 把 {Device} 的「{Command}」从 {From} 改到 {To}，看 {Tag}，共 {Seconds} 秒",
            @operator ?? "（没署名）", r.OutputDeviceId, r.OutputCommand, r.From, r.To, r.MeasureTag, r.Seconds);
        test.Work = Task.Run(() => RunAsync(test));
        return Status()!;
    }

    public LoopStepTestStatusDto? Cancel()
    {
        Test? t;
        lock (_lock) t = _current;
        if (t is { State: "running" }) t.Cts.Cancel();
        return Status();
    }

    /// <summary>测试用：等这一次做完。</summary>
    public Task WhenDoneAsync()
    {
        lock (_lock) return _current?.Work ?? Task.CompletedTask;
    }

    private static double? Usable(TagDto? tag)
        => tag != null && tag.Quality is TagQuality.Good or TagQuality.Simulated && Values.TryToDouble(tag.Value, out var v) && !double.IsNaN(v) && !double.IsInfinity(v) ? v : null;

    private async Task<string?> WriteAsync(Test t, double value)
    {
        try
        {
            var result = await _manual.ExecuteAsync(t.Request.OutputDeviceId, t.Request.OutputCommand,
                new ManualCommandRequest(new Dictionary<string, string> { [t.Request.OutputParameter] = value.ToString("R", System.Globalization.CultureInfo.InvariantCulture) }, t.Operator),
                CancellationToken.None).ConfigureAwait(false);
            return result.Success ? null : result.Error ?? "指令没成功";
        }
        catch (Exception ex)
        {
            return ex.Message;
        }
    }

    private async Task RunAsync(Test t)
    {
        var r = t.Request;
        var total = (int)Math.Ceiling(r.Seconds / t.Step);
        var lead = Math.Max(5, (int)Math.Round(total * 0.15));
        string state = "done"; string? message = null;
        var wrote = false;
        try
        {
            if (await WriteAsync(t, r.From).ConfigureAwait(false) is { } e0) { state = "failed"; message = $"起点 {r.From} 没写进设备：{e0}"; return; }
            wrote = true;
            var u = r.From;
            double? last = null;
            var missed = 0;
            for (var i = 0; i < total; i++)
            {
                if (i == lead)
                {
                    if (await WriteAsync(t, r.To).ConfigureAwait(false) is { } e1) { state = "failed"; message = $"终点 {r.To} 没写进设备：{e1}"; return; }
                    u = r.To;
                }
                await Task.Delay(TimeSpan.FromSeconds(t.Step), _time, t.Cts.Token).ConfigureAwait(false);
                var y = Usable(_tags.Get(r.MeasureTag));
                if (y == null && ++missed >= 5) { state = "failed"; message = $"测量连着 5 次读不到（{r.MeasureTag}）"; return; }
                if (y != null) { missed = 0; last = y; }
                if (last == null) continue;                     // 开头还没读到过：先不记
                lock (_lock) { t.U.Add(u); t.Y.Add(last.Value); t.Elapsed = (i + 1) * t.Step; }
            }
        }
        catch (OperationCanceledException)
        {
            state = "cancelled"; message = "取消了";
        }
        catch (Exception ex)
        {
            state = "failed"; message = ex.Message;
            _logger.LogError(ex, "回路阶跃测试出错");
        }
        finally
        {
            // 不管怎么结束的，只要往设备写过，就把输出写回起点
            var restored = !wrote;
            if (wrote)
            {
                var error = await WriteAsync(t, r.From).ConfigureAwait(false);
                restored = error == null;
                if (error != null) message = $"{(message == null ? "" : message + "；")}输出没能写回 {r.From}：{error}。去看一下这台设备";
            }
            LoopIdentifyResultDto? result = null;
            if (state == "done")
            {
                double[] us, ys;
                lock (_lock) { us = t.U.ToArray(); ys = t.Y.ToArray(); }
                result = LoopTuning.Identify(t.Step, us, ys);
            }
            lock (_lock) { t.State = state; t.Message = message; t.Restored = restored; t.Result = result ?? t.Result; }
            _logger.LogInformation("回路阶跃测试结束：{State}{Message}，输出{Restored}写回 {From}", state, message == null ? "" : "（" + message + "）", restored ? "已经" : "没有", r.From);
        }
    }

    /// <summary>拿历史里的一段辨识：两条 Tag 最近 Minutes 分钟的值，按同样的间隔对齐（每个时刻用它之前最后一个值）。</summary>
    public LoopIdentifyResultDto IdentifyHistory(LoopHistoryIdentifyRequest r)
    {
        var minutes = Math.Clamp(r.Minutes, 1, 24 * 60);
        var to = _time.GetLocalNow();
        var from = to - TimeSpan.FromMinutes(minutes);
        var y = _tags.History(r.MeasureTag, from, to, 20000);
        var u = _tags.History(r.OutputTag, from, to, 20000);
        LoopIdentifyResultDto No(string why) => new(1, Array.Empty<double>(), Array.Empty<double>(), null, null, why);
        if (y == null || y.Points.Count < 2) return No("这段时间没有记下测量的值。");
        if (u == null || u.Points.Count < 2) return No("这段时间回路没有调过，没有输出的记录。先让回路跑一会儿，或者用「现在试一下」。");

        // 两条都有值的那一段，切成最多 600 格（间隔不小于 1 秒）
        var start = new[] { y.Points[0].T, u.Points[0].T }.Max();
        var end = new[] { y.Points[^1].T, u.Points[^1].T }.Min();
        var span = (end - start).TotalSeconds;
        if (span < 20) return No("两条曲线重叠的时间不到 20 秒，看不出规律。");
        var step = Math.Max(1, Math.Ceiling(span / 600));
        var n = (int)(span / step) + 1;
        double[] Resample(IReadOnlyList<TagPointDto> points)
        {
            var result = new double[n];
            var k = 0;
            for (var i = 0; i < n; i++)
            {
                var at = start + TimeSpan.FromSeconds(i * step);
                while (k + 1 < points.Count && points[k + 1].T <= at) k++;
                result[i] = points[k].V;
            }
            return result;
        }
        return LoopTuning.Identify(step, Resample(u.Points), Resample(y.Points));
    }
}
