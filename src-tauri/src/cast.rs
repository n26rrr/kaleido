//! Google Cast: finds speakers and TVs on your network and opens YouTube Music on one.
//!
//! This half talks to the device itself: start YouTube Music there, set the volume,
//! notice when it goes away. YouTube Music on the device then fetches the music by
//! itself; which song to play goes through YouTube (see the lounge in engine.js).

use std::collections::HashMap;
use std::io::{ErrorKind, Read, Write};
use std::net::{IpAddr, Ipv4Addr, SocketAddr, TcpStream, ToSocketAddrs, UdpSocket};
use std::sync::mpsc::{channel, Receiver, Sender, TryRecvError};
use std::sync::Mutex;
use std::time::{Duration, Instant};

use native_tls::{TlsConnector, TlsStream};
use serde::Serialize;
use serde_json::{json, Value};
use socket2::{Domain, Socket, Type};
use tauri::{AppHandle, Emitter, State};

use crate::UI;

/// YouTube Music as phones open it, as its website opens it, and plain YouTube: the
/// first one a device has is used. All three are controlled the same way.
const APPS: [&str; 3] = ["2DB7CC49", "0F5096E8", "233637DE"];

const CONNECTION: &str = "urn:x-cast:com.google.cast.tp.connection";
const HEARTBEAT: &str = "urn:x-cast:com.google.cast.tp.heartbeat";
const RECEIVER: &str = "urn:x-cast:com.google.cast.receiver";
const YOUTUBE: &str = "urn:x-cast:com.google.youtube.mdx";
const PLATFORM: &str = "receiver-0";

const LISTEN: Duration = Duration::from_millis(2800);
const PING: Duration = Duration::from_secs(5);
const SILENCE: Duration = Duration::from_secs(16);

#[derive(Debug, Clone, PartialEq, Serialize)]
pub struct Device {
    id: String,
    name: String,
    model: String,
    /// Has a screen.
    video: bool,
    /// Several speakers playing together.
    group: bool,
    #[serde(skip)]
    address: SocketAddr,
}

#[derive(Debug, Clone, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct Session {
    /// YouTube's own name for this device, for the lounge.
    screen_id: String,
    volume: u32,
}

enum Order {
    Volume(u32),
    /// Hang up, with the music stopped or left to whoever took it over.
    Stop { music: bool, done: Sender<()> },
}

#[derive(Default)]
pub struct Cast {
    found: Mutex<HashMap<String, Device>>,
    link: Mutex<Option<Sender<Order>>>,
}

// ---------------- called by the UI ----------------

/// Looks around the network for a few seconds.
#[tauri::command(async)]
pub fn cast_devices(cast: State<'_, Cast>) -> Vec<Device> {
    let mut list = test_device().map(|d| vec![d]).unwrap_or_else(discover);
    list.sort_by_key(|d| d.name.to_lowercase());
    let mut found = cast.found.lock().unwrap();
    for d in &list {
        found.insert(d.id.clone(), d.clone());
    }
    list
}

/// Opens YouTube Music on a device found earlier.
#[tauri::command(async)]
pub fn cast_connect(app: AppHandle, cast: State<'_, Cast>, id: String) -> Result<Session, String> {
    let device = cast.found.lock().unwrap().get(&id).cloned().ok_or("That device isn't there any more")?;
    hang_up(&cast);
    let (mut link, session, running) = open(&device).map_err(|e| {
        crate::diag::log(&app, "rust", &format!("cast: couldn't connect: {e}"));
        e
    })?;
    crate::diag::log(&app, "rust", &format!("cast: connected to a {}", device.model));
    let (tx, rx) = channel();
    *cast.link.lock().unwrap() = Some(tx);
    std::thread::spawn(move || {
        if let Err(why) = keep(&app, &mut link, &running, &rx) {
            crate::diag::log(&app, "rust", &format!("cast: over ({why})"));
            let _ = app.emit_to(UI, "cast://gone", ());
        }
    });
    Ok(session)
}

#[tauri::command]
pub fn cast_volume(cast: State<'_, Cast>, v: u32) {
    if let Some(tx) = cast.link.lock().unwrap().as_ref() {
        let _ = tx.send(Order::Volume(v.min(100)));
    }
}

/// Closes the connection, and stops the music there too if asked.
#[tauri::command(async)]
pub fn cast_stop(cast: State<'_, Cast>, music: bool) {
    end(&cast, music);
}

/// Also when Kaleido quits: without it, the queue has nobody to carry it on.
pub fn hang_up(cast: &Cast) {
    end(cast, true);
}

fn end(cast: &Cast, music: bool) {
    let link = cast.link.lock().unwrap().take();
    if let Some(tx) = link {
        let (done, wait) = channel();
        if tx.send(Order::Stop { music, done }).is_ok() {
            let _ = wait.recv_timeout(Duration::from_millis(1500));
        }
    }
}

// ---------------- finding devices (mDNS) ----------------

/// The test build can use a pretend device: `KALEIDO_CAST=127.0.0.1:8009`.
fn test_device() -> Option<Device> {
    if !cfg!(debug_assertions) {
        return None;
    }
    let address = std::env::var("KALEIDO_CAST").ok()?.parse().ok()?;
    Some(Device { id: "test".into(), name: "Pretend speaker".into(), model: "Test".into(), video: false, group: false, address })
}

/// Asks "who does Google Cast here?" on every network this PC is on.
fn discover() -> Vec<Device> {
    let sockets: Vec<UdpSocket> = local_addresses().into_iter().filter_map(|ip| ask_around(ip).ok()).collect();
    let until = Instant::now() + LISTEN;
    let mut again = Some(Instant::now() + Duration::from_millis(900));
    let mut found: HashMap<String, Device> = HashMap::new();
    let mut buf = [0u8; 9000];
    while Instant::now() < until && !sockets.is_empty() {
        for s in &sockets {
            while let Ok((n, from)) = s.recv_from(&mut buf) {
                if let Some(d) = read_answer(&buf[..n], from.ip()) {
                    found.insert(d.id.clone(), d);
                }
            }
        }
        // Packets like these do get lost on Wi-Fi.
        if again.is_some_and(|t| Instant::now() > t) {
            again = None;
            for s in &sockets {
                let _ = send_question(s);
            }
        }
        std::thread::sleep(Duration::from_millis(40));
    }
    found.into_values().collect()
}

fn local_addresses() -> Vec<Ipv4Addr> {
    // Windows answers its own computer name with the address of every network card.
    let name = std::env::var("COMPUTERNAME").unwrap_or_default();
    let mut all: Vec<Ipv4Addr> = (name.as_str(), 0)
        .to_socket_addrs()
        .map(|a| a.filter_map(|a| if let IpAddr::V4(ip) = a.ip() { Some(ip) } else { None }).filter(|ip| !ip.is_loopback()).collect())
        .unwrap_or_default();
    all.dedup();
    if all.is_empty() {
        all.push(Ipv4Addr::UNSPECIFIED);
    }
    all
}

fn ask_around(ip: Ipv4Addr) -> std::io::Result<UdpSocket> {
    let s = Socket::new(Domain::IPV4, Type::DGRAM, None)?;
    s.bind(&SocketAddr::from((ip, 0)).into())?;
    s.set_multicast_if_v4(&ip)?;
    s.set_nonblocking(true)?;
    let s: UdpSocket = s.into();
    send_question(&s)?;
    Ok(s)
}

fn send_question(s: &UdpSocket) -> std::io::Result<usize> {
    let mut q = vec![0, 0, 0, 0, 0, 1, 0, 0, 0, 0, 0, 0];
    for part in ["_googlecast", "_tcp", "local"] {
        q.push(part.len() as u8);
        q.extend_from_slice(part.as_bytes());
    }
    // PTR, and "answer just me" (the top bit of the class).
    q.extend_from_slice(&[0, 0, 12, 0x80, 1]);
    s.send_to(&q, (Ipv4Addr::new(224, 0, 0, 251), 5353))
}

fn u16_at(b: &[u8], i: usize) -> Option<usize> {
    Some(u16::from_be_bytes([*b.get(i)?, *b.get(i + 1)?]) as usize)
}

/// Where a DNS name ends. The names themselves aren't needed.
fn skip_name(b: &[u8], mut i: usize) -> Option<usize> {
    loop {
        match *b.get(i)? as usize {
            0 => return Some(i + 1),
            n if n >= 0xc0 => return Some(i + 2), // points to an earlier name
            n if n < 0x40 => i += n + 1,
            _ => return None,
        }
    }
}

/// One device's answer. It comes from the network, so nothing in it is taken for granted.
fn read_answer(b: &[u8], from: IpAddr) -> Option<Device> {
    let questions = u16_at(b, 4)?;
    let records = u16_at(b, 6)? + u16_at(b, 8)? + u16_at(b, 10)?;
    let mut i = 12;
    for _ in 0..questions {
        i = skip_name(b, i)? + 4;
    }
    let (mut port, mut info) = (None, HashMap::new());
    for _ in 0..records {
        i = skip_name(b, i)?;
        let (kind, len) = (u16_at(b, i)?, u16_at(b, i + 8)?);
        let data = b.get(i + 10..i + 10 + len)?;
        i += 10 + len;
        match kind {
            33 => port = u16_at(data, 4),
            16 => {
                let mut rest = data;
                while let Some((&n, more)) = rest.split_first() {
                    let entry = more.get(..n as usize)?;
                    rest = &more[n as usize..];
                    if let Some((k, v)) = String::from_utf8_lossy(entry).split_once('=') {
                        info.insert(k.to_string(), v.to_string());
                    }
                }
            }
            _ => {}
        }
    }
    let can: u32 = info.get("ca").and_then(|c| c.parse().ok()).unwrap_or(5);
    if can & 4 == 0 {
        return None; // makes no sound
    }
    let name: String = info.remove("fn")?.chars().filter(|c| !c.is_control()).take(80).collect();
    Some(Device {
        id: info.remove("id")?,
        name,
        model: info.remove("md").unwrap_or_default(),
        video: can & 1 != 0,
        group: can & 32 != 0,
        address: SocketAddr::new(from, port? as u16),
    })
}

// ---------------- talking to one ----------------

struct Link {
    tls: TlsStream<TcpStream>,
    got: Vec<u8>,
    requests: u32,
}

/// YouTube Music, running on the device.
struct Running {
    session: String,
    transport: String,
}

struct Message {
    from: String,
    kind: String,
    body: Value,
}

impl Link {
    fn open(address: SocketAddr) -> Result<Self, String> {
        let tcp = TcpStream::connect_timeout(&address, Duration::from_secs(5)).map_err(|_| "It isn't answering".to_string())?;
        let wait = Some(Duration::from_secs(5));
        let _ = (tcp.set_read_timeout(wait), tcp.set_write_timeout(wait), tcp.set_nodelay(true));
        // Cast devices sign their own certificates, so there's nothing to check them
        // against. Nothing private goes over this: only "open YouTube Music" and the volume.
        let tls = TlsConnector::builder()
            .danger_accept_invalid_certs(true)
            .danger_accept_invalid_hostnames(true)
            .build()
            .map_err(|e| e.to_string())?
            .connect("cast", tcp)
            .map_err(|_| "It didn't accept the connection".to_string())?;
        tls.get_ref().set_nonblocking(true).map_err(|e| e.to_string())?;
        Ok(Self { tls, got: Vec::new(), requests: 0 })
    }

    fn send(&mut self, to: &str, channel: &str, mut body: Value) -> Result<(), String> {
        if channel == RECEIVER {
            self.requests += 1;
            body["requestId"] = self.requests.into();
        }
        let m = encode(to, channel, &body.to_string());
        let (mut at, until) = (0, Instant::now() + Duration::from_secs(4));
        while at < m.len() {
            match self.tls.write(&m[at..]) {
                Ok(0) => return Err("closed".into()),
                Ok(n) => at += n,
                Err(e) if waiting(&e) && Instant::now() < until => std::thread::sleep(Duration::from_millis(10)),
                Err(e) => return Err(e.to_string()),
            }
        }
        Ok(())
    }

    /// The next message, if one has arrived. Answers pings by itself.
    fn next(&mut self) -> Result<Option<Message>, String> {
        let mut buf = [0u8; 4096];
        loop {
            if let Some((from, channel, text)) = take(&mut self.got)? {
                let body: Value = serde_json::from_str(&text).unwrap_or_default();
                let kind = body["type"].as_str().or(body["responseType"].as_str()).unwrap_or_default().to_string();
                if channel == HEARTBEAT && kind == "PING" {
                    self.send(&from, HEARTBEAT, json!({ "type": "PONG" }))?;
                    continue;
                }
                return Ok(Some(Message { from, kind, body }));
            }
            match self.tls.read(&mut buf) {
                Ok(0) => return Err("closed".into()),
                Ok(n) => self.got.extend_from_slice(&buf[..n]),
                Err(e) if waiting(&e) => return Ok(None),
                Err(e) => return Err(e.to_string()),
            }
        }
    }

    /// Waits for a message that `pick` can use.
    fn wait<T>(&mut self, time: Duration, mut pick: impl FnMut(&Message) -> Result<Option<T>, String>) -> Result<Option<T>, String> {
        let until = Instant::now() + time;
        while Instant::now() < until {
            match self.next()? {
                Some(m) => {
                    if let Some(v) = pick(&m)? {
                        return Ok(Some(v));
                    }
                }
                None => std::thread::sleep(Duration::from_millis(30)),
            }
        }
        Ok(None)
    }
}

fn waiting(e: &std::io::Error) -> bool {
    matches!(e.kind(), ErrorKind::WouldBlock | ErrorKind::TimedOut | ErrorKind::Interrupted)
}

/// A CastMessage (protobuf): version, from, to, channel, "it's text", the text.
fn encode(to: &str, channel: &str, text: &str) -> Vec<u8> {
    let mut m = vec![0x08, 0];
    for (tag, s) in [(0x12, "sender-0"), (0x1a, to), (0x22, channel)] {
        field(&mut m, tag, s);
    }
    m.extend_from_slice(&[0x28, 0]);
    field(&mut m, 0x32, text);
    let mut out = (m.len() as u32).to_be_bytes().to_vec();
    out.append(&mut m);
    out
}

fn field(m: &mut Vec<u8>, tag: u8, s: &str) {
    m.push(tag);
    let mut n = s.len();
    while n > 127 {
        m.push((n & 127) as u8 | 128);
        n >>= 7;
    }
    m.push(n as u8);
    m.extend_from_slice(s.as_bytes());
}

/// Takes one whole message (from, channel, text) off the front, if it's all there.
fn take(got: &mut Vec<u8>) -> Result<Option<(String, String, String)>, String> {
    let Some(head) = got.get(..4) else { return Ok(None) };
    let len = u32::from_be_bytes(head.try_into().unwrap()) as usize;
    if len > 1 << 17 {
        return Err("message too long".into());
    }
    if got.len() < 4 + len {
        return Ok(None);
    }
    let m: Vec<u8> = got.drain(..4 + len).skip(4).collect();
    let read = || {
        let mut texts: [String; 7] = Default::default();
        let mut i = 0;
        let number = |i: &mut usize| {
            let (mut n, mut shift) = (0usize, 0);
            loop {
                let b = *m.get(*i)?;
                *i += 1;
                n |= ((b & 127) as usize) << shift;
                shift += 7;
                if b & 128 == 0 {
                    return Some(n);
                }
                if shift > 28 {
                    return None;
                }
            }
        };
        while i < m.len() {
            let tag = number(&mut i)?;
            let n = number(&mut i)?;
            match tag & 7 {
                0 => {}
                2 => {
                    let s = m.get(i..i + n)?;
                    i += n;
                    if let Some(t) = texts.get_mut(tag >> 3) {
                        *t = String::from_utf8_lossy(s).into_owned();
                    }
                }
                _ => return None,
            }
        }
        let [_, _, from, _, channel, _, text] = texts;
        Some((from, channel, text))
    };
    read().map(Some).ok_or_else(|| "unreadable message".into())
}

/// The device's volume in percent; 0 when muted.
fn volume_in(status: &Value) -> Option<u32> {
    let v = &status["volume"];
    let level = v["level"].as_f64()?;
    Some(if v["muted"] == true { 0 } else { (level * 100.0).round() as u32 })
}

fn running_in(status: &Value, app: &str) -> Option<Running> {
    let a = status["applications"].as_array()?.iter().find(|a| a["appId"] == app)?;
    Some(Running { session: a["sessionId"].as_str()?.into(), transport: a["transportId"].as_str()?.into() })
}

/// Connects, starts YouTube Music there and asks it for its screen ID.
fn open(device: &Device) -> Result<(Link, Session, Running), String> {
    let mut link = Link::open(device.address)?;
    link.send(PLATFORM, CONNECTION, json!({ "type": "CONNECT" }))?;
    link.send(PLATFORM, RECEIVER, json!({ "type": "GET_APP_AVAILABILITY", "appId": APPS }))?;
    let app = link
        .wait(Duration::from_secs(6), |m| {
            Ok(m.body["availability"].as_object().map(|a| APPS.into_iter().find(|id| a.get(*id).is_some_and(|v| v == "APP_AVAILABLE"))))
        })?
        .ok_or("It isn't answering")?
        .ok_or("YouTube Music isn't available on this device")?;

    link.send(PLATFORM, RECEIVER, json!({ "type": "LAUNCH", "appId": app }))?;
    let mut volume = 50;
    let running = link
        .wait(Duration::from_secs(20), |m| {
            if m.kind == "LAUNCH_ERROR" {
                return Err("YouTube Music didn't start on it".into());
            }
            let status = &m.body["status"];
            volume = volume_in(status).unwrap_or(volume);
            Ok(running_in(status, app))
        })?
        .ok_or("YouTube Music didn't start on it")?;

    link.send(&running.transport, CONNECTION, json!({ "type": "CONNECT" }))?;
    // It only answers once it has loaded.
    for _ in 0..8 {
        link.send(&running.transport, YOUTUBE, json!({ "type": "getMdxSessionStatus" }))?;
        let screen = link.wait(Duration::from_millis(2500), |m| {
            volume = volume_in(&m.body["status"]).unwrap_or(volume);
            Ok((m.kind == "mdxSessionStatus").then(|| m.body["data"]["screenId"].as_str().map(String::from)).flatten())
        })?;
        if let Some(screen_id) = screen {
            return Ok((link, Session { screen_id, volume }, running));
        }
    }
    Err("YouTube Music didn't answer on it".into())
}

/// Stays connected until told to stop (Ok) or the device is gone (Err).
fn keep(app: &AppHandle, link: &mut Link, running: &Running, orders: &Receiver<Order>) -> Result<(), String> {
    let (mut pinged, mut heard) = (Instant::now(), Instant::now());
    let mut shown = None;
    loop {
        let mut volume = None;
        loop {
            match orders.try_recv() {
                Ok(Order::Volume(v)) => volume = Some(v), // only the last one counts
                Ok(Order::Stop { music, done }) => {
                    if music {
                        let _ = link.send(PLATFORM, RECEIVER, json!({ "type": "STOP", "sessionId": running.session }));
                    }
                    let _ = link.send(PLATFORM, CONNECTION, json!({ "type": "CLOSE" }));
                    let _ = link.tls.shutdown();
                    let _ = done.send(());
                    return Ok(());
                }
                Err(TryRecvError::Empty) => break,
                Err(TryRecvError::Disconnected) => return Ok(()),
            }
        }
        if let Some(v) = volume {
            link.send(PLATFORM, RECEIVER, json!({ "type": "SET_VOLUME", "volume": { "level": v as f64 / 100.0 } }))?;
            link.send(PLATFORM, RECEIVER, json!({ "type": "SET_VOLUME", "volume": { "muted": false } }))?;
        }
        while let Some(m) = link.next()? {
            heard = Instant::now();
            if m.kind == "CLOSE" && m.from == running.transport {
                return Err("YouTube Music was closed on it".into());
            }
            if m.kind == "RECEIVER_STATUS" {
                let status = &m.body["status"];
                let still = status["applications"].as_array().is_some_and(|a| a.iter().any(|a| a["sessionId"] == running.session.as_str()));
                if !still {
                    return Err("something else is using it".into());
                }
                let v = volume_in(status);
                if v.is_some() && v != shown {
                    shown = v;
                    let _ = app.emit_to(UI, "cast://volume", v);
                }
            }
        }
        if pinged.elapsed() > PING {
            pinged = Instant::now();
            link.send(PLATFORM, HEARTBEAT, json!({ "type": "PING" }))?;
        }
        if heard.elapsed() > SILENCE {
            return Err("it stopped answering".into());
        }
        std::thread::sleep(Duration::from_millis(50));
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    fn record(kind: u8, data: &[u8]) -> Vec<u8> {
        let mut r = vec![0xc0, 12, 0, kind, 0x80, 1, 0, 0, 0, 120];
        r.extend_from_slice(&(data.len() as u16).to_be_bytes());
        r.extend_from_slice(data);
        r
    }

    fn answer(ca: &str) -> Vec<u8> {
        let mut b = vec![0, 0, 0x84, 0, 0, 0, 0, 1, 0, 0, 0, 2];
        b.extend_from_slice(b"\x0b_googlecast\x04_tcp\x05local\x00");
        b.extend_from_slice(&[0, 12, 0, 1, 0, 0, 0, 120, 0, 2, 0xc0, 12]);
        let mut txt = Vec::new();
        for e in ["id=abc", "fn=Kitchen", "md=Google Nest Mini", ca] {
            txt.push(e.len() as u8);
            txt.extend_from_slice(e.as_bytes());
        }
        b.extend(record(16, &txt));
        b.extend(record(33, &[0, 0, 0, 0, 0x1f, 0x49, 0xc0, 12]));
        b
    }

    const HERE: IpAddr = IpAddr::V4(Ipv4Addr::new(10, 0, 0, 5));

    #[test]
    fn reads_a_speaker() {
        let d = read_answer(&answer("ca=198660"), HERE).unwrap();
        assert_eq!((d.name.as_str(), d.model.as_str(), d.video, d.group), ("Kitchen", "Google Nest Mini", false, false));
        assert_eq!(d.address, "10.0.0.5:8009".parse().unwrap());
        assert!(read_answer(&answer("ca=4101"), HERE).unwrap().video);
        assert!(read_answer(&answer("ca=0"), HERE).is_none());
    }

    #[test]
    fn survives_broken_answers() {
        let whole = answer("ca=5");
        for n in 0..whole.len() {
            let _ = read_answer(&whole[..n], HERE);
            let mut b = whole.clone();
            b[n] = 0xff;
            let _ = read_answer(&b, HERE);
        }
    }

    #[test]
    fn messages_go_there_and_back() {
        let text = format!(r#"{{"type":"X","long":"{}"}}"#, "é".repeat(300));
        let whole = encode("receiver-0", RECEIVER, &text);
        let mut got = whole[..whole.len() - 1].to_vec();
        assert_eq!(take(&mut got), Ok(None));
        got.push(*whole.last().unwrap());
        got.extend_from_slice(&whole);
        let first = Ok(Some(("sender-0".to_string(), RECEIVER.to_string(), text)));
        assert_eq!(take(&mut got), first);
        assert_eq!(take(&mut got), first);
        assert_eq!(take(&mut got), Ok(None));
        assert!(take(&mut vec![0xff; 8]).is_err());
        for n in 4..whole.len() {
            let mut b = whole.clone();
            b[n] = 0xff;
            let _ = take(&mut b);
        }
    }
}
