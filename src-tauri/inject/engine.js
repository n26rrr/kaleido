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

  // Ad blocker. What a song's ads are comes along in YouTube's answer to "play this":
  // take that list out before the player reads it, and it goes straight to the song.
  // Off unless switched on in Settings; the answers are then left exactly as they are.
  let blockAds = false;
  const AD_LISTS = ['adPlacements', 'adSlots', 'playerAds', 'adBreakHeartbeatParams'];
  function withoutAds(answer) {
    if (!blockAds || !answer || typeof answer !== 'object') return answer;
    for (const a of [answer, answer.playerResponse]) {
      if (a && typeof a === 'object' && a.playabilityStatus) for (const k of AD_LISTS) delete a[k];
    }
    return answer;
  }
  const parse = JSON.parse;
  JSON.parse = function () { return withoutAds(parse.apply(this, arguments)); };
  const json = Response.prototype.json;
  Response.prototype.json = function () { return json.apply(this, arguments).then(withoutAds); };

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

  // YouTube's own timed lyrics, made for this exact recording. Only its phone app is given
  // the times, so this asks the way the app does, and without saying who you are.
  async function timedLyrics(browseId) {
    const client = { clientName: 'ANDROID_MUSIC', clientVersion: '7.21.50', hl: 'en' };
    const r = await fetch('/youtubei/v1/browse?prettyPrint=false', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'X-Youtube-Client-Name': '21', 'X-Youtube-Client-Version': client.clientVersion },
      credentials: 'omit',
      body: JSON.stringify({ context: { client }, browseId }),
    });
    if (!r.ok) throw new Error(`InnerTube lyrics → HTTP ${r.status}`);
    // The answer is over half a megabyte; hand on just the lyrics.
    const find = (o) => {
      if (!o || typeof o !== 'object') return null;
      if (o.timedLyricsModel) return o.timedLyricsModel;
      for (const v of Object.values(o)) {
        const m = find(v);
        if (m) return m;
      }
      return null;
    };
    return find(await r.json())?.lyricsData ?? null;
  }

  let current = '';
  let loadedAt = 0;
  // Playback speed, re-applied to every song (YouTube resets it on load).
  let rate = 1;
  const handlers = {
    it: ({ endpoint, body }) => innertube(endpoint, body || {}),
    lyrics: ({ browseId }) => timedLyrics(browseId),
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
    ads: ({ block }) => {
      blockAds = !!block;
      return true;
    },
    // How loud the singing has been since last asked, to line the lyrics up (src/lib/voicesync.ts).
    voice: () => voiceTake(),
    // Music video on screen (see video.rs), and the picture quality to ask for.
    videoView: ({ on, quality }) => {
      if (quality) videoQuality = quality;
      setVideoView(!!on);
      return true;
    },
    // Google Cast: YouTube Music is open on a speaker or TV (see cast.rs), this
    // page is its remote.
    loungeOpen: ({ screenId }) => openLounge(screenId),
    loungeSend: ({ name, params }) => {
      if (!lounge) throw new Error('not casting');
      return lounge.send(name, params || {});
    },
    loungeClose: () => {
      if (lounge) lounge.close();
      lounge = null;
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

  // ---------------------------------------------------------------- Google Cast

  // The "lounge" is how YouTube's own site and apps control YouTube on another
  // screen: messages go through YouTube, over a long-running request per direction.
  // What arrives is handed to the UI as it is (src/lib/cast/remote.ts).
  const LOUNGE = '/api/lounge';
  const query = (o) => new URLSearchParams(o).toString();
  const FORM = { 'Content-Type': 'application/x-www-form-urlencoded' };
  const pause = (ms) => new Promise((r) => setTimeout(r, ms));
  const loungeSays = (name, params) => invoke('engine_state', { state: { videoId: '', lounge: [name, params || {}] } }).catch(() => {});
  let lounge = null;

  // Signed in, the music is played as you (that's what Premium hangs on), and the
  // site then sends these along with its sign-in cookies.
  async function loungeHeaders() {
    const auth = await authHeader();
    if (!auth) return {};
    const cookie = (n) => (document.cookie.match(new RegExp(`(?:^|; )${n}=([^;]+)`)) || [])[1] || '';
    const b64 = (s) => btoa(s).replace(/\+/g, '-').replace(/\//g, '_');
    const xsrf = b64(`,${b64(cookie('SAPISID') || cookie('__Secure-1PAPISID'))},${b64(cookie('__Secure-3PAPISID'))}`);
    return { Authorization: auth, 'X-Goog-AuthUser': '0', 'X-Origin': location.origin, 'x-youtube-lounge-xsrf-token': xsrf };
  }

  // Messages come as "<length>\n[[number, [name, params]], …]", any number in a row.
  function readMessages(text) {
    const out = [];
    for (;;) {
      const nl = text.indexOf('\n');
      const end = nl + 1 + Number(text.slice(0, nl));
      if (nl < 0 || text.length < end) return [out, text];
      out.push(...JSON.parse(text.slice(nl + 1, end)));
      text = text.slice(end);
    }
  }

  async function openLounge(screenId) {
    if (lounge) lounge.close();
    const l = new Lounge(screenId);
    lounge = l;
    await l.connect();
    void l.listen();
    return true;
  }

  class Lounge {
    constructor(screenId) {
      this.screenId = screenId;
      this.closed = false;
      this.stop = new AbortController();
      this.queue = Promise.resolve();
      this.id = crypto.randomUUID();
    }

    request(extra, body) {
      return loungeHeaders().then((auth) =>
        fetch(`${LOUNGE}/bc/bind?${query({ ...this.who, ...extra, zx: Math.random().toString(36).slice(2) })}`, {
          method: body ? 'POST' : 'GET',
          credentials: 'include',
          headers: body ? { ...FORM, ...auth } : auth,
          body: body && query(body),
          signal: this.stop.signal,
        }));
    }

    async connect() {
      const r = await fetch(`${LOUNGE}/pairing/get_lounge_token_batch`, { method: 'POST', headers: FORM, body: query({ screen_ids: this.screenId }), signal: this.stop.signal });
      const screen = r.ok && (await r.json()).screens[0];
      if (!screen) throw new Error(`YouTube doesn't know this device (${r.status})`);
      this.who = {
        device: 'REMOTE_CONTROL', id: this.id, name: 'Kaleido', app: 'youtube.m-desktop', theme: 'm', capabilities: 'que,mlm',
        mdxVersion: 3, pairing_type: 'cast', authuser: 0, loungeIdToken: screen.loungeToken, VER: 8, v: 2,
      };
      this.rid = Math.floor(Math.random() * 80000) + 1000;
      this.sent = this.last = 0;
      const b = await this.request({ RID: this.rid++, CVER: 1, t: 1 }, { count: 0 });
      if (!b.ok) throw new Error(`YouTube refused the connection (${b.status})`);
      this.session = {};
      this.take(readMessages(await b.text())[0]);
      if (!this.session.SID) throw new Error('no answer from YouTube');
    }

    take(messages) {
      for (const [n, [name, params]] of messages) {
        this.last = n;
        if (name === 'c') this.session.SID = params;
        else if (name === 'S') this.session.gsessionid = params;
        else if (name !== 'noop' && !this.closed) loungeSays(name, params);
      }
    }

    // YouTube ends each request after a while; the next one carries on from there.
    async listen() {
      let fails = 0;
      while (!this.closed) {
        try {
          const r = await this.request({ ...this.session, RID: 'rpc', AID: this.last, CI: 0, TYPE: 'xmlhttp' });
          if (!r.ok) throw new Error(`HTTP ${r.status}`);
          const reader = r.body.getReader();
          const decoder = new TextDecoder();
          let text = '';
          for (;;) {
            const { done, value } = await reader.read();
            if (done) break;
            fails = 0;
            const [messages, rest] = readMessages(text + decoder.decode(value, { stream: true }));
            text = rest;
            this.take(messages);
          }
          await pause(250);
        } catch (e) {
          if (this.closed) return;
          diag(`casting: ${e && e.message}; trying again`);
          if (++fails > 5) {
            this.close();
            loungeSays('closed');
            return;
          }
          await pause(500 * 2 ** fails);
          // Start over: the old session may be gone.
          if (!this.closed) await this.again().catch(() => {});
        }
      }
    }

    async again() {
      await this.connect();
      await this.post('getNowPlaying', {});
    }

    async post(name, params) {
      const body = { count: 1, ofs: this.sent++, req0__sc: name };
      for (const k of Object.keys(params)) body[`req0_${k}`] = params[k];
      const r = await this.request({ ...this.session, RID: this.rid++, AID: this.last }, body);
      if (!r.ok) throw new Error(`YouTube didn't pass that on (${r.status})`);
      return true;
    }

    // One at a time, in order.
    send(name, params) {
      const done = this.queue.then(() => this.post(name, params)).catch(async (e) => {
        if (this.closed) throw e;
        await this.connect();
        return this.post(name, params);
      });
      this.queue = done.catch(() => {});
      return done;
    }

    close() {
      if (this.closed) return;
      this.closed = true;
      if (this.session && this.session.SID) {
        void this.request({ ...this.session, RID: this.rid++, AID: this.last, TYPE: 'terminate', clientDisconnectReason: 'MDX_SESSION_DISCONNECT_REASON_DISCONNECTED_BY_USER' }, { count: 0 }).catch(() => {});
      }
      setTimeout(() => this.stop.abort(), 1500);
    }
  }

  // Ads (served to listeners without Premium) play in the same <video> element.
  // With the ad blocker off, or when one gets past it, we report them so the UI can
  // say "Ad" and so the end of an ad isn't mistaken for the end of the song.
  const adShowing = () => !!mp() && mp().classList.contains('ad-showing');

  // ---------------------------------------------------------------- Voice meter

  // Lyric times are often a few tenths of a second off the recording that's playing.
  // While lyrics are on screen the UI asks for this every few seconds: how much voice
  // there is, 20 times a second, against the song's time. "Voice" is the middle of the
  // stereo picture in the singing range, less the sides, where most instruments sit.
  // Listening only: a copy of the sound, nothing goes back to the speakers.
  let meter = null;
  let heard = [];
  let lastAsked = 0;

  function stopMeter() {
    if (!meter) return;
    clearInterval(meter.timer);
    try { meter.src.disconnect(); } catch { /* gone already */ }
    meter.ac.suspend().catch(() => {});
    meter = { ac: meter.ac, off: true };
    heard = [];
  }

  function startMeter() {
    const v = video();
    if (!v || !v.captureStream) return;
    const stream = v.captureStream();
    const track = stream.getAudioTracks()[0];
    if (!track) return;
    const ac = (meter && meter.ac) || new AudioContext();
    if (meter && meter.timer) { clearInterval(meter.timer); try { meter.src.disconnect(); } catch { /* gone */ } }
    ac.resume().catch(() => {});
    const src = ac.createMediaStreamSource(stream);
    const split = ac.createChannelSplitter(2);
    src.connect(split);
    const mid = ac.createGain(), side = ac.createGain(), flip = ac.createGain();
    mid.gain.value = 0.5; side.gain.value = 0.5; flip.gain.value = -1;
    split.connect(mid, 0); split.connect(mid, 1);
    split.connect(side, 0); split.connect(flip, 1); flip.connect(side);
    const silent = ac.createGain();
    silent.gain.value = 0;
    silent.connect(ac.destination);
    const band = (node) => {
      const hi = ac.createBiquadFilter(); hi.type = 'highpass'; hi.frequency.value = 250;
      const lo = ac.createBiquadFilter(); lo.type = 'lowpass'; lo.frequency.value = 3500;
      const a = ac.createAnalyser(); a.fftSize = 2048;
      node.connect(hi); hi.connect(lo); lo.connect(a); a.connect(silent);
      return a;
    };
    const am = band(mid), as = band(side);
    const buf = new Float32Array(2048);
    const level = (a) => {
      a.getFloatTimeDomainData(buf);
      let s = 0;
      for (let i = 0; i < buf.length; i++) s += buf[i] * buf[i];
      return Math.sqrt(s / buf.length);
    };
    const timer = setInterval(() => {
      if (Date.now() - lastAsked > 15000) return stopMeter(); // lyrics put away
      if (v !== video() || track.readyState === 'ended' || meter.id !== current) return stopMeter(); // next song: start afresh when next asked
      if (v.paused || adShowing() || ac.state !== 'running') return;
      heard.push([Math.round(v.currentTime * 1000) / 1000, Math.max(0, level(am) - level(as))]);
      if (heard.length > 4000) heard.splice(0, heard.length - 4000);
    }, 50);
    meter = { ac, src, timer, id: current };
    heard = [];
  }

  function voiceTake() {
    lastAsked = Date.now();
    if (!meter || meter.off) {
      try { startMeter(); } catch (e) { diag(`voice meter: ${e}`); }
    }
    const out = { videoId: meter && !meter.off ? meter.id : '', samples: heard };
    heard = [];
    return out;
  }
  // YouTube's own Skip button. We never click it: it only accepts real clicks,
  // so "Skip ad" in our UI shows this page with just the player in it and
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

  // "Ad view" and "video view": the YouTube player alone, filling the
  // space Kaleido shows this page in.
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
      if (!name || !(videoView || (adView && name === 'escape'))) return;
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
