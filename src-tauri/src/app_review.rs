/// Asks the App Store or Google Play to show its in-app review prompt.
/// Returns whether the store took the request; always `false` on desktop,
/// which has no store.
#[cfg(mobile)]
#[tauri::command]
pub async fn request_app_review(app: tauri::AppHandle) -> Result<bool, String> {
    use tauri::Manager;

    app.state::<biblemarker_app_review::AppReview<tauri::Wry>>()
        .request()
        .await
        .map_err(|e| e.to_string())
}

#[cfg(desktop)]
#[tauri::command]
pub fn request_app_review() -> bool {
    false
}
