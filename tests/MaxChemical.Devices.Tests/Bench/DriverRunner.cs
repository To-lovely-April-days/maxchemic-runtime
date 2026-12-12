using DevicePlugins.Devices;
using MaxChemical.Core;
using MaxChemical.Logging;

namespace MaxChemical.Devices.Tests.Bench;

/// <summary>
/// 跑一个驱动：先录「连接」，再对每条命令用一台新实例（先连接、不录），带默认输入参数执行并录下来。
/// 整个过程跑三遍，几遍结果不一样的段落（含时间、随机数等）标成不稳定，比对时跳过。
/// 设备都是非模拟模式，但所有字节都进假通道，不碰真实串口或网络。
/// </summary>
public static class DriverRunner
{
    private static readonly FakeTransportFactory TransportFactory = new();
    private static readonly FakeConnectionManager ConnectionManager = new();
    private static bool _initialized;

    /// <summary>
    /// 每条命令 / 连接最多等多久。可用环境变量 DRIVER_BENCH_CAP_MS 调整，但录基线和比对必须用同一个值。
    /// 默认 5000ms：驱动里常见的等待是 1500ms、2000ms，上限不能和它们撞在同一个时间点上，否则结果看时机。
    /// </summary>
    public static TimeSpan Cap { get; } = TimeSpan.FromMilliseconds(
        int.TryParse(Environment.GetEnvironmentVariable("DRIVER_BENCH_CAP_MS"), out var ms) && ms > 0 ? ms : 5000);

    /// <summary>每个驱动跑几遍，用来找出受时间影响的段落。</summary>
    private const int Runs = 3;

    /// <summary>不稳定段落在输出里的标记。基线里是这个标记的段落，比对时跳过。</summary>
    public const string UnstableMarker = "（几次运行结果不一样——多半含时间或随机数——这一段不参与比对）";

    public static void EnsureInitialized()
    {
        if (_initialized) return;
        // 被放弃的实例在后台释放、驱动里的后台循环也占线程；线程池先备足，免得线程不够让命令变慢、结果看时机
        ThreadPool.GetMinThreads(out var worker, out var io);
        ThreadPool.SetMinThreads(Math.Max(worker, 64), Math.Max(io, 64));
        // 驱动日志不输出（Serilog 的全局 logger 默认是静默的），也不让 LogManager 另建文件输出
        LogManager.UseExistingLogger();
        DeviceServices.TransportFactory = TransportFactory;
        DeviceConnectionManagerFactory.SetInstance(ConnectionManager);
        // 云服务器模式绝不能连到真服务器：指向一个本机不存在的端口
        DeviceConnectionConfig.RemoteServerSettings.ServerUrl = "http://127.0.0.1:9/";
        DeviceConnectionConfig.ModbusTcpSettings.IpAddress = "127.0.0.1";
        DeviceConnectionConfig.ModbusTcpSettings.Port = 9;
        DeviceConnectionConfig.PLCSettings.IpAddress = "127.0.0.1";
        _initialized = true;
    }

    public static async Task<string> RunAsync(Type driverType, CommunicationMode mode)
    {
        EnsureInitialized();
        DeviceConnectionConfig.CommunicationMode = mode;

        var runs = new List<List<(string Title, List<string> Lines)>>();
        for (int i = 0; i < Runs; i++) runs.Add(await RunOnceAsync(driverType, mode));
        return Merge(runs);
    }

    private static async Task<List<(string Title, List<string> Lines)>> RunOnceAsync(Type driverType, CommunicationMode mode)
    {
        var sections = new List<(string, List<string>)>();

        IDevice template;
        try
        {
            template = Create(driverType);
        }
        catch (Exception ex)
        {
            sections.Add(("创建实例", new List<string> { "失败：" + Describe(ex) }));
            return sections;
        }

        var header = new List<string>
        {
            $"名称：{template.Name}",
            $"分类：{template.Category}",
            $"设备参数：{Format.Parameters(template.Parameters)}",
            $"命令：{string.Join("、", template.Commands.Select(c => c.Name))}",
        };
        // 并进别的指令、指令库里不再列的（还能执行；下面照样每条都录）
        var hidden = template.Commands.Where(c => c.Hidden).Select(c => $"{c.Name}→{c.MergedInto}").ToList();
        if (hidden.Count > 0) header.Add($"指令库里不再列的：{string.Join("、", hidden)}");
        sections.Add(("设备", header));

        // 连接
        if (TryCreate(driverType, sections, "连接") is { } device0)
        {
            var device = device0;
            var rec = new TraceRecorder();
            Task<bool> connect;
            using (rec.Activate()) connect = SafeStart(() => device.ConnectAsync());
            var done = await WaitCapped(connect);
            rec.Note(done ? $"结果：{(connect.IsCompletedSuccessfully ? connect.Result.ToString() : "异常 " + Describe(connect.Exception!))}，驱动状态 {device.ConnectionStatus}"
                          : "（等待上限内没结束，不再等）");
            sections.Add(("连接", rec.Close().ToList()));
            Abandon(device);
        }

        foreach (var name in template.Commands.Select(c => c.Name).Distinct())
        {
            var lines = new List<string>();
            if (TryCreate(driverType, sections, $"命令 {name}") is not { } device) continue;
            await WaitCapped(SafeStart(() => device.ConnectAsync()));   // 不录

            var cmd = device.Commands.FirstOrDefault(c => c.Name == name);
            if (cmd == null)
            {
                sections.Add(($"命令 {name}", new List<string> { "新实例里没有这条命令" }));
                Abandon(device);
                continue;
            }

            var input = Format.Clone(cmd.InputParameters);
            lines.Add($"输入：{Format.Parameters(input)}");

            var rec = new TraceRecorder();
            Task<DeviceCommandResult> run;
            using (rec.Activate()) run = SafeStart(() => cmd.ExecuteAsync(input));
            var finished = await WaitCapped(run);
            if (!finished)
            {
                rec.Note("（等待上限内没结束，不再等）");
            }
            else if (!run.IsCompletedSuccessfully)
            {
                rec.Note("结果：异常 " + Describe(run.Exception!));
            }
            else
            {
                var r = run.Result;
                rec.Note(r.Success ? "结果：成功" : $"结果：失败 {r.ErrorMessage}");
                if (r.ValidationErrors?.Count > 0) rec.Note("校验错误：" + string.Join("；", r.ValidationErrors));
                rec.Note("输出：" + Format.Parameters(r.OutputParameters));
            }

            lines.AddRange(rec.Close());
            sections.Add(($"命令 {name}", lines));
            Abandon(device);
        }

        await RecordControl(driverType, template, sections);
        return sections;
    }

    /// <summary>
    /// 暂停 / 恢复 / 停止（2026-12-12 加的，重构「活动状态」之前的安全网）。
    /// Runtime 暂停、停止流程时是通过 IControllableDevice 叫这三个方法的，原来的基线只录每条命令，这三个方法做什么没有录。
    /// 做法：对每条命令用一台新实例，连接、执行这条命令（不录），如果执行完设备上有「正在运行的状态」，
    /// 就依次录 暂停全部 → 恢复全部 → 停止全部 各发了什么帧、返回什么、之后还剩哪些状态。执行完没有状态的命令不出段落。
    /// 走的是接口（和 Runtime 一样）：驱动自己写了这三个方法就是它自己的，没写就是基类的。
    /// </summary>
    private static async Task RecordControl(Type driverType, IDevice template, List<(string, List<string>)> sections)
    {
        if (template is not IControllableDevice) return;
        foreach (var name in template.Commands.Select(c => c.Name).Distinct())
        {
            if (TimeDependent(name)) continue;
            IDevice device;
            try { device = Create(driverType); } catch (Exception) { continue; }
            await WaitCapped(SafeStart(() => device.ConnectAsync()));
            var cmd = device.Commands.FirstOrDefault(c => c.Name == name);
            var ctl = (IControllableDevice)device;
            if (cmd == null) { Abandon(device); continue; }
            await WaitCapped(SafeStart(() => cmd.ExecuteAsync(Format.Clone(cmd.InputParameters))));

            List<DeviceActiveState> before;
            try { before = ctl.ActiveStates ?? new List<DeviceActiveState>(); } catch (Exception) { before = new List<DeviceActiveState>(); }
            if (before.Count == 0) { Abandon(device); continue; }

            var lines = new List<string> { "执行完在运行的：" + States(before) };
            foreach (var (what, call) in new (string, Func<Task<bool>>)[]
            {
                ("暂停全部", () => ctl.PauseAllActiveStatesAsync()),
                ("恢复全部", () => ctl.ResumeAllPausedStatesAsync()),
                ("停止全部", () => ctl.StopAllActiveStatesAsync()),
            })
            {
                var rec = new TraceRecorder();
                Task<bool> run;
                using (rec.Activate()) run = SafeStart(call);
                var finished = await WaitCapped(run);
                lines.Add($"[{what}]");
                lines.AddRange(rec.Close());
                lines.Add(!finished ? "（等待上限内没结束，不再等）"
                    : !run.IsCompletedSuccessfully ? "结果：异常 " + Describe(run.Exception!)
                    : "结果：" + (run.Result ? "true" : "false"));
                string after;
                try { after = States(ctl.ActiveStates ?? new List<DeviceActiveState>()); } catch (Exception ex) { after = "读不到：" + Describe(ex); }
                lines.Add("之后在运行的：" + after);
            }
            sections.Add(($"控制 {name}", lines));
            Abandon(device);
        }
    }

    private static string States(List<DeviceActiveState> states)
        => states.Count == 0 ? "（无）"
            : string.Join("；", states.Select(s => $"{s.StateName}（停 {s.DeactivateCommand ?? "-"} / 暂停 {s.PauseCommand ?? "-"} / 恢复 {s.ResumeCommand ?? "-"}{(s.IsPaused ? " / 已暂停" : "")}）"));

    private static IDevice Create(Type t)
    {
        var device = (IDevice)Activator.CreateInstance(t)!;
        device.DeviceId = "bench-" + t.Name;
        device.IsSimulationMode = false;
        if (device is Device d) d.AutoCollectAllowed = false;
        return device;
    }

    private static IDevice? TryCreate(Type t, List<(string, List<string>)> sections, string title)
    {
        try
        {
            return Create(t);
        }
        catch (Exception ex)
        {
            sections.Add((title, new List<string> { "创建实例失败：" + Describe(ex) }));
            return null;
        }
    }

    private static Task<T> SafeStart<T>(Func<Task<T>> start)
    {
        try { return start(); }
        catch (Exception ex) { return Task.FromException<T>(ex); }
    }

    private static async Task<bool> WaitCapped(Task task)
    {
        var first = await Task.WhenAny(task, Task.Delay(Cap));
        if (first != task)
        {
            _ = task.ContinueWith(t => _ = t.Exception, TaskContinuationOptions.OnlyOnFaulted);
            return false;
        }
        return true;
    }

    /// <summary>不再使用的实例：后台释放，不等（有的驱动释放时会同步等断开）。</summary>
    private static void Abandon(IDevice device)
        => _ = Task.Run(() => { try { (device as IDisposable)?.Dispose(); } catch { } });

    private static string Describe(Exception ex)
    {
        var e = ex is AggregateException { InnerExceptions.Count: 1 } agg ? agg.InnerException! : ex;
        return $"{e.GetType().Name}: {e.Message}";
    }

    private static bool TimeDependent(string title) => title.Contains("同步系统时间") || title.Contains("同步时钟") || title.Contains("校时");

    private static string Merge(List<List<(string Title, List<string> Lines)>> runs)
    {
        var sb = new System.Text.StringBuilder();
        var first = runs[0];
        for (int i = 0; i < first.Count; i++)
        {
            var (title, lines) = first[i];
            sb.Append("## ").AppendLine(title);
            // 帧里带当前时间的命令（同步时钟）：三遍挨得近时看不出不一样，隔一会儿再比就对不上，直接算不稳定
            bool stable = !TimeDependent(title) && runs.All(r => i < r.Count && r[i].Title == title && r[i].Lines.SequenceEqual(lines));
            if (stable)
            {
                foreach (var l in lines) sb.AppendLine(l);
            }
            else
            {
                sb.AppendLine(UnstableMarker);
            }
            sb.AppendLine();
        }
        return sb.ToString();
    }
}
