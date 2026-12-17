# Privacy

Kaleido has no servers, accounts, analytics or ads of its own, and its developer receives nothing about you or what you play.

To work, it talks to three services:

| Service | What for | What it's sent |
|---|---|---|
| **YouTube Music** (Google) | Playing music, search, artwork, your library, signing in | The same as using music.youtube.com in a browser, because Kaleido runs that site in the background. [Google's privacy policy](https://policies.google.com/privacy) applies. |
| **[LRCLIB](https://lrclib.net)** | Time-synced lyrics, when YouTube Music has none | The title, artist, album and length of the song whose lyrics are shown. Nothing that identifies you, beyond the IP address any website sees. |
| **GitHub** | Checking for updates and downloading them | An ordinary download request. [GitHub's privacy statement](https://docs.github.com/site-policy/privacy-policies/github-privacy-statement) applies. |

Kaleido's window is drawn by Microsoft Edge WebView2, which comes with Windows and follows your Windows and Edge privacy settings.

You sign in on Google's own page. Kaleido never sees or stores your password.

Kaleido can also show what you're playing as your **Discord** status. That's off until you switch it on in Settings. Then it gives the song, artist, album and artwork to the Discord app on your PC, and Discord shows them to the people who can see your status.

With **Google Cast**, opening the device list asks your own network which speakers and TVs are there. If you pick one, Kaleido opens YouTube Music on it, and what to play goes there through YouTube, just like with YouTube Music's own app.

## On your PC

Your YouTube sign-in, settings, queue, listening history, recent searches and a log for troubleshooting stay in `%LOCALAPPDATA%\app.kaleido.desktop` and `%APPDATA%\app.kaleido.desktop`. To line lyrics up with the singing, Kaleido measures how loud the voice is in the song that's playing, right there on your PC. Nothing is recorded, kept or sent anywhere. The log isn't sent anywhere. It can mention songs that played, so look through it before sharing it with anyone, on Discord or elsewhere.

You can clear the listening history on its own page, **History**. The history in your YouTube account is separate, and you manage that one with Google.

To remove it all, uninstall Kaleido in **Windows Settings → Apps → Installed apps**, then delete those two folders.

Questions? Ask on [the Kaleido Discord](https://discord.gg/Tx5MtV7urE).
