//! Global hardware media keys (Play/Pause, Next, Previous), active even when
//! the window is hidden in the tray.

use tauri::{plugin::TauriPlugin, AppHandle, Wry};
use tauri_plugin_global_shortcut::{Code, GlobalShortcutExt, Shortcut, ShortcutState};

use crate::player::{self, Action};

const KEYS: [Code; 3] = [Code::MediaPlayPause, Code::MediaTrackNext, Code::MediaTrackPrevious];

pub fn plugin() -> TauriPlugin<Wry> {
    tauri_plugin_global_shortcut::Builder::new()
        .with_handler(|app, shortcut, event| {
            if !matches!(event.state(), ShortcutState::Pressed) {
                return;
            }
            let action = match shortcut.key {
                Code::MediaPlayPause => Action::PlayPause,
                Code::MediaTrackNext => Action::Next,
                Code::MediaTrackPrevious => Action::Prev,
                _ => return,
            };
            player::send(app, action);
        })
        .build()
}

/// Registration fails when another app (e.g. Spotify) already owns a key;
/// that key is skipped and the rest still work.
pub fn register(app: &AppHandle) {
    for code in KEYS {
        if let Err(e) = app.global_shortcut().register(Shortcut::new(None, code)) {
            eprintln!("[kaleido] media key {code:?} unavailable: {e}");
        }
    }
}
