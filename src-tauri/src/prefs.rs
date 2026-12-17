//! The settings that need Rust: what the close button does, starting with
//! Windows, and the links and files the Settings page opens.
//! Everything else is stored by the UI (src/lib/settings.svelte.ts).

use std::sync::atomic::{AtomicBool, Ordering};

use tauri::{AppHandle, Manager, State};
use tauri_plugin_autostart::ManagerExt;

/// Passed by Windows at sign-in, so Kaleido starts quietly in the tray.
pub const AUTOSTART_FLAG: &str = "--autostart";

pub struct Prefs {
    pub close_to_tray: AtomicBool,
}

impl Default for Prefs {
    fn default() -> Self {
        Self { close_to_tray: AtomicBool::new(true) }
    }
}

pub fn started_by_windows() -> bool {
    std::env::args().any(|a| a == AUTOSTART_FLAG)
}

#[tauri::command]
pub fn set_close_to_tray(prefs: State<'_, Prefs>, on: bool) {
    prefs.close_to_tray.store(on, Ordering::Relaxed);
}

#[tauri::command]
pub fn autostart_get(app: AppHandle) -> bool {
    app.autolaunch().is_enabled().unwrap_or(false)
}

/// Returns the state Windows ended up in.
#[tauri::command]
pub fn autostart_set(app: AppHandle, on: bool) -> Result<bool, String> {
    let auto = app.autolaunch();
    let result = if on { auto.enable() } else { auto.disable() };
    let now = auto.is_enabled().unwrap_or(false);
    if now == on {
        return Ok(now);
    }
    result.map_err(|e| e.to_string())?;
    Ok(now)
}

/// Opens one of a fixed set of places; the UI can't pass its own address.
#[tauri::command]
pub fn open_place(app: AppHandle, place: String) -> Result<(), String> {
    const REPO: &str = "https://github.com/n26rrr/kaleido";
    let target = match place.as_str() {
        "github" => REPO.to_string(),
        "changelog" => format!("{REPO}/releases/tag/v{}", env!("CARGO_PKG_VERSION")),
        "discord" => "https://discord.gg/Tx5MtV7urE".to_string(),
        "google-account" => "https://myaccount.google.com/".to_string(),
        "user-css" => {
            crate::inject::edit_user_css(&app);
            return Ok(());
        }
        _ => return Err(format!("unknown place: {place}")),
    };
    std::process::Command::new("explorer.exe").arg(target).spawn().map_err(|e| e.to_string())?;
    Ok(())
}

/// The window's own close button and Alt+F4: hide to the tray, or quit.
pub fn close_main(app: &AppHandle) {
    if app.state::<Prefs>().close_to_tray.load(Ordering::Relaxed) {
        if let Some(w) = app.get_webview_window(crate::UI) {
            let _ = w.hide();
        }
    } else {
        crate::quit(app);
    }
}

#[tauri::command]
pub fn win_close(app: AppHandle) {
    close_main(&app);
}
