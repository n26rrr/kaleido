//! A small diagnostic log at %LOCALAPPDATA%\app.kaleido.desktop\kaleido.log,
//! started fresh on every launch. Release builds have no console, so this is
//! where startup / connection problems become visible.

use std::fs::{self, OpenOptions};
use std::io::Write;
use std::path::PathBuf;
use std::time::{SystemTime, UNIX_EPOCH};

use tauri::{AppHandle, Manager};

const MAX_BYTES: u64 = 512 * 1024;

fn path(app: &AppHandle) -> Option<PathBuf> {
    let dir = app.path().app_local_data_dir().ok()?;
    fs::create_dir_all(&dir).ok()?;
    Some(dir.join("kaleido.log"))
}

pub fn reset(app: &AppHandle) {
    if let Some(p) = path(app) {
        let _ = fs::write(&p, "");
    }
    log(app, "app", &format!("{} {} starting", crate::APP_NAME, app.package_info().version));
}

pub fn log(app: &AppHandle, source: &str, msg: &str) {
    let Some(p) = path(app) else { return };
    if fs::metadata(&p).map(|m| m.len() > MAX_BYTES).unwrap_or(false) {
        return;
    }
    let ms = SystemTime::now().duration_since(UNIX_EPOCH).map(|d| d.as_millis()).unwrap_or(0);
    let secs = (ms / 1000) % 86_400;
    let line = format!(
        "{:02}:{:02}:{:02}.{:03} UTC [{source}] {}\n",
        secs / 3600,
        (secs / 60) % 60,
        secs % 60,
        ms % 1000,
        msg.chars().take(500).collect::<String>()
    );
    if let Ok(mut f) = OpenOptions::new().create(true).append(true).open(p) {
        let _ = f.write_all(line.as_bytes());
    }
}

/// Lets the UI and the engine page add lines (length-capped, no other effect).
#[tauri::command]
pub fn diag_log(app: AppHandle, window: tauri::WebviewWindow, msg: String) {
    log(&app, window.label(), &msg);
}
