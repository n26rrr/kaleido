mod cast;
mod diag;
mod discord;
mod engine;
mod icon_refresh;
mod inject;
mod media_keys;
mod media_session;
mod mini;
mod player;
mod prefs;
mod thumbbar;
mod tray;
mod updates;
mod video;

use tauri::{
    utils::config::BackgroundThrottlingPolicy, AppHandle, Manager, WebviewUrl,
    WebviewWindowBuilder, WindowEvent,
};
use tauri_plugin_window_state::{AppHandleExt, StateFlags};

pub const APP_NAME: &str = "Kaleido";

/// Our own interface (Svelte, bundled).
pub const UI: &str = "ui";
/// Hidden music.youtube.com: playback, account and data source.
pub const ENGINE: &str = "engine";

/// Visibility is left out on purpose: quitting from the tray while hidden
/// must not make the next launch start hidden.
pub(crate) fn window_state_flags() -> StateFlags {
    StateFlags::SIZE | StateFlags::POSITION | StateFlags::MAXIMIZED
}

pub fn show_ui(app: &AppHandle) {
    if let Some(w) = app.get_webview_window(UI) {
        let _ = w.unminimize();
        let _ = w.show();
        let _ = w.set_focus();
    }
}

pub fn toggle_ui(app: &AppHandle) {
    if let Some(w) = app.get_webview_window(UI) {
        let visible = w.is_visible().unwrap_or(false);
        let minimized = w.is_minimized().unwrap_or(false);
        if visible && !minimized {
            let _ = w.hide();
        } else {
            show_ui(app);
        }
    }
}

pub fn quit(app: &AppHandle) {
    mini::leave(app);
    let _ = app.save_window_state(window_state_flags());
    cast::hang_up(&app.state::<cast::Cast>());
    app.exit(0);
}

#[tauri::command]
fn get_user_css(app: AppHandle) -> String {
    inject::read_user_css(&app)
}

/// The UI reports what is playing so the tray can show it.
#[tauri::command]
async fn now_playing(app: AppHandle, track: player::Track) {
    tray::update(&app, &track);
    let handle = app.clone();
    let _ = app.run_on_main_thread(move || {
        thumbbar::update(!track.title.is_empty(), track.playing);
        media_session::update(&handle, &track);
    });
}

pub fn run() {
    tauri::Builder::default()
        // Must be first: a second launch just focuses the running instance.
        .plugin(tauri_plugin_single_instance::init(|app, _argv, _cwd| show_ui(app)))
        .plugin(
            tauri_plugin_window_state::Builder::default()
                .with_state_flags(window_state_flags())
                .with_denylist(&[ENGINE])
                .build(),
        )
        .plugin(media_keys::plugin())
        .plugin(tauri_plugin_updater::Builder::new().build())
        .manage(engine::EngineState::default())
        .plugin(tauri_plugin_autostart::init(
            tauri_plugin_autostart::MacosLauncher::LaunchAgent,
            Some(vec![prefs::AUTOSTART_FLAG]),
        ))
        .manage(updates::Pending::default())
        .manage(prefs::Prefs::default())
        .manage(discord::Discord::default())
        .manage(cast::Cast::default())
        .manage(video::VideoState::default())
        .manage(mini::Mini::default())
        .invoke_handler(tauri::generate_handler![
            get_user_css,
            now_playing,
            discord::discord_available,
            discord::discord_update,
            cast::cast_devices,
            cast::cast_connect,
            cast::cast_volume,
            cast::cast_stop,
            updates::update_check,
            updates::update_install,
            prefs::set_close_to_tray,
            prefs::autostart_get,
            prefs::autostart_set,
            prefs::open_place,
            prefs::win_close,
            mini::mini_show,
            mini::mini_hide,
            video::video_show,
            video::video_hide,
            video::engine_video_input,
            video::engine_video_menu,
            engine::engine_sign_out,
            diag::diag_log,
            engine::engine_call,
            engine::engine_status,
            engine::engine_show_login,
            engine::engine_show_ad,
            engine::engine_hide_ad,
            engine::engine_place,
            engine::engine_reload,
            engine::engine_show_window,
            engine::engine_ad_done,
            engine::engine_ready,
            engine::engine_reply,
            engine::engine_state,
        ])
        .setup(|app| {
            let handle = &app.handle().clone();
            diag::reset(handle);
            inject::ensure_user_css(handle);

            let ui = WebviewWindowBuilder::new(handle, UI, WebviewUrl::App("index.html".into()))
                .title(APP_NAME)
                .inner_size(1280.0, 820.0)
                .min_inner_size(mini::MIN.0, mini::MIN.1)
                // Started by Windows at sign-in: stay in the tray until opened.
                .visible(!prefs::started_by_windows())
                .decorations(false)
                .shadow(true)
                // Paste in our own right-click menu.
                .enable_clipboard_access()
                // No Ctrl+R, F5, Ctrl+P and the like: reloading would stop the music.
                .browser_accelerator_keys(false)
                .additional_browser_args(media_session::BROWSER_ARGS)
                .build()?;
            mini::check_size(&ui);

            WebviewWindowBuilder::new(
                handle,
                ENGINE,
                WebviewUrl::External("https://music.youtube.com/".parse().unwrap()),
            )
            .title(engine::LOGIN_TITLE)
            .inner_size(520.0, 760.0)
            .visible(false)
            .skip_taskbar(true)
            .background_throttling(BackgroundThrottlingPolicy::Disabled)
            .browser_accelerator_keys(false)
            .additional_browser_args(media_session::BROWSER_ARGS)
            .initialization_script(&inject::engine_script())
            .on_page_load(|w, p| {
                diag::log(w.app_handle(), "engine", &format!("page {:?}: {}", p.event(), p.url()));
                if matches!(p.event(), tauri::webview::PageLoadEvent::Finished) {
                    engine::page_loaded(w.app_handle(), p.url());
                }
            })
            .build()?;

            tray::create(handle)?;
            // Windows routes media keys to Kaleido's media controls; grab them
            // directly only if those couldn't be registered.
            if !media_session::init(handle) {
                media_keys::register(handle);
            }
            engine::start_watchdog(handle);
            icon_refresh::after_update(handle);
            thumbbar::init(handle);
            Ok(())
        })
        // The engine window only ever hides. Closing the main window hides it to
        // the tray too, unless Settings says to quit.
        .on_window_event(|window, event| {
            if let WindowEvent::CloseRequested { api, .. } = event {
                api.prevent_close();
                if window.label() == ENGINE {
                    engine::engine_window_closed(window.app_handle());
                } else {
                    prefs::close_main(window.app_handle());
                }
            }
        })
        .run(tauri::generate_context!())
        .expect("error while running Kaleido");
}
