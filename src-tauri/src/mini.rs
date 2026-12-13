//! The mini player: the UI window shrinks to a small card that stays on top of other
//! apps, and goes back to exactly where and how big it was.

use std::sync::Mutex;

use serde::Deserialize;
use tauri::{AppHandle, LogicalSize, Manager, Monitor, PhysicalPosition, PhysicalSize, WebviewWindow};

use crate::UI;

/// Smallest size of the full window.
pub const MIN: (f64, f64) = (720.0, 500.0);
const FULL: (f64, f64) = (1280.0, 820.0);
const WIDTH: f64 = 360.0;
/// Space to the edges of the screen when it opens for the first time.
const EDGE: f64 = 20.0;

struct Full {
    position: PhysicalPosition<i32>,
    size: PhysicalSize<u32>,
    maximized: bool,
}

/// How the full window was, while the mini player is showing.
#[derive(Default)]
pub struct Mini(Mutex<Option<Full>>);

/// Where the user last left the mini player, in physical pixels.
#[derive(Debug, Clone, Copy, Deserialize)]
pub struct Spot {
    x: i32,
    y: i32,
}

/// Keeps `at` within a stretch of screen from `start`, `room` long.
fn within(at: i32, size: i32, start: i32, room: i32) -> i32 {
    at.min(start + room - size).max(start)
}

/// Top left corner for a card of `size`: at `spot` if it's still on `area` (a screen
/// without its taskbar), otherwise in the bottom right corner.
fn corner(spot: Option<(i32, i32)>, size: (i32, i32), area: (i32, i32, i32, i32), edge: i32) -> (i32, i32) {
    let (x, y, w, h) = area;
    let (px, py) = spot.unwrap_or((x + w - size.0 - edge, y + h - size.1 - edge));
    (within(px, size.0, x, w), within(py, size.1, y, h))
}

fn area(m: &Monitor) -> (i32, i32, i32, i32) {
    let r = m.work_area();
    (r.position.x, r.position.y, r.size.width as i32, r.size.height as i32)
}

/// Shows the mini player, or gives it another height. `ratio` is the page's real pixels
/// per pixel: only the page knows Windows' text-size setting on top of the display scale.
#[tauri::command]
pub async fn mini_show(app: AppHandle, height: f64, ratio: f64, spot: Option<Spot>) -> Result<(), String> {
    let w = app.get_webview_window(UI).ok_or("no window")?;
    show(&app, &w, height, ratio, spot).map_err(|e| e.to_string())
}

fn show(app: &AppHandle, w: &WebviewWindow, height: f64, ratio: f64, spot: Option<Spot>) -> tauri::Result<()> {
    let text = (ratio / w.scale_factor()?).clamp(1.0, 2.5);
    let state = app.state::<Mini>();
    let mut full = state.0.lock().unwrap();
    let first = full.is_none();

    let mut at = spot.map(|s| (s.x, s.y));
    if first {
        if w.is_fullscreen()? {
            w.set_fullscreen(false)?;
        }
        let maximized = w.is_maximized()?;
        if maximized {
            w.unmaximize()?;
        }
        *full = Some(Full { position: w.outer_position()?, size: w.inner_size()?, maximized });
    } else {
        let p = w.outer_position()?;
        at = Some((p.x, p.y));
    }

    let screens = w.available_monitors()?;
    let on = |m: &&Monitor, (x, y): (i32, i32)| {
        let (mx, my, mw, mh) = area(m);
        // A bit of the card's top must be on this screen.
        (mx - 100..mx + mw - 40).contains(&x) && (my - 40..my + mh - 40).contains(&y)
    };
    let found = at.and_then(|p| screens.iter().find(|m| on(m, p)).cloned());
    if found.is_none() {
        at = None; // that screen is gone
    }
    let Some(screen) = found.or(w.current_monitor()?).or(w.primary_monitor()?) else { return Ok(()) };
    let k = screen.scale_factor() * text;
    let px = |v: f64| (v * k).round() as i32;
    let size = (px(WIDTH), px(height));
    let room = area(&screen);
    if let (false, Some(p)) = (first, at.as_mut()) {
        // Another height: in the lower half of the screen it grows upwards.
        let old = w.inner_size()?.height as i32;
        if p.1 + old / 2 > room.1 + room.3 / 2 {
            p.1 += old - size.1;
        }
    }
    // Windows counts an invisible border as part of the window.
    let (outer, inner) = (w.outer_size()?, w.inner_size()?);
    let side = (outer.width.saturating_sub(inner.width) / 2) as i32;
    let (x, y) = corner(at, (size.0 + side, size.1), room, px(EDGE));

    w.set_min_size(Some(PhysicalSize::new(size.0 as u32, size.1 as u32)))?;
    w.set_resizable(false)?;
    w.set_always_on_top(true)?;
    w.set_position(PhysicalPosition::new(x, y))?;
    w.set_size(PhysicalSize::new(size.0 as u32, size.1 as u32))?;
    Ok(())
}

/// Back to the full window.
#[tauri::command]
pub async fn mini_hide(app: AppHandle) {
    leave(&app);
    crate::show_ui(&app);
}

/// Also before quitting or updating, so the next launch opens at the full size.
pub fn leave(app: &AppHandle) {
    let Some(full) = app.state::<Mini>().0.lock().unwrap().take() else { return };
    let Some(w) = app.get_webview_window(UI) else { return };
    let _ = w.set_always_on_top(false);
    let _ = w.set_resizable(true);
    let _ = w.set_min_size(Some(LogicalSize::new(MIN.0, MIN.1)));
    let _ = w.set_position(full.position);
    let _ = w.set_size(full.size);
    if full.maximized {
        let _ = w.maximize();
    }
}

/// If Windows ended Kaleido while it was small, the saved size is the mini player's.
pub fn check_size(w: &WebviewWindow) {
    let (Ok(size), Ok(k)) = (w.inner_size(), w.scale_factor()) else { return };
    let size = size.to_logical::<f64>(k);
    if size.width < MIN.0 - 60.0 || size.height < MIN.1 - 60.0 {
        let _ = w.set_size(LogicalSize::new(FULL.0, FULL.1));
        let _ = w.center();
    }
}

#[cfg(test)]
mod tests {
    use super::corner;

    const SCREEN: (i32, i32, i32, i32) = (0, 0, 1920, 1040);

    #[test]
    fn opens_in_the_bottom_right_corner() {
        assert_eq!(corner(None, (360, 240), SCREEN, 20), (1540, 780));
    }

    #[test]
    fn comes_back_to_where_it_was_left() {
        assert_eq!(corner(Some((100, 200)), (360, 240), SCREEN, 20), (100, 200));
    }

    #[test]
    fn never_hangs_off_the_screen() {
        assert_eq!(corner(Some((1900, 1030)), (360, 240), SCREEN, 20), (1560, 800));
        assert_eq!(corner(Some((-80, -30)), (360, 240), SCREEN, 20), (0, 0));
        // A screen to the left of the main one.
        assert_eq!(corner(Some((-1900, 50)), (360, 240), (-1920, 0, 1920, 1040), 20), (-1900, 50));
    }
}
