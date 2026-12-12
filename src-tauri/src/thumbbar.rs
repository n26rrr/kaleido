//! Previous, play/pause and next under Kaleido's preview in the Windows taskbar.

#[cfg(windows)]
mod imp {
    use std::cell::{Cell, RefCell};

    use tauri::{AppHandle, Manager};
    use windows::core::{w, Result};
    use windows::Win32::Foundation::{HWND, LPARAM, LRESULT, WPARAM};
    use windows::Win32::System::Com::{CoCreateInstance, CLSCTX_INPROC_SERVER};
    use windows::Win32::System::Registry::{RegGetValueW, HKEY_CURRENT_USER, RRF_RT_REG_DWORD};
    use windows::Win32::UI::Shell::{
        DefSubclassProc, ITaskbarList3, SetWindowSubclass, TaskbarList, THBF_DISABLED, THBF_ENABLED,
        THBN_CLICKED, THB_FLAGS, THB_ICON, THB_TOOLTIP, THUMBBUTTON,
    };
    use windows::Win32::UI::WindowsAndMessaging::{
        CreateIcon, GetSystemMetrics, RegisterWindowMessageW, HICON, SM_CXSMICON, WM_COMMAND, WM_SETTINGCHANGE,
    };

    use crate::player::{self, Action};

    const PREV: u32 = 1;
    const PLAY: u32 = 2;
    const NEXT: u32 = 3;

    #[derive(Clone)]
    struct Bar {
        app: AppHandle,
        hwnd: HWND,
        taskbar: ITaskbarList3,
        /// Sent by Windows whenever it (re)creates our taskbar button, such as
        /// after the window comes back from the tray. The buttons go with it.
        created: u32,
        /// White for the dark taskbar, black for the light one.
        icons: [Icons; 2],
    }

    #[derive(Clone, Copy)]
    struct Icons {
        prev: HICON,
        play: HICON,
        pause: HICON,
        next: HICON,
    }

    // All of this happens on the main thread. Calls into the taskbar can deliver
    // other window messages meanwhile, so nothing stays borrowed during one.
    thread_local! {
        static BAR: RefCell<Option<Bar>> = const { RefCell::new(None) };
        static ADDED: Cell<bool> = const { Cell::new(false) };
        /// Some(playing), or None with nothing to play.
        static STATE: Cell<Option<bool>> = const { Cell::new(None) };
    }

    pub fn init(app: &AppHandle) {
        if let Err(e) = create(app) {
            crate::diag::log(app, "rust", &format!("taskbar buttons unavailable: {e}"));
        }
    }

    fn create(app: &AppHandle) -> Result<()> {
        let Some(hwnd) = app.get_webview_window(crate::UI).and_then(|w| w.hwnd().ok()) else { return Ok(()) };
        let hwnd = HWND(hwnd.0 as _);
        unsafe {
            let taskbar: ITaskbarList3 = CoCreateInstance(&TaskbarList, None, CLSCTX_INPROC_SERVER)?;
            taskbar.HrInit()?;
            let created = RegisterWindowMessageW(w!("TaskbarButtonCreated"));
            let icons = [draw(255)?, draw(0)?];
            BAR.set(Some(Bar { app: app.clone(), hwnd, taskbar, created, icons }));
            SetWindowSubclass(hwnd, Some(window_proc), 0x4B41, 0).ok()?;
        }
        refresh();
        Ok(())
    }

    pub fn update(has_track: bool, playing: bool) {
        let state = has_track.then_some(playing);
        if STATE.replace(state) != state || !ADDED.get() {
            refresh();
        }
    }

    fn refresh() {
        let Some(bar) = BAR.with_borrow(|b| b.clone()) else { return };
        let icons = bar.icons[usize::from(light_taskbar())];
        let state = STATE.get();
        let button = |id, icon, tip: &str| {
            let mut b = THUMBBUTTON {
                dwMask: THB_ICON | THB_TOOLTIP | THB_FLAGS,
                iId: id,
                hIcon: icon,
                dwFlags: if state.is_some() { THBF_ENABLED } else { THBF_DISABLED },
                ..Default::default()
            };
            for (to, from) in b.szTip.iter_mut().zip(tip.encode_utf16()) {
                *to = from;
            }
            b
        };
        let playing = state == Some(true);
        let buttons = [
            button(PREV, icons.prev, "Previous"),
            if playing { button(PLAY, icons.pause, "Pause") } else { button(PLAY, icons.play, "Play") },
            button(NEXT, icons.next, "Next"),
        ];
        unsafe {
            if ADDED.get() {
                let _ = bar.taskbar.ThumbBarUpdateButtons(bar.hwnd, &buttons);
            } else if bar.taskbar.ThumbBarAddButtons(bar.hwnd, &buttons).is_ok() {
                // Fails until the taskbar button exists; then `created` brings us back.
                ADDED.set(true);
                crate::diag::log(&bar.app, "rust", "taskbar buttons added");
            }
        }
    }

    unsafe extern "system" fn window_proc(hwnd: HWND, msg: u32, wp: WPARAM, lp: LPARAM, _id: usize, _data: usize) -> LRESULT {
        if msg == WM_COMMAND && (wp.0 >> 16) as u32 & 0xFFFF == THBN_CLICKED {
            let action = match wp.0 as u32 & 0xFFFF {
                PREV => Some(Action::Prev),
                PLAY => Some(Action::PlayPause),
                NEXT => Some(Action::Next),
                _ => None,
            };
            let app = BAR.with_borrow(|b| b.as_ref().map(|b| b.app.clone()));
            if let (Some(action), Some(app)) = (action, app) {
                player::send(&app, action);
                return LRESULT(0);
            }
        } else if msg == WM_SETTINGCHANGE {
            refresh(); // the taskbar may have turned light or dark
        } else if BAR.with_borrow(|b| b.as_ref().is_some_and(|b| b.created == msg)) {
            ADDED.set(false);
            refresh();
        }
        DefSubclassProc(hwnd, msg, wp, lp)
    }

    fn light_taskbar() -> bool {
        let (mut value, mut size) = (0u32, 4u32);
        unsafe {
            RegGetValueW(
                HKEY_CURRENT_USER,
                w!(r"Software\Microsoft\Windows\CurrentVersion\Themes\Personalize"),
                w!("SystemUsesLightTheme"),
                RRF_RT_REG_DWORD,
                None,
                Some(&mut value as *mut u32 as _),
                Some(&mut size),
            )
            .is_ok()
                && value == 1
        }
    }

    fn draw(shade: u8) -> Result<Icons> {
        let bar = |x: f32, y: f32, from: f32, to: f32| x >= from && x <= to && (0.18..=0.82).contains(&y);
        // A triangle pointing right, from `from` to `to`.
        let arrow = |x: f32, y: f32, from: f32, to: f32| x >= from && x <= to && (y - 0.5).abs() <= 0.34 * (to - x) / (to - from);
        let next = |x: f32, y: f32| arrow(x, y, 0.14, 0.68) || bar(x, y, 0.72, 0.84);
        Ok(Icons {
            prev: icon(shade, |x, y| next(1.0 - x, y))?,
            play: icon(shade, |x, y| arrow(x, y, 0.24, 0.88))?,
            pause: icon(shade, |x, y| bar(x, y, 0.22, 0.41) || bar(x, y, 0.59, 0.78))?,
            next: icon(shade, next)?,
        })
    }

    /// An icon of one shade, with smooth edges from 8 x 8 samples per pixel.
    fn icon(shade: u8, inside: impl Fn(f32, f32) -> bool) -> Result<HICON> {
        const N: usize = 8;
        let size = unsafe { GetSystemMetrics(SM_CXSMICON) }.max(16) as usize;
        let mut bgra = Vec::with_capacity(size * size * 4);
        for i in 0..size * size {
            let at = |p: usize, s: usize| (p as f32 + (s as f32 + 0.5) / N as f32) / size as f32;
            let hits = (0..N * N).filter(|s| inside(at(i % size, s % N), at(i / size, s / N))).count();
            bgra.extend([shade, shade, shade, (hits * 255 / (N * N)) as u8]);
        }
        let mask = vec![0u8; size.div_ceil(16) * 2 * size];
        unsafe { CreateIcon(None, size as i32, size as i32, 1, 32, mask.as_ptr(), bgra.as_ptr()) }
    }

}

#[cfg(windows)]
pub use imp::{init, update};

#[cfg(not(windows))]
pub fn init(_app: &tauri::AppHandle) {}
#[cfg(not(windows))]
pub fn update(_has_track: bool, _playing: bool) {}
