fn main() {
    // 外壳自己的那一个指令（shell_msg）登记成一项权限（allow-shell-msg），capabilities/main.json 里只放开这一项：
    // Runtime 的界面是从 http://localhost:5080 来的「外面的页面」，不登记的话它叫不动外壳。
    tauri_build::try_build(
        tauri_build::Attributes::new().app_manifest(tauri_build::AppManifest::new().commands(&["shell_msg"])),
    )
    .expect("外壳的配置没生成出来");
}
