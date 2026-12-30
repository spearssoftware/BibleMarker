//! Bridge to each store's own in-app review prompt: StoreKit on iOS and the
//! Play In-App Review library on Android. Mobile only; the app does not depend
//! on this crate elsewhere.
#![cfg(any(target_os = "ios", target_os = "android"))]

use serde::Deserialize;
use tauri::{
    plugin::{mobile::PluginInvokeError, Builder, PluginHandle, TauriPlugin},
    Manager, Runtime,
};

#[cfg(target_os = "ios")]
tauri::ios_plugin_binding!(init_plugin_app_review);

pub struct AppReview<R: Runtime>(PluginHandle<R>);

#[derive(Deserialize)]
struct ReviewResponse {
    requested: bool,
}

impl<R: Runtime> AppReview<R> {
    /// Asks the store to show its prompt. `true` means the store took the
    /// request; neither store says whether a prompt was actually shown.
    pub async fn request(&self) -> Result<bool, PluginInvokeError> {
        self.0
            .run_mobile_plugin_async::<ReviewResponse>("requestReview", ())
            .await
            .map(|response| response.requested)
    }
}

pub fn init<R: Runtime>() -> TauriPlugin<R> {
    Builder::new("app-review")
        .setup(|app, api| {
            #[cfg(target_os = "ios")]
            let handle = api.register_ios_plugin(init_plugin_app_review)?;
            #[cfg(target_os = "android")]
            let handle =
                api.register_android_plugin("app.biblemarker.review", "AppReviewPlugin")?;
            app.manage(AppReview(handle));
            Ok(())
        })
        .build()
}
