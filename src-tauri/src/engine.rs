//! Routes requests between our UI and the hidden YouTube Music engine webview.
//!
//!   UI  --engine_call(id, kind, payload)-->  Rust  --eval-->  engine.js
//!   UI  <--"engine://reply" {id, ok, data}--  Rust  <--engine_reply--  engine.js
//!   UI  <--"engine://state" (4 Hz)----------  Rust  <--engine_state--  engine.js
//!   UI  <--"engine://ready" {loggedIn}------  Rust  <--engine_ready--  engine.js

use std::sync::Mutex;

use serde::Serialize;
use serde_json::Value;
use tauri::{AppHandle, Emitter, LogicalSize, Manager, State};

use crate::{ENGINE, UI};

#[derive(Default)]
pub struct EngineState {
    inner: Mutex<Status>,
}

#[derive(Default, Clone, Copy, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct Status {
    pub ready: bool,
    pub logged_in: bool,
    #[serde(skip)]
    login_in_progress: bool,
    /// The engine window is showing YouTube's ad player so the user can press Skip.
    #[serde(skip)]
    ad_view: bool,
    /// YouTube sent the engine to its cookie-consent page (new profiles in the
    /// UK/EU). The page is shown so the user can make their own choice.
    pub consent: bool,
}

/// Only the backup window uses these two (see `pop_out`).
const CONSENT_TITLE: &str = "Kaleido · Choose YouTube's cookie settings";

/// Engine page finished loading. Has the UI show YouTube's consent page when it
/// appears, and puts it away again once YouTube Music itself loads.
pub fn page_loaded(app: &AppHandle, url: &tauri::Url) {
    let host = url.host_str().unwrap_or_default();
    let state = app.state::<EngineState>();
    let mut s = state.inner.lock().unwrap();
    if host.starts_with("consent.") {
        // While signing in, it simply shows in the sign-in window.
        if s.consent || s.login_in_progress {
            return;
        }
        s.consent = true;
        s.ready = false;
        crate::diag::log(app, "rust", "consent page: showing it to the user");
        take_window(app);
        // The UI makes room for it and answers with `engine_place`.
        let _ = app.emit_to(UI, "engine://consent", true);
        let visible = app.get_webview_window(UI).is_some_and(|w| w.is_visible().unwrap_or(false));
        if !visible {
            crate::show_ui(app);
        }
    } else if host == "music.youtube.com" && s.consent {
        s.consent = false;
        crate::diag::log(app, "rust", "consent done, back on YouTube Music");
        let _ = app.emit_to(UI, "engine://consent", false);
        if !s.login_in_progress && !hide_engine(app) {
            crate::show_ui(app);
        }
    }
}

pub const LOGIN_TITLE: &str = "Kaleido · Sign in with Google";
const AD_TITLE: &str = "Kaleido · Ad (press YouTube's Skip button)";

/// Sign-in, cookie choices or an ad are using the engine window.
pub fn window_in_use(app: &AppHandle) -> bool {
    let state = app.state::<EngineState>();
    let s = state.inner.lock().unwrap();
    s.login_in_progress || s.consent || s.ad_view
}

/// Turns the engine back into a window of its own if a music video was using it.
/// Done right away, not queued: it hides the window, and callers show it next.
fn take_window(app: &AppHandle) -> bool {
    crate::video::detach(app)
}

/// Puts the engine window away and restores its sign-in size and title.
/// True if it was inside the UI window rather than a window of its own.
fn hide_engine(app: &AppHandle) -> bool {
    let inside = take_window(app);
    if inside {
        crate::video::focus(app, UI); // it may have had the keyboard
    }
    if let Some(w) = app.get_webview_window(ENGINE) {
        let _ = w.hide();
        let _ = w.set_title(LOGIN_TITLE);
        let _ = w.set_size(LogicalSize::new(520.0, 760.0));
    }
    inside
}

/// Backup for `engine_place`: the cookie page or the ad in a window of its own.
fn pop_out(app: &AppHandle, consent: bool) {
    take_window(app);
    let Some(w) = app.get_webview_window(ENGINE) else { return };
    let (title, width, height) = if consent { (CONSENT_TITLE, 560.0, 780.0) } else { (AD_TITLE, 640.0, 400.0) };
    let _ = w.set_title(title);
    let _ = w.set_size(LogicalSize::new(width, height));
    let _ = w.center();
    let _ = w.show();
    let _ = w.set_focus();
}

#[derive(Clone, Serialize)]
struct Reply {
    id: u64,
    ok: bool,
    /// JSON text, parsed by the UI (avoids a second serde round-trip on large payloads).
    data: String,
}

fn eval_engine(app: &AppHandle, js: &str) -> Result<(), String> {
    let w = app.get_webview_window(ENGINE).ok_or("engine window missing")?;
    w.eval(js).map_err(|e| e.to_string())
}

// ---------------- called by the UI ----------------

/// Fire-and-forget: the answer arrives as an `engine://reply` event with the same id.
#[tauri::command]
pub fn engine_call(app: AppHandle, id: u64, kind: String, payload: Value) -> Result<(), String> {
    let kind = serde_json::to_string(&kind).map_err(|e| e.to_string())?;
    let payload = serde_json::to_string(&payload).map_err(|e| e.to_string())?;
    eval_engine(
        &app,
        &format!(
            "window.__engine ? window.__engine.handle({id}, {kind}, {payload}) \
             : window.__TAURI_INTERNALS__.invoke('engine_reply', {{id: {id}, ok: false, data: '\"engine not ready\"'}})"
        ),
    )
}

#[tauri::command]
pub fn engine_status(state: State<'_, EngineState>) -> Status {
    *state.inner.lock().unwrap()
}

/// Shows the engine window on Google's sign-in page.
#[tauri::command]
pub fn engine_show_login(app: AppHandle, state: State<'_, EngineState>) -> Result<(), String> {
    {
        let mut s = state.inner.lock().unwrap();
        s.login_in_progress = true;
        s.ad_view = false;
    }
    mark_away(&app);
    take_window(&app);
    let w = app.get_webview_window(ENGINE).ok_or("engine window missing")?;
    let _ = w.set_title(LOGIN_TITLE);
    let _ = w.set_size(LogicalSize::new(520.0, 760.0));
    let _ = w.center();
    w.show().map_err(|e| e.to_string())?;
    let _ = w.set_focus();
    eval_engine(&app, "window.__engine && (window.__engine.adView(false), window.__engine.signIn())")
}

/// Signs out of Google in the engine (YouTube's own sign-out link), then comes
/// back to YouTube Music, which reports the new state through `engine_ready`.
#[tauri::command]
pub fn engine_sign_out(app: AppHandle) -> Result<(), String> {
    mark_away(&app);
    take_window(&app);
    let w = app.get_webview_window(ENGINE).ok_or("engine window missing")?;
    w.navigate(SIGN_OUT.parse().unwrap()).map_err(|e| e.to_string())
}

const SIGN_OUT: &str = "https://music.youtube.com/logout";
const HOME: &str = "https://music.youtube.com/";

/// The engine is about to leave YouTube Music: the UI holds its requests until
/// `engine_ready` says it's back.
fn mark_away(app: &AppHandle) {
    let status = {
        let state = app.state::<EngineState>();
        let mut s = state.inner.lock().unwrap();
        s.ready = false;
        *s
    };
    let _ = app.emit_to(UI, "engine://ready", status);
}

/// Reloads the hidden YouTube Music page from scratch.
pub fn reload_engine(app: &AppHandle, why: &str) {
    crate::diag::log(app, "rust", &format!("reloading engine ({why})"));
    mark_away(app);
    if let Some(w) = app.get_webview_window(ENGINE) {
        let _ = w.navigate(HOME.parse().unwrap());
    }
}

/// If the engine hasn't reported ready a while after launch, reload it (twice at most).
pub fn start_watchdog(app: &AppHandle) {
    let app = app.clone();
    std::thread::spawn(move || {
        let mut attempt = 0;
        while attempt < 2 {
            std::thread::sleep(std::time::Duration::from_secs(20));
            let state = app.state::<EngineState>();
            let (ready, with_user) = {
                let s = state.inner.lock().unwrap();
                (s.ready, s.consent || s.login_in_progress)
            };
            if ready {
                return;
            }
            if with_user {
                continue; // choosing cookies or signing in: don't reload under them
            }
            attempt += 1;
            reload_engine(&app, &format!("not ready after launch, attempt {attempt}"));
        }
    });
}

/// "Retry" on the connecting screen.
#[tauri::command]
pub fn engine_reload(app: AppHandle) {
    reload_engine(&app, "user pressed Retry");
}

/// "Show YouTube Music" on the connecting screen: reveals the hidden page,
/// e.g. if a consent or error page is stopping it from loading.
#[tauri::command]
pub fn engine_show_window(app: AppHandle) -> Result<(), String> {
    take_window(&app);
    let w = app.get_webview_window(ENGINE).ok_or("engine window missing")?;
    let _ = w.set_title("Kaleido · YouTube Music (playback engine)");
    let _ = w.set_size(LogicalSize::new(520.0, 760.0));
    let _ = w.center();
    w.show().map_err(|e| e.to_string())?;
    let _ = w.set_focus();
    Ok(())
}

/// Puts YouTube's cookie page or ad player in the space the UI has made for it,
/// or moves it there.
#[tauri::command]
pub async fn engine_place(app: AppHandle, slot: crate::video::Slot) {
    let handle = app.clone();
    let _ = app.run_on_main_thread(move || {
        let s = *handle.state::<EngineState>().inner.lock().unwrap();
        if s.login_in_progress || !(s.consent || s.ad_view) {
            return; // finished in the meantime
        }
        match crate::video::place(&handle, slot) {
            Ok(true) => crate::video::focus(&handle, ENGINE),
            Ok(false) => {}
            Err(e) => {
                crate::diag::log(&handle, "rust", &format!("couldn't place the page, opening a window: {e}"));
                pop_out(&handle, s.consent);
            }
        }
    });
}

/// Gets YouTube's own ad player ready to show, so the user can press its Skip
/// button (YouTube accepts only real clicks there; we never click it). The UI
/// then says where it goes with `engine_place`.
#[tauri::command]
pub fn engine_show_ad(app: AppHandle, state: State<'_, EngineState>) -> Result<(), String> {
    {
        let mut s = state.inner.lock().unwrap();
        if s.login_in_progress {
            return Ok(());
        }
        s.ad_view = true;
    }
    take_window(&app);
    eval_engine(&app, "window.__engine && window.__engine.adView(true)")
}

/// The user closed the ad player without skipping.
#[tauri::command]
pub fn engine_hide_ad(app: AppHandle, state: State<'_, EngineState>) {
    let was_ad_view = std::mem::take(&mut state.inner.lock().unwrap().ad_view);
    if was_ad_view {
        let _ = eval_engine(&app, "window.__engine && window.__engine.adView(false)");
        hide_engine(&app);
    }
}

/// The user closed the engine window (sign-in or ad view) themselves.
pub fn engine_window_closed(app: &AppHandle) {
    let state = app.state::<EngineState>();
    let (was_ad_view, was_login) = {
        let mut s = state.inner.lock().unwrap();
        if s.consent {
            // Without a choice YouTube Music can't load; keep the page up.
            if let Some(w) = app.get_webview_window(ENGINE) {
                let _ = w.minimize();
            }
            return;
        }
        (std::mem::take(&mut s.ad_view), std::mem::take(&mut s.login_in_progress))
    };
    if was_ad_view {
        let _ = eval_engine(app, "window.__engine && window.__engine.adView(false)");
    }
    hide_engine(app);
    if was_login {
        // Still on Google's page: go back, or nothing would play any more.
        reload_engine(app, "sign-in window closed");
    }
}

// ---------------- called by engine.js (music.youtube.com only, see capabilities) ----------------

#[tauri::command]
pub fn engine_ready(app: AppHandle, state: State<'_, EngineState>, logged_in: bool) {
    let status = {
        let mut s = state.inner.lock().unwrap();
        s.ready = true;
        s.logged_in = logged_in;
        // Sign-in finished: YTM reloaded logged in, so put the engine away again.
        if s.login_in_progress && logged_in {
            s.login_in_progress = false;
            hide_engine(&app);
            crate::show_ui(&app);
        }
        *s
    };
    let emitted = app.emit_to(UI, "engine://ready", status);
    crate::diag::log(&app, "rust", &format!("engine_ready loggedIn={logged_in}, emit to ui: {emitted:?}"));
}

/// The ad finished (skipped or played out) while the ad view was open.
#[tauri::command]
pub fn engine_ad_done(app: AppHandle, state: State<'_, EngineState>) {
    let was_ad_view = std::mem::take(&mut state.inner.lock().unwrap().ad_view);
    if was_ad_view && !hide_engine(&app) {
        crate::show_ui(&app);
    }
}

#[tauri::command]
pub fn engine_reply(app: AppHandle, id: u64, ok: bool, data: String) {
    let _ = app.emit_to(UI, "engine://reply", Reply { id, ok, data });
}

#[tauri::command]
pub fn engine_state(app: AppHandle, state: Value) {
    let _ = app.emit_to(UI, "engine://state", state);
}
