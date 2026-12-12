using System.Diagnostics;
using System.Text;
using System.Text.Json;
using System.Text.Json.Nodes;
using System.Threading.Channels;
using MaxChemical.Contracts;
using Microsoft.Extensions.Logging;

namespace MaxChemical.Runtime.Core.Loops;

/// <summary>算法这一个周期算不出来（MPC 小程序没按时回来、死了、说没解出来）。回路这一次输出保持不动，连着几次就自己停。</summary>
public sealed class AlgorithmFailedException : Exception
{
    public AlgorithmFailedException(string message) : base(message) { }
}

/// <summary>MPC 小程序（mpc/mpc_worker.py）。发一条请求、等一条回答；没按时回来、小程序死了、回答说出错都抛 AlgorithmFailedException。</summary>
public interface IMpcWorker
{
    /// <summary>小程序每重起一次加一：里面的回路都没了，要重新 setup。</summary>
    int Generation { get; }
    JsonObject Ask(JsonObject request, TimeSpan timeout);
}

/// <summary>
/// 起、停 MPC 小程序（Python + do-mpc，docs/architecture/回路MPC设计.md）。第一次有人要用时才起；Runtime 关掉时一起关。
/// 标准输入输出一行一条 JSON，不开网络端口。一次只问一条（几个回路排队，一条 5–10 毫秒）。
/// 没按时回来：这时候再读到的回答对不上是哪条请求的，所以直接把小程序杀掉，下次再起（Generation 加一，回路重新 setup）。
/// 找 Python 和脚本：环境变量 MC_MPC_PYTHON / MC_MPC_SCRIPT；没设就按顺序找软件目录下的 mpc/python、mpc/venv，再找 ~/.maxchemic/mpc-venv。
/// </summary>
public sealed class MpcWorkerHost : IMpcWorker, IDisposable
{
    private readonly ILogger<MpcWorkerHost> _logger;
    private readonly object _lock = new();
    private Process? _process;
    private Channel<string>? _lines;
    private int _generation;
    public static readonly TimeSpan StartTimeout = TimeSpan.FromSeconds(30);

    public MpcWorkerHost(ILogger<MpcWorkerHost> logger) => _logger = logger;

    public int Generation => _generation;

    /// <summary>小程序现在的进程号（没起是 null）。排查问题、测试用。</summary>
    public int? ProcessId { get { lock (_lock) return _process is { HasExited: false } p ? p.Id : null; } }

    public static string? FindScript()
    {
        if (Environment.GetEnvironmentVariable("MC_MPC_SCRIPT") is { Length: > 0 } s) return File.Exists(s) ? s : null;
        // 软件目录下的 mpc/；开发时从输出目录往上找仓库里的 mpc/
        for (var dir = new DirectoryInfo(AppContext.BaseDirectory); dir != null; dir = dir.Parent)
        {
            var p = Path.Combine(dir.FullName, "mpc", "mpc_worker.py");
            if (File.Exists(p)) return p;
        }
        return null;
    }

    public static string? FindPython()
    {
        if (Environment.GetEnvironmentVariable("MC_MPC_PYTHON") is { Length: > 0 } s) return File.Exists(s) ? s : null;
        var windows = OperatingSystem.IsWindows();
        var home = Environment.GetFolderPath(Environment.SpecialFolder.UserProfile);
        var candidates = new[]
        {
            Path.Combine(AppContext.BaseDirectory, "mpc", "python", windows ? "python.exe" : "bin/python3"),
            Path.Combine(AppContext.BaseDirectory, "mpc", "venv", windows ? "Scripts/python.exe" : "bin/python"),
            Path.Combine(home, ".maxchemic", "mpc-venv", windows ? "Scripts/python.exe" : "bin/python"),
        };
        return candidates.FirstOrDefault(File.Exists);
    }

    /// <summary>现在为什么用不了 MPC；能用返回 null。只看文件在不在，不起小程序。</summary>
    public static string? WhyUnavailable()
        => FindScript() == null ? "找不到 MPC 小程序（mpc/mpc_worker.py）"
            : FindPython() == null ? "这台机器没装 MPC 要的 Python 环境（软件目录下的 mpc/python，或者 ~/.maxchemic/mpc-venv）"
            : null;

    public JsonObject Ask(JsonObject request, TimeSpan timeout)
    {
        lock (_lock)
        {
            EnsureStarted();
            return Exchange(request, timeout);
        }
    }

    private void EnsureStarted()
    {
        if (_process is { HasExited: false }) return;
        Kill();
        if (WhyUnavailable() is { } why) throw new AlgorithmFailedException(why);
        var info = new ProcessStartInfo(FindPython()!)
        {
            RedirectStandardInput = true, RedirectStandardOutput = true, RedirectStandardError = true,
            UseShellExecute = false, CreateNoWindow = true,
            StandardOutputEncoding = Encoding.UTF8, StandardErrorEncoding = Encoding.UTF8,
        };
        info.ArgumentList.Add("-u");
        info.ArgumentList.Add(FindScript()!);
        info.Environment["PYTHONIOENCODING"] = "utf-8";
        try { _process = Process.Start(info) ?? throw new InvalidOperationException("进程没起来"); }
        catch (Exception ex) { throw new AlgorithmFailedException($"MPC 小程序起不来：{ex.Message}"); }

        var process = _process;
        var lines = _lines = Channel.CreateUnbounded<string>();
        _ = Task.Run(async () =>
        {
            try
            {
                while (await process.StandardOutput.ReadLineAsync().ConfigureAwait(false) is { } line) lines.Writer.TryWrite(line);
            }
            catch { /* 进程没了：下面把通道关掉，等着的人会知道 */ }
            lines.Writer.TryComplete();
        });
        // 小程序往标准错误写的（Python 报错、求解器的话）记到日志里，出问题时看
        _ = Task.Run(async () =>
        {
            try
            {
                while (await process.StandardError.ReadLineAsync().ConfigureAwait(false) is { } line)
                    if (!string.IsNullOrWhiteSpace(line)) _logger.LogDebug("MPC 小程序：{Line}", line);
            }
            catch { /* 进程没了 */ }
        });
        _generation++;
        var sw = Stopwatch.StartNew();
        var pong = Exchange(new JsonObject { ["op"] = "ping" }, StartTimeout);
        _logger.LogInformation("MPC 小程序起来了（第 {N} 次，{Ms} ms）：do-mpc {DoMpc}，CasADi {Casadi}", _generation, sw.ElapsedMilliseconds, pong["doMpc"], pong["casadi"]);
    }

    private JsonObject Exchange(JsonObject request, TimeSpan timeout)
    {
        var process = _process!;
        var lines = _lines!;
        try
        {
            process.StandardInput.WriteLine(request.ToJsonString());
            process.StandardInput.Flush();
        }
        catch (Exception ex)
        {
            Kill();
            throw new AlgorithmFailedException($"MPC 小程序没了（{ex.Message}）");
        }
        string line;
        using (var cts = new CancellationTokenSource(timeout))
        {
            try { line = lines.Reader.ReadAsync(cts.Token).AsTask().GetAwaiter().GetResult(); }
            catch (OperationCanceledException)
            {
                Kill();
                throw new AlgorithmFailedException($"MPC 小程序 {timeout.TotalSeconds:0.##} 秒没回来");
            }
            catch (ChannelClosedException)
            {
                Kill();
                throw new AlgorithmFailedException("MPC 小程序自己退出了");
            }
        }
        JsonObject? answer;
        try { answer = JsonNode.Parse(line) as JsonObject; }
        catch (JsonException) { answer = null; }
        if (answer == null)
        {
            Kill();
            throw new AlgorithmFailedException("MPC 小程序回的不是能看懂的话");
        }
        if (answer["ok"]?.GetValue<bool>() != true) throw new AlgorithmFailedException($"MPC 小程序说：{answer["error"]}");
        return answer;
    }

    private void Kill()
    {
        var p = _process;
        _process = null;
        _lines = null;
        if (p == null) return;
        try { if (!p.HasExited) p.Kill(entireProcessTree: true); } catch { /* 已经没了 */ }
        p.Dispose();
    }

    public void Dispose()
    {
        lock (_lock) Kill();
    }
}

/// <summary>
/// 回路的 MPC 算法：每个周期把「目标、测量、上一次实际写出去的输出」发给 MPC 小程序，拿回这一次的输出。
/// 模型和设置在回路定义里（Model、MpcHorizonSeconds、MpcWeight、MeasuredMin / Max）；输出范围、每次最多变多少用回路上已有的。
/// 小程序重起过（Generation 变了）就重新 setup，并且从现在的输出接着走。
/// </summary>
public sealed class MpcAlgorithm : IControlAlgorithm, IDisposable
{
    private readonly IMpcWorker _worker;
    private readonly ControlLoopDefinition _def;
    private readonly string _id;
    private readonly TimeSpan _stepTimeout;
    private int _generation = -1;
    private double _last;
    private bool _fresh = true;
    public static readonly TimeSpan SetupTimeout = TimeSpan.FromSeconds(20);

    public MpcAlgorithm(IMpcWorker worker, ControlLoopDefinition def, string id)
    {
        _worker = worker; _def = def; _id = id;
        // 规定时间：周期的一半，不少于 0.3 秒，不多于 2 秒
        _stepTimeout = TimeSpan.FromSeconds(Math.Clamp(def.PeriodSeconds / 2, 0.3, 2));
        if (def.Model == null) throw new InvalidOperationException($"回路「{def.Name}」选了 MPC 但没有模型，先用「帮我调参数」算一个");
        try { Setup(); }
        catch (AlgorithmFailedException ex) { throw new InvalidOperationException($"回路「{def.Name}」的 MPC 用不了：{ex.Message}"); }
    }

    private void Setup()
    {
        var m = _def.Model!;
        var request = new JsonObject
        {
            ["op"] = "setup", ["id"] = _id,
            ["model"] = new JsonObject
            {
                ["gain"] = m.Gain, ["timeConstantSeconds"] = m.TimeConstantSeconds, ["delaySeconds"] = m.DelaySeconds,
                ["baseOutput"] = m.BaseOutput, ["baseMeasured"] = m.BaseMeasured,
            },
            ["periodSeconds"] = _def.PeriodSeconds, ["weight"] = _def.MpcWeight,
            ["outputMin"] = Math.Min(_def.OutputMin, _def.OutputMax), ["outputMax"] = Math.Max(_def.OutputMin, _def.OutputMax),
        };
        if (_def.MpcHorizonSeconds is { } h) request["horizonSeconds"] = h;
        if (_def.MaxStep is { } s && s > 0) request["maxStep"] = s;
        if (_def.MeasuredMin is { } lo) request["measuredMin"] = lo;
        if (_def.MeasuredMax is { } hi) request["measuredMax"] = hi;
        _worker.Ask(request, SetupTimeout);
        _generation = _worker.Generation;
        _fresh = true;
    }

    public double Step(double target, double measured, double dtSeconds)
    {
        if (_generation != _worker.Generation) Setup();
        if (_fresh)
        {
            _worker.Ask(new JsonObject { ["op"] = "reset", ["id"] = _id, ["output"] = _last, ["measured"] = measured }, _stepTimeout);
            _fresh = false;
        }
        var answer = _worker.Ask(new JsonObject { ["op"] = "step", ["id"] = _id, ["target"] = target, ["measured"] = measured, ["lastOutput"] = _last }, _stepTimeout);
        if (answer["solved"]?.GetValue<bool>() == false) throw new AlgorithmFailedException("MPC 这一步没解出来");
        var output = answer["output"]?.GetValue<double>() ?? double.NaN;
        if (double.IsNaN(output) || double.IsInfinity(output)) throw new AlgorithmFailedException("MPC 回的输出不是一个数");
        return output;
    }

    public void Applied(double output) => _last = output;

    public void Reset(double startOutput)
    {
        _last = startOutput;
        _fresh = true;
    }

    public void Dispose()
    {
        try { if (_generation == _worker.Generation) _worker.Ask(new JsonObject { ["op"] = "drop", ["id"] = _id }, TimeSpan.FromSeconds(1)); }
        catch (AlgorithmFailedException) { /* 小程序已经没了：不用收拾 */ }
    }
}
