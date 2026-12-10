using System.Diagnostics;
using System.Net;
using System.Net.Http.Json;
using System.Text.Json;
using System.Text.Json.Serialization;
using MaxChemical.Contracts;
using Microsoft.Extensions.Hosting;
using Microsoft.Extensions.Logging;
using Microsoft.Extensions.Options;

namespace MaxChemical.Runtime.Core.Doe;

/// <summary>出下一组建议的东西：Ax（services/doe 的 Python 服务）或 Runtime 自己的高斯过程。</summary>
public interface IDoeEngine
{
    /// <summary>「Ax 1.3.1 · BoTorch 0.18.1」「Runtime 自己的高斯过程」</summary>
    string Name { get; }

    /// <summary>下一组；null = 挑不出了（能试的都试过 / 限制太紧）。服务连不上抛 <see cref="DoeEngineException"/>。</summary>
    Task<(DoeSuggestionDto Suggestion, double? Gain)?> SuggestAsync(DoeDto d, int seed, CancellationToken ct);

    /// <summary>现在能不能用（设置页、DOE 页显示）。</summary>
    Task<DoeEngineStatusDto> StatusAsync(CancellationToken ct);
}

public sealed class DoeEngineException : Exception
{
    public DoeEngineException(string message, Exception? inner = null) : base(message, inner) { }
}

/// <summary>Runtime 自己算的（高斯过程 + 期望提升，<see cref="DoeModel"/>）。测试和不装 Python 的工作站用。</summary>
public sealed class BuiltinDoeEngine : IDoeEngine
{
    public string Name => "Runtime 自己的高斯过程";

    public Task<(DoeSuggestionDto Suggestion, double? Gain)?> SuggestAsync(DoeDto d, int seed, CancellationToken ct) =>
        Task.FromResult(DoeModel.Suggest(d, seed));

    public Task<DoeEngineStatusDto> StatusAsync(CancellationToken ct) => Task.FromResult(new DoeEngineStatusDto("builtin", Name, null, true, null));
}

/// <summary>
/// Ax（BoTorch / GPyTorch）：调 services/doe 的 POST /suggest。每次把这个 DOE 整个发过去（服务不存东西），
/// 做完的带结果，在跑 / 等结果 / 排着的当「还没结果」，没做成、跳过、不算进模型的当没做成（Ax 不再挑一模一样的）。
/// </summary>
public sealed class AxDoeEngine : IDoeEngine
{
    private readonly HttpClient _http;
    private readonly string _url;
    private string? _version;
    // 一次只让 Ax 算一个（几个一起拟合会抢 CPU，谁都慢）
    private readonly SemaphoreSlim _one = new(1, 1);

    public AxDoeEngine(HttpClient http, string url)
    {
        _http = http;
        _url = url.TrimEnd('/');
    }

    public string Name => _version ?? "Ax（BoTorch）";

    private static readonly JsonSerializerOptions Json = new(JsonSerializerDefaults.Web) { DefaultIgnoreCondition = JsonIgnoreCondition.WhenWritingNull };

    private sealed record AxVariable(string Key, string Kind, double? Min, double? Max, IReadOnlyList<double> Choices, int Decimals, double Current);
    private sealed record AxConstraint(string IfKey, double Above, string ThenKey, double AtMost);
    private sealed record AxMetric(string Name, double? AtLeast);
    private sealed record AxTrial(IReadOnlyDictionary<string, double> Params, string Status, double? Result, IReadOnlyDictionary<string, double?> Metrics);
    private sealed record AxRequest(IReadOnlyList<AxVariable> Variables, IReadOnlyList<AxConstraint> Constraints, string Direction, IReadOnlyList<AxMetric> Metrics,
        IReadOnlyList<AxTrial> Trials, int InitialCount, int Count, int Seed);
    private sealed record AxSuggestion(Dictionary<string, double> Params, string Source, double? Mean, double? Std, double? Gain);
    private sealed record AxResponse(List<AxSuggestion> Suggestions, string Engine);

    /// <summary>发给 Ax 的内容（测试里看映射对不对）。</summary>
    internal static object Request(DoeDto d, int seed, int count = 1) => new AxRequest(
        d.Variables.Select(v => new AxVariable(v.Key, v.Kind == "choice" ? "choice" : "range", v.Min, v.Max, v.Choices, v.Decimals, v.Current)).ToList(),
        d.Constraints.Select(c => new AxConstraint(c.IfKey, c.Above, c.ThenKey, c.AtMost)).ToList(),
        d.Objective.Direction == "min" ? "min" : "max",
        d.Metrics.Select(m => new AxMetric(m.Name, m.AtLeast)).ToList(),
        d.Trials.Select(t => new AxTrial(t.Params,
            t.Status == "Done" && t.Counted && t.Result is { } r && double.IsFinite(r) ? "done"
            : t.Status is "Planned" or "Starting" or "Running" or "AwaitResult" ? "pending" : "failed",
            t.Status == "Done" && t.Counted ? t.Result : null, t.Metrics)).ToList(),
        Math.Max(1, d.InitialCount), Math.Clamp(count, 1, 8), seed);

    public async Task<(DoeSuggestionDto Suggestion, double? Gain)?> SuggestAsync(DoeDto d, int seed, CancellationToken ct)
    {
        if (d.Variables.Count == 0) return null;
        await _one.WaitAsync(ct).ConfigureAwait(false);
        try { return await SuggestCoreAsync(d, seed, ct).ConfigureAwait(false); }
        catch (Exception ex) when (ex is JsonException or NotSupportedException or InvalidOperationException)
        {
            // 回来的看不懂（端口上是别的程序？）
            throw new DoeEngineException($"Ax 服务回的看不懂（{_url} 上是不是别的程序）：{ex.Message}", ex);
        }
        finally { _one.Release(); }
    }

    private async Task<(DoeSuggestionDto Suggestion, double? Gain)?> SuggestCoreAsync(DoeDto d, int seed, CancellationToken ct)
    {
        HttpResponseMessage resp;
        try
        {
            using var cts = CancellationTokenSource.CreateLinkedTokenSource(ct);
            cts.CancelAfter(TimeSpan.FromSeconds(120));
            resp = await _http.PostAsJsonAsync(_url + "/suggest", Request(d, seed), Json, cts.Token).ConfigureAwait(false);
        }
        catch (OperationCanceledException) when (!ct.IsCancellationRequested)
        {
            throw new DoeEngineException("Ax 服务 2 分钟没回");
        }
        catch (HttpRequestException ex)
        {
            throw new DoeEngineException($"Ax 服务连不上（{_url}）：{ex.Message}", ex);
        }
        using (resp)
        {
            if (resp.StatusCode == HttpStatusCode.Conflict) return null;   // 挑不出新的一组了
            if (!resp.IsSuccessStatusCode)
            {
                var text = await resp.Content.ReadAsStringAsync(ct).ConfigureAwait(false);
                // FastAPI 的错误是 {"detail": "..."}：取出那句话
                try { if (JsonDocument.Parse(text).RootElement.TryGetProperty("detail", out var det) && det.ValueKind == JsonValueKind.String) text = det.GetString()!; }
                catch (JsonException) { }
                throw new DoeEngineException($"Ax 服务出错（{(int)resp.StatusCode}）：{(text.Length > 300 ? text[..300] : text)}");
            }
            var body = await resp.Content.ReadFromJsonAsync<AxResponse>(Json, ct).ConfigureAwait(false);
            if (body?.Suggestions is not { Count: > 0 } list) return null;
            _version = body.Engine;
            var s = list[0];
            var no = d.Trials.Count == 0 ? 1 : d.Trials.Max(t => t.No) + 1;
            var source = s.Source == "init" ? "init" : "model";
            return (new DoeSuggestionDto(no, source, s.Params, s.Mean, s.Std, source == "init" ? "结果还不够，先铺开（Ax）" : "Ax 给的"), s.Gain);
        }
    }

    public async Task<DoeEngineStatusDto> StatusAsync(CancellationToken ct)
    {
        try
        {
            using var cts = CancellationTokenSource.CreateLinkedTokenSource(ct);
            cts.CancelAfter(TimeSpan.FromSeconds(5));
            var h = await _http.GetFromJsonAsync<JsonElement>(_url + "/health", cts.Token).ConfigureAwait(false);
            if (h.TryGetProperty("engine", out var e) && e.GetString() is { } name) _version = name;
            return new DoeEngineStatusDto("ax", Name, _url, true, null);
        }
        catch (Exception ex) when (ex is HttpRequestException or OperationCanceledException or JsonException or NotSupportedException)
        {
            return new DoeEngineStatusDto("ax", Name, _url, false, ex is OperationCanceledException ? "5 s 没回" : ex.Message);
        }
    }
}

/// <summary>
/// 配了 Doe:AxPython（Python 的路径）和 Doe:AxDir（services/doe 所在的目录）就由 Runtime 把 Ax 服务带起来，
/// 退出了隔 10 s 再起；Runtime 停的时候一起停。没配就当它另外有人开着（照 Doe:AxUrl 去连）。
/// </summary>
public sealed class AxServiceHost : BackgroundService
{
    private readonly IOptionsMonitor<DoeOptions> _options;
    private readonly ILogger<AxServiceHost> _logger;

    public AxServiceHost(IOptionsMonitor<DoeOptions> options, ILogger<AxServiceHost> logger)
    {
        _options = options;
        _logger = logger;
    }

    protected override async Task ExecuteAsync(CancellationToken stoppingToken)
    {
        var o = _options.CurrentValue;
        if (!string.Equals(o.Engine, "ax", StringComparison.OrdinalIgnoreCase)) return;
        // 没配：在 Runtime 上面几层找 services/doe/.venv（开发时的目录）
        var dir = o.AxDir;
        var python = o.AxPython;
        if (string.IsNullOrWhiteSpace(dir) || string.IsNullOrWhiteSpace(python))
        {
            for (var d = new DirectoryInfo(AppContext.BaseDirectory); d != null; d = d.Parent)
            {
                var cand = Path.Combine(d.FullName, "services", "doe");
                var py = OperatingSystem.IsWindows() ? Path.Combine(cand, ".venv", "Scripts", "python.exe") : Path.Combine(cand, ".venv", "bin", "python");
                // 配置里写 null 读出来是空字符串：当没配
                if (File.Exists(py))
                {
                    if (string.IsNullOrWhiteSpace(dir)) dir = cand;
                    if (string.IsNullOrWhiteSpace(python)) python = py;
                    break;
                }
            }
        }
        if (string.IsNullOrWhiteSpace(python) || string.IsNullOrWhiteSpace(dir))
        {
            _logger.LogWarning("DOE 用 Ax，但没配 Doe:AxPython / Doe:AxDir、也没找到 services/doe/.venv：Runtime 不带起 Ax 服务，只照 {Url} 去连", o.AxUrl);
            return;
        }
        var port = Uri.TryCreate(o.AxUrl, UriKind.Absolute, out var u) && !u.IsDefaultPort ? u.Port : 5090;
        using var probe = new HttpClient { Timeout = TimeSpan.FromSeconds(3) };
        while (!stoppingToken.IsCancellationRequested)
        {
            // 已经有人开着（上一个 Runtime 留下的、自己开的）：不另起，过一会儿再看
            try
            {
                using var r = await probe.GetAsync($"http://127.0.0.1:{port}/health", stoppingToken).ConfigureAwait(false);
                if (r.IsSuccessStatusCode)
                {
                    await Task.Delay(TimeSpan.FromSeconds(30), stoppingToken).ConfigureAwait(false);
                    continue;
                }
            }
            catch (OperationCanceledException) when (stoppingToken.IsCancellationRequested) { break; }
            catch (Exception ex) when (ex is HttpRequestException or OperationCanceledException) { }
            Process? p = null;
            try
            {
                var psi = new ProcessStartInfo(python, $"-m uvicorn app.main:app --host 127.0.0.1 --port {port}")
                {
                    WorkingDirectory = dir, UseShellExecute = false, RedirectStandardOutput = true, RedirectStandardError = true, CreateNoWindow = true,
                };
                p = Process.Start(psi) ?? throw new InvalidOperationException("起不来");
                p.OutputDataReceived += (_, e) => { if (e.Data != null) _logger.LogDebug("Ax 服务：{Line}", e.Data); };
                p.ErrorDataReceived += (_, e) => { if (e.Data != null) _logger.LogDebug("Ax 服务：{Line}", e.Data); };
                p.BeginOutputReadLine();
                p.BeginErrorReadLine();
                _logger.LogInformation("Ax 服务起来了（{Python}，端口 {Port}）", python, port);
                await p.WaitForExitAsync(stoppingToken).ConfigureAwait(false);
                _logger.LogWarning("Ax 服务退出了（{Code}），10 s 后再起", p.ExitCode);
            }
            catch (OperationCanceledException) when (stoppingToken.IsCancellationRequested)
            {
                break;
            }
            catch (Exception ex) when (ex is System.ComponentModel.Win32Exception or InvalidOperationException or IOException)
            {
                _logger.LogWarning("Ax 服务起不来：{Error}（看 Doe:AxPython、Doe:AxDir），1 min 后再试", ex.Message);
                try { await Task.Delay(TimeSpan.FromMinutes(1), stoppingToken).ConfigureAwait(false); } catch (OperationCanceledException) { break; }
                continue;
            }
            finally
            {
                if (p is { HasExited: false }) try { p.Kill(entireProcessTree: true); } catch (InvalidOperationException) { }
                p?.Dispose();
            }
            try { await Task.Delay(TimeSpan.FromSeconds(10), stoppingToken).ConfigureAwait(false); } catch (OperationCanceledException) { break; }
        }
    }
}
