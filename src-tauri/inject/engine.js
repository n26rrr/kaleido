// Injected into the hidden music.youtube.com webview. It turns the official site
// into a headless engine for our UI:
//  - InnerTube proxy: the same /youtubei/v1 calls the site makes, with its own
//    cookies + SAPISIDHASH auth, so results are personalised for the signed-in user
//  - player control through the site's own player (#movie_player)
//  - 4 Hz playback state + `ended`, reported to Rust → UI
(function () {
  if (window.__engineInit) return;
  window.__engineInit = true;
  if (location.hostname !== 'music.youtube.com') return;

  const invoke = (cmd, args) => window.__TAURI_INTERNALS__.invoke(cmd, args);
  const mp = () => document.getElementById('movie_player');
  const video = () => document.querySelector('video');

  async function authHeader() {
    const m = document.cookie.match(/(?:^|; )(?:__Secure-3PAPISID|SAPISID)=([^;]+)/);
    if (!m) return null;
    const ts = Math.floor(Date.now() / 1000);
    const buf = await crypto.subtle.digest('SHA-1', new TextEncoder().encode(`${ts} ${m[1]} ${location.origin}`));
    const hex = [...new Uint8Array(buf)].map((b) => b.toString(16).padStart(2, '0')).join('');
    return `SAPISIDHASH ${ts}_${hex}`;
  }

  async function innertube(endpoint, body) {
    const cfg = window.ytcfg;
    const headers = {
      'Content-Type': 'application/json',
      'X-Goog-AuthUser': '0',
      'X-Origin': location.origin,
      'X-Youtube-Client-Name': String(cfg.get('INNERTUBE_CONTEXT_CLIENT_NAME') || 67),
      'X-Youtube-Client-Version': cfg.get('INNERTUBE_CLIENT_VERSION'),
    };
    const auth = await authHeader();
    if (auth) headers.Authorization = auth;
    const sep = endpoint.includes('?') ? '&' : '?';
    const r = await fetch(`/youtubei/v1/${endpoint}${sep}prettyPrint=false`, {
      method: 'POST',
      headers,
      credentials: 'include',
      body: JSON.stringify({ context: cfg.get('INNERTUBE_CONTEXT'), ...body }),
    });
    if (!r.ok) throw new Error(`InnerTube ${endpoint} → HTTP ${r.status}`);
    return r.json();
  }

  let current = '';
  const handlers = {
    it: ({ endpoint, body }) => innertube(endpoint, body || {}),
    play: ({ videoId }) => {
      current = videoId;
      endedFor = '';
      mp().loadVideoById(videoId);
      return true;
    },
    pause: () => mp().pauseVideo(),
    resume: () => mp().playVideo(),
    seek: ({ t }) => mp().seekTo(t, true),
    volume: ({ v }) => mp().setVolume(v),
    signIn: () => {
      const a = document.querySelector('a.sign-in-link, a[href*="ServiceLogin"]');
      location.href = a ? a.href
        : 'https://accounts.google.com/ServiceLogin?service=youtube&continue=' +
          encodeURIComponent('https://www.youtube.com/signin?action_handle_signin=true&next=https://music.youtube.com/');
      return true;
    },
  };

  window.__engine = {
    async handle(id, kind, payload) {
      try {
        const fn = handlers[kind];
        if (!fn) throw new Error(`unknown engine call: ${kind}`);
        const result = await fn(payload || {});
        await invoke('engine_reply', { id, ok: true, data: JSON.stringify(result ?? null) });
      } catch (e) {
        await invoke('engine_reply', { id, ok: false, data: JSON.stringify(String((e && e.message) || e)) });
      }
    },
    signIn: () => handlers.signIn(),
    adView: (on) => setAdView(on),
  };

  // Ads (served to listeners without Premium) play in the same <video> element.
  // We never skip or hide them; we just report them so the UI can say "Ad"
  // and so the end of an ad isn't mistaken for the end of the song.
  const adShowing = () => !!mp() && mp().classList.contains('ad-showing');
  // YouTube's own Skip button. We never click it: it only accepts real clicks,
  // so "Skip ad…" in our UI shows this window with just the player in it and
  // the user presses YouTube's Skip themselves.
  const skipButton = () => {
    const b = document.querySelector('.ytp-ad-skip-button-modern, .ytp-skip-ad-button, .ytp-ad-skip-button');
    return b && b.offsetParent !== null ? b : null;
  };

  // "Ad view": the YouTube player alone, filling the (then visible) engine window.
  const AD_VIEW_CSS = [
    'html.kaleido-adview ytmusic-player-page#player-page{z-index:2147483646!important;visibility:visible!important;background:#000!important}',
    'html.kaleido-adview #main-panel{transform:none!important}',
    'html.kaleido-adview #player-page *{visibility:hidden!important}',
    'html.kaleido-adview #movie_player,html.kaleido-adview #movie_player *{visibility:visible!important}',
    'html.kaleido-adview #movie_player{position:fixed!important;inset:0!important;width:100vw!important;height:100vh!important;z-index:2147483647!important;background:#000!important}',
    'html.kaleido-adview body{overflow:hidden!important}',
  ].join('\n');
  let adView = false;
  function setAdView(on) {
    let st = document.getElementById('kaleido-adview-css');
    if (!st) {
      st = document.createElement('style');
      st.id = 'kaleido-adview-css';
      document.head.appendChild(st);
    }
    st.textContent = AD_VIEW_CSS;
    adView = !!on;
    document.documentElement.classList.toggle('kaleido-adview', adView);
    window.dispatchEvent(new Event('resize')); // let the player re-layout
  }

  // Nobody sees the hidden player's picture, so ask for the smallest video stream.
  // Audio is a separate stream on YouTube, so sound quality is unaffected; this
  // just saves video decoding work and GPU memory.
  function preferTinyVideo(p) {
    try {
      const levels = p.getAvailableQualityLevels ? p.getAvailableQualityLevels() : [];
      if (levels.includes('tiny') && p.getPlaybackQuality() !== 'tiny') p.setPlaybackQualityRange('tiny', 'tiny');
    } catch (_) { /* not critical */ }
  }

  let endedFor = '';
  function reportEnded() {
    const p = mp();
    if (!p || !current || endedFor === current || adShowing()) return;
    if (p.getPlayerState() !== 0) return; // 0 = ENDED (the song itself, not an ad)
    endedFor = current;
    invoke('engine_state', { state: { videoId: current, ended: true } }).catch(() => {});
  }

  function startStateLoop() {
    let lastKey = '';
    setInterval(() => {
      const p = mp();
      const v = video();
      if (!p || !v || !current) return;
      const ad = adShowing();
      const s = ad
        ? { videoId: current, ad: true, adT: v.currentTime, adD: v.duration || 0, skippable: !!skipButton(), playing: !v.paused && !v.ended, volume: p.getVolume() }
        : {
            videoId: current,
            t: p.getCurrentTime(),
            d: p.getDuration() || 0,
            playing: !v.paused && !v.ended,
            buffering: p.getPlayerState() === 3,
            volume: p.getVolume(),
          };
      // Always send while playing (time moves); otherwise only on change.
      // Ad finished (skipped by the user or played out): put the ad view away.
      if (adView && !ad) {
        setAdView(false);
        invoke('engine_ad_done').catch(() => {});
      }
      const key = `${ad}|${s.skippable}|${s.playing}|${s.buffering}|${s.volume}|${Math.floor(s.t ?? s.adT)}`;
      if (!s.playing && key === lastKey) return;
      lastKey = key;
      invoke('engine_state', { state: s }).catch(() => {});
      if (!ad && s.playing) preferTinyVideo(p);
      if (!ad && p.getPlayerState() === 0) reportEnded(); // safety net if the event was missed
    }, 250);

    // The <video> 'ended' also fires when an ad finishes, so check after the player settles.
    document.addEventListener('ended', () => setTimeout(reportEnded, 400), true);

    // Answer YouTube's "Video paused. Continue watching?" prompt automatically.
    setInterval(() => {
      const btn = document.querySelector('ytmusic-you-there-renderer button, ytmusic-you-there-renderer tp-yt-paper-button');
      if (btn) { btn.click(); mp() && mp().playVideo(); }
    }, 3000);
  }

  const diag = (msg) => invoke('diag_log', { msg }).catch(() => {});
  diag(`script loaded on ${location.href} (hidden=${document.hidden}, state=${document.readyState})`);
  const bootStart = Date.now();
  let lastBootLog = 0;
  const boot = setInterval(() => {
    const hasCfg = !!(window.ytcfg && ytcfg.get('INNERTUBE_CONTEXT'));
    const hasPlayer = !!mp();
    if (!(hasCfg && hasPlayer)) {
      if (Date.now() - lastBootLog > 5000) {
        lastBootLog = Date.now();
        diag(`waiting ${Math.round((Date.now() - bootStart) / 1000)}s: ytcfg=${hasCfg} player=${hasPlayer} url=${location.href}`);
      }
      return;
    }
    clearInterval(boot);
    diag(`ready after ${Date.now() - bootStart}ms, loggedIn=${!!ytcfg.get('LOGGED_IN')}`);
    invoke('engine_ready', { loggedIn: !!ytcfg.get('LOGGED_IN') }).catch((e) => diag(`engine_ready failed: ${e}`));
    startStateLoop();
  }, 250);
})();
