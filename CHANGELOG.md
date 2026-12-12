# Changelog

## Graduation · 0.5.0 (2026-12-12)

- **Fixed: search playing the wrong song.** Play on the top result started a list of related uploads instead of the song itself. It now plays what it says. Search also puts the song you typed first when YouTube ranks another one above it ("hello oasis" is now Hello by Oasis).
- **Music videos.** Switch between **Song** and **Video** in Now Playing. Kaleido finds the official video and, when both are the same length, keeps your place. Press **F** or double-click for full screen. Songs without a video simply play as songs.
- **Sort and search playlists.** Sort by title, artist, album or length, in either direction, and search with **Ctrl+F**. Kaleido remembers the order for each playlist, and Play and Shuffle use the list as shown. Your library can be sorted and searched too.
- **Settings**, at the bottom of the sidebar (**Ctrl+,**): account, themes, autoplay, speed, sleep timer, video quality, lyrics, start with Windows and what the close button does.
- **Seven themes:** Kaleido, Midnight, Synthwave, Vinyl, Terminal, Aurora and Daylight, with accent colours from the album art, the theme or your own pick.
- **Clearer ads.** A card shows that an ad is playing, how long is left, what plays next and when you can skip. When you can, **Skip ad** lights up. It also no longer misses YouTube's Skip button while a song shows its artwork.
- **New logo.** A K built from a music note, which now starts the name too, and the app icon is the symbol on its own.
- **Versions have names now**, each after a famous album. This one is Graduation, and 0.4.0 is Late Registration. There may be something to click next to it in Settings.
- **Songs that can't be played** are skipped with a message. Before, the music just stopped.
- **Fixed: Up next in Now Playing** opened the queue behind the page, where you couldn't see it.
- **Fixed: closing the sign-in window** without signing in stopped anything from playing until a restart.
- Albums and playlists carry on with similar songs when they end. You can turn this off in Settings.

## Late Registration · 0.4.0 (2026-12-12)

The first public release.

- **Updates itself.** Kaleido checks GitHub for signed releases and shows an **Update ready** card in the sidebar. Installing takes a few seconds and Kaleido reopens.
- **Shown as Kaleido in Windows.** The volume flyout, media overlay and media keys show Kaleido with the song, artist and artwork. Before, they showed "Microsoft Edge WebView2".
- **Now Playing:** the artwork is centred, and **Up next** stays visible at every window shape. In short windows it moves to the header.
- **Fits small windows:** the sidebar collapses to icons, and pages, the player bar and lyrics scale down to 720 × 500.
- **Lyrics:** each wrapped row fills on its own, and backing vocals in brackets sit on a smaller line underneath.
- **New identity:** Kaleido's prism logo, colours and splash screen.
- **First launch in the UK and EU:** YouTube's cookie-choice page now opens in its own window instead of getting stuck on "Tuning in…".
