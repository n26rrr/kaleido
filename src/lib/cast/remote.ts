// What a speaker or TV is doing, worked out from the messages it sends now and then.
// No timers or network in here: the time is passed in, so it can be tested.
import type { EngineState } from '../engine.svelte';

/** YouTube's player states, as devices report them. */
const ENDED = 0;
const PLAYING = 1;
const PAUSED = 2;
const LOADING = 3;
const AD = 1081;

/** Messages about the previous song can still arrive this long after asking for another. */
const STALE = 5000;
/** Nothing after this long: it isn't going to play. */
const PATIENCE = 25000;
const END = 5;

export type Outcome = EngineState | 'stuck' | 'taken' | null;

export class Remote {
  private want = '';
  /** The device's own ID for our song: it can pick another version of the same one. */
  private id = '';
  private askedAt = 0;
  private t = 0;
  private at = 0;
  private d = 0;
  private state = LOADING;
  private ad = { t: 0, d: 0 };
  /** It has confirmed our song / it has really been playing it. */
  private seen = false;
  private started = false;
  private over = true;

  play(videoId: string, t: number, now: number) {
    Object.assign(this, { want: videoId, id: '', askedAt: now, t, at: now, d: 0, state: LOADING, seen: false, started: false, over: false });
  }

  /** The song is done; there's nothing to resume. */
  get finished() {
    return this.over;
  }

  pause(now: number) {
    this.set(PAUSED, this.position(now), now);
  }
  resume(now: number) {
    this.set(PLAYING, this.t, now);
  }
  seek(t: number, now: number) {
    this.t = t;
    this.at = now;
  }

  /** Seconds into the song; keeps counting between two messages. */
  position(now: number): number {
    const t = this.state === PLAYING ? this.t + (now - this.at) / 1000 : this.t;
    return this.d ? Math.min(t, this.d) : t;
  }

  private set(state: number, t: number, now: number) {
    this.state = state;
    this.t = t;
    this.at = now;
  }

  private nearEnd(now: number, t = 0) {
    return this.started && (!this.d || Math.max(t, this.position(now)) > this.d - END);
  }

  /** Takes in a message. 'taken': someone else started something on the device. */
  hear(name: string, p: Record<string, string>, now: number): Outcome {
    if (this.over) return null;
    if (name === 'nowPlaying') {
      const id = p.videoId || p.video_id || '';
      if (!id) return this.seen && this.nearEnd(now) ? this.end() : null; // emptied
      if (id !== this.want && id !== this.id) {
        if (!this.started) {
          if (now - this.askedAt < STALE) return null;
          this.id = id;
        } else if (this.nearEnd(now)) return this.end();
        else {
          this.over = true;
          return 'taken';
        }
      }
      this.seen = true;
    } else if (name === 'onAdStateChange') {
      const t = Number(p.currentTime) || 0;
      if (Number(p.adState) === 1) {
        this.ad = { t, d: Number(p.duration) || 0 };
        this.set(AD, this.t, now);
        this.started = true;
        return this.report(now);
      }
      if (this.state === AD) this.set(LOADING, this.t, now);
      return this.report(now);
    } else if (name !== 'onStateChange') return null;
    // Says nothing about which song it is, so it may still be the last one.
    if (!this.seen && now - this.askedAt < STALE) return null;
    this.seen = true;

    const said = parseInt(p.state, 10);
    const state = Number.isNaN(said) ? -1 : said;
    const t = Number(p.currentTime ?? p.current_time) || 0;
    if (Number(p.duration) > 0) this.d = Number(p.duration);
    if (state === PLAYING) {
      this.started = true;
      this.set(PLAYING, t, now);
    } else if (state === PAUSED) this.set(PAUSED, t || this.t, now);
    else if (state === AD) {
      if (this.state !== AD) this.ad = { t: 0, d: 0 };
      this.set(AD, this.t, now);
      this.started = true;
    } else if (state === ENDED || state === -1) {
      if (this.nearEnd(now, t)) return this.end();
      // Before the song: still getting ready. In the middle: stopped by someone.
      if (this.started) this.set(state === ENDED ? LOADING : PAUSED, this.position(now), now);
    } else this.set(LOADING, t || this.t, now);
    return this.report(now);
  }

  private end(): EngineState {
    this.over = true;
    return { videoId: this.want, ended: true };
  }

  /** Where things are now. Asked for regularly, since devices only speak up on a change. */
  report(now: number): Outcome {
    if (this.over) return null;
    const videoId = this.want;
    if (!this.started && now - this.askedAt > PATIENCE) {
      this.over = true;
      return 'stuck';
    }
    if (this.state === AD) {
      const adT = this.ad.t + (now - this.at) / 1000;
      return { videoId, ad: true, adT: this.ad.d ? Math.min(adT, this.ad.d) : adT, adD: this.ad.d, playing: true };
    }
    // It should have said that the song was over by now.
    if (this.state === PLAYING && this.d && this.t + (now - this.at) / 1000 > this.d + 6) return this.end();
    return { videoId, t: this.position(now), d: this.d, playing: this.state !== PAUSED, buffering: this.state === LOADING };
  }
}
