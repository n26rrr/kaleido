<p align="center">
  <a href="https://github.com/n26rrr/kaleido/releases/latest"><img src="docs/banner.png" alt="Kaleido. A fast, good-looking YouTube Music player for Windows." width="100%" /></a>
</p>

<p align="center">
  <a href="https://github.com/n26rrr/kaleido/releases/latest"><img alt="Latest release" src="https://img.shields.io/github/v/release/n26rrr/kaleido?style=flat-square&labelColor=0b0b0d&color=2a2a30&label=latest&display_name=release" /></a>
  <a href="https://github.com/n26rrr/kaleido/releases"><img alt="Downloads" src="https://img.shields.io/endpoint?url=https%3A%2F%2Fraw.githubusercontent.com%2Fn26rrr%2Fkaleido%2Fbadges%2Fdownloads.json&style=flat-square&labelColor=0b0b0d&color=2a2a30" /></a>
  <img alt="Windows 10 and 11" src="https://img.shields.io/badge/Windows-10%20%7C%2011-2a2a30?style=flat-square&labelColor=0b0b0d" />
</p>

<h3 align="center">
  <a href="https://github.com/n26rrr/kaleido/releases/latest">Download for Windows</a>
</h3>

<p align="center">
  <a href="#what-you-get">What you get</a> &nbsp;·&nbsp;
  <a href="#seven-themes">Themes</a> &nbsp;·&nbsp;
  <a href="#install">Install</a> &nbsp;·&nbsp;
  <a href="#keyboard">Keyboard</a> &nbsp;·&nbsp;
  <a href="#how-it-works">How it works</a> &nbsp;·&nbsp;
  <a href="https://github.com/n26rrr/kaleido/releases">What's new</a>
</p>

<p align="center"><img src="docs/brand/equalizer.svg" alt="" width="320" /></p>

## Lyrics that keep time

<img src="docs/screenshots/now-playing.png" alt="Now Playing: large album artwork beside lyrics that fill in as the song plays" width="100%" />

Each line fills word by word, backing vocals sit on their own smaller line, and clicking a line jumps the song to it. The colours behind it are drawn live from the album cover. Prefer to watch? Switch to **Video** and the official music video picks up right where you were.

## The app wears the album

<img src="docs/screenshots/album.png" alt="An album page coloured by its artwork" width="100%" />

Buttons, gradients and the player bar take their colours from the artwork, so every record changes the room.

## Seven themes

<img src="docs/themes.png" alt="One window showing all seven themes side by side: Kaleido, Daylight, Synthwave, Midnight, Aurora, Vinyl and Terminal" width="100%" />

Bright paper, neon grid, true black, northern lights, warm record sleeves or green phosphor. Pick one in **Settings**, then let the accent colour follow the album, the theme or your own choice.

## What you get

<table>
  <tr>
    <td width="50%" valign="top"><img src="docs/screenshots/queue.png" alt="The queue open beside an album" /><br /><b>A queue you control</b><br />Play next, add to queue, shuffle, repeat, or start a radio from any song.</td>
    <td width="50%" valign="top"><img src="docs/screenshots/settings.png" alt="The Settings page" /><br /><b>Settings that matter</b><br />Autoplay, speed, sleep timer, video quality, lyrics and starting with Windows.</td>
  </tr>
</table>

- **Your YouTube Music.** Your recommendations, library, playlists, albums, artists and Liked songs.
- **Playlists you can dig through.** Sort by title, artist, album or length, and search inside any playlist.
- **At home on Windows.** Media keys and the volume flyout show the song and its artwork, and hovering over the taskbar icon gives you playback buttons. Right-click any song, album, artist or playlist for more. Kaleido can stay in the tray, and it scales down to small windows.
- **Clear about ads.** Without Premium, YouTube's ads still play. Kaleido shows how long is left, when you can skip, and a **Skip ad** button as soon as you can.
- **Updates itself.** New versions are signed and install with one click.

<p align="center"><img src="docs/brand/equalizer.svg" alt="" width="320" /></p>

## Install

1. Download **`Kaleido_x.y.z_x64-setup.exe`** from the [latest release](https://github.com/n26rrr/kaleido/releases/latest).
2. Run it. It installs just for you, so it doesn't need admin rights, and it adds Start menu and desktop shortcuts.
3. Windows SmartScreen may say it "protected your PC", because the installer isn't code-signed yet (see below). Choose **More info → Run anyway**.

After that, Kaleido keeps itself up to date: when a new release is out, an update card appears in the sidebar.

You can use Kaleido without signing in. Sign in with your Google account (sidebar → **Sign in**) for your own mixes, library and playlists. With YouTube Music Premium there are no ads.

To uninstall, go to **Windows Settings → Apps → Installed apps**.

### Code signing policy

Kaleido is applying to [SignPath Foundation](https://signpath.org) for free code signing, provided by [SignPath.io](https://signpath.io). Until that's approved, the installer isn't signed. The [code signing policy](CODE_SIGNING.md) says how releases are made and who approves them, and the [privacy policy](PRIVACY.md) says what Kaleido sends and to whom.

## Keyboard

| Key | Action |
|---|---|
| Space | Play / pause |
| ← / → | Seek 5 s |
| Ctrl+← / Ctrl+→ | Previous / next track |
| Ctrl+↑ / Ctrl+↓ | Volume |
| Ctrl+K | Search |
| Ctrl+F | Search in a playlist |
| Ctrl+B | Side menu labels on or off |
| Ctrl+, | Settings |
| L | Now Playing and lyrics |
| F | Full-screen video (in Now Playing) |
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

Playback, your account, recommendations and library all come from the official YouTube Music site, running hidden as you. Kaleido draws its own interface from the same data that site loads. Nothing is downloaded or ripped. Music videos are YouTube's own player, placed inside Kaleido's window.

Ads that YouTube serves to accounts without Premium still play. While one is on, a card shows how long is left and which song comes next, and counts down to when you can skip. **Skip ad** then opens YouTube's own player so you can press its Skip button. Kaleido never blocks or skips ads by itself.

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
npm run beta          # Vite with hot reload on port 1420 + the Rust app
npm run beta:build    # an optimised test build
npm test              # parser, lyrics and queue tests (vitest)
npm run check         # svelte-check / TypeScript
npm run tauri build   # standalone exe and NSIS installer
```

Test builds have a purple icon and keep their own sign-in and settings, so they can sit next to the released Kaleido.

If the build fails with `LNK1104` (the path is too long), point Cargo at a short folder: `$env:CARGO_TARGET_DIR = "$env:USERPROFILE\.kaleido-target"`.

**Releasing:** pick a name (`codename` in `package.json`; each release is named after an iconic album, so far Late Registration and Graduation; small fixes keep the current one), give a new album an easter egg to match (see `GraduationCap.svelte`, shown in Settings), bump the version in `package.json`, `src-tauri/Cargo.toml` and `src-tauri/tauri.conf.json`, add a `CHANGELOG.md` entry (it becomes the release notes), then push a tag such as `v0.6.0`. [The release workflow](.github/workflows/release.yml) builds the installer, signs it for the updater, and publishes the release with `latest.json`.

| Path | What |
|---|---|
| `src/routes/` | Home, Search, Library, CollectionView (album or playlist), ArtistView, Settings |
| `src/components/` | Sidebar, TopBar, PlayerBar, NowPlaying, LyricsView, QueueDrawer, UpdateCard… |
| `src/lib/innertube/` | `api.ts` (calls and cache) and `parse.ts` (YouTube Music JSON → clean models) |
| `src/lib/player/` | Queue and playback store |
| `src/lib/tracklist.ts`, `video.ts` | Playlist sorting and searching; matching songs to their music videos |
| `src/lib/settings.svelte.ts` | Everything the Settings page stores |
| `src/lib/theme/` | Themes, artwork palette extraction and the WebGL fluid background |
| `src/styles/tokens.css`, `themes.css` | Colours, fonts, radii and motion, and what each theme changes |
| `src-tauri/inject/engine.js` | Runs inside the hidden YouTube Music page: InnerTube proxy and player control |
| `src-tauri/src/` | Windows, engine routing, tray, media keys, Windows media controls, video placement, updater |
| `docs/brand/` | The logo and name as SVG |
| `tools/` | Icon and banner renderers, local install script |

</details>

## Customising

Pick a theme and accent colour in **Settings → Appearance**. To go further, open the tray menu, choose **Edit user.css…**, save the file, then choose **Reload user.css**. The file lives at `%APPDATA%\app.kaleido.desktop\user.css` and overrides the variables in `src/styles/tokens.css`. The template includes examples: a fixed accent colour, OLED black, squarer corners and different fonts.

## Troubleshooting

- **Stuck on "Tuning in…" the first time.** In the UK and EU, YouTube first asks you to choose cookie settings. Kaleido opens that page in its own window: make your choice and it carries on. The log at `%LOCALAPPDATA%\app.kaleido.desktop\kaleido.log` shows what's happening.
- **A media key does nothing.** Another app may have claimed it.
- **Google says "This browser or app may not be secure".** Try again after a moment.
- **Reset everything.** Delete `%LOCALAPPDATA%\app.kaleido.desktop` (your sign-in) and `%APPDATA%\app.kaleido.desktop` (user.css and window state).

## License and policies

Kaleido is open source under the [MIT License](LICENSE). It covers Kaleido itself, not the album artwork in the screenshots.

- [Code signing policy](CODE_SIGNING.md)
- [Privacy policy](PRIVACY.md): no tracking, no servers of its own

---

<p align="center">
  <picture>
    <source media="(prefers-color-scheme: dark)" srcset="docs/brand/kaleido-white.svg" />
    <img src="docs/brand/kaleido-black.svg" alt="Kaleido" width="150" />
  </picture>
</p>

<sub>Kaleido is an independent project, not affiliated with or endorsed by Google or YouTube. YouTube Music is a trademark of Google LLC. The screenshots show <i>Graduation</i> by Kanye West (cover art by Takashi Murakami); album artwork belongs to its owners, who have no connection to this project. The lyric lines shown are made up for the picture.</sub>
