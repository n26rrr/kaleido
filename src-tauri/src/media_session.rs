//! Windows media integration under Kaleido's own name.
//!
//! WebView2's built-in media session is switched off (see `BROWSER_ARGS`), because
//! Windows would label it "Microsoft Edge WebView2". Instead Kaleido registers its
//! own System Media Transport Controls on the main window, so the volume flyout,
//! lock screen and media keys show Kaleido with the song, artist and artwork.
//!
//! The audio itself still comes out of a WebView2 helper process, so its entry in
//! the volume mixer is renamed to Kaleido too (best effort; Windows may refuse).

use tauri::{AppHandle, Manager};

use crate::player::{self, Action, Track};

/// Passed to every WebView2 in the app (they must all match). Keeps Tauri's own
/// defaults and adds HardwareMediaKeyHandling, which is WebView2's media session.
pub const BROWSER_ARGS: &str =
    "--disable-features=msWebOOUI,msPdfOOUI,msSmartScreenProtection,HardwareMediaKeyHandling";

#[cfg(windows)]
mod imp {
    use std::collections::HashMap;
    use std::sync::atomic::{AtomicBool, Ordering};
    use std::sync::{Arc, Mutex};
    use std::thread::JoinHandle;
    use std::time::Duration;

    use windows::core::{Interface, HSTRING, PCWSTR};
    use windows::Foundation::{TypedEventHandler, Uri};
    use windows::Media::{
        MediaPlaybackStatus, MediaPlaybackType, SystemMediaTransportControls,
        SystemMediaTransportControlsButton, SystemMediaTransportControlsButtonPressedEventArgs,
    };
    use windows::Storage::Streams::RandomAccessStreamReference;
    use windows::Win32::Foundation::{CloseHandle, HWND};
    use windows::Win32::Media::Audio::{
        eConsole, eRender, IAudioSessionControl2, IAudioSessionManager2, IMMDeviceEnumerator,
        MMDeviceEnumerator,
    };
    use windows::Win32::System::Com::{
        CoCreateInstance, CoInitializeEx, CoTaskMemFree, CLSCTX_ALL, COINIT_MULTITHREADED,
    };
    use windows::Win32::System::Diagnostics::ToolHelp::{
        CreateToolhelp32Snapshot, Process32FirstW, Process32NextW, PROCESSENTRY32W,
        TH32CS_SNAPPROCESS,
    };
    use windows::Win32::System::WinRT::{ISystemMediaTransportControlsInterop, RoGetActivationFactory};

    use super::*;

    pub struct State {
        smtc: Mutex<Option<SystemMediaTransportControls>>,
        last_thumb: Mutex<String>,
        playing: Arc<AtomicBool>,
        audio_watcher: JoinHandle<()>,
    }

    pub fn init(app: &AppHandle) -> bool {
        let playing = Arc::new(AtomicBool::new(false));
        let state = State {
            smtc: Mutex::new(None),
            last_thumb: Mutex::new(String::new()),
            audio_watcher: watch_audio_sessions(app.clone(), playing.clone()),
            playing,
        };
        let ok = match create(app) {
            Ok(smtc) => {
                *state.smtc.lock().unwrap() = Some(smtc);
                crate::diag::log(app, "rust", "media controls registered as Kaleido");
                true
            }
            Err(e) => {
                crate::diag::log(app, "rust", &format!("media controls unavailable: {e}"));
                false
            }
        };
        app.manage(state);
        ok
    }

    fn create(app: &AppHandle) -> windows::core::Result<SystemMediaTransportControls> {
        let win = app.get_webview_window(crate::UI).ok_or_else(|| windows::core::Error::from_hresult(windows::Win32::Foundation::E_FAIL))?;
        let hwnd = win.hwnd().map_err(|_| windows::core::Error::from_hresult(windows::Win32::Foundation::E_FAIL))?;
        let hwnd = HWND(hwnd.0 as _);
        let interop: ISystemMediaTransportControlsInterop =
            unsafe { RoGetActivationFactory(&HSTRING::from("Windows.Media.SystemMediaTransportControls"))? };
        let smtc: SystemMediaTransportControls = unsafe { interop.GetForWindow(hwnd)? };
        smtc.SetIsEnabled(true)?;
        smtc.SetIsPlayEnabled(true)?;
        smtc.SetIsPauseEnabled(true)?;
        smtc.SetIsNextEnabled(true)?;
        smtc.SetIsPreviousEnabled(true)?;
        smtc.SetPlaybackStatus(MediaPlaybackStatus::Closed)?;
        let handle = app.clone();
        smtc.ButtonPressed(&TypedEventHandler::<SystemMediaTransportControls, SystemMediaTransportControlsButtonPressedEventArgs>::new(
            move |_, args| {
                if let Ok(args) = args.ok() {
                    let action = match args.Button()? {
                        SystemMediaTransportControlsButton::Play
                        | SystemMediaTransportControlsButton::Pause => Some(Action::PlayPause),
                        SystemMediaTransportControlsButton::Next => Some(Action::Next),
                        SystemMediaTransportControlsButton::Previous => Some(Action::Prev),
                        _ => None,
                    };
                    if let Some(a) = action {
                        player::send(&handle, a);
                    }
                }
                Ok(())
            },
        ))?;
        Ok(smtc)
    }

    pub fn update(app: &AppHandle, track: &Track) {
        let Some(state) = app.try_state::<State>() else { return };
        state.playing.store(track.playing, Ordering::Relaxed);
        state.audio_watcher.thread().unpark();
        let guard = state.smtc.lock().unwrap();
        let Some(smtc) = guard.as_ref() else { return };
        let result = (|| -> windows::core::Result<()> {
            if track.title.is_empty() {
                smtc.SetPlaybackStatus(MediaPlaybackStatus::Closed)?;
                return Ok(());
            }
            smtc.SetPlaybackStatus(if track.playing { MediaPlaybackStatus::Playing } else { MediaPlaybackStatus::Paused })?;
            let du = smtc.DisplayUpdater()?;
            du.SetType(MediaPlaybackType::Music)?;
            let mp = du.MusicProperties()?;
            mp.SetTitle(&HSTRING::from(track.title.as_str()))?;
            mp.SetArtist(&HSTRING::from(track.artist.as_str()))?;
            mp.SetAlbumTitle(&HSTRING::from(track.album.as_str()))?;
            let mut last = state.last_thumb.lock().unwrap();
            if !track.thumb.is_empty() && *last != track.thumb {
                let uri = Uri::CreateUri(&HSTRING::from(track.thumb.as_str()))?;
                du.SetThumbnail(&RandomAccessStreamReference::CreateFromUri(&uri)?)?;
                *last = track.thumb.clone();
            }
            du.Update()
        })();
        if let Err(e) = result {
            crate::diag::log(app, "rust", &format!("media controls update failed: {e}"));
        }
    }

    /// Process ids of everything started by this process (WebView2 and its helpers).
    fn our_process_tree() -> Vec<u32> {
        let me = std::process::id();
        let mut parent = HashMap::new();
        unsafe {
            let Ok(snap) = CreateToolhelp32Snapshot(TH32CS_SNAPPROCESS, 0) else { return vec![] };
            let mut e = PROCESSENTRY32W { dwSize: std::mem::size_of::<PROCESSENTRY32W>() as u32, ..Default::default() };
            if Process32FirstW(snap, &mut e).is_ok() {
                loop {
                    parent.insert(e.th32ProcessID, e.th32ParentProcessID);
                    if Process32NextW(snap, &mut e).is_err() {
                        break;
                    }
                }
            }
            let _ = CloseHandle(snap);
        }
        parent
            .keys()
            .copied()
            .filter(|&pid| {
                let mut p = pid;
                for _ in 0..8 {
                    match parent.get(&p) {
                        Some(&pp) if pp == me => return true,
                        Some(&pp) if pp != 0 && pp != p => p = pp,
                        _ => return false,
                    }
                }
                false
            })
            .collect()
    }

    /// Names our sound "Kaleido" in the volume mixer for as long as music plays.
    ///
    /// Windows starts a new, unnamed entry ("Microsoft Edge WebView2") whenever the
    /// sound starts: late on a slow connection, after a long pause, or on another
    /// output device. So this looks often until it finds the entry, then keeps an eye on it.
    fn watch_audio_sessions(app: AppHandle, playing: Arc<AtomicBool>) -> JoinHandle<()> {
        std::thread::spawn(move || {
            unsafe {
                let _ = CoInitializeEx(None, COINIT_MULTITHREADED);
            }
            let mut last = String::new();
            loop {
                if !playing.load(Ordering::Relaxed) {
                    std::thread::park();
                    continue;
                }
                let (wait, report) = match brand_audio_sessions() {
                    Ok(Found::Nothing) => (400, None),
                    Ok(Found::Named) => (3000, None),
                    Ok(Found::Renamed(r)) => (3000, Some(format!("audio session branding: {r}"))),
                    Err(e) => (3000, Some(format!("audio session branding failed: {e}"))),
                };
                if let Some(msg) = report.filter(|m| *m != last) {
                    crate::diag::log(&app, "rust", &msg);
                    last = msg;
                }
                std::thread::park_timeout(Duration::from_millis(wait));
            }
        })
    }

    enum Found {
        Nothing,
        Named,
        Renamed(String),
    }

    fn brand_audio_sessions() -> windows::core::Result<Found> {
        let mut ours = None;
        let mut named = false;
        let mut renamed = Vec::new();
        unsafe {
            let en: IMMDeviceEnumerator = CoCreateInstance(&MMDeviceEnumerator, None, CLSCTX_ALL)?;
            let dev = en.GetDefaultAudioEndpoint(eRender, eConsole)?;
            let mgr: IAudioSessionManager2 = dev.Activate(CLSCTX_ALL, None)?;
            let list = mgr.GetSessionEnumerator()?;
            let name = HSTRING::from(crate::APP_NAME);
            for i in 0..list.GetCount()? {
                let s = list.GetSession(i)?;
                let pid = s.cast::<IAudioSessionControl2>()?.GetProcessId().unwrap_or(0);
                if pid == 0 || !ours.get_or_insert_with(our_process_tree).contains(&pid) {
                    continue;
                }
                let current = s.GetDisplayName().map(|p| {
                    let v = p.to_string().unwrap_or_default();
                    CoTaskMemFree(Some(p.0 as _));
                    v
                });
                if current.is_ok_and(|c| c == crate::APP_NAME) {
                    named = true;
                    continue;
                }
                let exe = std::env::current_exe().map(|p| p.display().to_string()).unwrap_or_default();
                let icon = HSTRING::from(format!("{exe},0"));
                let set = s.SetDisplayName(PCWSTR(name.as_ptr()), std::ptr::null());
                let _ = s.SetIconPath(PCWSTR(icon.as_ptr()), std::ptr::null());
                renamed.push(format!("pid {pid}: {set:?}"));
            }
        }
        Ok(if !renamed.is_empty() {
            Found::Renamed(renamed.join("; "))
        } else if named {
            Found::Named
        } else {
            Found::Nothing
        })
    }
}

#[cfg(windows)]
pub use imp::{init, update};

#[cfg(not(windows))]
pub fn init(_app: &AppHandle) -> bool {
    false
}
#[cfg(not(windows))]
pub fn update(_app: &AppHandle, _track: &Track) {}
