fn main() {
    // No webview commands: the app calls the plugin through its own `request_app_review`.
    tauri_plugin::Builder::new(&[])
        .android_path("android")
        .ios_path("ios")
        .build();
}
