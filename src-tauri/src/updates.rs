//! Self-updating from GitHub Releases.
//!
//! The release workflow (.github/workflows/release.yml) publishes a signed
//! installer plus `latest.json`. Kaleido checks that file (endpoint in
//! tauri.conf.json), verifies the signature against the public key built into
//! the app, and on the user's say-so runs the new installer and restarts.

use std::sync::Mutex;

use serde::Serialize;
use tauri::{AppHandle, State};
use tauri_plugin_updater::{Update, UpdaterExt};

#[derive(Default)]
pub struct Pending(Mutex<Option<Update>>);

#[derive(Serialize)]
pub struct UpdateInfo {
    version: String,
    current: String,
    notes: Option<String>,
}

#[tauri::command]
pub async fn update_check(app: AppHandle, pending: State<'_, Pending>) -> Result<Option<UpdateInfo>, String> {
    let update = app.updater().map_err(|e| e.to_string())?.check().await.map_err(|e| {
        crate::diag::log(&app, "rust", &format!("update check failed: {e}"));
        e.to_string()
    })?;
    let info = update.as_ref().map(|u| UpdateInfo {
        version: u.version.clone(),
        current: u.current_version.clone(),
        notes: u.body.clone(),
    });
    crate::diag::log(
        &app,
        "rust",
        &match &info {
            Some(i) => format!("update available: {} -> {}", i.current, i.version),
            None => "up to date".into(),
        },
    );
    *pending.0.lock().unwrap() = update;
    Ok(info)
}

/// Downloads and runs the new installer. On Windows the installer closes
/// Kaleido, updates it in place and starts it again.
#[tauri::command]
pub async fn update_install(app: AppHandle, pending: State<'_, Pending>) -> Result<(), String> {
    let update = pending.0.lock().unwrap().take().ok_or("no update pending")?;
    crate::diag::log(&app, "rust", &format!("installing update {}", update.version));
    crate::mini::leave(&app);
    let _ = tauri_plugin_window_state::AppHandleExt::save_window_state(&app, crate::window_state_flags());
    update
        .download_and_install(|_, _| {}, || {})
        .await
        .map_err(|e| {
            crate::diag::log(&app, "rust", &format!("update install failed: {e}"));
            e.to_string()
        })?;
    app.restart();
}
