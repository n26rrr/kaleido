fn main() {
    // Declaring the app commands generates `allow-<command>` permissions, so the
    // capability files can grant each one to exactly one window/origin.
    tauri_build::try_build(tauri_build::Attributes::new().app_manifest(
        tauri_build::AppManifest::new().commands(&[
            // both windows
            "diag_log",
            // UI window
            "get_user_css",
            "now_playing",
            "update_check",
            "update_install",
            "engine_call",
            "engine_status",
            "engine_show_login",
            "engine_show_ad",
            "engine_reload",
            "engine_show_window",
            // engine window (music.youtube.com)
            "engine_ad_done",
            "engine_ready",
            "engine_reply",
            "engine_state",
        ]),
    ))
    .expect("failed to run tauri-build");
}
