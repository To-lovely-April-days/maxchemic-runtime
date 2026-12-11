using System.Diagnostics;
using System.IO;
using System.Net.Http;
using System.Windows;
using Microsoft.Web.WebView2.Core;

namespace MaxChemical.Shell;

/// <summary>
/// 主窗口：自己的标题栏 + WebView2。打开时本机的 Runtime 没在跑就把它带起来（和 scripts\start.ps1 一样：最小化的一个窗口，
/// 关掉界面不会停 Runtime），等它好了再显示界面。Runtime 起不来、没装 WebView2 时说清楚为什么，给「再试一次」「打开日志」「用浏览器打开」。
/// </summary>
public partial class MainWindow : Window
{
    private readonly ShellOptions _options;
    private static readonly HttpClient Http = new() { Timeout = TimeSpan.FromSeconds(2) };
    private string? _runtimeFolder;
    private bool _webReady;

    public MainWindow(ShellOptions options)
    {
        _options = options;
        InitializeComponent();
        Where.Text = options.Remote ? "· " + new Uri(options.Url).Authority : "· 本机";
        LogsButton.Visibility = options.Remote ? Visibility.Collapsed : Visibility.Visible;
        StateChanged += (_, _) => ApplyState();
        Loaded += async (_, _) => { ApplyState(); await StartAsync(); };
    }

    // ---------------- 启动 ----------------

    private async Task StartAsync()
    {
        Actions.Visibility = Visibility.Collapsed;
        Busy.Visibility = Visibility.Visible;
        try
        {
            if (!await IsUpAsync())
            {
                if (_options.Remote) throw new ShellException($"连不上 {_options.Url}：那台电脑上的 Runtime 没在跑，或者网络不通。");
                Status.Text = "正在启动 Runtime…";
                StartRuntime();
                var deadline = DateTime.UtcNow.AddSeconds(60);
                while (!await IsUpAsync())
                {
                    if (DateTime.UtcNow > deadline) throw new ShellException("Runtime 60 秒没起来。看日志文件夹里最新的日志。");
                    await Task.Delay(500);
                }
            }
            Status.Text = "正在打开界面…";
            await ShowWebAsync();
        }
        catch (ShellException ex) { Fail(ex.Message); }
        catch (WebView2RuntimeNotFoundException)
        {
            Fail("这台电脑没装 WebView2 运行时（Windows 11 和新一点的 Windows 10 自带；没有的到微软官网搜「WebView2 Runtime」装常青版）。也可以先用浏览器打开。");
        }
        catch (Exception ex) { Fail("打不开界面：" + ex.Message); }
    }

    private void Fail(string why)
    {
        ShowNativeTitle(true);
        Web.Visibility = Visibility.Hidden;
        Busy.Visibility = Visibility.Collapsed;
        Actions.Visibility = Visibility.Visible;
        Status.Text = why;
        Splash.Visibility = Visibility.Visible;
    }

    private async Task<bool> IsUpAsync()
    {
        try
        {
            using var r = await Http.GetAsync(_options.Url + "/api/v1/status");
            return r.IsSuccessStatusCode;
        }
        catch (Exception ex) when (ex is HttpRequestException or TaskCanceledException) { return false; }
    }

    /// <summary>Runtime 在哪：命令行给的、和外壳同一个文件夹、或者仓库里编译出来的位置（Release 优先）。</summary>
    private string FindRuntime()
    {
        var here = AppContext.BaseDirectory;
        var candidates = new List<string?> { _options.RuntimeFolder, here };
        // 外壳在 src\MaxChemical.Shell\bin\<配置>\net8.0-windows，Runtime 在 src\MaxChemical.Runtime\bin\<配置>\net8.0-windows
        var src = Path.GetFullPath(Path.Combine(here, "..", "..", "..", ".."));
        var mine = new DirectoryInfo(here.TrimEnd(Path.DirectorySeparatorChar)).Parent?.Name;   // Release / Debug
        foreach (var cfg in new[] { mine, "Release", "Debug" })
            if (cfg != null) candidates.Add(Path.Combine(src, "MaxChemical.Runtime", "bin", cfg, "net8.0-windows"));
        foreach (var c in candidates)
            if (!string.IsNullOrWhiteSpace(c) && File.Exists(Path.Combine(c, "MaxChemical.Runtime.exe"))) return c;
        throw new ShellException("没找到 MaxChemical.Runtime.exe。先跑 scripts\\build.ps1；或者启动时加 --runtime <程序文件夹>。");
    }

    private void StartRuntime()
    {
        _runtimeFolder = FindRuntime();
        // 工作目录放在程序文件夹：界面（wwwroot）、账号和记录（State）、项目（Projects）都在这里。
        // 开成一个最小化的窗口（不是藏起来）：要停 Runtime 时在那个窗口按 Ctrl+C，它会先让设备进安全状态再退出。
        Process.Start(new ProcessStartInfo(Path.Combine(_runtimeFolder, "MaxChemical.Runtime.exe"))
        {
            WorkingDirectory = _runtimeFolder,
            UseShellExecute = true,
            WindowStyle = ProcessWindowStyle.Minimized,
        });
    }

    private async Task ShowWebAsync()
    {
        if (!_webReady)
        {
            // 自己的用户数据目录：登录、窗口里的设置和平常上网的浏览器分开。报警的提示音不用先点一下页面就能响。
            var data = Path.Combine(Environment.GetFolderPath(Environment.SpecialFolder.LocalApplicationData), "MaxChemic", "Shell");
            var env = await CoreWebView2Environment.CreateAsync(null, data, new CoreWebView2EnvironmentOptions("--autoplay-policy=no-user-gesture-required"));
            await Web.EnsureCoreWebView2Async(env);
            var s = Web.CoreWebView2.Settings;
            s.IsStatusBarEnabled = false;
            s.AreDevToolsEnabled = false;
            s.IsZoomControlEnabled = false;            // Ctrl + 滚轮不小心把整个界面放大缩小
            s.IsSwipeNavigationEnabled = false;
            s.AreDefaultContextMenusEnabled = false;   // 右键不出「返回 / 另存为 / 检查」这些浏览器的菜单
            s.IsPasswordAutosaveEnabled = false;
            s.IsGeneralAutofillEnabled = false;
            // 网页顶栏当标题栏：让网页里标了「能拖」的那一条（CSS app-region: drag）变成系统的拖动区（能拖、双击最大化、贴边分屏）。
            // 老一点的 WebView2 没有这个开关：告诉网页，它改成自己发「拖」「最大化」的消息过来。
            var nativeDrag = false;
            try { s.IsNonClientRegionSupportEnabled = true; nativeDrag = true; }
            catch (Exception ex) when (ex is NotImplementedException or InvalidCastException or System.Runtime.InteropServices.COMException) { }
            await Web.CoreWebView2.AddScriptToExecuteOnDocumentCreatedAsync(
                $"window.__mcShell = {{ nativeDrag: {(nativeDrag ? "true" : "false")}, maximized: {(WindowState == WindowState.Maximized ? "true" : "false")} }};");
            Web.CoreWebView2.WebMessageReceived += (_, e) =>
            {
                string what;
                try { what = e.TryGetWebMessageAsString(); } catch (ArgumentException) { return; }
                switch (what)
                {
                    case "min": WindowState = WindowState.Minimized; break;
                    case "max": WindowState = WindowState == WindowState.Maximized ? WindowState.Normal : WindowState.Maximized; break;
                    case "close": Close(); break;
                    case "drag": BeginDrag(); break;
                }
            };
            Web.CoreWebView2.NavigationCompleted += (_, e) =>
            {
                if (e.IsSuccess) { Splash.Visibility = Visibility.Collapsed; Web.Visibility = Visibility.Visible; ShowNativeTitle(false); Web.Focus(); }
                else Fail($"界面没打开（{e.WebErrorStatus}）。Runtime 可能刚停了。");
            };
            Web.CoreWebView2.ProcessFailed += (_, _) => Fail("界面这一块出错退出了（Runtime 和流程不受影响）。点「再试一次」重新打开。");
            _webReady = true;
        }
        Web.CoreWebView2.Navigate(_options.Url);
    }

    // ---------------- 标题栏 ----------------

    /// <summary>原生的那一条标题栏：只在还没有网页（启动中、出问题）时出现；界面出来以后收起来，网页顶栏当标题栏。</summary>
    private void ShowNativeTitle(bool show)
    {
        TitleBar.Visibility = show ? Visibility.Visible : Visibility.Collapsed;
        TitleRow.Height = new GridLength(show ? 36 : 0);
        Chrome.CaptionHeight = show ? 36 : 0;
        ApplyState();
    }

    /// <summary>网页那边按住顶栏空白拖（老的 WebView2 走这条路）：交给系统当成按住标题栏。</summary>
    private void BeginDrag()
    {
        var hwnd = new System.Windows.Interop.WindowInteropHelper(this).Handle;
        ReleaseCapture();
        SendMessage(hwnd, 0x00A1 /* WM_NCLBUTTONDOWN */, (IntPtr)2 /* HTCAPTION */, IntPtr.Zero);
    }

    [System.Runtime.InteropServices.DllImport("user32.dll")] private static extern bool ReleaseCapture();
    [System.Runtime.InteropServices.DllImport("user32.dll")] private static extern IntPtr SendMessage(IntPtr hWnd, int msg, IntPtr wParam, IntPtr lParam);

    /// <summary>
    /// 最大化 / 还原时窗口四周要留的边不一样。原来等窗口状态变完（StateChanged）才改，界面先按旧的边排一遍、再按新的排一遍，
    /// 看着就是跳一下。改成在系统告诉窗口「大小变了」（WM_SIZE）的那一刻、WPF 排版之前就改好，只排一遍。
    /// </summary>
    protected override void OnSourceInitialized(EventArgs e)
    {
        base.OnSourceInitialized(e);
        var source = System.Windows.Interop.HwndSource.FromHwnd(new System.Windows.Interop.WindowInteropHelper(this).Handle);
        source?.AddHook((IntPtr hwnd, int msg, IntPtr wParam, IntPtr lParam, ref bool handled) =>
        {
            const int WM_SIZE = 0x0005, SIZE_RESTORED = 0, SIZE_MAXIMIZED = 2;
            if (msg == WM_SIZE)
            {
                var kind = wParam.ToInt32();
                if (kind == SIZE_MAXIMIZED) ApplyPadding(true);
                else if (kind == SIZE_RESTORED) ApplyPadding(false);
            }
            return IntPtr.Zero;
        });
    }

    private bool? _paddedForMax;

    private void ApplyPadding(bool max)
    {
        var titleShown = TitleBar.Visibility == Visibility.Visible;
        if (_paddedForMax == max && _paddedTitle == titleShown) return;
        _paddedForMax = max;
        _paddedTitle = titleShown;
        // 最大化时窗口会比屏幕大出一圈边框：用内边距收回来，不然顶栏和右边的按钮被切掉一点。
        // 没最大化、界面出来以后：四周留 5 像素给系统拉大小（WebView2 是一块单独的窗口，贴到边上的话边就拉不动了）。
        var b = SystemParameters.WindowResizeBorderThickness;
        const double pad = 4;   // 系统在拉大小的边外面另加的一圈（100 % 缩放时 4）
        var grip = titleShown ? 0 : 5;
        Root.Padding = max ? new Thickness(b.Left + pad, b.Top + pad, b.Right + pad, b.Bottom + pad) : new Thickness(grip);
    }

    private bool _paddedTitle;

    private void ApplyState()
    {
        if (WindowState != WindowState.Minimized) ApplyPadding(WindowState == WindowState.Maximized);
        if (_webReady) Web.CoreWebView2.PostWebMessageAsString(WindowState == WindowState.Maximized ? "maximized" : "normal");
        MaxButton.Content = WindowState == WindowState.Maximized ? "" : "";
        MaxButton.ToolTip = WindowState == WindowState.Maximized ? "还原" : "最大化";
    }

    private void Minimize_Click(object sender, RoutedEventArgs e) => WindowState = WindowState.Minimized;
    private void Maximize_Click(object sender, RoutedEventArgs e) => WindowState = WindowState == WindowState.Maximized ? WindowState.Normal : WindowState.Maximized;
    private void Close_Click(object sender, RoutedEventArgs e) => Close();
    private void Reload_Click(object sender, RoutedEventArgs e) => Reload();

    private async void Retry_Click(object sender, RoutedEventArgs e)
    {
        Status.Text = "再试一次…";
        await StartAsync();
    }

    private void Logs_Click(object sender, RoutedEventArgs e)
    {
        try
        {
            var folder = Path.Combine(_runtimeFolder ?? FindRuntime(), "Logs");
            Process.Start(new ProcessStartInfo("explorer.exe", $"\"{(Directory.Exists(folder) ? folder : Path.GetDirectoryName(folder))}\"") { UseShellExecute = true });
        }
        catch (ShellException ex) { Status.Text = ex.Message; }
    }

    private void Browser_Click(object sender, RoutedEventArgs e) => Process.Start(new ProcessStartInfo(_options.Url) { UseShellExecute = true });

    private void Reload()
    {
        if (_webReady && Splash.Visibility != Visibility.Visible) Web.CoreWebView2.Reload();
        else _ = StartAsync();
    }
}

public sealed class ShellException(string message) : Exception(message);
