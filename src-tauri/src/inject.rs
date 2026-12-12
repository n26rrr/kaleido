//! The script injected into the hidden engine webview, and user.css management.

use std::{fs, path::PathBuf};
use tauri::{AppHandle, Manager};

const ENGINE_JS: &str = include_str!("../inject/engine.js");
const USER_CSS_TEMPLATE: &str = include_str!("../inject/user.css.template");

pub fn engine_script() -> String {
    ENGINE_JS.to_string()
}

/// `%APPDATA%\app.kaleido.desktop\user.css`
pub fn user_css_path(app: &AppHandle) -> Option<PathBuf> {
    app.path().app_config_dir().ok().map(|d| d.join("user.css"))
}

/// Creates user.css from the commented template on first run.
pub fn ensure_user_css(app: &AppHandle) {
    let Some(path) = user_css_path(app) else { return };
    if path.exists() {
        return;
    }
    if let Some(dir) = path.parent() {
        let _ = fs::create_dir_all(dir);
    }
    let _ = fs::write(&path, USER_CSS_TEMPLATE);
}

pub fn read_user_css(app: &AppHandle) -> String {
    user_css_path(app)
        .and_then(|p| fs::read_to_string(p).ok())
        .unwrap_or_default()
}

/// Opens user.css in Notepad (always present; no file association needed).
pub fn edit_user_css(app: &AppHandle) {
    ensure_user_css(app);
    if let Some(path) = user_css_path(app) {
        let _ = std::process::Command::new("notepad.exe").arg(path).spawn();
    }
}
