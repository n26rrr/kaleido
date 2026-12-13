//! Music videos: places the engine window (YouTube's own player) inside the UI
//! window, exactly over the video slot that Now Playing leaves free.
//!
//! The engine is normally a separate, hidden top-level window. While a video is
//! showing it becomes a child of the UI window, so Windows moves, clips, hides and
//! minimises it together with the rest of Kaleido. `detach` turns it back into the
//! hidden window that signing in uses. YouTube's cookie page and its ad player go
//! inside the UI window the same way (see `engine_place`).

use serde::Deserialize;
use tauri::{AppHandle, Emitter, Manager};

use crate::{ENGINE, UI};

/// Where the video goes, in physical pixels relative to the UI window. The UI does
/// the conversion: only the page knows Windows' text-size setting on top of the
/// display scale.
#[derive(Debug, Clone, Copy, Deserialize)]
pub struct Slot {
    x: f64,
    y: f64,
    w: f64,
    h: f64,
    /// Corner radius.
    #[serde(default)]
    radius: f64,
    /// Height left uncovered at the bottom, so the controls underneath show.
    #[serde(default)]
    cut: f64,
    /// Left out of the video, so the right-click menu underneath shows.
    #[serde(default)]
    hole: Option<Hole>,
}

/// In physical pixels from the video's corner.
#[derive(Debug, Clone, Copy, Deserialize)]
pub struct Hole {
    x: f64,
    y: f64,
    w: f64,
    h: f64,
    radius: f64,
}

#[derive(Default)]
pub struct VideoState(imp::Attached);

/// Shows the video in `slot`, or moves it there.
#[tauri::command]
pub async fn video_show(app: AppHandle, slot: Slot) {
    let handle = app.clone();
    let _ = app.run_on_main_thread(move || {
        // Sign-in, cookie choices and ads need the window to themselves.
        if crate::engine::window_in_use(&handle) {
            return;
        }
        if let Err(e) = place(&handle, slot) {
            crate::diag::log(&handle, "rust", &format!("video: couldn't place it: {e}"));
        }
    });
}

#[tauri::command]
pub async fn video_hide(app: AppHandle) {
    let handle = app.clone();
    let _ = app.run_on_main_thread(move || {
        // The cookie page or an ad may have taken its place by now.
        if !crate::engine::window_in_use(&handle) {
            detach(&handle);
        }
    });
}

/// Puts the engine in `slot`, or moves it there. True if it wasn't in the UI window yet.
pub fn place(app: &AppHandle, slot: Slot) -> Result<bool, String> {
    imp::place(app, slot)
}

/// Takes the engine out of the UI window. False if it wasn't there.
pub fn detach(app: &AppHandle) -> bool {
    imp::detach(app)
}

/// Gives one of the two pages the keyboard, unless another app has it.
pub fn focus(app: &AppHandle, label: &str) {
    if imp::in_front(app) {
        if let Some(w) = app.get_webview_window(label) {
            let _ = AsRef::<tauri::Webview>::as_ref(&w).set_focus();
        }
    }
}

/// Mouse and keyboard input over the video (it has its own page, so the UI
/// wouldn't see it otherwise). Only these few names are passed on.
#[tauri::command]
pub fn engine_video_input(app: AppHandle, input: String) {
    const ALLOWED: [&str; 10] = [
        "move", "click", "dblclick", "space", "escape", "left", "right", "up", "down", "fullscreen",
    ];
    if ALLOWED.contains(&input.as_str()) {
        let _ = app.emit_to(UI, "ui://video", input);
    }
}

/// A right-click on the video, in page pixels from its corner.
#[tauri::command]
pub fn engine_video_menu(app: AppHandle, x: f64, y: f64) {
    let _ = app.emit_to(UI, "ui://video-menu", serde_json::json!({ "x": x, "y": y }));
}

#[cfg(windows)]
mod imp {
    use std::sync::Mutex;

    use tauri::{AppHandle, Manager, WebviewWindow};
    use windows::Win32::Foundation::HWND;
    use windows::Win32::Graphics::Gdi::{
        CombineRgn, CreateRectRgn, CreateRoundRectRgn, DeleteObject, SetWindowRgn, RGN_AND, RGN_DIFF,
    };
    use windows::Win32::UI::WindowsAndMessaging::{
        GetForegroundWindow, GetWindowLongPtrW, SetParent, SetWindowLongPtrW, SetWindowPos, ShowWindow, GWL_EXSTYLE, GWL_STYLE,
        HWND_TOP, SWP_FRAMECHANGED, SWP_HIDEWINDOW, SWP_NOACTIVATE, SWP_NOMOVE, SWP_NOSIZE, SWP_NOZORDER,
        SWP_SHOWWINDOW, SW_HIDE, WS_CAPTION, WS_CHILD, WS_CLIPSIBLINGS, WS_EX_APPWINDOW, WS_EX_TOOLWINDOW,
        WS_EX_WINDOWEDGE, WS_MAXIMIZEBOX, WS_MINIMIZEBOX, WS_POPUP, WS_SYSMENU, WS_THICKFRAME,
    };

    use super::{Slot, VideoState, ENGINE, UI};

    struct Saved {
        style: isize,
        ex_style: isize,
    }

    #[derive(Default)]
    pub struct Attached(Mutex<Option<Saved>>);

    fn hwnd(w: &WebviewWindow) -> Result<HWND, String> {
        w.hwnd().map(|h| HWND(h.0 as _)).map_err(|e| e.to_string())
    }

    pub fn in_front(app: &AppHandle) -> bool {
        let Some(Ok(h)) = app.get_webview_window(UI).map(|w| hwnd(&w)) else { return false };
        unsafe { GetForegroundWindow() == h }
    }

    pub fn place(app: &AppHandle, slot: Slot) -> Result<bool, String> {
        let ui = app.get_webview_window(UI).ok_or("no UI window")?;
        let engine = app.get_webview_window(ENGINE).ok_or("no engine window")?;
        let (ui_h, engine_h) = (hwnd(&ui)?, hwnd(&engine)?);
        let px = |v: f64| v.round() as i32;
        let (x, y, w, h) = (px(slot.x), px(slot.y), px(slot.w).max(1), px(slot.h).max(1));

        let state = app.state::<VideoState>();
        let mut saved = state.0 .0.lock().unwrap();
        let first = saved.is_none();
        unsafe {
            if first {
                let style = GetWindowLongPtrW(engine_h, GWL_STYLE);
                let ex_style = GetWindowLongPtrW(engine_h, GWL_EXSTYLE);
                let frame = WS_POPUP | WS_CAPTION | WS_THICKFRAME | WS_SYSMENU | WS_MINIMIZEBOX | WS_MAXIMIZEBOX;
                let child = (style as u32 & !frame.0) | WS_CHILD.0 | WS_CLIPSIBLINGS.0;
                let ex = ex_style as u32 & !(WS_EX_APPWINDOW | WS_EX_TOOLWINDOW | WS_EX_WINDOWEDGE).0;
                SetWindowLongPtrW(engine_h, GWL_STYLE, child as isize);
                SetWindowLongPtrW(engine_h, GWL_EXSTYLE, ex as isize);
                if let Err(e) = SetParent(engine_h, Some(ui_h)) {
                    SetWindowLongPtrW(engine_h, GWL_STYLE, style);
                    SetWindowLongPtrW(engine_h, GWL_EXSTYLE, ex_style);
                    return Err(e.to_string());
                }
                *saved = Some(Saved { style, ex_style });
            }

            // Windows owns the region once it's set, so it isn't freed here.
            let region = if slot.radius > 0.0 {
                let r = px(slot.radius * 2.0);
                CreateRoundRectRgn(0, 0, w + 1, h + 1, r, r)
            } else {
                CreateRectRgn(0, 0, w, h)
            };
            if slot.cut > 0.0 {
                let visible = CreateRectRgn(0, 0, w, (h - px(slot.cut)).max(1));
                CombineRgn(Some(region), Some(region), Some(visible), RGN_AND);
                let _ = DeleteObject(visible.into());
            }
            if let Some(m) = slot.hole {
                let (x, y, r) = (px(m.x), px(m.y), px(m.radius * 2.0));
                let hole = CreateRoundRectRgn(x, y, x + px(m.w) + 1, y + px(m.h) + 1, r, r);
                CombineRgn(Some(region), Some(region), Some(hole), RGN_DIFF);
                let _ = DeleteObject(hole.into());
            }
            SetWindowRgn(engine_h, Some(region), true);

            let mut flags = SWP_NOACTIVATE | SWP_SHOWWINDOW;
            if first {
                flags |= SWP_FRAMECHANGED;
            }
            SetWindowPos(engine_h, Some(HWND_TOP), x, y, w, h, flags).map_err(|e| e.to_string())?;
        }
        Ok(first)
    }

    pub fn detach(app: &AppHandle) -> bool {
        let state = app.state::<VideoState>();
        let Some(saved) = state.0 .0.lock().unwrap().take() else { return false };
        let Some(Ok(h)) = app.get_webview_window(ENGINE).map(|w| hwnd(&w)) else { return false };
        unsafe {
            let _ = ShowWindow(h, SW_HIDE);
            SetWindowRgn(h, None, false);
            let _ = SetParent(h, None);
            SetWindowLongPtrW(h, GWL_STYLE, saved.style);
            SetWindowLongPtrW(h, GWL_EXSTYLE, saved.ex_style);
            let keep = SWP_NOMOVE | SWP_NOSIZE | SWP_NOZORDER | SWP_NOACTIVATE;
            let _ = SetWindowPos(h, None, 0, 0, 0, 0, keep | SWP_FRAMECHANGED | SWP_HIDEWINDOW);
        }
        true
    }
}

#[cfg(not(windows))]
mod imp {
    use tauri::AppHandle;

    #[derive(Default)]
    pub struct Attached;

    pub fn place(_: &AppHandle, _: super::Slot) -> Result<bool, String> {
        Err("music videos need Windows".into())
    }
    pub fn detach(_: &AppHandle) -> bool {
        false
    }
    pub fn in_front(_: &AppHandle) -> bool {
        false
    }
}
