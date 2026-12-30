use tauri::App;

#[cfg(mobile)]
mod mobile;
#[cfg(mobile)]
pub use mobile::*;

// App Store / Google Play in-app review prompt
mod app_review;

// Database maintenance (corruption recovery)
mod db_maintenance;

// File download (bypasses webview CORS)
mod download;

// Flatpak sandbox detection (Linux only, but compiled everywhere — returns false off-Linux)
mod flatpak;

// Authenticated download for Lockman-licensed modules (NASB)
mod signed_download;

// Sync-server client: email-OTP auth + secure session-token storage
mod sync_client;

pub type SetupHook = Box<dyn FnOnce(&mut App) -> Result<(), Box<dyn std::error::Error>> + Send>;

#[derive(Default)]
pub struct AppBuilder {
    setup: Option<SetupHook>,
}

impl AppBuilder {
    pub fn new() -> Self {
        Self::default()
    }

    #[must_use]
    pub fn setup<F>(mut self, setup: F) -> Self
    where
        F: FnOnce(&mut App) -> Result<(), Box<dyn std::error::Error>> + Send + 'static,
    {
        self.setup.replace(Box::new(setup));
        self
    }

    pub fn run(self) {
        let setup = self.setup;
        let mut builder = tauri::Builder::default()
            .plugin(tauri_plugin_dialog::init())
            .plugin(tauri_plugin_fs::init())
            .plugin(tauri_plugin_sql::Builder::new().build())
            .plugin(tauri_plugin_opener::init());

        #[cfg(desktop)]
        {
            builder = builder.plugin(tauri_plugin_process::init());
            // Skip the in-app updater under Flatpak — Flathub manages updates.
            if !flatpak::is_flatpak() {
                builder = builder.plugin(tauri_plugin_updater::Builder::new().build());
            }
        }

        #[cfg(mobile)]
        {
            builder = builder.plugin(biblemarker_app_review::init());
        }

        builder
            .invoke_handler(tauri::generate_handler![
                app_review::request_app_review,
                db_maintenance::delete_local_database,
                db_maintenance::delete_gnosis_database,
                download::download_file,
                download::install_bundled_module,
                flatpak::check_flatpak,
                signed_download::download_signed_module,
                sync_client::auth_request,
                sync_client::auth_verify,
                sync_client::get_session_account,
                sync_client::auth_revoke,
                sync_client::clear_session_token,
                sync_client::sync_write,
                sync_client::sync_read,
                sync_client::sync_list,
                sync_client::sync_remove,
                sync_client::delete_account,
            ])
            .setup(move |app| {
                if let Some(setup) = setup {
                    (setup)(app)?;
                }
                Ok(())
            })
            .run(tauri::generate_context!())
            .expect("error while running tauri application");
    }
}
