// 桌面外壳（Tauri 2）：Windows、macOS、Linux 同一份代码。
//
// 它做的事（和原来 WPF 的那个外壳一样，那个只能在 Windows 上跑）：
//   小窗口（960 × 600）放启动画面 → 本机的 Runtime 没在跑就带起来、等它好 → 换成 Runtime 的界面（先到登录页，还是小窗口）
//   → 登录进去以后界面告诉外壳「放大」。关掉外壳不会停 Runtime，流程照常跑。
//
// 命令行：--url http://主机:5080（看别的电脑上的 Runtime，这时不在本机启动 Runtime）；--runtime 程序文件夹（Runtime 在哪）。
//
// 界面和外壳之间只有一句话的往来（shell_msg）：min / max / close / drag / mode:login / mode:app / retry / logs / browser /
// screen（另开一个窗口放大屏）/ fullscreen（大屏窗口全屏 ↔ 退出全屏）。
// 外壳回给界面的是 maximized / normal / shown。界面那一头在 web/src/app/shell.tsx。
//
// 窗口有两个：main（启动画面 → 登录 → 界面）和 screen（大屏，点顶栏的投屏按钮才开）。网页里的 window.open 在外壳里
// 没有人接（Mac 上点了什么都不出来），所以投屏按钮在外壳里不走 window.open，改成说一句 screen，由外壳自己开窗口。
#![cfg_attr(not(debug_assertions), windows_subsystem = "windows")]

use std::path::{Path, PathBuf};
use std::process::{Command, Stdio};
use std::sync::atomic::{AtomicBool, Ordering};
use std::sync::Mutex;
use std::time::{Duration, Instant};

use tauri::webview::PageLoadEvent;
use tauri::{AppHandle, LogicalSize, Manager, State, WebviewUrl, WebviewWindow, WebviewWindowBuilder, WindowEvent, Wry};

const LOCAL_URL: &str = "http://localhost:5080";
/// Runtime 编译出来放在这个名字的文件夹里（名字是早先留下的，里面有账号、项目、运行记录，所以没改）
const RUNTIME_OUT: &str = "net8.0-windows";

struct Options {
    url: String,
    runtime: Option<PathBuf>,
    remote: bool,
}

impl Options {
    fn parse() -> Options {
        let args: Vec<String> = std::env::args().collect();
        let (mut url, mut runtime) = (None, None);
        for pair in args.windows(2) {
            if pair[0].eq_ignore_ascii_case("--url") {
                url = Some(pair[1].clone());
            }
            if pair[0].eq_ignore_ascii_case("--runtime") {
                runtime = Some(PathBuf::from(&pair[1]));
            }
        }
        let remote = url.as_deref().is_some_and(|u| !u.trim().is_empty());
        let url = if remote { url.unwrap() } else { LOCAL_URL.to_string() };
        Options { url: url.trim_end_matches('/').to_string(), runtime, remote }
    }
}

struct Shell {
    options: Options,
    runtime_folder: Mutex<Option<PathBuf>>,
    compact: AtomicBool,
    ever_full: AtomicBool,
    starting: AtomicBool,
}

fn main() {
    let options = Options::parse();
    let mut builder = tauri::Builder::default();
    // 只开一个窗口：再点一次图标，把已经开着的那个拿到前面来。看别的电脑的（--url）可以和看本机的同时开，所以那种不管。
    if !options.remote {
        builder = builder.plugin(tauri_plugin_single_instance::init(|app, _args, _cwd| {
            if let Some(w) = app.get_webview_window("main") {
                let _ = w.unminimize();
                let _ = w.show();
                let _ = w.set_focus();
            }
        }));
    }
    builder
        .manage(Shell {
            options,
            runtime_folder: Mutex::new(None),
            compact: AtomicBool::new(true),
            ever_full: AtomicBool::new(false),
            starting: AtomicBool::new(false),
        })
        .invoke_handler(tauri::generate_handler![shell_msg])
        .setup(|app| {
            let window = build_window(app.handle())?;
            let w = window.clone();
            window.on_window_event(move |event| {
                if matches!(event, WindowEvent::Resized(_)) {
                    tell_state(&w);
                }
            });
            let handle = app.handle().clone();
            std::thread::spawn(move || start(&handle));
            Ok(())
        })
        .run(tauri::generate_context!())
        .expect("外壳没起来");
}

/// 两个窗口共用的那一部分：页面一打开就有的那段脚本、标题栏的样子、不要 Tauri 自己的拖放。
fn base_window<'a>(app: &'a AppHandle, label: &str, url: WebviewUrl) -> WebviewWindowBuilder<'a, Wry, AppHandle> {
    let platform = if cfg!(target_os = "macos") { "macos" } else if cfg!(windows) { "windows" } else { "linux" };
    // macOS：系统的红黄绿三个圆点留着（浮在界面左上角），界面不再画自己的最小化 / 最大化 / 关闭。
    let native_controls = cfg!(target_os = "macos");
    // 每个页面（启动画面、Runtime 的界面）一打开就有的：界面靠它知道自己在外壳里、怎么和外壳说话。
    // screen: true 是告诉界面「这个外壳会开大屏窗口」（老的外壳没有这一项，界面就照浏览器的办法开）。
    let script = format!(
        r#"(function () {{
  var listeners = [];
  window.__mcShell = {{ nativeDrag: false, maximized: false, platform: "{platform}", nativeControls: {native_controls}, screen: true }};
  window.__mcBridge = {{
    postMessage: function (m) {{ try {{ window.__TAURI_INTERNALS__.invoke("shell_msg", {{ what: String(m) }}); }} catch (e) {{}} }},
    addEventListener: function (t, f) {{ if (t === "message") listeners.push(f); }},
    removeEventListener: function (t, f) {{ listeners = listeners.filter(function (x) {{ return x !== f; }}); }},
    _emit: function (d) {{
      if (d === "maximized") window.__mcShell.maximized = true;
      if (d === "normal") window.__mcShell.maximized = false;
      listeners.slice().forEach(function (f) {{ try {{ f({{ data: d }}); }} catch (e) {{}} }});
    }}
  }};
}})();"#
    );

    let mut b = WebviewWindowBuilder::new(app, label, url)
        // 不要 Tauri 自己那套「把文件拖进窗口」：它开着的话页面里的拖放（设备库拖到画布、排队拖着换顺序）收不到
        .disable_drag_drop_handler()
        .initialization_script(&script)
        .on_page_load(|window, payload| {
            #[cfg(debug_assertions)]
            eprintln!("[shell] 页面 {:?} {}", payload.event(), payload.url());
            if matches!(payload.event(), PageLoadEvent::Finished) {
                tell_state(&window);
            }
        });
    #[cfg(target_os = "macos")]
    {
        b = b
            .title_bar_style(tauri::TitleBarStyle::Overlay)
            .hidden_title(true)
            .traffic_light_position(tauri::LogicalPosition::new(13.0, 18.0));
    }
    #[cfg(not(target_os = "macos"))]
    {
        // 没有系统标题栏：界面最上面那一条就是标题栏。shadow 让 Windows 11 给窗口画圆角和阴影。
        b = b.decorations(false).shadow(true);
    }
    #[cfg(windows)]
    {
        // 报警的提示音不用先点一下页面就能响（前半段是 Tauri 自己默认带的，要留着）
        b = b.additional_browser_args(
            "--disable-features=msWebOOUI,msPdfOOUI,msSmartScreenProtection --autoplay-policy=no-user-gesture-required",
        );
    }
    b
}

fn build_window(app: &AppHandle) -> tauri::Result<WebviewWindow> {
    let shell = app.state::<Shell>();
    let window = base_window(app, "main", WebviewUrl::App("index.html".into()))
        .title("智能流程控制系统")
        .inner_size(960.0, 600.0)
        .resizable(false)
        .center()
        .build()?;

    // 看别的电脑上的 Runtime：把那个地址也放进「能和外壳说话」的名单
    if shell.options.remote {
        let capability = serde_json::json!({
            "identifier": "remote-runtime",
            "windows": ["main", "screen"],
            "remote": { "urls": [format!("{}/*", shell.options.url), shell.options.url.clone()] },
            "permissions": ["allow-shell-msg"]
        });
        let _ = app.add_capability(capability.to_string());
    }
    Ok(window)
}

/// 大屏窗口：另开一个，放 Runtime 的大屏页（#/screen）。已经开着就拿到前面来，不开第二个。
/// 它是一个普通大小、能拉能拖的窗口：拖到墙上的屏幕以后全屏（Mac 点绿色圆点，别的系统按 F11）。
/// 登录是另外一次（凭证跟着窗口走），和在浏览器里开新窗口一样。
fn open_screen(app: &AppHandle) {
    if let Some(w) = app.get_webview_window("screen") {
        let _ = w.unminimize();
        let _ = w.show();
        let _ = w.set_focus();
        return;
    }
    let shell = app.state::<Shell>();
    let Ok(url) = tauri::Url::parse(&format!("{}/#/screen", shell.options.url)) else {
        return;
    };
    let built = base_window(app, "screen", WebviewUrl::External(url))
        .title("大屏")
        .inner_size(1280.0, 800.0)
        .min_inner_size(960.0, 600.0)
        .resizable(true)
        .center()
        .build();
    match built {
        Ok(window) => {
            let w = window.clone();
            window.on_window_event(move |event| {
                if matches!(event, WindowEvent::Resized(_)) {
                    tell_state(&w);
                }
            });
        }
        Err(_why) => {
            #[cfg(debug_assertions)]
            eprintln!("[shell] 大屏窗口没开出来：{_why}");
        }
    }
}

// ---------------- 界面发来的话 ----------------

#[tauri::command]
fn shell_msg(window: WebviewWindow, shell: State<'_, Shell>, what: String) {
    // 开发时（没加 --release 编译的）把界面发来的话和窗口大小打在终端里，方便看对不对
    #[cfg(debug_assertions)]
    eprintln!("[shell] {what}  窗口 {:?} 最大化 {:?}", window.inner_size().ok(), window.is_maximized().ok());
    // 大屏窗口：没有「登录时小窗口、进来以后放大」那一套（那是主窗口的），最大化也不用看主窗口现在是大是小。
    let main = window.label() == "main";
    match what.as_str() {
        "min" => {
            let _ = window.minimize();
        }
        "max" => {
            if !main || !shell.compact.load(Ordering::SeqCst) {
                if window.is_maximized().unwrap_or(false) {
                    let _ = window.unmaximize();
                } else {
                    let _ = window.maximize();
                }
            }
        }
        "close" => {
            let _ = window.close();
        }
        "drag" => {
            let _ = window.start_dragging();
        }
        "mode:login" if main => switch(window, true),
        "mode:app" if main => switch(window, false),
        // 界面在等这一句才把内容亮出来
        "mode:login" | "mode:app" => emit(&window, "shown"),
        "screen" => {
            // 另起一个线程开：在处理这句话的线程里直接开窗口，Windows 上会卡死
            let app = window.app_handle().clone();
            std::thread::spawn(move || open_screen(&app));
        }
        "fullscreen" if !main => {
            let on = window.is_fullscreen().unwrap_or(false);
            let _ = window.set_fullscreen(!on);
        }
        "retry" => {
            let _ = window.eval("location.reload()");
            let app = window.app_handle().clone();
            std::thread::spawn(move || {
                std::thread::sleep(Duration::from_millis(150));
                start(&app)
            });
        }
        "logs" => {
            let known = shell.runtime_folder.lock().unwrap().clone();
            if let Some(folder) = known.or_else(|| find_runtime(&shell.options).ok()) {
                let logs = folder.join("Logs");
                open(if logs.is_dir() { logs.as_os_str() } else { folder.as_os_str() });
            }
        }
        "browser" => open(shell.options.url.as_ref()),
        _ => {}
    }
}

fn emit(window: &WebviewWindow, what: &str) {
    let _ = window.eval(&format!("window.__mcBridge && window.__mcBridge._emit({})", serde_json::json!(what)));
}

fn tell_state(window: &WebviewWindow) {
    emit(window, if window.is_maximized().unwrap_or(false) { "maximized" } else { "normal" });
}

/// 换窗口大小：界面那边先把内容藏起来（html.mc-switching），这边换好、等界面按新大小排好，再回一句 "shown"，界面淡入。
fn switch(window: WebviewWindow, compact: bool) {
    std::thread::spawn(move || {
        let shell = window.state::<Shell>();
        let changed = shell.compact.load(Ordering::SeqCst) != compact || (!compact && !shell.ever_full.load(Ordering::SeqCst));
        if changed {
            set_compact(&window, compact);
            std::thread::sleep(Duration::from_millis(260));
            let _ = window.set_focus();
        }
        emit(&window, "shown");
    });
}

/// 小窗口：启动画面和登录页，960 × 600（和登录卡片一样大），屏幕中间，不能拉大小。
/// 大窗口：登录进去以后，最大化，能拉。
fn set_compact(window: &WebviewWindow, compact: bool) {
    let shell = window.state::<Shell>();
    shell.compact.store(compact, Ordering::SeqCst);
    if compact {
        if window.is_maximized().unwrap_or(false) {
            let _ = window.unmaximize();
            std::thread::sleep(Duration::from_millis(120));
        }
        let _ = window.set_min_size(None::<LogicalSize<f64>>);
        let _ = window.set_size(LogicalSize::new(960.0, 600.0));
        let _ = window.set_resizable(false);
        let _ = window.center();
    } else {
        shell.ever_full.store(true, Ordering::SeqCst);
        let _ = window.set_resizable(true);
        let _ = window.set_min_size(Some(LogicalSize::new(1100.0, 680.0)));
        // 还原（不最大化）时的大小：不超过屏幕
        let (mut w, mut h) = (1440.0_f64, 900.0_f64);
        if let Ok(Some(monitor)) = window.current_monitor() {
            let scale = monitor.scale_factor();
            w = w.min(monitor.size().width as f64 / scale - 40.0);
            h = h.min(monitor.size().height as f64 / scale - 120.0);
        }
        let _ = window.set_size(LogicalSize::new(w.max(1100.0), h.max(680.0)));
        let _ = window.center();
        let _ = window.maximize();
    }
}

// ---------------- 启动 ----------------

fn start(app: &AppHandle) {
    let shell = app.state::<Shell>();
    if shell.starting.swap(true, Ordering::SeqCst) {
        return;
    }
    let Some(window) = app.get_webview_window("main") else {
        shell.starting.store(false, Ordering::SeqCst);
        return;
    };
    if let Err(why) = start_inner(&window, &shell) {
        let _ = window.eval(&format!(
            "typeof fail === 'function' && fail({}, {})",
            serde_json::json!(why),
            shell.options.remote
        ));
    }
    shell.starting.store(false, Ordering::SeqCst);
}

fn start_inner(window: &WebviewWindow, shell: &Shell) -> Result<(), String> {
    let shown = Instant::now();
    let url = &shell.options.url;
    if !is_up(url) {
        if shell.options.remote {
            return Err(format!("连不上 {url}：那台电脑上的 Runtime 没在跑，或者网络不通。"));
        }
        std::thread::sleep(Duration::from_millis(400)); // 启动画面还没画出来时换字它收不到
        status(window, "正在启动 Runtime…");
        let folder = find_runtime(&shell.options)?;
        start_runtime(&folder)?;
        *shell.runtime_folder.lock().unwrap() = Some(folder);
        let deadline = Instant::now() + Duration::from_secs(60);
        while !is_up(url) {
            if Instant::now() > deadline {
                return Err("Runtime 60 秒没起来。看日志文件夹里最新的日志。".into());
            }
            std::thread::sleep(Duration::from_millis(500));
        }
    }
    status(window, "正在打开界面…");
    // 动画放完一遍再换（Runtime 本来就在跑时也不会一闪而过）
    if let Some(left) = Duration::from_millis(3700).checked_sub(shown.elapsed()) {
        std::thread::sleep(left);
    }
    let _ = window.eval("typeof finish === 'function' && finish()");
    std::thread::sleep(Duration::from_millis(280));
    let target = tauri::Url::parse(url).map_err(|e| format!("地址 {url} 不对：{e}"))?;
    window.navigate(target).map_err(|e| format!("界面没打开：{e}"))
}

fn status(window: &WebviewWindow, text: &str) {
    let _ = window.eval(&format!("typeof setStatus === 'function' && setStatus({})", serde_json::json!(text)));
}

fn is_up(url: &str) -> bool {
    ureq::AgentBuilder::new()
        .timeout(Duration::from_secs(2))
        .build()
        .get(&format!("{url}/api/v1/status"))
        .call()
        .is_ok()
}

/// Runtime 在哪：命令行给的、和外壳同一个文件夹、或者仓库里编译出来的位置（和外壳同一种配置的优先，再 Release、Debug）。
fn find_runtime(options: &Options) -> Result<PathBuf, String> {
    let mut candidates: Vec<PathBuf> = Vec::new();
    if let Some(given) = &options.runtime {
        candidates.push(given.clone());
    }
    if let Ok(exe) = std::env::current_exe() {
        if let Some(here) = exe.parent() {
            candidates.push(here.to_path_buf());
            let mine = if cfg!(debug_assertions) { "Debug" } else { "Release" };
            // 外壳在 <仓库>/shell/target/<配置>/（macOS 打成 .app 以后更深），往上找到有 src/MaxChemical.Runtime 的那一层
            for up in here.ancestors() {
                let bin = up.join("src").join("MaxChemical.Runtime").join("bin");
                if bin.is_dir() {
                    for cfg in [mine, "Release", "Debug"] {
                        candidates.push(bin.join(cfg).join(RUNTIME_OUT));
                    }
                    break;
                }
            }
        }
    }
    candidates
        .into_iter()
        .find(|c| c.join("MaxChemical.Runtime.dll").is_file())
        .ok_or_else(|| "没找到 Runtime 的程序（MaxChemical.Runtime.dll）。先编译 Runtime；或者启动时加 --runtime <程序文件夹>。".to_string())
}

/// 把 Runtime 带起来。工作目录放在程序文件夹：界面（wwwroot）、账号和记录（State）、项目（Projects）都在这里。
#[cfg(windows)]
fn start_runtime(folder: &Path) -> Result<(), String> {
    use std::os::windows::process::CommandExt;
    // 开成一个最小化的窗口（不是藏起来）：要停 Runtime 时在那个窗口按 Ctrl+C，它会先让设备进安全状态再退出。
    let exe = folder.join("MaxChemical.Runtime.exe");
    let mut cmd = Command::new("cmd");
    cmd.args(["/c", "start", "MaxChemic Runtime", "/min"]);
    if exe.is_file() {
        cmd.arg(exe);
    } else {
        cmd.args(["dotnet", "MaxChemical.Runtime.dll"]);
    }
    cmd.current_dir(folder)
        .creation_flags(0x0800_0000) // CREATE_NO_WINDOW：只是不让 cmd 自己闪一个黑窗口，Runtime 的窗口照常有
        .spawn()
        .map(|_| ())
        .map_err(|e| format!("Runtime 启动不了：{e}"))
}

#[cfg(not(windows))]
fn start_runtime(folder: &Path) -> Result<(), String> {
    use std::os::unix::process::CommandExt;
    // macOS / Linux：在后台跑，不跟着外壳一起退出（自己一个进程组）。它说的话记在程序文件夹的 Logs/runtime-console.log。
    // 要停它：pkill -f MaxChemical.Runtime.dll（普通的结束信号，它收到以后先让设备进安全状态再退出）。
    let dotnet = find_dotnet().ok_or("这台电脑没装 .NET 8 运行时（dotnet）。装好以后再试一次。")?;
    let logs = folder.join("Logs");
    let _ = std::fs::create_dir_all(&logs);
    let out = std::fs::OpenOptions::new().create(true).append(true).open(logs.join("runtime-console.log"));
    let (stdout, stderr) = match out.and_then(|f| f.try_clone().map(|g| (f, g))) {
        Ok((f, g)) => (Stdio::from(f), Stdio::from(g)),
        Err(_) => (Stdio::null(), Stdio::null()),
    };
    Command::new(dotnet)
        .arg("MaxChemical.Runtime.dll")
        .current_dir(folder)
        .stdin(Stdio::null())
        .stdout(stdout)
        .stderr(stderr)
        .process_group(0)
        .spawn()
        .map(|_| ())
        .map_err(|e| format!("Runtime 启动不了：{e}"))
}

/// 从图标点开的程序拿不到终端里的 PATH，所以常见的几个位置自己找一遍。
#[cfg(not(windows))]
fn find_dotnet() -> Option<PathBuf> {
    let mut places: Vec<PathBuf> = Vec::new();
    if let Some(root) = std::env::var_os("DOTNET_ROOT") {
        places.push(PathBuf::from(root).join("dotnet"));
    }
    if let Some(home) = std::env::var_os("HOME") {
        places.push(PathBuf::from(home).join(".dotnet").join("dotnet"));
    }
    for p in ["/usr/local/share/dotnet/dotnet", "/opt/homebrew/bin/dotnet", "/usr/local/bin/dotnet", "/usr/share/dotnet/dotnet", "/usr/lib/dotnet/dotnet", "/usr/bin/dotnet"] {
        places.push(PathBuf::from(p));
    }
    if let Some(path) = std::env::var_os("PATH") {
        places.extend(std::env::split_paths(&path).map(|d| d.join("dotnet")));
    }
    places.into_iter().find(|p| p.is_file())
}

/// 用系统默认的程序打开一个文件夹或者网址。
fn open(what: &std::ffi::OsStr) {
    #[cfg(target_os = "macos")]
    let mut cmd = Command::new("open");
    #[cfg(windows)]
    let mut cmd = Command::new("explorer");
    #[cfg(all(not(target_os = "macos"), not(windows)))]
    let mut cmd = Command::new("xdg-open");
    let _ = cmd.arg(what).stdin(Stdio::null()).stdout(Stdio::null()).stderr(Stdio::null()).spawn();
}
