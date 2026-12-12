//! System tray: icon, playback menu, "Now playing" label and tooltip.

use tauri::{
    menu::{Menu, MenuItem, PredefinedMenuItem},
    tray::{MouseButton, MouseButtonState, TrayIconBuilder, TrayIconEvent},
    AppHandle, Manager, Wry,
};

use crate::player::{self, Action, Track};

const TRAY_ID: &str = "main";

/// Menu items whose text changes with playback.
struct TrayItems {
    now: MenuItem<Wry>,
    play: MenuItem<Wry>,
}

pub fn create(app: &AppHandle) -> tauri::Result<()> {
    let now = MenuItem::with_id(app, "now", "Nothing playing", false, None::<&str>)?;
    let play = MenuItem::with_id(app, "play_pause", "Play", true, None::<&str>)?;
    let next = MenuItem::with_id(app, "next", "Next", true, None::<&str>)?;
    let prev = MenuItem::with_id(app, "prev", "Previous", true, None::<&str>)?;
    let toggle = MenuItem::with_id(app, "toggle", "Show / Hide", true, None::<&str>)?;
    let reload = MenuItem::with_id(app, "reload_css", "Reload user.css", true, None::<&str>)?;
    let edit = MenuItem::with_id(app, "edit_css", "Edit user.css…", true, None::<&str>)?;
    let quit = MenuItem::with_id(app, "quit", "Quit", true, None::<&str>)?;

    let menu = Menu::with_items(
        app,
        &[
            &now,
            &PredefinedMenuItem::separator(app)?,
            &play,
            &next,
            &prev,
            &PredefinedMenuItem::separator(app)?,
            &toggle,
            &reload,
            &edit,
            &PredefinedMenuItem::separator(app)?,
            &quit,
        ],
    )?;

    let mut builder = TrayIconBuilder::with_id(TRAY_ID)
        .tooltip(crate::APP_NAME)
        .menu(&menu)
        // Left click toggles the window; right click opens the menu.
        .show_menu_on_left_click(false)
        .on_menu_event(|app, event| match event.id.as_ref() {
            "play_pause" => player::send(app, Action::PlayPause),
            "next" => player::send(app, Action::Next),
            "prev" => player::send(app, Action::Prev),
            "toggle" => crate::toggle_ui(app),
            "reload_css" => player::send(app, Action::ReloadCss),
            "edit_css" => crate::inject::edit_user_css(app),
            "quit" => crate::quit(app),
            _ => {}
        })
        .on_tray_icon_event(|tray, event| {
            if let TrayIconEvent::Click {
                button: MouseButton::Left,
                button_state: MouseButtonState::Up,
                ..
            } = event
            {
                crate::toggle_ui(tray.app_handle());
            }
        });

    if let Some(icon) = app.default_window_icon().cloned() {
        builder = builder.icon(icon);
    }
    builder.build(app)?;

    app.manage(TrayItems { now, play });
    Ok(())
}

/// Called from the `track_changed` command.
pub fn update(app: &AppHandle, track: &Track) {
    let label = match (track.title.is_empty(), track.artist.is_empty()) {
        (true, _) => String::new(),
        (false, true) => track.title.clone(),
        (false, false) => format!("{} — {}", track.title, track.artist),
    };

    if let Some(items) = app.try_state::<TrayItems>() {
        let now = if label.is_empty() { "Nothing playing".into() } else { menu_text(&label, 60) };
        let _ = items.now.set_text(now);
        let _ = items.play.set_text(if track.playing { "Pause" } else { "Play" });
    }

    if let Some(tray) = app.tray_by_id(TRAY_ID) {
        let tip = if label.is_empty() {
            crate::APP_NAME.to_string()
        } else {
            let icon = if track.playing { "▶" } else { "⏸" };
            // Windows caps tray tooltips at 127 characters.
            truncate(&format!("{icon} {label}"), 120)
        };
        let _ = tray.set_tooltip(Some(tip));
    }
}

fn truncate(s: &str, max: usize) -> String {
    if s.chars().count() <= max {
        return s.to_string();
    }
    let mut out: String = s.chars().take(max - 1).collect();
    out.push('…');
    out
}

/// Windows menus treat `&` as a mnemonic marker; double it to show it literally.
fn menu_text(s: &str, max: usize) -> String {
    truncate(s, max).replace('&', "&&")
}
