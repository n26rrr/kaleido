// The player: owns the queue and drives the engine's official YouTube player.
import { invoke } from '@tauri-apps/api/core';
import { untrack } from 'svelte';
import { cast, castCall, castVolume, connect, disconnect, onCast, type CastDevice } from '../cast/cast.svelte';
import { call, engine, onEngineAway, onEngineReady, onEngineState, type EngineState } from '../engine.svelte';
import { heardEnough } from '../heard';
import { api } from '../innertube/api';
import type { Track } from '../innertube/models';
import { sized } from '../innertube/parse';
import { cleanTitle } from '../lyrics';
import { settings } from '../settings.svelte';
import { toast } from '../toast.svelte';
import { carryOver, pickVideo } from '../video';
import { dropIndex, extendOrder, makeOrder, moveItem, nextPos, prevPos, type Repeat } from './queue';
import { readPlace, readQueue, trimQueue, type SavedPlace } from './saved';

const VOLUME_KEY = 'kaleido.volume';
const QUEUE_KEY = 'kaleido.queue';
const PLACE_KEY = 'kaleido.place';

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

const savedVolume = () => Number(localStorage.getItem(VOLUME_KEY) ?? 80);

/** Orders go to this PC's player, or to the speaker or TV we're casting to. */
const out = (kind: 'play' | 'pause' | 'resume' | 'seek', payload: { videoId?: string; t?: number } = {}): Promise<unknown> =>
  cast.on ? castCall(kind, payload) : call(kind, payload);

const within = <T,>(p: Promise<T>, ms: number, fallback: T) =>
  Promise.race([p.catch(() => fallback), new Promise<T>((r) => setTimeout(() => r(fallback), ms))]);

let heard: (t: Track) => void = () => {};
/** Told about every song that was really listened to, for the history. */
export const onHeard = (fn: typeof heard) => void (heard = fn);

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
  volume = $state(savedVolume());
  shuffle = $state(false);
  repeat = $state<Repeat>('off');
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
  /** The recording being played: the song itself, or its music video, which runs differently. */
  sounding = $state.raw<Track | null>(null);
  private starting = false;
  /** The engine doesn't have our song: its page was reloaded, or Kaleido just started. */
  private lost = false;
  private savedAt = -1;
  /** Seconds heard of the current song; -1 once it's in the history. */
  private listened = 0;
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
    this.restore();
    onEngineState((s) => {
      if (!cast.on) this.heardFrom(s);
    });
    onCast({
      state: (s) => this.heardFrom(s),
      volume: (v) => (this.volume = v),
      lost: (why, d) => this.castLost(why, d),
    });
    setInterval(() => {
      if (this.sleepAt && Date.now() >= this.sleepAt) this.sleep();
    }, 1000);
  }

  /** What the engine, or the device we're casting to, says it's doing. */
  private heardFrom(s: EngineState) {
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
    if (s.t !== undefined) {
      this.listen(cur, s);
      this.time = this.place = s.t;
      this.stamp = performance.now();
      if (Math.abs(s.t - this.savedAt) > 3) this.savePlace();
    }
    if (s.t) this.failures = 0;
    if (s.d) {
      this.duration = s.d;
      this.lengths.set(this.loadedId, s.d);
    }
    if (s.playing !== undefined && s.playing !== this.playing) { this.playing = s.playing; this.report(); }
    this.buffering = !!s.buffering;
  }

  /** Counts what was played, not what was skipped over. */
  private listen(cur: Track, s: EngineState) {
    if (this.listened < 0 || !s.playing) return;
    const by = s.t! - this.place;
    if (by > 0 && by < 3) this.listened += by;
    if (!heardEnough(this.listened, s.d ?? 0)) return;
    this.listened = -1;
    heard(cur);
  }

  /** Smoothly interpolated playback position in seconds (for lyrics / progress). */
  position(): number {
    if (!this.playing || this.ad || (cast.on && this.buffering)) return this.time;
    return Math.min(this.duration || Infinity, this.time + ((performance.now() - this.stamp) / 1000) * this.speed);
  }

  /** The music video is on screen here, rather than on a TV. */
  get picture(): boolean {
    return this.video === 'on' && !cast.on;
  }

  /** Speakers and TVs always play at normal speed. */
  get speed(): number {
    return cast.on ? 1 : settings.speed;
  }

  // ------------------------------------------------------------ between runs

  /** The queue and the song from last time: there when you open Kaleido, paused. */
  private restore() {
    const s = readQueue(localStorage.getItem(QUEUE_KEY));
    if (!s) return;
    ({ queue: this.queue, order: this.order, pos: this.pos, shuffle: this.shuffle, repeat: this.repeat, videoMode: this.videoMode, more: this.more } = s);
    const t = s.queue[s.order[s.pos]];
    const at = readPlace(localStorage.getItem(PLACE_KEY), t.videoId);
    this.time = this.place = this.savedAt = at.t;
    this.duration = at.d || (t.duration ?? 0);
    this.lost = true; // Play loads it
    this.report();
  }

  save() {
    if (this.pos < 0) return;
    const { queue, order, pos, shuffle, repeat, videoMode, more } = this;
    try {
      localStorage.setItem(QUEUE_KEY, JSON.stringify(trimQueue({ queue, order, pos, shuffle, repeat, videoMode, more })));
    } catch {
      localStorage.removeItem(QUEUE_KEY); // full: better none than an old one
    }
  }

  private savePlace() {
    const id = this.current?.videoId;
    if (!id) return;
    this.savedAt = this.place;
    localStorage.setItem(PLACE_KEY, JSON.stringify({ id, t: this.place, d: this.duration } satisfies SavedPlace));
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

  /** Move an upcoming song. Both are places in `order`. */
  moveQueued(from: number, to: number) {
    const last = this.order.length - 1;
    if (from <= this.pos || from > last) return;
    this.order = moveItem(this.order, from, Math.min(last, Math.max(this.pos + 1, to)));
  }

  append(tracks: Track[]) {
    if (!tracks.length) return;
    const oldLen = this.queue.length;
    this.queue = [...this.queue, ...tracks];
    this.order = extendOrder(this.order, oldLen, this.queue.length, this.shuffle, this.pos);
  }

  private async load(at = 0) {
    const t = this.current;
    if (!t) return;
    const seq = ++this.loadSeq;
    this.loadedId = '';
    this.sounding = null;
    this.lost = false;
    this.listened = 0;
    this.time = this.place = at;
    this.stamp = performance.now();
    this.duration = t.duration ?? 0;
    this.savePlace();
    this.ad = null;
    this.playing = true;
    this.report();
    let target = t;
    if (!this.videoMode) this.video = 'off';
    else if (t.isVideo) this.video = 'on';
    else {
      this.video = 'finding';
      this.buffering = true;
      void out('pause').catch(() => {}); // the previous song
      const v = await within(findVideo(t), 6000, null);
      if (seq !== this.loadSeq) return; // skipped on meanwhile
      if (this.videoMode) {
        this.video = v ? 'on' : 'none';
        target = v ?? t;
      }
    }
    await this.start(target, at);
    void this.maybeLoadMore();
    const next = this.upNext[0];
    if (this.videoMode && next) findVideo(next).catch(() => {});
  }

  /** Tell the engine what to play, from `at` seconds in. */
  private async start(target: Track, at = 0) {
    this.loadedId = target.videoId;
    this.loaded = this.sounding = target;
    this.resumeWithNext = false;
    this.lost = false;
    this.starting = true;
    this.time = this.place = at;
    this.stamp = performance.now();
    const length = this.lengths.get(target.videoId) ?? target.duration;
    if (length) this.duration = length;
    try {
      if (cast.on) this.buffering = true; // it takes a moment
      await out('play', { videoId: target.videoId, t: at });
      if (!this.playing) await out('pause'); // paused while it was loading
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
    if (!t || this.unplayed) return;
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

  /** Still waiting for Play since Kaleido started. */
  private get unplayed() {
    return this.lost && !this.loaded;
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
    if (this.unplayed) return void this.load(this.time);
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
    void out(this.playing ? 'resume' : 'pause').catch(() => {});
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
      if (this.lost || cast.on) return void this.load();
      this.seek(0);
      void out('resume');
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
    if (this.lost) {
      // Play starts from there.
      this.time = this.place = this.duration ? Math.min(this.time, this.duration) : this.time;
      this.savePlace();
      return;
    }
    void out('seek', { t: this.time }).catch(() => {});
  }

  setVolume(v: number) {
    this.volume = Math.round(Math.min(100, Math.max(0, v)));
    if (cast.on) return castVolume(this.volume);
    localStorage.setItem(VOLUME_KEY, String(this.volume));
    void call('volume', { v: this.volume });
  }

  /** Playback speed, kept for every song. */
  setSpeed(r: number) {
    this.time = this.position();
    this.stamp = performance.now();
    settings.speed = r;
    if (cast.on) toast('Speed only changes on this PC');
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

  // ------------------------------------------------------------ casting

  /** Carry on playing on a speaker or TV. */
  async castTo(d: CastDevice) {
    if (cast.connecting || cast.on?.id === d.id) return;
    const was = this.playing;
    if (cast.on) await this.castStop(false);
    try {
      const volume = await connect(d);
      // This PC played on while the device was starting up.
      const playing = this.playing || (was && this.lost);
      const at = this.ad ? this.place : this.position();
      void call('pause').catch(() => {});
      this.volume = volume;
      this.ad = null;
      this.moveTo(playing, at);
    } catch (e) {
      toast(`Couldn't connect to ${d.name}: ${(e as Error).message}`, 6000);
    }
  }

  /** Back to this PC. */
  async castStop(resume = true) {
    if (!cast.on) return;
    const playing = this.playing;
    const at = this.ad ? this.place : this.position();
    const stopping = disconnect();
    this.volume = savedVolume();
    this.ad = null;
    this.moveTo(playing && resume, at);
    await stopping;
  }

  private castLost(why: 'gone' | 'stuck' | 'taken', d: CastDevice) {
    const at = this.ad ? this.place : this.position();
    this.volume = savedVolume();
    this.ad = null;
    this.moveTo(false, at);
    if (why === 'taken') toast(`Something else started playing on ${d.name}`, 5000);
    else if (why === 'gone') toast(`Lost the connection to ${d.name}`, 5000);
    else toast(`${d.name} didn't start playing.${d.video ? '' : ' YouTube may want you signed in with Premium for this speaker.'}`, 8000);
  }

  /** The music changes places: play it there, or leave it ready for Play. */
  private moveTo(playing: boolean, at: number) {
    if (!this.current) return;
    if (playing && this.loaded) return void this.start(this.loaded, at);
    this.time = this.place = at;
    this.stamp = performance.now();
    this.lost = true;
    this.playing = false;
    this.buffering = false;
    this.savePlace();
    this.report();
  }

  private sleep(songOver = false) {
    this.setSleep(null);
    this.playing = false;
    this.resumeWithNext = songOver;
    if (!songOver) void out('pause').catch(() => {}); // pausing an ended video jams YouTube's player
    this.report();
    toast('Sleep timer: music stopped. Good night!');
  }

  toggleShuffle() {
    this.shuffle = !this.shuffle;
    if (this.pos < 0) return;
    if (this.shuffle) {
      // Keep songs where they were dragged, for when shuffle goes off again.
      this.queue = this.order.map((i) => this.queue[i]);
      this.order = this.queue.map((_, i) => i);
    }
    const cur = this.order[this.pos];
    this.order = makeOrder(this.queue.length, this.shuffle, cur);
    this.pos = this.shuffle ? 0 : cur;
  }

  cycleRepeat() {
    this.repeat = this.repeat === 'off' ? 'all' : this.repeat === 'all' ? 'one' : 'off';
  }
}

export const player = new Player();

// Keep the queue for next time. Reading these here is what makes it run on a change.
$effect.root(() => {
  $effect(() => {
    void [player.queue, player.order, player.pos, player.shuffle, player.repeat, player.videoMode];
    untrack(() => player.save());
  });
  // Switched in Settings: counts from the next song.
  $effect(() => {
    void call('ads', { block: settings.adBlocker }).catch(() => {});
  });
});

// Apply the saved volume and speed whenever the engine comes up.
onEngineAway(() => player.engineReset());
onEngineReady(() => {
  // A reloaded engine page (sign-in, sign-out) starts from YouTube's defaults.
  void call('volume', { v: player.volume }).catch(() => {});
  void call('rate', { r: settings.speed }).catch(() => {});
  void call('ads', { block: settings.adBlocker }).catch(() => {});
});
