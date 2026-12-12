<p align="center">
  <img src="docs/banner.png" alt="Kaleido: music in full colour" width="100%" />
</p>

<p align="center">
  <a href="https://github.com/n26rrr/kaleido/releases/latest"><img alt="Latest release" src="https://img.shields.io/github/v/release/n26rrr/kaleido?style=for-the-badge&label=release&labelColor=0A0910&color=8B5CFF" /></a>
  <a href="https://github.com/n26rrr/kaleido/releases"><img alt="Downloads" src="https://img.shields.io/github/downloads/n26rrr/kaleido/total?style=for-the-badge&labelColor=0A0910&color=FF5C8A" /></a>
  <img alt="Windows 10 and 11" src="https://img.shields.io/badge/Windows-10%20%7C%2011-2EE6C5?style=for-the-badge&labelColor=0A0910" />
  <img alt="Built with Tauri and Svelte" src="https://img.shields.io/badge/Tauri%20%2B%20Svelte-FFB547?style=for-the-badge&labelColor=0A0910" />
</p>

<p align="center">
  <b>A colourful, fast desktop music player for Windows that plays from your YouTube Music account.</b><br />
  Its own interface, synced lyrics, and an app that takes its colours from whatever's playing.
</p>

<p align="center">
  <a href="https://github.com/n26rrr/kaleido/releases/latest"><b>⬇&nbsp; Download for Windows</b></a>
</p>

<p align="center">
  <img src="docs/screenshots/now-playing.png" alt="Now Playing with synced lyrics" width="88%" />
</p>

## Features

|  |  |
|---|---|
| 🎨 **The whole app tints to the music** | Accent colours, gradients and the Now Playing background come from the current artwork. |
| 🎤 **Synced lyrics** | Each line fills word by word, backing vocals sit on their own smaller line, and clicking a line seeks to it. |
| 🏠 **Your YouTube Music** | Home recommendations, search, your library, playlists, albums, artists and Liked songs. |
| 🎛️ **A queue you control** | Play next, add to queue, shuffle, repeat one or all, and radio from any song. |
| 🪟 **Feels at home on Windows** | Media keys and the volume flyout show Kaleido with the song and artwork. It also has a tray icon, closes to the tray, and scales down to small windows. |
| 🔄 **Updates itself** | New versions are signed and published here. Kaleido checks for them and installs with one click. |

<table>
  <tr>
    <td width="50%"><img src="docs/screenshots/home.png" alt="Home" /></td>
    <td width="50%"><img src="docs/screenshots/artist.png" alt="Artist page" /></td>
  </tr>
  <tr>
    <td width="50%"><img src="docs/screenshots/album.png" alt="Playlist page" /></td>
    <td width="50%"><img src="docs/screenshots/search.png" alt="Search" /></td>
  </tr>
</table>

## Install

1. Download **`Kaleido_x.y.z_x64-setup.exe`** from the [latest release](https://github.com/n26rrr/kaleido/releases/latest).
2. Run it. It installs just for you, so it doesn't need admin rights, and it adds Start menu and desktop shortcuts.
3. Windows SmartScreen may say it "protected your PC", because the installer isn't code-signed. Choose **More info → Run anyway**.

After that, Kaleido keeps itself up to date: when a new release is out, an **Update ready** card appears in the sidebar.

You can use Kaleido without signing in. Sign in with your Google account (sidebar → **Sign in**) for your own mixes, library and playlists. With YouTube Music Premium there are no ads.

## Keyboard

| Key | Action |
|---|---|
| Space | Play / pause |
| ← / → | Seek 5 s |
| Ctrl+← / Ctrl+→ | Previous / next track |
| Ctrl+↑ / Ctrl+↓ | Volume |
| Ctrl+K | Search |
| L | Now Playing and lyrics |
| Q | Queue |
| Esc | Close the panel |
| Mouse back / forward | Navigate |

## How it works

```
"ui" window (Svelte, visible)                         "engine" webview (hidden)
──────────────────────────────                        ──────────────────────────────
routes / components / player queue                    music.youtube.com, your session
  invoke('engine_call', {kind, payload}) ──Rust eval──▶ inject/engine.js
  listen('engine://reply')  ◀──────────── emit ──────── InnerTube results (browse/search/next)
  listen('engine://state')  ◀──────────── emit ──────── time, playing, ad, ended (4×/s)
  listen('ui://command')    ◀── tray / media keys / Windows media controls
Lyrics: LRCLIB (time-synced), falling back to YouTube Music's own lyrics.
```

Playback, your account, recommendations and library all come from the official YouTube Music site, running hidden as you. Kaleido draws its own interface from the same data that site loads. Nothing is downloaded or ripped.

Ads that YouTube serves to accounts without Premium still play. The player bar shows them as **Ad** with a countdown. When an ad becomes skippable, **Skip ad…** opens YouTube's own player so you can press its Skip button.

## Build from source

<details>
<summary>Prerequisites, development and packaging</summary>

```powershell
winget install --id Rustlang.Rustup -e
winget install --id Microsoft.VisualStudio.2022.BuildTools -e --override "--passive --wait --add Microsoft.VisualStudio.Workload.VCTools --includeRecommended"
winget install --id OpenJS.NodeJS.LTS -e
npm install
```

```powershell
npm run tauri dev     # Vite with hot reload on port 1420 + the Rust app
npm test              # parser, lyrics and queue tests (vitest)
npm run check         # svelte-check / TypeScript
npm run tauri build   # standalone exe and NSIS installer
```

If the build fails with `LNK1104` (the path is too long), point Cargo at a short folder: `$env:CARGO_TARGET_DIR = "$env:USERPROFILE\.kaleido-target"`.

**Releasing:** bump the version in `package.json`, `src-tauri/Cargo.toml` and `src-tauri/tauri.conf.json`, add a `CHANGELOG.md` entry, then push a tag such as `v0.5.0`. [The release workflow](.github/workflows/release.yml) builds the installer, signs it for the updater, and publishes the release with `latest.json`.

| Path | What |
|---|---|
| `src/routes/` | Home, Search, Library, CollectionView (album or playlist), ArtistView |
| `src/components/` | Sidebar, TopBar, PlayerBar, NowPlaying, LyricsView, QueueDrawer, UpdateCard… |
| `src/lib/innertube/` | `api.ts` (calls and cache) and `parse.ts` (YouTube Music JSON → clean models) |
| `src/lib/player/` | Queue and playback store |
| `src/lib/theme/` | Artwork palette extraction and the WebGL fluid background |
| `src/styles/tokens.css` | Colours, fonts, radii and motion: the design system |
| `src-tauri/inject/engine.js` | Runs inside the hidden YouTube Music page: InnerTube proxy and player control |
| `src-tauri/src/` | Windows, engine routing, tray, media keys, Windows media controls, updater |
| `tools/` | Icon and banner renderers, local install script |

</details>

## Customising

Open the tray menu, choose **Edit user.css…**, save the file, then choose **Reload user.css**. The file lives at `%APPDATA%\app.kaleido.desktop\user.css` and overrides the variables in `src/styles/tokens.css`. The template includes examples: a fixed accent colour, OLED black, squarer corners and different fonts.

## Troubleshooting

- **Stuck on "Tuning in…" the first time.** In the UK and EU, YouTube first asks you to choose cookie settings. Kaleido opens that page in its own window: make your choice and it carries on. The log at `%LOCALAPPDATA%\app.kaleido.desktop\kaleido.log` shows what's happening.
- **A media key does nothing.** Another app may have claimed it.
- **Google says "This browser or app may not be secure".** Try again after a moment.
- **Reset everything.** Delete `%LOCALAPPDATA%\app.kaleido.desktop` (your sign-in) and `%APPDATA%\app.kaleido.desktop` (user.css and window state).

---

<sub>Kaleido is an independent project, not affiliated with or endorsed by Google or YouTube. YouTube Music is a trademark of Google LLC. Kaleido's name, logo, artwork, colours, code and shaders are original.</sub>
