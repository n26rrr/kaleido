//! After an update, asks Windows to redraw Kaleido's icon. The taskbar and desktop
//! keep the old picture otherwise, because the program's path hasn't changed.

use tauri::{AppHandle, Manager};

/// Once per version, on its first start.
pub fn after_update(app: &AppHandle) {
    let Ok(dir) = app.path().app_local_data_dir() else { return };
    let file = dir.join("icon-version");
    let version = app.package_info().version.to_string();
    if std::fs::read_to_string(&file).is_ok_and(|v| v == version) {
        return;
    }
    refresh(app);
    let _ = std::fs::write(&file, &version);
    crate::diag::log(app, "rust", &format!("asked Windows to redraw the icon for {version}"));
}

#[cfg(windows)]
fn refresh(app: &AppHandle) {
    use windows::core::HSTRING;
    use windows::Win32::UI::Shell::{SHChangeNotify, SHCNE_ASSOCCHANGED, SHCNE_UPDATEITEM, SHCNF_IDLIST, SHCNF_PATHW};

    let link = format!("{}.lnk", crate::APP_NAME);
    let mut paths: Vec<_> = std::env::current_exe().into_iter().collect();
    paths.extend(app.path().desktop_dir().map(|d| d.join(&link)));
    paths.extend(app.path().data_dir().map(|d| d.join(r"Microsoft\Windows\Start Menu\Programs").join(&link)));
    unsafe {
        for p in paths.iter().filter(|p| p.exists()) {
            let p = HSTRING::from(p.as_os_str());
            SHChangeNotify(SHCNE_UPDATEITEM, SHCNF_PATHW, Some(p.as_ptr() as _), None);
        }
        SHChangeNotify(SHCNE_ASSOCCHANGED, SHCNF_IDLIST, None, None);
    }
}

#[cfg(not(windows))]
fn refresh(_app: &AppHandle) {}
