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

  // Once someone has clicked the video, the site wants to ask "Leave site?" before
  // any navigation. Kaleido navigates this page itself (sign-in, sign-out, retry),
  // often while it's hidden, where nobody could answer. We load first, so this runs
  // before the site's own listeners.
  window.addEventListener('beforeunload', (e) => e.stopImmediatePropagation(), true);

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
  let loadedAt = 0;
  // Playback speed, re-applied to every song (YouTube resets it on load).
  let rate = 1;
  const handlers = {
    it: ({ endpoint, body }) => innertube(endpoint, body || {}),
    play: ({ videoId, t }) => {
      current = videoId;
      endedFor = '';
      failedFor = '';
      seen = false;
      retries = 0;
      loadCurrent(t || 0);
      return true;
    },
    pause: () => mp().pauseVideo(),
    resume: () => (tookOver() ? loadCurrent(0) : mp().playVideo()),
    seek: ({ t }) => (tookOver() ? loadCurrent(t) : mp().seekTo(t, true)),
    volume: ({ v }) => mp().setVolume(v),
    rate: ({ r }) => {
      rate = r;
      mp().setPlaybackRate(r);
    },
    // Music video on screen (see video.rs), and the picture quality to ask for.
    videoView: ({ on, quality }) => {
      if (quality) videoQuality = quality;
      setVideoView(!!on);
      return true;
    },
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
  // so "Skip ad" in our UI shows this window with just the player in it and
  // the user presses YouTube's Skip themselves.
  const skipButton = () =>
    Array.from(document.querySelectorAll('.ytp-ad-skip-button-modern, .ytp-skip-ad-button, .ytp-ad-skip-button')).find(shownInPlayer) || null;
  // Whether the player itself shows something. The site folds the whole player away
  // (display: none on #song-video) while a song shows its artwork, so this only looks
  // inside the player: offsetParent would say "hidden" for everything in it.
  function shownInPlayer(e) {
    const root = mp();
    for (let n = e; n && n !== root; n = n.parentElement) if (getComputedStyle(n).display === 'none') return false;
    return true;
  }

  // What YouTube writes on its player during an ad: the seconds until Skip
  // appears, and "1 of 2" when several ads run in a row.
  function adDetails() {
    const root = mp();
    const seen = (sel) => Array.from(root.querySelectorAll(sel)).filter(shownInPlayer).map((e) => e.textContent.trim());
    let skipIn = 0;
    for (const t of seen('[class*="ytp-preview-ad"], [class*="ytp-ad-preview"], .ytp-ad-skip-button-slot')) {
      const m = t.match(/\b(\d{1,2})\b/);
      if (m && !/\d:\d/.test(t)) { skipIn = Number(m[1]); break; }
    }
    let pod = null;
    for (const t of seen('[class*="ytp-ad-pod"], [class*="ad-badge"], .ytp-ad-simple-ad-badge')) {
      pod = t.match(/\b(\d)\s*(?:of|\/)\s*(\d)\b/i);
      if (pod) break;
    }
    return { skipIn: skipIn, adN: pod ? Number(pod[1]) : 1, adOf: pod ? Number(pod[2]) : 1 };
  }

  // "Ad view" and "video view": the YouTube player alone, filling the (then
  // visible) engine window.
  const PLAYER_VIEW_CSS = [
    'html.kaleido-player ytmusic-player-page#player-page{z-index:2147483646!important;visibility:visible!important;background:#000!important;transform:none!important;transition:none!important;animation:none!important;contain:none!important;inset:0!important;width:100vw!important;height:100vh!important}',
    'html.kaleido-player #main-panel{transform:none!important}',
    // Folded away while a song shows its artwork.
    'html.kaleido-player #song-video{display:block!important}',
    'html.kaleido-player #player-page *{visibility:hidden!important}',
    'html.kaleido-player #movie_player,html.kaleido-player #movie_player *{visibility:visible!important}',
    'html.kaleido-player #movie_player{position:fixed!important;inset:0!important;width:100vw!important;height:100vh!important;z-index:2147483647!important;background:#000!important}',
    // Show the whole picture (the site crops it to fill its own layout).
    'html.kaleido-player #movie_player .html5-video-container{width:100%!important;height:100%!important}',
    'html.kaleido-player #movie_player video{left:0!important;top:0!important;width:100%!important;height:100%!important;object-fit:contain!important}',
    'html.kaleido-player body{overflow:hidden!important}',
  ].join('\n');
  let adView = false;
  let videoView = false;
  let videoQuality = 'auto';
  function setAdView(on) {
    adView = !!on;
    showPlayerOnly();
  }
  function setVideoView(on) {
    videoView = on;
    showPlayerOnly();
    qualityFor = ''; // re-apply for the new view
  }
  function showPlayerOnly() {
    let st = document.getElementById('kaleido-player-css');
    if (!st) {
      st = document.createElement('style');
      st.id = 'kaleido-player-css';
      document.head.appendChild(st);
    }
    st.textContent = PLAYER_VIEW_CSS;
    document.documentElement.classList.toggle('kaleido-player', adView || videoView);
    window.dispatchEvent(new Event('resize')); // let the player re-layout
  }

  // While nobody sees the picture, ask for the smallest video stream. Audio is a
  // separate stream on YouTube, so sound quality is unaffected; this just saves
  // video decoding work and GPU memory. On screen, use the quality from Settings.
  const QUALITIES = ['highres', 'hd2160', 'hd1440', 'hd1080', 'hd720', 'large', 'medium', 'small', 'tiny'];
  let qualityFor = '';
  function applyQuality(p) {
    try {
      const levels = p.getAvailableQualityLevels ? p.getAvailableQualityLevels() : [];
      if (!levels.length) return;
      if (!videoView) {
        if (levels.includes('tiny') && p.getPlaybackQuality() !== 'tiny') p.setPlaybackQualityRange('tiny', 'tiny');
        return;
      }
      const key = `${current}|${videoQuality}`;
      if (qualityFor === key) return;
      qualityFor = key;
      if (videoQuality === 'auto') p.setPlaybackQualityRange('auto', 'auto');
      else {
        // The chosen quality, or the next one down that this video has.
        const want = QUALITIES.slice(QUALITIES.indexOf(videoQuality)).find((q) => levels.includes(q)) || 'auto';
        p.setPlaybackQualityRange(want, want);
      }
    } catch (_) { /* not critical */ }
  }

  // YouTube refused the song (removed, blocked in this country, age-restricted…).
  let failedFor = '';
  function reportFailure(p) {
    if (!current || failedFor === current || Date.now() - loadedAt < 1500 || adShowing()) return;
    const state = p.getPlayerState();
    if (state === 1 || state === 2 || state === 3) return; // playing, paused, buffering
    const data = p.getVideoData ? p.getVideoData() : null;
    if (!data || data.video_id !== current) return;
    const ps = p.getPlayerResponse && p.getPlayerResponse() && p.getPlayerResponse().playabilityStatus;
    if (!ps || !ps.status || ps.status === 'OK') return;
    failedFor = current;
    diag(`can't play ${current}: ${ps.status} ${ps.reason || ''}`);
    invoke('engine_state', { state: { videoId: current, error: ps.reason || 'YouTube refused to play it' } }).catch(() => {});
  }

  function loadCurrent(t) {
    loadedAt = Date.now();
    clearPageQueue();
    mp().loadVideoById(current, t);
  }

  // The site keeps a queue of its own (restored from your last visit, for one). When
  // our song ends it would start the next song from there, so empty that queue: what
  // plays next is up to our UI. (This also stops the player, so only just before a load.)
  function clearPageQueue() {
    try {
      const q = document.querySelector('ytmusic-player-queue').queue.store;
      const store = q.store || q;
      const { items, automixItems } = store.getState().queue;
      if (items.length || automixItems.length) store.dispatch({ type: 'CLEAR' });
    } catch (_) { /* checkTakeover() still notices */ }
  }

  // And if the site starts something else anyway, put it right.
  let seen = false; // our song has really been loaded
  let lastT = 0;
  let lastD = 0;
  let retries = 0;
  const loadedVideo = () => {
    const d = mp() && mp().getVideoData && mp().getVideoData();
    return (d && d.video_id) || '';
  };
  const tookOver = () => !!current && seen && !adShowing() && !!loadedVideo() && loadedVideo() !== current;
  /** Returns true while something other than our song is loaded. */
  function checkTakeover(p) {
    const id = loadedVideo();
    if (!id || adShowing()) return false;
    if (id === current) {
      seen = true;
      lastT = p.getCurrentTime();
      lastD = p.getDuration() || 0;
      return false;
    }
    if (seen) {
      p.pauseVideo();
      if (endedFor === current) return true; // the UI knows; its next song is on the way
      if (lastD && lastT > lastD - 4) {
        diag(`YouTube moved on to ${id} after ${current}; playing our next song instead`);
        endedFor = current;
        invoke('engine_state', { state: { videoId: current, ended: true } }).catch(() => {});
      } else {
        diag(`YouTube switched from ${current} to ${id} at ${Math.round(lastT)}s; switching back`);
        seen = false;
        loadCurrent(lastT);
      }
      return true;
    }
    if (Date.now() - loadedAt < 2500) return true; // still loading
    if (retries++ < 2) {
      diag(`asked for ${current} but YouTube loaded ${id}; asking again`);
      loadCurrent(0);
      return true;
    }
    if (retries === 3) diag(`YouTube plays ${id} for ${current}`); // its own replacement: let it be
    return false;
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
      reportFailure(p);
      if (checkTakeover(p)) return;
      const ad = adShowing();
      const s = ad
        ? { videoId: current, ad: true, adT: v.currentTime, adD: v.duration || 0, skippable: !!skipButton(), ...adDetails(), playing: !v.paused && !v.ended, volume: p.getVolume() }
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
      if (!ad && s.playing) {
        if (p.getPlayerState() === 1) endedFor = ''; // playing again (repeat one)
        applyQuality(p);
        if (p.getPlaybackRate() !== rate) p.setPlaybackRate(rate);
      }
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

  // The video covers part of our window but belongs to this page, so clicks and
  // keys on it are passed to the UI. During ads everything goes to YouTube's player
  // untouched, so its own Skip and "Visit advertiser" buttons work as usual.
  function forwardVideoInput() {
    const active = () => videoView && !adShowing();
    const send = (input) => invoke('engine_video_input', { input }).catch(() => {});
    const swallow = (e) => { e.preventDefault(); e.stopImmediatePropagation(); };
    let lastMove = 0;
    let clickTimer = 0;
    window.addEventListener('mousemove', () => {
      if (!videoView || Date.now() - lastMove < 250) return;
      lastMove = Date.now();
      send('move');
    }, true);
    for (const type of ['mousedown', 'mouseup', 'pointerdown', 'pointerup']) {
      window.addEventListener(type, (e) => { if (active()) swallow(e); }, true);
    }
    window.addEventListener('contextmenu', (e) => {
      if (!active()) return;
      swallow(e);
      invoke('engine_video_menu', { x: e.clientX, y: e.clientY }).catch(() => {});
    }, true);
    window.addEventListener('click', (e) => {
      if (!active()) return;
      swallow(e);
      clearTimeout(clickTimer);
      if (e.detail > 1) { send('dblclick'); return; }
      clickTimer = setTimeout(() => send('click'), 220);
    }, true);
    window.addEventListener('dblclick', (e) => { if (active()) swallow(e); }, true);
    const KEYS = { ' ': 'space', k: 'space', Escape: 'escape', ArrowLeft: 'left', ArrowRight: 'right', ArrowUp: 'up', ArrowDown: 'down', f: 'fullscreen', F11: 'fullscreen' };
    window.addEventListener('keydown', (e) => {
      const name = KEYS[e.key];
      if (!videoView || !name) return;
      swallow(e);
      send(name);
    }, true);
  }
  forwardVideoInput();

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
