// The player: owns the queue and drives the engine's official YouTube player.
import { invoke } from '@tauri-apps/api/core';
import { call, engine, onEngineAway, onEngineReady, onEngineState } from '../engine.svelte';
import { api } from '../innertube/api';
import type { Track } from '../innertube/models';
import { sized } from '../innertube/parse';
import { cleanTitle } from '../lyrics';
import { settings } from '../settings.svelte';
import { toast } from '../toast.svelte';
import { carryOver, pickVideo } from '../video';
import { dropIndex, extendOrder, makeOrder, nextPos, prevPos, type Repeat } from './queue';

const VOLUME_KEY = 'kaleido.volume';

/** Music videos already looked up, by song. null: there isn't one. */
const videos = new Map<string, Track | null>();

async function findVideo(t: Track): Promise<Track | null> {
  if (t.isVideo) return t;
  if (t.video) return t.video;
  const known = videos.get(t.videoId);
  if (known !== undefined) return known;
  let found: Track | null = null;
  if (engine.loggedIn) {
    const q = await api.next({ videoId: t.videoId, playlistId: `RDAMVM${t.videoId}` });
    found = q.tracks.find((x) => x.videoId === t.videoId)?.video ?? null;
  }
  if (!found) {
    const artist = t.artists[0]?.name ?? '';
    found = pickVideo(t, await api.videos(`${artist} ${cleanTitle(t.title)}`));
  }
  videos.set(t.videoId, found);
  return found;
}

const within = <T,>(p: Promise<T>, ms: number, fallback: T) =>
  Promise.race([p.catch(() => fallback), new Promise<T>((r) => setTimeout(() => r(fallback), ms))]);

class Player {
  queue = $state<Track[]>([]);
  order = $state<number[]>([]);
  pos = $state(-1);
  playing = $state(false);
  buffering = $state(false);
  /** Set while YouTube plays an ad before the current track. */
  ad = $state<{ t: number; d: number; skippable: boolean; /** Seconds until it can be skipped, when YouTube says so. */ skipIn: number; n: number; of: number } | null>(null);
  /** Last time reported by the engine; use position() for a smooth value. */
  time = $state(0);
  duration = $state(0);
  volume = $state(Number(localStorage.getItem(VOLUME_KEY) ?? 80));
  shuffle = $state(false);
  repeat = $state<Repeat>('off');
  liked = $state<Record<string, boolean>>({});
  /** Source of more tracks (radio / long mix) when the queue runs low. */
  private more: { continuation?: string; playlistId?: string } = {};
  private stamp = performance.now();
  private loadingMore: Promise<void> | null = null;
  /** What the engine was last told to play: the song itself, or its music video. */
  private loadedId = '';
  private loadSeq = 0;
  /** Real lengths as YouTube reports them; search results come without. */
  private lengths = new Map<string, number>();
  /** Where the music itself is, also while an ad plays. */
  private place = 0;
  private loaded: Track | null = null;
  private starting = false;
  /** The engine page was reloaded, so it no longer has our song. */
  private lost = false;
  private failures = 0;
  private radioPending = false;
  /** Stopped by the sleep timer at the end of a song: Play moves on. */
  private resumeWithNext = false;
  /** Counts the lists started, so a late page of tracks isn't added to another one. */
  listId = 0;

  /** Wants the picture: plays the music video whenever the song has one. */
  videoMode = $state(false);
  video = $state<'off' | 'finding' | 'on' | 'none'>('off');

  /** Sleep timer: a time to stop at, or the end of the current song. */
  sleepAt = $state<number | null>(null);
  sleepAfterTrack = $state(false);

  current = $derived<Track | undefined>(this.queue[this.order[this.pos]]);
  upNext = $derived<Track[]>(this.order.slice(this.pos + 1).map((i) => this.queue[i]));

  constructor() {
    onEngineState((s) => {
      const cur = this.current;
      if (!cur || this.lost || !this.loadedId || s.videoId !== this.loadedId) return; // stale report from a previous track
      if (s.error) { this.failed(s.error); return; }
      if (s.ended) {
        if (this.sleepAfterTrack) { this.sleep(true); return; }
        void this.next(false);
        return;
      }
      if (s.ad) {
        this.ad = { t: s.adT ?? 0, d: s.adD ?? 0, skippable: !!s.skippable, skipIn: s.skipIn ?? 0, n: s.adN ?? 1, of: s.adOf ?? 1 };
        this.time = 0;
        this.stamp = performance.now();
        if (s.playing !== undefined && s.playing !== this.playing) { this.playing = s.playing; this.report(); }
        this.buffering = false;
        return;
      }
      this.ad = null;
      if (s.t !== undefined) { this.time = this.place = s.t; this.stamp = performance.now(); }
      if (s.t) this.failures = 0;
      if (s.d) {
        this.duration = s.d;
        this.lengths.set(this.loadedId, s.d);
      }
      if (s.playing !== undefined && s.playing !== this.playing) { this.playing = s.playing; this.report(); }
      this.buffering = !!s.buffering;
    });
    setInterval(() => {
      if (this.sleepAt && Date.now() >= this.sleepAt) this.sleep();
    }, 1000);
  }

  /** Smoothly interpolated playback position in seconds (for lyrics / progress). */
  position(): number {
    if (!this.playing || this.ad) return this.time;
    return Math.min(this.duration || Infinity, this.time + ((performance.now() - this.stamp) / 1000) * settings.speed);
  }

  // ------------------------------------------------------------ starting playback

  async playList(
    tracks: Track[],
    start = 0,
    more: { continuation?: string; playlistId?: string } = {},
    video = settings.preferVideo,
  ) {
    const list = tracks.filter((t) => t.videoId);
    if (!list.length) return;
    this.listId++;
    this.videoMode = video;
    this.failures = 0;
    this.queue = list;
    this.order = makeOrder(list.length, this.shuffle, start);
    this.pos = this.shuffle ? 0 : start;
    this.more = more;
    await this.load();
  }

  /** Play one song and fill the queue with its radio. */
  async playRadio(track: Track, video = settings.preferVideo) {
    this.radioPending = settings.autoplay;
    const started = this.playList([track], 0, {}, video);
    if (!settings.autoplay) return started;
    try {
      const q = await api.next({ videoId: track.videoId, playlistId: `RDAMVM${track.videoId}` });
      const rest = q.tracks.filter((t) => t.videoId !== track.videoId);
      if (this.current?.videoId === track.videoId) {
        this.append(rest);
        this.more = { continuation: q.continuation, playlistId: q.playlistId };
      }
    } catch (e) {
      console.warn('radio failed', e);
    } finally {
      this.radioPending = false;
    }
    await started;
  }

  /** Play a playlist/mix/radio id through the `next` endpoint. */
  async playPlaylistId(playlistId: string, videoId?: string) {
    try {
      const q = await api.next({ playlistId, videoId });
      await this.playList(q.tracks, 0, { continuation: q.continuation, playlistId: q.playlistId });
    } catch (e) {
      toast(`Couldn't start playback: ${(e as Error).message}`);
    }
  }

  playNext(track: Track) {
    if (this.pos < 0) return void this.playList([track]);
    this.queue = [...this.queue, track];
    const o = [...this.order];
    o.splice(this.pos + 1, 0, this.queue.length - 1);
    this.order = o;
    toast(`Playing next: ${track.title}`);
  }

  enqueue(track: Track) {
    if (this.pos < 0) return void this.playList([track]);
    this.queue = [...this.queue, track];
    this.order = [...this.order, this.queue.length - 1];
    toast(`Added to queue: ${track.title}`);
  }

  /** Take an upcoming song out of the queue. */
  removeQueued(queueIndex: number) {
    const p = this.order.indexOf(queueIndex);
    if (p <= this.pos) return;
    this.queue = this.queue.filter((_, i) => i !== queueIndex);
    this.order = dropIndex(this.order, queueIndex);
  }

  append(tracks: Track[]) {
    if (!tracks.length) return;
    const oldLen = this.queue.length;
    this.queue = [...this.queue, ...tracks];
    this.order = extendOrder(this.order, oldLen, this.queue.length, this.shuffle, this.pos);
  }

  private async load() {
    const t = this.current;
    if (!t) return;
    const seq = ++this.loadSeq;
    this.loadedId = '';
    this.time = 0;
    this.stamp = performance.now();
    this.duration = t.duration ?? 0;
    this.ad = null;
    this.playing = true;
    this.report();
    let target = t;
    if (!this.videoMode) this.video = 'off';
    else if (t.isVideo) this.video = 'on';
    else {
      this.video = 'finding';
      this.buffering = true;
      void call('pause').catch(() => {}); // the previous song
      const v = await within(findVideo(t), 6000, null);
      if (seq !== this.loadSeq) return; // skipped on meanwhile
      if (this.videoMode) {
        this.video = v ? 'on' : 'none';
        target = v ?? t;
      }
    }
    await this.start(target);
    void this.maybeLoadMore();
    const next = this.upNext[0];
    if (this.videoMode && next) findVideo(next).catch(() => {});
  }

  /** Tell the engine what to play, from `at` seconds in. */
  private async start(target: Track, at = 0) {
    this.loadedId = target.videoId;
    this.loaded = target;
    this.resumeWithNext = false;
    this.lost = false;
    this.starting = true;
    this.time = this.place = at;
    this.stamp = performance.now();
    const length = this.lengths.get(target.videoId) ?? target.duration;
    if (length) this.duration = length;
    try {
      await call('play', { videoId: target.videoId, t: at });
      if (!this.playing) await call('pause'); // paused while it was loading
    } catch (e) {
      this.playing = false;
      toast(`Playback failed: ${(e as Error).message}`);
    } finally {
      this.starting = false;
    }
  }

  /** YouTube refused to play this one: use the song if it was the video, else move on. */
  private failed(reason: string) {
    const t = this.current;
    if (!t) return;
    if (this.loadedId !== t.videoId) {
      videos.set(t.videoId, null);
      this.video = 'none';
      toast("That video isn't available, playing the song instead");
      void this.start(t);
      return;
    }
    toast(`Can't play “${t.title}”: ${reason}`);
    if (++this.failures < 5 && this.pos + 1 < this.order.length) void this.next();
    else {
      this.playing = false;
      this.buffering = false;
      this.report();
    }
  }

  /** Switch between the song and its music video, keeping the place where possible. */
  async setVideoMode(on: boolean) {
    this.videoMode = on;
    const t = this.current;
    if (!t) return;
    const showingOther = !!this.loadedId && this.loadedId !== t.videoId;
    if (!on) {
      this.video = 'off';
      if (showingOther) await this.switchTo(t);
      return;
    }
    if (t.isVideo || showingOther) { this.video = 'on'; return; }
    this.video = 'finding';
    const seq = this.loadSeq;
    const v = await within(findVideo(t), 8000, null);
    if (seq !== this.loadSeq || !this.videoMode) return;
    this.video = v ? 'on' : 'none';
    if (v) await this.switchTo(v);
    else toast('No music video found for this song');
  }

  private switchTo(target: Track) {
    ++this.loadSeq;
    const at = carryOver(this.ad ? this.place : this.position(), this.lengths.get(this.loadedId), this.lengths.get(target.videoId) ?? target.duration);
    return this.start(target, at);
  }

  private maybeLoadMore(): Promise<void> {
    this.loadingMore ??= this.loadMore().finally(() => (this.loadingMore = null));
    return this.loadingMore;
  }

  private async loadMore() {
    const left = this.order.length - this.pos;
    const known = new Set(this.queue.map((t) => t.videoId));
    const seed = this.queue.at(-1);
    try {
      if (this.more.continuation) {
        if (left > 5) return;
        const q = await api.nextMore(this.more.continuation, this.more.playlistId);
        this.append(q.tracks.filter((t) => !known.has(t.videoId)));
        this.more = { continuation: q.continuation, playlistId: this.more.playlistId };
      } else if (settings.autoplay && this.repeat === 'off' && left <= 1 && !this.radioPending && seed) {
        // The album or playlist is running out: carry on with similar songs.
        const q = await api.next({ videoId: seed.videoId, playlistId: `RDAMVM${seed.videoId}` });
        if (this.queue.at(-1) !== seed) return; // something else was started
        this.append(q.tracks.filter((t) => !known.has(t.videoId)));
        this.more = { continuation: q.continuation, playlistId: q.playlistId };
      }
    } catch {
      this.more = {};
    }
  }

  private report() {
    const t = this.current;
    invoke('now_playing', {
      track: {
        title: t?.title ?? '',
        artist: t?.artists.map((a) => a.name).join(', ') ?? '',
        playing: this.playing,
        album: t?.album?.name ?? '',
        thumb: t?.thumb ? sized(t.thumb, 400) : '',
      },
    }).catch(() => {});
  }

  // ------------------------------------------------------------ transport

  toggle() {
    if (!this.current) return;
    if (this.lost && this.loaded) {
      this.playing = true;
      this.report();
      return void this.start(this.loaded, this.time);
    }
    if (this.resumeWithNext) {
      this.resumeWithNext = false;
      if (this.pos + 1 < this.order.length) return void this.next();
    }
    this.playing = !this.playing;
    this.stamp = performance.now();
    void call(this.playing ? 'resume' : 'pause');
    this.report();
  }

  async next(manual = true) {
    let p = nextPos(this.pos, this.order.length, this.repeat, manual);
    if (p === null && this.loadingMore) {
      const seq = this.loadSeq;
      await this.loadingMore; // similar songs are on their way
      if (seq !== this.loadSeq) return;
      p = nextPos(this.pos, this.order.length, this.repeat, manual);
    }
    if (p === null) {
      this.playing = false;
      this.report();
      return;
    }
    if (p === this.pos) {
      this.seek(0);
      void call('resume');
      return;
    }
    this.pos = p;
    void this.load();
  }

  prev() {
    const r = prevPos(this.pos, this.order.length, this.repeat, this.position());
    if (r === 'restart') return this.seek(0);
    this.pos = r;
    void this.load();
  }

  jumpTo(queueIndex: number) {
    const p = this.order.indexOf(queueIndex);
    if (p < 0) return;
    this.pos = p;
    void this.load();
  }

  seek(t: number) {
    this.time = Math.max(0, t);
    this.stamp = performance.now();
    void call('seek', { t: this.time });
  }

  setVolume(v: number) {
    this.volume = Math.round(Math.min(100, Math.max(0, v)));
    localStorage.setItem(VOLUME_KEY, String(this.volume));
    void call('volume', { v: this.volume });
  }

  /** Playback speed, kept for every song. */
  setSpeed(r: number) {
    this.time = this.position();
    this.stamp = performance.now();
    settings.speed = r;
    void call('rate', { r });
  }

  /** Stop after so many minutes, at the end of the song, or (null) not at all. */
  setSleep(v: number | 'track' | null) {
    this.sleepAfterTrack = v === 'track';
    this.sleepAt = typeof v === 'number' ? Date.now() + v * 60_000 : null;
  }

  /** The engine page went away (signing in or out): pause, ready to pick up again. */
  engineReset() {
    if (!this.loaded || this.starting) return;
    this.time = this.position();
    this.lost = true;
    this.playing = false;
    this.buffering = false;
    this.ad = null;
    this.report();
  }

  private sleep(songOver = false) {
    this.setSleep(null);
    this.playing = false;
    this.resumeWithNext = songOver;
    if (!songOver) void call('pause'); // pausing an ended video jams YouTube's player
    this.report();
    toast('Sleep timer: music stopped. Good night!');
  }

  toggleShuffle() {
    this.shuffle = !this.shuffle;
    if (this.pos < 0) return;
    const cur = this.order[this.pos];
    this.order = makeOrder(this.queue.length, this.shuffle, cur);
    this.pos = this.shuffle ? 0 : cur;
  }

  cycleRepeat() {
    this.repeat = this.repeat === 'off' ? 'all' : this.repeat === 'all' ? 'one' : 'off';
  }

  async toggleLike(t: Track) {
    const on = !this.liked[t.videoId];
    this.liked = { ...this.liked, [t.videoId]: on };
    try {
      await api.like(t.videoId, on);
    } catch {
      this.liked = { ...this.liked, [t.videoId]: !on };
      toast('Sign in to like songs');
    }
  }
}

export const player = new Player();

// Apply the saved volume and speed whenever the engine comes up.
onEngineAway(() => player.engineReset());
onEngineReady(() => {
  // A reloaded engine page (sign-in, sign-out) starts from YouTube's defaults.
  void call('volume', { v: player.volume }).catch(() => {});
  void call('rate', { r: settings.speed }).catch(() => {});
});
