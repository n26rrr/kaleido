// Lyrics a little early or late for one song: the sources' times are often a few tenths
// of a second off the recording that's playing. Kaleido listens for the singing and
// lines them up by itself (voicesync.ts); on top of that they can be moved by hand in
// Now Playing, or with [ and ]. Both are kept per song on this PC.
import { call } from './engine.svelte';
import { player } from './player/player.svelte';
import { voiceShift, type VoiceSample } from './voicesync';

const KEY = 'kaleido.lyricsShift';
const AUTO_KEY = 'kaleido.lyricsMatched';
/** Seconds per press, and the most either way. */
export const STEP = 0.1;
const MAX = 3;

function read<T>(key = KEY): Record<string, T> {
  try {
    const v = JSON.parse(localStorage.getItem(key) ?? '{}');
    return v && typeof v === 'object' ? v : {};
  } catch {
    return {};
  }
}

class LyricsShift {
  map = $state<Record<string, number>>(read<number>());
  /** What listening found, per song: the shift, and the first line's time it was found for. */
  matched = $state<Record<string, { v: number; first: number }>>(read<{ v: number; first: number }>(AUTO_KEY));

  /** How much later than their times the lyrics come (seconds): matched, plus moved by hand. */
  of(id?: string): number {
    return this.byHand(id) + this.heard(id);
  }

  /** Moved by hand. */
  byHand(id?: string): number {
    return (id && this.map[id]) || 0;
  }

  /** Found by listening. */
  heard(id?: string): number {
    return (id && this.matched[id]?.v) || 0;
  }

  setHeard(id: string, v: number, first: number) {
    this.matched[id] = { v, first };
    const keys = Object.keys(this.matched);
    if (keys.length > 400) delete this.matched[keys[0]];
    try {
      localStorage.setItem(AUTO_KEY, JSON.stringify(this.matched));
    } catch {
      /* full */
    }
  }

  /** What was found for other lyrics (another source) doesn't hold for these. */
  check(id: string, first: number) {
    const m = this.matched[id];
    if (m && Math.abs(m.first - first) > 0.01) {
      delete this.matched[id];
      try {
        localStorage.setItem(AUTO_KEY, JSON.stringify(this.matched));
      } catch {
        /* full */
      }
    }
  }

  nudge(id: string | undefined, by: number): number {
    if (!id) return 0;
    const v = Math.round(Math.max(-MAX, Math.min(MAX, this.byHand(id) + by)) * 10) / 10;
    if (v) this.map[id] = v;
    else delete this.map[id];
    // Only songs that needed it are kept, the most recent last; a few hundred at most.
    const keys = Object.keys(this.map);
    if (keys.length > 400) delete this.map[keys[0]];
    try {
      localStorage.setItem(KEY, JSON.stringify(this.map));
    } catch {
      /* full: it still applies until Kaleido closes */
    }
    return v;
  }
}

export const lyricsShift = new LyricsShift();

/** What's playing, whose lyrics are showing. */
export const lyricsId = () => (player.sounding ?? player.current)?.videoId;

/** Where the lyrics are: the song's position, moved by this song's shift. */
export const lyricTime = () => player.position() - lyricsShift.of(lyricsId());

/** "0.3 s later", for a toast or a label. */
export function shiftLabel(v: number): string {
  if (!v) return 'On time';
  return `${Math.abs(v).toFixed(1)} s ${v > 0 ? 'later' : 'earlier'}`;
}

// ------------------------------------------------------------------ listening

type Watch = { id: string; starts: number[] };
const watching = new Set<Watch>();
let loop = 0;
let heard: VoiceSample[] = [];
let heardFor = '';
let lastGuess: number | null = null;

/**
 * Lyrics with times are on screen for this song: listen for the singing while it plays.
 * Returns the function to call when they're put away.
 */
export function listenFor(id: string | undefined, lines: { t: number; text: string }[]): () => void {
  const starts = lines.filter((l) => l.text.trim()).map((l) => l.t);
  if (!id || starts.length < 8) return () => {};
  lyricsShift.check(id, starts[0]);
  const w = { id, starts };
  watching.add(w);
  if (!loop) loop = window.setInterval(listen, 4000);
  return () => watching.delete(w);
}

async function listen() {
  if (!watching.size) {
    clearInterval(loop);
    loop = 0;
    return;
  }
  const id = lyricsId();
  const w = [...watching].find((x) => x.id === id);
  if (!w || !player.playing) return;
  let r: { videoId: string; samples: VoiceSample[] };
  try {
    r = await call('voice', {}, 5000);
  } catch {
    return; // engine busy or gone: try again next time
  }
  if (r.videoId !== w.id) return;
  if (heardFor !== w.id) {
    heard = [];
    heardFor = w.id;
    lastGuess = null;
  }
  heard.push(...r.samples);
  if (heard.length > 6000) heard.splice(0, heard.length - 6000);
  // The last minute or so before where the song is: the times can drift through a song.
  const pos = player.position();
  const near = heard.filter(([t]) => t > pos - 70 && t <= pos + 1);
  const guess = voiceShift(w.starts, near);
  // Only when two looks in a row agree.
  if (guess !== null && lastGuess !== null && Math.abs(guess - lastGuess) <= 0.1) {
    const v = Math.round(((guess + lastGuess) / 2) * 20) / 20;
    if (v !== lyricsShift.heard(w.id)) lyricsShift.setHeard(w.id, v, w.starts[0]);
  }
  lastGuess = guess;
}
