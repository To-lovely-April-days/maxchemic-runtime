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

    /// <summary>
    /// 打开的顺序：小窗口 → 界面那一块准备好 → 启动画面（标志动画，splash.html）→ 本机 Runtime 没在跑就带起来、等它好
    /// → 动画至少放完一遍 → 换成真正的界面（先到登录页，还是小窗口；登录进去以后网页告诉外壳放大）。
    /// </summary>
    private async Task StartAsync()
    {
        Actions.Visibility = Visibility.Collapsed;
        SplashBody.Visibility = Visibility.Hidden;
        Busy.Visibility = Visibility.Visible;
        ShowNativeTitle(false);
        SetCompact(true);
        try
        {
            await EnsureWebAsync();
            var shown = DateTime.UtcNow;
            await NavigateAsync(() => Web.CoreWebView2.NavigateToString(SplashHtml()));
            if (!await IsUpAsync())
            {
                if (_options.Remote) throw new ShellException($"连不上 {_options.Url}：那台电脑上的 Runtime 没在跑，或者网络不通。");
                await SplashStatusAsync("正在启动 Runtime…");
                StartRuntime();
                var deadline = DateTime.UtcNow.AddSeconds(60);
                while (!await IsUpAsync())
                {
                    if (DateTime.UtcNow > deadline) throw new ShellException("Runtime 60 秒没起来。看日志文件夹里最新的日志。");
                    await Task.Delay(500);
                }
            }
            await SplashStatusAsync("正在打开界面…");
            // 动画放完一遍再换（Runtime 本来就在跑时也不会一闪而过）
            var left = TimeSpan.FromMilliseconds(3700) - (DateTime.UtcNow - shown);
            if (left > TimeSpan.Zero) await Task.Delay(left);
            try { await Web.CoreWebView2.ExecuteScriptAsync("finish()"); await Task.Delay(280); } catch (Exception) { /* 动画淡不出去不要紧 */ }
            if (!await NavigateAsync(() => Web.CoreWebView2.Navigate(_options.Url))) throw new ShellException("界面没打开。Runtime 可能刚停了。");
        }
        catch (ShellException ex) { Fail(ex.Message); }
        catch (WebView2RuntimeNotFoundException)
        {
            Fail("这台电脑没装 WebView2 运行时（Windows 11 和新一点的 Windows 10 自带；没有的到微软官网搜「WebView2 Runtime」装常青版）。也可以先用浏览器打开。");
        }
        catch (Exception ex) { Fail("打不开界面：" + ex.Message); }
    }

    private static string? _splash;

    private static string SplashHtml()
    {
        if (_splash != null) return _splash;
        using var stream = typeof(MainWindow).Assembly.GetManifestResourceStream("splash.html") ?? throw new ShellException("启动画面的文件没打进程序里");
        using var reader = new StreamReader(stream, System.Text.Encoding.UTF8);
        return _splash = reader.ReadToEnd();
    }

    private async Task SplashStatusAsync(string text)
    {
        try { await Web.CoreWebView2.ExecuteScriptAsync($"setStatus({System.Text.Json.JsonSerializer.Serialize(text)})"); }
        catch (Exception) { /* 只是一行字，换不了不影响启动 */ }
    }

    private TaskCompletionSource<bool>? _navigating;

    /// <summary>打开一个页面并等它加载完（成功 true）。</summary>
    private async Task<bool> NavigateAsync(Action go)
    {
        var done = _navigating = new TaskCompletionSource<bool>();
        go();
        var ok = await done.Task;
        if (ok) { Splash.Visibility = Visibility.Collapsed; Web.Visibility = Visibility.Visible; Web.Focus(); }
        return ok;
    }

    private void Fail(string why)
    {
        SetCompact(true);
        ShowNativeTitle(true);
        Web.Visibility = Visibility.Hidden;
        SplashBody.Visibility = Visibility.Visible;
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

    private async Task EnsureWebAsync()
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
            s.IsPinchZoomEnabled = false;              // 触摸屏两指捏也不缩放
            s.AreBrowserAcceleratorKeysEnabled = false; // F5 刷新、Ctrl+F 查找、Ctrl+P、F12 这些浏览器的快捷键不要；复制粘贴、全选这些打字用的还在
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
                    case "max": if (!_compact) WindowState = WindowState == WindowState.Maximized ? WindowState.Normal : WindowState.Maximized; break;
                    case "close": Close(); break;
                    case "drag": BeginDrag(); break;
                    case "mode:login": _ = SwitchAsync(true); break;    // 登录页：小窗口
                    case "mode:app": _ = SwitchAsync(false); break;     // 登录进去了：放大
                }
            };
            Web.CoreWebView2.NavigationCompleted += (_, e) =>
            {
                var waiting = _navigating;
                _navigating = null;
                if (waiting != null) waiting.TrySetResult(e.IsSuccess);
                else if (!e.IsSuccess) Fail($"界面没打开（{e.WebErrorStatus}）。Runtime 可能刚停了。");   // 用着用着（比如点了重新加载）打不开了
            };
            Web.CoreWebView2.ProcessFailed += (_, _) => Fail("界面这一块出错退出了（Runtime 和流程不受影响）。点「再试一次」重新打开。");
            _webReady = true;
        }
    }

    // ---------------- 小窗口 / 大窗口 ----------------

    /// <summary>
    /// 换窗口大小不让人看见过程：先把窗口藏起来（DWM 的 cloak：窗口还在、照常画，只是不显示，也没有系统的放大动画），
    /// 换好大小、等界面按新大小排好，再亮出来，然后告诉网页「好了」，网页自己淡入。
    /// 直接换的话看到的是小窗口猛地撑成全屏、里面的内容跟着跳。
    /// </summary>
    private async Task SwitchAsync(bool compact)
    {
        try
        {
            if (_compact != compact || (!compact && !_everFull))
            {
                Cloak(true);
                SetCompact(compact);
                await Task.Delay(240);
                Cloak(false);
                Activate();
            }
        }
        finally
        {
            Cloak(false);
            if (_webReady) Web.CoreWebView2.PostWebMessageAsString("shown");
        }
    }

    private void Cloak(bool on)
    {
        try
        {
            var hwnd = new System.Windows.Interop.WindowInteropHelper(this).Handle;
            var value = on ? 1 : 0;
            if (hwnd != IntPtr.Zero) DwmSetWindowAttribute(hwnd, 13 /* DWMWA_CLOAK */, ref value, sizeof(int));
        }
        catch (Exception ex) when (ex is DllNotFoundException or EntryPointNotFoundException) { /* 没有 DWM 就直接换 */ }
    }

    [System.Runtime.InteropServices.DllImport("dwmapi.dll")] private static extern int DwmSetWindowAttribute(IntPtr hwnd, int attribute, ref int value, int size);

    private bool _compact = true;
    private bool _everFull;

    /// <summary>
    /// 小窗口：启动画面和登录页，960 × 600（和登录卡片一样大），放在屏幕中间，不能拉大小。
    /// 大窗口：登录进去以后，最大化，能拉。
    /// </summary>
    private void SetCompact(bool compact)
    {
        if (_compact == compact && (compact || _everFull)) return;
        _compact = compact;
        _paddedForMax = null;   // 四周的边要重新算
        if (compact)
        {
            MinWidth = 0; MinHeight = 0;
            ResizeMode = ResizeMode.NoResize;
            WindowState = WindowState.Normal;
            Width = 960; Height = 600;
            var area = SystemParameters.WorkArea;
            Left = area.Left + (area.Width - Width) / 2;
            Top = area.Top + (area.Height - Height) / 2;
        }
        else
        {
            _everFull = true;
            ResizeMode = ResizeMode.CanResize;
            MinWidth = 1100; MinHeight = 680;
            Width = Math.Min(1440, SystemParameters.WorkArea.Width); Height = Math.Min(900, SystemParameters.WorkArea.Height);   // 还原（不最大化）时的大小
            WindowState = WindowState.Maximized;
        }
        ApplyState();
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
        var handle = new System.Windows.Interop.WindowInteropHelper(this).Handle;
        var source = System.Windows.Interop.HwndSource.FromHwnd(handle);
        // 窗口的四个角是圆的（2026-12-12 用户在客户电脑上看到窗口是直角）：
        // Windows 11 直接告诉系统「这个窗口要圆角」，系统自己画（带阴影、边是光滑的）；
        // Windows 10 没有这个开关，没最大化时把窗口裁成圆角矩形（边没有 Windows 11 那么光滑），最大化时不裁。
        var round = 2;   // DWMWCP_ROUND
        _systemRounds = DwmSetWindowAttribute(handle, 33 /* DWMWA_WINDOW_CORNER_PREFERENCE */, ref round, sizeof(int)) == 0;
        source?.AddHook((IntPtr hwnd, int msg, IntPtr wParam, IntPtr lParam, ref bool handled) =>
        {
            const int WM_SIZE = 0x0005, SIZE_RESTORED = 0, SIZE_MAXIMIZED = 2;
            if (msg == WM_SIZE)
            {
                var kind = wParam.ToInt32();
                if (kind == SIZE_MAXIMIZED) { ApplyPadding(true); ClipCorners(hwnd, false); }
                else if (kind == SIZE_RESTORED) { ApplyPadding(false); ClipCorners(hwnd, true); }
            }
            return IntPtr.Zero;
        });
        ClipCorners(handle, WindowState == WindowState.Normal);
    }

    private bool _systemRounds;

    /// <summary>Windows 10：把窗口裁成圆角矩形（on = false 时取消）。Windows 11 由系统画圆角，这里什么都不做。</summary>
    private void ClipCorners(IntPtr hwnd, bool on)
    {
        // 三条边交还给系统以后，窗口的矩形里包着系统那圈看不见的边，按它裁圆角会裁在看不见的地方：Windows 10 上先不裁（直角）
        if (_systemRounds || hwnd == IntPtr.Zero || true) return;
#pragma warning disable CS0162
        try
        {
            if (!on) { SetWindowRgn(hwnd, IntPtr.Zero, true); return; }
            if (!GetWindowRect(hwnd, out var r)) return;
            var scale = System.Windows.Media.VisualTreeHelper.GetDpi(this).DpiScaleX;
            var d = (int)Math.Round(20 * scale);   // 圆角直径：100 % 缩放时半径 10
            var rgn = CreateRoundRectRgn(0, 0, r.Right - r.Left + 1, r.Bottom - r.Top + 1, d, d);
            // 交给窗口以后这块区域归系统管，不用自己删
            if (SetWindowRgn(hwnd, rgn, true) == 0) DeleteObject(rgn);
        }
        catch (Exception ex) when (ex is System.ComponentModel.Win32Exception or EntryPointNotFoundException or DllNotFoundException) { }
#pragma warning restore CS0162
    }

    [System.Runtime.InteropServices.StructLayout(System.Runtime.InteropServices.LayoutKind.Sequential)]
    private struct NativeRect { public int Left, Top, Right, Bottom; }
    [System.Runtime.InteropServices.DllImport("user32.dll")] private static extern bool GetWindowRect(IntPtr hWnd, out NativeRect rect);
    [System.Runtime.InteropServices.DllImport("user32.dll")] private static extern int SetWindowRgn(IntPtr hWnd, IntPtr hRgn, bool redraw);
    [System.Runtime.InteropServices.DllImport("gdi32.dll")] private static extern IntPtr CreateRoundRectRgn(int x1, int y1, int x2, int y2, int w, int h);
    [System.Runtime.InteropServices.DllImport("gdi32.dll")] private static extern bool DeleteObject(IntPtr obj);

    private bool? _paddedForMax;

    private void ApplyPadding(bool max)
    {
        var titleShown = TitleBar.Visibility == Visibility.Visible;
        if (_paddedForMax == max && _paddedTitle == titleShown) return;
        _paddedForMax = max;
        _paddedTitle = titleShown;
        // 左、右、下三条边是系统管的（WindowChrome.NonClientFrameEdges）：拉大小、最大化时该收多少都是系统算，这三边不用留空，界面一直铺到边。
        // 只有上面那条边是我们自己的：最大化时窗口上面会比屏幕多出一截边框，用内边距收回来，不然顶栏被切掉一点；
        // 没最大化、界面出来以后，上面留 4 像素给系统拉大小（WebView2 是一块单独的窗口，贴到边上的话上边就拉不动了）。
        var b = SystemParameters.WindowResizeBorderThickness;
        const double pad = 4;   // 系统在拉大小的边外面另加的一圈（100 % 缩放时 4）
        var grip = titleShown || _compact ? 0 : 4;
        Root.Padding = max ? new Thickness(0, b.Top + pad, 0, 0) : new Thickness(0, grip, 0, 0);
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
