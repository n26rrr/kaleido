// The player: owns the queue and drives the engine's official YouTube player.
import { invoke } from '@tauri-apps/api/core';
import { call, onEngineState } from '../engine.svelte';
import { api } from '../innertube/api';
import type { Track } from '../innertube/models';
import { sized } from '../innertube/parse';
import { toast } from '../toast.svelte';
import { extendOrder, makeOrder, nextPos, prevPos, type Repeat } from './queue';

const VOLUME_KEY = 'kaleido.volume';

class Player {
  queue = $state<Track[]>([]);
  order = $state<number[]>([]);
  pos = $state(-1);
  playing = $state(false);
  buffering = $state(false);
  /** Set while YouTube plays an ad before the current track. */
  ad = $state<{ t: number; d: number; skippable: boolean } | null>(null);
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
  private loadingMore = false;

  current = $derived<Track | undefined>(this.queue[this.order[this.pos]]);
  upNext = $derived<Track[]>(this.order.slice(this.pos + 1).map((i) => this.queue[i]));

  constructor() {
    onEngineState((s) => {
      const cur = this.current;
      if (!cur || s.videoId !== cur.videoId) return; // stale report from a previous track
      if (s.ended) { this.next(false); return; }
      if (s.ad) {
        this.ad = { t: s.adT ?? 0, d: s.adD ?? 0, skippable: !!s.skippable };
        this.time = 0;
        this.stamp = performance.now();
        if (s.playing !== undefined && s.playing !== this.playing) { this.playing = s.playing; this.report(); }
        this.buffering = false;
        return;
      }
      this.ad = null;
      if (s.t !== undefined) { this.time = s.t; this.stamp = performance.now(); }
      if (s.d) this.duration = s.d;
      if (s.playing !== undefined && s.playing !== this.playing) { this.playing = s.playing; this.report(); }
      this.buffering = !!s.buffering;
    });
  }

  /** Smoothly interpolated playback position in seconds (for lyrics / progress). */
  position(): number {
    if (!this.playing || this.ad) return this.time;
    return Math.min(this.duration || Infinity, this.time + (performance.now() - this.stamp) / 1000);
  }

  // ------------------------------------------------------------ starting playback

  async playList(tracks: Track[], start = 0, more: { continuation?: string; playlistId?: string } = {}) {
    const list = tracks.filter((t) => t.videoId);
    if (!list.length) return;
    this.queue = list;
    this.order = makeOrder(list.length, this.shuffle, start);
    this.pos = this.shuffle ? 0 : start;
    this.more = more;
    await this.load();
  }

  /** Play one song and fill the queue with its radio. */
  async playRadio(track: Track) {
    await this.playList([track]);
    try {
      const q = await api.next({ videoId: track.videoId, playlistId: `RDAMVM${track.videoId}` });
      const rest = q.tracks.filter((t) => t.videoId !== track.videoId);
      if (this.current?.videoId === track.videoId) {
        this.append(rest);
        this.more = { continuation: q.continuation, playlistId: q.playlistId };
      }
    } catch (e) {
      console.warn('radio failed', e);
    }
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

  private append(tracks: Track[]) {
    if (!tracks.length) return;
    const oldLen = this.queue.length;
    this.queue = [...this.queue, ...tracks];
    this.order = extendOrder(this.order, oldLen, this.queue.length, this.shuffle, this.pos);
  }

  private async load() {
    const t = this.current;
    if (!t) return;
    this.time = 0;
    this.stamp = performance.now();
    this.duration = t.duration ?? 0;
    this.ad = null;
    this.playing = true;
    this.report();
    try {
      await call('play', { videoId: t.videoId });
    } catch (e) {
      this.playing = false;
      toast(`Playback failed: ${(e as Error).message}`);
    }
    void this.maybeLoadMore();
  }

  private async maybeLoadMore() {
    if (this.loadingMore || !this.more.continuation || this.order.length - this.pos > 5) return;
    this.loadingMore = true;
    try {
      const q = await api.nextMore(this.more.continuation, this.more.playlistId);
      const known = new Set(this.queue.map((t) => t.videoId));
      this.append(q.tracks.filter((t) => !known.has(t.videoId)));
      this.more = { continuation: q.continuation, playlistId: this.more.playlistId };
    } catch {
      this.more = {};
    } finally {
      this.loadingMore = false;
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
    this.playing = !this.playing;
    this.stamp = performance.now();
    void call(this.playing ? 'resume' : 'pause');
    this.report();
  }

  next(manual = true) {
    const p = nextPos(this.pos, this.order.length, this.repeat, manual);
    if (p === null) {
      this.playing = false;
      this.report();
      return;
    }
    if (p === this.pos) return this.seek(0);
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

// Apply the saved volume once the engine is up.
call('volume', { v: player.volume }).catch(() => {});
