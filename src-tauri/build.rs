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
            "discord_available",
            "discord_update",
            "cast_devices",
            "cast_connect",
            "cast_volume",
            "cast_stop",
            "update_check",
            "update_install",
            "set_close_to_tray",
            "autostart_get",
            "autostart_set",
            "open_place",
            "win_close",
            "mini_show",
            "mini_hide",
            "video_show",
            "video_hide",
            "engine_sign_out",
            "engine_call",
            "engine_status",
            "engine_show_login",
            "engine_show_ad",
            "engine_hide_ad",
            "engine_place",
            "engine_reload",
            "engine_show_window",
            // engine window (music.youtube.com)
            "engine_ad_done",
            "engine_ready",
            "engine_reply",
            "engine_state",
            "engine_video_input",
            "engine_video_menu",
        ]),
    ))
    .expect("failed to run tauri-build");
}
