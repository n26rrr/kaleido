//! Discord status: "Listening to …" on your profile. Off unless switched on in Settings.
//!
//! Talks to the Discord app on this PC through its local pipe; nothing goes over the
//! network from here. Messages are a 4-byte opcode, a 4-byte length and JSON.

use std::fs::{File, OpenOptions};
use std::io::{Read, Write};
use std::os::windows::io::AsRawHandle;
use std::sync::mpsc::{channel, Receiver, RecvTimeoutError, Sender};
use std::sync::Mutex;
use std::time::{Duration, Instant};

use serde::Deserialize;
use serde_json::{json, Value};
use tauri::{AppHandle, State};
use windows::Win32::Foundation::HANDLE;
use windows::Win32::System::Pipes::PeekNamedPipe;

/// Kaleido's own application at discord.com/developers. Not a secret: Discord shows it
/// to anyone who looks at the status.
const APP_ID: &str = "1581426834275311778";

/// The badge on the corner of the artwork. Discord fetches it by itself and remembers it
/// by its address, so every release uses its own: a new icon then shows up right away.
/// Test builds have no release yet and use the beta icon.
fn logo(identifier: &str) -> String {
    let icon = if identifier == "app.kaleido.desktop" {
        concat!("v", env!("CARGO_PKG_VERSION"), "/src-tauri/icons/icon.png")
    } else {
        "main/src-tauri/icons/beta/icon.png"
    };
    format!("https://raw.githubusercontent.com/n26rrr/kaleido/{icon}")
}
const DOWNLOAD: &str = "https://github.com/n26rrr/kaleido/releases/latest";

/// Discord takes five updates per 20 seconds.
const GAP: Duration = Duration::from_secs(4);
/// How often to look for Discord when it isn't running.
const RETRY: Duration = Duration::from_secs(15);
const ANSWER: Duration = Duration::from_secs(5);

const HANDSHAKE: u32 = 0;
const FRAME: u32 = 1;
const CLOSE: u32 = 2;
const PING: u32 = 3;
const PONG: u32 = 4;

/// The test build can use another ID and pipe, to try this without Discord.
fn test_value(name: &str) -> Option<String> {
    if cfg!(debug_assertions) { std::env::var(name).ok().filter(|v| !v.is_empty()) } else { None }
}
fn app_id() -> String {
    test_value("KALEIDO_DISCORD_APP").unwrap_or_else(|| APP_ID.into())
}
fn pipe_name() -> String {
    test_value("KALEIDO_DISCORD_PIPE").unwrap_or_else(|| "discord-ipc-".into())
}

#[derive(Debug, Clone, PartialEq, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct Presence {
    title: String,
    artist: String,
    #[serde(default)]
    album: String,
    #[serde(default)]
    thumb: String,
    /// When the song started and will end, in milliseconds; 0 when unknown.
    #[serde(default)]
    start: u64,
    #[serde(default)]
    end: u64,
}

#[derive(Default)]
pub struct Discord(Mutex<Option<Sender<Option<Presence>>>>);

#[tauri::command]
pub fn discord_available() -> bool {
    !app_id().is_empty()
}

/// What to show, or nothing to clear it.
#[tauri::command]
pub fn discord_update(app: AppHandle, discord: State<'_, Discord>, presence: Option<Presence>) {
    let mut tx = discord.0.lock().unwrap();
    if tx.is_none() {
        // Never used: no reason to start looking for Discord.
        if presence.is_none() || !discord_available() {
            return;
        }
        let (send, receive) = channel();
        std::thread::spawn(move || run(app, receive));
        *tx = Some(send);
    }
    if let Some(tx) = tx.as_ref() {
        let _ = tx.send(presence);
    }
}

fn run(app: AppHandle, updates: Receiver<Option<Presence>>) {
    let logo = logo(&app.config().identifier);
    let mut want: Option<Presence> = None;
    let mut shown: Option<Presence> = None;
    let mut pipe: Option<File> = None;
    let mut last = Instant::now() - GAP;
    loop {
        // With nothing left to do, wait for news. Otherwise try again in a while.
        let news = if want == shown { updates.recv().map_err(|_| RecvTimeoutError::Disconnected) } else { updates.recv_timeout(RETRY) };
        match news {
            Ok(p) => want = p,
            Err(RecvTimeoutError::Timeout) => {}
            Err(RecvTimeoutError::Disconnected) => return,
        }
        // Skipping through songs: only the last one counts.
        std::thread::sleep(GAP.saturating_sub(last.elapsed()));
        while let Ok(p) = updates.try_recv() {
            want = p;
        }
        if pipe.is_none() {
            shown = None;
            if want.is_none() {
                continue;
            }
            pipe = connect();
            if pipe.is_some() {
                crate::diag::log(&app, "rust", "discord: connected");
            }
        }
        let Some(p) = pipe.as_mut() else { continue };
        last = Instant::now();
        match ask(p, FRAME, &activity(want.as_ref(), &logo)) {
            Ok(answer) => {
                if answer["evt"] == "ERROR" {
                    crate::diag::log(&app, "rust", &format!("discord: {}", answer["data"]["message"]));
                }
                shown = want.clone();
                if want.is_none() {
                    pipe = None;
                }
            }
            Err(_) => {
                crate::diag::log(&app, "rust", "discord: connection lost");
                pipe = None;
                shown = None;
            }
        }
    }
}

fn connect() -> Option<File> {
    let name = pipe_name();
    (0..10).find_map(|i| {
        let mut pipe = OpenOptions::new().read(true).write(true).open(format!(r"\\.\pipe\{name}{i}")).ok()?;
        let hello = ask(&mut pipe, HANDSHAKE, &json!({ "v": 1, "client_id": app_id() })).ok()?;
        (hello["evt"] == "READY").then_some(pipe)
    })
}

/// Sends a message and waits for the answer to it.
fn ask(pipe: &mut File, op: u32, message: &Value) -> std::io::Result<Value> {
    send(pipe, op, message.to_string().as_bytes())?;
    let until = Instant::now() + ANSWER;
    loop {
        let mut head = [0u8; 8];
        wait_for(pipe, 8, until)?;
        pipe.read_exact(&mut head)?;
        let op = u32::from_le_bytes(head[..4].try_into().unwrap());
        let len = u32::from_le_bytes(head[4..].try_into().unwrap());
        if len > 1 << 20 {
            return Err(std::io::ErrorKind::InvalidData.into());
        }
        let mut body = vec![0u8; len as usize];
        wait_for(pipe, len, until)?;
        pipe.read_exact(&mut body)?;
        match op {
            PING => send(pipe, PONG, &body)?,
            CLOSE => return Err(std::io::ErrorKind::ConnectionAborted.into()),
            _ => return serde_json::from_slice(&body).map_err(Into::into),
        }
    }
}

fn send(pipe: &mut File, op: u32, body: &[u8]) -> std::io::Result<()> {
    let mut m = Vec::with_capacity(8 + body.len());
    m.extend_from_slice(&op.to_le_bytes());
    m.extend_from_slice(&(body.len() as u32).to_le_bytes());
    m.extend_from_slice(body);
    pipe.write_all(&m)
}

/// Reading a pipe blocks for as long as the other side likes, so look first.
fn wait_for(pipe: &File, bytes: u32, until: Instant) -> std::io::Result<()> {
    loop {
        let mut ready = 0u32;
        unsafe { PeekNamedPipe(HANDLE(pipe.as_raw_handle()), None, 0, None, Some(&mut ready), None) }?;
        if ready >= bytes {
            return Ok(());
        }
        if Instant::now() > until {
            return Err(std::io::ErrorKind::TimedOut.into());
        }
        std::thread::sleep(Duration::from_millis(25));
    }
}

/// Discord wants 2 to 128 characters.
fn fit(s: &str) -> Option<String> {
    let s = s.trim();
    match s.chars().count() {
        0 => None,
        1 => Some(format!("{s}\u{200b}")),
        2..=128 => Some(s.into()),
        _ => Some(s.chars().take(127).chain(['…']).collect()),
    }
}

fn activity(p: Option<&Presence>, logo: &str) -> Value {
    let activity = p.map(|p| {
        let mut a = json!({
            "type": 2, // Listening
            "status_display_type": 2, // the member list shows the song, not "Kaleido"
            "instance": false,
            "assets": { "small_image": logo, "small_text": "Kaleido" },
            "buttons": [{ "label": "Download Kaleido", "url": DOWNLOAD }],
        });
        if let Some(title) = fit(&p.title) {
            a["details"] = title.into();
        }
        if let Some(artist) = fit(&p.artist) {
            a["state"] = artist.into();
        }
        if p.start > 0 {
            a["timestamps"] = json!({ "start": p.start });
            if p.end > p.start {
                a["timestamps"]["end"] = p.end.into();
            }
        }
        if p.thumb.starts_with("https://") && p.thumb.len() <= 256 {
            a["assets"]["large_image"] = p.thumb.as_str().into();
            if let Some(album) = fit(&p.album) {
                a["assets"]["large_text"] = album.into();
            }
        } else {
            a["assets"] = json!({ "large_image": logo, "large_text": "Kaleido" });
        }
        a
    });
    let nonce = std::time::SystemTime::now().duration_since(std::time::UNIX_EPOCH).map(|d| d.as_nanos()).unwrap_or(0);
    json!({ "cmd": "SET_ACTIVITY", "args": { "pid": std::process::id(), "activity": activity }, "nonce": nonce.to_string() })
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn icon_belongs_to_the_release() {
        let published = logo("app.kaleido.desktop");
        assert!(published.contains(&format!("/v{}/", env!("CARGO_PKG_VERSION"))), "{published}");
        assert!(logo("app.kaleido.dev").ends_with("icons/beta/icon.png"));
        let song = Presence { title: "Song".into(), artist: "Artist".into(), album: String::new(), thumb: "https://example.com/a.jpg".into(), start: 0, end: 0 };
        assert_eq!(activity(Some(&song), &published)["args"]["activity"]["assets"]["small_image"], published);
    }
}
