using System.Runtime.InteropServices;
using System.Windows;

namespace MaxChemical.Shell;

/// <summary>
/// 只开一个窗口：再点一次图标，把已经开着的那个窗口拿到前面来，不再开第二个。
/// 命令行：--url http://主机:5080（看别的电脑上的 Runtime，这时不会在本机启动 Runtime）；--runtime 程序文件夹（Runtime 在哪）。
/// </summary>
public partial class App : Application
{
    private static Mutex? _single;

    protected override void OnStartup(StartupEventArgs e)
    {
        var options = ShellOptions.Parse(e.Args);
        // 看别的电脑的可以和看本机的同时开，所以按地址分开
        _single = new Mutex(true, "MaxChemic.Shell." + System.Text.RegularExpressions.Regex.Replace(options.Url.ToLowerInvariant(), "[^a-z0-9]", "_"), out var first);
        if (!first)
        {
            BringOtherToFront();
            Shutdown();
            return;
        }
        base.OnStartup(e);
        new MainWindow(options).Show();
    }

    private static void BringOtherToFront()
    {
        var me = Environment.ProcessId;
        foreach (var p in System.Diagnostics.Process.GetProcessesByName(System.Diagnostics.Process.GetCurrentProcess().ProcessName))
        {
            if (p.Id == me || p.MainWindowHandle == IntPtr.Zero) continue;
            ShowWindow(p.MainWindowHandle, 9);   // SW_RESTORE：最小化着的还原
            SetForegroundWindow(p.MainWindowHandle);
            break;
        }
    }

    [DllImport("user32.dll")] private static extern bool SetForegroundWindow(IntPtr hWnd);
    [DllImport("user32.dll")] private static extern bool ShowWindow(IntPtr hWnd, int cmd);
}

public sealed record ShellOptions(string Url, string? RuntimeFolder, bool Remote)
{
    public const string LocalUrl = "http://localhost:5080";

    public static ShellOptions Parse(string[] args)
    {
        string? url = null, runtime = null;
        for (var i = 0; i < args.Length - 1; i++)
        {
            if (args[i].Equals("--url", StringComparison.OrdinalIgnoreCase)) url = args[i + 1];
            if (args[i].Equals("--runtime", StringComparison.OrdinalIgnoreCase)) runtime = args[i + 1];
        }
        var remote = !string.IsNullOrWhiteSpace(url);
        return new ShellOptions((remote ? url! : LocalUrl).TrimEnd('/'), runtime, remote);
    }
}
