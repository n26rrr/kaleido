//! Commands from the tray and media keys. The UI owns the queue, so these are
//! forwarded to it as `ui://command` events rather than sent to the engine.

use serde::Deserialize;
use tauri::{AppHandle, Emitter};

use crate::UI;

#[derive(Debug, Clone, Copy)]
pub enum Action {
    PlayPause,
    Next,
    Prev,
    ReloadCss,
}

/// Reported by the UI whenever the track or play state changes.
#[derive(Debug, Clone, Deserialize)]
pub struct Track {
    pub title: String,
    pub artist: String,
    pub playing: bool,
    #[serde(default)]
    pub album: String,
    /// Artwork URL, shown in the Windows media flyout.
    #[serde(default)]
    pub thumb: String,
}

pub fn send(app: &AppHandle, action: Action) {
    let name = match action {
        Action::PlayPause => "playPause",
        Action::Next => "next",
        Action::Prev => "prev",
        Action::ReloadCss => "reloadCss",
    };
    let _ = app.emit_to(UI, "ui://command", name);
}
