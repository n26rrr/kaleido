# Privacy

Kaleido has no servers, accounts, analytics or ads of its own, and its developer receives nothing about you or what you play.

To work, it talks to three services:

| Service | What for | What it's sent |
|---|---|---|
| **YouTube Music** (Google) | Playing music, search, artwork, your library, signing in | The same as using music.youtube.com in a browser, because Kaleido runs that site in the background. [Google's privacy policy](https://policies.google.com/privacy) applies. |
| **[LRCLIB](https://lrclib.net)** | Time-synced lyrics | The title, artist, album and length of the song whose lyrics are shown. Nothing that identifies you, beyond the IP address any website sees. |
| **GitHub** | Checking for updates and downloading them | An ordinary download request. [GitHub's privacy statement](https://docs.github.com/site-policy/privacy-policies/github-privacy-statement) applies. |

A switch to turn off online lyrics, so nothing is sent to LRCLIB, and a short version of this page in the installer will be added in the next update.

Kaleido's window is drawn by Microsoft Edge WebView2, which comes with Windows and follows your Windows and Edge privacy settings.

You sign in on Google's own page. Kaleido never sees or stores your password.

## On your PC

Your YouTube sign-in, settings and a log for troubleshooting stay in `%LOCALAPPDATA%\app.kaleido.desktop` and `%APPDATA%\app.kaleido.desktop`. The log isn't sent anywhere. It can mention songs that played, so look through it before sharing it in a bug report.

To remove it all, uninstall Kaleido in **Windows Settings → Apps → Installed apps**, then delete those two folders.

Questions? [Open an issue](https://github.com/n26rrr/kaleido/issues).
